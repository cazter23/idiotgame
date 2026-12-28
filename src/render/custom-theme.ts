import * as THREE from 'three';
import {
  CUSTOM_COLOR_KEYS,
  hexColorToInt,
  type CustomBackdropKind,
  type CustomCampKind,
  type CustomColorPalette,
  type CustomFoliageStyle,
  type CustomLookDef,
  type CustomSkyFx,
  type CustomTerrainStyle,
  type CustomWeatherKind,
  type LevelVisualTheme,
} from '../sim/custom-theme-contract';
import type { BiomePalette } from './biomes';
import {
  THEMES,
  getTheme,
  type AtmoStop,
  type CliffStyle,
  type PanoramaStyle,
  type ThemeProfile,
} from './theme-presets';

let cachedAllProfiles: readonly ThemeProfile[] | null = null;
function allProfiles(): readonly ThemeProfile[] {
  if (!cachedAllProfiles) cachedAllProfiles = Object.values(THEMES);
  return cachedAllProfiles;
}

function findThemeByBackdrop(style: CustomBackdropKind): ThemeProfile | undefined {
  return allProfiles().find((p) => p.panorama.style === style);
}

function findThemeByCamp(style: CustomCampKind): ThemeProfile | undefined {
  return allProfiles().find((p) => p.baseCamp.style === style);
}

function findThemeByWeather(kind: CustomWeatherKind): ThemeProfile | undefined {
  return allProfiles().find((p) => p.ambient.particleKind === kind);
}

function findThemeByWaterfall(kind: 'water' | 'lava'): ThemeProfile | undefined {
  return allProfiles().find((p) => p.midground.waterfallKind === kind);
}

const zeroFlurry = () => 0;
const resolvedCache = new Map<string, ThemeProfile>();
const MAX_RESOLVED_CACHE = 96;

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

function shiftHex(hex: number, dh: number, ds: number, dl: number): number {
  _cA.setHex(hex).getHSL(_hsl);
  const h = (((_hsl.h + dh) % 1) + 1) % 1;
  const s = THREE.MathUtils.clamp(_hsl.s + ds, 0, 1);
  const l = THREE.MathUtils.clamp(_hsl.l + dl, 0.03, 0.97);
  return _cA.setHSL(h, s, l).getHex();
}

function mixHex(a: number, b: number, t: number): number {
  return _cA.setHex(a).lerp(_cB.setHex(b), t).getHex();
}

function makeBiomeTriplet(baseHex: number, alpineDl = -0.06, ridgeDl = 0.08, ridgeDs = -0.18): BiomePalette {
  return [
    baseHex,
    shiftHex(baseHex, -0.02, -0.06, alpineDl),
    shiftHex(baseHex, 0.01, ridgeDs, ridgeDl),
  ];
}

function synthesizeAtmoStops(baseStops: readonly AtmoStop[], colors: CustomColorPalette): readonly AtmoStop[] {
  const hasTop = colors.skyTop !== undefined;
  const hasHor = colors.skyHorizon !== undefined;
  const hasSun = colors.sun !== undefined;
  if (!hasTop && !hasHor && !hasSun) return baseStops;

  const baseTop = hasTop ? hexColorToInt(colors.skyTop!) : baseStops[0].skyTop;
  const baseHor = hasHor
    ? hexColorToInt(colors.skyHorizon!)
    : hasTop
      ? shiftHex(baseTop, 0.04, -0.05, 0.22)
      : baseStops[0].skyHorizon;
  const baseSun = hasSun ? hexColorToInt(colors.sun!) : baseStops[0].sunCore;

  const climbProgress = [0, 0.36, 0.72, 1] as const;
  return climbProgress.map((p, idx) => {
    const ref = baseStops[Math.min(idx, baseStops.length - 1)];
    // Gentle progression across the climb (slightly warmer/richer near summit) without betraying the chosen colors.
    const top = shiftHex(baseTop, p * 0.015, p * 0.04, -p * 0.05);
    const horizon = shiftHex(baseHor, -p * 0.015, p * 0.05, -p * 0.02);
    const mid = mixHex(top, horizon, 0.5);
    const fog = mixHex(horizon, mid, 0.22);
    const sunCore = shiftHex(baseSun, -p * 0.01, p * 0.04, p * 0.02);
    const sunGlow = mixHex(sunCore, horizon, 0.35);
    const hemiSky = mixHex(horizon, 0xffffff, 0.42);
    const hemiGround = shiftHex(top, 0, -0.15, -0.25);
    const light = mixHex(sunCore, 0xffffff, 0.45);
    const cloud = mixHex(horizon, 0xffffff, 0.58);
    const cloudGlow = mixHex(sunGlow, horizon, 0.45);
    return {
      ...ref,
      p,
      skyTop: top,
      skyMid: mid,
      skyHorizon: horizon,
      fog,
      hemiSky,
      hemiGround,
      light,
      cloud,
      cloudGlow,
      sunCore,
      sunGlow,
      danger: 0xff3b3b,
    };
  });
}

function serializeLookKey(baseId: LevelVisualTheme, o: CustomLookDef): string {
  const c = o.colors;
  const cKey = c ? CUSTOM_COLOR_KEYS.map((k) => c[k] ?? '').join(',') : '';
  return [
    baseId,
    o.sky ?? '',
    o.palette ?? '',
    o.weather ?? '',
    o.snowy === undefined ? '' : o.snowy ? '1' : '0',
    o.backdrop ?? '',
    o.waterfallKind ?? '',
    o.camp ?? '',
    o.summitCrown ?? '',
    o.summitSpectacle ?? '',
    o.terrainStyle ?? '',
    o.skyFx ?? '',
    o.fogDensity ?? '',
    o.foliageStyle ?? '',
    o.foliageDensity ?? '',
    cKey,
  ].join('|');
}

/**
 * Resolve a level's effective visual ThemeProfile by applying optional composable CustomLookDef overrides
 * (including freeform 6-color synthesis, non-campaign terrain materials, weather, sky FX, skylines, and foliage).
 * Campaign levels without overrides return THEMES[id] directly with zero allocations.
 */
export function resolveTheme(theme?: LevelVisualTheme, overrides?: CustomLookDef): ThemeProfile {
  const base = getTheme(theme);
  if (!overrides) return base;

  const hasAny =
    overrides.sky !== undefined ||
    overrides.palette !== undefined ||
    overrides.weather !== undefined ||
    overrides.snowy !== undefined ||
    overrides.backdrop !== undefined ||
    overrides.waterfallKind !== undefined ||
    overrides.camp !== undefined ||
    overrides.summitCrown !== undefined ||
    overrides.summitSpectacle !== undefined ||
    overrides.colors !== undefined ||
    (overrides.terrainStyle !== undefined && overrides.terrainStyle !== 'auto') ||
    (overrides.skyFx !== undefined && overrides.skyFx !== 'auto') ||
    overrides.fogDensity !== undefined ||
    (overrides.foliageStyle !== undefined && overrides.foliageStyle !== 'auto') ||
    overrides.foliageDensity !== undefined;

  if (!hasAny) return base;

  const key = serializeLookKey(base.id, overrides);
  const cached = resolvedCache.get(key);
  if (cached) return cached;

  const {
    sky,
    palette,
    weather,
    snowy,
    backdrop,
    waterfallKind,
    camp,
    summitCrown,
    summitSpectacle,
    colors,
    terrainStyle,
    skyFx,
    fogDensity,
    foliageStyle,
    foliageDensity,
  } = overrides;

  const skySrc = sky ? getTheme(sky) : base;
  const palSrc = palette ? getTheme(palette) : base;
  const isCustomBackdrop =
    backdrop === 'minimal' || backdrop === 'none' || backdrop === 'city' || backdrop === 'monoliths';
  const bdSrc = backdrop && !isCustomBackdrop ? (findThemeByBackdrop(backdrop) ?? base) : base;
  const campSrc = camp && camp !== 'none' ? (findThemeByCamp(camp) ?? base) : base;

  const nextWaterfallKind = waterfallKind ?? bdSrc.midground.waterfallKind;
  const nextWaterfallTint =
    waterfallKind !== undefined
      ? bdSrc.midground.waterfallKind === waterfallKind
        ? bdSrc.midground.waterfallTint
        : (findThemeByWaterfall(waterfallKind)?.midground.waterfallTint ?? bdSrc.midground.waterfallTint)
      : bdSrc.midground.waterfallTint;

  const isCustomWeather =
    weather === 'rain' || weather === 'fireflies' || weather === 'confetti' || weather === 'ash';
  const weatherSrc = weather && weather !== 'none' && !isCustomWeather ? (findThemeByWeather(weather) ?? null) : null;

  const flurryOpacity =
    weather === 'none' || isCustomWeather
      ? zeroFlurry
      : weatherSrc
        ? weatherSrc.panorama.flurryOpacity
        : base.panorama.flurryOpacity;

  const nextSnowEverywhere = snowy ?? base.snowEverywhere;
  const nextColdEverywhere = snowy ?? base.coldEverywhere;
  const nextRidgeSnow = snowy ?? base.ridgeSnow;

  // Synthesize atmosphere stops if custom sky/horizon/sun colors were provided.
  const atmosphereStops = colors ? synthesizeAtmoStops(skySrc.atmosphereStops, colors) : skySrc.atmosphereStops;

  // Synthesize terrain & meadow palettes if custom grass/rock colors or terrainStyle were provided.
  const effectiveCliffStyle: CliffStyle =
    terrainStyle && terrainStyle !== 'auto'
      ? (terrainStyle as CustomTerrainStyle as CliffStyle)
      : palSrc.terrain.cliffStyle;

  let terrain = { ...palSrc.terrain, cliffStyle: effectiveCliffStyle };
  let meadow = palSrc.meadow;
  let scenery = {
    ...palSrc.scenery,
    exclusiveBackdrop: isCustomBackdrop ? 'none' : bdSrc.scenery.exclusiveBackdrop,
    snowTipAlpine: snowy ?? palSrc.scenery.snowTipAlpine,
    snowCoveredProps: snowy ?? palSrc.scenery.snowCoveredProps,
  };
  let midground = {
    ...palSrc.midground,
    treeStyle: isCustomBackdrop ? 'none' : bdSrc.midground.treeStyle,
    landmarkStyle: isCustomBackdrop ? 'alpine' : bdSrc.midground.landmarkStyle,
    waterfallKind: nextWaterfallKind,
    waterfallTint: nextWaterfallTint,
    snowRoof: snowy ?? bdSrc.midground.snowRoof,
  };

  if (colors?.grass) {
    const g = hexColorToInt(colors.grass);
    const gAlt = shiftHex(g, 0.025, -0.05, 0.06);
    const trail = shiftHex(g, -0.04, -0.25, -0.12);
    const trailAlt = shiftHex(trail, 0.01, -0.05, 0.06);
    terrain = {
      ...terrain,
      grassA: makeBiomeTriplet(g, -0.05, 0.06, -0.15),
      grassB: makeBiomeTriplet(gAlt, -0.06, 0.05, -0.15),
      trailA: makeBiomeTriplet(trail, -0.04, 0.04, -0.1),
      trailB: makeBiomeTriplet(trailAlt, -0.04, 0.04, -0.1),
      trailVerge: makeBiomeTriplet(mixHex(g, trail, 0.5), -0.05, 0.05, -0.12),
      lip: makeBiomeTriplet(shiftHex(g, 0, -0.05, -0.08), -0.05, 0.06, -0.12),
    };
    meadow = {
      ...meadow,
      bladePalette: makeBiomeTriplet(shiftHex(g, 0.01, 0.06, 0.05), -0.05, 0.04, -0.12),
    };
    scenery = {
      ...scenery,
      mossColor: g,
      fgGrassColor: shiftHex(g, 0.01, 0.05, 0.06),
      meadowTuftColor: shiftHex(g, 0.02, 0.04, 0.08),
    };
  }

  if (colors?.rock) {
    const r = hexColorToInt(colors.rock);
    const rDeep = shiftHex(r, -0.015, 0.04, -0.16);
    const rLight = shiftHex(r, 0.01, -0.06, 0.12);
    terrain = {
      ...terrain,
      stone: makeBiomeTriplet(rLight, -0.05, 0.05, -0.08),
      rockTop: makeBiomeTriplet(r, -0.04, 0.04, -0.06),
      rockDeep: makeBiomeTriplet(rDeep, -0.03, 0.03, -0.05),
    };
    scenery = {
      ...scenery,
      meadowRockTone: rLight,
      alpineRockTone: r,
      fgMeadowPebbleColor: rLight,
      fgAlpinePebbleColor: r,
    };
    midground = {
      ...midground,
      nearTop: [rLight, r, shiftHex(r, 0.02, -0.04, 0.06)],
      nearLow: [rDeep, shiftHex(rDeep, -0.01, 0.02, -0.05), r],
      farTop: [shiftHex(rLight, 0, -0.1, 0.08), rLight, shiftHex(r, 0.01, -0.08, 0.1)],
      farLow: [r, rDeep, shiftHex(r, -0.01, -0.05, -0.06)],
      alpineCragColor: r,
      ridgeCragColor: rLight,
    };
  }

  if (colors?.foliage) {
    const f = hexColorToInt(colors.foliage);
    const fHi = shiftHex(f, 0.03, 0.06, 0.1);
    const fLo = shiftHex(f, -0.03, 0.04, -0.1);
    const fMid = shiftHex(f, 0.015, -0.04, 0.03);
    scenery = {
      ...scenery,
      broadleafPalette: [f, fHi, fLo, fMid],
      pinePalette: [fLo, f, fMid],
      alpinePinePalette: [shiftHex(fLo, -0.02, -0.08, -0.04), fLo, f],
      frostedPinePalette: [fHi, mixHex(f, 0xffffff, 0.35), f],
      birchPalette: [fHi, f],
      meadowBushOverride: [f, fHi, fLo],
      alpineBushColor: fMid,
      alpineTuftColors: [f, fHi],
      leafScatterColors: [f, fHi, fLo],
      fgFernColor: fMid,
      fgMeadowLeafColor: fHi,
      fgAlpineLeafColor: f,
    };
    midground = {
      ...midground,
      meadowPineColor: fLo,
      alpinePineColor: shiftHex(fLo, -0.02, -0.08, -0.06),
    };
  }

  // Ambient weather particles
  let ambient = base.ambient;
  if (weather === 'none') {
    ambient = { ...base.ambient, particleKind: 'none' };
  } else if (isCustomWeather) {
    const customColors: Record<
      'rain' | 'fireflies' | 'confetti' | 'ash',
      { m: number; a: number; r: number; wind: number }
    > = {
      rain: { m: 0xaad8ff, a: 0xc4e4ff, r: 0xdff2ff, wind: 0xc2e2ff },
      fireflies: { m: 0xd8ff6e, a: 0xffe970, r: 0x9cffd6, wind: 0xe6ffb0 },
      confetti: { m: 0xff6b9d, a: 0x5ce1e6, r: 0xffe066, wind: 0xffffff },
      ash: { m: 0x5c5860, a: 0x7d7882, r: 0xa39ea8, wind: 0x8a8490 },
    };
    const cc = customColors[weather];
    ambient = {
      ...base.ambient,
      particleKind: weather,
      windStreakTint: cc.wind,
      driftMeadowColor: cc.m,
      driftAlpineColor: cc.a,
      driftRidgeColor: cc.r,
    };
  } else if (weatherSrc) {
    ambient = {
      ...base.ambient,
      particleKind: weather!,
      windStreakTint: weatherSrc.ambient.windStreakTint,
      driftMeadowColor: weatherSrc.ambient.driftMeadowColor,
      driftAlpineColor: weatherSrc.ambient.driftAlpineColor,
      driftRidgeColor: weatherSrc.ambient.driftRidgeColor,
      foliageBurstColors: weatherSrc.ambient.foliageBurstColors,
    };
  }

  if (colors?.foliage) {
    const f = hexColorToInt(colors.foliage);
    ambient = {
      ...ambient,
      foliageBurstColors: [f, shiftHex(f, 0.03, 0.06, 0.1), shiftHex(f, -0.03, 0.04, -0.1), shiftHex(f, 0.02, -0.04, 0.04)],
    };
  }

  // Panorama style & tint
  const panoramaStyle: PanoramaStyle = backdrop ? backdrop : bdSrc.panorama.style;
  const panoramaTint = colors?.rock
    ? mixHex(hexColorToInt(colors.rock), colors.skyHorizon ? hexColorToInt(colors.skyHorizon) : 0xffffff, 0.28)
    : colors?.skyHorizon
      ? shiftHex(hexColorToInt(colors.skyHorizon), 0, 0.06, -0.22)
      : undefined;

  const resolvedSkyFx: CustomSkyFx = skyFx ?? 'auto';
  const resolvedFoliageStyle: CustomFoliageStyle = foliageStyle ?? 'auto';
  const resolvedFoliageDensity = foliageDensity ?? 1;
  const resolvedFogDensity = fogDensity ?? 1;

  const resolved: ThemeProfile = {
    ...base,
    snowEverywhere: nextSnowEverywhere,
    coldEverywhere: nextColdEverywhere,
    ridgeSnow: nextRidgeSnow,
    auroraSky: resolvedSkyFx === 'aurora' ? true : resolvedSkyFx === 'auto' ? skySrc.auroraSky : false,
    summitSpectacle: summitSpectacle ?? base.summitSpectacle,
    summitCrownStyle: summitCrown ?? base.summitCrownStyle,
    borderCairnTones: colors?.rock
      ? [hexColorToInt(colors.rock), shiftHex(hexColorToInt(colors.rock), 0, -0.08, 0.14)]
      : palSrc.borderCairnTones,
    baseCamp: {
      ...base.baseCamp,
      style: camp === 'none' ? 'none' : campSrc.baseCamp.style,
      glowColor: campSrc.baseCamp.glowColor,
      snowySign: snowy ?? campSrc.baseCamp.snowySign,
    },
    terrain,
    atmosphereStops,
    meadow,
    panorama: {
      style: panoramaStyle,
      flurryOpacity,
      starBoost:
        resolvedSkyFx === 'stars' || resolvedSkyFx === 'nebula'
          ? () => 0.85
          : resolvedSkyFx === 'none'
            ? zeroFlurry
            : skySrc.panorama.starBoost,
    },
    scenery,
    midground,
    ambient,
    skyFx: resolvedSkyFx,
    fogDensity: resolvedFogDensity,
    foliageStyle: resolvedFoliageStyle,
    foliageDensity: resolvedFoliageDensity,
    panoramaTint,
  };

  if (resolvedCache.size >= MAX_RESOLVED_CACHE) resolvedCache.clear();
  resolvedCache.set(key, resolved);
  return resolved;
}
