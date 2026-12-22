import Matter from 'matter-js';
import { ENERGY, POWERS, SHRINES, TICK_MS } from './config';
import type { Clock } from './gary';
import type { Terrain } from './terrain';

export interface Pillar {
  readonly id: number;
  body: Matter.Body;
  x: number;
  baseY: number;
  /** Height of the whole body; only the top `h` px stick out of the ground. */
  fullH: number;
  targetH: number;
  h: number;
  phase: 'windup' | 'rise' | 'hold' | 'sink';
  phaseAt: number;
}

export interface PendingBoulder {
  x: number;
  at: number;
}

export type PowerKind = 'earth' | 'gust' | 'boulder';

export interface PowerHooks {
  /** A power was used (for shrine/miracle bookkeeping). */
  onUse(kind: PowerKind): void;
  /** Apply a gust to every dynamic body near (x, y). */
  onGust(x: number, y: number, dirX: number, dirY: number, strength: number): void;
  /** Spawn a god-boulder. */
  onBoulder(x: number, y: number): void;
  /** A sky boulder was summoned and entered its windup. */
  onBoulderSummon?(x: number, y: number): void;
  /** Not enough Faith. */
  denied(): void;
  /** A pillar just started coming out of the ground. */
  onPillarRise(x: number, y: number): void;
  /** A pillar started sinking (timed out, replaced, or shattered). */
  onPillarSink?(x: number, y: number): void;
}

/** Pillar bodies are this tall; only the top `h` px stick out of the ground. */
const pillarFullH = () => POWERS.earth.maxHeight + 160;

/** Gust strength for a drag of `len` px (shared with the input preview). */
export function gustStrength(len: number) {
  return Math.min(POWERS.gust.maxStrength, len * POWERS.gust.strengthPerPx);
}

let nextPillarId = 1;

/**
 * The player's toolkit as pure actions. Input lives in src/ui/input.ts.
 * Everything has a wind-up or a physical gesture, so panicking makes you worse at it.
 */
export class GodPowers {
  energy: number = ENERGY.max;
  readonly pillars: Pillar[] = [];
  readonly pending: PendingBoulder[] = [];
  private lastGustAt = -1e9;
  enabled = true;

  constructor(
    private world: Matter.World,
    private clock: Clock,
    private terrain: Terrain,
    private hooks: PowerHooks,
  ) {}

  private spend(cost: number): boolean {
    if (!this.enabled) return false;
    if (this.energy < cost) {
      this.hooks.denied();
      return false;
    }
    this.energy -= cost;
    return true;
  }

  /** Raise a pillar at x whose top reaches up to y. */
  raiseEarth(x: number, y: number) {
    const cfg = POWERS.earth;
    const baseY = this.terrain.heightAt(x);
    const h = Math.min(cfg.maxHeight, Math.max(cfg.minHeight, baseY - y));
    if (!this.spend(cfg.cost)) return;
    const now = this.clock.now;
    // Too many pillars: the oldest starts sinking.
    const live = this.pillars.filter((p) => p.phase !== 'sink');
    if (live.length >= cfg.maxActive) {
      this.startSink(live[0], now);
    }
    const fullH = pillarFullH();
    const body = Matter.Bodies.rectangle(x, baseY + fullH / 2 + 2, cfg.width, fullH, {
      isStatic: true,
      friction: 0.9,
      label: 'pillar',
    });
    Matter.Composite.add(this.world, body);
    this.pillars.push({ id: nextPillarId++, body, x, baseY, fullH, targetH: h, h: 0, phase: 'windup', phaseAt: now });
    this.hooks.onUse('earth');
  }

  /** Drop a boulder from the heavens at x. */
  dropBoulder(x: number) {
    if (!this.spend(POWERS.boulder.cost)) return;
    this.pending.push({ x, at: this.clock.now + POWERS.boulder.windupMs });
    this.hooks.onBoulderSummon?.(x, this.terrain.heightAt(x) - POWERS.boulder.dropHeight);
    this.hooks.onUse('boulder');
  }

  /** A gust from a drag gesture: starts at (x0, y0), pushes toward (x1, y1). */
  gust(x0: number, y0: number, x1: number, y1: number) {
    const cfg = POWERS.gust;
    const now = this.clock.now;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 12 || now - this.lastGustAt < cfg.cooldownMs) return;
    const strength = gustStrength(len);
    if (!this.spend(cfg.baseCost + strength * cfg.costPerStrength)) return;
    this.lastGustAt = now;
    this.hooks.onGust(x0, y0, dx / len, dy / len, strength);
    this.hooks.onUse('gust');
  }

  /** Start a pillar sinking now (it took a boulder for you). */
  sinkPillar(body: Matter.Body) {
    const p = this.pillars.find((p) => p.body === body);
    if (p) this.startSink(p, this.clock.now);
  }

  private startSink(p: Pillar, now: number) {
    if (p.phase === 'sink') return;
    p.phase = 'sink';
    p.phaseAt = now;
    this.hooks.onPillarSink?.(p.x, p.baseY);
  }

  isRisingPillar(body: Matter.Body) {
    return this.pillars.some((p) => p.body === body && p.phase === 'rise');
  }

  bless() {
    this.energy = Math.min(ENERGY.max, this.energy + SHRINES.refill);
  }

  update(now: number, shrines: number) {
    const dt = TICK_MS;
    const shrineBonus = Math.min(shrines * SHRINES.regenPerSec, Math.max(0, SHRINES.maxRegenBonus));
    const regen = ENERGY.regenPerSec + shrineBonus;
    this.energy = Math.min(ENERGY.max, this.energy + (regen * dt) / 1000);

    const cfg = POWERS.earth;
    for (const p of this.pillars) {
      const t = now - p.phaseAt;
      switch (p.phase) {
        case 'windup':
          if (t > cfg.windupMs) {
            p.phase = 'rise';
            p.phaseAt = now;
            this.hooks.onPillarRise(p.x, p.baseY);
          }
          break;
        case 'rise':
          p.h = Math.min(p.targetH, p.h + (cfg.riseSpeed * dt) / 1000);
          if (p.h >= p.targetH) {
            p.phase = 'hold';
            p.phaseAt = now;
          }
          break;
        case 'hold':
          if (t > cfg.holdMs) {
            this.startSink(p, now);
          }
          break;
        case 'sink':
          p.h = Math.max(0, p.h - (cfg.sinkSpeed * dt) / 1000);
          break;
      }
      Matter.Body.setPosition(p.body, { x: p.x, y: p.baseY - p.h + p.fullH / 2 + 2 });
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      if (p.phase === 'sink' && p.h <= 0) {
        Matter.Composite.remove(this.world, p.body);
        this.pillars.splice(i, 1);
      }
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      const b = this.pending[i];
      if (now >= b.at) {
        this.hooks.onBoulder(b.x, this.terrain.heightAt(b.x) - POWERS.boulder.dropHeight);
        this.pending.splice(i, 1);
      }
    }
  }

  clear() {
    for (const p of this.pillars) Matter.Composite.remove(this.world, p.body);
    this.pillars.length = 0;
    this.pending.length = 0;
  }
}
