import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resort } from '../src/sim/levels/resort';
import { Sim } from '../src/sim/sim';
import { run, SEED } from './helpers';

function climb(startX = 0) {
  return new Sim({ levelId: 'mt-wipeout', seed: SEED, startX });
}

function before(x: number) {
  const checkpoint = resort.checkpoints.filter(c => c < x).at(-1);
  assert.ok(checkpoint);
  return climb(checkpoint);
}

function reach(sim: Sim, x: number) {
  run(sim, 20, s => s.gary.x >= x || !s.gary.alive);
  assert.ok(sim.gary.alive && sim.gary.x >= x, `Stopped at ${sim.gary.x} before ${x}`);
}

test('the practice pine lets a missed brake turn into a save at the rock', () => {
  const sim = climb();
  const g = sim.gary;
  reach(sim, resort.trees[0] + 120);
  assert.equal(sim.winter?.ride, 'sled');
  sim.powers.gust(g.x, g.y, g.x - 200, g.y);
  reach(sim, resort.rocks[0] + 100);
  const ignored = climb();
  run(ignored, 15, s => !s.gary.alive);
  assert.ok(!ignored.gary.alive && ignored.gary.x > resort.trees[0]);
});

test('the first ravine feeds the snowball through the cabins from a standing retry', () => {
  const sim = before(resort.jumps[0]);
  const cabins = sim.winter!.props.filter(p => p.kind === 'hut' && p.x < resort.lake.x);
  assert.ok(cabins.length);
  reach(sim, cabins.at(-1)!.x);
  assert.equal(sim.winter?.ride, 'ball');
  assert.ok(cabins.every(p => p.packed));
});

test('the chair rewards an upward launch and leaves an ignored snap dangerous', () => {
  const sim = before(resort.liftGapX);
  run(sim, 10, s => s.winter!.cableStress >= .6);
  const g = sim.gary;
  sim.powers.gust(g.x, g.y, g.x, g.y - 180);
  reach(sim, resort.rides[1].end);
  const ignored = before(resort.liftGapX);
  run(ignored, 15, s => !s.gary.alive);
  assert.ok(!ignored.gary.alive);
});

test('powder keeps the board through practice and a forward trim saves the backflip', () => {
  const sim = before(resort.boardFlips[0].x);
  reach(sim, resort.boardFlips[1].x + 120);
  assert.equal(sim.winter?.ride, 'board');
  const g = sim.gary;
  sim.powers.gust(g.x, g.y, g.x + 180, g.y);
  reach(sim, resort.rides[2].end);
});

test('the river retry restores skim speed and the summit retry clears the kicker', () => {
  const river = before(resort.river.x);
  reach(river, resort.river.end);
  assert.equal(river.winter?.brokenRiver, false);
  const summit = before(resort.summitLip);
  run(summit, 15, s => s.won || !s.gary.alive);
  assert.ok(summit.won);
});
