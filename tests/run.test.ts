// The climb as a whole: dying, respawning, earning shrines, winning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEAR, GARY } from '../src/sim/config';
import { SHRINE_NAMES } from '../src/sim/lines';
import { inWorld, mountain, run, runUntilDeath, ticks } from './helpers';
import { Bear } from '../src/sim/hazards';

test('after dying, Gary respawns at the checkpoint wearing a new injury', () => {
  const sim = mountain(650);
  const checkpoint = { ...sim.checkpoint };
  runUntilDeath(sim, 20);
  assert.ok(!sim.gary.alive);
  const events = run(sim, GARY.respawnMs / 1000 + 0.5, (_s, e) => e.some((x) => x.type === 'respawn'));
  assert.ok(events.some((e) => e.type === 'respawn'));
  assert.ok(sim.gary.alive);
  assert.ok(Math.abs(sim.gary.x - checkpoint.x) < 5);
  assert.deepEqual(sim.gary.injuries, ['drowned']);
});

test('rescuing him from the pond with a gust earns a shrine, and it becomes the checkpoint', () => {
  const sim = mountain(650);
  // Wait until he's been diving for half a second: real danger.
  let divingSince = -1;
  run(sim, 15, (s) => {
    if (s.gary.diving && divingSince < 0) divingSince = s.now;
    return divingSince > 0 && s.now - divingSince > 500;
  });
  const g = sim.gary;
  assert.ok(g.diving, 'he should be diving by now');
  // Throw him out, up and over to the far bank.
  sim.powers.gust(g.x - 60, g.y + 30, g.x + 120, g.y - 160);
  const events = run(sim, 15, (_s, e) => e.some((x) => x.type === 'shrine'));
  const shrine = events.find((e) => e.type === 'shrine');
  assert.ok(shrine, 'expected a shrine');
  assert.equal(shrine.power, 'gust');
  assert.ok(SHRINE_NAMES.gust.includes(shrine.to), shrine.to);
  assert.equal(sim.shrines.length, 1);
  assert.ok(sim.checkpoint.x > sim.level.ponds[0].x2, 'checkpoint should be past the pond');
  assert.ok(g.alive);
});

test('Gary can reach the summit, and quiet walking earns no shrines', () => {
  const sim = mountain(4620); // just past the storm cloud
  const events = run(sim, 30, (_s, e) => e.some((x) => x.type === 'win'));
  assert.ok(events.some((e) => e.type === 'win'), 'expected to win');
  assert.equal(sim.gary.state, 'won');
  assert.equal(sim.shrines.length, 0);
});

test('when he respawns, his corpse disappears in a poof and his walking body comes back', () => {
  const sim = mountain(650);
  runUntilDeath(sim, 20);
  sim.tick();
  assert.ok(sim.ragdoll, 'ragdoll should exist while he is dead');
  assert.ok(!inWorld(sim, sim.gary.body));
  const events = run(sim, GARY.respawnMs / 1000 + 0.5, (_s, e) => e.some((x) => x.type === 'respawn'));
  assert.ok(events.some((e) => e.type === 'poof'));
  assert.equal(sim.ragdoll, null);
  assert.ok(inWorld(sim, sim.gary.body));
});

test('the same seed plays out exactly the same way', () => {
  const a = mountain(3100, 99);
  const b = mountain(3100, 99);
  run(a, 20);
  run(b, 20);
  assert.equal(a.gary.x, b.gary.x);
  assert.equal(a.deaths, b.deaths);
});

test('when he dies up on a pillar, his grave goes on the ground under him, not in mid-air', () => {
  const sim = mountain(300);
  ticks(sim, 30);
  const g = sim.gary;
  sim.powers.raiseEarth(g.x, g.y - 150);
  const pillar = sim.powers.pillars[0];
  assert.ok(pillar);
  run(sim, 1, () => pillar.phase === 'hold');
  assert.equal(pillar.phase, 'hold');
  // Settle Gary on top of the finished pillar so the new rising springboard vault doesn't launch him off it.
  g.teleportTo(pillar.x, pillar.body.bounds.min.y - GARY.radius - 2, sim.now);
  ticks(sim, 10);
  assert.ok(sim.terrain.heightAt(g.x) - g.y > 100, 'he should be up on the pillar');
  g.setState('pray', sim.now);
  sim.powers.energy = 100;
  sim.powers.dropBoulder(g.x);
  assert.ok(runUntilDeath(sim, 3), 'the boulder should get him');
  run(sim, GARY.respawnMs / 1000 + 0.5, (_s, e) => e.some((x) => x.type === 'respawn'));
  assert.equal(sim.graves.length, 1);
  const grave = sim.graves[0];
  const ground = sim.terrain.heightAt(grave.x);
  assert.ok(Math.abs(grave.y - ground) < 2, `grave is ${(ground - grave.y).toFixed(0)} px above the ground`);
});

test('respawning on the far bank of the pond does not drop Gary straight into the bear', () => {
  const pond = mountain().level.ponds[0];
  const at = pond.x2 + 120;
  const sim = mountain(at);
  const bear = sim.hazardsOf(Bear)[0];
  assert.ok(Math.abs(bear.x - sim.gary.x) > BEAR.lureRadius, 'bear should start out of his sight');
  // And after any respawn he stands and gets his bearings before going looking for trouble.
  run(sim, GARY.respawnPauseMs / 1000 - 0.1);
  assert.equal(sim.gary.target, null);
  assert.ok(Math.abs(sim.gary.x - at) < 10, 'he should still be standing where he appeared');
  const death = runUntilDeath(sim, 3);
  assert.equal(death, undefined, 'he should not be mauled within seconds of respawning');
});
