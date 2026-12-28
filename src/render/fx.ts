import type { FootContact } from './gary-locomotion';
import * as THREE from 'three';
import { chronoSkinById, type ChronoSkinId } from '../sim/citations';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, TetherSkinId } from '../sim/citations';
import type { Sim, SimEvent } from '../sim/sim';
import { toX, toY } from './coords';
import { toon } from './materials';
import { resolveTheme } from './themes';
import { onEvents as dispatchFxEvents } from './fx/event-fx';
import { gustFx, updateBoulderTrailFx, updateTetherCrackleFx } from './fx/power-fx';
import {
  acquireBasicMaterial as acquireBasicMaterialFromPool,
  acquirePuffMaterial as acquirePuffMaterialFromPool,
  BREATH_POOL,
  breathGeo,
  breathMat,
  chipGeo,
  impactGeo,
  puffGeo,
  rayGeo,
  releaseBasicMaterial as releaseBasicMaterialToPool,
  releasePuffMaterial as releasePuffMaterialToPool,
  streakGeo,
  trimMaterialPools as trimMaterialPoolsFromPool,
  type BurstKind,
  type FireworkWave,
  type FxHost,
  type Puff,
  type Splat,
  type StonePalette,
  type Streak,
} from './fx/pools';
import { isCartoonSplatsEnabled, isReducedMotionEnabled, isScreenShakeEnabled } from './fx/settings';

export { setScreenShake, isScreenShakeEnabled, setCartoonSplats, setReducedMotion } from './fx/settings';

const _fxPos = new THREE.Vector3();
const _fxScale = new THREE.Vector3();
const _fxQuat = new THREE.Quaternion();
const _fxMat = new THREE.Matrix4();

/** Short-lived cartoon effects: dust, gust streaks, splats, bubbles, camera shake. */
export class Fx {
  private group = new THREE.Group();
  private puffs: Puff[] = [];
  private streaks: Streak[] = [];
  /** Each splat with its droplets: its own shapes, so they're freed when it goes. */
  private splats: Splat[] = [];
  /** Small splats from ragdoll bounces this death. Capped: a little splat, not a lot. */
  private thudSplats = 0;
  private bubbleT = 0;
  private windRibbonT = 0;
  private heelT = 0;
  private surfT = 0;
  private hypeT = 0;
  private footCooldown = 0;
  private sweatT = 0;
  private sweatGap = 0.3;
  private zealStreakT = 0;
  private sizzleT = 0;
  private singeSmokeT = 0;
  private flagSparklerT = 0;
  private flagSparklerUntil = 0;
  private flagSparklerPos = { x: 0, y: 0 };
  private fireworkQueue: FireworkWave[] = [];
  private tetherCrackleT = 0;
  private lastMotionNow = -1;
  private prevGaryX = 0;
  private prevGaryY = 0;
  private garySpeed = 0;
  private shakeAmount = 0;
  private puffMatPool: THREE.MeshToonMaterial[] = [];
  private basicMatPool: THREE.MeshBasicMaterial[] = [];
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
  private garyBreathT = 0;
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
    const self = this;
    this.host = {
      get group() { return self.group; },
      get puffs() { return self.puffs; },
      get streaks() { return self.streaks; },
      get puffMatPool() { return self.puffMatPool; },
      get basicMatPool() { return self.basicMatPool; },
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

  private acquirePuffMaterial(color: number) {
    return acquirePuffMaterialFromPool(this.puffMatPool, color);
  }

  private releasePuffMaterial(mat: THREE.Material) {
    releasePuffMaterialToPool(this.puffMatPool, mat);
  }

  private acquireBasicMaterial(color: number, opacity: number) {
    return acquireBasicMaterialFromPool(this.basicMatPool, color, opacity);
  }

  private releaseBasicMaterial(mat: THREE.Material) {
    releaseBasicMaterialToPool(this.basicMatPool, mat);
  }

  /** Trim pooled materials back to the cap, disposing overflow (used by clear()). */
  private trimMaterialPools() {
    trimMaterialPoolsFromPool(this.puffMatPool, this.basicMatPool);
  }

  clear() {
    this.shakeAmount = 0;
    this.windRibbonT = 0;
    this.heelT = 0;
    this.surfT = 0;
    this.hypeT = 0;
    this.footCooldown = 0;
    this.sweatT = 0;
    this.sweatGap = 0.3;
    this.zealStreakT = 0;
    this.sizzleT = 0;
    this.singeSmokeT = 0;
    this.flagSparklerT = 0;
    this.flagSparklerUntil = 0;
    this.fireworkQueue = [];
    this.tetherCrackleT = 0;
    this.lastMotionNow = -1;
    this.garySpeed = 0;
    this.garyBreathT = 0;
    this.hazardBreath.clear();
    for (const s of this.breathSlots) s.active = false;
    this.breathMesh.count = 0;
    this.group.clear();
    this.group.add(this.breathMesh);
    // Splats' shapes are their own: free them, or every restart leaves them on the GPU.
    for (const splat of this.splats) for (const m of splat) m.geometry.dispose();
    // Particle materials are pooled and reused across restarts.
    for (const p of this.puffs) this.releasePuffMaterial(p.mesh.material as THREE.Material);
    for (const s of this.streaks) this.releaseBasicMaterial(s.mesh.material as THREE.Material);
    this.trimMaterialPools();
    this.puffs = [];
    this.streaks = [];
    this.splats = [];
  }

  puff(x: number, y: number, z: number, n: number, color = 0xd9c8aa, speed = 2) {
    for (let i = 0; i < n; i++) {
      const mat = this.acquirePuffMaterial(color);
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 1.2);
      const a = Math.random() * Math.PI;
      this.puffs.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * speed, Math.sin(a) * speed * 0.6 + 0.5, (Math.random() - 0.5) * speed),
        life: 0,
        max: 0.5 + Math.random() * 0.4,
        grow: 1.5 + Math.random(),
      });
      this.group.add(mesh);
    }
  }

  private bubble(x: number, y: number, ceilY: number, n: number) {
    for (let i = 0; i < n; i++) {
      const mat = this.acquirePuffMaterial(0xdcf6ff);
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.45, Math.min(y, ceilY - 0.08), 0.35 + (Math.random() - 0.5) * 0.35);
      const bs = 0.26 + Math.random() * 0.18;
      mesh.scale.setScalar(bs);
      this.puffs.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.35, 1.1 + Math.random() * 0.55, 0),
        life: 0,
        max: 0.48 + Math.random() * 0.25,
        grow: 0.45,
        baseScale: bs,
        ceilY,
      });
      this.group.add(mesh);
    }
  }

  setSplatsVisible(visible: boolean) {
    for (const splat of this.splats) for (const m of splat) m.visible = visible;
  }

  /** A cartoon splat decal: a flat blobby stain, mostly comedic, a little red. */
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
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(s), toon(0xc8283c));
    // Lie flat, then tilt to match the slope.
    mesh.rotation.order = 'ZYX';
    mesh.rotation.set(-Math.PI / 2, 0, slope);
    mesh.position.set(x, y + 0.03, 0);
    mesh.scale.set(1, 0.6, 1);
    this.group.add(mesh);
    const splat: THREE.Mesh[] = [mesh];
    this.splats.push(splat);
    // Droplets.
    for (let i = 0; i < (size === 'small' ? 2 : 4); i++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.08 + Math.random() * 0.08, 8), toon(0xc8283c));
      d.rotation.order = 'ZYX';
      d.rotation.set(-Math.PI / 2, 0, slope);
      const ox = (Math.random() - 0.5) * (size === 'small' ? 1.2 : 2.4);
      d.position.set(x + ox, y + Math.tan(slope) * ox + 0.03, (Math.random() - 0.5) * 1.2);
      this.group.add(d);
      splat.push(d);
    }
    this.puff(x, y, 0, size === 'small' ? 3 : 6, 0xd94a5a, size === 'small' ? 2 : 3);
    if (this.splats.length > 40) {
      for (const m of this.splats.shift()!) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    }
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    gustFx(this.host, x, y, dx, dy, strength);
  }

  /** Subtle warm golden sparkle/dust drifting upward for Sunset Sprint juice. */
  private goldenRise(x: number, y: number, count: number, speed = 2.6) {
    const n = isReducedMotionEnabled() ? Math.max(1, Math.ceil(count / 2)) : count;
    for (let i = 0; i < n; i++) {
      const mat = this.acquireBasicMaterial(i % 2 ? 0xffe36a : 0xfff6c2, 0.95);
      const mesh = new THREE.Mesh(chipGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.75, y + (Math.random() - 0.5) * 0.25, 0.75);
      mesh.scale.setScalar(0.38 + Math.random() * 0.35);
      this.group.add(mesh);
      this.streaks.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, speed * (0.7 + Math.random() * 0.5), 0),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private featherBurst(x: number, y: number) {
    this.puff(x, y, 0.4, isReducedMotionEnabled() ? 4 : 7, 0xffe59a, 1.5);
    const ringMat = this.acquireBasicMaterial(0xfff0a8, 0.9);
    const ring = new THREE.Mesh(impactGeo, ringMat);
    ring.position.set(x, y, 0.85);
    this.group.add(ring);
    this.streaks.push({ mesh: ring, vel: new THREE.Vector3(0, -0.25, 0), life: 0, maxLife: 0.4 });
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
      const mat = this.acquireBasicMaterial(color, 1);
      const mesh = new THREE.Mesh(i ? chipGeo : stone ? impactGeo : rayGeo, mat);
      const vel = new THREE.Vector3();
      mesh.position.set(x,y,.8);
      if (i) {
        mesh.position.x += (Math.random()-.5) * 1.8;
        mesh.rotation.z = i * 1.8;
        vel.set((Math.random()-.5) * (stone ? 10 : 3), 3+Math.random()*5, 0);
        if (!stone) mesh.scale.set(.4,1.2,.4);
      } else if (!stone) {
        mesh.position.z = -.6;
        mesh.scale.x = 2.3;
      }
      this.group.add(mesh);
      this.streaks.push({mesh, vel, life: 0, gravity: stone ? 28 : 0});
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
    const mat = this.acquireBasicMaterial(color, geo === rayGeo ? 0.48 : 0.85);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rot;
    if (scaleX !== 1 || scaleY !== 1) mesh.scale.set(scaleX, scaleY, 1);
    this.group.add(mesh);
    this.streaks.push({ mesh, vel: new THREE.Vector3(vx, vy, 0), life: 0, gravity, maxLife: life });
  }

  onEvents(events: SimEvent[], sim: Sim) {
    dispatchFxEvents(this.host, events, sim);
  }

  /** Radial celebratory firework/confetti chip burst reusing pooled chipGeo. */
  private fireworkBurst(x: number, y: number, palette: readonly number[], fullCount: number, spreadX = 6.5) {
    const count = isReducedMotionEnabled() ? Math.max(1, Math.ceil(fullCount / 2)) : fullCount;
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      this.spark(
        x + (Math.random() - 0.5) * 0.9,
        y + (Math.random() - 0.5) * 0.4,
        chipGeo,
        col,
        (Math.random() - 0.5) * spreadX,
        2.4 + Math.random() * 4.5,
        9,
        0.55 + Math.random() * 0.35,
        Math.random() * Math.PI,
        0.56,
        0.56,
        0.86,
      );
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
      const mat = this.acquireBasicMaterial(colors[i % colors.length], 0.9);
      const mesh = new THREE.Mesh(chipGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 1.4, ground + 0.25 + Math.random() * 0.5, 0.25 + (Math.random() - 0.5) * 0.8);
      mesh.scale.set(0.55, 0.32, 0.55);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.group.add(mesh);
      this.streaks.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3.2, 1.4 + Math.random() * 2.2, (Math.random() - 0.5) * 1.2),
        life: 0,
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

    const g = sim.gary;
    if (g.alive && this.coldAt(sim, g.x)) {
      this.garyBreathT += dt;
      if (this.garyBreathT >= 1.8) {
        this.garyBreathT = 0;
        // Gary's mouth sits ~1.03 units above his physics circle centre (see gary-model.ts).
        this.emitBreath(toX(g.x) + g.facing * 0.28, toY(g.y) + 1.03, 0.12, g.facing);
      }
    } else {
      this.garyBreathT = 0;
    }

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

  update(dt: number, sim: Sim, contact?: FootContact) {
    updateBoulderTrailFx(this.host, dt, sim);
    const rd = sim.ragdoll;
    if (rd?.kind === 'drowned') {
      this.bubbleT += dt;
      if (this.bubbleT > 0.3) {
        this.bubbleT = 0;
        const h = rd.parts.head.position;
        const pond = sim.level.ponds.find((p) => h.x >= p.x1 && h.x <= p.x2);
        if (pond) this.bubble(toX(h.x), toY(h.y), toY(pond.surfaceY), 2);
        else this.puff(toX(h.x), toY(h.y), 0.4, 1, 0xbfe6ff, 0.5);
      }
    }
    // Sizzling charcoal smoke & occasional ember spark rising from toasted/smitten ragdolls.
    if (
      this.quality !== 'low' &&
      rd &&
      (rd.kind === 'toasted' || rd.kind === 'smitten') &&
      sim.now - rd.bornAt < 2400
    ) {
      this.sizzleT += dt;
      if (this.sizzleT >= 0.18) {
        this.sizzleT = 0;
        const p = rd.pelvis;
        const px = toX(p.x);
        const py = toY(p.y);
        const mat = this.acquirePuffMaterial(0x3d363b);
        const mesh = new THREE.Mesh(puffGeo, mat);
        mesh.position.set(px + (Math.random() - 0.5) * 0.35, py + 0.15, 0.35);
        mesh.scale.setScalar(0.65);
        this.puffs.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 1.35 + Math.random() * 0.6, 0),
          life: 0,
          max: 0.72 + Math.random() * 0.28,
          grow: 1.5,
          baseScale: 0.65,
        });
        this.group.add(mesh);
        if (rd.kind === 'toasted' && !isReducedMotionEnabled() && Math.random() < 0.55) {
          this.spark(
            px + (Math.random() - 0.5) * 0.3,
            py + 0.12,
            chipGeo,
            0xff9d3b,
            (Math.random() - 0.5) * 2.2,
            1.6 + Math.random() * 1.8,
            6,
            0.34,
            0,
            0.35,
            0.35,
            0.45,
          );
        }
      }
    } else {
      this.sizzleT = 0;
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
        const mat = this.acquirePuffMaterial(0xcfc2a4);
        const mesh = new THREE.Mesh(puffGeo, mat);
        mesh.position.set(toX(sim.gary.x) + (Math.random() - 0.5) * 0.22, toY(sim.gary.y) + 1.25, 0.4);
        mesh.scale.setScalar(0.42);
        this.puffs.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.85 + Math.random() * 0.4, 0),
          life: 0,
          max: 0.62 + Math.random() * 0.22,
          grow: 1.65,
          baseScale: 0.42,
        });
        this.group.add(mesh);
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
        this.spark(fw.x, fw.y, impactGeo, fw.palette[0] ?? 0xffe46b, 0, 0, 0, 0.46, 0, 1.8, 1.8, 0.76);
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
          this.spark(
            x + (Math.random() - 0.5) * 0.25,
            y + (Math.random() - 0.5) * 0.2,
            chipGeo,
            i === 0 ? 0xffe46b : 0xffffff,
            (Math.random() - 0.5) * 4.2,
            1.2 + Math.random() * 2.6,
            10,
            0.35,
            Math.random() * Math.PI,
            0.38,
            0.38,
            0.68,
          );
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
        let activeRibbons = 0;
        for (const s of this.streaks) if (s.windRibbon) activeRibbons++;
        if (activeRibbons < 18) {
          const baseOpacity = w.phase === 'blow' ? 0.24 + 0.28 * w.strength : 0.18 + 0.2 * w.strength;
          const tint = w.dir > 0 ? 0xffe9a8 : resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).ambient.windStreakTint;
          const mat = this.acquireBasicMaterial(tint, 0);
          const mesh = new THREE.Mesh(streakGeo, mat);
          const fx = toX(sim.focus.x);
          const fy = toY(sim.focus.y);
          mesh.position.set(
            fx - w.dir * (14 + Math.random() * 5),
            fy + (Math.random() - 0.32) * 13,
            -1.4 + Math.random() * 3.0,
          );
          mesh.rotation.z = w.dir > 0 ? 0 : Math.PI;
          const sy = (Math.random() < 0.5 ? 1 : -1) * (0.42 + Math.random() * 0.26);
          mesh.scale.set(1.75 + Math.random() * 1.5, sy, 1);
          const speed = 15 + 17 * w.strength + Math.random() * 4;
          this.streaks.push({
            mesh,
            vel: new THREE.Vector3(w.dir * speed, -0.35 - Math.random() * 0.6, 0),
            life: 0,
            maxLife: 1.05 + Math.random() * 0.35,
            baseOpacity,
            windRibbon: true,
          });
          this.group.add(mesh);
        }
      }
    } else {
      this.windRibbonT = 0;
    }
    // Sunset Sprint: subtle warm golden speed dust/sparkles behind Gary's heels at high Zeal.
    const g = sim.gary;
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
      this.heelT += dt;
      const gap = isReducedMotionEnabled() ? 0.2 : 0.07;
      if (this.heelT >= gap) {
        this.heelT = 0;
        const groundY = toY(sim.terrain.heightAt(g.x));
        const heelX = toX(g.x) - g.facing * 0.28;
        this.puff(heelX, groundY + 0.08, 0.1, isReducedMotionEnabled() ? 1 : 2, 0xffd76a, 0.75);
      }
    } else {
      this.heelT = 0;
    }
    if (g.isSurfing(sim.now)) {
      this.surfT += dt;
      const gap = isReducedMotionEnabled() ? 0.18 : 0.09;
      if (this.surfT >= gap) {
        this.surfT = 0;
        const groundY = toY(sim.terrain.heightAt(g.x));
        const bootX = toX(g.x) - g.facing * 0.32;
        this.puff(bootX, groundY + 0.08, 0.15, isReducedMotionEnabled() ? 1 : 2, 0xe4f7ff, 0.95);
      }
    } else {
      this.surfT = 0;
    }
    if (g.alive && g.hypedUntil > sim.now) {
      this.hypeT += dt;
      if (this.hypeT >= 0.14) {
        this.hypeT = 0;
        this.goldenRise(toX(g.x) + (Math.random() - 0.5) * 0.35, toY(g.y) - 0.45, isReducedMotionEnabled() ? 1 : 2, 1.6);
      }
    } else {
      this.hypeT = 0;
    }

    // Measure Gary's true sim-px speed in world units/s from position deltas (robust across Matter's velocity scale).
    if (this.lastMotionNow < 0 || sim.now < this.lastMotionNow) {
      this.lastMotionNow = sim.now;
      this.prevGaryX = g.x;
      this.prevGaryY = g.y;
      this.garySpeed = 0;
    } else if (sim.now > this.lastMotionNow) {
      const dtSec = (sim.now - this.lastMotionNow) / 1000;
      const dist = Math.hypot(g.x - this.prevGaryX, g.y - this.prevGaryY);
      this.garySpeed = dist > 1400 ? 0 : dist / Math.max(1e-4, dtSec) / 40;
      this.prevGaryX = g.x;
      this.prevGaryY = g.y;
      this.lastMotionNow = sim.now;
    }

    this.footCooldown = Math.max(0, this.footCooldown - dt);
    if (contact && this.quality !== 'low' && this.footCooldown <= 0) {
      this.footCooldown = 0.18;
      const profile = resolveTheme(sim.level.visualTheme ?? 'sunny', sim.level.themeOverrides);
      const panoStyle = profile.panorama.style;
      const onIce = sim.terrain.isIceAt(contact.x);
      const inRidge = g.x >= sim.level.biomes.ridgeX;
      const inAlpine = g.x >= sim.level.biomes.alpineX;
      let color = 0xd8ccb4;
      if (onIce || panoStyle === 'glacier' || (inRidge && panoStyle !== 'volcanic' && panoStyle !== 'desert')) color = 0xedf7ff;
      else if (panoStyle === 'volcanic' && (inAlpine || inRidge)) color = 0x6b5c58;
      else if (panoStyle === 'desert') color = 0xe6be78;
      else if (panoStyle === 'autumn') color = 0xd1a266;
      const mat = this.acquirePuffMaterial(color);
      const mesh = new THREE.Mesh(puffGeo, mat);
      const groundY = toY(contact.y);
      mesh.position.set(toX(contact.x), groundY + 0.06, 0.08);
      mesh.scale.setScalar(0.45);
      this.puffs.push({
        mesh,
        vel: new THREE.Vector3(-g.facing * 0.75 + (Math.random() - 0.5) * 0.3, 0.55 + Math.random() * 0.25, 0),
        life: 0,
        max: 0.32,
        grow: 0.9,
        baseScale: 0.45,
      });
      this.group.add(mesh);
    }

    // Comic panic sweat drops arcing off Gary's brow while noticing or chasing a lethal lure.
    if (
      this.quality !== 'low' &&
      !isReducedMotionEnabled() &&
      g.alive &&
      !rd &&
      (g.state === 'notice' || g.state === 'obsess')
    ) {
      this.sweatT += dt;
      if (this.sweatT >= this.sweatGap) {
        this.sweatT = 0;
        this.sweatGap = 0.26 + Math.random() * 0.1;
        const count = Math.random() < 0.45 ? 2 : 1;
        const hx = toX(g.x) - g.facing * 0.2;
        const hy = toY(g.y) + 1.05;
        for (let i = 0; i < count; i++) {
          this.spark(
            hx + (Math.random() - 0.5) * 0.14,
            hy + i * 0.1,
            chipGeo,
            0xa8ecff,
            -g.facing * (1.8 + Math.random() * 1.4),
            2.1 + Math.random() * 1.2,
            14,
            0.38,
            0,
            0.3,
            0.52,
            0.3,
          );
        }
      }
    } else {
      this.sweatT = 0;
    }

    // Golden Zeal speed-streak aura when sprint Zeal is high or Gary rockets past 9.5 units/s.
    const speedWorldPerSec = this.garySpeed;
    const vx = g.body.velocity.x;
    const vy = -g.body.velocity.y;
    const vLen = Math.hypot(vx, vy);
    if (
      this.quality !== 'low' &&
      !isReducedMotionEnabled() &&
      g.alive &&
      !rd &&
      vLen > 0.4 &&
      (g.zeal > 0.45 || speedWorldPerSec > 9.5)
    ) {
      const intensity = Math.max(g.zeal, THREE.MathUtils.clamp((speedWorldPerSec - 9.5) / 6, 0.45, 1));
      const gap = THREE.MathUtils.lerp(0.11, 0.045, THREE.MathUtils.clamp((intensity - 0.45) / 0.55, 0, 1));
      this.zealStreakT += dt;
      if (this.zealStreakT >= gap) {
        this.zealStreakT = 0;
        const ux = vx / vLen;
        const uy = vy / vLen;
        const mat = this.acquireBasicMaterial(Math.random() < 0.5 ? 0xffe47a : 0xfff6c2, 0.72);
        const mesh = new THREE.Mesh(streakGeo, mat);
        mesh.position.set(
          toX(g.x) - ux * 0.55 + (Math.random() - 0.5) * 0.35,
          toY(g.y) + 0.35 - uy * 0.35 + (Math.random() - 0.5) * 0.4,
          0.2 + (Math.random() - 0.5) * 0.25,
        );
        mesh.rotation.z = Math.atan2(uy, ux);
        mesh.scale.set(0.45 + intensity * 0.35, (Math.random() < 0.5 ? 1 : -1) * 0.34, 1);
        this.group.add(mesh);
        this.streaks.push({
          mesh,
          vel: new THREE.Vector3(-ux * 3.5, -uy * 3.5, 0),
          life: 0,
          maxLife: 0.22,
        });
      }
    } else {
      this.zealStreakT = 0;
    }

    updateTetherCrackleFx(this.host, dt, sim);
    this.updateBreath(dt, sim);
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life += dt;
      const k = p.life / p.max;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.92);
      p.mesh.scale.setScalar((p.baseScale ?? 1) * (1 + k * p.grow));
      (p.mesh.material as THREE.MeshToonMaterial).opacity = (p.ceilY !== undefined ? 0.58 : 0.9) * (1 - k);
      if (k >= 1 || (p.ceilY !== undefined && p.mesh.position.y >= p.ceilY)) {
        this.group.remove(p.mesh);
        this.releasePuffMaterial(p.mesh.material as THREE.Material);
        this.puffs.splice(i, 1);
      }
    }
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i];
      s.life += dt;
      const maxLife = s.maxLife ?? 0.45;
      const geo = s.mesh.geometry;
      if (geo === chipGeo) {
        s.mesh.rotation.z += dt * 9;
        s.vel.y -= dt * (s.gravity ?? 0);
      } else if (geo === impactGeo) {
        const size = .5 + s.life * 6;
        s.mesh.scale.set(size, size*.28, 1);
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      if (s.windRibbon) {
        const u = Math.min(1, s.life / maxLife);
        const env = Math.sin(u * Math.PI);
        mat.opacity = (s.baseOpacity ?? 0.25) * env;
      } else {
        mat.opacity = (geo === rayGeo ? .48 : .85) * (1 - s.life / maxLife);
      }
      if (s.life > maxLife) {
        this.group.remove(s.mesh);
        this.releaseBasicMaterial(s.mesh.material as THREE.Material);
        this.streaks.splice(i, 1);
      }
    }
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.6);
  }
}
