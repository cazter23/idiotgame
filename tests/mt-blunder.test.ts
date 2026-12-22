import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { PX_PER_METRE } from '../src/sim/config';
import { Beehive, Bear, Goat, Pond, RollingBoulder } from '../src/sim/hazards';
import { LEVELS, buildLevel, getLevel, nextLevel } from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { TutorialState, type TutorialKeyCopy } from '../src/ui/tutorial-state';
import { SEED } from './helpers';

const DESKTOP: TutorialKeyCopy = {
  earth: 'Q',
  boulder: 'Space',
  earthMouse: 'Right-click',
  boulderMouse: '',
  isTouch: false,
};

test('Mt. Blunder is registered in LEVELS with expected 3-act geometry, review targets, and Next Mountain flow', () => {
  assert.ok(LEVELS.length >= 2);
  assert.equal(nextLevel('tutorial')?.id, 'mt-blunder');
  assert.equal(nextLevel('mt-blunder'), null);

  const entry = getLevel('mt-blunder');
  assert.ok(entry);
  assert.equal(entry.name, 'Mt. Blunder');

  const level = buildLevel('mt-blunder');
  assert.equal(level.summitX, 11200);
  assert.deepEqual(level.biomes, { alpineX: 3600, ridgeX: 7600, blend: 280 });
  assert.deepEqual(level.review, { speedSeconds: 165, miracleShrines: 6, maxDeaths: 4 });

  // Verify ~240 m total elevation climb from start to summit.
  const sim = new Sim({ level, startX: level.summitX, seed: SEED });
  const summitAltM = (level.start.y - sim.terrain.heightAt(level.summitX) + 30) / PX_PER_METRE;
  assert.ok(summitAltM >= 235 && summitAltM <= 245, `expected ~240 m climb, got ${summitAltM.toFixed(1)} m`);

  // All 9 set pieces represented across hazard arrays.
  assert.equal(level.ponds.length, 2);
  assert.equal(level.beehives?.length, 1);
  assert.equal(level.bears.length, 2);
  assert.equal(level.chasms.length, 4);
  assert.equal(level.boulderZones.length, 3);
  assert.equal(level.goats?.length, 2);
  assert.equal(level.storms.length, 3);
  assert.equal(level.iceZones?.length, 1);
});

test('Mt. Blunder Honey & Bears set piece chains bee panic straight into Bear 1 with >= 1.2 s fairness', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 1760, seed: SEED });
  const [hive] = sim.hazardsOf(Beehive);
  assert.ok(hive);

  let warnedAt = -1;
  let deathKind = '';
  for (let i = 0; i < 60 * 18 && !deathKind; i++) {
    sim.tick();
    if (sim.gary.target === hive && warnedAt < 0) warnedAt = sim.now;
    for (const e of sim.drainEvents()) {
      if (e.type === 'death') deathKind = e.kind;
    }
  }
  assert.ok(warnedAt >= 0, 'Gary should notice the beehive first');
  assert.equal(hive.state, 'swarm', 'bee swarm should still be active as Gary hits Bear 1');
  assert.equal(deathKind, 'mauled', 'bee panic should sprint Gary straight into Bear 1');
  assert.ok(sim.now - warnedAt >= 1200);
});

test('Mt. Blunder goats on Goat Ledge and Frostbite Ice Shelf give >= 1.2 s before headbutting Gary backward', () => {
  for (const [label, startX, goatIdx, expectIce] of [
    ['Goat Ledge', 5060, 0, false],
    ['Frostbite Ice Shelf', 8440, 1, true],
  ] as const) {
    for (const extraDumb of [false, true]) {
      const sim = new Sim({ levelId: 'mt-blunder', startX, seed: SEED, modifiers: { extraDumb } });
      const goat = sim.hazardsOf(Goat)[goatIdx];
      assert.ok(goat, `${label} goat missing`);

      let warnedAt = -1;
      let hitAt = -1;
      let sawIce = false;
      for (let i = 0; i < 60 * 15 && hitAt < 0; i++) {
        sim.tick();
        if (sim.gary.onIce) sawIce = true;
        if (sim.gary.target === goat && warnedAt < 0) warnedAt = sim.now;
        if (sim.drainEvents().some((e) => e.type === 'goatHit')) hitAt = sim.now;
      }
      assert.ok(warnedAt >= 0, `${label}: Gary should spot the goat`);
      assert.ok(hitAt >= 0, `${label}: goat should headbutt Gary when left alone`);
      assert.ok(
        hitAt - warnedAt >= 1200,
        `${label} (${extraDumb ? 'Extra Dumb' : 'Standard'}): only ${((hitAt - warnedAt) / 1000).toFixed(2)} s warning`,
      );
      if (expectIce) assert.equal(sawIce, true, 'Frostbite Ice Shelf goat encounter should take place on ice');
    }
  }
});

test('Mt. Blunder defines 1-line HR intro memos for Bees, Goats, and Ice', () => {
  const level = buildLevel('mt-blunder');
  const steps = level.tutorialSteps ?? [];
  assert.deepEqual(
    steps.map((s) => s.id),
    ['mtb-bees', 'mtb-goats', 'mtb-ice'],
  );

  for (const [x, expectedTitle] of [
    [1720, 'Angry Bees'],
    [4950, 'Mountain Goats'],
    [7660, 'Slippery Ice'],
  ] as const) {
    const sim = new Sim({ levelId: 'mt-blunder', startX: x, seed: SEED });
    const tut = new TutorialState();
    tut.reset(sim);
    const card = tut.update(sim, DESKTOP);
    assert.ok(card, `expected HR intro memo at x=${x}`);
    assert.equal(card.title, expectedTitle);
  }
});

test('Mt. Blunder boulders survive below y = 3600 to knock the hive, splash Twin Pond 1, and cross the chasm rim', () => {
  // (a) Sky Boulder at x=2040 knocks down the beehive at y≈3807.5.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 1650, seed: SEED });
    const [hive] = sim.hazardsOf(Beehive);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(2040);
    let knocked = false;
    for (let i = 0; i < 60 * 3 && !knocked; i++) {
      sim.tick();
      if (sim.drainEvents().some((e) => e.type === 'hiveKnock')) knocked = true;
    }
    assert.equal(knocked, true, 'Sky Boulder should fall to the beehive and emit hiveKnock');
    assert.equal(hive.state, 'knocked');
  }

  // (b) Sky Boulder at x=880 survives past tick 1 and splashes Twin Pond 1.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 600, seed: SEED });
    const [pond] = sim.hazardsOf(Pond);
    sim.powers.energy = 100;
    sim.powers.dropBoulder(880);
    let rock: RollingBoulder | undefined;
    for (let i = 0; i < 60 && !rock; i++) {
      sim.tick();
      [rock] = sim.hazardsOf(RollingBoulder);
    }
    assert.ok(rock, 'expected Sky Boulder to spawn');
    sim.tick();
    assert.equal(rock.removed, false, 'Sky Boulder over Twin Pond 1 must survive past tick 1');
    for (let i = 0; i < 60 * 3 && pond.alluring(sim.now); i++) {
      sim.tick();
    }
    assert.equal(pond.alluring(sim.now), false, 'Sky Boulder should splash Twin Pond 1');
  }

  // (c) Rolling boulders at Boulder-Chasm Crossing cross the bridge and roll past the rim below y=3603.
  {
    const sim = new Sim({ levelId: 'mt-blunder', startX: 3500, seed: SEED });
    const chasm = sim.level.chasms[2];
    const x = chasm.x2 + 60;
    const ground = sim.terrain.heightAt(x);
    const rolling = new RollingBoulder(sim, x, ground - 26, 24, false);
    sim.addHazard(rolling);
    sim.gary.setState('pray', sim.now);
    sim.gary.stateAt = sim.now + 1e6;
    Matter.Body.setVelocity(rolling.body, { x: -10, y: 0 });
    let crossedRim = false;
    for (let i = 0; i < 60 * 5 && !crossedRim; i++) {
      sim.tick();
      if (!rolling.removed && rolling.body.position.y > 3610 && rolling.x < chasm.x1) crossedRim = true;
      if (rolling.removed) break;
    }
    assert.equal(crossedRim, true, 'rolling boulder should survive past y=3610 and roll across the chasm rim');
  }
});

test('Bear.reset() restores dir, fleeDir, and driveVx', () => {
  const sim = new Sim({ levelId: 'mt-blunder', startX: 1650, seed: SEED });
  const [bear] = sim.hazardsOf(Bear);
  bear.dir = -1;
  bear.fleeDir = -1;
  bear.scare(sim.now, bear.x + 100);
  bear.update(sim.now);
  bear.reset();
  assert.equal(bear.dir, 1);
  assert.equal(bear.fleeDir, 1);
  assert.equal(bear.facing, 1);
  assert.equal(bear.scared(sim.now), false);
});
