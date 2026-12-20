import type {
  BearDef,
  BoulderZoneDef,
  ChasmDef,
  LevelDef,
  LevelEntry,
  PondDef,
  Pt,
  StormDef,
  TutorialStepDef,
} from '../level';

const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'gust-intro',
    title: 'Gust of Wind',
    desktop: 'Left-drag anywhere to blow wind. Longer drags hit harder and cost more Faith — try nudging Gary gently.',
    touch: 'Drag anywhere to blow wind. Longer drags hit harder and cost more Faith — try nudging Gary gently.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: -50, maxX: 620 },
    complete: { kind: 'power', power: 'gust' },
  },
  {
    id: 'pond-rescue',
    title: 'Save Gary from the Pond',
    desktop: 'When Gary spots "?" he charges in. Drag up and right from the water to fish him onto the far bank.',
    touch: 'When Gary spots "?" he charges in. Drag up and right from the water to fish him onto the far bank.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 640, maxX: 1240 },
    complete: { kind: 'pastX', x: 1180 },
  },
  {
    id: 'shrine-intro',
    title: 'Shrines = Checkpoints',
    desktop: 'Rescuing Gary earns a shrine. Each shrine moves his checkpoint and speeds up your Faith regen.',
    touch: 'Rescuing Gary earns a shrine. Each shrine moves his checkpoint and speeds up your Faith regen.',
    trigger: { kind: 'shrine' },
    complete: { kind: 'timer', ms: 5500 },
  },
  {
    id: 'bear-spook',
    title: 'Blow the Bear, Not Gary',
    desktop: 'Powers affect hazards too! Drag a strong gust across the bear to spook it off the trail.',
    touch: 'Powers affect hazards too! Drag a strong gust across the bear to spook it off the trail.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 1520, maxX: 2260 },
    complete: { kind: 'pastX', x: 2220 },
  },
  {
    id: 'chasm-lift',
    title: 'Mind the Chasm',
    desktop: 'Watch the red danger line. Gust Gary up and right as he steps onto the bridge to lift him across.',
    touch: 'Watch the red danger line. Gust Gary up and right as he steps onto the bridge to lift him across.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 2360, maxX: 2950 },
    complete: { kind: 'pastX', x: 2920 },
  },
  {
    id: 'earth-wall',
    title: 'Raise Earth to Block Boulders',
    desktop: 'Press {earth} or {earthMouse} ahead of Gary to raise a stone wall. Cursor height sets pillar height.',
    touch: 'Tap Earth, then tap ahead of Gary to raise a stone wall. Tap higher for a taller pillar.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 2980, maxX: 3560 },
    complete: { kind: 'power', power: 'earth' },
  },
  {
    id: 'boulder-smash',
    title: 'Smash Rocks from the Sky',
    desktop: 'Press {boulder}{boulderMouse} ahead of a rolling boulder to smash it to gravel. (Avoid dropping on Gary.)',
    touch: 'Tap Boulder, then tap ahead of a rolling rock to smash it to gravel. (Avoid dropping on Gary.)',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 3180, maxX: 4050 },
    after: 'earth-wall',
    complete: { kind: 'power', power: 'boulder' },
  },
  {
    id: 'storm-rod',
    title: 'The Summit Storm',
    desktop: 'Raise a tall {earth} pillar beside Gary as a lightning rod — or blast the cloud apart with a strong gust!',
    touch: 'Raise a tall Earth pillar beside Gary as a lightning rod — or blast the cloud apart with a strong gust!',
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

  // 3) Chasm: read the red danger line and lift Gary across.
  at(2650, 2540);
  const chasms: ChasmDef[] = [{ x1: 2650, x2: 2900, topY: 2540, floorY: 2860 }];
  at(2650, 2860);
  at(2900, 2860);
  at(2900, 2540);
  at(3100, 2500);

  // 4) Boulder slope: block with Raise Earth, then smash with Drop Boulder.
  at(3900, 2180);
  const boulderZones: BoulderZoneDef[] = [
    { fromX: 3000, toX: 3960, spawn: { x: 3870, y: 2110 }, minGapMs: 4200, maxGapMs: 6500 },
  ];
  at(4100, 2150);

  // 5) Frosted ridge climb & summit storm cloud (lightning rod or scatter).
  at(4360, 2030);
  at(4440, 2005);
  const storms: StormDef[] = [{ x: 4560 }];
  at(4880, 1990);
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
      { kind: 'picnic', x: 1815, stumpX: 1760 },
      { kind: 'snappedTrunk', x: 3460 },
      { kind: 'cairn', x: 4410, tone: 0xa2abb8 },
      { kind: 'cairn', x: 4680, tone: 0xa8b2c2 },
    ],
    midground: {
      waterfallX: 1320,
      towerX: 3420,
    },
    tutorialSteps: TUTORIAL_STEPS,
  };
}

export const TUTORIAL_LEVEL: LevelEntry = {
  id: 'tutorial',
  name: 'Sunny Foothills',
  subtitle: 'A guided climb teaching wind, earth, sky boulders, shrines, and every hazard.',
  badge: 'Tutorial',
  build: buildTutorialLevel,
};
