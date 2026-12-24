import type {
  BearDef,
  BeehiveDef,
  BoulderZoneDef,
  CaseFileDef,
  ChomperDef,
  CrumbleBridgeDef,
  GoatDef,
  LavaPitDef,
  LavaVentDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  Pt,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  WindZoneDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_SIZZLE_LOADOUT: readonly PowerKind[] = ['gust', 'tether', 'boulder'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 4004,
  bronzeSeconds: 125,
  silverSeconds: 98,
  goldSeconds: 78,
  deitySeconds: 58,
  splits: [
    { label: 'Act 1 · Canopy Crumble', x: 3920 },
    { label: 'Act 2 · Twin Caldera Bridges', x: 8320 },
    { label: 'Act 3 · Obsidian Gauntlet', x: 11320 },
    { label: 'Caldera Crown', x: 12880 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #004 · THERMAL HAZARD',
  brief: 'Gary got chilly on Mt. Wipeout and heard there is a "giant warm hot tub" atop an active jungle volcano. Watch for hungry chompers, molten pits, arcing magma bombs, and crumbling basalt bridges.',
  epilogue: 'Case closed. Gary dipped one boot in the caldera, pronounced it "toasty," and asked if the sun has a beach. Heaven HR has ordered asbestos beanies.',
  garyQuote: 'ooh spicy soup!!',
  hazards: ['Chompers', 'Lava', 'Magma Bombs', 'Bridges'],
  loadLines: [
    'Cooling the lava (slightly)…',
    'Telling plants not to eat Gary…',
    'Inspecting 1984 bridge bolts…',
    'Issuing asbestos beanies…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 760, z: -2.15, facing: 1, beanie: true, gag: 'sunbathe' },
  { x: 5480, z: -2.2, facing: 1, beanie: false, gag: 'lavaSmore' },
  { x: 13080, z: -1.85, facing: 1, beanie: true, gag: 'palmFan' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mts-tether',
    title: 'Halo Tether',
    desktop: 'Press **{tether}{tetherMouse}** above Gary to swing him across lava — or combine with a forward **Gust** for a **Slingshot**!',
    touch: 'Tap **Tether** above Gary to swing him across lava — or swipe a forward **Gust** for a **Slingshot**!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 780, maxX: 1360 },
    complete: { kind: 'power', power: 'tether' },
  },
  {
    id: 'mts-chomper',
    title: 'Chomper Plants',
    desktop: 'Feed a **Boulder** into an open Chomper for a **Jawbreaker**, stun its jaws with **Gust**, or swing Gary overhead with **Tether**.',
    touch: 'Drop a **Boulder** on a Chomper for a **Jawbreaker**, **Gust** its jaws shut, or swing over with **Tether**.',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 1640, maxX: 2380 },
    complete: { kind: 'pastX', x: 2340 },
  },
  {
    id: 'mts-lava-bridge',
    title: 'Lava & Crumble Bridges',
    desktop: 'Basalt bridges crack under Gary’s boots, and vents lob **Magma Bombs** — intercept bombs with **Tether** or **Boulder** for **Meteor Catch**!',
    touch: 'Basalt bridges crack under Gary, and vents lob **Magma Bombs** — catch them with **Tether** or **Boulder**!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 4120, maxX: 4860 },
    complete: { kind: 'pastX', x: 4840 },
  },
];

export function buildMtSizzleLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 4600;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const bears: BearDef[] = [];
  const boulderZones: BoulderZoneDef[] = [];
  const storms: StormDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const chompers: ChomperDef[] = [];
  const lavaPits: LavaPitDef[] = [];
  const lavaVents: LavaVentDef[] = [];
  const crumbleBridges: CrumbleBridgeDef[] = [];

  // =========================================================================
  // ACT 1: EMERALD TIKI JUNGLE (x = 0 .. 4000, y = 4600 .. 3760)
  // =========================================================================
  surface.push({ x: -400, y: 3900 });
  at(-400, 4600);
  at(900, 4600);

  // 1) Vine Crossing: narrow open Lava Pit introducing Halo Tether swings.
  at(1120, 4540);
  at(1152, 4655);
  at(1288, 4655);
  at(1320, 4540);
  lavaPits.push({ x1: 1120, x2: 1320, surfaceY: 4546, bottomY: 4655 });
  at(1580, 4490);

  // 2) Berry Trap Glade: pair of Chomper Plants + Bear patrolling the exit ledge.
  at(1860, 4370);
  at(2700, 4330);
  chompers.push({ x: 1960, facing: -1 }, { x: 2290, facing: -1 });
  bears.push({ minX: 2490, maxX: 2660, y: 4320 });

  // 3) Canopy Crumble: first Crumbling Basalt Bridge over a jungle lava gorge + Beehive on far bank.
  at(2960, 4090);
  at(3100, 4090);
  at(3100, 4290);
  at(3350, 4290);
  at(3350, 4090);
  lavaPits.push({ x1: 3100, x2: 3350, surfaceY: 4175, bottomY: 4290 });
  crumbleBridges.push({ x1: 3100, x2: 3350, y: 4090 });
  at(3820, 4040);
  beehives.push({ x: 3640 });
  at(4000, 3920);

  // =========================================================================
  // ACT 2: BASALT ASH SLOPES (x = 4000 .. 8400, y = 3920 .. 2760)
  // =========================================================================
  // 4) Magma Mortar Slope: first Lava Vent lobbing arcing Lava Bombs across an ash trail + small Lava Pool.
  at(4520, 3660);
  at(4960, 3580);
  lavaVents.push({
    x: 4860,
    fromX: 4120,
    toX: 4780,
    periodMs: 4600,
    telegraphMs: 1550,
    targetOffsetX: -320,
  });
  at(5040, 3570);
  at(5070, 3685);
  at(5210, 3685);
  at(5240, 3570);
  lavaPits.push({ x1: 5040, x2: 5240, surfaceY: 3576, bottomY: 3685 });
  at(5560, 3520);

  // 5) Chomper & Goat Terrace: Chomper Plant guarding the approach to a charging Mountain Goat.
  at(5860, 3320);
  at(6560, 3260);
  chompers.push({ x: 5980, facing: -1 });
  goats.push({ x: 6360, minX: 6260, maxX: 6460, facing: -1 });

  // 6) Twin Caldera Bridges: two consecutive Crumbling Bridges over a wide molten lake + overhead Storm.
  at(6880, 2980);
  at(7020, 2980);
  at(7020, 3190);
  at(7260, 3190);
  at(7260, 2980);
  lavaPits.push({ x1: 7020, x2: 7260, surfaceY: 3065, bottomY: 3190 });
  crumbleBridges.push({ x1: 7020, x2: 7260, y: 2980 });
  // Mid-lake obsidian pier
  at(7500, 2980);
  at(7500, 3190);
  at(7740, 3190);
  at(7740, 2980);
  lavaPits.push({ x1: 7500, x2: 7740, surfaceY: 3065, bottomY: 3190 });
  crumbleBridges.push({ x1: 7500, x2: 7740, y: 2980 });
  at(8240, 2930);
  storms.push({ x: 8040 });
  at(8400, 2820);

  // =========================================================================
  // ACT 3: MOLTEN CALDERA RIM (x = 8400 .. 13000, y = 2820 .. 1600)
  // =========================================================================
  // 7) Pyroclastic Chute: steep rolling Boulder chute crossed by an arcing Lava Vent.
  at(8560, 2740);
  at(9740, 2360);
  boulderZones.push({
    fromX: 8560,
    toX: 9660,
    spawn: { x: 9690, y: 2325 },
    minGapMs: 4200,
    maxGapMs: 5800,
  });
  lavaVents.push({
    x: 9600,
    fromX: 8660,
    toX: 9450,
    periodMs: 5000,
    telegraphMs: 1550,
    targetOffsetX: -360,
  });

  // 8) Obsidian Gauntlet: Crumbling Bridge -> Chomper -> Lava Vent rhythm section with thermal cross-breeze.
  at(9900, 2200);
  at(10040, 2200);
  at(10040, 2410);
  at(10280, 2410);
  at(10280, 2200);
  lavaPits.push({ x1: 10040, x2: 10280, surfaceY: 2285, bottomY: 2410 });
  crumbleBridges.push({ x1: 10040, x2: 10280, y: 2200 });
  at(10920, 2100);
  chompers.push({ x: 10540, facing: -1 });
  at(11260, 2000);
  lavaVents.push({
    x: 11120,
    fromX: 10440,
    toX: 11000,
    periodMs: 4800,
    telegraphMs: 1550,
    targetOffsetX: -290,
  });
  const windZones: WindZoneDef[] = [{ x1: 9920, x2: 11300, dir: -1 }];

  // 9) Caldera Crown Climax: final wide molten span + twin Lava Vents + Storm Cloud beneath the blazing sun.
  at(11540, 1840);
  at(11680, 1840);
  at(11680, 2060);
  at(11940, 2060);
  at(11940, 1840);
  lavaPits.push({ x1: 11680, x2: 11940, surfaceY: 1925, bottomY: 2060 });
  crumbleBridges.push({ x1: 11680, x2: 11940, y: 1840 });
  at(12580, 1740);
  at(12880, 1680);
  lavaVents.push(
    {
      x: 12360,
      fromX: 11920,
      toX: 12260,
      periodMs: 4900,
      telegraphMs: 1550,
      targetOffsetX: -260,
    },
    {
      x: 12620,
      fromX: 12180,
      toX: 12520,
      periodMs: 5300,
      telegraphMs: 1550,
      targetOffsetX: -270,
    },
  );
  storms.push({ x: 12760 });

  // Summit crown & right boundary wall (4600 -> 1600 = 300 m climb).
  at(13000, 1600);
  at(13300, 1595);
  at(14200, 1585);
  at(14200, 900);

  return {
    id: MT_SIZZLE_LEVEL.id,
    name: MT_SIZZLE_LEVEL.name,
    subtitle: MT_SIZZLE_LEVEL.subtitle,
    visualTheme: 'volcanic-jungle',
    defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
    surface,
    start: { x: 0, y: 4570 },
    summitX: 13000,
    sun: { x: 13180, y: 1220 },
    biomes: { alpineX: 4000, ridgeX: 8400, blend: 280 },
    review: { speedSeconds: 190, miracleShrines: 6, maxDeaths: 4 },
    ponds: [],
    bears,
    chasms: [],
    boulderZones,
    storms,
    goats,
    beehives,
    chompers,
    lavaPits,
    lavaVents,
    crumbleBridges,
    windZones,
    signs: [
      { x: 960, text: 'VINE CROSSING', subtitle: 'HOT SOUP — DO NOT DIP BOOTS', width: 2.7, rotZ: -0.05 },
      { x: 1760, text: 'BERRY GLADE', subtitle: 'PLANTS BITE BACK', width: 2.5, rotZ: 0.05 },
      { x: 2960, text: 'CANOPY CRUMBLE', subtitle: 'BRIDGE INSPECTED 1984', width: 2.65, rotZ: -0.05 },
      { x: 4160, text: 'MAGMA MORTAR', subtitle: 'DUCK FOR HOT ROCKS', width: 2.55, rotZ: 0.05 },
      { x: 5720, text: 'OBSIDIAN SHELF', subtitle: 'SNACKS & HORNS', width: 2.45, rotZ: -0.06 },
      { x: 6880, text: 'CALDERA BRIDGES', subtitle: 'KEEP MOVING', width: 2.55, rotZ: 0.04 },
      { x: 8480, text: 'PYROCLASTIC CHUTE', subtitle: 'BOULDERS & BOMBS', width: 2.7, rotZ: -0.05 },
      { x: 9900, text: 'OBSIDIAN GAUNTLET', subtitle: 'THERMAL UPDRAFTS', width: 2.65, rotZ: 0.05 },
      { x: 11520, text: 'CALDERA CROWN', subtitle: 'ASBESTOS BEANIE ZONE', width: 2.65, rotZ: -0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 150 },
      { kind: 'tikiTotem', x: 420 },
      { kind: 'crate', x: 620, stumpX: 560 },
      { kind: 'tikiTotem', x: 1640 },
      { kind: 'clawedPost', x: 2740 },
      { kind: 'tikiTotem', x: 3500 },
      { kind: 'seismograph', x: 4320 },
      { kind: 'singedGear', x: 5380, tone: 0x5c4238 },
      { kind: 'obsidianSpire', x: 5640 },
      { kind: 'seismograph', x: 6780 },
      { kind: 'oldShrine', x: 7390, tone: 0x544a4c },
      { kind: 'obsidianSpire', x: 8320 },
      { kind: 'closedBarrier', x: 8430 },
      { kind: 'seismograph', x: 9820 },
      { kind: 'obsidianSpire', x: 10740 },
      { kind: 'flattenedCamp', x: 11420 },
      { kind: 'obsidianSpire', x: 12120 },
      { kind: 'tikiTotem', x: 12920 },
    ],
    midground: {
      waterfallX: 3420,
      towerX: 6840,
      cabinX: 9860,
    },
    tutorialSteps: INTRO_MEMOS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
    sprint: SPRINT_TARGETS,
  };
}

export const MT_SIZZLE_LEVEL: LevelEntry = {
  id: 'mt-sizzle',
  name: 'Mt. Sizzle',
  subtitle: 'A volcanic jungle climb of hungry chompers, molten lava pits, arcing magma bombs, and crumbling basalt bridges.',
  posterTheme: 'volcano',
  altitudeM: 300,
  meta: '3 Acts · 9 Set Pieces',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
  build: buildMtSizzleLevel,
};
