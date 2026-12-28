import type {
  CaseFileDef,
  HallMonitorDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  PlatformDef,
  Pt,
  RubberStampDef,
  SceneryPropDef,
  SoulTubeDef,
  SprintTargets,
  SunFlareDef,
  TrailSignDef,
  TutorialStepDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_AUDACITY_LOADOUT: readonly PowerKind[] = ['gust', 'nimbus', 'tether'];

export interface ReturnVoidDef {
  readonly id: number;
  readonly x1: number;
  readonly x2: number;
  readonly deckY: number;
  readonly lureCoin?: Pt;
}

export interface SpirePedalDef {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly tubeIndex: number;
}

export interface SpireBumperDef {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface SpireDrawerDef {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly dir: -1 | 1;
}

export interface OfficeFurnitureDef {
  readonly kind: 'desk' | 'cooler' | 'cabinet' | 'copier';
  readonly x: number;
  readonly deckY: number;
  readonly floorMinX: number;
  readonly floorMaxX: number;
  readonly width: number;
  readonly height: number;
}

export interface SunPerchDef {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly triggerX: number;
  readonly deckX1: number;
  readonly deckX2: number;
  readonly deckY: number;
  readonly cornerLedge?: { readonly x1: number; readonly x2: number; readonly y: number };
}

export interface LightBridgeDef {
  readonly index: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface RequisitionDeskDef {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly label: string;
}

/** Single source of truth for Mt. Audacity's 4-Act set-piece anchors, voids, perches, and clear-zones. */
export const audacity = {
  // Act 1 — Pearly Gates Intake (700 .. 3380)
  walkway: {
    x1: 820,
    x2: 1860,
    y: 5360,
    cutoutXs: [980, 1200, 1440, 1680] as readonly number[],
  },
  pearlyGates: {
    x: 2560,
    groundY: 5280,
    halfWidth: 56,
    height: 230,
    lintelY: 5050,
    triggerX: 2485,
  },
  auditorIntroX: 2860,
  auditorClockOutX: 10020,

  // Act 2 — The Archive Spire (vertical pinball tower, 3420 .. 6520)
  spireSpan: { x1: 3420, x2: 6320, baseY: 5160, roofY: 4040 },
  spirePedals: [
    { index: 0, x: 3740, y: 5160, tubeIndex: 0 },
    { index: 1, x: 4520, y: 4800, tubeIndex: 1 },
    { index: 2, x: 5460, y: 4420, tubeIndex: 2 },
  ] as readonly SpirePedalDef[],
  spireBumpers: [
    { x: 4150, y: 4655, radius: 30 },
    { x: 4990, y: 4460, radius: 30 },
    { x: 5710, y: 4095, radius: 30 },
  ] as readonly SpireBumperDef[],
  spireDrawers: [
    { x: 4380, y: 4762, width: 76, height: 32, dir: -1 },
    { x: 5320, y: 4382, width: 76, height: 32, dir: -1 },
  ] as readonly SpireDrawerDef[],
  spireHookRings: [
    { x: 4060, y: 4650 },
    { x: 4960, y: 4330 },
    { x: 5720, y: 3940 },
  ] as readonly Pt[],

  // Act 3 — Gravity Is A Privilege (6520 .. 10020)
  officeSpan: { x1: 6560, x2: 9980 },
  breakerBox: { x: 8965, y: 3780, deckY: 3840 },
  sprinklerRings: [
    { x: 7380, y: 3740 },
    { x: 8645, y: 3620 },
    { x: 9155, y: 3620 },
    { x: 9645, y: 3620 },
  ] as readonly Pt[],
  officeFurniture: [
    // Floor 1 (y = 3960)
    { kind: 'desk', x: 6860, deckY: 3960, floorMinX: 6760, floorMaxX: 7230, width: 64, height: 34 },
    { kind: 'cooler', x: 7060, deckY: 3960, floorMinX: 6760, floorMaxX: 7230, width: 32, height: 52 },
    { kind: 'cabinet', x: 7180, deckY: 3960, floorMinX: 6760, floorMaxX: 7230, width: 36, height: 56 },
    { kind: 'desk', x: 7620, deckY: 3960, floorMinX: 7530, floorMaxX: 8030, width: 64, height: 34 },
    { kind: 'cooler', x: 7980, deckY: 3960, floorMinX: 7530, floorMaxX: 8030, width: 32, height: 52 },
    // Floor 2 (y = 3840) — spaced cleanly clear of Breaker Box (8965) & Hall Monitor #2 (8765..8855)
    { kind: 'desk', x: 8460, deckY: 3840, floorMinX: 8410, floorMaxX: 8520, width: 58, height: 34 },
    { kind: 'cabinet', x: 8905, deckY: 3840, floorMinX: 8770, floorMaxX: 9020, width: 36, height: 56 },
    { kind: 'copier', x: 9345, deckY: 3840, floorMinX: 9290, floorMaxX: 9520, width: 56, height: 48 },
    { kind: 'cooler', x: 9415, deckY: 3840, floorMinX: 9290, floorMaxX: 9520, width: 32, height: 52 },
    { kind: 'desk', x: 9485, deckY: 3840, floorMinX: 9290, floorMaxX: 9520, width: 58, height: 34 },
    { kind: 'cooler', x: 9820, deckY: 3840, floorMinX: 9770, floorMaxX: 9930, width: 32, height: 52 },
    { kind: 'cabinet', x: 9895, deckY: 3840, floorMinX: 9770, floorMaxX: 9930, width: 36, height: 56 },
  ] as readonly OfficeFurnitureDef[],

  // Act 4 — The Nervous Sun Boss Chase (10200 .. 14600)
  sunSpan: { x1: 10200, x2: 15100 },
  sunPerches: [
    {
      index: 0,
      x: 10960,
      y: 3500,
      triggerX: 10440,
      deckX1: 10960,
      deckX2: 11820,
      deckY: 3660,
      cornerLedge: { x1: 11620, x2: 11800, y: 3510 },
    },
    {
      index: 1,
      x: 12120,
      y: 3390,
      triggerX: 11980,
      deckX1: 12160,
      deckX2: 13040,
      deckY: 3560,
      cornerLedge: { x1: 12840, x2: 13020, y: 3410 },
    },
    {
      index: 2,
      x: 13380,
      y: 3270,
      triggerX: 13240,
      deckX1: 13420,
      deckX2: 14140,
      deckY: 3440,
      cornerLedge: { x1: 13940, x2: 14120, y: 3290 },
    },
    {
      index: 3,
      x: 14460,
      y: 3160,
      triggerX: 14600,
      deckX1: 14440,
      deckX2: 15100,
      deckY: 3340,
    },
  ] as readonly SunPerchDef[],
  lightBridges: [
    { index: 0, x1: 10680, y1: 3740, x2: 10960, y2: 3660 },
    { index: 1, x1: 11820, y1: 3660, x2: 12160, y2: 3560 },
    { index: 2, x1: 13040, y1: 3560, x2: 13420, y2: 3440 },
    { index: 3, x1: 14140, y1: 3440, x2: 14440, y2: 3340 },
  ] as readonly LightBridgeDef[],

  // Requisition Desks (mid-climb opt-in loadout swap kiosks)
  requisitionDesks: [
    { index: 0, x: 3260, y: 5160, label: 'ARCHIVE REQUISITION' },
    { index: 1, x: 6400, y: 4040, label: 'GRAVITY ANNEX REQUISITION' },
    { index: 2, x: 10080, y: 3794, label: 'SOLAR THRESHOLD REQUISITION' },
  ] as readonly RequisitionDeskDef[],

  // All 11 Return-to-Sender Voids (holes in the cloud floor showing the campaign diorama below)
  voids: [
    { id: 0, x1: 1990, x2: 2210, deckY: 5320, lureCoin: { x: 2100, y: 5355 } },
    { id: 1, x1: 3440, x2: 3640, deckY: 5160 },
    { id: 2, x1: 4840, x2: 5060, deckY: 4800 },
    { id: 3, x1: 7260, x2: 7500, deckY: 3960 },
    { id: 4, x1: 8540, x2: 8750, deckY: 3840 },
    { id: 5, x1: 9040, x2: 9270, deckY: 3840 },
    { id: 6, x1: 9540, x2: 9750, deckY: 3840 },
    { id: 7, x1: 10680, x2: 10960, deckY: 3740 },
    { id: 8, x1: 11820, x2: 12160, deckY: 3660 },
    { id: 9, x1: 13040, x2: 13420, deckY: 3560 },
    { id: 10, x1: 14140, x2: 14440, deckY: 3440 },
  ] as readonly ReturnVoidDef[],

  // Scenery clear zones so generic decor never clips set-piece silhouettes
  clearSpans: [
    { x1: 780, x2: 1900 },
    { x1: 1960, x2: 2880 },
    { x1: 3180, x2: 6480 },
    { x1: 6600, x2: 10160 },
    { x1: 10620, x2: 15020 },
  ] as readonly { readonly x1: number; readonly x2: number }[],
};

const SPRINT_TARGETS: SprintTargets = {
  seed: 6006,
  bronzeSeconds: 152,
  silverSeconds: 120,
  goldSeconds: 70,
  deitySeconds: 56,
  splits: [
    { label: 'Pearly Gates', x: 3300 },
    { label: 'Archive Spire', x: 6300 },
    { label: 'Gravity Office', x: 10040 },
    { label: 'The Nervous Sun', x: 14600 },
  ],
};

const CHAPTER = { intro: '006A', ending: '006B', handoff: 18 } as const;

const CASE_FILE: CaseFileDef = {
  code: 'CASE #006 · EXECUTIVE ESCALATION',
  brief: 'Gary cut the line straight into Heaven HR’s Sky Campus — and now the building is fighting back. Outwit a roaming Auditor that voids unpermitted miracles, ride vertical pneumatic pinball up the Archive Spire, survive an office where gravity is a revocable privilege, and corner a very nervous Sun.',
  epilogue: 'Case permanently closed. Gary cornered the Sun on its front porch, gave it a resounding high-five, received a lifetime supply of gold stars, and immediately spotted the Moon. Heaven HR has granted you Permanent Tenure.',
  garyQuote: 'ooh golden stairs!!',
  hazards: ['The Auditor', 'Pearly Gates', 'Archive Spire', 'Gravity Office', 'Nervous Sun'],
  loadLines: [
    'Issuing Form 27B miracle citations…',
    'Pressurizing vertical archive pinball tubes…',
    'Revoking office gravity privileges…',
    'Calming down a very nervous Sun…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 420, z: -2.15, facing: 1, beanie: true, gag: 'cloudClipboard' },
  { x: 6260, z: -2.2, facing: 1, beanie: false, gag: 'zeroGFloat' },
  { x: 14760, z: -1.85, facing: 1, beanie: true, gag: 'finalePanel' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mta-gates',
    title: 'The Pearly Gates',
    desktop: 'The **Pearly Gates** slam shut on line-cutters! Jam them with **Earth**, **Boulder**, or **Tether**, freeze with **Chrono**, vault with **Nimbus**, or **Gust** Gary through.',
    touch: 'Jam the **Pearly Gates** with **Earth**, **Boulder**, or **Tether**, freeze with **Chrono**, vault with **Nimbus**, or **Gust** through.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 2220, maxX: 2740 },
    complete: { kind: 'pastX', x: 2660 },
  },
  {
    id: 'mta-auditor',
    title: 'The Heaven HR Auditor',
    desktop: 'The **Auditor** stamps old constructs **VOID** and suspends spammed powers! Rotate tools — or bonk it with **Boulder**, yank with **Tether**, freeze with **Chrono**, or **Gust** its papers.',
    touch: 'Rotate powers to dodge **FORM 27B**! Bonk the **Auditor** with **Boulder**, yank with **Tether**, freeze with **Chrono**, or **Gust** its papers.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 2820, maxX: 3340 },
    complete: { kind: 'pastX', x: 3300 },
  },
  {
    id: 'mta-spire',
    title: 'Archive Spire Pinball',
    desktop: 'Flip overhead **Brass Diverters** with **Gust** or **Boulder** — or stomp the linked **Pressure Pedals** with **Earth** / **Boulder** — to rocket up all 3 Archive tiers!',
    touch: 'Flip **Brass Diverters** or stomp **Pressure Pedals** to switch **Soul-Tubes** to **EXPRESS UP** and climb the Spire!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 3640, maxX: 4160 },
    complete: { kind: 'pastX', x: 4120 },
  },
  {
    id: 'mta-gravity',
    title: 'Gravity Is A Privilege',
    desktop: 'Watch the **Gravity Klaxon**! Steer floating Gary over solid floor before gravity resumes, plug holes with **Earth**, catch with **Nimbus** / **Tether**, or smash the **Breaker Box**!',
    touch: 'Steer Gary over solid floor before gravity resumes, catch holes with **Nimbus** / **Tether** / **Earth**, or smash the **Breaker Box**!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 6560, maxX: 7220 },
    complete: { kind: 'pastX', x: 7540 },
  },
  {
    id: 'mta-sun',
    title: 'Corner The Nervous Sun',
    desktop: 'The **Sun** is fleeing! Blow away its **Shyness Cloud** with **Gust**, lasso with **Tether**, freeze with **Chrono**, bonk with **Boulder**, or climb the **Corner Ledge** to extend each light-bridge!',
    touch: 'Pin the fleeing **Sun** by **Gusting** its cloud, **Tethering**, **Chrono**-freezing, **Boulder**-bonking, or climbing the **Corner Ledge**!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 10300, maxX: 11260 },
    complete: { kind: 'pastX', x: 12200 },
  },
];

export function buildMtAudacityLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 5400;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };
  const cutVoid = (x1: number, x2: number, deckY: number, rightY = deckY) => {
    // Drop the safety catch floor far below the sky so neither Gary nor his falling ragdoll ever touches a floor.
    at(x1, deckY);
    at(x1 + 10, deckY + 3200);
    at(x2 - 10, deckY + 3200);
    at(x2, rightY);
  };

  const platforms: PlatformDef[] = [];
  const rubberStamps: RubberStampDef[] = [];
  const soulTubes: SoulTubeDef[] = [];
  const hallMonitors: HallMonitorDef[] = [];
  const sunFlares: SunFlareDef[] = [];
  const signs: TrailSignDef[] = [];
  const props: SceneryPropDef[] = [];

  // Left boundary wall & Reception Plaza
  surface.push({ x: -400, y: 4700 });
  at(-400, 5400);
  at(700, 5400);
  signs.push({ x: 580, text: 'HEAVEN HR HQ', subtitle: 'TAKE A NUMBER · NO MIRACLES' });
  props.push({ kind: 'hrCloudBoard', x: 260 });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 1 — PEARLY GATES INTAKE (700 → 3,380)
  // Moving queue walkway, Lost & Found void #1, Pearly Gates crusher, Auditor intro.
  // ═══════════════════════════════════════════════════════════════════════════
  at(820, 5360);
  at(1860, 5360); // Moving queue walkway
  // VIP velvet catwalk above the conveyor queue
  platforms.push({ x1: 1040, x2: 1760, y: 5195, thickness: 18, style: 'celestial' });

  at(1960, 5320);
  cutVoid(1990, 2210, 5320); // Void #1 — Lost & Found cloud hole

  // Hall Monitor #1 guards the east rim of Void #1 right before the Pearly Gates
  hallMonitors.push({ minX: 2235, maxX: 2375, y: 5238, speed: 1.35, facing: -1 });
  at(2320, 5280);
  at(2880, 5280); // Pearly Gates plaza (gate at x=2560)
  // Optional Nimbus/Tether vault gallery above the Pearly Gates lintel
  platforms.push({ x1: 2480, x2: 2640, y: 5050, thickness: 18, style: 'celestial' });

  at(3080, 5220);
  at(3180, 5160);
  at(3340, 5160);
  at(3420, 5160); // Auditor arrival + flat terrace for Requisition Desk #1 (x=3260)
  signs.push({ x: 3000, text: 'ARCHIVE SPIRE', subtitle: 'VERTICAL FILING · EXPRESS TUBES' });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 2 — THE ARCHIVE SPIRE (3,420 → 6,520, vertical +1,120 px)
  // 3 stepped skyscraper tiers linked by Pneumatic Soul-Tubes, pedals, bumpers & drawers.
  // ═══════════════════════════════════════════════════════════════════════════
  cutVoid(3440, 3640, 5160); // Void #2 — Base Reject Chute
  // Base Floor (Tier 0): Pedal #1 (3740), Tube #1 (4010 right against Riser #1 wall so Gary never misses intake)
  at(4060, 5160);
  soulTubes.push({
    x: 4010,
    intakeY: 5136,
    diverter: { x: 3960, y: 5025 },
    rejectExit: { x: 3560, y: 5000 },
    rejectVel: { x: -3.2, y: -3.0 },
    expressExit: { x: 4180, y: 4720 },
    expressVel: { x: 7.0, y: -5.4 },
  });
  // Fire-escape step ledge on Riser #1 for non-tube vertical climbs
  platforms.push({ x1: 3900, x2: 4080, y: 4960, thickness: 16, style: 'celestial' });

  // Vertical Tower Riser #1 (5160 -> 4800) & Tier 1 Floor
  at(4065, 4800);
  at(4840, 4800); // Tier 1: Drawer #1 (4380), Pedal #2 (4520), Tube #2 (4720)
  soulTubes.push({
    x: 4720,
    intakeY: 4776,
    diverter: { x: 4742, y: 4665 },
    rejectExit: { x: 4920, y: 4720 },
    rejectVel: { x: 3.6, y: -2.0 },
    expressExit: { x: 5180, y: 4340 },
    expressVel: { x: 7.2, y: -5.6 },
  });

  // Void #3 (Mid Reject Chute) + Vertical Tower Riser #2 (4800 -> 4420) & Tier 2 Floor
  cutVoid(4840, 5060, 4800, 4420);
  at(5080, 4420);
  at(5760, 4420); // Tier 2: Drawer #2 (5320), Pedal #3 (5460), Tube #3 (5710 right against Riser #3 wall)
  soulTubes.push({
    x: 5710,
    intakeY: 4396,
    diverter: { x: 5660, y: 4285 },
    rejectExit: { x: 5260, y: 4300 },
    rejectVel: { x: -7.5, y: -5.2 },
    expressExit: { x: 5880, y: 3960 },
    expressVel: { x: 7.6, y: -5.8 },
  });
  // Fire-escape step ledge on Riser #3 for non-tube vertical climbs
  platforms.push({ x1: 5600, x2: 5780, y: 4210, thickness: 16, style: 'celestial' });

  // Vertical Tower Riser #3 (4420 -> 4040) & Spire Roof
  at(5765, 4040);
  at(6520, 4040); // Spire Roof: Stamp #1 (6080), Marmot #2 (6260), Desk #2 (6400)
  rubberStamps.push({ x: 6080, groundY: 4040, width: 114, hoverHeight: 196, periodMs: 5000, label: 'CONFIDENTIAL' });
  signs.push({ x: 6500, text: 'GRAVITY IS A PRIVILEGE', subtitle: 'AUTHORIZED FLOATING ONLY' });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 3 — GRAVITY IS A PRIVILEGE (6,520 → 10,180)
  // Open-plan celestial office over void holes with cycling Gravity Breaker & floating furniture.
  // ═══════════════════════════════════════════════════════════════════════════
  at(6740, 3960);
  cutVoid(7260, 7500, 3960); // Void #4 — Office Hole #1
  // Hall Monitor #2 guards the east rim of Void #4 right before Rubber Stamp #2 (7840)
  hallMonitors.push({ minX: 7530, maxX: 7740, y: 3918, speed: 1.3, facing: -1 });
  at(8040, 3960); // Floor 1 east deck: Stamp #2 (7840)
  rubberStamps.push({ x: 7840, groundY: 3960, width: 114, hoverHeight: 196, periodMs: 5000, phaseOffsetMs: 1200, label: 'OVERDUE' });

  at(8400, 3840); // Floor 2 west
  cutVoid(8540, 8750, 3840); // Void #5 — Office Hole #2
  // Breaker Box Island (8750..9040): Hall Monitor #3 patrols west side beside Void #5, Breaker Box stands clear at 8965
  hallMonitors.push({ minX: 8770, maxX: 8880, y: 3798, speed: 1.2, facing: -1 });
  cutVoid(9040, 9270, 3840); // Void #6 — Office Hole #3
  // Copier Island (9270..9540)
  cutVoid(9540, 9750, 3840); // Void #7 — Office Hole #4
  at(9920, 3840);
  at(10200, 3760); // Auditor clocks out (10020) + Requisition Desk #3 (10080)
  signs.push({ x: 10160, text: 'SOLAR THRESHOLD', subtitle: 'PLEASE DO NOT HUG THE SUN' });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 4 — THE NERVOUS SUN BOSS CHASE (10,200 → 14,600)
  // Fleeing Sun across 4 perches, retracting light-bridges, flares & Front Porch climax!
  // ═══════════════════════════════════════════════════════════════════════════
  at(10680, 3740);
  cutVoid(10680, 10960, 3740, 3660); // Void #8 / Light-Bridge #1
  at(11820, 3660); // Perch Deck #1
  sunFlares.push({ x: 11360, groundY: 3660, halfWidth: 32, periodMs: 5400, telegraphMs: 1480, activeMs: 1500, phaseOffsetMs: 400 });
  platforms.push({ x1: 11620, x2: 11800, y: 3510, thickness: 18, style: 'celestial' });
  props.push({ kind: 'goldenArch', x: 11520 });

  cutVoid(11820, 12160, 3660, 3560); // Void #9 / Light-Bridge #2
  at(13040, 3560); // Perch Deck #2
  sunFlares.push(
    { x: 12440, groundY: 3560, halfWidth: 32, periodMs: 5400, telegraphMs: 1450, activeMs: 1500, phaseOffsetMs: 0 },
    { x: 12760, groundY: 3560, halfWidth: 32, periodMs: 5400, telegraphMs: 1450, activeMs: 1500, phaseOffsetMs: 2500 },
  );
  platforms.push({ x1: 12840, x2: 13020, y: 3410, thickness: 18, style: 'celestial' });
  props.push({ kind: 'velvetPost', x: 12600 });

  cutVoid(13040, 13420, 3560, 3440); // Void #10 / Light-Bridge #3
  at(14140, 3440); // Perch Deck #3
  rubberStamps.push({ x: 13640, groundY: 3440, width: 116, hoverHeight: 196, periodMs: 5000, phaseOffsetMs: 900, label: 'FINAL WARN' });
  sunFlares.push({ x: 13900, groundY: 3440, halfWidth: 32, periodMs: 5200, telegraphMs: 1450, activeMs: 1500, phaseOffsetMs: 1600 });
  platforms.push({ x1: 13940, x2: 14120, y: 3290, thickness: 18, style: 'celestial' });
  props.push({ kind: 'floatingDesk', x: 13800 });

  cutVoid(14140, 14440, 3440, 3340); // Void #11 / Front Porch Bridge #4
  at(15100, 3340); // The Sun's Front Porch!
  signs.push({ x: 14485, text: 'PERMANENT TENURE', subtitle: 'THE SUN’S FRONT PORCH' });
  props.push({ kind: 'sunPorch', x: 14740 });

  // Right boundary wall
  surface.push({ x: 15100, y: 2600 });

  return {
    id: 'mt-audacity',
    name: 'Mt. Audacity',
    subtitle: 'Heaven HR fights back: the Auditor, vertical Archive Spire, Gravity Office & fleeing Sun.',
    badge: 'Finale',
    chapter: CHAPTER,
    hasStoryCamp: true,
    hasDynamicCamp: true,
    audacity: true,
    surface,
    start: { x: 0, y: 5370 },
    summitX: 14600,
    sun: { x: 14780, y: 2800 },
    biomes: { alpineX: 3600, ridgeX: 10200, blend: 380 },
    review: { speedSeconds: 185, miracleShrines: 4, maxDeaths: 3 },
    visualTheme: 'celestial',
    defaultLoadout: DEFAULT_AUDACITY_LOADOUT,
    sprint: SPRINT_TARGETS,
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    storms: [],
    platforms,
    rubberStamps,
    soulTubes,
    hallMonitors,
    sunFlares,
    signs,
    props,
    midground: { towerX: 8800, cableCar: { x1: 4200, x2: 7200 } },
    tutorialSteps: INTRO_MEMOS,
    caseFile: CASE_FILE,
    marmots: MARMOTS,
  };
}

export const MT_AUDACITY_LEVEL: LevelEntry = {
  id: 'mt-audacity',
  name: 'Mt. Audacity',
  subtitle: 'Heaven HR fights back: the Auditor, vertical Archive Spire, Gravity Office & fleeing Sun.',
  badge: 'Finale',
  posterTheme: 'celestial',
  altitudeM: 9999,
  meta: 'Heaven HR Finale · 4 Acts',
  danger: 3,
  caseFile: CASE_FILE,
  chapter: CHAPTER,
  hasStoryCamp: true,
  hasDynamicCamp: true,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_AUDACITY_LOADOUT,
  build: buildMtAudacityLevel,
};
