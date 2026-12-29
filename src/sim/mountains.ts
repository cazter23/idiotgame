// Every mountain set-piece director. Each lives in its own file and drives one mountain's authored acts.
// Order matters: the Sim ticks, gusts, resets and dispatches events through this list in order, so adding or
// reordering a director can change deterministic physics. To add a mountain, register its director here.

import { AudacityRun } from './audacity';
import { BlunderRun } from './blunder';
import type { Gary } from './gary';
import type { LevelDef } from './level';
import { MirageRun } from './mirage';
import { SizzleRun } from './sizzle';
import { SunnyRun } from './sunny';
import { WinterRun } from './winter';
import type { Sim, SimEvent } from './sim';

export type MountainDirectorKey = 'sunny' | 'blunder' | 'sizzle' | 'mirage' | 'audacity' | 'winter';

/** Common live hooks the Sim calls on each active mountain's set-piece director. */
export interface MountainDirector {
  tick(): void;
  gust(x: number, y: number, dx: number, dy: number, strength: number): void;
  reset(x: number): void;
  onEvent?(event: SimEvent): void;
  unsafeCheckpoint?(x: number): boolean;
  readonly ride?: unknown;
  wreck?(g?: Gary): boolean;
}

/** One mountain director kind: whether a level enables it, and how to construct it for a Sim. */
export interface MountainDirectorType {
  readonly key: MountainDirectorKey;
  /** Build this mountain's director for `level`, or undefined when the level doesn't enable it. */
  fromLevel(sim: Sim, level: LevelDef): MountainDirector | undefined;
}

/** Every mountain set-piece director in deterministic simulation tick order. */
export const MOUNTAIN_DIRECTORS: readonly MountainDirectorType[] = [
  {
    key: 'sunny',
    fromLevel: (sim, level) => (level.sunny ? new SunnyRun(sim) : undefined),
  },
  {
    key: 'blunder',
    fromLevel: (sim, level) => (level.blunder ? new BlunderRun(sim) : undefined),
  },
  {
    key: 'sizzle',
    fromLevel: (sim, level) => (level.sizzle ? new SizzleRun(sim) : undefined),
  },
  {
    key: 'mirage',
    fromLevel: (sim, level) => (level.mirage ? new MirageRun(sim) : undefined),
  },
  {
    key: 'audacity',
    fromLevel: (sim, level) => (level.audacity ? new AudacityRun(sim) : undefined),
  },
  {
    key: 'winter',
    fromLevel: (sim, level) => (level.resort ? new WinterRun(sim) : undefined),
  },
];
