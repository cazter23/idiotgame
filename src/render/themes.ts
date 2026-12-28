/**
 * Clean facade over the theme presets and custom-theme resolver.
 * Preset data lives in theme-presets.ts (imported directly by custom-theme.ts)
 * so there is no themes <-> custom-theme runtime cycle.
 */
export {
  THEMES,
  getTheme,
  type AtmoStop,
  type BaseCampStyle,
  type CliffStyle,
  type ExclusiveBackdrop,
  type LandmarkStyle,
  type PanoramaStyle,
  type SummitCrownStyle,
  type SummitSpectacle,
  type TerrainPalettes,
  type ThemeProfile,
  type WildlifeKind,
} from './theme-presets';
export { resolveTheme } from './custom-theme';
