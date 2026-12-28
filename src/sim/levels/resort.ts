import type { CaseFileDef, LevelDef, LevelEntry, SprintTargets, TutorialStepDef } from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_WIPEOUT_LOADOUT: readonly PowerKind[] = ['gust', 'nimbus', 'earth'];

export const RESORT_SPRINT: SprintTargets = {
  seed: 3003,
  bronzeSeconds: 135,
  silverSeconds: 102,
  goldSeconds: 58,
  deitySeconds: 46,
  splits: [
    { label: 'Thin Ice', x: 5700 },
    { label: 'Last Chair', x: 9100 },
    { label: 'Black Diamond', x: 12300 },
    { label: 'Summit Kicker', x: 19000 },
  ],
};

const CHAPTER = { intro: '003A', ending: '003B', handoff: 24.36 } as const;

export const RESORT_CASE: CaseFileDef = {
  code: 'CASE #003 · LAST CHAIR',
  brief: 'Gary stole a sled with no brakes. Practise braking at the pine, bail off a runaway snowball before the thin ice, swing off a fraying chairlift, land big-air snowboard flips, and outrun a full-mountain avalanche into the summit kicker.',
  epilogue: 'The resort recovered six fence posts, one boot and two cabins from inside a snowball. Gary wants a season pass.',
  garyQuote: 'can we go back down?',
  hazards: ['Thin ice', 'Chairlift', 'Avalanche', 'Geysers'],
  loadLines: [
    'Removing the brakes…',
    'Feeding the ice fish…',
    'Fraying the lift cable…',
    'Checking avalanche insurance…',
  ],
};

const bridgeGapX = 13080;
const bridgeLanding = 13600;
const bridgeRamp = bridgeGapX - 40;
const backflip = 11300;
const backflipLanding = 11660;
const escapeRamp = 16360;

export const resort = {
  rides: [
    { kind: 'sled', x: 220, end: 5660 },
    { kind: 'chair', x: 7350, end: 9100 },
    { kind: 'board', x: 9200, end: 12280 },
    { kind: 'sled', x: 12440, end: 16850 },
  ],
  cable: { startY: 4180, endY: 3020 },
  liftGapX: 7500,
  bridgeGapX, bridgeLanding, bridgeRamp, backflipLanding, escapeRamp,
  turnBackX: 14200,
  avalancheEndX: 16900,
  lake: { x: 5700, y: 4400, width: 100, count: 7 },
  weakIce: [1, 5],
  openWater: [3],
  drifts: [6570],
  rolls: [4120, 15280],
  rollEndX: (x: number) => (x < 5700 ? 5950 : 16850),
  checkpoints: [2400, 3960, 5560, 6460, 7260, 9140, 10720, 12320, 13840, 15000, 16940, 18400],
  bears: [],
  avalancheScenery: [12680, 12880, 13780, 13960, 16040],
  fences: [760, 1080, 4380, 15540],
  huts: [4700, 4930, 5160, 15740, 16100],
  rocks: [2240],
  branches: [],
  trees: [1620],
  jumps: [3300, 9920, backflip, bridgeRamp, escapeRamp],
  boardFlips: [
    { x: 9920, spin: 1, line: '! WATCH MY FRONTFLIP!!' },
    { x: backflip, spin: -0.95, line: '! NO HANDS BACKFLIP!!' },
  ],
  // Each pair of lips is also authored in the surface. Insert the walls from these spans.
  gaps: [
    [3340, 3630, 4660],   // Act 1: Speed-check ravine
    [7500, 8820, 5100],   // Act 3: Chairlift chasm (sloped landing lip, recoverable on snap)
    [11340, backflipLanding, 4250], // Act 4: Halfpipe backflip crevasse
    [bridgeGapX, bridgeLanding, 4480], // Act 5: Crumbling bridge crevasse
    [14420, 14880, 4460], // Act 5: Thin frozen river
    [16400, 16740, 5100], // Act 5: Avalanche termination crevasse
    [18620, 18880, 3680], // Finale: Summit kicker crevasse
  ],
  river: { x: 14420, end: 14880, y: 3880 },
  summitLip: 18580,
} as const;

export function buildResort(entry: LevelEntry): LevelDef {
  const surface = [
    // =========================================================================
    // ACT 1: RUNAWAY SLED & SNOWBALL VILLAGE (x = 0 .. 5700)
    // Steep opening plunge forces backwards-Gust braking before the practice pine and rock,
    // then a speed-check ravine, then a steep village snowball roll into the lake.
    // =========================================================================
    [-400, 2400], [-400, 3120], [300, 3120],
    // Steep plunge #1 with a brief brake shelf before Pine #1 (1620) and gentle downhill flow past Rock #1 (2240)
    [720, 3260], [1160, 3440], [1460, 3540], [1660, 3550], [2100, 3750], [2300, 3775], [2440, 3810],
    // Speed-check plunge #2 into smooth 10-deg kicker lip before Ravine #1
    [2760, 3960], [3080, 4080], [3340, 4035],
    // Ravine #1 landing & breather
    [3630, 4130], [3760, 4065], [4060, 4110],
    // Snowball village plunge straight down to the frozen lake shore
    [4420, 4220], [4820, 4340], [5280, 4390], [5500, 4420], [5700, 4400],

    // =========================================================================
    // ACT 2: LAKE HYPOTHERMIA & POWDER VILLAGE AMBUSH (x = 5700 .. 7350)
    // =========================================================================
    [5730, 4680], [6310, 4680], [6400, 4400],
    // Powder ambush climb to the chairlift station
    [6560, 4370], [6820, 4320], [7080, 4250], [7260, 4180], [7440, 4180], [7500, 4140],

    // =========================================================================
    // ACT 3: LAST CHAIR (x = 7500 .. 9200)
    // The lower edge of the station catches short dismounts.
    // =========================================================================
    [8820, 3210], [8860, 3180], [9120, 2990], [9320, 2980],

    // =========================================================================
    // ACT 4: BLACK DIAMOND BIG AIR (x = 9320 .. 12350)
    // Steep plunge -> powder practice kicker -> halfpipe bowl -> backflip kicker.
    // =========================================================================
    [9600, 3200], [9780, 3240], [9960, 3205],
    // Landing slope #1 into smooth curved halfpipe bowl
    [10160, 3310], [10420, 3260], [10740, 3440], [10980, 3530], [11140, 3525], [11340, 3485],
    // Landing slope #2 with a clear runout to checkpoint
    [backflipLanding, 3430], [11780, 3460], [12080, 3530], [12350, 3520],

    // =========================================================================
    // ACT 5: AVALANCHE GAUNTLET -> SUMMIT THERMAL LAUNCH (x = 12350 .. 19000)
    // =========================================================================
    [12500, 3520], [12820, 3670], [bridgeGapX, 3720],
    // Crumble bridge crevasse landing -> Gary turns back -> Frozen River
    [bridgeLanding, 3760], [13940, 3830], [14240, 3880], [14420, 3880],
    [14880, 3880], [15080, 3900],
    // Last-chance snowball village plunge into avalanche termination crevasse
    [15460, 4000], [15880, 4100], [16220, 4120], [16400, 4085],
    [16740, 4110], [16880, 4040], [17020, 4020],
    // High-speed thermal cliff ascent (walkable ~28° grade + 2 angled geysers & ice shelves)
    [17440, 3780], [17860, 3530], [18260, 3280], [18620, 3060],
    // Summit Crevasse -> Summit Crown (400 px higher than start lodge!)
    [18880, 2780], [19000, 2720], [19900, 2710], [19900, 2020],
  ].map(([x, y]) => ({ x, y }));

  for (const [left, right, floor] of resort.gaps) {
    const i = surface.findIndex(p => p.x === left);
    if (i < 0 || surface[i + 1]?.x !== right) throw new Error('Missing ravine lips at ' + left);
    surface.splice(i + 1, 0, { x: left, y: floor }, { x: right, y: floor });
  }

  const signs: [number, string, string][] = [
    [320, 'RENTALS', 'GUST BACK TO BRAKE'],
    [1240, 'PRACTICE PINE', 'BRAKE FOR THE ROCK'],
    [2520, 'DEAD MAN’S GAP', 'DON’T BRAKE — SEND IT'],
    [4040, 'LOOSE SNOW', 'BAIL BEFORE THE LAKE'],
    [5580, 'LAKE HYPOTHERMIA', 'DON’T LINGER ON ICE'],
    [6460, 'POWDER VILLAGE', 'BLOW DRIFTS & SCARE BEAR'],
    [7060, 'LAST CHAIR', 'SWING & GUST UP'],
    [9260, 'BLACK DIAMOND', 'LEVEL YOUR BOARD'],
    [10820, 'BACKFLIP BOWL', 'REVERSE YOUR TRIM'],
    [12360, 'AVALANCHE ALLEY', 'DON’T STOP MOVING'],
    [14260, 'FROZEN RIVER', 'SKIM FAST OR SINK'],
    [15200, 'LAST VILLAGE', 'SMASH THEN BAIL UP'],
    [16960, 'THERMAL CLIFF', 'RIDE THE PLUMES UP'],
    [18170, 'SUMMIT KICKER', 'SEND IT TO THE SUN'],
  ];

  const hints: [number, string, string][] = [
    [260, 'No brakes', '**Gust back** to slow down before the practice pine and the lethal rock, or vault them with **Earth**!'],
    [2480, 'Speed check', 'Carry speed into the lip to clear the crevasse — or catch Gary with **Nimbus**!'],
    [4040, 'Human snowball', 'Smash through the cabins, then **Gust up** to bail before it crushes him or shatters the lake!'],
    [5600, 'Thin ice', 'Keep moving across cracking floes. **Gust up** fast if Gary falls in!'],
    [6460, 'Deep powder', 'Blow away the snowdrifts with **Gust** and scare the patrolling bear before Gary hugs it!'],
    [7260, 'Last chair', 'Counter the swing with **sideways Gust**, then **Gust up** on the forward arc before the cable snaps!'],
    [9240, 'Big air flips', 'In mid-air, **Gust left/right** to level the board. Powder cushions the first flip. Stay upright on the second!'],
    [12360, 'Avalanche!', 'Stay ahead of the wave! Launch off the broken bridge and skim the frozen river fast.'],
    [15200, 'Last chance', 'Roll through the village cabins, then **Gust up** before the crevasse!'],
    [16960, 'Thermal launch', 'Ride the outer **steam plumes** to the high ice shelves and send the summit kicker!'],
  ];

  return {
    id: entry.id,
    name: entry.name,
    subtitle: entry.subtitle,
    chapter: CHAPTER,
    hasStoryCamp: true,
    hasDynamicCamp: true,
    resort: true,
    visualTheme: 'glacier-aurora',
    defaultLoadout: entry.defaultLoadout,
    surface,
    start: { x: 0, y: 3090 },
    summitX: 19000,
    sun: { x: 19180, y: 2340 },
    biomes: { alpineX: 6400, ridgeX: 12350, blend: 350 },
    review: { speedSeconds: 145, miracleShrines: 4, maxDeaths: 3 },
    ponds: [],
    bears: [{ minX: 6680, maxX: 6860, y: 4310 }],
    chasms: [],
    boulderZones: [],
    storms: [],
    fallingTrees: [],
    crumbleBridges: [{ x1: bridgeGapX, x2: 13440, y: 3720, collapseMs: 650, style: 'alpine' }],
    avalanches: [{ triggerX: 12460, ridgeX: 12260, runoutX: 16900, speed: 7.4, massCount: 4 }],
    cornices: [],
    geysers: [17240, 17820].map((x, i) => ({
      x,
      gentle: i === 0,
      periodMs: 3600,
      telegraphMs: 1400,
      eruptMs: 1200,
      phaseOffsetMs: 0,
      onApproach: true,
      angleDeg: 24 + i * 3,
      outerHalfWidth: 84 - i * 6,
    })),
    // The thermal shelves reward plume launches above a continuous walking route.
    platforms: [
      { x1: 17440, x2: 17740, y: 3640, style: 'ice' },
      { x1: 18020, x2: 18340, y: 3240, style: 'ice' },
    ],
    iceZones: [
      [260, 3339],
      [3980, 5490],
      [5700, 6400],
      [9320, 12160],
      [12460, 16399],
    ].map(([x1, x2]) => ({ x1, x2 })),
    powderZones: [
      [3630, 3980], [5490, 5700], [10000, 10700],
      [6420, 7280],
      [8880, 9260],
      [12160, 12360],
      [16740, 17020],
      [18880, 19060],
    ].map(([x1, x2]) => ({ x1, x2 })),
    signs: signs.sort((a, b) => a[0] - b[0]).map(([x, text, subtitle]) => ({
      x,
      text,
      subtitle,
      snowy: true,
      width: 3.3,
      rotZ: -0.04,
    })),
    props: [
      { kind: 'incidentBoard', x: 180 },
      { kind: 'slalomGate', x: 560, color: 0xe63946 },
      { kind: 'slalomGate', x: 940, color: 0x38c6e8 },
      { kind: 'hikerSnowman', x: 2380 },
      { kind: 'cairn', x: 9160, tone: 0x7392aa },
      { kind: 'slalomGate', x: 9540, color: 0xe63946 },
      { kind: 'slalomGate', x: 10940, color: 0x38c6e8 },
      { kind: 'brokenSled', x: 12320 },
      { kind: 'hikerSnowman', x: 18940 },
    ],
    midground: {
      cableCar: { x1: 1200, x2: 5200 },
      cabinX: 7260,
      towerX: 11850,
      waterfallX: 17620,
    },
    marmots: [
      { x: 520, z: -2, facing: 1, beanie: true, gag: 'snowboard' },
      { x: 9140, z: -2, facing: 1, beanie: false, gag: 'marshmallow' },
      { x: 19100, z: -2, facing: 1, beanie: true, gag: 'auroraCheer' },
    ],
    tutorialSteps: [{
      id: 'mtw-nimbus',
      title: 'Emergency landing',
      desktop: 'Short jump? Place **{nimbus}{nimbusMouse}** under Gary to bounce him out of a ravine.',
      touch: 'Short jump? Place **Nimbus** under Gary to bounce him out of a ravine.',
      highlight: 'nimbus',
      trigger: { kind: 'range', minX: 700, maxX: 1200 },
      complete: { kind: 'power', power: 'nimbus' },
    }, ...hints.sort((a, b) => a[0] - b[0]).map(([x, title, text], i): TutorialStepDef => ({
      id: 'black-diamond-' + i,
      title,
      desktop: text,
      touch: text,
      trigger: { kind: 'range', minX: x, maxX: i === 0 ? 690 : x + 520 },
      complete: { kind: 'pastX', x: i === 0 ? 680 : x + 510 },
    }))],
    sprint: RESORT_SPRINT,
    caseFile: RESORT_CASE,
  };
}

export const MT_WIPEOUT_LEVEL: LevelEntry = {
  id: 'mt-wipeout',
  name: 'Mt. Wipeout',
  subtitle: 'Stolen sleds, cracking ice, a faulty chairlift and a runaway avalanche chase.',
  posterTheme: 'glacier',
  altitudeM: 185,
  meta: 'Ski Resort · Black Diamond',
  danger: 3,
  caseFile: RESORT_CASE,
  chapter: CHAPTER,
  hasStoryCamp: true,
  hasDynamicCamp: true,
  sprint: RESORT_SPRINT,
  defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
  build: () => buildResort(MT_WIPEOUT_LEVEL),
};
