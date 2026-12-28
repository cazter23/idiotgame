import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import { applyClimbWin, emptyCareerState, type PromotionEvent } from '../src/sim/citations';
import { POWERS } from '../src/sim/config';
import { LEVELS } from '../src/sim/level';
import { ALL_POWERS } from '../src/sim/powers';
import { HR_RANKS } from '../src/sim/progression';
import { CareerStore } from '../src/ui/career-store';
import { createPowerDemonstration } from '../src/ui/power-demonstration';
import { RunSummary } from '../src/ui/run-summary';
import { FakeElement, withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const {
  PromotionCeremony,
  buildCeremonyPayload,
  buildPreviewPromotions,
} = await import('../src/ui/promotion-ceremony');
type CeremonyPreviewPreset = import('../src/ui/promotion-ceremony').CeremonyPreviewPreset;

const ALL_LEVEL_IDS = LEVELS.map((level) => level.id);

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  return found;
}

function eventForLevel(levelId: string): PromotionEvent {
  const def = HR_RANKS.find((r) => r.unlocksLevelId === levelId);
  assert.ok(def, `Expected rank unlocking ${levelId}`);
  return {
    rank: def,
    bonusStars: def.promoBonusStars,
    unlockedLevelId: def.unlocksLevelId,
    unlockedPower: def.unlocksPower,
    unlockedSprintLevelId: def.unlocksSprintLevelId,
  };
}

test('buildCeremonyPayload derives variant strictly from earned unlocks and skips non-unlock promotions', () => {
  assert.equal(buildCeremonyPayload([]), null);

  const rankOnly: PromotionEvent = {
    rank: HR_RANKS[7],
    bonusStars: HR_RANKS[7].promoBonusStars,
    unlockedLevelId: null,
    unlockedPower: null,
    unlockedSprintLevelId: null,
  };
  assert.equal(buildCeremonyPayload([rankOnly]), null);

  const sprintOnly: PromotionEvent = {
    rank: HR_RANKS[6],
    bonusStars: HR_RANKS[6].promoBonusStars,
    unlockedLevelId: null,
    unlockedPower: null,
    unlockedSprintLevelId: 'mt-audacity',
  };
  assert.equal(buildCeremonyPayload([sprintOnly]), null);

  const blunder = buildCeremonyPayload([eventForLevel('mt-blunder')]);
  assert.equal(blunder?.variant, 'mountain-only');
  assert.equal(blunder?.heroLevel?.id, 'mt-blunder');
  assert.equal(blunder?.heroPower, null);

  const wipeout = buildCeremonyPayload([eventForLevel('mt-wipeout')]);
  assert.equal(wipeout?.variant, 'standard');
  assert.equal(wipeout?.heroLevel?.id, 'mt-wipeout');
  assert.equal(wipeout?.heroPower, 'nimbus');

  const equipOnly: PromotionEvent = {
    rank: HR_RANKS[2],
    bonusStars: 35,
    unlockedLevelId: null,
    unlockedPower: 'chrono',
    unlockedSprintLevelId: null,
  };
  assert.equal(buildCeremonyPayload([equipOnly])?.variant, 'equipment-only');
  assert.equal(buildCeremonyPayload([equipOnly])?.heroPower, 'chrono');

  const audacity = buildCeremonyPayload([eventForLevel('mt-audacity')]);
  assert.equal(audacity?.variant, 'audacity');
  assert.equal(audacity?.heroLevel?.id, 'mt-audacity');

  // Multi-promotion retains every unlocked mountain, power, and sprint unlock.
  const multi = buildCeremonyPayload([eventForLevel('mt-blunder'), eventForLevel('mt-wipeout')]);
  assert.ok(multi);
  assert.deepEqual(multi.unlockedLevels.map((l) => l.id), ['mt-blunder', 'mt-wipeout']);
  assert.deepEqual(multi.unlockedPowers, ['nimbus']);
  assert.deepEqual(multi.unlockedSprintLevels.map((l) => l.id), ['tutorial', 'mt-blunder']);
  assert.equal(multi.fromRank.rank, 0);
  assert.equal(multi.toRank.rank, 2);
});

test('genuine first clear triggers ceremony payload while repeat victory produces none', () => {
  const first = applyClimbWin(emptyCareerState(), {
    levelId: 'tutorial',
    deaths: 1,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: {},
    bestDevotionStreak: 0,
    sprintRecords: {},
    allLevelIds: ALL_LEVEL_IDS,
    mode: 'casual',
  });
  assert.equal(buildCeremonyPayload(first.promotions)?.variant, 'mountain-only');

  const repeat = applyClimbWin(first.state, {
    levelId: 'tutorial',
    deaths: 0,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: {},
    bestDevotionStreak: 0,
    sprintRecords: {},
    allLevelIds: ALL_LEVEL_IDS,
    mode: 'casual',
  });
  assert.equal(repeat.promotions.length, 0);
  assert.equal(buildCeremonyPayload(repeat.promotions), null);
});

test('preview presets read HR_RANKS and never mutate saved career progression', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const before = JSON.stringify(career.value);
    const presets: CeremonyPreviewPreset[] = ['blunder', 'wipeout', 'sizzle', 'mirage', 'audacity', 'multi'];
    for (const preset of presets) {
      const promos = buildPreviewPromotions(preset);
      const payload = buildCeremonyPayload(promos, { preview: true });
      assert.ok(payload, `Expected payload for preview preset ${preset}`);
      assert.equal(payload.preview, true);
    }
    assert.equal(JSON.stringify(career.value), before);
  });
});

test('PromotionCeremony supports skip, single completion, duplicate guard, and idempotent destroy', () => {
  withFakeDom(() => {
    const container = document.createElement('div') as unknown as FakeElement;
    const duckCalls: boolean[] = [];
    let cancelCalls = 0;
    let completed = 0;

    const ceremony = new PromotionCeremony(container as unknown as HTMLElement, {
      isReducedMotion: () => false,
      onDuckMusic: (active) => duckCalls.push(active),
      onCancelAudio: () => { cancelCalls++; },
    });

    const opened = ceremony.play([eventForLevel('mt-wipeout')], () => { completed++; });
    assert.equal(opened, true);
    assert.equal(ceremony.isOpen, true);
    // Reject duplicate concurrent ceremony
    assert.equal(ceremony.play([eventForLevel('mt-sizzle')], () => { completed++; }), false);
    assert.equal(duckCalls[0], true);

    // Skipping lands on readable rewardReady state and keeps reward details intact
    ceremony.skip();
    assert.equal(ceremony.currentStage, 'rewardReady');
    assert.ok(cancelCalls >= 1);
    const root = byClass(container, 'promo-ceremony');
    assert.ok(root);
    assert.match(root.innerHTML, /MT\. WIPEOUT/);
    assert.match(root.innerHTML, /NIMBUS CLOUD/);
    assert.match(root.innerHTML, new RegExp(`Faith cost: <b>${POWERS.nimbus.cost}</b>`));
    assert.equal(completed, 0);

    // Repeated accept fires callback exactly once
    ceremony.accept();
    ceremony.accept();
    assert.equal(completed, 1);
    assert.equal(ceremony.isOpen, false);
    assert.equal(byClass(container, 'promo-ceremony'), null);
    assert.equal(duckCalls[duckCalls.length - 1], false);

    // Destroy mid-ceremony removes overlay and does not fire completion
    assert.equal(ceremony.play([eventForLevel('mt-sizzle')], () => { completed++; }), true);
    ceremony.destroy();
    ceremony.destroy();
    assert.equal(ceremony.isOpen, false);
    assert.equal(byClass(container, 'promo-ceremony'), null);
    assert.equal(completed, 1);
  });
});

test('mountain-only ceremony omits empty equipment section and Mt. Audacity lights all 6 powers', () => {
  withFakeDom(() => {
    const container = document.createElement('div') as unknown as FakeElement;
    const ceremony = new PromotionCeremony(container as unknown as HTMLElement, {
      isReducedMotion: () => true,
    });

    // Mountain-only (Mt. Blunder)
    assert.equal(ceremony.play([eventForLevel('mt-blunder')], () => {}), true);
    assert.equal(ceremony.currentStage, 'rewardReady');
    const blunderRoot = byClass(container, 'promo-ceremony')!;
    assert.ok(blunderRoot.classList.contains('is-reduced'));
    assert.equal(blunderRoot.innerHTML.includes('promo-act-equipment'), false);
    assert.match(blunderRoot.innerHTML, /VIEW ASSIGNMENT/);
    ceremony.accept();

    // Mt. Audacity finale
    assert.equal(ceremony.play([eventForLevel('mt-audacity')], () => {}), true);
    assert.equal(ceremony.currentStage, 'rewardReady');
    const audacityRoot = byClass(container, 'promo-ceremony')!;
    assert.match(audacityRoot.innerHTML, /ALL DIVINE EQUIPMENT AUTHORISED/);
    for (const p of ALL_POWERS) {
      assert.ok(audacityRoot.innerHTML.includes(`data-power="${p}"`), `Expected ${p} ring item`);
    }
    ceremony.destroy();
  });
});

test('all three power demonstrations mount isolated SVG dioramas and dispose cleanly', () => {
  withFakeDom(() => {
    for (const power of ['nimbus', 'tether', 'chrono'] as const) {
      const demo = createPowerDemonstration(power, { reducedMotion: true });
      assert.equal(demo.element.dataset.demoPower, power);
      assert.ok(demo.element.innerHTML.includes('<svg'));
      demo.setActive(true);
      demo.setReducedMotion(false);
      demo.dispose();
    }
  });
});

test('enhanced RunSummary displays Next Assignment card wired directly to onTakeAssignment', () => {
  withFakeDom(() => {
    const root = document.createElement('div') as unknown as FakeElement;
    const pane = document.createElement('div') as unknown as FakeElement;
    pane.dataset.pane = 'summit';
    root.appendChild(pane);

    let taken: string | null = null;
    const summary = new RunSummary(root as unknown as HTMLElement, {
      onEquipSkin: () => false,
      onOpenWardrobe: () => {},
      onTakeAssignment: (levelId) => { taken = levelId; },
    });

    summary.setLatestUnlocks([], null, [eventForLevel('mt-wipeout')]);
    const card = byClass(root, 'summary-assignment-card');
    assert.ok(card);
    assert.match(card.textContent, /MT\. WIPEOUT/);
    assert.match(card.textContent, /CASE #003/);
    const powerRow = byClass(card, 'summary-assignment-power')!;
    assert.match(powerRow.innerHTML, /Nimbus Cloud/);
    const cta = byClass(card, 'summary-assignment-cta')!;
    cta.click();
    assert.equal(taken, 'mt-wipeout');
  });
});
