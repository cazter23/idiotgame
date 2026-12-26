import type {
  CaseFileDef,
  HallMonitorDef,
  LevelDef,
  LevelEntry,
  MarmotCameoDef,
  MovingPlatformDef,
  PlatformDef,
  Pt,
  RubberStampDef,
  SceneryPropDef,
  SoulTubeDef,
  SprintTargets,
  StarlightDomeDef,
  SunFlareDef,
  TrailSignDef,
  TutorialStepDef,
} from '../level';
import type { PowerKind } from '../powers';

const DEFAULT_AUDACITY_LOADOUT: readonly PowerKind[] = ['gust', 'nimbus', 'tether'];

const SPRINT_TARGETS: SprintTargets = {
  seed: 6006,
  bronzeSeconds: 126,
  silverSeconds: 98,
  goldSeconds: 76,
  deitySeconds: 58,
  splits: [
    { label: 'Golden Staircase', x: 3600 },
    { label: 'Weightlessness Annex', x: 7400 },
    { label: 'Executive Sky-Spire', x: 11000 },
    { label: 'Solar Threshold', x: 14400 },
  ],
};

const CASE_FILE: CaseFileDef = {
  code: 'CASE #006 · EXECUTIVE ESCALATION',
  brief: 'Gary climbed straight up the golden staircase into Heaven HR’s Sky Campus. Outsmart Cosmic Rubber Stamps, flip Pneumatic Soul-Tubes from REJECT to EXPRESS UP, dodge grumpy Winged Hall Monitors, float through Zero-G Starlight Domes, and weather a very nervous Sun.',
  epilogue: 'Case permanently closed. Gary reached the Sun’s front porch, gave it a resounding high-five, received a lifetime supply of gold stars, and immediately spotted the Moon. Heaven HR has granted you Permanent Tenure.',
  garyQuote: 'ooh golden stairs!!',
  hazards: ['HR Stamps', 'Soul-Tubes', 'Hall Monitors', 'Zero-G', 'Sun Flares'],
  loadLines: [
    'Polishing the golden staircase…',
    'Inking the giant DENIED stamps…',
    'Pressurizing pneumatic soul-tubes…',
    'Calming down a very nervous Sun…',
  ],
};

const MARMOTS: MarmotCameoDef[] = [
  { x: 460, z: -2.15, facing: 1, beanie: true, gag: 'cloudClipboard' },
  { x: 4720, z: -2.2, facing: 1, beanie: false, gag: 'zeroGFloat' },
  { x: 14500, z: -1.85, facing: 1, beanie: true, gag: 'finalePanel' },
];

const INTRO_MEMOS: TutorialStepDef[] = [
  {
    id: 'mta-stamp',
    title: 'Cosmic Rubber Stamps',
    desktop: 'Prop a slamming **HR Stamp** open with **{earth}**, bounce it with **{nimbus}**, freeze it with **{chrono}**, or ride its flat back up!',
    touch: 'Prop a slamming **HR Stamp** with **Earth**, bounce it with **Nimbus**, freeze with **Chrono**, or ride its flat back!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 660, maxX: 1320 },
    complete: { kind: 'pastX', x: 1280 },
  },
  {
    id: 'mta-tube',
    title: 'Pneumatic Soul-Tubes',
    desktop: 'Flip the overhead **Brass Diverter** with **Gust** or **{boulder}** to switch `REJECT` to **`EXPRESS UP`** — or catch the exit with **{nimbus}** / **{tether}**!',
    touch: 'Flip the **Brass Diverter** with **Gust** or **Boulder** for **`EXPRESS UP`** — or catch the exit with **Nimbus** / **Tether**!',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 2380, maxX: 3040 },
    complete: { kind: 'pastX', x: 3000 },
  },
  {
    id: 'mta-zerog',
    title: 'Zero-G Starlight Domes',
    desktop: 'Inside **Starlight Domes**, gravity drops to 16%! Swipe gentle **Gusts** to astronaut-glide across sky-gaps, or sling with **{tether}**.',
    touch: 'Inside **Starlight Domes**, gravity drops to 16%! Swipe gentle **Gusts** to float across sky-gaps, or sling with **Tether**.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 3820, maxX: 4580 },
    complete: { kind: 'pastX', x: 4540 },
  },
  {
    id: 'mta-flare',
    title: 'Nervous Sun Flares',
    desktop: 'The Sun is getting shy! Shield **Sun Flares** from above with **{earth}** (**Sunscreen!**), freeze them with **{chrono}**, or weave cleanly between beams.',
    touch: 'Shield **Sun Flares** from above with **Earth**, crystallize with **Chrono**, or weave cleanly between beams.',
    highlight: 'gust',
    trigger: { kind: 'range', minX: 11060, maxX: 11780 },
    complete: { kind: 'pastX', x: 11740 },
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

  const platforms: PlatformDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];
  const rubberStamps: RubberStampDef[] = [];
  const soulTubes: SoulTubeDef[] = [];
  const hallMonitors: HallMonitorDef[] = [];
  const starlightDomes: StarlightDomeDef[] = [];
  const sunFlares: SunFlareDef[] = [];
  const signs: TrailSignDef[] = [];
  const props: SceneryPropDef[] = [];

  // Left boundary wall & Base Camp Sky Reception Plaza
  surface.push({ x: -400, y: 4700 });
  at(-400, 5400);
  at(560, 5400);

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 1 — THE GOLDEN STAIRCASE (0 → 3,600)
  // Bright sunlit cloud campus introducing Stamps, Hall Monitors, and Soul-Tubes.
  // ═══════════════════════════════════════════════════════════════════════════
  at(880, 5320);
  at(1280, 5320); // Stamp #1 plaza (x=1080)
  rubberStamps.push({ x: 1080, groundY: 5320, width: 112, hoverHeight: 195, periodMs: 5200, label: 'DENIED' });
  // Optional High-Road celestial colonnade reached by riding the stamp top or Nimbus/Gust
  platforms.push({ x1: 1220, x2: 1580, y: 5150, thickness: 20, style: 'celestial' });

  at(1640, 5200);
  at(2140, 5200); // Hall Monitor #1 terrace
  hallMonitors.push({ minX: 1760, maxX: 2040, y: 5140, speed: 1.05, facing: -1 });
  props.push({ kind: 'velvetPost', x: 1710 }, { kind: 'goldenArch', x: 2180 });

  at(2460, 5080);
  at(2980, 5080); // Soul-Tube #1 plaza (x=2780)
  soulTubes.push({
    x: 2780,
    intakeY: 5056,
    diverter: { x: 2800, y: 4948 },
    rejectExit: { x: 2520, y: 4930 },
    rejectVel: { x: -6.8, y: -6.2 },
    expressExit: { x: 3060, y: 4840 },
    expressVel: { x: 9.8, y: -5.4 },
  });
  // Express landing high marble terrace (also walkable via steps below)
  platforms.push({ x1: 3040, x2: 3440, y: 4880, thickness: 20, style: 'celestial' });

  at(3260, 4980);
  at(3640, 4840);
  signs.push({ x: 3480, text: 'WEIGHTLESSNESS DEPT.', subtitle: 'KEEP HELMETS TETHERED' });
  props.push({ kind: 'hrCloudBoard', x: 3560 });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 2 — THE WEIGHTLESSNESS ANNEX (3,600 → 7,400)
  // Twilight stratosphere introducing Zero-G Starlight Domes + multi-tool sky-flow.
  // ═══════════════════════════════════════════════════════════════════════════
  at(3940, 4840);
  // Wide sunken celestial amphitheatre bridged by Starlight Dome #1 (smooth <= 20° exit slope!)
  at(4140, 4900);
  at(4460, 4900);
  at(4740, 4800);
  starlightDomes.push({ x: 4300, y: 4740, radius: 235, gravityScale: 0.16, driftVx: 0.045, driftVy: -0.025 });
  platforms.push({ x1: 4160, x2: 4540, y: 4620, thickness: 18, style: 'celestial' });
  props.push({ kind: 'floatingDesk', x: 4040 });

  at(4960, 4740);
  at(5880, 4740); // Stamp #2 + Hall Monitor #2 bureaucratic checkpoint
  rubberStamps.push({ x: 5180, groundY: 4740, width: 116, hoverHeight: 195, periodMs: 5000, phaseOffsetMs: 1100, label: 'REJECTED' });
  hallMonitors.push({ minX: 5480, maxX: 5760, y: 4678, speed: 1.15, facing: -1 });
  platforms.push({ x1: 5340, x2: 5820, y: 4565, thickness: 20, style: 'celestial' });
  props.push({ kind: 'velvetPost', x: 5420 }, { kind: 'goldenArch', x: 5900 });

  at(6140, 4640);
  at(6560, 4640); // Soul-Tube #2 -> launches EXPRESS UP straight into Starlight Dome #2!
  soulTubes.push({
    x: 6360,
    intakeY: 4616,
    diverter: { x: 6385, y: 4508 },
    rejectExit: { x: 6120, y: 4490 },
    rejectVel: { x: -7.2, y: -6.0 },
    expressExit: { x: 6680, y: 4400 },
    expressVel: { x: 10.2, y: -5.0 },
  });

  at(6740, 4680);
  at(7040, 4680);
  at(7360, 4560);
  at(7580, 4480);
  starlightDomes.push({ x: 6880, y: 4490, radius: 245, gravityScale: 0.15, driftVx: 0.05, driftVy: -0.03 });
  platforms.push({ x1: 6720, x2: 7160, y: 4360, thickness: 18, style: 'celestial' });
  signs.push({ x: 7360, text: 'EXECUTIVE SKY-SPIRE', subtitle: 'NO MORTALS PAST DESK 4' });
  props.push({ kind: 'floatingDesk', x: 7440 });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 3 — THE EXECUTIVE SKY-SPIRE (7,400 → 11,000)
  // Purely celestial multi-hazard architecture: Cloud Lifts, stacked viaducts, combos.
  // ═══════════════════════════════════════════════════════════════════════════
  at(7860, 4380);
  at(8360, 4380); // Cloud Lift #1 ascending past Stamp #3
  movingPlatforms.push({
    x1: 7740,
    y1: 4320,
    x2: 8160,
    y2: 4150,
    width: 132,
    thickness: 22,
    periodMs: 5600,
    style: 'cloudLift',
  });
  rubberStamps.push({ x: 8060, groundY: 4380, width: 116, hoverHeight: 198, periodMs: 4900, phaseOffsetMs: 700, label: 'NO SUN' });
  platforms.push({ x1: 8220, x2: 8660, y: 4150, thickness: 20, style: 'celestial' });

  at(8700, 4260);
  at(9560, 4260); // Hall Monitor #3 + Stamp #4 twin security hall
  hallMonitors.push({ minX: 8820, maxX: 9100, y: 4198, speed: 1.2, facing: -1 });
  rubberStamps.push({ x: 9360, groundY: 4260, width: 118, hoverHeight: 196, periodMs: 4800, phaseOffsetMs: 2100, label: 'DENIED' });
  props.push({ kind: 'goldenArch', x: 8740 }, { kind: 'velvetPost', x: 9160 });

  at(9800, 4180);
  at(10140, 4180); // Zero-G Dome #3 with a floating Hall Monitor #4 inside the upper arc!
  starlightDomes.push({ x: 9970, y: 4000, radius: 245, gravityScale: 0.16, driftVx: 0.045, driftVy: -0.025 });
  hallMonitors.push({ minX: 9860, maxX: 10120, y: 3960, speed: 1.05, facing: -1 });
  platforms.push({ x1: 9840, x2: 10200, y: 3880, thickness: 18, style: 'celestial' });

  at(10380, 4090);
  at(10700, 4090); // Soul-Tube #3 launching up to the Spire Crown
  soulTubes.push({
    x: 10480,
    intakeY: 4066,
    diverter: { x: 10505, y: 3958 },
    rejectExit: { x: 10260, y: 3940 },
    rejectVel: { x: -6.8, y: -5.8 },
    expressExit: { x: 10760, y: 3820 },
    expressVel: { x: 10.4, y: -5.6 },
  });
  platforms.push({ x1: 10740, x2: 11100, y: 3860, thickness: 20, style: 'celestial' });

  at(10980, 3980);
  at(11260, 3880);
  signs.push({ x: 11020, text: 'PLEASE DO NOT TOUCH SUN', subtitle: 'SOLAR THRESHOLD AHEAD' });
  props.push({ kind: 'hrCloudBoard', x: 11100 });

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT 4 — THE SOLAR THRESHOLD (11,000 → 14,400)
  // Colossal nervous Sun, Nervous Sun Flares, final security gauntlet, Zero-G leap!
  // ═══════════════════════════════════════════════════════════════════════════
  at(11760, 3880); // Sun Flare #1 solo intro (x=11520)
  sunFlares.push({ x: 11520, groundY: 3880, halfWidth: 32, periodMs: 5400, telegraphMs: 1480, activeMs: 1500, phaseOffsetMs: 400 });

  at(12040, 3780);
  at(12640, 3780); // Twin Staggered Sun Flares #2 & #3 + overhead Cloud-Lift #2
  sunFlares.push(
    { x: 12160, groundY: 3780, halfWidth: 32, periodMs: 5400, telegraphMs: 1450, activeMs: 1500, phaseOffsetMs: 0 },
    { x: 12460, groundY: 3780, halfWidth: 32, periodMs: 5400, telegraphMs: 1450, activeMs: 1500, phaseOffsetMs: 2500 },
  );
  movingPlatforms.push({
    x1: 11980,
    y1: 3630,
    x2: 12580,
    y2: 3560,
    width: 136,
    thickness: 22,
    periodMs: 5800,
    style: 'cloudLift',
  });
  props.push({ kind: 'goldenArch', x: 12680 });

  at(12900, 3680);
  at(13780, 3680); // Final HR Security Gauntlet: Stamp #5 + Sun Flare #4 + Hall Monitor #5
  rubberStamps.push({ x: 13000, groundY: 3680, width: 118, hoverHeight: 196, periodMs: 5000, phaseOffsetMs: 900, label: 'FINAL WARN' });
  sunFlares.push({ x: 13300, groundY: 3680, halfWidth: 32, periodMs: 5200, telegraphMs: 1450, activeMs: 1500, phaseOffsetMs: 1600 });
  hallMonitors.push({ minX: 13480, maxX: 13720, y: 3618, speed: 1.2, facing: -1 });
  platforms.push({ x1: 13160, x2: 13660, y: 3505, thickness: 20, style: 'celestial' });
  props.push({ kind: 'velvetPost', x: 13440 });

  // Grand Zero-G Ascension Leap up onto The Sun's Front Porch! (gentle <= 20° slope!)
  at(14060, 3580);
  at(14320, 3490);
  at(14860, 3490);
  starlightDomes.push({ x: 14040, y: 3440, radius: 250, gravityScale: 0.14, driftVx: 0.06, driftVy: -0.04 });
  signs.push({ x: 14240, text: 'PERMANENT TENURE', subtitle: 'THE SUN’S FRONT PORCH' });
  props.push({ kind: 'sunPorch', x: 14560 });

  // Right boundary wall
  surface.push({ x: 14860, y: 2780 });

  return {
    id: 'mt-audacity',
    name: 'Mt. Audacity',
    subtitle: 'Golden cloud campus, cosmic stamps, soul-tubes, zero-G domes & a very nervous Sun.',
    badge: 'Finale',
    surface,
    start: { x: 0, y: 5370 },
    summitX: 14400,
    sun: { x: 14680, y: 2950 },
    biomes: { alpineX: 4000, ridgeX: 10800, blend: 380 },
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
    movingPlatforms,
    rubberStamps,
    soulTubes,
    hallMonitors,
    starlightDomes,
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
  subtitle: 'Golden cloud campus, cosmic stamps, soul-tubes, zero-G domes & a very nervous Sun.',
  badge: 'Finale',
  posterTheme: 'celestial',
  altitudeM: 9999,
  meta: 'Pure Celestial · 4 Acts',
  danger: 3,
  caseFile: CASE_FILE,
  sprint: SPRINT_TARGETS,
  defaultLoadout: DEFAULT_AUDACITY_LOADOUT,
  build: buildMtAudacityLevel,
};
