import type { TerrainBrushSettings } from './terrain-brush';

export interface SnapSettings {
  enabled: boolean;
  step: number;
  showGrid: boolean;
}

export interface RepeatSettings {
  spacing: number;
  maxCount: number;
}

export const DEFAULT_SNAP: SnapSettings = { enabled: true, step: 10, showGrid: false };
export const DEFAULT_BRUSH: TerrainBrushSettings = { mode: 'nodes', radius: 140, strength: 0.35 };
export const DEFAULT_REPEAT: RepeatSettings = { spacing: 220, maxCount: 12 };
export const SNAP_STEP_OPTIONS: readonly number[] = [5, 10, 20, 25, 50, 100];
