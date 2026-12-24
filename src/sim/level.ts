// Mountain definitions and registry. Each mountain is one continuous surface, walked left to right (uphill = smaller y).
import { MT_BLUNDER_LEVEL } from './levels/mt-blunder';
import { MT_SIZZLE_LEVEL } from './levels/mt-sizzle';
import { MT_WIPEOUT_LEVEL } from './levels/mt-wipeout';
import { TUTORIAL_LEVEL } from './levels/tutorial';
import type { PowerKind } from './powers';

export interface Pt {
  x: number;
  y: number;
}

export interface PondDef {
  x1: number;
  x2: number;
  surfaceY: number;
  bottomY: number;
}

export interface BearDef {
  minX: number;
  maxX: number;
  y: number;
}

export interface ChasmDef {
  x1: number;
  x2: number;
  topY: number;
  floorY: number;
}

export interface BoulderZoneDef {
  /** Gary inside [fromX, toX] triggers boulders. */
  fromX: number;
  toX: number;
  spawn: Pt;
  minGapMs: number;
  maxGapMs: number;
}

export interface SnowballZoneDef {
  /** Gary inside [fromX, toX] triggers Growing Snowballs. */
  fromX: number;
  toX: number;
  spawn: Pt;
  minGapMs: number;
  maxGapMs: number;
}

export interface GeyserDef {
  /** Horizontal world coordinate of the hot-spring vent. */
  x: number;
  /** Optional total cycle period in ms (defaults to GEYSER.periodMs). */
  periodMs?: number;
  /** Optional rumble telegraph duration in ms (defaults to GEYSER.telegraphMs). */
  telegraphMs?: number;
  /** Optional active eruption duration in ms (defaults to GEYSER.eruptMs). */
  eruptMs?: number;
  /** Deterministic phase offset in ms so adjacent geysers can stagger. */
  phaseOffsetMs?: number;
}

export interface ChomperDef {
  /** Horizontal world coordinate of the Chomper Plant. */
  x: number;
  /** Direction the snapping jaws face (-1 faces downhill toward Gary by default). */
  facing?: 1 | -1;
}

export interface LavaPitDef {
  x1: number;
  x2: number;
  surfaceY: number;
  bottomY: number;
}

export interface LavaVentDef {
  /** Horizontal world coordinate of the volcanic mortar vent. */
  x: number;
  /** Gary inside [fromX, toX] triggers lobbed Lava Bombs. */
  fromX: number;
  toX: number;
  /** Optional total cycle period in ms (defaults to LAVA.ventPeriodMs). */
  periodMs?: number;
  /** Optional dotted-arc telegraph duration in ms (defaults to LAVA.ventTelegraphMs). */
  telegraphMs?: number;
  /** Horizontal offset from vent x where the lobbed magma bomb aims (negative = downhill toward Gary). */
  targetOffsetX: number;
}

export interface CrumbleBridgeDef {
  x1: number;
  x2: number;
  y: number;
  /** Optional shake duration before collapse in ms (defaults to BRIDGE.collapseMs). */
  collapseMs?: number;
  /** Optional rebuild delay after collapse in ms (defaults to BRIDGE.rebuildMs). */
  rebuildMs?: number;
}

export interface StormDef {
  /** Where the storm cloud hangs (it's STORM.cloudHeight above the ground here). */
  x: number;
}

export interface IceZoneDef {
  x1: number;
  x2: number;
}

export interface WindZoneDef {
  x1: number;
  x2: number;
  /** Gust direction: -1 pushes downhill (headwind), 1 pushes uphill (tailwind). Defaults to -1. */
  dir?: -1 | 1;
}

export type LevelVisualTheme = 'sunny' | 'autumn-storm' | 'glacier-aurora' | 'volcanic-jungle';

export type GameMode = 'casual' | 'sprint';

/** A landmark gate used to record Sunset Sprint split times. */
export interface SprintSplitDef {
  readonly label: string;
  readonly x: number;
}

/** Fixed deterministic Sunset Sprint targets and canonical seed for one mountain. */
export interface SprintTargets {
  /** Fixed deterministic seed used for canonical Sunset Sprint runs on this mountain. */
  readonly seed: number;
  readonly bronzeSeconds: number;
  readonly silverSeconds: number;
  readonly goldSeconds: number;
  readonly deitySeconds: number;
  /** Optional Sprint split gates; falls back to the mountain's trail signs sorted by x. */
  readonly splits?: readonly SprintSplitDef[];
}

/** Clean title-case label derived from a trail sign when a mountain has no curated Sprint splits. */
function splitLabelFromSign(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/** Curated Sprint splits when defined, otherwise the mountain's trail signs sorted left to right. */
export function resolveSprintSplits(level: Pick<LevelDef, 'sprint' | 'signs'>): readonly SprintSplitDef[] {
  if (level.sprint?.splits) return level.sprint.splits;
  return [...(level.signs ?? [])]
    .sort((a, b) => a.x - b.x)
    .map((sign) => ({ label: splitLabelFromSign(sign.text), x: sign.x }));
}

export interface GoatDef {
  /** Where the mountain goat stands guard (y is sampled from terrain). */
  x: number;
  /** Optional left/right patrol bounds (defaults to x ± 45). */
  minX?: number;
  maxX?: number;
  /** Optional initial facing (-1 faces downhill toward Gary by default). */
  facing?: 1 | -1;
}

export interface BeehiveDef {
  /** Where the beehive hangs above the trail. */
  x: number;
  /** Optional height above ground in px (defaults to BEEHIVE.hangHeight). */
  height?: number;
}

/** Where each visual biome begins along the climb (sim x). */
export interface BiomeRanges {
  alpineX: number;
  ridgeX: number;
  /** Half-width (px) of the smooth blend across biome borders. Defaults to 240. */
  blend?: number;
}

/** Per-mountain HR performance review thresholds (overrides config.ts REVIEW defaults). */
export interface ReviewTargets {
  speedSeconds?: number;
  miracleShrines?: number;
  maxDeaths?: number;
}

/** Comic wooden trail signpost placed behind the path. */
export interface TrailSignDef {
  x: number;
  text: string;
  subtitle?: string;
  clawed?: boolean;
  snowy?: boolean;
  width?: number;
  rotZ?: number;
}

/** Handcrafted environmental storytelling props tucked behind the gameplay lane. */
export type SceneryPropDef =
  | { kind: 'picnic'; x: number; stumpX?: number }
  | { kind: 'crate'; x: number; stumpX?: number }
  | { kind: 'snappedTrunk'; x: number; tone?: number }
  | { kind: 'cairn'; x: number; tone?: number }
  | { kind: 'incidentBoard'; x: number }
  | { kind: 'clawedPost'; x: number }
  | { kind: 'singedGear'; x: number; tone?: number }
  | { kind: 'flattenedCamp'; x: number }
  | { kind: 'bentSign'; x: number }
  | { kind: 'oldShrine'; x: number; tone?: number }
  | { kind: 'closedBarrier'; x: number }
  | { kind: 'brokenSled'; x: number }
  | { kind: 'slalomGate'; x: number; color?: number }
  | { kind: 'hikerSnowman'; x: number }
  | { kind: 'tikiTotem'; x: number }
  | { kind: 'seismograph'; x: number }
  | { kind: 'obsidianSpire'; x: number };

/** Heaven HR filing note and travel-poster dispatch metadata for a mountain. */
export interface CaseFileDef {
  /** Short Heaven HR case code, e.g. 'CASE #001 · ORIENTATION'. */
  readonly code: string;
  /** 1–2 sentence pre-climb Heaven HR assignment note. */
  readonly brief: string;
  /** 1–2 sentence post-climb 'Case Closed' note shown at the summit. */
  readonly epilogue: string;
  /** Gary's earnest lowercase reaction quote (≤ 30 chars, matches dialogue rules). */
  readonly garyQuote: string;
  /** Short hazard forecast chips shown on the HR slip (2–5 concise labels). */
  readonly hazards: readonly string[];
  /** Level-specific loading status lines cycled across build stages. */
  readonly loadLines: readonly string[];
}

export const MARMOT_GAGS = [
  'sketch',
  'practiceHop',
  'miniShrine',
  'honeyHeist',
  'sled',
  'staticSummit',
  'snowboard',
  'marshmallow',
  'auroraCheer',
  'sunbathe',
  'lavaSmore',
  'palmFan',
] as const;

export type MarmotGag = (typeof MARMOT_GAGS)[number];

/** Background marmot spectator placed along the trail. */
export interface MarmotCameoDef {
  /** World x position (sim px) along the climb. */
  readonly x: number;
  /** Optional depth lane behind gameplay (Three.js z, defaults to -2.1). */
  readonly z?: number;
  /** Facing direction (1 = uphill toward sun, -1 = downhill toward Gary). */
  readonly facing?: 1 | -1;
  /** Tiny matching red beanie (used for the summit cameo and Mt. Blunder hijinks). */
  readonly beanie?: boolean;
  /** Scene-specific background gag / prop animation for this cameo. */
  readonly gag?: MarmotGag;
}

/** Optional distant midground landmarks tucked on the back ridge spur. */
export interface MidgroundDef {
  waterfallX?: number;
  towerX?: number;
  /** A distant silhouetted cable car line spanning between two valley ridges. */
  cableCar?: { x1: number; x2: number };
  /** A tiny distant valley cabin tucked on the near ridge spur with a rising smoke wisp. */
  cabinX?: number;
}

export type TutorialPower = PowerKind;

export type TutorialTrigger =
  | { kind: 'range'; minX: number; maxX: number }
  | { kind: 'shrine' };

export type TutorialComplete =
  | { kind: 'power'; power: TutorialPower }
  | { kind: 'pastX'; x: number }
  | { kind: 'timer'; ms: number };

/** Pure-data onboarding hint attached to a level (rendered by TutorialOverlay). */
export interface TutorialStepDef {
  id: string;
  /** Short Heaven HR memo heading. */
  title: string;
  /** Desktop hint copy. Placeholders `{earth}`, `{boulder}`, `{nimbus}`, `{tether}` and `*Mouse` variants expand from Settings & active loadout. */
  desktop: string;
  /** Touch-device hint copy. */
  touch: string;
  /** Optional HUD power icon to spotlight while this memo is active. */
  highlight?: TutorialPower;
  /** When this step becomes eligible to show. */
  trigger: TutorialTrigger;
  /** Optional prerequisite step id that must be done, unless Gary passes `bypassAfterX`. */
  after?: string;
  /** Optional x at which the `after` prerequisite is waived so a skipped lesson can't block this step. */
  bypassAfterX?: number;
  /** What marks this step done (flashes a brief checkmark before dismissing). */
  complete: TutorialComplete;
}

export interface LevelDef {
  /** Stable slug used for URLs (?level=...), saved records, and lookups. */
  id: string;
  /** Player-facing mountain name. */
  name: string;
  /** Short description shown on the mountain picker. */
  subtitle: string;
  /** Optional short tag (e.g. 'Tutorial'). */
  badge?: string;
  surface: Pt[];
  start: Pt;
  summitX: number;
  sun: Pt;
  biomes: BiomeRanges;
  review?: ReviewTargets;
  ponds: PondDef[];
  bears: BearDef[];
  chasms: ChasmDef[];
  boulderZones: BoulderZoneDef[];
  snowballZones?: SnowballZoneDef[];
  geysers?: GeyserDef[];
  chompers?: ChomperDef[];
  lavaPits?: LavaPitDef[];
  lavaVents?: LavaVentDef[];
  crumbleBridges?: CrumbleBridgeDef[];
  storms: StormDef[];
  goats?: GoatDef[];
  beehives?: BeehiveDef[];
  iceZones?: IceZoneDef[];
  windZones?: WindZoneDef[];
  visualTheme?: LevelVisualTheme;
  signs?: TrailSignDef[];
  props?: SceneryPropDef[];
  midground?: MidgroundDef;
  tutorialSteps?: TutorialStepDef[];
  caseFile?: CaseFileDef;
  marmots?: MarmotCameoDef[];
  /** Optional power loadout for this mountain (defaults to DEFAULT_LOADOUT). */
  defaultLoadout?: readonly PowerKind[];
  /** Sunset Sprint targets and canonical seed for this mountain. */
  sprint?: SprintTargets;
}

export const MOUNTAIN_POSTER_THEMES = ['sunny', 'storm', 'glacier', 'volcano'] as const;
export type MountainPosterTheme = (typeof MOUNTAIN_POSTER_THEMES)[number];

export interface LevelEntry {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly badge?: string;
  /** Poster illustration style shown on the mountain picker card. */
  readonly posterTheme: MountainPosterTheme;
  /** Approximate climb elevation in metres for the mountain picker card. */
  readonly altitudeM?: number;
  /** Short difficulty or scope label shown on the mountain picker card. */
  readonly meta?: string;
  /** Optional Heaven HR danger rating (1–3) shown as hazard pips on the picker card. */
  readonly danger?: 1 | 2 | 3;
  /** Optional Heaven HR case file briefing/epilogue for this mountain. */
  readonly caseFile?: CaseFileDef;
  /** Sunset Sprint targets and canonical seed for this mountain. */
  readonly sprint?: SprintTargets;
  /** Default 3-power kit for this mountain (falls back to DEFAULT_LOADOUT). */
  readonly defaultLoadout?: readonly PowerKind[];
  readonly build: () => LevelDef;
}

export const LEVELS: readonly LevelEntry[] = [TUTORIAL_LEVEL, MT_BLUNDER_LEVEL, MT_WIPEOUT_LEVEL, MT_SIZZLE_LEVEL];
export const DEFAULT_LEVEL_ID = TUTORIAL_LEVEL.id;

export function getLevel(id: string): LevelEntry | undefined {
  return LEVELS.find((l) => l.id === id);
}

/** Return `id` if it matches a registered level, otherwise the default level id. */
export function resolveLevelId(id: string | null | undefined): string {
  return id && getLevel(id) ? id : DEFAULT_LEVEL_ID;
}

/** The next registered level after `id`, or null when already on the last mountain. */
export function nextLevel(id: string): LevelEntry | null {
  const idx = LEVELS.findIndex((l) => l.id === id);
  return idx >= 0 && idx + 1 < LEVELS.length ? LEVELS[idx + 1] : null;
}

export function buildLevel(id: string = DEFAULT_LEVEL_ID): LevelDef {
  const entry = getLevel(id);
  if (!entry) throw new Error(`Unknown level: "${id}"`);
  return entry.build();
}
