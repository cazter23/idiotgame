import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PX_PER_METRE } from '../src/sim/config';
import { Beehive, Goat } from '../src/sim/hazards';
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
