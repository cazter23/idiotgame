import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import { applyClimbWin, emptyCareerState, parseCareerState } from '../src/sim/citations';
import { LEVELS } from '../src/sim/level';
import { CAREER_STORAGE_KEY, CareerStore } from '../src/ui/career-store';
import { LevelsView } from '../src/ui/levels-view';
import { SettingsStore } from '../src/ui/settings';
import { castPowersFromEvents } from '../src/ui/unlock-indicators';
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

const ALL_LEVEL_IDS = LEVELS.map((level) => level.id);

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byData(root: FakeElement, key: string, value: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.dataset[key] === value) found = node;
  });
  return found;
}

test('existing saves without unseenLevels/unseenPowers do not get retroactive NEW badges', () => {
  const legacy = JSON.stringify({
    ...emptyCareerState(),
    campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout'],
    claimedRanks: [1, 2, 3],
    unseenLevels: undefined,
    unseenPowers: undefined,
  });
  const parsed = parseCareerState(legacy);
  assert.deepEqual(parsed.unseenLevels, []);
  assert.deepEqual(parsed.unseenPowers, []);
});

test('NEW badges persist across reloads, clear on start/cast, and never reappear on repeat clears', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    // Clear tutorial -> unlocks mt-blunder (mountain-only)
    store.recordWin({
      levelId: 'tutorial',
      deaths: 0,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: ALL_LEVEL_IDS,
      mode: 'casual',
    });
    assert.equal(store.isLevelNew('mt-blunder'), true);
    assert.equal(store.isPowerNew('nimbus'), false);

    // Clear mt-blunder -> unlocks mt-wipeout + nimbus
    store.recordWin({
      levelId: 'mt-blunder',
      deaths: 1,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: ALL_LEVEL_IDS,
      mode: 'casual',
    });
    assert.equal(store.isLevelNew('mt-wipeout'), true);
    assert.equal(store.isPowerNew('nimbus'), true);

    // Reload from localStorage: badges must persist!
    const reloaded = new CareerStore();
    assert.equal(reloaded.isLevelNew('mt-blunder'), true);
    assert.equal(reloaded.isLevelNew('mt-wipeout'), true);
    assert.equal(reloaded.isPowerNew('nimbus'), true);

    // Starting mt-blunder clears its badge permanently
    reloaded.markLevelSeen('mt-blunder');
    assert.equal(reloaded.isLevelNew('mt-blunder'), false);
    assert.equal(reloaded.isLevelNew('mt-wipeout'), true);

    // Repeat win of tutorial must NOT re-mark mt-blunder NEW
    reloaded.recordWin({
      levelId: 'tutorial',
      deaths: 0,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: ALL_LEVEL_IDS,
      mode: 'casual',
    });
    assert.equal(reloaded.isLevelNew('mt-blunder'), false);

    // Confirmed cast clears nimbus NEW badge permanently
    assert.deepEqual(
      castPowersFromEvents([
        { type: 'boulderLanded', x: 100, y: 100, god: false },
        { type: 'nimbusSpawn', x: 200, y: 200 },
      ]),
      ['nimbus'],
    );
    reloaded.markPowerUsed('nimbus');
    assert.equal(reloaded.isPowerNew('nimbus'), false);

    const afterReload = new CareerStore();
    assert.equal(afterReload.isLevelNew('mt-blunder'), false);
    assert.equal(afterReload.isPowerNew('nimbus'), false);
    assert.equal(afterReload.isLevelNew('mt-wipeout'), true);

    // unlockAll() must not flood NEW badges
    const raw = JSON.parse(localStorage.getItem(CAREER_STORAGE_KEY)!);
    assert.ok(Array.isArray(raw.unseenLevels));
    const cleared = applyClimbWin(emptyCareerState(), {
      levelId: 'tutorial',
      deaths: 0,
      loadout: ['gust', 'earth', 'boulder'],
      modifiers: {},
      bestDevotionStreak: 0,
      sprintRecords: {},
      allLevelIds: ALL_LEVEL_IDS,
      mode: 'casual',
    });
    assert.deepEqual(cleared.state.unseenLevels, ['mt-blunder']);
  });
});

test('LevelsView surfaces NEW badge on newly unlocked cards and power chips', () => {
  withFakeDom(() => {
    const parent = document.createElement('div') as unknown as FakeElement;
    const settings = new SettingsStore(false);
    const view = new LevelsView(parent as unknown as HTMLElement, {
      isTouch: false,
      tuning: false,
      getSettings: () => settings.value,
      getModifiers: () => ({}),
      setModifiers: () => {},
      getBest: () => null,
      getSprintBest: () => null,
      isLevelUnlocked: (id) => id === 'tutorial' || id === 'mt-blunder' || id === 'mt-wipeout',
      isPowerUnlocked: (p) => p === 'gust' || p === 'earth' || p === 'boulder' || p === 'nimbus',
      isLevelNew: (id) => id === 'mt-wipeout',
      isPowerNew: (p) => p === 'nimbus',
      onCue: () => {},
      onOpenChallenges: () => {},
      onBack: () => {},
      onStart: () => {},
      onStateChange: () => {},
    });

    view.sync({});
    const wipeoutCard = byData(view.root as unknown as FakeElement, 'levelId', 'mt-wipeout')!;
    const blunderCard = byData(view.root as unknown as FakeElement, 'levelId', 'mt-blunder')!;
    const nimbusChip = byData(view.root as unknown as FakeElement, 'loadoutPower', 'nimbus')!;
    const earthChip = byData(view.root as unknown as FakeElement, 'loadoutPower', 'earth')!;

    assert.equal(wipeoutCard.classList.contains('is-new-unlock'), true);
    assert.equal(blunderCard.classList.contains('is-new-unlock'), false);
    assert.equal(nimbusChip.classList.contains('is-new-unlock'), true);
    assert.equal(earthChip.classList.contains('is-new-unlock'), false);
  });
});
