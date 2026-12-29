// Lazy render-side set-piece views for each mountain director. Every view is loaded through a dynamic
// import so Vite keeps each mountain's set pieces in its own chunk until that mountain is played.

import type { Scene } from 'three';
import type { MountainDirectorKey } from '../sim/mountains';
import type { Sim } from '../sim/sim';
import type { GaryRig } from './gary-model';

export type MountainViewKey = MountainDirectorKey;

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
}

/** View lookup order matches the legacy renderer priority: sunny, blunder, winter, sizzle, mirage, audacity. */
export const MOUNTAIN_VIEW_KEYS: readonly MountainViewKey[] = [
  'sunny',
  'blunder',
  'winter',
  'sizzle',
  'mirage',
  'audacity',
];

export const MOUNTAIN_VIEW_SPECS: Readonly<Record<MountainViewKey, MountainViewSpec>> = {
  sunny: {
    isActive: (sim) => Boolean(sim.sunny),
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
    isActive: (sim) => Boolean(sim.blunder),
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
    isActive: (sim) => Boolean(sim.winter),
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
    isActive: (sim) => Boolean(sim.sizzle),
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
    isActive: (sim) => Boolean(sim.mirage),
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
    isActive: (sim) => Boolean(sim.audacity),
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
