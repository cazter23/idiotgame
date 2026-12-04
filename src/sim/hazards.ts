import Matter from 'matter-js';
import { BEAR, BOULDERS, CAT, CHASM, GARY, POND, TICK_MS } from './config';
import type { BearDef, BoulderZoneDef, ChasmDef, PondDef, Pt } from './level';
import type { DeathKind, Gary } from './gary';
import type { Terrain } from './terrain';
import { CAUSES, LINES } from './lines';

/** What hazards need from the simulation. */
export interface Ctx {
  readonly now: number;
  readonly world: Matter.World;
  gary: Gary;
  terrain: Terrain;
  killGary(cause: string, kind: DeathKind): void;
  addHazard(h: Hazard): void;
  /** Break a boulder into gravel (a puff for the renderer), after this physics step. */
  smashBoulder(b: RollingBoulder): void;
  message(text: string): void;
  /** The sim's random numbers in [0, 1). Seedable, so tests are repeatable. Never use Math.random in the sim. */
  random(): number;
}

export type HazardKind = 'pond' | 'bear' | 'chasm' | 'boulder';

/**
 * Anything Gary can become obsessed with. Hazards are only half the danger:
 * the other half is Gary actively seeking them out.
 *
 * Pure simulation. Renderers look at `kind` and the public fields to draw them.
 */
export interface Hazard {
  readonly kind: HazardKind;
  /** Stable id, so the renderer can match views to hazards. */
  readonly id: number;
  readonly lureText: string;
  readonly lureRadius: number;
  ignoredUntil: number;
  passed: boolean;
  removed: boolean;
  lurePoint(): Pt;
  alluring(now: number): boolean;
  checkPassed(g: Gary): void;
  /**
   * Called every tick Gary is obsessed with this hazard. The hazard can steer
   * him. Returns true while Gary is actually "engaging" (in mortal danger).
   */
  obsess(g: Gary, now: number): boolean;
  update(now: number): void;
  /** Optional: is this about to kill Gary even though he isn't going for it? (Counts as danger for shrines.) */
  threatens?(g: Gary): boolean;
  /** Called right before each physics step (for things that drive themselves). */
  applyDrive?(): void;
  /** Called when Gary respawns. */
  reset(): void;
}

let nextId = 1;

// ---------------------------------------------------------------- Pond

export class Pond implements Hazard {
  readonly kind = 'pond';
  readonly id = nextId++;
  readonly lureText = 'ooh... fishies!';
  get lureRadius() {
    return POND.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  /** Water shape: the surface line, then back along the pond floor. */
  readonly poly: Pt[];

  constructor(
    private ctx: Ctx,
    readonly def: PondDef,
  ) {
    const bottom: Pt[] = [];
    for (let x = def.x1; x <= def.x2; x += 4) {
      bottom.push({ x, y: Math.max(def.surfaceY, ctx.terrain.heightAt(x)) });
    }
    this.poly = [{ x: def.x1, y: def.surfaceY }, { x: def.x2, y: def.surfaceY }, ...bottom.reverse()];
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.surfaceY };
  }

  alluring() {
    return true;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 120) this.passed = true;
  }

  contains(x: number, y: number) {
    return x > this.def.x1 && x < this.def.x2 && y > this.def.surfaceY - 4;
  }

  obsess(g: Gary): boolean {
    // He paddles out to the middle first, then goes straight down. Readable, and catchable.
    if (g.inWater && Math.abs(g.x - this.midX) < 14 && !g.diving) {
      g.diving = true;
      g.say(g.line(LINES.dive), 900);
    }
    if (!g.inWater) g.diving = false;
    if (g.diving) g.drive = 0;
    return g.inWater && g.diving;
  }

  update(now: number) {
    const g = this.ctx.gary;
    if (g.state === 'dead') return;
    if (!this.contains(g.x, g.y)) return;
    g.inWater = true;
    if (now < g.waterGraceUntil) return;
    const v = g.body.velocity;
    const vx = v.x * POND.dragX;
    let vy = v.y * POND.dragY;
    if (g.diving && g.target === this) {
      // Down he goes, on purpose.
      vy += POND.diveSink;
      g.drown += TICK_MS / POND.drownMs;
    } else {
      // Not obsessed: he floats and doggy-paddles.
      if (g.y > this.def.surfaceY - 6) vy -= POND.floatLift;
    }
    Matter.Body.setVelocity(g.body, { x: vx, y: vy });
    if (g.drown >= 1) this.ctx.killGary(g.line(CAUSES.drowned), 'drowned');
  }

  reset() {}
}

// ---------------------------------------------------------------- Bear

export class Bear implements Hazard {
  readonly kind = 'bear';
  readonly id = nextId++;
  readonly lureText = 'BEAR!! HUG!!';
  get lureRadius() {
    return BEAR.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;
  dir = 1;
  scaredUntil = 0;
  fleeDir = 1;
  /** Set when the bear gets Gary. The renderer plays the toss. */
  maulAt = -1e9;
  private driveVx = 0;

  constructor(
    private ctx: Ctx,
    readonly def: BearDef,
  ) {
    this.body = Matter.Bodies.rectangle((def.minX + def.maxX) / 2, def.y, 74, 44, {
      chamfer: { radius: 16 },
      density: 0.004,
      friction: 0.05,
      frictionStatic: 0,
      label: 'bear',
      collisionFilter: { category: CAT.bear, mask: 0xffffffff, group: 0 },
    });
    Matter.Body.setInertia(this.body, Infinity);
    Matter.Composite.add(ctx.world, this.body);
  }

  get x() {
    return this.body.position.x;
  }

  /** Which way the bear is facing, for drawing. */
  get facing() {
    return this.scared(this.ctx.now) ? this.fleeDir : this.dir;
  }

  scared(now: number) {
    return now < this.scaredUntil;
  }

  /** Spooked and done running: it hunkers down until Gary's gone. */
  get cowering() {
    return this.scared(this.ctx.now) && this.driveVx === 0;
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring(now: number) {
    return !this.scared(now);
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.maxX + 110 && g.x > this.x + 80) this.passed = true;
  }

  scare(now: number, fromX: number) {
    if (this.scared(now)) return;
    this.scaredUntil = now + BEAR.scaredMs;
    // It runs away from Gary if he's around, whatever spooked it: never back down the hill through him.
    const g = this.ctx.gary;
    const away = g.alive && Math.abs(g.x - this.x) < BEAR.lureRadius * 1.5 ? this.x - g.x : this.x - fromX;
    this.fleeDir = away >= 0 ? 1 : -1;
    this.ctx.message('The bear is spooked and runs off.');
  }

  obsess(g: Gary, now: number): boolean {
    const d = Math.hypot(g.x - this.x, g.y - this.body.position.y);
    // It only mauls what's in front of it. Hug it from behind and it keeps plodding along until it
    // turns round at the end of its patrol and sees him: that's your window.
    const inFront = (Math.sign(g.x - this.x) || this.facing) === this.facing;
    if (d < GARY.radius + (inFront ? BEAR.reach : BEAR.backReach) && g.alive) {
      this.maulAt = now;
      this.ctx.killGary(g.line(CAUSES.mauled), 'mauled');
    }
    return d < BEAR.dangerDistance;
  }

  update(now: number) {
    const g = this.ctx.gary;
    // It won't calm down while Gary's still around (close enough to notice it), so once you've
    // spooked it he can walk past, rather than it turning back on him halfway.
    if (this.scared(now) && g.alive && Math.abs(g.x - this.x) < BEAR.lureRadius) {
      this.scaredUntil = Math.max(this.scaredUntil, now + BEAR.calmMs);
    }
    const scared = this.scared(now);
    // A spooked bear cowers out of his way (the renderer draws it stepping back), so he walks past
    // instead of shoving it up the hill.
    this.body.collisionFilter.mask = scared ? 0xffffffff & ~CAT.gary : 0xffffffff;
    if (scared) {
      let vx = this.fleeDir * BEAR.fleeSpeed;
      const lo = this.def.minX - BEAR.fleeRange;
      const hi = this.def.maxX + BEAR.fleeRange;
      if ((this.x < lo && this.fleeDir < 0) || (this.x > hi && this.fleeDir > 0)) vx = 0;
      // Don't run off up (or down) a hillside: stop at the edge of the level ground and cower there.
      const ahead = this.x + this.fleeDir * 45;
      const t = this.ctx.terrain;
      const slope = Math.atan2(t.heightAt(ahead + 10) - t.heightAt(ahead - 10), 20);
      if (Math.abs(slope) > (BEAR.fleeMaxSlope * Math.PI) / 180) vx = 0;
      this.driveVx = vx;
    } else {
      if (this.x > this.def.maxX) this.dir = -1;
      if (this.x < this.def.minX) this.dir = 1;
      this.driveVx = this.dir * BEAR.patrolSpeed;
    }
  }

  applyDrive() {
    Matter.Body.setVelocity(this.body, { x: this.driveVx, y: this.body.velocity.y });
  }

  reset() {
    Matter.Body.setPosition(this.body, { x: (this.def.minX + this.def.maxX) / 2, y: this.def.y });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    this.scaredUntil = 0;
    this.maulAt = -1e9;
  }
}

// ---------------------------------------------------------------- Chasm

export class Chasm implements Hazard {
  readonly kind = 'chasm';
  readonly id = nextId++;
  readonly lureText = 'SHINY!!';
  get lureRadius() {
    return CHASM.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly bridge: Matter.Body;

  constructor(
    private ctx: Ctx,
    readonly def: ChasmDef,
  ) {
    const w = def.x2 - def.x1;
    this.bridge = Matter.Bodies.rectangle(def.x1 + w / 2, def.topY + 5, w + 8, 10, {
      isStatic: true,
      friction: 0.9,
      label: 'bridge',
      collisionFilter: { category: CAT.bridge, mask: 0xffffffff, group: 0 },
    });
    Matter.Composite.add(ctx.world, this.bridge);
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
  }

  /** Where the shiny coin sits, on the spikes. */
  get coin(): Pt {
    return { x: this.midX, y: this.def.floorY - 26 };
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.topY };
  }

  alluring() {
    return true;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 100 && g.y < this.def.topY + 20) this.passed = true;
  }

  obsess(g: Gary, now: number): boolean {
    const inside = g.x > this.def.x1 && g.x < this.def.x2 && g.y > this.def.topY + 8;
    if (!inside && Math.abs(g.x - this.midX) < 14 && g.grounded(now) && g.y < this.def.topY) {
      g.say(g.line(LINES.jump), 1200);
      g.phaseBridgeUntil = now + CHASM.phaseMs;
      Matter.Body.setVelocity(g.body, { x: 0, y: -CHASM.jumpVelocity });
    }
    return inside;
  }

  update() {
    const g = this.ctx.gary;
    if (g.state === 'dead') return;
    const { x1, x2, floorY } = this.def;
    if (g.x > x1 && g.x < x2 && g.y + GARY.radius > floorY - CHASM.spikeDepth) {
      this.ctx.killGary(g.line(g.target === this ? CAUSES.coin : CAUSES.spikes), 'spiked');
    }
  }

  reset() {}
}

// ---------------------------------------------------------------- Boulders

export class RollingBoulder implements Hazard {
  readonly kind = 'boulder';
  readonly id = nextId++;
  readonly lureText = 'BALL!!';
  get lureRadius() {
    return BOULDERS.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;
  private born: number;
  private restingSince: number | null = null;

  constructor(
    private ctx: Ctx,
    x: number,
    y: number,
    readonly radius: number,
    readonly godMade: boolean,
    density = BOULDERS.density,
  ) {
    this.born = ctx.now;
    this.body = Matter.Bodies.circle(x, y, radius, {
      density,
      friction: 0.05,
      frictionAir: 0.002,
      restitution: 0.15,
      label: godMade ? 'godBoulder' : 'boulder',
      collisionFilter: { category: CAT.boulder, mask: 0xffffffff, group: 0 },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  get x() {
    return this.body.position.x;
  }

  get speed() {
    return Math.hypot(this.body.velocity.x, this.body.velocity.y);
  }

  /** Moving fast enough to flatten him. A boulder at rest is just a rock (and loses its halo). */
  get lethal() {
    return !this.removed && this.speed > BOULDERS.restSpeed;
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring() {
    // Once it's rolled past him he lets it go, rather than chasing it all the way back down the hill.
    return !this.removed && this.speed > BOULDERS.chaseMinSpeed && this.x > this.ctx.gary.x - 40;
  }

  checkPassed(g: Gary) {
    if (this.x < g.x - 80) this.passed = true;
  }

  obsess(g: Gary): boolean {
    return Math.hypot(g.x - this.x, g.y - this.body.position.y) < this.radius + BOULDERS.dangerDistance;
  }

  /** Rolling at him and about to arrive, whether or not he's interested in it. */
  threatens(g: Gary): boolean {
    if (this.godMade || this.removed || !g.alive) return false;
    const dx = g.x - this.x;
    const dy = g.y - this.body.position.y;
    const d = Math.hypot(dx, dy) || 1;
    const v = this.body.velocity;
    const closing = (v.x * dx + v.y * dy) / d;
    if (closing < BOULDERS.chaseMinSpeed) return false;
    const gap = d - this.radius - GARY.radius;
    return gap < (closing * BOULDERS.dangerMs) / TICK_MS;
  }

  update(now: number) {
    if (this.removed) return;
    if (now - this.born > BOULDERS.lifetimeMs || this.body.position.y > 3600) {
      this.destroy();
      return;
    }
    if (this.speed > BOULDERS.restSpeed) this.restingSince = null;
    else if (this.restingSince === null) this.restingSince = now;
    else if (now - this.restingSince > BOULDERS.crumbleMs) this.ctx.smashBoulder(this);
  }

  destroy() {
    if (this.removed) return;
    this.removed = true;
    Matter.Composite.remove(this.ctx.world, this.body);
  }

  reset() {
    this.destroy();
  }
}

export class BoulderZone {
  private nextAt = 0;
  private wasInside = false;

  constructor(
    private ctx: Ctx,
    readonly def: BoulderZoneDef,
  ) {}

  update(now: number) {
    const g = this.ctx.gary;
    // Only while he's well below where the boulders come from: never on top of him or behind him.
    const top = Math.min(this.def.toX, this.def.spawn.x - BOULDERS.spawnClearance);
    const inside = g.state !== 'dead' && g.x > this.def.fromX && g.x < top;
    if (inside && !this.wasInside) {
      this.nextAt = now + BOULDERS.firstDelayMs;
      this.ctx.message('Rumbling from up the slope...');
    }
    this.wasInside = inside;
    if (!inside || now < this.nextAt) return;
    const r = BOULDERS.minRadius + Math.floor(this.ctx.random() * (Math.max(BOULDERS.minRadius, BOULDERS.maxRadius) - BOULDERS.minRadius + 1));
    const b = new RollingBoulder(this.ctx, this.def.spawn.x + (this.ctx.random() - 0.5) * 40, this.def.spawn.y - r, r, false);
    Matter.Body.setVelocity(b.body, { x: -BOULDERS.rollSpeed, y: 0 });
    this.ctx.addHazard(b);
    this.nextAt = now + this.def.minGapMs + this.ctx.random() * (this.def.maxGapMs - this.def.minGapMs);
  }

  reset() {
    this.wasInside = false;
  }
}
