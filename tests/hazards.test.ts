// Left alone, every hazard on the mountain kills Gary, in its own way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { BEAR, GARY } from '../src/sim/config';
import { CAUSES, LINES } from '../src/sim/lines';
import { mountain, run, runUntilDeath, ticks } from './helpers';
import { Bear } from '../src/sim/hazards';

test('left alone, Gary drowns in the first pond', () => {
  const death = runUntilDeath(mountain(650), 20);
  assert.equal(death?.kind, 'drowned');
  assert.ok(CAUSES.drowned.includes(death!.cause), death!.cause);
});

test('left alone, Gary hugs the first bear and gets mauled', () => {
  const death = runUntilDeath(mountain(1700), 20);
  assert.equal(death?.kind, 'mauled');
  assert.ok(CAUSES.mauled.includes(death!.cause), death!.cause);
});

test('left alone, Gary jumps into the chasm after the coin', () => {
  const death = runUntilDeath(mountain(2500), 20);
  assert.equal(death?.kind, 'spiked');
  assert.ok(CAUSES.coin.includes(death!.cause), death!.cause);
});

test('left alone, Gary gets flattened on the boulder slope', () => {
  const death = runUntilDeath(mountain(3100), 60);
  assert.equal(death?.kind, 'flattened');
});

test('Gary telegraphs before charging: "?" first, then the lure line', () => {
  const sim = mountain(1700);
  const said: string[] = [];
  run(sim, 6, (s) => {
    const t = s.gary.speech.text;
    if (t && said[said.length - 1] !== t) said.push(t);
    return s.gary.state === 'obsess';
  });
  const q = said.indexOf('?');
  const shout = said[q + 1] ?? '';
  assert.ok(q >= 0 && shout.startsWith('!  ') && LINES.lure.bear!.includes(shout.slice(3)), `he said: ${said.join(' / ')}`);
});

test('a strong gust at the bear spooks it, and Gary loses interest in a spooked bear', () => {
  const sim = mountain(1700);
  run(sim, 6, (s) => s.gary.state === 'obsess');
  const bear = sim.hazardsOf(Bear)[0];
  const y = bear.body.position.y;
  sim.powers.gust(bear.x - 60, y, bear.x + 200, y);
  assert.ok(bear.scared(sim.now), 'bear should be spooked');
  run(sim, 1);
  assert.notEqual(sim.gary.target, bear, 'Gary should stop chasing a spooked bear');
});

test('a spooked bear runs away from Gary, never back through him', () => {
  const sim = mountain(1700);
  run(sim, 6, (s) => s.gary.state === 'obsess');
  const bear = sim.hazardsOf(Bear)[0];
  assert.ok(sim.gary.x < bear.x);
  // Something lands on its far (uphill) side: it still mustn't bolt back down through Gary.
  bear.scare(sim.now, bear.x + 50);
  assert.equal(bear.fleeDir, 1);
});

test('after you spook the bear, Gary can walk past it without it turning on him', () => {
  const sim = mountain(1700);
  run(sim, 8, (s) => s.gary.state === 'obsess');
  ticks(sim, 15);
  const bear = sim.hazardsOf(Bear)[0];
  const y = bear.body.position.y;
  sim.powers.gust(bear.x - 60, y, bear.x + 200, y);
  run(sim, 20, (s) => bear.passed || !s.gary.alive);
  assert.ok(sim.gary.alive, `he died: ${sim.gary.deathCause}`);
  assert.ok(bear.passed, `he should be past the bear (he's at x = ${sim.gary.x.toFixed(0)}, bear at ${bear.x.toFixed(0)})`);
});

test('hugging the bear from behind is safe until it turns round and sees him', () => {
  const sim = mountain(1700);
  run(sim, 6, (s) => s.gary.state === 'obsess');
  const bear = sim.hazardsOf(Bear)[0];
  const g = sim.gary;
  // Bear at the bottom of its patrol, walking away from him: he'll catch up with its back.
  Matter.Body.setPosition(bear.body, { x: bear.def.minX, y: bear.body.position.y });
  bear.dir = 1;
  const touching = () => Math.hypot(g.x - bear.x, g.y - bear.body.position.y) < GARY.radius + BEAR.reach - 4;
  run(sim, 5, (s) => touching() || !s.gary.alive);
  assert.ok(g.alive && touching(), 'he should be right up against its back, alive');
  assert.equal(bear.facing, 1, 'bear should be facing away from him');
  const death = runUntilDeath(sim, 15);
  assert.equal(death?.kind, 'mauled', 'once it turns round, it gets him');
  assert.equal(bear.facing, -1, 'and it was facing him when it did');
});

test('a spooked bear stops on level ground, not halfway up a hillside', () => {
  for (const [bi, at] of [[0, 1700], [0, 2330], [1, 4500], [1, 5000]] as const) {
    const sim = mountain(at);
    ticks(sim, 30);
    const bear = sim.hazardsOf(Bear)[bi];
    bear.scare(sim.now, sim.gary.x);
    ticks(sim, 60 * 4);
    const slope = Math.abs((sim.slopeAt(bear.x) * 180) / Math.PI);
    assert.ok(bear.scared(sim.now), 'still spooked (Gary is nearby)');
    assert.ok(bear.cowering, `bear ${bi + 1} should have stopped running`);
    assert.ok(slope <= BEAR.fleeMaxSlope, `bear ${bi + 1} stopped on a ${slope.toFixed(0)}° slope at x = ${bear.x.toFixed(0)}`);
  }
});
