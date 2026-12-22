import type {
  BearDef,
  BeehiveDef,
  BoulderZoneDef,
  ChasmDef,
  GoatDef,
  IceZoneDef,
  LevelDef,
  LevelEntry,
  PondDef,
  Pt,
  StormDef,
  TutorialStepDef,
} from '../level';

/** One-line Heaven HR intro memos for the three new hazards introduced on Mt. Blunder. */
const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtb-bees',
    title: 'Angry Bees',
    desktop: '**Gust the bee swarm** to scatter it — or drop **{boulder}{boulderMouse}** on the hive early.',
    touch: '**Gust the bee swarm** to scatter it — or tap **Boulder** on the hive early.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 1620, maxX: 2220 },
    complete: { kind: 'pastX', x: 2180 },
  },
  {
    id: 'mtb-goats',
    title: 'Mountain Goats',
    desktop: 'Use **{earth}** (**{earthMouse}**) to bonk charging goats — or **gust** them back.',
    touch: 'Tap **Earth** to bonk charging goats — or **gust** them back.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 4860, maxX: 5480 },
    complete: { kind: 'pastX', x: 5460 },
  },
  {
    id: 'mtb-ice',
    title: 'Slippery Ice',
    desktop: 'Low traction on **ice** — use **gentle gusts** or raise a **{earth}** backstop.',
    touch: 'Low traction on **ice** — use **gentle gusts** or tap **Earth** as a backstop.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 7580, maxX: 8160 },
    complete: { kind: 'pastX', x: 8140 },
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

  // =========================================================================
  // ACT 1: MEADOW (x = 0 .. 3600, y = 4200 .. 3735)
  // =========================================================================
  surface.push({ x: -400, y: 3500 });
  at(-400, 4200);
  at(340, 4200);

  // 1) Twin Ponds w/ narrow island: over-gusting Pond 1 drops Gary straight toward Pond 2.
  at(760, 4080);
  const ponds: PondDef[] = [];
  at(800, 4175);
  at(960, 4185);
  at(1000, 4096);
  ponds.push({ x1: 760, x2: 1000, surfaceY: 4092, bottomY: 4185 });
  // Narrow central island (200 px wide).
  at(1060, 4068);
  at(1150, 4068);
  at(1200, 4088);
  at(1240, 4185);
  at(1420, 4195);
  at(1460, 4096);
  ponds.push({ x1: 1200, x2: 1460, surfaceY: 4100, bottomY: 4195 });
  at(1620, 4035);

  // 2) Beehive + Bear ("Honey & Bears"): angry bees send Gary sprinting blind straight into the bear.
  at(1840, 3920);
  at(2640, 3890);
  const beehives: BeehiveDef[] = [{ x: 2040 }];
  const bears: BearDef[] = [{ minX: 2370, maxX: 2550, y: 3870 }];

  // 3) Double-Span Gorge: two sequential chasm spans separated by a narrow stone pier.
  at(2820, 3810);
  const chasms: ChasmDef[] = [];
  chasms.push({ x1: 2820, x2: 3040, topY: 3810, floorY: 4140 });
  at(2820, 4140);
  at(3040, 4140);
  at(3040, 3810);
  // Central gorge pier (200 px wide).
  at(3240, 3798);
  chasms.push({ x1: 3240, x2: 3460, topY: 3798, floorY: 4128 });
  at(3240, 4128);
  at(3460, 4128);
  at(3460, 3798);

  // =========================================================================
  // ACT 2: ALPINE (x = 3600 .. 7600, y = 3740 .. 2600)
  // =========================================================================
  at(3600, 3740);

  // 4) Boulder-Chasm Crossing: rolling boulders tumble straight down toward the chasm bridge.
  at(3920, 3610);
  chasms.push({ x1: 3920, x2: 4140, topY: 3610, floorY: 3940 });
  at(3920, 3940);
  at(4140, 3940);
  at(4140, 3610);
  at(4720, 3400);
  const boulderZones: BoulderZoneDef[] = [
    { fromX: 3880, toX: 4680, spawn: { x: 4690, y: 3335 }, minGapMs: 4400, maxGapMs: 6500 },
  ];
  at(4900, 3380);

  // 5) Goat Ledge: steep alpine approach up to a charging mountain goat on a high shelf.
  at(5160, 3275);
  at(5560, 3255);
  const goats: GoatDef[] = [{ x: 5360, minX: 5290, maxX: 5440, facing: -1 }];

  // 6) Thunder-Bear Plateau: bear patrolling directly beneath an active storm cloud.
  at(5820, 3150);
  at(6380, 3130);
  bears.push({ minX: 5960, maxX: 6240, y: 3110 });
  const storms: StormDef[] = [{ x: 6100 }];

  // 7) Quarry Chute: long, steep, brisk boulder run up into the frost line.
  at(6560, 3055);
  at(7500, 2685);
  boulderZones.push({
    fromX: 6560,
    toX: 7480,
    spawn: { x: 7470, y: 2620 },
    minGapMs: 3500,
    maxGapMs: 5200,
  });

  // =========================================================================
  // ACT 3: RIDGE (x = 7600 .. 11200, y = 2645 .. 1800)
  // =========================================================================
  at(7660, 2635);

  // 8) Frostbite Ice Shelf (Ice + Chasm + Goat): low-friction ice shelf bracketing a chasm & charging goat.
  at(7840, 2565);
  const iceZones: IceZoneDef[] = [{ x1: 7840, x2: 9000 }];
  // Very gentle grade on ice so Gary walks steadily while gusts & goat headbutts slide him far.
  at(8180, 2555);
  chasms.push({ x1: 8180, x2: 8400, topY: 2555, floorY: 2885 });
  at(8180, 2885);
  at(8400, 2885);
  at(8400, 2555);
  at(9000, 2540);
  goats.push({ x: 8740, minX: 8660, maxX: 8820, facing: -1 });

  // 9) Twin-Storm Summit Spire: final ridge boulder push into 2 staggered storms before the summit at 11200.
  at(9460, 2350);
  at(10360, 2025);
  boulderZones.push({
    fromX: 9480,
    toX: 10340,
    spawn: { x: 10330, y: 1960 },
    minGapMs: 3800,
    maxGapMs: 5400,
  });
  at(10560, 1935);
  // A flat shelf under the twin storms keeps both clouds framed below the top banner on screen.
  at(10840, 1935);
  at(11060, 1890);
  storms.push({ x: 10680 }, { x: 10980 });

  // Summit crown & right boundary wall (4200 -> 1800 = 240 m climb).
  at(11200, 1800);
  at(11450, 1795);
  at(12400, 1785);
  at(12400, 1100);

  return {
    id: MT_BLUNDER_LEVEL.id,
    name: MT_BLUNDER_LEVEL.name,
    subtitle: MT_BLUNDER_LEVEL.subtitle,
    surface,
    start: { x: 0, y: 4170 },
    summitX: 11200,
    sun: { x: 11380, y: 1420 },
    biomes: { alpineX: 3600, ridgeX: 7600, blend: 280 },
    review: { speedSeconds: 165, miracleShrines: 6, maxDeaths: 4 },
    ponds,
    bears,
    chasms,
    boulderZones,
    storms,
    goats,
    beehives,
    iceZones,
    signs: [
      { x: 640, text: 'TWIN PONDS', subtitle: 'NO DOUBLE DIPPING', width: 2.5, rotZ: -0.06 },
      { x: 1630, text: 'HONEY & BEARS', subtitle: 'BAD COMBO', clawed: true, width: 2.55, rotZ: 0.08 },
      { x: 2710, text: 'MIND BOTH GAPS', width: 2.45, rotZ: -0.05 },
      { x: 3790, text: 'ROCKS ON BRIDGE', width: 2.5, rotZ: 0.06 },
      { x: 4860, text: 'RUDE GOATS', subtitle: 'DO NOT PET', width: 2.35, rotZ: -0.07 },
      { x: 5760, text: 'THUNDER BEAR', subtitle: 'STAY LOW', clawed: true, width: 2.45, rotZ: 0.06 },
      { x: 6490, text: 'QUARRY CHUTE', subtitle: 'FAST ROCKS', width: 2.4, rotZ: -0.06 },
      { x: 7740, text: 'FROSTBITE SHELF', subtitle: 'VERY SLIPPERY', snowy: true, width: 2.55, rotZ: 0.05 },
      { x: 10470, text: 'SUMMIT SPIRE', subtitle: 'TWIN STORMS', snowy: true, width: 2.45, rotZ: -0.05 },
    ],
    props: [
      { kind: 'picnic', x: 2240, stumpX: 2185 },
      { kind: 'crate', x: 3560, stumpX: 3505 },
      { kind: 'snappedTrunk', x: 4440 },
      { kind: 'cairn', x: 4975, tone: 0x8e877e },
      { kind: 'crate', x: 5890, stumpX: 5835 },
      { kind: 'snappedTrunk', x: 7020 },
      { kind: 'cairn', x: 7630, tone: 0x9aa4b2 },
      { kind: 'cairn', x: 9380, tone: 0xa2abb8 },
      { kind: 'cairn', x: 11120, tone: 0xa8b2c2 },
    ],
    midground: {
      waterfallX: 1620,
      towerX: 6450,
    },
    tutorialSteps: INTRO_MEMOS,
  };
}

export const MT_BLUNDER_LEVEL: LevelEntry = {
  id: 'mt-blunder',
  name: 'Mt. Blunder',
  subtitle: 'A three-act gauntlet of angry bees, rude goats, thunder-bears, and frosted ice.',
  posterTheme: 'storm',
  altitudeM: 240,
  meta: '3 Acts · 9 Set Pieces',
  build: buildMtBlunderLevel,
};
