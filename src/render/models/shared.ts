import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { outline, part, toonCraft, type CraftGrain } from '../materials';

// Shared primitive/rig helpers for the sculpted models (Gary's is in gary-model.ts). Environment scenery clones
// preloaded CC0 glTF assets synchronously with primitive fallbacks; hero creatures and shrines/graves are sculpted.

export const COLORS = {
  bear: 0x7a4b2a,
  bearLight: 0xc89b6d,
  rock: 0x8c8073,
  rockDark: 0x6e655b,
  grass: 0x6fbf4a,
  wood: 0x8a5a2b,
  gold: 0xffc93c,
  ink: 0x1b1d2b,
};

export function craftPart(
  geo: THREE.BufferGeometry,
  color: number,
  grain: CraftGrain,
  opts: { outline?: number | false; ink?: number; castShadow?: boolean; emissive?: number; side?: THREE.Side } = {},
) {
  const m = new THREE.Mesh(geo, toonCraft(color, grain, { emissive: opts.emissive, side: opts.side }));
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = true;
  if (opts.outline !== false) outline(m, opts.outline ?? 0.03, opts.ink);
  return m;
}

/** Faceted low-poly look: every triangle gets its own flat normal. */
export function facet(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

export interface BakedPart {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

/**
 * Merge rigid child meshes under a rig pivot by (material, shadow flags) into reusable cached meshes.
 * Preserves bucket insertion order so the primary coat/fill mesh stays at index 0.
 */
export function bakeRigidGroup(src: THREE.Group): BakedPart[] {
  src.updateMatrixWorld(true);
  const buckets = new Map<
    string,
    { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; geos: THREE.BufferGeometry[] }
  >();
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const mat = m.material as THREE.MeshToonMaterial;
    const hasMap = Boolean(mat.map);
    const hasColors = Boolean(mat.vertexColors);
    for (const name of Object.keys(g.attributes)) {
      if (
        name !== 'position' &&
        name !== 'normal' &&
        !(hasMap && name === 'uv') &&
        !(hasColors && name === 'color')
      ) {
        g.deleteAttribute(name);
      }
    }
    g.applyMatrix4(m.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const key = `${m.material.uuid}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { mat: m.material, castShadow: m.castShadow, receiveShadow: m.receiveShadow, geos: [] };
      buckets.set(key, entry);
    }
    entry.geos.push(g);
  });
  const out: BakedPart[] = [];
  for (const { mat, castShadow, receiveShadow, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    out.push({ geo: merged, mat, castShadow, receiveShadow });
  }
  return out;
}

export function addBakedParts(target: THREE.Group, parts: readonly BakedPart[]) {
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, p.mat);
    m.castShadow = p.castShadow;
    m.receiveShadow = p.receiveShadow;
    target.add(m);
  }
}

/** Optional outline and shadow settings so background scenery can sit behind gameplay entities. */
export interface DecorStyle {
  outline?: number | false;
  ink?: number;
  castShadow?: boolean;
}

/** Lumpy low-poly blob (radius 1) that snow caps and drifts are squashed from. */
export const SNOW_LUMP = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(1 + 0.1 * Math.sin(v.x * 7.3 + v.z * 4.1));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return facet(g);
})();

/** Snow (with a touch of glow so it stays white in the sunset light). */
export const snowPart = (geo: THREE.BufferGeometry, defaultOutline: number, style?: DecorStyle) =>
  part(geo, 0xf2f6fa, {
    outline: style?.outline ?? defaultOutline,
    ink: style?.ink,
    castShadow: style?.castShadow,
    emissive: 0x1c2026,
  });
