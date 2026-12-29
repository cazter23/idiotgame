import Matter from 'matter-js';
import { GARY, LAVA, TICK_MS } from '../config';
import type { LavaPitDef, Pt } from '../level';
import type { Gary } from '../gary';
import { CAUSES, LINES } from '../lines';
import { RollingBoulder } from './boulder';
import { nextHazardId, type Ctx, type Hazard, type HazardType, type ObsessSteering } from './hazard';

export interface BasaltCrust {
  x: number;
  y: number;
  until: number;
  /** 0..16 px sinking offset as Gary walks across it. */
  sink: number;
  readonly body: Matter.Body;
}

/**
 * A bubbling basin of molten lava ("WARM SOUP!!"), with optional breathing caldera magma surges.
 * Gary sees the warm orange glow and trots right toward the rim; touching the magma surface
 * immediately toasts him with a slapstick charred hop.
 */
export class LavaPit implements Hazard {
  readonly kind = 'lava';
  readonly id = nextHazardId();
  readonly lureText: string;
  readonly noticeStyle = 'tiptoe' as const;
  get lureRadius() {
    return LAVA.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  /** Molten basin polygon: surface line, then back along the carved floor. */
  readonly poly: Pt[];
  /** Live lava surface Y (oscillates when `def.surgeAmp` is set, freezes cleanly under Chrono Bubble). */
  currentSurfaceY: number;
  /** Temporary floating basalt stepping stones formed when Sky Boulders hit the lava. */
  readonly crusts: BasaltCrust[] = [];
  /** Set externally by set-piece directors (e.g. hoisted Spa Bridge or flush entry raft) to suppress rim toe-dip pauses. */
  bridgedAtRim = false;
  /** Optional dry bridge span currently covering part of this lava pit (suppresses lure & threat while on/approaching it). */
  bridgedSpan: { x1: number; x2: number } | null = null;
  private pausedMs = 0;
  private toeDipStartedAt = -1;

  constructor(
    private ctx: Ctx,
    readonly def: LavaPitDef,
  ) {
    this.lureText = def.lureText?.trim() || 'SPICY SOUP!!';
    this.currentSurfaceY = def.surfaceY;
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
    // Wide caldera basins lure Gary from whichever shore he approaches rather than only the distant center.
    if (this.def.x2 - this.def.x1 > 320) {
      const gx = this.ctx.gary.x;
      const x = Math.max(this.def.x1 + 36, Math.min(this.def.x2 - 36, gx + 80));
      return { x, y: this.currentSurfaceY };
    }
    return { x: this.midX, y: this.currentSurfaceY };
  }

  alluring() {
    const g = this.ctx.gary;
    // Ignore lava basins far underneath Gary (e.g., walking across an overhead Spa Gazebo or Obsidian Terrace)
    // or while Gary is approaching or crossing a hoisted dry bridge spanning this rim.
    if (this.removed || this.currentSurfaceY - g.y > 115) return false;
    if (this.bridgedSpan && g.x >= this.bridgedSpan.x1 - 240 && g.x <= this.bridgedSpan.x2 - 24) {
      return false;
    }
    return true;
  }

  checkPassed(g: Gary) {
    if (g.x > this.def.x2 + 60) this.passed = true;
  }

  contains(x: number, y: number) {
    return x > this.def.x1 + 4 && x < this.def.x2 - 4 && y >= this.currentSurfaceY - 2;
  }

  obsessSteering(g: Gary, now: number): ObsessSteering {
    if (this.def.quietLure) {
      return { mode: 'default', act: 'none' };
    }
    // Pause briefly at the near rim for a comical toe-dip when the pit is open (never before an intact bridge or hoisted deck).
    const bridged =
      this.bridgedAtRim ||
      this.ctx.hazards.some(
        (h) => h.kind === 'crumbleBridge' && (h as { state?: string }).state === 'intact' && h.coversGround?.(this.def.x1 + 20),
      );
    const atNearRim =
      !bridged && g.x >= this.def.x1 - 32 && g.x <= this.def.x1 + 8 && g.grounded(now) && this.crusts.length === 0;
    if (atNearRim) {
      if (this.toeDipStartedAt < 0) {
        this.toeDipStartedAt = now;
        g.say(g.line(LINES.lavaToeDip), 800, 'babble');
      }
      if (now - this.toeDipStartedAt < LAVA.toeDipMs) {
        return { mode: 'stop', facing: 1, act: 'toeDip' };
      }
    } else if (g.x < this.def.x1 - 48) {
      this.toeDipStartedAt = -1;
    }
    return { mode: 'default', act: 'toeDip' };
  }

  obsess(g: Gary): boolean {
    return g.x >= this.def.x1 - 14 && g.x <= this.def.x2 + 14;
  }

  threatens(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    if (
      this.bridgedSpan &&
      g.x >= this.bridgedSpan.x1 - 24 &&
      g.x <= this.bridgedSpan.x2 - 16 &&
      g.feetY <= this.currentSurfaceY - 12
    ) {
      return false;
    }
    const distX = g.x < this.def.x1 ? this.def.x1 - g.x : g.x > this.def.x2 ? g.x - this.def.x2 : 0;
    return distX <= LAVA.dangerDistance && g.y >= this.currentSurfaceY - 140;
  }

  clutch(g: Gary): boolean {
    if (this.removed || !g.alive) return false;
    return g.x > this.def.x1 && g.x < this.def.x2 && g.y > this.currentSurfaceY - 42;
  }

  update(now: number) {
    if (this.removed) return;

    const amp = this.def.surgeAmp ?? 0;
    if (amp > 0) {
      const frozen = this.ctx.powers.chronos.some((bubble) => {
        if (bubble.phase !== 'active') return false;
        const cx = Math.max(this.def.x1, Math.min(this.def.x2, bubble.x));
        return Math.hypot(bubble.x - cx, bubble.y - this.currentSurfaceY) <= bubble.radius;
      });
      if (frozen) {
        this.pausedMs += TICK_MS;
      } else {
        const period = Math.max(2000, this.def.surgePeriodMs ?? 5400);
        const phase = (((now - this.pausedMs) + (this.def.surgePhaseMs ?? 0)) / period) * Math.PI * 2;
        this.currentSurfaceY = this.def.surfaceY - Math.sin(phase) * amp;
      }
    }

    // Spawn floating basalt stepping stones when Sky Boulders drop in; melt other rocks cleanly.
    for (const h of this.ctx.hazards) {
      if (h.removed || (h.kind !== 'boulder' && h.kind !== 'snowball' && h.kind !== 'lavaBomb')) continue;
      const rock = h as Hazard & { body?: Matter.Body; radius?: number; destroy?: () => void };
      if (!rock.body) continue;
      const r = rock.radius ?? 18;
      if (this.contains(rock.body.position.x, rock.body.position.y + r)) {
        const bx = rock.body.position.x;
        this.ctx.emit({ type: 'lavaSplash', x: bx, y: this.currentSurfaceY });
        if (h instanceof RollingBoulder && h.godMade) {
          this.spawnCrust(bx, now);
        }
        rock.destroy?.();
      }
    }

    // Update floating basalt stepping stones (sync to magma tide, sink slightly under Gary's boots).
    for (let i = this.crusts.length - 1; i >= 0; i--) {
      const c = this.crusts[i];
      const remain = c.until - now;
      if (remain <= 0) {
        Matter.Composite.remove(this.ctx.world, c.body);
        this.crusts.splice(i, 1);
        continue;
      }
      const scale = 0.7 + 0.3 * Math.min(1, remain / 1500);
      const halfW = LAVA.crustWidth * 0.5 * scale;
      let anyOnCrust = false;
      for (const g of this.ctx.garys) {
        if (
          g.alive &&
          Math.abs(g.x - c.x) <= halfW + 4 &&
          g.y + GARY.radius >= c.y - 14 &&
          g.y <= c.y + 8
        ) {
          anyOnCrust = true;
          g.lastGroundAt = now;
          g.lastSolidAt = now;
        }
      }
      if (anyOnCrust) {
        c.sink = Math.min(12, c.sink + 0.12);
      } else {
        c.sink = Math.max(0, c.sink - 0.08);
      }
      c.y = this.currentSurfaceY + c.sink;
      Matter.Body.setPosition(c.body, { x: c.x, y: c.y + 7 });
    }

    for (const g of this.ctx.garys) {
      if (!g.alive || g.inRespawnProtection(now)) continue;
      // Standing cleanly on a floating basalt stepping stone keeps Gary's boots dry (matched to live shrunk crust width).
      const safeOnCrust = this.crusts.some((c) => {
        const remain = Math.max(0, c.until - now);
        const scale = 0.7 + 0.3 * Math.min(1, remain / 1500);
        return Math.abs(g.x - c.x) <= LAVA.crustWidth * 0.52 * scale && g.y + GARY.radius <= c.y + 8;
      });
      if (!safeOnCrust && this.contains(g.x, g.y + GARY.radius)) {
        this.ctx.emit({ type: 'lavaSplash', x: g.x, y: this.currentSurfaceY });
        this.ctx.killGary(g.line(CAUSES.lavaPit), 'toasted', g);
      }
    }
  }

  private spawnCrust(rawX: number, now: number) {
    const half = LAVA.crustWidth * 0.5;
    const minX = this.def.x1 + half + 4;
    const maxX = this.def.x2 - half - 4;
    const x = minX <= maxX ? Math.max(minX, Math.min(maxX, rawX)) : this.midX;
    // Cap at 3 active crusts per pit to keep pools bounded.
    while (this.crusts.length >= 3) {
      const old = this.crusts.shift()!;
      Matter.Composite.remove(this.ctx.world, old.body);
    }
    const y = this.currentSurfaceY;
    const body = Matter.Bodies.rectangle(x, y + 7, LAVA.crustWidth, 14, {
      isStatic: true,
      friction: 0.75,
      label: 'ground',
    });
    Matter.Composite.add(this.ctx.world, body);
    this.crusts.push({ x, y, until: now + LAVA.crustDurationMs, sink: 0, body });
    this.ctx.message('Your Sky Boulder cools into a floating basalt stepping stone!');
  }

  coversGround(x: number) {
    return x > this.def.x1 - 24 && x < this.def.x2 + 24;
  }

  reset() {
    this.bridgedAtRim = false;
    this.bridgedSpan = null;
    this.pausedMs = 0;
    this.toeDipStartedAt = -1;
    this.currentSurfaceY = this.def.surfaceY;
    for (const c of this.crusts) Matter.Composite.remove(this.ctx.world, c.body);
    this.crusts.length = 0;
  }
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
