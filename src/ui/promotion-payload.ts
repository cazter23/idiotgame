import type { PromotionEvent } from '../sim/citations';
import { getLevel, type LevelEntry } from '../sim/level';
import type { SpotPowerKind } from '../sim/powers';
import { HR_RANKS, type HrRankDef } from '../sim/progression';

export type CeremonyVariant = 'standard' | 'mountain-only' | 'equipment-only' | 'audacity';

export type CeremonyPreviewPreset = 'blunder' | 'wipeout' | 'sizzle' | 'mirage' | 'audacity' | 'multi';

export interface CeremonyPayload {
  readonly variant: CeremonyVariant;
  readonly promotions: readonly PromotionEvent[];
  readonly fromRank: HrRankDef;
  readonly toRank: HrRankDef;
  readonly totalBonusStars: number;
  readonly unlockedLevels: readonly LevelEntry[];
  readonly heroLevel: LevelEntry | null;
  readonly unlockedPowers: readonly SpotPowerKind[];
  readonly heroPower: SpotPowerKind | null;
  readonly unlockedSprintLevels: readonly LevelEntry[];
  readonly preview: boolean;
}

/**
 * Pure extractor turning earned PromotionEvents into a ceremony payload.
 * Returns null for empty arrays or promotions that unlock neither a campaign mountain nor a power
 * (so repeat victories and rank-only / sprint-only promotions never replay the full ceremony).
 */
export function buildCeremonyPayload(
  promotions: readonly PromotionEvent[],
  opts: { preview?: boolean } = {},
): CeremonyPayload | null {
  if (!promotions.length) return null;

  const unlockedLevelIds: string[] = [];
  const unlockedPowers: SpotPowerKind[] = [];
  const unlockedSprintIds: string[] = [];

  for (const promo of promotions) {
    if (promo.unlockedLevelId && !unlockedLevelIds.includes(promo.unlockedLevelId)) {
      unlockedLevelIds.push(promo.unlockedLevelId);
    }
    if (promo.unlockedPower && !unlockedPowers.includes(promo.unlockedPower)) {
      unlockedPowers.push(promo.unlockedPower);
    }
    if (promo.unlockedSprintLevelId && !unlockedSprintIds.includes(promo.unlockedSprintLevelId)) {
      unlockedSprintIds.push(promo.unlockedSprintLevelId);
    }
  }

  const unlockedLevels = unlockedLevelIds
    .map((id) => getLevel(id))
    .filter((entry): entry is LevelEntry => Boolean(entry));
  const unlockedSprintLevels = unlockedSprintIds
    .map((id) => getLevel(id))
    .filter((entry): entry is LevelEntry => Boolean(entry));

  if (unlockedLevels.length === 0 && unlockedPowers.length === 0) {
    return null;
  }

  const first = promotions[0];
  const last = promotions[promotions.length - 1];
  const fromRank = HR_RANKS[Math.max(0, first.rank.rank - 1)] ?? HR_RANKS[0];
  const toRank = last.rank;
  const totalBonusStars = promotions.reduce((sum, p) => sum + p.bonusStars, 0);

  const isAudacity = unlockedLevels.some((lvl) => lvl.id === 'mt-audacity');
  const heroLevel = isAudacity
    ? (unlockedLevels.find((lvl) => lvl.id === 'mt-audacity') ?? unlockedLevels[unlockedLevels.length - 1])
    : (unlockedLevels[unlockedLevels.length - 1] ?? null);
  const heroPower = unlockedPowers[unlockedPowers.length - 1] ?? null;

  const variant: CeremonyVariant = isAudacity
    ? 'audacity'
    : heroLevel && heroPower
      ? 'standard'
      : heroLevel
        ? 'mountain-only'
        : 'equipment-only';

  return {
    variant,
    promotions: [...promotions],
    fromRank,
    toRank,
    totalBonusStars,
    unlockedLevels,
    heroLevel,
    unlockedPowers,
    heroPower,
    unlockedSprintLevels,
    preview: Boolean(opts.preview),
  };
}

/** Synthesize preview PromotionEvent[] directly from HR_RANKS (never modifies saved career state). */
export function buildPreviewPromotions(preset: CeremonyPreviewPreset): PromotionEvent[] {
  const toEvent = (rankDef: HrRankDef): PromotionEvent => ({
    rank: rankDef,
    bonusStars: rankDef.promoBonusStars,
    unlockedLevelId: rankDef.unlocksLevelId,
    unlockedPower: rankDef.unlocksPower,
    unlockedSprintLevelId: rankDef.unlocksSprintLevelId,
  });

  if (preset === 'multi') {
    const r1 = HR_RANKS.find((r) => r.unlocksLevelId === 'mt-blunder');
    const r2 = HR_RANKS.find((r) => r.unlocksLevelId === 'mt-wipeout');
    return [r1, r2].filter((r): r is HrRankDef => Boolean(r)).map(toEvent);
  }

  const targetLevel: Record<Exclude<CeremonyPreviewPreset, 'multi'>, string> = {
    blunder: 'mt-blunder',
    wipeout: 'mt-wipeout',
    sizzle: 'mt-sizzle',
    mirage: 'mt-mirage',
    audacity: 'mt-audacity',
  };
  const match = HR_RANKS.find((r) => r.unlocksLevelId === targetLevel[preset]);
  return match ? [toEvent(match)] : [];
}
