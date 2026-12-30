import Matter from 'matter-js';
import { DOUBLE_BOOKING, GARY, SKILL } from './config';
import type { GameModeDriver, ModeCapabilities, ModeHost } from './game-mode';
import type { Gary, DeathKind } from './gary';
import { LINES } from './lines';
import { resolveAuditorGoalX, type ShiftLength } from './auditor-shift';
import type { PlayerSlot } from './coop';
import { resolveSprintSplits, type LevelDef, type Pt } from './level';
import { audacity } from './levels/mt-audacity';
import { findSafeWarpX } from './safe-ground';
import type { PowerKind } from './powers';

export { findSafeWarpX } from './safe-ground';

/** Pure race configuration for Double Booking (2-player same-screen mountain race). */
export interface DoubleBookingConfig {
  shiftLength: ShiftLength;
}

/** Per-player tallies recorded during a Double Booking race. */
export interface DoubleBookingPlayerStats {
  deaths: number;
  warps: number;
  saves: number;
  sabotageKills: number;
  friendlyFireDeaths: number;
  casts: number;
  faithSpent: number;
}

export interface DoubleBookingStats {
  1: DoubleBookingPlayerStats;
  2: DoubleBookingPlayerStats;
}

/** Frozen end-of-race summary used by the 2-column Heaven HR Race Report. */
export interface DoubleBookingResult {
  winner: PlayerSlot | null;
  tied: boolean;
  goalX: number;
  timeMs: number;
  progress: Record<PlayerSlot, number>;
  stats: DoubleBookingStats;
}

/** Live per-race Double Booking state owned by Sim. */
export interface DoubleBookingRuntime {
  readonly config: DoubleBookingConfig;
  readonly goalX: number;
  /** Shared furthest safe checkpoint reached by either racer (used for rubber-band warps). */
  leaderCheckpoint: Pt;
  /** Per-Gary respawn checkpoint (updated independently on shrines, checkpoints, and warps). */
  readonly checkpoints: Record<PlayerSlot, Pt>;
  readonly stats: DoubleBookingStats;
  /** Sim timestamp when each Gary first dropped beyond `maxSeparationPx` behind the leader, or null. */
  readonly trailingSince: Record<PlayerSlot, number | null>;
  raceEnded: boolean;
  winner: PlayerSlot | null;
  tied: boolean;
  endedAt: number | null;
  /** Furthest X reached by each Gary during the race. */
  readonly bestX: Record<PlayerSlot, number>;
  /** `powerContacts[victim][caster]` = latest sim timestamp caster's power touched victim Gary. */
  readonly powerContacts: Record<PlayerSlot, Record<PlayerSlot, number>>;
  /** Most recent power kind that contacted each Gary (for attribution / flavor). */
  readonly lastPowerKind: Record<PlayerSlot, PowerKind | null>;
  /** Independent respawn timer per Gary (null while alive or after race ends). */
  readonly respawnAt: Record<PlayerSlot, number | null>;
  /** Per-player shrine counts (isolated Faith regen in Double Booking). */
  readonly shrineCounts: Record<PlayerSlot, number>;
  /** Per-player devotion streaks (isolated Divine Flow regen/discount in Double Booking). */
  readonly devotionStreaks: Record<PlayerSlot, number>;
}

export function createDoubleBookingStats(): DoubleBookingStats {
  return {
    1: { deaths: 0, warps: 0, saves: 0, sabotageKills: 0, friendlyFireDeaths: 0, casts: 0, faithSpent: 0 },
    2: { deaths: 0, warps: 0, saves: 0, sabotageKills: 0, friendlyFireDeaths: 0, casts: 0, faithSpent: 0 },
  };
}

/** Resolve race goal X: summit for Full Mountain, or 2nd checkpoint for Quick Shift. */
export function resolveDoubleBookingGoalX(
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
  shiftLength: ShiftLength,
): number {
  return resolveAuditorGoalX(level, shiftLength);
}

export function createDoubleBookingRuntime(
  config: DoubleBookingConfig,
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
): DoubleBookingRuntime {
  const start: Pt = { x: level.start.x, y: level.start.y };
  return {
    config: { ...config },
    goalX: resolveDoubleBookingGoalX(level, config.shiftLength),
    leaderCheckpoint: { ...start },
    checkpoints: { 1: { ...start }, 2: { ...start } },
    stats: createDoubleBookingStats(),
    trailingSince: { 1: null, 2: null },
    raceEnded: false,
    winner: null,
    tied: false,
    endedAt: null,
    bestX: { 1: level.start.x, 2: level.start.x },
    powerContacts: {
      1: { 1: -1e9, 2: -1e9 },
      2: { 1: -1e9, 2: -1e9 },
    },
    lastPowerKind: { 1: null, 2: null },
    respawnAt: { 1: null, 2: null },
    shrineCounts: { 1: 0, 2: 0 },
    devotionStreaks: { 1: 0, 2: 0 },
  };
}

/**
 * Evaluate whether either alive racer crossed `goalX` on this tick.
 * If both cross on the exact same tick, the higher X wins (or `tied: true` if equal).
 */
export function evaluateDoubleBookingWinner(
  x1: number,
  x2: number,
  goalX: number,
  alive1: boolean,
  alive2: boolean,
): { won: boolean; winner: PlayerSlot | null; tied: boolean } {
  const crossed1 = alive1 && x1 >= goalX;
  const crossed2 = alive2 && x2 >= goalX;
  if (!crossed1 && !crossed2) return { won: false, winner: null, tied: false };
  if (crossed1 && !crossed2) return { won: true, winner: 1, tied: false };
  if (crossed2 && !crossed1) return { won: true, winner: 2, tied: false };
  if (Math.abs(x1 - x2) <= 1e-4) return { won: true, winner: null, tied: true };
  return { won: true, winner: x1 > x2 ? 1 : 2, tied: false };
}

export class DoubleBookingModeDriver implements GameModeDriver {
  readonly id = 'doubleBooking';
  readonly introMessage = 'Two Garys, one mountain! Race to the sun — save yours or sabotage your rival.';
  readonly doubleBooking: DoubleBookingRuntime;
  private readonly splitRegen;
  private readonly doubleBookingMilestones: readonly number[];

  constructor(
    private readonly host: ModeHost,
    config: DoubleBookingConfig,
    level: LevelDef,
    readonly capabilities: Readonly<ModeCapabilities>,
  ) {
    this.doubleBooking = createDoubleBookingRuntime(config, level);
    this.splitRegen = { shrines: this.doubleBooking.shrineCounts, devotionRegen: { 1: 0, 2: 0 } };
    const rawMilestones = [
      ...(level.checkpoints?.map((cp) => cp.x) ?? []),
      ...resolveSprintSplits(level).map((split) => split.x),
    ];
    this.doubleBookingMilestones = [...new Set(rawMilestones)]
      .filter((x) => Number.isFinite(x) && x > level.start.x + 80 && x < this.goalX - 60)
      .sort((a, b) => a - b);
  }

  get secondGarySpawnOffset(): number { return DOUBLE_BOOKING.spawnOffsetPx; }

  updateSplitFaith(faithRegenScale: number) {
    const sim = this.host.sim;
    for (const slot of [1, 2] as const) {
      const tier = Math.min(3, this.doubleBooking.devotionStreaks[slot]);
      sim.powers.costScaleByActor[slot] = sim.won ? 0 : tier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
      this.splitRegen.devotionRegen[slot] = faithRegenScale === 0 ? 0 : tier * SKILL.devotionRegenPerTier;
    }
    return this.splitRegen;
  }

  advanceDevotion(g: Gary): 1 | 2 | 3 {
    const sim = this.host.sim;
    const slot = sim.slotForGary(g);
    const streak = ++this.doubleBooking.devotionStreaks[slot];
    const tier = Math.min(3, streak) as 1 | 2 | 3;
    sim.powers.costScaleByActor[slot] = tier >= 3 ? 1 - SKILL.devotionTier3Discount : 1;
    sim.bestDevotionStreak = Math.max(sim.bestDevotionStreak, streak);
    sim.events.push({ type: 'devotion', streak, tier, x: g.x, y: g.y });
    return tier;
  }

  get goalX(): number { return this.doubleBooking.goalX; }
  get endedAt(): number | null { return this.doubleBooking.endedAt; }
  get roundEnded(): boolean { return this.doubleBooking.raceEnded; }

  placeRacers(first: Gary, second: Gary): void {
    const startX1 = first.x;
    const startY1 = first.y;
    const startX2 = second.x;
    const startY2 = second.y;
    this.doubleBooking.checkpoints[1] = { x: startX1, y: startY1 };
    this.doubleBooking.checkpoints[2] = { x: startX2, y: startY2 };
    this.doubleBooking.leaderCheckpoint = { x: startX1, y: startY1 };
    this.doubleBooking.bestX[1] = startX1;
    this.doubleBooking.bestX[2] = startX2;
  }

  onStartAt(x: number): void {
    const sim = this.host.sim;
    const second = sim.gary2;
    if (!second) return;
    const y = sim.garyForSlot(1).y;
    const x2 = x + DOUBLE_BOOKING.spawnOffsetPx;
    const y2 = sim.terrain.heightAt(x2) - GARY.radius - 4;
    second.respawn(x2, y2, sim.now, false);
    this.doubleBooking.checkpoints[1] = { x, y };
    this.doubleBooking.checkpoints[2] = { x: x2, y: y2 };
    this.doubleBooking.leaderCheckpoint = { x, y };
    this.doubleBooking.bestX[1] = x;
    this.doubleBooking.bestX[2] = x2;
    sim.garyForSlot(1).markHazardsPassedBefore(x - 100, sim.hazards);
    second.markHazardsPassedBefore(x2 - 100, sim.hazards);
  }

  onPowerUsed(_kind: PowerKind, actor: PlayerSlot): void { this.doubleBooking.stats[actor].casts++; }
  onFaithSpent(cost: number, actor: PlayerSlot): void { this.doubleBooking.stats[actor].faithSpent += cost; }

  onPowerContact(actor: PlayerSlot, now: number, target: Gary, kind?: PowerKind): void {
    const slot = this.host.sim.slotForGary(target);
    this.doubleBooking.powerContacts[slot][actor] = now;
    if (kind) this.doubleBooking.lastPowerKind[slot] = kind;
  }

  onClutchSave(actor: PlayerSlot | undefined, target: Gary | undefined): void {
    const sim = this.host.sim;
    const targetSlot = sim.slotForGary(target ?? sim.gary);
    const caster = actor ?? targetSlot;
    if (caster === targetSlot) this.doubleBooking.stats[caster].saves++;
  }

  onShrineBuilt(actor: PlayerSlot, target: Gary): void {
    const slot = this.host.sim.slotForGary(target);
    this.doubleBooking.shrineCounts[slot]++;
    if (actor === slot) this.doubleBooking.stats[slot].saves++;
  }

  onGaryDeath(target: Gary, cause: string, kind: DeathKind, force: boolean): boolean {
    this.killRacer(target, cause, kind, force);
    return true;
  }

  onWin(now: number): boolean {
    this.winDoubleBooking(now, 1, false);
    return true;
  }

  spawnPendingRagdolls(now: number): boolean {
    const sim = this.host.sim;
    if (!sim.garyForSlot(1).alive && !sim.ragdoll && (this.doubleBooking.respawnAt[1] !== null || this.doubleBooking.raceEnded)) {
      this.host.spawnRagdoll(sim.garyForSlot(1), 1, now);
    }
    if (sim.gary2 && !sim.gary2.alive && !sim.ragdoll2 && (this.doubleBooking.respawnAt[2] !== null || this.doubleBooking.raceEnded)) {
      this.host.spawnRagdoll(sim.gary2, 2, now);
    }
    return true;
  }

  advanceTrailCheckpoint(g: Gary, x: number, y: number, announce = true): boolean {
    const sim = this.host.sim;
    let advanced = false;
    const slot: PlayerSlot = g === sim.gary2 ? 2 : 1;
    if (x > this.doubleBooking.checkpoints[slot].x) {
      this.doubleBooking.checkpoints[slot] = { x, y };
      advanced = true;
    }
    if (x > this.doubleBooking.leaderCheckpoint.x) {
      this.doubleBooking.leaderCheckpoint = { x, y };
    }
    if (advanced && announce) {
      sim.message(`P${slot} checkpoint reached · Saved`, 1800);
    }
    return advanced;
  }

  doubleBookingResult(): DoubleBookingResult {
    const sim = this.host.sim;
    const db = this.doubleBooking;
    const span = Math.max(1, db.goalX - sim.level.start.x);
    const p1Pos = sim.garyForSlot(1).alive ? Math.max(db.bestX[1], sim.garyForSlot(1).x) : db.bestX[1];
    const p2Pos = sim.gary2 && sim.gary2.alive ? Math.max(db.bestX[2], sim.gary2.x) : db.bestX[2];
    const prog1 = db.winner === 1 || db.tied ? 1 : Math.max(0, Math.min(1, (p1Pos - sim.level.start.x) / span));
    const prog2 = db.winner === 2 || db.tied ? 1 : Math.max(0, Math.min(1, (p2Pos - sim.level.start.x) / span));
    return {
      winner: db.winner,
      tied: db.tied,
      goalX: db.goalX,
      timeMs: Math.round(sim.runTimeMs),
      progress: { 1: prog1, 2: prog2 },
      stats: {
        1: { ...db.stats[1] },
        2: { ...db.stats[2] },
      },
    };
  }

  private killRacer(target: Gary, cause: string, kind: DeathKind, force: boolean) {
    const sim = this.host.sim;
    const db = this.doubleBooking;
    if (sim.won || db.raceEnded) return;
    if (sim.debug.invincible && !force) return;
    if (target.state === 'dead') return;
    if (target.trap) {
      const owner = sim.hazards.find((h) => h.id === target.trap?.hazardId);
      this.host.withGary(target, () => owner?.releaseTrap?.('respawn', sim.now));
      target.clearTrap();
    }
    this.host.killerAt = target.target ? target.target.lurePoint() : null;
    const victimSlot = sim.slotForGary(target);
    const rivalSlot: PlayerSlot = victimSlot === 1 ? 2 : 1;
    const rivalAt = db.powerContacts[victimSlot][rivalSlot];
    const ownAt = db.powerContacts[victimSlot][victimSlot];
    const rivalRecent = sim.now - rivalAt < DOUBLE_BOOKING.sabotageWindowMs;
    const ownRecent = sim.now - ownAt < DOUBLE_BOOKING.sabotageWindowMs;
    const baseCause = cause.replace(/\s*\(That was you\.\)$/, '');
    let finalCause = cause;
    let sabotageBy: PlayerSlot | undefined;
    let friendlyFireBy: PlayerSlot | undefined;

    if (rivalRecent && (!ownRecent || rivalAt >= ownAt)) {
      sabotageBy = rivalSlot;
      db.stats[rivalSlot].sabotageKills++;
      finalCause = `${baseCause} (Sabotaged by P${rivalSlot}!)`;
    } else if (ownRecent || cause.endsWith('(That was you.)')) {
      friendlyFireBy = victimSlot;
      db.stats[victimSlot].friendlyFireDeaths++;
      sim.friendlyFireDeaths++;
      finalCause = `${baseCause} (Friendly fire — P${victimSlot}.)`;
    }

    target.kill(sim.now, finalCause, kind);
    db.stats[victimSlot].deaths++;
    db.devotionStreaks[victimSlot] = 0;
    sim.powers.costScaleByActor[victimSlot] = 1;
    sim.deaths++;
    db.respawnAt[victimSlot] = sim.now + GARY.respawnMs;
    db.trailingSince[victimSlot] = null;
    this.host.clearPeril(victimSlot, false);
    sim.events.push({
      type: 'death',
      cause: finalCause,
      kind,
      x: target.x,
      y: target.y,
      victimSlot,
      ...(sabotageBy ? { sabotageBy } : {}),
      ...(friendlyFireBy ? { friendlyFireBy } : {}),
    });
    if (sabotageBy) {
      sim.events.push({
        type: 'doubleBookingSabotage',
        victim: victimSlot,
        attacker: sabotageBy,
        x: target.x,
        y: target.y,
        kind,
      });
    }
  }

  /** Per-tick Double Booking race progression: checkpoints, independent respawns, rubber-band warp, and finish line. */
  onTick(now: number): void {
    const sim = this.host.sim;
    const db = this.doubleBooking;
    const g2 = sim.gary2;
    if (!g2 || db.raceEnded || sim.won) return;
    const g1 = sim.garyForSlot(1);

    // 1) Independent respawns for either dead Gary (never freezes or resets the other Gary!).
    for (const slot of [1, 2] as const) {
      const at = db.respawnAt[slot];
      if (at !== null && now >= at) {
        this.respawnDoubleBookingSlot(slot, now);
      }
    }

    // 2) Update best X and checkpoints/leaderCheckpoint as either alive Gary passes milestones.
    for (const slot of [1, 2] as const) {
      const racer = sim.garyForSlot(slot);
      if (!racer.alive) continue;
      if (racer.x > db.bestX[slot]) db.bestX[slot] = racer.x;
      for (const mx of this.doubleBookingMilestones) {
        if (racer.x >= mx) {
          if (mx > db.checkpoints[slot].x) {
            db.checkpoints[slot] = { x: mx, y: sim.terrain.heightAt(mx) - GARY.radius - 4 };
          }
          if (mx > db.leaderCheckpoint.x) {
            db.leaderCheckpoint = { x: mx, y: sim.terrain.heightAt(mx) - GARY.radius - 4 };
          }
        }
      }
    }

    // 3) Win check: first alive Gary to reach goalX wins immediately (same-tick tie resolved deterministically).
    const verdict = evaluateDoubleBookingWinner(g1.x, g2.x, db.goalX, g1.alive, g2.alive);
    if (verdict.won) {
      this.winDoubleBooking(now, verdict.winner, verdict.tied);
      return;
    }

    // 4) Left-edge rubber-band warp: if one alive Gary falls > maxSeparationPx behind the other alive Gary for >= warpGraceMs.
    for (const slot of [1, 2] as const) {
      const trailer = sim.garyForSlot(slot);
      const leader = sim.garyForSlot(slot === 1 ? 2 : 1);
      if (!trailer.alive || !leader.alive) {
        db.trailingSince[slot] = null;
        continue;
      }
      if (leader.x - trailer.x > DOUBLE_BOOKING.maxSeparationPx) {
        if (db.trailingSince[slot] === null) {
          db.trailingSince[slot] = now;
        } else if (now - db.trailingSince[slot]! >= DOUBLE_BOOKING.warpGraceMs) {
          const minX = trailer.x + 80;
          const maxX = Math.max(minX, db.goalX - 120);
          const minCatchupX = leader.x - DOUBLE_BOOKING.maxSeparationPx * 0.72;
          const preferredX =
            db.leaderCheckpoint.x > minX &&
            db.leaderCheckpoint.x <= maxX &&
            db.leaderCheckpoint.x >= minCatchupX
              ? db.leaderCheckpoint.x
              : Math.max(sim.level.start.x, leader.x - DOUBLE_BOOKING.warpFallbackBehindPx);
          const warpX = findSafeWarpX(sim.level, preferredX, minX, maxX);
          const warpY = sim.terrain.heightAt(warpX) - GARY.radius - 4;
          const fromX = trailer.x;
          const fromY = trailer.y;
          if (trailer.trap) {
            const owner = sim.hazards.find((h) => h.id === trailer.trap?.hazardId);
            this.host.withGary(trailer, () => owner?.releaseTrap?.('respawn', now));
            trailer.clearTrap();
          }
          trailer.teleportTo(warpX, warpY, now);
          trailer.grantGrace(now, DOUBLE_BOOKING.warpSafeMs);
          trailer.clearHazardMemoryAhead(warpX - 100, sim.hazards);
          db.checkpoints[slot] = { x: warpX, y: warpY };
          if (warpX > db.bestX[slot]) db.bestX[slot] = warpX;
          db.stats[slot].deaths++;
          db.stats[slot].warps++;
          sim.deaths++;
          db.trailingSince[slot] = null;
          db.powerContacts[slot][1] = -1e9;
          db.powerContacts[slot][2] = -1e9;
          sim.events.push({ type: 'doubleBookingWarp', actor: slot, fromX, fromY, toX: warpX, toY: warpY });
        }
      } else {
        db.trailingSince[slot] = null;
      }
    }
  }

  private respawnDoubleBookingSlot(slot: PlayerSlot, now: number): void {
    const sim = this.host.sim;
    const db = this.doubleBooking;
    const g = sim.garyForSlot(slot);
    db.respawnAt[slot] = null;
    const rd = slot === 2 ? sim.ragdoll2 : sim.ragdoll;
    const rest = rd ? rd.pelvis : { x: g.x, y: g.y };
    let graveX = rest.x;
    const pitSpans = [
      ...sim.level.ponds,
      ...sim.level.chasms,
      ...(sim.level.lavaPits ?? []),
      ...(sim.level.quicksands ?? []),
      ...(sim.level.audacity ? audacity.voids : []),
    ];
    for (const pit of pitSpans) {
      if (graveX > pit.x1 - 16 && graveX < pit.x2 + 16) {
        graveX = Math.abs(graveX - pit.x1) <= Math.abs(graveX - pit.x2) ? pit.x1 - 28 : pit.x2 + 28;
        break;
      }
    }
    sim.graves.push({ x: graveX, y: sim.terrain.heightAt(graveX), kind: g.deathKind });
    if (rd) {
      const p = rd.pelvis;
      sim.events.push({ type: 'poof', x: p.x, y: p.y });
      rd.destroy();
      if (slot === 2) sim.ragdoll2 = null;
      else sim.ragdoll = null;
      Matter.Composite.add(sim.world, g.body);
    }
    const ownCp = db.checkpoints[slot];
    const rival = sim.garyForSlot(slot === 1 ? 2 : 1);
    let cp =
      db.leaderCheckpoint.x > ownCp.x + DOUBLE_BOOKING.maxSeparationPx * 0.85
        ? db.leaderCheckpoint
        : ownCp;
    // If the alive rival is already far ahead of our checkpoint, respawn safely within camera span
    // so the returning racer does not eat an immediate rubber-band warp penalty right after respawning.
    if (rival.alive && rival.x - cp.x > DOUBLE_BOOKING.maxSeparationPx * 0.75) {
      const minX = Math.max(sim.level.start.x, cp.x);
      const maxX = Math.max(minX, db.goalX - 120);
      const desiredX = Math.max(minX, rival.x - DOUBLE_BOOKING.warpFallbackBehindPx);
      const safeX = findSafeWarpX(sim.level, desiredX, minX, maxX);
      cp = { x: safeX, y: sim.terrain.heightAt(safeX) - GARY.radius - 4 };
    }
    g.respawn(cp.x, cp.y, now);
    g.clearHazardMemoryAhead(cp.x - 100, sim.hazards);
    db.checkpoints[slot] = { ...cp };
    db.powerContacts[slot][1] = -1e9;
    db.powerContacts[slot][2] = -1e9;
    db.trailingSince[slot] = null;
    this.host.clearPeril(slot, true);
    sim.powers.setEnergyFor(slot, sim.powers.energyCap);
    sim.events.push({ type: 'respawn', x: cp.x, y: cp.y, actor: slot });
  }

  private winDoubleBooking(now: number, winner: PlayerSlot | null, tied: boolean): void {
    const sim = this.host.sim;
    const db = this.doubleBooking;
    if (db.raceEnded) return;
    db.raceEnded = true;
    db.winner = winner;
    db.tied = tied;
    db.endedAt = now;
    db.respawnAt[1] = null;
    db.respawnAt[2] = null;
    sim.won = true;
    sim.wonAt = now;
    this.host.summitGroundY = sim.terrain.heightAt(db.goalX);
    this.host.clearPeril(1, true);
    this.host.clearPeril(2, true);
    for (const racer of sim.garys) {
      racer.target = null;
      racer.panicking = false;
      racer.diving = false;
      if (racer.alive) {
        racer.setState('won', now);
        if (tied || sim.slotForGary(racer) === winner) {
          racer.say(racer.line(LINES.win), 1e9, 'win');
        }
      }
    }
    sim.powers.enabled = false;
    const secs = Math.round(now / 1000);
    const winGary = winner ? sim.garyForSlot(winner) : sim.garyForSlot(1);
    sim.events.push({ type: 'doubleBookingWin', winner, tied, seconds: secs, x: winGary.x, y: winGary.y });
    sim.events.push({ type: 'win', seconds: secs });
  }
}
