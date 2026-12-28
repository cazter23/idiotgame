// Pure-sim schema constants, limits, bounds, types, and shared helpers
// for the Heaven HR Field Architect (Level Creator).
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

import type {
  BiomeRanges,
  CustomRulesDef,
  MarmotGag,
  MidgroundDef,
  MovingPlatformStyle,
  PlatformStyle,
  Pt,
} from '../level';
import type { PowerKind } from '../powers';
import { CUSTOM_THEMES, type CustomLookDef, type LevelVisualTheme } from '../custom-theme-contract';

export {
  CUSTOM_BACKDROPS,
  CUSTOM_CAMPS,
  CUSTOM_COLOR_KEYS,
  CUSTOM_FOLIAGE_STYLES,
  CUSTOM_MUSIC_TRACKS,
  CUSTOM_SKY_FX,
  CUSTOM_SUMMIT_CROWNS,
  CUSTOM_SUMMIT_SPECTACLES,
  CUSTOM_TERRAIN_STYLES,
  CUSTOM_THEMES,
  CUSTOM_WEATHERS,
  hexColorToInt,
  intToHexColor,
  normalizeHexColor,
  sanitizeCustomColors,
} from '../custom-theme-contract';
export type {
  CustomBackdropKind,
  CustomCampKind,
  CustomColorKey,
  CustomColorPalette,
  CustomFoliageStyle,
  CustomLookDef,
  CustomMusicTrack,
  CustomSkyFx,
  CustomSummitCrownKind,
  CustomSummitSpectacleKind,
  CustomTerrainStyle,
  CustomWeatherKind,
  LevelVisualTheme,
} from '../custom-theme-contract';

export const CUSTOM_LEVEL_VERSION = 1 as const;
export const CUSTOM_LEVEL_V2 = 2 as const;

export const CUSTOM_LIMITS = {
  minLength: 1400,
  maxLength: 14000,
  minNodes: 4,
  maxNodes: 140,
  maxItems: 140,
  softMaxItems: 90,
  minClearanceFromStart: 220,
  minClearanceFromSummit: 180,
  maxNameLength: 42,
  maxAuthorLength: 24,
  maxLureTextLength: 24,
  maxBriefLength: 180,
  maxEpilogueLength: 180,
  maxQuoteLength: 30,
} as const;

export const CUSTOM_PROP_KINDS = [
  'picnic',
  'crate',
  'snappedTrunk',
  'cairn',
  'incidentBoard',
  'clawedPost',
  'singedGear',
  'flattenedCamp',
  'bentSign',
  'oldShrine',
  'closedBarrier',
  'brokenSled',
  'slalomGate',
  'hikerSnowman',
  'tikiTotem',
  'marmot',
  // Appended Field Architect-exclusive decorative props (never reorder: KGA2_ encodes by index).
  'campfireRing',
  'trailLantern',
  'waypost',
  'iceStatue',
  'skiPylon',
  'tikiTorch',
  'glowShrooms',
  'saguaro',
  'sundial',
  'neonGate',
  'crystalCluster',
  'radarDish',
  'streetLamp',
  'trophyPlinth',
  'goldenArch',
  'sphinxMarmot',
  'crackedHourglass',
  'velvetPost',
] as const;

export type CustomPropKind = (typeof CUSTOM_PROP_KINDS)[number];

/** Shared defaults and [min, max] bounds so catalog.ts, gizmos.ts, and sanitizeItem never drift. */
export const CUSTOM_ITEM_BOUNDS = {
  cutoutWidth: { min: 80, max: 1200, default: 240 },
  cutoutDepth: { min: 50, max: 520, default: 140 },
  patrolHalfWidth: { min: 20, max: 400, bearDefault: 110, goatDefault: 45, dustDevilDefault: 110, monitorDefault: 120 },
  beehiveHeight: { min: 80, max: 320, default: 155 },
  fallingTreeHeight: { min: 140, max: 340, default: 220 },
  geyserAngleDeg: { min: -35, max: 35, default: 0 },
  geyserPeriodMs: { min: 2400, max: 12000, default: 4400 },
  blowholeHeight: { min: 240, max: 520, default: 360 },
  blowholePeriodMs: { min: 2800, max: 12000, default: 5200 },
  phaseOffsetMs: { min: 0, max: 12000, default: 0 },
  boulderTriggerWidth: { min: 140, max: 1200, default: 360 },
  boulderSpawnOffsetX: { min: -900, max: 900, minAbs: 100, default: 260 },
  boulderSpawnOffsetY: { min: -240, max: 80, default: 0 },
  boulderMinGapMs: { min: 1400, max: 9000, default: 2800 },
  maxSpawns: { min: 1, max: 10, default: 3 },
  lavaVentTriggerWidth: { min: 160, max: 1400, default: 640 },
  lavaVentTriggerOffsetX: { min: -900, max: 900 },
  lavaVentTargetOffsetX: { min: -800, max: 800, default: -320 },
  lavaVentPeriodMs: { min: 2600, max: 10000, default: 4000 },
  crumbleBridgeWidth: { min: 80, max: 900, default: 220 },
  crumbleBridgeYOffset: { min: -360, max: 160, default: 0 },
  platformWidth: { min: 60, max: 1000, default: 220 },
  platformYOffset: { min: -560, max: 120, default: -140 },
  movingPlatformWidth: { min: 60, max: 500, default: 150 },
  movingPlatformYOffset: { min: -560, max: 120, default: -100 },
  movingPlatformDx: { min: -800, max: 800, default: 220 },
  movingPlatformDy: { min: -480, max: 480, default: -80 },
  movingPlatformPeriodMs: { min: 1600, max: 14000, default: 4600 },
  rotatingSlabLength: { min: 110, max: 500, default: 220 },
  rotatingSlabYOffset: { min: -480, max: 120, default: -90 },
  rotatingSlabPeriodMs: { min: 2400, max: 14000, default: 4800 },
  updraftWidth: { min: 50, max: 320, default: 90 },
  updraftHeight: { min: 140, max: 560, default: 320 },
  updraftLift: { min: 0.2, max: 2.5, default: 0.9 },
  mushroomRadius: { min: 24, max: 72, default: 38 },
  mushroomBounceVy: { min: 8, max: 22, default: 15 },
  iceZoneWidth: { min: 60, max: 1800, default: 300 },
  windZoneWidth: { min: 80, max: 2000, default: 360 },
  powderZoneWidth: { min: 80, max: 1800, default: 280 },
  screeZoneWidth: { min: 80, max: 1800, default: 280 },
  dustDevilSpeed: { min: 0, max: 4, default: 1.5 },
  dustDevilRadius: { min: 24, max: 90, default: 42 },
  sunPendulumYOffset: { min: -520, max: -120, default: -280 },
  sunPendulumArmLength: { min: 80, max: 360, default: 190 },
  sunPendulumBobRadius: { min: 22, max: 64, default: 32 },
  sunPendulumMaxAngle: { min: 0.25, max: 1.25, default: 0.78 },
  sunPendulumPeriodMs: { min: 1600, max: 9000, default: 3600 },
  solarPrismYOffset: { min: -480, max: -60, default: -220 },
  solarPrismAngle: { min: -3.14, max: 3.14, minDefault: 0.9, maxDefault: 2.24 },
  solarPrismRange: { min: 120, max: 820, default: 460 },
  solarPrismPeriodMs: { min: 1800, max: 10000, default: 4200 },
  avalancheTriggerOffsetX: { min: -900, max: 600, default: 240 },
  avalancheRunoutOffsetX: { min: 180, max: 2400, default: 900 },
  avalancheSpeed: { min: 2, max: 11, default: 5.2 },
  avalancheMassCount: { min: 2, max: 5, default: 3 },
  corniceWidth: { min: 60, max: 420, default: 160 },
  corniceYOffset: { min: -320, max: 60, default: 0 },
  corniceCrackMs: { min: 400, max: 4000, default: 1200 },
  corniceRebuildMs: { min: 1200, max: 10000, default: 3800 },
  snowballPatchRunoutOffsetX: { min: 120, max: 1400, default: 520 },
  snowballPatchGrowthPerPx: { min: 0.01, max: 0.16, default: 0.05 },
  starlightDomeYOffset: { min: -420, max: -40, default: -160 },
  starlightDomeRadius: { min: 110, max: 260, default: 150 },
  starlightDomeGravityScale: { min: 0.05, max: 0.6, default: 0.22 },
  starlightDomeDrift: { min: -1.5, max: 1.5, vxDefault: 0.04, vyDefault: -0.025 },
  sunFlareHeight: { min: 200, max: 760, default: 520 },
  sunFlareHalfWidth: { min: 18, max: 90, default: 32 },
  sunFlarePeriodMs: { min: 3000, max: 12000, default: 5600 },
  sunFlareTelegraphMs: { min: 1200, max: 4000, default: 1600 },
  sunFlareActiveMs: { min: 900, max: 4000, default: 1400 },
  rubberStampWidth: { min: 64, max: 220, default: 116 },
  rubberStampHoverHeight: { min: 110, max: 320, default: 180 },
  rubberStampPeriodMs: { min: 2800, max: 10000, default: 4600 },
  rubberStampTelegraphMs: { min: 1200, max: 4000, default: 1400 },
  soulTubeRejectOffset: { minX: -600, maxX: 600, defaultX: -220, minY: -500, maxY: 200, defaultY: -120 },
  soulTubeExpressOffset: { minX: -600, maxX: 600, defaultX: 280, minY: -500, maxY: 200, defaultY: -190 },
  hallMonitorYOffset: { min: -240, max: -20, default: -42 },
  hallMonitorSpeed: { min: 0.4, max: 5, default: 1.9 },
  triggerPadWidth: { min: 36, max: 160, default: 64 },
  triggerPadDelayMs: { min: 0, max: 5000, default: 0 },
  gravityZoneWidth: { min: 80, max: 1600, default: 320 },
  gravityZoneHeight: { min: 100, max: 700, default: 280 },
  gravityZoneYOffset: { min: -500, max: 80, default: 0 },
  gravityZoneScale: { min: 0.15, max: 2.0, default: 0.35 },
  groundItemYOffset: { min: -560, max: 120, default: 0 },
  rulesGravityScale: { min: 0.2, max: 2.0, default: 1 },
  rulesWalkSpeedScale: { min: 0.4, max: 2.2, default: 1 },
  rulesFaithMaxScale: { min: 0.5, max: 3.0, default: 1 },
  rulesFaithRegenScale: { min: 0, max: 3.0, default: 1 },
  rulesWindBias: { min: -2.0, max: 2.0, default: 0 },
} as const;

export const CUSTOM_V2_ITEM_KINDS = [
  'dustDevil',
  'sunPendulum',
  'solarPrism',
  'avalanche',
  'cornice',
  'snowballPatch',
  'starlightDome',
  'sunFlare',
  'rubberStamp',
  'soulTube',
  'hallMonitor',
  'powderZone',
  'screeZone',
  'prop',
  'checkpoint',
  'triggerPad',
  'quipTrigger',
  'gravityZone',
] as const;

export type CustomItemKind =
  | 'pond'
  | 'chasm'
  | 'lavaPit'
  | 'quicksand'
  | 'bear'
  | 'goat'
  | 'beehive'
  | 'chomper'
  | 'boulderZone'
  | 'snowballZone'
  | 'fallingTree'
  | 'geyser'
  | 'blowhole'
  | 'lavaVent'
  | 'crumbleBridge'
  | 'platform'
  | 'movingPlatform'
  | 'rotatingSlab'
  | 'updraft'
  | 'mushroom'
  | 'storm'
  | 'iceZone'
  | 'windZone'
  | 'sign'
  | 'split'
  | (typeof CUSTOM_V2_ITEM_KINDS)[number];

export type CustomItem = (
  | { id: string; kind: 'pond' | 'chasm' | 'lavaPit' | 'quicksand'; x: number; width: number; depth: number; lureText?: string }
  | { id: string; kind: 'bear' | 'goat'; x: number; patrolHalfWidth?: number; facing?: 1 | -1; yOffset?: number; lureText?: string }
  | { id: string; kind: 'beehive'; x: number; height?: number; lureText?: string }
  | { id: string; kind: 'chomper'; x: number; facing?: 1 | -1; yOffset?: number; lureText?: string }
  | { id: string; kind: 'fallingTree'; x: number; height?: number; leanDir?: 1 | -1; lureText?: string }
  | { id: string; kind: 'geyser'; x: number; gentle?: boolean; angleDeg?: number; periodMs?: number; phaseOffsetMs?: number; yOffset?: number; lureText?: string }
  | { id: string; kind: 'blowhole'; x: number; height?: number; periodMs?: number; phaseOffsetMs?: number }
  | {
      id: string;
      kind: 'boulderZone' | 'snowballZone';
      x: number;
      triggerWidth?: number;
      spawnOffsetX?: number;
      spawnOffsetY?: number;
      minGapMs?: number;
      maxSpawns?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'lavaVent';
      x: number;
      triggerWidth?: number;
      triggerOffsetX?: number;
      targetOffsetX?: number;
      periodMs?: number;
      maxSpawns?: number;
      lureText?: string;
    }
  | { id: string; kind: 'crumbleBridge'; x: number; width: number; yOffset?: number; style?: 'basalt' | 'alpine'; lureText?: string }
  | { id: string; kind: 'platform'; x: number; width: number; yOffset: number; solid?: boolean; style?: PlatformStyle }
  | {
      id: string;
      kind: 'movingPlatform';
      x: number;
      yOffset: number;
      dx: number;
      dy: number;
      width: number;
      periodMs?: number;
      trigger?: 'cycle' | 'weight';
      style?: MovingPlatformStyle;
    }
  | { id: string; kind: 'rotatingSlab'; x: number; yOffset: number; length: number; mode?: 'seesaw' | 'continuous'; periodMs?: number; dir?: 1 | -1 }
  | { id: string; kind: 'updraft'; x: number; width?: number; height?: number; lift?: number }
  | { id: string; kind: 'mushroom'; x: number; radius?: number; bounceVy?: number; yOffset?: number }
  | { id: string; kind: 'storm'; x: number; lureText?: string }
  | { id: string; kind: 'iceZone' | 'powderZone' | 'screeZone'; x: number; width: number }
  | { id: string; kind: 'windZone'; x: number; width: number; dir?: -1 | 1 }
  | { id: string; kind: 'sign'; x: number; text: string; subtitle?: string }
  | { id: string; kind: 'split'; x: number; label: string }
  | { id: string; kind: 'dustDevil'; x: number; patrolHalfWidth?: number; speed?: number; radius?: number; lureText?: string }
  | {
      id: string;
      kind: 'sunPendulum';
      x: number;
      yOffset?: number;
      armLength?: number;
      bobRadius?: number;
      maxAngle?: number;
      periodMs?: number;
      phaseOffsetMs?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'solarPrism';
      x: number;
      yOffset?: number;
      minAngle?: number;
      maxAngle?: number;
      range?: number;
      periodMs?: number;
      phaseOffsetMs?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'avalanche';
      x: number;
      triggerOffsetX?: number;
      runoutOffsetX?: number;
      speed?: number;
      massCount?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'cornice';
      x: number;
      width: number;
      yOffset?: number;
      anchorSide?: 'left' | 'right';
      crackMs?: number;
      rebuildMs?: number;
    }
  | { id: string; kind: 'snowballPatch'; x: number; runoutOffsetX?: number; growthPerPx?: number; lureText?: string }
  | {
      id: string;
      kind: 'starlightDome';
      x: number;
      yOffset?: number;
      radius?: number;
      gravityScale?: number;
      driftVx?: number;
      driftVy?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'sunFlare';
      x: number;
      height?: number;
      halfWidth?: number;
      periodMs?: number;
      telegraphMs?: number;
      activeMs?: number;
      phaseOffsetMs?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'rubberStamp';
      x: number;
      width?: number;
      hoverHeight?: number;
      periodMs?: number;
      telegraphMs?: number;
      phaseOffsetMs?: number;
      label?: string;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'soulTube';
      x: number;
      rejectOffsetX?: number;
      rejectOffsetY?: number;
      expressOffsetX?: number;
      expressOffsetY?: number;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'hallMonitor';
      x: number;
      patrolHalfWidth?: number;
      yOffset?: number;
      speed?: number;
      facing?: 1 | -1;
      lureText?: string;
    }
  | {
      id: string;
      kind: 'prop';
      x: number;
      propKind: CustomPropKind;
      tone?: number;
      color?: number;
      facing?: 1 | -1;
      beanie?: boolean;
      gag?: MarmotGag;
      yOffset?: number;
    }
  | { id: string; kind: 'checkpoint'; x: number; label?: string; yOffset?: number }
  | {
      id: string;
      kind: 'triggerPad';
      x: number;
      width?: number;
      targetId?: string;
      targetIds?: string[];
      delayMs?: number;
      yOffset?: number;
    }
  | { id: string; kind: 'quipTrigger'; x: number; text: string; once?: boolean; yOffset?: number }
  | {
      id: string;
      kind: 'gravityZone';
      x: number;
      width: number;
      height?: number;
      yOffset?: number;
      gravityScale?: number;
    }
) & { /** Editor-only lock; ignored by simulation and share codes. */ locked?: boolean };

/** Ground-anchored item kinds that may be raised onto platforms via `yOffset`. */
export const GROUND_Y_OFFSET_KINDS = [
  'mushroom',
  'checkpoint',
  'triggerPad',
  'quipTrigger',
  'geyser',
  'bear',
  'goat',
  'chomper',
  'prop',
] as const;
export const GROUND_Y_OFFSET_KIND_SET = new Set<CustomItemKind>(GROUND_Y_OFFSET_KINDS);

export interface CustomStoryDef {
  brief?: string;
  epilogue?: string;
  garyQuote?: string;
}

/** Attribution for a course imported or remixed from someone else's blueprint. */
export interface CustomRemixSource {
  title?: string;
  author?: string;
  shortCode?: string;
  courseId?: string;
}

export interface CustomLevelDoc {
  version: 1 | 2;
  id: string;
  name: string;
  author?: string;
  remixOf?: CustomRemixSource;
  theme: LevelVisualTheme;
  look?: CustomLookDef;
  biomes?: BiomeRanges;
  midground?: MidgroundDef;
  rules?: CustomRulesDef;
  story?: CustomStoryDef;
  loadout: PowerKind[];
  lockedLoadout?: boolean;
  surface: Pt[];
  summitX: number;
  items: CustomItem[];
  verified?: boolean;
  clearTimeMs?: number;
  seed?: number;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  message: string;
  itemId?: string;
  x?: number;
}


export type CutoutItem = Extract<CustomItem, { kind: 'pond' | 'chasm' | 'lavaPit' | 'quicksand' }>;

const CUTOUT_KINDS = new Set<CustomItemKind>(['pond', 'chasm', 'lavaPit', 'quicksand']);
const V2_KIND_SET = new Set<CustomItemKind>(CUSTOM_V2_ITEM_KINDS);

export const TRIGGERABLE_ITEM_KINDS = new Set<CustomItemKind>([
  'movingPlatform',
  'rotatingSlab',
  'geyser',
  'blowhole',
  'soulTube',
  'crumbleBridge',
  'rubberStamp',
  'sunFlare',
  'boulderZone',
]);

/** Return deduplicated trigger-target item IDs in order from `targetIds` then legacy `targetId`. */
export function getTriggerPadTargets(pad: {
  targetId?: string;
  targetIds?: readonly string[];
}): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw: unknown): void => {
    if (typeof raw !== 'string') return;
    const id = raw.trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  if (Array.isArray(pad.targetIds)) {
    for (const id of pad.targetIds) add(id);
  }
  add(pad.targetId);
  return out;
}

export const MIN_SURFACE_Y = 400;
export const MAX_SURFACE_Y = 6500;
export const LEFT_RUNOFF_PX = 320;
export const RIGHT_FLAT_RUNOFF_PX = 180;
export const RIGHT_TOTAL_RUNOFF_PX = 480;
export const WALL_HEIGHT_PX = 700;
export const DEFAULT_BASE_Y = 3000;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function clampNonZeroAbs(v: number, lo: number, hi: number, minAbs: number): number {
  const c = clamp(v, lo, hi);
  if (Math.abs(c) < minAbs) return c < 0 ? -minAbs : minAbs;
  return c;
}

export function isValidTheme(theme: unknown): theme is LevelVisualTheme {
  return typeof theme === 'string' && (CUSTOM_THEMES as readonly string[]).includes(theme);
}

export function isValidPropKind(v: unknown): v is CustomPropKind {
  return typeof v === 'string' && (CUSTOM_PROP_KINDS as readonly string[]).includes(v);
}

export function slugifyId(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned ? `custom-${cleaned}` : 'custom-peak';
}

export function stableSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 900000) + 100000;
}

/** Deterministic seeded PRNG (mulberry32) for procedural terrain generation. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isCutout(item: CustomItem): item is CutoutItem {
  return CUTOUT_KINDS.has(item.kind);
}

/** Return true if a CustomLevelDoc uses any v2-only fields or item kinds. */
export function hasV2Features(doc: CustomLevelDoc): boolean {
  if (doc.version === CUSTOM_LEVEL_V2) return true;
  if (doc.remixOf) return true;
  if (doc.look && Object.keys(doc.look).length > 0) return true;
  if (doc.biomes) return true;
  if (doc.midground && Object.keys(doc.midground).length > 0) return true;
  if (doc.rules && Object.keys(doc.rules).length > 0) return true;
  if (doc.story && Object.keys(doc.story).length > 0) return true;
  for (const item of doc.items) {
    if (V2_KIND_SET.has(item.kind)) return true;
    if (GROUND_Y_OFFSET_KIND_SET.has(item.kind) && 'yOffset' in item && item.yOffset !== undefined) return true;
    if ('lureText' in item && item.lureText !== undefined && item.lureText.trim().length > 0) return true;
    if (item.kind === 'lavaVent' && item.triggerOffsetX !== undefined) return true;
  }
  return false;
}

export function itemSpan(item: CustomItem): { x1: number; x2: number } {
  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand':
    case 'crumbleBridge':
    case 'platform':
    case 'iceZone':
    case 'windZone':
    case 'powderZone':
    case 'screeZone':
    case 'cornice': {
      const half = Math.max(0, item.width) / 2;
      return { x1: item.x - half, x2: item.x + half };
    }
    case 'bear':
    case 'goat':
    case 'dustDevil':
    case 'hallMonitor': {
      const fallback =
        item.kind === 'bear'
          ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault
          : item.kind === 'goat'
            ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault
            : item.kind === 'dustDevil'
              ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault
              : CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault;
      const half = Math.max(20, item.patrolHalfWidth ?? fallback);
      return { x1: item.x - half, x2: item.x + half };
    }
    case 'boulderZone':
    case 'snowballZone': {
      const half = Math.max(80, item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default) / 2;
      const spawnX = item.x + (item.spawnOffsetX ?? Math.round(half + 80));
      return {
        x1: Math.min(item.x - half, spawnX),
        x2: Math.max(item.x + half, spawnX),
      };
    }
    case 'lavaVent': {
      const triggerW = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.lavaVentTriggerWidth.default;
      const triggerCenter = item.x + (item.triggerOffsetX ?? Math.round(-80 - triggerW / 2));
      const t1 = triggerCenter - triggerW / 2;
      const t2 = triggerCenter + triggerW / 2;
      const targetX = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
      return {
        x1: Math.min(item.x, t1, targetX),
        x2: Math.max(item.x, t2, targetX),
      };
    }
    case 'rotatingSlab': {
      const half = Math.max(55, item.length / 2);
      return { x1: item.x - half, x2: item.x + half };
    }
    case 'movingPlatform': {
      const half = Math.max(24, item.width / 2);
      const lo = Math.min(item.x, item.x + item.dx) - half;
      const hi = Math.max(item.x, item.x + item.dx) + half;
      return { x1: lo, x2: hi };
    }
    case 'updraft': {
      const half = Math.max(24, (item.width ?? CUSTOM_ITEM_BOUNDS.updraftWidth.default) / 2);
      return { x1: item.x - half, x2: item.x + half };
    }
    case 'sunPendulum': {
      const arm = item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default;
      const bob = item.bobRadius ?? CUSTOM_ITEM_BOUNDS.sunPendulumBobRadius.default;
      const maxA = item.maxAngle ?? CUSTOM_ITEM_BOUNDS.sunPendulumMaxAngle.default;
      const reach = Math.sin(Math.min(Math.PI / 2, maxA)) * arm + bob;
      return { x1: item.x - reach, x2: item.x + reach };
    }
    case 'avalanche': {
      const triggerX = item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default);
      const runoutX = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default);
      return { x1: Math.min(item.x, triggerX, runoutX), x2: Math.max(item.x, triggerX, runoutX) };
    }
    case 'snowballPatch': {
      const runoutX = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default);
      return { x1: Math.min(item.x, runoutX), x2: Math.max(item.x, runoutX) };
    }
    case 'starlightDome': {
      const r = item.radius ?? CUSTOM_ITEM_BOUNDS.starlightDomeRadius.default;
      return { x1: item.x - r, x2: item.x + r };
    }
    case 'sunFlare': {
      const hw = item.halfWidth ?? CUSTOM_ITEM_BOUNDS.sunFlareHalfWidth.default;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'rubberStamp': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.rubberStampWidth.default) / 2;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'triggerPad': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.triggerPadWidth.default) / 2;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'gravityZone': {
      const hw = Math.max(0, item.width) / 2;
      return { x1: item.x - hw, x2: item.x + hw };
    }
    case 'quipTrigger':
      return { x1: item.x - 32, x2: item.x + 32 };
    default:
      return { x1: item.x, x2: item.x };
  }
}
