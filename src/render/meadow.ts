import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { biomeColor, RIDGE_X } from './biomes';
import { FRONT_Z, toX, toY } from './coords';
import { toonVertexColors } from './materials';

/** One draw for all blades. Only their tips catch the breeze. */
export function meadow(sim: Sim, random: () => number, time: THREE.IUniform<number>) {
  const pos: number[] = [], colors: number[] = [], tips: number[] = [];
  const color = new THREE.Color();
  const gaps = [...sim.level.ponds, ...sim.level.chasms];
  for (let x = -385; x < RIDGE_X; x += 5 + random() * 10) {
    if (gaps.some(p => x > p.x1 - 14 && x < p.x2 + 14)) continue;
    const z = random() < .57 ? FRONT_Z - .16 - random()*.6 : -2.8 - random()*3.6;
    const h = .09 + random()**2 * .28;
    biomeColor(x, [0xc1ec52, 0xf6c859, 0xf5dfae], color);
    for (let i = -3; i <= 3; i++) {
      const px = x + i * 2;
      const wx = toX(px), y = toY(sim.terrain.heightAt(px)) - .045;
      pos.push(wx-.055,y,z, wx+.055,y,z, wx+i*.05,y+h*(.55+random()),z);
      const {r,g,b} = color;
      colors.push(r*.25,g*.45,b*.3, r*.25,g*.45,b*.3, r,g,b);
      tips.push(0,0,1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('tip',new THREE.Float32BufferAttribute(tips,1));
  geo.computeVertexNormals();
  const mat = toonVertexColors();
  mat.onBeforeCompile = shader => {
    shader.uniforms.breeze = time;
    shader.vertexShader = 'attribute float tip; uniform float breeze;\n' +
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.x += tip * .085 * sin(position.x * 2. + breeze * 3. + position.z);');
  };
  return new THREE.Mesh(geo, mat);
}
