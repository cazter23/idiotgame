import Matter from 'matter-js';
import type { CampaignId } from './campaigns';
import { playerCanUsePower, type CoopConfig, type PlayerSlot } from './coop';
import { ENERGY, POWERS, SHRINES, SYNERGY, TICK_MS } from './config';
import type { Clock } from './gary';
import type { SprintReplayAction } from './sprint-replay';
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
  bornAt?: number;
  /** While electrified the pillar holds until this time instead of its normal hold timer. */
  electrifiedUntil?: number;
  /** Last time an electrified pillar zapped Gary, for the readable cooldown. */
  lastGaryShockAt?: number;
  /** Hazards this electrified pillar has already zapped, so Faith cannot be farmed twice. */
  zappedIds?: Set<number>;
  /** Co-Op player who raised this pillar. */
  actor?: PlayerSlot;
}

export interface PendingBoulder {
  x: number;
  at: number;
  actor?: PlayerSlot;
}

export interface NimbusPad {
  readonly id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  phase: 'windup' | 'active' | 'dissolve';
  phaseAt: number;
  bornAt?: number;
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
  /** Co-Op player who conjured this cloud. */
  actor?: PlayerSlot;
}

export interface TetherAnchor {
  readonly id: number;
  x: number;
  y: number;
  phase: 'windup' | 'armed' | 'latched' | 'dissolve';
  phaseAt: number;
  bornAt?: number;
  targetKind: 'none' | 'gary' | 'hazard';
  targetBody: Matter.Body | null;
  targetHazardId: number | null;
  restLen: number;
  latchedAt: number;
  /** Set when a swinging tethered hazard already paid Wrecking Ball / Meteor Catch. */
  synergyPaidIds?: Set<number>;
  /** Co-Op player who cast this tether. */
  actor?: PlayerSlot;
}

export interface FrozenBodyState {
  readonly body: Matter.Body;
  readonly hazardId: number | null;
  readonly savedVx: number;
  readonly savedVy: number;
  readonly savedAngularVel: number;
  readonly savedFrictionAir: number;
  bankedVx: number;
  bankedVy: number;
  bankedHits: number;
}

export interface ChronoBubble {
  readonly id: number;
  x: number;
  y: number;
  radius: number;
  phase: 'windup' | 'active' | 'dissolve';
  phaseAt: number;
  bornAt?: number;
  /** Bodies currently locked in temporal stasis by this bubble. */
  readonly frozen: Map<Matter.Body, FrozenBodyState>;
  /** True once Gary has already claimed Slipstream from this bubble. */
  slipstreamPaid: boolean;
  /** Per-slot Slipstream tracking so Gary 1 and Gary 2 claim independently in Double Booking. */
  slipstreamPaidFor?: Partial<Record<PlayerSlot, boolean>>;
  /** Hazard IDs that already paid Chrono Step on this bubble. */
  readonly stepPaidIds: Set<number>;
  /** Co-Op player who conjured this bubble. */
  actor?: PlayerSlot;
}

export type PowerKind = 'earth' | 'gust' | 'boulder' | 'nimbus' | 'tether' | 'chrono';
export type SpotPowerKind = Exclude<PowerKind, 'gust'>;
export type PowerReticleMode = 'none' | 'ground-column' | 'sky-drop' | 'free-spot';
export type ConstructKind = 'pillar' | 'nimbus' | 'tether' | 'chrono';

export interface ConstructRef {
  readonly kind: ConstructKind;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly bornAt: number;
}

/** Every Spot power available to equip alongside Gust. */
export const ALL_SPOT_POWERS: readonly SpotPowerKind[] = ['earth', 'boulder', 'nimbus', 'tether', 'chrono'];

/** Single source of truth for every power in the game (Gust + all Spot powers). */
export const ALL_POWERS: readonly PowerKind[] = ['gust', ...ALL_SPOT_POWERS];

/** Everything shared by sim, renderer and UI about a single power. */
export interface PowerDef {
  readonly kind: PowerKind;
  readonly displayName: string;
  readonly gesture: 'drag' | 'spot';
  readonly reticleMode: PowerReticleMode;
  /** Expansion campaign gate; omit for base/universal powers. */
  readonly campaignId?: CampaignId;
  readonly unlock?: { readonly requiredClearLevelId: string; readonly debutLevelId: string };
}

/** Single source of truth for power display names, gestures, reticles, and progression unlocks. */
export const POWER_DEFS: Readonly<Record<PowerKind, PowerDef>> = {
  gust: {
    kind: 'gust',
    displayName: 'Gust of Wind',
    gesture: 'drag',
    reticleMode: 'none',
  },
  earth: {
    kind: 'earth',
    displayName: 'Raise Earth',
    gesture: 'spot',
    reticleMode: 'ground-column',
  },
  boulder: {
    kind: 'boulder',
    displayName: 'Sky Boulder',
    gesture: 'spot',
    reticleMode: 'sky-drop',
  },
  nimbus: {
    kind: 'nimbus',
    displayName: 'Nimbus Cloud',
    gesture: 'spot',
    reticleMode: 'free-spot',
    unlock: { requiredClearLevelId: 'mt-blunder', debutLevelId: 'mt-wipeout' },
  },
  tether: {
    kind: 'tether',
    displayName: 'Halo Tether',
    gesture: 'spot',
    reticleMode: 'free-spot',
    unlock: { requiredClearLevelId: 'mt-wipeout', debutLevelId: 'mt-sizzle' },
  },
  chrono: {
    kind: 'chrono',
    displayName: 'Chrono Bubble',
    gesture: 'spot',
    reticleMode: 'free-spot',
    unlock: { requiredClearLevelId: 'mt-sizzle', debutLevelId: 'mt-mirage' },
  },
};

/** Exhaustive world-space reticle mode per power (consumed by both renderer and UI). */
export const POWER_RETICLE_MODE: Record<PowerKind, PowerReticleMode> = Object.fromEntries(
  ALL_POWERS.map((kind) => [kind, POWER_DEFS[kind].reticleMode]),
) as Record<PowerKind, PowerReticleMode>;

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

/**
 * Resolve a playable loadout against an optional `allowedPowers` whitelist.
 * Gust always stays in slot 0. Spot slots are filled from `loadout` first, then remaining allowed
 * spots (up to 2), and are never backfilled with banned powers — so `['gust']` stays Gust-only.
 */
export function resolveAllowedLoadout(
  loadout?: readonly PowerKind[],
  allowedPowers?: readonly PowerKind[],
): readonly PowerKind[] {
  const allowedSpots: SpotPowerKind[] = allowedPowers
    ? ALL_SPOT_POWERS.filter((kind) => allowedPowers.includes(kind))
    : [...ALL_SPOT_POWERS];
  const maxSlots = Math.min(2, allowedSpots.length);
  const spots: SpotPowerKind[] = [];
  if (loadout) {
    for (const kind of loadout) {
      if (kind === 'gust' || spots.length >= maxSlots) continue;
      if (!(ALL_SPOT_POWERS as readonly string[]).includes(kind)) continue;
      if (!allowedSpots.includes(kind) || spots.includes(kind)) continue;
      spots.push(kind);
    }
  }
  for (const kind of allowedSpots) {
    if (spots.length >= maxSlots) break;
    if (!spots.includes(kind)) spots.push(kind);
  }
  return ['gust', ...spots];
}

/** A power cast gesture: a directional drag or a spot target. */
export type PowerGesture =
  | { kind: 'drag'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'spot'; x: number; y: number };

export interface PowerHooks {
  /** A power was used (for shrine/miracle bookkeeping). */
  onUse(kind: PowerKind, actor?: PlayerSlot): void;
  /** Faith actually deducted for a successful cast (for Co-Op per-player stats). */
  onFaithSpent?(cost: number, actor?: PlayerSlot): void;
  /** Official Sprint replay capture: a successful action with its exact quantized parameters. */
  onReplayInput?(input: SprintReplayAction): void;
  /** Apply a gust to every dynamic body near (x, y). */
  onGust(x: number, y: number, dirX: number, dirY: number, strength: number, actor?: PlayerSlot): void;
  /** Spawn a god-boulder. */
  onBoulder(x: number, y: number, actor?: PlayerSlot): void;
  /** A sky boulder was summoned and entered its windup. */
  onBoulderSummon?(x: number, y: number): void;
  /** Not enough Faith. */
  denied(actor?: PlayerSlot): void;
  /** A pillar just started coming out of the ground. */
  onPillarRise(x: number, y: number, actor?: PlayerSlot): void;
  /** A pillar started sinking (timed out, replaced, or shattered). */
  onPillarSink?(x: number, y: number, actor?: PlayerSlot): void;
  /** A Nimbus Cloud cushion was conjured at (x, y). */
  onNimbusSpawn?(x: number, y: number, actor?: PlayerSlot): void;
  /** A Halo Tether anchor was cast at (x, y). */
  onTetherSpawn?(x: number, y: number, actor?: PlayerSlot): void;
  /** A latched Halo Tether anchor released its target cleanly. */
  onTetherRelease?(x: number, y: number): void;
  /** A Chrono Bubble temporal stasis dome was conjured at (x, y). */
  onChronoSpawn?(x: number, y: number, actor?: PlayerSlot): void;
  /** A Chrono Bubble popped/shattered (expired or recast early). */
  onChronoPop?(x: number, y: number, bankedCount: number): void;
  /** Released bodies from a popping Chrono Bubble (for Time Bomb tracking). */
  onChronoRelease?(bubble: ChronoBubble, released: readonly FrozenBodyState[], now: number): void;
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
let nextChronoId = 1;

/**
 * The player's toolkit as pure actions. Input lives in src/ui/input.ts.
 * Everything has a wind-up or a physical gesture, so panicking makes you worse at it.
 */
export class GodPowers {
  energy: number = ENERGY.max;
  /** Current Faith bar ceiling (Tight Faith and custom mountain rules can lower it). */
  energyCap: number = ENERGY.max;
  /** Multiplier on all Faith costs (Devotion Tier 3 grants a discount). */
  costScale = 1;
  readonly pillars: Pillar[] = [];
  readonly nimbuses: NimbusPad[] = [];
  readonly tethers: TetherAnchor[] = [];
  readonly chronos: ChronoBubble[] = [];
  readonly pending: PendingBoulder[] = [];
  private _loadout: readonly PowerKind[];
  private equipped: Set<PowerKind>;
  private readonly suspended = new Map<SpotPowerKind, number>();
  private jammed: { kind: PowerKind; until: number } | null = null;
  private lastGustAt = -1e9;
  private lastGustAtByActor: Record<PlayerSlot, number> = { 1: -1e9, 2: -1e9 };
  private energyByActor: Record<PlayerSlot, number> = { 1: ENERGY.max, 2: ENERGY.max };
  private lastNow = 0;
  enabled = true;
  /** When true (Official Sprint), quantize accepted inputs to 0.1 px and report them for replay capture. */
  captureReplay = false;

  constructor(
    private world: Matter.World,
    private clock: Clock,
    private terrain: Terrain,
    private hooks: PowerHooks,
    loadout: readonly PowerKind[] = DEFAULT_LOADOUT,
    readonly coop?: CoopConfig,
    readonly guardianActor?: PlayerSlot,
    readonly splitFaith = false,
  ) {
    this._loadout = [...new Set(loadout)];
    this.equipped = new Set(this._loadout);
  }

  /** Active Faith for `actor` (independent pools in Double Booking; shared `energy` otherwise). */
  energyFor(actor: PlayerSlot): number {
    return this.splitFaith ? this.energyByActor[actor] : this.energy;
  }

  /** Normalized 0..1 Faith fill ratio for `actor`. */
  energyRatioFor(actor: PlayerSlot): number {
    return Math.max(0, Math.min(1, this.energyFor(actor) / Math.max(1, this.energyCap)));
  }

  /** Set `actor`'s Faith pool directly (clamped to `[0, energyCap]`). */
  setEnergyFor(actor: PlayerSlot, amount: number): void {
    const clamped = Math.max(0, Math.min(this.energyCap, amount));
    if (this.splitFaith) {
      this.energyByActor[actor] = clamped;
      this.energy = this.energyByActor[1];
    } else {
      this.energy = clamped;
    }
  }

  get loadout(): readonly PowerKind[] {
    return this._loadout;
  }

  /** Re-equip mid-climb (Requisition Desks). Retires constructs belonging to unequipped powers. */
  setLoadout(
    next: readonly PowerKind[],
    options?: boolean | readonly PowerKind[] | { allowedPowers?: readonly PowerKind[]; allowShort?: boolean },
  ): void {
    let normalized: readonly PowerKind[];
    const arrayConstraint = Array.isArray(options) ? (options as readonly PowerKind[]) : null;
    const objConstraint =
      options && typeof options === 'object' && !Array.isArray(options)
        ? (options as { allowedPowers?: readonly PowerKind[]; allowShort?: boolean })
        : null;
    if (arrayConstraint) {
      normalized = resolveAllowedLoadout(next, arrayConstraint);
    } else if (objConstraint) {
      if (objConstraint.allowedPowers) {
        normalized = resolveAllowedLoadout(next, objConstraint.allowedPowers);
      } else if (objConstraint.allowShort) {
        const spots: PowerKind[] = [];
        for (const kind of next) {
          if (kind === 'gust' || spots.includes(kind)) continue;
          if (!(ALL_SPOT_POWERS as readonly string[]).includes(kind)) continue;
          spots.push(kind);
          if (spots.length === 2) break;
        }
        normalized = ['gust', ...spots];
      } else {
        normalized = [...new Set(next)];
      }
    } else if (options === true) {
      const spots: PowerKind[] = [];
      for (const kind of next) {
        if (kind === 'gust' || spots.includes(kind)) continue;
        if (!(ALL_SPOT_POWERS as readonly string[]).includes(kind)) continue;
        spots.push(kind);
        if (spots.length === 2) break;
      }
      normalized = ['gust', ...spots];
    } else {
      normalized = [...new Set(next)];
    }
    const nextSet = new Set<PowerKind>(normalized);
    const now = this.clock.now;
    if (!nextSet.has('earth')) {
      for (const p of this.pillars) this.startSink(p, now);
    }
    if (!nextSet.has('nimbus')) {
      for (const pad of this.nimbuses) this.startDissolve(pad, now);
    }
    if (!nextSet.has('tether')) {
      for (const anchor of this.tethers) this.dissolveTether(anchor, now);
    }
    if (!nextSet.has('chrono')) {
      this.releaseAllChronos(now, false);
    }
    if (!nextSet.has('boulder')) {
      this.pending.length = 0;
    }
    for (const key of this.suspended.keys()) {
      if (!nextSet.has(key)) this.suspended.delete(key);
    }
    this._loadout = normalized;
    this.equipped = nextSet;
  }

  /** Auditor FORM 27B: temporarily suspend a spot power (Gust is never suspendable in solo/Mt. Audacity). */
  suspend(kind: SpotPowerKind, untilMs: number): void {
    if (!this.equipped.has(kind)) return;
    const prev = this.suspended.get(kind) ?? 0;
    this.suspended.set(kind, Math.max(prev, untilMs));
  }

  /** Auditor's Shift Form 27B: jam any single equipped power (including Gust; max 1 jammed at a time). */
  jam(kind: PowerKind, untilMs: number): void {
    if (!this.equipped.has(kind)) return;
    this.jammed = { kind, until: untilMs };
  }

  /** Timestamp until which `kind` is suspended or jammed, or 0 if active. */
  suspendedUntil(kind: PowerKind): number {
    const now = this.clock.now;
    const jamUntil = this.jammed && this.jammed.kind === kind && this.jammed.until > now ? this.jammed.until : 0;
    if (kind === 'gust') return jamUntil;
    const spotUntil = this.suspended.get(kind) ?? 0;
    const until = Math.max(jamUntil, spotUntil);
    return until > now ? until : 0;
  }

  isSuspended(kind: PowerKind): boolean {
    return this.suspendedUntil(kind) > this.clock.now;
  }

  clearSuspensions(): void {
    this.suspended.clear();
    this.jammed = null;
  }

  /** Oldest live player-placed construct (pillar, nimbus, tether, chrono), or null if none. */
  oldestConstruct(): ConstructRef | null {
    let oldest: ConstructRef | null = null;
    const consider = (ref: ConstructRef) => {
      if (!oldest || ref.bornAt < oldest.bornAt) oldest = ref;
    };
    for (const p of this.pillars) {
      if (p.phase !== 'sink') consider({ kind: 'pillar', id: p.id, x: p.x, y: p.baseY - Math.max(p.h, p.targetH * 0.5), bornAt: p.bornAt ?? p.phaseAt });
    }
    for (const pad of this.nimbuses) {
      if (pad.phase !== 'dissolve') consider({ kind: 'nimbus', id: pad.id, x: pad.x, y: pad.y, bornAt: pad.bornAt ?? pad.phaseAt });
    }
    for (const anchor of this.tethers) {
      if (anchor.phase !== 'dissolve') consider({ kind: 'tether', id: anchor.id, x: anchor.x, y: anchor.y, bornAt: anchor.bornAt ?? anchor.phaseAt });
    }
    for (const bubble of this.chronos) {
      if (bubble.phase !== 'dissolve') consider({ kind: 'chrono', id: bubble.id, x: bubble.x, y: bubble.y, bornAt: bubble.bornAt ?? bubble.phaseAt });
    }
    return oldest;
  }

  /** Auditor VOID stamp: retire one construct via its normal sink/dissolve/release lifecycle. */
  voidConstruct(ref: Pick<ConstructRef, 'kind' | 'id'>): boolean {
    const now = this.clock.now;
    switch (ref.kind) {
      case 'pillar': {
        const p = this.pillars.find((x) => x.id === ref.id && x.phase !== 'sink');
        if (!p) return false;
        this.startSink(p, now);
        return true;
      }
      case 'nimbus': {
        const pad = this.nimbuses.find((x) => x.id === ref.id && x.phase !== 'dissolve');
        if (!pad) return false;
        this.startDissolve(pad, now);
        return true;
      }
      case 'tether': {
        const anchor = this.tethers.find((x) => x.id === ref.id && x.phase !== 'dissolve');
        if (!anchor) return false;
        this.dissolveTether(anchor, now);
        return true;
      }
      case 'chrono': {
        const bubble = this.chronos.find((x) => x.id === ref.id && x.phase !== 'dissolve');
        if (!bubble) return false;
        this.popChrono(bubble, now, true);
        return true;
      }
    }
  }

  has(kind: PowerKind): boolean {
    return this.equipped.has(kind) && !this.isSuspended(kind);
  }

  private checkCastable(kind: PowerKind, actor?: PlayerSlot): boolean {
    if (!this.equipped.has(kind)) return false;
    if (this.isSuspended(kind)) {
      this.hooks.denied(actor);
      return false;
    }
    return true;
  }

  /** Per-actor Faith cost multiplier in split-Faith modes (Double Booking Divine Flow isolation). */
  costScaleByActor: Record<PlayerSlot, number> = { 1: 1, 2: 1 };

  /** Faith cost after active devotion discounts, rounded to a clean integer. */
  effectiveCost(baseCost: number, actor?: PlayerSlot): number {
    const scale = this.splitFaith && actor ? (this.costScaleByActor[actor] ?? this.costScale) : this.costScale;
    return Math.round(baseCost * scale);
  }

  private spend(cost: number, actor: PlayerSlot = 1): boolean {
    if (!this.enabled) return false;
    if (this.splitFaith) {
      if (this.clock.debug.infiniteFaith) {
        this.energyByActor[actor] = this.energyCap;
        this.energy = this.energyByActor[1];
        return true;
      }
      if (this.energyByActor[actor] < cost) {
        this.hooks.denied(actor);
        return false;
      }
      this.energyByActor[actor] -= cost;
      this.energy = this.energyByActor[1];
      this.hooks.onFaithSpent?.(cost, actor);
      return true;
    }
    if (this.clock.debug.infiniteFaith) {
      this.energy = this.energyCap;
      return true;
    }
    if (this.energy < cost) {
      this.hooks.denied(actor);
      return false;
    }
    this.energy -= cost;
    this.hooks.onFaithSpent?.(cost, actor);
    return true;
  }

  private canActorCast(actor: PlayerSlot, kind: PowerKind): boolean {
    if (this.guardianActor !== undefined && actor !== this.guardianActor) return false;
    return playerCanUsePower(this.coop, actor, kind);
  }

  /** Route a gesture to the equipped power. Unequipped or disallowed powers silently no-op. */
  cast(kind: PowerKind, gesture: PowerGesture, actor: PlayerSlot = 1): void {
    if (!this.canActorCast(actor, kind)) return;
    if (!this.checkCastable(kind, actor)) return;
    switch (kind) {
      case 'gust':
        if (gesture.kind === 'drag') this.gust(gesture.x0, gesture.y0, gesture.x1, gesture.y1, actor);
        break;
      case 'earth':
        if (gesture.kind === 'spot') this.raiseEarth(gesture.x, gesture.y, actor);
        break;
      case 'boulder':
        if (gesture.kind === 'spot') this.dropBoulder(gesture.x, gesture.y, actor);
        break;
      case 'nimbus':
        if (gesture.kind === 'spot') this.summonNimbus(gesture.x, gesture.y, actor);
        break;
      case 'tether':
        if (gesture.kind === 'spot') this.summonTether(gesture.x, gesture.y, actor);
        break;
      case 'chrono':
        if (gesture.kind === 'spot') this.summonChrono(gesture.x, gesture.y, actor);
        break;
    }
  }

  private snapCoord(value: number): number {
    if (!this.captureReplay) return value;
    const rounded = Math.round(value * 10) / 10;
    return rounded === 0 ? 0 : rounded;
  }

  /** Raise a pillar at x whose top reaches up to y. */
  raiseEarth(x: number, y: number, actor: PlayerSlot = 1) {
    if (!this.canActorCast(actor, 'earth')) return;
    if (!this.checkCastable('earth', actor)) return;
    if (this.captureReplay) {
      x = this.snapCoord(x);
      y = this.snapCoord(y);
    }
    const cfg = POWERS.earth;
    const baseY = this.terrain.heightAt(x);
    const h = Math.min(cfg.maxHeight, Math.max(cfg.minHeight, baseY - y));
    if (!this.spend(this.effectiveCost(cfg.cost, actor), actor)) return;
    const now = this.clock.now;
    this.lastNow = now;
    // Too many pillars: the oldest starts sinking (enforced per-actor in Double Booking).
    const live = this.pillars.filter((p) => p.phase !== 'sink' && (!this.splitFaith || (p.actor ?? 1) === actor));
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
    this.pillars.push({ id: nextPillarId++, body, x, baseY, fullH, targetH: h, h: 0, phase: 'windup', phaseAt: now, bornAt: now, actor });
    this.hooks.onUse('earth', actor);
    if (this.captureReplay) this.hooks.onReplayInput?.({ kind: 'earth', x, y });
  }

  /** Conjure a springy Nimbus Cloud cushion at (x, y) — works on the ground, mid-air, or over chasms/ponds. */
  summonNimbus(x: number, y: number, actor: PlayerSlot = 1): NimbusPad | null {
    if (!this.canActorCast(actor, 'nimbus')) return null;
    if (!this.checkCastable('nimbus', actor)) return null;
    if (this.captureReplay) {
      x = this.snapCoord(x);
      y = this.snapCoord(y);
    }
    const cfg = POWERS.nimbus;
    if (!this.spend(this.effectiveCost(cfg.cost, actor), actor)) return null;
    const now = this.clock.now;
    this.lastNow = now;
    const live = this.nimbuses.filter((n) => n.phase !== 'dissolve' && (!this.splitFaith || (n.actor ?? 1) === actor));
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
      bornAt: now,
      lastBounceAt: -1e9,
      bouncedAt: new WeakMap(),
      actor,
    };
    this.nimbuses.push(pad);
    this.hooks.onNimbusSpawn?.(x, y, actor);
    this.hooks.onUse('nimbus', actor);
    if (this.captureReplay) this.hooks.onReplayInput?.({ kind: 'nimbus', x, y });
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
  summonTether(x: number, y: number, actor: PlayerSlot = 1): TetherAnchor | null {
    if (!this.canActorCast(actor, 'tether')) return null;
    if (!this.checkCastable('tether', actor)) return null;
    if (this.captureReplay) {
      x = this.snapCoord(x);
      y = this.snapCoord(y);
    }
    const cfg = POWERS.tether;
    if (!this.spend(this.effectiveCost(cfg.cost, actor), actor)) return null;
    const now = this.clock.now;
    this.lastNow = now;
    const live = this.tethers.filter((t) => t.phase !== 'dissolve' && (!this.splitFaith || (t.actor ?? 1) === actor));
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
      bornAt: now,
      targetKind: 'none',
      targetBody: null,
      targetHazardId: null,
      restLen: cfg.latchRadius * 0.65,
      latchedAt: -1e9,
      actor,
    };
    this.tethers.push(anchor);
    this.hooks.onTetherSpawn?.(x, y, actor);
    this.hooks.onUse('tether', actor);
    if (this.captureReplay) this.hooks.onReplayInput?.({ kind: 'tether', x, y });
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

  /** Conjure a Chrono Bubble temporal stasis dome at (x, y); recasting shatters any active bubble immediately! */
  summonChrono(x: number, y: number, actor: PlayerSlot = 1): ChronoBubble | null {
    if (!this.canActorCast(actor, 'chrono')) return null;
    if (!this.checkCastable('chrono', actor)) return null;
    if (this.captureReplay) {
      x = this.snapCoord(x);
      y = this.snapCoord(y);
    }
    const cfg = POWERS.chrono;
    if (!this.spend(this.effectiveCost(cfg.cost, actor), actor)) return null;
    const now = this.clock.now;
    this.lastNow = now;
    const live = this.chronos.filter((c) => c.phase !== 'dissolve' && (!this.splitFaith || (c.actor ?? 1) === actor));
    while (live.length >= cfg.maxActive) {
      const oldest = live.shift()!;
      this.popChrono(oldest, now);
    }
    const bubble: ChronoBubble = {
      id: nextChronoId++,
      x,
      y,
      radius: cfg.radius,
      phase: cfg.windupMs <= 0 ? 'active' : 'windup',
      phaseAt: now,
      bornAt: now,
      frozen: new Map(),
      slipstreamPaid: false,
      slipstreamPaidFor: {},
      stepPaidIds: new Set(),
      actor,
    };
    this.chronos.push(bubble);
    this.hooks.onChronoSpawn?.(x, y, actor);
    this.hooks.onUse('chrono', actor);
    if (this.captureReplay) this.hooks.onReplayInput?.({ kind: 'chrono', x, y });
    return bubble;
  }

  /** Pop/shatter an active or winding-up Chrono Bubble, releasing all frozen bodies with banked velocity. */
  popChrono(bubble: ChronoBubble, now = this.clock.now, emitPop = true): void {
    if (bubble.phase === 'dissolve') return;
    bubble.phase = 'dissolve';
    bubble.phaseAt = now;
    const released: FrozenBodyState[] = [];
    let bankedCount = 0;
    const maxSpeed = POWERS.chrono.maxBankSpeed;

    for (const state of bubble.frozen.values()) {
      const body = state.body;
      if (body.isStatic) Matter.Body.setStatic(body, false);
      body.frictionAir = state.savedFrictionAir;
      let vx = state.savedVx + state.bankedVx;
      let vy = state.savedVy + state.bankedVy;
      const spd = Math.hypot(vx, vy);
      if (spd > maxSpeed && spd > 1e-6) {
        const scale = maxSpeed / spd;
        vx *= scale;
        vy *= scale;
      }
      Matter.Body.setVelocity(body, { x: vx, y: vy });
      Matter.Body.setAngularVelocity(body, state.savedAngularVel);
      if (state.bankedHits > 0) bankedCount++;
      released.push(state);
    }
    bubble.frozen.clear();

    if (emitPop) {
      this.hooks.onChronoRelease?.(bubble, released, now);
      this.hooks.onChronoPop?.(bubble.x, bubble.y, bankedCount);
    }
  }

  /** Lock a dynamic projectile body in temporal stasis inside a Chrono Bubble. */
  freezeBodyInChrono(bubble: ChronoBubble, body: Matter.Body, hazardId: number | null): FrozenBodyState | null {
    if (bubble.phase !== 'active' || body.isStatic || this.isBodyChronoFrozen(body)) return null;
    const state: FrozenBodyState = {
      body,
      hazardId,
      savedVx: body.velocity.x,
      savedVy: body.velocity.y,
      savedAngularVel: body.angularVelocity,
      savedFrictionAir: body.frictionAir,
      bankedVx: 0,
      bankedVy: 0,
      bankedHits: 0,
    };
    Matter.Body.setStatic(body, true);
    Matter.Body.setVelocity(body, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(body, 0);
    bubble.frozen.set(body, state);
    return state;
  }

  /** Remove a destroyed body cleanly from any Chrono Bubble stasis map. */
  forgetFrozenBody(body: Matter.Body): void {
    for (const bubble of this.chronos) {
      if (bubble.frozen.delete(body)) {
        if (body.isStatic) Matter.Body.setStatic(body, false);
      }
    }
  }

  /** Active Chrono Bubble containing (x, y) within its freeze dome, or null. */
  isPointInChrono(x: number, y: number): ChronoBubble | null {
    for (const bubble of this.chronos) {
      if (bubble.phase !== 'active') continue;
      if (Math.hypot(x - bubble.x, y - bubble.y) <= bubble.radius) return bubble;
    }
    return null;
  }

  /** True if `body` is currently locked in stasis by an active Chrono Bubble. */
  isBodyChronoFrozen(body: Matter.Body): boolean {
    for (const bubble of this.chronos) {
      if (bubble.phase !== 'dissolve' && bubble.frozen.has(body)) return true;
    }
    return false;
  }

  /** Lookup active stasis entry for a frozen body (used by renderer kinetic bank arrow & synergies). */
  getFrozenBodyState(body: Matter.Body): { bubble: ChronoBubble; state: FrozenBodyState } | null {
    for (const bubble of this.chronos) {
      if (bubble.phase === 'dissolve') continue;
      const state = bubble.frozen.get(body);
      if (state) return { bubble, state };
    }
    return null;
  }

  /** Add clamped Kinetic-Banked impulse to a Chrono-frozen body. Returns true when banked. */
  bankChronoImpulse(body: Matter.Body, dvx: number, dvy: number): boolean {
    const entry = this.getFrozenBodyState(body);
    if (!entry) return false;
    const { state } = entry;
    let bx = state.bankedVx + dvx;
    let by = state.bankedVy + dvy;
    const maxSpeed = POWERS.chrono.maxBankSpeed;
    const mag = Math.hypot(bx, by);
    if (mag > maxSpeed && mag > 1e-6) {
      const scale = maxSpeed / mag;
      bx *= scale;
      by *= scale;
    }
    state.bankedVx = bx;
    state.bankedVy = by;
    state.bankedHits++;
    return true;
  }

  /** Release every active Chrono Bubble cleanly (e.g. respawn or reset) so no static bodies leak. */
  releaseAllChronos(now = this.clock.now, emitPop = false): void {
    for (const bubble of this.chronos) {
      if (bubble.phase !== 'dissolve') {
        this.popChrono(bubble, now, emitPop);
      } else if (bubble.frozen.size > 0) {
        for (const state of bubble.frozen.values()) {
          if (state.body.isStatic) Matter.Body.setStatic(state.body, false);
        }
        bubble.frozen.clear();
      }
    }
  }

  /** Drop a boulder from the heavens at x. */
  dropBoulder(x: number, y?: number, actor: PlayerSlot = 1) {
    if (!this.canActorCast(actor, 'boulder')) return;
    if (!this.checkCastable('boulder', actor)) return;
    if (this.captureReplay) x = this.snapCoord(x);
    if (!this.spend(this.effectiveCost(POWERS.boulder.cost, actor), actor)) return;
    this.lastNow = this.clock.now;
    this.pending.push({ x, at: this.clock.now + POWERS.boulder.windupMs, actor });
    this.hooks.onBoulderSummon?.(x, this.terrain.heightAt(x) - POWERS.boulder.dropHeight);
    this.hooks.onUse('boulder', actor);
    if (this.captureReplay) {
      const replayY = this.snapCoord(y ?? this.terrain.heightAt(x));
      this.hooks.onReplayInput?.({ kind: 'boulder', x, y: replayY });
    }
  }

  /** A gust from a drag gesture: starts at (x0, y0), pushes toward (x1, y1). */
  gust(x0: number, y0: number, x1: number, y1: number, actor: PlayerSlot = 1) {
    if (!this.canActorCast(actor, 'gust')) return;
    if (!this.checkCastable('gust', actor)) return;
    if (this.captureReplay) {
      const sx = this.snapCoord(x0);
      const sy = this.snapCoord(y0);
      this.gustDelta(sx, sy, this.snapCoord(x1 - x0), this.snapCoord(y1 - y0), actor);
      return;
    }
    this.gustDelta(x0, y0, x1 - x0, y1 - y0, actor);
  }

  /** Gust by an explicit displacement delta (used by exact Official Sprint replay playback). */
  gustDelta(x0: number, y0: number, dx: number, dy: number, actor: PlayerSlot = 1) {
    if (!this.canActorCast(actor, 'gust')) return;
    if (!this.checkCastable('gust', actor)) return;
    const cfg = POWERS.gust;
    const now = this.clock.now;
    const len = Math.hypot(dx, dy);
    const lastGust = this.splitFaith ? this.lastGustAtByActor[actor] : this.lastGustAt;
    if (len < 12 || now - lastGust < cfg.cooldownMs) return;
    const strength = gustStrength(len);
    if (!this.spend(this.effectiveCost(cfg.baseCost + strength * cfg.costPerStrength, actor), actor)) return;
    if (this.splitFaith) this.lastGustAtByActor[actor] = now;
    else this.lastGustAt = now;
    this.hooks.onGust(x0, y0, dx / len, dy / len, strength, actor);
    this.hooks.onUse('gust', actor);
    if (this.captureReplay) this.hooks.onReplayInput?.({ kind: 'gust', x: x0, y: y0, dx, dy });
  }

  /** Start a pillar sinking now (it took a boulder for you). */
  sinkPillar(body: Matter.Body) {
    const p = this.pillars.find((p) => p.body === body);
    if (p) this.startSink(p, this.clock.now);
  }

  /** Add a synergy Faith refund (clamped to the bar) and return the rounded amount for callouts. */
  refund(amount: number, actor?: PlayerSlot): number {
    if (amount <= 0) return 0;
    if (this.splitFaith) {
      const slot: PlayerSlot = actor ?? 1;
      this.energyByActor[slot] = Math.min(this.energyCap, this.energyByActor[slot] + amount);
      this.energy = this.energyByActor[1];
      return Math.round(amount);
    }
    this.energy = Math.min(this.energyCap, this.energy + amount);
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
    this.hooks.onPillarSink?.(p.x, p.baseY, p.actor);
  }

  isRisingPillar(body: Matter.Body) {
    return this.pillars.some((p) => p.body === body && p.phase === 'rise');
  }

  bless(actor?: PlayerSlot) {
    if (this.splitFaith) {
      const slot: PlayerSlot = actor ?? 1;
      this.energyByActor[slot] = Math.min(this.energyCap, this.energyByActor[slot] + SHRINES.refill);
      this.energy = this.energyByActor[1];
      return;
    }
    this.energy = Math.min(this.energyCap, this.energy + SHRINES.refill);
  }

  update(
    now: number,
    shrines: number,
    faithRegenMult = 1,
    devotionRegen = 0,
    splitRegen?: { shrines: Record<PlayerSlot, number>; devotionRegen: Record<PlayerSlot, number> },
  ) {
    this.lastNow = now;
    const dt = TICK_MS;
    const computeRegen = (shrineCount: number, devRegen: number) => {
      const shrineBonus = Math.min(shrineCount * SHRINES.regenPerSec, Math.max(0, SHRINES.maxRegenBonus));
      return (ENERGY.regenPerSec + shrineBonus) * faithRegenMult + Math.max(0, devRegen);
    };
    if (this.splitFaith) {
      const r1 = computeRegen(splitRegen?.shrines[1] ?? shrines, splitRegen?.devotionRegen[1] ?? devotionRegen);
      const r2 = computeRegen(splitRegen?.shrines[2] ?? shrines, splitRegen?.devotionRegen[2] ?? devotionRegen);
      this.energyByActor[1] = Math.min(this.energyCap, this.energyByActor[1] + (r1 * dt) / 1000);
      this.energyByActor[2] = Math.min(this.energyCap, this.energyByActor[2] + (r2 * dt) / 1000);
      this.energy = this.energyByActor[1];
    } else {
      const regen = computeRegen(shrines, devotionRegen);
      this.energy = Math.min(this.energyCap, this.energy + (regen * dt) / 1000);
    }

    const cfg = POWERS.earth;
    for (const p of this.pillars) {
      const t = now - p.phaseAt;
      switch (p.phase) {
        case 'windup':
          if (t > cfg.windupMs) {
            p.phase = 'rise';
            p.phaseAt = now;
            this.hooks.onPillarRise(p.x, p.baseY, p.actor);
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
        this.hooks.onBoulder(b.x, this.terrain.heightAt(b.x) - POWERS.boulder.dropHeight, b.actor);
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

    const ccfg = POWERS.chrono;
    for (let i = this.chronos.length - 1; i >= 0; i--) {
      const bubble = this.chronos[i];
      const elapsed = now - bubble.phaseAt;
      if (bubble.phase === 'windup') {
        if (elapsed >= ccfg.windupMs) {
          bubble.phase = 'active';
          bubble.phaseAt = now;
        }
      } else if (bubble.phase === 'active') {
        if (elapsed >= ccfg.durationMs) {
          this.popChrono(bubble, now, true);
        }
      } else if (bubble.phase === 'dissolve' && elapsed >= ccfg.dissolveMs) {
        this.chronos.splice(i, 1);
      }
    }
  }

  clear() {
    this.releaseAllChronos(this.clock.now, false);
    for (const p of this.pillars) Matter.Composite.remove(this.world, p.body);
    this.pillars.length = 0;
    this.nimbuses.length = 0;
    this.tethers.length = 0;
    this.chronos.length = 0;
    this.pending.length = 0;
    this.suspended.clear();
    this.jammed = null;
  }

  /** Reset cooldowns & shift active construct/drop timers cleanly after a debug clock jump. */
  resyncClock(now: number, prevNow?: number) {
    const baseNow = prevNow ?? this.lastNow;
    const delta = now - baseNow;
    this.lastNow = now;
    this.lastGustAt = -1e9;
    this.lastGustAtByActor[1] = -1e9;
    this.lastGustAtByActor[2] = -1e9;
    this.suspended.clear();
    this.jammed = null;
    for (const b of this.pending) {
      const remaining = Math.max(0, Math.min(POWERS.boulder.windupMs, b.at - baseNow));
      b.at = now + remaining;
    }
    for (const p of this.pillars) {
      p.phaseAt = now;
      if (p.bornAt !== undefined) p.bornAt += delta;
      if (p.electrifiedUntil !== undefined) p.electrifiedUntil = now + SYNERGY.electrifiedMs;
      p.lastGaryShockAt = -1e9;
    }
    for (const pad of this.nimbuses) {
      pad.phaseAt = now;
      if (pad.bornAt !== undefined) pad.bornAt += delta;
      pad.lastBounceAt = -1e9;
      pad.bouncedAt = new WeakMap();
      if (pad.electrifiedUntil !== undefined) pad.electrifiedUntil = now + SYNERGY.staticCushionMs;
    }
    for (const anchor of this.tethers) {
      anchor.phaseAt = now;
      if (anchor.bornAt !== undefined) anchor.bornAt += delta;
      anchor.latchedAt = anchor.phase === 'latched' ? now : -1e9;
    }
    for (const bubble of this.chronos) {
      bubble.phaseAt = now;
      if (bubble.bornAt !== undefined) bubble.bornAt += delta;
    }
  }
}
