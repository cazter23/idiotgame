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
  PondDef,
  Pt,
  SnowballZoneDef,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  WindZoneDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_WIPEOUT_LOADOUT: readonly PowerKind[] = ['gust', 'nimbus', 'earth'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 3003,
  bronzeSeconds: 120,
  silverSeconds: 95,
  goldSeconds: 75,
  deitySeconds: 55,
  splits: [
    { label: 'Act 1 · Slalom Crevasse', x: 3800 },
    { label: 'Act 2 · Thermal Canyon', x: 6650 },
    { label: 'Act 3 · Aurora Spire', x: 8250 },
    { label: 'Summit Spire', x: 11400 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #003 · OVERTIME MANDATORY',
  brief: 'Gary bought a wooden sled and wandered onto an abandoned polar ski glacier. Watch for growing snowballs, boiling thermal geysers, and aurora-lit crevasses.',
  epilogue: 'Case closed. Gary built a snowman in your likeness and tried to high-five the aurora. Heaven HR has padlocked the sled shed.',
  garyQuote: 'snowballs!! warm holes!!',
  hazards: ['Snowballs', 'Geysers', 'Ice', 'Storm'],
  loadLines: [
    'Packing fresh snowballs…',
    'Pressurizing hot springs…',
    'Hanging the aurora curtains…',
    'Filing overtime paperwork…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 840, z: -2.15, facing: 1, beanie: true, gag: 'snowboard' },
  { x: 5250, z: -2.2, facing: 1, beanie: false, gag: 'marshmallow' },
  { x: 12660, z: -1.85, facing: 1, beanie: true, gag: 'auroraCheer' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtw-nimbus',
    title: 'Nimbus Cloud',
    desktop: 'Press **{nimbus}{nimbusMouse}** to conjure a springy **Nimbus Cloud** anywhere — bounce Gary over drops or chain into a forward **Gust**!',
    touch: 'Tap **Nimbus** then tap anywhere to bounce Gary over drops — or chain into a **Gust**!',
    highlight: 'nimbus',
    trigger: { kind: 'range', minX: 680, maxX: 1260 },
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
    title: 'Hot-Spring Geysers',
    desktop: 'Cap rumbling vents with **Earth**, plug for a **Cork Pop** with **Boulder**, or catch the launch with **Nimbus** / **Gust**!',
    touch: 'Cap vents with **Earth**, plug for **Cork Pop** with **Boulder**, or catch the launch with **Nimbus** / **Gust**!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 4060, maxX: 4600 },
    complete: { kind: 'pastX', x: 4580 },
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
  const snowballZones: SnowballZoneDef[] = [];
  const geysers: GeyserDef[] = [];

  // =========================================================================
  // ACT 1: SKI-LODGE SLOPES (x = 0 .. 3800, y = 4400 .. 3660)
  // =========================================================================
  surface.push({ x: -400, y: 3700 });
  at(-400, 4400);
  at(660, 4400);

  // 1) Bunny-Slope Roller: frosted downhill ski chute launching over a short crevasse.
  at(880, 4240);
  at(910, 4240);
  at(1180, 4340);
  chasms.push({ x1: 1180, x2: 1360, topY: 4340, floorY: 4680 });
  at(1180, 4680);
  at(1360, 4680);
  at(1360, 4340);
  at(1660, 4320);
  iceZones.push({ x1: 890, x2: 1170 });

  // 2) Snowball Bowl: patrolling bear on the lower apron beneath a wide Growing Snowball chute.
  at(1800, 4195);
  at(2060, 4175);
  bears.push({ minX: 1850, maxX: 2010, y: 4160 });
  at(2900, 3805);
  snowballZones.push({
    fromX: 2050,
    toX: 2860,
    spawn: { x: 2870, y: 3770 },
    minGapMs: 4200,
    maxGapMs: 6000,
  });

  // 3) Slalom Crevasse: iced approach + deep glacial chasm with Goat 1 guarding the landing apron.
  at(3060, 3720);
  at(3320, 3685);
  chasms.push({ x1: 3320, x2: 3530, topY: 3685, floorY: 4035 });
  at(3320, 4035);
  at(3530, 4035);
  at(3530, 3685);
  at(3820, 3660);
  iceZones.push({ x1: 3060, x2: 3310 });
  goats.push({ x: 3700, minX: 3630, maxX: 3770, facing: -1 });

  // =========================================================================
  // ACT 2: THERMAL CREVASSE (x = 3800 .. 8200, y = 3660 .. 2640)
  // =========================================================================
  at(4140, 3500);

  // 4) Boiling Terrace: first Hot-Spring Geyser ahead of a glacial thermal pond.
  at(4680, 3500);
  at(4720, 3592);
  at(4900, 3596);
  at(4940, 3500);
  ponds.push({ x1: 4680, x2: 4940, surfaceY: 3500, bottomY: 3596 });
  at(5080, 3480);
  geysers.push({ x: 4440, periodMs: 5000, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 0 });

  // 5) Double Geyser Canyon: staggered geysers flanking a wide crevasse with Storm 1 on the far rim.
  at(5400, 3305);
  at(5760, 3300);
  chasms.push({ x1: 5760, x2: 5990, topY: 3300, floorY: 3650 });
  at(5760, 3650);
  at(5990, 3650);
  at(5990, 3300);
  at(6650, 3270);
  geysers.push(
    { x: 5600, periodMs: 5200, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 900 },
    { x: 6180, periodMs: 5200, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 2600 },
  );
  storms.push({ x: 6460 });

  // 6) Honey & Snowballs: beehive at the foot of a snowball chute + Goat patrol on the upper terrace.
  at(6850, 3180);
  at(7220, 3145);
  beehives.push({ x: 7020 });
  at(7780, 2860);
  at(8180, 2650);
  snowballZones.push({
    fromX: 7240,
    toX: 8100,
    spawn: { x: 8110, y: 2615 },
    minGapMs: 4100,
    maxGapMs: 5700,
  });
  goats.push({ x: 7900, minX: 7820, maxX: 7980, facing: -1 });

  // =========================================================================
  // ACT 3: AURORA SPIRE (x = 8200 .. 12600, y = 2640 .. 1600)
  // =========================================================================
  at(8640, 2400);

  // 7) Glacier Luge Launch: downhill ice chute with mid-slope Geyser + wide crevasse jump.
  at(8670, 2400);
  at(8980, 2495);
  at(9100, 2495);
  at(9320, 2555);
  chasms.push({ x1: 9320, x2: 9560, topY: 2555, floorY: 2905 });
  at(9320, 2905);
  at(9560, 2905);
  at(9560, 2555);
  at(9820, 2535);
  iceZones.push({ x1: 8650, x2: 9310 });
  geysers.push({ x: 9040, periodMs: 5000, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 1200 });

  // 8) Avalanche Gauntlet: brisk Growing Snowball chute with localized alpine crosswinds.
  at(10050, 2410);
  at(11260, 1855);
  const windZones: WindZoneDef[] = [{ x1: 10050, x2: 11300, dir: -1 }];
  snowballZones.push({
    fromX: 10080,
    toX: 11200,
    spawn: { x: 11210, y: 1820 },
    minGapMs: 3500,
    maxGapMs: 5000,
  });

  // 9) Polar Summit Climax: icy aurora terrace with Geyser 5, Bear 2, and Storm 2 below the rose-gold sun.
  at(11450, 1770);
  at(11820, 1745);
  at(12240, 1715);
  at(12480, 1690);
  iceZones.push({ x1: 11450, x2: 12460 });
  geysers.push({ x: 11640, periodMs: 5200, telegraphMs: 1600, eruptMs: 1100, phaseOffsetMs: 400 });
  bears.push({ minX: 11960, maxX: 12140, y: 1705 });
  storms.push({ x: 12360 });

  // Summit crown & right boundary wall (4400 -> 1600 = 280 m climb).
  at(12600, 1600);
  at(12880, 1595);
  at(13800, 1585);
  at(13800, 900);

  return {
    id: MT_WIPEOUT_LEVEL.id,
    name: MT_WIPEOUT_LEVEL.name,
    subtitle: MT_WIPEOUT_LEVEL.subtitle,
    visualTheme: 'glacier-aurora',
    defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
    surface,
    start: { x: 0, y: 4370 },
    summitX: 12600,
    sun: { x: 12780, y: 1220 },
    biomes: { alpineX: 3800, ridgeX: 8200, blend: 280 },
    review: { speedSeconds: 180, miracleShrines: 6, maxDeaths: 4 },
    ponds,
    bears,
    chasms,
    boulderZones: [],
    snowballZones,
    geysers,
    storms,
    goats,
    beehives,
    iceZones,
    windZones,
    signs: [
      { x: 740, text: 'BUNNY SLOPE', subtitle: 'SKI LIFT OUT OF ORDER SINCE \'96', snowy: true, width: 2.7, rotZ: -0.05 },
      { x: 1760, text: 'SNOWBALL BOWL', subtitle: 'SNOWBALLS GROW — DO NOT HUG', snowy: true, width: 2.75, rotZ: 0.05 },
      { x: 3000, text: 'SLALOM CREVASSE', subtitle: 'WATCH THE GOAT', snowy: true, width: 2.55, rotZ: -0.06 },
      { x: 4160, text: 'BOILING TERRACE', subtitle: 'DO NOT BOIL EGGS IN GEYSER', snowy: true, width: 2.7, rotZ: 0.05 },
      { x: 5360, text: 'THERMAL CANYON', subtitle: 'STEAM & STORMS', snowy: true, width: 2.5, rotZ: -0.05 },
      { x: 6820, text: 'HONEY & SNOW', subtitle: 'CHAOS AHEAD', snowy: true, width: 2.45, rotZ: 0.06 },
      { x: 8520, text: 'GLACIER LUGE', subtitle: 'FULL SEND ONLY', snowy: true, width: 2.5, rotZ: -0.06 },
      { x: 10020, text: 'AVALANCHE CHUTE', subtitle: 'GUSTS & SNOWBALLS', snowy: true, width: 2.6, rotZ: 0.05 },
      { x: 11420, text: 'AURORA SPIRE', subtitle: 'ALMOST THERE', snowy: true, width: 2.5, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 140 },
      { kind: 'brokenSled', x: 310 },
      { kind: 'slalomGate', x: 960, color: 0xe63946 },
      { kind: 'slalomGate', x: 1100, color: 0x38c6e8 },
      { kind: 'hikerSnowman', x: 2240 },
      { kind: 'slalomGate', x: 3140, color: 0xe63946 },
      { kind: 'slalomGate', x: 3250, color: 0x38c6e8 },
      { kind: 'cairn', x: 3920, tone: 0x6f8fa8 },
      { kind: 'singedGear', x: 5180, tone: 0x627e96 },
      { kind: 'crate', x: 5500, stumpX: 5445 },
      { kind: 'brokenSled', x: 6280 },
      { kind: 'oldShrine', x: 6720, tone: 0x7392aa },
      { kind: 'clawedPost', x: 7450 },
      { kind: 'bentSign', x: 7740 },
      { kind: 'closedBarrier', x: 8420 },
      { kind: 'slalomGate', x: 8780, color: 0x38c6e8 },
      { kind: 'slalomGate', x: 9220, color: 0xe63946 },
      { kind: 'cairn', x: 9920, tone: 0x8ea9c2 },
      { kind: 'flattenedCamp', x: 10380 },
      { kind: 'hikerSnowman', x: 11340 },
    ],
    midground: {
      waterfallX: 4820,
      cableCar: { x1: 2400, x2: 7400 },
      cabinX: 9850,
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
  subtitle: 'A polar ski-resort roller-coaster of growing snowballs, hot-spring geysers, and aurora crevasses.',
  posterTheme: 'glacier',
  altitudeM: 280,
  meta: '3 Acts · 9 Set Pieces',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
  build: buildMtWipeoutLevel,
};
