import Matter from 'matter-js';
import { BOULDERS, GARY, POWERS, SYNERGY } from './config';
import type { Ctx } from './hazards';
import { RollingBoulder } from './hazards';
import { CAUSES } from './lines';
import type { AuditorShiftRuntime } from './auditor-shift';
import type { DoubleBookingRuntime } from './double-booking';
import type { MountainDirector } from './mountains';
import type { Pillar, PowerKind } from './powers';
import type { Ragdoll } from './ragdoll';
import type { SimDebugFlags } from './sim-events';
import type { PerilState } from './synergies';
import type { WorldRuleInstance } from './world-rules';
import type { PlayerSlot } from './coop';
import type { DeathKind, Gary } from './gary';

/** Private Sim state mutated by debug helpers, exposed through a narrow adapter. */
export interface DebugState {
  respawnAt: number | null;
  deadAt: number | null;
  pendingShrine: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null;
  pendingShrine2: { until: number; helper: PowerKind; clutch: boolean; actor?: PlayerSlot } | null;
  peril: PerilState;
  peril2: PerilState;
  lastPowerAt: number;
  lastPowerByActor: Record<PlayerSlot, { at: number; kind: PowerKind }>;
  synergyLastTailwindZealAt: number;
  synergyLastSurfCalloutAt: number;
  synergyLastClutchAt: number;
  synergyLastClutchAtByActor?: Record<PlayerSlot, number>;
  lastGhostSampleAt: number;
  buildShrine(now: number, helper: PowerKind, clutch?: boolean): void;
  win(now: number): void;
}

/** Public Sim surface required by debug helper functions. */
export interface DebugHost extends Omit<Ctx, 'now' | 'killGary'> {
  now: number;
  killGary(cause: string, kind: DeathKind, targetOrForce?: Gary | boolean, forceArg?: boolean): void;
  tainted: boolean;
  ragdoll: Ragdoll | null;
  ragdoll2?: Ragdoll | null;
  readonly directors: readonly MountainDirector[];
  readonly worldRules?: readonly WorldRuleInstance[];
  readonly firedQuipAt?: Map<number, number>;
  readonly pendingTriggerFires?: Array<{ fireAt: number; targetId: string }>;
  readonly auditor?: AuditorShiftRuntime;
  readonly doubleBooking?: DoubleBookingRuntime;
  readonly loadout: readonly PowerKind[];
  readonly debug: SimDebugFlags;
  message_: { text: string; until: number };
}

/** Move Gary cleanly onto the terrain (or a chosen y), reviving him if dead and resyncing hazard pass flags. */
export function debugTeleportGary(host: DebugHost, state: DebugState, x: number, y?: number): void {
  host.tainted = true;
  const surface = host.terrain.surface;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of surface) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
  }
  const margin = GARY.radius;
  const tx = Math.max(minX + margin, Math.min(maxX - margin, x));
  const ty = y ?? host.terrain.heightAt(tx) - GARY.radius - 4;
  if (host.ragdoll) {
    host.ragdoll.destroy();
    host.ragdoll = null;
  }
  if (!Matter.Composite.allBodies(host.world).includes(host.gary.body)) {
    Matter.Composite.add(host.world, host.gary.body);
  }
  state.respawnAt = null;
  state.deadAt = null;
  state.pendingShrine = null;
  state.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
  if (host.gary.trap) {
    const owner = host.hazards.find((h) => h.id === host.gary.trap?.hazardId);
    owner?.releaseTrap?.('respawn', host.now);
  }
  host.gary.teleportTo(tx, ty, host.now);
  for (const director of host.directors) director.reset(tx);
  for (const h of host.hazards) {
    if (h.removed) continue;
    const ahead = h.lurePoint().x >= tx - 120;
    h.passed = !ahead;
    if (ahead) h.ignoredUntil = 0;
  }
}

/** Build a miracle/shrine immediately (for testing checkpoint & shrine flows). */
export function debugTriggerMiracle(host: DebugHost, state: DebugState, helper?: PowerKind, clutch = false): void {
  host.tainted = true;
  state.buildShrine(host.now, helper ?? host.loadout[0] ?? 'gust', clutch);
}

/** Spawn a rolling boulder uphill of Gary, grounded on the terrain at roll speed. */
export function debugSpawnBoulder(host: DebugHost, offsetX = 240): RollingBoulder {
  host.tainted = true;
  const x = host.gary.x + offsetX;
  const radius = Math.round((BOULDERS.minRadius + BOULDERS.maxRadius) / 2);
  const y = host.terrain.heightAt(x) - radius;
  const b = new RollingBoulder(host, x, y, radius, false);
  Matter.Body.setVelocity(b.body, { x: -BOULDERS.rollSpeed, y: 0 });
  host.addHazard(b);
  return b;
}

/** Electrify the nearest non-sinking pillar, or raise & electrify one 110 px ahead of Gary. */
export function debugElectrifyNearestPillar(host: DebugHost): boolean {
  host.tainted = true;
  const g = host.gary;
  let nearest: Pillar | undefined;
  let best = Infinity;
  for (const p of host.powers.pillars) {
    if (p.phase === 'sink') continue;
    const d = Math.abs(p.x - g.x);
    if (d < best) {
      best = d;
      nearest = p;
    }
  }
  if (!nearest) {
    const x = Math.min(host.terrain.surface[host.terrain.surface.length - 1].x - 1, g.x + 110);
    const baseY = host.terrain.heightAt(x);
    const prevEnergy = host.powers.energy;
    if (prevEnergy < POWERS.earth.cost) host.powers.energy = POWERS.earth.cost;
    host.powers.raiseEarth(x, baseY - Math.min(POWERS.earth.maxHeight, 180));
    if (prevEnergy < POWERS.earth.cost && !host.debug.infiniteFaith) host.powers.energy = prevEnergy;
    nearest = host.powers.pillars[host.powers.pillars.length - 1];
    if (!nearest) return false;
  }
  nearest.h = nearest.targetH;
  Matter.Body.setPosition(nearest.body, {
    x: nearest.x,
    y: nearest.baseY - nearest.h + nearest.fullH / 2 + 2,
  });
  return host.powers.electrifyPillar(nearest.body, SYNERGY.electrifiedMs) !== undefined;
}

/** Safely jump `sim.now` (for testing Sprint medals & sunset lighting) without leaving stale future timestamps. */
export function debugSetClock(host: DebugHost, state: DebugState, ms: number): void {
  host.tainted = true;
  const prevNow = host.now;
  const next = Math.max(0, ms);
  host.now = next;
  for (const g of host.garys) g.resyncClock(next, prevNow);
  host.powers.resyncClock(next, prevNow);
  state.lastPowerAt = -1e9;
  state.lastPowerByActor[1].at = -1e9;
  state.lastPowerByActor[2].at = -1e9;
  state.synergyLastTailwindZealAt = -1e9;
  state.synergyLastSurfCalloutAt = -1e9;
  state.synergyLastClutchAt = -1e9;
  if (state.synergyLastClutchAtByActor) {
    state.synergyLastClutchAtByActor[1] = -1e9;
    state.synergyLastClutchAtByActor[2] = -1e9;
  }
  state.lastGhostSampleAt = next;
  if (state.respawnAt !== null) {
    state.respawnAt = next + Math.max(0, state.respawnAt - prevNow);
  }
  if (host.gary.alive) state.deadAt = null;
  for (const rd of [host.ragdoll, host.ragdoll2]) {
    if (!rd) continue;
    rd.lastThudAt = -1e9;
    if (rd.holdUntil > 0) {
      rd.holdUntil = next + Math.max(0, rd.holdUntil - prevNow);
    }
  }
  for (const h of host.hazards) {
    if (h.ignoredUntil > prevNow) {
      h.ignoredUntil = next + (h.ignoredUntil - prevNow);
    } else if (h.ignoredUntil > next) {
      h.ignoredUntil = 0;
    }
  }
  if (host.worldRules) {
    for (const rule of host.worldRules) rule.reset?.();
  }
  if (host.firedQuipAt) {
    const quips = host.level.quipTriggers ?? [];
    for (const [idx, firedAt] of host.firedQuipAt.entries()) {
      if (quips[idx]?.once === false) {
        if (firedAt > next) host.firedQuipAt.delete(idx);
      } else if (firedAt > next) {
        host.firedQuipAt.set(idx, next);
      }
    }
  }
  if (host.pendingTriggerFires) {
    for (const item of host.pendingTriggerFires) {
      item.fireAt = next + Math.max(0, item.fireAt - prevNow);
    }
  }
  if (host.auditor) {
    const a = host.auditor;
    a.spawnGraceUntil = a.spawnGraceUntil > prevNow ? next + (a.spawnGraceUntil - prevNow) : a.spawnGraceUntil > next ? 0 : a.spawnGraceUntil;
    a.lastCrosswindAt = -1e9;
    a.form27BCooldownUntil = a.form27BCooldownUntil > prevNow ? next + (a.form27BCooldownUntil - prevNow) : a.form27BCooldownUntil > next ? 0 : a.form27BCooldownUntil;
    a.form27BJammed = null;
  }
  if (host.doubleBooking) {
    const db = host.doubleBooking;
    for (const slot of [1, 2] as const) {
      if (db.trailingSince[slot] !== null) db.trailingSince[slot] = next;
      if (db.respawnAt[slot] !== null) {
        db.respawnAt[slot] = next + Math.max(0, db.respawnAt[slot]! - prevNow);
      }
      db.powerContacts[slot][1] = -1e9;
      db.powerContacts[slot][2] = -1e9;
    }
  }
  state.peril = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
  state.peril2 = { since: null, last: -1e9, helped: false, helper: 'earth', clutch: false };
  state.pendingShrine = null;
  state.pendingShrine2 = null;
  if (host.message_.until > next) host.message_.until = 0;
}

/** Instantly reach the summit and trigger the win celebration/medals path. */
export function debugForceWin(host: DebugHost, state: DebugState): void {
  host.tainted = true;
  debugTeleportGary(host, state, host.level.summitX + 20);
  if (!host.won) state.win(host.now);
}

/** Kill Gary with a chosen death kind even while Invincible is enabled (for ragdoll/grave/tip testing). */
export function debugKill(host: DebugHost, kind: DeathKind): void {
  host.tainted = true;
  const pools: Record<DeathKind, readonly string[]> = {
    drowned: CAUSES.drowned,
    mauled: CAUSES.mauled,
    spiked: CAUSES.spikes,
    flattened: CAUSES.flattened,
    snowballed: CAUSES.snowballed,
    smitten: CAUSES.yours.smite,
    splat: CAUSES.fell,
    flung: CAUSES.yours.gust,
    zapped: CAUSES.zapped,
    stung: CAUSES.stung,
    toasted: CAUSES.lavaPit,
    chomped: CAUSES.chomped,
    quicksunk: CAUSES.quicksunk,
    scorched: CAUSES.solarPrism,
    gonged: CAUSES.sunPendulum,
    stamped: CAUSES.stamped,
    flared: CAUSES.flared,
    returned: CAUSES.returned,
  };
  host.killGary(host.gary.line(pools[kind]), kind, true);
}
