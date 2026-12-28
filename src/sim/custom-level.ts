// Pure-sim data model, validation, terrain authoring helpers, and terrain-carving compiler
// for the Heaven HR Field Architect (Level Creator).
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

export {
  CUSTOM_BACKDROPS, CUSTOM_CAMPS, CUSTOM_COLOR_KEYS, CUSTOM_FOLIAGE_STYLES, CUSTOM_MUSIC_TRACKS,
  CUSTOM_SKY_FX, CUSTOM_SUMMIT_CROWNS, CUSTOM_SUMMIT_SPECTACLES, CUSTOM_TERRAIN_STYLES,
  CUSTOM_THEMES, CUSTOM_WEATHERS, hexColorToInt, intToHexColor, normalizeHexColor,
  sanitizeCustomColors, CUSTOM_LEVEL_VERSION, CUSTOM_LEVEL_V2, CUSTOM_LIMITS, CUSTOM_PROP_KINDS,
  CUSTOM_ITEM_BOUNDS, CUSTOM_V2_ITEM_KINDS, TRIGGERABLE_ITEM_KINDS, hasV2Features,
  GROUND_Y_OFFSET_KINDS, GROUND_Y_OFFSET_KIND_SET, getTriggerPadTargets,
} from './custom-level/schema';
export type {
  CustomBackdropKind, CustomCampKind, CustomColorKey, CustomColorPalette, CustomFoliageStyle,
  CustomLookDef, CustomMusicTrack, CustomSkyFx, CustomSummitCrownKind, CustomSummitSpectacleKind,
  CustomTerrainStyle, CustomWeatherKind, LevelVisualTheme, CustomPropKind, CustomItemKind,
  CustomItem, CustomStoryDef, CustomRemixSource, CustomLevelDoc, ValidationIssue,
} from './custom-level/schema';
export {
  sampleSurfaceY, generateProceduralTerrain, applyTerrainStamp, createBlankCustomLevel, cloneCustomLevel,
} from './custom-level/terrain';
export type { TerrainStampKind } from './custom-level/terrain';
export { normalizeCustomLevel } from './custom-level/normalize';
export { validateCustomLevel } from './custom-level/validate';
export { compileCustomLevel } from './custom-level/compile';
