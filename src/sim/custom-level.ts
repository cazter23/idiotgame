// Pure-sim data model, validation, terrain authoring helpers, and terrain-carving compiler
// for the Heaven HR Field Architect (Level Creator).
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

import { GARY } from './config';
import type {
  AvalancheDef,
  BaseCampSignDef,
  BearDef,
  BeehiveDef,
  BiomeRanges,
  BlowholeDef,
  BoulderZoneDef,
  ChasmDef,
  ChomperDef,
  CorniceDef,
  CrumbleBridgeDef,
  CustomCheckpointDef,
  CustomRulesDef,
  DustDevilDef,
  FallingTreeDef,
  GeyserDef,
  GoatDef,
  HallMonitorDef,
  IceZoneDef,
  LavaPitDef,
  LavaVentDef,
  LevelDef,
  MarmotCameoDef,
  MarmotGag,
  MidgroundDef,
  MovingPlatformDef,
  MovingPlatformStyle,
  MushroomDef,
  PlatformDef,
  PlatformStyle,
  PondDef,
  PowderZoneDef,
  Pt,
  QuicksandDef,
  RotatingSlabDef,
  RubberStampDef,
  SceneryPropDef,
  ScreeZoneDef,
  SnowballPatchDef,
  SnowballZoneDef,
  SolarPrismDef,
  SoulTubeDef,
  SprintSplitDef,
  SprintTargets,
  StarlightDomeDef,
  StormDef,
  SunFlareDef,
  SunPendulumDef,
  TrailSignDef,
  TriggerPadDef,
  UpdraftDef,
  WindZoneDef,
} from './level';
import { DEFAULT_LOADOUT, normalizeLoadout, type PowerKind } from './powers';

import {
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
  type CustomBackdropKind,
  type CustomCampKind,
  type CustomColorKey,
  type CustomColorPalette,
  type CustomFoliageStyle,
  type CustomLookDef,
  type CustomMusicTrack,
  type CustomSkyFx,
  type CustomSummitCrownKind,
  type CustomSummitSpectacleKind,
  type CustomTerrainStyle,
  type CustomWeatherKind,
  type LevelVisualTheme,
} from './custom-theme-contract';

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
};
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
};

export const CUSTOM_LEVEL_VERSION = 1 as const;
export const CUSTOM_LEVEL_V2 = 2 as const;

export const CUSTOM_LIMITS = {
  minLength: 1400,
  maxLength: 14000,
  minNodes: 4,
  maxNodes: 80,
  maxItems: 75,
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
  rulesGravityScale: { min: 0.5, max: 1.6, default: 1 },
  rulesWalkSpeedScale: { min: 0.6, max: 1.6, default: 1 },
  rulesFaithMaxScale: { min: 0.5, max: 2.0, default: 1 },
  rulesFaithRegenScale: { min: 0.4, max: 2.0, default: 1 },
  rulesWindBias: { min: -1.5, max: 1.5, default: 0 },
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
  | { id: string; kind: 'bear' | 'goat'; x: number; patrolHalfWidth?: number; facing?: 1 | -1; lureText?: string }
  | { id: string; kind: 'beehive'; x: number; height?: number; lureText?: string }
  | { id: string; kind: 'chomper'; x: number; facing?: 1 | -1; lureText?: string }
  | { id: string; kind: 'fallingTree'; x: number; height?: number; leanDir?: 1 | -1; lureText?: string }
  | { id: string; kind: 'geyser'; x: number; gentle?: boolean; angleDeg?: number; periodMs?: number; phaseOffsetMs?: number; lureText?: string }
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
  | { id: string; kind: 'mushroom'; x: number; radius?: number; bounceVy?: number }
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
    }
  | { id: string; kind: 'checkpoint'; x: number; label?: string }
  | { id: string; kind: 'triggerPad'; x: number; width?: number; targetId?: string }
) & { /** Editor-only lock; ignored by simulation and share codes. */ locked?: boolean };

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

type CutoutItem = Extract<CustomItem, { kind: 'pond' | 'chasm' | 'lavaPit' | 'quicksand' }>;

const CUTOUT_KINDS = new Set<CustomItemKind>(['pond', 'chasm', 'lavaPit', 'quicksand']);
const V2_KIND_SET = new Set<CustomItemKind>(CUSTOM_V2_ITEM_KINDS);
const NON_HAZARD_KINDS = new Set<CustomItemKind>([
  'sign',
  'split',
  'platform',
  'movingPlatform',
  'updraft',
  'mushroom',
  'crumbleBridge',
  'powderZone',
  'screeZone',
  'prop',
  'checkpoint',
  'triggerPad',
]);
const GROUND_ANCHORED_KINDS = new Set<CustomItemKind>([
  'bear',
  'goat',
  'chomper',
  'fallingTree',
  'geyser',
  'blowhole',
  'mushroom',
  'dustDevil',
  'snowballPatch',
  'sunFlare',
  'rubberStamp',
  'soulTube',
  'prop',
  'checkpoint',
  'triggerPad',
]);
export const TRIGGERABLE_ITEM_KINDS = new Set<CustomItemKind>([
  'movingPlatform',
  'rotatingSlab',
  'geyser',
  'blowhole',
  'soulTube',
]);

const MIN_SURFACE_Y = 400;
const MAX_SURFACE_Y = 6500;
const LEFT_RUNOFF_PX = 320;
const RIGHT_FLAT_RUNOFF_PX = 180;
const RIGHT_TOTAL_RUNOFF_PX = 480;
const WALL_HEIGHT_PX = 700;
const DEFAULT_BASE_Y = 3000;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampNonZeroAbs(v: number, lo: number, hi: number, minAbs: number): number {
  const c = clamp(v, lo, hi);
  if (Math.abs(c) < minAbs) return c < 0 ? -minAbs : minAbs;
  return c;
}

function sanitizeLureText(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, CUSTOM_LIMITS.maxLureTextLength);
  return trimmed ? trimmed : undefined;
}

function isValidTheme(theme: unknown): theme is LevelVisualTheme {
  return typeof theme === 'string' && (CUSTOM_THEMES as readonly string[]).includes(theme);
}

function isValidPropKind(v: unknown): v is CustomPropKind {
  return typeof v === 'string' && (CUSTOM_PROP_KINDS as readonly string[]).includes(v);
}

function slugifyId(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned ? `custom-${cleaned}` : 'custom-peak';
}

function stableSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 900000) + 100000;
}

/** Deterministic seeded PRNG (mulberry32) for procedural terrain generation. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isCutout(item: CustomItem): item is CutoutItem {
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
    if ('lureText' in item && item.lureText !== undefined && item.lureText.trim().length > 0) return true;
    if (item.kind === 'lavaVent' && item.triggerOffsetX !== undefined) return true;
  }
  return false;
}

function itemSpan(item: CustomItem): { x1: number; x2: number } {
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
    default:
      return { x1: item.x, x2: item.x };
  }
}

/** Sample Y on an uncarved surface polyline at horizontal coordinate x (linear interpolation, clamped at ends). */
export function sampleSurfaceY(surface: readonly Pt[], x: number): number {
  if (surface.length === 0) return DEFAULT_BASE_Y;
  if (surface.length === 1) return Number.isFinite(surface[0].y) ? surface[0].y : DEFAULT_BASE_Y;

  let sorted: readonly Pt[] = surface;
  let monotonic = true;
  for (let i = 1; i < surface.length; i++) {
    if (surface[i].x < surface[i - 1].x) {
      monotonic = false;
      break;
    }
  }
  if (!monotonic) {
    sorted = [...surface].sort((a, b) => a.x - b.x);
  }

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (x < a.x || x > b.x) continue;
    const dx = b.x - a.x;
    if (dx <= 1e-6) return b.y;
    const t = (x - a.x) / dx;
    return a.y + t * (b.y - a.y);
  }

  return last.y;
}

/** Generate a deterministic, walkable monotonic mountain profile from pure parameters. */
export function generateProceduralTerrain(opts: {
  length: number;
  steepness: number;
  roughness: number;
  peaks: number;
  seed: number;
}): Pt[] {
  const length = Math.round(clamp(Number.isFinite(opts.length) ? opts.length : 4200, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
  const steepness = clamp(Number.isFinite(opts.steepness) ? opts.steepness : 0.45, 0, 1);
  const roughness = clamp(Number.isFinite(opts.roughness) ? opts.roughness : 0.35, 0, 1);
  const peaks = Math.round(clamp(Number.isFinite(opts.peaks) ? opts.peaks : 2, 0, 5));
  const rng = seededRandom(Math.floor(Math.abs(opts.seed || 1)));

  const nodeCount = Math.round(clamp(Math.floor(length / 320) + 2, 6, Math.min(32, CUSTOM_LIMITS.maxNodes)));
  const startY = DEFAULT_BASE_Y + Math.round(steepness * 500);
  const totalClimb = length * (0.06 + steepness * 0.14);

  const peakCenters: { u: number; amp: number; sigma: number }[] = [];
  for (let i = 0; i < peaks; i++) {
    const u = (i + 1) / (peaks + 1) + (rng() - 0.5) * 0.08;
    const amp = (110 + rng() * 140) * (0.4 + 0.6 * roughness);
    const sigma = 0.08 + rng() * 0.06;
    peakCenters.push({ u: clamp(u, 0.14, 0.86), amp, sigma });
  }

  const pts: Pt[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const u = i / (nodeCount - 1);
    const x = i === nodeCount - 1 ? length : Math.round(u * length);
    // Gentle ease-in at Base Camp and summit plateau.
    const trend = u * totalClimb;
    let relief = 0;
    for (const pk of peakCenters) {
      const d = (u - pk.u) / pk.sigma;
      relief += Math.exp(-d * d) * pk.amp;
    }
    const edgeFade = Math.sin(u * Math.PI);
    const jitter = (rng() - 0.5) * 2 * (140 * roughness) * edgeFade;
    const y = Math.round(clamp(startY - trend - relief + jitter, MIN_SURFACE_Y, MAX_SURFACE_Y));
    pts.push({ x, y });
  }

  return pts;
}

export type TerrainStampKind = 'mesa' | 'switchback' | 'bowl' | 'staircase' | 'cliffDrop';

/** Insert a clean monotonic terrain feature stamp centered around `x`, respecting `CUSTOM_LIMITS.maxNodes`. */
export function applyTerrainStamp(surface: readonly Pt[], x: number, stamp: TerrainStampKind): Pt[] {
  const sorted = [...surface]
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.x - b.x);
  if (sorted.length < 2) return sorted;

  const minX = sorted[0].x;
  const maxX = sorted[sorted.length - 1].x;
  const baseY = Math.round(sampleSurfaceY(sorted, x));
  const halfSpan = stamp === 'switchback' ? 280 : stamp === 'staircase' ? 260 : stamp === 'bowl' ? 240 : 210;
  const cx = clamp(x, minX + 40, maxX - 40);
  const lo = Math.max(minX + 10, Math.round(cx - halfSpan));
  const hi = Math.min(maxX - 10, Math.round(cx + halfSpan));
  if (hi - lo < 80) return sorted;

  const rel = (t: number) => Math.round(lo + (hi - lo) * t);
  const clampY = (y: number) => Math.round(clamp(y, MIN_SURFACE_Y, MAX_SURFACE_Y));

  let stampPts: Pt[];
  switch (stamp) {
    case 'mesa':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.2), y: clampY(baseY - 120) },
        { x: rel(0.8), y: clampY(baseY - 120) },
        { x: hi, y: clampY(baseY) },
      ];
      break;
    case 'switchback':
      stampPts = [
        { x: lo, y: clampY(baseY + 20) },
        { x: rel(0.28), y: clampY(baseY - 90) },
        { x: rel(0.55), y: clampY(baseY - 15) },
        { x: rel(0.82), y: clampY(baseY - 135) },
        { x: hi, y: clampY(baseY - 110) },
      ];
      break;
    case 'bowl':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.3), y: clampY(baseY + 115) },
        { x: rel(0.7), y: clampY(baseY + 115) },
        { x: hi, y: clampY(baseY) },
      ];
      break;
    case 'staircase':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.22), y: clampY(baseY) },
        { x: rel(0.34), y: clampY(baseY - 52) },
        { x: rel(0.56), y: clampY(baseY - 52) },
        { x: rel(0.68), y: clampY(baseY - 104) },
        { x: hi, y: clampY(baseY - 104) },
      ];
      break;
    case 'cliffDrop':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.38), y: clampY(baseY) },
        { x: rel(0.56), y: clampY(baseY + 150) },
        { x: hi, y: clampY(baseY + 150) },
      ];
      break;
  }

  // Replace existing vertices inside [lo, hi] while keeping outer endpoints intact.
  const kept = sorted.filter((p) => p.x < lo || p.x > hi);
  const merged = [...kept, ...stampPts].sort((a, b) => a.x - b.x);
  const dedup: Pt[] = [];
  for (const pt of merged) {
    if (dedup.length > 0 && Math.abs(pt.x - dedup[dedup.length - 1].x) < 2) {
      dedup[dedup.length - 1] = pt;
    } else {
      dedup.push(pt);
    }
  }

  // Trim interior points (never first or last) if we exceed maxNodes.
  while (dedup.length > CUSTOM_LIMITS.maxNodes) {
    let bestIdx = 1;
    let smallestDx = Infinity;
    for (let i = 1; i < dedup.length - 1; i++) {
      const dx = dedup[i + 1].x - dedup[i - 1].x;
      if (dx < smallestDx) {
        smallestDx = dx;
        bestIdx = i;
      }
    }
    dedup.splice(bestIdx, 1);
  }
  return dedup;
}

/** Create a clean, playable starter CustomLevelDoc ready for sculpting. */
export function createBlankCustomLevel(name = 'Untitled Peak', theme: LevelVisualTheme = 'sunny'): CustomLevelDoc {
  const safeTheme: LevelVisualTheme = isValidTheme(theme) ? theme : 'sunny';
  const cleanName = name.trim().slice(0, CUSTOM_LIMITS.maxNameLength) || 'Untitled Peak';
  const summitX = 3400;
  return {
    version: CUSTOM_LEVEL_VERSION,
    id: slugifyId(cleanName),
    name: cleanName,
    theme: safeTheme,
    loadout: [...DEFAULT_LOADOUT],
    surface: [
      { x: 0, y: 3000 },
      { x: 520, y: 2960 },
      { x: 1120, y: 2890 },
      { x: 1740, y: 2810 },
      { x: 2360, y: 2710 },
      { x: 2920, y: 2600 },
      { x: summitX, y: 2520 },
    ],
    summitX,
    items: [],
  };
}

/** Deep-clone a CustomLevelDoc so edits never alias the original data. */
export function cloneCustomLevel(doc: CustomLevelDoc): CustomLevelDoc {
  const out: CustomLevelDoc = {
    version: doc.version === CUSTOM_LEVEL_V2 ? CUSTOM_LEVEL_V2 : CUSTOM_LEVEL_VERSION,
    id: doc.id,
    name: doc.name,
    theme: doc.theme,
    loadout: [...doc.loadout],
    surface: doc.surface.map((p) => ({ x: p.x, y: p.y })),
    summitX: doc.summitX,
    items: doc.items.map((item) => ({ ...item })),
  };
  if (doc.author !== undefined) out.author = doc.author;
  if (doc.remixOf !== undefined) out.remixOf = { ...doc.remixOf };
  if (doc.look !== undefined) out.look = { ...doc.look };
  if (doc.biomes !== undefined) out.biomes = { ...doc.biomes };
  if (doc.midground !== undefined) {
    out.midground = {
      ...doc.midground,
      ...(doc.midground.cableCar ? { cableCar: { ...doc.midground.cableCar } } : {}),
    };
  }
  if (doc.rules !== undefined) {
    out.rules = {
      ...doc.rules,
      ...(doc.rules.allowedPowers ? { allowedPowers: [...doc.rules.allowedPowers] } : {}),
    };
  }
  if (doc.story !== undefined) out.story = { ...doc.story };
  if (doc.lockedLoadout !== undefined) out.lockedLoadout = doc.lockedLoadout;
  if (doc.verified !== undefined) out.verified = doc.verified;
  if (doc.clearTimeMs !== undefined) out.clearTimeMs = doc.clearTimeMs;
  if (doc.seed !== undefined) out.seed = doc.seed;
  return out;
}

function sanitizeLook(raw: CustomLookDef | undefined): CustomLookDef | undefined {
  if (!raw) return undefined;
  const out: CustomLookDef = {};
  if (raw.sky !== undefined && isValidTheme(raw.sky)) out.sky = raw.sky;
  if (raw.fixedTimeOfDay !== undefined && Number.isFinite(raw.fixedTimeOfDay)) {
    out.fixedTimeOfDay = Number(clamp(raw.fixedTimeOfDay, 0, 1).toFixed(3));
  }
  if (raw.palette !== undefined && isValidTheme(raw.palette)) out.palette = raw.palette;
  if (raw.weather !== undefined && (CUSTOM_WEATHERS as readonly string[]).includes(raw.weather)) out.weather = raw.weather;
  if (raw.snowy !== undefined) out.snowy = Boolean(raw.snowy);
  if (raw.backdrop !== undefined && (CUSTOM_BACKDROPS as readonly string[]).includes(raw.backdrop)) out.backdrop = raw.backdrop;
  if (raw.waterfallKind === 'water' || raw.waterfallKind === 'lava') out.waterfallKind = raw.waterfallKind;
  if (raw.camp !== undefined && (CUSTOM_CAMPS as readonly string[]).includes(raw.camp)) out.camp = raw.camp;
  if (raw.summitCrown !== undefined && (CUSTOM_SUMMIT_CROWNS as readonly string[]).includes(raw.summitCrown)) {
    out.summitCrown = raw.summitCrown;
  }
  if (raw.summitSpectacle !== undefined && (CUSTOM_SUMMIT_SPECTACLES as readonly string[]).includes(raw.summitSpectacle)) {
    out.summitSpectacle = raw.summitSpectacle;
  }
  const cleanColors = sanitizeCustomColors(raw.colors);
  if (cleanColors) out.colors = cleanColors;
  if (raw.terrainStyle !== undefined && (CUSTOM_TERRAIN_STYLES as readonly string[]).includes(raw.terrainStyle) && raw.terrainStyle !== 'auto') {
    out.terrainStyle = raw.terrainStyle;
  }
  if (raw.skyFx !== undefined && (CUSTOM_SKY_FX as readonly string[]).includes(raw.skyFx) && raw.skyFx !== 'auto') {
    out.skyFx = raw.skyFx;
  }
  if (raw.fogDensity !== undefined && Number.isFinite(raw.fogDensity)) {
    const fd = Number(clamp(raw.fogDensity, 0, 1.5).toFixed(2));
    if (fd !== 1) out.fogDensity = fd;
  }
  if (raw.foliageStyle !== undefined && (CUSTOM_FOLIAGE_STYLES as readonly string[]).includes(raw.foliageStyle) && raw.foliageStyle !== 'auto') {
    out.foliageStyle = raw.foliageStyle;
  }
  if (raw.foliageDensity !== undefined && Number.isFinite(raw.foliageDensity)) {
    const dens = Number(clamp(raw.foliageDensity, 0, 1.5).toFixed(2));
    if (dens !== 1) out.foliageDensity = dens;
  }
  if (raw.music !== undefined && (CUSTOM_MUSIC_TRACKS as readonly string[]).includes(raw.music)) {
    out.music = raw.music;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeBiomes(raw: BiomeRanges | undefined, summitX: number): BiomeRanges | undefined {
  if (!raw) return undefined;
  const alpineX = Math.round(clamp(Number.isFinite(raw.alpineX) ? raw.alpineX : summitX * 0.35, 100, summitX - 200));
  const ridgeX = Math.round(clamp(Number.isFinite(raw.ridgeX) ? raw.ridgeX : summitX * 0.7, alpineX + 100, summitX - 60));
  const out: BiomeRanges = { alpineX, ridgeX };
  if (raw.blend !== undefined && Number.isFinite(raw.blend)) {
    out.blend = Math.round(clamp(raw.blend, 60, 600));
  }
  return out;
}

function sanitizeMidground(raw: MidgroundDef | undefined, summitX: number): MidgroundDef | undefined {
  if (!raw) return undefined;
  const out: MidgroundDef = {};
  if (raw.waterfallX !== undefined && Number.isFinite(raw.waterfallX)) {
    out.waterfallX = Math.round(clamp(raw.waterfallX, 0, summitX));
  }
  if (raw.waterfallStyle === 'meadow' || raw.waterfallStyle === 'cliff') out.waterfallStyle = raw.waterfallStyle;
  if (raw.towerX !== undefined && Number.isFinite(raw.towerX)) {
    out.towerX = Math.round(clamp(raw.towerX, 0, summitX));
  }
  if (raw.cabinX !== undefined && Number.isFinite(raw.cabinX)) {
    out.cabinX = Math.round(clamp(raw.cabinX, 0, summitX));
  }
  if (raw.cableCar && Number.isFinite(raw.cableCar.x1) && Number.isFinite(raw.cableCar.x2)) {
    const x1 = Math.round(clamp(Math.min(raw.cableCar.x1, raw.cableCar.x2), 0, summitX));
    const x2 = Math.round(clamp(Math.max(raw.cableCar.x1, raw.cableCar.x2), x1 + 120, summitX + 200));
    out.cableCar = { x1, x2 };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRules(raw: CustomRulesDef | undefined): CustomRulesDef | undefined {
  if (!raw) return undefined;
  const out: CustomRulesDef = {};
  if (raw.gravityScale !== undefined && Number.isFinite(raw.gravityScale)) {
    out.gravityScale = Number(clamp(raw.gravityScale, CUSTOM_ITEM_BOUNDS.rulesGravityScale.min, CUSTOM_ITEM_BOUNDS.rulesGravityScale.max).toFixed(2));
  }
  if (raw.walkSpeedScale !== undefined && Number.isFinite(raw.walkSpeedScale)) {
    out.walkSpeedScale = Number(clamp(raw.walkSpeedScale, CUSTOM_ITEM_BOUNDS.rulesWalkSpeedScale.min, CUSTOM_ITEM_BOUNDS.rulesWalkSpeedScale.max).toFixed(2));
  }
  if (raw.faithMaxScale !== undefined && Number.isFinite(raw.faithMaxScale)) {
    out.faithMaxScale = Number(clamp(raw.faithMaxScale, CUSTOM_ITEM_BOUNDS.rulesFaithMaxScale.min, CUSTOM_ITEM_BOUNDS.rulesFaithMaxScale.max).toFixed(2));
  }
  if (raw.faithRegenScale !== undefined && Number.isFinite(raw.faithRegenScale)) {
    out.faithRegenScale = Number(clamp(raw.faithRegenScale, CUSTOM_ITEM_BOUNDS.rulesFaithRegenScale.min, CUSTOM_ITEM_BOUNDS.rulesFaithRegenScale.max).toFixed(2));
  }
  if (raw.windBias !== undefined && Number.isFinite(raw.windBias)) {
    out.windBias = Number(clamp(raw.windBias, CUSTOM_ITEM_BOUNDS.rulesWindBias.min, CUSTOM_ITEM_BOUNDS.rulesWindBias.max).toFixed(2));
  }
  if (raw.ironGary !== undefined) out.ironGary = Boolean(raw.ironGary);
  if (Array.isArray(raw.allowedPowers) && raw.allowedPowers.length > 0) {
    out.allowedPowers = [...new Set(raw.allowedPowers)];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRemixSource(raw: CustomRemixSource | undefined): CustomRemixSource | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: CustomRemixSource = {};
  if (typeof raw.title === 'string') {
    const title = raw.title.trim().slice(0, CUSTOM_LIMITS.maxNameLength);
    if (title) out.title = title;
  }
  if (typeof raw.author === 'string') {
    const author = raw.author.trim().slice(0, CUSTOM_LIMITS.maxAuthorLength);
    if (author) out.author = author;
  }
  if (typeof raw.shortCode === 'string') {
    const shortCode = raw.shortCode.trim().slice(0, 24);
    if (shortCode) out.shortCode = shortCode;
  }
  if (typeof raw.courseId === 'string') {
    const courseId = raw.courseId.trim().slice(0, 64);
    if (courseId) out.courseId = courseId;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeStory(raw: CustomStoryDef | undefined): CustomStoryDef | undefined {
  if (!raw) return undefined;
  const out: CustomStoryDef = {};
  if (typeof raw.brief === 'string') {
    const b = raw.brief.trim().slice(0, CUSTOM_LIMITS.maxBriefLength);
    if (b) out.brief = b;
  }
  if (typeof raw.epilogue === 'string') {
    const e = raw.epilogue.trim().slice(0, CUSTOM_LIMITS.maxEpilogueLength);
    if (e) out.epilogue = e;
  }
  if (typeof raw.garyQuote === 'string') {
    const q = raw.garyQuote.trim().slice(0, CUSTOM_LIMITS.maxQuoteLength);
    if (q) out.garyQuote = q;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Sort surface nodes by x, clamp bounds, normalize loadout via normalizeLoadout, and return a clean copy. */
export function normalizeCustomLevel(doc: CustomLevelDoc): CustomLevelDoc {
  const copy = cloneCustomLevel(doc);
  const summitX = Math.round(
    clamp(Number.isFinite(copy.summitX) ? copy.summitX : 3400, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength),
  );
  const name = (typeof copy.name === 'string' ? copy.name : '').trim().slice(0, CUSTOM_LIMITS.maxNameLength) || 'Untitled Peak';
  const id = (typeof copy.id === 'string' ? copy.id.trim() : '') || slugifyId(name);
  const theme: LevelVisualTheme = isValidTheme(copy.theme) ? copy.theme : 'sunny';
  const loadout = [...normalizeLoadout(copy.loadout)];

  const rawSurface = copy.surface
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({
      x: Math.round(clamp(p.x, -LEFT_RUNOFF_PX, summitX + RIGHT_TOTAL_RUNOFF_PX)),
      y: Math.round(clamp(p.y, MIN_SURFACE_Y, MAX_SURFACE_Y)),
    }))
    .sort((a, b) => a.x - b.x);

  const surface: Pt[] = [];
  for (const pt of rawSurface) {
    if (surface.length >= CUSTOM_LIMITS.maxNodes) break;
    if (surface.length > 0 && pt.x === surface[surface.length - 1].x) {
      surface[surface.length - 1] = pt;
    } else {
      surface.push(pt);
    }
  }

  const items = copy.items.slice(0, CUSTOM_LIMITS.maxItems).map((raw, idx) => {
    const clean = sanitizeItem(raw, idx, summitX);
    const locked = (raw as { locked?: unknown }).locked;
    if (locked === true) (clean as { locked?: boolean }).locked = true;
    return clean;
  });

  const out: CustomLevelDoc = {
    version: CUSTOM_LEVEL_VERSION,
    id,
    name,
    theme,
    loadout,
    surface,
    summitX,
    items,
  };

  if (typeof copy.author === 'string') {
    const trimmed = copy.author.trim().slice(0, CUSTOM_LIMITS.maxAuthorLength);
    if (trimmed) out.author = trimmed;
  }
  const remixOf = sanitizeRemixSource(copy.remixOf);
  if (remixOf) out.remixOf = remixOf;
  const look = sanitizeLook(copy.look);
  if (look) out.look = look;
  const biomes = sanitizeBiomes(copy.biomes, summitX);
  if (biomes) out.biomes = biomes;
  const midground = sanitizeMidground(copy.midground, summitX);
  if (midground) out.midground = midground;
  const rules = sanitizeRules(copy.rules);
  if (rules) out.rules = rules;
  const story = sanitizeStory(copy.story);
  if (story) out.story = story;
  if (copy.lockedLoadout !== undefined) out.lockedLoadout = Boolean(copy.lockedLoadout);
  if (copy.verified !== undefined) out.verified = Boolean(copy.verified);
  if (typeof copy.clearTimeMs === 'number' && Number.isFinite(copy.clearTimeMs) && copy.clearTimeMs > 0) {
    out.clearTimeMs = Math.round(copy.clearTimeMs);
  }
  if (typeof copy.seed === 'number' && Number.isFinite(copy.seed)) {
    out.seed = Math.max(1, Math.floor(Math.abs(copy.seed)));
  }

  out.version = hasV2Features(out) ? CUSTOM_LEVEL_V2 : CUSTOM_LEVEL_VERSION;
  return out;
}

function sanitizeItem(item: CustomItem, index: number, summitX: number): CustomItem {
  const id = (typeof item.id === 'string' && item.id.trim()) || `item-${index + 1}`;
  const x = Math.round(clamp(Number.isFinite(item.x) ? item.x : 0, 0, summitX));
  const B = CUSTOM_ITEM_BOUNDS;
  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand': {
      const out: Extract<CustomItem, { kind: 'pond' | 'chasm' | 'lavaPit' | 'quicksand' }> = {
        id,
        kind: item.kind,
        x,
        width: Math.round(clamp(Number.isFinite(item.width) ? item.width : B.cutoutWidth.default, B.cutoutWidth.min, B.cutoutWidth.max)),
        depth: Math.round(clamp(Number.isFinite(item.depth) ? item.depth : B.cutoutDepth.default, B.cutoutDepth.min, B.cutoutDepth.max)),
      };
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'bear':
    case 'goat': {
      const out: Extract<CustomItem, { kind: 'bear' | 'goat' }> = { id, kind: item.kind, x };
      if (item.patrolHalfWidth !== undefined && Number.isFinite(item.patrolHalfWidth)) {
        out.patrolHalfWidth = Math.round(clamp(item.patrolHalfWidth, B.patrolHalfWidth.min, B.patrolHalfWidth.max));
      }
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'beehive': {
      const out: Extract<CustomItem, { kind: 'beehive' }> = { id, kind: 'beehive', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.beehiveHeight.min, B.beehiveHeight.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'chomper': {
      const out: Extract<CustomItem, { kind: 'chomper' }> = { id, kind: 'chomper', x };
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'fallingTree': {
      const out: Extract<CustomItem, { kind: 'fallingTree' }> = { id, kind: 'fallingTree', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.fallingTreeHeight.min, B.fallingTreeHeight.max));
      }
      if (item.leanDir === 1 || item.leanDir === -1) out.leanDir = item.leanDir;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'geyser': {
      const out: Extract<CustomItem, { kind: 'geyser' }> = { id, kind: 'geyser', x };
      if (item.gentle !== undefined) out.gentle = Boolean(item.gentle);
      if (item.angleDeg !== undefined && Number.isFinite(item.angleDeg)) {
        out.angleDeg = Math.round(clamp(item.angleDeg, B.geyserAngleDeg.min, B.geyserAngleDeg.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.geyserPeriodMs.min, B.geyserPeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'blowhole': {
      const out: Extract<CustomItem, { kind: 'blowhole' }> = { id, kind: 'blowhole', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.blowholeHeight.min, B.blowholeHeight.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.blowholePeriodMs.min, B.blowholePeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      return out;
    }
    case 'boulderZone':
    case 'snowballZone': {
      const out: Extract<CustomItem, { kind: 'boulderZone' | 'snowballZone' }> = { id, kind: item.kind, x };
      if (item.triggerWidth !== undefined && Number.isFinite(item.triggerWidth)) {
        out.triggerWidth = Math.round(clamp(item.triggerWidth, B.boulderTriggerWidth.min, B.boulderTriggerWidth.max));
      }
      if (item.spawnOffsetX !== undefined && Number.isFinite(item.spawnOffsetX)) {
        out.spawnOffsetX = Math.round(
          clampNonZeroAbs(
            item.spawnOffsetX,
            B.boulderSpawnOffsetX.min,
            B.boulderSpawnOffsetX.max,
            B.boulderSpawnOffsetX.minAbs,
          ),
        );
      }
      if (item.spawnOffsetY !== undefined && Number.isFinite(item.spawnOffsetY)) {
        out.spawnOffsetY = Math.round(clamp(item.spawnOffsetY, B.boulderSpawnOffsetY.min, B.boulderSpawnOffsetY.max));
      }
      if (item.minGapMs !== undefined && Number.isFinite(item.minGapMs)) {
        out.minGapMs = Math.round(clamp(item.minGapMs, B.boulderMinGapMs.min, B.boulderMinGapMs.max));
      }
      if (item.maxSpawns !== undefined && Number.isFinite(item.maxSpawns)) {
        out.maxSpawns = Math.round(clamp(item.maxSpawns, B.maxSpawns.min, B.maxSpawns.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'lavaVent': {
      const out: Extract<CustomItem, { kind: 'lavaVent' }> = { id, kind: 'lavaVent', x };
      if (item.triggerWidth !== undefined && Number.isFinite(item.triggerWidth)) {
        out.triggerWidth = Math.round(clamp(item.triggerWidth, B.lavaVentTriggerWidth.min, B.lavaVentTriggerWidth.max));
      }
      if (item.triggerOffsetX !== undefined && Number.isFinite(item.triggerOffsetX)) {
        out.triggerOffsetX = Math.round(
          clamp(item.triggerOffsetX, B.lavaVentTriggerOffsetX.min, B.lavaVentTriggerOffsetX.max),
        );
      }
      if (item.targetOffsetX !== undefined && Number.isFinite(item.targetOffsetX)) {
        out.targetOffsetX = Math.round(
          clamp(item.targetOffsetX, B.lavaVentTargetOffsetX.min, B.lavaVentTargetOffsetX.max),
        );
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.lavaVentPeriodMs.min, B.lavaVentPeriodMs.max));
      }
      if (item.maxSpawns !== undefined && Number.isFinite(item.maxSpawns)) {
        out.maxSpawns = Math.round(clamp(item.maxSpawns, B.maxSpawns.min, B.maxSpawns.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'crumbleBridge': {
      const out: Extract<CustomItem, { kind: 'crumbleBridge' }> = {
        id,
        kind: 'crumbleBridge',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.crumbleBridgeWidth.default, B.crumbleBridgeWidth.min, B.crumbleBridgeWidth.max),
        ),
      };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.crumbleBridgeYOffset.min, B.crumbleBridgeYOffset.max));
      }
      if (item.style === 'basalt' || item.style === 'alpine') out.style = item.style;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'platform': {
      const out: Extract<CustomItem, { kind: 'platform' }> = {
        id,
        kind: 'platform',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.platformWidth.default, B.platformWidth.min, B.platformWidth.max),
        ),
        yOffset: Math.round(
          clamp(Number.isFinite(item.yOffset) ? item.yOffset : B.platformYOffset.default, B.platformYOffset.min, B.platformYOffset.max),
        ),
      };
      if (item.solid !== undefined) out.solid = Boolean(item.solid);
      if (item.style !== undefined) out.style = item.style;
      return out;
    }
    case 'movingPlatform': {
      const out: Extract<CustomItem, { kind: 'movingPlatform' }> = {
        id,
        kind: 'movingPlatform',
        x,
        yOffset: Math.round(
          clamp(
            Number.isFinite(item.yOffset) ? item.yOffset : B.movingPlatformYOffset.default,
            B.movingPlatformYOffset.min,
            B.movingPlatformYOffset.max,
          ),
        ),
        dx: Math.round(
          clamp(Number.isFinite(item.dx) ? item.dx : B.movingPlatformDx.default, B.movingPlatformDx.min, B.movingPlatformDx.max),
        ),
        dy: Math.round(
          clamp(Number.isFinite(item.dy) ? item.dy : B.movingPlatformDy.default, B.movingPlatformDy.min, B.movingPlatformDy.max),
        ),
        width: Math.round(
          clamp(
            Number.isFinite(item.width) ? item.width : B.movingPlatformWidth.default,
            B.movingPlatformWidth.min,
            B.movingPlatformWidth.max,
          ),
        ),
      };
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.movingPlatformPeriodMs.min, B.movingPlatformPeriodMs.max));
      }
      if (item.trigger === 'cycle' || item.trigger === 'weight') out.trigger = item.trigger;
      if (item.style !== undefined) out.style = item.style;
      return out;
    }
    case 'rotatingSlab': {
      const out: Extract<CustomItem, { kind: 'rotatingSlab' }> = {
        id,
        kind: 'rotatingSlab',
        x,
        yOffset: Math.round(
          clamp(
            Number.isFinite(item.yOffset) ? item.yOffset : B.rotatingSlabYOffset.default,
            B.rotatingSlabYOffset.min,
            B.rotatingSlabYOffset.max,
          ),
        ),
        length: Math.round(
          clamp(
            Number.isFinite(item.length) ? item.length : B.rotatingSlabLength.default,
            B.rotatingSlabLength.min,
            B.rotatingSlabLength.max,
          ),
        ),
      };
      if (item.mode === 'seesaw' || item.mode === 'continuous') out.mode = item.mode;
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.rotatingSlabPeriodMs.min, B.rotatingSlabPeriodMs.max));
      }
      if (item.dir === 1 || item.dir === -1) out.dir = item.dir;
      return out;
    }
    case 'updraft': {
      const out: Extract<CustomItem, { kind: 'updraft' }> = { id, kind: 'updraft', x };
      if (item.width !== undefined && Number.isFinite(item.width)) {
        out.width = Math.round(clamp(item.width, B.updraftWidth.min, B.updraftWidth.max));
      }
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.updraftHeight.min, B.updraftHeight.max));
      }
      if (item.lift !== undefined && Number.isFinite(item.lift)) {
        out.lift = Number(clamp(item.lift, B.updraftLift.min, B.updraftLift.max).toFixed(2));
      }
      return out;
    }
    case 'mushroom': {
      const out: Extract<CustomItem, { kind: 'mushroom' }> = { id, kind: 'mushroom', x };
      if (item.radius !== undefined && Number.isFinite(item.radius)) {
        out.radius = Math.round(clamp(item.radius, B.mushroomRadius.min, B.mushroomRadius.max));
      }
      if (item.bounceVy !== undefined && Number.isFinite(item.bounceVy)) {
        out.bounceVy = Number(clamp(item.bounceVy, B.mushroomBounceVy.min, B.mushroomBounceVy.max).toFixed(2));
      }
      return out;
    }
    case 'storm': {
      const out: Extract<CustomItem, { kind: 'storm' }> = { id, kind: 'storm', x };
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'iceZone':
      return {
        id,
        kind: 'iceZone',
        x,
        width: Math.round(clamp(Number.isFinite(item.width) ? item.width : B.iceZoneWidth.default, B.iceZoneWidth.min, B.iceZoneWidth.max)),
      };
    case 'powderZone':
      return {
        id,
        kind: 'powderZone',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.powderZoneWidth.default, B.powderZoneWidth.min, B.powderZoneWidth.max),
        ),
      };
    case 'screeZone':
      return {
        id,
        kind: 'screeZone',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.screeZoneWidth.default, B.screeZoneWidth.min, B.screeZoneWidth.max),
        ),
      };
    case 'windZone': {
      const out: Extract<CustomItem, { kind: 'windZone' }> = {
        id,
        kind: 'windZone',
        x,
        width: Math.round(clamp(Number.isFinite(item.width) ? item.width : B.windZoneWidth.default, B.windZoneWidth.min, B.windZoneWidth.max)),
      };
      if (item.dir === 1 || item.dir === -1) out.dir = item.dir;
      return out;
    }
    case 'sign': {
      const out: Extract<CustomItem, { kind: 'sign' }> = {
        id,
        kind: 'sign',
        x,
        text: (typeof item.text === 'string' ? item.text : '').trim().slice(0, 28),
      };
      if (typeof item.subtitle === 'string') {
        const sub = item.subtitle.trim().slice(0, 28);
        if (sub) out.subtitle = sub;
      }
      return out;
    }
    case 'split':
      return {
        id,
        kind: 'split',
        x,
        label: (typeof item.label === 'string' ? item.label : '').trim().slice(0, 28),
      };
    case 'dustDevil': {
      const out: Extract<CustomItem, { kind: 'dustDevil' }> = { id, kind: 'dustDevil', x };
      if (item.patrolHalfWidth !== undefined && Number.isFinite(item.patrolHalfWidth)) {
        out.patrolHalfWidth = Math.round(clamp(item.patrolHalfWidth, B.patrolHalfWidth.min, B.patrolHalfWidth.max));
      }
      if (item.speed !== undefined && Number.isFinite(item.speed)) {
        out.speed = Number(clamp(item.speed, B.dustDevilSpeed.min, B.dustDevilSpeed.max).toFixed(2));
      }
      if (item.radius !== undefined && Number.isFinite(item.radius)) {
        out.radius = Math.round(clamp(item.radius, B.dustDevilRadius.min, B.dustDevilRadius.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'sunPendulum': {
      const out: Extract<CustomItem, { kind: 'sunPendulum' }> = { id, kind: 'sunPendulum', x };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.sunPendulumYOffset.min, B.sunPendulumYOffset.max));
      }
      if (item.armLength !== undefined && Number.isFinite(item.armLength)) {
        out.armLength = Math.round(clamp(item.armLength, B.sunPendulumArmLength.min, B.sunPendulumArmLength.max));
      }
      if (item.bobRadius !== undefined && Number.isFinite(item.bobRadius)) {
        out.bobRadius = Math.round(clamp(item.bobRadius, B.sunPendulumBobRadius.min, B.sunPendulumBobRadius.max));
      }
      if (item.maxAngle !== undefined && Number.isFinite(item.maxAngle)) {
        out.maxAngle = Number(clamp(item.maxAngle, B.sunPendulumMaxAngle.min, B.sunPendulumMaxAngle.max).toFixed(2));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.sunPendulumPeriodMs.min, B.sunPendulumPeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'solarPrism': {
      const out: Extract<CustomItem, { kind: 'solarPrism' }> = { id, kind: 'solarPrism', x };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.solarPrismYOffset.min, B.solarPrismYOffset.max));
      }
      if (item.minAngle !== undefined && Number.isFinite(item.minAngle)) {
        out.minAngle = Number(clamp(item.minAngle, B.solarPrismAngle.min, B.solarPrismAngle.max).toFixed(2));
      }
      if (item.maxAngle !== undefined && Number.isFinite(item.maxAngle)) {
        out.maxAngle = Number(clamp(item.maxAngle, B.solarPrismAngle.min, B.solarPrismAngle.max).toFixed(2));
      }
      if (item.range !== undefined && Number.isFinite(item.range)) {
        out.range = Math.round(clamp(item.range, B.solarPrismRange.min, B.solarPrismRange.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.solarPrismPeriodMs.min, B.solarPrismPeriodMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'avalanche': {
      const out: Extract<CustomItem, { kind: 'avalanche' }> = { id, kind: 'avalanche', x };
      if (item.triggerOffsetX !== undefined && Number.isFinite(item.triggerOffsetX)) {
        out.triggerOffsetX = Math.round(
          clamp(item.triggerOffsetX, B.avalancheTriggerOffsetX.min, B.avalancheTriggerOffsetX.max),
        );
      }
      if (item.runoutOffsetX !== undefined && Number.isFinite(item.runoutOffsetX)) {
        out.runoutOffsetX = Math.round(
          clamp(item.runoutOffsetX, B.avalancheRunoutOffsetX.min, B.avalancheRunoutOffsetX.max),
        );
      }
      if (item.speed !== undefined && Number.isFinite(item.speed)) {
        out.speed = Number(clamp(item.speed, B.avalancheSpeed.min, B.avalancheSpeed.max).toFixed(2));
      }
      if (item.massCount !== undefined && Number.isFinite(item.massCount)) {
        out.massCount = Math.round(clamp(item.massCount, B.avalancheMassCount.min, B.avalancheMassCount.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'cornice': {
      const out: Extract<CustomItem, { kind: 'cornice' }> = {
        id,
        kind: 'cornice',
        x,
        width: Math.round(
          clamp(Number.isFinite(item.width) ? item.width : B.corniceWidth.default, B.corniceWidth.min, B.corniceWidth.max),
        ),
      };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.corniceYOffset.min, B.corniceYOffset.max));
      }
      if (item.anchorSide === 'left' || item.anchorSide === 'right') out.anchorSide = item.anchorSide;
      if (item.crackMs !== undefined && Number.isFinite(item.crackMs)) {
        out.crackMs = Math.round(clamp(item.crackMs, B.corniceCrackMs.min, B.corniceCrackMs.max));
      }
      if (item.rebuildMs !== undefined && Number.isFinite(item.rebuildMs)) {
        out.rebuildMs = Math.round(clamp(item.rebuildMs, B.corniceRebuildMs.min, B.corniceRebuildMs.max));
      }
      return out;
    }
    case 'snowballPatch': {
      const out: Extract<CustomItem, { kind: 'snowballPatch' }> = { id, kind: 'snowballPatch', x };
      if (item.runoutOffsetX !== undefined && Number.isFinite(item.runoutOffsetX)) {
        out.runoutOffsetX = Math.round(
          clamp(item.runoutOffsetX, B.snowballPatchRunoutOffsetX.min, B.snowballPatchRunoutOffsetX.max),
        );
      }
      if (item.growthPerPx !== undefined && Number.isFinite(item.growthPerPx)) {
        out.growthPerPx = Number(
          clamp(item.growthPerPx, B.snowballPatchGrowthPerPx.min, B.snowballPatchGrowthPerPx.max).toFixed(3),
        );
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'starlightDome': {
      const out: Extract<CustomItem, { kind: 'starlightDome' }> = { id, kind: 'starlightDome', x };
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.starlightDomeYOffset.min, B.starlightDomeYOffset.max));
      }
      if (item.radius !== undefined && Number.isFinite(item.radius)) {
        out.radius = Math.round(clamp(item.radius, B.starlightDomeRadius.min, B.starlightDomeRadius.max));
      }
      if (item.gravityScale !== undefined && Number.isFinite(item.gravityScale)) {
        out.gravityScale = Number(
          clamp(item.gravityScale, B.starlightDomeGravityScale.min, B.starlightDomeGravityScale.max).toFixed(2),
        );
      }
      if (item.driftVx !== undefined && Number.isFinite(item.driftVx)) {
        out.driftVx = Number(clamp(item.driftVx, B.starlightDomeDrift.min, B.starlightDomeDrift.max).toFixed(3));
      }
      if (item.driftVy !== undefined && Number.isFinite(item.driftVy)) {
        out.driftVy = Number(clamp(item.driftVy, B.starlightDomeDrift.min, B.starlightDomeDrift.max).toFixed(3));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'sunFlare': {
      const out: Extract<CustomItem, { kind: 'sunFlare' }> = { id, kind: 'sunFlare', x };
      if (item.height !== undefined && Number.isFinite(item.height)) {
        out.height = Math.round(clamp(item.height, B.sunFlareHeight.min, B.sunFlareHeight.max));
      }
      if (item.halfWidth !== undefined && Number.isFinite(item.halfWidth)) {
        out.halfWidth = Math.round(clamp(item.halfWidth, B.sunFlareHalfWidth.min, B.sunFlareHalfWidth.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.sunFlarePeriodMs.min, B.sunFlarePeriodMs.max));
      }
      if (item.telegraphMs !== undefined && Number.isFinite(item.telegraphMs)) {
        out.telegraphMs = Math.round(clamp(item.telegraphMs, B.sunFlareTelegraphMs.min, B.sunFlareTelegraphMs.max));
      }
      if (item.activeMs !== undefined && Number.isFinite(item.activeMs)) {
        out.activeMs = Math.round(clamp(item.activeMs, B.sunFlareActiveMs.min, B.sunFlareActiveMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'rubberStamp': {
      const out: Extract<CustomItem, { kind: 'rubberStamp' }> = { id, kind: 'rubberStamp', x };
      if (item.width !== undefined && Number.isFinite(item.width)) {
        out.width = Math.round(clamp(item.width, B.rubberStampWidth.min, B.rubberStampWidth.max));
      }
      if (item.hoverHeight !== undefined && Number.isFinite(item.hoverHeight)) {
        out.hoverHeight = Math.round(clamp(item.hoverHeight, B.rubberStampHoverHeight.min, B.rubberStampHoverHeight.max));
      }
      if (item.periodMs !== undefined && Number.isFinite(item.periodMs)) {
        out.periodMs = Math.round(clamp(item.periodMs, B.rubberStampPeriodMs.min, B.rubberStampPeriodMs.max));
      }
      if (item.telegraphMs !== undefined && Number.isFinite(item.telegraphMs)) {
        out.telegraphMs = Math.round(clamp(item.telegraphMs, B.rubberStampTelegraphMs.min, B.rubberStampTelegraphMs.max));
      }
      if (item.phaseOffsetMs !== undefined && Number.isFinite(item.phaseOffsetMs)) {
        out.phaseOffsetMs = Math.round(clamp(item.phaseOffsetMs, B.phaseOffsetMs.min, B.phaseOffsetMs.max));
      }
      if (typeof item.label === 'string') {
        const lbl = item.label.trim().slice(0, 16);
        if (lbl) out.label = lbl;
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'soulTube': {
      const out: Extract<CustomItem, { kind: 'soulTube' }> = { id, kind: 'soulTube', x };
      if (item.rejectOffsetX !== undefined && Number.isFinite(item.rejectOffsetX)) {
        out.rejectOffsetX = Math.round(clamp(item.rejectOffsetX, B.soulTubeRejectOffset.minX, B.soulTubeRejectOffset.maxX));
      }
      if (item.rejectOffsetY !== undefined && Number.isFinite(item.rejectOffsetY)) {
        out.rejectOffsetY = Math.round(clamp(item.rejectOffsetY, B.soulTubeRejectOffset.minY, B.soulTubeRejectOffset.maxY));
      }
      if (item.expressOffsetX !== undefined && Number.isFinite(item.expressOffsetX)) {
        out.expressOffsetX = Math.round(clamp(item.expressOffsetX, B.soulTubeExpressOffset.minX, B.soulTubeExpressOffset.maxX));
      }
      if (item.expressOffsetY !== undefined && Number.isFinite(item.expressOffsetY)) {
        out.expressOffsetY = Math.round(clamp(item.expressOffsetY, B.soulTubeExpressOffset.minY, B.soulTubeExpressOffset.maxY));
      }
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'hallMonitor': {
      const out: Extract<CustomItem, { kind: 'hallMonitor' }> = { id, kind: 'hallMonitor', x };
      if (item.patrolHalfWidth !== undefined && Number.isFinite(item.patrolHalfWidth)) {
        out.patrolHalfWidth = Math.round(clamp(item.patrolHalfWidth, B.patrolHalfWidth.min, B.patrolHalfWidth.max));
      }
      if (item.yOffset !== undefined && Number.isFinite(item.yOffset)) {
        out.yOffset = Math.round(clamp(item.yOffset, B.hallMonitorYOffset.min, B.hallMonitorYOffset.max));
      }
      if (item.speed !== undefined && Number.isFinite(item.speed)) {
        out.speed = Number(clamp(item.speed, B.hallMonitorSpeed.min, B.hallMonitorSpeed.max).toFixed(2));
      }
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      const lure = sanitizeLureText(item.lureText);
      if (lure) out.lureText = lure;
      return out;
    }
    case 'prop': {
      const propKind: CustomPropKind = isValidPropKind(item.propKind) ? item.propKind : 'cairn';
      const out: Extract<CustomItem, { kind: 'prop' }> = { id, kind: 'prop', x, propKind };
      if (item.tone !== undefined && Number.isFinite(item.tone)) out.tone = Math.round(clamp(item.tone, 0, 0xffffff));
      if (item.color !== undefined && Number.isFinite(item.color)) out.color = Math.round(clamp(item.color, 0, 0xffffff));
      if (item.facing === 1 || item.facing === -1) out.facing = item.facing;
      if (item.beanie !== undefined) out.beanie = Boolean(item.beanie);
      if (item.gag !== undefined) out.gag = item.gag;
      return out;
    }
    case 'checkpoint': {
      const out: Extract<CustomItem, { kind: 'checkpoint' }> = { id, kind: 'checkpoint', x };
      if (typeof item.label === 'string') {
        const lbl = item.label.trim().slice(0, 28);
        if (lbl) out.label = lbl;
      }
      return out;
    }
    case 'triggerPad': {
      const out: Extract<CustomItem, { kind: 'triggerPad' }> = { id, kind: 'triggerPad', x };
      if (item.width !== undefined && Number.isFinite(item.width)) {
        out.width = Math.round(clamp(item.width, B.triggerPadWidth.min, B.triggerPadWidth.max));
      }
      if (typeof item.targetId === 'string' && item.targetId.trim()) {
        out.targetId = item.targetId.trim().slice(0, 64);
      }
      return out;
    }
  }
}

/** Validate a CustomLevelDoc and return actionable errors and warnings (never mutates `doc`). */
export function validateCustomLevel(doc: CustomLevelDoc): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!doc.name || !doc.name.trim()) {
    issues.push({ severity: 'error', message: 'Mountain name is required.' });
  } else if (doc.name.trim().length > CUSTOM_LIMITS.maxNameLength) {
    issues.push({
      severity: 'warning',
      message: `Mountain name exceeds ${CUSTOM_LIMITS.maxNameLength} characters and will be truncated.`,
    });
  }

  if (doc.author && doc.author.trim().length > CUSTOM_LIMITS.maxAuthorLength) {
    issues.push({
      severity: 'warning',
      message: `Author name exceeds ${CUSTOM_LIMITS.maxAuthorLength} characters and will be truncated.`,
    });
  }

  if (!Number.isFinite(doc.summitX)) {
    issues.push({ severity: 'error', message: 'Summit distance must be a valid number.' });
  } else if (doc.summitX < CUSTOM_LIMITS.minLength) {
    issues.push({
      severity: 'error',
      message: `Course is too short (${Math.round(doc.summitX)} px; minimum is ${CUSTOM_LIMITS.minLength} px).`,
      x: doc.summitX,
    });
  } else if (doc.summitX > CUSTOM_LIMITS.maxLength) {
    issues.push({
      severity: 'error',
      message: `Course is too long (${Math.round(doc.summitX)} px; maximum is ${CUSTOM_LIMITS.maxLength} px).`,
      x: doc.summitX,
    });
  }

  if (doc.surface.length < CUSTOM_LIMITS.minNodes) {
    issues.push({
      severity: 'error',
      message: `Terrain needs at least ${CUSTOM_LIMITS.minNodes} nodes (currently ${doc.surface.length}).`,
    });
  } else if (doc.surface.length > CUSTOM_LIMITS.maxNodes) {
    issues.push({
      severity: 'error',
      message: `Terrain has too many nodes (${doc.surface.length}; maximum is ${CUSTOM_LIMITS.maxNodes}).`,
    });
  }

  const finiteSurface: Pt[] = [];
  for (const pt of doc.surface) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      issues.push({ severity: 'error', message: 'Terrain contains a node with invalid coordinates.' });
    } else {
      finiteSurface.push(pt);
    }
  }

  const sortedSurface = [...finiteSurface].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sortedSurface.length - 1; i++) {
    const a = sortedSurface[i];
    const b = sortedSurface[i + 1];
    const dx = b.x - a.x;
    if (dx < 1) continue;
    const slope = Math.abs((b.y - a.y) / dx);
    if (slope > 1.35) {
      issues.push({
        severity: 'warning',
        message: 'Very steep terrain slope — Gary may need a gust, platform, or mushroom to climb here.',
        x: Math.round((a.x + b.x) / 2),
      });
    }
  }

  if (doc.items.length > CUSTOM_LIMITS.maxItems) {
    issues.push({
      severity: 'error',
      message: `Too many placed items (${doc.items.length}; maximum is ${CUSTOM_LIMITS.maxItems}).`,
    });
  }

  const seenIds = new Set<string>();
  const itemsById = new Map<string, CustomItem>();
  for (const item of doc.items) itemsById.set(item.id, item);

  const cutouts: { item: CutoutItem; x1: number; x2: number }[] = [];

  for (const item of doc.items) {
    if (seenIds.has(item.id)) {
      issues.push({ severity: 'warning', message: `Duplicate item id "${item.id}".`, itemId: item.id, x: item.x });
    }
    seenIds.add(item.id);

    if (!Number.isFinite(item.x)) {
      issues.push({ severity: 'error', message: `Item "${item.kind}" has an invalid x coordinate.`, itemId: item.id });
      continue;
    }

    if (item.x < 0 || item.x > doc.summitX) {
      issues.push({
        severity: 'error',
        message: `Item "${item.kind}" is placed outside the course [0, ${Math.round(doc.summitX)}].`,
        itemId: item.id,
        x: item.x,
      });
    }

    const span = itemSpan(item);
    const isHazard = !NON_HAZARD_KINDS.has(item.kind);
    if (isHazard) {
      if (span.x1 < CUSTOM_LIMITS.minClearanceFromStart) {
        issues.push({
          severity: 'error',
          message: `Hazard "${item.kind}" is too close to Base Camp (keep clear of x < ${CUSTOM_LIMITS.minClearanceFromStart}).`,
          itemId: item.id,
          x: item.x,
        });
      }
      if (span.x2 > doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit) {
        issues.push({
          severity: 'error',
          message: `Hazard "${item.kind}" is too close to the summit (keep clear of final ${CUSTOM_LIMITS.minClearanceFromSummit} px).`,
          itemId: item.id,
          x: item.x,
        });
      }
    }

    if (isCutout(item)) {
      if (!Number.isFinite(item.width) || item.width < 80) {
        issues.push({ severity: 'error', message: `"${item.kind}" width must be at least 80 px.`, itemId: item.id, x: item.x });
      }
      if (!Number.isFinite(item.depth) || item.depth < 50) {
        issues.push({ severity: 'error', message: `"${item.kind}" depth must be at least 50 px.`, itemId: item.id, x: item.x });
      }
      cutouts.push({ item, x1: span.x1, x2: span.x2 });
    } else if (
      item.kind === 'platform' ||
      item.kind === 'crumbleBridge' ||
      item.kind === 'iceZone' ||
      item.kind === 'windZone' ||
      item.kind === 'powderZone' ||
      item.kind === 'screeZone' ||
      item.kind === 'cornice'
    ) {
      if (!Number.isFinite(item.width) || item.width <= 0) {
        issues.push({ severity: 'error', message: `"${item.kind}" must have positive width.`, itemId: item.id, x: item.x });
      }
    } else if (item.kind === 'movingPlatform') {
      if (!Number.isFinite(item.width) || item.width < 40) {
        issues.push({ severity: 'error', message: 'Moving platform width must be at least 40 px.', itemId: item.id, x: item.x });
      }
    } else if (item.kind === 'rotatingSlab') {
      if (!Number.isFinite(item.length) || item.length < 80) {
        issues.push({ severity: 'error', message: 'Rotating slab length must be at least 80 px.', itemId: item.id, x: item.x });
      }
    } else if (item.kind === 'blowhole' && item.height !== undefined && item.height < CUSTOM_ITEM_BOUNDS.blowholeHeight.min) {
      issues.push({
        severity: 'warning',
        message: `Blowhole height will be clamped up to ${CUSTOM_ITEM_BOUNDS.blowholeHeight.min} px.`,
        itemId: item.id,
        x: item.x,
      });
    } else if ((item.kind === 'boulderZone' || item.kind === 'snowballZone') && item.spawnOffsetX !== undefined) {
      const sx = item.x + item.spawnOffsetX;
      if (sx < 0 || sx > doc.summitX + 120) {
        issues.push({
          severity: 'warning',
          message: `"${item.kind}" spawn point (${Math.round(sx)} px) sits outside the course.`,
          itemId: item.id,
          x: sx,
        });
      }
    } else if (item.kind === 'lavaVent') {
      const tx = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
      if (tx < 0 || tx > doc.summitX) {
        issues.push({
          severity: 'warning',
          message: `Lava vent aim point (${Math.round(tx)} px) sits outside the course.`,
          itemId: item.id,
          x: tx,
        });
      }
    } else if (item.kind === 'triggerPad' && item.targetId) {
      const target = itemsById.get(item.targetId);
      if (!target) {
        issues.push({
          severity: 'warning',
          message: `Trigger pad target "${item.targetId}" does not exist.`,
          itemId: item.id,
          x: item.x,
        });
      } else if (!TRIGGERABLE_ITEM_KINDS.has(target.kind)) {
        issues.push({
          severity: 'warning',
          message: `Trigger pad target "${target.kind}" is not triggerable.`,
          itemId: item.id,
          x: item.x,
        });
      }
    } else if (item.kind === 'sign' && !item.text.trim()) {
      issues.push({ severity: 'warning', message: 'Trail sign has empty text.', itemId: item.id, x: item.x });
    } else if (item.kind === 'split' && !item.label.trim()) {
      issues.push({ severity: 'warning', message: 'Sprint split gate has an empty label.', itemId: item.id, x: item.x });
    }
  }

  cutouts.sort((a, b) => a.x1 - b.x1);
  for (let i = 1; i < cutouts.length; i++) {
    const prev = cutouts[i - 1];
    const curr = cutouts[i];
    if (curr.x1 < prev.x2 + 40) {
      issues.push({
        severity: 'error',
        message: `Cutout "${curr.item.kind}" overlaps or crowds "${prev.item.kind}" (leave at least 40 px of bank between pits).`,
        itemId: curr.item.id,
        x: curr.item.x,
      });
    }
  }

  for (const item of doc.items) {
    if (!GROUND_ANCHORED_KINDS.has(item.kind)) continue;
    for (const cut of cutouts) {
      if (item.x > cut.x1 - 12 && item.x < cut.x2 + 12) {
        issues.push({
          severity: 'warning',
          message: `"${item.kind}" is placed inside a "${cut.item.kind}" pit.`,
          itemId: item.id,
          x: item.x,
        });
        break;
      }
    }
  }

  return issues;
}

interface ResolvedCutout {
  item: CutoutItem;
  x1: number;
  x2: number;
  leftBankY: number;
  rightBankY: number;
  surfaceY: number;
  bottomY: number;
}

/**
 * Carve pond/chasm/lavaPit/quicksand basins into an uncarved base surface polyline while preserving
 * strictly non-decreasing x coordinates, clean rims/banks, and safe runoff buffers.
 */
function buildCarvedSurface(
  baseNodes: readonly Pt[],
  cutouts: readonly ResolvedCutout[],
  startGroundY: number,
  summitX: number,
  summitGroundY: number,
): Pt[] {
  const leftX = -LEFT_RUNOFF_PX;
  const flatRightX = summitX + RIGHT_FLAT_RUNOFF_PX;
  const rightX = summitX + RIGHT_TOTAL_RUNOFF_PX;
  const rightEndY = summitGroundY + 60;

  const uncarved: Pt[] = [
    { x: leftX, y: startGroundY },
    { x: 0, y: startGroundY },
  ];
  for (const pt of baseNodes) {
    if (pt.x > 2 && pt.x < summitX - 2) {
      uncarved.push({ x: pt.x, y: pt.y });
    }
  }
  uncarved.push(
    { x: summitX, y: summitGroundY },
    { x: flatRightX, y: summitGroundY },
    { x: rightX, y: rightEndY },
  );

  const carved: Pt[] = [];
  let cutIdx = 0;

  const pushPt = (p: Pt) => {
    const prev = carved[carved.length - 1];
    if (prev) {
      if (p.x < prev.x) return;
      if (prev.x === p.x && prev.y === p.y) return;
    }
    carved.push(p);
  };

  const emitCutout = (cut: ResolvedCutout) => {
    const w = cut.x2 - cut.x1;
    if (cut.item.kind === 'chasm') {
      pushPt({ x: cut.x1, y: cut.leftBankY });
      pushPt({ x: cut.x1, y: cut.bottomY });
      pushPt({ x: cut.x2, y: cut.bottomY });
      pushPt({ x: cut.x2, y: cut.rightBankY });
    } else {
      const bankInset = Math.min(36, Math.max(12, Math.round(w * 0.14)));
      const floorX1 = Math.min(cut.x1 + bankInset, Math.floor((cut.x1 + cut.x2) / 2) - 4);
      const floorX2 = Math.max(cut.x2 - bankInset, Math.ceil((cut.x1 + cut.x2) / 2) + 4);
      pushPt({ x: cut.x1, y: cut.leftBankY });
      pushPt({ x: floorX1, y: cut.bottomY });
      pushPt({ x: floorX2, y: cut.bottomY });
      pushPt({ x: cut.x2, y: cut.rightBankY });
    }
  };

  for (const pt of uncarved) {
    while (cutIdx < cutouts.length && cutouts[cutIdx].x2 <= pt.x) {
      emitCutout(cutouts[cutIdx]);
      cutIdx++;
    }
    if (cutIdx < cutouts.length && pt.x >= cutouts[cutIdx].x1 - 1 && pt.x <= cutouts[cutIdx].x2 + 1) {
      continue;
    }
    pushPt(pt);
  }
  while (cutIdx < cutouts.length) {
    emitCutout(cutouts[cutIdx]);
    cutIdx++;
  }

  const first = carved[0];
  const last = carved[carved.length - 1];
  return [
    { x: first.x, y: first.y - WALL_HEIGHT_PX },
    ...carved,
    { x: last.x, y: last.y - WALL_HEIGHT_PX },
  ];
}

function summarizeHazardChips(items: readonly CustomItem[]): readonly string[] {
  const labels: Record<CustomItemKind, string | null> = {
    pond: 'Pond',
    chasm: 'Chasm',
    lavaPit: 'Lava',
    quicksand: 'Quicksand',
    bear: 'Bear',
    goat: 'Goat',
    beehive: 'Bees',
    chomper: 'Chomper',
    boulderZone: 'Boulders',
    snowballZone: 'Snowballs',
    fallingTree: 'Trees',
    geyser: 'Geysers',
    blowhole: 'Blowholes',
    lavaVent: 'Lava Bombs',
    crumbleBridge: 'Bridges',
    platform: null,
    movingPlatform: null,
    rotatingSlab: 'Slabs',
    updraft: 'Updrafts',
    mushroom: 'Mushrooms',
    storm: 'Storm',
    iceZone: 'Ice',
    powderZone: 'Powder',
    screeZone: 'Scree',
    windZone: 'Crosswind',
    dustDevil: 'Dust Devils',
    sunPendulum: 'Pendulums',
    solarPrism: 'Prisms',
    avalanche: 'Avalanche',
    cornice: 'Cornices',
    snowballPatch: 'Snowballs',
    starlightDome: 'Zero-G',
    sunFlare: 'Sun Flares',
    rubberStamp: 'Stamps',
    soulTube: 'Soul-Tubes',
    hallMonitor: 'Monitors',
    prop: null,
    checkpoint: null,
    triggerPad: null,
    sign: null,
    split: null,
  };
  const chips: string[] = [];
  for (const item of items) {
    const label = labels[item.kind];
    if (label && !chips.includes(label)) {
      chips.push(label);
      if (chips.length >= 4) break;
    }
  }
  if (chips.length === 0) return ['Open Trail', 'Custom'];
  if (chips.length === 1) chips.push('Custom');
  return chips;
}

function computeSprintTargets(
  doc: CustomLevelDoc,
  splits: readonly SprintSplitDef[],
): SprintTargets {
  const seed = doc.seed ?? stableSeed(`${doc.id}:${doc.name}:${doc.summitX}`);
  let deitySeconds: number;
  let goldSeconds: number;
  let silverSeconds: number;
  let bronzeSeconds: number;

  if (doc.clearTimeMs !== undefined && doc.clearTimeMs > 0) {
    const clearSec = Math.max(5, doc.clearTimeMs / 1000);
    deitySeconds = Math.max(4, Math.round(clearSec * 0.85));
    goldSeconds = Math.max(deitySeconds + 2, Math.round(clearSec));
    silverSeconds = Math.max(goldSeconds + 3, Math.round(clearSec * 1.25));
    bronzeSeconds = Math.max(silverSeconds + 4, Math.round(clearSec * 1.6));
  } else {
    const baseSec = doc.summitX / 110;
    deitySeconds = Math.max(8, Math.round(baseSec * 0.55));
    goldSeconds = Math.max(deitySeconds + 3, Math.round(baseSec * 0.72));
    silverSeconds = Math.max(goldSeconds + 4, Math.round(baseSec * 0.92));
    bronzeSeconds = Math.max(silverSeconds + 5, Math.round(baseSec * 1.2));
  }

  return splits.length > 0
    ? { seed, bronzeSeconds, silverSeconds, goldSeconds, deitySeconds, splits }
    : { seed, bronzeSeconds, silverSeconds, goldSeconds, deitySeconds };
}

/** Compile a CustomLevelDoc into a playable, deterministic LevelDef ready for Sim and WorldRenderer. */
export function compileCustomLevel(doc: CustomLevelDoc): LevelDef {
  const norm = normalizeCustomLevel(doc);
  const summitX = norm.summitX;

  const baseNodes: Pt[] =
    norm.surface.length >= 2
      ? norm.surface
      : [
          { x: 0, y: DEFAULT_BASE_Y },
          { x: summitX, y: DEFAULT_BASE_Y - 360 },
        ];

  const baseY = (x: number) => sampleSurfaceY(baseNodes, x);
  const startGroundY = Math.round(baseY(0));
  const summitGroundY = Math.round(baseY(summitX));

  const rawCutouts = norm.items
    .filter(isCutout)
    .map((item) => {
      const half = Math.round(item.width / 2);
      const x1 = Math.max(60, Math.round(item.x - half));
      const x2 = Math.min(summitX - 60, Math.round(item.x + half));
      return { item, x1, x2 };
    })
    .filter((c) => c.x2 - c.x1 >= 60)
    .sort((a, b) => a.x1 - b.x1);

  const resolvedCutouts: ResolvedCutout[] = [];
  let minAllowedX1 = 60;
  for (const raw of rawCutouts) {
    const x1 = Math.max(raw.x1, minAllowedX1);
    const x2 = raw.x2;
    if (x2 - x1 < 60) continue;
    const leftBankY = Math.round(baseY(x1));
    const rightBankY = Math.round(baseY(x2));
    const rimMaxY = Math.max(leftBankY, rightBankY);
    const depth = Math.max(60, Math.round(raw.item.depth));

    let surfaceY: number;
    let bottomY: number;
    if (raw.item.kind === 'chasm') {
      surfaceY = Math.round((leftBankY + rightBankY) / 2);
      bottomY = Math.round(rimMaxY + Math.max(120, depth));
    } else if (raw.item.kind === 'pond') {
      surfaceY = rimMaxY + 10;
      bottomY = surfaceY + depth;
    } else if (raw.item.kind === 'lavaPit') {
      surfaceY = rimMaxY + 18;
      bottomY = surfaceY + depth;
    } else {
      surfaceY = rimMaxY + 6;
      bottomY = surfaceY + depth;
    }

    resolvedCutouts.push({ item: raw.item, x1, x2, leftBankY, rightBankY, surfaceY, bottomY });
    minAllowedX1 = x2 + 24;
  }

  const surface = buildCarvedSurface(baseNodes, resolvedCutouts, startGroundY, summitX, summitGroundY);

  const ponds: PondDef[] = [];
  const chasms: ChasmDef[] = [];
  const lavaPits: LavaPitDef[] = [];
  const quicksands: QuicksandDef[] = [];

  for (const cut of resolvedCutouts) {
    const lure = cut.item.lureText;
    switch (cut.item.kind) {
      case 'pond':
        ponds.push({ x1: cut.x1, x2: cut.x2, surfaceY: cut.surfaceY, bottomY: cut.bottomY, ...(lure ? { lureText: lure } : {}) });
        break;
      case 'chasm':
        chasms.push({
          x1: cut.x1,
          x2: cut.x2,
          topY: cut.surfaceY,
          floorY: cut.bottomY,
          dropPanelWidth: 64,
          ...(lure ? { lureText: lure } : {}),
        });
        break;
      case 'lavaPit':
        lavaPits.push({ x1: cut.x1, x2: cut.x2, surfaceY: cut.surfaceY, bottomY: cut.bottomY, ...(lure ? { lureText: lure } : {}) });
        break;
      case 'quicksand':
        quicksands.push({ x1: cut.x1, x2: cut.x2, surfaceY: cut.surfaceY, bottomY: cut.bottomY, ...(lure ? { lureText: lure } : {}) });
        break;
    }
  }

  const bears: BearDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const chompers: ChomperDef[] = [];
  const fallingTrees: FallingTreeDef[] = [];
  const geysers: GeyserDef[] = [];
  const blowholes: BlowholeDef[] = [];
  const boulderZones: BoulderZoneDef[] = [];
  const snowballZones: SnowballZoneDef[] = [];
  const snowballPatches: SnowballPatchDef[] = [];
  const avalanches: AvalancheDef[] = [];
  const cornices: CorniceDef[] = [];
  const lavaVents: LavaVentDef[] = [];
  const crumbleBridges: CrumbleBridgeDef[] = [];
  const platforms: PlatformDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];
  const rotatingSlabs: RotatingSlabDef[] = [];
  const sunPendulums: SunPendulumDef[] = [];
  const solarPrisms: SolarPrismDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const mushrooms: MushroomDef[] = [];
  const dustDevils: DustDevilDef[] = [];
  const rubberStamps: RubberStampDef[] = [];
  const soulTubes: SoulTubeDef[] = [];
  const hallMonitors: HallMonitorDef[] = [];
  const starlightDomes: StarlightDomeDef[] = [];
  const sunFlares: SunFlareDef[] = [];
  const storms: StormDef[] = [];
  const iceZones: IceZoneDef[] = [];
  const powderZones: PowderZoneDef[] = [];
  const screeZones: ScreeZoneDef[] = [];
  const windZones: WindZoneDef[] = [];
  const props: SceneryPropDef[] = [];
  const marmots: MarmotCameoDef[] = [];
  const checkpoints: CustomCheckpointDef[] = [];
  const triggerPads: TriggerPadDef[] = [];
  const signs: TrailSignDef[] = [];
  const splits: SprintSplitDef[] = [];

  for (const item of norm.items) {
    switch (item.kind) {
      case 'pond':
      case 'chasm':
      case 'lavaPit':
      case 'quicksand':
        break;
      case 'bear': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault;
        const minX = Math.max(40, Math.round(item.x - hw));
        const maxX = Math.min(summitX - 40, Math.round(item.x + hw));
        const def: BearDef = {
          minX: Math.min(minX, maxX - 20),
          maxX: Math.max(maxX, minX + 20),
          y: Math.round(baseY(item.x) - 26),
        };
        if (item.facing !== undefined) def.facing = item.facing;
        if (item.lureText) def.lureText = item.lureText;
        bears.push(def);
        break;
      }
      case 'goat': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault;
        const def: GoatDef = {
          x: item.x,
          minX: Math.max(40, Math.round(item.x - hw)),
          maxX: Math.min(summitX - 40, Math.round(item.x + hw)),
          facing: item.facing ?? -1,
        };
        if (item.lureText) def.lureText = item.lureText;
        goats.push(def);
        break;
      }
      case 'beehive': {
        const def: BeehiveDef = { x: item.x };
        if (item.height !== undefined) def.height = item.height;
        if (item.lureText) def.lureText = item.lureText;
        beehives.push(def);
        break;
      }
      case 'chomper': {
        const def: ChomperDef = { x: item.x, facing: item.facing ?? -1 };
        if (item.lureText) def.lureText = item.lureText;
        chompers.push(def);
        break;
      }
      case 'fallingTree': {
        const def: FallingTreeDef = { x: item.x, leanDir: item.leanDir ?? 1 };
        if (item.height !== undefined) def.height = item.height;
        if (item.lureText) def.lureText = item.lureText;
        fallingTrees.push(def);
        break;
      }
      case 'geyser': {
        const def: GeyserDef = { id: item.id, x: item.x };
        if (item.gentle !== undefined) def.gentle = item.gentle;
        if (item.angleDeg !== undefined) def.angleDeg = item.angleDeg;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        geysers.push(def);
        break;
      }
      case 'blowhole': {
        const def: BlowholeDef = { id: item.id, x: item.x };
        if (item.height !== undefined) def.height = item.height;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        blowholes.push(def);
        break;
      }
      case 'boulderZone': {
        const triggerW = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default;
        const fromX = Math.max(40, Math.round(item.x - triggerW / 2));
        const toX = Math.min(summitX - 40, Math.round(item.x + triggerW / 2));
        const spawnOffsetX = item.spawnOffsetX ?? Math.round(triggerW / 2) + 80;
        const spawnX = Math.round(clamp(item.x + spawnOffsetX, 40, summitX + 120));
        const spawnY = Math.round(baseY(spawnX) + (item.spawnOffsetY ?? 0));
        const minGapMs = item.minGapMs ?? CUSTOM_ITEM_BOUNDS.boulderMinGapMs.default;
        const def: BoulderZoneDef = {
          fromX,
          toX: Math.max(fromX + 80, toX),
          spawn: { x: spawnX, y: spawnY },
          minGapMs,
          maxGapMs: Math.round(minGapMs * 1.35),
          maxSpawns: item.maxSpawns ?? CUSTOM_ITEM_BOUNDS.maxSpawns.default,
        };
        if (item.lureText) def.lureText = item.lureText;
        boulderZones.push(def);
        break;
      }
      case 'snowballZone': {
        const triggerW = item.triggerWidth ?? 380;
        const fromX = Math.max(40, Math.round(item.x - triggerW / 2));
        const toX = Math.min(summitX - 40, Math.round(item.x + triggerW / 2));
        const spawnOffsetX = item.spawnOffsetX ?? Math.round(triggerW / 2) + 80;
        const spawnX = Math.round(clamp(item.x + spawnOffsetX, 40, summitX + 120));
        const spawnY = Math.round(baseY(spawnX) + (item.spawnOffsetY ?? 0));
        const minGapMs = item.minGapMs ?? 3000;
        const def: SnowballZoneDef = {
          fromX,
          toX: Math.max(fromX + 80, toX),
          spawn: { x: spawnX, y: spawnY },
          minGapMs,
          maxGapMs: Math.round(minGapMs * 1.35),
          maxSpawns: item.maxSpawns ?? CUSTOM_ITEM_BOUNDS.maxSpawns.default,
        };
        if (item.lureText) def.lureText = item.lureText;
        snowballZones.push(def);
        break;
      }
      case 'lavaVent': {
        const triggerW = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.lavaVentTriggerWidth.default;
        const triggerCenter = item.x + (item.triggerOffsetX ?? Math.round(-80 - triggerW / 2));
        const fromX = Math.max(40, Math.round(triggerCenter - triggerW / 2));
        const toX = Math.min(summitX - 40, Math.round(triggerCenter + triggerW / 2));
        const def: LavaVentDef = {
          x: item.x,
          fromX: Math.min(fromX, Math.max(40, toX - 80)),
          toX: Math.max(fromX + 80, toX),
          targetOffsetX: item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default,
        };
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.maxSpawns !== undefined) def.maxSpawns = item.maxSpawns;
        if (item.lureText) def.lureText = item.lureText;
        lavaVents.push(def);
        break;
      }
      case 'crumbleBridge': {
        const half = Math.round(item.width / 2);
        const def: CrumbleBridgeDef = {
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          y: Math.round(baseY(item.x) + (item.yOffset ?? 0)),
        };
        if (item.style !== undefined) def.style = item.style;
        if (item.lureText) def.lureText = item.lureText;
        crumbleBridges.push(def);
        break;
      }
      case 'platform': {
        const half = Math.round(item.width / 2);
        const def: PlatformDef = {
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          y: Math.round(baseY(item.x) + item.yOffset),
          thickness: 18,
        };
        if (item.solid !== undefined) def.solid = item.solid;
        if (item.style !== undefined) def.style = item.style;
        platforms.push(def);
        break;
      }
      case 'movingPlatform': {
        const y1 = Math.round(baseY(item.x) + item.yOffset);
        const def: MovingPlatformDef = {
          id: item.id,
          x1: item.x,
          y1,
          x2: item.x + item.dx,
          y2: y1 + item.dy,
          width: item.width,
        };
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.trigger !== undefined) def.trigger = item.trigger;
        if (item.style !== undefined) def.style = item.style;
        movingPlatforms.push(def);
        break;
      }
      case 'rotatingSlab': {
        const def: RotatingSlabDef = {
          id: item.id,
          pivotX: item.x,
          pivotY: Math.round(baseY(item.x) + item.yOffset),
          length: item.length,
        };
        if (item.mode !== undefined) def.mode = item.mode;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.dir !== undefined) def.dir = item.dir;
        rotatingSlabs.push(def);
        break;
      }
      case 'updraft': {
        const def: UpdraftDef = { x: item.x };
        if (item.width !== undefined) def.width = item.width;
        if (item.height !== undefined) def.height = item.height;
        if (item.lift !== undefined) def.lift = item.lift;
        updrafts.push(def);
        break;
      }
      case 'mushroom': {
        const def: MushroomDef = { x: item.x };
        if (item.radius !== undefined) def.radius = item.radius;
        if (item.bounceVy !== undefined) def.bounceVy = item.bounceVy;
        mushrooms.push(def);
        break;
      }
      case 'storm': {
        const def: StormDef = { x: item.x };
        if (item.lureText) def.lureText = item.lureText;
        storms.push(def);
        break;
      }
      case 'iceZone': {
        const half = Math.round(item.width / 2);
        iceZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half) });
        break;
      }
      case 'powderZone': {
        const half = Math.round(item.width / 2);
        powderZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half) });
        break;
      }
      case 'screeZone': {
        const half = Math.round(item.width / 2);
        screeZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half) });
        break;
      }
      case 'windZone': {
        const half = Math.round(item.width / 2);
        windZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half), dir: item.dir ?? -1 });
        break;
      }
      case 'dustDevil': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault;
        const minX = Math.max(40, Math.round(item.x - hw));
        const maxX = Math.min(summitX - 40, Math.round(item.x + hw));
        const def: DustDevilDef = {
          minX: Math.min(minX, maxX),
          maxX: Math.max(maxX, minX),
          y: Math.round(baseY(item.x)),
        };
        if (item.speed !== undefined) def.speed = item.speed;
        if (item.radius !== undefined) def.radius = item.radius;
        if (item.lureText) def.lureText = item.lureText;
        dustDevils.push(def);
        break;
      }
      case 'sunPendulum': {
        const def: SunPendulumDef = {
          pivotX: item.x,
          pivotY: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.default)),
          armLength: item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default,
        };
        if (item.bobRadius !== undefined) def.bobRadius = item.bobRadius;
        if (item.maxAngle !== undefined) def.maxAngle = item.maxAngle;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        sunPendulums.push(def);
        break;
      }
      case 'solarPrism': {
        const def: SolarPrismDef = {
          x: item.x,
          y: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.solarPrismYOffset.default)),
          minAngle: item.minAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.minDefault,
          maxAngle: item.maxAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.maxDefault,
        };
        if (item.range !== undefined) def.range = item.range;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        solarPrisms.push(def);
        break;
      }
      case 'avalanche': {
        const triggerX = Math.round(clamp(item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default), 40, summitX - 60));
        const runoutX = Math.round(clamp(item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default), Math.max(triggerX + 120, item.x + 120), summitX - 40));
        const def: AvalancheDef = {
          ridgeX: item.x,
          triggerX,
          runoutX,
        };
        if (item.speed !== undefined) def.speed = item.speed;
        if (item.massCount !== undefined) def.massCount = item.massCount;
        if (item.lureText) def.lureText = item.lureText;
        avalanches.push(def);
        break;
      }
      case 'cornice': {
        const half = Math.round(item.width / 2);
        const def: CorniceDef = {
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          y: Math.round(baseY(item.x) + (item.yOffset ?? 0)),
        };
        if (item.anchorSide !== undefined) def.anchorSide = item.anchorSide;
        if (item.crackMs !== undefined) def.crackMs = item.crackMs;
        if (item.rebuildMs !== undefined) def.rebuildMs = item.rebuildMs;
        cornices.push(def);
        break;
      }
      case 'snowballPatch': {
        const def: SnowballPatchDef = {
          x: item.x,
          runoutX: Math.min(summitX - 40, Math.round(item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default))),
        };
        if (item.growthPerPx !== undefined) def.growthPerPx = item.growthPerPx;
        if (item.lureText) def.lureText = item.lureText;
        snowballPatches.push(def);
        break;
      }
      case 'starlightDome': {
        const def: StarlightDomeDef = {
          x: item.x,
          y: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default)),
        };
        if (item.radius !== undefined) def.radius = item.radius;
        if (item.gravityScale !== undefined) def.gravityScale = item.gravityScale;
        if (item.driftVx !== undefined) def.driftVx = item.driftVx;
        if (item.driftVy !== undefined) def.driftVy = item.driftVy;
        if (item.lureText) def.lureText = item.lureText;
        starlightDomes.push(def);
        break;
      }
      case 'sunFlare': {
        const def: SunFlareDef = {
          x: item.x,
          groundY: Math.round(baseY(item.x)),
        };
        if (item.height !== undefined) def.height = item.height;
        if (item.halfWidth !== undefined) def.halfWidth = item.halfWidth;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.telegraphMs !== undefined) def.telegraphMs = item.telegraphMs;
        if (item.activeMs !== undefined) def.activeMs = item.activeMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        sunFlares.push(def);
        break;
      }
      case 'rubberStamp': {
        const def: RubberStampDef = {
          x: item.x,
          groundY: Math.round(baseY(item.x)),
        };
        if (item.width !== undefined) def.width = item.width;
        if (item.hoverHeight !== undefined) def.hoverHeight = item.hoverHeight;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.telegraphMs !== undefined) def.telegraphMs = item.telegraphMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.label !== undefined) def.label = item.label;
        if (item.lureText) def.lureText = item.lureText;
        rubberStamps.push(def);
        break;
      }
      case 'soulTube': {
        const rx = Math.round(clamp(item.x + (item.rejectOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultX), 40, summitX - 40));
        const ex = Math.round(clamp(item.x + (item.expressOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultX), 40, summitX - 40));
        const ry = Math.round(baseY(item.x) + (item.rejectOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultY));
        const ey = Math.round(baseY(item.x) + (item.expressOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultY));
        const def: SoulTubeDef = {
          id: item.id,
          x: item.x,
          rejectExit: { x: rx, y: ry },
          expressExit: { x: ex, y: ey },
        };
        if (item.lureText) def.lureText = item.lureText;
        soulTubes.push(def);
        break;
      }
      case 'hallMonitor': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault;
        const minX = Math.max(40, Math.round(item.x - hw));
        const maxX = Math.min(summitX - 40, Math.round(item.x + hw));
        const def: HallMonitorDef = {
          minX: Math.min(minX, maxX - 20),
          maxX: Math.max(maxX, minX + 20),
          y: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.default)),
        };
        if (item.speed !== undefined) def.speed = item.speed;
        if (item.facing !== undefined) def.facing = item.facing;
        if (item.lureText) def.lureText = item.lureText;
        hallMonitors.push(def);
        break;
      }
      case 'prop': {
        if (item.propKind === 'marmot') {
          marmots.push({
            x: item.x,
            facing: item.facing ?? -1,
            ...(item.beanie !== undefined ? { beanie: item.beanie } : {}),
            ...(item.gag !== undefined ? { gag: item.gag } : {}),
          });
        } else if (item.propKind === 'picnic' || item.propKind === 'crate') {
          props.push({ kind: item.propKind, x: item.x });
        } else if (item.propKind === 'snappedTrunk' || item.propKind === 'cairn' || item.propKind === 'singedGear' || item.propKind === 'oldShrine') {
          props.push({ kind: item.propKind, x: item.x, ...(item.tone !== undefined ? { tone: item.tone } : {}) });
        } else if (item.propKind === 'slalomGate') {
          props.push({ kind: 'slalomGate', x: item.x, ...(item.color !== undefined ? { color: item.color } : {}) });
        } else {
          props.push({ kind: item.propKind, x: item.x });
        }
        break;
      }
      case 'checkpoint': {
        const def: CustomCheckpointDef = { x: item.x };
        if (item.label) def.label = item.label;
        checkpoints.push(def);
        break;
      }
      case 'triggerPad': {
        const def: TriggerPadDef = { id: item.id, x: item.x };
        if (item.width !== undefined) def.width = item.width;
        if (item.targetId) def.targetId = item.targetId;
        triggerPads.push(def);
        break;
      }
      case 'sign': {
        if (item.text.trim()) {
          const def: TrailSignDef = { x: item.x, text: item.text.trim() };
          if (item.subtitle?.trim()) def.subtitle = item.subtitle.trim();
          signs.push(def);
        }
        break;
      }
      case 'split': {
        splits.push({ x: item.x, label: item.label.trim() || 'Checkpoint' });
        break;
      }
    }
  }

  splits.sort((a, b) => a.x - b.x);
  checkpoints.sort((a, b) => a.x - b.x);
  const sprint = computeSprintTargets(norm, splits);

  const defaultAlpineX = Math.round(summitX * 0.35);
  const defaultRidgeX = Math.round(summitX * 0.7);
  const defaultBlend = Math.min(320, Math.max(120, Math.round(summitX * 0.06)));
  const biomes: BiomeRanges = norm.biomes
    ? {
        alpineX: norm.biomes.alpineX,
        ridgeX: norm.biomes.ridgeX,
        blend: norm.biomes.blend ?? defaultBlend,
      }
    : { alpineX: defaultAlpineX, ridgeX: defaultRidgeX, blend: defaultBlend };

  const hazardCount =
    ponds.length +
    chasms.length +
    lavaPits.length +
    quicksands.length +
    bears.length +
    goats.length +
    beehives.length +
    chompers.length +
    fallingTrees.length +
    geysers.length +
    blowholes.length +
    boulderZones.length +
    snowballZones.length +
    snowballPatches.length +
    avalanches.length +
    cornices.length +
    lavaVents.length +
    dustDevils.length +
    sunPendulums.length +
    solarPrisms.length +
    rubberStamps.length +
    soulTubes.length +
    hallMonitors.length +
    starlightDomes.length +
    sunFlares.length +
    storms.length;

  const baseCampSign: BaseCampSignDef = {
    title: norm.name.toUpperCase(),
    subtitle: norm.author ? `BY ${norm.author.toUpperCase()}` : 'CUSTOM COURSE',
  };

  const level: LevelDef = {
    id: norm.id,
    name: norm.name,
    subtitle: norm.author ? `Custom course by ${norm.author}` : 'Custom Heaven HR Field Architect course.',
    badge: 'Custom',
    visualTheme: norm.theme,
    baseCampSign,
    surface,
    start: { x: 0, y: startGroundY - GARY.radius - 4 },
    summitX,
    sun: { x: summitX + 160, y: summitGroundY - 220 },
    biomes,
    review: {
      speedSeconds: sprint.silverSeconds,
      miracleShrines: Math.min(4, Math.max(1, Math.floor(hazardCount / 3))),
      maxDeaths: 2,
    },
    ponds,
    bears,
    chasms,
    boulderZones,
    storms,
    defaultLoadout: normalizeLoadout(norm.loadout),
    sprint,
    caseFile: {
      code: 'CASE #900 · FIELD ARCHITECT',
      brief:
        norm.story?.brief ??
        (norm.author
          ? `Field-drafted assignment submitted by ${norm.author}. Keep Gary intact all the way to the custom summit.`
          : 'Field-drafted Heaven HR assignment. Keep Gary intact all the way to the custom summit.'),
      epilogue:
        norm.story?.epilogue ??
        'Custom mountain filed and stamped. Gary rated the amateur landscaping "very climbable."',
      garyQuote: norm.story?.garyQuote ?? 'ooh a homemade mountain!!',
      hazards: summarizeHazardChips(norm.items),
      loadLines: [
        'Unrolling custom blueprints…',
        'Carving artisanal hazards…',
        'Briefing Gary on the trail…',
      ],
    },
  };

  if (norm.look) level.themeOverrides = norm.look;
  if (norm.look?.music) level.musicTrack = norm.look.music;
  if (norm.midground) level.midground = norm.midground;
  if (norm.rules) level.rules = norm.rules;
  if (snowballZones.length > 0) level.snowballZones = snowballZones;
  if (snowballPatches.length > 0) level.snowballPatches = snowballPatches;
  if (avalanches.length > 0) level.avalanches = avalanches;
  if (cornices.length > 0) level.cornices = cornices;
  if (geysers.length > 0) level.geysers = geysers;
  if (chompers.length > 0) level.chompers = chompers;
  if (lavaPits.length > 0) level.lavaPits = lavaPits;
  if (blowholes.length > 0) level.blowholes = blowholes;
  if (lavaVents.length > 0) level.lavaVents = lavaVents;
  if (crumbleBridges.length > 0) level.crumbleBridges = crumbleBridges;
  if (platforms.length > 0) level.platforms = platforms;
  if (movingPlatforms.length > 0) level.movingPlatforms = movingPlatforms;
  if (rotatingSlabs.length > 0) level.rotatingSlabs = rotatingSlabs;
  if (sunPendulums.length > 0) level.sunPendulums = sunPendulums;
  if (solarPrisms.length > 0) level.solarPrisms = solarPrisms;
  if (updrafts.length > 0) level.updrafts = updrafts;
  if (mushrooms.length > 0) level.mushrooms = mushrooms;
  if (dustDevils.length > 0) level.dustDevils = dustDevils;
  if (rubberStamps.length > 0) level.rubberStamps = rubberStamps;
  if (soulTubes.length > 0) level.soulTubes = soulTubes;
  if (hallMonitors.length > 0) level.hallMonitors = hallMonitors;
  if (starlightDomes.length > 0) level.starlightDomes = starlightDomes;
  if (sunFlares.length > 0) level.sunFlares = sunFlares;
  if (quicksands.length > 0) level.quicksands = quicksands;
  if (fallingTrees.length > 0) level.fallingTrees = fallingTrees;
  if (goats.length > 0) level.goats = goats;
  if (beehives.length > 0) level.beehives = beehives;
  if (iceZones.length > 0) level.iceZones = iceZones;
  if (powderZones.length > 0) level.powderZones = powderZones;
  if (screeZones.length > 0) level.screeZones = screeZones;
  if (windZones.length > 0) level.windZones = windZones;
  if (props.length > 0) level.props = props;
  if (marmots.length > 0) level.marmots = marmots;
  if (checkpoints.length > 0) level.checkpoints = checkpoints;
  if (triggerPads.length > 0) level.triggerPads = triggerPads;
  if (signs.length > 0) level.signs = signs;

  return level;
}
