import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { buildLevel } from '../src/sim/level';
import { CAUSES } from '../src/sim/lines';
import { Sim, type Modifiers } from '../src/sim/sim';
import {
  DEATH_TIPS_DESKTOP,
  DEATH_TIPS_TOUCH,
  formatTutorialText,
  parseTutorialSegments,
  TutorialState,
  type TutorialKeyCopy,
} from '../src/ui/tutorial-state';
import { makeTestLevel, mountain, run, runUntilDeath } from './helpers';

const DESKTOP: TutorialKeyCopy = {
  earth: 'Q',
  boulder: 'Space',
  earthMouse: 'Right-click',
  boulderMouse: '',
  isTouch: false,
};

const TOUCH: TutorialKeyCopy = {
  ...DESKTOP,
  isTouch: true,
};

test('Sunny Foothills defines unique, well-formed tutorial steps covering all three powers', () => {
  const level = buildLevel('tutorial');
  const steps = level.tutorialSteps ?? [];
  assert.ok(steps.length >= 6);
  const ids = steps.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  const highlights = new Set(steps.map((s) => s.highlight).filter(Boolean));
  assert.deepEqual(highlights, new Set(['gust', 'earth', 'boulder']));
  for (const s of steps) {
    assert.ok(s.title.length > 0 && s.desktop.length > 0 && s.touch.length > 0);
    if (s.trigger.kind === 'range') {
      assert.ok(s.trigger.minX < s.trigger.maxX, `${s.id} has inverted range`);
    }
  }
});

test('Sunny Foothills defines a unified climb with two boulder tiers and clean storm-to-summit separation', () => {
  const level = buildLevel('tutorial');
  assert.ok(level.boulderZones.length >= 2, 'expected separate boulder tiers for Earth Wall and Sky Boulder');
  assert.equal((level.platforms ?? []).length, 0, 'Sunny Foothills keeps one unified trail without bypass platforms');
  // Storm cloud must sit cleanly before the summit crown so the finale isn't crowded.
  for (const st of level.storms) {
    assert.ok(level.summitX - st.x >= 400, `storm at ${st.x} is too close to summitX=${level.summitX}`);
  }
});

test('TutorialState introduces Gust at Base Camp and flashes completion when cast', () => {
  const sim = mountain(0);
  const tut = new TutorialState();
  tut.reset(sim);

  const initial = tut.update(sim, DESKTOP);
  assert.ok(initial);
  assert.equal(initial.kind, 'step');
  assert.equal(initial.highlight, 'gust');
  assert.match(initial.body, /Left-drag/);

  sim.powers.gust(sim.gary.x - 40, sim.gary.y, sim.gary.x + 60, sim.gary.y - 20);
  sim.tick();
  tut.onEvents(sim.drainEvents(), sim.now);

  const done = tut.update(sim, DESKTOP);
  assert.ok(done);
  assert.equal(done.kind, 'done');
  assert.equal(done.title, initial.title);
});

test('TutorialState expands custom keybinds, swapped mouse controls, touch copy, and bold spans', () => {
  assert.equal(
    formatTutorialText('Press **{earth}** (**{earthMouse}**); **{boulder}{boulderMouse}**', {
      earth: 'E',
      boulder: 'F',
      earthMouse: 'Middle-click',
      boulderMouse: ' or Right-click',
      isTouch: false,
    }),
    'Press **E** (**Middle-click**); **F or Right-click**',
  );
  assert.deepEqual(parseTutorialSegments('Aim ahead & press **Q** (**Right-click**).'), [
    { text: 'Aim ahead & press ', bold: false },
    { text: 'Q', bold: true },
    { text: ' (', bold: false },
    { text: 'Right-click', bold: true },
    { text: ').', bold: false },
  ]);

  const sim = mountain(3200);
  const tut = new TutorialState();
  tut.reset(sim);
  const desktopCard = tut.update(sim, { ...DESKTOP, earth: 'E' });
  assert.ok(desktopCard && desktopCard.body.includes('press **E** (**Right-click**)'));
  const touchCard = tut.update(sim, TOUCH);
  assert.ok(touchCard && touchCard.body.includes('Tap **Earth**'));
});

test('earth-wall distinguishes empty cast ack from real boulder block/ricochet and separates from boulder-smash', () => {
  const sim = mountain(3220);
  const tut = new TutorialState();
  tut.reset(sim);

  const first = tut.update(sim, DESKTOP);
  assert.ok(first);
  assert.equal(first.highlight, 'earth');

  // Empty pillar cast gives neutral ack, not a rescue celebration.
  tut.onEvents([{ type: 'pillar', x: sim.gary.x + 120, y: sim.gary.y }], sim.now);
  const ack = tut.update(sim, DESKTOP);
  assert.ok(ack);
  assert.equal(ack.kind, 'ack');
  assert.equal(tut.learnedIds.has('earth-wall'), false);

  // Real boulder block completes the earth-wall step truthfully.
  tut.onEvents([
    { type: 'hazardCounter', hazard: 'boulder', hazardId: 1, power: 'earth', outcome: 'block', x: sim.gary.x + 120, y: sim.gary.y },
  ], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'done');
  assert.equal(tut.learnedIds.has('earth-wall'), true);

  // Moving onto the middle shelf / Tier 2 activates boulder-smash cleanly.
  run(sim, 1.8);
  Matter.Body.setPosition(sim.gary.body, { x: 3720, y: sim.terrain.heightAt(3720) - 30 });
  const next = tut.update(sim, DESKTOP);
  assert.ok(next);
  assert.equal(next.highlight, 'boulder');
});

test('boulder-smash distinguishes empty sky rock landing from real rolling-rock interception', () => {
  const sim = mountain(3720);
  const tut = new TutorialState();
  tut.reset(sim);
  const boulderStep = tut.update(sim, DESKTOP);
  assert.ok(boulderStep);
  assert.equal(boulderStep.highlight, 'boulder');

  // A natural rolling boulder crumbling must not complete the step.
  tut.onEvents([{ type: 'boulderSmash', x: sim.gary.x + 200, y: sim.gary.y, r: 24 }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'step');

  // A sky rock landing on empty ground shows neutral ack, not a rescue celebration.
  tut.onEvents([{ type: 'boulderLanded', x: sim.gary.x + 200, y: sim.gary.y, god: true }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'ack');
  assert.equal(tut.learnedIds.has('boulder-smash'), false);

  // A real god-rock vs natural-rock smash completes the step truthfully.
  tut.onEvents([
    { type: 'hazardCounter', hazard: 'boulder', hazardId: 2, power: 'boulder', outcome: 'smash', x: sim.gary.x + 200, y: sim.gary.y },
  ], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'done');
  assert.equal(tut.learnedIds.has('boulder-smash'), true);
});

test('boulder-smash unlocks past bypassAfterX even when earth-wall was skipped and records alternate completion', () => {
  const sim = mountain(3400);
  const tut = new TutorialState();
  tut.reset(sim);
  assert.equal(tut.update(sim, DESKTOP)?.highlight, 'earth');
  // Clear Tier 1 without casting Earth -> alternate completion, then Tier 2 unlocks cleanly.
  Matter.Body.setPosition(sim.gary.body, { x: 3720, y: sim.terrain.heightAt(3720) - 30 });
  const card = tut.update(sim, DESKTOP);
  assert.ok(card);
  assert.equal(card.kind, 'step');
  assert.equal(card.highlight, 'boulder');
  assert.equal(tut.alternateIds.has('earth-wall'), true);
  assert.equal(tut.learnedIds.has('earth-wall'), false);
});

test('death takes precedence over a same-tick counter event so no false celebration flashes', () => {
  const sim = mountain(3720);
  const tut = new TutorialState();
  tut.reset(sim);
  assert.equal(tut.update(sim, DESKTOP)?.highlight, 'boulder');

  tut.onEvents([
    { type: 'hazardCounter', hazard: 'boulder', hazardId: 3, power: 'boulder', outcome: 'smash', x: sim.gary.x + 40, y: sim.gary.y },
    { type: 'death', cause: 'Smitten by his own guardian.', kind: 'smitten', x: sim.gary.x, y: sim.gary.y },
  ], sim.now);
  assert.equal(tut.learnedIds.has('boulder-smash'), false);
  tut.onEvents([{ type: 'respawn', x: sim.gary.x, y: sim.gary.y }], sim.now);
  const tip = tut.update(sim, DESKTOP);
  assert.ok(tip);
  assert.equal(tip.kind, 'tip');
  assert.equal(tip.title, 'Field Tip');
});

test('TutorialState shows the Low Faith field tip once per climb and re-arms on reset', () => {
  const sim = mountain(0);
  const tut = new TutorialState();
  tut.reset(sim);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'step');

  tut.onEvents([{ type: 'denied' }], sim.now);
  const tip = tut.update(sim, DESKTOP);
  assert.ok(tip);
  assert.equal(tip.kind, 'tip');
  assert.equal(tip.title, 'Low Faith');
  assert.match(tip.body, /Faith/);
  assert.match(tip.body, /halo/);

  // Expire the tip; spamming denied again must not repeat it this climb.
  sim.now += 4500;
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'step');
  tut.onEvents([{ type: 'denied' }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'step');

  // A fresh climb (reset) arms it again.
  tut.reset(sim);
  tut.onEvents([{ type: 'denied' }], sim.now);
  const again = tut.update(sim, DESKTOP);
  assert.ok(again);
  assert.equal(again.title, 'Low Faith');
});

test('Low Faith tip waits for the next denied cast if a completion celebration is showing', () => {
  const sim = mountain(0);
  const tut = new TutorialState();
  tut.reset(sim);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'step');

  // Complete Gust to trigger the brief 'done' celebration, then immediately emit 'denied'.
  tut.onEvents([{ type: 'gust', x: 0, y: 0, dx: 1, dy: 0, strength: 1 }], sim.now);
  tut.onEvents([{ type: 'denied' }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'done');

  // Once the celebration expires, a subsequent 'denied' must still show the Low Faith tip.
  sim.now += 1500;
  tut.update(sim, DESKTOP);
  tut.onEvents([{ type: 'denied' }], sim.now);
  const tip = tut.update(sim, DESKTOP);
  assert.ok(tip);
  assert.equal(tip.kind, 'tip');
  assert.equal(tip.title, 'Low Faith');
});

test('TutorialState disables itself for any active modifier, including new ones', () => {
  const futureModifier = new Sim({
    levelId: 'tutorial',
    seed: 1,
    modifiers: { futureChallenge: true } as unknown as Modifiers,
  });
  const tut = new TutorialState();
  tut.reset(futureModifier);
  assert.equal(tut.update(futureModifier, DESKTOP), null);
});

test('death tips share duplicated copy while keeping touch-specific controls', () => {
  for (const kind of ['drowned', 'mauled', 'spiked', 'flung', 'splat'] as const) {
    assert.equal(DEATH_TIPS_DESKTOP[kind], DEATH_TIPS_TOUCH[kind]);
    assert.ok(DEATH_TIPS_DESKTOP[kind].length > 0);
  }
  for (const kind of ['flattened', 'smitten', 'zapped', 'stung'] as const) {
    assert.notEqual(DEATH_TIPS_DESKTOP[kind], DEATH_TIPS_TOUCH[kind]);
    assert.ok(DEATH_TIPS_DESKTOP[kind].length > 0 && DEATH_TIPS_TOUCH[kind].length > 0);
  }
});

test('TutorialState shows shrine memo on first shrine and reactive HR tip after dying', () => {
  const sim = mountain(650);
  const tut = new TutorialState();
  tut.reset(sim);
  tut.update(sim, DESKTOP);

  // Let Gary drown in the pond: card hides while dead, then shows a Field Tip on respawn.
  runUntilDeath(sim, 20);
  tut.onEvents([{ type: 'death', cause: 'Tried to breathe like a fish.', kind: 'drowned', x: sim.gary.x, y: sim.gary.y }], sim.now);
  assert.equal(tut.update(sim, DESKTOP), null, 'memo should hide while the death card is up');

  run(sim, 3.2, (s) => s.gary.alive);
  tut.onEvents([{ type: 'respawn', x: sim.gary.x, y: sim.gary.y }], sim.now);
  const tip = tut.update(sim, DESKTOP);
  assert.ok(tip);
  assert.equal(tip.kind, 'tip');
  assert.match(tip.body, /pond/i);

  // Earning a shrine triggers the shrine explanation card once past the pond.
  tut.onEvents([{ type: 'shrine', x: 1220, y: 2800, to: 'The Great Whoosh', power: 'gust' }], sim.now);
  const simAfter = mountain(1260);
  const shrineTut = new TutorialState();
  shrineTut.reset(simAfter);
  shrineTut.onEvents([{ type: 'shrine', x: 1220, y: 2800, to: 'The Great Whoosh', power: 'gust' }], simAfter.now);
  const shrineCard = shrineTut.update(simAfter, DESKTOP);
  assert.ok(shrineCard);
  assert.match(shrineCard.title, /Shrine/i);
});

test('TutorialState disables itself for challenge climbs, levels without steps, and after Skip', () => {
  const challengeSim = new Sim({ levelId: 'tutorial', seed: 1, modifiers: { extraDumb: true } });
  const tut = new TutorialState();
  tut.reset(challengeSim);
  assert.equal(tut.update(challengeSim, DESKTOP), null);

  const customSim = new Sim({ level: { ...buildLevel('tutorial'), id: 'no-tut', tutorialSteps: undefined }, seed: 1 });
  tut.reset(customSim);
  assert.equal(tut.update(customSim, DESKTOP), null);

  const normalSim = mountain(0);
  tut.reset(normalSim);
  assert.ok(tut.update(normalSim, DESKTOP));
  tut.dismiss();
  assert.equal(tut.update(normalSim, DESKTOP), null);
  // Quick restart preserves Skip; returning to title re-enables.
  tut.reset(normalSim, true);
  assert.equal(tut.update(normalSim, DESKTOP), null);
  tut.reset(normalSim, false);
  assert.ok(tut.update(normalSim, DESKTOP));
});

test('Elevated high-road platforms let Gary glance past bears below even from low horizontal speed', () => {
  const level = makeTestLevel({
    bears: [{ minX: 320, maxX: 620, y: 1770 }],
    platforms: [{ x1: 280, x2: 680, y: 1650, thickness: 18, style: 'wood' }],
  });
  const sim = new Sim({ level, seed: 1, startX: 300 });
  Matter.Body.setPosition(sim.gary.body, { x: 320, y: 1650 - 16 });
  Matter.Body.setVelocity(sim.gary.body, { x: 0.4, y: 0 });
  run(sim, 2.0);
  assert.equal(sim.gary.alive, true);
  assert.ok(sim.gary.x > 400, 'Gary should stroll cleanly across the platform without dropping to hug the bear');
  assert.ok(sim.gary.y < 1650, 'Gary should stay on top of the elevated platform');
});

test('Pond skims high-speed Gary across the surface instead of stalling him in water drag', () => {
  const level = makeTestLevel({
    surface: [
      { x: -200, y: 500 },
      { x: 200, y: 500 },
      { x: 240, y: 590 },
      { x: 420, y: 590 },
      { x: 460, y: 500 },
      { x: 1000, y: 500 },
    ],
    ponds: [{ x1: 200, x2: 460, surfaceY: 506, bottomY: 590 }],
  });
  const fastSim = new Sim({ level, seed: 1, startX: 120 });
  run(fastSim, 1.1);
  fastSim.gary.lastGroundAt = -1e9;
  Matter.Body.setPosition(fastSim.gary.body, { x: 230, y: 508 });
  Matter.Body.setVelocity(fastSim.gary.body, { x: 7.0, y: 0.4 });
  run(fastSim, 0.25);

  const slowSim = new Sim({ level, seed: 1, startX: 120 });
  run(slowSim, 1.1);
  slowSim.gary.lastGroundAt = -1e9;
  Matter.Body.setPosition(slowSim.gary.body, { x: 230, y: 508 });
  Matter.Body.setVelocity(slowSim.gary.body, { x: 2.0, y: 0.4 });
  run(slowSim, 0.25);

  assert.equal(fastSim.gary.diving, false);
  assert.equal(fastSim.gary.drown, 0);
  assert.ok(
    fastSim.gary.body.velocity.x > slowSim.gary.body.velocity.x + 2.0,
    `expected skim speed (${fastSim.gary.body.velocity.x.toFixed(2)}) to far exceed normal water drag (${slowSim.gary.body.velocity.x.toFixed(2)})`,
  );
});

test('Sky Boulder dropped over a Chasm buries the shiny coin so Gary walks across safely', () => {
  const level = makeTestLevel({
    surface: [
      { x: -200, y: 500 },
      { x: 300, y: 500 },
      { x: 300, y: 800 },
      { x: 540, y: 800 },
      { x: 540, y: 500 },
      { x: 1000, y: 500 },
    ],
    chasms: [{ x1: 300, x2: 540, topY: 500, floorY: 800, dropPanelWidth: 64 }],
  });
  const sim = new Sim({ level, seed: 1, startX: 200 });
  sim.powers.dropBoulder(420);
  run(sim, 6.0);
  assert.equal(sim.gary.alive, true, 'Gary should cross the bridge safely once the coin is buried');
  assert.ok(sim.gary.x > 560, `expected Gary past the chasm, got x=${sim.gary.x.toFixed(0)}`);
});

test('Storm lightning-rod catch refunds Faith and grants Gary a static Hyped sprint boost', () => {
  const level = makeTestLevel({
    storms: [{ x: 400, rodHintX: 460 }],
  });
  const sim = new Sim({ level, seed: 1, startX: 350 });
  run(sim, 1.4);
  sim.powers.raiseEarth(460, sim.terrain.heightAt(460) - 200);
  assert.equal(sim.powers.pillars.length, 1, 'expected Earth lightning rod to raise');
  const faithAfterCast = sim.powers.energy;
  let rodHit = false;
  run(sim, 4.0, (_s, events) => {
    if (events.some((ev) => ev.type === 'hazardCounter' && ev.hazard === 'storm' && ev.outcome === 'rod')) rodHit = true;
    return rodHit;
  });
  assert.equal(rodHit, true, 'expected lightning bolt to strike the Earth rod');
  assert.ok(sim.gary.hypedUntil > sim.now, 'expected Gary to receive a Hyped sprint boost from the lightning-rod catch');
  assert.ok(sim.powers.energy > faithAfterCast + 10, 'expected Faith refund from the lightning-rod catch');
});

test('cause-specific Field Tips distinguish Falling Trees and Blowholes from boulders and lava pits', () => {
  const sim = mountain(650);
  const tut = new TutorialState();
  tut.reset(sim);
  tut.onEvents([{ type: 'death', cause: CAUSES.fallingTree[0], kind: 'flattened', x: 650, y: 1800 }], sim.now);
  tut.onEvents([{ type: 'respawn', x: 650, y: 1800 }], sim.now + 100);
  const treeTip = tut.update(sim, DESKTOP);
  assert.ok(treeTip && treeTip.kind === 'tip', 'expected Field Tip after Falling Tree death');
  assert.match(treeTip.body, /groaning tree/i, 'Falling Tree death should show timber tip instead of boulder tip');

  tut.onEvents([{ type: 'death', cause: CAUSES.blowhole[0], kind: 'toasted', x: 650, y: 1800 }], sim.now + 200);
  tut.onEvents([{ type: 'respawn', x: 650, y: 1800 }], sim.now + 300);
  const blowholeTip = tut.update(sim, DESKTOP);
  assert.ok(blowholeTip && blowholeTip.kind === 'tip', 'expected Field Tip after Blowhole death');
  assert.match(blowholeTip.body, /Blowhole/i, 'Blowhole death should show Blowhole tip instead of lava pit tip');
});
