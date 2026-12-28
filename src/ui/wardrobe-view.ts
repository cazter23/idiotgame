import { CATALOG, COLLECTIONS, EQUIPMENT, pieceOwned, type Piece, type Slot } from '../sim/cosmetic-sets';
import {
  COSMETIC_SLOTS,
  type CosmeticIdBySlot,
  type CosmeticPreviewPayload,
  type CosmeticSlot,
} from '../sim/cosmetic-slots';
import { mountainPoster } from './art';
import { LEVELS } from '../sim/level';
import { CAUSE_LABELS, formatClimbTime, formatSprintTime, type RecordsByLevel, type SprintRecordsByLevel } from './run-records';
import { medal, rankBadge, rankMeter } from './title-art';
import './wardrobe.css';
import {
  BOULDER_SKINS,
  CITATIONS,
  DIVINE_FX_THEMES,
  EARTH_SKINS,
  GARY_SKINS,
  INCIDENTS,
  INCIDENT_IDS,
  NIMBUS_SKINS,
  SHRINE_MONUMENTS,
  TETHER_SKINS,
  CHRONO_SKINS,
  citationProgress,
  citationTrophyLabel,
  isBoulderSkinUnlocked,
  isEarthSkinUnlocked,
  isNimbusSkinUnlocked,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
  isTetherSkinUnlocked,
  isChronoSkinUnlocked,
  skinUnlockSource,
  type BoulderSkinDef,
  type BoulderSkinId,
  type CareerState,
  type CitationDef,
  type CitationId,
  type CitationPillar,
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
  type SprintRecordsSnapshot,
  type TetherSkinDef,
  type ChronoSkinDef,
  type TetherSkinId,
  type ChronoSkinId,
} from '../sim/citations';
import { GARY_SKIN_META, getSkinSwatch, type SkinSwatch } from '../sim/gary-skin-meta';
import {
  HR_RANKS,
  computeCareerRank,
  getNextRankProgress,
  powerUnlockRequirement,
} from '../sim/progression';
import type { CareerStore } from './career-store';
import type { LockerFocusTarget } from './campaign-cta';
import {
  renderBoulderSkinIcon,
  renderEarthSkinIcon,
  renderNimbusSkinIcon,
  renderPowerFxIcon,
  renderShrineIcon,
  renderSkinTileIcon,
  renderTetherSkinIcon,
  renderChronoSkinIcon,
} from './wardrobe-icons';

export type PowerSkinSubtab = 'gust' | 'earth' | 'boulder' | 'nimbus' | 'tether' | 'chrono';

export interface WardrobeHooks {
  stageHost?: HTMLElement;
  onOutfit?: (poor: boolean) => void;
  onShowcase?: (yaw: number, tint: string) => void;
  /** Unified live-stage preview callback; `active` tracks whether the Locker is open over a live stage. */
  onPreviewCosmetic?: (preview: CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean }) => void;
  /** @deprecated Use onPreviewCosmetic (kept as a compatibility adapter for older callers). */
  onPreview?: (skinId: GarySkinId) => void;
  onBack: () => void;
  getSprintRecords: () => SprintRecordsSnapshot;
  getPersonalBests?: () => { casual: RecordsByLevel; sprint: SprintRecordsByLevel };
  onCue?: (cue: 'paper' | 'stamp') => void;
  /** Optional catalogs so future/extra cosmetics can scale-test the Locker without editing the registry. */
  skins?: readonly GarySkinDef[];
  powerFx?: readonly PowerFxDef[];
  earthSkins?: readonly EarthSkinDef[];
  boulderSkins?: readonly BoulderSkinDef[];
  nimbusSkins?: readonly NimbusSkinDef[];
  tetherSkins?: readonly TetherSkinDef[];
  chronoSkins?: readonly ChronoSkinDef[];
  shrines?: readonly ShrineMonumentDef[];
  citations?: readonly CitationDef[];
  prefersReducedMotion?: () => boolean;
  /** @deprecated Legacy per-slot preview hooks; prefer onPreviewCosmetic. */
  onPreviewPowerFx?: (fxId: PowerFxId, fireDemo?: boolean) => void;
  /** @deprecated Use onPreviewCosmetic. */
  onPreviewEarthSkin?: (skinId: EarthSkinId | null, triggerAnim?: boolean) => void;
  /** @deprecated Use onPreviewCosmetic. */
  onPreviewBoulderSkin?: (skinId: BoulderSkinId | null, triggerAnim?: boolean) => void;
  /** @deprecated Use onPreviewCosmetic. */
  onPreviewNimbusSkin?: (skinId: NimbusSkinId | null, triggerAnim?: boolean) => void;
  /** @deprecated Use onPreviewCosmetic. */
  onPreviewTetherSkin?: (skinId: TetherSkinId | null, triggerAnim?: boolean) => void;
  /** @deprecated Use onPreviewCosmetic. */
  onPreviewChronoSkin?: (skinId: ChronoSkinId | null, triggerAnim?: boolean) => void;
  /** @deprecated Use onPreviewCosmetic. */
  onPreviewShrine?: (shrineId: ShrineMonumentId | null) => void;
  onCelebrate?: (kind: 'equip' | 'buy') => void;
  onPoseGary?: () => void;
  onTestPowerFx?: (fxId: PowerFxId) => void;
  /** Fired by contextual Test Earth/Boulder/Nimbus CTAs; accepts (subtab, skinId) or just skinId. */
  onTestPowerSkin?: (...args: any[]) => void;
  onPrestigeHighlight?: (active: boolean) => void;
  /** Returns true when docked on the Title screen with a live 3D stage behind the Locker. */
  hasStage?: () => boolean;
}

export type LockerTab = 'gary' | 'powers' | 'shrines' | 'sets' | 'citations';
type CareerPage = 'Overview' | 'Citations' | 'Records' | 'Promotions';
type ItemFilter = 'all' | 'owned' | 'locked';
type CitationFilter = 'active' | 'all' | 'done';

const TAB_ORDER: readonly LockerTab[] = ['gary', 'powers', 'shrines', 'sets', 'citations'];
const TAB_LABELS: Record<LockerTab, string> = {
  gary: 'Gary',
  powers: 'Powers',
  shrines: 'Shrines',
  sets: 'Sets',
  citations: 'Citations',
};

const ITEM_FILTER_ORDER: readonly ItemFilter[] = ['all', 'owned', 'locked'];
const ITEM_FILTER_LABELS: Record<ItemFilter, string> = {
  all: 'All',
  owned: 'Owned',
  locked: 'Locked',
};

const CITATION_FILTER_ORDER: readonly CitationFilter[] = ['active', 'all', 'done'];
const CITATION_FILTER_LABELS: Record<CitationFilter, string> = {
  active: 'Active',
  all: 'All',
  done: 'Done',
};

const POWER_SUBTAB_ORDER: readonly PowerSkinSubtab[] = ['gust', 'earth', 'boulder', 'nimbus', 'tether', 'chrono'];
const POWER_SUBTAB_LABELS: Record<PowerSkinSubtab, string> = {
  gust: 'Gust',
  earth: 'Earth',
  boulder: 'Boulder',
  nimbus: 'Nimbus',
  tether: 'Tether',
  chrono: 'Chrono',
};
const POWER_STAGE_LABELS: Record<PowerSkinSubtab, string> = {
  gust: 'Test Gust',
  earth: 'Test Earth',
  boulder: 'Test Boulder',
  nimbus: 'Test Nimbus',
  tether: 'Test Tether',
  chrono: 'Test Chrono',
};

const PILLAR_LABELS: Record<CitationPillar, string> = {
  expedition: 'Expedition',
  combo: 'Combo',
  comedy: 'Comedy',
  sprint: 'Sprint',
};

const FALLBACK_SWATCH: SkinSwatch = {
  hat: '#f2b134',
  shirt: '#f2b134',
  shorts: '#3b6bb5',
  accent: '#d9952a',
};

const ISSUED_STAMP_MS = 700;
const BANK_TICK_MS = 260;

interface LockerCardUi {
  button: HTMLButtonElement;
  pip: HTMLElement;
  plate: HTMLElement;
}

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
  private selectedSkinId: GarySkinId;
  private selectedPowerFxId: PowerFxId;
  private selectedEarthSkinId: EarthSkinId;
  private selectedBoulderSkinId: BoulderSkinId;
  private selectedNimbusSkinId: NimbusSkinId;
  private selectedTetherSkinId: TetherSkinId;
  private selectedChronoSkinId: ChronoSkinId;
  private selectedShrineId: ShrineMonumentId;

  private open = false;
  private renderedGridKey = '';
  private sessionUnseenSkins = new Set<GarySkinId>();
  private sessionUnseenChronoSkins = new Set<ChronoSkinId>();
  private sessionUnseenShrines = new Set<ShrineMonumentId>();
  private sessionUnseenCitations = new Set<CitationId>();
  private bankPopTimer: number | undefined;
  private bankBurstTimer: number | undefined;
  private bankRafId: number | undefined;
  private issuedKey: string | null = null;
  private issuedTimer: number | undefined;
  private issuedStampEl: HTMLElement | null = null;
  private issuedCardBtn: HTMLElement | null = null;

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

    this.selectedSkinId = this.resolveSkin(career.equippedSkin);
    this.selectedPowerFxId = this.resolvePowerFx(career.equippedPowerFx);
    this.selectedEarthSkinId = this.resolveEarthSkin(career.equippedEarthSkin);
    this.selectedBoulderSkinId = this.resolveBoulderSkin(career.equippedBoulderSkin);
    this.selectedNimbusSkinId = this.resolveNimbusSkin(career.equippedNimbusSkin);
    this.selectedTetherSkinId = this.resolveTetherSkin(career.equippedTetherSkin);
    this.selectedChronoSkinId = this.resolveChronoSkin(career.equippedChronoSkin);
    this.selectedShrineId = this.resolveShrine(career.equippedShrine);

    // ── Zone 1: Pinned Header (Star Bank, 4 Attached Folder Tabs, Sub-Controls)
    const top = el('div', 'wardrobe-top', root);
    const header = el('div', 'wardrobe-header', top);

    this.starBankWrap = el('div', 'wardrobe-star-bank-wrap', header);
    this.starBank = el('div', 'wardrobe-star-bank', this.starBankWrap);
    this.starBank.dataset.starBank = '';
    this.starBank.setAttribute('aria-live', 'polite');
    this.starBurst = el('span', 'wardrobe-star-burst', this.starBankWrap);
    this.starBurst.setAttribute('aria-hidden', 'true');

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

    career.subscribe(() => this.render());
    this.render();
  }

  get isOpen() {
    return this.open;
  }

  get selectedSkin() {
    return this.selectedSkinId;
  }

  get currentTab(): LockerTab {
    return this.activeTab;
  }

  private selectEquippedItems() {
    this.selectedSkinId = this.resolveSkin(this.career.equippedSkin);
    this.selectedPowerFxId = this.resolvePowerFx(this.career.equippedPowerFx);
    this.selectedEarthSkinId = this.resolveEarthSkin(this.career.equippedEarthSkin);
    this.selectedBoulderSkinId = this.resolveBoulderSkin(this.career.equippedBoulderSkin);
    this.selectedNimbusSkinId = this.resolveNimbusSkin(this.career.equippedNimbusSkin);
    this.selectedTetherSkinId = this.resolveTetherSkin(this.career.equippedTetherSkin);
    this.selectedChronoSkinId = this.resolveChronoSkin(this.career.equippedChronoSkin);
    this.selectedShrineId = this.resolveShrine(this.career.equippedShrine);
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
        if (focus.skinId) this.selectedSkinId = this.resolveSkin(focus.skinId);
      } else if (focus.tab === 'shrines') {
        if (focus.filter) this.itemFilter = focus.filter;
        if (focus.shrineId) this.selectedShrineId = this.resolveShrine(focus.shrineId);
      } else if (focus.tab === 'powers') {
        this.activePowerSubtab = focus.powerSubtab;
        if (focus.filter) this.itemFilter = focus.filter;
        if (focus.powerSubtab === 'gust' && focus.powerFxId) this.selectedPowerFxId = this.resolvePowerFx(focus.powerFxId);
        if (focus.powerSubtab === 'earth' && focus.earthSkinId) this.selectedEarthSkinId = this.resolveEarthSkin(focus.earthSkinId);
        if (focus.powerSubtab === 'boulder' && focus.boulderSkinId) this.selectedBoulderSkinId = this.resolveBoulderSkin(focus.boulderSkinId);
        if (focus.powerSubtab === 'nimbus' && focus.nimbusSkinId) this.selectedNimbusSkinId = this.resolveNimbusSkin(focus.nimbusSkinId);
        if (focus.powerSubtab === 'tether' && focus.tetherSkinId) this.selectedTetherSkinId = this.resolveTetherSkin(focus.tetherSkinId);
        if (focus.powerSubtab === 'chrono' && focus.chronoSkinId) this.selectedChronoSkinId = this.resolveChronoSkin(focus.chronoSkinId);
      }
    }
    this.sessionUnseenSkins = new Set(this.career.value.unseenSkins);
    this.sessionUnseenChronoSkins = new Set(this.career.value.unseenChronoSkins);
    this.sessionUnseenShrines = new Set(this.career.value.unseenShrines);
    this.sessionUnseenCitations = new Set(this.career.value.unseenCitations);
    if (targetTab === 'citations') {
      this.citationFilter =
        focus?.tab === 'citations' && focus.citationFilter
          ? focus.citationFilter
          : (focus?.tab === 'citations' && focus.citationId) || this.sessionUnseenCitations.size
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
    this.clearEffects();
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

  private clearEffects() {
    if (this.bankPopTimer !== undefined) {
      window.clearTimeout(this.bankPopTimer);
      this.bankPopTimer = undefined;
    }
    if (this.bankBurstTimer !== undefined) {
      window.clearTimeout(this.bankBurstTimer);
      this.bankBurstTimer = undefined;
    }
    if (this.bankRafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.bankRafId);
      this.bankRafId = undefined;
    }
    if (this.issuedTimer !== undefined) {
      window.clearTimeout(this.issuedTimer);
      this.issuedTimer = undefined;
    }
    this.issuedKey = null;
    this.issuedStampEl?.remove();
    this.issuedStampEl = null;
    this.issuedCardBtn?.classList.remove('is-issued');
    this.issuedCardBtn = null;
    this.starBank.classList.remove('is-pop');
    this.starBurst.replaceChildren();
  }

  // ------------------------------------------------------------------ card builders

  private buildItemCards() {
    for (const skin of this.skins) {
      const meta = GARY_SKIN_META[skin.id as GarySkinId];
      const swatch = meta ? getSkinSwatch(skin.id) : FALLBACK_SWATCH;
      const iconSvg = renderSkinTileIcon(meta?.hatIcon ?? 'beanie', swatch);
      const card = this.makeLockerCard(skin.name, iconSvg, swatch.shirt, () => this.selectSkin(skin.id));
      card.button.dataset.skinId = skin.id;
      card.button.dataset.itemId = skin.id;
      this.skinCards.set(skin.id, card);
    }

    for (const fx of this.powerFx) {
      const iconSvg = renderPowerFxIcon(fx.id, fx.swatch);
      const card = this.makeLockerCard(fx.name, iconSvg, fx.swatch.primary, () => this.selectPowerFx(fx.id));
      card.button.dataset.powerFxId = fx.id;
      card.button.dataset.itemId = fx.id;
      this.powerCards.set(fx.id, card);
    }

    for (const skin of this.earthSkins) {
      const iconSvg = renderEarthSkinIcon(skin.id, skin.swatch);
      const card = this.makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => this.selectEarthSkin(skin.id));
      card.button.dataset.earthSkinId = skin.id;
      card.button.dataset.powerSkinId = skin.id;
      card.button.dataset.itemId = skin.id;
      this.earthCards.set(skin.id, card);
    }

    for (const skin of this.boulderSkins) {
      const iconSvg = renderBoulderSkinIcon(skin.id, skin.swatch);
      const card = this.makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => this.selectBoulderSkin(skin.id));
      card.button.dataset.boulderSkinId = skin.id;
      card.button.dataset.powerSkinId = skin.id;
      card.button.dataset.itemId = skin.id;
      this.boulderCards.set(skin.id, card);
    }

    for (const skin of this.nimbusSkins) {
      const iconSvg = renderNimbusSkinIcon(skin.id, skin.swatch);
      const card = this.makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => this.selectNimbusSkin(skin.id));
      card.button.dataset.nimbusSkinId = skin.id;
      card.button.dataset.powerSkinId = skin.id;
      card.button.dataset.itemId = skin.id;
      this.nimbusCards.set(skin.id, card);
    }

    for (const skin of this.tetherSkins) {
      const iconSvg = renderTetherSkinIcon(skin.id, skin.swatch);
      const card = this.makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => this.selectTetherSkin(skin.id));
      card.button.dataset.tetherSkinId = skin.id;
      card.button.dataset.powerSkinId = skin.id;
      card.button.dataset.itemId = skin.id;
      this.tetherCards.set(skin.id, card);
    }

    for (const skin of this.chronoSkins) {
      const iconSvg = renderChronoSkinIcon(skin.id, skin.swatch);
      const card = this.makeLockerCard(skin.name, iconSvg, skin.swatch.primary, () => this.selectChronoSkin(skin.id));
      card.button.dataset.chronoSkinId = skin.id;
      card.button.dataset.powerSkinId = skin.id;
      card.button.dataset.itemId = skin.id;
      this.chronoCards.set(skin.id, card);
    }

    for (const shrine of this.shrines) {
      const iconSvg = renderShrineIcon(shrine.id, shrine.swatch);
      const card = this.makeLockerCard(shrine.name, iconSvg, shrine.swatch.primary, () => this.selectShrine(shrine.id));
      card.button.dataset.shrineId = shrine.id;
      card.button.dataset.itemId = shrine.id;
      this.shrineCards.set(shrine.id, card);
    }
  }

  private makeLockerCard(nameText: string, iconSvg: string, tint: string, onClick: () => void): LockerCardUi {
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
    button.addEventListener('focus', () => this.revealCard(button));
    return { button, pip, plate };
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
    const skin = this.skinById(skinId);
    if (!skin) return;
    const changed = this.selectedSkinId !== skinId;
    this.selectedSkinId = skinId;
    this.sessionUnseenSkins.delete(skinId);
    const owned = this.isSkinOwned(skin);
    const wasEquipped = this.career.equippedSkin === skinId;
    const equipped = owned && this.career.equipSkin(skinId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(false);
    if (changed) this.hooks.onOutfit?.(!owned && skin.price !== null && skin.price > this.career.goldStars);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectPowerFx(fxId: PowerFxId) {
    const fx = this.powerFx.find((entry) => entry.id === fxId);
    if (!fx) return;
    this.selectedPowerFxId = fxId;
    const owned = this.isPowerFxOwned(fx);
    const wasEquipped = this.career.equippedPowerFx === fxId;
    const equipped = owned && this.career.equipPowerFx(fxId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(true);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectEarthSkin(skinId: EarthSkinId) {
    const skin = this.earthSkins.find((entry) => entry.id === skinId);
    if (!skin) return;
    this.selectedEarthSkinId = skinId;
    const owned = this.isEarthSkinOwned(skin);
    const wasEquipped = this.career.equippedEarthSkin === skinId;
    const equipped = owned && this.career.equipEarthSkin(skinId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(true);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectBoulderSkin(skinId: BoulderSkinId) {
    const skin = this.boulderSkins.find((entry) => entry.id === skinId);
    if (!skin) return;
    this.selectedBoulderSkinId = skinId;
    const owned = this.isBoulderSkinOwned(skin);
    const wasEquipped = this.career.equippedBoulderSkin === skinId;
    const equipped = owned && this.career.equipBoulderSkin(skinId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(true);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectNimbusSkin(skinId: NimbusSkinId) {
    const skin = this.nimbusSkins.find((entry) => entry.id === skinId);
    if (!skin) return;
    this.selectedNimbusSkinId = skinId;
    const powerUnlocked = this.isPowerSubtabUnlocked('nimbus');
    const owned = this.isNimbusSkinOwned(skin);
    const wasEquipped = this.career.equippedNimbusSkin === skinId;
    const equipped = powerUnlocked && owned && this.career.equipNimbusSkin(skinId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(powerUnlocked);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectTetherSkin(skinId: TetherSkinId) {
    const skin = this.tetherSkins.find((entry) => entry.id === skinId);
    if (!skin) return;
    this.selectedTetherSkinId = skinId;
    const powerUnlocked = this.isPowerSubtabUnlocked('tether');
    const owned = this.isTetherSkinOwned(skin);
    const wasEquipped = this.career.equippedTetherSkin === skinId;
    const equipped = powerUnlocked && owned && this.career.equipTetherSkin(skinId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(powerUnlocked);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectChronoSkin(skinId: ChronoSkinId) {
    const skin = this.chronoSkins.find((entry) => entry.id === skinId);
    if (!skin) return;
    this.selectedChronoSkinId = skinId;
    this.sessionUnseenChronoSkins.delete(skinId);
    const powerUnlocked = this.isPowerSubtabUnlocked('chrono');
    const owned = this.isChronoSkinOwned(skin);
    const wasEquipped = this.career.equippedChronoSkin === skinId;
    const equipped = powerUnlocked && owned && this.career.equipChronoSkin(skinId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(powerUnlocked);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
  }

  private selectShrine(shrineId: ShrineMonumentId) {
    const shrine = this.shrines.find((entry) => entry.id === shrineId);
    if (!shrine) return;
    this.selectedShrineId = shrineId;
    this.sessionUnseenShrines.delete(shrineId);
    const owned = this.isShrineOwned(shrine);
    const wasEquipped = this.career.equippedShrine === shrineId;
    const equipped = owned && this.career.equipShrine(shrineId);
    const newlyEquipped = equipped && !wasEquipped;
    this.hooks.onCue?.(newlyEquipped ? 'stamp' : 'paper');
    this.syncStagePreviews(false);
    if (newlyEquipped) this.hooks.onCelebrate?.('equip');
    this.render();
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
        this.hooks.onTestPowerFx?.(this.selectedPowerFxId);
      } else if (this.activePowerSubtab === 'earth') {
        this.callTestPowerSkin('earth', this.selectedEarthSkinId);
      } else if (this.activePowerSubtab === 'boulder') {
        this.callTestPowerSkin('boulder', this.selectedBoulderSkinId);
      } else if (this.activePowerSubtab === 'nimbus') {
        this.callTestPowerSkin('nimbus', this.selectedNimbusSkinId);
      } else if (this.activePowerSubtab === 'tether') {
        this.callTestPowerSkin('tether', this.selectedTetherSkinId);
      } else {
        this.callTestPowerSkin('chrono', this.selectedChronoSkinId);
      }
    }
  }

  private onPrimaryCta() {
    if (this.equipButton.disabled) return;
    let acted = false;
    let bought = false;
    let equippedNew = false;
    let boughtKey: string | null = null;
    const prevStars = this.career.goldStars;

    if (this.activeTab === 'gary') {
      const skin = this.skinById(this.selectedSkinId);
      if (!skin) return;
      if (this.isSkinOwned(skin)) {
        const wasEquipped = this.career.equippedSkin === skin.id;
        if (this.career.equipSkin(skin.id)) {
          this.hooks.onCue?.('stamp');
          acted = true;
          equippedNew = !wasEquipped;
        }
      } else if (skin.price !== null && skin.price > 0) {
        if (this.career.buySkin(skin.id)) {
          this.hooks.onCue?.('stamp');
          acted = true;
          bought = true;
          boughtKey = `gary:${skin.id}`;
        }
      }
      this.syncStagePreviews(false);
    } else if (this.activeTab === 'powers') {
      if (this.activePowerSubtab === 'gust') {
        const fx = this.powerFx.find((entry) => entry.id === this.selectedPowerFxId);
        if (!fx) return;
        if (this.isPowerFxOwned(fx)) {
          const wasEquipped = this.career.equippedPowerFx === fx.id;
          if (this.career.equipPowerFx(fx.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            equippedNew = !wasEquipped;
          }
        } else if (fx.price > 0) {
          if (this.career.buyPowerFx(fx.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            bought = true;
            boughtKey = `powers:${fx.id}`;
          }
        }
      } else if (this.activePowerSubtab === 'earth') {
        const skin = this.earthSkins.find((entry) => entry.id === this.selectedEarthSkinId);
        if (!skin) return;
        if (this.isEarthSkinOwned(skin)) {
          const wasEquipped = this.career.equippedEarthSkin === skin.id;
          if (this.career.equipEarthSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            equippedNew = !wasEquipped;
          }
        } else if (skin.price > 0) {
          if (this.career.buyEarthSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            bought = true;
            boughtKey = `earth:${skin.id}`;
          }
        }
      } else if (this.activePowerSubtab === 'boulder') {
        const skin = this.boulderSkins.find((entry) => entry.id === this.selectedBoulderSkinId);
        if (!skin) return;
        if (this.isBoulderSkinOwned(skin)) {
          const wasEquipped = this.career.equippedBoulderSkin === skin.id;
          if (this.career.equipBoulderSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            equippedNew = !wasEquipped;
          }
        } else if (skin.price > 0) {
          if (this.career.buyBoulderSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            bought = true;
            boughtKey = `boulder:${skin.id}`;
          }
        }
      } else if (this.activePowerSubtab === 'nimbus') {
        if (!this.isPowerSubtabUnlocked('nimbus')) return;
        const skin = this.nimbusSkins.find((entry) => entry.id === this.selectedNimbusSkinId);
        if (!skin) return;
        if (this.isNimbusSkinOwned(skin)) {
          const wasEquipped = this.career.equippedNimbusSkin === skin.id;
          if (this.career.equipNimbusSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            equippedNew = !wasEquipped;
          }
        } else if (skin.price > 0) {
          if (this.career.buyNimbusSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            bought = true;
            boughtKey = `nimbus:${skin.id}`;
          }
        }
      } else if (this.activePowerSubtab === 'tether') {
        if (!this.isPowerSubtabUnlocked('tether')) return;
        const skin = this.tetherSkins.find((entry) => entry.id === this.selectedTetherSkinId);
        if (!skin) return;
        if (this.isTetherSkinOwned(skin)) {
          const wasEquipped = this.career.equippedTetherSkin === skin.id;
          if (this.career.equipTetherSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            equippedNew = !wasEquipped;
          }
        } else if (skin.price > 0) {
          if (this.career.buyTetherSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            bought = true;
            boughtKey = `tether:${skin.id}`;
          }
        }
      } else {
        if (!this.isPowerSubtabUnlocked('chrono')) return;
        const skin = this.chronoSkins.find((entry) => entry.id === this.selectedChronoSkinId);
        if (!skin) return;
        if (this.isChronoSkinOwned(skin)) {
          const wasEquipped = this.career.equippedChronoSkin === skin.id;
          if (this.career.equipChronoSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            equippedNew = !wasEquipped;
          }
        } else if (skin.price !== null && skin.price > 0) {
          if (this.career.buyChronoSkin(skin.id)) {
            this.hooks.onCue?.('stamp');
            acted = true;
            bought = true;
            boughtKey = `chrono:${skin.id}`;
          }
        }
      }
      this.syncStagePreviews(bought || equippedNew);
    } else if (this.activeTab === 'shrines') {
      const shrine = this.shrines.find((entry) => entry.id === this.selectedShrineId);
      if (!shrine) return;
      if (this.isShrineOwned(shrine)) {
        const wasEquipped = this.career.equippedShrine === shrine.id;
        if (this.career.equipShrine(shrine.id)) {
          this.hooks.onCue?.('stamp');
          acted = true;
          equippedNew = !wasEquipped;
        }
      } else if (shrine.price !== null && shrine.price > 0) {
        if (this.career.buyShrine(shrine.id)) {
          this.hooks.onCue?.('stamp');
          acted = true;
          bought = true;
          boughtKey = `shrines:${shrine.id}`;
        }
      }
      this.syncStagePreviews(false);
    }

    if (bought && boughtKey) {
      this.triggerIssuedStamp(boughtKey);
      this.animateStarPurchase(prevStars, this.career.goldStars);
      this.hooks.onCelebrate?.('buy');
      this.render();
    } else if (equippedNew) {
      this.hooks.onCelebrate?.('equip');
      this.render();
    } else if (!acted) {
      this.render();
    }

    if (acted && this.equipButton.disabled) {
      this.restoreFocusAfterCta();
    }
  }

  private restoreFocusAfterCta() {
    const activeCard =
      this.activeTab === 'gary'
        ? this.skinCards.get(this.selectedSkinId)?.button
        : this.activeTab === 'powers'
          ? this.activePowerCard()?.button
          : this.activeTab === 'shrines'
            ? this.shrineCards.get(this.selectedShrineId)?.button
            : undefined;
    if (activeCard && this.grid.contains(activeCard) && !this.grid.hidden) {
      activeCard.focus();
    } else {
      this.backButton.focus();
    }
  }

  private activePowerCard(): LockerCardUi | undefined {
    if (this.activePowerSubtab === 'gust') return this.powerCards.get(this.selectedPowerFxId);
    if (this.activePowerSubtab === 'earth') return this.earthCards.get(this.selectedEarthSkinId);
    if (this.activePowerSubtab === 'boulder') return this.boulderCards.get(this.selectedBoulderSkinId);
    if (this.activePowerSubtab === 'nimbus') return this.nimbusCards.get(this.selectedNimbusSkinId);
    if (this.activePowerSubtab === 'chrono') return this.chronoCards.get(this.selectedChronoSkinId);
    return this.tetherCards.get(this.selectedTetherSkinId);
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
    return {
      gary: this.selectedSkinId, gust: this.selectedPowerFxId, earth: this.selectedEarthSkinId,
      boulder: this.selectedBoulderSkinId, nimbus: this.selectedNimbusSkinId, tether: this.selectedTetherSkinId,
      chrono: this.selectedChronoSkinId, shrines: this.selectedShrineId,
    };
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
    const tint = item && 'swatch' in item ? item.swatch.primary : GARY_SKIN_META[this.comparing ? this.career.equippedSkin : this.selectedSkinId]?.swatch.shirt ?? '#ffd363';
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

  private inspectPiece(piece: Piece) {
    this.itemFilter = 'all';
    this.yaw = 0;
    if (piece.slot === 'gary') {
      this.selectedSkinId = piece.id;
      this.activeTab = 'gary';
    } else if (piece.slot === 'shrines') {
      this.selectedShrineId = piece.id;
      this.activeTab = 'shrines';
    } else {
      this.activeTab = 'powers';
      this.activePowerSubtab = piece.slot;
      switch (piece.slot) {
        case 'gust': this.selectedPowerFxId = piece.id; break;
        case 'earth': this.selectedEarthSkinId = piece.id; break;
        case 'boulder': this.selectedBoulderSkinId = piece.id; break;
        case 'nimbus': this.selectedNimbusSkinId = piece.id; break;
        case 'tether': this.selectedTetherSkinId = piece.id; break;
        case 'chrono': this.selectedChronoSkinId = piece.id; break;
      }
    }
    this.syncStagePreviews(true);
    this.render();
    this.restoreFocusAfterCta();
  }

  private renderCollections(state: Readonly<CareerState>) {
    this.sets.replaceChildren();
    this.detail.replaceChildren();
    el('b', '', this.detail).textContent = 'Wear a full set to fly its pennant on Gary’s pack.';
    for (const set of COLLECTIONS) {
      const owned = set.pieces.filter(piece => pieceOwned(state, piece)).length;
      const card = el('section', 'collection', this.sets);
      card.style.setProperty('--set-color', '#' + set.color.toString(16).padStart(6, '0'));
      const head = el('div', 'collection-head', card);
      el('strong', '', head).textContent = set.name;
      el('span', '', head).textContent = `${owned} / ${set.pieces.length}`;
      if (owned === set.pieces.length) {
        const equip = el('button', 'collection-equip', head);
        equip.type = 'button';
        equip.disabled = this.career.collection === set;
        equip.textContent = equip.disabled ? 'Wearing ✓' : 'Equip set';
        equip.addEventListener('click', () => {
          if (this.career.equipCollection(set)) {
            this.selectEquippedItems();
            this.syncStagePreviews(false);
            this.hooks.onCue?.('stamp');
            this.hooks.onCelebrate?.('equip');
          }
        });
      }
      const row = el('div', 'collection-pieces', card);
      for (const piece of set.pieces) {
        const item = CATALOG[piece.slot].find(entry => entry.id === piece.id)!;
        const button = el('button', 'collection-piece', row);
        button.type = 'button';
        button.dataset.piece = piece.id;
        button.classList.toggle('owned', pieceOwned(state, piece));
        const icon = el('span', '', button);
        const tile = this.pieceCard(piece)?.button.querySelector('.wardrobe-tile-icon');
        icon.innerHTML = tile?.innerHTML ?? '';
        el('span', '', button).textContent = item.name;
        button.addEventListener('click', () => this.inspectPiece(piece));
      }
    }
  }

  private pieceCard(piece: Piece) {
    switch (piece.slot) {
      case 'gary': return this.skinCards.get(piece.id);
      case 'shrines': return this.shrineCards.get(piece.id);
      case 'gust': return this.powerCards.get(piece.id);
      case 'earth': return this.earthCards.get(piece.id);
      case 'boulder': return this.boulderCards.get(piece.id);
      case 'nimbus': return this.nimbusCards.get(piece.id);
      case 'tether': return this.tetherCards.get(piece.id);
      case 'chrono': return this.chronoCards.get(piece.id);
    }
  }

  private triggerIssuedStamp(key: string) {
    this.issuedKey = key;
    if (this.issuedTimer !== undefined) window.clearTimeout(this.issuedTimer);
    this.issuedTimer = window.setTimeout(() => {
      this.issuedKey = null;
      this.issuedTimer = undefined;
      this.issuedStampEl?.remove();
      this.issuedStampEl = null;
      this.issuedCardBtn?.classList.remove('is-issued');
      this.issuedCardBtn = null;
    }, ISSUED_STAMP_MS);
  }

  private animateStarPurchase(fromStars: number, toStars: number) {
    if (this.bankRafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.bankRafId);
      this.bankRafId = undefined;
    }
    const reduced = this.isReducedMotion();
    if (reduced || typeof requestAnimationFrame !== 'function' || fromStars === toStars) {
      this.starBank.textContent = `★ ${toStars}`;
      return;
    }

    this.starBank.textContent = `★ ${fromStars}`;
    this.popStarBank();
    this.spawnStarBurst();
    const startAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const step = (now: number) => {
      const elapsed = Math.max(0, now - startAt);
      const u = Math.min(1, elapsed / BANK_TICK_MS);
      const eased = 1 - (1 - u) * (1 - u);
      const value = Math.round(fromStars + (toStars - fromStars) * eased);
      this.starBank.textContent = `★ ${value}`;
      if (u < 1 && this.open) {
        this.bankRafId = requestAnimationFrame(step);
      } else {
        this.starBank.textContent = `★ ${toStars}`;
        this.bankRafId = undefined;
      }
    };
    this.bankRafId = requestAnimationFrame(step);
  }

  private popStarBank() {
    if (this.isReducedMotion()) return;
    this.starBank.classList.remove('is-pop');
    void this.starBank.offsetWidth;
    this.starBank.classList.add('is-pop');
    if (this.bankPopTimer !== undefined) window.clearTimeout(this.bankPopTimer);
    this.bankPopTimer = window.setTimeout(() => {
      this.starBank.classList.remove('is-pop');
      this.bankPopTimer = undefined;
    }, 340);
  }

  private spawnStarBurst() {
    if (this.isReducedMotion()) return;
    this.starBurst.replaceChildren();
    const vectors: readonly [number, number][] = [
      [-32, -16],
      [-20, -28],
      [0, -30],
      [22, -26],
      [34, -12],
      [-24, 16],
      [24, 16],
    ];
    for (let i = 0; i < vectors.length; i++) {
      const [dx, dy] = vectors[i];
      const spark = el('span', 'locker-star-spark', this.starBurst);
      spark.textContent = '★';
      spark.style.setProperty('--dx', `${dx}px`);
      spark.style.setProperty('--dy', `${dy}px`);
      spark.style.setProperty('--delay', `${i * 18}ms`);
    }
    if (this.bankBurstTimer !== undefined) window.clearTimeout(this.bankBurstTimer);
    this.bankBurstTimer = window.setTimeout(() => {
      this.starBurst.replaceChildren();
      this.bankBurstTimer = undefined;
    }, 480);
  }

  private isReducedMotion(): boolean {
    return this.hooks.prefersReducedMotion?.() ??
      (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  private hasLiveStage(): boolean {
    return this.hooks.hasStage?.() ?? false;
  }

  // ------------------------------------------------------------------ lookups & predicates

  private resolveSkin(preferred: GarySkinId): GarySkinId {
    return this.skins.some((skin) => skin.id === preferred) ? preferred : (this.skins[0]?.id ?? preferred);
  }

  private resolvePowerFx(preferred: PowerFxId): PowerFxId {
    return this.powerFx.some((fx) => fx.id === preferred) ? preferred : (this.powerFx[0]?.id ?? preferred);
  }

  private resolveEarthSkin(preferred: EarthSkinId): EarthSkinId {
    return this.earthSkins.some((skin) => skin.id === preferred) ? preferred : (this.earthSkins[0]?.id ?? preferred);
  }

  private resolveBoulderSkin(preferred: BoulderSkinId): BoulderSkinId {
    return this.boulderSkins.some((skin) => skin.id === preferred) ? preferred : (this.boulderSkins[0]?.id ?? preferred);
  }

  private resolveNimbusSkin(preferred: NimbusSkinId): NimbusSkinId {
    return this.nimbusSkins.some((skin) => skin.id === preferred) ? preferred : (this.nimbusSkins[0]?.id ?? preferred);
  }

  private resolveTetherSkin(preferred: TetherSkinId): TetherSkinId {
    return this.tetherSkins.some((skin) => skin.id === preferred) ? preferred : (this.tetherSkins[0]?.id ?? preferred);
  }

  private resolveChronoSkin(preferred: ChronoSkinId): ChronoSkinId {
    return this.chronoSkins.some((skin) => skin.id === preferred) ? preferred : (this.chronoSkins[0]?.id ?? preferred);
  }

  private resolveShrine(preferred: ShrineMonumentId): ShrineMonumentId {
    return this.shrines.some((s) => s.id === preferred) ? preferred : (this.shrines[0]?.id ?? preferred);
  }

  private skinById(skinId: GarySkinId): GarySkinDef | undefined {
    return this.skins.find((skin) => skin.id === skinId);
  }

  private isSkinOwned(skin: GarySkinDef | undefined): boolean {
    if (!skin) return false;
    const state = this.career.value;
    if (skinUnlockSource(skin) === 'default') return true;
    if (GARY_SKINS.some((entry) => entry.id === skin.id)) {
      return isSkinUnlocked(state, skin.id);
    }
    return state.ownedSkins.includes(skin.id) ||
      Boolean(skin.citationId && state.unlockedCitations.includes(skin.citationId));
  }

  private isPowerFxOwned(fx: PowerFxDef | undefined): boolean {
    if (!fx) return false;
    return isPowerFxUnlocked(this.career.value, fx.id);
  }

  private isEarthSkinOwned(skin: EarthSkinDef | undefined): boolean {
    if (!skin) return false;
    if (EARTH_SKINS.some((entry) => entry.id === skin.id)) {
      return isEarthSkinUnlocked(this.career.value, skin.id);
    }
    return skin.price === 0 || this.career.value.ownedEarthSkins.includes(skin.id);
  }

  private isBoulderSkinOwned(skin: BoulderSkinDef | undefined): boolean {
    if (!skin) return false;
    if (BOULDER_SKINS.some((entry) => entry.id === skin.id)) {
      return isBoulderSkinUnlocked(this.career.value, skin.id);
    }
    return skin.price === 0 || this.career.value.ownedBoulderSkins.includes(skin.id);
  }

  private isNimbusSkinOwned(skin: NimbusSkinDef | undefined): boolean {
    if (!skin) return false;
    if (NIMBUS_SKINS.some((entry) => entry.id === skin.id)) {
      return isNimbusSkinUnlocked(this.career.value, skin.id);
    }
    return skin.price === 0 || this.career.value.ownedNimbusSkins.includes(skin.id);
  }

  private isTetherSkinOwned(skin: TetherSkinDef | undefined): boolean {
    if (!skin) return false;
    if (TETHER_SKINS.some((entry) => entry.id === skin.id)) {
      return isTetherSkinUnlocked(this.career.value, skin.id);
    }
    return skin.price === 0 || this.career.value.ownedTetherSkins.includes(skin.id);
  }

  private isChronoSkinOwned(skin: ChronoSkinDef | undefined): boolean {
    if (!skin) return false;
    if (CHRONO_SKINS.some((entry) => entry.id === skin.id)) {
      return isChronoSkinUnlocked(this.career.value, skin.id);
    }
    return skin.price === 0 || this.career.value.ownedChronoSkins.includes(skin.id);
  }

  private isPowerSubtabUnlocked(subtab: PowerSkinSubtab): boolean {
    return this.career.isPowerUnlocked(subtab);
  }

  private isShrineOwned(shrine: ShrineMonumentDef | undefined): boolean {
    if (!shrine) return false;
    return isShrineUnlocked(this.career.value, shrine.id);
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
    card.scrollIntoView({ block: 'nearest', behavior: this.isReducedMotion() ? 'auto' : 'smooth' });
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
    for (const [page, button] of this.careerPages) {
      button.setAttribute('aria-pressed', String(page === this.careerPage));
    }

    if (this.bankRafId === undefined) {
      this.starBank.textContent = `★ ${state.goldStars}`;
    }
    this.starBank.setAttribute('aria-label', `Gold Star balance: ${state.goldStars} stars`);

    for (const [tabId, button] of this.catButtons) {
      const active = tabId === this.activeTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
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
    const showItemFilters = !isCitations && this.currentCatalogTotal() > 6;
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
      this.renderCitationsTab(state);
      if (this.careerPage) this.renderPersonnelFile(state);
    } else {
      this.careerLadder.hidden = true;
      this.bountySpotlight.hidden = true;
      this.citationsList.hidden = true;
      this.equipButton.hidden = false;
      this.renderItemTab(state);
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

  private renderItemTab(state: Readonly<CareerState>) {
    const showPowerLock = this.activeTab === 'powers' && !this.isPowerSubtabUnlocked(this.activePowerSubtab);
    this.powerLockBanner.hidden = !showPowerLock;
    if (showPowerLock) {
      const req = powerUnlockRequirement(this.activePowerSubtab) ?? 'Unlock this power through Heaven HR progression.';
      this.powerLockBanner.textContent = `🔒 Equipment Not Yet Issued — ${req}`;
    } else {
      this.powerLockBanner.textContent = '';
    }

    if (this.activeTab === 'gary') {
      const ownedCount = this.skins.filter((skin) => this.isSkinOwned(skin)).length;
      const listed = this.skins.filter(skin => skinUnlockSource(skin) !== 'secret' || this.isSkinOwned(skin));
      this.syncItemFilters(listed.length, ownedCount);
      this.syncShuffleButton(state, ownedCount);

      const visible = listed.filter((skin) => this.matchesItemFilter(this.isSkinOwned(skin)));
      if (visible.length && !visible.some((skin) => skin.id === this.selectedSkinId)) {
        this.selectedSkinId = visible[0].id;
        this.syncStagePreviews(false);
      }
      const selected = this.skinById(this.selectedSkinId) ?? this.skins[0];
      if (selected) this.selectedSkinId = selected.id;

      this.mountGridCards(
        `gary:${visible.map((s) => s.id).join('|')}`,
        visible.map((s) => this.skinCards.get(s.id)!),
      );
      for (const skin of visible) {
        const ui = this.skinCards.get(skin.id)!;
        const owned = this.isSkinOwned(skin);
        const equipped = state.equippedSkin === skin.id;
        const isSelected = this.selectedSkinId === skin.id;
        const unseen = owned && !equipped && (state.unseenSkins.includes(skin.id) || this.sessionUnseenSkins.has(skin.id));
        this.syncCardState(ui, {
          owned,
          equipped,
          isSelected,
          unseen,
          issued: this.issuedKey === `gary:${skin.id}`,
          price: skin.price,
          isTrophy: skin.price === null && skin.citationId !== null,
          goldStars: state.goldStars,
        });
      }
      this.syncEmptyState(visible.length, 'All outfits owned — Heaven HR is officially out of hats.');
      this.renderSkinDetail(selected, state);
      return;
    }

    if (this.activeTab === 'powers') {
      if (this.activePowerSubtab === 'gust') {
        const ownedCount = this.powerFx.filter((fx) => this.isPowerFxOwned(fx)).length;
        this.syncItemFilters(this.powerFx.length, ownedCount);

        const visible = this.powerFx.filter((fx) => this.matchesItemFilter(this.isPowerFxOwned(fx)));
        if (visible.length && !visible.some((fx) => fx.id === this.selectedPowerFxId)) {
          this.selectedPowerFxId = visible[0].id;
          this.syncStagePreviews(false);
        }
        const selected = this.powerFx.find((fx) => fx.id === this.selectedPowerFxId) ?? this.powerFx[0];
        if (selected) this.selectedPowerFxId = selected.id;

        this.mountGridCards(
          `powers:gust:${visible.map((fx) => fx.id).join('|')}`,
          visible.map((fx) => this.powerCards.get(fx.id)!),
        );
        for (const fx of visible) {
          const ui = this.powerCards.get(fx.id)!;
          const owned = this.isPowerFxOwned(fx);
          const equipped = state.equippedPowerFx === fx.id;
          const isSelected = this.selectedPowerFxId === fx.id;
          this.syncCardState(ui, {
            owned,
            equipped,
            isSelected,
            unseen: false,
            issued: this.issuedKey === `powers:${fx.id}`,
            price: fx.price,
            isTrophy: false,
            goldStars: state.goldStars,
          });
        }
        this.syncEmptyState(visible.length, 'Every Divine FX theme unlocked — full celestial palette.');
        this.renderPowerFxDetail(selected, state);
      } else if (this.activePowerSubtab === 'earth') {
        const ownedCount = this.earthSkins.filter((skin) => this.isEarthSkinOwned(skin)).length;
        this.syncItemFilters(this.earthSkins.length, ownedCount);
        const visible = this.earthSkins.filter((skin) => this.matchesItemFilter(this.isEarthSkinOwned(skin)));
        if (visible.length && !visible.some((skin) => skin.id === this.selectedEarthSkinId)) {
          this.selectedEarthSkinId = visible[0].id;
          this.syncStagePreviews(false);
        }
        const selected = this.earthSkins.find((skin) => skin.id === this.selectedEarthSkinId) ?? this.earthSkins[0];
        if (selected) this.selectedEarthSkinId = selected.id;
        this.mountGridCards(
          `powers:earth:${visible.map((skin) => skin.id).join('|')}`,
          visible.map((skin) => this.earthCards.get(skin.id)!),
        );
        for (const skin of visible) {
          const ui = this.earthCards.get(skin.id)!;
          const owned = this.isEarthSkinOwned(skin);
          const equipped = state.equippedEarthSkin === skin.id;
          const isSelected = this.selectedEarthSkinId === skin.id;
          this.syncCardState(ui, {
            owned,
            equipped,
            isSelected,
            unseen: false,
            issued: this.issuedKey === `earth:${skin.id}`,
            price: skin.price,
            isTrophy: false,
            goldStars: state.goldStars,
          });
        }
        this.syncEmptyState(visible.length, 'Every Earth skin unlocked — the mountain has never been more HR-compliant.');
        this.renderPowerSkinDetail('earth', selected, state);
      } else if (this.activePowerSubtab === 'boulder') {
        const ownedCount = this.boulderSkins.filter((skin) => this.isBoulderSkinOwned(skin)).length;
        this.syncItemFilters(this.boulderSkins.length, ownedCount);
        const visible = this.boulderSkins.filter((skin) => this.matchesItemFilter(this.isBoulderSkinOwned(skin)));
        if (visible.length && !visible.some((skin) => skin.id === this.selectedBoulderSkinId)) {
          this.selectedBoulderSkinId = visible[0].id;
          this.syncStagePreviews(false);
        }
        const selected = this.boulderSkins.find((skin) => skin.id === this.selectedBoulderSkinId) ?? this.boulderSkins[0];
        if (selected) this.selectedBoulderSkinId = selected.id;
        this.mountGridCards(
          `powers:boulder:${visible.map((skin) => skin.id).join('|')}`,
          visible.map((skin) => this.boulderCards.get(skin.id)!),
        );
        for (const skin of visible) {
          const ui = this.boulderCards.get(skin.id)!;
          const owned = this.isBoulderSkinOwned(skin);
          const equipped = state.equippedBoulderSkin === skin.id;
          const isSelected = this.selectedBoulderSkinId === skin.id;
          this.syncCardState(ui, {
            owned,
            equipped,
            isSelected,
            unseen: false,
            issued: this.issuedKey === `boulder:${skin.id}`,
            price: skin.price,
            isTrophy: false,
            goldStars: state.goldStars,
          });
        }
        this.syncEmptyState(visible.length, 'Every Sky Boulder skin unlocked — plenty of rocks in the sky.');
        this.renderPowerSkinDetail('boulder', selected, state);
      } else if (this.activePowerSubtab === 'nimbus') {
        const ownedCount = this.nimbusSkins.filter((skin) => this.isNimbusSkinOwned(skin)).length;
        this.syncItemFilters(this.nimbusSkins.length, ownedCount);
        const visible = this.nimbusSkins.filter((skin) => this.matchesItemFilter(this.isNimbusSkinOwned(skin)));
        if (visible.length && !visible.some((skin) => skin.id === this.selectedNimbusSkinId)) {
          this.selectedNimbusSkinId = visible[0].id;
          this.syncStagePreviews(false);
        }
        const selected = this.nimbusSkins.find((skin) => skin.id === this.selectedNimbusSkinId) ?? this.nimbusSkins[0];
        if (selected) this.selectedNimbusSkinId = selected.id;
        this.mountGridCards(
          `powers:nimbus:${visible.map((skin) => skin.id).join('|')}`,
          visible.map((skin) => this.nimbusCards.get(skin.id)!),
        );
        for (const skin of visible) {
          const ui = this.nimbusCards.get(skin.id)!;
          const owned = this.isNimbusSkinOwned(skin);
          const equipped = state.equippedNimbusSkin === skin.id;
          const isSelected = this.selectedNimbusSkinId === skin.id;
          this.syncCardState(ui, {
            owned,
            equipped,
            isSelected,
            unseen: false,
            issued: this.issuedKey === `nimbus:${skin.id}`,
            price: skin.price,
            isTrophy: false,
            goldStars: state.goldStars,
          });
        }
        this.syncEmptyState(visible.length, 'Every Nimbus Cloud skin unlocked — certified maximum fluff.');
        this.renderPowerSkinDetail('nimbus', selected, state);
      } else if (this.activePowerSubtab === 'tether') {
        const ownedCount = this.tetherSkins.filter((skin) => this.isTetherSkinOwned(skin)).length;
        this.syncItemFilters(this.tetherSkins.length, ownedCount);
        const visible = this.tetherSkins.filter((skin) => this.matchesItemFilter(this.isTetherSkinOwned(skin)));
        if (visible.length && !visible.some((skin) => skin.id === this.selectedTetherSkinId)) {
          this.selectedTetherSkinId = visible[0].id;
          this.syncStagePreviews(false);
        }
        const selected = this.tetherSkins.find((skin) => skin.id === this.selectedTetherSkinId) ?? this.tetherSkins[0];
        if (selected) this.selectedTetherSkinId = selected.id;
        this.mountGridCards(
          `powers:tether:${visible.map((skin) => skin.id).join('|')}`,
          visible.map((skin) => this.tetherCards.get(skin.id)!),
        );
        for (const skin of visible) {
          const ui = this.tetherCards.get(skin.id)!;
          const owned = this.isTetherSkinOwned(skin);
          const equipped = state.equippedTetherSkin === skin.id;
          const isSelected = this.selectedTetherSkinId === skin.id;
          this.syncCardState(ui, {
            owned,
            equipped,
            isSelected,
            unseen: false,
            issued: this.issuedKey === `tether:${skin.id}`,
            price: skin.price,
            isTrophy: false,
            goldStars: state.goldStars,
          });
        }
        this.syncEmptyState(visible.length, 'Every Halo Tether skin unlocked — maximum celestial slack.');
        this.renderPowerSkinDetail('tether', selected, state);
      } else {
        const ownedCount = this.chronoSkins.filter((skin) => this.isChronoSkinOwned(skin)).length;
        this.syncItemFilters(this.chronoSkins.length, ownedCount);
        const visible = this.chronoSkins.filter((skin) => this.matchesItemFilter(this.isChronoSkinOwned(skin)));
        if (visible.length && !visible.some((skin) => skin.id === this.selectedChronoSkinId)) {
          this.selectedChronoSkinId = visible[0].id;
          this.syncStagePreviews(false);
        }
        const selected = this.chronoSkins.find((skin) => skin.id === this.selectedChronoSkinId) ?? this.chronoSkins[0];
        if (selected) this.selectedChronoSkinId = selected.id;
        this.mountGridCards(
          `powers:chrono:${visible.map((skin) => skin.id).join('|')}`,
          visible.map((skin) => this.chronoCards.get(skin.id)!),
        );
        for (const skin of visible) {
          const ui = this.chronoCards.get(skin.id)!;
          const owned = this.isChronoSkinOwned(skin);
          const equipped = state.equippedChronoSkin === skin.id;
          const isSelected = this.selectedChronoSkinId === skin.id;
          this.syncCardState(ui, {
            owned,
            equipped,
            isSelected,
            unseen: owned && !equipped && (state.unseenChronoSkins.includes(skin.id) || this.sessionUnseenChronoSkins.has(skin.id)),
            issued: this.issuedKey === `chrono:${skin.id}`,
            price: skin.price,
            isTrophy: skin.price === null,
            goldStars: state.goldStars,
          });
        }
        this.syncEmptyState(visible.length, 'Every Chrono skin unlocked. Right on time.');
        this.renderPowerSkinDetail('chrono', selected, state);
      }
      return;
    }

    // shrines tab
    const ownedCount = this.shrines.filter((s) => this.isShrineOwned(s)).length;
    this.syncItemFilters(this.shrines.length, ownedCount);

    const visible = this.shrines.filter((s) => this.matchesItemFilter(this.isShrineOwned(s)));
    if (visible.length && !visible.some((s) => s.id === this.selectedShrineId)) {
      this.selectedShrineId = visible[0].id;
      this.syncStagePreviews(false);
    }
    const selected = this.shrines.find((s) => s.id === this.selectedShrineId) ?? this.shrines[0];
    if (selected) this.selectedShrineId = selected.id;

    this.mountGridCards(
      `shrines:${visible.map((s) => s.id).join('|')}`,
      visible.map((s) => this.shrineCards.get(s.id)!),
    );
    for (const shrine of visible) {
      const ui = this.shrineCards.get(shrine.id)!;
      const owned = this.isShrineOwned(shrine);
      const equipped = state.equippedShrine === shrine.id;
      const isSelected = this.selectedShrineId === shrine.id;
      const unseen = owned && !equipped && (state.unseenShrines.includes(shrine.id) || this.sessionUnseenShrines.has(shrine.id));
      this.syncCardState(ui, {
        owned,
        equipped,
        isSelected,
        unseen,
        issued: this.issuedKey === `shrines:${shrine.id}`,
        price: shrine.price,
        isTrophy: shrine.price === null && Boolean(shrine.citationId),
        goldStars: state.goldStars,
      });
    }
    this.syncEmptyState(visible.length, 'Every Shrine Monument unlocked — Gary’s pantheon is complete.');
    this.renderShrineDetail(selected, state);
  }

  private currentCatalogTotal(): number {
    if (this.activeTab === 'gary') return this.skins.length;
    if (this.activeTab === 'shrines') return this.shrines.length;
    if (this.activeTab === 'powers') {
      if (this.activePowerSubtab === 'gust') return this.powerFx.length;
      if (this.activePowerSubtab === 'earth') return this.earthSkins.length;
      if (this.activePowerSubtab === 'boulder') return this.boulderSkins.length;
      if (this.activePowerSubtab === 'nimbus') return this.nimbusSkins.length;
      if (this.activePowerSubtab === 'chrono') return this.chronoSkins.length;
      return this.tetherSkins.length;
    }
    return 0;
  }

  private matchesItemFilter(owned: boolean): boolean {
    if (this.itemFilter === 'all') return true;
    return this.itemFilter === 'owned' ? owned : !owned;
  }

  private syncItemFilters(total: number, owned: number) {
    // Small catalogs hide the filter tabs entirely, so never leave items hidden behind a stale filter.
    if (total <= 6 && this.itemFilter !== 'all') this.itemFilter = 'all';
    this.itemFilterWrap.hidden = total <= 6;
    const counts: Record<ItemFilter, number> = {
      all: total,
      owned,
      locked: Math.max(0, total - owned),
    };
    for (const [filter, tab] of this.itemFilterButtons) {
      const active = filter === this.itemFilter;
      tab.textContent = `${ITEM_FILTER_LABELS[filter]} (${counts[filter]})`;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
  }

  private syncShuffleButton(state: Readonly<CareerState>, ownedCount: number) {
    const canShuffle = ownedCount >= 2;
    const shuffleOn = state.shuffleUnlocked && canShuffle;
    this.shuffleBtn.disabled = !canShuffle;
    this.shuffleBtn.textContent = '🎲 Shuffle';
    this.shuffleBtn.classList.toggle('is-on', shuffleOn);
    this.shuffleBtn.setAttribute('aria-pressed', String(shuffleOn));
    this.shuffleBtn.title = canShuffle
      ? 'Shuffle a random owned outfit each climb'
      : 'Unlock 2+ skins to shuffle';
  }

  private mountGridCards(orderKey: string, cards: readonly LockerCardUi[]) {
    if (orderKey === this.renderedGridKey) return;
    this.renderedGridKey = orderKey;
    this.grid.replaceChildren();
    for (const card of cards) {
      if (card) this.grid.appendChild(card.button);
    }
  }

  private syncCardState(
    ui: LockerCardUi,
    info: {
      owned: boolean;
      equipped: boolean;
      isSelected: boolean;
      unseen: boolean;
      issued: boolean;
      price: number | null;
      isTrophy: boolean;
      goldStars: number;
    },
  ) {
    const { owned, equipped, isSelected, unseen, issued, price, isTrophy, goldStars } = info;
    const affordable = !owned && !isTrophy && price !== null && price > 0 && goldStars >= price;
    ui.button.classList.toggle('is-equipped', equipped);
    ui.button.classList.toggle('is-owned', owned && !equipped);
    ui.button.classList.toggle('is-selected', isSelected);
    ui.button.classList.toggle('is-locked', !owned);
    ui.button.classList.toggle('is-unseen', unseen);
    ui.button.classList.toggle('is-trophy', isTrophy);
    ui.button.classList.toggle('is-affordable', affordable);
    ui.button.classList.toggle('is-issued', issued);
    if (issued) this.issuedCardBtn = ui.button;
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
    } else {
      ui.plate.className = `locker-status-plate is-price ${affordable ? 'is-affordable' : 'is-unaffordable'}`;
      ui.plate.textContent = `★ ${price}`;
    }
  }

  private syncEmptyState(visibleCount: number, lockedEmptyMessage: string) {
    this.grid.hidden = visibleCount === 0;
    this.empty.hidden = visibleCount > 0;
    if (visibleCount === 0) {
      this.empty.textContent = this.itemFilter === 'locked'
        ? lockedEmptyMessage
        : 'No items match this filter.';
    }
  }

  // ------------------------------------------------------------------ footer detail inspectors

  private appendIssuedStampIfActive(badges: HTMLElement, key: string) {
    if (this.issuedKey !== key) {
      this.issuedStampEl = null;
      return;
    }
    const stamp = el('span', 'locker-issued-stamp', badges);
    stamp.textContent = 'ISSUED!';
    this.issuedStampEl = stamp;
  }

  private renderSkinDetail(skin: GarySkinDef | undefined, state: Readonly<CareerState>) {
    if (!skin) return;
    const owned = this.isSkinOwned(skin);
    const equipped = state.equippedSkin === skin.id;
    const citation = skin.citationId ? this.citations.find((c) => c.id === skin.citationId) : undefined;
    this.detail.replaceChildren();

    const heading = el('div', 'wardrobe-detail-heading', this.detail);
    const names = el('div', 'wardrobe-detail-names', heading);
    el('h2', '', names).textContent = skin.name;
    el('p', 'wardrobe-tagline', names).textContent = skin.tagline +
      (skin.id === 'beekeeper' ? ' HR note — Bees remain independent contractors.' : '');

    const badges = el('div', 'wardrobe-detail-badges', heading);
    this.appendIssuedStampIfActive(badges, `gary:${skin.id}`);
    if (citation) {
      const trophyBadge = el('span', 'wardrobe-pillar is-sprint', badges);
      trophyBadge.textContent = '🏆 Trophy';
    }
    if (!owned) {
      const preview = el('span', 'wardrobe-preview-banner', badges);
      preview.textContent = 'Previewing locked skin';
    }

    if (owned) {
      el('p', 'wardrobe-requirement is-owned-note', this.detail).textContent =
        skin.id === 'classic' ? 'Standard-issue mountainwear. In your locker.' : 'In your locker.';
    } else if (citation) {
      const progress = this.progressForCitation(citation, state);
      this.renderTrophyRequirement(citation, progress);
    } else if (skin.price !== null && skin.price > 0) {
      el('p', 'wardrobe-requirement is-price-note', this.detail).textContent =
        `Costs ★ ${skin.price} (You have ★ ${state.goldStars})`;
    } else {
      el('p', 'wardrobe-requirement', this.detail).textContent = skin.secretText ?? 'In your locker.';
    }

    this.equipButton.dataset.equipSkin = skin.id;
    delete this.equipButton.dataset.equipPowerFx;
    delete this.equipButton.dataset.equipEarthSkin;
    delete this.equipButton.dataset.equipBoulderSkin;
    delete this.equipButton.dataset.equipNimbusSkin;
    delete this.equipButton.dataset.equipTetherSkin;
    delete this.equipButton.dataset.equipChronoSkin;
    delete this.equipButton.dataset.equipShrine;
    this.syncItemCta({ owned, equipped, price: skin.price, isTrophy: Boolean(citation), goldStars: state.goldStars });
  }

  private renderPowerFxDetail(fx: PowerFxDef | undefined, state: Readonly<CareerState>) {
    if (!fx) return;
    const owned = this.isPowerFxOwned(fx);
    const equipped = state.equippedPowerFx === fx.id;
    this.detail.replaceChildren();

    const heading = el('div', 'wardrobe-detail-heading', this.detail);
    const names = el('div', 'wardrobe-detail-names', heading);
    el('h2', '', names).textContent = fx.name;
    el('p', 'wardrobe-tagline', names).textContent = fx.tagline;

    const badges = el('div', 'wardrobe-detail-badges', heading);
    this.appendIssuedStampIfActive(badges, `powers:${fx.id}`);
    if (!owned) {
      const preview = el('span', 'wardrobe-preview-banner', badges);
      preview.textContent = 'Previewing locked FX';
    }
    this.appendSwatchPips(badges, fx.swatch);

    if (owned) {
      el('p', 'wardrobe-requirement is-owned-note', this.detail).textContent = 'In your locker.';
    } else {
      el('p', 'wardrobe-requirement is-price-note', this.detail).textContent =
        `Costs ★ ${fx.price} (You have ★ ${state.goldStars})`;
    }

    this.equipButton.dataset.equipPowerFx = fx.id;
    delete this.equipButton.dataset.equipSkin;
    delete this.equipButton.dataset.equipEarthSkin;
    delete this.equipButton.dataset.equipBoulderSkin;
    delete this.equipButton.dataset.equipNimbusSkin;
    delete this.equipButton.dataset.equipTetherSkin;
    delete this.equipButton.dataset.equipChronoSkin;
    delete this.equipButton.dataset.equipShrine;
    this.syncItemCta({ owned, equipped, price: fx.price, isTrophy: false, goldStars: state.goldStars });
  }

  private renderPowerSkinDetail(
    subtab: Exclude<PowerSkinSubtab, 'gust'>,
    skin: EarthSkinDef | BoulderSkinDef | NimbusSkinDef | TetherSkinDef | ChronoSkinDef | undefined,
    state: Readonly<CareerState>,
  ) {
    if (!skin) return;
    const owned =
      subtab === 'earth'
        ? this.isEarthSkinOwned(skin as EarthSkinDef)
        : subtab === 'boulder'
          ? this.isBoulderSkinOwned(skin as BoulderSkinDef)
          : subtab === 'nimbus'
            ? this.isNimbusSkinOwned(skin as NimbusSkinDef)
            : subtab === 'chrono'
              ? this.isChronoSkinOwned(skin as ChronoSkinDef)
              : this.isTetherSkinOwned(skin as TetherSkinDef);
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
    this.detail.replaceChildren();

    const heading = el('div', 'wardrobe-detail-heading', this.detail);
    const names = el('div', 'wardrobe-detail-names', heading);
    el('h2', '', names).textContent = skin.name;
    el('p', 'wardrobe-tagline', names).textContent = skin.tagline;

    const badges = el('div', 'wardrobe-detail-badges', heading);
    this.appendIssuedStampIfActive(badges, key);
    if (!owned) {
      const preview = el('span', 'wardrobe-preview-banner', badges);
      preview.textContent = `Previewing locked ${POWER_SUBTAB_LABELS[subtab]}`;
    }
    this.appendSwatchPips(badges, skin.swatch);

    const powerUnlocked = this.isPowerSubtabUnlocked(subtab);
    if (!powerUnlocked) {
      const req = powerUnlockRequirement(subtab) ?? 'Unlock this power through Heaven HR progression.';
      el('p', 'wardrobe-requirement is-locked-equipment', this.detail).textContent =
        `Equipment Not Yet Issued — ${req}`;
    } else if (owned) {
      el('p', 'wardrobe-requirement is-owned-note', this.detail).textContent = 'In your locker.';
    } else if (skin.price === null) {
      const award = 'citationId' in skin ? this.citations.find(c => c.id === skin.citationId) : undefined;
      el('p', 'wardrobe-requirement', this.detail).textContent = award
        ? `${award.title} · ${award.description}` : 'Citation reward';
    } else {
      el('p', 'wardrobe-requirement is-price-note', this.detail).textContent =
        `Costs ★ ${skin.price} (You have ★ ${state.goldStars})`;
    }

    delete this.equipButton.dataset.equipSkin;
    delete this.equipButton.dataset.equipPowerFx;
    delete this.equipButton.dataset.equipEarthSkin;
    delete this.equipButton.dataset.equipBoulderSkin;
    delete this.equipButton.dataset.equipNimbusSkin;
    delete this.equipButton.dataset.equipTetherSkin;
    delete this.equipButton.dataset.equipChronoSkin;
    delete this.equipButton.dataset.equipShrine;
    if (subtab === 'earth') this.equipButton.dataset.equipEarthSkin = skin.id;
    else if (subtab === 'boulder') this.equipButton.dataset.equipBoulderSkin = skin.id;
    else if (subtab === 'nimbus') this.equipButton.dataset.equipNimbusSkin = skin.id;
    else if (subtab === 'chrono') this.equipButton.dataset.equipChronoSkin = skin.id;
    else this.equipButton.dataset.equipTetherSkin = skin.id;
    if (!powerUnlocked) {
      this.equipButton.classList.remove('is-buy', 'is-trophy-locked');
      this.equipButton.textContent = 'Equipment Locked';
      this.equipButton.disabled = true;
      this.equipButton.title = powerUnlockRequirement(subtab) ?? 'Equipment not yet issued';
    } else {
      this.syncItemCta({ owned, equipped, price: skin.price, isTrophy: skin.price === null, goldStars: state.goldStars });
    }
  }

  private renderShrineDetail(shrine: ShrineMonumentDef | undefined, state: Readonly<CareerState>) {
    if (!shrine) return;
    const owned = this.isShrineOwned(shrine);
    const equipped = state.equippedShrine === shrine.id;
    const citation = shrine.citationId ? this.citations.find((c) => c.id === shrine.citationId) : undefined;
    this.detail.replaceChildren();

    const heading = el('div', 'wardrobe-detail-heading', this.detail);
    const names = el('div', 'wardrobe-detail-names', heading);
    el('h2', '', names).textContent = shrine.name;
    el('p', 'wardrobe-tagline', names).textContent = shrine.tagline;

    const badges = el('div', 'wardrobe-detail-badges', heading);
    this.appendIssuedStampIfActive(badges, `shrines:${shrine.id}`);
    if (citation) {
      const trophyBadge = el('span', 'wardrobe-pillar is-sprint', badges);
      trophyBadge.textContent = '🏆 Trophy';
    }
    if (!owned) {
      const preview = el('span', 'wardrobe-preview-banner', badges);
      preview.textContent = 'Previewing locked shrine';
    }
    this.appendSwatchPips(badges, shrine.swatch);

    if (owned) {
      el('p', 'wardrobe-requirement is-owned-note', this.detail).textContent = 'In your locker.';
    } else if (citation) {
      const progress = this.progressForCitation(citation, state);
      this.renderTrophyRequirement(citation, progress);
    } else if (shrine.price !== null && shrine.price > 0) {
      el('p', 'wardrobe-requirement is-price-note', this.detail).textContent =
        `Costs ★ ${shrine.price} (You have ★ ${state.goldStars})`;
    }

    this.equipButton.dataset.equipShrine = shrine.id;
    delete this.equipButton.dataset.equipSkin;
    delete this.equipButton.dataset.equipPowerFx;
    delete this.equipButton.dataset.equipEarthSkin;
    delete this.equipButton.dataset.equipBoulderSkin;
    delete this.equipButton.dataset.equipNimbusSkin;
    delete this.equipButton.dataset.equipTetherSkin;
    delete this.equipButton.dataset.equipChronoSkin;
    this.syncItemCta({ owned, equipped, price: shrine.price, isTrophy: Boolean(citation), goldStars: state.goldStars });
  }

  private renderTrophyRequirement(citation: CitationDef, progress: CitationProgress) {
    const card = el('div', 'wardrobe-citation is-compact', this.detail);
    card.dataset.citationId = citation.id;
    const top = el('div', 'wardrobe-citation-top', card);
    el('b', '', top).textContent = `Trophy: ${citation.title}`;
    el('span', 'wardrobe-progress-label', top).textContent = progress.label;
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

  private appendSwatchPips(parent: HTMLElement, swatch: { primary: string; secondary: string; accent: string }) {
    const row = el('span', 'locker-swatch-row', parent);
    row.setAttribute('aria-hidden', 'true');
    for (const color of [swatch.primary, swatch.secondary, swatch.accent]) {
      const dot = el('span', 'locker-swatch-dot', row);
      dot.style.background = color;
    }
  }

  private syncItemCta(opts: {
    owned: boolean;
    equipped: boolean;
    price: number | null;
    isTrophy: boolean;
    goldStars: number;
  }) {
    const { owned, equipped, price, isTrophy, goldStars } = opts;
    this.equipButton.classList.remove('is-buy', 'is-trophy-locked');
    this.equipButton.title = '';

    if (owned) {
      if (equipped) {
        this.equipButton.textContent = 'Equipped ✓';
        this.equipButton.disabled = true;
      } else {
        this.equipButton.textContent = 'Equip';
        this.equipButton.disabled = false;
      }
      return;
    }

    if (isTrophy || price === null) {
      this.equipButton.textContent = 'Locked · Trophy';
      this.equipButton.disabled = true;
      this.equipButton.classList.add('is-trophy-locked');
      return;
    }

    if (goldStars >= price) {
      this.equipButton.textContent = `Unlock · ★ ${price}`;
      this.equipButton.disabled = false;
      this.equipButton.classList.add('is-buy');
    } else {
      const shortfall = price - goldStars;
      this.equipButton.textContent = `Need ★ ${price}`;
      this.equipButton.disabled = true;
      this.equipButton.title = `Need ★ ${shortfall} more`;
    }
  }

  // ------------------------------------------------------------------ citations tab

  private renderCitationsTab(state: Readonly<CareerState>) {
    this.renderCareerLadder(state);
    const rows = this.citations.map((citation, index) => {
      const progress = this.progressForCitation(citation, state);
      const done = state.unlockedCitations.includes(citation.id) || progress.done;
      const ratio = progress.target > 0 ? progress.current / progress.target : 0;
      const remaining = Math.max(0, progress.target - progress.current);
      return { citation, index, progress, done, ratio, remaining };
    });

    const total = rows.length;
    const doneCount = rows.filter((r) => r.done).length;
    const activeCount = total - doneCount;

    const filterCounts: Record<CitationFilter, number> = {
      active: activeCount,
      all: total,
      done: doneCount,
    };
    for (const [filter, tab] of this.citationFilterButtons) {
      const active = filter === this.citationFilter;
      tab.textContent = `${CITATION_FILTER_LABELS[filter]} (${filterCounts[filter]})`;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    // Featured "Next Payout" spotlight card (closest unfinished Citation) in Active or All views.
    const sprintOpen = LEVELS.some(entry => this.career.isSprintUnlocked(entry.id));
    const unfinished = rows.filter(({ done, citation }) => !done &&
      (!citation.levelId || this.career.isLevelUnlocked(citation.levelId)) &&
      (citation.pillar !== 'sprint' || sprintOpen));
    const showGoal = this.careerPage === 'Overview' || (!this.careerPage && this.citationFilter !== 'done');
    if (showGoal && unfinished.length > 0) {
      const nextBest = [...unfinished].sort((a, b) => {
        if (Math.abs(b.ratio - a.ratio) > 1e-9) return b.ratio - a.ratio;
        if (Boolean(a.citation.levelId) !== Boolean(b.citation.levelId)) return a.citation.levelId ? -1 : 1;
        if (a.remaining !== b.remaining) return a.remaining - b.remaining;
        if (b.citation.rewardStars !== a.citation.rewardStars) return b.citation.rewardStars - a.citation.rewardStars;
        return a.index - b.index;
      })[0];
      this.renderBountySpotlight(nextBest.citation, nextBest.progress);
      this.bountySpotlight.hidden = false;
    } else {
      this.bountySpotlight.replaceChildren();
      delete this.bountySpotlight.dataset.spotlightCitation;
      this.bountySpotlight.hidden = true;
    }

    this.detail.replaceChildren();
    const summary = el('div', 'bounty-footer-summary', this.detail);
    el('b', '', summary).textContent = `Total earned: ★ ${state.lifetimeStarsEarned}`;
    el('small', '', summary).textContent =
      `Completed ${doneCount} / ${total} Citations · Spend ★ in the Locker`;

    if (this.careerPage && this.careerPage !== 'Citations') return;
    const visible = rows.filter((row) => {
      if (this.citationFilter === 'all') return true;
      return this.citationFilter === 'done' ? row.done : !row.done;
    });

    // Keep new awards visible before sorting by proximity to the next payout.
    visible.sort((a, b) => {
      const recent = Number(this.sessionUnseenCitations.has(b.citation.id)) - Number(this.sessionUnseenCitations.has(a.citation.id));
      if (recent) return recent;
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (!a.done && Math.abs(b.ratio - a.ratio) > 1e-9) return b.ratio - a.ratio;
      return a.index - b.index;
    });

    this.citationsList.replaceChildren();
    for (const { citation, progress, done } of visible) {
      const isFocused = this.focusedCitationId === citation.id;
      const slip = el(
        'article',
        `bounty-slip${done ? ' is-done' : ''}${citation.trophyReward ? ' has-trophy' : ''}${isFocused ? ' is-focused' : ''}`,
        this.citationsList,
      );
      slip.setAttribute('role', 'listitem');
      slip.dataset.citationId = citation.id;
      if (isFocused && typeof slip.scrollIntoView === 'function') {
        slip.scrollIntoView({ block: 'nearest' });
      }

      const body = el('div', 'bounty-slip-body', slip);
      const top = el('div', 'bounty-slip-top', body);
      if (this.careerPage) {
        el('span', 'citation-pin', top).innerHTML = medal;
        if (this.sessionUnseenCitations.has(citation.id)) el('b', 'new-ribbon', top).textContent = 'New';
      }
      const pillar = el('span', `wardrobe-pillar is-${citation.pillar}`, top);
      pillar.textContent = PILLAR_LABELS[citation.pillar] ?? citation.pillar;
      el('b', 'bounty-slip-title', top).textContent = citation.title;

      el('p', 'bounty-slip-desc', body).textContent = citation.description +
        (citation.id === 'foothills-graduate' ? ' HR note — Your fifteen minutes have been extended indefinitely.' : '');

      const progRow = el('div', 'wardrobe-progress-row', body);
      const meter = el('div', 'wardrobe-progress', progRow);
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-label', `${citation.title} progress`);
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(progress.target));
      meter.setAttribute('aria-valuenow', String(progress.current));
      const fill = el('span', 'wardrobe-progress-fill', meter);
      fill.style.width = `${Math.min(100, (progress.current / Math.max(1, progress.target)) * 100)}%`;
      el('span', 'wardrobe-progress-label', progRow).textContent = progress.label;

      const seal = el('div', `bounty-seal${done ? ' is-paid' : citation.trophyReward ? ' is-trophy' : ''}`, slip);
      const trophyName = citationTrophyLabel(citation);
      if (done) {
        el('b', 'bounty-seal-main', seal).textContent = '✓ PAID';
        el('small', 'bounty-seal-sub', seal).textContent = trophyName ?? `+${citation.rewardStars} ★`;
        seal.title = trophyName ? `+${citation.rewardStars} ★ · ${trophyName}` : `+${citation.rewardStars} ★`;
      } else {
        if (trophyName) {
          el('b', 'bounty-seal-main', seal).textContent = `🏆 +${citation.rewardStars} ★`;
          el('small', 'bounty-seal-sub', seal).textContent = trophyName;
        } else {
          el('b', 'bounty-seal-main', seal).textContent = `+${citation.rewardStars} ★`;
          el('small', 'bounty-seal-sub', seal).textContent = 'Bounty';
        }
      }
    }

    this.citationsList.hidden = visible.length === 0;
    this.empty.hidden = visible.length > 0;
    if (visible.length === 0) {
      this.empty.textContent = this.citationFilter === 'active'
        ? `All ${total} Heaven HR Citations completed — you’ve maxed out the personnel file!`
        : 'No completed Citations yet — finish climbs and pull off tricks to earn Gold Stars!';
    }


  }

  private renderPersonnelFile(state: Readonly<CareerState>) {
    const overview = this.careerPage === 'Overview';
    const promotions = this.careerPage === 'Promotions';
    this.careerLadder.hidden = !overview && !promotions;
    if (!overview) this.bountySpotlight.hidden = true;
    if (this.careerPage === 'Citations') return;
    this.citationsList.hidden = true;
    this.empty.hidden = true;
    this.careerStats.replaceChildren();
    if (promotions) return;
    if (overview) {
      const note = this.shiftNote;
      note.replaceChildren();
      const shift = state.lastShift;
      const peak = LEVELS.find(entry => entry.id === shift?.levelId);
      el('b', '', note).textContent = shift && peak
        ? `Last shift · ${peak.name} · ${shift.deaths} deaths · ${shift.stars} ★ stipend`
        : 'A note from Heaven HR';
      el('div', '', note).textContent = shift?.deaths === 0 ? '“A clean shift. Gary has requested a second sun.”'
        : state.friendlyFire ? '“Please remember which side of the boulder Gary belongs on.”'
        : state.totalDeaths ? '“We have approved your request for more bandages.”'
        : '“Your first assignment is simple. Keep the human in one piece.”';
      if (state.incidents.length) {
        const log = el('details', 'incident-log', note);
        el('summary', '', log).textContent = `Heaven HR Incident Log · ${state.incidents.length}/${INCIDENT_IDS.length}`;
        const list = el('ol', '', log);
        for (const id of state.incidents) el('li', '', list).textContent = INCIDENTS[id];
        el('small', '', log).textContent = state.incidents.length === INCIDENT_IDS.length
          ? 'Case closed. Marmot Gary issued to your Locker.'
          : 'Complete the file for a classified outfit.';
      }
      const recent = state.unlockedCitations.slice(-3).reverse().map(id => CITATIONS.find(c => c.id === id)?.title);
      if (recent.length) el('small', '', note).textContent = 'Latest citations · ' + recent.join('  ✦  ');

      for (const [label, count] of [
        ['Peaks cleared', state.mountainsCleared.length], ['Clutch saves', state.totalClutchSaves],
        ['Deaths', state.totalDeaths], ['Shrines', state.totalShrines],
      ] as const) {
        const stat = el('div', 'career-stat', this.careerStats);
        el('b', '', stat).textContent = String(count);
        el('span', '', stat).textContent = label;
      }
      return;
    }
    const records = this.hooks.getPersonalBests?.();
    const danger = LEVELS.filter(level => state.deathsByLevel[level.id])
      .sort((a, b) => state.deathsByLevel[b.id] - state.deathsByLevel[a.id])[0];
    const causes = state.deathsByKind;
    const favourite = (Object.keys(causes) as Array<keyof typeof causes>)
      .sort((a, b) => causes[b]! - causes[a]!)[0];
    el('p', 'career-record-note', this.careerStats).textContent =
      `Most dangerous peak · ${danger?.name ?? '—'}   /   Favourite accident · ${favourite ? CAUSE_LABELS[favourite] : '—'}   /   Friendly fire · ${state.friendlyFire}`;
    const table = el('table', 'career-records', this.careerStats);
    const head = el('tr', '', el('thead', '', table));
    for (const label of ['Mountain', 'Fastest climb', 'Fewest deaths', 'Sprint', 'Medal']) {
      el('th', '', head).textContent = label;
    }
    const body = el('tbody', '', table);
    for (const entry of LEVELS) {
      const run = records?.casual[entry.id];
      const sprint = records?.sprint[entry.id];
      const row = el('tr', '', body);
      const name = el('th', '', row);
      name.scope = 'row';
      const scene = el('span', 'record-scene', name);
      scene.innerHTML = mountainPoster({ ...entry, id: 'record-' + entry.id });
      el('span', '', name).textContent = entry.name;
      for (const value of [run ? formatClimbTime(run.fastestMs) : '—', run?.fewestDeaths ?? '—',
        sprint ? formatSprintTime(sprint.fastestMs) : '—']) {
        el('td', '', row).textContent = String(value);
      }
      const award = el('td', '', row);
      if (sprint?.medal) el('span', 'record-seal is-' + sprint.medal, award).textContent = sprint.medal;
      else award.textContent = '—';
    }
    el('p', 'career-record-note', this.careerStats).textContent =
      'Standard climbs and Official Sprints count toward personal bests.';
  }

  private renderCareerLadder(state: Readonly<CareerState>) {
    const sprintRecords = this.hooks.getSprintRecords();
    const current = computeCareerRank(state, sprintRecords);
    const next = getNextRankProgress(state, sprintRecords);

    this.careerLadder.replaceChildren();
    this.careerLadder.dataset.currentRank = String(current.rank);

    const head = el('div', 'hr-ladder-head', this.careerLadder);
    const titleWrap = el('div', 'hr-ladder-title-wrap', head);
    if (this.careerPage) el('span', 'career-medal', titleWrap).innerHTML = rankBadge(current.rank);
    const badge = el('span', 'hr-ladder-rank-badge', titleWrap);
    badge.textContent = `RANK ${current.rank}`;
    el('b', 'hr-ladder-title', titleWrap).textContent = current.title;
    const rate = el('span', 'hr-ladder-rate', head);
    rate.textContent = `${current.payGradeMultiplier.toFixed(2)}× Climb Stipend`;

    const nextRow = el('div', 'hr-ladder-next', this.careerLadder);
    if (next) {
      el('span', 'hr-ladder-next-label', nextRow).textContent =
        `Next: R${next.nextRank.rank} ${next.nextRank.title} (+${next.nextRank.promoBonusStars} ★) · ${next.requirement}`;
    } else {
      el('span', 'hr-ladder-next-label is-max', nextRow).textContent =
        `Max Rank Reached · ${current.title} (${current.payGradeMultiplier.toFixed(2)}× Stipend)`;
    }

    el('div', 'hr-ladder-meter', nextRow).innerHTML = rankMeter(current.rank, next);
    if (this.careerPage && this.careerPage !== 'Promotions') return;
    const ladder = this.careerPage ? this.careerLadder : el('details', 'rank-history', this.careerLadder);
    if (!this.careerPage) el('summary', '', ladder).textContent = 'All ranks & pay grades';
    const steps = el('ol', 'hr-ladder-steps', ladder);
    for (const rankDef of HR_RANKS) {
      const done = rankDef.rank < current.rank;
      const isCurrent = rankDef.rank === current.rank;
      const li = el(
        'li',
        `hr-ladder-step${done ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`,
        steps,
      );
      li.dataset.rankStep = String(rankDef.rank);
      const mark = el('span', 'hr-ladder-step-mark', li);
      if (this.careerPage) {
        mark.innerHTML = rankBadge(rankDef.rank);
        const label = el('div', 'rank-description', li);
        el('b', '', label).textContent = `R${rankDef.rank} · ${rankDef.title}${isCurrent ? ' · You are here' : ''}`;
        el('small', '', label).textContent = rankDef.requirementSummary;
        el('span', '', li).textContent = `${rankDef.payGradeMultiplier.toFixed(2)}× · +${rankDef.promoBonusStars} ★`;
        continue;
      }
      mark.textContent = done ? '✓' : `R${rankDef.rank}`;
      el('span', 'hr-ladder-step-name', li).textContent = rankDef.title;
      el('span', 'hr-ladder-step-rate', li).textContent = `${rankDef.payGradeMultiplier.toFixed(2)}×`;
    }
  }

  private renderBountySpotlight(citation: CitationDef, progress: CitationProgress) {
    this.bountySpotlight.replaceChildren();
    this.bountySpotlight.dataset.spotlightCitation = citation.id;

    const body = el('div', 'bounty-spotlight-body', this.bountySpotlight);
    const eyebrowRow = el('div', 'bounty-spotlight-head', body);
    el('span', 'bounty-spotlight-eyebrow', eyebrowRow).textContent = 'NEXT PAYOUT';
    const pillar = el('span', `wardrobe-pillar is-${citation.pillar}`, eyebrowRow);
    pillar.textContent = PILLAR_LABELS[citation.pillar] ?? citation.pillar;

    el('b', 'bounty-spotlight-title', body).textContent = citation.title;
    el('p', 'bounty-spotlight-desc', body).textContent = citation.description;

    const progRow = el('div', 'wardrobe-progress-row is-spotlight', body);
    const meter = el('div', 'wardrobe-progress is-spotlight', progRow);
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-label', `Next payout ${citation.title} progress`);
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', String(progress.target));
    meter.setAttribute('aria-valuenow', String(progress.current));
    const fill = el('span', 'wardrobe-progress-fill', meter);
    fill.style.width = `${Math.min(100, (progress.current / Math.max(1, progress.target)) * 100)}%`;
    el('span', 'wardrobe-progress-label', progRow).textContent = progress.label;

    const seal = el('div', `bounty-seal is-wax${citation.trophyReward ? ' is-trophy' : ''}`, this.bountySpotlight);
    const trophyName = citationTrophyLabel(citation);
    if (trophyName) {
      el('b', 'bounty-seal-main', seal).textContent = `🏆 +${citation.rewardStars} ★`;
      el('small', 'bounty-seal-sub', seal).textContent = trophyName;
    } else {
      el('b', 'bounty-seal-main', seal).textContent = `+${citation.rewardStars} ★`;
      el('small', 'bounty-seal-sub', seal).textContent = 'Wax Seal';
    }
  }
}

export function citationSkinName(id: CitationId): string {
  const citation = CITATIONS.find((entry) => entry.id === id);
  return citation ? (citationTrophyLabel(citation) ?? citation.title) : 'Locker reward';
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}
