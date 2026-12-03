// The climb as a whole: dying, respawning, earning shrines, winning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GARY } from '../src/sim/config';
import { inWorld, mountain, run, runUntilDeath } from './helpers';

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
  assert.equal(shrine.to, 'the wind');
  assert.equal(sim.shrines.length, 1);
  assert.ok(sim.checkpoint.x > sim.level.ponds[0].x2, 'checkpoint should be past the pond');
  assert.ok(g.alive);
});

test('Gary can reach the summit, and quiet walking earns no shrines', () => {
  const sim = mountain(6300);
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
