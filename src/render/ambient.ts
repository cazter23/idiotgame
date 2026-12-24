import * as THREE from 'three';
import type { LevelVisualTheme } from '../sim/level';
import type { Sim, WindState } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { BiomeMap } from './biomes';
import { fromX, toX, toY } from './coords';
import { toonRamp } from './materials';
import { getTheme } from './themes';

type QualityLevel = 'low' | 'medium' | 'high';

const PARTICLE_COUNT = 110;
const MAX_BUTTERFLIES = 8;
const BIRD_COUNT = 4;
const SMOKE_COUNT = 6;

const _driftMeadow = new THREE.Color();
const _driftAlpine = new THREE.Color();
const _driftRidge = new THREE.Color();
const BIRD_BASE = new THREE.Color(0x303b52);
const BUTTERFLY_PALETTE = [0xfff3b0, 0x9ce2ff, 0xffb48a] as const;

const ambientByScene = new WeakMap<THREE.Scene, AmbientLife>();

/** Forward WorldView quality preset changes to the AmbientLife registered on the same scene. */
export function setAmbientQualityForScene(scene: THREE.Scene, q: QualityLevel) {
  ambientByScene.get(scene)?.setQuality(q);
}

function softCircleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient?.(size / 2, size / 2, 1, size / 2, size / 2, size / 2) as
    | CanvasGradient
    | undefined;
  if (!g || typeof g.addColorStop !== 'function') return null;
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ButterflyData {
  color: THREE.Color;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
}

interface BirdData {
  scale: number;
  offsetX: number;
  baseYOffset: number;
  z: number;
  speed: number;
  phase: number;
}

// Reusable scratch transforms (zero per-frame allocations).
const _zero = new THREE.Vector3(0, 0, 0);
const _one = new THREE.Vector3(1, 1, 1);
const _flipX = new THREE.Vector3(-1, 1, 1);
const _identQuat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _parentMat = new THREE.Matrix4();
const _wingMat = new THREE.Matrix4();
const _outMat = new THREE.Matrix4();

/**
 * Lightweight living-world ambience: biome-adaptive pollen/wisps/spindrift,
 * instanced meadow butterflies, distant gliding valley birds, and rising base-camp smoke
 * (at most 4 draw calls total on high/medium, 0 on low).
 */
export class AmbientLife {
  private group = new THREE.Group();
  private driftGeo: THREE.BufferGeometry;
  private driftPos = new THREE.BufferAttribute(new Float32Array(PARTICLE_COUNT * 3), 3);
  private driftTex = softCircleTexture();
  private driftMat: THREE.PointsMaterial;
  private driftPoints: THREE.Points;
  private driftPhase = 0;

  private wingGeo: THREE.ShapeGeometry;
  private butterflyMat: THREE.MeshToonMaterial;
  private butterflyMesh: THREE.InstancedMesh;
  private butterflies: ButterflyData[] = [];

  private birdWingGeo: THREE.BufferGeometry;
  private birdMat = new THREE.MeshBasicMaterial({ color: BIRD_BASE.getHex(), side: THREE.DoubleSide });
  private birdMesh: THREE.InstancedMesh;
  private birds: BirdData[] = [];

  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshToonMaterial;
  private smokeMesh: THREE.InstancedMesh;
  private smokeOrigin = new THREE.Vector3();

  private quality: QualityLevel = 'high';
  private levelId = '';
  private biomes: BiomeMap;
  private theme: LevelVisualTheme = 'sunny';
  private windDrift = 0;

  constructor(scene: THREE.Scene, sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes), build = true) {
    this.biomes = biomes;
    this.theme = sim.level.visualTheme ?? 'sunny';

    // 1) Single-draw-call biome-adaptive ambient particles wrapped in camera space.
    this.driftMat = new THREE.PointsMaterial({
      size: 0.19,
      ...(this.driftTex ? { map: this.driftTex } : {}),
      alphaTest: 0.04,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      color: getTheme(this.theme).ambient.driftMeadowColor,
    });
    this.driftGeo = new THREE.BufferGeometry();
    this.driftGeo.setAttribute('position', this.driftPos);
    this.driftPoints = new THREE.Points(this.driftGeo, this.driftMat);
    this.driftPoints.frustumCulled = false;
    this.group.add(this.driftPoints);

    // 2) Instanced meadow butterflies (1 draw call + 1 shared toon material with per-instance colours).
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.11, 0.13, 0.16, 0.02);
    wingShape.quadraticCurveTo(0.12, -0.09, 0, -0.02);
    this.wingGeo = new THREE.ShapeGeometry(wingShape);
    this.butterflyMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: toonRamp,
      side: THREE.DoubleSide,
    });
    this.butterflyMesh = new THREE.InstancedMesh(this.wingGeo, this.butterflyMat, MAX_BUTTERFLIES * 2);
    this.butterflyMesh.frustumCulled = false;
    this.butterflyMesh.castShadow = false;
    this.butterflyMesh.receiveShadow = false;
    // Prime instanceColor buffer upfront so WebGL compiles with USE_INSTANCING_COLOR from frame 1.
    const initCol = new THREE.Color(BUTTERFLY_PALETTE[0]);
    for (let i = 0; i < MAX_BUTTERFLIES * 2; i++) this.butterflyMesh.setColorAt(i, initCol);
    this.butterflyMesh.count = 0;
    this.butterflyMesh.visible = false;
    this.group.add(this.butterflyMesh);

    // 3) Instanced distant gliding mountain birds high in the valley/alpine sky (1 draw call).
    this.birdWingGeo = new THREE.BufferGeometry();
    this.birdWingGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 1.15, 0.18, 0.15, 0.55, -0.1, -0.22], 3),
    );
    this.birdWingGeo.computeVertexNormals();
    this.birdMesh = new THREE.InstancedMesh(this.birdWingGeo, this.birdMat, BIRD_COUNT * 2);
    this.birdMesh.frustumCulled = false;
    this.birdMesh.castShadow = false;
    this.birdMesh.receiveShadow = false;
    this.group.add(this.birdMesh);
    for (let i = 0; i < BIRD_COUNT; i++) {
      this.birds.push({
        scale: 0.85 + (i % 3) * 0.22,
        offsetX: i * 16,
        baseYOffset: 7.5 + (i % 3) * 2.4,
        z: -85 - i * 5.0,
        speed: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.5),
        phase: i * 1.9,
      });
    }

    // 4) Instanced rising base-camp campfire smoke with shared 3-step toon ramp (1 draw call).
    this.smokeGeo = new THREE.SphereGeometry(0.18, 7, 5);
    this.smokeMat = new THREE.MeshToonMaterial({
      color: 0xeaf0f5,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(this.smokeGeo, this.smokeMat, SMOKE_COUNT);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.castShadow = false;
    this.smokeMesh.receiveShadow = false;
    this.group.add(this.smokeMesh);

    if (build) this.placeForLevel(sim, biomes);
    scene.add(this.group);
    this.group.name = 'ambientLife';
    ambientByScene.set(scene, this);
  }

  /** Scale ambient ambience by quality preset (hidden on low, trimmed on medium, full on high). */
  setQuality(q: QualityLevel) {
    this.quality = q;
    this.group.visible = q !== 'low';
    const particleCount = q === 'medium' ? Math.floor(PARTICLE_COUNT / 2) : PARTICLE_COUNT;
    this.driftGeo.setDrawRange(0, particleCount);
  }

  /** Reposition butterflies and base-camp smoke only when switching to a different mountain. */
  setSim(sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes)) {
    if (sim.level.id === this.levelId) return;
    this.placeForLevel(sim, biomes);
  }

  private placeForLevel(sim: Sim, biomes: BiomeMap) {
    this.levelId = sim.level.id;
    this.biomes = biomes;
    this.theme = sim.level.visualTheme ?? 'sunny';
    this.windDrift = 0;
    this.butterflies = [];

    // Meadow cartoon butterflies spaced across the meadow biome, skipping ponds, chasms, and polar glaciers.
    const zPattern = [-1.9, -2.6, -1.7, -3.1, -2.2, -2.8];
    const gaps = [...sim.level.ponds, ...sim.level.chasms];
    const meadowStart = sim.level.start.x + 240;
    const meadowEnd = Math.min(sim.level.summitX - 150, biomes.alpineX - 240);
    const span = meadowEnd - meadowStart;
    const count = !getTheme(this.theme).ambient.hasButterflies
      ? 0
      : span > 200
        ? Math.max(2, Math.min(MAX_BUTTERFLIES, Math.round(span / 320)))
        : 0;
    let idx = 0;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const sx = meadowStart + span * t;
      if (gaps.some((g) => sx > g.x1 - 50 && sx < g.x2 + 50)) continue;
      const z = zPattern[idx % zPattern.length];
      const baseX = toX(sx);
      const baseY = toY(sim.terrain.heightAt(sx)) + 0.95 + (idx % 3) * 0.25;
      this.butterflies.push({
        color: new THREE.Color(BUTTERFLY_PALETTE[idx % BUTTERFLY_PALETTE.length]),
        baseX,
        baseY,
        baseZ: z,
        phase: idx * 1.37,
      });
      idx++;
    }

    const fireX = sim.level.start.x - 85;
    this.smokeOrigin.set(toX(fireX), toY(sim.terrain.heightAt(fireX)) + 0.72, -2.1);
  }

  applyAtmosphere(a: Atmosphere) {
    this.birdMat.color.copy(BIRD_BASE).lerp(a.fog, 0.42 + 0.25 * a.climb);
  }

  update(center: THREE.Vector3, dt: number, t: number, wind?: WindState) {
    if (this.quality === 'low') return;

    const sx = fromX(center.x);
    const { alpine, ridge } = this.biomes.blendAt(sx);
    const amb = getTheme(this.theme).ambient;
    const flutterLeaf = amb.particleKind === 'autumn-leaves';

    // Biome-adaptive particle drift colour, size, and velocity.
    if (amb.particleKind === 'snow-motes') {
      this.driftMat.color.setHex(amb.driftRidgeColor);
    } else {
      _driftMeadow.setHex(amb.driftMeadowColor);
      _driftAlpine.setHex(amb.driftAlpineColor);
      _driftRidge.setHex(amb.driftRidgeColor);
      this.driftMat.color.copy(_driftMeadow).lerp(_driftAlpine, alpine).lerp(_driftRidge, ridge);
    }
    this.driftMat.size = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.19, 0.16, alpine), 0.22, ridge);
    this.driftMat.opacity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.68, 0.58, alpine), 0.78, ridge);
    const windStrength = wind && wind.strength > 0.1 ? wind.strength : 0;
    const windDir = wind?.dir ?? -1;
    if (windStrength > 0) this.windDrift += dt * windStrength * windDir * 12;
    // Stretch the particle field horizontally during crosswind gusts so ridge spindrift reads as racing streaks.
    this.driftPoints.scale.set(1 + windStrength * 0.5, 1 - windStrength * 0.12, 1);
    const windSpeedX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.55, -3.2, alpine), -7.6, ridge);
    const windSpeedY = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.28, -0.35, alpine), -1.1, ridge);
    this.driftPhase += dt;

    this.driftPoints.position.copy(center);
    const wrap = THREE.MathUtils.euclideanModulo;
    const activeParticles = this.quality === 'medium' ? Math.floor(PARTICLE_COUNT / 2) : PARTICLE_COUNT;
    for (let i = 0; i < activeParticles; i++) {
      const speedMul = 0.7 + (i % 7) * 0.12;
      const flutterX = flutterLeaf ? Math.sin(t * 3.1 + i * 1.7) * 0.55 : Math.sin(t + i) * 0.35;
      const flutterY = flutterLeaf ? Math.cos(t * 4.3 + i * 2.1) * 0.42 : Math.cos(t * 1.1 + i) * 0.3;
      const x =
        wrap(
          i * 4.71 -
            center.x +
            this.driftPhase * windSpeedX * speedMul +
            this.windDrift * (0.22 + ridge * 0.95) * speedMul +
            flutterX,
          38,
        ) - 19;
      const y =
        wrap(i * 3.13 - center.y + this.driftPhase * windSpeedY * speedMul + flutterY, 14) - 6.5;
      const z = ridge > 0.4 ? -1.5 + ((i * 19) % 31) * 0.1 : -2.6 + ((i * 13) % 42) * 0.1;
      this.driftPos.setXYZ(i, x, y, z);
    }
    this.driftPos.needsUpdate = true;

    // Meadow butterflies fluttering in figure-8s (packed into 1 InstancedMesh draw call).
    let wingSlot = 0;
    for (const b of this.butterflies) {
      if (Math.abs(b.baseX - center.x) >= 18) continue;
      const p = t * 1.45 + b.phase;
      _pos.set(
        b.baseX + Math.sin(p) * 0.65,
        b.baseY + Math.sin(p * 2) * 0.24,
        b.baseZ + Math.cos(p) * 0.28,
      );
      _euler.set(0, Math.cos(p) > 0 ? 0.25 : Math.PI - 0.25, 0);
      _quat.setFromEuler(_euler);
      _parentMat.compose(_pos, _quat, _one);

      const flap = Math.sin(t * 18 + b.phase) * 0.95;

      // Left wing (flipped across Y, flapping opposite)
      _euler.set(0, Math.PI, -flap);
      _quat.setFromEuler(_euler);
      _wingMat.compose(_zero, _quat, _one);
      _outMat.multiplyMatrices(_parentMat, _wingMat);
      this.butterflyMesh.setMatrixAt(wingSlot, _outMat);
      this.butterflyMesh.setColorAt(wingSlot, b.color);

      // Right wing
      _euler.set(0, 0, flap);
      _quat.setFromEuler(_euler);
      _wingMat.compose(_zero, _quat, _one);
      _outMat.multiplyMatrices(_parentMat, _wingMat);
      this.butterflyMesh.setMatrixAt(wingSlot + 1, _outMat);
      this.butterflyMesh.setColorAt(wingSlot + 1, b.color);

      wingSlot += 2;
    }
    this.butterflyMesh.count = wingSlot;
    this.butterflyMesh.visible = wingSlot > 0;
    if (wingSlot > 0) {
      this.butterflyMesh.instanceMatrix.needsUpdate = true;
      if (this.butterflyMesh.instanceColor) this.butterflyMesh.instanceColor.needsUpdate = true;
    }

    // Distant mountain birds gliding across the valley sky (1 InstancedMesh draw call).
    const showBirds = ridge < 0.85;
    this.birdMesh.visible = showBirds;
    if (showBirds) {
      const activeBirds = this.quality === 'medium' ? Math.ceil(this.birds.length / 2) : this.birds.length;
      for (let i = 0; i < activeBirds; i++) {
        const b = this.birds[i];
        const bx = center.x + wrap(b.offsetX + t * b.speed - center.x, 120) - 60;
        const by = center.y + b.baseYOffset + Math.sin(t * 0.6 + b.phase) * 1.2;
        _pos.set(bx, by, b.z);
        _euler.set(0, b.speed > 0 ? 0 : Math.PI, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(b.scale);
        _parentMat.compose(_pos, _quat, _scale);

        const flap = Math.sin(t * 5.2 + b.phase) * 0.42;

        // Left wing (mirrored along X)
        _euler.set(0, 0, -flap);
        _quat.setFromEuler(_euler);
        _wingMat.compose(_zero, _quat, _flipX);
        _outMat.multiplyMatrices(_parentMat, _wingMat);
        this.birdMesh.setMatrixAt(i * 2, _outMat);

        // Right wing
        _euler.set(0, 0, flap);
        _quat.setFromEuler(_euler);
        _wingMat.compose(_zero, _quat, _one);
        _outMat.multiplyMatrices(_parentMat, _wingMat);
        this.birdMesh.setMatrixAt(i * 2 + 1, _outMat);
      }
      this.birdMesh.count = activeBirds * 2;
      this.birdMesh.instanceMatrix.needsUpdate = true;
    }

    // Campfire smoke rising gently from base camp (1 InstancedMesh draw call).
    const nearCamp = Math.abs(center.x - this.smokeOrigin.x) < 26;
    this.smokeMesh.visible = nearCamp;
    if (nearCamp) {
      for (let i = 0; i < SMOKE_COUNT; i++) {
        const u = (t * 0.34 + i / SMOKE_COUNT) % 1;
        _pos.set(
          this.smokeOrigin.x + Math.sin(u * 5 + i) * 0.14 + u * 0.32,
          this.smokeOrigin.y + u * 2.35,
          this.smokeOrigin.z + Math.cos(u * 4 + i) * 0.08,
        );
        _scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (0.55 + u * 1.15)));
        _outMat.compose(_pos, _identQuat, _scale);
        this.smokeMesh.setMatrixAt(i, _outMat);
      }
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.driftGeo.dispose();
    this.driftMat.dispose();
    this.driftTex?.dispose();
    this.wingGeo.dispose();
    this.butterflyMat.dispose();
    this.butterflyMesh.dispose();
    this.birdWingGeo.dispose();
    this.birdMat.dispose();
    this.birdMesh.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.smokeMesh.dispose();
    this.group.removeFromParent();
  }
}
