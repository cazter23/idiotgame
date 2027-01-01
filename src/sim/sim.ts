import type { AudacityRun } from './audacity';
import type { BlunderRun } from './blunder';
import type { MirageRun } from './mirage';
import {
  getMountainDirectors,
  resolveAvalancheBehavior,
  resolvePuntTargetSpans,
  resolveTrialPhysics,
  type AvalancheBehavior,
  type MountainDirector,
  type MountainDirectorKey,
  type PuntTargetSpan,
  type SummitClimaxConfig,
  type TrialPhysicsConfig,
} from './mountains';
import type { SizzleRun } from './sizzle';
import type { SunnyRun } from './sunny';
import type { WinterRun } from './winter';
import Matter from 'matter-js';
import { campaignForLevel, getCampaign, type SummitTargetKind } from './campaigns';
import { CHALLENGE, ENERGY, GARY, POWDER, PX_PER_METRE, QUICKSAND, RAGDOLL, SCREE, SHRINES, SKILL, SPRINT, SUMMIT, TICK_MS } from './config';
import { createCoopStats, type CoopConfig, type CoopStats, type PlayerSlot } from './coop';
import type { DoubleBookingResult, DoubleBookingRuntime } from './double-booking';
import { createGameModeDriver, MODE_CAPABILITIES, type GameModeDriver, type ModeCapabilities, type ModeHost, type SimModeId } from './game-mode';
import type { AuditorAbilityKind, AuditorRoundResult, AuditorShiftConfig, AuditorShiftRuntime } from './auditor-shift';
import type { FriendInputState, FriendModeConfig, FriendModeRuntime, FriendRoundResult } from './friend-mode';
import { buildLevel, type GameMode, type LevelDef, type Pt, type SprintSplitDef } from './level';
import {
  instantiateWorldRules,
  type WorldAction,
  type WorldRuleContext,
  type WorldRuleInstance,
} from './world-rules';
import { SprintModeDriver } from './sprint-mode';
import type { SprintReplayPayload } from './sprint-replay';
import { Terrain } from './terrain';
import { Gary, type DeathKind } from './gary';
import {
  HAZARD_TYPES,
  skyRock,
  type Ctx,
  type Hazard,
  type LostItem,
  type RagdollLaunch,
  type RollingBoulder,
  type Spawner,
} from './hazards';
import { hasBonusModifier } from './modifiers';
import { ALL_POWERS, DEFAULT_LOADOUT, GodPowers, normalizeLoadout, resolveAllowedLoadout, type PowerGesture, type PowerKind } from './powers';
import { Ragdoll, Souvenir, type Pose, type RagdollSpawn } from './ragdoll';
import { CAUSES, LINES, SHRINE_NAMES, pickLine } from './lines';
import {
  applyClutchBonus,
  resolveAuditorCrosswind,
  resolveChronoRelease,
  resolveGaryPillarContact,
  resolveGust,
  stepChronoInteractions,
  stepCrosswind,
  stepFeatherLanding,
  stepNimbusInteractions,
  stepTetherInteractions,
  type PerilState,
  type SynergyContext,
  type SynergyCooldowns,
} from './synergies';
import type {
  GhostSample,
  Grave,
  Modifiers,
  Shrine,
  SimDebugFlags,
  SimEvent,
  SimOptions,
  SunBoopStyle,
  SummitGagKind,
  SummitPerformance,
  WindState,
} from './sim-events';
import {
  debugElectrifyNearestPillar,
  debugForceWin,
  debugKill,
  debugSetClock,
  debugSpawnBoulder,
  debugTeleportGary,
  debugTriggerMiracle,
  type DebugState,
} from './sim-debug';
import {
  activateTriggerTarget,
  stepCustomCheckpoints,
  stepQuipTriggers,
  stepTriggerPads,
} from './sim-triggers';
import {
  observeSummitFlight,
  onSummitGag,
  onSummitPowerTouch,
  stepSummitClimax,
  type SummitState,
} from './sim-summit';

export type {
  Modifiers,
  SimDebugFlags,
  Shrine,
  Grave,
  GhostSample,
  SunBoopStyle,
  SummitGagKind,
  SummitContactPower,
  SummitPerformance,
  ResortBeatKind,
  SimEvent,
  WindState,
  SimOptions,
} from './sim-events';

export { countActiveModifiers } from './modifiers';

export type { SpeechCue } from './gary';
export type { CoopConfig, CoopPlayerStats, CoopRuleset, CoopStats, PlayerSlot } from './coop';
export { createCoopStats, computeCoopHrSuperlatives, playerCanUsePower, powerOwner } from './coop';
export type {
  AuditStamp,
  AuditorAbilityKind,
  AuditorMatchVerdict,
  AuditorRoundEndReason,
  AuditorRoundResult,
  AuditorShiftConfig,
  AuditorShiftRuntime,
  AuditorStats,
  ShiftLength,
} from './auditor-shift';
export {
  AuditorLureSign,
  auditorActorRole,
  auditorCrosswindStrength,
  createAuditorStats,
  evaluateAuditorMatch,
  resolveAuditorGoalX,
  swapAuditorShiftForRound2,
} from './auditor-shift';
export type {
  FriendInputState,
  FriendMatchVerdict,
  FriendModeConfig,
  FriendModeRuntime,
  FriendRoundEndReason,
  FriendRoundResult,
  FriendSabotageStats,
  FriendStamp,
} from './friend-mode';
export {
  createFriendModeRuntime,
  createFriendStats,
  evaluateFriendMatch,
  friendActorRole,
  resolveFriendGoalX,
  swapFriendModeForRound2,
} from './friend-mode';
export type {
  DoubleBookingConfig,
  DoubleBookingPlayerStats,
  DoubleBookingResult,
  DoubleBookingRuntime,
  DoubleBookingStats,
} from './double-booking';
export {
  createDoubleBookingRuntime,
  createDoubleBookingStats,
  evaluateDoubleBookingWinner,
  findSafeWarpX,
  resolveDoubleBookingGoalX,
} from './double-booking';
export type { GameMode } from './level';
export type { SynergyKind } from './synergies';

/** Horizontal offset from Gary's standing spot to where his shrine is planted. */
const SHRINE_PLANT_OFFSET_X = 30;

/** How Gary's ragdoll flies for each way a hazard can kill him (falls are handled in spawnRagdoll). */
const DEATHS: Partial<Record<DeathKind, RagdollLaunch>> = Object.assign({}, ...HAZARD_TYPES.map((t) => t.deaths ?? {}));

/**
 * The whole game, minus how it looks. Fixed 60 Hz ticks, deterministic apart from
 * boulder spawn randomness. Nothing in here may import three.js or touch the DOM.
 */
export class Sim implements Ctx {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly level: LevelDef;
  /** Resolved celestial summit target for this climb (campaign default unless overridden by the mountain). */
  readonly summitTarget: SummitTargetKind;
  /** Active composable world rules for this mountain. */
  readonly worldRules: readonly WorldRuleInstance[];
  /** Active mountain set-piece directors in deterministic tick order. */
  readonly directors: readonly MountainDirector[] = [];
  /** Active directors by registry key, backing `getDirector` and the typed convenience getters. */
  private readonly directorByKey = new Map<MountainDirectorKey, MountainDirector>();
  get sunny(): SunnyRun | undefined { return this.getDirector<SunnyRun>('sunny'); }
  get blunder(): BlunderRun | undefined { return this.getDirector<BlunderRun>('blunder'); }
  get sizzle(): SizzleRun | undefined { return this.getDirector<SizzleRun>('sizzle'); }
  get mirage(): MirageRun | undefined { return this.getDirector<MirageRun>('mirage'); }
  get audacity(): AudacityRun | undefined { return this.getDirector<AudacityRun>('audacity'); }
  get winter(): WinterRun | undefined { return this.getDirector<WinterRun>('winter'); }

  /** The active director registered under `key`, if any. */
  getDirector<T extends MountainDirector = MountainDirector>(key: MountainDirectorKey): T | undefined {
    return this.directorByKey.get(key) as T | undefined;
  }

  /** Resolved avalanche flow behavior from active mountain directors (defaults to classic 'burial'). */
  get avalancheBehavior(): AvalancheBehavior | undefined {
    return resolveAvalancheBehavior(this.level, this.directors);
  }

  /** Drop/void spans exposed by active mountain directors for eviction-aiming hazards (e.g. HallMonitor). */
  puntTargetSpans(): readonly PuntTargetSpan[] {
    return resolvePuntTargetSpans(this.level, this.directors);
  }

  /** Resolved ski-trial locomotion overrides from active mountain directors, if any. */
  get trialPhysics(): TrialPhysicsConfig | undefined {
    return resolveTrialPhysics(this.level, this.directors);
  }

  /** Active summit climax timings: the first director that owns them, falling back to the generic defaults. */
  get summitConfig(): SummitClimaxConfig {
    for (const director of this.directors ?? []) {
      if (!director.summitConfig) continue;
      const config = director.summitConfig;
      return {
        climaxMs: config.climaxMs ?? SUMMIT.climaxMs,
        postBoopMs: config.postBoopMs ?? SUMMIT.postBoopMs,
        maxClimaxMs: config.maxClimaxMs ?? SUMMIT.maxClimaxMs,
        ...(config.customFinale !== undefined ? { customFinale: config.customFinale } : {}),
      };
    }
    return { climaxMs: SUMMIT.climaxMs, postBoopMs: SUMMIT.postBoopMs, maxClimaxMs: SUMMIT.maxClimaxMs };
  }

  /** True when the active mountain owns a custom summit finale. */
  get customSummitFinale(): boolean {
    return this.summitConfig.customFinale ?? false;
  }
  readonly terrain: Terrain;
  private readonly _gary1: Gary;
  private _dispatchGary: Gary | null = null;
  /** Second climber on z = 0 (Blue-Beanie Gary, P2) in Double Booking; undefined in all other modes. */
  readonly gary2?: Gary;
  private readonly _garys: readonly Gary[];
  readonly powers: GodPowers;
  readonly requisitionPool: readonly PowerKind[];
  readonly mode: GameMode;
  readonly modeDriver: GameModeDriver;
  readonly capabilities: Readonly<ModeCapabilities>;
  get modeId(): SimModeId { return this.modeDriver.id; }
  get modeCapabilities(): Readonly<ModeCapabilities> { return this.capabilities; }
  get coop(): CoopConfig | undefined { return this.modeDriver.coop; }
  private readonly soloCoopStats = createCoopStats();
  get coopStats(): CoopStats { return this.modeDriver.coopStats ?? this.soloCoopStats; }
  get auditorShift(): AuditorShiftConfig | undefined { return this.modeDriver.auditorShift; }
  get auditor(): AuditorShiftRuntime | undefined { return this.modeDriver.auditor; }
  get friendMode(): FriendModeConfig | undefined { return this.modeDriver.friendMode; }
  get friend(): FriendModeRuntime | undefined { return this.modeDriver.friend; }
  get doubleBooking(): DoubleBookingRuntime | undefined { return this.modeDriver.doubleBooking; }
  readonly seed: number;
  private readonly sprintRun?: SprintModeDriver;
  readonly sprintSplits: readonly SprintSplitDef[];
  readonly sprintSplitTimes: number[];
  readonly sprintSegmentTimes: number[];
  readonly ghostSamples: GhostSample[];
  /** Opt-in debug flags (all off by default; no gameplay overhead in normal runs). */
  readonly debug: SimDebugFlags = { invincible: false, infiniteFaith: false, ignoreLures: false };
  /** Custom checkpoint indices already activated this run. */
  readonly reachedCheckpoints = new Set<number>();
  /** Active press state for each custom triggerPad (exposed for rendering). */
  readonly triggerPadPressed: boolean[] = [];
  /** Deterministic queue of delayed triggerPad target activations. */
  pendingTriggerFires: Array<{ fireAt: number; targetId: string }> = [];
  /** Index of each quipTrigger mapped to the last timestamp it fired. */
  readonly firedQuipAt = new Map<number, number>();
  /** Extra Faith reserve when `level.rules.faithMaxScale > 1` (powers.energy stays capped at ENERGY.max). */
  private faithReserve = 0;
  hazards: Hazard[] = [];
  /** Things that keep making hazards (the tops of the boulder slopes). */
  readonly spawners: Spawner[] = [];

  now = 0;
  checkpoint: Pt;
  readonly shrines: Shrine[] = [];
  readonly graves: Grave[] = [];
  /** Gary's body after death, until he respawns. */
  ragdoll: Ragdoll | null = null;
  /** Blue-Beanie Gary's body after death in Double Booking, until he respawns independently. */
  ragdoll2: Ragdoll | null = null;
  /** Beanies and boots he's lost on the way up. */
  souvenirs: Souvenir[] = [];
  readonly modifiers: Readonly<Modifiers>;
  friendlyFireDeaths = 0;
  deaths = 0;
  miracles = 0;
  /** Successful Feather Landing air-catches this climb (both modes). */
  featherLandings = 0;
  /** Cross-power synergies and Alley-Oops landed this climb (both modes). */
  synergies = 0;
  /** Last-second Clutch Saves this climb (both modes). */
  clutchSaves = 0;
  /** Consecutive deathless miracles; resets on any death. */
  devotionStreak = 0;
  /** Highest Devotion Streak reached this climb. */
  bestDevotionStreak = 0;
  /** Highest Zeal reached this Sunset Sprint run. */
  peakZeal = 0;
  bestAlt = 0;
  won = false;
  /** Exact sim timestamp (ms) when Gary crossed the summit, or null until won. */
  wonAt: number | null = null;
  /** True once Gary achieves a High-Five or Cosmic Dunk on the giant sun. */
  summitBooped = false;
  /** Sim timestamp of Gary's sun boop, or null until he boops the sun. */
  summitBoopAt: number | null = null;
  /** Style of Gary's sun boop (highFive or cosmicDunk), or null until booped. */
  summitBoopStyle: SunBoopStyle | null = null;
  /** Number of consecutive Sun Boop juggles Gary has chained (0..SUMMIT.maxBoops). */
  summitBoopCount = 0;
  /** True once Gary earns the glowing golden Victory Halo (Cosmic Dunk or 3x Super-Boop). */
  summitHaloEarned = false;
  /** Sim timestamp until which summit Nimbus low-gravity moon-bounce hangtime applies. */
  summitMoonUntil = 0;
  /** Direction (+1/-1) supplied by the summit moon-bounce or orbital swing. */
  summitSpinDir = 0;
  /** Tracks whether a boulder/rock already bonked the sun this climax. */
  summitSunBonked = false;
  message_ = { text: '', until: 0 };
  /** Events since the last drain. */
  events: SimEvent[] = [];
  /** Current alpine crosswind phase and shelter state (updated every tick deterministically). */
  readonly wind: WindState = { phase: 'calm', dir: -1, strength: 0, sheltered: false };

  private respawnAt: number | null = null;
  /** Exact sim timestamp (ms) when Gary died in a one-life (Iron Gary) run, freezing the displayed clock until reset. */
  private deadAt: number | null = null;
  private peril: PerilState = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
  private peril2: PerilState = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
  /** Successful casts, including multiple powers in one simulation step. */
  readonly casts = new Map<PowerKind, number>();
  private lastPower = { at: -1e9, kind: 'earth' as PowerKind, actor: 1 as PlayerSlot };
  private lastPowerByActor: Record<PlayerSlot, { at: number; kind: PowerKind }> = {
    1: { at: -1e9, kind: 'earth' },
    2: { at: -1e9, kind: 'earth' },
  };
  private pendingShrine: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null = null;
  private pendingShrine2: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null = null;
  private synergyCooldowns: SynergyCooldowns = {
    lastSurfCalloutAt: -1e9,
    lastTailwindZealAt: -1e9,
    lastClutchAt: -1e9,
    lastClutchAtByActor: { 1: -1e9, 2: -1e9 },
  };
  private readonly synCtx: SynergyContext;
  /** Where the thing that killed each Gary was (to throw each ragdoll away from it). */
  private killerAtBySlot: Record<PlayerSlot, Pt | null> = { 1: null, 2: null };
  private readonly summitAct: SummitPerformance = {
    autoJumpAt: null, nearMissAt: null, airAt: null, landedAt: null, landedFrom: null,
    touchAt: -Infinity, power: null, powerAt: -Infinity, direction: 1, boopPower: null, bonkAt: -Infinity, bonkX: 0,
  };
  /** Counts Nimbus/Tether/Gust/Earth touches on Gary after `wonAt` to pick High-Five vs Cosmic Dunk. */
  private summitPowerTouches = 0;
  /** Set if a Nimbus bounce or Halo Tether latch touched Gary during the summit climax. */
  private summitUsedComboPower = false;
  private summitLastPowerKind: PowerKind | null = null;
  private summitLastBoopAt = -1e9;
  /** True once Gary has dropped below the boop band so a single apex cannot double-boop. */
  private summitReadyForReboop = true;
  /** True once debug tools or cheats taint the run (blocks Official replay export). */
  tainted = false;
  /** Number of completed simulation ticks since this Sim started. */
  private ticksRun = 0;
  private goldenPinballIds = new Set<number>();
  /** Cached terrain height at summitX on win, for boop height and guardrail ceiling checks. */
  private summitGroundY = 0;
  /** Cached adapter exposing private summit state to sim-summit helpers. */
  private readonly summitState: SummitState = (() => {
    const self = this;
    return {
      get summitAct() { return self.summitAct; },
      get goldenPinballIds() { return self.goldenPinballIds; },
      get summitGroundY() { return self.summitGroundY; },
      set summitGroundY(value: number) { self.summitGroundY = value; },
      get summitPowerTouches() { return self.summitPowerTouches; },
      set summitPowerTouches(value: number) { self.summitPowerTouches = value; },
      get summitUsedComboPower() { return self.summitUsedComboPower; },
      set summitUsedComboPower(value: boolean) { self.summitUsedComboPower = value; },
      get summitLastPowerKind() { return self.summitLastPowerKind; },
      set summitLastPowerKind(value: PowerKind | null) { self.summitLastPowerKind = value; },
      get summitLastBoopAt() { return self.summitLastBoopAt; },
      set summitLastBoopAt(value: number) { self.summitLastBoopAt = value; },
      get summitReadyForReboop() { return self.summitReadyForReboop; },
      set summitReadyForReboop(value: boolean) { self.summitReadyForReboop = value; },
    };
  })();
  /** What to do once the current physics step is done (see Ctx.afterStep). */
  private afterStepQueue: (() => void)[] = [];
  /** Where each moving body was just before the latest physics step (see poseBetweenTicks). */
  private previousPose = new WeakMap<Matter.Body, { x: number; y: number; angle: number }>();
  /** Cached active spatial-field hazards (e.g. StarlightDomes) so tick() avoids scanning all hazards when none exist. */
  private fieldHazards: Hazard[] = [];

  /** Random numbers for everything in the sim, from a seed (pass one to get the exact same run every time). */
  readonly random: () => number;
  /**
   * Random numbers for what Gary says, from the same seed but a separate stream, so picking a line never
   * shifts the gameplay's random numbers (where boulders come from and so on).
   */
  chatter: () => number;

  constructor(opts?: SimOptions);
  constructor(levelIdOrDef: string | LevelDef, opts?: Omit<SimOptions, 'levelId' | 'level'>);
  constructor(
    optsOrLevel: SimOptions | string | LevelDef = {},
    extraOpts?: Omit<SimOptions, 'levelId' | 'level'>,
  ) {
    const opts: SimOptions =
      typeof optsOrLevel === 'string'
        ? { ...extraOpts, levelId: optsOrLevel }
        : isLevelDef(optsOrLevel)
          ? { ...extraOpts, level: optsOrLevel }
          : optsOrLevel;
    this.modifiers = { ...opts.modifiers };
    this.level = opts.level ?? buildLevel(opts.levelId);
    const modeHost = this.modeHost();
    this.modeDriver = createGameModeDriver(modeHost, opts, this.level);
    this.mode = opts.mode ?? (this.modeId === 'sprint' ? 'sprint' : 'casual');
    this.summitTarget =
      this.level.summitTarget ??
      (this.level.campaignId ? getCampaign(this.level.campaignId)?.defaultSummitTarget : undefined) ??
      campaignForLevel(this.level.id)?.defaultSummitTarget ??
      'sun';
    this.worldRules = instantiateWorldRules(this.level.worldRules);
    if (this.level.rules?.ironGary && !this.modifiers.ironGary) {
      this.modifiers = { ...this.modifiers, ironGary: true };
    }
    // The legacy traversal format can be combined with a local mode by direct Sim callers.
    this.sprintRun = this.modeDriver instanceof SprintModeDriver ? this.modeDriver
      : this.mode === 'sprint' ? new SprintModeDriver(modeHost, this.level, MODE_CAPABILITIES.sprint) : undefined;
    this.capabilities =
      this.sprintRun && this.sprintRun !== this.modeDriver
        ? {
            ...this.modeDriver.capabilities,
            zealEnabled: MODE_CAPABILITIES.sprint.zealEnabled,
            instantRespawn: MODE_CAPABILITIES.sprint.instantRespawn,
            deterministicDefaultSeed: MODE_CAPABILITIES.sprint.deterministicDefaultSeed,
            sprintNoticeFactor: MODE_CAPABILITIES.sprint.sprintNoticeFactor,
            inStrideMiracles: MODE_CAPABILITIES.sprint.inStrideMiracles,
            quickRetryAllowed: MODE_CAPABILITIES.sprint.quickRetryAllowed,
          }
        : this.modeDriver.capabilities;
    this.sprintSplits = this.sprintRun?.sprintSplits ?? [];
    this.sprintSplitTimes = this.sprintRun?.sprintSplitTimes ?? [];
    this.sprintSegmentTimes = this.sprintRun?.sprintSegmentTimes ?? [];
    this.ghostSamples = this.sprintRun?.ghostSamples ?? [];
    const seed = opts.seed ?? (this.capabilities.deterministicDefaultSeed ? this.level.sprint?.seed ?? 1337 : Math.floor(Math.random() * 2 ** 32));
    this.seed = seed;
    this.random = mulberry32(seed);
    this.chatter = mulberry32(seed ^ 0x2c1b3c6d);
    // Extra constraint iterations keep the ragdoll's joints from stretching.
    this.engine = Matter.Engine.create({ positionIterations: 8, velocityIterations: 6, constraintIterations: 4 });
    this.engine.gravity.y = this.baseGravityScale();
    this.world = this.engine.world;
    this.triggerPadPressed = (this.level.triggerPads ?? []).map(() => false);

    const requestedLoadout = opts.loadout ?? this.level.defaultLoadout ?? DEFAULT_LOADOUT;
    const allowedPowers = this.level.rules?.allowedPowers;
    const resolvedLoadout = allowedPowers ? resolveAllowedLoadout(requestedLoadout, allowedPowers) : requestedLoadout;
    this.terrain = new Terrain(
      this.world,
      this.level.surface,
      this.level.iceZones,
      this.level.platforms,
      this.level.powderZones,
      this.level.screeZones,
    );
    this.checkpoint = { ...this.level.start };
    if (this.modeCapabilities.dualGary) {
      const startX1 = this.level.start.x;
      const startY1 = this.level.start.y;
      const startX2 = this.level.start.x + (this.modeDriver.secondGarySpawnOffset ?? 0);
      const startY2 = this.terrain.heightAt(startX2) - GARY.radius - 4;
      this._gary1 = new Gary(this.world, this, startX1, startY1, { collisionGroup: -7, dualRacer: true });
      this.gary2 = new Gary(this.world, this, startX2, startY2, { collisionGroup: -7, dualRacer: true });
      this._garys = [this._gary1, this.gary2];
      this.modeDriver.placeRacers?.(this._gary1, this.gary2);
    } else {
      this._gary1 = new Gary(this.world, this, this.level.start.x, this.level.start.y);
      this._garys = [this._gary1];
    }
    this.applyWorldRuleGravity(this.now, false);

    for (const type of HAZARD_TYPES) this.hazards.push(...(type.fromLevel?.(this, this.level) ?? []));
    for (const h of this.hazards) {
      if (h.applyFieldForce) this.fieldHazards.push(h);
    }
    for (const type of HAZARD_TYPES) this.spawners.push(...(type.spawnersFromLevel?.(this, this.level) ?? []));

    this.powers = new GodPowers(this.world, this, this.terrain, {
      onUse: (kind, actor) => this.onPowerUsed(kind, actor ?? 1),
      onFaithSpent: (cost, actor) => this.onFaithSpent(cost, actor ?? 1),
      onReplayInput: (input) => this.sprintRun?.recordInput(input),
      onGust: (x, y, dx, dy, s, actor) => {
        resolveGust(this.synCtx, this.now, x, y, dx, dy, s, actor);
        for (const director of this.directors) director.gust(x, y, dx, dy, s);
      },
      onBoulder: (x, y, actor) => this.addHazard(skyRock(this, x, y, actor)),
      onBoulderSummon: (x, y) => this.events.push({ type: 'powerCue', kind: 'boulderSummon', x, y }),
      denied: (actor) => this.events.push({ type: 'denied', ...(actor ? { actor } : {}) }),
      onPillarRise: (x, y, actor) => {
        this.emit({ type: 'pillar', x, y, ...(actor ? { actor } : {}) });
        this.modeDriver.onPillarRise?.(x, y, actor);
      },
      onPillarSink: (x, y) => this.events.push({ type: 'powerCue', kind: 'pillarSink', x, y }),
      onNimbusSpawn: (x, y, actor) => this.emit({ type: 'nimbusSpawn', x, y, ...(actor ? { actor } : {}) }),
      onTetherSpawn: (x, y, actor) => this.emit({ type: 'tetherSpawn', x, y, ...(actor ? { actor } : {}) }),
      onTetherRelease: (x, y) => this.emit({ type: 'tetherRelease', x, y }),
      onChronoSpawn: (x, y, actor) => this.emit({ type: 'chronoSpawn', x, y, ...(actor ? { actor } : {}) }),
      onChronoPop: (x, y, bankedCount) => this.events.push({ type: 'chronoPop', x, y, bankedCount }),
      onChronoRelease: (bubble, released, now) => resolveChronoRelease(this.synCtx, bubble, released, now),
    }, resolvedLoadout, this.coop, this.modeDriver.guardianActor, this.modeCapabilities.dualGary);
    this.sprintRun?.initializeReplay(Boolean(opts.customLevel));
    const initialFaithCap = ENERGY.max * this.effectiveFaithMaxScale();
    this.powers.energyCap = Math.min(ENERGY.max, initialFaithCap);
    if (initialFaithCap < ENERGY.max) {
      this.powers.setEnergyFor(1, Math.min(initialFaithCap, this.powers.energyFor(1)));
      if (this.powers.splitFaith) {
        this.powers.setEnergyFor(2, Math.min(initialFaithCap, this.powers.energyFor(2)));
      }
    } else {
      this.faithReserve = Math.max(0, initialFaithCap - ENERGY.max);
    }
    this.requisitionPool = opts.requisitionPool
      ? [...new Set(opts.requisitionPool)]
      : allowedPowers && allowedPowers.length > 0
        ? [...new Set(allowedPowers)]
        : [...ALL_POWERS];
    const directors: MountainDirector[] = [];
    for (const type of getMountainDirectors()) {
      const director = type.fromLevel(this, this.level);
      if (!director) continue;
      directors.push(director);
      this.directorByKey.set(type.key, director);
    }
    this.directors = directors;
    // Cached SynergyContext adapter: zero per-tick allocations while keeping synergy resolvers decoupled from Sim.
    const self = this;
    this.synCtx = {
      world: self.world,
      level: self.level,
      mode: self.mode,
      capabilities: self.capabilities,
      modifiers: self.modifiers,
      get coop() { return self.coop; },
      get gary() { return self.gary; },
      get garys() { return self.garys; },
      powers: self.powers,
      get hazards() { return self.hazards; },
      get won() { return self.won; },
      wind: self.wind,
      get peril() { return self.peril; },
      perilFor: (target) => (self.modeCapabilities.dualGary && target === self.gary2 ? self.peril2 : self.peril),
      synergyCooldowns: self.synergyCooldowns,
      hazardFor: (body) => self.hazardFor(body),
      afterStep: (fn) => self.afterStep(fn),
      emit: (event) => self.emit(event),
      message: (text, ms) => self.message(text, ms),
      boostZeal: (amount) => self.boostZeal(amount),
      onFeatherLanding: () => { self.featherLandings++; },
      onClutchSave: (actor, target) => {
        self.clutchSaves++;
        self.modeDriver.onClutchSave?.(actor, target);
      },
      notePowerContact: (actor, now, target, kind) => self.notePowerContact(actor, now, target, kind),
      onSummitPowerTouch: (combo, power) => self.onSummitPowerTouch(combo, power),
      onSummitGag: (kind, x, y) => self.onSummitGag(kind, x, y),
    };

    Matter.Events.on(this.engine, 'collisionStart', (e) => this.onCollide(e.pairs, true));
    Matter.Events.on(this.engine, 'collisionActive', (e) => this.onCollide(e.pairs, false));

    if (opts.startX) {
      const x = opts.startX;
      const y = this.terrain.heightAt(x) - GARY.radius - 4;
      if (!this.modifiers.ironGary) this.checkpoint = { x, y };
      this._gary1.respawn(x, y, this.now, false);
      if (!this.modeCapabilities.dualGary) {
        for (const h of this.hazards) if (h.lurePoint().x < x - 100) h.passed = true;
      }
      this.modeDriver.onStartAt?.(x);
      for (const director of this.directors) director.reset(x);
      if (this.sprintRun !== this.modeDriver) this.sprintRun?.onStartAt(x);
    }
    if (this._gary1.x < this.level.start.x + 300) {
      this.message(
        this.modeDriver.introMessage ?? 'Gary wants to touch the sun. Keep him alive on the way up.',
        3400,
      );
    }
    this.sprintRun?.recordGhostSample(0, true);
  }

  /** Primary Gary (or the active target Gary during scoped hazard collision/update dispatch). */
  get gary(): Gary {
    return this._dispatchGary ?? this._gary1;
  }

  /** All Garys on the mountain (`[gary]` normally; `[gary, gary2]` in Double Booking). */
  get garys(): readonly Gary[] {
    return this._garys;
  }

  garyForSlot(slot: PlayerSlot): Gary {
    return slot === 2 && this.gary2 ? this.gary2 : this._gary1;
  }

  slotForGary(g: Gary): PlayerSlot {
    return g === this.gary2 ? 2 : 1;
  }

  ragdollForSlot(slot: PlayerSlot): Ragdoll | null {
    return slot === 2 ? this.ragdoll2 : this.ragdoll;
  }

  private withDispatchGary<T>(g: Gary, fn: () => T): T {
    const prev = this._dispatchGary;
    this._dispatchGary = g;
    try {
      return fn();
    } finally {
      this._dispatchGary = prev;
    }
  }

  private nearestAliveGary(pt: Pt): Gary {
    if (!this.gary2) return this._gary1;
    const g1 = this._gary1;
    const g2 = this.gary2;
    if (g1.alive && !g2.alive) return g1;
    if (g2.alive && !g1.alive) return g2;
    const d1 = (g1.x - pt.x) ** 2 + (g1.y - pt.y) ** 2;
    const d2 = (g2.x - pt.x) ** 2 + (g2.y - pt.y) ** 2;
    return d2 < d1 ? g2 : g1;
  }

  private leadingAliveGary(): Gary {
    if (!this.gary2) return this._gary1;
    const g1 = this._gary1;
    const g2 = this.gary2;
    if (g1.alive && !g2.alive) return g1;
    if (g2.alive && !g1.alive) return g2;
    return g2.x > g1.x ? g2 : g1;
  }

  /** Active three-power loadout (Gust + 2 Spot powers), live across mid-climb Requisition Desk swaps. */
  get loadout(): readonly PowerKind[] {
    return this.powers.loadout;
  }

  /** Swap the active loadout mid-climb at a Requisition Desk, validated against `requisitionPool`. */
  requisition(next: readonly PowerKind[]): boolean {
    const allowed = new Set<PowerKind>(this.requisitionPool);
    for (const kind of next) {
      if (kind !== 'gust' && !allowed.has(kind)) return false;
    }
    const rulesAllowed = this.level.rules?.allowedPowers;
    const normalized = rulesAllowed ? resolveAllowedLoadout(next, rulesAllowed) : normalizeLoadout(next);
    for (const kind of normalized) {
      if (kind !== 'gust' && !allowed.has(kind)) return false;
    }
    const changed = normalized.join('|') !== this.powers.loadout.join('|');
    this.powers.setLoadout(normalized, rulesAllowed ? { allowedPowers: rulesAllowed } : undefined);
    if (changed) this.sprintRun?.invalidateReplay();
    if (this.gary.alive) {
      this.gary.say(this.gary.line(LINES.requisition), 1400, 'thanks');
    }
    this.emit({ type: 'requisitioned', loadout: this.powers.loadout });
    return true;
  }

  /** Completed Sunset Sprint segments, including the final summit leg once the run is won. */
  completedSprintSegments(): number[] {
    return [...this.sprintSegmentTimes];
  }

  /** Snapshot of a world rule's current state by id (or rule kind), or null when absent. */
  getWorldRuleState(id: string): Readonly<Record<string, unknown>> | null {
    const rule = this.worldRules.find(
      (candidate) => candidate.id === id || (candidate as { readonly kind?: string }).kind === id,
    );
    return rule?.getStateSnapshot?.() ?? null;
  }

  /** Dispatch a player/world action to every active world rule; emits worldRuleChanged for each change. */
  dispatchWorldAction(action: WorldAction): boolean {
    const ctx = this.worldRuleContext(this.now);
    let changed = false;
    for (const rule of this.worldRules) {
      if (!rule.onWorldAction?.(ctx, action)) continue;
      changed = true;
      this.emit({
        type: 'worldRuleChanged',
        ruleId: rule.id,
        action,
        state: rule.getStateSnapshot?.() ?? {},
        x: this.gary.x,
        y: this.gary.y,
      });
    }
    if (!changed) return false;
    this.applyWorldRuleGravity(this.now, false);
    this.sprintRun?.recordWorldAction(action);
    return true;
  }

  private baseGravityScale(): number {
    const levelScale = this.level.rules?.gravityScale ?? 1;
    return levelScale * (this.modifiers.lowGravity ? CHALLENGE.lowGravityScale : 1);
  }

  private effectiveFaithMaxScale(): number {
    const levelScale = this.level.rules?.faithMaxScale ?? 1;
    return levelScale * (this.modifiers.tightFaith ? CHALLENGE.tightFaithMaxScale : 1);
  }

  private worldRuleContext(now: number): WorldRuleContext {
    return {
      now,
      baseGravityScale: this.baseGravityScale(),
      garyX: this.gary.x,
      garyY: this.gary.y,
    };
  }

  private applyWorldRuleGravity(now: number, runTickHooks: boolean): void {
    const ctx = this.worldRuleContext(now);
    if (runTickHooks) {
      for (const rule of this.worldRules) rule.onTick?.(ctx);
    }
    let gravityScale = this.baseGravityScale();
    let hasRuleMultiplier = false;
    for (const rule of this.worldRules) {
      const multiplier = rule.getGravityMultiplier?.(ctx) ?? null;
      if (multiplier !== null) {
        gravityScale *= multiplier;
        hasRuleMultiplier = true;
      }
    }
    const zones = this.level.gravityZones;
    let worldGravity = gravityScale;
    if (zones && zones.length > 0) {
      const g = this.gary;
      for (const zone of zones) {
        if (g.x >= zone.x1 && g.x <= zone.x2 && g.y >= zone.yTop && g.y <= zone.yBottom) {
          worldGravity *= zone.gravityScale;
        }
      }
    }
    if (
      hasRuleMultiplier ||
      this.level.rules?.gravityScale !== undefined ||
      this.modifiers.lowGravity ||
      (zones && zones.length > 0)
    ) {
      this.engine.gravity.y = worldGravity;
    }
    // In Double Booking, if Gary 2 occupies different gravity zones than Gary 1, apply a per-body force delta.
    // Gate on runTickHooks so world-action gravity updates don't double-apply force before Sim.tick().
    if (runTickHooks && zones && zones.length > 0 && this.gary2 && this.gary2.alive && !this.gary2.body.isStatic) {
      let g2Gravity = gravityScale;
      for (const zone of zones) {
        if (
          this.gary2.x >= zone.x1 &&
          this.gary2.x <= zone.x2 &&
          this.gary2.y >= zone.yTop &&
          this.gary2.y <= zone.yBottom
        ) {
          g2Gravity *= zone.gravityScale;
        }
      }
      const deltaG = g2Gravity - this.engine.gravity.y;
      if (Math.abs(deltaG) > 1e-4) {
        const gs = this.engine.gravity.scale;
        Matter.Body.applyForce(this.gary2.body, this.gary2.body.position, {
          x: 0,
          y: this.gary2.body.mass * deltaG * gs,
        });
      }
    }
  }

  /** Practical Sunset Sprint mode with checkpoints (Iron Gary off). */
  get sprintPractice(): boolean {
    return Boolean(this.sprintRun) && !this.modifiers.ironGary;
  }

  /** Un-modified Official (One Life) Sunset Sprint run eligible for Medals and Official Sprint PBs. */
  get officialSprint(): boolean {
    return (
      Boolean(this.sprintRun) &&
      this.capabilities.allowsSoloRecords &&
      Boolean(this.modifiers.ironGary) &&
      !hasBonusModifier(this.modifiers)
    );
  }

  /** Alias matching the guard terminology used in Sprint records and leaderboard checks. */
  get isOfficialSprint(): boolean {
    return this.officialSprint;
  }

  /** True when the active Auditor's Shift or Friend Mode round ends before the summit (Quick Shift). */
  get isQuickShiftGoal(): boolean {
    return Boolean(this.modeDriver.isQuickShiftGoal);
  }

  /** True during any local 2-player session (Committee of Gods, Auditor's Shift, Friend Mode, or Double Booking). */
  get isLocalMp(): boolean {
    return this.modeCapabilities.isLocalMp;
  }

  /** Most recently cast Guardian power in The Auditor's Shift (targeted by Form 27B). */
  get lastGuardianPower(): PowerKind | null {
    return this.modeDriver.lastGuardianPower ?? null;
  }

  /** Elapsed run clock in ms: freezes the instant Gary wins, dies in Iron Gary, or finishes a PvP/race round. */
  get runTimeMs(): number {
    if (this.modeDriver.endedAt != null) return this.modeDriver.endedAt;
    if (this.wonAt !== null) return this.wonAt;
    if (this.deadAt !== null) return this.deadAt;
    return this.now;
  }

  /** Frozen end-of-race summary for Double Booking, or null outside Double Booking. */
  doubleBookingResult(): DoubleBookingResult | null {
    return this.modeDriver.doubleBookingResult?.() ?? null;
  }

  setFriendInput(input: Partial<FriendInputState>): void { this.modeDriver.setFriendInput?.(input); }
  clearFriendInput(): void { this.modeDriver.clearFriendInput?.(); }
  friendRoundResult(): FriendRoundResult | null { return this.modeDriver.friendRoundResult?.() ?? null; }

  castAuditor(ability: AuditorAbilityKind, gesture: PowerGesture, actor?: PlayerSlot): boolean {
    return this.modeDriver.castAuditor?.(ability, gesture, actor) ?? false;
  }

  auditorRoundResult(): AuditorRoundResult | null { return this.modeDriver.auditorRoundResult?.() ?? null; }

  exportSprintReplay(courseRev: number): SprintReplayPayload | null {
    return this.sprintRun?.exportSprintReplay(courseRev) ?? null;
  }

  /** Devotion Streak tier capped at Divine Flow (3). */
  get devotionTier(): 0 | 1 | 2 | 3 {
    return Math.min(3, this.devotionStreak) as 0 | 1 | 2 | 3;
  }

  get zeal(): number {
    return this.gary.zeal;
  }

  /** True when Gary is currently in tracked danger (used by directors for fairness guards). */
  get inPeril(): boolean {
    return this.peril.since !== null;
  }

  /** What the camera should follow: Gary (or midpoint of both Garys in Double Booking). */
  get focus(): Pt {
    const p1 = this.ragdoll ? this.ragdoll.pelvis : { x: this._gary1.x, y: this._gary1.y };
    if (!this.gary2) return p1;
    const p2 = this.ragdoll2 ? this.ragdoll2.pelvis : { x: this.gary2.x, y: this.gary2.y };
    return { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
  }

  /** Sunset Sprint flow momentum, 0..1. */
  boostZeal(amount: number) {
    if (!this.capabilities.zealEnabled || this.won) return;
    this.gary.boostZeal(amount);
    this.peakZeal = Math.max(this.peakZeal, this.gary.zeal);
  }

  resetZeal() {
    this.gary.resetZeal();
  }

  get altitude() {
    const g = this.modeCapabilities.dualGary ? this.leadingAliveGary() : this.gary;
    return Math.max(0, (this.level.start.y - g.y) / PX_PER_METRE);
  }

  /** The hazards of one kind, e.g. `sim.hazardsOf(Bear)`. */
  hazardsOf<T extends Hazard>(type: abstract new (...args: never[]) => T): T[] {
    return this.hazards.filter((h): h is T => h instanceof type);
  }

  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Record a player's power physically touching a Gary within the blame/sabotage window. */
  notePowerContact(actor: PlayerSlot | undefined, now: number, target?: Gary, kind?: PowerKind): void {
    const slot: PlayerSlot = actor ?? 1;
    this.modeDriver.onPowerContact?.(slot, now, target ?? this.gary, kind);
  }

  // ------------------------------------------------------------------ Ctx

  killGary(cause: string, kind: DeathKind, targetOrForce?: Gary | boolean, forceArg = false) {
    const target = typeof targetOrForce === 'boolean' || targetOrForce === undefined
      ? (this._dispatchGary ?? this._gary1)
      : targetOrForce;
    const force = typeof targetOrForce === 'boolean' ? targetOrForce : forceArg;

    const independentDeath = this.modeCapabilities.dualGary
      ? this.modeDriver.onGaryDeath?.(target, cause, kind, force)
      : undefined;
    if (independentDeath === true || (typeof independentDeath === 'object' && independentDeath.handled)) return;
    if (this.won || this.modeDriver.roundEnded) return;
    if (this.debug.invincible && !force) return;
    const g = this._gary1;
    if (g.state === 'dead') return;
    const outcome = this.modeCapabilities.dualGary ? independentDeath : this.modeDriver.onGaryDeath?.(g, cause, kind, force);
    if (outcome === true || (typeof outcome === 'object' && outcome.handled)) return;
    this.pendingTriggerFires.length = 0;
    if (g.trap) {
      const owner = this.hazards.find((h) => h.id === g.trap?.hazardId);
      owner?.releaseTrap?.('respawn', this.now);
      g.clearTrap();
    }
    this.killerAtBySlot[1] = g.target ? g.target.lurePoint() : null;
    if (cause.endsWith('(That was you.)')) this.friendlyFireDeaths++;
    const finalCause = (typeof outcome === 'object' ? outcome.finalCause : undefined) ?? cause;
    g.kill(this.now, finalCause, kind);
    this.deaths++;
    if (this.modifiers.ironGary) this.deadAt = this.now;
    this.respawnAt = this.now + (this.sprintRun?.deathDelayMs ?? GARY.respawnMs);
    this.pendingShrine = null;
    this.peril.since = null;
    this.peril.helped = false;
    this.peril.clutch = false;
    this.events.push({ type: 'death', cause: finalCause, kind, x: g.x, y: g.y });
    if (this.devotionStreak > 0) {
      const previousStreak = this.devotionStreak;
      this.devotionStreak = 0;
      this.powers.costScale = 1;
      this.events.push({ type: 'devotionLost', previousStreak });
    }
    this.modeDriver.onDeathRecorded?.();
  }

  /** The adapter is created once, before the driver, and reads live state through its methods. */
  private modeHost(): ModeHost {
    const sim = this;
    return {
      sim,
      get ticksRun() { return sim.ticksRun; },
      hazardContext: sim,
      get peril() { return sim.peril; },
      get lastPowerKind() { return sim.lastPower.kind; },
      stopRespawning() {
        sim.deadAt = sim.now;
        sim.respawnAt = null;
        sim.powers.enabled = false;
      },
      auditorCrosswind(x, y, dx, dy, strength, actor) {
        resolveAuditorCrosswind(sim.synCtx, sim.now, x, y, dx, dy, strength, actor);
        for (const director of sim.directors) director.gust(x, y, dx, dy, strength);
      },
      get killerAt() { return sim.killerAtBySlot[1]; },
      set killerAt(value) { sim.killerAtBySlot[1] = value; },
      setKillerAt(slot, pt) { sim.killerAtBySlot[slot] = pt; },
      get summitGroundY() { return sim.summitGroundY; },
      set summitGroundY(value) { sim.summitGroundY = value; },
      withGary: (gary, fn) => sim.withDispatchGary(gary, fn),
      spawnRagdoll: (gary, slot, now) => sim.spawnRagdollFor(gary, slot, now),
      clearPeril(slot, reset) {
        if (slot === 2) sim.pendingShrine2 = null;
        else sim.pendingShrine = null;
        if (reset) {
          const peril: PerilState = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
          if (slot === 2) sim.peril2 = peril;
          else sim.peril = peril;
        } else {
          const peril = slot === 2 ? sim.peril2 : sim.peril;
          peril.since = null;
          peril.helped = false;
          peril.clutch = false;
        }
      },
    };
  }

  /** Private state adapter for sim-debug helpers. */
  private debugState(): DebugState {
    const self = this;
    return {
      get respawnAt() { return self.respawnAt; },
      set respawnAt(value: number | null) { self.respawnAt = value; },
      get deadAt() { return self.deadAt; },
      set deadAt(value: number | null) { self.deadAt = value; },
      get pendingShrine() { return self.pendingShrine; },
      set pendingShrine(value: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null) { self.pendingShrine = value; },
      get pendingShrine2() { return self.pendingShrine2; },
      set pendingShrine2(value: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null) { self.pendingShrine2 = value; },
      get peril() { return self.peril; },
      set peril(value: PerilState) { self.peril = value; },
      get peril2() { return self.peril2; },
      set peril2(value: PerilState) { self.peril2 = value; },
      get lastPowerAt() { return self.lastPower.at; },
      set lastPowerAt(value: number) { self.lastPower.at = value; },
      get lastPowerByActor() { return self.lastPowerByActor; },
      get synergyLastTailwindZealAt() { return self.synergyCooldowns.lastTailwindZealAt; },
      set synergyLastTailwindZealAt(value: number) { self.synergyCooldowns.lastTailwindZealAt = value; },
      get synergyLastSurfCalloutAt() { return self.synergyCooldowns.lastSurfCalloutAt; },
      set synergyLastSurfCalloutAt(value: number) { self.synergyCooldowns.lastSurfCalloutAt = value; },
      get synergyLastClutchAt() { return self.synergyCooldowns.lastClutchAt; },
      set synergyLastClutchAt(value: number) { self.synergyCooldowns.lastClutchAt = value; },
      get synergyLastClutchAtByActor() { return self.synergyCooldowns.lastClutchAtByActor; },
      get lastGhostSampleAt() { return self.sprintRun?.lastGhostSampleAt ?? 0; },
      set lastGhostSampleAt(value: number) { if (self.sprintRun) self.sprintRun.lastGhostSampleAt = value; },
      buildShrine: (now, helper, clutch = false) => self.buildShrine(now, helper, clutch, 1),
      win: (now) => self.win(now),
    };
  }

  /** Move Gary cleanly onto the terrain (or a chosen y), reviving him if dead and resyncing hazard pass flags. */
  teleportGary(x: number, y?: number): void {
    debugTeleportGary(this, this.debugState(), x, y);
  }

  /** Build a miracle/shrine immediately (for testing checkpoint & shrine flows). */
  debugTriggerMiracle(helper?: PowerKind, clutch = false): void {
    debugTriggerMiracle(this, this.debugState(), helper, clutch);
  }

  /** Spawn a rolling boulder uphill of Gary, grounded on the terrain at roll speed. */
  debugSpawnBoulder(offsetX = 240): RollingBoulder {
    return debugSpawnBoulder(this, offsetX);
  }

  /** Electrify the nearest non-sinking pillar, or raise & electrify one 110 px ahead of Gary. */
  debugElectrifyNearestPillar(): boolean {
    return debugElectrifyNearestPillar(this);
  }

  /** Safely jump `sim.now` (for testing Sprint medals & sunset lighting) without leaving stale future timestamps. */
  debugSetClock(ms: number): void {
    debugSetClock(this, this.debugState(), ms);
  }

  /** Instantly reach the summit and trigger the win celebration/medals path. */
  debugForceWin(): void {
    debugForceWin(this, this.debugState());
  }

  /** Kill Gary with a chosen death kind even while Invincible is enabled (for ragdoll/grave/tip testing). */
  debugKill(kind: DeathKind): void {
    debugKill(this, kind);
  }

  addHazard(h: Hazard) {
    this.hazards.push(h);
    if (h.applyFieldForce) this.fieldHazards.push(h);
  }

  private compactHazards() {
    let removedAny = false;
    for (let i = 0; i < this.hazards.length; i++) {
      if (this.hazards[i].removed) {
        removedAny = true;
        break;
      }
    }
    if (!removedAny) return;
    this.hazards = this.hazards.filter((h) => !h.removed);
    if (this.fieldHazards.length > 0) {
      this.fieldHazards = this.fieldHazards.filter((d) => !d.removed);
    }
  }

  hazardFor(body: Matter.Body): Hazard | undefined {
    return this.hazards.find((h) => h.owns?.(body));
  }

  emit(event: SimEvent) {
    if (!this.won && (event.type === 'synergy' || event.type === 'alleyOop')) this.synergies++;
    this.events.push(event);
    for (const director of this.directors) director.onEvent?.(event);
  }

  afterStep(fn: () => void) {
    this.afterStepQueue.push(fn);
  }

  message(text: string, ms = 2500) {
    this.message_ = { text, until: this.now + ms };
    this.events.push({ type: 'message', text, ms });
  }

  // ------------------------------------------------------------------ tick

  /** Advance the game by one fixed 60 Hz tick. */
  tick() {
    this.now += TICK_MS;
    this.ticksRun += 1;
    const now = this.now;
    const g = this._gary1;
    const dualGary = this.modeCapabilities.dualGary;

    // Impact check: velocity change caused by the last physics step (deep snow Powder Drifts cushion big ski-jump landings!).
    for (const racer of this._garys) {
      if (racer.alive && !this.won && now > racer.ignoreImpactUntil) {
        const impact = racer.impactSinceLastTick();
        if (impact > GARY.lethalImpact && !this.directors.some((d) => d.wreck?.(racer))) {
          if (this.terrain.isPowderAt(racer.x) && impact <= GARY.lethalImpact * POWDER.cushionMult) {
            racer.ignoreImpactUntil = now + 220;
            this.events.push({ type: 'powderLand', x: racer.x, y: racer.y });
          } else {
            const [cause, kind] = this.impactCause(now, racer);
            this.killGary(cause, kind, racer);
          }
        }
      }
    }

    for (const racer of this._garys) racer.beginTick();
    if (dualGary) {
      for (const h of this.hazards) {
        this.withDispatchGary(this.nearestAliveGary(h.lurePoint()), () => h.update(now));
      }
      for (const s of this.spawners) {
        this.withDispatchGary(this.leadingAliveGary(), () => s.update(now));
      }
    } else {
      for (const h of this.hazards) h.update(now);
      for (const s of this.spawners) s.update(now);
    }
    const walkScale =
      (this.level.rules?.walkSpeedScale ?? 1) *
      (this.modifiers.turboGary ? CHALLENGE.turboWalkFactor : 1);
    if (walkScale !== 1) {
      for (const racer of this._garys) racer.windStrideFactor *= walkScale;
    }
    this.modeDriver.onPreGaryUpdate?.(now);
    for (const racer of this._garys) {
      const phaseOneWay = this.shouldPhaseOneWay(racer);
      const fc = this.modeDriver.getGaryControl?.(racer);
      if (this.gary2 && racer !== this._gary1) {
        this.withDispatchGary(racer, () => racer.update(now, this.hazards, phaseOneWay, fc));
      } else {
        racer.update(now, this.hazards, phaseOneWay, fc);
      }
    }
    this.modeDriver.onPostGaryUpdate?.(now);
    stepFeatherLanding(this.synCtx, now);
    if (this.sprintRun) {
      this.sprintRun.onMovementUpdated(now);
    } else if (this.capabilities.zealEnabled) {
      if (this._gary1.isSurfing(now)) this.boostZeal(SKILL.surfZealPerSec * (TICK_MS / 1000));
      if (!this.won) this.peakZeal = Math.max(this.peakZeal, this._gary1.zeal);
    }
    this.compactHazards();

    this.updatePeril(now);
    if (this.gary2 && dualGary) this.updatePerilFor(this.gary2, 2, this.peril2, now);
    this.powers.costScale = this.won ? 0 : this.devotionTier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
    const faithRegenScale = this.level.rules?.faithRegenScale ?? 1;
    const splitRegen = this.modeDriver.updateSplitFaith?.(faithRegenScale);
    const faithRegenMult =
      (1 + (this.capabilities.zealEnabled ? this._gary1.zeal * SPRINT.zealFaithBonus : 0)) *
      faithRegenScale *
      (this.modeDriver.faithRegenScale ?? 1);
    const preEnergy = this.powers.energy;
    const faithMaxScale = this.effectiveFaithMaxScale();
    const effectiveFaithCap = ENERGY.max * faithMaxScale;
    this.powers.energyCap = Math.min(ENERGY.max, effectiveFaithCap);
    this.powers.update(
      now,
      this.shrines.length,
      faithRegenMult,
      faithRegenScale === 0 ? 0 : this.devotionTier * SKILL.devotionRegenPerTier,
      splitRegen,
    );
    if (faithMaxScale !== 1 && !dualGary) {
      if (effectiveFaithCap < ENERGY.max) {
        this.powers.energy = Math.min(effectiveFaithCap, this.powers.energy);
      } else {
        const maxReserve = effectiveFaithCap - ENERGY.max;
        if (this.powers.energy < ENERGY.max && this.faithReserve > 0) {
          const transfer = Math.min(this.faithReserve, ENERGY.max - this.powers.energy);
          this.powers.energy += transfer;
          this.faithReserve -= transfer;
        } else if (this.powers.energy >= ENERGY.max && preEnergy >= ENERGY.max && this.faithReserve < maxReserve) {
          const regen = (ENERGY.regenPerSec + Math.min(this.shrines.length * SHRINES.regenPerSec, Math.max(0, SHRINES.maxRegenBonus))) * faithRegenMult + Math.max(0, (faithRegenScale === 0 ? 0 : this.devotionTier * SKILL.devotionRegenPerTier));
          this.faithReserve = Math.min(maxReserve, this.faithReserve + (regen * TICK_MS) / 1000);
        }
      }
    }

    this.modeDriver.onTick?.(now);

    if (!this.won && (g.alive || Boolean(this.gary2?.alive))) {
      this.stepCustomCheckpoints();
      this.stepQuipTriggers(now);
      this.stepTriggerPads(now);
    }

    if (!dualGary && this.respawnAt !== null && now >= this.respawnAt) {
      if (this.sprintRun?.onRespawnDue()) this.respawnAt = null;
      else this.respawn(now);
    }
    this.sprintRun?.onProgress(now);
    if (!dualGary) {
      const goalX = this.modeDriver.goalX ?? this.level.summitX;
      if (!this.won && !this.modeDriver.roundEnded && g.alive && g.x > goalX) this.win(now);
    }
    const altGary = dualGary ? this.leadingAliveGary() : g;
    if (!this.won && altGary.alive) this.bestAlt = Math.max(this.bestAlt, this.altitude);

    for (const racer of this._garys) {
      let riding = false;
      for (let i = 0; i < this.directors.length; i++) {
        const d = this.directors[i];
        if (d.isRiding ? d.isRiding(racer) : (racer === this._gary1 && Boolean(d.ride))) {
          riding = true;
          break;
        }
      }
      if (!riding) racer.applyDrive(now);
    }
    for (const director of this.directors) director.tick();
    for (const racer of this._garys) {
      if (racer.alive && racer.grounded(now)) {
        if (this.terrain.isPowderAt(racer.x) && Math.abs(racer.body.velocity.x) < 2.4) {
          Matter.Body.setVelocity(racer.body, { x: racer.body.velocity.x * POWDER.walkDrag, y: racer.body.velocity.y });
        }
        if (this.terrain.isScreeAt(racer.x) && racer.body.velocity.x > 0.35 && racer.body.velocity.x < 3.0) {
          Matter.Body.applyForce(racer.body, racer.body.position, { x: -SCREE.slipForce, y: 0 });
        }
      }
    }
    for (const h of this.hazards) h.applyDrive?.();
    const windBias = this.level.rules?.windBias;
    if (windBias && Math.abs(windBias) > 1e-4 && !this.won) {
      const windFx = 0.00028 * windBias;
      for (const racer of this._garys) {
        if (racer.alive && !racer.body.isStatic && !racer.trap) {
          Matter.Body.applyForce(racer.body, racer.body.position, { x: racer.body.mass * windFx, y: 0 });
        }
      }
      for (const h of this.hazards) {
        if (h.removed) continue;
        const body = h.getAmbientForceBody?.();
        if (body && !body.isStatic) {
          Matter.Body.applyForce(body, body.position, { x: body.mass * windFx * 1.4, y: 0 });
        }
      }
    }
    stepCrosswind(this.synCtx, now);
    stepNimbusInteractions(this.synCtx, now);
    stepTetherInteractions(this.synCtx, now);
    stepChronoInteractions(this.synCtx, now);
    this.applyWorldRuleGravity(now, true);
    // Apply spatial physics fields (e.g. Zero-G Starlight Dome buoyancy) cleanly to Gary(s) & dynamic bodies before Matter steps.
    const fieldHazards = this.fieldHazards;
    if (fieldHazards.length > 0) {
      const gy = this.engine.gravity.y;
      const gs = this.engine.gravity.scale;
      for (const field of fieldHazards) {
        for (const racer of this._garys) {
          if (racer.alive) field.applyFieldForce?.(racer.body, gy, gs, true);
        }
        for (const h of this.hazards) {
          if (h.removed) continue;
          const body = h.getAmbientForceBody?.();
          if (body) field.applyFieldForce?.(body, gy, gs, false);
        }
      }
    }
    for (const director of this.directors) director.applyGravityOverride?.();
    if (this.won && this.modeCapabilities.allowsSummitClimax && !this.isQuickShiftGoal) this.stepSummitClimax(now);
    for (const racer of this._garys) racer.endTick();
    this.ragdoll?.update(now, this.level.ponds);
    this.ragdoll2?.update(now, this.level.ponds);
    this.rememberPoses();
    Matter.Engine.update(this.engine, TICK_MS);
    if (this.modeCapabilities.clampLeftEdge && !this.modeDriver.roundEnded && !this.won) {
      // Prevent cheese-diving or getting gusted off the left void edge behind spawn.
      const minX = this.level.start.x - 40;
      for (const racer of this._garys) {
        if (!racer.alive) continue;
        if (racer.x < minX) {
          Matter.Body.setPosition(racer.body, { x: minX, y: racer.body.position.y });
          if (racer.body.velocity.x < 0) {
            Matter.Body.setVelocity(racer.body, { x: 0, y: racer.body.velocity.y });
          }
        }
      }
    }
    for (const racer of this._garys) this.preventThinDeckTunneling(now, racer);
    const after = this.afterStepQueue;
    this.afterStepQueue = [];
    for (const fn of after) fn();

    if (this.won && this.modeCapabilities.allowsSummitClimax && !this.isQuickShiftGoal) this.observeSummitFlight(now);

    // Deaths can happen inside the physics step (collisions), so the ragdoll
    // takes over after it, before anything gets rendered.
    if (!this.modeDriver.spawnPendingRagdolls?.(now) &&
        !g.alive && !this.ragdoll && (this.respawnAt !== null || this.modeDriver.roundEnded)) {
      this.spawnRagdollFor(g, 1, now);
    }
  }

  /**
   * Unified one-way phasing across all `CAT.oneWay` decks (`Terrain.platforms`, `Cornice`,
   * and resting `FallingTree`), using swept `previousFeetY` so fast
   * downward falls never phase through a thin ledge.
   */
  private shouldPhaseOneWay(g: Gary): boolean {
    if (!g.alive) return false;
    if (g.body.velocity.y < -0.35) return true;
    const x = g.x;
    const feetY = g.feetY;
    const prevFeetY = g.previousFeetY;
    const r = GARY.radius;

    // 1) Static non-solid elevated platforms.
    for (const p of this.terrain.platforms) {
      if (p.solid) continue;
      if (x + r < p.x1 - 4 || x - r > p.x2 + 4) continue;
      if (prevFeetY <= p.y + 8) continue;
      if (feetY > p.y + 8 && g.y - r < p.y + (p.thickness ?? 18) + 8) return true;
    }

    // 1b) Mountain one-way chute decks owned by a director (e.g. Blunder's Cedar Log Flume).
    for (const director of this.directors) {
      if (director.shouldPhaseOneWay?.(g)) return true;
    }

    // 2) Dynamic one-way hazard decks (Cornice, resting FallingTree, or expansion hazards).
    for (const h of this.hazards) {
      if (!h.removed && h.shouldPhaseOneWay?.(g)) return true;
    }
    return false;
  }

  /**
   * Swept anti-tunneling catch for fast downward falls over thin static/one-way decks
   * (10-18 px platforms, cornices, crumble bridges, chasm bridges) where a single tick can
   * step Gary's feet completely past the slab thickness.
   */
  private preventThinDeckTunneling(now: number, g: Gary = this._gary1): void {
    if (!g.alive || g.trap || g.body.velocity.y <= 6.5) return;
    const prevFeetY = g.previousFeetY;
    const curFeetY = g.feetY;
    if (curFeetY <= prevFeetY) return;
    const x = g.x;

    let catchY: number | null = null;
    let isIceDeck = false;
    const considerDeck = (x1: number, x2: number, topY: number, ice = false) => {
      if (x < x1 - 4 || x > x2 + 4) return;
      if (prevFeetY <= topY + 6 && curFeetY > topY + 2) {
        if (catchY === null || topY < catchY) {
          catchY = topY;
          isIceDeck = ice;
        }
      }
    };

    for (const p of this.terrain.platforms) {
      considerDeck(p.x1, p.x2, p.y, p.style === 'ice');
    }
    for (const h of this.hazards) {
      if (h.removed) continue;
      const deck = h.getThinDeck?.(x);
      if (deck) considerDeck(deck.x1, deck.x2, deck.topY, Boolean(deck.ice));
    }

    if (catchY !== null) {
      Matter.Body.setPosition(g.body, { x, y: catchY - GARY.radius });
      Matter.Body.setVelocity(g.body, { x: g.body.velocity.x, y: 0 });
      g.lastGroundAt = now;
      if (isIceDeck) g.lastIceAt = now;
      else g.lastSolidAt = now;
    }
  }

  /** Swap a dead Gary's walking body for a ragdoll, launched according to how he died. */
  private spawnRagdollFor(g: Gary, slot: PlayerSlot, now: number) {
    const f = g.deathFacing >= 0 ? 1 : -1;
    const kind = g.deathKind;
    // Pelvis sits a little above the centre of his walking circle (see SKELETON).
    const spawn: RagdollSpawn = { x: g.x, y: g.y - 8, angle: 0, facing: f, vel: { ...g.body.velocity }, spin: 0, kind, now };
    const pose: Partial<Pose> = {};
    let lost: LostItem | null = null;
    let settle: ((rd: Ragdoll) => void) | undefined;

    const killerAt = this.killerAtBySlot[slot];
    this.killerAtBySlot[slot] = null;
    const launch = DEATHS[kind];
    if (launch) {
      ({ lost, settle } = launch({ g, facing: f, killerAt, level: this.level, spawn, pose }));
    } else if (kind === 'returned') {
      // Bottomless sky-void fall: keep plummeting smoothly through the clouds without ever colliding with a catch floor or shaft wall.
      spawn.vel = {
        x: Math.max(-2.5, Math.min(2.5, g.body.velocity.x * 0.4)),
        y: Math.max(4.8, g.body.velocity.y),
      };
      spawn.spin = f * 0.2;
      spawn.ignore = 0xffffffff;
      spawn.ignoreMs = GARY.respawnMs + 2000;
      Object.assign(pose, { shL: -2.9, shR: -2.4, hipL: -0.9, hipR: 0.8, knL: 0.6, knR: 1.2 });
      lost = 'beanie';
    } else {
      // A fall (splat), or flung by one of your powers: bounce off whatever he hit, cartoon-style. The velocity
      // change from the hit points away from the surface, so push along it.
      const pre = g.preDeathVel;
      const post = g.deathVel;
      const dx = post.x - pre.x;
      const dy = post.y - pre.y;
      const hit = Math.hypot(dx, dy) || 1;
      const bounce = Math.min(RAGDOLL.maxBounce, hit * RAGDOLL.bounce);
      spawn.vel = { x: post.x + (dx / hit) * bounce, y: post.y + (dy / hit) * bounce - 1.5 };
      const sx = Math.sign(pre.x) || f;
      spawn.spin = kind === 'flung' ? sx * RAGDOLL.flungSpin : sx * Math.min(0.2, 0.05 + Math.abs(pre.x) * 0.02);
      Object.assign(pose, { shL: -2.6, shR: 1.0, hipL: -1.4, knL: 0.2, knR: 1.6 });
      lost = this.random() < 0.7 ? 'beanie' : 'boot';
    }
    if (this.modifiers.clumsyGod) {
      spawn.vel.x *= CHALLENGE.knockbackFactor;
      spawn.vel.y *= CHALLENGE.knockbackFactor;
    }
    spawn.pose = pose;
    Matter.Composite.remove(this.world, g.body);
    const rd = new Ragdoll(this.world, spawn);
    if (slot === 2) this.ragdoll2 = rd;
    else this.ragdoll = rd;
    settle?.(rd);
    if (lost) {
      const src = lost === 'beanie' ? rd.parts.head : rd.parts.shinR;
      const v = src.velocity;
      // Pops off with some of his momentum, so it lands nearby rather than at base camp.
      const pop = { x: v.x * 0.4 + (this.random() - 0.5) * 4, y: v.y * 0.4 - 2 - this.random() * 2.5 };
      this.souvenirs.push(new Souvenir(this.world, lost, src.position.x, src.position.y, pop, (this.random() - 0.5) * 0.6));
      this.events.push({ type: 'garyCue', kind: 'souvenir', x: src.position.x, y: src.position.y });
      rd.lost = lost === 'beanie' ? 'beanie' : 'bootR';
      while (this.souvenirs.length > RAGDOLL.maxSouvenirs) {
        Matter.Composite.remove(this.world, this.souvenirs.shift()!.body);
      }
    }
  }

  /** Ground slope at x in radians (y down, so uphill to the right is negative). */
  slopeAt(x: number) {
    return this.terrain.slopeAt(x);
  }

  /** Ground surface height at x in sim px (y down). */
  heightAt(x: number) {
    return this.terrain.heightAt(x);
  }

  private rememberPoses() {
    const bodies = this.world.composites.length === 0 ? this.world.bodies : Matter.Composite.allBodies(this.world);
    for (const b of bodies) {
      if (b.isStatic) continue;
      const p = this.previousPose.get(b);
      if (p) {
        p.x = b.position.x;
        p.y = b.position.y;
        p.angle = b.angle;
      } else this.previousPose.set(b, { x: b.position.x, y: b.position.y, angle: b.angle });
    }
  }

  /**
   * A body's pose `alpha` of the way through the latest physics step (0 = just before it, 1 = now). The screen
   * usually refreshes between ticks; drawn only at tick positions, a bear or a boulder stepped along in jerks
   * against the smoothly gliding camera. Bodies that appeared during the step are simply where they are.
   */
  poseBetweenTicks(body: Matter.Body, alpha: number, out?: { x: number; y: number; angle: number }) {
    const p = this.previousPose.get(body);
    const { x, y } = body.position;
    const rx = !p || alpha >= 1 ? x : p.x + (x - p.x) * alpha;
    const ry = !p || alpha >= 1 ? y : p.y + (y - p.y) * alpha;
    const rAngle = !p || alpha >= 1 ? body.angle : p.angle + (body.angle - p.angle) * alpha;
    if (out) {
      out.x = rx;
      out.y = ry;
      out.angle = rAngle;
      return out;
    }
    return { x: rx, y: ry, angle: rAngle };
  }

  private impactCause(now: number, g: Gary = this._gary1): [string, DeathKind] {
    if (now - g.lastGodTouchAt < GARY.blameMs) {
      switch (g.lastGodTouchKind) {
        case 'gust':
          return [g.line(CAUSES.yours.gust), 'flung'];
        case 'earth':
          return [g.line(CAUSES.yours.earth), 'flung'];
        case 'boulder':
          return [g.line(CAUSES.yours.boulder), 'smitten'];
        case 'nimbus':
          return [g.line(CAUSES.yours.nimbus), 'flung'];
        case 'tether':
          return [g.line(CAUSES.yours.tether), 'flung'];
        case 'chrono':
          return [g.line(CAUSES.yours.chrono), 'flung'];
      }
    }
    return [g.line(CAUSES.fell), 'splat'];
  }

  private onCollide(pairs: Matter.Pair[], started: boolean) {
    const now = this.now;
    for (const pair of pairs) {
      const a = pair.bodyA.parent ?? pair.bodyA;
      const b = pair.bodyB.parent ?? pair.bodyB;
      if (started && (this.ragdoll || this.ragdoll2) && (a.label === 'ragdoll') !== (b.label === 'ragdoll')) {
        const part = a.label === 'ragdoll' ? a : b;
        const rd = this.ragdoll?.bodies.includes(part) ? this.ragdoll : this.ragdoll2?.bodies.includes(part) ? this.ragdoll2 : this.ragdoll;
        if (rd) this.ragdollHit(pair, part, rd, now);
        continue;
      }

      let hitGary: Gary | null = null;
      let other: Matter.Body | null = null;
      if (a === this._gary1.body) {
        hitGary = this._gary1;
        other = b;
      } else if (b === this._gary1.body) {
        hitGary = this._gary1;
        other = a;
      } else if (this.gary2 && a === this.gary2.body) {
        hitGary = this.gary2;
        other = b;
      } else if (this.gary2 && b === this.gary2.body) {
        hitGary = this.gary2;
        other = a;
      }

      if (hitGary && other) {
        // Grounded if any contact point is under him.
        const col = pair.collision as unknown as { supports: Matter.Vector[]; supportCount?: number };
        const n = col.supportCount ?? col.supports.length;
        for (let i = 0; i < n; i++) {
          const s = col.supports[i];
          if (s && s.y > hitGary.y + GARY.radius * 0.35) {
            hitGary.lastGroundAt = now;
            if (other.label === 'ice') hitGary.lastIceAt = now;
            else if (
              other.label === 'pillar' ||
              other.label === 'platform' ||
              other.label === 'movingPlatform' ||
              other.label === 'crumbleBridge' ||
              other.label === 'bridge' ||
              other.label === 'cornice' ||
              other.label === 'fallingTree' ||
              other.label === 'sunPendulum' ||
              (other.label === 'ground' && !this.terrain.isIceAt(hitGary.x))
            ) {
              hitGary.lastSolidAt = now;
            }
          }
        }
        resolveGaryPillarContact(this.synCtx, other, now, started, hitGary);
        const haz = this.hazardFor(other);
        if (haz?.touchGary) {
          if (hitGary === this._gary1) haz.touchGary(other, started);
          else this.withDispatchGary(hitGary, () => haz.touchGary!(other!, started));
        }
        continue;
      }

      if (!started) continue;
      // What each hazard does when it hits something: boulders smash, spook bears, thump when they land...
      if (this.hazardFor(a)?.contact?.(a, b)) continue;
      this.hazardFor(b)?.contact?.(b, a);
    }
  }

  private ragdollHit(pair: Matter.Pair, part: Matter.Body, rd: Ragdoll, now: number) {
    const n = pair.collision.normal;
    const va = pair.bodyA.velocity;
    const vb = pair.bodyB.velocity;
    const speed = Math.abs((va.x - vb.x) * n.x + (va.y - vb.y) * n.y);
    if (speed < RAGDOLL.thudSpeed || now - rd.lastThudAt < RAGDOLL.thudGapMs) return;
    rd.lastThudAt = now;
    rd.thuds++;
    this.events.push({ type: 'thud', x: part.position.x, y: part.position.y, speed, head: part === rd.parts.head });
  }

  private onPowerUsed(kind: PowerKind, actor: PlayerSlot = 1) {
    this.casts.set(kind, (this.casts.get(kind) ?? 0) + 1);
    this.lastPower = { at: this.now, kind, actor };
    this.lastPowerByActor[actor] = { at: this.now, kind };
    this.modeDriver.onPowerUsed?.(kind, actor);
    for (const director of this.directors) director.onPowerUsed?.(kind, actor);
    if (this.peril.since !== null && (!this.modeCapabilities.dualGary || actor === 1)) {
      this.peril.helped = true;
      this.peril.helper = kind;
      this.peril.helperActor = actor;
    }
    if (this.modeCapabilities.dualGary && actor === 2 && this.peril2.since !== null) {
      this.peril2.helped = true;
      this.peril2.helper = kind;
      this.peril2.helperActor = actor;
    }
  }

  private onFaithSpent(cost: number, actor: PlayerSlot = 1) {
    this.modeDriver.onFaithSpent?.(cost, actor);
  }

  /**
   * Shrines: if Gary was in real danger, you intervened, and he lived, he
   * witnessed a miracle. He builds a shrine to whatever he thinks saved him,
   * and that shrine becomes the checkpoint.
   */
  private updatePeril(now: number) {
    this.updatePerilFor(this._gary1, 1, this.peril, now);
  }

  private updatePerilFor(g: Gary, slot: PlayerSlot, peril: PerilState, now: number) {
    if (!g.alive || this.won) return;
    const v = g.body.velocity;
    // He's in danger from the moment he locks onto something lethal ("?" counts: on the boulder slope
    // the boulder often arrives before he's done noticing it), not just once it's nearly got him. That
    // way a clean, early save (spooking the bear, gusting him over the chasm, walling off a boulder)
    // earns a shrine as well as a last-second one.
    let hazardThreatens = false;
    let hazardClutch = false;
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!hazardThreatens && h.threatens?.(g)) hazardThreatens = true;
      if (!hazardClutch && h.clutch?.(g)) hazardClutch = true;
      if (hazardThreatens && hazardClutch) break;
    }
    const inPeril =
      g.target !== null ||
      g.engaging ||
      g.trap !== null ||
      g.drown > SHRINES.drownLevel ||
      g.quicksandSink > 0.2 ||
      g.solarHeat > 0.15 ||
      (!g.grounded(now) && !g.inWater && v.y > SHRINES.fallSpeed) ||
      hazardThreatens;
    const inClutch =
      hazardClutch ||
      (g.trap !== null && g.trap.progress >= 0.65) ||
      g.drown >= SKILL.clutchDrownLevel ||
      g.quicksandSink >= QUICKSAND.clutchSinkLevel ||
      g.solarHeat >= 0.45 ||
      (!g.grounded(now) &&
        !g.inWater &&
        v.y >= GARY.lethalImpact * SKILL.clutchFallFactor &&
        !(now - g.lastGodTouchAt < GARY.blameMs));
    if (inPeril) {
      if (peril.since === null) {
        // A power used just before the danger started counts too (you saw it coming).
        const recent = this.modeCapabilities.dualGary
          ? { ...this.lastPowerByActor[slot], actor: slot }
          : this.lastPower;
        peril.since = now;
        peril.helped = now - recent.at < SHRINES.powerLeadMs;
        peril.helper = recent.kind;
        peril.helperActor = recent.actor;
        peril.clutch = false;
      }
      peril.last = now;
      peril.clutch = peril.clutch || inClutch;
    } else if (peril.since !== null && now - peril.last > SHRINES.calmMs && g.grounded(now)) {
      if (peril.helped && peril.last - peril.since > SHRINES.minPerilMs) {
        const nextPending = {
          until: now + SHRINES.buildWindowMs,
          helper: peril.helper,
          clutch: peril.clutch,
          actor: peril.helperActor,
        };
        if (slot === 2) this.pendingShrine2 = nextPending;
        else this.pendingShrine = nextPending;
      }
      peril.since = null;
      peril.helped = false;
      peril.clutch = false;
    }

    const pending = slot === 2 ? this.pendingShrine2 : this.pendingShrine;
    if (pending) {
      if (now > pending.until) {
        if (slot === 2) this.pendingShrine2 = null;
        else this.pendingShrine = null;
      } else if (this.onNaturalGround(now, g)) {
        if (slot === 2) this.pendingShrine2 = null;
        else this.pendingShrine = null;
        this.buildShrine(now, pending.helper, pending.clutch, pending.actor, g);
      }
    }
  }

  private onNaturalGround(now: number, g: Gary = this._gary1) {
    if (!g.grounded(now) || g.inWater) return false;
    const ground = this.terrain.heightAt(g.x);
    if (Math.abs(g.y + GARY.radius - ground) > 10) return false;
    const plantX = g.x + SHRINE_PLANT_OFFSET_X;
    return !this.hazards.some((h) => h.coversGround?.(g.x) || h.coversGround?.(plantX));
  }

  /**
   * Advance a trail checkpoint for the given Gary (used by multi-stage mountain directors).
   * In solo, updates `this.checkpoint`. In Double Booking, updates that racer's checkpoint and `leaderCheckpoint`.
   */
  advanceTrailCheckpoint(g: Gary, x: number, y: number, announce = true): boolean {
    if (!g.alive || this.modifiers.ironGary) return false;
    let advanced = false;
    if (this.modeDriver.advanceTrailCheckpoint) {
      return this.modeDriver.advanceTrailCheckpoint(g, x, y, announce);
    }
    if (x > this.checkpoint.x) {
      this.checkpoint = { x, y };
      advanced = true;
      if (announce) this.message('Trail checkpoint reached · Saved', 1800);
    }
    return advanced;
  }

  private buildShrine(now: number, helper: PowerKind, clutch = false, actor: PlayerSlot = 1, g: Gary = this._gary1) {
    if (this.won) return;
    const targetSlot = this.slotForGary(g);
    this.miracles++;
    let tier: 1 | 2 | 3;
    if (this.modeDriver.advanceDevotion) {
      tier = this.modeDriver.advanceDevotion(g);
    } else {
      this.devotionStreak++;
      this.bestDevotionStreak = Math.max(this.bestDevotionStreak, this.devotionStreak);
      this.powers.costScale = this.devotionTier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
      tier = this.devotionTier as 1 | 2 | 3;
      this.events.push({ type: 'devotion', streak: this.devotionStreak, tier, x: g.x, y: g.y });
    }
    const clutchActor = this.modeCapabilities.dualGary ? targetSlot : actor;
    const clutchApplied = clutch && applyClutchBonus(this.synCtx, now, clutchActor, g);
    g.target = null;
    if (this.capabilities.inStrideMiracles) {
      // In-stride miracle: keep moving, boost Zeal (when enabled) and grant a brief surge.
      if (g.state !== 'wander') g.setState('wander', now);
      if (this.capabilities.zealEnabled) {
        g.boostZeal(SPRINT.miracleZealBoost);
        this.peakZeal = Math.max(this.peakZeal, g.zeal);
      }
      g.miracleSurgeUntil = now + SPRINT.miracleSurgeMs;
    }
    const nearbyShrine = this.modeCapabilities.dualGary
      ? this.shrines.some((s) => s.actor === targetSlot && Math.abs(s.x - g.x) < SHRINES.spacing)
      : this.shrines.some((s) => Math.abs(s.x - g.x) < SHRINES.spacing);
    if (nearbyShrine) {
      // Thank the nearby shrine on the move. Only a new shrine calls for a prayer.
      if (!this.capabilities.inStrideMiracles) g.setState('wander', now);
      g.say(g.line(LINES.miracleAgain), 1800, 'miracleAgain');
      this.message('Gary gives thanks to the shrine nearby.');
      return;
    }
    if (!this.capabilities.inStrideMiracles) {
      g.setState('pray', now);
    }
    g.say(g.line(LINES.miracle), 1800, 'miracle');
    if (clutchApplied) g.say(g.line(LINES.clutch), 1600, 'thanks');
    // He names it after whatever he thinks saved him, and gives each shrine its own name if he can.
    const names = SHRINE_NAMES[helper];
    const fresh = names.filter((n) => !this.shrines.some((s) => s.to === n));
    const to = pickLine(fresh.length ? fresh : names, this.chatter);
    let sx = g.x + SHRINE_PLANT_OFFSET_X;
    if (this.modeCapabilities.dualGary && this.shrines.some((s) => Math.abs(s.x - sx) < 22)) {
      sx += targetSlot === 2 ? 22 : -22;
    }
    const y = this.terrain.heightAt(sx);
    this.shrines.push({
      x: sx,
      y,
      to,
      power: helper,
      tier: this.modeCapabilities.dualGary ? tier : this.devotionTier,
      ...(this.modeCapabilities.dualGary ? { actor: targetSlot } : {}),
    });
    this.modeDriver.onShrineBuilt?.(actor, g);
    this.powers.bless(this.modeCapabilities.dualGary ? targetSlot : actor);
    const save =
      !this.modifiers.ironGary &&
      !this.directors.some((d) => d.unsafeCheckpoint?.(g.x));
    if (save && this.modeDriver.advanceTrailCheckpoint) {
      this.modeDriver.advanceTrailCheckpoint(g, g.x, this.terrain.heightAt(g.x) - GARY.radius - 4, false);
    } else if (save && g.x > this.checkpoint.x) {
      this.checkpoint = { x: g.x, y: this.terrain.heightAt(g.x) - GARY.radius - 4 };
    }
    this.events.push({
      type: 'shrine',
      x: sx,
      y,
      to,
      power: helper,
      tier,
      ...(this.capabilities.inStrideMiracles ? { inStride: true } : {}),
    });
    const reward = `+${SHRINES.refill} Faith · +${SHRINES.regenPerSec}/s`;
    this.message(`Shrine to ${to} · ${reward}${save ? ' · Saved' : ''}`, 3500);
  }

  private respawn(now: number) {
    this.respawnAt = null;
    this.deadAt = null;
    if (this.modifiers.ironGary) {
      this.shrines.length = 0;
      this.miracles = 0;
    }
    this.powers.clear();
    const faithMaxScale = this.effectiveFaithMaxScale();
    const faithCap = ENERGY.max * faithMaxScale;
    this.powers.energyCap = Math.min(ENERGY.max, faithCap);
    this.powers.energy = faithCap < ENERGY.max ? faithCap : ENERGY.max;
    this.faithReserve = faithCap > ENERGY.max ? faithCap - ENERGY.max : 0;
    for (const h of this.hazards) h.reset();
    this.compactHazards();
    for (const s of this.spawners) s.reset();
    for (const h of this.hazards) {
      if (h.lurePoint().x > this.checkpoint.x - 100) {
        h.passed = false;
        h.ignoredUntil = 0;
      }
    }
    // The grave goes where the body ended up, on the nearest solid bank (never submerged inside a pond, chasm, lava pit or quicksand).
    const rest = this.ragdoll ? this.ragdoll.pelvis : { x: this.gary.x, y: this.gary.y };
    let graveX = rest.x;
    const pitSpans = [
      ...this.level.ponds,
      ...this.level.chasms,
      ...(this.level.lavaPits ?? []),
      ...(this.level.quicksands ?? []),
      ...this.directors.flatMap((director) => director.extraGravePitSpans?.() ?? []),
    ];
    for (const pit of pitSpans) {
      if (graveX > pit.x1 - 16 && graveX < pit.x2 + 16) {
        graveX = Math.abs(graveX - pit.x1) <= Math.abs(graveX - pit.x2) ? pit.x1 - 28 : pit.x2 + 28;
        break;
      }
    }
    this.graves.push({ x: graveX, y: this.terrain.heightAt(graveX), kind: this.gary.deathKind });
    if (this.ragdoll) {
      const p = this.ragdoll.pelvis;
      this.events.push({ type: 'poof', x: p.x, y: p.y });
      this.ragdoll.destroy();
      this.ragdoll = null;
      Matter.Composite.add(this.world, this.gary.body);
    }
    this.gary.respawn(this.checkpoint.x, this.checkpoint.y, now);
    this.modeDriver.onRespawn?.(now);
    this.triggerPadPressed.fill(false);
    this.pendingTriggerFires.length = 0;
    this.firedQuipAt.clear();
    for (const director of this.directors) director.reset(this.checkpoint.x);
    for (const rule of this.worldRules) rule.reset?.();
    this.applyWorldRuleGravity(now, false);
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
    this.events.push({ type: 'respawn', x: this.checkpoint.x, y: this.checkpoint.y });
  }

  private stepCustomCheckpoints() {
    stepCustomCheckpoints(this);
  }

  private stepQuipTriggers(now: number) {
    stepQuipTriggers(this, now);
  }

  /** Fire one trigger pad target (immediate or after queued delay). */
  activateTriggerTarget(targetId: string, now: number): void {
    activateTriggerTarget(this, targetId, now);
  }

  private stepTriggerPads(now: number) {
    stepTriggerPads(this, now);
  }

  private win(now: number) {
    if (this.modeDriver.onWin?.(now)) return;
    this.won = true;
    this.wonAt = now;
    this.sprintRun?.onSprintWin(now);
    const goalGroundX = this.isQuickShiftGoal
      ? (this.modeDriver.goalX ?? this.level.summitX)
      : this.level.summitX;
    this.summitGroundY = this.terrain.heightAt(goalGroundX);
    // Clear any lingering pre-win hazard/peril state so danger lines and panic poses vanish cleanly on summit.
    this.gary.target = null;
    this.gary.panicking = false;
    this.gary.diving = false;
    this.pendingShrine = null;
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
    this.gary.setState('won', now);
    if (this.customSummitFinale) this.gary.say(this.gary.line(LINES.win), 1e9, 'win');
    else this.gary.say(this.gary.line(LINES.summitArrival), SUMMIT.autoJumpMs * 0.7, 'win');
    // Free, zero-risk victory sandbox: all powers stay available at zero Faith cost during the climax.
    this.powers.enabled = true;
    this.powers.energy = this.powers.energyCap;
    this.powers.costScale = 0;
    this.events.push({ type: 'win', seconds: Math.round(now / 1000) });
    this.modeDriver.onWinRecorded?.(now);
  }

  /** True once the playable summit climax should hand off to the summary overlay. */
  get summitReadyForSummary(): boolean {
    if (!this.won || this.wonAt === null) return false;
    const { climaxMs, postBoopMs, maxClimaxMs } = this.summitConfig;
    const elapsed = this.now - this.wonAt;
    if (elapsed >= maxClimaxMs) return true;
    if (this.summitBoopAt !== null) return this.now - this.summitBoopAt >= postBoopMs;
    return elapsed >= climaxMs;
  }

  /** Presentation follows physical touches, independent of the running combo score. */
  get summitPerformance(): Readonly<SummitPerformance> {
    return this.summitAct;
  }

  get summitContactY(): number {
    return this.summitGroundY - SUMMIT.boopHeightPx;
  }

  get summitPreparation(): number | null {
    const act = this.summitAct;
    if (this.wonAt === null || this.summitBooped || act.autoJumpAt !== null || act.airAt !== null ||
        act.touchAt >= this.wonAt || !this.gary.grounded(this.now)) return null;
    return Math.min(1, (this.now - this.wonAt) / Math.max(TICK_MS, SUMMIT.autoJumpMs));
  }

  private observeSummitFlight(now: number) {
    observeSummitFlight(this, this.summitState, now);
  }

  /** A god power physically touched Gary during the free post-win summit sandbox. */
  onSummitPowerTouch(combo: boolean, power?: PowerKind): void {
    onSummitPowerTouch(this, this.summitState, combo, power);
  }

  /** Trigger a power-specific summit finale gag (moon-bounce hangtime, sun lasso spin, podium launch, or golden pinball). */
  onSummitGag(kind: SummitGagKind, x: number, y: number): void {
    onSummitGag(this, kind, x, y);
  }

  /**
   * Post-win summit victory lap: guardrails, moon-bounce low-G hangtime, hands-off auto-hop,
   * multi-boop sun juggle (1x -> 2x -> 3x Super-Boop), and golden-pinball boulder sun bonks.
   * All stat mutations stay frozen by other guards.
   */
  private stepSummitClimax(now: number): void {
    stepSummitClimax(this, this.summitState, now);
  }
}

function isLevelDef(value: SimOptions | LevelDef): value is LevelDef {
  return 'surface' in value && 'summitX' in value && 'start' in value;
}

/** Small, fast seeded random number generator (mulberry32). */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
