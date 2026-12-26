import Matter from 'matter-js';
import { GARY, MUSHROOM, TICK_MS } from '../config';
import type { MushroomDef, Pt } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/** Height from ground to the top peak of the mushroom cap dome (matches MushroomView geometry). */
export function mushroomCapTopOffset(radius: number): number {
  return 25 + radius * 0.72;
}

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

  get capTopY(): number {
    return this.groundY - mushroomCapTopOffset(this.radius);
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.capTopY };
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
    if (!g.alive || this.ctx.won || g.inRespawnProtection(now) || now - this.lastBounceAt < MUSHROOM.cooldownMs) return;

    const dx = Math.abs(g.x - this.x);
    if (dx > this.radius + GARY.radius * 0.45) return;

    // Parabolic cap dome height at Gary's horizontal offset so edges lower cleanly and walking past the narrow stalk never bounces.
    const u = Math.min(1, dx / (this.radius + GARY.radius * 0.45));
    const domeY = this.groundY - 25 - this.radius * 0.72 * Math.sqrt(Math.max(0, 1 - u * u));
    const underCap = dx <= this.radius * 0.92 && g.feetY >= domeY - 12 && g.feetY <= this.groundY + 4;
    const rimDrop =
      dx > this.radius * 0.92 &&
      g.feetY >= domeY - 12 &&
      g.feetY <= this.groundY - 8 &&
      g.previousFeetY <= domeY + 20;
    if (g.body.velocity.y < -1.5 || (!underCap && !rimDrop)) return;

    this.lastBounceAt = now;
    this.squash = 1;
    g.interruptPray(now);
    // Preserve useful incoming horizontal momentum cleanly through mushroom contact!
    const nextVx = Math.min(GARY.maxGroundSpeed, Math.max(g.body.velocity.x * 1.04, this.bounceVx));
    Matter.Body.setVelocity(g.body, { x: nextVx, y: -this.bounceVy });
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
    g.lastGroundAt = -1e9;
    this.ctx.emit({ type: 'mushroomBounce', x: this.x, y: domeY });
  }

  reset(): void {
    this.squash = 0;
    this.lastBounceAt = -1e9;
  }
}

export const MUSHROOM_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.mushrooms ?? []).map((d) => new BounceMushroom(ctx, d)),
};
