import Matter from 'matter-js';
import { CAT, GARY, HALL_MONITOR, POWERS, SYNERGY, TICK_MS } from '../config';
import type { Gary } from '../gary';
import type { HallMonitorDef, Pt } from '../level';
import type { PuntTargetSpan } from '../mountains';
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
  readonly lureText: string;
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
    this.lureText = def.lureText?.trim() || 'FRIEND WITH WINGS!!';
    this.minX = def.minX;
    this.maxX = def.maxX;
    this.x = (def.minX + def.maxX) * 0.5;
    const groundY = ctx.terrain.heightAt(this.x);
    this.baseY = def.y ?? groundY - 42;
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
    return { mode: 'slow', speedFactor: 0.65, act: 'monitorWave' };
  }

  obsessSteering(): ObsessSteering {
    // Gary trots eagerly right up in front of the bouncer waving for a high-five instead of walking past it.
    const standX = this.x - (this.radius + GARY.radius + 8);
    return { mode: 'walkTo', x: standX, speed: GARY.obsessSpeed * 0.92, facing: 1, act: 'monitorWave' };
  }

  obsess(g: Gary): boolean {
    if (this.state === 'dazed' || this.frozen) return false;
    return Math.abs(g.x - this.x) <= 155 && Math.abs(g.y - this.y) <= 130;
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
    this.vx += dx * strength * 1.65;
    if (strength >= 2.2 && this.state === 'whistle') {
      // Strong gust blows the bouncer out of its whistle windup in cartoon panic!
      this.state = 'recover';
      this.stateElapsedMs = 0;
      this.whistleProgress = 0;
      this.puntCooldownUntil = now + 1050;
    }
  }

  gustAt(now: number, x: number, y: number, dx: number, _dy: number, strength: number): void {
    if (this.removed || this.frozen) return;
    const dist = Math.hypot(x - this.x, y - this.y);
    if (dist <= 210) {
      const falloff = 1 - dist / 210;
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
    for (const g of this.ctx.garys) {
      if (g.alive && g.target === this) {
        g.target = null;
        this.ignoredUntil = now + HALL_MONITOR.dazeMs;
        g.setState('wander', now);
        g.say(g.line(LINES.gone.hallMonitor!), 1400, 'aww');
      }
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
      this.body.collisionFilter.mask = 0xffffffff;
      for (const gr of this.ctx.garys) this.checkHaloHop(gr, now, true);
      Matter.Body.setPosition(this.body, { x: this.x, y: this.y });
      return;
    }

    // Check head-bounce / Halo Hop with recent Nimbus launch!
    for (const gr of this.ctx.garys) this.checkHaloHop(gr, now, false);

    // Yield body collision to a god-boosted Gary flying horizontally past (or while dazed/recovering)
    // so a forward Gust across Void #1 isn't brick-walled back into the gap; keep top Halo-Hop & unhelped stops solid.
    const shouldYieldToGary =
      this.state === 'dazed' ||
      this.state === 'recover' ||
      this.ctx.garys.some((gr) => {
        if (!gr.alive) return false;
        const boosted =
          now <= gr.gustYieldUntil ||
          now - gr.lastForwardGustAt <= 1400 ||
          now - gr.lastNimbusBounceAt <= 900 ||
          now - gr.lastTetherAt <= 900;
        const aboveHead = gr.y < this.y - this.radius - 6 && gr.body.velocity.y >= -1.5;
        return boosted && !aboveHead && Math.hypot(gr.x - this.x, gr.y - this.y) <= this.radius + GARY.radius + 95;
      });
    this.body.collisionFilter.mask = shouldYieldToGary ? ~CAT.gary : 0xffffffff;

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

      // Spot Gary approaching -> drop to eye level, blow whistle, and set up the velvet-rope blockade!
      if (
        g.alive &&
        !this.ctx.won &&
        now >= this.puntCooldownUntil &&
        g.x <= this.maxX + 20 &&
        Math.abs(g.x - this.x) <= 165 &&
        Math.abs(g.y - this.y) <= 130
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
      // Swoop down to Gary's chest height and shadow him inside the patrol lane so he cannot casually stroll underneath!
      const groundY = this.ctx.terrain.heightAt(this.x);
      const blockY = Math.min(groundY - 28, this.baseY + 24);
      this.y += (blockY - this.y) * 0.18 + Math.sin(this.stateElapsedMs * 0.045) * 2.2;
      const godBoosted =
        now <= g.gustYieldUntil ||
        now - g.lastForwardGustAt <= 1400 ||
        now - g.lastNimbusBounceAt <= 900 ||
        now - g.lastTetherAt <= 900;
      if (g.alive && !this.ctx.won && !godBoosted) {
        const wantX = Math.max(this.minX - 24, Math.min(this.maxX + 24, g.x + 48));
        const stepX = this.x + Math.max(-2.4, Math.min(2.4, wantX - this.x));
        if (!this.blockedByPillar(stepX)) this.x = stepX;
        // Velvet-rope chest-bump: keep unassisted Gary firmly behind the velvet rope so he cannot slip or hop past,
        // without teleporting a Gust / Nimbus / Tether-boosted Gary backward into the void.
        const minGap = this.radius + GARY.radius + 4;
        const blockVert = this.radius + GARY.radius + 42;
        if (g.x > this.x - minGap && g.x < this.x + 22 && Math.abs(g.y - this.y) <= blockVert) {
          Matter.Body.setPosition(g.body, { x: this.x - minGap, y: g.y });
          if (g.body.velocity.x > 0) {
            Matter.Body.setVelocity(g.body, {
              x: -1.6,
              y: g.body.velocity.y < -2 ? -1.5 : g.body.velocity.y,
            });
          }
          g.drive = 0;
        }
      }
      if (this.stateElapsedMs >= HALL_MONITOR.whistleMs) {
        this.state = 'punt';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'punt') {
      this.stateElapsedMs += TICK_MS;
      const lungeSpeed = 6.6;
      const nextX = Math.max(this.minX - 75, Math.min(this.maxX + 65, this.x + this.facing * lungeSpeed));
      if (this.blockedByPillar(nextX)) {
        // Bonked face-first into an Earth Pillar -> dizzy halo!
        this.daze(now);
      } else {
        this.x = nextX;
        const groundY = this.ctx.terrain.heightAt(this.x);
        const swoopY = Math.min(groundY - 24, this.baseY + 26);
        this.y += (swoopY - this.y) * 0.25;
        for (const gr of this.ctx.garys) {
          if (
            gr.alive &&
            !this.ctx.won &&
            !gr.inRespawnProtection(now) &&
            Math.hypot(gr.x - this.x, gr.y - this.y) <= this.radius + GARY.radius + 36
          ) {
            // Forceful eviction punt aimed straight into the nearest void within 320px (or downhill -1 if none).
            const { vx: puntVx, vy: puntVy } = this.computePuntVelocity(gr);
            Matter.Body.setVelocity(gr.body, { x: puntVx, y: puntVy });
            gr.lastGroundAt = -1e9;
            gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 450);
            gr.daze(now, true);
            this.puntCooldownUntil = now + 850;
            this.state = 'recover';
            this.stateElapsedMs = 0;
            this.ctx.emit({ type: 'monitorPunt', x: this.x, y: this.y });
          }
        }
      }
      if (this.state === 'punt' && this.stateElapsedMs >= 460) {
        this.state = 'recover';
        this.stateElapsedMs = 0;
      }
    } else if (this.state === 'recover') {
      this.stateElapsedMs += TICK_MS;
      this.whistleProgress = 0;
      this.y += (this.baseY + hoverBob - this.y) * 0.16;
      if (this.stateElapsedMs >= 450) {
        this.state = 'patrol';
        this.stateElapsedMs = 0;
      }
    }

    Matter.Body.setPosition(this.body, { x: this.x, y: this.y });
  }

  /** Find the nearest eviction drop/void span within 320px on the same deck level, if any. */
  private nearestVoid(): PuntTargetSpan | null {
    const spans = this.ctx.puntTargetSpans?.() ?? [];
    if (spans.length === 0) return null;
    let best: PuntTargetSpan | null = null;
    let bestDist = Infinity;
    for (const v of spans) {
      if (Math.abs(v.deckY - this.baseY) > 180) continue;
      const edgeDist = this.x < v.x1 ? v.x1 - this.x : this.x > v.x2 ? this.x - v.x2 : 0;
      if (edgeDist <= 320 && edgeDist < bestDist) {
        bestDist = edgeDist;
        best = v;
      }
    }
    return best;
  }

  /** Compute a punchy, flat eviction arc aimed squarely into the nearest void (or downhill -1 if none). */
  private computePuntVelocity(g: Gary): { vx: number; vy: number } {
    const v = this.nearestVoid();
    if (!v) {
      return { vx: -HALL_MONITOR.puntVx, vy: -HALL_MONITOR.puntVy };
    }
    const targetX = (v.x1 + v.x2) * 0.5;
    const dx = targetX - g.x;
    const dir = dx <= 0 ? -1 : 1;
    const distX = Math.abs(dx);
    // Flat, punchy eviction pop scaled so Gary drops squarely into the void center instead of overshooting the far rim.
    const vyMag = Math.min(HALL_MONITOR.puntVy, Math.max(4.4, HALL_MONITOR.puntVy * 0.65));
    const grav = (this.ctx as { engine?: Matter.Engine }).engine?.gravity ?? this.ctx.world.gravity;
    const gravityY = grav && Number.isFinite(grav.y * grav.scale) ? grav.y * grav.scale : 0.001;
    if (gravityY <= 1e-6) {
      return { vx: dir * HALL_MONITOR.puntVx, vy: -vyMag };
    }
    const gPerTick = gravityY * TICK_MS * TICK_MS;
    const deltaY = Math.max(0, v.deckY + 12 - g.y);
    const flightTicks = (vyMag + Math.sqrt(vyMag * vyMag + 2 * gPerTick * deltaY)) / gPerTick;
    const drag = 1 - g.body.frictionAir;
    const effTicks = (1 - Math.pow(drag, flightTicks)) / Math.max(1e-4, 1 - drag);
    const vxMag = Math.min(HALL_MONITOR.puntVx, Math.max(4.2, distX / Math.max(1, effTicks)));
    return { vx: dir * vxMag, vy: -vyMag };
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
