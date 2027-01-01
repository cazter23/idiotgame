// localStorage-backed CommunityService used automatically when no Cloudflare Pages
// API URL is configured. Lets you build, playtest, publish, search, like, and beat
// courses locally with identical semantics to HttpCommunityService.

import { decodeCustomLevel } from '../sim/custom-codec';
import { computeCourseDifficulty } from './difficulty';
import { getCommunityIdentity } from './host-bridge';
import { createSeededLocalCourses, type StoredLocalCourse } from './seed-courses';
import {
  COMMUNITY_LIMITS,
  CommunityError,
  normalizeCourseId,
  sanitizeCourseText,
  sanitizeHandle,
  type CommunityCourseDetail,
  type CommunityCourseSummary,
  type CommunityService,
  type CourseClearInput,
  type CourseClearResult,
  type CourseListPage,
  type CourseListQuery,
  type PublishCourseInput,
  type ReportReason,
} from './types';

const COURSES_KEY = 'kga:community:courses:v1';
const LIKES_KEY = 'kga:community:likes:v1';
const CLEARS_KEY = 'kga:community:clears:v1';
const REPORTS_KEY = 'kga:community:reports:v1';

interface StoredClearMap {
  [courseId: string]: number;
}

interface StoredReport {
  courseId: string;
  reason: ReportReason;
  note?: string;
  reportedAt: number;
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isLeaderboardEntry(value: unknown): value is StoredLocalCourse['leaderboard'][number] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    isFiniteNumber(row.rank) &&
    typeof row.handle === 'string' &&
    isFiniteNumber(row.timeMs) &&
    isFiniteNumber(row.deaths) &&
    isFiniteNumber(row.achievedAt)
  );
}

/** Validate a persisted course record strictly enough that every list/detail operation is crash-free. */
function hydrateStoredCourse(value: unknown): StoredLocalCourse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== 'string' || raw.id.length === 0 ||
    typeof raw.shortCode !== 'string' || raw.shortCode.length === 0 ||
    typeof raw.code !== 'string' || raw.code.length === 0 ||
    typeof raw.title !== 'string' ||
    typeof raw.author !== 'string' ||
    typeof raw.description !== 'string' ||
    typeof raw.authorId !== 'string' ||
    typeof raw.theme !== 'string' ||
    !Array.isArray(raw.loadout) ||
    raw.loadout.some((p) => typeof p !== 'string') ||
    typeof raw.lockedLoadout !== 'boolean' ||
    typeof raw.allowRemix !== 'boolean' ||
    typeof raw.featured !== 'boolean' ||
    !isFiniteNumber(raw.lengthPx) ||
    !isFiniteNumber(raw.itemCount) ||
    !isFiniteNumber(raw.plays) ||
    !isFiniteNumber(raw.clears) ||
    !isFiniteNumber(raw.likes) ||
    !isFiniteNumber(raw.creatorClearMs) ||
    !isFiniteNumber(raw.physicsVersion) ||
    !isFiniteNumber(raw.codecVersion) ||
    !isFiniteNumber(raw.createdAt) ||
    !isFiniteNumber(raw.updatedAt)
  ) {
    return null;
  }
  const course = raw as unknown as StoredLocalCourse;
  return {
    ...course,
    loadout: [...course.loadout],
    leaderboard: Array.isArray(raw.leaderboard)
      ? raw.leaderboard.filter(isLeaderboardEntry).map((entry) => ({ ...entry }))
      : [],
  };
}

function readJson<T>(key: string, fallback: T): T {
  const store = getStorage();
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

function toSummary(
  course: StoredLocalCourse,
  likes: Set<string>,
  clears: StoredClearMap,
): CommunityCourseSummary {
  const myBest = clears[course.id];
  const summary: CommunityCourseSummary = {
    id: course.id,
    shortCode: course.shortCode,
    title: course.title,
    author: course.author,
    authorId: course.authorId,
    description: course.description,
    theme: course.theme,
    loadout: [...course.loadout],
    lockedLoadout: course.lockedLoadout,
    lengthPx: course.lengthPx,
    itemCount: course.itemCount,
    allowRemix: course.allowRemix,
    featured: course.featured,
    plays: course.plays,
    clears: course.clears,
    likes: course.likes,
    creatorClearMs: course.creatorClearMs,
    physicsVersion: course.physicsVersion,
    codecVersion: course.codecVersion,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    likedByMe: likes.has(course.id),
    clearedByMe: typeof myBest === 'number',
  };
  if (typeof myBest === 'number') summary.myBestTimeMs = myBest;
  return summary;
}

function toDetail(
  course: StoredLocalCourse,
  likes: Set<string>,
  clears: StoredClearMap,
): CommunityCourseDetail {
  const topClears = [...course.leaderboard]
    .sort((a, b) => a.timeMs - b.timeMs)
    .slice(0, 5)
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  return {
    ...toSummary(course, likes, clears),
    code: course.code,
    topClears,
  };
}

function trendingScore(course: StoredLocalCourse, now: number): number {
  const ageDays = Math.max(0.5, (now - course.createdAt) / 86_400_000);
  return (course.likes * 3 + course.plays * 0.6 + course.clears * 1.1) / Math.pow(ageDays + 1, 0.75);
}

export class LocalCommunityService implements CommunityService {
  readonly mode = 'local' as const;
  private memoryCourses: StoredLocalCourse[] | null = null;
  private memoryLikes: Set<string> | null = null;
  private memoryClears: StoredClearMap | null = null;
  private memoryReports: StoredReport[] | null = null;

  private loadCourses(): StoredLocalCourse[] {
    const store = getStorage();
    if (store) {
      let raw: string | null = null;
      try {
        raw = store.getItem(COURSES_KEY);
      } catch {
        raw = null;
      }
      if (raw !== null) {
        let parsed: unknown;
        let validJson = false;
        try {
          parsed = JSON.parse(raw);
          validJson = true;
        } catch {
          // Corrupt JSON recovers below instead of throwing.
        }
        if (validJson && Array.isArray(parsed)) {
          // An explicit empty array is authoritative (last course deleted), never re-seeded.
          const hydrated: StoredLocalCourse[] = [];
          let dropped = false;
          for (const entry of parsed) {
            const course = hydrateStoredCourse(entry);
            if (course) hydrated.push(course);
            else dropped = true;
          }
          this.memoryCourses = hydrated;
          if (dropped) writeJson(COURSES_KEY, hydrated);
          return hydrated;
        }
      }
    } else if (this.memoryCourses) {
      return this.memoryCourses;
    }
    if (this.memoryCourses) return this.memoryCourses;
    const seeded = createSeededLocalCourses();
    this.memoryCourses = seeded;
    writeJson(COURSES_KEY, seeded);
    return seeded;
  }

  private saveCourses(courses: StoredLocalCourse[]): void {
    this.memoryCourses = courses;
    writeJson(COURSES_KEY, courses);
  }

  private loadLikes(): Set<string> {
    if (getStorage()) {
      const arr = readJson<unknown>(LIKES_KEY, []);
      this.memoryLikes = new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
      return this.memoryLikes;
    }
    if (!this.memoryLikes) this.memoryLikes = new Set();
    return this.memoryLikes;
  }

  private saveLikes(likes: Set<string>): void {
    this.memoryLikes = likes;
    writeJson(LIKES_KEY, [...likes]);
  }

  private loadClears(): StoredClearMap {
    if (getStorage()) {
      const raw = readJson<unknown>(CLEARS_KEY, {});
      const clean: StoredClearMap = {};
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const [id, time] of Object.entries(raw)) {
          if (isFiniteNumber(time)) clean[id] = time;
        }
      }
      this.memoryClears = clean;
      return this.memoryClears;
    }
    if (!this.memoryClears) this.memoryClears = {};
    return this.memoryClears;
  }

  private saveClears(clears: StoredClearMap): void {
    this.memoryClears = clears;
    writeJson(CLEARS_KEY, clears);
  }

  private loadReports(): StoredReport[] {
    if (getStorage()) {
      const raw = readJson<unknown>(REPORTS_KEY, []);
      this.memoryReports = Array.isArray(raw)
        ? raw.filter((entry): entry is StoredReport => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
            const row = entry as Record<string, unknown>;
            return typeof row.courseId === 'string' && typeof row.reason === 'string' && isFiniteNumber(row.reportedAt);
          })
        : [];
      return this.memoryReports;
    }
    if (!this.memoryReports) this.memoryReports = [];
    return this.memoryReports;
  }

  private findByIdOrCode(courses: StoredLocalCourse[], idOrCode: string): StoredLocalCourse | undefined {
    const normalized = normalizeCourseId(idOrCode).toLowerCase();
    const rawLower = idOrCode.trim().toLowerCase();
    return courses.find(
      (c) =>
        c.id.toLowerCase() === rawLower ||
        c.id.toLowerCase() === normalized ||
        c.shortCode.toLowerCase() === normalized,
    );
  }

  private allocateShortCode(courses: StoredLocalCourse[]): string {
    let maxNum = 1006;
    for (const c of courses) {
      const n = Number(c.shortCode);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
    return String(maxNum + 1);
  }

  async listCourses(query: CourseListQuery): Promise<CourseListPage> {
    const courses = this.loadCourses();
    const likes = this.loadLikes();
    const clears = this.loadClears();
    const reportedIds = new Set(this.loadReports().map((r) => r.courseId));
    const identity = getCommunityIdentity();
    const now = Date.now();

    let filtered = courses.filter((c) => !reportedIds.has(c.id));

    if (query.tab === 'featured') {
      filtered = filtered.filter((c) => c.featured);
    } else if (query.tab === 'mine') {
      filtered = filtered.filter((c) => c.authorId === identity.id || c.authorId === identity.deviceId);
    }

    if (query.theme && query.theme !== 'all') {
      filtered = filtered.filter((c) => c.theme === query.theme);
    }
    if (query.difficulty && query.difficulty !== 'all') {
      filtered = filtered.filter(
        (c) => computeCourseDifficulty(c.plays, c.clears, c.creatorClearMs) === query.difficulty,
      );
    }

    const q = (query.q ?? '').trim();
    if (q) {
      const qLower = q.toLowerCase();
      const qNorm = normalizeCourseId(q).toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.title.toLowerCase().includes(qLower) ||
          c.author.toLowerCase().includes(qLower) ||
          c.description.toLowerCase().includes(qLower) ||
          (qNorm.length > 0 && c.shortCode.toLowerCase() === qNorm) ||
          (qNorm.length > 0 && c.shortCode.toLowerCase().includes(qNorm)),
      );
    }

    if (query.tab === 'featured') {
      filtered.sort((a, b) => b.likes - a.likes || b.updatedAt - a.updatedAt);
    } else if (query.tab === 'trending') {
      filtered.sort((a, b) => trendingScore(b, now) - trendingScore(a, now));
    } else if (query.tab === 'top') {
      filtered.sort((a, b) => b.likes - a.likes || b.plays - a.plays);
    } else {
      filtered.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
    }

    const limit = Math.max(1, Math.min(COMMUNITY_LIMITS.maxPageSize, query.limit ?? COMMUNITY_LIMITS.defaultPageSize));
    const offset = Math.max(0, Number.parseInt(query.cursor ?? '0', 10) || 0);
    const slice = filtered.slice(offset, offset + limit);
    const nextOffset = offset + slice.length;

    return {
      items: slice.map((c) => toSummary(c, likes, clears)),
      nextCursor: nextOffset < filtered.length ? String(nextOffset) : null,
      total: filtered.length,
    };
  }

  async getCourse(idOrCode: string): Promise<CommunityCourseDetail> {
    const courses = this.loadCourses();
    const course = this.findByIdOrCode(courses, idOrCode);
    if (!course) {
      throw new CommunityError('not_found', `Course "${idOrCode}" was not found on the Local Board.`, 404);
    }
    return toDetail(course, this.loadLikes(), this.loadClears());
  }

  async publishCourse(input: PublishCourseInput): Promise<CommunityCourseDetail> {
    const decoded = decodeCustomLevel(input.code);
    if (!decoded.ok) {
      throw new CommunityError('invalid', `Blueprint code invalid: ${decoded.error}`, 400);
    }
    const title = sanitizeCourseText(input.title, COMMUNITY_LIMITS.maxTitleLength);
    if (title.length < 2) {
      throw new CommunityError('invalid', 'Course title must be at least 2 characters.', 400);
    }
    const author = sanitizeHandle(input.author);
    if (!author) {
      throw new CommunityError('invalid', 'Enter a creator handle (at least 2 characters).', 400);
    }
    if (!Number.isFinite(input.creatorClearMs) || input.creatorClearMs <= 0) {
      throw new CommunityError('invalid', 'Pass HR Clear Check before publishing.', 400);
    }

    const identity = getCommunityIdentity();
    const courses = this.loadCourses();
    const likes = this.loadLikes();
    const clears = this.loadClears();
    const now = Date.now();
    const description = sanitizeCourseText(input.description, COMMUNITY_LIMITS.maxDescriptionLength);

    if (input.existingId) {
      const existing = this.findByIdOrCode(courses, input.existingId);
      if (existing && (existing.authorId === identity.id || existing.authorId === identity.deviceId)) {
        existing.title = title;
        existing.author = author;
        existing.description = description;
        existing.code = input.code;
        existing.theme = input.theme;
        existing.loadout = [...input.loadout];
        existing.lockedLoadout = Boolean(input.lockedLoadout);
        existing.lengthPx = Math.round(input.lengthPx);
        existing.itemCount = Math.max(0, Math.round(input.itemCount));
        existing.allowRemix = Boolean(input.allowRemix);
        existing.creatorClearMs = Math.round(input.creatorClearMs);
        existing.physicsVersion = input.physicsVersion;
        existing.codecVersion = input.codecVersion;
        existing.updatedAt = now;
        this.saveCourses(courses);
        return toDetail(existing, likes, clears);
      }
    }

    const shortCode = this.allocateShortCode(courses);
    const created: StoredLocalCourse = {
      id: `local-${shortCode}-${now.toString(36)}`,
      shortCode,
      title,
      author,
      authorId: identity.id,
      description,
      theme: input.theme,
      loadout: [...input.loadout],
      lockedLoadout: Boolean(input.lockedLoadout),
      lengthPx: Math.round(input.lengthPx),
      itemCount: Math.max(0, Math.round(input.itemCount)),
      allowRemix: Boolean(input.allowRemix),
      featured: false,
      plays: 1,
      clears: 1,
      likes: 0,
      creatorClearMs: Math.round(input.creatorClearMs),
      physicsVersion: input.physicsVersion,
      codecVersion: input.codecVersion,
      createdAt: now,
      updatedAt: now,
      code: input.code,
      leaderboard: [
        { rank: 1, handle: author, timeMs: Math.round(input.creatorClearMs), deaths: 0, achievedAt: now },
      ],
    };

    courses.unshift(created);
    clears[created.id] = Math.round(input.creatorClearMs);
    this.saveCourses(courses);
    this.saveClears(clears);
    return toDetail(created, likes, clears);
  }

  async deleteCourse(id: string): Promise<void> {
    const identity = getCommunityIdentity();
    const courses = this.loadCourses();
    const target = this.findByIdOrCode(courses, id);
    if (!target) {
      throw new CommunityError('not_found', 'Course not found.', 404);
    }
    if (target.authorId !== identity.id && target.authorId !== identity.deviceId) {
      throw new CommunityError('unauthorized', 'You can only delete your own courses.', 403);
    }
    this.saveCourses(courses.filter((c) => c.id !== target.id));
  }

  async recordAttempt(id: string): Promise<void> {
    const courses = this.loadCourses();
    const course = this.findByIdOrCode(courses, id);
    if (!course) return;
    course.plays += 1;
    this.saveCourses(courses);
  }

  async recordClear(id: string, result: CourseClearInput): Promise<CourseClearResult> {
    const courses = this.loadCourses();
    const course = this.findByIdOrCode(courses, id);
    if (!course) {
      throw new CommunityError('not_found', 'Course not found.', 404);
    }
    const timeMs = Math.max(1, Math.round(result.timeMs));
    const deaths = Math.max(0, Math.round(result.deaths));
    const clears = this.loadClears();
    const prevBest = clears[course.id];
    const newPersonalBest = typeof prevBest !== 'number' || timeMs < prevBest;
    const bestTimeMs = newPersonalBest ? timeMs : prevBest;

    course.clears += 1;
    if (course.clears > course.plays) course.plays = course.clears;
    clears[course.id] = bestTimeMs;

    const identity = getCommunityIdentity();
    const existingRow = course.leaderboard.find((e) => e.handle === identity.handle);
    if (existingRow) {
      if (timeMs < existingRow.timeMs) {
        existingRow.timeMs = timeMs;
        existingRow.deaths = deaths;
        existingRow.achievedAt = Date.now();
      }
    } else {
      course.leaderboard.push({
        rank: course.leaderboard.length + 1,
        handle: identity.handle,
        timeMs,
        deaths,
        achievedAt: Date.now(),
      });
    }
    course.leaderboard.sort((a, b) => a.timeMs - b.timeMs);
    if (course.leaderboard.length > 20) course.leaderboard.length = 20;
    course.leaderboard.forEach((entry, idx) => {
      entry.rank = idx + 1;
    });

    this.saveCourses(courses);
    this.saveClears(clears);
    return {
      plays: course.plays,
      clears: course.clears,
      bestTimeMs,
      newPersonalBest,
    };
  }

  async toggleLike(id: string): Promise<{ liked: boolean; likes: number }> {
    const courses = this.loadCourses();
    const course = this.findByIdOrCode(courses, id);
    if (!course) {
      throw new CommunityError('not_found', 'Course not found.', 404);
    }
    const likes = this.loadLikes();
    let liked: boolean;
    if (likes.has(course.id)) {
      likes.delete(course.id);
      course.likes = Math.max(0, course.likes - 1);
      liked = false;
    } else {
      likes.add(course.id);
      course.likes += 1;
      liked = true;
    }
    this.saveLikes(likes);
    this.saveCourses(courses);
    return { liked, likes: course.likes };
  }

  async reportCourse(id: string, reason: ReportReason, note?: string): Promise<void> {
    const courses = this.loadCourses();
    const course = this.findByIdOrCode(courses, id);
    if (!course) return;
    const reports = this.loadReports();
    const entry: StoredReport = {
      courseId: course.id,
      reason,
      reportedAt: Date.now(),
    };
    if (note) entry.note = sanitizeCourseText(note, COMMUNITY_LIMITS.maxReportNoteLength);
    reports.push(entry);
    this.memoryReports = reports;
    writeJson(REPORTS_KEY, reports);
  }
}
