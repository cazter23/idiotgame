import { registerLandmarks, type FieldLandmark } from './story/discoveries';
import type { StoryField } from './story/field';
import * as THREE from 'three';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, ShrineMonumentId, ChronoSkinId, TetherSkinId } from '../sim/citations';
import { getLevel, type LevelDef } from '../sim/level';
import type { Sim, SimEvent } from '../sim/sim';
import { GRAVE_Z, GRAVE_Z_SPREAD, SHRINE_Z, fromX, toLen, toX, toY } from './coords';
import { activeGarys } from './mountain-kit';
import {
  GLOW_PLANE_GEO,
  getGlowTexture,
  isOutlineMaterial,
  setGlowQuality,
  toon,
  toonRamp,
} from './materials';
import { bakeStatic } from './bake';
import { PillarView } from './pillar-view';
import { NimbusView } from './nimbus-view';
import { TetherView } from './tether-view';
import { ChronoView } from './chrono-view';
import { SkyRockMarkers } from './sky-rock-markers';
import { viewOf, type Follower } from './hazards';
import { applyLavaPitGust } from './hazards/lava-pit-view';
import type { Atmosphere } from './atmosphere';
import { setAmbientQualityForScene, setAmbientReducedMotionForScene } from './ambient';
import { setMidgroundQualityForScene, setMidgroundReducedMotionForScene } from './midground';
import { BiomeMap } from './biomes';
import { applyGrassGust, createGrassUniforms, decayGrassGust } from './meadow';
import { buildTerrain } from './world-terrain';
import {
  buildCloudBackdrop,
  buildLandmarks,
  scatterScenery,
  updateCloudBatches,
  type CloudBackdrop,
  type LandmarksResult,
} from './world-scenery';
import { PerchedBirds, buildPerchPoints, type BirdFlushInfo, type PerchPoint } from './wildlife';
import { RunScars } from './scars';
import { makeGrave, makeShrine } from './models';
import { onMarmotEvent } from './scenery/landmarks';
import { resetMarmotPerformance, updateMarmotPerformance } from './vignettes/marmot-anim';

type WorldQuality = 'low' | 'medium' | 'high';

const _plantBox = new THREE.Box3();
const _plantSize = new THREE.Vector3();
const _ribbonAnchor = new THREE.Vector3();
const _ribbonColor = new THREE.Color();
const _ribbonPos = new THREE.Vector3();
const _ribbonScale = new THREE.Vector3();
const _ribbonEuler = new THREE.Euler();
const _ribbonQuat = new THREE.Quaternion();
const _ribbonMat = new THREE.Matrix4();
const _glowEuler = new THREE.Euler(-Math.PI / 2, 0, 0, 'ZYX');
const _glowQuat = new THREE.Quaternion().setFromEuler(_glowEuler);
const _glowPos = new THREE.Vector3();
const _glowScale = new THREE.Vector3();
const _glowMat = new THREE.Matrix4();
const _glowColor = new THREE.Color();
const _staticFlamePos = new THREE.Vector3();
const MAX_SHRINE_RIBBONS = 32;
const DEFAULT_CULL_HALF_SPAN = 1350;
/** Wide, global, or continuously moving hazards that should always update even when far from the camera center. */
const ALWAYS_UPDATE_HAZARDS = new Set<string>([
  'avalanche',
  'boulder',
  'snowball',
  'storm',
  'lavaBomb',
  'dustDevil',
  'sunFlare',
  'soulTube',
]);

interface AnimatedObj {
  obj: THREE.Object3D;
  simX: number;
}

function isHazardInSpan(h: Sim['hazards'][number], cx: number, span: number): boolean {
  const def = (h as { def?: { x1?: number; x2?: number } }).def;
  if (def && typeof def.x1 === 'number' && typeof def.x2 === 'number') {
    const lo = Math.min(def.x1, def.x2);
    const hi = Math.max(def.x1, def.x2);
    return hi >= cx - span && lo <= cx + span;
  }
  const swarmX = (h as { swarmX?: number }).swarmX;
  if (typeof swarmX === 'number' && Math.abs(swarmX - cx) <= span) return true;
  return Math.abs(h.lurePoint().x - cx) <= span;
}
const WINDSOCK_POLE_GEO = new THREE.CylinderGeometry(0.036, 0.048, 2.25, 6);
const WINDSOCK_BAND_A_GEO = new THREE.CylinderGeometry(0.075, 0.125, 0.34, 8, 1, true);
const WINDSOCK_BAND_B_GEO = new THREE.CylinderGeometry(0.055, 0.075, 0.28, 8, 1, true);
const WINDSOCK_BAND_C_GEO = new THREE.CylinderGeometry(0.035, 0.055, 0.24, 8, 1, true);
const CHECKPOINT_POLE_GEO = new THREE.CylinderGeometry(0.04, 0.055, 2.05, 6);
const CHECKPOINT_CAP_GEO = new THREE.SphereGeometry(0.075, 7, 5);
const CHECKPOINT_FLAG_GEO = new THREE.ConeGeometry(0.28, 0.72, 3);
const CHECKPOINT_STONE_GEO = new THREE.DodecahedronGeometry(0.22, 0);
const PAD_BASE_GEO = new THREE.BoxGeometry(1, 0.14, 1.38);
const PAD_PLATE_GEO = new THREE.BoxGeometry(1, 0.1, 1.12);
const PAD_STRIPE_GEO = new THREE.BoxGeometry(0.16, 0.11, 1.14);

/**
 * Builds the static diorama and keeps the dynamic props (bears, boulders,
 * pillars, shrines, graves) in sync with the simulation.
 */
export class WorldView {
  readonly group = new THREE.Group();
  private dynamic = new THREE.Group();
  /** The moving part of each hazard's look, by hazard id. */
  private followers = new Map<number, Follower>();
  private followerKinds = new Map<number, string>();
  private pillarView = new PillarView(this.dynamic);
  private nimbusView = new NimbusView(this.dynamic);
  private tetherView = new TetherView(this.dynamic);
  private chronoView = new ChronoView(this.dynamic);
  private markers = new SkyRockMarkers(this.dynamic);
  private shrineCount = 0;
  private graveCount = 0;
  private flames: AnimatedObj[] = [];
  private spinners: AnimatedObj[] = [];
  private lavaWaxes: AnimatedObj[] = [];
  private shrineAccents: AnimatedObj[] = [];
  private staticFlames: AnimatedObj[] = [];
  private flag!: THREE.Object3D;
  private flagSimX = 0;
  private flagGustWhip = 0;
  private flagGustDir = 1;
  private tent: THREE.Object3D | null = null;
  private tentSimX = 0;
  field?: StoryField;
  discoveries: FieldLandmark[] = [];
  private storyFieldGen = 0;
  private storyFieldPromise: Promise<void> | null = null;
  private storyFieldLoaded = false;
  private updateCamp?: (time: number) => void;
  private tentBaseRotY = 0.38;
  private tentGust = 0;
  private tentGustDir = 1;
  private campGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private reducedMotion = false;
  private cloudBackdrop: CloudBackdrop = { batches: [], minX: 0, span: 1, profile: [] };
  private cloudDrift = 0;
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
  private cliff: ReturnType<typeof buildTerrain>['cliff'] | null = null;
  private vignettes: LandmarksResult['vignettes'] | null = null;
  private levelId = '';
  private levelRef: LevelDef | null = null;
  private biomes!: BiomeMap;
  private marmots: LandmarksResult['marmots'] = [];
  private scorecardGeos: THREE.BufferGeometry[] = [];
  private birds: PerchedBirds | null = null;
  private readonly scars = new RunScars();
  private shrineRibbons: THREE.InstancedMesh | null = null;
  private ribbonAnchors: { x: number; y: number; z: number; phase: number; scale: number; gustWhip: number; gustDir: number }[] = [];
  private shrineGlowPool: THREE.InstancedMesh | null = null;
  private shrineGlowDefs: { x: number; y: number; z: number; slope: number; tier: number }[] = [];
  private windsocks: { pivot: THREE.Group; simX: number; x1: number; x2: number; dir: -1 | 1; phase: number }[] = [];
  private customCheckpoints: { x: number; pivot: THREE.Group; mat: THREE.MeshToonMaterial; lit: boolean; phase: number }[] = [];
  private triggerPads: { x: number; y: number; halfWidth: number; plate: THREE.Mesh; mat: THREE.MeshToonMaterial; pressed: boolean }[] = [];
  private gravityZoneVisuals: { mat: THREE.MeshBasicMaterial; baseOpacity: number; phase: number; x1: number; x2: number }[] = [];
  private readonly shrineGlowGeo = new THREE.SphereGeometry(0.19, 8, 6);
  private readonly shrineGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc46a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private dusk = 0;
  private powerFxId: PowerFxId = 'classic';
  private boulderSkinId: BoulderSkinId = 'classic';
  private shrineMonument: ShrineMonumentId = 'classic';
  private staticDisposables: (() => void)[] = [];

  private readonly previousSceneRender: THREE.Scene['onBeforeRender'];
  private readonly cullMarmots: THREE.Scene['onBeforeRender'] = (renderer, scene, camera, geometry, material, group) => {
    this.previousSceneRender.call(scene, renderer, scene, camera, geometry, material, group);
    if (this.marmots.length === 0) return;
    // Skip orthographic sun shadow-map passes so only the main perspective camera computes marmot frustum culling.
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    // On a narrow screen the camera leads Gary far enough that the payoff needs an earlier cue.
    this.marmotApproachLead = 150 * (1 - THREE.MathUtils.smoothstep(camera.aspect, 0.6, 1.05));
    // scene.onBeforeRender runs before WebGLRenderer updates world matrices, so sync camera and marmot roots first.
    if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    this.marmotFrustum.setFromProjectionMatrix(
      this.marmotCameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      THREE.WebGLCoordinateSystem,
      camera.reversedDepth,
    );
    for (const marmot of this.marmots) {
      const root = marmot.rig.root;
      root.updateWorldMatrix(true, false);
      this.marmotBounds.center.setFromMatrixPosition(root.matrixWorld);
      root.visible = (!marmot.summitParty || this.sim.won) && this.marmotFrustum.intersectsSphere(this.marmotBounds);
    }
  };
  private marmotApproachLead = 0;
  private readonly marmotFrustum = new THREE.Frustum();
  private readonly marmotCameraMatrix = new THREE.Matrix4();
  // Encloses the whole cameo through its largest prop throw or jump.
  private readonly marmotBounds = new THREE.Sphere(new THREE.Vector3(), 3.2);

  constructor(
    private scene: THREE.Scene,
    private sim: Sim,
    build = true,
    private careerFiles?: () => { totalDeaths: number; totalShrines: number },
  ) {
    scene.add(this.group);
    scene.add(this.dynamic);
    scene.add(this.scars.group);
    setGlowQuality(this.quality);
    this.previousSceneRender = scene.onBeforeRender;
    // Use the actual camera so Field Architect can pan away from Gary and still see its cameos.
    scene.onBeforeRender = this.cullMarmots;
    this.group.name = 'worldStatic';
    this.dynamic.name = 'worldDynamic';
    if (build) this.buildStatic();
  }

  /** Release static, dynamic and pooled GPU resources owned by this world view. */
  dispose() {
    if (this.scene.onBeforeRender === this.cullMarmots) this.scene.onBeforeRender = this.previousSceneRender;
    this.disposeStatic();
    for (const f of this.followers.values()) f.dispose?.();
    this.followers.clear();
    this.followerKinds.clear();
    this.pillarView.clear();
    this.nimbusView.clear();
    this.tetherView.clear();
    this.chronoView.clear();
    this.markers.clear();
    this.dynamic.clear();
    this.group.clear();
    this.scars.dispose();
    this.cloudMat.dispose();
    this.shrineGlowGeo.dispose();
    this.shrineGlowMat.dispose();
    this.scene.remove(this.group, this.dynamic, this.scars.group);
  }

  get hasLevel(): boolean {
    return this.levelId !== '';
  }

  setPowerFxTheme(id: PowerFxId) {
    this.powerFxId = id;
    this.pillarView.setPowerFxTheme(id);
    this.nimbusView.setPowerFxTheme(id);
    this.tetherView.setPowerFxTheme(id);
    this.chronoView.setPowerFxTheme(id);
  }

  setEarthSkin(id: EarthSkinId) {
    this.pillarView.setEarthSkin(id);
  }

  setBoulderSkin(id: BoulderSkinId) {
    if (this.boulderSkinId === id) return;
    this.boulderSkinId = id;
    // Boulders are rebuilt on next update so a live skin swap never leaves stale models.
    for (const [hazardId, follower] of [...this.followers]) {
      if (this.followerKinds.get(hazardId) !== 'boulder') continue;
      this.dynamic.remove(follower.object);
      follower.dispose?.();
      this.followers.delete(hazardId);
      this.followerKinds.delete(hazardId);
    }
  }

  setNimbusSkin(id: NimbusSkinId) {
    this.nimbusView.setNimbusSkin(id);
  }

  setChronoSkin(id: ChronoSkinId) {
    this.chronoView.setChronoSkin(id);
  }

  setTetherSkin(id: TetherSkinId) {
    this.tetherView.setTetherSkin(id);
  }

  setShrineMonument(id: ShrineMonumentId) {
    this.shrineMonument = id;
  }

  /**
   * Scale world scene detail for low/medium/high quality presets and forward to ambient/midground views.
   * Gameplay silhouettes (Gary, hazards, terrain, signs) stay crisp across all presets.
   */
  setQuality(q: WorldQuality): void {
    this.quality = q;
    this.applyQuality();
    setGlowQuality(q);
    this.tetherView.setQuality(q);
    this.chronoView.setQuality(q);
    setAmbientQualityForScene(this.scene, q);
    setMidgroundQualityForScene(this.scene, q);
  }

  /** Forward reducedMotion preference to ambient, midground, tether, and cliff pulse animations. */
  setReducedMotion(reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    this.tetherView.setReducedMotion(reducedMotion);
    this.chronoView.setReducedMotion(reducedMotion);
    setAmbientReducedMotionForScene(this.scene, reducedMotion);
    setMidgroundReducedMotionForScene(this.scene, reducedMotion);
    if (reducedMotion) {
      this.flagGustWhip = 0;
      this.tentGust = 0;
    }
  }

  private applyQuality() {
    const low = this.quality === 'low';
    const medium = this.quality === 'medium';
    if (this.campGlow) this.campGlow.visible = !low;
    if (this.shrineGlowPool) this.shrineGlowPool.visible = !low;
    for (const m of this.decorOutlines) m.visible = !low;
    if (this.bakedClutter) this.bakedClutter.visible = !low;
    for (const entry of this.clutterMeshes) {
      entry.mesh.castShadow = !low && !medium && entry.castShadow;
    }
    if (this.meadowMesh) this.meadowMesh.visible = !low;
    for (const batch of this.cloudBackdrop.batches) {
      batch.inst.count = low ? Math.ceil(batch.defs.length / 2) : batch.defs.length;
    }
    this.birds?.setQuality(this.quality);
    this.scars.setQuality(this.quality);
    this.updateClouds();
  }

  /**
   * Swap to a fresh simulation. Restarts on the same mountain keep the static diorama intact;
   * switching to a different mountain disposes and rebuilds the static world cleanly.
   */
  setSim(sim: Sim) {
    const changedCamp = Boolean(sim.level.hasDynamicCamp || sim.level.hasStoryCamp) && sim.mode !== this.sim.mode;
    this.sim = sim;
    this.dynamic.clear();
    for (const f of this.followers.values()) f.dispose?.();
    this.followers.clear();
    this.followerKinds.clear();
    this.pillarView.clear();
    this.nimbusView.clear();
    this.tetherView.clear();
    this.chronoView.clear();
    this.markers.clear();
    this.flames = [];
    this.spinners = [];
    this.lavaWaxes = [];
    this.shrineAccents = [];
    this.shrineCount = 0;
    this.graveCount = 0;
    this.ribbonAnchors = [];
    this.shrineGlowDefs = [];
    if (this.shrineRibbons) this.shrineRibbons.count = 0;
    if (this.shrineGlowPool) this.shrineGlowPool.count = 0;
    this.flagGustWhip = 0;
    this.tentGust = 0;
    this.vignettes?.reset();
    for (const marmot of this.marmots) resetMarmotPerformance(marmot);
    this.birds?.reset();
    this.scars.clear();

    const sameLevel = sim.level.id === this.levelId && (Boolean(getLevel(sim.level.id)) || sim.level === this.levelRef);
    if (changedCamp || !sameLevel) {
      this.disposeStatic();
      this.buildStatic();
    } else {
      // Reset cloud drift on same-mountain restart so clouds never drift off-mountain across sessions.
      this.cloudDrift = 0;
      this.updateClouds();
    }
  }

  /** Force-rebuild static terrain and scenery (e.g. after WebGL context restoration). */
  rebuildStatic() {
    if (!this.hasLevel) return;
    this.disposeStatic();
    this.buildStatic();
  }

  private disposeStatic() {
    this.storyFieldGen++;
    this.storyFieldPromise = null;
    this.storyFieldLoaded = false;
    for (const fn of this.staticDisposables) fn();
    this.staticDisposables.length = 0;
    this.group.clear();
    this.decor.clear();
    this.clutterDecor.clear();
    this.decorOutlines = [];
    this.clutterMeshes = [];
    this.bakedClutter = null;
    this.meadowMesh = null;
    this.cliff = null;
    this.vignettes = null;
    this.staticFlames = [];
    this.marmots = [];
    this.scorecardGeos = [];
    this.birds = null;
    this.shrineRibbons = null;
    this.shrineGlowPool = null;
    this.shrineGlowDefs = [];
    this.ribbonAnchors = [];
    this.windsocks = [];
    this.customCheckpoints = [];
    this.triggerPads = [];
    this.gravityZoneVisuals = [];
    this.campGlow = null;
    this.tent = null;
    this.field = undefined;
    this.discoveries = [];
    this.updateCamp = undefined;
    this.cloudBackdrop = { batches: [], minX: 0, span: 1, profile: [] };
    this.cloudDrift = 0;
    this.levelId = '';
    this.levelRef = null;
  }

  /**
   * Lazily load and mount the active mountain's story field when applicable.
   * Guarded by a generation counter so level switches or disposals never leak stale props.
   */
  ensureStoryField(): Promise<void> {
    if (!this.levelId || !this.sim.level.hasStoryCamp || this.sim.mode !== 'casual') {
      return Promise.resolve();
    }
    if (this.field || this.storyFieldLoaded) return Promise.resolve();
    if (this.storyFieldPromise) return this.storyFieldPromise;
    const gen = this.storyFieldGen;
    const sim = this.sim;
    const levelId = sim.level.id;
    const parent = this.group;
    const files = this.careerFiles?.();
    const isCancelled = () => gen !== this.storyFieldGen || this.levelId !== levelId;
    const promise = import('./story/field')
      .then((m) => m.loadField(sim, parent, files, isCancelled))
      .then((loaded) => {
        if (!loaded) return;
        if (isCancelled()) {
          loaded.dispose();
          return;
        }
        this.field = loaded;
        this.storyFieldLoaded = true;
        this.discoveries.push(...registerLandmarks(levelId, loaded.landmarks));
        this.staticDisposables.push(loaded.dispose);
        loaded.update(sim.gary.x, 0, this.reducedMotion);
      })
      .catch((err) => {
        if (gen === this.storyFieldGen) this.storyFieldPromise = null;
        console.error('[WorldView] Failed to load story field:', err);
      });
    this.storyFieldPromise = promise;
    return promise;
  }

  private buildStatic() {
    this.storyFieldGen++;
    this.storyFieldPromise = null;
    this.storyFieldLoaded = false;
    this.levelId = this.sim.level.id;
    this.levelRef = this.sim.level;
    this.biomes = new BiomeMap(this.sim.level.biomes, this.sim.level.visualTheme, this.sim.level.themeOverrides);
    this.decor = new THREE.Group();
    this.clutterDecor = new THREE.Group();
    const onDispose = (...fns: (() => void)[]) => this.staticDisposables.push(...fns);
    const terrain = buildTerrain(this.sim, this.biomes, this.grassUniforms, this.group, onDispose);
    this.cliff = terrain.cliff;
    this.meadowMesh = terrain.meadowMesh;

    const sceneCtx = {
      group: this.group,
      decor: this.decor,
      biomes: this.biomes,
      onDispose,
    };
    for (const h of this.sim.hazards) viewOf(h).build?.(h, this.sim, sceneCtx);
    const scatterPerches: PerchPoint[] = [];
    scatterScenery(this.sim, this.biomes, this.decor, this.clutterDecor, scatterPerches);
    const perches = buildPerchPoints(this.sim, scatterPerches);
    const birds = new PerchedBirds(this.group, perches);
    this.birds = birds;
    onDispose(() => birds.dispose());
    this.cloudBackdrop = buildCloudBackdrop(this.sim, this.group, this.cloudMat, onDispose);
    this.cloudDrift = 0;
    const landmarks = buildLandmarks(this.sim, this.group, this.decor, this.biomes, onDispose);
    if (this.sim.level.hasStoryCamp && this.sim.mode === 'casual') {
      void this.ensureStoryField();
    }
    this.flag = landmarks.flag;
    this.flagSimX = landmarks.flagX;
    this.tent = landmarks.tent;
    this.tentBaseRotY = this.tent.rotation.y;
    this.updateCamp = landmarks.updateCamp;
    this.tentSimX = landmarks.tentX;
    this.campGlow = landmarks.campGlow;
    this.vignettes = landmarks.vignettes;
    if (landmarks.staticFlames.length > 0) {
      this.group.updateMatrixWorld(true);
      this.staticFlames = landmarks.staticFlames.map((obj) => {
        obj.getWorldPosition(_staticFlamePos);
        return { obj, simX: fromX(_staticFlamePos.x) };
      });
    } else {
      this.staticFlames = [];
    }
    this.marmots = landmarks.marmots;
    this.scorecardGeos = landmarks.scorecardGeos;

    // Trail windsock poles marking every WindZone boundary so alpine crosswinds & tailwinds are visually unmistakable.
    const windZones = this.sim.level.windZones ?? [];
    if (windZones.length > 0) {
      const poleMat = toon(0x5b4638);
      const sockCreamMat = toon(0xfff5e4, { side: THREE.DoubleSide });
      const headwindMat = toon(0xe85d2a, { side: THREE.DoubleSide });
      const tailwindMat = toon(0xf2b830, { side: THREE.DoubleSide });
      for (let zi = 0; zi < windZones.length; zi++) {
        const z = windZones[zi];
        const dir: -1 | 1 = z.dir ?? -1;
        const accentMat = dir > 0 ? tailwindMat : headwindMat;
        const marks = z.x2 - z.x1 >= 220 ? [z.x1 + 26, z.x2 - 26] : [(z.x1 + z.x2) * 0.5];
        for (let mi = 0; mi < marks.length; mi++) {
          const sx = marks[mi];
          const wx = toX(sx);
          const wy = toY(this.sim.terrain.heightAt(sx));
          const pole = new THREE.Mesh(WINDSOCK_POLE_GEO, poleMat);
          pole.position.set(wx, wy + 1.0, -1.65);
          pole.castShadow = false;
          this.decor.add(pole);

          const pivot = new THREE.Group();
          pivot.name = 'windsockPivot';
          pivot.position.set(wx, wy + 2.08, -1.65);
          // Cone points along +Y in local space so rotating Z smoothly swings it from drooping (-PI) to horizontal (±PI/2).
          const b1 = new THREE.Mesh(WINDSOCK_BAND_A_GEO, accentMat);
          b1.position.y = 0.2;
          const b2 = new THREE.Mesh(WINDSOCK_BAND_B_GEO, sockCreamMat);
          b2.position.y = 0.5;
          const b3 = new THREE.Mesh(WINDSOCK_BAND_C_GEO, accentMat);
          b3.position.y = 0.76;
          pivot.add(b1, b2, b3);
          this.group.add(pivot);
          this.windsocks.push({ pivot, simX: sx, x1: z.x1, x2: z.x2, dir, phase: zi * 2.3 + mi * 1.4 });
        }
      }
    }

    // Custom checkpoint flags placed by Field Architect courses.
    const checkpoints = this.sim.level.checkpoints ?? [];
    if (checkpoints.length > 0) {
      const poleMat = toon(0x6b4726);
      const stoneMat = toon(0x7c7972);
      const capMat = toon(0xffd166, { emissive: 0x5c3e08 });
      for (let i = 0; i < checkpoints.length; i++) {
        const cp = checkpoints[i];
        const wx = toX(cp.x);
        const wy = toY(cp.y ?? this.sim.terrain.heightAt(cp.x)) - 0.04;
        const cz = -1.45;
        const base = new THREE.Mesh(CHECKPOINT_STONE_GEO, stoneMat);
        base.scale.set(1.25, 0.55, 1.05);
        base.position.set(wx, wy + 0.08, cz);
        base.castShadow = false;
        const pole = new THREE.Mesh(CHECKPOINT_POLE_GEO, poleMat);
        pole.position.set(wx, wy + 1.02, cz);
        pole.castShadow = true;
        const cap = new THREE.Mesh(CHECKPOINT_CAP_GEO, capMat);
        cap.position.set(wx, wy + 2.08, cz);
        this.decor.add(base, pole, cap);

        const pivot = new THREE.Group();
        pivot.name = 'customCheckpointFlag';
        pivot.position.set(wx, wy + 1.72, cz);
        const flagMat = new THREE.MeshToonMaterial({
          color: 0xffc857,
          emissive: 0x593a00,
          gradientMap: toonRamp,
          side: THREE.DoubleSide,
        });
        const flagMesh = new THREE.Mesh(CHECKPOINT_FLAG_GEO, flagMat);
        flagMesh.rotation.z = -Math.PI / 2;
        flagMesh.position.set(0.36, 0, 0);
        flagMesh.castShadow = false;
        pivot.add(flagMesh);
        this.group.add(pivot);
        onDispose(() => flagMat.dispose());
        this.customCheckpoints.push({ x: cp.x, pivot, mat: flagMat, lit: false, phase: i * 1.7 });

        if (cp.label && typeof document !== 'undefined') {
          const cv = document.createElement('canvas');
          cv.width = 256;
          cv.height = 56;
          const ctx = cv.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#1f2438';
            ctx.fillRect(0, 0, 256, 56);
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 4;
            ctx.strokeRect(3, 3, 250, 50);
            ctx.fillStyle = '#fff6df';
            ctx.font = 'bold 26px Trebuchet MS, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(cp.label.toUpperCase(), 128, 29, 232);
          }
          const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          const lMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
          const lGeo = new THREE.PlaneGeometry(1.18, 0.26);
          const badge = new THREE.Mesh(lGeo, lMat);
          badge.position.set(wx, wy + 2.38, cz);
          this.group.add(badge);
          onDispose(
            () => tex.dispose(),
            () => lMat.dispose(),
            () => lGeo.dispose(),
          );
        }
      }
    }

    // Interactive pressure-plate trigger pads placed by Field Architect courses.
    const triggerPads = this.sim.level.triggerPads ?? [];
    if (triggerPads.length > 0) {
      const frameMat = toon(0x2d3242);
      const stripeMat = toon(0xffd166, { emissive: 0x3b2a00 });
      for (let i = 0; i < triggerPads.length; i++) {
        const pad = triggerPads[i];
        const widthPx = pad.width ?? 64;
        const w = Math.max(0.6, widthPx / 40);
        const wx = toX(pad.x);
        const padY = pad.y ?? this.sim.terrain.heightAt(pad.x);
        const wy = toY(padY) + 0.02;
        const slope = pad.y !== undefined ? 0 : -this.sim.slopeAt(pad.x);

        const padGroup = new THREE.Group();
        padGroup.name = 'customTriggerPad';
        padGroup.position.set(wx, wy, 0);
        padGroup.rotation.z = slope;

        const base = new THREE.Mesh(PAD_BASE_GEO, frameMat);
        base.scale.set(w, 1, 1);
        base.position.y = 0.04;
        base.receiveShadow = true;

        const plateMat = new THREE.MeshToonMaterial({
          color: 0x38d8c8,
          emissive: 0x0f5d66,
          gradientMap: toonRamp,
        });
        const plate = new THREE.Mesh(PAD_PLATE_GEO, plateMat);
        plate.scale.set(Math.max(0.45, w - 0.14), 1, 1);
        plate.position.y = 0.13;
        plate.receiveShadow = true;

        const stripeOffset = Math.max(0.18, (w - 0.36) * 0.35);
        const sL = new THREE.Mesh(PAD_STRIPE_GEO, stripeMat);
        sL.position.set(-stripeOffset, 0.06, 0);
        const sR = new THREE.Mesh(PAD_STRIPE_GEO, stripeMat);
        sR.position.set(stripeOffset, 0.06, 0);

        padGroup.add(base, plate, sL, sR);
        this.group.add(padGroup);
        onDispose(() => plateMat.dispose());
        this.triggerPads.push({ x: pad.x, y: padY, halfWidth: widthPx * 0.5, plate, mat: plateMat, pressed: false });
      }
    }

    // Localized gravity pockets: a lightweight translucent shimmer box + subtle edge frame per zone.
    const gravityZones = this.sim.level.gravityZones ?? [];
    if (gravityZones.length > 0) {
      for (let i = 0; i < gravityZones.length; i++) {
        const z = gravityZones[i];
        const width = Math.max(0.2, toLen(z.x2 - z.x1));
        const height = Math.max(0.2, toLen(z.yBottom - z.yTop));
        const warm = z.gravityScale > 1;
        const fillColor = warm ? 0xfbbf24 : 0x7dd3fc;
        const edgeColor = warm ? 0xfde68a : 0xc4b5fd;
        const boxGeo = new THREE.BoxGeometry(width, height, 1.8);
        const fillMat = new THREE.MeshBasicMaterial({
          color: fillColor,
          transparent: true,
          opacity: warm ? 0.07 : 0.09,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(boxGeo, fillMat);
        mesh.name = 'gravityZoneShimmer';
        mesh.position.set(toX((z.x1 + z.x2) * 0.5), toY((z.yTop + z.yBottom) * 0.5), 0);
        mesh.renderOrder = 1;
        const edgeGeo = new THREE.EdgesGeometry(boxGeo);
        const edgeMat = new THREE.LineBasicMaterial({
          color: edgeColor,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        });
        const frame = new THREE.LineSegments(edgeGeo, edgeMat);
        frame.name = 'gravityZoneFrame';
        mesh.add(frame);
        this.group.add(mesh);
        onDispose(
          () => boxGeo.dispose(),
          () => fillMat.dispose(),
          () => edgeGeo.dispose(),
          () => edgeMat.dispose(),
        );
        this.gravityZoneVisuals.push({ mat: fillMat, baseOpacity: fillMat.opacity, phase: i * 1.9, x1: z.x1, x2: z.x2 });
      }
    }

    // One pooled InstancedMesh for all planted shrine cloth ribbons.
    const ribbonShape = new THREE.Shape();
    ribbonShape.moveTo(0, 0);
    ribbonShape.lineTo(0.3, -0.015);
    ribbonShape.lineTo(0.1, -0.14);
    ribbonShape.lineTo(0.01, -0.22);
    ribbonShape.closePath();
    const ribbonGeo = new THREE.ShapeGeometry(ribbonShape);
    const ribbonMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: toonRamp,
      side: THREE.DoubleSide,
    });
    const ribbons = new THREE.InstancedMesh(ribbonGeo, ribbonMat, MAX_SHRINE_RIBBONS);
    ribbons.name = 'shrineRibbons';
    ribbons.count = 0;
    ribbons.frustumCulled = false;
    ribbons.castShadow = false;
    ribbons.receiveShadow = false;
    ribbons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Prime instanceColor upfront so planting the first shrine never triggers a mid-climb shader recompile.
    _ribbonColor.setHex(0xffffff);
    for (let i = 0; i < MAX_SHRINE_RIBBONS; i++) ribbons.setColorAt(i, _ribbonColor);
    if (ribbons.instanceColor) ribbons.instanceColor.needsUpdate = true;
    this.group.add(ribbons);
    this.shrineRibbons = ribbons;
    onDispose(
      () => ribbonGeo.dispose(),
      () => ribbonMat.dispose(),
      () => ribbons.dispose(),
    );

    // One pooled InstancedMesh (1 draw call total) for soft warm golden ground glow pools beneath shrines.
    const glowTex = getGlowTexture();
    const glowPoolMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      ...(glowTex ? { map: glowTex } : {}),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const glowPool = new THREE.InstancedMesh(GLOW_PLANE_GEO, glowPoolMat, MAX_SHRINE_RIBBONS);
    glowPool.name = 'shrineGroundGlows';
    glowPool.count = 0;
    glowPool.frustumCulled = false;
    glowPool.castShadow = false;
    glowPool.receiveShadow = false;
    glowPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    _glowColor.setHex(0xffffff);
    for (let i = 0; i < MAX_SHRINE_RIBBONS; i++) glowPool.setColorAt(i, _glowColor);
    if (glowPool.instanceColor) glowPool.instanceColor.needsUpdate = true;
    glowPool.visible = this.quality !== 'low';
    this.group.add(glowPool);
    this.shrineGlowPool = glowPool;
    onDispose(
      () => glowPoolMat.dispose(),
      () => glowPool.dispose(),
    );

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

  private updateClouds() {
    updateCloudBatches(this.cloudBackdrop, this.cloudDrift);
  }

  // ------------------------------------------------------------------ dynamic

  onEvents(events: SimEvent[]): BirdFlushInfo | null {
    this.vignettes?.onEvents(events);
    this.scars.onEvents(events, this.sim);
    for (const e of events) {
      if (e.type === 'gust') {
        // Flip sim Y into world Y (up) so blades bend in the visible gust direction.
        applyGrassGust(this.grassUniforms, toX(e.x), toY(e.y), e.dx, -e.dy, e.strength);
        applyLavaPitGust(toX(e.x), e.strength);
        const gustDir = e.dx < 0 ? -1 : 1;
        // Gust-reactive world props: summit flag whip, shrine ribbon kick, and base-camp tent canvas ripple.
        const proximity = THREE.MathUtils.clamp(e.strength / 4.5, 0.55, 1.25);
        if (Math.abs(e.x - this.flagSimX) <= 550) {
          this.flagGustWhip = Math.max(this.flagGustWhip, proximity);
          this.flagGustDir = gustDir;
        }
        if (Math.abs(e.x - this.tentSimX) <= 450) {
          this.tentGust = Math.max(this.tentGust, proximity);
          this.tentGustDir = gustDir;
        }
        for (const a of this.ribbonAnchors) {
          if (Math.abs(e.x - fromX(a.x)) <= 420) {
            a.gustWhip = Math.max(a.gustWhip, proximity);
            a.gustDir = gustDir;
          }
        }
      }
      switch (e.type) {
        case 'gust':
        case 'death':
        case 'shrine':
        case 'win':
        case 'sunBoop':
        case 'boulderLanded':
        case 'boulderSmash':
        case 'lightning':
        case 'beeSwarm':
        case 'hiveKnock':
          for (const marmot of this.marmots) {
            onMarmotEvent(marmot, e, this.sim.level.summitX, this.sim.deaths, this.scorecardGeos);
          }
          break;
      }
    }
    return this.birds?.onEvents(events, this.sim) ?? null;
  }

  /** Tint what the time of day reaches in the static world: clouds and the cliff cutaway pick up the sky's light. */
  applyAtmosphere(a: Atmosphere) {
    this.dusk = a.dusk;
    this.cloudMat.color.copy(a.cloud);
    this.cloudMat.emissive.copy(a.cloudGlow);
    this.cliff?.applyAtmosphere(a);
  }

  update(dt: number, t: number, alpha = 1, camX?: number, camHalfSpan?: number) {
    if (!this.levelId) return;
    const sim = this.sim;
    const cx = camX ?? sim.focus.x;
    const span = camHalfSpan ?? DEFAULT_CULL_HALF_SPAN;
    this.grassUniforms.breeze.value = t;
    decayGrassGust(this.grassUniforms, dt);
    this.field?.update(sim.gary.x, t, this.reducedMotion);
    this.vignettes?.update(t, sim);
    this.scars.update(dt, sim);
    this.birds?.update(dt, t);
    // Each hazard's moving part: made when the hazard appears, dropped when it's gone.
    const seen = this.seenHazards;
    seen.clear();
    for (const h of sim.hazards) {
      seen.add(h.id);
      let f = this.followers.get(h.id);
      const isFresh = !f;
      if (!f) {
        const follow = viewOf(h).follow;
        if (!follow) continue;
        f = follow(h, this.biomes, this.powerFxId, this.boulderSkinId);
        this.followers.set(h.id, f);
        this.followerKinds.set(h.id, h.kind);
        this.dynamic.add(f.object);
      }
      if (isFresh || dt === 0 || ALWAYS_UPDATE_HAZARDS.has(h.kind) || isHazardInSpan(h, cx, span)) {
        f.update(sim, dt, t, alpha, this.reducedMotion);
      }
    }
    for (const [id, f] of this.followers) {
      if (!seen.has(id)) {
        this.dynamic.remove(f.object);
        f.dispose?.();
        this.followers.delete(id);
        this.followerKinds.delete(id);
      }
    }
    const showOwnerRings = Boolean(sim.coop || sim.doubleBooking);
    this.pillarView.update(sim.powers.pillars, sim.now, t, this.biomes, this.reducedMotion, showOwnerRings);
    this.nimbusView.update(sim.powers.nimbuses, sim.now, t, this.reducedMotion, showOwnerRings);
    this.tetherView.update(sim.powers.tethers, sim, t, alpha, dt);
    this.chronoView.update(sim.powers.chronos, sim, t);
    this.markers.update(sim, t);

    const prevGlowCount = this.shrineGlowDefs.length;
    const prevRibbonCount = this.ribbonAnchors.length;
    while (this.shrineCount < sim.shrines.length) {
      const s = sim.shrines[this.shrineCount++];
      const m = makeShrine(s.power, s.x, this.biomes, s.tier ?? 0, this.shrineMonument);
      this.plant(m, s.x, toY(s.y), SHRINE_Z);
      const glow = new THREE.Mesh(this.shrineGlowGeo, this.shrineGlowMat);
      glow.name = 'lanternGlow';
      const lanternMount = m.getObjectByName('lanternMount');
      if (lanternMount) glow.position.copy(lanternMount.position);
      else glow.position.set(0, 0.68, 0.06);
      glow.scale.setScalar(s.tier && s.tier >= 3 ? 1.25 : 1);
      glow.castShadow = false;
      glow.receiveShadow = false;
      const tier = s.tier ?? 0;
      m.add(glow);
      if (this.shrineGlowPool && this.shrineGlowDefs.length < MAX_SHRINE_RIBBONS) {
        const idx = this.shrineGlowDefs.length;
        this.shrineGlowDefs.push({
          x: toX(s.x),
          y: toY(s.y) + 0.055,
          z: SHRINE_Z + 0.12,
          slope: -sim.slopeAt(s.x),
          tier: Math.min(3, tier),
        });
        this.shrineGlowPool.setColorAt(
          idx,
          _glowColor.setHex(s.power === 'tether' ? 0xffe066 : s.power === 'chrono' ? 0x62f0ff : 0xffc46a),
        );
        if (this.shrineGlowPool.instanceColor) this.shrineGlowPool.instanceColor.needsUpdate = true;
        this.shrineGlowPool.count = this.shrineGlowDefs.length;
      }
      if (this.shrineRibbons && this.ribbonAnchors.length < MAX_SHRINE_RIBBONS) {
        const mount = m.getObjectByName('ribbonMount');
        if (mount) {
          m.updateMatrixWorld(true);
          mount.getWorldPosition(_ribbonAnchor);
          const idx = this.ribbonAnchors.length;
          this.ribbonAnchors.push({
            x: _ribbonAnchor.x,
            y: _ribbonAnchor.y,
            z: _ribbonAnchor.z,
            phase: idx * 1.37,
            scale: s.tier && s.tier >= 3 ? 1.15 : 1,
            gustWhip: 0,
            gustDir: 1,
          });
          const col =
            s.power === 'gust'
              ? 0x5bc0eb
              : s.power === 'earth'
                ? 0x7bc96f
                : s.power === 'nimbus'
                  ? 0xfff0a8
                  : s.power === 'tether'
                    ? 0xffe066
                    : s.power === 'chrono'
                      ? 0x62f0ff
                      : 0xffd166;
          this.shrineRibbons.setColorAt(idx, _ribbonColor.setHex(col));
          if (this.shrineRibbons.instanceColor) this.shrineRibbons.instanceColor.needsUpdate = true;
          this.shrineRibbons.count = this.ribbonAnchors.length;
        }
      }
      this.dynamic.add(m);
      const flame = m.getObjectByName('flame');
      if (flame) this.flames.push({ obj: flame, simX: s.x });
      const spinner = m.getObjectByName('spinner');
      if (spinner) this.spinners.push({ obj: spinner, simX: s.x });
      const lavaWax = m.getObjectByName('lavaWax');
      if (lavaWax) this.lavaWaxes.push({ obj: lavaWax, simX: s.x });
      const halo = m.getObjectByName('devotionHalo');
      if (halo) this.shrineAccents.push({ obj: halo, simX: s.x });
      const statueHalo = m.getObjectByName('statueHalo');
      if (statueHalo) this.shrineAccents.push({ obj: statueHalo, simX: s.x });
      for (const child of m.children) {
        if (child.name === 'devotionSpark') this.shrineAccents.push({ obj: child, simX: s.x });
      }
    }
    while (this.graveCount < sim.graves.length) {
      const gr = sim.graves[this.graveCount++];
      const m = makeGrave(gr.kind, gr.x, this.biomes);
      this.plant(m, gr.x, toY(gr.y) - 0.05, GRAVE_Z + (Math.random() * 2 - 1) * GRAVE_Z_SPREAD);
      this.dynamic.add(m);
    }
    const dusk = this.dusk;
    const flameScale = 1 + dusk * 0.42;
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      if (Math.abs(f.simX - cx) > span) continue;
      f.obj.scale.set(
        (1 + Math.sin(t * 17) * 0.15) * flameScale,
        (1 + Math.sin(t * 11) * 0.25) * flameScale,
        flameScale,
      );
    }
    if (this.campGlow) {
      const visible = this.quality !== 'low';
      this.campGlow.visible = visible;
      if (visible) {
        const flicker = 0.84 + 0.16 * Math.sin(t * 15.5) + 0.06 * Math.sin(t * 27 + 1.4);
        this.campGlow.material.opacity = (0.26 + dusk * 0.3) * flicker;
        this.campGlow.scale.setScalar((1.32 + dusk * 0.42) * (0.94 + 0.06 * flicker));
      }
    }
    for (let i = 0; i < this.spinners.length; i++) {
      const sp = this.spinners[i];
      if (Math.abs(sp.simX - cx) > span) continue;
      sp.obj.rotation.z -= dt * 4.5;
    }
    for (let w = 0; w < this.lavaWaxes.length; w++) {
      const entry = this.lavaWaxes[w];
      if (Math.abs(entry.simX - cx) > span) continue;
      const group = entry.obj;
      for (let i = 0; i < group.children.length; i++) {
        const blob = group.children[i];
        const baseY = typeof blob.userData.baseY === 'number' ? blob.userData.baseY : blob.position.y;
        blob.position.y = baseY + Math.sin(t * 1.6 + i * 2.1 + w * 1.3) * 0.055;
      }
    }
    this.shrineGlowMat.opacity = (0.035 + dusk * 0.46) * (0.9 + 0.1 * Math.sin(t * 8.5));
    if (this.shrineGlowPool) {
      const visible = this.quality !== 'low' && this.shrineGlowDefs.length > 0;
      this.shrineGlowPool.visible = visible;
      if (visible) {
        (this.shrineGlowPool.material as THREE.MeshBasicMaterial).opacity = 0.06 + dusk * 0.34;
        let updated = false;
        for (let i = 0; i < this.shrineGlowDefs.length; i++) {
          const d = this.shrineGlowDefs[i];
          if (i < prevGlowCount && Math.abs(fromX(d.x) - cx) > span) continue;
          updated = true;
          const breathe = 0.88 + 0.12 * Math.sin(t * 6.2 + d.x * 0.6);
          const radius = (1.1 + d.tier * 0.24) * (1 + dusk * 0.18) * (0.95 + 0.05 * breathe);
          _glowPos.set(d.x, d.y, d.z);
          _glowEuler.set(-Math.PI / 2, 0, d.slope, 'ZYX');
          _glowQuat.setFromEuler(_glowEuler);
          _glowScale.set(radius, radius, 1);
          _glowMat.compose(_glowPos, _glowQuat, _glowScale);
          this.shrineGlowPool.setMatrixAt(i, _glowMat);
        }
        this.shrineGlowPool.count = this.shrineGlowDefs.length;
        if (updated) this.shrineGlowPool.instanceMatrix.needsUpdate = true;
      }
    }
    this.flagGustWhip *= Math.exp(-dt * 2.8);
    this.tentGust *= Math.exp(-dt * 3.0);
    if (this.shrineRibbons && this.ribbonAnchors.length > 0) {
      const wind = sim.wind.phase === 'blow' ? sim.wind.strength : 0;
      const windDir = sim.wind.dir;
      let updated = false;
      for (let i = 0; i < this.ribbonAnchors.length; i++) {
        const a = this.ribbonAnchors[i];
        if (a.gustWhip > 0) a.gustWhip *= Math.exp(-dt * 2.8);
        if (i < prevRibbonCount && Math.abs(fromX(a.x) - cx) > span) continue;
        updated = true;
        const whip = this.reducedMotion ? 0 : a.gustWhip;
        const boost = 0.22 + wind * 0.9 + whip * 0.95;
        _ribbonEuler.set(
          Math.sin(t * (3.2 + wind * 3.5 + whip * 6) + a.phase) * boost * 0.35,
          Math.sin(t * (4.4 + wind * 4.2 + whip * 7) + a.phase) * boost,
          -0.15 +
            Math.sin(t * (5.1 + wind * 4.8 + whip * 8) + a.phase * 1.7) * boost * 0.55 +
            windDir * wind * 0.18 +
            whip * a.gustDir * 0.68,
        );
        _ribbonQuat.setFromEuler(_ribbonEuler);
        _ribbonPos.set(a.x, a.y, a.z);
        _ribbonScale.setScalar(a.scale);
        _ribbonMat.compose(_ribbonPos, _ribbonQuat, _ribbonScale);
        this.shrineRibbons.setMatrixAt(i, _ribbonMat);
      }
      if (updated) this.shrineRibbons.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < this.shrineAccents.length; i++) {
      const entry = this.shrineAccents[i];
      if (Math.abs(entry.simX - cx) > span) continue;
      const accent = entry.obj;
      const baseY = typeof accent.userData.baseY === 'number' ? accent.userData.baseY : accent.position.y;
      const phase = typeof accent.userData.phase === 'number' ? accent.userData.phase : i * 1.3;
      accent.position.y = baseY + Math.sin(t * 2.1 + phase) * (accent.name === 'devotionSpark' ? 0.06 : 0.045);
      if (accent.name === 'devotionHalo' || accent.name === 'statueHalo') accent.rotation.z += dt * 0.55;
      else accent.rotation.y += dt * 1.4;
    }
    for (let i = 0; i < this.staticFlames.length; i++) {
      const f = this.staticFlames[i];
      if (Math.abs(f.simX - cx) > span) continue;
      f.obj.scale.set(
        (1 + Math.sin(t * 15) * 0.12) * (1 + dusk * 0.18),
        (1 + Math.sin(t * 10) * 0.2) * (1 + dusk * 0.18),
        (1 + Math.cos(t * 13) * 0.12) * (1 + dusk * 0.18),
      );
    }
    const garys = activeGarys(sim);
    for (const marmot of this.marmots) {
      if (Math.abs(marmot.x - cx) > span) continue;
      let nearestX = garys[0].x;
      let bestDist = Math.abs(nearestX - marmot.x);
      for (let i = 1; i < garys.length; i++) {
        const d = Math.abs(garys[i].x - marmot.x);
        if (d < bestDist) {
          bestDist = d;
          nearestX = garys[i].x;
        }
      }
      updateMarmotPerformance(marmot, nearestX, dt, t, this.reducedMotion, sim.won, this.marmotApproachLead);
    }
    this.cloudDrift += dt * 0.25;
    this.updateClouds();
    this.flag.rotation.y = this.reducedMotion
      ? 0
      : Math.sin(t * 3) * 0.22 + this.flagGustDir * this.flagGustWhip * 0.58;
    this.flag.rotation.z = this.reducedMotion ? 0 : -this.flagGustWhip * 0.16 * this.flagGustDir;
    for (let i = 0; i < this.windsocks.length; i++) {
      const ws = this.windsocks[i];
      if (Math.abs(ws.simX - cx) > span) continue;
      const activeZone = garys.some((g) => g.x >= ws.x1 && g.x <= ws.x2);
      const strength = activeZone ? sim.wind.strength : 0.18 + 0.08 * Math.sin(t * 1.4 + ws.phase);
      const lift = THREE.MathUtils.clamp(strength, 0.1, 1);
      // Droops down (≈ -2.55 rad) when calm, snaps horizontal (≈ ±1.55 rad in wind dir) when blowing!
      const droop = THREE.MathUtils.lerp(2.65, 1.48, lift);
      const flutter = this.reducedMotion ? 0 : Math.sin(t * (5 + lift * 16) + ws.phase) * (0.06 + 0.14 * lift);
      ws.pivot.rotation.z = -ws.dir * droop + flutter;
      ws.pivot.rotation.y = this.reducedMotion ? 0 : Math.cos(t * (4 + lift * 12) + ws.phase) * 0.18 * lift;
    }
    for (let i = 0; i < this.customCheckpoints.length; i++) {
      const cp = this.customCheckpoints[i];
      if (Math.abs(cp.x - cx) > span) continue;
      const lit = sim.checkpoint.x >= cp.x - 10;
      if (lit !== cp.lit) {
        cp.lit = lit;
        cp.mat.color.setHex(lit ? 0x44f08c : 0xffc857);
        cp.mat.emissive.setHex(lit ? 0x168f48 : 0x593a00);
      }
      cp.pivot.rotation.y = this.reducedMotion ? 0 : Math.sin(t * 3.4 + cp.phase) * (lit ? 0.24 : 0.12);
    }
    for (let i = 0; i < this.triggerPads.length; i++) {
      const tp = this.triggerPads[i];
      if (Math.abs(tp.x - cx) > span) continue;
      const pressed = garys.some(
        (g) =>
          Math.abs(g.x - tp.x) <= tp.halfWidth + 16 &&
          Math.abs(g.feetY - tp.y) <= 28 &&
          g.grounded(sim.now),
      );
      if (pressed !== tp.pressed) {
        tp.pressed = pressed;
        tp.plate.position.y = pressed ? 0.07 : 0.13;
        tp.mat.color.setHex(pressed ? 0x44f08c : 0x38d8c8);
        tp.mat.emissive.setHex(pressed ? 0x19994a : 0x0f5d66);
      }
    }
    for (let i = 0; i < this.gravityZoneVisuals.length; i++) {
      const gz = this.gravityZoneVisuals[i];
      if (gz.x2 < cx - span || gz.x1 > cx + span) continue;
      const shimmer = this.reducedMotion ? 0 : Math.sin(t * 1.8 + gz.phase) * 0.022;
      gz.mat.opacity = Math.max(0.02, gz.baseOpacity + shimmer);
    }
    if (this.tent && this.updateCamp) {
      this.tent.visible = this.sim.focus.x - this.sim.level.start.x < 1900;
      if (this.tent.visible) this.updateCamp(this.reducedMotion ? 0 : t);
    }
    if (this.tent && (!this.updateCamp || this.sim.level.sunny)) {
      if (this.reducedMotion) {
        this.tent.rotation.set(0, this.tentBaseRotY, 0);
        this.tent.scale.set(1, 1, 1);
      } else {
        const g = this.tentGust;
        this.tent.rotation.set(
          g * this.tentGustDir * 0.018 * Math.sin(t * 9),
          this.tentBaseRotY + g * this.tentGustDir * 0.036,
          g * this.tentGustDir * 0.05 * Math.sin(t * 8 + 0.4),
        );
        this.tent.scale.set(1 + g * 0.035 * Math.cos(t * 7), 1 - g * 0.03 * Math.cos(t * 7), 1);
      }
    }
    this.cliff?.updateTime(this.reducedMotion ? 0 : t);
  }

  /** Stand a flat-bottomed prop at sim x, sunk just enough that its downhill edge still touches a slope. */
  private plant(m: THREE.Object3D, x: number, y: number, z: number) {
    const rawHalfW = _plantBox.setFromObject(m).getSize(_plantSize).x / 2;
    // Cap footprint half-width so wide decorative overhangs (e.g., marshmallow sticks, neon signs) don't over-sink the pedestal.
    const halfWidth = Math.min(0.68, rawHalfW);
    const slope = this.sim.slopeAt(x);
    m.position.set(toX(x), y - halfWidth * Math.abs(Math.tan(slope)), z);
    // Align any flat ground contact shadow with the local hill slope so it never pokes out on the downhill side.
    const shadow = m.getObjectByName('contactShadow');
    if (shadow) shadow.rotation.z = -slope;
  }
}
