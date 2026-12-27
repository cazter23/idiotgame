// Standalone pure-sim visual & audio customization contract for custom levels.
// Zero renderer imports, zero DOM, zero campaign-level logic.

export type LevelVisualTheme =
  | 'sunny'
  | 'autumn-storm'
  | 'glacier-aurora'
  | 'volcanic-jungle'
  | 'desert-mirage'
  | 'celestial';

export const CUSTOM_THEMES: readonly LevelVisualTheme[] = [
  'sunny',
  'autumn-storm',
  'glacier-aurora',
  'volcanic-jungle',
  'desert-mirage',
  'celestial',
];

// Existing enum indices MUST stay frozen at the front for KGA2_ backwards compatibility.
export const CUSTOM_WEATHERS = [
  'none',
  'petals',
  'autumn-leaves',
  'snow-motes',
  'embers',
  'sand-motes',
  // Non-campaign weather particles
  'rain',
  'fireflies',
  'confetti',
  'ash',
] as const;
export type CustomWeatherKind = (typeof CUSTOM_WEATHERS)[number];

export const CUSTOM_BACKDROPS = [
  'sunny',
  'autumn',
  'glacier',
  'volcanic',
  'desert',
  'celestial',
  // Non-campaign procedural skylines
  'minimal',
  'none',
  'city',
  'monoliths',
] as const;
export type CustomBackdropKind = (typeof CUSTOM_BACKDROPS)[number];

export const CUSTOM_CAMPS = [
  'meadow',
  'ranger',
  'lodge',
  'cabana',
  'oasis',
  'celestial',
  // Non-campaign minimal option (custom trailhead sign only)
  'none',
] as const;
export type CustomCampKind = (typeof CUSTOM_CAMPS)[number];

export const CUSTOM_SUMMIT_CROWNS = [
  'snowy',
  'volcanic',
  'desert',
  'celestial',
  // Non-campaign minimal option (clean flagpole only)
  'none',
] as const;
export type CustomSummitCrownKind = (typeof CUSTOM_SUMMIT_CROWNS)[number];

export const CUSTOM_SUMMIT_SPECTACLES = [
  'petals',
  'lightning',
  'aurora',
  'volcano',
  'solar',
] as const;
export type CustomSummitSpectacleKind = (typeof CUSTOM_SUMMIT_SPECTACLES)[number];

export const CUSTOM_TERRAIN_STYLES = [
  'auto',
  'alpine',
  'glacier',
  'volcanic',
  'desert',
  'celestial',
  // Brand-new non-campaign cliff/terrain materials
  'grid',
  'crystal',
  'brick',
  'paper',
  'striped',
] as const;
export type CustomTerrainStyle = (typeof CUSTOM_TERRAIN_STYLES)[number];

export const CUSTOM_SKY_FX = [
  'auto',
  'none',
  'aurora',
  'stars',
  'emberGlow',
  'stormFront',
  // Brand-new non-campaign sky / celestial effects
  'nebula',
  'eclipse',
  'bloodMoon',
] as const;
export type CustomSkyFx = (typeof CUSTOM_SKY_FX)[number];

export const CUSTOM_FOLIAGE_STYLES = [
  'auto',
  'none',
  'pine',
  'broadleaf',
  'birch',
  'palm',
  // Brand-new non-campaign foliage styles
  'crystal',
  'mushroom',
] as const;
export type CustomFoliageStyle = (typeof CUSTOM_FOLIAGE_STYLES)[number];

export const CUSTOM_MUSIC_TRACKS = [
  'climb',
  'blunder',
  'wipeout',
  'sizzle',
  'menu',
  'none',
  'mirage',
  'audacity',
] as const;
export type CustomMusicTrack = (typeof CUSTOM_MUSIC_TRACKS)[number];

export const CUSTOM_COLOR_KEYS = [
  'skyTop',
  'skyHorizon',
  'sun',
  'grass',
  'rock',
  'foliage',
] as const;
export type CustomColorKey = (typeof CUSTOM_COLOR_KEYS)[number];

/** 6-channel freeform hex palette; lighting, fog, biome shading, and skyline tint derive from these. */
export interface CustomColorPalette {
  skyTop?: string;
  skyHorizon?: string;
  sun?: string;
  grass?: string;
  rock?: string;
  foliage?: string;
}

/** Independent visual & audio customization overrides decoupled from campaign mountains. */
export interface CustomLookDef {
  sky?: LevelVisualTheme;
  /** Optional fixed sky/light progress in [0, 1] instead of tying time of day to Gary's climb x. */
  fixedTimeOfDay?: number;
  palette?: LevelVisualTheme;
  weather?: CustomWeatherKind;
  snowy?: boolean;
  backdrop?: CustomBackdropKind;
  waterfallKind?: 'water' | 'lava';
  camp?: CustomCampKind;
  summitCrown?: CustomSummitCrownKind;
  summitSpectacle?: CustomSummitSpectacleKind;
  /** Freeform 6-color palette overrides (#rrggbb). */
  colors?: CustomColorPalette;
  /** Cliff / terrain surface texture override (including non-campaign materials). */
  terrainStyle?: CustomTerrainStyle;
  /** Independent sky / celestial effect override. */
  skyFx?: CustomSkyFx;
  /** Atmospheric fog / haze multiplier in [0, 1.5] (1 = default, 0 = crystal clear). */
  fogDensity?: number;
  /** Ambient tree/foliage family override. */
  foliageStyle?: CustomFoliageStyle;
  /** Ambient scenery density multiplier in [0, 1.5] (0 = barren, 1 = standard, 1.5 = lush). */
  foliageDensity?: number;
  /** Explicit climb soundtrack override ('none' = ambient beds only). */
  music?: CustomMusicTrack;
}

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;

/** Normalize a CSS `#rrggbb` color string or return undefined if invalid. */
export function normalizeHexColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!HEX_RE.test(trimmed)) return undefined;
  return `#${(trimmed.startsWith('#') ? trimmed.slice(1) : trimmed).toLowerCase()}`;
}

/** Convert `#rrggbb` hex string to a 24-bit integer (0x000000..0xffffff). */
export function hexColorToInt(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  return parseInt(clean, 16) & 0xffffff;
}

/** Convert a 24-bit integer to `#rrggbb` lowercase hex string. */
export function intToHexColor(n: number): string {
  return `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Sanitize a CustomColorPalette, dropping invalid or empty channels. */
export function sanitizeCustomColors(raw: CustomColorPalette | undefined): CustomColorPalette | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: CustomColorPalette = {};
  for (const key of CUSTOM_COLOR_KEYS) {
    const clean = normalizeHexColor(raw[key]);
    if (clean) out[key] = clean;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
