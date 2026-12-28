import { guardianDesk, type DeskCue } from './story/guardian-desk';
import { TitleProps } from './title-props';
import { TitleAntics, type TitleVisitMemory } from './title-antics';
import * as THREE from 'three';
import type {
  BoulderSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  ShrineMonumentId,
  TetherSkinId,
  ChronoSkinId,
} from '../sim/citations';
import type { CosmeticPreviewPayload } from '../sim/cosmetic-slots';
import { makeGary } from './gary-model';
import { getPowerFxRecipe } from './power-fx-themes';
import { TitleDiorama, WIND_RIBBON_GEO } from './title/diorama';
import { LockerStage } from './title/locker-stage';
import {
  GARY_HAT_REST_Y,
  GARY_POKE_KINDS,
  GARY_POKE_SECONDS,
  POKE_SECONDS,
  pickTitlePokeTarget,
  type GaryPokeKind,
  type TitlePokeAnchor,
  type TitlePokeTarget,
} from './title/poke';

export { GARY_POKE_SECONDS, pickTitlePokeTarget };
export type { GaryPokeKind, TitlePokeAnchor, TitlePokeTarget };

const WIND_DECAY = 2.4;
const WIND_LIMIT = 1.2;
const WIND_ACTIVE = 0.03;
const CLOUD_DRIFT_LIMIT = 3.4;
const LOCKER_NOD_SECONDS = 0.45;

interface TitleWindRibbon {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  spin: number;
}

const scratchDirection = new THREE.Vector3();
const scratchCursor = new THREE.Vector3();
const scratchMarmotCursor = new THREE.Vector3();
const scratchHand = new THREE.Vector3();

export class TitleScene {
  readonly desk?: ReturnType<typeof guardianDesk>;
  private diorama: TitleDiorama;
  private locker: LockerStage;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private stage: THREE.Group;
  private showroom: THREE.Group;
  private backdropTint: THREE.MeshBasicMaterial;
  private lightRing: THREE.MeshBasicMaterial;
  private previewYaw = 0;
  private camp: THREE.Object3D;
  private pennant?: number;
  private backdrop: THREE.Mesh;
  /** GPU resources owned exclusively by this diorama (shared material caches are left untouched). */
  private ownedMaterials = new Set<THREE.Material>();
  private ownedTextures = new Set<THREE.Texture>();
  private retainedGeometries = new Set<THREE.BufferGeometry>();
  private sky: THREE.Group;
  private props: TitleProps;
  private movingCloud: THREE.Group | null = null;
  private rewind = false;
  private lastPose: GaryPokeKind = 'spin';
  readonly antics: TitleAntics;
  private sunFace: THREE.Group;
  private shades: THREE.Group;
  private brows: THREE.Group;
  private orbit: THREE.Group;
  private borrowedHat: THREE.Group;
  private sunCover = 0;
  private sun: THREE.Group;
  private peak: THREE.Mesh;
  private clouds: THREE.Group[] = [];
  private gary = makeGary();
  private lockerSmile = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.063, 0.116, 0.231),
      new THREE.Vector3(0, 0.065, 0.23),
      new THREE.Vector3(0.063, 0.116, 0.231),
    ), 12, 0.009, 6),
    this.gary.mouth.material,
  );
  private skinId: GarySkinId = 'classic';
  private lockerNod = 0;
  private reducedMotion = false;
  private wardrobePreviewActive = false;
  private friend: TitleDiorama['friend'];
  private time = 0;
  private disposed = false;
  private pointerActive = false;
  private dragTarget: THREE.Vector2 | null = null;
  private dragOffset = new THREE.Vector2();
  private headAim = new THREE.Vector2();
  private pointerX = 0;
  private pointerY = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private gazeX = 0;
  private gazeY = 0;
  private gazeWeight = 0;
  private marmotGazeX = 0;
  private marmotGazeY = 0;
  private marmotGazeWeight = 0;
  private garyPoke = 0;
  private garyPokeKind: GaryPokeKind = 'beanie';
  private garyPokeIndex = 0;
  private marmotPoke = 0;
  private sunPoke = 0;
  private windX = 0;
  private windY = 0;
  private cloudOffset = 0;
  private ribbons: TitleWindRibbon[] = [];
  private tent: THREE.Group;
  private sparkle: THREE.Group;
  private sparkleStar: THREE.Mesh;
  private sparkleHalo: THREE.Mesh;

  // Preserve existing private-field names for tests that inspect stage internals.
  protected get previewNimbus() { return this.locker.previewNimbus; }
  protected get prestigeGlow() { return this.locker.prestigeGlow; }
  protected get stageSparkles() { return this.locker.stageSparkles; }
  protected get earthPreviewCache() { return this.locker.earthPreviewCache; }
  protected get boulderPreviewCache() { return this.locker.boulderPreviewCache; }
  protected get nimbusPreviewCache() { return this.locker.nimbusPreviewCache; }
  protected get previewTether() { return this.locker.previewTether; }
  protected get previewTetherModel() { return this.locker.previewTetherModel; }
  protected get previewTetherSpinParts() { return this.locker.previewTetherSpinParts; }
  protected get shrineHolder() { return this.locker.shrineHolder; }

  constructor(clears?: readonly string[], private readonly cue: (sound: DeskCue) => void = () => {}, visit?: TitleVisitMemory) {
    this.antics = new TitleAntics(visit);
    this.diorama = new TitleDiorama(this.ownedMaterials, this.ownedTextures, this.retainedGeometries);
    const diorama = this.diorama;
    if (clears) this.desk = guardianDesk(diorama.camera, diorama.stage, diorama.sky, clears, cue);
    diorama.build(this.gary);
    this.scene = diorama.scene;
    this.camera = diorama.camera;
    this.stage = diorama.stage;
    this.showroom = diorama.showroom;
    this.backdropTint = diorama.backdropTint;
    this.lightRing = diorama.lightRing;
    this.backdrop = diorama.backdrop;
    this.sky = diorama.sky;
    this.props = diorama.props;
    this.sunFace = diorama.sunFace;
    this.shades = diorama.shades;
    this.brows = diorama.brows;
    this.orbit = diorama.orbit;
    this.borrowedHat = diorama.borrowedHat;
    this.sun = diorama.sun;
    this.peak = diorama.peak;
    this.clouds = diorama.clouds;
    this.friend = diorama.friend;
    this.tent = diorama.tent;
    this.camp = diorama.camp;
    this.sparkle = diorama.sparkle;
    this.sparkleStar = diorama.sparkleStar;
    this.sparkleHalo = diorama.sparkleHalo;
    this.applyGaryRestPose();
    this.locker = new LockerStage(
      this.stage,
      this.ownedMaterials,
      this.ownedTextures,
      this.retainedGeometries,
      {
        antics: this.antics,
        isReducedMotion: () => this.reducedMotion,
        isWardrobePreviewActive: () => this.wardrobePreviewActive,
        setSkin: (skinId, celebrate, pennant) => this.setSkin(skinId, celebrate, pennant),
        garyBubbleAnchor: () => this.garyBubbleAnchor(),
        gust: (ndcX, ndcY, dirX, dirY, strength) => this.gust(ndcX, ndcY, dirX, dirY, strength),
        triggerChronoReaction: () => {
          this.antics.trick = null;
          this.garyPokeKind = this.lastPose;
          this.rewind = true;
          this.garyPoke = 1;
          this.antics.line = 'yesterday again!!';
        },
      },
    );
  }

  private applyGaryRestPose() {
    const gary = this.gary;
    gary.body.rotation.y = 1.22;
    gary.hipL.rotation.x = 0.33;
    gary.hipR.rotation.x = -0.32;
    gary.head.add(this.lockerSmile);
    this.setGaryExpression();
    gary.mouth.scale.y = 0.94;
    gary.pupilL.position.y += 0.016;
    gary.pupilR.position.y += 0.016;
  }

  private setGaryExpression() {
    this.lockerSmile.visible = this.wardrobePreviewActive;
    this.gary.mouth.visible = this.gary.teeth.visible = !this.wardrobePreviewActive;
  }

  setSkin(skinId: GarySkinId, celebrate = false, pennant?: number) {
    if (skinId === this.skinId && pennant === this.pennant) return;
    if (this.antics.stolen) this.antics.returnHat();
    this.borrowedHat.clear();
    this.pennant = pennant;
    if (this.antics.trick !== 'mismatch') this.antics.trick = null;
    this.antics.hatBackwards = false;
    this.stage.remove(this.gary.root);
    this.gary = makeGary(skinId, pennant);
    this.skinId = skinId;
    this.gary.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
    });
    this.applyGaryRestPose();
    this.stage.add(this.gary.root);
    if (celebrate && !this.reducedMotion) {
      this.garyPokeKind = 'spin';
      this.garyPoke = 0.65;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    if (reducedMotion && !this.reducedMotion) {
      this.antics.switchMenu();
      this.antics.returnHat();
      this.sunCover = 0;
    }
    this.reducedMotion = reducedMotion;
  }

  /** Frames Gary in the open right half while the title Wardrobe clipboard is docked left. */
  setShowcase(yaw: number, tint: string) {
    if (yaw !== this.previewYaw && this.wardrobePreviewActive && !this.reducedMotion) this.antics.turn(yaw - this.previewYaw);
    this.previewYaw = yaw;
    this.lightRing.color.set(tint);
    this.backdropTint.color.set(tint).lerp(new THREE.Color(0xfff8eb), 0.48);
  }

  setWardrobePreview(active: boolean) {
    if (this.wardrobePreviewActive !== active) {
      this.antics.switchMenu();
      this.garyPoke = this.sunPoke = this.sunCover = 0;
    }
    this.showroom.visible = active;
    this.releaseCloud();
    this.tent.visible = this.camp.visible = this.friend.root.visible = !active;
    if (!active) this.previewYaw = 0;
    this.wardrobePreviewActive = active;
    this.setGaryExpression();
  }
  /** Enthusiastic Locker celebration reaction + pooled sparkle burst around Gary's head. */
  celebrateLocker(kind: 'equip' | 'buy'): { screenX: number; screenY: number } {
    if (this.reducedMotion) {
      this.lockerNod = 1;
    } else {
      this.garyPokeKind = kind === 'buy' ? 'spin' : 'beanie';
      this.garyPoke = kind === 'buy' ? 1 : 0.85;
      const palette = this.locker.powerFxId === 'classic'
        ? [0xffe36a, 0xffc532, 0xfff6c2]
        : getPowerFxRecipe(this.locker.powerFxId).sparkles;
      const colors = this.wardrobePreviewActive ? [this.lightRing.color.getHex(), ...palette] : palette;
      this.locker.emitStageSparkles(kind === 'buy' ? 10 : 8, colors, {
        x: this.gary.root.position.x, y: 1.25 * this.gary.root.scale.y,
      });
    }
    return this.garyBubbleAnchor();
  }

  /** Cycles Gary's expressive pose reactions on demand (Pose! button or clicking Gary). */
  poseGary(): { screenX: number; screenY: number } {
    if (this.reducedMotion) {
      this.lockerNod = 1;
    } else {
      this.antics.trick = null;
      this.rewind = false;
      this.antics.pose();
      if (this.antics.flex) {
        this.garyPoke = 0;
        return this.garyBubbleAnchor();
      }
      if (this.pennant !== undefined) {
        this.garyPoke = 0;
        this.antics.play('set', 'the whole outfit!!');
        this.locker.emitStageSparkles(12, [this.pennant, 0xffefae]);
        return this.garyBubbleAnchor();
      }
      const reaction = GARY_POKE_KINDS[this.garyPokeIndex];
      this.garyPokeIndex = (this.garyPokeIndex + 1) % GARY_POKE_KINDS.length;
      this.lastPose = this.garyPokeKind = reaction;
      this.garyPoke = 1;
    }
    return this.garyBubbleAnchor();
  }
  /** Unified Locker preview entry point for every cosmetic slot. */
  previewCosmetic(
    preview: CosmeticPreviewPayload & { active?: boolean; triggerAnim?: boolean; pennant?: number },
  ): void {
    this.locker.previewCosmetic(preview);
  }

  /** Applies a Divine FX theme to the Gust stage and optionally fires themed wind ribbons + sparkles. */
  previewPowerFx(id: PowerFxId, fireDemo = false) {
    this.locker.previewPowerFx(id, fireDemo);
  }

  /** Displays a cached 3D Earth mini-pillar on the left stage shelf, or hides it when null. */
  previewEarthSkin(id: EarthSkinId | null, triggerAnim = false) {
    this.locker.previewEarthSkin(id, triggerAnim);
  }

  /** Displays a cached 3D god Sky Boulder on the left stage shelf, or hides it when null. */
  previewBoulderSkin(id: BoulderSkinId | null, triggerAnim = false) {
    this.locker.previewBoulderSkin(id, triggerAnim);
  }

  /** Displays a cached 3D Nimbus pad hovering beside Gary, or hides it when null. */
  previewNimbusSkin(id: NimbusSkinId | null, triggerAnim = false) {
    this.locker.previewNimbusSkin(id, triggerAnim);
  }

  previewChronoSkin(id: ChronoSkinId | null, triggerAnim = false) {
    this.locker.previewChronoSkin(id, triggerAnim);
  }

  /** Displays a live 3D Halo Tether anchor + shimmering beam arcing toward Gary, or hides it when null. */
  previewTetherSkin(id: TetherSkinId | null, triggerAnim = false) {
    this.locker.previewTetherSkin(id, triggerAnim);
  }

  /** Re-triggers the live 3D Halo Tether preview animation, orbited sparkles and stage sparkle burst. */
  testTetherSkin(id: TetherSkinId) {
    this.locker.testTetherSkin(id);
  }

  /** Displays a cached 3D Shrine Monument beside Gary on the Title stage, or hides it when null. */
  previewShrine(id: ShrineMonumentId | null) {
    this.locker.previewShrine(id);
  }

  /** Softly warms/boosts the celestial halo behind Gary when previewing prestige Trophy unlocks. */
  setPrestigeHighlight(active: boolean) {
    this.locker.setPrestigeHighlight(active);
  }

  /** Free every GPU resource owned by the title diorama (called when gameplay starts). */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.desk?.dispose();
    this.locker.dispose(() => this.diorama.disposeGpuResources());
    this.ownedMaterials.clear();
    this.ownedTextures.clear();
    this.retainedGeometries.clear();
    this.ribbons.length = 0;
    this.scene.clear();
  }

  /** Aims Gary's and the marmot's gaze at normalized device coordinates in [-1, 1] (y up). */
  setPointer(nx: number, ny: number) {
    if (!this.wardrobePreviewActive && !this.reducedMotion) {
      const head = this.gary.head.localToWorld(scratchCursor.set(0, 0.2, 0)).project(this.camera);
      this.antics.orbit((nx - head.x) * this.camera.right, (ny - head.y) * this.camera.top);
    }
    this.targetPointerX = Math.max(-1, Math.min(1, nx));
    this.targetPointerY = Math.max(-1, Math.min(1, ny));
    this.pointerActive = true;
  }

  /** Lets the gaze drift back to rest when the pointer leaves, or snaps immediately for reduced motion. */
  resetPointer(immediate = false) {
    this.pointerActive = false;
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    if (immediate) {
      this.headAim.set(0, 0);
      this.pointerX = 0;
      this.pointerY = 0;
      this.gazeX = 0;
      this.gazeY = 0;
      this.gazeWeight = 0;
      this.marmotGazeX = 0;
      this.marmotGazeY = 0;
      this.marmotGazeWeight = 0;
      this.sparkle.visible = false;
    }
  }

  /** Unprojects viewport NDC onto the world plane at `z` (used by the cursor sparkle and wind ribbons). */
  private worldAtNdc(nx: number, ny: number, z: number, out: THREE.Vector3) {
    const camera = this.camera;
    camera.updateMatrixWorld();
    out.set(nx, ny, 0.5).unproject(camera);
    camera.getWorldDirection(scratchDirection);
    if (Math.abs(scratchDirection.z) > 1e-6) {
      out.addScaledVector(scratchDirection, (z - out.z) / scratchDirection.z);
    }
    return out;
  }

  takeQuip() {
    const line = this.antics.line;
    if (!line) return;
    this.antics.line = '';
    return { line, ...this.garyBubbleAnchor() };
  }

  private garyBubbleAnchor() {
    const camera = this.camera;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.gary.root.updateWorldMatrix(true, false);
    const point = new THREE.Vector3(0, 0.7, 0).applyMatrix4(this.gary.root.matrixWorld);
    const ndc = point.project(camera);
    return {
      screenX: Math.min(1, Math.max(0, ndc.x * 0.5 + 0.5)),
      screenY: Math.min(1, Math.max(0, 1 - (ndc.y * 0.5 + 0.5) - 0.14)),
    };
  }

  beginCloudDrag(x: number, y: number) {
    if (this.wardrobePreviewActive || this.reducedMotion) return false;
    this.movingCloud = this.clouds.find(cloud => {
      const point = cloud.getWorldPosition(scratchCursor).project(this.camera);
      return Math.abs(point.x - x) < 0.15 && Math.abs(point.y - y) < 0.09;
    }) ?? null;
    return !!this.movingCloud;
  }

  moveCloud(x: number, y: number) {
    if (!this.movingCloud) return;
    this.movingCloud.position.set(x * this.camera.right / this.sky.scale.x, y * 2.5, this.movingCloud.position.z);
    if (Math.hypot(x - 0.74, y - 0.736) < 0.16 && this.antics.trick !== 'eclipse')
      this.antics.play('eclipse', 'i broke daytime', 5);
  }

  releaseCloud() {
    this.movingCloud = null;
  }

  private nearPart(part: THREE.Object3D, x: number, y: number, radius: number, localY = 0, localZ = 0) {
    const point = part.localToWorld(scratchHand.set(0, localY, localZ)).project(this.camera);
    return Math.hypot((x - point.x) * this.camera.right, (y - point.y) * this.camera.top) < radius;
  }

  canGrabPack(x: number, y: number) {
    return !this.wardrobePreviewActive && !this.reducedMotion && !this.antics.trick &&
      this.nearPart(this.gary.pack, x, y, 0.26, 0.12);
  }

  pullPack(dx: number, dy: number) {
    if (!this.dragTarget) this.dragTarget = new THREE.Vector2();
    this.garyPoke = 0;
    this.antics.wake();
    this.antics.trick = null;
    this.dragTarget.set(THREE.MathUtils.clamp(dx * this.camera.right, -0.32, 0.32),
      THREE.MathUtils.clamp(dy * this.camera.top, -0.05, 0.43));
  }

  releasePack(immediate = false) {
    this.dragTarget = null;
    if (immediate) this.dragOffset.set(0, 0);
  }

  /** Precise taps get a local reaction. Tapping Gary's centre still cycles the classic reactions. */
  poke(
    ndcX: number,
    ndcY: number,
  ): { target: TitlePokeTarget; screenX: number; screenY: number; garyReaction?: GaryPokeKind; quiet?: boolean } | null {
    const camera = this.camera;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const anchor = (root: THREE.Object3D, lift: number) => {
      const point = root.getWorldPosition(new THREE.Vector3());
      point.y += lift;
      return point.project(camera);
    };
    if (this.wardrobePreviewActive && !this.reducedMotion) {
      const zones = [
        ['hat', this.gary.hat, 0.14, 0.42],
        ['boot', this.gary.bootL, 0, 0.24],
        ['boot', this.gary.bootR, 0, 0.24],
        ['belly', this.gary.torso, 0.21, 0.39],
      ] as const;
      for (const [zone, part, lift, radius] of zones) {
        const point = anchor(part, lift * this.stage.scale.x);
        const distance = Math.hypot((point.x - ndcX) * this.camera.right, (point.y - ndcY) * this.camera.top);
        if (distance > radius * this.stage.scale.x || (zone === 'hat' && this.antics.stolen)) continue;
        this.garyPoke = 0;
        this.antics.lockerTap(zone);
        if (!this.antics.trick) this.lockerNod = 1;
        return { target: 'gary', ...this.garyBubbleAnchor() };
      }
    }
    const centre = anchor(this.gary.root, 0.7);
    const centreTap = Math.hypot((centre.x - ndcX) * camera.right, (centre.y - ndcY) * camera.top) < 0.09;
    if (!this.wardrobePreviewActive && !this.reducedMotion && !centreTap) {
      const g = this.gary;
      const zone = !this.antics.stolen && this.nearPart(g.hat, ndcX, ndcY, 0.23, 0.17) ? 'hat'
        : this.nearPart(g.head, ndcX, ndcY, 0.15, 0.12, 0.24) ? 'nose'
          : this.nearPart(g.bootL, ndcX, ndcY, 0.19) || this.nearPart(g.bootR, ndcX, ndcY, 0.19) ? 'boot'
            : this.canGrabPack(ndcX, ndcY) ? 'pack' : null;
      if (zone) {
        this.garyPoke = 0;
        this.antics.landmark('G');
        this.antics.tapGary(zone);
        return { target: 'gary', ...this.garyBubbleAnchor(), quiet: true };
      }
    }
    const anchors = [
      { target: 'gary' as const, point: centre },
      { target: 'marmot' as const, point: anchor(this.friend.root, 0.45) },
      ...(this.antics.stolen ? [{ target: 'marmot' as const, point: anchor(this.borrowedHat, 0.06) }] : []),
      { target: 'sun' as const, point: anchor(this.sun, 0) },
    ].filter(({ target }) => target !== 'marmot' || this.friend.root.visible)
      .map(({ target, point }) => ({ target, ndcX: point.x, ndcY: point.y }));
    const target = pickTitlePokeTarget(anchors, ndcX, ndcY);
    if (!target) return null;
    if (!this.wardrobePreviewActive && !this.reducedMotion && target !== 'sun')
      this.antics.landmark(target === 'gary' ? 'G' : 'M');
    const match = anchors.find((entry) => entry.target === target)!;
    let garyReaction: GaryPokeKind | undefined;
    if (target === 'gary') {
      this.rewind = false;
      garyReaction = GARY_POKE_KINDS[this.garyPokeIndex];
      this.garyPokeIndex = (this.garyPokeIndex + 1) % GARY_POKE_KINDS.length;
      this.garyPokeKind = garyReaction;
      this.garyPoke = 1;
    } else if (target === 'marmot') {
      this.marmotPoke = 1;
      if (this.antics.stolen) {
        this.antics.returnHat();
        this.antics.line = 'my hat came home!!';
      }
    } else {
      this.sunPoke = 1;
      if (!this.wardrobePreviewActive && !this.reducedMotion) this.antics.sun();
    }
    const screenX = Math.min(1, Math.max(0, match.ndcX * 0.5 + 0.5));
    const screenY = Math.min(1, Math.max(0, 1 - (match.ndcY * 0.5 + 0.5) - 0.14));
    return garyReaction ? { target, screenX, screenY, garyReaction } : { target, screenX, screenY };
  }

  /** Drag-to-gust: bends the camp and characters, drifts the clouds and spawns wind ribbons from the drag start. */
  gust(ndcX: number, ndcY: number, dirX: number, dirY: number, strength: number): { screenX: number; screenY: number } {
    const push = Math.max(0.25, Math.min(1, strength));
    const length = Math.hypot(dirX, dirY);
    const ux = length > 1e-6 ? dirX / length : 1;
    const uy = length > 1e-6 ? dirY / length : 0;
    this.windX = Math.max(-WIND_LIMIT, Math.min(WIND_LIMIT, this.windX + ux * push));
    this.windY = Math.max(-WIND_LIMIT, Math.min(WIND_LIMIT, this.windY + uy * push));

    if (!this.wardrobePreviewActive && !this.reducedMotion && push >= 0.35) {
      this.antics.gust(uy);
      if (this.antics.trick === 'fly' && this.antics.stolen) this.antics.returnHat();
    }
    const start = this.worldAtNdc(ndcX, ndcY, 1.4, new THREE.Vector3());
    if (!this.reducedMotion && !this.wardrobePreviewActive && !this.antics.stolen && ux > 0.55 && strength > 0.28) {
      const head = this.gary.head.getWorldPosition(new THREE.Vector3()).project(this.camera);
      if (Math.abs(ndcX - head.x) < 0.17 && Math.abs(ndcY - head.y) < 0.26) this.antics.steal();
    }
    const baseAngle = Math.atan2(uy, ux);
    const perpX = -uy,
      perpY = ux;
    const streakColors = this.locker.powerFxId === 'classic' ? [0xffffff] : getPowerFxRecipe(this.locker.powerFxId).gustStreaks;
    for (let i = 0; i < 4; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: streakColors[i % streakColors.length],
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMaterials.add(material);
      const mesh = new THREE.Mesh(WIND_RIBBON_GEO, material);
      const spread = (i - 1.5) * 0.11;
      const along = (i % 2 ? 1 : -1) * 0.08;
      mesh.position.copy(start);
      mesh.position.x += perpX * spread + ux * along;
      mesh.position.y += perpY * spread + uy * along;
      mesh.position.z += i % 2 ? 0.04 : -0.04;
      mesh.rotation.z = baseAngle + (i - 1.5) * 0.13;
      mesh.scale.setScalar((0.3 + 0.16 * push) * (0.9 + i * 0.05));
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      const speed = (2.8 + i * 0.35) * (0.75 + push * 0.55);
      const fan = (i - 1.5) * 0.26;
      const cos = Math.cos(fan),
        sin = Math.sin(fan);
      this.ribbons.push({
        mesh,
        vx: (ux * cos - uy * sin) * speed,
        vy: (ux * sin + uy * cos) * speed,
        life: 0,
        maxLife: 0.6,
        spin: (i % 2 ? 1 : -1) * 0.9,
      });
    }
    return this.garyBubbleAnchor();
  }

  render(renderer: THREE.WebGLRenderer, dt: number, idleDt = dt, active = true) {
    if (this.disposed) return;
    const { camera, sky, stage, sun, gary: g, friend: f, tent } = this;
    const canvas = renderer.domElement;
    const aspect = canvas.width / canvas.height;
    const h = Math.max(5, 7.45 / aspect),
      w = h * aspect;
    const a = this.antics;
    if (!this.reducedMotion) a.tick(idleDt, this.wardrobePreviewActive, this.previewYaw, this.skinId === 'tourist');
    const ease = THREE.MathUtils.smoothstep;
    this.time += dt;
    const t = this.time;
    const arrival = this.desk?.draw(w,h,t,idleDt,this.reducedMotion,this.wardrobePreviewActive) ?? 3;
    const inCamp = active && !this.reducedMotion && !this.wardrobePreviewActive && arrival >= 3;
    const dragEase = 1 - Math.exp(-dt * (this.dragTarget ? 15 : 8));
    this.dragOffset.x += ((this.dragTarget?.x ?? 0) - this.dragOffset.x) * dragEase;
    this.dragOffset.y += ((this.dragTarget?.y ?? 0) - this.dragOffset.y) * dragEase;
    const dragging = Boolean(this.dragTarget) || this.dragOffset.lengthSq() > 0.0001;
    const stageFree = inCamp && !dragging && !this.movingCloud && !this.garyPoke && !this.marmotPoke &&
      !this.sunPoke && !a.sunTaps && !a.recruits && !a.reading && !a.stolen && !this.windX && !this.windY;
    const nearSpark = inCamp && this.pointerActive &&
      this.nearPart(g.torso, this.targetPointerX, this.targetPointerY, 0.56, 0.29, 0.24);
    if (inCamp) a.watchSpark(idleDt, nearSpark, stageFree);
    a.updateIdleStory(dt, stageFree && !a.trick && !nearSpark, Boolean(this.desk?.play));
    const trick = a.trick;
    const p = a.progress;
    const env = ease(p, 0, 0.2) * (1 - ease(p, 0.8, 1));
    const eclipse = trick === 'eclipse' ? env : 0;

    if (dt > 0) {
      // Gary follows the cursor; the marmot copies his gaze half a beat later.
      const gazeEase = 1 - Math.exp(-dt * 7);
      this.pointerX += (this.targetPointerX - this.pointerX) * gazeEase;
      this.pointerY += (this.targetPointerY - this.pointerY) * gazeEase;
      this.gazeX = this.pointerX;
      this.gazeY = this.pointerY;
      this.gazeWeight += ((this.pointerActive ? 1 : 0) - this.gazeWeight) * gazeEase;
      const marmotEase = 1 - Math.exp(-dt * 3.5);
      this.marmotGazeX += (this.gazeX - this.marmotGazeX) * marmotEase;
      this.marmotGazeY += (this.gazeY - this.marmotGazeY) * marmotEase;
      this.marmotGazeWeight += (this.gazeWeight - this.marmotGazeWeight) * marmotEase;

      this.garyPoke = Math.max(0, this.garyPoke - dt / GARY_POKE_SECONDS);
      if (!this.garyPoke) this.rewind = false;
      this.lockerNod = Math.max(0, this.lockerNod - dt / LOCKER_NOD_SECONDS);
      const pokeDecay = dt / POKE_SECONDS;
      this.marmotPoke = Math.max(0, this.marmotPoke - pokeDecay);
      this.sunPoke = Math.max(0, this.sunPoke - pokeDecay);

      const windDecay = Math.exp(-dt * WIND_DECAY);
      this.windX *= windDecay;
      this.windY *= windDecay;
      this.cloudOffset += this.windX * dt * 0.55;
      const wrap = CLOUD_DRIFT_LIMIT * 2;
      this.cloudOffset =
        ((((this.cloudOffset + CLOUD_DRIFT_LIMIT) % wrap) + wrap) % wrap) - CLOUD_DRIFT_LIMIT;
      if (Math.hypot(this.windX, this.windY) < WIND_ACTIVE) {
        this.windX = 0;
        this.windY = 0;
      }

      for (let i = this.ribbons.length - 1; i >= 0; i--) {
        const ribbon = this.ribbons[i];
        ribbon.life += dt;
        if (ribbon.life >= ribbon.maxLife) {
          this.scene.remove(ribbon.mesh);
          const material = ribbon.mesh.material as THREE.Material;
          material.dispose();
          this.ownedMaterials.delete(material);
          this.ribbons.splice(i, 1);
          continue;
        }
        ribbon.mesh.position.x += ribbon.vx * dt;
        ribbon.mesh.position.y += ribbon.vy * dt;
        ribbon.mesh.rotation.z += ribbon.spin * dt;
        (ribbon.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - ribbon.life / ribbon.maxLife);
      }
    }

    camera.left = -w / 2;
    camera.right = w / 2;
    camera.top = h / 2;
    camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.scale.set(h / 5, h / 5, 1);
    this.backdrop.scale.set(5 * aspect, 5, 1);
    const turn = this.wardrobePreviewActive ? this.previewYaw : 0;
    if (this.wardrobePreviewActive) {
      const stacked = aspect <= 1;
      const scale = stacked ? 0.077 * h : Math.min(1.12, w * 0.112);
      stage.scale.setScalar(scale);
      stage.position.set(stacked ? 0.22 * scale : w * 0.28 + 0.18 * scale,
        1.29 + h * (stacked ? 0.357 : 0.055) - 1.19 * scale, 0);
    } else {
      stage.scale.setScalar(1);
      stage.position.set(w * 0.155 + 0.022 * Math.sin(t * 0.65), (this.desk ? .245 : 0) - (h - 5) * 0.2, 0);
    }

    // Update Locker stage preview props (Earth mini-pillar, Sky Boulder, Nimbus pad, Prestige glow).
    const shelfInUse = this.locker.update(dt, t, turn);
    sun.position.set(5 * aspect * 0.37, 1.84, -31);
    const sunP = this.sunPoke > 0 ? 1 - this.sunPoke : 0;
    sun.scale.setScalar(1 + Math.sin(sunP * Math.PI) * 0.16);
    sun.rotation.z = t * 0.05 + sunP * sunP * (3 - 2 * sunP) * Math.PI * 2;
    const sunCuriosity = trick === 'catchSpark' ? env : 0;
    this.sunFace.visible = a.sunTaps > 0 || sunCuriosity > 0.18;
    this.sunFace.rotation.z = -sun.rotation.z;
    this.sunFace.position.x = -0.035 * sunCuriosity;
    this.brows.visible = a.sunTaps >= 3 && a.sunTaps < 5;
    this.shades.visible = a.sunTaps >= 5;
    this.sunCover = THREE.MathUtils.damp(this.sunCover, a.sunTaps >= 10 ? 1 : 0, 4, dt);
    sun.scale.multiplyScalar(1 - ease(this.sunCover, 0.83, 1) * 0.99);
    this.peak.position.set(5 * aspect * 0.37, 1.46, -37);
    this.peak.scale.set(4.4, 4.85, 3);
    this.clouds.forEach((cloud, i) => {
      if (cloud === this.movingCloud) return;
      cloud.position.y = [1.84, 1.46, -0.55, -1.72, -0.9][i];
      cloud.position.x =
        5 * aspect * [-0.01, -0.46, 0.46, 0.39, -0.29][i] +
        0.48 * Math.sin(t * 0.14 + i) +
        this.cloudOffset;
      if (i === 0) cloud.position.x = THREE.MathUtils.lerp(cloud.position.x, sun.position.x, Math.max(this.sunCover, eclipse));
    });

    // Cursor sparkle: unprojected from the smoothed pointer onto a near world plane.
    this.worldAtNdc(this.pointerX, this.pointerY, 1.6, scratchCursor);
    this.sparkle.visible = this.gazeWeight > 0.02;
    this.sparkle.position.copy(scratchCursor);
    const twinkle = 0.92 + 0.08 * Math.sin(t * 9);
    this.sparkle.scale.setScalar(Math.max(0.0001, this.gazeWeight * twinkle));
    this.sparkleStar.rotation.z = t * 0.9;
    this.sparkleHalo.scale.setScalar(1 + 0.12 * Math.sin(t * 6));

    const windMag = Math.hypot(this.windX, this.windY);
    const gustActive = windMag > WIND_ACTIVE;
    if (gustActive) {
      tent.rotation.z = -this.windX * 0.14;
      tent.scale.y = 0.5 * (1 - 0.07 * Math.min(1, Math.abs(this.windX)));
    } else {
      tent.rotation.z = 0;
      tent.scale.y = 0.5;
    }

    // Leave long gaps between the larger movements. Small breaths and blinks carry the rest.
    const beat = t % 23;
    const pulse = (center: number, width: number) => Math.exp(-(((beat - center) / width) ** 2));
    const ambient = stageFree && !trick && !a.story && !a.callback ? 1 - ease(a.idle, 61, 115) : 0;
    const stretch = 0.48 * ambient * pulse(11, 1.1);
    const wobble = 0.42 * ambient * pulse(12.5, 0.6) * Math.sin(beat * 9);
    const glance = 0.38 * ambient * pulse(14, 1);
    const copy = 0.45 * ambient * pulse(14.5, 1);
    const blink = 1 - 0.96 * (pulse(2.2, 0.076) + pulse(6.7, 0.08) + pulse(9.2, 0.08) +
      pulse(9.45, 0.075) + pulse(16.1, 0.089) + pulse(21.2, 0.08));

    const garyPokeActive = this.garyPoke > 0 && !trick;
    const marmotPokeActive = this.marmotPoke > 0;
    const marmotP = marmotPokeActive ? 1 - this.marmotPoke : 0;
    const marmotEnvelope = marmotPokeActive ? Math.sin(marmotP * Math.PI) : 0;
    const dressing = this.wardrobePreviewActive;
    const garyTracking = dressing || garyPokeActive || gustActive || trick || a.story || a.callback || dragging ? 0 : this.gazeWeight;
    const marmotTracking = marmotPokeActive || garyPokeActive || gustActive ? 0 : this.marmotGazeWeight;

    // Cursor angle relative to Gary's head, plus the marmot's delayed copy of it.
    let garyAimX = 0,
      garyAimY = 0;
    if (garyTracking > 1e-4) {
      const dx = scratchCursor.x - stage.position.x;
      const dy = scratchCursor.y - (stage.position.y + 0.363 + 0.035 * stretch + 1.15);
      const length = Math.hypot(dx, dy);
      if (length > 1e-4) {
        const angle = Math.atan2(dy, dx);
        garyAimX = Math.cos(angle);
        garyAimY = Math.sin(angle);
      } else {
        garyAimX = 0.25;
        garyAimY = 1;
      }
    }
    let marmotAimX = 0,
      marmotAimY = 0;
    if (marmotTracking > 1e-4) {
      this.worldAtNdc(this.marmotGazeX, this.marmotGazeY, 1.6, scratchMarmotCursor);
      const hop = marmotPokeActive ? Math.abs(Math.sin(marmotP * Math.PI * 2)) * 0.12 : 0;
      const dx = scratchMarmotCursor.x - (stage.position.x + 1);
      const dy = scratchMarmotCursor.y - (stage.position.y + hop + 0.61);
      const length = Math.hypot(dx, dy);
      if (length > 1e-4) {
        const angle = Math.atan2(dy, dx);
        marmotAimX = Math.cos(angle);
        marmotAimY = Math.sin(angle);
      } else {
        marmotAimX = 0.25;
        marmotAimY = 1;
      }
    }

    let rootX = 0;
    let rootY = 0.363 + 0.035 * stretch + 0.006 * ambient * Math.sin(t * 2.7);
    let bodyX = 0;
    let bodyY = 1.22;
    let torsoX = 0.37 + 0.1 * stretch + 0.14 * wobble - 0.24 * glance;
    let torsoZ = 0;
    let headX = -1.04 + 0.05 * Math.sin(t * 2) + 1.29 * glance;
    let headY = -0.36 + 0.26 * glance;
    let headZ = 0;
    let hatY = GARY_HAT_REST_Y;
    let hatX = wobble * 0.25 + 0.021 * ambient * Math.sin(t * 2.7 - 0.55);
    let hatZ = 0;
    let shoulderLX = -2.33 - 0.2 * stretch + 1.56 * glance;
    let shoulderRX = -2.69 - 0.16 * stretch + 1.7 * glance;
    let shoulderLZ = 0.13;
    let shoulderRZ = 0.31;
    let elbowLX = -0.1;
    let elbowRX = -0.13;
    let hipLX = 0.33;
    let hipRX = -0.32;
    let eyeX = 1;
    let eyeY = blink;
    let marmotAlarm = 0;

    // Start the Locker from a planted stance so reactions and turns layer over it.
    if (dressing) {
      const breath = this.reducedMotion ? 0 : Math.sin(t * 2.2);
      rootY = 0.385;
      bodyY = 0.32 + this.previewYaw;
      torsoX = 0.045 + 0.016 * breath;
      torsoZ = -0.025;
      headX = 0.055 - 0.028 * breath;
      headY = -0.16;
      headZ = 0.05;
      hatX = 0;
      shoulderLX = 0.04 + 0.025 * breath;
      shoulderRX = -0.05 - 0.025 * breath;
      shoulderLZ = -0.23;
      shoulderRZ = 0.22;
      elbowLX = -0.27;
      elbowRX = -0.2;
      hipLX = 0.08;
      hipRX = -0.08;
    }

    const headEase = 1 - Math.exp(-dt * 9);
    this.headAim.x += (garyAimX * garyTracking - this.headAim.x) * headEase;
    this.headAim.y += (garyAimY * garyTracking - this.headAim.y) * headEase;
    if (garyTracking > 0) {
      const weight = garyTracking;
      headX += -0.62 * this.headAim.y;
      headY += this.headAim.x * (this.headAim.x < 0 ? 1.35 : 0.55);
      torsoX += (0.1 * garyAimY + 0.1 * garyAimX + 0.08 * Math.max(0, garyAimX)) * weight;
      shoulderLX += (-0.34 * garyAimY + 0.12 * garyAimX) * weight;
      shoulderRX += (-0.34 * garyAimY + 0.12 * garyAimX) * weight;
      shoulderLZ += (0.3 * garyAimX - 0.12) * weight;
      shoulderRZ += (0.3 * garyAimX + 0.12) * weight;
      elbowLX += -0.12 * garyAimY * weight;
      elbowRX += -0.12 * garyAimY * weight;
    }

    if (garyPokeActive) {
      const p = this.rewind ? this.garyPoke : Math.max(0, Math.min(1, 1 - this.garyPoke));
      if (this.garyPokeKind === 'beanie') {
        const arcEnd = 0.72;
        if (p < arcEnd) {
          const u = p / arcEnd;
          const air = Math.sin(u * Math.PI);
          hatY += air * (this.wardrobePreviewActive ? 0.39 : 0.62);
          rootY += air * 0.16;
          hatZ += u * Math.PI * 4;
          hatX += Math.sin(u * Math.PI * 2) * 0.5;
          headX += -0.62 * air;
          const wave = Math.sin(u * Math.PI * 9);
          const waveZ = Math.sin(u * Math.PI * 7);
          shoulderLX += wave * 0.55 * air;
          shoulderRX += -wave * 0.55 * air;
          shoulderLZ += waveZ * 0.4 * air - 0.12 * air;
          shoulderRZ += -waveZ * 0.4 * air + 0.12 * air;
          elbowLX += wave * 0.28 * air;
          elbowRX += -wave * 0.28 * air;
          eyeX += 0.2 * air;
          eyeY += 0.3 * air;
        } else {
          const settle = (p - arcEnd) / (1 - arcEnd);
          const fade = 1 - settle;
          const land = Math.sin(settle * Math.PI);
          hatZ += 0.24 * Math.sin(settle * Math.PI * 3) * fade;
          hatX += 0.1 * Math.sin(settle * Math.PI * 2) * fade;
          headX += 0.14 * Math.sin(settle * Math.PI * 2) * fade;
          eyeX += 0.2 * land;
          eyeY += 0.3 * land;
        }
      } else if (this.garyPokeKind === 'teeter') {
        const out = Math.sin(Math.PI * Math.min(1, p / 0.8));
        const phase = p * Math.PI * 10;
        rootX += 0.24 * out;
        torsoX += 0.55 * out + Math.sin(phase * 0.5) * 0.08 * out;
        torsoZ += Math.sin(phase * 0.6) * 0.1 * out;
        bodyX += 0.14 * out;
        headX += -0.35 * out + Math.sin(phase) * 0.08 * out;
        headY += Math.sin(phase * 0.5) * 0.15 * out;
        headZ += Math.sin(phase) * 0.12 * out;
        hipLX += 0.98 * out;
        hipRX += -0.08 * out;
        shoulderLX += Math.sin(phase) * 1.15 * out;
        shoulderRX += Math.sin(phase + Math.PI) * 1.15 * out;
        shoulderLZ += Math.cos(phase) * 0.6 * out;
        shoulderRZ += Math.cos(phase + Math.PI) * 0.6 * out;
        elbowLX += Math.sin(phase + Math.PI / 2) * 0.35 * out;
        elbowRX += Math.sin(phase + Math.PI * 1.5) * 0.35 * out;
        eyeX += 0.18 * out;
        eyeY += 0.25 * out;
        marmotAlarm = out;
      } else {
        const spinEnv = Math.sin(p * Math.PI);
        let angle = 0;
        if (p < 0.45) {
          const q = p / 0.45;
          angle = Math.PI * q * q * (3 - 2 * q);
        } else if (p < 0.6) {
          const q = (p - 0.45) / 0.15;
          angle = Math.PI + Math.sin(q * Math.PI * 2) * 0.14;
          headY += Math.sin(q * Math.PI * 2) * 0.45 * spinEnv;
        } else {
          const q = (p - 0.6) / 0.4;
          angle = Math.PI + Math.PI * q * q * (3 - 2 * q);
        }
        bodyY += angle;
        headZ += Math.sin(p * Math.PI * 8) * 0.2 * spinEnv;
        torsoZ += Math.sin(p * Math.PI * 6 + 0.7) * 0.08 * spinEnv;
        shoulderLZ += -0.55 * spinEnv;
        shoulderRZ += 0.55 * spinEnv;
        shoulderLX += 0.16 * spinEnv;
        shoulderRX += 0.16 * spinEnv;
        elbowLX += -0.2 * spinEnv;
        elbowRX += -0.2 * spinEnv;
        rootY += 0.02 * spinEnv;
      }
    }

    if (this.lockerNod > 0) {
      headX += Math.sin((1 - this.lockerNod) * Math.PI) * 0.22;
    }

    if (gustActive) {
      torsoX += this.windX * 0.16 + this.windY * 0.04;
      hatZ += -this.windX * 0.32;
      shoulderLZ += this.windX * 0.38;
      shoulderRZ += this.windX * 0.38;
      shoulderLX += this.windX * 0.18;
      shoulderRX += this.windX * 0.18;
      if (!garyPokeActive && this.windX > 0.6) {
        const flail = Math.sin(t * 18) * 0.38;
        shoulderLX += flail;
        shoulderRX -= flail;
        shoulderLZ += flail * 0.6;
        shoulderRZ += flail * 0.6;
        torsoX += Math.sin(t * 9) * 0.04;
      }
    }

    const sit = dressing ? 0 : ease(a.idle, 60, 61);
    const asleep = dressing ? 0 : ease(a.idle, 120, 121);
    const flex = ease(a.flex, 0, 0.4) * ease(2.2 - a.flex, 0, 0.3);
    const dizzy = ease(a.dizzy, 0, 0.6);
    if (dressing) {
      const peek = ease(a.backwards, 1.3, 2.2);
      headY -= peek * 1.48;
      bodyY -= peek * 0.69;
      headZ += 0.18 * peek;
      const shake = Math.sin(t * 32) * 0.065;
      shoulderLZ -= flex * (1.53 + shake);
      shoulderRZ += flex * (1.53 - shake);
      headX -= 0.25 * flex;
      rootX += 0.18 * dizzy * Math.sin(t * 6);
      torsoZ += 0.32 * dizzy * Math.sin(t * 6 + 1);
      headZ += 0.27 * dizzy * Math.cos(t * 8);
      shoulderLZ -= dizzy;
      shoulderRZ += dizzy;
    } else {
      const scratch = ambient * (ease(a.idle, 15, 15.4) - ease(a.idle, 17, 17.4));
      const read = ease(a.reading, 0, 0.45);
      const lookUp = ease(a.reading, 1.9, 2.35);
      const lower = Math.max(sit, read, this.sunCover, a.stolen ? 1 : 0, scratch);
      const relax = (angle: number, target = 0) => THREE.MathUtils.lerp(angle, target, lower);
      const stare = a.stolen ? 1 - Math.max(read, sit, scratch, this.sunCover) : 0;
      bodyY = relax(bodyY, 0.18 + 0.86 * stare);
      torsoX = relax(torsoX, 0.04);
      headX = relax(headX, 0.1 - lookUp * 0.7 + asleep * 0.41 + 0.5 * stare);
      headY = relax(headY, -0.18 - lookUp * 0.94);
      shoulderLX = relax(shoulderLX, -0.3 - scratch * 2.2);
      shoulderRX = relax(shoulderRX, -0.3);
      shoulderLZ = relax(shoulderLZ, -0.19 + scratch * 0.16 * Math.sin(t * 13));
      shoulderRZ = relax(shoulderRZ, 0.19);
      elbowLX -= scratch * 1.15;
      rootX += sit * 0.36;
      rootY -= sit * 0.27;
      hipLX -= sit * 1.75;
      hipRX -= sit * 1.2;
      torsoZ -= asleep * (0.28 + Math.sin(t * 2) * 0.025);
      eyeY *= 1 - asleep * 0.97;
    }

    let hatTurn = a.hatBackwards ? Math.PI : 0;
    let hatScale = 1;
    let hatOffset = 0;
    let knee = 0;
    let crossEyes = 0;
    let curious = 0;
    const mix = THREE.MathUtils.lerp;
    const beatBetween = (time: number, start: number, rise: number, fall: number, end: number) =>
      ease(time, start, rise) * (1 - ease(time, fall, end));
    const stare = a.story === 'stare' ? beatBetween(a.storyTime, 0, 1.05, 4.1, 5.1) * a.storyWeight : 0;
    const rock = a.story === 'rock' ? beatBetween(a.storyTime, 0, 0.75, 5.1, 5.9) * a.storyWeight : 0;
    const heft = rock * beatBetween(a.storyTime, 2, 3.1, 3.6, 4.15);
    const callback = a.callback ? beatBetween(a.callbackTime, 0, 0.48, 1.85, 2.8) : 0;
    const clasp = trick === 'handshake' ? env : 0;
    if (trick === 'hatSlip' || trick === 'hatGuard') {
      const slip = trick === 'hatSlip' ? beatBetween(p, 0, 0.25, 0.46, 0.87) : 0;
      const grab = beatBetween(p, 0.11, 0.45, 0.7, 1);
      hatY -= 0.105 * slip;
      hatOffset += 0.074 * slip;
      hatX += 0.54 * slip;
      hatZ += 0.13 * slip;
      hatScale += 0.1 * slip;
      headX += 0.48 * slip;
      eyeY *= 1 - 0.78 * slip;
      shoulderLX = mix(shoulderLX, -2.8, grab);
      shoulderRX = mix(shoulderRX, -2.8, grab);
      elbowLX -= grab;
      elbowRX -= grab;
    } else if (trick === 'nose') {
      crossEyes = env;
      headX = mix(headX, 0.08, env);
      headZ += 0.15 * env;
      eyeY = mix(eyeY, 1.12, env);
      curious = env;
    } else if (trick === 'lookBack') {
      bodyY += 0.65 * env;
      headY -= 1.1 * env;
      headZ += 0.22 * env;
      curious = env;
    } else if (trick === 'catchSpark' || trick === 'missSpark') {
      const cup = beatBetween(p, 0.17, 0.4, 0.67, 0.92);
      const open = beatBetween(p, 0.58, 0.72, 0.82, 0.96);
      bodyY = mix(bodyY, 0.11, env);
      torsoX = mix(torsoX, 0.25, env);
      headX = mix(headX, 0.45 + 0.22 * open, env);
      headZ += 0.17 * open;
      shoulderLX = mix(shoulderLX, -0.96, env);
      shoulderRX = mix(shoulderRX, -0.96, env);
      shoulderLZ = mix(shoulderLZ, 0.21 * cup - 0.37 * open, env);
      shoulderRZ = mix(shoulderRZ, -0.21 * cup + 0.37 * open, env);
      elbowLX = mix(elbowLX, -0.95, env);
      elbowRX = mix(elbowRX, -0.95, env);
      curious = 0.85 * open;
    } else if (trick === 'tickle') {
      torsoX += 0.66 * env;
      headX -= 0.5 * env;
      torsoZ += 0.15 * Math.sin(t * 20) * env;
      shoulderLZ += 0.65 * env;
      shoulderRZ -= 0.65 * env;
      elbowLX = elbowRX = -1.5 * env;
      eyeY *= 1 - 0.94 * env;
    } else if (trick === 'inspect') {
      const lift = Math.sin(p * Math.PI * 2) ** 2;
      hatOffset = env * 0.49;
      hatY += 0.56 * lift - 0.47 * env;
      hatTurn += Math.PI * ease(p, 0.3, 0.7);
      headX += 0.43 * env;
      shoulderLX = shoulderRX = -1.32 * env - lift;
      shoulderLZ += 0.38 * env;
      shoulderRZ -= 0.38 * env;
    } else if (trick === 'boot') {
      hipRX -= 1.85 * env;
      headX += 0.82 * env;
      torsoZ += env * (0.2 + Math.sin(t * 12) * 0.21);
      shoulderLZ -= 1.37 * env;
      shoulderRZ += 1.18 * env;
    } else if (trick === 'practice' || trick === 'set') {
      const theme = trick === 'practice' ? 'practice' : this.skinId;
      const heroic = theme === 'safety' || theme === 'deity';
      torsoZ += env * (heroic ? -0.12 : 0.23);
      bodyY += env * (theme === 'tourist' ? -0.82 : 0.35);
      headY -= env * 0.48;
      headX -= 0.23 * env;
      shoulderLX -= env * (theme === 'safety' ? 2.88 : 0.4);
      shoulderLZ -= env * (theme === 'deity' ? 2.13 : 0.61);
      shoulderRZ += env * (theme === 'beekeeper' ? 1.26 + 0.35 * Math.sin(t * 22) : 2.13);
      elbowRX -= env * (heroic ? 0.2 : 1.1);
      elbowLX -= 1.12 * env;
      if (theme === 'tinfoil') rootY += env * (0.22 + 0.06 * Math.sin(t * 4));
    } else if (trick === 'selfie') {
      shoulderRX -= 2.14 * env;
      shoulderRZ += 0.67 * env;
      headY += 0.98 * env;
      headX -= 0.28 * env;
      if (p > 0.6 && p - idleDt / 3 <= 0.6) this.locker.emitStageSparkles(6, [0xffffff], { x: 0.62, y: 1.8 });
    } else if (trick === 'pockets') {
      headX += 0.75 * env;
      headY -= 0.43 * env;
      elbowLX -= ease(p, 0.23, 0.49) * 1.67 * env;
      shoulderRX += 0.23 * env;
    } else if (trick === 'wind') {
      hatY += 0.3 * env;
      hatZ += 2 * Math.PI * p;
      headX -= 0.43 * env;
    } else if (trick === 'pebble') {
      headX += 0.5 * Math.exp(-(((p - 0.42) / 0.07) ** 2));
    } else if (trick === 'pillar') {
      rootY += 0.29 * env;
      shoulderLZ -= env;
      shoulderRZ += env;
      headX += 0.68 * env;
    } else if (trick === 'mismatch') {
      torsoZ += env * Math.sin(t * 12) * 0.18;
      shoulderLZ -= 1.24 * env;
      shoulderRZ += 1.24 * env;
    } else if (trick === 'handshake') {
      const shake = Math.sin(p * Math.PI * 10);
      bodyY = 1.4;
      rootX -= 0.08 * env;
      torsoX = 0.16;
      headX = 0.32;
      headY = -0.15;
      shoulderRZ = shoulderLZ = 0;
      shoulderRX = -1.12 + shake * 0.17;
      shoulderLX = -0.45 - ease(p, 0.63, 0.77) * 2.1;
      elbowRX = -0.24;
      rootY += 0.13 * Math.sin(Math.PI * ease(p, 0.62, 0.91));
    } else if (trick === 'fall' || trick === 'prayer' || trick === 'eclipse') {
      const pray = trick === 'prayer';
      bodyY = 0.2;
      headX = pray ? -0.55 : -0.2;
      torsoX = 0.04;
      shoulderLX = shoulderRX = pray ? -0.7 : -0.3;
      shoulderLZ = pray ? 0.4 : -1.13;
      shoulderRZ = -shoulderLZ;
      elbowLX = elbowRX = pray ? -1.59 : -0.3;
      if (trick !== 'eclipse') rootY -= env * 0.24;
      if (pray) knee = 1.57 * env;
      if (trick === 'fall') {
        hipLX = hipRX = -1.44 * env;
        headZ = Math.sin(t * 9) * 0.33 * env;
      }
    } else if (trick === 'fly') {
      const parachute = ease(p, 0.29, 0.38) * (1 - ease(p, 0.85, 0.96));
      rootY += (h + 0.5) * (ease(p, 0, 0.25) - ease(p, 0.31, 0.94));
      rootX += 0.28 * Math.sin(t * 4) * parachute;
      bodyY = 0.12;
      headX = torsoX = 0;
      shoulderLX = shoulderRX = -2.85;
      shoulderLZ = -0.35;
      shoulderRZ = 0.35;
      hatY += parachute * 0.55;
      hatScale += parachute * 1.25;
    }

    if (!trick && !dragging) {
      if (stare > 0) {
        bodyY = mix(bodyY, 1.47, stare);
        headX = mix(headX, 0.44, stare);
        shoulderLX = mix(shoulderLX, -0.25, stare);
        shoulderRX = mix(shoulderRX, -0.25, stare);
        const blinkFirst = beatBetween(a.storyTime, 3.03, 3.13, 3.18, 3.3);
        eyeY = mix(eyeY, 1.08 - 1.04 * blinkFirst, stare);
        curious = stare * ease(a.storyTime, 3.23, 3.9);
      }
      if (rock > 0) {
        const bend = rock * beatBetween(a.storyTime, 0.42, 1.08, 1.33, 1.93);
        bodyY = mix(bodyY, 0.26, rock);
        torsoX = mix(torsoX, 0.04 + 0.64 * bend - 0.72 * heft, rock);
        headX = mix(headX, 0.53 + 0.46 * bend, rock);
        shoulderLX = mix(shoulderLX, -1.25 + 0.7 * bend, rock);
        elbowLX -= 0.9 * rock;
        knee += 0.6 * bend;
        rootY -= 0.15 * bend;
        shoulderRZ += 0.72 * heft;
        hatZ += 0.16 * heft;
      }
      if (callback > 0) {
        if (a.callback === 'heat') {
          hipRX -= 1.35 * callback;
          headX += 1.3 * callback;
          torsoZ += 0.22 * callback;
          shoulderRZ += 0.6 * callback;
        } else if (a.callback === 'bear') {
          bodyY = mix(bodyY, 0.22, callback);
          headX = mix(headX, -0.14, callback);
          shoulderLX = mix(shoulderLX, -1.35, callback);
          shoulderRX = mix(shoulderRX, -1.35, callback);
          shoulderLZ -= 0.6 * callback;
          shoulderRZ += 0.6 * callback;
        } else if (a.callback === 'sky') {
          headX -= 0.29 * callback;
          headY += 0.63 * callback * Math.sin(a.callbackTime * 1.9);
          curious = callback;
        } else {
          torsoZ += 0.1 * callback * Math.sin(t * 26);
          shoulderLX = mix(shoulderLX, -0.91, callback);
          shoulderRX = mix(shoulderRX, -0.91, callback);
          elbowLX -= 1.27 * callback;
          elbowRX -= 1.27 * callback;
        }
      }
    }

    if (dragging) {
      const { x, y } = this.dragOffset;
      const lift = Math.max(0, y) * 2.3;
      rootX += x;
      rootY += y;
      bodyY = mix(bodyY, 0.24, Math.min(1, Math.abs(x) * 2 + lift));
      torsoZ -= 0.84 * x;
      headZ += 0.46 * x;
      hipLX += 0.25 * lift * Math.sin(t * 16);
      hipRX -= 0.25 * lift * Math.sin(t * 16);
      knee += 0.26 * lift;
      shoulderLZ -= 0.55 * lift;
      shoulderRZ += 0.55 * lift;
      hatZ += 0.36 * x;
    }

    if (arrival > 2.2 && arrival < 3) {
      const u = (arrival - 2.2) / .8;
      const hop = Math.sin(Math.PI * ease(u, .16, .86));
      rootY += .25 * hop - .077 * Math.sin(Math.PI * ease(u, 0, .19));
      bodyY -= hop;
      headX += .69 * hop;
      shoulderRZ += 1.18 * hop;
      shoulderLZ -= .86 * hop;
      hatY += .15 * Math.sin(Math.PI * ease(u,.38,1));
    }
    const magnification = dressing ? (shelfInUse || this.locker.hasChronoDemo ? 1.12 : 1.28) : 1;
    g.root.scale.setScalar(magnification);
    g.root.position.set(rootX + (dressing && !shelfInUse && !this.locker.hasChronoDemo ? -0.18 : 0), rootY * magnification, 0);
    g.body.rotation.set(bodyX, bodyY, 0);
    g.torso.rotation.set(torsoX, 0, torsoZ);
    g.head.rotation.set(headX, headY, headZ);
    g.kneeL.rotation.x = g.kneeR.rotation.x = knee;
    g.hat.position.set(trick === 'wind' ? 0.69 * env : 0, hatY, hatOffset);
    g.hat.scale.setScalar(hatScale);
    g.hat.rotation.set(hatX, hatTurn, hatZ);
    g.shoulderL.rotation.set(shoulderLX, 0, shoulderLZ);
    g.shoulderR.rotation.set(shoulderRX, 0, shoulderRZ);
    g.elbowL.rotation.set(elbowLX, 0, -1.62 * flex);
    g.elbowR.rotation.set(elbowRX, 0, 1.62 * flex);
    g.hipL.rotation.set(hipLX, 0, dressing ? -0.11 : 0);
    g.hipR.rotation.set(hipRX, 0, dressing ? 0.11 : 0);
    g.eyeL.scale.x = g.eyeR.scale.x = eyeX;
    g.eyeL.scale.y = g.eyeR.scale.y = g.pupilL.scale.y = g.pupilR.scale.y = eyeY;
    g.pupilL.scale.x = g.pupilR.scale.x = 1;
    const pupilX = 0.029 * garyAimX * garyTracking;
    const pupilY = 0.021 * garyAimY * garyTracking;
    g.pupilL.position.set(-0.088 + pupilX + 0.036 * crossEyes, 0.231 + pupilY - 0.016 * crossEyes, 0.246);
    g.pupilR.position.set(0.095 + pupilX - 0.039 * crossEyes, 0.246 + pupilY - 0.019 * crossEyes, 0.248);
    g.browL.rotation.z = 0.14 * curious;
    g.browR.rotation.z = -0.22 * curious;
    g.browL.position.y = 0.305 + 0.022 * curious;
    g.browR.position.y = 0.322 + 0.035 * curious;
    g.skinExtras?.update(t, 0, this.reducedMotion);

    if (trick === 'catchSpark' || trick === 'missSpark') {
      const inHands = beatBetween(p, 0.31, 0.52, 0.79, 0.96);
      const hand = g.elbowL.localToWorld(scratchHand.set(0, -0.27, 0));
      const other = g.elbowR.localToWorld(scratchMarmotCursor.set(0, -0.27, 0));
      if (trick === 'catchSpark' && inHands > 0) {
        this.sparkle.position.lerp(hand.lerp(other, 0.5), inHands);
        this.sparkle.position.z += 0.08 * inHands;
        this.sparkle.visible = true;
        this.sparkle.scale.setScalar(0.6 + 0.4 * inHands);
        if (p >= 0.52 && p - idleDt / 3.4 < 0.52) this.cue('chime');
      } else if (trick === 'missSpark') {
        this.sparkle.scale.multiplyScalar(1 - 0.98 * inHands);
      }
      if (p >= 0.71 && p - idleDt / 3.4 < 0.71 && trick === 'missSpark') a.line = 'where did little sun go';
    }

    // Marmot idle copying, cursor tracking, teeter alarm and gust lean.
    let fRootY = Math.abs(Math.sin(marmotP * Math.PI * 2)) * 0.12;
    let fRootZ = 0;
    let fHeadX = -0.49 + 0.5 * copy + 0.06 * Math.sin(t * 3) - marmotEnvelope * 0.2;
    let fHeadY = -0.39 - 1.6 * copy;
    let fHeadZ = 0;
    const fArmBase = [-2.08, -2.36].map(
      (base, i) =>
        base -
        0.42 * pulse(4.5, 1.1) +
        1.93 * copy +
        Math.sin(marmotP * Math.PI * 8 + i * Math.PI) * 0.5 * marmotEnvelope,
    );
    const fArmX = [...fArmBase];
    const fArmZ = [0, 0];
    if (marmotTracking > 0) {
      const weight = marmotTracking;
      fHeadX += -0.5 * marmotAimY * weight;
      fHeadY += marmotAimX * 0.9 * weight;
      for (let i = 0; i < 2; i++) {
        fArmX[i] += (-0.38 * marmotAimY + 0.12 * marmotAimX) * weight;
        fArmZ[i] += (i === 0 ? -0.15 : 0.15) * weight + 0.2 * marmotAimX * weight;
      }
    }
    if (marmotAlarm > 0) {
      fHeadY += -0.95 * marmotAlarm;
      fHeadX += -0.15 * marmotAlarm;
      for (let i = 0; i < 2; i++) {
        fArmX[i] += -0.75 * marmotAlarm + Math.sin(t * 22 + i * Math.PI) * 0.12 * marmotAlarm;
        fArmZ[i] += (i === 0 ? -0.35 : 0.35) * marmotAlarm;
      }
    }
    if (gustActive) fRootZ = -this.windX * 0.24;

    const guest = dressing && (a.photobomb > 0 || a.stolen);
    f.root.visible = !dressing || guest;
    f.root.rotation.y = guest || a.stolen ? -0.32 : 1.23;
    if (guest || a.stolen) {
      fHeadX = guest ? headX : -0.15;
      fHeadY = guest ? headY * 0.5 : 0;
      const reach = a.idle >= 300 && !dressing;
      if (reach) {
        f.root.rotation.y = 1.12;
        fHeadX = -0.67;
      }
      fArmX[0] = guest ? shoulderLX : reach ? -2.16 : -0.3;
      fArmX[1] = guest ? shoulderRX : reach ? -2.52 : -0.3;
      fArmZ[0] = guest ? shoulderLZ : reach ? -0.09 : -0.55;
      fArmZ[1] = guest ? shoulderRZ : reach ? 0.09 : 0.55;
      if (guest) fRootZ += torsoZ;
    }
    if (clasp) {
      f.root.rotation.y = -1.3;
      fHeadY = 0;
      fHeadX = -0.3;
      fArmX[0] = -2.01 + Math.sin(p * Math.PI * 10) * 0.26;
      fArmX[1] = -0.5 - 2 * ease(p, 0.78, 0.94);
      fRootY = clasp * 0.21;
    }
    const nap = dressing || trick || garyPokeActive || marmotPokeActive || gustActive || a.stolen ? 0 : asleep;
    const judge = trick === 'hatGuard' ? env : dragging ? Math.min(1, this.dragOffset.length() * 3.5) : 0;
    if (stare > 0 || rock > 0 || judge > 0) {
      const watch = Math.max(stare, rock, judge);
      f.root.rotation.y = mix(f.root.rotation.y, -1.27, Math.max(stare, rock));
      fHeadX = mix(fHeadX, -0.29, watch);
      fHeadY = mix(fHeadY, -0.22 - 0.7 * judge, watch);
      fHeadZ = 0.2 * (judge + curious * stare);
      fArmX[0] = mix(fArmX[0], -0.29, watch);
      fArmX[1] = mix(fArmX[1], -0.29, watch);
    }
    if (nap > 0) {
      f.root.rotation.y = mix(f.root.rotation.y, -0.35, nap);
      fRootZ += 0.7 * nap;
      fHeadX = mix(fHeadX, 0.52 + 0.03 * Math.sin(t * 2), nap);
      fHeadY = mix(fHeadY, -0.3, nap);
      fArmX[0] = mix(fArmX[0], -0.6, nap);
      fArmX[1] = mix(fArmX[1], -0.6, nap);
    }
    f.root.position.set(guest ? 0.76 + (a.stolen ? 0 : 1 - a.photobomb) * 2 : 1,
      fRootY + (guest ? 0.1 : 0), guest ? 0.42 : -0.09);
    f.root.position.x -= 0.21 * nap;
    f.root.rotation.z = fRootZ;
    f.head.rotation.set(fHeadX, fHeadY, fHeadZ);
    f.arms.forEach((arm, i) => arm.rotation.set(fArmX[i], 0, fArmZ[i]));
    this.orbit.visible = dizzy > 0;
    if (dizzy) {
      this.orbit.position.set(g.root.position.x, 2.02 * magnification, 0);
      this.orbit.rotation.set(0.22, t * 5, 0.12);
      this.orbit.scale.setScalar(dizzy);
      for (const star of this.orbit.children) star.quaternion.copy(this.orbit.quaternion).invert();
    }
    g.hat.visible = !a.stolen;
    this.borrowedHat.visible = a.stolen;
    if (a.stolen) {
      if (!this.borrowedHat.children.length) {
        const hat = g.hat.clone();
        hat.visible = true;
        hat.position.set(0, 0, 0);
        hat.rotation.set(0, 0, 0);
        this.borrowedHat.add(hat);
      }
      const start = stage.worldToLocal(g.hat.getWorldPosition(scratchCursor));
      const end = stage.worldToLocal(f.head.localToWorld(scratchMarmotCursor.set(0, 0.125, 0)));
      this.borrowedHat.position.lerpVectors(start, end, a.flight);
      this.borrowedHat.position.y += 0.75 * Math.sin(a.flight * Math.PI);
      this.borrowedHat.rotation.set(fHeadX, f.root.rotation.y + fHeadY, fRootZ - 0.1 - Math.PI * 2 * a.flight);
      this.borrowedHat.scale.setScalar(1 - a.flight * 0.32);
    }
    this.desk?.play?.draw(g, f, sun, this.sunFace, this.brows, a.storyTime, aspect,
      stageFree && !trick && a.story === 'chapter' ? a.storyWeight : 0);
    this.props.update(a, g, t, eclipse);
    renderer.render(this.scene, camera);
  }
}
