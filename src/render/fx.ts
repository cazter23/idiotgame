import type { FootContact } from './gary-locomotion';
import * as THREE from 'three';
import { chronoSkinById, type ChronoSkinId } from '../sim/citations';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, TetherSkinId } from '../sim/citations';
import type { RollingBoulder } from '../sim/hazards/boulder';
import type { Sim, SimEvent, SynergyKind } from '../sim/sim';
import { toX, toY } from './coords';
import { toon, toonRamp } from './materials';
import { getPowerFxRecipe } from './power-fx-themes';
import { resolveTheme } from './themes';
import {
  BOULDER_SKIN_FX,
  EARTH_SKIN_FX,
  NIMBUS_SKIN_FX,
  TETHER_SKIN_FX,
  type SkinFxPalette,
} from './models/power-cosmetics';

interface Puff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  grow: number;
  baseScale?: number;
  /** Optional ceiling (y up) so underwater bubbles pop cleanly at the pond meniscus instead of flying skyward. */
  ceilY?: number;
}

interface Streak {
  gravity?: number;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife?: number;
  baseOpacity?: number;
  windRibbon?: boolean;
}

const puffGeo = new THREE.SphereGeometry(0.2, 8, 6);
const breathGeo = new THREE.SphereGeometry(0.055, 6, 5);
const breathMat = new THREE.MeshBasicMaterial({
  color: 0xf4f9ff,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});
const BREATH_POOL = 18;
/** Cap for pooled puff/basic materials so a peak-particle burst doesn't retain unbounded GPU materials. */
const MAT_POOL_CAP = 128;
// Taper the tail and curl the leading end of the wind like a brush stroke.
const curl = new THREE.Shape();
curl.moveTo(-1.3,0);
curl.bezierCurveTo(-.4,.04,.75,-.25,.72,.1);
curl.bezierCurveTo(.7,.35,.35,.26,.51,.1);
curl.bezierCurveTo(.24,.26,.7,.46,.78,.14);
curl.bezierCurveTo(.88,-.34,-.1,-.1,-1.3,0);
const streakGeo = new THREE.ShapeGeometry(curl);
const chipGeo = new THREE.DodecahedronGeometry(.12);
const rayGeo = new THREE.PlaneGeometry(1,16).translate(0,8,0);
const impactGeo = new THREE.RingGeometry(.87,1,32);

let screenShakeEnabled = true;
let cartoonSplatsEnabled = true;
let reducedMotionEnabled = false;

const _fxPos = new THREE.Vector3();
const _fxScale = new THREE.Vector3();
const _fxQuat = new THREE.Quaternion();
const _fxMat = new THREE.Matrix4();

export function setScreenShake(enabled: boolean) {
  screenShakeEnabled = enabled;
}

export function isScreenShakeEnabled(): boolean {
  return screenShakeEnabled;
}

export function setCartoonSplats(enabled: boolean) {
  cartoonSplatsEnabled = enabled;
}

export function setReducedMotion(enabled: boolean) {
  reducedMotionEnabled = enabled;
}

/** Short-lived cartoon effects: dust, gust streaks, splats, bubbles, camera shake. */
export class Fx {
  private group = new THREE.Group();
  private puffs: Puff[] = [];
  private streaks: Streak[] = [];
  /** Each splat with its droplets: its own shapes, so they're freed when it goes. */
  private splats: THREE.Mesh[][] = [];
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
  private fireworkQueue: { delay: number; x: number; y: number; palette: readonly number[]; count: number }[] = [];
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

  get shake() {
    return screenShakeEnabled ? this.shakeAmount : 0;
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
    const mat = this.puffMatPool.pop() ?? new THREE.MeshToonMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      gradientMap: toonRamp,
    });
    mat.color.setHex(color);
    mat.opacity = 0.9;
    return mat;
  }

  private releasePuffMaterial(mat: THREE.Material) {
    if (this.puffMatPool.length >= MAT_POOL_CAP) mat.dispose();
    else this.puffMatPool.push(mat as THREE.MeshToonMaterial);
  }

  private acquireBasicMaterial(color: number, opacity: number) {
    const mat = this.basicMatPool.pop() ?? new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    mat.color.setHex(color);
    mat.opacity = opacity;
    return mat;
  }

  private releaseBasicMaterial(mat: THREE.Material) {
    if (this.basicMatPool.length >= MAT_POOL_CAP) mat.dispose();
    else this.basicMatPool.push(mat as THREE.MeshBasicMaterial);
  }

  /** Trim pooled materials back to the cap, disposing overflow (used by clear()). */
  private trimMaterialPools() {
    while (this.puffMatPool.length > MAT_POOL_CAP) this.puffMatPool.pop()!.dispose();
    while (this.basicMatPool.length > MAT_POOL_CAP) this.basicMatPool.pop()!.dispose();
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
    if (!cartoonSplatsEnabled) return;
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
    const recipe = getPowerFxRecipe(this.powerFxId);
    const streaks = recipe.gustStreaks;
    for (let i = 0; i < 7; i++) {
      const mat = this.acquireBasicMaterial(streaks[i % streaks.length], 0.85);
      const mesh = new THREE.Mesh(streakGeo, mat);
      const off = (i - 3) * 0.35;
      mesh.position.set(x - dy * off - dx * 1.2, y + dx * off - dy * 1.2, 0.8 + (Math.random() - 0.5));
      mesh.rotation.z = Math.atan2(dy, dx);
      mesh.scale.set(.6 + strength * .1 + .2 * (i % 3), i % 2 ? 1 : -1, 1);
      this.streaks.push({ mesh, vel: new THREE.Vector3(dx, dy, 0).multiplyScalar(6 + strength), life: 0 });
      this.group.add(mesh);
    }
    if (recipe.gustChipCount > 0 && recipe.gustChips.length > 0) {
      const count = reducedMotionEnabled ? Math.max(2, Math.ceil(recipe.gustChipCount / 2)) : recipe.gustChipCount;
      for (let i = 0; i < count; i++) {
        const col = recipe.gustChips[i % recipe.gustChips.length];
        const mat = this.acquireBasicMaterial(col, 0.92);
        const mesh = new THREE.Mesh(chipGeo, mat);
        const off = (Math.random() - 0.5) * 1.8;
        mesh.position.set(x - dy * off - dx * 0.6, y + dx * off - dy * 0.6, 0.85 + (Math.random() - 0.5) * 0.6);
        mesh.scale.set(0.55, 0.32, 0.55);
        mesh.rotation.z = Math.random() * Math.PI * 2;
        this.group.add(mesh);
        this.streaks.push({
          mesh,
          vel: new THREE.Vector3(
            dx * (4.5 + strength * 0.7) + (Math.random() - 0.5) * 1.4,
            dy * (4.5 + strength * 0.7) + (Math.random() - 0.3) * 1.6,
            0,
          ),
          life: 0,
          maxLife: 0.55 + Math.random() * 0.25,
          gravity: this.powerFxId === 'sakura' ? 1.8 : 0.8,
        });
      }
      this.puff(x, y, 0.45, reducedMotionEnabled ? 2 : 3, recipe.gustPuff, 1.5);
    }
  }

  /** Subtle warm golden sparkle/dust drifting upward for Sunset Sprint juice. */
  private goldenRise(x: number, y: number, count: number, speed = 2.6) {
    const n = reducedMotionEnabled ? Math.max(1, Math.ceil(count / 2)) : count;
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
    this.puff(x, y, 0.4, reducedMotionEnabled ? 4 : 7, 0xffe59a, 1.5);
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
    kind: 'stone' | 'light',
    stonePalette?: { ring: number; chips: readonly number[] },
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
    this.puff(x, y + 0.1, 0.25, reducedMotionEnabled ? 2 : 5, 0xfff3c4, 1.4);
  }

  private synergyBurst(x: number, y: number, kind: SynergyKind) {
    const rnd = (n: number) => (Math.random() - 0.5) * n;
    const themed = this.powerFxId !== 'classic' ? getPowerFxRecipe(this.powerFxId) : null;
    if (themed) {
      const [c0, c1, c2] = themed.synergy;
      this.spark(x, y, impactGeo, c0, 0, 0, 0, 0.5);
      if (kind === 'lightningRod' || kind === 'staticCushion') {
        for (let i = 0; i < 2; i++) {
          this.spark(x, y, rayGeo, i ? c0 : c2, rnd(2), 0, 0, 0.28, i ? 0.65 : -0.65, 0.35, 1.1);
        }
      }
      const chipCount = reducedMotionEnabled ? 6 : 11;
      for (let i = 0; i < chipCount; i++) {
        const col = i % 3 === 0 ? c0 : i % 3 === 1 ? c1 : c2;
        this.spark(x + rnd(0.9), y + 0.15 + rnd(0.3), chipGeo, col, rnd(7.5), 3 + Math.random() * 5, 22, 0.44 + Math.random() * 0.12);
      }
      this.puff(x, y + 0.15, 0.35, reducedMotionEnabled ? 3 : 5, c1, 1.8);
      return;
    }
    if (kind === 'bullseye') {
      this.spark(x, y, impactGeo, 0xffe356, 0, 0, 0, 0.5);
      for (let i = 0; i < 9; i++) {
        const gold = i % 2 === 0;
        this.spark(x + rnd(0.8), y + 0.15 + rnd(0.3), chipGeo, gold ? 0xffe356 : 0xcaa36a, rnd(8), 2.5 + Math.random() * 4, 22, 0.42 + Math.random() * 0.1);
      }
      this.puff(x, y + 0.15, 0.35, 4, 0xffefb0, 1.4);
    } else if (kind === 'lightningRod') {
      for (let i = 0; i < 2; i++) {
        this.spark(x, y, rayGeo, i ? 0xffe870 : 0x5ef2ff, rnd(2), 0, 0, 0.28, i ? 0.65 : -0.65, 0.35, 1.1);
      }
      for (let i = 0; i < 9; i++) {
        const cyan = i % 2 === 0;
        this.spark(x + rnd(0.7), y + 0.1 + rnd(0.4), chipGeo, cyan ? 0x5ef2ff : 0xffe870, rnd(7), 1.5 + Math.random() * 4.5, 14, 0.34 + Math.random() * 0.12);
      }
    } else if (kind === 'beeSabotage') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const c = i % 2 ? 0xffd22b : 0xffb01f;
        this.spark(
          x + Math.cos(a) * 0.35,
          y + Math.sin(a) * 0.25,
          chipGeo,
          c,
          -Math.sin(a) * (3 + Math.random() * 2),
          Math.cos(a) * (2.2 + Math.random() * 1.6) + 1.2,
          10,
          0.45 + Math.random() * 0.1,
          0,
          0.9,
          0.9,
        );
      }
      this.puff(x, y + 0.2, 0.4, 5, 0xffd24a, 1.8);
    } else if (kind === 'ricochet' || kind === 'skyPunt' || kind === 'superBoing') {
      const ringColor = kind === 'superBoing' ? 0xffd966 : kind === 'skyPunt' ? 0xfff5c0 : 0xffe870;
      this.spark(x, y, impactGeo, ringColor, 0, 0, 0, 0.46);
      for (let i = 0; i < 9; i++) {
        const stone = i % 3 === 0;
        this.spark(
          x + rnd(0.6),
          y + 0.1 + rnd(0.2),
          chipGeo,
          stone ? 0xfffbf0 : ringColor,
          rnd(6),
          3 + Math.random() * 5,
          22,
          0.38 + Math.random() * 0.12,
        );
      }
      this.puff(x, y + 0.1, 0.35, 5, kind === 'ricochet' ? 0xd9c8aa : 0xfff8dc, 1.8);
    } else if (kind === 'staticCushion') {
      for (let i = 0; i < 2; i++) {
        this.spark(x, y, rayGeo, i ? 0xffe870 : 0x5ef2ff, rnd(2), 0, 0, 0.28, i ? 0.6 : -0.6, 0.32, 1.0);
      }
      for (let i = 0; i < 8; i++) {
        this.spark(x + rnd(0.7), y + 0.1 + rnd(0.4), chipGeo, i % 2 ? 0xffe870 : 0x5ef2ff, rnd(7), 2 + Math.random() * 4, 14, 0.35);
      }
      this.puff(x, y + 0.15, 0.35, 5, 0xfffbf0, 1.6);
    } else if (kind === 'corkPop') {
      this.spark(x, y, impactGeo, 0x7ef2ff, 0, 0, 0, 0.5);
      for (let i = 0; i < 12; i++) {
        const col = i % 3 === 0 ? 0xffdf6a : i % 3 === 1 ? 0xffffff : 0x7ef2ff;
        this.spark(x + rnd(0.9), y + 0.2, chipGeo, col, rnd(5), 5.5 + Math.random() * 6, 26, 0.48 + Math.random() * 0.14);
      }
      this.puff(x, y + 0.2, 0.4, 7, 0xeaf8ff, 2.5);
    } else if (kind === 'slingshot' || kind === 'trapeze') {
      this.spark(x, y, impactGeo, 0xffe066, 0, 0, 0, 0.48);
      for (let i = 0; i < 10; i++) {
        const col = i % 2 ? 0xffe36a : 0xfff8d6;
        this.spark(x + rnd(0.7), y + 0.1 + rnd(0.3), chipGeo, col, rnd(7), 3 + Math.random() * 5, 16, 0.42);
      }
      this.puff(x, y + 0.15, 0.35, 5, 0xfff3b0, 2.0);
    } else if (kind === 'wreckingBall' || kind === 'meteorCatch' || kind === 'jawbreaker') {
      this.spark(x, y, impactGeo, 0xff7b24, 0, 0, 0, 0.5);
      for (let i = 0; i < 11; i++) {
        const col = i % 3 === 0 ? 0xff621a : i % 3 === 1 ? 0xffd24a : 0x9a8f80;
        this.spark(x + rnd(0.8), y + 0.15 + rnd(0.3), chipGeo, col, rnd(8), 3 + Math.random() * 5, 22, 0.45);
      }
      this.puff(x, y + 0.15, 0.35, 6, 0xffaa44, 2.2);
    } else {
      this.spark(x, y, impactGeo, 0x8ff3ff, 0, 0, 0, 0.55);
      for (let i = 0; i < 12; i++) {
        const white = i % 3 === 0;
        this.spark(x + rnd(1.1), y + 0.15, chipGeo, white ? 0xffffff : 0x8ff3ff, rnd(5), 5 + Math.random() * 6, 30, 0.5 + Math.random() * 0.15, 0, 0.8, 0.8);
      }
      this.puff(x, y + 0.12, 0.35, 3, 0xd8f3ff, 1.15);
    }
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
    for (const e of events) {
      switch (e.type) {
        case 'death': {
          const gx = toX(e.x);
          const ground = toY(sim.terrain.heightAt(e.x));
          this.thudSplats = 0;
          if (e.kind === 'drowned') {
            const pond = sim.level.ponds.find((p) => e.x >= p.x1 && e.x <= p.x2);
            if (pond) this.bubble(gx, toY(e.y), toY(pond.surfaceY), 6);
            else this.puff(gx, toY(e.y), 0.4, 6, 0xbfe6ff, 1.0);
          }
          // Lightning: a puff of smoke; stung: puffy golden cloud; snowballed: snowy burst; toasted: soot & embers; chomped: leafy puff.
          else if (e.kind === 'zapped') this.puff(gx, toY(e.y) + 0.5, 0.4, 12, 0x4a4a52, 1.6);
          else if (e.kind === 'stung') this.puff(gx, toY(e.y) + 0.35, 0.4, 10, 0xffe066, 2.0);
          else if (e.kind === 'snowballed') this.puff(gx, toY(e.y) + 0.3, 0.4, 14, 0xf2f8ff, 2.6);
          else if (e.kind === 'toasted') {
            this.puff(gx, toY(e.y) + 0.4, 0.4, 10, 0x383238, 2.1);
            this.puff(gx, toY(e.y) + 0.3, 0.4, 6, 0xff6a1a, 2.5);
          } else if (e.kind === 'chomped') {
            const cy = toY(e.y) + 0.35;
            this.puff(gx, cy, 0.4, 9, 0x35b86c, 2.2);
            this.puff(gx, cy, 0.45, 3, 0xff5a7a, 1.8);
            const leafCount = reducedMotionEnabled ? 3 : 6;
            for (let i = 0; i < leafCount; i++) {
              this.spark(
                gx + (Math.random() - 0.5) * 0.7,
                cy + Math.random() * 0.3,
                chipGeo,
                i % 2 === 0 ? 0x2fa85a : 0x1e8048,
                (Math.random() - 0.5) * 5.2,
                2.2 + Math.random() * 3.4,
                16,
                0.55 + Math.random() * 0.2,
                Math.random() * Math.PI,
                0.65,
                0.38,
              );
            }
          } else if (e.kind === 'quicksunk') {
            this.puff(gx, toY(e.y) + 0.15, 0.4, 10, 0xdca75e, 1.6);
          } else if (e.kind === 'scorched') {
            this.puff(gx, toY(e.y) + 0.35, 0.35, 8, 0xffc83d, 2.5);
            this.puff(gx, toY(e.y) + 0.35, 0.35, 6, 0x3b3532, 2.1);
            this.splat(gx, ground, -sim.slopeAt(e.x), 'medium');
          } else if (e.kind === 'gonged') {
            this.puff(gx, toY(e.y) + 0.4, 0.45, 12, 0xffda58, 3.2);
            this.splat(gx, ground, -sim.slopeAt(e.x), 'big');
          } else if (e.kind === 'returned') {
            this.spark(gx, toY(e.y) + 0.3, impactGeo, 0xd8f0ff, 0, 0, 0, 0.55, 0, 1.8, 1.8, 0.65);
            this.puff(gx, toY(e.y) + 0.25, 0.55, 16, 0xe8f4ff, 3.0);
            this.puff(gx, toY(e.y) - 0.5, 0.35, 9, 0xffe4a0, 2.2);
          } else {
            const big = e.kind === 'flattened' || e.kind === 'smitten' || e.kind === 'splat';
            this.splat(gx, ground, -sim.slopeAt(e.x), big ? 'big' : 'medium');
          }
          this.shakeAmount = e.kind === 'flattened' || e.kind === 'smitten' || e.kind === 'gonged' ? 0.52 : 0.3;
          break;
        }
        case 'gust': {
          // Gust direction in 3D: sim y points down.
          this.gust(toX(e.x), toY(e.y), e.dx, -e.dy, e.strength);
          break;
        }
        case 'boulderLanded': {
          const recipe = getPowerFxRecipe(this.powerFxId);
          const godSkin = this.boulderSkinId !== 'classic' ? BOULDER_SKIN_FX[this.boulderSkinId] : null;
          const godDust = godSkin ? godSkin.dust : recipe.boulder.impactDust;
          this.puff(
            toX(e.x),
            toY(e.y) - 0.4,
            0,
            e.god ? 10 : 5,
            e.god ? godDust : 0xd9c8aa,
          );
          if (e.god) {
            this.burst(
              toX(e.x),
              toY(e.y) - 0.4,
              'stone',
              godSkin
                ? { ring: godSkin.ring, chips: godSkin.chips }
                : this.powerFxId !== 'classic'
                  ? { ring: recipe.boulder.impactRing, chips: recipe.boulder.impactChips }
                  : undefined,
            );
          }
          if (e.god) this.shakeAmount = Math.max(this.shakeAmount, 0.25);
          this.foliageBurst(sim, e.x);
          break;
        }
        case 'pillar': {
          const pillarFx = getPowerFxRecipe(this.powerFxId).pillar;
          const earthSkin = this.earthSkinId !== 'classic' ? EARTH_SKIN_FX[this.earthSkinId] : null;
          this.burst(
            toX(e.x),
            toY(e.y),
            'stone',
            earthSkin
              ? { ring: earthSkin.ring, chips: earthSkin.chips }
              : pillarFx
                ? { ring: pillarFx.ghost, chips: pillarFx.chips }
                : undefined,
          );
          this.puff(toX(e.x), toY(e.y), 0, 8, earthSkin ? earthSkin.dust : pillarFx ? pillarFx.dust : 0xd9c8aa);
          break;
        }
        case 'lightning':
          this.puff(toX(e.x), toY(e.y), 0.4, 6, 0xfff3a0, 2.4);
          this.shakeAmount = Math.max(this.shakeAmount, 0.35);
          break;
        case 'shrine': {
          const sx = toX(e.x);
          const sy = toY(e.y);
          this.puff(sx, sy, -0.9, e.inStride ? 12 : 10, 0xfff3a0, e.inStride ? 1.9 : 1.5);
          if (e.inStride) this.goldenRise(sx, sy - 0.15, 8, 3.1);
          break;
        }
        case 'featherLanding':
          this.featherBurst(toX(e.x), toY(e.y));
          break;
        case 'zealTier':
          this.goldenRise(toX(e.x), toY(e.y) - 0.2, e.tier === 2 ? 10 : 5, e.tier === 2 ? 3.6 : 2.4);
          break;
        case 'respawn':
          this.burst(toX(e.x), toY(e.y)-.8, 'light');
          this.puff(toX(e.x), toY(e.y), 0, 8, 0xffffff, 1.5);
          break;
        case 'win': {
          const gx = toX(sim.gary.x);
          const gy = toY(sim.gary.y);
          this.burst(gx, gy, 'light');
          this.goldenRise(gx, gy - 0.1, reducedMotionEnabled ? 5 : 14, 4.0);
          const colors = [0xffe36a, 0xfff6c2, 0xffc532, 0xfffbf0];
          const count = reducedMotionEnabled ? 8 : 22;
          for (let i = 0; i < count; i++) {
            const mat = this.acquireBasicMaterial(colors[i % colors.length], 0.95);
            const mesh = new THREE.Mesh(chipGeo, mat);
            mesh.position.set(
              gx + (Math.random() - 0.5) * 1.4,
              gy + 0.2 + Math.random() * 0.5,
              0.75 + (Math.random() - 0.5) * 0.6,
            );
            mesh.scale.setScalar(0.34 + Math.random() * 0.3);
            this.group.add(mesh);
            this.streaks.push({
              mesh,
              vel: new THREE.Vector3(
                (Math.random() - 0.5) * 5,
                3.2 + Math.random() * 4.5,
                (Math.random() - 0.5) * 1.4,
              ),
              life: 0,
              maxLife: 0.8 + Math.random() * 0.4,
              gravity: 8.5,
            });
          }
          break;
        }
        case 'sunBoop': {
          const sx = toX(e.x);
          const sy = toY(e.y);
          const superB = e.style === 'superBoop';
          const cosmic = e.style === 'cosmicDunk';
          const bonk = e.style === 'sunBonk';
          this.spark(
            sx,
            sy,
            impactGeo,
            superB ? 0xffffff : 0xffe46b,
            0,
            0,
            0,
            superB ? 0.75 : 0.62,
            0,
            superB ? 3.0 : cosmic ? 2.4 : bonk ? 1.4 : 1.9,
            superB ? 3.0 : cosmic ? 2.4 : bonk ? 1.4 : 1.9,
            0.78,
          );
          const rayCount = bonk ? 2 : superB ? 5 : 3;
          for (let i = 0; i < rayCount; i++) {
            const a = -Math.PI / 2 + (i - (rayCount - 1) / 2) * (superB ? 0.52 : 0.72);
            this.spark(
              sx,
              sy,
              rayGeo,
              superB && i % 2 === 1 ? 0xffe46b : 0xfff6c2,
              Math.cos(a) * 0.9,
              Math.sin(a) * 0.9,
              0,
              superB ? 0.62 : 0.5,
              a + Math.PI / 2,
              superB ? 1.35 : 1.15,
              superB ? 1.35 : 1.15,
              0.82,
            );
          }
          const palette = superB
            ? [0xffffff, 0xffe36a, 0xff5ca8, 0x5ef2ff, 0x7eff96, 0xff9b42]
            : cosmic
              ? [0xffe36a, 0xff6b6b, 0x66e0ff, 0xffffff, 0xffc532]
              : bonk
                ? [0xff9d3b, 0xffd24a, 0xffe36a]
                : [0xffe46b, 0xfff6c2, 0xffc532, 0xfffbf0];
          const fullCount = superB ? 32 : cosmic ? 24 : bonk ? 10 : 16;
          this.fireworkBurst(sx, sy, palette, fullCount, superB || cosmic ? 9.4 : 6.5);
          this.puff(sx, sy, 0.35, reducedMotionEnabled ? 3 : 8, 0xffe46b, 2.4);
          this.goldenRise(sx, sy + 0.1, reducedMotionEnabled ? 2 : 6, 3.0);
          this.shakeAmount = Math.max(this.shakeAmount, superB ? 0.46 : cosmic ? 0.38 : bonk ? 0.22 : 0.28);

          // 3x Super-Boop queues a 3-wave celebratory firework barrage across the summit sky!
          if (superB && !reducedMotionEnabled && this.quality !== 'low') {
            this.fireworkQueue.push(
              { delay: 0.24, x: sx - 2.6, y: sy + 1.1, palette: [0xffe36a, 0xff6b9d, 0x66e0ff, 0xffffff], count: 22 },
              { delay: 0.5, x: sx + 2.5, y: sy + 0.9, palette: [0x7eff96, 0xffe36a, 0xff9b42, 0xffffff], count: 22 },
            );
          }

          // Mountain-specific summit finale spectacles (driven declaratively by ThemeProfile.summitSpectacle).
          if (!bonk) {
            const spectacle = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).summitSpectacle;
            const flagSimX = sim.level.summitX - 125;
            const flagWorldX = toX(flagSimX);
            const flagGroundY = toY(sim.terrain.heightAt(flagSimX));
            if (spectacle === 'petals') {
              // Sunny Foothills: pastel picnic petal & bluebird spiral shower around the summit flag.
              this.fireworkBurst(
                flagWorldX,
                flagGroundY + 2.8,
                [0xffa6c9, 0x7fd8ff, 0xfff08a, 0x98e890, 0xffffff],
                16,
                5.8,
              );
            } else if (spectacle === 'lightning') {
              // Mt. Blunder: harmless golden victory lightning strikes the summit flagpole -> crackling sparkler!
              this.spark(flagWorldX, flagGroundY + 3.2, rayGeo, 0xffe870, 0, 0, 0, 0.45, Math.PI, 0.85, 1.3, 0.72);
              this.spark(flagWorldX, flagGroundY + 2.4, impactGeo, 0xfff6c2, 0, 0, 0, 0.48, 0, 1.8, 1.8, 0.74);
              this.flagSparklerPos = { x: flagWorldX, y: flagGroundY + 2.65 };
              this.flagSparklerUntil = sim.now + 2600;
            } else if (spectacle === 'aurora') {
              // Mt. Wipeout: shimmering emerald/cyan/violet ice-crystal firework starbursts.
              this.fireworkBurst(
                sx,
                sy + 0.6,
                [0x4cf5b5, 0x9a6bff, 0xa8f4ff, 0xffffff],
                18,
                7.6,
              );
            } else if (spectacle === 'volcano') {
              // Mt. Sizzle: staggered festive volcano firework geysers shooting up from behind the summit ridge!
              this.fireworkBurst(flagWorldX - 2.4, flagGroundY + 1.4, [0xff8c24, 0xffe066, 0xff5a2b, 0xffffff], 14, 6.2);
              if (!reducedMotionEnabled && this.quality !== 'low') {
                this.fireworkQueue.push(
                  { delay: 0.2, x: flagWorldX + 3.2, y: flagGroundY + 1.8, palette: [0xff7a1a, 0xffe46b, 0xffc845, 0xffffff], count: 16 },
                  { delay: 0.42, x: flagWorldX + 0.4, y: flagGroundY + 2.8, palette: [0xff621a, 0xfff3a8, 0xffaa33, 0xffffff], count: 18 },
                );
              }
            } else if (spectacle === 'solar') {
              // Mt. Mirage: Sun-Dial high-noon solar halo rings + golden sand-spark vortex!
              this.spark(sx, sy, impactGeo, 0xffe478, 0, 0, 0, 0.65, 0, 2.4, 2.4, 0.75);
              this.spark(flagWorldX, flagGroundY + 2.6, impactGeo, 0x62f0ff, 0, 0, 0, 0.58, 0, 2.0, 2.0, 0.65);
              this.fireworkBurst(
                flagWorldX + 0.8,
                flagGroundY + 2.2,
                [0xffe066, 0xffaa33, 0x62f0ff, 0xfff6d0],
                18,
                6.8,
              );
              if (!reducedMotionEnabled && this.quality !== 'low') {
                this.fireworkQueue.push(
                  { delay: 0.22, x: sx, y: sy + 0.4, palette: [0xffd24a, 0xffe88c, 0x62f0ff, 0xffffff], count: 16 },
                );
              }
            } else if (spectacle === 'grandFinale') {
              // Mt. Audacity Series Finale: petals + aurora + golden fireworks + double ring burst!
              this.spark(sx, sy, impactGeo, 0xffe478, 0, 0, 0, 0.72, 0, 2.8, 2.8, 0.8);
              this.spark(flagWorldX, flagGroundY + 2.6, rayGeo, 0xfff8cc, 0, 0, 0, 0.5, Math.PI, 1.0, 1.5, 0.75);
              this.fireworkBurst(
                sx,
                sy + 0.4,
                [0xffe066, 0x72f0ff, 0xff8fb8, 0x5ef2a8, 0xffffff],
                22,
                8.2,
              );
              if (!reducedMotionEnabled && this.quality !== 'low') {
                this.fireworkQueue.push(
                  { delay: 0.18, x: flagWorldX - 2.0, y: flagGroundY + 2.4, palette: [0xffe066, 0xffa6c9, 0x72f0ff, 0xffffff], count: 18 },
                  { delay: 0.36, x: flagWorldX + 2.4, y: flagGroundY + 2.6, palette: [0x4cf5b5, 0xffe46b, 0x9a6bff, 0xffffff], count: 18 },
                  { delay: 0.56, x: sx, y: sy + 0.8, palette: [0xffe066, 0xfff8cc, 0xff9f40, 0xffffff], count: 22 },
                );
              }
            }
          }
          break;
        }
        case 'summitGag': {
          const gx = toX(e.x);
          const gy = toY(e.y);
          if (e.kind === 'moonBounce') {
            this.spark(gx, gy, impactGeo, 0x8ef4ff, 0, 0.4, 0, 0.52, 0, 1.8, 1.8, 0.6);
            this.fireworkBurst(gx, gy + 0.3, [0x8ef4ff, 0xffe46b, 0xffffff], 12, 5.2);
          } else if (e.kind === 'sunLasso') {
            this.spark(gx, gy, impactGeo, 0xffe066, 0, 0, 0, 0.45, 0, 1.6, 1.6, 0.62);
            this.goldenRise(gx, gy, reducedMotionEnabled ? 3 : 7, 3.4);
          } else if (e.kind === 'podiumLaunch') {
            this.spark(gx, gy, impactGeo, 0xffd24a, 0, 0.2, 0, 0.5, 0, 1.9, 1.9, 0.6);
            this.fireworkBurst(gx, gy + 0.4, [0xffd24a, 0xfff6c2, 0xff9f40], 14, 6.0);
          } else if (e.kind === 'goldenPinball') {
            this.spark(gx, gy, impactGeo, 0xffe066, 0, 0, 0, 0.48, 0, 2.0, 2.0, 0.65);
            this.fireworkBurst(gx, gy + 0.2, [0xffe066, 0xff9d3b, 0xffffff, 0xffd24a], 18, 7.2);
            this.shakeAmount = Math.max(this.shakeAmount, 0.22);
          }
          break;
        }
        case 'thud': {
          // Ragdoll bounce: dust, a bit of shake, and the odd small splat where he lands.
          const x = toX(e.x);
          const y = toY(e.y);
          const ground = toY(sim.terrain.heightAt(e.x));
          this.puff(x, y - 0.2, 0.3, Math.min(7, 2 + Math.floor(e.speed * 0.4)), 0xd9c8aa, 1.4);
          if (e.speed > 7.5 && this.thudSplats < 3 && Math.abs(y - ground) < 1.2) {
            this.thudSplats++;
            this.splat(x, ground, -sim.slopeAt(e.x), 'small');
          }
          this.shakeAmount = Math.max(this.shakeAmount, Math.min(0.3, e.speed * 0.025));
          break;
        }
        case 'boulderSpawn': {
          // Gravel dust puff bursting out of the uphill rock chute as a boulder drops.
          const x = toX(e.x);
          const y = toY(e.y);
          this.puff(x, y, 0.25, 6, 0x9e9282, 1.5);
          this.puff(x - 0.2, y + 0.1, 0.2, 4, 0xd9c8aa, 1.1);
          this.shakeAmount = Math.max(this.shakeAmount, 0.06);
          break;
        }
        case 'boulderSmash': {
          // Gravel and grit where the boulder was.
          const x = toX(e.x);
          const y = toY(e.y);
          const n = Math.round(6 + e.r * 0.4);
          this.puff(x, y, 0.3, n, 0x9a8f80, 2.6);
          this.puff(x, y, 0.3, Math.round(n / 2), 0xd9c8aa, 1.6);
          this.shakeAmount = Math.max(this.shakeAmount, 0.2);
          break;
        }
        case 'poof':
          // Cartoon corpse disposal.
          this.puff(toX(e.x), toY(e.y), 0.3, 12, 0xffffff, 2.2);
          break;
        case 'goatHit':
          this.puff(toX(e.x), toY(e.y), 0.3, e.kind === 'butt' ? 9 : 7, e.kind === 'butt' ? 0xf5efe0 : 0xcbc2b0, 2.4);
          this.shakeAmount = Math.max(this.shakeAmount, e.kind === 'butt' ? 0.28 : 0.18);
          break;
        case 'beeSwarm':
          this.puff(toX(e.x), toY(e.y), 0.35, e.kind === 'burst' ? 10 : 9, e.kind === 'burst' ? 0xffd84a : 0xfff5cc, e.kind === 'burst' ? 2.2 : 3.2);
          if (e.kind === 'burst') this.shakeAmount = Math.max(this.shakeAmount, 0.14);
          break;
        case 'hiveKnock':
          this.puff(toX(e.x), toY(e.y), 0.3, 8, 0xe8b23a, 2.1);
          this.shakeAmount = Math.max(this.shakeAmount, 0.16);
          break;
        case 'stampSlam':
          this.puff(toX(e.x), toY(e.y), 0.35, e.bounced ? 8 : 11, e.bounced ? 0xfffbf0 : 0xd62b3e, e.bounced ? 2.2 : 2.6);
          this.shakeAmount = Math.max(this.shakeAmount, e.bounced ? 0.16 : 0.3);
          break;
        case 'stampJam':
          this.spark(toX(e.x), toY(e.y), impactGeo, 0xffe066, 0, 0, 0, 0.42);
          this.puff(toX(e.x), toY(e.y), 0.3, 7, 0xfff2c2, 1.8);
          this.shakeAmount = Math.max(this.shakeAmount, 0.22);
          break;
        case 'tubeFlip':
          this.spark(toX(e.x), toY(e.y), impactGeo, e.route === 'express' ? 0x5ef2a8 : 0xff6b57, 0, 0, 0, 0.36);
          this.puff(toX(e.x), toY(e.y), 0.24, 5, e.route === 'express' ? 0xb8ffd8 : 0xffc2b8, 1.5);
          break;
        case 'tubeZip':
          this.puff(toX(e.x), toY(e.y), 0.32, 8, e.route === 'express' ? 0x7effbe : 0xffe29a, 2.4);
          break;
        case 'monitorPunt':
          this.spark(toX(e.x), toY(e.y), impactGeo, 0xffe066, 0, 0, 0, 0.4);
          this.puff(toX(e.x), toY(e.y), 0.3, 7, 0xfff8e6, 2.0);
          this.shakeAmount = Math.max(this.shakeAmount, 0.2);
          break;
        case 'monitorDaze':
          this.puff(toX(e.x), toY(e.y), 0.28, 7, 0xffe47a, 1.8);
          break;
        case 'zeroGEnter':
          this.spark(toX(e.x), toY(e.y), impactGeo, 0x8ef2ff, 0, 0, 0, 0.45);
          break;
        case 'flareErupt':
          this.puff(toX(e.x), toY(e.y), 0.35, 9, 0xffe47a, 2.2);
          this.shakeAmount = Math.max(this.shakeAmount, 0.16);
          break;
        case 'flareSuperheat':
          this.spark(toX(e.x), toY(e.y), impactGeo, 0xffd24a, 0, 0, 0, 0.45);
          this.puff(toX(e.x), toY(e.y), 0.35, 9, 0xffb830, 2.5);
          break;
        case 'synergy': {
          const x = toX(e.x);
          const y = toY(e.y);
          this.synergyBurst(x, y, e.kind);
          this.shakeAmount = Math.max(this.shakeAmount, e.kind === 'pondSplash' || e.kind === 'bullseye' ? 0.28 : 0.22);
          break;
        }
        case 'clutchSave': {
          const x = toX(e.x);
          const y = toY(e.y);
          this.spark(x, y - 0.35, impactGeo, 0xffe36a, 0, 0, 0, 0.48);
          this.spark(x, y - 0.35, rayGeo, 0xfff6c2, 0, 0, 0, 0.32);
          this.puff(x, y + 0.05, 0.4, reducedMotionEnabled ? 4 : 8, 0xffd65c, 2.4);
          this.goldenRise(x, y - 0.15, reducedMotionEnabled ? 4 : 9, 3.3);
          break;
        }
        case 'trialLaunch':
        case 'iceSurf':
          this.puff(toX(e.x), toY(e.y) + 0.12, 0.2, reducedMotionEnabled ? 3 : 7, 0xdff5ff, 2.1);
          break;
        case 'surfBrake':
          this.puff(toX(e.x), toY(e.y) + 0.12, 0.2, reducedMotionEnabled ? 4 : 9, 0xeaf9ff, 2.5);
          this.spark(toX(e.x), toY(e.y) + 0.1, impactGeo, 0xbfeaff, 0, 0, 0, 0.32, 0, 1, 1, 0.5);
          break;
        case 'nimbusSpawn': {
          const nimbusFx = getPowerFxRecipe(this.powerFxId).nimbus;
          const skinFx = this.nimbusSkinId !== 'classic' ? NIMBUS_SKIN_FX[this.nimbusSkinId] : null;
          const palette: SkinFxPalette = skinFx ?? {
            ring: nimbusFx.ring,
            chips: [nimbusFx.puff, nimbusFx.ring],
            dust: nimbusFx.puff,
            puff: nimbusFx.puff,
          };
          const nx = toX(e.x);
          const ny = toY(e.y);
          this.puff(nx, ny, 0.25, reducedMotionEnabled ? 4 : 8, palette.puff, 1.8);
          this.spark(nx, ny, impactGeo, palette.ring, 0, 0, 0, 0.36, 0, 1, 1, 0.45);
          if (skinFx && skinFx.chips.length > 0) {
            const chipCount = reducedMotionEnabled ? 2 : 4;
            for (let i = 0; i < chipCount; i++) {
              const col = skinFx.chips[i % skinFx.chips.length];
              this.spark(nx + (Math.random() - 0.5) * 0.8, ny + 0.12, chipGeo, col, (Math.random() - 0.5) * 2.6, 1.4 + Math.random() * 1.8, 7, 0.36);
            }
          }
          break;
        }
        case 'nimbusBounce': {
          const nimbusFx = getPowerFxRecipe(this.powerFxId).nimbus;
          const skinFx = this.nimbusSkinId !== 'classic' ? NIMBUS_SKIN_FX[this.nimbusSkinId] : null;
          const palette: SkinFxPalette = skinFx ?? {
            ring: nimbusFx.ring,
            chips: [nimbusFx.puff, nimbusFx.ring],
            dust: nimbusFx.puff,
            puff: nimbusFx.puff,
          };
          const nx = toX(e.x);
          const ny = toY(e.y);
          this.puff(
            nx,
            ny + 0.1,
            0.3,
            reducedMotionEnabled ? 4 : 7,
            e.electrified ? 0x9ef4ff : palette.puff,
            2.2,
          );
          this.spark(nx, ny, impactGeo, e.electrified ? 0x5ef2ff : palette.ring, 0, 0.3, 0, 0.38, 0, 1, 1, 0.5);
          if (skinFx && !e.electrified && skinFx.chips.length > 0) {
            const chipCount = reducedMotionEnabled ? 2 : 5;
            for (let i = 0; i < chipCount; i++) {
              const col = skinFx.chips[i % skinFx.chips.length];
              this.spark(nx + (Math.random() - 0.5) * 0.7, ny + 0.16, chipGeo, col, (Math.random() - 0.5) * 2.8, 1.6 + Math.random() * 2.1, 8, 0.32);
            }
          }
          break;
        }
        case 'alleyOop': {
          const ax = toX(e.x);
          const ay = toY(e.y);
          this.puff(ax, ay, 0.35, reducedMotionEnabled ? 4 : 7, 0xfff3b0, 2.1);
          this.goldenRise(ax, ay, 7, 3.2);
          break;
        }
        case 'snowballMount':
          this.puff(toX(e.x), toY(e.y), 0.3, reducedMotionEnabled ? 4 : 8, 0xf2f8ff, 2.2);
          break;
        case 'snowballBailout':
          this.puff(toX(e.x), toY(e.y), 0.35, reducedMotionEnabled ? 5 : 10, 0xe8f6ff, 2.8);
          this.goldenRise(toX(e.x), toY(e.y), 6, 2.8);
          break;
        case 'avalancheCrack':
          this.puff(toX(e.x), toY(e.y), 0.35, reducedMotionEnabled ? 6 : 12, 0xeef7ff, 3.0);
          this.shakeAmount = Math.max(this.shakeAmount, 0.32);
          break;
        case 'corniceCrack':
          this.puff(toX(e.x), toY(e.y) - 0.15, 0.25, reducedMotionEnabled ? 3 : 6, 0xdff2ff, 1.8);
          break;
        case 'corniceFall':
          this.puff(toX(e.x), toY(e.y) - 0.2, 0.3, reducedMotionEnabled ? 5 : 10, 0xe8f5ff, 2.6);
          this.shakeAmount = Math.max(this.shakeAmount, 0.2);
          break;
        case 'treeGroan':
          this.puff(toX(e.x), toY(e.y), 0.25, reducedMotionEnabled ? 3 : 5, 0xc89a66, 1.5);
          break;
        case 'treeFall':
          this.puff(toX(e.x), toY(e.y), 0.35, reducedMotionEnabled ? 6 : 12, 0xb87a42, 2.8);
          this.puff(toX(e.x), toY(e.y) + 0.2, 0.3, reducedMotionEnabled ? 4 : 8, 0xd9662c, 2.4);
          this.shakeAmount = Math.max(this.shakeAmount, 0.28);
          break;
        case 'snowballSmash': {
          const sx = toX(e.x);
          const sy = toY(e.y);
          const n = Math.round(7 + e.r * 0.32);
          this.puff(sx, sy, 0.3, n, 0xf4f9ff, 2.6);
          this.puff(sx, sy, 0.3, Math.round(n / 2), 0xbde8ff, 1.8);
          this.shakeAmount = Math.max(this.shakeAmount, 0.16);
          break;
        }
        case 'snowballBonk':
          this.puff(toX(e.x), toY(e.y), 0.3, 6, 0xf4f9ff, 1.9);
          break;
        case 'geyserRumble':
          this.puff(toX(e.x), toY(e.y) + 0.25, 0.2, 5, 0xdff8ff, 1.3);
          break;
        case 'geyserErupt': {
          const gx = toX(e.x);
          const gy = toY(e.y);
          this.puff(gx, gy + 0.5, 0.25, reducedMotionEnabled ? 5 : 10, 0xeefbff, 2.8);
          this.spark(gx, gy + 0.2, impactGeo, 0x7ef2ff, 0, 0.5, 0, 0.42, 0, 1, 1, 0.5);
          this.shakeAmount = Math.max(this.shakeAmount, 0.22);
          break;
        }
        case 'tetherSpawn': {
          const tx = toX(e.x);
          const ty = toY(e.y);
          const recipe = getPowerFxRecipe(this.powerFxId);
          const skinFx = this.tetherSkinId !== 'classic' ? TETHER_SKIN_FX[this.tetherSkinId] : null;
          const haloCol = skinFx ? skinFx.ring : recipe.nimbus.halo;
          this.spark(tx, ty, impactGeo, haloCol, 0, 0, 0, 0.34, 0, 1, 1, 0.5);
          if (skinFx) {
            this.puff(tx, ty, 0.35, reducedMotionEnabled ? 2 : 4, skinFx.puff, 1.6);
            const chipCount = reducedMotionEnabled ? 2 : 4;
            for (let i = 0; i < chipCount; i++) {
              const col = skinFx.chips[i % skinFx.chips.length];
              this.spark(tx + (Math.random() - 0.5) * 0.6, ty + 0.08, chipGeo, col, (Math.random() - 0.5) * 1.8, 1.0 + Math.random() * 1.5, 6, 0.34);
            }
          } else {
            this.goldenRise(tx, ty, 4, 2.0);
          }
          break;
        }
        case 'tetherLatch': {
          const tx = toX(e.x);
          const ty = toY(e.y);
          const recipe = getPowerFxRecipe(this.powerFxId);
          const skinFx = this.tetherSkinId !== 'classic' ? TETHER_SKIN_FX[this.tetherSkinId] : null;
          const haloCol = skinFx ? skinFx.ring : recipe.nimbus.halo;
          this.spark(tx, ty, impactGeo, haloCol, 0, 0, 0, 0.32, 0, 1.15, 1.15, 0.55);
          this.puff(tx, ty, 0.3, reducedMotionEnabled ? 3 : 5, skinFx ? skinFx.puff : 0xfff3b0, 1.8);
          const sparkCount = reducedMotionEnabled ? 2 : 5;
          for (let i = 0; i < sparkCount; i++) {
            const ang = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.4;
            const chipCol = skinFx
              ? skinFx.chips[i % skinFx.chips.length]
              : i % 2 === 0
                ? 0xfff5b8
                : haloCol;
            this.spark(
              tx,
              ty,
              chipGeo,
              chipCol,
              Math.cos(ang) * (2.6 + Math.random() * 2.2),
              Math.sin(ang) * (2.6 + Math.random() * 2.2),
              8,
              0.34,
              ang,
              0.42,
              0.42,
            );
          }
          break;
        }
        case 'tetherRelease': {
          const tx = toX(e.x);
          const ty = toY(e.y);
          const skinFx = this.tetherSkinId !== 'classic' ? TETHER_SKIN_FX[this.tetherSkinId] : null;
          if (skinFx) {
            this.puff(tx, ty, 0.3, reducedMotionEnabled ? 2 : 3, skinFx.puff, 1.4);
            const chipCount = reducedMotionEnabled ? 1 : 3;
            for (let i = 0; i < chipCount; i++) {
              const col = skinFx.chips[i % skinFx.chips.length];
              this.spark(tx + (Math.random() - 0.5) * 0.5, ty + 0.05, chipGeo, col, (Math.random() - 0.5) * 1.6, 1.2 + Math.random() * 1.4, 5, 0.32);
            }
          } else {
            this.goldenRise(tx, ty, 3, 2.2);
          }
          break;
        }
        case 'tetherSlingshot': {
          const sx = toX(e.x);
          const sy = toY(e.y);
          const recipe = getPowerFxRecipe(this.powerFxId);
          const skinFx = this.tetherSkinId !== 'classic' ? TETHER_SKIN_FX[this.tetherSkinId] : null;
          this.puff(sx, sy, 0.35, reducedMotionEnabled ? 4 : 8, skinFx ? skinFx.puff : recipe.nimbus.halo, 2.6);
          this.spark(sx, sy, impactGeo, skinFx ? skinFx.ring : recipe.nimbus.halo, 0, 0, 0, 0.4, 0, 1.25, 1.25, 0.55);
          if (skinFx) {
            const chipCount = reducedMotionEnabled ? 3 : 7;
            for (let i = 0; i < chipCount; i++) {
              const col = skinFx.chips[i % skinFx.chips.length];
              this.spark(sx + (Math.random() - 0.5) * 0.7, sy + 0.12, chipGeo, col, (Math.random() - 0.5) * 3.4, 2.2 + Math.random() * 2.4, 8, 0.42);
            }
          } else {
            this.goldenRise(sx, sy, 8, 3.4);
          }
          break;
        }
        case 'lavaSplash': {
          const lx = toX(e.x);
          const ly = toY(e.y);
          this.puff(lx, ly + 0.15, 0.3, reducedMotionEnabled ? 4 : 8, 0xff6a1a, 2.4);
          this.puff(lx, ly + 0.25, 0.25, reducedMotionEnabled ? 2 : 5, 0xffc845, 2.0);
          break;
        }
        case 'chomperSnap': {
          const cx = toX(e.x);
          const cy = toY(e.y);
          this.puff(cx, cy, 0.3, e.clogged ? 9 : 6, e.clogged ? 0x9a8f80 : 0x35b86c, 2.2);
          this.shakeAmount = Math.max(this.shakeAmount, e.clogged ? 0.2 : 0.14);
          break;
        }
        case 'bridgeCrack': {
          const bx = toX(e.x);
          const by = toY(e.y);
          this.puff(bx, by - 0.1, 0.2, 5, 0x6b6068, 1.4);
          break;
        }
        case 'bridgeCollapse': {
          const bx = toX(e.x);
          const by = toY(e.y);
          this.puff(bx, by - 0.2, 0.25, reducedMotionEnabled ? 5 : 10, 0x524952, 2.5);
          this.shakeAmount = Math.max(this.shakeAmount, 0.22);
          break;
        }
        case 'chronoSpawn': {
          const cx = toX(e.x);
          const cy = toY(e.y);
          this.spark(cx, cy, impactGeo, this.chronoTint ?? 0x62f0ff, 0, 0, 0, 0.42, 0, 1.45, 1.45, 0.58);
          this.puff(cx, cy, 0.3, reducedMotionEnabled ? 3 : 6, this.chronoTint ?? 0x8ef7ff, 1.8);
          break;
        }
        case 'chronoPop': {
          const cx = toX(e.x);
          const cy = toY(e.y);
          this.spark(cx, cy, impactGeo, e.bankedCount > 0 ? 0xffd24a : this.chronoTint ?? 0x7ef2ff, 0, 0, 0, 0.48, 0, 1.9, 1.9, 0.68);
          this.puff(cx, cy, 0.35, reducedMotionEnabled ? 4 : 9, e.bankedCount > 0 ? 0xffe478 : this.chronoTint ?? 0x7ef2ff, 2.6);
          if (e.bankedCount > 0) this.shakeAmount = Math.max(this.shakeAmount, 0.2);
          break;
        }
        case 'chronoBank': {
          const bx = toX(e.x);
          const by = toY(e.y);
          this.spark(bx, by, impactGeo, e.power === 'boulder' ? 0xff9436 : 0xffe066, 0, 0, 0, 0.32, 0, 0.95, 0.95, 0.62);
          this.puff(bx, by, 0.22, reducedMotionEnabled ? 2 : 5, 0xffd94a, 1.8);
          break;
        }
        case 'pendulumHit': {
          const px = toX(e.x);
          const py = toY(e.y);
          this.spark(px, py, impactGeo, 0xffd94a, 0, 0, 0, 0.42, 0, 1.4, 1.4, 0.65);
          this.puff(px, py, 0.32, reducedMotionEnabled ? 4 : 9, 0xf0be4a, 2.6);
          this.shakeAmount = Math.max(this.shakeAmount, 0.38);
          break;
        }
        case 'solarScorch': {
          const sx = toX(e.x);
          const sy = toY(e.y);
          this.spark(sx, sy, impactGeo, 0xfff2a6, 0, 0, 0, 0.45, 0, 1.5, 1.5, 0.72);
          this.puff(sx, sy, 0.3, reducedMotionEnabled ? 4 : 8, 0xffa828, 2.4);
          this.shakeAmount = Math.max(this.shakeAmount, 0.25);
          break;
        }
        case 'dustSurf': {
          const dx = toX(e.x);
          const dy = toY(e.y);
          this.puff(dx, dy, 0.35, reducedMotionEnabled ? 4 : 9, 0xf2c678, 2.8);
          this.spark(dx, dy, impactGeo, 0xffe066, 0, 0, 0, 0.4, 0, 1.35, 1.35, 0.56);
          break;
        }
        case 'dustFling': {
          const dx = toX(e.x);
          const dy = toY(e.y);
          this.puff(dx, dy, 0.35, reducedMotionEnabled ? 4 : 8, 0xd49254, 2.5);
          this.shakeAmount = Math.max(this.shakeAmount, 0.16);
          break;
        }
        case 'mushroomBounce': {
          const mx = toX(e.x);
          const my = toY(e.y);
          this.puff(mx, my, 0.3, reducedMotionEnabled ? 3 : 7, 0xffd26e, 2.2);
          this.spark(mx, my, impactGeo, 0xff7052, 0, 0, 0, 0.35, 0, 1.15, 1.15, 0.58);
          break;
        }
        case 'audacityBeat': {
          const ax = toX(e.x);
          const ay = toY(e.y);
          if (e.kind === 'auditorVoid') {
            // Juicy crimson ink splatter + expanding VOID shock ring + fluttering paperwork burst!
            this.spark(ax, ay + 0.1, impactGeo, 0xe6293b, 0, 0, 0, 0.52, 0, 2.2, 2.2, 0.72);
            this.puff(ax, ay + 0.2, 0.45, reducedMotionEnabled ? 5 : 10, 0xd92e3e, 2.6);
            const inkDrops = reducedMotionEnabled ? 6 : 14;
            for (let i = 0; i < inkDrops; i++) {
              const col = i % 3 === 0 ? 0x1a1c28 : i % 3 === 1 ? 0xc81d32 : 0xf03a4f;
              this.spark(
                ax + (Math.random() - 0.5) * 0.9,
                ay + 0.15 + Math.random() * 0.35,
                chipGeo,
                col,
                (Math.random() - 0.5) * 8.2,
                2.6 + Math.random() * 5.0,
                19,
                0.55 + Math.random() * 0.22,
                Math.random() * Math.PI,
                0.54,
                0.42,
                0.78,
              );
            }
            const sheets = reducedMotionEnabled ? 4 : 9;
            for (let i = 0; i < sheets; i++) {
              this.spark(
                ax + (Math.random() - 0.5) * 1.1,
                ay + 0.25 + Math.random() * 0.45,
                chipGeo,
                i % 2 === 0 ? 0xfffaf0 : 0xffe8b8,
                (Math.random() - 0.5) * 5.6,
                2.4 + Math.random() * 3.8,
                5.8,
                0.85 + Math.random() * 0.35,
                Math.random() * Math.PI,
                0.82,
                0.46,
                0.82,
              );
            }
            this.shakeAmount = Math.max(this.shakeAmount, 0.34);
          } else if (e.kind === 'auditorForm27B') {
            this.spark(ax, ay, impactGeo, 0xff3b30, 0, 0, 0, 0.48, 0, 2.0, 2.0, 0.74);
            this.puff(ax, ay + 0.1, 0.4, reducedMotionEnabled ? 4 : 8, 0xe63244, 2.2);
            const sheets = reducedMotionEnabled ? 5 : 10;
            for (let i = 0; i < sheets; i++) {
              this.spark(
                ax + (Math.random() - 0.5) * 1.0,
                ay + (Math.random() - 0.5) * 0.5,
                chipGeo,
                i % 3 === 0 ? 0xd92e3e : i % 3 === 1 ? 0xfffaf0 : 0xffbe3d,
                (Math.random() - 0.5) * 6.4,
                1.8 + Math.random() * 3.8,
                6.2,
                0.75 + Math.random() * 0.3,
                Math.random() * Math.PI,
                0.76,
                0.44,
                0.8,
              );
            }
            this.shakeAmount = Math.max(this.shakeAmount, 0.22);
          } else if (e.kind === 'finaleCaseClosed') {
            // Gleaming golden CASE CLOSED wax-seal sparkle burst beside the off-duty Auditor!
            this.spark(ax, ay + 1.4, impactGeo, 0xffe46b, 0, 0, 0, 0.62, 0, 2.6, 2.6, 0.85);
            this.goldenRise(ax, ay + 1.1, reducedMotionEnabled ? 5 : 14, 3.8);
            this.fireworkBurst(ax, ay + 1.5, [0xffe46b, 0xfff6c2, 0xffbe3d, 0xffffff, 0xe8485c], 20, 6.4);
            this.shakeAmount = Math.max(this.shakeAmount, 0.18);
          } else if (e.kind === 'finaleMoonSweat') {
            // Comic glossy cyan sweat-drop pop right beside the startled Crescent Moon!
            this.spark(ax, ay, impactGeo, 0x72e4ff, 0, 0, 0, 0.48, 0, 1.8, 1.8, 0.72);
            const drops = reducedMotionEnabled ? 4 : 9;
            for (let i = 0; i < drops; i++) {
              this.spark(
                ax + (Math.random() - 0.5) * 0.9,
                ay + (Math.random() - 0.5) * 0.5,
                chipGeo,
                i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x6ce0ff : 0xbcf2ff,
                (Math.random() - 0.5) * 5.2,
                2.2 + Math.random() * 3.2,
                11,
                0.55 + Math.random() * 0.22,
                Math.random() * Math.PI,
                0.52,
                0.68,
                0.76,
              );
            }
          } else if (e.kind === 'finaleStarShower') {
            this.spark(ax, ay, impactGeo, 0xffe46b, 0, 0, 0, 0.65, 0, 2.5, 2.5, 0.78);
            this.goldenRise(ax, ay - 0.5, reducedMotionEnabled ? 5 : 16, 4.2);
            this.fireworkBurst(ax, ay + 0.8, [0xffe066, 0xfff8cc, 0xff9f40, 0x7eff96, 0xffffff], 24, 8.2);
            if (!reducedMotionEnabled && this.quality !== 'low') {
              this.fireworkQueue.push(
                { delay: 0.32, x: ax - 3.2, y: ay + 1.5, palette: [0xffe066, 0xff8fb8, 0x72f0ff, 0xffffff], count: 20 },
                { delay: 0.68, x: ax + 3.4, y: ay + 1.8, palette: [0x5ef2a8, 0xffe46b, 0xffa6c9, 0xffffff], count: 20 },
              );
            }
          } else if (e.kind === 'finaleMoonRise') {
            this.spark(ax, ay, impactGeo, 0xbfd8ff, 0, 0, 0, 0.85, 0, 3.2, 3.2, 0.75);
            this.fireworkBurst(ax, ay, [0xdbeaff, 0xffe46b, 0x72f0ff, 0xffffff], 26, 8.6);
            if (!reducedMotionEnabled && this.quality !== 'low') {
              this.fireworkQueue.push(
                { delay: 0.45, x: ax - 5.4, y: ay - 0.6, palette: [0xffe066, 0xff6b9d, 0xffffff, 0x72f0ff], count: 22 },
                { delay: 0.95, x: ax + 2.2, y: ay + 1.2, palette: [0x7eff96, 0xffe46b, 0xdbeaff, 0xffffff], count: 24 },
                { delay: 1.55, x: ax - 2.4, y: ay + 1.6, palette: [0xffe066, 0xfff8cc, 0xff8fb8, 0x72f0ff, 0xffffff], count: 28 },
              );
            }
          }
          break;
        }
        case 'powderLand': {
          const px = toX(e.x);
          const py = toY(e.y);
          this.puff(px, py, 0.38, reducedMotionEnabled ? 5 : 12, 0xf4fbff, 2.6);
          break;
        }
        case 'resortBeat': {
          const bx = toX(e.x);
          const by = toY(e.y);
          switch (e.kind) {
            case 'sledMount':
            case 'chairMount':
              this.puff(bx, by - 0.1, 0.25, reducedMotionEnabled ? 3 : 6, 0xe8f7ff, 1.8);
              break;
            case 'ravineLaunch':
              this.puff(bx - 0.25, by - 0.15, 0.3, reducedMotionEnabled ? 4 : 9, 0xdcf4ff, 2.4);
              break;
            case 'hutSmash': {
              // Slapstick cabin-swallow: dark chimney soot + warm honey lantern sparks + wood shingles!
              this.puff(bx, by + 0.35, 0.45, reducedMotionEnabled ? 5 : 11, 0x3f434e, 2.6);
              this.puff(bx, by + 0.25, 0.42, reducedMotionEnabled ? 4 : 8, 0xf2f8ff, 2.4);
              const n = reducedMotionEnabled ? 4 : 10;
              for (let i = 0; i < n; i++) {
                this.spark(
                  bx + (Math.random() - 0.5) * 1.1,
                  by + 0.2 + Math.random() * 0.5,
                  chipGeo,
                  i % 3 === 0 ? 0xffb634 : i % 3 === 1 ? 0xe63344 : 0x8f5532,
                  (Math.random() - 0.5) * 7.5,
                  3.2 + Math.random() * 4.5,
                  14,
                  0.65 + Math.random() * 0.3,
                  Math.random() * Math.PI,
                  0.72,
                  0.45,
                );
              }
              this.shakeAmount = Math.max(this.shakeAmount, 0.42);
              break;
            }
            case 'ballCrack':
              this.puff(bx, by + 0.2, 0.4, reducedMotionEnabled ? 5 : 10, 0xd8f6ff, 2.8);
              this.spark(bx, by + 0.1, impactGeo, 0x7ce2ff, 0, 0, 0, 0.32, 0, 1.35, 1.35, 0.65);
              break;
            case 'floeBreak':
            case 'riverBreak': {
              // Tall icy splash column + flying turquoise shards.
              this.puff(bx, by + 0.15, 0.42, reducedMotionEnabled ? 5 : 11, 0xc9f1ff, 2.8);
              const drops = reducedMotionEnabled ? 4 : 10;
              for (let i = 0; i < drops; i++) {
                this.spark(
                  bx + (Math.random() - 0.5) * 1.2,
                  by + 0.1,
                  chipGeo,
                  i % 2 ? 0xffffff : 0x55caf2,
                  (Math.random() - 0.5) * 5.6,
                  4.5 + Math.random() * 4.8,
                  16,
                  0.58 + Math.random() * 0.25,
                  Math.random() * Math.PI,
                  0.58,
                  0.48,
                );
              }
              this.shakeAmount = Math.max(this.shakeAmount, 0.34);
              break;
            }
            case 'chairSnap': {
              this.spark(bx, by, impactGeo, 0xffea70, 0, 0, 0, 0.36, 0, 1.65, 1.65, 0.9);
              this.fireworkBurst(bx, by, [0xffe066, 0xff8235, 0xe63344, 0xffffff], 14, 8.2);
              this.shakeAmount = Math.max(this.shakeAmount, 0.55);
              break;
            }
            case 'chairSave':
              this.fireworkBurst(bx, by, [0xffd84d, 0xffffff, 0x8ef0ff], 10, 6.2);
              break;
            case 'flipLaunch':
              this.puff(bx, by - 0.1, 0.3, reducedMotionEnabled ? 4 : 9, 0xbef2ff, 2.6);
              break;
            case 'flipStomp':
              this.puff(bx, by, 0.45, reducedMotionEnabled ? 6 : 14, 0xf6fdff, 3.1);
              this.fireworkBurst(bx, by + 0.35, [0xffb634, 0xe63344, 0x16cbb7, 0xffffff], 16, 7.6);
              this.shakeAmount = Math.max(this.shakeAmount, 0.3);
              break;
            case 'flipFlub':
              this.puff(bx, by + 0.1, 0.45, reducedMotionEnabled ? 5 : 12, 0xf0f9ff, 2.8);
              break;
            case 'avalancheStart':
              this.puff(bx, by + 0.5, 0.85, reducedMotionEnabled ? 6 : 15, 0xf4fbff, 3.6);
              this.shakeAmount = Math.max(this.shakeAmount, 0.5);
              break;
            case 'bridgeLaunch':
              this.fireworkBurst(bx, by - 0.15, [0x8f5532, 0xc28a52, 0xf2fbff, 0x38c6e8], 10, 6.8);
              this.shakeAmount = Math.max(this.shakeAmount, 0.32);
              break;
            case 'finishGate': {
              // Twin race-palette confetti cannons shooting up from both gate finials!
              const palette = [0xe63344, 0xffb634, 0x38c6e8, 0xffffff];
              const perSide = reducedMotionEnabled ? 10 : 20;
              for (const side of [-1, 1] as const) {
                const px = bx + side * 2.55;
                const py = by + 4.9;
                this.spark(px, py, impactGeo, 0xffe470, 0, 0, 0, 0.36, 0, 1.35, 1.35, 1.15);
                for (let i = 0; i < perSide; i++) {
                  const col = palette[i % palette.length];
                  this.spark(
                    px + (Math.random() - 0.5) * 0.5,
                    py + (Math.random() - 0.5) * 0.3,
                    chipGeo,
                    col,
                    side * (1.2 + Math.random() * 4.2) + (Math.random() - 0.5) * 3.4,
                    4.8 + Math.random() * 4.8,
                    7.2,
                    1.15 + Math.random() * 0.45,
                    Math.random() * Math.PI,
                    1.15,
                    0.68,
                    1.2,
                  );
                }
              }
              this.puff(bx, by + 0.5, 0.5, reducedMotionEnabled ? 5 : 10, 0xf6ffff, 2.8);
              break;
            }
          }
          break;
        }
      }
    }
  }

  /** Radial celebratory firework/confetti chip burst reusing pooled chipGeo. */
  private fireworkBurst(x: number, y: number, palette: readonly number[], fullCount: number, spreadX = 6.5) {
    const count = reducedMotionEnabled ? Math.max(1, Math.ceil(fullCount / 2)) : fullCount;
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
      this.puff(x, ground + 0.25, 0.2, reducedMotionEnabled ? 3 : 6, 0xf2f8ff, 1.7);
      return;
    }
    const colors = profile.ambient.foliageBurstColors;
    const n = reducedMotionEnabled ? 4 : 9;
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
    const skin = this.boulderSkinId;
    if (skin !== 'classic' && !reducedMotionEnabled && this.quality !== 'low') {
      this.trailClock += dt;
      if (this.trailClock >= 0.065) {
        this.trailClock = 0;
        for (const hazard of sim.hazards) {
          if (hazard.kind !== 'boulder' || hazard.removed) continue;
          const rock = hazard as RollingBoulder;
          if (!rock.godMade || rock.body.speed < 1.3) continue;
          const { x, y } = rock.body.position;
          const shade = BOULDER_SKIN_FX[skin].chips;
          const color = shade[Math.floor(Math.random() * shade.length)];
          const crumb = skin === 'cheese';
          const hot = skin === 'meteor';
          this.spark(toX(x), toY(y), crumb ? puffGeo : impactGeo, color,
            (Math.random() - 0.5) * 2.4, hot ? 2.8 : 0.8, crumb ? 8 : 0,
            hot ? 0.44 : 0.28, Math.random() * 3, crumb ? 0.35 : 0.18, hot ? 0.54 : 0.18);
        }
      }
    }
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
        if (rd.kind === 'toasted' && !reducedMotionEnabled && Math.random() < 0.55) {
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
    if (this.quality !== 'low' && !reducedMotionEnabled && sim.won && sim.now < this.flagSparklerUntil) {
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
    if (!reducedMotionEnabled && w.strength > 0.02 && (w.phase === 'telegraph' || w.phase === 'blow')) {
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
      const gap = reducedMotionEnabled ? 0.2 : 0.07;
      if (this.heelT >= gap) {
        this.heelT = 0;
        const groundY = toY(sim.terrain.heightAt(g.x));
        const heelX = toX(g.x) - g.facing * 0.28;
        this.puff(heelX, groundY + 0.08, 0.1, reducedMotionEnabled ? 1 : 2, 0xffd76a, 0.75);
      }
    } else {
      this.heelT = 0;
    }
    if (g.isSurfing(sim.now)) {
      this.surfT += dt;
      const gap = reducedMotionEnabled ? 0.18 : 0.09;
      if (this.surfT >= gap) {
        this.surfT = 0;
        const groundY = toY(sim.terrain.heightAt(g.x));
        const bootX = toX(g.x) - g.facing * 0.32;
        this.puff(bootX, groundY + 0.08, 0.15, reducedMotionEnabled ? 1 : 2, 0xe4f7ff, 0.95);
      }
    } else {
      this.surfT = 0;
    }
    if (g.alive && g.hypedUntil > sim.now) {
      this.hypeT += dt;
      if (this.hypeT >= 0.14) {
        this.hypeT = 0;
        this.goldenRise(toX(g.x) + (Math.random() - 0.5) * 0.35, toY(g.y) - 0.45, reducedMotionEnabled ? 1 : 2, 1.6);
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
      !reducedMotionEnabled &&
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
      !reducedMotionEnabled &&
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

    // Peak-tension Halo Tether crackle sparks along the taut beam (~10 Hz, off on low / reducedMotion).
    if (this.quality !== 'low' && !reducedMotionEnabled && sim.powers.tethers.length > 0) {
      let peakAnchor: (typeof sim.powers.tethers)[number] | null = null;
      for (const a of sim.powers.tethers) {
        if (a.phase !== 'latched' || !a.targetBody) continue;
        const len = Math.hypot(a.targetBody.position.x - a.x, a.targetBody.position.y - a.y);
        const rest = Math.max(20, a.restLen);
        const tension = THREE.MathUtils.clamp((len - rest * 0.85) / (rest * 0.4), 0, 1);
        if (tension > 0.72) {
          peakAnchor = a;
          break;
        }
      }
      if (peakAnchor && peakAnchor.targetBody) {
        this.tetherCrackleT += dt;
        if (this.tetherCrackleT >= 0.1) {
          this.tetherCrackleT = 0;
          const u = 0.25 + Math.random() * 0.5;
          const sx = THREE.MathUtils.lerp(toX(peakAnchor.x), toX(peakAnchor.targetBody.position.x), u);
          const sy = THREE.MathUtils.lerp(toY(peakAnchor.y), toY(peakAnchor.targetBody.position.y), u);
          const skinFx = this.tetherSkinId !== 'classic' ? TETHER_SKIN_FX[this.tetherSkinId] : null;
          const classicSparkles = getPowerFxRecipe(this.powerFxId).sparkles;
          const crackleCol = skinFx
            ? skinFx.chips[Math.floor(Math.random() * skinFx.chips.length) % skinFx.chips.length]
            : classicSparkles[Math.floor(Math.random() * classicSparkles.length) % classicSparkles.length] ?? 0xffe066;
          this.spark(
            sx,
            sy,
            chipGeo,
            crackleCol,
            (Math.random() - 0.5) * 4.2,
            (Math.random() - 0.5) * 4.2,
            6,
            0.22,
            Math.random() * Math.PI,
            0.34,
            0.34,
            0.4,
          );
        }
      } else {
        this.tetherCrackleT = 0;
      }
    } else {
      this.tetherCrackleT = 0;
    }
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
