import * as THREE from 'three';
import { getLevel, type CustomLookDef, type CustomWeatherKind, type LevelDef, type LevelVisualTheme } from '../sim/level';
import type { Sim, WindState } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { BiomeMap } from './biomes';
import { fromX, toX, toY } from './coords';
import { toonRamp } from './materials';
import { resolveTheme } from './themes';
import { vignetteClearZones } from './vignettes';

type QualityLevel = 'low' | 'medium' | 'high';

const PARTICLE_COUNT = 110;
const MAX_BUTTERFLIES = 8;
const MAX_FIREFLIES = 10;
const BIRD_COUNT = 4;
const SMOKE_COUNT = 6;
const MAX_ICE_SPARKLES = 18;
const FUMAROLE_VENTS = 6;
const FUMAROLE_PUFFS_PER_VENT = 3;
const FUMAROLE_INSTANCES = FUMAROLE_VENTS * FUMAROLE_PUFFS_PER_VENT;

const _driftMeadow = new THREE.Color();
const _driftAlpine = new THREE.Color();
const _driftRidge = new THREE.Color();
const BIRD_BASE = new THREE.Color(0x303b52);
const BUTTERFLY_PALETTE = [0xfff3b0, 0x9ce2ff, 0xffb48a] as const;
const FIREFLY_PALETTE = [0xffe96a, 0xc8ff6e] as const;

const ambientByScene = new WeakMap<THREE.Scene, AmbientLife>();

/** Forward WorldView quality preset changes to the AmbientLife registered on the same scene. */
export function setAmbientQualityForScene(scene: THREE.Scene, q: QualityLevel) {
  ambientByScene.get(scene)?.setQuality(q);
}

/** Forward reducedMotion changes to the AmbientLife registered on the same scene. */
export function setAmbientReducedMotionForScene(scene: THREE.Scene, rm: boolean) {
  ambientByScene.get(scene)?.setReducedMotion(rm);
}

function particleTextureFor(
  kind: Exclude<CustomWeatherKind, 'none'>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  if (kind === 'petals' || kind === 'autumn-leaves') {
    // Crisp tilted leaf/petal diamond silhouette so fluttering leaves read as foliage, not fuzzy dots.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.quadraticCurveTo(28, 12, 16, 30);
    ctx.quadraticCurveTo(4, 12, 16, 2);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'embers') {
    // Bright hot diamond spark with soft outer ember halo.
    const g = ctx.createRadialGradient?.(16, 16, 1, 16, 16, 15) as CanvasGradient | undefined;
    if (g && typeof g.addColorStop === 'function') {
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,235,200,0.9)');
      g.addColorStop(1, 'rgba(255,180,100,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(16, 4);
    ctx.lineTo(22, 16);
    ctx.lineTo(16, 28);
    ctx.lineTo(10, 16);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'sand-motes') {
    // Wind-streaked horizontal desert sand grain.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(16, 16, 13, 5, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'rain') {
    // Slanted crisp raindrop streak.
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(21, 3);
    ctx.lineTo(11, 29);
    ctx.stroke();
  } else if (kind === 'confetti') {
    // Tilted festive confetti rectangle.
    ctx.save();
    ctx.translate(16, 16);
    ctx.rotate(0.45);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-9, -5, 18, 10);
    ctx.restore();
  } else if (kind === 'ash') {
    // Irregular drifting ash flake.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(16, 6);
    ctx.lineTo(25, 13);
    ctx.lineTo(21, 25);
    ctx.lineTo(9, 23);
    ctx.lineTo(7, 12);
    ctx.closePath();
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient?.(size / 2, size / 2, 1, size / 2, size / 2, size / 2) as
      | CanvasGradient
      | undefined;
    if (!g || typeof g.addColorStop !== 'function') return null;
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const cachedParticleTex = new Map<string, THREE.CanvasTexture | null>();
function getParticleTexture(kind: CustomWeatherKind) {
  if (kind === 'none') return null;
  if (!cachedParticleTex.has(kind)) cachedParticleTex.set(kind, particleTextureFor(kind));
  return cachedParticleTex.get(kind) ?? null;
}

interface ButterflyData {
  color: THREE.Color;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
}

interface FireflyData {
  color: THREE.Color;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
}

interface IceSparkleData {
  x: number;
  y: number;
  z: number;
  phase: number;
  size: number;
}

interface FumaroleData {
  x: number;
  y: number;
  z: number;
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
const _sparkCol = new THREE.Color();

function makeStarGlintGeo(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const outer = 0.14;
  const inner = 0.032;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? outer : inner;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

/**
 * Lightweight living-world ambience: biome-adaptive pollen/wisps/spindrift/embers,
 * instanced meadow butterflies or tropical fireflies, distant gliding valley birds,
 * rising base-camp smoke, ice-zone specular sparkles, and volcanic fumarole steam wisps.
 */
export class AmbientLife {
  private group = new THREE.Group();
  private driftGeo: THREE.BufferGeometry;
  private driftPos = new THREE.BufferAttribute(new Float32Array(PARTICLE_COUNT * 3), 3);
  private driftTex: THREE.CanvasTexture | null = null;
  private driftMat: THREE.PointsMaterial;
  private driftPoints: THREE.Points;
  private driftPhase = 0;

  private wingGeo: THREE.ShapeGeometry;
  private butterflyMat: THREE.MeshToonMaterial;
  private butterflyMesh: THREE.InstancedMesh;
  private butterflies: ButterflyData[] = [];

  private fireflyGeo: THREE.SphereGeometry;
  private fireflyMat: THREE.MeshBasicMaterial;
  private fireflyMesh: THREE.InstancedMesh;
  private fireflies: FireflyData[] = [];

  private birdWingGeo: THREE.BufferGeometry;
  // Disable Three.js scene fog on distant birds because applyAtmosphere already blends them cleanly into a.fog (fixes double-fogging).
  private birdMat = new THREE.MeshBasicMaterial({ color: BIRD_BASE.getHex(), side: THREE.DoubleSide, fog: false });
  private birdMesh: THREE.InstancedMesh;
  private birds: BirdData[] = [];

  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshToonMaterial;
  private smokeMesh: THREE.InstancedMesh;
  private hasCampfire = false;
  private smokeOrigin = new THREE.Vector3();

  private iceSparkleGeo: THREE.ShapeGeometry;
  private iceSparkleMat: THREE.MeshBasicMaterial;
  private iceSparkleMesh: THREE.InstancedMesh;
  private iceSparkles: IceSparkleData[] = [];

  private fumaroleMat: THREE.MeshToonMaterial;
  private fumaroleMesh: THREE.InstancedMesh;
  private fumaroles: FumaroleData[] = [];

  private quality: QualityLevel = 'high';
  private reducedMotion = false;
  private levelId = '';
  private levelRef: LevelDef | null = null;
  private lookKey = '';
  private biomes: BiomeMap;
  private theme: LevelVisualTheme = 'sunny';
  private themeOverrides?: CustomLookDef;
  private windDrift = 0;

  constructor(scene: THREE.Scene, sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes), build = true) {
    this.biomes = biomes;
    this.theme = sim.level.visualTheme ?? 'sunny';
    this.themeOverrides = sim.level.themeOverrides;
    const initTheme = resolveTheme(this.theme, this.themeOverrides);
    this.driftTex = getParticleTexture(initTheme.ambient.particleKind);

    // 1) Single-draw-call biome-adaptive ambient particles wrapped in camera space.
    this.driftMat = new THREE.PointsMaterial({
      size: 0.19,
      ...(this.driftTex ? { map: this.driftTex } : {}),
      alphaTest: 0.04,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      color: initTheme.ambient.driftMeadowColor,
    });
    this.driftGeo = new THREE.BufferGeometry();
    this.driftGeo.setAttribute('position', this.driftPos);
    this.driftPoints = new THREE.Points(this.driftGeo, this.driftMat);
    this.driftPoints.visible = initTheme.ambient.particleKind !== 'none';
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

    // 2b) Instanced tropical fireflies (1 draw call on volcanic-jungle Act 1; mutually exclusive with butterflies).
    this.fireflyGeo = new THREE.SphereGeometry(0.065, 6, 5);
    this.fireflyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.fireflyMesh = new THREE.InstancedMesh(this.fireflyGeo, this.fireflyMat, MAX_FIREFLIES);
    this.fireflyMesh.name = 'ambientFireflies';
    this.fireflyMesh.frustumCulled = false;
    this.fireflyMesh.castShadow = false;
    this.fireflyMesh.receiveShadow = false;
    const initFireflyCol = new THREE.Color(FIREFLY_PALETTE[0]);
    for (let i = 0; i < MAX_FIREFLIES; i++) this.fireflyMesh.setColorAt(i, initFireflyCol);
    this.fireflyMesh.count = 0;
    this.fireflyMesh.visible = false;
    this.group.add(this.fireflyMesh);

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

    // 5) Ice-zone specular diamond glints (1 draw call when level has iceZones, hidden on low).
    this.iceSparkleGeo = makeStarGlintGeo();
    this.iceSparkleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.iceSparkleMesh = new THREE.InstancedMesh(this.iceSparkleGeo, this.iceSparkleMat, MAX_ICE_SPARKLES);
    this.iceSparkleMesh.name = 'iceSparkles';
    this.iceSparkleMesh.frustumCulled = false;
    this.iceSparkleMesh.castShadow = false;
    this.iceSparkleMesh.receiveShadow = false;
    this.iceSparkleMesh.count = 0;
    this.iceSparkleMesh.visible = false;
    this.group.add(this.iceSparkleMesh);

    // 6) Volcanic fumarole steam wisps (1 draw call on volcanic-jungle Acts 2–3, reusing smokeGeo, hidden on low).
    this.fumaroleMat = new THREE.MeshToonMaterial({
      color: 0xf2ddd2,
      emissive: 0x3b1e16,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.fumaroleMesh = new THREE.InstancedMesh(this.smokeGeo, this.fumaroleMat, FUMAROLE_INSTANCES);
    this.fumaroleMesh.name = 'volcanicFumaroles';
    this.fumaroleMesh.frustumCulled = false;
    this.fumaroleMesh.castShadow = false;
    this.fumaroleMesh.receiveShadow = false;
    this.fumaroleMesh.count = 0;
    this.fumaroleMesh.visible = false;
    this.group.add(this.fumaroleMesh);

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

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  private levelLookKey(sim: Sim): string {
    const o = sim.level.themeOverrides;
    const iceLen = sim.level.iceZones?.length ?? 0;
    return `${sim.level.visualTheme ?? 'sunny'}|${o?.sky ?? ''}|${o?.palette ?? ''}|${o?.weather ?? ''}|${o?.snowy ?? ''}|${o?.backdrop ?? ''}|${o?.waterfallKind ?? ''}|${iceLen}|${o?.camp ?? ''}`;
  }

  /** Reposition butterflies and base-camp smoke only when switching to a different mountain or look. */
  setSim(sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides)) {
    const nextLook = this.levelLookKey(sim);
    const sameLevel = sim.level.id === this.levelId && (Boolean(getLevel(sim.level.id)) || sim.level === this.levelRef);
    if (sameLevel && nextLook === this.lookKey) return;
    this.placeForLevel(sim, biomes);
  }

  private placeForLevel(sim: Sim, biomes: BiomeMap) {
    this.levelId = sim.level.id;
    this.levelRef = sim.level;
    this.lookKey = this.levelLookKey(sim);
    this.biomes = biomes;
    this.theme = sim.level.visualTheme ?? 'sunny';
    this.themeOverrides = sim.level.themeOverrides;
    const resolved = resolveTheme(this.theme, this.themeOverrides);
    this.driftTex = getParticleTexture(resolved.ambient.particleKind);
    this.driftMat.map = this.driftTex;
    this.driftMat.needsUpdate = true;
    this.driftPoints.visible = resolved.ambient.particleKind !== 'none';
    this.windDrift = 0;
    this.butterflies = [];
    this.fireflies = [];
    this.iceSparkles = [];
    this.fumaroles = [];

    // Theme-matched Act 1 wildlife: butterflies in sunny/autumn meadows, pulsing fireflies in volcanic jungle.
    const zPattern = [-1.9, -2.6, -1.7, -3.1, -2.2, -2.8];
    const gaps = [...sim.level.ponds, ...sim.level.chasms, ...(sim.level.lavaPits ?? []), ...(sim.level.quicksands ?? [])];
    const meadowStart = sim.level.start.x + 240;
    const meadowEnd = Math.min(sim.level.summitX - 150, biomes.alpineX - 240);
    const span = meadowEnd - meadowStart;
    const wildlifeKind = resolved.ambient.wildlifeKind;
    if (wildlifeKind === 'butterflies' && span > 200) {
      const count = Math.max(2, Math.min(MAX_BUTTERFLIES, Math.round(span / 320)));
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
    } else if (wildlifeKind === 'fireflies' && span > 200) {
      let idx = 0;
      for (let i = 0; i < MAX_FIREFLIES; i++) {
        const t = (i + 0.5) / MAX_FIREFLIES;
        const sx = meadowStart + span * t;
        if (gaps.some((g) => sx > g.x1 - 50 && sx < g.x2 + 50)) continue;
        const z = -1.6 - (idx % 4) * 0.55;
        this.fireflies.push({
          color: new THREE.Color(FIREFLY_PALETTE[idx % FIREFLY_PALETTE.length]),
          baseX: toX(sx),
          baseY: toY(sim.terrain.heightAt(sx)) + 0.85 + (idx % 3) * 0.35,
          baseZ: z,
          phase: idx * 1.63,
        });
        idx++;
      }
    }

    // Deterministic ice-zone specular sparkles along every ice strip.
    const iceZones = sim.level.iceZones ?? [];
    if (iceZones.length > 0) {
      let totalIceLen = 0;
      for (const z of iceZones) totalIceLen += Math.max(1, z.x2 - z.x1);
      let placed = 0;
      for (let zi = 0; zi < iceZones.length && placed < MAX_ICE_SPARKLES; zi++) {
        const zone = iceZones[zi];
        const len = Math.max(1, zone.x2 - zone.x1);
        const share =
          zi === iceZones.length - 1
            ? MAX_ICE_SPARKLES - placed
            : Math.max(1, Math.round((len / totalIceLen) * MAX_ICE_SPARKLES));
        const n = Math.min(share, MAX_ICE_SPARKLES - placed);
        for (let k = 0; k < n; k++) {
          const u = (k + 0.5) / n;
          const sx = zone.x1 + len * u;
          const sz = -1.2 + (((placed * 0.618 + 0.17) % 1) * 2.6);
          this.iceSparkles.push({
            x: toX(sx),
            y: toY(sim.terrain.heightAt(sx)) + 0.06,
            z: sz,
            phase: placed * 1.73 + zi * 0.8,
            size: 0.78 + (placed % 3) * 0.22,
          });
          placed++;
        }
      }
    }
    this.iceSparkleMesh.visible = this.iceSparkles.length > 0;
    this.iceSparkleMesh.count = 0;

    // Deterministic volcanic fumarole steam vents tucked in rocky Acts 2–3 background.
    if (resolved.midground.waterfallKind === 'lava') {
      const clearZones = vignetteClearZones(sim.level);
      const startX = biomes.alpineX + 140;
      const endX = Math.max(startX + 400, sim.level.summitX - 240);
      for (let i = 0; i < FUMAROLE_VENTS; i++) {
        const baseSx = THREE.MathUtils.lerp(startX, endX, (i + 0.5) / FUMAROLE_VENTS);
        let sx = baseSx;
        for (let tries = 0; tries < 5; tries++) {
          const inGap = gaps.some((g) => sx > g.x1 - 45 && sx < g.x2 + 45);
          const inClear = clearZones.some((z) => Math.abs(sx - z.x) < z.radius);
          if (!inGap && !inClear) break;
          sx += 95;
        }
        if (gaps.some((g) => sx > g.x1 - 30 && sx < g.x2 + 30)) continue;
        this.fumaroles.push({
          x: toX(sx),
          y: toY(sim.terrain.heightAt(sx)) + 0.12,
          z: -2.8 - (i % 3) * 0.75,
          phase: i * 0.37,
        });
      }
    }
    this.fumaroleMesh.visible = this.fumaroles.length > 0;
    this.fumaroleMesh.count = 0;

    const camp = resolved.baseCamp;
    this.hasCampfire = camp.style === 'meadow' || (Boolean(sim.level.baseCampSign) && camp.style !== 'none');
    const fireX = sim.level.start.x - 85;
    this.smokeOrigin.set(toX(fireX), toY(sim.terrain.heightAt(fireX)) + 0.72, -2.1);
  }

  applyAtmosphere(a: Atmosphere) {
    const baseHex = resolveTheme(this.theme, this.themeOverrides).ambient.birdBaseColor;
    this.birdMat.color.setHex(baseHex).lerp(a.fog, 0.42 + 0.25 * a.climb);
  }

  update(center: THREE.Vector3, dt: number, t: number, wind?: WindState) {
    if (this.quality === 'low') return;

    const sx = fromX(center.x);
    const { alpine, ridge } = this.biomes.blendAt(sx);
    const amb = resolveTheme(this.theme, this.themeOverrides).ambient;
    const showDrift = amb.particleKind !== 'none';
    this.driftPoints.visible = showDrift;
    const flutterLeaf = amb.particleKind === 'autumn-leaves' || amb.particleKind === 'confetti';
    const risingEmbers = amb.particleKind === 'embers' || amb.particleKind === 'fireflies';
    const blowingSand = amb.particleKind === 'sand-motes';
    const fallingRain = amb.particleKind === 'rain';
    const driftingAsh = amb.particleKind === 'ash';

    const wrap = THREE.MathUtils.euclideanModulo;
    if (showDrift) {
      // Biome-adaptive particle drift colour, size, and velocity.
      if (amb.particleKind === 'snow-motes') {
        this.driftMat.color.setHex(amb.driftRidgeColor);
      } else {
        _driftMeadow.setHex(amb.driftMeadowColor);
        _driftAlpine.setHex(amb.driftAlpineColor);
        _driftRidge.setHex(amb.driftRidgeColor);
        this.driftMat.color.copy(_driftMeadow).lerp(_driftAlpine, alpine).lerp(_driftRidge, ridge);
      }
      this.driftMat.size = fallingRain
        ? 0.34
        : amb.particleKind === 'fireflies'
          ? 0.28
          : THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.19, 0.16, alpine), 0.22, ridge);
      this.driftMat.opacity = fallingRain
        ? 0.72
        : THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.68, 0.58, alpine), 0.78, ridge);
      const windStrength = wind && wind.strength > 0.1 ? wind.strength : 0;
      const windDir = wind?.dir ?? -1;
      if (windStrength > 0) this.windDrift += dt * windStrength * windDir * 12;
      // Stretch the particle field horizontally during crosswind gusts so ridge spindrift reads as racing streaks.
      this.driftPoints.scale.set(1 + windStrength * 0.5, 1 - windStrength * 0.12, 1);
      const windSpeedX = fallingRain
        ? -3.4
        : driftingAsh
          ? -0.85
          : risingEmbers
            ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.45, -1.2, alpine), -2.4, ridge)
            : blowingSand
              ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(-2.2, -4.6, alpine), -6.4, ridge)
              : THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.55, -3.2, alpine), -7.6, ridge);
      const windSpeedY = fallingRain
        ? -13.5
        : driftingAsh
          ? -0.45
          : risingEmbers
            ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.32, 1.35, alpine), 2.1, ridge)
            : blowingSand
              ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.15, 0.35, alpine), 0.52, ridge)
              : THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.28, -0.35, alpine), -1.1, ridge);
      this.driftPhase += dt;

      this.driftPoints.position.copy(center);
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
        // ~20% of drift motes float on a soft foreground parallax plane (z in [1.6, 3.2]); 80% behind/around lane.
        const z =
          i % 5 === 0
            ? 1.6 + ((i * 7) % 17) * 0.1
            : ridge > 0.4
              ? -5.5 + ((i * 19) % 67) * 0.1
              : -9.8 + ((i * 13) % 110) * 0.1;
        this.driftPos.setXYZ(i, x, y, z);
      }
      this.driftPos.needsUpdate = true;
    }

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

    // Tropical jungle fireflies drifting lazily with warm pulsing luminescence (volcanic-jungle Act 1).
    let fireflySlot = 0;
    const motionT = this.reducedMotion ? 0 : t;
    for (const f of this.fireflies) {
      if (Math.abs(f.baseX - center.x) >= 20) continue;
      const p = motionT * 0.85 + f.phase;
      _pos.set(
        f.baseX + Math.sin(p * 0.9) * 0.85,
        f.baseY + Math.sin(p * 1.45 + 0.5) * 0.38,
        f.baseZ + Math.cos(p * 0.7) * 0.35,
      );
      const glow = this.reducedMotion ? 0.72 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3.2 + f.phase * 1.7));
      _scale.setScalar(0.65 + glow * 0.85);
      _outMat.compose(_pos, _identQuat, _scale);
      this.fireflyMesh.setMatrixAt(fireflySlot, _outMat);
      _sparkCol.copy(f.color).multiplyScalar(0.55 + glow * 0.65);
      this.fireflyMesh.setColorAt(fireflySlot, _sparkCol);
      fireflySlot++;
    }
    this.fireflyMesh.count = fireflySlot;
    this.fireflyMesh.visible = fireflySlot > 0;
    if (fireflySlot > 0) {
      this.fireflyMesh.instanceMatrix.needsUpdate = true;
      if (this.fireflyMesh.instanceColor) this.fireflyMesh.instanceColor.needsUpdate = true;
    }

    // Ice-zone specular sparkles (1 InstancedMesh draw call when level has iceZones).
    let iceSlot = 0;
    for (const s of this.iceSparkles) {
      if (Math.abs(s.x - center.x) >= 24) continue;
      const glint = this.reducedMotion ? 0.42 : Math.pow(Math.max(0, Math.sin(t * 2.4 + s.phase)), 6);
      if (glint < 0.04) continue;
      _pos.set(s.x, s.y, s.z);
      _euler.set(0, 0, s.phase + (this.reducedMotion ? 0 : t * 0.6));
      _quat.setFromEuler(_euler);
      _scale.setScalar(s.size * glint);
      _outMat.compose(_pos, _quat, _scale);
      this.iceSparkleMesh.setMatrixAt(iceSlot++, _outMat);
    }
    this.iceSparkleMesh.count = iceSlot;
    this.iceSparkleMesh.visible = iceSlot > 0;
    if (iceSlot > 0) this.iceSparkleMesh.instanceMatrix.needsUpdate = true;

    // Volcanic fumarole steam wisps (1 InstancedMesh draw call on volcanic-jungle Acts 2–3).
    let fumSlot = 0;
    for (const v of this.fumaroles) {
      if (Math.abs(v.x - center.x) >= 26) continue;
      for (let k = 0; k < FUMAROLE_PUFFS_PER_VENT; k++) {
        const u = ((this.reducedMotion ? 0.35 : t * 0.28) + k / FUMAROLE_PUFFS_PER_VENT + v.phase) % 1;
        _pos.set(
          v.x + Math.sin(u * 4.5 + v.phase + k) * 0.16 + u * 0.28,
          v.y + u * 2.45,
          v.z + Math.cos(u * 3.8 + k) * 0.08,
        );
        _scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (0.65 + u * 1.45)));
        _outMat.compose(_pos, _identQuat, _scale);
        this.fumaroleMesh.setMatrixAt(fumSlot++, _outMat);
      }
    }
    this.fumaroleMesh.count = fumSlot;
    this.fumaroleMesh.visible = fumSlot > 0;
    if (fumSlot > 0) this.fumaroleMesh.instanceMatrix.needsUpdate = true;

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
    const nearCamp = this.hasCampfire && Math.abs(center.x - this.smokeOrigin.x) < 26;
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
    this.wingGeo.dispose();
    this.butterflyMat.dispose();
    this.butterflyMesh.dispose();
    this.fireflyGeo.dispose();
    this.fireflyMat.dispose();
    this.fireflyMesh.dispose();
    this.birdWingGeo.dispose();
    this.birdMat.dispose();
    this.birdMesh.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.smokeMesh.dispose();
    this.iceSparkleGeo.dispose();
    this.iceSparkleMat.dispose();
    this.iceSparkleMesh.dispose();
    this.fumaroleMat.dispose();
    this.fumaroleMesh.dispose();
    this.group.removeFromParent();
  }
}
