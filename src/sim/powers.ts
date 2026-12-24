import Matter from 'matter-js';
import { ENERGY, POWERS, SHRINES, SYNERGY, TICK_MS } from './config';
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
  /** While electrified the pillar holds until this time instead of its normal hold timer. */
  electrifiedUntil?: number;
  /** Last time an electrified pillar zapped Gary, for the readable cooldown. */
  lastGaryShockAt?: number;
  /** Hazards this electrified pillar has already zapped, so Faith cannot be farmed twice. */
  zappedIds?: Set<number>;
}

export interface PendingBoulder {
  x: number;
  at: number;
}

export interface NimbusPad {
  readonly id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  phase: 'windup' | 'active' | 'dissolve';
  phaseAt: number;
  /** Timestamp of the most recent bounce for squash-and-stretch feedback. */
  lastBounceAt: number;
  /** While electrified by a storm bolt, holds and zaps nearby creatures until this time. */
  electrifiedUntil?: number;
  /** Creatures already zapped by this electrified cloud so Faith cannot be farmed twice. */
  zappedIds?: Set<number>;
  /** Rolling boulders / snowballs / sky rocks that already paid out Sky Punt or Super Boing on this pad. */
  synergyPaidIds?: Set<number>;
  /** Per-body bounce cooldown timestamps so a single touch doesn't double-bounce. */
  bouncedAt: WeakMap<Matter.Body, number>;
}

export interface TetherAnchor {
  readonly id: number;
  x: number;
  y: number;
  phase: 'windup' | 'armed' | 'latched' | 'dissolve';
  phaseAt: number;
  targetKind: 'none' | 'gary' | 'hazard';
  targetBody: Matter.Body | null;
  targetHazardId: number | null;
  restLen: number;
  latchedAt: number;
  /** Set when a swinging tethered hazard already paid Wrecking Ball / Meteor Catch. */
  synergyPaidIds?: Set<number>;
}

export type PowerKind = 'earth' | 'gust' | 'boulder' | 'nimbus' | 'tether';
export type SpotPowerKind = Exclude<PowerKind, 'gust'>;
export type PowerReticleMode = 'none' | 'ground-column' | 'sky-drop' | 'free-spot';

/** Every Spot power available to equip alongside Gust. */
export const ALL_SPOT_POWERS: readonly SpotPowerKind[] = ['earth', 'boulder', 'nimbus', 'tether'];

/** Single source of truth for every power in the game (Gust + all Spot powers). */
export const ALL_POWERS: readonly PowerKind[] = ['gust', ...ALL_SPOT_POWERS];

/** Exhaustive world-space reticle mode per power (consumed by both renderer and UI). */
export const POWER_RETICLE_MODE: Record<PowerKind, PowerReticleMode> = {
  gust: 'none',
  earth: 'ground-column',
  boulder: 'sky-drop',
  nimbus: 'free-spot',
  tether: 'free-spot',
};

/** True when any power in the loadout uses a ground-column footprint & height guide reticle. */
export function hasGroundColumnPower(loadout: readonly PowerKind[]): boolean {
  return loadout.some((kind) => POWER_RETICLE_MODE[kind] === 'ground-column');
}

/** The default three-power kit for mountains that don't specify one. */
export const DEFAULT_LOADOUT: readonly PowerKind[] = ['gust', 'earth', 'boulder'];

/** Normalize any loadout to always have Gust in drag slot 0 plus exactly 2 distinct Spot powers. */
export function normalizeLoadout(loadout?: readonly PowerKind[]): readonly PowerKind[] {
  const spots: SpotPowerKind[] = [];
  if (loadout) {
    for (const kind of loadout) {
      if (kind !== 'gust' && !spots.includes(kind) && (ALL_SPOT_POWERS as readonly string[]).includes(kind)) {
        spots.push(kind);
        if (spots.length === 2) break;
      }
    }
  }
  for (const fallback of ALL_SPOT_POWERS) {
    if (spots.length >= 2) break;
    if (!spots.includes(fallback)) spots.push(fallback);
  }
  return ['gust', ...spots];
}

/** A power cast gesture: a directional drag or a spot target. */
export type PowerGesture =
  | { kind: 'drag'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'spot'; x: number; y: number };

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
  /** A Nimbus Cloud cushion was conjured at (x, y). */
  onNimbusSpawn?(x: number, y: number): void;
  /** A Halo Tether anchor was cast at (x, y). */
  onTetherSpawn?(x: number, y: number): void;
  /** A latched Halo Tether anchor released its target cleanly. */
  onTetherRelease?(x: number, y: number): void;
}

/** Pillar bodies are this tall; only the top `h` px stick out of the ground. */
const pillarFullH = () => POWERS.earth.maxHeight + 160;

/** Gust strength for a drag of `len` px (shared with the input preview). */
export function gustStrength(len: number) {
  return Math.min(POWERS.gust.maxStrength, len * POWERS.gust.strengthPerPx);
}

let nextPillarId = 1;
let nextNimbusId = 1;
let nextTetherId = 1;

/**
 * The player's toolkit as pure actions. Input lives in src/ui/input.ts.
 * Everything has a wind-up or a physical gesture, so panicking makes you worse at it.
 */
export class GodPowers {
  energy: number = ENERGY.max;
  /** Multiplier on all Faith costs (Devotion Tier 3 grants a discount). */
  costScale = 1;
  readonly pillars: Pillar[] = [];
  readonly nimbuses: NimbusPad[] = [];
  readonly tethers: TetherAnchor[] = [];
  readonly pending: PendingBoulder[] = [];
  readonly loadout: readonly PowerKind[];
  private readonly equipped: ReadonlySet<PowerKind>;
  private lastGustAt = -1e9;
  enabled = true;

  constructor(
    private world: Matter.World,
    private clock: Clock,
    private terrain: Terrain,
    private hooks: PowerHooks,
    loadout: readonly PowerKind[] = DEFAULT_LOADOUT,
  ) {
    this.loadout = [...new Set(loadout)];
    this.equipped = new Set(this.loadout);
  }

  has(kind: PowerKind): boolean {
    return this.equipped.has(kind);
  }

  /** Faith cost after active devotion discounts, rounded to a clean integer. */
  effectiveCost(baseCost: number): number {
    return Math.round(baseCost * this.costScale);
  }

  private spend(cost: number): boolean {
    if (!this.enabled) return false;
    if (this.clock.debug.infiniteFaith) {
      this.energy = ENERGY.max;
      return true;
    }
    if (this.energy < cost) {
      this.hooks.denied();
      return false;
    }
    this.energy -= cost;
    return true;
  }

  /** Route a gesture to the equipped power. Unequipped powers silently no-op. */
  cast(kind: PowerKind, gesture: PowerGesture): void {
    if (!this.has(kind)) return;
    switch (kind) {
      case 'gust':
        if (gesture.kind === 'drag') this.gust(gesture.x0, gesture.y0, gesture.x1, gesture.y1);
        break;
      case 'earth':
        if (gesture.kind === 'spot') this.raiseEarth(gesture.x, gesture.y);
        break;
      case 'boulder':
        if (gesture.kind === 'spot') this.dropBoulder(gesture.x);
        break;
      case 'nimbus':
        if (gesture.kind === 'spot') this.summonNimbus(gesture.x, gesture.y);
        break;
      case 'tether':
        if (gesture.kind === 'spot') this.summonTether(gesture.x, gesture.y);
        break;
    }
  }

  /** Raise a pillar at x whose top reaches up to y. */
  raiseEarth(x: number, y: number) {
    if (!this.has('earth')) return;
    const cfg = POWERS.earth;
    const baseY = this.terrain.heightAt(x);
    const h = Math.min(cfg.maxHeight, Math.max(cfg.minHeight, baseY - y));
    if (!this.spend(this.effectiveCost(cfg.cost))) return;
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

  /** Conjure a springy Nimbus Cloud cushion at (x, y) — works on the ground, mid-air, or over chasms/ponds. */
  summonNimbus(x: number, y: number): NimbusPad | null {
    if (!this.has('nimbus')) return null;
    const cfg = POWERS.nimbus;
    if (!this.spend(this.effectiveCost(cfg.cost))) return null;
    const now = this.clock.now;
    const live = this.nimbuses.filter((n) => n.phase !== 'dissolve');
    if (live.length >= cfg.maxActive) {
      this.startDissolve(live[0], now);
    }
    const pad: NimbusPad = {
      id: nextNimbusId++,
      x,
      y,
      width: cfg.width,
      height: cfg.height,
      phase: cfg.windupMs <= 0 ? 'active' : 'windup',
      phaseAt: now,
      lastBounceAt: -1e9,
      bouncedAt: new WeakMap(),
    };
    this.nimbuses.push(pad);
    this.hooks.onNimbusSpawn?.(x, y);
    this.hooks.onUse('nimbus');
    return pad;
  }

  /** A lightning bolt charges an active Nimbus Cloud so it crackles and zaps nearby creatures. */
  electrifyNimbus(pad: NimbusPad, durationMs: number): NimbusPad {
    const now = this.clock.now;
    pad.electrifiedUntil = now + durationMs;
    pad.phase = 'active';
    pad.phaseAt = now;
    pad.zappedIds ??= new Set();
    return pad;
  }

  isElectrifiedNimbus(pad: NimbusPad, now = this.clock.now): boolean {
    return pad.electrifiedUntil !== undefined && now < pad.electrifiedUntil;
  }

  private startDissolve(pad: NimbusPad, now: number) {
    if (pad.phase === 'dissolve') return;
    pad.electrifiedUntil = undefined;
    pad.phase = 'dissolve';
    pad.phaseAt = now;
  }

  /** Cast a Halo Tether anchor at (x, y) to yoink and pendulum-swing Gary or a nearby moveable hazard. */
  summonTether(x: number, y: number): TetherAnchor | null {
    if (!this.has('tether')) return null;
    const cfg = POWERS.tether;
    if (!this.spend(this.effectiveCost(cfg.cost))) return null;
    const now = this.clock.now;
    const live = this.tethers.filter((t) => t.phase !== 'dissolve');
    while (live.length >= cfg.maxActive) {
      const oldest = live.shift()!;
      this.dissolveTether(oldest, now);
    }
    const anchor: TetherAnchor = {
      id: nextTetherId++,
      x,
      y,
      phase: cfg.windupMs <= 0 ? 'armed' : 'windup',
      phaseAt: now,
      targetKind: 'none',
      targetBody: null,
      targetHazardId: null,
      restLen: cfg.latchRadius * 0.65,
      latchedAt: -1e9,
    };
    this.tethers.push(anchor);
    this.hooks.onTetherSpawn?.(x, y);
    this.hooks.onUse('tether');
    return anchor;
  }

  /** Cleanly release and begin dissolving a Halo Tether anchor. */
  dissolveTether(anchor: TetherAnchor, now = this.clock.now): void {
    if (anchor.phase === 'dissolve') return;
    const wasLatched = anchor.phase === 'latched';
    anchor.phase = 'dissolve';
    anchor.phaseAt = now;
    anchor.targetKind = 'none';
    anchor.targetBody = null;
    anchor.targetHazardId = null;
    if (wasLatched) this.hooks.onTetherRelease?.(anchor.x, anchor.y);
  }

  /** Drop a boulder from the heavens at x. */
  dropBoulder(x: number) {
    if (!this.has('boulder')) return;
    if (!this.spend(this.effectiveCost(POWERS.boulder.cost))) return;
    this.pending.push({ x, at: this.clock.now + POWERS.boulder.windupMs });
    this.hooks.onBoulderSummon?.(x, this.terrain.heightAt(x) - POWERS.boulder.dropHeight);
    this.hooks.onUse('boulder');
  }

  /** A gust from a drag gesture: starts at (x0, y0), pushes toward (x1, y1). */
  gust(x0: number, y0: number, x1: number, y1: number) {
    if (!this.has('gust')) return;
    const cfg = POWERS.gust;
    const now = this.clock.now;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 12 || now - this.lastGustAt < cfg.cooldownMs) return;
    const strength = gustStrength(len);
    if (!this.spend(this.effectiveCost(cfg.baseCost + strength * cfg.costPerStrength))) return;
    this.lastGustAt = now;
    this.hooks.onGust(x0, y0, dx / len, dy / len, strength);
    this.hooks.onUse('gust');
  }

  /** Start a pillar sinking now (it took a boulder for you). */
  sinkPillar(body: Matter.Body) {
    const p = this.pillars.find((p) => p.body === body);
    if (p) this.startSink(p, this.clock.now);
  }

  /** Add a synergy Faith refund (clamped to the bar) and return the rounded amount for callouts. */
  refund(amount: number): number {
    if (amount <= 0) return 0;
    this.energy = Math.min(ENERGY.max, this.energy + amount);
    return Math.round(amount);
  }

  /** A lightning bolt charges a pillar instead of shattering it; it holds for `durationMs` and zaps nearby creatures. */
  electrifyPillar(body: Matter.Body, durationMs: number): Pillar | undefined {
    const p = this.pillars.find((p) => p.body === body);
    if (!p) return undefined;
    const now = this.clock.now;
    p.electrifiedUntil = now + durationMs;
    p.phase = 'hold';
    p.phaseAt = now;
    p.zappedIds ??= new Set();
    return p;
  }

  isElectrifiedPillar(body: Matter.Body, now = this.clock.now): boolean {
    const p = this.pillars.find((p) => p.body === body);
    return p !== undefined && p.electrifiedUntil !== undefined && now < p.electrifiedUntil;
  }

  canShockGary(body: Matter.Body, now = this.clock.now): boolean {
    const p = this.pillars.find((p) => p.body === body);
    if (!p || p.electrifiedUntil === undefined || now >= p.electrifiedUntil) return false;
    return now - (p.lastGaryShockAt ?? -1e9) >= SYNERGY.pillarShockGaryCooldownMs;
  }

  markGaryShocked(body: Matter.Body, now = this.clock.now): void {
    const p = this.pillars.find((p) => p.body === body);
    if (p) p.lastGaryShockAt = now;
  }

  private startSink(p: Pillar, now: number) {
    if (p.phase === 'sink') return;
    p.electrifiedUntil = undefined;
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

  update(now: number, shrines: number, faithRegenMult = 1, devotionRegen = 0) {
    const dt = TICK_MS;
    const shrineBonus = Math.min(shrines * SHRINES.regenPerSec, Math.max(0, SHRINES.maxRegenBonus));
    const regen = (ENERGY.regenPerSec + shrineBonus) * faithRegenMult + Math.max(0, devotionRegen);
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
          if (p.electrifiedUntil !== undefined) {
            if (now >= p.electrifiedUntil) {
              p.electrifiedUntil = undefined;
              this.startSink(p, now);
            }
          } else if (t > cfg.holdMs) {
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

    const ncfg = POWERS.nimbus;
    for (let i = this.nimbuses.length - 1; i >= 0; i--) {
      const pad = this.nimbuses[i];
      const elapsed = now - pad.phaseAt;
      if (pad.phase === 'windup') {
        if (elapsed >= ncfg.windupMs) {
          pad.phase = 'active';
          pad.phaseAt = now;
        }
      } else if (pad.phase === 'active') {
        if (pad.electrifiedUntil !== undefined) {
          if (now >= pad.electrifiedUntil) {
            pad.electrifiedUntil = undefined;
            this.startDissolve(pad, now);
          }
        } else if (elapsed >= ncfg.holdMs) {
          this.startDissolve(pad, now);
        }
      } else if (pad.phase === 'dissolve' && elapsed >= ncfg.dissolveMs) {
        this.nimbuses.splice(i, 1);
      }
    }

    const tcfg = POWERS.tether;
    for (let i = this.tethers.length - 1; i >= 0; i--) {
      const anchor = this.tethers[i];
      const elapsed = now - anchor.phaseAt;
      if (anchor.phase === 'windup') {
        if (elapsed >= tcfg.windupMs) {
          anchor.phase = 'armed';
          anchor.phaseAt = now;
        }
      } else if (anchor.phase === 'armed') {
        if (elapsed >= tcfg.armMs) {
          this.dissolveTether(anchor, now);
        }
      } else if (anchor.phase === 'dissolve' && elapsed >= tcfg.dissolveMs) {
        this.tethers.splice(i, 1);
      }
    }
  }

  clear() {
    for (const p of this.pillars) Matter.Composite.remove(this.world, p.body);
    this.pillars.length = 0;
    this.nimbuses.length = 0;
    this.tethers.length = 0;
    this.pending.length = 0;
  }

  /** Reset cooldowns & active pillar timers cleanly after a debug clock jump. */
  resyncClock(now: number) {
    this.lastGustAt = -1e9;
    for (const p of this.pillars) {
      p.phaseAt = now;
      if (p.electrifiedUntil !== undefined) p.electrifiedUntil = now + SYNERGY.electrifiedMs;
      p.lastGaryShockAt = -1e9;
    }
    for (const pad of this.nimbuses) {
      pad.phaseAt = now;
      pad.lastBounceAt = -1e9;
      if (pad.electrifiedUntil !== undefined) pad.electrifiedUntil = now + SYNERGY.staticCushionMs;
    }
    for (const anchor of this.tethers) {
      anchor.phaseAt = now;
      if (anchor.phase === 'latched') anchor.latchedAt = now;
    }
  }
}
