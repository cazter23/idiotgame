import {
  buyBoulderSkin,
  buyChronoSkin,
  buyEarthSkin,
  buyNimbusSkin,
  buyPowerFx,
  buyShrine,
  buySkin,
  buyTetherSkin,
  isBoulderSkinUnlocked,
  isChronoSkinUnlocked,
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
  type PurchaseResult,
  type ShrineMonumentId,
  type TetherSkinId,
} from './citations';
import { CATALOG, EQUIPMENT, type Slot } from './cosmetic-sets';
import { isPowerUnlocked } from './progression';
import type { PowerKind } from './powers';

export const COSMETIC_SLOTS: readonly Slot[] = Object.freeze(Object.keys(CATALOG) as Slot[]);

export type CosmeticSlot = Slot;
export type PowerCosmeticSlot = Exclude<CosmeticSlot, 'gary'>;

export interface CosmeticIdBySlot {
  gary: GarySkinId;
  gust: PowerFxId;
  earth: EarthSkinId;
  boulder: BoulderSkinId;
  nimbus: NimbusSkinId;
  tether: TetherSkinId;
  chrono: ChronoSkinId;
  shrines: ShrineMonumentId;
}

export type CosmeticPreviewPayload =
  | { slot: 'gary'; id: GarySkinId }
  | { slot: 'gust'; id: PowerFxId }
  | { slot: 'earth'; id: EarthSkinId | null }
  | { slot: 'boulder'; id: BoulderSkinId | null }
  | { slot: 'nimbus'; id: NimbusSkinId | null }
  | { slot: 'tether'; id: TetherSkinId | null }
  | { slot: 'chrono'; id: ChronoSkinId | null }
  | { slot: 'shrines'; id: ShrineMonumentId | null };

interface CosmeticSlotOps<S extends CosmeticSlot> {
  readonly equipped: (typeof EQUIPMENT)[S];
  readonly isUnlocked: (state: CareerState, id: CosmeticIdBySlot[S]) => boolean;
  readonly buy: (state: CareerState, id: CosmeticIdBySlot[S]) => PurchaseResult;
  /** Some late-campaign powers must be unlocked before their cosmetics can be bought/equipped. */
  readonly requiresPower?: PowerKind;
}

type CosmeticSlotTable = { readonly [S in CosmeticSlot]: CosmeticSlotOps<S> };

const SLOT_TABLE: CosmeticSlotTable = {
  gary: { equipped: EQUIPMENT.gary, isUnlocked: isSkinUnlocked, buy: buySkin },
  gust: { equipped: EQUIPMENT.gust, isUnlocked: isPowerFxUnlocked, buy: buyPowerFx },
  earth: { equipped: EQUIPMENT.earth, isUnlocked: isEarthSkinUnlocked, buy: buyEarthSkin },
  boulder: { equipped: EQUIPMENT.boulder, isUnlocked: isBoulderSkinUnlocked, buy: buyBoulderSkin },
  nimbus: { equipped: EQUIPMENT.nimbus, isUnlocked: isNimbusSkinUnlocked, buy: buyNimbusSkin },
  tether: { equipped: EQUIPMENT.tether, isUnlocked: isTetherSkinUnlocked, buy: buyTetherSkin },
  chrono: {
    equipped: EQUIPMENT.chrono,
    isUnlocked: isChronoSkinUnlocked,
    buy: buyChronoSkin,
    requiresPower: 'chrono',
  },
  shrines: { equipped: EQUIPMENT.shrines, isUnlocked: isShrineUnlocked, buy: buyShrine },
};

export function getEquippedCosmetic<S extends CosmeticSlot>(state: CareerState, slot: S): CosmeticIdBySlot[S] {
  const entry = SLOT_TABLE[slot];
  return state[entry.equipped] as CosmeticIdBySlot[S];
}

export function isCosmeticUnlocked<S extends CosmeticSlot>(
  state: CareerState,
  slot: S,
  id: CosmeticIdBySlot[S],
): boolean {
  const entry = SLOT_TABLE[slot];
  return (entry.isUnlocked as (state: CareerState, id: CosmeticIdBySlot[S]) => boolean)(state, id);
}

/** True when the slot's power gate (if any) is open and the specific cosmetic is unlocked. */
export function canEquipCosmetic<S extends CosmeticSlot>(
  state: CareerState,
  slot: S,
  id: CosmeticIdBySlot[S],
): boolean {
  const entry = SLOT_TABLE[slot];
  if (entry.requiresPower && !isPowerUnlocked(state, entry.requiresPower)) return false;
  return isCosmeticUnlocked(state, slot, id);
}

export function buyCosmetic<S extends CosmeticSlot>(
  state: CareerState,
  slot: S,
  id: CosmeticIdBySlot[S],
): PurchaseResult {
  const entry = SLOT_TABLE[slot];
  if (entry.requiresPower && !isPowerUnlocked(state, entry.requiresPower)) return { state, purchased: false };
  return (entry.buy as (state: CareerState, id: CosmeticIdBySlot[S]) => PurchaseResult)(state, id);
}

export function equipCosmetic<S extends CosmeticSlot>(
  state: CareerState,
  slot: S,
  id: CosmeticIdBySlot[S],
): CareerState {
  if (!canEquipCosmetic(state, slot, id)) return state;
  const entry = SLOT_TABLE[slot];
  if (state[entry.equipped] === id) return state;
  return { ...state, [entry.equipped]: id } as CareerState;
}
