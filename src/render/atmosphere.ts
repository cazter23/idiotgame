import * as THREE from 'three';
import type { LevelVisualTheme } from '../sim/level';

// The climb is also a day: crisp morning at base camp, bright afternoon around the chasm, golden hour on the
// last boulder slope and a blazing sunset on the summit ridge. Everything here is keyed on the camera's sim x
// rather than Gary's height, because x only goes one way: falling into the chasm or tumbling down a slope as a
// ragdoll shouldn't flicker the sky back to morning.

interface Stop {
  /** Normalized climb progress (0 at startX, 1 at summitX) where this look is exactly reached. */
  p: number;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  /** Also what the distant mountains and clouds fade into. */
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  light: number;
  lightIntensity: number;
  /** Where the sunlight comes from, relative to what the camera looks at (units). */
  lightFrom: [number, number, number];
  cloud: number;
  cloudGlow: number;
  sunCore: number;
  sunGlow: number;
  /** The dotted line to whatever Gary's about to die on: redder than the sky behind it at every hour. */
  danger: number;
}

// Lights stay close to white and fairly bright so Gary, the hazards and the ink outlines keep their contrast;
// most of the mood is carried by the sky, the fog and the sun.
const SUNNY_STOPS: Stop[] = [
  {
    // Base camp and meadow: crisp, cool morning.
    p: 300 / 6550,
    skyTop: 0x398bd5,
    skyMid: 0xffefce,
    skyHorizon: 0xe6f5ff,
    fog: 0xc4e3f7,
    hemiSky: 0xe0f0ff,
    hemiGround: 0x807496,
    hemiIntensity: 1.45,
    light: 0xffefcf,
    lightIntensity: 2.48,
    lightFrom: [-12, 22, 18],
    cloud: 0xffffff,
    cloudGlow: 0x9ab0c4,
    sunCore: 0xfff6c8,
    sunGlow: 0xfffbe8,
    danger: 0xff4b4b,
  },
  {
    // Mid-lower climb: warm, bright afternoon.
    p: 2650 / 6550,
    skyTop: 0x3d8de3,
    skyMid: 0x84c3f2,
    skyHorizon: 0xfff0d0,
    fog: 0xd5e5ea,
    hemiSky: 0xf2f5ff,
    hemiGround: 0x76604a,
    hemiIntensity: 1.45,
    light: 0xfff0cc,
    lightIntensity: 2.4,
    lightFrom: [-8, 24, 18],
    cloud: 0xffffff,
    cloudGlow: 0xb2bcc6,
    sunCore: 0xffe46a,
    sunGlow: 0xfff0a8,
    danger: 0xff4040,
  },
  {
    // Mid-upper climb: the afternoon starts to warm up.
    p: 3900 / 6550,
    skyTop: 0x4884d6,
    skyMid: 0x9cc3e6,
    skyHorizon: 0xffe2b0,
    fog: 0xdcd8d0,
    hemiSky: 0xfaf0e6,
    hemiGround: 0x74584a,
    hemiIntensity: 1.42,
    light: 0xffe6bc,
    lightIntensity: 2.4,
    lightFrom: [-3, 21, 19],
    cloud: 0xfffaf2,
    cloudGlow: 0xc6b6aa,
    sunCore: 0xffd650,
    sunGlow: 0xffe596,
    danger: 0xff3a3a,
  },
  {
    // Upper climb: golden hour.
    p: 5400 / 6550,
    skyTop: 0x5b78c4,
    skyMid: 0xefb07e,
    skyHorizon: 0xffd79c,
    fog: 0xdcb2a6,
    hemiSky: 0xffe9d4,
    hemiGround: 0x6e4e40,
    hemiIntensity: 1.38,
    light: 0xffd8a2,
    lightIntensity: 2.35,
    lightFrom: [3, 17, 20],
    cloud: 0xfff0e2,
    cloudGlow: 0xd8987c,
    sunCore: 0xffc13c,
    sunGlow: 0xffd98a,
    danger: 0xf21f3c,
  },
  {
    // Cool the ridge on the way into the summit gauntlet, then open back up to gold at the flag.
    p: 6070 / 6550,
    skyTop: 0x483e83,
    skyMid: 0xae91c5,
    skyHorizon: 0xffc9a3,
    fog: 0xbfb1db,
    hemiSky: 0xe1e1ff,
    hemiGround: 0x66527c,
    hemiIntensity: 1.4,
    light: 0xffdfd9,
    lightIntensity: 2.15,
    lightFrom: [7, 15, 19],
    cloud: 0xe0c6ed,
    cloudGlow: 0x705789,
    sunCore: 0xffb749,
    sunGlow: 0xffd788,
    danger: 0xf21f3c,
  },
  {
    // Summit ridge: a blazing sunset.
    p: 6450 / 6550,
    skyTop: 0x4a4b9c,
    skyMid: 0xff8f6e,
    skyHorizon: 0xffc870,
    fog: 0xc89aaa,
    hemiSky: 0xffe0cc,
    hemiGround: 0x5e4248,
    hemiIntensity: 1.28,
    light: 0xffc896,
    lightIntensity: 2.48,
    lightFrom: [9, 13, 20],
    cloud: 0xffe8de,
    cloudGlow: 0xe0887a,
    sunCore: 0xffa02c,
    sunGlow: 0xffc46a,
    danger: 0xe8123c,
  },
];

// Mt. Blunder: late-afternoon autumn highlands -> coral-violet dusk -> electric storm-violet twilight -> blazing summit break.
const AUTUMN_STORM_STOPS: Stop[] = [
  {
    // Act 1: crisp late-afternoon amber/apricot sky with cool lavender-slate ground bounce.
    p: 0.05,
    skyTop: 0x4b6da8,
    skyMid: 0xe6a67a,
    skyHorizon: 0xffe4ba,
    fog: 0xdfbeab,
    hemiSky: 0xffe9cf,
    hemiGround: 0x6c6582,
    hemiIntensity: 1.42,
    light: 0xffe0b2,
    lightIntensity: 2.45,
    lightFrom: [-10, 20, 18],
    cloud: 0xfff3e4,
    cloudGlow: 0xc29b8e,
    sunCore: 0xffe07a,
    sunGlow: 0xfff0b2,
    danger: 0xff3b4e,
  },
  {
    // Act 2: coral-to-violet dusk across the alpine crags and Downhill Ice Luge.
    p: 0.4,
    skyTop: 0x4b3d85,
    skyMid: 0xb96c91,
    skyHorizon: 0xffba9b,
    fog: 0xb99ebc,
    hemiSky: 0xf0dff4,
    hemiGround: 0x5d5072,
    hemiIntensity: 1.4,
    light: 0xffd7c2,
    lightIntensity: 2.35,
    lightFrom: [-2, 18, 19],
    cloud: 0xefd8e8,
    cloudGlow: 0x8b6c92,
    sunCore: 0xffc862,
    sunGlow: 0xffe09c,
    danger: 0xff3b4e,
  },
  {
    // Act 3: electric storm-violet twilight with crisp cool highlights for high-contrast gameplay.
    p: 0.72,
    skyTop: 0x2c235e,
    skyMid: 0x6c4fa8,
    skyHorizon: 0xefb0a8,
    fog: 0x8f82b5,
    hemiSky: 0xdce4ff,
    hemiGround: 0x4c486e,
    hemiIntensity: 1.42,
    light: 0xe6ecff,
    lightIntensity: 2.3,
    lightFrom: [5, 16, 19],
    cloud: 0xc7bedf,
    cloudGlow: 0x5b4d82,
    sunCore: 0xffcc5c,
    sunGlow: 0xffe296,
    danger: 0xff3b4e,
  },
  {
    // Hold electric twilight right up to the final spire before breaking open at the summit.
    p: 0.89,
    skyTop: 0x2c235e,
    skyMid: 0x7252ab,
    skyHorizon: 0xf4a89e,
    fog: 0x9988b8,
    hemiSky: 0xe2e6ff,
    hemiGround: 0x50496e,
    hemiIntensity: 1.4,
    light: 0xebeaff,
    lightIntensity: 2.32,
    lightFrom: [7, 15, 19],
    cloud: 0xd3c4e3,
    cloudGlow: 0x6c598d,
    sunCore: 0xffd25e,
    sunGlow: 0xffe8a0,
    danger: 0xff3b4e,
  },
  {
    // Summit: dramatic break in the storm clouds opening onto a blazing gold-coral horizon around the sun.
    p: 1.0,
    skyTop: 0x433b86,
    skyMid: 0xf48a72,
    skyHorizon: 0xffd578,
    fog: 0xd6a6a0,
    hemiSky: 0xffe8d2,
    hemiGround: 0x5e4a5a,
    hemiIntensity: 1.38,
    light: 0xffd89e,
    lightIntensity: 2.52,
    lightFrom: [9, 14, 20],
    cloud: 0xfff0df,
    cloudGlow: 0xdc9382,
    sunCore: 0xffe066,
    sunGlow: 0xfff2a8,
    danger: 0xff3b4e,
  },
];

// Mt. Wipeout: polar ski timberline -> turquoise thermal crevasse -> indigo aurora twilight -> rose-gold alpenglow summit.
const GLACIER_AURORA_STOPS: Stop[] = [
  {
    // Act 1: crisp polar daylight over snow-covered ski slopes.
    p: 0.05,
    skyTop: 0x265f96,
    skyMid: 0x6ec3de,
    skyHorizon: 0xdff7fa,
    fog: 0xb7e4ee,
    hemiSky: 0xe6f8ff,
    hemiGround: 0x4b647d,
    hemiIntensity: 1.46,
    light: 0xf4f9ff,
    lightIntensity: 2.45,
    lightFrom: [-11, 21, 18],
    cloud: 0xf7fcff,
    cloudGlow: 0x8bbcd2,
    sunCore: 0xfff5d4,
    sunGlow: 0xffeec2,
    danger: 0xff3b52,
  },
  {
    // Act 2: steaming turquoise thermal crevasse under cooling arctic skies.
    p: 0.42,
    skyTop: 0x1e4473,
    skyMid: 0x4599b5,
    skyHorizon: 0xbceef0,
    fog: 0x8dc9d6,
    hemiSky: 0xd8f6ff,
    hemiGround: 0x3b5870,
    hemiIntensity: 1.42,
    light: 0xe8f6ff,
    lightIntensity: 2.38,
    lightFrom: [-3, 18, 19],
    cloud: 0xe3f7fa,
    cloudGlow: 0x6ca4ba,
    sunCore: 0xffe4a0,
    sunGlow: 0xffd0b0,
    danger: 0xff3b52,
  },
  {
    // Act 3: deep indigo polar twilight beneath shimmering emerald-violet aurora curtains.
    p: 0.72,
    skyTop: 0x1b2754,
    skyMid: 0x2d587c,
    skyHorizon: 0x7fd1c7,
    fog: 0x5d90a8,
    hemiSky: 0xc8f4f0,
    hemiGround: 0x324066,
    hemiIntensity: 1.44,
    light: 0xdcf4ff,
    lightIntensity: 2.32,
    lightFrom: [5, 16, 19],
    cloud: 0xb9e3e8,
    cloudGlow: 0x527d96,
    sunCore: 0xffc694,
    sunGlow: 0xff9ec2,
    danger: 0xff3b52,
  },
  {
    // Hold aurora twilight right up to the final spire before opening to rose-gold alpenglow.
    p: 0.89,
    skyTop: 0x1b2754,
    skyMid: 0x365b82,
    skyHorizon: 0x95d4ce,
    fog: 0x6a96ae,
    hemiSky: 0xd4f4f2,
    hemiGround: 0x3a436b,
    hemiIntensity: 1.42,
    light: 0xffe8ea,
    lightIntensity: 2.36,
    lightFrom: [7, 15, 19],
    cloud: 0xd2e4ef,
    cloudGlow: 0x6a7fa3,
    sunCore: 0xffb88c,
    sunGlow: 0xffd0b8,
    danger: 0xff3b52,
  },
  {
    // Summit: blazing rose-gold alpenglow sun crowning the polar indigo horizon.
    p: 1.0,
    skyTop: 0x272a62,
    skyMid: 0xc96b8e,
    skyHorizon: 0xffcca6,
    fog: 0xc99ab2,
    hemiSky: 0xffe4e6,
    hemiGround: 0x4c4066,
    hemiIntensity: 1.4,
    light: 0xffd2be,
    lightIntensity: 2.52,
    lightFrom: [9, 14, 20],
    cloud: 0xffe6e2,
    cloudGlow: 0xd48496,
    sunCore: 0xffc278,
    sunGlow: 0xffe2be,
    danger: 0xff2e4c,
  },
];

const STOPS_BY_THEME: Record<LevelVisualTheme, Stop[]> = {
  sunny: SUNNY_STOPS,
  'autumn-storm': AUTUMN_STORM_STOPS,
  'glacier-aurora': GLACIER_AURORA_STOPS,
};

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

function buildStopColors(stops: readonly Stop[]) {
  return stops.map((s) => {
    const out = {} as Record<ColorKey, THREE.Color>;
    for (const k of COLOR_KEYS) out[k] = new THREE.Color(s[k]);
    return out;
  });
}

const STOP_COLORS_BY_THEME: Record<LevelVisualTheme, Record<ColorKey, THREE.Color>[]> = {
  sunny: buildStopColors(SUNNY_STOPS),
  'autumn-storm': buildStopColors(AUTUMN_STORM_STOPS),
  'glacier-aurora': buildStopColors(GLACIER_AURORA_STOPS),
};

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
  private stops: Stop[];
  private stopColors: Record<ColorKey, THREE.Color>[];

  constructor(
    private summitX: number,
    private startX = 0,
    theme: LevelVisualTheme = 'sunny',
  ) {
    this.stops = STOPS_BY_THEME[theme] ?? SUNNY_STOPS;
    this.stopColors = STOP_COLORS_BY_THEME[theme] ?? STOP_COLORS_BY_THEME.sunny;
    this.sample(startX);
  }

  /** Update the horizontal climb span and visual theme when switching mountains. */
  setRange(startX: number, summitX: number, theme: LevelVisualTheme = 'sunny') {
    this.startX = startX;
    this.summitX = summitX;
    this.stops = STOPS_BY_THEME[theme] ?? SUNNY_STOPS;
    this.stopColors = STOP_COLORS_BY_THEME[theme] ?? STOP_COLORS_BY_THEME.sunny;
    this.sample(startX);
  }

  /** Set everything for a camera at sim x. `sprintSunset` is undefined in Casual Stroll, 0..1 in Sunset Sprint. */
  sample(x: number, sprintSunset?: number): this {
    const span = Math.max(1, this.summitX - this.startX);
    const p = (x - this.startX) / span;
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
