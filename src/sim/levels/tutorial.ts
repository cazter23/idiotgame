import type {
  BearDef,
  BoulderZoneDef,
  CaseFileDef,
  ChasmDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  PondDef,
  Pt,
  SprintTargets,
  StormDef,
  TutorialStepDef,
} from '../level';

const SPRINT_TARGETS: SprintTargets = {
  seed: 1001,
  bronzeSeconds: 45,
  silverSeconds: 36,
  goldSeconds: 28,
  deitySeconds: 22,
  splits: [
    { label: 'Pond Crossing', x: 1150 },
    { label: 'Bear Ridge', x: 2250 },
    { label: 'Boulder Slope', x: 3750 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #001 · ORIENTATION',
  brief: 'Mortal Gary believes the sun is "just up that hill." Senior angels declined this file. Keep him alive to the ridge and you pass probation.',
  epilogue: 'Gary tapped the sun, decided it was "a small practice sun," and immediately spotted a bigger mountain.',
  garyQuote: 'ooh shiny ball, brb',
  hazards: ['Pond', 'Bear', 'Chasm', 'Boulders', 'Storm'],
  loadLines: [
    'Locating Gary…',
    'Telling Gary not to hug bears…',
    'Stretching the chasm…',
    'Polishing the practice sun…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 240, z: -2.0, facing: 1, gag: 'sketch' },
  { x: 2560, z: -2.3, facing: 1, gag: 'practiceHop' },
  { x: 4720, z: -1.8, facing: 1, beanie: true, gag: 'miniShrine' },
];

const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'gust-intro',
    title: 'Gust of Wind',
    desktop: '**Left-drag** to blow wind. Longer drag = stronger gust.',
    touch: '**Drag** to blow wind. Longer drag = stronger gust.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: -50, maxX: 620 },
    complete: { kind: 'power', power: 'gust' },
  },
  {
    id: 'pond-rescue',
    title: 'Pond Rescue',
    desktop: '**Drag ↗** under Gary to scoop him onto the far bank.',
    touch: '**Drag ↗** under Gary to scoop him onto the far bank.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 640, maxX: 1240 },
    complete: { kind: 'pastX', x: 1180 },
  },
  {
    id: 'shrine-intro',
    title: 'Shrines = Checkpoints',
    desktop: 'Saving Gary builds a **shrine**: new checkpoint + faster **Faith**.',
    touch: 'Saving Gary builds a **shrine**: new checkpoint + faster **Faith**.',
    trigger: { kind: 'shrine' },
    complete: { kind: 'timer', ms: 5500 },
  },
  {
    id: 'bear-spook',
    title: 'Spook the Bear',
    desktop: '**Drag across the bear** to scare it off the trail.',
    touch: '**Drag across the bear** to scare it off the trail.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 1520, maxX: 2260 },
    complete: { kind: 'pastX', x: 2220 },
  },
  {
    id: 'chasm-lift',
    title: 'Cross the Chasm',
    desktop: '**Drag ↗** on the bridge to lift Gary over the spikes.',
    touch: '**Drag ↗** on the bridge to lift Gary over the spikes.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 2360, maxX: 2950 },
    complete: { kind: 'pastX', x: 2920 },
  },
  {
    id: 'earth-wall',
    title: 'Raise Earth',
    desktop: 'Aim ahead & press **{earth}** (**{earthMouse}**) to block boulders. Higher aim = taller wall.',
    touch: 'Tap **Earth**, then tap ahead to block boulders. Tap higher = taller wall.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 2980, maxX: 3550 },
    complete: { kind: 'power', power: 'earth' },
  },
  {
    id: 'boulder-smash',
    title: 'Drop Boulder',
    desktop: 'Press **{boulder}{boulderMouse}** ahead of a rolling rock to smash it. (Not on Gary!)',
    touch: 'Tap **Boulder**, then tap ahead of a rolling rock to smash it. (Not on Gary!)',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 3180, maxX: 4050 },
    after: 'earth-wall',
    bypassAfterX: 3550,
    complete: { kind: 'power', power: 'boulder' },
  },
  {
    id: 'storm-rod',
    title: 'Summit Storm',
    desktop: 'Plant a tall **{earth}** pillar beside Gary — or **gust the cloud** apart.',
    touch: 'Plant a tall **Earth** pillar beside Gary — or **gust the cloud** apart.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 4160, maxX: 4680 },
    complete: { kind: 'pastX', x: 4650 },
  },
];

export function buildTutorialLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 3000;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  // Left boundary wall, then Base Camp.
  surface.push({ x: -400, y: 2300 });
  at(-400, 3000);
  at(300, 3000);

  // Open meadow to try a gentle gust before the first hazard.
  at(700, 2880);
  at(900, 2840);

  // 1) Pond: fish Gary out with wind, earn a first shrine.
  const ponds: PondDef[] = [];
  at(940, 2935);
  at(1120, 2945);
  at(1160, 2858);
  ponds.push({ x1: 900, x2: 1160, surfaceY: 2852, bottomY: 2945 });
  at(1300, 2818);

  // 2) Bear plateau: blast the hazard itself.
  at(1700, 2680);
  at(2300, 2668);
  const bears: BearDef[] = [{ minX: 1850, maxX: 2200, y: 2640 }];

  // 3) Chasm: visible takeoff lip and generous far bank for both cautious lifts and high-speed skips.
  at(2540, 2572);
  at(2650, 2536);
  const chasms: ChasmDef[] = [{ x1: 2650, x2: 2900, topY: 2536, floorY: 2860 }];
  at(2650, 2860);
  at(2900, 2860);
  at(2900, 2538);
  at(3140, 2496);

  // 4) Short rising boulder chute: finite salvo gives a real passage window after blocking/deflecting.
  at(3900, 2178);
  const boulderZones: BoulderZoneDef[] = [
    { fromX: 3250, toX: 3960, spawn: { x: 3870, y: 2108 }, minGapMs: 4200, maxGapMs: 6200, maxSpawns: 4 },
  ];
  at(4100, 2145);

  // 5) Clean convex ridge lip toward the sunny crown (storm cloud can be rodded, gusted, or vaulted over).
  at(4340, 2032);
  at(4440, 2002);
  const storms: StormDef[] = [{ x: 4560 }];
  at(4680, 1988);
  at(4880, 1986);
  at(6200, 1970);
  at(6200, 1300);

  return {
    id: TUTORIAL_LEVEL.id,
    name: TUTORIAL_LEVEL.name,
    subtitle: TUTORIAL_LEVEL.subtitle,
    badge: TUTORIAL_LEVEL.badge,
    surface,
    start: { x: 0, y: 2970 },
    summitX: 4740,
    sun: { x: 4910, y: 1620 },
    biomes: { alpineX: 2350, ridgeX: 4000, blend: 240 },
    review: { speedSeconds: 70, miracleShrines: 3, maxDeaths: 2 },
    ponds,
    bears,
    chasms,
    boulderZones,
    storms,
    signs: [
      { x: 760, text: 'NO SWIMMING', width: 2.35, rotZ: -0.07 },
      { x: 1690, text: 'BEARS:', subtitle: 'DO NOT HUG', clawed: true, width: 2.3, rotZ: 0.09 },
      { x: 2990, text: 'FALLING ROCKS', width: 2.45, rotZ: -0.06 },
      { x: 4180, text: 'THIN AIR', subtitle: 'ALMOST SUN', snowy: true, width: 2.2, rotZ: 0.05 },
    ],
    props: [
      { kind: 'incidentBoard', x: 140 },
      { kind: 'clawedPost', x: 1560 },
      { kind: 'picnic', x: 1815, stumpX: 1760 },
      { kind: 'oldShrine', x: 2500 },
      { kind: 'flattenedCamp', x: 3330 },
      { kind: 'snappedTrunk', x: 3460 },
      { kind: 'singedGear', x: 4310 },
      { kind: 'cairn', x: 4410, tone: 0xa2abb8 },
      { kind: 'cairn', x: 4680, tone: 0xa8b2c2 },
    ],
    midground: {
      waterfallX: 1320,
      towerX: 3420,
    },
    tutorialSteps: TUTORIAL_STEPS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
    sprint: SPRINT_TARGETS,
  };
}

export const TUTORIAL_LEVEL: LevelEntry = {
  id: 'tutorial',
  name: 'Sunny Foothills',
  subtitle: 'A guided climb teaching wind, earth, sky boulders, shrines, and the core hazards.',
  badge: 'Tutorial',
  posterTheme: 'sunny',
  altitudeM: 100,
  meta: 'Guided',
  danger: 1,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  build: buildTutorialLevel,
};
