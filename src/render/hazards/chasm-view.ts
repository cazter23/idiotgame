import * as THREE from 'three';
import type { Chasm } from '../../sim/hazards';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { part, toon } from '../materials';
import { COLORS, makeCoin } from '../models';
import type { HazardView } from './view';

/** Visual height lift (three.js units) above Chasm.coin so the shiny lure clears foreground spikes and HUD. */
const COIN_LIFT = 2.9;

export const CHASM_VIEW: HazardView<Chasm> = {
  build(c, _sim, { group, decor }) {
    const d = c.def;
    const x1 = toX(d.x1);
    const x2 = toX(d.x2);
    const midX = (x1 + x2) / 2;
    const top = toY(d.topY);
    const floor = toY(d.floorY);
    // Dark back wall so it reads as a pit (trimmed cleanly to the ledge top).
    const pitH = top - floor - 0.04;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, pitH), toon(0x241b16));
    back.position.set(midX, floor + pitH / 2, BACK_Z + 0.02);
    group.add(back);
    // Spikes (leave a small sightline pocket in front of the coin so it reads clearly).
    const spikeGeo = new THREE.ConeGeometry(0.16, 0.55, 6);
    for (let x = x1 + 0.2; x < x2 - 0.1; x += 0.42) {
      for (let z = BACK_Z + 0.6; z < FRONT_Z - 0.2; z += 0.7) {
        const sx = x + (Math.round(z * 10) % 2 ? 0.2 : 0);
        if (Math.abs(sx - midX) < 0.45 && z > 0.2) continue;
        const s = part(spikeGeo, 0xd9d9d9, { outline: 0.015 });
        s.position.set(sx, floor + 0.27, z);
        decor.add(s);
      }
    }
    // Rope bridge: planks and two ropes.
    const plankGeo = new THREE.BoxGeometry(0.34, 0.12, 2.0);
    for (let x = x1 + 0.2; x < x2; x += 0.4) {
      const p = part(plankGeo, 0x9c6b3c, { outline: 0.015 });
      p.position.set(x, top - 0.08, 0);
      p.rotation.z = Math.sin(x * 13) * 0.05;
      decor.add(p);
    }
    // Anchor bridge posts slightly back onto the grassy banks so they don't graze-shadow the vertical walls.
    const postLeft = x1 - 0.1;
    const postRight = x2 + 0.1;
    for (const z of [-1.0, 1.0]) {
      for (const x of [postLeft, postRight]) {
        const post = part(new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6), COLORS.wood, { outline: 0.015 });
        post.position.set(x, top + 0.45, z);
        post.castShadow = false;
        group.add(post);
      }
      const curve = new THREE.CatmullRomCurve3(
        Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return new THREE.Vector3(postLeft + (postRight - postLeft) * t, top + 0.85 - Math.sin(t * Math.PI) * 0.35, z);
        }),
      );
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.03, 5), toon(0xd8b07a));
      group.add(rope);
    }
  },

  // The shiny coin down on the spikes, spinning and glinting.
  follow(c) {
    const coin = makeCoin();
    coin.position.set(toX(c.coin.x), toY(c.coin.y) + COIN_LIFT, 0.35);
    const disc = coin.getObjectByName('coinDisc');
    const glint = coin.getObjectByName('glint');
    return {
      object: coin,
      update(_sim, _dt, t) {
        if (disc) disc.rotation.y = t * 2.8;
        if (glint) {
          glint.rotation.z = t * 1.6;
          glint.scale.setScalar(0.95 + Math.sin(t * 5) * 0.2);
        }
        coin.position.y = toY(c.coin.y) + COIN_LIFT + Math.sin(t * 3) * 0.12;
      },
    };
  },

  // Point at the coin he's after, down in the pit (the sim's lure point is on the bridge).
  dangerPoint: (c) => ({ x: toX(c.coin.x), y: toY(c.coin.y) + COIN_LIFT, z: 0.35 }),
};
