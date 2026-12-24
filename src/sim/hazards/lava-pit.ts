import Matter from 'matter-js';
import { GARY, LAVA } from '../config';
import type { LavaPitDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES } from '../lines';
import { nextHazardId, type Ctx, type Hazard, type HazardType } from './hazard';

/**
 * A bubbling basin of molten lava ("WARM SOUP!!").
 * Gary sees the warm orange glow and trots right toward the rim; touching the magma surface
 * immediately toasts him with a slapstick charred hop.
 */
export class LavaPit implements Hazard {
  readonly kind = 'lava';
  readonly id = nextHazardId();
  readonly lureText = 'WARM SOUP!!';
  get lureRadius() {
    return LAVA.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  /** Molten basin polygon: surface line, then back along the carved floor. */
  readonly poly: Pt[];

  constructor(
    private ctx: Ctx,
    readonly def: LavaPitDef,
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

  alluring() {
    return !this.removed;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 60) this.passed = true;
  }

  contains(x: number, y: number) {
    return x > this.def.x1 + 4 && x < this.def.x2 - 4 && y >= this.def.surfaceY - 2;
  }

  obsess(g: Gary): boolean {
    return g.x >= this.def.x1 - 14 && g.x <= this.def.x2 + 14;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    const distX = g.x < this.def.x1 ? this.def.x1 - g.x : g.x > this.def.x2 ? g.x - this.def.x2 : 0;
    return distX <= LAVA.dangerDistance && g.y >= this.def.surfaceY - 140;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return g.x > this.def.x1 && g.x < this.def.x2 && g.y > this.def.surfaceY - 42;
  }

  update(now: number) {
    if (this.removed) return;

    // Melt boulders or bombs that drop straight into the magma pit so they don't pile up.
    for (const h of this.ctx.hazards) {
      if (h.removed || (h.kind !== 'boulder' && h.kind !== 'snowball' && h.kind !== 'lavaBomb')) continue;
      const rock = h as Hazard & { body?: Matter.Body; radius?: number; destroy?: () => void };
      if (!rock.body) continue;
      const r = rock.radius ?? 18;
      if (this.contains(rock.body.position.x, rock.body.position.y + r)) {
        this.ctx.emit({ type: 'lavaSplash', x: rock.body.position.x, y: this.def.surfaceY });
        rock.destroy?.();
      }
    }

    const g = this.ctx.gary;
    if (!g.alive || g.inRespawnProtection(now)) return;
    if (this.contains(g.x, g.y + GARY.radius)) {
      this.ctx.emit({ type: 'lavaSplash', x: g.x, y: this.def.surfaceY });
      this.ctx.killGary(g.line(CAUSES.lavaPit), 'toasted');
    }
  }

  coversGround(x: number) {
    return x > this.def.x1 - 24 && x < this.def.x2 + 24;
  }

  reset() {}
}

export const LAVA_PIT_TYPE: HazardType = {
  fromLevel: (ctx, level) => (level.lavaPits ?? []).map((d) => new LavaPit(ctx, d)),
  deaths: {
    // Slapstick charred hop straight out of the lava (or off a lava rock), losing a boot.
    toasted: ({ facing, spawn, pose }) => {
      spawn.vel = { x: -facing * 2.4, y: -11.5 };
      spawn.spin = -facing * 0.24;
      Object.assign(pose, { shL: -2.7, shR: -2.4, hipL: -1.2, hipR: 0.9, knL: 1.1, knR: 1.2 });
      return { lost: 'boot' };
    },
  },
};
