import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEEHIVE, GARY } from '../src/sim/config';
import { Beehive } from '../src/sim/hazards';
import type { BearDef, BeehiveDef, LevelDef, Pt } from '../src/sim/level';
import { CAUSES, LINES } from '../src/sim/lines';
import { Sim } from '../src/sim/sim';
import { GaryAnimation } from '../src/render/gary-animation';
import { viewOf } from '../src/render/hazards';
import { makeGrave } from '../src/render/models';
import { tallyDeaths } from '../src/ui/run-records';
import { SEED, run, ticks } from './helpers';

function makeBeehiveLevel(opts: {
  surface?: Pt[];
  beehives?: BeehiveDef[];
  bears?: BearDef[];
  startX?: number;
} = {}): LevelDef {
  const surface = opts.surface ?? [
    { x: -400, y: 1400 },
    { x: -400, y: 2000 },
    { x: 2400, y: 2000 },
    { x: 2400, y: 1200 },
  ];
  return {
    id: 'beehive-test',
    name: 'Honey Grove',
    subtitle: 'Synthetic flat trail for testing Beehive & Bee Swarm encounters.',
    surface,
    start: { x: opts.startX ?? 100, y: 1970 },
    summitX: 2250,
    sun: { x: 2350, y: 1500 },
    biomes: { alpineX: 1200, ridgeX: 1800, blend: 120 },
    ponds: [],
    bears: opts.bears ?? [],
    chasms: [],
    boulderZones: [],
    storms: [],
    beehives: opts.beehives ?? [{ x: 640 }],
  };
}

test('Gary spots the beehive, pokes it, sprints in panic, and dies stung with >= 1.2 s fairness', () => {
  for (const extraDumb of [false, true]) {
    const sim = new Sim({ level: makeBeehiveLevel(), seed: SEED, modifiers: { extraDumb } });
    const [hive] = sim.hazardsOf(Beehive);
    assert.ok(hive);

    let warnedAt = -1;
    let sawShout = false;
    let sawPoke = false;
    let sawPanic = false;
    let deathCause = '';
    let deathKind = '';

    for (let i = 0; i < 60 * 20 && !deathKind; i++) {
      sim.tick();
      if (sim.gary.target === hive && warnedAt < 0) warnedAt = sim.now;
      if (sim.gary.speech.text.startsWith('!  ')) {
        if (LINES.lure.beehive?.includes(sim.gary.speech.text.slice(3))) sawShout = true;
      }
      if (hive.state === 'poking') sawPoke = true;
      if (sim.gary.panicking) sawPanic = true;
      for (const e of sim.drainEvents()) {
        if (e.type === 'death') {
          deathCause = e.cause;
          deathKind = e.kind;
        }
      }
    }

    assert.ok(warnedAt >= 0, 'Gary should notice the hanging beehive');
    assert.ok(sawShout, 'Gary should shout a beehive honey lure line');
    assert.ok(sawPoke, 'Gary should poke the beehive during the telegraph window');
    assert.ok(sawPanic, 'bee swarm should send Gary into a blind uphill panic sprint');
    assert.equal(deathKind, 'stung');
    assert.ok(CAUSES.stung.includes(deathCause), `unexpected stung cause: ${deathCause}`);
    assert.ok(
      sim.now - warnedAt >= 1200,
      `expected >= 1.2 s fairness window, got ${((sim.now - warnedAt) / 1000).toFixed(2)} s`,
    );

    // Respawn resets the hive back to hanging and gives a stung respawn line.
    run(sim, GARY.respawnMs / 1000 + 0.5, (_s, ev) => ev.some((x) => x.type === 'respawn'));
    assert.equal(hive.state, 'hanging');
    assert.ok(LINES.respawn.stung.includes(sim.gary.speech.text), `unexpected respawn line: ${sim.gary.speech.text}`);
  }
});

test('a bee-panicked Gary sprints blindly uphill straight into a bear ahead (Honey & Bears combo)', () => {
  const level = makeBeehiveLevel({
    beehives: [{ x: 640 }],
    bears: [{ minX: 980, maxX: 1120, y: 1978 }],
  });
  const sim = new Sim({ level, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);

  let deathKind = '';
  for (let i = 0; i < 60 * 15 && !deathKind; i++) {
    sim.tick();
    for (const e of sim.drainEvents()) {
      if (e.type === 'death') deathKind = e.kind;
    }
  }
  assert.equal(hive.state, 'swarm', 'swarm should still be active as Gary bolts into the bear');
  assert.equal(deathKind, 'mauled', 'blind uphill bee panic should carry Gary straight into the bear');
});

test('Gust scatters the active bee swarm, calms Gary, and earns a shrine', () => {
  const sim = new Sim({ level: makeBeehiveLevel(), seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);

  run(sim, 12, () => hive.state === 'swarm');
  ticks(sim, 15);
  assert.equal(sim.gary.panicking, true);

  // Sweeping gust across the swarm scatters the bees.
  sim.powers.gust(hive.swarmX - 30, hive.swarmY, hive.swarmX + 150, hive.swarmY - 40);
  const events = sim.drainEvents();
  assert.equal(hive.state, 'scattered');
  assert.ok(events.some((e) => e.type === 'beeSwarm' && e.kind === 'scatter'));

  ticks(sim, 5);
  assert.equal(sim.gary.panicking, false, 'Gary should calm down once the bees are scattered');

  run(sim, 10, (s) => s.shrines.length > 0);
  assert.ok(sim.shrines.length >= 1, 'scattering the bee swarm with Gust should earn a shrine');
  assert.equal(sim.shrines[0].power, 'gust');
});

test('Sky Boulder knocks the hanging beehive down early before Gary arrives', () => {
  const sim = new Sim({ level: makeBeehiveLevel(), seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);

  ticks(sim, 20);
  sim.powers.dropBoulder(hive.x);

  let knocked = false;
  run(sim, 3, (_s, ev) => {
    if (ev.some((e) => e.type === 'hiveKnock')) knocked = true;
    return hive.state === 'knocked';
  });
  assert.equal(knocked, true);
  assert.equal(hive.state, 'knocked');
  assert.equal(hive.alluring(), false);

  // Gary walks safely past the knocked-down beehive without ever panicking.
  let panicked = false;
  run(sim, 10, (s) => {
    if (s.gary.panicking) panicked = true;
    return s.gary.x > hive.x + 120;
  });
  assert.equal(panicked, false);
  assert.equal(sim.gary.alive, true);
});

test('Raise Earth temporarily blocks a panicking Gary ahead of a bear so you can scatter the bees', () => {
  const level = makeBeehiveLevel({
    beehives: [{ x: 640 }],
    bears: [{ minX: 1080, maxX: 1180, y: 1978 }],
  });
  const sim = new Sim({ level, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);

  run(sim, 12, () => hive.state === 'swarm');
  // Raise an earth pillar ahead of panicking Gary (leaving room for the 350 ms windup) to stop him running into the bear.
  const wallX = sim.gary.x + 150;
  sim.powers.raiseEarth(wallX, sim.terrain.heightAt(wallX) - 130);
  ticks(sim, 75);

  assert.equal(sim.gary.alive, true, 'Earth pillar should hold back panicking Gary from the bear');
  assert.ok(sim.gary.x < wallX + 10, `expected pillar at ${wallX} to block Gary (at ${sim.gary.x.toFixed(1)})`);

  // Scatter the swarm before sustained stinging finishes him (gust away from the bear so it scatters).
  sim.powers.gust(hive.swarmX + 30, hive.swarmY, hive.swarmX - 160, hive.swarmY - 40);
  assert.equal(hive.state, 'scattered');
  assert.ok(sim.gary.alive);
});

test('pooled BeehiveView reuses its bee pool across states, GaryAnimation animates poke/panic, and stung records/graves work', () => {
  const sim = new Sim({ level: makeBeehiveLevel(), seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);
  const follower = viewOf(hive).follow!(hive);
  const initialChildren = follower.object.children.length;

  // Hanging state.
  follower.update(sim, 1 / 60, 0.5, 1);
  // Poking state + animation.
  run(sim, 10, () => hive.state === 'poking');
  follower.update(sim, 1 / 60, sim.now / 1000, 1);
  const anim = new GaryAnimation();
  const pokePose = anim.sample(sim);
  assert.ok(pokePose.shL < -2.1 && pokePose.headTilt < -0.4, 'Gary should reach up and look up while poking the hive');

  // Swarm panic state + animation.
  run(sim, 5, () => hive.state === 'swarm');
  ticks(sim, 5);
  follower.update(sim, 1 / 60, sim.now / 1000, 1);
  const panicPose = anim.sample(sim);
  assert.ok(panicPose.shL < -2.1 && panicPose.shR < -2.1 && panicPose.mouthOpen === 1, 'Gary should flail both arms overhead in panic');
  assert.ok(sim.gary.body.velocity.x >= BEEHIVE.panicSpeed - 0.5);

  // Scattered state: exact same pooled child count (zero dynamic mesh allocations).
  sim.powers.gust(hive.swarmX - 20, hive.swarmY, hive.swarmX + 160, hive.swarmY - 30);
  follower.update(sim, 1 / 60, sim.now / 1000, 1);
  assert.equal(follower.object.children.length, initialChildren);

  // DeathKind 'stung' records & grave.
  assert.deepEqual(tallyDeaths(['stung', 'stung']), [{ label: 'Bee swarms', count: 2 }]);
  const grave = makeGrave('stung', 640);
  assert.ok(grave.children.length >= 8);
});
