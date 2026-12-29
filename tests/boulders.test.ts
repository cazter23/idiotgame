// Boulders: the rolling ones on the slopes, and the ones you drop from the sky.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { Sim } from '../src/sim/sim';
import { RollingBoulder } from '../src/sim/hazards';
import { makeTestLevel, mountain, run, ticks } from './helpers';

test('no boulders come down on Gary once he is past the top of a boulder slope', () => {
  const zones = mountain().level.boulderZones;
  const zone = zones[zones.length - 1];
  const sim = mountain(zone.spawn.x - 60);
  const events = run(sim, 8);
  assert.ok(!events.some((e) => e.type === 'message' && /Rumbling/.test(e.text)), 'no rumbling up here');
  assert.ok(!sim.hazards.some((h) => h.kind === 'boulder'), 'no boulders should spawn behind or on top of him');
});

test('Gary does not turn round and chase a boulder that has rolled past him', () => {
  const sim = mountain(3300);
  run(sim, 20, (s) => s.gary.target?.kind === 'boulder');
  const g = sim.gary;
  const b = g.target as RollingBoulder;
  assert.ok(b, 'he should have spotted a boulder');
  // It's already gone past him, rolling away down the hill.
  Matter.Body.setPosition(b.body, { x: g.x - 90, y: sim.terrain.heightAt(g.x - 90) - b.radius - 2 });
  Matter.Body.setVelocity(b.body, { x: -4, y: 1 });
  const x0 = g.x;
  ticks(sim, 30);
  assert.notEqual(g.target, b, 'he should lose interest in it');
  run(sim, 2);
  assert.ok(g.x > x0 - 30, `he ran ${(x0 - g.x).toFixed(0)} px back down the hill after it`);
});

test('a boulder sitting still cannot hurt him, even if he hops into it', () => {
  const sim = mountain(100); // flat base camp, so the rock stays put
  ticks(sim, 5);
  const g = sim.gary;
  g.setState('pray', sim.now);
  const x = g.x + 60;
  const rock = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - 27, 26, true);
  sim.addHazard(rock);
  ticks(sim, 40); // settle
  let hit = false;
  Matter.Events.on(sim.engine, 'collisionStart', (e) => {
    for (const p of e.pairs) if ([p.bodyA, p.bodyB].includes(rock.body) && [p.bodyA, p.bodyB].includes(g.body)) hit = true;
  });
  g.lastGroundAt = -1e9; // airborne: a hop
  Matter.Body.setVelocity(g.body, { x: 5.5, y: -1.5 });
  run(sim, 2, (s) => !s.gary.alive);
  assert.ok(hit, 'he should have bumped into it');
  assert.ok(g.alive, `he died: ${g.deathCause}`);
});

test('a boulder from the sky smashes a rolling boulder, and both crumble', () => {
  const sim = mountain(300);
  const x = 600;
  const ground = sim.terrain.heightAt(x);
  const rolling = new RollingBoulder(sim, x, ground - 25, 24, false);
  const god = new RollingBoulder(sim, x + 4, ground - 200, 26, true);
  Matter.Body.setVelocity(god.body, { x: 0, y: 10 });
  sim.addHazard(rolling);
  sim.addHazard(god);
  const events = run(sim, 1, (_s, e) => e.some((x) => x.type === 'boulderSmash'));
  assert.ok(events.some((e) => e.type === 'boulderSmash'), 'expected a smash');
  ticks(sim, 1);
  assert.ok(rolling.removed && god.removed, 'both should be gone');
});

test('a rock from the sky, dropped in its path after a human reaction time, stops a rolling boulder in time', () => {
  // The rock has to land faster than a rolling boulder gets to Gary once he's spotted it, or it's no answer at all.
  for (const seed of [1, 2, 3]) {
    const sim = mountain(3100, seed);
    run(sim, 15, (s) => s.gary.target?.kind === 'boulder');
    const g = sim.gary;
    const b = g.target as RollingBoulder;
    assert.ok(b, 'he should have spotted a boulder');
    ticks(sim, 36); // 600 ms to react
    // Aim where it'll be in half a second, but never behind him.
    sim.powers.dropBoulder(Math.max(b.x + b.body.velocity.x * 32, g.x + 60));
    const events = run(sim, 3);
    assert.ok(g.alive, `seed ${seed}: ${g.deathCause}`);
    assert.ok(events.some((e) => e.type === 'boulderSmash'), `seed ${seed}: the rock should have smashed it`);
  }
});

test('a boulder left lying around crumbles away after a while', () => {
  const sim = mountain(300);
  const x = -200; // base camp, behind him
  const rock = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - 27, 26, true);
  sim.addHazard(rock);
  run(sim, 3, () => rock.removed);
  assert.ok(rock.removed, 'a stopped boulder should be gone within a few seconds');
});

/** A boulder on flat base camp ground, rolling left at Gary (who kneels at x = 100) at `speed`. */
function rollAt(speed: number) {
  const sim = mountain(100);
  ticks(sim, 5);
  sim.gary.setState('pray', sim.now);
  sim.gary.stateAt = sim.now + 1e6; // stay put
  const x = sim.gary.x + 50; // just short of touching him (boulders slow down fast on flat ground)
  const b = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - 25, 24, false);
  sim.addHazard(b);
  Matter.Body.setVelocity(b.body, { x: -speed, y: 0 });
  return { sim, b };
}

test('a boulder rolling at him flattens him even if he is standing still', () => {
  const { sim } = rollAt(4);
  const events = run(sim, 2, (_s, e) => e.some((x) => x.type === 'death'));
  assert.equal(events.find((e) => e.type === 'death')?.kind, 'flattened');
});

test('a slow boulder only shoves him, even if he runs into it', () => {
  const { sim, b } = rollAt(2.4);
  const g = sim.gary;
  // "BALL!!": he charges at it.
  g.target = b;
  g.setState('obsess', sim.now);
  let touched = false;
  Matter.Events.on(sim.engine, 'collisionStart', (e) => {
    for (const p of e.pairs) if ([p.bodyA, p.bodyB].includes(b.body) && [p.bodyA, p.bodyB].includes(g.body)) touched = true;
  });
  run(sim, 1.5, (s) => !s.gary.alive);
  assert.ok(touched, 'they should have met');
  assert.ok(g.alive, `he died: ${g.deathCause}`);
});

test('a boulder that slams into your pillar smashes to gravel', () => {
  const sim = mountain(100);
  ticks(sim, 5);
  const g = sim.gary;
  g.setState('pray', sim.now);
  g.stateAt = sim.now + 1e6;
  const wx = g.x + 70;
  sim.powers.raiseEarth(wx, sim.terrain.heightAt(wx) - 120);
  ticks(sim, 50); // up
  const x = wx + 75; // close: boulders slow down fast on flat ground
  const b = new RollingBoulder(sim, x, sim.terrain.heightAt(x) - 25, 24, false);
  sim.addHazard(b);
  Matter.Body.setVelocity(b.body, { x: -5, y: 0 });
  const events = run(sim, 2, (_s, e) => e.some((x) => x.type === 'boulderSmash'));
  assert.ok(events.some((e) => e.type === 'boulderSmash'), 'expected it to smash on the pillar');
  assert.ok(g.alive);
  assert.equal(sim.powers.pillars[0]?.phase, 'sink', "the pillar's done its job: it sinks so he can carry on");
});

test('a strong gust can blow a rolling boulder back up the hill', () => {
  const { sim, b } = rollAt(4);
  sim.powers.gust(b.x - 60, b.body.position.y + 10, b.x + 200, b.body.position.y - 60);
  ticks(sim, 2);
  assert.ok(b.body.velocity.x > 1, `it's still going ${b.body.velocity.x.toFixed(1)} px/tick`);
});

test('a boulder you blew back up the hill does not restart fascination, but stays physically dangerous with an incoming cue', () => {
  const sim = new Sim({
    seed: 1,
    level: makeTestLevel({
      surface: [
        { x: -100, y: 800 },
        { x: 200, y: 800 },
        { x: 1000, y: 480 },
        { x: 1300, y: 480 },
      ],
      start: { x: 220, y: 770 },
      boulderZones: [{ fromX: 200, toX: 900, spawn: { x: 960, y: 492 }, minGapMs: 5000, maxGapMs: 6000, maxSpawns: 1 }],
    }),
  });
  run(sim, 15, (s) => s.gary.target?.kind === 'boulder');
  const g = sim.gary;
  const b = g.target as RollingBoulder;
  const y = b.body.position.y;
  sim.powers.gust(b.x - 70, y + 15, b.x + 180, y - 80);
  run(sim, 1, () => g.target !== b);
  assert.notEqual(g.target, b);
  assert.equal(b.fascinationSpent, true, 'deflected boulder should spend its fascination');
  let retargeted = false;
  let threatenedOrAlerted = false;
  run(sim, 6, (s, ev) => {
    if (s.gary.target === b) retargeted = true;
    if (b.threatens(s.gary) || ev.some((e) => e.type === 'garySpeak' && e.cue === 'startled')) {
      threatenedOrAlerted = true;
    }
    return !s.gary.alive || b.removed;
  });
  assert.equal(retargeted, false, 'deflected boulder must not replay the fascination joke');
  assert.equal(threatenedOrAlerted || !g.alive, true, 'returning boulder must remain physically dangerous with an incoming cue');
});

test('boulderCatches settles a rolling boulder in the gravel pocket so it crumbles naturally', () => {
  const sim = new Sim({
    seed: 1,
    level: makeTestLevel({
      surface: [
        { x: -100, y: 800 },
        { x: 300, y: 800 },
        { x: 420, y: 814 },
        { x: 520, y: 810 },
        { x: 900, y: 650 },
        { x: 1100, y: 650 },
      ],
      start: { x: 0, y: 770 },
      boulderCatches: [{ x1: 360, x2: 520 }],
    }),
  });
  const b = new RollingBoulder(sim, 880, 634, 24, false);
  sim.addHazard(b);
  let minX = 880;
  run(sim, 10, () => {
    if (!b.removed && b.x < minX) minX = b.x;
    return b.removed;
  });
  assert.equal(b.removed, true, 'boulder should slow to rest and crumble inside the catch pocket');
  assert.ok(minX >= 340, `expected boulder to settle in catch pocket (>= 340), rolled to ${minX.toFixed(0)}`);
});

test('boulder pillar block and sky-rock smash emit semantic hazardCounter events', () => {
  // 1) Pillar block emits hazardCounter with power=earth
  const s1 = new Sim({
    seed: 1,
    level: makeTestLevel({
      surface: [
        { x: -100, y: 800 },
        { x: 200, y: 800 },
        { x: 900, y: 520 },
        { x: 1100, y: 520 },
      ],
      start: { x: 220, y: 770 },
    }),
  });
  s1.powers.raiseEarth(420, s1.terrain.heightAt(420) - 65);
  const b1 = new RollingBoulder(s1, 760, s1.terrain.heightAt(760) - 24, 24, false);
  s1.addHazard(b1);
  let earthCounter = false;
  run(s1, 6, (_s, ev) => {
    if (ev.some((e) => e.type === 'hazardCounter' && e.hazard === 'boulder' && e.power === 'earth')) {
      earthCounter = true;
      return true;
    }
    return false;
  });
  assert.equal(earthCounter, true, 'expected hazardCounter(earth) when boulder hits pillar');

  // 2) Sky-rock interception emits hazardCounter with power=boulder
  const s2 = new Sim({
    seed: 1,
    level: makeTestLevel({
      surface: [
        { x: -100, y: 800 },
        { x: 900, y: 800 },
      ],
      start: { x: 100, y: 770 },
    }),
  });
  const b2 = new RollingBoulder(s2, 500, 774, 24, false);
  s2.addHazard(b2);
  s2.powers.dropBoulder(500);
  let boulderCounter = false;
  run(s2, 3, (_s, ev) => {
    if (ev.some((e) => e.type === 'hazardCounter' && e.hazard === 'boulder' && e.power === 'boulder')) {
      boulderCounter = true;
      return true;
    }
    return false;
  });
  assert.equal(boulderCounter, true, 'expected hazardCounter(boulder) when sky rock smashes natural boulder');
});

test('boulder cull threshold follows terrain depth rather than a hardcoded y = 3600', () => {
  const sim = mountain(100);
  const deepY = sim.terrain.surface.reduce((m, p) => Math.max(m, p.y), 0) + 500;
  const rock = new RollingBoulder(sim, 100, deepY, 26, true);
  sim.addHazard(rock);
  ticks(sim, 1);
  assert.equal(rock.removed, false, 'boulder above maxSurfaceY + 600 should survive');

  Matter.Body.setPosition(rock.body, { x: 100, y: deepY + 200 });
  ticks(sim, 1);
  assert.equal(rock.removed, true, 'boulder below maxSurfaceY + 600 should be culled');
});

test('both tutorial slopes deliver lethal impacts after a fair warning', () => {
  for (const zone of mountain().level.boulderZones) {
    for (const seed of [1, 7, 15, 32, 64, 1234]) {
      const sim = mountain(zone.fromX - 20, seed);
      run(sim, 4, s => s.gary.target?.kind === 'boulder');
      assert.equal(sim.gary.target?.kind, 'boulder');
      const notice = sim.now;
      run(sim, 4, s => !s.gary.alive);
      assert.ok(!sim.gary.alive && sim.gary.deathKind === 'flattened');
      assert.ok(sim.now - notice >= 1200 - 1e-6);
    }
  }
});
