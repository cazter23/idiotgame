import * as THREE from 'three';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, TetherSkinId } from '../../sim/citations';
import type { Sim } from '../../sim/sim';
import { toonRamp } from '../materials';

export type StreakBatch = 'chip' | 'streak' | 'impact' | 'ray';

export interface PuffSlot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  grow: number;
  baseScale: number;
  hasCeil: boolean;
  ceilY: number;
  color: number;
}

export interface StreakSlot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  life: number;
  maxLife: number;
  gravity: number;
  baseOpacity: number;
  windRibbon: boolean;
  color: number;
}

/** A merged cartoon splat mesh (blob + droplets in 1 draw call), owning its geometry so clear() can free it. */
export type Splat = THREE.Mesh;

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

export interface SpawnStreakOptions {
  x: number;
  y: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color: number;
  opacity?: number;
  maxLife?: number;
  gravity?: number;
  windRibbon?: boolean;
}

/** Narrow context passed from Fx to the event/power effect modules without importing Fx back. */
export interface FxHost {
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
  spawnStreak(batch: StreakBatch, opts: SpawnStreakOptions): void;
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
export const PUFF_POOL = 512;
export const CHIP_POOL = 512;
export const STREAK_POOL = 256;
export const IMPACT_POOL = 64;
export const RAY_POOL = 64;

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

export function batchForGeo(geo: THREE.BufferGeometry): StreakBatch {
  if (geo === chipGeo) return 'chip';
  if (geo === impactGeo) return 'impact';
  if (geo === rayGeo) return 'ray';
  return 'streak';
}

/**
 * Patch a material to multiply its fragment alpha by a per-instance `aOpacity` attribute.
 * Paired with `instanceColor` (primed at init) so every particle in an InstancedMesh gets
 * independent tint and smooth fade in a single draw call with zero mid-climb shader recompiles.
 */
function applyInstanceOpacity<T extends THREE.Material>(mat: T): T {
  mat.customProgramCacheKey = () => 'fx-instance-opacity-v1';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aOpacity;\nvarying float vInstanceOpacity;',
      )
      .replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvInstanceOpacity = aOpacity;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vInstanceOpacity;',
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity * vInstanceOpacity );',
      );
  };
  return mat;
}

export const puffInstancedMat = applyInstanceOpacity(
  new THREE.MeshToonMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    gradientMap: toonRamp,
  }),
);

export const basicInstancedMat = applyInstanceOpacity(
  new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  }),
);

/**
 * Clone `source` with its own per-instance `aOpacity` InstancedBufferAttribute so Fx.dispose()
 * can free per-instance GPU buffers without affecting shared module-level base geometries.
 */
export function createInstancedGeo(
  source: THREE.BufferGeometry,
  capacity: number,
): { geo: THREE.BufferGeometry; opacities: Float32Array; opacityAttr: THREE.InstancedBufferAttribute } {
  const geo = source.clone();
  const opacities = new Float32Array(capacity);
  const opacityAttr = new THREE.InstancedBufferAttribute(opacities, 1);
  opacityAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aOpacity', opacityAttr);
  return { geo, opacities, opacityAttr };
}

export function createPuffSlot(): PuffSlot {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    max: 1,
    grow: 1,
    baseScale: 1,
    hasCeil: false,
    ceilY: 0,
    color: 0xffffff,
  };
}

export function createStreakSlot(): StreakSlot {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    sx: 1,
    sy: 1,
    sz: 1,
    life: 0,
    maxLife: 0.45,
    gravity: 0,
    baseOpacity: 0.85,
    windRibbon: false,
    color: 0xffffff,
  };
}

export function copyPuffSlot(dst: PuffSlot, src: PuffSlot) {
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.vx = src.vx;
  dst.vy = src.vy;
  dst.vz = src.vz;
  dst.life = src.life;
  dst.max = src.max;
  dst.grow = src.grow;
  dst.baseScale = src.baseScale;
  dst.hasCeil = src.hasCeil;
  dst.ceilY = src.ceilY;
  dst.color = src.color;
}

export function copyStreakSlot(dst: StreakSlot, src: StreakSlot) {
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.vx = src.vx;
  dst.vy = src.vy;
  dst.vz = src.vz;
  dst.rx = src.rx;
  dst.ry = src.ry;
  dst.rz = src.rz;
  dst.sx = src.sx;
  dst.sy = src.sy;
  dst.sz = src.sz;
  dst.life = src.life;
  dst.maxLife = src.maxLife;
  dst.gravity = src.gravity;
  dst.baseOpacity = src.baseOpacity;
  dst.windRibbon = src.windRibbon;
  dst.color = src.color;
}
