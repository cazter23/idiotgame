// Mountain definitions and registry. Each mountain is one continuous surface, walked left to right (uphill = smaller y).
import { MT_BLUNDER_LEVEL } from './levels/mt-blunder';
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

export interface StormDef {
  /** Where the storm cloud hangs (it's STORM.cloudHeight above the ground here). */
  x: number;
}

export interface IceZoneDef {
  x1: number;
  x2: number;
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
  | { kind: 'cairn'; x: number; tone?: number };

/** Optional distant midground landmarks tucked on the back ridge spur. */
export interface MidgroundDef {
  waterfallX?: number;
  towerX?: number;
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
  /** Desktop hint copy. Placeholders `{earth}`, `{boulder}`, `{earthMouse}`, `{boulderMouse}` expand from Settings. */
  desktop: string;
  /** Touch-device hint copy. */
  touch: string;
  /** Optional HUD power icon to spotlight while this memo is active. */
  highlight?: TutorialPower;
  /** When this step becomes eligible to show. */
  trigger: TutorialTrigger;
  /** Optional prerequisite step id that must be done (or bypassed once past minAfterX). */
  after?: string;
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
  storms: StormDef[];
  goats?: GoatDef[];
  beehives?: BeehiveDef[];
  iceZones?: IceZoneDef[];
  signs?: TrailSignDef[];
  props?: SceneryPropDef[];
  midground?: MidgroundDef;
  tutorialSteps?: TutorialStepDef[];
}

export const MOUNTAIN_POSTER_THEMES = ['sunny', 'storm'] as const;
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
  readonly build: () => LevelDef;
}

export const LEVELS: readonly LevelEntry[] = [TUTORIAL_LEVEL, MT_BLUNDER_LEVEL];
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
