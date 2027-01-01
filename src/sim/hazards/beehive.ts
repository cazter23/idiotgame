import Matter from 'matter-js';
import { BEEHIVE, GARY, POWERS, SKILL, SYNERGY, TICK_MS } from '../config';
import type { BeehiveDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { Bear } from './bear';
import { Goat } from './goat';
import { RollingBoulder } from './boulder';
import { GrowingSnowball } from './snowball';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ProjectileSmashTarget } from './hazard';

export type BeehiveState = 'hanging' | 'poking' | 'swarm' | 'sabotage' | 'scattered' | 'knocked';

/**
 * A hanging beehive above the trail ("HONEY!!"). Gary walks under it and pokes it (`pokeMs` telegraph),
 * unleashing an angry buzzing bee swarm that chases him into a blind uphill panic sprint straight into
 * whatever hazards lie ahead — or stings him to death ('stung') if sustained.
 *
 * Counters:
 * - Gust scatters the active swarm (calms Gary, earns a shrine).
 * - Sky Boulder knocks the hanging hive out early before he pokes it.
 * - Raise Earth temporarily blocks Gary from poking the hive or sprinting into hazards ahead.
 */
export class Beehive implements Hazard {
  readonly kind = 'beehive';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return BEEHIVE.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  state: BeehiveState = 'hanging';
  /** 0..1 while Gary pokes the hanging hive. */
  poke = 0;
  /** 0..1 while the bee swarm stings Gary; kills him at 1. */
  sting = 0;
  /** Live world position of the chasing bee swarm (starts at the hanging hive). */
  swarmX: number;
  swarmY: number;
  /** When the swarm was scattered or hive knocked down (for renderer fade/drop). */
  endedAt = -1e9;
  /** Whether the hive had already burst into a swarm before Bee Sabotage began (renderer hides it). */
  sabotageBurst = false;
  private sabotageVictim: Bear | Goat | null = null;
  private sabotageUntil = 0;
  private panicStartedAt = -1e9;
  private chasedTarget: Gary | null = null;

  constructor(
    private ctx: Ctx,
    readonly def: BeehiveDef,
  ) {
    this.lureText = def.lureText?.trim() || 'HONEY!!';
    this.swarmX = def.x;
    this.swarmY = this.hiveY;
  }

  get x() {
    return this.def.x;
  }

  get hiveY() {
    return this.ctx.terrain.heightAt(this.def.x) - (this.def.height ?? BEEHIVE.hangHeight);
  }

  lurePoint(): Pt {
    return { x: this.def.x, y: this.ctx.terrain.heightAt(this.def.x) - GARY.radius };
  }

  alluring() {
    return this.state === 'hanging' || this.state === 'poking';
  }

  checkPassed(g: Gary) {
    if (this.state !== 'swarm' && g.x > this.def.x + 120) this.passed = true;
  }

  getProjectileSmashTarget(): ProjectileSmashTarget | null {
    if (this.state !== 'hanging' && this.state !== 'poking') return null;
    const lp = this.lurePoint();
    return {
      x: lp.x,
      y: lp.y,
      radius: 36,
      onHit: (hitNow) => this.knockDown(hitNow),
    };
  }

  private under(g: Gary) {
    return Math.abs(g.x - this.def.x) < BEEHIVE.underRange;
  }

  obsess(g: Gary): boolean {
    return this.alluring() && this.under(g);
  }

  threatens(g: Gary): boolean {
    if (!g.alive) return false;
    return this.state === 'swarm' || this.state === 'poking';
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return this.state === 'swarm' && this.sting >= SKILL.clutchBeeFraction;
  }

  /** Knock the hanging hive out early (Sky Boulder impact or direct fall-through). Returns true if Bee Sabotage triggered. */
  knockDown(now: number, directGodHit = false): boolean {
    if (this.state !== 'hanging' && this.state !== 'poking') return false;
    this.poke = 0;
    const baseY = this.ctx.terrain.heightAt(this.def.x);
    const victims = this.nearbyVictims(now, this.def.x, baseY, SYNERGY.hiveSabotageRadius);
    if (victims.length > 0) {
      let target = victims[0];
      let best = Infinity;
      for (const v of victims) {
        const p = v.lurePoint();
        const d = Math.hypot(p.x - this.def.x, p.y - baseY);
        if (d < best) {
          best = d;
          target = v;
        }
      }
      this.ctx.emit({ type: 'hiveKnock', x: this.def.x, y: this.hiveY });
      this.startSabotage(now, victims, target, this.def.x, this.hiveY, false);
      return true;
    }
    this.state = 'knocked';
    this.endedAt = now;
    this.ctx.emit({ type: 'hiveKnock', x: this.def.x, y: this.hiveY });
    if (directGodHit) {
      awardSynergy(this.ctx, 'bullseye', this.def.x, this.hiveY, SYNERGY.bullseyeRefund, 'Bullseye');
    } else {
      this.ctx.message('The beehive is knocked clean off the branch!');
    }
    return false;
  }

  private nearbyVictims(now: number, x: number, y: number, range: number): (Bear | Goat)[] {
    const out: (Bear | Goat)[] = [];
    for (const h of this.ctx.hazards) {
      if (h.removed) continue;
      if (h instanceof Bear) {
        if (!h.scared(now) && Math.hypot(h.x - x, h.lurePoint().y - y) <= range) out.push(h);
      } else if (h instanceof Goat) {
        if (!h.dazed(now) && Math.hypot(h.x - x, h.lurePoint().y - y) <= range) out.push(h);
      }
    }
    return out;
  }

  private startSabotage(
    now: number,
    victims: readonly (Bear | Goat)[],
    target: Bear | Goat,
    startX: number,
    startY: number,
    burst: boolean,
  ) {
    this.state = 'sabotage';
    this.poke = 0;
    this.sting = 0;
    this.endedAt = now;
    this.sabotageBurst = burst;
    this.sabotageVictim = target;
    this.sabotageUntil = now + SYNERGY.beeSabotageDurationMs;
    this.swarmX = startX;
    this.swarmY = startY;
    for (const v of victims) {
      if (v instanceof Bear) v.scare(now, startX);
      else v.daze(now, 'Angry bees swarm the goat!');
    }
    const p = target.lurePoint();
    awardSynergy(this.ctx, 'beeSabotage', p.x, p.y, SYNERGY.beeSabotageRefund, 'Bee Sabotage');
  }

  private redirectTarget(now: number, dx: number, dy: number): Bear | Goat | null {
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    let best: Bear | Goat | null = null;
    let bestDist = Infinity;
    for (const h of this.ctx.hazards) {
      if (h.removed) continue;
      let c: Bear | Goat;
      if (h instanceof Bear) {
        if (h.scared(now)) continue;
        c = h;
      } else if (h instanceof Goat) {
        if (h.dazed(now)) continue;
        c = h;
      } else continue;
      const p = c.lurePoint();
      const vx = p.x - this.swarmX;
      const vy = p.y - this.swarmY;
      const d = Math.hypot(vx, vy);
      if (d > SYNERGY.swarmRedirectRange || d >= bestDist) continue;
      const dot = d > 0 ? (vx * ux + vy * uy) / d : 1;
      if (dot < SYNERGY.swarmRedirectMinDot) continue;
      best = c;
      bestDist = d;
    }
    return best;
  }

  /** A pond splash chain scatters an active swarm without touching Gary or other hazards. */
  scatterBySplash(now: number) {
    if (this.state !== 'swarm') return;
    this.state = 'scattered';
    this.sting = 0;
    this.endedAt = now;
    const g = this.chasedTarget ?? this.ctx.gary;
    this.chasedTarget = null;
    g.panicking = false;
    if (g.target === this) g.target = null;
    this.ctx.emit({ type: 'beeSwarm', x: this.swarmX, y: this.swarmY, kind: 'scatter' });
  }

  update(now: number) {
    if (this.state === 'hanging' || this.state === 'poking') {
      if (this.ctx.powers.isPointInChrono(this.def.x, this.hiveY)) return;
      // A falling boulder or vaulted snowball clipping the hanging hive in mid-air knocks it down immediately.
      for (const h of this.ctx.hazards) {
        if ((h instanceof RollingBoulder || h instanceof GrowingSnowball) && !h.removed) {
          if (Math.hypot(h.x - this.def.x, h.body.position.y - this.hiveY) < h.radius + 28) {
            this.knockDown(now, h instanceof RollingBoulder && h.godMade);
            return;
          }
        }
      }

      const poker = this.ctx.garys.find(
        (gr) => gr.alive && gr.state === 'obsess' && gr.target === this && this.under(gr) && gr.grounded(now),
      );
      if (poker) {
        this.state = 'poking';
        this.poke += TICK_MS / Math.max(1, BEEHIVE.pokeMs);
        if (this.poke >= 1) {
          this.poke = 1;
          this.state = 'swarm';
          this.chasedTarget = poker;
          this.panicStartedAt = now;
          this.sting = 0;
          this.swarmX = this.def.x;
          this.swarmY = this.hiveY;
          poker.panicking = true;
          poker.say(poker.line(LINES.beePanic), 1800, 'babble');
          this.ctx.emit({ type: 'beeSwarm', x: this.def.x, y: this.hiveY, kind: 'burst' });
          this.ctx.message('The bees are furious! Gust the swarm away!');
        }
      } else {
        this.state = 'hanging';
        this.poke = 0;
      }
      return;
    }

    if (this.state === 'swarm') {
      if (this.ctx.powers.isPointInChrono(this.swarmX, this.swarmY)) return;
      const g = this.chasedTarget ?? this.ctx.gary;
      if (!g.alive) {
        // Swarm hovers around where he fell until respawn resets it.
        return;
      }
      const targetX = g.x - 10;
      const targetY = g.y - 26;
      const dx = targetX - this.swarmX;
      const dy = targetY - this.swarmY;
      const d = Math.hypot(dx, dy);

      if (d > BEEHIVE.maxChaseDist) {
        this.state = 'scattered';
        this.sting = 0;
        this.endedAt = now;
        this.chasedTarget = null;
        return;
      }

      if (d > 2) {
        const step = Math.min(d, BEEHIVE.swarmSpeed);
        this.swarmX += (dx / d) * step;
        this.swarmY += (dy / d) * step;
      }
      g.panicking = true;

      if (!g.inRespawnProtection(now) && g.distToCapsule(this.swarmX, this.swarmY) <= BEEHIVE.stingRadius) {
        this.sting += TICK_MS / Math.max(1, BEEHIVE.stingMs);
        if (this.sting >= 1) {
          this.sting = 1;
          this.ctx.killGary(g.line(CAUSES.stung), 'stung', g);
        }
      } else {
        this.sting = Math.max(0, this.sting - TICK_MS / (BEEHIVE.stingMs * 2));
      }
      return;
    }

    if (this.state === 'sabotage') {
      if (this.ctx.powers.isPointInChrono(this.swarmX, this.swarmY)) {
        this.sabotageUntil += TICK_MS;
        return;
      }
      const victim = this.sabotageVictim;
      if (!victim || now >= this.sabotageUntil) {
        this.state = 'scattered';
        this.sting = 0;
        this.endedAt = now;
        this.sabotageVictim = null;
        return;
      }
      const p = victim.lurePoint();
      const dx = p.x - this.swarmX;
      const dy = p.y - this.swarmY;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const step = Math.min(d, BEEHIVE.swarmSpeed);
        this.swarmX += (dx / d) * step;
        this.swarmY += (dy / d) * step;
      }
    }
  }

  /** A nearby sky boulder landing shakes/knocks down the hanging beehive before Gary pokes it. */
  shockwave({ x, y }: Pt, radius: number) {
    if (this.state !== 'hanging' && this.state !== 'poking') return;
    const dx = Math.abs(this.def.x - x);
    const dy = Math.abs(this.hiveY - y);
    if (Math.hypot(dx, dy) <= BEEHIVE.boulderKnockRadius + radius || (dx <= BEEHIVE.boulderKnockRadius && dy < 220)) {
      this.knockDown(this.ctx.now);
    }
  }

  /** A gust across the active swarm scatters the bees and calms Gary down. */
  gustAt(now: number, x: number, y: number, dx: number, dy: number, strength: number) {
    if (this.state !== 'swarm') return;
    const radius = POWERS.gust.radius + BEEHIVE.swarmSize;
    // Check both gust origin and drag midpoint so sweeping across the swarm always catches it.
    const d0 = Math.hypot(x - this.swarmX, y - this.swarmY);
    const d1 = Math.hypot(x + dx * 60 - this.swarmX, y + dy * 60 - this.swarmY);
    const d = Math.min(d0, d1);
    if (d > radius) return;
    const falloff = 1 - (0.5 * d) / radius;
    if (strength * falloff <= BEEHIVE.gustScatter) return;

    const target = this.redirectTarget(now, dx, dy);
    const g = this.chasedTarget ?? this.ctx.gary;
    if (target) {
      this.chasedTarget = null;
      g.panicking = false;
      if (g.target === this) g.target = null;
      if (g.alive && this.panicStartedAt >= 0 && now - this.panicStartedAt >= BEEHIVE.turboMinPanicMs) {
        g.hypedUntil = Math.max(g.hypedUntil, now + BEEHIVE.turboHypedMs);
        const turboVx = Math.max(g.body.velocity.x, BEEHIVE.panicSpeed * 0.9);
        Matter.Body.setVelocity(g.body, { x: turboVx, y: g.body.velocity.y });
      }
      this.startSabotage(now, [target], target, this.swarmX, this.swarmY, true);
      return;
    }

    this.state = 'scattered';
    this.sting = 0;
    this.endedAt = now;
    this.chasedTarget = null;
    g.panicking = false;
    if (g.target === this) g.target = null;
    if (g.alive) g.say(g.line(LINES.gone.beehive ?? LINES.goneAny), 1400, 'aww');
    this.ctx.emit({ type: 'beeSwarm', x: this.swarmX, y: this.swarmY, kind: 'scatter' });
    this.ctx.message('The gust scatters the bee swarm!');
  }

  reset() {
    this.state = 'hanging';
    this.poke = 0;
    this.sting = 0;
    this.swarmX = this.def.x;
    this.swarmY = this.hiveY;
    this.endedAt = -1e9;
    this.sabotageBurst = false;
    this.sabotageVictim = null;
    this.sabotageUntil = 0;
    this.panicStartedAt = -1e9;
    this.chasedTarget = null;
  }
}

export const BEEHIVE_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.beehives ?? []).map((d) => new Beehive(ctx, d)),
  deaths: {
    // Dramatic stung-hop flop backward, beanie popping off.
    stung: ({ facing, spawn, pose }) => {
      spawn.vel = { x: -facing * 2.4, y: -5.6 };
      spawn.spin = -facing * 0.14;
      Object.assign(pose, { shL: -2.4, shR: 2.2, hipL: -0.9, knL: 0.5, hipR: 0.7, knR: 0.4 });
      return { lost: 'beanie' };
    },
  },
};
