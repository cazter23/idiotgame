import * as THREE from 'three';
import { SNOWBALL } from '../../sim/config';
import type { SnowballPatch } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { makeContactShadow, outline, part, toonRamp } from '../materials';
import { SNOW_LUMP } from '../models/shared';
import type { HazardView } from './view';

const MOUND_GEO = new THREE.SphereGeometry(0.68, 10, 7);
const LUMP_GEO = new THREE.IcosahedronGeometry(0.42, 0);
const TWIG_GEO = new THREE.CylinderGeometry(0.05, 0.08, 0.55, 5);
const FLAG_POLE_GEO = new THREE.CylinderGeometry(0.038, 0.045, 1.85, 6);
const FLAG_CLOTH_GEO = new THREE.ConeGeometry(0.3, 0.62, 3);

/**
 * Slope-grounded mound of loose fresh snow with a ski-warning marker flag, plus a storybook
 * toon-outlined lumpy rolling snowball with contact shadow (Gary balances visibly on top!).
 */
export const SNOWBALL_PATCH_VIEW: HazardView<SnowballPatch> = {
  follow(patch) {
    const object = new THREE.Group();

    // Loose snow patch marker with deep buried skirt so it never floats on 25 deg glacier runs.
    const patchGroup = new THREE.Group();
    const moundMain = part(MOUND_GEO, 0xf2f8ff, { outline: 0.02, castShadow: true });
    moundMain.scale.set(1.5, 0.56, 0.98);
    moundMain.position.set(0, -0.06, 0);
    const moundSide = part(MOUND_GEO, 0xdceeff, { outline: 0.015 });
    moundSide.scale.set(0.92, 0.44, 0.82);
    moundSide.position.set(0.55, -0.1, 0.18);
    patchGroup.add(moundMain, moundSide);

    // Separate flag assembly positioned at its own exact terrain height in update().
    const flagGroup = new THREE.Group();
    const pole = part(FLAG_POLE_GEO, 0x7a4e32, { outline: 0.015 });
    pole.position.set(0, 0.55, 0);
    pole.rotation.z = 0.1;
    const flag = part(FLAG_CLOTH_GEO, 0xff5a4f, { outline: 0.015 });
    flag.position.set(0.2, 1.28, 0);
    flag.rotation.z = -Math.PI / 2;
    flagGroup.add(pole, flag);
    object.add(patchGroup, flagGroup);

    // Lumpy katamari-style rolling snowball with proper toon ink outline & contact shadow.
    const ballGroup = new THREE.Group();
    const ballMat = new THREE.MeshToonMaterial({
      color: 0xf6fbff,
      emissive: 0x1a2634,
      emissiveIntensity: 0.18,
      gradientMap: toonRamp,
    });
    const ballMesh = new THREE.Mesh(SNOW_LUMP, ballMat);
    ballMesh.castShadow = true;
    ballMesh.receiveShadow = true;
    outline(ballMesh, 0.032);
    ballGroup.add(ballMesh);

    // Extra lumpy snow bumps + embedded twigs picked up as the snowball rolls!
    for (const [lx, ly, lz, sc] of [
      [0.64, 0.34, 0.28, 0.65],
      [-0.58, -0.25, 0.36, 0.58],
      [0.18, -0.66, -0.24, 0.6],
    ] as const) {
      const lump = part(LUMP_GEO, 0xeef7ff, { outline: 0.018, castShadow: false });
      lump.position.set(lx, ly, lz);
      lump.scale.setScalar(sc);
      ballGroup.add(lump);
    }

    const extras = new THREE.Group();
    for (const [tx, ty, tz, rz] of [
      [0.85, 0.35, 0.25, -0.7],
      [-0.78, 0.45, -0.25, 0.85],
      [0.2, -0.82, 0.45, 2.3],
    ] as const) {
      const twig = part(TWIG_GEO, 0x6e4a2e, { outline: 0.015 });
      twig.position.set(tx, ty, tz);
      twig.rotation.z = rz;
      extras.add(twig);
    }
    ballGroup.add(extras);
    ballGroup.visible = false;

    const shadow = makeContactShadow(1, 0.55);
    shadow.visible = false;
    object.add(ballGroup, shadow);

    return {
      object,
      update(sim, _dt, t) {
        const slope = sim.slopeAt(patch.def.x);
        patchGroup.position.set(toX(patch.def.x), toY(patch.groundY), 0);
        patchGroup.rotation.z = -slope * 0.72;
        patchGroup.visible = patch.state === 'ready';

        flagGroup.visible = patch.state === 'ready';
        if (flagGroup.visible) {
          const flagSimX = patch.def.x - 24;
          flagGroup.position.set(toX(flagSimX), toY(sim.terrain.heightAt(flagSimX)) - 0.14, -0.35);
          flag.rotation.y = Math.sin(t * 7 + patch.id) * 0.25;
        }

        ballGroup.visible = patch.state === 'riding';
        shadow.visible = ballGroup.visible;
        if (ballGroup.visible) {
          const rUnit = Math.max(toLen(SNOWBALL.minRadius) * 0.5, toLen(patch.radius));
          const wob = patch.wobbling ? Math.sin(t * 32) * (0.1 + 0.16 * patch.wobbleProgress) : 0;
          const bx = toX(patch.ballX);
          const by = toY(patch.ballY);
          ballGroup.position.set(bx, by, 0);
          ballGroup.scale.set(rUnit * (1 + wob), rUnit * (1 - wob * 0.75), rUnit);
          ballGroup.rotation.z = -patch.rollAngle;
          extras.visible = patch.growth >= 0.25;
          if (patch.wobbling) {
            const pulse = 0.5 + 0.5 * Math.sin(t * 24);
            ballMat.emissive.setHex(0x4b242c);
            ballMat.emissiveIntensity = 0.2 + 0.35 * patch.wobbleProgress * pulse;
          } else {
            ballMat.emissive.setHex(0x1a2634);
            ballMat.emissiveIntensity = 0.18;
          }
          const gy = toY(sim.terrain.heightAt(patch.ballX));
          const clearance = Math.max(0, by - rUnit - gy);
          shadow.position.set(bx, gy + 0.03, 0);
          shadow.rotation.z = -sim.slopeAt(patch.ballX);
          const fade = Math.max(0.25, 1 - clearance / 4);
          shadow.scale.set(rUnit * 1.1 * fade, rUnit * 0.54 * fade, 1);
        }
      },
      dispose() {
        ballMat.dispose();
      },
    };
  },
};
