import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { BiomeMap } from './biomes';
import { FRONT_Z, toX, toY } from './coords';
import { toonVertexColors } from './materials';

export interface GrassUniforms {
  breeze: THREE.IUniform<number>;
  gustPos: THREE.IUniform<THREE.Vector2>;
  gustDir: THREE.IUniform<THREE.Vector2>;
  gustPower: THREE.IUniform<number>;
}

export function createGrassUniforms(): GrassUniforms {
  return {
    breeze: { value: 0 },
    gustPos: { value: new THREE.Vector2(0, 0) },
    gustDir: { value: new THREE.Vector2(1, 0) },
    gustPower: { value: 0 },
  };
}

/** Kick nearby grass blades along a player gust (world units, Y up). */
export function applyGrassGust(u: GrassUniforms, x: number, y: number, dx: number, dy: number, strength: number) {
  u.gustPos.value.set(x, y);
  u.gustDir.value.set(dx, dy);
  u.gustPower.value = Math.min(1.6, 0.65 + strength * 0.08);
}

/** Exponentially relax a gust ripple back to the calm mountain breeze. */
export function decayGrassGust(u: GrassUniforms, dt: number) {
  if (u.gustPower.value <= 0) return;
  u.gustPower.value *= Math.exp(-dt * 4.2);
  if (u.gustPower.value < 0.001) u.gustPower.value = 0;
}

/** One draw for all blades. Only their tips catch the breeze and player gusts. */
export function meadow(
  sim: Sim,
  random: () => number,
  uniforms: GrassUniforms,
  biomes: BiomeMap = new BiomeMap(sim.level.biomes),
) {
  const pos: number[] = [],
    colors: number[] = [],
    tips: number[] = [];
  const glacier = sim.level.visualTheme === 'glacier-aurora';
  const color = new THREE.Color();
  const bladePalette: readonly [number, number, number] = glacier
    ? [0x9dd8ea, 0xbfeef7, 0xa8dcf2]
    : sim.level.visualTheme === 'autumn-storm'
      ? [0xdca33c, 0xc97b36, 0xd8c6a2]
      : [0xc1ec52, 0xf6c859, 0xf5dfae];
  const gaps = [...sim.level.ponds, ...sim.level.chasms, ...(sim.level.iceZones ?? [])];
  const minX = sim.level.surface[1].x + 15;
  const maxX = Math.min(sim.level.surface[sim.level.surface.length - 2].x, glacier ? sim.level.summitX - 180 : biomes.ridgeX);
  const stepBase = glacier ? 11 : 5;
  const stepRand = glacier ? 16 : 10;
  for (let x = minX; x < maxX; x += stepBase + random() * stepRand) {
    if (gaps.some((p) => x > p.x1 - 14 && x < p.x2 + 14)) continue;
    const z = random() < 0.57 ? FRONT_Z - 0.16 - random() * 0.6 : -2.8 - random() * 3.6;
    const h = glacier ? 0.07 + random() ** 2 * 0.19 : 0.09 + random() ** 2 * 0.28;
    biomes.color(x, bladePalette, color);
    const halfCount = glacier ? 2 : 3;
    for (let i = -halfCount; i <= halfCount; i++) {
      const px = x + i * 2;
      const wx = toX(px),
        y = toY(sim.terrain.heightAt(px)) - 0.045;
      pos.push(wx - 0.055, y, z, wx + 0.055, y, z, wx + i * 0.05, y + h * (0.55 + random()), z);
      const { r, g, b } = color;
      if (glacier) {
        colors.push(r * 0.48, g * 0.62, b * 0.72, r * 0.48, g * 0.62, b * 0.72, r, g, b);
      } else {
        colors.push(r * 0.25, g * 0.45, b * 0.3, r * 0.25, g * 0.45, b * 0.3, r, g, b);
      }
      tips.push(0, 0, 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('tip', new THREE.Float32BufferAttribute(tips, 1));
  geo.computeVertexNormals();
  const mat = toonVertexColors();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = uniforms.breeze;
    shader.uniforms.uGustPos = uniforms.gustPos;
    shader.uniforms.uGustDir = uniforms.gustDir;
    shader.uniforms.uGustPower = uniforms.gustPower;
    shader.vertexShader =
      'attribute float tip; uniform float breeze; uniform vec2 uGustPos; uniform vec2 uGustDir; uniform float uGustPower;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = 0.085 * sin(position.x * 2.0 + breeze * 3.0 + position.z);
        float dGust = length(position.xy - uGustPos);
        float hit = max(0.0, 1.0 - dGust / 5.5) * uGustPower;
        transformed.x += tip * (sway + uGustDir.x * hit * 0.42);
        transformed.y += tip * (uGustDir.y * hit * 0.14 - abs(uGustDir.x) * hit * 0.14);`,
      );
  };
  return new THREE.Mesh(geo, mat);
}
