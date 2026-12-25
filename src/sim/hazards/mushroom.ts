import Matter from 'matter-js';
import { GARY, MUSHROOM, TICK_MS } from '../config';
import type { MushroomDef, Pt } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/**
 * Giant elastic Jungle Cap Mushroom rooted into Mt. Sizzle's volcanic soil.
 * - Organic, non-lethal springboard: stepping or dropping onto the cap cushions falls and
 *   launches Gary cleanly up and uphill over Chompers or straight into Halo Tether swing height!
 */
export class BounceMushroom implements Hazard {
  readonly kind = 'mushroom';
  readonly id = nextHazardId();
  readonly lureText = '';
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly x: number;
  readonly groundY: number;
  readonly radius: number;
  readonly bounceVy: number;
  readonly bounceVx: number;
  /** 0..1 squash-and-stretch recoil animation value (read by MushroomView). */
  squash = 0;

  private lastBounceAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: MushroomDef,
  ) {
    this.x = def.x;
    this.groundY = ctx.terrain.heightAt(def.x);
    this.radius = Math.max(24, def.radius ?? MUSHROOM.radius);
    this.bounceVy = def.bounceVy ?? MUSHROOM.bounceVy;
    this.bounceVx = def.bounceVx ?? MUSHROOM.bounceVx;
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.groundY - 22 };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.x + this.radius + 90) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.x) < this.radius + 12;
  }

  update(now: number): void {
    if (this.removed) return;
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - TICK_MS / 340);
    }

    const g = this.ctx.gary;
    if (!g.alive || now - this.lastBounceAt < MUSHROOM.cooldownMs) return;

    const capY = this.groundY - 24;
    const withinX = Math.abs(g.x - this.x) <= this.radius + GARY.radius * 0.65;
    const onCap = g.y + GARY.radius >= capY - 14 && g.y <= this.groundY + 4 && g.body.velocity.y >= -1.5;
    if (!withinX || !onCap) return;

    this.lastBounceAt = now;
    this.squash = 1;
    g.interruptPray(now);
    const nextVx = Math.max(g.body.velocity.x * 0.85, this.bounceVx);
    Matter.Body.setVelocity(g.body, { x: nextVx, y: -this.bounceVy });
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
    g.lastGroundAt = -1e9;
    this.ctx.emit({ type: 'mushroomBounce', x: this.x, y: capY });
  }

  reset(): void {
    this.squash = 0;
    this.lastBounceAt = -1e9;
  }
}

export const MUSHROOM_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.mushrooms ?? []).map((d) => new BounceMushroom(ctx, d)),
};
