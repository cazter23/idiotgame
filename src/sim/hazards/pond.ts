import Matter from 'matter-js';
import { RollingBoulder } from './boulder';
import { Beehive } from './beehive';
import { Bear } from './bear';
import { Goat } from './goat';
import { POND, SYNERGY, TICK_MS } from '../config';
import type { PondDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/** A pond: "ooh... fishies!" He paddles out to the middle and dives for them. */
export class Pond implements Hazard {
  readonly kind = 'pond';
  readonly id = nextHazardId();
  readonly lureText = 'ooh... fishies!';
  get lureRadius() {
    return POND.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  /** Water shape: the surface line, then back along the pond floor. */
  readonly poly: Pt[];

  constructor(
    private ctx: Ctx,
    readonly def: PondDef,
  ) {
    const bottom: Pt[] = [];
    for (let x = def.x1; x <= def.x2; x += 4) {
      bottom.push({ x, y: Math.max(def.surfaceY, ctx.terrain.heightAt(x)) });
    }
    this.poly = [{ x: def.x1, y: def.surfaceY }, { x: def.x2, y: def.surfaceY }, ...bottom.reverse()];
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.surfaceY };
  }

  private splashUntil = 0;

  alluring(now = this.ctx.now) {
    return now >= this.splashUntil;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 120) this.passed = true;
  }

  contains(x: number, y: number) {
    return x > this.def.x1 && x < this.def.x2 && y > this.def.surfaceY - 4;
  }

  obsess(g: Gary): boolean {
    // He paddles out to the middle first, then goes straight down. Readable, and catchable.
    if (g.inWater && Math.abs(g.x - this.midX) < 14 && !g.diving) {
      g.diving = true;
      g.say(g.line(LINES.dive), 900);
    }
    if (!g.inWater) g.diving = false;
    if (g.diving) g.drive = 0;
    return g.inWater && g.diving;
  }

  update(now: number) {
    // Water has no collision body. Catch the rock at the surface before it can block Gary's swim.
    for (const rock of this.ctx.hazards) {
      if (!(rock instanceof RollingBoulder) || !rock.godMade || rock.removed) continue;
      if (!this.contains(rock.x, rock.body.position.y + rock.radius)) continue;
      const chainLeft = this.def.x1 - SYNERGY.splashChainRange;
      const chainRight = this.def.x2 + SYNERGY.splashChainRange;
      const chainVictims: (Beehive | Bear | Goat)[] = [];
      for (const h of this.ctx.hazards) {
        if (h.removed) continue;
        if (h instanceof Beehive) {
          if (h.state === 'swarm' && h.swarmX >= chainLeft && h.swarmX <= chainRight) chainVictims.push(h);
        } else if (h instanceof Bear) {
          if (!h.scared(now) && h.x >= chainLeft && h.x <= chainRight) chainVictims.push(h);
        } else if (h instanceof Goat) {
          if (!h.dazed(now) && h.x >= chainLeft && h.x <= chainRight) chainVictims.push(h);
        }
      }
      this.splashUntil = now + POND.splashMs;
      const rockX = rock.x;
      rock.land();
      rock.destroy();
      let affected = 0;
      for (const v of chainVictims) {
        if (v instanceof Beehive) {
          v.scatterBySplash(now);
        } else if (v instanceof Bear) {
          v.scare(now, this.midX);
        } else if (v instanceof Goat) {
          v.daze(now, 'The pond splash soaks the goat dizzy!');
        }
        affected++;
      }
      if (affected > 0) {
        const refund = this.ctx.powers.refund(SYNERGY.pondSplashRefund);
        this.ctx.emit({ type: 'synergy', kind: 'pondSplash', x: rockX, y: this.def.surfaceY, refund });
        this.ctx.message(`Big Splash! +${refund} Faith`);
      } else {
        this.ctx.message('Splash! The fish have left the pond.');
      }
    }
    const g = this.ctx.gary;
    if (g.state === 'dead') return;
    if (!this.contains(g.x, g.y)) return;
    g.inWater = true;
    if (now < g.waterGraceUntil) return;
    const v = g.body.velocity;
    const vx = v.x * POND.dragX;
    let vy = v.y * POND.dragY;
    if (this.alluring(now) && g.diving && g.target === this) {
      // Down he goes, on purpose.
      vy += POND.diveSink;
      g.drown += TICK_MS / POND.drownMs;
    } else {
      // Not obsessed: he floats and doggy-paddles.
      if (g.y > this.def.surfaceY - 6) vy -= POND.floatLift;
    }
    Matter.Body.setVelocity(g.body, { x: vx, y: vy });
    if (g.drown >= 1) this.ctx.killGary(g.line(CAUSES.drowned), 'drowned');
  }

  coversGround(x: number) {
    return x > this.def.x1 - 20 && x < this.def.x2 + 20;
  }

  reset() {
    this.splashUntil = 0;
  }
}

export const POND_TYPE: HazardType = {
  fromLevel: (ctx, level) => level.ponds.map((d) => new Pond(ctx, d)),
  deaths: {
    // Floats face-down.
    drowned: ({ g, facing, spawn }) => {
      spawn.angle = facing * 0.6;
      spawn.vel = { x: g.body.velocity.x * 0.5, y: g.body.velocity.y * 0.5 };
      return { lost: null };
    },
  },
};
