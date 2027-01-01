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
 * - Gary contacts are swept in the rotating frame independently for each player.
 * - Chrono Bubble holds any favorable angle (bridge, launch ramp, or prism shade) and resumes
 *   smoothly with zero snap-back or energy multiplication at the pivot.
 */
export class RotatingSlab implements Hazard {
  readonly kind = 'rotatingSlab';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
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
  private readonly lastLaunchAt = new Map<Gary, number>();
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
        mask: 0xffffffff & ~CAT.gary,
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
  toLocal(px: number, py: number, angle = this.angle): { u: number; v: number } {
    const dx = px - this.pivotX;
    const dy = py - this.pivotY;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { u: dx * c + dy * s, v: -dx * s + dy * c };
  }

  onTrigger(): void {
    this.triggerToggle();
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

    // Keep the Matter body for other objects. Gary's shared one-way mask
    // cannot distinguish two riders on opposite faces of a moving slab.
    this.ctx.afterStep(() => {
      for (const g of this.ctx.garys) this.resolveContact(g, now);
    });
  }

  private resolveContact(g: Gary, now: number) {
    const r = GARY.radius;
    if (this.removed || !g.alive || g.trap || Math.abs(g.x - this.pivotX) > this.length / 2 + r + this.thickness) return;
    const prev = this.toLocal(g.previousX, g.previousY, this.angle - this.omega);
    const cur = this.toLocal(g.x, g.y);
    const halfL = this.length / 2, halfT = this.thickness / 2;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);

    // Sweep the circle against both broad faces, including inverted and
    // near-vertical poses. The previous side wins even after a fast crossing.
    const side = Math.sign(prev.v) || -1;
    const reach = halfT + r;
    const depth = reach - side * cur.v;
    const travel = side * (prev.v - cur.v);
    const t = travel > 0 ? Math.max(0, 1 - depth / travel) : 0;
    const hitU = prev.u + (cur.u - prev.u) * t;
    let nx: number, ny: number, push: number;
    if (depth >= 0 && Math.abs(hitU) <= halfL && Math.abs(prev.v) >= halfT) {
      nx = -s * side;
      ny = c * side;
      push = depth;
    } else {
      // Rounded end contact lets Gary slide off the tip without catching air.
      const du = cur.u - Math.max(-halfL, Math.min(halfL, cur.u));
      const dv = cur.v - Math.max(-halfT, Math.min(halfT, cur.v));
      const distance = Math.hypot(du, dv);
      if (distance >= r || distance === 0) return;
      nx = (du * c - dv * s) / distance;
      ny = (du * s + dv * c) / distance;
      push = r - distance;
    }

    const x = g.x + nx * push, y = g.y + ny * push;
    // Yield underneath a closing gap instead of forcing Gary into terrain.
    if (ny > 0 && y + r > this.ctx.terrain.heightAt(x)) return;
    Matter.Body.setPosition(g.body, { x, y });
    const v = g.body.velocity;
    const relative = (v.x + this.omega * (y - this.pivotY)) * nx +
      (v.y - this.omega * (x - this.pivotX)) * ny;
    if (relative < 0) Matter.Body.setVelocity(g.body, { x: v.x - relative * nx, y: v.y - relative * ny });
    if (ny > -0.62 || relative > 0) return;
    g.lastGroundAt = g.lastSolidAt = now;
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 140);

    // Only a real landing on a rising outer edge can trigger a vault.
    const surfVy = this.omega * cur.u * c;
    if (surfVy < -1.05 && Math.abs(cur.u) >= ROTATING_SLAB.minLaunchRadius &&
        now - (this.lastLaunchAt.get(g) ?? -Infinity) >= ROTATING_SLAB.launchCooldownMs) {
      this.lastLaunchAt.set(g, now);
      const launchVy = Math.max(-ROTATING_SLAB.maxLaunchVy, surfVy * 3.4 - 5.2);
      const launchVx = Math.min(9.6, Math.max(g.body.velocity.x, 5.2 + Math.abs(surfVy) * 1.4));
      Matter.Body.setVelocity(g.body, { x: launchVx, y: launchVy });
      g.lastGroundAt = -1e9;
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 450);
    }
  }

  reset(): void {
    this.pausedMs = 0;
    this.frozen = false;
    this.triggerPaused = false;
    this.omega = 0;
    this.lastLaunchAt.clear();
    this.passed = false;
    this.angle = this.sampleAngle(0);
    Matter.Body.setPosition(this.body, { x: this.pivotX, y: this.pivotY });
    Matter.Body.setAngle(this.body, this.angle);
  }
}

export const ROTATING_SLAB_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.rotatingSlabs ?? []).map((d) => new RotatingSlab(ctx, d)),
};
