import Matter from 'matter-js';
import { CAT, GARY, ICE, SKILL, SNOWBALL, SYNERGY, TICK_MS } from '../config';
import type { Pt, SnowballZoneDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { RollingBoulder } from './boulder';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type RagdollLaunch, type Spawner } from './hazard';

/**
 * A Growing Snowball rolling down a snowy chute ("GIANT SNOWMAN!!"). Starts small and playful —
 * a tiny snowball only bonks and dazes Gary ("aww chilly") — then packs on snow as it rolls downhill,
 * scaling its physics body and mass until it's huge and lethal ('snowballed').
 *
 * Counters:
 * - Gust: easily blows small snowballs back uphill (push scales inversely with size).
 * - Sky Boulder: smashes at any size (+ Bullseye synergy mid-roll).
 * - Raise Earth: rising pillar Ricochets it uphill; held pillar smashes it.
 * - Nimbus Cloud: Sky-Punts the snowball cleanly over Gary's head!
 */
export class GrowingSnowball implements Hazard {
  readonly kind = 'snowball';
  readonly id = nextHazardId();
  readonly lureText = 'GIANT SNOWMAN!!';
  get lureRadius() {
    return SNOWBALL.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;

  radius: number;
  private bodyRadius: number;
  private born: number;
  private lastX: number;
  private restingSince: number | null = null;
  private smashing = false;
  private lastRicochetAt = -1e9;
  private lastBonkAt = -1e9;
  private readonly killY: number;

  constructor(
    private ctx: Ctx,
    x: number,
    y: number,
    initialRadius = SNOWBALL.minRadius,
  ) {
    this.radius = initialRadius;
    this.bodyRadius = initialRadius;
    this.born = ctx.now;
    this.lastX = x;
    const surface = ctx.terrain.surface;
    const maxSurfaceY = surface.reduce((max, p) => Math.max(max, p.y), surface[0]?.y ?? 3000);
    this.killY = maxSurfaceY + 600;
    this.body = Matter.Bodies.circle(x, y, initialRadius, {
      density: SNOWBALL.density,
      friction: 0.05,
      frictionAir: 0.007,
      restitution: 0.12,
      label: 'snowball',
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

  /** Growth progress in [0, 1] from minRadius to maxRadius (used for twigs/pebbles visual reveal & gust scaling). */
  get growth(): number {
    const span = Math.max(1, SNOWBALL.maxRadius - SNOWBALL.minRadius);
    return Math.max(0, Math.min(1, (this.radius - SNOWBALL.minRadius) / span));
  }

  get isLethalSize(): boolean {
    return this.radius >= SNOWBALL.lethalRadius;
  }

  get lethal(): boolean {
    return !this.removed && this.isLethalSize && this.speed > SNOWBALL.restSpeed;
  }

  /** Small snowballs blow back uphill easily; giant ones resist wind much harder. */
  get gustPush(): number {
    return SNOWBALL.gustPushSmall * (1 - this.growth) + 1.05 * this.growth;
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring(): boolean {
    return !this.removed && this.speed > SNOWBALL.chaseMinSpeed && this.x > this.ctx.gary.x - 40;
  }

  checkPassed(g: Gary) {
    if (this.x < g.x - 80) this.passed = true;
  }

  obsess(g: Gary): boolean {
    return Math.hypot(g.x - this.x, g.y - this.body.position.y) < this.radius + SNOWBALL.dangerDistance;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    const dx = g.x - this.x;
    const dy = g.y - this.body.position.y;
    const d = Math.hypot(dx, dy) || 1;
    const v = this.body.velocity;
    const closing = (v.x * dx + v.y * dy) / d;
    if (closing < SNOWBALL.chaseMinSpeed) return false;
    const gap = d - this.radius - GARY.radius;
    return gap < (closing * SNOWBALL.dangerMs) / TICK_MS;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive || !this.isLethalSize) return false;
    const v = this.body.velocity;
    if (Math.hypot(v.x, v.y) < SNOWBALL.lethalSpeed) return false;
    const dx = g.x - this.body.position.x;
    if (v.x * dx <= 0) return false;
    const gap = Math.max(0, Math.abs(dx) - this.radius - GARY.radius);
    const etaMs = gap / (Math.abs(v.x) / TICK_MS || Infinity);
    return etaMs <= SKILL.clutchBoulderMs;
  }

  update(now: number) {
    if (this.removed) return;
    if (now - this.born > SNOWBALL.lifetimeMs || this.body.position.y > this.killY) {
      this.destroy();
      return;
    }

    const x = this.x;
    const groundY = this.ctx.terrain.heightAt(x);
    const nearGround = Math.abs(this.body.position.y + this.radius - groundY) < 38;
    const rolled = Math.abs(x - this.lastX);
    this.lastX = x;

    // Pack on snow smoothly as it rolls over snow-covered ground.
    if (nearGround && rolled > 0.15 && this.radius < SNOWBALL.maxRadius) {
      this.radius = Math.min(SNOWBALL.maxRadius, this.radius + rolled * SNOWBALL.growthPerPx);
      if (this.radius / this.bodyRadius >= 1.04) {
        const factor = this.radius / this.bodyRadius;
        const growDy = this.radius - this.bodyRadius;
        Matter.Body.scale(this.body, factor, factor);
        Matter.Body.setPosition(this.body, { x: this.body.position.x, y: this.body.position.y - growDy });
        this.bodyRadius = this.radius;
      }
    }

    const onIce = this.ctx.terrain.isIceAt(x);
    this.body.friction = onIce ? ICE.boulderFriction : 0.05;
    this.body.frictionStatic = onIce ? 0 : 0.4;
    this.body.frictionAir = onIce ? 0.0015 : 0.007;

    if (this.speed > SNOWBALL.restSpeed) this.restingSince = null;
    else if (this.restingSince === null) this.restingSince = now;
    else if (now - this.restingSince > SNOWBALL.crumbleMs) this.smash();
  }

  smash() {
    if (this.removed || this.smashing) return;
    this.smashing = true;
    this.ctx.afterStep(() => {
      this.smashing = false;
      if (this.removed) return;
      this.ctx.emit({ type: 'snowballSmash', x: this.x, y: this.body.position.y, r: this.radius });
      this.destroy();
    });
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  touchGary(body: Matter.Body) {
    const g = this.ctx.gary;
    const now = this.ctx.now;
    const v = body.velocity;
    if (Math.hypot(v.x, v.y) <= SNOWBALL.restSpeed) return;
    const dx = g.x - body.position.x;
    const dy = g.y - body.position.y;
    const closing = (v.x * dx + v.y * dy) / (Math.hypot(dx, dy) || 1);

    if (!this.isLethalSize) {
      // Playful non-lethal bonk from a small snowball!
      if (now - this.lastBonkAt >= 600 && g.alive && closing > 1.0) {
        this.lastBonkAt = now;
        const pushDir = Math.sign(dx) || -1;
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 260);
        Matter.Body.setVelocity(g.body, { x: pushDir * 3.6, y: -3.2 });
        g.daze(now, false);
        g.say(g.line(LINES.snowballBonk), 1100, 'aww');
        this.ctx.emit({ type: 'snowballBonk', x: this.x, y: this.body.position.y });
        this.smash();
      }
      return;
    }

    if (closing > SNOWBALL.lethalSpeed) {
      const chasing = g.target === this;
      this.ctx.killGary(g.line(chasing ? CAUSES.snowballCaught : CAUSES.snowballed), 'snowballed');
    }
  }

  shockwave(point: Pt, radius: number) {
    const distance = Math.hypot(this.x - point.x, this.body.position.y - point.y);
    if (distance <= radius + this.radius + 50) this.smash();
  }

  contact(own: Matter.Body, other: Matter.Body) {
    const ctx = this.ctx;
    if (other.label === 'pillar') {
      if (ctx.powers.isRisingPillar(other)) {
        if (ctx.now - this.lastRicochetAt > 300) {
          this.lastRicochetAt = ctx.now;
          Matter.Body.setVelocity(own, { x: SYNERGY.ricochetVx, y: -SYNERGY.ricochetVy });
          const refund = ctx.powers.refund(SYNERGY.ricochetRefund);
          ctx.emit({ type: 'synergy', kind: 'ricochet', x: own.position.x, y: own.position.y, refund });
          ctx.message(`Snowball Ricochet! +${refund} Faith`);
        }
        return true;
      }
      if (Math.hypot(own.velocity.x, own.velocity.y) > SNOWBALL.smashSpeed) {
        this.smash();
        ctx.powers.sinkPillar(other);
      }
      return true;
    }
    if (other.label === 'godBoulder' || other.label === 'boulder') {
      const otherHazard = ctx.hazardFor(other);
      if (otherHazard instanceof RollingBoulder && !this.smashing) {
        const rel = Math.hypot(own.velocity.x - other.velocity.x, own.velocity.y - other.velocity.y);
        if (rel > SNOWBALL.smashSpeed) {
          this.smash();
          if (otherHazard.godMade) {
            otherHazard.smash();
            otherHazard.land(SYNERGY.bullseyeShockBonus);
            const midX = (own.position.x + other.position.x) / 2;
            const midY = (own.position.y + other.position.y) / 2;
            const refund = ctx.powers.refund(SYNERGY.bullseyeRefund);
            ctx.emit({ type: 'synergy', kind: 'bullseye', x: midX, y: midY, refund });
            ctx.message(`Bullseye! +${refund} Faith`);
          }
          return true;
        }
      }
    }
    const rel = Math.hypot(own.velocity.x - other.velocity.x, own.velocity.y - other.velocity.y);
    ctx.hazardFor(other)?.struck?.(ctx.now, own.position.x, rel);
    return false;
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

/** Spawner at the crest of a snowy slope that rolls Growing Snowballs downhill while Gary climbs it. */
export class SnowballZone implements Spawner {
  private nextAt = 0;
  private wasInside = false;

  constructor(
    private ctx: Ctx,
    readonly def: SnowballZoneDef,
  ) {}

  update(now: number) {
    const g = this.ctx.gary;
    const top = Math.min(this.def.toX, this.def.spawn.x - SNOWBALL.spawnClearance);
    const inside = g.state !== 'dead' && g.x > this.def.fromX && g.x < top;
    if (inside && !this.wasInside) {
      this.nextAt = now + SNOWBALL.firstDelayMs;
      this.ctx.message('Snow is rolling down from the crest...');
    }
    this.wasInside = inside;
    if (!inside || now < this.nextAt) return;
    const r = SNOWBALL.minRadius;
    const sx = this.def.spawn.x + (this.ctx.random() - 0.5) * 30;
    const sy = this.def.spawn.y - r;
    const sb = new GrowingSnowball(this.ctx, sx, sy, r);
    Matter.Body.setVelocity(sb.body, { x: -SNOWBALL.rollSpeed, y: 0 });
    this.ctx.addHazard(sb);
    this.nextAt = now + this.def.minGapMs + this.ctx.random() * (this.def.maxGapMs - this.def.minGapMs);
  }

  reset() {
    this.wasInside = false;
  }
}

const snowballedLaunch: RagdollLaunch = ({ spawn, pose }) => {
  spawn.vel = { x: -4.2, y: -5.4 };
  spawn.spin = -0.22;
  spawn.ignore = CAT.boulder;
  spawn.ignoreMs = 600;
  Object.assign(pose, { shL: -2.2, elL: 0.4, shR: 2.2, elR: 0.4, hipL: -0.9, knL: 0.5, hipR: 0.9, knR: 0.5 });
  return { lost: 'beanie' };
};

export const SNOWBALL_TYPE: HazardType = {
  spawnersFromLevel: (ctx, level) => (level.snowballZones ?? []).map((d) => new SnowballZone(ctx, d)),
  deaths: { snowballed: snowballedLaunch },
};
