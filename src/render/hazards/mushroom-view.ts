import * as THREE from 'three';
import type { BounceMushroom } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for rooted bouncy Giant Jungle Mushrooms on Mt. Sizzle.
const ROOT_SKIRT_GEO = new THREE.CylinderGeometry(0.42, 0.65, 0.78, 10);
const STALK_GEO = new THREE.CylinderGeometry(0.32, 0.44, 0.72, 10);
const COLLAR_GEO = new THREE.TorusGeometry(0.46, 0.12, 7, 14);
const CAP_GEO = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
const GILL_GEO = new THREE.CylinderGeometry(0.92, 0.48, 0.14, 14);
const SPOT_GEO = new THREE.SphereGeometry(0.14, 8, 6);

const SPOT_OFFSETS: readonly [number, number, number][] = [
  [-0.45, 0.46, 0.52],
  [0.42, 0.48, 0.5],
  [0.02, 0.68, 0.44],
  [-0.58, 0.3, -0.18],
  [0.54, 0.32, -0.22],
  [0.0, 0.76, -0.1],
];

/**
 * 3D view for rooted bouncy Giant Jungle Mushrooms:
 * - Creamy stalk & mossy base ring planted squarely in the jungle floor
 * - Vibrant coral-red spotted cap with juicy squash-and-stretch spring recoil on bounce
 */
export const MUSHROOM_VIEW: HazardView<BounceMushroom> = {
  follow(mush) {
    const root = new THREE.Group();
    const ox = toX(mush.x);
    const oy = toY(mush.groundY);
    const capR = toLen(mush.radius);

    root.position.set(ox, oy, 0);

    // Deep mossy root skirt extending -0.65u underground so steep 22 deg volcano slopes never leave gaps.
    const rootSkirt = part(ROOT_SKIRT_GEO, 0x26753f, { outline: 0.015, castShadow: false });
    rootSkirt.scale.set(capR * 0.85, 1, capR * 0.85);
    rootSkirt.position.set(0, -0.32, 0);
    root.add(rootSkirt);

    // Mossy root collar grounded flush in the soil.
    const collar = part(COLLAR_GEO, 0x2c8a4b, { outline: 0.014, castShadow: false });
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(capR * 0.85, capR * 0.85, 0.8);
    collar.position.set(0, 0.06, 0);
    root.add(collar);

    const springGroup = new THREE.Group();

    const stalk = part(STALK_GEO, 0xf2e4c4, { outline: 0.018, castShadow: true });
    stalk.scale.set(capR * 0.85, 1, capR * 0.85);
    stalk.position.set(0, 0.36, 0);
    springGroup.add(stalk);

    const gill = part(GILL_GEO, 0xe2c794, { outline: 0.012, castShadow: false });
    gill.scale.set(capR, 1, capR * 0.88);
    gill.position.set(0, 0.64, 0);
    springGroup.add(gill);

    const cap = part(CAP_GEO, 0xe84a3c, { outline: 0.022, emissive: 0x3b0f0a, castShadow: true });
    cap.scale.set(capR * 1.05, capR * 0.72, capR * 0.92);
    cap.position.set(0, 0.62, 0);
    springGroup.add(cap);

    for (const [sx, sy, sz] of SPOT_OFFSETS) {
      const spot = part(SPOT_GEO, 0xfff5d6, { outline: 0.008, castShadow: false });
      spot.scale.set(capR * 0.95, capR * 0.65, capR * 0.95);
      spot.position.set(sx * capR * 0.95, 0.62 + sy * capR * 0.68, sz * capR * 0.82);
      springGroup.add(spot);
    }

    root.add(springGroup);

    return {
      object: root,
      update(sim, _dt, t) {
        root.rotation.z = (mush.def.y !== undefined ? 0 : -sim.slopeAt(mush.x)) * 0.32;
        if (mush.squash > 0.001) {
          // Bouncy damped overshoot wobble after Gary springs off the cap.
          const s = mush.squash;
          const wave = Math.sin(s * Math.PI * 3.5) * s;
          springGroup.scale.set(1 + 0.3 * s - 0.14 * wave, 1 - 0.36 * s + 0.22 * wave, 1 + 0.24 * s);
        } else {
          // Subtle living jungle idle breath.
          const breath = Math.sin(t * 2.1 + mush.id) * 0.025;
          springGroup.scale.set(1 + breath, 1 - breath * 0.8, 1);
        }
      },
    };
  },
};
