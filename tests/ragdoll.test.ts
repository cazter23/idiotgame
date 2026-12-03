// Deaths turn Gary into a ragdoll. Whatever killed him, it must hold together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Sim } from '../src/sim/sim';
import { mountain, run, runUntilDeath, ticks } from './helpers';

const DEATHS: [string, number, (sim: Sim) => void][] = [
  ['drowned', 650, () => {}],
  ['mauled', 1700, () => {}],
  ['spiked', 2500, () => {}],
  ['flattened', 3100, () => {}],
  [
    'smitten',
    300,
    (sim) => {
      ticks(sim, 30);
      sim.gary.setState('pray', sim.now);
      sim.powers.dropBoulder(sim.gary.x);
    },
  ],
];

for (const [kind, at, setup] of DEATHS) {
  test(`the ragdoll holds together when he's ${kind}`, () => {
    const sim = mountain(at);
    setup(sim);
    const death = runUntilDeath(sim, 60);
    assert.equal(death?.kind, kind);
    sim.tick();
    const rd = sim.ragdoll;
    assert.ok(rd, 'expected a ragdoll');
    let gap = 0;
    run(sim, 2.4, (s) => {
      if (!s.ragdoll) return true;
      gap = Math.max(gap, s.ragdoll.jointGap());
      for (const b of s.ragdoll.bodies) assert.ok(Number.isFinite(b.position.x + b.position.y), 'ragdoll part went NaN');
      return false;
    });
    assert.ok(gap < 6, `joints came apart by ${gap.toFixed(1)} px`);
  });
}

test('a drowned ragdoll floats up to the surface', () => {
  const sim = mountain(650);
  runUntilDeath(sim, 20);
  run(sim, 2.2);
  const pond = sim.level.ponds[0];
  assert.ok(sim.ragdoll);
  assert.ok(Math.abs(sim.ragdoll.parts.torso.position.y - pond.surfaceY) < 20, 'torso should be at the surface');
});

test('the bear swats him away, and knocks his beanie off', () => {
  const sim = mountain(1700);
  const death = runUntilDeath(sim, 20)!;
  run(sim, 2);
  assert.ok(sim.ragdoll);
  assert.ok(Math.abs(sim.ragdoll.pelvis.x - death.x) > 120, 'he should land well away from the bear');
  assert.equal(sim.souvenirs.length, 1);
  assert.equal(sim.souvenirs[0].kind, 'beanie');
});
