import Matter from 'matter-js';
import { DUST_DEVIL, FEATHER, GARY, SYNERGY } from '../config';
import type { DustDevilDef, Pt } from '../level';
import type { Gary } from '../gary';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ObsessSteering, type TrapReleaseReason } from './hazard';

/**
 * A patrolling swirling desert Dust Devil ("ooh spinny sand!!").
 * - Walking blindly into its core flings Gary violently backward & skyward (high splat risk unless rescued).
 * - Chrono Bubble freezes patrol and disables the wind core so Gary walks safely through it.
 * - Entering while recently forward-Gusted OR with high Sunset Sprint Zeal triggers a controlled
 *   uphill aerial skip: DUST SURF! (+Faith, +Zeal, +Feather Landing grace).
 */
export class DustDevil implements Hazard {
  readonly kind = 'dustDevil';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return DUST_DEVIL.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  x: number;
  y: number;
  dir: 1 | -1 = 1;
  readonly radius: number;
  readonly speed: number;
  /** True while inside an active Chrono Bubble (renderer freezes swirl rings). */
  frozen = false;
  /** True while Gary is captured spiraling upward inside the vortex funnel (rescue window). */
  capturedGary = false;
  private capturedTarget: Gary | null = null;
  private capturedAt = 0;
  /** Timestamp of the last fling or Dust Surf launch. */
  lastLaunchAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: DustDevilDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh spinny sand!!';
    this.x = (def.minX + def.maxX) / 2;
    this.y = ctx.terrain.heightAt(this.x);
    this.radius = def.radius ?? DUST_DEVIL.radius;
    this.speed = def.speed ?? DUST_DEVIL.patrolSpeed;
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.y - GARY.radius - 12 };
  }

  alluring() {
    return !this.removed && !this.frozen;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.maxX + 120) this.passed = true;
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'default', act: 'carnivalSpin' };
  }

  obsess(g: Gary): boolean {
    if (this.frozen) return false;
    return this.capturedGary || Math.abs(g.x - this.x) < DUST_DEVIL.dangerDistance;
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.frozen || !g.alive) return false;
    if (this.capturedGary) return true;
    return Math.abs(g.x - this.x) <= DUST_DEVIL.dangerDistance && Math.abs(g.y - (this.y - 36)) <= DUST_DEVIL.height;
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.frozen || !g.alive) return false;
    if (this.capturedGary) return (this.ctx.now - this.capturedAt) / Math.max(400, DUST_DEVIL.orbitMs) >= 0.5;
    return Math.abs(g.x - this.x) <= this.radius + 26 && Math.abs(g.y - (this.y - 36)) <= DUST_DEVIL.height;
  }

  private launchDustSurf(g: Gary, now: number) {
    this.capturedGary = false;
    this.capturedTarget = null;
    this.lastLaunchAt = now;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (g.target === this) {
      this.ignoredUntil = now + 2200;
      g.target = null;
    }
    if (g.state === 'notice' || g.state === 'obsess' || g.state === 'dazed') g.setState('wander', now);
    const vx = Math.max(g.body.velocity.x * 0.5 + DUST_DEVIL.surfLaunchVx, DUST_DEVIL.surfLaunchVx);
    Matter.Body.setVelocity(g.body, { x: vx, y: -DUST_DEVIL.surfLaunchVy });
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 480);
    g.featherReadyUntil = Math.max(g.featherReadyUntil, now + FEATHER.graceMs + 700);
    g.lastGodTouchAt = now;
    g.lastGodTouchKind = 'gust';
    this.ctx.emit({ type: 'dustSurf', x: this.x, y: g.y });
    awardSynergy(
      this.ctx,
      'dustSurf',
      this.x,
      g.y,
      SYNERGY.dustSurfRefund,
      'Dust Surf',
      SYNERGY.dustSurfZeal,
    );
  }

  private ejectBackward(g: Gary, now: number) {
    this.capturedGary = false;
    this.capturedTarget = null;
    this.lastLaunchAt = now;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    g.lastGodTouchAt = -1e9;
    g.lastGodTouchKind = '';
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
    Matter.Body.setVelocity(g.body, { x: -DUST_DEVIL.flingVx, y: -DUST_DEVIL.flingVy });
    g.daze(now, true);
    this.ctx.emit({ type: 'dustFling', x: this.x, y: g.y });
  }

  releaseTrap(reason: TrapReleaseReason, now: number, dir?: Pt): boolean | void {
    if (!this.capturedGary) return;
    const g = this.capturedTarget ?? this.ctx.gary;
    if (reason === 'respawn') {
      this.capturedGary = false;
      this.capturedTarget = null;
      return;
    }
    if (reason === 'gust' && g.alive && (dir?.x ?? 0) > 1.2) {
      // Mid-spin forward Gust converts vortex capture straight into a glorious Dust Surf!
      this.launchDustSurf(g, now);
      return true;
    }
    this.capturedGary = false;
    this.capturedTarget = null;
    this.lastLaunchAt = now;
    if (g.trap?.hazardId === this.id) g.clearTrap();
    if (g.alive) {
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 450);
      if (reason === 'chrono') {
        Matter.Body.setVelocity(g.body, { x: 1.8, y: -2.0 });
      }
    }
    return true;
  }

  update(now: number) {
    if (this.removed) return;

    // Universal Chrono Freeze: pause patrol & core wind completely while inside a Chrono Bubble.
    const coreY = this.y - DUST_DEVIL.height * 0.35;
    if (this.ctx.powers.isPointInChrono(this.x, coreY) || this.ctx.powers.isPointInChrono(this.x, this.y - 16)) {
      if (this.capturedGary) this.releaseTrap('chrono', now);
      this.frozen = true;
      return;
    }
    this.frozen = false;

    // Patrol smoothly across [minX, maxX] following terrain elevation.
    if (this.def.maxX > this.def.minX + 4) {
      this.x += this.dir * this.speed;
      if (this.x >= this.def.maxX) {
        this.x = this.def.maxX;
        this.dir = -1;
      } else if (this.x <= this.def.minX) {
        this.x = this.def.minX;
        this.dir = 1;
      }
    }
    this.y = this.ctx.terrain.heightAt(this.x);

    if (this.capturedGary) {
      const g = this.capturedTarget ?? this.ctx.gary;
      if (!g.alive || g.trap?.hazardId !== this.id) {
        this.capturedGary = false;
        this.capturedTarget = null;
        return;
      }
      const elapsed = now - this.capturedAt;
      const progress = Math.min(1, elapsed / Math.max(400, DUST_DEVIL.orbitMs));
      g.trap.progress = progress;
      const ang = elapsed * 0.022;
      const orbitR = DUST_DEVIL.orbitRadius * (0.65 + 0.65 * progress);
      const oy = this.y - 34 - progress * (DUST_DEVIL.height * 0.68);
      Matter.Body.setPosition(g.body, { x: this.x + Math.cos(ang) * orbitR, y: oy });
      Matter.Body.setVelocity(g.body, { x: -Math.sin(ang) * 3.5, y: -1.2 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 180);
      g.lastGroundAt = -1e9;
      if (progress >= 1) {
        this.ejectBackward(g, now);
      }
      return;
    }

    if (this.ctx.won || now - this.lastLaunchAt < DUST_DEVIL.launchCooldownMs) return;

    for (const g of this.ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) continue;

      // Tapered funnel check matching the visual dust cone (narrow base at feet, wider aloft).
      const hFrac = Math.max(0, Math.min(1, (this.y - g.y) / DUST_DEVIL.height));
      const funnelR = this.radius * (0.62 + 0.76 * hFrac);
      const inCoreX = Math.abs(g.x - this.x) <= funnelR + GARY.radius * 0.4;
      const inCoreY = g.y >= this.y - DUST_DEVIL.height && g.y <= this.y + 12;
      if (!inCoreX || !inCoreY) continue;

      const recentlyForwardGusted = now - g.lastForwardGustAt <= DUST_DEVIL.surfGustWindowMs;
      const highZealUphill =
        this.ctx.capabilities.zealEnabled &&
        g.zeal >= DUST_DEVIL.surfMinZeal &&
        (g.facing > 0 || g.body.velocity.x >= 0.8);
      const dustSurf = recentlyForwardGusted || highZealUphill;

      g.interruptPray(now);
      g.lastGroundAt = -1e9;
      g.lastIceAt = -1e9;
      g.onIce = false;
      g.surfingUntil = 0;

      if (dustSurf) {
        this.launchDustSurf(g, now);
        return;
      }

      if (g.trap !== null) continue;
      // Blind walk-in: sweep Gary up into a swirling vortex orbit rescue window before violent ejection!
      this.capturedGary = true;
      this.capturedTarget = g;
      this.capturedAt = now;
      g.setTrap({ kind: 'vortexOrbit', hazardId: this.id, startedAt: now, progress: 0 });
      g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 220);
      this.ctx.emit({ type: 'dustFling', x: this.x, y: g.y });
      return;
    }
  }

  reset() {
    this.x = (this.def.minX + this.def.maxX) / 2;
    this.y = this.ctx.terrain.heightAt(this.x);
    this.dir = 1;
    this.frozen = false;
    this.capturedGary = false;
    this.capturedTarget = null;
    this.capturedAt = 0;
    this.lastLaunchAt = -1e9;
  }
}

export const DUST_DEVIL_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.dustDevils ?? []).map((d) => new DustDevil(ctx, d)),
};
