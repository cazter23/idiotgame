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
        vec3 crust = vec3(.048,.018,.046);
        vec3 red = vec3(.68,.025,.008);
        vec3 amber = vec3(1.,.26,.008);
        vec3 gold = vec3(1.,.90,.36);
        // Shear the currents across the width. Only the darkest cores of the
        // circulating cells solidify, leaving broad uninterrupted molten channels.
        float x = p.x + time*.28;
        float swell = sin(x*1.7+time*.42) + .48*sin(x*3.2-time);
        if (vNorm.y > .45) {
          vec2 uv = vec2(x*.45,p.z*.67);
          uv += vec2(.32*sin(uv.y*2.+time*.4),.16*swell);
          vec2 cell = voronoiCrust(uv,time*.44);
          float heat = 1.-smoothstep(.02,.38+cell.y*.29,cell.x);
          vec3 melt = mix(red,amber,smoothstep(.04,.72,heat));
          melt = mix(melt,gold,smoothstep(.8,1.,heat));
          vec3 rock = mix(crust,vec3(.25,.035,.023),cell.y);
          gl_FragColor = vec4(mix(rock,melt,smoothstep(.005,.13,heat)),1.);
        } else {
          // The section exposes liquid, cooling to solid obsidian with depth.
          float d = depth + .09*swell + .08*sin(x*2.1+depth*3.4);
          float flow = .5+.5*sin(d*8. + sin(x*1.4-time)+time*.8);
          vec3 melt = mix(gold,amber,smoothstep(.02,.53,d));
          melt = mix(melt,red,smoothstep(.33,1.6,d+.14*flow));
          vec2 slab = voronoiCrust(vec2(p.x*.56,p.y*1.13),0.);
          float cooling = smoothstep(.93,2.5,d+.47*slab.y+.35*slab.x);
          vec3 rock = crust + vec3(.06,.017,.022)*slab.y;
          float seam = (1.-smoothstep(.01,.095,slab.x))*(1.-smoothstep(1.4,3.1,d));
          gl_FragColor = vec4(mix(melt,rock,cooling*(1.-seam)),1.);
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
    // Bend only the transparent heat veil. Gary and the raft edges stay sharp.
    glowBand.material.onBeforeCompile = (shader) => {
      shader.uniforms.tHeat = lavaClock;
      shader.fragmentShader = 'uniform float tHeat;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 haze = vMapUv;
          haze.y += .062 * sin(haze.x * 59. + sin(haze.y * 9. - tHeat * 3.));
          diffuseColor *= texture2D(map, haze);
        #endif`,
      );
    };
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
      update(sim, dt, t, _alpha, reducedMotion) {
        if (reducedMotion) t = 0;
        lavaClock.value = t;
        churnState.churn = Math.max(0, churnState.churn - dt / 1.1);
        const churn = churnState.churn;
        if (!reducedMotion) bubbleClock += dt * (0.65 + churn * 1.15);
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

          const pop = Math.max(0, (u - 0.68) / 0.32);
          const arc = 4 * pop * (1 - pop);
          _pos.set(bx + (i % 2 ? 1 : -1) * pop * 0.22, sy + (s * 0.13 + arc * 0.32) * riseBoost - 0.02, bz);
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
