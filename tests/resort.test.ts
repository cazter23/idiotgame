import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { GARY, WIPEOUT } from '../src/sim/config';
import { HotSpringGeyser, SnowballPatch } from '../src/sim/hazards';
import type { LevelDef } from '../src/sim/level';
import { resort } from '../src/sim/levels/resort';
import { Sim } from '../src/sim/sim';
import { makeTestLevel, run, SEED } from './helpers';

function hill(opts: Partial<LevelDef> = {}) {
  return new Sim({ level: makeTestLevel({ resort: true, ...opts }), seed: 1, loadout: ['gust', 'earth', 'nimbus'] });
}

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

test('travel taper preserves first push, braking, lift and falling rescues', () => {
  function swipe(vx: number, vy: number, dx: number, isResort: boolean) {
    const sim = hill({ resort: isResort });
    const g = sim.gary;
    Matter.Body.setVelocity(g.body, { x: vx, y: vy });
    sim.powers.gust(g.x, g.y, g.x + dx, g.y - 85);
    return g.body.velocity;
  }
  const high = WIPEOUT.taperEnd;
  for (const [vx, vy, dx] of [[0, 0, 150], [high, 0, -150], [high, 10, 150]]) {
    assert.deepEqual(swipe(vx, vy, dx, true), swipe(vx, vy, dx, false));
  }
  const fast = swipe(high, 0, 150, true);
  const original = swipe(high, 0, 150, false);
  assert.ok(fast.x > high && fast.x < original.x);
  assert.equal(fast.y, original.y);
});

test('a non-dazing travel gust leaves Gary interested until he clears the hazard', () => {
  const sim = hill({ geysers: [{ x: 250 }] });
  const g = sim.gary;
  run(sim, 1, () => g.state === 'notice');
  const target = g.target;
  assert.ok(target);
  sim.powers.gust(g.x, g.y, g.x + 100, g.y);
  assert.equal(g.target, target);
  Matter.Body.setPosition(g.body, { x: target.lurePoint().x + 300, y: g.y });
  sim.tick();
  assert.equal(g.target, null);
});

test('a voluntary wobble bailout beats an early bailout', () => {
  function bail(wait: boolean) {
    const sim = hill({ snowballPatches: [{ x: 150, growthPerPx: 0.09 }] });
    const patch = sim.hazardsOf(SnowballPatch)[0];
    run(sim, 7, () => wait ? patch.wobbling : patch.state === 'riding');
    assert.equal(patch.state, 'riding');
    const g = sim.gary;
    sim.powers.gust(g.x, g.y, g.x + 160, g.y - 75);
    assert.equal(g.trap, null);
    assert.equal(sim.drainEvents().some(e => e.type === 'trialLaunch' && e.kind === 'snow'), wait);
    return g.body.velocity;
  }
  const early = bail(false);
  const timed = bail(true);
  assert.ok(timed.x > early.x && timed.y < early.y);
});

test('approach starts a full warning, outer steam launches once per eruption, and reset rearms it', () => {
  const sim = hill({ geysers: [{ x: 900, onApproach: true, telegraphMs: 1500, angleDeg: 0 }] });
  const vent = sim.hazardsOf(HotSpringGeyser)[0];
  const g = sim.gary;
  function place(x: number) {
    Matter.Body.setPosition(g.body, { x, y: vent.groundY - GARY.radius });
    Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
  }
  for (const now of [5000, 20000]) {
    place(0);
    vent.update(now);
    assert.equal(vent.phase, 'idle');
    place(860);
    vent.update(now + 100);
    assert.equal(vent.phase, 'rumble');
    vent.update(now + 1599);
    assert.equal(vent.phase, 'rumble');
    vent.update(now + 1601);
    assert.ok(g.body.velocity.y <= -WIPEOUT.steamLift);
    place(860);
    vent.update(now + 1650);
    assert.equal(sim.drainEvents().filter(e => e.type === 'trialLaunch').length, 1);
    vent.reset();
  }
});

test('Nimbus carries forward speed through a fast descending bounce', () => {
  const sim = hill();
  const g = sim.gary;
  const pad = sim.powers.summonNimbus(g.x, g.feetY);
  assert.ok(pad);
  pad.phase = 'active';
  Matter.Body.setVelocity(g.body, { x: 10, y: 4 });
  sim.tick();
  assert.ok(g.body.velocity.x > 9.8 && g.body.velocity.y < 0);
  assert.ok(sim.drainEvents().some(e => e.type === 'trialLaunch' && e.kind === 'nimbus'));
});

test('a capped vent allows a crossing without another fixation or blocking pillar', () => {
  const sim = hill({ geysers: [{ x: 320, onApproach: true }] });
  sim.powers.raiseEarth(320, 1680);
  const events = run(sim, 9, s => s.gary.x > 440);
  assert.ok(sim.gary.x > 440 && sim.gary.alive);
  assert.ok(events.filter(e => e.type === 'garyCue' && e.kind === 'notice').length <= 1);
  assert.ok(!events.some(e => e.type === 'trialLaunch' && e.kind === 'steam'));
});

test('the center of an active vent still grabs a slow skier', () => {
  const sim = hill({ geysers: [{ x: 0, onApproach: true, telegraphMs: 1500 }] });
  const vent = sim.hazardsOf(HotSpringGeyser)[0];
  Matter.Body.setPosition(sim.gary.body, { x: 0, y: vent.groundY - GARY.radius });
  vent.update(0);
  vent.update(1501);
  assert.equal(sim.gary.trap?.kind, 'geyserPlume');
});
