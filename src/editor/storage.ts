import { CUSTOM_LIMITS, cloneCustomLevel, normalizeCustomLevel, type CustomLevelDoc } from '../sim/custom-level';
import type { LevelVisualTheme } from '../sim/level';
import { clonePrefab, type PrefabDef } from './prefabs';
import { CATALOG } from './catalog';
import { safeLocalStorage } from './utils';

const BLUEPRINTS_KEY = 'kga:custom-blueprints:v1';
const AUTOSAVE_KEY = 'kga:custom-autosave:v1';
const AUTOSAVE_HISTORY_KEY = 'kga:custom-autosave-history:v1';
const AUTOSAVE_META_KEY = 'kga:custom-autosave-meta:v1';
const PREFABS_KEY = 'kga:custom-prefabs:v1';

export const MAX_BLUEPRINTS = 50;
export const MAX_PREFABS = 50;
export const MAX_AUTOSAVE_SNAPSHOTS = 12;
/** Minimum gap between automatic recovery snapshots for the same document. */
export const AUTOSAVE_SNAPSHOT_INTERVAL_MS = 60_000;

let snapshotCounter = 0;

export type StorageErrorCode = 'unavailable' | 'quota' | 'limit' | 'write_failed' | 'not_found' | 'invalid';

export interface StorageError {
  code: StorageErrorCode;
  message: string;
  storageAvailable: boolean;
}

export type StorageResult<T> =
  | { ok: true; value: T; warning?: string }
  | { ok: false; error: StorageError };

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

export interface AutosaveSnapshot {
  id: string;
  savedAt: number;
  name: string;
  doc: CustomLevelDoc;
}

interface StoredAutosaveSnapshot {
  id: string;
  savedAt: number;
  doc: CustomLevelDoc;
}

interface AutosaveMeta {
  savedAt?: number;
  lastSnapshotAt?: number;
}

function getStorage(): Storage | null {
  return safeLocalStorage();
}

function describeError(err: unknown): { name: string; code: unknown; message: string } {
  if (err && typeof err === 'object') {
    const obj = err as { name?: unknown; code?: unknown; message?: unknown };
    return {
      name: typeof obj.name === 'string' ? obj.name : '',
      code: obj.code,
      message: typeof obj.message === 'string' ? obj.message : '',
    };
  }
  return { name: '', code: undefined, message: err === undefined ? '' : String(err) };
}

function unavailableError(): StorageError {
  return {
    code: 'unavailable',
    storageAvailable: false,
    message:
      'Browser storage is unavailable in this browser mode. Saving cannot persist here — export your blueprint as a file to keep a copy.',
  };
}

function classifyWriteError(err: unknown): StorageError {
  const info = describeError(err);
  const quota =
    /quota/i.test(info.name) ||
    info.code === 22 ||
    info.code === 1014 ||
    /quota|storage.*full|exceeded/i.test(info.message);
  if (quota) {
    return {
      code: 'quota',
      storageAvailable: true,
      message:
        'Browser storage is full. Export your blueprint as a file to keep it safe, then delete an old blueprint or free browser space and try again.',
    };
  }
  if (/security/i.test(info.name) || /denied|blocked|disabled/i.test(info.message)) {
    return {
      code: 'unavailable',
      storageAvailable: false,
      message:
        'Browser storage is blocked or unavailable in this browser mode. Export your blueprint as a file to keep a copy.',
    };
  }
  return {
    code: 'write_failed',
    storageAvailable: true,
    message:
      'Could not write to browser storage. Export your blueprint as a file to keep a copy, then try again.',
  };
}

function writeText(key: string, text: string): StorageResult<void> {
  const store = getStorage();
  if (!store) return { ok: false, error: unavailableError() };
  try {
    store.setItem(key, text);
    return { ok: true, value: undefined };
  } catch (err) {
    return { ok: false, error: classifyWriteError(err) };
  }
}

function makeUniqueCustomId(nameOrSlug: string): string {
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

export { makeUniqueCustomId };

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

function isValidSnapshot(raw: unknown): raw is StoredAutosaveSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<StoredAutosaveSnapshot>;
  return (
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    typeof s.savedAt === 'number' &&
    Number.isFinite(s.savedAt) &&
    isValidDoc(s.doc)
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

function sameDocForHistory(a: CustomLevelDoc, b: CustomLevelDoc): boolean {
  return JSON.stringify(normalizeCustomLevel(a)) === JSON.stringify(normalizeCustomLevel(b));
}

const CATALOG_KIND_SET = new Set<string>(CATALOG.map((entry) => entry.kind));

function isValidPrefab(raw: unknown): raw is PrefabDef {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Partial<PrefabDef>;
  if (typeof p.id !== 'string' || p.id.length === 0) return false;
  if (typeof p.name !== 'string' || p.name.trim().length === 0 || p.name.length > 80) return false;
  if (!Array.isArray(p.items) || p.items.length === 0 || p.items.length > CUSTOM_LIMITS.maxItems) return false;
  for (const item of p.items) {
    if (!item || typeof item !== 'object') return false;
    const it = item as { id?: unknown; kind?: unknown };
    if (typeof it.id !== 'string' || it.id.length === 0) return false;
    if (typeof it.kind !== 'string' || !CATALOG_KIND_SET.has(it.kind)) return false;
    if (!Number.isFinite((item as { x?: unknown }).x)) return false;
  }
  if (p.terrain !== undefined) {
    if (!p.terrain || typeof p.terrain !== 'object' || !Array.isArray(p.terrain.nodes)) return false;
    for (const n of p.terrain.nodes) {
      if (!n || typeof n !== 'object') return false;
      if (!Number.isFinite((n as { dx?: unknown }).dx) || !Number.isFinite((n as { dy?: unknown }).dy)) return false;
    }
  }
  return true;
}

/** Local reusable prefab palette storage; mirrors BlueprintStore error handling and slot limits. */
export class PrefabStore {
  isStorageAvailable(): boolean {
    const store = getStorage();
    if (!store) return false;
    try {
      store.getItem(PREFABS_KEY);
      return true;
    } catch {
      return false;
    }
  }

  private readRawList(): PrefabDef[] {
    const store = getStorage();
    if (!store) return [];
    try {
      const text = store.getItem(PREFABS_KEY);
      if (!text) return [];
      const parsed: unknown = JSON.parse(text);
      if (!Array.isArray(parsed)) return [];
      const valid: PrefabDef[] = [];
      for (const entry of parsed) {
        if (isValidPrefab(entry)) valid.push(clonePrefab(entry));
      }
      valid.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      return valid;
    } catch {
      return [];
    }
  }

  private writeRawList(prefabs: PrefabDef[]): StorageResult<void> {
    return writeText(PREFABS_KEY, JSON.stringify(prefabs));
  }

  list(): PrefabDef[] {
    return this.readRawList();
  }

  save(prefab: PrefabDef): StorageResult<PrefabDef> {
    if (!isValidPrefab(prefab)) {
      return {
        ok: false,
        error: {
          code: 'invalid',
          storageAvailable: this.isStorageAvailable(),
          message: 'This prefab is not valid and cannot be saved.',
        },
      };
    }
    const existing = this.readRawList();
    const isUpdate = existing.some((p) => p.id === prefab.id);
    if (!isUpdate && existing.length >= MAX_PREFABS) {
      return {
        ok: false,
        error: {
          code: 'limit',
          storageAvailable: true,
          message: `Local prefab storage is full (${MAX_PREFABS}/${MAX_PREFABS} slots). Delete an older prefab before saving a new one.`,
        },
      };
    }
    const record = clonePrefab(prefab);
    record.builtin = false;
    record.updatedAt = Date.now();
    const next = [record, ...existing.filter((p) => p.id !== record.id)];
    const write = this.writeRawList(next);
    if (!write.ok) return { ok: false, error: write.error };
    return { ok: true, value: clonePrefab(record) };
  }

  rename(id: string, name: string): StorageResult<PrefabDef> {
    const list = this.readRawList();
    const target = list.find((p) => p.id === id);
    if (!target) {
      return {
        ok: false,
        error: {
          code: 'not_found',
          storageAvailable: this.isStorageAvailable(),
          message: 'That local prefab could not be found.',
        },
      };
    }
    const trimmed = name.trim().slice(0, 48);
    if (!trimmed) {
      return {
        ok: false,
        error: {
          code: 'invalid',
          storageAvailable: this.isStorageAvailable(),
          message: 'Prefab name cannot be empty.',
        },
      };
    }
    target.name = trimmed;
    target.updatedAt = Date.now();
    const write = this.writeRawList(list);
    if (!write.ok) return { ok: false, error: write.error };
    return { ok: true, value: clonePrefab(target) };
  }

  remove(id: string): StorageResult<PrefabDef> {
    const list = this.readRawList();
    const target = list.find((p) => p.id === id);
    if (!target) {
      return {
        ok: false,
        error: {
          code: 'not_found',
          storageAvailable: this.isStorageAvailable(),
          message: 'That local prefab was not found — it may already have been deleted.',
        },
      };
    }
    const write = this.writeRawList(list.filter((p) => p.id !== id));
    if (!write.ok) return { ok: false, error: write.error };
    return { ok: true, value: clonePrefab(target) };
  }
}

export class BlueprintStore {
  isStorageAvailable(): boolean {
    const store = getStorage();
    if (!store) return false;
    try {
      store.getItem(BLUEPRINTS_KEY);
      return true;
    } catch {
      return false;
    }
  }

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

  private writeRawList(items: SavedBlueprint[]): StorageResult<void> {
    return writeText(BLUEPRINTS_KEY, JSON.stringify(items));
  }

  list(): SavedBlueprint[] {
    return this.readRawList();
  }

  save(doc: CustomLevelDoc): StorageResult<SavedBlueprint> {
    const cloned = cloneCustomLevel(doc);
    if (!isValidDoc(cloned)) {
      return {
        ok: false,
        error: {
          code: 'invalid',
          storageAvailable: this.isStorageAvailable(),
          message: 'This blueprint is not valid and cannot be saved.',
        },
      };
    }
    const trimmedName = cloned.name.trim() || 'Untitled Mountain';
    const existingList = this.readRawList();
    const prev = existingList.find((b) => b.id === cloned.id);
    if (!prev && existingList.length >= MAX_BLUEPRINTS) {
      return {
        ok: false,
        error: {
          code: 'limit',
          storageAvailable: true,
          message: `Local blueprint storage is full (${MAX_BLUEPRINTS}/${MAX_BLUEPRINTS} slots). Delete or export an older blueprint before saving a new one.`,
        },
      };
    }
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

    const next = [record, ...existingList.filter((b) => b.id !== record.id)];
    const write = this.writeRawList(next);
    if (!write.ok) return { ok: false, error: write.error };
    return { ok: true, value: cloneBlueprint(record) };
  }

  markPublished(id: string, courseId: string, shortCode: string): StorageResult<SavedBlueprint> {
    const list = this.readRawList();
    const target = list.find((b) => b.id === id);
    if (!target) {
      return {
        ok: false,
        error: {
          code: 'not_found',
          storageAvailable: this.isStorageAvailable(),
          message: 'That local blueprint could not be found to link its published course.',
        },
      };
    }
    target.publishedCourseId = courseId;
    target.publishedShortCode = shortCode;
    target.publishedAt = Date.now();
    const write = this.writeRawList(list);
    if (!write.ok) return { ok: false, error: write.error };
    return { ok: true, value: cloneBlueprint(target) };
  }

  remove(id: string): StorageResult<SavedBlueprint> {
    const list = this.readRawList();
    const target = list.find((b) => b.id === id);
    if (!target) {
      return {
        ok: false,
        error: {
          code: 'not_found',
          storageAvailable: this.isStorageAvailable(),
          message: 'That blueprint was not found — it may already have been deleted.',
        },
      };
    }
    const next = list.filter((b) => b.id !== id);
    const write = this.writeRawList(next);
    if (!write.ok) return { ok: false, error: write.error };
    return { ok: true, value: cloneBlueprint(target) };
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

  private readMeta(): AutosaveMeta | null {
    const store = getStorage();
    if (!store) return null;
    try {
      const text = store.getItem(AUTOSAVE_META_KEY);
      if (!text) return null;
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') return null;
      const m = parsed as AutosaveMeta;
      const out: AutosaveMeta = {};
      if (typeof m.savedAt === 'number' && Number.isFinite(m.savedAt)) out.savedAt = m.savedAt;
      if (typeof m.lastSnapshotAt === 'number' && Number.isFinite(m.lastSnapshotAt)) {
        out.lastSnapshotAt = m.lastSnapshotAt;
      }
      return out;
    } catch {
      return null;
    }
  }

  private readRawSnapshots(): StoredAutosaveSnapshot[] {
    const store = getStorage();
    if (!store) return [];
    try {
      const text = store.getItem(AUTOSAVE_HISTORY_KEY);
      if (!text) return [];
      const parsed: unknown = JSON.parse(text);
      if (!Array.isArray(parsed)) return [];
      const valid: StoredAutosaveSnapshot[] = [];
      for (const entry of parsed) {
        if (isValidSnapshot(entry)) {
          valid.push({ id: entry.id, savedAt: entry.savedAt, doc: cloneCustomLevel(entry.doc) });
        }
      }
      valid.sort((a, b) => b.savedAt - a.savedAt);
      return valid.slice(0, MAX_AUTOSAVE_SNAPSHOTS);
    } catch {
      return [];
    }
  }

  private writeRawSnapshots(entries: StoredAutosaveSnapshot[]): StorageResult<void> {
    let attempt = entries.slice(0, MAX_AUTOSAVE_SNAPSHOTS);
    let lastError: StorageError | null = null;
    for (let i = 0; i < 4; i++) {
      const res = writeText(AUTOSAVE_HISTORY_KEY, JSON.stringify(attempt));
      if (res.ok) return res;
      lastError = res.error;
      if (res.error.code !== 'quota' || attempt.length === 0) return res;
      const keep = Math.max(1, Math.floor(attempt.length / 2));
      attempt = attempt.slice(0, keep);
      if (attempt.length === 1 && i >= 2) break;
    }
    return { ok: false, error: lastError ?? unavailableError() };
  }

  listAutosaveSnapshots(): AutosaveSnapshot[] {
    return this.readRawSnapshots().map((entry) => ({
      id: entry.id,
      savedAt: entry.savedAt,
      name: entry.doc.name.trim() || 'Untitled Mountain',
      doc: entry.doc,
    }));
  }

  saveAutosave(doc: CustomLevelDoc): StorageResult<CustomLevelDoc> {
    if (!isValidDoc(doc)) {
      return {
        ok: false,
        error: {
          code: 'invalid',
          storageAvailable: this.isStorageAvailable(),
          message: 'Autosave skipped because the blueprint data is invalid.',
        },
      };
    }
    const cloned = cloneCustomLevel(doc);
    const prev = this.loadAutosave();
    const meta = this.readMeta();
    const now = Date.now();

    const writeLatest = writeText(AUTOSAVE_KEY, JSON.stringify(cloned));
    if (!writeLatest.ok) return { ok: false, error: writeLatest.error };

    let warning: string | undefined;
    let createdSnapshotAt: number | undefined;
    if (prev && JSON.stringify(prev) !== JSON.stringify(cloned)) {
      const history = this.readRawSnapshots();
      const latestSnapshotAt = Math.max(history[0]?.savedAt ?? 0, meta?.lastSnapshotAt ?? 0);
      const identityChanged = prev.id !== cloned.id;
      const due = now - latestSnapshotAt >= AUTOSAVE_SNAPSHOT_INTERVAL_MS;
      const duplicate = history.some((entry) => sameDocForHistory(entry.doc, prev));
      if ((identityChanged || due) && !duplicate) {
        const savedAt = meta?.savedAt && meta.savedAt <= now ? meta.savedAt : now;
        const entry: StoredAutosaveSnapshot = {
          id: `snap-${now.toString(36)}-${(snapshotCounter++).toString(36)}`,
          savedAt,
          doc: prev,
        };
        const next = [entry, ...history].slice(0, MAX_AUTOSAVE_SNAPSHOTS);
        const historyRes = this.writeRawSnapshots(next);
        if (historyRes.ok) {
          createdSnapshotAt = now;
        } else {
          warning = 'Autosave history could not be updated (browser storage may be full).';
        }
      }
    }

    const nextMeta: AutosaveMeta = {
      savedAt: now,
      lastSnapshotAt: createdSnapshotAt ?? meta?.lastSnapshotAt ?? 0,
    };
    // Metadata is advisory only; never fail an otherwise safe autosave over it.
    writeText(AUTOSAVE_META_KEY, JSON.stringify(nextMeta));

    const result: StorageResult<CustomLevelDoc> = { ok: true, value: cloneCustomLevel(cloned) };
    if (warning) result.warning = warning;
    return result;
  }
}
