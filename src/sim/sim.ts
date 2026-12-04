import Matter from 'matter-js';
import { BEAR, BOULDERS, CAT, ENERGY, GARY, POND, POWERS, PX_PER_METRE, RAGDOLL, SHRINES, TICK_MS } from './config';
import { buildLevel, type LevelDef, type Pt } from './level';
import { Terrain } from './terrain';
import { Gary, type DeathKind } from './gary';
import { Bear, BoulderZone, Chasm, Pond, RollingBoulder, type Ctx, type Hazard } from './hazards';
import { GodPowers, type PowerKind } from './powers';
import { Ragdoll, Souvenir, type Pose, type RagdollSpawn } from './ragdoll';
import { CAUSES, LINES, SHRINE_NAMES, pickLine } from './lines';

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

/** Things that happened this tick, for the renderer, HUD and (later) audio. */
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
  /** The corpse vanishes in a puff when Gary respawns. */
  | { type: 'poof'; x: number; y: number }
  /** A boulder broke up: smashed by one from the sky, or crumbled after lying around. */
  | { type: 'boulderSmash'; x: number; y: number; r: number };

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
  readonly bears: Bear[] = [];
  readonly ponds: Pond[] = [];
  readonly chasms: Chasm[] = [];
  readonly zones: BoulderZone[] = [];

  now = 0;
  checkpoint: Pt;
  readonly shrines: Shrine[] = [];
  readonly graves: Grave[] = [];
  /** Gary's body after death, until he respawns. */
  ragdoll: Ragdoll | null = null;
  /** Beanies and boots he's lost on the way up. */
  souvenirs: Souvenir[] = [];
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
  /** Boulders to break up once the current physics step is done. */
  private smashing = new Set<RollingBoulder>();

  /** Random numbers for everything in the sim, from a seed (pass one to get the exact same run every time). */
  readonly random: () => number;
  /**
   * Random numbers for what Gary says, from the same seed but a separate stream, so picking a line never
   * shifts the gameplay's random numbers (where boulders come from and so on).
   */
  chatter: () => number;

  constructor(opts: { startX?: number; seed?: number } = {}) {
    const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = mulberry32(seed);
    this.chatter = mulberry32(seed ^ 0x2c1b3c6d);
    // Extra constraint iterations keep the ragdoll's joints from stretching.
    this.engine = Matter.Engine.create({ positionIterations: 8, velocityIterations: 6, constraintIterations: 4 });
    this.engine.gravity.y = 1;
    this.world = this.engine.world;

    this.level = buildLevel();
    this.terrain = new Terrain(this.world, this.level.surface);
    this.checkpoint = { ...this.level.start };
    this.gary = new Gary(this.world, this, this.level.start.x, this.level.start.y);

    for (const d of this.level.ponds) this.ponds.push(new Pond(this, d));
    for (const d of this.level.bears) this.bears.push(new Bear(this, d));
    for (const d of this.level.chasms) this.chasms.push(new Chasm(this, d));
    this.hazards.push(...this.ponds, ...this.bears, ...this.chasms);
    for (const d of this.level.boulderZones) this.zones.push(new BoulderZone(this, d));

    this.powers = new GodPowers(this.world, this, this.terrain, {
      onUse: (kind) => this.onPowerUsed(kind),
      onGust: (x, y, dx, dy, s) => this.applyGust(x, y, dx, dy, s),
      onBoulder: (x, y) => {
        const b = new RollingBoulder(this, x, y, POWERS.boulder.radius, true, POWERS.boulder.density);
        Matter.Body.setVelocity(b.body, { x: 0, y: POWERS.boulder.dropSpeed });
        this.addHazard(b);
      },
      denied: () => this.events.push({ type: 'denied' }),
      onPillarRise: (x, y) => this.events.push({ type: 'pillar', x, y }),
    });

    Matter.Events.on(this.engine, 'collisionStart', (e) => this.onCollide(e.pairs, true));
    Matter.Events.on(this.engine, 'collisionActive', (e) => this.onCollide(e.pairs, false));

    if (opts.startX) {
      const x = opts.startX;
      this.checkpoint = { x, y: this.terrain.heightAt(x) - GARY.radius - 4 };
      this.gary.respawn(this.checkpoint.x, this.checkpoint.y, this.now);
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
    this.respawnAt = this.now + GARY.respawnMs;
    this.pendingShrine = null;
    this.peril.since = null;
    this.events.push({ type: 'death', cause, kind, x: g.x, y: g.y });
  }

  addHazard(h: Hazard) {
    this.hazards.push(h);
  }

  smashBoulder(b: RollingBoulder) {
    if (!b.removed) this.smashing.add(b);
  }

  private boulderFor(body: Matter.Body): RollingBoulder | undefined {
    return this.hazards.find((h): h is RollingBoulder => h.kind === 'boulder' && (h as RollingBoulder).body === body);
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
    for (const z of this.zones) z.update(now);
    g.update(now, this.hazards);
    this.hazards = this.hazards.filter((h) => !h.removed);

    this.updatePeril(now);
    this.powers.update(now);

    if (this.respawnAt !== null && now >= this.respawnAt) this.respawn(now);
    if (!this.won && g.alive && g.x > this.level.summitX) this.win(now);
    if (g.alive) this.bestAlt = Math.max(this.bestAlt, this.altitude);

    g.applyDrive(now);
    for (const h of this.hazards) h.applyDrive?.();
    g.endTick();
    this.ragdoll?.update(now, this.level.ponds);
    Matter.Engine.update(this.engine, TICK_MS);
    for (const b of this.smashing) {
      if (b.removed) continue;
      this.events.push({ type: 'boulderSmash', x: b.x, y: b.body.position.y, r: b.radius });
      b.destroy();
    }
    this.smashing.clear();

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
    let lost: 'beanie' | 'boot' | null = null;

    switch (kind) {
      case 'mauled': {
        // The bear swats him back down the mountain, spinning.
        const dir = this.killerAt ? Math.sign(g.x - this.killerAt.x) || -f : -f;
        spawn.vel = { x: dir * RAGDOLL.bearTossX, y: -RAGDOLL.bearTossY };
        spawn.spin = dir * RAGDOLL.bearSpin;
        spawn.ignore = CAT.bear;
        spawn.ignoreMs = 600;
        Object.assign(pose, { shL: -2.2, shR: 1.2, hipL: -1.2, knL: 0.4 });
        lost = 'beanie';
        break;
      }
      case 'flattened':
      case 'smitten': {
        // Pancake: frozen flat where he stood (the renderer squashes him), then boing.
        // Arms and legs out, so he's a starfish when the renderer turns him to face you.
        spawn.vel = { x: 0, y: 0 };
        spawn.holdMs = RAGDOLL.pancakeMs;
        spawn.ignore = CAT.boulder;
        spawn.ignoreMs = RAGDOLL.pancakeMs + 300;
        Object.assign(pose, { shL: -1.1, elL: 0, shR: 1.1, elR: 0, hipL: -0.35, knL: 0, hipR: 0.35, knR: 0 });
        lost = 'boot';
        break;
      }
      case 'spiked': {
        spawn.angle = f * 0.35;
        spawn.ignoreBridge = true;
        Object.assign(pose, { shL: -2.4, shR: -1.9, hipL: -0.9, knL: 1.2 });
        lost = 'boot';
        break;
      }
      case 'drowned': {
        spawn.angle = f * 0.6;
        spawn.vel = { x: g.body.velocity.x * 0.5, y: g.body.velocity.y * 0.5 };
        break;
      }
      default: {
        // Splat or flung: bounce off whatever he hit, cartoon-style. The velocity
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
    }
    spawn.pose = pose;
    Matter.Composite.remove(this.world, g.body);
    const rd = new Ragdoll(this.world, spawn);
    this.ragdoll = rd;

    if (kind === 'spiked') {
      const c = this.level.chasms.find((c) => g.x > c.x1 - 20 && g.x < c.x2 + 20);
      if (c) rd.pinTo({ x: rd.pelvis.x, y: c.floorY - 20 });
    }
    if (lost) {
      const src = lost === 'beanie' ? rd.parts.head : rd.parts.shinR;
      const v = src.velocity;
      // Pops off with some of his momentum, so it lands nearby rather than at base camp.
      const pop = { x: v.x * 0.4 + (this.random() - 0.5) * 4, y: v.y * 0.4 - 2 - this.random() * 2.5 };
      this.souvenirs.push(new Souvenir(this.world, lost, src.position.x, src.position.y, pop, (this.random() - 0.5) * 0.6));
      rd.lost = lost === 'beanie' ? 'beanie' : 'bootR';
      while (this.souvenirs.length > RAGDOLL.maxSouvenirs) {
        Matter.Composite.remove(this.world, this.souvenirs.shift()!.body);
      }
    }
  }

  /** Ground slope at x in radians (y down, so uphill to the right is negative). */
  slopeAt(x: number) {
    return Math.atan2(this.terrain.heightAt(x + 10) - this.terrain.heightAt(x - 10), 20);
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
          if (s && s.y > g.y + GARY.radius * 0.35) g.lastGroundAt = now;
        }
        if (other.label === 'pillar' && this.powers.isRisingPillar(other)) {
          g.ignoreImpactUntil = now + POWERS.earth.liftGraceMs;
          g.lastGodTouchAt = now;
          g.lastGodTouchKind = 'earth';
          g.react('earth', now);
        }
        if (other.label === 'boulder' || other.label === 'godBoulder') {
          // A boulder lying still is just a rock: bumping or hopping into it doesn't hurt (or count as your doing).
          const v = other.velocity;
          if (Math.hypot(v.x, v.y) <= BOULDERS.restSpeed) continue;
          const god = other.label === 'godBoulder';
          if (god && started) {
            g.lastGodTouchAt = now;
            g.lastGodTouchKind = 'boulder';
          }
          // What kills him is how fast the boulder itself is coming at him, checked for as long as they touch.
          // So it's the same whether he's standing still or running at it, and a boulder that picks up speed
          // while leaning on him still gets him. Slower ones just shove him about.
          const dx = g.x - other.position.x;
          const dy = g.y - other.position.y;
          const closing = (v.x * dx + v.y * dy) / (Math.hypot(dx, dy) || 1);
          if (closing > BOULDERS.lethalSpeed) {
            const chasing = g.target?.kind === 'boulder' && (g.target as RollingBoulder).body === other;
            if (god) this.killGary(g.line(CAUSES.yours.smite), 'smitten');
            else this.killGary(g.line(chasing ? CAUSES.caught : CAUSES.flattened), 'flattened');
          }
        }
        continue;
      }

      if (!started) continue;
      // A boulder from the sky hitting another boulder hard smashes both: how you clear a slope.
      const isBoulder = (o: Matter.Body) => o.label === 'boulder' || o.label === 'godBoulder';
      // And a boulder slamming into one of your pillars breaks on it, so a wall is a whole answer, not a
      // pile-up. The pillar has done its job and sinks straight away, so Gary isn't left waiting behind it.
      if ((isBoulder(a) && b.label === 'pillar') || (isBoulder(b) && a.label === 'pillar')) {
        const rock = isBoulder(a) ? a : b;
        const rb = this.boulderFor(rock);
        if (rb && Math.hypot(rock.velocity.x, rock.velocity.y) > BOULDERS.smashSpeed) {
          this.smashBoulder(rb);
          this.powers.sinkPillar(rock === a ? b : a);
        }
        continue;
      }
      if (isBoulder(a) && isBoulder(b) && (a.label === 'godBoulder' || b.label === 'godBoulder')) {
        if (Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y) > BOULDERS.smashSpeed) {
          for (const o of [a, b]) {
            const rb = this.boulderFor(o);
            if (rb) this.smashBoulder(rb);
          }
          continue;
        }
      }
      // Boulders spook bears, and thump when they land.
      for (const o of [a, b]) {
        if (o.label !== 'boulder' && o.label !== 'godBoulder') continue;
        const other2 = o === a ? b : a;
        const rel = Math.hypot(o.velocity.x - other2.velocity.x, o.velocity.y - other2.velocity.y);
        for (const bear of this.bears) {
          if (other2 === bear.body && rel > BEAR.boulderScareSpeed) bear.scare(now, o.position.x);
        }
        if (other2.isStatic && rel > 6) {
          const god = o.label === 'godBoulder';
          this.events.push({ type: 'boulderLanded', x: o.position.x, y: o.position.y, god });
          // A rock from the sky thumping down near him (and not on him) is very exciting.
          if (god && g.alive && Math.abs(o.position.x - g.x) < 160) g.react('boulder', now);
        }
      }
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
    const radius = POWERS.gust.radius;
    const garyMass = this.gary.body.mass;
    this.events.push({ type: 'gust', x, y, dx, dy, strength: s });
    for (const body of Matter.Composite.allBodies(this.world)) {
      if (body.isStatic) continue;
      const d = Math.hypot(x - body.position.x, y - body.position.y);
      if (d > radius) continue;
      const falloff = 1 - (0.5 * d) / radius;
      // Heavy things move less, but boulders get extra push so the wind is a real answer to one.
      const boulder = body.label === 'boulder' || body.label === 'godBoulder';
      const massFactor = Math.min(1, Math.sqrt(garyMass / body.mass) * (boulder ? POWERS.gust.boulderPush : 1));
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
        if (dv > GARY.gustDazeSpeed) g.daze(now, dv > GARY.gustScrambleSpeed);
        g.react('gust', now);
      }
      for (const bear of this.bears) {
        if (bear.body === body && s * falloff > BEAR.gustScareStrength) bear.scare(now, bear.x - dx * 100);
      }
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
    for (const c of this.level.chasms) if (g.x > c.x1 - 20 && g.x < c.x2 + 20) return false;
    for (const p of this.level.ponds) if (g.x > p.x1 - 20 && g.x < p.x2 + 20) return false;
    return true;
  }

  private buildShrine(now: number, helper: PowerKind) {
    const g = this.gary;
    this.miracles++;
    g.target = null;
    if (this.shrines.some((s) => Math.abs(s.x - g.x) < SHRINES.spacing)) {
      // Thank the nearby shrine on the move. Only a new shrine calls for a prayer.
      g.setState('wander', now);
      g.say(g.line(LINES.miracleAgain), 1800);
      this.message('Gary gives thanks to the shrine nearby.');
      return;
    }
    g.setState('pray', now);
    g.say(g.line(LINES.miracle), 1800);
    // He names it after whatever he thinks saved him, and gives each shrine its own name if he can.
    const names = SHRINE_NAMES[helper];
    const fresh = names.filter((n) => !this.shrines.some((s) => s.to === n));
    const to = pickLine(fresh.length ? fresh : names, this.chatter);
    const y = this.terrain.heightAt(g.x + 30);
    this.shrines.push({ x: g.x + 30, y, to, power: helper });
    if (g.x > this.checkpoint.x) this.checkpoint = { x: g.x, y: this.terrain.heightAt(g.x) - GARY.radius - 4 };
    this.events.push({ type: 'shrine', x: g.x + 30, y, to, power: helper });
    this.message(`Gary built a shrine to ${to}. Checkpoint saved.`, 3500);
  }

  private respawn(now: number) {
    this.respawnAt = null;
    this.powers.clear();
    this.powers.energy = ENERGY.max;
    for (const h of this.hazards) h.reset();
    this.hazards = this.hazards.filter((h) => !h.removed);
    for (const z of this.zones) z.reset();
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
    this.gary.say(this.gary.line(LINES.win), 1e9);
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
