import type {
  BearDef,
  BeehiveDef,
  BoulderZoneDef,
  CaseFileDef,
  ChasmDef,
  FallingTreeDef,
  GoatDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  Pt,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  WindZoneDef,
} from '../level';

/** Single source of truth for Mt. Blunder's 5-Act set-piece anchors, pits, checkpoints, and scenery clear-zones. */
export const blunder = {
  // Act 1: Ranger Apiary & Runaway Honey Barrel
  apiary: {
    standX: 840,
    fenceX: 980,
    shedX: 1335,
  },
  barrel: {
    startX: 1660,
    fenceX: 1830,
    cratesX: 1970,
    pineX: 2150,
    creek: { x1: 2280, x2: 2426, surfaceY: 4350, floorY: 4445 },
    bumperX: 2560,
  },

  // Act 2: Seesaw Crag & Rope Suspension Bridge
  seesaw: {
    pivotX: 3120,
    halfSpan: 110,
    padX: 3205,
  },
  bridge: {
    x1: 3940,
    x2: 4880,
    leftTowerX: 3900,
    rightTowerX: 4920,
    snapTriggerX: 4935,
    leftY: 3940,
    rightY: 3860,
    floorY: 4420,
    spireX: 4420,
    spireHalfW: 50,
    spireTopY: 4080,
    planks: 12,
    goatWakeX: 4120,
  },

  // Act 3: Lumberyard Dominoes & Cedar Log Flume
  lumberyard: {
    craneX: 5815,
    logPileX: 5860,
    cookhouseX: 6210,
  },
  flume: {
    startX: 6640,
    endX: 7960,
    beamX: 7060,
    gapX1: 7440,
    gapX2: 7600,
    gapFloorY: 4270,
    startY: 3900,
    endY: 4240,
    splashPond: { x1: 7965, x2: 8135, surfaceY: 4256, floorY: 4298 },
  },

  // Act 4: Gale Gorge & Condemned Fire Lookout Tower
  lookout: {
    triggerX: 9580,
    braceX: 9820,
    baseX: 9900,
    height: 410,
    gorgeX1: 9920,
    gorgeX2: 10300,
    gorgeFloorY: 4220,
    goatSpawnX: 10180,
  },

  // Act 5: Thunderhead Ridge Stalking Supercell & Summit Weather-Vane
  supercell: {
    startX: 10900,
    endX: 13150,
    vaneX: 13120,
    vaneTriggerX: 13065,
  },

  checkpoints: [2620, 3760, 5100, 6560, 8460, 9560, 10680],

  /** World X spans kept free of background autumn trees/bushes so interactive set-pieces pop cleanly. */
  clearSpans: [
    [760, 1380],   // Apiary Yard & Honey Shed
    [1580, 2600],  // Honey Barrel Chock, Leaning Pine & Creek
    [2980, 3440],  // Seesaw Crag & Goat #1
    [3820, 5020],  // Rope Suspension Bridge & Towers
    [5540, 6380],  // Lumberyard Dominoes, Crane & Cookhouse
    [6520, 8420],  // Cedar Log Flume Trestle & Splashdown
    [9660, 10440], // Condemned Fire Lookout & Gorge
    [12980, 13440], // Summit Weather-Vane & Crown
  ] as readonly (readonly [number, number])[],
} as const;

const SPRINT_TARGETS: SprintTargets = {
  seed: 2002,
  bronzeSeconds: 132,
  silverSeconds: 105,
  goldSeconds: 82,
  deitySeconds: 62,
  splits: [
    { label: 'Rope Bridge', x: 3900 },
    { label: 'Log Flume', x: 6560 },
    { label: 'Fire Lookout', x: 9620 },
    { label: 'Thunderhead Ridge', x: 10900 },
  ],
};

const CHAPTER = { intro: '002A', ending: '002B', handoff: 18.72 } as const;

const CASE_FILE: CaseFileDef = {
  code: 'CASE #002 · PROBATION EXTENDED',
  brief: 'Gary wandered into a condemned autumn timber reserve of apiary bears, barrel hills, a snapping rope bridge, a runaway log flume, a creaking fire lookout, and a stalking thunderhead. Turn timber, wildlife, and lightning against each other.',
  epilogue: 'Case closed. Gary barrel-rolled an orchard, crossed a snapping rope bridge, surfed a log flume, bridged a gorge with a fire lookout, and rode a thunderbolt to the sun. Heaven HR has approved hazard pay.',
  garyQuote: 'bigger sun!! free bridges!!',
  hazards: ['Bees', 'Goats', 'Log Flume', 'Supercell'],
  loadLines: [
    'Bribing the apiary bees…',
    'Loosening the honey barrel chock…',
    'Fraying the suspension bridge…',
    'Charging Thunderhead Ridge…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 520, z: -2.1, facing: 1, beanie: true, gag: 'honeyHeist' },
  { x: 6560, z: -2.2, facing: 1, beanie: true, gag: 'sled' },
  { x: 13480, z: -1.8, facing: 1, beanie: true, gag: 'staticSummit' },
];

/** Concise Heaven HR intro memos for Mt. Blunder's wildlife, contraptions, and storm mechanics. */
const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtb-bees',
    title: 'Ranger Apiary!',
    desktop: 'Drop **{boulder}{boulderMouse}** on the hive or **Gust** the swarm onto the bear!',
    touch: 'Tap **Boulder** on the hive or **Gust** the swarm onto the bear!',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 480, maxX: 1120 },
    complete: { kind: 'pastX', x: 1080 },
  },
  {
    id: 'mtb-barrel',
    title: 'Runaway Barrel!',
    desktop: 'Smash the leaning pine with **{boulder}{boulderMouse}**, vault it with **{earth}**, or **Gust** back to brake!',
    touch: 'Smash the leaning pine with **Boulder**, vault it with **Earth**, or **Gust** back to brake!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 1500, maxX: 2220 },
    complete: { kind: 'pastX', x: 2200 },
  },
  {
    id: 'mtb-goats',
    title: 'Seesaw & Cliff Goats!',
    desktop: 'Drop **{boulder}{boulderMouse}** on the striped seesaw pad to launch the goat — or block charges with **{earth}**!',
    touch: 'Tap **Boulder** on the striped seesaw pad to launch the goat — or block charges with **Earth**!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 2880, maxX: 3440 },
    complete: { kind: 'pastX', x: 3420 },
  },
  {
    id: 'mtb-bridge',
    title: 'Snapping Rope Bridge!',
    desktop: 'Block the Bridge King with **{earth}** on the stone spire — or cut the planks under him with **{boulder}{boulderMouse}**!',
    touch: 'Block the Bridge King with **Earth** on the stone spire — or cut the planks under him with **Boulder**!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 3820, maxX: 4520 },
    complete: { kind: 'pastX', x: 4500 },
  },
  {
    id: 'mtb-flume',
    title: 'Cedar Log Flume!',
    desktop: 'Smash the striped beam with **{boulder}{boulderMouse}**, prop the broken chute with **{earth}**, and **Gust** over the bear!',
    touch: 'Smash the striped beam with **Boulder**, prop the broken chute with **Earth**, and **Gust** over the bear!',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 6520, maxX: 7360 },
    complete: { kind: 'pastX', x: 7340 },
  },
  {
    id: 'mtb-lookout',
    title: 'Condemned Lookout!',
    desktop: '**Gust right** or drop **{boulder}{boulderMouse}** on the striped brace to tip the tower across the gorge!',
    touch: '**Gust right** or tap **Boulder** on the striped brace to tip the tower across the gorge!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 9540, maxX: 10120 },
    complete: { kind: 'pastX', x: 10100 },
  },
  {
    id: 'mtb-lightning',
    title: 'Stalking Supercell!',
    desktop: 'Plant **{earth}** inside the target ring to catch the bolt, stun the storm, and arc lightning into trees!',
    touch: 'Tap **Earth** inside the target ring to catch the bolt, stun the storm, and arc lightning into trees!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 10860, maxX: 11640 },
    complete: { kind: 'pastX', x: 11600 },
  },
];

export function buildMtBlunderLevel(): LevelDef {
  const surface: Pt[] = [];
  const at = (nx: number, ny: number) => {
    surface.push({ x: nx, y: ny });
  };

  const bears: BearDef[] = [];
  const chasms: ChasmDef[] = [];
  const boulderZones: BoulderZoneDef[] = [];
  const storms: StormDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const fallingTrees: FallingTreeDef[] = [];
  const windZones: WindZoneDef[] = [];

  // =========================================================================
  // ACT 1: RANGER APIARY & RUNAWAY HONEY BARREL (x = 0 .. 2650)
  // =========================================================================
  at(-400, 3600);
  at(-400, 4400);
  at(300, 4400);

  // 1A) Ranger Apiary Yard: Beehive #1 -> Fence -> Bear #1 -> Honey Shed.
  at(520, 4310);
  at(760, 4270);
  at(1440, 4260);
  beehives.push({ x: 860 });
  bears.push({ minX: 1090, maxX: 1240, y: 4245 });

  // 1B) Orchard Crest -> Runaway Honey Barrel Plunge -> Natural Sloped Forest Creek -> CP1.
  at(1640, 4170);
  at(1720, 4170);
  at(2060, 4255);
  at(2250, 4308);
  at(2280, 4322);
  // Sloped U-shaped mountain creek gully (above mountain base, never a deep rectangular basement shaft!)
  at(2308, 4412);
  at(2332, 4445);
  at(2378, 4445);
  at(2402, 4412);
  at(2426, 4340);
  at(2660, 4340);

  // =========================================================================
  // ACT 2: SEESAW CRAG & ROPE SUSPENSION BRIDGE (x = 2650 .. 5250)
  // =========================================================================
  // 2A) Seesaw Crag: solid walkable shelf -> Seesaw (3120) -> Goat #1 (3330).
  at(2940, 4220);
  at(3480, 4130);
  goats.push({ x: 3330, minX: 3230, maxX: 3420, facing: -1 });
  at(3780, 3980);
  at(3940, 3940);

  // 2B) Rope Suspension Bridge Canyon (3940..4880) with mid-canyon Earth spire at x = 4420.
  at(3940, 4420);
  at(4340, 4420);
  at(4370, 4080);
  at(4470, 4080);
  at(4500, 4420);
  at(4880, 4420);
  at(4880, 3860);
  at(5220, 3850);
  // Bridge King Goat #2 patrols the far half of the bridge (supported by BlunderRun planks).
  goats.push({ x: 4680, minX: 4320, maxX: 4830, facing: -1 });
  windZones.push({ x1: 3960, x2: 4860, dir: -1 });

  // =========================================================================
  // ACT 3: LUMBERYARD DOMINOES & CEDAR LOG FLUME (x = 5250 .. 8300)
  // =========================================================================
  // 3A) Timber Mill: Falling Tree #1 -> Beehive Crane #2 + Log Pile -> Bear #2 -> Cookhouse -> Saw-Pit Chasm.
  at(5460, 3940);
  at(6380, 3920);
  fallingTrees.push({ x: 5560, height: 245, leanDir: -1, triggerOnApproach: true });
  beehives.push({ x: 5800 });
  bears.push({ minX: 5950, maxX: 6080, y: 3910 });
  chasms.push({ x1: 6380, x2: 6520, topY: 3920, floorY: 4240 });
  at(6380, 4240);
  at(6520, 4240);
  at(6520, 3920);
  at(6590, 3920);

  // 3B) Cedar Log Flume: elevated wooden water trough riding on trestle stilts above sloped creek gully + carved splashdown millpond!
  at(6640, 3915);
  at(6740, 3965);
  at(7430, 4152);
  at(7465, 4245);
  at(7495, 4270);
  at(7545, 4270);
  at(7575, 4248);
  at(7610, 4195);
  at(7920, 4260);
  at(7965, 4252);
  at(7995, 4296);
  at(8085, 4298);
  at(8125, 4252);
  at(8155, 4236);
  at(8520, 4230);
  beehives.push({ x: 8180 });
  bears.push({ minX: 8300, maxX: 8420, y: 4220 });

  // =========================================================================
  // ACT 4: GALE GORGE & CONDEMNED FIRE LOOKOUT (x = 8520 .. 10800)
  // =========================================================================
  // 4A) Gale Rockfall: Headwind #2 + finite wind-accelerated boulders (flat Lookout mesa 9560..9920 fits full collapsed tower!).
  at(8860, 4050);
  at(9220, 3850);
  at(9560, 3680);
  windZones.push({ x1: 8540, x2: 9480, dir: -1 });
  boulderZones.push({
    fromX: 8580,
    toX: 9440,
    spawn: { x: 9520, y: 3620 },
    minGapMs: 4800,
    maxGapMs: 6200,
    maxSpawns: 3,
  });

  // 4B) Condemned Fire Lookout Tower (9900) tipping across Lookout Gorge (9920..10300).
  at(9920, 3680);
  at(9920, 4220);
  at(10300, 4220);
  at(10300, 3660);
  at(10800, 3500);
  // Goat #3 waits on the far ridge past the gorge (and charges onto the fallen lookout roof).
  goats.push({ x: 10440, minX: 10340, maxX: 10540, facing: -1 });

  // =========================================================================
  // ACT 5: THUNDERHEAD RIDGE — STALKING SUPERCELL & WEATHER-VANE (x = 10800 .. 13400)
  // =========================================================================
  // 5A) Lightning-Rod Leapfrog: Storm Crag shelf (Storm #1 + Goat #4 + Falling Tree #2).
  at(11180, 3330);
  at(11580, 3300);
  storms.push({ x: 11260 });
  goats.push({ x: 11405, minX: 11350, maxX: 11460, facing: -1 });
  fallingTrees.push({ x: 11505, height: 225, leanDir: -1, triggerOnApproach: false });

  // 5B) Tailwind Crag (walkable 25 deg climb) + Storm #2 + Falling Tree #3 on flat Final Break shelf beside Final Chasm.
  at(11920, 3140);
  at(12260, 2980);
  windZones.push({ x1: 11850, x2: 12200, dir: 1 });
  at(12500, 2970);
  storms.push({ x: 12320 });
  fallingTrees.push({ x: 12468, height: 275, leanDir: 1, triggerOnApproach: false });
  chasms.push({ x1: 12500, x2: 12720, topY: 2970, floorY: 3350 });
  at(12500, 3350);
  at(12720, 3350);
  at(12720, 2970);

  // 5C) Summit Weather-Vane Launch -> Summit Crown (183 m climb).
  at(13060, 2790);
  at(13400, 2600);
  at(13800, 2595);
  at(14600, 2585);
  at(14600, 1860);

  return {
    id: MT_BLUNDER_LEVEL.id,
    name: MT_BLUNDER_LEVEL.name,
    subtitle: MT_BLUNDER_LEVEL.subtitle,
    chapter: CHAPTER,
    hasStoryCamp: true,
    hasDynamicCamp: true,
    blunder: true,
    visualTheme: 'autumn-storm',
    surface,
    start: { x: 0, y: 4370 },
    summitX: 13400,
    sun: { x: 13580, y: 2220 },
    biomes: { alpineX: 3800, ridgeX: 10600, blend: 300 },
    review: { speedSeconds: 155, miracleShrines: 4, maxDeaths: 3 },
    ponds: [],
    bears,
    chasms,
    boulderZones,
    storms,
    fallingTrees,
    goats,
    beehives,
    iceZones: [],
    windZones,
    platforms: [],
    signs: [
      { x: 640, text: 'RANGER APIARY', subtitle: 'BEES HATE BEARS', clawed: true, width: 2.7, rotZ: 0.04 },
      { x: 1520, text: 'CIDER HILL', subtitle: 'BRAKE OR RAMP THE BARREL', width: 2.8, rotZ: -0.04 },
      { x: 2960, text: 'SEESAW CRAG', subtitle: 'BOULDER THE STRIPED PAD', width: 2.8, rotZ: 0.04 },
      { x: 3820, text: 'ROPE BRIDGE', subtitle: 'MIND THE BRIDGE KING', width: 2.75, rotZ: -0.05 },
      { x: 5400, text: 'TIMBER MILL', subtitle: 'FLIP THE PINE OR LOGS', width: 2.75, rotZ: 0.04 },
      { x: 6535, text: 'CEDAR FLUME', subtitle: 'SMASH BEAM & PROP GAP', width: 2.8, rotZ: -0.04 },
      { x: 8540, text: 'GALE ROCKFALL', subtitle: 'WINDBREAK + WALL', width: 2.65, rotZ: 0.04 },
      { x: 9515, text: 'FIRE LOOKOUT', subtitle: 'TIP RIGHT ACROSS GORGE', width: 2.8, rotZ: -0.04 },
      { x: 10820, text: 'THUNDERHEAD RIDGE', subtitle: 'PLANT LIGHTNING RODS', snowy: true, width: 2.85, rotZ: 0.05 },
      { x: 12285, text: 'FINAL BREAK', subtitle: 'ARC BOLT OR RIDE WIND', snowy: true, width: 2.75, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 145 },
      { kind: 'cairn', x: 2720, tone: 0x8a7e78 },
      { kind: 'bentSign', x: 3640 },
      { kind: 'cairn', x: 5260, tone: 0x8a7e78 },
      { kind: 'oldShrine', x: 8480 },
      { kind: 'cairn', x: 9430, tone: 0x9aa4b2 },
      { kind: 'singedGear', x: 10720 },
      { kind: 'cairn', x: 11800, tone: 0xa2acb8 },
      { kind: 'cairn', x: 13260, tone: 0xa8b2c2 },
    ],
    midground: {
      waterfallX: 3560,
      cableCar: { x1: 5250, x2: 8400 },
      cabinX: 5150,
      towerX: 11250,
    },
    tutorialSteps: INTRO_MEMOS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
    sprint: SPRINT_TARGETS,
  };
}

export const MT_BLUNDER_LEVEL: LevelEntry = {
  id: 'mt-blunder',
  name: 'Mt. Blunder',
  subtitle: 'A wild autumn timber reserve of apiary bears, runaway honey barrels, snapping rope bridges, log flumes, and a stalking thunderhead.',
  posterTheme: 'storm',
  altitudeM: 183,
  meta: 'Autumn Timber · Set-Piece Chaos',
  danger: 3,
  caseFile: CASE_FILE,
  chapter: CHAPTER,
  hasStoryCamp: true,
  hasDynamicCamp: true,
  sprint: SPRINT_TARGETS,
  build: buildMtBlunderLevel,
};
