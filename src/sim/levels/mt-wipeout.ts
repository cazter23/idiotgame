import { buildResort, RESORT_CASE, RESORT_SPRINT } from './resort';
import type {
  AvalancheDef,
  CaseFileDef,
  CorniceDef,
  GeyserDef,
  IceZoneDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  PlatformDef,
  PowderZoneDef,
  Pt,
  SnowballPatchDef,
  SprintTargets,
  TutorialStepDef,
  WipeoutTrial,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_WIPEOUT_LOADOUT: readonly PowerKind[] = ['gust', 'nimbus', 'earth'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 3003,
  bronzeSeconds: 98,
  silverSeconds: 76,
  goldSeconds: 58,
  deitySeconds: 44,
  splits: [
    { label: 'Lodge Descent', x: 3260 },
    { label: 'Avalanche Bowl', x: 6960 },
    { label: 'Steam Ascent', x: 9720 },
    { label: 'Summit Kicker', x: 11860 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #003 · OVERTIME MANDATORY',
  brief: 'Gary wandered out of a high-altitude ski lodge with zero brakes. Carve gravity-driven ice runs, bail off growing snowballs with momentum, outrun an alpine avalanche, and link tilted steam plumes to the summit kicker.',
  epilogue: 'Case closed. Gary stuck a 40-metre ski jump onto the aurora crown and tried to buy a lift pass to the sun. Heaven HR has padlocked the lodge terrace.',
  garyQuote: 'fast snow!! no brakes!!',
  hazards: ['Snowballs', 'Avalanche', 'Cornices', 'Geysers'],
  loadLines: [
    'Waxing the high-lodge descent…',
    'Packing loose snowball drifts…',
    'Loosening the avalanche ridge…',
    'Pressurizing angled steam plumes…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 640, z: -2.15, facing: 1, beanie: true, gag: 'snowboard' },
  { x: 7520, z: -2.2, facing: 1, beanie: false, gag: 'marshmallow' },
  { x: 11960, z: -1.85, facing: 1, beanie: true, gag: 'auroraCheer' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mtw-nimbus',
    title: 'Gravity & Nimbus',
    desktop: 'Let Gary tuck down **ice runs** for speed! Press **{nimbus}{nimbusMouse}** off a kicker — **Powder** cushions big landings.',
    touch: 'Let Gary tuck down **ice runs** for speed! Tap **Nimbus** off a kicker — **Powder** cushions landings.',
    highlight: 'nimbus',
    trigger: { kind: 'range', minX: 480, maxX: 1480 },
    complete: { kind: 'power', power: 'nimbus' },
  },
  {
    id: 'mtw-snowball',
    title: 'Growing Snowball Ride',
    desktop: 'When Gary mounts loose snow, **Gust** him forward to bail with speed, break it with **{earth}**, or cushion with **{nimbus}**.',
    touch: 'When Gary mounts loose snow, **Gust** him forward to bail with speed, or use **Earth** / **Nimbus**.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 2180, maxX: 3080 },
    complete: { kind: 'pastX', x: 3040 },
  },
  {
    id: 'mtw-avalanche',
    title: 'Alpine Avalanche',
    desktop: 'Outrun the snow front, **Gust** rolling snow masses aside, or split the flow and shelter behind **{earth}**!',
    touch: 'Outrun the snow front, **Gust** snow masses aside, or shelter behind **Earth**!',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 5560, maxX: 6680 },
    complete: { kind: 'pastX', x: 6660 },
  },
  {
    id: 'mtw-geyser',
    title: 'Directed Steam Plumes',
    desktop: 'The outer **steam plume** lifts Gary while keeping forward speed — link plumes to high **ice shelves**, or cap vents with **{earth}**.',
    touch: 'The outer **steam plume** lifts Gary with forward speed — link to high **ice shelves**, or cap with **Earth**.',
    highlight: 'earth',
    trigger: { kind: 'range', minX: 7020, maxX: 7860 },
    complete: { kind: 'pastX', x: 7840 },
  },
];

export function buildMtWipeoutLevel(trial?: WipeoutTrial): LevelDef {
  if (!trial) return buildResort(MT_WIPEOUT_LEVEL);
  const layout = trial === 'full' || trial === 'layout';
  const surface: Pt[] = [];
  let x = -400;
  let y = 3600;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  const iceZones: IceZoneDef[] = [];
  const powderZones: PowderZoneDef[] = [];
  const platforms: PlatformDef[] = [];
  const snowballPatches: SnowballPatchDef[] = [];
  const avalanches: AvalancheDef[] = [];
  const cornices: CorniceDef[] = [];
  const geysers: GeyserDef[] = [];

  // =========================================================================
  // BEAT 1: HIGH LODGE & FIRST DESCENT (x = 0 .. 3260, starts high at y = 3600)
  // Long uninterrupted downhill run introduces Gary's ski tuck & forgiving kicker.
  // =========================================================================
  surface.push({ x: -400, y: 2900 });
  at(-400, 3600);
  at(280, 3600); // High Lodge terrace

  // Sweeping downhill ice chute (-460 px drop) into a forgiving convex ski kicker lip.
  at(640, 3765);
  at(1080, 4015);
  at(1340, 4060);
  at(1520, 3998); // forgiving kicker lip
  iceZones.push({ x1: 560, x2: 1515 });

  // Broad Powder Catch below for novices, plus a smooth High Ice Continuation Shelf for precise launches!
  at(1660, 4125);
  at(2140, 4135);
  powderZones.push({ x1: 1620, x2: 2150 });
  platforms.push({ x1: 1840, x2: 2380, y: 3930, style: 'ice' });

  // First Growing Snowball loose-snow patch with generous flowing downhill runout (airborne pass skips it!).
  at(2460, 4160);
  at(2920, 4345);
  at(3260, 4365);
  snowballPatches.push({ x: 2380, runoutX: 3180, growthPerPx: 0.044 });
  powderZones.push({ x1: 3040, x2: 3250 });

  // =========================================================================
  // BEAT 2: BANKED SNOW BOWL, CORNICES & AVALANCHE (x = 3260 .. 6960)
  // Deep continuous concave ski bowl: follow the low line or convert speed into
  // a huge cross-bowl jump! No rectangular spike chasms or mandatory lifts.
  // =========================================================================
  // Cornice #1 overhangs the lip dropping into the concave bowl.
  at(3460, 4370);
  at(3510, 4495);
  at(3720, 4520);
  cornices.push({ x1: 3460, x2: 3700, y: 4370, anchorSide: 'left' });

  // Sweeping concave bowl floor (pure ice momentum basin) rising smoothly on packed snow to the far rim.
  at(4180, 4620);
  at(4620, 4520);
  at(5040, 4355);
  at(5260, 4280);
  iceZones.push({ x1: 3720, x2: 4540 });

  // Cornice #2 overhangs a soft powder dip leading onto the Avalanche Ridge crest.
  at(5300, 4395);
  at(5520, 4405);
  at(5640, 4340);
  cornices.push({ x1: 5260, x2: 5500, y: 4280, anchorSide: 'left' });
  powderZones.push({ x1: 5300, x2: 5540 });

  // Avalanche Run: ridge crack telegraph shows the downhill slope & escape direction, dissipates at runoutX.
  at(6020, 4480);
  at(6420, 4605);
  at(6720, 4640);
  at(6960, 4620);
  iceZones.push({ x1: 5700, x2: 6640 });
  powderZones.push({ x1: 6700, x2: 6960 });
  // Optional elevated ice shelf above the avalanche run for skilled skips / safe shelter.
  platforms.push({ x1: 6040, x2: 6380, y: 4355, style: 'ice' });
  avalanches.push({
    triggerX: 5760,
    ridgeX: 5540,
    runoutX: 6880,
    speed: 3.4,
    massCount: 3,
  });

  // =========================================================================
  // BEAT 3: STEAM ASCENT (x = 6960 .. 9720)
  // Recover massive altitude (4620 -> 3220) with walkable staggered ramps,
  // directed outer-plume Steam Geysers, and high ice shelves. Zero waiting queues!
  // =========================================================================
  at(7420, 4425);
  at(7860, 4220);
  at(8320, 4015);
  at(8760, 3785);
  at(9180, 3545);
  at(9520, 3335);
  at(9720, 3220);

  geysers.push(
    { x: 7220, periodMs: 4800, telegraphMs: 1500, eruptMs: 1200, phaseOffsetMs: 0, angleDeg: 20 },
    { x: 7980, periodMs: 5000, telegraphMs: 1500, eruptMs: 1200, phaseOffsetMs: 1200, angleDeg: 22 },
    { x: 8880, periodMs: 4800, telegraphMs: 1500, eruptMs: 1200, phaseOffsetMs: 1900, angleDeg: 20 },
  );
  // High ice shelves reward linking directed steam plumes cleanly uphill!
  platforms.push(
    { x1: 7380, x2: 7740, y: 4165, style: 'ice' },
    { x1: 8140, x2: 8520, y: 3745, style: 'ice' },
    { x1: 9040, x2: 9420, y: 3270, style: 'ice' },
  );

  // Optional Growing Snowball #2 on the mid-ascent shoulder (skipped cleanly via Geyser 2 -> High Shelf!).
  snowballPatches.push({ x: 8540, runoutX: 9120, growthPerPx: 0.048 });

  // =========================================================================
  // BEAT 4: FINAL DESCENT & LAUNCH TO CROWN (x = 9720 .. 12100)
  // Long downhill acceleration into a sweeping uphill kicker framing the summit!
  // Summit (y = 3060) is genuinely 540 px higher than the High Lodge (y = 3600).
  // =========================================================================
  at(9880, 3230);
  at(10340, 3495);
  at(10680, 3600);
  at(10960, 3530);
  at(11220, 3410); // sweeping uphill kicker lip
  iceZones.push({ x1: 9800, x2: 10860 });

  // High optional cornice shortcut across the upper shoulder of the final descent (anchored flush to slope).
  cornices.push({ x1: 10020, x2: 10260, y: 3310, anchorSide: 'left' });

  // Safe walkable lower approach climbing back to the crown + Powder cushion for huge direct launches!
  at(11540, 3215);
  at(11860, 3060); // Summit Crown (540 px above start lodge!)
  powderZones.push({ x1: 11460, x2: 11830 });

  // Summit terrace & right boundary wall.
  at(12160, 3055);
  at(12960, 3045);
  at(12960, 2340);

  if (layout) {
    // Keep both lines walkable. The lower catches feed the next attempt without a climb back.
    const heights = new Map([
      [640, 3790], [1080, 3990], [1340, 4040], [1520, 3970],
      [3720, 4460], [4180, 4590], [4620, 4540], [5040, 4370],
      [7420, 4430], [7860, 4225], [8320, 3990], [8760, 3760],
      [9180, 3520], [9520, 3320], [10680, 3570], [10960, 3610], [11220, 3380],
    ]);
    for (const point of surface) point.y = heights.get(point.x) ?? point.y;
    platforms.splice(0, platforms.length,
      { x1: 1750, x2: 2220, y: 3910, style: 'ice' },
      { x1: 5880, x2: 6550, y: 4310, style: 'ice' },
      { x1: 7390, x2: 7800, y: 4180, style: 'ice' },
      { x1: 8170, x2: 8590, y: 3800, style: 'ice' },
      { x1: 9080, x2: 9490, y: 3330, style: 'ice' },
    );
    snowballPatches[0] = { x: 2320, runoutX: 3180, growthPerPx: 0.042 };
    snowballPatches[1] = { x: 8620, runoutX: 9120, growthPerPx: 0.048 };
    avalanches[0].ridgeX = 5450;
    iceZones[1].x2 = 4480;
    iceZones[iceZones.length - 1].x2 = 10930;
    geysers.forEach((vent, i) => {
      vent.onApproach = true;
      vent.angleDeg = [24, 26, 28][i];
      vent.outerHalfWidth = [88, 76, 70][i];
      vent.periodMs = 3900;
      vent.phaseOffsetMs = 0;
    });
  }

  return {
    ...(trial && { trial }),
    id: MT_WIPEOUT_LEVEL.id,
    name: MT_WIPEOUT_LEVEL.name,
    subtitle: MT_WIPEOUT_LEVEL.subtitle,
    visualTheme: 'glacier-aurora',
    defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
    surface,
    start: { x: 0, y: 3570 },
    summitX: 11860,
    sun: { x: 12040, y: 2680 },
    biomes: { alpineX: 3300, ridgeX: 7000, blend: 300 },
    review: { speedSeconds: 135, miracleShrines: 4, maxDeaths: 3 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    snowballZones: [],
    snowballPatches,
    avalanches,
    cornices,
    geysers,
    storms: [],
    iceZones,
    powderZones,
    platforms,
    signs: [
      { x: 320, text: 'HIGH LODGE RUN', subtitle: 'NO BRAKES — TUCK IN', snowy: true, width: 2.75, rotZ: -0.05 },
      { x: 2220, text: 'LOOSE SNOW', subtitle: 'BAIL WITH WIND OR EARTH', snowy: true, width: 2.75, rotZ: 0.05 },
      { x: 3380, text: 'SNOW BOWL', subtitle: 'WATCH CRACKING CORNICES', snowy: true, width: 2.7, rotZ: -0.05 },
      { x: 5600, text: 'AVALANCHE RIDGE', subtitle: 'OUTRUN OR SHELTER', snowy: true, width: 2.65, rotZ: 0.05 },
      { x: 7060, text: 'STEAM ASCENT', subtitle: 'RIDE OUTER PLUMES UP', snowy: true, width: 2.65, rotZ: -0.05 },
      { x: 9780, text: 'FINAL KICKER', subtitle: 'SEND IT TO THE SUN', snowy: true, width: 2.7, rotZ: 0.04 },
    ],
    props: [
      { kind: 'incidentBoard', x: 140 },
      { kind: 'brokenSled', x: 240 },
      { kind: 'slalomGate', x: 560, color: 0xe63946 },
      { kind: 'slalomGate', x: 880, color: 0x38c6e8 },
      { kind: 'slalomGate', x: 1200, color: 0xe63946 },
      { kind: 'hikerSnowman', x: 2100 },
      { kind: 'slalomGate', x: 3960, color: 0x38c6e8 },
      { kind: 'slalomGate', x: 4440, color: 0xe63946 },
      { kind: 'brokenSled', x: 5120 },
      { kind: 'closedBarrier', x: 5500 },
      { kind: 'cairn', x: 6900, tone: 0x6f8fa8 },
      { kind: 'oldShrine', x: 7600, tone: 0x7392aa },
      { kind: 'cairn', x: 8660, tone: 0x8ea9c2 },
      { kind: 'slalomGate', x: 10140, color: 0xe63946 },
      { kind: 'slalomGate', x: 10540, color: 0x38c6e8 },
      { kind: 'slalomGate', x: 10940, color: 0xe63946 },
      { kind: 'hikerSnowman', x: 11780 },
    ],
    midground: {
      waterfallX: 6880,
      cableCar: { x1: 2600, x2: 8800 },
      cabinX: 9660,
    },
    tutorialSteps: trial === 'physics' || trial === 'full' ? INTRO_MEMOS.map(step => {
      const hint = step.id === 'mtw-snowball'
        ? 'Wait for the **wobble**, then **Gust** Gary off the snowball for a longer jump!'
        : step.id === 'mtw-geyser'
          ? 'Catch the **edge** of the steam to launch uphill. Cap the center with **Earth** for a safe crossing.'
          : null;
      return hint ? { ...step, desktop: hint, touch: hint } : step;
    }) : INTRO_MEMOS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
    sprint: SPRINT_TARGETS,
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
  sprint: RESORT_SPRINT,
  defaultLoadout: DEFAULT_WIPEOUT_LOADOUT,
  build: buildMtWipeoutLevel,
};
