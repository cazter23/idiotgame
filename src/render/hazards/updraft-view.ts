import * as THREE from 'three';
import { LavaPit, type ThermalUpdraft } from '../../sim/hazards';
import { fromX, toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for grounded volcanic/canyon thermal updraft fissures & lava-surface boil rings.
const FISSURE_SKIRT_GEO = new THREE.CylinderGeometry(0.95, 1.62, 2.35, 10);
const FISSURE_APRON_GEO = new THREE.CylinderGeometry(1.12, 1.74, 0.68, 10);
const FISSURE_CORE_GEO = new THREE.CylinderGeometry(0.66, 0.78, 0.38, 10);
const RIM_ROCK_GEO = new THREE.DodecahedronGeometry(0.34, 0);
const LAVA_BOIL_RING_GEO = new THREE.TorusGeometry(0.95, 0.16, 6, 18);
const LAVA_BOIL_DISC_GEO = new THREE.CircleGeometry(0.88, 16);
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

    // Dry-ground volcanic/canyon rocky vent (deeply skirted -2.0u + slope-tilted apron + per-rock grounding).
    const dryGroup = new THREE.Group();
    const rim = part(FISSURE_SKIRT_GEO, rockColor, { outline: 0.018, castShadow: true });
    rim.scale.set(w * 0.56, 1, 0.85);
    rim.position.set(0, -0.98, -0.05);
    const apron = part(FISSURE_APRON_GEO, isThermal ? 0x2b232e : 0x8f552c, { outline: 0.015, castShadow: false });
    apron.scale.set(w * 0.54, 1, 0.88);
    apron.position.set(0, -0.22, -0.05);
    dryGroup.add(rim, apron);

    const rimRocks: Array<{ mesh: THREE.Object3D; dx: number }> = [];
    for (const [fx, fz, sc] of [
      [-0.46, 0.25, 0.98],
      [0.48, -0.2, 0.92],
      [-0.18, -0.45, 0.82],
      [0.22, 0.44, 0.78],
    ] as const) {
      const stone = part(RIM_ROCK_GEO, isThermal ? 0x2f2730 : 0xb87642, { outline: 0.015, castShadow: false });
      stone.position.set(fx * w, 0.08, fz);
      stone.scale.set(sc * 1.18, sc * 0.74, sc);
      dryGroup.add(stone);
      rimRocks.push({ mesh: stone, dx: fx * w });
    }

    const core = part(FISSURE_CORE_GEO, isThermal ? 0xff7b24 : 0xefc67a, {
      outline: 0.012,
      emissive: isThermal ? 0xb83808 : 0x5c3e14,
      castShadow: false,
    });
    core.scale.set(w * 0.5, 1, 0.78);
    core.position.set(0, 0.08, -0.05);
    dryGroup.add(core);
    root.add(dryGroup);

    // Lava-surface mode: turbulent turquoise-gold thermal boil ring riding live on hostPit.currentSurfaceY!
    const lavaBoilGroup = new THREE.Group();
    const boilRing = part(LAVA_BOIL_RING_GEO, 0x26202c, { outline: 0.014, emissive: 0x3b1206, castShadow: false });
    boilRing.rotation.x = Math.PI / 2;
    boilRing.scale.set(w * 0.44, 0.76, 0.75);
    boilRing.position.set(0, 0.06, 0);
    const boilDiscMat = new THREE.MeshBasicMaterial({
      color: 0x62f4e2,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const boilDisc = new THREE.Mesh(LAVA_BOIL_DISC_GEO, boilDiscMat);
    boilDisc.rotation.x = -Math.PI / 2;
    boilDisc.scale.set(w * 0.42, 0.72, 1);
    boilDisc.position.set(0, 0.09, 0);
    const boilInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffe482,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const boilInner = new THREE.Mesh(LAVA_BOIL_DISC_GEO, boilInnerMat);
    boilInner.rotation.x = -Math.PI / 2;
    boilInner.scale.set(w * 0.24, 0.44, 1);
    boilInner.position.set(0, 0.12, 0);
    lavaBoilGroup.add(boilRing, boilDisc, boilInner);
    lavaBoilGroup.visible = false;
    root.add(lavaBoilGroup);

    let initialized = false;
    let hostPit: LavaPit | null = null;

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
      update(sim, dt, t) {
        if (!initialized) {
          initialized = true;
          hostPit = sim.hazardsOf(LavaPit).find((p) => updraft.x >= p.def.x1 && updraft.x <= p.def.x2) ?? null;
          if (hostPit) {
            dryGroup.visible = false;
            lavaBoilGroup.visible = true;
          } else {
            apron.rotation.z = -sim.terrain.slopeAt(updraft.x);
            for (const r of rimRocks) {
              const localY = toY(sim.terrain.heightAt(fromX(ox + r.dx))) - oy;
              r.mesh.position.y = localY + 0.06;
            }
          }
        }
        if (hostPit) {
          root.position.y = toY(hostPit.currentSurfaceY);
          const pulse = 0.92 + 0.14 * Math.sin(t * 7.5 + updraft.id);
          boilDisc.scale.set(w * 0.42 * pulse, 0.72 * pulse, 1);
          boilInner.scale.set(w * 0.24 * (1.06 - (pulse - 0.92)), 0.44 * pulse, 1);
          boilDiscMat.opacity = updraft.frozen ? 0.25 : 0.62;
        }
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
        boilDiscMat.dispose();
        boilInnerMat.dispose();
      },
    };
  },
};
