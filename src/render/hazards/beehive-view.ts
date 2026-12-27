import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Beehive } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { getOutlineGeo, getOutlineMat, toon } from '../materials';
import { COLORS, makeBeehive } from '../models';
import { resolveTheme } from '../themes';
import type { HazardView } from './view';

const POOL_SIZE = 14;
const SCATTER_MS = 550;
const KNOCK_DROP_MS = 650;

// Shared instanced bee geometries (4 draw calls total for all 14 bees instead of ~98).
const BEE_INST_GEO = (() => {
  const body = new THREE.SphereGeometry(0.09, 10, 8);
  body.scale(1.35, 0.92, 0.92);
  const outline = getOutlineGeo(body);

  // Merge both stripes + stinger into a single dark-ink geometry sharing the bee root matrix.
  const stripeParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.035, 0.03]) {
    const g = new THREE.TorusGeometry(0.072, 0.022, 6, 12).toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateY(Math.PI / 2);
    g.translate(sx, 0, 0);
    stripeParts.push(g);
  }
  const stinger = new THREE.ConeGeometry(0.025, 0.075, 5).toNonIndexed();
  stinger.deleteAttribute('uv');
  stinger.rotateZ(Math.PI / 2);
  stinger.translate(-0.145, 0, 0);
  stripeParts.push(stinger);
  const stripes = mergeGeometries(stripeParts, false)!;
  for (const g of stripeParts) g.dispose();

  const wing = new THREE.SphereGeometry(0.065, 8, 6);
  wing.scale(0.75, 1.35, 0.3);

  return { body, outline, stripes, wing };
})();

const BEE_BODY_MAT = toon(0xffd22b);
const BEE_OUTLINE_MAT = getOutlineMat(0.015);
const BEE_INK_MAT = toon(COLORS.ink);
const BEE_WING_MAT = toon(0xf6fbff, { transparent: true, opacity: 0.82 });

// Scratch objects reused every frame to avoid per-frame allocations.
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _beeMat = new THREE.Matrix4();
const _wingOffset = new THREE.Vector3();
const _wingScale = new THREE.Vector3(1, 1, 1);
const _wingLocal = new THREE.Matrix4();
const _wingWorld = new THREE.Matrix4();

export const BEEHIVE_VIEW: HazardView<Beehive> = {
  follow(hive, biomes) {
    const object = new THREE.Group();
    const foliage = biomes?.at(hive.x) === 'ridge' ? 'frost' : resolveTheme(biomes?.theme, biomes?.themeOverrides).scenery.beehiveFoliage;
    const rig = makeBeehive(foliage);
    object.add(rig.root);

    // 4 InstancedMesh batches cover all 14 animated bees (body, outline, stripes+stinger, 28 wings).
    const bodyInst = new THREE.InstancedMesh(BEE_INST_GEO.body, BEE_BODY_MAT, POOL_SIZE);
    const outlineInst = new THREE.InstancedMesh(BEE_INST_GEO.outline, BEE_OUTLINE_MAT, POOL_SIZE);
    const stripeInst = new THREE.InstancedMesh(BEE_INST_GEO.stripes, BEE_INK_MAT, POOL_SIZE);
    const wingInst = new THREE.InstancedMesh(BEE_INST_GEO.wing, BEE_WING_MAT, POOL_SIZE * 2);

    const batches = [bodyInst, outlineInst, stripeInst, wingInst];
    for (const inst of batches) {
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.frustumCulled = false;
      inst.count = 0;
      inst.visible = false;
      object.add(inst);
    }

    const writeBee = (
      i: number,
      x: number,
      y: number,
      z: number,
      rotY: number,
      rotZ: number,
      sc: number,
      flap: number,
    ) => {
      _pos.set(x, y, z);
      _euler.set(0, rotY, rotZ);
      _quat.setFromEuler(_euler);
      _scale.setScalar(sc);
      _beeMat.compose(_pos, _quat, _scale);

      bodyInst.setMatrixAt(i, _beeMat);
      outlineInst.setMatrixAt(i, _beeMat);
      stripeInst.setMatrixAt(i, _beeMat);

      // Left wing
      _wingOffset.set(0.01, 0.09, 0.055);
      _euler.set(flap, 0, 0);
      _quat.setFromEuler(_euler);
      _wingLocal.compose(_wingOffset, _quat, _wingScale);
      _wingWorld.multiplyMatrices(_beeMat, _wingLocal);
      wingInst.setMatrixAt(i * 2, _wingWorld);

      // Right wing
      _wingOffset.set(0.01, 0.09, -0.055);
      _euler.set(-flap, 0, 0);
      _quat.setFromEuler(_euler);
      _wingLocal.compose(_wingOffset, _quat, _wingScale);
      _wingWorld.multiplyMatrices(_beeMat, _wingLocal);
      wingInst.setMatrixAt(i * 2 + 1, _wingWorld);
    };

    const setActiveCount = (n: number) => {
      const show = n > 0;
      bodyInst.count = n;
      outlineInst.count = n;
      stripeInst.count = n;
      wingInst.count = n * 2;
      for (const inst of batches) {
        inst.visible = show;
        if (show) inst.instanceMatrix.needsUpdate = true;
      }
    };

    return {
      object,
      update(sim, _dt, t) {
        const now = sim.now;
        const hx = toX(hive.x);
        const hy = toY(hive.hiveY);
        rig.root.position.set(hx, hy, 0);

        if (hive.state === 'knocked') {
          const age = Math.max(0, (now - hive.endedAt) / KNOCK_DROP_MS);
          rig.hive.visible = age < 1;
          if (rig.hive.visible) {
            rig.hive.position.set(age * 0.4, 0.48 - age * age * 2.8, 0);
            rig.hive.rotation.z = age * 4.2;
            rig.hive.scale.setScalar(Math.max(0.01, 1 - age * 0.6));
          }
          setActiveCount(0);
          return;
        }

        // Restore hive position & scale after respawn resets state to 'hanging'.
        rig.hive.visible = true;
        rig.hive.position.set(0, 0.48, 0);
        rig.hive.scale.setScalar(1);

        if (hive.state === 'hanging') {
          rig.hive.rotation.z = Math.sin(t * 2.2) * 0.05;
          rig.drip.scale.setScalar(0.9 + 0.16 * Math.sin(t * 3.5));
          for (let i = 0; i < 3; i++) {
            const a = t * (2.6 + i * 0.5) + i * 2.1;
            writeBee(
              i,
              hx + Math.cos(a) * 0.58,
              hy + Math.sin(a * 1.6) * 0.28,
              0.25 + Math.sin(a) * 0.28,
              Math.sin(a) > 0 ? Math.PI : 0,
              0,
              1,
              Math.sin(t * 50 + i * 3) * 0.55,
            );
          }
          setActiveCount(3);
        } else if (hive.state === 'poking') {
          const p = hive.poke;
          // Rocks violently as Gary keeps poking it.
          rig.hive.rotation.z = Math.sin(t * (18 + p * 26)) * (0.14 + p * 0.22);
          rig.drip.scale.setScalar(1 + p * 0.2);
          for (let i = 0; i < 7; i++) {
            const a = t * (6 + i * 0.8 + p * 4) + i * 0.9;
            const rad = 0.5 + p * 0.35 + (i % 3) * 0.12;
            writeBee(
              i,
              hx + Math.cos(a) * rad,
              hy + Math.sin(a * 1.9) * 0.42,
              0.35 + Math.sin(a) * 0.35,
              Math.sin(a) > 0 ? Math.PI : 0,
              0,
              1,
              Math.sin(t * 62 + i * 2) * 0.65,
            );
          }
          setActiveCount(7);
        } else if (hive.state === 'swarm') {
          rig.hive.rotation.z = Math.sin(t * 8) * 0.08;
          const sx = toX(hive.swarmX);
          const sy = toY(hive.swarmY);
          for (let i = 0; i < POOL_SIZE; i++) {
            const speed = 7.5 + (i % 5) * 1.3;
            const a = t * speed + i * 1.37;
            const rx = 0.56 + (i % 4) * 0.19;
            const ry = 0.42 + ((i + 1) % 3) * 0.16;
            writeBee(
              i,
              sx + Math.cos(a) * rx,
              sy + Math.sin(a * 1.5 + i) * ry,
              0.25 + Math.sin(a * 0.9 + i * 0.7) * 0.42,
              Math.sin(a) > 0 ? Math.PI : 0,
              Math.cos(a * 1.5) * 0.25,
              1,
              Math.sin(t * 68 + i * 1.9) * 0.7,
            );
          }
          setActiveCount(POOL_SIZE);
        } else if (hive.state === 'sabotage') {
          if (hive.sabotageBurst) {
            rig.hive.visible = false;
          } else {
            const age = Math.max(0, (now - hive.endedAt) / KNOCK_DROP_MS);
            rig.hive.visible = age < 1;
            if (rig.hive.visible) {
              rig.hive.position.set(age * 0.4, 0.48 - age * age * 2.8, 0);
              rig.hive.rotation.z = age * 4.2;
              rig.hive.scale.setScalar(Math.max(0.01, 1 - age * 0.6));
            }
          }
          rig.hive.rotation.z += Math.sin(t * 30) * 0.04;
          const sx = toX(hive.swarmX);
          const sy = toY(hive.swarmY);
          for (let i = 0; i < POOL_SIZE; i++) {
            const speed = 9.5 + (i % 5) * 1.5;
            const a = t * speed + i * 1.37;
            const rx = 0.25 + (i % 4) * 0.1;
            const ry = 0.21 + ((i + 1) % 3) * 0.09;
            writeBee(
              i,
              sx + Math.cos(a) * rx,
              sy + Math.sin(a * 1.5 + i) * ry,
              0.25 + Math.sin(a * 0.9 + i * 0.7) * 0.42,
              Math.sin(a) > 0 ? Math.PI : 0,
              Math.cos(a * 1.5) * 0.3,
              1,
              Math.sin(t * 78 + i * 1.9) * 0.75,
            );
          }
          setActiveCount(POOL_SIZE);
        } else {
          // Scattered: zip outward radially and disappear cleanly.
          rig.hive.rotation.z = Math.sin(t * 2) * 0.04;
          const age = Math.max(0, (now - hive.endedAt) / SCATTER_MS);
          if (age >= 1) {
            setActiveCount(0);
            return;
          }
          const sx = toX(hive.swarmX);
          const sy = toY(hive.swarmY);
          const sc = Math.max(0.01, 1 - age);
          const dist = 0.4 + age * 4.5;
          for (let i = 0; i < POOL_SIZE; i++) {
            const dir = (i / POOL_SIZE) * Math.PI * 2 + 0.3;
            writeBee(
              i,
              sx + Math.cos(dir) * dist,
              sy + Math.sin(dir) * dist + age * 1.2,
              0.3,
              Math.cos(dir) < 0 ? Math.PI : 0,
              0,
              sc,
              Math.sin(t * 70 + i) * 0.7,
            );
          }
          setActiveCount(POOL_SIZE);
        }
      },
      dispose() {
        for (const inst of batches) inst.dispose();
      },
    };
  },

  dangerPoint: (hive) => ({ x: toX(hive.x), y: toY(hive.hiveY), z: 0.4 }),
};
