import Matter from 'matter-js';
import { CAT, GARY, POWERS, TICK_MS, WIPEOUT as W } from './config';
import { Avalanche, RollingBoulder } from './hazards';
import { resort } from './levels/resort';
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
type Ride = 'sled' | 'board' | 'chair' | 'ball';
type Prop = 'scenery' | 'rock' | 'branch' | 'bear' | 'hut' | 'fence' | 'tree' | 'gate';
const { Body } = Matter;
const lake = resort.lake;
const lift = resort.rides[1];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function cableY(x: number) {
  const t = (x - lift.x) / (lift.end - lift.x);
  return resort.cable.startY + (resort.cable.endY - resort.cable.startY) * t - 170 - 140 * Math.sin(t * Math.PI);
}

/** The resort uses the same Gary body throughout, so all equipped powers keep their normal targets. */
export class WinterRun {
  ride: Ride | null = null;
  angle = 0;
  previousAngle = 0;
  radius = 0;
  spin = 0;
  previousSpin = 0;
  chairX: number = lift.x;
  previousChairX: number = lift.x;
  swing = 0;
  previousSwing = 0;
  standing = false;
  private liftJolted = false;
  snappedAt = -Infinity;
  tumbleUntil = 0;
  carveUntil = 0;
  brakingUntil = 0;
  landedAt = -Infinity;
  flipAt = -Infinity;
  flipDirection = 0;
  wrecked: { kind: 'sled' | 'board'; x: number; y: number; vx: number; vy: number; angle: number; spin: number; at: number } | null = null;
  submerged = 0;
  crushing = 0;
  private warnings = new Map<number, number>();
  private tempted = new Set<number>();
  private cleared = new Set<number>();
  private turned = false;
  private riverBroken = false;
  riverBrokenAt = -Infinity;
  get crossing() {
    const x = this.sim.gary.x;
    return resort.gaps.some(([a, b]) => x > a - 480 && x < b + 90);
  }
  get guidance() {
    const g = this.sim.gary;
    if (this.submerged) return `↑ ${Math.ceil((W.swimMs - this.submerged) / 1000)}s`;
    if (this.crushing) return `↑ Bail ${Math.ceil((1 - this.crushing) * W.crushMs / 1000)}s`;
    if (this.ride === 'sled' && g.x < resort.rocks[0])
      return this.sim.now < this.brakingUntil || g.body.velocity.x <= W.safeImpact ? '✓ Safe speed' : '← Brake';
    if (this.ride === 'board' && this.airborne) {
      // Show the direction to counter the spin while there's still time to trim.
      if (this.omega > W.flipSpin / 2) return '← Trim';
      if (this.omega < -W.flipSpin / 2) return 'Trim →';
      const tilt = Math.atan2(Math.sin(this.angle), Math.cos(this.angle));
      return Math.abs(tilt) <= W.boardTolerance ? '✓ Level' : tilt > 0 ? '← Trim' : 'Trim →';
    }
    return '';
  }
  get brokenRiver() { return this.riverBroken; }
  get cableStress() {
    return clamp(((this.chairX - lift.x) / (lift.end - lift.x) - W.standAt) / Math.max(.01, W.snapAt - W.standAt), 0, 1);
  }
  omega = 0;
  private airborne = false;
  private exitX = 0;
  private lastCrash = -Infinity;
  private fishJumped = false;
  private fishSeen = false;
  private airTicks = 0;
  private avalancheAnnounced = false;
  private passedFinishGate = false;
  private flipPending = false;
  /** Latest deadpan judge paddle result shown behind the halfpipe landing (10 stomp, 2 powder flub). */
  flipResult: { score: 10 | 2; at: number } | null = null;
  private pickups = new Set<number>();
  private usedLips = new Set<number>();
  private packed = new Set<number>();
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
  get chase() { return this.wave?.state === 'flowing' && this.sim.gary.x < resort.avalancheEndX; }
  rolled(x: number) { return this.packed.has(x); }
  available(x: number) { return !this.pickups.has(x); }

  generation = 0;

  reset(x: number) {
    this.generation++;
    this.ride = null;
    this.angle = this.previousAngle = this.spin = this.previousSpin = this.radius = this.omega = this.submerged = this.airTicks = 0;
    this.airborne = this.standing = this.liftJolted = false;
    this.avalancheAnnounced = this.passedFinishGate = this.flipPending = false;
    this.flipResult = null;
    this.fishSeen = this.fishJumped = x > lake.x + 500;
    this.chairX = this.previousChairX = lift.x;
    this.swing = this.previousSwing = this.tumbleUntil = this.carveUntil = this.brakingUntil = 0;
    this.snappedAt = this.lastCrash = this.landedAt = this.flipAt = -Infinity;
    this.wrecked = null;
    this.debris.length = 0;
    this.pickups.clear();
    this.usedLips.clear();
    this.packed.clear();
    for (const p of this.props) { p.x = p.previousX = p.homeX; p.dir = -1; p.broken = p.hitAt = -Infinity; p.packed = false; }
    for (const [i, d] of this.drifts.entries()) {
      d.depth = 30 + 42 * Math.sin(Math.PI * (i % 10) / 9);
      d.tunnel = d.hard = false;
    }
    this.prepareIce();
    this.crushing = 0;
    this.turned = this.riverBroken = false;
    this.riverBrokenAt = -Infinity;
    this.warnings.clear();
    this.tempted.clear();
    this.cleared.clear();
    // A debug warp or a checkpoint halfway down a run should still be playable.
    for (const r of resort.rides) {
      if (x <= r.x) continue;
      this.pickups.add(r.x);
      if (x < r.end && r.kind === 'chair' && x < lift.x + (lift.end-lift.x)*W.snapAt) {
        this.chairX = x;
        this.mount('chair', r.end, true);
      } else if (x < r.end && r.kind !== 'chair') this.mount(r.kind, r.end, true);
    }
    if (this.ride === 'sled' && x > resort.bridgeGapX && x < resort.river.x) {
      // Restore the speed a successful bridge landing would have carried into the river.
      Body.setVelocity(this.sim.gary.body, { x: W.rampSpeed, y: 0 });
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

  private launchWreckedRide(bounceBack = false) {
    if (this.ride !== 'sled' && this.ride !== 'board') return;
    const { gary: g, now } = this.sim;
    this.wrecked = {
      kind: this.ride,
      x: g.x,
      y: g.feetY,
      vx: bounceBack ? -Math.max(2.5, g.body.velocity.x * 0.35) : Math.max(4.5, g.body.velocity.x * 0.85),
      vy: bounceBack ? -6.5 : -7.5,
      angle: this.angle,
      spin: bounceBack ? -0.18 : 0.16,
      at: now,
    };
  }

  private mount(kind: Ride, end: number, silent = false) {
    const { gary: g, now } = this.sim;
    this.ride = kind;
    this.exitX = end;
    this.angle = this.previousAngle = this.omega = this.airTicks = 0;
    this.airborne = false;
    if (kind === 'ball') {
      this.radius = 35;
      this.spin = this.previousSpin = 0;
      this.sim.emit({ type: 'powderLand', x: g.x, y: g.y });
    }
    if (!silent && kind === 'sled') this.sim.emit({ type: 'resortBeat', kind: 'sledMount', x: g.x, y: g.y });
    if (!silent && kind === 'chair') this.sim.emit({ type: 'resortBeat', kind: 'chairMount', x: g.x, y: g.y });
    if (kind !== 'chair') Body.setVelocity(g.body, { x: Math.max(kind === 'ball' ? 8 : W.pushOff, g.body.velocity.x), y: g.body.velocity.y });
    g.say(({ sled: 'oh sweet. a chair.', chair: 'finally. a sit.', board: "floor's moving.", ball: 'i am winter.' })[kind], 1400);
    g.ignoreImpactUntil = now + W.launchGraceMs;
  }

  private leave(crash = false) {
    const { gary: g, now } = this.sim;
    if (this.ride === 'ball') {
      this.sim.emit({ type: 'snowballSmash', x: g.x, y: g.feetY - this.radius, r: this.radius });
      for (const p of this.props) if (p.packed) {
        this.spray(g.x, g.y - this.radius, 'snow', 4);
        p.packed = false;
      }
      this.crushing = this.radius = 0;
    } else if (this.ride && this.ride !== 'chair') {
      if (crash) this.launchWreckedRide(false);
      this.spray(g.x, g.y, crash ? 'wood' : 'snow', crash ? 10 : 4);
    }
    this.ride = null;
    this.angle = this.omega = 0;
    g.ignoreImpactUntil = Math.max(now + W.launchGraceMs, g.ignoreImpactUntil);
    if (crash) {
      this.lastCrash = now;
      this.tumbleUntil = now + W.remountMs;
      g.daze(now, true);
      Body.setVelocity(g.body, { x: Math.max(4, g.body.velocity.x * .62), y: -6 });
      g.say('that was rented.', 1000, 'startled');
    }
  }

  private releaseChair(snap: boolean, gustDx = 0) {
    const { gary: g, now } = this.sim;
    const push = Math.max(0, W.liftArm * this.omega);
    this.leave();
    this.snappedAt = now;
    this.sim.emit({ type: 'corniceCrack', x: this.chairX, y: cableY(this.chairX) });
    this.sim.emit({ type: 'resortBeat', kind: snap ? 'chairSnap' : 'chairSave', x: this.chairX, y: cableY(this.chairX) });
    const launchVx = clamp(W.liftSpeed + push + Math.max(0, gustDx) * 4.5, W.chairPush, W.rideLimit);
    const launchVy = -W.chairLift - push * .45;
    Body.setVelocity(g.body, { x: snap ? 2.0 : launchVx, y: snap ? -1.2 : launchVy });
    g.lastGroundAt = -Infinity;
    g.say(snap ? 'i broke the sky.' : 'i can see my house!', 1300, 'jump');
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    const g = this.sim.gary;
    const reach = POWERS.gust.radius;
    for (const d of this.drifts) {
      if (d.depth <= 0 || Math.hypot(d.x - x, this.sim.heightAt(d.x) - d.depth / 2 - y) > reach) continue;
      d.depth = Math.max(0, d.depth - strength * 9);
      this.sim.emit({ type: 'powderLand', x: d.x, y: this.sim.heightAt(d.x) - d.depth });
    }
    const distance = Math.hypot(x - g.x, y - g.y);
    const force = distance > reach ? 0 : strength * (1 - .5 * distance / reach);
    if (strength > 3) for (const p of this.props) {
      if (p.kind === 'bear' && p.broken < 0 && Math.hypot(p.x-x, this.sim.heightAt(p.x)-30-y) < reach) {
        p.broken = this.sim.now;
        this.sim.emit({type: 'powderLand', x: p.x, y: this.sim.heightAt(p.x)});
      }
    }
    if (!g.alive || force < .2) return;
    // Allow a snappy rescue out of the soup, clearing any floe edge directly overhead or ahead.
    if (this.submerged && -dy * force > 1.8) {
      for (const f of this.floes) {
        if (Math.abs(f.x - g.x) < lake.width * .85) this.shatter(f);
      }
      Body.setVelocity(g.body, { x: clamp(dx * 7.5 + 3.5, -8, 10), y: -11.5 });
    }
    // A forward save after Gary turns around should carry him onto the river crust.
    if (this.ride === 'sled' && this.turned && g.x < resort.river.x && dx * force > 2) {
      Body.setVelocity(g.body, { x: Math.max(W.rampSpeed, g.body.velocity.x), y: g.body.velocity.y });
      g.facing = 1;
    }
    if (this.ride === 'chair') {
      this.omega = clamp(this.omega + dx * force * .0045, -.085, .085);
      if (-dy * force > 2.4) this.releaseChair(false, dx);
    } else if (this.ride === 'ball' && -dy * force > 2) {
      this.leave();
      Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, W.snowSpeed), y: Math.min(g.body.velocity.y, -W.snowLift) });
      g.trialLaunch('snow');
    } else if (this.ride === 'board' && (this.airborne || g.body.velocity.y < -1)) {
      this.omega = clamp(this.omega + dx * force * W.boardTorque, -.11, .11);
    } else if ((this.ride === 'sled' || this.ride === 'board') && dx < -0.25) {
      Body.setVelocity(g.body, { x: clamp(g.body.velocity.x, W.pushOff, W.safeImpact), y: g.body.velocity.y });
      this.brakingUntil = this.sim.now + W.brakeMs;
      this.spray(g.x + 12, g.feetY, 'snow', 5);
    }
  }

  private liftTick() {
    const { gary: g, now } = this.sim;
    this.chairX += W.liftSpeed;
    const t = (this.chairX - lift.x) / (lift.end - lift.x);
    // Oncoming bear passenger startles Gary mid-crossing with a playful forward sway.
    if (!this.liftJolted && t >= 0.32) {
      this.liftJolted = true;
      this.omega += .02;
      g.say('! BEAR ON LIFT!!', 1000, 'lure');
    }
    if (t >= W.standAt - .08 && !this.warnings.has(lift.x)) {
      this.warnings.set(lift.x, now);
      g.say('?', 570, 'notice');
    }
    if (!this.standing && t >= W.standAt) {
      this.standing = true;
      this.omega += .034;
      g.say('! MARMOT!! HI!!', 1300, 'lure');
      this.sim.message('Cable fraying! Swing forward and Gust up, or catch him on Nimbus.', 2200);
      this.sim.emit({ type: 'corniceCrack', x: g.x, y: g.y });
    }
    this.omega = (this.omega - .0038 * Math.sin(this.swing)) * .992;
    this.swing = clamp(this.swing + this.omega, -1.2, 1.2);
    if (Math.abs(this.swing) >= 1.2) this.omega *= -.45;
    const x = this.chairX + W.liftArm * Math.sin(this.swing);
    const y = cableY(this.chairX) + W.liftArm * Math.cos(this.swing) + GARY.radius;
    Body.setPosition(g.body, { x, y });
    Body.setVelocity(g.body, { x: 0, y: 0 });
    g.ignoreImpactUntil = now + W.launchGraceMs;
    if (t >= W.snapAt) this.releaseChair(true);
  }

  private shatter(f: WinterRun['floes'][number]) {
    if (f.broken) return;
    f.broken = f.body.isSensor = true;
    f.brokenAt = this.sim.now;
    // Move the invisible collider clear of the water, including any cached contact pairs.
    Body.setPosition(f.body, { x: f.x, y: lake.y + 500 });
    this.spray(f.x, lake.y, 'ice');
    this.sim.emit({ type: 'resortBeat', kind: 'floeBreak', x: f.x, y: lake.y });
  }

  private lakeTick() {
    const { gary: g, now } = this.sim;
    for (const f of this.floes) {
      if (f.broken) continue;
      const besideHole = this.floes.some(other => other.broken && Math.abs(other.home - f.home) === lake.width);
      f.x = f.home + (besideHole ? 13 * Math.sin(now * W.driftSpeed + f.home) : 0);
      const pillar = this.sim.powers.pillars.find(p => Math.abs(p.x - f.x) < 75 && p.h > 5);
      const liftBy = pillar ? Math.min(70, pillar.h * .6) : 0;
      const contact = Math.abs(g.x - f.x) < lake.width * .5 + 6 && Math.abs(g.feetY - (lake.y + f.offset)) < 14;
      if (contact && !f.landed) {
        if (!f.cracks) this.sim.emit({ type: 'corniceCrack', x: f.x, y: lake.y });
        f.cracks += g.prevVel.y > W.iceBreak || (this.fishJumped && g.prevVel.y > 5.5) || this.ride === 'ball' ? 1 : .1;
      }
      f.landed = contact;
      if (contact) {
        const isWeak = resort.weakIce.some(n => this.floes[n] === f);
        f.cracks += isWeak ? .0085 : .0045;
        // Keep Gary gliding briskly across the ice floes instead of bogging down to 0.7 px/tick.
        if (!this.ride && g.body.velocity.x >= 0 && g.body.velocity.x < 2.6) {
          Body.setVelocity(g.body, { x: g.body.velocity.x + .12, y: g.body.velocity.y });
        }
      }
      if (f.cracks >= 1) { this.shatter(f); continue; }
      const wave = f.cracks ? Math.sin(now * .004 + f.x) * 3 : 0;
      f.offset += ((contact ? 4 : 0) + wave - liftBy - f.offset) * .12;
      f.tilt += (((pillar ? f.x - pillar.x : 0) * .006 + (contact ? (g.x - f.x) * .0008 : 0)) - f.tilt) * .12;
      Body.setPosition(f.body, { x: f.x, y: lake.y + 12 + f.offset });
      Body.setAngle(f.body, f.tilt);
    }
    const inLake = this.overLake(g.x);
    if (inLake && !this.fishSeen && g.x > lake.x + 80) {
      this.fishSeen = true;
      g.say('?', 600, 'notice');
    }
    if (inLake && !this.fishJumped && g.x > lake.x + 440 && g.grounded(now)) {
      this.fishJumped = true;
      g.say('FISH!! COME HERE!!', 1200, 'lure');
      Body.setVelocity(g.body, { x: g.body.velocity.x, y: -7 });
      g.lastGroundAt = -Infinity;
    }
    if ((inLake && g.feetY > lake.y + 27) || (this.overRiver(g.x) && g.feetY > resort.river.y + 30)) {
      if (!this.submerged) {
        if (this.ride) this.leave();
        g.say('the floor is soup!', 1400, 'startled');
        this.sim.message('Thin ice! Gust Gary up and out!', W.swimMs);
        this.sim.emit({ type: 'resortBeat', kind: 'submerge', x: g.x, y: g.y });
      }
      this.submerged += TICK_MS;
      if (this.submerged >= W.swimMs) this.sim.killGary('The fish declined the invitation.', 'drowned');
      else if (g.body.velocity.y > 0) Body.setVelocity(g.body, { x: g.body.velocity.x * .94, y: g.body.velocity.y * .55 });
    } else this.submerged = 0;
  }

  private overRiver(x: number) {
    return x > resort.river.x && x < resort.river.end;
  }

  private riverTick() {
    const { gary: g, now } = this.sim;
    const { y } = resort.river;
    if (this.riverBroken || !this.overRiver(g.x) || g.feetY < y || g.previousFeetY > y + 6) return;
    if (g.body.velocity.x < W.skimSpeed || g.body.velocity.y > W.iceBreak || this.radius >= W.cabinRadius) {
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

  /** A sighting, followed by a decision. The first warning stays armed if Gary backs up. */
  private announce(x: number, line: string, help: string) {
    const { gary: g, now } = this.sim;
    const range = this.ride ? W.warningDistance : clamp(g.body.velocity.x * 100, 480, W.warningDistance);
    if (x < g.x || this.tempted.has(x)) return false;
    if (!this.warnings.has(x) && x - g.x > range) return false;
    const seen = this.warnings.get(x);
    if (seen === undefined) {
      this.warnings.set(x, now);
      if (!this.crushing && !this.wave?.burial) g.say('?', 500, 'notice');
    } else if (now - seen >= 500) {
      this.tempted.add(x);
      if (!this.crushing && !this.wave?.burial) {
        g.say(line, 1100, 'lure');
        this.sim.message(help, 1650);
      }
      return true;
    }
    return false;
  }

  private risks() {
    const { gary: g, now } = this.sim;
    for (const [a, b, floor] of resort.gaps) {
      if (g.x > a && g.x < b && g.feetY >= floor - 45 && !g.inRespawnProtection(now)) {
        if (a !== resort.river.x) {
          this.launchWreckedRide(false);
          this.ride = null;
          this.spray(g.x, floor - 28, 'ice', 14, 36, 22, 0);
          this.spray(g.x, floor - 36, 'snow', 8, 36, 18, 0);
          this.sim.emit({ type: 'snowballSmash', x: g.x, y: floor - 30, r: 58 });
          Body.setVelocity(g.body, { x: g.body.velocity.x * 0.35, y: -3.6 });
        }
        this.sim.killGary('Discovered the bottom of a bottomless crevasse.', 'spiked');
        return;
      }
      if (a === resort.liftGapX || a === resort.river.x) continue;
      if (a === resort.bridgeGapX) {
        this.announce(a, '! BRIDGE!! RACE!!', 'Missing planks ahead. Launch from the broken end!');
      } else if (this.announce(a, '! BIG JUMP!!', 'Crevasse ahead. Lift off or catch Gary with Nimbus!') && this.ride === 'board') {
        Body.setVelocity(g.body, { x: Math.max(8, g.body.velocity.x), y: g.body.velocity.y });
      }
    }
    if (this.chase && g.x >= resort.bridgeLanding && !this.turned && g.grounded(now) && this.announce(resort.turnBackX, '! WAIT FOR ME!!', 'Gary is turning back! Gust him away from the wave.')) {
      this.turned = true;
      Body.setVelocity(g.body, { x: -2, y: g.body.velocity.y });
      g.facing = -1;
    }
    for (const p of this.props) {
      if (p.broken >= 0 || (this.ride === 'ball' && this.radius >= W.cabinRadius)) continue;
      if (p.kind === 'scenery') continue;
      if (p.kind === 'tree') this.announce(p.homeX, '! CHRISTMAS TREE!!', 'Practice pine! Gust back to slow the sled.');
      if (p.kind === 'rock') this.announce(p.homeX, '! PET ROCK!!', 'Brake or jump the boulder!');
      if (p.kind === 'bear' && this.announce(p.homeX, '! BEAR!! HUG!!', 'Gust the bear away or roll through it!') && this.ride && g.grounded(now)) {
        Body.setVelocity(g.body, { x: Math.max(g.body.velocity.x, 9), y: g.body.velocity.y });
      }
    }
  }

  private scenery() {
    const { gary: g, now } = this.sim;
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
    for (const d of this.drifts) {
      if (d.depth <= 0) continue;
      const y = this.sim.heightAt(d.x);
      if (this.sim.powers.pillars.some(p => p.phase === 'rise' && Math.abs(p.x - d.x) < 70)) {
        d.depth = 0;
        this.sim.emit({ type: 'snowballSmash', x: d.x, y, r: 35 });
      } else if (Math.abs(g.x - d.x) < 19 && g.feetY > y - d.depth && !d.hard) {
        if (!d.tunnel) {
          d.tunnel = true;
          this.sim.emit({ type: 'powderLand', x: d.x, y: y - d.depth });
        }
        if (!this.ride && g.grounded(now) && g.body.velocity.x > 0)
          Body.setVelocity(g.body, { x: g.body.velocity.x * (g.body.velocity.x > 3 ? .96 : W.tunnelDrag), y: g.body.velocity.y });
      }
    }
    for (const p of this.props) {
      if (p.broken >= 0) continue;
      const front = wave?.state === 'flowing' && wave.frontX >= p.x && p.x >= wave.def.ridgeX;
      if (!front && p.kind === 'scenery') continue;
      const hitReach = p.kind === 'rock' ? 38 : p.kind === 'tree' ? 32 : 22;
      if (!front && Math.abs(p.x - g.x) > Math.max(hitReach, this.radius)) continue;
      const y = this.sim.heightAt(p.x);
      const gate = p.kind === 'gate';
      const hut = p.kind === 'hut';
      const big = this.ride === 'ball' && this.radius >= W.cabinRadius;
      if (!front) {
        const clearance = y - g.feetY;
        if (clearance > (hut ? 115 : gate ? 110 : p.kind === 'tree' ? 95 : p.kind === 'branch' ? 108 : p.kind === 'rock' ? 56 : 68)) continue;
        if (p.kind === 'branch' && !this.ride) continue;
        if (p.kind === 'branch' && clearance < 10 && g.body.velocity.x <= W.safeImpact) continue;
        if (gate && g.feetY >= y - 12 && this.drifts.some(d => Math.abs(d.x - p.x) < 20 && d.depth > 45)) continue;
        if (hut && !big) continue;
        if (!big && (p.kind === 'tree' || p.kind === 'rock' || p.kind === 'bear')) {
          if (this.cleared.has(p.homeX)) continue;
          const warned = now - (this.warnings.get(p.homeX) ?? now) >= 1200;
          if (p.homeX === resort.trees[0] && g.body.velocity.x > W.safeImpact) {
            this.cleared.add(p.homeX);
            p.hitAt = now;
            this.spray(p.x, y - 80, 'pine');
            this.spray(p.x, y - 50, 'snow');
            this.tumbleUntil = now + W.remountMs;
            Body.setVelocity(g.body, { x: W.pushOff, y: -W.pushOff });
            g.say('tree hugged back.', 900, 'startled');
            this.sim.message('Practice pine! Gust back before the rock.', 1500);
            return;
          }
          if (warned && !g.inRespawnProtection(now) && (p.kind === 'bear' || (g.body.velocity.x > W.safeImpact && now >= this.brakingUntil))) {
            p.hitAt = now;
            if (p.kind === 'bear') {
              this.launchWreckedRide(true);
              this.ride = null;
              this.sim.killGary('The bear declined a moving hug.', 'mauled');
            } else {
              // Cartoon face-first slam: rebound backwards off the front face instead of clipping through!
              const impactVx = g.body.velocity.x;
              this.launchWreckedRide(true);
              this.ride = null;
              if (p.kind === 'tree') {
                // Shaking pine canopy: fluttering evergreen sprigs, brown pinecones, and cascading bough snow.
                this.spray(p.x, y - 92, 'pine', 10, 34, 38, -1.2);
                this.spray(p.x, y - 78, 'cone', 4, 24, 26, -0.8);
                this.spray(p.x, y - 105, 'snow', 9, 36, 32, -0.6);
              } else {
                // Solid granite bonk: bright impact sparks at the front face, jagged stone chips, and snow-cap flakes.
                this.spray(p.x - 24, y - 30, 'spark', 7, 6, 8, -2.5);
                this.spray(p.x - 10, y - 34, 'rock', 10, 20, 18, -2.0);
                this.spray(p.x, y - 54, 'snow', 6, 22, 10, -0.8);
              }
              this.sim.emit(p.kind === 'tree'
                ? { type: 'treeFall', x: p.x, y: y - 30, cleared: 0 }
                : { type: 'snowballSmash', x: p.x, y: y - 30, r: 44 });
              Body.setVelocity(g.body, { x: -clamp(impactVx * 0.42, 2.8, 5.4), y: -4.4 });
              this.sim.killGary(p.kind === 'tree' ? 'Found the only pine with a speed limit.' : 'The rock won the staring contest.', 'splat');
            }
            return;
          }
          if (p.kind !== 'bear') {
            // Forgiving pass (braking, early-warning, or grace): hop cleanly over the shoulder instead of ghosting through stone.
            this.cleared.add(p.homeX);
            this.carveUntil = now + 520;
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
        if (p.kind === 'branch' && this.ride && !big) {
          p.hitAt = now;
          this.leave(true);
          this.spray(p.x, y - 92, 'pine', 8, 28, 14, 1.5);
          this.spray(p.x, y - 98, 'snow', 6, 24, 10, 1.0);
          continue;
        }
      }
      p.broken = now;
      if (!front && this.ride === 'ball') {
        p.packed = true;
        this.radius += hut ? 10 : 6;
        if (p.kind === 'bear') g.say('group hug!', 900, 'babble');
        if (hut) this.sim.emit({ type: 'resortBeat', kind: 'hutSmash', x: p.x, y: y - 40 });
        this.sim.emit({ type: 'powderLand', x: p.x, y });
      } else {
        this.spray(p.x, y - (hut ? 48 : 30), 'wood', hut ? 10 : 5, hut ? 42 : 24, hut ? 32 : 16, 2.5);
        this.spray(p.x, y - (hut ? 62 : 34), hut ? 'snow' : 'paint', hut ? 8 : 5, hut ? 44 : 26, hut ? 22 : 12, 2.8);
        if (!front) {
          const vx = g.body.velocity.x;
          if (this.ride && p.x > 1150 && vx > W.wreckSpeed) this.leave(true);
          else Body.setVelocity(g.body, { x: vx * .94, y: -2 });
        }
      }
    }
  }

  /** Absorb a hard landing with the vehicle, leaving the rest of Gary's impact rules intact. */
  wreck() {
    if (!this.ride || this.ride === 'chair') return false;
    this.leave(true);
    return true;
  }

  tick() {
    this.previousChairX = this.chairX;
    this.previousSwing = this.swing;
    this.previousAngle = this.angle;
    this.previousSpin = this.spin;
    const { gary: g, now } = this.sim;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const bit = this.debris[i];
      const age = now - bit.born;
      if (bit.kind === 'pine') {
        // Pine sprigs flutter gently downward with air drag and sway.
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
    if (this.wrecked) {
      const wr = this.wrecked;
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
      if (now - wr.at > 1500) this.wrecked = null;
    }
    if (!g.alive || this.sim.won) {
      this.ride = null;
      return;
    }
    if (g.trap) { if (this.ride) this.leave(); return; }
    // A player who flew past the seat can still reverse and board it.
    if (!this.ride && g.x > lift.x + 100 && g.x < resort.liftGapX && !this.warnings.has(resort.liftGapX)) {
      this.warnings.set(resort.liftGapX, now);
      this.sim.message('Missed the chair! Gust back to board or chain Nimbus jumps.', 1800);
    }
    // Anchor retries on dry ground before each set piece, even when Gary clears it airborne.
    if (!this.sim.modifiers.ironGary) for (const x of resort.checkpoints) {
      if (g.x >= x && g.previousX < x && x > this.sim.checkpoint.x) {
        this.sim.checkpoint = { x, y: this.sim.heightAt(x) - GARY.radius - 4 };
      }
    }
    for (const p of this.props) {
      if (p.kind !== 'bear' || p.broken >= 0) continue;
      p.previousX = p.x;
      p.x += p.dir * 1.15;
      if (p.x <= p.homeX - 60) { p.x = p.homeX - 60; p.dir = 1; }
      else if (p.x >= p.homeX + 60) { p.x = p.homeX + 60; p.dir = -1; }
    }
    this.risks();
    if (!g.alive) return;
    this.riverTick();
    this.lakeTick();
    if (!g.alive) return;
    this.scenery();
    if (!g.alive) return;
    if (this.chase && !this.avalancheAnnounced) {
      this.avalancheAnnounced = true;
      this.sim.emit({ type: 'resortBeat', kind: 'avalancheStart', x: this.wave?.frontX ?? g.x - 200, y: g.y });
    }
    if (!this.passedFinishGate && g.x >= resort.summitLip - 90 && g.previousX < resort.summitLip - 90) {
      this.passedFinishGate = true;
      this.sim.emit({ type: 'resortBeat', kind: 'finishGate', x: resort.summitLip - 90, y: this.sim.heightAt(resort.summitLip - 90) });
    }
    for (const r of resort.rides) {
      if (!this.available(r.x) || g.x < r.x || g.x > r.x + 100) continue;
      if (g.feetY < this.sim.heightAt(g.x) - 85) continue;
      if (this.ride) continue;
      this.pickups.add(r.x);
      if (now - this.lastCrash > W.remountMs) this.mount(r.kind, r.end);
    }
    if (this.ride === 'chair') {
      this.liftTick();
      return;
    }
    const slope = this.sim.heightAt(g.x) - g.feetY > 28 ? 0 : this.sim.slopeAt(g.x);
    const alongSlope = g.body.velocity.x * Math.tan(slope);
    const ground = now - g.lastGroundAt <= TICK_MS * 1.6 && g.body.velocity.y >= Math.min(0, alongSlope) - 1;
    const v = g.body.velocity;
    for (const x of resort.rolls) {
      if (this.packed.has(x) || g.x < x || g.x > x + 190 || !ground) continue;
      this.packed.add(x);
      if (this.ride !== 'ball') {
        if (this.ride) this.spray(g.x, g.y, 'snow', 5);
        this.mount('ball', resort.rollEndX(x));
      }
    }
    if (!this.ride) return;
    if (g.x >= this.exitX) { this.leave(); return; }
    if (this.ride === 'ball') {
      this.spin = (this.spin + (g.x - g.previousX) / this.radius) % (Math.PI * 2);
      if (ground) this.radius += Math.max(0, g.x - g.previousX) * W.rollGrowth;
      if (this.radius >= W.burstRadius) {
        if (!this.crushing) {
          this.sim.message('Snowball cracking! Gust up to bail!', W.crushMs);
          g.say('! TOO MUCH WINTER!!', W.crushMs, 'startled');
          this.sim.emit({ type: 'corniceCrack', x: g.x, y: g.y });
          this.sim.emit({ type: 'resortBeat', kind: 'ballCrack', x: g.x, y: g.y });
        }
        this.radius = W.burstRadius;
        this.crushing += TICK_MS / W.crushMs;
        if (this.crushing >= 1) {
          this.leave();
          this.sim.killGary('Achieved maximum snow density.', 'snowballed');
          return;
        }
      }
    }
    if (!ground) {
      this.airborne = true;
      this.airTicks++;
      this.angle = (this.angle + this.omega) % (2 * Math.PI);
      this.omega *= .986;
      if (this.ride === 'sled') this.angle += (Math.atan2(v.y, Math.max(2, v.x)) * .55 - this.angle) * .1;
      return;
    }
    this.flipAt = -Infinity;
    if (this.airborne && this.airTicks > 6) {
      const error = Math.abs(Math.atan2(Math.sin(this.angle - slope), Math.cos(this.angle - slope)));
      if (this.ride === 'board' && error > W.headFirst && this.airTicks > 30 && !this.sim.terrain.isPowderAt(g.x)) {
        this.leave();
        this.sim.killGary('Landed a perfect headstand. Briefly.', 'splat');
        return;
      }
      const tolerance = W.boardTolerance + (this.sim.mode === 'casual' ? W.casualTolerance : 0);
      if ((this.ride === 'board' && error > tolerance) || g.prevVel.y > W.wreckFall) {
        if (this.ride === 'board' && this.sim.terrain.isPowderAt(g.x)) {
          // Keep the rental for the real jump even after a messy practice flip.
          this.spray(g.x, g.feetY, 'snow');
          this.tumbleUntil = now + W.remountMs;
          this.airborne = false;
          this.airTicks = this.omega = this.angle = 0;
          Body.setVelocity(g.body, { x: W.pushOff, y: 0 });
          g.say('powder tastes cold.', 900, 'startled');
          if (this.flipPending) {
            this.flipPending = false;
            this.flipResult = { score: 2, at: now };
            this.sim.emit({ type: 'resortBeat', kind: 'flipFlub', x: g.x, y: g.feetY });
          }
          return;
        }
        this.leave(true);
        return;
      }
      this.landedAt = now;
      this.sim.emit({ type: 'powderLand', x: g.x, y: g.feetY });
      if (this.ride === 'board' && this.airTicks > 24) {
        this.sim.boostZeal(.15);
        this.sim.powers.refund(W.trickFaith);
        g.say('first try.', 900, 'thanks');
        if (this.flipPending) {
          this.flipPending = false;
          this.flipResult = { score: 10, at: now };
          this.sim.emit({ type: 'resortBeat', kind: 'flipStomp', x: g.x, y: g.feetY });
        }
      }
    }
    this.airTicks = this.omega = 0;
    this.airborne = false;
    this.angle = slope;
    // Matter supplies gravity along the slope. Replace ordinary boot traction with runner drag.
    const limit = now < this.brakingUntil ? W.safeImpact : W.rideLimit;
    const vx = clamp(v.x < W.pushOff ? v.x + .14 : v.x * (1 + g.body.frictionAir - W.rideDrag), -W.rideLimit, limit);
    Body.setVelocity(g.body, { x: vx, y: v.y });
    for (const x of resort.jumps) {
      const assisted = x !== resort.escapeRamp;
      if (this.usedLips.has(x) || g.x < x || g.x > x + 42 || vx < (assisted ? W.pushOff : 6.5)) continue;
      this.usedLips.add(x);
      const speed = x === resort.bridgeRamp ? W.rideLimit : assisted ? Math.max(W.rampSpeed, vx) : vx;
      const launch = W.rampLift * clamp(speed / 9.5, .45, 1.35);
      Body.setVelocity(g.body, { x: speed, y: -launch });
      g.lastGroundAt = -Infinity;
      if (this.ride === 'board') {
        const flip = resort.boardFlips.find(f => f.x === x);
        this.omega = flip ? W.flipSpin * flip.spin : .022;
        if (flip) {
          this.flipAt = now;
          this.flipDirection = Math.sign(flip.spin);
          this.flipPending = true;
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
