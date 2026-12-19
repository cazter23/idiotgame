// Mapping between the 2D simulation (px, y down) and the 3D scene (units, y up).
// Gameplay happens on the z = 0 plane; depth is purely visual.

/** Simulation px per three.js unit. */
export const UNIT = 40;

export const toX = (x: number) => x / UNIT;
export const toY = (y: number) => -y / UNIT;
export const toLen = (px: number) => px / UNIT;

export const fromX = (x: number) => x * UNIT;
export const fromY = (y: number) => -y * UNIT;

/** The ground slab runs from BACK_Z (behind the lane) to FRONT_Z (toward the camera). */
export const BACK_Z = -7;
export const FRONT_Z = 2.6;

// Depth lanes (z). Gameplay is on z = 0. Things that move stay near it, and the things that stand still behind it
// each get their own lane, deep enough that nothing walks or rolls through them. Put a new prop in a lane, not on
// top of one:
//   Gary, boulders, a calm bear   z ≥ −0.9 (Gary −0.45..0.75, the biggest boulders ±0.9, the bear −0.8..0.4)
//   shrines                       SHRINE_Z, ±0.35 deep
//   graves                        GRAVE_Z, give or take GRAVE_Z_SPREAD, ±0.12 deep
//   a spooked bear                BEAR_SCARED_Z, ±0.4 deep: it steps back out of Gary's way and turns side-on
//   the summit flag               SUMMIT_FLAG_Z, ±0.15 deep: well behind Gary, so it frames him when he wins
//   trees, rocks and bushes       DECOR_FRONT_Z back to DECOR_BACK_Z
export const BEAR_Z = -0.2;
export const SHRINE_Z = -1.3;
export const GRAVE_Z = -1.95;
export const GRAVE_Z_SPREAD = 0.12;
export const BEAR_SCARED_Z = -2.65;
export const SUMMIT_FLAG_Z = -3.35;
export const DECOR_FRONT_Z = -3.7;
export const DECOR_BACK_Z = -6.5;
