import * as THREE from 'three';
import { BLOWHOLE } from '../../sim/config';
import {
  BLOWHOLE_CORE_HEIGHT_RATIO,
  blowholeEnvelope,
  type VolcanicBlowhole,
} from '../../sim/hazards';
import { fromX, toLen, toX, toY } from '../coords';
import { glowsEnabled, makeGlowMesh, part, toonRamp } from '../materials';
import type { HazardView } from './view';

const CRATER_SKIRT_GEO = new THREE.CylinderGeometry(0.92, 1.72, 2.55, 8);
const CRATER_APRON_GEO = new THREE.CylinderGeometry(1.18, 1.86, 0.74, 8);
const RIM_ROCK_GEO = new THREE.DodecahedronGeometry(0.38, 0);
const FISSURE_GEO = new THREE.CircleGeometry(0.76, 12);
const CORE_GEO = new THREE.CylinderGeometry(1, 1.15, 1, 12, 1, true);
const PLUME_GEO = new THREE.CylinderGeometry(1, 1.12, 1, 14, 1, true);
const THERMAL_RING_GEO = new THREE.TorusGeometry(1, 0.08, 6, 18);
const EMBER_GEO = new THREE.OctahedronGeometry(0.15, 0);
const EMBER_COUNT = 10;
const RING_COUNT = 4;

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

/**
 * Volcanic Blowhole: deeply skirted obsidian crater ringed with jagged basalt rocks & glowing
 * magma throat, an animated incandescent core locked strictly to `BLOWHOLE_CORE_HEIGHT_RATIO`,
 * wide golden thermal lift rings above it, and pressurized side steam leaks when capped.
 */
export const BLOWHOLE_VIEW: HazardView<VolcanicBlowhole> = {
  follow(bh) {
    const object = new THREE.Group();

    // Deep buried volcanic pedestal (-2.1u below groundY) + slope-aligned rocky apron so 27 deg chimney slopes never hover.
    const crater = part(CRATER_SKIRT_GEO, 0x362f38, { outline: 0.024, castShadow: true });
    crater.position.y = -0.82;
    const apron = part(CRATER_APRON_GEO, 0x2b242f, { outline: 0.018, emissive: 0x280d05, castShadow: false });
    apron.position.y = -0.22;
    object.add(crater, apron);

    const rimRocks: Array<{ mesh: THREE.Object3D; rx: number }> = [];
    for (const [rx, rz, sc, rot] of [
      [-0.95, 0.2, 1.08, 0.4],
      [0.98, -0.15, 0.98, 1.3],
      [-0.4, -0.78, 0.92, 2.1],
      [0.45, 0.72, 0.86, 0.9],
      [0.05, -0.88, 0.82, 2.7],
    ] as const) {
      const rock = part(RIM_ROCK_GEO, 0x2b252e, { outline: 0.018, emissive: 0x2e0f06, castShadow: false });
      rock.position.set(rx, 0.16, rz);
      rock.scale.set(sc * 1.2, sc * 0.88, sc);
      rock.rotation.set(0.15, rot, 0.12);
      object.add(rock);
      rimRocks.push({ mesh: rock, rx });
    }
    let grounded = false;

    const fissureMat = new THREE.MeshBasicMaterial({ color: 0xff621a });
    const fissure = new THREE.Mesh(FISSURE_GEO, fissureMat);
    fissure.rotation.x = -Math.PI / 2;
    fissure.position.y = 0.48;
    object.add(fissure);

    const throatGlow = makeGlowMesh(1.15, 0xff7020, 0.34);
    throatGlow.position.set(0, 0.56, 0.12);
    throatGlow.visible = glowsEnabled();
    object.add(throatGlow);

    // Animated scrolling flame-core shader (strictly bounded to lethal sim core height!).
    const coreUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.9 } };
    const coreMat = new THREE.ShaderMaterial({
      uniforms: coreUniforms,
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
          float wave = sin(vUv.x * 18.0 + sin(vUv.y * 9.0 - uTime * 9.0)) * 0.5 + 0.5;
          float tipFade = 1.0 - smoothstep(0.72, 1.0, vUv.y);
          vec3 baseCol = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.86, 0.32), clamp(wave * 0.65 + (1.0 - vUv.y) * 0.45, 0.0, 1.0));
          float alpha = tipFade * uOpacity * (0.72 + 0.28 * wave);
          gl_FragColor = vec4(baseCol, alpha);
          #include <colorspace_fragment>
        }`,
    });

    const plumeMat = new THREE.MeshToonMaterial({
      color: 0xffd27d,
      emissive: 0xff6b24,
      emissiveIntensity: 0.32,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const coreR = toLen(BLOWHOLE.coreHalfWidth);
    const outerR = toLen(BLOWHOLE.outerHalfWidth);
    const colGroup = new THREE.Group();
    const core = new THREE.Mesh(CORE_GEO, coreMat);
    const plume = new THREE.Mesh(PLUME_GEO, plumeMat);
    plume.position.y = 0.5;
    plume.scale.set(outerR, 1, outerR * 0.55);
    colGroup.add(plume, core);
    colGroup.visible = false;
    object.add(colGroup);

    // Swirling golden thermal rings rising up the safe lifting outer envelope.
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffdf88,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const thermalRings: THREE.Mesh[] = [];
    for (let i = 0; i < RING_COUNT; i++) {
      const ring = new THREE.Mesh(THERMAL_RING_GEO, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      object.add(ring);
      thermalRings.push(ring);
    }

    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffcc4d });
    const embers = new THREE.InstancedMesh(EMBER_GEO, emberMat, EMBER_COUNT);
    embers.frustumCulled = false;
    object.add(embers);

    return {
      object,
      update(sim, _dt, t) {
        const vx = toX(bh.x);
        const vy = toY(bh.groundY);
        if (!grounded) {
          grounded = true;
          apron.rotation.z = -sim.terrain.slopeAt(bh.x);
          for (const r of rimRocks) {
            const localY = toY(sim.terrain.heightAt(fromX(vx + r.rx))) - vy;
            r.mesh.position.y = localY + 0.14;
          }
        }
        const shake =
          bh.phase === 'rumble' && !bh.capped
            ? Math.sin(t * 50 + bh.id) * 0.07 * bh.phaseProgress
            : bh.capped && bh.phase === 'erupt'
              ? Math.sin(t * 36 + bh.id) * 0.03
              : 0;
        object.position.set(vx + shake, vy, 0);

        const glow =
          bh.phase === 'erupt'
            ? 1
            : bh.phase === 'rumble'
              ? 0.45 + 0.55 * bh.phaseProgress * (0.65 + 0.35 * Math.sin(t * 28))
              : 0.25 + 0.1 * Math.sin(t * 3 + bh.id);
        fissureMat.color.setRGB(1, THREE.MathUtils.lerp(0.28, 0.72, glow), THREE.MathUtils.lerp(0.06, 0.22, glow));

        throatGlow.visible = glowsEnabled() && !bh.capped;
        if (throatGlow.visible) {
          const pulse = 0.9 + 0.14 * Math.sin(t * (bh.phase === 'erupt' ? 22 : 5) + bh.id);
          throatGlow.scale.setScalar((0.95 + glow * 0.6) * pulse);
          throatGlow.material.opacity = (0.2 + glow * 0.44) * pulse;
        }

        const erupting = bh.phase === 'erupt' && !bh.capped;
        colGroup.visible = erupting;
        const maxH = toLen(bh.height);
        if (erupting) {
          const env = Math.max(0.12, blowholeEnvelope(bh.phaseProgress));
          const h = Math.max(0.4, maxH * env);
          colGroup.position.set(0, 0.2, 0);
          colGroup.scale.set(1 + Math.sin(t * 26) * 0.04, h, 1);
          // Match visual lethal magma core strictly to sim's BLOWHOLE_CORE_HEIGHT_RATIO (0.55)!
          core.scale.set(coreR, BLOWHOLE_CORE_HEIGHT_RATIO, coreR * 0.8);
          core.position.y = BLOWHOLE_CORE_HEIGHT_RATIO * 0.5;
          coreUniforms.uTime.value = t;
          coreUniforms.uOpacity.value = 0.92 * env;
          plume.rotation.y = -t * 2.4;
          plumeMat.opacity = 0.24 * env;

          for (let i = 0; i < RING_COUNT; i++) {
            const ring = thermalRings[i];
            const u = (t * 1.1 + i / RING_COUNT) % 1;
            ring.visible = true;
            ring.position.set(Math.sin(t * 5 + i) * 0.12, 0.4 + u * h * 0.94, 0);
            const rScale = outerR * (0.72 + 0.32 * u);
            ring.scale.set(rScale, rScale * 0.55, 1);
          }
          ringMat.opacity = 0.42 * env;
        } else {
          for (const ring of thermalRings) ring.visible = false;
        }

        // Embers / pressurized side steam wisps when capped!
        const cappedLeak = bh.capped && (bh.phase === 'erupt' || bh.phase === 'rumble');
        const riseH = cappedLeak
          ? 0.9
          : bh.phase === 'erupt'
            ? maxH * 0.96
            : bh.phase === 'rumble'
              ? 1.8 + bh.phaseProgress * 2.2
              : 1.4;
        const speed = cappedLeak ? 1.8 : bh.phase === 'erupt' ? 1.65 : bh.phase === 'rumble' ? 1.0 : 0.45;
        const spread = cappedLeak ? 1.35 : bh.phase === 'erupt' ? outerR * 0.85 : 0.65;
        for (let i = 0; i < EMBER_COUNT; i++) {
          const u = (t * speed + i / EMBER_COUNT + bh.id * 0.13) % 1;
          const ang = i * 2.3 + t * 3.1;
          _pos.set(Math.cos(ang) * spread * (0.4 + 0.6 * u), 0.42 + u * riseH, Math.sin(ang) * 0.45);
          _scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (bh.phase === 'erupt' ? 1.2 : 0.72)));
          _mat.compose(_pos, _quat, _scale);
          embers.setMatrixAt(i, _mat);
        }
        embers.instanceMatrix.needsUpdate = true;
      },
      dispose() {
        throatGlow.material.dispose();
        fissureMat.dispose();
        coreMat.dispose();
        plumeMat.dispose();
        ringMat.dispose();
        emberMat.dispose();
        embers.dispose();
      },
    };
  },
};
