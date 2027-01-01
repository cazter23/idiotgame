import Matter from 'matter-js';
import { CAT, GARY, ICE, SKILL, SNOWBALL, SYNERGY, TICK_MS, WIND } from '../config';
import type { Pt, SnowballZoneDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { awardSynergy, bankFrozenFromBoulder, resolvePillarBoulderHit } from '../synergies';
import { RollingBoulder } from './boulder';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
  type ProjectileSmashTarget,
  type RagdollLaunch,
  type Spawner,
  type SynergyProjectile,
  type TrapReleaseReason,
} from './hazard';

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
  readonly lureText: string;
  get lureRadius() {
    return SNOWBALL.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;

  radius: number;
  /** True while Gary is scooped up inside this rolling snowball (Katamari encase rescue window). */
  capturedGary = false;
  private capturedTarget: Gary | null = null;
  private capturedAt = 0;
  private capturedWasChasing = false;
  private bodyRadius: number;
  private born: number;
  private lastX: number;
  private restingSince: number | null = null;
  private smashing = false;
  /** Once deflected by a god power, do not replay the fascination joke on the same snowball. */
  fascinationSpent = false;
  private lastRicochetAt = -1e9;
  private lastBonkAt = -1e9;
  private readonly killY: number;

  constructor(
    private ctx: Ctx,
    x: number,
    y: number,
    initialRadius = SNOWBALL.minRadius,
    lureText?: string,
    private readonly launchDir: 1 | -1 = -1,
  ) {
    this.lureText = lureText?.trim() || 'GIANT SNOWMAN!!';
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

  onCrosswind(zone: { readonly x1: number; readonly x2: number }, dir: -1 | 1, strength: number): void {
    if (WIND.boulderForce <= 0) return;
    const bx = this.body.position.x;
    if (bx >= zone.x1 && bx <= zone.x2) {
      Matter.Body.applyForce(this.body, this.body.position, { x: dir * WIND.boulderForce * strength, y: 0 });
    }
  }

  getSynergyProjectile(): SynergyProjectile {
    return {
      body: this.body,
      radius: this.radius,
      chronoFreezable: true,
      wreckingEligible: true,
    };
  }

  getProjectileSmashTarget(): ProjectileSmashTarget {
    return {
      x: this.body.position.x,
      y: this.body.position.y,
      radius: this.radius + 10,
      onHit: () => this.smash(),
    };
  }

  get isLethalSize(): boolean {
    return this.radius >= SNOWBALL.lethalRadius;
  }

  get lethal(): boolean {
    return !this.removed && !this.ctx.powers.isBodyChronoFrozen(this.body) && this.isLethalSize && this.speed > SNOWBALL.restSpeed;
  }

  /** Small snowballs blow back uphill easily; giant ones resist wind much harder. */
  get gustPush(): number {
    return SNOWBALL.gustPushSmall * (1 - this.growth) + 1.05 * this.growth;
  }

  lurePoint(): Pt {
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring(): boolean {
    const approaching = this.launchDir === 1 ? this.x < this.ctx.gary.x + 40 : this.x > this.ctx.gary.x - 40;
    return (
      !this.removed &&
      !this.capturedGary &&
      !this.fascinationSpent &&
      !this.ctx.powers.isBodyChronoFrozen(this.body) &&
      this.speed > SNOWBALL.chaseMinSpeed &&
      approaching
    );
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'stop' };
  }

  gusted(_now: number, strength: number) {
    if (strength >= 2.2) {
      this.fascinationSpent = true;
      for (const g of this.ctx.garys) {
        if (g.target === this) {
          g.target = null;
          if (g.state === 'notice' || g.state === 'obsess') {
            g.setState('wander', this.ctx.now);
          }
        }
      }
    }
  }

  checkPassed(g: Gary) {
    if (this.capturedGary) return;
    if (this.launchDir === 1) {
      if (this.x > g.x + 80) this.passed = true;
    } else {
      if (this.x < g.x - 80) this.passed = true;
    }
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'default', act: 'snowmanBuild' };
  }

  obsess(g: Gary): boolean {
    return this.capturedGary || Math.hypot(g.x - this.x, g.y - this.body.position.y) < this.radius + SNOWBALL.dangerDistance;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (this.capturedGary) return true;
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
    if (this.capturedGary) {
      return (this.ctx.now - this.capturedAt) / Math.max(400, SNOWBALL.encaseMs) >= 0.55;
    }
    const v = this.body.velocity;
    if (Math.hypot(v.x, v.y) < SNOWBALL.lethalSpeed) return false;
    const dx = g.x - this.body.position.x;
    if (v.x * dx <= 0) return false;
    const gap = Math.max(0, Math.abs(dx) - this.radius - GARY.radius);
    const etaMs = gap / (Math.abs(v.x) / TICK_MS || Infinity);
    return etaMs <= SKILL.clutchBoulderMs;
  }

  /** Pop Gary safely out of an encasing snowball (triggered by Boulder/Earth/Nimbus/Gust/Chrono rescue). */
  popGaryFree(now: number, dir?: Pt, keepBall = false): void {
    if (!this.capturedGary) return;
    const g = this.capturedTarget ?? this.ctx.gary;
    this.capturedGary = false;
    this.capturedTarget = null;
    this.body.collisionFilter.mask = 0xffffffff;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (g.alive) {
      const popY = this.body.position.y - this.radius - GARY.radius * 0.5;
      Matter.Body.setPosition(g.body, { x: this.body.position.x, y: popY });
      const pushX = dir ? Math.max(-5, Math.min(6, dir.x * 0.45)) : 2.2;
      Matter.Body.setVelocity(g.body, { x: pushX, y: -5.8 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
      g.lastGroundAt = -1e9;
      g.daze(now, true);
      if (g.target === this) g.target = null;
      this.ignoredUntil = now + 1800;
    }
    if (!keepBall) this.smash();
  }

  releaseTrap(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void {
    if (!this.capturedGary) return;
    if (reason === 'respawn') {
      this.capturedGary = false;
      this.body.collisionFilter.mask = 0xffffffff;
      return;
    }
    if (reason === 'gust') {
      const strength = Math.hypot(dir?.x ?? 0, dir?.y ?? 0);
      if (strength < SNOWBALL.encaseBustGust) return false;
      this.popGaryFree(now, dir, false);
      return true;
    }
    if (reason === 'chrono') {
      this.popGaryFree(now, { x: 2, y: -4 }, true);
      return true;
    }
    this.popGaryFree(now, dir, false);
    return true;
  }

  update(now: number) {
    if (this.removed) return;
    if (this.ctx.powers.isBodyChronoFrozen(this.body)) {
      if (this.capturedGary) this.popGaryFree(now, { x: 2, y: -4 }, true);
      this.born += TICK_MS;
      this.restingSince = null;
      return;
    }
    if (this.capturedGary) {
      const g = this.capturedTarget ?? this.ctx.gary;
      if (!g.alive || g.trap?.hazardId !== this.id) {
        this.capturedGary = false;
        this.capturedTarget = null;
        this.body.collisionFilter.mask = 0xffffffff;
      } else {
        Matter.Body.setPosition(g.body, { x: this.body.position.x, y: this.body.position.y });
        Matter.Body.setVelocity(g.body, { x: this.body.velocity.x, y: this.body.velocity.y });
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
        const progress = Math.min(1, (now - this.capturedAt) / Math.max(400, SNOWBALL.encaseMs));
        if (g.trap?.hazardId === this.id) g.trap.progress = progress;
        if (g.speech.until < now) g.say(g.line(LINES.snowballTrapped), 850, 'babble');
        if (progress >= 1 || this.body.position.y > this.killY - 40) {
          this.capturedGary = false;
          this.capturedTarget = null;
          this.body.collisionFilter.mask = 0xffffffff;
          g.clearTrap();
          this.ctx.killGary(g.line(this.capturedWasChasing ? CAUSES.snowballCaught : CAUSES.snowballed), 'snowballed', g);
          this.smash();
          return;
        }
      }
    }
    if (now - this.born > SNOWBALL.lifetimeMs || this.body.position.y > this.killY) {
      if (this.capturedGary) {
        const g = this.capturedTarget ?? this.ctx.gary;
        this.capturedGary = false;
        this.capturedTarget = null;
        this.body.collisionFilter.mask = 0xffffffff;
        g.clearTrap();
        this.ctx.killGary(g.line(CAUSES.snowballed), 'snowballed', g);
      }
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
    else if (now - this.restingSince > SNOWBALL.crumbleMs) {
      if (this.capturedGary) {
        const g = this.capturedTarget ?? this.ctx.gary;
        this.capturedGary = false;
        this.capturedTarget = null;
        this.body.collisionFilter.mask = 0xffffffff;
        g.clearTrap();
        this.ctx.killGary(g.line(this.capturedWasChasing ? CAUSES.snowballCaught : CAUSES.snowballed), 'snowballed', g);
      }
      this.smash();
    }
    for (const g of this.ctx.garys) {
      if (this.fascinationSpent && this.threatens(g)) {
        g.warnIncoming(now);
      }
      // Upright capsule check catches rolling/airborne snowballs striking Gary's torso or head.
      if (
        !this.capturedGary &&
        g.alive &&
        !g.inRespawnProtection(now) &&
        this.speed > SNOWBALL.restSpeed &&
        g.distToCapsule(this.x, this.body.position.y) <= this.radius + GARY.radius * 0.78
      ) {
        this.touchGaryFor(this.body, g);
      }
    }
  }

  smash() {
    if (this.removed || this.smashing) return;
    if (this.capturedGary) this.popGaryFree(this.ctx.now, { x: 2.4, y: -4 }, true);
    for (const g of this.ctx.garys) {
      if (g.target === this) {
        g.target = null;
        if (g.state === 'notice' || g.state === 'obsess') {
          g.setState('wander', this.ctx.now);
        }
      }
    }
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
    this.touchGaryFor(body, this.ctx.gary);
  }

  private touchGaryFor(body: Matter.Body, g: Gary) {
    if (this.ctx.powers.isBodyChronoFrozen(body)) return;
    const now = this.ctx.now;
    if (!g.alive || g.inRespawnProtection(now)) return;
    const v = body.velocity;
    if (Math.hypot(v.x, v.y) <= SNOWBALL.restSpeed) return;
    const dx = g.x - body.position.x;
    const dy = g.y - body.position.y;
    const closing = (v.x * dx + v.y * dy) / (Math.hypot(dx, dy) || 1);

    if (!this.isLethalSize) {
      // Playful non-lethal bonk from a small snowball!
      if (now - this.lastBonkAt >= 600 && !this.ctx.won && g.alive && closing > 1.0) {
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

    if (closing > SNOWBALL.lethalSpeed && !this.capturedGary && g.trap === null && g.alive) {
      // Scoop Gary up inside the rolling snowball for a Katamari rescue window!
      this.capturedGary = true;
      this.capturedTarget = g;
      this.capturedAt = now;
      this.capturedWasChasing = g.target === this;
      this.body.collisionFilter.mask = 0xffffffff & ~CAT.gary;
      g.setTrap({ kind: 'snowballCore', hazardId: this.id, startedAt: now, progress: 0 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 260);
      g.say(g.line(LINES.snowballTrapped), 1100, 'babble');
      this.ctx.emit({ type: 'snowballBonk', x: this.x, y: this.body.position.y });
    }
  }

  shockwave(point: Pt, radius: number) {
    const distance = Math.hypot(this.x - point.x, this.body.position.y - point.y);
    if (distance <= radius + this.radius + 50) {
      if (this.ctx.powers.isBodyChronoFrozen(this.body)) {
        bankFrozenFromBoulder(this.ctx, this.body, point.x, point.y);
        return;
      }
      this.smash();
    }
  }

  contact(own: Matter.Body, other: Matter.Body) {
    const ctx = this.ctx;
    if (ctx.powers.isBodyChronoFrozen(own)) {
      if (other.label === 'godBoulder') {
        const rock = ctx.hazardFor(other);
        if (rock instanceof RollingBoulder && !rock.isSpent) {
          bankFrozenFromBoulder(ctx, own, other.position.x, other.position.y);
          rock.land(0, own);
          rock.smash();
        }
        return true;
      }
      return false;
    }
    if (other.label === 'pillar') {
      if (this.capturedGary) this.popGaryFree(ctx.now, { x: 2.5, y: -5 }, true);
      resolvePillarBoulderHit(ctx, own, other, {
        allowRicochet: true,
        lastRicochetAt: this.lastRicochetAt,
        smashSpeed: SNOWBALL.smashSpeed,
        ricochetLabel: 'Snowball Ricochet',
        onRicochet: (now) => {
          this.lastRicochetAt = now;
          this.fascinationSpent = true;
        },
        onSmash: () => this.smash(),
      });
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
            awardSynergy(ctx, 'bullseye', midX, midY, SYNERGY.bullseyeRefund, 'Bullseye');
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
    this.ctx.powers.forgetFrozenBody(this.body);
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
  private spawned = 0;

  constructor(
    private ctx: Ctx,
    readonly def: SnowballZoneDef,
  ) {}

  update(now: number) {
    const midX = (this.def.fromX + this.def.toX) * 0.5;
    const spawnOnLeft = this.def.spawn.x < midX;
    const low = spawnOnLeft ? Math.max(this.def.fromX, this.def.spawn.x + SNOWBALL.spawnClearance) : this.def.fromX;
    const top = spawnOnLeft ? this.def.toX : Math.min(this.def.toX, this.def.spawn.x - SNOWBALL.spawnClearance);
    const inside = this.ctx.garys.some((g) => g.state !== 'dead' && g.x > low && g.x < top);
    const cap = this.def.maxSpawns ?? 5;
    if (inside && !this.wasInside) {
      this.nextAt = now + SNOWBALL.firstDelayMs;
      if (this.spawned < cap) this.ctx.message('Snow is rolling down from the crest...');
    }
    this.wasInside = inside;
    if (!inside || now < this.nextAt || this.spawned >= cap) return;
    const r = SNOWBALL.minRadius;
    const sx = this.def.spawn.x + (this.ctx.random() - 0.5) * 30;
    const sy = this.def.spawn.y - r;
    const launchDir: 1 | -1 = spawnOnLeft ? 1 : -1;
    const sb = new GrowingSnowball(this.ctx, sx, sy, r, this.def.lureText, launchDir);
    Matter.Body.setVelocity(sb.body, { x: launchDir * SNOWBALL.rollSpeed, y: 0 });
    this.ctx.addHazard(sb);
    this.spawned++;
    this.nextAt = now + this.def.minGapMs + this.ctx.random() * (this.def.maxGapMs - this.def.minGapMs);
  }

  reset() {
    this.wasInside = false;
    this.spawned = 0;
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
