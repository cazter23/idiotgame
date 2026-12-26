import type * as THREE from 'three';
import type { BoulderSkinId, PowerFxId } from '../../sim/citations';
import type { Sim } from '../../sim/sim';
import type { Hazard } from '../../sim/hazards';
import type { BiomeMap } from '../biomes';

/** Where a hazard's view puts the things that never move. */
export interface StaticScene {
  /** Drawn as they are (water, ropes...). */
  group: THREE.Group;
  /** Merged into a few draw calls once the world is built: only for things that never move or change. */
  decor: THREE.Group;
  /** Biome ranges for the active mountain. */
  biomes: BiomeMap;
  /** Register a cleanup callback run when switching to a different mountain. */
  onDispose(fn: () => void): void;
}

/** The moving part of one hazard's look. Made when the hazard first appears, dropped when it's gone. */
export interface Follower {
  readonly object: THREE.Object3D;
  /** `alpha` is how far the screen is between the last two sim ticks (see Sim.poseBetweenTicks). */
  update(sim: Sim, dt: number, t: number, alpha: number, reducedMotion?: boolean): void;
  /** Free anything it made just for itself (shared shapes and materials stay). */
  dispose?(): void;
}

/**
 * How one kind of hazard looks. The world view asks each hazard's view for these, so it never needs to know
 * which hazards exist. Read the hazard's state; never change it (the sim owns it).
 */
export interface HazardView<H extends Hazard> {
  /** Build what never moves (water, spikes, a bridge), once, for each of the level's hazards of this kind. */
  build?(h: H, sim: Sim, scene: StaticScene): void;
  /** The moving part that follows one hazard: a bear, a rolling rock, the pond's fish. Made again every climb. */
  follow?(h: H, biomes?: BiomeMap, powerFxId?: PowerFxId, boulderSkinId?: BoulderSkinId): Follower;
  /** Where the danger line points when Gary's going for it, if not at its lure point (three.js units). */
  dangerPoint?(h: H): { x: number; y: number; z: number };
}
