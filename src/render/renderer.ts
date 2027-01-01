import { Flurries, Panorama } from './panorama';
import * as THREE from 'three';
import type { BoulderSkinId, CareerState, ChronoSkinId, EarthSkinId, GarySkinId, NimbusSkinId, PowerFxId, ShrineMonumentId, TetherSkinId } from '../sim/citations';
import { COSMETIC_SLOTS, getEquippedCosmetic, type CosmeticIdBySlot, type PowerCosmeticSlot } from '../sim/cosmetic-slots';
import type { GhostSample, Sim, SimEvent } from '../sim/sim';
import { fromX, fromY, toX, toY } from './coords';
import { COOP_GOLD, COOP_SKY } from './coop-accent';
import { GaryView } from './gary-view';
import { GhostView } from './ghost-view';
import { WorldView } from './world';
import { Fx, isScreenShakeEnabled, setCartoonSplats, setReduceFlashes, setReducedMotion } from './fx';
import { toonRamp } from './materials';
import { SouvenirView } from './souvenir-view';
import { Atmosphere } from './atmosphere';
import { SunView } from './sun-view';
import { FpsMeter, type OverlayMode } from './fps-meter';
import { ShadowSnap } from './shadow-snap';
import { MidgroundView } from './midground';
import { BiomeMap } from './biomes';
import { resolveTheme } from './themes';
import { AmbientLife } from './ambient';
import {
  getMountainViewEntries,
  type MountainView,
  type MountainViewContext,
  type MountainViewKey,
} from './mountain-views';
import type { MountainCameraFrame, MountainPresentation } from './mountain-presentation';
import {
  type AimPreview,
  type AimWidget,
  type ReticleWidget,
  createAimWidget,
  createDangerLine,
  createReticleWidget,
  disposeOverlayGroup,
  updateAllOverlays,
} from './renderer/aim-overlay';
import {
  CAM_DIST,
  FOV,
  LOOK_UPHILL,
  type EditorCamera,
  applyEditorCameraState,
  desiredCameraTarget,
  frameTrialTarget,
  processCameraEvents,
  projectPoint,
  screenToWorldPoint,
  stepFollowCamera,
} from './renderer/camera-rig';
import {
  SkyGradient,
  applyAtmosphereStep,
  applyQualityPreset,
  computeSprintSunset,
  createContextNoticeElement,
  createRendererLights,
  refreshSceneTexturesAfterRestore,
  restoreRendererState,
} from './renderer/atmosphere-sync';

export type { AimPreview, EditorCamera };

export type QualityLevel = 'low' | 'medium' | 'high';

export interface DisplaySettings {
  graphicsQuality: QualityLevel;
  cartoonSplats: boolean;
  dangerLines: boolean;
  aimReticle: boolean;
  performanceOverlay: OverlayMode;
  reducedMotion?: boolean;
  reduceFlashes?: boolean;
  highContrast?: boolean;
  colorblindSafe?: boolean;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export interface RendererOptions {
  careerFiles?: () => { totalDeaths: number; totalShrines: number };
  /** Skip building static world meshes until the first `setSim` / `prepareSim` (faster Title boot). */
  deferWorld?: boolean;
  /** Called when perched scatter birds flush from a nearby event (for soft positional audio). */
  onBirdFlush?: (x: number, y: number) => void;
  /** Called when the WebGL context is lost (e.g. GPU reset or background tab eviction). */
  onContextLost?: () => void;
  /** Called after the WebGL context is restored and GPU resources are rebuilt. */
  onContextRestored?: () => void;
}

/**
 * Three.js view of the simulation: a fixed side-on camera looking at a 3D
 * diorama. Gameplay is 2D on the z = 0 plane.
 */
export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fog: THREE.Fog;
  private sky = new SkyGradient();
  private panorama = new Panorama(this.scene);
  private snow = new Flurries(this.scene);
  private midground: MidgroundView;
  private ambient: AmbientLife;
  private atmo: Atmosphere;
  private sunView: SunView;
  private fps: FpsMeter | null;
  private fpsMode: OverlayMode = 'off';
  private showDangerLines = true;
  private showAimReticle = true;
  private reducedMotion = false;
  private highContrast = false;
  private colorblindSafe = false;
  private quality: QualityLevel = 'high';
  private world: WorldView;
  holdPorch = false;
  private readonly mountainViews = new Map<MountainViewKey, MountainView>();
  private readonly mountainViewLoads = new Map<MountainViewKey, Promise<void>>();
  private mountainViewGeneration = 0;
  private disposed = false;
  private resizeObserver?: ResizeObserver;
  private _viewRevision = 0;
  private gary: GaryView;
  private gary2: GaryView | null = null;
  private garySkinId: GarySkinId = 'classic';
  private garyPennant?: number;
  private ghost: GhostView;
  private fx: Fx;
  private souvenirs: SouvenirView;
  private camTarget = new THREE.Vector3();
  private shadowSnap = new ShadowSnap();
  private sunCenter = new THREE.Vector3();
  private lookAhead = LOOK_UPHILL;
  private lookAheadY = 0;
  private camDistOffset = 0;
  private readonly visitedCamps = new Set<string>();
  private arrivalSim?: Sim;
  private camPunch = 0;
  private camYOffset = 4;
  /** Synchronous presentation hooks for the active mountain(s), rebuilt on every setSim. */
  private activePresentations: MountainPresentation[] = [];
  private clampFocusRatio: { min: number; max: number } | null = null;
  private suppressGenericSunBoop = false;
  private stormMood = 0;
  private stormSkyTint = new THREE.Color(0x162640);
  private stormFogTint = new THREE.Color(0x4a668a);
  private t = 0;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private aim1: AimWidget;
  private aim2W: AimWidget;
  private ret1: ReticleWidget;
  private ret2: ReticleWidget;
  private aim: THREE.Group;
  private aim2: THREE.Group;
  private reticle: THREE.Group;
  private reticleMat: THREE.MeshBasicMaterial;
  private reticleSoftMat: THREE.MeshBasicMaterial;
  private reticle2: THREE.Group;
  private reticleMat2: THREE.MeshBasicMaterial;
  private reticleSoftMat2: THREE.MeshBasicMaterial;
  private dangerLine: THREE.Group;
  private dangerDashesOuter: THREE.InstancedMesh;
  private dangerDashesInner: THREE.InstancedMesh;
  private dangerLine2: THREE.Group | null = null;
  private dangerDashesOuter2: THREE.InstancedMesh | null = null;
  private dangerDashesInner2: THREE.InstancedMesh | null = null;
  private dangerOuterMat = new THREE.MeshBasicMaterial({ color: 0x1d1e30, depthTest: false, depthWrite: false });
  private dangerInnerMat = new THREE.MeshBasicMaterial({ color: 0xff4747, depthTest: false, depthWrite: false });
  private dangerDashDummy = new THREE.Object3D();
  private aimColor = new THREE.Color();
  private aimStartColor = new THREE.Color(0x9fe8ff);
  private aimEndColor = new THREE.Color(0xff4b4b);
  private roleP1Color = new THREE.Color(COOP_GOLD);
  private roleP2Color = new THREE.Color(COOP_SKY);
  private wantVec = new THREE.Vector3();
  private headVec = new THREE.Vector3();
  private screenVec = new THREE.Vector3();
  private projectedVec = new THREE.Vector3();
  private rayHit = new THREE.Vector3();
  private ndc = new THREE.Vector2();
  private canvasRect = { left: 0, top: 0, width: 1, height: 1 };
  private editorCamera: EditorCamera | null = null;
  private onBirdFlush?: (x: number, y: number) => void;
  private onContextLost?: () => void;
  private onContextRestored?: () => void;
  private contextLost = false;
  private contextNotice: HTMLDivElement | null = null;
  private activeMountainKey: MountainViewKey | null = null;

  constructor(private container: HTMLElement, private sim: Sim, opts?: RendererOptions) {
    this.onBirdFlush = opts?.onBirdFlush;
    this.onContextLost = opts?.onContextLost;
    this.onContextRestored = opts?.onContextRestored;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 400);
    this.atmo = new Atmosphere(sim.level.summitX, sim.level.start.x, sim.level.visualTheme, sim.level.themeOverrides);
    this.scene.background = this.sky.texture;
    // Start atmospheric fog past the gameplay lane (dist ~22..32) so midground ridges & props share unified haze!
    this.fog = new THREE.Fog(0xc4e5fb, 54, 340);
    this.scene.fog = this.fog;

    const lights = createRendererLights(this.scene);
    this.hemi = lights.hemi;
    this.sun = lights.sun;

    const buildWorld = !opts?.deferWorld;
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    this.midground = new MidgroundView(this.scene, sim, biomes, buildWorld);
    this.ambient = new AmbientLife(this.scene, sim, biomes, buildWorld);
    this.world = new WorldView(this.scene, sim, buildWorld, opts?.careerFiles);
    if (buildWorld) void this.ensureMountainView(sim);
    this.gary = new GaryView(this.scene);
    this.ghost = new GhostView(this.scene);
    this.fx = new Fx(this.scene);
    this.souvenirs = new SouvenirView(this.scene);
    this.sunView = new SunView(this.scene);
    this.fpsMode = FpsMeter.wanted() ? 'detailed' : 'off';
    this.fps = this.fpsMode !== 'off' ? new FpsMeter(container) : null;
    if (this.fps) {
      this.fps.setQuality(this.quality);
      this.fps.setMode(this.fpsMode);
    }

    this.aim1 = createAimWidget(0x9fe8ff);
    this.aim = this.aim1.group;
    this.aim2W = createAimWidget(0x5cc8ff);
    this.aim2 = this.aim2W.group;
    this.ret1 = createReticleWidget(0xfff3a0);
    this.reticle = this.ret1.group;
    this.reticleMat = this.ret1.mat;
    this.reticleSoftMat = this.ret1.softMat;
    this.ret2 = createReticleWidget(0x5cc8ff);
    this.reticle2 = this.ret2.group;
    this.reticleMat2 = this.ret2.mat;
    this.reticleSoftMat2 = this.ret2.softMat;
    const dl1 = createDangerLine(this.dangerOuterMat, this.dangerInnerMat);
    this.dangerLine = dl1.group;
    this.dangerDashesOuter = dl1.outer;
    this.dangerDashesInner = dl1.inner;
    this.scene.add(this.aim, this.aim2, this.reticle, this.reticle2, this.dangerLine);

    this.resize();
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.refreshCanvasRect());
      this.resizeObserver.observe(this.canvas);
      this.resizeObserver.observe(this.container);
    }
    this.refreshActivePresentations(sim);
    this.snapCamera();
  }

  private readonly handleResize = () => this.resize();
  get canvas() { return this.renderer.domElement; }
  get hasLevel(): boolean { return this.world.hasLevel; }
  get isContextLost(): boolean { return this.contextLost; }
  get viewRevision(): number { return this._viewRevision; }
  get footContact() { return this.gary.footContact; }

  private readonly handleContextLost = (event: Event) => {
    event.preventDefault();
    if (this.contextLost) return;
    this.contextLost = true;
    this.showContextNotice();
    this.onContextLost?.();
  };

  private readonly handleContextRestored = () => {
    this.restoreAfterContextLost();
  };

  private restoreAfterContextLost(): void {
    if (this.disposed) return;
    this.contextLost = false;
    this.hideContextNotice();
    this.disposeMountainViews();
    this.refreshActivePresentations(this.sim);
    this.rebuildAfterContextRestore();
    if (this.world.hasLevel) void this.ensureMountainView(this.sim);
    this.onContextRestored?.();
  }

  /** Release GPU resources and tear down lazily loaded mountain views; safe to call more than once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeMountainViews();
    this.fx.dispose();
    this.world.dispose?.();
    this.panorama.dispose();
    this.snow.dispose();
    this.midground.dispose();
    this.ambient.dispose();
    this.sunView.dispose();
    this.ghost.dispose();
    this.souvenirs.dispose();
    this.gary.dispose();
    this.disposeDoubleBookingViews();
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.fps?.dispose();
    this.fps = null;
    this.sky.texture.dispose();
    this.dangerDashesOuter.geometry.dispose();
    this.dangerDashesOuter.dispose();
    this.dangerDashesInner.dispose();
    this.dangerOuterMat.dispose();
    this.dangerInnerMat.dispose();
    disposeOverlayGroup(this.aim);
    disposeOverlayGroup(this.aim2);
    disposeOverlayGroup(this.reticle);
    disposeOverlayGroup(this.reticle2);
    this.hideContextNotice();
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.renderer.domElement.remove();
    this.renderer.dispose();
  }

  private disposeMountainViews(): void {
    this.mountainViewGeneration++;
    this.activeMountainKey = null;
    this.activePresentations = [];
    this.clampFocusRatio = null;
    this.suppressGenericSunBoop = false;
    this.mountainViewLoads.clear();
    for (const [key, view] of this.mountainViews) {
      try { view.dispose?.(); } catch (err) { console.error(`[Renderer] Failed to dispose mountain view '${key}':`, err); }
    }
    this.mountainViews.clear();
  }

  private showContextNotice() {
    if (this.contextNotice || typeof document === 'undefined') return;
    const el = createContextNoticeElement();
    this.container.appendChild(el);
    this.contextNotice = el;
  }

  private hideContextNotice() {
    if (!this.contextNotice) return;
    this.contextNotice.remove();
    this.contextNotice = null;
  }

  private rebuildAfterContextRestore() {
    restoreRendererState(this.renderer, this.sun, this.quality);
    this.resize();
    if (this.world.hasLevel) {
      const biomes = new BiomeMap(this.sim.level.biomes, this.sim.level.visualTheme, this.sim.level.themeOverrides);
      this.world.rebuildStatic();
      this.midground.rebuildStatic(this.sim, biomes);
    }
    toonRamp.needsUpdate = true;
    this.sky.invalidate();
    if (this.scene.background instanceof THREE.Texture) this.scene.background.needsUpdate = true;
    refreshSceneTexturesAfterRestore(this.scene);
    if (this.world.hasLevel) {
      this.applyAtmosphere(0);
      this.renderer.render(this.scene, this.camera);
    }
  }

  private refreshActivePresentations(sim: Sim): void {
    const presentations: MountainPresentation[] = [];
    for (const [, spec] of getMountainViewEntries()) {
      if (!spec.isActive(sim) || !spec.createPresentation) continue;
      presentations.push(spec.createPresentation(sim));
    }
    this.activePresentations = presentations;
    this.collectPresentationFrames(sim, 0, false);
  }

  private collectPresentationFrames(sim: Sim, dt: number, title: boolean): MountainCameraFrame[] {
    const ctx = {
      title, reducedMotion: this.reducedMotion, aspect: this.camera.aspect,
      screenShake: isScreenShakeEnabled(), camDistOffset: this.camDistOffset,
    };
    const frames: MountainCameraFrame[] = [];
    for (const presentation of this.activePresentations) {
      const frame = presentation.frameCamera?.(sim, dt, ctx);
      if (frame) frames.push(frame);
    }
    this.clampFocusRatio = frames.find((frame) => frame.clampFocusRatio)?.clampFocusRatio ?? null;
    this.suppressGenericSunBoop = frames.some((frame) => frame.suppressGenericSunBoop);
    return frames;
  }

  private mountainKeyFor(sim: Sim): MountainViewKey | null {
    for (const [key, spec] of getMountainViewEntries()) {
      if (spec.isActive(sim)) return key;
    }
    return null;
  }

  ensureMountainView(sim: Sim = this.sim): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const key = this.mountainKeyFor(sim);
    this.activeMountainKey = key;
    for (const [mountedKey, mountedView] of this.mountainViews) {
      if (mountedKey === key) continue;
      try { mountedView.dispose?.(); } catch (err) { console.error(`[Renderer] Failed to dispose mountain view '${mountedKey}':`, err); }
      this.mountainViews.delete(mountedKey);
    }
    if (!key || this.mountainViews.has(key)) return Promise.resolve();
    const pending = this.mountainViewLoads.get(key);
    if (pending) return pending;
    const spec = getMountainViewEntries().find(([candidate]) => candidate === key)?.[1];
    if (!spec) return Promise.resolve();
    const generation = this.mountainViewGeneration;
    let promise!: Promise<void>;
    promise = (async () => {
      const view = await spec.load(this.scene);
      if (this.disposed || generation !== this.mountainViewGeneration || this.activeMountainKey !== key || this.mountainViews.has(key)) {
        view.dispose?.();
        return;
      }
      this.mountainViews.set(key, view);
      this._viewRevision++;
      if (this.world.hasLevel && !this.contextLost && this.mountainKeyFor(this.sim) === key) {
        this.updateMountainViews(this.sim, false, 1);
      }
    })()
      .catch((err) => { console.error(`[Renderer] Failed to load mountain view '${key}':`, err); })
      .finally(() => { if (this.mountainViewLoads.get(key) === promise) this.mountainViewLoads.delete(key); });
    this.mountainViewLoads.set(key, promise);
    return promise;
  }

  private updateMountainViews(sim: Sim, title: boolean, alpha: number): void {
    if (this.mountainViews.size === 0) return;
    const ctx: MountainViewContext = {
      rig: this.gary.rig, rig2: this.gary2?.rig, title, alpha,
      reducedMotion: this.reducedMotion, animate: !this.reducedMotion && this.quality !== 'low', holdPorch: this.holdPorch,
    };
    for (const view of this.mountainViews.values()) view.update(sim, ctx);
  }

  private disposeDoubleBookingViews(): void {
    if (this.gary2) { this.gary2.dispose(); this.gary2 = null; }
    if (this.dangerLine2) {
      this.dangerLine2.removeFromParent();
      this.dangerDashesOuter2?.dispose();
      this.dangerDashesInner2?.dispose();
      this.dangerLine2 = this.dangerDashesOuter2 = this.dangerDashesInner2 = null;
    }
  }

  private syncDoubleBookingViews(sim: Sim): void {
    if (sim.doubleBooking && sim.gary2) {
      this.gary.setTeamTint(COOP_GOLD);
      if (!this.gary2) {
        this.gary2 = new GaryView(this.scene);
        this.gary2.setSkin(this.garySkinId, this.garyPennant);
        this.gary2.setReducedMotion(this.reducedMotion);
        this.gary2.setTeamTint(COOP_SKY);
      }
      this.gary2.reset(sim.gary2.facing);
      if (!this.dangerLine2) {
        const dl2 = createDangerLine(this.dangerOuterMat, this.dangerInnerMat, this.dangerDashesOuter.geometry);
        this.dangerLine2 = dl2.group;
        this.dangerDashesOuter2 = dl2.outer;
        this.dangerDashesInner2 = dl2.inner;
        this.scene.add(this.dangerLine2);
      }
    } else {
      this.gary.setTeamTint(null);
      this.disposeDoubleBookingViews();
    }
  }

  private resetSceneForSim(sim: Sim): void {
    this.arrivalSim = undefined;
    this.sim = sim;
    this.refreshActivePresentations(sim);
    this.sunView.setTargetKind(sim.summitTarget);
    this.atmo.setRange(sim.level.start.x, sim.level.summitX, sim.level.visualTheme, sim.level.themeOverrides);
  }

  private resetDynamicViews(sim: Sim, biomes: BiomeMap): void {
    this.midground.setSim(sim, biomes);
    this.ambient.setSim(sim, biomes);
    this.gary.reset(sim.gary.facing);
    this.syncDoubleBookingViews(sim);
    this.fx.clear();
    this.souvenirs.clear();
    this.sunView.reset();
    this.panorama.resetFlare();
  }

  setSim(sim: Sim) {
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    this.resetSceneForSim(sim);
    void this.ensureMountainView(sim);
    this.world.setSim(sim);
    this.resetDynamicViews(sim, biomes);
    if (this.editorCamera) applyEditorCameraState(this.camera, this.camTarget, this.fog, this.editorCamera);
    else this.snapCamera();
  }

  setEditorCamera(cam: EditorCamera | null): void {
    if (cam) {
      this.editorCamera = { x: cam.x, y: cam.y, zoom: Math.max(0.15, Math.min(3.5, cam.zoom)) };
      applyEditorCameraState(this.camera, this.camTarget, this.fog, this.editorCamera);
    } else {
      this.editorCamera = null;
      this.fog.near = 54;
      this.fog.far = 340;
      this.snapCamera();
    }
  }

  getCameraSimCenter(): { x: number; y: number } {
    return { x: fromX(this.camTarget.x), y: fromY(this.camTarget.y) };
  }

  setGarySkin(skinId: GarySkinId, pennant?: number) {
    this.garySkinId = skinId;
    this.garyPennant = pennant;
    this.gary.setSkin(skinId, pennant);
    this.gary2?.setSkin(skinId, pennant);
    this.souvenirs.setSkin(skinId);
  }

  private readonly cosmeticSetters: { [S in PowerCosmeticSlot]: (id: CosmeticIdBySlot[S]) => void } = {
    gust: (id) => { this.fx.setPowerFxTheme(id); this.world.setPowerFxTheme(id); },
    earth: (id) => { this.fx.setEarthSkin(id); this.world.setEarthSkin(id); },
    boulder: (id) => { this.fx.setBoulderSkin(id); this.world.setBoulderSkin(id); },
    nimbus: (id) => { this.fx.setNimbusSkin(id); this.world.setNimbusSkin(id); },
    tether: (id) => { this.fx.setTetherSkin(id); this.world.setTetherSkin(id); },
    chrono: (id) => { this.fx.setChronoSkin(id); this.world.setChronoSkin(id); },
    shrines: (id) => { this.world.setShrineMonument(id); },
  };

  setCosmetic<S extends PowerCosmeticSlot>(slot: S, id: CosmeticIdBySlot[S]): void { this.cosmeticSetters[slot](id); }
  applyPowerCosmetics(state: Readonly<CareerState>): void {
    for (const slot of COSMETIC_SLOTS) {
      if (slot !== 'gary') this.setCosmetic(slot, getEquippedCosmetic(state, slot));
    }
  }
  setPowerFxTheme(id: PowerFxId) { this.setCosmetic('gust', id); }
  setEarthSkin(id: EarthSkinId) { this.setCosmetic('earth', id); }
  setBoulderSkin(id: BoulderSkinId) { this.setCosmetic('boulder', id); }
  setNimbusSkin(id: NimbusSkinId) { this.setCosmetic('nimbus', id); }
  setChronoSkin(id: ChronoSkinId) { this.setCosmetic('chrono', id); }
  setTetherSkin(id: TetherSkinId) { this.setCosmetic('tether', id); }
  setShrineMonument(id: ShrineMonumentId) { this.setCosmetic('shrines', id); }
  setSprintGhost(samples: readonly GhostSample[] | null, enabled: boolean) { this.ghost.setGhost(samples, enabled); }
  ghostProgress(): number | null { return this.ghost.progress(this.sim); }

  async prepareSim(
    sim: Sim,
    onProgress?: (pct: number, stage: number) => void,
    shouldAbort?: () => boolean,
  ): Promise<void> {
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    this.resetSceneForSim(sim);
    const viewPromise = this.ensureMountainView(sim);
    onProgress?.(20, 0);
    await nextFrame();
    if (shouldAbort?.()) return;

    this.world.setSim(sim);
    onProgress?.(52, 1);
    await nextFrame();
    if (shouldAbort?.()) return;

    this.resetDynamicViews(sim, biomes);
    this.snapCamera();
    onProgress?.(78, 2);
    const storyPromise = this.world.ensureStoryField();
    await Promise.all([nextFrame(), viewPromise, storyPromise]);
    if (shouldAbort?.()) return;

    this.world.update(0, this.t, 1, fromX(this.camTarget.x), 1350);
    this.midground.update(0, this.t);
    this.gary.update(sim, 0, false, 1);
    if (sim.doubleBooking && this.gary2 && sim.gary2) this.gary2.update(sim, 0, false, 1, sim.gary2, sim.ragdoll2);
    this.updateMountainViews(sim, false, 1);
    this.ambient.update(this.camTarget, 0, this.t, sim.wind);
    this.camera.position.set(this.camTarget.x, this.camTarget.y + 4, CAM_DIST);
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, 0);
    this.applyAtmosphere(0);
    if (!this.contextLost) {
      this.renderer.compile(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
    }
    onProgress?.(100, 3);
  }

  applyDisplaySettings(opts: DisplaySettings) {
    this.showDangerLines = opts.dangerLines;
    this.showAimReticle = opts.aimReticle;
    this.reducedMotion = Boolean(opts.reducedMotion);
    if (this.reducedMotion) {
      this.camDistOffset = 0;
      this.camPunch = 0;
    }
    this.gary.setReducedMotion(this.reducedMotion);
    this.gary2?.setReducedMotion(this.reducedMotion);
    setReducedMotion(this.reducedMotion);
    this.highContrast = Boolean(opts.highContrast);
    this.reticleMat.opacity = this.highContrast ? 0.98 : 0.7;
    this.reticleSoftMat.opacity = this.highContrast ? 0.65 : 0.35;
    this.reticleMat2.opacity = this.highContrast ? 0.98 : 0.7;
    this.reticleSoftMat2.opacity = this.highContrast ? 0.65 : 0.35;
    this.colorblindSafe = Boolean(opts.colorblindSafe);
    this.dangerInnerMat.color.setHex(this.colorblindSafe ? 0xffb52e : 0xff4747);
    setReduceFlashes(Boolean(opts.reduceFlashes));
    this.panorama.setReduceFlashes(Boolean(opts.reduceFlashes));
    this.sunView.setReduceFlashes(Boolean(opts.reduceFlashes));
    this.panorama.setReducedMotion(this.reducedMotion);
    this.sunView.setReducedMotion(this.reducedMotion);
    this.world.setReducedMotion(this.reducedMotion);
    setCartoonSplats(opts.cartoonSplats);
    this.fx.setSplatsVisible(opts.cartoonSplats);

    const mode: OverlayMode = FpsMeter.wanted() ? 'detailed' : opts.performanceOverlay;
    this.fpsMode = mode;
    if (mode !== 'off' && !this.fps) this.fps = new FpsMeter(this.container);
    this.fps?.setQuality(opts.graphicsQuality);
    this.fps?.setMode(mode);

    if (opts.graphicsQuality !== this.quality) {
      this.quality = opts.graphicsQuality;
      applyQualityPreset(this.quality, this.renderer, this.sun, this.snow, this.panorama, this.sunView, this.world, this.fx);
    }
  }

  recordFrame() { if (this.fpsMode !== 'off') this.fps?.frame(this.renderer); }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.refreshCanvasRect();
  }

  private refreshCanvasRect() {
    const r = this.canvas.getBoundingClientRect();
    this.canvasRect.left = r.left;
    this.canvasRect.top = r.top;
    this.canvasRect.width = Math.max(1, r.width);
    this.canvasRect.height = Math.max(1, r.height);
  }

  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    if (this.canvasRect.width <= 1 || this.canvasRect.height <= 1) this.refreshCanvasRect();
    return screenToWorldPoint(this.camera, this.canvasRect, this.raycaster, this.plane, this.ndc, this.rayHit, clientX, clientY);
  }

  visibleDiscoveries() {
    return this.world.discoveries.filter(({ object }) => {
      for (let node: THREE.Object3D | null = object; node; node = node.parent) {
        if (!node.visible) return false;
      }
      const point = object.getWorldPosition(this.screenVec);
      if (Math.abs(point.x - toX(this.sim.gary.x)) > 6) return false;
      point.project(this.camera);
      return Math.abs(point.x) < 0.87 && Math.abs(point.y) < 0.75 && Math.abs(point.z) < 1;
    });
  }

  worldToScreen(x: number, y: number, z = 0): { x: number; y: number } {
    if (this.canvasRect.width <= 1 || this.canvasRect.height <= 1) this.refreshCanvasRect();
    this.camera.updateMatrixWorld();
    return projectPoint(this.camera, this.canvasRect, this.projectedVec, this.screenVec.set(toX(x), toY(y), z));
  }

  project(v: THREE.Vector3) {
    return projectPoint(this.camera, this.canvasRect, this.projectedVec, v);
  }

  garyHeadScreen(slot: 1 | 2 = 1) {
    const view = slot === 2 && this.gary2 && this.sim.gary2 ? this.gary2 : this.gary;
    const head = view.headWorld(this.headVec);
    for (const presentation of this.activePresentations) {
      const clearance = presentation.headClearance?.(this.sim, slot);
      if (clearance !== null && clearance !== undefined) {
        head.y = Math.max(head.y, view.rig.root.position.y + clearance);
        break;
      }
    }
    return this.project(head);
  }

  onEvents(events: SimEvent[]) {
    if (!this.sim.doubleBooking && events.some((event) => event.type === 'respawn')) this.snapCamera();
    const auroraSky = resolveTheme(this.sim.level.visualTheme, this.sim.level.themeOverrides).auroraSky;
    this.camPunch = processCameraEvents(
      this.sim, events, this.activePresentations, this.sunView, this.panorama,
      auroraSky, this.suppressGenericSunBoop, this.reducedMotion, this.camPunch,
    );
    const flushed = this.world.onEvents(events);
    if (flushed) this.onBirdFlush?.(flushed.x, flushed.y);
    this.fx.onEvents(events, this.sim);
    this.gary.onEvents(events, this.sim);
    if (this.sim.doubleBooking && this.gary2 && this.sim.gary2) this.gary2.onEvents(events, this.sim, this.sim.gary2);
  }

  private snapCamera() {
    this.lookAhead = LOOK_UPHILL;
    this.lookAheadY = 0;
    this.camDistOffset = 0;
    this.camPunch = 0;
    this.camYOffset = 4;
    this.stormMood = 0;
    for (const presentation of this.activePresentations) presentation.reset?.();
    desiredCameraTarget(this.camTarget, this.sim, this.gary, this.gary2, this.lookAhead, this.lookAheadY, this.activePresentations);
    frameTrialTarget(this.camTarget, toX(this.sim.focus.x), this.clampFocusRatio, this.camDistOffset, this.camera.aspect);
  }

  snapCameraToSim() { this.snapCamera(); }

  playRestartArrival() {
    this.fx.deployPulse(this.sim.gary.x, this.sim.gary.y);
    if (!this.reducedMotion) {
      this.camTarget.x -= 0.45;
      this.camTarget.y += 1.05;
    }
  }

  render(dt: number, preview: AimPreview, title = false, alpha = 1) {
    if (this.contextLost) return;
    this.t += dt;
    const sim = this.sim;

    const extraHalfSpan = sim.doubleBooking ? Math.max(0, this.camDistOffset) * 75 : 0;
    this.world.update(dt, this.t, title ? 1 : alpha, fromX(this.camTarget.x), 1350 / Math.min(1, this.editorCamera?.zoom ?? 1) + extraHalfSpan);
    this.midground.update(dt, this.t);
    this.gary.update(sim, dt, title, alpha);
    if (sim.doubleBooking && this.gary2 && sim.gary2) {
      this.gary2.update(sim, dt, title, alpha, sim.gary2, sim.ragdoll2);
    }
    this.updateMountainViews(sim, title, alpha);
    this.ghost.update(sim, dt);
    this.fx.update(dt, sim, this.footContact, sim.doubleBooking ? this.gary2?.footContact : undefined);
    this.souvenirs.update(sim);

    if (this.editorCamera) {
      applyEditorCameraState(this.camera, this.camTarget, this.fog, this.editorCamera);
      this.ambient.update(this.camTarget, dt, this.t, sim.wind);
      this.sunView.setSummitMode(false);
      this.sunView.setHidden(false);
      this.applyAtmosphere(dt);
      this.aim.visible = this.aim2.visible = this.reticle.visible = this.reticle2.visible = this.dangerLine.visible = false;
      if (this.dangerLine2) this.dangerLine2.visible = false;
      this.renderer.render(this.scene, this.camera);
      this.recordFrame();
      return;
    }

    const frames = this.collectPresentationFrames(sim, dt, title);
    const camState = stepFollowCamera({
      sim, gary: this.gary, gary2: this.gary2, camera: this.camera, camTarget: this.camTarget,
      wantVec: this.wantVec, activePresentations: this.activePresentations, frames,
      clampFocusRatio: this.clampFocusRatio, lookAhead: this.lookAhead, lookAheadY: this.lookAheadY,
      camDistOffset: this.camDistOffset, camPunch: this.camPunch, camYOffset: this.camYOffset,
      visitedCamps: this.visitedCamps, arrivalSim: this.arrivalSim, reducedMotion: this.reducedMotion,
      title, dt, t: this.t, shake: this.fx.shake, hasDragStart: Boolean(preview.dragStart),
    });
    this.lookAhead = camState.lookAhead;
    this.lookAheadY = camState.lookAheadY;
    this.camDistOffset = camState.camDistOffset;
    this.camPunch = camState.camPunch;
    this.camYOffset = camState.camYOffset;
    this.arrivalSim = camState.arrivalSim;
    this.ambient.update(this.camTarget, dt, this.t, sim.wind);
    const showSummitSun = !title && sim.won && !camState.suppressSummitFraming;
    this.sunView.setHidden(!title && frames.some((frame) => frame.hideSkySun));
    this.sunView.setSummitMode(showSummitSun);
    this.applyAtmosphere(dt, showSummitSun ? sim : undefined);

    this.updateOverlays(preview);
    this.renderer.render(this.scene, this.camera);
    this.recordFrame();
  }

  sprintSunset(now = this.sim.now): number | undefined {
    return computeSprintSunset(this.sim, now);
  }

  private applyAtmosphere(dt: number, summit?: Sim) {
    this.stormMood = applyAtmosphereStep({
      sim: this.sim, atmo: this.atmo, activePresentations: this.activePresentations,
      stormMood: this.stormMood, stormSkyTint: this.stormSkyTint, stormFogTint: this.stormFogTint,
      sky: this.sky, panorama: this.panorama, snow: this.snow, fog: this.fog, hemi: this.hemi,
      sun: this.sun, sunCenter: this.sunCenter, shadowSnap: this.shadowSnap, camTarget: this.camTarget,
      camera: this.camera, editorCamera: this.editorCamera, reducedMotion: this.reducedMotion,
      colorblindSafe: this.colorblindSafe, dangerInnerMat: this.dangerInnerMat, world: this.world,
      midground: this.midground, ambient: this.ambient, sunView: this.sunView, t: this.t,
    }, dt, summit);
  }

  private updateOverlays(preview: AimPreview) {
    updateAllOverlays({
      sim: this.sim, camera: this.camera, gary: this.gary, gary2: this.gary2, preview,
      showAimReticle: this.showAimReticle, showDangerLines: this.showDangerLines, highContrast: this.highContrast,
      screenToWorld: (cx, cy) => this.screenToWorld(cx, cy),
      aim1: this.aim1, aim2: this.aim2W, ret1: this.ret1, ret2: this.ret2,
      dangerLine: this.dangerLine, dangerDashesOuter: this.dangerDashesOuter, dangerDashesInner: this.dangerDashesInner,
      dangerLine2: this.dangerLine2, dangerDashesOuter2: this.dangerDashesOuter2, dangerDashesInner2: this.dangerDashesInner2,
      dangerDashDummy: this.dangerDashDummy, aimColor: this.aimColor, aimStartColor: this.aimStartColor,
      aimEndColor: this.aimEndColor, roleP1Color: this.roleP1Color, roleP2Color: this.roleP2Color,
    });
  }
}
