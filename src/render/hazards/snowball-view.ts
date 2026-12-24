import * as THREE from 'three';
import type { GrowingSnowball } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { makeContactShadow, part, toon } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries & materials (zero per-snowball GPU allocations).
const CORE_GEO = new THREE.IcosahedronGeometry(1, 1);
const LUMP_GEO = new THREE.IcosahedronGeometry(0.45, 0);
const TWIG_GEO = new THREE.CylinderGeometry(0.055, 0.075, 0.72, 5);
const PEBBLE_GEO = new THREE.DodecahedronGeometry(0.22, 0);
const SNOW_MAT = toon(0xf5f9ff, { emissive: 0x203148 });
const SNOW_SHADE_MAT = toon(0xdcebf7, { emissive: 0x162438 });
const TWIG_MAT = toon(0x6b472b);
const PEBBLE_MAT = toon(0x56697d);

/**
 * Faceted stylized toon Growing Snowball that scales smoothly with its physical radius
 * and reveals embedded twigs & glacial pebbles as it packs on snow past 50% / 80% size.
 */
export const SNOWBALL_VIEW: HazardView<GrowingSnowball> = {
  follow(sb) {
    const object = new THREE.Group();
    const ball = new THREE.Group();

    const core = part(CORE_GEO, 0xf5f9ff, { outline: 0.032, castShadow: true });
    core.material = SNOW_MAT;
    ball.add(core);

    // Subtle chunky snow lumps so rotation reads vividly as it barrels downhill.
    for (const [x, y, z] of [
      [0.62, 0.35, 0.32],
      [-0.58, -0.32, 0.42],
      [0.24, -0.64, -0.35],
    ] as const) {
      const lump = new THREE.Mesh(LUMP_GEO, SNOW_SHADE_MAT);
      lump.position.set(x, y, z);
      ball.add(lump);
    }

    // Embedded twigs revealed past 50% growth.
    const midProps = new THREE.Group();
    for (const [x, y, z, rz] of [
      [0.82, 0.46, 0.25, -0.7],
      [-0.78, -0.4, 0.3, 1.1],
    ] as const) {
      const twig = new THREE.Mesh(TWIG_GEO, TWIG_MAT);
      twig.position.set(x, y, z);
      twig.rotation.z = rz;
      midProps.add(twig);
    }
    midProps.visible = false;
    ball.add(midProps);

    // Embedded glacial pebbles & extra branches revealed past 80% growth.
    const bigProps = new THREE.Group();
    for (const [x, y, z] of [
      [-0.4, 0.84, 0.36],
      [0.68, -0.58, 0.36],
      [0.08, 0.65, -0.68],
    ] as const) {
      const pebble = new THREE.Mesh(PEBBLE_GEO, PEBBLE_MAT);
      pebble.position.set(x, y, z);
      bigProps.add(pebble);
    }
    bigProps.visible = false;
    ball.add(bigProps);

    const shadow = makeContactShadow(1, 0.55);
    object.add(shadow, ball);

    return {
      object,
      update(sim, _dt, _t, alpha) {
        const at = sim.poseBetweenTicks(sb.body, alpha);
        const r = toLen(sb.radius);
        ball.position.set(toX(at.x), toY(at.y), 0);
        ball.scale.setScalar(r);
        ball.rotation.z = -at.angle;

        const g = sb.growth;
        midProps.visible = g >= 0.48;
        bigProps.visible = g >= 0.78;

        const groundY = toY(sim.terrain.heightAt(at.x));
        const lift = Math.max(0, ball.position.y - r - groundY);
        const factor = Math.max(0, 1 - lift / (3.2 * r));
        shadow.visible = factor > 0.05;
        if (shadow.visible) {
          shadow.position.set(toX(at.x), groundY + 0.025, 0);
          shadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(at.x), 'ZYX');
          shadow.scale.set(r * 0.96 * factor, r * 0.56 * factor, 1);
        }
      },
    };
  },
};
