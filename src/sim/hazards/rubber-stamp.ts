import Matter from 'matter-js';
import { CAT, GARY, POWERS, RAGDOLL, RUBBER_STAMP, SYNERGY, TICK_MS } from '../config';
import type { Gary } from '../gary';
import type { Pt, RubberStampDef } from '../level';
import { CAUSES, LINES } from '../lines';
import { awardSynergy } from '../synergies';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
} from './hazard';

export type RubberStampState = 'hover' | 'telegraph' | 'slam' | 'down' | 'jammed' | 'retract';

const HEAD_HEIGHT = 44;

/**
 * Colossal floating Heaven HR "DENIED" Rubber Stamp hovering on brass pistons above the marble walkway.
 * - Gary spots the glowing red target on the marble floor ("ooh red rug!!") and walks straight under it.
 * - Telegraphs for >= 1.38 s before slamming down (pancakes Gary with `'stamped'`).
 * - 6-power sandbox:
 *   - Earth pillar raised underneath props the stamp open (`paperJam` synergy!).
 *   - Nimbus pad under the target bounces the slamming stamp back up (`paperJam` synergy!).
 *   - Sky Boulder dropped on top forces an early slam so its cooldown opens a safe window.
 *   - Chrono Bubble freezes the piston mid-air (walk under) or while down (walk over its flat top).
 *   - Gust / Tether can zip past OR boost Gary onto its flat back when down so it lifts him like an elevator.
 */
export class CosmicRubberStamp implements Hazard {
  readonly kind = 'rubberStamp';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  onTrigger(): void {
    this.triggerToggle();
  }
  readonly lureText: string;
  readonly noticeStyle = 'crouch' as const;
  readonly lureRadius = RUBBER_STAMP.lureRadius;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly x: number;
  readonly groundY: number;
  readonly headWidth: number;
  readonly hoverHeight: number;
  readonly periodMs: number;
  readonly telegraphMs: number;
  readonly phaseOffsetMs: number;
  readonly labelText: string;

  /** Solid kinematic head body (flat walkable top deck when down or retracting). */
  readonly body: Matter.Body;

  state: RubberStampState = 'hover';
  /** Current bottom face Y of the stamp head (sim coords, y down). */
  bottomY: number;
  /** Progress 0..1 of the current pulsing floor target telegraph. */
  telegraphProgress = 0;
  /** True while frozen by an overlapping Chrono Bubble. */
  frozen = false;
  /** Extra triggerPad hold: keeps the stamp safely parked at hover height without stamping. */
  externalPaused = false;
  /** Remaining red DENIED ink intensity on the floor (0..1, decays softly). */
  inkAlpha = 0;
  /** Timestamp of latest Nimbus bounce for cartoon wobble in view. */
  lastBounceAt = -1e9;

  private stateElapsedMs = 0;
  private cycleElapsedMs = 0;
  private hoverBottomY: number;
  private jammedBottomY: number;
  private lastSynergyAt = -1e9;
  private prevBottomY: number;

  constructor(
    private ctx: Ctx,
    readonly def: RubberStampDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh red rug!!';
    this.x = def.x;
    this.groundY = def.groundY ?? ctx.terrain.heightAt(def.x);
    this.headWidth = Math.max(64, def.width ?? RUBBER_STAMP.headWidth);
    this.hoverHeight = Math.max(110, def.hoverHeight ?? RUBBER_STAMP.hoverHeight);
    this.periodMs = Math.max(2800, def.periodMs ?? RUBBER_STAMP.periodMs);
    this.telegraphMs = Math.max(1200, def.telegraphMs ?? RUBBER_STAMP.telegraphMs);
    this.phaseOffsetMs = def.phaseOffsetMs ?? 0;
    this.labelText = def.label ?? 'DENIED';

    this.hoverBottomY = this.groundY - this.hoverHeight;
    this.bottomY = this.hoverBottomY;
    this.prevBottomY = this.bottomY;
    this.jammedBottomY = this.hoverBottomY;
    this.cycleElapsedMs = this.phaseOffsetMs % this.periodMs;

    this.body = Matter.Bodies.rectangle(this.x, this.bottomY - HEAD_HEIGHT / 2, this.headWidth, HEAD_HEIGHT, {
      isStatic: true,
      friction: 0.9,
      label: 'rubberStamp',
      collisionFilter: {
        category: CAT.default,
        mask: 0xffffffff,
        group: 0,
      },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.groundY - 12 };
  }

  alluring(): boolean {
    if (this.removed || this.frozen || this.externalPaused) return false;
    return this.state !== 'jammed';
  }

  checkPassed(g: Gary): void {
    if (g.x > this.x + this.headWidth * 0.5 + 85) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'keepMoving', speedFactor: 0.9, act: 'stampGawk' };
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'walkTo', x: this.x, speed: GARY.obsessSpeed * 0.85, act: 'stampGawk' };
  }

  obsess(g: Gary): boolean {
    if (this.frozen || this.externalPaused || this.state === 'jammed') return false;
    return Math.abs(g.x - this.x) <= this.headWidth * 0.5 + 24;
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.frozen || this.externalPaused || this.state === 'jammed') return false;
    return (
      (this.state === 'telegraph' || this.state === 'slam') &&
      Math.abs(g.x - this.x) <= RUBBER_STAMP.dangerDistance &&
      g.y > this.bottomY - 12
    );
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.frozen || this.externalPaused) return false;
    return (
      ((this.state === 'telegraph' && this.telegraphProgress >= 0.72) || this.state === 'slam') &&
      Math.abs(g.x - this.x) <= this.headWidth * 0.65 + 16 &&
      g.y > this.bottomY - 8
    );
  }

  owns(body: Matter.Body): boolean {
    return body === this.body;
  }

  coversGround(px: number): boolean {
    return Math.abs(px - this.x) <= this.headWidth * 0.58;
  }

  /** Toggle external triggerPad pause; while paused it hovers harmlessly and never stamps. */
  triggerToggle(): void {
    this.externalPaused = !this.externalPaused;
    if (this.externalPaused) {
      this.state = 'hover';
      this.bottomY = this.hoverBottomY;
      this.prevBottomY = this.hoverBottomY;
      this.telegraphProgress = 0;
      this.stateElapsedMs = 0;
      this.cycleElapsedMs = 0;
      this.syncBody();
    }
  }

  /** Trigger an early slam when a Sky Boulder smacks the hovering stamp from above. */
  struck(now: number, _fromX: number, speed: number): void {
    if (this.removed || this.frozen || speed < 2.2) return;
    if (this.state === 'hover' || this.state === 'telegraph') {
      // Drop straight into telegraph finish -> slam if safe, or fast slam to open cooldown window ahead of Gary.
      this.state = 'slam';
      this.stateElapsedMs = 0;
      this.telegraphProgress = 1;
      this.ctx.emit({ type: 'stampSlam', x: this.x, y: this.groundY, bounced: false });
      void now;
    }
  }

  /** Helper: tallest active Earth Pillar inside the stamp footprint. */
  private supportingPillar() {
    let best: (typeof this.ctx.powers.pillars)[number] | null = null;
    let highest = Infinity;
    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'sink' || p.h < 22) continue;
      if (Math.abs(p.x - this.x) <= this.headWidth * 0.5 + POWERS.earth.width * 0.45) {
        const topY = p.baseY - p.h;
        if (topY < highest) {
          highest = topY;
          best = p;
        }
      }
    }
    return best;
  }

  /** Helper: active Nimbus Cloud pad sitting inside the stamp crush column. */
  private cushioningNimbus() {
    for (const pad of this.ctx.powers.nimbuses) {
      if (pad.phase !== 'active') continue;
      if (
        Math.abs(pad.x - this.x) <= this.headWidth * 0.5 + pad.width * 0.45 &&
        pad.y >= this.hoverBottomY - 12 &&
        pad.y <= this.groundY + 18
      ) {
        return pad;
      }
    }
    return null;
  }

  update(now: number): void {
    if (this.removed) return;
    this.prevBottomY = this.bottomY;
    this.inkAlpha = Math.max(0, this.inkAlpha - TICK_MS / 7500);

    if (this.externalPaused) {
      this.frozen = false;
      this.state = 'hover';
      this.bottomY = this.hoverBottomY;
      this.telegraphProgress = 0;
      this.syncBody();
      return;
    }

    // Chrono Bubble freezes the stamp head dead in place (either suspended above or down as a bridge).
    const headCenterY = this.bottomY - HEAD_HEIGHT / 2;
    this.frozen = Boolean(
      this.ctx.powers.isPointInChrono(this.x, headCenterY) ||
        this.ctx.powers.isPointInChrono(this.x, this.bottomY),
    );
    if (this.frozen) {
      this.syncBody();
      return;
    }

    const hoverWaitMs = Math.max(700, this.periodMs - this.telegraphMs - RUBBER_STAMP.downMs - 900);

    if (this.state === 'hover') {
      this.bottomY = this.hoverBottomY;
      this.telegraphProgress = 0;
      this.cycleElapsedMs += TICK_MS;
      // Trigger deterministically on cycle OR when any Gary eagerly approaches under the red target.
      const garyUnder = this.ctx.garys.some(
        (g) => g.alive && Math.abs(g.x - this.x) <= this.headWidth * 0.65 && g.y >= this.hoverBottomY - 24,
      );
      if (this.cycleElapsedMs >= hoverWaitMs || (garyUnder && this.cycleElapsedMs >= 320)) {
        this.state = 'telegraph';
        this.stateElapsedMs = 0;
        this.cycleElapsedMs = 0;
      }
    } else if (this.state === 'telegraph') {
      this.stateElapsedMs += TICK_MS;
      this.telegraphProgress = Math.min(1, this.stateElapsedMs / this.telegraphMs);
      // Slight nervous anticipation rise before dropping.
      const rise = Math.sin(this.telegraphProgress * Math.PI) * 10;
      this.bottomY = this.hoverBottomY - rise;
      if (this.stateElapsedMs >= this.telegraphMs) {
        this.state = 'slam';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'slam') {
      this.telegraphProgress = 1;
      const slamSpeed = 16;
      const nextY = Math.min(this.groundY, this.bottomY + slamSpeed);

      // 1) Nimbus Cloud bounce check: stamp boings straight back up in confusion!
      const pad = this.cushioningNimbus();
      if (pad && nextY >= pad.y - pad.height * 0.5 && this.bottomY <= pad.y + 20) {
        this.bottomY = pad.y - pad.height * 0.5;
        this.state = 'retract';
        this.stateElapsedMs = 0;
        this.lastBounceAt = now;
        pad.lastBounceAt = now;
        this.ctx.emit({ type: 'stampSlam', x: this.x, y: pad.y, bounced: true });
        if (now - this.lastSynergyAt >= 2600) {
          this.lastSynergyAt = now;
          awardSynergy(
            this.ctx,
            'paperJam',
            this.x,
            pad.y - 24,
            SYNERGY.paperJamRefund,
            'PAPER JAM',
            SYNERGY.paperJamZeal,
          );
          for (const g of this.ctx.garys) {
            if (g.alive && g.target === this) {
              g.target = null;
              this.ignoredUntil = now + 2600;
              g.setState('wander', now);
              g.say(g.line(LINES.gone.rubberStamp!), 1400, 'aww');
            }
          }
        }
        this.syncBody();
        return;
      }

      // 2) Earth Pillar prop check: pillar jams the stamp's gears open for `jamMs` and buckles out of Gary's way!
      const pillar = this.supportingPillar();
      if (pillar !== null && nextY >= pillar.baseY - pillar.h - 4) {
        const pillarTop = pillar.baseY - pillar.h;
        this.bottomY = Math.min(this.groundY - 56, pillarTop - 2);
        this.jammedBottomY = this.bottomY;
        this.state = 'jammed';
        this.stateElapsedMs = 0;
        // Let the pillar sink smoothly out of Gary's path while the stamp's brass pistons stay jammed open!
        pillar.phase = 'sink';
        pillar.phaseAt = now;
        this.ctx.emit({ type: 'stampJam', x: this.x, y: this.bottomY });
        if (now - this.lastSynergyAt >= 2600) {
          this.lastSynergyAt = now;
          awardSynergy(
            this.ctx,
            'paperJam',
            this.x,
            this.bottomY - 16,
            SYNERGY.paperJamRefund,
            'PAPER JAM',
            SYNERGY.paperJamZeal,
          );
          for (const g of this.ctx.garys) {
            if (g.alive && g.target === this) {
              g.target = null;
              this.ignoredUntil = now + RUBBER_STAMP.jamMs;
              g.setState('wander', now);
              g.say(g.line(LINES.gone.rubberStamp!), 1400, 'aww');
            }
          }
        }
        this.syncBody();
        return;
      }

      // 3) Unblocked slam crush check against any Gary underneath.
      this.bottomY = nextY;
      for (const g of this.ctx.garys) {
        if (
          g.alive &&
          !this.ctx.won &&
          !g.inRespawnProtection(now) &&
          Math.abs(g.x - this.x) <= this.headWidth * 0.5 + GARY.radius * 0.55 &&
          g.y > this.prevBottomY - HEAD_HEIGHT * 0.35 &&
          g.y - GARY.radius <= this.bottomY + 4 &&
          g.y + GARY.radius >= this.groundY - 26
        ) {
          this.inkAlpha = 1;
          this.ctx.emit({ type: 'stampSlam', x: this.x, y: this.groundY, bounced: false });
          this.ctx.killGary(g.line(CAUSES.stamped), 'stamped', g);
        }
      }

      if (this.bottomY >= this.groundY) {
        this.bottomY = this.groundY;
        this.inkAlpha = 1;
        this.state = 'down';
        this.stateElapsedMs = 0;
        this.ctx.emit({ type: 'stampSlam', x: this.x, y: this.groundY, bounced: false });
      }
    } else if (this.state === 'down') {
      this.bottomY = this.groundY;
      this.telegraphProgress = 0;
      this.stateElapsedMs += TICK_MS;
      if (this.stateElapsedMs >= RUBBER_STAMP.downMs) {
        this.state = 'retract';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'jammed') {
      this.bottomY = this.jammedBottomY;
      this.telegraphProgress = 0;
      this.stateElapsedMs += TICK_MS;
      if (this.stateElapsedMs >= RUBBER_STAMP.jamMs) {
        this.state = 'retract';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'retract') {
      this.telegraphProgress = 0;
      const retractSpeed = 3.2;
      const nextY = Math.max(this.hoverBottomY, this.bottomY - retractSpeed);
      const dy = nextY - this.bottomY;
      this.bottomY = nextY;

      // Elevator ride: if any Gary is standing on top of the flat stamp handle while it retracts, carry him cleanly upward!
      const topY = this.prevBottomY - HEAD_HEIGHT;
      for (const g of this.ctx.garys) {
        if (
          g.alive &&
          Math.abs(g.x - this.x) <= this.headWidth * 0.5 + 8 &&
          Math.abs(g.feetY - topY) <= 14
        ) {
          Matter.Body.setPosition(g.body, { x: g.x, y: g.y + dy });
          g.lastGroundAt = now;
          g.lastSolidAt = now;
        }
      }

      if (this.bottomY <= this.hoverBottomY) {
        this.bottomY = this.hoverBottomY;
        this.state = 'hover';
        this.stateElapsedMs = 0;
        this.cycleElapsedMs = 0;
      }
    }

    this.syncBody();
  }

  private syncBody(): void {
    Matter.Body.setPosition(this.body, { x: this.x, y: this.bottomY - HEAD_HEIGHT / 2 });
  }

  reset(): void {
    this.state = 'hover';
    this.bottomY = this.hoverBottomY;
    this.prevBottomY = this.hoverBottomY;
    this.telegraphProgress = 0;
    this.stateElapsedMs = 0;
    this.cycleElapsedMs = this.phaseOffsetMs % this.periodMs;
    this.frozen = false;
    this.externalPaused = false;
    this.inkAlpha = 0;
    this.lastSynergyAt = -1e9;
    this.passed = false;
    this.ignoredUntil = 0;
    this.syncBody();
  }
}

export const RUBBER_STAMP_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.rubberStamps ?? []).map((def) => new CosmicRubberStamp(ctx, def)),
  deaths: {
    stamped: ({ g, spawn, pose }) => {
      // Classic Heaven HR red-ink pancake splat — holds flat briefly before cartoon boing!
      spawn.y = g.y + 4;
      spawn.angle = Math.PI / 2;
      spawn.vel = { x: 0, y: 0 };
      spawn.holdMs = RAGDOLL.pancakeMs;
      Object.assign(pose, { shL: -1.4, shR: 1.4, hipL: -0.5, hipR: 0.5 });
      return { lost: 'beanie' };
    },
  },
};
