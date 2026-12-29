import Matter from 'matter-js';
import { CAT, GARY, MUSHROOM, TICK_MS } from '../config';
import type { MushroomDef, Pt } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/** Height from ground to the top peak of the mushroom cap dome (matches MushroomView geometry). */
export function mushroomCapTopOffset(radius: number): number {
  return 25 + radius * 0.72;
}

/**
 * Giant elastic Jungle Cap Mushroom rooted into Mt. Sizzle's volcanic soil.
 * - Solid elastic cap collider so Gary never phases through the mushroom mesh.
 * - Two-tier bounce: walking lazily into a mushroom gives a small hop cleanly over the cap onto
 *   the low trail; landing on top from above or after a Gust/Tether triggers the full Super-Bounce
 *   onto High Canopy Decks or into Halo Tether swing height.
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
  readonly capBody: Matter.Body;
  /** 0..1 squash-and-stretch recoil animation value (read by MushroomView). */
  squash = 0;

  private lastBounceAtByGary = new WeakMap<Gary, number>();

  constructor(
    private ctx: Ctx,
    readonly def: MushroomDef,
  ) {
    this.x = def.x;
    this.groundY = def.y ?? ctx.terrain.heightAt(def.x);
    this.radius = Math.max(24, def.radius ?? MUSHROOM.radius);
    this.bounceVy = def.bounceVy ?? MUSHROOM.bounceVy;
    this.bounceVx = def.bounceVx ?? MUSHROOM.bounceVx;

    // One-way elastic cap collider at the dome crown so descending Gary & objects physically land on the cap
    // while uphill hops clear cleanly over the dome without bonking backward off the underside.
    const capY = this.groundY - 25 - this.radius * 0.42;
    const slope = def.y !== undefined ? 0 : ctx.terrain.slopeAt(def.x);
    this.capBody = Matter.Bodies.rectangle(this.x, capY, this.radius * 1.5, 14, {
      isStatic: true,
      chamfer: { radius: 5 },
      restitution: 0.4,
      friction: 0.2,
      angle: slope * 0.32,
      label: 'mushroomCap',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    Matter.Composite.add(ctx.world, this.capBody);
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

  owns(body: Matter.Body): boolean {
    return body === this.capBody;
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.x) < this.radius + 12;
  }

  update(now: number): void {
    if (this.removed) return;
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - TICK_MS / 340);
    }

    if (this.ctx.won) return;

    for (const g of this.ctx.garys) {
      // Non-lethal springboards always stay active during respawn protection so Gary never phases through them after respawning.
      const lastBounce = this.lastBounceAtByGary.get(g) ?? -1e9;
      if (!g.alive || now - lastBounce < MUSHROOM.cooldownMs) continue;

      const dx = Math.abs(g.x - this.x);
      const reachX = this.radius + GARY.radius * 0.55;
      if (dx > reachX) continue;

      const grounded = g.grounded(now);
      const playerAssisted = now - g.lastGodTouchAt < 900;
      // Only ignore when already skyrocketing upward (never when walking uphill at high Zeal or lightly gusted onto the cap).
      if (!grounded && g.body.velocity.y < (playerAssisted ? -7.5 : -2.2)) continue;

      // Parabolic cap dome height at Gary's horizontal offset; compare against local terrain so steep downhill approaches never miss.
      const u = Math.min(1, dx / reachX);
      const domeY = this.groundY - 25 - this.radius * 0.72 * Math.sqrt(Math.max(0, 1 - u * u));
      const localGroundY =
        this.def.y !== undefined ? this.groundY : Math.max(this.groundY, this.ctx.terrain.heightAt(g.x));
      const inCapBand = g.feetY >= domeY - 16 && g.feetY <= localGroundY + 12;
      if (!inCapBand) continue;

      // Two-tier springboard: airborne drop-in or recent player assist triggers the full Super-Bounce;
      // an unassisted grounded walk gives a small elastic hop cleanly over the cap onto the low trail.
      const airborneDrop = !grounded && g.feetY <= domeY + 26;
      const superBounce = playerAssisted || airborneDrop;

      this.lastBounceAtByGary.set(g, now);
      this.squash = superBounce ? 1 : 0.65;
      g.interruptPray(now);

      const targetVy = superBounce ? this.bounceVy : MUSHROOM.walkHopVy;
      const targetVx = superBounce ? this.bounceVx : MUSHROOM.walkHopVx;
      const nextVx = Math.min(GARY.maxGroundSpeed, Math.max(g.body.velocity.x * (superBounce ? 1.04 : 1.0), targetVx));
      Matter.Body.setVelocity(g.body, { x: nextVx, y: -targetVy });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + (superBounce ? 520 : 320));
      g.lastGroundAt = -1e9;
      this.ctx.emit({ type: 'mushroomBounce', x: this.x, y: domeY });
    }
  }

  reset(): void {
    this.squash = 0;
    this.lastBounceAtByGary = new WeakMap<Gary, number>();
  }
}

export const MUSHROOM_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.mushrooms ?? []).map((d) => new BounceMushroom(ctx, d)),
};
