import * as THREE from 'three';
import { part, toon, toonCraft } from '../materials';

// Every GPU geometry made by the wardrobe is interned here. Rebuilding a rig or dropping a souvenir only
// allocates Object3Ds; the geometry and inverted-hull outline buffers remain shared for the whole session.
export const geometryCache = new Map<string, THREE.BufferGeometry>();

export function geo<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
  let value = geometryCache.get(key);
  if (!value) {
    value = create();
    geometryCache.set(key, value);
  }
  return value as T;
}

export function cloth(
  geometry: THREE.BufferGeometry,
  color: number,
  opts: { outline?: number | false; side?: THREE.Side; emissive?: number } = {},
) {
  const mesh = part(geometry, color, { outline: opts.outline ?? 0.015, emissive: opts.emissive });
  mesh.material = toonCraft(color, 'cloth', { emissive: opts.emissive, side: opts.side });
  return mesh;
}

export function thin<T extends THREE.Mesh>(mesh: T): T {
  // Open brims and transparent face gear must not self-shadow along their paper-thin rims.
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function basicGlow(color: number, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
  });
}

export const VEIL_MAT = new THREE.MeshToonMaterial({
  color: 0xf8fff4, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide,
});
export const GLINT_MAT = basicGlow(0xc9f4ff, 0.92);
export const GOLD_GLOW_MAT = basicGlow(0xffe68a, 0.92);
export const SILVER_GLOW_MAT = basicGlow(0xdcecff, 0.92);
export const WIZARD_ORB_MAT = basicGlow(0xa8eaff, 0.92);

export function mesh(geometry: THREE.BufferGeometry, color: number, outlineWidth: number | false = 0.012) {
  return part(geometry, color, { outline: outlineWidth });
}

export function positioned<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

export function makeStarGeometry(radius: number, depth = 0.018) {
  return geo(`skin-star:${radius}:${depth}`, () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? radius * 0.44 : radius;
      const a = i * Math.PI / 5 + Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geometry.translate(0, 0, -depth / 2);
    return geometry;
  });
}

export function makeCrescentGeometry(outerR: number) {
  return geo(`skin-crescent:${outerR}`, () => {
    const shape = new THREE.Shape();
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI * 0.72 + (i / steps) * Math.PI * 1.44;
      const x = Math.cos(a) * outerR;
      const y = Math.sin(a) * outerR;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    const innerR = outerR * 0.82;
    const offset = outerR * 0.42;
    for (let i = steps; i >= 0; i--) {
      const a = -Math.PI * 0.56 + (i / steps) * Math.PI * 1.12;
      shape.lineTo(offset + Math.cos(a) * innerR, Math.sin(a) * innerR);
    }
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  });
}

export function flatCircle(radius: number, color: number, segments = 16) {
  return thin(new THREE.Mesh(
    geo(`skin-circle:${radius}:${segments}`, () => new THREE.CircleGeometry(radius, segments)),
    toon(color),
  ));
}
