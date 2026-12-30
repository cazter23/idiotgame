import { FRIEND_MODE, TICK_MS } from './config';
import type { GameModeDriver, ModeCapabilities, ModeHost } from './game-mode';
import type { Gary } from './gary';
import { LINES } from './lines';
import type { PowerKind } from './powers';
import { resolveAuditorGoalX, type ShiftLength } from './auditor-shift';
import type { PlayerSlot } from './coop';
import type { LevelDef } from './level';

/** Live player-controlled sabotage input for Playable Gary (pure data, zero DOM). */
export interface FriendInputState {
  /** Horizontal steering: -1 brake/reverse, 0 natural uphill bias, +1 forward sprint. */
  moveX: -1 | 0 | 1;
  /** Edge-triggered jump request (consumed on the next sim tick). */
  jumpPressed: boolean;
  /** Edge-triggered Ragdoll Dive / Hug Lunge request (consumed on the next sim tick). */
  divePressed: boolean;
}

/** Pure match configuration for one round of Keep Your Friend Alive (1v1 local PvP). */
export interface FriendModeConfig {
  guardianActor: PlayerSlot;
  garyActor: PlayerSlot;
  shiftLength: ShiftLength;
  round: 1 | 2;
  /** Round 1 Guardian death count (set on Round 2 for HUD display and early cutoff). */
  targetDeaths?: number;
  /** True when Round 1 finished cleanly without hitting the 10-death mercy cap. */
  round1Clean?: boolean;
}

/** Per-round sabotage tallies recorded for the Playable Gary player. */
export interface FriendSabotageStats {
  jumps: number;
  dives: number;
  sunPulls: number;
}

/** Frozen end-of-round summary used for Shift Change intermission and the final verdict. */
export interface FriendRoundResult {
  round: 1 | 2;
  guardianActor: PlayerSlot;
  garyActor: PlayerSlot;
  deaths: number;
  timeMs: number;
  shrines: number;
  /** 0..1 progress from level start toward the round's goal X. */
  progress: number;
  reachedGoal: boolean;
  mercyEnded: boolean;
  earlyCutoff: boolean;
  garyStats: FriendSabotageStats;
}

export type FriendStamp = 'PROMOTED' | 'FIRED' | 'MUTUALLY DOOMED';

export interface FriendMatchVerdict {
  winner: PlayerSlot | null;
  loser: PlayerSlot | null;
  tied: boolean;
  reason: 'deaths' | 'time' | 'progress' | 'tie';
  stampFor(player: PlayerSlot): FriendStamp;
}

export type FriendRoundEndReason = 'goal' | 'mercy' | 'cutoff';

export function createFriendStats(): FriendSabotageStats {
  return { jumps: 0, dives: 0, sunPulls: 0 };
}

export function friendActorRole(config: FriendModeConfig, actor: PlayerSlot): 'guardian' | 'gary' {
  return actor === config.garyActor ? 'gary' : 'guardian';
}

/** Reuse the shared Quick Shift 2-checkpoint goal calculation. */
export function resolveFriendGoalX(
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
  shiftLength: ShiftLength,
): number {
  return resolveAuditorGoalX(level, shiftLength);
}

/** Build the Round 2 configuration by swapping Guardian and Playable Gary roles on the same mountain. */
export function swapFriendModeForRound2(
  round1Config: FriendModeConfig,
  round1Result: FriendRoundResult,
): FriendModeConfig {
  return {
    guardianActor: round1Config.garyActor,
    garyActor: round1Config.guardianActor,
    shiftLength: round1Config.shiftLength,
    round: 2,
    targetDeaths: round1Result.deaths,
    round1Clean: round1Result.reachedGoal && !round1Result.mercyEnded,
  };
}

/**
 * Determine the final 2-round Keep Your Friend Alive verdict:
 * - Fewest deaths as Guardian wins; tiebreak is fastest completion time (ms).
 * - If both Guardians hit the 10-death mercy cap, furthest progress wins (or MUTUALLY DOOMED if equal).
 */
export function evaluateFriendMatch(r1: FriendRoundResult, r2: FriendRoundResult): FriendMatchVerdict {
  const mk = (
    winner: PlayerSlot | null,
    reason: FriendMatchVerdict['reason'],
  ): FriendMatchVerdict => {
    const loser: PlayerSlot | null = winner === 1 ? 2 : winner === 2 ? 1 : null;
    const tied = winner === null;
    return {
      winner,
      loser,
      tied,
      reason,
      stampFor(player: PlayerSlot): FriendStamp {
        if (winner === null) return 'MUTUALLY DOOMED';
        return player === winner ? 'PROMOTED' : 'FIRED';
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

/** Live per-round Keep Your Friend Alive state owned by Sim. */
export interface FriendModeRuntime {
  readonly config: FriendModeConfig;
  readonly goalX: number;
  input: FriendInputState;
  /** Furthest X reached since the last stall reset (used for anti-stall Sun Pull). */
  stallWatermarkX: number;
  /** Accumulated ms without advancing past `stallWatermarkX + sunPullAdvancePx`. */
  stallMs: number;
  roundEnded: boolean;
  roundEndReason: FriendRoundEndReason | null;
  roundEndedAt: number | null;
  mercyEnded: boolean;
  earlyCutoff: boolean;
  readonly stats: FriendSabotageStats;
  /** Furthest Gary X coordinate reached during this round (used for mercy-cap tiebreak). */
  bestX: number;
}

export function createFriendModeRuntime(
  config: FriendModeConfig,
  level: Pick<LevelDef, 'start' | 'summitX' | 'checkpoints' | 'sprint' | 'signs'>,
): FriendModeRuntime {
  return {
    config: { ...config },
    goalX: resolveFriendGoalX(level, config.shiftLength),
    input: { moveX: 0, jumpPressed: false, divePressed: false },
    stallWatermarkX: level.start.x,
    stallMs: 0,
    roundEnded: false,
    roundEndReason: null,
    roundEndedAt: null,
    mercyEnded: false,
    earlyCutoff: false,
    stats: createFriendStats(),
    bestX: level.start.x,
  };
}

export class FriendModeDriver implements GameModeDriver {
  readonly id = 'friend';
  readonly friendMode: FriendModeConfig;
  readonly friend: FriendModeRuntime;
  private readonly control: NonNullable<Parameters<Gary['update']>[3]>;
  private controlActive = false;
  private lastFriendInterceptAt = -1e9;

  constructor(
    private readonly host: ModeHost,
    config: FriendModeConfig,
    private readonly level: LevelDef,
    readonly capabilities: Readonly<ModeCapabilities>,
  ) {
    this.friendMode = { ...config };
    this.friend = createFriendModeRuntime(config, level);
    this.control = { input: this.friend.input, actor: config.garyActor, stats: this.friend.stats };
  }

  get goalX(): number { return this.friend.goalX; }
  get isQuickShiftGoal(): boolean { return this.goalX < this.level.summitX; }
  get roundEnded(): boolean { return this.friend.roundEnded; }
  get endedAt(): number | null { return this.friend.roundEndedAt; }
  get guardianActor(): PlayerSlot { return this.friendMode.guardianActor; }

  onStartAt(x: number): void {
    this.host.sim.garyForSlot(1).clearRespawnPause();
    this.friend.bestX = Math.max(this.friend.bestX, x);
    this.friend.stallWatermarkX = x;
    this.friend.stallMs = 0;
  }

  /** Update Playable Gary's sabotage input for Keep Your Friend Alive (pure data; edge triggers latch until ticked). */
  setFriendInput(input: Partial<FriendInputState>): void {
    const f = this.friend;
    if (input.moveX !== undefined) f.input.moveX = input.moveX;
    if (input.jumpPressed) f.input.jumpPressed = true;
    if (input.divePressed) f.input.divePressed = true;
  }

  /** Reset Playable Gary's held & edge inputs cleanly (e.g., on pause, blur, or mode exit). */
  clearFriendInput(): void {
    const f = this.friend;
    f.input.moveX = 0;
    f.input.jumpPressed = false;
    f.input.divePressed = false;
  }

  /** Snapshot the current Keep Your Friend Alive round outcome for Shift Change and match scoring. */
  friendRoundResult(): FriendRoundResult {
    const sim = this.host.sim;
    const f = this.friend;
    const span = Math.max(1, f.goalX - sim.level.start.x);
    const progress = sim.won
      ? 1
      : Math.max(0, Math.min(1, (f.bestX - sim.level.start.x) / span));
    return {
      round: f.config.round,
      guardianActor: f.config.guardianActor,
      garyActor: f.config.garyActor,
      deaths: sim.deaths,
      timeMs: Math.round(sim.runTimeMs),
      shrines: sim.shrines.length,
      progress,
      reachedGoal: sim.won,
      mercyEnded: f.mercyEnded,
      earlyCutoff: f.earlyCutoff,
      garyStats: { ...f.stats },
    };
  }

  onPowerContact(slot: PlayerSlot, now: number, target: Gary, kind?: PowerKind): void {
    const sim = this.host.sim;
    if (!this.friend.roundEnded && !sim.won && slot === this.friend.config.guardianActor && kind !== 'boulder') {
      const g = target;
      const isDiving = now < g.diveUntil || g.diving;
      let hazardNear = g.drown > 0.1 || g.quicksandSink > 0.1 || g.solarHeat > 0.15;
      if (!isDiving && !hazardNear) {
        for (const h of sim.hazards) {
          if (h.removed) continue;
          const lp = h.lurePoint();
          const dist = Math.hypot(lp.x - g.x, lp.y - g.y);
          if (h.threatens) {
            if (dist <= 180 && h.threatens(g)) {
              hazardNear = true;
              break;
            }
          } else if (
            dist <= 120 &&
            (h.kind === 'pond' ||
              h.kind === 'chasm' ||
              h.kind === 'lava' ||
              h.kind === 'quicksand' ||
              h.kind === 'sunFlare' ||
              h.kind === 'solarPrism')
          ) {
            hazardNear = true;
            break;
          }
        }
      }
      if (isDiving || hazardNear) {
        if (this.host.peril.since === null) this.host.peril.since = now;
        this.host.peril.last = now;
        this.host.peril.helped = true;
        this.host.peril.helper = kind ?? this.host.lastPowerKind;
        this.host.peril.helperActor = slot;
        if (now - this.lastFriendInterceptAt >= FRIEND_MODE.interceptCooldownMs) {
          this.lastFriendInterceptAt = now;
          const refund = sim.powers.refund(FRIEND_MODE.interceptRefund, slot);
          sim.events.push({ type: 'friendIntercept', x: g.x, y: g.y, refund, actor: slot });
          sim.message(refund > 0 ? `INTERCEPTED! +${refund} Faith` : 'INTERCEPTED!', 2000);
        }
      }
    }
  }

  onPreGaryUpdate(): void {
    this.controlActive = !this.roundEnded && !this.host.sim.won;
    this.control.input = this.friend.input;
    this.control.actor = this.friend.config.garyActor;
    this.control.stats = this.friend.stats;
  }

  getGaryControl(racer: Gary): Parameters<Gary['update']>[3] {
    return this.controlActive && racer === this.host.sim.garyForSlot(1) ? this.control : undefined;
  }

  onPostGaryUpdate(): void {
    // Ensure edge-triggered buttons never linger across dead/trapped ticks.
    this.friend.input.jumpPressed = false;
    this.friend.input.divePressed = false;
  }

  onDeathRecorded(): void {
    if (this.roundEnded) return;
    const sim = this.host.sim;
    const f = this.friend;
    const earlyCutoff =
      f.config.round === 2 &&
      Boolean(f.config.round1Clean) &&
      f.config.targetDeaths !== undefined &&
      sim.deaths > f.config.targetDeaths;
    const mercy = sim.deaths >= FRIEND_MODE.mercyDeathCap;
    if (earlyCutoff || mercy) {
      f.roundEnded = true;
      f.mercyEnded = mercy;
      f.earlyCutoff = earlyCutoff;
      f.roundEndReason = earlyCutoff ? 'cutoff' : 'mercy';
      f.roundEndedAt = sim.now;
      this.host.stopRespawning();
      sim.events.push({ type: 'friendRoundEnd', round: f.config.round, reason: f.roundEndReason });
    }
  }

  onTick(now: number): void {
    const sim = this.host.sim;
    if (this.roundEnded || sim.won) return;
    const g = sim.garyForSlot(1);
    const f = this.friend;
    if (g.alive) {
      if (g.x > f.bestX) f.bestX = g.x;
      if (g.x > f.stallWatermarkX + FRIEND_MODE.sunPullAdvancePx) {
        f.stallWatermarkX = g.x;
        f.stallMs = 0;
      } else if (now >= g.sunPullUntil && g.state !== 'pray' && g.trap === null) {
        f.stallMs += f.input.moveX === -1 ? TICK_MS * FRIEND_MODE.sunPullReverseRate : TICK_MS;
        if (f.stallMs >= FRIEND_MODE.sunPullDelayMs) {
          f.stallMs = 0;
          f.stallWatermarkX = g.x;
          g.sunPullUntil = now + FRIEND_MODE.sunPullDurationMs;
          f.stats.sunPulls++;
          g.say(g.line(LINES.sunPull), 1500, 'lure');
          sim.emit({ type: 'sunPull', x: g.x, y: g.y, actor: f.config.garyActor });
        }
      }
    }
  }

  onRespawn(): void {
    this.friend.stallWatermarkX = this.host.sim.checkpoint.x;
    this.friend.stallMs = 0;
    this.friend.input.jumpPressed = false;
    this.friend.input.divePressed = false;
  }

  onWinRecorded(now: number): void {
    if (this.roundEnded) return;
    const sim = this.host.sim;
    this.friend.roundEnded = true;
    this.friend.roundEndReason = 'goal';
    this.friend.roundEndedAt = now;
    this.friend.bestX = Math.max(this.friend.bestX, this.friend.goalX);
    sim.events.push({ type: 'friendRoundEnd', round: this.friend.config.round, reason: 'goal' });
  }
}
