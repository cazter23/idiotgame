import Matter from 'matter-js';
import type { LevelDef } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';

/** Every test uses the same seed, so a failure happens the same way every time you run it. */
export const SEED = 1234;

/** A fresh mountain with Gary starting at x (or at base camp). */
export function mountain(at?: number, seed = SEED): Sim {
  return new Sim({ startX: at, seed });
}

/**
 * Tiny flat synthetic LevelDef for isolated hazard/power/sim unit tests, so tuning
 * campaign mountains never breaks unrelated physics tests.
 */
export function makeTestLevel(overrides: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'test-hill',
    name: 'Test Hill',
    subtitle: 'Synthetic test slope.',
    surface: [
      { x: -200, y: 1200 },
      { x: -200, y: 1800 },
      { x: 1400, y: 1800 },
      { x: 1400, y: 1200 },
    ],
    start: { x: 0, y: 1770 },
    summitX: 1100,
    sun: { x: 1250, y: 1450 },
    biomes: { alpineX: 500, ridgeX: 850, blend: 100 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [],
    storms: [],
    ...overrides,
  };
}

/** Tick the sim for up to `seconds` of game time, stopping early once `until` says so. Returns every event seen. */
export function run(sim: Sim, seconds: number, until: (sim: Sim, events: SimEvent[]) => boolean = () => false): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    sim.tick();
    events.push(...sim.drainEvents());
    if (until(sim, events)) break;
  }
  return events;
}

export type DeathEvent = Extract<SimEvent, { type: 'death' }>;

/** Run until Gary dies (or time runs out). */
export function runUntilDeath(sim: Sim, seconds: number): DeathEvent | undefined {
  const events = run(sim, seconds, (_s, e) => e.some((x) => x.type === 'death'));
  return events.find((e): e is DeathEvent => e.type === 'death');
}

export function ticks(sim: Sim, n: number) {
  for (let i = 0; i < n; i++) sim.tick();
}

export function inWorld(sim: Sim, body: Matter.Body) {
  return Matter.Composite.allBodies(sim.world).includes(body);
}
