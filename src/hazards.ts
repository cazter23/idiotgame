import Phaser from 'phaser';
import { CAT, GARY } from './config';
import type { BearDef, BoulderZoneDef, ChasmDef, PondDef, Pt } from './level';
import type { Gary } from './gary';
import type { Terrain } from './terrain';

/** What hazards need from the game. */
export interface Ctx {
  host: Phaser.Scene;
  gary: Gary;
  terrain: Terrain;
  killGary(cause: string): void;
  addHazard(h: Hazard): void;
  message(text: string): void;
}

/**
 * Anything Gary can become obsessed with. Hazards are only half the danger:
 * the other half is Gary actively seeking them out.
 */
export interface Hazard {
  readonly kind: 'pond' | 'bear' | 'chasm' | 'boulder';
  readonly lureText: string;
  readonly lureRadius: number;
  /** World x used for "is it ahead of Gary" and passing checks. */
  ignoredUntil: number;
  passed: boolean;
  removed: boolean;
  lurePoint(): Pt;
  alluring(now: number): boolean;
  checkPassed(g: Gary): void;
  /**
   * Called every frame Gary is obsessed with this hazard. The hazard can steer
   * him. Returns true while Gary is actually "engaging" (in mortal danger).
   */
  obsess(g: Gary, now: number): boolean;
  update(now: number, dt: number): void;
  draw(g: Phaser.GameObjects.Graphics, now: number): void;
  /** Drawn in front of Gary (e.g. water). */
  drawFront?(g: Phaser.GameObjects.Graphics, now: number): void;
  /** Called when Gary respawns. */
  reset(): void;
}

// ---------------------------------------------------------------- Pond

export class Pond implements Hazard {
  readonly kind = 'pond';
  readonly lureText = 'ooh... fishies!';
  readonly lureRadius = 300;
  ignoredUntil = 0;
  passed = false;
  removed = false;
  private bubbles: { x: number; y: number; born: number }[] = [];
  /** Water shape: the surface line, then back along the pond floor. */
  private poly: Pt[] = [];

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
      g.say('*gulp*', 900);
    }
    if (!g.inWater) g.diving = false;
    if (g.diving) g.drive = 0;
    return g.inWater && g.diving;
  }

  update(now: number, dt: number) {
    const g = this.ctx.gary;
    if (g.state === 'dead') return;
    if (!this.contains(g.x, g.y)) return;
    g.inWater = true;
    if (now < g.waterGraceUntil) return;
    const body = g.body;
    const m = this.ctx.host.matter.body;
    const v = body.velocity;
    const k = dt / (1000 / 60); // steps this frame
    let vx = v.x * Math.pow(0.94, k);
    let vy = v.y * Math.pow(0.88, k);
    if (g.diving && g.target === this) {
      // Down he goes, on purpose.
      vy += 0.12 * k;
      g.drown += dt / 3500;
      if (Math.random() < dt / 180) this.bubbles.push({ x: g.x + (Math.random() - 0.5) * 10, y: g.y - 10, born: now });
    } else {
      // Not obsessed: he floats and doggy-paddles.
      const floatY = this.def.surfaceY - 6;
      if (g.y > floatY) vy -= 0.45 * k;
    }
    m.setVelocity(body, { x: vx, y: vy });
    if (g.drown >= 1) this.ctx.killGary('Went looking for fish. Found none.');
  }

  drawFront(gr: Phaser.GameObjects.Graphics, now: number) {
    const { x1, x2, surfaceY } = this.def;
    gr.fillStyle(0x2f7fc8, 0.5);
    gr.fillPoints(this.poly, true);
    gr.lineStyle(3, 0xbfe6ff, 0.9);
    const wob = Math.sin(now / 300) * 2;
    gr.lineBetween(x1 + 8, surfaceY + wob, x2 - 8, surfaceY - wob);
  }

  draw(gr: Phaser.GameObjects.Graphics, now: number) {
    const { surfaceY } = this.def;
    // A fish, the whole reason any of this happens.
    const fx = this.midX + Math.sin(now / 900) * 50;
    const fy = surfaceY + 45;
    gr.fillStyle(0xff9b42, 1);
    gr.fillEllipse(fx, fy, 22, 10);
    const tail = Math.cos(now / 900) > 0 ? -1 : 1;
    gr.fillTriangle(fx + tail * 10, fy, fx + tail * 18, fy - 6, fx + tail * 18, fy + 6);
    this.bubbles = this.bubbles.filter((b) => now - b.born < 1200);
    gr.lineStyle(2, 0xffffff, 0.8);
    for (const b of this.bubbles) {
      const t = (now - b.born) / 1200;
      gr.strokeCircle(b.x + Math.sin(t * 9) * 3, Math.max(this.def.surfaceY + 4, b.y - t * 60), 3 + t * 2);
    }
  }

  reset() {
    this.bubbles = [];
  }
}

// ---------------------------------------------------------------- Bear

export class Bear implements Hazard {
  readonly kind = 'bear';
  readonly lureText = 'BEAR!! HUG!!';
  readonly lureRadius = 330;
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: MatterJS.BodyType;
  private dir = 1;
  scaredUntil = 0;
  private fleeDir = 1;
  private mauling = false;

  constructor(
    private ctx: Ctx,
    readonly def: BearDef,
  ) {
    this.body = ctx.host.matter.add.rectangle((def.minX + def.maxX) / 2, def.y, 74, 44, {
      chamfer: { radius: 16 },
      density: 0.004,
      friction: 0.05,
      frictionStatic: 0,
      label: 'bear',
    });
    ctx.host.matter.body.setInertia(this.body, Infinity);
  }

  get x() {
    return this.body.position.x;
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring(now: number) {
    return now > this.scaredUntil;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.maxX + 110 && g.x > this.x + 80) this.passed = true;
  }

  scare(now: number, fromX: number) {
    if (now < this.scaredUntil) return;
    this.scaredUntil = now + 4000;
    this.fleeDir = this.x >= fromX ? 1 : -1;
    this.ctx.message('The bear is spooked and runs off.');
  }

  obsess(g: Gary): boolean {
    const d = Phaser.Math.Distance.Between(g.x, g.y, this.x, this.body.position.y);
    if (d < GARY.radius + 44 && !this.mauling) {
      this.mauling = true;
      this.ctx.killGary('Tried to hug a bear.');
    }
    return d < 130;
  }

  private driveVx = 0;

  /** Per physics step. */
  step() {
    const v = this.body.velocity;
    this.ctx.host.matter.body.setVelocity(this.body, { x: this.driveVx, y: v.y });
  }

  update(now: number) {
    let vx: number;
    if (now < this.scaredUntil) {
      vx = this.fleeDir * 3;
      const lo = this.def.minX - 150;
      const hi = this.def.maxX + 150;
      if ((this.x < lo && this.fleeDir < 0) || (this.x > hi && this.fleeDir > 0)) vx = 0;
    } else {
      if (this.x > this.def.maxX) this.dir = -1;
      if (this.x < this.def.minX) this.dir = 1;
      vx = this.dir * 0.8;
    }
    this.driveVx = vx;
  }

  draw(gr: Phaser.GameObjects.Graphics, now: number) {
    const { x, y } = this.body.position;
    const scared = now < this.scaredUntil;
    const face = scared ? this.fleeDir : this.dir;
    const bob = Math.sin(now / 160) * 1.5;
    gr.fillStyle(0x6b4423, 1);
    gr.fillRoundedRect(x - 37, y - 22 + bob, 74, 44, 16);
    // ears
    gr.fillCircle(x + face * 18, y - 22 + bob, 9);
    gr.fillCircle(x + face * 34, y - 18 + bob, 8);
    // snout
    gr.fillStyle(0xc69c6d, 1);
    gr.fillCircle(x + face * 36, y - 2 + bob, 11);
    gr.fillStyle(0x000000, 1);
    gr.fillCircle(x + face * 44, y - 4 + bob, 3.5);
    // eye
    gr.fillStyle(0xffffff, 1);
    gr.fillCircle(x + face * 24, y - 10 + bob, scared ? 6 : 4);
    gr.fillStyle(0x000000, 1);
    gr.fillCircle(x + face * 25, y - 10 + bob, 2.2);
    if (scared) {
      gr.lineStyle(2, 0xffffff, 0.9);
      gr.lineBetween(x - face * 50, y - 10, x - face * 62, y - 10);
      gr.lineBetween(x - face * 48, y + 2, x - face * 64, y + 2);
    }
  }

  reset() {
    const m = this.ctx.host.matter.body;
    m.setPosition(this.body, { x: (this.def.minX + this.def.maxX) / 2, y: this.def.y }, false);
    m.setVelocity(this.body, { x: 0, y: 0 });
    this.scaredUntil = 0;
    this.mauling = false;
  }
}

// ---------------------------------------------------------------- Chasm

export class Chasm implements Hazard {
  readonly kind = 'chasm';
  readonly lureText = 'SHINY!!';
  readonly lureRadius = 380;
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly bridge: MatterJS.BodyType;

  constructor(
    private ctx: Ctx,
    readonly def: ChasmDef,
  ) {
    const w = def.x2 - def.x1;
    this.bridge = ctx.host.matter.add.rectangle(def.x1 + w / 2, def.topY + 5, w + 8, 10, {
      isStatic: true,
      friction: 0.9,
      label: 'bridge',
      collisionFilter: { category: CAT.bridge, mask: 0xffffffff, group: 0 },
    });
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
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
      g.say('wheee!', 1200);
      g.phaseBridgeUntil = now + 700;
      this.ctx.host.matter.body.setVelocity(g.body, { x: 0, y: -4.5 });
    }
    return inside;
  }

  update() {
    const g = this.ctx.gary;
    if (g.state === 'dead') return;
    const { x1, x2, floorY } = this.def;
    if (g.x > x1 && g.x < x2 && g.y + GARY.radius > floorY - 16) {
      this.ctx.killGary(g.target === this ? 'Jumped in after a shiny thing.' : 'Fell onto the spikes.');
    }
  }

  draw(gr: Phaser.GameObjects.Graphics, now: number) {
    const { x1, x2, topY, floorY } = this.def;
    // spikes
    gr.fillStyle(0xd9d9d9, 1);
    for (let sx = x1 + 4; sx < x2 - 4; sx += 18) {
      gr.fillTriangle(sx, floorY, sx + 9, floorY - 22, sx + 18, floorY);
    }
    // the shiny thing
    const glint = 0.6 + 0.4 * Math.sin(now / 150);
    gr.fillStyle(0xffd700, 1);
    gr.fillCircle(this.midX, floorY - 26, 9);
    gr.lineStyle(2, 0xffffff, glint);
    gr.lineBetween(this.midX - 16, floorY - 26, this.midX + 16, floorY - 26);
    gr.lineBetween(this.midX, floorY - 42, this.midX, floorY - 10);
    // rope bridge
    gr.fillStyle(0x9c6b3c, 1);
    for (let px = x1; px < x2; px += 16) gr.fillRect(px + 1, topY, 13, 8);
    gr.lineStyle(2, 0xd8b07a, 1);
    gr.lineBetween(x1, topY - 26, x1, topY + 6);
    gr.lineBetween(x2, topY - 26, x2, topY + 6);
    gr.beginPath();
    gr.moveTo(x1, topY - 24);
    const sag = 14;
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      gr.lineTo(x1 + (x2 - x1) * t, topY - 24 + Math.sin(t * Math.PI) * sag);
    }
    gr.strokePath();
  }

  reset() {}
}

// ---------------------------------------------------------------- Boulders

let boulderId = 0;

export class RollingBoulder implements Hazard {
  readonly kind = 'boulder';
  readonly lureText = 'BALL!!';
  readonly lureRadius = 260;
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: MatterJS.BodyType;
  readonly id = boulderId++;
  private born: number;

  constructor(
    private ctx: Ctx,
    x: number,
    y: number,
    readonly radius: number,
    readonly godMade: boolean,
    now: number,
    density = 0.005,
  ) {
    this.born = now;
    this.body = ctx.host.matter.add.circle(x, y, radius, {
      density,
      friction: 0.05,
      frictionAir: 0.002,
      restitution: 0.15,
      label: godMade ? 'godBoulder' : 'boulder',
    });
  }

  get x() {
    return this.body.position.x;
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring() {
    const v = this.body.velocity;
    return !this.removed && Math.hypot(v.x, v.y) > 1.2;
  }

  checkPassed(g: Gary) {
    if (this.x < g.x - 80) this.passed = true;
  }

  obsess(g: Gary): boolean {
    return Phaser.Math.Distance.Between(g.x, g.y, this.x, this.body.position.y) < this.radius + 70;
  }

  update(now: number) {
    if (this.removed) return;
    if (now - this.born > 30000 || this.body.position.y > 3600) this.destroy();
  }

  destroy() {
    if (this.removed) return;
    this.removed = true;
    this.ctx.host.matter.world.remove(this.body);
  }

  draw(gr: Phaser.GameObjects.Graphics) {
    if (this.removed) return;
    const { x, y } = this.body.position;
    const a = this.body.angle;
    gr.fillStyle(this.godMade ? 0x8a8fa8 : 0x7d7468, 1);
    gr.fillCircle(x, y, this.radius);
    gr.lineStyle(3, 0x3b3631, 1);
    gr.strokeCircle(x, y, this.radius);
    gr.lineBetween(x, y, x + Math.cos(a) * this.radius * 0.7, y + Math.sin(a) * this.radius * 0.7);
    gr.fillStyle(0x3b3631, 1);
    gr.fillCircle(x + Math.cos(a + 2) * this.radius * 0.45, y + Math.sin(a + 2) * this.radius * 0.45, 3);
    if (this.godMade) {
      gr.lineStyle(2, 0xfff3a0, 0.7);
      gr.strokeCircle(x, y, this.radius + 4);
    }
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
    const inside = g.state !== 'dead' && g.x > this.def.fromX && g.x < this.def.toX;
    if (inside && !this.wasInside) {
      this.nextAt = now + 1500;
      this.ctx.message('Rumbling from up the slope...');
    }
    this.wasInside = inside;
    if (!inside || now < this.nextAt) return;
    const r = Phaser.Math.Between(18, 30);
    const b = new RollingBoulder(this.ctx, this.def.spawn.x + Phaser.Math.Between(-20, 20), this.def.spawn.y - r, r, false, now);
    this.ctx.host.matter.body.setVelocity(b.body, { x: -2, y: 0 });
    this.ctx.addHazard(b);
    this.nextAt = now + Phaser.Math.Between(this.def.minGapMs, this.def.maxGapMs);
  }

  reset() {
    this.wasInside = false;
  }
}
