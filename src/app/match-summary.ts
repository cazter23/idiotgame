import type { SimModeId } from '../sim/game-mode';

export interface MatchRoundResult {
  readonly round: 1 | 2;
}

export interface MatchSummaryPayload {
  readonly modeId: SimModeId;
  readonly stage: 'intermission' | 'verdict';
  readonly round1: MatchRoundResult;
  readonly round2?: MatchRoundResult;
}
