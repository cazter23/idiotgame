// The god powers: what they cost, what they do, and how they backfire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENERGY, POWERS, SHRINES } from '../src/sim/config';
import { buildLevel } from '../src/sim/level';
import { LINES } from '../src/sim/lines';
import { DEFAULT_LOADOUT, type PowerKind } from '../src/sim/powers';
import { Sim } from '../src/sim/sim';
import { SEED, mountain, run, runUntilDeath, ticks } from './helpers';

test('powers cost Faith', () => {
  const sim = mountain(300);
  const before = sim.powers.energy;
  sim.powers.raiseEarth(sim.gary.x + 200, sim.gary.y - 60);
  assert.equal(sim.powers.energy, before - POWERS.earth.cost);
});

test('with no Faith, powers are refused (and the HUD is told)', () => {
  const sim = mountain(300);
  sim.powers.energy = 0;
  sim.powers.dropBoulder(sim.gary.x + 200);
  assert.equal(sim.powers.pending.length, 0);
  assert.ok(sim.drainEvents().some((e) => e.type === 'denied'));
});

test('Faith refills over time', () => {
  const sim = mountain(300);
  sim.powers.energy = 0;
  ticks(sim, 60);
  assert.ok(Math.abs(sim.powers.energy - ENERGY.regenPerSec) < 1, `after 1 s: ${sim.powers.energy}`);
});

test('shrine Faith regen stays generous through five shrines but caps on long mountains', () => {
  const sim = mountain(300);
  const rateFor = (shrines: number) => {
    sim.powers.energy = 0;
    for (let i = 0; i < 60; i++) sim.powers.update(sim.now, shrines);
    return sim.powers.energy;
  };
  const base = ENERGY.regenPerSec;
  const fiveShrines = base + 5 * SHRINES.regenPerSec;
  const capped = base + SHRINES.maxRegenBonus;
  assert.ok(SHRINES.maxRegenBonus >= 5 * SHRINES.regenPerSec, 'Sunny Foothills should stay uncapped');
  assert.ok(Math.abs(rateFor(0) - base) < 0.01, `no shrines: ${rateFor(0)}`);
  assert.ok(Math.abs(rateFor(5) - fiveShrines) < 0.01, `five shrines: ${rateFor(5)}`);
  assert.ok(Math.abs(rateFor(12) - capped) < 0.01, `twelve shrines: ${rateFor(12)}`);
  assert.ok(Math.abs(rateFor(20) - rateFor(12)) < 0.01, 'extra shrines past the cap add nothing');
  assert.ok(capped < base + 10 * SHRINES.regenPerSec, 'late Mt. Blunder regen should taper');
});

test('a pillar raised under Gary lifts him up', () => {
  const sim = mountain(300);
  ticks(sim, 30);
  // Kneel still: a walking Gary is off the spot before the pillar finishes rumbling (you have to lead him).
  sim.gary.setState('pray', sim.now);
  const y0 = sim.gary.y;
  sim.powers.raiseEarth(sim.gary.x, sim.gary.y - 150);
  ticks(sim, 60);
  assert.ok(y0 - sim.gary.y > 80, `he only rose ${(y0 - sim.gary.y).toFixed(0)} px`);
  assert.ok(sim.gary.alive);
});

test('a big gust makes him dizzy and scrambles his obsession', () => {
  const sim = mountain(1700);
  run(sim, 6, (s) => s.gary.state === 'obsess');
  const g = sim.gary;
  sim.powers.gust(g.x + 40, g.y, g.x - 200, g.y - 40);
  assert.equal(g.state, 'dazed');
  assert.equal(g.target, null);
  assert.ok(LINES.scrambled.includes(g.speech.text), g.speech.text);
});

test('slamming him into the ground with a gust kills him, and the game blames you', () => {
  const sim = mountain(300);
  ticks(sim, 30);
  const g = sim.gary;
  // Up...
  sim.powers.gust(g.x, g.y, g.x, g.y - 400);
  run(sim, 3, (s) => s.gary.body.velocity.y >= 0);
  // ...and down, hard.
  sim.powers.gust(g.x, g.y - 20, g.x, g.y + 400);
  const death = runUntilDeath(sim, 3);
  assert.equal(death?.kind, 'flung');
  assert.match(death!.cause, /\(That was you\.\)/);
});

test('a boulder from the heavens dropped on him smites him, and the game blames you', () => {
  const sim = mountain(300);
  ticks(sim, 30);
  sim.gary.setState('pray', sim.now); // kneel still so the boulder can't miss
  sim.powers.dropBoulder(sim.gary.x);
  const death = runUntilDeath(sim, 3);
  assert.equal(death?.kind, 'smitten');
  assert.match(death!.cause, /\(That was you\.\)/);
});

test('Sim defaults to DEFAULT_LOADOUT and accepts a custom subset', () => {
  const sim = mountain(300);
  assert.deepEqual(sim.loadout, DEFAULT_LOADOUT);
  assert.deepEqual(sim.powers.loadout, ['gust', 'earth', 'boulder']);
  assert.equal(sim.powers.has('gust'), true);
  assert.equal(sim.powers.has('earth'), true);
  assert.equal(sim.powers.has('boulder'), true);

  const loadout: readonly PowerKind[] = ['gust', 'earth'];
  const custom = new Sim({ startX: 300, seed: SEED, loadout });
  assert.deepEqual(custom.loadout, loadout);
  assert.deepEqual(custom.powers.loadout, loadout);
  assert.equal(custom.powers.has('gust'), true);
  assert.equal(custom.powers.has('earth'), true);
  assert.equal(custom.powers.has('boulder'), false);

  const level = buildLevel('tutorial');
  const fromLevel = new Sim({ level: { ...level, defaultLoadout: ['earth'] }, seed: SEED });
  assert.deepEqual(fromLevel.loadout, ['earth']);
  assert.deepEqual(fromLevel.powers.loadout, ['earth']);

  const deduped = new Sim({ startX: 300, seed: SEED, loadout: ['gust', 'earth', 'gust'] });
  assert.deepEqual(deduped.loadout, ['gust', 'earth']);
  assert.deepEqual(deduped.powers.loadout, ['gust', 'earth']);
});

test('GodPowers.cast dispatches drag and spot gestures', () => {
  const spotSim = mountain(300);
  const spotBefore = spotSim.powers.energy;
  spotSim.powers.cast('earth', { kind: 'spot', x: spotSim.gary.x + 200, y: spotSim.gary.y - 60 });
  assert.equal(spotSim.powers.pillars.length, 1);
  assert.equal(spotSim.powers.energy, spotBefore - POWERS.earth.cost);

  spotSim.powers.energy = ENERGY.max;
  const boulderBefore = spotSim.powers.energy;
  spotSim.powers.cast('boulder', { kind: 'spot', x: spotSim.gary.x + 220, y: spotSim.gary.y });
  assert.equal(spotSim.powers.pending.length, 1);
  assert.equal(spotSim.powers.energy, boulderBefore - POWERS.boulder.cost);

  const dragSim = mountain(300);
  const dragBefore = dragSim.powers.energy;
  dragSim.powers.cast('gust', {
    kind: 'drag',
    x0: dragSim.gary.x - 50,
    y0: dragSim.gary.y,
    x1: dragSim.gary.x + 150,
    y1: dragSim.gary.y - 20,
  });
  assert.ok(dragSim.powers.energy < dragBefore);
  assert.ok(dragSim.drainEvents().some((e) => e.type === 'gust'));

  const mismatch = mountain(300);
  const mismatchBefore = mismatch.powers.energy;
  mismatch.powers.cast('earth', { kind: 'drag', x0: 0, y0: 0, x1: 100, y1: 0 });
  mismatch.powers.cast('gust', { kind: 'spot', x: 300, y: 300 });
  mismatch.powers.cast('boulder', { kind: 'drag', x0: 0, y0: 0, x1: 100, y1: 0 });
  assert.equal(mismatch.powers.energy, mismatchBefore);
  assert.equal(mismatch.powers.pillars.length, 0);
  assert.equal(mismatch.powers.pending.length, 0);
});

test('unequipped powers silently no-op without spending Faith or firing denied', () => {
  const sim = new Sim({ startX: 300, seed: SEED, loadout: ['gust', 'earth'] });
  sim.powers.energy = 0;
  sim.powers.dropBoulder(sim.gary.x + 200);
  sim.powers.cast('boulder', { kind: 'spot', x: sim.gary.x + 200, y: sim.gary.y });
  assert.equal(sim.powers.pending.length, 0);
  assert.equal(sim.powers.energy, 0);
  assert.equal(sim.drainEvents().some((e) => e.type === 'denied'), false);

  sim.powers.energy = ENERGY.max;
  const before = sim.powers.energy;
  sim.powers.dropBoulder(sim.gary.x + 200);
  sim.powers.cast('boulder', { kind: 'spot', x: sim.gary.x + 200, y: sim.gary.y });
  assert.equal(sim.powers.energy, before);
  assert.equal(sim.powers.pending.length, 0);

  const noGust = new Sim({ startX: 300, seed: SEED, loadout: ['earth'] });
  const gustBefore = noGust.powers.energy;
  noGust.powers.gust(noGust.gary.x - 50, noGust.gary.y, noGust.gary.x + 150, noGust.gary.y - 20);
  noGust.powers.cast('gust', {
    kind: 'drag',
    x0: noGust.gary.x - 50,
    y0: noGust.gary.y,
    x1: noGust.gary.x + 150,
    y1: noGust.gary.y - 20,
  });
  assert.equal(noGust.powers.energy, gustBefore);
  assert.equal(noGust.drainEvents().some((e) => e.type === 'gust' || e.type === 'denied'), false);
});
