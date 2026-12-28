import type {
  CaseFileDef,
  DustDevilDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  MovingPlatformDef,
  PlatformDef,
  Pt,
  QuicksandDef,
  RotatingSlabDef,
  ScreeZoneDef,
  SolarPrismDef,
  SprintTargets,
  SunPendulumDef,
  TutorialStepDef,
  UpdraftDef,
  WindZoneDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_MIRAGE_LOADOUT: readonly PowerKind[] = ['gust', 'chrono', 'nimbus'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 5005,
  bronzeSeconds: 106,
  silverSeconds: 82,
  goldSeconds: 48,
  deitySeconds: 36,
  splits: [
    { label: 'Mirage Dunes', x: 3600 },
    { label: 'Sun-Clock Temple', x: 7700 },
    { label: 'Pyramid Ascent', x: 10060 },
    { label: 'Sun-Dial Crown', x: 11800 },
  ],
};

const CHAPTER = { intro: '005A', ending: '005B', handoff: 33.4 } as const;

const CASE_FILE: CaseFileDef = {
  code: 'CASE #005 · SANDS OF OVERTIME',
  brief: 'Gary read a brochure claiming ancient desert builders reached the sun via a great clockwork pyramid. Bust shimmering oasis mirages, tilt bronze baffles and live reflecting mirrors to bend sun-beams into power crystals, tame a colossal pouring hourglass, and survive the Great Sun-Dial Alignment.',
  epilogue: 'Case closed. Gary scaled the clockwork faces of the Pyramid of the First Gary, called the hieroglyphs of earlier mortals hugging bears "inspirational," and spotted a golden staircase in the clouds above. Escalated to Executive Management.',
  garyQuote: 'ooh giant sun clock!!',
  hazards: ['Mirrors', 'Hourglass', 'Solar Prisms', 'Pendulums'],
  loadLines: [
    'Rewinding ancient HR paperwork…',
    'Polishing the live reflecting mirrors…',
    'Filling the colossal temple hourglass…',
    'Aligning the Great Sun-Dial Crown…',
  ],
};

export interface MirageDecoyDef {
  readonly id: 'oasis' | 'fakeSun';
  readonly kind: 'oasis' | 'fakeSun';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ReflectingMirrorDef {
  readonly id: 'temple' | 'capstone';
  readonly x: number;
  readonly y: number;
  readonly halfLen: number;
  /** Index into `level.solarPrisms` whose beam strikes this mirror. */
  readonly prismIndex: number;
  /** Surface orientation (radians) when in default hazard pose. */
  readonly restSurfaceAngle: number;
  /** Surface orientation (radians) when aligned skyward into the Sun-Crystal. */
  readonly alignedSurfaceAngle: number;
  /** Direction (radians, sim coords) of the reflected hazard beam in rest pose. */
  readonly restReflectAngle: number;
  /** Max length (px) of the reflected hazard beam in rest pose. */
  readonly restReflectRange: number;
  /** Target overhead Lapis Sun-Crystal / Golden Capstone Sun-Lock coordinates. */
  readonly crystalX: number;
  readonly crystalY: number;
  /** Golden Super-Updraft column ignited when the Sun-Crystal is charged. */
  readonly updraftX: number;
  readonly updraftWidth: number;
  readonly updraftHeight: number;
  /** Forward horizontal push (px/tick) inside the crystal-charged Super-Updraft. */
  readonly updraftForwardVx: number;
}

/**
 * Single source of truth for Mt. Mirage's Time, Light & Sand Clockwork set pieces, shared by
 * MirageRun director, MirageView renderer, scenery clear-zones, and playtest bot.
 */
export const mirage = {
  /** Cracked Lapis-Inlaid Obelisk leaning over Quicksand #1; topples into a permanent stone bridge. */
  obelisk: {
    x: 1875,
    groundY: 5060,
    length: 445,
    bridgeX1: 1880,
    bridgeX2: 2350,
    bridgeY: 5055,
  },
  /** Shimmering heat-haze Mirages that pop when Gary nears or any power disturbs them. */
  mirages: [
    { id: 'oasis', kind: 'oasis', x: 2160, y: 5075, radius: 185 },
    { id: 'fakeSun', kind: 'fakeSun', x: 9380, y: 3570, radius: 145 },
  ] as readonly MirageDecoyDef[],
  /** Swiveling Bronze & Lapis Sun-Baffle guarding the Temple Gate beneath Solar Prism #1. */
  sunBaffle: {
    x: 3060,
    y: 4745,
    width: 136,
    thickness: 18,
    prismIndex: 0,
  },
  /** Cut-Away Sun-Clock Temple architectural backdrop span (Act 2). */
  templeSpan: {
    x1: 3540,
    x2: 7660,
    floorBaseY: 4725,
    entryGateX: 3540,
    exitGateX: 7660,
  },
  /** Colossal Temple Hourglass pouring live sand right beside Rotating Slab #2 & Solar Prism #2. */
  hourglass: {
    spoutX: 5145,
    spoutY: 4335,
    floorY: 4622,
    width: 62,
    leverX: 5265,
    leverY: 4360,
    tetherArchX: 5180,
    tetherArchY: 4275,
  },
  /** Live raycast Reflecting Mirrors: bounce Solar Prism beams across corridors or into Sun-Crystals! */
  mirrors: [
    {
      id: 'temple',
      x: 6790,
      y: 4435,
      halfLen: 68,
      prismIndex: 2,
      restSurfaceAngle: -0.78,
      alignedSurfaceAngle: -0.26,
      restReflectAngle: 0.14,
      restReflectRange: 490,
      crystalX: 7075,
      crystalY: 4210,
      updraftX: 7075,
      updraftWidth: 112,
      updraftHeight: 350,
      updraftForwardVx: 6.2,
    },
    {
      id: 'capstone',
      x: 11395,
      y: 2675,
      halfLen: 68,
      prismIndex: 4,
      restSurfaceAngle: 0.56,
      alignedSurfaceAngle: -0.28,
      restReflectAngle: 2.66,
      restReflectRange: 440,
      crystalX: 11680,
      crystalY: 2525,
      updraftX: 11550,
      updraftWidth: 132,
      updraftHeight: 380,
      updraftForwardVx: 6.6,
    },
  ] as readonly ReflectingMirrorDef[],
  /** Colossal Rotating Bronze Eclipse Wheel synchronized with Rotating Slab #4 in the Pyramid Climax. */
  eclipseWheel: {
    pivotX: 10440,
    pivotY: 3105,
    outerRadius: 128,
    vaneWidth: 126,
    slabIndex: 3,
    prismIndex: 3,
    tetherArchX: 10560,
    tetherArchY: 2885,
  },
  /** Great Pyramid exterior span and front-cliff clockwork gear positions (Act 3). */
  pyramidSpan: {
    x1: 7700,
    x2: 11800,
    gearXs: [8060, 8640, 9320, 10020, 10720, 11360] as readonly number[],
  },
  /** Background scenery exclusion spans so silhouettes stay crisp around interactive set pieces. */
  clearSpans: [
    [1800, 2520],
    [2920, 3820],
    [3900, 4340],
    [4700, 5780],
    [5860, 7580],
    [8200, 8540],
    [8820, 9980],
    [10140, 11800],
  ] as readonly (readonly [number, number])[],
} as const;

const MARMOTS: MarmotCameoDef[] = [
  { x: 560, z: -2.15, facing: 1, beanie: true, gag: 'sunHat' },
  { x: 6460, z: -2.2, facing: 1, beanie: false, gag: 'sandCastle' },
  { x: 11855, z: -1.85, facing: 1, beanie: true, gag: 'obeliskCheer' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtm-dust-dune',
    title: 'Dune Tailwinds & Mirage Oasis',
    desktop: 'Surf the **Dust Devil** with forward **Gust**, then topple the leaning **Lapis Obelisk** or freeze the **Mirage Oasis**!',
    touch: 'Swipe **Gust** into the **Dust Devil**, then topple the leaning **Lapis Obelisk** or freeze the **Mirage Oasis**!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 880, maxX: 1900 },
    complete: { kind: 'pastX', x: 1880 },
  },
  {
    id: 'mtm-rotating-stone',
    title: 'Sun-Clock Temple & Hourglass',
    desktop: 'Freeze rotating stonework or the **Colossal Hourglass** sand-fall with **{chrono}{chronoMouse}** — or blow/clamp the chute!',
    touch: 'Tap **Chrono** on rotating stonework or the **Hourglass** sand-fall — or swipe **Gust** to bend the stream!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 3760, maxX: 4620 },
    complete: { kind: 'power', power: 'chrono' },
  },
  {
    id: 'mtm-pendulum',
    title: 'Pendulum & Reflecting Mirrors',
    desktop: 'Freeze the **Pendulum** with **{chrono}** or swing across, then tilt the **Temple Mirror** into the **Sun-Crystal**!',
    touch: 'Freeze the **Pendulum** with **Chrono** or swing across, then tilt the **Temple Mirror** into the **Sun-Crystal**!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 5760, maxX: 6620 },
    complete: { kind: 'pastX', x: 6600 },
  },
];

export function buildMtMirageLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 5160;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const platforms: PlatformDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];
  const rotatingSlabs: RotatingSlabDef[] = [];
  const sunPendulums: SunPendulumDef[] = [];
  const solarPrisms: SolarPrismDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const dustDevils: DustDevilDef[] = [];
  const quicksands: QuicksandDef[] = [];
  const screeZones: ScreeZoneDef[] = [];
  const windZones: WindZoneDef[] = [];

  // =========================================================================
  // ACT 1: THE MIRAGE DUNES (x = 0 .. 3600)
  // Tailwind dunes -> Dust Devil #1 -> Mirage Oasis & Tipping Lapis Obelisk ->
  // Swiveling Bronze Sun-Baffle & Temple Entrance Pylon.
  // =========================================================================
  surface.push({ x: -400, y: 4460 });
  at(-400, 5160);
  at(540, 5160);

  windZones.push({ x1: 520, x2: 2680, dir: 1 });
  at(920, 5040);
  at(1240, 5110);
  at(1640, 4985);
  at(1940, 5060);
  dustDevils.push({ minX: 1180, maxX: 1560, y: 5055, speed: 1.0, radius: 44 });

  // Mirage Oasis disguising Quicksand #1 + Tipping Lapis Obelisk + High Sandstone Aqueduct!
  at(2000, 5195);
  at(2320, 5195);
  at(2360, 5060);
  quicksands.push({ x1: 1960, x2: 2360, surfaceY: 5075, bottomY: 5195 });
  platforms.push({ x1: 1975, x2: 2395, y: 4930, style: 'sandstone' });

  // Open Dune Prism #1 + Swiveling Bronze Sun-Baffle before the Sun-Clock Temple Portal.
  at(2880, 4920);
  at(3300, 4815);
  at(3600, 4735);
  solarPrisms.push({
    x: 3140,
    y: 4605,
    minAngle: 1.72,
    maxAngle: 2.44,
    range: 420,
    periodMs: 5200,
    phaseOffsetMs: 400,
  });

  // =========================================================================
  // ACT 2: THE CUT-AWAY SUN-CLOCK TEMPLE (x = 3600 .. 7700)
  // Recessed open-front colonnade framing:
  //  1) Rotating Slab #1 safe intro
  //  2) Colossal Hourglass Cistern + Slab #2 + Solar Prism #2 + High Sun-Arch
  //  3) Grand Pendulum Hall over Quicksand #2
  //  4) Hall of Reflecting Mirrors (Prism #3 -> Mirror #1 -> Lapis Sun-Crystal) + Dust Devil #2
  // =========================================================================
  at(3820, 4725);
  at(4500, 4715);
  rotatingSlabs.push({
    pivotX: 4080,
    pivotY: 4615,
    length: 270,
    mode: 'seesaw',
    maxAngle: 0.44,
    periodMs: 5600,
    phaseOffsetMs: 0,
  });

  // Colossal Hourglass Cistern + Rotating Slab #2 + Solar Prism #2 + High Sun-Arch over Sunken Quicksand #2!
  at(4740, 4635);
  at(5440, 4610);
  at(5480, 4730);
  at(5690, 4730);
  at(5730, 4605);
  quicksands.push({ x1: 5440, x2: 5730, surfaceY: 4620, bottomY: 4730 });
  rotatingSlabs.push({
    pivotX: 4960,
    pivotY: 4475,
    length: 280,
    mode: 'seesaw',
    maxAngle: 0.5,
    periodMs: 6000,
    phaseOffsetMs: 900,
  });
  solarPrisms.push({
    x: 5400,
    y: 4220,
    minAngle: 1.74,
    maxAngle: 2.46,
    range: 480,
    periodMs: 5400,
    phaseOffsetMs: 1200,
  });
  platforms.push({ x1: 5260, x2: 5740, y: 4380, thickness: 20, solid: true, style: 'sandstone' });

  // Grand Pendulum Hall over sunken sand moat (#2).
  at(5940, 4565);
  at(5980, 4695);
  at(6300, 4695);
  at(6340, 4555);
  quicksands.push({ x1: 5940, x2: 6340, surfaceY: 4575, bottomY: 4695 });
  sunPendulums.push({
    pivotX: 6140,
    pivotY: 4235,
    armLength: 270,
    bobRadius: 44,
    maxAngle: 0.96,
    periodMs: 4400,
    phaseOffsetMs: 600,
  });

  // Hall of Reflecting Mirrors: Prism #3 fires into Pivoting Mirror #1 (6790, 4435) + Shaded Archway + Dust Devil #2.
  at(7020, 4490);
  at(7700, 4340);
  platforms.push({ x1: 6540, x2: 6840, y: 4290, thickness: 22, solid: true, style: 'sandstone' });
  solarPrisms.push({
    x: 6990,
    y: 4160,
    minAngle: 1.94,
    maxAngle: 2.34,
    range: 520,
    periodMs: 5200,
    phaseOffsetMs: 700,
  });
  dustDevils.push({ minX: 6460, maxX: 6680, y: 4480, speed: 1.05, radius: 44 });

  // =========================================================================
  // ACT 3: THE GREAT PYRAMID & SUN-DIAL ALIGNMENT (x = 7700 .. 11800)
  // Blazing exterior limestone ascent with cliff-face clockwork, Mirage Fake Sun,
  // rhythmic Moving Eclipse Wheel (Slab #4 + Prism #4), and Grand Capstone Mirror
  // finale (Mirror #2 + Prism #5 -> Golden Sun-Lock -> Crown Updraft)!
  // =========================================================================
  // Tier 1: Long Diagonal Exterior Face + Scree + Rotating Launch Ramp #3 + Optional Counterweight Lift.
  at(8740, 3890);
  screeZones.push({ x1: 7820, x2: 8200 });
  rotatingSlabs.push({
    pivotX: 8320,
    pivotY: 3985,
    length: 280,
    mode: 'seesaw',
    maxAngle: 0.45,
    periodMs: 5400,
    phaseOffsetMs: 1400,
  });

  at(9080, 3875);
  movingPlatforms.push({
    x1: 8900,
    y1: 3886,
    x2: 8900,
    y2: 3640,
    width: 108,
    travelMs: 1300,
    trigger: 'weight',
    style: 'counterweight',
  });
  platforms.push({ x1: 8980, x2: 9380, y: 3630, style: 'sandstone' });
  screeZones.push({ x1: 8960, x2: 9360 });
  dustDevils.push({ minX: 8990, maxX: 9200, y: 3845, speed: 1.05, radius: 44 });

  // Tier 2: Diagonal Face + Pendulum #2 + Mirage Fake Sun decoy + Canyon Updraft #1.
  at(9700, 3600);
  at(10060, 3585);
  sunPendulums.push({
    pivotX: 9690,
    pivotY: 3240,
    armLength: 265,
    bobRadius: 44,
    maxAngle: 0.96,
    periodMs: 4200,
    phaseOffsetMs: 500,
  });
  updrafts.push({ x: 10010, width: 96, height: 320, style: 'canyon' });

  // Climax Phase 1: Colossal Eclipse Wheel (RotatingSlab #4) + Sweeping Solar Prism #4.
  at(10800, 3155);
  rotatingSlabs.push({
    pivotX: 10440,
    pivotY: 3105,
    length: 232,
    mode: 'continuous',
    dir: -1,
    periodMs: 7200,
    phaseOffsetMs: 400,
  });
  solarPrisms.push({
    x: 10760,
    y: 2925,
    minAngle: 1.78,
    maxAngle: 2.44,
    range: 550,
    periodMs: 5000,
    phaseOffsetMs: 1100,
  });
  platforms.push({ x1: 10840, x2: 11100, y: 2920, style: 'sandstone' });

  // Climax Phase 2: Grand Capstone Mirror #2 + Prism #5 + Superchargeable Crown Updraft #2 -> Summit Crown!
  at(11320, 2860);
  at(11800, 2660); // Summit Sun-Dial Crown (5160 -> 2660 = 250 m climb!)
  updrafts.push({ x: 11180, width: 104, height: 340, style: 'canyon' });
  solarPrisms.push({
    x: 11610,
    y: 2505,
    minAngle: 1.92,
    maxAngle: 2.38,
    range: 610,
    periodMs: 4800,
    phaseOffsetMs: 300,
  });

  // Summit terrace & right boundary wall.
  at(12120, 2655);
  at(12940, 2645);
  at(12940, 1940);

  return {
    id: MT_MIRAGE_LEVEL.id,
    name: MT_MIRAGE_LEVEL.name,
    subtitle: MT_MIRAGE_LEVEL.subtitle,
    visualTheme: 'desert-mirage',
    defaultLoadout: DEFAULT_MIRAGE_LOADOUT,
    chapter: CHAPTER,
    hasStoryCamp: true,
    mirage: true,
    surface,
    start: { x: 0, y: 5130 },
    summitX: 11800,
    sun: { x: 11980, y: 2280 },
    biomes: { alpineX: 3600, ridgeX: 7700, blend: 280 },
    review: { speedSeconds: 155, miracleShrines: 5, maxDeaths: 3 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    storms: [],
    platforms,
    movingPlatforms,
    rotatingSlabs,
    sunPendulums,
    solarPrisms,
    updrafts,
    dustDevils,
    quicksands,
    screeZones,
    windZones,
    signs: [
      { x: 640, text: 'MIRAGE DUNES', subtitle: 'RIDE THE TAILWIND', width: 2.65, rotZ: -0.05 },
      { x: 1780, text: 'MIRAGE OASIS', subtitle: 'TOPPLING OBELISK AHEAD', width: 2.75, rotZ: 0.04 },
      { x: 3755, text: 'SUN-CLOCK TEMPLE', subtitle: 'TIME & LIGHT GALLERY', width: 2.75, rotZ: -0.04 },
      { x: 4720, text: 'GREAT HOURGLASS', subtitle: 'FREEZE OR CLAMP SAND', width: 2.75, rotZ: 0.05 },
      { x: 5820, text: 'PENDULUM HALL', subtitle: 'MIRROR VAULT BEYOND', width: 2.7, rotZ: -0.05 },
      { x: 7870, text: 'GREAT PYRAMID', subtitle: 'CLIMB THE CLOCKWORK', width: 2.75, rotZ: 0.04 },
      { x: 10140, text: 'SUN-DIAL ALIGNMENT', subtitle: 'ECLIPSE & CAPSTONE LOCK', width: 2.8, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 150 },
      { kind: 'crate', x: 485, stumpX: 435 },
      { kind: 'hieroglyphTablet', x: 2620 },
      { kind: 'sphinxMarmot', x: 5790 },
      { kind: 'hieroglyphTablet', x: 6440 },
      { kind: 'desertPyramid', x: 7940 },
      { kind: 'hieroglyphTablet', x: 9940 },
      { kind: 'sphinxMarmot', x: 11945 },
      { kind: 'desertPyramid', x: 12120 },
    ],
    midground: {
      towerX: 5600,
      cabinX: 9380,
    },
    tutorialSteps: INTRO_MEMOS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
    sprint: SPRINT_TARGETS,
  };
}

export const MT_MIRAGE_LEVEL: LevelEntry = {
  id: 'mt-mirage',
  name: 'Mt. Mirage',
  subtitle: 'A living desert sun-clock of shimmering mirages, pouring hourglasses, live reflecting mirrors, and the Great Sun-Dial Pyramid.',
  posterTheme: 'desert',
  altitudeM: 250,
  meta: 'Time, Light & Sand Clockwork',
  danger: 3,
  caseFile: CASE_FILE,
  chapter: CHAPTER,
  hasStoryCamp: true,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_MIRAGE_LOADOUT,
  build: buildMtMirageLevel,
};
