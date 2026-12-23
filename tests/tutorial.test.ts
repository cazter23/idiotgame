import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { buildLevel } from '../src/sim/level';
import { Sim, type Modifiers } from '../src/sim/sim';
import {
  DEATH_TIPS_DESKTOP,
  DEATH_TIPS_TOUCH,
  formatTutorialText,
  parseTutorialSegments,
  TutorialState,
  type TutorialKeyCopy,
} from '../src/ui/tutorial-state';
import { mountain, run, runUntilDeath } from './helpers';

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

  const sim = mountain(3020);
  const tut = new TutorialState();
  tut.reset(sim);
  const desktopCard = tut.update(sim, { ...DESKTOP, earth: 'E' });
  assert.ok(desktopCard && desktopCard.body.includes('press **E** (**Right-click**)'));
  const touchCard = tut.update(sim, TOUCH);
  assert.ok(touchCard && touchCard.body.includes('Tap **Earth**'));
});

test('TutorialState gates boulder-smash behind earth-wall and unlocks it after raising a pillar', () => {
  const sim = mountain(3220);
  const tut = new TutorialState();
  tut.reset(sim);

  const first = tut.update(sim, DESKTOP);
  assert.ok(first);
  assert.equal(first.highlight, 'earth');

  sim.powers.raiseEarth(sim.gary.x + 120, sim.terrain.heightAt(sim.gary.x + 120) - 120);
  run(sim, 0.8, () => false);
  tut.onEvents([{ type: 'pillar', x: sim.gary.x + 120, y: sim.gary.y }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'done');

  // After the brief completion flash expires, boulder-smash takes over on the slope.
  run(sim, 1.5);
  const next = tut.update(sim, DESKTOP);
  assert.ok(next);
  assert.equal(next.highlight, 'boulder');
});

test('boulder-smash completes on a god boulder impact, not a natural boulder smash', () => {
  const sim = mountain(3220);
  const tut = new TutorialState();
  tut.reset(sim);
  assert.equal(tut.update(sim, DESKTOP)?.highlight, 'earth');

  sim.powers.raiseEarth(sim.gary.x + 120, sim.terrain.heightAt(sim.gary.x + 120) - 120);
  run(sim, 0.8, () => false);
  tut.onEvents([{ type: 'pillar', x: sim.gary.x + 120, y: sim.gary.y }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'done');
  run(sim, 1.5);
  const boulderStep = tut.update(sim, DESKTOP);
  assert.ok(boulderStep);
  assert.equal(boulderStep.highlight, 'boulder');

  // A natural rolling boulder crumbling or breaking on a pillar must not complete the step.
  tut.onEvents([{ type: 'boulderSmash', x: sim.gary.x + 200, y: sim.gary.y, r: 24 }], sim.now);
  const stillWaiting = tut.update(sim, DESKTOP);
  assert.ok(stillWaiting);
  assert.equal(stillWaiting.kind, 'step');
  assert.equal(stillWaiting.highlight, 'boulder');

  // A player-dropped god boulder hitting the ground/rock emits boulderLanded with god=true.
  tut.onEvents([{ type: 'boulderLanded', x: sim.gary.x + 200, y: sim.gary.y, god: true }], sim.now);
  assert.equal(tut.update(sim, DESKTOP)?.kind, 'done');
});

test('boulder-smash unlocks past bypassAfterX even when earth-wall was skipped', () => {
  const sim = mountain(3400);
  const tut = new TutorialState();
  tut.reset(sim);
  // Jump straight over the earth-wall range before its memo ever goes active.
  Matter.Body.setPosition(sim.gary.body, { x: 3600, y: sim.terrain.heightAt(3600) - 30 });
  const card = tut.update(sim, DESKTOP);
  assert.ok(card);
  assert.equal(card.kind, 'step');
  assert.equal(card.highlight, 'boulder');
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
