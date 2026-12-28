import type {
  BlowholeDef,
  CaseFileDef,
  ChomperDef,
  CrumbleBridgeDef,
  LavaPitDef,
  LavaVentDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  MushroomDef,
  PlatformDef,
  Pt,
  SprintTargets,
  TutorialStepDef,
  UpdraftDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_SIZZLE_LOADOUT: readonly PowerKind[] = ['gust', 'tether', 'boulder'];

export interface CanopyDropDef {
  readonly id: number;
  readonly kind: 'coconut' | 'gong' | 'lantern';
  readonly x: number;
  readonly y: number;
  readonly deckY: number;
  readonly targetChomperX: number;
}

export interface PumiceRaftDef {
  readonly id: number;
  readonly x: number;
  readonly pitIndex: number;
  readonly surfaceY: number;
  readonly width?: number;
}

export interface PressureLinkDef {
  readonly id: number;
  readonly totemX: number;
  readonly sourceBlowholeX: number;
  readonly superVentX: number;
}

/**
 * Single-source set-piece coordinates shared between the Mt. Sizzle level builder,
 * SizzleRun director, SizzleView renderer, scenery clear-zones, and playtest bot.
 */
export const sizzle = {
  canopyDrops: [
    { id: 0, kind: 'coconut', x: 1280, y: 4302, deckY: 4260, targetChomperX: 1280 },
    { id: 1, kind: 'gong', x: 2240, y: 4202, deckY: 4160, targetChomperX: 2240 },
    { id: 2, kind: 'lantern', x: 8720, y: 3218, deckY: 3175, targetChomperX: 8720 },
  ] as readonly CanopyDropDef[],
  tetherArches: [
    { x: 1755, y: 4215, span: 270 },
    { x: 4040, y: 3925, span: 360 },
    { x: 5900, y: 3860, span: 340 },
    { x: 11220, y: 2230, span: 360 },
  ] as readonly { readonly x: number; readonly y: number; readonly span: number }[],
  springBough: {
    x: 2440,
    y: 4160,
    width: 96,
  },
  welcomeGateX: 3440,
  rafts: [
    { id: 0, x: 3715, pitIndex: 2, surfaceY: 4190 },
    { id: 1, x: 4040, pitIndex: 2, surfaceY: 4190 },
    { id: 2, x: 4365, pitIndex: 2, surfaceY: 4190 },
    { id: 3, x: 5990, pitIndex: 3, surfaceY: 4110 },
    { id: 4, x: 6735, pitIndex: 4, surfaceY: 4045 },
    { id: 5, x: 7125, pitIndex: 4, surfaceY: 4045 },
  ] as readonly PumiceRaftDef[],
  counterweight: {
    craneX: 5190,
    shelfX: 5085,
    shelfY: 3960,
    ladleX: 5195,
    ladleY: 3988,
    bridgeX1: 5212,
    bridgeX2: 5820,
    bridgeDryY: 4062,
    pitSurfaceY: 4110,
    pitIndex: 3,
  },
  pressureLinks: [
    { id: 0, totemX: 8040, sourceBlowholeX: 8160, superVentX: 8500 },
    { id: 1, totemX: 9360, sourceBlowholeX: 9480, superVentX: 9820 },
  ] as readonly PressureLinkDef[],
  craterCork: {
    x: 11180,
    y: 2472,
    width: 184,
    throatX1: 11075,
    throatX2: 11380,
    triggerX: 10840,
    blowholeX: 10860,
    rimX: 11410,
  },
  checkpoints: [1920, 3480, 4640, 6220, 7540, 9220, 10680] as readonly number[],
  clearSpans: [
    [770, 845],
    [960, 1480],
    [1500, 1960],
    [2045, 2480],
    [2840, 3360],
    [4860, 5240],
    [6220, 6560],
    [7520, 7770],
    [7990, 8550],
    [8660, 9180],
    [9310, 9870],
    [9980, 10470],
    [10590, 10910],
    [11060, 11420],
  ] as readonly (readonly [number, number])[],
} as const;

const SPRINT_TARGETS: SprintTargets = {
  seed: 4004,
  bronzeSeconds: 112,
  silverSeconds: 88,
  goldSeconds: 50,
  deitySeconds: 38,
  splits: [
    { label: 'Stacked Canopy', x: 3520 },
    { label: 'Caldera Spa', x: 7800 },
    { label: 'Pressure Chimney', x: 10720 },
    { label: 'Crater Rim', x: 12200 },
  ],
};

const CHAPTER = { intro: '004A', ending: '004B', handoff: 22.8 } as const;

const CASE_FILE: CaseFileDef = {
  code: 'CASE #004 · THERMAL HAZARD',
  brief: 'Gary heard this active jungle volcano is a "luxury hot-tub spa." Chain stacked bamboo canopy drops, hoist the sunken Tiki Spa bridge over surging caldera rafts, plug linked pressure vents to fire towering super-plumes, and ride the Crater Cork straight into the sun.',
  epilogue: 'Case closed. Gary uncorked the crater rim on a turquoise thermal plume, rated the magma hot tub "five stars, very spicy," and asked for a poolside towel. Heaven HR has issued asbestos flip-flops.',
  garyQuote: 'ooh warm jacuzzi!!',
  hazards: ['Chompers', 'Caldera Spa', 'Linked Vents', 'Lava Bombs'],
  loadLines: [
    'Hanging coconuts over hungry Chompers…',
    'Floating pumice rafts on the hot tub…',
    'Linking volcanic pressure plumbing…',
    'Wedging the Grand Crater Cork…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 540, z: -2.15, facing: 1, beanie: true, gag: 'sunbathe' },
  { x: 5060, z: -2.2, facing: 1, beanie: false, gag: 'lavaSmore' },
  { x: 12320, z: -1.85, facing: 1, beanie: true, gag: 'palmFan' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mts-chomper',
    title: 'Stacked Canopy & Drops',
    desktop: 'Bounce onto the **High Canopy** or knock hanging **Coconuts** into **Chompers** with **Gust** or **{boulder}** for **Jawbreaker**.',
    touch: 'Bounce onto the **High Canopy** or knock hanging **Coconuts** into **Chompers** with **Gust** or **Boulder**.',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 620, maxX: 1460 },
    complete: { kind: 'pastX', x: 1440 },
  },
  {
    id: 'mts-tether',
    title: 'Halo Tether Swings',
    desktop: 'Press **{tether}{tetherMouse}** above Gary at the brass arch to swing across lava — chain a forward **Gust** for a **Slingshot**!',
    touch: 'Tap **Tether** above Gary at the brass arch to swing across lava — swipe a forward **Gust** for a **Slingshot**!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 1460, maxX: 2150 },
    complete: { kind: 'power', power: 'tether' },
  },
  {
    id: 'mts-blowhole',
    title: 'Thermal Plumes & Linked Vents',
    desktop: 'Ride outer **thermal plumes** high onto the **Spa Gazebo** — and plug uphill **Blowholes** to supercharge linked **Super-Vents**!',
    touch: 'Ride outer **thermal plumes** onto the **Spa Gazebo** — plug uphill **Blowholes** to fire linked **Super-Vents**!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 6200, maxX: 6780 },
    complete: { kind: 'pastX', x: 6740 },
  },
];

export function buildMtSizzleLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 4560;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const chompers: ChomperDef[] = [];
  const lavaPits: LavaPitDef[] = [];
  const blowholes: BlowholeDef[] = [];
  const lavaVents: LavaVentDef[] = [];
  const crumbleBridges: CrumbleBridgeDef[] = [];
  const mushrooms: MushroomDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const platforms: PlatformDef[] = [];

  // =========================================================================
  // ZONE 1: THE STACKED JUNGLE CANOPY (x = 0 .. 3600)
  // Two real playable altitudes (High Bamboo Canopy vs. Floor Chompers) with
  // droppable coconuts/gongs, brass Tether Gorge, and Bamboo Spring-Bough!
  // =========================================================================
  surface.push({ x: -400, y: 3860 });
  at(-400, 4560);
  at(540, 4560);

  // 1) Launch Mushroom #1 -> High Canopy Deck #1 (above Chomper #1 + Hanging Coconut #1).
  at(860, 4540);
  mushrooms.push({ x: 805, bounceVy: 15.4, bounceVx: 6.4 });
  at(1080, 4455);
  at(1580, 4440);
  platforms.push({ x1: 960, x2: 1480, y: 4260, thickness: 18, style: 'bamboo' });
  chompers.push({ x: 1280, facing: -1 });

  // 2) Tether Canopy Gorge: Mushroom #2 + LavaPit #0 + overhead Brass Tether Arch.
  mushrooms.push({ x: 1520, bounceVy: 11.4, bounceVx: 4.8 });
  at(1600, 4440);
  at(1638, 4620);
  at(1842, 4620);
  at(1880, 4430);
  lavaPits.push({ x1: 1600, x2: 1880, surfaceY: 4485, bottomY: 4620, surgeAmp: 12, surgePeriodMs: 5000 });

  // 3) Double-Tier Canopy Gauntlet: Launch Mushroom #2b -> High Canopy Deck #2 + Hanging Tiki Gong #2 +
  //    Bamboo Spring-Bough over Chomper #2, launching clean over Basalt Crumble Bridge & LavaPit #1 onto Deck #3!
  at(1980, 4415);
  mushrooms.push({ x: 1945, bounceVy: 15.4, bounceVx: 6.2 });
  at(2480, 4330);
  platforms.push({ x1: 2045, x2: 2460, y: 4160, thickness: 18, style: 'bamboo' });
  chompers.push({ x: 2240, facing: -1 });
  at(2515, 4530);
  at(2705, 4530);
  at(2740, 4325);
  lavaPits.push({ x1: 2480, x2: 2740, surfaceY: 4410, bottomY: 4530, surgeAmp: 14, surgePeriodMs: 4800, quietLure: true });
  crumbleBridges.push({ x1: 2480, x2: 2740, y: 4332, collapseMs: 1200, style: 'basalt' });
  at(3440, 4160);
  platforms.push({ x1: 2990, x2: 3340, y: 4035, thickness: 18, style: 'bamboo' });
  mushrooms.push({ x: 2880, bounceVy: 15.2, bounceVx: 6.2 });
  chompers.push({ x: 3380, facing: -1 });
  at(3620, 4160); // Caldera Spa Rim

  // =========================================================================
  // ZONE 2: THE LIVING CALDERA SPA (x = 3600 .. 7900)
  // One continuous surging molten cauldron bridged by Sinking Pumice Rafts,
  // the Tiki Counterweight Causeway, and the overhead Sun-Deck Spa Gazebo!
  // =========================================================================
  // 2A) Bay A: Flush-entry Sinking Pumice Rafts (#0, #1, #2) + Thermal Updraft #1.
  at(3660, 4340);
  at(4420, 4340);
  at(4460, 4165);
  at(4540, 4120);
  at(4720, 4085);
  lavaPits.push({ x1: 3620, x2: 4460, surfaceY: 4190, bottomY: 4340, surgeAmp: 12, surgePeriodMs: 5200, surgePhaseMs: 0, quietLure: true });
  updrafts.push({ x: 4202, width: 115, height: 340, style: 'thermal' });

  // Islet A: Chomper #3 + Tiki Counterweight Crane (notched basalt rock + Magma Ladle).
  at(5220, 4065);
  chompers.push({ x: 4920, facing: -1 });

  // 2B) Bay B: Flush-hoisted Stone Spa Bridge (5212..5770) + Pumice Raft #3 (6020) under Mortar Vent #1.
  at(5260, 4270);
  at(6080, 4270);
  at(6120, 4085);
  at(6220, 4025);
  lavaPits.push({ x1: 5220, x2: 6120, surfaceY: 4110, bottomY: 4270, surgeAmp: 12, surgePeriodMs: 5200, surgePhaseMs: 1700, quietLure: true });

  // Islet B: Mortar Vent #1 (aims back over Causeway) + Blowhole #1 launching onto the Spa Gazebo.
  at(6640, 4020);
  lavaVents.push({
    x: 6280,
    fromX: 5150,
    toX: 6120,
    periodMs: 4100,
    telegraphMs: 1450,
    targetOffsetX: -390,
    maxSpawns: 5,
  });
  blowholes.push({ x: 6500, height: 360, periodMs: 5600, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 300 });

  // 2C) Bay C: Overhead Sun-Deck Spa Gazebo (6730..7180) + flush Pumice Rafts #4/#5 + Thermal Updraft #2.
  at(6680, 4215);
  at(7180, 4215);
  at(7220, 4015);
  at(7380, 3965);
  lavaPits.push({ x1: 6640, x2: 7220, surfaceY: 4045, bottomY: 4215, surgeAmp: 12, surgePeriodMs: 5200, surgePhaseMs: 3400, quietLure: true });
  platforms.push({ x1: 6730, x2: 7180, y: 3845, thickness: 18, style: 'bamboo', role: 'gazebo' });
  updrafts.push({ x: 6930, width: 92, height: 350, style: 'thermal' });

  // Far Caldera Beach & Mortar Vent #2 + Launch Mushroom #4 into Chimney.
  at(7900, 3780);
  lavaVents.push({
    x: 7580,
    fromX: 6400,
    toX: 7360,
    periodMs: 3900,
    telegraphMs: 1450,
    targetOffsetX: -410,
    maxSpawns: 5,
  });
  mushrooms.push({ x: 7720, bounceVy: 13.8, bounceVx: 6.0 });

  // =========================================================================
  // ZONE 3: THE PRESSURIZED CHIMNEY (x = 7900 .. 12200)
  // Two Linked Pressure-Vent pairs (plug Blowhole A -> fire Super-Vent B up
  // onto Obsidian Terraces over Magma Spill Trenches) + Grand Crater Cork!
  // =========================================================================
  // Lower Chimney: Pressure Link #1 (Totem #1 8040 + Blowhole #2 8160 -> Super-Vent B1 8500 -> Terrace #1).
  at(8440, 3550);
  at(8780, 3405);
  at(8820, 3400);
  at(8855, 3515);
  at(9085, 3515);
  at(9120, 3320);
  lavaPits.push({ x1: 8820, x2: 9120, surfaceY: 3418, bottomY: 3515, surgeAmp: 8, surgePeriodMs: 4800, quietLure: true });
  blowholes.push({ x: 8160, height: 410, periodMs: 5800, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 900 });
  platforms.push({ x1: 8660, x2: 9180, y: 3175, thickness: 18, style: 'basalt' });
  chompers.push({ x: 8720, facing: -1 });

  // Mid Chimney: Pressure Link #2 (Totem #2 9360 + Blowhole #3 9480 -> Super-Vent B2 9820 -> Terrace #2) + Mortar #3.
  at(9680, 3025);
  at(9980, 2895);
  at(10020, 2890);
  at(10055, 3005);
  at(10295, 3005);
  at(10330, 2790);
  at(10520, 2705);
  at(10980, 2470);
  lavaPits.push({ x1: 10020, x2: 10330, surfaceY: 2908, bottomY: 3005, surgeAmp: 8, surgePeriodMs: 4600, quietLure: true });
  blowholes.push({ x: 9480, height: 420, periodMs: 5600, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 1400 });
  platforms.push({ x1: 9980, x2: 10460, y: 2615, thickness: 18, style: 'basalt' });
  chompers.push({ x: 9910, facing: -1 });
  mushrooms.push({ x: 10420, bounceVy: 13.8, bounceVx: 6.0 });
  lavaVents.push({
    x: 10640,
    fromX: 9660,
    toX: 10520,
    periodMs: 4100,
    telegraphMs: 1450,
    targetOffsetX: -390,
    maxSpawns: 5,
  });

  // Crater Rim Finale: Blowhole #4 + Crater Throat LavaPit #7 with flush-boardable Grand Crater Cork (11180) + Mortar Vent #4!
  blowholes.push({ x: 10860, height: 360, periodMs: 5400, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 600 });
  at(11075, 2470);
  at(11105, 2680);
  at(11345, 2680);
  at(11380, 2435);
  lavaPits.push({ x1: 11075, x2: 11380, surfaceY: 2530, bottomY: 2680, surgeAmp: 12, surgePeriodMs: 4600, quietLure: true });
  lavaVents.push({
    x: 11480,
    fromX: 10680,
    toX: 11320,
    periodMs: 4200,
    telegraphMs: 1450,
    targetOffsetX: -300,
    maxSpawns: 4,
  });

  // Summit Crown & right boundary wall (4560 -> 2160 = 240 m climb).
  at(11700, 2295);
  at(12200, 2160);
  at(12520, 2155);
  at(13360, 2145);
  at(13360, 1440);

  return {
    id: MT_SIZZLE_LEVEL.id,
    name: MT_SIZZLE_LEVEL.name,
    subtitle: MT_SIZZLE_LEVEL.subtitle,
    chapter: CHAPTER,
    hasStoryCamp: true,
    sizzle: true,
    visualTheme: 'volcanic-jungle',
    defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
    surface,
    start: { x: 0, y: 4530 },
    summitX: 12200,
    sun: { x: 12380, y: 1780 },
    biomes: { alpineX: 3600, ridgeX: 7900, blend: 280 },
    review: { speedSeconds: 155, miracleShrines: 5, maxDeaths: 3 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    storms: [],
    chompers,
    lavaPits,
    blowholes,
    lavaVents,
    crumbleBridges,
    mushrooms,
    updrafts,
    platforms,
    signs: [
      { x: 660, text: 'STACKED CANOPY', subtitle: 'BOUNCE HIGH OR DROP NUTS', width: 2.75, rotZ: -0.05 },
      { x: 1568, text: 'TETHER GORGE', subtitle: 'SWING THE BRASS ARCH', width: 2.65, rotZ: 0.05 },
      { x: 3560, text: 'HOT TUB SPA', subtitle: 'RAFTS SINK · KEEP MOVING', width: 2.8, rotZ: -0.04 },
      { x: 4780, text: 'SPA CRANE', subtitle: 'WEIGH LADLE TO RAISE BRIDGE', width: 2.85, rotZ: 0.04 },
      { x: 7870, text: 'PRESSURE CHIMNEY', subtitle: 'PLUG VENT A · FIRE VENT B', width: 2.85, rotZ: -0.05 },
      { x: 10760, text: 'CRATER CORK', subtitle: 'POP THE PLUG TO THE SUN', width: 2.75, rotZ: 0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 205 },
      { kind: 'tikiTotem', x: 380 },
      { kind: 'crate', x: 480, stumpX: 430 },
      { kind: 'tikiTotem', x: 1900 },
      { kind: 'seismograph', x: 3520 },
      { kind: 'tikiTotem', x: 4660 },
      { kind: 'seismograph', x: 6380 },
      { kind: 'obsidianSpire', x: 7420 },
      { kind: 'oldShrine', x: 7620, tone: 0x544a4c },
      { kind: 'seismograph', x: 9220 },
      { kind: 'oldShrine', x: 9285, tone: 0x453b45 },
      { kind: 'obsidianSpire', x: 10680 },
      { kind: 'obsidianSpire', x: 11620 },
      { kind: 'tikiTotem', x: 12080 },
    ],
    midground: {
      waterfallX: 2920,
      towerX: 7620,
      cabinX: 9880,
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
  subtitle: 'A stacked volcanic hot-tub spa of bouncy canopies, sinking caldera rafts, counterweight bridges, and linked pressure vents.',
  posterTheme: 'volcano',
  altitudeM: 240,
  meta: 'Volcanic Spa · Vertical & Pressure',
  danger: 3,
  caseFile: CASE_FILE,
  chapter: CHAPTER,
  hasStoryCamp: true,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
  build: buildMtSizzleLevel,
};
