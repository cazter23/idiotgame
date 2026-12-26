import * as THREE from 'three';
import type { Avalanche } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { makeContactShadow, outline, part, toonRamp } from '../materials';
import { SNOW_LUMP } from '../models/shared';
import type { HazardView } from './view';

const CLOUD_GEO = new THREE.IcosahedronGeometry(1, 1);
const CRACK_SLAB_GEO = new THREE.DodecahedronGeometry(0.7, 0);
const FISSURE_GEO = new THREE.ConeGeometry(0.14, 1.5, 4);
const POLE_GEO = new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6);
const PENNANT_GEO = new THREE.ConeGeometry(0.32, 0.75, 3);
const LUMP_GEO = new THREE.IcosahedronGeometry(0.45, 0);
const FRONT_PUFFS = 8;

/**
 * Storybook cracking glacier ridge telegraph (jagged blue fault + shivering snow shelf + alpine
 * hazard pennant), billowing multi-tier curling snow wave front, lumpy katamari snow masses with
 * contact shadows + distinct diverted-safe state, and a slope-grounded runout powder fan!
 */
export const AVALANCHE_VIEW: HazardView<Avalanche> = {
  follow(av) {
    const object = new THREE.Group();

    // Stylized cracking snow-ridge slab + jagged fault lines + fluttering alpine avalanche pennant.
    const ridgeGroup = new THREE.Group();
    const slab = part(CRACK_SLAB_GEO, 0xe8f6ff, { outline: 0.024, castShadow: true });
    slab.scale.set(1.6, 0.65, 1.1);
    slab.position.set(0, 0.25, -0.15);
    const fissureMat = new THREE.MeshBasicMaterial({ color: 0x204d78 });
    const fisA = new THREE.Mesh(FISSURE_GEO, fissureMat);
    fisA.position.set(-0.22, 0.65, 0.35);
    fisA.rotation.z = 0.42;
    const fisB = new THREE.Mesh(FISSURE_GEO, fissureMat);
    fisB.position.set(0.28, 0.58, 0.35);
    fisB.rotation.z = -0.35;
    const pole = part(POLE_GEO, 0x455a70, { outline: 0.016, castShadow: false });
    pole.position.set(0.65, 0.88, -0.32);
    pole.rotation.z = -0.08;
    const pennant = part(PENNANT_GEO, 0xe63946, { outline: 0.015, emissive: 0x3b0b10, castShadow: false });
    pennant.position.set(0.95, 1.52, -0.32);
    pennant.rotation.z = -Math.PI / 2;
    ridgeGroup.add(slab, fisA, fisB, pole, pennant);
    ridgeGroup.visible = false;
    object.add(ridgeGroup);

    // Billowing multi-tier curling snow front + spray crest behind leading edge.
    const frontGroup = new THREE.Group();
    const frontMat = new THREE.MeshToonMaterial({
      color: 0xf4fbff,
      emissive: 0x2a4562,
      emissiveIntensity: 0.25,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.92,
    });
    const sprayMat = new THREE.MeshToonMaterial({
      color: 0xd0ecff,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const puffs: THREE.Mesh[] = [];
    for (let i = 0; i < FRONT_PUFFS; i++) {
      const isCrest = i < 4;
      const m = new THREE.Mesh(isCrest ? SNOW_LUMP : CLOUD_GEO, isCrest ? frontMat : sprayMat);
      m.castShadow = i < 3;
      frontGroup.add(m);
      puffs.push(m);
    }
    frontGroup.visible = false;
    object.add(frontGroup);

    // Pool of up to 5 lumpy katamari snow masses with ground contact shadows & clear diverted cue.
    const massSlots: { group: THREE.Group; mat: THREE.MeshToonMaterial; shadow: THREE.Mesh }[] = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshToonMaterial({
        color: 0xe6f4ff,
        emissive: 0x1a2838,
        emissiveIntensity: 0.2,
        gradientMap: toonRamp,
      });
      const core = new THREE.Mesh(SNOW_LUMP, mat);
      core.castShadow = true;
      core.receiveShadow = true;
      outline(core, 0.028);
      g.add(core);
      for (const [lx, ly, lz, sc] of [
        [0.62, 0.32, 0.24, 0.72],
        [-0.58, -0.28, 0.35, 0.65],
        [0.12, -0.64, -0.22, 0.62],
      ] as const) {
        const lump = part(LUMP_GEO, 0xf2f9ff, { outline: 0.02, castShadow: false });
        lump.position.set(lx, ly, lz);
        lump.scale.setScalar(sc);
        g.add(lump);
      }
      const shadow = makeContactShadow(1, 0.55);
      shadow.visible = false;
      g.visible = false;
      object.add(g, shadow);
      massSlots.push({ group: g, mat, shadow });
    }

    // Slope-grounded runout powder fan at av.def.runoutX.
    const runoutGroup = new THREE.Group();
    const fanMain = part(SNOW_LUMP, 0xecf6ff, { outline: 0.016, castShadow: false });
    fanMain.scale.set(2.5, 0.38, 1.35);
    fanMain.position.y = -0.05;
    const fanBack = part(SNOW_LUMP, 0xd4ebff, { outline: 0.012, castShadow: false });
    fanBack.scale.set(1.65, 0.32, 1.1);
    fanBack.position.set(0.95, 0.02, -0.35);
    runoutGroup.add(fanMain, fanBack);
    object.add(runoutGroup);

    return {
      object,
      update(sim, _dt, t, alpha) {
        const ridgeY = toY(sim.terrain.heightAt(av.frontX));
        const ridgeSlope = sim.slopeAt(av.frontX);
        ridgeGroup.position.set(toX(av.frontX), ridgeY - 0.14, 0);
        ridgeGroup.visible = av.state === 'telegraph';
        if (ridgeGroup.visible) {
          const shake = Math.sin(t * 52) * 0.1 * av.telegraphProgress;
          ridgeGroup.position.x += shake;
          ridgeGroup.rotation.z = -ridgeSlope * 0.45;
          fisA.scale.setScalar(0.75 + av.telegraphProgress * 0.65);
          fisB.scale.setScalar(0.75 + av.telegraphProgress * 0.65);
          pennant.rotation.y = Math.sin(t * 22) * 0.45;
        }

        const runoutY = toY(sim.terrain.heightAt(av.def.runoutX));
        const dissAge = av.state === 'dissipated' && Number.isFinite(av.dissipatedAt)
          ? (sim.now - av.dissipatedAt) / 1000
          : -1;
        const dissipating = dissAge >= 0 && dissAge < 1.9;
        runoutGroup.position.set(toX(av.def.runoutX), runoutY - 0.12, -0.35);
        runoutGroup.rotation.z = -sim.slopeAt(av.def.runoutX) * 0.8;
        runoutGroup.visible = av.state !== 'dormant';
        if (runoutGroup.visible) {
          // Swell the runout powder bank smoothly as the avalanche settles into it.
          const settle = av.state === 'dissipated'
            ? (dissAge >= 0 ? Math.min(1, 0.35 + dissAge * 0.7) : 1)
            : 0.45;
          runoutGroup.scale.set(0.75 + settle * 0.4, 0.55 + settle * 0.65, 1);
        }

        const flowing = av.state === 'flowing';
        frontGroup.visible = flowing || dissipating;
        if (frontGroup.visible) {
          const diss = dissipating ? Math.min(1, Math.max(0, dissAge / 1.9)) : 0;
          const fade = 1 - diss * diss;
          const surgeU = dissipating ? 2.4 * (1 - Math.exp(-dissAge * 2.0)) : 0;
          const fx = toX(av.frontX) + surgeU;
          const energy = Math.min(1, Math.max(0.25, av.frontSpeed / 4.2)) * fade;
          frontMat.opacity = (0.68 + 0.28 * energy) * fade;
          sprayMat.opacity = (0.35 + 0.32 * energy) * fade;
          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            const isCrest = i < 4;
            const back = (isCrest ? i * 0.68 : (i - 3.5) * 0.92) * (1 + diss * 0.55);
            const px = fx - back;
            const groundH = toY(av.flowY(av.frontX - back * 40));
            const baseLift = isCrest ? 0.52 + (i % 2) * 0.36 : 1.35 + (i % 3) * 0.42;
            const lift = isCrest ? baseLift * (1 - diss * 0.72) : baseLift + diss * 1.15;
            const swell = (isCrest ? 0.92 : 1.18) * (0.85 + 0.25 * Math.sin(t * 12 * (1 - diss * 0.6) + i * 1.5)) * (0.72 + 0.42 * energy) * (1 + diss * 0.32);
            p.position.set(px, groundH + lift, isCrest ? -0.18 - (i % 2) * 0.28 : -0.55 - (i % 2) * 0.35);
            p.scale.set(swell * (1.18 + diss * 0.5), swell * Math.max(0.15, 0.88 - diss * 0.45), swell);
            p.rotation.z = -t * (3.8 + i * 0.35) * (1 - diss * 0.7);
          }
        }

        for (let i = 0; i < massSlots.length; i++) {
          const slot = massSlots[i];
          const m = av.masses[i];
          if (!flowing || !m || m.smashed) {
            slot.group.visible = false;
            slot.shadow.visible = false;
            continue;
          }
          slot.group.visible = true;
          const pose = sim.poseBetweenTicks(m.body, alpha);
          const wx = toX(pose.x);
          const wy = toY(pose.y);
          const rU = toLen(m.radius);
          slot.group.position.set(wx, wy, 0.06);
          slot.group.rotation.z = -pose.angle;
          slot.group.scale.setScalar(m.diverted ? rU * 0.88 : rU);
          // Clearly distinguish Gust-diverted safe masses with a frosted-cyan tint & softer silhouette!
          if (m.diverted) {
            slot.mat.color.setHex(0x88e6ff);
            slot.mat.emissive.setHex(0x1b5c78);
            slot.mat.emissiveIntensity = 0.4;
          } else {
            slot.mat.color.setHex(0xf2f9ff);
            slot.mat.emissive.setHex(0x1a2838);
            slot.mat.emissiveIntensity = 0.2;
          }
          const gy = toY(sim.terrain.heightAt(pose.x));
          const clearance = Math.max(0, wy - rU - gy);
          slot.shadow.visible = clearance < 4.5;
          if (slot.shadow.visible) {
            const fade = Math.max(0.25, 1 - clearance / 4.5);
            slot.shadow.position.set(wx, gy + 0.03, 0);
            slot.shadow.rotation.z = -sim.slopeAt(pose.x);
            slot.shadow.scale.set(rU * 1.05 * fade, rU * 0.52 * fade, 1);
          }
        }
      },
      dispose() {
        fissureMat.dispose();
        frontMat.dispose();
        sprayMat.dispose();
        for (const slot of massSlots) slot.mat.dispose();
      },
    };
  },
};
