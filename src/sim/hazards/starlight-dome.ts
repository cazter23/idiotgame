import Matter from 'matter-js';
import { STARLIGHT_DOME, TICK_MS } from '../config';
import type { Gary } from '../gary';
import type { Pt, StarlightDomeDef } from '../level';
import { LINES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type NoticeSteering } from './hazard';

/**
 * Shimmering translucent Zero-G Starlight Dome (Heaven HR Weightlessness Dept.).
 * - Non-lethal physics-bending sky bubble where gravity drops to ~16% for Gary AND dynamic sky boulders.
 * - Gary moon-hops blissfully ("ooh floaty!!") carrying his entry velocity across huge celestial sky-gaps.
 * - Gust becomes an astronaut glide, Tether enables orbital slingshots, Boulder falls in dreamy slow-mo
 *   (acting as floating stepping stones or slow-mo bowling), Nimbus ricochets cleanly, and Chrono gives Slipstream.
 */
export class StarlightDome implements Hazard {
  readonly kind = 'starlightDome';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly noticeStyle = 'skyward' as const;
  readonly lureRadius = STARLIGHT_DOME.lureRadius;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly gravityScale: number;
  readonly driftVx: number;
  readonly driftVy: number;

  /** True while Gary is floating inside this Starlight Dome. */
  garyInside = false;
  /** Gentle continuous rotation phase for astrolabe rings in view. */
  spinPhase = 0;

  private lastEnterCueAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: StarlightDomeDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh floaty!!';
    this.x = def.x;
    this.y = def.y;
    this.radius = Math.max(110, def.radius ?? STARLIGHT_DOME.radius);
    this.gravityScale = Math.max(0.05, Math.min(0.6, def.gravityScale ?? STARLIGHT_DOME.gravityScale));
    this.driftVx = def.driftVx ?? 0.04;
    this.driftVy = def.driftVy ?? -0.025;
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.y };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.x + this.radius + 90) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'keepMoving', speedFactor: 1.0, act: 'zeroGFloat' };
  }

  obsess(): boolean {
    return false;
  }

  containsPoint(px: number, py: number): boolean {
    return Math.hypot(px - this.x, py - this.y) <= this.radius;
  }

  applyFieldForce(body: Matter.Body, gravityY: number, engineGravityScale: number, isGary: boolean): void {
    this.applyBuoyancy(body, gravityY, engineGravityScale, isGary);
  }

  /**
   * Counteract `(1 - gravityScale)` of Matter.js world gravity for a dynamic body inside the dome.
   * Called from Sim.tick() right before Matter.Engine.update() so gravity stays pure and deterministic.
   */
  applyBuoyancy(body: Matter.Body, gravityY: number, engineGravityScale: number, isGary: boolean): void {
    if (body.isStatic) return;
    if (!this.containsPoint(body.position.x, body.position.y)) return;

    const counter = (1 - this.gravityScale) * body.mass * gravityY * engineGravityScale;
    Matter.Body.applyForce(body, body.position, { x: 0, y: -counter });

    // Gentle low-G air drag + subtle directional drift so Gary floats gracefully across celestial chasms.
    const vx = body.velocity.x * STARLIGHT_DOME.airDrag + (isGary ? this.driftVx : 0);
    const vy = body.velocity.y * 0.985 + (isGary ? this.driftVy : 0);
    const speed = Math.hypot(vx, vy);
    const cap = STARLIGHT_DOME.maxFloatSpeed;
    if (speed > cap) {
      const k = cap / speed;
      Matter.Body.setVelocity(body, { x: vx * k, y: vy * k });
    } else {
      Matter.Body.setVelocity(body, { x: vx, y: vy });
    }
  }

  update(now: number): void {
    if (this.removed) return;
    this.spinPhase += TICK_MS * 0.0012;
    let anyInside = false;
    for (const g of this.ctx.garys) {
      const inside = g.alive && this.containsPoint(g.x, g.y);
      if (inside) {
        anyInside = true;
        g.inZeroG = true;
        g.act = 'zeroGFloat';
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 260);
        if (!this.garyInside && now - this.lastEnterCueAt >= 1800) {
          this.lastEnterCueAt = now;
          this.ctx.emit({ type: 'zeroGEnter', x: g.x, y: g.y });
          if (!g.target && now >= g.speech.until) {
            g.say(g.line(LINES.lure.starlightDome!), 1300, 'babble');
          }
        }
      }
    }
    this.garyInside = anyInside;
  }

  reset(): void {
    this.garyInside = false;
    this.lastEnterCueAt = -1e9;
    this.passed = false;
    this.ignoredUntil = 0;
  }
}

export const STARLIGHT_DOME_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.starlightDomes ?? []).map((def) => new StarlightDome(ctx, def)),
};
