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
