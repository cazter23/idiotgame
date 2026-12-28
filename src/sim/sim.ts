import type { AudacityRun } from './audacity';
import { audacity } from './levels/mt-audacity';
import type { BlunderRun } from './blunder';
import type { MirageRun } from './mirage';
import { MOUNTAIN_DIRECTORS, type MountainDirector } from './mountains';
import type { SizzleRun } from './sizzle';
import type { SunnyRun } from './sunny';
import type { WinterRun } from './winter';
import Matter from 'matter-js';
import { campaignForLevel, getCampaign, type SummitTargetKind } from './campaigns';
import { AUDACITY, AUDITOR_SHIFT, CHALLENGE, COOP, ENERGY, GARY, POWDER, PX_PER_METRE, QUICKSAND, RAGDOLL, SCREE, SHRINES, SKILL, SPRINT, SPRINT_REPLAY_MAX_INPUTS, SUMMIT, TICK_MS } from './config';
import { createCoopStats, type CoopConfig, type CoopStats, type PlayerSlot } from './coop';
import {
  AuditorLureSign,
  auditorCrosswindStrength,
  createAuditorShiftRuntime,
  type AuditorAbilityKind,
  type AuditorRoundResult,
  type AuditorShiftConfig,
  type AuditorShiftRuntime,
} from './auditor-shift';
import { buildLevel, resolveSprintSplits, type GameMode, type LevelDef, type Pt, type SprintSplitDef } from './level';
import {
  instantiateWorldRules,
  type WorldAction,
  type WorldRuleContext,
  type WorldRuleInstance,
} from './world-rules';
import type { SprintReplayAction, SprintReplayInput, SprintReplayPayload } from './sprint-replay';
import { Terrain } from './terrain';
import { Gary, type DeathKind } from './gary';
import {
  HAZARD_TYPES,
  RollingBoulder,
  StarlightDome,
  skyRock,
  type Ctx,
  type Hazard,
  type LostItem,
  type RagdollLaunch,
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
  readonly directors: readonly MountainDirector[];
  readonly sunny?: SunnyRun;
  readonly blunder?: BlunderRun;
  readonly sizzle?: SizzleRun;
  readonly mirage?: MirageRun;
  readonly audacity?: AudacityRun;
  readonly winter?: WinterRun;
  readonly terrain: Terrain;
  readonly gary: Gary;
  readonly powers: GodPowers;
  readonly requisitionPool: readonly PowerKind[];
  readonly mode: GameMode;
  /** Active local two-player configuration, or undefined in solo. */
  readonly coop?: CoopConfig;
  /** Per-player Co-Op tallies (zeroed in solo; used by the Heaven HR Blame Report). */
  readonly coopStats: CoopStats = createCoopStats();
  /** Active 1v1 Local PvP (The Auditor's Shift) round configuration, or undefined outside PvP. */
  readonly auditorShift?: AuditorShiftConfig;
  /** Live per-round Auditor's Shift budget, grace, lure sign, and Form 27B state. */
  readonly auditor?: AuditorShiftRuntime;
  readonly seed: number;
  /** Sunset Sprint split gates resolved from the mountain (empty in Casual). */
  readonly sprintSplits: readonly SprintSplitDef[];
  /** Cumulative ms when each Sprint split gate was first crossed this attempt. */
  sprintSplitTimes: number[] = [];
  /** Duration of each completed Sprint split segment; the summit segment is appended on win. */
  sprintSegmentTimes: number[] = [];
  /** Compact [elapsedMs, x, y] breadcrumbs for the Sprint PB ghost, sampled every 150 ms. */
  ghostSamples: GhostSample[] = [];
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
  /** Successful casts, including multiple powers in one simulation step. */
  readonly casts = new Map<PowerKind, number>();
  private lastPower = { at: -1e9, kind: 'earth' as PowerKind, actor: 1 as PlayerSlot };
  private pendingShrine: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null = null;
  /** Last timestamp each Co-Op player's power physically contacted Gary (blame window). */
  private coopPowerContacts: { 1: number; 2: number } = { 1: -1e9, 2: -1e9 };
  private synergyCooldowns: SynergyCooldowns = { lastSurfCalloutAt: -1e9, lastTailwindZealAt: -1e9, lastClutchAt: -1e9 };
  private readonly synCtx: SynergyContext;
  /** Where the thing that killed him was (to throw the ragdoll away from it). */
  private killerAt: Pt | null = null;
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
  /** Tick index at which Gary reached the summit, or null until won. */
  private sprintWinTick: number | null = null;
  /** Player inputs captured during an Official Sprint run for deterministic replay submission. */
  private readonly sprintReplayInputs: SprintReplayInput[] = [];
  /** Initial power kit stored in replay payloads. */
  private readonly initialLoadout: readonly PowerKind[];
  /** True while this Sim qualifies to capture an Official Sprint replay. */
  private readonly replayCapture: boolean;
  /** Set when a mid-run Requisition Desk swap makes the input-only replay incomplete. */
  private sprintReplayUnavailable = false;
  /** Hazards transformed into sparkling golden pinballs by a summit Sun Bonk. */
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
  private nextSplitIndex = 0;
  private lastGhostSampleAt = 0;
  /** What to do once the current physics step is done (see Ctx.afterStep). */
  private afterStepQueue: (() => void)[] = [];
  /** Where each moving body was just before the latest physics step (see poseBetweenTicks). */
  private previousPose = new WeakMap<Matter.Body, { x: number; y: number; angle: number }>();
  /** Cached active StarlightDomes so tick() avoids scanning all hazards when none exist. */
  private starlightDomes: StarlightDome[] = [];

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
    this.mode = opts.mode ?? 'casual';
    this.coop = opts.auditorShift ? undefined : opts.coop;
    this.auditorShift = opts.auditorShift ? { ...opts.auditorShift } : undefined;
    this.level = opts.level ?? buildLevel(opts.levelId);
    if (this.auditorShift) {
      this.auditor = createAuditorShiftRuntime(this.auditorShift, this.level);
    }
    this.summitTarget =
      this.level.summitTarget ??
      (this.level.campaignId ? getCampaign(this.level.campaignId)?.defaultSummitTarget : undefined) ??
      campaignForLevel(this.level.id)?.defaultSummitTarget ??
      'sun';
    this.worldRules = instantiateWorldRules(this.level.worldRules);
    if (this.level.rules?.ironGary && !this.modifiers.ironGary) {
      this.modifiers = { ...this.modifiers, ironGary: true };
    }
    this.sprintSplits = this.mode === 'sprint' ? resolveSprintSplits(this.level) : [];
    this.replayCapture = this.officialSprint && !opts.customLevel;
    const seed = opts.seed ?? (this.mode === 'sprint' ? this.level.sprint?.seed ?? 1337 : Math.floor(Math.random() * 2 ** 32));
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
    this.gary = new Gary(this.world, this, this.level.start.x, this.level.start.y);
    this.applyWorldRuleGravity(this.now, false);

    for (const type of HAZARD_TYPES) this.hazards.push(...(type.fromLevel?.(this, this.level) ?? []));
    for (const h of this.hazards) {
      if (h instanceof StarlightDome) this.starlightDomes.push(h);
    }
    for (const type of HAZARD_TYPES) this.spawners.push(...(type.spawnersFromLevel?.(this, this.level) ?? []));

    this.powers = new GodPowers(this.world, this, this.terrain, {
      onUse: (kind, actor) => this.onPowerUsed(kind, actor ?? 1),
      onFaithSpent: (cost, actor) => this.onFaithSpent(cost, actor ?? 1),
      onReplayInput: (input) => this.recordSprintReplayInput(input),
      onGust: (x, y, dx, dy, s, actor) => {
        resolveGust(this.synCtx, this.now, x, y, dx, dy, s, actor);
        for (const director of this.directors) director.gust(x, y, dx, dy, s);
      },
      onBoulder: (x, y, actor) => this.addHazard(skyRock(this, x, y, actor)),
      onBoulderSummon: (x, y) => this.events.push({ type: 'powerCue', kind: 'boulderSummon', x, y }),
      denied: () => this.events.push({ type: 'denied' }),
      onPillarRise: (x, y, actor) => this.emit({ type: 'pillar', x, y, ...(actor ? { actor } : {}) }),
      onPillarSink: (x, y) => this.events.push({ type: 'powerCue', kind: 'pillarSink', x, y }),
      onNimbusSpawn: (x, y, actor) => this.emit({ type: 'nimbusSpawn', x, y, ...(actor ? { actor } : {}) }),
      onTetherSpawn: (x, y, actor) => this.emit({ type: 'tetherSpawn', x, y, ...(actor ? { actor } : {}) }),
      onTetherRelease: (x, y) => this.emit({ type: 'tetherRelease', x, y }),
      onChronoSpawn: (x, y, actor) => this.emit({ type: 'chronoSpawn', x, y, ...(actor ? { actor } : {}) }),
      onChronoPop: (x, y, bankedCount) => this.events.push({ type: 'chronoPop', x, y, bankedCount }),
      onChronoRelease: (bubble, released, now) => resolveChronoRelease(this.synCtx, bubble, released, now),
    }, resolvedLoadout, this.coop, this.auditorShift?.guardianActor);
    this.powers.captureReplay = this.replayCapture;
    this.initialLoadout = [...this.powers.loadout];
    const initialFaithCap = ENERGY.max * this.effectiveFaithMaxScale();
    this.powers.energyCap = Math.min(ENERGY.max, initialFaithCap);
    if (initialFaithCap < ENERGY.max) {
      this.powers.energy = Math.min(initialFaithCap, this.powers.energy);
    } else {
      this.faithReserve = Math.max(0, initialFaithCap - ENERGY.max);
    }
    this.requisitionPool = opts.requisitionPool
      ? [...new Set(opts.requisitionPool)]
      : allowedPowers && allowedPowers.length > 0
        ? [...new Set(allowedPowers)]
        : [...ALL_POWERS];
    const directors: MountainDirector[] = [];
    for (const type of MOUNTAIN_DIRECTORS) {
      const director = type.fromLevel(this, this.level);
      if (!director) continue;
      directors.push(director);
      switch (type.key) {
        case 'sunny': this.sunny = director as SunnyRun; break;
        case 'blunder': this.blunder = director as BlunderRun; break;
        case 'sizzle': this.sizzle = director as SizzleRun; break;
        case 'mirage': this.mirage = director as MirageRun; break;
        case 'audacity': this.audacity = director as AudacityRun; break;
        case 'winter': this.winter = director as WinterRun; break;
      }
    }
    this.directors = directors;
    // Cached SynergyContext adapter: zero per-tick allocations while keeping synergy resolvers decoupled from Sim.
    const self = this;
    this.synCtx = {
      world: self.world,
      level: self.level,
      mode: self.mode,
      modifiers: self.modifiers,
      gary: self.gary,
      powers: self.powers,
      get hazards() { return self.hazards; },
      get won() { return self.won; },
      wind: self.wind,
      get peril() { return self.peril; },
      synergyCooldowns: self.synergyCooldowns,
      hazardFor: (body) => self.hazardFor(body),
      afterStep: (fn) => self.afterStep(fn),
      emit: (event) => self.emit(event),
      message: (text, ms) => self.message(text, ms),
      boostZeal: (amount) => self.boostZeal(amount),
      onFeatherLanding: () => { self.featherLandings++; },
      onClutchSave: (actor) => {
        self.clutchSaves++;
        if (self.coop) self.coopStats[actor ?? 1].saves++;
      },
      notePowerContact: (actor, now) => self.notePowerContact(actor, now),
      onSummitPowerTouch: (combo, power) => self.onSummitPowerTouch(combo, power),
      onSummitGag: (kind, x, y) => self.onSummitGag(kind, x, y),
    };

    Matter.Events.on(this.engine, 'collisionStart', (e) => this.onCollide(e.pairs, true));
    Matter.Events.on(this.engine, 'collisionActive', (e) => this.onCollide(e.pairs, false));

    if (opts.startX) {
      const x = opts.startX;
      const y = this.terrain.heightAt(x) - GARY.radius - 4;
      if (!this.modifiers.ironGary) this.checkpoint = { x, y };
      this.gary.respawn(x, y, this.now, false);
      for (const director of this.directors) director.reset(x);
      for (const h of this.hazards) if (h.lurePoint().x < x - 100) h.passed = true;
      while (this.nextSplitIndex < this.sprintSplits.length && this.sprintSplits[this.nextSplitIndex].x <= x) {
        this.nextSplitIndex++;
      }
    }
    if (this.gary.x < this.level.start.x + 300) {
      this.message('Gary wants to touch the sun. Keep him alive on the way up.', 3400);
    }
    if (this.mode === 'sprint') this.recordGhostSample(0, true);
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
    if (changed && this.replayCapture) this.sprintReplayUnavailable = true;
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
    if (
      this.replayCapture &&
      this.powers.captureReplay &&
      !this.won &&
      this.sprintReplayInputs.length <= SPRINT_REPLAY_MAX_INPUTS
    ) {
      this.sprintReplayInputs.push({ tick: this.ticksRun, kind: 'worldAction', action: { ...action } });
    }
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
    if (zones && zones.length > 0) {
      const g = this.gary;
      for (const zone of zones) {
        if (g.x >= zone.x1 && g.x <= zone.x2 && g.y >= zone.yTop && g.y <= zone.yBottom) {
          gravityScale *= zone.gravityScale;
        }
      }
    }
    if (
      hasRuleMultiplier ||
      this.level.rules?.gravityScale !== undefined ||
      this.modifiers.lowGravity ||
      (zones && zones.length > 0)
    ) {
      this.engine.gravity.y = gravityScale;
    }
  }

  /** Practical Sunset Sprint mode with checkpoints (Iron Gary off). */
  get sprintPractice(): boolean {
    return this.mode === 'sprint' && !this.modifiers.ironGary;
  }

  /** Un-modified Official (One Life) Sunset Sprint run eligible for Medals and Official Sprint PBs. */
  get officialSprint(): boolean {
    return this.mode === 'sprint' && Boolean(this.modifiers.ironGary) && !hasBonusModifier(this.modifiers);
  }

  /** Alias matching the guard terminology used in Sprint records and leaderboard checks. */
  get isOfficialSprint(): boolean {
    return this.officialSprint;
  }

  /** True during any local 2-player session (Committee of Gods Co-Op or The Auditor's Shift). */
  get isLocalMp(): boolean {
    return Boolean(this.coop || this.auditorShift);
  }

  /** Most recently cast Guardian power in The Auditor's Shift (targeted by Form 27B). */
  get lastGuardianPower(): PowerKind | null {
    return this.auditor?.lastGuardianPower ?? null;
  }

  /** Elapsed run clock in ms: freezes the instant Gary wins, dies in Iron Gary, or finishes an Auditor's Shift round. */
  get runTimeMs(): number {
    if (this.auditor?.roundEndedAt !== null && this.auditor?.roundEndedAt !== undefined) {
      return this.auditor.roundEndedAt;
    }
    if (this.wonAt !== null) return this.wonAt;
    if (this.deadAt !== null) return this.deadAt;
    return this.now;
  }

  /** Cast one of the Auditor's three sabotage abilities (Crosswind, FREE HUGS Lure Sign, Form 27B). */
  castAuditor(ability: AuditorAbilityKind, gesture: PowerGesture, actor?: PlayerSlot): boolean {
    const a = this.auditor;
    if (!a || a.roundEnded || this.won) return false;
    const caller: PlayerSlot = actor ?? a.config.auditorActor;
    if (caller !== a.config.auditorActor) return false;
    if (!this.gary.alive) return false;

    const now = this.now;
    if (now < a.spawnGraceUntil) {
      this.events.push({ type: 'denied', auditor: true, actor: caller });
      return false;
    }

    switch (ability) {
      case 'crosswind': {
        if (gesture.kind !== 'drag') return false;
        const dx = gesture.x1 - gesture.x0;
        const dy = gesture.y1 - gesture.y0;
        const len = Math.hypot(dx, dy);
        if (len < 12 || now - a.lastCrosswindAt < AUDITOR_SHIFT.crosswindCooldownMs) return false;
        const cost = AUDITOR_SHIFT.crosswindCost;
        if (a.budget < cost) {
          this.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        a.budget -= cost;
        a.lastCrosswindAt = now;
        a.stats.crosswinds++;
        a.stats.budgetSpent += cost;
        const strength = auditorCrosswindStrength(len);
        resolveAuditorCrosswind(this.synCtx, now, gesture.x0, gesture.y0, dx / len, dy / len, strength, caller);
        for (const director of this.directors) director.gust(gesture.x0, gesture.y0, dx / len, dy / len, strength);
        return true;
      }
      case 'lure': {
        if (gesture.kind !== 'spot') return false;
        const cost = AUDITOR_SHIFT.lureCost;
        if (a.budget < cost) {
          this.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        a.budget -= cost;
        a.stats.lures++;
        a.stats.budgetSpent += cost;
        if (a.lureSign) {
          a.lureSign.discard();
          a.lureSign = null;
        }
        const y = this.terrain.heightAt(gesture.x);
        const sign = new AuditorLureSign(this, gesture.x, y, now, now + AUDITOR_SHIFT.lureDurationMs, caller);
        a.lureSign = sign;
        this.addHazard(sign);
        this.emit({ type: 'auditorLure', x: gesture.x, y, kind: 'place', actor: caller });
        return true;
      }
      case 'form27b': {
        if (now < a.form27BCooldownUntil) {
          this.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        const cost = AUDITOR_SHIFT.form27BCost;
        if (a.budget < cost) {
          this.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        const fallbackSpot = this.powers.loadout.find((k) => k !== 'gust') ?? 'gust';
        const targetPower: PowerKind =
          a.lastGuardianPower && this.powers.loadout.includes(a.lastGuardianPower)
            ? a.lastGuardianPower
            : fallbackSpot;
        a.budget -= cost;
        a.stats.form27bs++;
        a.stats.budgetSpent += cost;
        const until = now + AUDITOR_SHIFT.form27BDurationMs;
        a.form27BCooldownUntil = now + AUDITOR_SHIFT.form27BCooldownMs;
        a.form27BJammed = { kind: targetPower, until };
        this.powers.jam(targetPower, until);
        this.emit({ type: 'auditorForm27B', power: targetPower, until, x: this.gary.x, y: this.gary.y, actor: caller });
        return true;
      }
    }
  }

  /** Snapshot the current Auditor's Shift round outcome for intermission and match scoring. */
  auditorRoundResult(): AuditorRoundResult | null {
    const a = this.auditor;
    if (!a) return null;
    const span = Math.max(1, a.goalX - this.level.start.x);
    const progress = this.won
      ? 1
      : Math.max(0, Math.min(1, (a.bestX - this.level.start.x) / span));
    return {
      round: a.config.round,
      guardianActor: a.config.guardianActor,
      auditorActor: a.config.auditorActor,
      deaths: this.deaths,
      timeMs: Math.round(this.runTimeMs),
      shrines: this.shrines.length,
      progress,
      reachedGoal: this.won,
      mercyEnded: a.mercyEnded,
      earlyCutoff: a.earlyCutoff,
      auditorStats: { ...a.stats },
    };
  }

  /**
   * Export this finished Official Sunset Sprint run as a compact deterministic replay payload.
   * Returns null unless the run is an untainted Official Sprint win with <= 4000 inputs.
   */
  exportSprintReplay(courseRev: number): SprintReplayPayload | null {
    if (!this.replayCapture || !this.officialSprint || this.tainted) return null;
    if (this.debug.invincible || this.debug.infiniteFaith || this.debug.ignoreLures) return null;
    if (this.sprintReplayUnavailable) return null;
    if (this.sprintReplayInputs.length > SPRINT_REPLAY_MAX_INPUTS) return null;
    if (!this.won || this.wonAt === null || this.deaths > 0) return null;
    return {
      version: 1,
      levelId: this.level.id,
      courseRevision: courseRev,
      seed: this.seed,
      loadout: [...this.initialLoadout],
      totalTicks: this.sprintWinTick ?? this.ticksRun,
      timeMs: Math.round(this.wonAt),
      inputs: this.sprintReplayInputs.map((input) => ({ ...input })),
    };
  }

  private recordSprintReplayInput(input: SprintReplayAction): void {
    if (!this.replayCapture || this.won) return;
    if (this.sprintReplayInputs.length > SPRINT_REPLAY_MAX_INPUTS) return;
    this.sprintReplayInputs.push({ ...input, tick: this.ticksRun } as SprintReplayInput);
  }

  private resetSprintReplay(): void {
    this.sprintReplayInputs.length = 0;
    this.sprintWinTick = null;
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

  /** What the camera should follow: Gary, or what's left of him. */
  get focus(): Pt {
    return this.ragdoll ? this.ragdoll.pelvis : { x: this.gary.x, y: this.gary.y };
  }

  /** Sunset Sprint flow momentum, 0..1. */
  boostZeal(amount: number) {
    if (this.mode !== 'sprint' || this.won) return;
    this.gary.boostZeal(amount);
    this.peakZeal = Math.max(this.peakZeal, this.gary.zeal);
  }

  resetZeal() {
    this.gary.resetZeal();
  }

  get altitude() {
    return Math.max(0, (this.level.start.y - this.gary.y) / PX_PER_METRE);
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

  /** Record a Co-Op player's power physically touching Gary within the blame window. */
  notePowerContact(actor: PlayerSlot | undefined, now: number): void {
    if (!this.coop) return;
    const slot: PlayerSlot = actor ?? 1;
    this.coopPowerContacts[slot] = now;
  }

  // ------------------------------------------------------------------ Ctx

  killGary(cause: string, kind: DeathKind, force = false) {
    if (this.won || this.auditor?.roundEnded) return;
    if (this.debug.invincible && !force) return;
    const g = this.gary;
    if (g.state === 'dead') return;
    this.pendingTriggerFires.length = 0;
    if (g.trap) {
      const owner = this.hazards.find((h) => h.id === g.trap?.hazardId);
      owner?.releaseTrap?.('respawn', this.now);
      g.clearTrap();
    }
    this.killerAt = g.target ? g.target.lurePoint() : null;
    let finalCause = cause;
    if (cause.endsWith('(That was you.)')) {
      this.friendlyFireDeaths++;
      if (this.coop) {
        const p1Recent = this.now - this.coopPowerContacts[1] < COOP.blameWindowMs;
        const p2Recent = this.now - this.coopPowerContacts[2] < COOP.blameWindowMs;
        if (p1Recent && p2Recent) {
          finalCause = cause.replace(/\(That was you\.\)$/, '(Joint liability.)');
          this.coopStats[1].jointKills++;
          this.coopStats[2].jointKills++;
        } else {
          const slot: PlayerSlot = p1Recent ? 1 : p2Recent ? 2 : g.lastGodTouchActor ?? 1;
          finalCause = cause.replace(/\(That was you\.\)$/, `(That was P${slot}.)`);
          this.coopStats[slot].kills++;
        }
      }
    }
    g.kill(this.now, finalCause, kind);
    this.deaths++;
    if (this.modifiers.ironGary) this.deadAt = this.now;
    this.respawnAt = this.now + (this.mode === 'sprint' && this.modifiers.ironGary ? SPRINT.officialDeathMs : GARY.respawnMs);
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
    if (this.auditor && !this.auditor.roundEnded) {
      const a = this.auditor;
      const earlyCutoff =
        a.config.round === 2 &&
        Boolean(a.config.round1Clean) &&
        a.config.targetDeaths !== undefined &&
        this.deaths > a.config.targetDeaths;
      const mercy = this.deaths >= AUDITOR_SHIFT.mercyDeathCap;
      if (earlyCutoff || mercy) {
        a.roundEnded = true;
        a.mercyEnded = mercy;
        a.earlyCutoff = earlyCutoff;
        a.roundEndReason = earlyCutoff ? 'cutoff' : 'mercy';
        a.roundEndedAt = this.now;
        this.deadAt = this.now;
        this.respawnAt = null;
        this.powers.enabled = false;
        this.events.push({ type: 'auditorRoundEnd', round: a.config.round, reason: a.roundEndReason });
      }
    }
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
      get peril() { return self.peril; },
      set peril(value: PerilState) { self.peril = value; },
      get lastPowerAt() { return self.lastPower.at; },
      set lastPowerAt(value: number) { self.lastPower.at = value; },
      get synergyLastTailwindZealAt() { return self.synergyCooldowns.lastTailwindZealAt; },
      set synergyLastTailwindZealAt(value: number) { self.synergyCooldowns.lastTailwindZealAt = value; },
      get synergyLastSurfCalloutAt() { return self.synergyCooldowns.lastSurfCalloutAt; },
      set synergyLastSurfCalloutAt(value: number) { self.synergyCooldowns.lastSurfCalloutAt = value; },
      get lastGhostSampleAt() { return self.lastGhostSampleAt; },
      set lastGhostSampleAt(value: number) { self.lastGhostSampleAt = value; },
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
    if (h instanceof StarlightDome) this.starlightDomes.push(h);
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
    if (this.starlightDomes.length > 0) {
      this.starlightDomes = this.starlightDomes.filter((d) => !d.removed);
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
    const g = this.gary;

    // Impact check: velocity change caused by the last physics step (deep snow Powder Drifts cushion big ski-jump landings!).
    if (g.alive && !this.won && now > g.ignoreImpactUntil) {
      const impact = g.impactSinceLastTick();
      if (impact > GARY.lethalImpact && !this.directors.some((d) => d.wreck?.())) {
        if (this.terrain.isPowderAt(g.x) && impact <= GARY.lethalImpact * POWDER.cushionMult) {
          g.ignoreImpactUntil = now + 220;
          this.events.push({ type: 'powderLand', x: g.x, y: g.y });
        } else {
          const [cause, kind] = this.impactCause(now);
          this.killGary(cause, kind);
        }
      }
    }

    g.beginTick();
    for (const h of this.hazards) h.update(now);
    for (const s of this.spawners) s.update(now);
    const walkScale =
      (this.level.rules?.walkSpeedScale ?? 1) *
      (this.modifiers.turboGary ? CHALLENGE.turboWalkFactor : 1);
    if (walkScale !== 1) {
      g.windStrideFactor *= walkScale;
    }
    const phaseOneWay = this.shouldPhaseOneWay(g);
    g.update(now, this.hazards, phaseOneWay);
    stepFeatherLanding(this.synCtx, now);
    if (this.mode === 'sprint' && g.isSurfing(now)) {
      this.boostZeal(SKILL.surfZealPerSec * (TICK_MS / 1000));
    }
    if (this.mode === 'sprint' && !this.won) this.peakZeal = Math.max(this.peakZeal, g.zeal);
    this.compactHazards();

    this.updatePeril(now);
    this.powers.costScale = this.won ? 0 : this.devotionTier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
    const faithRegenScale = this.level.rules?.faithRegenScale ?? 1;
    const faithRegenMult =
      (1 + (this.mode === 'sprint' ? this.gary.zeal * SPRINT.zealFaithBonus : 0)) * faithRegenScale;
    const preEnergy = this.powers.energy;
    const faithMaxScale = this.effectiveFaithMaxScale();
    const effectiveFaithCap = ENERGY.max * faithMaxScale;
    this.powers.energyCap = Math.min(ENERGY.max, effectiveFaithCap);
    this.powers.update(
      now,
      this.shrines.length,
      faithRegenMult,
      faithRegenScale === 0 ? 0 : this.devotionTier * SKILL.devotionRegenPerTier,
    );
    if (faithMaxScale !== 1) {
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

    if (this.auditor && !this.auditor.roundEnded && !this.won) {
      this.auditor.budget = Math.min(
        AUDITOR_SHIFT.budgetMax,
        this.auditor.budget + (AUDITOR_SHIFT.budgetRegenPerSec * TICK_MS) / 1000,
      );
      if (this.auditor.form27BJammed && now >= this.auditor.form27BJammed.until) {
        this.auditor.form27BJammed = null;
      }
      if (this.auditor.lureSign?.removed) {
        this.auditor.lureSign = null;
      }
      if (g.alive && g.x > this.auditor.bestX) {
        this.auditor.bestX = g.x;
      }
    }

    if (g.alive && !this.won) {
      this.stepCustomCheckpoints();
      this.stepQuipTriggers(now);
      this.stepTriggerPads(now);
    }

    if (this.respawnAt !== null && now >= this.respawnAt) {
      if (this.mode === 'sprint' && this.modifiers.ironGary) {
        this.respawnAt = null;
        this.resetSprintReplay();
        this.events.push({ type: 'sprintReset' });
      } else {
        this.respawn(now);
      }
    }
    if (this.mode === 'sprint' && g.alive && !this.won) {
      this.recordSprintSplits(now);
      this.recordGhostSample(now);
    }
    const goalX = this.auditor ? this.auditor.goalX : this.level.summitX;
    if (!this.won && !this.auditor?.roundEnded && g.alive && g.x > goalX) this.win(now);
    if (!this.won && g.alive) this.bestAlt = Math.max(this.bestAlt, this.altitude);

    let directorRiding = false;
    for (let i = 0; i < this.directors.length; i++) {
      if (this.directors[i].ride) {
        directorRiding = true;
        break;
      }
    }
    if (!directorRiding) g.applyDrive(now);
    for (const director of this.directors) director.tick();
    if (g.alive && g.grounded(now)) {
      if (this.terrain.isPowderAt(g.x) && Math.abs(g.body.velocity.x) < 2.4) {
        Matter.Body.setVelocity(g.body, { x: g.body.velocity.x * POWDER.walkDrag, y: g.body.velocity.y });
      }
      if (this.terrain.isScreeAt(g.x) && g.body.velocity.x > 0.35 && g.body.velocity.x < 3.0) {
        Matter.Body.applyForce(g.body, g.body.position, { x: -SCREE.slipForce, y: 0 });
      }
    }
    for (const h of this.hazards) h.applyDrive?.();
    const windBias = this.level.rules?.windBias;
    if (windBias && Math.abs(windBias) > 1e-4 && !this.won) {
      const windFx = 0.00028 * windBias;
      if (g.alive && !g.body.isStatic && !g.trap) {
        Matter.Body.applyForce(g.body, g.body.position, { x: g.body.mass * windFx, y: 0 });
      }
      for (const h of this.hazards) {
        if (h.removed || !(h instanceof RollingBoulder)) continue;
        if (!h.body.isStatic) {
          Matter.Body.applyForce(h.body, h.body.position, { x: h.body.mass * windFx * 1.4, y: 0 });
        }
      }
    }
    stepCrosswind(this.synCtx, now);
    stepNimbusInteractions(this.synCtx, now);
    stepTetherInteractions(this.synCtx, now);
    stepChronoInteractions(this.synCtx, now);
    this.applyWorldRuleGravity(now, true);
    // Apply Zero-G Starlight Dome buoyancy counter-force cleanly to Gary & dynamic boulders before Matter steps.
    const domes = this.starlightDomes;
    if (domes.length > 0) {
      const gy = this.engine.gravity.y;
      const gs = this.engine.gravity.scale;
      for (const dome of domes) {
        if (g.alive) dome.applyBuoyancy(g.body, gy, gs, true);
        for (const h of this.hazards) {
          if (h.removed || !(h instanceof RollingBoulder)) continue;
          dome.applyBuoyancy(h.body, gy, gs, false);
        }
      }
    }
    this.audacity?.applyGravityOverride();
    if (this.won) this.stepSummitClimax(now);
    g.endTick();
    this.ragdoll?.update(now, this.level.ponds);
    this.rememberPoses();
    Matter.Engine.update(this.engine, TICK_MS);
    this.preventThinDeckTunneling(now);
    const after = this.afterStepQueue;
    this.afterStepQueue = [];
    for (const fn of after) fn();

    if (this.won) this.observeSummitFlight(now);

    // Deaths can happen inside the physics step (collisions), so the ragdoll
    // takes over after it, before anything gets rendered.
    if (!g.alive && !this.ragdoll && (this.respawnAt !== null || this.auditor?.roundEnded)) this.spawnRagdoll(now);
  }

  /**
   * Unified one-way phasing across all `CAT.oneWay` decks (`Terrain.platforms`, `Cornice`,
   * resting `FallingTree`, and walkable `RotatingSlab`), using swept `previousFeetY` so fast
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

    // 2) Dynamic one-way hazard decks (Cornice, resting FallingTree, RotatingSlab).
    for (const h of this.hazards) {
      if (h.removed) continue;
      if (h.kind === 'cornice') {
        const cn = h as unknown as {
          state: string;
          def: { x1: number; x2: number; y: number };
          surfaceYAt?: (px: number) => number | null;
        };
        if (cn.state !== 'intact' && cn.state !== 'cracking') continue;
        const topY = cn.surfaceYAt ? cn.surfaceYAt(x) : x + r >= cn.def.x1 - 4 && x - r <= cn.def.x2 + 4 ? cn.def.y : null;
        if (topY === null || prevFeetY <= topY + 8) continue;
        if (feetY > topY + 8 && g.y - r < topY + 24) return true;
      } else if (h.kind === 'fallingTree') {
        const ft = h as unknown as {
          state: string;
          restBody: Matter.Body | null;
          surfaceYAt?: (px: number) => number | null;
        };
        if (ft.state !== 'resting' || !ft.restBody) continue;
        const topY = ft.surfaceYAt?.(x) ?? null;
        if (topY === null || prevFeetY <= topY + 10) continue;
        if (feetY > topY + 10 && g.y - r < topY + 28) return true;
      } else if (h.kind === 'rotatingSlab') {
        const rs = h as unknown as { surfaceYAt?: (px: number) => { topY: number; botY: number } | null };
        const span = rs.surfaceYAt?.(x) ?? null;
        if (!span || prevFeetY <= span.topY + 8) continue;
        if (feetY > span.topY + 8 && g.y - r < span.botY + 8) return true;
      }
    }
    return false;
  }

  /**
   * Swept anti-tunneling catch for fast downward falls over thin static/one-way decks
   * (10-18 px platforms, cornices, crumble bridges, chasm bridges) where a single tick can
   * step Gary's feet completely past the slab thickness.
   */
  private preventThinDeckTunneling(now: number): void {
    const g = this.gary;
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
      if (h.kind === 'cornice') {
        const cn = h as unknown as {
          state: string;
          def: { x1: number; x2: number; y: number };
          surfaceYAt?: (px: number) => number | null;
        };
        if (cn.state === 'intact' || cn.state === 'cracking') {
          const ty = cn.surfaceYAt?.(x) ?? cn.def.y;
          considerDeck(cn.def.x1, cn.def.x2, ty, false);
        }
      } else if (h.kind === 'crumbleBridge') {
        const cb = h as unknown as { state: string; def: { x1: number; x2: number; y: number } };
        if (cb.state !== 'gone') considerDeck(cb.def.x1, cb.def.x2, cb.def.y, false);
      } else if (h.kind === 'chasm') {
        const ch = h as unknown as { bridge: Matter.Body | null; def: { x1: number; x2: number; topY: number } };
        if (ch.bridge) considerDeck(ch.def.x1, ch.def.x2, ch.def.topY, false);
      }
    }

    if (catchY !== null) {
      Matter.Body.setPosition(g.body, { x, y: catchY - GARY.radius });
      Matter.Body.setVelocity(g.body, { x: g.body.velocity.x, y: 0 });
      g.lastGroundAt = now;
      if (isIceDeck) g.lastIceAt = now;
      else g.lastSolidAt = now;
    }
  }

  /** Swap Gary's walking body for a ragdoll, launched according to how he died. */
  private spawnRagdoll(now: number) {
    const g = this.gary;
    const f = g.deathFacing >= 0 ? 1 : -1;
    const kind = g.deathKind;
    // Pelvis sits a little above the centre of his walking circle (see SKELETON).
    const spawn: RagdollSpawn = { x: g.x, y: g.y - 8, angle: 0, facing: f, vel: { ...g.body.velocity }, spin: 0, kind, now };
    const pose: Partial<Pose> = {};
    let lost: LostItem | null = null;
    let settle: ((rd: Ragdoll) => void) | undefined;

    const launch = DEATHS[kind];
    if (launch) {
      ({ lost, settle } = launch({ g, facing: f, killerAt: this.killerAt, level: this.level, spawn, pose }));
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
    this.ragdoll = rd;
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

  private impactCause(now: number): [string, DeathKind] {
    const g = this.gary;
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
    const g = this.gary;
    const now = this.now;
    for (const pair of pairs) {
      const a = pair.bodyA.parent ?? pair.bodyA;
      const b = pair.bodyB.parent ?? pair.bodyB;
      if (started && this.ragdoll && (a.label === 'ragdoll') !== (b.label === 'ragdoll')) {
        this.ragdollHit(pair, a.label === 'ragdoll' ? a : b, now);
        continue;
      }
      let other: Matter.Body | null = null;
      if (a === g.body) other = b;
      else if (b === g.body) other = a;

      if (other) {
        // Grounded if any contact point is under him.
        const col = pair.collision as unknown as { supports: Matter.Vector[]; supportCount?: number };
        const n = col.supportCount ?? col.supports.length;
        for (let i = 0; i < n; i++) {
          const s = col.supports[i];
          if (s && s.y > g.y + GARY.radius * 0.35) {
            g.lastGroundAt = now;
            if (other.label === 'ice' && this.terrain.isIceAt(g.x)) g.lastIceAt = now;
            else if (
              other.label === 'pillar' ||
              other.label === 'platform' ||
              other.label === 'movingPlatform' ||
              other.label === 'crumbleBridge' ||
              other.label === 'bridge' ||
              other.label === 'cornice' ||
              other.label === 'fallingTree' ||
              other.label === 'rotatingSlab' ||
              other.label === 'sunPendulum' ||
              (other.label === 'ground' && !this.terrain.isIceAt(g.x))
            ) {
              g.lastSolidAt = now;
            }
          }
        }
        resolveGaryPillarContact(this.synCtx, other, now, started);
        this.hazardFor(other)?.touchGary?.(other, started);
        continue;
      }

      if (!started) continue;
      // What each hazard does when it hits something: boulders smash, spook bears, thump when they land...
      if (this.hazardFor(a)?.contact?.(a, b)) continue;
      this.hazardFor(b)?.contact?.(b, a);
    }
  }

  private ragdollHit(pair: Matter.Pair, part: Matter.Body, now: number) {
    const rd = this.ragdoll!;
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
    if (this.coop) this.coopStats[actor].casts++;
    if (this.auditor && actor === this.auditor.config.guardianActor) {
      this.auditor.lastGuardianPower = kind;
    }
    this.audacity?.onPowerUsed(kind);
    if (this.peril.since !== null) {
      this.peril.helped = true;
      this.peril.helper = kind;
      this.peril.helperActor = actor;
    }
  }

  private onFaithSpent(cost: number, actor: PlayerSlot = 1) {
    if (this.coop) this.coopStats[actor].faithSpent += cost;
  }

  /**
   * Shrines: if Gary was in real danger, you intervened, and he lived, he
   * witnessed a miracle. He builds a shrine to whatever he thinks saved him,
   * and that shrine becomes the checkpoint.
   */
  private updatePeril(now: number) {
    const g = this.gary;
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
      if (this.peril.since === null) {
        // A power used just before the danger started counts too (you saw it coming).
        this.peril.since = now;
        this.peril.helped = now - this.lastPower.at < SHRINES.powerLeadMs;
        this.peril.helper = this.lastPower.kind;
        this.peril.helperActor = this.lastPower.actor;
        this.peril.clutch = false;
      }
      this.peril.last = now;
      this.peril.clutch = this.peril.clutch || inClutch;
    } else if (this.peril.since !== null && now - this.peril.last > SHRINES.calmMs && g.grounded(now)) {
      if (this.peril.helped && this.peril.last - this.peril.since > SHRINES.minPerilMs) {
        this.pendingShrine = {
          until: now + SHRINES.buildWindowMs,
          helper: this.peril.helper,
          clutch: this.peril.clutch,
          actor: this.peril.helperActor,
        };
      }
      this.peril.since = null;
      this.peril.helped = false;
      this.peril.clutch = false;
    }

    if (this.pendingShrine) {
      if (now > this.pendingShrine.until) this.pendingShrine = null;
      else if (this.onNaturalGround(now)) {
        const pending = this.pendingShrine;
        this.pendingShrine = null;
        this.buildShrine(now, pending.helper, pending.clutch, pending.actor);
      }
    }
  }

  private onNaturalGround(now: number) {
    const g = this.gary;
    if (!g.grounded(now) || g.inWater) return false;
    const ground = this.terrain.heightAt(g.x);
    if (Math.abs(g.y + GARY.radius - ground) > 10) return false;
    const plantX = g.x + SHRINE_PLANT_OFFSET_X;
    return !this.hazards.some((h) => h.coversGround?.(g.x) || h.coversGround?.(plantX));
  }

  private buildShrine(now: number, helper: PowerKind, clutch = false, actor: PlayerSlot = 1) {
    if (this.won) return;
    const g = this.gary;
    this.miracles++;
    this.devotionStreak++;
    this.bestDevotionStreak = Math.max(this.bestDevotionStreak, this.devotionStreak);
    this.powers.costScale = this.devotionTier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
    const tier = this.devotionTier as 1 | 2 | 3;
    this.events.push({ type: 'devotion', streak: this.devotionStreak, tier, x: g.x, y: g.y });
    const clutchApplied = clutch && applyClutchBonus(this.synCtx, now, actor);
    g.target = null;
    if (this.mode === 'sprint') {
      // In-stride miracle: keep moving, boost Zeal and grant a brief surge.
      if (g.state !== 'wander') g.setState('wander', now);
      this.gary.boostZeal(SPRINT.miracleZealBoost);
      this.peakZeal = Math.max(this.peakZeal, this.gary.zeal);
      g.miracleSurgeUntil = now + SPRINT.miracleSurgeMs;
    }
    if (this.shrines.some((s) => Math.abs(s.x - g.x) < SHRINES.spacing)) {
      // Thank the nearby shrine on the move. Only a new shrine calls for a prayer.
      if (this.mode !== 'sprint') g.setState('wander', now);
      g.say(g.line(LINES.miracleAgain), 1800, 'miracleAgain');
      this.message('Gary gives thanks to the shrine nearby.');
      return;
    }
    if (this.mode !== 'sprint') {
      g.setState('pray', now);
    }
    g.say(g.line(LINES.miracle), 1800, 'miracle');
    if (clutchApplied) g.say(g.line(LINES.clutch), 1600, 'thanks');
    // He names it after whatever he thinks saved him, and gives each shrine its own name if he can.
    const names = SHRINE_NAMES[helper];
    const fresh = names.filter((n) => !this.shrines.some((s) => s.to === n));
    const to = pickLine(fresh.length ? fresh : names, this.chatter);
    const sx = g.x + SHRINE_PLANT_OFFSET_X;
    const y = this.terrain.heightAt(sx);
    this.shrines.push({ x: sx, y, to, power: helper, tier: this.devotionTier });
    if (this.coop) this.coopStats[actor].saves++;
    this.powers.bless();
    const save =
      !this.modifiers.ironGary &&
      g.x > this.checkpoint.x &&
      !this.directors.some((d) => d.unsafeCheckpoint?.(g.x));
    if (save) this.checkpoint = { x: g.x, y: this.terrain.heightAt(g.x) - GARY.radius - 4 };
    this.events.push({
      type: 'shrine',
      x: sx,
      y,
      to,
      power: helper,
      tier,
      ...(this.mode === 'sprint' ? { inStride: true } : {}),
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
      ...(this.level.audacity ? audacity.voids : []),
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
    if (this.auditor) {
      this.auditor.spawnGraceUntil = now + AUDITOR_SHIFT.spawnGraceMs;
      this.auditor.lureSign = null;
      this.auditor.form27BJammed = null;
    }
    this.coopPowerContacts[1] = -1e9;
    this.coopPowerContacts[2] = -1e9;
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

  private recordSprintSplits(now: number) {
    const g = this.gary;
    while (this.nextSplitIndex < this.sprintSplits.length) {
      const split = this.sprintSplits[this.nextSplitIndex];
      if (g.x < split.x) break;
      const index = this.nextSplitIndex++;
      const elapsedMs = Math.round(now);
      const prevMs = this.sprintSplitTimes[index - 1] ?? 0;
      const segmentMs = elapsedMs - prevMs;
      this.sprintSplitTimes.push(elapsedMs);
      this.sprintSegmentTimes.push(segmentMs);
      this.events.push({ type: 'sprintSplit', index, label: split.label, elapsedMs, segmentMs });
    }
  }

  private recordGhostSample(now: number, force = false) {
    if (!force && now - this.lastGhostSampleAt + 1e-6 < SPRINT.ghostSampleMs) return;
    const g = this.gary;
    const sample: GhostSample = [Math.round(now), Math.round(g.x), Math.round(g.y)];
    const prev = this.ghostSamples[this.ghostSamples.length - 1];
    if (prev && prev[0] === sample[0]) {
      this.ghostSamples[this.ghostSamples.length - 1] = sample;
      return;
    }
    const max = Math.max(2, Math.floor(SPRINT.ghostMaxSamples));
    if (this.ghostSamples.length >= max) {
      // Preserve the initial t=0 breadcrumb and let the final winning sample replace the tail.
      if (force) this.ghostSamples[this.ghostSamples.length - 1] = sample;
      return;
    }
    this.ghostSamples.push(sample);
    if (!force) this.lastGhostSampleAt = now;
  }

  private finishSprint(now: number) {
    const elapsedMs = Math.round(now);
    const lastSplitMs = this.sprintSplitTimes[this.sprintSplitTimes.length - 1] ?? 0;
    this.sprintSegmentTimes.push(elapsedMs - lastSplitMs);
    this.recordGhostSample(now, true);
  }

  private win(now: number) {
    this.won = true;
    this.wonAt = now;
    if (this.mode === 'sprint') {
      this.sprintWinTick = this.ticksRun;
      this.finishSprint(now);
    }
    this.summitGroundY = this.terrain.heightAt(this.level.summitX);
    // Clear any lingering pre-win hazard/peril state so danger lines and panic poses vanish cleanly on summit.
    this.gary.target = null;
    this.gary.panicking = false;
    this.gary.diving = false;
    this.pendingShrine = null;
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
    this.gary.setState('won', now);
    if (this.level.audacity) this.gary.say(this.gary.line(LINES.win), 1e9, 'win');
    else this.gary.say(this.gary.line(LINES.summitArrival), SUMMIT.autoJumpMs * 0.7, 'win');
    // Free, zero-risk victory sandbox: all powers stay available at zero Faith cost during the climax.
    this.powers.enabled = true;
    this.powers.energy = this.powers.energyCap;
    this.powers.costScale = 0;
    this.events.push({ type: 'win', seconds: Math.round(now / 1000) });
    if (this.auditor && !this.auditor.roundEnded) {
      this.auditor.roundEnded = true;
      this.auditor.roundEndReason = 'goal';
      this.auditor.roundEndedAt = now;
      this.auditor.bestX = Math.max(this.auditor.bestX, this.auditor.goalX);
      this.events.push({ type: 'auditorRoundEnd', round: this.auditor.config.round, reason: 'goal' });
    }
  }

  /** True once the playable summit climax should hand off to the summary overlay. */
  get summitReadyForSummary(): boolean {
    if (!this.won || this.wonAt === null) return false;
    const climaxMs = this.level.audacity ? AUDACITY.finaleClimaxMs : SUMMIT.climaxMs;
    const postBoopMs = this.level.audacity ? AUDACITY.finalePostBoopMs : SUMMIT.postBoopMs;
    const maxClimaxMs = this.level.audacity ? AUDACITY.finaleMaxClimaxMs : SUMMIT.maxClimaxMs;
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
