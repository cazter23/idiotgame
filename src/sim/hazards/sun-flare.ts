import Matter from 'matter-js';
import { GARY, POWERS, SUN_FLARE, SYNERGY, TICK_MS } from '../config';
import type { Gary } from '../gary';
import type { Pt, SunFlareDef } from '../level';
import { CAUSES, LINES } from '../lines';
import { awardSynergy } from '../synergies';
import { RollingBoulder } from './boulder';
import {
  nextHazardId,
  type Ctx,
  type Hazard,
  type HazardType,
  type NoticeSteering,
  type ObsessSteering,
} from './hazard';

export type SunFlarePhase = 'dormant' | 'telegraph' | 'active';

/**
 * Nervous Sun Flare (Act 4 — The Solar Threshold): as Gary approaches the giant Sun,
 * the Sun nervously fires telegraphed vertical golden flare pillars down onto glowing marble sigils.
 * - Rising golden floor sigil telegraphs for >= 1.45 s before erupting.
 * - 6-power sandbox:
 *   - Earth Pillar acts as a divine parasol clipping the beam at its crest (`occludedY`) and awarding `sunscreen`!
 *   - Chrono Bubble crystallizes the active flare harmlessly into glowing glass (+ Slipstream).
 *   - Sky Boulder dropped through an active flare superheats into a blazing forward-rolling meteor (`sunscreen`!).
 *   - Gust / Nimbus / Tether weave cleanly between flare cycles.
 */
export class NervousSunFlare implements Hazard {
  readonly kind = 'sunFlare';
  readonly id = nextHazardId();
  get triggerId(): string | undefined { return this.def.id; }
  onTrigger(): void {
    this.triggerToggle();
  }
  readonly lureText: string;
  readonly noticeStyle = 'skyward' as const;
  readonly lureRadius = SUN_FLARE.lureRadius;
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly x: number;
  readonly groundY: number;
  readonly topY: number;
  readonly halfWidth: number;
  readonly periodMs: number;
  readonly telegraphMs: number;
  readonly activeMs: number;
  readonly phaseOffsetMs: number;

  phase: SunFlarePhase = 'dormant';
  /** 0..1 intensity of telegraph shimmer or active beam core. */
  intensity = 0;
  /** Bottom Y where the vertical beam terminates (clipped by an Earth Pillar canopy or solid platform). */
  occludedY: number;
  /** True when blocked by an Earth Pillar canopy above the floor. */
  shieldedByEarth = false;
  /** True while crystallized harmlessly by a Chrono Bubble. */
  frozen = false;
  /** Extra triggerPad hold: keeps the flare dormant and off. */
  externalPaused = false;

  private elapsedMs = 0;
  private lastSynergyAt = -1e9;
  private superheatedIds = new Set<number>();

  constructor(
    private ctx: Ctx,
    readonly def: SunFlareDef,
  ) {
    this.lureText = def.lureText?.trim() || 'ooh warm spot!!';
    this.x = def.x;
    this.groundY = def.groundY ?? ctx.terrain.heightAt(def.x);
    this.topY = this.groundY - (def.height ?? 520);
    this.halfWidth = Math.max(18, def.halfWidth ?? SUN_FLARE.halfWidth);
    this.periodMs = Math.max(3000, def.periodMs ?? SUN_FLARE.periodMs);
    this.telegraphMs = Math.max(1200, def.telegraphMs ?? SUN_FLARE.telegraphMs);
    this.activeMs = Math.max(900, def.activeMs ?? SUN_FLARE.activeMs);
    this.phaseOffsetMs = def.phaseOffsetMs ?? 0;
    this.occludedY = this.groundY;
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.groundY - 12 };
  }

  alluring(): boolean {
    if (this.removed || this.frozen) return false;
    return this.phase !== 'dormant';
  }

  checkPassed(g: Gary): void {
    if (g.x > this.x + this.halfWidth + 90) this.passed = true;
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'keepMoving', speedFactor: 0.9, act: 'sunbathe' };
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'walkTo', x: this.x, speed: GARY.obsessSpeed * 0.85, act: 'sunbathe' };
  }

  obsess(g: Gary): boolean {
    if (this.frozen) return false;
    return this.phase !== 'dormant' && Math.abs(g.x - this.x) <= this.halfWidth + 32;
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.frozen || this.shieldedByEarth) return false;
    return this.phase !== 'dormant' && Math.abs(g.x - this.x) <= SUN_FLARE.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (this.removed || this.frozen || this.shieldedByEarth) return false;
    return (
      ((this.phase === 'telegraph' && this.intensity >= 0.72) || this.phase === 'active') &&
      Math.abs(g.x - this.x) <= this.halfWidth + 24
    );
  }

  coversGround(px: number): boolean {
    return Math.abs(px - this.x) <= this.halfWidth + 10;
  }

  /** Find highest Earth Pillar or solid platform canopy clipping the vertical beam column. */
  private resolveOcclusion(): { y: number; byEarth: boolean } {
    let bestY = this.groundY;
    let byEarth = false;

    for (const p of this.ctx.powers.pillars) {
      if (p.phase === 'sink' || p.h < 28) continue;
      if (Math.abs(p.x - this.x) <= this.halfWidth + POWERS.earth.width * 0.45) {
        const topY = p.baseY - p.h;
        if (topY < bestY) {
          bestY = topY;
          byEarth = true;
        }
      }
    }

    for (const plat of this.ctx.terrain.platforms) {
      if (!plat.solid) continue;
      if (this.x >= plat.x1 - 6 && this.x <= plat.x2 + 6 && plat.y < bestY && plat.y > this.topY) {
        bestY = plat.y;
        byEarth = false;
      }
    }

    return { y: bestY, byEarth };
  }

  /** Toggle external triggerPad pause; while paused the flare stays dormant and off. */
  triggerToggle(): void {
    this.externalPaused = !this.externalPaused;
    if (this.externalPaused) {
      this.phase = 'dormant';
      this.intensity = 0;
      this.frozen = false;
      this.shieldedByEarth = false;
      this.occludedY = this.groundY;
    }
  }

  update(now: number): void {
    if (this.removed) return;

    if (this.externalPaused) {
      this.phase = 'dormant';
      this.intensity = 0;
      this.frozen = false;
      this.shieldedByEarth = false;
      this.occludedY = this.groundY;
      return;
    }

    // Chrono Bubble crystallizes the flare column harmlessly.
    this.frozen = Boolean(
      this.ctx.powers.isPointInChrono(this.x, this.groundY - 40) ||
        this.ctx.powers.isPointInChrono(this.x, this.groundY - 140),
    );

    const prevPhase = this.phase;
    if (!this.frozen) {
      this.elapsedMs += TICK_MS;
    }

    const cycleT = (this.elapsedMs + this.phaseOffsetMs) % this.periodMs;
    const dormantMs = Math.max(400, this.periodMs - this.telegraphMs - this.activeMs);
    if (cycleT < dormantMs) {
      this.phase = 'dormant';
      this.intensity = 0;
    } else if (cycleT < dormantMs + this.telegraphMs) {
      this.phase = 'telegraph';
      this.intensity = (cycleT - dormantMs) / this.telegraphMs;
    } else {
      this.phase = 'active';
      const u = (cycleT - dormantMs - this.telegraphMs) / this.activeMs;
      this.intensity = Math.sin(Math.min(1, u) * Math.PI * 0.85 + 0.15);
    }

    if (prevPhase !== 'telegraph' && this.phase === 'telegraph') {
      this.ctx.emit({ type: 'flareTelegraph', x: this.x, y: this.groundY });
    } else if (prevPhase !== 'active' && this.phase === 'active') {
      this.ctx.emit({ type: 'flareErupt', x: this.x, y: this.groundY });
    }

    const occ = this.resolveOcclusion();
    this.occludedY = occ.y;
    this.shieldedByEarth = occ.byEarth;

    if (this.phase !== 'active' || this.frozen) return;

    // Superheat any Sky Boulder falling through the active flare into a blazing uphill meteor!
    for (const h of this.ctx.hazards) {
      if (h.removed || !(h instanceof RollingBoulder) || this.superheatedIds.has(h.id)) continue;
      const p = h.body.position;
      if (Math.abs(p.x - this.x) <= this.halfWidth + h.radius && p.y >= this.topY && p.y <= this.occludedY) {
        this.superheatedIds.add(h.id);
        Matter.Body.setVelocity(h.body, { x: Math.max(8.8, Math.abs(h.body.velocity.x) + 6.2), y: -4.2 });
        this.ctx.emit({ type: 'flareSuperheat', x: p.x, y: p.y });
        if (now - this.lastSynergyAt >= 2600) {
          this.lastSynergyAt = now;
          awardSynergy(
            this.ctx,
            'sunscreen',
            p.x,
            p.y - 20,
            SYNERGY.sunscreenRefund,
            'SUNSCREEN',
            SYNERGY.sunscreenZeal,
          );
        }
      }
    }

    if (this.ctx.won) return;

    for (const g of this.ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) continue;

      const inColumnX = Math.abs(g.x - this.x) <= this.halfWidth + GARY.radius * 0.55;
      if (!inColumnX) continue;

      // Sheltered cleanly underneath an Earth Pillar parasol -> SUNSCREEN! synergy!
      if (this.shieldedByEarth && g.y >= this.occludedY + 6) {
        if (now - this.lastSynergyAt >= 2600) {
          this.lastSynergyAt = now;
          awardSynergy(
            this.ctx,
            'sunscreen',
            this.x,
            this.occludedY - 18,
            SYNERGY.sunscreenRefund,
            'SUNSCREEN',
            SYNERGY.sunscreenZeal,
          );
          if (g.target === this) {
            g.target = null;
            this.ignoredUntil = now + 2200;
            g.setState('wander', now);
            g.say(g.line(LINES.gone.sunFlare!), 1400, 'aww');
          }
        }
        continue;
      }

      // Unshielded exposure inside active golden flare column.
      if (g.y - GARY.radius <= this.occludedY && g.y + GARY.radius >= this.topY) {
        g.inSolarBeam = true;
        g.solarHeat = Math.min(1, g.solarHeat + TICK_MS / SUN_FLARE.scorchMs);
        if (g.solarHeat >= 1) {
          this.ctx.killGary(g.line(CAUSES.flared), 'flared', g);
        }
      }
    }
  }

  reset(): void {
    this.phase = 'dormant';
    this.intensity = 0;
    this.occludedY = this.groundY;
    this.shieldedByEarth = false;
    this.frozen = false;
    this.externalPaused = false;
    this.elapsedMs = 0;
    this.lastSynergyAt = -1e9;
    this.superheatedIds.clear();
    this.passed = false;
    this.ignoredUntil = 0;
  }
}

export const SUN_FLARE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.sunFlares ?? []).map((def) => new NervousSunFlare(ctx, def)),
  deaths: {
    flared: ({ facing, spawn, pose }) => {
      spawn.vel = { x: -facing * 2.4, y: -7.2 };
      spawn.spin = -facing * 0.16;
      Object.assign(pose, { shL: -2.9, shR: -2.9, elL: -0.2, elR: -0.2, hipL: 0.35, hipR: -0.35 });
      return { lost: 'beanie' };
    },
  },
};
