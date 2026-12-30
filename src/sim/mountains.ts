// Every mountain set-piece director. Each lives in its own file and drives one mountain's authored acts.
// Order matters: the Sim ticks, gusts, resets and dispatches events through this list in order, so adding or
// reordering a director can change deterministic physics. To add a mountain, register its director here.

import { AudacityRun } from './audacity';
import { BlunderRun } from './blunder';
import type { PlayerSlot } from './coop';
import type { Gary } from './gary';
import type { LevelDef } from './level';
import { audacity } from './levels/mt-audacity';
import { resort } from './levels/resort';
import { MirageRun } from './mirage';
import type { PowerKind } from './powers';
import { SizzleRun } from './sizzle';
import { SunnyRun } from './sunny';
import { WinterRun } from './winter';
import type { Sim, SimEvent } from './sim';

export type BuiltInMountainDirectorKey = 'sunny' | 'blunder' | 'sizzle' | 'mirage' | 'audacity' | 'winter';
export type MountainDirectorKey = BuiltInMountainDirectorKey | (string & {});

/** Per-mountain summit climax timings; `customFinale` opts out of the generic summit chatter/framing. */
export interface SummitClimaxConfig {
  readonly climaxMs: number;
  readonly postBoopMs: number;
  readonly maxClimaxMs: number;
  readonly customFinale?: boolean;
}

/** Common live hooks the Sim calls on each active mountain's set-piece director. */
export interface MountainDirector {
  tick(): void;
  gust(x: number, y: number, dx: number, dy: number, strength: number): void;
  reset(x: number): void;
  onEvent?(event: SimEvent): void;
  unsafeCheckpoint?(x: number): boolean;
  readonly ride?: unknown;
  wreck?(g?: Gary): boolean;
  applyGravityOverride?(): void;
  shouldPhaseOneWay?(g: Gary): boolean;
  onPowerUsed?(kind: PowerKind, actor?: PlayerSlot): void;
  extraGravePitSpans?(): readonly { x1: number; x2: number }[];
  readonly summitConfig?: Partial<SummitClimaxConfig>;
}

/** One mountain director kind: whether a level enables it, and how to construct it for a Sim. */
export interface MountainDirectorType {
  readonly key: MountainDirectorKey;
  /** Build this mountain's director for `level`, or undefined when the level doesn't enable it. */
  fromLevel(sim: Sim, level: LevelDef): MountainDirector | undefined;
  /** Extra pit spans `findSafeWarpX` must avoid for `level`, without instantiating a `Sim`. */
  warpPitSpans?(level: Partial<LevelDef>): readonly { x1: number; x2: number }[];
}

/** Every built-in mountain set-piece director in deterministic simulation tick order. */
export const MOUNTAIN_DIRECTORS: readonly (MountainDirectorType & { readonly key: BuiltInMountainDirectorKey })[] = [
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
    warpPitSpans: (level) => (level.audacity ? audacity.voids : []),
  },
  {
    key: 'winter',
    fromLevel: (sim, level) => (level.resort ? new WinterRun(sim) : undefined),
    warpPitSpans: (level) =>
      level.resort
        ? [
            ...resort.gaps.map(([x1, x2]) => ({ x1, x2 })),
            { x1: resort.lake.x, x2: resort.lake.x + resort.lake.width * resort.lake.count },
          ]
        : [],
  },
];

const registeredDirectors: MountainDirectorType[] = [...MOUNTAIN_DIRECTORS];

/** Every registered director (built-ins first in tick order, then custom registrations in registration order). */
export function getMountainDirectors(): readonly MountainDirectorType[] {
  return [...registeredDirectors];
}

/** Register an expansion mountain director; returns an idempotent unregister function. */
export function registerMountainDirector(type: MountainDirectorType): () => void {
  if (registeredDirectors.some((candidate) => candidate.key === type.key)) {
    throw new Error(`Mountain director already registered: ${type.key}`);
  }
  registeredDirectors.push(type);
  let registered = true;
  return () => {
    if (!registered) return;
    registered = false;
    const index = registeredDirectors.indexOf(type);
    if (index >= 0) registeredDirectors.splice(index, 1);
  };
}
