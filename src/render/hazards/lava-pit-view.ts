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
const RIM_STONE_GEO = new THREE.DodecahedronGeometry(0.42, 0);
const BUBBLE_COUNT = 8;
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
      varying vec3 vNorm;
      void main() {
        p = (modelMatrix * vec4(position, 1.0)).xyz;
        vNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 p;
      varying vec3 vNorm;
      uniform float time, surface;

      vec2 hash2(vec2 n) {
        n = vec2(dot(n, vec2(127.1, 311.7)), dot(n, vec2(269.5, 183.3)));
        return fract(sin(n) * 43758.5453);
      }

      // 3x3 Voronoi returning (edge distance F2 - F1, cell id hash) for jagged basalt crust plates.
      vec2 voronoiCrust(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float d1 = 8.0;
        float d2 = 8.0;
        float id = 0.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash2(n + g);
            vec2 anim = 0.5 + 0.34 * sin(t + 6.2831 * o);
            vec2 r = g + anim - f;
            float d = dot(r, r);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              id = o.x;
            } else if (d < d2) {
              d2 = d;
            }
          }
        }
        return vec2(sqrt(d2) - sqrt(d1), id);
      }

      void main() {
        float depth = max(0.0, surface - p.y);
        vec3 crustDeep = vec3(0.095, 0.055, 0.075);
        vec3 crustMid = vec3(0.19, 0.09, 0.095);
        vec3 crimson = vec3(0.76, 0.12, 0.03);
        vec3 orangeMagma = vec3(0.99, 0.38, 0.06);
        vec3 brightCore = vec3(1.0, 0.89, 0.40);

        if (vNorm.y > 0.45) {
          // Top caldera surface: ~62% dark cooled charcoal-basalt crust plates separated by
          // sharp branching incandescent magma fissures (toon-stepped for diorama clarity).
          vec2 warp = vec2(
            sin(p.z * 0.9 + time * 0.34) * 0.26,
            cos(p.x * 0.72 - time * 0.28) * 0.24
          );
          vec2 uv = vec2(p.x * 0.56 + time * 0.13, p.z * 0.78) + warp;
          vec2 vc = voronoiCrust(uv, time * 0.42);
          vec2 vcFine = voronoiCrust(uv * 2.05 + vec2(3.7, 1.9), time * 0.52);

          float crack = 1.0 - smoothstep(0.055, 0.22, vc.x);
          float hotCore = 1.0 - smoothstep(0.015, 0.088, vc.x);
          float rimHeat = (1.0 - smoothstep(0.16, 0.34, vc.x)) * 0.55;
          float microCrack = (1.0 - smoothstep(0.02, 0.095, vcFine.x)) * 0.48;

          // Subtle faceted per-plate tone variation + crisp crimson -> orange -> gold crack bands
          vec3 col = mix(crustDeep, crustMid, vc.y);
          col = mix(col, crimson, clamp(rimHeat + microCrack, 0.0, 1.0));
          col = mix(col, orangeMagma, smoothstep(0.18, 0.62, crack));
          col = mix(col, brightCore, smoothstep(0.25, 0.82, hotCore));
          gl_FragColor = vec4(col, 1.0);
        } else {
          // Front/side cutaway: organic undulating molten surface meniscus transitioning into
          // dark volcanic bedrock strata veined with sharp glowing angular magma fractures.
          float meniscusWave = sin(p.x * 1.85 + time * 0.9) * 0.055 + cos(p.x * 3.6 - time * 1.15) * 0.03;
          float meniscus = 1.0 - smoothstep(0.14, 0.42 + meniscusWave, depth);
          float meniscusHot = 1.0 - smoothstep(0.02, 0.19 + meniscusWave * 0.5, depth);

          vec2 wallWarp = vec2(sin(p.y * 1.35 + time * 0.22) * 0.22, cos(p.x * 0.85) * 0.16);
          vec2 wallVc = voronoiCrust(vec2(p.x * 0.54, p.y * 0.78) + wallWarp, time * 0.18);
          float depthAtten = 1.0 - smoothstep(0.35, 3.8, depth) * 0.68;
          float fracture = (1.0 - smoothstep(0.022, 0.095, wallVc.x)) * depthAtten;
          float fractureCore = (1.0 - smoothstep(0.008, 0.038, wallVc.x)) * (1.0 - smoothstep(0.25, 2.1, depth));

          float strata = smoothstep(0.28, 0.72, sin(p.y * 5.0 + sin(p.x * 0.95) * 0.55) * 0.5 + 0.5);
          vec3 rockDeep = vec3(0.05, 0.028, 0.04);
          vec3 rockBand = vec3(0.105, 0.052, 0.062);
          float subGlow = exp(-depth * 2.1) * 0.34;

          vec3 wall = mix(rockDeep, rockBand, strata * 0.75 + wallVc.y * 0.25);
          wall = mix(wall, crimson, clamp(subGlow + fracture * 0.85 + meniscus * 0.75, 0.0, 1.0));
          wall = mix(wall, orangeMagma, clamp(meniscus * 0.92 + fracture * 0.72, 0.0, 1.0));
          wall = mix(wall, brightCore, clamp(meniscusHot * 0.78 + fractureCore * 0.75, 0.0, 1.0));
          gl_FragColor = vec4(wall, 1.0);
        }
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
      color: 0xffb638,
      emissive: 0xff5a12,
      emissiveIntensity: 0.85,
      gradientMap: toonRamp,
    });
    const bubbles = new THREE.InstancedMesh(BUBBLE_GEO, bubbleMat, BUBBLE_COUNT);
    bubbles.frustumCulled = false;
    bubbles.castShadow = false;
    bubbles.receiveShadow = false;
    const blisterMat = new THREE.MeshToonMaterial({
      color: 0x241c24,
      emissive: 0x4a1206,
      emissiveIntensity: 0.4,
      gradientMap: toonRamp,
    });
    const blisters = new THREE.InstancedMesh(BUBBLE_GEO, blisterMat, BUBBLE_COUNT);
    blisters.frustumCulled = false;
    blisters.castShadow = false;
    blisters.receiveShadow = false;
    root.add(blisters, bubbles);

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

    // Sculpted jagged dark-basalt caldera rim stones framing both banks so lava pits feel carved into volcanic rock.
    const leftEdgeX = toX(pit.def.x1);
    const rightEdgeX = toX(pit.def.x2);
    for (const [edgeX, dir] of [
      [leftEdgeX, -1],
      [rightEdgeX, 1],
    ] as const) {
      for (const [dx, dy, dz, sx, sy, sz, rot] of [
        [dir * 0.24, 0.04, 0.92, 1.15, 0.62, 0.78, 0.35],
        [dir * 0.52, 0.14, -0.82, 1.35, 0.78, 0.92, 1.1],
        [-dir * 0.08, -0.18, 1.12, 0.88, 0.58, 0.55, 2.2],
        [dir * 0.14, 0.06, -1.25, 1.1, 0.85, 0.88, 0.75],
      ] as const) {
        const stone = part(RIM_STONE_GEO, dx * dir > 0.3 ? 0x3b333d : 0x2c252f, {
          outline: 0.015,
          emissive: 0x3a1206,
          castShadow: false,
        });
        stone.position.set(edgeX + dx, baseSy + dy, dz);
        stone.scale.set(sx, sy, sz);
        stone.rotation.set(0.18, rot, -dir * 0.14);
        root.add(stone);
      }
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
          const bz = ((i % 3) - 1) * 0.68;
          const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.72 + (i % 2) * 0.35) * (1 + churn * 0.35));
          // Dark basalt blister collar around each swelling molten magma dome.
          _pos.set(bx, sy + s * 0.04 * riseBoost - 0.05, bz);
          _scale.set(s * 1.48, s * 0.42, s * 1.48);
          _mat.compose(_pos, _quat, _scale);
          blisters.setMatrixAt(i, _mat);

          _pos.set(bx, sy + s * 0.13 * riseBoost - 0.02, bz);
          _scale.set(s * 0.96, s * (0.74 + churn * 0.24), s * 0.96);
          _mat.compose(_pos, _quat, _scale);
          bubbles.setMatrixAt(i, _mat);
        }
        blisters.instanceMatrix.needsUpdate = true;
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
        blisterMat.dispose();
        blisters.dispose();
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
