// Shared client-side contract for Official Sunset Sprint Leaderboards.
// Both LocalSprintLeaderboardService (localStorage) and HttpSprintLeaderboardService
// (Cloudflare Pages Functions + D1) implement this contract so UI code stays backend-agnostic.

import type { PowerKind } from '../sim/powers';
import type { SprintReplayPayload } from '../sim/sprint-replay';
import type { SprintMedal } from '../ui/run-records';

export interface SprintLeaderboardEntry {
  rank: number;
  handle: string;
  actorId: string;
  timeMs: number;
  loadout: PowerKind[];
  medal: SprintMedal | null;
  achievedAt: number;
  isBenchmark?: boolean;
  isMine?: boolean;
  verified?: boolean;
}

export interface SprintLeaderboardBoard {
  levelId: string;
  courseRevision: number;
  mode: 'local' | 'remote';
  entries: SprintLeaderboardEntry[];
  myEntry: SprintLeaderboardEntry | null;
  totalEntries: number;
}

export interface SprintSubmitInput {
  levelId: string;
  courseRevision: number;
  timeMs: number;
  loadout: PowerKind[];
  handle?: string;
  replay?: SprintReplayPayload | null;
}

export interface SprintSubmitResult {
  accepted: boolean;
  newPersonalBest: boolean;
  rank: number | null;
  totalEntries: number;
  previousBestMs: number | null;
  mode: 'local' | 'remote';
}

export interface SprintLeaderboardService {
  readonly mode: 'local' | 'remote';
  getBoard(levelId: string, courseRevision: number, limit?: number): Promise<SprintLeaderboardBoard>;
  submitRun(input: SprintSubmitInput): Promise<SprintSubmitResult>;
}
