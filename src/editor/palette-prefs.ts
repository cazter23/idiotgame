import { CATALOG } from './catalog';
import type { CustomItemKind } from '../sim/custom-level';
import { safeLocalStorage } from './utils';

export const PALETTE_PREFS_KEY = 'kga:editor-palette:v1';
export const MAX_RECENT_OBJECTS = 8;
export const DEFAULT_PALETTE_HEIGHT = 256;
export const MIN_PALETTE_HEIGHT = 150;
export const MAX_PALETTE_HEIGHT = 560;

const VALID_KINDS = new Set<string>(CATALOG.map((entry) => entry.kind));

export interface PalettePrefs {
  favorites: CustomItemKind[];
  recent: CustomItemKind[];
  paletteHeight: number;
  paletteCollapsed: boolean;
}

export function defaultPalettePrefs(): PalettePrefs {
  return {
    favorites: [],
    recent: [],
    paletteHeight: DEFAULT_PALETTE_HEIGHT,
    paletteCollapsed: false,
  };
}

function isKnownKind(value: unknown): value is CustomItemKind {
  return typeof value === 'string' && VALID_KINDS.has(value);
}

function readJson(storage: Storage | null, key: string): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function uniqueKnownKinds(value: unknown, limit?: number): CustomItemKind[] {
  if (!Array.isArray(value)) return [];
  const out: CustomItemKind[] = [];
  for (const item of value) {
    if (!isKnownKind(item) || out.includes(item)) continue;
    out.push(item);
    if (limit !== undefined && out.length >= limit) break;
  }
  return out;
}

export function clampPaletteHeight(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PALETTE_HEIGHT;
  return Math.round(Math.max(MIN_PALETTE_HEIGHT, Math.min(MAX_PALETTE_HEIGHT, value)));
}

export function loadPalettePrefs(storage?: Storage | null): PalettePrefs {
  const store = storage === undefined ? safeLocalStorage() : storage;
  const parsed = readJson(store, PALETTE_PREFS_KEY);
  const base = defaultPalettePrefs();
  if (!parsed || typeof parsed !== 'object') return base;
  const obj = parsed as Record<string, unknown>;
  return {
    favorites: uniqueKnownKinds(obj.favorites),
    recent: uniqueKnownKinds(obj.recent, MAX_RECENT_OBJECTS),
    paletteHeight:
      typeof obj.paletteHeight === 'number' ? clampPaletteHeight(obj.paletteHeight) : base.paletteHeight,
    paletteCollapsed: obj.paletteCollapsed === true,
  };
}

export function savePalettePrefs(prefs: PalettePrefs, storage?: Storage | null): boolean {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(PALETTE_PREFS_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

export function toggleFavoriteKind(favorites: readonly CustomItemKind[], kind: CustomItemKind): CustomItemKind[] {
  return favorites.includes(kind)
    ? favorites.filter((entry) => entry !== kind)
    : [...favorites, kind];
}

export function recordRecentKind(
  recent: readonly CustomItemKind[],
  kind: CustomItemKind,
  max = MAX_RECENT_OBJECTS,
): CustomItemKind[] {
  return [kind, ...recent.filter((entry) => entry !== kind)].slice(0, Math.max(1, max));
}
