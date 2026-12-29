import Matter from 'matter-js';
import { GARY, UPDRAFT } from '../config';
import type { Pt, UpdraftDef } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/**
 * Natural rising Thermal Updraft column pouring out of a volcanic fissure or desert canyon vent.
 * - Active momentum sail: entering while airborne (via Gust, Nimbus, Tether, or Mushroom bounce)
 *   or with forward Gust momentum catches the thermal like a glider wing, soaring high and uphill!
 * - Cushions hard falls inside the column, without auto-solving ground hazards when left alone.
 */
export class ThermalUpdraft implements Hazard {
  readonly kind = 'updraft';
  readonly id = nextHazardId();
  readonly lureText = '';
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly x: number;
  readonly groundY: number;
  readonly width: number;
  readonly height: number;
  readonly lift: number;
  readonly forwardPush: number;
  readonly style: 'thermal' | 'canyon';
  frozen = false;
  /** True while Gary is actively soaring inside this updraft column. */
  liftingGary = false;

  constructor(
    private ctx: Ctx,
    readonly def: UpdraftDef,
  ) {
    this.x = def.x;
    this.groundY = ctx.terrain.heightAt(def.x);
    this.width = Math.max(48, def.width ?? UPDRAFT.width);
    this.height = Math.max(120, def.height ?? UPDRAFT.height);
    this.lift = def.lift ?? UPDRAFT.lift;
    this.forwardPush = def.forwardPush ?? UPDRAFT.forwardPush;
    this.style = def.style ?? 'thermal';
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.groundY - this.height * 0.4 };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.x + this.width + 100) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.x) < this.width * 0.45;
  }

  update(now: number): void {
    if (this.removed) return;

    const halfW = this.width / 2;
    this.frozen = this.ctx.powers.chronos.some((bubble) => {
      if (bubble.phase !== 'active') return false;
      const clampedY = Math.max(this.groundY - this.height, Math.min(this.groundY, bubble.y));
      return Math.hypot(bubble.x - this.x, bubble.y - clampedY) <= bubble.radius + halfW * 0.5;
    });

    this.liftingGary = false;
    if (this.frozen) return;

    for (const g of this.ctx.garys) {
      if (!g.alive) continue;

      const inX = Math.abs(g.x - this.x) <= halfW + GARY.radius * 0.6;
      const inY = g.y <= this.groundY + 8 && g.y >= this.groundY - this.height;
      if (!inX || !inY) continue;

      const v = g.body.velocity;
      const airborne = !g.grounded(now) && g.y < this.groundY - GARY.radius - 6;
      const gustBoosted = now - g.lastForwardGustAt < 950 || now - g.lastGodTouchAt < 750;
      if (!airborne && !gustBoosted) continue;

      this.liftingGary = true;
      const maxUp = gustBoosted ? UPDRAFT.maxLiftVy * 1.15 : UPDRAFT.maxLiftVy;
      const nextVy = Math.max(-maxUp, v.y - (gustBoosted ? this.lift * 1.35 : this.lift));
      const nextVx = gustBoosted
        ? Math.min(8.6, Math.max(v.x, this.forwardPush + 2.0))
        : Math.max(v.x, this.forwardPush);
      Matter.Body.setVelocity(g.body, { x: nextVx, y: nextVy });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 240);
      g.lastGroundAt = -1e9;
    }
  }

  reset(): void {
    this.frozen = false;
    this.liftingGary = false;
  }
}

export const UPDRAFT_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.updrafts ?? []).map((d) => new ThermalUpdraft(ctx, d)),
};
