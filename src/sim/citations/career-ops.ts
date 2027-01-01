import { scopeToDayShift } from '../campaigns';
import { SKILL } from '../config';
import { countActiveModifiers, waiverStarMultiplier } from '../modifiers';
import { HR_RANKS, computeCareerRank, type HrRankDef } from '../progression';
import type { SimEvent } from '../sim';
import { appendStoryId, emptyStoryState, isStoryCaseId, type CareerStoryState } from '../story-state';
import { ALL_SYNERGY_KINDS } from '../synergies';
import {
  CITATION_BY_ID,
  DEATH_KINDS,
  MEDAL_ORDER,
  MOUNTAIN_CITATIONS,
  citationForLevel,
  medalAtLeast,
  medalRank,
} from './definitions';
import {
  CAREER_SCHEMA_VERSION,
  unique,
  type CareerState,
  type CareerUpdate,
  type ChronoSkinId,
  type CitationId,
  type ClimbStarPayout,
  type ClimbWinSnapshot,
  type ClimbWinUpdate,
  type GarySkinId,
  type PayoutLineItem,
  type PromotionEvent,
  type ShrineMonumentId,
  type SprintMedalTier,
  type SprintRecordsSnapshot,
} from './types';

const MEDAL_STARS: Record<SprintMedalTier, number> = {
  bronze: 15,
  silver: 25,
  gold: 40,
  deity: 65,
};
const MEDAL_LABELS: Record<SprintMedalTier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  deity: 'Deity',
};

const SUMMIT_BASE_STARS: Record<string, number> = {
  tutorial: 25,
  'mt-blunder': 40,
  'mt-wipeout': 50,
  'mt-sizzle': 60,
  'mt-mirage': 70,
  'mt-audacity': 85,
};
const FALLBACK_SUMMIT_STARS = 35;
const FIRST_CLEAR_BONUS = 25;
const DEATHLESS_BONUS = 20;
const REPEAT_SPRINT_BONUS = 10;
const SHRINE_STARS_EACH = 3;
const SHRINE_STARS_CAP = 15;
const FLAIR_STARS_EACH = 4;
const FLAIR_STARS_CAP = 24;
const DIVINE_FLOW_CLIMB_BONUS = 10;

export function emptyCareerState(): CareerState {
  return {
    schemaVersion: CAREER_SCHEMA_VERSION,
    version: 2,
    goldStars: 0,
    lifetimeStarsEarned: 0,
    incidents: [],
    ownedSkins: ['classic'],
    ownedPowerFx: ['classic'],
    ownedEarthSkins: ['classic'],
    ownedBoulderSkins: ['classic'],
    ownedNimbusSkins: ['classic'],
    ownedTetherSkins: ['classic'],
    ownedChronoSkins: ['classic'],
    ownedShrines: ['classic'],
    equippedSkin: 'classic',
    equippedPowerFx: 'classic',
    equippedEarthSkin: 'classic',
    equippedBoulderSkin: 'classic',
    equippedNimbusSkin: 'classic',
    equippedTetherSkin: 'classic',
    equippedChronoSkin: 'classic',
    equippedShrine: 'classic',
    shuffleUnlocked: false,
    unlockedCitations: [],
    unseenSkins: [],
    unseenChronoSkins: [],
    unseenShrines: [],
    unseenCitations: [],
    unseenLevels: [],
    unseenPowers: [],
    deathKindsSeen: [],
    synergiesSeen: [],
    mountainsCleared: [],
    campaignClears: [],
    claimedRanks: [],
    seenPowerHints: [],
    progressionUnlockedAll: false,
    progressionMigrated: true,
    mirageRankMigrated: true,
    audacityRankMigrated: true,
    chronoTrophyMigrated: true,
    storyMigrated: true,
    story: emptyStoryState(),
    firstClearsPaid: [],
    claimedMedalTiers: {},
    v2Migrated: true,
    totalDeaths: 0,
    friendlyFire: 0,
    deathsByKind: {},
    deathsByLevel: {},
    lastShift: null,
    totalShrines: 0,
    totalSynergies: 0,
    tetherSynergies: 0,
    volcanicSynergies: 0,
    totalClutchSaves: 0,
    totalFeatherLandings: 0,
    totalAlleyOops: 0,
    totalDivineFlowRuns: 0,
    waiverClears: 0,
    airMailLevels: [],
  };
}

function cloneClaimedMedals(medals: Record<string, SprintMedalTier[]>): Record<string, SprintMedalTier[]> {
  const copy: Record<string, SprintMedalTier[]> = {};
  for (const [levelId, tiers] of Object.entries(medals)) {
    copy[levelId] = [...tiers];
  }
  return copy;
}

function effectivePreClimbRank(
  state: Readonly<CareerState>,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): HrRankDef {
  const computed = computeCareerRank(state, sprintRecords, scopeToDayShift(allLevelIds));
  if (state.progressionUnlockedAll) return computed;
  // When a career has progressed through R4 via applyClimbWin, cap pre-climb pay-grade at the highest
  // already-claimed rank so a newly crossed R5–R8 promotion doesn't apply retroactively to the climb that earned it.
  if (computed.rank >= 5 && state.claimedRanks.includes(4)) {
    let held = 4;
    for (let r = 5; r <= computed.rank; r++) {
      if (state.claimedRanks.includes(r)) held = r;
      else break;
    }
    return HR_RANKS[held];
  }
  return computed;
}

function collectSequentialPromotions(
  state: CareerState,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
  markUnseen = false,
): { state: CareerState; promotions: PromotionEvent[] } {
  const reached = computeCareerRank(state, sprintRecords, scopeToDayShift(allLevelIds));
  const promotions: PromotionEvent[] = [];
  let addedStars = 0;
  const nextClaimedRanks = [...state.claimedRanks];
  const nextUnseenLevels = [...state.unseenLevels];
  const nextUnseenPowers = [...state.unseenPowers];

  for (let r = 1; r <= reached.rank; r++) {
    if (nextClaimedRanks.includes(r)) continue;
    const rankDef = HR_RANKS[r];
    if (!rankDef) continue;
    nextClaimedRanks.push(r);
    addedStars += rankDef.promoBonusStars;
    if (markUnseen && rankDef.unlocksLevelId && !nextUnseenLevels.includes(rankDef.unlocksLevelId)) {
      nextUnseenLevels.push(rankDef.unlocksLevelId);
    }
    if (markUnseen && rankDef.unlocksPower && !nextUnseenPowers.includes(rankDef.unlocksPower)) {
      nextUnseenPowers.push(rankDef.unlocksPower);
    }
    promotions.push({
      rank: rankDef,
      bonusStars: rankDef.promoBonusStars,
      unlockedLevelId: rankDef.unlocksLevelId,
      unlockedPower: rankDef.unlocksPower,
      unlockedSprintLevelId: rankDef.unlocksSprintLevelId,
    });
  }

  if (!promotions.length) return { state, promotions };
  nextClaimedRanks.sort((a, b) => a - b);
  return {
    state: {
      ...state,
      claimedRanks: nextClaimedRanks,
      unseenLevels: nextUnseenLevels,
      unseenPowers: nextUnseenPowers,
      goldStars: state.goldStars + addedStars,
      lifetimeStarsEarned: state.lifetimeStarsEarned + addedStars,
    },
    promotions,
  };
}

/** Pure itemized Gold Star payout calculation for a completed non-tainted climb. */
export function computeClimbStarPayout(
  state: Readonly<CareerState>,
  snapshot: ClimbWinSnapshot,
): ClimbStarPayout {
  const items: PayoutLineItem[] = [];
  const nextFirstClearsPaid = [...state.firstClearsPaid];
  const nextClaimedMedals = cloneClaimedMedals(state.claimedMedalTiers);
  const isCasual = (snapshot.mode ?? (snapshot.officialSprint ? 'sprint' : 'casual')) === 'casual';
  let scalableSubtotal = 0;

  const addScalable = (label: string, stars: number) => {
    if (stars <= 0) return;
    items.push({ label, stars });
    scalableSubtotal += stars;
  };

  const baseStars = SUMMIT_BASE_STARS[snapshot.levelId] ?? FALLBACK_SUMMIT_STARS;
  addScalable('Summit', baseStars);

  if (!nextFirstClearsPaid.includes(snapshot.levelId)) {
    items.push({ label: 'First Clear', stars: FIRST_CLEAR_BONUS });
    nextFirstClearsPaid.push(snapshot.levelId);
  }

  if (snapshot.deaths === 0) {
    addScalable('Deathless', DEATHLESS_BONUS);
  }

  if (snapshot.officialSprint) {
    const achievedMedal = snapshot.sprintMedal !== undefined
      ? snapshot.sprintMedal
      : (snapshot.sprintRecords[snapshot.levelId]?.medal ?? null);
    const rank = medalRank(achievedMedal);
    const claimed = nextClaimedMedals[snapshot.levelId] ?? [];
    let claimedAnyNew = false;
    if (rank >= 0) {
      for (let i = 0; i <= rank; i++) {
        const tier = MEDAL_ORDER[i];
        if (!claimed.includes(tier)) {
          claimed.push(tier);
          items.push({ label: `${MEDAL_LABELS[tier]} Medal`, stars: MEDAL_STARS[tier] });
          claimedAnyNew = true;
        }
      }
      nextClaimedMedals[snapshot.levelId] = claimed;
    }
    if (!claimedAnyNew) {
      addScalable('Sprint Finish', REPEAT_SPRINT_BONUS);
    }
  } else if (isCasual) {
    const shiftStars = Math.max(0, Math.floor(snapshot.shiftReviewStars ?? 0));
    if (shiftStars > 0) {
      addScalable('Shift Review', shiftStars);
    }
  }

  const shrinesStars = Math.min(
    SHRINE_STARS_CAP,
    Math.max(0, Math.floor(snapshot.shrinesBuilt ?? 0)) * SHRINE_STARS_EACH,
  );
  if (shrinesStars > 0) {
    addScalable('Shrines', shrinesStars);
  }

  const flairActions =
    Math.max(0, Math.floor(snapshot.synergiesCount ?? 0)) +
    Math.max(0, Math.floor(snapshot.clutchSavesCount ?? 0));
  const flairStars = Math.min(FLAIR_STARS_CAP, flairActions * FLAIR_STARS_EACH);
  if (flairStars > 0) {
    addScalable('Flair', flairStars);
  }

  if (snapshot.bestDevotionStreak >= SKILL.devotionTier3) {
    addScalable('Divine Flow', DIVINE_FLOW_CLIMB_BONUS);
  }

  if (isCasual && !snapshot.officialSprint) {
    const waiverCount = countActiveModifiers(snapshot.modifiers);
    if (waiverCount > 0) {
      const multiplier = waiverStarMultiplier(snapshot.modifiers);
      const waiverBonus = Math.round(scalableSubtotal * (multiplier - 1));
      if (waiverBonus > 0) {
        items.push({ label: `Waiver Multiplier ×${multiplier.toFixed(2)}`, stars: waiverBonus });
        scalableSubtotal += waiverBonus;
      }
    }
  }

  const preRank = effectivePreClimbRank(state, snapshot.sprintRecords, snapshot.allLevelIds);
  const payGradeMultiplier = preRank.payGradeMultiplier;
  if (payGradeMultiplier > 1) {
    const payGradeBonus = Math.round(scalableSubtotal * (payGradeMultiplier - 1));
    if (payGradeBonus > 0) {
      items.push({ label: `Pay Grade ×${payGradeMultiplier.toFixed(2)}`, stars: payGradeBonus });
    }
  }

  const total = items.reduce((sum, item) => sum + item.stars, 0);
  return { total, items, nextFirstClearsPaid, nextClaimedMedals };
}

function unlock(state: CareerState, ids: readonly CitationId[]): CareerUpdate {
  const newlyUnlocked = ids.filter((id, index) =>
    ids.indexOf(id) === index && !state.unlockedCitations.includes(id));
  if (!newlyUnlocked.length) return { state, newlyUnlocked: [] };

  let addedStars = 0;
  const newSkins: GarySkinId[] = [];
  const newChronoSkins: ChronoSkinId[] = [];
  const newShrines: ShrineMonumentId[] = [];
  for (const id of newlyUnlocked) {
    const citation = CITATION_BY_ID.get(id);
    if (!citation) continue;
    addedStars += citation.rewardStars;
    if (citation.trophyReward?.kind === 'skin') {
      newSkins.push(citation.trophyReward.id);
    } else if (citation.trophyReward?.kind === 'chrono') {
      newChronoSkins.push(citation.trophyReward.id);
    } else if (citation.trophyReward?.kind === 'shrine') {
      newShrines.push(citation.trophyReward.id);
    }
  }

  return {
    state: {
      ...state,
      goldStars: state.goldStars + addedStars,
      lifetimeStarsEarned: state.lifetimeStarsEarned + addedStars,
      unlockedCitations: [...state.unlockedCitations, ...newlyUnlocked],
      unseenCitations: unique([...state.unseenCitations, ...newlyUnlocked]),
      ownedSkins: newSkins.length ? unique([...state.ownedSkins, ...newSkins]) : state.ownedSkins,
      unseenSkins: newSkins.length ? unique([...state.unseenSkins, ...newSkins]) : state.unseenSkins,
      ownedChronoSkins: newChronoSkins.length ? unique([...state.ownedChronoSkins, ...newChronoSkins]) : state.ownedChronoSkins,
      unseenChronoSkins: newChronoSkins.length ? unique([...state.unseenChronoSkins, ...newChronoSkins]) : state.unseenChronoSkins,
      ownedShrines: newShrines.length ? unique([...state.ownedShrines, ...newShrines]) : state.ownedShrines,
      unseenShrines: newShrines.length ? unique([...state.unseenShrines, ...newShrines]) : state.unseenShrines,
    },
    newlyUnlocked,
  };
}

function sprintCitationCandidates(
  records: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): CitationId[] {
  const dayShiftIds = scopeToDayShift(allLevelIds);
  const candidates: CitationId[] = [];
  if (dayShiftIds.length > 0 && dayShiftIds.every((id) => medalAtLeast(records[id]?.medal, 'bronze'))) {
    candidates.push('bronze-sprinter');
  }
  if (dayShiftIds.length > 0 && dayShiftIds.every((id) => medalAtLeast(records[id]?.medal, 'gold'))) {
    candidates.push('gold-standard');
  }
  if (dayShiftIds.some((id) => records[id]?.medal === 'deity')) {
    candidates.push('silver-ascension');
  }
  if (dayShiftIds.length > 0 && dayShiftIds.every((id) => records[id]?.medal === 'deity')) {
    candidates.push('sunset-legend');
  }
  return candidates;
}

export function applyMidRunEvent(state: CareerState, event: SimEvent, levelId?: string): CareerUpdate {
  let next = state;
  const candidates: CitationId[] = [];

  switch (event.type) {
    case 'death': {
      const deathKindsSeen = state.deathKindsSeen.includes(event.kind)
        ? state.deathKindsSeen
        : [...state.deathKindsSeen, event.kind];
      const totalDeaths = state.totalDeaths + 1;
      next = {
        ...next, deathKindsSeen, totalDeaths,
        friendlyFire: state.friendlyFire + Number(event.cause.endsWith('(That was you.)')),
        deathsByKind: { ...state.deathsByKind, [event.kind]: (state.deathsByKind[event.kind] ?? 0) + 1 },
        deathsByLevel: levelId
          ? { ...state.deathsByLevel, [levelId]: (state.deathsByLevel[levelId] ?? 0) + 1 }
          : state.deathsByLevel,
      };
      if (deathKindsSeen.length >= 7) candidates.push('hr-incident-report');
      if (deathKindsSeen.length >= DEATH_KINDS.length) candidates.push('full-medical-chart');
      if (totalDeaths >= 50) candidates.push('frequent-flyer');
      break;
    }
    case 'synergy': {
      const synergiesSeen = state.synergiesSeen.includes(event.kind)
        ? state.synergiesSeen
        : [...state.synergiesSeen, event.kind];
      const totalSynergies = state.totalSynergies + 1;
      const tetherSynergies =
        event.kind === 'slingshot' || event.kind === 'trapeze'
          ? state.tetherSynergies + 1
          : state.tetherSynergies;
      const volcanicSynergies =
        event.kind === 'meteorCatch' || event.kind === 'jawbreaker'
          ? state.volcanicSynergies + 1
          : state.volcanicSynergies;
      next = { ...next, synergiesSeen, totalSynergies, tetherSynergies, volcanicSynergies };
      if (synergiesSeen.length >= 4) candidates.push('field-scientist');
      if (synergiesSeen.length >= ALL_SYNERGY_KINDS.length) candidates.push('mad-scientist');
      if (totalSynergies >= 30) candidates.push('combo-artist');
      if (tetherSynergies >= 10) candidates.push('slingshot-ace');
      if (volcanicSynergies >= 6) candidates.push('thermal-specialist');
      if ((['paperJam', 'expressMail', 'haloHop', 'sunscreen'] as const).every((k) => synergiesSeen.includes(k))) {
        candidates.push('executive-clearance');
      }
      break;
    }
    case 'devotion': {
      if (event.tier === 3 && event.streak === SKILL.devotionTier3) {
        const totalDivineFlowRuns = state.totalDivineFlowRuns + 1;
        next = { ...next, totalDivineFlowRuns };
        if (totalDivineFlowRuns >= 5) candidates.push('in-the-zone');
      }
      break;
    }
    case 'clutchSave': {
      const totalClutchSaves = state.totalClutchSaves + 1;
      next = { ...next, totalClutchSaves };
      if (totalClutchSaves >= 15) candidates.push('close-call');
      break;
    }
    case 'featherLanding': {
      const totalFeatherLandings = state.totalFeatherLandings + 1;
      next = { ...next, totalFeatherLandings };
      if (totalFeatherLandings >= 15) candidates.push('smooth-operator');
      break;
    }
    case 'alleyOop': {
      const totalAlleyOops = state.totalAlleyOops + 1;
      next = { ...next, totalAlleyOops };
      if (totalAlleyOops >= 20) candidates.push('alley-oop-ace');
      break;
    }
    case 'shrine': {
      const totalShrines = state.totalShrines + 1;
      next = { ...next, totalShrines };
      if (totalShrines >= 60) candidates.push('shrine-architect');
      break;
    }
  }

  return unlock(next, candidates);
}

export function applyClimbWin(state: CareerState, summary: ClimbWinSnapshot): ClimbWinUpdate {
  const payout = computeClimbStarPayout(state, summary);
  const isCasualClear = (summary.mode ?? (summary.officialSprint ? 'sprint' : 'casual')) === 'casual';
  const isCampaignLevel = isStoryCaseId(summary.levelId);
  const isFirstCampaignClear = isCasualClear && isCampaignLevel && !state.campaignClears.includes(summary.levelId);

  const mountainsCleared = state.mountainsCleared.includes(summary.levelId)
    ? state.mountainsCleared
    : [...state.mountainsCleared, summary.levelId];

  const campaignClears =
    isCasualClear && !state.campaignClears.includes(summary.levelId)
      ? [...state.campaignClears, summary.levelId]
      : state.campaignClears;

  const nextStory: CareerStoryState = isFirstCampaignClear
    ? {
        ...state.story,
        enteredCases: appendStoryId(state.story.enteredCases, summary.levelId),
        pendingArrivals: appendStoryId(state.story.pendingArrivals, summary.levelId),
      }
    : state.story;

  const hasWaiverOrOfficial = Boolean(
    summary.officialSprint || countActiveModifiers(summary.modifiers) > 0,
  );
  const waiverClears = hasWaiverOrOfficial ? state.waiverClears + 1 : state.waiverClears;

  const isAirMailLoadout =
    summary.loadout.includes('gust') &&
    summary.loadout.includes('nimbus') &&
    summary.loadout.includes('boulder') &&
    !summary.loadout.includes('earth');
  const airMailLevels = isAirMailLoadout && !state.airMailLevels.includes(summary.levelId)
    ? [...state.airMailLevels, summary.levelId]
    : state.airMailLevels;

  const totalDivineFlowRuns =
    !summary.divineFlowRecordedMidRun && summary.bestDevotionStreak >= SKILL.devotionTier3
      ? state.totalDivineFlowRuns + 1
      : state.totalDivineFlowRuns;

  const next: CareerState = {
    ...state,
    lastShift: { levelId: summary.levelId, deaths: summary.deaths, stars: payout.total },
    goldStars: state.goldStars + payout.total,
    lifetimeStarsEarned: state.lifetimeStarsEarned + payout.total,
    mountainsCleared,
    campaignClears,
    story: nextStory,
    firstClearsPaid: payout.nextFirstClearsPaid,
    claimedMedalTiers: payout.nextClaimedMedals,
    waiverClears,
    airMailLevels,
    totalDivineFlowRuns,
  };

  const candidates: CitationId[] = [];
  const mountainCitation = citationForLevel(summary.levelId);
  if (mountainCitation) candidates.push(mountainCitation.id);
  if (summary.deaths === 0) candidates.push('osha-compliant');
  if (waiverClears >= 3) candidates.push('waiver-signed');
  if (totalDivineFlowRuns >= 5) candidates.push('in-the-zone');
  if (airMailLevels.length >= 2) candidates.push('air-mail');
  candidates.push(...sprintCitationCandidates(summary.sprintRecords, summary.allLevelIds));

  const updated = unlock(next, candidates);
  const promoted = collectSequentialPromotions(updated.state, summary.sprintRecords, summary.allLevelIds, true);
  return {
    state: promoted.state,
    newlyUnlocked: updated.newlyUnlocked,
    payout,
    promotions: promoted.promotions,
    isFirstCampaignClear,
  };
}

export function reconcileCareerFromRecords(
  state: CareerState,
  casualRecords: Record<string, { fewestDeaths: number }>,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): CareerUpdate {
  const cleared = unique([
    ...state.mountainsCleared,
    ...Object.keys(casualRecords),
    ...Object.keys(sprintRecords),
  ]);

  let retroStars = 0;
  const nextFirstClearsPaid = [...state.firstClearsPaid];
  for (const levelId of cleared) {
    if (!nextFirstClearsPaid.includes(levelId)) {
      retroStars += FIRST_CLEAR_BONUS;
      nextFirstClearsPaid.push(levelId);
    }
  }

  const nextClaimedMedals = cloneClaimedMedals(state.claimedMedalTiers);
  for (const [levelId, record] of Object.entries(sprintRecords)) {
    const rank = medalRank(record.medal);
    if (rank < 0) continue;
    const claimed = nextClaimedMedals[levelId] ?? [];
    for (let i = 0; i <= rank; i++) {
      const tier = MEDAL_ORDER[i];
      if (!claimed.includes(tier)) {
        claimed.push(tier);
        retroStars += MEDAL_STARS[tier];
      }
    }
    nextClaimedMedals[levelId] = claimed;
  }

  const sprintCount = Object.keys(sprintRecords).length;
  const waiverClears = Math.max(state.waiverClears, sprintCount);

  const next: CareerState = {
    ...state,
    goldStars: state.goldStars + retroStars,
    lifetimeStarsEarned: state.lifetimeStarsEarned + retroStars,
    mountainsCleared: cleared,
    firstClearsPaid: nextFirstClearsPaid,
    claimedMedalTiers: nextClaimedMedals,
    waiverClears,
  };

  const candidates: CitationId[] = [];
  for (const citation of MOUNTAIN_CITATIONS) {
    if (cleared.includes(citation.levelId)) candidates.push(citation.id);
  }
  const hasSprintRecord = sprintCount > 0;
  if (Object.values(casualRecords).some((record) => record.fewestDeaths === 0) || hasSprintRecord) {
    candidates.push('osha-compliant');
  }
  if (waiverClears >= 3) candidates.push('waiver-signed');
  candidates.push(...sprintCitationCandidates(sprintRecords, allLevelIds));

  const updated = unlock(next, candidates);
  // Strictly sequential: never backfills campaignClears, and only promotes R5–R7 if R4 is already cleared.
  const promoted = collectSequentialPromotions(updated.state, sprintRecords, allLevelIds);
  return { state: promoted.state, newlyUnlocked: updated.newlyUnlocked };
}
