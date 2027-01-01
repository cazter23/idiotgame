import * as THREE from 'three';
import type { Gary } from '../sim/gary';
import type { Sim } from '../sim/sim';
import { part, toonRamp } from './materials';

/**
 * Shared unit geometries for the 6 lazy mountain set-piece views.
 * Constructed once at module load so restarts keep GPU geometry counts flat.
 */
export const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
export const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
export const CYL_FINE_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
export const CONE_GEO = new THREE.ConeGeometry(0.5, 1, 7);
export const PYRAMID_GEO = new THREE.ConeGeometry(0.5, 1, 4);
export const SPHERE_GEO = new THREE.SphereGeometry(0.5, 12, 9);
export const ICO_GEO = new THREE.IcosahedronGeometry(0.5, 1);
export const DODEC_GEO = new THREE.DodecahedronGeometry(0.5, 0);
export const OCT_GEO = new THREE.OctahedronGeometry(0.5, 0);
export const RING_GEO = new THREE.TorusGeometry(0.5, 0.09, 8, 24);
export const THIN_RING_GEO = new THREE.TorusGeometry(0.5, 0.045, 6, 20);
export const DISC_GEO = new THREE.CircleGeometry(0.5, 20);
export const PLANE_GEO = new THREE.PlaneGeometry(1, 1);

export interface CelMatOpts {
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
}

export interface BasicMatOpts {
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  depthTest?: boolean;
  side?: THREE.Side;
}

const celMatCache = new Map<string, THREE.MeshToonMaterial>();
const basicMatCache = new Map<string, THREE.MeshBasicMaterial>();

/** Create a fresh (uncached) 3-step cel material with the shared `toonRamp`. Caller owns disposal. */
export function createCelMat(color: number, opts: CelMatOpts = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: toonRamp,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? (opts.emissive ? 1 : 0),
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? !(opts.transparent ?? false),
    side: opts.side ?? THREE.FrontSide,
  });
}

/** Cached 3-step cel material sharing `toonRamp` across every mountain view. Do NOT mutate or dispose. */
export function celMat(color: number, opts: CelMatOpts = {}): THREE.MeshToonMaterial {
  const emissive = opts.emissive ?? 0x000000;
  const emissiveIntensity = opts.emissiveIntensity ?? (emissive ? 1 : 0);
  const transparent = opts.transparent ?? false;
  const opacity = opts.opacity ?? 1;
  const depthWrite = opts.depthWrite ?? !transparent;
  const side = opts.side ?? THREE.FrontSide;
  const key = `${color}|${emissive}|${emissiveIntensity}|${transparent ? 1 : 0}|${opacity}|${depthWrite ? 1 : 0}|${side}`;
  let mat = celMatCache.get(key);
  if (!mat) {
    mat = createCelMat(color, { emissive, emissiveIntensity, transparent, opacity, depthWrite, side });
    celMatCache.set(key, mat);
  }
  return mat;
}

/** Create a fresh (uncached) unlit basic material. Caller owns disposal. */
export function createBasicMat(color: number, opacityOrOpts: number | BasicMatOpts = 1): THREE.MeshBasicMaterial {
  const opts: BasicMatOpts = typeof opacityOrOpts === 'number' ? { opacity: opacityOrOpts } : opacityOrOpts;
  const opacity = opts.opacity ?? 1;
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opts.transparent ?? opacity < 1,
    opacity,
    depthWrite: opts.depthWrite ?? opacity >= 1,
    depthTest: opts.depthTest ?? true,
    side: opts.side ?? THREE.FrontSide,
  });
}

/** Cached unlit basic material for glints, sparks, rings, and ink silhouettes. Do NOT mutate or dispose. */
export function basicMat(color: number, opacityOrOpts: number | BasicMatOpts = 1): THREE.MeshBasicMaterial {
  const opts: BasicMatOpts = typeof opacityOrOpts === 'number' ? { opacity: opacityOrOpts } : opacityOrOpts;
  const opacity = opts.opacity ?? 1;
  const transparent = opts.transparent ?? opacity < 1;
  const depthWrite = opts.depthWrite ?? opacity >= 1;
  const depthTest = opts.depthTest ?? true;
  const side = opts.side ?? THREE.FrontSide;
  const key = `${color}|${transparent ? 1 : 0}|${opacity}|${depthWrite ? 1 : 0}|${depthTest ? 1 : 0}|${side}`;
  let mat = basicMatCache.get(key);
  if (!mat) {
    mat = createBasicMat(color, { transparent, opacity, depthWrite, depthTest, side });
    basicMatCache.set(key, mat);
  }
  return mat;
}

/** Create and attach a positioned child group. */
export function makeGroup(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const node = new THREE.Group();
  parent.add(node);
  node.position.set(x, y, z);
  return node;
}

/** Add a positioned, scaled, Z-rotated cel-shaded primitive to `parent`. */
export function placeShape(
  parent: THREE.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle = 0,
  geo: THREE.BufferGeometry = BOX_GEO,
  opts: { outline?: number | false; castShadow?: boolean; emissive?: number; side?: THREE.Side } = {},
): THREE.Mesh {
  const node = part(geo, color, {
    outline: opts.outline ?? false,
    castShadow: opts.castShadow ?? false,
    emissive: opts.emissive,
    side: opts.side,
  });
  node.position.set(x, y, z);
  node.scale.set(w, h, d);
  node.rotation.z = angle;
  parent.add(node);
  return node;
}

/** Add a cel-shaded beam connecting `(x1, y1)` and `(x2, y2)` at depth `z`. */
export function placeBeam(
  parent: THREE.Object3D,
  color: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z: number,
  w: number,
  opts: { outline?: number | false; castShadow?: boolean; emissive?: number; side?: THREE.Side } = {},
): THREE.Mesh {
  return placeShape(
    parent,
    color,
    (x1 + x2) / 2,
    (y1 + y2) / 2,
    z,
    Math.hypot(x2 - x1, y2 - y1),
    w,
    w,
    Math.atan2(y2 - y1, x2 - x1),
    BOX_GEO,
    opts,
  );
}

/**
 * Active Garys for rendering/proximity reactions.
 * Always falls back cleanly to `[sim.gary]` if `sim.garys` is absent (e.g. lightweight test mocks).
 */
export function activeGarys(sim: Pick<Sim, 'gary'> & Partial<Pick<Sim, 'garys'>>): readonly Gary[] {
  return sim.garys && sim.garys.length > 0 ? sim.garys : [sim.gary];
}
