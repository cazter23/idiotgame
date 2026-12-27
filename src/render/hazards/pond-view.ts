import * as THREE from 'three';
import type { Pond } from '../../sim/hazards';
import { biomeInk } from '../biomes';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { part } from '../materials';
import { makeFish, makeLilypad, makeRock, makeStump, type DecorStyle } from '../models';
import type { HazardView } from './view';

// The water stays in the static world on restart. Its clock follows the active fish.
const clock = { value: 0 };

// Shared geometries for pond reeds & mooring pier (zero per-build GPU leaks across restarts).
const REED_BLADE_GEO = (() => {
  // Gently arching tapered sedge blade so reeds read as organic shoreline plants, not rigid spikes.
  const g = new THREE.PlaneGeometry(0.09, 0.92, 1, 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + 0.46; // 0 at base, 0.92 at tip
    const t = y / 0.92;
    const taper = Math.max(0.08, 1 - t * 0.92);
    const bend = t * t * 0.24;
    pos.setXYZ(i, x * taper + bend, y, t * t * 0.04);
  }
  g.computeVertexNormals();
  return g;
})();
const REED_STEM_GEO = new THREE.CylinderGeometry(0.016, 0.024, 1.04, 5);
const REED_HEAD_GEO = new THREE.CapsuleGeometry(0.046, 0.17, 4, 7);
const REED_FINIAL_GEO = new THREE.ConeGeometry(0.014, 0.16, 4);
const REED_TUSSOCK_GEO = new THREE.DodecahedronGeometry(0.18, 0);

const PIER_POST_GEO = new THREE.CylinderGeometry(0.068, 0.085, 1.15, 7);
const PIER_CAP_GEO = new THREE.CylinderGeometry(0.078, 0.072, 0.06, 7);
const PIER_STRINGER_GEO = new THREE.BoxGeometry(1.52, 0.09, 0.11);
const PIER_PLANK_GEO = new THREE.BoxGeometry(0.34, 0.075, 0.94);
const PIER_ROPE_GEO = new THREE.TorusGeometry(0.105, 0.022, 5, 10);
const PIER_BUCKET_GEO = new THREE.CylinderGeometry(0.11, 0.085, 0.2, 8);
const PIER_HANDLE_GEO = new THREE.TorusGeometry(0.095, 0.012, 4, 8, Math.PI);

function addReedCluster(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, scale = 1) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  // Muddy root tussock grounding the reeds into the water edge.
  const tussock = part(REED_TUSSOCK_GEO, 0x456333, { outline: 0.01, ink: style.ink, castShadow: false });
  tussock.scale.set(1.35, 0.45, 1.1);
  tussock.position.set(0, 0.02, 0);
  g.add(tussock);

  for (let i = 0; i < 6; i++) {
    const shade = i % 3 === 0 ? 0x67a844 : i % 3 === 1 ? 0x4d8c37 : 0x3d732e;
    const blade = part(REED_BLADE_GEO, shade, { outline: false, castShadow: false });
    const h = 0.68 + ((i * 5) % 4) * 0.15;
    blade.scale.set(1, h, 1);
    const angle = (i / 6) * Math.PI * 2 + 0.35;
    blade.position.set(Math.cos(angle) * 0.13, 0.02, Math.sin(angle) * 0.11);
    blade.rotation.set(0, angle, (i % 2 === 0 ? -1 : 1) * 0.08);
    g.add(blade);
  }
  for (let i = 0; i < 2; i++) {
    const stem = part(REED_STEM_GEO, 0x4f7e34, { outline: false, castShadow: false });
    stem.position.set(i === 0 ? -0.1 : 0.13, 0.5, i === 0 ? -0.05 : 0.07);
    stem.rotation.z = i === 0 ? 0.11 : -0.14;
    const head = part(REED_HEAD_GEO, 0x6b3e24, opts);
    head.position.y = 0.34;
    const finial = part(REED_FINIAL_GEO, 0x8a6d3b, { outline: false, castShadow: false });
    finial.position.y = 0.53;
    stem.add(head, finial);
    g.add(stem);
  }
  g.position.set(wx, wy, wz);
  g.scale.setScalar(scale);
  decor.add(g);
}

function addMiniPier(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const pier = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  // Four weathered timber pilings driven into the bank & pond bed with beveled caps.
  for (const [px, pz, tilt] of [
    [0.14, -0.36, 0.07],
    [0.14, 0.36, -0.04],
    [1.18, -0.36, -0.06],
    [1.18, 0.36, 0.05],
  ] as const) {
    const post = part(PIER_POST_GEO, 0x624024, opts);
    post.position.set(px, -0.06, pz);
    post.rotation.z = tilt;
    const cap = part(PIER_CAP_GEO, 0x855a36, noShadow);
    cap.position.y = 0.58;
    post.add(cap);
    pier.add(post);
  }

  // Twin longitudinal stringer beams beneath the decking.
  for (const sz of [-0.32, 0.32]) {
    const stringer = part(PIER_STRINGER_GEO, 0x5c3c22, noShadow);
    stringer.position.set(0.68, 0.05, sz);
    pier.add(stringer);
  }

  // Four slightly uneven weathered cedar planks.
  const tones = [0x9b6b3e, 0x845731, 0xa37345, 0x8d5e34] as const;
  for (let i = 0; i < 4; i++) {
    const plank = part(PIER_PLANK_GEO, tones[i], opts);
    plank.position.set(0.12 + i * 0.38, 0.13 + (i % 2) * 0.008, (i % 2 === 0 ? -0.02 : 0.02));
    plank.rotation.set(0, (i - 1.5) * 0.025, (i - 1.5) * 0.018);
    pier.add(plank);
  }

  // Coiled mooring rope wrapped around the outer front piling.
  for (let r = 0; r < 2; r++) {
    const loop = part(PIER_ROPE_GEO, 0xd8bd86, noShadow);
    loop.rotation.x = Math.PI / 2;
    loop.position.set(1.18, 0.34 + r * 0.045, 0.36);
    pier.add(loop);
  }

  // Tin fishing bucket resting on the inner corner of the dock.
  const bucket = part(PIER_BUCKET_GEO, 0x9aa4b0, noShadow);
  bucket.position.set(0.32, 0.27, -0.22);
  bucket.rotation.z = 0.06;
  const handle = part(PIER_HANDLE_GEO, 0x5d646e, { outline: false, castShadow: false });
  handle.position.y = 0.08;
  bucket.add(handle);
  pier.add(bucket);

  pier.position.set(wx, wy, wz);
  pier.rotation.z = -0.04;
  decor.add(pier);
}

export const POND_VIEW: HazardView<Pond> = {
  build(pond, sim, { group, decor, biomes, onDispose }) {
    const biome = biomes.at(pond.midX);
    const isAlpine = biome !== 'meadow';
    const style: DecorStyle = {
      outline: 0.015,
      ink: biomeInk(biome),
      castShadow: false,
    };
    const shape = new THREE.Shape(pond.poly.map((p) => new THREE.Vector2(toX(p.x), toY(p.y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: FRONT_Z - BACK_Z - 0.4, bevelEnabled: false });
    geo.translate(0, 0, BACK_Z + 0.2);
    const shallow = isAlpine ? new THREE.Color(0.09, 0.45, 0.56) : new THREE.Color(0.025, 0.63, 0.72);
    const deep = isAlpine ? new THREE.Color(0.03, 0.12, 0.25) : new THREE.Color(0.01, 0.14, 0.34);
    const foam = isAlpine ? new THREE.Color(0.84, 0.94, 0.98) : new THREE.Color(0.86, 1.0, 1.0);
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        time: clock,
        surface: { value: toY(pond.def.surfaceY) },
        uShallow: { value: shallow },
        uDeep: { value: deep },
        uFoam: { value: foam },
      },
      vertexShader: `
        varying vec3 p;
        void main() {
          p = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        varying vec3 p;
        uniform float time, surface;
        uniform vec3 uShallow, uDeep, uFoam;
        void main() {
          float depth = max(0., surface - p.y);
          float wave = sin(p.z * 8. + sin(p.x * 3. + time) + time * 1.7);
          float glint = smoothstep(.88,1.,wave) * smoothstep(.25,.9,sin(p.x*4. - time + p.z*2.5 + sin(p.z*4. + time)));
          float foam = 1. - smoothstep(.02,.09,depth);
          vec3 water = mix(uShallow, uDeep, smoothstep(0.,2.4,depth));
          float light = foam * (p.z > 2.38 ? .85 : glint);
          gl_FragColor = vec4(mix(water, uFoam, light), .57 + .32*light);
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(geo, waterMat);
    water.renderOrder = 2;
    group.add(water);
    onDispose(() => {
      geo.dispose();
      waterMat.dispose();
    });

    const surfaceY = toY(pond.def.surfaceY) + 0.03;
    const { x1, x2 } = pond.def;

    if (!isAlpine) {
      // Meadow pond: lilypads, cattails/reeds, smooth mossy bank stones, and a tiny wooden mooring pier.
      const pads: [number, number, number, number][] = [
        [0.24, -1.5, 1.05, 0.4],
        [0.74, -1.2, 0.9, 2.1],
        [0.32, 1.25, 0.8, 3.8],
      ];
      for (const [frac, z, sc, rot] of pads) {
        const pad = makeLilypad(sc);
        pad.position.set(toX(THREE.MathUtils.lerp(x1, x2, frac)), surfaceY, z);
        pad.rotation.y = rot;
        decor.add(pad);
      }

      addReedCluster(decor, toX(x1 + 24), surfaceY - 0.14, -2.05, style, 1.05);
      addReedCluster(decor, toX(x1 + 42), surfaceY - 0.18, -2.75, style, 0.9);
      addReedCluster(decor, toX(x2 - 24), surfaceY - 0.14, -1.95, style, 1.0);
      addReedCluster(decor, toX(x2 - 42), surfaceY - 0.18, -2.85, style, 0.88);
      addReedCluster(decor, toX(x1 + 12), surfaceY - 0.14, 1.65, style, 0.72);

      const stones: [number, number, number][] = [
        [x1 + 8, -2.35, 0.42],
        [x1 + 56, -2.6, 0.32],
        [x2 - 14, -2.35, 0.46],
        [x2 - 58, -1.85, 0.3],
        [x1 + 28, 1.6, 0.28],
        [x2 - 20, 1.62, 0.32],
      ];
      stones.forEach(([sx, sz, sc], idx) => {
        const rock = makeRock(sc, true, idx + 2, undefined, style);
        rock.position.set(toX(sx), surfaceY - 0.12, sz);
        rock.rotation.y = idx * 1.4;
        decor.add(rock);
      });

      addMiniPier(decor, toX(x1 - 24), toY(sim.terrain.heightAt(x1 - 24)) - 0.04, -2.3, {
        ...style,
        castShadow: true,
      });
    } else {
      // Alpine glacial tarn: no lilypads, partially submerged slate boulders, scree rims, and a weathered stump.
      const boulders: [number, number, number][] = [
        [x1 + 26, -2.05, 0.56],
        [x1 + 78, -2.65, 0.68],
        [x2 - 74, -2.4, 0.6],
        [x2 - 22, -1.85, 0.5],
        [x1 + 8, 1.55, 0.34],
        [x2 - 12, 1.62, 0.36],
      ];
      boulders.forEach(([sx, sz, sc], idx) => {
        const rock = makeRock(sc, false, idx + 1, 0x8c8a84, style);
        rock.position.set(toX(sx), surfaceY - (sz < 0 ? 0.24 : 0.12), sz);
        rock.rotation.y = idx * 1.7 + 0.3;
        decor.add(rock);
      });

      const scree: [number, number, number][] = [
        [x1 - 14, -2.2, 0.3],
        [x1 - 4, -1.65, 0.24],
        [x2 + 12, -1.85, 0.28],
        [x2 + 18, 1.35, 0.24],
      ];
      scree.forEach(([sx, sz, sc], idx) => {
        const rock = makeRock(sc, false, idx + 3, 0x98948b, style);
        rock.position.set(toX(sx), toY(sim.terrain.heightAt(sx)) - 0.05, sz);
        rock.rotation.y = idx * 2.1;
        decor.add(rock);
      });

      const stump = makeStump(0.95, { ...style, castShadow: true });
      stump.position.set(toX(x2 + 26), toY(sim.terrain.heightAt(x2 + 26)) - 0.04, -2.4);
      stump.rotation.y = 0.8;
      decor.add(stump);
    }
  },

  // The fish he's diving for, swimming back and forth under the surface.
  follow(pond) {
    const fish = makeFish();
    fish.position.z = 0.4;
    fish.visible = pond.alluring();
    return {
      object: fish,
      update(sim, _dt, t) {
        clock.value = t;
        // A splash drives the fish away: hide them until the pond is alluring again.
        const alluring = pond.alluring(sim.now);
        fish.visible = alluring;
        if (!alluring) return;
        const s = Math.sin(t * 0.7);
        fish.position.x = toX(pond.midX) + s * 1.2;
        fish.position.y = toY(pond.def.surfaceY + 45) + Math.sin(t * 2.3) * 0.1;
        fish.rotation.y = Math.cos(t * 0.7) > 0 ? 0 : Math.PI;
      },
    };
  },
};
