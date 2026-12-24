import Matter from 'matter-js';
import { BOULDERS, CHALLENGE, ENERGY, FEATHER, GARY, POND, POWERS, PX_PER_METRE, RAGDOLL, SHRINES, SKILL, SNOWBALL, SPRINT, SYNERGY, TICK_MS, WIND } from './config';
import { buildLevel, resolveSprintSplits, type GameMode, type LevelDef, type Pt, type SprintSplitDef } from './level';
import { Terrain } from './terrain';
import { Gary, type DeathKind, type SpeechCue } from './gary';
import {
  Bear,
  Chasm,
  Goat,
  GrowingSnowball,
  HAZARD_TYPES,
  RollingBoulder,
  skyRock,
  type Ctx,
  type Hazard,
  type HazardKind,
  type LostItem,
  type RagdollLaunch,
  type Spawner,
} from './hazards';
import { DEFAULT_LOADOUT, GodPowers, type NimbusPad, type Pillar, type PowerKind } from './powers';
import { Ragdoll, Souvenir, type Pose, type RagdollSpawn } from './ragdoll';
import { CAUSES, LINES, SHRINE_NAMES, pickLine } from './lines';

export interface Modifiers {
  ironGary?: boolean;
  extraDumb?: boolean;
  clumsyGod?: boolean;
}

export interface SimDebugFlags {
  /** Gary cannot die (still bounces/reacts so hazards & terrain can be inspected). */
  invincible: boolean;
  /** Faith never decreases when casting powers (still clamps to ENERGY.max). */
  infiniteFaith: boolean;
  /** Gary ignores hazard lures and keeps walking uphill uninterrupted. */
  ignoreLures: boolean;
}

export interface Shrine {
  x: number;
  y: number;
  /** Who he built it to (his name for whatever saved him). */
  to: string;
  /** Which power actually saved him. */
  power: PowerKind;
  /** Devotion tier when this shrine was planted (2+ gilds the shrine). */
  tier?: 0 | 1 | 2 | 3;
}

export interface Grave {
  x: number;
  y: number;
  kind: DeathKind;
}

export type { SpeechCue } from './gary';
export type { GameMode } from './level';

/** Compact ghost breadcrumb: [elapsedMs, x, y] rounded to integers. */
export type GhostSample = readonly [number, number, number];

export type SynergyKind =
  | 'bullseye'
  | 'lightningRod'
  | 'beeSabotage'
  | 'ricochet'
  | 'pondSplash'
  | 'skyPunt'
  | 'superBoing'
  | 'staticCushion'
  | 'corkPop';

/** Things that happened this tick, for the renderer, HUD and audio. */
export type SimEvent =
  | { type: 'death'; cause: string; kind: DeathKind; x: number; y: number }
  | { type: 'respawn'; x: number; y: number }
  | { type: 'shrine'; x: number; y: number; to: string; power: PowerKind; inStride?: boolean; tier?: 1 | 2 | 3 }
  | { type: 'gust'; x: number; y: number; dx: number; dy: number; strength: number }
  | { type: 'pillar'; x: number; y: number }
  | { type: 'boulderLanded'; x: number; y: number; god: boolean }
  | { type: 'message'; text: string; ms: number }
  | { type: 'denied' }
  | { type: 'win'; seconds: number }
  /** A ragdoll part hit something hard. `speed` is the closing speed in px/step. */
  | { type: 'thud'; x: number; y: number; speed: number; head: boolean }
  /** A lightning bolt from a storm cloud hit (x, y): Gary, or something taller next to him. */
  | { type: 'lightning'; x: number; y: number; hitGary: boolean }
  /** The corpse vanishes in a puff when Gary respawns. */
  | { type: 'poof'; x: number; y: number }
  /** A boulder broke up: smashed by one from the sky, or crumbled after lying around. */
  | { type: 'boulderSmash'; x: number; y: number; r: number }
  /** A mountain goat headbutted Gary or bonked itself dizzy on a pillar/boulder. */
  | { type: 'goatHit'; x: number; y: number; kind: 'butt' | 'bonk' }
  /** A beehive burst into an angry swarm or the swarm was scattered by wind. */
  | { type: 'beeSwarm'; x: number; y: number; kind: 'burst' | 'scatter' }
  /** A hanging beehive was knocked down early by a boulder. */
  | { type: 'hiveKnock'; x: number; y: number }
  /** A hazard changed state in a way that triggers a one-shot audio/visual cue. */
  | { type: 'hazardCue'; kind: 'bearSpook' | 'goatWindup' | 'goatDaze' | 'stormScatter'; x: number; y: number }
  /** A god power entered a lifecycle phase (sky rock summon windup, pillar sinking). */
  | { type: 'powerCue'; kind: 'boulderSummon' | 'pillarSink'; x: number; y: number }
  /** Gary transitioned state or triggered a physical cue (notice, obsess, dazed, hop, souvenir pop). */
  | {
      type: 'garyCue';
      kind: 'notice' | 'obsess' | 'dazed' | 'hop' | 'souvenir';
      x: number;
      y: number;
      hazard?: HazardKind;
      fast?: boolean;
    }
  /** Gary spoke a speech-bubble line with a stable semantic cue so audio never parses text strings. */
  | { type: 'garySpeak'; text: string; ms: number; cue: SpeechCue; x: number; y: number }
  /** Periodic alpine crosswind transitioned into a full gust. */
  | { type: 'windGust'; dir: -1 | 1 }
  /** Gary caught a fast fall with an upward gust and landed softly (both modes). */
  | { type: 'featherLanding'; x: number; y: number }
  /** Sunset Sprint tailwind gust boosted Gary forward and added Zeal. */
  | { type: 'tailwind'; x: number; y: number }
  /** Sunset Sprint Zeal crossed upward past a milestone tier. */
  | { type: 'zealTier'; tier: 1 | 2; x: number; y: number }
  /** Official Sunset Sprint death beat finished: the run should restart cleanly at 0:00.00. */
  | { type: 'sprintReset' }
  /** Gary crossed a Sunset Sprint split gate for the first time this attempt. */
  | { type: 'sprintSplit'; index: number; label: string; elapsedMs: number; segmentMs: number }
  /** A creative cross-power or hazard-on-hazard combo paid out bonus Faith. */
  | { type: 'synergy'; kind: SynergyKind; x: number; y: number; refund: number }
  /** A last-second rescue paid bonus Faith, Hyped speed, and (in Sprint) Zeal. */
  | { type: 'clutchSave'; x: number; y: number; refund: number }
  /** A deathless miracle extended the Devotion Streak to a new tier. */
  | { type: 'devotion'; streak: number; tier: 1 | 2 | 3; x: number; y: number }
  /** A death reset the Devotion Streak. */
  | { type: 'devotionLost'; previousStreak: number }
  /** A shallow forward gust started or chained an Ice Surf glide. */
  | { type: 'iceSurf'; x: number; y: number }
  /** A counter-gust or safe Earth pillar backstop cleanly ended an Ice Surf. */
  | { type: 'surfBrake'; x: number; y: number }
  /** A Nimbus Cloud cushion was conjured at (x, y). */
  | { type: 'nimbusSpawn'; x: number; y: number }
  /** Gary, a rock, a snowball, or a creature bounced on a Nimbus Cloud. */
  | { type: 'nimbusBounce'; x: number; y: number; kind: 'gary' | 'boulder' | 'snowball' | 'creature'; electrified?: boolean }
  /** A forward gust shortly after a Nimbus bounce triggered an Alley-Oop surge. */
  | { type: 'alleyOop'; x: number; y: number }
  /** A Growing Snowball broke into snow dust. */
  | { type: 'snowballSmash'; x: number; y: number; r: number }
  /** A small non-lethal snowball playfully bonked Gary. */
  | { type: 'snowballBonk'; x: number; y: number }
  /** A Hot-Spring Geyser entered its bubbling rumble telegraph. */
  | { type: 'geyserRumble'; x: number; y: number }
  /** A Hot-Spring Geyser erupted skyward. */
  | { type: 'geyserErupt'; x: number; y: number };

export interface WindState {
  phase: 'calm' | 'telegraph' | 'blow';
  dir: -1 | 1;
  strength: number;
  sheltered: boolean;
}

/** Horizontal offset from Gary's standing spot to where his shrine is planted. */
const SHRINE_PLANT_OFFSET_X = 30;

/** How Gary's ragdoll flies for each way a hazard can kill him (falls are handled in spawnRagdoll). */
const DEATHS: Partial<Record<DeathKind, RagdollLaunch>> = Object.assign({}, ...HAZARD_TYPES.map((t) => t.deaths ?? {}));

export interface SimOptions {
  /** Registered level id (defaults to DEFAULT_LEVEL_ID). Ignored if `level` is passed directly. */
  levelId?: string;
  /** Custom level definition (useful for tests or procedural climbs). */
  level?: LevelDef;
  /** Power loadout for this climb (defaults to the level's defaultLoadout, then DEFAULT_LOADOUT). */
  loadout?: readonly PowerKind[];
  startX?: number;
  seed?: number;
  modifiers?: Modifiers;
  /** Game mode (defaults to casual stroll). Sunset Sprint uses a fixed canonical seed per mountain. */
  mode?: GameMode;
}

/**
 * The whole game, minus how it looks. Fixed 60 Hz ticks, deterministic apart from
 * boulder spawn randomness. Nothing in here may import three.js or touch the DOM.
 */
export class Sim implements Ctx {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly level: LevelDef;
  readonly terrain: Terrain;
  readonly gary: Gary;
  readonly powers: GodPowers;
  readonly loadout: readonly PowerKind[];
  readonly mode: GameMode;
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
  message_ = { text: '', until: 0 };
  /** Events since the last drain. */
  events: SimEvent[] = [];
  /** Current alpine crosswind phase and shelter state (updated every tick deterministically). */
  readonly wind: WindState = { phase: 'calm', dir: -1, strength: 0, sheltered: false };

  private respawnAt: number | null = null;
  /** Exact sim timestamp (ms) when Gary died in a one-life (Iron Gary) run, freezing the displayed clock until reset. */
  private deadAt: number | null = null;
  private peril = { since: null as number | null, last: -1e9, helped: false, helper: 'earth' as PowerKind, clutch: false };
  private lastPower = { at: -1e9, kind: 'earth' as PowerKind };
  private pendingShrine: { until: number; helper: PowerKind; clutch: boolean } | null = null;
  private lastClutchAt = -1e9;
  private lastSurfCalloutAt = -1e9;
  /** Where the thing that killed him was (to throw the ragdoll away from it). */
  private killerAt: Pt | null = null;
  private lastTailwindZealAt = -1e9;
  private nextSplitIndex = 0;
  private lastGhostSampleAt = 0;
  /** What to do once the current physics step is done (see Ctx.afterStep). */
  private afterStepQueue: (() => void)[] = [];
  /** Where each moving body was just before the latest physics step (see poseBetweenTicks). */
  private previousPose = new WeakMap<Matter.Body, { x: number; y: number; angle: number }>();

  /** Random numbers for everything in the sim, from a seed (pass one to get the exact same run every time). */
  readonly random: () => number;
  /**
   * Random numbers for what Gary says, from the same seed but a separate stream, so picking a line never
   * shifts the gameplay's random numbers (where boulders come from and so on).
   */
  chatter: () => number;

  constructor(opts: SimOptions = {}) {
    this.modifiers = { ...opts.modifiers };
    this.mode = opts.mode ?? 'casual';
    this.level = opts.level ?? buildLevel(opts.levelId);
    this.sprintSplits = this.mode === 'sprint' ? resolveSprintSplits(this.level) : [];
    const seed = opts.seed ?? (this.mode === 'sprint' ? this.level.sprint?.seed ?? 1337 : Math.floor(Math.random() * 2 ** 32));
    this.seed = seed;
    this.random = mulberry32(seed);
    this.chatter = mulberry32(seed ^ 0x2c1b3c6d);
    // Extra constraint iterations keep the ragdoll's joints from stretching.
    this.engine = Matter.Engine.create({ positionIterations: 8, velocityIterations: 6, constraintIterations: 4 });
    this.engine.gravity.y = 1;
    this.world = this.engine.world;

    const requestedLoadout = opts.loadout ?? this.level.defaultLoadout ?? DEFAULT_LOADOUT;
    this.terrain = new Terrain(this.world, this.level.surface, this.level.iceZones);
    this.checkpoint = { ...this.level.start };
    this.gary = new Gary(this.world, this, this.level.start.x, this.level.start.y);

    for (const type of HAZARD_TYPES) this.hazards.push(...(type.fromLevel?.(this, this.level) ?? []));
    for (const type of HAZARD_TYPES) this.spawners.push(...(type.spawnersFromLevel?.(this, this.level) ?? []));

    this.powers = new GodPowers(this.world, this, this.terrain, {
      onUse: (kind) => this.onPowerUsed(kind),
      onGust: (x, y, dx, dy, s) => this.applyGust(x, y, dx, dy, s),
      onBoulder: (x, y) => this.addHazard(skyRock(this, x, y)),
      onBoulderSummon: (x, y) => this.events.push({ type: 'powerCue', kind: 'boulderSummon', x, y }),
      denied: () => this.events.push({ type: 'denied' }),
      onPillarRise: (x, y) => this.events.push({ type: 'pillar', x, y }),
      onPillarSink: (x, y) => this.events.push({ type: 'powerCue', kind: 'pillarSink', x, y }),
      onNimbusSpawn: (x, y) => this.events.push({ type: 'nimbusSpawn', x, y }),
    }, requestedLoadout);
    this.loadout = this.powers.loadout;

    Matter.Events.on(this.engine, 'collisionStart', (e) => this.onCollide(e.pairs, true));
    Matter.Events.on(this.engine, 'collisionActive', (e) => this.onCollide(e.pairs, false));

    if (opts.startX) {
      const x = opts.startX;
      const y = this.terrain.heightAt(x) - GARY.radius - 4;
      if (!this.modifiers.ironGary) this.checkpoint = { x, y };
      this.gary.respawn(x, y, this.now);
      for (const h of this.hazards) if (h.lurePoint().x < x - 100) h.passed = true;
      while (this.nextSplitIndex < this.sprintSplits.length && this.sprintSplits[this.nextSplitIndex].x <= x) {
        this.nextSplitIndex++;
      }
    }
    this.message('Gary wants to touch the sun. Keep him alive on the way up.', 4000);
    if (this.mode === 'sprint') this.recordGhostSample(0, true);
  }

  /** Completed Sunset Sprint segments, including the final summit leg once the run is won. */
  completedSprintSegments(): number[] {
    return [...this.sprintSegmentTimes];
  }

  /** Practical Sunset Sprint mode with checkpoints (Iron Gary off). */
  get sprintPractice(): boolean {
    return this.mode === 'sprint' && !this.modifiers.ironGary;
  }

  /** Un-modified Official (One Life) Sunset Sprint run eligible for Medals and Official Sprint PBs. */
  get officialSprint(): boolean {
    return this.mode === 'sprint' && !this.sprintPractice && !this.modifiers.extraDumb && !this.modifiers.clumsyGod;
  }

  /** Elapsed run clock in ms: freezes the instant Gary wins, or dies in a one-life (Iron Gary) run. */
  get runTimeMs(): number {
    if (this.wonAt !== null) return this.wonAt;
    if (this.deadAt !== null) return this.deadAt;
    return this.now;
  }

  /** Devotion Streak tier capped at Divine Flow (3). */
  get devotionTier(): 0 | 1 | 2 | 3 {
    return Math.min(3, this.devotionStreak) as 0 | 1 | 2 | 3;
  }

  get zeal(): number {
    return this.gary.zeal;
  }

  /** What the camera should follow: Gary, or what's left of him. */
  get focus(): Pt {
    return this.ragdoll ? this.ragdoll.pelvis : { x: this.gary.x, y: this.gary.y };
  }

  /** Sunset Sprint flow momentum, 0..1. */
  boostZeal(amount: number) {
    if (this.mode !== 'sprint') return;
    this.gary.boostZeal(amount);
    this.peakZeal = Math.max(this.peakZeal, this.gary.zeal);
  }

  resetZeal() {
    this.gary.resetZeal();
  }

  /** Reset a fast-fall catch window to zero. */
  private clearFeather() {
    this.gary.featherReadyUntil = 0;
  }

  /** Trigger the one-shot Feather Landing when an armed catch lands or is arrested in mid-air. */
  private resolveFeather(now: number) {
    const g = this.gary;
    if (g.featherReadyUntil <= 0 || now > g.featherReadyUntil) return;
    this.clearFeather();
    this.featherLandings++;
    if (this.mode === 'sprint') this.boostZeal(FEATHER.zealBonus);
    this.emit({ type: 'featherLanding', x: g.x, y: g.y });
    if (g.alive && !g.target && g.state === 'wander' && now >= g.speech.until) {
      g.say(g.line(LINES.feather), 1200, 'thanks');
    }
  }

  private updateFeatherLanding(now: number) {
    const g = this.gary;
    if (g.featherReadyUntil <= 0) return;
    if (now > g.featherReadyUntil) {
      this.clearFeather();
      return;
    }
    if (g.grounded(now)) this.resolveFeather(now);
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

  // ------------------------------------------------------------------ Ctx

  killGary(cause: string, kind: DeathKind, force = false) {
    if (this.debug.invincible && !force) return;
    const g = this.gary;
    if (g.state === 'dead' || this.won) return;
    this.killerAt = g.target ? g.target.lurePoint() : null;
    g.kill(this.now, cause, kind);
    this.deaths++;
    if (cause.endsWith('(That was you.)')) this.friendlyFireDeaths++;
    if (this.modifiers.ironGary) this.deadAt = this.now;
    this.respawnAt = this.now + (this.mode === 'sprint' && this.modifiers.ironGary ? SPRINT.officialDeathMs : GARY.respawnMs);
    this.pendingShrine = null;
    this.peril.since = null;
    this.peril.helped = false;
    this.peril.clutch = false;
    this.events.push({ type: 'death', cause, kind, x: g.x, y: g.y });
    if (this.devotionStreak > 0) {
      const previousStreak = this.devotionStreak;
      this.devotionStreak = 0;
      this.powers.costScale = 1;
      this.events.push({ type: 'devotionLost', previousStreak });
    }
  }

  /** Move Gary cleanly onto the terrain (or a chosen y), reviving him if dead and resyncing hazard pass flags. */
  teleportGary(x: number, y?: number): void {
    const surface = this.terrain.surface;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const p of surface) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
    }
    const margin = GARY.radius;
    const tx = Math.max(minX + margin, Math.min(maxX - margin, x));
    const ty = y ?? this.terrain.heightAt(tx) - GARY.radius - 4;
    if (this.ragdoll) {
      this.ragdoll.destroy();
      this.ragdoll = null;
    }
    if (!Matter.Composite.allBodies(this.world).includes(this.gary.body)) {
      Matter.Composite.add(this.world, this.gary.body);
    }
    this.respawnAt = null;
    this.deadAt = null;
    this.pendingShrine = null;
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
    this.gary.teleportTo(tx, ty, this.now);
    for (const h of this.hazards) {
      if (h.removed) continue;
      const ahead = h.lurePoint().x >= tx - 120;
      h.passed = !ahead;
      if (ahead) h.ignoredUntil = 0;
    }
  }

  /** Build a miracle/shrine immediately (for testing checkpoint & shrine flows). */
  debugTriggerMiracle(helper?: PowerKind, clutch = false): void {
    this.buildShrine(this.now, helper ?? this.loadout[0] ?? 'gust', clutch);
  }

  /** Spawn a rolling boulder uphill of Gary, grounded on the terrain at roll speed. */
  debugSpawnBoulder(offsetX = 240): RollingBoulder {
    const x = this.gary.x + offsetX;
    const radius = Math.round((BOULDERS.minRadius + BOULDERS.maxRadius) / 2);
    const y = this.terrain.heightAt(x) - radius;
    const b = new RollingBoulder(this, x, y, radius, false);
    Matter.Body.setVelocity(b.body, { x: -BOULDERS.rollSpeed, y: 0 });
    this.addHazard(b);
    return b;
  }

  /** Electrify the nearest non-sinking pillar, or raise & electrify one 110 px ahead of Gary. */
  debugElectrifyNearestPillar(): boolean {
    const g = this.gary;
    let nearest: Pillar | undefined;
    let best = Infinity;
    for (const p of this.powers.pillars) {
      if (p.phase === 'sink') continue;
      const d = Math.abs(p.x - g.x);
      if (d < best) {
        best = d;
        nearest = p;
      }
    }
    if (!nearest) {
      const x = Math.min(this.terrain.surface[this.terrain.surface.length - 1].x - 1, g.x + 110);
      const baseY = this.terrain.heightAt(x);
      const prevEnergy = this.powers.energy;
      if (prevEnergy < POWERS.earth.cost) this.powers.energy = POWERS.earth.cost;
      this.powers.raiseEarth(x, baseY - Math.min(POWERS.earth.maxHeight, 180));
      if (prevEnergy < POWERS.earth.cost && !this.debug.infiniteFaith) this.powers.energy = prevEnergy;
      nearest = this.powers.pillars[this.powers.pillars.length - 1];
      if (!nearest) return false;
    }
    nearest.h = nearest.targetH;
    Matter.Body.setPosition(nearest.body, {
      x: nearest.x,
      y: nearest.baseY - nearest.h + nearest.fullH / 2 + 2,
    });
    return this.powers.electrifyPillar(nearest.body, SYNERGY.electrifiedMs) !== undefined;
  }

  /** Safely jump `sim.now` (for testing Sprint medals & sunset lighting) without leaving stale future timestamps. */
  debugSetClock(ms: number): void {
    const next = Math.max(0, ms);
    this.now = next;
    this.gary.resyncClock(next);
    this.powers.resyncClock(next);
    this.lastPower.at = -1e9;
    this.lastTailwindZealAt = -1e9;
    this.lastSurfCalloutAt = -1e9;
    this.lastGhostSampleAt = next;
    if (this.gary.alive) this.deadAt = null;
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
    this.pendingShrine = null;
    if (this.message_.until > next) this.message_.until = 0;
  }

  /** Instantly reach the summit and trigger the win celebration/medals path. */
  debugForceWin(): void {
    this.teleportGary(this.level.summitX + 20);
    if (!this.won) this.win(this.now);
  }

  /** Kill Gary with a chosen death kind even while Invincible is enabled (for ragdoll/grave/tip testing). */
  debugKill(kind: DeathKind): void {
    const pools: Record<DeathKind, readonly string[]> = {
      drowned: CAUSES.drowned,
      mauled: CAUSES.mauled,
      spiked: CAUSES.spikes,
      flattened: CAUSES.flattened,
      snowballed: CAUSES.snowballed,
      smitten: CAUSES.yours.smite,
      splat: CAUSES.fell,
      flung: CAUSES.yours.gust,
      zapped: CAUSES.zapped,
      stung: CAUSES.stung,
    };
    this.killGary(this.gary.line(pools[kind]), kind, true);
  }

  addHazard(h: Hazard) {
    this.hazards.push(h);
  }

  hazardFor(body: Matter.Body): Hazard | undefined {
    return this.hazards.find((h) => h.owns?.(body));
  }

  emit(event: SimEvent) {
    this.events.push(event);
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
    const now = this.now;
    const g = this.gary;

    // Impact check: velocity change caused by the last physics step.
    if (g.alive && !this.won && now > g.ignoreImpactUntil) {
      if (g.impactSinceLastTick() > GARY.lethalImpact) {
        const [cause, kind] = this.impactCause(now);
        this.killGary(cause, kind);
      }
    }

    g.beginTick();
    for (const h of this.hazards) h.update(now);
    for (const s of this.spawners) s.update(now);
    g.update(now, this.hazards);
    this.updateFeatherLanding(now);
    if (this.mode === 'sprint' && g.isSurfing(now)) {
      this.boostZeal(SKILL.surfZealPerSec * (TICK_MS / 1000));
    }
    if (this.mode === 'sprint') this.peakZeal = Math.max(this.peakZeal, g.zeal);
    this.hazards = this.hazards.filter((h) => !h.removed);

    this.updatePeril(now);
    this.powers.costScale = this.devotionTier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
    const faithRegenMult = 1 + (this.mode === 'sprint' ? this.gary.zeal * SPRINT.zealFaithBonus : 0);
    this.powers.update(now, this.shrines.length, faithRegenMult, this.devotionTier * SKILL.devotionRegenPerTier);

    if (this.respawnAt !== null && now >= this.respawnAt) {
      if (this.mode === 'sprint' && this.modifiers.ironGary) {
        this.respawnAt = null;
        this.events.push({ type: 'sprintReset' });
      } else {
        this.respawn(now);
      }
    }
    if (this.mode === 'sprint' && g.alive && !this.won) {
      this.recordSprintSplits(now);
      this.recordGhostSample(now);
    }
    if (!this.won && g.alive && g.x > this.level.summitX) this.win(now);
    if (g.alive) this.bestAlt = Math.max(this.bestAlt, this.altitude);

    g.applyDrive(now);
    for (const h of this.hazards) h.applyDrive?.();
    this.updateWind(now);
    this.updateNimbuses(now);
    g.endTick();
    this.ragdoll?.update(now, this.level.ponds);
    this.rememberPoses();
    Matter.Engine.update(this.engine, TICK_MS);
    const after = this.afterStepQueue;
    this.afterStepQueue = [];
    for (const fn of after) fn();

    // Deaths can happen inside the physics step (collisions), so the ragdoll
    // takes over after it, before anything gets rendered.
    if (!g.alive && !this.ragdoll && this.respawnAt !== null) this.spawnRagdoll(now);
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

  /** Deterministic periodic alpine crosswinds with Earth-pillar windbreak shelter. */
  private updateWind(now: number) {
    const g = this.gary;
    const zone = this.level.windZones?.find((z) => g.x >= z.x1 && g.x <= z.x2);
    if (!zone || !g.alive || this.won || g.inRespawnProtection(now)) {
      this.wind.phase = 'calm';
      this.wind.dir = zone?.dir ?? -1;
      this.wind.strength = 0;
      this.wind.sheltered = false;
      return;
    }

    const dir: -1 | 1 = zone.dir ?? -1;
    const calm = Math.max(0, WIND.calmMs);
    const tele = Math.max(0, WIND.telegraphMs);
    const blow = Math.max(1, WIND.blowMs);
    const period = calm + tele + blow;
    const t = period > 0 ? now % period : 0;

    let phase: WindState['phase'];
    let strength: number;
    if (t < calm) {
      phase = 'calm';
      strength = 0;
    } else if (t < calm + tele) {
      phase = 'telegraph';
      strength = tele > 0 ? 0.35 * ((t - calm) / tele) : 0.35;
    } else {
      phase = 'blow';
      const u = Math.min(1, Math.max(0, (t - calm - tele) / blow));
      // Smooth bell from 0.35 -> 1 -> 0 across the gust duration.
      const peak = 0.35;
      strength =
        u < peak
          ? 0.35 + 0.65 * Math.sin((u / peak) * (Math.PI / 2))
          : Math.cos(((u - peak) / (1 - peak)) * (Math.PI / 2));
    }

    const prevPhase = this.wind.phase;
    const sheltered = this.powers.pillars.some(
      (p) =>
        p.phase !== 'windup' &&
        p.h > 0 &&
        (p.x - g.x) * dir < 0 &&
        Math.abs(p.x - g.x) <= WIND.windbreakRange &&
        p.baseY - p.h < g.y,
    );

    this.wind.phase = phase;
    this.wind.dir = dir;
    this.wind.strength = strength;
    this.wind.sheltered = sheltered;

    if (phase === 'blow' && prevPhase !== 'blow') {
      this.events.push({ type: 'windGust', dir });
    }

    if (strength > 0) {
      if (!sheltered && WIND.garyForce > 0) {
        Matter.Body.applyForce(g.body, g.body.position, { x: dir * WIND.garyForce * strength, y: 0 });
      }
      if (WIND.boulderForce > 0) {
        for (const b of this.hazardsOf(RollingBoulder)) {
          if (b.removed) continue;
          const bx = b.body.position.x;
          if (bx >= zone.x1 && bx <= zone.x2) {
            Matter.Body.applyForce(b.body, b.body.position, { x: dir * WIND.boulderForce * strength, y: 0 });
          }
        }
        for (const sb of this.hazardsOf(GrowingSnowball)) {
          if (sb.removed) continue;
          const bx = sb.body.position.x;
          if (bx >= zone.x1 && bx <= zone.x2) {
            Matter.Body.applyForce(sb.body, sb.body.position, { x: dir * WIND.boulderForce * strength, y: 0 });
          }
        }
      }
    }
  }

  private rememberPoses() {
    for (const b of Matter.Composite.allBodies(this.world)) {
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
  poseBetweenTicks(body: Matter.Body, alpha: number) {
    const p = this.previousPose.get(body);
    const { x, y } = body.position;
    if (!p || alpha >= 1) return { x, y, angle: body.angle };
    return { x: p.x + (x - p.x) * alpha, y: p.y + (y - p.y) * alpha, angle: p.angle + (body.angle - p.angle) * alpha };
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
            else if (other.label === 'pillar' || (other.label === 'ground' && !this.terrain.isIceAt(g.x))) {
              g.lastSolidAt = now;
            }
          }
        }
        const safePillarStop =
          other.label === 'pillar' &&
          g.surfBrakeGraceUntil > now &&
          Math.abs(g.prevVel.x) > 2.2 &&
          this.powers.pillars.some((p) => p.body === other);
        if (safePillarStop) {
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 250);
          Matter.Body.setVelocity(g.body, { x: 0, y: Math.min(0, g.body.velocity.y) });
          g.surfingUntil = 0;
          g.surfBrakeGraceUntil = 0;
          this.emit({ type: 'surfBrake', x: g.x, y: g.y });
        } else if (other.label === 'pillar' && this.powers.isElectrifiedPillar(other, now) && this.powers.canShockGary(other, now)) {
          this.powers.markGaryShocked(other, now);
          const away = Math.sign(g.x - other.position.x) || 1;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 400);
          Matter.Body.setVelocity(g.body, { x: away * SYNERGY.pillarShockBounceX, y: -SYNERGY.pillarShockBounceY });
          g.daze(now, false);
          if (now >= g.speech.until) g.say(g.line(LINES.startled), 1200, 'startled');
        } else if (other.label === 'pillar' && this.powers.isRisingPillar(other)) {
          g.ignoreImpactUntil = now + POWERS.earth.liftGraceMs;
          g.lastGodTouchAt = now;
          g.lastGodTouchKind = 'earth';
          g.react('earth', now);
        }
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

  private applyGust(x: number, y: number, dx: number, dy: number, s: number) {
    const now = this.now;
    if (this.modifiers.clumsyGod) s *= CHALLENGE.gustFactor;
    const radius = POWERS.gust.radius;
    const g = this.gary;
    const garyMass = g.body.mass;
    const preVy = g.body.velocity.y;
    const wasAirborne = !g.grounded(now) && !g.inWater;
    const wasOnIce = g.onIce || now - g.lastIceAt < 180;
    const wasSurfing = g.isSurfing(now);
    const featherCatch = wasAirborne && preVy >= FEATHER.minFallSpeed && -dy >= FEATHER.minUpDot;
    this.events.push({ type: 'gust', x, y, dx, dy, strength: s });
    for (const body of Matter.Composite.allBodies(this.world)) {
      if (body.isStatic) continue;
      const d = Math.hypot(x - body.position.x, y - body.position.y);
      if (d > radius) continue;
      const falloff = 1 - (0.5 * d) / radius;
      // Heavy things move less (some hazards, like boulders, take extra push: see Hazard.gustPush).
      const hazard = this.hazardFor(body);
      const massFactor = Math.min(1, Math.sqrt(garyMass / body.mass) * (hazard?.gustPush ?? 1));
      const dv = s * falloff * massFactor;
      const v = body.velocity;
      Matter.Body.setVelocity(body, { x: v.x + dx * dv, y: v.y + dy * dv });
      if (body === g.body) {
        const counterBrake = wasOnIce && dx < -0.3 && wasSurfing;
        g.ignoreImpactUntil = now + POWERS.gust.impactGraceMs;
        g.waterGraceUntil = now + POND.gustGraceMs;
        g.lastGodTouchAt = now;
        g.lastGodTouchKind = 'gust';
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
        const surfStart =
          wasOnIce &&
          dx >= SKILL.surfMinDx &&
          Math.abs(dy) <= SKILL.surfMaxAbsDy &&
          dv >= SKILL.surfMinDv &&
          g.state !== 'dazed' &&
          g.state !== 'dead';
        if (surfStart) {
          if (g.body.velocity.x > SKILL.surfMaxSpeed) {
            Matter.Body.setVelocity(g.body, { x: SKILL.surfMaxSpeed, y: g.body.velocity.y });
          }
          if (Math.abs(dy) <= 0.35) {
            g.lastIceAt = now;
            g.onIce = true;
            g.lastGroundAt = now;
          }
          g.surfingUntil = now + SKILL.surfDurationMs;
          g.surfBrakeGraceUntil = now + SKILL.surfDurationMs + 350;
          if (now - this.lastSurfCalloutAt >= SKILL.surfCalloutCooldownMs) {
            this.lastSurfCalloutAt = now;
            g.say(g.line(LINES.surf), 1400, 'babble');
            this.emit({ type: 'iceSurf', x: g.x, y: g.y });
          }
        }
        if (counterBrake) {
          g.surfingUntil = 0;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
          this.emit({ type: 'surfBrake', x: g.x, y: g.y });
        }
        if (featherCatch) {
          g.featherReadyUntil = now + FEATHER.graceMs;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + FEATHER.graceMs);
        }
        const alleyOop =
          now - g.lastNimbusBounceAt <= POWERS.nimbus.alleyOopWindowMs &&
          dx >= SPRINT.tailwindMinDx &&
          g.alive &&
          g.state !== 'dead';
        if (alleyOop) {
          g.lastNimbusBounceAt = -1e9;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + POWERS.nimbus.bounceGraceMs);
          Matter.Body.setVelocity(g.body, {
            x: g.body.velocity.x + POWERS.nimbus.alleyOopSurgeX,
            y: Math.min(g.body.velocity.y, -1.5),
          });
          if (this.mode === 'sprint') this.boostZeal(POWERS.nimbus.alleyOopZealBonus);
          this.emit({ type: 'alleyOop', x: g.x, y: g.y });
        }
        const tailwind = this.mode === 'sprint' && dx >= SPRINT.tailwindMinDx;
        const dazeThreshold = surfStart ? SKILL.surfDazeSpeed : tailwind ? SPRINT.tailwindDazeSpeed : GARY.gustDazeSpeed;
        let dazedByGust = false;
        if (!featherCatch && !alleyOop && dv > dazeThreshold) {
          dazedByGust = true;
          g.daze(now, dv > GARY.gustScrambleSpeed);
        }
        if (tailwind && !alleyOop && !dazedByGust && g.state !== 'dazed') {
          if (now - this.lastTailwindZealAt >= POWERS.gust.cooldownMs) {
            this.lastTailwindZealAt = now;
            this.boostZeal(SPRINT.tailwindZealBonus);
            this.emit({ type: 'tailwind', x: g.x, y: g.y });
          }
        }
        if (g.featherReadyUntil > now && g.body.velocity.y < FEATHER.minFallSpeed * 0.5) this.resolveFeather(now);
        g.react('gust', now);
      }
      hazard?.gusted?.(now, s * falloff, dx, dy);
    }
    for (const h of this.hazards) h.gustAt?.(now, x, y, dx, dy, s);
  }

  /** One-way spring bounce + electrified cushion zaps for active Nimbus Clouds. */
  private updateNimbuses(now: number) {
    if (this.powers.nimbuses.length === 0) return;
    const cfg = POWERS.nimbus;
    const g = this.gary;

    for (const pad of this.powers.nimbuses) {
      if (pad.phase !== 'active') continue;
      const halfW = pad.width / 2;
      const halfH = pad.height / 2;
      const electrified = this.powers.isElectrifiedNimbus(pad, now);

      // 1) Gary landing/skimming onto the top of the cloud cushion.
      if (g.alive && !this.won) {
        const last = pad.bouncedAt.get(g.body) ?? -1e9;
        const withinX = Math.abs(g.x - pad.x) <= halfW + GARY.radius * 0.75;
        const feetY = g.y + GARY.radius;
        const onTopBand = feetY >= pad.y - halfH - 6 && g.y - GARY.radius <= pad.y + halfH;
        if (now - last >= cfg.bounceCooldownMs && withinX && onTopBand && g.body.velocity.y >= -1.2) {
          this.bounceGaryOnNimbus(pad, now, electrified);
        }
      }

      // 2) Rolling boulders & Sky Boulders hitting the cloud cushion (Sky Punt & Super Boing).
      for (const h of this.hazards) {
        if (h.removed) continue;
        if (h instanceof RollingBoulder) {
          const b = h.body;
          const last = pad.bouncedAt.get(b) ?? -1e9;
          if (now - last < cfg.bounceCooldownMs) continue;
          const withinX = Math.abs(b.position.x - pad.x) <= halfW + h.radius * 0.85;
          const onBand = b.position.y + h.radius >= pad.y - halfH - 8 && b.position.y - h.radius <= pad.y + halfH + 6;
          if (!withinX || !onBand || b.velocity.y < -2.5 || h.speed <= BOULDERS.restSpeed) continue;
          pad.bouncedAt.set(b, now);
          pad.lastBounceAt = now;
          const paid = pad.synergyPaidIds?.has(h.id) ?? false;
          if (h.godMade) {
            Matter.Body.setVelocity(b, { x: SYNERGY.superBoingVx, y: -SYNERGY.superBoingVy });
            this.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'boulder', electrified });
            if (!paid) {
              (pad.synergyPaidIds ??= new Set()).add(h.id);
              const refund = this.powers.refund(SYNERGY.superBoingRefund);
              this.emit({ type: 'synergy', kind: 'superBoing', x: pad.x, y: pad.y, refund });
              this.message(`Super Boing! +${refund} Faith`);
            }
          } else {
            const dir = b.velocity.x >= 0.5 ? 1 : -1;
            Matter.Body.setVelocity(b, { x: dir * SYNERGY.skyPuntVx, y: -SYNERGY.skyPuntVy });
            this.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'boulder', electrified });
            if (!paid) {
              (pad.synergyPaidIds ??= new Set()).add(h.id);
              const refund = this.powers.refund(SYNERGY.skyPuntRefund);
              this.emit({ type: 'synergy', kind: 'skyPunt', x: pad.x, y: pad.y, refund });
              this.message(`Sky Punt! +${refund} Faith`);
            }
          }
        } else if (h instanceof GrowingSnowball) {
          const b = h.body;
          const last = pad.bouncedAt.get(b) ?? -1e9;
          if (now - last < cfg.bounceCooldownMs) continue;
          const withinX = Math.abs(b.position.x - pad.x) <= halfW + h.radius * 0.85;
          const onBand = b.position.y + h.radius >= pad.y - halfH - 8 && b.position.y - h.radius <= pad.y + halfH + 6;
          if (!withinX || !onBand || b.velocity.y < -2.5 || h.speed <= SNOWBALL.restSpeed) continue;
          pad.bouncedAt.set(b, now);
          pad.lastBounceAt = now;
          const dir = b.velocity.x >= 0.5 ? 1 : -1;
          Matter.Body.setVelocity(b, { x: dir * SYNERGY.skyPuntVx, y: -SYNERGY.skyPuntVy });
          this.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'snowball', electrified });
          if (!(pad.synergyPaidIds?.has(h.id) ?? false)) {
            (pad.synergyPaidIds ??= new Set()).add(h.id);
            const refund = this.powers.refund(SYNERGY.skyPuntRefund);
            this.emit({ type: 'synergy', kind: 'skyPunt', x: pad.x, y: pad.y, refund });
            this.message(`Sky Punt! +${refund} Faith`);
          }
        } else if (electrified && (h instanceof Bear || h instanceof Goat)) {
          if (pad.zappedIds?.has(h.id)) continue;
          const dist = Math.hypot(h.x - pad.x, h.body.position.y - pad.y);
          if (dist > SYNERGY.staticCushionZapRadius) continue;
          if (h instanceof Bear && !h.scared(now)) {
            (pad.zappedIds ??= new Set()).add(h.id);
            h.scare(now, pad.x);
            const refund = this.powers.refund(SYNERGY.staticCushionRefund);
            this.emit({ type: 'synergy', kind: 'staticCushion', x: h.x, y: h.body.position.y, refund });
            this.message(`Static Cushion! +${refund} Faith`);
          } else if (h instanceof Goat && !h.dazed(now)) {
            (pad.zappedIds ??= new Set()).add(h.id);
            h.daze(now, 'The electrified Nimbus zaps the goat dizzy!');
            const refund = this.powers.refund(SYNERGY.staticCushionRefund);
            this.emit({ type: 'synergy', kind: 'staticCushion', x: h.x, y: h.body.position.y, refund });
            this.message(`Static Cushion! +${refund} Faith`);
          }
        }
      }

      // 3) Creatures landing directly on a Nimbus get a springy bounce.
      for (const h of this.hazards) {
        if (h.removed || !(h instanceof Bear || h instanceof Goat)) continue;
        const b = h.body;
        const last = pad.bouncedAt.get(b) ?? -1e9;
        if (now - last < cfg.bounceCooldownMs * 2) continue;
        const withinX = Math.abs(b.position.x - pad.x) <= halfW + 24;
        const onBand = b.bounds.max.y >= pad.y - halfH - 4 && b.bounds.min.y <= pad.y + halfH;
        if (withinX && onBand && b.velocity.y > 1.5) {
          pad.bouncedAt.set(b, now);
          pad.lastBounceAt = now;
          Matter.Body.setVelocity(b, { x: b.velocity.x, y: -cfg.upVel * 0.8 });
          this.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'creature', electrified });
        }
      }
    }
  }

  private bounceGaryOnNimbus(pad: NimbusPad, now: number, electrified: boolean) {
    const g = this.gary;
    const cfg = POWERS.nimbus;
    const preVy = g.body.velocity.y;
    const preVx = g.body.velocity.x;
    const wasSurfing = g.isSurfing(now) || (g.surfingUntil > now && preVx > GARY.walkSpeed * 1.15);

    // Check Clutch Save BEFORE altering velocity: catching a lethal-speed fall or deep chasm drop!
    const chasmClutch = this.hazardsOf(Chasm).some(
      (ch) => g.x > ch.def.x1 && g.x < ch.def.x2 && g.y > ch.def.topY + SKILL.clutchChasmDrop,
    );
    const fallClutch =
      !g.grounded(now) &&
      !g.inWater &&
      preVy >= GARY.lethalImpact * SKILL.clutchFallFactor &&
      !(now - g.lastGodTouchAt < GARY.blameMs);
    if (chasmClutch || fallClutch) {
      if (this.peril.since === null) {
        this.peril.since = now - SHRINES.minPerilMs - 50;
      }
      this.peril.last = now;
      this.peril.helped = true;
      this.peril.helper = 'nimbus';
      // Award Clutch Save immediately on the catch and clear peril.clutch so buildShrine never double-pays.
      const paidNow = this.applyClutchBonus(now);
      this.peril.clutch = !paidNow;
      if (paidNow && g.alive && now >= g.speech.until) g.say(g.line(LINES.clutch), 1400, 'thanks');
    }

    pad.bouncedAt.set(g.body, now);
    pad.lastBounceAt = now;
    const nextVx = wasSurfing
      ? Math.max(preVx * cfg.surfLaunchMult, cfg.forwardBias + 3.0)
      : Math.max(preVx * 0.55, 0) + cfg.forwardBias;
    Matter.Body.setVelocity(g.body, { x: nextVx, y: -cfg.upVel });

    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + cfg.bounceGraceMs);
    g.waterGraceUntil = Math.max(g.waterGraceUntil, now + POND.gustGraceMs);
    g.lastGodTouchAt = now;
    g.lastGodTouchKind = 'nimbus';
    g.lastNimbusBounceAt = now;
    g.lastGroundAt = -1e9;
    g.lastIceAt = -1e9;
    g.onIce = false;
    g.surfingUntil = 0;
    this.clearFeather();

    this.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'gary', electrified });
    if (electrified) {
      g.daze(now, false);
      if (now >= g.speech.until) g.say(g.line(LINES.startled), 1200, 'startled');
    } else {
      g.react('nimbus', now);
    }
  }

  private onPowerUsed(kind: PowerKind) {
    this.lastPower = { at: this.now, kind };
    if (this.peril.since !== null) {
      this.peril.helped = true;
      this.peril.helper = kind;
    }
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
    const inPeril =
      g.target !== null ||
      g.engaging ||
      g.drown > SHRINES.drownLevel ||
      (!g.grounded(now) && !g.inWater && v.y > SHRINES.fallSpeed) ||
      this.hazards.some((h) => h.threatens?.(g) ?? false);
    const inClutch =
      this.hazards.some((h) => h.clutch?.(g) ?? false) ||
      g.drown >= SKILL.clutchDrownLevel ||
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
        this.buildShrine(now, pending.helper, pending.clutch);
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

  private applyClutchBonus(now: number): boolean {
    const g = this.gary;
    if (now - this.lastClutchAt < SKILL.clutchCooldownMs) return false;
    this.lastClutchAt = now;
    this.clutchSaves++;
    this.powers.energy = Math.min(ENERGY.max, this.powers.energy + SKILL.clutchFaithBonus);
    g.hypedUntil = now + SKILL.clutchHypedMs;
    if (this.mode === 'sprint') this.boostZeal(SKILL.clutchZealBonus);
    this.emit({ type: 'clutchSave', x: g.x, y: g.y, refund: SKILL.clutchFaithBonus });
    return true;
  }

  private buildShrine(now: number, helper: PowerKind, clutch = false) {
    const g = this.gary;
    this.miracles++;
    this.devotionStreak++;
    this.bestDevotionStreak = Math.max(this.bestDevotionStreak, this.devotionStreak);
    this.powers.costScale = this.devotionTier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
    const tier = this.devotionTier as 1 | 2 | 3;
    this.events.push({ type: 'devotion', streak: this.devotionStreak, tier, x: g.x, y: g.y });
    const clutchApplied = clutch && this.applyClutchBonus(now);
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
    this.powers.bless();
    const save = !this.modifiers.ironGary && g.x > this.checkpoint.x;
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
    this.powers.energy = ENERGY.max;
    for (const h of this.hazards) h.reset();
    this.hazards = this.hazards.filter((h) => !h.removed);
    for (const s of this.spawners) s.reset();
    for (const h of this.hazards) {
      if (h.lurePoint().x > this.checkpoint.x - 100) {
        h.passed = false;
        h.ignoredUntil = 0;
      }
    }
    // The grave goes where the body ended up, on the ground under it (he may have died in mid-air,
    // up on a pillar, or been swatted down the hill). It appears out of the poof.
    const rest = this.ragdoll ? this.ragdoll.pelvis : { x: this.gary.x, y: this.gary.y };
    this.graves.push({ x: rest.x, y: this.terrain.heightAt(rest.x), kind: this.gary.deathKind });
    if (this.ragdoll) {
      const p = this.ragdoll.pelvis;
      this.events.push({ type: 'poof', x: p.x, y: p.y });
      this.ragdoll.destroy();
      this.ragdoll = null;
      Matter.Composite.add(this.world, this.gary.body);
    }
    this.gary.respawn(this.checkpoint.x, this.checkpoint.y, now);
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
    this.events.push({ type: 'respawn', x: this.checkpoint.x, y: this.checkpoint.y });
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
    if (this.mode === 'sprint') this.finishSprint(now);
    this.gary.setState('won', now);
    this.gary.say(this.gary.line(LINES.win), 1e9, 'win');
    this.powers.enabled = false;
    this.events.push({ type: 'win', seconds: Math.round(now / 1000) });
  }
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
