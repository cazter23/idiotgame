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
  bronzeSeconds: 102,
  silverSeconds: 80,
  goldSeconds: 62,
  deitySeconds: 46,
  splits: [
    { label: 'Dune Sea', x: 3500 },
    { label: 'Sun Temple', x: 7500 },
    { label: 'Pyramid Ascent', x: 9800 },
    { label: 'Sun-Dial Crown', x: 11520 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #005 · SANDS OF OVERTIME',
  brief: 'Gary read a brochure claiming ancient desert builders reached the sun via a great stepped pyramid. Ride tailwind dunes, freeze rotating temple stone to carve dynamic shade and launch ramps, and time giant sun-dial pendulums to skip whole pyramid tiers.',
  epilogue: 'Case closed. Gary scaled the diagonal faces of the Pyramid of the First Gary, called the hieroglyphs of earlier mortals hugging bears "inspirational," and spotted a golden staircase in the clouds above. Escalated to Executive Management.',
  garyQuote: 'ooh giant sun clock!!',
  hazards: ['Pendulums', 'Rotating Stone', 'Solar Prisms', 'Dust Devils'],
  loadLines: [
    'Rewinding ancient HR paperwork…',
    'Balancing rotating temple stonework…',
    'Polishing the sweeping solar prisms…',
    'Calibrating Form 404-T Chrono Bubbles…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 560, z: -2.15, facing: 1, beanie: true, gag: 'sunHat' },
  { x: 6420, z: -2.2, facing: 1, beanie: false, gag: 'sandCastle' },
  { x: 11640, z: -1.85, facing: 1, beanie: true, gag: 'obeliskCheer' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtm-dust-dune',
    title: 'Dune Tailwinds & Dust Surf',
    desktop: 'Follow the desert tailwind! **Gust** Gary forward into a **Dust Devil** for a **Dust Surf** launch over the low quicksand.',
    touch: 'Follow the tailwind! Swipe **Gust** forward into a **Dust Devil** for a **Dust Surf** over the low quicksand.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 880, maxX: 1800 },
    complete: { kind: 'pastX', x: 1780 },
  },
  {
    id: 'mtm-rotating-stone',
    title: 'Rotating Temple Stone',
    desktop: 'Freeze rotating stonework with **{chrono}{chronoMouse}** to lock a ramp or cast **Eclipse** shade — or ride its rising edge!',
    touch: 'Tap **Chrono** on rotating stonework to lock a ramp or cast **Eclipse** shade — or ride its rising edge!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 3720, maxX: 4460 },
    complete: { kind: 'power', power: 'chrono' },
  },
  {
    id: 'mtm-pendulum',
    title: 'Giant Pendulum Arcs',
    desktop: 'Freeze a **Sun-Dial Pendulum** with **{chrono}** for **Chrono Step**, or release Gary from a swing with **Gust** to soar across tiers!',
    touch: 'Freeze a **Pendulum** with **Chrono**, or swipe **Gust** mid-swing to launch across pyramid tiers!',
    highlight: 'chrono',
    trigger: { kind: 'range', minX: 5720, maxX: 6480 },
    complete: { kind: 'pastX', x: 6460 },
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
  // BEAT 1: DUNE SEA (x = 0 .. 3520)
  // Smooth golden crests + helpful tailwinds + Dust Devil forward exit +
  // meaningful high/low altitude choice over a single buried-treasure pit!
  // =========================================================================
  surface.push({ x: -400, y: 4460 });
  at(-400, 5160);
  at(540, 5160);

  // Rolling tailwind dunes feeding straight into Dust Devil #1.
  windZones.push({ x1: 520, x2: 2640, dir: 1 });
  at(920, 5040);
  at(1240, 5110);
  at(1640, 4985);
  at(1940, 5060);
  dustDevils.push({ minX: 1200, maxX: 1580, y: 5055, speed: 1.0, radius: 44 });

  // Altitude Decision: Low route = Buried Treasure Quicksand #1; High route = Sandstone Aqueduct!
  at(1980, 5190);
  at(2360, 5190);
  at(2400, 5060);
  quicksands.push({ x1: 1940, x2: 2400, surfaceY: 5075, bottomY: 5190 });
  platforms.push({ x1: 1920, x2: 2420, y: 4935, style: 'sandstone' });

  // Open Dune Prism intro: clear sightline before the Sun Temple gates.
  at(2860, 4920);
  at(3280, 4820);
  at(3520, 4740);
  solarPrisms.push({
    x: 3060,
    y: 4620,
    minAngle: 1.72,
    maxAngle: 2.46,
    range: 420,
    periodMs: 5400,
    phaseOffsetMs: 400,
  });

  // =========================================================================
  // BEAT 2: SUN TEMPLE (x = 3520 .. 7520)
  // Contrasting high/low arches, safe rotating stone intro, dynamic rotating
  // shade + ramp over a prism, and an enlarged traversal Sun-Dial Pendulum!
  // =========================================================================
  // 1) Rotating Temple Stone Intro over completely safe open temple floor.
  at(3760, 4725);
  at(4460, 4715);
  rotatingSlabs.push({
    pivotX: 4060,
    pivotY: 4615,
    length: 270,
    mode: 'seesaw',
    maxAngle: 0.44,
    periodMs: 5600,
    phaseOffsetMs: 0,
  });

  // 2) Dual-Purpose Rotating Slab + Solar Prism #2:
  //    Rotating Slab #2 simultaneously blocks Prism #2's beam AND acts as a launch ramp
  //    onto the High Sun Arch, while the lower floor stays open and traversable at all angles!
  at(4720, 4640);
  at(5560, 4610);
  rotatingSlabs.push({
    pivotX: 5020,
    pivotY: 4480,
    length: 290,
    mode: 'seesaw',
    maxAngle: 0.52,
    periodMs: 6000,
    phaseOffsetMs: 900,
  });
  solarPrisms.push({
    x: 5340,
    y: 4230,
    minAngle: 1.76,
    maxAngle: 2.48,
    range: 480,
    periodMs: 5400,
    phaseOffsetMs: 1200,
  });
  platforms.push({ x1: 5220, x2: 5640, y: 4385, thickness: 20, solid: true, style: 'sandstone' });

  // 3) Grand Traversal Pendulum Hall over purposeful sunken sand moat (#2).
  at(5920, 4565);
  at(5960, 4690);
  at(6280, 4690);
  at(6320, 4555);
  quicksands.push({ x1: 5920, x2: 6320, surfaceY: 4575, bottomY: 4690 });
  sunPendulums.push({
    pivotX: 6120,
    pivotY: 4235,
    armLength: 270,
    bobRadius: 44,
    maxAngle: 0.96,
    periodMs: 4400,
    phaseOffsetMs: 600,
  });

  // 4) Shaded Temple Archway + Prism #3 + Dust Devil Express onto the Great Pyramid Base!
  at(6960, 4490);
  at(7520, 4340);
  platforms.push({ x1: 6560, x2: 6860, y: 4290, thickness: 22, solid: true, style: 'sandstone' });
  solarPrisms.push({
    x: 6960,
    y: 4160,
    minAngle: 1.78,
    maxAngle: 2.48,
    range: 460,
    periodMs: 5200,
    phaseOffsetMs: 700,
  });
  dustDevils.push({ minX: 7040, maxX: 7380, y: 4425, speed: 1.1, radius: 44 });

  // =========================================================================
  // BEAT 3: THE GREAT PYRAMID (x = 7520 .. 11520)
  // Iconic long climbable diagonal exterior faces broken by broad stepped
  // recovery shelves, a tier-skipping giant pendulum, rotating ramp/shield,
  // and ONE optional counterweight lift callback — ZERO mandatory elevator walls!
  // =========================================================================
  // Tier 1: Long Diagonal Exterior Face (7520 -> 8580, 22 deg golden slope) + Rotating Launch Ramp #3.
  at(8580, 3890);
  screeZones.push({ x1: 7660, x2: 8040 });
  rotatingSlabs.push({
    pivotX: 8160,
    pivotY: 3985,
    length: 280,
    mode: 'seesaw',
    maxAngle: 0.45,
    periodMs: 5400,
    phaseOffsetMs: 1400,
  });

  // Broad Stepped Recovery Shelf + Optional Counterweight Lift Callback (never blocks the diagonal climb!)
  at(8920, 3875);
  movingPlatforms.push({
    x1: 8740,
    y1: 3886,
    x2: 8740,
    y2: 3695,
    width: 108,
    travelMs: 1300,
    trigger: 'weight',
    style: 'counterweight',
  });
  // High optional pyramid shortcut shelf reachable from Rotating Ramp #3 or Optional Lift.
  platforms.push({ x1: 8820, x2: 9160, y: 3685, style: 'sandstone' });

  // Tier 2: Diagonal Face + Giant Tier-Skipping Pendulum #2!
  at(9540, 3600);
  at(9840, 3585);
  sunPendulums.push({
    pivotX: 9380,
    pivotY: 3290,
    armLength: 265,
    bobRadius: 44,
    maxAngle: 0.96,
    periodMs: 4200,
    phaseOffsetMs: 500,
  });
  updrafts.push({ x: 9680, width: 96, height: 310, style: 'canyon' });

  // Tier 3: Wide Exposed Grand Pyramid Ascent + Continuous Rotating Stone Shield #4 + Solar Prism #4 & #5!
  at(10560, 3160);
  rotatingSlabs.push({
    pivotX: 10200,
    pivotY: 3250,
    length: 270,
    mode: 'continuous',
    dir: -1,
    periodMs: 7400,
    phaseOffsetMs: 400,
  });
  solarPrisms.push({
    x: 10540,
    y: 2860,
    minAngle: 1.76,
    maxAngle: 2.48,
    range: 490,
    periodMs: 5000,
    phaseOffsetMs: 1100,
  });

  // Final Exposed Pyramid Face + Dramatic Crown Solar Sweep + High Line Canyon Updraft to Summit Crown!
  at(11080, 2865);
  at(11520, 2660); // Summit Sun-Dial Crown (5160 -> 2660 = 250 m climb!)
  updrafts.push({ x: 10940, width: 96, height: 320, style: 'canyon' });
  solarPrisms.push({
    x: 11380,
    y: 2440,
    minAngle: 1.74,
    maxAngle: 2.46,
    range: 460,
    periodMs: 4800,
    phaseOffsetMs: 300,
  });

  // Summit terrace & right boundary wall.
  at(11840, 2655);
  at(12680, 2645);
  at(12680, 1940);

  return {
    id: MT_MIRAGE_LEVEL.id,
    name: MT_MIRAGE_LEVEL.name,
    subtitle: MT_MIRAGE_LEVEL.subtitle,
    visualTheme: 'desert-mirage',
    defaultLoadout: DEFAULT_MIRAGE_LOADOUT,
    surface,
    start: { x: 0, y: 5130 },
    summitX: 11520,
    sun: { x: 11700, y: 2280 },
    biomes: { alpineX: 3520, ridgeX: 7520, blend: 280 },
    review: { speedSeconds: 150, miracleShrines: 5, maxDeaths: 3 },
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
      { x: 640, text: 'DUNE SEA', subtitle: 'RIDE THE TAILWIND', width: 2.65, rotZ: -0.05 },
      { x: 1840, text: 'HIGH AQUEDUCT', subtitle: 'OR TREASURE BELOW', width: 2.7, rotZ: 0.04 },
      { x: 3680, text: 'SUN TEMPLE', subtitle: 'ROTATING STONEWORK', width: 2.7, rotZ: -0.04 },
      { x: 4720, text: 'ECLIPSE COURT', subtitle: 'LOCK SHADE WITH CHRONO', width: 2.75, rotZ: 0.05 },
      { x: 5840, text: 'PENDULUM HALL', subtitle: 'SWING OR CHRONO STEP', width: 2.7, rotZ: -0.05 },
      { x: 7620, text: 'GREAT PYRAMID', subtitle: 'CLIMB OR LAUNCH TIERS', width: 2.75, rotZ: 0.04 },
      { x: 10840, text: 'SUN-DIAL CROWN', subtitle: 'FINAL SOLAR SWEEP', width: 2.65, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 150 },
      { kind: 'hrObelisk', x: 380 },
      { kind: 'crate', x: 485, stumpX: 435 },
      { kind: 'hieroglyphTablet', x: 2560 },
      { kind: 'crackedHourglass', x: 3440 },
      { kind: 'hrObelisk', x: 4540 },
      { kind: 'sphinxMarmot', x: 5720 },
      { kind: 'hieroglyphTablet', x: 6460 },
      { kind: 'crackedHourglass', x: 7440 },
      { kind: 'desertPyramid', x: 7780 },
      { kind: 'hrObelisk', x: 8820 },
      { kind: 'hieroglyphTablet', x: 9780 },
      { kind: 'crackedHourglass', x: 10720 },
      { kind: 'sphinxMarmot', x: 11180 },
      { kind: 'desertPyramid', x: 11440 },
    ],
    midground: {
      towerX: 5600,
      cabinX: 9200,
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
  subtitle: 'A sunlit desert temple and grand diagonal pyramid of rotating stone, giant pendulums, and sweeping solar beams.',
  posterTheme: 'desert',
  altitudeM: 250,
  meta: 'Time & Geometry · Great Pyramid',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_MIRAGE_LOADOUT,
  build: buildMtMirageLevel,
};
