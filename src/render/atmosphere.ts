import * as THREE from 'three';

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
const STOPS: Stop[] = [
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
  /** The sun on screen: NDC position and radius in screen half-heights. */
  readonly sun = { x: 0, y: 0, radius: 0 };
  private tmp = new THREE.Vector3();

  private stopColors = STOPS.map((s) => {
    const out = {} as Record<ColorKey, THREE.Color>;
    for (const k of COLOR_KEYS) out[k] = new THREE.Color(s[k]);
    return out;
  });

  constructor(
    private summitX: number,
    private startX = 0,
  ) {
    this.sample(startX);
  }

  /** Update the horizontal climb span when switching mountains. */
  setRange(startX: number, summitX: number) {
    this.startX = startX;
    this.summitX = summitX;
    this.sample(startX);
  }

  /** Set everything for a camera at sim x. */
  sample(x: number): this {
    const span = Math.max(1, this.summitX - this.startX);
    const p = (x - this.startX) / span;
    let i = 0;
    while (i < STOPS.length - 2 && p > STOPS[i + 1].p) i++;
    const a = STOPS[i];
    const b = STOPS[i + 1];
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
    return this;
  }
}
