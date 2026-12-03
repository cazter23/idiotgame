import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Three-step cel shading ramp shared by every toon material. */
const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const toonCache = new Map<string, THREE.MeshToonMaterial>();

/** Cached cartoon material for a colour. */
export function toon(color: number, opts: { emissive?: number; transparent?: boolean; opacity?: number } = {}) {
  const key = `${color}|${opts.emissive ?? 0}|${opts.opacity ?? 1}`;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color,
      gradientMap: ramp,
      emissive: opts.emissive ?? 0x000000,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });
    toonCache.set(key, m);
  }
  return m;
}

export function toonVertexColors() {
  return new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
}

const outlineMat = new THREE.ShaderMaterial({
  uniforms: { thickness: { value: 0.035 }, color: { value: new THREE.Color(0x1b1d2b) } },
  vertexShader: /* glsl */ `
    uniform float thickness;
    void main() {
      vec3 p = position + normalize(normal) * thickness;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});

const outlineGeoCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * Cartoon ink outline (inverted hull). Adds a slightly inflated, back-face-only
 * black copy of the mesh as a child.
 */
export function outline<T extends THREE.Mesh>(mesh: T, thickness = 0.035): T {
  let geo = outlineGeoCache.get(mesh.geometry);
  if (!geo) {
    // Smooth normals so the hull doesn't crack at hard edges.
    const g = mesh.geometry.clone();
    g.deleteAttribute('uv');
    geo = mergeVertices(g, 1e-3);
    geo.computeVertexNormals();
    outlineGeoCache.set(mesh.geometry, geo);
  }
  const mat = thickness === 0.035 ? outlineMat : outlineMat.clone();
  if (mat !== outlineMat) (mat as THREE.ShaderMaterial).uniforms.thickness.value = thickness;
  const o = new THREE.Mesh(geo, mat);
  o.castShadow = false;
  o.receiveShadow = false;
  o.name = 'outline';
  mesh.add(o);
  return mesh;
}

/** A mesh with a toon material that casts shadows. */
export function part(geo: THREE.BufferGeometry, color: number, opts: { outline?: number | false; emissive?: number } = {}) {
  const m = new THREE.Mesh(geo, toon(color, { emissive: opts.emissive }));
  m.castShadow = true;
  m.receiveShadow = true;
  if (opts.outline !== false) outline(m, opts.outline ?? 0.035);
  return m;
}
