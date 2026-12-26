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
  Pt,
  SprintTargets,
  TutorialStepDef,
  UpdraftDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_SIZZLE_LOADOUT: readonly PowerKind[] = ['gust', 'tether', 'boulder'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 4004,
  bronzeSeconds: 102,
  silverSeconds: 80,
  goldSeconds: 62,
  deitySeconds: 46,
  splits: [
    { label: 'Jungle Canopy', x: 3200 },
    { label: 'Great Caldera', x: 7000 },
    { label: 'Volcanic Chimney', x: 10200 },
    { label: 'Crater Rim', x: 11260 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #004 · THERMAL HAZARD',
  brief: 'Gary heard there is a "giant warm hot tub" atop an active jungle volcano. Bounce off giant mushrooms, slingshot out of elastic Chomper vines, cross a vast surging caldera on Halo Tether arcs, and ride volcanic blowholes up the chimney.',
  epilogue: 'Case closed. Gary soared over the crater rim on a thermal plume, called the magma "extra spicy," and asked if the sun has a beach. Heaven HR has ordered asbestos beanies.',
  garyQuote: 'ooh bouncy jungle!!',
  hazards: ['Chompers', 'Caldera Lava', 'Blowholes', 'Lava Bombs'],
  loadLines: [
    'Inflating bouncy jungle mushrooms…',
    'Stretching elastic Chomper vines…',
    'Pressurizing volcanic blowholes…',
    'Issuing asbestos beanies…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 540, z: -2.15, facing: 1, beanie: true, gag: 'sunbathe' },
  { x: 5280, z: -2.2, facing: 1, beanie: false, gag: 'lavaSmore' },
  { x: 11380, z: -1.85, facing: 1, beanie: true, gag: 'palmFan' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mts-chomper',
    title: 'Elastic Chomper & Mushrooms',
    desktop: 'Ride **Jungle Mushrooms** to carry speed! If a **Chomper** snags Gary, **Gust** him free for a slingshot launch or drop **{boulder}** for **Jawbreaker**.',
    touch: 'Ride **Jungle Mushrooms** for speed! If a **Chomper** snags Gary, **Gust** him free or tap **Boulder** for **Jawbreaker**.',
    highlight: 'boulder',
    trigger: { kind: 'range', minX: 620, maxX: 1480 },
    complete: { kind: 'pastX', x: 1460 },
  },
  {
    id: 'mts-tether',
    title: 'Halo Tether Swings',
    desktop: 'Press **{tether}{tetherMouse}** above Gary to swing across lava — chain a forward **Gust** for a **Slingshot**!',
    touch: 'Tap **Tether** above Gary to swing across lava — swipe a forward **Gust** for a **Slingshot**!',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 1480, maxX: 2100 },
    complete: { kind: 'power', power: 'tether' },
  },
  {
    id: 'mts-blowhole',
    title: 'Volcanic Blowholes',
    desktop: 'Avoid the glowing magma core! Ride the wide outer **thermal plume** high into the sky, then latch **{tether}** overhead.',
    touch: 'Avoid the glowing magma core! Ride the wide outer **thermal plume** up, then tap **Tether** overhead.',
    highlight: 'tether',
    trigger: { kind: 'range', minX: 5060, maxX: 5760 },
    complete: { kind: 'pastX', x: 5740 },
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

  // =========================================================================
  // BEAT 1: JUNGLE CANOPY (x = 0 .. 3240)
  // Forgiving mushroom arc -> safe-ground Elastic Chomper intro -> overhead Tether
  // gorge -> combined elastic swing & optional crumble bridge!
  // =========================================================================
  surface.push({ x: -400, y: 3860 });
  at(-400, 4560);
  at(540, 4560);

  // 1) Forgiving Mushroom Launch onto broad Jungle Rock Landing.
  at(860, 4540);
  mushrooms.push({ x: 740, bounceVy: 13.0, bounceVx: 5.8 });
  at(1020, 4445);
  at(1540, 4435); // Broad recoverable rock landing

  // 2) Single Elastic Chomper over recoverable ground (teaches vine tension & Gust/Boulder release safely!).
  chompers.push({ x: 1310, facing: -1 });

  // 3) Overhead Tether Canopy Gorge: Mushroom + open molten gorge + generous landing beyond.
  mushrooms.push({ x: 1500, bounceVy: 12.8, bounceVx: 6.0 });
  at(1580, 4435);
  at(1610, 4620);
  at(1830, 4620);
  at(1860, 4425);
  lavaPits.push({ x1: 1580, x2: 1860, surfaceY: 4485, bottomY: 4620, surgeAmp: 14, surgePeriodMs: 5000 });

  // 4) Elastic Chomper #2 + Optional Recoverable Crumble Bridge -> Mushroom into Great Caldera.
  at(2460, 4340);
  chompers.push({ x: 2220, facing: -1 });
  at(2460, 4530);
  at(2720, 4530);
  at(2720, 4325);
  lavaPits.push({ x1: 2460, x2: 2720, surfaceY: 4410, bottomY: 4530, surgeAmp: 16, surgePeriodMs: 4800, quietLure: true });
  crumbleBridges.push({ x1: 2460, x2: 2720, y: 4332 });
  at(3240, 4150);
  mushrooms.push({ x: 2940, bounceVy: 13.8, bounceVx: 6.2 });

  // =========================================================================
  // BEAT 2: THE GREAT CALDERA (x = 3240 .. 7260)
  // One continuous vast volcanic basin with irregular basalt spires, connected
  // surging waterline (no repeated toe-dipping at every seam!), Blowhole lift,
  // and Mortar arcs creating flight-path choices!
  // =========================================================================
  at(3560, 4135); // Caldera Rim

  // Bay 1 -> Basalt Spire 1 (Thermal Updraft #1)
  at(3580, 4330);
  at(3820, 4330);
  at(3840, 4125);
  at(3880, 4100);
  lavaPits.push({ x1: 3560, x2: 3840, surfaceY: 4215, bottomY: 4330, surgeAmp: 16, surgePeriodMs: 5400, surgePhaseMs: 0 });
  at(4140, 4095);
  updrafts.push({ x: 4000, width: 100, height: 320, style: 'thermal' });

  // Bay 2 -> Basalt Spire 2 (Chomper #3 + Mortar Vent #1 aiming over Bay 2 for flight-path choice)
  at(4160, 4295);
  at(4420, 4295);
  at(4440, 4085);
  at(4490, 4045);
  lavaPits.push({ x1: 4140, x2: 4440, surfaceY: 4175, bottomY: 4295, surgeAmp: 16, surgePeriodMs: 5400, surgePhaseMs: 1100, quietLure: true });
  at(4820, 4035);
  chompers.push({ x: 4650, facing: -1 });
  lavaVents.push({
    x: 4780,
    fromX: 3920,
    toX: 4640,
    periodMs: 4900,
    telegraphMs: 1550,
    targetOffsetX: -390,
    maxSpawns: 3,
  });

  // Bay 3 -> Basalt Spire 3 (Volcanic Blowhole #1 launching high into the caldera sky!)
  at(4840, 4245);
  at(5120, 4245);
  at(5140, 4025);
  at(5200, 3985);
  lavaPits.push({ x1: 4820, x2: 5140, surfaceY: 4115, bottomY: 4245, surgeAmp: 16, surgePeriodMs: 5400, surgePhaseMs: 2200, quietLure: true });
  at(5540, 3975);
  blowholes.push({ x: 5360, height: 420, periodMs: 5600, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 400 });

  // Bay 4 -> Basalt Spire 4 (Mushroom #4 + Mortar Vent #2 aiming over Bay 4)
  at(5560, 4195);
  at(5860, 4195);
  at(5880, 3975);
  at(5940, 3940);
  lavaPits.push({ x1: 5540, x2: 5880, surfaceY: 4065, bottomY: 4195, surgeAmp: 16, surgePeriodMs: 5400, surgePhaseMs: 3300, quietLure: true });
  at(6300, 3930);
  mushrooms.push({ x: 5980, bounceVy: 13.8, bounceVx: 4.5 });
  lavaVents.push({
    x: 6260,
    fromX: 5420,
    toX: 6120,
    periodMs: 5100,
    telegraphMs: 1550,
    targetOffsetX: -410,
    maxSpawns: 3,
  });

  // Bay 5 -> Far Caldera Rim & Breathing Stretch
  at(6320, 4155);
  at(6600, 4155);
  at(6620, 3930);
  at(6680, 3900);
  lavaPits.push({ x1: 6300, x2: 6620, surfaceY: 4020, bottomY: 4155, surgeAmp: 16, surgePeriodMs: 5400, surgePhaseMs: 4400, quietLure: true });
  at(7260, 3740);
  updrafts.push({ x: 6960, width: 100, height: 320, style: 'thermal' });

  // =========================================================================
  // BEAT 3: VOLCANIC CHIMNEY (x = 7260 .. 11260)
  // Steep forward-rising volcanic ledges, tall Blowholes, Mushrooms, finite
  // Mortar arc, and wide headroom for Tether targeting — ZERO lift walls!
  // =========================================================================
  // Lower Chimney: Walkable ramp + Blowhole #2 + Mushroom #5.
  at(7740, 3540);
  at(8180, 3360);
  blowholes.push({ x: 7680, height: 430, periodMs: 5800, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 1200 });
  mushrooms.push({ x: 8040, bounceVy: 13.8, bounceVx: 6.0 });

  // Mid Chimney: Elastic Chomper #4 + Blowhole #3 + Mortar Vent #3 (trajectory choice, finite salvo!).
  at(8660, 3150);
  at(9160, 2945);
  at(9660, 2735);
  chompers.push({ x: 8600, facing: -1 });
  blowholes.push({ x: 9040, height: 440, periodMs: 5600, telegraphMs: 1500, eruptMs: 2200, phaseOffsetMs: 1600 });
  lavaVents.push({
    x: 9600,
    fromX: 8740,
    toX: 9440,
    periodMs: 5200,
    telegraphMs: 1550,
    targetOffsetX: -360,
    maxSpawns: 3,
  });

  // Upper Chimney & High Arc Over the Crater Rim Toward the Sun!
  at(10180, 2515);
  at(10620, 2320);
  mushrooms.push({ x: 10340, bounceVy: 14.4, bounceVx: 6.4 });
  blowholes.push({ x: 10540, height: 440, periodMs: 5400, telegraphMs: 1500, eruptMs: 2300, phaseOffsetMs: 800 });

  // Final Crater Rim Vent Gap: soar high over it from Mushroom #6 / Blowhole #4 / Tether!
  at(10720, 2310);
  at(10750, 2520);
  at(10950, 2520);
  at(10980, 2285);
  lavaPits.push({ x1: 10720, x2: 10980, surfaceY: 2375, bottomY: 2520, surgeAmp: 16, surgePeriodMs: 4600, quietLure: true });

  // Summit Crown & right boundary wall (4560 -> 2220 = 234 m climb).
  at(11260, 2220);
  at(11580, 2215);
  at(12480, 2205);
  at(12480, 1500);

  return {
    id: MT_SIZZLE_LEVEL.id,
    name: MT_SIZZLE_LEVEL.name,
    subtitle: MT_SIZZLE_LEVEL.subtitle,
    visualTheme: 'volcanic-jungle',
    defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
    surface,
    start: { x: 0, y: 4530 },
    summitX: 11260,
    sun: { x: 11440, y: 1840 },
    biomes: { alpineX: 3300, ridgeX: 7260, blend: 280 },
    review: { speedSeconds: 145, miracleShrines: 5, maxDeaths: 3 },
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
    signs: [
      { x: 660, text: 'JUNGLE CANOPY', subtitle: 'BOUNCE & CARRY SPEED', width: 2.65, rotZ: -0.05 },
      { x: 1480, text: 'TETHER GORGE', subtitle: 'SWING OVER HOT SOUP', width: 2.65, rotZ: 0.05 },
      { x: 3380, text: 'GREAT CALDERA', subtitle: 'HOP SPIRES OR FLY HIGH', width: 2.75, rotZ: -0.04 },
      { x: 5220, text: 'BLOWHOLE BASIN', subtitle: 'RIDE OUTER PLUMES UP', width: 2.7, rotZ: 0.05 },
      { x: 7360, text: 'VOLCANIC CHIMNEY', subtitle: 'PLUMES & TETHER ARCS', width: 2.75, rotZ: -0.05 },
      { x: 10240, text: 'CRATER RIM', subtitle: 'HIGH ARC TO THE SUN', width: 2.65, rotZ: 0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 150 },
      { kind: 'tikiTotem', x: 380 },
      { kind: 'crate', x: 480, stumpX: 430 },
      { kind: 'tikiTotem', x: 1200 },
      { kind: 'tikiTotem', x: 2040 },
      { kind: 'seismograph', x: 3440 },
      { kind: 'obsidianSpire', x: 4060 },
      { kind: 'seismograph', x: 5440 },
      { kind: 'oldShrine', x: 6820, tone: 0x544a4c },
      { kind: 'obsidianSpire', x: 7520 },
      { kind: 'seismograph', x: 8420 },
      { kind: 'obsidianSpire', x: 9840 },
      { kind: 'tikiTotem', x: 11180 },
    ],
    midground: {
      waterfallX: 2860,
      towerX: 6860,
      cabinX: 9360,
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
  subtitle: 'An aerial volcanic playground of elastic Chomper vines, bouncy mushrooms, surging caldera spires, and blowholes.',
  posterTheme: 'volcano',
  altitudeM: 235,
  meta: 'Volcanic Aerial · Swings & Plumes',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_SIZZLE_LOADOUT,
  build: buildMtSizzleLevel,
};
