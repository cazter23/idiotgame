import * as THREE from 'three';
import type { Bear } from '../../sim/hazards';
import { DEFAULT_BIOME_MAP } from '../biomes';
import { BEAR_SCARED_Z, BEAR_Z, toX, toY } from '../coords';
import { makeContactShadow } from '../materials';
import { makeBear, type BearRig } from '../models';
import { resolveTheme } from '../themes';
import type { HazardView } from './view';

export const BEAR_VIEW: HazardView<Bear> = {
  follow(b, biomes = DEFAULT_BIOME_MAP) {
    const object = new THREE.Group();
    const rig = makeBear(resolveTheme(biomes.theme, biomes.themeOverrides).coldEverywhere ? 'polar' : biomes.at(b.def.minX) !== 'meadow');
    object.position.z = BEAR_Z;
    const shadow = makeContactShadow(0.92, 0.56);
    object.add(shadow, rig.root);
    const browBaseY = rig.brows.map((br) => br.position.y);
    const foot = hindFoot(rig);
    // How far it's turned toward the camera.
    let turn = 0.35;
    return {
      object,
      update(sim, dt, t, alpha) {
        const now = sim.now;
        const scared = b.scared(now);
        const at = sim.poseBetweenTicks(b.body, alpha);
        // A spooked bear doesn't block Gary in the sim, so draw it stepping back out of his way.
        const z = object.position.z;
        const zTo = scared ? BEAR_SCARED_Z : BEAR_Z;
        const nextZ = z + (zTo - z) * Math.min(1, dt * 5);
        object.position.set(toX(at.x), toY(at.y), nextZ);
        const face = b.facing;
        // Turned a little toward the camera so you see its face; side-on while spooked, so it fits in its lane.
        turn += ((scared ? 0 : 0.35) - turn) * Math.min(1, dt * 5);
        rig.root.rotation.y = face > 0 ? -turn : Math.PI + turn;
        // Stand along the ground rather than level, so it doesn't look perched on a slope. The model faces +x,
        // so tilting about its own z axis pitches the nose up or down; flip it when it faces left.
        const ground = b.elevated ? 0 : -sim.slopeAt(at.x);
        const pitch = face > 0 ? ground : -ground;
        rig.root.rotation.z += (pitch - rig.root.rotation.z) * Math.min(1, dt * 8);
        // Ground contact shadow sloped to terrain under the bear (relative to object).
        const groundY = toY(b.elevated ? b.def.y + 22 : sim.terrain.heightAt(at.x));
        shadow.position.set(0, groundY - object.position.y + 0.025, 0);
        shadow.rotation.set(-Math.PI / 2, 0, ground, 'ZYX');
        const lift = Math.max(0, object.position.y - 0.55 - groundY);
        const s = Math.max(0.45, 1 - lift * 0.25);
        shadow.scale.set(0.92 * s, 0.56 * s, 1);
        // Legs only run when it's actually going somewhere. Spooked and done running, it cowers:
        // crouched, head down, trembling.
        const moving = Math.abs(b.body.velocity.x) > 0.2;
        const cower = b.cowering;
        const speed = scared ? 22 : 7;
        const stride = moving ? (scared ? 0.7 : 0.35) : 0;
        rig.legs.forEach((l, i) => (l.rotation.z = Math.sin(t * speed + (i % 2 ? Math.PI : 0)) * stride));
        rig.body.position.y = cower ? -0.12 : moving ? Math.abs(Math.sin(t * speed)) * 0.04 : 0;
        rig.body.position.x = cower ? Math.sin(t * 55) * 0.018 : 0;
        rig.head.rotation.z = cower ? -0.3 : 0;
        for (const e of rig.eyes) e.scale.setScalar(scared ? 1.55 : 1);
        // The maul: rear up and swipe, pivoting on its hind feet (not its middle, which sank its rump into the ground).
        const since = (now - b.maulAt) / 1000;
        const rear = since < 1.2 ? Math.sin(Math.min(1, since * 3) * Math.PI) * 0.6 : 0;
        rig.body.rotation.z = rear;
        if (rear) {
          rig.body.position.x += foot.x - (foot.x * Math.cos(rear) - foot.y * Math.sin(rear));
          rig.body.position.y += foot.y - (foot.x * Math.sin(rear) + foot.y * Math.cos(rear));
        }
        const mauling = rear > 0.05;
        rig.jaw.rotation.z = mauling ? -rear * 0.75 : scared ? -0.22 : 0;
        rig.brows.forEach((br, i) => {
          br.position.y = browBaseY[i] + (scared ? 0.045 : mauling ? -0.02 : 0);
          br.rotation.z = scared ? 0.35 : mauling ? -0.35 : 0;
        });
      },
    };
  },
};

/** Where a bear's hind feet touch the ground, in its body's frame (it's built facing +x, so they're at the back). */
function hindFoot(rig: BearRig) {
  rig.root.updateMatrixWorld(true);
  const toBody = rig.body.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const hind = [...rig.legs].sort((a, b) => a.position.x - b.position.x).slice(0, 2);
  for (const leg of hind) box.expandByObject(leg);
  const centre = box.getCenter(new THREE.Vector3());
  const foot = new THREE.Vector3(centre.x, box.min.y, centre.z).applyMatrix4(toBody);
  return new THREE.Vector2(foot.x, foot.y);
}
