import Matter from 'matter-js';
import type { Pt } from './level';

const THICKNESS = 60;

/** The ground: a chain of static slabs that follow the surface polyline. */
export class Terrain {
  readonly bodies: Matter.Body[] = [];

  constructor(
    world: Matter.World,
    readonly surface: Pt[],
  ) {
    for (let i = 0; i < surface.length - 1; i++) {
      const a = surface[i];
      const b = surface[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      // Normal pointing into the ground (rotate the direction +90° in screen space).
      const nx = -dy / len;
      const ny = dx / len;
      const cx = (a.x + b.x) / 2 + (nx * THICKNESS) / 2;
      const cy = (a.y + b.y) / 2 + (ny * THICKNESS) / 2;
      const body = Matter.Bodies.rectangle(cx, cy, len + 6, THICKNESS, {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        friction: 0.9,
        label: 'ground',
      });
      this.bodies.push(body);
    }
    Matter.Composite.add(world, this.bodies);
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
