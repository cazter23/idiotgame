import { sampleSurfaceY, type CustomLevelDoc } from '../sim/custom-level';
import type { Pt } from '../sim/level';
import { SURFACE_Y_MAX, SURFACE_Y_MIN, clamp } from './utils';

export type TerrainBrushMode = 'nodes' | 'raise' | 'lower' | 'smooth' | 'flatten';

export interface TerrainBrushSettings {
  mode: TerrainBrushMode;
  radius: number;
  strength: number;
}

export const TERRAIN_BRUSH_DEFAULTS: TerrainBrushSettings = {
  mode: 'nodes',
  radius: 140,
  strength: 0.35,
};

/**
 * Apply one terrain brush dab to surface nodes. Only Y values move; X ordering,
 * course bounds and summit constraints stay intact.
 */
export function applyTerrainBrush(
  surface: Pt[],
  mode: Exclude<TerrainBrushMode, 'nodes'>,
  centerX: number,
  targetY: number,
  radius: number,
  strength: number,
): boolean {
  const r = Math.max(16, radius);
  const s = clamp(strength, 0.01, 1);
  const snapshot = surface.map((p) => ({ x: p.x, y: p.y }));
  let changed = false;

  // For smoothing, average around a node's neighbourhood inside the footprint.
  const smoothTarget = (index: number): number => {
    const center = snapshot[index];
    if (!center) return 0;
    const window = Math.max(18, r * 0.35);
    let total = 0;
    let weight = 0;
    for (let j = 0; j < snapshot.length; j++) {
      const p = snapshot[j];
      const d = Math.abs(p.x - center.x);
      if (d > window) continue;
      const w = 1 - d / window;
      total += p.y * w;
      weight += w;
    }
    return weight > 0 ? total / weight : center.y;
  };

  for (let i = 0; i < surface.length; i++) {
    const p = surface[i];
    const dx = Math.abs(p.x - centerX);
    if (dx > r) continue;
    const t = 1 - dx / r;
    const falloff = t * t * (3 - 2 * t);
    const delta = s * 80 * falloff;
    if (delta < 0.01) continue;

    if (mode === 'raise') {
      p.y = Math.round(clamp(p.y - delta, SURFACE_Y_MIN, SURFACE_Y_MAX));
      if (p.y !== snapshot[i].y) changed = true;
    } else if (mode === 'lower') {
      p.y = Math.round(clamp(p.y + delta, SURFACE_Y_MIN, SURFACE_Y_MAX));
      if (p.y !== snapshot[i].y) changed = true;
    } else if (mode === 'smooth') {
      const target = smoothTarget(i);
      const next = snapshot[i].y + (target - snapshot[i].y) * s * falloff * 1.5;
      p.y = Math.round(clamp(next, SURFACE_Y_MIN, SURFACE_Y_MAX));
      if (p.y !== snapshot[i].y) changed = true;
    } else if (mode === 'flatten') {
      const next = snapshot[i].y + (targetY - snapshot[i].y) * s * falloff * 1.5;
      p.y = Math.round(clamp(next, SURFACE_Y_MIN, SURFACE_Y_MAX));
      if (p.y !== snapshot[i].y) changed = true;
    }
  }
  return changed;
}

/** Apply a brush dab centered at a world point, deriving flatten target from the surface. */
export function applyTerrainBrushAt(
  doc: CustomLevelDoc,
  settings: TerrainBrushSettings,
  worldX: number,
  targetY?: number,
): boolean {
  if (settings.mode === 'nodes') return false;
  const flattenY = targetY ?? sampleSurfaceY(doc.surface, worldX);
  return applyTerrainBrush(doc.surface, settings.mode, worldX, flattenY, settings.radius, settings.strength);
}
