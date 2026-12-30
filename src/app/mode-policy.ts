import { swapAuditorShiftForRound2, type AuditorRoundResult } from '../sim/auditor-shift';
import type { PlayerSlot } from '../sim/coop';
import { swapFriendModeForRound2, type FriendRoundResult } from '../sim/friend-mode';
import { GAME_MODES, MODE_CAPABILITIES, type ModeCapabilities, type SimModeId } from '../sim/game-mode';
import type { GameMode } from '../sim/level';
import type { Sim, SimEvent, SimOptions } from '../sim/sim';
import type { CoopLaunchSetup } from '../ui/coop-input';
import type { ClimbSessionPause } from './climb-session-types';
import type { MatchRoundResult } from './match-summary';

export type { MatchRoundResult } from './match-summary';

export interface ModeContext {
  readonly isCustom?: boolean;
  readonly isPlaytesting?: boolean;
}

type ModeRun = Pick<Sim, 'modeCapabilities'>;

export function isSoloRecordAllowed(run: ModeRun, ctx: ModeContext = {}): boolean {
  return run.modeCapabilities.allowsSoloRecords && !ctx.isCustom && !ctx.isPlaytesting;
}

export function isCareerProgressionAllowed(run: ModeRun, ctx: ModeContext = {}): boolean {
  return run.modeCapabilities.allowsCareerProgression && !ctx.isCustom && !ctx.isPlaytesting;
}

export function isStoryCinematicAllowed(run: ModeRun, ctx: ModeContext = {}): boolean {
  return run.modeCapabilities.allowsStoryCinematics && !ctx.isCustom && !ctx.isPlaytesting;
}

export function shouldUseFastSummary(sim: Sim): boolean {
  return sim.modeCapabilities.summaryDelayMs !== null &&
    (!sim.modeCapabilities.allowsSummitClimax || sim.isQuickShiftGoal || (!sim.won && sim.modeDriver.roundEnded === true));
}

export function summaryPhotoSlot(sim: Sim): PlayerSlot {
  return modePolicy(sim.modeId)?.summaryPhotoSlot?.(sim) ?? 1;
}

type MatchPause = Pick<ClimbSessionPause, 'recordClimb' | 'showMatchSummary' | 'showAuditorIntermission' |
  'showAuditorVerdict' | 'showFriendIntermission' | 'showFriendVerdict'>;

export interface MatchRounds {
  round1Result: MatchRoundResult | null;
  round2Result: MatchRoundResult | null;
  toSimOptions(): SimOptions;
  resetToRound1(): void;
  advanceToRound2(): boolean;
  handleSimEvents(events: readonly SimEvent[], sim: Sim, pause: MatchPause): 'goal' | 'early' | undefined;
}

export interface ModePolicy {
  readonly id: SimModeId;
  fromLaunch?(setup: CoopLaunchSetup): SimOptions | undefined;
  createMatch?(options: SimOptions): MatchRounds | undefined;
  onSimEvents?(events: readonly SimEvent[], sim: Sim, pause: MatchPause, isPlaytesting: boolean): boolean;
  summaryPhotoSlot?(sim: Sim): PlayerSlot;
}

/** Shared round state and summary delivery for two-round modes. */
export function createMatchRounds<Config extends MatchRoundResult, Result extends MatchRoundResult>(
  modeId: SimModeId,
  initial: Config,
  options: (config: Config) => SimOptions,
  swap: (config: Config, first: Result) => Config,
  readEnd: (events: readonly SimEvent[], sim: Sim) => { reason: string; result: Result | null } | undefined,
  showIntermission?: (pause: MatchPause, sim: Sim, first: Result) => void,
  showVerdict?: (pause: MatchPause, sim: Sim, first: Result, second: Result) => void,
): MatchRounds {
  let active = initial;
  const first = { ...initial };
  return {
    round1Result: null,
    round2Result: null,
    toSimOptions: () => options(active),
    resetToRound1() {
      active = { ...first, round: 1 };
      this.round1Result = this.round2Result = null;
    },
    advanceToRound2() {
      if (!this.round1Result) return false;
      active = swap(first, this.round1Result as Result);
      this.round2Result = null;
      return true;
    },
    handleSimEvents(events, sim, pause) {
      const end = readEnd(events, sim);
      if (!end) return;
      const result = end.result;
      if (result?.round === 1) {
        this.round1Result = result;
        this.round2Result = null;
        if (pause.showMatchSummary) pause.showMatchSummary(sim, { modeId, stage: 'intermission', round1: result });
        else showIntermission?.(pause, sim, result);
      } else if (result) {
        this.round2Result = result;
        const round1 = this.round1Result;
        if (round1 && pause.showMatchSummary) {
          pause.showMatchSummary(sim, { modeId, stage: 'verdict', round1, round2: result });
        } else if (round1) {
          showVerdict?.(pause, sim, round1 as Result, result);
        }
      }
      return end.reason === 'goal' ? 'goal' : 'early';
    },
  };
}

// Lobby payload precedence is preserved independently of direct Sim options.
const policies = new Map<SimModeId, ModePolicy>();
for (const policy of [
  {
    id: 'auditor',
    fromLaunch: ({ auditorShift }) => auditorShift ? { auditorShift: { ...auditorShift, round: 1 } } : undefined,
    createMatch: ({ auditorShift }) => auditorShift && createMatchRounds(
      'auditor',
      auditorShift,
      (config) => ({ auditorShift: config }),
      swapAuditorShiftForRound2,
      (events, sim) => {
        const end = events.find((event) => event.type === 'auditorRoundEnd');
        if (end && sim.auditor) return { reason: end.reason, result: sim.auditorRoundResult() };
      },
      (pause, sim, result) => pause.showAuditorIntermission?.(sim, result),
      (pause, sim, first, second) => pause.showAuditorVerdict?.(sim, first, second),
    ),
  },
  {
    id: 'friend',
    fromLaunch: ({ friendMode }) => friendMode ? { friendMode: { ...friendMode, round: 1 } } : undefined,
    createMatch: ({ friendMode }) => friendMode && createMatchRounds(
      'friend',
      friendMode,
      (config) => ({ friendMode: config }),
      swapFriendModeForRound2,
      (events, sim) => {
        const end = events.find((event) => event.type === 'friendRoundEnd');
        if (end && sim.friend) return { reason: end.reason, result: sim.friendRoundResult() };
      },
      (pause, sim, result) => pause.showFriendIntermission?.(sim, result),
      (pause, sim, first, second) => pause.showFriendVerdict?.(sim, first, second),
    ),
  },
  {
    id: 'doubleBooking',
    fromLaunch: ({ doubleBooking }) => doubleBooking ? { doubleBooking: { ...doubleBooking } } : undefined,
    onSimEvents: (events, _sim, pause, isPlaytesting) => {
      if (!events.some((event) => event.type === 'doubleBookingWin' || (!isPlaytesting && event.type === 'win'))) return false;
      pause.recordClimb(false);
      return true;
    },
    summaryPhotoSlot: (sim) => sim.doubleBooking?.winner ?? 1,
  },
  {
    id: 'coop',
    fromLaunch: ({ coop }) => coop ? { coop } : undefined,
  },
] satisfies ModePolicy[]) policies.set(policy.id, policy);

export function registerModePolicy(policy: ModePolicy): () => void {
  if (policies.has(policy.id)) throw new Error(`Mode policy already registered: ${policy.id}`);
  policies.set(policy.id, policy);
  return () => { if (policies.get(policy.id) === policy) policies.delete(policy.id); };
}

function modePolicy(id: SimModeId): ModePolicy | undefined { return policies.get(id); }

export class MatchController {
  private launchId?: SimModeId;
  private options: SimOptions = {};
  private rounds?: MatchRounds;
  private roundEndAt: number | null = null;
  private roundEndDelay = 0;

  configureFromLaunch(setup?: CoopLaunchSetup): void {
    this.clear();
    if (!setup) return;
    if (setup.modeId !== undefined) {
      this.launchId = setup.modeId;
      this.options = { ...modePolicy(setup.modeId)?.fromLaunch?.(setup), modeId: setup.modeId };
      this.rounds = modePolicy(setup.modeId)?.createMatch?.(this.options);
      return;
    }
    for (const policy of policies.values()) {
      const options = policy.fromLaunch?.(setup);
      if (!options) continue;
      this.launchId = policy.id;
      this.options = options;
      this.rounds = policy.createMatch?.(options);
      return;
    }
  }

  clear(): void {
    this.launchId = undefined;
    this.options = {};
    this.rounds = undefined;
    this.clearRoundEnd();
  }

  capabilities(fallback: GameMode): Readonly<ModeCapabilities> {
    return GAME_MODES.get(this.launchId ?? fallback)?.capabilities ?? MODE_CAPABILITIES[fallback];
  }

  toSimOptions(): SimOptions {
    return this.rounds ? { ...this.options, ...this.rounds.toSimOptions() } : this.options;
  }

  resetToRound1(): void { this.rounds?.resetToRound1(); }

  hasPendingRound2(): boolean { return Boolean(this.rounds?.round1Result); }

  advanceToRound2(): boolean {
    if (!this.rounds?.advanceToRound2()) return false;
    this.clearRoundEnd();
    return true;
  }

  handleSimEvents(events: readonly SimEvent[], sim: Sim, pause: MatchPause, isPlaytesting = false): boolean {
    if (sim.modeCapabilities.twoRoundMatch) {
      const end = this.rounds?.handleSimEvents(events, sim, pause);
      if (end === 'early') {
        this.roundEndAt = sim.now;
        this.roundEndDelay = sim.modeCapabilities.summaryDelayMs ?? 0;
      }
      return !isPlaytesting && events.some((event) => event.type === 'win');
    }
    return modePolicy(sim.modeId)?.onSimEvents?.(events, sim, pause, isPlaytesting) ?? false;
  }

  clearRoundEnd(): void { this.roundEndAt = null; }

  isRoundEndReadyForSummary(simNow: number): boolean {
    return this.roundEndAt !== null && simNow - this.roundEndAt >= this.roundEndDelay;
  }

  // Compatibility access for callers that drive the two built-in rounds directly.
  auditorResult(round: 1 | 2): AuditorRoundResult | null {
    const result = this.result(round);
    return this.launchId === 'auditor' ? result as AuditorRoundResult | null : null;
  }

  friendResult(round: 1 | 2): FriendRoundResult | null {
    const result = this.result(round);
    return this.launchId === 'friend' ? result as FriendRoundResult | null : null;
  }

  setRound1Result(mode: SimModeId, result: MatchRoundResult | null): void {
    if (this.launchId === mode && this.rounds) this.rounds.round1Result = result;
  }

  private result(round: 1 | 2): MatchRoundResult | null {
    return (round === 1 ? this.rounds?.round1Result : this.rounds?.round2Result) ?? null;
  }
}
