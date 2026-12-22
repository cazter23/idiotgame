import * as THREE from 'three';
import type { Pond } from '../../sim/hazards';
import { biomeInk } from '../biomes';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { part } from '../materials';
import { makeFish, makeLilypad, makeRock, makeStump, type DecorStyle } from '../models';
import type { HazardView } from './view';

// The water stays in the static world on restart. Its clock follows the active fish.
const clock = { value: 0 };

function addReedCluster(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, scale = 1) {
  const g = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(0.04, 0.85, 4);
  const stemGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.95, 5);
  const headGeo = new THREE.CapsuleGeometry(0.048, 0.16, 4, 6);
  const opts = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  for (let i = 0; i < 4; i++) {
    const blade = part(bladeGeo, i % 2 ? 0x5c9d3e : 0x4b8736, { outline: false, castShadow: false });
    const h = 0.72 + (i % 3) * 0.22;
    blade.scale.set(1, h, 1);
    blade.position.set((i - 1.5) * 0.11, h * 0.36, ((i * 7) % 3 - 1) * 0.09);
    blade.rotation.z = (i - 1.5) * 0.16;
    g.add(blade);
  }
  for (let i = 0; i < 2; i++) {
    const stem = part(stemGeo, 0x4f7e34, { outline: false, castShadow: false });
    stem.position.set((i === 0 ? -0.1 : 0.14), 0.42, i === 0 ? -0.05 : 0.07);
    stem.rotation.z = i === 0 ? 0.1 : -0.12;
    const head = part(headGeo, 0x6b3e24, opts);
    head.position.y = 0.4;
    stem.add(head);
    g.add(stem);
  }
  g.position.set(wx, wy, wz);
  g.scale.setScalar(scale);
  decor.add(g);
}

function addMiniPier(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const pier = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const postGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.95, 6);
  const plankGeo = new THREE.BoxGeometry(0.42, 0.08, 0.9);
  for (const px of [0.15, 0.92]) {
    const post = part(postGeo, 0x6b472a, opts);
    post.position.set(px, -0.02, -0.35);
    post.rotation.z = px < 0.5 ? 0.08 : -0.06;
    pier.add(post);
  }
  for (let i = 0; i < 3; i++) {
    const plank = part(plankGeo, i % 2 ? 0x99693d : 0x875a32, opts);
    plank.position.set(0.18 + i * 0.44, 0.12, 0);
    plank.rotation.z = (i - 1) * 0.03;
    pier.add(plank);
  }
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
