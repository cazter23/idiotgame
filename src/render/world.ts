import { applyGrassGust, createGrassUniforms, decayGrassGust, meadow } from './meadow';
import { cliffPrint } from './cliff';
import { buildVignettes, vignetteClearZones } from './vignettes';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Sim, SimEvent } from '../sim/sim';
import { splitPolylineAtIce } from '../sim/terrain';
import {
  BACK_Z,
  DECOR_BACK_Z,
  DECOR_FRONT_Z,
  FRONT_Z,
  GRAVE_Z,
  GRAVE_Z_SPREAD,
  SHRINE_Z,
  SUMMIT_FLAG_Z,
  fromX,
  fromY,
  toX,
  toY,
} from './coords';
import { isOutlineMaterial, toon, toonVertexColors } from './materials';
import { bakeStatic } from './bake';
import { PillarView } from './pillar-view';
import { SkyRockMarkers } from './sky-rock-markers';
import { viewOf, type Follower } from './hazards';
import type { Atmosphere } from './atmosphere';
import { setAmbientQualityForScene } from './ambient';
import { setMidgroundQualityForScene } from './midground';
import { BiomeMap, biomeInk, patchNoise, type BiomePalette } from './biomes';
import { seededRng } from './rng';
import {
  makeBroadleafTree,
  makeBush,
  makeCampPack,
  makeCampTent,
  makeCampfire,
  makeCloud,
  makeFlowers,
  makeGrassTuft,
  makeGrave,
  makeRock,
  makeShrine,
  makeSign,
  makeSnowDrift,
  makeSnowyRock,
  makeStump,
  makeSummitFlag,
  makeTree,
  type DecorStyle,
} from './models';

const DEPTH = FRONT_Z - BACK_Z;

/** How far before the finish line (px) the summit flag's origin is (its pole stands ~40 px uphill of that). */
const SUMMIT_FLAG_BACK_PX = 125;

/** How finely (px) the ground's outline is cut up for colouring. The outline itself doesn't change. */
const GROUND_STEP_PX = 30;

// Ground colours per biome: [meadow, alpine crags, high ridge].
// The ridge's rock is a cool blue-grey, so it still reads as frost and stone (not sand) in the warm sunset light.
const GRASS_A: BiomePalette = [0x9dd84a, 0x97a653, 0xaab6bf];
const GRASS_B: BiomePalette = [0x64b648, 0x87954a, 0x98a4ae];
const STONE: BiomePalette = [0x9c957f, 0x9c957f, 0x8a8e9c];
const TRAIL_A: BiomePalette = [0xc49f68, 0xb9ae96, 0xc7d3df];
const TRAIL_B: BiomePalette = [0xb08a55, 0xa29780, 0xdce5ee];
const TRAIL_VERGE: BiomePalette = [0x89a944, 0x909850, 0xb2bec9];
const SNOW = new THREE.Color(0xf2f6fa);
const ICE_TOP_A = new THREE.Color(0xbcecff);
const ICE_TOP_B = new THREE.Color(0xedfaff);
const ICE_STREAK = new THREE.Color(0x88d4f2);
const ICE_LIP_TOP = new THREE.Color(0xe6faff);
const ICE_LIP_TIP = new THREE.Color(0x9ce2fb);
const ROCK_TOP: BiomePalette = [0xad7858, 0x8b8070, 0x9a99a2];
const ROCK_DEEP: BiomePalette = [0x543953, 0x4e463d, 0x56555f];
/** The scalloped lip along the front edge: grass, dry turf, then a snowy overhang. */
const LIP: BiomePalette = [0x74b739, 0x7a8a3a, 0xe9eff3];

/** The same outline with extra points every GROUND_STEP_PX along each sloped or flat segment. */
function subdivide(pts: { x: number; y: number }[]) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const n = Math.abs(b.x - a.x) < 2 ? 1 : Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / GROUND_STEP_PX));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

type WorldQuality = 'low' | 'medium' | 'high';

interface CloudDef {
  baseX: number;
  yOffset: number;
  z: number;
  scale: number;
}

interface CloudBatch {
  inst: THREE.InstancedMesh;
  defs: CloudDef[];
}

const _cloudPos = new THREE.Vector3();
const _cloudScale = new THREE.Vector3();
const _cloudQuat = new THREE.Quaternion();
const _cloudMat = new THREE.Matrix4();
const _plantBox = new THREE.Box3();
const _plantSize = new THREE.Vector3();

/** Merge a cloud template group into a single BufferGeometry for instanced rendering. */
function buildCloudVariantGeo(variant: number): THREE.BufferGeometry | null {
  const sample = makeCloud(1, variant);
  sample.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  sample.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    geos.push(g);
  });
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? null;
}

let cachedTerrainTex: THREE.CanvasTexture | null = null;

/** Deterministic painterly brush CanvasTexture multiplied over terrain vertex colours (cached across levels). */
function getTerrainTexture(): THREE.CanvasTexture {
  if (cachedTerrainTex) return cachedTerrainTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f5f1';
  ctx.fillRect(0, 0, size, size);

  const r = seededRng(109);
  // Soft horizontal gouache strokes (tiled across edges so wrapping is seamless).
  for (let i = 0; i < 140; i++) {
    const x = r() * size;
    const y = r() * size;
    const w = 18 + r() * 34;
    const h = 3 + r() * 6;
    const light = r() > 0.48;
    ctx.fillStyle = light ? 'rgba(255, 255, 245, 0.14)' : 'rgba(84, 82, 72, 0.065)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, w * 0.5, h * 0.5, (r() - 0.5) * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Subtle fine flecks for crisp storybook surface grain without heavy spotting.
  for (let i = 0; i < 220; i++) {
    const x = r() * size;
    const y = r() * size;
    ctx.fillStyle = r() > 0.5 ? 'rgba(255, 255, 238, 0.16)' : 'rgba(68, 66, 58, 0.07)';
    ctx.fillRect(x, y, 2 + r() * 4, 1.5 + r() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTerrainTex = tex;
  return tex;
}

let cachedIceTex: THREE.CanvasTexture | null = null;

/** Diagonal cartoon sheen texture for glossy ice surfaces (cached across levels). */
function getIceSheenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedIceTex) return cachedIceTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4f5ff';
  ctx.fillRect(0, 0, size, size);

  const drawBand = (offset: number, width: number, style: string) => {
    ctx.fillStyle = style;
    for (const ox of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(offset + ox, 0);
      ctx.lineTo(offset + width + ox, 0);
      ctx.lineTo(offset + width - size + ox, size);
      ctx.lineTo(offset - size + ox, size);
      ctx.closePath();
      ctx.fill();
    }
  };
  drawBand(26, 28, 'rgba(255, 255, 255, 0.72)');
  drawBand(72, 12, 'rgba(255, 255, 255, 0.55)');
  drawBand(152, 36, 'rgba(255, 255, 255, 0.65)');
  drawBand(212, 14, 'rgba(130, 212, 245, 0.45)');

  const r = seededRng(407);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = r() > 0.4 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(135, 214, 246, 0.35)';
    ctx.fillRect(r() * size, r() * size, 2 + r() * 4, 2 + r() * 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedIceTex = tex;
  return tex;
}

/**
 * Builds the static diorama and keeps the dynamic props (bears, boulders,
 * pillars, shrines, graves) in sync with the simulation.
 */
export class WorldView {
  readonly group = new THREE.Group();
  private dynamic = new THREE.Group();
  /** The moving part of each hazard's look, by hazard id. */
  private followers = new Map<number, Follower>();
  private pillarView = new PillarView(this.dynamic);
  private markers = new SkyRockMarkers(this.dynamic);
  private shrineCount = 0;
  private graveCount = 0;
  private flames: THREE.Object3D[] = [];
  private spinners: THREE.Object3D[] = [];
  private staticFlames: THREE.Object3D[] = [];
  private flag!: THREE.Object3D;
  private cloudBatches: CloudBatch[] = [];
  private cloudMinX = 0;
  private cloudSpan = 1;
  private cloudDrift = 0;
  private cloudProfile: number[] = [];
  private grassUniforms = createGrassUniforms();
  private cloudMat = toon(0xffffff, { emissive: 0x9ab0c4 }).clone();
  /** Static hero/midground props, merged into chunked meshes after building. */
  private decor = new THREE.Group();
  /** Non-essential backdrop clutter (far silhouettes, ground tufts/flowers, foreground pebbles) hidden on low quality. */
  private clutterDecor = new THREE.Group();
  private decorOutlines: THREE.Mesh[] = [];
  private clutterMeshes: { mesh: THREE.Mesh; castShadow: boolean }[] = [];
  private bakedClutter: THREE.Group | null = null;
  private meadowMesh: THREE.Mesh | null = null;
  private quality: WorldQuality = 'high';
  private seenHazards = new Set<number>();
  private cliff!: ReturnType<typeof cliffPrint>;
  private vignettes!: ReturnType<typeof buildVignettes>;
  private levelId = '';
  private biomes!: BiomeMap;
  private staticDisposables: (() => void)[] = [];

  constructor(
    private scene: THREE.Scene,
    private sim: Sim,
  ) {
    scene.add(this.group);
    scene.add(this.dynamic);
    this.buildStatic();
  }

  /**
   * Scale world scene detail for low/medium/high quality presets and forward to ambient/midground views.
   * Gameplay silhouettes (Gary, hazards, terrain, signs) stay crisp across all presets.
   */
  setQuality(q: WorldQuality): void {
    this.quality = q;
    this.applyQuality();
    setAmbientQualityForScene(this.scene, q);
    setMidgroundQualityForScene(this.scene, q);
  }

  private applyQuality() {
    const low = this.quality === 'low';
    const medium = this.quality === 'medium';
    for (const m of this.decorOutlines) m.visible = !low;
    if (this.bakedClutter) this.bakedClutter.visible = !low;
    for (const entry of this.clutterMeshes) {
      entry.mesh.castShadow = !low && !medium && entry.castShadow;
    }
    if (this.meadowMesh) this.meadowMesh.visible = !low;
    for (const batch of this.cloudBatches) {
      batch.inst.count = low ? Math.ceil(batch.defs.length / 2) : batch.defs.length;
    }
    this.updateClouds();
  }

  /**
   * Swap to a fresh simulation. Restarts on the same mountain keep the static diorama intact;
   * switching to a different mountain disposes and rebuilds the static world cleanly.
   */
  setSim(sim: Sim) {
    this.sim = sim;
    this.dynamic.clear();
    for (const f of this.followers.values()) f.dispose?.();
    this.followers.clear();
    this.pillarView.clear();
    this.markers.clear();
    this.flames = [];
    this.spinners = [];
    this.shrineCount = 0;
    this.graveCount = 0;

    if (sim.level.id !== this.levelId) {
      this.disposeStatic();
      this.buildStatic();
    } else {
      // Reset cloud drift on same-mountain restart so clouds never drift off-mountain across sessions.
      this.cloudDrift = 0;
      this.updateClouds();
    }
  }

  private disposeStatic() {
    for (const fn of this.staticDisposables) fn();
    this.staticDisposables.length = 0;
    this.group.clear();
    this.decor.clear();
    this.clutterDecor.clear();
    this.decorOutlines = [];
    this.clutterMeshes = [];
    this.bakedClutter = null;
    this.meadowMesh = null;
    this.staticFlames = [];
    this.cloudBatches = [];
    this.cloudProfile = [];
    this.cloudDrift = 0;
  }

  private buildStatic() {
    this.levelId = this.sim.level.id;
    this.biomes = new BiomeMap(this.sim.level.biomes);
    this.decor = new THREE.Group();
    this.clutterDecor = new THREE.Group();
    this.buildTerrain();
    const sceneCtx = {
      group: this.group,
      decor: this.decor,
      biomes: this.biomes,
      onDispose: (fn: () => void) => this.staticDisposables.push(fn),
    };
    for (const h of this.sim.hazards) viewOf(h).build?.(h, this.sim, sceneCtx);
    this.buildScenery();
    this.buildBackdrop();
    this.buildLandmarks();
    // Match viewport/shadow span so meadow only overlaps 1–2 chunks instead of 3–4.
    const baked = bakeStatic(this.decor, 34);
    baked.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && isOutlineMaterial(m.material)) this.decorOutlines.push(m);
    });
    this.group.add(baked);
    this.staticDisposables.push(() => {
      baked.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
    });

    const bakedClutter = bakeStatic(this.clutterDecor, 34);
    bakedClutter.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.clutterMeshes.push({ mesh: m, castShadow: m.castShadow });
    });
    this.bakedClutter = bakedClutter;
    this.group.add(bakedClutter);
    this.staticDisposables.push(() => {
      bakedClutter.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
    });

    this.applyQuality();
  }

  // ------------------------------------------------------------------ static

  private buildTerrain() {
    // The two outer walls are physics stops. Continue the scenery beyond them on ultrawide screens.
    const path = this.sim.level.surface.slice(1, -1);
    const iceZones = this.sim.level.iceZones ?? [];
    const pts = splitPolylineAtIce(
      [
        { x: path[0].x - 1500, y: path[0].y },
        ...path,
        { x: path[path.length - 1].x + 1500, y: path[path.length - 1].y },
      ],
      iceZones,
    );
    const maxSurfaceY = path.reduce((max, p) => Math.max(max, p.y), 3000);
    const bottomPx = Math.max(3900, maxSurfaceY + 900);
    const ponds = this.sim.level.ponds;
    const chasms = this.sim.level.chasms;
    const biomes = this.biomes;
    const shape = new THREE.Shape();
    shape.moveTo(toX(pts[0].x), toY(bottomPx));
    // Same outline as the physics, cut finer (and in a few rows front to back) so its colour can vary.
    for (const p of subdivide(pts)) shape.lineTo(toX(p.x), toY(p.y));
    shape.lineTo(toX(pts[pts.length - 1].x), toY(bottomPx));
    const ng = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false, steps: 16 });
    ng.translate(0, 0, BACK_Z);
    ng.computeVertexNormals();

    // Top surface reference for rock depth shading: at chasm edges, terrain.heightAt()
    // returns the deep floor instead of the rim, which caused a bright vertical seam.
    const surfaceTopAt = (simX: number) => {
      for (const ch of chasms) {
        if (Math.abs(simX - ch.x1) < 2 || Math.abs(simX - ch.x2) < 2) return ch.topY;
      }
      return this.sim.terrain.heightAt(THREE.MathUtils.clamp(simX, path[0].x, path[path.length - 1].x));
    };

    // Colour by face + clean world-space planar UVs for painterly terrain texture.
    const pos = ng.attributes.position;
    const nor = ng.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const uvs = new Float32Array(pos.count * 2);
    const grassA = new THREE.Color();
    const grassB = new THREE.Color();
    const stone = new THREE.Color();
    const trailA = new THREE.Color();
    const trailB = new THREE.Color();
    const trailVerge = new THREE.Color();
    const trailColor = new THREE.Color();
    const pondBedA = new THREE.Color(0x6d6653);
    const pondBedB = new THREE.Color(0x5f5847);
    const chasmFloorA = new THREE.Color(0x3a2d27);
    const chasmFloorB = new THREE.Color(0x302520);
    const rockTop = new THREE.Color();
    const rockDeep = new THREE.Color();
    const c = new THREE.Color();
    const ramp = THREE.MathUtils.smoothstep;
    const startX = this.sim.level.start.x;
    const summitX = this.sim.level.summitX;
    const ridgeSpan = Math.max(400, summitX - biomes.ridgeX);
    /** Glossy frosted cyan-white surface on ice stretches. */
    const iceAt = (x: number, z: number, out: THREE.Color) => {
      const mottle = ramp(patchNoise(x * 0.32 + 17, z * 0.38 + 5), 0.3, 0.72);
      out.copy(ICE_TOP_A).lerp(ICE_TOP_B, mottle);
      const vein = ramp(patchNoise(x * 0.55 + 3, z * 0.5 + 19), 0.62, 0.78);
      out.lerp(ICE_STREAK, vein * 0.5);
      const band = Math.sin(x * 0.9 + z * 0.65) * 0.5 + 0.5;
      out.lerp(ICE_TOP_B, ramp(band, 0.76, 0.94) * 0.75);
      return out;
    };
    /** The ground's top at a point (units): grass mottled in broad patches, stone/snow, and a worn hiking trail. */
    const groundAt = (x: number, z: number, out: THREE.Color) => {
      const sx = fromX(x);
      biomes.color(sx, GRASS_A, grassA);
      biomes.color(sx, GRASS_B, grassB);
      biomes.color(sx, STONE, stone);
      const { alpine, ridge } = biomes.blendAt(sx);
      out.copy(grassA).lerp(grassB, ramp(patchNoise(x * 0.16 + 11, z * 0.22), 0.4, 0.6));
      // Bare stone shows through the dry alpine turf, and snow lies in patches on the ridge, more of it near the top.
      // Each patch's edge is a narrow ramp in the noise, so it's crisp without following the triangles.
      const stoneEdge = 1 - 0.34 * (alpine * (1 - ridge) + ridge * 0.55);
      out.lerp(stone, ramp(patchNoise(x * 0.5, z * 0.55 + 3), stoneEdge, stoneEdge + 0.05));
      const deep = THREE.MathUtils.clamp((sx - biomes.ridgeX) / ridgeSpan, 0, 1);
      const snowEdge = 1 - ridge * (0.36 + 0.16 * deep);
      const snowVal = patchNoise(x * 0.38 + 40, z * 0.42);
      out.lerp(SNOW, ramp(snowVal, snowEdge, snowEdge + 0.05));

      // Gently meandering hiking trail along z ≈ 0, widening into a cleared dirt pad around base camp.
      const trailFade = ramp(sx, startX - 340, startX - 250) * (1 - ramp(sx, summitX + 80, summitX + 200));
      if (trailFade > 0.001) {
        const trailZ = Math.sin(x * 0.14) * 0.22 + Math.cos(x * 0.31) * 0.1;
        const campWeight = ramp(sx, startX - 310, startX - 230) * (1 - ramp(sx, startX - 20, startX + 70));
        const centerZ = THREE.MathUtils.lerp(trailZ, -0.7, campWeight);
        const halfW = THREE.MathUtils.lerp(0.85, 2.35, campWeight);
        const dist = Math.abs(z - centerZ) + (patchNoise(x * 0.45 + 7, z * 0.45) - 0.5) * 0.32;
        biomes.color(sx, TRAIL_VERGE, trailVerge);
        biomes.color(sx, TRAIL_A, trailA);
        biomes.color(sx, TRAIL_B, trailB);
        const verge = (1 - ramp(dist, halfW * 0.9, halfW * 1.35)) * trailFade;
        out.lerp(trailVerge, verge * 0.72);
        const trailMask = (1 - ramp(dist, halfW * 0.55, halfW * 0.95)) * trailFade;
        const mottle = ramp(patchNoise(x * 0.65 + 23, z * 0.7 + 9), 0.35, 0.65);
        trailColor.copy(trailA).lerp(trailB, mottle);
        // Dust the ridge footpath lightly where surrounding snowdrifts are thickest.
        const ridgeDust = ridge * ramp(snowVal, snowEdge + 0.02, snowEdge + 0.28) * 0.55;
        trailColor.lerp(SNOW, ridgeDust);
        out.lerp(trailColor, trailMask);
      }
      return out;
    };
    const r = seededRng(7);
    for (let i = 0; i < pos.count; i += 3) {
      const up = nor.getY(i) > 0.55;
      const shade = r();
      const midSimX = fromX((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3);
      const midSimY = fromY((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3);
      const inPond = ponds.some((p) => midSimX > p.x1 - 2 && midSimX < p.x2 + 2 && midSimY > p.surfaceY - 8);
      const inChasm = chasms.some((ch) => midSimX > ch.x1 - 2 && midSimX < ch.x2 + 2 && midSimY > ch.topY + 10);
      const onIce = !inPond && !inChasm && this.sim.terrain.isIceAt(midSimX);
      for (let j = 0; j < 3; j++) {
        const x = pos.getX(i + j);
        const y = pos.getY(i + j);
        const z = pos.getZ(i + j);
        if (up) {
          uvs.set([x * 0.22, z * 0.22], (i + j) * 2);
          if (inPond) c.copy(shade > 0.5 ? pondBedA : pondBedB);
          else if (inChasm) c.copy(shade > 0.5 ? chasmFloorA : chasmFloorB);
          else if (onIce) iceAt(x, z, c);
          else groundAt(x, z, c);
        } else {
          uvs.set([x * 0.16, y * 0.16], (i + j) * 2);
          const surface = toY(surfaceTopAt(fromX(x)));
          const depth = THREE.MathUtils.clamp((surface - y) / 12, 0, 1);
          biomes.color(fromX(x), ROCK_TOP, rockTop);
          biomes.color(fromX(x), ROCK_DEEP, rockDeep);
          c.copy(rockTop).lerp(rockDeep, depth);
        }
        colors.set([c.r, c.g, c.b], (i + j) * 3);
      }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    ng.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const terrainMat = toonVertexColors(getTerrainTexture());
    const mesh = new THREE.Mesh(ng, terrainMat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.staticDisposables.push(
      () => ng.dispose(),
      () => terrainMat.dispose(),
    );

    // Scalloped front lip evolved per biome: lush turf, shallower craggy shale, chunky snow cornice, or frosted icicles on ice.
    const lip: number[] = [];
    const lipColors: number[] = [];
    const pushLipColor = (sx: number, ice: boolean, top: boolean) => {
      if (ice) c.copy(top ? ICE_LIP_TOP : ICE_LIP_TIP);
      else biomes.color(sx, LIP, c);
      lipColors.push(c.r, c.g, c.b);
    };
    const lipDepth = (wx: number, sx: number, ice: boolean) => {
      if (ice) {
        return 0.24 + 0.16 * Math.abs(Math.sin(wx * 2.2)) + 0.06 * Math.abs(Math.cos(wx * 4.9));
      }
      const { alpine, ridge } = biomes.blendAt(sx);
      const meadowH = 0.23 + 0.13 * Math.abs(Math.sin(wx * 1.45)) + 0.05 * Math.sin(wx * 3.7);
      const alpineH = 0.18 + 0.09 * Math.abs(Math.sin(wx * 2.3 + 0.6)) + 0.04 * Math.max(0, Math.sin(wx * 4.1));
      const ridgeH = 0.3 + 0.16 * Math.abs(Math.sin(wx * 1.15)) + 0.06 * Math.cos(wx * 2.9);
      return THREE.MathUtils.lerp(THREE.MathUtils.lerp(meadowH, alpineH, alpine), ridgeH, ridge);
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(b.x - a.x) < 2) continue;
      const midX = (a.x + b.x) / 2;
      if (ponds.some((p) => midX > p.x1 && midX < p.x2)) continue;
      if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
      const segIce = this.sim.terrain.isIceAt(midX);
      const ax = toX(a.x);
      const ay = toY(a.y);
      const bx = toX(b.x);
      const by = toY(b.y);
      const z = FRONT_Z + 0.025;
      const steps = Math.max(1, Math.ceil(Math.abs(bx - ax) / 0.45));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const x0 = THREE.MathUtils.lerp(ax, bx, t0);
        const y0 = THREE.MathUtils.lerp(ay, by, t0);
        const x1 = THREE.MathUtils.lerp(ax, bx, t1);
        const y1 = THREE.MathUtils.lerp(ay, by, t1);
        const sx0 = fromX(x0);
        const sx1 = fromX(x1);
        const h0 = lipDepth(x0, sx0, segIce);
        const h1 = lipDepth(x1, sx1, segIce);
        // Counter-clockwise from the front so the faces point at the camera.
        lip.push(x0, y0 + 0.025, z, x1, y1 - h1, z, x1, y1 + 0.025, z, x0, y0 + 0.025, z, x0, y0 - h0, z, x1, y1 - h1, z);
        pushLipColor(sx0, segIce, true);
        pushLipColor(sx1, segIce, false);
        pushLipColor(sx1, segIce, true);
        pushLipColor(sx0, segIce, true);
        pushLipColor(sx0, segIce, false);
        pushLipColor(sx1, segIce, false);
      }
    }
    const lipGeo = new THREE.BufferGeometry();
    lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lip, 3));
    lipGeo.setAttribute('color', new THREE.Float32BufferAttribute(lipColors, 3));
    lipGeo.computeVertexNormals();
    const lipMat = toonVertexColors();
    this.group.add(new THREE.Mesh(lipGeo, lipMat));
    this.staticDisposables.push(
      () => lipGeo.dispose(),
      () => lipMat.dispose(),
    );

    if (iceZones.length > 0) this.buildIceSheen(pts, ponds, chasms);

    this.cliff = cliffPrint(pts, chasms, seededRng(671), biomes);
    this.group.add(this.cliff.mesh);
    this.staticDisposables.push(() => this.cliff.dispose());

    const grassMesh = meadow(this.sim, seededRng(115), this.grassUniforms, biomes);
    this.meadowMesh = grassMesh;
    this.group.add(grassMesh);
    this.staticDisposables.push(
      () => grassMesh.geometry.dispose(),
      () => (grassMesh.material as THREE.Material).dispose(),
    );
  }

  /** Glossy translucent ice crust hugging icy terrain segments to catch specular highlights and diagonal sheen. */
  private buildIceSheen(
    pts: readonly { x: number; y: number }[],
    ponds: readonly { x1: number; x2: number }[],
    chasms: readonly { x1: number; x2: number }[],
  ) {
    const pos: number[] = [];
    const uvs: number[] = [];
    const zBack = BACK_Z + 0.08;
    const zFront = FRONT_Z + 0.032;
    const zRim = FRONT_Z + 0.036;
    const lift = 0.028;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(b.x - a.x) < 2) continue;
      const midX = (a.x + b.x) / 2;
      if (ponds.some((p) => midX > p.x1 && midX < p.x2)) continue;
      if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
      if (!this.sim.terrain.isIceAt(midX)) continue;
      const ax = toX(a.x);
      const ay = toY(a.y) + lift;
      const bx = toX(b.x);
      const by = toY(b.y) + lift;
      // Top glossy sheet (CCW when viewed from +Y).
      pos.push(
        ax, ay, zBack,
        ax, ay, zFront,
        bx, by, zFront,
        ax, ay, zBack,
        bx, by, zFront,
        bx, by, zBack,
      );
      uvs.push(
        ax * 0.22, zBack * 0.22,
        ax * 0.22, zFront * 0.22,
        bx * 0.22, zFront * 0.22,
        ax * 0.22, zBack * 0.22,
        bx * 0.22, zFront * 0.22,
        bx * 0.22, zBack * 0.22,
      );
      // Thin crisp frosted-glass front bevel along the ledge rim.
      const drop = 0.11;
      pos.push(
        ax, ay, zRim,
        bx, by - drop, zRim,
        bx, by, zRim,
        ax, ay, zRim,
        ax, ay - drop, zRim,
        bx, by - drop, zRim,
      );
      uvs.push(
        ax * 0.22, 0,
        bx * 0.22, 0.12,
        bx * 0.22, 0,
        ax * 0.22, 0,
        ax * 0.22, 0.12,
        bx * 0.22, 0.12,
      );
    }
    if (pos.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhongMaterial({
      color: 0xdff8ff,
      specular: 0xffffff,
      shininess: 140,
      emissive: 0x3a96bf,
      emissiveIntensity: 0.22,
      map: getIceSheenTexture(),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const sheen = new THREE.Mesh(geo, mat);
    sheen.receiveShadow = true;
    sheen.renderOrder = 1;
    this.group.add(sheen);
    this.staticDisposables.push(
      () => geo.dispose(),
      () => mat.dispose(),
    );
  }

  private buildScenery() {
    const r = seededRng(42);
    const sim = this.sim;
    const biomes = this.biomes;
    const clearZones = vignetteClearZones(sim.level);
    const startX = sim.level.start.x;
    const campPineStyle: DecorStyle = { outline: 0.015, ink: biomeInk(biomes.at(startX)), castShadow: true };
    for (let i = 0; i < 6; i++) {
      const pine = makeTree(1.45 + 0.65 * Math.cos(i * 3), 0.32, 'pine', i, campPineStyle);
      pine.position.set(toX(startX - 390 - 86 * i), toY(sim.terrain.heightAt(startX - 390)), -3.9 - (i % 2));
      this.decor.add(pine);
    }
    const blocked = (x: number) =>
      sim.level.ponds.some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
      sim.level.chasms.some((c) => x > c.x1 - 30 && x < c.x2 + 30);
    const onIceNear = (x: number) => (sim.level.iceZones ?? []).some((z) => x > z.x1 - 14 && x < z.x2 + 14);
    const inCamp = (x: number) => x > startX - 275 && x < startX - 55;
    const last = sim.level.surface[sim.level.surface.length - 2].x;

    // A biome for each prop, a little jittered at the borders so the change isn't a straight line.
    const biomeNear = (x: number) => biomes.at(x + (r() - 0.5) * 1.6 * biomes.blend);
    /** Lean a tree away from the wind blowing down off the summit. */
    const windswept = (tree: THREE.Object3D, amount: number) => {
      const wrap = new THREE.Group();
      tree.rotation.y = r() * Math.PI * 2;
      wrap.add(tree);
      wrap.rotation.z = amount;
      return wrap;
    };
    /** A few bare rocks huddled together. */
    const outcrop = (scale: number, tone: number, variant: number, style: DecorStyle) => {
      const g = new THREE.Group();
      g.add(makeRock(scale, false, variant, tone, style));
      const extra = 1 + Math.floor(r() * 2);
      for (let k = 0; k < extra; k++) {
        const rock = makeRock(scale * (0.4 + r() * 0.3), false, variant + k + 1, tone, style);
        rock.position.set((r() < 0.5 ? -1 : 1) * scale * (0.5 + r() * 0.3), 0, (r() - 0.5) * 0.6);
        rock.rotation.y = r() * Math.PI * 2;
        g.add(rock);
      }
      return g;
    };

    // Trees, rocks, bushes and snow behind the gameplay lane, by biome.
    let idx = 0;
    let x = startX - 320;
    while (x < last) {
      idx++;
      const biome = biomeNear(x);
      const here = x;
      x += biome === 'meadow' ? 68 + r() * 82 : biome === 'alpine' ? 82 + r() * 105 : 78 + r() * 95;
      if (blocked(here)) continue;
      const y = toY(sim.terrain.heightAt(here)) - 0.05;
      const z = DECOR_BACK_Z + r() * (DECOR_FRONT_Z - DECOR_BACK_Z);
      // Keep base-camp clearing open near the foreground so tent/sign/campfire read cleanly.
      if (inCamp(here) && z > BACK_Z + 2.4) continue;
      // Keep handcrafted signs and vignettes unobstructed in the mid background lane.
      if (z > -4.9 && clearZones.some((zone) => Math.abs(here - zone.x) < zone.radius)) continue;
      // Far back silhouettes skip outlines and shadows (their shadows fall off the back slab edge).
      const farBack = z < -5.2;
      const style: DecorStyle = farBack
        ? { outline: false, castShadow: false }
        : { outline: 0.015, ink: biomeInk(biome), castShadow: true };

      const roll = r();
      const onIce = sim.terrain.isIceAt(here) || onIceNear(here);
      let obj: THREE.Object3D;
      let spin = true;
      let isClutter = farBack;
      if (onIce) {
        // Keep pure flat ice free of rooted trees/bushes; frame only the far back fringe with frosted rocks & drifts.
        if (z > -4.6) continue;
        obj = roll < 0.65 ? makeSnowyRock(0.75 + r() * 0.75, idx, style) : makeSnowDrift(0.85 + r() * 0.65, style);
      } else if (biome === 'meadow') {
        // Lush meadow: pines, birches and round broadleaf trees, berry bushes, mossy rocks, the odd stump.
        if (roll < 0.3) obj = makeTree(0.95 + r() * 0.75, 0.28 + r() * 0.08, 'pine', idx, style);
        else if (roll < 0.43) obj = makeTree(0.95 + r() * 0.6, 0.28 + r() * 0.08, 'birch', idx, style);
        else if (roll < 0.6) obj = makeBroadleafTree(0.95 + r() * 0.5, idx, style);
        else if (roll < 0.76) {
          obj = makeBush(0.85 + r() * 0.55, r() < 0.45, undefined, style);
          isClutter = true;
        } else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx, undefined, style);
        else {
          obj = makeStump(0.8 + r() * 0.45, style);
          isClutter = true;
        }
      } else if (biome === 'alpine') {
        // Alpine crags: sparse hardy pines bent by the wind, scrubby dry bushes, exposed rock outcrops.
        if (roll < 0.4) {
          obj = windswept(makeTree(0.8 + r() * 0.65, 0.28 + r() * 0.08, 'alpine', idx, style), 0.07 + r() * 0.1);
          spin = false;
        } else if (roll < 0.52) {
          obj = makeBush(0.65 + r() * 0.4, false, 0x7d9246, style);
          isClutter = true;
        } else obj = outcrop(0.75 + r() * 0.9, 0x9a9384, idx, style);
      } else {
        // High ridge: bare windswept trees, a few frost-dusted pines, snow-capped rocks and drifts.
        if (roll < 0.28) {
          obj = windswept(makeTree(0.7 + r() * 0.55, 0.28, 'dead', idx, style), 0.1 + r() * 0.12);
          spin = false;
        } else if (roll < 0.42) {
          obj = windswept(makeTree(0.7 + r() * 0.5, 0.28 + r() * 0.08, 'frosted', idx, style), 0.06 + r() * 0.08);
          spin = false;
        } else if (roll < 0.76) obj = makeSnowyRock(0.75 + r() * 0.8, idx, style);
        else {
          obj = makeSnowDrift(0.9 + r() * 0.7, style);
          isClutter = true;
        }
      }
      obj.position.set(toX(here), y, z);
      if (spin) obj.rotation.y = r() * Math.PI * 2;
      (isClutter ? this.clutterDecor : this.decor).add(obj);
    }

    // Ground cover: wildflowers in the meadow, dry tufts on the crags, frosted straw and snow on the ridge.
    for (let x = startX - 280; x < last - 120; x += 22 + r() * 36) {
      if (blocked(x) || onIceNear(x)) continue;
      const biome = biomeNear(x);
      if (biome === 'alpine' && r() < 0.3) continue;
      if (biome === 'ridge' && r() < 0.55) continue;
      const y = toY(sim.terrain.heightAt(x)) - 0.03;
      const front = r() >= 0.7;
      const z = front ? FRONT_Z - 0.45 - r() * 0.45 : BACK_Z + 1.2 + r() * 4.4;
      const driftStyle: DecorStyle =
        z < -5.2 ? { outline: false, castShadow: false } : { outline: 0.015, ink: biomeInk(biome), castShadow: true };
      let tuft: THREE.Object3D;
      if (biome === 'meadow') tuft = r() < 0.5 ? makeFlowers(1.35 + r() * 0.5) : makeGrassTuft(0.8 + r() * 0.55);
      else if (biome === 'alpine') tuft = makeGrassTuft(0.75 + r() * 0.5, r() < 0.5 ? 0xa2a851 : 0x8f9a48);
      // Drifts stay out of the lanes where Gary, shrines and graves stand.
      else if (r() < 0.35 && (front || z < DECOR_FRONT_Z)) tuft = makeSnowDrift(0.45 + r() * 0.35, driftStyle);
      else tuft = makeGrassTuft(0.65 + r() * 0.4, 0xcfc89c);
      tuft.position.set(toX(x), y, z);
      tuft.rotation.y = r() * Math.PI * 2;
      this.clutterDecor.add(tuft);
    }

    // Low foreground rocks and occasional bushes in front of the lane for 2.5D diorama depth.
    let fgIdx = 0;
    for (let x = startX - 200; x < last; x += 240 + r() * 280) {
      fgIdx++;
      if (blocked(x) || onIceNear(x)) continue;
      const biome = biomeNear(x);
      const fgStyle: DecorStyle = { outline: 0.016, ink: biomeInk(biome), castShadow: true };
      const scale = 0.4 + r() * 0.38;
      let prop: THREE.Object3D;
      if (biome === 'meadow')
        prop = r() < 0.3 ? makeBush(0.5 + r() * 0.25, r() < 0.5, undefined, fgStyle) : makeRock(scale, r() < 0.6, fgIdx, undefined, fgStyle);
      else if (biome === 'alpine') prop = makeRock(scale, false, fgIdx, 0x9a9384, fgStyle);
      else prop = r() < 0.6 ? makeSnowyRock(scale, fgIdx, fgStyle) : makeSnowDrift(scale * 1.2, fgStyle);
      prop.position.set(toX(x), toY(sim.terrain.heightAt(x)) - 0.06, FRONT_Z - 0.6 - r() * 0.5);
      prop.rotation.y = r() * Math.PI * 2;
      this.clutterDecor.add(prop);
    }
  }

  private sampleCloudLaneY(wx: number): number {
    const profile = this.cloudProfile;
    const n = profile.length;
    if (n === 0) return 0;
    const t = THREE.MathUtils.clamp((wx - this.cloudMinX) / this.cloudSpan, 0, 1) * (n - 1);
    const i = Math.min(n - 2, Math.floor(t));
    return THREE.MathUtils.lerp(profile[i], profile[i + 1], t - i);
  }

  private updateClouds() {
    const wrap = THREE.MathUtils.euclideanModulo;
    for (const batch of this.cloudBatches) {
      const count = batch.inst.count;
      for (let i = 0; i < count; i++) {
        const c = batch.defs[i];
        const x = this.cloudMinX + wrap(c.baseX - this.cloudMinX + this.cloudDrift, this.cloudSpan);
        const y = this.sampleCloudLaneY(x) + c.yOffset;
        _cloudPos.set(x, y, c.z);
        _cloudScale.setScalar(c.scale);
        _cloudMat.compose(_cloudPos, _cloudQuat, _cloudScale);
        batch.inst.setMatrixAt(i, _cloudMat);
      }
      batch.inst.instanceMatrix.needsUpdate = true;
    }
  }

  private buildBackdrop() {
    const r = seededRng(3);
    const minX = this.sim.level.surface[1].x;
    const maxX = this.sim.level.surface[this.sim.level.surface.length - 2].x;
    const startWorldX = toX(minX) - 55;
    const endWorldX = toX(maxX) + 55;
    const count = Math.max(12, Math.ceil((endWorldX - startWorldX) / 20));
    this.cloudMinX = startWorldX;
    this.cloudSpan = Math.max(endWorldX - startWorldX, count * 20 + 12);
    this.cloudDrift = 0;

    // Precompute a smooth 16-sample elevation profile so drifting clouds track mountain altitude without bobbing.
    const samples = 16;
    this.cloudProfile = [];
    for (let s = 0; s < samples; s++) {
      const wx = this.cloudMinX + (this.cloudSpan * s) / (samples - 1);
      const sx = THREE.MathUtils.clamp(fromX(wx), minX, maxX);
      this.cloudProfile.push(toY(this.sim.terrain.heightAt(sx)));
    }

    const byVariant: [CloudDef[], CloudDef[]] = [[], []];
    for (let i = 0; i < count; i++) {
      const x = startWorldX + i * 20 + r() * 12;
      const scale = 2.5 + r() * 2.2;
      const yOffset = 14 + r() * 18;
      const z = -125 - r() * 40;
      byVariant[i % 2].push({ baseX: x, yOffset, z, scale });
    }

    // Batch all 12–30 clouds into at most 2 InstancedMesh draw calls sharing this.cloudMat.
    for (let v = 0; v < 2; v++) {
      const defs = byVariant[v];
      if (defs.length === 0) continue;
      const geo = buildCloudVariantGeo(v);
      if (!geo) continue;
      const inst = new THREE.InstancedMesh(geo, this.cloudMat, defs.length);
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.frustumCulled = false;
      this.group.add(inst);
      this.cloudBatches.push({ inst, defs });
      this.staticDisposables.push(
        () => geo.dispose(),
        () => inst.dispose(),
      );
    }
    this.updateClouds();
  }

  private buildLandmarks() {
    // The sun itself is drawn by SunView (it keeps its place on screen rather than in the world).
    const { start, summitX } = this.sim.level;

    // Base Camp: hiker tent, backpack, crackling campfire, and signpost behind Gary's start.
    const sign = makeSign('BASE CAMP');
    sign.position.set(toX(start.x - 140), toY(this.sim.terrain.heightAt(start.x - 140)), -1.2);
    this.group.add(sign);
    if (typeof sign.userData.dispose === 'function') this.staticDisposables.push(sign.userData.dispose as () => void);

    const tentX = start.x - 235;
    const tent = makeCampTent();
    tent.position.set(toX(tentX), toY(this.sim.terrain.heightAt(tentX)) - 0.04, -2.5);
    tent.rotation.y = 0.38;
    this.decor.add(tent);

    const packX = start.x - 185;
    const pack = makeCampPack();
    pack.position.set(toX(packX), toY(this.sim.terrain.heightAt(packX)) - 0.02, -1.9);
    pack.rotation.y = 0.55;
    this.decor.add(pack);

    const fireX = start.x - 85;
    const campfire = makeCampfire();
    campfire.position.set(toX(fireX), toY(this.sim.terrain.heightAt(fireX)) - 0.02, -2.1);
    this.group.add(campfire);
    const campFlame = campfire.getObjectByName('flame');
    if (campFlame) this.staticFlames.push(campFlame);

    // Planted a step before the finish and well back in its own lane, so it frames Gary when he wins instead of
    // sitting on top of him. Its pennant streams away from him, in the wind coming down off the summit (the same wind
    // that bends the trees up here).
    const flagX = summitX - SUMMIT_FLAG_BACK_PX;
    const { group: summitFlag, flag } = makeSummitFlag();
    summitFlag.position.set(toX(flagX), toY(this.sim.terrain.heightAt(flagX)), SUMMIT_FLAG_Z);
    summitFlag.rotation.y = Math.PI;
    this.group.add(summitFlag);
    this.flag = flag;
    this.vignettes = buildVignettes(this.sim, this.group, this.decor, this.biomes);
    this.staticDisposables.push(() => this.vignettes.dispose());
  }

  // ------------------------------------------------------------------ dynamic

  onEvents(events: SimEvent[]) {
    for (const e of events) {
      if (e.type === 'gust') {
        // Flip sim Y into world Y (up) so blades bend in the visible gust direction.
        applyGrassGust(this.grassUniforms, toX(e.x), toY(e.y), e.dx, -e.dy, e.strength);
      }
    }
  }

  /** Tint what the time of day reaches in the static world: clouds and the cliff cutaway pick up the sky's light. */
  applyAtmosphere(a: Atmosphere) {
    this.cloudMat.color.copy(a.cloud);
    this.cloudMat.emissive.copy(a.cloudGlow);
    this.cliff.applyAtmosphere(a);
  }

  update(dt: number, t: number, alpha = 1) {
    this.grassUniforms.breeze.value = t;
    decayGrassGust(this.grassUniforms, dt);
    this.vignettes.update(t);
    const sim = this.sim;
    // Each hazard's moving part: made when the hazard appears, dropped when it's gone.
    const seen = this.seenHazards;
    seen.clear();
    for (const h of sim.hazards) {
      seen.add(h.id);
      let f = this.followers.get(h.id);
      if (!f) {
        const follow = viewOf(h).follow;
        if (!follow) continue;
        f = follow(h, this.biomes);
        this.followers.set(h.id, f);
        this.dynamic.add(f.object);
      }
      f.update(sim, dt, t, alpha);
    }
    for (const [id, f] of this.followers) {
      if (!seen.has(id)) {
        this.dynamic.remove(f.object);
        f.dispose?.();
        this.followers.delete(id);
      }
    }
    this.pillarView.update(sim.powers.pillars, sim.now, t, this.biomes);
    this.markers.update(sim, t);

    while (this.shrineCount < sim.shrines.length) {
      const s = sim.shrines[this.shrineCount++];
      const m = makeShrine(s.power, s.x, this.biomes);
      this.plant(m, s.x, toY(s.y), SHRINE_Z);
      this.dynamic.add(m);
      const flame = m.getObjectByName('flame');
      if (flame) this.flames.push(flame);
      const spinner = m.getObjectByName('spinner');
      if (spinner) this.spinners.push(spinner);
    }
    while (this.graveCount < sim.graves.length) {
      const gr = sim.graves[this.graveCount++];
      const m = makeGrave(gr.kind, gr.x, this.biomes);
      this.plant(m, gr.x, toY(gr.y) - 0.05, GRAVE_Z + (Math.random() * 2 - 1) * GRAVE_Z_SPREAD);
      this.dynamic.add(m);
    }
    for (const f of this.flames) {
      f.scale.set(1 + Math.sin(t * 17) * 0.15, 1 + Math.sin(t * 11) * 0.25, 1);
    }
    for (const sp of this.spinners) sp.rotation.z -= dt * 4.5;
    for (const f of this.staticFlames) {
      f.scale.set(1 + Math.sin(t * 15) * 0.12, 1 + Math.sin(t * 10) * 0.2, 1 + Math.cos(t * 13) * 0.12);
    }
    this.cloudDrift += dt * 0.25;
    this.updateClouds();
    this.flag.rotation.y = Math.sin(t * 3) * 0.22;
  }

  /** Stand a flat-bottomed prop at sim x, sunk just enough that its downhill edge still touches a slope. */
  private plant(m: THREE.Object3D, x: number, y: number, z: number) {
    const halfWidth = _plantBox.setFromObject(m).getSize(_plantSize).x / 2;
    m.position.set(toX(x), y - halfWidth * Math.abs(Math.tan(this.sim.slopeAt(x))), z);
  }
}
