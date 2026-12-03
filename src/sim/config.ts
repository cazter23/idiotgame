// All the gameplay knobs in one place. The simulation runs in 2D "world px"
// (y points down, Matter.js units) at a fixed 60 ticks per second.
// Nothing in src/sim/ may import three.js or touch the DOM.

export const TICK_MS = 1000 / 60;

/** 10 px of world = 1 metre on the altimeter. */
export const PX_PER_METRE = 10;

export const GARY = {
  /** Collision circle (his torso/hips). The rendered human is taller than this. */
  radius: 16,
  walkSpeed: 1.6,
  obsessSpeed: 2.6,
  hopVelocity: 6.2,
  /** How long he stares at a hazard before charging it (the "tell"). */
  noticeMs: 900,
  /** Time spent unable to reach his obsession before he gives up on it. */
  boredomMs: 4000,
  /** After giving up, how long he ignores that hazard. */
  ignoreMs: 8000,
  /** A sudden change in velocity bigger than this (px/step) kills him. */
  lethalImpact: 12.5,
  dazedMs: 700,
};

export const ENERGY = {
  max: 100,
  regenPerSec: 14,
};

export const POWERS = {
  earth: {
    cost: 30,
    width: 44,
    minHeight: 50,
    maxHeight: 340,
    windupMs: 350,
    riseSpeed: 600, // px per second
    holdMs: 5000,
    sinkSpeed: 140,
    maxActive: 3,
  },
  gust: {
    baseCost: 8,
    costPerStrength: 1.2,
    radius: 150,
    maxStrength: 14,
    strengthPerPx: 0.065,
    cooldownMs: 250,
  },
  boulder: {
    cost: 35,
    radius: 26,
    windupMs: 450,
    density: 0.006,
    /** How far above the ground a god-boulder appears. */
    dropHeight: 520,
  },
};

export const RESPAWN_MS = 2200;

/** Collision categories. */
export const CAT = {
  default: 0x0001,
  bridge: 0x0004,
};
