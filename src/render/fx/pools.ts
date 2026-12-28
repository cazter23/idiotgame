import * as THREE from 'three';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, TetherSkinId } from '../../sim/citations';
import type { Sim } from '../../sim/sim';
import { toonRamp } from '../materials';

export interface Puff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  grow: number;
  baseScale?: number;
  /** Optional ceiling (y up) so underwater bubbles pop cleanly at the pond meniscus instead of flying skyward. */
  ceilY?: number;
}

export interface Streak {
  gravity?: number;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife?: number;
  baseOpacity?: number;
  windRibbon?: boolean;
}

/** A cartoon splat with its droplets, owning its geometries so clear() can free them. */
export type Splat = THREE.Mesh[];

export interface StonePalette {
  ring: number;
  chips: readonly number[];
}

export type BurstKind = 'stone' | 'light';

export interface FireworkWave {
  delay: number;
  x: number;
  y: number;
  palette: readonly number[];
  count: number;
}

/** Narrow context passed from Fx to the event/power effect modules without importing Fx back. */
export interface FxHost {
  readonly group: THREE.Group;
  readonly puffs: Puff[];
  readonly streaks: Streak[];
  readonly puffMatPool: THREE.MeshToonMaterial[];
  readonly basicMatPool: THREE.MeshBasicMaterial[];
  readonly quality: 'low' | 'medium' | 'high';
  readonly powerFxId: PowerFxId;
  readonly earthSkinId: EarthSkinId;
  readonly boulderSkinId: BoulderSkinId;
  readonly nimbusSkinId: NimbusSkinId;
  readonly chronoTint: number | null;
  readonly tetherSkinId: TetherSkinId;
  shakeAmount: number;
  thudSplats: number;
  readonly fireworkQueue: FireworkWave[];
  flagSparklerPos: { x: number; y: number };
  flagSparklerUntil: number;
  trailClock: number;
  tetherCrackleT: number;
  puff(x: number, y: number, z: number, n: number, color?: number, speed?: number): void;
  bubble(x: number, y: number, ceilY: number, n: number): void;
  splat(x: number, y: number, slope: number, size: 'big' | 'medium' | 'small'): void;
  spark(
    x: number,
    y: number,
    geo: THREE.BufferGeometry,
    color: number,
    vx: number,
    vy: number,
    gravity?: number,
    life?: number,
    rot?: number,
    scaleX?: number,
    scaleY?: number,
    z?: number,
  ): void;
  goldenRise(x: number, y: number, count: number, speed?: number): void;
  featherBurst(x: number, y: number): void;
  burst(x: number, y: number, kind: BurstKind, stonePalette?: StonePalette): void;
  fireworkBurst(x: number, y: number, palette: readonly number[], fullCount: number, spreadX?: number): void;
  foliageBurst(sim: Sim, xSim: number): void;
}

export const puffGeo = new THREE.SphereGeometry(0.2, 8, 6);
export const breathGeo = new THREE.SphereGeometry(0.055, 6, 5);
export const breathMat = new THREE.MeshBasicMaterial({
  color: 0xf4f9ff,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});
export const BREATH_POOL = 18;
/** Cap for pooled puff/basic materials so a peak-particle burst doesn't retain unbounded GPU materials. */
export const MAT_POOL_CAP = 128;

// Taper the tail and curl the leading end of the wind like a brush stroke.
const curl = new THREE.Shape();
curl.moveTo(-1.3, 0);
curl.bezierCurveTo(-0.4, 0.04, 0.75, -0.25, 0.72, 0.1);
curl.bezierCurveTo(0.7, 0.35, 0.35, 0.26, 0.51, 0.1);
curl.bezierCurveTo(0.24, 0.26, 0.7, 0.46, 0.78, 0.14);
curl.bezierCurveTo(0.88, -0.34, -0.1, -0.1, -1.3, 0);
export const streakGeo = new THREE.ShapeGeometry(curl);
export const chipGeo = new THREE.DodecahedronGeometry(0.12);
export const rayGeo = new THREE.PlaneGeometry(1, 16).translate(0, 8, 0);
export const impactGeo = new THREE.RingGeometry(0.87, 1, 32);

export function acquirePuffMaterial(pool: THREE.MeshToonMaterial[], color: number): THREE.MeshToonMaterial {
  const mat = pool.pop() ?? new THREE.MeshToonMaterial({
    color,
    transparent: true,
    opacity: 0.9,
    gradientMap: toonRamp,
  });
  mat.color.setHex(color);
  mat.opacity = 0.9;
  return mat;
}

export function releasePuffMaterial(pool: THREE.MeshToonMaterial[], mat: THREE.Material) {
  if (pool.length >= MAT_POOL_CAP) mat.dispose();
  else pool.push(mat as THREE.MeshToonMaterial);
}

export function acquireBasicMaterial(
  pool: THREE.MeshBasicMaterial[],
  color: number,
  opacity: number,
): THREE.MeshBasicMaterial {
  const mat = pool.pop() ?? new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  mat.color.setHex(color);
  mat.opacity = opacity;
  return mat;
}

export function releaseBasicMaterial(pool: THREE.MeshBasicMaterial[], mat: THREE.Material) {
  if (pool.length >= MAT_POOL_CAP) mat.dispose();
  else pool.push(mat as THREE.MeshBasicMaterial);
}

/** Trim pooled materials back to the cap, disposing overflow (used by clear()). */
export function trimMaterialPools(puffPool: THREE.MeshToonMaterial[], basicPool: THREE.MeshBasicMaterial[]) {
  while (puffPool.length > MAT_POOL_CAP) puffPool.pop()!.dispose();
  while (basicPool.length > MAT_POOL_CAP) basicPool.pop()!.dispose();
}
