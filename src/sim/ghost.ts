import type { GhostSample } from './sim';

export interface GhostPoint {
  x: number;
  y: number;
  vx: number;
  facing: 1 | -1;
  finished: boolean;
}

/** Linearly interpolate the ghost trail at timeMs, clamping before the start and after the finish. */
export function sampleGhostAt(samples: readonly GhostSample[], timeMs: number): GhostPoint | null {
  if (samples.length === 0) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (timeMs < first[0]) {
    return { x: first[1], y: first[2], vx: 0, facing: 1, finished: false };
  }
  if (timeMs >= last[0]) {
    return { x: last[1], y: last[2], vx: 0, facing: 1, finished: true };
  }
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid][0] <= timeMs) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b[0] - a[0];
  const u = span > 0 ? Math.max(0, Math.min(1, (timeMs - a[0]) / span)) : 1;
  const x = a[1] + (b[1] - a[1]) * u;
  const y = a[2] + (b[2] - a[2]) * u;
  const vx = span > 0 ? (b[1] - a[1]) / (span / 1000) : 0;
  const facing: 1 | -1 = b[1] < a[1] - 0.5 ? -1 : 1;
  return { x, y, vx, facing, finished: false };
}
