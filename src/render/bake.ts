import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge every static mesh under `root` into one mesh per material, with world
 * transforms baked in. Hundreds of trees, rocks, spikes and their outlines become
 * a handful of draw calls. Only call this on things that never move.
 */
export function bakeStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const hasMap = Boolean((m.material as THREE.MeshToonMaterial).map);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && !(hasMap && name === 'uv')) g.deleteAttribute(name);
    }
    g.applyMatrix4(m.matrixWorld);
    let entry = byMat.get(m.material);
    if (!entry) {
      entry = { geos: [], cast: m.castShadow, receive: m.receiveShadow };
      byMat.set(m.material, entry);
    }
    entry.geos.push(g);
  });
  const out = new THREE.Group();
  for (const [mat, { geos, cast, receive }] of byMat) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    out.add(mesh);
  }
  return out;
}
