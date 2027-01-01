// Every mountain set-piece director. Each lives in its own file and drives one mountain's authored acts.
// Order matters: the Sim ticks, gusts, resets and dispatches events through this list in order, so adding or
// reordering a director can change deterministic physics. To add a mountain, register its director here.

import { AudacityRun } from './audacity';
import { BlunderRun } from './blunder';
import { WIPEOUT } from './config';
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

/** Behavioral options for world-space avalanches on a mountain (defaults to classic 'burial'). */
export interface AvalancheBehavior {
  /** `'chase'` carries Gary along the wave face with progressive burial; `'burial'` engulfs on unsheltered contact. */
  readonly mode: 'chase' | 'burial';
  /** Ravine/gap x-spans that the snow wave bridges smoothly at lip height instead of dropping to the floor. */
  readonly bridgeGapSpans?: readonly (readonly [number, number, ...number[]])[];
}

/** Drop/void span that directional eviction hazards (e.g. WingedHallMonitor) can aim knockbacks toward. */
export interface PuntTargetSpan {
  readonly x1: number;
  readonly x2: number;
  readonly deckY: number;
}

/** Downhill ski-trial physics options (e.g. Mt. Wipeout summit jump lip and launch rules). */
export interface TrialPhysicsConfig {
  readonly jumpLipX: number;
  /** Minimum horizontal speed required to trigger the summit lip jump (uses `>` when 0, `>=` when positive). */
  readonly minJumpSpeed: number;
  /** Minimum horizontal launch velocity applied at the lip. */
  readonly minLaunchVx: number;
}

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
  isRiding?(g: Gary): boolean;
  wreck?(g?: Gary): boolean;
  applyGravityOverride?(): void;
  shouldPhaseOneWay?(g: Gary): boolean;
  onPowerUsed?(kind: PowerKind, actor?: PlayerSlot): void;
  extraGravePitSpans?(): readonly { x1: number; x2: number }[];
  /** Optional avalanche behavioral overrides for this mountain. */
  readonly avalancheBehavior?: AvalancheBehavior;
  /** Optional void/drop spans that knockback hazards (e.g. HallMonitor) can aim evictions toward. */
  puntTargetSpans?(): readonly PuntTargetSpan[];
  /** Optional ski-trial locomotion overrides for Gary on this mountain. */
  readonly trialPhysics?: TrialPhysicsConfig;
  /** Optional compact contextual HUD cue; the first active director with a truthy value wins. */
  readonly guidance?: string | null;
  readonly summitConfig?: Partial<SummitClimaxConfig>;
}

/** One mountain director kind: whether a level enables it, and how to construct it for a Sim. */
export interface MountainDirectorType {
  readonly key: MountainDirectorKey;
  /** Build this mountain's director for `level`, or undefined when the level doesn't enable it. */
  fromLevel(sim: Sim, level: LevelDef): MountainDirector | undefined;
  /** Extra pit spans `findSafeWarpX` must avoid for `level`, without instantiating a `Sim`. */
  warpPitSpans?(level: Partial<LevelDef>): readonly { x1: number; x2: number }[];
  /** Optional avalanche behavioral overrides resolved from `level` before hazards instantiate. */
  avalancheBehavior?(level: Partial<LevelDef>): AvalancheBehavior | undefined;
  /** Optional void/drop spans for eviction-aiming hazards resolved from `level`. */
  puntTargetSpans?(level: Partial<LevelDef>): readonly PuntTargetSpan[];
  /** Optional ski-trial locomotion overrides resolved from `level`. */
  trialPhysics?(level: Partial<LevelDef>): TrialPhysicsConfig | undefined;
}

const WINTER_AVALANCHE_BEHAVIOR: AvalancheBehavior = {
  mode: 'chase',
  bridgeGapSpans: resort.gaps,
};

const WINTER_TRIAL_PHYSICS: TrialPhysicsConfig = {
  jumpLipX: resort.summitLip,
  minJumpSpeed: 0,
  // Read live so ?tune edits to WIPEOUT.summitSpeed take effect immediately.
  get minLaunchVx() {
    return WIPEOUT.summitSpeed;
  },
};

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
    puntTargetSpans: (level) => (level.audacity ? audacity.voids : []),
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
    avalancheBehavior: (level) => (level.resort ? WINTER_AVALANCHE_BEHAVIOR : undefined),
    trialPhysics: (level) => (level.resort ? WINTER_TRIAL_PHYSICS : undefined),
  },
];

const registeredDirectors: MountainDirectorType[] = [...MOUNTAIN_DIRECTORS];

/** Every registered director (built-ins first in tick order, then custom registrations in registration order). */
export function getMountainDirectors(): readonly MountainDirectorType[] {
  return [...registeredDirectors];
}

/** Resolve avalanche flow behavior from active directors or registered director types for `level`. */
export function resolveAvalancheBehavior(
  level: Partial<LevelDef>,
  directors?: readonly MountainDirector[],
): AvalancheBehavior | undefined {
  if (directors) {
    for (const director of directors) {
      if (director.avalancheBehavior) return director.avalancheBehavior;
    }
  }
  for (const type of registeredDirectors) {
    const behavior = type.avalancheBehavior?.(level);
    if (behavior) return behavior;
  }
  return undefined;
}

/** Resolve eviction punt target spans (voids/drops) from active directors and registered director types. */
export function resolvePuntTargetSpans(
  level: Partial<LevelDef>,
  directors?: readonly MountainDirector[],
): PuntTargetSpan[] {
  const spans: PuntTargetSpan[] = [];
  if (directors) {
    for (const director of directors) {
      const dynamic = director.puntTargetSpans?.();
      if (dynamic && dynamic.length > 0) spans.push(...dynamic);
    }
  }
  for (const type of registeredDirectors) {
    const staticSpans = type.puntTargetSpans?.(level);
    if (staticSpans && staticSpans.length > 0) spans.push(...staticSpans);
  }
  return spans;
}

/** Resolve ski-trial physics options from active directors or registered director types for `level`. */
export function resolveTrialPhysics(
  level: Partial<LevelDef>,
  directors?: readonly MountainDirector[],
): TrialPhysicsConfig | undefined {
  if (directors) {
    for (const director of directors) {
      if (director.trialPhysics) return director.trialPhysics;
    }
  }
  for (const type of registeredDirectors) {
    const cfg = type.trialPhysics?.(level);
    if (cfg) return cfg;
  }
  return undefined;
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
