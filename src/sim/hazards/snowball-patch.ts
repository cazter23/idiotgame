import Matter from 'matter-js';
import { GARY, POWERS, SNOWBALL, TICK_MS, WIPEOUT } from '../config';
import type { Pt, SnowballPatchDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import type { PowerKind } from '../powers';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type TrapReleaseReason,
} from './hazard';

export type SnowballPatchState = 'ready' | 'riding' | 'resolved';

/**
 * A marked patch of loose fresh snow on a ski run.
 * Grounded Gary inadvertently mounts a small rolling snowball, balancing triumphantly as it rolls
 * downhill and packs on snow ("SNOWBALL SURF!!"). Clean airborne passes fly right over it.
 *
 * - Growth scales with distance rolled and clamps above terrain so it never clips into the ground.
 * - Above SNOWBALL.patchWobbleAt, Gary windmills his arms to telegraph imminent destabilization.
 * - Gust bails Gary cleanly forward with carried speed; Raise Earth ramps/breaks it; Nimbus cushions exit.
 * - One roll, one attachment, one resolution per life — never spawns a train of replacements.
 */
export class SnowballPatch implements Hazard {
  readonly kind = 'snowballPatch';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly lureRadius = 300;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  state: SnowballPatchState = 'ready';
  ballX: number;
  ballY: number;
  radius: number = SNOWBALL.minRadius;
  vx = 0;
  rollAngle = 0;
  /** 0..1 instability progress once max radius is reached (drives wobble & crash grace). */
  wobbleProgress = 0;
  private wobbleAt = -1;
  private rideStartedAt = 0;
  private ridingTarget: Gary | null = null;
  private lastX: number;

  constructor(
    private ctx: Ctx,
    readonly def: SnowballPatchDef,
  ) {
    this.lureText = def.lureText?.trim() || 'SNOWBALL SURF!!';
    this.ballX = def.x;
    this.ballY = ctx.terrain.heightAt(def.x) - SNOWBALL.minRadius;
    this.lastX = def.x;
  }

  get groundY(): number {
    return this.ctx.terrain.heightAt(this.def.x);
  }

  /** 0..1 size growth from minRadius to patchMaxRadius. */
  get growth(): number {
    const span = Math.max(1, SNOWBALL.patchMaxRadius - SNOWBALL.minRadius);
    return Math.max(0, Math.min(1, (this.radius - SNOWBALL.minRadius) / span));
  }

  /** True once the snowball is visibly destabilizing and telegraphing a bailout window. */
  get wobbling(): boolean {
    return this.state === 'riding' && this.growth >= SNOWBALL.patchWobbleAt;
  }

  lurePoint(): Pt {
    if (this.state === 'riding') return { x: this.ballX, y: this.ballY };
    return { x: this.def.x, y: this.groundY - 14 };
  }

  alluring(): boolean {
    if (this.removed || this.state !== 'ready') return false;
    const g = this.ctx.gary;
    // Clean airborne pass skips the loose-snow patch entirely.
    if (!g.grounded(this.ctx.now) && g.y < this.groundY - 56) return false;
    return true;
  }

  checkPassed(g: Gary): void {
    if (this.state === 'resolved') {
      this.passed = true;
      return;
    }
    if (this.state === 'ready' && g.x > this.def.x + 85) {
      this.passed = true;
    }
  }

  noticeSteering(): NoticeSteering {
    // Keep skiing smoothly into the loose snow without braking.
    return { mode: 'keepMoving', speedFactor: 1.0, act: 'snowmanBuild' };
  }

  obsess(g: Gary): boolean {
    if (this.state === 'riding') return true;
    return this.state === 'ready' && Math.abs(g.x - this.def.x) < 90;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return this.state === 'riding';
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive || this.state !== 'riding') return false;
    return this.wobbleProgress >= 0.45;
  }

  /** Eject Gary tangentially off the rolling snowball with his accumulated forward momentum! */
  bailOut(now: number, boostVx = 0, launchVy = -6.8, touchKind: PowerKind | null = 'gust'): void {
    if (this.state !== 'riding') return;
    const g = this.ridingTarget ?? this.ctx.gary;
    const timed = g.trialPhysics && touchKind !== null && this.wobbling;
    this.state = 'resolved';
    this.passed = true;
    this.ridingTarget = null;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (g.alive) {
      const exitX = this.ballX + 8;
      const exitY = Math.min(this.ballY - this.radius - GARY.radius * 0.6, this.ctx.terrain.heightAt(exitX) - GARY.radius - 12);
      Matter.Body.setPosition(g.body, { x: exitX, y: exitY });
      const carryVx = Math.min(GARY.maxGroundSpeed, Math.max(this.vx * 1.12 + boostVx, 5.8));
      if (timed) {
        g.trialLaunch('snow');
        g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + WIPEOUT.launchGraceMs);
      }
      Matter.Body.setVelocity(g.body, {
        x: timed ? Math.min(GARY.maxGroundSpeed, Math.max(carryVx, WIPEOUT.snowSpeed)) : carryVx,
        y: timed ? Math.min(launchVy, -WIPEOUT.snowLift) : launchVy,
      });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
      g.lastGroundAt = -1e9;
      if (g.target === this) g.target = null;
      if (g.state !== 'wander') g.setState('wander', now);
      if (touchKind) {
        g.lastGodTouchAt = now;
        g.lastGodTouchKind = touchKind;
      }
      if (!timed) g.say(g.line(LINES.snowballBailout), 1100, 'thanks');
    }
    this.ctx.emit({ type: 'snowballBailout', x: this.ballX, y: this.ballY });
    this.ctx.emit({ type: 'snowballSmash', x: this.ballX, y: this.ballY, r: this.radius });
  }

  releaseTrap(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void {
    if (this.state !== 'riding') return;
    if (reason === 'respawn') {
      this.state = 'resolved';
      return;
    }
    if (reason === 'gust') {
      const strength = Math.hypot(dir?.x ?? 0, dir?.y ?? 0);
      if (strength < SNOWBALL.patchBailGust) return false;
      const dirX = dir && strength > 0.01 ? dir.x / strength : 1;
      const boostVx = dirX > 0 ? Math.min(3.0, strength * 0.35) : 0;
      const launchVy = dir && dir.y < -1 ? Math.max(-9.2, -6.5 + dir.y * 0.25) : -6.8;
      this.bailOut(now, boostVx, launchVy, 'gust');
      return true;
    }
    this.bailOut(now, 1.2, -7.8, reason);
    return true;
  }

  gustAt(now: number, x: number, y: number, dx: number, dy: number, strength: number): void {
    if (this.state !== 'riding') return;
    if (Math.hypot(x - this.ballX, y - this.ballY) <= POWERS.gust.radius + this.radius + 30) {
      if (strength >= SNOWBALL.patchBailGust) {
        this.bailOut(now, dx > 0 ? Math.min(2.8, strength * 0.3) : 0, dy < -0.2 ? -7.8 : -6.6, 'gust');
      }
    }
  }

  shockwave(point: Pt, radius: number): void {
    if (this.state !== 'riding') return;
    if (Math.hypot(point.x - this.ballX, point.y - this.ballY) <= radius + this.radius + 55) {
      this.bailOut(this.ctx.now, 0.8, -7.4, 'boulder');
    }
  }

  update(now: number): void {
    if (this.removed || this.state === 'resolved') return;

    if (this.state === 'ready') {
      // Mount once any Gary touches down on the marked loose-snow patch (airborne passes clear it cleanly!).
      for (const g of this.ctx.garys) {
        if (!g.alive) continue;
        const nearPatchX = Math.abs(g.x - this.def.x) <= 34;
        const onSnow = g.grounded(now) || g.y + GARY.radius >= this.groundY - 14;
        if (nearPatchX && onSnow && g.trap === null && !g.inRespawnProtection(now)) {
          this.state = 'riding';
          this.ridingTarget = g;
          this.rideStartedAt = now;
          this.radius = SNOWBALL.minRadius;
          this.ballX = g.x;
          this.ballY = this.ctx.terrain.heightAt(this.ballX) - this.radius;
          this.lastX = this.ballX;
          this.vx = Math.max(SNOWBALL.patchMinSpeed, Math.min(SNOWBALL.patchMaxSpeed, g.body.velocity.x * 1.05));
          this.wobbleAt = -1;
          this.wobbleProgress = 0;
          g.setTrap({ kind: 'snowballRide', hazardId: this.id, startedAt: now, progress: 0 });
          g.act = 'snowballBalance';
          g.say(g.line(LINES.lure.snowballPatch!), 1100, 'lure');
          this.ctx.emit({ type: 'snowballMount', x: this.ballX, y: this.ballY });
          break;
        }
      }
      return;
    }

    const g = this.ridingTarget ?? this.ctx.gary;
    if (!g.alive) return;

    // Active ride: paused smoothly if covered by a Chrono Bubble (keep Gary pinned atop the frozen ball).
    if (this.ctx.powers.isPointInChrono(this.ballX, this.ballY)) {
      if (this.wobbleAt >= 0) this.wobbleAt += TICK_MS;
      const garyY = this.ballY - this.radius - GARY.radius + 4;
      Matter.Body.setPosition(g.body, { x: this.ballX, y: garyY });
      Matter.Body.setVelocity(g.body, { x: 0, y: 0 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
      return;
    }

    // Check Earth pillar ramp/break and Nimbus cushion bailout!
    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'windup' || p.h < 12) continue;
      if (Math.abs(p.x - this.ballX) <= this.radius + POWERS.earth.width * 0.6) {
        this.bailOut(now, 1.5, -8.8, 'earth');
        if (p.phase !== 'rise') this.ctx.powers.sinkPillar(p.body);
        return;
      }
    }
    for (const pad of this.ctx.powers.nimbuses) {
      if (pad.phase !== 'active') continue;
      if (
        Math.abs(pad.x - this.ballX) <= pad.width * 0.55 + this.radius &&
        Math.abs(pad.y - this.ballY) <= pad.height + this.radius + 26
      ) {
        pad.lastBounceAt = now;
        this.ctx.emit({ type: 'nimbusBounce', x: pad.x, y: pad.y, kind: 'gary' });
        this.bailOut(now, 1.8, -POWERS.nimbus.upVel, 'nimbus');
        g.lastNimbusBounceAt = now;
        return;
      }
    }

    // Advance roll along the snow slope, growing smoothly with distance rolled.
    const slope = this.ctx.terrain.slopeAt(this.ballX);
    const sinSlope = Math.sin(slope);
    this.vx = Math.max(
      SNOWBALL.patchMinSpeed * 0.72,
      Math.min(SNOWBALL.patchMaxSpeed, this.vx + sinSlope * 0.16 - Math.max(0, -sinSlope) * 0.06),
    );
    this.ballX += this.vx;
    const rolled = Math.abs(this.ballX - this.lastX);
    this.lastX = this.ballX;

    const rate = this.def.growthPerPx ?? SNOWBALL.patchGrowthPerPx;
    this.radius = Math.min(SNOWBALL.patchMaxRadius, this.radius + rolled * rate);
    // Clamp center strictly above terrain so growth never pushes into ground!
    const gy = this.ctx.terrain.heightAt(this.ballX);
    this.ballY = gy - this.radius;
    this.rollAngle += rolled / Math.max(12, this.radius);

    // Position Gary balancing on top of the snowball.
    const wobbleSway = this.wobbling ? Math.sin((now - this.rideStartedAt) * 0.028) * (4 + 8 * this.wobbleProgress) : 0;
    const garyY = this.ballY - this.radius - GARY.radius + 4;
    Matter.Body.setPosition(g.body, { x: this.ballX + wobbleSway, y: garyY });
    Matter.Body.setVelocity(g.body, { x: this.vx, y: 0 });
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
    g.act = 'snowballBalance';

    // Check natural runout finish (safe dismount if he reaches marked soft powder end before crashing).
    if (this.def.runoutX !== undefined && this.ballX >= this.def.runoutX) {
      this.bailOut(now, 0.4, -4.6, null);
      return;
    }

    // Destabilize near max size with a clear readable bailout window.
    if (this.growth >= 0.98) {
      if (this.wobbleAt < 0) {
        this.wobbleAt = now;
        g.say(g.line(LINES.chase.snowballPatch!), 950, 'lure');
      }
      this.wobbleProgress = Math.min(1, (now - this.wobbleAt) / Math.max(400, SNOWBALL.patchCrashGraceMs));
      if (g.trap?.hazardId === this.id) g.trap.progress = 0.45 + this.wobbleProgress * 0.55;
      if (this.wobbleProgress >= 1) {
        this.state = 'resolved';
        this.ridingTarget = null;
        g.clearTrap();
        this.ctx.killGary(g.line(CAUSES.snowballPatch), 'snowballed', g);
        this.ctx.emit({ type: 'snowballSmash', x: this.ballX, y: this.ballY, r: this.radius });
      }
    } else if (g.trap?.hazardId === this.id) {
      g.trap.progress = this.growth * 0.45;
    }
  }

  reset(): void {
    this.state = 'ready';
    this.passed = false;
    this.ignoredUntil = 0;
    this.radius = SNOWBALL.minRadius;
    this.ballX = this.def.x;
    this.ballY = this.ctx.terrain.heightAt(this.def.x) - SNOWBALL.minRadius;
    this.lastX = this.def.x;
    this.vx = 0;
    this.rollAngle = 0;
    this.wobbleAt = -1;
    this.wobbleProgress = 0;
    this.rideStartedAt = 0;
    this.ridingTarget = null;
  }
}

export const SNOWBALL_PATCH_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.snowballPatches ?? []).map((d) => new SnowballPatch(ctx, d)),
};
