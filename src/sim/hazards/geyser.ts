import Matter from 'matter-js';
import { GARY, GEYSER, POWERS, SYNERGY } from '../config';
import type { GeyserDef, Pt } from '../level';
import type { Gary } from '../gary';
import { LINES } from '../lines';
import { RollingBoulder } from './boulder';
import { GrowingSnowball } from './snowball';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

export type GeyserPhase = 'idle' | 'rumble' | 'erupt';

/**
 * A Hot-Spring Geyser embedded in the glacier ("WARM BUBBLES!!").
 * Runs on a strictly deterministic cycle keyed off `sim.now` (zero randomness):
 *   idle -> rumble (telegraphMs >= 1500 ms) -> erupt (tall vertical jet launching bodies skyward).
 *
 * Counters & Sprint tech:
 * - Raise Earth: planting a pillar directly over the vent caps it cleanly while the pillar stands.
 * - Sky Boulder: dropping a boulder onto the vent plugs it briefly, then triggers Cork Pop (+Faith),
 *   blasting the sky boulder in a high uphill arc to scatter bears/goats/snowballs!
 * - Gust: pull Gary past before eruption, or ride the jet + forward Tailwind Gust + Feather Landing!
 * - Nimbus Cloud: catch Gary's landing safely or chain into a double-height Geyser -> Nimbus skip!
 */
export class HotSpringGeyser implements Hazard {
  readonly kind = 'geyser';
  readonly id = nextHazardId();
  readonly lureText = 'WARM BUBBLES!!';
  get lureRadius() {
    return GEYSER.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  phase: GeyserPhase = 'idle';
  /** Progress 0..1 within the current rumble or erupt phase. */
  phaseProgress = 0;
  /** True while an Earth pillar stands over the vent suppressing the jet. */
  capped = false;
  /** True while a Sky Boulder is plugging the vent just before Cork Pop. */
  plugged = false;

  private lastLaunchAt = -1e9;
  private suppressedUntil = 0;
  private pluggedBoulder: RollingBoulder | null = null;
  private pluggedAt = 0;
  private lastEruptCycle = -1;
  /** Sky boulders already launched by this geyser, so a flying boulder is never re-grabbed on the next tick. */
  private poppedIds = new Set<number>();

  constructor(
    private ctx: Ctx,
    readonly def: GeyserDef,
  ) {}

  get x() {
    return this.def.x;
  }

  get groundY() {
    return this.ctx.terrain.heightAt(this.def.x);
  }

  lurePoint(): Pt {
    return { x: this.def.x, y: this.groundY - GARY.radius };
  }

  alluring(now: number): boolean {
    return !this.capped && now >= this.suppressedUntil;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x + 120) this.passed = true;
  }

  private overVent(x: number, y: number, padX = 0): boolean {
    const gy = this.groundY;
    return Math.abs(x - this.def.x) <= GEYSER.ventHalfWidth + padX && y <= gy + 16 && y >= gy - GEYSER.jetHeight;
  }

  obsess(g: Gary): boolean {
    // Gary trots right over the vent to warm his hands!
    return Math.abs(g.x - this.def.x) < GEYSER.underRange;
  }

  threatens(g: Gary): boolean {
    if (!g.alive || this.capped || this.ctx.now < this.suppressedUntil) return false;
    return (this.phase === 'rumble' || this.phase === 'erupt') && Math.abs(g.x - this.def.x) <= GEYSER.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (!g.alive || this.capped || this.ctx.now < this.suppressedUntil) return false;
    return (
      Math.abs(g.x - this.def.x) <= GEYSER.ventHalfWidth + 18 &&
      ((this.phase === 'rumble' && this.phaseProgress >= 0.72) || this.phase === 'erupt')
    );
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.def.x) <= GEYSER.ventHalfWidth + 18;
  }

  update(now: number) {
    const period = Math.max(2500, this.def.periodMs ?? GEYSER.periodMs);
    const telegraph = Math.max(1200, this.def.telegraphMs ?? GEYSER.telegraphMs);
    const erupt = Math.max(400, this.def.eruptMs ?? GEYSER.eruptMs);
    const idle = Math.max(0, period - telegraph - erupt);
    const offset = this.def.phaseOffsetMs ?? 0;

    // Check if an Earth pillar is capping the vent.
    this.capped = this.ctx.powers.pillars.some(
      (p) =>
        p.phase !== 'windup' &&
        p.h > 10 &&
        Math.abs(p.x - this.def.x) <= GEYSER.ventHalfWidth + POWERS.earth.width * 0.45,
    );

    if (now < this.suppressedUntil) {
      this.phase = 'idle';
      this.phaseProgress = 0;
      return;
    }

    // Check if a Sky Boulder is plugging the vent for Cork Pop!
    this.checkCorkPlug(now);

    const t = (((now + offset) % period) + period) % period;
    const cycleIndex = Math.floor((now + offset) / period);
    const prevPhase = this.phase;

    if (t < idle) {
      this.phase = 'idle';
      this.phaseProgress = idle > 0 ? t / idle : 0;
    } else if (t < idle + telegraph) {
      this.phase = 'rumble';
      this.phaseProgress = (t - idle) / telegraph;
      if (prevPhase !== 'rumble' && !this.capped) {
        this.ctx.emit({ type: 'geyserRumble', x: this.def.x, y: this.groundY });
      }
    } else {
      this.phase = 'erupt';
      this.phaseProgress = (t - idle - telegraph) / erupt;
      if (prevPhase !== 'erupt' && !this.capped && cycleIndex !== this.lastEruptCycle) {
        this.lastEruptCycle = cycleIndex;
        this.ctx.emit({ type: 'geyserErupt', x: this.def.x, y: this.groundY });
      }
    }

    // If plugged by a Sky Boulder, pop it skyward on eruption (or after a 260 ms pressure build-up).
    if (this.pluggedBoulder && !this.pluggedBoulder.removed) {
      const pressureReady = now - this.pluggedAt >= 260 && (this.phase === 'erupt' || this.phase === 'rumble' || now - this.pluggedAt >= 360);
      if (pressureReady) {
        this.triggerCorkPop(now, this.pluggedBoulder);
        return;
      }
      return;
    }

    if (this.capped || this.phase !== 'erupt') return;

    this.blastBodies(now);
  }

  private checkCorkPlug(now: number) {
    if (this.pluggedBoulder && this.pluggedBoulder.removed) {
      this.pluggedBoulder = null;
      this.plugged = false;
    }
    if (this.capped || this.pluggedBoulder) return;
    const gy = this.groundY;
    for (const h of this.ctx.hazards) {
      if (!(h instanceof RollingBoulder) || !h.godMade || h.removed || this.poppedIds.has(h.id)) continue;
      const b = h.body;
      if (b.velocity.y < -1.5) continue;
      const dx = Math.abs(b.position.x - this.def.x);
      const dy = gy - b.bounds.max.y;
      if (dx <= GEYSER.ventHalfWidth + h.radius && dy <= 55 && dy >= -30) {
        this.pluggedBoulder = h;
        this.pluggedAt = now;
        this.plugged = true;
        Matter.Body.setPosition(b, { x: this.def.x, y: gy - h.radius });
        Matter.Body.setVelocity(b, { x: 0, y: 0 });
        return;
      }
    }
  }

  private triggerCorkPop(now: number, boulder: RollingBoulder) {
    this.pluggedBoulder = null;
    this.plugged = false;
    this.poppedIds.add(boulder.id);
    this.suppressedUntil = now + 1800;
    Matter.Body.setVelocity(boulder.body, { x: SYNERGY.corkPopVx, y: -SYNERGY.corkPopVy });
    const refund = this.ctx.powers.refund(SYNERGY.corkPopRefund);
    this.ctx.emit({ type: 'geyserErupt', x: this.def.x, y: this.groundY });
    this.ctx.emit({ type: 'synergy', kind: 'corkPop', x: this.def.x, y: this.groundY - 24, refund });
    this.ctx.message(`Cork Pop! +${refund} Faith`);
    const g = this.ctx.gary;
    if (g.target === this) g.loseInterest(now, g.line(LINES.corkPop), 2500, 'startled');
  }

  private blastBodies(now: number) {
    const g = this.ctx.gary;
    if (g.alive && !g.inRespawnProtection(now) && this.overVent(g.x, g.y, GARY.radius * 0.6)) {
      if (now - this.lastLaunchAt >= 320) {
        this.lastLaunchAt = now;
        // Geyser caused this launch, so an earlier god touch must not be blamed if he splats.
        g.lastGodTouchAt = -1e9;
        g.lastGodTouchKind = '';
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 160);
        g.lastGroundAt = -1e9;
        g.onIce = false;
        g.surfingUntil = 0;
        const vx = Math.max(g.body.velocity.x, 0) * 0.5 + GEYSER.launchVx;
        Matter.Body.setVelocity(g.body, { x: vx, y: -GEYSER.launchVy });
        g.daze(now, true);
      }
    }

    // Launch nearby boulders & snowballs cleanly upward if they roll over an erupting vent.
    for (const h of this.ctx.hazards) {
      if (h.removed) continue;
      if (h instanceof RollingBoulder || h instanceof GrowingSnowball) {
        const b = h.body;
        if (this.overVent(b.position.x, b.position.y, h.radius * 0.5) && b.velocity.y > -4) {
          Matter.Body.setVelocity(b, { x: b.velocity.x, y: -GEYSER.launchVy * 0.72 });
        }
      }
    }
  }

  reset() {
    this.phase = 'idle';
    this.phaseProgress = 0;
    this.capped = false;
    this.plugged = false;
    this.pluggedBoulder = null;
    this.lastLaunchAt = -1e9;
    this.suppressedUntil = 0;
    this.lastEruptCycle = -1;
    this.poppedIds.clear();
  }
}

export const GEYSER_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.geysers ?? []).map((d) => new HotSpringGeyser(ctx, d)),
};
