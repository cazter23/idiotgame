import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOULDER_SKINS,
  CITATIONS,
  CHRONO_SKINS,
  buyChronoSkin,
  isChronoSkinUnlocked,
  DIVINE_FX_THEMES,
  EARTH_SKINS,
  GARY_SKINS,
  INCIDENT_IDS,
  NIMBUS_SKINS,
  SHRINE_MONUMENTS,
  applyClimbWin,
  applyMidRunEvent,
  buyBoulderSkin,
  buyEarthSkin,
  buyNimbusSkin,
  buyPowerFx,
  buyShrine,
  buySkin,
  citationProgress,
  computeClimbStarPayout,
  emptyCareerState,
  isBoulderSkinUnlocked,
  isEarthSkinUnlocked,
  isNimbusSkinUnlocked,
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

const LEVEL_IDS = ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage', 'mt-audacity'] as const;
const DEATHS: readonly DeathKind[] = [
  'drowned',
  'mauled',
  'spiked',
  'flattened',
  'snowballed',
  'smitten',
  'splat',
  'flung',
  'zapped',
  'stung',
  'toasted',
  'chomped',
  'quicksunk',
  'scorched',
  'gonged',
  'stamped',
  'flared',
  'returned',
];
const SYNERGIES: readonly SynergyKind[] = [
  'bullseye',
  'lightningRod',
  'beeSabotage',
  'ricochet',
  'pondSplash',
  'skyPunt',
  'superBoing',
  'staticCushion',
  'corkPop',
  'slingshot',
  'trapeze',
  'wreckingBall',
  'meteorCatch',
  'jawbreaker',
  'timeBomb',
  'chronoStep',
  'slipstream',
  'dustSurf',
  'eclipse',
  'paperJam',
  'expressMail',
  'haloHop',
  'sunscreen',
];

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

test('cosmetic registries distinguish free, purchasable and trophy rewards', () => {
  assert.equal(new Set(GARY_SKINS.map(s => s.id)).size, GARY_SKINS.length);
  assert.equal(DIVINE_FX_THEMES.length, 6);
  assert.equal(SHRINE_MONUMENTS.length, 10);
  assert.equal(CITATIONS.length, 27);

  assert.equal(GARY_SKINS[0].id, 'classic');
  assert.equal(GARY_SKINS[0].price, 0);
  const currencySkins = GARY_SKINS.filter((s) => typeof s.price === 'number' && s.price > 0);
  const trophySkins = GARY_SKINS.filter((s) => s.citationId !== null);
  assert.equal(currencySkins.length, 13);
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
    ['mt-sizzle', 'sizzle-survivor'],
    ['mt-mirage', 'mirage-survivor'],
    ['mt-audacity', 'audacity-survivor'],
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
    'mt-sizzle': { medal: 'bronze' as const },
    'mt-mirage': { medal: 'bronze' as const },
    'mt-audacity': { medal: 'bronze' as const },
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
    'mt-sizzle': { medal: 'gold' as const },
    'mt-mirage': { medal: 'gold' as const },
    'mt-audacity': { medal: 'gold' as const },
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
    'mt-sizzle': { medal: 'deity' as const },
    'mt-mirage': { medal: 'deity' as const },
    'mt-audacity': { medal: 'deity' as const },
  };
  const rDeity = applyClimbWin(emptyCareerState(), win({ sprintRecords: allDeity }));
  assert.ok(has(rDeity.newlyUnlocked, 'sunset-legend'));
  assert.equal(isSkinUnlocked(rDeity.state, 'deity'), true);
  assert.equal(isSkinUnlocked(rDeity.state, 'silver'), true);
  assert.equal(isShrineUnlocked(rDeity.state, 'goldengary'), true);

  const partialProg = citationProgress(emptyCareerState(), 'sunset-legend', allGold);
  assert.equal(partialProg.current, 1);
  assert.equal(partialProg.target, LEVEL_IDS.length);
  assert.equal(partialProg.done, false);
});

test('cumulative bounty counters hit exact bumped targets across mid-run events and wins', () => {
  // Death bounties: 7 unique, all unique, 50 total
  let state = emptyCareerState();
  for (let i = 0; i < 6; i++) state = applyMidRunEvent(state, death(DEATHS[i])).state;
  assert.equal(state.unlockedCitations.includes('hr-incident-report'), false);
  let res = applyMidRunEvent(state, death(DEATHS[6]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'hr-incident-report'));
  for (let i = 7; i < DEATHS.length - 1; i++) state = applyMidRunEvent(state, death(DEATHS[i])).state;
  assert.equal(state.unlockedCitations.includes('full-medical-chart'), false);
  res = applyMidRunEvent(state, death(DEATHS[DEATHS.length - 1]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'full-medical-chart'));
  while (state.totalDeaths < 49) state = applyMidRunEvent(state, death('splat')).state;
  assert.equal(state.unlockedCitations.includes('frequent-flyer'), false);
  res = applyMidRunEvent(state, death('splat'));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'frequent-flyer'));

  // Synergy bounties: 4 unique (field-scientist), all unique (mad-scientist), 30 total (combo-artist)
  state = emptyCareerState();
  for (let i = 0; i < 3; i++) state = applyMidRunEvent(state, synergy(SYNERGIES[i])).state;
  assert.equal(state.unlockedCitations.includes('field-scientist'), false);
  res = applyMidRunEvent(state, synergy(SYNERGIES[3]));
  state = res.state;
  assert.ok(has(res.newlyUnlocked, 'field-scientist'));
  for (let i = 4; i < SYNERGIES.length - 1; i++) state = applyMidRunEvent(state, synergy(SYNERGIES[i])).state;
  assert.equal(state.unlockedCitations.includes('mad-scientist'), false);
  res = applyMidRunEvent(state, synergy(SYNERGIES[SYNERGIES.length - 1]));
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
  // Base scalable = 40 (summit) + 20 (deathless) + 15 (shrines cap) + 24 (flair cap) + 10 (flow) = 109
  // 2 waivers => Waiver Multiplier ×1.50 => +55 scalable (round(109 * 0.5)) = 164 scalable
  // Fixed First Clear = 25; total = 189
  assert.equal(firstCasual.total, 189);
  assert.equal(firstCasual.items.find((i) => i.label === 'Shrines')?.stars, 15);
  assert.equal(firstCasual.items.find((i) => i.label === 'Flair')?.stars, 24);
  assert.equal(firstCasual.items.find((i) => i.label === 'Waiver Multiplier ×1.50')?.stars, 55);

  // Official Sprint earning Gold pays Bronze (+15) + Silver (+25) + Gold (+40) immediately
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
  // 25 (summit) + 20 (deathless) + 15 (bronze) + 25 (silver) + 40 (gold) = 125
  assert.equal(goldRun.total, 125);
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

  // Upgrading to Deity only pays the newly unlocked Deity tier (+65)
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
  // 25 + 20 + 65 = 110
  assert.equal(deityRun.total, 110);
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
  // foothills-graduate (45) + osha-compliant (75) = 120
  assert.equal(migrated.goldStars, 120);

  // Re-parsing the saved v2 JSON never grants migration stars a second time.
  const reparsed = parseCareerState(JSON.stringify(migrated));
  assert.equal(reparsed.goldStars, 120);

  // Reconciling records credits unclaimed first clears, sprint medals, and new Citations once.
  const reconciled = reconcileCareerFromRecords(
    reparsed,
    { tutorial: { fewestDeaths: 0 }, 'mt-blunder': { fewestDeaths: 2 } },
    { tutorial: { medal: 'gold' } },
    LEVEL_IDS,
  );
  // First clear tutorial (+25) + mt-blunder (+25) + tutorial Bronze/Silver/Gold (+15+25+40=80) + blunder-survivor (+55) = +185
  assert.equal(reconciled.state.goldStars, 120 + 185);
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

test('Earth, Boulder, and Nimbus skin catalogs each have 1 free classic plus priced entries', () => {
  assert.equal(EARTH_SKINS.length, 6);
  assert.equal(BOULDER_SKINS.length, 6);
  assert.equal(NIMBUS_SKINS.length, 6);
  for (const [catalog, expectedPriced] of [
    [EARTH_SKINS, 5],
    [BOULDER_SKINS, 5],
    [NIMBUS_SKINS, 5],
  ] as const) {
    assert.equal(catalog[0].id, 'classic');
    assert.equal(catalog[0].price, 0);
    const priced = catalog.filter((entry) => entry.price > 0);
    assert.equal(priced.length, expectedPriced);
    assert.equal(new Set(catalog.map((entry) => entry.id)).size, catalog.length);
    for (const entry of catalog) {
      assert.ok(entry.name.length > 0);
      assert.ok(entry.tagline.length > 0);
      assert.ok(entry.swatch.primary && entry.swatch.secondary && entry.swatch.accent);
    }
  }
  assert.deepEqual(
    EARTH_SKINS.map((s) => [s.id, s.name, s.price]),
    [
      ['classic', 'Classic Stone', 0],
      ['cabinet', 'HR Filing Cabinet', 80],
      ['pancakes', 'Stack of Pancakes', 100],
      ['totem', 'Mountain Totem', 115],
      ['crystal', 'Crystal Geode Spire', 135],
      ['obelisk', 'Sun Obelisk', 125],
    ],
  );
  assert.deepEqual(
    BOULDER_SKINS.map((s) => [s.id, s.name, s.price]),
    [
      ['classic', 'Classic Meteor', 0],
      ['cheese', 'Giant Wheel of Cheese', 85],
      ['bowling', 'Cosmic Bowling Ball', 100],
      ['disco', 'Mirror Disco Ball', 125],
      ['meteor', 'Molten Meteor', 140],
      ['fullMoon', 'Full Moon', 135],
    ],
  );
  assert.deepEqual(
    NIMBUS_SKINS.map((s) => [s.id, s.name, s.price]),
    [
      ['classic', 'Classic Nimbus', 0],
      ['trampoline', 'Circus Trampoline', 80],
      ['donut', 'Frosted Sprinkle Donut', 95],
      ['jello', 'Wobbly Jello Mold', 115],
      ['ufo', 'Retro UFO Saucer', 135],
      ['cushion', 'Royal Velvet Cushion', 125],
    ],
  );
});

test('buyEarthSkin, buyBoulderSkin, and buyNimbusSkin deduct exact stars, reject invalid buys, and auto-equip', () => {
  const broke = emptyCareerState();
  assert.equal(buyEarthSkin(broke, 'cabinet').purchased, false);
  assert.equal(buyBoulderSkin(broke, 'cheese').purchased, false);
  assert.equal(buyNimbusSkin(broke, 'trampoline').purchased, false);
  assert.equal(buyEarthSkin(broke, 'classic').purchased, false);

  const rich: CareerState = { ...emptyCareerState(), goldStars: 500, lifetimeStarsEarned: 500 };
  const earth = buyEarthSkin(rich, 'cabinet'); // 80
  assert.equal(earth.purchased, true);
  assert.equal(earth.state.goldStars, 420);
  assert.equal(earth.state.equippedEarthSkin, 'cabinet');
  assert.equal(isEarthSkinUnlocked(earth.state, 'cabinet'), true);
  assert.equal(buyEarthSkin(earth.state, 'cabinet').purchased, false, 'cannot buy same Earth skin twice');

  const boulder = buyBoulderSkin(earth.state, 'cheese'); // 85
  assert.equal(boulder.purchased, true);
  assert.equal(boulder.state.goldStars, 335);
  assert.equal(boulder.state.equippedBoulderSkin, 'cheese');
  assert.equal(isBoulderSkinUnlocked(boulder.state, 'cheese'), true);
  assert.equal(buyBoulderSkin(boulder.state, 'cheese').purchased, false);

  const nimbus = buyNimbusSkin(boulder.state, 'trampoline'); // 80
  assert.equal(nimbus.purchased, true);
  assert.equal(nimbus.state.goldStars, 255);
  assert.equal(nimbus.state.equippedNimbusSkin, 'trampoline');
  assert.equal(isNimbusSkinUnlocked(nimbus.state, 'trampoline'), true);
  assert.equal(buyNimbusSkin(nimbus.state, 'trampoline').purchased, false);

  const barelyBroke: CareerState = { ...emptyCareerState(), goldStars: 79 };
  assert.equal(buyEarthSkin(barelyBroke, 'cabinet').purchased, false);
  assert.equal(buyNimbusSkin({ ...emptyCareerState(), goldStars: 79 }, 'trampoline').purchased, false);
  assert.equal(buyBoulderSkin({ ...emptyCareerState(), goldStars: 84 }, 'cheese').purchased, false);
});

test('parseCareerState upgrades v1 and pre-existing v2 saves with classic power defaults without corrupting stars/v2Migrated', () => {
  const v1Raw = JSON.stringify({
    version: 1,
    goldStars: 40,
    equippedSkin: 'classic',
    unlockedCitations: [],
  });
  const upgradedV1 = parseCareerState(v1Raw);
  assert.equal(upgradedV1.version, 2);
  assert.equal(upgradedV1.v2Migrated, true);
  assert.deepEqual(upgradedV1.ownedEarthSkins, ['classic']);
  assert.deepEqual(upgradedV1.ownedBoulderSkins, ['classic']);
  assert.deepEqual(upgradedV1.ownedNimbusSkins, ['classic']);
  assert.equal(upgradedV1.equippedEarthSkin, 'classic');
  assert.equal(upgradedV1.equippedBoulderSkin, 'classic');
  assert.equal(upgradedV1.equippedNimbusSkin, 'classic');

  const v2Raw = JSON.stringify({
    version: 2,
    v2Migrated: true,
    goldStars: 123,
    lifetimeStarsEarned: 200,
    ownedSkins: ['classic', 'tourist'],
    equippedSkin: 'tourist',
    ownedPowerFx: ['classic', 'sakura'],
    equippedPowerFx: 'sakura',
    ownedShrines: ['classic'],
    equippedShrine: 'classic',
    unlockedCitations: [],
  });
  const upgradedV2 = parseCareerState(v2Raw);
  assert.equal(upgradedV2.version, 2);
  assert.equal(upgradedV2.v2Migrated, true);
  assert.equal(upgradedV2.goldStars, 123, 'pre-existing v2 saves must not be retro-paid');
  assert.equal(upgradedV2.equippedSkin, 'tourist');
  assert.equal(upgradedV2.equippedPowerFx, 'sakura');
  assert.deepEqual(upgradedV2.ownedEarthSkins, ['classic']);
  assert.deepEqual(upgradedV2.ownedBoulderSkins, ['classic']);
  assert.deepEqual(upgradedV2.ownedNimbusSkins, ['classic']);
  assert.equal(upgradedV2.equippedEarthSkin, 'classic');
  assert.equal(upgradedV2.equippedBoulderSkin, 'classic');
  assert.equal(upgradedV2.equippedNimbusSkin, 'classic');
  assert.equal(parseCareerState(JSON.stringify(upgradedV2)).goldStars, 123);

  const filtered = parseCareerState(JSON.stringify({
    ...JSON.parse(v2Raw),
    ownedEarthSkins: ['classic', 'cabinet', 'not-real'],
    equippedEarthSkin: 'crystal',
    ownedBoulderSkins: ['classic', 'cheese'],
    equippedBoulderSkin: 'cheese',
    ownedNimbusSkins: ['classic', 'bogus'],
    equippedNimbusSkin: 'ufo',
  }));
  assert.deepEqual(filtered.ownedEarthSkins, ['classic', 'cabinet']);
  assert.equal(filtered.equippedEarthSkin, 'classic', 'unowned equipped Earth skin reverts to classic');
  assert.deepEqual(filtered.ownedBoulderSkins, ['classic', 'cheese']);
  assert.equal(filtered.equippedBoulderSkin, 'cheese');
  assert.deepEqual(filtered.ownedNimbusSkins, ['classic']);
  assert.equal(filtered.equippedNimbusSkin, 'classic', 'unowned equipped Nimbus skin reverts to classic');
});

test('CareerStore equips and buys new power skins, persists them, and unlockAll covers all catalogs', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    assert.equal(store.equipEarthSkin('cabinet'), false);
    assert.equal(store.equipBoulderSkin('cheese'), false);
    assert.equal(store.equipNimbusSkin('trampoline'), false);
    store.grantStars(300);
    assert.equal(store.buyEarthSkin('cabinet'), true);
    assert.equal(store.equippedEarthSkin, 'cabinet');
    assert.equal(store.buyBoulderSkin('cheese'), true);
    assert.equal(store.equippedBoulderSkin, 'cheese');
    assert.equal(store.buyNimbusSkin('trampoline'), true);
    assert.equal(store.equippedNimbusSkin, 'trampoline');
    assert.equal(store.goldStars, 55);

    const reloaded = new CareerStore();
    assert.equal(reloaded.goldStars, 55);
    assert.equal(reloaded.equippedEarthSkin, 'cabinet');
    assert.equal(reloaded.equippedBoulderSkin, 'cheese');
    assert.equal(reloaded.equippedNimbusSkin, 'trampoline');

    reloaded.unlockAll();
    assert.equal(reloaded.value.ownedEarthSkins.length, EARTH_SKINS.length);
    assert.equal(reloaded.value.ownedBoulderSkins.length, BOULDER_SKINS.length);
    assert.equal(reloaded.value.ownedNimbusSkins.length, NIMBUS_SKINS.length);
  });
});

test('older careers retain totals while new incidents and the last shift survive a reload', () => {
  const state = parseCareerState(JSON.stringify({ version: 2, totalDeaths: 12 }));
  assert.deepEqual(state.deathsByKind, {});
  assert.equal(state.lastShift, null);
  const shift = win();
  const incident = applyMidRunEvent(state, {
    type: 'death', kind: 'flattened', cause: 'A rock. (That was you.)', x: 0, y: 0,
  }, shift.levelId);
  const result = applyClimbWin(incident.state, shift);
  const saved = parseCareerState(JSON.stringify(result.state));
  assert.equal(saved.totalDeaths, 13);
  assert.equal(saved.friendlyFire, 1);
  assert.equal(saved.deathsByKind.flattened, 1);
  assert.equal(saved.deathsByLevel[shift.levelId], 1);
  assert.deepEqual(saved.lastShift, { levelId: shift.levelId, deaths: shift.deaths, stars: result.payout.total });
});

test('cosmetic progression gates block late-mountain skins until cleared while preserving already-owned items', () => {
  const freshRich = { ...emptyCareerState(), goldStars: 500 };

  // Starter skins across Gary, Gust FX, Earth, Boulder, and Shrines remain purchasable immediately.
  assert.equal(buySkin(freshRich, 'tourist').purchased, true);
  assert.equal(buyPowerFx(freshRich, 'sakura').purchased, true);
  assert.equal(buyEarthSkin(freshRich, 'cabinet').purchased, true);
  assert.equal(buyBoulderSkin(freshRich, 'cheese').purchased, true);
  assert.equal(buyShrine(freshRich, 'campfire').purchased, true);

  // Mountain-gated skins across Gary, powers, and shrines reject purchase until their mountain is cleared.
  assert.equal(buySkin(freshRich, 'explorer').purchased, false);
  assert.equal(buyPowerFx(freshRich, 'volcanic').purchased, false);
  assert.equal(buyEarthSkin(freshRich, 'obelisk').purchased, false);
  assert.equal(buyBoulderSkin(freshRich, 'meteor').purchased, false);
  assert.equal(buyShrine(freshRich, 'tikiAltar').purchased, false);

  // Clearing Mt. Sizzle unlocks Sizzle-gated cosmetics while keeping Mt. Mirage items locked.
  const sizzleCleared = { ...freshRich, campaignClears: ['mt-sizzle'] };
  assert.equal(buySkin(sizzleCleared, 'explorer').purchased, true);
  assert.equal(buyPowerFx(sizzleCleared, 'volcanic').purchased, true);
  assert.equal(buyBoulderSkin(sizzleCleared, 'meteor').purchased, true);
  assert.equal(buyShrine(sizzleCleared, 'tikiAltar').purchased, true);
  assert.equal(buySkin(sizzleCleared, 'nomad').purchased, false);
  assert.equal(buyShrine(sizzleCleared, 'oasis').purchased, false);

  // Grandfathered saves that already own gated skins keep full unlocked/equip access even without campaignClears.
  const grandfathered = parseCareerState(JSON.stringify({
    ...emptyCareerState(),
    ownedSkins: ['classic', 'explorer', 'executive'],
    equippedSkin: 'executive',
    ownedShrines: ['classic', 'oasis'],
    equippedShrine: 'oasis',
    ownedPowerFx: ['classic', 'volcanic'],
    equippedPowerFx: 'volcanic',
  }));
  assert.equal(isSkinUnlocked(grandfathered, 'explorer'), true);
  assert.equal(isSkinUnlocked(grandfathered, 'executive'), true);
  assert.equal(grandfathered.equippedSkin, 'executive');
  assert.equal(isShrineUnlocked(grandfathered, 'oasis'), true);
  assert.equal(grandfathered.equippedShrine, 'oasis');
  assert.equal(isPowerFxUnlocked(grandfathered, 'volcanic'), true);
  assert.equal(grandfathered.equippedPowerFx, 'volcanic');
});

test('Chrono purchases persist and Mirage/Audacity trophies are granted to existing and new winners', () => {
  const base = {
    ...emptyCareerState(),
    goldStars: 1000,
    campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage'],
  };
  for (const skin of CHRONO_SKINS) {
    if (!skin.price) continue;
    assert.equal(buyChronoSkin(emptyCareerState(), skin.id).purchased, false);
    const result = buyChronoSkin(base, skin.id);
    assert.equal(result.state.goldStars, base.goldStars - skin.price);
    assert.equal(buyChronoSkin(result.state, skin.id).purchased, false);
    assert.equal(parseCareerState(JSON.stringify(result.state)).equippedChronoSkin, skin.id);
  }
  assert.equal(buyChronoSkin(base, 'heaven-hr').purchased, false);
  assert.equal(buyChronoSkin(base, 'hourglass').purchased, false);
  assert.equal(parseCareerState(JSON.stringify({ ...base, equippedChronoSkin: 'heaven-hr' })).equippedChronoSkin, 'classic');
  assert.equal(parseCareerState(JSON.stringify({ ...base, equippedChronoSkin: 'hourglass' })).equippedChronoSkin, 'classic');
  // Legacy saves that earned mirage-survivor before the trophy moved keep heaven-hr grandfathered.
  const legacy = parseCareerState(JSON.stringify({ version: 2, unlockedCitations: ['mirage-survivor'] }));
  assert.ok(isChronoSkinUnlocked(legacy, 'heaven-hr'));
  assert.ok(legacy.ownedChronoSkins.includes('heaven-hr'));
  assert.ok(isChronoSkinUnlocked(legacy, 'hourglass'));
  assert.ok(legacy.ownedChronoSkins.includes('hourglass'));
  // New saves earn hourglass from mirage-survivor and heaven-hr from audacity-survivor, lighting unseenChronoSkins.
  const mirageWin = applyClimbWin(base, win({ levelId: 'mt-mirage' })).state;
  assert.ok(isChronoSkinUnlocked(mirageWin, 'hourglass'));
  assert.ok(mirageWin.ownedChronoSkins.includes('hourglass'));
  assert.ok(mirageWin.unseenChronoSkins.includes('hourglass'));
  assert.equal(isChronoSkinUnlocked(mirageWin, 'heaven-hr'), false);
  assert.equal(mirageWin.unseenChronoSkins.includes('heaven-hr'), false);
  const winState = applyClimbWin(base, win({ levelId: 'mt-audacity' })).state;
  assert.ok(isChronoSkinUnlocked(winState, 'heaven-hr'));
  assert.ok(winState.ownedChronoSkins.includes('heaven-hr'));
  assert.ok(winState.unseenChronoSkins.includes('heaven-hr'));
  assert.equal(isChronoSkinUnlocked(winState, 'hourglass'), false);
});

test('mountain citations ramp monotonically and economy surplus stays bounded', () => {
  const mountainIds = [
    'foothills-graduate',
    'blunder-survivor',
    'wipeout-legend',
    'sizzle-survivor',
    'mirage-survivor',
    'audacity-survivor',
  ] as const;
  const rewards = mountainIds.map((id) => CITATIONS.find((c) => c.id === id)?.rewardStars ?? 0);
  for (let i = 1; i < rewards.length; i++) {
    assert.ok(rewards[i] > rewards[i - 1], `expected ${mountainIds[i]} (${rewards[i]}) > ${mountainIds[i - 1]} (${rewards[i - 1]})`);
  }
  const citationTotal = CITATIONS.reduce((sum, c) => sum + c.rewardStars, 0);
  assert.equal(citationTotal, 2265);
});

test('incident discoveries persist once and award the secret outfit only on completion', () => {
  withFakeDom(() => {
    const store = new CareerStore();
    for (const id of INCIDENT_IDS.slice(1)) {
      assert.equal(store.recordIncident(id), false);
      assert.equal(store.recordIncident(id), false);
    }
    assert.equal(store.equipSkin('marmot'), false);
    const saved = new CareerStore();
    assert.equal(saved.recordIncident(INCIDENT_IDS[0]), true);
    assert.equal(saved.recordIncident(INCIDENT_IDS[0]), false);
    assert.equal(saved.equippedSkin, 'classic');
    assert.ok(saved.equipSkin('marmot'));
    const reloaded = new CareerStore();
    assert.equal(reloaded.equippedSkin, 'marmot');
    assert.deepEqual(new Set(reloaded.value.incidents), new Set(INCIDENT_IDS));
    reloaded.reset();
    assert.equal(reloaded.equipSkin('marmot'), false);
    assert.deepEqual(reloaded.value.incidents, []);
  });
});
