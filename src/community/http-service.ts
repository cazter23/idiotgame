// Production REST client targeting Cloudflare Pages Functions + D1.
// Endpoint contract documented in docs/community-api.md.

import { getCommunityIdentity } from './host-bridge';
import {
  CommunityError,
  normalizeCourseId,
  type CommunityCourseDetail,
  type CommunityService,
  type CourseClearInput,
  type CourseClearResult,
  type CourseListPage,
  type CourseListQuery,
  type PublishCourseInput,
  type ReportReason,
} from './types';

const REQUEST_TIMEOUT_MS = 8_000;

function mapStatusToError(status: number, message: string): CommunityError {
  if (status === 404) return new CommunityError('not_found', message || 'Course not found.', status);
  if (status === 401 || status === 403) return new CommunityError('unauthorized', message || 'Not authorized.', status);
  if (status === 429) return new CommunityError('rate_limited', message || 'Too many requests — slow down a beat.', status);
  if (status >= 400 && status < 500) return new CommunityError('invalid', message || 'Invalid request.', status);
  return new CommunityError('server', message || 'Community server error.', status);
}

export class HttpCommunityService implements CommunityService {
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
        ? 'Community Board request timed out.'
        : 'Could not reach the Community Board.';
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
      throw new CommunityError('server', 'Unexpected response from Community Board.', res.status);
    }
  }

  listCourses(query: CourseListQuery): Promise<CourseListPage> {
    const params = new URLSearchParams();
    params.set('tab', query.tab);
    if (query.q && query.q.trim()) params.set('q', query.q.trim());
    if (query.theme && query.theme !== 'all') params.set('theme', query.theme);
    if (query.difficulty && query.difficulty !== 'all') params.set('difficulty', query.difficulty);
    if (query.cursor) params.set('cursor', query.cursor);
    if (query.limit) params.set('limit', String(query.limit));
    return this.request<CourseListPage>(`/levels?${params.toString()}`);
  }

  getCourse(idOrCode: string): Promise<CommunityCourseDetail> {
    const clean = normalizeCourseId(idOrCode) || idOrCode.trim();
    return this.request<CommunityCourseDetail>(`/levels/${encodeURIComponent(clean)}`);
  }

  publishCourse(input: PublishCourseInput): Promise<CommunityCourseDetail> {
    return this.request<CommunityCourseDetail>('/levels', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  deleteCourse(id: string): Promise<void> {
    return this.request<void>(`/levels/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  recordAttempt(id: string): Promise<void> {
    return this.request<void>(`/levels/${encodeURIComponent(id)}/attempt`, {
      method: 'POST',
    });
  }

  recordClear(id: string, result: CourseClearInput): Promise<CourseClearResult> {
    return this.request<CourseClearResult>(`/levels/${encodeURIComponent(id)}/clear`, {
      method: 'POST',
      body: JSON.stringify({
        timeMs: Math.round(result.timeMs),
        deaths: Math.max(0, Math.round(result.deaths)),
        loadout: [...result.loadout],
      }),
    });
  }

  toggleLike(id: string): Promise<{ liked: boolean; likes: number }> {
    return this.request<{ liked: boolean; likes: number }>(`/levels/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
  }

  reportCourse(id: string, reason: ReportReason, note?: string): Promise<void> {
    return this.request<void>(`/levels/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason, note }),
    });
  }
}
