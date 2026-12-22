// The god powers: what they cost, what they do, and how they backfire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENERGY, POWERS, SHRINES } from '../src/sim/config';
import { LINES } from '../src/sim/lines';
import { mountain, run, runUntilDeath, ticks } from './helpers';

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
