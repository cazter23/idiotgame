import type { CosmeticPreviewPayload } from '../../sim/cosmetic-slots';
import type {
  BoulderSkinDef,
  BoulderSkinId,
  ChronoSkinDef,
  ChronoSkinId,
  CitationDef,
  CitationPillar,
  EarthSkinDef,
  EarthSkinId,
  GarySkinDef,
  GarySkinId,
  NimbusSkinDef,
  NimbusSkinId,
  PowerFxDef,
  PowerFxId,
  ShrineMonumentDef,
  ShrineMonumentId,
  SprintRecordsSnapshot,
  TetherSkinDef,
  TetherSkinId,
} from '../../sim/citations';
import type { SkinSwatch } from '../../sim/gary-skin-meta';
import type { RecordsByLevel, SprintRecordsByLevel } from '../run-records';

export type { SprintRecordsSnapshot };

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
export type CareerPage = 'Overview' | 'Citations' | 'Records' | 'Promotions';
export type ItemFilter = 'all' | 'owned' | 'locked';
export type CitationFilter = 'active' | 'all' | 'done';

export interface LockerCardUi {
  button: HTMLButtonElement;
  pip: HTMLElement;
  plate: HTMLElement;
}

export const TAB_ORDER: readonly LockerTab[] = ['gary', 'powers', 'shrines', 'sets', 'citations'];
export const TAB_LABELS: Record<LockerTab, string> = {
  gary: 'Gary',
  powers: 'Powers',
  shrines: 'Shrines',
  sets: 'Sets',
  citations: 'Citations',
};

export const ITEM_FILTER_ORDER: readonly ItemFilter[] = ['all', 'owned', 'locked'];
export const ITEM_FILTER_LABELS: Record<ItemFilter, string> = {
  all: 'All',
  owned: 'Owned',
  locked: 'Locked',
};

export const CITATION_FILTER_ORDER: readonly CitationFilter[] = ['active', 'all', 'done'];
export const CITATION_FILTER_LABELS: Record<CitationFilter, string> = {
  active: 'Active',
  all: 'All',
  done: 'Done',
};

export const POWER_SUBTAB_ORDER: readonly PowerSkinSubtab[] = ['gust', 'earth', 'boulder', 'nimbus', 'tether', 'chrono'];
export const POWER_SUBTAB_LABELS: Record<PowerSkinSubtab, string> = {
  gust: 'Gust',
  earth: 'Earth',
  boulder: 'Boulder',
  nimbus: 'Nimbus',
  tether: 'Tether',
  chrono: 'Chrono',
};
export const POWER_STAGE_LABELS: Record<PowerSkinSubtab, string> = {
  gust: 'Test Gust',
  earth: 'Test Earth',
  boulder: 'Test Boulder',
  nimbus: 'Test Nimbus',
  tether: 'Test Tether',
  chrono: 'Test Chrono',
};

export const PILLAR_LABELS: Record<CitationPillar, string> = {
  expedition: 'Expedition',
  combo: 'Combo',
  comedy: 'Comedy',
  sprint: 'Sprint',
};

export const FALLBACK_SWATCH: SkinSwatch = {
  hat: '#f2b134',
  shirt: '#f2b134',
  shorts: '#3b6bb5',
  accent: '#d9952a',
};

export const ISSUED_STAMP_MS = 700;
export const BANK_TICK_MS = 260;

/** Small DOM builder shared by the wardrobe modules. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}
