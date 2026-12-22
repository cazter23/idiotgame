import { BEEHIVE, GARY, POWERS, TICK_MS } from '../config';
import type { BeehiveDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { RollingBoulder } from './boulder';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

export type BeehiveState = 'hanging' | 'poking' | 'swarm' | 'scattered' | 'knocked';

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
  readonly lureText = 'HONEY!!';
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

  constructor(
    private ctx: Ctx,
    readonly def: BeehiveDef,
  ) {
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

  /** Knock the hanging hive out early (Sky Boulder impact or direct fall-through). */
  knockDown(now: number) {
    if (this.state !== 'hanging' && this.state !== 'poking') return;
    this.state = 'knocked';
    this.poke = 0;
    this.endedAt = now;
    this.ctx.emit({ type: 'hiveKnock', x: this.def.x, y: this.hiveY });
    this.ctx.message('The beehive is knocked clean off the branch!');
  }

  update(now: number) {
    const g = this.ctx.gary;

    if (this.state === 'hanging' || this.state === 'poking') {
      // A falling boulder clipping the hanging hive in mid-air knocks it down immediately.
      for (const h of this.ctx.hazards) {
        if (h instanceof RollingBoulder && !h.removed) {
          if (Math.hypot(h.x - this.def.x, h.body.position.y - this.hiveY) < h.radius + 28) {
            this.knockDown(now);
            return;
          }
        }
      }

      if (g.alive && g.state === 'obsess' && g.target === this && this.under(g) && g.grounded(now)) {
        this.state = 'poking';
        this.poke += TICK_MS / Math.max(1, BEEHIVE.pokeMs);
        if (this.poke >= 1) {
          this.poke = 1;
          this.state = 'swarm';
          this.sting = 0;
          this.swarmX = this.def.x;
          this.swarmY = this.hiveY;
          g.panicking = true;
          g.say(g.line(LINES.beePanic), 1800, 'babble');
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
        return;
      }

      if (d > 2) {
        const step = Math.min(d, BEEHIVE.swarmSpeed);
        this.swarmX += (dx / d) * step;
        this.swarmY += (dy / d) * step;
      }
      g.panicking = true;

      if (Math.hypot(g.x - this.swarmX, g.y - this.swarmY) <= BEEHIVE.stingRadius) {
        this.sting += TICK_MS / Math.max(1, BEEHIVE.stingMs);
        if (this.sting >= 1) {
          this.sting = 1;
          this.ctx.killGary(g.line(CAUSES.stung), 'stung');
        }
      } else {
        this.sting = Math.max(0, this.sting - TICK_MS / (BEEHIVE.stingMs * 2));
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

    this.state = 'scattered';
    this.sting = 0;
    this.endedAt = now;
    const g = this.ctx.gary;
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
