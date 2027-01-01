import * as THREE from 'three';
import { getLevel, type LevelDef } from '../sim/level';
import type { Sim } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { BiomeMap } from './biomes';
import { toX, toY } from './coords';
import { toon, toonVertexColors } from './materials';
import { seededRng } from './rng';
import { resolveTheme } from './themes';
import {
  addCableCarInfrastructure,
  addGenericDecorAt,
  addTimberFirLine,
  buildAlpineLookoutTower,
  buildGlacierCluster,
  buildGlacierLookoutTower,
  buildTimberCluster,
} from './midground/alpine-landmarks';
import {
  applyMidgroundAtmosphere,
  buildCabinSmoke,
  buildCableCarVehicle,
  buildCloudSea,
  updateMidgroundMotion,
  type MidgroundMotionState,
} from './midground/celestial-motion';
import {
  addCabin,
  buildDesertLookoutTower,
  buildTimberGlacierPlumes,
  buildVolcanicCluster,
  buildVolcanicConesAndPlumes,
  buildVolcanicLookoutTower,
} from './midground/ember-sand-landmarks';
import { buildWaterfall } from './midground/waterfalls';
import {
  MidgroundMatFactory,
  addBakedToGroup,
  buildRidgeBand,
  computeExtraLavaFalls,
  createDecorGeos,
  createDecorMats,
  createRidgeHeightFns,
  disposeDecorGeos,
  type QualityLevel,
} from './midground/primitives';

const midgroundByScene = new WeakMap<THREE.Scene, MidgroundView>();

/** Forward WorldView quality preset changes to the MidgroundView registered on the same scene. */
export function setMidgroundQualityForScene(scene: THREE.Scene, q: QualityLevel) {
  midgroundByScene.get(scene)?.setQuality(q);
}

/** Forward reducedMotion changes to the MidgroundView registered on the same scene. */
export function setMidgroundReducedMotionForScene(scene: THREE.Scene, rm: boolean) {
  midgroundByScene.get(scene)?.setReducedMotion(rm);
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
  private decorGroup: THREE.Group | null = null;
  private quality: QualityLevel = 'high';
  private reducedMotion = false;
  private levelId = '';
  private levelRef: LevelDef | null = null;
  private lookKey = '';
  private disposables: (() => void)[] = [];
  private matFactory = new MidgroundMatFactory(this.disposables);
  private motion: MidgroundMotionState = {
    waterfallTime: { value: 0 },
    nearClouds: null,
    farClouds: null,
    mistMesh: null,
    mistBaseY: 0,
    cableCar: null,
    cableFrom: new THREE.Vector3(),
    cableTo: new THREE.Vector3(),
    cabinSmoke: null,
    cabinSmokeOrigin: new THREE.Vector3(),
    volcanoPuff: null,
    volcanoPuffMat: null,
    volcanoPuffOrigins: [],
    steamPlumes: null,
    steamOrigins: [],
    steamMode: 'volcanic',
  };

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
    if (this.motion.volcanoPuff && (q === 'low' || this.reducedMotion)) {
      this.motion.volcanoPuff.visible = false;
      this.motion.volcanoPuff.count = 0;
    }
    if (this.motion.steamPlumes && (q === 'low' || this.reducedMotion)) {
      this.motion.steamPlumes.visible = false;
      this.motion.steamPlumes.count = 0;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    if (this.motion.volcanoPuff && reducedMotion) {
      this.motion.volcanoPuff.visible = false;
      this.motion.volcanoPuff.count = 0;
    }
    if (this.motion.steamPlumes && reducedMotion) {
      this.motion.steamPlumes.visible = false;
      this.motion.steamPlumes.count = 0;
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
    this.matFactory.clear();
    this.group.clear();
    this.decorGroup = null;
    this.motion.nearClouds = null;
    this.motion.farClouds = null;
    this.motion.mistMesh = null;
    this.motion.cableCar = null;
    this.motion.cabinSmoke = null;
    this.motion.volcanoPuff = null;
    this.motion.volcanoPuffMat = null;
    this.motion.volcanoPuffOrigins.length = 0;
    this.motion.steamPlumes = null;
    this.motion.steamOrigins.length = 0;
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
    const extraLavaFalls = computeExtraLavaFalls(
      mg, biomes, dropStart, dropEnd, minDomain, maxDomain, waterfallX, towerX,
    );
    const { nearHeight, farHeight } = createRidgeHeightFns(
      mg, dropStart, dropEnd, waterfallX, extraLavaFalls,
    );

    const nearBand = buildRidgeBand(biomes, terrainAt, {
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
    const farBand = buildRidgeBand(biomes, terrainAt, {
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
    const geos = createDecorGeos();
    const mats = createDecorMats(this.matFactory, mg);

    if (isTimber) {
      addTimberFirLine(decor, this.matFactory, geos, minDomain, biomes.ridgeX, waterfallX, terrainAt, nearHeight);
    }

    // Keep Sunny's calm midground rhythm so silhouettes never crowd the playable slope lip.
    for (let sx = minDomain - 500; sx < maxDomain + 200; sx += 112 + r() * 140) {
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
        const cluster = buildTimberCluster(geos, mats, b, r);
        cluster.position.set(toX(sx), y - r() * 0.2, z);
        decor.add(cluster);
      } else if (isGlacier) {
        const cluster = buildGlacierCluster(geos, mats, b, r);
        cluster.position.set(toX(sx), y - r() * 0.2, z);
        decor.add(cluster);
      } else if (isVolcanic && b !== 'meadow') {
        const cluster = buildVolcanicCluster(geos, mats, b, r);
        cluster.position.set(toX(sx), y - r() * 0.2, z);
        decor.add(cluster);
      } else {
        addGenericDecorAt(decor, geos, mats, mg, b, sx, y, z, r);
      }
    }

    const cable = sim.level.midground?.cableCar;
    const cabinX = sim.level.midground?.cabinX;
    const extraGeos: THREE.BufferGeometry[] = [];
    if (cable && cable.x2 > cable.x1) {
      addCableCarInfrastructure(
        decor, this.matFactory, extraGeos, cable, terrainAt, this.motion.cableFrom, this.motion.cableTo,
      );
    }
    if (cabinX !== undefined) {
      const cy = terrainAt(cabinX) + nearHeight(cabinX) + 0.42;
      addCabin(decor, this.matFactory, extraGeos, mg, cabinX, cy, this.motion.cabinSmokeOrigin);
    }
    this.decorGroup = addBakedToGroup(this.group, this.disposables, decor, 48);
    this.decorGroup.name = 'midgroundDecor';
    this.decorGroup.visible = this.quality !== 'low';
    disposeDecorGeos(geos);
    for (const geo of extraGeos) geo.dispose();

    if (cable && cable.x2 > cable.x1) {
      this.motion.cableCar = buildCableCarVehicle(this.decorGroup, this.disposables, this.matFactory, isGlacier);
    }
    if (cabinX !== undefined && this.decorGroup) {
      this.motion.cabinSmoke = buildCabinSmoke(this.decorGroup, this.disposables);
    }

    if (mg.waterfallKind === 'lava') {
      const volcanic = buildVolcanicConesAndPlumes(
        this.group, this.disposables, this.matFactory, biomes, sim.level.summitX,
        minDomain, maxDomain, terrainAt, nearHeight, farHeight,
      );
      this.motion.volcanoPuff = volcanic.volcanoPuff;
      this.motion.volcanoPuffMat = volcanic.volcanoPuffMat;
      this.motion.volcanoPuffOrigins = volcanic.volcanoPuffOrigins;
      this.motion.steamPlumes = volcanic.steamPlumes;
      this.motion.steamOrigins = volcanic.steamOrigins;
      this.motion.steamMode = 'volcanic';
    } else if (isTimber || isGlacier) {
      const plumes = buildTimberGlacierPlumes(
        this.group, this.disposables, isGlacier, minDomain, maxDomain, terrainAt, nearHeight,
      );
      this.motion.steamPlumes = plumes.steamPlumes;
      this.motion.steamOrigins = plumes.steamOrigins;
      this.motion.steamMode = isGlacier ? 'glacier' : 'timber';
    }

    if (waterfallX !== undefined) {
      const mist = buildWaterfall(
        this.group, this.disposables, this.motion.waterfallTime,
        waterfallX, terrainAt(waterfallX) + nearHeight(waterfallX) - 0.05,
        mg.waterfallTint, mg.waterfallKind, sim.level.midground?.waterfallStyle ?? 'cliff',
      );
      this.motion.mistMesh = mist.mistMesh;
      this.motion.mistBaseY = mist.mistBaseY;
    }
    for (const fx of extraLavaFalls) {
      const mist = buildWaterfall(
        this.group, this.disposables, this.motion.waterfallTime,
        fx, terrainAt(fx) + nearHeight(fx) - 0.05,
        mg.waterfallTint, 'lava', 'cliff',
      );
      this.motion.mistMesh = mist.mistMesh;
      this.motion.mistBaseY = mist.mistBaseY;
    }
    if (towerX !== undefined) {
      const towerCrestY = terrainAt(towerX) + nearHeight(towerX) + 0.35;
      if (mg.landmarkStyle === 'desert') {
        buildDesertLookoutTower(this.group, this.disposables, towerX, towerCrestY);
      } else if (mg.landmarkStyle === 'volcanic') {
        buildVolcanicLookoutTower(this.group, this.disposables, this.matFactory, towerX, towerCrestY);
      } else if (mg.landmarkStyle === 'glacier') {
        buildGlacierLookoutTower(this.group, this.disposables, this.matFactory, towerX, towerCrestY);
      } else {
        buildAlpineLookoutTower(this.group, this.disposables, this.matFactory, towerX, towerCrestY);
      }
    }
    const clouds = buildCloudSea(
      this.group, this.disposables, this.cloudSeaMat,
      sim.level.summitX - 700, Math.max(sim.level.summitX + 900, maxDomain - 150), terrainAt, r,
    );
    this.motion.nearClouds = clouds.nearClouds;
    this.motion.farClouds = clouds.farClouds;
  }

  applyAtmosphere(a: Atmosphere) {
    applyMidgroundAtmosphere(a, this.nearMat, this.farMat, this.cloudSeaMat, this.matFactory.fogMaterials);
  }

  update(_dt: number, t: number) {
    updateMidgroundMotion(this.motion, t, this.quality, this.reducedMotion);
  }

  dispose() {
    this.clearStatic();
    this.nearMat.dispose();
    this.farMat.dispose();
    this.cloudSeaMat.dispose();
    this.group.removeFromParent();
  }
}
