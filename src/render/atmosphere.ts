import * as THREE from 'three';
import type { CustomLookDef, LevelVisualTheme } from '../sim/level';
import { resolveTheme, THEMES, type AtmoStop } from './themes';

// The climb is also a day: crisp morning at base camp, bright afternoon around the chasm, golden hour on the
// last boulder slope and a blazing sunset on the summit ridge. Everything here is keyed on the camera's sim x
// rather than Gary's height, because x only goes one way: falling into the chasm or tumbling down a slope as a
// ragdoll shouldn't flicker the sky back to morning.

const COLOR_KEYS = [
  'skyTop',
  'skyMid',
  'skyHorizon',
  'fog',
  'hemiSky',
  'hemiGround',
  'light',
  'cloud',
  'cloudGlow',
  'sunCore',
  'sunGlow',
  'danger',
] as const;
type ColorKey = (typeof COLOR_KEYS)[number];

function buildStopColors(stops: readonly AtmoStop[]) {
  return stops.map((s) => {
    const out = {} as Record<ColorKey, THREE.Color>;
    for (const k of COLOR_KEYS) out[k] = new THREE.Color(s[k]);
    return out;
  });
}

const STOP_COLORS_BY_THEME = Object.fromEntries(
  (Object.keys(THEMES) as LevelVisualTheme[]).map((id) => [id, buildStopColors(THEMES[id].atmosphereStops)]),
) as Record<LevelVisualTheme, Record<ColorKey, THREE.Color>[]>;

const STOP_COLORS_BY_REF = new WeakMap<readonly AtmoStop[], Record<ColorKey, THREE.Color>[]>();
for (const id of Object.keys(THEMES) as LevelVisualTheme[]) {
  STOP_COLORS_BY_REF.set(THEMES[id].atmosphereStops, STOP_COLORS_BY_THEME[id]);
}

function stopColorsFor(stops: readonly AtmoStop[]): Record<ColorKey, THREE.Color>[] {
  let colors = STOP_COLORS_BY_REF.get(stops);
  if (!colors) {
    colors = buildStopColors(stops);
    STOP_COLORS_BY_REF.set(stops, colors);
  }
  return colors;
}

function buildPalette(hexes: Record<ColorKey, number>) {
  const out = {} as Record<ColorKey, THREE.Color>;
  for (const k of COLOR_KEYS) out[k] = new THREE.Color(hexes[k]);
  return out;
}

// Sunset Sprint layers a golden-amber push into burnt-orange/coral-violet dusk on top of each theme.
const SUNSET_EARLY = buildPalette({
  skyTop: 0x7866a8,
  skyMid: 0xffb36e,
  skyHorizon: 0xffd27f,
  fog: 0xeab48f,
  hemiSky: 0xffe6c6,
  hemiGround: 0x7b5a48,
  light: 0xffd79a,
  cloud: 0xffe9d0,
  cloudGlow: 0xf29b64,
  sunCore: 0xffc94f,
  sunGlow: 0xffb85c,
  danger: 0xff3b3b,
});
const SUNSET_DEEP = buildPalette({
  skyTop: 0x3b2c6e,
  skyMid: 0xc95078,
  skyHorizon: 0xff8a4a,
  fog: 0xc77a7f,
  hemiSky: 0xffcfb4,
  hemiGround: 0x5e3b52,
  light: 0xff9f6a,
  cloud: 0xffb08c,
  cloudGlow: 0xd85b58,
  sunCore: 0xff6a28,
  sunGlow: 0xff8f3f,
  danger: 0xff3b3b,
});

/** Where the sun sits on screen (NDC, centre = 0,0) and how big it is (radius, in screen half-heights). */
const SUN_PATH = {
  /** At base camp: small and high on the upper right, ahead of you. */
  start: { x: 0.7, y: 0.62, radius: 0.07 },
  /** On the summit: huge, sinking toward the horizon right above Gary. */
  end: { x: 0.04, y: 0.44, radius: 0.27 },
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The look of the sky and light for one spot on the climb. Reused every frame (nothing allocated). */
export class Atmosphere {
  readonly skyTop = new THREE.Color();
  readonly skyMid = new THREE.Color();
  readonly skyHorizon = new THREE.Color();
  readonly fog = new THREE.Color();
  readonly hemiSky = new THREE.Color();
  readonly hemiGround = new THREE.Color();
  readonly light = new THREE.Color();
  readonly cloud = new THREE.Color();
  readonly cloudGlow = new THREE.Color();
  readonly sunCore = new THREE.Color();
  readonly sunGlow = new THREE.Color();
  readonly danger = new THREE.Color();
  readonly lightFrom = new THREE.Vector3();
  hemiIntensity = 1;
  lightIntensity = 1;
  /** 0 at base camp, 1 on the summit. */
  climb = 0;
  /** Sunset Sprint twilight progress (0 in casual daytime, 0..1 as the Sprint sunset deepens). */
  dusk = 0;
  /** The sun on screen: NDC position and radius in screen half-heights. */
  readonly sun = { x: 0, y: 0, radius: 0 };
  private tmp = new THREE.Vector3();
  private stops: readonly AtmoStop[];
  private stopColors: Record<ColorKey, THREE.Color>[];
  private fixedTimeOfDay: number | undefined;

  constructor(
    private summitX: number,
    private startX = 0,
    theme: LevelVisualTheme = 'sunny',
    themeOverrides?: CustomLookDef,
  ) {
    const profile = resolveTheme(theme, themeOverrides);
    this.stops = profile.atmosphereStops;
    this.stopColors = stopColorsFor(profile.atmosphereStops);
    this.fixedTimeOfDay =
      typeof themeOverrides?.fixedTimeOfDay === 'number' && Number.isFinite(themeOverrides.fixedTimeOfDay)
        ? THREE.MathUtils.clamp(themeOverrides.fixedTimeOfDay, 0, 1)
        : undefined;
    this.sample(startX);
  }

  /** Update the horizontal climb span and visual theme when switching mountains. */
  setRange(startX: number, summitX: number, theme: LevelVisualTheme = 'sunny', themeOverrides?: CustomLookDef) {
    this.startX = startX;
    this.summitX = summitX;
    const profile = resolveTheme(theme, themeOverrides);
    this.stops = profile.atmosphereStops;
    this.stopColors = stopColorsFor(profile.atmosphereStops);
    this.fixedTimeOfDay =
      typeof themeOverrides?.fixedTimeOfDay === 'number' && Number.isFinite(themeOverrides.fixedTimeOfDay)
        ? THREE.MathUtils.clamp(themeOverrides.fixedTimeOfDay, 0, 1)
        : undefined;
    this.sample(startX);
  }

  /** Set everything for a camera at sim x. `sprintSunset` is undefined in Casual Stroll, 0..1 in Sunset Sprint. */
  sample(x: number, sprintSunset?: number): this {
    const span = Math.max(1, this.summitX - this.startX);
    const p = this.fixedTimeOfDay !== undefined ? this.fixedTimeOfDay : (x - this.startX) / span;
    const stops = this.stops;
    let i = 0;
    while (i < stops.length - 2 && p > stops[i + 1].p) i++;
    const a = stops[i];
    const b = stops[i + 1];
    const t = smooth(THREE.MathUtils.clamp((p - a.p) / (b.p - a.p), 0, 1));
    const ca = this.stopColors[i];
    const cb = this.stopColors[i + 1];
    for (const k of COLOR_KEYS) this[k].copy(ca[k]).lerp(cb[k], t);
    this.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
    this.lightIntensity = THREE.MathUtils.lerp(a.lightIntensity, b.lightIntensity, t);
    this.lightFrom.set(...a.lightFrom).lerp(this.tmp.set(...b.lightFrom), t);

    // The sun grows slowly at first and then fast on the last stretch, so arriving feels like arriving.
    this.climb = THREE.MathUtils.clamp(p, 0, 1);
    const grow = Math.pow(this.climb, 1.7);
    const glide = smooth(this.climb);
    const { start, end } = SUN_PATH;
    this.sun.x = THREE.MathUtils.lerp(start.x, end.x, glide);
    this.sun.y = THREE.MathUtils.lerp(start.y, end.y, glide);
    this.sun.radius = THREE.MathUtils.lerp(start.radius, end.radius, grow);

    if (sprintSunset !== undefined) {
      const s = THREE.MathUtils.clamp(sprintSunset, 0, 1);
      this.dusk = s;
      const early = 0.18 + 0.44 * smooth(THREE.MathUtils.clamp(s / 0.55, 0, 1));
      const deep = smooth(THREE.MathUtils.clamp((s - 0.35) / 0.65, 0, 1));
      for (const k of COLOR_KEYS) this[k].lerp(SUNSET_EARLY[k], early).lerp(SUNSET_DEEP[k], deep * 0.74);
      this.sun.y = Math.max(0.06, this.sun.y - 0.18 * smooth(s));
      this.hemiIntensity = Math.max(1.05, this.hemiIntensity);
      this.lightIntensity = Math.max(1.85, this.lightIntensity);
    } else {
      this.dusk = 0;
    }
    return this;
  }
}
