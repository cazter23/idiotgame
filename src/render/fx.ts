import type { FootContact } from './gary-locomotion';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chronoSkinById, type ChronoSkinId } from '../sim/citations';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, TetherSkinId } from '../sim/citations';
import type { Sim, SimEvent } from '../sim/sim';
import { toX, toY } from './coords';
import { toon } from './materials';
import { activeGarys } from './mountain-kit';
import { resolveTheme } from './themes';
import { onEvents as dispatchFxEvents } from './fx/event-fx';
import { gustFx, updateBoulderTrailFx, updateTetherCrackleFx } from './fx/power-fx';
import {
  basicInstancedMat,
  batchForGeo,
  BREATH_POOL,
  breathGeo,
  breathMat,
  CHIP_POOL,
  chipGeo,
  copyPuffSlot,
  copyStreakSlot,
  createInstancedGeo,
  createPuffSlot,
  createStreakSlot,
  IMPACT_POOL,
  impactGeo,
  PUFF_POOL,
  puffGeo,
  puffInstancedMat,
  RAY_POOL,
  rayGeo,
  STREAK_POOL,
  streakGeo,
  type BurstKind,
  type FireworkWave,
  type FxHost,
  type PuffSlot,
  type SpawnStreakOptions,
  type Splat,
  type StonePalette,
  type StreakBatch,
  type StreakSlot,
} from './fx/pools';
import { isCartoonSplatsEnabled, isReducedMotionEnabled, isScreenShakeEnabled } from './fx/settings';

export { setScreenShake, isScreenShakeEnabled, setCartoonSplats, setReducedMotion, setReduceFlashes, isReduceFlashesEnabled } from './fx/settings';

const _fxPos = new THREE.Vector3();
const _fxScale = new THREE.Vector3();
const _fxQuat = new THREE.Quaternion();
const _fxEuler = new THREE.Euler();
const _fxMat = new THREE.Matrix4();
const _fxColor = new THREE.Color();

interface StreakPool {
  readonly kind: StreakBatch;
  readonly mesh: THREE.InstancedMesh;
  readonly geo: THREE.BufferGeometry;
  readonly opacities: Float32Array;
  readonly opacityAttr: THREE.InstancedBufferAttribute;
  readonly slots: StreakSlot[];
  readonly capacity: number;
  count: number;
}

function initInstancedMesh(
  name: string,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  capacity: number,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.name = name;
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // Pre-prime instanceColor so USE_INSTANCING_COLOR compiles once upfront, never mid-climb.
  _fxColor.setHex(0xffffff);
  mesh.setColorAt(0, _fxColor);
  if (mesh.instanceColor) {
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.needsUpdate = true;
  }
  return mesh;
}

function createStreakPool(
  kind: StreakBatch,
  name: string,
  sourceGeo: THREE.BufferGeometry,
  capacity: number,
): StreakPool {
  const { geo, opacities, opacityAttr } = createInstancedGeo(sourceGeo, capacity);
  const mesh = initInstancedMesh(name, geo, basicInstancedMat, capacity);
  const slots = Array.from({ length: capacity }, createStreakSlot);
  return { kind, mesh, geo, opacities, opacityAttr, slots, capacity, count: 0 };
}

/** Short-lived cartoon effects: dust, gust streaks, splats, bubbles, camera shake. */
export class Fx {
  private group = new THREE.Group();
  private puffMesh: THREE.InstancedMesh;
  private puffOpacities: Float32Array;
  private puffOpacityAttr: THREE.InstancedBufferAttribute;
  private puffSlots: PuffSlot[];
  private puffCount = 0;
  private streakPools: Record<StreakBatch, StreakPool>;
  /** Each splat is one merged mesh (blob + droplets), owning its geometry so clear() frees it. */
  private splats: Splat[] = [];
  /** Small splats from ragdoll bounces this death. Capped: a little splat, not a lot. */
  private thudSplats = 0;
  private bubbleTimers: [number, number] = [0, 0];
  private windRibbonT = 0;
  private heelTimers: [number, number] = [0, 0];
  private surfTimers: [number, number] = [0, 0];
  private hypeTimers: [number, number] = [0, 0];
  private footCooldowns: [number, number] = [0, 0];
  private sweatTimers: [number, number] = [0, 0];
  private sweatGap = 0.3;
  private zealStreakTimers: [number, number] = [0, 0];
  private sizzleTimers: [number, number] = [0, 0];
  private singeSmokeT = 0;
  private flagSparklerT = 0;
  private flagSparklerUntil = 0;
  private flagSparklerPos = { x: 0, y: 0 };
  private fireworkQueue: FireworkWave[] = [];
  private tetherCrackleT = 0;
  private lastMotionNow = -1;
  private prevGaryPos: [{ x: number; y: number }, { x: number; y: number }] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  private garySpeeds: [number, number] = [0, 0];
  private shakeAmount = 0;
  private quality: 'low' | 'medium' | 'high' = 'high';
  private powerFxId: PowerFxId = 'classic';
  private earthSkinId: EarthSkinId = 'classic';
  private trailClock = 0;
  private boulderSkinId: BoulderSkinId = 'classic';
  private nimbusSkinId: NimbusSkinId = 'classic';
  private chronoTint: number | null = null;
  private tetherSkinId: TetherSkinId = 'classic';
  private breathMesh: THREE.InstancedMesh;
  private breathSlots = Array.from({ length: BREATH_POOL }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1.5,
    size: 0.7,
  }));
  private breathNext = 0;
  private garyBreathTimers: [number, number] = [0, 0];
  private hazardBreath = new Map<number, number>();

  private host: FxHost;

  get shake() {
    return isScreenShakeEnabled() ? this.shakeAmount : 0;
  }

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.name = 'fx';

    this.breathMesh = new THREE.InstancedMesh(breathGeo, breathMat, BREATH_POOL);
    this.breathMesh.name = 'breathPuffs';
    this.breathMesh.count = 0;
    this.breathMesh.frustumCulled = false;
    this.breathMesh.castShadow = false;
    this.breathMesh.receiveShadow = false;
    this.group.add(this.breathMesh);

    const puffInst = createInstancedGeo(puffGeo, PUFF_POOL);
    this.puffOpacities = puffInst.opacities;
    this.puffOpacityAttr = puffInst.opacityAttr;
    this.puffMesh = initInstancedMesh('puffParticles', puffInst.geo, puffInstancedMat, PUFF_POOL);
    this.puffSlots = Array.from({ length: PUFF_POOL }, createPuffSlot);
    this.group.add(this.puffMesh);

    this.streakPools = {
      chip: createStreakPool('chip', 'chipParticles', chipGeo, CHIP_POOL),
      streak: createStreakPool('streak', 'streakParticles', streakGeo, STREAK_POOL),
      impact: createStreakPool('impact', 'impactParticles', impactGeo, IMPACT_POOL),
      ray: createStreakPool('ray', 'rayParticles', rayGeo, RAY_POOL),
    };
    this.group.add(this.streakPools.chip.mesh);
    this.group.add(this.streakPools.streak.mesh);
    this.group.add(this.streakPools.impact.mesh);
    this.group.add(this.streakPools.ray.mesh);

    const self = this;
    this.host = {
      get quality() { return self.quality; },
      get powerFxId() { return self.powerFxId; },
      get earthSkinId() { return self.earthSkinId; },
      get boulderSkinId() { return self.boulderSkinId; },
      get nimbusSkinId() { return self.nimbusSkinId; },
      get chronoTint() { return self.chronoTint; },
      get tetherSkinId() { return self.tetherSkinId; },
      get shakeAmount() { return self.shakeAmount; },
      set shakeAmount(value) { self.shakeAmount = value; },
      get thudSplats() { return self.thudSplats; },
      set thudSplats(value) { self.thudSplats = value; },
      get fireworkQueue() { return self.fireworkQueue; },
      get flagSparklerPos() { return self.flagSparklerPos; },
      set flagSparklerPos(value) { self.flagSparklerPos = value; },
      get flagSparklerUntil() { return self.flagSparklerUntil; },
      set flagSparklerUntil(value) { self.flagSparklerUntil = value; },
      get trailClock() { return self.trailClock; },
      set trailClock(value) { self.trailClock = value; },
      get tetherCrackleT() { return self.tetherCrackleT; },
      set tetherCrackleT(value) { self.tetherCrackleT = value; },
      puff: (x, y, z, n, color, speed) => self.puff(x, y, z, n, color, speed),
      bubble: (x, y, ceilY, n) => self.bubble(x, y, ceilY, n),
      splat: (x, y, slope, size) => self.splat(x, y, slope, size),
      spark: (x, y, geo, color, vx, vy, gravity, life, rot, scaleX, scaleY, z) =>
        self.spark(x, y, geo, color, vx, vy, gravity, life, rot, scaleX, scaleY, z),
      spawnStreak: (batch, opts) => self.spawnStreak(batch, opts),
      goldenRise: (x, y, count, speed) => self.goldenRise(x, y, count, speed),
      featherBurst: (x, y) => self.featherBurst(x, y),
      burst: (x, y, kind, stonePalette) => self.burst(x, y, kind, stonePalette),
      fireworkBurst: (x, y, palette, fullCount, spreadX) =>
        self.fireworkBurst(x, y, palette, fullCount, spreadX),
      foliageBurst: (sim, xSim) => self.foliageBurst(sim, xSim),
    };
  }

  setQuality(q: 'low' | 'medium' | 'high') {
    this.quality = q;
    this.breathMesh.visible = q !== 'low';
    if (q === 'low') {
      this.breathMesh.count = 0;
      for (const s of this.breathSlots) s.active = false;
    }
  }

  setPowerFxTheme(id: PowerFxId) {
    this.powerFxId = id;
  }

  setEarthSkin(id: EarthSkinId) {
    this.earthSkinId = id;
  }

  setBoulderSkin(id: BoulderSkinId) {
    this.boulderSkinId = id;
  }

  setNimbusSkin(id: NimbusSkinId) {
    this.nimbusSkinId = id;
  }

  setChronoSkin(id: ChronoSkinId) {
    const skin = chronoSkinById(id);
    this.chronoTint = skin && id !== 'classic' ? Number.parseInt(skin.swatch.primary.slice(1), 16) : null;
  }

  setTetherSkin(id: TetherSkinId) {
    this.tetherSkinId = id;
  }

  private writePuffInstance(i: number, p: PuffSlot, opacity: number, scale: number) {
    _fxPos.set(p.x, p.y, p.z);
    _fxQuat.identity();
    _fxScale.setScalar(scale);
    _fxMat.compose(_fxPos, _fxQuat, _fxScale);
    this.puffMesh.setMatrixAt(i, _fxMat);
    _fxColor.setHex(p.color);
    this.puffMesh.setColorAt(i, _fxColor);
    this.puffOpacities[i] = opacity;
  }

  private markPuffDirty() {
    this.puffMesh.count = this.puffCount;
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    this.puffOpacityAttr.needsUpdate = true;
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    max: number,
    grow: number,
    baseScale = 1,
    hasCeil = false,
    ceilY = 0,
  ) {
    const idx = this.puffCount < PUFF_POOL ? this.puffCount++ : Math.floor(Math.random() * PUFF_POOL);
    const p = this.puffSlots[idx];
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.max = max;
    p.grow = grow;
    p.baseScale = baseScale;
    p.hasCeil = hasCeil;
    p.ceilY = ceilY;
    p.color = color;
    this.writePuffInstance(idx, p, hasCeil ? 0.58 : 0.9, baseScale);
    this.markPuffDirty();
  }

  private writeStreakInstance(pool: StreakPool, i: number, s: StreakSlot, opacity: number) {
    _fxPos.set(s.x, s.y, s.z);
    if (s.rx !== 0 || s.ry !== 0) {
      _fxEuler.set(s.rx, s.ry, s.rz, 'XYZ');
      _fxQuat.setFromEuler(_fxEuler);
    } else {
      _fxQuat.setFromAxisAngle(_zAxis, s.rz);
    }
    _fxScale.set(s.sx, s.sy, s.sz);
    _fxMat.compose(_fxPos, _fxQuat, _fxScale);
    pool.mesh.setMatrixAt(i, _fxMat);
    _fxColor.setHex(s.color);
    pool.mesh.setColorAt(i, _fxColor);
    pool.opacities[i] = opacity;
  }

  private markStreakDirty(pool: StreakPool) {
    pool.mesh.count = pool.count;
    pool.mesh.instanceMatrix.needsUpdate = true;
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    pool.opacityAttr.needsUpdate = true;
  }

  private spawnStreak(batch: StreakBatch, opts: SpawnStreakOptions) {
    const pool = this.streakPools[batch];
    const idx = pool.count < pool.capacity ? pool.count++ : Math.floor(Math.random() * pool.capacity);
    const s = pool.slots[idx];
    s.x = opts.x;
    s.y = opts.y;
    s.z = opts.z ?? 0.8;
    s.vx = opts.vx ?? 0;
    s.vy = opts.vy ?? 0;
    s.vz = opts.vz ?? 0;
    s.rx = opts.rx ?? 0;
    s.ry = opts.ry ?? 0;
    s.rz = opts.rz ?? 0;
    s.sx = opts.sx ?? 1;
    s.sy = opts.sy ?? 1;
    s.sz = opts.sz ?? 1;
    s.life = 0;
    s.maxLife = opts.maxLife ?? 0.45;
    s.gravity = opts.gravity ?? 0;
    s.baseOpacity = opts.opacity ?? (batch === 'ray' ? 0.48 : 0.85);
    s.windRibbon = opts.windRibbon ?? false;
    s.color = opts.color;
    this.writeStreakInstance(pool, idx, s, s.windRibbon ? 0 : s.baseOpacity);
    this.markStreakDirty(pool);
  }

  clear() {
    this.shakeAmount = 0;
    this.windRibbonT = 0;
    this.heelTimers = [0, 0];
    this.surfTimers = [0, 0];
    this.hypeTimers = [0, 0];
    this.footCooldowns = [0, 0];
    this.sweatTimers = [0, 0];
    this.sweatGap = 0.3;
    this.zealStreakTimers = [0, 0];
    this.bubbleTimers = [0, 0];
    this.sizzleTimers = [0, 0];
    this.singeSmokeT = 0;
    this.flagSparklerT = 0;
    this.flagSparklerUntil = 0;
    this.fireworkQueue = [];
    this.tetherCrackleT = 0;
    this.lastMotionNow = -1;
    this.garySpeeds = [0, 0];
    this.garyBreathTimers = [0, 0];
    this.hazardBreath.clear();
    for (const s of this.breathSlots) s.active = false;
    this.breathMesh.count = 0;
    this.puffCount = 0;
    this.puffMesh.count = 0;
    for (const pool of Object.values(this.streakPools)) {
      pool.count = 0;
      pool.mesh.count = 0;
    }
    // Splats' merged shapes are their own: free them, or every restart leaves them on the GPU.
    for (const splat of this.splats) {
      this.group.remove(splat);
      splat.geometry.dispose();
    }
    this.splats = [];
  }

  /** Free Fx-owned instanced geometries/buffers and remove the FX group from the scene. */
  dispose() {
    this.clear();
    this.breathMesh.dispose();
    this.puffMesh.geometry.dispose();
    this.puffMesh.dispose();
    for (const pool of Object.values(this.streakPools)) {
      pool.geo.dispose();
      pool.mesh.dispose();
    }
    this.group.removeFromParent();
  }

  puff(x: number, y: number, z: number, n: number, color = 0xd9c8aa, speed = 2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI;
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.6,
        y + Math.random() * 0.2,
        z + (Math.random() - 0.5) * 1.2,
        Math.cos(a) * speed,
        Math.sin(a) * speed * 0.6 + 0.5,
        (Math.random() - 0.5) * speed,
        color,
        0.5 + Math.random() * 0.4,
        1.5 + Math.random(),
        1,
      );
    }
  }

  private bubble(x: number, y: number, ceilY: number, n: number) {
    for (let i = 0; i < n; i++) {
      const bs = 0.26 + Math.random() * 0.18;
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.45,
        Math.min(y, ceilY - 0.08),
        0.35 + (Math.random() - 0.5) * 0.35,
        (Math.random() - 0.5) * 0.35,
        1.1 + Math.random() * 0.55,
        0,
        0xdcf6ff,
        0.48 + Math.random() * 0.25,
        0.45,
        bs,
        true,
        ceilY,
      );
    }
  }

  setSplatsVisible(visible: boolean) {
    for (const splat of this.splats) splat.visible = visible;
  }

  /** A cartoon splat decal: blob + droplets merged into 1 draw call, mostly comedic, a little red. */
  splat(x: number, y: number, slope: number, size: 'big' | 'medium' | 'small') {
    if (!isCartoonSplatsEnabled()) return;
    const s = new THREE.Shape();
    const n = 14;
    const R = size === 'big' ? 0.9 : size === 'medium' ? 0.55 : 0.32;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = R * (0.65 + Math.random() * 0.5) * (i % 3 === 0 ? 1.35 : 1);
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }

    _fxEuler.set(-Math.PI / 2, 0, slope, 'ZYX');
    _fxQuat.setFromEuler(_fxEuler);

    const tempGeos: THREE.BufferGeometry[] = [];
    let merged: THREE.BufferGeometry | null = null;
    try {
      const rawBlob = new THREE.ShapeGeometry(s);
      const blobGeo = rawBlob.index ? rawBlob.toNonIndexed() : rawBlob;
      if (blobGeo !== rawBlob) rawBlob.dispose();
      _fxPos.set(0, 0, 0);
      _fxScale.set(1, 0.6, 1);
      _fxMat.compose(_fxPos, _fxQuat, _fxScale);
      blobGeo.applyMatrix4(_fxMat);
      tempGeos.push(blobGeo);

      // Droplets transformed into the same local frame as the blob.
      const dropCount = size === 'small' ? 2 : 4;
      const slopeTan = Math.tan(slope);
      _fxScale.set(1, 1, 1);
      for (let i = 0; i < dropCount; i++) {
        const raw = new THREE.CircleGeometry(0.08 + Math.random() * 0.08, 8);
        const dropGeo = raw.index ? raw.toNonIndexed() : raw;
        if (dropGeo !== raw) raw.dispose();
        const ox = (Math.random() - 0.5) * (size === 'small' ? 1.2 : 2.4);
        _fxPos.set(ox, slopeTan * ox, (Math.random() - 0.5) * 1.2);
        _fxMat.compose(_fxPos, _fxQuat, _fxScale);
        dropGeo.applyMatrix4(_fxMat);
        tempGeos.push(dropGeo);
      }

      merged = mergeGeometries(tempGeos, false);
    } finally {
      for (const g of tempGeos) g.dispose();
    }

    if (merged) {
      const mesh = new THREE.Mesh(merged, toon(0xc8283c));
      mesh.position.set(x, y + 0.03, 0);
      this.group.add(mesh);
      this.splats.push(mesh);
    }
    this.puff(x, y, 0, size === 'small' ? 3 : 6, 0xd94a5a, size === 'small' ? 2 : 3);
    if (this.splats.length > 40) {
      const old = this.splats.shift()!;
      this.group.remove(old);
      old.geometry.dispose();
    }
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    gustFx(this.host, x, y, dx, dy, strength);
  }

  /** Subtle warm golden sparkle/dust drifting upward for Sunset Sprint juice. */
  private goldenRise(x: number, y: number, count: number, speed = 2.6) {
    const n = isReducedMotionEnabled() ? Math.max(1, Math.ceil(count / 2)) : count;
    for (let i = 0; i < n; i++) {
      const s = 0.38 + Math.random() * 0.35;
      this.spawnStreak('chip', {
        x: x + (Math.random() - 0.5) * 0.75,
        y: y + (Math.random() - 0.5) * 0.25,
        z: 0.75,
        vx: (Math.random() - 0.5) * 1.1,
        vy: speed * (0.7 + Math.random() * 0.5),
        sx: s,
        sy: s,
        sz: s,
        color: i % 2 ? 0xffe36a : 0xfff6c2,
        opacity: 0.95,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private featherBurst(x: number, y: number) {
    this.puff(x, y, 0.4, isReducedMotionEnabled() ? 4 : 7, 0xffe59a, 1.5);
    this.spawnStreak('impact', {
      x,
      y,
      z: 0.85,
      vy: -0.25,
      color: 0xfff0a8,
      opacity: 0.9,
      maxLife: 0.4,
    });
    this.goldenRise(x, y - 0.1, 5, 2.2);
  }

  private burst(
    x: number,
    y: number,
    kind: BurstKind,
    stonePalette?: StonePalette,
  ) {
    const stone = kind === 'stone';
    for (let i = 0; i < 10; i++) {
      const color = stone
        ? stonePalette
          ? i === 0
            ? stonePalette.ring
            : stonePalette.chips[i % stonePalette.chips.length]
          : i % 2
            ? 0x995a39
            : 0xe2a760
        : i % 2
          ? 0xffe356
          : 0xffffdf;
      const batch: StreakBatch = i ? 'chip' : stone ? 'impact' : 'ray';
      let px = x;
      let pz = 0.8;
      let vx = 0;
      let vy = 0;
      let rz = 0;
      let sx = 1;
      let sy = 1;
      let sz = 1;
      if (i) {
        px += (Math.random() - 0.5) * 1.8;
        rz = i * 1.8;
        vx = (Math.random() - 0.5) * (stone ? 10 : 3);
        vy = 3 + Math.random() * 5;
        if (!stone) {
          sx = 0.4;
          sy = 1.2;
          sz = 0.4;
        }
      } else if (!stone) {
        pz = -0.6;
        sx = 2.3;
      }
      this.spawnStreak(batch, {
        x: px,
        y,
        z: pz,
        vx,
        vy,
        rz,
        sx,
        sy,
        sz,
        color,
        opacity: 1,
        maxLife: 0.45,
        gravity: stone ? 28 : 0,
      });
    }
  }

  /** Brief golden ray + cream puff marking Gary's fresh Base Camp deployment. */
  deployPulse(simX: number, simY: number) {
    const x = toX(simX);
    const y = toY(simY);
    this.burst(x, y, 'light');
    this.puff(x, y + 0.1, 0.25, isReducedMotionEnabled() ? 2 : 5, 0xfff3c4, 1.4);
  }

  private spark(
    x: number,
    y: number,
    geo: THREE.BufferGeometry,
    color: number,
    vx: number,
    vy: number,
    gravity = 0,
    life = 0.45,
    rot = 0,
    scaleX = 1,
    scaleY = 1,
    z = 0.8,
  ) {
    if (geo === puffGeo) {
      this.spawnPuff(x, y, z, vx, vy, 0, color, life, 0.9, scaleX);
      return;
    }
    const batch = batchForGeo(geo);
    this.spawnStreak(batch, {
      x,
      y,
      z,
      vx,
      vy,
      rz: rot,
      sx: scaleX,
      sy: scaleY,
      sz: 1,
      color,
      opacity: batch === 'ray' ? 0.48 : 0.85,
      maxLife: life,
      gravity,
    });
  }

  onEvents(events: SimEvent[], sim: Sim) {
    dispatchFxEvents(this.host, events, sim);
  }

  /** Radial celebratory firework/confetti chip burst reusing pooled chipGeo. */
  private fireworkBurst(x: number, y: number, palette: readonly number[], fullCount: number, spreadX = 6.5) {
    const count = isReducedMotionEnabled() ? Math.max(1, Math.ceil(fullCount / 2)) : fullCount;
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      this.spawnStreak('chip', {
        x: x + (Math.random() - 0.5) * 0.9,
        y: y + (Math.random() - 0.5) * 0.4,
        z: 0.86,
        vx: (Math.random() - 0.5) * spreadX,
        vy: 2.4 + Math.random() * 4.5,
        rz: Math.random() * Math.PI,
        sx: 0.56,
        sy: 0.56,
        sz: 1,
        color: col,
        opacity: 0.85,
        maxLife: 0.55 + Math.random() * 0.35,
        gravity: 9,
      });
    }
  }

  /** Quick stylized leaf burst in meadow/alpine woods or snow puffs on the high ridge. */
  private foliageBurst(sim: Sim, xSim: number) {
    const x = toX(xSim);
    const ground = toY(sim.terrain.heightAt(xSim));
    const profile = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides);
    const ridge = xSim >= sim.level.biomes.ridgeX || profile.snowEverywhere;
    if (ridge) {
      this.puff(x, ground + 0.25, 0.2, isReducedMotionEnabled() ? 3 : 6, 0xf2f8ff, 1.7);
      return;
    }
    const colors = profile.ambient.foliageBurstColors;
    const n = isReducedMotionEnabled() ? 4 : 9;
    for (let i = 0; i < n; i++) {
      this.spawnStreak('chip', {
        x: x + (Math.random() - 0.5) * 1.4,
        y: ground + 0.25 + Math.random() * 0.5,
        z: 0.25 + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 1.4 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 1.2,
        rx: Math.random() * 3,
        ry: Math.random() * 3,
        rz: Math.random() * 3,
        sx: 0.55,
        sy: 0.32,
        sz: 0.55,
        color: colors[i % colors.length],
        opacity: 0.9,
        maxLife: 0.65 + Math.random() * 0.35,
        gravity: 7.5,
      });
    }
  }

  private emitBreath(x: number, y: number, z: number, dirX: number) {
    const slot = this.breathSlots[this.breathNext];
    this.breathNext = (this.breathNext + 1) % BREATH_POOL;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = dirX * 0.24 + (Math.random() - 0.5) * 0.08;
    slot.vy = 0.28 + Math.random() * 0.12;
    slot.vz = 0.02;
    slot.age = 0;
    slot.life = 1.4 + Math.random() * 0.35;
    slot.size = 0.72 + Math.random() * 0.3;
  }

  private coldAt(sim: Sim, sx: number): boolean {
    if (resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).coldEverywhere) return true;
    if (sx >= sim.level.biomes.ridgeX - 150) return true;
    const zones = sim.level.iceZones;
    if (!zones) return false;
    for (let i = 0; i < zones.length; i++) {
      if (sx >= zones[i].x1 && sx <= zones[i].x2) return true;
    }
    return false;
  }

  private updateBreath(dt: number, sim: Sim) {
    if (this.quality === 'low') return;

    const garys = activeGarys(sim);
    for (let slot = 0; slot < Math.min(2, garys.length); slot++) {
      const g = garys[slot];
      if (g.alive && this.coldAt(sim, g.x)) {
        this.garyBreathTimers[slot] += dt;
        if (this.garyBreathTimers[slot] >= 1.8) {
          this.garyBreathTimers[slot] = 0;
          // Gary's mouth sits ~1.03 units above his physics circle centre (see gary-model.ts).
          this.emitBreath(toX(g.x) + g.facing * 0.28, toY(g.y) + 1.03, 0.12, g.facing);
        }
      } else {
        this.garyBreathTimers[slot] = 0;
      }
    }
    if (garys.length < 2) this.garyBreathTimers[1] = 0;

    for (const h of sim.hazards) {
      if (h.removed || (h.kind !== 'bear' && h.kind !== 'goat')) continue;
      const creature = h as unknown as {
        body?: { position: { x: number; y: number } };
        facing?: number;
        scared?: (now: number) => boolean;
      };
      const body = creature.body;
      if (!body || !this.coldAt(sim, body.position.x) || creature.scared?.(sim.now)) {
        this.hazardBreath.delete(h.id);
        continue;
      }
      let t = this.hazardBreath.get(h.id) ?? (h.id % 4) * 0.3;
      t += dt;
      if (t >= 1.8) {
        t = 0;
        const dir = creature.facing === -1 ? -1 : 1;
        const x = toX(body.position.x) + dir * (h.kind === 'bear' ? 0.78 : 0.62);
        const y = toY(body.position.y) + (h.kind === 'bear' ? 0.32 : 0.36);
        this.emitBreath(x, y, h.kind === 'bear' ? -0.1 : 0.08, dir);
      }
      this.hazardBreath.set(h.id, t);
    }

    let write = 0;
    _fxQuat.identity();
    for (let i = 0; i < BREATH_POOL; i++) {
      const s = this.breathSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const k = s.age / s.life;
      const size = Math.max(0.01, Math.sin(k * Math.PI) * (0.55 + k * 1.1) * s.size);
      _fxPos.set(s.x, s.y, s.z);
      _fxScale.setScalar(size);
      _fxMat.compose(_fxPos, _fxQuat, _fxScale);
      this.breathMesh.setMatrixAt(write++, _fxMat);
    }
    this.breathMesh.count = write;
    if (write > 0) this.breathMesh.instanceMatrix.needsUpdate = true;
  }

  private updateStreakPool(pool: StreakPool, dt: number) {
    if (pool.count === 0) return;
    let i = 0;
    const isChip = pool.kind === 'chip';
    const isImpact = pool.kind === 'impact';
    const isRay = pool.kind === 'ray';
    while (i < pool.count) {
      const s = pool.slots[i];
      s.life += dt;
      if (s.life > s.maxLife) {
        const last = --pool.count;
        if (i < last) copyStreakSlot(s, pool.slots[last]);
        continue;
      }
      if (isChip) {
        s.rz += dt * 9;
        s.vy -= dt * s.gravity;
      } else if (isImpact) {
        const size = 0.5 + s.life * 6;
        s.sx = size;
        s.sy = size * 0.28;
        s.sz = 1;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const opacity = s.windRibbon
        ? s.baseOpacity * Math.sin(Math.min(1, s.life / s.maxLife) * Math.PI)
        : (isRay ? 0.48 : 0.85) * (1 - s.life / s.maxLife);
      this.writeStreakInstance(pool, i, s, opacity);
      i++;
    }
    this.markStreakDirty(pool);
  }

  update(dt: number, sim: Sim, contact?: FootContact, contact2?: FootContact) {
    updateBoulderTrailFx(this.host, dt, sim);
    for (let slot = 0; slot < 2; slot++) {
      const rd = slot === 0 ? sim.ragdoll : sim.ragdoll2;
      if (rd?.kind === 'drowned') {
        this.bubbleTimers[slot] += dt;
        if (this.bubbleTimers[slot] > 0.3) {
          this.bubbleTimers[slot] = 0;
          const h = rd.parts.head.position;
          const pond = sim.level.ponds.find((p) => h.x >= p.x1 && h.x <= p.x2);
          if (pond) this.bubble(toX(h.x), toY(h.y), toY(pond.surfaceY), 2);
          else this.puff(toX(h.x), toY(h.y), 0.4, 1, 0xbfe6ff, 0.5);
        }
      } else {
        this.bubbleTimers[slot] = 0;
      }
      // Sizzling charcoal smoke & occasional ember spark rising from toasted/smitten ragdolls.
      if (
        this.quality !== 'low' &&
        rd &&
        (rd.kind === 'toasted' || rd.kind === 'smitten') &&
        sim.now - rd.bornAt < 2400
      ) {
        this.sizzleTimers[slot] += dt;
        if (this.sizzleTimers[slot] >= 0.18) {
          this.sizzleTimers[slot] = 0;
          const p = rd.pelvis;
          const px = toX(p.x);
          const py = toY(p.y);
          this.spawnPuff(
            px + (Math.random() - 0.5) * 0.35,
            py + 0.15,
            0.35,
            (Math.random() - 0.5) * 0.5,
            1.35 + Math.random() * 0.6,
            0,
            0x3d363b,
            0.72 + Math.random() * 0.28,
            1.5,
            0.65,
          );
          if (rd.kind === 'toasted' && !isReducedMotionEnabled() && Math.random() < 0.55) {
            this.spawnStreak('chip', {
              x: px + (Math.random() - 0.5) * 0.3,
              y: py + 0.12,
              z: 0.45,
              vx: (Math.random() - 0.5) * 2.2,
              vy: 1.6 + Math.random() * 1.8,
              sx: 0.35,
              sy: 0.35,
              sz: 1,
              color: 0xff9d3b,
              opacity: 0.85,
              maxLife: 0.34,
              gravity: 6,
            });
          }
        }
      } else {
        this.sizzleTimers[slot] = 0;
      }
    }
    // Harmless happy singe-smoke wisps rising from Gary's beanie after booping the giant sun.
    if (
      this.quality !== 'low' &&
      sim.won &&
      sim.summitBooped &&
      sim.summitBoopAt !== null &&
      sim.now - sim.summitBoopAt < 2600
    ) {
      this.singeSmokeT += dt;
      if (this.singeSmokeT >= 0.22) {
        this.singeSmokeT = 0;
        for (const g of activeGarys(sim)) {
          if (!g.alive) continue;
          this.spawnPuff(
            toX(g.x) + (Math.random() - 0.5) * 0.22,
            toY(g.y) + 1.25,
            0.4,
            (Math.random() - 0.5) * 0.35,
            0.85 + Math.random() * 0.4,
            0,
            0xcfc2a4,
            0.62 + Math.random() * 0.22,
            1.65,
            0.42,
          );
        }
      }
    } else {
      this.singeSmokeT = 0;
    }
    // Drain staggered summit firework waves (3x Super-Boop barrage & Mt. Sizzle caldera geysers).
    for (let i = this.fireworkQueue.length - 1; i >= 0; i--) {
      const fw = this.fireworkQueue[i];
      fw.delay -= dt;
      if (fw.delay <= 0) {
        this.fireworkQueue.splice(i, 1);
        this.spawnStreak('impact', {
          x: fw.x,
          y: fw.y,
          z: 0.76,
          sx: 1.8,
          sy: 1.8,
          color: fw.palette[0] ?? 0xffe46b,
          opacity: 0.85,
          maxLife: 0.46,
        });
        this.fireworkBurst(fw.x, fw.y, fw.palette, fw.count, 8.2);
        this.puff(fw.x, fw.y, 0.3, 4, fw.palette[0] ?? 0xffe46b, 2.0);
      }
    }
    // Mt. Blunder golden flagpole sparkler after victory lightning strike.
    if (this.quality !== 'low' && !isReducedMotionEnabled() && sim.won && sim.now < this.flagSparklerUntil) {
      this.flagSparklerT += dt;
      if (this.flagSparklerT >= 0.085) {
        this.flagSparklerT = 0;
        const { x, y } = this.flagSparklerPos;
        for (let i = 0; i < 2; i++) {
          this.spawnStreak('chip', {
            x: x + (Math.random() - 0.5) * 0.25,
            y: y + (Math.random() - 0.5) * 0.2,
            z: 0.68,
            vx: (Math.random() - 0.5) * 4.2,
            vy: 1.2 + Math.random() * 2.6,
            rz: Math.random() * Math.PI,
            sx: 0.38,
            sy: 0.38,
            sz: 1,
            color: i === 0 ? 0xffe46b : 0xffffff,
            opacity: 0.85,
            maxLife: 0.35,
            gravity: 10,
          });
        }
      }
    } else {
      this.flagSparklerT = 0;
    }

    // Subtle pooled wind-ribbon streaks scrolling across the viewport during alpine crosswinds.
    const w = sim.wind;
    if (!isReducedMotionEnabled() && w.strength > 0.02 && (w.phase === 'telegraph' || w.phase === 'blow')) {
      this.windRibbonT += dt;
      const gap = w.phase === 'blow' ? 0.085 : 0.22;
      if (this.windRibbonT >= gap) {
        this.windRibbonT = 0;
        const sp = this.streakPools.streak;
        let activeRibbons = 0;
        for (let i = 0; i < sp.count; i++) if (sp.slots[i].windRibbon) activeRibbons++;
        if (activeRibbons < 18) {
          const baseOpacity = w.phase === 'blow' ? 0.24 + 0.28 * w.strength : 0.18 + 0.2 * w.strength;
          const tint = w.dir > 0 ? 0xffe9a8 : resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).ambient.windStreakTint;
          const fx = toX(sim.focus.x);
          const fy = toY(sim.focus.y);
          const sy = (Math.random() < 0.5 ? 1 : -1) * (0.42 + Math.random() * 0.26);
          const speed = 15 + 17 * w.strength + Math.random() * 4;
          this.spawnStreak('streak', {
            x: fx - w.dir * (14 + Math.random() * 5),
            y: fy + (Math.random() - 0.32) * 13,
            z: -1.4 + Math.random() * 3.0,
            vx: w.dir * speed,
            vy: -0.35 - Math.random() * 0.6,
            rz: w.dir > 0 ? 0 : Math.PI,
            sx: 1.75 + Math.random() * 1.5,
            sy,
            sz: 1,
            color: tint,
            opacity: baseOpacity,
            maxLife: 1.05 + Math.random() * 0.35,
            windRibbon: true,
          });
        }
      }
    } else {
      this.windRibbonT = 0;
    }
    // Per-Gary effects (Sunset Sprint speed dust, surfing puffs, hyped sparkles, footstep dust, sweat, Zeal streaks).
    const garys = activeGarys(sim);
    const contacts: readonly (FootContact | undefined)[] = [contact, contact2];
    const motionReset = this.lastMotionNow < 0 || sim.now < this.lastMotionNow;
    const motionDtSec = !motionReset && sim.now > this.lastMotionNow ? (sim.now - this.lastMotionNow) / 1000 : 0;
    const reduced = isReducedMotionEnabled();
    for (let slot = 0; slot < Math.min(2, garys.length); slot++) {
      const g = garys[slot];
      const slotRd = slot === 1 ? sim.ragdoll2 : sim.ragdoll;
      const moving = Math.abs(g.drive ?? g.body.velocity.x) > 0.25;
      if (
        sim.mode === 'sprint' &&
        g.alive &&
        g.state === 'wander' &&
        g.zeal >= 0.5 &&
        moving &&
        g.grounded(sim.now) &&
        !g.inWater
      ) {
        this.heelTimers[slot] += dt;
        const gap = reduced ? 0.2 : 0.07;
        if (this.heelTimers[slot] >= gap) {
          this.heelTimers[slot] = 0;
          const groundY = toY(sim.terrain.heightAt(g.x));
          const heelX = toX(g.x) - g.facing * 0.28;
          this.puff(heelX, groundY + 0.08, 0.1, reduced ? 1 : 2, 0xffd76a, 0.75);
        }
      } else {
        this.heelTimers[slot] = 0;
      }
      if (g.isSurfing(sim.now)) {
        this.surfTimers[slot] += dt;
        const gap = reduced ? 0.18 : 0.09;
        if (this.surfTimers[slot] >= gap) {
          this.surfTimers[slot] = 0;
          const groundY = toY(sim.terrain.heightAt(g.x));
          const bootX = toX(g.x) - g.facing * 0.32;
          this.puff(bootX, groundY + 0.08, 0.15, reduced ? 1 : 2, 0xe4f7ff, 0.95);
        }
      } else {
        this.surfTimers[slot] = 0;
      }
      if (g.alive && g.hypedUntil > sim.now) {
        this.hypeTimers[slot] += dt;
        if (this.hypeTimers[slot] >= 0.14) {
          this.hypeTimers[slot] = 0;
          this.goldenRise(toX(g.x) + (Math.random() - 0.5) * 0.35, toY(g.y) - 0.45, reduced ? 1 : 2, 1.6);
        }
      } else {
        this.hypeTimers[slot] = 0;
      }

      // Measure each Gary's true sim-px speed in world units/s from position deltas (robust across Matter's velocity scale).
      if (motionReset) {
        this.prevGaryPos[slot].x = g.x;
        this.prevGaryPos[slot].y = g.y;
        this.garySpeeds[slot] = 0;
      } else if (motionDtSec > 0) {
        const dist = Math.hypot(g.x - this.prevGaryPos[slot].x, g.y - this.prevGaryPos[slot].y);
        this.garySpeeds[slot] = dist > 1400 ? 0 : dist / Math.max(1e-4, motionDtSec) / 40;
        this.prevGaryPos[slot].x = g.x;
        this.prevGaryPos[slot].y = g.y;
      }

      this.footCooldowns[slot] = Math.max(0, this.footCooldowns[slot] - dt);
      const slotContact = contacts[slot];
      if (slotContact && this.quality !== 'low' && this.footCooldowns[slot] <= 0) {
        this.footCooldowns[slot] = 0.18;
        const profile = resolveTheme(sim.level.visualTheme ?? 'sunny', sim.level.themeOverrides);
        const panoStyle = profile.panorama.style;
        const onIce = sim.terrain.isIceAt(slotContact.x);
        const inRidge = g.x >= sim.level.biomes.ridgeX;
        const inAlpine = g.x >= sim.level.biomes.alpineX;
        let color = 0xd8ccb4;
        if (onIce || panoStyle === 'glacier' || (inRidge && panoStyle !== 'volcanic' && panoStyle !== 'desert')) color = 0xedf7ff;
        else if (panoStyle === 'volcanic' && (inAlpine || inRidge)) color = 0x6b5c58;
        else if (panoStyle === 'desert') color = 0xe6be78;
        else if (panoStyle === 'autumn') color = 0xd1a266;
        const groundY = toY(slotContact.y);
        this.spawnPuff(
          toX(slotContact.x),
          groundY + 0.06,
          0.08,
          -g.facing * 0.75 + (Math.random() - 0.5) * 0.3,
          0.55 + Math.random() * 0.25,
          0,
          color,
          0.32,
          0.9,
          0.45,
        );
      }

      // Comic panic sweat drops arcing off Gary's brow while noticing or chasing a lethal lure.
      if (
        this.quality !== 'low' &&
        !reduced &&
        g.alive &&
        !slotRd &&
        (g.state === 'notice' || g.state === 'obsess')
      ) {
        this.sweatTimers[slot] += dt;
        if (this.sweatTimers[slot] >= this.sweatGap) {
          this.sweatTimers[slot] = 0;
          this.sweatGap = 0.26 + Math.random() * 0.1;
          const count = Math.random() < 0.45 ? 2 : 1;
          const hx = toX(g.x) - g.facing * 0.2;
          const hy = toY(g.y) + 1.05;
          for (let i = 0; i < count; i++) {
            this.spawnStreak('chip', {
              x: hx + (Math.random() - 0.5) * 0.14,
              y: hy + i * 0.1,
              z: 0.3,
              vx: -g.facing * (1.8 + Math.random() * 1.4),
              vy: 2.1 + Math.random() * 1.2,
              sx: 0.3,
              sy: 0.52,
              sz: 1,
              color: 0xa8ecff,
              opacity: 0.85,
              maxLife: 0.38,
              gravity: 14,
            });
          }
        }
      } else {
        this.sweatTimers[slot] = 0;
      }

      // Golden Zeal speed-streak aura when sprint Zeal is high or Gary rockets past 9.5 units/s.
      const speedWorldPerSec = this.garySpeeds[slot];
      const vx = g.body.velocity.x;
      const vy = -g.body.velocity.y;
      const vLen = Math.hypot(vx, vy);
      if (
        this.quality !== 'low' &&
        !reduced &&
        g.alive &&
        !slotRd &&
        vLen > 0.4 &&
        (g.zeal > 0.45 || speedWorldPerSec > 9.5)
      ) {
        const intensity = Math.max(g.zeal, THREE.MathUtils.clamp((speedWorldPerSec - 9.5) / 6, 0.45, 1));
        const gap = THREE.MathUtils.lerp(0.11, 0.045, THREE.MathUtils.clamp((intensity - 0.45) / 0.55, 0, 1));
        this.zealStreakTimers[slot] += dt;
        if (this.zealStreakTimers[slot] >= gap) {
          this.zealStreakTimers[slot] = 0;
          const ux = vx / vLen;
          const uy = vy / vLen;
          this.spawnStreak('streak', {
            x: toX(g.x) - ux * 0.55 + (Math.random() - 0.5) * 0.35,
            y: toY(g.y) + 0.35 - uy * 0.35 + (Math.random() - 0.5) * 0.4,
            z: 0.2 + (Math.random() - 0.5) * 0.25,
            vx: -ux * 3.5,
            vy: -uy * 3.5,
            rz: Math.atan2(uy, ux),
            sx: 0.45 + intensity * 0.35,
            sy: (Math.random() < 0.5 ? 1 : -1) * 0.34,
            sz: 1,
            color: Math.random() < 0.5 ? 0xffe47a : 0xfff6c2,
            opacity: 0.72,
            maxLife: 0.22,
          });
        }
      } else {
        this.zealStreakTimers[slot] = 0;
      }
    }
    if (motionReset || motionDtSec > 0) this.lastMotionNow = sim.now;
    if (garys.length < 2) {
      this.heelTimers[1] = 0;
      this.surfTimers[1] = 0;
      this.hypeTimers[1] = 0;
      this.footCooldowns[1] = 0;
      this.sweatTimers[1] = 0;
      this.zealStreakTimers[1] = 0;
      this.garySpeeds[1] = 0;
    }

    updateTetherCrackleFx(this.host, dt, sim);
    this.updateBreath(dt, sim);

    // Update instanced puffs (compact swap-remove).
    if (this.puffCount > 0) {
      const drag = Math.pow(0.92, dt * 60);
      let i = 0;
      while (i < this.puffCount) {
        const p = this.puffSlots[i];
        p.life += dt;
        const k = p.life / p.max;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (k >= 1 || (p.hasCeil && p.y >= p.ceilY)) {
          const last = --this.puffCount;
          if (i < last) copyPuffSlot(p, this.puffSlots[last]);
          continue;
        }
        p.vx *= drag;
        p.vy *= drag;
        p.vz *= drag;
        const scale = p.baseScale * (1 + k * p.grow);
        const opacity = (p.hasCeil ? 0.58 : 0.9) * (1 - k);
        this.writePuffInstance(i, p, opacity, scale);
        i++;
      }
      this.markPuffDirty();
    }

    this.updateStreakPool(this.streakPools.chip, dt);
    this.updateStreakPool(this.streakPools.streak, dt);
    this.updateStreakPool(this.streakPools.impact, dt);
    this.updateStreakPool(this.streakPools.ray, dt);

    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.6);
  }
}

const _zAxis = new THREE.Vector3(0, 0, 1);
