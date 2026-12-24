import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CITATIONS,
  GARY_SKINS,
  applyClimbWin,
  applyMidRunEvent,
  citationProgress,
  emptyCareerState,
  parseCareerState,
  pickShuffleSkin,
  reconcileCareerFromRecords,
  unlockedSkinIds,
  type CareerState,
  type CitationId,
  type ClimbWinSnapshot,
} from '../src/sim/citations';
import type { DeathKind } from '../src/sim/gary';
import type { PowerKind } from '../src/sim/powers';
import type { SimEvent, SynergyKind } from '../src/sim/sim';
import { CareerStore, CAREER_STORAGE_KEY } from '../src/ui/career-store';
import { withFakeDom } from './fake-dom';

const LEVEL_IDS = ['tutorial', 'mt-blunder', 'mt-wipeout'] as const;
const DEATHS: readonly DeathKind[] = ['drowned', 'mauled', 'spiked', 'flattened', 'snowballed', 'smitten', 'splat', 'flung', 'zapped', 'stung'];
const SYNERGIES: readonly SynergyKind[] = ['bullseye', 'lightningRod', 'beeSabotage', 'ricochet', 'pondSplash', 'skyPunt', 'superBoing', 'staticCushion', 'corkPop'];

function win(patch: Partial<ClimbWinSnapshot> = {}): ClimbWinSnapshot {
  return {
    levelId: 'tutorial',
    deaths: 1,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: {},
    bestDevotionStreak: 0,
    sprintRecords: {},
    allLevelIds: LEVEL_IDS,
    ...patch,
  };
}

function unlocksFor(snapshot: ClimbWinSnapshot, state = emptyCareerState()) {
  return applyClimbWin(state, snapshot).newlyUnlocked;
}

function death(kind: DeathKind): SimEvent {
  return { type: 'death', cause: 'Test incident.', kind, x: 0, y: 0 };
}

function synergy(kind: SynergyKind): SimEvent {
  return { type: 'synergy', kind, x: 0, y: 0, refund: 1 };
}

function has(ids: readonly CitationId[], id: CitationId) {
  return ids.includes(id);
}

test('registry maps all ten Citations one-to-one to the ten unlockable skins', () => {
  assert.equal(GARY_SKINS.length, 11);
  assert.equal(CITATIONS.length, 10);
  assert.equal(new Set(Object.values(CITATIONS).map((citation) => citation.pillar)).size, 8);
  assert.equal(GARY_SKINS[0].id, 'classic');
  assert.equal(GARY_SKINS[0].citationId, null);
  assert.deepEqual(CITATIONS.map((citation) => citation.skinId), GARY_SKINS.slice(1).map((skin) => skin.id));
});

test('each mountain summit unlocks only its progression Citation', () => {
  for (const [levelId, id] of [
    ['tutorial', 'foothills-graduate'],
    ['mt-blunder', 'blunder-survivor'],
    ['mt-wipeout', 'wipeout-legend'],
  ] as const) {
    const result = applyClimbWin(emptyCareerState(), win({ levelId }));
    assert.ok(has(result.newlyUnlocked, id));
    assert.ok(result.state.mountainsCleared.includes(levelId));
    assert.ok(result.state.unseenSkins.length > 0);
    const again = applyClimbWin(result.state, win({ levelId }));
    assert.equal(has(again.newlyUnlocked, id), false, 'repeat summits do not duplicate unlocks');
  }
});

test('HR Incident Report needs seven distinct DeathKinds and ignores duplicates', () => {
  let state = emptyCareerState();
  const unlocked: CitationId[] = [];
  for (const kind of DEATHS.slice(0, 6)) {
    for (let repeat = 0; repeat < 2; repeat++) {
      const result = applyMidRunEvent(state, death(kind));
      state = result.state;
      unlocked.push(...result.newlyUnlocked);
    }
  }
  assert.equal(state.deathKindsSeen.length, 6);
  assert.equal(has(unlocked, 'hr-incident-report'), false);
  const seventh = applyMidRunEvent(state, death(DEATHS[6]));
  assert.ok(has(seventh.newlyUnlocked, 'hr-incident-report'));
  assert.equal(seventh.state.deathKindsSeen.length, 7);
});

test('Field Scientist needs three distinct SynergyKinds and ignores duplicates', () => {
  let state = emptyCareerState();
  for (const kind of SYNERGIES.slice(0, 2)) {
    for (let repeat = 0; repeat < 3; repeat++) state = applyMidRunEvent(state, synergy(kind)).state;
  }
  assert.equal(state.synergiesSeen.length, 2);
  assert.equal(state.unlockedCitations.includes('field-scientist'), false);
  const result = applyMidRunEvent(state, synergy(SYNERGIES[2]));
  assert.ok(has(result.newlyUnlocked, 'field-scientist'));
});

test('OSHA Compliant requires a deathless summit', () => {
  assert.equal(has(unlocksFor(win({ deaths: 2 })), 'osha-compliant'), false);
  assert.ok(has(unlocksFor(win({ deaths: 0 })), 'osha-compliant'));
});

test('In The Zone only unlocks at Devotion Tier 3 or its summit streak fallback', () => {
  let state = emptyCareerState();
  for (const tier of [1, 2] as const) {
    const result = applyMidRunEvent(state, { type: 'devotion', streak: tier, tier, x: 0, y: 0 });
    state = result.state;
    assert.equal(has(result.newlyUnlocked, 'in-the-zone'), false);
  }
  const event = applyMidRunEvent(state, { type: 'devotion', streak: 3, tier: 3, x: 0, y: 0 });
  assert.ok(has(event.newlyUnlocked, 'in-the-zone'));
  assert.equal(has(unlocksFor(win({ bestDevotionStreak: 2 })), 'in-the-zone'), false);
  assert.ok(has(unlocksFor(win({ bestDevotionStreak: 3 })), 'in-the-zone'));
});

test('Air Mail accepts either spot order but rejects Earth in the loadout', () => {
  for (const loadout of [
    ['gust', 'nimbus', 'boulder'],
    ['gust', 'boulder', 'nimbus'],
  ] as const) {
    assert.ok(has(unlocksFor(win({ loadout })), 'air-mail'));
  }
  const withEarth: readonly PowerKind[] = ['gust', 'nimbus', 'earth'];
  assert.equal(has(unlocksFor(win({ loadout: withEarth })), 'air-mail'), false);
  const missingBoulder: readonly PowerKind[] = ['gust', 'nimbus'];
  assert.equal(has(unlocksFor(win({ loadout: missingBoulder })), 'air-mail'), false);
});

test('Waiver Signed unlocks for each Challenge Waiver and Official Sprint', () => {
  for (const key of ['ironGary', 'extraDumb', 'clumsyGod'] as const) {
    assert.ok(has(unlocksFor(win({ modifiers: { [key]: true } })), 'waiver-signed'), key);
  }
  assert.equal(has(unlocksFor(win()), 'waiver-signed'), false);
});

test('Sunset Legend requires all Gold medals or any single Deity medal', () => {
  const silver = { tutorial: { medal: 'silver' as const }, 'mt-blunder': { medal: 'silver' as const }, 'mt-wipeout': { medal: 'silver' as const } };
  assert.equal(has(unlocksFor(win({ sprintRecords: silver })), 'sunset-legend'), false);
  const twoGold = { tutorial: { medal: 'gold' as const }, 'mt-blunder': { medal: 'gold' as const }, 'mt-wipeout': { medal: 'silver' as const } };
  assert.equal(has(unlocksFor(win({ sprintRecords: twoGold })), 'sunset-legend'), false);
  const allGold = { tutorial: { medal: 'gold' as const }, 'mt-blunder': { medal: 'deity' as const }, 'mt-wipeout': { medal: 'gold' as const } };
  assert.ok(has(unlocksFor(win({ sprintRecords: allGold })), 'sunset-legend'));
  const oneDeity = { 'mt-blunder': { medal: 'deity' as const } };
  assert.ok(has(unlocksFor(win({ sprintRecords: oneDeity })), 'sunset-legend'));
  const deityProgress = citationProgress(emptyCareerState(), 'sunset-legend', oneDeity);
  assert.equal(deityProgress.done, true);
  assert.equal(deityProgress.current, deityProgress.target);
  assert.equal(deityProgress.label, 'Deity earned!');

  const unlockedState: CareerState = { ...emptyCareerState(), unlockedCitations: ['hr-incident-report'] };
  const unlockedProgress = citationProgress(unlockedState, 'hr-incident-report');
  assert.equal(unlockedProgress.current, 7);
  assert.equal(unlockedProgress.done, true);
});

test('retroactive migration grants Casual and Official Sprint career credit without spamming event state', () => {
  const result = reconcileCareerFromRecords(
    emptyCareerState(),
    { tutorial: { fewestDeaths: 0 }, 'mt-blunder': { fewestDeaths: 4 } },
    {
      'mt-wipeout': { medal: 'gold' },
      'mt-blunder': { medal: 'gold' },
      tutorial: { medal: 'deity' },
    },
    LEVEL_IDS,
  );
  for (const id of [
    'foothills-graduate',
    'blunder-survivor',
    'wipeout-legend',
    'osha-compliant',
    'waiver-signed',
    'sunset-legend',
  ] as const) assert.ok(has(result.newlyUnlocked, id), id);
  assert.deepEqual(result.state.deathKindsSeen, []);
  assert.deepEqual(result.state.synergiesSeen, []);
});

test('parseCareerState tolerates corruption, filters IDs, and reverts locked equipped skins', () => {
  assert.deepEqual(parseCareerState('{broken'), emptyCareerState());
  assert.deepEqual(parseCareerState('[]'), emptyCareerState());
  const valid: CareerState = { ...emptyCareerState(), unlockedCitations: ['foothills-graduate'] };
  const parsed = parseCareerState(JSON.stringify({
    ...valid,
    equippedSkin: 'tourist',
    unlockedCitations: ['foothills-graduate', 'not-real', 'foothills-graduate'],
    unseenSkins: ['tourist', 'deity', 'hat-of lies'],
    deathKindsSeen: ['splat', 'splat', 'unknown'],
    synergiesSeen: ['bullseye', 'unknown'],
    mountainsCleared: ['tutorial', 'not-a-mountain', 'tutorial'],
  }));
  assert.equal(parsed.equippedSkin, 'tourist');
  assert.deepEqual(parsed.unlockedCitations, ['foothills-graduate']);
  assert.deepEqual(parsed.unseenSkins, ['tourist']);
  assert.deepEqual(parsed.deathKindsSeen, ['splat']);
  assert.deepEqual(parsed.synergiesSeen, ['bullseye']);
  assert.deepEqual(parsed.mountainsCleared, ['tutorial']);
  const locked = parseCareerState(JSON.stringify({ equippedSkin: 'deity', unlockedCitations: [] }));
  assert.equal(locked.equippedSkin, 'classic');
  const invalid = parseCareerState(JSON.stringify({ equippedSkin: 'not-a-skin' }));
  assert.equal(invalid.equippedSkin, 'classic');
});

test('CareerStore equips unlocked skins, rejects locked skins, and persists separately', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    assert.equal(store.equipSkin('deity'), false);
    assert.equal(store.equippedSkin, 'classic');
    store.recordWin(win());
    assert.equal(store.equipSkin('tourist'), true);
    assert.equal(store.equippedSkin, 'tourist');
    assert.ok(localStorage.getItem(CAREER_STORAGE_KEY)?.includes('foothills-graduate'));
    assert.equal(new CareerStore().equippedSkin, 'tourist');
    assert.equal(store.equipSkin('classic'), true);
    store.reset();
    assert.equal(store.equippedSkin, 'classic');
    assert.equal(store.equipSkin('tourist'), false);
  });
});


test('parseCareerState keeps legacy v1 saves working and persists shuffleUnlocked', () => {
  const legacy = parseCareerState(JSON.stringify({
    version: 1,
    equippedSkin: 'tourist',
    unlockedCitations: ['foothills-graduate'],
    unseenSkins: [],
    deathKindsSeen: [],
    synergiesSeen: [],
    mountainsCleared: ['tutorial'],
  }));
  assert.equal(legacy.shuffleUnlocked, false);
  assert.equal(legacy.equippedSkin, 'tourist');

  const shuffled = parseCareerState(JSON.stringify({
    ...emptyCareerState(),
    shuffleUnlocked: true,
    unlockedCitations: ['foothills-graduate'],
  }));
  assert.equal(shuffled.shuffleUnlocked, true);

  const singleSkinShuffle = parseCareerState(JSON.stringify({
    ...emptyCareerState(),
    shuffleUnlocked: true,
  }));
  assert.equal(singleSkinShuffle.shuffleUnlocked, false);
});

test('pickShuffleSkin only rotates unlocked skins and avoids immediate repeats', () => {
  const state: CareerState = {
    ...emptyCareerState(),
    equippedSkin: 'tourist',
    shuffleUnlocked: true,
    unlockedCitations: ['foothills-graduate', 'blunder-survivor'],
  };
  assert.deepEqual(unlockedSkinIds(state), ['classic', 'tourist', 'beekeeper']);
  assert.equal(pickShuffleSkin({ ...state, shuffleUnlocked: false }, () => 0), 'tourist');

  const onlyClassic: CareerState = { ...emptyCareerState(), shuffleUnlocked: true };
  assert.equal(pickShuffleSkin(onlyClassic, () => 0.9), 'classic');

  const unlocked = unlockedSkinIds(state);
  for (let i = 0; i < 40; i++) {
    const value = ((i * 0.137) % 1 + 1) % 1;
    const pick = pickShuffleSkin(state, () => value, 'classic');
    assert.ok(unlocked.includes(pick), `picked ${pick}`);
    assert.notEqual(pick, 'classic', 'avoided skin must not be picked with 2+ alternatives');
    assert.notEqual(pick, 'deity');
  }
  assert.equal(pickShuffleSkin(state, () => 0, 'tourist'), 'classic');
  // An avoid value that is not currently unlocked simply picks from every unlocked skin.
  assert.equal(pickShuffleSkin(state, () => 0, 'deity'), 'classic');
});

test('CareerStore setShuffleUnlocked requires 2+ skins, persists, and resets cleanly', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    assert.equal(store.value.shuffleUnlocked, false);
    assert.equal(store.setShuffleUnlocked(true), false);
    assert.equal(store.value.shuffleUnlocked, false);

    store.recordWin(win({ levelId: 'tutorial' }));
    assert.equal(store.setShuffleUnlocked(true), true);
    assert.equal(store.value.shuffleUnlocked, true);
    assert.equal(new CareerStore().value.shuffleUnlocked, true);

    assert.equal(store.setShuffleUnlocked(false), false);
    assert.equal(store.value.shuffleUnlocked, false);

    store.setShuffleUnlocked(true);
    store.reset();
    assert.equal(store.value.shuffleUnlocked, false);
    assert.equal(new CareerStore().value.shuffleUnlocked, false);
  });
});
