import type {
  BearDef,
  BeehiveDef,
  CaseFileDef,
  ChasmDef,
  GeyserDef,
  GoatDef,
  IceZoneDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  MovingPlatformDef,
  PondDef,
  PowderZoneDef,
  Pt,
  SnowballZoneDef,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  UpdraftDef,
  WindZoneDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_WIPEOUT_LOADOUT: readonly PowerKind[] = ['gust', 'nimbus', 'earth'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 3003,
  bronzeSeconds: 110,
  silverSeconds: 86,
  goldSeconds: 68,
  deitySeconds: 50,
  splits: [
    { label: 'Act 1 · Slalom Ski Jump', x: 3900 },
    { label: 'Act 2 · Thermal Canyon', x: 7600 },
    { label: 'Act 3 · Glacier Mega-Luge', x: 9920 },
    { label: 'Aurora Spire', x: 11400 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #003 · OVERTIME MANDATORY',
  brief: 'Gary bought a wooden sled and wandered onto an abandoned polar ski glacier. Carve downhill ice kickers into deep powder drifts, ride ski-lift gondolas, and surf thermal steam updrafts.',
  epilogue: 'Case closed. Gary built a snowman in your likeness and tried to high-five the aurora. Heaven HR has padlocked the sled shed.',
  garyQuote: 'snowballs!! warm holes!!',
  hazards: ['Snowballs', 'Geysers', 'Ice', 'Storm'],
  loadLines: [
    'Packing fresh powder drifts…',
    'Greasing the ski-lift gondolas…',
    'Waxing the downhill ski jumps…',
    'Hanging the aurora curtains…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 820, z: -2.15, facing: 1, beanie: true, gag: 'snowboard' },
  { x: 5250, z: -2.2, facing: 1, beanie: false, gag: 'marshmallow' },
  { x: 11520, z: -1.85, facing: 1, beanie: true, gag: 'auroraCheer' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtw-nimbus',
    title: 'Nimbus Cloud',
    desktop: 'Surf down **ice chutes** and press **{nimbus}{nimbusMouse}** off the ski-jump lip — deep **Powder Drifts** cushion big landings!',
    touch: 'Surf down **ice chutes** and tap **Nimbus** off the lip — deep **Powder Drifts** cushion big landings!',
    highlight: 'nimbus',
    trigger: { kind: 'range', minX: 680, maxX: 1300 },
    complete: { kind: 'power', power: 'nimbus' },
  },
  {
    id: 'mtw-snowball',
    title: 'Growing Snowballs',
    desktop: 'Snowballs grow as they roll! Blow them back early, smash them, block them, or **Sky-Punt** them with a **Nimbus**.',
    touch: 'Snowballs grow as they roll! Blow them early, smash them, block them, or **Sky-Punt** with **Nimbus**.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 1960, maxX: 2560 },
    complete: { kind: 'pastX', x: 2540 },
  },
  {
    id: 'mtw-geyser',
    title: 'Geysers & Thermal Drafts',
    desktop: 'Cap rumbling vents with **Earth**, plug for **Cork Pop**, or ride warm **Thermal Updrafts** across glacial crevasses!',
    touch: 'Cap vents with **Earth**, plug for **Cork Pop**, or ride warm **Thermal Updrafts** across crevasses!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 4160, maxX: 4720 },
    complete: { kind: 'pastX', x: 4700 },
  },
];

export function buildMtWipeoutLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 4400;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const ponds: PondDef[] = [];
  const bears: BearDef[] = [];
  const chasms: ChasmDef[] = [];
  const storms: StormDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const iceZones: IceZoneDef[] = [];
  const powderZones: PowderZoneDef[] = [];
  const snowballZones: SnowballZoneDef[] = [];
  const geysers: GeyserDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];

  // =========================================================================
  // ACT 1: CARVED SKI-RESORT JUMPS & POWDER LANDINGS (x = 0 .. 3900)
  // Pure carved mountain ski-chutes -> kicker lips -> deep fluffy Powder Drifts!
  // ZERO floating platforms anywhere on the glacier!
  // =========================================================================
  surface.push({ x: -400, y: 3700 });
  at(-400, 4400);
  at(560, 4400);

  // 1) Bunny-Slope Ski Jump: 170 px downhill ice chute -> angled kicker lip -> Chasm 1 -> Powder Landing!
  at(860, 4260);
  at(890, 4260);
  at(1240, 4430);
  at(1340, 4395); // angled ski-jump kicker lip
  chasms.push({ x1: 1340, x2: 1520, topY: 4395, floorY: 4730 });
  at(1340, 4730);
  at(1520, 4730);
  at(1520, 4395);
  at(1880, 4370);
  iceZones.push({ x1: 890, x2: 1335 });
  powderZones.push({ x1: 1530, x2: 1850 });

  // 2) Snowball Bowl & Grounded Ski-Lift Gondola 1.
  at(2120, 4360);
  bears.push({ minX: 1920, maxX: 2080, y: 4355 });
  at(2920, 4000);
  snowballZones.push({
    fromX: 2140,
    toX: 2880,
    spawn: { x: 2890, y: 3965 },
    minGapMs: 4200,
    maxGapMs: 6000,
  });
  at(3060, 4000);
  at(3061, 3880);
  movingPlatforms.push({
    x1: 3000,
    y1: 4004,
    x2: 3000,
    y2: 3887,
    width: 112,
    travelMs: 1200,
    trigger: 'weight',
    style: 'gondola',
  });

  // 3) Slalom Ski-Jump Crevasse: 140 px downhill ice chute -> kicker lip -> Powder Landing before Goat 1!
  at(3200, 3880);
  at(3520, 4020);
  at(3600, 3995);
  chasms.push({ x1: 3600, x2: 3810, topY: 3995, floorY: 4345 });
  at(3600, 4345);
  at(3810, 4345);
  at(3810, 3995);
  at(4120, 3970);
  iceZones.push({ x1: 3200, x2: 3595 });
  powderZones.push({ x1: 3820, x2: 3930 });
  goats.push({ x: 3980, minX: 3910, maxX: 4050, facing: -1 });

  // =========================================================================
  // ACT 2: THERMAL STEAM CANYON (x = 3900 .. 7680)
  // Hot-spring geysers + natural rising Thermal Steam Updrafts across crevasses!
  // =========================================================================
  // 4) Boiling Terrace: Geyser 1 + Thermal Pond.
  at(4420, 3835);
  at(4820, 3835);
  at(4860, 3928);
  at(5040, 3932);
  at(5080, 3835);
  ponds.push({ x1: 4820, x2: 5080, surfaceY: 3835, bottomY: 3932 });
  at(5220, 3815);
  geysers.push({ x: 4500, periodMs: 5000, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 0 });

  // 5) Double Geyser Canyon + Thermal Steam Updraft launching straight across Chasm 3!
  at(5540, 3670);
  at(5860, 3665);
  chasms.push({ x1: 5860, x2: 6090, topY: 3665, floorY: 4015 });
  at(5860, 4015);
  at(6090, 4015);
  at(6090, 3665);
  at(6640, 3635);
  updrafts.push({ x: 5800, width: 88, height: 270, style: 'thermal' });
  geysers.push(
    { x: 5620, periodMs: 5200, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 900 },
    { x: 6260, periodMs: 5200, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 2600 },
  );
  storms.push({ x: 6500 });

  // 6) Honey & Snowball Ridge.
  at(7000, 3485);
  beehives.push({ x: 6820 });
  at(7680, 3175);
  snowballZones.push({
    fromX: 7020,
    toX: 7620,
    spawn: { x: 7635, y: 3140 },
    minGapMs: 4100,
    maxGapMs: 5700,
  });
  goats.push({ x: 7500, minX: 7420, maxX: 7580, facing: -1 });

  // =========================================================================
  // ACT 3: AURORA GONDOLA SKYWAY & 250 PX GLACIER MEGA-LUGE (x = 7680 .. 11400)
  // =========================================================================
  // 7) Aurora Gondola Towers: twin grounded Ski-Lift Gondolas + warm fissure updraft shortcut!
  at(7840, 3175);
  at(7841, 3060);
  movingPlatforms.push({
    x1: 7780,
    y1: 3179,
    x2: 7780,
    y2: 3067,
    width: 112,
    travelMs: 1200,
    trigger: 'weight',
    style: 'gondola',
  });
  at(8120, 3060);
  at(8121, 2945);
  movingPlatforms.push({
    x1: 8060,
    y1: 3064,
    x2: 8060,
    y2: 2952,
    width: 112,
    travelMs: 1200,
    trigger: 'weight',
    style: 'gondola',
  });
  updrafts.push({ x: 7940, width: 90, height: 250, style: 'thermal' });

  // 8) Glacier Mega-Luge: huge 250 px downhill ice rollercoaster -> Mega-Jump Lip -> deep Powder Landing!
  at(8360, 2945);
  at(8740, 3085);
  at(8880, 3085);
  at(9220, 3195);
  at(9340, 3155);
  chasms.push({ x1: 9340, x2: 9590, topY: 3155, floorY: 3510 });
  at(9340, 3510);
  at(9590, 3510);
  at(9590, 3155);
  at(9920, 3130);
  iceZones.push({ x1: 8360, x2: 9335 });
  powderZones.push({ x1: 9600, x2: 9900 });
  geysers.push({ x: 8810, periodMs: 5000, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 1200 });

  // 9) Aurora Spire Final Sprint: crosswind snowball chute -> gentle icy aurora terrace.
  at(10680, 2790);
  const windZones: WindZoneDef[] = [{ x1: 9920, x2: 10720, dir: -1 }];
  snowballZones.push({
    fromX: 9960,
    toX: 10620,
    spawn: { x: 10640, y: 2755 },
    minGapMs: 3600,
    maxGapMs: 5100,
  });
  at(11060, 2765);
  at(11400, 2740);
  iceZones.push({ x1: 10680, x2: 11360 });
  geysers.push({ x: 10800, periodMs: 5200, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 400 });
  bears.push({ minX: 10980, maxX: 11110, y: 2750 });
  storms.push({ x: 11310 });

  // Summit crown & right boundary wall (4400 -> 2740 = 166 m climb).
  at(11680, 2735);
  at(12560, 2725);
  at(12560, 2020);

  return {
    id: MT_WIPEOUT_LEVEL.id,
    name: MT_WIPEOUT_LEVEL.name,
    subtitle: MT_WIPEOUT_LEVEL.subtitle,
    visualTheme: 'glacier-aurora',
    defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
    surface,
    start: { x: 0, y: 4370 },
    summitX: 11400,
    sun: { x: 11580, y: 2360 },
    biomes: { alpineX: 3900, ridgeX: 7680, blend: 280 },
    review: { speedSeconds: 170, miracleShrines: 6, maxDeaths: 4 },
    ponds,
    bears,
    chasms,
    boulderZones: [],
    snowballZones,
    geysers,
    updrafts,
    storms,
    goats,
    beehives,
    iceZones,
    powderZones,
    windZones,
    movingPlatforms,
    signs: [
      { x: 740, text: 'BUNNY SKI JUMP', subtitle: 'SOFT POWDER LANDING AHEAD', snowy: true, width: 2.75, rotZ: -0.05 },
      { x: 1840, text: 'SNOWBALL BOWL', subtitle: 'GONDOLA AT TOP OF RIDGE', snowy: true, width: 2.75, rotZ: 0.05 },
      { x: 3140, text: 'SLALOM JUMP', subtitle: 'SEND IT OVER THE CREVASSE', snowy: true, width: 2.65, rotZ: -0.06 },
      { x: 4360, text: 'BOILING TERRACE', subtitle: 'DO NOT BOIL EGGS IN GEYSER', snowy: true, width: 2.7, rotZ: 0.05 },
      { x: 5460, text: 'THERMAL CANYON', subtitle: 'STEAM UPDRAFTS & STORMS', snowy: true, width: 2.6, rotZ: -0.05 },
      { x: 6720, text: 'HONEY & SNOW', subtitle: 'CHAOS AHEAD', snowy: true, width: 2.45, rotZ: 0.06 },
      { x: 7720, text: 'AURORA GONDOLAS', subtitle: 'STEP ON FOR INSTANT LIFT', snowy: true, width: 2.65, rotZ: -0.05 },
      { x: 8300, text: 'GLACIER MEGA-LUGE', subtitle: '250M DOWNHILL POWDER SEND', snowy: true, width: 2.65, rotZ: 0.05 },
      { x: 10640, text: 'AURORA SPIRE', subtitle: 'ALMOST THERE', snowy: true, width: 2.5, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 140 },
      { kind: 'brokenSled', x: 310 },
      { kind: 'slalomGate', x: 960, color: 0xe63946 },
      { kind: 'slalomGate', x: 1140, color: 0x38c6e8 },
      { kind: 'hikerSnowman', x: 2240 },
      { kind: 'slalomGate', x: 3320, color: 0xe63946 },
      { kind: 'slalomGate', x: 3460, color: 0x38c6e8 },
      { kind: 'cairn', x: 4220, tone: 0x6f8fa8 },
      { kind: 'singedGear', x: 5300, tone: 0x627e96 },
      { kind: 'crate', x: 5580, stumpX: 5525 },
      { kind: 'brokenSled', x: 6380 },
      { kind: 'oldShrine', x: 6700, tone: 0x7392aa },
      { kind: 'clawedPost', x: 7320 },
      { kind: 'closedBarrier', x: 8260 },
      { kind: 'slalomGate', x: 8520, color: 0x38c6e8 },
      { kind: 'slalomGate', x: 9040, color: 0xe63946 },
      { kind: 'cairn', x: 9840, tone: 0x8ea9c2 },
      { kind: 'flattenedCamp', x: 10300 },
      { kind: 'hikerSnowman', x: 11340 },
    ],
    midground: {
      waterfallX: 4920,
      cableCar: { x1: 2400, x2: 7400 },
      cabinX: 9800,
    },
    tutorialSteps: INTRO_MEMOS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
    sprint: SPRINT_TARGETS,
  };
}

export const MT_WIPEOUT_LEVEL: LevelEntry = {
  id: 'mt-wipeout',
  name: 'Mt. Wipeout',
  subtitle: 'A polar ski-jump glacier of downhill ice chutes, powder landings, ski-lift gondolas, and geysers.',
  posterTheme: 'glacier',
  altitudeM: 165,
  meta: '3 Acts · Ski-Jump Glacier',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
  build: buildMtWipeoutLevel,
};
