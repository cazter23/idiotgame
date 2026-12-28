import { resort } from '../sim/levels/resort';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getLevel, type LevelDef } from '../sim/level';
import type { Sim } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { bakeStatic } from './bake';
import { BiomeMap, type BiomePalette } from './biomes';
import { fromX, toX, toY } from './coords';
import { toon, toonRamp, toonVertexColors } from './materials';
import { seededRng } from './rng';
import { resolveTheme, type LandmarkStyle } from './themes';

type QualityLevel = 'low' | 'medium' | 'high';
const _smokePos = new THREE.Vector3();
const _smokeScale = new THREE.Vector3();
const _smokeQuat = new THREE.Quaternion();
const _smokeMat = new THREE.Matrix4();
const midgroundByScene = new WeakMap<THREE.Scene, MidgroundView>();

const VOLCANO_PUFF_COUNT = 8;
const VOLCANO_PUFF_PERIOD = 13;
const VOLCANO_PUFF_LIFE = 5;
const STEAM_PUFF_COUNT = 24;

/** Forward WorldView quality preset changes to the MidgroundView registered on the same scene. */
export function setMidgroundQualityForScene(scene: THREE.Scene, q: QualityLevel) {
  midgroundByScene.get(scene)?.setQuality(q);
}

/** Forward reducedMotion changes to the MidgroundView registered on the same scene. */
export function setMidgroundReducedMotionForScene(scene: THREE.Scene, rm: boolean) {
  midgroundByScene.get(scene)?.setReducedMotion(rm);
}

function buildRidgeBand(
  sim: Sim,
  biomes: BiomeMap,
  opts: {
    startX: number;
    endX: number;
    stepX: number;
    z: number;
    depth: number;
    baseDrop: number;
    heightAt: (simX: number) => number;
    topPalette: BiomePalette;
    lowPalette: BiomePalette;
    mat: THREE.MeshToonMaterial;
    ridgeStyle?: 'alpine' | 'timber' | 'glacier' | 'volcanic';
  },
) {
  const minDomain = sim.level.surface[1].x;
  const maxDomain = sim.level.surface[sim.level.surface.length - 2].x;
  // Smooth over narrow crevasse drops so distant mountain ridges flow continuously behind ravines.
  const rawTerrainAt = (sx: number) => toY(sim.terrain.heightAt(THREE.MathUtils.clamp(sx, minDomain, maxDomain)));
  // The chairlift gap is wider than the smoothing kernel. Span it with a
  // recessed valley so the far ridge does not echo the vertical collision walls.
  const lift = resort.rides[1];
  const terrainAt = (sx: number) => {
    if (opts.ridgeStyle === 'glacier' && sx >= lift.x && sx <= lift.end) {
      const u = (sx - lift.x) / (lift.end - lift.x);
      return THREE.MathUtils.lerp(rawTerrainAt(lift.x), rawTerrainAt(lift.end), u) - 8 * Math.sin(Math.PI * u);
    }
    return Math.max(rawTerrainAt(sx), (rawTerrainAt(sx - 360) + rawTerrainAt(sx + 360)) * 0.5);
  };

  const pts: [number, number][] = [];
  let minY = Infinity;
  for (let sx = opts.startX; sx <= opts.endX; sx += opts.stepX) {
    const wy = terrainAt(sx) + opts.heightAt(sx);
    pts.push([toX(sx), wy]);
    if (wy < minY) minY = wy;
  }
  const bottomY = minY - opts.baseDrop;
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], bottomY);
  for (const [wx, wy] of pts) shape.lineTo(wx, wy);
  shape.lineTo(pts[pts.length - 1][0], bottomY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: opts.depth, bevelEnabled: false });
  geo.translate(0, 0, opts.z - opts.depth * 0.5);
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const topC = new THREE.Color();
  const lowC = new THREE.Color();
  const magmaGlow = new THREE.Color(0x7a2418);
  const timberMist = new THREE.Color(0x63557a);
  const glacierCrevasse = new THREE.Color(0x1f628a);
  const out = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wy = pos.getY(i);
    const sx = fromX(wx);
    const crest = terrainAt(sx) + opts.heightAt(sx);
    const depthFrac = THREE.MathUtils.clamp((crest - wy) / (opts.baseDrop * 0.85), 0, 1);
    biomes.color(sx, opts.topPalette, topC);
    biomes.color(sx, opts.lowPalette, lowC);
    out.copy(topC).lerp(lowC, depthFrac);
    if (opts.ridgeStyle === 'volcanic') {
      // Subtle molten caldera underglow rising up the lower volcanic cliff face in Zones 2-3!
      const zoneW = THREE.MathUtils.smoothstep(sx, biomes.alpineX - 300, biomes.alpineX + 900);
      const glowW = THREE.MathUtils.smoothstep(depthFrac, 0.35, 0.92) * zoneW * 0.42;
      out.lerp(magmaGlow, glowW);
    } else if (opts.ridgeStyle === 'timber') {
      // Cool twilight gorge mist pooling down in the Pacific Northwest timber valleys.
      const mistW = THREE.MathUtils.smoothstep(depthFrac, 0.38, 0.94) * 0.34;
      out.lerp(timberMist, mistW);
    } else if (opts.ridgeStyle === 'glacier') {
      // Crisp sunlit snow crest highlight + deep turquoise glacial crevasse shading below.
      const crevW = THREE.MathUtils.smoothstep(depthFrac, 0.3, 0.9) * 0.36;
      out.lerp(glacierCrevasse, crevW);
    }
    colors.set([out.r, out.g, out.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, opts.mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Un-outlined, non-shadowing midground ridges tucked below the Panorama peaks
 * and summit sun, plus an optional animated waterfall, baked lookout tower, and a
 * batched two-layer drifting cloud sea below the summit ridge.
 */
export class MidgroundView {
  private group = new THREE.Group();
  private nearMat = toonVertexColors();
  private farMat = toonVertexColors();
  private cloudSeaMat = toon(0xffffff, { emissive: 0x9ab0c4 }).clone();
  private nearClouds: THREE.Mesh | null = null;
  private farClouds: THREE.Mesh | null = null;
  private waterfallTime = { value: 0 };
  private mistMesh: THREE.Mesh | null = null;
  private mistBaseY = 0;
  private decorGroup: THREE.Group | null = null;
  private cableCar: THREE.Group | null = null;
  private cableFrom = new THREE.Vector3();
  private cableTo = new THREE.Vector3();
  private cabinSmoke: THREE.InstancedMesh | null = null;
  private cabinSmokeOrigin = new THREE.Vector3();
  private volcanoPuff: THREE.InstancedMesh | null = null;
  private volcanoPuffMat: THREE.MeshToonMaterial | null = null;
  private volcanoPuffOrigins: THREE.Vector3[] = [];
  private steamPlumes: THREE.InstancedMesh | null = null;
  private steamOrigins: THREE.Vector3[] = [];
  private steamMode: 'volcanic' | 'timber' | 'glacier' = 'volcanic';
  private quality: QualityLevel = 'high';
  private reducedMotion = false;
  private levelId = '';
  private levelRef: LevelDef | null = null;
  private lookKey = '';
  private fogMaterials: { mat: THREE.MeshToonMaterial; baseColor: THREE.Color; baseEmissive: THREE.Color; pull: number }[] = [];
  private mgMatCache = new Map<string, THREE.MeshToonMaterial>();
  private disposables: (() => void)[] = [];

  /** Create or reuse a per-mountain midground material that dynamically fog-washes toward atmosphere fog (never mutates shared foreground toon cache). */
  private mgMat(hex: number, opts?: { emissive?: number; pull?: number }): THREE.MeshToonMaterial {
    const emissive = opts?.emissive ?? 0x000000;
    const pull = opts?.pull ?? 1.08;
    const key = `${hex}:${emissive}:${pull}`;
    let mat = this.mgMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshToonMaterial({
        color: hex,
        gradientMap: toonRamp,
        ...(emissive !== 0 ? { emissive } : {}),
      });
      this.mgMatCache.set(key, mat);
      this.fogMaterials.push({
        mat,
        baseColor: new THREE.Color(hex),
        baseEmissive: new THREE.Color(emissive),
        pull,
      });
      this.disposables.push(() => mat!.dispose());
    }
    return mat;
  }

  private mgMesh(geo: THREE.BufferGeometry, hex: number, opts?: { emissive?: number; pull?: number }): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.mgMat(hex, opts));
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }

  constructor(scene: THREE.Scene, sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes), build = true) {
    scene.add(this.group);
    this.group.name = 'midgroundView';
    midgroundByScene.set(scene, this);
    if (build) this.build(sim, biomes);
  }

  /** Hide non-essential distant spur clutter on low quality while keeping ridge bands and landmarks intact. */
  setQuality(q: QualityLevel) {
    this.quality = q;
    if (this.decorGroup) this.decorGroup.visible = q !== 'low';
    if (this.volcanoPuff && (q === 'low' || this.reducedMotion)) {
      this.volcanoPuff.visible = false;
      this.volcanoPuff.count = 0;
    }
    if (this.steamPlumes && (q === 'low' || this.reducedMotion)) {
      this.steamPlumes.visible = false;
      this.steamPlumes.count = 0;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    if (this.volcanoPuff && reducedMotion) {
      this.volcanoPuff.visible = false;
      this.volcanoPuff.count = 0;
    }
    if (this.steamPlumes && reducedMotion) {
      this.steamPlumes.visible = false;
      this.steamPlumes.count = 0;
    }
  }

  private levelLookKey(sim: Sim): string {
    const o = sim.level.themeOverrides;
    const m = sim.level.midground;
    return `${sim.level.visualTheme ?? 'sunny'}|${o?.palette ?? ''}|${o?.backdrop ?? ''}|${o?.waterfallKind ?? ''}|${o?.snowy ?? ''}|${m?.waterfallX ?? ''}|${m?.towerX ?? ''}|${m?.cabinX ?? ''}|${m?.cableCar?.x1 ?? ''}|${m?.cableCar?.x2 ?? ''}|${sim.level.biomes.alpineX}|${sim.level.biomes.ridgeX}`;
  }

  /** Rebuild midground ridges and landmarks when switching to a different mountain or look. */
  setSim(sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides)) {
    const nextLook = this.levelLookKey(sim);
    const sameLevel = sim.level.id === this.levelId && (Boolean(getLevel(sim.level.id)) || sim.level === this.levelRef);
    if (sameLevel && nextLook === this.lookKey) return;
    this.clearStatic();
    this.build(sim, biomes);
  }

  /** Force-rebuild midground static geometry (e.g. after WebGL context restoration). */
  rebuildStatic(sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides)) {
    if (!this.levelId) return;
    this.clearStatic();
    this.build(sim, biomes);
  }

  private clearStatic() {
    for (const fn of this.disposables) fn();
    this.disposables.length = 0;
    this.fogMaterials.length = 0;
    this.mgMatCache.clear();
    this.group.clear();
    this.nearClouds = null;
    this.farClouds = null;
    this.mistMesh = null;
    this.decorGroup = null;
    this.cableCar = null;
    this.cabinSmoke = null;
    this.volcanoPuff = null;
    this.volcanoPuffMat = null;
    this.volcanoPuffOrigins.length = 0;
    this.steamPlumes = null;
    this.steamOrigins.length = 0;
  }

  private addBaked(root: THREE.Object3D, chunkWidth: number) {
    const baked = bakeStatic(root, chunkWidth);
    this.group.add(baked);
    this.disposables.push(() => {
      baked.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
    });
    return baked;
  }

  private build(sim: Sim, biomes: BiomeMap) {
    this.levelId = sim.level.id;
    this.levelRef = sim.level;
    this.lookKey = this.levelLookKey(sim);
    const minDomain = sim.level.surface[1].x;
    const maxDomain = sim.level.surface[sim.level.surface.length - 2].x;
    const terrainAt = (sx: number) => toY(sim.terrain.heightAt(THREE.MathUtils.clamp(sx, minDomain, maxDomain)));
    const waterfallX = sim.level.midground?.waterfallX;
    const towerX = sim.level.midground?.towerX;
    const dropStart = biomes.ridgeX - 400;
    const dropEnd = Math.max(dropStart + 200, sim.level.summitX - 450);

    const mg = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).midground;
    // The floating campus has its own parallax skyline and open space below the decks.
    if (mg.landmarkStyle === 'celestial') return;
    const isVolcanic = mg.landmarkStyle === 'volcanic';
    const isTimber = mg.landmarkStyle === 'timber';
    const isGlacier = mg.landmarkStyle === 'glacier';
    const ridgeStyle: 'alpine' | 'timber' | 'glacier' | 'volcanic' = isVolcanic
      ? 'volcanic'
      : isTimber
        ? 'timber'
        : isGlacier
          ? 'glacier'
          : 'alpine';
    const extraLavaFalls: number[] = [];
    if (mg.waterfallKind === 'lava') {
      for (const fx of [5520, 8360, 10220]) {
        if (fx <= minDomain + 400 || fx >= maxDomain - 400) continue;
        if (waterfallX !== undefined && Math.abs(fx - waterfallX) < 260) continue;
        if (towerX !== undefined && Math.abs(fx - towerX) < 220) continue;
        extraLavaFalls.push(fx);
      }
    }

    // Frame ridges above the camera's BACK_Z=-7 occlusion ray while tapering gracefully below the summit sun.
    // Volcanic, timber, and glacier themes each get bespoke ridge silhouettes instead of reusing Sunny's smooth hills!
    const nearHeight = (sx: number) => {
      if (mg.landmarkStyle === 'desert') return -12;
      const ridgeDrop = THREE.MathUtils.smoothstep(sx, dropStart, dropEnd);
      let bluff = waterfallX !== undefined ? 2.1 * Math.exp(-(((sx - waterfallX) / 150) ** 2)) : 0;
      for (const fx of extraLavaFalls) {
        bluff = Math.max(bluff, 1.85 * Math.exp(-(((sx - fx) / 145) ** 2)));
      }
      if (isVolcanic) {
        const raw = Math.sin(sx * 0.0031 + 0.4) * 1.1 + Math.cos(sx * 0.0079) * 0.65;
        const stepped = Math.round(raw * 2.1) / 2.1;
        const tooth = Math.abs(((sx * 0.0042) % 2) - 1) * 0.65;
        return -2.7 + stepped + tooth + bluff - ridgeDrop * 2.4 - 4.7 * (1 - THREE.MathUtils.smoothstep(sx, 500, 1900));
      }
      if (isTimber) {
        // Broad terraced granite bluffs & notched river gorges for Pacific Northwest timber highlands
        const plateau = Math.tanh(Math.sin(sx * 0.0024 + 0.8) * 1.9) * 1.15;
        const notch = -Math.pow(Math.max(0, Math.sin(sx * 0.0046 + 1.2)), 4) * 1.1;
        const crag = Math.cos(sx * 0.0092) * 0.34;
        return -1.52 + plateau + notch + crag + bluff - ridgeDrop * 1.55;
      }
      if (isGlacier) {
        // Sharp faceted glacial arêtes & crystalline snow cornices (zero soft rolling pastures!)
        const triA = (Math.abs((((sx * 0.0026) % 2) + 2) % 2 - 1) - 0.5) * 2.15;
        const triB = (Math.abs((((sx * 0.0063 + 0.7) % 2) + 2) % 2 - 1) - 0.5) * 1.05;
        return -2.05 + triA + triB + bluff - ridgeDrop * 1.55;
      }
      return -0.65 + Math.sin(sx * 0.0029 + 0.5) * 0.72 + Math.cos(sx * 0.0067) * 0.35 + bluff - ridgeDrop * 1.65;
    };
    const farHeight = (sx: number) => {
      if (mg.landmarkStyle === 'desert') return -12;
      const ridgeDrop = THREE.MathUtils.smoothstep(sx, dropStart, dropEnd);
      if (isVolcanic) {
        const raw = Math.sin(sx * 0.0024 + 1.6) * 1.45 + Math.cos(sx * 0.0061 + 0.3) * 0.85;
        const jagged = Math.round(raw * 1.8) / 1.8;
        return -4 + jagged - ridgeDrop * 3 - 6 * (1 - THREE.MathUtils.smoothstep(sx, 500, 1900));
      }
      if (isTimber) {
        const massif = Math.tanh(Math.sin(sx * 0.0019 + 2.1) * 2.1) * 1.48;
        const shoulder = Math.cos(sx * 0.0056 + 0.4) * 0.62;
        return -2.28 + massif + shoulder - ridgeDrop * 2.05;
      }
      if (isGlacier) {
        const hornA = (Math.abs((((sx * 0.0021 + 0.4) % 2) + 2) % 2 - 1) - 0.5) * 2.95;
        const hornB = (Math.abs((((sx * 0.0052 + 1.3) % 2) + 2) % 2 - 1) - 0.5) * 1.25;
        return -2.83 + hornA + hornB - ridgeDrop * 2.05;
      }
      return -1.85 + Math.sin(sx * 0.0022 + 1.8) * 1.05 + Math.cos(sx * 0.0051 + 0.3) * 0.5 - ridgeDrop * 2.2;
    };

    const nearBand = buildRidgeBand(sim, biomes, {
      startX: minDomain - 1000,
      endX: maxDomain + 800,
      stepX: isVolcanic || isGlacier ? 85 : isTimber ? 95 : 120,
      z: -27,
      depth: 8,
      baseDrop: 20,
      heightAt: nearHeight,
      topPalette: mg.nearTop,
      lowPalette: mg.nearLow,
      mat: this.nearMat,
      ridgeStyle,
    });
    const farBand = buildRidgeBand(sim, biomes, {
      startX: minDomain - 1400,
      endX: maxDomain + 1200,
      stepX: isVolcanic || isGlacier ? 120 : isTimber ? 140 : 180,
      z: -48,
      depth: 10,
      baseDrop: 28,
      heightAt: farHeight,
      topPalette: mg.farTop,
      lowPalette: mg.farLow,
      mat: this.farMat,
      ridgeStyle,
    });
    this.group.add(nearBand, farBand);
    this.disposables.push(
      () => nearBand.geometry.dispose(),
      () => farBand.geometry.dispose(),
    );

    // Distant low-poly pines (or palms) and alpine crag teeth along the near spur crest (no outlines/shadows).
    const r = seededRng(229);
    const decor = new THREE.Group();
    const coneBot = new THREE.ConeGeometry(0.62, 1.25, 6);
    const coneMid = new THREE.ConeGeometry(0.48, 1.1, 6);
    const coneTop = new THREE.ConeGeometry(0.32, 0.92, 6);
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.5, 5);
    const palmTrunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 1.5, 5);
    const palmLeafGeo = new THREE.SphereGeometry(0.42, 6, 5);
    const cragGeo = new THREE.ConeGeometry(0.85, 2.2, 4);
    const butteGeo = new THREE.CylinderGeometry(0.45, 0.88, 2.1, 6);
    const hexSpireGeo = new THREE.CylinderGeometry(0.32, 0.44, 2.3, 6);
    const cabanaBodyGeo = new THREE.BoxGeometry(1.35, 0.72, 0.92);
    const cabanaRoofGeo = new THREE.ConeGeometry(1.12, 0.62, 4);
    const emberDotGeo = new THREE.OctahedronGeometry(0.28, 0);
    const graniteSlabGeo = new THREE.CylinderGeometry(0.42, 0.98, 2.0, 6);
    const mapleCanopyGeo = new THREE.DodecahedronGeometry(0.68, 0);
    const iceFinGeo = new THREE.ConeGeometry(0.46, 2.35, 4);
    const meadowPineMat = this.mgMat(mg.meadowPineColor);
    const alpinePineMat = this.mgMat(mg.alpinePineColor);
    const trunkMat = this.mgMat(0x56463b);
    const alpineCragMat = this.mgMat(mg.alpineCragColor);
    const ridgeCragMat = this.mgMat(mg.ridgeCragColor);
    const basaltDarkMat = this.mgMat(0x3a2e3e);
    const basaltMidMat = this.mgMat(0x4c3f52);
    const thatchMat = this.mgMat(0xb8863c);
    const cabanaGlowMat = this.mgMat(0xffa83c, { emissive: 0xff6a18, pull: 0.92 });
    const autumnMapleMats = [this.mgMat(0xb85838), this.mgMat(0xc9823c), this.mgMat(0x96403c), this.mgMat(0xc26e3a)];
    const redwoodMat = this.mgMat(0x3b536e);
    const timberWallMat = this.mgMat(0x6e5042);
    const timberRoofMat = this.mgMat(0x824442);
    const warmWinMat = this.mgMat(0xffd76e, { emissive: 0xffa82c, pull: 0.9 });
    const graniteMat = this.mgMat(0x656a82);
    const graniteDarkMat = this.mgMat(0x4f546e);
    const snowCapMat = this.mgMat(0xdceef8);
    const glacierIceMat = this.mgMat(0x7ccce6);
    const glacierIceDeepMat = this.mgMat(0x498cb0);
    const chaletWallMat = this.mgMat(0x5e4d4e);
    const skiPoleRedMat = this.mgMat(0xc45858);

    if (isTimber) {
      // A continuous fir line breaks up the straight edges of the extruded ridge.
      // Keep its seed independent from the cabins and cable car.
      const grove = seededRng(823);
      const needles = this.mgMat(0x234758, { pull: 0.53 });
      for (let sx = minDomain - 500; sx < biomes.ridgeX; sx += 21 + grove() * 23) {
        if (waterfallX !== undefined && Math.abs(sx - waterfallX) < 115) continue;
        const y = terrainAt(sx) + nearHeight(sx) - 0.55;
        const h = (1.1 + grove() ** 2 * 2.2) * (0.9 + Math.sin(sx * 0.014) * 0.27);
        const z = -22.8 + grove() * 0.9;
        for (let tier = 0; tier < 3; tier++) {
          const fir = new THREE.Mesh(coneBot, needles);
          const w = h * (0.33 - tier * 0.065);
          fir.scale.set(w, h * 0.42, w);
          fir.position.set(toX(sx), y + h * (0.2 + 0.24 * tier), z);
          decor.add(fir);
        }
      }
    }

    // Keep Sunny's calm midground rhythm so silhouettes never crowd the playable slope lip.
    const stepMin = 112;
    const stepRand = 140;
    for (let sx = minDomain - 500; sx < maxDomain + 200; sx += stepMin + r() * stepRand) {
      // Keep clear sightline around waterfalls and lookout tower.
      if (waterfallX !== undefined && Math.abs(sx - waterfallX) < 150) continue;
      if (extraLavaFalls.some((fx) => Math.abs(sx - fx) < 140)) continue;
      if (towerX !== undefined && Math.abs(sx - towerX) < 170) continue;
      const b = biomes.at(sx);
      // Sample flanking terrain so steep ridge drops never leave cone/crag bases hanging above the slope.
      const yMin = Math.min(
        terrainAt(sx) + nearHeight(sx),
        terrainAt(sx - 45) + nearHeight(sx - 45),
        terrainAt(sx + 45) + nearHeight(sx + 45),
      );
      const y = yMin - 0.55;
      const z = -24.2 - r() * 6.4;
      if (isTimber) {
        // Pacific Northwest Autumn Timber Reserve: flaming multi-lobe maple groves, towering slender redwoods,
        // warm-lit timber bunkhouses/water-towers, and stepped granite monolith bluffs!
        const pick = r();
        const cluster = new THREE.Group();
        const s = 0.95 + r() * 0.68;
        if (b !== 'ridge' && pick < 0.18) {
          // Distant timber ranger bunkhouse or logging water-tower with warm glowing lantern windows
          if (r() < 0.55) {
            const body = new THREE.Mesh(cabanaBodyGeo, timberWallMat);
            body.scale.set(1.12, 1.05, 0.92);
            body.position.y = 0.72;
            const roof = new THREE.Mesh(cabanaRoofGeo, timberRoofMat);
            roof.scale.set(1.15, 0.95, 1.08);
            roof.rotation.y = Math.PI / 4;
            roof.position.y = 1.44;
            const winL = new THREE.Mesh(emberDotGeo, warmWinMat);
            winL.scale.set(0.72, 0.72, 0.45);
            winL.position.set(-0.34, 0.75, 0.44);
            const winR = new THREE.Mesh(emberDotGeo, warmWinMat);
            winR.scale.set(0.72, 0.72, 0.45);
            winR.position.set(0.34, 0.75, 0.44);
            cluster.add(body, roof, winL, winR);
          } else {
            // Timber logging water-tower on trestle stilts
            for (const lx of [-0.36, 0.36]) {
              const leg = new THREE.Mesh(palmTrunkGeo, trunkMat);
              leg.scale.set(1.1, 0.95, 1.1);
              leg.position.set(lx, 0.68, 0);
              cluster.add(leg);
            }
            const tank = new THREE.Mesh(hexSpireGeo, timberWallMat);
            tank.scale.set(1.6, 0.48, 1.6);
            tank.position.y = 1.82;
            const cap = new THREE.Mesh(cabanaRoofGeo, timberRoofMat);
            cap.scale.set(0.86, 0.85, 0.86);
            cap.position.y = 2.58;
            cluster.add(tank, cap);
          }
        } else if (b === 'ridge' || (b === 'alpine' && pick > 0.62)) {
          // Craggy tapered Pacific Northwest granite tors & tilted rock outcrops (natural organic profile, never boxy!)
          for (const [ox, hMul, wMul, tilt, dark] of [
            [0, 1.08, 1.05, 0.08, false],
            [-0.78, 0.72, 0.88, -0.22, true],
            [0.74, 0.64, 0.82, 0.26, true],
          ] as const) {
            const tor = new THREE.Mesh(graniteSlabGeo, dark ? graniteDarkMat : graniteMat);
            tor.scale.set(wMul, hMul, wMul * 0.85);
            tor.position.set(ox, hMul * 0.76, 0);
            tor.rotation.set(0, r() * Math.PI, tilt);
            cluster.add(tor);
          }
        } else {
          // Mixed flaming deciduous autumn maple clusters + towering slender Pacific redwoods!
          const count = 2 + Math.floor(r() * 3);
          for (let k = 0; k < count; k++) {
            const sub = new THREE.Group();
            const isRedwood = b === 'alpine' ? r() < 0.62 : r() < 0.38;
            if (isRedwood) {
              // Tall slender Pacific redwood (distinctly taller & narrower than Sunny's short pines)
              const tr = new THREE.Mesh(palmTrunkGeo, trunkMat);
              tr.scale.set(1.25, 1.15, 1.25);
              tr.position.y = 0.78;
              const c1 = new THREE.Mesh(coneBot, redwoodMat);
              c1.scale.set(0.76, 1.28, 0.76);
              c1.position.y = 1.55;
              const c2 = new THREE.Mesh(coneMid, redwoodMat);
              c2.scale.set(0.72, 1.32, 0.72);
              c2.position.y = 2.32;
              const c3 = new THREE.Mesh(coneTop, redwoodMat);
              c3.scale.set(0.68, 1.38, 0.68);
              c3.position.y = 3.05;
              sub.add(tr, c1, c2, c3);
            } else {
              // Rounded billowing crimson/amber/gold autumn maple crown
              const tr = new THREE.Mesh(trunkGeo, trunkMat);
              tr.scale.set(1.2, 1.85, 1.2);
              tr.position.y = 0.45;
              const leafMat = autumnMapleMats[Math.floor(r() * autumnMapleMats.length)];
              const mainCrown = new THREE.Mesh(mapleCanopyGeo, leafMat);
              mainCrown.scale.set(1.18, 0.92, 0.95);
              mainCrown.position.y = 1.35;
              const sideA = new THREE.Mesh(mapleCanopyGeo, leafMat);
              sideA.scale.set(0.78, 0.72, 0.75);
              sideA.position.set(-0.56, 1.08, 0.14);
              const sideB = new THREE.Mesh(mapleCanopyGeo, leafMat);
              sideB.scale.set(0.74, 0.68, 0.72);
              sideB.position.set(0.54, 1.12, -0.1);
              sub.add(tr, mainCrown, sideA, sideB);
            }
            const subS = 0.8 + r() * 0.55;
            sub.scale.setScalar(subS);
            sub.position.set((k - (count - 1) * 0.5) * 0.95 + (r() - 0.5) * 0.25, -r() * 0.18, (r() - 0.5) * 1.1);
            cluster.add(sub);
          }
        }
        cluster.scale.setScalar(s);
        cluster.position.set(toX(sx), y - r() * 0.2, z);
        decor.add(cluster);
      } else if (isGlacier) {
        const pick = r();
        const cluster = new THREE.Group();
        const s = 0.95 + r() * 0.68;
        if (b !== 'ridge' && pick < 0.2) {
          const walls = new THREE.Mesh(cabanaBodyGeo, chaletWallMat);
          walls.scale.set(1.5, 1.8, 1.35);
          walls.position.y = 0.63;
          const roof = new THREE.Mesh(cabanaRoofGeo, snowCapMat);
          roof.rotation.y = Math.PI / 4;
          roof.scale.set(1.65, 1.45, 1.15);
          roof.position.y = 1.68;
          cluster.add(walls, roof);
          for (const x of [-0.68, -0.24, 0.24, 0.68]) {
            const win = new THREE.Mesh(cabanaBodyGeo, warmWinMat);
            win.scale.set(0.18, 0.47, 0.08);
            win.position.set(x, 0.95, 0.65);
            cluster.add(win);
          }
        } else if (b === 'ridge' || (b === 'alpine' && pick > 0.46)) {
          // Sharp jagged leaning crystalline turquoise glacial serac ice-fins (zero flat mushroom caps!)
          for (const [ox, hMul, rMul, tilt, mat] of [
            [0, 1.28, 1.05, 0.14, glacierIceMat],
            [-0.58, 0.92, 0.84, -0.24, glacierIceDeepMat],
            [0.54, 0.82, 0.78, 0.28, glacierIceDeepMat],
            [-0.18, 0.72, 0.65, 0.06, snowCapMat],
          ] as const) {
            const fin = new THREE.Mesh(iceFinGeo, mat);
            fin.scale.set(rMul, hMul, rMul * 0.68);
            fin.position.set(ox, hMul * 1.02, mat === snowCapMat ? 0.14 : 0);
            fin.rotation.set(0, Math.PI / 4 + ox, tilt);
            cluster.add(fin);
          }
        } else {
          // Snow-mantled alpine spruce grove + occasional red ski-piste boundary pole
          const count = 2 + Math.floor(r() * 3);
          const spruceMat = b === 'meadow' ? meadowPineMat : alpinePineMat;
          for (let k = 0; k < count; k++) {
            const tree = new THREE.Group();
            const tr = new THREE.Mesh(trunkGeo, trunkMat);
            tr.position.y = 0.24;
            const c1 = new THREE.Mesh(coneBot, spruceMat);
            c1.position.y = 0.92;
            const s1 = new THREE.Mesh(coneBot, snowCapMat);
            s1.scale.set(0.66, 0.42, 0.66);
            s1.position.y = 1.22;
            const c2 = new THREE.Mesh(coneMid, spruceMat);
            c2.position.y = 1.56;
            const s2 = new THREE.Mesh(coneMid, snowCapMat);
            s2.scale.set(0.64, 0.4, 0.64);
            s2.position.y = 1.84;
            const c3 = new THREE.Mesh(coneTop, spruceMat);
            c3.position.y = 2.18;
            tree.add(tr, c1, s1, c2, s2, c3);
            const ts = 0.82 + r() * 0.58;
            tree.scale.setScalar(ts);
            tree.position.set((k - (count - 1) * 0.5) * 0.88 + (r() - 0.5) * 0.25, -r() * 0.18, (r() - 0.5) * 1.0);
            cluster.add(tree);
          }
          if (b === 'meadow' && r() < 0.35) {
            const pole = new THREE.Mesh(palmTrunkGeo, skiPoleRedMat);
            pole.scale.set(0.45, 0.9, 0.45);
            pole.position.set(1.25, 0.65, 0.4);
            cluster.add(pole);
          }
        }
        cluster.scale.setScalar(s);
        cluster.position.set(toX(sx), y - r() * 0.2, z);
        decor.add(cluster);
      } else if (mg.landmarkStyle === 'volcanic' && b !== 'meadow') {
        // Rich volcanic alpine & ridge midground silhouettes: clustered organ-pipe spires, distant spa cabanas,
        // windswept scorched palms, and glowing ruined caldera shrines (eliminates bare brown hills!).
        const pick = r();
        const cluster = new THREE.Group();
        const s = 0.95 + r() * 0.72;
        if (b === 'alpine' && pick < 0.28) {
          // Distant string-lit Tiki Spa Cabana on bamboo stilts with warm glowing lantern windows & eaves
          const stiltL = new THREE.Mesh(palmTrunkGeo, trunkMat);
          stiltL.scale.set(1.1, 0.82, 1.1);
          stiltL.position.set(-0.52, 0.52, 0);
          const stiltR = new THREE.Mesh(palmTrunkGeo, trunkMat);
          stiltR.scale.set(1.1, 0.82, 1.1);
          stiltR.position.set(0.52, 0.52, 0);
          const deck = new THREE.Mesh(cabanaBodyGeo, trunkMat);
          deck.scale.set(1.38, 0.22, 1.15);
          deck.position.y = 0.94;
          const body = new THREE.Mesh(cabanaBodyGeo, trunkMat);
          body.position.y = 1.32;
          const roof = new THREE.Mesh(cabanaRoofGeo, thatchMat);
          roof.scale.set(1.15, 1, 1.15);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = 1.98;
          const win = new THREE.Mesh(emberDotGeo, cabanaGlowMat);
          win.scale.set(1.25, 0.88, 0.5);
          win.position.set(0, 1.3, 0.46);
          for (const lx of [-0.76, 0.76]) {
            const lantern = new THREE.Mesh(emberDotGeo, cabanaGlowMat);
            lantern.scale.set(0.55, 0.65, 0.55);
            lantern.position.set(lx, 1.56, 0.42);
            cluster.add(lantern);
          }
          cluster.add(stiltL, stiltR, deck, body, roof, win);
        } else if (b === 'alpine' && pick < 0.48) {
          // Windswept scorched transition palm leaning over the caldera rim
          const lean = (r() < 0.5 ? 1 : -1) * (0.18 + r() * 0.14);
          const tr = new THREE.Mesh(palmTrunkGeo, trunkMat);
          tr.scale.set(1.05, 1.22, 1.05);
          tr.position.set(lean * 0.68, 0.86, 0);
          tr.rotation.z = -lean;
          cluster.add(tr);
          const crownX = lean * 1.32;
          const crownY = 1.68;
          for (let f = 0; f < 4; f++) {
            const leaf = new THREE.Mesh(palmLeafGeo, alpinePineMat);
            const side = f < 2 ? -1 : 1;
            const tier = f % 2;
            leaf.scale.set(1.32 - tier * 0.18, 0.32, 0.58);
            leaf.position.set(crownX + side * (0.55 - tier * 0.1), crownY - 0.06 + tier * 0.16, (tier - 0.5) * 0.2);
            leaf.rotation.z = side * -(0.5 - tier * 0.16);
            cluster.add(leaf);
          }
        } else if (b === 'ridge' && pick < 0.28) {
          // Ruined stepped obsidian caldera shrine arch with glowing magma brazier
          for (const px of [-0.55, 0.55]) {
            const col = new THREE.Mesh(hexSpireGeo, basaltDarkMat);
            col.scale.set(0.75, 0.92, 0.75);
            col.position.set(px, 1.02, 0);
            cluster.add(col);
          }
          const lintel = new THREE.Mesh(cabanaBodyGeo, basaltMidMat);
          lintel.scale.set(1.25, 0.45, 0.72);
          lintel.position.set(0, 2.08, 0);
          const flame = new THREE.Mesh(emberDotGeo, cabanaGlowMat);
          flame.scale.set(1.1, 1.25, 0.9);
          flame.position.set(0, 1.18, 0.18);
          cluster.add(lintel, flame);
        } else {
          // Clustered hexagonal basalt organ-pipe spires (3 staggered volcanic columns + optional ember crevice)
          for (const [ox, hMul, rMul, dark] of [
            [0, 1.15, 1.05, false],
            [-0.58, 0.78, 0.85, true],
            [0.54, 0.64, 0.8, true],
          ] as const) {
            const spire = new THREE.Mesh(hexSpireGeo, dark ? basaltDarkMat : basaltMidMat);
            spire.scale.set(rMul, hMul, rMul);
            spire.position.set(ox, hMul * 1.08, 0);
            spire.rotation.y = ox + r();
            cluster.add(spire);
          }
          if (r() < 0.48) {
            const ember = new THREE.Mesh(emberDotGeo, cabanaGlowMat);
            ember.scale.set(1.15, 0.68, 0.85);
            ember.position.set(0, 0.58, 0.36);
            cluster.add(ember);
          }
        }
        cluster.scale.setScalar(s);
        cluster.position.set(toX(sx), y - r() * 0.2, z);
        decor.add(cluster);
      } else if (b === 'meadow' || (b === 'alpine' && r() < 0.55)) {
        const count = mg.landmarkStyle === 'volcanic' ? 2 + Math.floor(r() * 3) : 1 + Math.floor(r() * 3);
        const leafMat = b === 'meadow' ? meadowPineMat : alpinePineMat;
        const usePalms = mg.treeStyle === 'palm' && b === 'meadow';
        const useButtes = mg.treeStyle === 'butte';
        for (let k = 0; k < count; k++) {
          const s = (usePalms ? 1.0 : 0.85) + r() * 0.72;
          const tree = new THREE.Group();
          if (useButtes) {
            // Carved terracotta desert spires & stepped sandstone buttes (zero palms on Mt. Mirage!).
            const spire = new THREE.Mesh(butteGeo, b === 'alpine' ? alpineCragMat : ridgeCragMat);
            spire.scale.set(0.85 + r() * 0.5, 0.8 + r() * 0.75, 0.85);
            spire.position.y = 0.85;
            tree.add(spire);
          } else if (usePalms) {
            const lean = (r() < 0.5 ? 1 : -1) * (0.14 + r() * 0.12);
            const tr = new THREE.Mesh(palmTrunkGeo, trunkMat);
            tr.scale.set(1.05, 1.18, 1.05);
            tr.position.set(lean * 0.65, 0.84, 0);
            tr.rotation.z = -lean;
            tree.add(tr);
            // Soft storybook arched palm frond canopy crown (5 drooping fan puffs radiating from trunk apex).
            const crownX = lean * 1.28;
            const crownY = 1.66;
            const hub = new THREE.Mesh(palmLeafGeo, leafMat);
            hub.scale.set(1.05, 0.52, 0.85);
            hub.position.set(crownX, crownY + 0.08, 0);
            tree.add(hub);
            for (let f = 0; f < 4; f++) {
              const leaf = new THREE.Mesh(palmLeafGeo, leafMat);
              const side = f < 2 ? -1 : 1;
              const tier = f % 2;
              leaf.scale.set(1.38 - tier * 0.2, 0.34, 0.62);
              leaf.position.set(crownX + side * (0.58 - tier * 0.1), crownY - 0.06 + tier * 0.18, (tier - 0.5) * 0.22);
              leaf.rotation.z = side * -(0.46 - tier * 0.16);
              tree.add(leaf);
            }
          } else {
            const lean = (r() - 0.5) * 0.1;
            const tr = new THREE.Mesh(trunkGeo, trunkMat);
            tr.position.y = 0.24;
            const c1 = new THREE.Mesh(coneBot, leafMat);
            c1.position.set(lean * 0.4, 0.92, 0);
            c1.rotation.set(0, r() * Math.PI, lean);
            const c2 = new THREE.Mesh(coneMid, leafMat);
            c2.position.set(-lean * 0.35, 1.48, 0);
            c2.rotation.set(0, r() * Math.PI, -lean * 0.7);
            const c3 = new THREE.Mesh(coneTop, leafMat);
            c3.position.set(lean * 0.5, 1.98, 0);
            c3.rotation.set(0, r() * Math.PI, lean * 0.9);
            tree.add(tr, c1, c2, c3);
          }
          tree.scale.setScalar(s);
          tree.position.set(toX(sx) + (k - 1) * 0.75 + (r() - 0.5) * 0.3, y - r() * 0.25, z + (r() - 0.5) * 1.4);
          decor.add(tree);
        }
      } else {
        const crag = new THREE.Mesh(cragGeo, b === 'ridge' ? ridgeCragMat : alpineCragMat);
        const s = 0.8 + r() * 0.9;
        crag.scale.set(s * (0.9 + r() * 0.5), s * (0.85 + r() * 0.6), s);
        crag.position.set(toX(sx), y + s * 0.35, z);
        crag.rotation.set((r() - 0.5) * 0.15, r() * Math.PI, (r() - 0.5) * 0.2);
        decor.add(crag);
      }
    }
    const cable = sim.level.midground?.cableCar;
    const cabinX = sim.level.midground?.cabinX;
    const extraGeos: THREE.BufferGeometry[] = [];
    if (cable && cable.x2 > cable.x1) {
      const cableZ = -23.5;
      const ax = toX(cable.x1);
      const bx = toX(cable.x2);
      const ay = terrainAt(cable.x1) + 3.5;
      const by = terrainAt(cable.x2) + 4.0;
      this.cableFrom.set(ax, ay, cableZ);
      this.cableTo.set(bx, by, cableZ);
      const dx = bx - ax;
      const dy = by - ay;
      const span = Math.hypot(dx, dy);
      const wireGeo = new THREE.CylinderGeometry(0.035, 0.035, span, 5);
      extraGeos.push(wireGeo);
      const wire = this.mgMesh(wireGeo, 0x5c6a7e, { pull: 1.15 });
      wire.position.set((ax + bx) * 0.5, (ay + by) * 0.5, cableZ);
      wire.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      decor.add(wire);
      // Grounded alpine cable-car towers tucked cleanly into the midground haze layer.
      const pylonGeo = new THREE.CylinderGeometry(0.08, 0.14, 1, 6);
      const footingGeo = new THREE.BoxGeometry(0.72, 0.52, 0.62);
      const crossarmGeo = new THREE.BoxGeometry(0.88, 0.1, 0.14);
      const pulleyGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.08, 7);
      extraGeos.push(pylonGeo, footingGeo, crossarmGeo, pulleyGeo);
      const segments = Math.max(1, Math.min(4, Math.ceil(span / 42)));
      for (let i = 0; i <= segments; i++) {
        const f = i / segments;
        const sx = THREE.MathUtils.lerp(cable.x1, cable.x2, f);
        const px = THREE.MathUtils.lerp(ax, bx, f);
        const topY = THREE.MathUtils.lerp(ay, by, f);
        const baseY = terrainAt(sx) - 0.65;
        const h = Math.max(1, topY - baseY + 0.2);
        const pylon = this.mgMesh(pylonGeo, 0x4f5c70, { pull: 1.12 });
        pylon.scale.y = h;
        pylon.position.set(px, baseY + h * 0.5, cableZ);
        decor.add(pylon);

        const footing = this.mgMesh(footingGeo, 0x62687c, { pull: 1.12 });
        footing.position.set(px, baseY + 0.34, cableZ);
        decor.add(footing);

        const arm = this.mgMesh(crossarmGeo, 0x566478, { pull: 1.12 });
        arm.position.set(px, topY + 0.04, cableZ);
        decor.add(arm);

        for (const side of [-0.34, 0.34]) {
          const wheel = this.mgMesh(pulleyGeo, 0x434e62, { pull: 1.12 });
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(px + side, topY + 0.04, cableZ);
          decor.add(wheel);
        }
      }
    }
    if (cabinX !== undefined) {
      const cx = toX(cabinX);
      const cy = terrainAt(cabinX) + nearHeight(cabinX) + 0.42;
      const cabin = new THREE.Group();
      const bodyGeo = new THREE.BoxGeometry(1.15, 0.82, 0.86);
      const roofGeo = new THREE.ConeGeometry(0.92, 0.55, 4);
      const winGeo = new THREE.BoxGeometry(0.36, 0.24, 0.04);
      const chimneyGeo = new THREE.BoxGeometry(0.14, 0.45, 0.14);
      extraGeos.push(bodyGeo, roofGeo, winGeo, chimneyGeo);
      if (mg.landmarkStyle === 'volcanic') {
        // Multi-tiered obsidian caldera shrine sanctuary with stepped pagoda eaves & flanking magma braziers.
        const plinth = this.mgMesh(bodyGeo, 0x352c3c);
        plinth.scale.set(1.45, 0.45, 1.3);
        plinth.position.y = -0.22;
        const body = this.mgMesh(bodyGeo, 0x463b4e);
        const eave1 = this.mgMesh(roofGeo, 0x382e40);
        eave1.scale.set(1.32, 0.72, 1.32);
        eave1.rotation.y = Math.PI / 4;
        eave1.position.y = 0.65;
        const tier2 = this.mgMesh(bodyGeo, 0x52465c);
        tier2.scale.set(0.66, 0.68, 0.66);
        tier2.position.y = 1.05;
        const eave2 = this.mgMesh(roofGeo, 0x32283a);
        eave2.scale.set(0.95, 0.82, 0.95);
        eave2.rotation.y = Math.PI / 4;
        eave2.position.y = 1.56;
        const glowWin = this.mgMesh(winGeo, 0xff8428, { emissive: 0xff5214, pull: 0.9 });
        glowWin.position.set(0, 0.08, 0.45);
        const topGlow = this.mgMesh(winGeo, 0xffbe42, { emissive: 0xff6e18, pull: 0.9 });
        topGlow.scale.set(0.7, 0.72, 1);
        topGlow.position.set(0, 1.06, 0.32);
        cabin.add(plinth, body, eave1, tier2, eave2, glowWin, topGlow);
        this.cabinSmokeOrigin.set(cx, cy + 1.95, -25.1);
      } else if (mg.landmarkStyle === 'desert') {
        // Carved sandstone desert oasis pavilion with gilded cupola.
        const body = this.mgMesh(bodyGeo, 0xd4965b);
        const roof = this.mgMesh(roofGeo, 0xe8b84b);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.68;
        const glowWin = this.mgMesh(winGeo, 0xffe184, { emissive: 0xffb838, pull: 0.9 });
        glowWin.position.set(0.05, 0.05, 0.45);
        cabin.add(body, roof, glowWin);
        this.cabinSmokeOrigin.set(cx, cy + 1.02, -25.1);
      } else {
        const body = this.mgMesh(bodyGeo, 0x6e544a);
        const roof = this.mgMesh(roofGeo, mg.snowRoof ? 0xdeeffa : 0x4b4a5e);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.67;
        const windowMesh = this.mgMesh(winGeo, 0xffd26a, { emissive: 0xffb340, pull: 0.9 });
        windowMesh.position.set(0.05, 0.05, 0.45);
        const chimney = this.mgMesh(chimneyGeo, 0x5d5b6e);
        chimney.position.set(-0.32, 0.86, -0.12);
        cabin.add(body, roof, windowMesh, chimney);
        this.cabinSmokeOrigin.set(cx - 0.32, cy + 1.08, -25.1);
      }
      cabin.position.set(cx, cy, -25.2);
      cabin.rotation.y = -0.22;
      decor.add(cabin);
    }
    this.decorGroup = this.addBaked(decor, 48);
    this.decorGroup.name = 'midgroundDecor';
    this.decorGroup.visible = this.quality !== 'low';
    coneBot.dispose();
    coneMid.dispose();
    coneTop.dispose();
    trunkGeo.dispose();
    palmTrunkGeo.dispose();
    palmLeafGeo.dispose();
    cragGeo.dispose();
    butteGeo.dispose();
    hexSpireGeo.dispose();
    cabanaBodyGeo.dispose();
    cabanaRoofGeo.dispose();
    emberDotGeo.dispose();
    graniteSlabGeo.dispose();
    mapleCanopyGeo.dispose();
    iceFinGeo.dispose();
    for (const geo of extraGeos) geo.dispose();

    if (cable && cable.x2 > cable.x1) {
      const car = new THREE.Group();
      const hangerGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4);
      const cabGeo = new THREE.BoxGeometry(0.62, 0.4, 0.4);
      const roofTrimGeo = new THREE.BoxGeometry(0.68, 0.1, 0.44);
      const glowGeo = new THREE.PlaneGeometry(0.38, 0.18);
      const hanger = this.mgMesh(hangerGeo, isGlacier ? 0x45667e : 0x4f5a6c, { pull: 1.12 });
      hanger.position.y = 0.25;
      // Ski-resort red alpine gondola on Mt. Wipeout vs rugged slate logging tram on Mt. Blunder
      const cab = this.mgMesh(cabGeo, isGlacier ? 0xc44c4a : 0x5b4c54, { pull: 1.1 });
      cab.position.y = -0.1;
      const roofTrim = this.mgMesh(roofTrimGeo, isGlacier ? 0xdeeffa : 0x765648, { pull: 1.1 });
      roofTrim.position.y = 0.12;
      const glowMat = new THREE.MeshBasicMaterial({ color: isGlacier ? 0xffe8a8 : 0xffe29c, side: THREE.DoubleSide });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.set(0, -0.08, 0.21);
      car.add(hanger, cab, roofTrim, glow);
      this.decorGroup.add(car);
      this.cableCar = car;
      this.disposables.push(() => {
        hangerGeo.dispose();
        cabGeo.dispose();
        roofTrimGeo.dispose();
        glowGeo.dispose();
        glowMat.dispose();
      });
    }
    if (cabinX !== undefined && this.decorGroup) {
      const smokeCount = 5;
      const smokeGeo = new THREE.SphereGeometry(0.12, 6, 4);
      const smokeMat = new THREE.MeshToonMaterial({
        color: 0xdde6ee,
        gradientMap: toonRamp,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const smoke = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
      smoke.frustumCulled = false;
      smoke.castShadow = false;
      smoke.receiveShadow = false;
      smoke.count = 0;
      smoke.name = 'cabinSmoke';
      this.decorGroup.add(smoke);
      this.cabinSmoke = smoke;
      this.disposables.push(
        () => smokeGeo.dispose(),
        () => smokeMat.dispose(),
        () => smoke.dispose(),
      );
    }

    if (mg.waterfallKind === 'lava') {
      const puffGeo = new THREE.SphereGeometry(0.72, 7, 5);
      const puffMat = new THREE.MeshToonMaterial({
        color: 0x382a38,
        emissive: 0xd8541c,
        emissiveIntensity: 0.52,
        gradientMap: toonRamp,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const puff = new THREE.InstancedMesh(puffGeo, puffMat, VOLCANO_PUFF_COUNT);
      puff.name = 'volcanoPuff';
      puff.frustumCulled = false;
      puff.castShadow = false;
      puff.receiveShadow = false;
      puff.count = 0;
      puff.visible = false;

      // Anchor TWO 3D silhouetted erupting volcano cones on farBand so both Zone 2 & Zone 3 have a live smoking peak!
      const coneGeo = new THREE.CylinderGeometry(2.3, 9.4, 13.5, 9);
      const glowRimGeo = new THREE.CylinderGeometry(2.1, 2.38, 0.72, 9);
      const coneMat = this.mgMat(0x3a2a3c, { pull: 1.32 });
      const glowRimMat = this.mgMat(0xff7c34, { emissive: 0xd84e18, pull: 0.85 });
      for (const frac of [0.28, 0.76]) {
        const puffSimX = THREE.MathUtils.clamp(
          biomes.alpineX + (sim.level.summitX - biomes.alpineX) * frac,
          minDomain + 800,
          maxDomain - 400,
        );
        const coneTopY = terrainAt(puffSimX) + farHeight(puffSimX) + 5.8;
        const coneMesh = new THREE.Mesh(coneGeo, coneMat);
        coneMesh.position.set(toX(puffSimX), coneTopY - 6.6, -46.4);
        const glowRim = new THREE.Mesh(glowRimGeo, glowRimMat);
        glowRim.position.set(toX(puffSimX), coneTopY - 0.12, -46.2);
        this.group.add(coneMesh, glowRim);
        this.volcanoPuffOrigins.push(new THREE.Vector3(toX(puffSimX), coneTopY + 0.3, -46));
      }
      this.disposables.push(
        () => coneGeo.dispose(),
        () => glowRimGeo.dispose(),
      );
      this.group.add(puff);
      this.volcanoPuff = puff;
      this.volcanoPuffMat = puffMat;
      this.disposables.push(
        () => puffGeo.dispose(),
        () => puffMat.dispose(),
        () => puff.dispose(),
      );

      // Living backlit geothermal spa steam plumes drifting up from valley vents across all 3 zones (1 draw call!).
      const steamGeo = new THREE.SphereGeometry(0.62, 7, 5);
      const steamMat = new THREE.MeshToonMaterial({
        color: 0xffd8c2,
        emissive: 0xc45828,
        emissiveIntensity: 0.36,
        gradientMap: toonRamp,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const steam = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_PUFF_COUNT);
      steam.name = 'calderaSteamPlumes';
      steam.frustumCulled = false;
      steam.castShadow = false;
      steam.receiveShadow = false;
      steam.count = 0;
      for (const sx of [1820, 3960, 5620, 6940, 8920, 10860]) {
        if (sx <= minDomain + 200 || sx >= maxDomain - 200) continue;
        this.steamOrigins.push(new THREE.Vector3(toX(sx), terrainAt(sx) + nearHeight(sx) - 1.2, -21.2));
      }
      this.steamMode = 'volcanic';
      this.group.add(steam);
      this.steamPlumes = steam;
      this.disposables.push(
        () => steamGeo.dispose(),
        () => steamMat.dispose(),
        () => steam.dispose(),
      );
    } else if (isTimber || isGlacier) {
      // Single-draw-call atmospheric midground plumes: slow pine-valley mist on Mt. Blunder, wind-whipped spindrift off glacier peaks on Mt. Wipeout!
      const steamGeo = new THREE.SphereGeometry(isGlacier ? 0.54 : 0.78, 7, 5);
      const steamMat = new THREE.MeshToonMaterial({
        color: isGlacier ? 0xe8f9ff : 0xdfd2e6,
        emissive: isGlacier ? 0x4d92b5 : 0x5c4768,
        emissiveIntensity: isGlacier ? 0.28 : 0.22,
        gradientMap: toonRamp,
        transparent: true,
        opacity: isGlacier ? 0.32 : 0.26,
        depthWrite: false,
      });
      const steam = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_PUFF_COUNT);
      steam.name = isGlacier ? 'glacierSpindriftPlumes' : 'valleyMistPlumes';
      steam.frustumCulled = false;
      steam.castShadow = false;
      steam.receiveShadow = false;
      steam.count = 0;
      const span = maxDomain - minDomain;
      for (let i = 0; i < 6; i++) {
        const sx = minDomain + span * (0.1 + i * 0.16);
        if (sx <= minDomain + 200 || sx >= maxDomain - 200) continue;
        const yBase = terrainAt(sx) + nearHeight(sx) + (isGlacier ? 0.25 : -1.4);
        this.steamOrigins.push(new THREE.Vector3(toX(sx), yBase, isGlacier ? -23.5 : -21.8));
      }
      this.steamMode = isGlacier ? 'glacier' : 'timber';
      this.group.add(steam);
      this.steamPlumes = steam;
      this.disposables.push(
        () => steamGeo.dispose(),
        () => steamMat.dispose(),
        () => steam.dispose(),
      );
    }

    if (waterfallX !== undefined)
      this.buildWaterfall(
        waterfallX,
        terrainAt(waterfallX) + nearHeight(waterfallX) - 0.05,
        mg.waterfallTint,
        mg.waterfallKind,
        sim.level.midground?.waterfallStyle ?? 'cliff',
      );
    for (const fx of extraLavaFalls) {
      this.buildWaterfall(fx, terrainAt(fx) + nearHeight(fx) - 0.05, mg.waterfallTint, 'lava', 'cliff');
    }
    if (towerX !== undefined)
      this.buildLookoutTower(towerX, terrainAt(towerX) + nearHeight(towerX) + 0.35, mg.landmarkStyle);
    this.buildCloudSea(sim.level.summitX - 700, Math.max(sim.level.summitX + 900, maxDomain - 150), terrainAt, r);
  }

  private buildWaterfall(
    waterfallX: number,
    crestY: number,
    tint = 0x6bc7e6,
    kind: 'water' | 'lava' = 'water',
    style: 'meadow' | 'cliff' = 'cliff',
  ) {
    const x = toX(waterfallX);
    const meadow = style === 'meadow' && kind === 'water';
    const height = meadow ? 3.5 : 4.35;
    const lava = kind === 'lava';
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.waterfallTime,
        uBase: { value: new THREE.Color(tint) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: lava
        ? /* glsl */ `
        uniform float uTime;
        uniform vec3 uBase;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          float flowA = sin(vUv.x * 16.0 + sin(vUv.y * 7.0 + uTime * 2.4)) * 0.5 +
                        sin(vUv.y * 10.0 + uTime * 2.8) * 0.5;
          float flowB = cos(vUv.x * 22.0 - 1.2) * 0.5 + sin(vUv.y * 14.0 + uTime * 3.6 + 0.9) * 0.5;
          float centerHot = 1.0 - abs(vUv.x - 0.5) * 1.85;
          float core = clamp(smoothstep(0.25, 0.88, max(flowA, flowB) * 0.7 + centerHot * 0.55), 0.0, 1.0);
          float fadeBot = smoothstep(0.0, 0.14, vUv.y);
          vec3 darkCrust = vec3(0.24, 0.09, 0.09);
          vec3 brightCore = vec3(1.0, 0.86, 0.30);
          vec3 col = mix(darkCrust, uBase, clamp(0.45 + centerHot * 0.55 + flowA * 0.25, 0.0, 1.0));
          col = mix(col, brightCore, core * 0.88);
          float alpha = edge * fadeBot * (0.86 + core * 0.14);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`
        : /* glsl */ `
        uniform float uTime;
        uniform vec3 uBase;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float streakA = smoothstep(0.68, 0.9, sin(vUv.x * 26.0) * 0.5 + sin(vUv.y * 12.0 + uTime * 3.8) * 0.5);
          float streakB = smoothstep(0.75, 0.95, sin(vUv.x * 19.0 + 1.9) * 0.5 + sin(vUv.y * 18.0 + uTime * 5.2 + 1.1) * 0.5);
          float topFoam = smoothstep(0.9, 1.0, vUv.y);
          float fadeBot = smoothstep(0.0, 0.14, vUv.y);
          float foam = clamp(max(max(streakA, streakB) * 0.85, topFoam), 0.0, 1.0);
          vec3 baseCol = mix(uBase, vec3(0.94, 0.99, 1.0), foam);
          float alpha = edge * fadeBot * (0.72 + foam * 0.2);
          gl_FragColor = vec4(baseCol, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const ribbonW = meadow ? 1.15 : 1.42;
    const ribbonGeo = lava
      ? new THREE.PlaneGeometry(1.35, height)
      : (() => {
          // Ballistic arching water sheet so waterfalls arc gently out of a carved notch instead of hanging like a flat curtain.
          const g = new THREE.PlaneGeometry(ribbonW, height, 4, 10);
          const pos = g.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const px = pos.getX(i);
            const py = pos.getY(i);
            const dropFrac = THREE.MathUtils.clamp((height * 0.5 - py) / height, 0, 1);
            const spread = 0.76 + 0.34 * Math.pow(dropFrac, 0.65);
            const archZ = Math.sin(Math.min(1, dropFrac * 1.15) * Math.PI * 0.5) * (meadow ? 0.42 : 0.58);
            const waveZ = Math.cos((px / (ribbonW * 0.5)) * Math.PI * 0.5) * 0.14;
            pos.setXYZ(i, px * spread, py, archZ + waveZ);
          }
          g.computeVertexNormals();
          return g;
        })();
    const ribbon = new THREE.Mesh(ribbonGeo, mat);
    ribbon.position.set(x, crestY - height * 0.5 - (meadow ? 0.35 : 0.12), -22.82);
    this.group.add(ribbon);
    this.disposables.push(
      () => ribbonGeo.dispose(),
      () => mat.dispose(),
    );

    // Rocky cliff spillway shoulders & backing. Water cascades nest into asymmetric stepped ledges + plunge pools;
    // lava falls keep their obsidian volcanic cliff geometry untouched.
    const ledgeGroup = new THREE.Group();
    const rockCol = lava ? 0x3a2e38 : meadow ? 0x6f7c78 : 0x4b6a82;
    const bluffDark = lava ? 0x2b222a : 0x325069;
    const shoulderGeo = new THREE.DodecahedronGeometry(0.75, 0);
    if (meadow) {
      const grassBankMat = toon(0x639856);
      const rockMat = toon(rockCol);
      const darkRockMat = toon(0x4b626e);
      const brookGeo = new THREE.CylinderGeometry(0.62, 0.78, 0.22, 10);
      const brookMat = toon(tint);
      const brook = new THREE.Mesh(brookGeo, brookMat);
      brook.scale.set(1.38, 1, 0.85);
      brook.position.set(x, crestY - 0.32, -23.1);
      // Asymmetric stepped mossy rock terraces carving a natural notch around the spilling cascade.
      const leftBank = new THREE.Mesh(shoulderGeo, grassBankMat);
      leftBank.scale.set(1.24, 0.72, 0.96);
      leftBank.position.set(x - 1.04, crestY - 0.68, -23.12);
      leftBank.rotation.set(0.08, 0.3, 0.36);
      const rightBank = new THREE.Mesh(shoulderGeo, grassBankMat);
      rightBank.scale.set(1.18, 0.78, 0.92);
      rightBank.position.set(x + 1.06, crestY - 0.62, -23.12);
      rightBank.rotation.set(-0.06, -0.26, -0.34);
      for (const [ox, oy, oz, sx, sy, rot] of [
        [-0.78, -0.64, -22.92, 0.82, 0.66, 0.22],
        [0.8, -0.58, -22.9, 0.76, 0.64, -0.18],
        [-1.08, -1.78, -22.84, 0.92, 0.86, 0.35],
        [1.14, -2.02, -22.82, 0.88, 0.92, -0.28],
        [-0.86, -3.12, -22.72, 0.78, 0.62, 0.14],
        [0.92, -3.22, -22.7, 0.82, 0.58, -0.16],
      ] as const) {
        const crag = new THREE.Mesh(shoulderGeo, oy < -1.5 ? darkRockMat : rockMat);
        crag.scale.set(sx, sy, 0.84);
        crag.position.set(x + ox, crestY + oy, oz);
        crag.rotation.set(0.1, ox, rot);
        ledgeGroup.add(crag);
      }
      // Turquoise plunge pool & bubbling foam ring nestled cleanly beneath the base mist.
      const poolGeo = new THREE.CylinderGeometry(1.75, 1.5, 0.28, 12);
      const pool = new THREE.Mesh(poolGeo, brookMat);
      pool.scale.set(1.22, 1, 0.78);
      pool.position.set(x, crestY - height - 0.28, -22.42);
      const foamGeo = new THREE.RingGeometry(0.42, 1.05, 14);
      const foam = new THREE.Mesh(foamGeo, toon(0xe8fbff));
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(x, crestY - height - 0.11, -22.34);
      ledgeGroup.add(leftBank, rightBank, brook, pool, foam);
      this.addBaked(ledgeGroup, 64);
      shoulderGeo.dispose();
      brookGeo.dispose();
      poolGeo.dispose();
      foamGeo.dispose();
    } else if (!lava) {
      // Sculpted stepped alpine cliff notch + cascading plunge pool (replaces flat vertical bluff box).
      const rockMat = toon(rockCol);
      const darkMat = toon(bluffDark);
      const poolMat = toon(tint);
      for (const [ox, oy, oz, sx, sy, rz] of [
        [-1.08, -0.16, -22.92, 1.32, 0.92, 0.2],
        [1.12, -0.1, -22.9, 1.36, 0.98, -0.18],
        [-1.34, -1.62, -23.02, 1.24, 1.28, 0.28],
        [1.36, -1.84, -23.0, 1.28, 1.36, -0.24],
        [-1.12, -3.35, -22.88, 1.18, 1.08, 0.15],
        [1.18, -3.48, -22.86, 1.22, 1.05, -0.18],
        [0, -2.05, -23.48, 1.55, 2.25, 0.04],
      ] as const) {
        const crag = new THREE.Mesh(shoulderGeo, oy < -1.0 ? darkMat : rockMat);
        crag.scale.set(sx, sy, 0.92);
        crag.position.set(x + ox, crestY + oy, oz);
        crag.rotation.set(0.08, ox * 0.7, rz);
        ledgeGroup.add(crag);
      }
      const poolGeo = new THREE.CylinderGeometry(1.9, 1.6, 0.3, 12);
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.scale.set(1.22, 1, 0.8);
      pool.position.set(x, crestY - height - 0.08, -22.36);
      const foamGeo = new THREE.RingGeometry(0.48, 1.18, 14);
      const foam = new THREE.Mesh(foamGeo, toon(0xeaf9ff));
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(x, crestY - height + 0.09, -22.28);
      ledgeGroup.add(pool, foam);
      this.addBaked(ledgeGroup, 64);
      shoulderGeo.dispose();
      poolGeo.dispose();
      foamGeo.dispose();
    } else {
      // Sculpted asymmetric stepped obsidian cliff notch + glowing magma plunge pool (replaces flat box bluff).
      const rockMat = toon(rockCol);
      const darkMat = toon(bluffDark);
      const lavaPoolMat = toon(0xff6b24, { emissive: 0xd93e0c });
      const crustMat = toon(0x28212b);
      for (const [ox, oy, oz, sx, sy, rz] of [
        [-1.06, -0.14, -22.92, 1.38, 0.96, 0.22],
        [1.1, -0.08, -22.9, 1.42, 1.02, -0.18],
        [-1.32, -1.65, -23.02, 1.28, 1.32, 0.26],
        [1.36, -1.88, -23.0, 1.32, 1.38, -0.22],
        [-1.14, -3.38, -22.88, 1.2, 1.12, 0.16],
        [1.18, -3.48, -22.86, 1.24, 1.08, -0.18],
        [0, -2.08, -23.48, 1.62, 2.32, 0.04],
      ] as const) {
        const crag = new THREE.Mesh(shoulderGeo, oy < -1.0 ? darkMat : rockMat);
        crag.scale.set(sx, sy, 0.92);
        crag.position.set(x + ox, crestY + oy, oz);
        crag.rotation.set(0.08, ox * 0.7, rz);
        ledgeGroup.add(crag);
      }
      const poolGeo = new THREE.CylinderGeometry(1.95, 1.65, 0.3, 12);
      const pool = new THREE.Mesh(poolGeo, lavaPoolMat);
      pool.scale.set(1.26, 1, 0.8);
      pool.position.set(x, crestY - height - 0.08, -22.36);
      const crustRimGeo = new THREE.RingGeometry(0.95, 1.72, 12);
      const crustRim = new THREE.Mesh(crustRimGeo, crustMat);
      crustRim.rotation.x = -Math.PI / 2;
      crustRim.position.set(x, crestY - height + 0.08, -22.34);
      ledgeGroup.add(pool, crustRim);
      this.addBaked(ledgeGroup, 64);
      shoulderGeo.dispose();
      poolGeo.dispose();
      crustRimGeo.dispose();
    }

    // Merge the 4 base mist puffs into one draw call.
    const mistGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.SphereGeometry(0.45, 7, 5);
      g.scale(1.15, 0.72, 1);
      g.translate((i - 1.5) * 0.42, 0, (i % 2) * 0.18);
      mistGeos.push(g);
    }
    const mergedMist = mergeGeometries(mistGeos, false);
    for (const g of mistGeos) g.dispose();
    if (mergedMist) {
      mergedMist.computeBoundingBox();
      mergedMist.computeBoundingSphere();
      const mistMat = new THREE.MeshToonMaterial({
        color: lava ? 0xd9a082 : 0xebf7ff,
        emissive: lava ? 0x8a3818 : 0x000000,
        emissiveIntensity: lava ? 0.5 : 0,
        gradientMap: toonRamp,
        transparent: true,
        opacity: lava ? 0.54 : 0.48,
        depthWrite: false,
      });
      this.mistMesh = new THREE.Mesh(mergedMist, mistMat);
      this.mistBaseY = crestY - height + 0.35;
      this.mistMesh.position.set(x, this.mistBaseY, -22.5);
      this.group.add(this.mistMesh);
      this.disposables.push(
        () => mergedMist.dispose(),
        () => mistMat.dispose(),
      );
    }
  }

  private buildLookoutTower(towerX: number, crestY: number, landmarkStyle: LandmarkStyle = 'alpine') {
    const tower = new THREE.Group();
    if (landmarkStyle === 'desert') {
      // Tall sandstone temple obelisk spire with gleaming golden pyramidion.
      const shaftGeo = new THREE.CylinderGeometry(0.32, 0.56, 3.6, 4);
      const capGeo = new THREE.ConeGeometry(0.42, 0.85, 4);
      const shaft = new THREE.Mesh(shaftGeo, toon(0xd4965b));
      shaft.position.y = 1.8;
      shaft.rotation.y = Math.PI / 4;
      const cap = new THREE.Mesh(capGeo, toon(0xffcf4d, { emissive: 0x6b4208 }));
      cap.position.y = 4.0;
      cap.rotation.y = Math.PI / 4;
      tower.add(shaft, cap);
      tower.position.set(toX(towerX), crestY - 0.35, -27);
      this.addBaked(tower, 100);
      shaftGeo.dispose();
      capGeo.dispose();
      return;
    }
    if (landmarkStyle === 'volcanic') {
      // Multi-tiered carved basalt caldera watch-temple with glowing magma beacon & flanking organ-pipe columns.
      const plinthGeo = new THREE.CylinderGeometry(1.12, 1.38, 0.65, 6);
      const baseGeo = new THREE.CylinderGeometry(0.56, 0.84, 2.35, 6);
      const ribGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.55, 6);
      const lanternGeo = new THREE.OctahedronGeometry(0.52, 0);
      const eaveGeo = new THREE.ConeGeometry(1.32, 0.62, 6);
      const capGeo = new THREE.ConeGeometry(0.92, 0.72, 6);
      const darkObsidian = this.mgMat(0x362d3e);
      const midObsidian = this.mgMat(0x4b4054);
      const emberMat = this.mgMat(0xff8428, { emissive: 0xff5a12, pull: 0.9 });

      const plinth = new THREE.Mesh(plinthGeo, darkObsidian);
      plinth.position.y = 0.25;
      const base = new THREE.Mesh(baseGeo, midObsidian);
      base.position.y = 1.48;
      for (const [rx, rh] of [
        [-0.78, 1.0],
        [0.78, 0.82],
      ] as const) {
        const rib = new THREE.Mesh(ribGeo, darkObsidian);
        rib.scale.y = rh;
        rib.position.set(rx, 0.55 + rh * 0.72, 0.15);
        tower.add(rib);
      }
      const lowerEave = new THREE.Mesh(eaveGeo, darkObsidian);
      lowerEave.position.y = 2.68;
      const lantern = new THREE.Mesh(lanternGeo, emberMat);
      lantern.position.y = 3.22;
      const cap = new THREE.Mesh(capGeo, darkObsidian);
      cap.position.y = 3.92;
      tower.add(plinth, base, lowerEave, lantern, cap);
      tower.position.set(toX(towerX), crestY - 0.35, -27);
      this.addBaked(tower, 100);
      plinthGeo.dispose();
      baseGeo.dispose();
      ribGeo.dispose();
      lanternGeo.dispose();
      eaveGeo.dispose();
      capGeo.dispose();
      return;
    }
    if (landmarkStyle === 'glacier') {
      // Alpine Ski-Patrol & Avalanche Observatory Station: river-stone bunker base, steep snow-laden gable chalet,
      // warm panoramic beacon windows & red-and-white weather radar dome/mast!
      const baseGeo = new THREE.BoxGeometry(2.1, 1.35, 1.6);
      const upperGeo = new THREE.BoxGeometry(1.72, 1.18, 1.36);
      const winGeo = new THREE.BoxGeometry(1.36, 0.48, 1.42);
      const roofGeo = new THREE.ConeGeometry(1.65, 1.15, 4);
      const mastGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.55, 6);
      const domeGeo = new THREE.SphereGeometry(0.32, 8, 6);
      const stoneMat = this.mgMat(0x55718a);
      const lodgeWood = this.mgMat(0x664e48);
      const snowMat = this.mgMat(0xdeeffa);
      const redMat = this.mgMat(0xc44c4a);
      const glowMat = this.mgMat(0xffde7a, { emissive: 0xffb338, pull: 0.9 });

      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.52;
      const upper = new THREE.Mesh(upperGeo, lodgeWood);
      upper.position.y = 1.72;
      const win = new THREE.Mesh(winGeo, glowMat);
      win.position.y = 1.82;
      const roof = new THREE.Mesh(roofGeo, snowMat);
      roof.position.y = 2.86;
      roof.rotation.y = Math.PI / 4;
      const mast = new THREE.Mesh(mastGeo, redMat);
      mast.position.set(0.68, 3.35, -0.15);
      const dome = new THREE.Mesh(domeGeo, snowMat);
      dome.position.set(0.68, 4.18, -0.15);
      tower.add(base, upper, win, roof, mast, dome);
      tower.position.set(toX(towerX), crestY - 0.35, -27);
      tower.rotation.y = -0.22;
      this.addBaked(tower, 100);
      baseGeo.dispose();
      upperGeo.dispose();
      winGeo.dispose();
      roofGeo.dispose();
      mastGeo.dispose();
      domeGeo.dispose();
      return;
    }
    const wood = this.mgMat(0x6d5244);
    const darkWood = this.mgMat(0x584238);
    const roofMat = this.mgMat(0x884c42);
    const eavesMat = this.mgMat(0x623b34);
    const winMat = this.mgMat(0xffd26a, { emissive: 0xffb340, pull: 0.9 });
    const metalMat = this.mgMat(0x545d6b);

    const legGeo = new THREE.CylinderGeometry(0.065, 0.09, 2.05, 6);
    const footGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const braceGeo = new THREE.BoxGeometry(1.32, 0.075, 0.075);
    const kneeGeo = new THREE.BoxGeometry(0.45, 0.08, 0.08);
    const deckGeo = new THREE.BoxGeometry(1.92, 0.13, 1.92);
    const railPostGeo = new THREE.BoxGeometry(0.065, 0.42, 0.065);
    const railBarGeo = new THREE.BoxGeometry(1.94, 0.06, 0.06);
    const cabinGeo = new THREE.BoxGeometry(1.16, 0.98, 1.16);
    const winGeo = new THREE.BoxGeometry(0.86, 0.36, 1.2);
    const winSideGeo = new THREE.BoxGeometry(1.2, 0.36, 0.86);
    const eaveGeo = new THREE.BoxGeometry(1.88, 0.1, 1.88);
    const roofGeo = new THREE.ConeGeometry(1.36, 0.72, 4);
    const antennaGeo = new THREE.CylinderGeometry(0.018, 0.028, 0.85, 5);
    const footMat = toon(0x5d6166);
    for (const [lx, lz] of [
      [-0.48, -0.48],
      [0.48, -0.48],
      [-0.48, 0.48],
      [0.48, 0.48],
    ]) {
      const leg = new THREE.Mesh(legGeo, wood);
      leg.position.set(lx * 1.12, 0.68, lz * 1.12);
      leg.rotation.set(-lz * 0.14, 0, lx * 0.14);
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.scale.set(1.2, 0.7, 1.1);
      foot.position.set(lx * 1.24, -0.22, lz * 1.24);
      tower.add(leg, foot);
    }
    // Diagonal X-bracing across the tower truss + catwalk knee-braces under the cantilevered balcony.
    for (const [z, ry, ang] of [
      [0.52, 0, 0.72],
      [0.52, 0, -0.72],
      [-0.52, 0, 0.72],
      [-0.52, 0, -0.72],
      [0.52, Math.PI / 2, 0.72],
      [-0.52, Math.PI / 2, -0.72],
    ] as const) {
      const b = new THREE.Mesh(braceGeo, darkWood);
      b.position.set(ry === 0 ? 0 : z, 0.78, ry === 0 ? z : 0);
      b.rotation.set(0, ry, ang);
      tower.add(b);
    }
    for (const side of [-1, 1] as const) {
      const knee = new THREE.Mesh(kneeGeo, darkWood);
      knee.position.set(side * 0.68, 1.48, 0.5);
      knee.rotation.z = side * 0.72;
      tower.add(knee);
    }
    const deck = new THREE.Mesh(deckGeo, darkWood);
    deck.position.y = 1.66;
    tower.add(deck);
    // Cantilevered wrap-around lookout catwalk railing.
    for (const [rx, rz] of [
      [-0.9, -0.9],
      [0.9, -0.9],
      [-0.9, 0.9],
      [0.9, 0.9],
      [0, 0.9],
    ]) {
      const rp = new THREE.Mesh(railPostGeo, wood);
      rp.position.set(rx, 1.92, rz);
      tower.add(rp);
    }
    for (const [x, z, ry] of [
      [0, 0.9, 0],
      [0, -0.9, 0],
      [0.9, 0, Math.PI / 2],
      [-0.9, 0, Math.PI / 2],
    ]) {
      const rail = new THREE.Mesh(railBarGeo, wood);
      rail.position.set(x, 2.08, z);
      rail.rotation.y = ry;
      tower.add(rail);
    }
    const cabin = new THREE.Mesh(cabinGeo, wood);
    cabin.position.y = 2.2;
    const windowFront = new THREE.Mesh(winGeo, winMat);
    windowFront.position.y = 2.34;
    const windowSide = new THREE.Mesh(winSideGeo, winMat);
    windowSide.position.y = 2.34;
    const eaves = new THREE.Mesh(eaveGeo, eavesMat);
    eaves.position.y = 2.72;
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 3.12;
    roof.rotation.y = Math.PI / 4;
    const antenna = new THREE.Mesh(antennaGeo, metalMat);
    antenna.position.set(0, 3.82, 0);
    tower.add(cabin, windowFront, windowSide, eaves, roof, antenna);

    tower.position.set(toX(towerX), crestY - 0.35, -27);
    tower.rotation.y = -0.28;
    // Merge static tower parts by material.
    this.addBaked(tower, 100);
    legGeo.dispose();
    footGeo.dispose();
    braceGeo.dispose();
    kneeGeo.dispose();
    deckGeo.dispose();
    railPostGeo.dispose();
    railBarGeo.dispose();
    cabinGeo.dispose();
    winGeo.dispose();
    winSideGeo.dispose();
    eaveGeo.dispose();
    roofGeo.dispose();
    antennaGeo.dispose();
  }

  private buildCloudSea(fromXSim: number, toXSim: number, terrainAt: (sx: number) => number, r: () => number) {
    const buildLayer = (count: number, zMin: number, zSpan: number, yDrop: number, ySpread: number) => {
      const geos: THREE.BufferGeometry[] = [];
      for (let i = 0; i < count; i++) {
        const sx = THREE.MathUtils.lerp(fromXSim, toXSim, i / Math.max(1, count - 1)) + (r() - 0.5) * 140;
        const bx = toX(sx);
        const by = terrainAt(sx) - (yDrop + r() * ySpread);
        const bz = zMin - r() * zSpan;
        const puffs = 3 + (i % 3);
        for (let k = 0; k < puffs; k++) {
          const g = new THREE.IcosahedronGeometry(1, 1);
          const rx = 1.85 + r() * 1.4;
          const ry = 0.58 + r() * 0.32;
          const rz = 1.3 + r() * 0.9;
          g.scale(rx, ry, rz);
          g.translate(
            bx + (k - (puffs - 1) * 0.5) * 1.9,
            by + (k % 2 ? 0.18 : -0.1) + (r() - 0.5) * 0.18,
            bz + (r() - 0.5) * 0.7,
          );
          geos.push(g);
        }
      }
      const merged = mergeGeometries(geos, false)!;
      for (const g of geos) g.dispose();
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.cloudSeaMat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.disposables.push(() => merged.dispose());
      return mesh;
    };

    // Two batched parallax cloud layers seated cleanly in the valley gaps between nearBand (-27) and farBand (-48) so they never slice through ridge geometry.
    this.nearClouds = buildLayer(8, -33.5, 4, 1.55, 0.85);
    this.farClouds = buildLayer(8, -41.5, 4, 2.85, 1.15);
    this.group.add(this.nearClouds, this.farClouds);
  }

  applyAtmosphere(a: Atmosphere) {
    // Sunny-grade aerial perspective: push the entire midground (ridges AND props/landmarks) behind a cohesive veil of atmospheric fog!
    const fogPull = 0.34 + 0.18 * a.climb;
    this.nearMat.color.setRGB(1, 1, 1).lerp(a.fog, fogPull);
    this.farMat.color.setRGB(1, 1, 1).lerp(a.fog, Math.min(0.82, fogPull + 0.14));
    this.cloudSeaMat.color.copy(a.cloud);
    this.cloudSeaMat.emissive.copy(a.cloudGlow);
    for (const entry of this.fogMaterials) {
      const w = THREE.MathUtils.clamp(fogPull * entry.pull, 0.25, 0.78);
      entry.mat.color.copy(entry.baseColor).lerp(a.fog, w);
      if (entry.baseEmissive.r > 0 || entry.baseEmissive.g > 0 || entry.baseEmissive.b > 0) {
        // Keep distant glowing windows/beacons warm but softly dimmed so they never rival foreground hazards.
        entry.mat.emissive.copy(entry.baseEmissive).multiplyScalar(0.52);
      }
    }
  }

  update(_dt: number, t: number) {
    this.waterfallTime.value = t;
    if (this.mistMesh) {
      const pulse = 0.92 + 0.14 * Math.sin(t * 2.2);
      this.mistMesh.scale.set(pulse, 0.85 + 0.25 * Math.cos(t * 1.9), 1);
      this.mistMesh.position.y = this.mistBaseY + Math.sin(t * 1.7) * 0.08;
    }
    if (this.nearClouds) this.nearClouds.position.x = Math.sin(t * 0.08) * 1.8;
    if (this.farClouds) this.farClouds.position.x = Math.cos(t * 0.06) * 2.4;
    if (this.cableCar && this.quality !== 'low') {
      const u = 0.5 - 0.5 * Math.cos(t * 0.065 + 0.4);
      this.cableCar.position.set(
        THREE.MathUtils.lerp(this.cableFrom.x, this.cableTo.x, u),
        THREE.MathUtils.lerp(this.cableFrom.y, this.cableTo.y, u) - 0.22,
        this.cableFrom.z,
      );
      this.cableCar.rotation.z = Math.sin(t * 1.1) * 0.05;
    }
    if (this.cabinSmoke && this.quality !== 'low') {
      const count = this.cabinSmoke.count;
      for (let i = 0; i < 5; i++) {
        const u = (t * 0.13 + i / 5) % 1;
        _smokePos.set(
          this.cabinSmokeOrigin.x + Math.sin(u * 4.2 + i) * 0.08 + u * 0.22,
          this.cabinSmokeOrigin.y + u * 1.85,
          this.cabinSmokeOrigin.z + Math.cos(u * 3.4 + i) * 0.05,
        );
        _smokeScale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (0.55 + u * 1.1)));
        _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
        this.cabinSmoke.setMatrixAt(i, _smokeMat);
      }
      if (count !== 5) this.cabinSmoke.count = 5;
      this.cabinSmoke.instanceMatrix.needsUpdate = true;
    }
    if (this.volcanoPuff && this.volcanoPuffMat && this.volcanoPuffOrigins.length > 0) {
      const allowed = this.quality !== 'low' && !this.reducedMotion;
      const cycleT = ((t % VOLCANO_PUFF_PERIOD) + VOLCANO_PUFF_PERIOD) % VOLCANO_PUFF_PERIOD;
      const active = allowed && cycleT < VOLCANO_PUFF_LIFE;
      this.volcanoPuff.visible = active;
      if (active) {
        const u = cycleT / VOLCANO_PUFF_LIFE;
        this.volcanoPuffMat.opacity = Math.sin(u * Math.PI) * 0.62;
        const origins = this.volcanoPuffOrigins;
        for (let i = 0; i < VOLCANO_PUFF_COUNT; i++) {
          const origin = origins[i % origins.length];
          const delay = (i / VOLCANO_PUFF_COUNT) * 0.28;
          const lu = THREE.MathUtils.clamp((u - delay) / (1 - delay), 0, 1);
          const spread = (i - (VOLCANO_PUFF_COUNT - 1) * 0.5) * 0.58;
          _smokePos.set(
            origin.x + spread * (0.35 + lu * 1.8) + lu * 3.0,
            origin.y + lu * (6.6 + (i % 3) * 1.15),
            origin.z + ((i % 2) - 0.5) * 1.1,
          );
          const s = Math.max(0.01, Math.sin(lu * Math.PI) * (0.9 + lu * 2.3) * (0.85 + (i % 3) * 0.18));
          _smokeScale.set(s * 1.2, s * 0.88, s);
          _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
          this.volcanoPuff.setMatrixAt(i, _smokeMat);
        }
        this.volcanoPuff.count = VOLCANO_PUFF_COUNT;
        this.volcanoPuff.instanceMatrix.needsUpdate = true;
      } else {
        this.volcanoPuff.count = 0;
      }
    }
    if (this.steamPlumes && this.steamOrigins.length > 0) {
      const allowed = this.quality !== 'low' && !this.reducedMotion;
      this.steamPlumes.visible = allowed;
      if (allowed) {
        const origins = this.steamOrigins;
        for (let i = 0; i < STEAM_PUFF_COUNT; i++) {
          const origin = origins[i % origins.length];
          const localIdx = Math.floor(i / origins.length);
          const rate = this.steamMode === 'glacier' ? 0.24 : this.steamMode === 'timber' ? 0.08 : 0.16;
          const u = ((t * rate + localIdx * 0.25 + (i % origins.length) * 0.17) % 1 + 1) % 1;
          if (this.steamMode === 'glacier') {
            // Fast wind-whipped alpine spindrift blowing sideways off glacier ridge crests
            _smokePos.set(
              origin.x - u * 6.8 + Math.sin(u * 5.0 + i) * 0.35,
              origin.y + Math.sin(u * Math.PI) * 1.35 + u * 1.2,
              origin.z + ((i % 3) - 1) * 0.75,
            );
            const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.65 + u * 1.45));
            _smokeScale.set(s * 1.85, s * 0.52, s * 0.85);
          } else if (this.steamMode === 'timber') {
            // Slow drifting autumn valley fog banks hovering low across the timber gorges
            _smokePos.set(
              origin.x + (u - 0.5) * 7.2 + Math.sin(u * 3.1 + i) * 0.55,
              origin.y + u * 2.1 + Math.cos(u * 4.0 + i) * 0.22,
              origin.z + ((i % 3) - 1) * 0.9,
            );
            const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.95 + u * 1.45));
            _smokeScale.set(s * 2.1, s * 0.62, s * 0.95);
          } else {
            _smokePos.set(
              origin.x + Math.sin(u * 4.5 + i) * 0.45 + u * 0.9,
              origin.y + u * 5.2,
              origin.z + ((i % 3) - 1) * 0.65,
            );
            const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.75 + u * 1.65));
            _smokeScale.set(s * 1.15, s * 0.92, s);
          }
          _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
          this.steamPlumes.setMatrixAt(i, _smokeMat);
        }
        this.steamPlumes.count = STEAM_PUFF_COUNT;
        this.steamPlumes.instanceMatrix.needsUpdate = true;
      } else {
        this.steamPlumes.count = 0;
      }
    }
  }

  dispose() {
    this.clearStatic();
    this.nearMat.dispose();
    this.farMat.dispose();
    this.cloudSeaMat.dispose();
    this.group.removeFromParent();
  }
}
