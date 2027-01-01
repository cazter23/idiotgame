import Matter from 'matter-js';
import { CAT, GARY, LAVA, SYNERGY, TICK_MS } from '../config';
import type { LavaVentDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { awardSynergy, bankFrozenFromBoulder } from '../synergies';
import { RollingBoulder } from './boulder';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
  type ProjectileSmashTarget,
  type SynergyProjectile,
} from './hazard';

/**
 * A volcanic magma bomb lobbed by a LavaVent ("HOT BALL!!").
 * Counterplay: Gust deflects mid-air, Raise Earth blocks/shatters it, Sky Boulder smashes it
 * for Meteor Catch, and Halo Tether catches & flings it for Meteor Catch + Wrecking Ball!
 */
export class LavaBomb implements Hazard {
  readonly kind = 'lavaBomb';
  readonly isVent = false;
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly noticeStyle = 'skyward' as const;
  get lureRadius() {
    return LAVA.bombLureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  readonly body: Matter.Body;
  readonly radius: number;
  /** Predicted landing X coordinate for Gary's baseball outfielder tracking. */
  readonly landingX: number;
  born: number;
  /** Transitions to 'puddle' when an undeflected bomb lands on ground, leaving a sizzling molten splat. */
  phase: 'airborne' | 'puddle' = 'airborne';
  puddleX = 0;
  puddleY = 0;
  puddleUntil = 0;
  private lastHotFootAt = -1e9;
  private bodyRemoved = false;
  /** True once deflected by a Gust or caught by a Halo Tether (no longer lures/hurts Gary). */
  deflected = false;
  /** True while currently latched to a Halo Tether anchor. */
  tethered = false;
  /** Timestamp when released from a Halo Tether (enables post-release Wrecking Ball hits). */
  tetherReleasedAt = -1e9;
  /** Ensures Meteor Catch only pays once per bomb. */
  meteorCatchPaid = false;
  /** Already queued to splash & remove after the current physics step. */
  private splashing = false;
  private readonly killY: number;

  constructor(
    private ctx: Ctx,
    x: number,
    y: number,
    vx: number,
    vy: number,
    landingX?: number,
    lureText?: string,
  ) {
    this.lureText = lureText?.trim() || 'POP FLY!!';
    this.born = ctx.now;
    this.radius = LAVA.bombRadius;
    this.landingX = landingX ?? x + vx * (LAVA.bombFlightMs / TICK_MS) * 0.92;
    const surface = ctx.terrain.surface;
    const maxSurfaceY = surface.reduce((max, p) => Math.max(max, p.y), surface[0]?.y ?? 3000);
    this.killY = maxSurfaceY + 600;
    this.body = Matter.Bodies.circle(x, y, this.radius, {
      density: LAVA.bombDensity,
      friction: 0.05,
      frictionAir: 0.002,
      restitution: 0.25,
      label: 'lavaBomb',
      collisionFilter: { category: CAT.boulder, mask: 0xffffffff, group: 0 },
    });
    Matter.Body.setVelocity(this.body, { x: vx, y: vy });
    Matter.Composite.add(ctx.world, this.body);
  }

  get x() {
    return this.body.position.x;
  }

  get y() {
    return this.body.position.y;
  }

  getSynergyProjectile(): SynergyProjectile | null {
    if (this.phase !== 'airborne') return null;
    return {
      body: this.body,
      radius: this.radius,
      chronoFreezable: true,
      wreckingEligible: true,
      onChronoReversed: (vx) => {
        if (vx > 2.0) this.deflected = true;
      },
    };
  }

  getProjectileSmashTarget(): ProjectileSmashTarget | null {
    if (this.phase !== 'airborne') return null;
    return {
      x: this.body.position.x,
      y: this.body.position.y,
      radius: this.radius + 12,
      onHit: () => this.destroy(),
    };
  }

  get speed() {
    return Math.hypot(this.body.velocity.x, this.body.velocity.y);
  }

  get gustPush() {
    return 1.8;
  }

  lurePoint(): Pt {
    if (this.phase === 'puddle') return { x: this.puddleX, y: this.puddleY };
    return { x: this.body.position.x, y: this.body.position.y };
  }

  alluring() {
    return (
      !this.removed &&
      this.phase === 'airborne' &&
      !this.deflected &&
      !this.ctx.powers.isBodyChronoFrozen(this.body) &&
      this.speed > 1.5 &&
      this.x > this.ctx.gary.x - 40
    );
  }

  checkPassed(g: Gary) {
    const px = this.phase === 'puddle' ? this.puddleX : this.x;
    if (px < g.x - 90) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'keepMoving', speedFactor: 0.85, act: 'outfieldTrack' };
  }

  obsessSteering(): ObsessSteering {
    if (this.phase === 'airborne') {
      return { mode: 'walkTo', x: this.landingX, speed: GARY.obsessSpeed * 0.92, act: 'outfieldTrack' };
    }
    return { mode: 'default' };
  }

  obsess(g: Gary): boolean {
    if (this.phase === 'puddle') return Math.abs(g.x - this.puddleX) <= LAVA.puddleRadius + 16;
    return Math.hypot(g.x - this.x, g.y - this.y) < this.radius + LAVA.bombDangerDistance;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (this.phase === 'puddle') {
      return Math.abs(g.x - this.puddleX) <= LAVA.puddleRadius + 52 && Math.abs(g.y - this.puddleY) <= 85;
    }
    if (this.deflected) return false;
    const dx = g.x - this.x;
    const dy = g.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d <= this.radius + LAVA.bombDangerDistance) return true;
    const v = this.body.velocity;
    const closing = (v.x * dx + v.y * dy) / d;
    if (closing < 1.5) return false;
    return d - this.radius - GARY.radius < (closing * 1000) / TICK_MS;
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.deflected || !g.alive) return false;
    const dx = g.x - this.x;
    const dy = g.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d <= this.radius + GARY.radius + 45) return true;
    const v = this.body.velocity;
    const closing = (v.x * dx + v.y * dy) / (d || 1);
    return closing >= LAVA.bombLethalSpeed && (d - this.radius - GARY.radius) / (closing / TICK_MS) <= 420;
  }

  /** Intercepted mid-air by a Sky Boulder or Halo Tether: awards Meteor Catch once per bomb. */
  awardMeteorCatch(): boolean {
    if (this.meteorCatchPaid) return false;
    this.meteorCatchPaid = true;
    this.deflected = true;
    awardSynergy(this.ctx, 'meteorCatch', this.x, this.y, SYNERGY.meteorCatchRefund, 'Meteor Catch');
    return true;
  }

  update(now: number) {
    if (this.removed) return;
    if (this.phase === 'puddle') {
      if (this.ctx.powers.isPointInChrono(this.puddleX, this.puddleY)) {
        this.puddleUntil += TICK_MS;
        return;
      }
      const remain = this.puddleUntil - now;
      if (remain <= 0) {
        this.destroy();
        return;
      }
      const livePuddleRadius = LAVA.puddleRadius * (0.45 + 0.55 * Math.min(1, remain / 1400));
      for (const g of this.ctx.garys) {
        if (
          g.alive &&
          !this.ctx.won &&
          !g.inRespawnProtection(now) &&
          now - this.lastHotFootAt >= 550 &&
          Math.abs(g.x - this.puddleX) <= livePuddleRadius &&
          Math.abs(g.y + GARY.radius - this.puddleY) <= 18
        ) {
          this.lastHotFootAt = now;
          this.ctx.emit({ type: 'lavaSplash', x: g.x, y: this.puddleY });
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 260);
          g.lastGroundAt = -1e9;
          Matter.Body.setVelocity(g.body, { x: (g.facing || 1) * 3.8, y: -7.4 });
          g.say(g.line(LINES.hotFoot), 1000, 'aww');
        }
      }
      return;
    }
    if (this.ctx.powers.isBodyChronoFrozen(this.body)) {
      this.born += TICK_MS;
      return;
    }
    if (now - this.born > LAVA.bombLifetimeMs || this.y > this.killY) {
      this.destroy();
      return;
    }
    // Check mid-air proximity to Sky Boulders for clean Meteor Catch intercepts.
    for (const h of this.ctx.hazards) {
      if (h.removed || h.kind !== 'boulder') continue;
      const rock = h as Hazard & { body?: Matter.Body; radius?: number; godMade?: boolean };
      if (!rock.godMade || !rock.body) continue;
      const dist = Math.hypot(rock.body.position.x - this.x, rock.body.position.y - this.y);
      if (dist <= LAVA.bombSmashRadius + (rock.radius ?? 24)) {
        this.awardMeteorCatch();
        // Outside Engine.update(): remove immediately so it cannot collide during this tick.
        this.splashing = true;
        this.ctx.emit({ type: 'lavaSplash', x: this.x, y: this.y });
        this.destroy();
        return;
      }
    }

    // Upright capsule check catches airborne lava bombs striking Gary's upper torso/head cleanly.
    for (const g of this.ctx.garys) {
      if (
        !this.deflected &&
        g.alive &&
        !g.inRespawnProtection(now) &&
        g.distToCapsule(this.x, this.y) <= this.radius + GARY.radius * 0.78
      ) {
        this.touchGaryFor(this.body, g);
        if (this.splashing || this.removed) break;
      }
    }
  }

  owns(body: Matter.Body) {
    return body === this.body;
  }

  touchGary(body: Matter.Body) {
    this.touchGaryFor(body, this.ctx.gary);
  }

  private touchGaryFor(body: Matter.Body, g: Gary) {
    if (this.ctx.powers.isBodyChronoFrozen(body)) return;
    if (this.removed || this.deflected || !g.alive || g.inRespawnProtection(this.ctx.now)) return;
    const v = body.velocity;
    const dx = g.x - body.position.x;
    const dy = g.y - body.position.y;
    const closing = (v.x * dx + v.y * dy) / (Math.hypot(dx, dy) || 1);
    if (closing > LAVA.bombLethalSpeed || this.speed > LAVA.bombLethalSpeed) {
      this.ctx.killGary(g.line(CAUSES.lavaBomb), 'toasted', g);
      this.splashAndDestroy();
    }
  }

  contact(own: Matter.Body, other: Matter.Body): boolean {
    if (this.removed) return true;
    if (this.ctx.powers.isBodyChronoFrozen(own)) {
      if (other.label === 'godBoulder') {
        const rock = this.ctx.hazardFor(other);
        if (rock instanceof RollingBoulder && !rock.isSpent) {
          bankFrozenFromBoulder(this.ctx, own, other.position.x, other.position.y);
          rock.land(0, own);
          rock.smash();
        }
        return true;
      }
      return false;
    }
    if (other.label === 'pillar') {
      this.splashAndDestroy();
      return true;
    }
    if (other.label === 'godBoulder') {
      this.awardMeteorCatch();
      this.splashAndDestroy();
      return true;
    }
    const rel = Math.hypot(own.velocity.x - other.velocity.x, own.velocity.y - other.velocity.y);
    this.ctx.hazardFor(other)?.struck?.(this.ctx.now, own.position.x, rel);
    // Landing on terrain/bridge leaves a sizzling temporary magma puddle (if not deflected or tethered).
    if (other.isStatic && !this.tethered && this.ctx.now - this.born > 250) {
      if (this.deflected) this.splashAndDestroy();
      else this.turnIntoPuddle();
      return true;
    }
    return false;
  }

  gustAt(_now: number, x: number, y: number, _dx: number, _dy: number, strength: number) {
    if (this.phase !== 'puddle' || this.removed) return;
    if (Math.hypot(x - this.puddleX, y - this.puddleY) <= LAVA.puddleRadius + 130 && strength >= 3.2) {
      this.puddleUntil -= 2200;
    }
  }

  private turnIntoPuddle() {
    if (this.removed || this.splashing || this.phase === 'puddle') return;
    this.splashing = true;
    this.ctx.afterStep(() => {
      this.splashing = false;
      if (this.removed || this.phase === 'puddle') return;
      this.phase = 'puddle';
      this.puddleX = this.x;
      this.puddleY = this.ctx.terrain.heightAt(this.x);
      this.puddleUntil = this.ctx.now + LAVA.puddleDurationMs;
      this.ctx.emit({ type: 'lavaSplash', x: this.puddleX, y: this.puddleY });
      this.ctx.powers.forgetFrozenBody(this.body);
      if (!this.bodyRemoved) {
        Matter.Composite.remove(this.ctx.world, this.body);
        this.bodyRemoved = true;
      }
    });
  }

  shockwave(point: Pt, radius: number) {
    if (this.removed) return;
    if (Math.hypot(point.x - this.x, point.y - this.y) <= LAVA.bombSmashRadius + radius) {
      if (this.ctx.powers.isBodyChronoFrozen(this.body)) {
        bankFrozenFromBoulder(this.ctx, this.body, point.x, point.y);
        return;
      }
      this.awardMeteorCatch();
      this.splashAndDestroy();
    }
  }

  gusted(_now: number, strength: number) {
    if (strength >= 3.0) {
      this.deflected = true;
    }
  }

  private splashAndDestroy() {
    if (this.removed || this.splashing) return;
    this.splashing = true;
    this.ctx.afterStep(() => {
      this.splashing = false;
      if (this.removed) return;
      this.ctx.emit({ type: 'lavaSplash', x: this.x, y: this.y });
      this.destroy();
    });
  }

  destroy() {
    if (this.removed) return;
    this.removed = true;
    this.ctx.powers.forgetFrozenBody(this.body);
    if (!this.bodyRemoved) {
      Matter.Composite.remove(this.ctx.world, this.body);
      this.bodyRemoved = true;
    }
  }

  reset() {
    this.destroy();
  }
}

/**
 * A volcanic mortar vent that rumbles and draws a dotted parabolic arc for LAVA.ventTelegraphMs
 * before lobbing an arcing LavaBomb toward `x + targetOffsetX`.
 */
export class LavaVent implements Hazard {
  readonly kind = 'lavaBomb';
  readonly isVent = true;
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return LAVA.bombLureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  /** True while actively rumbling and displaying its dotted parabolic warning arc. */
  telegraphing = false;
  /** 0..1 progress through the telegraph window. */
  telegraphProgress = 0;
  private wasInside = false;
  private nextFireAt = 0;
  private spawned = 0;

  constructor(
    private ctx: Ctx,
    readonly def: LavaVentDef,
  ) {
    this.lureText = def.lureText?.trim() || 'HOT BALL!!';
  }

  get x() {
    return this.def.x;
  }

  get groundY() {
    return this.ctx.terrain.heightAt(this.def.x);
  }

  get launchPos(): Pt {
    return { x: this.def.x, y: this.groundY - 22 };
  }

  get targetPos(): Pt {
    const tx = this.def.x + this.def.targetOffsetX;
    return { x: tx, y: this.ctx.terrain.heightAt(tx) - LAVA.bombRadius };
  }

  private gravPerTick(): number {
    const grav = (this.ctx as { engine?: Matter.Engine }).engine?.gravity ?? this.ctx.world.gravity;
    const accel = grav && Number.isFinite(grav.y * grav.scale) ? grav.y * grav.scale : 0.001;
    if (accel <= 1e-6) return 0;
    return accel * TICK_MS * TICK_MS;
  }

  /** Ballistic initial velocity (px/tick) from launchPos to targetPos over LAVA.bombFlightMs. */
  launchVelocity(): { vx: number; vy: number; ticks: number } {
    const start = this.launchPos;
    const end = this.targetPos;
    const ticks = Math.max(40, Math.round(LAVA.bombFlightMs / TICK_MS));
    const gPerTick = this.gravPerTick();
    // Slight drag compensation (frictionAir = 0.002 over ~93 ticks).
    const dragComp = 1.08;
    const vx = ((end.x - start.x) / ticks) * dragComp;
    const vy = (end.y - start.y - 0.5 * gPerTick * ticks * ticks) / ticks;
    return { vx, vy, ticks };
  }

  /** Sampled parabolic warning arc points in sim coordinates (read by LAVA_BOMB_VIEW). */
  arcPoints(samples = 14): Pt[] {
    const start = this.launchPos;
    const { vx, vy, ticks } = this.launchVelocity();
    const gPerTick = this.gravPerTick();
    const pts: Pt[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * ticks;
      pts.push({
        x: start.x + vx * t * (1 - 0.0008 * t),
        y: start.y + vy * t + 0.5 * gPerTick * t * t,
      });
    }
    return pts;
  }

  lurePoint(): Pt {
    return this.launchPos;
  }

  alluring() {
    return false;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.toX + 120) this.passed = true;
  }

  obsess(): boolean {
    return false;
  }

  coversGround(x: number) {
    return Math.abs(x - this.def.x) <= 42;
  }

  update(now: number) {
    if (this.removed) return;
    if (this.ctx.powers.isPointInChrono(this.def.x, this.groundY - 22)) {
      if (this.wasInside) this.nextFireAt += TICK_MS;
      return;
    }
    const inside = this.ctx.garys.some((g) => g.alive && g.x >= this.def.fromX && g.x <= this.def.toX);
    const period = Math.max(2500, this.def.periodMs ?? LAVA.ventPeriodMs);
    const telegraph = Math.max(1200, this.def.telegraphMs ?? LAVA.ventTelegraphMs);

    const cap = this.def.maxSpawns ?? LAVA.defaultMaxSpawns;
    if (!inside || this.spawned >= cap) {
      this.wasInside = inside;
      this.telegraphing = false;
      this.telegraphProgress = 0;
      return;
    }

    if (!this.wasInside) {
      this.wasInside = true;
      // Start telegraphing immediately after a short 300ms beat so players see the parabolic warning arc right away.
      this.nextFireAt = now + telegraph + 300;
    }

    const timeUntilFire = this.nextFireAt - now;
    if (timeUntilFire <= telegraph && timeUntilFire > 0) {
      this.telegraphing = true;
      this.telegraphProgress = Math.min(1, Math.max(0, 1 - timeUntilFire / telegraph));
    } else if (timeUntilFire <= 0) {
      this.telegraphing = false;
      this.telegraphProgress = 0;
      const start = this.launchPos;
      const { vx, vy } = this.launchVelocity();
      this.ctx.addHazard(new LavaBomb(this.ctx, start.x, start.y, vx, vy, this.targetPos.x, this.def.lureText));
      this.ctx.emit({ type: 'lavaSplash', x: start.x, y: start.y });
      this.spawned++;
      this.nextFireAt = now + period;
    } else {
      this.telegraphing = false;
      this.telegraphProgress = 0;
    }
  }

  reset() {
    this.wasInside = false;
    this.telegraphing = false;
    this.telegraphProgress = 0;
    this.nextFireAt = 0;
    this.spawned = 0;
  }
}

export const LAVA_BOMB_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.lavaVents ?? []).map((d) => new LavaVent(ctx, d)),
};
