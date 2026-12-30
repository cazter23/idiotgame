import { AUDITOR_SHIFT, POWERS, TICK_MS } from './config';
import type { PlayerSlot } from './coop';
import type { Gary } from './gary';
import { nextHazardId, type Ctx, type Hazard, type NoticeSteering, type ObsessSteering } from './hazards/hazard';
import { resolveSprintSplits, type LevelDef, type Pt } from './level';
import { LINES } from './lines';
import type { GameModeDriver, ModeCapabilities, ModeHost } from './game-mode';
import { findSafeWarpX } from './safe-ground';
import type { PowerGesture, PowerKind } from './powers';

/** How far the Guardian must escort Gary in each round of The Auditor's Shift. */
export type ShiftLength = 'full' | 'quick';

/** The Auditor's three 1:1 mirrored sabotage abilities. */
export type AuditorAbilityKind = 'crosswind' | 'lure' | 'form27b';

/** Pure match configuration for one round of The Auditor's Shift (1v1 local PvP). */
export interface AuditorShiftConfig {
  guardianActor: PlayerSlot;
  auditorActor: PlayerSlot;
  shiftLength: ShiftLength;
  round: 1 | 2;
  /** Round 1 Guardian death count (set on Round 2 for HUD display and early cutoff). */
  targetDeaths?: number;
  /** True when Round 1 finished cleanly without hitting the 10-death mercy cap. */
  round1Clean?: boolean;
}

/** Per-round disruption tallies recorded for the Auditor player. */
export interface AuditorStats {
  crosswinds: number;
  lures: number;
  form27bs: number;
  budgetSpent: number;
}

/** Frozen end-of-round summary used for Shift Change intermission and the final Audit Verdict. */
export interface AuditorRoundResult {
  round: 1 | 2;
  guardianActor: PlayerSlot;
  auditorActor: PlayerSlot;
  deaths: number;
  timeMs: number;
  shrines: number;
  /** 0..1 progress from level start toward the round's goal X. */
  progress: number;
  reachedGoal: boolean;
  mercyEnded: boolean;
  earlyCutoff: boolean;
  auditorStats: AuditorStats;
}

export type AuditStamp = 'PROMOTED' | 'AUDITED OUT' | 'HUNG TRIBUNAL';

export interface AuditorMatchVerdict {
  winner: PlayerSlot | null;
  loser: PlayerSlot | null;
  hungTribunal: boolean;
  reason: 'deaths' | 'time' | 'progress' | 'tie';
  stampFor(player: PlayerSlot): AuditStamp;
}

export type AuditorRoundEndReason = 'goal' | 'mercy' | 'cutoff';

export function createAuditorStats(): AuditorStats {
  return { crosswinds: 0, lures: 0, form27bs: 0, budgetSpent: 0 };
}

export function auditorActorRole(config: AuditorShiftConfig, actor: PlayerSlot): 'guardian' | 'auditor' {
  return actor === config.auditorActor ? 'auditor' : 'guardian';
}

/** Resolve the goal X coordinate for a round: summit for Full Mountain, or the checkpoint/split closest to 42% of the climb for Quick Shift. */
export function resolveAuditorGoalX(
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
  shiftLength: ShiftLength,
): number {
  if (shiftLength !== 'quick') return level.summitX;
  const rawCheckpoints =
    level.checkpoints && level.checkpoints.length > 0
      ? level.checkpoints.map((cp) => cp.x)
      : resolveSprintSplits(level).map((split) => split.x);
  const valid = [...rawCheckpoints]
    .filter((x) => Number.isFinite(x) && x > level.start.x + 1 && x < level.summitX)
    .sort((a, b) => a - b);
  if (valid.length < 2) return level.summitX;
  const targetX = level.start.x + (level.summitX - level.start.x) * 0.42;
  let best = valid[0];
  let bestDist = Math.abs(best - targetX);
  for (const x of valid) {
    const d = Math.abs(x - targetX);
    if (d < bestDist) {
      bestDist = d;
      best = x;
    }
  }
  return best;
}

/** Build the Round 2 configuration by swapping Guardian and Auditor roles on the same mountain. */
export function swapAuditorShiftForRound2(
  round1Config: AuditorShiftConfig,
  round1Result: AuditorRoundResult,
): AuditorShiftConfig {
  return {
    guardianActor: round1Config.auditorActor,
    auditorActor: round1Config.guardianActor,
    shiftLength: round1Config.shiftLength,
    round: 2,
    targetDeaths: round1Result.deaths,
    round1Clean: round1Result.reachedGoal && !round1Result.mercyEnded,
  };
}

/**
 * Determine the final 2-round Heaven HR Audit Verdict:
 * - Fewest deaths as Guardian wins; tiebreak is fastest completion time (ms).
 * - If both Guardians hit the 10-death mercy cap, furthest progress wins (or HUNG TRIBUNAL if equal).
 */
export function evaluateAuditorMatch(r1: AuditorRoundResult, r2: AuditorRoundResult): AuditorMatchVerdict {
  const mk = (
    winner: PlayerSlot | null,
    reason: AuditorMatchVerdict['reason'],
  ): AuditorMatchVerdict => {
    const loser: PlayerSlot | null = winner === 1 ? 2 : winner === 2 ? 1 : null;
    const hungTribunal = winner === null;
    return {
      winner,
      loser,
      hungTribunal,
      reason,
      stampFor(player: PlayerSlot): AuditStamp {
        if (winner === null) return 'HUNG TRIBUNAL';
        return player === winner ? 'PROMOTED' : 'AUDITED OUT';
      },
    };
  };

  const r1Clean = r1.reachedGoal && !r1.mercyEnded && !r1.earlyCutoff;
  const r2Clean = r2.reachedGoal && !r2.mercyEnded && !r2.earlyCutoff;

  if (r1.mercyEnded && r2.mercyEnded) {
    if (Math.abs(r1.progress - r2.progress) > 1e-4) {
      return mk(r1.progress > r2.progress ? r1.guardianActor : r2.guardianActor, 'progress');
    }
    return mk(null, 'tie');
  }

  if (r1Clean && !r2Clean) return mk(r1.guardianActor, 'deaths');
  if (r2Clean && !r1Clean) return mk(r2.guardianActor, 'deaths');

  if (r1.deaths !== r2.deaths) {
    return mk(r1.deaths < r2.deaths ? r1.guardianActor : r2.guardianActor, 'deaths');
  }
  const t1 = Math.round(r1.timeMs);
  const t2 = Math.round(r2.timeMs);
  if (t1 !== t2) {
    return mk(t1 < t2 ? r1.guardianActor : r2.guardianActor, 'time');
  }
  return mk(null, 'tie');
}

/** Max Crosswind strength for a drag of `len` px (capped at 55% of Guardian Gust max strength). */
export function auditorCrosswindStrength(len: number): number {
  const cap = POWERS.gust.maxStrength * AUDITOR_SHIFT.crosswindMaxFraction;
  return Math.min(cap, len * POWERS.gust.strengthPerPx);
}

/**
 * Goofy cardboard/wooden "FREE HUGS" lure sign planted by the Auditor.
 * Attracts Gary within lure range using his normal "?" -> "!" telegraph and obsession physics,
 * lasts 5 s, and shatters early if smashed by a Guardian Sky Boulder.
 */
export class AuditorLureSign implements Hazard {
  readonly kind = 'lureSign' as const;
  readonly id = nextHazardId();
  readonly lureText = 'FREE HUGS!!';
  get lureRadius() {
    return AUDITOR_SHIFT.lureRadius;
  }
  ignoredUntil = 0;
  passed = false;
  removed = false;
  broken = false;

  readonly placedAt: number;
  expiresAt: number;
  readonly actor: PlayerSlot;

  constructor(
    private readonly ctx: Ctx,
    readonly x: number,
    readonly y: number,
    placedAt: number,
    expiresAt: number,
    actor: PlayerSlot,
  ) {
    this.placedAt = placedAt;
    this.expiresAt = expiresAt;
    this.actor = actor;
  }

  lurePoint(): Pt {
    return { x: this.x, y: this.y - 24 };
  }

  alluring(now: number): boolean {
    return !this.removed && !this.broken && now < this.expiresAt;
  }

  checkPassed(_g: Gary): void {
    // Deliberately placed sabotage sign stays alluring regardless of direction until expiry or smash.
  }

  noticeSteering(): NoticeSteering {
    return { mode: 'stop', act: 'bearArms' };
  }

  obsessSteering(): ObsessSteering {
    return { mode: 'walkTo', x: this.x, act: 'bearArms' };
  }

  obsess(_g: Gary, _now: number): boolean {
    return false;
  }

  update(now: number): void {
    if (this.removed) return;
    if (now >= this.expiresAt) {
      this.removed = true;
      this.ctx.emit({ type: 'auditorLure', x: this.x, y: this.y, kind: 'expire', actor: this.actor });
      return;
    }
    // Also shatter immediately if a falling Guardian Sky Boulder directly strikes the sign.
    const smashDist = AUDITOR_SHIFT.lureSmashRadius;
    for (const h of this.ctx.hazards) {
      if (h.removed || h.kind !== 'boulder') continue;
      const b = h as unknown as { godMade?: boolean; body?: { position: Pt }; radius?: number };
      if (!b.godMade || !b.body) continue;
      const d = Math.hypot(b.body.position.x - this.x, b.body.position.y - (this.y - 24));
      if (d <= (b.radius ?? POWERS.boulder.radius) + smashDist * 0.55) {
        this.smash();
        return;
      }
    }
  }

  shockwave(point: Pt, radius: number): void {
    if (this.removed) return;
    const d = Math.hypot(this.x - point.x, this.y - point.y);
    if (d <= radius + AUDITOR_SHIFT.lureSmashRadius) {
      this.smash();
    }
  }

  /** Universal Guardian Gust counterplay: strong gusts shatter the sign; lighter gusts cut remaining duration in half. */
  gustAt(now: number, x: number, y: number, _dx: number, _dy: number, strength: number): void {
    if (this.removed) return;
    const d = Math.hypot(this.x - x, this.y - 24 - y);
    if (d > POWERS.gust.radius + 45) return;
    if (strength >= AUDITOR_SHIFT.lureGustSmashStrength) {
      this.smash();
      return;
    }
    if (strength >= 3.0) {
      const remaining = Math.max(0, this.expiresAt - now);
      this.expiresAt = now + remaining * 0.5;
      const g = this.ctx.gary;
      if (g.target === this && g.state === 'notice') {
        g.loseInterest(now, g.line(LINES.gone.lureSign ?? LINES.goneAny), 0, 'aww');
      }
      this.ctx.emit({ type: 'auditorLure', x: this.x, y: this.y, kind: 'gust', actor: this.actor });
    }
  }

  /** Shatter early from a Guardian Sky Boulder impact or shockwave. */
  smash(): void {
    if (this.removed) return;
    this.broken = true;
    this.removed = true;
    const g = this.ctx.gary;
    if (g.target === this) {
      g.loseInterest(this.ctx.now, g.line(LINES.gone.lureSign ?? LINES.goneAny), 0, 'aww');
    }
    this.ctx.emit({ type: 'auditorLure', x: this.x, y: this.y, kind: 'smash', actor: this.actor });
  }

  /** Silently remove when replaced by a newer sign or cleared on respawn. */
  discard(): void {
    if (this.removed) return;
    this.removed = true;
    const g = this.ctx.gary;
    if (g.target === this) {
      g.target = null;
      if (g.state === 'notice' || g.state === 'obsess') g.setState('wander', this.ctx.now);
    }
  }

  reset(): void {
    this.discard();
  }
}

/** Live per-round Auditor's Shift state owned by Sim. */
export interface AuditorShiftRuntime {
  readonly config: AuditorShiftConfig;
  readonly goalX: number;
  budget: number;
  spawnGraceUntil: number;
  lastCrosswindAt: number;
  form27BCooldownUntil: number;
  form27BJammed: { kind: PowerKind; until: number } | null;
  lastGuardianPower: PowerKind | null;
  lureSign: AuditorLureSign | null;
  roundEnded: boolean;
  roundEndReason: AuditorRoundEndReason | null;
  roundEndedAt: number | null;
  mercyEnded: boolean;
  earlyCutoff: boolean;
  readonly stats: AuditorStats;
  /** Furthest Gary X coordinate reached during this round (used for mercy-cap tiebreak). */
  bestX: number;
}

export function createAuditorShiftRuntime(
  config: AuditorShiftConfig,
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
): AuditorShiftRuntime {
  return {
    config: { ...config },
    goalX: resolveAuditorGoalX(level, config.shiftLength),
    budget: Math.min(AUDITOR_SHIFT.budgetMax, AUDITOR_SHIFT.budgetStart),
    spawnGraceUntil: 0,
    lastCrosswindAt: -1e9,
    form27BCooldownUntil: 0,
    form27BJammed: null,
    lastGuardianPower: null,
    lureSign: null,
    roundEnded: false,
    roundEndReason: null,
    roundEndedAt: null,
    mercyEnded: false,
    earlyCutoff: false,
    stats: createAuditorStats(),
    bestX: level.start.x,
  };
}

export class AuditorModeDriver implements GameModeDriver {
  readonly id = 'auditor';
  readonly auditorShift: AuditorShiftConfig;
  readonly auditor: AuditorShiftRuntime;

  constructor(
    private readonly host: ModeHost,
    config: AuditorShiftConfig,
    private readonly level: LevelDef,
    readonly capabilities: Readonly<ModeCapabilities>,
  ) {
    this.auditorShift = { ...config };
    this.auditor = createAuditorShiftRuntime(config, level);
  }

  get goalX(): number { return this.auditor.goalX; }
  get isQuickShiftGoal(): boolean { return this.goalX < this.level.summitX; }
  get roundEnded(): boolean { return this.auditor.roundEnded; }
  get endedAt(): number | null { return this.auditor.roundEndedAt; }
  get guardianActor(): PlayerSlot { return this.auditorShift.guardianActor; }
  get lastGuardianPower(): PowerKind | null { return this.auditor.lastGuardianPower; }

  onStartAt(x: number): void { this.auditor.bestX = Math.max(this.auditor.bestX, x); }

  /** Cast one of the Auditor's three sabotage abilities (Crosswind, FREE HUGS Lure Sign, Form 27B). */
  castAuditor(ability: AuditorAbilityKind, gesture: PowerGesture, actor?: PlayerSlot): boolean {
    const sim = this.host.sim;
    const a = this.auditor;
    if (a.roundEnded || sim.won) return false;
    const caller: PlayerSlot = actor ?? a.config.auditorActor;
    if (caller !== a.config.auditorActor) return false;
    if (!sim.gary.alive) return false;

    const now = sim.now;
    if (now < a.spawnGraceUntil) {
      sim.events.push({ type: 'denied', auditor: true, actor: caller });
      return false;
    }

    switch (ability) {
      case 'crosswind': {
        if (gesture.kind !== 'drag') return false;
        const dx = gesture.x1 - gesture.x0;
        const dy = gesture.y1 - gesture.y0;
        const len = Math.hypot(dx, dy);
        if (len < 12 || now - a.lastCrosswindAt < AUDITOR_SHIFT.crosswindCooldownMs) return false;
        const cost = AUDITOR_SHIFT.crosswindCost;
        if (a.budget < cost) {
          sim.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        a.budget -= cost;
        a.lastCrosswindAt = now;
        a.stats.crosswinds++;
        a.stats.budgetSpent += cost;
        const strength = auditorCrosswindStrength(len);
        this.host.auditorCrosswind(gesture.x0, gesture.y0, dx / len, dy / len, strength, caller);
        return true;
      }
      case 'lure': {
        if (gesture.kind !== 'spot') return false;
        const cost = AUDITOR_SHIFT.lureCost;
        if (a.budget < cost) {
          sim.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        a.budget -= cost;
        a.stats.lures++;
        a.stats.budgetSpent += cost;
        if (a.lureSign) {
          a.lureSign.discard();
          a.lureSign = null;
        }
        const minLureX = sim.level.start.x + 24;
        const maxLureX = Math.max(minLureX, Math.min(a.goalX, sim.level.summitX) - 24);
        const safeX = findSafeWarpX(sim.level, gesture.x, minLureX, maxLureX);
        const y = sim.terrain.heightAt(safeX);
        const sign = new AuditorLureSign(this.host.hazardContext, safeX, y, now, now + AUDITOR_SHIFT.lureDurationMs, caller);
        a.lureSign = sign;
        sim.addHazard(sign);
        sim.emit({ type: 'auditorLure', x: safeX, y, kind: 'place', actor: caller });
        return true;
      }
      case 'form27b': {
        if (now < a.form27BCooldownUntil) {
          sim.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        const cost = AUDITOR_SHIFT.form27BCost;
        if (a.budget < cost) {
          sim.events.push({ type: 'denied', auditor: true, actor: caller });
          return false;
        }
        const fallbackSpot = sim.powers.loadout.find((k) => k !== 'gust') ?? 'gust';
        const targetPower: PowerKind =
          a.lastGuardianPower && sim.powers.loadout.includes(a.lastGuardianPower)
            ? a.lastGuardianPower
            : fallbackSpot;
        a.budget -= cost;
        a.stats.form27bs++;
        a.stats.budgetSpent += cost;
        const until = now + AUDITOR_SHIFT.form27BDurationMs;
        a.form27BCooldownUntil = now + AUDITOR_SHIFT.form27BCooldownMs;
        a.form27BJammed = { kind: targetPower, until };
        sim.powers.jam(targetPower, until);
        sim.emit({ type: 'auditorForm27B', power: targetPower, until, x: sim.gary.x, y: sim.gary.y, actor: caller });
        return true;
      }
    }
  }

  /** Snapshot the current Auditor's Shift round outcome for intermission and match scoring. */
  auditorRoundResult(): AuditorRoundResult {
    const sim = this.host.sim;
    const a = this.auditor;
    const span = Math.max(1, a.goalX - sim.level.start.x);
    const progress = sim.won
      ? 1
      : Math.max(0, Math.min(1, (a.bestX - sim.level.start.x) / span));
    return {
      round: a.config.round,
      guardianActor: a.config.guardianActor,
      auditorActor: a.config.auditorActor,
      deaths: sim.deaths,
      timeMs: Math.round(sim.runTimeMs),
      shrines: sim.shrines.length,
      progress,
      reachedGoal: sim.won,
      mercyEnded: a.mercyEnded,
      earlyCutoff: a.earlyCutoff,
      auditorStats: { ...a.stats },
    };
  }

  onPowerUsed(kind: PowerKind, actor: PlayerSlot): void {
    if (actor === this.auditor.config.guardianActor) this.auditor.lastGuardianPower = kind;
  }

  onPillarRise(x: number): void {
    if (this.auditor.lureSign && !this.auditor.lureSign.removed) {
      if (Math.abs(x - this.auditor.lureSign.x) <= POWERS.earth.width * 0.65 + 16) {
        this.auditor.lureSign.smash();
      }
    }
  }

  onDeathRecorded(): void {
    if (this.roundEnded) return;
    const sim = this.host.sim;
    const a = this.auditor;
    const earlyCutoff =
      a.config.round === 2 &&
      Boolean(a.config.round1Clean) &&
      a.config.targetDeaths !== undefined &&
      sim.deaths > a.config.targetDeaths;
    const mercy = sim.deaths >= AUDITOR_SHIFT.mercyDeathCap;
    if (earlyCutoff || mercy) {
      a.roundEnded = true;
      a.mercyEnded = mercy;
      a.earlyCutoff = earlyCutoff;
      a.roundEndReason = earlyCutoff ? 'cutoff' : 'mercy';
      a.roundEndedAt = sim.now;
      this.host.stopRespawning();
      sim.events.push({ type: 'auditorRoundEnd', round: a.config.round, reason: a.roundEndReason });
    }
  }

  onTick(now: number): void {
    const sim = this.host.sim;
    if (this.roundEnded || sim.won) return;
    const g = sim.garyForSlot(1);
    const quietStretch = !sim.inPeril && !g.inRespawnProtection(now) && !this.auditor.lureSign;
    const regenRate = AUDITOR_SHIFT.budgetRegenPerSec * (quietStretch ? AUDITOR_SHIFT.budgetQuietRegenMult : 1);
    this.auditor.budget = Math.min(
      AUDITOR_SHIFT.budgetMax,
      this.auditor.budget + (regenRate * TICK_MS) / 1000,
    );
    if (this.auditor.form27BJammed && now >= this.auditor.form27BJammed.until) {
      this.auditor.form27BJammed = null;
    }
    if (this.auditor.lureSign?.removed) {
      this.auditor.lureSign = null;
    }
    if (g.alive && g.x > this.auditor.bestX) {
      this.auditor.bestX = g.x;
    }
  }

  onRespawn(now: number): void {
    this.auditor.spawnGraceUntil = now + AUDITOR_SHIFT.spawnGraceMs;
    this.auditor.lureSign = null;
    this.auditor.form27BJammed = null;
  }

  onWinRecorded(now: number): void {
    if (this.roundEnded) return;
    const sim = this.host.sim;
    this.auditor.roundEnded = true;
    this.auditor.roundEndReason = 'goal';
    this.auditor.roundEndedAt = now;
    this.auditor.bestX = Math.max(this.auditor.bestX, this.auditor.goalX);
    sim.events.push({ type: 'auditorRoundEnd', round: this.auditor.config.round, reason: 'goal' });
  }
}
