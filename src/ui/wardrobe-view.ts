import { CATALOG, EQUIPMENT, type Piece, type Slot } from '../sim/cosmetic-sets';
import {
  COSMETIC_SLOTS,
  type CosmeticIdBySlot,
  type CosmeticPreviewPayload,
  type CosmeticSlot,
} from '../sim/cosmetic-slots';
import {
  BOULDER_SKINS,
  CHRONO_SKINS,
  CITATIONS,
  DIVINE_FX_THEMES,
  EARTH_SKINS,
  GARY_SKINS,
  NIMBUS_SKINS,
  SHRINE_MONUMENTS,
  TETHER_SKINS,
  citationProgress,
  citationTrophyLabel,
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
} from '../sim/citations';
import { GARY_SKIN_META } from '../sim/gary-skin-meta';
import { powerUnlockRequirement } from '../sim/progression';
import type { CareerStore } from './career-store';
import type { LockerFocusTarget } from './campaign-cta';
import { renderCitationsTab, renderPersonnelFile, type CareerDossierContext } from './wardrobe/career-dossier';
import { catalogTotal, renderItemTab, type ItemTabContext } from './wardrobe/item-tab';
import { buildLockerCards, type ItemDetailContext } from './wardrobe/locker-cards';
import {
  inspectPiece as inspectSetPiece,
  pieceCard as findPieceCard,
  renderCollections as renderCollectionsTab,
  type PieceCardLookup,
} from './wardrobe/sets-panel';
import {
  BOULDER_SLOT,
  CHRONO_SLOT,
  EARTH_SLOT,
  NIMBUS_SLOT,
  POWER_FX_SLOT,
  SHRINE_SLOT,
  SKIN_SLOT,
  TETHER_SLOT,
  equipOrBuyCosmetic,
  resolveEquippedSelection,
  selectCosmetic,
  type CosmeticCatalogs,
  type PrimaryActionProgress,
} from './wardrobe/slot-adapter';
import {
  CITATION_FILTER_ORDER,
  ITEM_FILTER_ORDER,
  POWER_STAGE_LABELS,
  POWER_SUBTAB_LABELS,
  POWER_SUBTAB_ORDER,
  TAB_LABELS,
  TAB_ORDER,
  el,
  type CareerPage,
  type CitationFilter,
  type ItemFilter,
  type LockerCardUi,
  type LockerTab,
  type PowerSkinSubtab,
  type WardrobeHooks,
} from './wardrobe/types';
import { WardrobeFx, prefersReducedMotion } from './wardrobe/wardrobe-fx';
import './wardrobe.css';

export type {
  PowerSkinSubtab,
  WardrobeHooks,
  LockerTab,
  CareerPage,
  ItemFilter,
  CitationFilter,
  LockerCardUi,
  SprintRecordsSnapshot,
} from './wardrobe/types';

/** Heaven HR Locker, also used for the Career personnel file. */
export class WardrobeView {
  readonly backButton: HTMLButtonElement;
  private readonly sets: HTMLElement;
  private readonly stageTools: HTMLElement;
  private readonly stageLabel: HTMLElement;
  private readonly compare: HTMLButtonElement;
  private comparing = false;
  private yaw = 0;
  private readonly root: HTMLElement;
  private readonly skins: readonly GarySkinDef[];
  private readonly powerFx: readonly PowerFxDef[];
  private readonly earthSkins: readonly EarthSkinDef[];
  private readonly boulderSkins: readonly BoulderSkinDef[];
  private readonly nimbusSkins: readonly NimbusSkinDef[];
  private readonly tetherSkins: readonly TetherSkinDef[];
  private readonly chronoSkins: readonly ChronoSkinDef[];
  private readonly shrines: readonly ShrineMonumentDef[];
  private readonly citations: readonly CitationDef[];

  private readonly starBankWrap: HTMLElement;
  private readonly starBank: HTMLElement;
  private readonly starBurst: HTMLElement;
  private readonly catButtons = new Map<LockerTab, HTMLButtonElement>();
  private readonly controls: HTMLElement;
  private readonly powerSubtabStrip: HTMLElement;
  private readonly powerSubtabButtons = new Map<PowerSkinSubtab, HTMLButtonElement>();
  private readonly itemFilterWrap: HTMLElement;
  private readonly itemFilterButtons = new Map<ItemFilter, HTMLButtonElement>();
  private readonly shuffleBtn: HTMLButtonElement;
  private readonly citationFilterWrap: HTMLElement;
  private readonly citationFilterButtons = new Map<CitationFilter, HTMLButtonElement>();

  private readonly scroll: HTMLElement;
  private readonly powerLockBanner: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly careerNav: HTMLElement;
  private readonly careerPages = new Map<CareerPage, HTMLButtonElement>();
  private readonly shiftNote: HTMLElement;
  private readonly careerStats: HTMLElement;
  private careerPage: CareerPage | null = null;
  private readonly careerLadder: HTMLElement;
  private readonly bountySpotlight: HTMLElement;
  private readonly citationsList: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly stageButton: HTMLButtonElement;
  private readonly equipButton: HTMLButtonElement;

  private readonly skinCards = new Map<GarySkinId, LockerCardUi>();
  private readonly powerCards = new Map<PowerFxId, LockerCardUi>();
  private readonly earthCards = new Map<EarthSkinId, LockerCardUi>();
  private readonly boulderCards = new Map<BoulderSkinId, LockerCardUi>();
  private readonly nimbusCards = new Map<NimbusSkinId, LockerCardUi>();
  private readonly tetherCards = new Map<TetherSkinId, LockerCardUi>();
  private readonly chronoCards = new Map<ChronoSkinId, LockerCardUi>();
  private readonly shrineCards = new Map<ShrineMonumentId, LockerCardUi>();

  private activeTab: LockerTab = 'gary';
  private activePowerSubtab: PowerSkinSubtab = 'gust';
  private itemFilter: ItemFilter = 'all';
  private citationFilter: CitationFilter = 'active';
  private focusedCitationId: string | null = null;
  private readonly selected: CosmeticIdBySlot;

  private open = false;
  private renderedGridKey = '';
  private sessionUnseenSkins = new Set<GarySkinId>();
  private sessionUnseenChronoSkins = new Set<ChronoSkinId>();
  private sessionUnseenShrines = new Set<ShrineMonumentId>();
  private sessionUnseenCitations = new Set<CitationId>();
  private readonly fx: WardrobeFx;

  constructor(root: HTMLElement, private readonly career: CareerStore, private readonly hooks: WardrobeHooks) {
    this.root = root;
    this.skins = hooks.skins ?? GARY_SKINS;
    this.powerFx = hooks.powerFx ?? DIVINE_FX_THEMES;
    this.earthSkins = hooks.earthSkins ?? EARTH_SKINS;
    this.boulderSkins = hooks.boulderSkins ?? BOULDER_SKINS;
    this.nimbusSkins = hooks.nimbusSkins ?? NIMBUS_SKINS;
    this.tetherSkins = hooks.tetherSkins ?? TETHER_SKINS;
    this.chronoSkins = hooks.chronoSkins ?? CHRONO_SKINS;
    this.shrines = hooks.shrines ?? SHRINE_MONUMENTS;
    this.citations = hooks.citations ?? CITATIONS;

    this.selected = resolveEquippedSelection(this.catalogs(), career.value);

    // ── Zone 1: Pinned Header (Star Bank, 4 Attached Folder Tabs, Sub-Controls)
    const top = el('div', 'wardrobe-top', root);
    const header = el('div', 'wardrobe-header', top);

    this.starBankWrap = el('div', 'wardrobe-star-bank-wrap', header);
    this.starBank = el('div', 'wardrobe-star-bank', this.starBankWrap);
    this.starBank.dataset.starBank = '';
    this.starBank.setAttribute('aria-live', 'polite');
    this.starBurst = el('span', 'wardrobe-star-burst', this.starBankWrap);
    this.starBurst.setAttribute('aria-hidden', 'true');
    this.fx = new WardrobeFx(this.starBank, this.starBurst, this.hooks, () => this.open);

    this.careerNav = el('div', 'career-nav', top);
    this.careerNav.setAttribute('role', 'group');
    this.careerNav.setAttribute('aria-label', 'Career sections');
    for (const page of ['Overview', 'Citations', 'Records', 'Promotions'] as const) {
      const button = el('button', 'career-page', this.careerNav);
      button.type = 'button';
      button.textContent = page;
      button.addEventListener('click', () => {
        this.careerPage = page;
        this.scroll.scrollTop = 0;
        this.hooks.onCue?.('paper');
        this.render();
      });
      this.careerPages.set(page, button);
    }

    const catTablist = el('div', 'wardrobe-cat-tabs', top);
    catTablist.setAttribute('role', 'tablist');
    catTablist.setAttribute('aria-label', 'Locker categories');
    for (const tabId of TAB_ORDER) {
      const tab = el('button', `wardrobe-cat-tab is-${tabId}`, catTablist);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.dataset.tab = tabId;
      tab.dataset.lockerTab = tabId;
      tab.setAttribute('aria-selected', String(tabId === this.activeTab));
      tab.tabIndex = tabId === this.activeTab ? 0 : -1;
      tab.textContent = TAB_LABELS[tabId];
      tab.addEventListener('click', () => this.setTab(tabId));
      tab.addEventListener('keydown', (event) => this.onTabKey(event, TAB_ORDER, tabId, (next) => {
        this.catButtons.get(next)?.focus();
        this.setTab(next);
      }));
      this.catButtons.set(tabId, tab);
    }

    const controls = el('div', 'wardrobe-controls', top);
    this.controls = controls;

    this.itemFilterWrap = el('div', 'wardrobe-filter-tabs', controls);
    this.itemFilterWrap.setAttribute('role', 'tablist');
    this.itemFilterWrap.setAttribute('aria-label', 'Filter locker items');
    for (const filter of ITEM_FILTER_ORDER) {
      const tab = el('button', 'wardrobe-filter-tab', this.itemFilterWrap);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.dataset.filter = filter;
      tab.setAttribute('aria-selected', String(filter === this.itemFilter));
      tab.tabIndex = filter === this.itemFilter ? 0 : -1;
      tab.addEventListener('click', () => this.setItemFilter(filter));
      tab.addEventListener('keydown', (event) => this.onTabKey(event, ITEM_FILTER_ORDER, filter, (next) => {
        this.itemFilterButtons.get(next)?.focus();
        this.setItemFilter(next);
      }));
      this.itemFilterButtons.set(filter, tab);
    }

    this.shuffleBtn = el('button', 'wardrobe-shuffle-btn', controls);
    this.shuffleBtn.type = 'button';
    this.shuffleBtn.dataset.shuffle = '';
    this.shuffleBtn.setAttribute('aria-pressed', 'false');
    this.shuffleBtn.addEventListener('click', () => this.toggleShuffle());

    this.powerSubtabStrip = el('div', 'wardrobe-power-subtabs', controls);
    this.powerSubtabStrip.setAttribute('role', 'tablist');
    this.powerSubtabStrip.setAttribute('aria-label', 'Power cosmetics');
    this.powerSubtabStrip.hidden = true;
    for (const subtab of POWER_SUBTAB_ORDER) {
      const tab = el('button', `wardrobe-power-subtab is-${subtab}`, this.powerSubtabStrip);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.dataset.powerSubtab = subtab;
      tab.setAttribute('aria-selected', String(subtab === this.activePowerSubtab));
      tab.tabIndex = subtab === this.activePowerSubtab ? 0 : -1;
      tab.textContent = POWER_SUBTAB_LABELS[subtab];
      tab.addEventListener('click', () => this.setPowerSubtab(subtab));
      tab.addEventListener('keydown', (event) => this.onTabKey(event, POWER_SUBTAB_ORDER, subtab, (next) => {
        this.powerSubtabButtons.get(next)?.focus();
        this.setPowerSubtab(next);
      }));
      this.powerSubtabButtons.set(subtab, tab);
    }

    this.citationFilterWrap = el('div', 'wardrobe-filter-tabs wardrobe-citation-filters', controls);
    this.citationFilterWrap.setAttribute('role', 'tablist');
    this.citationFilterWrap.setAttribute('aria-label', 'Filter Citations');
    this.citationFilterWrap.hidden = true;
    for (const filter of CITATION_FILTER_ORDER) {
      const tab = el('button', 'wardrobe-filter-tab', this.citationFilterWrap);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.dataset.citationFilter = filter;
      tab.setAttribute('aria-selected', String(filter === this.citationFilter));
      tab.tabIndex = filter === this.citationFilter ? 0 : -1;
      tab.addEventListener('click', () => this.setCitationFilter(filter));
      tab.addEventListener('keydown', (event) => this.onTabKey(event, CITATION_FILTER_ORDER, filter, (next) => {
        this.citationFilterButtons.get(next)?.focus();
        this.setCitationFilter(next);
      }));
      this.citationFilterButtons.set(filter, tab);
    }

    // ── Zone 2: Scrollable Middle (Locker-Door Grid OR HR Career Ladder + Bounty Spotlight + Slips)
    this.scroll = el('div', 'wardrobe-grid-scroll', root);
    this.scroll.addEventListener('scroll', () => this.updateScrollShadows());

    this.powerLockBanner = el('div', 'wardrobe-power-lock-banner', this.scroll);
    this.powerLockBanner.setAttribute('role', 'status');
    this.powerLockBanner.hidden = true;

    this.grid = el('div', 'wardrobe-grid', this.scroll);
    this.grid.setAttribute('role', 'list');
    this.grid.setAttribute('aria-label', 'Locker items');

    this.careerLadder = el('section', 'hr-career-ladder', this.scroll);
    this.careerLadder.setAttribute('aria-label', 'Heaven HR Career Ladder');
    this.careerLadder.hidden = true;

    this.careerStats = el('div', 'career-stats', this.scroll);
    this.bountySpotlight = el('section', 'bounty-spotlight', this.scroll);
    this.bountySpotlight.setAttribute('aria-label', 'Next payout bounty');
    this.bountySpotlight.hidden = true;

    this.shiftNote = el('aside', 'shift-note', this.scroll);
    this.citationsList = el('div', 'wardrobe-citations-list', this.scroll);
    this.citationsList.setAttribute('role', 'list');
    this.citationsList.setAttribute('aria-label', 'Career Citations');
    this.citationsList.hidden = true;

    this.empty = el('div', 'wardrobe-empty', this.scroll);
    this.empty.hidden = true;

    this.sets = el('div', 'collection-list', this.scroll);
    this.buildItemCards();

    this.stageTools = el('div', 'showcase-tools', hooks.stageHost ?? root);
    this.stageTools.hidden = true;
    this.stageLabel = el('strong', 'showcase-label', this.stageTools);
    this.stageLabel.setAttribute('aria-live', 'polite');
    const turn = (direction: number) => {
      this.yaw += direction * Math.PI / 4;
      this.syncShowcase();
    };
    const control = (label: string, title: string, action: () => void) => {
      const button = el('button', 'showcase-control', this.stageTools);
      button.type = 'button';
      button.textContent = label;
      button.title = title;
      button.setAttribute('aria-label', title);
      button.addEventListener('click', action);
      return button;
    };
    control('↶', 'Rotate left', () => turn(-1));
    this.compare = control('Compare', 'Compare with equipped item', () => {
      this.comparing = !this.comparing;
      this.syncStagePreviews(false, false, true);
    });
    control('↷', 'Rotate right', () => turn(1));

    // ── Zone 3: Pinned Footer Inspector & CTA Buttons
    const footer = el('div', 'wardrobe-footer', root);
    this.detail = el('div', 'wardrobe-detail', footer);
    this.detail.setAttribute('aria-live', 'polite');

    const actions = el('div', 'pause-buttons wardrobe-actions', footer);
    this.backButton = el('button', 'pause-action wardrobe-back-btn', actions);
    this.backButton.type = 'button';
    this.backButton.textContent = 'Back';
    this.backButton.addEventListener('click', () => this.hooks.onBack());

    this.stageButton = el('button', 'pause-action wardrobe-stage-btn', actions);
    this.stageButton.type = 'button';
    this.stageButton.hidden = true;
    this.stageButton.addEventListener('click', () => this.onStageAction());

    this.equipButton = el('button', 'pause-action primary wardrobe-equip-btn', actions);
    this.equipButton.type = 'button';
    this.equipButton.addEventListener('click', () => this.onPrimaryCta());

    career.subscribe(() => {
      if (this.open) this.render();
    });
    this.render();
  }

  get isOpen() {
    return this.open;
  }

  get selectedSkin() {
    return this.selected.gary;
  }

  get currentTab(): LockerTab {
    return this.activeTab;
  }

  private selectEquippedItems() {
    Object.assign(this.selected, resolveEquippedSelection(this.catalogs(), this.career.value));
  }

  show(tab: LockerTab = this.activeTab, focus?: LockerFocusTarget) {
    const targetTab = focus?.tab ?? tab;
    this.focusedCitationId = focus?.tab === 'citations' ? (focus.citationId ?? null) : null;
    this.careerPage =
      targetTab === 'citations'
        ? (focus?.tab === 'citations' && focus.citationId ? 'Citations' : 'Overview')
        : null;
    this.scroll.scrollTop = 0;
    this.activeTab = targetTab;
    this.open = true;
    this.yaw = 0;
    this.selectEquippedItems();
    if (focus) {
      if (focus.tab === 'gary') {
        if (focus.filter) this.itemFilter = focus.filter;
        if (focus.skinId) this.selected.gary = SKIN_SLOT.resolve(this.skins, focus.skinId);
      } else if (focus.tab === 'shrines') {
        if (focus.filter) this.itemFilter = focus.filter;
        if (focus.shrineId) this.selected.shrines = SHRINE_SLOT.resolve(this.shrines, focus.shrineId);
      } else if (focus.tab === 'powers') {
        this.activePowerSubtab = focus.powerSubtab;
        if (focus.filter) this.itemFilter = focus.filter;
        if (focus.powerSubtab === 'gust' && focus.powerFxId) {
          this.selected.gust = POWER_FX_SLOT.resolve(this.powerFx, focus.powerFxId);
        }
        if (focus.powerSubtab === 'earth' && focus.earthSkinId) {
          this.selected.earth = EARTH_SLOT.resolve(this.earthSkins, focus.earthSkinId);
        }
        if (focus.powerSubtab === 'boulder' && focus.boulderSkinId) {
          this.selected.boulder = BOULDER_SLOT.resolve(this.boulderSkins, focus.boulderSkinId);
        }
        if (focus.powerSubtab === 'nimbus' && focus.nimbusSkinId) {
          this.selected.nimbus = NIMBUS_SLOT.resolve(this.nimbusSkins, focus.nimbusSkinId);
        }
        if (focus.powerSubtab === 'tether' && focus.tetherSkinId) {
          this.selected.tether = TETHER_SLOT.resolve(this.tetherSkins, focus.tetherSkinId);
        }
        if (focus.powerSubtab === 'chrono' && focus.chronoSkinId) {
          this.selected.chrono = CHRONO_SLOT.resolve(this.chronoSkins, focus.chronoSkinId);
        }
      }
    }
    this.sessionUnseenSkins = new Set(this.career.value.unseenSkins);
    this.sessionUnseenChronoSkins = new Set(this.career.value.unseenChronoSkins);
    this.sessionUnseenShrines = new Set(this.career.value.unseenShrines);
    this.sessionUnseenCitations = new Set(this.career.value.unseenCitations);
    if (targetTab === 'citations') {
      const hasEarned = this.career.value.unlockedCitations.length > 0;
      this.citationFilter =
        focus?.tab === 'citations' && focus.citationFilter
          ? focus.citationFilter
          : (focus?.tab === 'citations' && focus.citationId) ||
              this.sessionUnseenCitations.size > 0 ||
              (this.careerPage !== null && hasEarned)
            ? 'all'
            : 'active';
    }
    // Keep Career's unseen Citations dot intact when opening the Locker on an item tab.
    this.career.markLockerSeen(this.activeTab === 'citations' ? 'career' : 'locker');
    this.syncStagePreviews(false);
    this.render();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (this.open) this.updateScrollShadows();
      });
    }
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.focusedCitationId = null;
    this.stageTools.hidden = true;
    this.comparing = false;
    this.sessionUnseenSkins.clear();
    this.sessionUnseenChronoSkins.clear();
    this.sessionUnseenShrines.clear();
    this.sessionUnseenCitations.clear();
    this.fx.clear();
    // Locked previews never escape the Locker or leak into the Title scene / next run.
    const equipped = this.career.value;
    const closed: Record<CosmeticSlot, CosmeticPreviewPayload & { triggerAnim?: boolean }> = {
      gary: { slot: 'gary', id: equipped.equippedSkin },
      gust: { slot: 'gust', id: equipped.equippedPowerFx, triggerAnim: false },
      earth: { slot: 'earth', id: null, triggerAnim: false },
      boulder: { slot: 'boulder', id: null, triggerAnim: false },
      nimbus: { slot: 'nimbus', id: null, triggerAnim: false },
      tether: { slot: 'tether', id: null, triggerAnim: false },
      chrono: { slot: 'chrono', id: null, triggerAnim: false },
      shrines: { slot: 'shrines', id: null },
    };
    for (const slot of COSMETIC_SLOTS) this.emitPreview(closed[slot]);
    this.hooks.onPrestigeHighlight?.(false);
  }

  // ------------------------------------------------------------------ card builders

  private buildItemCards() {
    buildLockerCards(
      {
        skinCards: this.skinCards,
        powerCards: this.powerCards,
        earthCards: this.earthCards,
        boulderCards: this.boulderCards,
        nimbusCards: this.nimbusCards,
        tetherCards: this.tetherCards,
        chronoCards: this.chronoCards,
        shrineCards: this.shrineCards,
      },
      {
        skins: this.skins,
        powerFx: this.powerFx,
        earthSkins: this.earthSkins,
        boulderSkins: this.boulderSkins,
        nimbusSkins: this.nimbusSkins,
        tetherSkins: this.tetherSkins,
        chronoSkins: this.chronoSkins,
        shrines: this.shrines,
      },
      {
        selectSkin: (id) => this.selectSkin(id),
        selectPowerFx: (id) => this.selectPowerFx(id),
        selectEarthSkin: (id) => this.selectEarthSkin(id),
        selectBoulderSkin: (id) => this.selectBoulderSkin(id),
        selectNimbusSkin: (id) => this.selectNimbusSkin(id),
        selectTetherSkin: (id) => this.selectTetherSkin(id),
        selectChronoSkin: (id) => this.selectChronoSkin(id),
        selectShrine: (id) => this.selectShrine(id),
        revealCard: (card) => this.revealCard(card),
      },
    );
  }

  // ------------------------------------------------------------------ navigation & actions

  private setTab(tab: LockerTab) {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.yaw = 0;
    if (tab === 'citations') {
      this.sessionUnseenCitations.clear();
      this.career.markLockerSeen('career');
    }
    this.scroll.scrollTop = 0;
    this.syncStagePreviews(false);
    this.hooks.onCue?.('paper');
    this.render();
  }

  private setItemFilter(filter: ItemFilter) {
    if (this.itemFilter === filter) return;
    this.itemFilter = filter;
    this.hooks.onCue?.('paper');
    this.render();
  }

  private setCitationFilter(filter: CitationFilter) {
    if (this.citationFilter === filter) return;
    this.citationFilter = filter;
    this.hooks.onCue?.('paper');
    this.render();
  }

  private setPowerSubtab(subtab: PowerSkinSubtab) {
    if (this.activePowerSubtab === subtab) return;
    this.activePowerSubtab = subtab;
    this.yaw = 0;
    this.scroll.scrollTop = 0;
    this.hooks.onCue?.('paper');
    this.syncStagePreviews(false, this.isPowerSubtabUnlocked(subtab));
    this.render();
  }

  private onTabKey<T extends string>(
    event: KeyboardEvent,
    order: readonly T[],
    current: T,
    activate: (next: T) => void,
  ) {
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (key !== 'arrowleft' && key !== 'arrowright' && key !== 'a' && key !== 'd') return;
    event.preventDefault();
    const forward = key === 'arrowright' || key === 'd';
    const idx = order.indexOf(current);
    const next = order[(idx + (forward ? 1 : order.length - 1)) % order.length];
    activate(next);
  }

  private selectSkin(skinId: GarySkinId) {
    selectCosmetic(SKIN_SLOT, this.skins, skinId, {
      state: this.career.value,
      selectedId: this.selected.gary,
      setSelectedId: (id) => { this.selected.gary = id; },
      clearUnseen: (id) => { this.sessionUnseenSkins.delete(id); },
      isEquipped: (id) => this.career.equippedSkin === id,
      equip: (id) => this.career.equipSkin(id),
      syncPreviews: () => this.syncStagePreviews(false),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onSelectionChanged: (owned, skin) =>
        this.hooks.onOutfit?.(!owned && skin.price !== null && skin.price > this.career.goldStars),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectPowerFx(fxId: PowerFxId) {
    selectCosmetic(POWER_FX_SLOT, this.powerFx, fxId, {
      state: this.career.value,
      selectedId: this.selected.gust,
      setSelectedId: (id) => { this.selected.gust = id; },
      isEquipped: (id) => this.career.equippedPowerFx === id,
      equip: (id) => this.career.equipPowerFx(id),
      syncPreviews: () => this.syncStagePreviews(true),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectEarthSkin(skinId: EarthSkinId) {
    selectCosmetic(EARTH_SLOT, this.earthSkins, skinId, {
      state: this.career.value,
      selectedId: this.selected.earth,
      setSelectedId: (id) => { this.selected.earth = id; },
      isEquipped: (id) => this.career.equippedEarthSkin === id,
      equip: (id) => this.career.equipEarthSkin(id),
      syncPreviews: () => this.syncStagePreviews(true),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectBoulderSkin(skinId: BoulderSkinId) {
    selectCosmetic(BOULDER_SLOT, this.boulderSkins, skinId, {
      state: this.career.value,
      selectedId: this.selected.boulder,
      setSelectedId: (id) => { this.selected.boulder = id; },
      isEquipped: (id) => this.career.equippedBoulderSkin === id,
      equip: (id) => this.career.equipBoulderSkin(id),
      syncPreviews: () => this.syncStagePreviews(true),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectNimbusSkin(skinId: NimbusSkinId) {
    selectCosmetic(NIMBUS_SLOT, this.nimbusSkins, skinId, {
      state: this.career.value,
      selectedId: this.selected.nimbus,
      setSelectedId: (id) => { this.selected.nimbus = id; },
      canEquip: () => this.isPowerSubtabUnlocked('nimbus'),
      isEquipped: (id) => this.career.equippedNimbusSkin === id,
      equip: (id) => this.career.equipNimbusSkin(id),
      syncPreviews: (unlocked) => this.syncStagePreviews(unlocked),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectTetherSkin(skinId: TetherSkinId) {
    selectCosmetic(TETHER_SLOT, this.tetherSkins, skinId, {
      state: this.career.value,
      selectedId: this.selected.tether,
      setSelectedId: (id) => { this.selected.tether = id; },
      canEquip: () => this.isPowerSubtabUnlocked('tether'),
      isEquipped: (id) => this.career.equippedTetherSkin === id,
      equip: (id) => this.career.equipTetherSkin(id),
      syncPreviews: (unlocked) => this.syncStagePreviews(unlocked),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectChronoSkin(skinId: ChronoSkinId) {
    selectCosmetic(CHRONO_SLOT, this.chronoSkins, skinId, {
      state: this.career.value,
      selectedId: this.selected.chrono,
      setSelectedId: (id) => { this.selected.chrono = id; },
      clearUnseen: (id) => { this.sessionUnseenChronoSkins.delete(id); },
      canEquip: () => this.isPowerSubtabUnlocked('chrono'),
      isEquipped: (id) => this.career.equippedChronoSkin === id,
      equip: (id) => this.career.equipChronoSkin(id),
      syncPreviews: (unlocked) => this.syncStagePreviews(unlocked),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private selectShrine(shrineId: ShrineMonumentId) {
    selectCosmetic(SHRINE_SLOT, this.shrines, shrineId, {
      state: this.career.value,
      selectedId: this.selected.shrines,
      setSelectedId: (id) => { this.selected.shrines = id; },
      clearUnseen: (id) => { this.sessionUnseenShrines.delete(id); },
      isEquipped: (id) => this.career.equippedShrine === id,
      equip: (id) => this.career.equipShrine(id),
      syncPreviews: () => this.syncStagePreviews(false),
      onCue: (cue) => this.hooks.onCue?.(cue),
      onCelebrate: (kind) => this.hooks.onCelebrate?.(kind),
      render: () => this.render(),
    });
  }

  private callTestPowerSkin(subtab: Exclude<PowerSkinSubtab, 'gust'>, skinId: string) {
    const hook = this.hooks.onTestPowerSkin;
    if (hook) {
      if (hook.length === 1) hook(skinId);
      else hook(subtab, skinId);
      return;
    }
    if (subtab === 'earth') this.emitPreview({ slot: 'earth', id: skinId as EarthSkinId, triggerAnim: true });
    else if (subtab === 'boulder') this.emitPreview({ slot: 'boulder', id: skinId as BoulderSkinId, triggerAnim: true });
    else if (subtab === 'nimbus') this.emitPreview({ slot: 'nimbus', id: skinId as NimbusSkinId, triggerAnim: true });
    else if (subtab === 'chrono') this.emitPreview({ slot: 'chrono', id: skinId as ChronoSkinId, triggerAnim: true });
    else this.emitPreview({ slot: 'tether', id: skinId as TetherSkinId, triggerAnim: true });
  }

  private onStageAction() {
    if (this.comparing) this.syncStagePreviews(false);
    if (this.activeTab === 'gary') {
      this.hooks.onCue?.('paper');
      this.hooks.onPoseGary?.();
    } else if (this.activeTab === 'powers') {
      if (!this.isPowerSubtabUnlocked(this.activePowerSubtab)) return;
      this.hooks.onCue?.('paper');
      if (this.activePowerSubtab === 'gust') {
        this.hooks.onTestPowerFx?.(this.selected.gust);
      } else if (this.activePowerSubtab === 'earth') {
        this.callTestPowerSkin('earth', this.selected.earth);
      } else if (this.activePowerSubtab === 'boulder') {
        this.callTestPowerSkin('boulder', this.selected.boulder);
      } else if (this.activePowerSubtab === 'nimbus') {
        this.callTestPowerSkin('nimbus', this.selected.nimbus);
      } else if (this.activePowerSubtab === 'tether') {
        this.callTestPowerSkin('tether', this.selected.tether);
      } else {
        this.callTestPowerSkin('chrono', this.selected.chrono);
      }
    }
  }

  private onPrimaryCta() {
    if (this.equipButton.disabled) return;
    const progress: PrimaryActionProgress = {
      acted: false,
      bought: false,
      equippedNew: false,
      boughtKey: null,
    };
    const prevStars = this.career.goldStars;
    const state = this.career.value;
    const onCue = (cue: 'paper' | 'stamp') => this.hooks.onCue?.(cue);

    if (this.activeTab === 'gary') {
      const applied = equipOrBuyCosmetic(SKIN_SLOT, this.skins, this.selected.gary, 'gary', progress, {
        state,
        isEquipped: (id) => this.career.equippedSkin === id,
        equip: (id) => this.career.equipSkin(id),
        buy: (id) => this.career.buySkin(id),
        onCue,
      });
      if (!applied) return;
      this.syncStagePreviews(false);
    } else if (this.activeTab === 'powers') {
      if (this.activePowerSubtab === 'gust') {
        const applied = equipOrBuyCosmetic(POWER_FX_SLOT, this.powerFx, this.selected.gust, 'powers', progress, {
          state,
          isEquipped: (id) => this.career.equippedPowerFx === id,
          equip: (id) => this.career.equipPowerFx(id),
          buy: (id) => this.career.buyPowerFx(id),
          onCue,
        });
        if (!applied) return;
      } else if (this.activePowerSubtab === 'earth') {
        const applied = equipOrBuyCosmetic(EARTH_SLOT, this.earthSkins, this.selected.earth, 'earth', progress, {
          state,
          isEquipped: (id) => this.career.equippedEarthSkin === id,
          equip: (id) => this.career.equipEarthSkin(id),
          buy: (id) => this.career.buyEarthSkin(id),
          onCue,
        });
        if (!applied) return;
      } else if (this.activePowerSubtab === 'boulder') {
        const applied = equipOrBuyCosmetic(BOULDER_SLOT, this.boulderSkins, this.selected.boulder, 'boulder', progress, {
          state,
          isEquipped: (id) => this.career.equippedBoulderSkin === id,
          equip: (id) => this.career.equipBoulderSkin(id),
          buy: (id) => this.career.buyBoulderSkin(id),
          onCue,
        });
        if (!applied) return;
      } else if (this.activePowerSubtab === 'nimbus') {
        const applied = equipOrBuyCosmetic(NIMBUS_SLOT, this.nimbusSkins, this.selected.nimbus, 'nimbus', progress, {
          state,
          canAct: () => this.isPowerSubtabUnlocked('nimbus'),
          isEquipped: (id) => this.career.equippedNimbusSkin === id,
          equip: (id) => this.career.equipNimbusSkin(id),
          buy: (id) => this.career.buyNimbusSkin(id),
          onCue,
        });
        if (!applied) return;
      } else if (this.activePowerSubtab === 'tether') {
        const applied = equipOrBuyCosmetic(TETHER_SLOT, this.tetherSkins, this.selected.tether, 'tether', progress, {
          state,
          canAct: () => this.isPowerSubtabUnlocked('tether'),
          isEquipped: (id) => this.career.equippedTetherSkin === id,
          equip: (id) => this.career.equipTetherSkin(id),
          buy: (id) => this.career.buyTetherSkin(id),
          onCue,
        });
        if (!applied) return;
      } else {
        const applied = equipOrBuyCosmetic(CHRONO_SLOT, this.chronoSkins, this.selected.chrono, 'chrono', progress, {
          state,
          canAct: () => this.isPowerSubtabUnlocked('chrono'),
          isEquipped: (id) => this.career.equippedChronoSkin === id,
          equip: (id) => this.career.equipChronoSkin(id),
          buy: (id) => this.career.buyChronoSkin(id),
          onCue,
        });
        if (!applied) return;
      }
      this.syncStagePreviews(progress.bought || progress.equippedNew);
    } else if (this.activeTab === 'shrines') {
      const applied = equipOrBuyCosmetic(SHRINE_SLOT, this.shrines, this.selected.shrines, 'shrines', progress, {
        state,
        isEquipped: (id) => this.career.equippedShrine === id,
        equip: (id) => this.career.equipShrine(id),
        buy: (id) => this.career.buyShrine(id),
        onCue,
      });
      if (!applied) return;
      this.syncStagePreviews(false);
    }

    if (progress.bought && progress.boughtKey) {
      // Buying from the purchasable/locked filter moves straight to Owned so the newly equipped item stays visible.
      if (this.itemFilter === 'locked') this.itemFilter = 'owned';
      this.fx.triggerIssuedStamp(progress.boughtKey);
      this.fx.animateStarPurchase(prevStars, this.career.goldStars);
      this.hooks.onCelebrate?.('buy');
      this.render();
    } else if (progress.equippedNew) {
      this.hooks.onCelebrate?.('equip');
      this.render();
    } else if (!progress.acted) {
      this.render();
    }

    if (progress.acted && this.equipButton.disabled) {
      this.restoreFocusAfterCta();
    }
  }

  private restoreFocusAfterCta() {
    const activeCard =
      this.activeTab === 'gary'
        ? this.skinCards.get(this.selected.gary)?.button
        : this.activeTab === 'powers'
          ? this.activePowerCard()?.button
          : this.activeTab === 'shrines'
            ? this.shrineCards.get(this.selected.shrines)?.button
            : undefined;
    if (activeCard && this.grid.contains(activeCard) && !this.grid.hidden) {
      this.revealCard(activeCard);
      activeCard.focus();
    } else {
      this.backButton.focus();
    }
  }

  private activePowerCard(): LockerCardUi | undefined {
    if (this.activePowerSubtab === 'gust') return this.powerCards.get(this.selected.gust);
    if (this.activePowerSubtab === 'earth') return this.earthCards.get(this.selected.earth);
    if (this.activePowerSubtab === 'boulder') return this.boulderCards.get(this.selected.boulder);
    if (this.activePowerSubtab === 'nimbus') return this.nimbusCards.get(this.selected.nimbus);
    if (this.activePowerSubtab === 'chrono') return this.chronoCards.get(this.selected.chrono);
    return this.tetherCards.get(this.selected.tether);
  }

  private toggleShuffle() {
    const ownedCount = this.skins.filter((skin) => this.isSkinOwned(skin)).length;
    if (ownedCount < 2) return;
    const next = !this.career.value.shuffleUnlocked;
    const applied = this.career.setShuffleUnlocked(next);
    this.hooks.onCue?.(applied ? 'stamp' : 'paper');
    this.render();
  }

  private get slot(): Slot | null {
    if (this.activeTab === 'powers') return this.activePowerSubtab;
    if (this.activeTab === 'gary' || this.activeTab === 'shrines') return this.activeTab;
    return null;
  }

  private selection(): CosmeticIdBySlot {
    return this.selected;
  }

  private syncShowcase() {
    const slot = this.slot;
    this.stageTools.hidden = !this.open || !this.hasLiveStage() || !slot;
    if (!this.open || !this.hasLiveStage()) return;
    if (!slot) {
      const color = this.career.collection?.color ?? 0xffc24d;
      this.hooks.onShowcase?.(0, '#' + color.toString(16).padStart(6, '0'));
      return;
    }
    const selected = this.selection()[slot];
    const equipped = this.career.value[EQUIPMENT[slot]];
    const id = this.comparing ? equipped : selected;
    const item = CATALOG[slot].find(entry => entry.id === id);
    const tint = item && 'swatch' in item ? item.swatch.primary : GARY_SKIN_META[this.comparing ? this.career.equippedSkin : this.selected.gary]?.swatch.shirt ?? '#ffd363';
    this.stageLabel.textContent = (this.comparing ? 'Equipped · ' : '') + (item?.name ?? id);
    this.compare.disabled = selected === equipped;
    this.compare.textContent = this.comparing ? 'Show selection' : selected === equipped ? 'Equipped ✓' : 'Compare';
    this.compare.setAttribute('aria-pressed', String(this.comparing));
    this.hooks.onShowcase?.(this.yaw, tint);
  }

  private previewActive(): boolean {
    return this.open && this.hasLiveStage();
  }

  private emitPreview(preview: CosmeticPreviewPayload & { triggerAnim?: boolean }): void {
    const active = this.previewActive();
    this.hooks.onPreviewCosmetic?.({ ...preview, active } as CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean });
    // Compatibility fan-out for callers still using the old per-slot hooks.
    switch (preview.slot) {
      case 'gary':
        this.hooks.onPreview?.(preview.id);
        break;
      case 'gust':
        this.hooks.onPreviewPowerFx?.(preview.id, Boolean(preview.triggerAnim));
        break;
      case 'earth':
        this.hooks.onPreviewEarthSkin?.(preview.id, Boolean(preview.triggerAnim));
        break;
      case 'boulder':
        this.hooks.onPreviewBoulderSkin?.(preview.id, Boolean(preview.triggerAnim));
        break;
      case 'nimbus':
        this.hooks.onPreviewNimbusSkin?.(preview.id, Boolean(preview.triggerAnim));
        break;
      case 'tether':
        this.hooks.onPreviewTetherSkin?.(preview.id, Boolean(preview.triggerAnim));
        break;
      case 'chrono':
        this.hooks.onPreviewChronoSkin?.(preview.id, Boolean(preview.triggerAnim));
        break;
      case 'shrines':
        this.hooks.onPreviewShrine?.(preview.id);
        break;
    }
  }

  private syncStagePreviews(firePowerDemo: boolean, triggerPowerAnim = firePowerDemo, keepComparison = false) {
    if (!this.open) return;
    if (!keepComparison) this.comparing = false;
    const selected = this.selection();
    const state = this.career.value;
    const power = this.activeTab === 'powers' ? this.activePowerSubtab : null;
    const animate = Boolean(power && triggerPowerAnim && this.isPowerSubtabUnlocked(power));
    const id = <K extends Slot>(slot: K): CosmeticIdBySlot[K] =>
      (this.comparing ? state[EQUIPMENT[slot]] : selected[slot]) as CosmeticIdBySlot[K];
    const gary = this.activeTab === 'gary' ? id('gary') : state.equippedSkin;
    const gust = power === 'gust' ? id('gust') : state.equippedPowerFx;
    const shrine = this.activeTab === 'shrines' ? id('shrines') : null;
    const previews: Record<CosmeticSlot, CosmeticPreviewPayload & { triggerAnim?: boolean }> = {
      gary: { slot: 'gary', id: gary },
      gust: {
        slot: 'gust',
        id: gust,
        triggerAnim: power === 'gust' && (firePowerDemo || keepComparison),
      },
      earth: { slot: 'earth', id: power === 'earth' ? id('earth') : null, triggerAnim: power === 'earth' && animate },
      boulder: { slot: 'boulder', id: power === 'boulder' ? id('boulder') : null, triggerAnim: power === 'boulder' && animate },
      nimbus: { slot: 'nimbus', id: power === 'nimbus' ? id('nimbus') : null, triggerAnim: power === 'nimbus' && animate },
      tether: { slot: 'tether', id: power === 'tether' ? id('tether') : null, triggerAnim: power === 'tether' && animate },
      chrono: { slot: 'chrono', id: power === 'chrono' ? id('chrono') : null, triggerAnim: power === 'chrono' && animate },
      shrines: { slot: 'shrines', id: shrine },
    };
    for (const slot of COSMETIC_SLOTS) this.emitPreview(previews[slot]);
    this.hooks.onPrestigeHighlight?.((this.activeTab === 'gary' && (gary === 'silver' || gary === 'deity')) || shrine === 'goldengary');
    this.syncShowcase();
  }

  private renderCollections(state: Readonly<CareerState>) {
    renderCollectionsTab({
      sets: this.sets,
      detail: this.detail,
      career: this.career,
      pieceCard: (piece) => findPieceCard(piece, this.pieceCardLookup()),
      inspectPiece: (piece) => this.inspectPiece(piece),
      equipCollection: (set) => {
        if (this.career.equipCollection(set)) {
          this.selectEquippedItems();
          this.syncStagePreviews(false);
          this.hooks.onCue?.('stamp');
          this.hooks.onCelebrate?.('equip');
        }
      },
    }, state);
  }

  private pieceCardLookup(): PieceCardLookup {
    return {
      skinCards: this.skinCards,
      powerCards: this.powerCards,
      earthCards: this.earthCards,
      boulderCards: this.boulderCards,
      nimbusCards: this.nimbusCards,
      tetherCards: this.tetherCards,
      chronoCards: this.chronoCards,
      shrineCards: this.shrineCards,
    };
  }

  private inspectPiece(piece: Piece) {
    inspectSetPiece(piece, {
      resetFilterAndYaw: () => {
        this.itemFilter = 'all';
        this.yaw = 0;
      },
      selectGary: (id) => {
        this.selected.gary = id;
        this.activeTab = 'gary';
      },
      selectShrine: (id) => {
        this.selected.shrines = id;
        this.activeTab = 'shrines';
      },
      selectPowerFx: (id) => {
        this.activeTab = 'powers';
        this.activePowerSubtab = 'gust';
        this.selected.gust = id;
      },
      selectEarthSkin: (id) => {
        this.activeTab = 'powers';
        this.activePowerSubtab = 'earth';
        this.selected.earth = id;
      },
      selectBoulderSkin: (id) => {
        this.activeTab = 'powers';
        this.activePowerSubtab = 'boulder';
        this.selected.boulder = id;
      },
      selectNimbusSkin: (id) => {
        this.activeTab = 'powers';
        this.activePowerSubtab = 'nimbus';
        this.selected.nimbus = id;
      },
      selectTetherSkin: (id) => {
        this.activeTab = 'powers';
        this.activePowerSubtab = 'tether';
        this.selected.tether = id;
      },
      selectChronoSkin: (id) => {
        this.activeTab = 'powers';
        this.activePowerSubtab = 'chrono';
        this.selected.chrono = id;
      },
      finish: () => {
        this.syncStagePreviews(true);
        this.render();
        this.restoreFocusAfterCta();
      },
    });
  }

  private hasLiveStage(): boolean {
    return this.hooks.hasStage?.() ?? false;
  }

  // ------------------------------------------------------------------ lookups & predicates

  private catalogs(): CosmeticCatalogs {
    return {
      skins: this.skins,
      powerFx: this.powerFx,
      earthSkins: this.earthSkins,
      boulderSkins: this.boulderSkins,
      nimbusSkins: this.nimbusSkins,
      tetherSkins: this.tetherSkins,
      chronoSkins: this.chronoSkins,
      shrines: this.shrines,
    };
  }

  private isSkinOwned(skin: GarySkinDef | undefined): boolean {
    return SKIN_SLOT.isOwned(this.career.value, skin);
  }

  private isPowerFxOwned(fx: PowerFxDef | undefined): boolean {
    return POWER_FX_SLOT.isOwned(this.career.value, fx);
  }

  private isEarthSkinOwned(skin: EarthSkinDef | undefined): boolean {
    return EARTH_SLOT.isOwned(this.career.value, skin);
  }

  private isBoulderSkinOwned(skin: BoulderSkinDef | undefined): boolean {
    return BOULDER_SLOT.isOwned(this.career.value, skin);
  }

  private isNimbusSkinOwned(skin: NimbusSkinDef | undefined): boolean {
    return NIMBUS_SLOT.isOwned(this.career.value, skin);
  }

  private isTetherSkinOwned(skin: TetherSkinDef | undefined): boolean {
    return TETHER_SLOT.isOwned(this.career.value, skin);
  }

  private isChronoSkinOwned(skin: ChronoSkinDef | undefined): boolean {
    return CHRONO_SLOT.isOwned(this.career.value, skin);
  }

  private isPowerSubtabUnlocked(subtab: PowerSkinSubtab): boolean {
    return this.career.isPowerUnlocked(subtab);
  }

  private isShrineOwned(shrine: ShrineMonumentDef | undefined): boolean {
    return SHRINE_SLOT.isOwned(this.career.value, shrine);
  }

  private progressForCitation(citation: CitationDef, state: CareerState = this.career.value): CitationProgress {
    if (CITATIONS.some((entry) => entry.id === citation.id)) {
      return citationProgress(state, citation.id, this.hooks.getSprintRecords());
    }
    const unlocked = state.unlockedCitations.includes(citation.id);
    const target = Math.max(1, citation.targetCount);
    const current = unlocked ? target : 0;
    return { current, target, done: unlocked, label: `${current} / ${target}` };
  }

  private revealCard(card: HTMLElement) {
    if (typeof card.scrollIntoView !== 'function') return;
    card.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion(this.hooks) ? 'auto' : 'smooth' });
  }

  private updateScrollShadows() {
    const top = this.scroll.scrollTop > 1;
    const contentHeight = this.scroll.scrollHeight ?? 0;
    const viewportHeight = this.scroll.clientHeight ?? 0;
    const bottom = contentHeight - viewportHeight - this.scroll.scrollTop > 1;
    this.scroll.classList.toggle('has-scroll-top', top);
    this.scroll.classList.toggle('has-scroll-bottom', bottom);
  }

  // ------------------------------------------------------------------ rendering

  private render() {
    const state = this.career.value;
    this.root.dataset.activeTab = this.activeTab;
    this.root.dataset.page = this.careerPage ?? 'Locker';
    this.careerNav.hidden = !this.careerPage;
    this.shiftNote.hidden = this.careerPage !== 'Overview';
    this.careerStats.hidden = this.careerPage !== 'Overview' && this.careerPage !== 'Records';
    const earnedCitations = state.unlockedCitations.length;
    for (const [page, button] of this.careerPages) {
      button.setAttribute('aria-pressed', String(page === this.careerPage));
      if (page === 'Citations') {
        button.textContent = earnedCitations > 0
          ? `Citations · ${earnedCitations}/${this.citations.length}`
          : 'Citations';
      }
    }

    if (!this.fx.isBankAnimating) {
      this.starBank.textContent = `★ ${state.goldStars}`;
    }
    this.starBank.setAttribute('aria-label', `Gold Star balance: ${state.goldStars} stars`);

    for (const [tabId, button] of this.catButtons) {
      const active = tabId === this.activeTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      if (tabId === 'citations') {
        button.textContent = earnedCitations > 0
          ? `${TAB_LABELS.citations} (${earnedCitations}/${this.citations.length})`
          : TAB_LABELS.citations;
      }
      const hasUnseen =
        (tabId === 'gary' && (state.unseenSkins.length > 0 || this.sessionUnseenSkins.size > 0)) ||
        (tabId === 'powers' && (state.unseenChronoSkins.length > 0 || this.sessionUnseenChronoSkins.size > 0)) ||
        (tabId === 'shrines' && (state.unseenShrines.length > 0 || this.sessionUnseenShrines.size > 0)) ||
        (tabId === 'citations' && (state.unseenCitations.length > 0 || this.sessionUnseenCitations.size > 0));
      button.classList.toggle('has-unseen', hasUnseen);
    }

    const isCitations = this.activeTab === 'citations';
    const showShuffle = this.activeTab === 'gary';
    const showPowerSubtabs = this.activeTab === 'powers';
    const showItemFilters = !isCitations && catalogTotal(this.itemTabContext()) > 6;
    this.itemFilterWrap.hidden = !showItemFilters;
    this.shuffleBtn.hidden = !showShuffle;
    this.powerSubtabStrip.hidden = !showPowerSubtabs;
    this.citationFilterWrap.hidden = !isCitations;
    this.controls.hidden = !showItemFilters && !showShuffle && !showPowerSubtabs && !isCitations;
    if (this.careerPage && this.careerPage !== 'Citations') this.controls.hidden = true;
    this.root.classList.toggle('no-controls', this.controls.hidden);
    for (const [subtab, button] of this.powerSubtabButtons) {
      const active = subtab === this.activePowerSubtab;
      const unlocked = this.isPowerSubtabUnlocked(subtab);
      button.classList.toggle('is-active', active);
      button.classList.toggle('is-power-locked', !unlocked);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      button.textContent = unlocked ? POWER_SUBTAB_LABELS[subtab] : `${POWER_SUBTAB_LABELS[subtab]} 🔒`;
      const lockReq = unlocked ? null : powerUnlockRequirement(subtab);
      button.title = lockReq ?? POWER_SUBTAB_LABELS[subtab];
      const subtabUnseen =
        subtab === 'chrono' && (state.unseenChronoSkins.length > 0 || this.sessionUnseenChronoSkins.size > 0);
      button.classList.toggle('has-unseen', subtabUnseen);
    }

    this.syncStageButton();

    const sets = this.activeTab === 'sets';
    this.sets.hidden = !sets;
    this.syncShowcase();
    if (sets) {
      this.powerLockBanner.hidden = this.grid.hidden = this.empty.hidden = true;
      this.careerLadder.hidden = this.bountySpotlight.hidden = this.citationsList.hidden = true;
      this.equipButton.hidden = true;
      this.renderCollections(state);
    } else if (isCitations) {
      this.powerLockBanner.hidden = true;
      this.grid.hidden = true;
      this.careerLadder.hidden = false;
      this.citationsList.hidden = false;
      this.equipButton.hidden = true;
      const dossier = this.careerDossierContext();
      renderCitationsTab(dossier, state);
      if (this.careerPage) renderPersonnelFile(dossier, state);
    } else {
      this.careerLadder.hidden = true;
      this.bountySpotlight.hidden = true;
      this.citationsList.hidden = true;
      this.equipButton.hidden = false;
      renderItemTab(this.itemTabContext(), state);
    }

    this.updateScrollShadows();
  }

  private syncStageButton() {
    const canStage = this.hasLiveStage();
    if (canStage && this.activeTab === 'gary') {
      this.stageButton.hidden = false;
      this.stageButton.disabled = false;
      this.stageButton.title = '';
      this.stageButton.textContent = 'Pose!';
      this.stageButton.dataset.stageAction = 'pose';
      this.stageButton.setAttribute('aria-label', 'Cycle Gary pose on the 3D stage');
    } else if (canStage && this.activeTab === 'powers') {
      const unlocked = this.isPowerSubtabUnlocked(this.activePowerSubtab);
      this.stageButton.hidden = false;
      this.stageButton.disabled = !unlocked;
      this.stageButton.title = unlocked ? '' : (powerUnlockRequirement(this.activePowerSubtab) ?? 'Power locked');
      this.stageButton.textContent = POWER_STAGE_LABELS[this.activePowerSubtab];
      this.stageButton.dataset.stageAction = `test-${this.activePowerSubtab}`;
      this.stageButton.setAttribute(
        'aria-label',
        unlocked
          ? `Preview selected ${POWER_SUBTAB_LABELS[this.activePowerSubtab]} cosmetic on the 3D stage`
          : `${POWER_STAGE_LABELS[this.activePowerSubtab]} locked`,
      );
    } else {
      this.stageButton.hidden = true;
      this.stageButton.disabled = false;
      this.stageButton.title = '';
      delete this.stageButton.dataset.stageAction;
    }
  }

  private itemTabContext(): ItemTabContext {
    const view = this;
    return {
      career: this.career,
      get activeTab() { return view.activeTab; },
      get activePowerSubtab() { return view.activePowerSubtab; },
      get itemFilter() { return view.itemFilter; },
      set itemFilter(filter: ItemFilter) { view.itemFilter = filter; },
      get issuedKey() { return view.fx.currentIssuedKey; },
      selected: this.selected,
      catalogs: this.catalogs(),
      skinCards: this.skinCards,
      powerCards: this.powerCards,
      earthCards: this.earthCards,
      boulderCards: this.boulderCards,
      nimbusCards: this.nimbusCards,
      tetherCards: this.tetherCards,
      chronoCards: this.chronoCards,
      shrineCards: this.shrineCards,
      get sessionUnseenSkins() { return view.sessionUnseenSkins; },
      get sessionUnseenChronoSkins() { return view.sessionUnseenChronoSkins; },
      get sessionUnseenShrines() { return view.sessionUnseenShrines; },
      powerLockBanner: this.powerLockBanner,
      grid: this.grid,
      empty: this.empty,
      itemFilterWrap: this.itemFilterWrap,
      itemFilterButtons: this.itemFilterButtons,
      shuffleBtn: this.shuffleBtn,
      get renderedGridKey() { return view.renderedGridKey; },
      set renderedGridKey(key: string) { view.renderedGridKey = key; },
      syncStagePreviews: (firePowerDemo: boolean) => this.syncStagePreviews(firePowerDemo),
      itemDetailContext: () => this.itemDetailContext(),
      markIssuedCard: (button: HTMLButtonElement) => this.fx.markIssuedCard(button),
    };
  }

  // ------------------------------------------------------------------ detail & career contexts

  private itemDetailContext(): ItemDetailContext {
    return {
      detail: this.detail,
      equipButton: this.equipButton,
      citations: this.citations,
      issuedKey: this.fx.currentIssuedKey,
      setIssuedStampEl: (stamp) => { this.fx.setIssuedStampEl(stamp); },
      progressForCitation: (citation, state) => this.progressForCitation(citation, state),
      isSkinOwned: (skin) => this.isSkinOwned(skin),
      isPowerFxOwned: (fx) => this.isPowerFxOwned(fx),
      isEarthSkinOwned: (skin) => this.isEarthSkinOwned(skin),
      isBoulderSkinOwned: (skin) => this.isBoulderSkinOwned(skin),
      isNimbusSkinOwned: (skin) => this.isNimbusSkinOwned(skin),
      isTetherSkinOwned: (skin) => this.isTetherSkinOwned(skin),
      isChronoSkinOwned: (skin) => this.isChronoSkinOwned(skin),
      isShrineOwned: (shrine) => this.isShrineOwned(shrine),
      isPowerSubtabUnlocked: (subtab) => this.isPowerSubtabUnlocked(subtab),
      onInspectCitation: (citationId) => this.jumpToCitation(citationId, 'all'),
    };
  }

  private jumpToCitation(citationId?: CitationId, filter: CitationFilter = 'all') {
    this.activeTab = 'citations';
    if (this.careerPage) this.careerPage = 'Citations';
    this.focusedCitationId = citationId ?? null;
    this.citationFilter = filter;
    this.sessionUnseenCitations.clear();
    this.career.markLockerSeen('career');
    this.scroll.scrollTop = 0;
    this.syncStagePreviews(false);
    this.hooks.onCue?.('paper');
    this.render();
  }

  private careerDossierContext(): CareerDossierContext {
    return {
      careerLadder: this.careerLadder,
      shiftNote: this.shiftNote,
      careerStats: this.careerStats,
      bountySpotlight: this.bountySpotlight,
      citationsList: this.citationsList,
      empty: this.empty,
      detail: this.detail,
      citationFilterButtons: this.citationFilterButtons,
      careerPage: this.careerPage,
      citationFilter: this.citationFilter,
      focusedCitationId: this.focusedCitationId,
      sessionUnseenCitations: this.sessionUnseenCitations,
      citations: this.citations,
      career: this.career,
      hooks: this.hooks,
      progressForCitation: (citation, state) => this.progressForCitation(citation, state),
      openCitation: (citationId, filter) => this.jumpToCitation(citationId, filter),
    };
  }
}

export function citationSkinName(id: CitationId): string {
  const citation = CITATIONS.find((entry) => entry.id === id);
  return citation ? (citationTrophyLabel(citation) ?? citation.title) : 'Locker reward';
}

