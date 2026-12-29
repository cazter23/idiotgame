import Matter from 'matter-js';
import { CAT, GARY, ROTATING_SLAB, TICK_MS } from '../config';
import type { Pt, RotatingSlabDef } from '../level';
import type { Gary } from '../gary';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/**
 * Massive carved temple stone mechanism rotating deterministically on a visible bronze axle.
 *
 * - Across its rotation it forms a walkable slope, temporary bridge, rising launch edge, and
 *   physical Solar Prism shade canopy!
 * - Uses a single deterministic Matter.js collider aligned with the visual slab (one-way so it
 *   supports Gary smoothly on top and NEVER pins or crushes him into the floor underneath).
 * - Chrono Bubble holds any favorable angle (bridge, launch ramp, or prism shade) and resumes
 *   smoothly with zero snap-back or energy multiplication at the pivot.
 */
export class RotatingSlab implements Hazard {
  readonly kind = 'rotatingSlab';
  readonly id = nextHazardId();
  readonly lureText = '';
  readonly lureRadius = 0;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly body: Matter.Body;
  readonly pivotX: number;
  readonly pivotY: number;
  readonly length: number;
  readonly thickness: number;
  readonly mode: 'seesaw' | 'continuous';
  readonly maxAngle: number;
  readonly periodMs: number;
  readonly phaseOffsetMs: number;
  readonly dir: 1 | -1;

  /** Current angle in radians (sim coords: positive = clockwise, right end lowers, left end rises). */
  angle = 0;
  /** Current angular velocity in rad/tick. */
  omega = 0;
  /** True while held stationary inside an active Chrono Bubble. */
  frozen = false;

  private pausedMs = 0;
  private lastLaunchAt = -1e9;
  /** External pause state flipped by linked custom triggerPads. */
  private triggerPaused = false;

  constructor(
    private ctx: Ctx,
    readonly def: RotatingSlabDef,
  ) {
    this.pivotX = def.pivotX;
    this.pivotY = def.pivotY;
    this.length = Math.max(110, def.length);
    this.thickness = Math.max(14, def.thickness ?? ROTATING_SLAB.thickness);
    this.mode = def.mode ?? 'seesaw';
    this.maxAngle = Math.max(0.18, Math.min(0.85, def.maxAngle ?? 0.52));
    this.periodMs = Math.max(2400, def.periodMs ?? ROTATING_SLAB.periodMs);
    this.phaseOffsetMs = def.phaseOffsetMs ?? 0;
    this.dir = def.dir ?? 1;

    this.angle = this.sampleAngle(0);
    this.body = Matter.Bodies.rectangle(this.pivotX, this.pivotY, this.length, this.thickness, {
      isStatic: true,
      angle: this.angle,
      friction: 0.2,
      label: 'rotatingSlab',
      collisionFilter: {
        category: CAT.oneWay,
        mask: 0xffffffff,
        group: 0,
      },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  private sampleAngle(elapsedMs: number): number {
    const phase = ((elapsedMs + this.phaseOffsetMs) / this.periodMs) * Math.PI * 2;
    if (this.mode === 'continuous') {
      return (phase * this.dir) % (Math.PI * 2);
    }
    return Math.sin(phase) * this.maxAngle;
  }

  lurePoint(): Pt {
    return { x: this.pivotX, y: this.pivotY };
  }

  alluring(): boolean {
    return false;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.pivotX + this.length * 0.5 + 110) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  owns(body: Matter.Body): boolean {
    return body === this.body;
  }

  /** Transform a world point into the slab's local frame (u along length, v perpendicular, +v down). */
  toLocal(px: number, py: number): { u: number; v: number } {
    const dx = px - this.pivotX;
    const dy = py - this.pivotY;
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    return { u: dx * c + dy * s, v: -dx * s + dy * c };
  }

  /** Toggle pause state from a linked custom triggerPad. */
  triggerToggle(): void {
    this.triggerPaused = !this.triggerPaused;
  }

  update(now: number): void {
    if (this.removed) return;

    // Chrono Bubble freezes the slab cleanly at its current angle (preserving phase with zero snap-back).
    const frozenByChrono = this.ctx.powers.chronos.some((bubble) => {
      if (bubble.phase !== 'active') return false;
      const loc = this.toLocal(bubble.x, bubble.y);
      const halfL = this.length * 0.5;
      const clampedU = Math.max(-halfL, Math.min(halfL, loc.u));
      const dist = Math.hypot(loc.u - clampedU, loc.v);
      return dist <= bubble.radius + this.thickness * 0.5;
    });

    if (frozenByChrono || this.triggerPaused) {
      this.frozen = true;
      this.pausedMs += TICK_MS;
      this.omega = 0;
    } else {
      this.frozen = false;
      const prevAngle = this.angle;
      this.angle = this.sampleAngle(Math.max(0, now - this.pausedMs));
      let dAngle = this.angle - prevAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      this.omega = dAngle;
      Matter.Body.setPosition(this.body, { x: this.pivotX, y: this.pivotY });
      Matter.Body.setAngle(this.body, this.angle);
    }

    // Only collide as a walkable surface when the slab is within a traversable slope (<= 52 deg from horizontal).
    const cosA = Math.cos(this.angle);
    const walkable = Math.abs(cosA) >= 0.62;
    const halfL = this.length * 0.5;
    const halfT = this.thickness * 0.5;
    // When rotated past +-90 deg (continuous mode), local +v points world-UP instead of world-DOWN.
    // Normalizing by sideSign keeps topDist > 0 strictly for the physically upper face.
    const sideSign = cosA >= 0 ? 1 : -1;
    let canSolidify = walkable;
    for (const g of this.ctx.garys) {
      if (!g.alive) continue;
      const loc = this.toLocal(g.x, g.y);
      const upperLocalV = loc.v * sideSign;
      const topDist = -(upperLocalV + halfT);
      const overlappingInterior = Math.abs(loc.u) <= halfL + GARY.radius * 0.8 && Math.abs(loc.v) < halfT + GARY.radius * 0.55;
      if (overlappingInterior && topDist < -4) canSolidify = false;
    }
    this.body.collisionFilter.mask = canSolidify ? 0xffffffff : 0;
    if (!walkable) return;

    for (const g of this.ctx.garys) {
      if (!g.alive) continue;
      const loc = this.toLocal(g.x, g.y);
      const upperLocalV = loc.v * sideSign;
      const topDist = -(upperLocalV + halfT); // positive when Gary is above the upper face

      const onTop =
        Math.abs(loc.u) <= halfL + GARY.radius * 0.4 &&
        topDist >= -6 &&
        topDist <= GARY.radius + 10 &&
        g.body.velocity.y >= -2.5;

      if (!onTop) continue;

      // Ground Gary cleanly on the rotating stone deck.
      g.lastGroundAt = now;
      g.lastSolidAt = now;
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 140);

      // Impart surface motion safely without pivot energy multiplication!
      if (!this.frozen && Math.abs(this.omega) > 1e-4) {
        // Tangential vertical velocity of point u along the slab:
        // In sim coords (+angle = clockwise): y = pivotY + u * sin(angle) -> dy/dt = omega * u * cos(angle).
        const surfVy = this.omega * loc.u * cosA;
        if (
          surfVy < -1.05 &&
          Math.abs(loc.u) >= ROTATING_SLAB.minLaunchRadius &&
          now - this.lastLaunchAt >= ROTATING_SLAB.launchCooldownMs
        ) {
          // Rising edge launch! Converts natural slab rotation into a crisp uphill vault.
          this.lastLaunchAt = now;
          const launchVy = Math.max(-ROTATING_SLAB.maxLaunchVy, surfVy * 3.4 - 5.2);
          const launchVx = Math.min(9.6, Math.max(g.body.velocity.x, 5.2 + Math.abs(surfVy) * 1.4));
          Matter.Body.setVelocity(g.body, { x: launchVx, y: launchVy });
          g.lastGroundAt = -1e9;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 450);
        }
      }
    }
  }

  /** Upper-surface Y at world x when walkable, or null if x is outside the slab's horizontal span. */
  surfaceYAt(px: number): { topY: number; botY: number } | null {
    const cosA = Math.cos(this.angle);
    if (Math.abs(cosA) < 0.62) return null;
    const u = (px - this.pivotX) / cosA;
    const halfL = this.length * 0.5;
    if (Math.abs(u) > halfL + GARY.radius * 0.6) return null;
    const centerY = this.pivotY + u * Math.sin(this.angle);
    const halfVert = (this.thickness * 0.5) / Math.abs(cosA);
    return { topY: centerY - halfVert, botY: centerY + halfVert };
  }

  reset(): void {
    this.pausedMs = 0;
    this.frozen = false;
    this.triggerPaused = false;
    this.omega = 0;
    this.lastLaunchAt = -1e9;
    this.passed = false;
    this.angle = this.sampleAngle(0);
    Matter.Body.setPosition(this.body, { x: this.pivotX, y: this.pivotY });
    Matter.Body.setAngle(this.body, this.angle);
    this.body.collisionFilter.mask = Math.abs(Math.cos(this.angle)) >= 0.62 ? 0xffffffff : 0;
  }
}

export const ROTATING_SLAB_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.rotatingSlabs ?? []).map((d) => new RotatingSlab(ctx, d)),
};
