import * as THREE from 'three';
import type { GarySkinId } from '../sim/citations';
import type { Sim } from '../sim/sim';
import { makeBoot, makeHat } from './gary-model';
import { toX, toY } from './coords';

/**
 * Lost beanies and boots lying on the mountain (sim: Souvenir). Each is an outer
 * group that follows the physics body, with the model offset inside it so the
 * model's origin lines up with the body's centre of mass.
 */
export class SouvenirView {
  private group = new THREE.Group();
  private items = new Map<number, THREE.Group>();
  private live = new Set<number>();
  private skinId: GarySkinId = 'classic';

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  clear() {
    this.group.clear();
    this.items.clear();
  }

  dispose() {
    this.clear();
    this.group.removeFromParent();
  }

  setSkin(skinId: GarySkinId) {
    // Existing litter keeps the outfit it was lost in; future souvenirs use the new skin.
    this.skinId = skinId;
  }

  update(sim: Sim) {
    const live = this.live;
    live.clear();
    for (const s of sim.souvenirs) {
      live.add(s.id);
      let g = this.items.get(s.id);
      if (!g) {
        g = new THREE.Group();
        if (s.kind === 'beanie') {
          // The sim's dome has its centroid ~3.8 px above the rim; the model's origin is the rim.
          const m = makeHat(this.skinId);
          m.position.y = -0.095;
          g.add(m);
        } else {
          const m = makeBoot(this.skinId);
          m.scale.setScalar(1.2);
          m.rotation.y = Math.PI / 2; // long side along the slope
          g.add(m);
        }
        this.group.add(g);
        this.items.set(s.id, g);
      }
      g.position.set(toX(s.body.position.x), toY(s.body.position.y), 0.2);
      g.rotation.z = -s.body.angle;
    }
    for (const [id, g] of this.items) {
      if (live.has(id)) continue;
      this.group.remove(g);
      this.items.delete(id);
    }
  }
}
