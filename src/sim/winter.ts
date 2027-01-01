import Matter from 'matter-js';
import { CAT, GARY, POWERS, TICK_MS, WIPEOUT as W } from './config';
import { Avalanche, RollingBoulder } from './hazards';
import { resort } from './levels/resort';
import type { Gary } from './gary';
import type { Sim } from './sim';

export type DebrisKind = 'wood' | 'paint' | 'ice' | 'snow' | 'pine' | 'cone' | 'rock' | 'spark';
export interface DebrisPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  seed: number;
  born: number;
  life: number;
  kind: DebrisKind;
}
export type WinterRide = 'sled' | 'board' | 'chair' | 'ball';
type Ride = WinterRide;
type Prop = 'scenery' | 'rock' | 'branch' | 'bear' | 'hut' | 'fence' | 'tree' | 'gate';
export interface WreckedRide {
  kind: 'sled' | 'board';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  at: number;
}
export interface WinterRiderState {
  ride: Ride | null;
  angle: number;
  previousAngle: number;
  radius: number;
  spin: number;
  previousSpin: number;
  chairX: number;
  previousChairX: number;
  swing: number;
  previousSwing: number;
  standing: boolean;
  liftJolted: boolean;
  snappedAt: number;
  tumbleUntil: number;
  carveUntil: number;
  brakingUntil: number;
  landedAt: number;
  flipAt: number;
  flipDirection: number;
  wrecked: WreckedRide | null;
  submerged: number;
  crushing: number;
  omega: number;
  airborne: boolean;
  exitX: number;
  lastCrash: number;
  airTicks: number;
  flipPending: boolean;
  turned: boolean;
  fishJumped: boolean;
  fishSeen: boolean;
  warnings: Map<number, number>;
  tempted: Set<number>;
  cleared: Set<number>;
  pickups: Set<number>;
  usedLips: Set<number>;
  packed: Set<number>;
}

const { Body } = Matter;
const lake = resort.lake;
const lift = resort.rides[1];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function makeWinterRider(): WinterRiderState {
  return {
    ride: null,
    angle: 0,
    previousAngle: 0,
    radius: 0,
    spin: 0,
    previousSpin: 0,
    chairX: lift.x,
    previousChairX: lift.x,
    swing: 0,
    previousSwing: 0,
    standing: false,
    liftJolted: false,
    snappedAt: -Infinity,
    tumbleUntil: 0,
    carveUntil: 0,
    brakingUntil: 0,
    landedAt: -Infinity,
    flipAt: -Infinity,
    flipDirection: 0,
    wrecked: null,
    submerged: 0,
    crushing: 0,
    omega: 0,
    airborne: false,
    exitX: 0,
    lastCrash: -Infinity,
    airTicks: 0,
    flipPending: false,
    turned: false,
    fishJumped: false,
    fishSeen: false,
    warnings: new Map(),
    tempted: new Set(),
    cleared: new Set(),
    pickups: new Set(),
    usedLips: new Set(),
    packed: new Set(),
  };
}

export function cableY(x: number) {
  const t = (x - lift.x) / (lift.end - lift.x);
  return resort.cable.startY + (resort.cable.endY - resort.cable.startY) * t - 170 - 140 * Math.sin(t * Math.PI);
}

/** The resort uses the same Gary body throughout, so all equipped powers keep their normal targets. */
export class WinterRun {
  private readonly riders: Record<1 | 2, WinterRiderState> = {
    1: makeWinterRider(),
    2: makeWinterRider(),
  };
  /** Per-racer ride state for Double Booking (slot 1 backs all legacy top-level accessors). */
  riderFor(slot: 1 | 2): WinterRiderState {
    return this.riders[slot];
  }

  get ride(): Ride | null { return this.riders[1].ride; }
  set ride(v: Ride | null) { this.riders[1].ride = v; }
  isRiding(g: Gary): boolean {
    return this.riders[this.slotOf(g)].ride !== null;
  }
  get angle(): number { return this.riders[1].angle; }
  set angle(v: number) { this.riders[1].angle = v; }
  get previousAngle(): number { return this.riders[1].previousAngle; }
  set previousAngle(v: number) { this.riders[1].previousAngle = v; }
  get radius(): number { return this.riders[1].radius; }
  set radius(v: number) { this.riders[1].radius = v; }
  get spin(): number { return this.riders[1].spin; }
  set spin(v: number) { this.riders[1].spin = v; }
  get previousSpin(): number { return this.riders[1].previousSpin; }
  set previousSpin(v: number) { this.riders[1].previousSpin = v; }
  get chairX(): number { return this.riders[1].chairX; }
  set chairX(v: number) { this.riders[1].chairX = v; }
  get previousChairX(): number { return this.riders[1].previousChairX; }
  set previousChairX(v: number) { this.riders[1].previousChairX = v; }
  get swing(): number { return this.riders[1].swing; }
  set swing(v: number) { this.riders[1].swing = v; }
  get previousSwing(): number { return this.riders[1].previousSwing; }
  set previousSwing(v: number) { this.riders[1].previousSwing = v; }
  get standing(): boolean { return this.riders[1].standing; }
  set standing(v: boolean) { this.riders[1].standing = v; }
  get snappedAt(): number { return this.riders[1].snappedAt; }
  set snappedAt(v: number) { this.riders[1].snappedAt = v; }
  get tumbleUntil(): number { return this.riders[1].tumbleUntil; }
  set tumbleUntil(v: number) { this.riders[1].tumbleUntil = v; }
  get carveUntil(): number { return this.riders[1].carveUntil; }
  set carveUntil(v: number) { this.riders[1].carveUntil = v; }
  get brakingUntil(): number { return this.riders[1].brakingUntil; }
  set brakingUntil(v: number) { this.riders[1].brakingUntil = v; }
  get landedAt(): number { return this.riders[1].landedAt; }
  set landedAt(v: number) { this.riders[1].landedAt = v; }
  get flipAt(): number { return this.riders[1].flipAt; }
  set flipAt(v: number) { this.riders[1].flipAt = v; }
  get flipDirection(): number { return this.riders[1].flipDirection; }
  set flipDirection(v: number) { this.riders[1].flipDirection = v; }
  get wrecked(): WreckedRide | null { return this.riders[1].wrecked; }
  set wrecked(v: WreckedRide | null) { this.riders[1].wrecked = v; }
  get submerged(): number { return this.riders[1].submerged; }
  set submerged(v: number) { this.riders[1].submerged = v; }
  get crushing(): number { return this.riders[1].crushing; }
  set crushing(v: number) { this.riders[1].crushing = v; }
  get omega(): number { return this.riders[1].omega; }
  set omega(v: number) { this.riders[1].omega = v; }

  private riverBroken = false;
  riverBrokenAt = -Infinity;
  private avalancheAnnounced = false;
  private passedFinishGate = false;
  /** Latest deadpan judge paddle result shown behind the halfpipe landing (10 stomp, 2 powder flub). */
  flipResult: { score: 10 | 2; at: number } | null = null;

  get crossing() {
    return this.sim.garys.some((g) => resort.gaps.some(([a, b]) => g.x > a - 480 && g.x < b + 90));
  }
  get guidance() {
    const g = this.sim.gary;
    const r = this.riders[1];
    if (r.submerged) return `↑ ${Math.ceil((W.swimMs - r.submerged) / 1000)}s`;
    if (r.crushing) return `↑ Bail ${Math.ceil((1 - r.crushing) * W.crushMs / 1000)}s`;
    if (r.ride === 'sled' && g.x < resort.rocks[0])
      return this.sim.now < r.brakingUntil || g.body.velocity.x <= W.safeImpact ? '✓ Safe speed' : '← Brake';
    if (r.ride === 'board' && r.airborne) {
      // Show the direction to counter the spin while there's still time to trim.
      if (r.omega > W.flipSpin / 2) return '← Trim';
      if (r.omega < -W.flipSpin / 2) return 'Trim →';
      const tilt = Math.atan2(Math.sin(r.angle), Math.cos(r.angle));
      return Math.abs(tilt) <= W.boardTolerance ? '✓ Level' : tilt > 0 ? '← Trim' : 'Trim →';
    }
    return '';
  }
  get brokenRiver() { return this.riverBroken; }
  get cableStress() {
    return clamp(((this.riders[1].chairX - lift.x) / (lift.end - lift.x) - W.standAt) / Math.max(.01, W.snapAt - W.standAt), 0, 1);
  }
  readonly props: { x: number; homeX: number; previousX: number; dir: number; kind: Prop; broken: number; hitAt: number; packed: boolean }[] = [];
  readonly drifts = resort.drifts.flatMap(start => Array.from({ length: 10 }, (_, i) => ({
    x: start + i * 36, depth: 30 + 42 * Math.sin(Math.PI * i / 9), tunnel: false, hard: false,
  })));
  readonly floes = Array.from({ length: lake.count }, (_, i) => {
    const x = lake.x + (i + .5) * lake.width;
    const body = Matter.Bodies.rectangle(x, lake.y + 12, lake.width, 24, {
      isStatic: true,
      label: 'ice',
      collisionFilter: { category: CAT.oneWay, mask: 0xffffffff, group: 0 },
    });
    body.friction = 0.35;
    return { home: x, x, body, cracks: 0, broken: false, brokenAt: -Infinity, offset: 0, tilt: 0, landed: false };
  });
  readonly debris: DebrisPiece[] = [];

  constructor(private sim: Sim) {
    this.prepareIce();
    Matter.Composite.add(sim.world, this.floes.map(f => f.body));
    const place = (kind: Prop, x: number) => this.props.push({ kind, x, homeX: x, previousX: x, dir: -1, broken: -Infinity, hitAt: -Infinity, packed: false });
    resort.rocks.forEach(x => place('rock', x));
    resort.branches.forEach(x => place('branch', x));
    resort.fences.forEach(x => place('fence', x));
    resort.bears.forEach(x => place('bear', x));
    resort.huts.forEach(x => place('hut', x));
    resort.avalancheScenery.forEach(x => place('scenery', x));
    resort.trees.forEach(x => place('tree', x));
    resort.drifts.forEach(x => place('gate', x + 180));
  }

  private slotOf(g: Gary): 1 | 2 {
    return g === this.sim.gary2 ? 2 : 1;
  }

  private prepareIce() {
    for (const [i, f] of this.floes.entries()) {
      f.x = f.home;
      f.cracks = resort.weakIce.some(n => n === i) ? .52 : 0;
      f.broken = f.body.isSensor = resort.openWater.some(n => n === i);
      f.brokenAt = -Infinity;
      f.offset = f.tilt = 0;
      f.landed = false;
      Body.setPosition(f.body, { x: f.x, y: lake.y + (f.broken ? 500 : 12) });
      Body.setAngle(f.body, 0);
    }
  }

  unsafeCheckpoint(x: number) {
    return this.overLake(x) || resort.gaps.some(([a, b]) => x >= a - 60 && x <= b + 20);
  }

  overLake(x: number) { return x > lake.x && x < lake.x + lake.width * lake.count; }
  get wave() { return this.sim.hazards.find((h): h is Avalanche => h instanceof Avalanche); }
  get chase() { return this.wave?.state === 'flowing' && this.sim.garys.some((g) => g.x < resort.avalancheEndX); }
  rolled(x: number) { return this.riders[1].packed.has(x); }
  available(x: number, slot: 1 | 2 = 1) { return !this.riders[slot].pickups.has(x); }

  generation = 0;

  reset(x: number) {
    this.generation++;
    this.riders[1] = makeWinterRider();
    this.riders[2] = makeWinterRider();
    this.avalancheAnnounced = this.passedFinishGate = false;
    this.flipResult = null;
    this.debris.length = 0;
    for (const p of this.props) { p.x = p.previousX = p.homeX; p.dir = -1; p.broken = p.hitAt = -Infinity; p.packed = false; }
    for (const [i, d] of this.drifts.entries()) {
      d.depth = 30 + 42 * Math.sin(Math.PI * (i % 10) / 9);
      d.tunnel = d.hard = false;
    }
    this.prepareIce();
    this.riverBroken = false;
    this.riverBrokenAt = -Infinity;
    for (const slot of [1, 2] as const) {
      const r = this.riders[slot];
      r.fishSeen = r.fishJumped = x > lake.x + 500;
    }
    // A debug warp or a checkpoint halfway down a run should still be playable.
    for (const rDef of resort.rides) {
      if (x <= rDef.x) continue;
      for (const g of this.sim.garys) {
        const slot = this.slotOf(g);
        const r = this.riders[slot];
        r.pickups.add(rDef.x);
        if (x < rDef.end && rDef.kind === 'chair' && x < lift.x + (lift.end - lift.x) * W.snapAt) {
          r.chairX = r.previousChairX = x;
          this.mountFor(g, r, 'chair', rDef.end, true);
        } else if (x < rDef.end && rDef.kind !== 'chair') {
          this.mountFor(g, r, rDef.kind, rDef.end, true);
        }
      }
    }
    for (const g of this.sim.garys) {
      if (this.riders[this.slotOf(g)].ride === 'sled' && x > resort.bridgeGapX && x < resort.river.x) {
        Body.setVelocity(g.body, { x: W.rampSpeed, y: 0 });
      }
    }
  }

  private spray(
    x: number,
    y: number,
    kind: DebrisKind = 'wood',
    count = 7,
    spreadX = 14,
    spreadY = 14,
    biasVx = 1.5,
  ) {
    const { sim } = this;
    if (kind === 'ice') sim.emit({ type: 'corniceFall', x, y });
    else if (kind === 'snow' || kind === 'wood') sim.emit({ type: 'powderLand', x, y });
    for (let i = 0; i < count; i++) {
      const seed = (i * 1.618 + x * 0.037 + y * 0.013) % 1;
      const phase = i * 2.39996 + x * 0.11;
      const sx = x + Math.cos(phase * 1.7) * spreadX;
      const sy = y + Math.sin(phase * 1.3) * spreadY;
      let vx = Math.cos(phase) * 4.8 + biasVx;
      let vy = -3.0 - Math.abs(Math.sin(phase)) * 5.8;
      let spin = (seed - 0.5) * 0.34;
      let life = 1150;
      let size = 0.78 + seed * 0.52;
      if (kind === 'pine') {
        vx = Math.cos(phase) * 3.8 + biasVx * 0.5;
        vy = -1.6 - Math.abs(Math.sin(phase)) * 3.6;
        spin = (seed - 0.5) * 0.22;
        life = 1650;
      } else if (kind === 'cone') {
        vx = Math.cos(phase) * 4.2 + biasVx * 0.4;
        vy = -2.4 - Math.abs(Math.sin(phase)) * 4.2;
        life = 1350;
      } else if (kind === 'rock') {
        vx = Math.cos(phase) * 5.6 + biasVx;
        vy = -3.8 - Math.abs(Math.sin(phase)) * 6.2;
        spin = (seed - 0.5) * 0.45;
        life = 1300;
      } else if (kind === 'spark') {
        const a = -Math.PI * 0.15 - (i / Math.max(1, count)) * Math.PI * 0.85;
        const spd = 6.5 + seed * 5.5;
        vx = Math.cos(a) * spd + biasVx * 0.4;
        vy = Math.sin(a) * spd - 1.5;
        spin = 0;
        life = 320;
        size = 0.8 + seed * 0.5;
      } else if (kind === 'ice') {
        vx = Math.cos(phase) * 5.4 + biasVx;
        vy = -3.8 - Math.abs(Math.sin(phase)) * 5.5;
        spin = (seed - 0.5) * 0.42;
        life = 1050;
      } else if (kind === 'snow') {
        vx = Math.cos(phase) * 3.6 + biasVx * 0.6;
        vy = -2.0 - Math.abs(Math.sin(phase)) * 4.2;
        life = 950;
      }
      this.debris.push({ x: sx, y: sy, vx, vy, angle: phase, spin, size, seed, born: sim.now, life, kind });
      if (this.debris.length > 72) this.debris.shift();
    }
  }

  private launchWreckedRide(g: Gary, r: WinterRiderState, bounceBack = false) {
    if (r.ride !== 'sled' && r.ride !== 'board') return;
    r.wrecked = {
      kind: r.ride,
      x: g.x,
      y: g.feetY,
      vx: bounceBack ? -Math.max(2.5, g.body.velocity.x * 0.35) : Math.max(4.5, g.body.velocity.x * 0.85),
      vy: bounceBack ? -6.5 : -7.5,
      angle: r.angle,
      spin: bounceBack ? -0.18 : 0.16,
      at: this.sim.now,
    };
  }

  private mountFor(g: Gary, r: WinterRiderState, kind: Ride, end: number, silent = false) {
    const { now } = this.sim;
    r.ride = kind;
    r.exitX = end;
    r.angle = r.previousAngle = r.omega = r.airTicks = 0;
    r.airborne = false;
    if (kind === 'chair') {
      r.chairX = r.previousChairX = silent ? r.chairX : lift.x;
      r.swing = r.previousSwing = 0;
      r.standing = false;
      r.liftJolted = false;
    }
    if (kind === 'ball') {
      r.radius = 35;
      r.spin = r.previousSpin = 0;
      this.sim.emit({ type: 'powderLand', x: g.x, y: g.y });
    }
    if (!silent && kind === 'sled') this.sim.emit({ type: 'resortBeat', kind: 'sledMount', x: g.x, y: g.y });
    if (!silent && kind === 'chair') this.sim.emit({ type: 'resortBeat', kind: 'chairMount', x: g.x, y: g.y });
    if (kind !== 'chair') Body.setVelocity(g.body, { x: Math.max(kind === 'ball' ? 8 : W.pushOff, g.body.velocity.x), y: g.body.velocity.y });
    g.say(({ sled: 'oh sweet. a chair.', chair: 'finally. a sit.', board: "floor's moving.", ball: 'i am winter.' })[kind], 1400);
    g.ignoreImpactUntil = now + W.launchGraceMs;
  }

  private leaveFor(g: Gary, r: WinterRiderState, crash = false) {
    const { now } = this.sim;
    if (r.ride === 'ball') {
      this.sim.emit({ type: 'snowballSmash', x: g.x, y: g.feetY - r.radius, r: r.radius });
      for (const p of this.props) if (p.packed) {
        this.spray(g.x, g.y - r.radius, 'snow', 4);
        p.packed = false;
      }
      r.crushing = r.radius = 0;
    } else if (r.ride && r.ride !== 'chair') {
      if (crash) this.launchWreckedRide(g, r, false);
      this.spray(g.x, g.y, crash ? 'wood' : 'snow', crash ? 10 : 4);
    }
    r.ride = null;
    r.angle = r.omega = 0;
    g.ignoreImpactUntil = Math.max(now + W.launchGraceMs, g.ignoreImpactUntil);
    if (crash) {
      r.lastCrash = now;
      r.tumbleUntil = now + W.remountMs;
      g.daze(now, true);
      Body.setVelocity(g.body, { x: Math.max(4, g.body.velocity.x * .62), y: -6 });
      g.say('that was rented.', 1000, 'startled');
    }
  }

  private releaseChair(g: Gary, r: WinterRiderState, snap: boolean, gustDx = 0) {
    const { now } = this.sim;
    const push = Math.max(0, W.liftArm * r.omega);
    this.leaveFor(g, r);
    r.snappedAt = now;
    this.sim.emit({ type: 'corniceCrack', x: r.chairX, y: cableY(r.chairX) });
    this.sim.emit({ type: 'resortBeat', kind: snap ? 'chairSnap' : 'chairSave', x: r.chairX, y: cableY(r.chairX) });
    const launchVx = clamp(W.liftSpeed + push + Math.max(0, gustDx) * 4.5, W.chairPush, W.rideLimit);
    const launchVy = -W.chairLift - push * .45;
    Body.setVelocity(g.body, { x: snap ? 2.0 : launchVx, y: snap ? -1.2 : launchVy });
    g.lastGroundAt = -Infinity;
    g.say(snap ? 'i broke the sky.' : 'i can see my house!', 1300, 'jump');
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    const reach = POWERS.gust.radius;
    for (const d of this.drifts) {
      if (d.depth <= 0 || Math.hypot(d.x - x, this.sim.heightAt(d.x) - d.depth / 2 - y) > reach) continue;
      d.depth = Math.max(0, d.depth - strength * 9);
      this.sim.emit({ type: 'powderLand', x: d.x, y: this.sim.heightAt(d.x) - d.depth });
    }
    if (strength > 3) for (const p of this.props) {
      if (p.kind === 'bear' && p.broken < 0 && Math.hypot(p.x - x, this.sim.heightAt(p.x) - 30 - y) < reach) {
        p.broken = this.sim.now;
        this.sim.emit({ type: 'powderLand', x: p.x, y: this.sim.heightAt(p.x) });
      }
    }
    for (const g of this.sim.garys) {
      const r = this.riders[this.slotOf(g)];
      const distance = Math.hypot(x - g.x, y - g.y);
      const force = distance > reach ? 0 : strength * (1 - .5 * distance / reach);
      if (!g.alive || force < .2) continue;
      // Allow a snappy rescue out of the soup, clearing any floe edge directly overhead or ahead.
      if (r.submerged && -dy * force > 1.8) {
        for (const f of this.floes) {
          if (Math.abs(f.x - g.x) < lake.width * .85) this.shatter(f);
        }
        Body.setVelocity(g.body, { x: clamp(dx * 7.5 + 3.5, -8, 10), y: -11.5 });
      }
      // A forward save after Gary turns around should carry him onto the river crust.
      if (r.ride === 'sled' && r.turned && g.x < resort.river.x && dx * force > 2) {
        Body.setVelocity(g.body, { x: Math.max(W.rampSpeed, g.body.velocity.x), y: g.body.velocity.y });
        g.facing = 1;
      }
      if (r.ride === 'chair') {
        r.omega = clamp(r.omega + dx * force * .0045, -.085, .085);
        if (-dy * force > 2.4) this.releaseChair(g, r, false, dx);
      } else if (r.ride === 'ball' && -dy * force > 2) {
        this.leaveFor(g, r);
        Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, W.snowSpeed), y: Math.min(g.body.velocity.y, -W.snowLift) });
        g.trialLaunch('snow');
      } else if (r.ride === 'board' && (r.airborne || g.body.velocity.y < -1)) {
        r.omega = clamp(r.omega + dx * force * W.boardTorque, -.11, .11);
      } else if ((r.ride === 'sled' || r.ride === 'board') && dx < -0.25) {
        Body.setVelocity(g.body, { x: clamp(g.body.velocity.x, W.pushOff, W.safeImpact), y: g.body.velocity.y });
        r.brakingUntil = this.sim.now + W.brakeMs;
        this.spray(g.x + 12, g.feetY, 'snow', 5);
      }
    }
  }

  private liftTick(g: Gary, r: WinterRiderState) {
    const { now } = this.sim;
    r.chairX += W.liftSpeed;
    const t = (r.chairX - lift.x) / (lift.end - lift.x);
    // Oncoming bear passenger startles Gary mid-crossing with a playful forward sway.
    if (!r.liftJolted && t >= 0.32) {
      r.liftJolted = true;
      r.omega += .02;
      g.say('! BEAR ON LIFT!!', 1000, 'lure');
    }
    if (t >= W.standAt - .08 && !r.warnings.has(lift.x)) {
      r.warnings.set(lift.x, now);
      g.say('?', 570, 'notice');
    }
    if (!r.standing && t >= W.standAt) {
      r.standing = true;
      r.omega += .034;
      g.say('! MARMOT!! HI!!', 1300, 'lure');
      this.sim.message('Cable fraying! Swing forward and Gust up, or catch him on Nimbus.', 2200);
      this.sim.emit({ type: 'corniceCrack', x: g.x, y: g.y });
    }
    r.omega = (r.omega - .0038 * Math.sin(r.swing)) * .992;
    r.swing = clamp(r.swing + r.omega, -1.2, 1.2);
    if (Math.abs(r.swing) >= 1.2) r.omega *= -.45;
    const x = r.chairX + W.liftArm * Math.sin(r.swing);
    const y = cableY(r.chairX) + W.liftArm * Math.cos(r.swing) + GARY.radius;
    Body.setPosition(g.body, { x, y });
    Body.setVelocity(g.body, { x: 0, y: 0 });
    g.ignoreImpactUntil = now + W.launchGraceMs;
    if (t >= W.snapAt) this.releaseChair(g, r, true);
  }

  private shatter(f: WinterRun['floes'][number]) {
    if (f.broken) return;
    f.broken = f.body.isSensor = true;
    f.brokenAt = this.sim.now;
    Body.setPosition(f.body, { x: f.x, y: lake.y + 500 });
    this.spray(f.x, lake.y, 'ice');
    this.sim.emit({ type: 'resortBeat', kind: 'floeBreak', x: f.x, y: lake.y });
  }

  private lakeTick() {
    const { now } = this.sim;
    const alive = this.sim.garys.filter((g) => g.alive);
    for (const f of this.floes) {
      if (f.broken) continue;
      const besideHole = this.floes.some(other => other.broken && Math.abs(other.home - f.home) === lake.width);
      f.x = f.home + (besideHole ? 13 * Math.sin(now * W.driftSpeed + f.home) : 0);
      const pillar = this.sim.powers.pillars.find(p => Math.abs(p.x - f.x) < 75 && p.h > 5);
      const liftBy = pillar ? Math.min(70, pillar.h * .6) : 0;
      const toucher = alive.find(
        (g) => Math.abs(g.x - f.x) < lake.width * .5 + 6 && Math.abs(g.feetY - (lake.y + f.offset)) < 14,
      );
      const contact = Boolean(toucher);
      if (contact && toucher && !f.landed) {
        const r = this.riders[this.slotOf(toucher)];
        if (!f.cracks) this.sim.emit({ type: 'corniceCrack', x: f.x, y: lake.y });
        f.cracks += toucher.prevVel.y > W.iceBreak || (r.fishJumped && toucher.prevVel.y > 5.5) || r.ride === 'ball' ? 1 : .1;
      }
      f.landed = contact;
      if (contact && toucher) {
        const r = this.riders[this.slotOf(toucher)];
        const isWeak = resort.weakIce.some(n => this.floes[n] === f);
        f.cracks += isWeak ? .0085 : .0045;
        if (!r.ride && toucher.body.velocity.x >= 0 && toucher.body.velocity.x < 2.6) {
          Body.setVelocity(toucher.body, { x: toucher.body.velocity.x + .12, y: toucher.body.velocity.y });
        }
      }
      if (f.cracks >= 1) { this.shatter(f); continue; }
      const wave = f.cracks ? Math.sin(now * .004 + f.x) * 3 : 0;
      f.offset += ((contact ? 4 : 0) + wave - liftBy - f.offset) * .12;
      f.tilt += (((pillar ? f.x - pillar.x : 0) * .006 + (contact && toucher ? (toucher.x - f.x) * .0008 : 0)) - f.tilt) * .12;
      Body.setPosition(f.body, { x: f.x, y: lake.y + 12 + f.offset });
      Body.setAngle(f.body, f.tilt);
    }
    for (const g of alive) {
      const r = this.riders[this.slotOf(g)];
      const inLake = this.overLake(g.x);
      if (inLake && !r.fishSeen && g.x > lake.x + 80) {
        r.fishSeen = true;
        g.say('?', 600, 'notice');
      }
      if (inLake && !r.fishJumped && g.x > lake.x + 440 && g.grounded(now)) {
        r.fishJumped = true;
        g.say('FISH!! COME HERE!!', 1200, 'lure');
        Body.setVelocity(g.body, { x: g.body.velocity.x, y: -7 });
        g.lastGroundAt = -Infinity;
      }
      if ((inLake && g.feetY > lake.y + 27) || (this.overRiver(g.x) && g.feetY > resort.river.y + 30)) {
        if (!r.submerged) {
          if (r.ride) this.leaveFor(g, r);
          g.say('the floor is soup!', 1400, 'startled');
          this.sim.message('Thin ice! Gust Gary up and out!', W.swimMs);
          this.sim.emit({ type: 'resortBeat', kind: 'submerge', x: g.x, y: g.y });
        }
        r.submerged += TICK_MS;
        if (r.submerged >= W.swimMs) {
          r.submerged = 0;
          this.sim.killGary('The fish declined the invitation.', 'drowned', g);
        } else if (g.body.velocity.y > 0) {
          Body.setVelocity(g.body, { x: g.body.velocity.x * .94, y: g.body.velocity.y * .55 });
        }
      } else {
        r.submerged = 0;
      }
    }
  }

  private overRiver(x: number) {
    return x > resort.river.x && x < resort.river.end;
  }

  private riverTick() {
    const { now } = this.sim;
    const { y } = resort.river;
    if (this.riverBroken) return;
    for (const g of this.sim.garys) {
      if (!g.alive || !this.overRiver(g.x) || g.feetY < y || g.previousFeetY > y + 6) continue;
      const r = this.riders[this.slotOf(g)];
      if (g.body.velocity.x < W.skimSpeed || g.body.velocity.y > W.iceBreak || r.radius >= W.cabinRadius) {
        this.riverBroken = true;
        this.riverBrokenAt = now;
        this.spray(g.x, y, 'ice');
        this.sim.emit({ type: 'resortBeat', kind: 'riverBreak', x: g.x, y });
        return;
      }
      Body.setPosition(g.body, { x: g.x, y: y - GARY.radius });
      Body.setVelocity(g.body, { x: g.body.velocity.x, y: 0 });
      g.lastGroundAt = g.lastIceAt = now;
    }
  }

  /** A sighting, followed by a decision. The first warning stays armed if Gary backs up. */
  private announce(g: Gary, r: WinterRiderState, x: number, line: string, help: string) {
    const { now } = this.sim;
    const range = r.ride ? W.warningDistance : clamp(g.body.velocity.x * 100, 480, W.warningDistance);
    if (x < g.x || r.tempted.has(x)) return false;
    if (!r.warnings.has(x) && x - g.x > range) return false;
    const seen = r.warnings.get(x);
    if (seen === undefined) {
      r.warnings.set(x, now);
      if (!r.crushing && !this.wave?.burialFor(g)) g.say('?', 500, 'notice');
    } else if (now - seen >= 500) {
      r.tempted.add(x);
      if (!r.crushing && !this.wave?.burialFor(g)) {
        g.say(line, 1100, 'lure');
        this.sim.message(help, 1650);
      }
      return true;
    }
    return false;
  }

  private risksFor(g: Gary, r: WinterRiderState) {
    const { now } = this.sim;
    for (const [a, b, floor] of resort.gaps) {
      if (g.x > a && g.x < b && g.feetY >= floor - 45 && !g.inRespawnProtection(now)) {
        if (a !== resort.river.x) {
          this.launchWreckedRide(g, r, false);
          r.ride = null;
          this.spray(g.x, floor - 28, 'ice', 14, 36, 22, 0);
          this.spray(g.x, floor - 36, 'snow', 8, 36, 18, 0);
          this.sim.emit({ type: 'snowballSmash', x: g.x, y: floor - 30, r: 58 });
          Body.setVelocity(g.body, { x: g.body.velocity.x * 0.35, y: -3.6 });
        }
        this.sim.killGary('Discovered the bottom of a bottomless crevasse.', 'spiked', g);
        return;
      }
      if (a === resort.liftGapX || a === resort.river.x) continue;
      if (a === resort.bridgeGapX) {
        this.announce(g, r, a, '! BRIDGE!! RACE!!', 'Missing planks ahead. Launch from the broken end!');
      } else if (this.announce(g, r, a, '! BIG JUMP!!', 'Crevasse ahead. Lift off or catch Gary with Nimbus!') && r.ride === 'board') {
        Body.setVelocity(g.body, { x: Math.max(8, g.body.velocity.x), y: g.body.velocity.y });
      }
    }
    if (this.chase && g.x >= resort.bridgeLanding && !r.turned && g.grounded(now) && this.announce(g, r, resort.turnBackX, '! WAIT FOR ME!!', 'Gary is turning back! Gust him away from the wave.')) {
      r.turned = true;
      Body.setVelocity(g.body, { x: -2, y: g.body.velocity.y });
      g.facing = -1;
    }
    for (const p of this.props) {
      if (p.broken >= 0 || (r.ride === 'ball' && r.radius >= W.cabinRadius)) continue;
      if (p.kind === 'scenery') continue;
      if (p.kind === 'tree') this.announce(g, r, p.homeX, '! CHRISTMAS TREE!!', 'Practice pine! Gust back to slow the sled.');
      if (p.kind === 'rock') this.announce(g, r, p.homeX, '! PET ROCK!!', 'Brake or jump the boulder!');
      if (p.kind === 'bear' && this.announce(g, r, p.homeX, '! BEAR!! HUG!!', 'Gust the bear away or roll through it!') && r.ride && g.grounded(now)) {
        Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 9), y: g.body.velocity.y });
      }
    }
  }

  private scenery() {
    const { now } = this.sim;
    const wave = this.wave;
    for (const h of this.sim.hazards) {
      if (!(h instanceof RollingBoulder) || !h.godMade || h.removed || this.sim.powers.isBodyChronoFrozen(h.body)) continue;
      const { x, y } = h.body.position;
      for (const f of this.floes) if (Math.abs(x - f.x) < lake.width / 2 && y + h.radius >= lake.y + f.offset - 5) this.shatter(f);
      for (const d of this.drifts) if (Math.abs(x - d.x) < 65 && y + h.radius >= this.sim.heightAt(x) - d.depth) {
        d.hard = true;
        d.depth = Math.min(8, d.depth);
      }
      for (const p of this.props) if (p.broken < 0 && Math.abs(x - p.x) < 48 && y + h.radius >= this.sim.heightAt(p.x) - 85) {
        this.spray(p.x, y);
        p.broken = now;
      }
    }
    const alive = this.sim.garys.filter((g) => g.alive);
    for (const d of this.drifts) {
      if (d.depth <= 0) continue;
      const y = this.sim.heightAt(d.x);
      if (this.sim.powers.pillars.some(p => p.phase === 'rise' && Math.abs(p.x - d.x) < 70)) {
        d.depth = 0;
        this.sim.emit({ type: 'snowballSmash', x: d.x, y, r: 35 });
      } else {
        for (const g of alive) {
          if (Math.abs(g.x - d.x) < 19 && g.feetY > y - d.depth && !d.hard) {
            if (!d.tunnel) {
              d.tunnel = true;
              this.sim.emit({ type: 'powderLand', x: d.x, y: y - d.depth });
            }
            const r = this.riders[this.slotOf(g)];
            if (!r.ride && g.grounded(now) && g.body.velocity.x > 0) {
              Body.setVelocity(g.body, { x: g.body.velocity.x * (g.body.velocity.x > 3 ? .96 : W.tunnelDrag), y: g.body.velocity.y });
            }
          }
        }
      }
    }
    for (const p of this.props) {
      if (p.broken >= 0) continue;
      const front = wave?.state === 'flowing' && wave.frontX >= p.x && p.x >= wave.def.ridgeX;
      if (!front && p.kind === 'scenery') continue;
      const y = this.sim.heightAt(p.x);
      const gate = p.kind === 'gate';
      const hut = p.kind === 'hut';
      const hitReach = p.kind === 'rock' ? 38 : p.kind === 'tree' ? 32 : 22;

      if (front) {
        p.broken = now;
        this.spray(p.x, y - (hut ? 48 : 30), 'wood', hut ? 10 : 5, hut ? 42 : 24, hut ? 32 : 16, 2.5);
        this.spray(p.x, y - (hut ? 62 : 34), hut ? 'snow' : 'paint', hut ? 8 : 5, hut ? 44 : 26, hut ? 22 : 12, 2.8);
        continue;
      }

      for (const g of alive) {
        const r = this.riders[this.slotOf(g)];
        if (Math.abs(p.x - g.x) > Math.max(hitReach, r.radius)) continue;
        const big = r.ride === 'ball' && r.radius >= W.cabinRadius;
        const clearance = y - g.feetY;
        if (clearance > (hut ? 115 : gate ? 110 : p.kind === 'tree' ? 95 : p.kind === 'branch' ? 108 : p.kind === 'rock' ? 56 : 68)) continue;
        if (p.kind === 'branch' && !r.ride) continue;
        if (p.kind === 'branch' && clearance < 10 && g.body.velocity.x <= W.safeImpact) continue;
        if (gate && g.feetY >= y - 12 && this.drifts.some(d => Math.abs(d.x - p.x) < 20 && d.depth > 45)) continue;
        if (hut && !big) continue;
        if (!big && (p.kind === 'tree' || p.kind === 'rock' || p.kind === 'bear')) {
          if (r.cleared.has(p.homeX)) continue;
          const warned = now - (r.warnings.get(p.homeX) ?? now) >= 1200;
          if (p.homeX === resort.trees[0] && g.body.velocity.x > W.safeImpact) {
            r.cleared.add(p.homeX);
            p.hitAt = now;
            this.spray(p.x, y - 80, 'pine');
            this.spray(p.x, y - 50, 'snow');
            r.tumbleUntil = now + W.remountMs;
            Body.setVelocity(g.body, { x: W.pushOff, y: -W.pushOff });
            g.say('tree hugged back.', 900, 'startled');
            this.sim.message('Practice pine! Gust back before the rock.', 1500);
            continue;
          }
          if (warned && !g.inRespawnProtection(now) && (p.kind === 'bear' || (g.body.velocity.x > W.safeImpact && now >= r.brakingUntil))) {
            p.hitAt = now;
            if (p.kind === 'bear') {
              this.launchWreckedRide(g, r, true);
              r.ride = null;
              this.sim.killGary('The bear declined a moving hug.', 'mauled', g);
            } else {
              const impactVx = g.body.velocity.x;
              this.launchWreckedRide(g, r, true);
              r.ride = null;
              if (p.kind === 'tree') {
                this.spray(p.x, y - 92, 'pine', 10, 34, 38, -1.2);
                this.spray(p.x, y - 78, 'cone', 4, 24, 26, -0.8);
                this.spray(p.x, y - 105, 'snow', 9, 36, 32, -0.6);
              } else {
                this.spray(p.x - 24, y - 30, 'spark', 7, 6, 8, -2.5);
                this.spray(p.x - 10, y - 34, 'rock', 10, 20, 18, -2.0);
                this.spray(p.x, y - 54, 'snow', 6, 22, 10, -0.8);
              }
              this.sim.emit(p.kind === 'tree'
                ? { type: 'treeFall', x: p.x, y: y - 30, cleared: 0 }
                : { type: 'snowballSmash', x: p.x, y: y - 30, r: 44 });
              Body.setVelocity(g.body, { x: -clamp(impactVx * 0.42, 2.8, 5.4), y: -4.4 });
              this.sim.killGary(p.kind === 'tree' ? 'Found the only pine with a speed limit.' : 'The rock won the staring contest.', 'splat', g);
            }
            continue;
          }
          if (p.kind !== 'bear') {
            r.cleared.add(p.homeX);
            r.carveUntil = now + 520;
            const hopVy = p.kind === 'rock' ? Math.min(g.body.velocity.y, -3.5) : g.body.velocity.y;
            Body.setVelocity(g.body, { x: Math.max(W.pushOff, g.body.velocity.x * .86), y: hopVy });
            if (p.kind === 'rock') {
              p.hitAt = now;
              this.spray(p.x - 10, y - 28, 'rock', 5, 16, 12, 0.8);
              this.spray(p.x, y - 34, 'snow', 7, 22, 12, 0.5);
            } else {
              this.spray(p.x, y, 'snow', 6);
            }
            g.say(p.kind === 'rock' ? 'boing!' : 'excuse me.', 900, 'thanks');
            continue;
          }
        }
        if (p.kind === 'branch' && r.ride && !big) {
          p.hitAt = now;
          this.leaveFor(g, r, true);
          this.spray(p.x, y - 92, 'pine', 8, 28, 14, 1.5);
          this.spray(p.x, y - 98, 'snow', 6, 24, 10, 1.0);
          continue;
        }
        p.broken = now;
        if (r.ride === 'ball') {
          p.packed = true;
          r.radius += hut ? 10 : 6;
          if (p.kind === 'bear') g.say('group hug!', 900, 'babble');
          if (hut) this.sim.emit({ type: 'resortBeat', kind: 'hutSmash', x: p.x, y: y - 40 });
          this.sim.emit({ type: 'powderLand', x: p.x, y });
        } else {
          this.spray(p.x, y - (hut ? 48 : 30), 'wood', hut ? 10 : 5, hut ? 42 : 24, hut ? 32 : 16, 2.5);
          this.spray(p.x, y - (hut ? 62 : 34), hut ? 'snow' : 'paint', hut ? 8 : 5, hut ? 44 : 26, hut ? 22 : 12, 2.8);
          const vx = g.body.velocity.x;
          if (r.ride && p.x > 1150 && vx > W.wreckSpeed) this.leaveFor(g, r, true);
          else Body.setVelocity(g.body, { x: vx * .94, y: -2 });
        }
        break;
      }
    }
  }

  /** Absorb a hard landing with the vehicle, leaving the rest of Gary's impact rules intact. */
  wreck(g: Gary = this.sim.gary) {
    const r = this.riders[this.slotOf(g)];
    if (!r.ride || r.ride === 'chair') return false;
    this.leaveFor(g, r, true);
    return true;
  }

  tick() {
    for (const slot of [1, 2] as const) {
      const r = this.riders[slot];
      r.previousChairX = r.chairX;
      r.previousSwing = r.swing;
      r.previousAngle = r.angle;
      r.previousSpin = r.spin;
    }
    const { now } = this.sim;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const bit = this.debris[i];
      const age = now - bit.born;
      if (bit.kind === 'pine') {
        bit.vx *= .965;
        bit.vy = Math.min(2.6, bit.vy + .11);
        bit.x += bit.vx + Math.sin(age * .014 + bit.seed * 6.28) * 1.1;
        bit.y += bit.vy;
        bit.angle += bit.spin + Math.cos(age * .014 + bit.seed * 6.28) * .05;
      } else if (bit.kind === 'spark') {
        bit.vx *= .92;
        bit.vy *= .92;
        bit.x += bit.vx;
        bit.y += bit.vy;
        bit.angle = Math.atan2(-bit.vy, bit.vx);
      } else {
        const grav = bit.kind === 'rock' || bit.kind === 'cone' ? .35 : bit.kind === 'snow' ? .21 : .28;
        bit.x += bit.vx;
        bit.y += bit.vy;
        bit.vy += grav;
        bit.angle += bit.spin;
        const groundY = this.sim.heightAt(bit.x);
        if (bit.y > groundY - 4) {
          if (bit.kind === 'rock' || bit.kind === 'ice' || bit.kind === 'wood' || bit.kind === 'paint' || bit.kind === 'cone') {
            bit.y = groundY - 4;
            bit.vy = -Math.abs(bit.vy) * (bit.kind === 'rock' ? .42 : .3);
            bit.vx *= .68;
            bit.spin *= .6;
          } else {
            this.debris.splice(i, 1);
            continue;
          }
        }
      }
      if (age > bit.life || bit.y > this.sim.heightAt(bit.x) + 40) this.debris.splice(i, 1);
    }
    for (const slot of [1, 2] as const) {
      const r = this.riders[slot];
      if (r.wrecked) {
        const wr = r.wrecked;
        wr.x += wr.vx;
        wr.y += wr.vy;
        wr.vy += .32;
        wr.angle += wr.spin;
        const groundY = this.sim.heightAt(wr.x);
        if (wr.y > groundY) {
          wr.y = groundY;
          wr.vy = -Math.abs(wr.vy) * .35;
          wr.vx *= .72;
          wr.spin *= .55;
        }
        if (now - wr.at > 1500) r.wrecked = null;
      }
    }
    for (const p of this.props) {
      if (p.kind !== 'bear' || p.broken >= 0) continue;
      p.previousX = p.x;
      p.x += p.dir * 1.15;
      if (p.x <= p.homeX - 60) { p.x = p.homeX - 60; p.dir = 1; }
      else if (p.x >= p.homeX + 60) { p.x = p.homeX + 60; p.dir = -1; }
    }

    for (const g of this.sim.garys) {
      const r = this.riders[this.slotOf(g)];
      if (!g.alive || this.sim.won) {
        r.ride = null;
        r.submerged = 0;
        continue;
      }
      if (g.trap) {
        if (r.ride) this.leaveFor(g, r);
        continue;
      }
      if (!r.ride && g.x > lift.x + 100 && g.x < resort.liftGapX && !r.warnings.has(resort.liftGapX)) {
        r.warnings.set(resort.liftGapX, now);
        this.sim.message('Missed the chair! Gust back to board or chain Nimbus jumps.', 1800);
      }
      if (!this.sim.modifiers.ironGary) for (const x of resort.checkpoints) {
        if (g.x >= x && g.previousX < x) {
          this.sim.advanceTrailCheckpoint(g, x, this.sim.heightAt(x) - GARY.radius - 4, false);
        }
      }
      this.risksFor(g, r);
    }

    this.riverTick();
    this.lakeTick();
    this.scenery();

    if (this.chase && !this.avalancheAnnounced) {
      this.avalancheAnnounced = true;
      const g = this.sim.garys.find((gr) => gr.alive) ?? this.sim.gary;
      this.sim.emit({ type: 'resortBeat', kind: 'avalancheStart', x: this.wave?.frontX ?? g.x - 200, y: g.y });
    }
    if (!this.passedFinishGate) {
      const finisher = this.sim.garys.find(
        (gr) => gr.alive && gr.x >= resort.summitLip - 90 && gr.previousX < resort.summitLip - 90,
      );
      if (finisher) {
        this.passedFinishGate = true;
        this.sim.emit({ type: 'resortBeat', kind: 'finishGate', x: resort.summitLip - 90, y: this.sim.heightAt(resort.summitLip - 90) });
      }
    }

    for (const g of this.sim.garys) {
      if (!g.alive || this.sim.won || g.trap) continue;
      this.stepRider(g, this.riders[this.slotOf(g)], now);
    }
  }

  private stepRider(g: Gary, r: WinterRiderState, now: number) {
    const slot = this.slotOf(g);
    for (const rDef of resort.rides) {
      if (!this.available(rDef.x, slot) || g.x < rDef.x || g.x > rDef.x + 100) continue;
      if (g.feetY < this.sim.heightAt(g.x) - 85) continue;
      if (r.ride) continue;
      r.pickups.add(rDef.x);
      if (now - r.lastCrash > W.remountMs) this.mountFor(g, r, rDef.kind, rDef.end);
    }
    if (r.ride === 'chair') {
      this.liftTick(g, r);
      return;
    }
    const slope = this.sim.heightAt(g.x) - g.feetY > 28 ? 0 : this.sim.slopeAt(g.x);
    const alongSlope = g.body.velocity.x * Math.tan(slope);
    const ground = now - g.lastGroundAt <= TICK_MS * 1.6 && g.body.velocity.y >= Math.min(0, alongSlope) - 1;
    const v = g.body.velocity;
    for (const x of resort.rolls) {
      if (r.packed.has(x) || g.x < x || g.x > x + 190 || !ground) continue;
      r.packed.add(x);
      if (r.ride !== 'ball') {
        if (r.ride) this.spray(g.x, g.y, 'snow', 5);
        this.mountFor(g, r, 'ball', resort.rollEndX(x));
      }
    }
    if (!r.ride) return;
    if (g.x >= r.exitX) { this.leaveFor(g, r); return; }
    if (r.ride === 'ball') {
      r.spin = (r.spin + (g.x - g.previousX) / r.radius) % (Math.PI * 2);
      if (ground) r.radius += Math.max(0, g.x - g.previousX) * W.rollGrowth;
      if (r.radius >= W.burstRadius) {
        if (!r.crushing) {
          this.sim.message('Snowball cracking! Gust up to bail!', W.crushMs);
          g.say('! TOO MUCH WINTER!!', W.crushMs, 'startled');
          this.sim.emit({ type: 'corniceCrack', x: g.x, y: g.y });
          this.sim.emit({ type: 'resortBeat', kind: 'ballCrack', x: g.x, y: g.y });
        }
        r.radius = W.burstRadius;
        r.crushing += TICK_MS / W.crushMs;
        if (r.crushing >= 1) {
          this.leaveFor(g, r);
          this.sim.killGary('Achieved maximum snow density.', 'snowballed', g);
          return;
        }
      }
    }
    if (!ground) {
      r.airborne = true;
      r.airTicks++;
      r.angle = (r.angle + r.omega) % (2 * Math.PI);
      r.omega *= .986;
      if (r.ride === 'sled') r.angle += (Math.atan2(v.y, Math.max(2, v.x)) * .55 - r.angle) * .1;
      return;
    }
    r.flipAt = -Infinity;
    if (r.airborne && r.airTicks > 6) {
      const error = Math.abs(Math.atan2(Math.sin(r.angle - slope), Math.cos(r.angle - slope)));
      if (r.ride === 'board' && error > W.headFirst && r.airTicks > 30 && !this.sim.terrain.isPowderAt(g.x)) {
        this.leaveFor(g, r);
        this.sim.killGary('Landed a perfect headstand. Briefly.', 'splat', g);
        return;
      }
      const tolerance = W.boardTolerance + (this.sim.mode === 'casual' ? W.casualTolerance : 0);
      if ((r.ride === 'board' && error > tolerance) || g.prevVel.y > W.wreckFall) {
        if (r.ride === 'board' && this.sim.terrain.isPowderAt(g.x)) {
          this.spray(g.x, g.feetY, 'snow');
          r.tumbleUntil = now + W.remountMs;
          r.airborne = false;
          r.airTicks = r.omega = r.angle = 0;
          Body.setVelocity(g.body, { x: W.pushOff, y: 0 });
          g.say('powder tastes cold.', 900, 'startled');
          if (r.flipPending) {
            r.flipPending = false;
            this.flipResult = { score: 2, at: now };
            this.sim.emit({ type: 'resortBeat', kind: 'flipFlub', x: g.x, y: g.feetY });
          }
          return;
        }
        this.leaveFor(g, r, true);
        return;
      }
      r.landedAt = now;
      this.sim.emit({ type: 'powderLand', x: g.x, y: g.feetY });
      if (r.ride === 'board' && r.airTicks > 24) {
        if (slot === 1) this.sim.boostZeal(.15);
        this.sim.powers.refund(W.trickFaith, slot);
        g.say('first try.', 900, 'thanks');
        if (r.flipPending) {
          r.flipPending = false;
          this.flipResult = { score: 10, at: now };
          this.sim.emit({ type: 'resortBeat', kind: 'flipStomp', x: g.x, y: g.feetY });
        }
      }
    }
    r.airTicks = r.omega = 0;
    r.airborne = false;
    r.angle = slope;
    const limit = now < r.brakingUntil ? W.safeImpact : W.rideLimit;
    const vx = clamp(v.x < W.pushOff ? v.x + .14 : v.x * (1 + g.body.frictionAir - W.rideDrag), -W.rideLimit, limit);
    Body.setVelocity(g.body, { x: vx, y: v.y });
    for (const x of resort.jumps) {
      const assisted = x !== resort.escapeRamp;
      if (r.usedLips.has(x) || g.x < x || g.x > x + 42 || vx < (assisted ? W.pushOff : 6.5)) continue;
      r.usedLips.add(x);
      const speed = x === resort.bridgeRamp ? W.rideLimit : assisted ? Math.max(W.rampSpeed, vx) : vx;
      const launch = W.rampLift * clamp(speed / 9.5, .45, 1.35);
      Body.setVelocity(g.body, { x: speed, y: -launch });
      g.lastGroundAt = -Infinity;
      if (r.ride === 'board') {
        const flip = resort.boardFlips.find(f => f.x === x);
        r.omega = flip ? W.flipSpin * flip.spin : .022;
        if (flip) {
          r.flipAt = now;
          r.flipDirection = Math.sign(flip.spin);
          r.flipPending = true;
          g.say(flip.line, 950, 'lure');
          this.sim.emit({ type: 'resortBeat', kind: 'flipLaunch', x: g.x, y: g.y, intensity: flip.spin < 0 ? 1 : 0.6 });
        }
      }
      if (x === resort.jumps[0]) {
        this.sim.emit({ type: 'resortBeat', kind: 'ravineLaunch', x: g.x, y: g.y });
      } else if (x === resort.bridgeRamp) {
        this.sim.emit({ type: 'resortBeat', kind: 'bridgeLaunch', x: g.x, y: g.y });
      }
      this.sim.emit({ type: 'iceSurf', x: g.x, y: g.y });
      break;
    }
  }
}
