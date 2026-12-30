import {
  cosmeticLockShortName,
  cosmeticUnlockRequirement,
  isCosmeticProgressionMet,
  type BoulderSkinDef,
  type BoulderSkinId,
  type CareerState,
  type ChronoSkinDef,
  type ChronoSkinId,
  type CitationDef,
  type CitationId,
  type CitationProgress,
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
import { GARY_SKIN_META, getSkinSwatch } from '../../sim/gary-skin-meta';
import { powerUnlockRequirement } from '../../sim/progression';
import {
  renderBoulderSkinIcon,
  renderChronoSkinIcon,
  renderEarthSkinIcon,
  renderNimbusSkinIcon,
  renderPowerFxIcon,
  renderShrineIcon,
  renderSkinTileIcon,
  renderTetherSkinIcon,
} from '../wardrobe-icons';
import { FALLBACK_SWATCH, POWER_SUBTAB_LABELS, el, type ItemFilter, type LockerCardUi, type PowerSkinSubtab } from './types';

export interface LockerCardCatalogs {
  skins: readonly GarySkinDef[];
  powerFx: readonly PowerFxDef[];
  earthSkins: readonly EarthSkinDef[];
  boulderSkins: readonly BoulderSkinDef[];
  nimbusSkins: readonly NimbusSkinDef[];
  tetherSkins: readonly TetherSkinDef[];
  chronoSkins: readonly ChronoSkinDef[];
  shrines: readonly ShrineMonumentDef[];
}

export interface LockerCardSelectionHandlers {
  selectSkin: (id: GarySkinId) => void;
  selectPowerFx: (id: PowerFxId) => void;
  selectEarthSkin: (id: EarthSkinId) => void;
  selectBoulderSkin: (id: BoulderSkinId) => void;
  selectNimbusSkin: (id: NimbusSkinId) => void;
  selectTetherSkin: (id: TetherSkinId) => void;
  selectChronoSkin: (id: ChronoSkinId) => void;
  selectShrine: (id: ShrineMonumentId) => void;
  revealCard: (card: HTMLElement) => void;
}

export interface LockerCardMaps {
  skinCards: Map<GarySkinId, LockerCardUi>;
  powerCards: Map<PowerFxId, LockerCardUi>;
  earthCards: Map<EarthSkinId, LockerCardUi>;
  boulderCards: Map<BoulderSkinId, LockerCardUi>;
  nimbusCards: Map<NimbusSkinId, LockerCardUi>;
  tetherCards: Map<TetherSkinId, LockerCardUi>;
  chronoCards: Map<ChronoSkinId, LockerCardUi>;
  shrineCards: Map<ShrineMonumentId, LockerCardUi>;
}

export function buildLockerCards(
  maps: LockerCardMaps,
  catalogs: LockerCardCatalogs,
  handlers: LockerCardSelectionHandlers,
) {
  for (const skin of catalogs.skins) {
    const meta = GARY_SKIN_META[skin.id as GarySkinId];
    const swatch = meta ? getSkinSwatch(skin.id) : FALLBACK_SWATCH;
    const iconSvg = renderSkinTileIcon(meta?.hatIcon ?? 'beanie', swatch);
    const card = makeLockerCard(skin.name, iconSvg, swatch.shirt, () => handlers.selectSkin(skin.id), handlers.revealCard);
    card.button.dataset.skinId = skin.id;
    card.button.dataset.itemId = skin.id;
    maps.skinCards.set(skin.id, card);
  }

  for (const fx of catalogs.powerFx) {
    const iconSvg = renderPowerFxIcon(fx.id, fx.swatch);
    const card = makeLockerCard(fx.name, iconSvg, fx.swatch.primary, () => handlers.selectPowerFx(fx.id), handlers.revealCard);
    card.button.dataset.powerFxId = fx.id;
    card.button.dataset.itemId = fx.id;
    maps.powerCards.set(fx.id, card);
  }

  for (const skin of catalogs.earthSkins) {
    const iconSvg = renderEarthSkinIcon(skin.id, skin.swatch);
    const card = makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => handlers.selectEarthSkin(skin.id), handlers.revealCard);
    card.button.dataset.earthSkinId = skin.id;
    card.button.dataset.powerSkinId = skin.id;
    card.button.dataset.itemId = skin.id;
    maps.earthCards.set(skin.id, card);
  }

  for (const skin of catalogs.boulderSkins) {
    const iconSvg = renderBoulderSkinIcon(skin.id, skin.swatch);
    const card = makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => handlers.selectBoulderSkin(skin.id), handlers.revealCard);
    card.button.dataset.boulderSkinId = skin.id;
    card.button.dataset.powerSkinId = skin.id;
    card.button.dataset.itemId = skin.id;
    maps.boulderCards.set(skin.id, card);
  }

  for (const skin of catalogs.nimbusSkins) {
    const iconSvg = renderNimbusSkinIcon(skin.id, skin.swatch);
    const card = makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => handlers.selectNimbusSkin(skin.id), handlers.revealCard);
    card.button.dataset.nimbusSkinId = skin.id;
    card.button.dataset.powerSkinId = skin.id;
    card.button.dataset.itemId = skin.id;
    maps.nimbusCards.set(skin.id, card);
  }

  for (const skin of catalogs.tetherSkins) {
    const iconSvg = renderTetherSkinIcon(skin.id, skin.swatch);
    const card = makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => handlers.selectTetherSkin(skin.id), handlers.revealCard);
    card.button.dataset.tetherSkinId = skin.id;
    card.button.dataset.powerSkinId = skin.id;
    card.button.dataset.itemId = skin.id;
    maps.tetherCards.set(skin.id, card);
  }

  for (const skin of catalogs.chronoSkins) {
    const iconSvg = renderChronoSkinIcon(skin.id, skin.swatch);
    const card = makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => handlers.selectChronoSkin(skin.id), handlers.revealCard);
    card.button.dataset.chronoSkinId = skin.id;
    card.button.dataset.powerSkinId = skin.id;
    card.button.dataset.itemId = skin.id;
    maps.chronoCards.set(skin.id, card);
  }

  for (const shrine of catalogs.shrines) {
    const iconSvg = renderShrineIcon(shrine.id, shrine.swatch);
    const card = makeLockerCard(shrine.name, iconSvg, shrine.swatch.primary, () => handlers.selectShrine(shrine.id), handlers.revealCard);
    card.button.dataset.shrineId = shrine.id;
    card.button.dataset.itemId = shrine.id;
    maps.shrineCards.set(shrine.id, card);
  }
}

function makeLockerCard(
  nameText: string,
  iconSvg: string,
  tint: string,
  onClick: () => void,
  revealCard: (card: HTMLElement) => void,
): LockerCardUi {
  const button = document.createElement('button');
  button.className = 'wardrobe-skin-card locker-door';
  button.type = 'button';
  button.setAttribute('role', 'listitem');
  button.setAttribute('aria-label', nameText);

  const vents = el('span', 'locker-vents', button);
  vents.setAttribute('aria-hidden', 'true');

  const handle = el('span', 'locker-handle', button);
  handle.setAttribute('aria-hidden', 'true');

  const icon = el('span', 'wardrobe-tile-icon', button);
  icon.setAttribute('aria-hidden', 'true');
  icon.style.setProperty('--tile-color', tint);
  icon.innerHTML = iconSvg;

  const name = el('span', 'wardrobe-skin-name', button);
  name.textContent = nameText;

  const pip = el('span', 'wardrobe-tile-pip', button);
  pip.setAttribute('aria-hidden', 'true');
  pip.hidden = true;

  const plate = el('span', 'locker-status-plate', button);

  button.addEventListener('click', onClick);
  // Keep keyboard focus comfortably visible while traversing large locker catalogs.
  button.addEventListener('focus', () => revealCard(button));
  return { button, pip, plate };
}

export interface CardStateInfo {
  owned: boolean;
  equipped: boolean;
  isSelected: boolean;
  unseen: boolean;
  issued: boolean;
  price: number | null;
  isTrophy: boolean;
  goldStars: number;
  requiredClearLevelId?: string;
  progressionMet?: boolean;
}

export function syncCardState(
  ui: LockerCardUi,
  info: CardStateInfo,
  markIssuedCard: (button: HTMLButtonElement) => void,
) {
  const { owned, equipped, isSelected, unseen, issued, price, isTrophy, goldStars, requiredClearLevelId } = info;
  const progressionLocked = !owned && !isTrophy && info.progressionMet === false;
  const affordable = !owned && !isTrophy && !progressionLocked && price !== null && price > 0 && goldStars >= price;
  ui.button.classList.toggle('is-equipped', equipped);
  ui.button.classList.toggle('is-owned', owned && !equipped);
  ui.button.classList.toggle('is-selected', isSelected);
  ui.button.classList.toggle('is-locked', !owned);
  ui.button.classList.toggle('is-progression-locked', progressionLocked);
  ui.button.classList.toggle('is-unseen', unseen);
  ui.button.classList.toggle('is-trophy', isTrophy);
  ui.button.classList.toggle('is-affordable', affordable);
  ui.button.classList.toggle('is-issued', issued);
  if (issued) markIssuedCard(ui.button);
  ui.button.setAttribute('aria-pressed', String(isSelected));

  ui.pip.className = unseen ? 'wardrobe-tile-pip is-unseen' : 'wardrobe-tile-pip';
  ui.pip.hidden = !unseen;

  if (equipped) {
    ui.plate.className = 'locker-status-plate is-equipped';
    ui.plate.textContent = 'EQUIPPED';
  } else if (owned) {
    ui.plate.className = 'locker-status-plate is-owned';
    ui.plate.textContent = '✓ OWNED';
  } else if (isTrophy || price === null) {
    ui.plate.className = 'locker-status-plate is-trophy';
    ui.plate.textContent = '🏆 TROPHY';
  } else if (progressionLocked) {
    const shortName = cosmeticLockShortName(requiredClearLevelId) ?? 'LOCKED';
    ui.plate.className = 'locker-status-plate is-progression-locked';
    ui.plate.textContent = `🔒 ${shortName}`;
    ui.plate.title = cosmeticUnlockRequirement(requiredClearLevelId) ?? 'Locked';
  } else {
    ui.plate.className = `locker-status-plate is-price ${affordable ? 'is-affordable' : 'is-unaffordable'}`;
    ui.plate.textContent = `★ ${price}`;
    ui.plate.title = '';
  }
}

export function syncEmptyState(
  grid: HTMLElement,
  empty: HTMLElement,
  itemFilter: ItemFilter,
  visibleCount: number,
  lockedEmptyMessage: string,
) {
  grid.hidden = visibleCount === 0;
  empty.hidden = visibleCount > 0;
  if (visibleCount === 0) {
    empty.textContent = itemFilter === 'locked'
      ? lockedEmptyMessage
      : 'No items match this filter.';
  }
}

export interface ItemDetailContext {
  detail: HTMLElement;
  equipButton: HTMLButtonElement;
  citations: readonly CitationDef[];
  issuedKey: string | null;
  setIssuedStampEl(stamp: HTMLElement | null): void;
  progressForCitation(citation: CitationDef, state?: Readonly<CareerState>): CitationProgress;
  isSkinOwned(skin: GarySkinDef | undefined): boolean;
  isPowerFxOwned(fx: PowerFxDef | undefined): boolean;
  isEarthSkinOwned(skin: EarthSkinDef | undefined): boolean;
  isBoulderSkinOwned(skin: BoulderSkinDef | undefined): boolean;
  isNimbusSkinOwned(skin: NimbusSkinDef | undefined): boolean;
  isTetherSkinOwned(skin: TetherSkinDef | undefined): boolean;
  isChronoSkinOwned(skin: ChronoSkinDef | undefined): boolean;
  isShrineOwned(shrine: ShrineMonumentDef | undefined): boolean;
  isPowerSubtabUnlocked(subtab: PowerSkinSubtab): boolean;
  onInspectCitation?: (citationId: CitationId) => void;
}

export function appendIssuedStampIfActive(ctx: ItemDetailContext, badges: HTMLElement, key: string) {
  if (ctx.issuedKey !== key) {
    ctx.setIssuedStampEl(null);
    return;
  }
  const stamp = el('span', 'locker-issued-stamp', badges);
  stamp.textContent = 'ISSUED!';
  ctx.setIssuedStampEl(stamp);
}

export function renderSkinDetail(ctx: ItemDetailContext, skin: GarySkinDef | undefined, state: Readonly<CareerState>) {
  if (!skin) return;
  const owned = ctx.isSkinOwned(skin);
  const equipped = state.equippedSkin === skin.id;
  const citation = skin.citationId ? ctx.citations.find((c) => c.id === skin.citationId) : undefined;
  ctx.detail.replaceChildren();

  const heading = el('div', 'wardrobe-detail-heading', ctx.detail);
  const names = el('div', 'wardrobe-detail-names', heading);
  el('h2', '', names).textContent = skin.name;
  el('p', 'wardrobe-tagline', names).textContent = skin.tagline +
    (skin.id === 'beekeeper' ? ' HR note — Bees remain independent contractors.' : '');

  const badges = el('div', 'wardrobe-detail-badges', heading);
  appendIssuedStampIfActive(ctx, badges, `gary:${skin.id}`);
  if (citation) {
    const trophyBadge = el('span', 'wardrobe-pillar is-sprint', badges);
    trophyBadge.textContent = '🏆 Trophy';
  }
  if (!owned) {
    const preview = el('span', 'wardrobe-preview-banner', badges);
    preview.textContent = 'Previewing locked skin';
  }

  const progressionMet = isCosmeticProgressionMet(state, skin.requiredClearLevelId);
  if (owned) {
    el('p', 'wardrobe-requirement is-owned-note', ctx.detail).textContent =
      skin.id === 'classic' ? 'Standard-issue mountainwear. In your locker.' : 'In your locker.';
  } else if (citation) {
    const progress = ctx.progressForCitation(citation, state);
    renderTrophyRequirement(ctx.detail, citation, progress, ctx.onInspectCitation);
  } else if (!progressionMet && skin.price !== null && skin.price > 0) {
    const req = cosmeticUnlockRequirement(skin.requiredClearLevelId) ?? 'Progress further in campaign';
    el('p', 'wardrobe-requirement is-locked-equipment', ctx.detail).textContent =
      `🔒 ${req} to unlock purchase · ★ ${skin.price}`;
  } else if (skin.price !== null && skin.price > 0) {
    el('p', 'wardrobe-requirement is-price-note', ctx.detail).textContent =
      `Costs ★ ${skin.price} (You have ★ ${state.goldStars})`;
  } else {
    el('p', 'wardrobe-requirement', ctx.detail).textContent = skin.secretText ?? 'In your locker.';
  }

  ctx.equipButton.dataset.equipSkin = skin.id;
  delete ctx.equipButton.dataset.equipPowerFx;
  delete ctx.equipButton.dataset.equipEarthSkin;
  delete ctx.equipButton.dataset.equipBoulderSkin;
  delete ctx.equipButton.dataset.equipNimbusSkin;
  delete ctx.equipButton.dataset.equipTetherSkin;
  delete ctx.equipButton.dataset.equipChronoSkin;
  delete ctx.equipButton.dataset.equipShrine;
  syncItemCta(ctx.equipButton, {
    owned,
    equipped,
    price: skin.price,
    isTrophy: Boolean(citation),
    goldStars: state.goldStars,
    requiredClearLevelId: skin.requiredClearLevelId,
    progressionMet,
  });
}

export function renderPowerFxDetail(ctx: ItemDetailContext, fx: PowerFxDef | undefined, state: Readonly<CareerState>) {
  if (!fx) return;
  const owned = ctx.isPowerFxOwned(fx);
  const equipped = state.equippedPowerFx === fx.id;
  ctx.detail.replaceChildren();

  const heading = el('div', 'wardrobe-detail-heading', ctx.detail);
  const names = el('div', 'wardrobe-detail-names', heading);
  el('h2', '', names).textContent = fx.name;
  el('p', 'wardrobe-tagline', names).textContent = fx.tagline;

  const badges = el('div', 'wardrobe-detail-badges', heading);
  appendIssuedStampIfActive(ctx, badges, `powers:${fx.id}`);
  if (!owned) {
    const preview = el('span', 'wardrobe-preview-banner', badges);
    preview.textContent = 'Previewing locked FX';
  }
  appendSwatchPips(badges, fx.swatch);

  const progressionMet = isCosmeticProgressionMet(state, fx.requiredClearLevelId);
  if (owned) {
    el('p', 'wardrobe-requirement is-owned-note', ctx.detail).textContent = 'In your locker.';
  } else if (!progressionMet) {
    const req = cosmeticUnlockRequirement(fx.requiredClearLevelId) ?? 'Progress further in campaign';
    el('p', 'wardrobe-requirement is-locked-equipment', ctx.detail).textContent =
      `🔒 ${req} to unlock purchase · ★ ${fx.price}`;
  } else {
    el('p', 'wardrobe-requirement is-price-note', ctx.detail).textContent =
      `Costs ★ ${fx.price} (You have ★ ${state.goldStars})`;
  }

  ctx.equipButton.dataset.equipPowerFx = fx.id;
  delete ctx.equipButton.dataset.equipSkin;
  delete ctx.equipButton.dataset.equipEarthSkin;
  delete ctx.equipButton.dataset.equipBoulderSkin;
  delete ctx.equipButton.dataset.equipNimbusSkin;
  delete ctx.equipButton.dataset.equipTetherSkin;
  delete ctx.equipButton.dataset.equipChronoSkin;
  delete ctx.equipButton.dataset.equipShrine;
  syncItemCta(ctx.equipButton, {
    owned,
    equipped,
    price: fx.price,
    isTrophy: false,
    goldStars: state.goldStars,
    requiredClearLevelId: fx.requiredClearLevelId,
    progressionMet,
  });
}

export function renderPowerSkinDetail(
  ctx: ItemDetailContext,
  subtab: Exclude<PowerSkinSubtab, 'gust'>,
  skin: EarthSkinDef | BoulderSkinDef | NimbusSkinDef | TetherSkinDef | ChronoSkinDef | undefined,
  state: Readonly<CareerState>,
) {
  if (!skin) return;
  const owned =
    subtab === 'earth'
      ? ctx.isEarthSkinOwned(skin as EarthSkinDef)
      : subtab === 'boulder'
        ? ctx.isBoulderSkinOwned(skin as BoulderSkinDef)
        : subtab === 'nimbus'
          ? ctx.isNimbusSkinOwned(skin as NimbusSkinDef)
          : subtab === 'chrono'
            ? ctx.isChronoSkinOwned(skin as ChronoSkinDef)
            : ctx.isTetherSkinOwned(skin as TetherSkinDef);
  const equipped =
    subtab === 'earth'
      ? state.equippedEarthSkin === skin.id
      : subtab === 'boulder'
        ? state.equippedBoulderSkin === skin.id
        : subtab === 'nimbus'
          ? state.equippedNimbusSkin === skin.id
          : subtab === 'chrono'
            ? state.equippedChronoSkin === skin.id
            : state.equippedTetherSkin === skin.id;
  const key = `${subtab}:${skin.id}`;
  ctx.detail.replaceChildren();

  const heading = el('div', 'wardrobe-detail-heading', ctx.detail);
  const names = el('div', 'wardrobe-detail-names', heading);
  el('h2', '', names).textContent = skin.name;
  el('p', 'wardrobe-tagline', names).textContent = skin.tagline;

  const badges = el('div', 'wardrobe-detail-badges', heading);
  appendIssuedStampIfActive(ctx, badges, key);
  if (!owned) {
    const preview = el('span', 'wardrobe-preview-banner', badges);
    preview.textContent = `Previewing locked ${POWER_SUBTAB_LABELS[subtab]}`;
  }
  appendSwatchPips(badges, skin.swatch);

  const powerUnlocked = ctx.isPowerSubtabUnlocked(subtab);
  const progressionMet = isCosmeticProgressionMet(state, skin.requiredClearLevelId);
  if (!powerUnlocked) {
    const req = powerUnlockRequirement(subtab) ?? 'Unlock this power through Heaven HR progression.';
    el('p', 'wardrobe-requirement is-locked-equipment', ctx.detail).textContent =
      `Equipment Not Yet Issued — ${req}`;
  } else if (owned) {
    el('p', 'wardrobe-requirement is-owned-note', ctx.detail).textContent = 'In your locker.';
  } else if (skin.price === null) {
    const award = 'citationId' in skin ? ctx.citations.find(c => c.id === skin.citationId) : undefined;
    if (award) {
      const progress = ctx.progressForCitation(award, state);
      renderTrophyRequirement(ctx.detail, award, progress, ctx.onInspectCitation);
    } else {
      el('p', 'wardrobe-requirement', ctx.detail).textContent = 'Citation reward';
    }
  } else if (!progressionMet) {
    const req = cosmeticUnlockRequirement(skin.requiredClearLevelId) ?? 'Progress further in campaign';
    el('p', 'wardrobe-requirement is-locked-equipment', ctx.detail).textContent =
      `🔒 ${req} to unlock purchase · ★ ${skin.price}`;
  } else {
    el('p', 'wardrobe-requirement is-price-note', ctx.detail).textContent =
      `Costs ★ ${skin.price} (You have ★ ${state.goldStars})`;
  }

  delete ctx.equipButton.dataset.equipSkin;
  delete ctx.equipButton.dataset.equipPowerFx;
  delete ctx.equipButton.dataset.equipEarthSkin;
  delete ctx.equipButton.dataset.equipBoulderSkin;
  delete ctx.equipButton.dataset.equipNimbusSkin;
  delete ctx.equipButton.dataset.equipTetherSkin;
  delete ctx.equipButton.dataset.equipChronoSkin;
  delete ctx.equipButton.dataset.equipShrine;
  if (subtab === 'earth') ctx.equipButton.dataset.equipEarthSkin = skin.id;
  else if (subtab === 'boulder') ctx.equipButton.dataset.equipBoulderSkin = skin.id;
  else if (subtab === 'nimbus') ctx.equipButton.dataset.equipNimbusSkin = skin.id;
  else if (subtab === 'chrono') ctx.equipButton.dataset.equipChronoSkin = skin.id;
  else ctx.equipButton.dataset.equipTetherSkin = skin.id;
  if (!powerUnlocked) {
    ctx.equipButton.classList.remove('is-buy', 'is-trophy-locked', 'is-progression-locked');
    ctx.equipButton.textContent = 'Equipment Locked';
    ctx.equipButton.disabled = true;
    ctx.equipButton.title = powerUnlockRequirement(subtab) ?? 'Equipment not yet issued';
  } else {
    syncItemCta(ctx.equipButton, {
      owned,
      equipped,
      price: skin.price,
      isTrophy: skin.price === null,
      goldStars: state.goldStars,
      requiredClearLevelId: skin.requiredClearLevelId,
      progressionMet,
    });
  }
}

export function renderShrineDetail(ctx: ItemDetailContext, shrine: ShrineMonumentDef | undefined, state: Readonly<CareerState>) {
  if (!shrine) return;
  const owned = ctx.isShrineOwned(shrine);
  const equipped = state.equippedShrine === shrine.id;
  const citation = shrine.citationId ? ctx.citations.find((c) => c.id === shrine.citationId) : undefined;
  ctx.detail.replaceChildren();

  const heading = el('div', 'wardrobe-detail-heading', ctx.detail);
  const names = el('div', 'wardrobe-detail-names', heading);
  el('h2', '', names).textContent = shrine.name;
  el('p', 'wardrobe-tagline', names).textContent = shrine.tagline;

  const badges = el('div', 'wardrobe-detail-badges', heading);
  appendIssuedStampIfActive(ctx, badges, `shrines:${shrine.id}`);
  if (citation) {
    const trophyBadge = el('span', 'wardrobe-pillar is-sprint', badges);
    trophyBadge.textContent = '🏆 Trophy';
  }
  if (!owned) {
    const preview = el('span', 'wardrobe-preview-banner', badges);
    preview.textContent = 'Previewing locked shrine';
  }
  appendSwatchPips(badges, shrine.swatch);

  const progressionMet = isCosmeticProgressionMet(state, shrine.requiredClearLevelId);
  if (owned) {
    el('p', 'wardrobe-requirement is-owned-note', ctx.detail).textContent = 'In your locker.';
  } else if (citation) {
    const progress = ctx.progressForCitation(citation, state);
    renderTrophyRequirement(ctx.detail, citation, progress, ctx.onInspectCitation);
  } else if (!progressionMet && shrine.price !== null && shrine.price > 0) {
    const req = cosmeticUnlockRequirement(shrine.requiredClearLevelId) ?? 'Progress further in campaign';
    el('p', 'wardrobe-requirement is-locked-equipment', ctx.detail).textContent =
      `🔒 ${req} to unlock purchase · ★ ${shrine.price}`;
  } else if (shrine.price !== null && shrine.price > 0) {
    el('p', 'wardrobe-requirement is-price-note', ctx.detail).textContent =
      `Costs ★ ${shrine.price} (You have ★ ${state.goldStars})`;
  }

  ctx.equipButton.dataset.equipShrine = shrine.id;
  delete ctx.equipButton.dataset.equipSkin;
  delete ctx.equipButton.dataset.equipPowerFx;
  delete ctx.equipButton.dataset.equipEarthSkin;
  delete ctx.equipButton.dataset.equipBoulderSkin;
  delete ctx.equipButton.dataset.equipNimbusSkin;
  delete ctx.equipButton.dataset.equipTetherSkin;
  delete ctx.equipButton.dataset.equipChronoSkin;
  syncItemCta(ctx.equipButton, {
    owned,
    equipped,
    price: shrine.price,
    isTrophy: Boolean(citation),
    goldStars: state.goldStars,
    requiredClearLevelId: shrine.requiredClearLevelId,
    progressionMet,
  });
}

function renderTrophyRequirement(
  detail: HTMLElement,
  citation: CitationDef,
  progress: CitationProgress,
  onInspectCitation?: (citationId: CitationId) => void,
) {
  const card = el('div', 'wardrobe-citation is-compact', detail);
  card.dataset.citationId = citation.id;
  const top = el('div', 'wardrobe-citation-top', card);
  el('b', '', top).textContent = `Trophy: ${citation.title}`;
  el('span', 'wardrobe-progress-label', top).textContent = progress.label;
  if (onInspectCitation) {
    const jump = el('button', 'wardrobe-citation-jump', top);
    jump.type = 'button';
    jump.dataset.jumpCitation = citation.id;
    jump.textContent = 'View Citation ›';
    jump.addEventListener('click', () => onInspectCitation(citation.id));
  }
  el('p', 'wardrobe-requirement', card).textContent = citation.description;
  const meter = el('div', 'wardrobe-progress', card);
  meter.setAttribute('role', 'progressbar');
  meter.setAttribute('aria-label', `${citation.title} progress`);
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(progress.target));
  meter.setAttribute('aria-valuenow', String(progress.current));
  const fill = el('span', 'wardrobe-progress-fill', meter);
  fill.style.width = `${Math.min(100, (progress.current / Math.max(1, progress.target)) * 100)}%`;
}

function appendSwatchPips(parent: HTMLElement, swatch: { primary: string; secondary: string; accent: string }) {
  const row = el('span', 'locker-swatch-row', parent);
  row.setAttribute('aria-hidden', 'true');
  for (const color of [swatch.primary, swatch.secondary, swatch.accent]) {
    const dot = el('span', 'locker-swatch-dot', row);
    dot.style.background = color;
  }
}

export function syncItemCta(equipButton: HTMLButtonElement, opts: {
  owned: boolean;
  equipped: boolean;
  price: number | null;
  isTrophy: boolean;
  goldStars: number;
  requiredClearLevelId?: string;
  progressionMet?: boolean;
}) {
  const { owned, equipped, price, isTrophy, goldStars, requiredClearLevelId } = opts;
  equipButton.classList.remove('is-buy', 'is-trophy-locked', 'is-progression-locked');
  equipButton.title = '';

  if (owned) {
    if (equipped) {
      equipButton.textContent = 'Equipped ✓';
      equipButton.disabled = true;
    } else {
      equipButton.textContent = 'Equip';
      equipButton.disabled = false;
    }
    return;
  }

  if (isTrophy || price === null) {
    equipButton.textContent = 'Locked · Trophy';
    equipButton.disabled = true;
    equipButton.classList.add('is-trophy-locked');
    return;
  }

  if (opts.progressionMet === false) {
    const shortName = cosmeticLockShortName(requiredClearLevelId) ?? 'Locked';
    equipButton.textContent = `Clear ${shortName}`;
    equipButton.disabled = true;
    equipButton.classList.add('is-progression-locked');
    equipButton.title = cosmeticUnlockRequirement(requiredClearLevelId) ?? 'Locked behind campaign progression';
    return;
  }

  if (goldStars >= price) {
    equipButton.textContent = `Unlock · ★ ${price}`;
    equipButton.disabled = false;
    equipButton.classList.add('is-buy');
  } else {
    const shortfall = price - goldStars;
    equipButton.textContent = `Need ★ ${price}`;
    equipButton.disabled = true;
    equipButton.title = `Need ★ ${shortfall} more`;
  }
}
