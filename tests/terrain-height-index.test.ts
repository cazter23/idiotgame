import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVELS } from '../src/sim/level';
import type { Pt } from '../src/sim/level';
import { Sim } from '../src/sim/sim';

function referenceHeightAt(surface: readonly Pt[], x: number): number {
  let best = -Infinity;
  for (let i = 0; i < surface.length - 1; i++) {
    const a = surface[i];
    const b = surface[i + 1];
    if (a.x === b.x) continue;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    if (x < lo || x > hi) continue;
    const t = (x - a.x) / (b.x - a.x);
    best = Math.max(best, a.y + t * (b.y - a.y));
  }
  if (best === -Infinity) {
    const first = surface[0];
    const last = surface[surface.length - 1];
    return x < first.x ? first.y : last.y;
  }
  return best;
}

test('Terrain.heightAt bin index matches reference linear scan bit-for-bit across all LEVELS', () => {
  for (const level of LEVELS) {
    const sim = new Sim(level.id);
    const terrain = sim.terrain;
    const surface = terrain.surface;

    const samples: number[] = [];
    let minX = Infinity;
    let maxX = -Infinity;

    for (let i = 0; i < surface.length; i++) {
      const p = surface[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      samples.push(p.x, p.x - 1e-6, p.x + 1e-6, p.x - 0.5, p.x + 0.5);
      if (i < surface.length - 1) {
        samples.push((p.x + surface[i + 1].x) / 2);
      }
    }

    // Out-of-bounds and regular sweep across the full mountain.
    samples.push(minX - 500, minX - 1, maxX + 1, maxX + 500, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);
    for (let x = minX - 64; x <= maxX + 64; x += 37) {
      samples.push(x);
    }

    for (const x of samples) {
      const actual = terrain.heightAt(x);
      const expected = referenceHeightAt(surface, x);
      assert.equal(actual, expected, `${level.id}: heightAt(${x}) mismatch (got ${actual}, expected ${expected})`);
    }
    assert.equal(
      terrain.heightAt(Number.NaN),
      surface[surface.length - 1].y,
      `${level.id}: heightAt(NaN) should safely fall back without crashing`,
    );
  }
});
