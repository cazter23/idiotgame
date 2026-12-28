// Production REST client for Official Sunset Sprint Leaderboards (Cloudflare Pages Functions + D1).
// Endpoint contract documented in docs/community-api.md.

import { getCommunityIdentity } from './host-bridge';
import { CommunityError } from './types';
import type {
  SprintLeaderboardBoard,
  SprintLeaderboardService,
  SprintSubmitInput,
  SprintSubmitResult,
} from './sprint-leaderboard-types';

const REQUEST_TIMEOUT_MS = 8_000;
const DEFAULT_LIMIT = 25;

function mapStatusToError(status: number, message: string): CommunityError {
  if (status === 404) return new CommunityError('not_found', message || 'Sprint leaderboard entry not found.', status);
  if (status === 401 || status === 403) return new CommunityError('unauthorized', message || 'Not authorized.', status);
  if (status === 429) return new CommunityError('rate_limited', message || 'Too many requests — slow down a beat.', status);
  if (status >= 400 && status < 500) return new CommunityError('invalid', message || 'Invalid request.', status);
  return new CommunityError('server', message || 'Sprint leaderboard server error.', status);
}

export class HttpSprintLeaderboardService implements SprintLeaderboardService {
  readonly mode = 'remote' as const;
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const identity = getCommunityIdentity();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-KGA-Device': identity.deviceId,
      ...(init.headers as Record<string, string> | undefined),
    };
    if (init.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (identity.token) {
      headers.Authorization = `Bearer ${identity.token}`;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: controller?.signal,
      });
    } catch (err) {
      if (timer) clearTimeout(timer);
      const msg = err instanceof Error && err.name === 'AbortError'
        ? 'Sprint leaderboard request timed out.'
        : 'Could not reach the Sprint leaderboard.';
      throw new CommunityError('offline', msg);
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (!res.ok) {
      let msg = res.statusText || 'Request failed.';
      try {
        const body = (await res.json()) as { error?: unknown; message?: unknown };
        if (typeof body.error === 'string' && body.error) msg = body.error;
        else if (typeof body.message === 'string' && body.message) msg = body.message;
      } catch {
        // Keep statusText fallback when response body is not JSON.
      }
      throw mapStatusToError(res.status, msg);
    }

    if (res.status === 204) return undefined as T;
    try {
      return (await res.json()) as T;
    } catch {
      throw new CommunityError('server', 'Unexpected response from Sprint leaderboard.', res.status);
    }
  }

  async getBoard(levelId: string, courseRevision: number, limit = DEFAULT_LIMIT): Promise<SprintLeaderboardBoard> {
    const params = new URLSearchParams();
    params.set('rev', String(courseRevision));
    params.set('limit', String(limit));
    const raw = await this.request<Partial<SprintLeaderboardBoard>>(
      `/sprints/${encodeURIComponent(levelId)}/leaderboard?${params.toString()}`,
    );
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
