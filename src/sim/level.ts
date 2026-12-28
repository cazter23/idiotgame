// Mountain definitions and registry. Each mountain is one continuous surface, walked left to right (uphill = smaller y).
import { MT_AUDACITY_LEVEL } from './levels/mt-audacity';
import { MT_BLUNDER_LEVEL } from './levels/mt-blunder';
import { MT_MIRAGE_LEVEL } from './levels/mt-mirage';
import { MT_SIZZLE_LEVEL } from './levels/mt-sizzle';
import { MT_WIPEOUT_LEVEL } from './levels/resort';
import { TUTORIAL_LEVEL } from './levels/tutorial';
import {
  CAMPAIGNS,
  filterLevelsForCampaign,
  nextLevelIdInCampaign,
  type CampaignDef,
  type CampaignId,
  type SummitTargetKind,
} from './campaigns';
import type { PowerKind } from './powers';
import type { WorldRuleDef } from './world-rules';
import type {
  CustomBackdropKind,
  CustomCampKind,
  CustomColorKey,
  CustomColorPalette,
  CustomFoliageStyle,
  CustomLookDef,
  CustomMusicTrack,
  CustomSkyFx,
  CustomSummitCrownKind,
  CustomSummitSpectacleKind,
  CustomTerrainStyle,
  CustomWeatherKind,
  LevelVisualTheme,
} from './custom-theme-contract';

export type {
  CustomBackdropKind,
  CustomCampKind,
  CustomColorKey,
  CustomColorPalette,
  CustomFoliageStyle,
  CustomLookDef,
  CustomMusicTrack,
  CustomSkyFx,
  CustomSummitCrownKind,
  CustomSummitSpectacleKind,
  CustomTerrainStyle,
  CustomWeatherKind,
  LevelVisualTheme,
};

export interface Pt {
  x: number;
  y: number;
}

export interface PondDef {
  x1: number;
  x2: number;
  surfaceY: number;
  bottomY: number;
  lureText?: string;
}

export interface BearDef {
  minX: number;
  maxX: number;
  y: number;
  /** Optional initial patrol facing (1 = right, -1 = left). Defaults to 1. */
  facing?: 1 | -1;
  lureText?: string;
}

export interface ChasmDef {
  x1: number;
  x2: number;
  topY: number;
  floorY: number;
  /** Optional width (px) of a localized center drop-board panel that opens when Gary commits to the coin dive. */
  dropPanelWidth?: number;
  lureText?: string;
}

export interface BoulderZoneDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  /** Gary inside [fromX, toX] triggers boulders. */
  fromX: number;
  toX: number;
  spawn: Pt;
  minGapMs: number;
  maxGapMs: number;
  /** Optional finite boulder count per pass before giving a passage window (defaults to BOULDERS.defaultMaxSpawns). */
  maxSpawns?: number;
  /** Optional delay before the first boulder spawns on entry (defaults to BOULDERS.firstDelayMs). */
  firstDelayMs?: number;
  /** Optional initial downhill launch speed (defaults to BOULDERS.rollSpeed). */
  rollSpeed?: number;
  lureText?: string;
}

/** Loose-gravel runout pocket that visibly slows and settles rolling boulders so they crumble instead of rolling back across earlier encounters. */
export interface BoulderCatchDef {
  x1: number;
  x2: number;
}

export interface SnowballZoneDef {
  /** Gary inside [fromX, toX] triggers Growing Snowballs. */
  fromX: number;
  toX: number;
  spawn: Pt;
  minGapMs: number;
  maxGapMs: number;
  maxSpawns?: number;
  lureText?: string;
}

export interface SnowballPatchDef {
  /** Horizontal world coordinate of the loose-snow mound Gary inadvertently mounts. */
  x: number;
  /** Optional x coordinate where the snow roll naturally runs out into soft powder. */
  runoutX?: number;
  /** Optional radius growth per px rolled (defaults to SNOWBALL.patchGrowthPerPx). */
  growthPerPx?: number;
  lureText?: string;
}

export interface AvalancheDef {
  /** Crossing this x triggers the ridge crack telegraph (never triggers on respawn inside the zone). */
  triggerX: number;
  /** World x of the cracking ridge crest where the avalanche front originates. */
  ridgeX: number;
  /** World x where the avalanche loses energy and dissipates into a marked powder runout. */
  runoutX: number;
  /** Optional base downhill front speed in px/tick (defaults to AVALANCHE.baseSpeed). */
  speed?: number;
  /** Optional number of readable divertible snow masses along the front (defaults to 3). */
  massCount?: number;
  lureText?: string;
}

export interface CorniceDef {
  x1: number;
  x2: number;
  /** Top walkable elevation of the overhanging snow lip (sim y, y down). */
  y: number;
  /** Which bank supports the cornice overhang (defaults to 'left'). */
  anchorSide?: 'left' | 'right';
  /** Time from first footstep until local shear drop in ms (defaults to CORNICE.crackMs). */
  crackMs?: number;
  /** Rebuild time after shearing off in ms (defaults to CORNICE.rebuildMs). */
  rebuildMs?: number;
}

export interface GeyserDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  /** Practice vents launch safely even when Gary walks into the center. */
  gentle?: boolean;
  /** Start the first rumble on approach instead of using the global clock. */
  onApproach?: boolean;
  /** Horizontal world coordinate of the hot-spring vent. */
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  /** Optional total cycle period in ms (defaults to GEYSER.periodMs). */
  periodMs?: number;
  /** Optional rumble telegraph duration in ms (defaults to GEYSER.telegraphMs). */
  telegraphMs?: number;
  /** Optional active eruption duration in ms (defaults to GEYSER.eruptMs). */
  eruptMs?: number;
  /** Deterministic phase offset in ms so adjacent geysers can stagger. */
  phaseOffsetMs?: number;
  /** Optional forward tilt of the steam plume in degrees (0 = vertical, positive tilts uphill right). */
  angleDeg?: number;
  /** Optional half-width of the useful outer lifting steam envelope (defaults to GEYSER.outerHalfWidth). */
  outerHalfWidth?: number;
  lureText?: string;
}

export interface ChomperDef {
  /** Horizontal world coordinate of the Chomper Plant. */
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  /** Direction the snapping jaws face (-1 faces downhill toward Gary by default). */
  facing?: 1 | -1;
  lureText?: string;
}

export interface LavaPitDef {
  x1: number;
  x2: number;
  surfaceY: number;
  bottomY: number;
  /** Optional vertical breathing amplitude (px) for surging caldera magma tides. */
  surgeAmp?: number;
  /** Optional magma surge cycle duration in ms (defaults to 5400 ms). */
  surgePeriodMs?: number;
  /** Optional phase offset in ms so adjacent caldera bays swell in waves. */
  surgePhaseMs?: number;
  /** Optional flag for secondary bays of a single connected caldera so Gary doesn't repeat toe-dip at every seam. */
  quietLure?: boolean;
  lureText?: string;
}

export interface BlowholeDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  /** Horizontal world coordinate of the volcanic magma fissure. */
  x: number;
  /** Sustained vertical plume height in px (defaults to BLOWHOLE.height). */
  height?: number;
  /** Total deterministic cycle period in ms (defaults to BLOWHOLE.periodMs). */
  periodMs?: number;
  /** Fissure glow + rumble telegraph duration in ms (defaults to BLOWHOLE.telegraphMs). */
  telegraphMs?: number;
  /** Sustained active eruption duration in ms (defaults to BLOWHOLE.eruptMs). */
  eruptMs?: number;
  /** Deterministic phase offset in ms. */
  phaseOffsetMs?: number;
}

export interface LavaVentDef {
  /** Horizontal world coordinate of the volcanic mortar vent. */
  x: number;
  /** Gary inside [fromX, toX] triggers lobbed Lava Bombs. */
  fromX: number;
  toX: number;
  /** Optional total cycle period in ms (defaults to LAVA.ventPeriodMs). */
  periodMs?: number;
  /** Optional dotted-arc telegraph duration in ms (defaults to LAVA.ventTelegraphMs). */
  telegraphMs?: number;
  /** Horizontal offset from vent x where the lobbed magma bomb aims (negative = downhill toward Gary). */
  targetOffsetX: number;
  /** Optional finite bomb count per pass before pausing (defaults to LAVA.defaultMaxSpawns). */
  maxSpawns?: number;
  lureText?: string;
}

export interface CrumbleBridgeDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  x1: number;
  x2: number;
  y: number;
  /** Optional shake duration before collapse in ms (defaults to BRIDGE.collapseMs). */
  collapseMs?: number;
  /** Optional rebuild delay after collapse in ms (defaults to BRIDGE.rebuildMs). */
  rebuildMs?: number;
  /** Visual material theme (defaults to 'basalt'). */
  style?: 'basalt' | 'alpine';
  lureText?: string;
}

export type PlatformStyle = 'sandstone' | 'wood' | 'ice' | 'basalt' | 'celestial' | 'bamboo';
export type PlatformRole = 'lookout' | 'quarry' | 'gazebo';

/** Static elevated High-Road ledge (one-way jump-through by default, or solid when `solid: true`). */
export interface PlatformDef {
  x1: number;
  x2: number;
  /** Top walkable surface Y in sim coords (y down). */
  y: number;
  thickness?: number;
  solid?: boolean;
  style?: PlatformStyle;
  /** Optional structural dressing cue distinguishing authored high-road identities (e.g. picnic lookout vs quarry trestle). */
  role?: PlatformRole;
}

export type MovingPlatformStyle = 'counterweight' | 'gondola' | 'basalt' | 'cloudLift';

/** Oscillating or weight-triggered solid platform slab (Counterweight Stone Elevator, Ski-Lift Gondola, Basalt Ferry). */
export interface MovingPlatformDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  /** Endpoint A center coordinates (sim coords). */
  x1: number;
  y1: number;
  /** Endpoint B center coordinates (sim coords). */
  x2: number;
  y2: number;
  width: number;
  thickness?: number;
  periodMs?: number;
  phaseOffsetMs?: number;
  style?: MovingPlatformStyle;
  /** 'cycle' oscillates continuously; 'weight' waits at endpoint 1 and glides to endpoint 2 the instant Gary steps on. */
  trigger?: 'cycle' | 'weight';
  /** One-way travel duration in ms for 'weight' mode (defaults to ~42% of periodMs). */
  travelMs?: number;
  /** Pause duration at endpoint 2 after Gary exits before returning in 'weight' mode (defaults to 1100 ms). */
  holdMs?: number;
}

/** Ancient massive stone slab rotating on a visible temple axle (bridge, ramp, launcher, and dynamic prism shade). */
export interface RotatingSlabDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  pivotX: number;
  pivotY: number;
  /** Full length of the stone slab across its axle, in px. */
  length: number;
  thickness?: number;
  /** 'seesaw' oscillates smoothly between [-maxAngle, +maxAngle]; 'continuous' turns steadily. */
  mode?: 'seesaw' | 'continuous';
  /** Half-angle amplitude in radians for 'seesaw' mode (defaults to 0.58 rad ≈ 33 deg). */
  maxAngle?: number;
  /** Full cycle period in ms (defaults to ROTATING_SLAB.periodMs). */
  periodMs?: number;
  phaseOffsetMs?: number;
  /** Rotation direction (+1 clockwise / -1 counter-clockwise for continuous mode). */
  dir?: 1 | -1;
}

/** Giant Swinging Sun-Dial Pendulum suspended from an overhead temple pivot. */
export interface SunPendulumDef {
  pivotX: number;
  pivotY: number;
  /** Arm length from pivot to sun-disc bob center, in px. */
  armLength: number;
  bobRadius?: number;
  /** Half-angle swing amplitude in radians. */
  maxAngle?: number;
  periodMs?: number;
  phaseOffsetMs?: number;
  lureText?: string;
}

/** Ancient rotating Solar Prism emitting a physically occludable sweeping sun-laser beam. */
export interface SolarPrismDef {
  x: number;
  y: number;
  /** Minimum sweep angle in radians (0 = right, PI/2 = down, PI = left). */
  minAngle: number;
  /** Maximum sweep angle in radians. */
  maxAngle: number;
  range?: number;
  periodMs?: number;
  phaseOffsetMs?: number;
  lureText?: string;
}

export interface UpdraftDef {
  /** Horizontal world coordinate of the ground fissure/vent. */
  x: number;
  width?: number;
  height?: number;
  lift?: number;
  forwardPush?: number;
  style?: 'thermal' | 'canyon';
}

export interface MushroomDef {
  /** Horizontal world coordinate of the rooted Giant Jungle Mushroom. */
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  radius?: number;
  bounceVy?: number;
  bounceVx?: number;
}

export interface PowderZoneDef {
  x1: number;
  x2: number;
}

export interface ScreeZoneDef {
  x1: number;
  x2: number;
}

export interface DustDevilDef {
  minX: number;
  maxX: number;
  y: number;
  speed?: number;
  radius?: number;
  lureText?: string;
}

export interface QuicksandDef {
  x1: number;
  x2: number;
  surfaceY: number;
  bottomY: number;
  lureText?: string;
}

export interface FallingTreeDef {
  /** Horizontal world coordinate of the notched tree stump. */
  x: number;
  /** Length of the tipping trunk in px (defaults to TREE.height). */
  height?: number;
  /** Initial lean / natural fall direction (+1 right/uphill, -1 left/downhill; defaults to 1). */
  leanDir?: 1 | -1;
  /** Whether Gary approaching starts the creaking groan telegraph automatically (defaults to true). */
  triggerOnApproach?: boolean;
  lureText?: string;
}

export interface StormDef {
  /** Where the storm cloud hangs (it's STORM.cloudHeight above the ground here). */
  x: number;
  /** Optional teaching lightning-rod placement patch x (within strikeRange) for a subtle height guide. */
  rodHintX?: number;
  lureText?: string;
}

export interface RubberStampDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  x: number;
  groundY?: number;
  width?: number;
  hoverHeight?: number;
  periodMs?: number;
  telegraphMs?: number;
  phaseOffsetMs?: number;
  label?: string;
  lureText?: string;
}

export interface SoulTubeDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  x: number;
  intakeY?: number;
  diverter?: Pt;
  rejectExit: Pt;
  rejectVel?: Pt;
  rejectCtrl?: Pt;
  expressExit: Pt;
  expressVel?: Pt;
  expressCtrl?: Pt;
  lureText?: string;
}

export interface HallMonitorDef {
  minX: number;
  maxX: number;
  y?: number;
  speed?: number;
  facing?: 1 | -1;
  lureText?: string;
}

export interface StarlightDomeDef {
  x: number;
  y: number;
  radius?: number;
  gravityScale?: number;
  driftVx?: number;
  driftVy?: number;
  lureText?: string;
}

export interface SunFlareDef {
  /** Optional stable creator id for triggerPad linking. */
  id?: string;
  x: number;
  groundY?: number;
  height?: number;
  halfWidth?: number;
  periodMs?: number;
  telegraphMs?: number;
  activeMs?: number;
  phaseOffsetMs?: number;
  lureText?: string;
}

export interface IceZoneDef {
  x1: number;
  x2: number;
}

export interface WindZoneDef {
  x1: number;
  x2: number;
  /** Gust direction: -1 pushes downhill (headwind), 1 pushes uphill (tailwind). Defaults to -1. */
  dir?: -1 | 1;
}

/** Custom Base Camp trailhead sign text (prevents campaign branding on custom levels). */
export interface BaseCampSignDef {
  title: string;
  subtitle?: string;
}

/** Pure-data gameplay physics/power modifiers authored on a custom mountain. */
export interface CustomRulesDef {
  gravityScale?: number;
  walkSpeedScale?: number;
  faithMaxScale?: number;
  faithRegenScale?: number;
  windBias?: number;
  ironGary?: boolean;
  allowedPowers?: PowerKind[];
}

/** Custom respawn flag placed along a course. */
export interface CustomCheckpointDef {
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  label?: string;
}

/** Generic pressure pedal that toggles/activates linked platforms, slabs, geysers, blowholes, tubes, hazards, or boulder zones. */
export interface TriggerPadDef {
  id?: string;
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  width?: number;
  /** Legacy single linked target id (kept for KGA1_/KGA2_ backwards compatibility). */
  targetId?: string;
  /** Multiple linked triggerable item ids (up to 12 unique ids). */
  targetIds?: string[];
  /** Optional delay in ms before linked targets activate (clamped [0, 5000], default 0). */
  delayMs?: number;
}

/** Invisible story-beat marker that makes Gary speak a custom line when he walks past. */
export interface QuipTriggerDef {
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  text: string;
  once?: boolean;
}

/** Localized rectangular gravity multiplier zone for custom mountains. */
export interface GravityZoneDef {
  x1: number;
  x2: number;
  yTop: number;
  yBottom: number;
  gravityScale: number;
}

export type GameMode = 'casual' | 'sprint';

/** A landmark gate used to record Sunset Sprint split times. */
export interface SprintSplitDef {
  readonly label: string;
  readonly x: number;
}

/** Fixed deterministic Sunset Sprint targets and canonical seed for one mountain. */
export interface SprintTargets {
  /** Fixed deterministic seed used for canonical Sunset Sprint runs on this mountain. */
  readonly seed: number;
  readonly bronzeSeconds: number;
  readonly silverSeconds: number;
  readonly goldSeconds: number;
  readonly deitySeconds: number;
  /** Optional Sprint split gates; falls back to the mountain's trail signs sorted by x. */
  readonly splits?: readonly SprintSplitDef[];
}

/** Clean title-case label derived from a trail sign when a mountain has no curated Sprint splits. */
function splitLabelFromSign(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/** Curated Sprint splits when defined, otherwise the mountain's trail signs sorted left to right. */
export function resolveSprintSplits(level: Pick<LevelDef, 'sprint' | 'signs'>): readonly SprintSplitDef[] {
  if (level.sprint?.splits) return level.sprint.splits;
  return [...(level.signs ?? [])]
    .sort((a, b) => a.x - b.x)
    .map((sign) => ({ label: splitLabelFromSign(sign.text), x: sign.x }));
}

export interface GoatDef {
  /** Where the mountain goat stands guard (y is sampled from terrain unless provided). */
  x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
  /** Optional left/right patrol bounds (defaults to x ± 45). */
  minX?: number;
  maxX?: number;
  /** Optional initial facing (-1 faces downhill toward Gary by default). */
  facing?: 1 | -1;
  lureText?: string;
}

export interface BeehiveDef {
  /** Where the beehive hangs above the trail. */
  x: number;
  /** Optional height above ground in px (defaults to BEEHIVE.hangHeight). */
  height?: number;
  lureText?: string;
}

/** Where each visual biome begins along the climb (sim x). */
export interface BiomeRanges {
  alpineX: number;
  ridgeX: number;
  /** Half-width (px) of the smooth blend across biome borders. Defaults to 240. */
  blend?: number;
}

/** Per-mountain HR performance review thresholds (overrides config.ts REVIEW defaults). */
export interface ReviewTargets {
  speedSeconds?: number;
  miracleShrines?: number;
  maxDeaths?: number;
}

/** Comic wooden trail signpost placed behind the path. */
export interface TrailSignDef {
  x: number;
  text: string;
  subtitle?: string;
  clawed?: boolean;
  snowy?: boolean;
  width?: number;
  rotZ?: number;
}

/** Handcrafted environmental storytelling props tucked behind the gameplay lane. */
export type SceneryPropDef = (
  | { kind: 'picnic'; x: number; stumpX?: number }
  | { kind: 'crate'; x: number; stumpX?: number }
  | { kind: 'snappedTrunk'; x: number; tone?: number }
  | { kind: 'cairn'; x: number; tone?: number }
  | { kind: 'incidentBoard'; x: number }
  | { kind: 'clawedPost'; x: number }
  | { kind: 'singedGear'; x: number; tone?: number }
  | { kind: 'flattenedCamp'; x: number }
  | { kind: 'bentSign'; x: number }
  | { kind: 'oldShrine'; x: number; tone?: number }
  | { kind: 'closedBarrier'; x: number }
  | { kind: 'brokenSled'; x: number }
  | { kind: 'slalomGate'; x: number; color?: number }
  | { kind: 'hikerSnowman'; x: number }
  | { kind: 'tikiTotem'; x: number }
  | { kind: 'seismograph'; x: number }
  | { kind: 'obsidianSpire'; x: number }
  | { kind: 'hrObelisk'; x: number }
  | { kind: 'hieroglyphTablet'; x: number }
  | { kind: 'sphinxMarmot'; x: number }
  | { kind: 'crackedHourglass'; x: number }
  | { kind: 'desertPyramid'; x: number }
  | { kind: 'goldenArch'; x: number }
  | { kind: 'floatingDesk'; x: number }
  | { kind: 'velvetPost'; x: number }
  | { kind: 'hrCloudBoard'; x: number }
  | { kind: 'sunPorch'; x: number }
  | { kind: 'campfireRing'; x: number }
  | { kind: 'trailLantern'; x: number }
  | { kind: 'waypost'; x: number }
  | { kind: 'iceStatue'; x: number }
  | { kind: 'skiPylon'; x: number }
  | { kind: 'tikiTorch'; x: number }
  | { kind: 'glowShrooms'; x: number }
  | { kind: 'saguaro'; x: number }
  | { kind: 'sundial'; x: number }
  | { kind: 'neonGate'; x: number }
  | { kind: 'crystalCluster'; x: number }
  | { kind: 'radarDish'; x: number }
  | { kind: 'streetLamp'; x: number }
  | { kind: 'trophyPlinth'; x: number }
) & {
  /** Optional surface elevation override (defaults to terrain height at x). */
  y?: number;
};

/** Heaven HR filing note and travel-poster dispatch metadata for a mountain. */
export interface CaseFileDef {
  /** Short Heaven HR case code, e.g. 'CASE #001 · ORIENTATION'. */
  readonly code: string;
  /** 1–2 sentence pre-climb Heaven HR assignment note. */
  readonly brief: string;
  /** 1–2 sentence post-climb 'Case Closed' note shown at the summit. */
  readonly epilogue: string;
  /** Gary's earnest lowercase reaction quote (≤ 30 chars, matches dialogue rules). */
  readonly garyQuote: string;
  /** Short hazard forecast chips shown on the HR slip (2–5 concise labels). */
  readonly hazards: readonly string[];
  /** Level-specific loading status lines cycled across build stages. */
  readonly loadLines: readonly string[];
}

/** KGA2_ encodes this registry by index. Append new gags at the end. */
export const MARMOT_GAGS = [
  'sketch',
  'practiceHop',
  'miniShrine',
  'honeyHeist',
  'sled',
  'staticSummit',
  'snowboard',
  'marshmallow',
  'auroraCheer',
  'sunbathe',
  'lavaSmore',
  'palmFan',
  'sunHat',
  'sandCastle',
  'obeliskCheer',
  'cloudClipboard',
  'zeroGFloat',
  'finalePanel',
  'safetyDemo',
  'burrowRelay',
  'fieldCamera',
  'impactLab',
  'emergencyCrew',
  'stampOffice',
] as const;

export type MarmotGag = (typeof MARMOT_GAGS)[number];

/** Background marmot spectator placed along the trail. */
export interface MarmotCameoDef {
  /** World x position (sim px) along the climb. */
  readonly x: number;
  /** Optional surface elevation override (defaults to terrain height at x). */
  readonly y?: number;
  /** Optional depth lane behind gameplay (Three.js z, defaults to -2.1). */
  readonly z?: number;
  /** Facing direction (1 = uphill toward sun, -1 = downhill toward Gary). */
  readonly facing?: 1 | -1;
  /** Tiny matching red beanie (used for the summit cameo and Mt. Blunder hijinks). */
  readonly beanie?: boolean;
  /** Scene-specific background gag / prop animation for this cameo. */
  readonly gag?: MarmotGag;
}

/** Optional distant midground landmarks tucked on the back ridge spur. */
export interface MidgroundDef {
  waterfallX?: number;
  /** 'meadow' softens the spillway into terraced grassy banks + plunge pool; defaults to 'cliff'. */
  waterfallStyle?: 'meadow' | 'cliff';
  towerX?: number;
  /** A distant silhouetted cable car line spanning between two valley ridges. */
  cableCar?: { x1: number; x2: number };
  /** A tiny distant valley cabin tucked on the near ridge spur with a rising smoke wisp. */
  cabinX?: number;
}

export type TutorialPower = PowerKind;

export type HazardCounterOutcome = 'block' | 'ricochet' | 'smash' | 'bullseye' | 'spook' | 'scatter' | 'rod';

export type TutorialTrigger =
  | { kind: 'range'; minX: number; maxX: number }
  | { kind: 'shrine' };

export type TutorialComplete =
  | { kind: 'power'; power: TutorialPower }
  | {
      kind: 'counter';
      hazard: string;
      power?: TutorialPower;
      outcomes?: readonly HazardCounterOutcome[];
      ackDesktop?: string;
      ackTouch?: string;
      doneDesktop?: string;
      doneTouch?: string;
    }
  | { kind: 'pastX'; x: number }
  | { kind: 'timer'; ms: number };

/** Pure-data onboarding hint attached to a level (rendered by TutorialOverlay). */
export interface TutorialStepDef {
  id: string;
  /** Short Heaven HR memo heading. */
  title: string;
  /** Desktop hint copy. Placeholders `{earth}`, `{boulder}`, `{nimbus}`, `{tether}` and `*Mouse` variants expand from Settings & active loadout. */
  desktop: string;
  /** Touch-device hint copy. */
  touch: string;
  /** Optional HUD power icon to spotlight while this memo is active. */
  highlight?: TutorialPower;
  /** When this step becomes eligible to show. */
  trigger: TutorialTrigger;
  /** Optional prerequisite step id that must be done, unless Gary passes `bypassAfterX`. */
  after?: string;
  /** Optional x at which the `after` prerequisite is waived so a skipped lesson can't block this step. */
  bypassAfterX?: number;
  /** What marks this step done (flashes a brief checkmark before dismissing). */
  complete: TutorialComplete;
}

export interface LevelDef {
  readonly sunny?: boolean;
  readonly blunder?: boolean;
  readonly resort?: boolean;
  readonly sizzle?: boolean;
  readonly mirage?: boolean;
  readonly audacity?: boolean;
  /** Story cinematic chapter handoff metadata for casual campaign climbs. */
  readonly chapter?: { readonly intro: string; readonly ending: string; readonly handoff: number };
  /** Whether casual campaign story-field set pieces render on this mountain. */
  readonly hasStoryCamp?: boolean;
  /** Whether switching game modes requires rebuilding the static camp set pieces. */
  readonly hasDynamicCamp?: boolean;
  /** Stable slug used for URLs (?level=...), saved records, and lookups. */
  id: string;
  /** Campaign this mountain belongs to (defaults to the Day Shift campaign when omitted). */
  readonly campaignId?: CampaignId;
  /** Optional celestial summit target override (defaults to the campaign's default target). */
  readonly summitTarget?: SummitTargetKind;
  /** Optional composable world rules active on this mountain (e.g. gravity tide). */
  readonly worldRules?: readonly WorldRuleDef[];
  /** Player-facing mountain name. */
  name: string;
  /** Short description shown on the mountain picker. */
  subtitle: string;
  /** Optional short tag (e.g. 'Tutorial'). */
  badge?: string;
  surface: Pt[];
  start: Pt;
  summitX: number;
  sun: Pt;
  biomes: BiomeRanges;
  review?: ReviewTargets;
  ponds: PondDef[];
  bears: BearDef[];
  chasms: ChasmDef[];
  boulderZones: BoulderZoneDef[];
  boulderCatches?: BoulderCatchDef[];
  snowballZones?: SnowballZoneDef[];
  snowballPatches?: SnowballPatchDef[];
  avalanches?: AvalancheDef[];
  cornices?: CorniceDef[];
  geysers?: GeyserDef[];
  chompers?: ChomperDef[];
  lavaPits?: LavaPitDef[];
  blowholes?: BlowholeDef[];
  lavaVents?: LavaVentDef[];
  crumbleBridges?: CrumbleBridgeDef[];
  platforms?: PlatformDef[];
  movingPlatforms?: MovingPlatformDef[];
  rotatingSlabs?: RotatingSlabDef[];
  sunPendulums?: SunPendulumDef[];
  solarPrisms?: SolarPrismDef[];
  updrafts?: UpdraftDef[];
  mushrooms?: MushroomDef[];
  dustDevils?: DustDevilDef[];
  quicksands?: QuicksandDef[];
  storms: StormDef[];
  rubberStamps?: RubberStampDef[];
  soulTubes?: SoulTubeDef[];
  hallMonitors?: HallMonitorDef[];
  starlightDomes?: StarlightDomeDef[];
  sunFlares?: SunFlareDef[];
  fallingTrees?: FallingTreeDef[];
  goats?: GoatDef[];
  beehives?: BeehiveDef[];
  iceZones?: IceZoneDef[];
  powderZones?: PowderZoneDef[];
  screeZones?: ScreeZoneDef[];
  windZones?: WindZoneDef[];
  visualTheme?: LevelVisualTheme;
  themeOverrides?: CustomLookDef;
  /** Optional explicit climb soundtrack override ('none' = ambient beds only). */
  musicTrack?: CustomMusicTrack;
  baseCampSign?: BaseCampSignDef;
  rules?: CustomRulesDef;
  checkpoints?: CustomCheckpointDef[];
  triggerPads?: TriggerPadDef[];
  quipTriggers?: QuipTriggerDef[];
  gravityZones?: GravityZoneDef[];
  signs?: TrailSignDef[];
  props?: SceneryPropDef[];
  midground?: MidgroundDef;
  tutorialSteps?: TutorialStepDef[];
  caseFile?: CaseFileDef;
  marmots?: MarmotCameoDef[];
  /** Optional power loadout for this mountain (defaults to DEFAULT_LOADOUT). */
  defaultLoadout?: readonly PowerKind[];
  /** Sunset Sprint targets and canonical seed for this mountain. */
  sprint?: SprintTargets;
}

export const MOUNTAIN_POSTER_THEMES = ['sunny', 'storm', 'glacier', 'volcano', 'desert', 'celestial'] as const;
export type MountainPosterTheme = (typeof MOUNTAIN_POSTER_THEMES)[number];

export interface LevelEntry {
  readonly id: string;
  /** Campaign this mountain belongs to (defaults to the Day Shift campaign when omitted). */
  readonly campaignId?: CampaignId;
  readonly name: string;
  readonly subtitle: string;
  readonly badge?: string;
  /** Poster illustration style shown on the mountain picker card. */
  readonly posterTheme: MountainPosterTheme;
  /** Approximate climb elevation in metres for the mountain picker card. */
  readonly altitudeM?: number;
  /** Short difficulty or scope label shown on the mountain picker card. */
  readonly meta?: string;
  /** Optional Heaven HR danger rating (1–3) shown as hazard pips on the picker card. */
  readonly danger?: 1 | 2 | 3;
  /** Optional Heaven HR case file briefing/epilogue for this mountain. */
  readonly caseFile?: CaseFileDef;
  /** Optional story cinematic chapter handoff metadata for casual campaign climbs. */
  readonly chapter?: { readonly intro: string; readonly ending: string; readonly handoff: number };
  /** Whether casual campaign story-field set pieces render on this mountain. */
  readonly hasStoryCamp?: boolean;
  /** Whether switching game modes requires rebuilding the static camp set pieces. */
  readonly hasDynamicCamp?: boolean;
  /** Sunset Sprint targets and canonical seed for this mountain. */
  readonly sprint?: SprintTargets;
  /** Default 3-power kit for this mountain (falls back to DEFAULT_LOADOUT). */
  readonly defaultLoadout?: readonly PowerKind[];
  readonly build: () => LevelDef;
}

export const LEVELS: readonly LevelEntry[] = [
  TUTORIAL_LEVEL,
  MT_BLUNDER_LEVEL,
  MT_WIPEOUT_LEVEL,
  MT_SIZZLE_LEVEL,
  MT_MIRAGE_LEVEL,
  MT_AUDACITY_LEVEL,
];
export const DEFAULT_LEVEL_ID = TUTORIAL_LEVEL.id;

export function getLevel(id: string): LevelEntry | undefined {
  return LEVELS.find((l) => l.id === id);
}

/** Return `id` if it matches a registered level, otherwise the default level id. */
export function resolveLevelId(id: string | null | undefined): string {
  return id && getLevel(id) ? id : DEFAULT_LEVEL_ID;
}

export function levelsForCampaign(
  campaignId: CampaignId,
  allLevels: readonly LevelEntry[] = LEVELS,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): LevelEntry[] {
  return filterLevelsForCampaign(campaignId, allLevels, campaigns);
}

export function nextLevelInCampaign(
  levelId: string,
  allLevels: readonly LevelEntry[] = LEVELS,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): LevelEntry | null {
  const nextId = nextLevelIdInCampaign(levelId, campaigns);
  return nextId ? allLevels.find((entry) => entry.id === nextId) ?? null : null;
}

/** The next registered level within `id`'s campaign, or null at the end of its campaign. */
export function nextLevel(id: string): LevelEntry | null {
  return nextLevelInCampaign(id);
}

export function buildLevel(id: string = DEFAULT_LEVEL_ID): LevelDef {
  const entry = getLevel(id);
  if (!entry) throw new Error(`Unknown level: "${id}"`);
  return entry.build();
}
