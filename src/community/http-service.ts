// Production REST client targeting Cloudflare Pages Functions + D1.
// Endpoint contract documented in docs/community-api.md.

import { requestCommunityJson, type CommunityHttpMessages } from './http-client';
import {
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

const MESSAGES: CommunityHttpMessages = {
  timeout: 'Community Board request timed out.',
  offline: 'Could not reach the Community Board.',
  unexpectedResponse: 'Unexpected response from Community Board.',
  notFound: 'Course not found.',
  unauthorized: 'Not authorized.',
  rateLimited: 'Too many requests — slow down a beat.',
  invalid: 'Invalid request.',
  server: 'Community server error.',
};

export class HttpCommunityService implements CommunityService {
  readonly mode = 'remote' as const;
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return requestCommunityJson<T>(this.baseUrl, path, init, { messages: MESSAGES });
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
