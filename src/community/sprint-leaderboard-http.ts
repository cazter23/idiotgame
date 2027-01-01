// Production REST client for Official Sunset Sprint Leaderboards (Cloudflare Pages Functions + D1).
// Endpoint contract documented in docs/community-api.md.

import { getCommunityIdentity } from './host-bridge';
import { requestCommunityJson, type CommunityHttpMessages } from './http-client';
import { CommunityError } from './types';
import type {
  SprintLeaderboardBoard,
  SprintLeaderboardService,
  SprintSubmitInput,
  SprintSubmitResult,
} from './sprint-leaderboard-types';

const DEFAULT_LIMIT = 25;

const MESSAGES: CommunityHttpMessages = {
  timeout: 'Sprint leaderboard request timed out.',
  offline: 'Could not reach the Sprint leaderboard.',
  unexpectedResponse: 'Unexpected response from Sprint leaderboard.',
  notFound: 'Sprint leaderboard entry not found.',
  unauthorized: 'Not authorized.',
  rateLimited: 'Too many requests — slow down a beat.',
  invalid: 'Invalid request.',
  server: 'Sprint leaderboard server error.',
};

export class HttpSprintLeaderboardService implements SprintLeaderboardService {
  readonly mode = 'remote' as const;
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return requestCommunityJson<T>(this.baseUrl, path, init, { messages: MESSAGES });
  }

  async getBoard(levelId: string, courseRevision: number, limit = DEFAULT_LIMIT): Promise<SprintLeaderboardBoard> {
    const params = new URLSearchParams();
    params.set('rev', String(courseRevision));
    params.set('limit', String(limit));
    const raw = await this.request<Partial<SprintLeaderboardBoard>>(
      `/sprints/${encodeURIComponent(levelId)}/leaderboard?${params.toString()}`,
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new CommunityError('server', MESSAGES.unexpectedResponse);
    }
    const entries = Array.isArray(raw.entries) ? raw.entries : [];
    return {
      levelId: typeof raw.levelId === 'string' ? raw.levelId : levelId,
      courseRevision: typeof raw.courseRevision === 'number' ? raw.courseRevision : courseRevision,
      mode: 'remote',
      entries,
      myEntry: raw.myEntry ?? null,
      totalEntries: typeof raw.totalEntries === 'number' ? raw.totalEntries : entries.length,
    };
  }

  async submitRun(input: SprintSubmitInput): Promise<SprintSubmitResult> {
    const identity = getCommunityIdentity();
    const raw = await this.request<Partial<SprintSubmitResult>>(
      `/sprints/${encodeURIComponent(input.levelId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({
          courseRevision: input.courseRevision,
          timeMs: Math.round(input.timeMs),
          loadout: [...input.loadout],
          handle: input.handle ?? identity.handle,
          replay: input.replay ?? null,
        }),
      },
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new CommunityError('server', MESSAGES.unexpectedResponse);
    }
    return {
      accepted: raw.accepted !== false,
      newPersonalBest: Boolean(raw.newPersonalBest),
      rank: typeof raw.rank === 'number' ? raw.rank : null,
      totalEntries: typeof raw.totalEntries === 'number' ? raw.totalEntries : 0,
      previousBestMs: typeof raw.previousBestMs === 'number' ? raw.previousBestMs : null,
      mode: 'remote',
    };
  }
}
