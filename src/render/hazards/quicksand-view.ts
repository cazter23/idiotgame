import * as THREE from 'three';
import type { QuicksandPit } from '../../sim/hazards';
import { cloneAsset } from '../assets';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { part, toon } from '../materials';
import type { HazardView } from './view';

// Shared module-level clock & geometries for all Quicksand Pits.
const sandClock = { value: 0 };
const CRUST_GEO = new THREE.BoxGeometry(1, 0.1, FRONT_Z - BACK_Z - 0.3);
const BEANIE_GEO = new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65);
const POM_GEO = new THREE.SphereGeometry(0.07, 8, 6);
const RELIC_HANDLE_GEO = new THREE.CylinderGeometry(0.055, 0.065, 0.56, 7);
const RELIC_HEAD_GEO = new THREE.BoxGeometry(0.28, 0.22, 0.07);
const RELIC_CROWN_GEO = new THREE.CylinderGeometry(0.22, 0.16, 0.22, 6);
const RELIC_MUG_GEO = new THREE.CylinderGeometry(0.16, 0.14, 0.26, 8);

/**
 * Rippling warm-ochre swirling Quicksand Pit with sinking concentric ripples,
 * an ancient protruding stone beanie easter egg, and a crystalline golden-cyan
 * hardened crust shimmer when solidified by an active Chrono Bubble.
 */
export const QUICKSAND_VIEW: HazardView<QuicksandPit> = {
  build(pit, _sim, { group, onDispose }) {
    // Slightly inset basin sidewalls & floor from the carved terrain mesh so opaque sand never z-fights rock.
    const syWorld = toY(pit.def.surfaceY);
    const minXWorld = toX(pit.def.x1) + 0.03;
    const maxXWorld = toX(pit.def.x2) - 0.03;
    const shape = new THREE.Shape(
      pit.poly.map((p, idx) => {
        const wx = THREE.MathUtils.clamp(toX(p.x), minXWorld, maxXWorld);
        // Extend basin bottom slightly into the carved floor so no dark horizontal seam shows along the pit base.
        const wy = idx < 2 ? syWorld : Math.min(syWorld - 0.02, toY(p.y) - 0.08);
        return new THREE.Vector2(wx, wy);
      }),
    );
    const geo = new THREE.ExtrudeGeometry(shape, { depth: FRONT_Z - BACK_Z - 0.38, bevelEnabled: false });
    geo.translate(0, 0, BACK_Z + 0.19);

    const midX = toX(pit.midX);
    const sandMat = new THREE.ShaderMaterial({
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        time: sandClock,
        surface: { value: toY(pit.def.surfaceY) },
        midX: { value: midX },
      },
      vertexShader: /* glsl */ `
        varying vec3 p;
        void main() {
          p = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 p;
        uniform float time, surface, midX;
        void main() {
          float depth = max(0.0, surface - p.y);
          float r = length(vec2((p.x - midX) * 0.85, p.z * 0.9));
          float ring = 0.5 + 0.5 * sin(r * 4.8 + time * 2.2);
          float grain = 0.5 + 0.5 * sin(p.x * 9.0 - time * 1.1) * cos(p.z * 7.5 + time * 0.9);
          vec3 deepSand = vec3(0.56, 0.34, 0.17);
          vec3 warmOchre = vec3(0.84, 0.60, 0.31);
          vec3 highlight = vec3(0.96, 0.78, 0.45);
          float topMask = 1.0 - smoothstep(0.0, 0.65, depth);
          vec3 col = mix(deepSand, warmOchre, clamp(0.35 + topMask * 0.55 + grain * 0.12, 0.0, 1.0));
          col = mix(col, highlight, topMask * ring * 0.42);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });

    const mesh = new THREE.Mesh(geo, sandMat);
    mesh.renderOrder = 2;
    group.add(mesh);

    // Protruding ancient stone beanie easter egg tucked slightly back in the sand basin!
    const beanie = new THREE.Group();
    const dome = part(BEANIE_GEO, 0xb85242, { outline: 0.015, castShadow: false });
    const pom = new THREE.Mesh(POM_GEO, toon(0xe6d2a4));
    pom.position.y = 0.24;
    beanie.add(dome, pom);
    beanie.position.set(midX + 0.85, toY(pit.def.surfaceY) - 0.02, -0.75);
    beanie.rotation.z = -0.22;
    group.add(beanie);

    // Partially submerged hiker backpack relic (reusing preloaded CC0 Backpack.glb) on the opposite side of the pit.
    const buriedPack = cloneAsset('backpack', { height: 0.72, outline: 0.014, castShadow: false });
    if (buriedPack) {
      buriedPack.position.set(midX - 0.95, toY(pit.def.surfaceY) - 0.34, -0.68);
      buriedPack.rotation.set(0.28, 0.45, 0.35);
      group.add(buriedPack);
    }

    onDispose(() => {
      geo.dispose();
      sandMat.dispose();
    });
  },

  follow(pit) {
    const root = new THREE.Group();
    const crustMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const crustMesh = new THREE.Mesh(CRUST_GEO, crustMat);
    crustMesh.name = 'quicksandChronoCrust';
    crustMesh.visible = false;
    crustMesh.renderOrder = 4;
    root.add(crustMesh);

    const sy = toY(pit.def.surfaceY);

    // Protruding golden buried relic (spatula / pharaoh crown / mug) that jiggles as Gary tugs & pops skyward on Chrono!
    const relic = new THREE.Group();
    const rx = toX(pit.relicX);
    if (pit.relicKind === 'spatula') {
      const handle = part(RELIC_HANDLE_GEO, 0xffd24a, { outline: 0.015, emissive: 0x5c3a04, castShadow: false });
      handle.position.y = 0.24;
      const blade = part(RELIC_HEAD_GEO, 0xffe478, { outline: 0.014, emissive: 0x5c3a04, castShadow: false });
      blade.position.y = 0.54;
      relic.add(handle, blade);
    } else if (pit.relicKind === 'crown') {
      const crown = part(RELIC_CROWN_GEO, 0xffd24a, { outline: 0.015, emissive: 0x5c3a04, castShadow: false });
      crown.position.y = 0.18;
      relic.add(crown);
    } else {
      const mug = part(RELIC_MUG_GEO, 0xffd24a, { outline: 0.015, emissive: 0x5c3a04, castShadow: false });
      mug.position.y = 0.2;
      relic.add(mug);
    }
    relic.position.set(rx, sy - 0.02, 0.08);
    relic.rotation.z = -0.18;
    root.add(relic);

    return {
      object: root,
      update(sim, _dt, t) {
        sandClock.value = t;
        const span = pit.solidSpan;
        if (pit.solidified && span) {
          const x1 = toX(span.x1);
          const x2 = toX(span.x2);
          const w = Math.max(0.3, x2 - x1);
          crustMesh.visible = true;
          crustMesh.position.set((x1 + x2) * 0.5, sy + 0.055, 0);
          crustMesh.scale.set(w, 1, 1);
          crustMat.opacity = 0.5 + 0.14 * Math.sin(t * 7.5);
        } else {
          crustMesh.visible = false;
        }
        if (pit.relicPopped) {
          const age = Math.max(0, (sim.now - pit.relicPoppedAt) / 1000);
          relic.visible = age < 1.1;
          if (relic.visible) {
            relic.position.set(rx + age * 0.7, sy + age * 3.8 - age * age * 2.4, 0.12);
            relic.rotation.z = -0.18 + age * 9.5;
          }
        } else {
          relic.visible = true;
          const tugging = sim.gary.act === 'tugTreasure' && Math.abs(sim.gary.x - pit.relicX) < 50;
          const jiggle = tugging ? Math.sin(t * 28) * 0.16 : Math.sin(t * 2.5 + pit.id) * 0.03;
          relic.position.set(rx, sy - 0.02 + (tugging ? Math.abs(Math.sin(t * 14)) * 0.08 : 0), 0.08);
          relic.rotation.z = -0.18 + jiggle;
        }
      },
      dispose() {
        crustMat.dispose();
      },
    };
  },
};
