import * as THREE from 'three';
import { GEYSER } from '../../sim/config';
import type { HotSpringGeyser } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part, toonRamp } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries so all geysers reuse GPU buffers cleanly.
const RIM_GEO = new THREE.TorusGeometry(0.86, 0.24, 7, 14);
const ROCK_GEO = new THREE.DodecahedronGeometry(0.32, 0);
const POOL_GEO = new THREE.CircleGeometry(0.74, 14);
const JET_OUTER_GEO = new THREE.CylinderGeometry(0.44, 0.58, 1, 12, 1, true);
const JET_CORE_GEO = new THREE.CylinderGeometry(0.22, 0.34, 1, 10, 1, true);
const STEAM_GEO = new THREE.SphereGeometry(0.28, 8, 6);
const CROWN_GEO = new THREE.TorusGeometry(0.46, 0.14, 7, 14);
const STEAM_COUNT = 8;

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

/**
 * Warm mineral-orange rock crater rim flush with terrain at z = 0, pulsing turquoise hot-spring pool,
 * rising steam wisps/rumble bubbles, and a dramatic translucent vertical water/steam jet during erupt.
 */
export const GEYSER_VIEW: HazardView<HotSpringGeyser> = {
  follow(geyser) {
    const object = new THREE.Group();

    const poolMat = new THREE.MeshBasicMaterial({
      color: 0x5be8e2,
      transparent: true,
      opacity: 0.9,
    });
    const jetOuterMat = new THREE.MeshToonMaterial({
      color: 0xbef7ff,
      emissive: 0x3ec8d8,
      emissiveIntensity: 0.45,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const jetCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const steamMat = new THREE.MeshToonMaterial({
      color: 0xeefbff,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    // Warm mineral-orange terraced crater rim contrasting crisply against glacier blue/white snow.
    const vent = new THREE.Group();
    const rim = part(RIM_GEO, 0xd98a4a, { outline: 0.022, castShadow: true });
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.08, 0.82, 0.85);
    rim.position.y = 0.08;
    vent.add(rim);

    for (const [rx, rz, s] of [
      [-0.78, 0.12, 1.0],
      [0.82, -0.08, 0.92],
      [-0.35, -0.58, 0.78],
      [0.42, 0.56, 0.72],
    ] as const) {
      const rock = part(ROCK_GEO, 0xc7743a, { outline: 0.018, castShadow: false });
      rock.position.set(rx, 0.12, rz);
      rock.scale.set(s * 1.15, s * 0.68, s);
      vent.add(rock);
    }

    const pool = new THREE.Mesh(POOL_GEO, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.14;
    vent.add(pool);
    object.add(vent);

    // Translucent erupting jet column (anchored at vent top, scaled vertically in update).
    const jetGroup = new THREE.Group();
    const jetOuter = new THREE.Mesh(JET_OUTER_GEO, jetOuterMat);
    jetOuter.position.y = 0.5;
    const jetCore = new THREE.Mesh(JET_CORE_GEO, jetCoreMat);
    jetCore.position.y = 0.5;
    jetGroup.add(jetOuter, jetCore);
    jetGroup.visible = false;
    object.add(jetGroup);

    // Frothy splash-crown ring directly under Gary's boots while he rides the erupting fountain!
    const rideCrown = new THREE.Mesh(CROWN_GEO, jetCoreMat);
    rideCrown.rotation.x = Math.PI / 2;
    rideCrown.visible = false;
    object.add(rideCrown);

    // Pooled instanced steam/water cloud puffs above the vent (1 draw call).
    const steam = new THREE.InstancedMesh(STEAM_GEO, steamMat, STEAM_COUNT);
    steam.frustumCulled = false;
    steam.castShadow = false;
    steam.receiveShadow = false;
    object.add(steam);

    return {
      object,
      update(sim, _dt, t) {
        const vx = toX(geyser.x);
        const vy = toY(geyser.groundY);
        const shake =
          geyser.phase === 'rumble' && !geyser.capped
            ? Math.sin(t * 48 + geyser.id) * 0.06 * geyser.phaseProgress
            : geyser.capped
              ? Math.sin(t * 28 + geyser.id) * 0.015
              : 0;
        vent.position.set(vx + shake, vy, 0);

        // Turquoise pool brightens and pulses aggressively during rumble & erupt.
        const glow =
          geyser.phase === 'erupt'
            ? 1
            : geyser.phase === 'rumble'
              ? 0.45 + 0.55 * geyser.phaseProgress * (0.6 + 0.4 * Math.sin(t * 26))
              : 0.2 + 0.1 * Math.sin(t * 3.4 + geyser.id);
        poolMat.color.setRGB(
          THREE.MathUtils.lerp(0.28, 0.72, glow),
          THREE.MathUtils.lerp(0.84, 0.99, glow),
          THREE.MathUtils.lerp(0.88, 1.0, glow),
        );

        // Active vertical water/steam jet column.
        const erupting = geyser.phase === 'erupt' && !geyser.capped && !geyser.plugged;
        jetGroup.visible = erupting;
        const maxJetH = toLen(GEYSER.jetHeight);
        if (erupting) {
          const p = geyser.phaseProgress;
          const env = p < 0.14 ? p / 0.14 : p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1;
          const h = Math.max(0.2, maxJetH * env);
          const wobble = 1 + Math.sin(t * 34 + geyser.id) * 0.12;
          jetGroup.position.set(vx, vy + 0.14, 0);
          jetGroup.scale.set(wobble, h, wobble);
          jetOuter.rotation.y = t * 5.2;
          jetCore.rotation.y = -t * 7.5;
          jetOuterMat.opacity = 0.62 * env;
          jetCoreMat.opacity = 0.85 * env;
        }
        rideCrown.visible = erupting && geyser.ridingGary && sim.gary.alive;
        if (rideCrown.visible) {
          const s = 0.92 + 0.18 * Math.sin(t * 28);
          rideCrown.position.set(toX(sim.gary.x), toY(sim.gary.y) - 0.34, 0);
          rideCrown.scale.set(s, s, 1);
        }

        // Pooled steam wisps (idle), churning steam buildup (rumble), and crown spray (erupt).
        const speed = geyser.phase === 'erupt' ? 2.4 : geyser.phase === 'rumble' ? 1.45 : 0.48;
        const riseH = geyser.capped
          ? 0.85
          : geyser.phase === 'erupt'
            ? maxJetH * 0.95
            : geyser.phase === 'rumble'
              ? 1.1 + geyser.phaseProgress * 1.4
              : 1.05;
        const spreadX = geyser.capped ? 0.95 : geyser.phase === 'erupt' ? 0.75 : geyser.phase === 'rumble' ? 0.55 : 0.36;
        steamMat.opacity = geyser.phase === 'idle' ? 0.34 : 0.72;

        for (let i = 0; i < STEAM_COUNT; i++) {
          const u = (t * speed + i / STEAM_COUNT + geyser.id * 0.17) % 1;
          const angle = i * 2.1 + t * 2.6;
          const px = vx + Math.cos(angle) * spreadX * (0.35 + u * 0.8);
          const py = vy + 0.25 + u * riseH;
          const pz = Math.sin(angle) * 0.35;
          const baseScale = geyser.phase === 'erupt' ? 1.35 : geyser.phase === 'rumble' ? 0.8 + geyser.phaseProgress * 0.5 : 0.55;
          const s = Math.max(0.01, Math.sin(u * Math.PI) * baseScale * (0.7 + u * 0.7));
          _pos.set(px, py, pz);
          _scale.setScalar(s);
          _mat.compose(_pos, _quat, _scale);
          steam.setMatrixAt(i, _mat);
        }
        steam.instanceMatrix.needsUpdate = true;
      },
      dispose() {
        poolMat.dispose();
        jetOuterMat.dispose();
        jetCoreMat.dispose();
        steamMat.dispose();
        steam.dispose();
      },
    };
  },
};
