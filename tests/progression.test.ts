import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import {
  CITATIONS,
  applyClimbWin,
  computeClimbStarPayout,
  emptyCareerState,
  parseCareerState,
  reconcileCareerFromRecords,
  type CitationId,
  type ClimbWinSnapshot,
  type SprintRecordsSnapshot,
} from '../src/sim/citations';
import { LEVELS, getLevel } from '../src/sim/level';
import {
  CAMPAIGN_ORDER,
  HR_RANKS,
  POWER_UNLOCK_BY_LEVEL,
  computeCareerRank,
  getCareerRank,
  getNextRankProgress,
  getUnlockedLevelIds,
  getUnlockedPowers,
  isLevelUnlocked,
  isPowerUnlocked,
  isSprintUnlockedForLevel,
  levelUnlockRequirement,
  powerUnlockRequirement,
  sanitizeLoadoutForProgression,
  sprintUnlockRequirement,
} from '../src/sim/progression';
import { Sim } from '../src/sim/sim';
import { CAREER_STORAGE_KEY, CareerStore } from '../src/ui/career-store';
import {
  LAST_LEVEL_STORAGE_KEY,
  LAST_MODE_STORAGE_KEY,
  LOADOUTS_STORAGE_KEY,
  defaultSelectedLevel,
  defaultSelectedMode,
} from '../src/ui/level-select';
import { performanceReview } from '../src/ui/run-records';
import { SettingsStore } from '../src/ui/settings';
import {
  EQUIPMENT_HINTS,
  TutorialState,
  pickUnseenEquipmentHint,
  type TutorialKeyCopy,
} from '../src/ui/tutorial-state';
import { FakeElement, installFakeDom, withFakeDom } from './fake-dom';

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

function byClass(root: FakeElement, cls: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  return found;
}

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) found.push(node);
  });
  return found;
}

function byData(root: FakeElement, key: string, value: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.dataset[key] === value) found = node;
  });
  return found;
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  return found;
}

function winSnapshot(overrides: Partial<ClimbWinSnapshot> = {}): ClimbWinSnapshot {
  return {
    levelId: 'tutorial',
    deaths: 1,
    loadout: ['gust', 'earth', 'boulder'],
    modifiers: {},
    bestDevotionStreak: 0,
    sprintRecords: {},
    allLevelIds: ALL_LEVEL_IDS,
    mode: 'casual',
    officialSprint: false,
    ...overrides,
  };
}

test('fresh career (R0) locks campaign mountains, Nimbus/Tether, and Sunset Sprint while sanitizing loadouts', () => {
  const state = emptyCareerState();
  assert.equal(getCareerRank(state).rank, 0);
  assert.equal(getCareerRank(state).id, 'probationary-intern');
  assert.equal(getCareerRank(state).payGradeMultiplier, 1.0);

  assert.deepEqual(getUnlockedLevelIds(state), ['tutorial']);
  assert.equal(isLevelUnlocked(state, 'tutorial'), true);
  assert.equal(isLevelUnlocked(state, 'mt-blunder'), false);
  assert.equal(isLevelUnlocked(state, 'mt-wipeout'), false);
  assert.equal(isLevelUnlocked(state, 'mt-sizzle'), false);

  assert.deepEqual(getUnlockedPowers(state), ['gust', 'earth', 'boulder']);
  assert.equal(isPowerUnlocked(state, 'gust'), true);
  assert.equal(isPowerUnlocked(state, 'earth'), true);
  assert.equal(isPowerUnlocked(state, 'boulder'), true);
  assert.equal(isPowerUnlocked(state, 'nimbus'), false);
  assert.equal(isPowerUnlocked(state, 'tether'), false);
  assert.equal(POWER_UNLOCK_BY_LEVEL.nimbus?.requiredClearLevelId, 'mt-blunder');
  assert.equal(POWER_UNLOCK_BY_LEVEL.tether?.requiredClearLevelId, 'mt-wipeout');

  for (const id of CAMPAIGN_ORDER) {
    assert.equal(isSprintUnlockedForLevel(state, id), false);
    assert.match(sprintUnlockRequirement(id), /Casual Stroll/i);
  }

  assert.deepEqual(
    sanitizeLoadoutForProgression(state, ['gust', 'nimbus', 'tether'], 'mt-sizzle'),
    ['gust', 'boulder', 'earth'],
  );
  assert.deepEqual(
    sanitizeLoadoutForProgression(state, ['gust', 'nimbus', 'earth'], 'mt-wipeout'),
    ['gust', 'earth', 'boulder'],
  );

  assert.equal(levelUnlockRequirement('tutorial'), null);
  assert.match(levelUnlockRequirement('mt-blunder')!, /Case #001/);
  assert.match(powerUnlockRequirement('nimbus')!, /Mt\. Blunder/);
  assert.match(powerUnlockRequirement('tether')!, /Mt\. Wipeout/);
});

test('sequential Case File campaign (R0 → R4) unlocks mountains, powers, Sprint, and promotion bonuses (waivers count; Practice Sprint does not)', () => {
  let state = emptyCareerState();

  // Practice Sprint does NOT unlock Case #002 or Sprint.
  const practiceRes = applyClimbWin(
    state,
    winSnapshot({ levelId: 'tutorial', mode: 'sprint', officialSprint: false }),
  );
  assert.deepEqual(practiceRes.state.campaignClears, []);
  assert.equal(practiceRes.promotions.length, 0);
  assert.equal(isLevelUnlocked(practiceRes.state, 'mt-blunder'), false);

  // Case #001 (with Waiver active): R0 → R1 (+25★, 1.05×), unlocks mt-blunder & tutorial Sprint.
  const r1 = applyClimbWin(
    state,
    winSnapshot({ levelId: 'tutorial', modifiers: { ironGary: true }, deaths: 0 }),
  );
  state = r1.state;
  assert.equal(r1.promotions.length, 1);
  assert.equal(r1.promotions[0].rank.rank, 1);
  assert.equal(r1.promotions[0].bonusStars, 25);
  assert.equal(r1.promotions[0].unlockedLevelId, 'mt-blunder');
  assert.equal(r1.promotions[0].unlockedPower, null);
  assert.equal(r1.promotions[0].unlockedSprintLevelId, 'tutorial');
  assert.equal(computeCareerRank(state).payGradeMultiplier, 1.05);
  assert.equal(isLevelUnlocked(state, 'mt-blunder'), true);
  assert.equal(isSprintUnlockedForLevel(state, 'tutorial'), true);
  assert.equal(isSprintUnlockedForLevel(state, 'mt-blunder'), false);
  assert.equal(isPowerUnlocked(state, 'nimbus'), false);

  // Case #002: R1 → R2 (+35★, 1.10×), unlocks mt-wipeout, Nimbus Cloud, & mt-blunder Sprint.
  const r2 = applyClimbWin(state, winSnapshot({ levelId: 'mt-blunder' }));
  state = r2.state;
  assert.equal(r2.promotions.length, 1);
  assert.equal(r2.promotions[0].rank.rank, 2);
  assert.equal(r2.promotions[0].bonusStars, 35);
  assert.equal(r2.promotions[0].unlockedLevelId, 'mt-wipeout');
  assert.equal(r2.promotions[0].unlockedPower, 'nimbus');
  assert.equal(r2.promotions[0].unlockedSprintLevelId, 'mt-blunder');
  assert.equal(isPowerUnlocked(state, 'nimbus'), true);
  assert.equal(isPowerUnlocked(state, 'tether'), false);
  assert.equal(isLevelUnlocked(state, 'mt-wipeout'), true);
  assert.equal(isSprintUnlockedForLevel(state, 'mt-blunder'), true);

  // Case #003: R2 → R3 (+50★, 1.15×), unlocks mt-sizzle, Halo Tether, & mt-wipeout Sprint.
  const r3 = applyClimbWin(state, winSnapshot({ levelId: 'mt-wipeout' }));
  state = r3.state;
  assert.equal(r3.promotions.length, 1);
  assert.equal(r3.promotions[0].rank.rank, 3);
  assert.equal(r3.promotions[0].bonusStars, 50);
  assert.equal(r3.promotions[0].unlockedLevelId, 'mt-sizzle');
  assert.equal(r3.promotions[0].unlockedPower, 'tether');
  assert.equal(r3.promotions[0].unlockedSprintLevelId, 'mt-wipeout');
  assert.equal(isPowerUnlocked(state, 'tether'), true);
  assert.equal(isLevelUnlocked(state, 'mt-sizzle'), true);

  // Case #004: R3 → R4 (+65★, 1.20×), unlocks mt-mirage, Chrono Bubble, & mt-sizzle Sprint.
  const r4 = applyClimbWin(state, winSnapshot({ levelId: 'mt-sizzle' }));
  state = r4.state;
  assert.equal(r4.promotions.length, 1);
  assert.equal(r4.promotions[0].rank.rank, 4);
  assert.equal(r4.promotions[0].bonusStars, 65);
  assert.equal(r4.promotions[0].unlockedLevelId, 'mt-mirage');
  assert.equal(r4.promotions[0].unlockedPower, 'chrono');
  assert.equal(r4.promotions[0].unlockedSprintLevelId, 'mt-sizzle');
  assert.equal(computeCareerRank(state).payGradeMultiplier, 1.2);
  assert.equal(isLevelUnlocked(state, 'mt-mirage'), true);
  assert.equal(isPowerUnlocked(state, 'chrono'), true);
  assert.deepEqual(state.claimedRanks, [1, 2, 3, 4]);

  // Case #005: R4 → R5 (+80★, 1.25×), Temporal Auditor, unlocks mt-audacity & mt-mirage Sprint.
  const r5 = applyClimbWin(state, winSnapshot({ levelId: 'mt-mirage' }));
  state = r5.state;
  assert.equal(r5.promotions.length, 1);
  assert.equal(r5.promotions[0].rank.rank, 5);
  assert.equal(r5.promotions[0].rank.title, 'Temporal Auditor');
  assert.equal(r5.promotions[0].bonusStars, 80);
  assert.equal(r5.promotions[0].unlockedLevelId, 'mt-audacity');
  assert.equal(r5.promotions[0].unlockedSprintLevelId, 'mt-mirage');
  assert.equal(computeCareerRank(state).payGradeMultiplier, 1.25);
  assert.equal(isLevelUnlocked(state, 'mt-audacity'), true);
  assert.deepEqual(state.claimedRanks, [1, 2, 3, 4, 5]);

  // Case #006: R5 → R6 (+100★, 1.30×), Celestial Executive, unlocks mt-audacity Sprint.
  const r6 = applyClimbWin(state, winSnapshot({ levelId: 'mt-audacity' }));
  state = r6.state;
  assert.equal(r6.promotions.length, 1);
  assert.equal(r6.promotions[0].rank.rank, 6);
  assert.equal(r6.promotions[0].rank.title, 'Celestial Executive');
  assert.equal(r6.promotions[0].bonusStars, 100);
  assert.equal(r6.promotions[0].unlockedLevelId, null);
  assert.equal(r6.promotions[0].unlockedSprintLevelId, 'mt-audacity');
  assert.equal(computeCareerRank(state).payGradeMultiplier, 1.3);
  assert.deepEqual(state.claimedRanks, [1, 2, 3, 4, 5, 6]);
});

test('endgame ranks (R7 → R9) enforce strict sequential advancement and cascade cleanly without double-paying', () => {
  // Even with 25 Citations at R0, rank MUST remain R0 until Cases #001–#006 are cleared sequentially.
  const all25Citations: CitationId[] = CITATIONS.slice(0, 25).map((c) => c.id);
  let state = {
    ...emptyCareerState(),
    unlockedCitations: all25Citations,
  };
  assert.equal(computeCareerRank(state).rank, 0);

  // Clear R1–R5 one by one — cannot skip to R7 yet.
  state = applyClimbWin(state, winSnapshot({ levelId: 'tutorial' })).state;
  assert.equal(computeCareerRank(state).rank, 1);
  state = applyClimbWin(state, winSnapshot({ levelId: 'mt-blunder' })).state;
  assert.equal(computeCareerRank(state).rank, 2);
  state = applyClimbWin(state, winSnapshot({ levelId: 'mt-wipeout' })).state;
  assert.equal(computeCareerRank(state).rank, 3);
  state = applyClimbWin(state, winSnapshot({ levelId: 'mt-sizzle' })).state;
  assert.equal(computeCareerRank(state).rank, 4);
  state = applyClimbWin(state, winSnapshot({ levelId: 'mt-mirage' })).state;
  assert.equal(computeCareerRank(state).rank, 5);

  // Clearing Case #006 cascades R5 → R6 → R7 → R8 → R9 and pays all 4 promotion bonuses once.
  const starsBefore = state.goldStars;
  const cascade = applyClimbWin(state, winSnapshot({ levelId: 'mt-audacity' }));
  assert.deepEqual(
    cascade.promotions.map((p) => p.rank.rank),
    [6, 7, 8, 9],
  );
  const expectedPromoSum = 100 + 110 + 130 + 180;
  assert.equal(
    cascade.promotions.reduce((sum, p) => sum + p.bonusStars, 0),
    expectedPromoSum,
  );
  assert.equal(cascade.state.goldStars, starsBefore + cascade.payout.total + expectedPromoSum);
  assert.deepEqual(cascade.state.claimedRanks, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(computeCareerRank(cascade.state).rank, 9);
  assert.equal(computeCareerRank(cascade.state).payGradeMultiplier, 1.5);
  assert.equal(getNextRankProgress(cascade.state), null);

  // Repeat climb at R9 awards zero new promotions (never double-pays).
  const repeat = applyClimbWin(cascade.state, winSnapshot({ levelId: 'mt-audacity' }));
  assert.equal(repeat.promotions.length, 0);

  // 14 Citations at R6 must NOT skip into R7 (threshold raised 12 → 15).
  const r6With14 = {
    ...emptyCareerState(),
    campaignClears: [...CAMPAIGN_ORDER],
    claimedRanks: [1, 2, 3, 4, 5, 6],
    unlockedCitations: CITATIONS.slice(0, 14).map((c) => c.id),
  };
  assert.equal(computeCareerRank(r6With14).rank, 6);
  assert.equal(computeCareerRank({ ...r6With14, unlockedCitations: CITATIONS.slice(0, 15).map((c) => c.id) }).rank, 7);

  // Sprint medal pathway also unlocks R7, R8, R9 independently of Citations.
  let sprintCareer = {
    ...emptyCareerState(),
    campaignClears: [...CAMPAIGN_ORDER],
    claimedRanks: [1, 2, 3, 4, 5, 6],
  };
  const bronzeAll: SprintRecordsSnapshot = {
    tutorial: { medal: 'bronze' },
    'mt-blunder': { medal: 'silver' },
    'mt-wipeout': { medal: 'bronze' },
    'mt-sizzle': { medal: 'gold' },
    'mt-mirage': { medal: 'bronze' },
    'mt-audacity': { medal: 'bronze' },
  };
  assert.equal(computeCareerRank(sprintCareer, bronzeAll, ALL_LEVEL_IDS).rank, 7);
  assert.equal(computeCareerRank(sprintCareer, bronzeAll, ALL_LEVEL_IDS).payGradeMultiplier, 1.35);
  const nextForR8 = getNextRankProgress(sprintCareer, bronzeAll, ALL_LEVEL_IDS);
  assert.ok(nextForR8);
  assert.equal(nextForR8.nextRank.rank, 8);
  assert.match(nextForR8.requirement, /1 \/ 6 Gold Sprint medals/);

  const goldAll: SprintRecordsSnapshot = {
    tutorial: { medal: 'gold' },
    'mt-blunder': { medal: 'gold' },
    'mt-wipeout': { medal: 'deity' },
    'mt-sizzle': { medal: 'gold' },
    'mt-mirage': { medal: 'gold' },
    'mt-audacity': { medal: 'gold' },
  };
  assert.equal(computeCareerRank(sprintCareer, goldAll, ALL_LEVEL_IDS).rank, 8);
  assert.equal(computeCareerRank(sprintCareer, goldAll, ALL_LEVEL_IDS).payGradeMultiplier, 1.4);

  const deityAll: SprintRecordsSnapshot = {
    tutorial: { medal: 'deity' },
    'mt-blunder': { medal: 'deity' },
    'mt-wipeout': { medal: 'deity' },
    'mt-sizzle': { medal: 'deity' },
    'mt-mirage': { medal: 'deity' },
    'mt-audacity': { medal: 'deity' },
  };
  const r9Sprint = applyClimbWin(
    sprintCareer,
    winSnapshot({
      levelId: 'mt-audacity',
      mode: 'sprint',
      officialSprint: true,
      sprintRecords: deityAll,
      sprintMedal: 'deity',
    }),
  );
  assert.deepEqual(
    r9Sprint.promotions.map((p) => p.rank.rank),
    [7, 8, 9],
  );
  // Pre-climb rank was R6 (1.30×), so this climb's payout uses 1.30× rather than jumping retroactively to 1.50×.
  assert.ok(r9Sprint.payout.items.some((item) => item.label === 'Pay Grade ×1.30'));
  // Subsequent climb now uses R9 (1.50×).
  const nextAtR9 = computeClimbStarPayout(
    r9Sprint.state,
    winSnapshot({ levelId: 'tutorial', mode: 'casual', sprintRecords: deityAll }),
  );
  assert.ok(nextAtR9.items.some((item) => item.label === 'Pay Grade ×1.50'));

  // Legacy 9-rank save (pre-Mt. Audacity) cleanly remaps claimedRanks [6, 7, 8] -> [7, 8, 9].
  const legacy9 = parseCareerState(
    JSON.stringify({
      version: 2,
      v2Migrated: true,
      progressionMigrated: true,
      mirageRankMigrated: true,
      campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage'],
      claimedRanks: [1, 2, 3, 4, 5, 6, 7, 8],
    }),
  );
  assert.equal(legacy9.audacityRankMigrated, true);
  assert.deepEqual(legacy9.claimedRanks, [1, 2, 3, 4, 5, 7, 8, 9]);
});

test('Rank 9 requires at least 2 Sprint-pillar Citations when unlocking via the Citations path', () => {
  const r9Def = HR_RANKS.find((r) => r.rank === 9);
  assert.equal(r9Def?.requiredCitations, 25);
  assert.equal(r9Def?.requiredSprintCitations, 2);

  const nonSprintIds = CITATIONS.filter((c) => c.pillar !== 'sprint').map((c) => c.id);
  const sprintIds = CITATIONS.filter((c) => c.pillar === 'sprint').map((c) => c.id);
  assert.ok(sprintIds.length >= 2);

  const baseR8State = {
    ...emptyCareerState(),
    campaignClears: [...CAMPAIGN_ORDER],
    claimedRanks: [1, 2, 3, 4, 5, 6, 7, 8],
  };

  // 25 non-Sprint citations (all 23 real non-Sprint IDs + 2 synthetic non-Sprint IDs) must keep Rank 9 locked.
  const onlyNonSprint25 = {
    ...baseR8State,
    unlockedCitations: [...nonSprintIds, 'synthetic-non-sprint-1', 'synthetic-non-sprint-2'].slice(0, 25),
  };
  assert.equal(onlyNonSprint25.unlockedCitations.length, 25);
  assert.equal(computeCareerRank(onlyNonSprint25).rank, 8);

  // 25 citations with only 1 Sprint citation must also keep Rank 9 locked.
  const oneSprint25 = {
    ...baseR8State,
    unlockedCitations: [...nonSprintIds, 'synthetic-non-sprint-1', sprintIds[0]].slice(0, 25),
  };
  assert.equal(oneSprint25.unlockedCitations.length, 25);
  assert.equal(computeCareerRank(oneSprint25).rank, 8);

  // 25 citations including 2 Sprint citations unlocks Rank 9 — and EVERY sprint-pillar citation in CITATIONS must be recognized.
  for (let i = 0; i < sprintIds.length; i++) {
    const a = sprintIds[i];
    const b = sprintIds[(i + 1) % sprintIds.length];
    const twoSprint25 = {
      ...baseR8State,
      unlockedCitations: [...nonSprintIds, a, b].slice(0, 25),
    };
    assert.equal(twoSprint25.unlockedCitations.length, 25);
    assert.equal(computeCareerRank(twoSprint25).rank, 9, `Sprint citations [${a}, ${b}] must count toward Rank 9`);
  }
});

test('Shift Reviews and Pay-Grade multiplier scale repeat stipends only (never First Clear, Medals, Citations, or Promotion Bonuses)', () => {
  // Verify all 4 Shift Review tiers.
  const exemplary = performanceReview({ deaths: 0, friendlyFireDeaths: 0, shrines: 4, elapsedMs: 40_000 });
  assert.equal(exemplary.verdict, 'Exemplary Shift');
  assert.equal(exemplary.shiftTier, 'exemplary');
  assert.equal(exemplary.shiftBonusStars, 15);

  const cleared = performanceReview({ deaths: 1, friendlyFireDeaths: 0, shrines: 4, elapsedMs: 120_000 });
  assert.equal(cleared.verdict, 'Cleared Shift');
  assert.equal(cleared.shiftTier, 'cleared');
  assert.equal(cleared.shiftBonusStars, 10);

  const incident = performanceReview({ deaths: 5, friendlyFireDeaths: 0, shrines: 1, elapsedMs: 200_000 });
  assert.equal(incident.verdict, 'Incident Review Required');
  assert.equal(incident.shiftTier, 'incident');
  assert.equal(incident.shiftBonusStars, 0);

  const workshop = performanceReview({ deaths: 1, friendlyFireDeaths: 1, shrines: 5, elapsedMs: 20_000 });
  assert.equal(workshop.verdict, 'Referred to Smite-Control Workshop');
  assert.equal(workshop.shiftTier, 'workshop');
  assert.equal(workshop.shiftBonusStars, 0);

  // R2 (1.10×) Casual climb with First Clear (+25 fixed) + Shift Review (+15 scalable) + Deathless (+20 scalable) + Shrines (+6 scalable)
  const r2State = {
    ...emptyCareerState(),
    campaignClears: ['tutorial', 'mt-blunder'],
    claimedRanks: [1, 2],
    firstClearsPaid: ['tutorial', 'mt-blunder'],
  };
  const casualPayout = computeClimbStarPayout(
    r2State,
    winSnapshot({
      levelId: 'mt-wipeout', // First clear! (+25 fixed, NOT multiplied)
      deaths: 0, // +20 scalable
      shiftReviewStars: 15, // +15 scalable
      shrinesBuilt: 2, // +6 scalable
      modifiers: { extraDumb: true }, // Waiver Multiplier ×1.25
      synergiesCount: 2, // +8 scalable
      bestDevotionStreak: 5, // +10 scalable (if >= tier3)
    }),
  );
  // Base scalable = Summit (50) + Deathless (20) + Shift Review (15) + Shrines (6) + Flair (8) + Divine Flow (10) = 109
  // 1 waiver => Waiver Multiplier ×1.25 bonus = Math.round(109 * 0.25) = 27 => 136 scalable
  // First Clear = 25 fixed
  // Pay Grade ×1.10 bonus = Math.round(136 * 0.10) = 14
  const payLine = casualPayout.items.find((item) => item.label === 'Pay Grade ×1.10');
  assert.ok(payLine, 'should include Pay Grade ×1.10 line item');
  assert.equal(payLine.stars, Math.round(136 * 0.1));
  assert.equal(casualPayout.total, 136 + 25 + Math.round(136 * 0.1));

  // Official Sprint at R2 (1.10×): Bronze Medal (+15) + Silver Medal (+25) are FIXED, NOT multiplied.
  const sprintPayout = computeClimbStarPayout(
    r2State,
    winSnapshot({
      levelId: 'tutorial',
      deaths: 0, // +20 scalable
      mode: 'sprint',
      officialSprint: true,
      sprintMedal: 'silver', // Bronze (+15) + Silver (+25) fixed
      shrinesBuilt: 0,
    }),
  );
  // Scalable = Summit (25) + Deathless (20) = 45; Pay Grade ×1.10 bonus = Math.round(45 * 0.10) = 5
  // Fixed = Bronze (15) + Silver (25) = 40
  const sprintPayLine = sprintPayout.items.find((item) => item.label === 'Pay Grade ×1.10');
  assert.ok(sprintPayLine);
  assert.equal(sprintPayLine.stars, 5);
  assert.equal(sprintPayout.total, 45 + 40 + 5);
});

test('existing v2 save migration preserves cosmetics/stars/citations while starting cleanly at R0 and never backfilling campaignClears', () => {
  const legacyV2 = JSON.stringify({
    version: 2,
    v2Migrated: true,
    goldStars: 420,
    lifetimeStarsEarned: 880,
    ownedSkins: ['classic', 'tourist', 'wizard'],
    equippedSkin: 'wizard',
    ownedNimbusSkins: ['classic', 'ufo'],
    equippedNimbusSkin: 'ufo',
    unlockedCitations: ['foothills-graduate', 'blunder-survivor', 'osha-compliant'],
    mountainsCleared: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle'],
    firstClearsPaid: ['tutorial', 'mt-blunder'],
  });

  const migrated = parseCareerState(legacyV2);
  assert.equal(migrated.progressionMigrated, true);
  assert.equal(migrated.goldStars, 420);
  assert.equal(migrated.lifetimeStarsEarned, 880);
  assert.equal(migrated.equippedSkin, 'wizard');
  assert.equal(migrated.equippedNimbusSkin, 'ufo');
  assert.deepEqual(migrated.unlockedCitations, ['foothills-graduate', 'blunder-survivor', 'osha-compliant']);
  assert.deepEqual(migrated.mountainsCleared, ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle']);
  assert.deepEqual(migrated.campaignClears, []);
  assert.deepEqual(migrated.claimedRanks, []);
  assert.deepEqual(migrated.seenPowerHints, []);
  assert.equal(migrated.progressionUnlockedAll, false);
  assert.equal(computeCareerRank(migrated).rank, 0);

  // reconcileCareerFromRecords MUST NEVER backfill campaignClears from casualRecords or mountainsCleared!
  const reconciled = reconcileCareerFromRecords(
    migrated,
    {
      tutorial: { fewestDeaths: 0 },
      'mt-blunder': { fewestDeaths: 1 },
      'mt-wipeout': { fewestDeaths: 2 },
      'mt-sizzle': { fewestDeaths: 0 },
    },
    {
      tutorial: { medal: 'deity' },
      'mt-blunder': { medal: 'deity' },
      'mt-wipeout': { medal: 'deity' },
      'mt-sizzle': { medal: 'deity' },
    },
    ALL_LEVEL_IDS,
  );
  assert.deepEqual(reconciled.state.campaignClears, []);
  assert.deepEqual(reconciled.state.claimedRanks, []);
  assert.equal(computeCareerRank(reconciled.state).rank, 0);

  // Selection clamping: locked saved level & sprint clamp cleanly without overriding explicit URL params.
  assert.equal(defaultSelectedLevel({ tutorial: { fastestMs: 60_000, fewestDeaths: 0 } }, 'mt-sizzle', null, ['tutorial']), 'tutorial');
  assert.equal(defaultSelectedLevel({}, 'mt-sizzle', null, ['tutorial', 'mt-blunder']), 'mt-blunder');
  assert.equal(defaultSelectedLevel({}, 'mt-sizzle', 'mt-wipeout', ['tutorial']), 'mt-wipeout');
  assert.equal(defaultSelectedMode('sprint', null, false), 'casual');
  assert.equal(defaultSelectedMode('sprint', 'sprint', false), 'sprint');
});

test('UI gating: Title badge, locked mountains/powers/Sprint, Run Summary Promotion Stamp, Locker locks, Career Ladder, unlockAll & reset', async () => {
  const dom = installFakeDom();
  try {
    // Seed a migrated v2 save with owned Nimbus skin + locked persisted preferences.
    localStorage.setItem(
      CAREER_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        v2Migrated: true,
        goldStars: 300,
        ownedNimbusSkins: ['classic', 'donut'],
        equippedNimbusSkin: 'donut',
        mountainsCleared: ['tutorial', 'mt-blunder'],
      }),
    );
    localStorage.setItem(LAST_LEVEL_STORAGE_KEY, 'mt-sizzle');
    localStorage.setItem(LAST_MODE_STORAGE_KEY, 'sprint');
    localStorage.setItem(LOADOUTS_STORAGE_KEY, JSON.stringify({ tutorial: ['gust', 'nimbus', 'tether'] }));

    const { Pause } = await import('../src/ui/pause');
    const career = new CareerStore();
    assert.equal(career.rank.rank, 0);
    // Persisted immediately with progressionMigrated: true.
    assert.match(localStorage.getItem(CAREER_STORAGE_KEY) ?? '', /"progressionMigrated":true/);

    let started = 0;
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const container = new FakeElement('div');
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => { started++; },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      career,
    );

    // 1. Title HR Career ID badge displays R0.
    const titleBadge = byClass(container, 'title-rank-badge')!;
    assert.match(titleBadge.innerHTML, /RANK 0 · PROBATIONARY INTERN/);

    // 2. Open Pick a Mountain: clamped to tutorial + casual, loadout sanitized non-destructively.
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    assert.equal(byClass(container, 'pause-menu')!.dataset.mode, 'casual');
    assert.deepEqual(pause.getLoadout('tutorial'), ['gust', 'earth', 'boulder']);
    // Saved loadout in localStorage was NOT destructively deleted on read!
    assert.match(localStorage.getItem(LOADOUTS_STORAGE_KEY) ?? '', /nimbus/);

    // Compact HR rank pill shows R0.
    const rankPill = byClass(levels, 'levels-rank-pill')!;
    assert.match(rankPill.innerHTML, /R0/);
    assert.match(rankPill.innerHTML, /1\.00×/);

    // Locked Nimbus/Tether chips are disabled and clicking them is a no-op.
    const nimbusChip = byData(levels, 'loadoutPower', 'nimbus')!;
    const tetherChip = byData(levels, 'loadoutPower', 'tether')!;
    assert.equal(nimbusChip.disabled, true);
    assert.equal(tetherChip.disabled, true);
    assert.equal(nimbusChip.classList.contains('is-power-locked'), true);
    nimbusChip.trigger('click');
    assert.deepEqual(pause.getLoadout('tutorial'), ['gust', 'earth', 'boulder']);

    // Locked Sunset Sprint button cannot toggle.
    const sprintBtn = byData(levels, 'mode', 'sprint')!;
    assert.equal(sprintBtn.disabled, true);
    assert.equal(sprintBtn.classList.contains('is-locked'), true);
    sprintBtn.trigger('click');
    assert.equal(byClass(container, 'pause-menu')!.dataset.mode, 'casual');

    // Inspecting a locked mountain disables the primary Climb button and blocks launch.
    const blunderCard = byData(levels, 'levelId', 'mt-blunder')!;
    assert.equal(blunderCard.classList.contains('is-locked'), true);
    byData(levels, 'mountain', 'mt-blunder')!.trigger('click');
    const primaryBtn = byClass(levels, 'primary')!;
    assert.equal(primaryBtn.disabled, true);
    assert.match(primaryBtn.textContent, /Locked · Clear Sunny Foothills/);
    primaryBtn.trigger('click');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    assert.equal(started, 0);

    // 3. Run Summary Promotion Stamp & Next Case CTA after clearing Sunny Foothills.
    pause.recordClimb(true);
    const winRes = career.recordWin(winSnapshot({ levelId: 'tutorial', deaths: 0, shiftReviewStars: 15 }));
    pause.setLatestUnlocks(winRes.newlyUnlocked, winRes.payout, winRes.promotions);
    const summaryEl = byClass(container, 'run-summary')!;
    const promoBanner = byClass(summaryEl, 'summary-promotion')!;
    assert.ok(promoBanner, 'Promotion Stamp banner should render on Run Summary');
    assert.match(promoBanner.textContent, /HR PROMOTION APPROVED/);
    assert.match(promoBanner.textContent, /R0 → R1: Junior Watchman/);
    assert.match(promoBanner.textContent, /Case #002 Opened: Mt\. Blunder/);
    assert.match(promoBanner.textContent, /Sunset Sprint Unlocked: Sunny Foothills/);

    const nextCaseBtn = byText(byClass(container, 'summary-view')!, 'button', `Next Case: ${getLevel('mt-blunder')!.name}`);
    assert.ok(nextCaseBtn, 'Next Case button should be visible and labeled on unlock');
    assert.equal(nextCaseBtn.hidden, false);
    assert.equal(nextCaseBtn.classList.contains('primary'), false);

    // 4. Supply Locker: locked Nimbus/Tether sub-tabs disable Buy/Equip/Test while showing owned migrated skins,
    //    and Citations tab shows the 8-rank HR Career Ladder card.
    const { WardrobeView } = await import('../src/ui/wardrobe-view');
    const lockerRoot = new FakeElement('div');
    lockerRoot.className = 'wardrobe-view';
    let testedLocked = 0;
    const wardrobe = new WardrobeView(lockerRoot as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
      hasStage: () => true,
      onTestPowerSkin: () => { testedLocked++; },
    });
    wardrobe.show();
    byData(lockerRoot, 'lockerTab', 'powers')!.click();
    const nimbusTab = byData(lockerRoot, 'powerSubtab', 'nimbus')!;
    assert.equal(nimbusTab.classList.contains('is-power-locked'), true);
    nimbusTab.click();
    const lockBanner = byClass(lockerRoot, 'wardrobe-power-lock-banner')!;
    assert.equal(lockBanner.hidden, false);
    assert.match(lockBanner.textContent, /Equipment Not Yet Issued/);
    // Migrated owned Nimbus skin still displays OWNED badge.
    const donutCard = byData(lockerRoot, 'nimbusSkinId', 'donut')!;
    assert.equal(donutCard.classList.contains('is-equipped') || donutCard.classList.contains('is-owned'), true);
    // Buy, Equip, and Test Nimbus are all disabled while Nimbus is locked.
    byData(lockerRoot, 'nimbusSkinId', 'trampoline')!.click();
    const equipBtn = byClass(lockerRoot, 'wardrobe-equip-btn')!;
    const stageBtn = byClass(lockerRoot, 'wardrobe-stage-btn')!;
    assert.equal(equipBtn.disabled, true);
    assert.equal(equipBtn.textContent, 'Equipment Locked');
    assert.equal(stageBtn.disabled, true);
    stageBtn.click();
    assert.equal(testedLocked, 0);

    // Citations tab renders 8-step HR Career Ladder (R0–R7).
    byData(lockerRoot, 'lockerTab', 'citations')!.click();
    const ladder = byClass(lockerRoot, 'hr-career-ladder')!;
    assert.equal(ladder.hidden, false);
    assert.equal(ladder.dataset.currentRank, '1');
    assert.equal(allByClass(ladder, 'hr-ladder-step').length, HR_RANKS.length);
    wardrobe.close();

    // 5. Debug unlockAll() unlocks R9 + all content; reset() restores R0 and immediately re-clamps LevelsView.
    career.unlockAll();
    assert.equal(career.rank.rank, 9);
    assert.match(titleBadge.innerHTML, /RANK 9 · CHIEF MIRACLE OFFICER/);
    assert.equal(byData(levels, 'loadoutPower', 'tether')!.disabled, false);
    assert.equal(byData(levels, 'loadoutPower', 'chrono')!.disabled, false);

    // Select Mt. Sizzle + Sprint while unlocked, then reset career -> must immediately clamp to tutorial + casual!
    byData(levels, 'mountain', 'mt-sizzle')!.trigger('click');
    byData(levels, 'mode', 'sprint')!.trigger('click');
    assert.equal(byClass(container, 'pause-menu')!.dataset.mode, 'sprint');

    career.reset();
    assert.equal(career.rank.rank, 0);
    assert.match(titleBadge.innerHTML, /RANK 0 · PROBATIONARY INTERN/);
    assert.equal(byClass(container, 'pause-menu')!.dataset.mode, 'casual');
    const selectedAfterReset = allByClass(levels, 'level-card').find((c) => c.classList.contains('is-selected'));
    assert.equal(selectedAfterReset?.dataset.levelId, 'tutorial');
  } finally {
    dom.restore();
  }
});

test('one-time Nimbus and Tether HUD hints trigger once per unlocked power and persist seenPowerHints on cast or dismiss', () => {
  withFakeDom(() => {
    const career = new CareerStore();
    const copy: TutorialKeyCopy = {
      earth: 'Q',
      boulder: 'Space',
      earthMouse: 'Right-click',
      boulderMouse: '',
      nimbus: 'Q',
      nimbusMouse: ' or Right-click',
      tether: 'Space',
      tetherMouse: '',
      isTouch: false,
    };

    // Locked Nimbus does not trigger a hint.
    assert.equal(
      pickUnseenEquipmentHint(['gust', 'nimbus', 'earth'], (p) => career.isPowerUnlocked(p), career.value.seenPowerHints, 'casual', true),
      null,
    );

    // Unlock Nimbus (clear tutorial + mt-blunder).
    career.recordWin(winSnapshot({ levelId: 'tutorial' }));
    career.recordWin(winSnapshot({ levelId: 'mt-blunder' }));
    assert.equal(career.isPowerUnlocked('nimbus'), true);

    // Sprint & tainted runs do not show equipment hints.
    assert.equal(
      pickUnseenEquipmentHint(['gust', 'nimbus', 'earth'], (p) => career.isPowerUnlocked(p), career.value.seenPowerHints, 'sprint', true),
      null,
    );
    assert.equal(
      pickUnseenEquipmentHint(['gust', 'nimbus', 'earth'], (p) => career.isPowerUnlocked(p), career.value.seenPowerHints, 'casual', false),
      null,
    );

    const hintPower = pickUnseenEquipmentHint(
      ['gust', 'nimbus', 'earth'],
      (p) => career.isPowerUnlocked(p),
      career.value.seenPowerHints,
      'casual',
      true,
    );
    assert.equal(hintPower, 'nimbus');

    // Works even on Mt. Wipeout (which has no level tutorialSteps).
    const sim = new Sim({ levelId: 'mt-wipeout', seed: 7, loadout: ['gust', 'nimbus', 'earth'] });
    const tutorial = new TutorialState();
    tutorial.reset(sim, false, {
      equipmentHint: hintPower,
      onEquipmentHintDone: (power) => career.markPowerHintSeen(power),
    });

    const card = tutorial.update(sim, copy);
    assert.ok(card);
    assert.equal(card.title, EQUIPMENT_HINTS.nimbus.title);
    assert.equal(card.highlight, 'nimbus');
    assert.match(card.body, /\*\*Q or Right-click\*\*/);

    // Casting Nimbus marks seenPowerHints and flashes completion.
    tutorial.onEvents([{ type: 'nimbusSpawn', x: 100, y: 100 }], sim.now);
    assert.equal(career.hasSeenPowerHint('nimbus'), true);
    const doneCard = tutorial.update(sim, copy);
    assert.equal(doneCard?.kind, 'done');

    // Persisted across CareerStore reload and never triggers again.
    const reloaded = new CareerStore();
    assert.equal(reloaded.hasSeenPowerHint('nimbus'), true);
    assert.equal(
      pickUnseenEquipmentHint(['gust', 'nimbus', 'earth'], (p) => reloaded.isPowerUnlocked(p), reloaded.value.seenPowerHints, 'casual', true),
      null,
    );

    // Unlock Tether and verify dismissing the hint also marks it seen.
    reloaded.recordWin(winSnapshot({ levelId: 'mt-wipeout' }));
    const tetherSim = new Sim({ levelId: 'mt-sizzle', seed: 9, loadout: ['gust', 'tether', 'boulder'] });
    const tetherTutorial = new TutorialState();
    tetherTutorial.reset(tetherSim, false, {
      equipmentHint: pickUnseenEquipmentHint(
        tetherSim.loadout,
        (p) => reloaded.isPowerUnlocked(p),
        reloaded.value.seenPowerHints,
        'casual',
        true,
      ),
      onEquipmentHintDone: (power) => reloaded.markPowerHintSeen(power),
    });
    const tetherCard = tetherTutorial.update(tetherSim, copy);
    assert.equal(tetherCard?.title, EQUIPMENT_HINTS.tether.title);
    tetherTutorial.dismiss();
    assert.equal(reloaded.hasSeenPowerHint('tether'), true);
    assert.equal(tetherTutorial.update(tetherSim, copy), null);
  });
});

test('review-diff regressions: locked Challenges CTA, clearRecords rank sync, locked Locker preview anim gate, and CSS wrapping/hidden rules', async () => {
  const dom = installFakeDom();
  try {
    // 1. Seed R6 + all-Gold Sprint medals (R8), verify clearRecords drops Sprint rank cleanly on CareerStore & Title badge.
    localStorage.setItem(
      CAREER_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        v2Migrated: true,
        progressionMigrated: true,
        mirageRankMigrated: true,
        audacityRankMigrated: true,
        campaignClears: [...CAMPAIGN_ORDER],
        claimedRanks: [1, 2, 3, 4, 5, 6, 7, 8],
      }),
    );
    const { SPRINT_BESTS_KEY, courseRevision } = await import('../src/ui/run-records');
    localStorage.setItem(
      SPRINT_BESTS_KEY,
      JSON.stringify({
        tutorial: { fastestMs: 40_000, medal: 'gold', peakZeal: 1, featherLandings: 2 },
        'mt-blunder': { fastestMs: 120_000, medal: 'gold', peakZeal: 1, featherLandings: 2 },
        'mt-wipeout': { fastestMs: 120_000, medal: 'gold', peakZeal: 1, featherLandings: 2, courseRevision: courseRevision('mt-wipeout') },
        'mt-sizzle': { fastestMs: 120_000, medal: 'gold', peakZeal: 1, featherLandings: 2 },
        'mt-mirage': { fastestMs: 120_000, medal: 'gold', peakZeal: 1, featherLandings: 2 },
        'mt-audacity': { fastestMs: 70_000, medal: 'gold', peakZeal: 1, featherLandings: 2 },
      }),
    );

    const { Pause } = await import('../src/ui/pause');
    const career = new CareerStore();
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const container = new FakeElement('div');
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => {},
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      career,
    );

    const titleBadge = byClass(container, 'title-rank-badge')!;
    assert.equal(career.rank.rank, 8);
    assert.match(titleBadge.innerHTML, /RANK 8 · ARCHANGEL OF LOGISTICS/);

    pause.clearRecords();
    assert.equal(career.rank.rank, 6);
    assert.match(titleBadge.innerHTML, /RANK 6 · CELESTIAL EXECUTIVE/);

    // 2. Reset back to R0, inspect a locked mountain, open Challenges -> Start button must be disabled & labeled Locked.
    career.reset();
    byText(byClass(container, 'title-view')!, 'button', 'Start climb')!.trigger('click');
    const levels = byClass(container, 'levels-view')!;
    byData(levels, 'mountain', 'mt-blunder')!.trigger('click');
    byClass(levels, 'level-mod-btn')!.trigger('click');
    const challengeView = byClass(container, 'challenge-view')!;
    const challengeStart = byClass(challengeView, 'primary')!;
    assert.equal(challengeStart.disabled, true);
    assert.equal(challengeStart.classList.contains('is-locked'), true);
    assert.match(challengeStart.textContent, /Locked · Clear Sunny Foothills/);

    // 3. Switching to locked Nimbus or Tether sub-tab in Locker must never fire triggerAnim = true.
    const { WardrobeView } = await import('../src/ui/wardrobe-view');
    const lockerRoot = new FakeElement('div');
    lockerRoot.className = 'wardrobe-view';
    const nimbusAnims: boolean[] = [];
    const tetherAnims: boolean[] = [];
    const wardrobe = new WardrobeView(lockerRoot as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
      hasStage: () => true,
      onPreviewNimbusSkin: (id, trigger) => {
        if (id) nimbusAnims.push(Boolean(trigger));
      },
      onPreviewTetherSkin: (id, trigger) => {
        if (id) tetherAnims.push(Boolean(trigger));
      },
    });
    wardrobe.show();
    byData(lockerRoot, 'lockerTab', 'powers')!.click();
    byData(lockerRoot, 'powerSubtab', 'nimbus')!.click();
    byData(lockerRoot, 'powerSubtab', 'tether')!.click();
    assert.deepEqual(nimbusAnims, [false]);
    assert.deepEqual(tetherAnims, [false]);
    wardrobe.close();

    // 4. CSS guards: lock stamp wraps inside narrow cards, and flex/grid overlays honor [hidden].
    const levelsCss = readFileSync(new URL('../src/ui/levels.css', import.meta.url), 'utf8');
    const wardrobeCss = readFileSync(new URL('../src/ui/wardrobe.css', import.meta.url), 'utf8');
    assert.match(levelsCss, /\.level-lock-stamp\s*\{[^}]*white-space:\s*normal/);
    assert.match(levelsCss, /\.level-lock-stamp\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
    assert.match(levelsCss, /\.mode-lock-icon\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
    assert.match(levelsCss, /\.challenge-view\s+\.pause-action\.is-locked/);
    assert.match(wardrobeCss, /\.wardrobe-power-lock-banner\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
    assert.match(wardrobeCss, /\.hr-career-ladder\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
  } finally {
    dom.restore();
  }
});
