// Gameplay Cohesion Pass: Casual forward-gust grace, interruptible shrine prayer,
// loadout-aware tutorial/death copy, grounded Earth springboard vault, and summary breadcrumbs.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import Matter from 'matter-js';
import { GARY, POWERS, SKILL, SPRINT } from '../src/sim/config';
import { buildLevel } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';
import {
  formatTutorialText,
  TutorialState,
  type TutorialKeyCopy,
} from '../src/ui/tutorial-state';
import { RunSummary } from '../src/ui/run-summary';
import { FakeElement, withFakeDom } from './fake-dom';
import { makeTestLevel, run, SEED, ticks } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const { Hud } = await import('../src/ui/hud');

const COPY: TutorialKeyCopy = {
  earth: 'Q',
  boulder: 'Space',
  earthMouse: 'Right-click',
  boulderMouse: '',
  nimbus: 'E',
  nimbusMouse: ' or Middle-click',
  tether: 'R',
  tetherMouse: ' or Right-click',
  isTouch: false,
};

function byClass(root: FakeElement, cls: string): FakeElement | null {
  if (root.classList.contains(cls)) return root;
  for (const child of root.children) {
    const found = byClass(child, cls);
    if (found) return found;
  }
  return null;
}

test('Casual forward gusts use the higher daze grace without Tailwind Zeal or callout events', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  const g = sim.gary;
  const startX = g.x;
  sim.powers.gust(g.x, g.y, g.x + 100, g.y);
  const events = sim.drainEvents();

  assert.equal(sim.mode, 'casual');
  assert.notEqual(g.state, 'dazed', 'a medium forward gust must not daze Gary in Casual');
  assert.ok(
    g.body.velocity.x > GARY.gustDazeSpeed && g.body.velocity.x < SPRINT.tailwindDazeSpeed,
    `expected a medium forward push between the old and Sprint thresholds, got ${g.body.velocity.x}`,
  );
  assert.equal(events.some((e) => e.type === 'tailwind'), false, 'Casual must not emit Sprint tailwind events');
  assert.equal(sim.zeal, 0, 'Casual must not gain Zeal from a forward gust');
  ticks(sim, 3);
  assert.ok(sim.gary.x > startX, 'the forward gust should move Gary cleanly uphill');
  assert.notEqual(sim.gary.state, 'dazed');
});

test('Casual shrines still enter prayer, and Gust/Nimbus/Tether/Earth interrupts return Gary to wander', () => {
  const shrineSim = new Sim({ level: makeTestLevel(), seed: SEED });
  ticks(shrineSim, 5);
  shrineSim.debugTriggerMiracle('gust');
  assert.equal(shrineSim.gary.state, 'pray', 'a new Casual shrine should still start a prayer');

  // Forward Gust interrupts prayer.
  const gustSim = new Sim({ level: makeTestLevel(), seed: SEED });
  ticks(gustSim, 5);
  gustSim.debugTriggerMiracle('gust');
  assert.equal(gustSim.gary.state, 'pray');
  gustSim.powers.gust(gustSim.gary.x, gustSim.gary.y, gustSim.gary.x + 100, gustSim.gary.y);
  assert.equal(gustSim.gary.state, 'wander');

  // Upward lift Gust interrupts prayer cleanly without immediately dazing Gary.
  const liftGustSim = new Sim({ level: makeTestLevel(), seed: SEED });
  ticks(liftGustSim, 5);
  liftGustSim.debugTriggerMiracle('gust');
  assert.equal(liftGustSim.gary.state, 'pray');
  liftGustSim.powers.gust(liftGustSim.gary.x, liftGustSim.gary.y, liftGustSim.gary.x, liftGustSim.gary.y - 80);
  assert.equal(liftGustSim.gary.state, 'wander', 'upward prayer-interrupt gust must wake Gary without dazing him');

  // Nimbus bounce interrupts prayer.
  const nimbusSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'nimbus', 'earth'], seed: SEED });
  nimbusSim.powers.energy = 100;
  assert.ok(nimbusSim.powers.summonNimbus(300, 1765));
  ticks(nimbusSim, 10);
  nimbusSim.debugTriggerMiracle('nimbus');
  assert.equal(nimbusSim.gary.state, 'pray');
  nimbusSim.gary.lastGroundAt = -1e9;
  Matter.Body.setPosition(nimbusSim.gary.body, { x: 300, y: 1735 });
  Matter.Body.setVelocity(nimbusSim.gary.body, { x: 0, y: 2 });
  const bounceEvents = run(nimbusSim, 0.4, (_s, ev) => ev.some((e) => e.type === 'nimbusBounce' && e.kind === 'gary'));
  assert.ok(bounceEvents.some((e) => e.type === 'nimbusBounce' && e.kind === 'gary'));
  assert.equal(nimbusSim.gary.state, 'wander');

  // Halo Tether latch interrupts prayer.
  const tetherSim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED });
  tetherSim.powers.energy = 100;
  ticks(tetherSim, 5);
  tetherSim.debugTriggerMiracle('tether');
  assert.equal(tetherSim.gary.state, 'pray');
  const anchor = tetherSim.powers.summonTether(tetherSim.gary.x + 50, tetherSim.gary.y - 120);
  assert.ok(anchor);
  const latchEvents = run(tetherSim, 0.5, (_s, ev) => ev.some((e) => e.type === 'tetherLatch' && e.kind === 'gary'));
  assert.ok(latchEvents.some((e) => e.type === 'tetherLatch' && e.kind === 'gary'));
  assert.equal(tetherSim.gary.state, 'wander');

  // Rising Earth pillar top-lift interrupts prayer well before prayMs expires.
  const earthSim = new Sim({ level: makeTestLevel(), seed: SEED });
  earthSim.powers.energy = 100;
  ticks(earthSim, 5);
  earthSim.debugTriggerMiracle('earth');
  assert.equal(earthSim.gary.state, 'pray');
  const y0 = earthSim.gary.y;
  earthSim.powers.raiseEarth(earthSim.gary.x, earthSim.gary.y - 150);
  let vaulted = false;
  for (let i = 0; i < 50 && !vaulted; i++) {
    earthSim.tick();
    if ((earthSim.gary.state as string) === 'wander' && earthSim.gary.y < y0 - 5) vaulted = true;
  }
  assert.ok(vaulted, 'rising pillar top-lift should interrupt prayer into a springboard vault');
  assert.equal(earthSim.gary.state as string, 'wander');
  assert.ok(earthSim.gary.alive);
  // Vaulted momentum from a standing prayer (vx = 0 -> liftForwardBoost = 2.6) must survive subsequent ticks
  // instead of being scrubbed by the pillar's 0.9 friction or snapped back to walkSpeed by applyDrive.
  const peakVxAfterLaunch = earthSim.gary.body.velocity.x;
  ticks(earthSim, 4);
  assert.ok(
    earthSim.gary.body.velocity.x > GARY.walkSpeed + 0.6,
    `expected airborne vault forward speed to persist (> ${GARY.walkSpeed + 0.6}), got ${earthSim.gary.body.velocity.x} (launch ${peakVxAfterLaunch})`,
  );
});

test('formatTutorialText substitutes nimbus/tether tokens, strips empty earthMouse parens, and intro memos use them', () => {
  assert.equal(
    formatTutorialText('Press **{nimbus}{nimbusMouse}** and **{tether}{tetherMouse}**', COPY),
    'Press **E or Middle-click** and **R or Right-click**',
  );
  assert.equal(
    formatTutorialText('Aim ahead & press **{earth}** (**{earthMouse}**) to block boulders.', {
      earth: 'Space',
      boulder: 'Q',
      earthMouse: '',
      boulderMouse: ' or Right-click',
      isTouch: false,
    }),
    'Aim ahead & press **Space** to block boulders.',
  );
  assert.equal(
    formatTutorialText('{nimbus} / {tether} / {nimbusMouse} / {tetherMouse}', {
      earth: 'Q',
      boulder: 'Space',
      earthMouse: 'Right-click',
      boulderMouse: '',
      isTouch: false,
    }),
    'Nimbus / Tether /  / ',
  );

  const wipeout = buildLevel('mt-wipeout').tutorialSteps?.find((s) => s.id === 'mtw-nimbus');
  const sizzle = buildLevel('mt-sizzle').tutorialSteps?.find((s) => s.id === 'mts-tether');
  assert.ok(wipeout && sizzle);
  assert.ok(wipeout.desktop.includes('{nimbus}'));
  assert.ok(sizzle.desktop.includes('{tether}'));
  assert.equal(wipeout.touch.includes('{'), false);
  assert.equal(sizzle.touch.includes('{'), false);
  const wipeoutText = formatTutorialText(wipeout.desktop, COPY);
  const sizzleText = formatTutorialText(sizzle.desktop, COPY);
  assert.ok(wipeoutText.includes('E') && wipeoutText.includes('Middle-click') && !wipeoutText.includes('{'));
  assert.ok(sizzleText.includes('R') && sizzleText.includes('or Right-click') && !sizzleText.includes('{'));
});

test('loadout-aware death tips never recommend unequipped spot powers and keep Gust fallback', () => {
  const sim = new Sim({ levelId: 'tutorial', loadout: ['gust', 'nimbus', 'tether'], seed: SEED });
  const tipFor = (kind: Extract<SimEvent, { type: 'death' }>['kind'], copy = COPY) => {
    const tut = new TutorialState();
    tut.reset(sim);
    tut.onEvents(
      [
        { type: 'death', cause: 'x', kind, x: sim.gary.x, y: sim.gary.y },
        { type: 'respawn', x: sim.gary.x, y: sim.gary.y },
      ],
      sim.now,
    );
    const card = tut.update(sim, copy);
    assert.ok(card && card.kind === 'tip', `expected a death tip for ${kind}`);
    return card;
  };

  for (const kind of ['flattened', 'zapped', 'stung', 'chomped', 'toasted', 'snowballed'] as const) {
    const card = tipFor(kind);
    assert.doesNotMatch(card.body, /\{/, `${kind} should resolve placeholders`);
    assert.doesNotMatch(card.body, /Earth|Boulder/i, `${kind} must not recommend unequipped Earth/Boulder`);
    assert.match(card.body, /Gust|gust/, `${kind} should keep Gust available`);
    const touch = tipFor(kind, { ...COPY, isTouch: true });
    assert.doesNotMatch(touch.body, /Earth|Boulder/i, `${kind} touch tip must not recommend unequipped powers`);
  }

  const flat = tipFor('flattened');
  assert.match(flat.body, /E/);
  assert.match(flat.body, /R/);
  assert.match(flat.body, /Sky-Punt/);
  assert.match(flat.body, /yoink/i);
  assert.match(tipFor('zapped').body, /absorb the bolt/i);
  assert.match(tipFor('toasted').body, /swing Gary over lava/);
  assert.match(tipFor('toasted').body, /bounce Gary over lava/);
  assert.match(tipFor('chomped').body, /swing Gary over/);
  assert.match(tipFor('chomped').body, /bounce Gary over/);
  assert.match(tipFor('snowballed').body, /Sky-Punt/);

  // No Earth/Nimbus zapped fallback recommends gusting the cloud apart.
  const noWardSim = new Sim({ levelId: 'tutorial', loadout: ['gust', 'boulder', 'tether'], seed: SEED });
  const tut = new TutorialState();
  tut.reset(noWardSim);
  tut.onEvents(
    [
      { type: 'death', cause: 'x', kind: 'zapped', x: noWardSim.gary.x, y: noWardSim.gary.y },
      { type: 'respawn', x: noWardSim.gary.x, y: noWardSim.gary.y },
    ],
    noWardSim.now,
  );
  const zapped = tut.update(noWardSim, COPY);
  assert.ok(zapped && zapped.kind === 'tip');
  assert.doesNotMatch(zapped.body, /Earth|Nimbus|Boulder/i);
  assert.match(zapped.body, /storm cloud/i);

  // Earth-equipped zapped keeps the pillar + gust tip using the mapped earth key.
  const earthSim = new Sim({ levelId: 'tutorial', loadout: ['gust', 'earth', 'nimbus'], seed: SEED });
  const earthTut = new TutorialState();
  earthTut.reset(earthSim);
  earthTut.onEvents(
    [
      { type: 'death', cause: 'x', kind: 'zapped', x: earthSim.gary.x, y: earthSim.gary.y },
      { type: 'respawn', x: earthSim.gary.x, y: earthSim.gary.y },
    ],
    earthSim.now,
  );
  const earthZapped = earthTut.update(earthSim, COPY);
  assert.ok(earthZapped && earthZapped.kind === 'tip');
  assert.ok(earthZapped.body.includes('**Earth**'), earthZapped.body);
  assert.ok(earthZapped.body.includes('**Q**'), earthZapped.body);
});

test('HUD maps tutorial keys from equipped spot slots and refreshes copy on setLoadout/applySettings', () => {
  withFakeDom(() => {
    const parent = new FakeElement('div');
    const hud = new Hud(parent as unknown as HTMLElement);
    hud.applySettings({
      hudControls: true,
      reducedMotion: false,
      earthLabel: 'Q',
      boulderLabel: 'Space',
      swapMousePowers: false,
    });
    const sim = new Sim({ levelId: 'tutorial', loadout: ['gust', 'nimbus', 'earth'], seed: SEED, startX: 3200 });
    hud.reset(sim);
    const renderer = {
      garyHeadScreen: () => ({ x: 0, y: 0 }),
      worldToScreen: () => ({ x: 0, y: 0 }),
    } as unknown as import('../src/render/renderer').Renderer;
    hud.update(sim, renderer);
    const body = byClass(parent, 'tutorial-body');
    assert.ok(body);
    assert.ok(body.textContent.includes('Space'), `Earth in spot slot 2 should display Space, got "${body.textContent}"`);
    assert.equal(body.textContent.includes('{earth}'), false);
    assert.equal(body.textContent.includes('()'), false, `Slot-2 Earth must not leave empty parens: "${body.textContent}"`);

    // applySettings swaps mouse labels; a subsequent setLoadout re-applies the copy cleanly without " or " inside parens.
    hud.applySettings({
      hudControls: true,
      reducedMotion: false,
      earthLabel: 'Q',
      boulderLabel: 'Space',
      swapMousePowers: true,
    });
    hud.setLoadout(['gust', 'nimbus', 'earth']);
    hud.update(sim, renderer);
    assert.ok(body.textContent.includes('Space (Right-click)'), `got "${body.textContent}"`);

    // Mt. Wipeout default loadout (Nimbus in slot 0) must format "Q or Right-click", never "QRight-click".
    hud.applySettings({
      hudControls: true,
      reducedMotion: false,
      earthLabel: 'Q',
      boulderLabel: 'Space',
      swapMousePowers: false,
    });
    const wipeoutSim = new Sim({ levelId: 'mt-wipeout', seed: SEED, startX: 800 });
    hud.reset(wipeoutSim);
    hud.update(wipeoutSim, renderer);
    assert.ok(body.textContent.includes('Q or Right-click'), `got "${body.textContent}"`);
    assert.equal(body.textContent.includes('QRight-click'), false);

    // Mt. Sizzle default loadout (Tether in slot 0) must also format "Q or Right-click".
    const sizzleSim = new Sim({ levelId: 'mt-sizzle', seed: SEED, startX: 1600 });
    hud.reset(sizzleSim);
    hud.update(sizzleSim, renderer);
    assert.ok(body.textContent.includes('Q or Right-click'), `got "${body.textContent}"`);
    assert.equal(body.textContent.includes('QRight-click'), false);
  });
});

test('Sim.synergies counts synergies and Alley-Oops once before win, and ignores post-win events', () => {
  const sim = new Sim({ level: makeTestLevel(), seed: SEED });
  assert.equal(sim.synergies, 0);
  sim.emit({ type: 'synergy', kind: 'bullseye', x: 0, y: 0, refund: 5 });
  assert.equal(sim.synergies, 1);
  sim.emit({ type: 'alleyOop', x: 0, y: 0 });
  assert.equal(sim.synergies, 2);
  sim.emit({ type: 'gust', x: 0, y: 0, dx: 1, dy: 0, strength: 1 });
  assert.equal(sim.synergies, 2);
  sim.won = true;
  sim.emit({ type: 'synergy', kind: 'bullseye', x: 0, y: 0, refund: 5 });
  sim.emit({ type: 'alleyOop', x: 0, y: 0 });
  assert.equal(sim.synergies, 2);
});

test('RunSummary shows Casual combo/feather breadcrumbs without duplicating Sprint Feather Landings', () => {
  withFakeDom(() => {
    const casual = new Sim({ level: makeTestLevel(), seed: SEED });
    casual.synergies = 4;
    casual.featherLandings = 2;
    casual.clutchSaves = 1;
    casual.bestDevotionStreak = 3;
    const root = new FakeElement('div');
    new RunSummary(root as unknown as HTMLElement).show(casual, true);
    assert.match(root.innerHTML, /Combos &amp; synergies|Combos & synergies/);
    assert.match(root.innerHTML, /<dt>Combos &(?:amp;)? synergies<\/dt><dd>4<\/dd>/);
    assert.match(root.innerHTML, /<dt>Feather landings<\/dt><dd>2<\/dd>/);
    assert.match(root.innerHTML, /<dt>Clutch saves<\/dt><dd>1<\/dd>/);
    assert.match(root.innerHTML, /<dt>Best devotion streak<\/dt><dd>3<\/dd>/);

    const sprint = new Sim({ level: makeTestLevel(), mode: 'sprint', seed: SEED });
    sprint.synergies = 5;
    sprint.featherLandings = 3;
    const sprintRoot = new FakeElement('div');
    new RunSummary(sprintRoot as unknown as HTMLElement).show(sprint, false);
    const recap = sprintRoot.innerHTML.match(/<dl class="run-values skill-recap">[\s\S]*?<\/dl>/)?.[0] ?? '';
    assert.ok(recap.includes('Combos & synergies'), 'Sprint skill recap should include combos');
    assert.equal(recap.includes('Feather landings'), false, 'Sprint must not duplicate Feather Landings in skill recap');
    assert.ok(sprintRoot.innerHTML.includes('Feather Landings'), 'Sprint primary stats still show Feather Landings');
  });
});

test('Earth springboard config stays distinct from Nimbus and preserves explicit tuning bounds', () => {
  assert.equal(POWERS.earth.liftUpVel, 8.2);
  assert.equal(POWERS.earth.liftForwardBoost, 2.6);
  assert.equal(POWERS.earth.liftGraceMs, 280);
  assert.ok(POWERS.earth.liftUpVel < POWERS.nimbus.upVel, 'Nimbus remains the bigger mid-air trampoline');
  assert.ok(POWERS.earth.liftForwardBoost > 0 && SKILL.surfMaxSpeed > 0);
});
