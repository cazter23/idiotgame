import type { TerrainBrushSettings } from './terrain-brush';

export interface SnapSettings {
  enabled: boolean;
  step: number;
  showGrid: boolean;
}

export type RepeatMode = 'spacing' | 'count';
export type RepeatAlign = 'ground' | 'line';

export interface RepeatSettings {
  mode: RepeatMode;
  /** Spacing between copies in 'spacing' mode (px). */
  spacing: number;
  /** Exact number of copies distributed from start to end in 'count' mode. */
  count: number;
  /** 'ground' hugs the mountain contour; 'line' interpolates straight from start to end. */
  align: RepeatAlign;
  /** Per-copy phase offset increment (ms) for timed hazards supporting phaseOffsetMs. */
  phaseStaggerMs: number;
}

export const DEFAULT_SNAP: SnapSettings = { enabled: true, step: 10, showGrid: false };
export const DEFAULT_BRUSH: TerrainBrushSettings = { mode: 'nodes', radius: 140, strength: 0.35 };
export const DEFAULT_REPEAT: RepeatSettings = {
  mode: 'spacing',
  spacing: 220,
  count: 4,
  align: 'ground',
  phaseStaggerMs: 0,
};
export const SNAP_STEP_OPTIONS: readonly number[] = [5, 10, 20, 25, 50, 100];
