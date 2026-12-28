import * as THREE from 'three';
import type { Goat } from '../../sim/hazards';
import { BEAR_SCARED_Z, BEAR_Z, toX, toY } from '../coords';
import { makeStar } from '../gary-model';
import { makeContactShadow } from '../materials';
import { makeGoat } from '../models';
import type { HazardView } from './view';

const STAR_LIFT = new THREE.Vector3(0, 0.52, 0);

export const GOAT_VIEW: HazardView<Goat> = {
  follow(goat) {
    const object = new THREE.Group();
    const rig = makeGoat();
    object.position.z = BEAR_Z;
    const shadow = makeContactShadow(0.72, 0.42);
    const stars = new THREE.Group();
    for (let i = 0; i < 3; i++) stars.add(makeStar(0.085));
    stars.visible = false;
    rig.root.add(stars);
    object.add(shadow, rig.root);

    const browBaseY = rig.brows.map((br) => br.position.y);
    let turn = 0.3;
    const headWorld = new THREE.Vector3();

    return {
      object,
      dispose() {
        // Goat rig parts, contact shadow, and daze-star geometry/materials are all shared caches;
        // there is nothing per-goat to free here.
      },
      update(sim, dt, t, alpha) {
        const now = sim.now;
        const dazed = goat.dazed(now);
        const winding = goat.state === 'windup';
        const charging = goat.state === 'charge';
        const at = sim.poseBetweenTicks(goat.body, alpha);

        // Dazed goat steps back out of Gary's lane (matching spooked bears) so he walks cleanly past.
        const z = object.position.z;
        const zTo = dazed ? BEAR_SCARED_Z : BEAR_Z;
        const nextZ = z + (zTo - z) * Math.min(1, dt * 5);
        object.position.set(toX(at.x), toY(at.y), nextZ);

        const face = goat.facing;
        turn += ((dazed ? 0.05 : 0.3) - turn) * Math.min(1, dt * 6);
        rig.root.rotation.y = face > 0 ? -turn : Math.PI + turn;

        const ground = goat.elevated ? 0 : -sim.slopeAt(at.x);
        const pitch = face > 0 ? ground : -ground;
        rig.root.rotation.z += (pitch - rig.root.rotation.z) * Math.min(1, dt * 8);

        const groundY = toY(goat.elevated ? goat.surfaceY : sim.terrain.heightAt(at.x));
        shadow.position.set(0, groundY - object.position.y + 0.025, 0);
        shadow.rotation.set(-Math.PI / 2, 0, ground, 'ZYX');
        const lift = Math.max(0, object.position.y - 0.5 - groundY);
        const s = Math.max(0.45, 1 - lift * 0.25);
        shadow.scale.set(0.72 * s, 0.42 * s, 1);

        const vx = Math.abs(goat.body.velocity.x);
        const moving = vx > 0.2;
        const buttAge = (now - goat.buttAt) / 1000;
        const buttFlick = buttAge < 0.45 ? Math.sin((buttAge / 0.45) * Math.PI) * 0.7 : 0;
        const wind = goat.windupProgress(now);

        if (dazed) {
          rig.legs.forEach((l) => (l.rotation.z = 0));
          rig.body.position.set(0, -0.06, 0);
          rig.body.rotation.z = Math.sin(t * 6.5) * 0.1;
          rig.head.rotation.z = -0.2 + Math.sin(t * 9) * 0.22;
          rig.goatee.rotation.z = Math.PI + 0.16 + Math.sin(t * 11) * 0.2;
        } else if (winding) {
          // Unmistakable telegraph: hunker low, drop horns forward, paw the ground with the front hoof.
          const paw = Math.sin(t * 20);
          rig.legs[0].rotation.z = 0.35 + Math.max(0, paw) * 0.65;
          rig.legs[1].rotation.z = -0.18;
          rig.legs[2].rotation.z = 0.22;
          rig.legs[3].rotation.z = 0.14;
          rig.body.position.set(Math.sin(t * 48) * 0.02 * wind, -0.07 * wind, 0);
          rig.body.rotation.z = -0.1 * wind;
          rig.head.rotation.z = -0.78 * (0.45 + 0.55 * wind);
          rig.goatee.rotation.z = Math.PI + 0.35 + Math.sin(t * 26) * 0.15;
        } else if (charging) {
          rig.legs.forEach((l, i) => (l.rotation.z = Math.sin(t * 26 + (i < 2 ? 0 : Math.PI)) * 0.78));
          rig.body.position.set(0, Math.abs(Math.sin(t * 26)) * 0.08, 0);
          rig.body.rotation.z = -0.14;
          rig.head.rotation.z = -0.68;
          rig.goatee.rotation.z = Math.PI + 0.55;
        } else {
          // Match leg cadence to actual walk/trot speed so returning to its ledge looks natural.
          const gaitFreq = vx > 1.1 ? 15 : 8;
          const stride = moving ? (vx > 1.1 ? 0.52 : 0.35) : 0;
          rig.legs.forEach((l, i) => (l.rotation.z = Math.sin(t * gaitFreq + (i % 2 ? Math.PI : 0)) * stride));
          rig.body.position.set(0, moving ? Math.abs(Math.sin(t * gaitFreq)) * 0.04 : 0, 0);
          rig.body.rotation.z = buttFlick * 0.24;
          rig.head.rotation.z = buttFlick;
          rig.goatee.rotation.z = Math.PI + 0.16 + Math.sin(t * 5) * 0.06;
        }

        for (const e of rig.eyes) e.scale.setScalar(dazed ? 1.35 : winding || charging ? 1.12 : 1);
        rig.brows.forEach((br, i) => {
          const angry = winding || charging;
          br.position.y = browBaseY[i] + (dazed ? 0.03 : angry ? -0.025 : 0);
          br.rotation.z = dazed ? 0.32 : angry ? -0.42 : -0.08;
        });

        // Orbiting golden cartoon stars while dazed.
        stars.visible = dazed;
        if (dazed) {
          rig.root.updateMatrixWorld(true);
          rig.head.getWorldPosition(headWorld);
          rig.root.worldToLocal(headWorld);
          stars.position.copy(headWorld).add(STAR_LIFT);
          stars.children.forEach((star, i) => {
            const a = t * 4.5 + (i * Math.PI * 2) / 3;
            star.position.set(Math.cos(a) * 0.32, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.32);
            star.rotation.y = -a;
          });
        }
      },
    };
  },
};
