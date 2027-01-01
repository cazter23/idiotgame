import Matter from 'matter-js';
import { BLOWHOLE, GARY, POWERS, TICK_MS } from '../config';
import type { BlowholeDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

export type BlowholePhase = 'idle' | 'rumble' | 'erupt';

/** Shared eruption height envelope (0..1) used by both sim and BlowholeView. */
export function blowholeEnvelope(p: number): number {
  if (p < 0.1) return Math.max(0, p / 0.1);
  if (p > 0.88) return Math.max(0, (1 - p) / 0.12);
  return 1;
}

/** Ratio of total eruption height occupied by the scalding magma core (shared with BlowholeView). */
export const BLOWHOLE_CORE_HEIGHT_RATIO = 0.55;

/**
 * A Volcanic Blowhole: massive vertical eruption from a glowing magma fissure.
 * Distinguished from Wipeout's short angled steam kicks by sustained height (400+ px),
 * a clearly bounded glowing hot core (lethal 'toasted' if entered directly during eruption),
 * and a wide sustained lifting outer thermal plume that adds smooth vertical lift to existing
 * motion for huge Halo Tether follow-ups!
 */
export class VolcanicBlowhole implements Hazard {
  readonly kind = 'blowhole';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  onTrigger(now: number): void {
    this.externalCapUntil = now < this.externalCapUntil ? 0 : now + 60_000;
  }
  readonly lureText = '';
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly height: number;
  phase: BlowholePhase = 'idle';
  phaseProgress = 0;
  capped = false;
  /** External cap timestamp (ms) set by mountain set-pieces such as Mt. Sizzle Boulder Corks or Tiki Totems. */
  externalCapUntil = 0;
  /** True while Gary is riding the safe outer thermal lift envelope. */
  liftingGary = false;
  private pausedMs = 0;
  private lastEruptCycle = -1;

  constructor(
    private ctx: Ctx,
    readonly def: BlowholeDef,
  ) {
    this.height = Math.max(240, def.height ?? BLOWHOLE.height);
  }

  get x(): number {
    return this.def.x;
  }

  get groundY(): number {
    return this.ctx.terrain.heightAt(this.def.x);
  }

  lurePoint(): Pt {
    return { x: this.def.x, y: this.groundY - 40 };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.def.x + BLOWHOLE.outerHalfWidth + 100) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive || this.capped) return false;
    return (
      (this.phase === 'rumble' || this.phase === 'erupt') &&
      Math.abs(g.x - this.def.x) <= 195 &&
      g.y <= this.groundY + 12 &&
      g.y >= this.groundY - this.height
    );
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive || this.capped) return false;
    return (
      Math.abs(g.x - this.def.x) <= BLOWHOLE.coreHalfWidth + 14 &&
      ((this.phase === 'rumble' && this.phaseProgress >= 0.72) || this.phase === 'erupt')
    );
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.def.x) <= BLOWHOLE.coreHalfWidth + 18;
  }

  update(now: number): void {
    if (this.removed) return;
    if (this.ctx.powers.isPointInChrono(this.def.x, this.groundY - 30)) {
      this.pausedMs += TICK_MS;
      return;
    }

    const period = Math.max(3000, this.def.periodMs ?? BLOWHOLE.periodMs);
    const telegraph = Math.max(1200, this.def.telegraphMs ?? BLOWHOLE.telegraphMs);
    const erupt = Math.max(1000, this.def.eruptMs ?? BLOWHOLE.eruptMs);
    const idle = Math.max(0, period - telegraph - erupt);
    const offset = this.def.phaseOffsetMs ?? 0;

    this.capped =
      now < this.externalCapUntil ||
      this.ctx.powers.pillars.some(
        (p) =>
          p.phase !== 'windup' &&
          p.h > 14 &&
          Math.abs(p.x - this.def.x) <= BLOWHOLE.coreHalfWidth + POWERS.earth.width * 0.5,
      );

    const effectiveNow = now - this.pausedMs;
    const t = (((effectiveNow + offset) % period) + period) % period;
    const cycleIndex = Math.floor((effectiveNow + offset) / period);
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

    this.liftingGary = false;
    if (this.capped || this.phase !== 'erupt' || this.ctx.won) return;

    const gy = this.groundY;
    const env = Math.max(0.12, blowholeEnvelope(this.phaseProgress));
    const curHeight = this.height * env;
    const coreHeight = curHeight * BLOWHOLE_CORE_HEIGHT_RATIO;

    for (const g of this.ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) continue;

      const inOuter = g.overlapsRect(
        this.def.x - BLOWHOLE.outerHalfWidth,
        gy - curHeight,
        this.def.x + BLOWHOLE.outerHalfWidth,
        gy + 10,
        -4,
      );
      if (!inOuter) continue;

      const inCore = g.overlapsRect(
        this.def.x - BLOWHOLE.coreHalfWidth,
        gy - coreHeight,
        this.def.x + BLOWHOLE.coreHalfWidth,
        gy + 6,
        -4,
      );

      // Scalding glowing magma core is lethal if Gary lingers or walks blindly into the erupting vent core;
      // riding the outer lifting plume while airborne or player-assisted soars cleanly into Tether air!
      const v = g.body.velocity;
      const grounded = g.grounded(now);
      const playerAssisted = now - g.lastGodTouchAt < 850;
      const safeSpeedPass =
        (!grounded && Math.abs(v.x) > 2.6) ||
        (now - g.lastGodTouchAt < 500 && Math.hypot(v.x, v.y) > 3.2);
      if (inCore && !safeSpeedPass && this.phaseProgress >= 0.12 && this.phaseProgress <= 0.88) {
        this.ctx.emit({ type: 'lavaSplash', x: g.x, y: g.y });
        this.ctx.killGary(g.line(CAUSES.blowhole), 'toasted', g);
        continue;
      }

      // Only engage the safe outer thermal lift if Gary is airborne above the fissure rim or recently assisted —
      // an unassisted grounded Gary walking straight into an erupting blowhole continues into the scalding core!
      const onGround = grounded && g.feetY >= gy - 18;
      if (onGround && !playerAssisted) continue;

      // Safe lifting outer thermal plume: adds sustained height & carries horizontal speed for Tether links!
      // Soften upward velocity near the top of the plume and grant generous landing grace so safe outer plumes never splat Gary.
      this.liftingGary = true;
      const heightFrac = Math.max(0, Math.min(1, (gy - g.y) / Math.max(1, curHeight)));
      const topEase = heightFrac > 0.72 ? Math.max(0.28, 1 - (heightFrac - 0.72) / 0.28) : 1;
      const maxVy = BLOWHOLE.outerMaxVy * (0.68 + 0.32 * topEase);
      const nextVy = Math.max(-maxVy, v.y - BLOWHOLE.outerLiftAccel * topEase);
      const nextVx = Math.min(GARY.maxGroundSpeed, Math.max(v.x, 3.6));
      Matter.Body.setVelocity(g.body, { x: nextVx, y: nextVy });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 1150);
      g.lastGroundAt = -1e9;
    }
  }

  reset(): void {
    this.phase = 'idle';
    this.phaseProgress = 0;
    this.capped = false;
    this.externalCapUntil = 0;
    this.liftingGary = false;
    this.pausedMs = 0;
    this.lastEruptCycle = -1;
    this.passed = false;
  }
}

export const BLOWHOLE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.blowholes ?? []).map((d) => new VolcanicBlowhole(ctx, d)),
};
