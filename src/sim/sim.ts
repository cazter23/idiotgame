import Matter from 'matter-js';
import { CHALLENGE, ENERGY, GARY, POND, POWERS, PX_PER_METRE, RAGDOLL, SHRINES, TICK_MS } from './config';
import { buildLevel, type LevelDef, type Pt } from './level';
import { Terrain } from './terrain';
import { Gary, type DeathKind, type SpeechCue } from './gary';
import { HAZARD_TYPES, skyRock, type Ctx, type Hazard, type HazardKind, type LostItem, type RagdollLaunch, type Spawner } from './hazards';
import { GodPowers, type PowerKind } from './powers';
import { Ragdoll, Souvenir, type Pose, type RagdollSpawn } from './ragdoll';
import { CAUSES, LINES, SHRINE_NAMES, pickLine } from './lines';

export interface Modifiers {
  ironGary?: boolean;
  extraDumb?: boolean;
  clumsyGod?: boolean;
}

export interface Shrine {
  x: number;
  y: number;
  /** Who he built it to (his name for whatever saved him). */
  to: string;
  /** Which power actually saved him. */
  power: PowerKind;
}

export interface Grave {
  x: number;
  y: number;
  kind: DeathKind;
}

export type { SpeechCue } from './gary';

/** Things that happened this tick, for the renderer, HUD and audio. */
export type SimEvent =
  | { type: 'death'; cause: string; kind: DeathKind; x: number; y: number }
  | { type: 'respawn'; x: number; y: number }
  | { type: 'shrine'; x: number; y: number; to: string; power: PowerKind }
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
  | { type: 'garySpeak'; text: string; ms: number; cue: SpeechCue; x: number; y: number };

/** Horizontal offset from Gary's standing spot to where his shrine is planted. */
const SHRINE_PLANT_OFFSET_X = 30;

/** How Gary's ragdoll flies for each way a hazard can kill him (falls are handled in spawnRagdoll). */
const DEATHS: Partial<Record<DeathKind, RagdollLaunch>> = Object.assign({}, ...HAZARD_TYPES.map((t) => t.deaths ?? {}));

export interface SimOptions {
  /** Registered level id (defaults to DEFAULT_LEVEL_ID). Ignored if `level` is passed directly. */
  levelId?: string;
  /** Custom level definition (useful for tests or procedural climbs). */
  level?: LevelDef;
  startX?: number;
  seed?: number;
  modifiers?: Modifiers;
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
  bestAlt = 0;
  won = false;
  message_ = { text: '', until: 0 };
  /** Events since the last drain. */
  events: SimEvent[] = [];

  private respawnAt: number | null = null;
  private peril = { since: null as number | null, last: -1e9, helped: false, helper: 'earth' as PowerKind };
  private lastPower = { at: -1e9, kind: 'earth' as PowerKind };
  private pendingShrine: { until: number; helper: PowerKind } | null = null;
  /** Where the thing that killed him was (to throw the ragdoll away from it). */
  private killerAt: Pt | null = null;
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
    const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = mulberry32(seed);
    this.chatter = mulberry32(seed ^ 0x2c1b3c6d);
    // Extra constraint iterations keep the ragdoll's joints from stretching.
    this.engine = Matter.Engine.create({ positionIterations: 8, velocityIterations: 6, constraintIterations: 4 });
    this.engine.gravity.y = 1;
    this.world = this.engine.world;

    this.level = opts.level ?? buildLevel(opts.levelId);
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
    });

    Matter.Events.on(this.engine, 'collisionStart', (e) => this.onCollide(e.pairs, true));
    Matter.Events.on(this.engine, 'collisionActive', (e) => this.onCollide(e.pairs, false));

    if (opts.startX) {
      const x = opts.startX;
      const y = this.terrain.heightAt(x) - GARY.radius - 4;
      if (!this.modifiers.ironGary) this.checkpoint = { x, y };
      this.gary.respawn(x, y, this.now);
      for (const h of this.hazards) if (h.lurePoint().x < x - 100) h.passed = true;
    }
    this.message('Gary wants to touch the sun. Keep him alive on the way up.', 4000);
  }

  /** What the camera should follow: Gary, or what's left of him. */
  get focus(): Pt {
    return this.ragdoll ? this.ragdoll.pelvis : { x: this.gary.x, y: this.gary.y };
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

  killGary(cause: string, kind: DeathKind) {
    const g = this.gary;
    if (g.state === 'dead' || this.won) return;
    this.killerAt = g.target ? g.target.lurePoint() : null;
    g.kill(this.now, cause, kind);
    this.deaths++;
    if (cause.endsWith('(That was you.)')) this.friendlyFireDeaths++;
    this.respawnAt = this.now + GARY.respawnMs;
    this.pendingShrine = null;
    this.peril.since = null;
    this.events.push({ type: 'death', cause, kind, x: g.x, y: g.y });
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
    this.hazards = this.hazards.filter((h) => !h.removed);

    this.updatePeril(now);
    this.powers.update(now, this.shrines.length);

    if (this.respawnAt !== null && now >= this.respawnAt) this.respawn(now);
    if (!this.won && g.alive && g.x > this.level.summitX) this.win(now);
    if (g.alive) this.bestAlt = Math.max(this.bestAlt, this.altitude);

    g.applyDrive(now);
    for (const h of this.hazards) h.applyDrive?.();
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
        if (other.label === 'pillar' && this.powers.isRisingPillar(other)) {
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
    const garyMass = this.gary.body.mass;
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
      if (body === this.gary.body) {
        const g = this.gary;
        g.ignoreImpactUntil = now + POWERS.gust.impactGraceMs;
        g.waterGraceUntil = now + POND.gustGraceMs;
        g.lastGodTouchAt = now;
        g.lastGodTouchKind = 'gust';
        g.lastGroundAt = -1e9;
        g.lastIceAt = -1e9;
        g.onIce = false;
        if (dv > GARY.gustDazeSpeed) g.daze(now, dv > GARY.gustScrambleSpeed);
        g.react('gust', now);
      }
      hazard?.gusted?.(now, s * falloff, dx, dy);
    }
    for (const h of this.hazards) h.gustAt?.(now, x, y, dx, dy, s);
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
    if (inPeril) {
      if (this.peril.since === null) {
        // A power used just before the danger started counts too (you saw it coming).
        this.peril.since = now;
        this.peril.helped = now - this.lastPower.at < SHRINES.powerLeadMs;
        this.peril.helper = this.lastPower.kind;
      }
      this.peril.last = now;
    } else if (this.peril.since !== null && now - this.peril.last > SHRINES.calmMs && g.grounded(now)) {
      if (this.peril.helped && this.peril.last - this.peril.since > SHRINES.minPerilMs) {
        this.pendingShrine = { until: now + SHRINES.buildWindowMs, helper: this.peril.helper };
      }
      this.peril.since = null;
      this.peril.helped = false;
    }

    if (this.pendingShrine) {
      if (now > this.pendingShrine.until) this.pendingShrine = null;
      else if (this.onNaturalGround(now)) {
        this.buildShrine(now, this.pendingShrine.helper);
        this.pendingShrine = null;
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

  private buildShrine(now: number, helper: PowerKind) {
    const g = this.gary;
    this.miracles++;
    g.target = null;
    if (this.shrines.some((s) => Math.abs(s.x - g.x) < SHRINES.spacing)) {
      // Thank the nearby shrine on the move. Only a new shrine calls for a prayer.
      g.setState('wander', now);
      g.say(g.line(LINES.miracleAgain), 1800, 'miracleAgain');
      this.message('Gary gives thanks to the shrine nearby.');
      return;
    }
    g.setState('pray', now);
    g.say(g.line(LINES.miracle), 1800, 'miracle');
    // He names it after whatever he thinks saved him, and gives each shrine its own name if he can.
    const names = SHRINE_NAMES[helper];
    const fresh = names.filter((n) => !this.shrines.some((s) => s.to === n));
    const to = pickLine(fresh.length ? fresh : names, this.chatter);
    const sx = g.x + SHRINE_PLANT_OFFSET_X;
    const y = this.terrain.heightAt(sx);
    this.shrines.push({ x: sx, y, to, power: helper });
    this.powers.bless();
    const save = !this.modifiers.ironGary && g.x > this.checkpoint.x;
    if (save) this.checkpoint = { x: g.x, y: this.terrain.heightAt(g.x) - GARY.radius - 4 };
    this.events.push({ type: 'shrine', x: sx, y, to, power: helper });
    const reward = `+${SHRINES.refill} Faith · +${SHRINES.regenPerSec}/s`;
    this.message(`Shrine to ${to} · ${reward}${save ? ' · Saved' : ''}`, 3500);
  }

  private respawn(now: number) {
    this.respawnAt = null;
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
    this.peril = { since: null, last: -1e9, helped: false, helper: 'earth' };
    this.events.push({ type: 'respawn', x: this.checkpoint.x, y: this.checkpoint.y });
  }

  private win(now: number) {
    this.won = true;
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
