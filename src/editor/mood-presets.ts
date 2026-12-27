// Standalone non-campaign Mood Presets and HSL-harmonized randomizer for Field Architect.

import {
  CUSTOM_BACKDROPS,
  CUSTOM_CAMPS,
  CUSTOM_FOLIAGE_STYLES,
  CUSTOM_MUSIC_TRACKS,
  CUSTOM_SKY_FX,
  CUSTOM_SUMMIT_CROWNS,
  CUSTOM_SUMMIT_SPECTACLES,
  CUSTOM_TERRAIN_STYLES,
  CUSTOM_WEATHERS,
  intToHexColor,
  type CustomLookDef,
  type LevelVisualTheme,
} from '../sim/custom-theme-contract';

export interface MoodPreset {
  readonly id: string;
  readonly label: string;
  readonly swatches: readonly [string, string, string];
  readonly baseTheme: LevelVisualTheme;
  readonly look: CustomLookDef;
}

export const MOOD_PRESETS: readonly MoodPreset[] = [
  {
    id: 'neon-grid',
    label: 'Neon Grid',
    swatches: ['#1a1040', '#ff4d94', '#22d3ee'],
    baseTheme: 'celestial',
    look: {
      colors: {
        skyTop: '#140c36',
        skyHorizon: '#b83280',
        sun: '#22d3ee',
        grass: '#2d1e5c',
        rock: '#181838',
        foliage: '#ff4d94',
      },
      terrainStyle: 'grid',
      backdrop: 'city',
      skyFx: 'aurora',
      weather: 'fireflies',
      fogDensity: 0.75,
      foliageStyle: 'crystal',
      foliageDensity: 0.7,
      camp: 'none',
      summitCrown: 'none',
      summitSpectacle: 'aurora',
      fixedTimeOfDay: 0.55,
      music: 'audacity',
    },
  },
  {
    id: 'rainy-noir',
    label: 'Rainy Noir',
    swatches: ['#1d2433', '#56647a', '#d64848'],
    baseTheme: 'autumn-storm',
    look: {
      colors: {
        skyTop: '#161b26',
        skyHorizon: '#4f5d75',
        sun: '#d64848',
        grass: '#3b4454',
        rock: '#252b38',
        foliage: '#2f3e46',
      },
      terrainStyle: 'brick',
      backdrop: 'city',
      skyFx: 'bloodMoon',
      weather: 'rain',
      fogDensity: 1.2,
      foliageStyle: 'birch',
      foliageDensity: 0.65,
      camp: 'none',
      summitCrown: 'none',
      summitSpectacle: 'lightning',
      fixedTimeOfDay: 0.72,
      music: 'blunder',
    },
  },
  {
    id: 'cosmic-monolith',
    label: 'Cosmic Monolith',
    swatches: ['#190e38', '#7c3aed', '#67e8f9'],
    baseTheme: 'celestial',
    look: {
      colors: {
        skyTop: '#0f0826',
        skyHorizon: '#5b21b6',
        sun: '#a5f3fc',
        grass: '#4c1d95',
        rock: '#2e1065',
        foliage: '#38bdf8',
      },
      terrainStyle: 'crystal',
      backdrop: 'monoliths',
      skyFx: 'nebula',
      weather: 'fireflies',
      fogDensity: 0.65,
      foliageStyle: 'crystal',
      foliageDensity: 0.85,
      camp: 'none',
      summitCrown: 'celestial',
      summitSpectacle: 'aurora',
      fixedTimeOfDay: 0.65,
      music: 'audacity',
    },
  },
  {
    id: 'toxic-bog',
    label: 'Toxic Bog',
    swatches: ['#2b3a24', '#84cc16', '#3f3b2c'],
    baseTheme: 'volcanic-jungle',
    look: {
      colors: {
        skyTop: '#24301f',
        skyHorizon: '#6b8040',
        sun: '#d9f99d',
        grass: '#4d6b2a',
        rock: '#3b3528',
        foliage: '#84cc16',
      },
      terrainStyle: 'alpine',
      backdrop: 'minimal',
      skyFx: 'stormFront',
      weather: 'fireflies',
      fogDensity: 1.35,
      foliageStyle: 'mushroom',
      foliageDensity: 1.15,
      camp: 'none',
      summitCrown: 'none',
      summitSpectacle: 'volcano',
      fixedTimeOfDay: 0.45,
      music: 'sizzle',
    },
  },
  {
    id: 'cotton-candy',
    label: 'Cotton Candy',
    swatches: ['#a78bfa', '#f9a8d4', '#fef08a'],
    baseTheme: 'sunny',
    look: {
      colors: {
        skyTop: '#8b7cf6',
        skyHorizon: '#fbcfe8',
        sun: '#fef08a',
        grass: '#f472b6',
        rock: '#c4b5fd',
        foliage: '#67e8f9',
      },
      terrainStyle: 'striped',
      backdrop: 'minimal',
      skyFx: 'none',
      weather: 'confetti',
      fogDensity: 0.55,
      foliageStyle: 'mushroom',
      foliageDensity: 0.9,
      camp: 'none',
      summitCrown: 'none',
      summitSpectacle: 'petals',
      fixedTimeOfDay: 0.35,
      music: 'climb',
    },
  },
  {
    id: 'ink-paper',
    label: 'Ink & Paper',
    swatches: ['#f5ebd6', '#d6c5a3', '#2e2a24'],
    baseTheme: 'sunny',
    look: {
      colors: {
        skyTop: '#e8dcc2',
        skyHorizon: '#faf4e6',
        sun: '#d97706',
        grass: '#d8ccb2',
        rock: '#78716c',
        foliage: '#44403c',
      },
      terrainStyle: 'paper',
      backdrop: 'minimal',
      skyFx: 'none',
      weather: 'none',
      fogDensity: 0.45,
      foliageStyle: 'pine',
      foliageDensity: 0.85,
      camp: 'none',
      summitCrown: 'none',
      summitSpectacle: 'petals',
      fixedTimeOfDay: 0.25,
      music: 'menu',
    },
  },
  {
    id: 'solar-eclipse',
    label: 'Solar Eclipse',
    swatches: ['#181024', '#c2410c', '#fbbf24'],
    baseTheme: 'volcanic-jungle',
    look: {
      colors: {
        skyTop: '#120b1c',
        skyHorizon: '#9a3412',
        sun: '#fbbf24',
        grass: '#451a1a',
        rock: '#1c1917',
        foliage: '#b45309',
      },
      terrainStyle: 'volcanic',
      backdrop: 'monoliths',
      skyFx: 'eclipse',
      weather: 'ash',
      fogDensity: 0.95,
      foliageStyle: 'none',
      foliageDensity: 0.35,
      camp: 'none',
      summitCrown: 'none',
      summitSpectacle: 'solar',
      fixedTimeOfDay: 0.8,
      music: 'mirage',
    },
  },
  {
    id: 'alpine-dawn',
    label: 'Alpine Dawn',
    swatches: ['#3b82f6', '#fde68a', '#34d399'],
    baseTheme: 'sunny',
    look: {
      colors: {
        skyTop: '#2b6cb0',
        skyHorizon: '#fed7aa',
        sun: '#fef08a',
        grass: '#48bb78',
        rock: '#718096',
        foliage: '#2f855a',
      },
      terrainStyle: 'alpine',
      backdrop: 'minimal',
      skyFx: 'none',
      weather: 'petals',
      fogDensity: 0.85,
      foliageStyle: 'pine',
      foliageDensity: 1.0,
      camp: 'meadow',
      summitCrown: 'snowy',
      summitSpectacle: 'petals',
      music: 'climb',
    },
  },
];

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 1) + 1) % 1;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const f = (t: number) => {
    const tt = ((t % 1) + 1) % 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const r = Math.round(f(hue + 1 / 3) * 255);
  const g = Math.round(f(hue) * 255);
  const b = Math.round(f(hue - 1 / 3) * 255);
  return intToHexColor((r << 16) | (g << 8) | b);
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Generate a cohesive, original non-campaign look using HSL color harmony. */
export function buildRandomHarmonizedLook(): CustomLookDef {
  const baseHue = Math.random();
  const darkMood = Math.random() < 0.45;
  const skyTop = hslToHex(baseHue, 0.45 + Math.random() * 0.35, darkMood ? 0.14 + Math.random() * 0.12 : 0.38 + Math.random() * 0.22);
  const skyHorizon = hslToHex(baseHue + 0.08 + Math.random() * 0.14, 0.5 + Math.random() * 0.35, darkMood ? 0.32 + Math.random() * 0.18 : 0.72 + Math.random() * 0.18);
  const sun = hslToHex(baseHue + 0.5, 0.75 + Math.random() * 0.2, 0.68 + Math.random() * 0.2);
  const grass = hslToHex(baseHue + 0.32 + Math.random() * 0.16, 0.35 + Math.random() * 0.35, darkMood ? 0.26 + Math.random() * 0.14 : 0.44 + Math.random() * 0.2);
  const rock = hslToHex(baseHue - 0.05, 0.14 + Math.random() * 0.22, darkMood ? 0.18 + Math.random() * 0.12 : 0.36 + Math.random() * 0.2);
  const foliage = hslToHex(baseHue + 0.25 + Math.random() * 0.25, 0.45 + Math.random() * 0.35, darkMood ? 0.36 + Math.random() * 0.2 : 0.38 + Math.random() * 0.22);

  const terrainChoices = CUSTOM_TERRAIN_STYLES.filter((s) => s !== 'auto');
  const skyFxChoices = CUSTOM_SKY_FX.filter((s) => s !== 'auto');
  const foliageChoices = CUSTOM_FOLIAGE_STYLES.filter((s) => s !== 'auto');

  return {
    colors: { skyTop, skyHorizon, sun, grass, rock, foliage },
    terrainStyle: pick(terrainChoices),
    backdrop: pick(CUSTOM_BACKDROPS),
    skyFx: pick(skyFxChoices),
    weather: pick(CUSTOM_WEATHERS),
    fogDensity: Number((0.4 + Math.random() * 0.9).toFixed(2)),
    foliageStyle: pick(foliageChoices),
    foliageDensity: Number((0.4 + Math.random() * 0.95).toFixed(2)),
    camp: Math.random() < 0.5 ? 'none' : pick(CUSTOM_CAMPS),
    summitCrown: Math.random() < 0.5 ? 'none' : pick(CUSTOM_SUMMIT_CROWNS),
    summitSpectacle: pick(CUSTOM_SUMMIT_SPECTACLES),
    music: pick(CUSTOM_MUSIC_TRACKS),
    ...(Math.random() < 0.65 ? { fixedTimeOfDay: Number((0.15 + Math.random() * 0.7).toFixed(2)) } : {}),
  };
}
