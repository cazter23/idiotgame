import {
  isCosmeticProgressionMet,
  skinUnlockSource,
  type BoulderSkinId,
  type CareerState,
  type ChronoSkinId,
  type EarthSkinId,
  type GarySkinId,
  type NimbusSkinId,
  type PowerFxId,
  type ShrineMonumentId,
  type TetherSkinId,
} from '../../sim/citations';
import type { CosmeticIdBySlot } from '../../sim/cosmetic-slots';
import { powerUnlockRequirement } from '../../sim/progression';
import type { CareerStore } from '../career-store';
import {
  renderPowerFxDetail,
  renderPowerSkinDetail,
  renderShrineDetail,
  renderSkinDetail,
  syncCardState as applyCardState,
  syncEmptyState,
  type ItemDetailContext,
} from './locker-cards';
import {
  BOULDER_SLOT,
  CHRONO_SLOT,
  EARTH_SLOT,
  NIMBUS_SLOT,
  POWER_FX_SLOT,
  SHRINE_SLOT,
  SKIN_SLOT,
  TETHER_SLOT,
  type CosmeticCatalogs,
  type CosmeticDef,
} from './slot-adapter';
import {
  ITEM_FILTER_LABELS,
  type ItemFilter,
  type LockerCardUi,
  type LockerTab,
  type PowerSkinSubtab,
} from './types';

export interface ItemTabContext {
  readonly career: CareerStore;
  readonly activeTab: LockerTab;
  readonly activePowerSubtab: PowerSkinSubtab;
  itemFilter: ItemFilter;
  readonly issuedKey: string | null;
  readonly selected: CosmeticIdBySlot;
  readonly catalogs: CosmeticCatalogs;
  readonly skinCards: ReadonlyMap<GarySkinId, LockerCardUi>;
  readonly powerCards: ReadonlyMap<PowerFxId, LockerCardUi>;
  readonly earthCards: ReadonlyMap<EarthSkinId, LockerCardUi>;
  readonly boulderCards: ReadonlyMap<BoulderSkinId, LockerCardUi>;
  readonly nimbusCards: ReadonlyMap<NimbusSkinId, LockerCardUi>;
  readonly tetherCards: ReadonlyMap<TetherSkinId, LockerCardUi>;
  readonly chronoCards: ReadonlyMap<ChronoSkinId, LockerCardUi>;
  readonly shrineCards: ReadonlyMap<ShrineMonumentId, LockerCardUi>;
  readonly sessionUnseenSkins: ReadonlySet<GarySkinId>;
  readonly sessionUnseenChronoSkins: ReadonlySet<ChronoSkinId>;
  readonly sessionUnseenShrines: ReadonlySet<ShrineMonumentId>;
  readonly powerLockBanner: HTMLElement;
  readonly grid: HTMLElement;
  readonly empty: HTMLElement;
  readonly itemFilterWrap: HTMLElement;
  readonly itemFilterButtons: ReadonlyMap<ItemFilter, HTMLButtonElement>;
  readonly shuffleBtn: HTMLButtonElement;
  renderedGridKey: string;
  syncStagePreviews(firePowerDemo: boolean): void;
  itemDetailContext(): ItemDetailContext;
  markIssuedCard(button: HTMLButtonElement): void;
}

export function catalogTotal(ctx: ItemTabContext): number {
  if (ctx.activeTab === 'gary') return ctx.catalogs.skins.length;
  if (ctx.activeTab === 'shrines') return ctx.catalogs.shrines.length;
  if (ctx.activeTab === 'powers') {
    if (ctx.activePowerSubtab === 'gust') return ctx.catalogs.powerFx.length;
    if (ctx.activePowerSubtab === 'earth') return ctx.catalogs.earthSkins.length;
    if (ctx.activePowerSubtab === 'boulder') return ctx.catalogs.boulderSkins.length;
    if (ctx.activePowerSubtab === 'nimbus') return ctx.catalogs.nimbusSkins.length;
    if (ctx.activePowerSubtab === 'chrono') return ctx.catalogs.chronoSkins.length;
    return ctx.catalogs.tetherSkins.length;
  }
  return 0;
}

export function matchesItemFilter(filter: ItemFilter, owned: boolean): boolean {
  if (filter === 'all') return true;
  return filter === 'owned' ? owned : !owned;
}

export function syncItemFilters(ctx: ItemTabContext, total: number, owned: number) {
  // Small catalogs hide the filter tabs entirely, so never leave items hidden behind a stale filter.
  if (total <= 6 && ctx.itemFilter !== 'all') ctx.itemFilter = 'all';
  ctx.itemFilterWrap.hidden = total <= 6;
  const counts: Record<ItemFilter, number> = {
    all: total,
    owned,
    locked: Math.max(0, total - owned),
  };
  for (const [filter, tab] of ctx.itemFilterButtons) {
    const active = filter === ctx.itemFilter;
    tab.textContent = `${ITEM_FILTER_LABELS[filter]} (${counts[filter]})`;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
}

export function syncShuffleButton(ctx: ItemTabContext, state: Readonly<CareerState>, ownedCount: number) {
  const canShuffle = ownedCount >= 2;
  const shuffleOn = state.shuffleUnlocked && canShuffle;
  ctx.shuffleBtn.disabled = !canShuffle;
  ctx.shuffleBtn.textContent = '🎲 Shuffle';
  ctx.shuffleBtn.classList.toggle('is-on', shuffleOn);
  ctx.shuffleBtn.setAttribute('aria-pressed', String(shuffleOn));
  ctx.shuffleBtn.title = canShuffle
    ? 'Shuffle a random owned outfit each climb'
    : 'Unlock 2+ skins to shuffle';
}

export function mountGridCards(ctx: ItemTabContext, orderKey: string, cards: readonly LockerCardUi[]) {
  if (orderKey === ctx.renderedGridKey) return;
  ctx.renderedGridKey = orderKey;
  ctx.grid.replaceChildren();
  for (const card of cards) {
    if (card) ctx.grid.appendChild(card.button);
  }
}

interface ItemGroupConfig<Id extends string, Def extends CosmeticDef<Id>> {
  catalog: readonly Def[];
  listed: readonly Def[];
  cards: ReadonlyMap<Id, LockerCardUi>;
  selectedId: Id;
  setSelectedId: (id: Id) => void;
  equippedId: Id;
  gridPrefix: string;
  issuedPrefix: string;
  isOwned: (item: Def) => boolean;
  isTrophy: (item: Def) => boolean;
  isUnseen: (item: Def, owned: boolean, equipped: boolean) => boolean;
  emptyMessage: string;
  onFiltersSynced?: (ownedCount: number) => void;
  renderDetail: (selected: Def | undefined, state: Readonly<CareerState>) => void;
}

function renderItemGroup<Id extends string, Def extends CosmeticDef<Id>>(
  ctx: ItemTabContext,
  state: Readonly<CareerState>,
  config: ItemGroupConfig<Id, Def>,
) {
  const ownedCount = config.catalog.filter((item) => config.isOwned(item)).length;
  syncItemFilters(ctx, config.listed.length, ownedCount);
  config.onFiltersSynced?.(ownedCount);

  const visible = config.listed.filter((item) => matchesItemFilter(ctx.itemFilter, config.isOwned(item)));
  if (visible.length && !visible.some((item) => item.id === config.selectedId)) {
    const nextId = visible[0].id;
    config.setSelectedId(nextId);
    config.selectedId = nextId;
    ctx.syncStagePreviews(false);
  }
  const selected = config.catalog.find((item) => item.id === config.selectedId) ?? config.catalog[0];
  if (selected) {
    config.setSelectedId(selected.id);
    config.selectedId = selected.id;
  }

  mountGridCards(
    ctx,
    `${config.gridPrefix}:${visible.map((item) => item.id).join('|')}`,
    visible.map((item) => config.cards.get(item.id)!),
  );
  for (const item of visible) {
    const ui = config.cards.get(item.id)!;
    const owned = config.isOwned(item);
    const equipped = config.equippedId === item.id;
    const isSelected = config.selectedId === item.id;
    applyCardState(ui, {
      owned,
      equipped,
      isSelected,
      unseen: config.isUnseen(item, owned, equipped),
      issued: ctx.issuedKey === `${config.issuedPrefix}:${item.id}`,
      price: item.price,
      isTrophy: config.isTrophy(item),
      goldStars: state.goldStars,
      requiredClearLevelId: item.requiredClearLevelId,
      progressionMet: isCosmeticProgressionMet(state, item.requiredClearLevelId),
    }, (button) => { ctx.markIssuedCard(button); });
  }
  syncEmptyState(ctx.grid, ctx.empty, ctx.itemFilter, visible.length, config.emptyMessage);
  config.renderDetail(selected, state);
}

export function renderItemTab(ctx: ItemTabContext, state: Readonly<CareerState>) {
  const showPowerLock = ctx.activeTab === 'powers' && !ctx.career.isPowerUnlocked(ctx.activePowerSubtab);
  ctx.powerLockBanner.hidden = !showPowerLock;
  if (showPowerLock) {
    const req = powerUnlockRequirement(ctx.activePowerSubtab) ?? 'Unlock this power through Heaven HR progression.';
    ctx.powerLockBanner.textContent = `🔒 Equipment Not Yet Issued — ${req}`;
  } else {
    ctx.powerLockBanner.textContent = '';
  }

  if (ctx.activeTab === 'gary') {
    const listed = ctx.catalogs.skins.filter(
      (skin) => skinUnlockSource(skin) !== 'secret' || SKIN_SLOT.isOwned(ctx.career.value, skin),
    );
    renderItemGroup(ctx, state, {
      catalog: ctx.catalogs.skins,
      listed,
      cards: ctx.skinCards,
      selectedId: ctx.selected.gary,
      setSelectedId: (id) => { ctx.selected.gary = id; },
      equippedId: state.equippedSkin,
      gridPrefix: 'gary',
      issuedPrefix: 'gary',
      isOwned: (skin) => SKIN_SLOT.isOwned(ctx.career.value, skin),
      isTrophy: (skin) => skin.price === null && skin.citationId !== null,
      isUnseen: (skin, owned, equipped) =>
        owned && !equipped && (state.unseenSkins.includes(skin.id) || ctx.sessionUnseenSkins.has(skin.id)),
      emptyMessage: 'All outfits owned — Heaven HR is officially out of hats.',
      onFiltersSynced: (ownedCount) => syncShuffleButton(ctx, state, ownedCount),
      renderDetail: (selected) => renderSkinDetail(ctx.itemDetailContext(), selected, state),
    });
    return;
  }

  if (ctx.activeTab === 'powers') {
    if (ctx.activePowerSubtab === 'gust') {
      renderItemGroup(ctx, state, {
        catalog: ctx.catalogs.powerFx,
        listed: ctx.catalogs.powerFx,
        cards: ctx.powerCards,
        selectedId: ctx.selected.gust,
        setSelectedId: (id) => { ctx.selected.gust = id; },
        equippedId: state.equippedPowerFx,
        gridPrefix: 'powers:gust',
        issuedPrefix: 'powers',
        isOwned: (fx) => POWER_FX_SLOT.isOwned(ctx.career.value, fx),
        isTrophy: () => false,
        isUnseen: () => false,
        emptyMessage: 'Every Divine FX theme unlocked — full celestial palette.',
        renderDetail: (selected) => renderPowerFxDetail(ctx.itemDetailContext(), selected, state),
      });
    } else if (ctx.activePowerSubtab === 'earth') {
      renderItemGroup(ctx, state, {
        catalog: ctx.catalogs.earthSkins,
        listed: ctx.catalogs.earthSkins,
        cards: ctx.earthCards,
        selectedId: ctx.selected.earth,
        setSelectedId: (id) => { ctx.selected.earth = id; },
        equippedId: state.equippedEarthSkin,
        gridPrefix: 'powers:earth',
        issuedPrefix: 'earth',
        isOwned: (skin) => EARTH_SLOT.isOwned(ctx.career.value, skin),
        isTrophy: () => false,
        isUnseen: () => false,
        emptyMessage: 'Every Earth skin unlocked — the mountain has never been more HR-compliant.',
        renderDetail: (selected) => renderPowerSkinDetail(ctx.itemDetailContext(), 'earth', selected, state),
      });
    } else if (ctx.activePowerSubtab === 'boulder') {
      renderItemGroup(ctx, state, {
        catalog: ctx.catalogs.boulderSkins,
        listed: ctx.catalogs.boulderSkins,
        cards: ctx.boulderCards,
        selectedId: ctx.selected.boulder,
        setSelectedId: (id) => { ctx.selected.boulder = id; },
        equippedId: state.equippedBoulderSkin,
        gridPrefix: 'powers:boulder',
        issuedPrefix: 'boulder',
        isOwned: (skin) => BOULDER_SLOT.isOwned(ctx.career.value, skin),
        isTrophy: () => false,
        isUnseen: () => false,
        emptyMessage: 'Every Sky Boulder skin unlocked — plenty of rocks in the sky.',
        renderDetail: (selected) => renderPowerSkinDetail(ctx.itemDetailContext(), 'boulder', selected, state),
      });
    } else if (ctx.activePowerSubtab === 'nimbus') {
      renderItemGroup(ctx, state, {
        catalog: ctx.catalogs.nimbusSkins,
        listed: ctx.catalogs.nimbusSkins,
        cards: ctx.nimbusCards,
        selectedId: ctx.selected.nimbus,
        setSelectedId: (id) => { ctx.selected.nimbus = id; },
        equippedId: state.equippedNimbusSkin,
        gridPrefix: 'powers:nimbus',
        issuedPrefix: 'nimbus',
        isOwned: (skin) => NIMBUS_SLOT.isOwned(ctx.career.value, skin),
        isTrophy: () => false,
        isUnseen: () => false,
        emptyMessage: 'Every Nimbus Cloud skin unlocked — certified maximum fluff.',
        renderDetail: (selected) => renderPowerSkinDetail(ctx.itemDetailContext(), 'nimbus', selected, state),
      });
    } else if (ctx.activePowerSubtab === 'tether') {
      renderItemGroup(ctx, state, {
        catalog: ctx.catalogs.tetherSkins,
        listed: ctx.catalogs.tetherSkins,
        cards: ctx.tetherCards,
        selectedId: ctx.selected.tether,
        setSelectedId: (id) => { ctx.selected.tether = id; },
        equippedId: state.equippedTetherSkin,
        gridPrefix: 'powers:tether',
        issuedPrefix: 'tether',
        isOwned: (skin) => TETHER_SLOT.isOwned(ctx.career.value, skin),
        isTrophy: () => false,
        isUnseen: () => false,
        emptyMessage: 'Every Halo Tether skin unlocked — maximum celestial slack.',
        renderDetail: (selected) => renderPowerSkinDetail(ctx.itemDetailContext(), 'tether', selected, state),
      });
    } else {
      renderItemGroup(ctx, state, {
        catalog: ctx.catalogs.chronoSkins,
        listed: ctx.catalogs.chronoSkins,
        cards: ctx.chronoCards,
        selectedId: ctx.selected.chrono,
        setSelectedId: (id) => { ctx.selected.chrono = id; },
        equippedId: state.equippedChronoSkin,
        gridPrefix: 'powers:chrono',
        issuedPrefix: 'chrono',
        isOwned: (skin) => CHRONO_SLOT.isOwned(ctx.career.value, skin),
        isTrophy: (skin) => skin.price === null,
        isUnseen: (skin, owned, equipped) =>
          owned && !equipped &&
          (state.unseenChronoSkins.includes(skin.id) || ctx.sessionUnseenChronoSkins.has(skin.id)),
        emptyMessage: 'Every Chrono skin unlocked. Right on time.',
        renderDetail: (selected) => renderPowerSkinDetail(ctx.itemDetailContext(), 'chrono', selected, state),
      });
    }
    return;
  }

  // shrines tab
  renderItemGroup(ctx, state, {
    catalog: ctx.catalogs.shrines,
    listed: ctx.catalogs.shrines,
    cards: ctx.shrineCards,
    selectedId: ctx.selected.shrines,
    setSelectedId: (id) => { ctx.selected.shrines = id; },
    equippedId: state.equippedShrine,
    gridPrefix: 'shrines',
    issuedPrefix: 'shrines',
    isOwned: (shrine) => SHRINE_SLOT.isOwned(ctx.career.value, shrine),
    isTrophy: (shrine) => shrine.price === null && Boolean(shrine.citationId),
    isUnseen: (shrine, owned, equipped) =>
      owned && !equipped && (state.unseenShrines.includes(shrine.id) || ctx.sessionUnseenShrines.has(shrine.id)),
    emptyMessage: 'Every Shrine Monument unlocked — Gary’s pantheon is complete.',
    renderDetail: (selected) => renderShrineDetail(ctx.itemDetailContext(), selected, state),
  });
}
