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
  isEarthSkinUnlocked,
  isNimbusSkinUnlocked,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
  isTetherSkinUnlocked,
  skinUnlockSource,
  type BoulderSkinDef,
  type BoulderSkinId,
  type CareerState,
  type ChronoSkinDef,
  type ChronoSkinId,
  type EarthSkinDef,
  type EarthSkinId,
  type GarySkinDef,
  type GarySkinId,
  type NimbusSkinDef,
  type NimbusSkinId,
  type PowerFxDef,
  type PowerFxId,
  type ShrineMonumentDef,
  type ShrineMonumentId,
  type TetherSkinDef,
  type TetherSkinId,
} from '../../sim/citations';
import type { CosmeticIdBySlot } from '../../sim/cosmetic-slots';

export type WardrobeCue = 'paper' | 'stamp';

export interface CosmeticDef<Id extends string = string> {
  readonly id: Id;
  readonly price: number | null;
  readonly requiredClearLevelId?: string;
}

export interface CosmeticCatalogs {
  readonly skins: readonly GarySkinDef[];
  readonly powerFx: readonly PowerFxDef[];
  readonly earthSkins: readonly EarthSkinDef[];
  readonly boulderSkins: readonly BoulderSkinDef[];
  readonly nimbusSkins: readonly NimbusSkinDef[];
  readonly tetherSkins: readonly TetherSkinDef[];
  readonly chronoSkins: readonly ChronoSkinDef[];
  readonly shrines: readonly ShrineMonumentDef[];
}

export interface CatalogSlotAdapter<Id extends string, Def extends CosmeticDef<Id>> {
  resolve(catalog: readonly Def[], preferred: Id): Id;
  find(catalog: readonly Def[], id: Id): Def | undefined;
  isOwned(state: Readonly<CareerState>, item: Def | undefined): boolean;
}

interface CatalogSlotRule<Id extends string, Def extends CosmeticDef<Id>> {
  official: readonly Def[];
  isOfficialUnlocked: (state: Readonly<CareerState>, id: Id) => boolean;
  ownedIds: (state: Readonly<CareerState>) => readonly Id[];
  isDefaultUnlocked?: (item: Def) => boolean;
  /** Custom catalogs (via WardrobeHooks) keep their own ownership rules. */
  customOwned?: (state: Readonly<CareerState>, item: Def) => boolean;
}

function createCatalogSlotAdapter<Id extends string, Def extends CosmeticDef<Id>>(
  rule: CatalogSlotRule<Id, Def>,
): CatalogSlotAdapter<Id, Def> {
  return {
    resolve(catalog, preferred) {
      return catalog.some((item) => item.id === preferred) ? preferred : (catalog[0]?.id ?? preferred);
    },
    find(catalog, id) {
      return catalog.find((item) => item.id === id);
    },
    isOwned(state, item) {
      if (!item) return false;
      if (rule.isDefaultUnlocked?.(item)) return true;
      if (rule.official.some((entry) => entry.id === item.id)) {
        return rule.isOfficialUnlocked(state, item.id);
      }
      if (rule.customOwned) return rule.customOwned(state, item);
      return item.price === 0 || rule.ownedIds(state).includes(item.id);
    },
  };
}

export const SKIN_SLOT = createCatalogSlotAdapter<GarySkinId, GarySkinDef>({
  official: GARY_SKINS,
  isOfficialUnlocked: isSkinUnlocked,
  ownedIds: (state) => state.ownedSkins,
  isDefaultUnlocked: (skin) => skinUnlockSource(skin) === 'default',
  customOwned: (state, skin) =>
    state.ownedSkins.includes(skin.id) ||
    Boolean(skin.citationId && state.unlockedCitations.includes(skin.citationId)),
});

export const POWER_FX_SLOT = createCatalogSlotAdapter<PowerFxId, PowerFxDef>({
  official: DIVINE_FX_THEMES,
  isOfficialUnlocked: isPowerFxUnlocked,
  ownedIds: (state) => state.ownedPowerFx,
  customOwned: (state, fx) => isPowerFxUnlocked(state, fx.id),
});

export const EARTH_SLOT = createCatalogSlotAdapter<EarthSkinId, EarthSkinDef>({
  official: EARTH_SKINS,
  isOfficialUnlocked: isEarthSkinUnlocked,
  ownedIds: (state) => state.ownedEarthSkins,
});

export const BOULDER_SLOT = createCatalogSlotAdapter<BoulderSkinId, BoulderSkinDef>({
  official: BOULDER_SKINS,
  isOfficialUnlocked: isBoulderSkinUnlocked,
  ownedIds: (state) => state.ownedBoulderSkins,
});

export const NIMBUS_SLOT = createCatalogSlotAdapter<NimbusSkinId, NimbusSkinDef>({
  official: NIMBUS_SKINS,
  isOfficialUnlocked: isNimbusSkinUnlocked,
  ownedIds: (state) => state.ownedNimbusSkins,
});

export const TETHER_SLOT = createCatalogSlotAdapter<TetherSkinId, TetherSkinDef>({
  official: TETHER_SKINS,
  isOfficialUnlocked: isTetherSkinUnlocked,
  ownedIds: (state) => state.ownedTetherSkins,
});

export const CHRONO_SLOT = createCatalogSlotAdapter<ChronoSkinId, ChronoSkinDef>({
  official: CHRONO_SKINS,
  isOfficialUnlocked: isChronoSkinUnlocked,
  ownedIds: (state) => state.ownedChronoSkins,
});

export const SHRINE_SLOT = createCatalogSlotAdapter<ShrineMonumentId, ShrineMonumentDef>({
  official: SHRINE_MONUMENTS,
  isOfficialUnlocked: isShrineUnlocked,
  ownedIds: (state) => state.ownedShrines,
  customOwned: (state, shrine) => isShrineUnlocked(state, shrine.id),
});

export function resolveEquippedSelection(
  catalogs: CosmeticCatalogs,
  state: Readonly<CareerState>,
): CosmeticIdBySlot {
  return {
    gary: SKIN_SLOT.resolve(catalogs.skins, state.equippedSkin),
    gust: POWER_FX_SLOT.resolve(catalogs.powerFx, state.equippedPowerFx),
    earth: EARTH_SLOT.resolve(catalogs.earthSkins, state.equippedEarthSkin),
    boulder: BOULDER_SLOT.resolve(catalogs.boulderSkins, state.equippedBoulderSkin),
    nimbus: NIMBUS_SLOT.resolve(catalogs.nimbusSkins, state.equippedNimbusSkin),
    tether: TETHER_SLOT.resolve(catalogs.tetherSkins, state.equippedTetherSkin),
    chrono: CHRONO_SLOT.resolve(catalogs.chronoSkins, state.equippedChronoSkin),
    shrines: SHRINE_SLOT.resolve(catalogs.shrines, state.equippedShrine),
  };
}

export interface SelectCosmeticOptions<Id extends string, Def extends CosmeticDef<Id>> {
  state: Readonly<CareerState>;
  selectedId: Id;
  setSelectedId: (id: Id) => void;
  clearUnseen?: (id: Id) => void;
  canEquip?: () => boolean;
  isEquipped: (id: Id) => boolean;
  equip: (id: Id) => boolean;
  syncPreviews: (powerUnlocked: boolean) => void;
  onCue?: (cue: WardrobeCue) => void;
  /** Only invoked when the selected id actually changed (used by Gary's outfit callback). */
  onSelectionChanged?: (owned: boolean, item: Def) => void;
  onCelebrate?: (kind: 'equip') => void;
  render: () => void;
}

export function selectCosmetic<Id extends string, Def extends CosmeticDef<Id>>(
  adapter: CatalogSlotAdapter<Id, Def>,
  catalog: readonly Def[],
  targetId: Id,
  opts: SelectCosmeticOptions<Id, Def>,
) {
  const item = adapter.find(catalog, targetId);
  if (!item) return;
  const changed = opts.selectedId !== targetId;
  opts.setSelectedId(targetId);
  opts.clearUnseen?.(targetId);
  const powerUnlocked = opts.canEquip?.() ?? true;
  const owned = adapter.isOwned(opts.state, item);
  const wasEquipped = opts.isEquipped(item.id);
  const equipped = powerUnlocked && owned && opts.equip(item.id);
  const newlyEquipped = equipped && !wasEquipped;
  opts.onCue?.(newlyEquipped ? 'stamp' : 'paper');
  opts.syncPreviews(powerUnlocked);
  if (changed) opts.onSelectionChanged?.(owned, item);
  if (newlyEquipped) opts.onCelebrate?.('equip');
  opts.render();
}

export interface PrimaryActionProgress {
  acted: boolean;
  bought: boolean;
  equippedNew: boolean;
  boughtKey: string | null;
}

export interface EquipOrBuyOptions<Id extends string> {
  state: Readonly<CareerState>;
  canAct?: () => boolean;
  isEquipped: (id: Id) => boolean;
  equip: (id: Id) => boolean;
  buy: (id: Id) => boolean;
  onCue?: (cue: WardrobeCue) => void;
}

/** Attempts equip-or-buy for the selected item; returns false when the CTA should abort. */
export function equipOrBuyCosmetic<Id extends string, Def extends CosmeticDef<Id>>(
  adapter: CatalogSlotAdapter<Id, Def>,
  catalog: readonly Def[],
  selectedId: Id,
  issuedPrefix: string,
  progress: PrimaryActionProgress,
  opts: EquipOrBuyOptions<Id>,
): boolean {
  if (opts.canAct && !opts.canAct()) return false;
  const item = adapter.find(catalog, selectedId);
  if (!item) return false;
  const owned = adapter.isOwned(opts.state, item);
  if (owned) {
    const wasEquipped = opts.isEquipped(item.id);
    if (opts.equip(item.id)) {
      opts.onCue?.('stamp');
      progress.acted = true;
      progress.equippedNew = !wasEquipped;
    }
  } else if (item.price !== null && item.price > 0) {
    if (opts.buy(item.id)) {
      opts.onCue?.('stamp');
      progress.acted = true;
      progress.bought = true;
      progress.boughtKey = `${issuedPrefix}:${item.id}`;
    }
  }
  return true;
}
