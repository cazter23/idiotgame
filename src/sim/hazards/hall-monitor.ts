import Matter from 'matter-js';
import { CAT, GARY, HALL_MONITOR, POWERS, SYNERGY, TICK_MS } from '../config';
import type { Gary } from '../gary';
import type { HallMonitorDef, Pt } from '../level';
import { LINES } from '../lines';
import { awardSynergy } from '../synergies';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
} from './hazard';

export type HallMonitorState = 'patrol' | 'whistle' | 'punt' | 'recover' | 'dazed';

/**
 * Grumpy Winged Hall Monitor patrolling Heaven HR's Sky Campus with a golden halo and velvet rope.
 * - Gary trots eagerly toward it trying to high-five ("FRIEND WITH WINGS!!").
 * - Blows a referee whistle & winds up for >= 1.36 s before evicting/punting Gary backward toward
 *   cloud drops or contraptions (non-lethal knockback by itself — pure slapstick!).
 * - 6-power sandbox:
 *   - Gust: shoves the frantic flapping bouncer backward or vaults Gary overhead.
 *   - Boulder: bonks it into a dizzy spinning-halo stun (`dazed`).
 *   - Earth: blocks its lunge so it face-plants into the pillar and gets dizzy.
 *   - Nimbus: bounces Gary off its halo or converts an eviction into a forward launch (`haloHop`!).
 *   - Tether: grabs the bouncer itself or swings Gary cleanly past.
 *   - Chrono: freezes it mid-windup so Gary can step/vault cleanly off its frozen halo (`haloHop`!).
 */
export class WingedHallMonitor implements Hazard {
  readonly kind = 'hallMonitor';
  readonly id = nextHazardId();
  readonly lureText = 'FRIEND WITH WINGS!!';
  readonly lureRadius = HALL_MONITOR.lureRadius;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly minX: number;
  readonly maxX: number;
  readonly baseY: number;
  readonly radius = HALL_MONITOR.radius;
  readonly body: Matter.Body;

  state: HallMonitorState = 'patrol';
  facing: 1 | -1 = -1;
  x: number;
  y: number;
  vx = 0;
  frozen = false;
  /** 0..1 whistle telegraph windup progress. */
  whistleProgress = 0;

  private stateElapsedMs = 0;
  private bobPhase = 0;
  private puntCooldownUntil = 0;
  private lastSynergyAt = -1e9;

  constructor(
    private ctx: Ctx,
    readonly def: HallMonitorDef,
  ) {
    this.minX = def.minX;
    this.maxX = def.maxX;
    this.x = (def.minX + def.maxX) * 0.5;
    const groundY = ctx.terrain.heightAt(this.x);
    this.baseY = def.y ?? groundY - 62;
    this.y = this.baseY;
    this.facing = def.facing ?? -1;

    this.body = Matter.Bodies.circle(this.x, this.y, this.radius, {
      isStatic: true,
      friction: 0.7,
      label: 'hallMonitor',
      collisionFilter: {
        category: CAT.goat,
        mask: 0xffffffff,
        group: 0,
      },
    });
    Matter.Composite.add(ctx.world, this.body);
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.y };
  }

  alluring(): boolean {
    if (this.removed || this.state === 'dazed' || this.frozen) return false;
    return true;
  }

  checkPassed(g: Gary): void {
    if (g.x > this.maxX + 95) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'keepMoving', speedFactor: 0.9, act: 'monitorWave' };
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'walkTo', x: this.x, speed: GARY.obsessSpeed * 0.9, act: 'monitorWave' };
  }

  obsess(g: Gary): boolean {
    if (this.state === 'dazed' || this.frozen) return false;
    return Math.abs(g.x - this.x) <= 125 && Math.abs(g.y - this.y) <= 120;
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.state === 'dazed' || this.frozen) return false;
    return (
      (this.state === 'whistle' || this.state === 'punt') &&
      Math.hypot(g.x - this.x, g.y - this.y) <= HALL_MONITOR.dangerDistance
    );
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.state === 'dazed' || this.frozen) return false;
    return (
      this.state === 'whistle' &&
      this.whistleProgress >= 0.72 &&
      Math.hypot(g.x - this.x, g.y - this.y) <= 115
    );
  }

  owns(body: Matter.Body): boolean {
    return body === this.body;
  }

  readonly gustPush = 1.4;

  gusted(now: number, strength: number, dx: number): void {
    if (this.removed || this.frozen) return;
    this.vx += dx * strength * 1.4;
    if (strength >= 3.2 && this.state === 'whistle') {
      // Strong gust blows the bouncer out of its whistle windup in cartoon panic!
      this.state = 'recover';
      this.stateElapsedMs = 0;
      this.whistleProgress = 0;
      this.puntCooldownUntil = now + 900;
    }
  }

  gustAt(now: number, x: number, y: number, dx: number, _dy: number, strength: number): void {
    if (this.removed || this.frozen) return;
    const dist = Math.hypot(x - this.x, y - this.y);
    if (dist <= 165) {
      const falloff = 1 - dist / 165;
      this.gusted(now, strength * falloff, dx);
    }
  }

  struck(now: number, _fromX: number, speed: number): void {
    if (this.removed || speed < 2.0) return;
    this.daze(now);
  }

  shockwave(point: Pt, radius: number): void {
    if (this.removed) return;
    if (Math.hypot(point.x - this.x, point.y - this.y) <= radius + this.radius) {
      this.daze(this.ctx.now);
    }
  }

  daze(now: number): void {
    if (this.state === 'dazed') {
      this.stateElapsedMs = 0;
      return;
    }
    this.state = 'dazed';
    this.stateElapsedMs = 0;
    this.whistleProgress = 0;
    this.vx = 0;
    this.ctx.emit({ type: 'monitorDaze', x: this.x, y: this.y });
    const g = this.ctx.gary;
    if (g.alive && g.target === this) {
      g.target = null;
      this.ignoredUntil = now + HALL_MONITOR.dazeMs;
      g.setState('wander', now);
      g.say(g.line(LINES.gone.hallMonitor!), 1400, 'aww');
    }
  }

  private blockedByPillar(nextX: number): boolean {
    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'sink' || p.h < 22) continue;
      const topY = p.baseY - p.h;
      if (
        Math.abs(p.x - nextX) <= this.radius + POWERS.earth.width * 0.5 &&
        this.y + this.radius >= topY &&
        this.y - this.radius <= p.baseY
      ) {
        return true;
      }
    }
    return false;
  }

  update(now: number): void {
    if (this.removed) return;
    const g = this.ctx.gary;

    // Chrono Bubble freezes the Hall Monitor solid so Gary can Halo Hop off its frozen head!
    this.frozen = Boolean(this.ctx.powers.isPointInChrono(this.x, this.y));
    if (this.frozen) {
      this.checkHaloHop(g, now, true);
      Matter.Body.setPosition(this.body, { x: this.x, y: this.y });
      return;
    }

    // Check head-bounce / Halo Hop with recent Nimbus launch!
    this.checkHaloHop(g, now, false);

    // Apply residual gust drift cleanly within extended bounds.
    if (Math.abs(this.vx) > 0.05) {
      const shifted = Math.max(this.minX - 90, Math.min(this.maxX + 120, this.x + this.vx));
      if (!this.blockedByPillar(shifted)) this.x = shifted;
      else if (Math.abs(this.vx) > 2.2) this.daze(now);
      this.vx *= 0.86;
    } else {
      this.vx = 0;
    }

    this.bobPhase += TICK_MS * 0.0045;
    const hoverBob = Math.sin(this.bobPhase) * 6;

    if (this.state === 'dazed') {
      this.stateElapsedMs += TICK_MS;
      this.y = this.baseY + 12 + Math.sin(this.bobPhase * 2) * 3;
      if (this.stateElapsedMs >= HALL_MONITOR.dazeMs) {
        this.state = 'patrol';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'patrol') {
      this.whistleProgress = 0;
      const speed = this.def.speed ?? HALL_MONITOR.patrolSpeed;
      const nextX = this.x + this.facing * speed;
      if (nextX <= this.minX) {
        this.x = this.minX;
        this.facing = 1;
      } else if (nextX >= this.maxX) {
        this.x = this.maxX;
        this.facing = -1;
      } else if (this.blockedByPillar(nextX)) {
        this.facing = (this.facing === 1 ? -1 : 1) as 1 | -1;
      } else {
        this.x = nextX;
      }
      this.y = this.baseY + hoverBob;

      // Spot Gary approaching -> blow whistle and wind up!
      if (
        g.alive &&
        !this.ctx.won &&
        now >= this.puntCooldownUntil &&
        Math.abs(g.x - this.x) <= 135 &&
        Math.abs(g.y - this.y) <= 115
      ) {
        this.state = 'whistle';
        this.stateElapsedMs = 0;
        this.facing = g.x <= this.x ? -1 : 1;
        this.ctx.emit({ type: 'monitorWhistle', x: this.x, y: this.y });
      }
    } else if (this.state === 'whistle') {
      this.stateElapsedMs += TICK_MS;
      this.whistleProgress = Math.min(1, this.stateElapsedMs / HALL_MONITOR.whistleMs);
      this.facing = g.x <= this.x ? -1 : 1;
      // Puff up and flutter nervously while blowing whistle.
      this.y = this.baseY - 6 + Math.sin(this.stateElapsedMs * 0.04) * 3;
      if (this.stateElapsedMs >= HALL_MONITOR.whistleMs) {
        this.state = 'punt';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'punt') {
      this.stateElapsedMs += TICK_MS;
      const lungeSpeed = 4.4;
      const nextX = Math.max(this.minX - 45, Math.min(this.maxX + 45, this.x + this.facing * lungeSpeed));
      if (this.blockedByPillar(nextX)) {
        // Bonked face-first into an Earth Pillar -> dizzy halo!
        this.daze(now);
      } else {
        this.x = nextX;
        this.y = this.baseY + 4;
        if (
          g.alive &&
          !this.ctx.won &&
          !g.inRespawnProtection(now) &&
          Math.hypot(g.x - this.x, g.y - this.y) <= this.radius + GARY.radius + 16
        ) {
          // Eviction punt! Always throws Gary downhill (left) unless monitor is facing uphill to clear him.
          const puntDir = -1;
          Matter.Body.setVelocity(g.body, {
            x: puntDir * HALL_MONITOR.puntVx,
            y: -HALL_MONITOR.puntVy,
          });
          g.lastGroundAt = -1e9;
          g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 380);
          g.daze(now, true);
          this.puntCooldownUntil = now + 1400;
          this.state = 'recover';
          this.stateElapsedMs = 0;
          this.ctx.emit({ type: 'monitorPunt', x: this.x, y: this.y });
        }
      }
      if (this.state === 'punt' && this.stateElapsedMs >= 320) {
        this.state = 'recover';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'recover') {
      this.stateElapsedMs += TICK_MS;
      this.whistleProgress = 0;
      this.y = this.baseY + hoverBob;
      if (this.stateElapsedMs >= 700) {
        this.state = 'patrol';
        this.stateElapsedMs = 0;
      }
    }

    Matter.Body.setPosition(this.body, { x: this.x, y: this.y });
  }

  private checkHaloHop(g: Gary, now: number, viaChrono: boolean): void {
    if (!g.alive || this.ctx.won || now - this.lastSynergyAt < 2600) return;
    const aboveHalo =
      Math.abs(g.x - this.x) <= this.radius + GARY.radius + 14 &&
      g.y < this.y - 6 &&
      g.feetY >= this.y - this.radius - 18 &&
      g.feetY <= this.y + 8;
    if (!aboveHalo) return;
    const viaNimbus = !viaChrono && now - g.lastNimbusBounceAt <= 900;
    if (!viaChrono && !viaNimbus) return;

    this.lastSynergyAt = now;
    Matter.Body.setVelocity(g.body, { x: Math.max(5.4, g.body.velocity.x + 2.2), y: -8.8 });
    g.lastGroundAt = -1e9;
    g.ignoreImpactUntil = Math.max(g.ignoreImpactUntil, now + 520);
    if (!viaChrono) this.daze(now);
    awardSynergy(
      this.ctx,
      'haloHop',
      this.x,
      this.y - this.radius - 14,
      SYNERGY.haloHopRefund,
      'HALO HOP',
      SYNERGY.haloHopZeal,
    );
  }

  reset(): void {
    this.x = (this.minX + this.maxX) * 0.5;
    this.y = this.baseY;
    this.vx = 0;
    this.facing = this.def.facing ?? -1;
    this.state = 'patrol';
    this.stateElapsedMs = 0;
    this.whistleProgress = 0;
    this.frozen = false;
    this.puntCooldownUntil = 0;
    this.lastSynergyAt = -1e9;
    this.passed = false;
    this.ignoredUntil = 0;
    Matter.Body.setPosition(this.body, { x: this.x, y: this.y });
  }
}

export const HALL_MONITOR_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.hallMonitors ?? []).map((def) => new WingedHallMonitor(ctx, def)),
};
