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
  goldSeconds: 24,
  deitySeconds: 18,
  splits: [
    { label: 'Pond Crossing', x: 1280 },
    { label: 'Bear Ridge', x: 2300 },
    { label: 'Boulder Shelf', x: 3720 },
    { label: 'Storm Knoll', x: 4680 },
  ],
};

const CHAPTER = { intro: '001A', ending: '001C', handoff: 14.66 } as const;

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
  { x: 4950, z: -1.8, facing: 1, beanie: true, gag: 'miniShrine' },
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
    desktop: 'Aim ahead & press **{earth}** (**{earthMouse}**) for a low wall to block the rock.',
    touch: 'Tap **Earth**, then tap ahead for a low wall to block the rock.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 3180, maxX: 3650 },
    complete: {
      kind: 'counter',
      hazard: 'boulder',
      power: 'earth',
      outcomes: ['block', 'ricochet'],
      ackDesktop: 'Pillar raised — place a low wall ahead of the incoming rock.',
      ackTouch: 'Pillar raised — tap ahead of the incoming rock.',
      doneDesktop: 'Nice block! Short gust ↗ over the wall, or let it sink.',
      doneTouch: 'Nice block! Short drag ↗ over the wall, or let it sink.',
    },
  },
  {
    id: 'boulder-smash',
    title: 'Drop Boulder',
    desktop: 'Press **{boulder}{boulderMouse}** ahead of the rolling rock to intercept it. (Not on Gary!)',
    touch: 'Tap **Boulder**, then tap ahead of the rolling rock to intercept it. (Not on Gary!)',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 3670, maxX: 4280 },
    after: 'earth-wall',
    bypassAfterX: 3670,
    complete: {
      kind: 'counter',
      hazard: 'boulder',
      power: 'boulder',
      outcomes: ['smash', 'bullseye'],
      ackDesktop: 'Sky rock dropped — lead ahead of the rolling boulder to smash it.',
      ackTouch: 'Sky rock dropped — tap ahead of the rolling boulder to smash it.',
      doneDesktop: 'Direct hit! Path clear.',
      doneTouch: 'Direct hit! Path clear.',
    },
  },
  {
    id: 'storm-rod',
    title: 'Summit Storm',
    desktop: 'Plant a tall **Earth** (**{earth}**) pillar beside Gary — or **gust the cloud** apart.',
    touch: 'Plant a tall **Earth** pillar beside Gary — or **gust the cloud** apart.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 4290, maxX: 4700 },
    complete: { kind: 'pastX', x: 4680 },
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
  at(260, 3000);

  // Opening rolling meadow: longer -15° tuck dip and gentler launch lip so speed players can skim or clear the pond.
  at(490, 2895);
  at(710, 2954);
  at(900, 2902);

  // 1) Pond: fish Gary out with wind (or skim/clear off the launch lip at speed), earn a first shrine.
  const ponds: PondDef[] = [];
  at(940, 2995);
  at(1120, 3005);
  at(1160, 2920);
  ponds.push({ x1: 900, x2: 1160, surfaceY: 2914, bottomY: 3005 });

  // Forgiving dry pond-recovery landing (x1205-1365) so extraction & first shrine resolve cleanly.
  at(1205, 2896);
  at(1365, 2886);

  // Rolling foothill swell #2 (-14.9° tuck dip) into a smoother takeoff lip (x1645-1840) for Picnic Lookout or Bear Plateau.
  at(1465, 2848);
  at(1645, 2896);
  at(1790, 2848);
  at(1840, 2842);

  // 2) Bear plateau (x1840-2300) and dry exit (x2300-2380) — one unified trail so players engage the bear directly.
  at(2300, 2830);
  at(2380, 2830);
  const bears: BearDef[] = [{ minX: 1890, maxX: 2210, y: 2802 }];

  // 3) Rolling dip #3 into a smooth takeoff lip and spiked Chasm.
  at(2520, 2874);
  at(2650, 2834);
  const chasms: ChasmDef[] = [{ x1: 2650, x2: 2900, topY: 2834, floorY: 3154, dropPanelWidth: 64 }];
  at(2650, 3154);
  at(2900, 3154);
  at(2900, 2836);

  // Chasm exit recovery shelf (~215 px near-level, -1.6 deg) so chasm rescue & shrine resolve before Tier 1.
  at(2945, 2824);
  at(3160, 2818);

  // 4) Tier 1 (Earth Wall: block & pass) -> level middle shelf with catch saddle -> Tier 2 (Sky Boulder: intercept).
  at(3620, 2634);
  // Middle shelf (x3620-3825) with shallow physical catch pocket (x3680-3765) that settles deflected Tier 1 & rolling Tier 2 rocks.
  at(3680, 2650);
  at(3765, 2646);
  at(3825, 2628);
  // Tier 2 exposed interception slope (x3825-4255) + upper capture pocket (x4255-4375) keeping rocks out of Storm Knoll.
  at(4255, 2480);
  at(4300, 2494);
  at(4375, 2488);

  const boulderZones: BoulderZoneDef[] = [
    { fromX: 3200, toX: 3560, spawn: { x: 3600, y: 2638 }, minGapMs: 2800, maxGapMs: 3600, maxSpawns: 2, firstDelayMs: 900, rollSpeed: 2.2 },
    { fromX: 3840, toX: 4220, spawn: { x: 4240, y: 2482 }, minGapMs: 2800, maxGapMs: 3600, maxSpawns: 2, firstDelayMs: 900, rollSpeed: 2.7 },
  ];
  const boulderCatches = [
    { x1: 3140, x2: 3215 },
    { x1: 3650, x2: 3795 },
    { x1: 4265, x2: 4375 },
  ];

  // 5) Exposed Storm Knoll with near-level stance & rod patch (x4485-4630), leading into a tighter celebratory Summit Crown.
  at(4440, 2448);
  at(4490, 2442);
  const storms: StormDef[] = [{ x: 4540, rodHintX: 4608 }];
  at(4635, 2434);
  at(4700, 2414);
  at(4910, 2318);
  at(4980, 2290);
  at(5100, 2286);
  // Taper non-playable far-right slope past the Practice Sun so the summit reads as a real mountain crest.
  at(5210, 2308);
  at(5420, 2410);
  at(5800, 2560);
  at(6440, 2660);
  at(6440, 1500);

  return {
    id: TUTORIAL_LEVEL.id,
    name: TUTORIAL_LEVEL.name,
    subtitle: TUTORIAL_LEVEL.subtitle,
    badge: TUTORIAL_LEVEL.badge,
    chapter: CHAPTER,
    hasStoryCamp: true,
    hasDynamicCamp: true,
    sunny: true,
    surface,
    start: { x: 0, y: 2970 },
    summitX: 4980,
    sun: { x: 5150, y: 1916 },
    biomes: { alpineX: 2350, ridgeX: 4240, blend: 380 },
    review: { speedSeconds: 76, miracleShrines: 3, maxDeaths: 2 },
    ponds,
    bears,
    chasms,
    boulderZones,
    boulderCatches,
    storms,
    signs: [
      { x: 760, text: 'NO SWIMMING', width: 2.35, rotZ: -0.07 },
      { x: 1690, text: 'BEARS:', subtitle: 'DO NOT HUG', clawed: true, width: 2.3, rotZ: 0.09 },
      { x: 3060, text: 'FALLING ROCKS', width: 2.45, rotZ: -0.06 },
      { x: 4370, text: 'THIN AIR', subtitle: 'ALMOST SUN', snowy: true, width: 2.2, rotZ: 0.05 },
    ],
    props: [
      { kind: 'incidentBoard', x: 185 },
      { kind: 'cairn', x: 860, tone: 0x8d887e },
      { kind: 'crate', x: 1410, stumpX: 1455 },
      { kind: 'clawedPost', x: 1560 },
      { kind: 'oldShrine', x: 2500 },
      { kind: 'cairn', x: 2610, tone: 0x8f8a82 },
      { kind: 'flattenedCamp', x: 3340 },
      { kind: 'snappedTrunk', x: 3785 },
      { kind: 'singedGear', x: 4418 },
      { kind: 'cairn', x: 4710, tone: 0xa2abb8 },
      { kind: 'cairn', x: 4800, tone: 0xa5afbe },
      { kind: 'cairn', x: 4905, tone: 0xa8b2c2 },
    ],
    midground: {
      waterfallX: 1320,
      waterfallStyle: 'meadow',
      towerX: 3650,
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
  subtitle: 'A gentle meadow walk with one very deep pond, a huggable bear, and a suspiciously reachable sun.',
  badge: 'Tutorial',
  posterTheme: 'sunny',
  altitudeM: 100,
  meta: 'Meadow Trail · Orientation',
  danger: 1,
  caseFile: CASE_FILE,
  chapter: CHAPTER,
  hasStoryCamp: true,
  hasDynamicCamp: true,
  sprint: SPRINT_TARGETS,
  build: buildTutorialLevel,
};
