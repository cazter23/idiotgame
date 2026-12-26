import * as THREE from 'three';
import type { ThermalUpdraft } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for grounded volcanic/canyon thermal updraft fissures & curved air streams.
const FISSURE_SKIRT_GEO = new THREE.CylinderGeometry(0.95, 1.48, 1.15, 10);
const FISSURE_CORE_GEO = new THREE.CylinderGeometry(0.66, 0.78, 0.38, 10);
const RIM_ROCK_GEO = new THREE.DodecahedronGeometry(0.32, 0);
const SWIRL_ARC_GEO = new THREE.TorusGeometry(0.5, 0.055, 6, 16, Math.PI * 1.15);
const EMBER_GEO = new THREE.OctahedronGeometry(0.11, 0);

const SWIRL_COUNT = 6;
const EMBER_COUNT = 7;

/**
 * 3D view for natural rising ThermalUpdraft columns:
 * - Deeply skirted rocky fissure vent ringed with stones (never floats on 27 deg canyon slopes!)
 * - Curved rising wind-swirl arcs & floating warm embers/sand motes matching the lift column width
 */
export const UPDRAFT_VIEW: HazardView<ThermalUpdraft> = {
  follow(updraft) {
    const root = new THREE.Group();
    const ox = toX(updraft.x);
    const oy = toY(updraft.groundY);
    const w = toLen(updraft.width);
    const h = toLen(updraft.height);
    const isThermal = updraft.style === 'thermal';
    const rockColor = isThermal ? 0x3b313a : 0xa36436;

    root.position.set(ox, oy, 0);

    // Deep buried rocky vent collar extending -0.95u underground so steep slopes never show gaps.
    const rim = part(FISSURE_SKIRT_GEO, rockColor, { outline: 0.018, castShadow: true });
    rim.scale.set(w * 0.56, 1, 0.85);
    rim.position.set(0, -0.38, -0.05);
    root.add(rim);

    for (const [fx, fz, sc] of [
      [-0.46, 0.25, 0.95],
      [0.48, -0.2, 0.9],
      [-0.18, -0.45, 0.78],
      [0.22, 0.44, 0.74],
    ] as const) {
      const stone = part(RIM_ROCK_GEO, isThermal ? 0x2f2730 : 0xb87642, { outline: 0.015, castShadow: false });
      stone.position.set(fx * w, 0.08, fz);
      stone.scale.set(sc * 1.15, sc * 0.7, sc);
      root.add(stone);
    }

    const core = part(FISSURE_CORE_GEO, isThermal ? 0xff7b24 : 0xefc67a, {
      outline: 0.012,
      emissive: isThermal ? 0xb83808 : 0x5c3e14,
      castShadow: false,
    });
    core.scale.set(w * 0.5, 1, 0.78);
    core.position.set(0, 0.08, -0.05);
    root.add(core);

    const swirlMat = new THREE.MeshBasicMaterial({
      color: isThermal ? 0xffd07d : 0xfff3cc,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: isThermal ? 0xff9436 : 0xf5d68e,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });

    // Curved rising helical wind ribbons replacing stiff vertical sticks.
    const swirls: THREE.Mesh[] = [];
    for (let i = 0; i < SWIRL_COUNT; i++) {
      const m = new THREE.Mesh(SWIRL_ARC_GEO, swirlMat);
      m.renderOrder = 3;
      root.add(m);
      swirls.push(m);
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
        swirlMat.opacity = updraft.frozen ? 0.16 : updraft.liftingGary ? 0.58 : 0.36;

        for (let i = 0; i < SWIRL_COUNT; i++) {
          const m = swirls[i];
          const phase = (animT * 0.72 * boost + i / SWIRL_COUNT) % 1;
          const fade = Math.sin(phase * Math.PI);
          const rScale = w * (0.48 + 0.16 * phase);
          m.position.set(
            Math.sin(phase * Math.PI * 2 + i * 1.3) * 0.16,
            0.3 + phase * (h - 0.45),
            0,
          );
          m.rotation.set(Math.PI * 0.42, 0, animT * 3.2 * (i % 2 ? 1 : -1) + i * 1.1);
          m.scale.set(rScale * (0.7 + 0.35 * fade), rScale * 0.65 * (0.7 + 0.35 * fade), 1);
        }

        for (let i = 0; i < EMBER_COUNT; i++) {
          const m = embers[i];
          const phase = (animT * 1.15 * boost + i / EMBER_COUNT + 0.17) % 1;
          const ang = animT * 2.4 + i * 1.4;
          m.position.set(
            Math.cos(ang) * w * 0.42,
            0.25 + phase * (h - 0.35),
            Math.sin(ang) * 0.45,
          );
          m.rotation.set(animT * 2 + i, animT * 1.5, 0);
          m.scale.setScalar(0.55 + Math.sin(phase * Math.PI) * 0.65);
        }
      },
      dispose() {
        swirlMat.dispose();
        emberMat.dispose();
      },
    };
  },
};
