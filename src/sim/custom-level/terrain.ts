// Procedural terrain authoring, stamping, and CustomLevelDoc factory/clone helpers.
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

import type { Pt } from '../level';
import { DEFAULT_LOADOUT } from '../powers';
import {
  CUSTOM_LEVEL_V2,
  CUSTOM_LEVEL_VERSION,
  CUSTOM_LIMITS,
  clamp,
  isValidTheme,
  seededRandom,
  slugifyId,
  type CustomLevelDoc,
  type LevelVisualTheme,
  DEFAULT_BASE_Y,
  MAX_SURFACE_Y,
  MIN_SURFACE_Y,
} from './schema';

/** Sample Y on an uncarved surface polyline at horizontal coordinate x (linear interpolation, clamped at ends). */
export function sampleSurfaceY(surface: readonly Pt[], x: number): number {
  if (surface.length === 0) return DEFAULT_BASE_Y;
  if (surface.length === 1) return Number.isFinite(surface[0].y) ? surface[0].y : DEFAULT_BASE_Y;

  let sorted: readonly Pt[] = surface;
  let monotonic = true;
  for (let i = 1; i < surface.length; i++) {
    if (surface[i].x < surface[i - 1].x) {
      monotonic = false;
      break;
    }
  }
  if (!monotonic) {
    sorted = [...surface].sort((a, b) => a.x - b.x);
  }

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (x < a.x || x > b.x) continue;
    const dx = b.x - a.x;
    if (dx <= 1e-6) return b.y;
    const t = (x - a.x) / dx;
    return a.y + t * (b.y - a.y);
  }

  return last.y;
}

/** Generate a deterministic, walkable monotonic mountain profile from pure parameters. */
export function generateProceduralTerrain(opts: {
  length: number;
  steepness: number;
  roughness: number;
  peaks: number;
  seed: number;
}): Pt[] {
  const length = Math.round(clamp(Number.isFinite(opts.length) ? opts.length : 4200, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
  const steepness = clamp(Number.isFinite(opts.steepness) ? opts.steepness : 0.45, 0, 1);
  const roughness = clamp(Number.isFinite(opts.roughness) ? opts.roughness : 0.35, 0, 1);
  const peaks = Math.round(clamp(Number.isFinite(opts.peaks) ? opts.peaks : 2, 0, 5));
  const rng = seededRandom(Math.floor(Math.abs(opts.seed || 1)));

  const nodeCount = Math.round(clamp(Math.floor(length / 320) + 2, 6, Math.min(32, CUSTOM_LIMITS.maxNodes)));
  const startY = DEFAULT_BASE_Y + Math.round(steepness * 500);
  const totalClimb = length * (0.06 + steepness * 0.14);

  const peakCenters: { u: number; amp: number; sigma: number }[] = [];
  for (let i = 0; i < peaks; i++) {
    const u = (i + 1) / (peaks + 1) + (rng() - 0.5) * 0.08;
    const amp = (110 + rng() * 140) * (0.4 + 0.6 * roughness);
    const sigma = 0.08 + rng() * 0.06;
    peakCenters.push({ u: clamp(u, 0.14, 0.86), amp, sigma });
  }

  const pts: Pt[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const u = i / (nodeCount - 1);
    const x = i === nodeCount - 1 ? length : Math.round(u * length);
    // Gentle ease-in at Base Camp and summit plateau.
    const trend = u * totalClimb;
    let relief = 0;
    for (const pk of peakCenters) {
      const d = (u - pk.u) / pk.sigma;
      relief += Math.exp(-d * d) * pk.amp;
    }
    const edgeFade = Math.sin(u * Math.PI);
    const jitter = (rng() - 0.5) * 2 * (140 * roughness) * edgeFade;
    const y = Math.round(clamp(startY - trend - relief + jitter, MIN_SURFACE_Y, MAX_SURFACE_Y));
    pts.push({ x, y });
  }

  return pts;
}

export type TerrainStampKind = 'mesa' | 'switchback' | 'bowl' | 'staircase' | 'cliffDrop';

/** Insert a clean monotonic terrain feature stamp centered around `x`, respecting `CUSTOM_LIMITS.maxNodes`. */
export function applyTerrainStamp(surface: readonly Pt[], x: number, stamp: TerrainStampKind): Pt[] {
  const sorted = [...surface]
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.x - b.x);
  if (sorted.length < 2) return sorted;

  const minX = sorted[0].x;
  const maxX = sorted[sorted.length - 1].x;
  const baseY = Math.round(sampleSurfaceY(sorted, x));
  const halfSpan = stamp === 'switchback' ? 280 : stamp === 'staircase' ? 260 : stamp === 'bowl' ? 240 : 210;
  const cx = clamp(x, minX + 40, maxX - 40);
  const lo = Math.max(minX + 10, Math.round(cx - halfSpan));
  const hi = Math.min(maxX - 10, Math.round(cx + halfSpan));
  if (hi - lo < 80) return sorted;

  const rel = (t: number) => Math.round(lo + (hi - lo) * t);
  const clampY = (y: number) => Math.round(clamp(y, MIN_SURFACE_Y, MAX_SURFACE_Y));

  let stampPts: Pt[];
  switch (stamp) {
    case 'mesa':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.2), y: clampY(baseY - 120) },
        { x: rel(0.8), y: clampY(baseY - 120) },
        { x: hi, y: clampY(baseY) },
      ];
      break;
    case 'switchback':
      stampPts = [
        { x: lo, y: clampY(baseY + 20) },
        { x: rel(0.28), y: clampY(baseY - 90) },
        { x: rel(0.55), y: clampY(baseY - 15) },
        { x: rel(0.82), y: clampY(baseY - 135) },
        { x: hi, y: clampY(baseY - 110) },
      ];
      break;
    case 'bowl':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.3), y: clampY(baseY + 115) },
        { x: rel(0.7), y: clampY(baseY + 115) },
        { x: hi, y: clampY(baseY) },
      ];
      break;
    case 'staircase':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.22), y: clampY(baseY) },
        { x: rel(0.34), y: clampY(baseY - 52) },
        { x: rel(0.56), y: clampY(baseY - 52) },
        { x: rel(0.68), y: clampY(baseY - 104) },
        { x: hi, y: clampY(baseY - 104) },
      ];
      break;
    case 'cliffDrop':
      stampPts = [
        { x: lo, y: clampY(baseY) },
        { x: rel(0.38), y: clampY(baseY) },
        { x: rel(0.56), y: clampY(baseY + 150) },
        { x: hi, y: clampY(baseY + 150) },
      ];
      break;
  }

  // Replace existing vertices inside [lo, hi] while keeping outer endpoints intact.
  const kept = sorted.filter((p) => p.x < lo || p.x > hi);
  const merged = [...kept, ...stampPts].sort((a, b) => a.x - b.x);
  const dedup: Pt[] = [];
  for (const pt of merged) {
    if (dedup.length > 0 && Math.abs(pt.x - dedup[dedup.length - 1].x) < 2) {
      dedup[dedup.length - 1] = pt;
    } else {
      dedup.push(pt);
    }
  }

  // Trim interior points (never first or last) if we exceed maxNodes.
  while (dedup.length > CUSTOM_LIMITS.maxNodes) {
    let bestIdx = 1;
    let smallestDx = Infinity;
    for (let i = 1; i < dedup.length - 1; i++) {
      const dx = dedup[i + 1].x - dedup[i - 1].x;
      if (dx < smallestDx) {
        smallestDx = dx;
        bestIdx = i;
      }
    }
    dedup.splice(bestIdx, 1);
  }
  return dedup;
}

/** Create a clean, playable starter CustomLevelDoc ready for sculpting. */
export function createBlankCustomLevel(name = 'Untitled Peak', theme: LevelVisualTheme = 'sunny'): CustomLevelDoc {
  const safeTheme: LevelVisualTheme = isValidTheme(theme) ? theme : 'sunny';
  const cleanName = name.trim().slice(0, CUSTOM_LIMITS.maxNameLength) || 'Untitled Peak';
  const summitX = 3400;
  return {
    version: CUSTOM_LEVEL_VERSION,
    id: slugifyId(cleanName),
    name: cleanName,
    theme: safeTheme,
    loadout: [...DEFAULT_LOADOUT],
    surface: [
      { x: 0, y: 3000 },
      { x: 520, y: 2960 },
      { x: 1120, y: 2890 },
      { x: 1740, y: 2810 },
      { x: 2360, y: 2710 },
      { x: 2920, y: 2600 },
      { x: summitX, y: 2520 },
    ],
    summitX,
    items: [],
  };
}

/** Deep-clone a CustomLevelDoc so edits never alias the original data. */
export function cloneCustomLevel(doc: CustomLevelDoc): CustomLevelDoc {
  const out: CustomLevelDoc = {
    version: doc.version === CUSTOM_LEVEL_V2 ? CUSTOM_LEVEL_V2 : CUSTOM_LEVEL_VERSION,
    id: doc.id,
    name: doc.name,
    theme: doc.theme,
    loadout: [...doc.loadout],
    surface: doc.surface.map((p) => ({ x: p.x, y: p.y })),
    summitX: doc.summitX,
    items: doc.items.map((item) =>
      item.kind === 'triggerPad' && item.targetIds
        ? { ...item, targetIds: [...item.targetIds] }
        : { ...item },
    ),
  };
  if (doc.author !== undefined) out.author = doc.author;
  if (doc.remixOf !== undefined) out.remixOf = { ...doc.remixOf };
  if (doc.look !== undefined) out.look = { ...doc.look };
  if (doc.biomes !== undefined) out.biomes = { ...doc.biomes };
  if (doc.midground !== undefined) {
    out.midground = {
      ...doc.midground,
      ...(doc.midground.cableCar ? { cableCar: { ...doc.midground.cableCar } } : {}),
    };
  }
  if (doc.rules !== undefined) {
    out.rules = {
      ...doc.rules,
      ...(doc.rules.allowedPowers ? { allowedPowers: [...doc.rules.allowedPowers] } : {}),
    };
  }
  if (doc.story !== undefined) out.story = { ...doc.story };
  if (doc.lockedLoadout !== undefined) out.lockedLoadout = doc.lockedLoadout;
  if (doc.verified !== undefined) out.verified = doc.verified;
  if (doc.clearTimeMs !== undefined) out.clearTimeMs = doc.clearTimeMs;
  if (doc.seed !== undefined) out.seed = doc.seed;
  return out;
}
