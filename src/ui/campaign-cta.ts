import {
  BOULDER_SKINS,
  CHRONO_SKINS,
  DIVINE_FX_THEMES,
  EARTH_SKINS,
  GARY_SKINS,
  NIMBUS_SKINS,
  SHRINE_MONUMENTS,
  TETHER_SKINS,
  isBoulderSkinUnlocked,
  isChronoSkinUnlocked,
  isCosmeticProgressionMet,
  isEarthSkinUnlocked,
  isNimbusSkinUnlocked,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
  isTetherSkinUnlocked,
  type BoulderSkinId,
  type CareerState,
  type ChronoSkinId,
  type EarthSkinId,
  type GarySkinId,
  type NimbusSkinId,
  type PowerFxId,
  type ShrineMonumentId,
  type TetherSkinId,
} from '../sim/citations';
import { getLevel } from '../sim/level';
import {
  CAMPAIGN_ORDER,
  caseNumberForLevel,
  isLevelUnlocked,
  isPowerUnlocked,
} from '../sim/progression';

export type CampaignCtaKind = 'fresh' | 'continue' | 'promoted' | 'complete';

export interface CampaignCta {
  readonly kind: CampaignCtaKind;
  readonly label: string;
  readonly eyebrow: string;
  readonly targetLevelId: string | null;
}

/**
 * Recommend the first unlocked, uncleared campaign case in sequential order.
 * Returns null once every campaign case is cleared (or unlocked-all sandbox is complete).
 */
export function recommendedCampaignLevelId(state: Readonly<CareerState>): string | null {
  for (const levelId of CAMPAIGN_ORDER) {
    if (!state.campaignClears.includes(levelId) && isLevelUnlocked(state, levelId)) {
      return levelId;
    }
  }
  return null;
}

/**
 * Compute the contextual Title screen campaign CTA strictly from authoritative progression state.
 */
export function computeCampaignCta(
  state: Readonly<CareerState>,
  pendingArrivals: readonly string[] = state.story?.pendingArrivals ?? [],
): CampaignCta {
  const recommendedId = recommendedCampaignLevelId(state);

  if (!recommendedId) {
    return {
      kind: 'complete',
      label: 'Choose an assignment',
      eyebrow: 'All 6 cases cleared',
      targetLevelId: null,
    };
  }

  const entry = getLevel(recommendedId);
  const name = entry?.name ?? recommendedId;
  const caseCode = caseNumberForLevel(recommendedId) ?? 'Case';

  if (state.campaignClears.length === 0 && !state.progressionUnlockedAll) {
    return {
      kind: 'fresh',
      label: 'Begin first assignment',
      eyebrow: `${caseCode} · ${name}`,
      targetLevelId: recommendedId,
    };
  }

  const justPromoted =
    state.unseenLevels.includes(recommendedId) ||
    pendingArrivals.length > 0;

  if (justPromoted) {
    return {
      kind: 'promoted',
      label: `Start ${name}`,
      eyebrow: `${caseCode} · New assignment`,
      targetLevelId: recommendedId,
    };
  }

  return {
    kind: 'continue',
    label: 'Continue campaign',
    eyebrow: `${caseCode} · ${name}`,
    targetLevelId: recommendedId,
  };
}

export type LockerFocusTarget =
  | { tab: 'gary'; skinId?: GarySkinId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'powers'; powerSubtab: 'gust'; powerFxId?: PowerFxId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'powers'; powerSubtab: 'earth'; earthSkinId?: EarthSkinId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'powers'; powerSubtab: 'boulder'; boulderSkinId?: BoulderSkinId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'powers'; powerSubtab: 'nimbus'; nimbusSkinId?: NimbusSkinId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'powers'; powerSubtab: 'tether'; tetherSkinId?: TetherSkinId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'powers'; powerSubtab: 'chrono'; chronoSkinId?: ChronoSkinId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'shrines'; shrineId?: ShrineMonumentId; filter?: 'all' | 'owned' | 'locked' }
  | { tab: 'citations'; citationId?: string; citationFilter?: 'active' | 'all' | 'done' };

export interface AffordableItemSummary {
  readonly label: string;
  readonly price: number;
  readonly focus: LockerFocusTarget;
}

/** Collect all shop cosmetics the player can currently buy with Gold Stars (optionally filtered to newly affordable). */
export function collectAffordableItems(
  state: Readonly<CareerState>,
  minPriceExclusive = -1,
): AffordableItemSummary[] {
  const stars = state.goldStars;
  const items: AffordableItemSummary[] = [];

  for (const skin of GARY_SKINS) {
    if (skin.price === null || skin.price <= 0) continue;
    if (isSkinUnlocked(state, skin.id)) continue;
    if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) continue;
    if (stars >= skin.price && skin.price > minPriceExclusive) {
      items.push({ label: skin.name, price: skin.price, focus: { tab: 'gary', skinId: skin.id, filter: 'locked' } });
    }
  }
  for (const shrine of SHRINE_MONUMENTS) {
    if (shrine.price === null || shrine.price <= 0) continue;
    if (isShrineUnlocked(state, shrine.id)) continue;
    if (!isCosmeticProgressionMet(state, shrine.requiredClearLevelId)) continue;
    if (stars >= shrine.price && shrine.price > minPriceExclusive) {
      items.push({ label: shrine.name, price: shrine.price, focus: { tab: 'shrines', shrineId: shrine.id, filter: 'locked' } });
    }
  }
  for (const fx of DIVINE_FX_THEMES) {
    if (fx.price <= 0 || isPowerFxUnlocked(state, fx.id)) continue;
    if (!isCosmeticProgressionMet(state, fx.requiredClearLevelId)) continue;
    if (stars >= fx.price && fx.price > minPriceExclusive) {
      items.push({ label: `${fx.name} (Gust)`, price: fx.price, focus: { tab: 'powers', powerSubtab: 'gust', powerFxId: fx.id, filter: 'locked' } });
    }
  }
  for (const skin of EARTH_SKINS) {
    if (skin.price <= 0 || isEarthSkinUnlocked(state, skin.id)) continue;
    if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) continue;
    if (stars >= skin.price && skin.price > minPriceExclusive) {
      items.push({ label: `${skin.name} (Earth)`, price: skin.price, focus: { tab: 'powers', powerSubtab: 'earth', earthSkinId: skin.id, filter: 'locked' } });
    }
  }
  for (const skin of BOULDER_SKINS) {
    if (skin.price <= 0 || isBoulderSkinUnlocked(state, skin.id)) continue;
    if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) continue;
    if (stars >= skin.price && skin.price > minPriceExclusive) {
      items.push({ label: `${skin.name} (Boulder)`, price: skin.price, focus: { tab: 'powers', powerSubtab: 'boulder', boulderSkinId: skin.id, filter: 'locked' } });
    }
  }
  if (isPowerUnlocked(state, 'nimbus')) {
    for (const skin of NIMBUS_SKINS) {
      if (skin.price <= 0 || isNimbusSkinUnlocked(state, skin.id)) continue;
      if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) continue;
      if (stars >= skin.price && skin.price > minPriceExclusive) {
        items.push({ label: `${skin.name} (Nimbus)`, price: skin.price, focus: { tab: 'powers', powerSubtab: 'nimbus', nimbusSkinId: skin.id, filter: 'locked' } });
      }
    }
  }
  if (isPowerUnlocked(state, 'tether')) {
    for (const skin of TETHER_SKINS) {
      if (skin.price <= 0 || isTetherSkinUnlocked(state, skin.id)) continue;
      if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) continue;
      if (stars >= skin.price && skin.price > minPriceExclusive) {
        items.push({ label: `${skin.name} (Tether)`, price: skin.price, focus: { tab: 'powers', powerSubtab: 'tether', tetherSkinId: skin.id, filter: 'locked' } });
      }
    }
  }
  if (isPowerUnlocked(state, 'chrono')) {
    for (const skin of CHRONO_SKINS) {
      if (skin.price === null || skin.price <= 0 || isChronoSkinUnlocked(state, skin.id)) continue;
      if (!isCosmeticProgressionMet(state, skin.requiredClearLevelId)) continue;
      if (stars >= skin.price && skin.price > minPriceExclusive) {
        items.push({ label: `${skin.name} (Chrono)`, price: skin.price, focus: { tab: 'powers', powerSubtab: 'chrono', chronoSkinId: skin.id, filter: 'locked' } });
      }
    }
  }

  return items.sort((a, b) => a.price - b.price);
}

export interface RewardCounts {
  readonly unseenCitations: number;
  readonly unseenOwnedCosmetics: number;
  readonly affordableCount: number;
}

/** Honest separate counts for unseen earned rewards vs purchasable shop items. */
export function getRewardCounts(state: Readonly<CareerState>): RewardCounts {
  return {
    unseenCitations: state.unseenCitations.length,
    unseenOwnedCosmetics:
      state.unseenSkins.length +
      state.unseenChronoSkins.length +
      state.unseenShrines.length,
    affordableCount: collectAffordableItems(state).length,
  };
}
