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
  MovingPlatformDef,
  MushroomDef,
  Pt,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  UpdraftDef,
  WindZoneDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_SIZZLE_LOADOUT: readonly PowerKind[] = ['gust', 'tether', 'boulder'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 4004,
  bronzeSeconds: 114,
  silverSeconds: 90,
  goldSeconds: 70,
  deitySeconds: 52,
  splits: [
    { label: 'Act 1 · Jungle Canopy', x: 3700 },
    { label: 'Act 2 · Surging Caldera', x: 7160 },
    { label: 'Act 3 · Basalt Chimney', x: 9800 },
    { label: 'Caldera Crown', x: 11600 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #004 · THERMAL HAZARD',
  brief: 'Gary got chilly on Mt. Wipeout and heard there is a "giant warm hot tub" atop an active jungle volcano. Bounce off giant jungle mushrooms, swing across a surging molten caldera on thermal updrafts, and intercept arcing magma bombs.',
  epilogue: 'Case closed. Gary dipped one boot in the caldera, pronounced it "toasty," and asked if the sun has a beach. Heaven HR has ordered asbestos beanies.',
  garyQuote: 'ooh spicy soup!!',
  hazards: ['Chompers', 'Lava', 'Magma Bombs', 'Bridges'],
  loadLines: [
    'Cooling the surging caldera (slightly)…',
    'Telling plants not to eat Gary…',
    'Inflating bouncy jungle mushrooms…',
    'Issuing asbestos beanies…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 660, z: -2.15, facing: 1, beanie: true, gag: 'sunbathe' },
  { x: 5360, z: -2.2, facing: 1, beanie: false, gag: 'lavaSmore' },
  { x: 11720, z: -1.85, facing: 1, beanie: true, gag: 'palmFan' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mts-tether',
    title: 'Halo Tether Slingshot',
    desktop: 'Press **{tether}{tetherMouse}** above Gary to swing across lava — or chain with a forward **Gust** for a **Slingshot**!',
    touch: 'Tap **Tether** above Gary to swing across lava — or swipe a forward **Gust** for a **Slingshot**!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 720, maxX: 1320 },
    complete: { kind: 'power', power: 'tether' },
  },
  {
    id: 'mts-chomper',
    title: 'Chompers & Jungle Mushrooms',
    desktop: 'Bounce off **Giant Jungle Mushrooms** right over Chompers, drop a **Boulder** for **Jawbreaker**, or swing overhead with **Tether**.',
    touch: 'Bounce off **Jungle Mushrooms** over Chompers, drop a **Boulder** for **Jawbreaker**, or swing with **Tether**.',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 1520, maxX: 2260 },
    complete: { kind: 'pastX', x: 2220 },
  },
  {
    id: 'mts-caldera',
    title: 'Surging Caldera & Updrafts',
    desktop: 'Sprint **Crumble Bridges** above surging magma — or ride rising **Thermal Updrafts** straight into **Halo Tether** swing chains!',
    touch: 'Sprint **Crumble Bridges** above surging magma — or ride **Thermal Updrafts** into **Tether** swing chains!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 4720, maxX: 5400 },
    complete: { kind: 'pastX', x: 5480 },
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
  const mushrooms: MushroomDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];

  // =========================================================================
  // ACT 1: EMERALD TIKI JUNGLE & BOUNCY MUSHROOMS (x = 0 .. 3700)
  // Zero floating platforms — organic jungle mushrooms launch Gary into Tether air!
  // =========================================================================
  surface.push({ x: -400, y: 3900 });
  at(-400, 4600);
  at(680, 4600);

  // 1) Canopy Gorge Drop: dramatic opening Lava Gorge built for Halo Tether Slingshot.
  at(920, 4490);
  at(1040, 4490);
  at(1070, 4655);
  at(1250, 4655);
  at(1280, 4490);
  lavaPits.push({ x1: 1040, x2: 1280, surfaceY: 4510, bottomY: 4655 });

  // 2) Berry Trap Glade: Chomper pair + Bear, with rooted Giant Jungle Mushroom springboards!
  at(1600, 4450);
  at(2580, 4390);
  mushrooms.push({ x: 1660, bounceVy: 12.8, bounceVx: 5.4 });
  chompers.push({ x: 1850, facing: -1 }, { x: 2180, facing: -1 });
  bears.push({ minX: 2360, maxX: 2510, y: 4380 });

  // 3) Canopy Crumble Gorge: Mushroom launch pad + Crumble Bridge + Beehive on far bank.
  at(2880, 4255);
  at(2960, 4255);
  at(2960, 4455);
  at(3220, 4455);
  at(3220, 4255);
  mushrooms.push({ x: 2880, bounceVy: 13.4, bounceVx: 5.8 });
  lavaPits.push({ x1: 2960, x2: 3220, surfaceY: 4340, bottomY: 4455, surgeAmp: 18, surgePeriodMs: 4800 });
  crumbleBridges.push({ x1: 2960, x2: 3220, y: 4255 });
  at(3560, 4220);
  beehives.push({ x: 3420 });
  at(3700, 4155);

  // =========================================================================
  // ACT 2: THE SURGING MOLTEN CALDERA (x = 3700 .. 7160)
  // 1,640 px volcanic lake of basalt spires, breathing magma tides, rapid
  // Crumble Bridges, and rising Thermal Updrafts for Halo Tether swings!
  // =========================================================================
  // 4) Magma Mortar Approach: arcing Lava Vent + Chomper & Goat rim.
  at(4220, 3925);
  at(4540, 3785);
  at(4960, 3620);
  lavaVents.push({
    x: 4540,
    fromX: 3820,
    toX: 4460,
    periodMs: 4600,
    telegraphMs: 1550,
    targetOffsetX: -320,
  });
  chompers.push({ x: 4340, facing: -1 });
  goats.push({ x: 4720, minX: 4640, maxX: 4800, facing: -1 });

  // 5) Surging Caldera Gorge (4 breathing molten bays + basalt spires + 2 volcanic thermal updrafts!).
  at(5000, 3620);
  at(5000, 3820);
  at(5280, 3820);
  at(5280, 3620);
  lavaPits.push({ x1: 5000, x2: 5280, surfaceY: 3705, bottomY: 3820, surgeAmp: 22, surgePeriodMs: 5200, surgePhaseMs: 0 });
  crumbleBridges.push({ x1: 5000, x2: 5280, y: 3620 });

  // Basalt Spire 1 (Thermal Updraft 1 launches straight into Tether swing!) -> Bay 2 (Open molten bay)
  at(5460, 3620);
  updrafts.push({ x: 5370, width: 92, height: 300, style: 'thermal' });
  at(5488, 3820);
  at(5652, 3820);
  at(5680, 3620);
  lavaPits.push({ x1: 5460, x2: 5680, surfaceY: 3655, bottomY: 3820, surgeAmp: 18, surgePeriodMs: 5200, surgePhaseMs: 1300 });

  // Basalt Spire 2 (Chomper) -> Bay 3 (Crumble Bridge 3)
  at(5880, 3620);
  chompers.push({ x: 5780, facing: -1 });
  at(5880, 3820);
  at(6160, 3820);
  at(6160, 3620);
  lavaPits.push({ x1: 5880, x2: 6160, surfaceY: 3705, bottomY: 3820, surgeAmp: 22, surgePeriodMs: 5200, surgePhaseMs: 2600 });
  crumbleBridges.push({ x1: 5880, x2: 6160, y: 3620 });

  // Basalt Spire 3 (Storm 1 + Thermal Updraft 2) -> Bay 4 (Crumble Bridge 4)
  at(6360, 3620);
  storms.push({ x: 6260 });
  at(6360, 3820);
  at(6640, 3820);
  at(6640, 3620);
  lavaPits.push({ x1: 6360, x2: 6640, surfaceY: 3705, bottomY: 3820, surgeAmp: 22, surgePeriodMs: 5200, surgePhaseMs: 3900 });
  crumbleBridges.push({ x1: 6360, x2: 6640, y: 3620 });

  at(7160, 3450);
  lavaVents.push({
    x: 7100,
    fromX: 6680,
    toX: 7040,
    periodMs: 4900,
    telegraphMs: 1550,
    targetOffsetX: -270,
  });

  // =========================================================================
  // ACT 3: PYROCLASTIC CHUTE, BASALT CHIMNEY & CALDERA CROWN (x = 7160 .. 11600)
  // =========================================================================
  // 6) Pyroclastic Chute: rolling Boulders + arcing Lava Vent.
  at(7300, 3390);
  at(8340, 2940);
  boulderZones.push({
    fromX: 7300,
    toX: 8260,
    spawn: { x: 8290, y: 2905 },
    minGapMs: 4200,
    maxGapMs: 5800,
  });
  lavaVents.push({
    x: 8200,
    fromX: 7480,
    toX: 8060,
    periodMs: 5000,
    telegraphMs: 1550,
    targetOffsetX: -340,
  });

  // 7) Basalt Chimney Steps: twin flush weight-triggered Basalt Lifts + volcanic Thermal Updraft fissures!
  at(8600, 2940);
  at(8601, 2825);
  movingPlatforms.push({
    x1: 8542,
    y1: 2944,
    x2: 8542,
    y2: 2832,
    width: 108,
    travelMs: 1200,
    trigger: 'weight',
    style: 'basalt',
  });
  updrafts.push({ x: 8420, width: 92, height: 260, style: 'thermal' });

  // Mid-Chimney Crumble Bridge + Chomper -> Basalt Lift 2
  at(8800, 2825);
  at(8800, 3030);
  at(9060, 3030);
  at(9060, 2825);
  lavaPits.push({ x1: 8800, x2: 9060, surfaceY: 2910, bottomY: 3030, surgeAmp: 20, surgePeriodMs: 4800 });
  crumbleBridges.push({ x1: 8800, x2: 9060, y: 2825 });
  at(9360, 2825);
  chompers.push({ x: 9160, facing: -1 });
  at(9361, 2710);
  movingPlatforms.push({
    x1: 9302,
    y1: 2829,
    x2: 9302,
    y2: 2717,
    width: 108,
    travelMs: 1200,
    trigger: 'weight',
    style: 'basalt',
  });

  // 8) Caldera Crown Climax: thermal crosswind -> final Crumble Bridge + Updraft -> twin Lava Vents & Storm!
  const windZones: WindZoneDef[] = [{ x1: 9400, x2: 10240, dir: -1 }];
  at(10040, 2410);
  at(10120, 2410);
  at(10120, 2620);
  at(10380, 2620);
  at(10380, 2410);
  updrafts.push({ x: 10040, width: 88, height: 270, style: 'thermal' });
  lavaPits.push({ x1: 10120, x2: 10380, surfaceY: 2495, bottomY: 2620, surgeAmp: 22, surgePeriodMs: 4600 });
  crumbleBridges.push({ x1: 10120, x2: 10380, y: 2410 });

  at(11240, 2220);
  at(11600, 2120);
  lavaVents.push(
    {
      x: 10940,
      fromX: 10440,
      toX: 10840,
      periodMs: 4900,
      telegraphMs: 1550,
      targetOffsetX: -270,
    },
    {
      x: 11240,
      fromX: 10760,
      toX: 11140,
      periodMs: 5300,
      telegraphMs: 1550,
      targetOffsetX: -270,
    },
  );
  storms.push({ x: 11420 });

  // Summit crown & right boundary wall (4600 -> 2120 = 248 m climb).
  at(11900, 2115);
  at(12780, 2105);
  at(12780, 1400);

  return {
    id: MT_SIZZLE_LEVEL.id,
    name: MT_SIZZLE_LEVEL.name,
    subtitle: MT_SIZZLE_LEVEL.subtitle,
    visualTheme: 'volcanic-jungle',
    defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
    surface,
    start: { x: 0, y: 4570 },
    summitX: 11600,
    sun: { x: 11780, y: 1740 },
    biomes: { alpineX: 3700, ridgeX: 7160, blend: 280 },
    review: { speedSeconds: 175, miracleShrines: 6, maxDeaths: 4 },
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
    mushrooms,
    updrafts,
    windZones,
    movingPlatforms,
    signs: [
      { x: 860, text: 'CANOPY GORGE', subtitle: 'HOT SOUP — SWING OVER', width: 2.7, rotZ: -0.05 },
      { x: 1580, text: 'MUSHROOM GLADE', subtitle: 'BOUNCE OVER CHOMPERS', width: 2.65, rotZ: 0.05 },
      { x: 2800, text: 'CANOPY CRUMBLE', subtitle: 'BRIDGE INSPECTED 1984', width: 2.65, rotZ: -0.05 },
      { x: 3920, text: 'MAGMA MORTAR', subtitle: 'DUCK FOR HOT ROCKS', width: 2.55, rotZ: 0.05 },
      { x: 4920, text: 'SURGING CALDERA', subtitle: 'RIDE THERMAL UPDRAFTS', width: 2.75, rotZ: -0.04 },
      { x: 7220, text: 'PYROCLASTIC CHUTE', subtitle: 'BOULDERS & BOMBS', width: 2.7, rotZ: 0.05 },
      { x: 8400, text: 'BASALT CHIMNEY', subtitle: 'THERMAL FISSURES & LIFTS', width: 2.7, rotZ: -0.05 },
      { x: 9960, text: 'CALDERA CROWN', subtitle: 'ASBESTOS BEANIE ZONE', width: 2.65, rotZ: 0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 150 },
      { kind: 'tikiTotem', x: 420 },
      { kind: 'crate', x: 580, stumpX: 520 },
      { kind: 'tikiTotem', x: 1540 },
      { kind: 'clawedPost', x: 2660 },
      { kind: 'tikiTotem', x: 3340 },
      { kind: 'seismograph', x: 4060 },
      { kind: 'obsidianSpire', x: 4860 },
      { kind: 'seismograph', x: 5360 },
      { kind: 'oldShrine', x: 6260, tone: 0x544a4c },
      { kind: 'obsidianSpire', x: 6980 },
      { kind: 'closedBarrier', x: 7120 },
      { kind: 'seismograph', x: 8400 },
      { kind: 'obsidianSpire', x: 9440 },
      { kind: 'flattenedCamp', x: 9960 },
      { kind: 'obsidianSpire', x: 10760 },
      { kind: 'tikiTotem', x: 11520 },
    ],
    midground: {
      waterfallX: 3320,
      towerX: 6760,
      cabinX: 9600,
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
  subtitle: 'A surging volcanic caldera of bouncy jungle mushrooms, thermal updrafts, chompers, and Tether swings.',
  posterTheme: 'volcano',
  altitudeM: 250,
  meta: '3 Acts · Surging Caldera',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
  build: buildMtSizzleLevel,
};
