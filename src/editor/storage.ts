import { cloneCustomLevel, type CustomLevelDoc } from '../sim/custom-level';
import type { LevelVisualTheme } from '../sim/level';

const BLUEPRINTS_KEY = 'kga:custom-blueprints:v1';
const AUTOSAVE_KEY = 'kga:custom-autosave:v1';
const MAX_BLUEPRINTS = 50;

export interface SavedBlueprint {
  id: string;
  name: string;
  theme: LevelVisualTheme;
  updatedAt: number;
  verified: boolean;
  clearTimeMs?: number;
  publishedCourseId?: string;
  publishedShortCode?: string;
  publishedAt?: number;
  doc: CustomLevelDoc;
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function makeUniqueCustomId(nameOrSlug: string): string {
  const cleaned = nameOrSlug
    .toLowerCase()
    .replace(/^custom-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const slug = cleaned || 'peak';
  const ts = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0');
  return `custom-${slug}-${ts}${rand}`;
}

function isValidDoc(raw: unknown): raw is CustomLevelDoc {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as Partial<CustomLevelDoc>;
  return (
    (d.version === 1 || d.version === 2) &&
    typeof d.id === 'string' &&
    d.id.length > 0 &&
    typeof d.name === 'string' &&
    typeof d.theme === 'string' &&
    typeof d.summitX === 'number' &&
    Number.isFinite(d.summitX) &&
    Array.isArray(d.surface) &&
    Array.isArray(d.items) &&
    Array.isArray(d.loadout)
  );
}

function isValidBlueprint(raw: unknown): raw is SavedBlueprint {
  if (!raw || typeof raw !== 'object') return false;
  const b = raw as Partial<SavedBlueprint>;
  return (
    typeof b.id === 'string' &&
    b.id.length > 0 &&
    typeof b.name === 'string' &&
    typeof b.theme === 'string' &&
    typeof b.updatedAt === 'number' &&
    Number.isFinite(b.updatedAt) &&
    typeof b.verified === 'boolean' &&
    isValidDoc(b.doc)
  );
}

function cloneBlueprint(bp: SavedBlueprint): SavedBlueprint {
  const out: SavedBlueprint = {
    id: bp.id,
    name: bp.name,
    theme: bp.theme,
    updatedAt: bp.updatedAt,
    verified: bp.verified,
    doc: cloneCustomLevel(bp.doc),
  };
  if (typeof bp.clearTimeMs === 'number' && Number.isFinite(bp.clearTimeMs)) {
    out.clearTimeMs = bp.clearTimeMs;
  }
  if (typeof bp.publishedCourseId === 'string' && bp.publishedCourseId.length > 0) {
    out.publishedCourseId = bp.publishedCourseId;
  }
  if (typeof bp.publishedShortCode === 'string' && bp.publishedShortCode.length > 0) {
    out.publishedShortCode = bp.publishedShortCode;
  }
  if (typeof bp.publishedAt === 'number' && Number.isFinite(bp.publishedAt)) {
    out.publishedAt = bp.publishedAt;
  }
  return out;
}

export class BlueprintStore {
  private readRawList(): SavedBlueprint[] {
    const store = getStorage();
    if (!store) return [];
    try {
      const text = store.getItem(BLUEPRINTS_KEY);
      if (!text) return [];
      const parsed: unknown = JSON.parse(text);
      if (!Array.isArray(parsed)) return [];
      const valid: SavedBlueprint[] = [];
      for (const entry of parsed) {
        if (isValidBlueprint(entry)) {
          valid.push(cloneBlueprint(entry));
        }
      }
      valid.sort((a, b) => b.updatedAt - a.updatedAt);
      return valid;
    } catch {
      return [];
    }
  }

  private writeRawList(items: SavedBlueprint[]): void {
    const store = getStorage();
    if (!store) return;
    try {
      store.setItem(BLUEPRINTS_KEY, JSON.stringify(items));
    } catch {
      // Ignore quota / private-browsing storage failures safely.
    }
  }

  list(): SavedBlueprint[] {
    return this.readRawList();
  }

  save(doc: CustomLevelDoc): SavedBlueprint {
    const cloned = cloneCustomLevel(doc);
    const trimmedName = cloned.name.trim() || 'Untitled Mountain';
    const existingList = this.readRawList();
    const prev = existingList.find((b) => b.id === cloned.id);
    const record: SavedBlueprint = {
      id: cloned.id,
      name: trimmedName,
      theme: cloned.theme,
      updatedAt: Date.now(),
      verified: Boolean(cloned.verified),
      doc: cloned,
    };
    if (cloned.verified && typeof cloned.clearTimeMs === 'number' && Number.isFinite(cloned.clearTimeMs)) {
      record.clearTimeMs = cloned.clearTimeMs;
    }
    if (prev?.publishedCourseId) record.publishedCourseId = prev.publishedCourseId;
    if (prev?.publishedShortCode) record.publishedShortCode = prev.publishedShortCode;
    if (prev?.publishedAt) record.publishedAt = prev.publishedAt;

    const next = existingList.filter((b) => b.id !== record.id);
    next.unshift(record);
    if (next.length > MAX_BLUEPRINTS) {
      next.length = MAX_BLUEPRINTS;
    }
    this.writeRawList(next);
    return cloneBlueprint(record);
  }

  markPublished(id: string, courseId: string, shortCode: string): SavedBlueprint | null {
    const list = this.readRawList();
    const target = list.find((b) => b.id === id);
    if (!target) return null;
    target.publishedCourseId = courseId;
    target.publishedShortCode = shortCode;
    target.publishedAt = Date.now();
    this.writeRawList(list);
    return cloneBlueprint(target);
  }

  remove(id: string): void {
    const next = this.readRawList().filter((b) => b.id !== id);
    this.writeRawList(next);
  }

  loadAutosave(): CustomLevelDoc | null {
    const store = getStorage();
    if (!store) return null;
    try {
      const text = store.getItem(AUTOSAVE_KEY);
      if (!text) return null;
      const parsed: unknown = JSON.parse(text);
      if (!isValidDoc(parsed)) return null;
      return cloneCustomLevel(parsed);
    } catch {
      return null;
    }
  }

  saveAutosave(doc: CustomLevelDoc): void {
    const store = getStorage();
    if (!store) return;
    try {
      store.setItem(AUTOSAVE_KEY, JSON.stringify(doc));
    } catch {
      // Ignore quota / private-browsing storage failures safely.
    }
  }
}
