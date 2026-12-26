import * as THREE from 'three';
import type { Sim } from '../../sim/sim';
import type { RollingBoulder } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { makeContactShadow } from '../materials';
import { animatePowerModel } from '../models/power-cosmetics';
import { makeBoulder } from '../models';
import type { HazardView } from './view';

export const BOULDER_VIEW: HazardView<RollingBoulder> = {
  follow(b, biomes, powerFxId, boulderSkinId) {
    const object = new THREE.Group();
    const r = toLen(b.radius);
    const m = makeBoulder(r, b.godMade, b.id, b.body.position.x, biomes, powerFxId, boulderSkinId);
    const custom = b.godMade && boulderSkinId !== 'classic' ? m.getObjectByName(`boulderSkin:${boulderSkinId}`) : null;
    const halo = m.getObjectByName('halo');
    const shadowRx = r * 0.95;
    const shadowRz = r * 0.55;
    const shadow = makeContactShadow(shadowRx, shadowRz);
    object.add(shadow, m);
    return {
      object,
      update(sim, _dt, t, alpha, reducedMotion) {
        if (custom) animatePowerModel(custom, reducedMotion ? 0 : t);
        const at = sim.poseBetweenTicks(b.body, alpha);
        m.position.set(toX(at.x), toY(at.y), 0);
        m.rotation.z = -at.angle;
        seatRock(m, b, sim, at.x);
        const groundY = toY(sim.terrain.heightAt(at.x));
        const lift = Math.max(0, m.position.y - r - groundY);
        const factor = Math.max(0, 1 - lift / (3.2 * r));
        shadow.visible = factor > 0.05;
        if (shadow.visible) {
          shadow.position.set(toX(at.x), groundY + 0.025, 0);
          shadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(at.x), 'ZYX');
          shadow.scale.set(shadowRx * factor, shadowRz * factor, 1);
        }
        if (halo) {
          // Lie flat, cancelling the rock's roll ('ZYX' applies the un-roll last; the default order tipped the ring
          // over as the rock turned, dipping it into the ground).
          halo.rotation.set(Math.PI / 2, 0, at.angle, 'ZYX');
          // The halo means "this will smite him": a god-boulder at rest is just a rock.
          halo.visible = b.lethal;
        }
      },
    };
  },
};

/**
 * The physics boulder is a circle but the rock isn't round, so on its own it would sink into the ground on its
 * long side and hover on its flat side. While it's on the ground, slide it along the ground's normal so its
 * lowest point sits on the ground, whichever way it has rolled. It bobs a little as it rolls, like a lumpy rock.
 */
function seatRock(m: THREE.Object3D, b: RollingBoulder, sim: Sim, x: number) {
  const reach = m.userData.reach as Float32Array | undefined;
  if (!reach) return;
  const r = toLen(b.radius);
  const ground = -sim.slopeAt(x); // the ground's angle, rising to the right
  const nx = -Math.sin(ground);
  const ny = Math.cos(ground);
  // How far the circle's edge is off the ground (0 when it's rolling along it). Fade out as it leaves it.
  const gap = (m.position.y - toY(sim.terrain.heightAt(x))) * ny - r;
  const touching = Math.min(1, Math.max(0, 1 - gap / (0.5 * r)));
  if (touching === 0) return;
  // The rock's reach toward the ground, looked up in its own (rolled) frame.
  const n = reach.length;
  const a = Math.atan2(-ny, -nx) - m.rotation.z;
  const k = Math.round((a / (2 * Math.PI)) * n);
  const shift = (r - reach[((k % n) + n) % n]) * touching;
  m.position.x -= nx * shift;
  m.position.y -= ny * shift;
}
