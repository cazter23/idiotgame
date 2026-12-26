import Matter from 'matter-js';
import { CAT, ICE } from './config';
import type { IceZoneDef, PlatformDef, PowderZoneDef, Pt, ScreeZoneDef } from './level';

const THICKNESS = 60;

/** Insert vertices into a polyline wherever it crosses an ice-zone boundary (for crisp physics & visual edges). */
export function splitPolylineAtIce(surface: readonly Pt[], iceZones: readonly IceZoneDef[]): Pt[] {
  if (iceZones.length === 0 || surface.length < 2) return [...surface];
  const out: Pt[] = [surface[0]];
  for (let i = 0; i < surface.length - 1; i++) {
    const a = surface[i];
    const b = surface[i + 1];
    const dx = b.x - a.x;
    if (Math.abs(dx) >= 1) {
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x);
      const cuts: number[] = [];
      for (const z of iceZones) {
        if (z.x1 > lo + 0.5 && z.x1 < hi - 0.5) cuts.push(z.x1);
        if (z.x2 > lo + 0.5 && z.x2 < hi - 0.5) cuts.push(z.x2);
      }
      cuts.sort((u, v) => (dx > 0 ? u - v : v - u));
      let prevX = a.x;
      for (const cx of cuts) {
        if (Math.abs(cx - prevX) < 0.5) continue;
        const t = (cx - a.x) / dx;
        out.push({ x: cx, y: a.y + t * (b.y - a.y) });
        prevX = cx;
      }
    }
    out.push(b);
  }
  return out;
}

/** The ground: a chain of static slabs that follow the surface polyline plus optional elevated platforms. */
export class Terrain {
  readonly bodies: Matter.Body[] = [];
  readonly platformBodies: Matter.Body[] = [];
  readonly platforms: readonly PlatformDef[];
  readonly iceZones: readonly IceZoneDef[];
  readonly powderZones: readonly PowderZoneDef[];
  readonly screeZones: readonly ScreeZoneDef[];

  constructor(
    world: Matter.World,
    readonly surface: Pt[],
    iceZones: readonly IceZoneDef[] = [],
    platforms: readonly PlatformDef[] = [],
    powderZones: readonly PowderZoneDef[] = [],
    screeZones: readonly ScreeZoneDef[] = [],
  ) {
    this.iceZones = iceZones;
    this.platforms = platforms;
    this.powderZones = powderZones;
    this.screeZones = screeZones;
    const pts = splitPolylineAtIce(surface, iceZones);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const isIce = Math.abs(dx) >= 1 && this.isIceAt((a.x + b.x) / 2);
      // Normal pointing into the ground (rotate the direction +90° in screen space).
      const nx = -dy / len;
      const ny = dx / len;
      const cx = (a.x + b.x) / 2 + (nx * THICKNESS) / 2;
      const cy = (a.y + b.y) / 2 + (ny * THICKNESS) / 2;
      const body = Matter.Bodies.rectangle(cx, cy, len + 6, THICKNESS, {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        friction: 0.9,
        label: isIce ? 'ice' : 'ground',
      });
      // Matter.js Body.setStatic() resets friction to 1 inside Bodies.rectangle, so apply ice friction afterwards.
      if (isIce) {
        body.friction = ICE.friction;
        body.frictionStatic = 0;
      }
      this.bodies.push(body);
    }
    for (const p of platforms) {
      const w = Math.max(16, p.x2 - p.x1);
      const h = p.thickness ?? 18;
      const isIce = p.style === 'ice';
      const body = Matter.Bodies.rectangle((p.x1 + p.x2) / 2, p.y + h / 2, w, h, {
        isStatic: true,
        friction: 0.85,
        label: isIce ? 'ice' : 'platform',
        collisionFilter: {
          category: p.solid ? CAT.default : CAT.oneWay,
          mask: 0xffffffff,
          group: 0,
        },
      });
      if (isIce) {
        body.friction = ICE.friction;
        body.frictionStatic = 0;
      }
      this.platformBodies.push(body);
    }
    Matter.Composite.add(world, [...this.bodies, ...this.platformBodies]);
  }

  /** True when Gary should pass cleanly up through one-way jump-through ledges (rising or already below ledge top). */
  shouldPhaseOneWay(x: number, y: number, vy: number, radius: number, prevY = y): boolean {
    if (this.platforms.length === 0) return false;
    if (vy < -0.35) return true;
    const feetY = y + radius;
    const prevFeetY = prevY + radius;
    for (const p of this.platforms) {
      if (p.solid) continue;
      if (x + radius < p.x1 - 4 || x - radius > p.x2 + 4) continue;
      // Swept guard: if Gary was above the ledge on the previous tick, keep it solid so fast falls never tunnel.
      if (prevFeetY <= p.y + 8) continue;
      // Feet were already below the top surface of an overlapping one-way ledge -> phase cleanly through it.
      if (feetY > p.y + 8 && y - radius < p.y + (p.thickness ?? 18) + 8) return true;
    }
    return false;
  }

  /** True if x falls within any icy terrain stretch. */
  isIceAt(x: number): boolean {
    for (const z of this.iceZones) {
      if (x >= z.x1 && x <= z.x2) return true;
    }
    return false;
  }

  /** True if x falls within a deep fluffy snow Powder Drift landing zone. */
  isPowderAt(x: number): boolean {
    for (const z of this.powderZones) {
      if (x >= z.x1 && x <= z.x2) return true;
    }
    return false;
  }

  /** True if x falls within a loose alpine scree / shifting sand slope. */
  isScreeAt(x: number): boolean {
    for (const z of this.screeZones) {
      if (x >= z.x1 && x <= z.x2) return true;
    }
    return false;
  }

  /** Ground slope at x in radians (y down, so uphill to the right is negative). */
  slopeAt(x: number) {
    return Math.atan2(this.heightAt(x + 10) - this.heightAt(x - 10), 20);
  }

  /** Surface height at x (the deepest surface if there are vertical walls, e.g. a chasm floor). */
  heightAt(x: number): number {
    let best = -Infinity;
    for (let i = 0; i < this.surface.length - 1; i++) {
      const a = this.surface[i];
      const b = this.surface[i + 1];
      if (a.x === b.x) continue;
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x);
      if (x < lo || x > hi) continue;
      const t = (x - a.x) / (b.x - a.x);
      best = Math.max(best, a.y + t * (b.y - a.y));
    }
    if (best === -Infinity) {
      const first = this.surface[0];
      const last = this.surface[this.surface.length - 1];
      return x < first.x ? first.y : last.y;
    }
    return best;
  }
}
