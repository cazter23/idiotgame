import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENERGY, POND, SHRINES, SKILL } from '../src/sim/config';
import { Bear, Pond, RollingBoulder, skyRock } from '../src/sim/hazards';
import { Sim } from '../src/sim/sim';
import { performanceReview } from '../src/ui/run-records';
import { mountain, run, ticks, SEED } from './helpers';

test('a sky rock scatters the fish long enough to swim past, then they return', () => {
  const sim = mountain(650);
  const pond = sim.hazardsOf(Pond)[0];
  run(sim, 5, s => s.gary.target === pond);
  assert.equal(sim.gary.target, pond);
  sim.powers.dropBoulder(pond.midX);
  const events = run(sim, 1, () => !pond.alluring());
  assert.ok(events.some(e => e.type === 'boulderLanded' && e.god));
  assert.equal(sim.gary.target, null);
  assert.ok(!pond.alluring());
  run(sim, POND.splashMs / 1000 + 0.1);
  assert.ok(pond.alluring());
  assert.ok(sim.gary.x > pond.def.x2 && !sim.deaths);
});

test('a near miss spooks a bear, refills Faith and speeds up regeneration', () => {
  const sim = mountain(1700);
  const bear = sim.hazardsOf(Bear)[0];
  const distantBear = new Bear(sim, { minX: 100, maxX: 280, y: sim.terrain.heightAt(200) - 30 });
  sim.addHazard(distantBear);
  run(sim, 4, s => s.gary.target === bear);
  const x = bear.x + 140;
  sim.powers.dropBoulder(x);
  run(sim, 1, () => bear.scared(sim.now));
  assert.ok(bear.scared(sim.now) && x - bear.x > 70);
  assert.ok(!distantBear.scared(sim.now));
  sim.powers.energy = 0;
  const start = sim.now;
  run(sim, 4, s => s.shrines.length > 0);
  assert.equal(sim.shrines[0]?.power, 'boulder');
  const base = (sim.now - start) * ENERGY.regenPerSec / 1000;
  assert.ok(Math.abs(sim.powers.energy - base - SHRINES.refill) < 0.1);
  sim.powers.energy = 0;
  ticks(sim, 60);
  assert.ok(Math.abs(sim.powers.energy - ENERGY.regenPerSec - SHRINES.regenPerSec - SKILL.devotionRegenPerTier) < 0.001);
});

test('a direct sky hit breaks a second rock across a gap and emits a single landing', () => {
  const sim = mountain(100);
  const y = sim.terrain.heightAt(200);
  for (const x of [200, 275, 420]) sim.addHazard(new RollingBoulder(sim, x, y - 24, 24, false));
  sim.addHazard(skyRock(sim, 200, y - 120));
  const events = run(sim, 0.3);
  assert.equal(events.filter(e => e.type === 'boulderSmash').length, 3);
  assert.equal(events.filter(e => e.type === 'boulderLanded' && e.god).length, 1);
  assert.equal(sim.hazardsOf(RollingBoulder).length, 1);
});

test('Iron Gary keeps shrine blessings only until death and always returns to Base Camp', () => {
  const sim = new Sim({ startX: 1700, seed: SEED, modifiers: { ironGary: true } });
  run(sim, 4, s => s.gary.target?.kind === 'bear');
  const bear = sim.hazardsOf(Bear)[0];
  sim.powers.dropBoulder(bear.x + 140);
  run(sim, 5, s => s.shrines.length > 0);
  assert.equal(sim.shrines.length, 1);
  assert.deepEqual(sim.checkpoint, sim.level.start);
  sim.killGary('Oops. (That was you.)', 'zapped');
  sim.killGary('Oops. (That was you.)', 'smitten');
  assert.equal(sim.friendlyFireDeaths, 1);
  run(sim, 4, s => s.gary.alive);
  assert.ok(Math.abs(sim.gary.x - sim.level.start.x) < 5);
  assert.equal(sim.shrines.length, 0);
  assert.equal(sim.miracles, 0);
  sim.killGary('Hug.', 'mauled');
  assert.equal(sim.friendlyFireDeaths, 1);
});

test('Extra Dumb notices farther away, thinks less and runs faster', () => {
  function chase(extraDumb: boolean) {
    const sim = new Sim({ seed: SEED, modifiers: { extraDumb } });
    run(sim, 12, s => s.gary.state === 'notice');
    const x = sim.gary.x;
    const start = sim.now;
    run(sim, 2, s => s.gary.state === 'obsess');
    sim.tick();
    return { x, delay: sim.now - start, speed: sim.gary.drive! };
  }
  const dumb = chase(true);
  const normal = chase(false);
  assert.ok(dumb.x < normal.x && dumb.delay < normal.delay && dumb.speed > normal.speed);
});

test('Clumsy God increases gusts and sky rock speed and mass without changing standard runs', () => {
  function powers(clumsyGod: boolean) {
    const sim = new Sim({ seed: SEED, modifiers: { clumsyGod } });
    const g = sim.gary;
    sim.powers.gust(g.x, g.y, g.x + 100, g.y);
    const rock = skyRock(sim, 300, 2000);
    return { gust: g.body.velocity.x, mass: rock.body.mass, speed: rock.speed };
  }
  const clumsy = powers(true);
  const normal = powers(false);
  assert.ok(clumsy.gust > normal.gust && clumsy.mass > normal.mass && clumsy.speed > normal.speed);
});

test('HR rewards fast or miraculous climbs and refers friendly fire to the workshop', () => {
  const clean = { elapsedMs: 89999, deaths: 0, friendlyFireDeaths: 0, shrines: 4 };
  assert.deepEqual(performanceReview(clean), {
    verdict: 'Exemplary Shift',
    badges: ['Zero Friendly Fire', 'Deathless', 'Miracle Worker', 'Speed Demon'],
    shiftTier: 'exemplary',
    shiftBonusStars: 15,
  });
  const slow = { ...clean, elapsedMs: 90000, shrines: 3, deaths: 3 };
  assert.deepEqual(performanceReview(slow), {
    verdict: 'Incident Review Required',
    badges: ['Zero Friendly Fire'],
    shiftTier: 'incident',
    shiftBonusStars: 0,
  });
  assert.deepEqual(performanceReview({ ...slow, friendlyFireDeaths: 1 }), {
    verdict: 'Referred to Smite-Control Workshop',
    badges: [],
    shiftTier: 'workshop',
    shiftBonusStars: 0,
  });
});

test('shrine bonuses stack through a standard respawn and never overfill Faith', () => {
  const sim = mountain();
  for (const x of [200, 650]) sim.shrines.push({ x, y: 0, power: 'gust', to: 'Mr. Whoosh' });
  sim.killGary('Oops.', 'splat');
  run(sim, 4, s => s.gary.alive);
  sim.powers.energy = 0;
  ticks(sim, 60);
  assert.ok(Math.abs(sim.powers.energy - ENERGY.regenPerSec - 2 * SHRINES.regenPerSec) < 0.001);
  sim.powers.energy = ENERGY.max - 1;
  sim.powers.bless();
  assert.equal(sim.powers.energy, ENERGY.max);
});
