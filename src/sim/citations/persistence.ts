import { LEVELS } from '../level';
import { ALL_SPOT_POWERS } from '../powers';
import { HR_RANKS } from '../progression';
import { parseStoryState } from '../story-state';
import { ALL_SYNERGY_KINDS } from '../synergies';
import { emptyCareerState } from './career-ops';
import {
  ALL_BOULDER_SKIN_IDS,
  ALL_CHRONO_SKIN_IDS,
  ALL_EARTH_SKIN_IDS,
  ALL_NIMBUS_SKIN_IDS,
  ALL_POWER_FX_IDS,
  ALL_SHRINE_IDS,
  ALL_SKIN_IDS,
  ALL_TETHER_SKIN_IDS,
  isBoulderSkinUnlocked,
  isChronoSkinUnlocked,
  isEarthSkinUnlocked,
  isNimbusSkinUnlocked,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
  isTetherSkinUnlocked,
  unlockedSkinIds,
} from './catalog';
import { ALL_CITATION_IDS, CITATION_BY_ID, DEATH_KINDS, MEDAL_ORDER } from './definitions';
import {
  CAREER_SCHEMA_VERSION,
  INCIDENT_IDS,
  unique,
  type CareerState,
  type ChronoSkinId,
  type CitationId,
  type GarySkinId,
  type PowerFxId,
  type ShrineMonumentId,
  type SprintMedalTier,
} from './types';

// In v1, these 10 Citations directly unlocked skins; keep those skins owned on v1 → v2 migration.
const LEGACY_V1_CITATION_SKIN: Partial<Record<CitationId, GarySkinId>> = {
  'foothills-graduate': 'tourist',
  'blunder-survivor': 'beekeeper',
  'wipeout-legend': 'skipro',
  'hr-incident-report': 'crashtest',
  'field-scientist': 'tinfoil',
  'osha-compliant': 'safety',
  'in-the-zone': 'wizard',
  'air-mail': 'cloudhopper',
  'waiver-signed': 'stunt',
  'sunset-legend': 'deity',
};

function validIds<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return unique(value.filter((entry): entry is T => typeof entry === 'string' && allowed.includes(entry as T)));
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function validRankNumbers(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const maxRank = HR_RANKS.length - 1;
  return unique(
    value
      .filter((entry): entry is number => typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= maxRank),
  ).sort((a, b) => a - b);
}

function parseClaimedMedals(
  value: unknown,
  allowedLevels: readonly string[],
): Record<string, SprintMedalTier[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, SprintMedalTier[]> = {};
  for (const [levelId, tiers] of Object.entries(value as Record<string, unknown>)) {
    if (!allowedLevels.includes(levelId)) continue;
    const valid = validIds(tiers, MEDAL_ORDER);
    if (valid.length) result[levelId] = valid;
  }
  return result;
}

function parseCounts(counts: Partial<Record<string, number>> | undefined, keys: readonly string[]) {
  return Object.fromEntries(keys.flatMap(key => {
    const count = nonNegInt(counts?.[key]);
    return count ? [[key, count]] : [];
  }));
}

function hasPersistedShape(saved: Record<string, unknown>, templateObj: Record<string, unknown>): boolean {
  for (const key of Object.keys(templateObj)) {
    if (!(key in saved)) return false;
    const template = templateObj[key];
    const value = saved[key];
    if (template === null) {
      if (value !== null && (typeof value !== 'object' || Array.isArray(value))) return false;
    } else if (Array.isArray(template)) {
      if (!Array.isArray(value)) return false;
    } else if (typeof template === 'object') {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    } else if (typeof value !== typeof template) {
      return false;
    }
  }
  return true;
}

function hasPersistedCareerShape(saved: Record<string, unknown>, empty: CareerState): boolean {
  if (!hasPersistedShape(saved, empty as unknown as Record<string, unknown>)) return false;
  return hasPersistedShape(
    saved.story as Record<string, unknown>,
    empty.story as unknown as Record<string, unknown>,
  );
}

export function parseCareerStateWithMeta(
  raw: string | null,
): { state: CareerState; migrated: boolean } {
  const empty = emptyCareerState();
  if (raw === null) return { state: empty, migrated: false };
  try {
    const parsedJson = JSON.parse(raw) as unknown;
    if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
      return { state: empty, migrated: true };
    }
    const saved = parsedJson as Partial<CareerState> & { version?: number };
    const isFutureSchema =
      typeof saved.schemaVersion === 'number' &&
      Number.isFinite(saved.schemaVersion) &&
      saved.schemaVersion > CAREER_SCHEMA_VERSION;
    let migrated =
      typeof saved.schemaVersion !== 'number' ||
      !Number.isFinite(saved.schemaVersion) ||
      saved.schemaVersion < CAREER_SCHEMA_VERSION;
    if (!isFutureSchema && !hasPersistedCareerShape(parsedJson as Record<string, unknown>, empty)) {
      migrated = true;
    }

    const mountainIds = LEVELS.map((level) => level.id);
    const unlockedCitations = validIds(saved.unlockedCitations, ALL_CITATION_IDS);
    const deathKindsSeen = validIds(saved.deathKindsSeen, DEATH_KINDS);
    const synergiesSeen = validIds(saved.synergiesSeen, ALL_SYNERGY_KINDS);
    const mountainsCleared = validIds(saved.mountainsCleared, mountainIds);

    const isV2 = saved.version === 2 && saved.v2Migrated === true;
    const isProgressionMigrated = saved.progressionMigrated === true;
    const isMirageRankMigrated = saved.mirageRankMigrated === true;
    const isAudacityRankMigrated = saved.audacityRankMigrated === true;
    const isChronoTrophyMigrated = saved.chronoTrophyMigrated === true;
    const isStoryMigrated = saved.storyMigrated === true;
    if (
      !isFutureSchema &&
      (!isV2 ||
        !isProgressionMigrated ||
        !isMirageRankMigrated ||
        !isAudacityRankMigrated ||
        !isChronoTrophyMigrated ||
        !isStoryMigrated)
    ) {
      migrated = true;
    }
    // Existing saves start cleanly at R0 so players experience the full unlock arc & promotion bonuses fresh.
    // Already-migrated saves keep campaignClears intact and remap legacy prestige ranks cleanly across Case #005 & #006.
    const campaignClears = isProgressionMigrated ? validIds(saved.campaignClears, mountainIds) : [];
    const story = parseStoryState(saved.story, campaignClears, isStoryMigrated);
    const rawClaimedRanks = isProgressionMigrated ? validRankNumbers(saved.claimedRanks) : [];
    const afterMirage =
      isProgressionMigrated && !isMirageRankMigrated
        ? unique(rawClaimedRanks.map((r) => (r >= 5 && r <= 7 ? r + 1 : r))).sort((a, b) => a - b)
        : rawClaimedRanks;
    const claimedRanks =
      isProgressionMigrated && !isAudacityRankMigrated
        ? unique(afterMirage.map((r) => (r >= 6 && r <= 8 ? r + 1 : r))).sort((a, b) => a - b)
        : afterMirage;
    const seenPowerHints = isProgressionMigrated ? validIds(saved.seenPowerHints, ALL_SPOT_POWERS) : [];
    const progressionUnlockedAll = isProgressionMigrated && saved.progressionUnlockedAll === true;

    // Collect owned items: always start with defaults + trophy rewards for unlocked Citations.
    const ownedSkinsList: GarySkinId[] = ['classic', ...validIds(saved.ownedSkins, ALL_SKIN_IDS)];
    const ownedPowerFxList: PowerFxId[] = ['classic', ...validIds(saved.ownedPowerFx, ALL_POWER_FX_IDS)];
    const ownedChronoSkinsList: ChronoSkinId[] = ['classic', ...validIds(saved.ownedChronoSkins, ALL_CHRONO_SKIN_IDS)];
    const ownedShrinesList: ShrineMonumentId[] = ['classic', ...validIds(saved.ownedShrines, ALL_SHRINE_IDS)];

    for (const id of unlockedCitations) {
      const citation = CITATION_BY_ID.get(id);
      if (citation?.trophyReward?.kind === 'skin') ownedSkinsList.push(citation.trophyReward.id);
      if (citation?.trophyReward?.kind === 'chrono') ownedChronoSkinsList.push(citation.trophyReward.id);
      if (citation?.trophyReward?.kind === 'shrine') ownedShrinesList.push(citation.trophyReward.id);
      if (!isV2) {
        const legacySkin = LEGACY_V1_CITATION_SKIN[id];
        if (legacySkin) ownedSkinsList.push(legacySkin);
      }
    }
    // Grandfather heaven-hr Chrono trophy for saves that earned mirage-survivor before it moved to audacity-survivor.
    if (!isChronoTrophyMigrated && unlockedCitations.includes('mirage-survivor')) {
      ownedChronoSkinsList.push('heaven-hr');
    }

    const incidents = validIds(saved.incidents, INCIDENT_IDS);
    if (incidents.length === INCIDENT_IDS.length) ownedSkinsList.push('marmot');
    const ownedSkins = unique(ownedSkinsList);
    const ownedPowerFx = unique(ownedPowerFxList);
    const ownedEarthSkins = unique(['classic' as const, ...validIds(saved.ownedEarthSkins, ALL_EARTH_SKIN_IDS)]);
    const ownedBoulderSkins = unique(['classic' as const, ...validIds(saved.ownedBoulderSkins, ALL_BOULDER_SKIN_IDS)]);
    const ownedNimbusSkins = unique(['classic' as const, ...validIds(saved.ownedNimbusSkins, ALL_NIMBUS_SKIN_IDS)]);
    const ownedTetherSkins = unique(['classic' as const, ...validIds(saved.ownedTetherSkins, ALL_TETHER_SKIN_IDS)]);
    const ownedChronoSkins = unique(ownedChronoSkinsList);
    const ownedShrines = unique(ownedShrinesList);

    let goldStars = nonNegInt(saved.goldStars, 0);
    let lifetimeStarsEarned = nonNegInt(saved.lifetimeStarsEarned, goldStars);
    if (!isV2) {
      let retroCitationStars = 0;
      for (const id of unlockedCitations) {
        retroCitationStars += CITATION_BY_ID.get(id)?.rewardStars ?? 0;
      }
      goldStars += retroCitationStars;
      lifetimeStarsEarned = Math.max(lifetimeStarsEarned, goldStars);
    }

    const candidate: CareerState = {
      ...empty,
      schemaVersion: CAREER_SCHEMA_VERSION,
      version: 2,
      v2Migrated: true,
      goldStars,
      lifetimeStarsEarned: Math.max(lifetimeStarsEarned, goldStars),
      incidents,
      ownedSkins,
      ownedPowerFx,
      ownedEarthSkins,
      ownedBoulderSkins,
      ownedNimbusSkins,
      ownedTetherSkins,
      ownedChronoSkins,
      ownedShrines,
      unlockedCitations,
      deathKindsSeen,
      synergiesSeen,
      mountainsCleared,
      campaignClears,
      claimedRanks,
      seenPowerHints,
      progressionUnlockedAll,
      progressionMigrated: true,
      mirageRankMigrated: true,
      audacityRankMigrated: true,
      chronoTrophyMigrated: true,
      storyMigrated: true,
      story,
      firstClearsPaid: validIds(saved.firstClearsPaid, mountainIds),
      claimedMedalTiers: parseClaimedMedals(saved.claimedMedalTiers, mountainIds),
      friendlyFire: nonNegInt(saved.friendlyFire),
      deathsByKind: parseCounts(saved.deathsByKind, DEATH_KINDS),
      deathsByLevel: parseCounts(saved.deathsByLevel, mountainIds),
      lastShift: saved.lastShift && mountainIds.includes(saved.lastShift.levelId)
        ? { levelId: saved.lastShift.levelId, deaths: nonNegInt(saved.lastShift.deaths), stars: nonNegInt(saved.lastShift.stars) }
        : null,
      totalDeaths: Math.max(nonNegInt(saved.totalDeaths, 0), deathKindsSeen.length),
      totalShrines: nonNegInt(saved.totalShrines, 0),
      totalSynergies: Math.max(nonNegInt(saved.totalSynergies, 0), synergiesSeen.length),
      tetherSynergies: nonNegInt(saved.tetherSynergies, 0),
      volcanicSynergies: nonNegInt(saved.volcanicSynergies, 0),
      totalClutchSaves: nonNegInt(saved.totalClutchSaves, 0),
      totalFeatherLandings: nonNegInt(saved.totalFeatherLandings, 0),
      totalAlleyOops: nonNegInt(saved.totalAlleyOops, 0),
      totalDivineFlowRuns: nonNegInt(saved.totalDivineFlowRuns, 0),
      waiverClears: nonNegInt(saved.waiverClears, 0),
      airMailLevels: validIds(saved.airMailLevels, mountainIds),
      unseenSkins: validIds(saved.unseenSkins, ALL_SKIN_IDS).filter((id) => ownedSkins.includes(id)),
      unseenChronoSkins: validIds(saved.unseenChronoSkins, ALL_CHRONO_SKIN_IDS).filter((id) => ownedChronoSkins.includes(id)),
      unseenShrines: validIds(saved.unseenShrines, ALL_SHRINE_IDS).filter((id) => ownedShrines.includes(id)),
      unseenCitations: validIds(saved.unseenCitations, ALL_CITATION_IDS).filter((id) => unlockedCitations.includes(id)),
      unseenLevels: validIds(saved.unseenLevels, mountainIds),
      unseenPowers: validIds(saved.unseenPowers, ALL_SPOT_POWERS),
    };

    const equippedSkin = validIds([saved.equippedSkin], ALL_SKIN_IDS)[0];
    candidate.equippedSkin = equippedSkin && isSkinUnlocked(candidate, equippedSkin) ? equippedSkin : 'classic';
    const equippedPowerFx = validIds([saved.equippedPowerFx], ALL_POWER_FX_IDS)[0];
    candidate.equippedPowerFx = equippedPowerFx && isPowerFxUnlocked(candidate, equippedPowerFx) ? equippedPowerFx : 'classic';
    const equippedEarthSkin = validIds([saved.equippedEarthSkin], ALL_EARTH_SKIN_IDS)[0];
    candidate.equippedEarthSkin =
      equippedEarthSkin && isEarthSkinUnlocked(candidate, equippedEarthSkin) ? equippedEarthSkin : 'classic';
    const equippedBoulderSkin = validIds([saved.equippedBoulderSkin], ALL_BOULDER_SKIN_IDS)[0];
    candidate.equippedBoulderSkin =
      equippedBoulderSkin && isBoulderSkinUnlocked(candidate, equippedBoulderSkin) ? equippedBoulderSkin : 'classic';
    const equippedNimbusSkin = validIds([saved.equippedNimbusSkin], ALL_NIMBUS_SKIN_IDS)[0];
    candidate.equippedNimbusSkin =
      equippedNimbusSkin && isNimbusSkinUnlocked(candidate, equippedNimbusSkin) ? equippedNimbusSkin : 'classic';
    const equippedTetherSkin = validIds([saved.equippedTetherSkin], ALL_TETHER_SKIN_IDS)[0];
    candidate.equippedTetherSkin =
      equippedTetherSkin && isTetherSkinUnlocked(candidate, equippedTetherSkin) ? equippedTetherSkin : 'classic';
    const equippedChronoSkin = validIds([saved.equippedChronoSkin], ALL_CHRONO_SKIN_IDS)[0];
    candidate.equippedChronoSkin =
      equippedChronoSkin && isChronoSkinUnlocked(candidate, equippedChronoSkin) ? equippedChronoSkin : 'classic';
    const equippedShrine = validIds([saved.equippedShrine], ALL_SHRINE_IDS)[0];
    candidate.equippedShrine = equippedShrine && isShrineUnlocked(candidate, equippedShrine) ? equippedShrine : 'classic';
    candidate.shuffleUnlocked = saved.shuffleUnlocked === true && unlockedSkinIds(candidate).length >= 2;
    return { state: candidate, migrated };
  } catch {
    return { state: empty, migrated: true };
  }
}

export function parseCareerState(raw: string | null): CareerState {
  return parseCareerStateWithMeta(raw).state;
}
