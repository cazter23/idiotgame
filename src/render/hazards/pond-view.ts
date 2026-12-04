import * as THREE from 'three';
import type { Pond } from '../../sim/hazards';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { makeFish, makeLilypad } from '../models';
import type { HazardView } from './view';

export const POND_VIEW: HazardView<Pond> = {
  build(pond, _sim, { group, decor }) {
    const shape = new THREE.Shape(pond.poly.map((p) => new THREE.Vector2(toX(p.x), toY(p.y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: FRONT_Z - BACK_Z - 0.4, bevelEnabled: false });
    geo.translate(0, 0, BACK_Z + 0.2);
    const water = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x3d8fd6, transparent: true, opacity: 0.55, roughness: 0.15, depthWrite: false }),
    );
    water.renderOrder = 2;
    group.add(water);

    // Floating lilypads near the banks so the pond reads lively without blocking the fish or Gary.
    const surfaceY = toY(pond.def.surfaceY) + 0.03;
    const pads: [number, number, number, number][] = [
      [0.24, -1.5, 1.05, 0.4],
      [0.74, -1.2, 0.9, 2.1],
      [0.32, 1.25, 0.8, 3.8],
    ];
    for (const [frac, z, sc, rot] of pads) {
      const pad = makeLilypad(sc);
      const wx = toX(THREE.MathUtils.lerp(pond.def.x1, pond.def.x2, frac));
      pad.position.set(wx, surfaceY, z);
      pad.rotation.y = rot;
      decor.add(pad);
    }
  },

  // The fish he's diving for, swimming back and forth under the surface.
  follow(pond) {
    const fish = makeFish();
    fish.position.z = 0.4;
    return {
      object: fish,
      update(_sim, _dt, t) {
        const s = Math.sin(t * 0.7);
        fish.position.x = toX(pond.midX) + s * 1.2;
        fish.position.y = toY(pond.def.surfaceY + 45) + Math.sin(t * 2.3) * 0.1;
        fish.rotation.y = Math.cos(t * 0.7) > 0 ? 0 : Math.PI;
      },
    };
  },
};
