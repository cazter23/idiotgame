// Lazy render-side set-piece views for each mountain director. Every view is loaded through a dynamic
// import so Vite keeps each mountain's set pieces in its own chunk until that mountain is played.
// Synchronous camera/weather presentation hooks live in `mountain-presentation.ts` (no heavy view imports).

import type { Scene } from 'three';
import type { BuiltInMountainDirectorKey, MountainDirectorKey } from '../sim/mountains';
import type { Sim } from '../sim/sim';
import type { GaryRig } from './gary-model';
import {
  createAudacityPresentation,
  createBlunderPresentation,
  createMiragePresentation,
  createSizzlePresentation,
  createSunnyPresentation,
  createWinterPresentation,
  type MountainPresentation,
} from './mountain-presentation';

export type MountainViewKey = MountainDirectorKey;

/** The six built-in mountain view keys, in renderer lookup priority order. */
export type BuiltInMountainViewKey = BuiltInMountainDirectorKey;

/** Per-frame state shared by the active mountain's set-piece view. */
export interface MountainViewContext {
  readonly rig: GaryRig;
  readonly rig2?: GaryRig;
  readonly title: boolean;
  readonly alpha: number;
  readonly reducedMotion: boolean;
  /** Subtle ambient set-piece animation is allowed (reduced motion off and quality above low). */
  readonly animate: boolean;
  readonly holdPorch: boolean;
}

/** A mountain's authored 3D set pieces, updated from simulation state each frame. */
export interface MountainView {
  update(sim: Sim, ctx: MountainViewContext): void;
  dispose?(): void;
}

export interface MountainViewSpec {
  /** Whether this mountain's director is active on the simulation. */
  isActive(sim: Sim): boolean;
  /** Lazily import and mount this mountain's set-piece view. */
  load(scene: Scene): Promise<MountainView>;
  /** Build this mountain's synchronous presentation hooks for `sim`, when it has any. */
  createPresentation?(sim: Sim): MountainPresentation;
}

/** View lookup order matches the legacy renderer priority: sunny, blunder, winter, sizzle, mirage, audacity. */
export const MOUNTAIN_VIEW_KEYS: readonly BuiltInMountainViewKey[] = [
  'sunny',
  'blunder',
  'winter',
  'sizzle',
  'mirage',
  'audacity',
];

export const MOUNTAIN_VIEW_SPECS: Readonly<Record<BuiltInMountainViewKey, MountainViewSpec>> = {
  sunny: {
    isActive: (sim) => Boolean(sim.getDirector('sunny')),
    createPresentation: createSunnyPresentation,
    async load(scene) {
      const { SunnyView } = await import('./sunny-view');
      const view = new SunnyView(scene);
      return {
        update(sim, ctx) {
          view.update(sim, ctx.title, ctx.title ? 1 : ctx.alpha);
        },
        dispose: () => view.dispose(),
      };
    },
  },
  blunder: {
    isActive: (sim) => Boolean(sim.getDirector('blunder')),
    createPresentation: createBlunderPresentation,
    async load(scene) {
      const { BlunderView } = await import('./blunder-view');
      const view = new BlunderView(scene);
      return {
        update(sim, ctx) {
          view.update(sim, ctx.rig, ctx.title, ctx.title ? 1 : ctx.alpha, ctx.reducedMotion, ctx.rig2);
        },
        dispose: () => view.dispose(),
      };
    },
  },
  winter: {
    isActive: (sim) => Boolean(sim.getDirector('winter')),
    createPresentation: createWinterPresentation,
    async load(scene) {
      const { WinterView } = await import('./winter-view');
      const view = new WinterView(scene);
      return {
        update(sim, ctx) {
          view.update(sim, ctx.rig, ctx.title, ctx.title ? 1 : ctx.alpha, ctx.rig2);
        },
        dispose: () => view.dispose(),
      };
    },
  },
  sizzle: {
    isActive: (sim) => Boolean(sim.getDirector('sizzle')),
    createPresentation: createSizzlePresentation,
    async load(scene) {
      const { SizzleView } = await import('./sizzle-view');
      const view = new SizzleView(scene);
      return {
        update(sim, ctx) {
          view.update(sim, ctx.title, ctx.title ? 1 : ctx.alpha, ctx.animate);
        },
        dispose: () => view.dispose(),
      };
    },
  },
  mirage: {
    isActive: (sim) => Boolean(sim.getDirector('mirage')),
    createPresentation: createMiragePresentation,
    async load(scene) {
      const { MirageView } = await import('./mirage-view');
      const view = new MirageView(scene);
      return {
        update(sim, ctx) {
          view.update(sim, ctx.title, ctx.animate);
        },
        dispose: () => view.dispose(),
      };
    },
  },
  audacity: {
    isActive: (sim) => Boolean(sim.getDirector('audacity')),
    createPresentation: createAudacityPresentation,
    async load(scene) {
      const { AudacityView } = await import('./audacity-view');
      const view = new AudacityView(scene);
      return {
        update(sim, ctx) {
          view.update(sim, ctx.title, ctx.reducedMotion, ctx.holdPorch);
        },
        dispose: () => view.dispose(),
      };
    },
  },
};

const registeredViews = new Map<MountainViewKey, MountainViewSpec>(
  MOUNTAIN_VIEW_KEYS.map((key) => [key, MOUNTAIN_VIEW_SPECS[key]]),
);

/** Every registered view spec in lookup priority order: built-ins first, then custom registrations. */
export function getMountainViewEntries(): readonly (readonly [MountainViewKey, MountainViewSpec])[] {
  return [...registeredViews.entries()];
}

/** Return synchronous presentation hooks for every active mountain director on `sim`, in priority order. */
export function getActiveMountainPresentations(sim: Sim): readonly MountainPresentation[] {
  const out: MountainPresentation[] = [];
  for (const [, spec] of registeredViews) {
    if (spec.isActive(sim) && spec.createPresentation) out.push(spec.createPresentation(sim));
  }
  return out;
}

/** Register an expansion mountain view; returns an idempotent unregister function. */
export function registerMountainView(key: MountainViewKey, spec: MountainViewSpec): () => void {
  if (registeredViews.has(key)) throw new Error(`Mountain view already registered: ${key}`);
  registeredViews.set(key, spec);
  let registered = true;
  return () => {
    if (!registered) return;
    registered = false;
    if (registeredViews.get(key) === spec) registeredViews.delete(key);
  };
}
