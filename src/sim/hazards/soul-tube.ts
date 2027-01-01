import Matter from 'matter-js';
import { GARY, POWERS, SOUL_TUBE, SYNERGY, TICK_MS } from '../config';
import type { Gary } from '../gary';
import type { Pt, SoulTubeDef } from '../level';
import { LINES } from '../lines';
import { awardSynergy } from '../synergies';
import { RollingBoulder } from './boulder';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
  type TrapReleaseReason,
} from './hazard';

export type SoulTubeRoute = 'reject' | 'express';
export type SoulTubeState = 'idle' | 'clinging' | 'zipping';

/** Evaluate a quadratic Bezier curve at parameter t in [0, 1]. */
export function evalQuadBezier(p0: Pt, p1: Pt, p2: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/**
 * Heaven HR Pneumatic Soul-Tube: a gleaming brass vacuum intake linked to dual glass sky-pipes.
 * - Gary spots the shiny suction mouth ("ooh big straw!!") and leans in, clinging to the brass rim for >= 1.4 s
 *   (fair rescue window via Gust, Tether, Chrono, or Earth plug).
 * - Unflipped (`route = 'reject'`): slurps Gary in, zips him visibly through the curved glass pipe, and shoots
 *   him out the REJECT nozzle toward danger — unless caught by Nimbus or Tether (`expressMail`!).
 * - Flipped (`route = 'express'`) by dropping a Sky Boulder or blasting a strong Gust at the Brass Diverter Switch:
 *   reroutes the glass pipe to the EXPRESS UP nozzle, launching Gary cleanly onto the High Road (`expressMail`!).
 * - Earth pillar raised in front of the intake plugs the vacuum cleanly.
 * - Chrono Bubble over the intake freezes the suction turbine so Gary strolls past unbothered.
 * - Loose Sky Boulders / Rolling Boulders sucked into the mouth zip through and fire out the active nozzle!
 */
export class PneumaticSoulTube implements Hazard {
  readonly kind = 'soulTube';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  onTrigger(now: number): void {
    this.flipDiverter(now, this.route === 'express' ? 'reject' : 'express');
  }
  readonly lureText: string;
  readonly noticeStyle = 'crouch' as const;
  readonly lureRadius = SOUL_TUBE.lureRadius;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly intake: Pt;
  readonly diverter: Pt;
  readonly rejectExit: Pt;
  readonly rejectVel: Pt;
  readonly expressExit: Pt;
  readonly expressVel: Pt;
  readonly rejectCtrl: Pt;
  readonly expressCtrl: Pt;

  route: SoulTubeRoute = 'reject';
  state: SoulTubeState = 'idle';
  /** True while Earth Pillar physically plugs the suction mouth. */
  plugged = false;
  /** True while Chrono Bubble freezes the intake turbine. */
  frozen = false;
  /** 0..1 progress while clinging at the rim or zipping along the active glass pipe. */
  progress = 0;
  /** Current world position of Gary while zipping visibly inside the glass tube. */
  zipPos: Pt;
  /** Remaining ms before the Brass Diverter auto-resets from 'express' back to 'reject'. */
  diverterRemainingMs = 0;

  private stateElapsedMs = 0;
  private cooldownUntil = 0;
  private activeRouteAtZip: SoulTubeRoute = 'reject';
  private activeTarget: Gary | null = null;
  private lastSynergyAt = -1e9;
  private zippedBoulderIds = new Set<number>();
  private recentRejectExitAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: SoulTubeDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh big straw!!';
    const groundY = ctx.terrain.heightAt(def.x);
    this.intake = { x: def.x, y: def.intakeY ?? groundY - 24 };
    this.diverter = def.diverter ?? { x: def.x + 18, y: this.intake.y - 105 };
    this.rejectExit = def.rejectExit;
    this.rejectVel = def.rejectVel ?? { x: -SOUL_TUBE.rejectSpeed * 0.72, y: -SOUL_TUBE.rejectSpeed * 0.68 };
    this.expressExit = def.expressExit;
    this.expressVel = def.expressVel ?? { x: SOUL_TUBE.expressSpeed * 0.78, y: -SOUL_TUBE.expressSpeed * 0.62 };
    this.rejectCtrl = def.rejectCtrl ?? {
      x: (this.intake.x + this.rejectExit.x) * 0.5,
      y: Math.min(this.intake.y, this.rejectExit.y) - 95,
    };
    this.expressCtrl = def.expressCtrl ?? {
      x: (this.intake.x + this.expressExit.x) * 0.5,
      y: Math.min(this.intake.y, this.expressExit.y) - 110,
    };
    this.zipPos = { ...this.intake };
  }

  lurePoint(): Pt {
    return { x: this.intake.x, y: this.intake.y };
  }

  alluring(now: number): boolean {
    if (this.removed || this.plugged || this.frozen) return false;
    return now >= this.cooldownUntil && this.state === 'idle';
  }

  checkPassed(g: Gary): void {
    if (this.state === 'idle' && g.x > this.intake.x + 120) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'keepMoving', speedFactor: 0.92, act: 'none' };
  }

  obsessSteering(): ObsessSteering {
    if (this.state === 'clinging' || this.state === 'zipping') return { mode: 'managed', act: 'tubeCling' };
    return { mode: 'walkTo', x: this.intake.x, speed: GARY.obsessSpeed * 0.88 };
  }

  obsess(g: Gary): boolean {
    if (this.plugged || this.frozen) return false;
    return this.state !== 'idle' || Math.hypot(g.x - this.intake.x, g.y - this.intake.y) <= SOUL_TUBE.intakeRadius + 40;
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.plugged || this.frozen) return false;
    if (this.state === 'clinging') return true;
    return (
      this.route === 'reject' &&
      Math.hypot(g.x - this.intake.x, g.y - this.intake.y) <= SOUL_TUBE.dangerDistance
    );
  }

  clutch(): boolean {
    return this.state === 'clinging' && this.progress >= 0.72;
  }

  coversGround(px: number): boolean {
    return Math.abs(px - this.intake.x) <= 44;
  }

  /** Flip the Brass Diverter Switch to EXPRESS UP! */
  flipDiverter(now: number, to: SoulTubeRoute = 'express'): boolean {
    if (to === 'express') {
      // Never lock Gary out of a freshly flipped GREEN express tube after a Red cling rescue.
      this.cooldownUntil = 0;
      this.ignoredUntil = 0;
    }
    if (this.route === to && to === 'express') {
      this.diverterRemainingMs = SOUL_TUBE.diverterHoldMs;
      return false;
    }
    this.route = to;
    this.diverterRemainingMs = to === 'express' ? SOUL_TUBE.diverterHoldMs : 0;
    this.ctx.emit({ type: 'tubeFlip', x: this.diverter.x, y: this.diverter.y, route: to });
    void now;
    return true;
  }

  /** Strong Gust near the Brass Diverter Switch flips it to EXPRESS UP. */
  gustAt(now: number, x: number, y: number, _dx: number, _dy: number, strength: number): void {
    if (this.removed || this.frozen) return;
    if (strength >= 2.2 && Math.hypot(x - this.diverter.x, y - this.diverter.y) <= 135) {
      this.flipDiverter(now, 'express');
    }
  }

  /** Sky Boulder shockwave near the Brass Diverter Switch flips it cleanly to EXPRESS UP. */
  shockwave(point: Pt, radius: number): void {
    if (this.removed || this.frozen) return;
    if (Math.hypot(point.x - this.diverter.x, point.y - this.diverter.y) <= radius + 55) {
      this.flipDiverter(this.ctx.now, 'express');
    }
  }

  releaseTrap(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void {
    if (this.state !== 'clinging') return;
    const g = this.activeTarget ?? this.ctx.gary;
    this.activeTarget = null;
    this.state = 'idle';
    this.stateElapsedMs = 0;
    this.progress = 0;
    this.cooldownUntil = now + 1350;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (!g.alive || reason === 'respawn') return true;
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
    if (reason === 'gust' && dir) {
      const len = Math.hypot(dir.x, dir.y) || 1;
      Matter.Body.setVelocity(g.body, { x: (dir.x / len) * 6.8 + 1.8, y: Math.min(-3.8, (dir.y / len) * 6.5) });
    } else if (reason === 'chrono') {
      Matter.Body.setVelocity(g.body, { x: Math.max(3.6, g.body.velocity.x), y: -3.2 });
    } else {
      Matter.Body.setVelocity(g.body, { x: 4.4, y: -4.8 });
    }
    this.ignoredUntil = now + 2200;
    if (g.target === this) {
      g.target = null;
      g.setState('wander', now);
    }
    return true;
  }

  private checkPlugged(): boolean {
    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'sink' || p.h < 20) continue;
      const topY = p.baseY - p.h;
      if (
        Math.abs(p.x - this.intake.x) <= SOUL_TUBE.intakeRadius + POWERS.earth.width * 0.45 &&
        topY <= this.intake.y + 18 &&
        p.baseY >= this.intake.y - 24
      ) {
        return true;
      }
    }
    return false;
  }

  update(now: number): void {
    if (this.removed) return;

    // Check diverter timer (hold green steady while any Gary is actively approaching so it never flips red at the mouth).
    if (this.route === 'express' && !this.frozen) {
      const approaching =
        !this.ctx.won &&
        this.ctx.garys.some((g) => g.alive && Math.hypot(g.x - this.intake.x, g.y - this.intake.y) <= 260);
      if (approaching) {
        this.diverterRemainingMs = Math.max(this.diverterRemainingMs, 1200);
      } else {
        this.diverterRemainingMs -= TICK_MS;
        if (this.diverterRemainingMs <= 0 && this.state !== 'zipping') {
          this.route = 'reject';
          this.diverterRemainingMs = 0;
          this.ctx.emit({ type: 'tubeFlip', x: this.diverter.x, y: this.diverter.y, route: 'reject' });
        }
      }
    }

    // Check Earth plug & Chrono freeze.
    this.plugged = this.checkPlugged();
    this.frozen = Boolean(this.ctx.powers.isPointInChrono(this.intake.x, this.intake.y));

    // Check if a Sky Boulder directly hits the Brass Diverter Switch in mid-air.
    if (!this.frozen) {
      for (const h of this.ctx.hazards) {
        if (h.removed || !(h instanceof RollingBoulder)) continue;
        const pos = h.body.position;
        if (Math.hypot(pos.x - this.diverter.x, pos.y - this.diverter.y) <= h.radius + 38) {
          this.flipDiverter(now, 'express');
        }
        // Loose boulders sucked into the intake fire out the active nozzle!
        if (
          !this.plugged &&
          !this.zippedBoulderIds.has(h.id) &&
          Math.hypot(pos.x - this.intake.x, pos.y - this.intake.y) <= SOUL_TUBE.intakeRadius + h.radius * 0.5
        ) {
          this.zippedBoulderIds.add(h.id);
          const exit = this.route === 'express' ? this.expressExit : this.rejectExit;
          const vel = this.route === 'express' ? this.expressVel : this.rejectVel;
          Matter.Body.setPosition(h.body, { x: exit.x, y: exit.y });
          Matter.Body.setVelocity(h.body, { x: vel.x * 1.05, y: vel.y * 1.05 });
          this.ctx.emit({ type: 'tubeZip', x: exit.x, y: exit.y, route: this.route });
        }
      }
    }

    // Check if a recent REJECT ejection was caught by Nimbus or Tether -> EXPRESS MAIL synergy!
    for (const g of this.ctx.garys) {
      if (
        g.alive &&
        now - this.recentRejectExitAt <= 1400 &&
        now - this.lastSynergyAt >= 2600 &&
        (now - g.lastNimbusBounceAt <= 300 || now - g.lastTetherAt <= 300)
      ) {
        this.recentRejectExitAt = -1e9;
        this.lastSynergyAt = now;
        awardSynergy(
          this.ctx,
          'expressMail',
          g.x,
          g.y - 24,
          SYNERGY.expressMailRefund,
          'EXPRESS MAIL',
          SYNERGY.expressMailZeal,
        );
        break;
      }
    }

    if (this.state === 'idle') {
      this.progress = 0;
      if (this.plugged || this.frozen || this.ctx.won) return;
      if (now < this.cooldownUntil) return;
      for (const g of this.ctx.garys) {
        if (!g.alive || g.trap) continue;
        const dx = g.x - this.intake.x;
        const dy = g.y - this.intake.y;
        const dist = Math.hypot(dx, dy);
        if (this.route === 'express') {
          // Generous Express capture funnel so high-Zeal or slightly airborne Gary never gets pinned behind the mouth.
          const inExpressFunnel = dx >= -52 && dx <= 58 && dy >= -56 && dy <= 36;
          if (inExpressFunnel || dist <= SOUL_TUBE.intakeRadius) {
            this.startZip(now, g);
            return;
          }
          // Subtle suction pull when Gary walks right in front of a GREEN Express intake.
          if (dx >= -115 && dx < -52 && Math.abs(dy) <= 52 && !g.body.isStatic) {
            Matter.Body.setVelocity(g.body, { x: g.body.velocity.x + 0.24, y: g.body.velocity.y });
          }
        } else if (dist <= SOUL_TUBE.intakeRadius) {
          // Reject route gives a >= 1.4 s rim-cling rescue window before slurping Gary in.
          this.state = 'clinging';
          this.activeTarget = g;
          this.stateElapsedMs = 0;
          this.progress = 0;
          g.setTrap({ kind: 'tubeSuction', hazardId: this.id, startedAt: now, progress: 0 });
          g.say(g.line(LINES.chase.soulTube!), 1300, 'lure');
          this.ctx.emit({ type: 'tubeCling', x: this.intake.x, y: this.intake.y });
          return;
        }
      }
      return;
    }

    const g = this.activeTarget ?? this.ctx.gary;
    if (this.state === 'clinging') {
      if (!g.alive || g.trap?.hazardId !== this.id) {
        this.activeTarget = null;
        this.state = 'idle';
        this.stateElapsedMs = 0;
        return;
      }
      if (this.plugged || this.frozen) {
        this.releaseTrap(this.frozen ? 'chrono' : 'earth', now);
        return;
      }
      if (this.route === 'express') {
        // Player flipped the diverter mid-cling — reward them immediately with the Express ride!
        this.startZip(now, g);
        return;
      }
      this.stateElapsedMs += TICK_MS;
      this.progress = Math.min(1, this.stateElapsedMs / SOUL_TUBE.clingMs);
      g.trap.progress = this.progress;
      // Hold Gary dramatically kicking at the brass suction mouth.
      const pullX = this.intake.x - 16 + Math.sin(this.stateElapsedMs * 0.04) * 3;
      const pullY = this.intake.y + Math.cos(this.stateElapsedMs * 0.05) * 2.5;
      Matter.Body.setPosition(g.body, { x: pullX, y: pullY });
      Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
      g.act = 'tubeCling';

      if (this.stateElapsedMs >= SOUL_TUBE.clingMs) {
        this.startZip(now, g);
      }
      return;
    }

    if (this.state === 'zipping') {
      if (!g.alive) {
        this.activeTarget = null;
        this.state = 'idle';
        this.stateElapsedMs = 0;
        return;
      }
      this.stateElapsedMs += TICK_MS;
      this.progress = Math.min(1, this.stateElapsedMs / SOUL_TUBE.zipMs);
      const exit = this.activeRouteAtZip === 'express' ? this.expressExit : this.rejectExit;
      const ctrl = this.activeRouteAtZip === 'express' ? this.expressCtrl : this.rejectCtrl;
      const pt = evalQuadBezier(this.intake, ctrl, exit, this.progress);
      this.zipPos = pt;
      Matter.Body.setPosition(g.body, { x: pt.x, y: pt.y });
      Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 350);

      if (this.stateElapsedMs >= SOUL_TUBE.zipMs) {
        const vel = this.activeRouteAtZip === 'express' ? this.expressVel : this.rejectVel;
        if (g.trap?.hazardId === this.id) g.clearTrap();
        Matter.Body.setPosition(g.body, { x: exit.x, y: exit.y });
        Matter.Body.setVelocity(g.body, { x: vel.x, y: vel.y });
        g.lastGroundAt = -1e9;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 620);
        this.activeTarget = null;
        this.state = 'idle';
        this.stateElapsedMs = 0;
        this.progress = 0;
        this.cooldownUntil = now + 1800;
        this.ignoredUntil = now + 2600;
        if (g.target === this) {
          g.target = null;
          g.setState('wander', now);
        }
        this.ctx.emit({ type: 'tubeZip', x: exit.x, y: exit.y, route: this.activeRouteAtZip });
        if (this.activeRouteAtZip === 'express') {
          g.say(g.line(LINES.gone.soulTube!), 1400, 'thanks');
          if (now - this.lastSynergyAt >= 2600) {
            this.lastSynergyAt = now;
            awardSynergy(
              this.ctx,
              'expressMail',
              exit.x,
              exit.y - 20,
              SYNERGY.expressMailRefund,
              'EXPRESS MAIL',
              SYNERGY.expressMailZeal,
            );
          }
        } else {
          this.recentRejectExitAt = now;
        }
      }
    }
  }

  private startZip(now: number, g: Gary): void {
    this.activeTarget = g;
    this.activeRouteAtZip = this.route;
    this.state = 'zipping';
    this.stateElapsedMs = 0;
    this.progress = 0;
    this.zipPos = { ...this.intake };
    if (g.trap?.hazardId === this.id) g.clearTrap();
    g.setTrap({ kind: 'tubeSuction', hazardId: this.id, startedAt: now, progress: 1 });
    this.ctx.emit({ type: 'tubeZip', x: this.intake.x, y: this.intake.y, route: this.activeRouteAtZip });
  }

  reset(): void {
    this.route = 'reject';
    this.state = 'idle';
    this.activeTarget = null;
    this.plugged = false;
    this.frozen = false;
    this.progress = 0;
    this.diverterRemainingMs = 0;
    this.stateElapsedMs = 0;
    this.cooldownUntil = 0;
    this.lastSynergyAt = -1e9;
    this.recentRejectExitAt = -1e9;
    this.zippedBoulderIds.clear();
    this.zipPos = { ...this.intake };
    this.passed = false;
    this.ignoredUntil = 0;
  }
}

export const SOUL_TUBE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.soulTubes ?? []).map((def) => new PneumaticSoulTube(ctx, def)),
};
