import * as THREE from 'three';
import type { Pond } from '../../sim/hazards';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { makeFish, makeLilypad } from '../models';
import type { HazardView } from './view';

// The water stays in the static world on restart. Its clock follows the active fish.
const clock = { value: 0 };

export const POND_VIEW: HazardView<Pond> = {
  build(pond, _sim, { group, decor }) {
    const shape = new THREE.Shape(pond.poly.map((p) => new THREE.Vector2(toX(p.x), toY(p.y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: FRONT_Z - BACK_Z - 0.4, bevelEnabled: false });
    geo.translate(0, 0, BACK_Z + 0.2);
    const water = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { time: clock, surface: { value: toY(pond.def.surfaceY) } },
        vertexShader: `
          varying vec3 p;
          void main() {
            p = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: `
          varying vec3 p;
          uniform float time, surface;
          void main() {
            float depth = max(0., surface - p.y);
            float wave = sin(p.z * 8. + sin(p.x * 3. + time) + time * 1.7);
            float glint = smoothstep(.88,1.,wave) * smoothstep(.25,.9,sin(p.x*4. - time + p.z*2.5 + sin(p.z*4. + time)));
            float foam = 1. - smoothstep(.02,.09,depth);
            vec3 water = mix(vec3(.025,.63,.72),vec3(.01,.14,.34),smoothstep(0.,2.4,depth));
            float light = foam * (p.z > 2.38 ? .85 : glint);
            gl_FragColor = vec4(mix(water,vec3(.86,1.,1.),light), .57 + .32*light);
            #include <colorspace_fragment>
          }`,
      }),
    );
    water.renderOrder = 2;
    group.add(water);

    // Floating lilypads near the banks so the pond reads lively without blocking the fish or Gary.
    const surfaceY = toY(pond.def.surfaceY) + 0.03;
    const pads: [number, number, number, number][] = [
      [0.24, -1.5, 1.05, 0.4],
      [0.74, -1.2, 0.9, 2.1],
      [0.32, 1.25, 0.8, 3.8],
    ];
    for (const [frac, z, sc, rot] of pads) {
      const pad = makeLilypad(sc);
      const wx = toX(THREE.MathUtils.lerp(pond.def.x1, pond.def.x2, frac));
      pad.position.set(wx, surfaceY, z);
      pad.rotation.y = rot;
      decor.add(pad);
    }
  },

  // The fish he's diving for, swimming back and forth under the surface.
  follow(pond) {
    const fish = makeFish();
    fish.position.z = 0.4;
    return {
      object: fish,
      update(_sim, _dt, t) {
        clock.value = t;
        const s = Math.sin(t * 0.7);
        fish.position.x = toX(pond.midX) + s * 1.2;
        fish.position.y = toY(pond.def.surfaceY + 45) + Math.sin(t * 2.3) * 0.1;
        fish.rotation.y = Math.cos(t * 0.7) > 0 ? 0 : Math.PI;
      },
    };
  },
};
