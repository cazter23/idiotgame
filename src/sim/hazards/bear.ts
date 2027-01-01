import Matter from 'matter-js';
import { BEAR, CAT, GARY, POWERS, RAGDOLL, SKILL, SYNERGY, TICK_MS } from '../config';
import type { BearDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES } from '../lines';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type NoticeSteering, type ProjectileSmashTarget } from './hazard';

/** A bear on patrol: "BEAR!! HUG!!" It mauls what's in front of it. Spook it with a gust or a boulder. */
export class Bear implements Hazard {
  readonly kind = 'bear';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return BEAR.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;
  readonly elevated: boolean;
  dir: 1 | -1 = 1;
  scaredUntil = 0;
  fleeDir = 1;
  /** Set when the bear gets Gary. The renderer plays the toss. */
  maulAt = -1e9;
  private driveVx = 0;
  private chronoFrozen = false;

  constructor(
    private ctx: Ctx,
    readonly def: BearDef,
  ) {
    this.lureText = def.lureText?.trim() || 'BEAR!! HUG!!';
    this.dir = def.facing ?? 1;
    const terrainY = ctx.terrain.heightAt((def.minX + def.maxX) / 2);
    this.elevated = def.y < terrainY - 36;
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

  getProjectileSmashTarget(now: number, reason: 'wreckingBall' | 'timeBomb'): ProjectileSmashTarget | null {
    if (this.scared(now)) return null;
    return {
      x: this.body.position.x,
      y: this.body.position.y,
      radius: reason === 'wreckingBall' ? 36 : 38,
      onHit: (hitNow, fromX) => this.scare(hitNow, fromX),
    };
  }

  scare(now: number, fromX: number) {
    if (this.scared(now)) return;
    this.scaredUntil = now + BEAR.scaredMs;
    // It runs away from the nearest alive Gary if one is around, whatever spooked it: never back down the hill through him.
    let nearest: Gary | null = null;
    let nearestD = BEAR.lureRadius * 1.5;
    for (const gr of this.ctx.garys) {
      if (!gr.alive) continue;
      const d = Math.abs(gr.x - this.x);
      if (d < nearestD) {
        nearestD = d;
        nearest = gr;
      }
    }
    const away = nearest ? this.x - nearest.x : this.x - fromX;
    this.fleeDir = away >= 0 ? 1 : -1;
    // Immediately clear Gary + boulder collisions so a direct sky rock lands cleanly on the ground.
    this.body.collisionFilter.mask = 0xffffffff & ~CAT.gary & ~CAT.boulder;
    this.ctx.emit({ type: 'hazardCue', kind: 'bearSpook', x: this.x, y: this.body.position.y });
    this.ctx.message('The bear is spooked and runs off.');
  }

  private tryMaul(g: Gary, now: number) {
    if (this.chronoFrozen || !g.alive || g.inRespawnProtection(now)) return Infinity;
    const dx = g.x - this.x;
    const dy = g.y - this.body.position.y;
    const d = Math.hypot(dx, dy);
    // It only mauls what's in front of it at bear torso/paw height — cleanly jumping over its head is safe.
    const inFront = (Math.sign(dx) || this.facing) === this.facing;
    const reachX = GARY.radius + (inFront ? BEAR.reach : BEAR.backReach);
    const inVerticalReach = dy >= -36 && dy <= 34;
    if (Math.abs(dx) < reachX && inVerticalReach && d < reachX + 4) {
      this.maulAt = now;
      this.ctx.killGary(g.line(CAUSES.mauled), 'mauled', g);
    }
    return d;
  }

  noticeSteering(): NoticeSteering {
    // Rare deliberate hesitation: Gary stops, opens his arms wide, then charges for a hug.
    return { mode: 'stop', act: 'bearArms' };
  }

  obsess(g: Gary, now: number): boolean {
    const d = this.tryMaul(g, now);
    return d < BEAR.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.scared(this.ctx.now)) return false;
    return Math.hypot(g.x - this.x, g.y - this.body.position.y) <= SKILL.clutchBearDist;
  }

  update(now: number) {
    if (this.ctx.powers.isPointInChrono(this.x, this.body.position.y)) {
      this.chronoFrozen = true;
      this.driveVx = 0;
      if (this.scaredUntil > now) this.scaredUntil += TICK_MS;
      Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
      return;
    }
    this.chronoFrozen = false;
    if (this.elevated) {
      Matter.Body.setPosition(this.body, { x: this.body.position.x, y: this.def.y });
      Matter.Body.setVelocity(this.body, { x: this.body.velocity.x, y: 0 });
    }
    // An electrified pillar beside it discharges into the bear once per pillar.
    if (!this.scared(now)) {
      for (const p of this.ctx.powers.pillars) {
        if (p.electrifiedUntil === undefined || now >= p.electrifiedUntil || p.h <= 10) continue;
        if (Math.abs(this.x - p.x) > SYNERGY.pillarZapRadius) continue;
        if (Math.abs(this.body.position.y - p.baseY) > p.h + 60) continue;
        if (p.zappedIds?.has(this.id)) continue;
        (p.zappedIds ??= new Set()).add(this.id);
        this.scare(now, p.x);
        awardSynergy(this.ctx, 'lightningRod', this.x, this.body.position.y, SYNERGY.lightningRodRefund, 'Lightning Rod');
        break;
      }
    }
    // It won't calm down while any Gary is still around (close enough to notice it), so once you've
    // spooked it he can walk past, rather than it turning back on him halfway.
    if (this.scared(now) && this.ctx.garys.some((gr) => gr.alive && Math.abs(gr.x - this.x) < BEAR.lureRadius)) {
      this.scaredUntil = Math.max(this.scaredUntil, now + BEAR.calmMs);
    }
    const scared = this.scared(now);
    // A spooked bear cowers out of his way (the renderer draws it stepping back), so he walks past
    // instead of shoving it up the hill, and sky boulders land cleanly on the ground.
    this.body.collisionFilter.mask = scared ? 0xffffffff & ~CAT.gary & ~CAT.boulder : 0xffffffff;
    if (scared) {
      let vx = this.fleeDir * BEAR.fleeSpeed;
      const lo = this.def.minX - BEAR.fleeRange;
      const hi = this.def.maxX + BEAR.fleeRange;
      if ((this.x < lo && this.fleeDir < 0) || (this.x > hi && this.fleeDir > 0)) vx = 0;
      // Don't run off up (or down) a hillside: stop at the edge of the level ground and cower there.
      const slope = this.ctx.terrain.slopeAt(this.x + this.fleeDir * 45);
      if (Math.abs(slope) > (BEAR.fleeMaxSlope * Math.PI) / 180) vx = 0;
      this.driveVx = vx;
    } else {
      if (this.x > this.def.maxX) this.dir = -1;
      if (this.x < this.def.minX) this.dir = 1;
      this.driveVx = this.dir * BEAR.patrolSpeed;
    }
  }

  applyDrive() {
    if (this.chronoFrozen) {
      Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
      return;
    }
    if (this.elevated) {
      Matter.Body.setPosition(this.body, { x: this.body.position.x, y: this.def.y });
      Matter.Body.setVelocity(this.body, { x: this.body.velocity.x, y: 0 });
    }
    Matter.Body.setVelocity(this.body, { x: this.driveVx, y: this.elevated ? 0 : this.body.velocity.y });
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  touchGary() {
    if (!this.scared(this.ctx.now)) this.tryMaul(this.ctx.gary, this.ctx.now);
  }

  shockwave({ x, y }: Pt, radius: number) {
    const extra = Math.max(0, radius - POWERS.boulder.radius);
    if (Math.hypot(this.x - x, this.body.position.y - y) <= BEAR.shockRadius + extra) this.scare(this.ctx.now, x);
  }

  /** A boulder slamming into it spooks it. */
  struck(now: number, fromX: number, speed: number) {
    if (speed > BEAR.boulderScareSpeed) this.scare(now, fromX);
  }

  /** So does a strong enough gust: it runs off the way the wind blows. */
  gusted(now: number, strength: number, dx: number) {
    if (strength > BEAR.gustScareStrength) this.scare(now, this.x - dx * 100);
  }

  reset() {
    Matter.Body.setPosition(this.body, { x: (this.def.minX + this.def.maxX) / 2, y: this.def.y });
    Matter.Body.setVelocity(this.body, { x: 0, y: 0 });
    this.dir = this.def.facing ?? 1;
    this.fleeDir = 1;
    this.driveVx = 0;
    this.chronoFrozen = false;
    this.scaredUntil = 0;
    this.maulAt = -1e9;
  }
}

export const BEAR_TYPE: HazardType = {
  fromLevel: (ctx, level) => level.bears.map((d) => new Bear(ctx, d)),
  deaths: {
    // The bear swats him back down the mountain, spinning.
    mauled: ({ g, facing, killerAt, spawn, pose }) => {
      const dir = killerAt ? Math.sign(g.x - killerAt.x) || -facing : -facing;
      spawn.vel = { x: dir * RAGDOLL.bearTossX, y: -RAGDOLL.bearTossY };
      spawn.spin = dir * RAGDOLL.bearSpin;
      spawn.ignore = CAT.bear;
      spawn.ignoreMs = 600;
      Object.assign(pose, { shL: -2.2, shR: 1.2, hipL: -1.2, knL: 0.4 });
      return { lost: 'beanie' };
    },
  },
};
