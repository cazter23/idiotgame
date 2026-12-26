import * as THREE from 'three';
import { LAVA } from '../../sim/config';
import type { LavaPit } from '../../sim/hazards';
import { BACK_Z, FRONT_Z, toLen, toX, toY } from '../coords';
import { glowsEnabled, makeGlowMesh, outline, part, toonRamp } from '../materials';
import type { HazardView } from './view';

// Shared module-level clock & geometries for all molten lava pits.
const lavaClock = { value: 0 };
const BUBBLE_GEO = new THREE.SphereGeometry(0.18, 8, 6);
const CRUST_GEO = new THREE.DodecahedronGeometry(0.55, 0);
const BUBBLE_COUNT = 6;
const MAX_CRUSTS = 3;

interface LavaPitChurnState {
  x1: number;
  x2: number;
  churn: number;
}
const activeLavaPits = new Set<LavaPitChurnState>();

/** Boost bubble height & churn on any lava pit near a player gust (world-space X). */
export function applyLavaPitGust(worldX: number, strength: number) {
  const boost = THREE.MathUtils.clamp(0.55 + strength * 0.14, 0.4, 1.4);
  for (const pit of activeLavaPits) {
    if (worldX >= pit.x1 - 3.5 && worldX <= pit.x2 + 3.5) {
      pit.churn = Math.min(1.5, pit.churn + boost);
    }
  }
}

function makeLavaShaderMaterial(surfaceY: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: lavaClock,
      surface: { value: surfaceY },
    },
    vertexShader: /* glsl */ `
      varying vec3 p;
      void main() {
        p = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 p;
      uniform float time, surface;
      void main() {
        float depth = max(0.0, surface - p.y);
        float crust = sin(p.x * 2.6 + time * 1.4 + sin(p.z * 3.0 - time)) *
                      cos(p.z * 2.2 - time * 1.1 + sin(p.x * 1.8));
        float hot = smoothstep(-0.2, 0.72, crust);
        float topGlow = 1.0 - smoothstep(0.0, 0.34, depth);
        vec3 darkCrust = vec3(0.24, 0.08, 0.08);
        vec3 orangeMagma = vec3(0.98, 0.32, 0.08);
        vec3 brightCore = vec3(1.0, 0.84, 0.28);
        vec3 col = mix(darkCrust, orangeMagma, clamp(hot + topGlow * 0.55, 0.0, 1.0));
        col = mix(col, brightCore, smoothstep(0.55, 0.98, hot + topGlow * 0.45));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

/**
 * Molten lava pit with glowing convective magma shader (live tide-synced for surging pits),
 * bubbling volcanic surface blisters, and outlined basalt stepping stones.
 */
export const LAVA_PIT_VIEW: HazardView<LavaPit> = {
  build(pit, _sim, { group, onDispose }) {
    // Surging pits animate their own live GLSL magma volume in `follow()` so low-tide visually drops cleanly!
    if ((pit.def.surgeAmp ?? 0) > 0) return;

    const shape = new THREE.Shape(pit.poly.map((p) => new THREE.Vector2(toX(p.x), toY(p.y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: FRONT_Z - BACK_Z - 0.35, bevelEnabled: false });
    geo.translate(0, 0, BACK_Z + 0.18);

    const lavaMat = makeLavaShaderMaterial(toY(pit.def.surfaceY));
    const mesh = new THREE.Mesh(geo, lavaMat);
    mesh.renderOrder = 2;
    group.add(mesh);
    onDispose(() => {
      geo.dispose();
      lavaMat.dispose();
    });
  },

  follow(pit) {
    const root = new THREE.Group();
    const bubbleMat = new THREE.MeshToonMaterial({
      color: 0xff8a24,
      emissive: 0xff5a12,
      emissiveIntensity: 0.75,
      gradientMap: toonRamp,
    });
    const bubbles = new THREE.InstancedMesh(BUBBLE_GEO, bubbleMat, BUBBLE_COUNT);
    bubbles.frustumCulled = false;
    bubbles.castShadow = false;
    bubbles.receiveShadow = false;
    root.add(bubbles);

    const x1 = toX(pit.def.x1 + 20);
    const x2 = toX(pit.def.x2 - 20);
    const baseSy = toY(pit.def.surfaceY);
    const width = Math.max(1.5, toX(pit.def.x2) - toX(pit.def.x1));

    // For surging pits, animate the actual GLSL convective magma volume directly with `currentSurfaceY`
    // (deepened slightly downward so low tides never expose a bottom gap and high tides preserve full shader detail!).
    let surgeMesh: THREE.Mesh | null = null;
    let surgeGeo: THREE.ExtrudeGeometry | null = null;
    let surgeMat: THREE.ShaderMaterial | null = null;
    if ((pit.def.surgeAmp ?? 0) > 0) {
      const extraDepth = toLen((pit.def.surgeAmp ?? 0) + 40);
      const pts = pit.poly.map((p, i) =>
        new THREE.Vector2(toX(p.x), i < 2 ? toY(p.y) : toY(p.y) - extraDepth),
      );
      const shape = new THREE.Shape(pts);
      surgeGeo = new THREE.ExtrudeGeometry(shape, { depth: FRONT_Z - BACK_Z - 0.36, bevelEnabled: false });
      surgeGeo.translate(0, 0, BACK_Z + 0.18);
      surgeMat = makeLavaShaderMaterial(baseSy);
      surgeMesh = new THREE.Mesh(surgeGeo, surgeMat);
      surgeMesh.renderOrder = 2;
      root.add(surgeMesh);
    }

    // Soft additive orange-gold heat halo facing the side-on camera above the magma surface (hidden on low quality).
    const glowBand = makeGlowMesh(1, 0xff6a1a, 0.34);
    glowBand.name = 'lavaGlowBand';
    glowBand.visible = glowsEnabled();
    glowBand.position.set((toX(pit.def.x1) + toX(pit.def.x2)) * 0.5, baseSy + 0.42, 0.22);
    glowBand.scale.set(width * 0.56, 0.92, 1);
    root.add(glowBand);

    // Pooled outlined faceted basalt stepping-stone slabs formed when Sky Boulders hit the lava.
    const crustMeshes: THREE.Group[] = [];
    for (let i = 0; i < MAX_CRUSTS; i++) {
      const g = new THREE.Group();
      const slab = part(CRUST_GEO, 0x3b353e, { outline: 0.02, emissive: 0x5c1a08, castShadow: true });
      slab.scale.set(1.05, 0.34, 1.32);
      const emberCore = new THREE.Mesh(
        CRUST_GEO,
        new THREE.MeshBasicMaterial({ color: 0xff6b1c }),
      );
      emberCore.scale.set(0.86, 0.2, 1.15);
      emberCore.position.y = -0.06;
      outline(slab, 0.018);
      g.add(slab, emberCore);
      g.visible = false;
      g.renderOrder = 3;
      root.add(g);
      crustMeshes.push(g);
    }

    const churnState: LavaPitChurnState = { x1: toX(pit.def.x1), x2: toX(pit.def.x2), churn: 0 };
    activeLavaPits.add(churnState);
    let bubbleClock = 0;

    return {
      object: root,
      update(sim, dt, t) {
        lavaClock.value = t;
        churnState.churn = Math.max(0, churnState.churn - dt / 1.1);
        const churn = churnState.churn;
        bubbleClock += dt * (0.65 + churn * 1.15);
        const sy = toY(pit.currentSurfaceY);
        if (surgeMesh && surgeMat) {
          surgeMesh.position.y = sy - baseSy;
          surgeMat.uniforms.surface.value = sy;
        }

        glowBand.visible = glowsEnabled();
        if (glowBand.visible) {
          glowBand.position.y = sy + 0.42;
          const flicker = 0.88 + 0.12 * Math.sin(t * 5.2 + pit.id);
          glowBand.material.opacity = Math.min(0.65, (0.3 + churn * 0.2) * flicker);
        }

        const riseBoost = 1 + churn * 1.6;
        for (let i = 0; i < BUBBLE_COUNT; i++) {
          const phase = bubbleClock + i / BUBBLE_COUNT + pit.id * 0.13;
          const u = ((phase % 1) + 1) % 1;
          const cycle = Math.floor(phase);
          const bx = THREE.MathUtils.lerp(x1, x2, (((i * 0.618 + cycle * 0.27) % 1) + 1) % 1);
          const bz = ((i % 3) - 1) * 0.65;
          const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.7 + (i % 2) * 0.35) * (1 + churn * 0.35));
          _pos.set(bx, sy + s * 0.12 * riseBoost - 0.04, bz);
          _scale.set(s * 1.15, s * (0.78 + churn * 0.25), s * 1.15);
          _mat.compose(_pos, _quat, _scale);
          bubbles.setMatrixAt(i, _mat);
        }
        bubbles.instanceMatrix.needsUpdate = true;

        // Sync pooled floating basalt stepping-stone meshes to exact sim shrink window.
        const crustW = toLen(LAVA.crustWidth);
        for (let i = 0; i < MAX_CRUSTS; i++) {
          const m = crustMeshes[i];
          const c = pit.crusts[i];
          if (!c) {
            m.visible = false;
            continue;
          }
          const remain = Math.max(0, c.until - sim.now);
          const shrink = 0.7 + 0.3 * Math.min(1, remain / 1500);
          m.visible = true;
          m.position.set(toX(c.x), toY(c.y) - 0.12, 0);
          m.scale.set(crustW * shrink, 1, 1);
          m.rotation.z = Math.sin(t * 5 + i * 1.7) * 0.04;
        }
      },
      dispose() {
        activeLavaPits.delete(churnState);
        glowBand.material.dispose();
        bubbleMat.dispose();
        bubbles.dispose();
        for (const g of crustMeshes) {
          const core = g.children[1] as THREE.Mesh | undefined;
          if (core?.material) (core.material as THREE.Material).dispose();
        }
        surgeGeo?.dispose();
        surgeMat?.dispose();
      },
    };
  },
};
