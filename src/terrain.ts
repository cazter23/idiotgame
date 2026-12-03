import Phaser from 'phaser';
import type { Pt } from './level';

const THICKNESS = 60;

/** The ground: a chain of static slabs that follow the surface polyline. */
export class Terrain {
  readonly bodies: MatterJS.BodyType[] = [];

  constructor(
    scene: Phaser.Scene,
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
      const body = scene.matter.add.rectangle(cx, cy, len + 6, THICKNESS, {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        friction: 0.9,
        label: 'ground',
      });
      this.bodies.push(body);
    }
  }

  /** Surface height at x (the lowest walkable surface if there are vertical walls). */
  heightAt(x: number): number {
    let best = Infinity;
    let found = false;
    for (let i = 0; i < this.surface.length - 1; i++) {
      const a = this.surface[i];
      const b = this.surface[i + 1];
      if (a.x === b.x) continue;
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x);
      if (x < lo || x > hi) continue;
      const t = (x - a.x) / (b.x - a.x);
      const y = a.y + t * (b.y - a.y);
      // Prefer the highest-y (deepest) match only when we're strictly inside a gap.
      if (!found || y > best) best = y;
      found = true;
    }
    if (!found) {
      const first = this.surface[0];
      const last = this.surface[this.surface.length - 1];
      return x < first.x ? first.y : last.y;
    }
    return best;
  }

  draw(g: Phaser.GameObjects.Graphics, bottom: number) {
    const pts = this.surface;
    // Rock body.
    g.fillStyle(0x5b4a3f, 1);
    g.beginPath();
    g.moveTo(pts[0].x, bottom);
    for (const p of pts) g.lineTo(p.x, p.y);
    g.lineTo(pts[pts.length - 1].x, bottom);
    g.closePath();
    g.fillPath();

    // Darker strata bands for a bit of depth.
    g.fillStyle(0x4a3c33, 1);
    g.beginPath();
    g.moveTo(pts[0].x, bottom);
    for (const p of pts) g.lineTo(p.x, p.y + 70);
    g.lineTo(pts[pts.length - 1].x, bottom);
    g.closePath();
    g.fillPath();

    // Grass lip on walkable (non-vertical) segments.
    g.lineStyle(8, 0x6fbf4a, 1);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(b.x - a.x) < 2) continue;
      g.lineBetween(a.x, a.y + 2, b.x, b.y + 2);
    }
  }
}
