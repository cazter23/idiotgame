// Shared client-side contract for Keep Gary Alive's Geometry Dash-style Community Levels.
// Both LocalCommunityService (localStorage sandbox) and HttpCommunityService (Cloudflare Pages + D1)
// implement this contract so the UI never knows or cares which backend is active.

import type { LevelVisualTheme } from '../sim/level';
import type { PowerKind } from '../sim/powers';

/** Bump when sim physics or hazard timing changes enough to affect uploaded course clears. */
export const COMMUNITY_PHYSICS_VERSION = 1;
/** Matches the latest CustomLevelDoc codec emitted by src/sim/custom-codec.ts. */
export const COMMUNITY_CODEC_VERSION = 2;

export const COMMUNITY_LIMITS = {
  maxTitleLength: 42,
  maxHandleLength: 24,
  maxDescriptionLength: 140,
  maxReportNoteLength: 240,
  maxPageSize: 40,
  defaultPageSize: 12,
} as const;

export type CourseDifficulty = 'unrated' | 'breezy' | 'dicey' | 'brutal' | 'nightmare';
export type CourseSortTab = 'featured' | 'trending' | 'top' | 'recent' | 'mine';
export type ReportReason = 'impossible' | 'offensive' | 'broken' | 'spam';

export interface CourseLeaderboardEntry {
  rank: number;
  handle: string;
  timeMs: number;
  deaths: number;
  achievedAt: number;
}

export interface CommunityCourseSummary {
  id: string;
  shortCode: string;
  title: string;
  author: string;
  authorId: string;
  description: string;
  theme: LevelVisualTheme;
  loadout: PowerKind[];
  lockedLoadout: boolean;
  lengthPx: number;
  itemCount: number;
  allowRemix: boolean;
  featured: boolean;
  plays: number;
  clears: number;
  likes: number;
  creatorClearMs: number;
  physicsVersion: number;
  codecVersion: number;
  createdAt: number;
  updatedAt: number;
  likedByMe?: boolean;
  clearedByMe?: boolean;
  myBestTimeMs?: number;
}

export interface CommunityCourseDetail extends CommunityCourseSummary {
  code: string;
  topClears?: CourseLeaderboardEntry[];
}

export interface CourseListQuery {
  tab: CourseSortTab;
  q?: string;
  theme?: LevelVisualTheme | 'all';
  difficulty?: CourseDifficulty | 'all';
  cursor?: string | null;
  limit?: number;
}

export interface CourseListPage {
  items: CommunityCourseSummary[];
  nextCursor: string | null;
  total?: number;
}

export interface PublishCourseInput {
  existingId?: string;
  title: string;
  author: string;
  description: string;
  code: string;
  theme: LevelVisualTheme;
  loadout: PowerKind[];
  lockedLoadout: boolean;
  lengthPx: number;
  itemCount: number;
  allowRemix: boolean;
  creatorClearMs: number;
  physicsVersion: number;
  codecVersion: number;
}

export interface CourseClearInput {
  timeMs: number;
  deaths: number;
  loadout: readonly PowerKind[];
}

export interface CourseClearResult {
  plays: number;
  clears: number;
  bestTimeMs: number;
  newPersonalBest: boolean;
}

export type CommunityErrorCode =
  | 'offline'
  | 'not_found'
  | 'invalid'
  | 'rate_limited'
  | 'unauthorized'
  | 'server';

export class CommunityError extends Error {
  constructor(
    public readonly code: CommunityErrorCode,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'CommunityError';
  }
}

export interface CommunityService {
  readonly mode: 'local' | 'remote';
  listCourses(query: CourseListQuery): Promise<CourseListPage>;
  getCourse(idOrCode: string): Promise<CommunityCourseDetail>;
  publishCourse(input: PublishCourseInput): Promise<CommunityCourseDetail>;
  deleteCourse(id: string): Promise<void>;
  recordAttempt(id: string): Promise<void>;
  recordClear(id: string, result: CourseClearInput): Promise<CourseClearResult>;
  toggleLike(id: string): Promise<{ liked: boolean; likes: number }>;
  reportCourse(id: string, reason: ReportReason, note?: string): Promise<void>;
}

/**
 * Normalize user-entered or URL course identifiers (`#1042`, `1042`, `KGA-1042`,
 * or `https://site/?course=1042`) into a clean lookup token.
 */
export function normalizeCourseId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('course=')) {
    const match = trimmed.match(/[?&]course=([^&#\s]+)/i);
    if (match) {
      try {
        return normalizeCourseId(decodeURIComponent(match[1]));
      } catch {
        return normalizeCourseId(match[1]);
      }
    }
  }
  const withoutPrefix = trimmed.replace(/^#/, '').replace(/^kga[-_\s]*/i, '');
  return withoutPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

/** True when a string looks like a short community course ID or `?course=` link rather than a `KGA2_` payload. */
export function looksLikeCourseRef(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^KGA[12]_/i.test(trimmed)) return false;
  if (/[?&]custom=/i.test(trimmed)) return false;
  if (/[?&]course=/i.test(trimmed)) return true;
  if (/^#?\d{3,8}$/.test(trimmed)) return true;
  if (/^kga-\d{3,8}$/i.test(trimmed)) return true;
  return false;
}

export function sanitizeCourseText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeHandle(raw: string): string {
  const cleaned = sanitizeCourseText(raw, COMMUNITY_LIMITS.maxHandleLength);
  return cleaned.length >= 2 ? cleaned : '';
}

export function buildCourseShareUrl(shortCode: string, baseUrl: string): string {
  const code = encodeURIComponent(shortCode.replace(/^#/, ''));
  const cleanBase = baseUrl.split('#')[0];
  try {
    const parsed = new URL(cleanBase);
    parsed.searchParams.delete('custom');
    parsed.searchParams.delete('editor');
    parsed.searchParams.delete('level');
    parsed.searchParams.delete('at');
    parsed.searchParams.set('course', shortCode.replace(/^#/, ''));
    return parsed.toString();
  } catch {
    const sep = cleanBase.includes('?') ? '&' : '?';
    return `${cleanBase.split('?')[0]}${sep}course=${code}`;
  }
}

export function formatCourseTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec - mins * 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
}

export function formatClearRate(plays: number, clears: number): string {
  if (plays <= 0) return '—';
  const pct = Math.max(0, Math.min(100, Math.round((clears / plays) * 100)));
  return `${pct}%`;
}
