import * as THREE from 'three';
import { GEYSER } from '../../sim/config';
import { geyserEruptEnvelope, type HotSpringGeyser } from '../../sim/hazards';
import { cloneAsset } from '../assets';
import { toLen, toX, toY } from '../coords';
import { part, toonRamp } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries so all geysers reuse GPU buffers cleanly.
const SKIRT_GEO = new THREE.CylinderGeometry(0.88, 1.42, 1.15, 10);
const RIM_GEO = new THREE.TorusGeometry(0.86, 0.24, 7, 14);
const ROCK_GEO = new THREE.DodecahedronGeometry(0.32, 0);
const PLUG_ROCK_GEO = new THREE.DodecahedronGeometry(0.56, 0);
const POOL_GEO = new THREE.CircleGeometry(0.74, 14);
const JET_OUTER_GEO = new THREE.CylinderGeometry(0.82, 1.0, 1, 12, 1, true);
const JET_CORE_GEO = new THREE.CylinderGeometry(0.76, 1.0, 1, 10, 1, true);
const STEAM_GEO = new THREE.SphereGeometry(0.28, 8, 6);
const CROWN_GEO = new THREE.TorusGeometry(0.46, 0.14, 7, 14);
const STEAM_COUNT = 8;

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

/**
 * Warm mineral-orange rock crater with buried slope skirt, pulsing turquoise hot-spring pool,
 * animated vertical-streak steam jet matched to sim `geyserEruptEnvelope`, and a visible rock
 * plug cue during Cork Pop buildup!
 */
export const GEYSER_VIEW: HazardView<HotSpringGeyser> = {
  follow(geyser) {
    const object = new THREE.Group();

    const poolMat = new THREE.MeshBasicMaterial({
      color: 0x5be8e2,
      transparent: true,
      opacity: 0.9,
    });
    const jetUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.5 } };
    const jetOuterMat = new THREE.ShaderMaterial({
      uniforms: jetUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uOpacity;
        varying vec2 vUv;
        void main() {
          float streak = sin(vUv.x * 20.0 + sin(vUv.y * 8.0 - uTime * 11.0)) * 0.5 + 0.5;
          float foam = smoothstep(0.45, 0.9, streak);
          float topFade = 1.0 - smoothstep(0.82, 1.0, vUv.y);
          vec3 col = mix(vec3(0.68, 0.94, 1.0), vec3(1.0, 1.0, 1.0), foam * 0.72);
          gl_FragColor = vec4(col, topFade * uOpacity * (0.55 + 0.45 * foam));
          #include <colorspace_fragment>
        }`,
    });
    const jetCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf4feff,
      transparent: true,
      opacity: 0.88,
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

    // Buried mineral-orange terraced crater rim extending -0.9u underground so 27 deg glacier slopes never overhang.
    const vent = new THREE.Group();
    const skirt = part(SKIRT_GEO, 0xb86832, { outline: 0.02, castShadow: true });
    skirt.position.y = -0.45;
    vent.add(skirt);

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
      const cc0 = cloneAsset('rock3', { height: 0.46 * s, tint: 0xc7743a, outline: 0.016, castShadow: false });
      if (cc0) {
        cc0.position.set(rx, -0.02, rz);
        cc0.rotation.y = rx * 3;
        vent.add(cc0);
      } else {
        const rock = part(ROCK_GEO, 0xc7743a, { outline: 0.018, castShadow: false });
        rock.position.set(rx, 0.12, rz);
        rock.scale.set(s * 1.15, s * 0.68, s);
        vent.add(rock);
      }
    }

    const pool = new THREE.Mesh(POOL_GEO, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.14;
    vent.add(pool);

    // Visible vibrating cork-plug boulder when a Sky Boulder is pressurizing the vent!
    const plugRock = part(PLUG_ROCK_GEO, 0x7a7672, { outline: 0.02, castShadow: true });
    plugRock.position.y = 0.42;
    plugRock.visible = false;
    vent.add(plugRock);
    object.add(vent);

    // Translucent erupting jet column matched to sim core & outer radii.
    const coreR = toLen(GEYSER.coreHalfWidth);
    const outerR = toLen(geyser.def.outerHalfWidth ?? GEYSER.outerHalfWidth);
    const jetGroup = new THREE.Group();
    const jetOuter = new THREE.Mesh(JET_OUTER_GEO, jetOuterMat);
    jetOuter.position.y = 0.5;
    jetOuter.scale.set(outerR, 1, outerR * 0.68);
    const jetCore = new THREE.Mesh(JET_CORE_GEO, jetCoreMat);
    jetCore.position.y = 0.5;
    jetCore.scale.set(coreR, 1, coreR * 0.85);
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
            : geyser.capped || geyser.plugged
              ? Math.sin(t * 36 + geyser.id) * 0.03
              : 0;
        vent.position.set(vx + shake, vy, 0);

        plugRock.visible = geyser.plugged;
        if (plugRock.visible) {
          plugRock.position.y = 0.42 + Math.abs(Math.sin(t * 42)) * 0.14;
        }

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

        // Active tilted water/steam jet column using shared sim envelope!
        const erupting = geyser.phase === 'erupt' && !geyser.capped && !geyser.plugged;
        jetGroup.visible = erupting;
        const maxJetH = toLen(GEYSER.jetHeight);
        if (erupting) {
          const env = Math.max(0.15, geyserEruptEnvelope(geyser.phaseProgress));
          const h = Math.max(0.3, maxJetH * env);
          const wobble = 1 + Math.sin(t * 34 + geyser.id) * 0.08;
          jetGroup.position.set(vx, vy + 0.14, 0);
          jetGroup.rotation.z = -geyser.angleRad;
          jetGroup.scale.set(wobble, h, wobble);
          jetUniforms.uTime.value = t;
          jetUniforms.uOpacity.value = 0.56 * env;
          jetCore.rotation.y = -t * 7.5;
          jetCoreMat.opacity = 0.88 * env;
        }
        rideCrown.visible = erupting && geyser.ridingGary && sim.gary.alive;
        if (rideCrown.visible) {
          const s = 0.92 + 0.18 * Math.sin(t * 28);
          rideCrown.position.set(toX(sim.gary.x), toY(sim.gary.y) - 0.34, 0);
          rideCrown.scale.set(s, s, 1);
        }

        // Pooled steam wisps (idle), churning steam buildup (rumble), pressurized leaks (plugged/capped), and crown spray (erupt).
        const speed = geyser.phase === 'erupt' ? 2.4 : geyser.phase === 'rumble' || geyser.plugged ? 1.55 : 0.48;
        const riseH = geyser.capped || geyser.plugged
          ? 0.95
          : geyser.phase === 'erupt'
            ? maxJetH * 0.95
            : geyser.phase === 'rumble'
              ? 1.1 + geyser.phaseProgress * 1.4
              : 1.05;
        const spreadX = geyser.capped || geyser.plugged ? 1.15 : geyser.phase === 'erupt' ? outerR * 0.7 : geyser.phase === 'rumble' ? 0.55 : 0.36;
        steamMat.opacity = geyser.phase === 'idle' ? 0.34 : 0.72;

        for (let i = 0; i < STEAM_COUNT; i++) {
          const u = (t * speed + i / STEAM_COUNT + geyser.id * 0.17) % 1;
          const angle = i * 2.1 + t * 2.6;
          const dir = geyser.plumeDir;
          const px = vx + dir.x * u * riseH + Math.cos(angle) * spreadX * (0.35 + u * 0.8);
          const py = vy + 0.25 + -dir.y * u * riseH;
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
