import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge static meshes under `root` into chunked meshes (one per chunk, material,
 * and shadow-flag combo) with world transforms baked in. Off-screen chunks can
 * then be frustum-culled instead of transforming the whole mountain every frame.
 * Only call this on things that never move.
 */
export function bakeStatic(root: THREE.Object3D, chunkWidth = 18): THREE.Group {
  root.updateMatrixWorld(true);
  const buckets = new Map<
    string,
    { mat: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }
  >();
  const box = new THREE.Box3();
  root.traverse((o) => {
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
    box.setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
    const centerX = (box.min.x + box.max.x) * 0.5;
    const chunk = Math.floor(centerX / chunkWidth);
    const key = `${chunk}|${m.material.uuid}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { mat: m.material, cast: m.castShadow, receive: m.receiveShadow, geos: [] };
      buckets.set(key, entry);
    }
    entry.geos.push(g);
  });
  const out = new THREE.Group();
  for (const { mat, geos, cast, receive } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    out.add(mesh);
  }
  return out;
}
