import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRng } from './rng';

/** Three-step cel shading ramp shared by every toon material. */
export const toonRamp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const ramp = toonRamp;

const toonCache = new Map<string, THREE.MeshToonMaterial>();

/** Cached cartoon material for a colour. */
export function toon(
  color: number,
  opts: { emissive?: number; transparent?: boolean; opacity?: number; side?: THREE.Side } = {},
) {
  const side = opts.side ?? THREE.FrontSide;
  const key = `${color}|${opts.emissive ?? 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${side}`;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color,
      gradientMap: ramp,
      emissive: opts.emissive ?? 0x000000,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      side,
    });
    toonCache.set(key, m);
  }
  return m;
}

const texturedToonCache = new Map<string, THREE.MeshToonMaterial>();

/** Cached 3-step toon material with a colour texture map (for UV-textured glTF models). */
export function toonTextured(map: THREE.Texture, color = 0xffffff, opts: { emissive?: number; side?: THREE.Side } = {}) {
  const key = `${map.uuid}|${color}|${opts.emissive ?? 0}|${opts.side ?? THREE.FrontSide}`;
  let m = texturedToonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      map,
      color,
      gradientMap: ramp,
      emissive: opts.emissive ?? 0x000000,
      side: opts.side ?? THREE.FrontSide,
    });
    texturedToonCache.set(key, m);
  }
  return m;
}

export function toonVertexColors(map?: THREE.Texture) {
  return new THREE.MeshToonMaterial({ vertexColors: true, map: map ?? null, gradientMap: ramp });
}

export const DEFAULT_INK = 0x1b1d2b;

const outlineMat = new THREE.ShaderMaterial({
  uniforms: { thickness: { value: 0.035 }, color: { value: new THREE.Color(DEFAULT_INK) } },
  vertexShader: /* glsl */ `
    uniform float thickness;
    void main() {
      vec3 p = position + normalize(normal) * thickness;
      vec4 mvPosition = vec4(p, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * mvPosition;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});
outlineMat.userData.isOutline = true;

const outlineMatCache = new Map<string, THREE.ShaderMaterial>([[`0.035|${DEFAULT_INK}`, outlineMat]]);
const outlineGeoCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Returns true when a material is one of our cached inverted-hull outline shaders. */
export function isOutlineMaterial(mat: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(mat)) return mat.some((m) => m.userData?.isOutline === true);
  return mat.userData?.isOutline === true;
}

/** Shared smooth-normal geometry for inverted-hull outlines (cached per source geometry). */
export function getOutlineGeo(src: THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = outlineGeoCache.get(src);
  if (!geo) {
    // Smooth normals so the hull doesn't crack at hard edges.
    const g = src.clone();
    g.deleteAttribute('uv');
    geo = mergeVertices(g, 1e-3);
    // mergeVertices may return the input geometry itself; only free the temporary clone when it's distinct.
    if (geo !== g) g.dispose();
    geo.computeVertexNormals();
    outlineGeoCache.set(src, geo);
  }
  return geo;
}

/** Shared inverted-hull outline shader material cached by thickness and ink colour. */
export function getOutlineMat(thickness = 0.035, color = DEFAULT_INK): THREE.ShaderMaterial {
  const key = Math.round(thickness * 10000) / 10000;
  const cacheKey = `${key}|${color}`;
  let mat = outlineMatCache.get(cacheKey);
  if (!mat) {
    mat = outlineMat.clone();
    mat.uniforms.thickness.value = key;
    mat.uniforms.color.value = new THREE.Color(color);
    mat.userData.isOutline = true;
    outlineMatCache.set(cacheKey, mat);
  }
  return mat;
}

/**
 * Cartoon ink outline (inverted hull). Adds a slightly inflated, back-face-only
 * copy of the mesh as a child.
 */
export function outline<T extends THREE.Mesh>(mesh: T, thickness = 0.035, color = DEFAULT_INK): T {
  const o = new THREE.Mesh(getOutlineGeo(mesh.geometry), getOutlineMat(thickness, color));
  o.castShadow = false;
  o.receiveShadow = false;
  o.name = 'outline';
  mesh.add(o);
  return mesh;
}

/** A mesh with a toon material that casts shadows. */
export function part(
  geo: THREE.BufferGeometry,
  color: number,
  opts: { outline?: number | false; ink?: number; castShadow?: boolean; emissive?: number; side?: THREE.Side } = {},
) {
  const m = new THREE.Mesh(geo, toon(color, { emissive: opts.emissive, side: opts.side }));
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = true;
  if (opts.outline !== false) outline(m, opts.outline ?? 0.035, opts.ink);
  return m;
}

export type CraftGrain = 'cloth' | 'fur';
const craftTexCache = new Map<CraftGrain, THREE.CanvasTexture>();

/** Seamless painterly 128×128 grain texture multiplied over toon character colours. */
function makeCraftTexture(grain: CraftGrain): THREE.CanvasTexture {
  const existing = craftTexCache.get(grain);
  if (existing) return existing;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6f5f2';
  ctx.fillRect(0, 0, size, size);

  const r = seededRng(grain === 'cloth' ? 313 : 617);
  if (grain === 'cloth') {
    // Soft woven cross-hatch & gouache flecks so clothes read painted instead of plastic.
    for (let i = 0; i < 90; i++) {
      const x = r() * size;
      const y = r() * size;
      const horiz = r() > 0.5;
      const len = 10 + r() * 18;
      const thick = 2 + r() * 2.5;
      ctx.fillStyle = r() > 0.45 ? 'rgba(255, 255, 248, 0.22)' : 'rgba(65, 58, 52, 0.09)';
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.fillRect(x + ox, y + oy, horiz ? len : thick, horiz ? thick : len);
        }
      }
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,244,0.18)' : 'rgba(55,50,48,0.08)';
      ctx.fillRect(r() * size, r() * size, 2, 2);
    }
  } else {
    // Soft plush fur dabs + tiny fleece flecks so elongated bodies read cozy instead of striped.
    for (let i = 0; i < 180; i++) {
      const x = r() * size;
      const y = r() * size;
      const w = 5 + r() * 6;
      const h = 3 + r() * 3.5;
      const light = r() > 0.44;
      ctx.fillStyle = light ? 'rgba(255, 246, 232, 0.15)' : 'rgba(52, 34, 24, 0.09)';
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.ellipse(x + ox, y + oy, w * 0.5, h * 0.5, (r() - 0.5) * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255, 248, 236, 0.14)' : 'rgba(48, 32, 22, 0.07)';
      ctx.fillRect(r() * size, r() * size, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  craftTexCache.set(grain, tex);
  return tex;
}

/** Cached toon material with a subtle painterly cloth/fur grain (falls back to flat toon in Node). */
export function toonCraft(
  color: number,
  grain: CraftGrain,
  opts: { emissive?: number; side?: THREE.Side } = {},
): THREE.MeshToonMaterial {
  if (typeof document === 'undefined') return toon(color, { emissive: opts.emissive });
  return toonTextured(makeCraftTexture(grain), color, opts);
}

const CONTACT_SHADOW_GEO = new THREE.CircleGeometry(1, 20);
const CONTACT_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x39253b,
  transparent: true,
  opacity: 0.26,
  depthWrite: false,
});

/** Shared soft plum-tinted ground contact shadow (zero per-spawn GPU allocations). */
export function makeContactShadow(rx: number, rz = rx): THREE.Mesh {
  const m = new THREE.Mesh(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT);
  m.name = 'contactShadow';
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

export const GLOW_PLANE_GEO = new THREE.PlaneGeometry(2, 2);
let cachedGlowTex: THREE.CanvasTexture | null = null;
let localGlowsAllowed = true;

/** Gate decorative additive local glow pools on graphics quality (off on 'low'). */
export function setGlowQuality(quality: 'low' | 'medium' | 'high') {
  localGlowsAllowed = quality !== 'low';
}

export function glowsEnabled(): boolean {
  return localGlowsAllowed;
}

/** Shared 64×64 soft radial white-to-transparent texture for additive local glow pools. */
export function getGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedGlowTex) return cachedGlowTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient?.(size / 2, size / 2, 0, size / 2, size / 2, size / 2) as
    | CanvasGradient
    | undefined;
  if (!grad || typeof grad.addColorStop !== 'function') return null;
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.58)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTex = tex;
  return tex;
}

/** Lightweight additive radial glow disc reusing module-level geometry and cached texture (dispose mesh.material on teardown). */
export function makeGlowMesh(
  radius: number,
  color: number,
  opacity = 0.45,
): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const tex = getGlowTexture();
  const mat = new THREE.MeshBasicMaterial({
    color,
    ...(tex ? { map: tex } : {}),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(GLOW_PLANE_GEO, mat);
  mesh.scale.setScalar(radius);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
