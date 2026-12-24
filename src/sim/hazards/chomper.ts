import Matter from 'matter-js';
import { CHOMPER, GARY, POWERS, SYNERGY } from '../config';
import type { ChomperDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { awardSynergy } from '../synergies';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

export type ChomperState = 'idle' | 'windup' | 'snap' | 'chewing' | 'clogged';

/**
 * A carnivorous jungle Chomper Plant dangling a glowing berry ("ooh free snack!!").
 * When Gary steps into bite range it quivers open for CHOMPER.windupMs before snapping shut.
 *
 * Counterplay:
 * - Sky Boulder / Rolling Boulder / Lava Bomb: clogs its jaws for CHOMPER.cloggedMs (Jawbreaker synergy for god boulders!).
 * - Strong Gust: blasts its jaws shut briefly (CHOMPER.stunMs).
 * - Halo Tether: yoinks Gary clean out of windup or swings him overhead.
 * - Raise Earth: walls Gary off from reaching the berry.
 */
export class ChomperPlant implements Hazard {
  readonly kind = 'chomper';
  readonly id = nextHazardId();
  readonly lureText = 'ooh free snack!!';
  get lureRadius() {
    return CHOMPER.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  readonly facing: 1 | -1;
  state: ChomperState = 'idle';
  stateAt = 0;
  cloggedUntil = 0;
  stunnedUntil = 0;
  /** 0..1 progress through jaw-quiver windup (read by ChomperView). */
  windupProgress = 0;

  constructor(
    private ctx: Ctx,
    readonly def: ChomperDef,
  ) {
    this.facing = def.facing ?? -1;
  }

  get x() {
    return this.def.x;
  }

  get groundY() {
    return this.ctx.terrain.heightAt(this.def.x);
  }

  get mouthPos(): Pt {
    return { x: this.def.x + this.facing * 12, y: this.groundY - 38 };
  }

  lurePoint(): Pt {
    return { x: this.def.x + this.facing * 18, y: this.groundY - 46 };
  }

  stunned(now = this.ctx.now): boolean {
    return now < this.stunnedUntil;
  }

  alluring(now = this.ctx.now): boolean {
    return !this.removed && this.state !== 'clogged' && now >= this.stunnedUntil;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x + 120) this.passed = true;
  }

  private inBiteZone(g: Gary, pad = 0): boolean {
    const gy = this.groundY;
    return Math.abs(g.x - this.def.x) <= CHOMPER.biteRange + pad && Math.abs(g.y - (gy - GARY.radius)) <= 78;
  }

  obsess(g: Gary): boolean {
    return this.inBiteZone(g, 10) || this.state === 'windup';
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive || this.state === 'clogged' || this.stunned(this.ctx.now)) return false;
    return this.state === 'windup' || this.state === 'snap' || Math.abs(g.x - this.def.x) <= CHOMPER.dangerDistance;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive || this.state !== 'windup') return false;
    return this.windupProgress >= 0.65 && this.inBiteZone(g, 24);
  }

  coversGround(x: number): boolean {
    return Math.abs(x - this.def.x) <= 44;
  }

  /** Feed a rock/bomb into the plant's jaws so it comically munches and stays harmless. */
  clog(now: number, byGodBoulder: boolean): boolean {
    if (this.removed || this.state === 'clogged') return false;
    this.state = 'clogged';
    this.stateAt = now;
    this.cloggedUntil = now + CHOMPER.cloggedMs;
    this.windupProgress = 0;
    const m = this.mouthPos;
    this.ctx.emit({ type: 'chomperSnap', x: m.x, y: m.y, clogged: true });
    if (byGodBoulder) {
      awardSynergy(this.ctx, 'jawbreaker', m.x, m.y, SYNERGY.jawbreakerRefund, 'Jawbreaker');
    } else {
      this.ctx.message('The Chomper bites down on a rock instead!');
    }
    const g = this.ctx.gary;
    if (g.target === this) g.loseInterest(now, g.line(LINES.gone.chomper ?? LINES.goneAny), 2500, 'aww');
    return true;
  }

  /** Blast the jaws shut briefly with a strong Gust or blunt impact. */
  stun(now: number): boolean {
    if (this.removed || this.state === 'clogged') return false;
    const wasStunned = this.stunned(now);
    this.stunnedUntil = Math.max(this.stunnedUntil, now + CHOMPER.stunMs);
    this.state = 'idle';
    this.stateAt = now;
    this.windupProgress = 0;
    if (!wasStunned) {
      const m = this.mouthPos;
      this.ctx.emit({ type: 'chomperSnap', x: m.x, y: m.y, clogged: false });
      const g = this.ctx.gary;
      if (g.target === this) g.loseInterest(now, g.line(LINES.gone.chomper ?? LINES.goneAny), 2000, 'aww');
    }
    return !wasStunned;
  }

  shockwave(point: Pt, radius: number) {
    if (this.removed || this.state === 'clogged') return;
    const m = this.mouthPos;
    if (Math.hypot(point.x - m.x, point.y - m.y) <= CHOMPER.clogRadius + radius) {
      this.clog(this.ctx.now, true);
    }
  }

  struck(now: number, _fromX: number, speed: number) {
    if (speed >= 2.2) this.clog(now, false);
  }

  gustAt(now: number, x: number, y: number, _dx: number, _dy: number, strength: number) {
    if (this.removed || this.state === 'clogged') return;
    const m = this.mouthPos;
    const d = Math.hypot(x - m.x, y - m.y);
    const radius = POWERS.gust.radius + 36;
    if (d > radius) return;
    const effective = strength * (1 - (0.5 * d) / radius);
    if (effective >= CHOMPER.gustStun) {
      this.stun(now);
    }
  }

  update(now: number) {
    if (this.removed) return;

    // Catch incoming boulders, snowballs, or magma bombs right in the jaws!
    if (this.state !== 'clogged') {
      const m = this.mouthPos;
      for (const h of this.ctx.hazards) {
        if (h.removed) continue;
        if (h.kind !== 'boulder' && h.kind !== 'snowball' && h.kind !== 'lavaBomb') continue;
        const rock = h as Hazard & { body?: Matter.Body; radius?: number; godMade?: boolean; destroy?: () => void };
        if (!rock.body) continue;
        const r = rock.radius ?? 20;
        const dist = Math.hypot(rock.body.position.x - m.x, rock.body.position.y - m.y);
        if (dist <= CHOMPER.clogRadius + r * 0.5) {
          this.clog(now, Boolean(rock.godMade));
          if (rock.destroy) rock.destroy();
          return;
        }
      }
    }

    if (this.state === 'clogged') {
      if (now >= this.cloggedUntil) {
        this.state = 'idle';
        this.stateAt = now;
      }
      return;
    }

    if (now < this.stunnedUntil) {
      this.state = 'idle';
      this.windupProgress = 0;
      return;
    }

    const g = this.ctx.gary;
    switch (this.state) {
      case 'idle': {
        this.windupProgress = 0;
        if (g.alive && !g.inRespawnProtection(now) && this.inBiteZone(g)) {
          this.state = 'windup';
          this.stateAt = now;
        }
        break;
      }
      case 'windup': {
        const elapsed = now - this.stateAt;
        this.windupProgress = Math.min(1, elapsed / Math.max(1, CHOMPER.windupMs));
        if (elapsed >= CHOMPER.windupMs) {
          this.state = 'snap';
          this.stateAt = now;
          this.windupProgress = 1;
          const m = this.mouthPos;
          this.ctx.emit({ type: 'chomperSnap', x: m.x, y: m.y, clogged: false });
          if (g.alive && !g.inRespawnProtection(now) && this.inBiteZone(g, 14)) {
            this.ctx.killGary(g.line(CAUSES.chomped), 'chomped');
          }
        }
        break;
      }
      case 'snap': {
        if (now - this.stateAt >= CHOMPER.snapMs) {
          this.state = 'chewing';
          this.stateAt = now;
          this.windupProgress = 0;
        }
        break;
      }
      case 'chewing': {
        if (now - this.stateAt >= CHOMPER.chewMs) {
          this.state = 'idle';
          this.stateAt = now;
        }
        break;
      }
    }
  }

  reset() {
    this.state = 'idle';
    this.stateAt = 0;
    this.cloggedUntil = 0;
    this.stunnedUntil = 0;
    this.windupProgress = 0;
  }
}

export const CHOMPER_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.chompers ?? []).map((d) => new ChomperPlant(ctx, d)),
  deaths: {
    // Spat back out of the flytrap in a soggy spin, losing his beanie.
    chomped: ({ facing, spawn, pose }) => {
      spawn.vel = { x: -facing * 4.5, y: -8.5 };
      spawn.spin = -facing * 0.25;
      Object.assign(pose, { shL: -2.2, shR: 1.4, hipL: -1.1, knL: 1.3, knR: 0.8 });
      return { lost: 'beanie' };
    },
  },
};
