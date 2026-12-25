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
  bronzeSeconds: 116,
  silverSeconds: 90,
  goldSeconds: 70,
  deitySeconds: 52,
  splits: [
    { label: 'Act 1 · Quicksand Sea', x: 3900 },
    { label: 'Act 2 · Sunken Sun-Temple', x: 7900 },
    { label: 'Act 3 · Pyramid Tiers', x: 10440 },
    { label: 'Sun-Dial Crown', x: 11800 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #005 · SANDS OF OVERTIME',
  brief: 'Gary read a tourist brochure claiming ancient desert builders reached the sun via stepped pyramids and assumes the elevators still work. Heaven HR has dusted off Form 404-T (Chrono Bubble) to pause giant temple clocks and sweeping solar lasers.',
  epilogue: 'Case closed. Gary rode ancient counterweight elevators up the Pyramid of the First Gary, called the hieroglyphs of earlier mortals hugging bears "inspirational," and spotted a golden staircase in the clouds above. Escalated to Executive Management.',
  garyQuote: 'ooh ancient sun stairs!!',
  hazards: ['Pendulums', 'Solar Prisms', 'Elevators', 'Quicksand'],
  loadLines: [
    'Rewinding ancient HR paperwork…',
    'Polishing the sweeping solar prisms…',
    'Greasing the pyramid counterweight elevators…',
    'Calibrating Form 404-T Chrono Bubbles…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 640, z: -2.15, facing: 1, beanie: true, gag: 'sunHat' },
  { x: 6320, z: -2.2, facing: 1, beanie: false, gag: 'sandCastle' },
  { x: 11960, z: -1.85, facing: 1, beanie: true, gag: 'obeliskCheer' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtm-solar-prism',
    title: 'Solar Prisms & Eclipse',
    desktop: 'Block a **Solar Prism** laser with **Raise Earth** or **Sky Boulder** to cast an **Eclipse** shadow, or press **{chrono}{chronoMouse}** to freeze its sweep!',
    touch: 'Block a **Solar Prism** laser with **Earth** or **Boulder** for an **Eclipse** shadow, or tap **Chrono** to freeze its sweep!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 760, maxX: 1460 },
    complete: { kind: 'pastX', x: 1580 },
  },
  {
    id: 'mtm-quicksand-sea',
    title: 'The Quicksand Sea',
    desktop: 'Cast **{chrono}{chronoMouse}** over **Quicksand** to solidify a sandstone bridge — or launch off the dune lip onto the **Sandstone Aqueduct**!',
    touch: 'Tap **Chrono** over **Quicksand** to solidify a bridge — or launch off the dune lip onto the **Sandstone Aqueduct**!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 1620, maxX: 2380 },
    complete: { kind: 'power', power: 'chrono' },
  },
  {
    id: 'mtm-pendulum',
    title: 'Sun-Dial Pendulums',
    desktop: 'Freeze a **Sun-Dial Pendulum** mid-swing with **{chrono}{chronoMouse}** to walk across it (**Chrono Step**) or **Gust** it while frozen for a **Time Bomb**!',
    touch: 'Freeze a **Sun-Dial Pendulum** with **Chrono** to step across it (**Chrono Step**) or **Gust** it for a **Time Bomb**!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 2660, maxX: 3340 },
    complete: { kind: 'pastX', x: 3440 },
  },
  {
    id: 'mtm-dust-highroad',
    title: 'Dust Devils & Canyon Updrafts',
    desktop: '**Gust** Gary uphill into a **Dust Devil** for a **Dust Surf** launch, or ride rising **Canyon Updrafts** across the sunken temple!',
    touch: 'Swipe **Gust** forward into a **Dust Devil** for a **Dust Surf**, or ride rising **Canyon Updrafts**!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 4060, maxX: 4680 },
    complete: { kind: 'pastX', x: 4860 },
  },
];

export function buildMtMirageLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 5200;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  // Only grounded column-supported desert aqueducts spanning real Quicksand basins — zero floating slabs!
  const platforms: PlatformDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];
  const sunPendulums: SunPendulumDef[] = [];
  const solarPrisms: SolarPrismDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const dustDevils: DustDevilDef[] = [];
  const quicksands: QuicksandDef[] = [];
  const screeZones: ScreeZoneDef[] = [];
  const windZones: WindZoneDef[] = [];

  // =========================================================================
  // ACT 1: TAILWIND MIRAGE DUNES & THE QUICKSAND SEA (x = 0 .. 3900)
  // =========================================================================
  surface.push({ x: -400, y: 4500 });
  at(-400, 5200);
  at(680, 5200);

  // Rolling sand dunes supercharged by a desert tailwind corridor (dir = +1) launching toward the Aqueduct!
  windZones.push({ x1: 720, x2: 1840, dir: 1 });
  at(980, 5070);
  at(1260, 5150); // +80 px downhill dune trough
  at(1580, 5020);
  at(1740, 5090);
  at(1860, 5062);
  solarPrisms.push({
    x: 1460,
    y: 4830,
    minAngle: 1.75,
    maxAngle: 2.46,
    range: 430,
    periodMs: 5600,
    phaseOffsetMs: 400,
  });

  // Wide 650 px Ruin-Dotted Quicksand Sea with 2 sloped sandstone shoals
  // AND a grounded column-supported Sandstone Aqueduct anchored straight into the basin floor!
  at(1896, 5185);
  at(1985, 5185);
  at(2055, 5064);
  at(2120, 5064);
  at(2175, 5185);
  at(2225, 5185);
  at(2295, 5064);
  at(2360, 5064);
  at(2415, 5185);
  at(2450, 5185);
  at(2510, 5070);
  quicksands.push({ x1: 1860, x2: 2510, surfaceY: 5072, bottomY: 5185 });
  platforms.push({ x1: 1860, x2: 2495, y: 4968, style: 'sandstone' });

  // Rolling dune climb through the Sun-Dial Pendulum Gateway -> Canyon Updraft boosting up into Act 2!
  at(2860, 4910);
  at(3440, 4880);
  sunPendulums.push({
    pivotX: 3140,
    pivotY: 4625,
    armLength: 215,
    bobRadius: 42,
    maxAngle: 0.9,
    periodMs: 4200,
    phaseOffsetMs: 600,
  });
  updrafts.push({ x: 3520, width: 92, height: 280, style: 'canyon' });
  at(3900, 4660);

  // =========================================================================
  // ACT 2: SUNKEN SUN-TEMPLE RUINS (x = 3900 .. 7900)
  // =========================================================================
  // Courtyard 1: Shifting Sand Scree + Dust Devil + Solar Prism.
  at(4180, 4530);
  at(5050, 4480);
  screeZones.push({ x1: 4200, x2: 4960 });
  dustDevils.push({ minX: 4320, maxX: 4720, y: 4505, speed: 1.05, radius: 44 });
  solarPrisms.push({
    x: 5060,
    y: 4240,
    minAngle: 1.72,
    maxAngle: 2.45,
    range: 390,
    periodMs: 5200,
    phaseOffsetMs: 1200,
  });
  at(5250, 4390);

  // Courtyard 2: Twin Pendulum Colonnade + Canyon Updraft skip corridor.
  at(5480, 4440);
  at(6280, 4400);
  updrafts.push({ x: 5560, width: 92, height: 280, style: 'canyon' });
  sunPendulums.push(
    {
      pivotX: 5760,
      pivotY: 4160,
      armLength: 200,
      bobRadius: 40,
      maxAngle: 0.88,
      periodMs: 3900,
      phaseOffsetMs: 0,
    },
    {
      pivotX: 6180,
      pivotY: 3980,
      armLength: 215,
      bobRadius: 42,
      maxAngle: 0.9,
      periodMs: 4100,
      phaseOffsetMs: 1400,
    },
  );
  at(6600, 4250);

  // Courtyard 3: Sunken Prism Oasis — grounded column-supported solid stone temple roof casting real shade!
  at(6880, 4120);
  at(6940, 4120);
  at(6970, 4240);
  at(7250, 4240);
  at(7280, 4120);
  quicksands.push({ x1: 6940, x2: 7280, surfaceY: 4126, bottomY: 4240 });
  platforms.push({ x1: 6940, x2: 7280, y: 3940, thickness: 22, solid: true, style: 'sandstone' });
  solarPrisms.push({
    x: 7460,
    y: 3860,
    minAngle: 1.65,
    maxAngle: 2.42,
    range: 450,
    periodMs: 5200,
    phaseOffsetMs: 700,
  });
  at(7680, 4050);
  dustDevils.push({ minX: 7340, maxX: 7620, y: 4080, speed: 1.12, radius: 44 });
  at(7900, 3950);

  // =========================================================================
  // ACT 3: MONUMENTAL STEPPED PYRAMID OF THE FIRST GARY (x = 7900 .. 11800)
  // Flush masonry weight-triggered Counterweight Elevators + natural Canyon
  // Updrafts & buried sand-drift speed slopes (ZERO floating balconies!).
  // =========================================================================
  // Pyramid Forecourt -> Tier 1 (+115 px vertical stone wall at x = 8320).
  at(8320, 3950);
  at(8321, 3835);
  movingPlatforms.push({
    x1: 8262,
    y1: 3954,
    x2: 8262,
    y2: 3842,
    width: 108,
    travelMs: 1250,
    trigger: 'weight',
    style: 'counterweight',
  });
  updrafts.push({ x: 8150, width: 92, height: 260, style: 'canyon' });
  at(8880, 3835);
  solarPrisms.push({
    x: 8840,
    y: 3570,
    minAngle: 1.72,
    maxAngle: 2.42,
    range: 410,
    periodMs: 5000,
    phaseOffsetMs: 900,
  });

  // Tier 2 (+120 px vertical stone wall at x = 8880): Pendulum & Dust Devil chamber.
  at(8881, 3715);
  movingPlatforms.push({
    x1: 8822,
    y1: 3839,
    x2: 8822,
    y2: 3722,
    width: 108,
    travelMs: 1250,
    trigger: 'weight',
    style: 'counterweight',
  });
  at(9500, 3715);
  sunPendulums.push({
    pivotX: 9200,
    pivotY: 3462,
    armLength: 210,
    bobRadius: 42,
    maxAngle: 0.94,
    periodMs: 3800,
    phaseOffsetMs: 500,
  });
  dustDevils.push({ minX: 9020, maxX: 9380, y: 3690, speed: 1.18, radius: 42 });

  // Tier 3 Double-Step (+120 px at 9500, +120 px at 9780) with flush lifts + Canyon Updraft express!
  at(9501, 3595);
  movingPlatforms.push({
    x1: 9442,
    y1: 3719,
    x2: 9442,
    y2: 3602,
    width: 108,
    travelMs: 1200,
    trigger: 'weight',
    style: 'counterweight',
  });
  at(9780, 3595);
  at(9781, 3475);
  movingPlatforms.push({
    x1: 9722,
    y1: 3599,
    x2: 9722,
    y2: 3482,
    width: 108,
    travelMs: 1200,
    trigger: 'weight',
    style: 'counterweight',
  });
  updrafts.push({ x: 9600, width: 92, height: 260, style: 'canyon' });

  // Tier 4 Sun-Chamber: Recessed Quicksand Moat + grounded stone bridge arch + Solar Prism.
  at(9980, 3475);
  at(10010, 3585);
  at(10190, 3585);
  at(10220, 3475);
  quicksands.push({ x1: 9980, x2: 10220, surfaceY: 3481, bottomY: 3585 });
  at(10440, 3380);
  solarPrisms.push({
    x: 10460,
    y: 3140,
    minAngle: 1.72,
    maxAngle: 2.48,
    range: 450,
    periodMs: 4800,
    phaseOffsetMs: 1400,
  });

  // Tier 5 & 6 Final Grand Pyramid Steps + Shifting Sand approach + Final Pendulum & Crown Prism.
  windZones.push({ x1: 10380, x2: 10720, dir: -1 });
  screeZones.push({ x1: 10240, x2: 10540 });
  at(10530, 3280);
  at(10660, 3280);
  at(10661, 3165);
  movingPlatforms.push({
    x1: 10602,
    y1: 3284,
    x2: 10602,
    y2: 3172,
    width: 108,
    travelMs: 1200,
    trigger: 'weight',
    style: 'counterweight',
  });
  at(11040, 3120);
  at(11180, 3120);
  sunPendulums.push({
    pivotX: 10890,
    pivotY: 2872,
    armLength: 210,
    bobRadius: 42,
    maxAngle: 0.92,
    periodMs: 3800,
    phaseOffsetMs: 1000,
  });
  at(11181, 3005);
  movingPlatforms.push({
    x1: 11122,
    y1: 3124,
    x2: 11122,
    y2: 3012,
    width: 108,
    travelMs: 1200,
    trigger: 'weight',
    style: 'counterweight',
  });
  at(11480, 2865);
  solarPrisms.push({
    x: 11620,
    y: 2500,
    minAngle: 1.72,
    maxAngle: 2.44,
    range: 430,
    periodMs: 4800,
    phaseOffsetMs: 300,
  });

  // Summit Sun-Dial Crown & right boundary wall (5200 -> 2720 = 248 m climb).
  at(11800, 2720);
  at(12120, 2715);
  at(12960, 2705);
  at(12960, 2000);

  return {
    id: MT_MIRAGE_LEVEL.id,
    name: MT_MIRAGE_LEVEL.name,
    subtitle: MT_MIRAGE_LEVEL.subtitle,
    visualTheme: 'desert-mirage',
    defaultLoadout: DEFAULT_MIRAGE_LOADOUT,
    surface,
    start: { x: 0, y: 5170 },
    summitX: 11800,
    sun: { x: 11980, y: 2340 },
    biomes: { alpineX: 3900, ridgeX: 7900, blend: 280 },
    review: { speedSeconds: 180, miracleShrines: 5, maxDeaths: 4 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    storms: [],
    platforms,
    movingPlatforms,
    sunPendulums,
    solarPrisms,
    updrafts,
    dustDevils,
    quicksands,
    screeZones,
    windZones,
    signs: [
      { x: 640, text: 'MIRAGE DUNES', subtitle: 'TAILWIND GUSTS AHEAD', width: 2.7, rotZ: -0.05 },
      { x: 1760, text: 'QUICKSAND SEA', subtitle: 'AQUEDUCT OR CHRONO BRIDGE', width: 2.75, rotZ: 0.04 },
      { x: 2760, text: 'PENDULUM GATE', subtitle: 'UPDRAFT OR FREEZE CLOCK', width: 2.7, rotZ: -0.04 },
      { x: 4060, text: 'SUNKEN TEMPLE', subtitle: 'SHIFTING SAND & DUST SURF', width: 2.8, rotZ: 0.05 },
      { x: 5280, text: 'PENDULUM HALL', subtitle: 'RIDE THE CANYON DRAFT', width: 2.75, rotZ: -0.05 },
      { x: 6780, text: 'PRISM OASIS', subtitle: 'CAST SHADOWS FOR ECLIPSE', width: 2.65, rotZ: 0.04 },
      { x: 8060, text: 'PYRAMID OF GARY I', subtitle: 'COUNTERWEIGHT LIFTS OPEN 24/7', width: 2.8, rotZ: -0.05 },
      { x: 9880, text: 'SUN CHAMBER', subtitle: 'FORM 404-T MANDATORY', width: 2.65, rotZ: 0.05 },
      { x: 11380, text: 'SUN-DIAL CROWN', subtitle: 'HIGH-NOON OVERTIME ZONE', width: 2.65, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 150 },
      { kind: 'hrObelisk', x: 420 },
      { kind: 'crate', x: 560, stumpX: 500 },
      { kind: 'hieroglyphTablet', x: 1620 },
      { kind: 'crackedHourglass', x: 2660 },
      { kind: 'hrObelisk', x: 3820 },
      { kind: 'sphinxMarmot', x: 5160 },
      { kind: 'hieroglyphTablet', x: 6480 },
      { kind: 'crackedHourglass', x: 7800 },
      { kind: 'desertPyramid', x: 8160 },
      { kind: 'hrObelisk', x: 8620 },
      { kind: 'hieroglyphTablet', x: 9660 },
      { kind: 'crackedHourglass', x: 10340 },
      { kind: 'sphinxMarmot', x: 11020 },
      { kind: 'desertPyramid', x: 11720 },
    ],
    midground: {
      towerX: 5600,
      cabinX: 9400,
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
  subtitle: 'Sunken Sun-Temple & Stepped Pyramid of the First Gary',
  posterTheme: 'desert',
  altitudeM: 250,
  meta: '3 Acts · Stepped Pyramid',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_MIRAGE_LOADOUT,
  build: buildMtMirageLevel,
};
