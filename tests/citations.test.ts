import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CITATIONS,
  DIVINE_FX_THEMES,
  GARY_SKINS,
  SHRINE_MONUMENTS,
  applyClimbWin,
  applyMidRunEvent,
  buyPowerFx,
  buyShrine,
  buySkin,
  citationProgress,
  computeClimbStarPayout,
  emptyCareerState,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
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

function death(kind: DeathKind): SimEvent {
  return { type: 'death', cause: 'Test incident.', kind, x: 0, y: 0 };
}

function synergy(kind: SynergyKind): SimEvent {
  return { type: 'synergy', kind, x: 0, y: 0, refund: 1 };
}

function has(ids: readonly CitationId[], id: CitationId) {
  return ids.includes(id);
}

test('registries expose 12 skins, 5 Divine FX themes, 6 Shrine Monuments, and 21 Citations', () => {
  assert.equal(GARY_SKINS.length, 12);
  assert.equal(DIVINE_FX_THEMES.length, 5);
  assert.equal(SHRINE_MONUMENTS.length, 6);
  assert.equal(CITATIONS.length, 21);

  assert.equal(GARY_SKINS[0].id, 'classic');
  assert.equal(GARY_SKINS[0].price, 0);
  const currencySkins = GARY_SKINS.filter((s) => typeof s.price === 'number' && s.price > 0);
  const trophySkins = GARY_SKINS.filter((s) => s.price === null);
  assert.equal(currencySkins.length, 9);
  assert.deepEqual(trophySkins.map((s) => s.id), ['silver', 'deity']);

  assert.equal(DIVINE_FX_THEMES[0].id, 'classic');
  assert.equal(DIVINE_FX_THEMES[0].price, 0);
  assert.equal(SHRINE_MONUMENTS[0].id, 'classic');
  assert.equal(SHRINE_MONUMENTS[0].price, 0);
  assert.deepEqual(
    SHRINE_MONUMENTS.filter((s) => s.price === null).map((s) => s.id),
    ['goldengary'],
  );

  assert.deepEqual(
    new Set(CITATIONS.map((c) => c.pillar)),
    new Set(['expedition', 'combo', 'comedy', 'sprint']),
  );
  assert.ok(CITATIONS.every((c) => c.rewardStars > 0 && c.targetCount >= 1));
});

test('each mountain summit unlocks only its progression Citation and pays stars', () => {
  for (const [levelId, id] of [
    ['tutorial', 'foothills-graduate'],
    ['mt-blunder', 'blunder-survivor'],
    ['mt-wipeout', 'wipeout-legend'],
  ] as const) {
    const result = applyClimbWin(emptyCareerState(), win({ levelId }));
    assert.ok(has(result.newlyUnlocked, id));
    assert.ok(result.state.mountainsCleared.includes(levelId));
    assert.ok(result.state.firstClearsPaid.includes(levelId));
    assert.ok(result.state.goldStars > result.payout.total, 'citation reward stars added on top of climb stipend');
    const again = applyClimbWin(result.state, win({ levelId }));
    assert.equal(has(again.newlyUnlocked, id), false, 'repeat summits do not duplicate unlocks');
    assert.equal(
      again.payout.items.some((item) => item.label === 'First Clear'),
      false,
      'first clear bonus is only paid once per mountain',
    );
  }
});

test('Sprint prestige Citations distinguish bronze-sprinter, gold-standard, silver-ascension, and sunset-legend', () => {
  const allBronze = {
    tutorial: { medal: 'bronze' as const },
    'mt-blunder': { medal: 'silver' as const },
    'mt-wipeout': { medal: 'bronze' as const },
  };
  const rBronze = applyClimbWin(emptyCareerState(), win({ sprintRecords: allBronze }));
  assert.ok(has(rBronze.newlyUnlocked, 'bronze-sprinter'));
  assert.equal(has(rBronze.newlyUnlocked, 'gold-standard'), false);
  assert.equal(has(rBronze.newlyUnlocked, 'silver-ascension'), false);
  assert.equal(has(rBronze.newlyUnlocked, 'sunset-legend'), false);

  const oneDeity = { 'mt-blunder': { medal: 'deity' as const } };
  const rSilver = applyClimbWin(emptyCareerState(), win({ sprintRecords: oneDeity }));
  assert.ok(has(rSilver.newlyUnlocked, 'silver-ascension'));
  assert.equal(has(rSilver.newlyUnlocked, 'sunset-legend'), false);
  assert.equal(isSkinUnlocked(rSilver.state, 'silver'), true);
  assert.equal(isSkinUnlocked(rSilver.state, 'deity'), false);

  const allGold = {
    tutorial: { medal: 'gold' as const },
    'mt-blunder': { medal: 'deity' as const },
    'mt-wipeout': { medal: 'gold' as const },
  };
  const rGold = applyClimbWin(emptyCareerState(), win({ sprintRecords: allGold }));
  assert.ok(has(rGold.newlyUnlocked, 'gold-standard'));
  assert.ok(has(rGold.newlyUnlocked, 'silver-ascension'));
  assert.equal(has(rGold.newlyUnlocked, 'sunset-legend'), false);
  assert.equal(isShrineUnlocked(rGold.state, 'goldengary'), true);
  assert.equal(isSkinUnlocked(rGold.state, 'deity'), false);

  const allDeity = {
    tutorial: { medal: 'deity' as const },
    'mt-blunder': { medal: 'deity' as const },
    'mt-wipeout': { medal: 'deity' as const },
  };
  const rDeity = applyClimbWin(emptyCareerState(), win({ sprintRecords: allDeity }));
  assert.ok(has(rDeity.newlyUnlocked, 'sunset-legend'));
  assert.equal(isSkinUnlocked(rDeity.state, 'deity'), true);
  assert.equal(isSkinUnlocked(rDeity.state, 'silver'), true);
  assert.equal(isShrineUnlocked(rDeity.state, 'goldengary'), true);

  const partialProg = citationProgress(emptyCareerState(), 'sunset-legend', allGold);
  assert.equal(partialProg.current, 1);
  assert.equal(partialProg.target, 3);
  assert.equal(partialProg.done, false);
});

test('cumulative bounty counters hit exact bumped targets across mid-run events and wins', () => {
  // Death bounties: 7 unique, 10 unique, 50 total
  let state = emptyCareerState();
  for (let i = 0; i < 6; i++) state = applyMidRunEvent(state, death(DEATHS[i])).state;
  assert.equal(state.unlockedCitations.includes('hr-incident-report'), false);
  let res = applyMidRunEvent(state, death(DEATHS[6]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'hr-incident-report'));
  for (let i = 7; i < 9; i++) state = applyMidRunEvent(state, death(DEATHS[i])).state;
  assert.equal(state.unlockedCitations.includes('full-medical-chart'), false);
  res = applyMidRunEvent(state, death(DEATHS[9]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'full-medical-chart'));
  while (state.totalDeaths < 49) state = applyMidRunEvent(state, death('splat')).state;
  assert.equal(state.unlockedCitations.includes('frequent-flyer'), false);
  res = applyMidRunEvent(state, death('splat'));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'frequent-flyer'));

  // Synergy bounties: 4 unique (field-scientist), 9 unique (mad-scientist), 30 total (combo-artist)
  state = emptyCareerState();
  for (let i = 0; i < 3; i++) state = applyMidRunEvent(state, synergy(SYNERGIES[i])).state;
  assert.equal(state.unlockedCitations.includes('field-scientist'), false);
  res = applyMidRunEvent(state, synergy(SYNERGIES[3]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'field-scientist'));
  for (let i = 4; i < 8; i++) state = applyMidRunEvent(state, synergy(SYNERGIES[i])).state;
  assert.equal(state.unlockedCitations.includes('mad-scientist'), false);
  res = applyMidRunEvent(state, synergy(SYNERGIES[8]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'mad-scientist'));
  while (state.totalSynergies < 29) state = applyMidRunEvent(state, synergy('bullseye')).state;
  assert.equal(state.unlockedCitations.includes('combo-artist'), false);
  res = applyMidRunEvent(state, synergy('bullseye'));
  assert.ok(has(res.newlyUnlocked, 'combo-artist'));

  // Clutch saves (15), Feather landings (15), Alley-Oops (20), Shrines (60), Divine Flow (5)
  state = emptyCareerState();
  for (let i = 0; i < 14; i++) state = applyMidRunEvent(state, { type: 'clutchSave', x: 0, y: 0, refund: 8 }).state;
  assert.equal(state.unlockedCitations.includes('close-call'), false);
  assert.ok(has(applyMidRunEvent(state, { type: 'clutchSave', x: 0, y: 0, refund: 8 }).newlyUnlocked, 'close-call'));

  state = emptyCareerState();
  for (let i = 0; i < 14; i++) state = applyMidRunEvent(state, { type: 'featherLanding', x: 0, y: 0 }).state;
  assert.equal(state.unlockedCitations.includes('smooth-operator'), false);
  assert.ok(has(applyMidRunEvent(state, { type: 'featherLanding', x: 0, y: 0 }).newlyUnlocked, 'smooth-operator'));

  state = emptyCareerState();
  for (let i = 0; i < 19; i++) state = applyMidRunEvent(state, { type: 'alleyOop', x: 0, y: 0 }).state;
  assert.equal(state.unlockedCitations.includes('alley-oop-ace'), false);
  assert.ok(has(applyMidRunEvent(state, { type: 'alleyOop', x: 0, y: 0 }).newlyUnlocked, 'alley-oop-ace'));

  state = emptyCareerState();
  for (let i = 0; i < 59; i++) state = applyMidRunEvent(state, { type: 'shrine', x: 0, y: 0, to: 'Wind', power: 'gust' }).state;
  assert.equal(state.unlockedCitations.includes('shrine-architect'), false);
  assert.ok(has(applyMidRunEvent(state, { type: 'shrine', x: 0, y: 0, to: 'Wind', power: 'gust' }).newlyUnlocked, 'shrine-architect'));

  state = emptyCareerState();
  for (let i = 0; i < 4; i++) {
    state = applyMidRunEvent(state, { type: 'devotion', streak: 3, tier: 3, x: 0, y: 0 }).state;
    // Higher streaks inside the same Divine Flow do not double-count.
    state = applyMidRunEvent(state, { type: 'devotion', streak: 4, tier: 3, x: 0, y: 0 }).state;
  }
  assert.equal(state.totalDivineFlowRuns, 4);
  assert.equal(state.unlockedCitations.includes('in-the-zone'), false);
  assert.ok(has(applyMidRunEvent(state, { type: 'devotion', streak: 3, tier: 3, x: 0, y: 0 }).newlyUnlocked, 'in-the-zone'));

  // Waiver Signed (3 climbs) and Air Mail (2 different mountains without Earth)
  state = emptyCareerState();
  for (let i = 0; i < 2; i++) {
    state = applyClimbWin(state, win({ modifiers: { ironGary: true } })).state;
  }
  assert.equal(state.unlockedCitations.includes('waiver-signed'), false);
  const thirdWaiver = applyClimbWin(state, win({ modifiers: { extraDumb: true } }));
  assert.ok(has(thirdWaiver.newlyUnlocked, 'waiver-signed'));

  state = emptyCareerState();
  const airLoadout: readonly PowerKind[] = ['gust', 'nimbus', 'boulder'];
  state = applyClimbWin(state, win({ levelId: 'tutorial', loadout: airLoadout })).state;
  // Repeating the same mountain does not count as a second distinct mountain.
  state = applyClimbWin(state, win({ levelId: 'tutorial', loadout: airLoadout })).state;
  assert.equal(state.airMailLevels.length, 1);
  assert.equal(state.unlockedCitations.includes('air-mail'), false);
  const secondAir = applyClimbWin(state, win({ levelId: 'mt-blunder', loadout: airLoadout }));
  assert.ok(has(secondAir.newlyUnlocked, 'air-mail'));
});

test('computeClimbStarPayout caps shrines/flair and pays first-clear and sprint medal tiers only once', () => {
  const firstCasual = computeClimbStarPayout(
    emptyCareerState(),
    win({
      levelId: 'mt-blunder',
      deaths: 0,
      modifiers: { extraDumb: true, clumsyGod: true },
      shrinesBuilt: 20, // capped at 15
      synergiesCount: 8,
      clutchSavesCount: 4, // 12 * 4 = 48 → capped at 24
      bestDevotionStreak: 3,
    }),
  );
  // 50 (summit) + 30 (first clear) + 20 (deathless) + 30 (2 waivers) + 15 (shrines cap) + 24 (flair cap) + 10 (flow) = 179
  assert.equal(firstCasual.total, 179);
  assert.equal(firstCasual.items.find((i) => i.label === 'Shrines')?.stars, 15);
  assert.equal(firstCasual.items.find((i) => i.label === 'Flair')?.stars, 24);

  // Official Sprint earning Gold pays Bronze (+20) + Silver (+30) + Gold (+45) immediately
  const sprintGoldState: CareerState = { ...emptyCareerState(), firstClearsPaid: ['tutorial'] };
  const goldRun = computeClimbStarPayout(
    sprintGoldState,
    win({
      levelId: 'tutorial',
      deaths: 0,
      modifiers: { ironGary: true },
      officialSprint: true,
      sprintRecords: { tutorial: { medal: 'gold' } },
    }),
  );
  // 25 (summit) + 20 (deathless) + 20 (bronze) + 30 (silver) + 45 (gold) = 140
  assert.equal(goldRun.total, 140);
  assert.deepEqual(goldRun.nextClaimedMedals.tutorial, ['bronze', 'silver', 'gold']);

  // Repeat Official Sprint finish at Gold pays +10 repeat finish, never re-pays medals
  const afterGold: CareerState = { ...sprintGoldState, claimedMedalTiers: goldRun.nextClaimedMedals };
  const repeatGold = computeClimbStarPayout(
    afterGold,
    win({
      levelId: 'tutorial',
      deaths: 0,
      modifiers: { ironGary: true },
      officialSprint: true,
      sprintRecords: { tutorial: { medal: 'gold' } },
    }),
  );
  // 25 (summit) + 20 (deathless) + 10 (repeat sprint finish) = 55
  assert.equal(repeatGold.total, 55);

  // Upgrading to Deity only pays the newly unlocked Deity tier (+75)
  const deityRun = computeClimbStarPayout(
    afterGold,
    win({
      levelId: 'tutorial',
      deaths: 0,
      modifiers: { ironGary: true },
      officialSprint: true,
      sprintRecords: { tutorial: { medal: 'deity' } },
    }),
  );
  // 25 + 20 + 75 = 120
  assert.equal(deityRun.total, 120);
  assert.deepEqual(deityRun.nextClaimedMedals.tutorial, ['bronze', 'silver', 'gold', 'deity']);
});

test('v1 → v2 migration preserves unlocked skins and credits retroactive stars without double-paying', () => {
  const v1Raw = JSON.stringify({
    version: 1,
    equippedSkin: 'tourist',
    shuffleUnlocked: true,
    unlockedCitations: ['foothills-graduate', 'osha-compliant'],
    unseenSkins: ['safety'],
    deathKindsSeen: ['splat'],
    synergiesSeen: ['bullseye'],
    mountainsCleared: ['tutorial'],
  });
  const migrated = parseCareerState(v1Raw);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.v2Migrated, true);
  assert.equal(migrated.equippedSkin, 'tourist');
  assert.equal(migrated.shuffleUnlocked, true);
  assert.ok(migrated.ownedSkins.includes('tourist'));
  assert.ok(migrated.ownedSkins.includes('safety'));
  // foothills-graduate (50) + osha-compliant (80) = 130
  assert.equal(migrated.goldStars, 130);

  // Re-parsing the saved v2 JSON never grants migration stars a second time.
  const reparsed = parseCareerState(JSON.stringify(migrated));
  assert.equal(reparsed.goldStars, 130);

  // Reconciling records credits unclaimed first clears, sprint medals, and new Citations once.
  const reconciled = reconcileCareerFromRecords(
    reparsed,
    { tutorial: { fewestDeaths: 0 }, 'mt-blunder': { fewestDeaths: 2 } },
    { tutorial: { medal: 'gold' } },
    LEVEL_IDS,
  );
  // First clear tutorial (+30) + mt-blunder (+30) + tutorial Bronze/Silver/Gold (+20+30+45=95) + blunder-survivor (+60) = +215
  assert.equal(reconciled.state.goldStars, 130 + 215);
  assert.ok(has(reconciled.newlyUnlocked, 'blunder-survivor'));

  // Re-reconciling identical records pays 0 additional stars.
  const reconciledAgain = reconcileCareerFromRecords(
    reconciled.state,
    { tutorial: { fewestDeaths: 0 }, 'mt-blunder': { fewestDeaths: 2 } },
    { tutorial: { medal: 'gold' } },
    LEVEL_IDS,
  );
  assert.equal(reconciledAgain.newlyUnlocked.length, 0);
  assert.equal(reconciledAgain.state.goldStars, reconciled.state.goldStars);
});

test('buySkin, buyPowerFx, and buyShrine enforce prices, reject trophies/insufficient funds, and deduct exact stars', () => {
  const broke = emptyCareerState();
  assert.equal(buySkin(broke, 'tourist').purchased, false);
  assert.equal(buyPowerFx(broke, 'sakura').purchased, false);
  assert.equal(buyShrine(broke, 'campfire').purchased, false);

  const rich: CareerState = { ...emptyCareerState(), goldStars: 500, lifetimeStarsEarned: 500 };
  // Trophy-only cosmetics can never be purchased with stars
  assert.equal(buySkin(rich, 'silver').purchased, false);
  assert.equal(buySkin(rich, 'deity').purchased, false);
  assert.equal(buyShrine(rich, 'goldengary').purchased, false);

  const boughtSkin = buySkin(rich, 'tourist'); // 55 ★
  assert.equal(boughtSkin.purchased, true);
  assert.equal(boughtSkin.state.goldStars, 445);
  assert.equal(boughtSkin.state.equippedSkin, 'tourist');
  assert.equal(isSkinUnlocked(boughtSkin.state, 'tourist'), true);
  assert.equal(buySkin(boughtSkin.state, 'tourist').purchased, false, 'cannot buy same skin twice');

  const boughtFx = buyPowerFx(boughtSkin.state, 'sakura'); // 90 ★
  assert.equal(boughtFx.purchased, true);
  assert.equal(boughtFx.state.goldStars, 355);
  assert.equal(boughtFx.state.equippedPowerFx, 'sakura');
  assert.equal(isPowerFxUnlocked(boughtFx.state, 'sakura'), true);

  const boughtShrine = buyShrine(boughtFx.state, 'campfire'); // 60 ★
  assert.equal(boughtShrine.purchased, true);
  assert.equal(boughtShrine.state.goldStars, 295);
  assert.equal(boughtShrine.state.equippedShrine, 'campfire');
  assert.equal(isShrineUnlocked(boughtShrine.state, 'campfire'), true);
});

test('parseCareerState tolerates corruption, filters IDs, and reverts locked equipped cosmetics', () => {
  assert.deepEqual(parseCareerState('{broken'), emptyCareerState());
  assert.deepEqual(parseCareerState('[]'), emptyCareerState());

  const locked = parseCareerState(JSON.stringify({
    version: 2,
    v2Migrated: true,
    equippedSkin: 'deity',
    equippedPowerFx: 'volcanic',
    equippedShrine: 'goldengary',
    ownedSkins: ['classic'],
    ownedPowerFx: ['classic'],
    ownedShrines: ['classic'],
  }));
  assert.equal(locked.equippedSkin, 'classic');
  assert.equal(locked.equippedPowerFx, 'classic');
  assert.equal(locked.equippedShrine, 'classic');
});

test('pickShuffleSkin only rotates owned skins and avoids immediate repeats', () => {
  const state: CareerState = {
    ...emptyCareerState(),
    equippedSkin: 'tourist',
    shuffleUnlocked: true,
    ownedSkins: ['classic', 'tourist', 'beekeeper'],
  };
  assert.deepEqual(unlockedSkinIds(state), ['classic', 'tourist', 'beekeeper']);
  assert.equal(pickShuffleSkin({ ...state, shuffleUnlocked: false }, () => 0), 'tourist');

  const onlyClassic: CareerState = { ...emptyCareerState(), shuffleUnlocked: true };
  assert.equal(pickShuffleSkin(onlyClassic, () => 0.9), 'classic');

  const unlocked = unlockedSkinIds(state);
  for (let i = 0; i < 40; i++) {
    const value = ((i * 0.137) % 1 + 1) % 1;
    const pick = pickShuffleSkin(state, () => value, 'classic');
    assert.ok(unlocked.includes(pick));
    assert.notEqual(pick, 'classic');
    assert.notEqual(pick, 'deity');
  }
});

test('CareerStore buys, equips, grants stars, persists, and resets cleanly', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    assert.equal(store.equipSkin('deity'), false);
    assert.equal(store.buySkin('tourist'), false);

    store.grantStars(250);
    assert.equal(store.goldStars, 250);
    assert.equal(store.buySkin('tourist'), true);
    assert.equal(store.equippedSkin, 'tourist');
    assert.equal(store.goldStars, 195);

    assert.equal(store.buyPowerFx('sakura'), true);
    assert.equal(store.equippedPowerFx, 'sakura');
    assert.equal(store.goldStars, 105);

    assert.equal(store.buyShrine('campfire'), true);
    assert.equal(store.equippedShrine, 'campfire');
    assert.equal(store.goldStars, 45);

    assert.equal(store.setShuffleUnlocked(true), true);

    const reloaded = new CareerStore();
    assert.equal(reloaded.goldStars, 45);
    assert.equal(reloaded.equippedSkin, 'tourist');
    assert.equal(reloaded.equippedPowerFx, 'sakura');
    assert.equal(reloaded.equippedShrine, 'campfire');
    assert.equal(reloaded.value.shuffleUnlocked, true);
    assert.ok(localStorage.getItem(CAREER_STORAGE_KEY)?.includes('"version":2'));

    store.reset();
    assert.equal(store.goldStars, 0);
    assert.equal(store.equippedSkin, 'classic');
    assert.equal(store.equippedPowerFx, 'classic');
    assert.equal(store.equippedShrine, 'classic');
    assert.equal(store.value.shuffleUnlocked, false);
  });
});
