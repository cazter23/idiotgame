import type {
  BearDef,
  BeehiveDef,
  BoulderZoneDef,
  CaseFileDef,
  ChasmDef,
  GoatDef,
  IceZoneDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  PlatformDef,
  PondDef,
  Pt,
  ScreeZoneDef,
  SprintTargets,
  StormDef,
  TutorialStepDef,
  WindZoneDef,
} from '../level';

const SPRINT_TARGETS: SprintTargets = {
  seed: 2002,
  bronzeSeconds: 120,
  silverSeconds: 95,
  goldSeconds: 75,
  deitySeconds: 58,
  splits: [
    { label: 'Act 1 · Goat Gorge', x: 2700 },
    { label: 'Act 2 · Ice Luge', x: 5200 },
    { label: 'Act 3 · Gale Ridge', x: 8300 },
    { label: 'Summit Spire', x: 10460 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #002 · PROBATION EXTENDED',
  brief: 'Gary has escalated to a three-act storm gauntlet of bees, rude goats, icy drops, and alpine gales. HR reminds you that smiting Gary still counts as a workplace incident.',
  epilogue: 'Case closed. Gary is now asking where to buy a sled. Heaven HR has pre-approved your overtime.',
  garyQuote: 'bigger sun!! gotta go!!',
  hazards: ['Bees', 'Goats', 'Ice', 'Gales', 'Storm'],
  loadLines: [
    'Bribing the bees…',
    'Negotiating with the goat…',
    'Waxing the ice slope…',
    'Filing overtime paperwork…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 760, z: -2.1, facing: 1, beanie: true, gag: 'honeyHeist' },
  { x: 4210, z: -2.2, facing: 1, beanie: true, gag: 'sled' },
  { x: 11260, z: -1.8, facing: 1, beanie: true, gag: 'staticSummit' },
];

/** One-line Heaven HR intro memos for the four signature mechanics on Mt. Blunder. */
const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtb-bees',
    title: 'Angry Bees',
    desktop: '**Gust the bee swarm** to scatter it — or drop **{boulder}{boulderMouse}** on the hive early.',
    touch: '**Gust the bee swarm** to scatter it — or tap **Boulder** on the hive early.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 520, maxX: 1080 },
    complete: { kind: 'pastX', x: 1060 },
  },
  {
    id: 'mtb-goats',
    title: 'Mountain Goats',
    desktop: 'Use **{earth}** (**{earthMouse}**) to bonk charging goats — or **gust** them back.',
    touch: 'Tap **Earth** to bonk charging goats — or **gust** them back.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 1980, maxX: 2500 },
    complete: { kind: 'pastX', x: 2480 },
  },
  {
    id: 'mtb-ice',
    title: 'Slippery Ice',
    desktop: 'Low traction on **ice** — use **gentle gusts** or raise a **{earth}** brake wall.',
    touch: 'Low traction on **ice** — use **gentle gusts** or tap **Earth** as a brake wall.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 3980, maxX: 4560 },
    complete: { kind: 'pastX', x: 4540 },
  },
  {
    id: 'mtb-wind',
    title: 'Alpine Gales',
    desktop: 'Headwind gusts push Gary back — plant a **{earth}** pillar as a windbreak.',
    touch: 'Headwind gusts push Gary back — tap **Earth** to plant a windbreak.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 5960, maxX: 6480 },
    complete: { kind: 'pastX', x: 6460 },
  },
];

export function buildMtBlunderLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 4200;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const ponds: PondDef[] = [];
  const bears: BearDef[] = [];
  const chasms: ChasmDef[] = [];
  const boulderZones: BoulderZoneDef[] = [];
  const storms: StormDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const iceZones: IceZoneDef[] = [];
  const screeZones: ScreeZoneDef[] = [];
  // Only grounded wall-to-wall X-braced timber trestle bridges spanning real gorges (zero floating slabs!).
  const platforms: PlatformDef[] = [];

  // =========================================================================
  // ACT 1: AUTUMN HIGHLANDS (x = 0 .. 2800, y = 4200 .. 3585)
  // =========================================================================
  surface.push({ x: -400, y: 3500 });
  at(-400, 4200);
  at(340, 4200);

  // 1) Honey & Bears (Opening Set Piece): beehive panic sprints Gary straight into Bear 1.
  at(720, 4030);
  at(1160, 3920);
  at(1500, 3905);
  beehives.push({ x: 920 });
  bears.push({ minX: 1240, maxX: 1420, y: 3890 });

  // 2) Goat Gorge: chasm + autumn crag guarded by Goat 1, with grounded wall-to-wall Timber Trestle Bridge!
  at(1860, 3745);
  chasms.push({ x1: 1860, x2: 2080, topY: 3745, floorY: 4075 });
  at(1860, 4075);
  at(2080, 4075);
  at(2080, 3745);
  at(2500, 3725);
  goats.push({ x: 2340, minX: 2270, maxX: 2420, facing: -1 });
  platforms.push({ x1: 1850, x2: 2100, y: 3630, style: 'wood' });

  // =========================================================================
  // ACT 2: TWILIGHT CRAGS & 290 PX VALLEY PLUNGE (x = 2800 .. 6000)
  // =========================================================================
  at(2800, 3585);

  // 3) Boulder-Chasm Crossing: rolling boulders tumble straight down toward Chasm 2.
  at(3120, 3440);
  chasms.push({ x1: 3120, x2: 3340, topY: 3440, floorY: 3770 });
  at(3120, 3770);
  at(3340, 3770);
  at(3340, 3440);
  at(3960, 3150);
  boulderZones.push({
    fromX: 3080,
    toX: 3920,
    spawn: { x: 3930, y: 3100 },
    minGapMs: 4400,
    maxGapMs: 6500,
  });

  // 4) The Big Valley Plunge & Ice Luge: drop 290 px down pure ice straight toward glacial plunge pool!
  at(4200, 3040);
  at(4230, 3040);
  at(4780, 3330); // +290 px thrilling valley plunge!
  at(4820, 3330);
  at(4860, 3424);
  at(5040, 3430);
  at(5080, 3330);
  ponds.push({ x1: 4820, x2: 5080, surfaceY: 3330, bottomY: 3430 });
  at(5180, 3295);
  iceZones.push({ x1: 4220, x2: 5140 });
  screeZones.push({ x1: 5140, x2: 5420 });

  // 5) Thunder-Bear Terrace: bear beneath Storm 1 as twilight deepens.
  at(5440, 3190);
  at(5880, 3170);
  bears.push({ minX: 5520, maxX: 5800, y: 3157 });
  storms.push({ x: 5660 });

  // =========================================================================
  // ACT 3: GALE-SWEPT TIMBER VIADUCT & SUMMIT SPIRE (x = 6000 .. 11200)
  // =========================================================================
  at(6000, 3115);
  const windZones: WindZoneDef[] = [{ x1: 6000, x2: 11040, dir: -1 }];

  // 6) Quarry Scree Chute: brisk boulder run over loose alpine shale gravel.
  at(6180, 3035);
  at(7160, 2655);
  screeZones.push({ x1: 6260, x2: 6960 });
  boulderZones.push({
    fromX: 6200,
    toX: 7120,
    spawn: { x: 7130, y: 2605 },
    minGapMs: 3600,
    maxGapMs: 5200,
  });

  // 7) Double-Span Frost Gorge + Grounded Wall-to-Wall X-Braced Timber Viaduct!
  at(7360, 2565);
  at(7520, 2555);
  chasms.push({ x1: 7520, x2: 7740, topY: 2555, floorY: 2885 });
  at(7520, 2885);
  at(7740, 2885);
  at(7740, 2555);
  at(7940, 2548);
  chasms.push({ x1: 7940, x2: 8160, topY: 2548, floorY: 2878 });
  at(7940, 2878);
  at(8160, 2878);
  at(8160, 2548);
  at(8320, 2540);
  iceZones.push({ x1: 7360, x2: 8320 });
  platforms.push({ x1: 7510, x2: 8170, y: 2425, style: 'wood' });

  // 8) Bees on Ice: panicking on ice sends Gary sliding wildly toward a charging goat.
  at(8560, 2440);
  at(9540, 2415);
  iceZones.push({ x1: 8560, x2: 9540 });
  beehives.push({ x: 8760 });
  goats.push({ x: 9220, minX: 9140, maxX: 9300, facing: -1 });

  // 9) Summit Spire Climax: short final boulder chute onto icy terrace (Goat 3 + twin storms + trestle skip).
  at(9860, 2280);
  at(10460, 2030);
  boulderZones.push({
    fromX: 9880,
    toX: 10420,
    spawn: { x: 10430, y: 1980 },
    minGapMs: 3800,
    maxGapMs: 5400,
  });
  at(10520, 2012);
  at(11060, 2000);
  iceZones.push({ x1: 10520, x2: 11060 });
  storms.push({ x: 10640 }, { x: 10980 });
  goats.push({ x: 10830, minX: 10760, maxX: 10910, facing: -1 });

  // Summit crown & right boundary wall (4200 -> 1940 = 226 m climb).
  at(11200, 1940);
  at(11450, 1935);
  at(12400, 1925);
  at(12400, 1240);

  return {
    id: MT_BLUNDER_LEVEL.id,
    name: MT_BLUNDER_LEVEL.name,
    subtitle: MT_BLUNDER_LEVEL.subtitle,
    visualTheme: 'autumn-storm',
    surface,
    start: { x: 0, y: 4170 },
    summitX: 11200,
    sun: { x: 11380, y: 1560 },
    biomes: { alpineX: 2800, ridgeX: 6000, blend: 280 },
    review: { speedSeconds: 165, miracleShrines: 6, maxDeaths: 4 },
    ponds,
    bears,
    chasms,
    boulderZones,
    storms,
    goats,
    beehives,
    iceZones,
    screeZones,
    windZones,
    platforms,
    signs: [
      { x: 640, text: 'HONEY & BEARS', subtitle: 'BAD COMBO', clawed: true, width: 2.55, rotZ: 0.08 },
      { x: 1740, text: 'GOAT GORGE', subtitle: 'DO NOT PET', width: 2.4, rotZ: -0.06 },
      { x: 3000, text: 'ROCKS ON BRIDGE', width: 2.5, rotZ: 0.06 },
      { x: 4080, text: 'ICE LUGE', subtitle: 'NO BRAKES', snowy: true, width: 2.35, rotZ: -0.07 },
      { x: 5360, text: 'THUNDER BEAR', subtitle: 'STAY LOW', clawed: true, width: 2.45, rotZ: 0.06 },
      { x: 6080, text: 'GALE RIDGE', subtitle: 'HOLD YOUR HAT', snowy: true, width: 2.45, rotZ: -0.06 },
      { x: 7300, text: 'FROST GORGE', subtitle: 'SLIPPERY PIERS', snowy: true, width: 2.55, rotZ: 0.05 },
      { x: 8480, text: 'BEES ON ICE', subtitle: 'PANIC SLIDE', snowy: true, width: 2.4, rotZ: -0.05 },
      { x: 10460, text: 'SUMMIT SPIRE', subtitle: 'GOAT & STORMS', snowy: true, width: 2.55, rotZ: -0.05 },
    ],
    props: [
      { kind: 'incidentBoard', x: 140 },
      { kind: 'crate', x: 760, stumpX: 705 },
      { kind: 'bentSign', x: 1580 },
      { kind: 'cairn', x: 1620, tone: 0x8a7e78 },
      { kind: 'crate', x: 2640, stumpX: 2585 },
      { kind: 'snappedTrunk', x: 3680 },
      { kind: 'closedBarrier', x: 4160 },
      { kind: 'cairn', x: 4420, tone: 0x7b7e8e },
      { kind: 'singedGear', x: 5440 },
      { kind: 'flattenedCamp', x: 5920 },
      { kind: 'snappedTrunk', x: 6680 },
      { kind: 'oldShrine', x: 7180 },
      { kind: 'cairn', x: 7320, tone: 0x9aa4b2 },
      { kind: 'cairn', x: 9660, tone: 0xa2abb8 },
      { kind: 'cairn', x: 11120, tone: 0xa8b2c2 },
    ],
    midground: {
      towerX: 5950,
      cableCar: { x1: 4780, x2: 9100 },
      cabinX: 6560,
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
  subtitle: 'A three-act storm gauntlet of bees, rude goats, downhill ice, and alpine gales.',
  posterTheme: 'storm',
  altitudeM: 240,
  meta: '3 Acts · 9 Set Pieces',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  build: buildMtBlunderLevel,
};
