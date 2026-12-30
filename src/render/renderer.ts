import { Flurries, Panorama } from './panorama';
import * as THREE from 'three';
import type { BoulderSkinId, CareerState, EarthSkinId, GarySkinId, NimbusSkinId, PowerFxId, ShrineMonumentId, ChronoSkinId, TetherSkinId } from '../sim/citations';
import {
  COSMETIC_SLOTS,
  getEquippedCosmetic,
  type CosmeticIdBySlot,
  type PowerCosmeticSlot,
} from '../sim/cosmetic-slots';
import type { GhostSample, Sim, SimEvent } from '../sim/sim';
import { DOUBLE_BOOKING, POWERS } from '../sim/config';
import type { Gary } from '../sim/gary';
import { gustStrength, hasGroundColumnPower } from '../sim/powers';
import { fromX, fromY, toLen, toX, toY } from './coords';
import { AUDITOR_CRIMSON, COOP_GOLD, COOP_SKY } from './coop-accent';
import { summitContactOffset } from './gary-animation';
import { voidAnchor } from './void-camera';
import { GaryView } from './gary-view';
import { GhostView } from './ghost-view';
import { WorldView } from './world';
import { viewOf } from './hazards';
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

/** What the input layer wants drawn as a preview (gust drag + live cursor reticle). */
export interface AimPreview {
  dragStart: { x: number; y: number } | null;
  dragNow: { x: number; y: number };
  cursorClient: { x: number; y: number } | null;
  /** Optional secondary P2 preview shown during local Co-Op. */
  p2?: {
    dragStart: { x: number; y: number } | null;
    dragNow: { x: number; y: number };
    cursorClient: { x: number; y: number } | null;
  };
  /** True while a local 2P session (Committee of Gods or The Auditor's Shift) is active. */
  coopActive?: boolean;
  /** Optional explicit per-player reticle/drag hex colors (e.g., Guardian Gold vs Auditor Crimson). */
  p1Color?: number;
  p2Color?: number;
}

/** Manual camera framing used by the Level Creator (x, y in sim px; zoom = 1 matches default game framing). */
export interface EditorCamera {
  x: number;
  y: number;
  zoom: number;
}

const CAM_DIST = 25;
const FOV = 32;
const LOOK_UPHILL = 5;
const LOOK_DOWNHILL = -2.5;
const DANGER_DASH_LEN = 0.34;
const DANGER_DASH_GAP = 0.2;
const DANGER_DASH_MAX = 64;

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
  /** Latest clamp ratio from presentation frames (frameTrial runs outside the frame hook). */
  private clampFocusRatio: { min: number; max: number } | null = null;
  /** Latest suppress-generic-sun-boop flag from presentation frames (onEvents runs outside render). */
  private suppressGenericSunBoop = false;
  private stormMood = 0;
  private stormSkyTint = new THREE.Color(0x162640);
  private stormFogTint = new THREE.Color(0x4a668a);
  private t = 0;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private aim: THREE.Group;
  private aimRing: THREE.Mesh;
  private aimShaft: THREE.Mesh;
  private aimHead: THREE.Mesh;
  private aim2: THREE.Group;
  private aimRing2: THREE.Mesh;
  private aimShaft2: THREE.Mesh;
  private aimHead2: THREE.Mesh;
  private reticle: THREE.Group;
  private reticleCursor: THREE.Group;
  private reticleGuide: THREE.Mesh;
  private reticleBase: THREE.Mesh;
  private reticleMat: THREE.MeshBasicMaterial;
  private reticleSoftMat: THREE.MeshBasicMaterial;
  private reticle2: THREE.Group;
  private reticleCursor2: THREE.Group;
  private reticleGuide2: THREE.Mesh;
  private reticleBase2: THREE.Mesh;
  private reticleMat2: THREE.MeshBasicMaterial;
  private reticleSoftMat2: THREE.MeshBasicMaterial;
  private dangerLine = new THREE.Group();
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
  private aimMeshes: THREE.Mesh[] = [];
  private aimMeshes2: THREE.Mesh[] = [];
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

  constructor(
    private container: HTMLElement,
    private sim: Sim,
    opts?: RendererOptions,
  ) {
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

    // Colours and intensities are set every frame from the time of day (applyAtmosphere).
    this.hemi = new THREE.HemisphereLight(0xdff2ff, 0x6b5a48, 1.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -24;
    sc.right = 24;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 1;
    sc.far = 80;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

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

    // Gust aiming widget.
    this.aim = new THREE.Group();
    this.aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.45, depthTest: false }),
    );
    this.aimShaft = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.14, 0.01),
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff, depthTest: false }),
    );
    this.aimHead = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.5, 3),
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff, depthTest: false }),
    );
    this.aimMeshes = [this.aimRing, this.aimShaft, this.aimHead];
    this.aim.add(this.aimRing, this.aimShaft, this.aimHead);
    this.aim.renderOrder = 20;
    this.aim.children.forEach((c) => (c.renderOrder = 20));
    this.aim.visible = false;
    this.scene.add(this.aim);

    // Secondary P2 (Sky-Blue) Gust drag widget for local Co-Op.
    this.aim2 = new THREE.Group();
    this.aimRing2 = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.45, depthTest: false }),
    );
    this.aimShaft2 = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.14, 0.01),
      new THREE.MeshBasicMaterial({ color: 0x5cc8ff, depthTest: false }),
    );
    this.aimHead2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.5, 3),
      new THREE.MeshBasicMaterial({ color: 0x5cc8ff, depthTest: false }),
    );
    this.aimMeshes2 = [this.aimRing2, this.aimShaft2, this.aimHead2];
    this.aim2.add(this.aimRing2, this.aimShaft2, this.aimHead2);
    this.aim2.renderOrder = 20;
    this.aim2.children.forEach((c) => (c.renderOrder = 20));
    this.aim2.visible = false;
    this.scene.add(this.aim2);

    // World-space aiming reticle for Q (raise earth) and F / Space (drop boulder).
    this.reticle = new THREE.Group();
    const retMat = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.7, depthTest: false });
    const retSoft = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.35, depthTest: false });
    this.reticleMat = retMat;
    this.reticleSoftMat = retSoft;
    this.reticleCursor = new THREE.Group();
    const rRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 24), retMat);
    const rTickH = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.045), retMat);
    const rTickV = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.68), retMat);
    this.reticleCursor.add(rRing, rTickH, rTickV);
    this.reticleGuide = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 1), retSoft);
    // Ground footprint bar matching pillar width so Q/F placement reads directly on the slope.
    this.reticleBase = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.12), retMat);
    this.reticle.add(this.reticleCursor, this.reticleGuide, this.reticleBase);
    this.reticle.traverse((o) => (o.renderOrder = 18));
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    // Secondary P2 (Sky-Blue) world-space reticle for Co-Op.
    this.reticle2 = new THREE.Group();
    const retMat2 = new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.7, depthTest: false });
    const retSoft2 = new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.35, depthTest: false });
    this.reticleMat2 = retMat2;
    this.reticleSoftMat2 = retSoft2;
    this.reticleCursor2 = new THREE.Group();
    const rRing2 = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 24), retMat2);
    const rTickH2 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.045), retMat2);
    const rTickV2 = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.68), retMat2);
    this.reticleCursor2.add(rRing2, rTickH2, rTickV2);
    this.reticleGuide2 = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 1), retSoft2);
    this.reticleBase2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.12), retMat2);
    this.reticle2.add(this.reticleCursor2, this.reticleGuide2, this.reticleBase2);
    this.reticle2.traverse((o) => (o.renderOrder = 18));
    this.reticle2.visible = false;
    this.scene.add(this.reticle2);

    // Dashed ribbon from Gary to whatever he's about to die on: a dark-rimmed vermilion
    // strip so it stays readable over water, foliage and dirt instead of a 1 px WebGL line.
    const dashGeo = new THREE.PlaneGeometry(1, 1);
    this.dangerDashesOuter = new THREE.InstancedMesh(dashGeo, this.dangerOuterMat, DANGER_DASH_MAX);
    this.dangerDashesInner = new THREE.InstancedMesh(dashGeo, this.dangerInnerMat, DANGER_DASH_MAX);
    for (const dashes of [this.dangerDashesOuter, this.dangerDashesInner]) {
      dashes.count = 0;
      dashes.frustumCulled = false;
      dashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.dangerLine.add(dashes);
    }
    this.dangerDashesOuter.renderOrder = 15;
    this.dangerDashesInner.renderOrder = 16;
    this.dangerLine.visible = false;
    this.scene.add(this.dangerLine);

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

  get canvas() {
    return this.renderer.domElement;
  }

  get hasLevel(): boolean {
    return this.world.hasLevel;
  }

  get isContextLost(): boolean {
    return this.contextLost;
  }

  /** Monotonic counter bumped whenever a lazy mountain set-piece view finishes mounting. */
  get viewRevision(): number {
    return this._viewRevision;
  }

  private readonly handleContextLost = (event: Event) => {
    event.preventDefault();
    if (this.contextLost) return;
    this.contextLost = true;
    this.showContextNotice();
    this.onContextLost?.();
  };

  private readonly handleContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    this.hideContextNotice();
    this.disposeMountainViews();
    this.rebuildAfterContextRestore();
    if (this.world.hasLevel) void this.ensureMountainView(this.sim);
    this.onContextRestored?.();
  };

  /** Release GPU resources and tear down lazily loaded mountain views; safe to call more than once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeMountainViews();
    this.fx.dispose();
    this.world.dispose?.();
    this.gary.dispose();
    this.disposeDoubleBookingViews();
    this.sky.texture.dispose();
    this.dangerDashesOuter.geometry.dispose();
    this.dangerDashesOuter.dispose();
    this.dangerDashesInner.dispose();
    this.dangerOuterMat.dispose();
    this.dangerInnerMat.dispose();
    const disposeGroup = (group: THREE.Group) => {
      const mats = new Set<THREE.Material>();
      const geos = new Set<THREE.BufferGeometry>();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          geos.add(obj.geometry);
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mats.add(mat));
          else if (m) mats.add(m);
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    };
    disposeGroup(this.aim);
    disposeGroup(this.aim2);
    disposeGroup(this.reticle);
    disposeGroup(this.reticle2);
    this.hideContextNotice();
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.renderer.domElement.remove();
    this.renderer.dispose();
  }

  private activeMountainKey: MountainViewKey | null = null;

  private disposeMountainViews(): void {
    this.mountainViewGeneration++;
    this.activeMountainKey = null;
    this.activePresentations = [];
    this.clampFocusRatio = null;
    this.suppressGenericSunBoop = false;
    this.mountainViewLoads.clear();
    for (const [key, view] of this.mountainViews) {
      try {
        view.dispose?.();
      } catch (err) {
        console.error(`[Renderer] Failed to dispose mountain view '${key}':`, err);
      }
    }
    this.mountainViews.clear();
  }

  private showContextNotice() {
    if (this.contextNotice || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.className = 'webgl-context-notice';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = 'Graphics context interrupted — restoring…';
    Object.assign(el.style, {
      position: 'absolute',
      inset: '0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(18, 22, 34, 0.78)',
      color: '#fff7e6',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '15px',
      fontWeight: '600',
      letterSpacing: '0.02em',
      zIndex: '40',
      pointerEvents: 'none',
    });
    this.container.appendChild(el);
    this.contextNotice = el;
  }

  private hideContextNotice() {
    if (!this.contextNotice) return;
    this.contextNotice.remove();
    this.contextNotice = null;
  }

  private rebuildAfterContextRestore() {
    const dprCap = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const shadows = this.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = shadows;
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.resetState();
    this.resize();

    if (this.world.hasLevel) {
      const biomes = new BiomeMap(this.sim.level.biomes, this.sim.level.visualTheme, this.sim.level.themeOverrides);
      this.world.rebuildStatic();
      this.midground.rebuildStatic(this.sim, biomes);
    }

    toonRamp.needsUpdate = true;
    this.sky.invalidate();
    if (this.scene.background instanceof THREE.Texture) {
      this.scene.background.needsUpdate = true;
    }
    const texKeys = [
      'map', 'gradientMap', 'emissiveMap', 'alphaMap', 'roughnessMap',
      'metalnessMap', 'bumpMap', 'normalMap', 'aoMap', 'envMap',
    ] as const;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mat of mats) {
        mat.needsUpdate = true;
        const record = mat as unknown as Record<string, unknown>;
        for (const key of texKeys) {
          const tex = record[key];
          if (tex instanceof THREE.Texture) tex.needsUpdate = true;
        }
        if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
          for (const uniform of Object.values(mat.uniforms)) {
            if (uniform && uniform.value instanceof THREE.Texture) {
              uniform.value.needsUpdate = true;
            }
          }
        }
      }
    });

    if (this.world.hasLevel) {
      this.applyAtmosphere(0);
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Synchronously (re)build the active presentation list for `sim` (fresh hook state every setSim). */
  private refreshActivePresentations(sim: Sim): void {
    const presentations: MountainPresentation[] = [];
    for (const [, spec] of getMountainViewEntries()) {
      if (!spec.isActive(sim) || !spec.createPresentation) continue;
      presentations.push(spec.createPresentation(sim));
    }
    this.activePresentations = presentations;
    // Prime clamp/sun-boop flags with a zero-dt frame so snapCamera/onEvents have them before the first render.
    this.collectPresentationFrames(sim, 0, false);
  }

  /** Query every active presentation's camera frame once, remembering the clamp and sun-boop flags. */
  private collectPresentationFrames(sim: Sim, dt: number, title: boolean): MountainCameraFrame[] {
    const ctx = {
      title,
      reducedMotion: this.reducedMotion,
      aspect: this.camera.aspect,
      screenShake: isScreenShakeEnabled(),
      camDistOffset: this.camDistOffset,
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

  private mountainSpecFor(key: MountainViewKey) {
    return getMountainViewEntries().find(([candidate]) => candidate === key)?.[1];
  }

  /** Lazily load and instantiate the active mountain's set-piece 3D view on demand. */
  ensureMountainView(sim: Sim = this.sim): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const key = this.mountainKeyFor(sim);
    this.activeMountainKey = key;
    // Evict inactive mountain views when switching to a different mountain.
    for (const [mountedKey, mountedView] of this.mountainViews) {
      if (mountedKey === key) continue;
      try {
        mountedView.dispose?.();
      } catch (err) {
        console.error(`[Renderer] Failed to dispose mountain view '${mountedKey}':`, err);
      }
      this.mountainViews.delete(mountedKey);
    }
    if (!key || this.mountainViews.has(key)) return Promise.resolve();
    const pending = this.mountainViewLoads.get(key);
    if (pending) return pending;
    const spec = this.mountainSpecFor(key);
    if (!spec) return Promise.resolve();
    const generation = this.mountainViewGeneration;
    let promise!: Promise<void>;
    promise = (async () => {
      const view = await spec.load(this.scene);
      if (this.disposed || generation !== this.mountainViewGeneration || this.activeMountainKey !== key) {
        view.dispose?.();
        return;
      }
      if (this.mountainViews.has(key)) {
        view.dispose?.();
        return;
      }
      this.mountainViews.set(key, view);
      this._viewRevision++;
      if (this.world.hasLevel && !this.contextLost && this.mountainKeyFor(this.sim) === key) {
        this.updateMountainViews(this.sim, false, 1);
      }
    })()
      .catch((err) => {
        console.error(`[Renderer] Failed to load mountain view '${key}':`, err);
      })
      .finally(() => {
        if (this.mountainViewLoads.get(key) === promise) this.mountainViewLoads.delete(key);
      });
    this.mountainViewLoads.set(key, promise);
    return promise;
  }

  private updateMountainViews(sim: Sim, title: boolean, alpha: number): void {
    if (this.mountainViews.size === 0) return;
    const ctx: MountainViewContext = {
      rig: this.gary.rig,
      rig2: this.gary2?.rig,
      title,
      alpha,
      reducedMotion: this.reducedMotion,
      animate: !this.reducedMotion && this.quality !== 'low',
      holdPorch: this.holdPorch,
    };
    for (const view of this.mountainViews.values()) view.update(sim, ctx);
  }

  private disposeDoubleBookingViews(): void {
    if (this.gary2) {
      this.gary2.dispose();
      this.gary2 = null;
    }
    if (this.dangerLine2) {
      this.dangerLine2.removeFromParent();
      this.dangerDashesOuter2?.dispose();
      this.dangerDashesInner2?.dispose();
      this.dangerLine2 = null;
      this.dangerDashesOuter2 = null;
      this.dangerDashesInner2 = null;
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
        this.dangerLine2 = new THREE.Group();
        const dashGeo = this.dangerDashesOuter.geometry;
        this.dangerDashesOuter2 = new THREE.InstancedMesh(dashGeo, this.dangerOuterMat, DANGER_DASH_MAX);
        this.dangerDashesInner2 = new THREE.InstancedMesh(dashGeo, this.dangerInnerMat, DANGER_DASH_MAX);
        for (const dashes of [this.dangerDashesOuter2, this.dangerDashesInner2]) {
          dashes.count = 0;
          dashes.frustumCulled = false;
          dashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.dangerLine2.add(dashes);
        }
        this.dangerDashesOuter2.renderOrder = 15;
        this.dangerDashesInner2.renderOrder = 16;
        this.dangerLine2.visible = false;
        this.scene.add(this.dangerLine2);
      }
    } else {
      this.gary.setTeamTint(null);
      this.disposeDoubleBookingViews();
    }
  }

  setSim(sim: Sim) {
    this.arrivalSim = undefined;
    this.sim = sim;
    this.refreshActivePresentations(sim);
    this.sunView.setTargetKind(sim.summitTarget);
    void this.ensureMountainView(sim);
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    this.atmo.setRange(sim.level.start.x, sim.level.summitX, sim.level.visualTheme, sim.level.themeOverrides);
    this.world.setSim(sim);
    this.midground.setSim(sim, biomes);
    this.ambient.setSim(sim, biomes);
    this.gary.reset(sim.gary.facing);
    this.syncDoubleBookingViews(sim);
    this.fx.clear();
    this.souvenirs.clear();
    this.sunView.reset();
    this.panorama.resetFlare();
    if (this.editorCamera) this.applyEditorCamera();
    else this.snapCamera();
  }

  /** Lock or release manual editor camera framing (null restores normal Gary tracking). */
  setEditorCamera(cam: EditorCamera | null): void {
    if (cam) {
      this.editorCamera = {
        x: cam.x,
        y: cam.y,
        zoom: Math.max(0.15, Math.min(3.5, cam.zoom)),
      };
      this.applyEditorCamera();
    } else {
      this.editorCamera = null;
      this.fog.near = 54;
      this.fog.far = 340;
      this.snapCamera();
    }
  }

  /** Current camera target center in simulation pixels (useful for "Test Here" and editor pan). */
  getCameraSimCenter(): { x: number; y: number } {
    return { x: fromX(this.camTarget.x), y: fromY(this.camTarget.y) };
  }

  private applyEditorCamera(): void {
    const cam = this.editorCamera;
    if (!cam) return;
    const zoom = Math.max(0.15, Math.min(3.5, cam.zoom));
    const dist = CAM_DIST / zoom;
    const yTilt = Math.min(14, 4 / zoom);
    this.camTarget.set(toX(cam.x), toY(cam.y), 0);
    this.camera.position.set(this.camTarget.x, this.camTarget.y + yTilt, dist);
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, 0);
    this.camera.updateMatrixWorld();
    const extraDist = Math.max(0, dist - CAM_DIST);
    this.fog.near = 54 + extraDist;
    this.fog.far = 340 + extraDist;
  }

  setGarySkin(skinId: GarySkinId, pennant?: number) {
    this.garySkinId = skinId;
    this.garyPennant = pennant;
    this.gary.setSkin(skinId, pennant);
    this.gary2?.setSkin(skinId, pennant);
    this.souvenirs.setSkin(skinId);
  }

  private readonly cosmeticSetters: { [S in PowerCosmeticSlot]: (id: CosmeticIdBySlot[S]) => void } = {
    gust: (id) => {
      this.fx.setPowerFxTheme(id);
      this.world.setPowerFxTheme(id);
    },
    earth: (id) => {
      this.fx.setEarthSkin(id);
      this.world.setEarthSkin(id);
    },
    boulder: (id) => {
      this.fx.setBoulderSkin(id);
      this.world.setBoulderSkin(id);
    },
    nimbus: (id) => {
      this.fx.setNimbusSkin(id);
      this.world.setNimbusSkin(id);
    },
    tether: (id) => {
      this.fx.setTetherSkin(id);
      this.world.setTetherSkin(id);
    },
    chrono: (id) => {
      this.fx.setChronoSkin(id);
      this.world.setChronoSkin(id);
    },
    shrines: (id) => {
      this.world.setShrineMonument(id);
    },
  };

  setCosmetic<S extends PowerCosmeticSlot>(slot: S, id: CosmeticIdBySlot[S]): void {
    this.cosmeticSetters[slot](id);
  }

  applyPowerCosmetics(state: Readonly<CareerState>): void {
    for (const slot of COSMETIC_SLOTS) {
      if (slot === 'gary') continue;
      this.setCosmetic(slot, getEquippedCosmetic(state, slot));
    }
  }

  setPowerFxTheme(id: PowerFxId) {
    this.setCosmetic('gust', id);
  }

  setEarthSkin(id: EarthSkinId) {
    this.setCosmetic('earth', id);
  }

  setBoulderSkin(id: BoulderSkinId) {
    this.setCosmetic('boulder', id);
  }

  setNimbusSkin(id: NimbusSkinId) {
    this.setCosmetic('nimbus', id);
  }

  setChronoSkin(id: ChronoSkinId) {
    this.setCosmetic('chrono', id);
  }

  setTetherSkin(id: TetherSkinId) {
    this.setCosmetic('tether', id);
  }

  setShrineMonument(id: ShrineMonumentId) {
    this.setCosmetic('shrines', id);
  }

  /** Arm or clear the transparent Sunset Sprint PB ghost (samples come from localStorage in main.ts). */
  setSprintGhost(samples: readonly GhostSample[] | null, enabled: boolean) {
    this.ghost.setGhost(samples, enabled);
  }

  /** Ghost progress along start.x..summitX for the HUD ascent pip, or null when inactive. */
  ghostProgress(): number | null {
    return this.ghost.progress(this.sim);
  }

  /**
   * Build a mountain across animation frames and pre-warm shaders + shadow map before gameplay starts.
   * Reports progress percentages (0..100) and stage index (0..3) so the travel-poster loading screen
   * can animate its bar and cycle cheeky status lines honestly.
   */
  async prepareSim(
    sim: Sim,
    onProgress?: (pct: number, stage: number) => void,
    shouldAbort?: () => boolean,
  ): Promise<void> {
    // Stage 1: bind sim, biomes, and sky/lighting range, and kick off lazy set-piece view import in parallel.
    this.arrivalSim = undefined;
    this.sim = sim;
    this.refreshActivePresentations(sim);
    this.sunView.setTargetKind(sim.summitTarget);
    const viewPromise = this.ensureMountainView(sim);
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    this.atmo.setRange(sim.level.start.x, sim.level.summitX, sim.level.visualTheme, sim.level.themeOverrides);
    onProgress?.(20, 0);
    await nextFrame();
    if (shouldAbort?.()) return;

    // Stage 2: rebuild terrain, baked static trees/rocks, and hazard views.
    this.world.setSim(sim);
    onProgress?.(52, 1);
    await nextFrame();
    if (shouldAbort?.()) return;

    // Stage 3: rebuild midground ridges, ambient life, Gary, FX, souvenirs, and snap camera.
    this.midground.setSim(sim, biomes);
    this.ambient.setSim(sim, biomes);
    this.gary.reset(sim.gary.facing);
    this.syncDoubleBookingViews(sim);
    this.fx.clear();
    this.souvenirs.clear();
    this.sunView.reset();
    this.panorama.resetFlare();
    this.snapCamera();
    onProgress?.(78, 2);
    const storyPromise = this.world.ensureStoryField();
    await Promise.all([nextFrame(), viewPromise, storyPromise]);
    if (shouldAbort?.()) return;

    // Stage 4: pose one warm-up frame to compile shaders and upload the shadow map.
    this.world.update(0, this.t, 1, fromX(this.camTarget.x), 1350);
    this.midground.update(0, this.t);
    this.gary.update(sim, 0, false, 1);
    if (sim.doubleBooking && this.gary2 && sim.gary2) {
      this.gary2.update(sim, 0, false, 1, sim.gary2, sim.ragdoll2);
    }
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
    this.dangerInnerMat.color.setHex(opts.colorblindSafe ? 0xffb52e : 0xff4747);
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
      const dprCap = opts.graphicsQuality === 'low' ? 1 : opts.graphicsQuality === 'medium' ? 1.5 : 2;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
      const shadows = opts.graphicsQuality !== 'low';
      this.renderer.shadowMap.enabled = shadows;
      this.sun.castShadow = shadows;
      const mapSize = opts.graphicsQuality === 'medium' ? 1024 : 2048;
      if (shadows && this.sun.shadow.mapSize.x !== mapSize) {
        this.sun.shadow.mapSize.set(mapSize, mapSize);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
      this.renderer.shadowMap.needsUpdate = true;
      this.snow.enabled = opts.graphicsQuality !== 'low';
      this.panorama.setQuality(this.quality);
      this.sunView.setQuality(this.quality);
      this.world.setQuality(this.quality);
      this.fx.setQuality(this.quality);
    }
  }

  recordFrame() {
    if (this.fpsMode !== 'off') this.fps?.frame(this.renderer);
  }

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

  /** Screen pixel (client coords) -> simulation px on the gameplay plane. */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    if (this.canvasRect.width <= 1 || this.canvasRect.height <= 1) this.refreshCanvasRect();
    this.camera.updateMatrixWorld();
    const r = this.canvasRect;
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.rayHit.set(0, 0, 0);
    this.raycaster.ray.intersectPlane(this.plane, this.rayHit);
    return { x: fromX(this.rayHit.x), y: fromY(this.rayHit.y) };
  }

  visibleDiscoveries() {
    return this.world.discoveries.filter(({ object }) => {
      for (let node: THREE.Object3D | null = object; node; node = node.parent) {
        if (!node.visible) return false;
      }
      const point = object.getWorldPosition(this.screenVec);
      if (Math.abs(point.x - toX(this.sim.gary.x)) > 6) return false;
      point.project(this.camera);
      return Math.abs(point.x)<.87 && Math.abs(point.y)<.75 && Math.abs(point.z)<1;
    });
  }

  /** Simulation px -> client pixel coords. */
  worldToScreen(x: number, y: number, z = 0): { x: number; y: number } {
    if (this.canvasRect.width <= 1 || this.canvasRect.height <= 1) this.refreshCanvasRect();
    this.camera.updateMatrixWorld();
    return this.project(this.screenVec.set(toX(x), toY(y), z));
  }

  project(v: THREE.Vector3) {
    const p = this.projectedVec.copy(v).project(this.camera);
    const r = this.canvasRect;
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  /** Screen position just above Gary's head (slot 1 or 2 in Double Booking), for speech bubbles. */
  garyHeadScreen(slot: 1 | 2 = 1) {
    if (slot === 2 && this.gary2 && this.sim.gary2) {
      const head = this.gary2.headWorld(this.headVec);
      const clearance = this.presentationHeadClearance(slot);
      if (clearance !== null) {
        head.y = Math.max(head.y, this.gary2.rig.root.position.y + clearance);
      }
      return this.project(head);
    }
    const head = this.gary.headWorld(this.headVec);
    // Keep speech clear of the skis even when the skier is upside down.
    const clearance = this.presentationHeadClearance(slot);
    if (clearance !== null) {
      head.y = Math.max(head.y, this.gary.rig.root.position.y + clearance);
    }
    return this.project(head);
  }

  private presentationHeadClearance(slot: 1 | 2): number | null {
    for (const presentation of this.activePresentations) {
      const clearance = presentation.headClearance?.(this.sim, slot);
      if (clearance !== null && clearance !== undefined) return clearance;
    }
    return null;
  }

  onEvents(events: SimEvent[]) {
    // A distant checkpoint would otherwise be offscreen for most of the resurrection beam.
    // In Double Booking, each Gary respawns independently so never yank the shared camera!
    if (!this.sim.doubleBooking && events.some(event => event.type === 'respawn')) this.snapCamera();
    const auroraSky = resolveTheme(this.sim.level.visualTheme, this.sim.level.themeOverrides).auroraSky;
    const suppressSunBoop = this.sim.customSummitFinale || this.suppressGenericSunBoop;
    for (const event of events) {
      if (event.type === 'sunBoop') {
        if (!suppressSunBoop) {
          if (event.style === 'sunBonk') {
            this.sunView.triggerBoop(event.style, 0, toX(event.x), toY(event.y));
          } else {
            const act = this.sim.summitPerformance;
            const offset = summitContactOffset(act.boopPower, event.count ?? 1, false);
            const direction = act.boopPower ? act.direction : this.sim.gary.facing;
            this.sunView.triggerBoop(event.style, event.count ?? 1,
              toX(event.x) + direction * offset.x, toY(event.y) + offset.y);
          }
        }
        if (event.style !== 'sunBonk' && auroraSky) {
          this.panorama.triggerAuroraFlare();
        }
        if (!this.reducedMotion && !suppressSunBoop && event.style !== 'sunBonk') {
          this.camPunch = Math.max(
            this.camPunch,
            event.style === 'superBoop' ? 0.36 : event.style === 'cosmicDunk' ? 0.47 : 0.32,
          );
        }
      }
    }
    if (!this.reducedMotion) {
      for (const event of events) {
        if (event.type === 'clutchSave') this.camPunch = Math.max(this.camPunch, 0.85);
        else if (event.type === 'synergy') this.camPunch = Math.max(this.camPunch, 0.55);
        else if (event.type === 'alleyOop') this.camPunch = Math.max(this.camPunch, 0.45);
        else if (event.type === 'win') this.camPunch = Math.max(this.camPunch, 1.4);
      }
    }
    // Per-mountain event punches / aurora triggers (presentations own their reduced-motion guards).
    for (const presentation of this.activePresentations) {
      const result = presentation.onEvents?.(this.sim, events, { reducedMotion: this.reducedMotion, auroraSky });
      if (!result) continue;
      if (result.camPunch !== undefined) this.camPunch = Math.max(this.camPunch, result.camPunch);
      if (result.triggerAurora) this.panorama.triggerAuroraFlare();
    }
    const flushed = this.world.onEvents(events);
    if (flushed) this.onBirdFlush?.(flushed.x, flushed.y);
    this.fx.onEvents(events, this.sim);
    this.gary.onEvents(events, this.sim);
    if (this.sim.doubleBooking && this.gary2 && this.sim.gary2) {
      this.gary2.onEvents(events, this.sim, this.sim.gary2);
    }
  }

  private desiredLookAhead(): number {
    const g = this.sim.gary;
    if (this.sim.won) return 1.2;
    if (this.sim.ragdoll) {
      const vx = this.sim.ragdoll.parts.torso.velocity.x;
      return vx < -1.5 ? -1.5 : 2.5;
    }
    const vx = g.body.velocity.x;
    if (vx < -1.2) return LOOK_DOWNHILL;
    if (g.facing < 0) return -1.5;
    if (g.alive && vx > 2.2) {
      const t = Math.min(1, Math.max(0, (vx - 2.2) / 6.0));
      return LOOK_UPHILL + t * 4.2;
    }
    return LOOK_UPHILL;
  }

  private desiredLookAheadY(): number {
    const g = this.sim.gary;
    if (this.sim.won || this.sim.ragdoll || !g.alive) return 0;
    let bias = 0;
    // Hazard-aware vertical framing so overhead storm clouds and chasm coins/spikes stay inside HUD-safe bounds.
    const nearStorm = this.sim.level.storms.some((s) => Math.abs(g.x - s.x) < 260);
    let presentedBias: number | undefined;
    let lockZero = false;
    for (const presentation of this.activePresentations) {
      const result = presentation.lookAheadY?.(this.sim, this.reducedMotion);
      if (!result) continue;
      if (result.lockZero) lockZero = true;
      if (presentedBias === undefined && result.bias !== undefined) presentedBias = result.bias;
    }
    if (nearStorm) {
      bias = 1.2;
    } else if (presentedBias !== undefined) {
      bias = presentedBias;
    } else if (this.sim.level.chasms.some((c) => g.x > c.x1 - 240 && g.x < c.x2 + 60)) {
      bias = -0.95;
    }
    if (this.reducedMotion) return bias;
    // A presentation can lock the bias to zero (e.g. poised at a floating deck rim over a sky void).
    if (lockZero) return 0;
    const vy = g.body.velocity.y;
    // Sim y is down, Three.js y is up: falling fast looks downward (-y) to frame the landing, rising looks slightly up.
    if (vy > 3.2) return Math.min(bias, -Math.min(2.1, ((vy - 3.2) / 8) * 2.1));
    if (vy < -4.2) return Math.max(bias, Math.min(1.4, ((-vy - 4.2) / 9) * 1.4));
    return bias;
  }

  private frameTrial(target: THREE.Vector3, focusX = toX(this.sim.focus.x)) {
    const ratio = this.clampFocusRatio;
    if (!ratio) return;
    const dist = CAM_DIST + this.camDistOffset;
    const halfWidth = dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * this.camera.aspect;
    target.x = THREE.MathUtils.clamp(target.x, focusX + halfWidth * ratio.min, focusX + halfWidth * ratio.max);
  }

  private voidRimFloorY(simX: number): number | null {
    for (const presentation of this.activePresentations) {
      const floorY = presentation.voidRimFloorY?.(this.sim, simX);
      if (floorY !== null && floorY !== undefined) return floorY;
    }
    return null;
  }

  private desiredTarget(out: THREE.Vector3, followWalk = false) {
    const lift = this.sim.won ? 2.5 : 1.8;
    const anchor = voidAnchor(this.sim.gary);
    if (this.sim.doubleBooking && this.sim.gary2) {
      const anchor2 = voidAnchor(this.sim.gary2);
      const p1x = anchor ? toX(anchor.x) : this.sim.ragdoll
        ? toX(this.sim.ragdoll.pelvis.x)
        : followWalk && !this.sim.gary.inWater
          ? this.gary.rig.root.position.x
          : toX(this.sim.gary.x);
      const p1y = anchor ? toY(anchor.y) : this.sim.ragdoll
        ? toY(this.sim.ragdoll.pelvis.y)
        : followWalk && !this.sim.gary.inWater
          ? this.gary.rig.root.position.y
          : toY(this.sim.gary.y);
      const p2x = anchor2 ? toX(anchor2.x) : this.sim.ragdoll2
        ? toX(this.sim.ragdoll2.pelvis.x)
        : followWalk && !this.sim.gary2.inWater && this.gary2
          ? this.gary2.rig.root.position.x
          : toX(this.sim.gary2.x);
      const p2y = anchor2 ? toY(anchor2.y) : this.sim.ragdoll2
        ? toY(this.sim.ragdoll2.pelvis.y)
        : followWalk && !this.sim.gary2.inWater && this.gary2
          ? this.gary2.rig.root.position.y
          : toY(this.sim.gary2.y);
      const midX = (p1x + p2x) * 0.5;
      const midY = (p1y + p2y) * 0.5;
      const leadX = Math.max(p1x, p2x);
      const sepUnits = Math.abs(p1x - p2x);
      // Gentle uphill lookahead that fades as racers separate, clamped so leader stays comfortably in frame.
      const spreadFade = 1 - THREE.MathUtils.smoothstep(sepUnits, 6, 18);
      const ahead = Math.max(0.8, this.lookAhead * (0.45 + 0.55 * spreadFade));
      const targetX = Math.min(midX + ahead, leadX + 3.5);
      const clampY = this.voidRimFloorY(fromX(midX));
      const y = clampY !== null ? Math.max(midY + lift + this.lookAheadY * 0.4, clampY + lift) : midY + lift + this.lookAheadY * 0.4;
      return out.set(targetX, y, 0);
    }
    if (anchor) return out.set(toX(anchor.x) + this.lookAhead, toY(anchor.y) + lift, 0);
    // Follow Gary (or his ragdoll), shifting horizontal and vertical lookahead at speed.
    if (followWalk && !this.sim.ragdoll && !this.sim.gary.inWater) {
      const pos = this.gary.rig.root.position;
      const clampY = this.voidRimFloorY(this.sim.gary.x);
      const y = clampY !== null ? Math.max(pos.y + lift + this.lookAheadY, clampY + lift) : pos.y + lift + this.lookAheadY;
      return out.set(pos.x + this.lookAhead, y, 0);
    }
    const f = this.sim.focus;
    const clampY = this.voidRimFloorY(f.x);
    const y = clampY !== null ? Math.max(toY(f.y) + lift + this.lookAheadY, clampY + lift) : toY(f.y) + lift + this.lookAheadY;
    return out.set(toX(f.x) + this.lookAhead, y, 0);
  }

  private snapCamera() {
    this.lookAhead = LOOK_UPHILL;
    this.lookAheadY = 0;
    this.camDistOffset = 0;
    this.camPunch = 0;
    this.camYOffset = 4;
    this.stormMood = 0;
    for (const presentation of this.activePresentations) presentation.reset?.();
    this.desiredTarget(this.camTarget);
    this.frameTrial(this.camTarget);
  }

  /** Jump the camera straight to its current focus (used after debug warps/teleports). */
  snapCameraToSim() {
    this.snapCamera();
  }

  /** Subtle arrival beat after a restart: deployment pulse plus a short camera settle. */
  playRestartArrival() {
    this.fx.deployPulse(this.sim.gary.x, this.sim.gary.y);
    if (!this.reducedMotion) {
      this.camTarget.x -= 0.45;
      this.camTarget.y += 1.05;
    }
  }

  get footContact() {
    return this.gary.footContact;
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
    this.fx.update(dt, sim, this.footContact);
    this.souvenirs.update(sim);

    if (this.editorCamera) {
      this.applyEditorCamera();
      this.ambient.update(this.camTarget, dt, this.t, sim.wind);
      this.sunView.setSummitMode(false);
      this.sunView.setHidden(false);
      this.applyAtmosphere(dt);
      this.aim.visible = false;
      this.aim2.visible = false;
      this.reticle.visible = false;
      this.reticle2.visible = false;
      this.dangerLine.visible = false;
      if (this.dangerLine2) this.dangerLine2.visible = false;
      this.renderer.render(this.scene, this.camera);
      this.recordFrame();
      return;
    }

    // Smoothly adapt horizontal & vertical lookahead before easing camera target so high-speed launches and landings stay framed.
    this.lookAhead = THREE.MathUtils.lerp(this.lookAhead, this.desiredLookAhead(), 1 - Math.exp(-dt * 2.8));
    this.lookAheadY = THREE.MathUtils.lerp(this.lookAheadY, this.desiredLookAheadY(), 1 - Math.exp(-dt * 2.4));

    // Dynamic speed framing: a gentle pull-back at high Zeal/surf/ski/launch speed plus brief impact punches.
    // During the summit victory lap pull wider so Gary, the flag, and the Giant Sun share the frame.
    const gary = sim.gary;
    const airborne = !gary.grounded(sim.now);
    const speed = gary.alive && (gary.body.velocity.x > 0 || airborne)
      ? Math.hypot(gary.body.velocity.x, gary.body.velocity.y)
      : 0;
    const frames = this.collectPresentationFrames(sim, dt, title);
    const suppressSummitFraming = frames.some((frame) => frame.suppressGenericSummitFraming);
    const prep = !title && !suppressSummitFraming && !this.reducedMotion ? sim.summitPreparation ?? 0 : 0;
    const portraitRoom = !title && sim.won && !suppressSummitFraming
      ? 3.1 * (1 - THREE.MathUtils.smoothstep(this.camera.aspect, 0.55, 1.05)) : 0;
    const superRoom = !title && !suppressSummitFraming && !this.reducedMotion && sim.summitBoopStyle === 'superBoop'
      ? 1.15 * (1 - THREE.MathUtils.smoothstep(sim.now - (sim.summitBoopAt ?? 0), 380, 1430)) : 0;
    const wantDist = !title && sim.won
      ? this.reducedMotion
        ? 0.6
        : 2.1
      : !title && !this.reducedMotion
        ? Math.min(1, Math.max(0, (speed - 2.4) / 7.0)) * 3.4
        : 0;
    const mountainPullback = frames.reduce((sum, frame) => sum + (frame.distOffset ?? 0), 0);
    const doubleBookingPullback = !title && sim.doubleBooking && sim.gary2
      ? (() => {
          const p1 = voidAnchor(sim.gary) ?? sim.ragdoll?.pelvis ?? sim.gary;
          const p2 = voidAnchor(sim.gary2) ?? sim.ragdoll2?.pelvis ?? sim.gary2;
          const sepPx = Math.abs(p1.x - p2.x);
          const sepPy = Math.abs(p1.y - p2.y);
          const spanNorm = Math.min(1, Math.max(sepPx / Math.max(1, DOUBLE_BOOKING.maxSeparationPx), sepPy / 420));
          return Math.min(DOUBLE_BOOKING.maxCamPullback, spanNorm * DOUBLE_BOOKING.maxCamPullback);
        })()
      : 0;
    const summitFraming = suppressSummitFraming
      ? 0
      : portraitRoom + superRoom - 0.48 * THREE.MathUtils.smoothstep(prep, 0.63, 0.97);
    this.camDistOffset += (wantDist + summitFraming + mountainPullback + doubleBookingPullback - this.camDistOffset) * (1 - Math.exp(-dt * 2.4));
    this.camPunch = Math.max(0, this.camPunch - dt * 4.5);
    const wantCamYOffset = frames.find((frame) => frame.camYOffset !== undefined)?.camYOffset ?? 4;
    this.camYOffset += (wantCamYOffset - this.camYOffset) * (1 - Math.exp(-dt * 2.2));

    // Camera follow, slightly above and looking a touch down: the 2.5D diorama look.
    const want = this.desiredTarget(this.wantVec, !title);
    want.x += frames.reduce((sum, frame) => sum + (frame.wantX ?? 0), 0);
    want.y += frames.reduce((sum, frame) => sum + (frame.wantY ?? 0), 0);
    // Leave enough space behind Gary to see the station. Controls are live
    // throughout, and later attempts use the standard camera follow.
    if (!title && !sim.level.baseCampSign && sim.mode !== 'sprint' && !sim.won && !sim.ragdoll) {
      const atCamp = 1 - THREE.MathUtils.smoothstep(gary.x - sim.level.start.x, 15, 215);
      want.x -= 1.85 * atCamp;
      if (!this.visitedCamps.has(sim.level.id)) {
        this.visitedCamps.add(sim.level.id);
        if (sim.now < 400 && atCamp && !this.reducedMotion) this.arrivalSim = sim;
      }
      if (this.arrivalSim === sim) {
        if (this.reducedMotion || preview.dragStart || sim.now >= 1650 || !atCamp) this.arrivalSim = undefined;
        else {
          const ease = 1 - THREE.MathUtils.smoothstep(sim.now, 100, 1650);
          want.x -= ease * 1.35;
          want.y += ease * (frames.find((frame) => frame.arrivalY !== undefined)?.arrivalY ?? 1.1);
          if (sim.now < 100) this.camTarget.copy(want);
        }
      }
    }
    const followRate = speed > 4.5 ? 5.2 : 3.6;
    const k = 1 - Math.exp(-dt * followRate);
    this.camTarget.lerp(want, k);
    const focusX = !title && !this.sim.ragdoll && !this.sim.gary.inWater
      ? this.gary.rig.root.position.x
      : toX(this.sim.focus.x);
    this.frameTrial(this.camTarget, focusX);
    this.ambient.update(this.camTarget, dt, this.t, sim.wind);
    const shake = this.fx.shake;
    const rumble = frames.reduce((max, frame) => Math.max(max, frame.rumble ?? 0), 0);
    const sx = (shake ? (Math.random() - 0.5) * shake : 0) + rumble * Math.sin(this.t * 47);
    const sy = (shake ? (Math.random() - 0.5) * shake : 0) + rumble * Math.cos(this.t * 53) * 0.7;
    this.camera.position.set(
      this.camTarget.x + sx,
      this.camTarget.y + this.camYOffset + sy,
      CAM_DIST + this.camDistOffset - this.camPunch,
    );
    this.camera.lookAt(this.camTarget.x + sx, this.camTarget.y + sy, 0);
    // Keep the generic far-sky sun hidden while a presentation says to hide it (e.g. a Nervous Sun finale).
    const showSummitSun = !title && sim.won && !suppressSummitFraming;
    this.sunView.setHidden(!title && frames.some((frame) => frame.hideSkySun));
    this.sunView.setSummitMode(showSummitSun);
    this.applyAtmosphere(dt, showSummitSun ? sim : undefined);

    this.updateAim(preview);
    this.updateReticle(preview);
    this.updateDangerLine();

    this.renderer.render(this.scene, this.camera);
    this.recordFrame();
  }

  /** Sunset Sprint dusk progress from the run time: 0 at start, 0.45 by gold, 0.72 by silver, 1 by bronze. */
  sprintSunset(now = this.sim.now): number | undefined {
    if (this.sim.mode !== 'sprint') return undefined;
    const targets = this.sim.level.sprint;
    if (!targets || targets.bronzeSeconds <= 0) return Math.min(1, Math.max(0, now / 180000));
    const t = now / 1000;
    if (t <= 0) return 0;
    if (t >= targets.bronzeSeconds) return 1;
    const stops: readonly [number, number][] = [
      [0, 0],
      [targets.goldSeconds, 0.45],
      [targets.silverSeconds, 0.72],
      [targets.bronzeSeconds, 1],
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, s0] = stops[i];
      const [t1, s1] = stops[i + 1];
      if (t <= t1) {
        const u = t1 <= t0 ? 1 : (t - t0) / (t1 - t0);
        const eased = u * u * (3 - 2 * u);
        return s0 + (s1 - s0) * eased;
      }
    }
    return 1;
  }

  /** Time of day for wherever the camera is on the climb: sky, fog, light, clouds and the sun. */
  private applyAtmosphere(dt: number, summit?: Sim) {
    const a = this.atmo.sample(fromX(this.camTarget.x), this.sprintSunset());
    let wantStorm = 0;
    let tintSunGlow = false;
    for (const presentation of this.activePresentations) {
      const mood = presentation.stormMood?.(this.sim);
      if (!mood) continue;
      wantStorm = Math.max(wantStorm, mood.level);
      if (mood.tintSunGlow) tintSunGlow = true;
    }
    this.stormMood += (wantStorm - this.stormMood) * (1 - Math.exp(-dt * (wantStorm ? 1.8 : 1.1)));
    const sm = this.stormMood;
    if (sm > 0.01) {
      a.skyTop.lerp(this.stormSkyTint, sm * 0.26);
      a.skyMid.lerp(this.stormSkyTint, sm * 0.16);
      a.fog.lerp(this.stormFogTint, sm * 0.28);
      a.lightIntensity *= 1 - sm * 0.18;
      if (tintSunGlow) a.sunGlow.lerp(this.stormFogTint, sm * 0.42);
    }
    this.sky.paint(a.skyTop, a.skyMid, a.skyHorizon, a.sunGlow, a.sun.x, a.sun.y);
    this.panorama.update(
      this.camera,
      a,
      this.reducedMotion ? 0 : this.t,
      this.sim.level.visualTheme ?? 'sunny',
      this.sim.level.themeOverrides,
    );
    this.snow.update(
      this.camTarget,
      dt,
      this.t,
      a.climb,
      this.sim.level.visualTheme ?? 'sunny',
      this.sim.wind,
      this.reducedMotion,
      this.sim.level.themeOverrides,
    );
    this.fog.color.copy(a.fog);
    const fogDensity = this.sim.level.themeOverrides?.fogDensity;
    if (fogDensity !== undefined) {
      const extraDist = this.editorCamera ? Math.max(0, CAM_DIST / Math.max(0.15, Math.min(3.5, this.editorCamera.zoom)) - CAM_DIST) : 0;
      if (fogDensity <= 0.02) {
        this.fog.near = 900;
        this.fog.far = 1600;
      } else {
        const inv = 1 / Math.max(0.15, fogDensity);
        this.fog.near = 54 * inv + extraDist;
        this.fog.far = 340 * inv + extraDist;
      }
    }
    this.hemi.color.copy(a.hemiSky);
    this.hemi.groundColor.copy(a.hemiGround);
    this.hemi.intensity = a.hemiIntensity;
    this.sun.color.copy(a.light);
    this.sun.intensity = a.lightIntensity;
    const map = this.sun.shadow.mapSize;
    const sc = this.sun.shadow.camera;
    const center = this.shadowSnap.snap(this.sunCenter.set(this.camTarget.x, this.camTarget.y - 2, 0), a.lightFrom,
      (sc.right - sc.left) / map.x, (sc.top - sc.bottom) / map.y);
    this.sun.position.copy(center).add(a.lightFrom);
    this.sun.target.position.copy(center);
    this.dangerInnerMat.color.copy(a.danger);
    this.world.applyAtmosphere(a);
    this.midground.applyAtmosphere(a);
    this.ambient.applyAtmosphere(a);
    // Keep the campaign sun golden on Mt. Mirage (eclipse shadow mechanics stay local to the Eclipse Wheel & prisms).
    this.sunView.update(this.camera, a, this.t, this.sim.level.themeOverrides?.skyFx, summit);
  }

  private resolveRoleColors(p: AimPreview): { p1Hex: number; p2Hex: number; p1: THREE.Color; p2: THREE.Color } {
    const auditorActor = this.sim.auditorShift?.auditorActor ?? null;
    const friendGuardian = this.sim.friendMode?.guardianActor ?? null;
    const p1Hex = p.p1Color ?? (auditorActor === 1 ? AUDITOR_CRIMSON : COOP_GOLD);
    const p2Hex =
      p.p2Color ??
      (auditorActor === 2
        ? AUDITOR_CRIMSON
        : auditorActor === 1 || friendGuardian === 2
          ? COOP_GOLD
          : COOP_SKY);
    this.roleP1Color.setHex(p1Hex);
    this.roleP2Color.setHex(p2Hex);
    return { p1Hex, p2Hex, p1: this.roleP1Color, p2: this.roleP2Color };
  }

  private updateAim(p: AimPreview) {
    const mp = Boolean(p.coopActive || this.sim.isLocalMp);
    const garyActor = this.sim.friendMode?.garyActor ?? null;
    const colors = mp ? this.resolveRoleColors(p) : null;
    if (garyActor === 1) {
      this.aim.visible = false;
    } else {
      this.updateAimWidget(
        this.aim, this.aimRing, this.aimShaft, this.aimHead, this.aimMeshes,
        p.dragStart, p.dragNow, colors ? colors.p1 : null,
      );
    }
    if (mp && p.p2 && garyActor !== 2) {
      this.updateAimWidget(
        this.aim2, this.aimRing2, this.aimShaft2, this.aimHead2, this.aimMeshes2,
        p.p2.dragStart, p.p2.dragNow, colors ? colors.p2 : this.roleP2Color,
      );
    } else {
      this.aim2.visible = false;
    }
  }

  private updateAimWidget(
    group: THREE.Group,
    ring: THREE.Mesh,
    shaft: THREE.Mesh,
    head: THREE.Mesh,
    meshes: THREE.Mesh[],
    dragStart: { x: number; y: number } | null,
    dragNow: { x: number; y: number },
    fixedColor: THREE.Color | null,
  ) {
    if (!dragStart) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const sx = toX(dragStart.x);
    const sy = toY(dragStart.y);
    const ex = toX(dragNow.x);
    const ey = toY(dragNow.y);
    group.position.set(sx, sy, 1);
    const ringRadius = toLen(POWERS.gust.radius);
    ring.scale.set(ringRadius, ringRadius, 1);
    const len = Math.hypot(dragNow.x - dragStart.x, dragNow.y - dragStart.y);
    const frac = gustStrength(len) / POWERS.gust.maxStrength;
    const color = fixedColor
      ? this.aimColor.copy(fixedColor)
      : this.aimColor.copy(this.aimStartColor).lerp(this.aimEndColor, frac);
    for (const m of meshes) (m.material as THREE.MeshBasicMaterial).color.copy(color);
    const dx = ex - sx;
    const dy = ey - sy;
    const l = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    shaft.visible = head.visible = l > 0.1;
    shaft.scale.x = Math.max(0.01, l);
    shaft.position.set(dx / 2, dy / 2, 0);
    shaft.rotation.z = ang;
    head.position.set(dx, dy, 0);
    head.rotation.z = ang - Math.PI / 2;
  }

  private updateReticle(p: AimPreview) {
    const mp = Boolean(p.coopActive || this.sim.isLocalMp);
    if (!this.showAimReticle || !this.sim.powers.enabled) {
      this.reticle.visible = false;
      this.reticle2.visible = false;
      return;
    }
    const auditorActor = this.sim.auditorShift?.auditorActor ?? null;
    const garyActor = this.sim.friendMode?.garyActor ?? null;
    const colors = mp ? this.resolveRoleColors(p) : null;
    const p1Color = colors ? colors.p1Hex : 0xfff3a0;
    const p2Color = colors ? colors.p2Hex : 0x5cc8ff;
    this.reticleMat.color.setHex(p1Color);
    this.reticleSoftMat.color.setHex(p1Color);
    this.reticleMat2.color.setHex(p2Color);
    this.reticleSoftMat2.color.setHex(p2Color);
    if (garyActor === 1) {
      this.reticle.visible = false;
    } else {
      this.updateReticleWidget(
        this.reticle, this.reticleCursor, this.reticleGuide, this.reticleBase,
        mp ? p.cursorClient : p.dragStart ? null : p.cursorClient,
        auditorActor !== 1,
      );
    }
    if (mp && p.p2?.cursorClient && garyActor !== 2) {
      this.updateReticleWidget(
        this.reticle2, this.reticleCursor2, this.reticleGuide2, this.reticleBase2,
        p.p2.cursorClient,
        auditorActor !== 2,
      );
    } else {
      this.reticle2.visible = false;
    }
  }

  private updateReticleWidget(
    group: THREE.Group,
    cursor: THREE.Group,
    guide: THREE.Mesh,
    base: THREE.Mesh,
    cursorClient: { x: number; y: number } | null,
    allowGroundColumn = true,
  ) {
    if (!cursorClient) {
      group.visible = false;
      return;
    }
    this.camera.updateMatrixWorld();
    const w = this.screenToWorld(cursorClient.x, cursorClient.y);
    const groundY = this.sim.terrain.heightAt(w.x);
    const cfg = POWERS.earth;
    const pillarH = Math.min(cfg.maxHeight, Math.max(cfg.minHeight, groundY - w.y));
    const wx = toX(w.x);
    const wy = toY(w.y);
    const gy = toY(groundY);
    const topY = gy + toLen(pillarH);

    group.visible = true;
    cursor.scale.setScalar(this.highContrast ? 1.4 : 1);
    guide.scale.x = this.highContrast ? 2.2 : 1;
    base.scale.y = this.highContrast ? 1.8 : 1;
    cursor.position.set(wx, wy, 1.1);
    const hasGroundColumn = allowGroundColumn && hasGroundColumnPower(this.sim.loadout);
    base.visible = hasGroundColumn;
    guide.visible = hasGroundColumn;
    if (hasGroundColumn) {
      base.position.set(wx, gy + 0.08, 1.1);
      base.scale.x = toLen(cfg.width);
      const span = Math.max(0.1, topY - gy);
      guide.scale.y = span;
      guide.position.set(wx, gy + span / 2, 1.05);
    }
  }

  private updateDangerLine() {
    this.updateDangerLineFor(this.dangerLine, this.dangerDashesOuter, this.dangerDashesInner, this.sim.gary, this.gary);
    if (this.dangerLine2 && this.dangerDashesOuter2 && this.dangerDashesInner2 && this.gary2 && this.sim.gary2) {
      this.updateDangerLineFor(this.dangerLine2, this.dangerDashesOuter2, this.dangerDashesInner2, this.sim.gary2, this.gary2);
    } else if (this.dangerLine2) {
      this.dangerLine2.visible = false;
    }
  }

  private updateDangerLineFor(
    line: THREE.Group,
    outer: THREE.InstancedMesh,
    inner: THREE.InstancedMesh,
    g: Gary,
    view: GaryView,
  ) {
    const show = this.showDangerLines && g.alive && !!g.target && (g.state === 'obsess' || g.state === 'notice');
    line.visible = show;
    if (!show || !g.target) return;
    let tx: number;
    let ty: number;
    let tz = 0.9;
    // Usually at what he's going for; a hazard's view can point it somewhere clearer (the chasm's coin).
    const point = viewOf(g.target).dangerPoint?.(g.target);
    if (point) {
      ({ x: tx, y: ty, z: tz } = point);
    } else {
      const p = g.target.lurePoint();
      tx = toX(p.x);
      ty = toY(p.y);
    }
    const start = view.rig.root.position;
    const sx = start.x;
    const sy = start.y + 0.3;
    const sz = 0.9;
    const dx = tx - sx;
    const dy = ty - sy;
    const dz = tz - sz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.001) {
      outer.count = inner.count = 0;
      return;
    }
    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;
    const angle = Math.atan2(dy, dx);
    // Keep dashes visible all the way to distant targets within the instance budget.
    const period = Math.max(DANGER_DASH_LEN + DANGER_DASH_GAP, dist / DANGER_DASH_MAX);
    const dummy = this.dangerDashDummy;
    let n = 0;
    for (let d = 0; d < dist && n < DANGER_DASH_MAX; d += period) {
      const len = Math.min(DANGER_DASH_LEN, dist - d);
      if (len < 0.04) break;
      const mid = d + len / 2;
      dummy.position.set(sx + ux * mid, sy + uy * mid, sz + uz * mid);
      dummy.rotation.set(0, 0, angle);
      dummy.scale.set(len, this.highContrast ? 0.34 : 0.2, 1);
      dummy.updateMatrix();
      outer.setMatrixAt(n, dummy.matrix);
      dummy.scale.set(Math.max(0.02, len - 0.07), this.highContrast ? 0.18 : 0.1, 1);
      dummy.updateMatrix();
      inner.setMatrixAt(n, dummy.matrix);
      n++;
    }
    outer.count = inner.count = n;
    outer.instanceMatrix.needsUpdate = true;
    inner.instanceMatrix.needsUpdate = true;
  }
}

/** The sky behind everything: vertical gradient + subtle azimuthal sun-scatter glow, repainted only when colours or sun shift. */
class SkyGradient {
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private key = '';

  constructor() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    this.ctx = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  invalidate() {
    this.key = '';
    this.texture.needsUpdate = true;
  }

  paint(top: THREE.Color, mid: THREE.Color, horizon: THREE.Color, sunGlow?: THREE.Color, sunNdcX = 0.4, sunNdcY = 0.5) {
    const [t, m, h] = [top, mid, horizon].map((c) => `#${c.getHexString()}`);
    const sg = sunGlow ? `#${sunGlow.getHexString()}` : '';
    const sx = Math.round(((sunNdcX + 1) * 0.5) * 64);
    const sy = Math.round(((1 - sunNdcY) * 0.5) * 256);
    const key = `${t}|${m}|${h}|${sg}|${Math.round(sx / 2)}|${Math.round(sy / 4)}`;
    if (key === this.key) return;
    this.key = key;
    const grad = this.ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, t);
    grad.addColorStop(0.52, m);
    grad.addColorStop(0.84, h);
    grad.addColorStop(1, h);
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, 64, 256);

    // Warm azimuthal atmospheric scattering bloom around the sun's sky position.
    if (sunGlow) {
      const r = Math.round(sunGlow.r * 255);
      const g = Math.round(sunGlow.g * 255);
      const b = Math.round(sunGlow.b * 255);
      const rad = this.ctx.createRadialGradient(sx, sy, 2, sx, sy, 92);
      rad.addColorStop(0, `rgba(${r},${g},${b},0.34)`);
      rad.addColorStop(0.45, `rgba(${r},${g},${b},0.12)`);
      rad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      this.ctx.fillStyle = rad;
      this.ctx.fillRect(0, 0, 64, 256);
    }
    this.texture.needsUpdate = true;
  }
}
