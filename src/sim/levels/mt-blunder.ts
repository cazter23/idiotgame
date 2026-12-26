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
  PlatformDef,
  Pt,
  ScreeZoneDef,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  WindZoneDef,
} from '../level';

const SPRINT_TARGETS: SprintTargets = {
  seed: 2002,
  bronzeSeconds: 108,
  silverSeconds: 84,
  goldSeconds: 66,
  deitySeconds: 50,
  splits: [
    { label: 'Wildlife Reserve', x: 3200 },
    { label: 'Timber Valley', x: 6400 },
    { label: 'Thunderhead Ridge', x: 9600 },
    { label: 'Summit Break', x: 10760 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #002 · PROBATION EXTENDED',
  brief: 'Gary wandered into a chaotic autumn wildlife reserve of bees, stubborn goats, notched falling trees, and isolated thunderheads. Turn wildlife and falling timber against each other — or turn a charging goat into an uphill express launch.',
  epilogue: 'Case closed. Gary befriended a dizzy goat, rode a tipping pine tree across the ridge, and is now asking where to buy skis. Heaven HR has pre-approved your overtime.',
  garyQuote: 'bigger sun!! free bridges!!',
  hazards: ['Bees', 'Goats', 'Falling Trees', 'Storms'],
  loadLines: [
    'Bribing the bees…',
    'Notching the autumn pines…',
    'Negotiating with the goat…',
    'Charging Thunderhead Ridge…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 600, z: -2.1, facing: 1, beanie: true, gag: 'honeyHeist' },
  { x: 4320, z: -2.2, facing: 1, beanie: true, gag: 'sled' },
  { x: 10840, z: -1.8, facing: 1, beanie: true, gag: 'staticSummit' },
];

/** Concise Heaven HR intro memos for Mt. Blunder's chain-reaction ecosystem. */
const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtb-bees',
    title: 'Bee Sabotage',
    desktop: '**Gust a bee swarm** into a bear ahead — or drop **{boulder}{boulderMouse}** on the hive early.',
    touch: '**Gust a bee swarm** into a bear ahead — or tap **Boulder** on the hive early.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 480, maxX: 1120 },
    complete: { kind: 'pastX', x: 1080 },
  },
  {
    id: 'mtb-goats',
    title: 'Goats & Falling Trees',
    desktop: 'Block goats with **{earth}**, redirect charges with **Gust**, or fell weakened **trees** onto threats ahead.',
    touch: 'Block goats with **Earth**, redirect with **Gust**, or fell weakened **trees** onto threats ahead.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 1760, maxX: 2560 },
    complete: { kind: 'pastX', x: 2520 },
  },
  {
    id: 'mtb-lightning',
    title: 'Thunderhead Conductors',
    desktop: 'Plant **{earth}** as a lightning rod to zap nearby beasts — or let a bolt drop a weakened tree across a gap!',
    touch: 'Tap **Earth** as a lightning rod to zap beasts — or let lightning drop a weakened tree across a gap!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 7580, maxX: 8360 },
    complete: { kind: 'pastX', x: 8320 },
  },
];

export function buildMtBlunderLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 4120;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const bears: BearDef[] = [];
  const chasms: ChasmDef[] = [];
  const boulderZones: BoulderZoneDef[] = [];
  const storms: StormDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const fallingTrees: FallingTreeDef[] = [];
  const screeZones: ScreeZoneDef[] = [];
  const windZones: WindZoneDef[] = [];
  const platforms: PlatformDef[] = [];

  // =========================================================================
  // BEAT 1: WILDLIFE RESERVE (x = 0 .. 3220)
  // Irregular rolling autumn hills with clean sightlines for actor-to-actor chains.
  // =========================================================================
  surface.push({ x: -400, y: 3420 });
  at(-400, 4120);
  at(360, 4120);

  // 1) Bee Diversion into Bear (flat meadow shelf so sky boulders land cleanly without rolling back).
  at(740, 3925);
  at(1060, 3920);
  at(1480, 3905);
  beehives.push({ x: 920 });
  bears.push({ minX: 1180, maxX: 1380, y: 3890 });

  // Breathing stretch over a rolling knoll.
  at(1840, 3775);
  at(2060, 3765);

  // 2) Goat + Weakened Tree + Bear chain: changing one affects the next!
  //    - Redirect goat uphill -> launches Gary onto the upper ridge OR rams Tree 1 onto Bear 2.
  //    - Fell Tree 1 with Boulder or Gust -> knocks Bear 2 out AND creates a bridge/ramp!
  at(2460, 3745);
  at(2920, 3695);
  at(3220, 3580);
  goats.push({ x: 2190, minX: 2100, maxX: 2270, facing: -1 });
  fallingTrees.push({ x: 2480, height: 235, leanDir: 1, triggerOnApproach: false });
  bears.push({ minX: 2650, maxX: 2830, y: 3705 });

  // =========================================================================
  // BEAT 2: THE WOODED VALLEY (x = 3220 .. 7480)
  // One dramatic plunge into a wooded floor + broad sweeping recovery climb!
  // High launch off the valley crest / Tipping Trunk #2 carries across much of the valley;
  // missed launches feed naturally into the wooded forest floor with timber shelter.
  // =========================================================================
  // Valley crest + Tipping Trunk #2 (rising seesaw end launches Gary high over the valley!).
  at(3400, 3560);
  fallingTrees.push({ x: 3350, height: 220, leanDir: 1, triggerOnApproach: true });

  // Long dramatic plunge down into the wooded floor (3560 -> 4010 = +450 px plunge!).
  at(3880, 3810);
  at(4320, 4010);
  at(4760, 4010); // Broad wooded valley floor

  // Sweeping recovery climb with fallen timber shelter & Mt. Blunder's ONE finite rockfall sequence.
  at(5160, 3920);
  at(5560, 3770);
  at(6140, 3510);
  // Natural timber shelter canopy over the lower forest track (blocks rocks, open high route above!).
  platforms.push({ x1: 5260, x2: 5600, y: 3695, thickness: 18, solid: true, style: 'wood' });
  fallingTrees.push({ x: 4860, height: 225, leanDir: 1, triggerOnApproach: true });
  screeZones.push({ x1: 5420, x2: 5980 });
  boulderZones.push({
    fromX: 5080,
    toX: 6040,
    spawn: { x: 6100, y: 3460 },
    minGapMs: 4200,
    maxGapMs: 5800,
    maxSpawns: 4,
  });

  // Forest Climb Chain: Beehive #2 + Goat #2 on the sweeping climb out of the valley.
  at(6560, 3320);
  at(7040, 3145);
  at(7480, 2970);
  beehives.push({ x: 6520 });
  goats.push({ x: 6860, minX: 6780, maxX: 6960, facing: -1 });

  // =========================================================================
  // BEAT 3: THUNDERHEAD RIDGE (x = 7480 .. 10760)
  // Exposed broken ridges, isolated local squalls, lightning conductors,
  // and a causal climax: redirect a strike to drop Tree #5 across the final break!
  // =========================================================================
  // 1) Lightning Rod Showcase: Storm #1 + Bear #3 with a local wind squall.
  at(7880, 2810);
  at(8360, 2790);
  windZones.push({ x1: 7720, x2: 8320, dir: -1 });
  storms.push({ x: 8000 });
  bears.push({ minX: 8110, maxX: 8290, y: 2775 });

  // Breathing stretch climbing toward the upper crags.
  at(8680, 2655);

  // 2) Storm + Goat + Weakened Tree combo: multiple player-directed chain outcomes!
  at(9160, 2510);
  at(9580, 2360);
  windZones.push({ x1: 9120, x2: 9560, dir: -1 });
  storms.push({ x: 8960 });
  goats.push({ x: 9150, minX: 9070, maxX: 9240, facing: -1 });
  fallingTrees.push({ x: 9320, height: 225, leanDir: -1, triggerOnApproach: false });

  // 3) Causal Climax: Storm #3 + Weakened Tree #5 beside the final ridge chasm!
  //    Redirect lightning with an Earth rod (or drop a Boulder / Gust) to drop Tree #5 across the chasm —
  //    or take a clean aerial launch directly over the break to the Summit Crown!
  at(9880, 2230);
  at(10072, 2220);
  storms.push({ x: 9890 });
  fallingTrees.push({ x: 10040, height: 275, leanDir: 1, triggerOnApproach: false });
  chasms.push({ x1: 10072, x2: 10280, topY: 2220, floorY: 2560 });
  at(10072, 2560);
  at(10280, 2560);
  at(10280, 2220);

  // Clean approach to Summit Crown (zero stacked summit timers!).
  at(10540, 2150);
  at(10760, 2120);
  at(11060, 2115);
  at(11960, 2105);
  at(11960, 1420);

  return {
    id: MT_BLUNDER_LEVEL.id,
    name: MT_BLUNDER_LEVEL.name,
    subtitle: MT_BLUNDER_LEVEL.subtitle,
    visualTheme: 'autumn-storm',
    surface,
    start: { x: 0, y: 4090 },
    summitX: 10760,
    sun: { x: 10940, y: 1740 },
    biomes: { alpineX: 3300, ridgeX: 7400, blend: 280 },
    review: { speedSeconds: 150, miracleShrines: 5, maxDeaths: 3 },
    ponds: [],
    bears,
    chasms,
    boulderZones,
    storms,
    fallingTrees,
    goats,
    beehives,
    iceZones: [],
    screeZones,
    windZones,
    platforms,
    signs: [
      { x: 685, text: 'WILDLIFE RESERVE', subtitle: 'BEES HATE BEARS', clawed: true, width: 2.6, rotZ: 0.06 },
      { x: 2040, text: 'TIMBER & GOATS', subtitle: 'TIP TREES OR REDIRECT', width: 2.6, rotZ: -0.05 },
      { x: 3260, text: 'VALLEY CREST', subtitle: 'LAUNCH HIGH OR TAKE FOREST', width: 2.75, rotZ: 0.04 },
      { x: 5040, text: 'ROCKFALL SHELTER', subtitle: 'FINITE SLIDE AHEAD', width: 2.55, rotZ: -0.05 },
      { x: 7660, text: 'THUNDERHEAD RIDGE', subtitle: 'USE EARTH AS ROD', snowy: true, width: 2.65, rotZ: 0.05 },
      { x: 9780, text: 'FINAL BREAK', subtitle: 'DROP TREE OR FLY OVER', snowy: true, width: 2.65, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 140 },
      { kind: 'crate', x: 740, stumpX: 685 },
      { kind: 'clawedPost', x: 1560 },
      { kind: 'bentSign', x: 1960 },
      { kind: 'snappedTrunk', x: 3060 },
      { kind: 'cairn', x: 3390, tone: 0x8a7e78 },
      { kind: 'flattenedCamp', x: 4540 },
      { kind: 'oldShrine', x: 6340 },
      { kind: 'singedGear', x: 7800 },
      { kind: 'cairn', x: 8660, tone: 0x9aa4b2 },
      { kind: 'snappedTrunk', x: 9660 },
      { kind: 'cairn', x: 10660, tone: 0xa8b2c2 },
    ],
    midground: {
      towerX: 5900,
      cableCar: { x1: 4200, x2: 8600 },
      cabinX: 6400,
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
  subtitle: 'A chaotic autumn ecosystem of interacting wildlife, falling trees, valley launches, and thunderhead chains.',
  posterTheme: 'storm',
  altitudeM: 205,
  meta: 'Autumn Ecosystem · Chain Reactions',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  build: buildMtBlunderLevel,
};
