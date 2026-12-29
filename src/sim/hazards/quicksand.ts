import Matter from 'matter-js';
import { GARY, QUICKSAND, TICK_MS } from '../config';
import type { Pt, QuicksandDef } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ObsessSteering } from './hazard';

export type BuriedRelicKind = 'spatula' | 'crown' | 'mug';
const RELIC_KINDS: readonly BuriedRelicKind[] = ['spatula', 'crown', 'mug'];

const CRUST_THICKNESS = 14;

/**
 * A slow, panicked sinking desert Quicksand Pit ("ooh warm sandbox!!").
 * - Walking into it progressively sinks Gary over QUICKSAND.sinkMs (~3.2 s) -> 'quicksunk',
 *   giving generous rescue time with Gust, Halo Tether, or Nimbus Cloud.
 * - Casting an active Chrono Bubble overlapping the pit's surface temporarily solidifies the
 *   covered span into walkable sandstone crust so Gary runs straight across!
 */
export class QuicksandPit implements Hazard {
  readonly kind = 'quicksand';
  readonly id = nextHazardId();
  readonly lureText: string;
  get lureRadius() {
    return QUICKSAND.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;

  /** Basin polygon: surface line, then back along the carved floor (read by QuicksandView). */
  readonly poly: Pt[];
  /** Deterministic buried golden relic poking out of the sand (tug-of-war bait!). */
  readonly relicKind: BuriedRelicKind;
  /** True once Chrono solidification popped the buried relic free. */
  relicPopped = false;
  relicPoppedAt = -1e9;
  /** True while an active Chrono Bubble is solidifying part or all of this pit. */
  solidified = false;
  /** Horizontal world X span currently solidified by Chrono Bubble, or null. */
  solidSpan: { x1: number; x2: number } | null = null;
  /** True when sealed overhead by a fallen architectural bridge (e.g. Mt. Mirage Tipping Obelisk). */
  externalSealed = false;

  private crustBody: Matter.Body | null = null;
  private crustX1 = 0;
  private crustX2 = 0;

  constructor(
    private ctx: Ctx,
    readonly def: QuicksandDef,
  ) {
    this.lureText = def.lureText?.trim() || 'BURIED TREASURE!!';
    const bottom: Pt[] = [];
    for (let x = def.x1; x <= def.x2; x += 4) {
      bottom.push({ x, y: Math.max(def.surfaceY, ctx.terrain.heightAt(x)) });
    }
    this.poly = [{ x: def.x1, y: def.surfaceY }, { x: def.x2, y: def.surfaceY }, ...bottom.reverse()];
    this.relicKind = RELIC_KINDS[Math.abs(Math.round(def.x1)) % RELIC_KINDS.length];
  }

  get midX() {
    return (this.def.x1 + this.def.x2) / 2;
  }

  get relicX() {
    return this.midX;
  }

  lurePoint(): Pt {
    return { x: this.midX, y: this.def.surfaceY };
  }

  alluring() {
    return !this.removed && !this.solidified && !this.externalSealed;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 90) this.passed = true;
  }

  contains(x: number, y: number) {
    return x > this.def.x1 + 4 && x < this.def.x2 - 4 && y >= this.def.surfaceY - 4;
  }

  obsessSteering(g: Gary): ObsessSteering {
    if (this.solidified || this.externalSealed) return { mode: 'default' };
    if (g.inQuicksand && Math.abs(g.x - this.relicX) < 36) {
      return { mode: 'stop', facing: g.x <= this.relicX ? 1 : -1, act: 'tugTreasure' };
    }
    return { mode: 'walkTo', x: this.relicX, act: 'tugTreasure' };
  }

  obsess(g: Gary): boolean {
    if (this.solidified || this.externalSealed) return false;
    // Once Gary reaches the buried relic, he plants both hands and yanks furiously!
    if (g.inQuicksand && Math.abs(g.x - this.relicX) < 36) g.drive = 0;
    return g.x >= this.def.x1 - 12 && g.x <= this.def.x2 + 12;
  }

  threatens(g: Gary): boolean {
    if (this.removed || this.solidified || this.externalSealed || !g.alive) return false;
    if (g.inQuicksand && g.quicksandSink > 0.15) return true;
    const distX = g.x < this.def.x1 ? this.def.x1 - g.x : g.x > this.def.x2 ? g.x - this.def.x2 : 0;
    return distX <= QUICKSAND.dangerDistance && g.y >= this.def.surfaceY - 120;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return g.inQuicksand && g.quicksandSink >= QUICKSAND.clutchSinkLevel;
  }

  coversGround(x: number) {
    return x > this.def.x1 - 24 && x < this.def.x2 + 24;
  }

  private removeCrust() {
    if (!this.crustBody) return;
    Matter.Composite.remove(this.ctx.world, this.crustBody);
    this.crustBody = null;
    this.crustX1 = 0;
    this.crustX2 = 0;
  }

  private syncCrust(x1: number, x2: number) {
    const w = x2 - x1;
    if (w < 12) {
      this.removeCrust();
      return;
    }
    if (this.crustBody && Math.abs(this.crustX1 - x1) < 2 && Math.abs(this.crustX2 - x2) < 2) {
      return;
    }
    this.removeCrust();
    this.crustX1 = x1;
    this.crustX2 = x2;
    this.crustBody = Matter.Bodies.rectangle((x1 + x2) / 2, this.def.surfaceY + CRUST_THICKNESS / 2, w + 8, CRUST_THICKNESS, {
      isStatic: true,
      friction: 0.7,
      label: 'ground',
    });
    Matter.Composite.add(this.ctx.world, this.crustBody);
  }

  update(now: number) {
    if (this.removed) return;

    // Check if any active Chrono Bubble overlaps this pit's surfaceY and solidify the covered span.
    let bestSpan: { x1: number; x2: number } | null = null;
    for (const bubble of this.ctx.powers.chronos) {
      if (bubble.phase !== 'active') continue;
      const dy = Math.abs(bubble.y - this.def.surfaceY);
      if (dy > bubble.radius) continue;
      const halfChord = Math.sqrt(Math.max(0, bubble.radius * bubble.radius - dy * dy));
      const x1 = Math.max(this.def.x1 - 8, bubble.x - halfChord);
      const x2 = Math.min(this.def.x2 + 8, bubble.x + halfChord);
      if (x2 - x1 >= 12) {
        bestSpan = bestSpan
          ? { x1: Math.min(bestSpan.x1, x1), x2: Math.max(bestSpan.x2, x2) }
          : { x1, x2 };
      }
    }

    if (bestSpan) {
      this.solidified = true;
      this.solidSpan = bestSpan;
      this.syncCrust(bestSpan.x1, bestSpan.x2);
    } else {
      this.solidified = false;
      this.solidSpan = null;
      this.removeCrust();
    }

    for (const g of this.ctx.garys) {
      if (!g.alive) continue;

      // If solidified right under Gary while partially sunk, pop him cleanly up onto the sandstone crust (and pop the relic!).
      if (bestSpan && g.x >= bestSpan.x1 && g.x <= bestSpan.x2 && g.y + GARY.radius > this.def.surfaceY - 2 && g.y < this.def.bottomY) {
        if (g.y + GARY.radius > this.def.surfaceY + 4) {
          Matter.Body.setPosition(g.body, { x: g.x, y: this.def.surfaceY - GARY.radius - 1 });
          Matter.Body.setVelocity(g.body, { x: g.body.velocity.x, y: Math.min(0, g.body.velocity.y) });
        }
        if (!this.relicPopped && Math.abs(g.x - this.relicX) < 85) {
          this.relicPopped = true;
          this.relicPoppedAt = now;
          g.hypedUntil = Math.max(g.hypedUntil, now + QUICKSAND.relicPopHypedMs);
          g.say(g.line(LINES.quicksandPop), 1200, 'thanks');
        }
        g.lastGroundAt = now;
        g.lastSolidAt = now;
        g.quicksandSink = Math.max(0, g.quicksandSink - TICK_MS / 600);
        continue;
      }

      if (this.externalSealed) continue;
      if (g.inRespawnProtection(now)) continue;

      if (!this.contains(g.x, g.y + GARY.radius * 0.5)) continue;
      // Skip sinking if standing cleanly on the solidified span.
      if (bestSpan && g.x >= bestSpan.x1 && g.x <= bestSpan.x2 && g.y + GARY.radius <= this.def.surfaceY + 2) continue;

      g.inQuicksand = true;
      if (now < g.waterGraceUntil) continue;

      const v = g.body.velocity;
      const vx = v.x * QUICKSAND.dragX;
      const vy = Math.min(1.6, v.y * QUICKSAND.dragY + QUICKSAND.sinkPull);
      Matter.Body.setVelocity(g.body, { x: vx, y: vy });
      const tugRate = g.act === 'tugTreasure' ? QUICKSAND.tugBoostFactor : 1;
      g.quicksandSink = Math.min(1, g.quicksandSink + (TICK_MS * tugRate) / Math.max(1000, QUICKSAND.sinkMs));

      if (g.quicksandSink >= 1) {
        this.ctx.killGary(g.line(CAUSES.quicksunk), 'quicksunk', g);
      }
    }
  }

  reset() {
    this.solidified = false;
    this.solidSpan = null;
    this.externalSealed = false;
    this.relicPopped = false;
    this.relicPoppedAt = -1e9;
    this.removeCrust();
  }
}

export const QUICKSAND_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.quicksands ?? []).map((d) => new QuicksandPit(ctx, d)),
  deaths: {
    // Slowly sinks into the sand with arms flailing up, leaving his beanie behind.
    quicksunk: ({ facing, spawn, pose }) => {
      spawn.vel = { x: 0, y: 0.6 };
      spawn.angle = facing * 0.2;
      Object.assign(pose, { shL: Math.PI - 0.3, elL: 0.2, shR: Math.PI + 0.3, elR: -0.2, hipL: 0, knL: 0, hipR: 0, knR: 0 });
      return { lost: 'beanie' };
    },
  },
};
