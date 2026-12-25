import * as THREE from 'three';
import type { ThermalUpdraft } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for grounded volcanic/canyon thermal updraft fissures & rising air ribbons.
const FISSURE_RIM_GEO = new THREE.CylinderGeometry(0.95, 1.25, 0.34, 10);
const FISSURE_CORE_GEO = new THREE.CylinderGeometry(0.66, 0.78, 0.38, 10);
const RIBBON_GEO = new THREE.BoxGeometry(0.11, 1.35, 0.08);
const EMBER_GEO = new THREE.OctahedronGeometry(0.11, 0);

const RIBBON_COUNT = 5;
const EMBER_COUNT = 6;

/**
 * 3D view for natural rising ThermalUpdraft columns:
 * - Grounded rocky fissure vent nestled flush in the mountain floor
 * - Translucent rising wind ribbons & floating warm embers/sand motes showing the exact lift column
 */
export const UPDRAFT_VIEW: HazardView<ThermalUpdraft> = {
  follow(updraft) {
    const root = new THREE.Group();
    const ox = toX(updraft.x);
    const oy = toY(updraft.groundY);
    const w = toLen(updraft.width);
    const h = toLen(updraft.height);
    const isThermal = updraft.style === 'thermal';

    root.position.set(ox, oy, 0);

    // Grounded rocky vent collar nestled flush into the ground.
    const rim = part(FISSURE_RIM_GEO, isThermal ? 0x3b313a : 0xa36436, { outline: 0.018, castShadow: true });
    rim.scale.set(w * 0.56, 1, 0.85);
    rim.position.set(0, 0.06, -0.05);
    root.add(rim);

    const core = part(FISSURE_CORE_GEO, isThermal ? 0xff7b24 : 0xefc67a, {
      outline: 0.012,
      emissive: isThermal ? 0xb83808 : 0x5c3e14,
      castShadow: false,
    });
    core.scale.set(w * 0.52, 1, 0.82);
    core.position.set(0, 0.08, -0.05);
    root.add(core);

    const ribbonMat = new THREE.MeshBasicMaterial({
      color: isThermal ? 0xffc66e : 0xfff0c2,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: isThermal ? 0xff9436 : 0xf5d68e,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });

    const ribbons: THREE.Mesh[] = [];
    for (let i = 0; i < RIBBON_COUNT; i++) {
      const m = new THREE.Mesh(RIBBON_GEO, ribbonMat);
      m.renderOrder = 3;
      root.add(m);
      ribbons.push(m);
    }

    const embers: THREE.Mesh[] = [];
    for (let i = 0; i < EMBER_COUNT; i++) {
      const m = new THREE.Mesh(EMBER_GEO, emberMat);
      m.renderOrder = 4;
      root.add(m);
      embers.push(m);
    }

    let animT = 0;

    return {
      object: root,
      update(_sim, dt, _t) {
        if (!updraft.frozen) animT += dt;
        const boost = updraft.liftingGary ? 1.45 : 1;
        ribbonMat.opacity = updraft.frozen ? 0.16 : updraft.liftingGary ? 0.52 : 0.32;

        for (let i = 0; i < RIBBON_COUNT; i++) {
          const m = ribbons[i];
          const phase = (animT * 0.85 * boost + i / RIBBON_COUNT) % 1;
          const lane = ((i / (RIBBON_COUNT - 1)) - 0.5) * w * 0.72;
          m.position.set(
            lane + Math.sin(phase * Math.PI * 3 + i) * 0.14,
            0.35 + phase * (h - 0.5),
            ((i % 2) - 0.5) * 0.5,
          );
          const fade = Math.sin(phase * Math.PI);
          m.scale.set(1, 0.7 + fade * 0.8, 1);
        }

        for (let i = 0; i < EMBER_COUNT; i++) {
          const m = embers[i];
          const phase = (animT * 1.15 * boost + i / EMBER_COUNT + 0.17) % 1;
          const ang = animT * 2.2 + i * 1.4;
          m.position.set(
            Math.cos(ang) * w * 0.34,
            0.25 + phase * (h - 0.35),
            Math.sin(ang) * 0.45,
          );
          m.rotation.set(animT * 2 + i, animT * 1.5, 0);
          m.scale.setScalar(0.55 + Math.sin(phase * Math.PI) * 0.65);
        }
      },
      dispose() {
        ribbonMat.dispose();
        emberMat.dispose();
      },
    };
  },
};
