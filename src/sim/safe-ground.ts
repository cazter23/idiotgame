import type { LevelDef } from './level';
import { getMountainDirectors } from './mountains';

/**
 * Adjust a desired rubber-band warp X coordinate so it avoids landing directly inside a pond,
 * chasm, lava pit, quicksand pit, or sky void, while staying inside `[minX, maxX]`.
 */
export function findSafeWarpX(
  level: Pick<LevelDef, 'ponds' | 'chasms' | 'lavaPits' | 'quicksands'> & Partial<LevelDef>,
  desiredX: number,
  minX: number,
  maxX: number,
): number {
  const lo = Math.min(minX, maxX);
  const hi = Math.max(minX, maxX);
  const clamp = (x: number) => Math.max(lo, Math.min(hi, x));
  const directorPits = getMountainDirectors().flatMap((type) => type.warpPitSpans?.(level) ?? []);
  const pits: ReadonlyArray<{ x1: number; x2: number }> = [
    ...level.ponds,
    ...level.chasms,
    ...(level.lavaPits ?? []),
    ...(level.quicksands ?? []),
    ...directorPits,
  ];
  const isUnsafe = (x: number) => pits.some((pit) => x > pit.x1 - 22 && x < pit.x2 + 22);

  let candidate = clamp(desiredX);
  if (!isUnsafe(candidate)) return candidate;

  // First try stepping cleanly onto the nearest rim of any overlapping pit.
  for (const pit of pits) {
    if (candidate > pit.x1 - 22 && candidate < pit.x2 + 22) {
      const leftRim = clamp(pit.x1 - 28);
      const rightRim = clamp(pit.x2 + 28);
      if (leftRim >= lo && !isUnsafe(leftRim)) return leftRim;
      if (rightRim <= hi && !isUnsafe(rightRim)) return rightRim;
    }
  }

  // Fallback scan outward in 32 px increments within [lo, hi].
  for (let delta = 32; delta <= Math.max(256, hi - lo); delta += 32) {
    const back = clamp(candidate - delta);
    if (!isUnsafe(back)) return back;
    const fwd = clamp(candidate + delta);
    if (!isUnsafe(fwd)) return fwd;
  }
  return candidate;
}
