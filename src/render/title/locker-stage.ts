import * as THREE from 'three';
import type {
  BoulderSkinId,
  ChronoSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  ShrineMonumentId,
  TetherSkinId,
} from '../../sim/citations';
import { POWERS } from '../../sim/config';
import type { CosmeticPreviewPayload } from '../../sim/cosmetic-slots';
import type { ChronoBubble } from '../../sim/powers';
import { DEFAULT_BIOME_MAP } from '../biomes';
import { ChronoView } from '../chrono-view';
import { UNIT, toLen } from '../coords';
import { makeBoulder, makeShrine } from '../models';
import {
  BOULDER_SKIN_SPARKLES,
  EARTH_SKIN_SPARKLES,
  NIMBUS_SKIN_SPARKLES,
  TETHER_SKIN_BEAM,
  TETHER_SKIN_SPARKLES,
  animatePowerModel,
  buildEarthSkinModel,
  buildNimbusSkinModel,
  makeTetherAnchorModel,
  type EarthSkinModel,
  type NimbusSkinMatEntry,
} from '../models/power-cosmetics';
import { TetherTrim } from '../models/tether-trim';
import { getPowerFxRecipe } from '../power-fx-themes';
import type { TitleAntics } from '../title-antics';
import { STAGE_SPARKLE_GEO } from './diorama';

// Shared module-level geometries for Locker 3D stage effects (never disposed on TitleScene teardown).
const STAGE_PRESTIGE_GEO = new THREE.CircleGeometry(1.12, 28);
const TETHER_PREVIEW_CURVE = new THREE.QuadraticBezierCurve3(
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0.32, -0.5, 0.14),
  new THREE.Vector3(0.78, -1.16, -0.1),
);
const TETHER_PREVIEW_BEAM_GEO = new THREE.TubeGeometry(TETHER_PREVIEW_CURVE, 14, 0.05, 6, false);
const TETHER_PREVIEW_CORE_GEO = new THREE.TubeGeometry(TETHER_PREVIEW_CURVE, 14, 0.022, 5, false);
const STAGE_SPARKLE_POOL = 10;
const SHRINE_PREVIEW_SCALE = 0.68;
const SHRINE_POP_SECONDS = 0.26;
const SHELF_X = -0.82;
const SHELF_Z = 0.28;
const EARTH_PREVIEW_HEIGHT = 1.6;
const EARTH_PREVIEW_SCALE = 0.78;
const EARTH_RISE_SECONDS = 0.26;
const BOULDER_PREVIEW_RADIUS = 0.46;
const BOULDER_SHELF_Y = BOULDER_PREVIEW_RADIUS + 0.02;
const BOULDER_DROP_SECONDS = 0.36;
const BOULDER_BOUNCE_SECONDS = 0.46;
const NIMBUS_PREVIEW_Y = 0.85;
const NIMBUS_PREVIEW_SCALE = 0.72;
const NIMBUS_BOUNCE_SECONDS = 0.52;
const TETHER_PREVIEW_Y = 2.0;
const TETHER_PREVIEW_SCALE = 0.82;
const TETHER_PREVIEW_ANIM_SECONDS = 0.55;
const TETHER_PREVIEW_SPARKLES = 4;

interface StageSparkle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface EarthPreviewEntry {
  holder: THREE.Group;
  model: EarthSkinModel;
}

interface BoulderPreviewEntry {
  holder: THREE.Group;
  model: THREE.Group;
}

interface NimbusPreviewEntry {
  group: THREE.Group;
  mats: NimbusSkinMatEntry[];
}

export interface LockerStageHost {
  readonly antics: TitleAntics;
  isReducedMotion(): boolean;
  isWardrobePreviewActive(): boolean;
  setSkin(skinId: GarySkinId, celebrate?: boolean, pennant?: number): void;
  garyBubbleAnchor(): { screenX: number; screenY: number };
  gust(ndcX: number, ndcY: number, dirX: number, dirY: number, strength: number): { screenX: number; screenY: number };
  triggerChronoReaction(): void;
}

function easeOutBack(u: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

function makePrestigeGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 245, 178, 0.92)');
  grad.addColorStop(0.45, 'rgba(255, 208, 74, 0.48)');
  grad.addColorStop(0.8, 'rgba(255, 184, 48, 0.14)');
  grad.addColorStop(1, 'rgba(255, 184, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Owns every Locker 3D preview mesh, cache, effect and per-frame showcase animation. */
export class LockerStage {
  readonly previewNimbus = new THREE.Group();
  readonly previewTether = new THREE.Group();
  readonly shrineHolder = new THREE.Group();
  readonly earthPreviewCache = new Map<EarthSkinId, EarthPreviewEntry>();
  readonly boulderPreviewCache = new Map<BoulderSkinId, BoulderPreviewEntry>();
  readonly nimbusPreviewCache = new Map<NimbusSkinId, NimbusPreviewEntry>();
  readonly stageSparkles: StageSparkle[] = [];
  previewTetherModel: THREE.Group | null = null;
  previewTetherSpinParts: THREE.Object3D[] = [];
  prestigeGlow!: THREE.Mesh;
  powerFxId: PowerFxId = 'classic';

  private previewShrineId: ShrineMonumentId | null = null;
  private shrineCache = new Map<ShrineMonumentId, THREE.Group>();
  private shrinePop = 1;
  private chronoHolder = new THREE.Group();
  private chronoPreview = new ChronoView(this.chronoHolder);
  private chronoDemo: ChronoBubble | null = null;
  private chronoElapsed = 0;
  private tetherTrim = new TetherTrim(this.previewTether);
  private previewTetherId: TetherSkinId | null = null;
  private previewTetherBuiltPowerFx: PowerFxId = 'classic';
  private previewTetherAnim = 0;
  private previewTetherBeamMat!: THREE.MeshBasicMaterial;
  private previewTetherCoreMat!: THREE.MeshBasicMaterial;
  private previewTetherSparkMats: THREE.MeshBasicMaterial[] = [];
  private previewTetherSparkles: THREE.Mesh[] = [];
  private previewEarthId: EarthSkinId | null = null;
  private previewBoulderId: BoulderSkinId | null = null;
  private previewNimbusId: NimbusSkinId | null = null;
  private earthRiseElapsed = EARTH_RISE_SECONDS;
  private boulderAnimElapsed = BOULDER_DROP_SECONDS + BOULDER_BOUNCE_SECONDS;
  private nimbusBounceElapsed = NIMBUS_BOUNCE_SECONDS;
  private prestigeGlowMat!: THREE.MeshBasicMaterial;
  private prestigeActive = false;
  private prestigeLevel = 0;

  constructor(
    private readonly stage: THREE.Group,
    private readonly ownedMaterials: Set<THREE.Material>,
    private readonly ownedTextures: Set<THREE.Texture>,
    private readonly retainedGeometries: Set<THREE.BufferGeometry>,
    private readonly host: LockerStageHost,
  ) {
    this.buildStageProps();
  }

  private get reducedMotion() {
    return this.host.isReducedMotion();
  }

  private get antics() {
    return this.host.antics;
  }

  private buildStageProps() {
    // Module-level shared stage geometries must survive TitleScene.dispose() across climbs.
    this.retainedGeometries.add(STAGE_SPARKLE_GEO);
    this.retainedGeometries.add(STAGE_PRESTIGE_GEO);

    // 1. Live 3D Shrine Monument pedestal seated on the clear left cliff shelf beside Gary.
    this.shrineHolder.name = 'lockerShrineHolder';
    this.shrineHolder.position.set(SHELF_X, 0, SHELF_Z);
    this.shrineHolder.scale.setScalar(SHRINE_PREVIEW_SCALE);
    this.shrineHolder.visible = false;
    this.chronoHolder.position.set(SHELF_X, 1.04, 0);
    this.stage.add(this.chronoHolder);
    this.stage.add(this.shrineHolder);

    // 2. Pooled Nimbus preview container (each skin cached lazily; classic prebuilt hidden for GEO reuse).
    this.previewNimbus.name = 'lockerPreviewNimbus';
    this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y, SHELF_Z);
    this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
    this.previewNimbus.visible = false;
    this.stage.add(this.previewNimbus);
    this.getNimbusPreview('classic');

    // 2b. Live 3D Halo Tether preview above the shelf with a shimmering beam arcing down toward Gary.
    this.retainedGeometries.add(TETHER_PREVIEW_BEAM_GEO);
    this.retainedGeometries.add(TETHER_PREVIEW_CORE_GEO);
    this.previewTether.name = 'lockerPreviewTether';
    this.previewTether.position.set(SHELF_X, TETHER_PREVIEW_Y, SHELF_Z);
    this.previewTether.scale.setScalar(TETHER_PREVIEW_SCALE);
    this.previewTether.visible = false;
    this.stage.add(this.previewTether);
    this.previewTetherBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.previewTetherCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf0,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.add(this.previewTetherBeamMat);
    this.ownedMaterials.add(this.previewTetherCoreMat);
    const tetherBeam = new THREE.Mesh(TETHER_PREVIEW_BEAM_GEO, this.previewTetherBeamMat);
    tetherBeam.name = 'tetherPreviewBeam';
    tetherBeam.renderOrder = 3;
    const tetherCore = new THREE.Mesh(TETHER_PREVIEW_CORE_GEO, this.previewTetherCoreMat);
    tetherCore.name = 'tetherPreviewBeamCore';
    tetherCore.renderOrder = 4;
    this.previewTether.add(tetherBeam, tetherCore);
    for (let i = 0; i < TETHER_PREVIEW_SPARKLES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe36a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMaterials.add(mat);
      this.previewTetherSparkMats.push(mat);
      const sparkle = new THREE.Mesh(STAGE_SPARKLE_GEO, mat);
      sparkle.name = `tetherPreviewSparkle:${i}`;
      sparkle.visible = false;
      sparkle.renderOrder = 5;
      this.previewTether.add(sparkle);
      this.previewTetherSparkles.push(sparkle);
    }

    // 3. Soft golden Prestige Rim Glow behind Gary for Trophy unlocks (Silver/Golden Deity, Golden Gary).
    const glowTex = makePrestigeGlowTexture();
    if (glowTex) this.ownedTextures.add(glowTex);
    this.prestigeGlowMat = new THREE.MeshBasicMaterial({
      color: glowTex ? 0xffffff : 0xffe066,
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.ownedMaterials.add(this.prestigeGlowMat);
    this.prestigeGlow = new THREE.Mesh(STAGE_PRESTIGE_GEO, this.prestigeGlowMat);
    this.prestigeGlow.name = 'lockerPrestigeGlow';
    this.prestigeGlow.position.set(0, 0.96, -0.46);
    this.prestigeGlow.visible = false;
    this.stage.add(this.prestigeGlow);

    // 4. Pooled celebration / Power FX sparkles around Gary's head.
    for (let i = 0; i < STAGE_SPARKLE_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe36a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMaterials.add(mat);
      const mesh = new THREE.Mesh(STAGE_SPARKLE_GEO, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.stage.add(mesh);
      this.stageSparkles.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.7, active: false });
    }
  }

  emitStageSparkles(
    count: number,
    colors: readonly number[],
    origin: { x?: number; y?: number; z?: number } = {},
  ) {
    if (this.reducedMotion) return;
    const cx = origin.x ?? 0;
    const cy = origin.y ?? 1.25;
    const cz = origin.z ?? 0.25;
    const n = Math.min(STAGE_SPARKLE_POOL, count);
    const palette = colors.length > 0 ? colors : [0xffe36a];
    for (let i = 0; i < n; i++) {
      const sp = this.stageSparkles[i];
      const angle = (i / n) * Math.PI * 2 + (i % 2) * 0.22;
      const spread = 0.22 + (i % 3) * 0.14;
      sp.active = true;
      sp.life = 0;
      sp.maxLife = 0.58 + (i % 4) * 0.09;
      sp.vx = Math.cos(angle) * (0.9 + (i % 3) * 0.35);
      sp.vy = 1.05 + Math.sin(angle) * 0.45 + (i % 2) * 0.35;
      sp.vz = ((i % 3) - 1) * 0.18;
      sp.mat.color.setHex(palette[i % palette.length]);
      sp.mat.opacity = 0.96;
      sp.mesh.position.set(cx + Math.cos(angle) * spread, cy + Math.sin(angle) * 0.18, cz);
      sp.mesh.scale.setScalar(0.85 + (i % 3) * 0.22);
      sp.mesh.rotation.z = angle;
      sp.mesh.visible = true;
    }
  }

  private hideEarthPreviews() {
    this.previewEarthId = null;
    for (const entry of this.earthPreviewCache.values()) {
      entry.holder.visible = false;
      entry.holder.position.y = 0;
      entry.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
    }
  }

  private hideBoulderPreviews() {
    this.previewBoulderId = null;
    for (const entry of this.boulderPreviewCache.values()) {
      entry.holder.visible = false;
      entry.holder.position.y = BOULDER_SHELF_Y;
      entry.holder.rotation.z = 0;
    }
  }

  private hideNimbusPreviews() {
    this.previewNimbusId = null;
    this.previewNimbus.visible = false;
    for (const entry of this.nimbusPreviewCache.values()) {
      entry.group.visible = false;
      entry.group.scale.setScalar(1);
    }
  }

  private hideShrinePreview() {
    this.previewShrineId = null;
    this.shrineHolder.visible = false;
    this.shrineHolder.clear();
  }

  private hideTetherPreview() {
    this.previewTetherId = null;
    this.previewTether.visible = false;
    this.previewTetherAnim = 0;
    this.disposeTetherPreviewModel();
    for (const sparkle of this.previewTetherSparkles) sparkle.visible = false;
  }

  private disposeTetherPreviewModel() {
    if (!this.previewTetherModel) return;
    const mats = new Set<THREE.Material>();
    const root = this.previewTetherModel;
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) mats.add(mat);
    });
    for (const mat of mats) mat.dispose();
    this.previewTether.remove(root);
    this.previewTetherModel = null;
    this.previewTetherSpinParts = [];
  }

  private applyTetherPreviewPalette(id: TetherSkinId) {
    const beamPal =
      id === 'classic'
        ? (() => {
            const recipe = getPowerFxRecipe(this.powerFxId);
            return { beam: recipe.nimbus.halo, core: 0xfffdf0 };
          })()
        : { beam: TETHER_SKIN_BEAM[id].beam, core: TETHER_SKIN_BEAM[id].core };
    const sparklePal =
      id === 'classic'
        ? this.powerFxId === 'classic'
          ? [0xffe36a, 0xfff6c2, 0xffc532]
          : getPowerFxRecipe(this.powerFxId).sparkles
        : TETHER_SKIN_SPARKLES[id];
    this.previewTetherBeamMat.color.setHex(beamPal.beam);
    this.previewTetherCoreMat.color.setHex(beamPal.core);
    for (let i = 0; i < this.previewTetherSparkMats.length; i++) {
      this.previewTetherSparkMats[i].color.setHex(sparklePal[i % sparklePal.length] ?? 0xffe36a);
    }
  }

  private buildTetherPreviewModel(id: TetherSkinId) {
    this.disposeTetherPreviewModel();
    const model = makeTetherAnchorModel(id, this.powerFxId);
    model.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
    });
    this.previewTetherModel = model.root;
    this.previewTetherBuiltPowerFx = this.powerFxId;
    this.previewTetherSpinParts = model.spinParts;
    this.previewTether.add(model.root);
    this.applyTetherPreviewPalette(id);
  }

  private hideShelfPreviews() {
    this.previewChronoSkin(null);
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
  }

  private getEarthPreview(id: EarthSkinId): EarthPreviewEntry {
    let entry = this.earthPreviewCache.get(id);
    if (!entry) {
      const width = toLen(POWERS.earth.width);
      const model = buildEarthSkinModel(id, width);
      model.setHeight(EARTH_PREVIEW_HEIGHT);
      model.group.position.y = EARTH_PREVIEW_HEIGHT;
      const holder = new THREE.Group();
      holder.name = `lockerPreviewEarth:${id}`;
      holder.position.set(SHELF_X, 0, SHELF_Z);
      holder.scale.setScalar(EARTH_PREVIEW_SCALE);
      holder.visible = false;
      holder.add(model.group);
      holder.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.stage.add(holder);
      entry = { holder, model };
      this.earthPreviewCache.set(id, entry);
    }
    return entry;
  }

  private getBoulderPreview(id: BoulderSkinId): BoulderPreviewEntry {
    let entry = this.boulderPreviewCache.get(id);
    if (!entry) {
      const model = makeBoulder(
        BOULDER_PREVIEW_RADIUS,
        true,
        0,
        400,
        DEFAULT_BIOME_MAP,
        'classic',
        id,
      );
      const halo = model.getObjectByName('halo');
      if (halo) halo.rotation.set(Math.PI / 2, 0, 0, 'ZYX');
      const holder = new THREE.Group();
      holder.name = `lockerPreviewBoulder:${id}`;
      holder.position.set(SHELF_X, BOULDER_SHELF_Y, SHELF_Z);
      holder.visible = false;
      holder.add(model);
      holder.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.stage.add(holder);
      entry = { holder, model };
      this.boulderPreviewCache.set(id, entry);
    }
    return entry;
  }

  private getNimbusPreview(id: NimbusSkinId): NimbusPreviewEntry {
    let entry = this.nimbusPreviewCache.get(id);
    if (!entry) {
      const build = buildNimbusSkinModel(id, this.powerFxId);
      const group = build.group;
      group.name = `lockerPreviewNimbus:${id}`;
      group.visible = false;
      for (const matEntry of build.mats) this.ownedMaterials.add(matEntry.mat);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.previewNimbus.add(group);
      entry = { group, mats: build.mats };
      this.nimbusPreviewCache.set(id, entry);
    }
    return entry;
  }

  private dropNimbusPreview(id: NimbusSkinId) {
    const entry = this.nimbusPreviewCache.get(id);
    if (!entry) return;
    this.previewNimbus.remove(entry.group);
    for (const matEntry of entry.mats) {
      matEntry.mat.dispose();
      this.ownedMaterials.delete(matEntry.mat);
    }
    this.nimbusPreviewCache.delete(id);
  }

  /** Unified Locker preview entry point for every cosmetic slot. */
  previewCosmetic(
    preview: CosmeticPreviewPayload & { active?: boolean; triggerAnim?: boolean; pennant?: number },
  ): void {
    const active = preview.active ?? true;
    const triggerAnim = Boolean(preview.triggerAnim) && active;
    switch (preview.slot) {
      case 'gary':
        this.host.setSkin(preview.id, false, preview.pennant);
        break;
      case 'gust':
        this.previewPowerFx(preview.id, triggerAnim);
        break;
      case 'earth':
        this.previewEarthSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'boulder':
        this.previewBoulderSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'nimbus':
        this.previewNimbusSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'tether':
        this.previewTetherSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'chrono':
        this.previewChronoSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'shrines':
        this.previewShrine(active ? preview.id : null);
        break;
    }
  }

  /** Applies a Divine FX theme to the Gust stage and optionally fires themed wind ribbons + sparkles. */
  previewPowerFx(id: PowerFxId, fireDemo = false) {
    const changed = this.powerFxId !== id;
    this.powerFxId = id;
    this.chronoPreview.setPowerFxTheme(id);
    if (changed || !this.nimbusPreviewCache.has('classic')) {
      const wasClassicActive = this.previewNimbusId === 'classic';
      if (this.nimbusPreviewCache.has('classic')) this.dropNimbusPreview('classic');
      const classic = this.getNimbusPreview('classic');
      classic.group.visible = wasClassicActive;
      if (wasClassicActive) this.previewNimbus.visible = true;
    }
    if (changed && this.previewTetherId) {
      if (this.previewTetherId === 'classic') this.buildTetherPreviewModel('classic');
      else this.applyTetherPreviewPalette(this.previewTetherId);
    }
    if (!fireDemo) return;
    this.hideShelfPreviews();
    if (this.reducedMotion) return;
    if (this.host.isWardrobePreviewActive()) this.antics.play('wind', 'hold on hat!!');
    const recipe = getPowerFxRecipe(id);
    const anchor = this.host.garyBubbleAnchor();
    const ndcX = Math.max(-0.9, Math.min(0.9, (anchor.screenX - 0.14) * 2 - 1));
    const ndcY = Math.max(-0.8, Math.min(0.8, 1 - (anchor.screenY + 0.16) * 2));
    this.host.gust(ndcX, ndcY, 1, 0.14, 0.55);
    this.emitStageSparkles(10, recipe.sparkles);
  }

  /** Displays a cached 3D Earth mini-pillar on the left stage shelf, or hides it when null. */
  previewEarthSkin(id: EarthSkinId | null, triggerAnim = false) {
    this.previewEarthId = id;
    if (!id) {
      for (const entry of this.earthPreviewCache.values()) entry.holder.visible = false;
      return;
    }
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
    const entry = this.getEarthPreview(id);
    for (const [skinId, cached] of this.earthPreviewCache) cached.holder.visible = skinId === id;
    entry.holder.visible = true;
    entry.holder.position.set(SHELF_X, 0, SHELF_Z);
    entry.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
    if (triggerAnim && !this.reducedMotion) this.antics.play('pillar', 'i got taller!!');
    this.earthRiseElapsed = triggerAnim && !this.reducedMotion ? 0 : EARTH_RISE_SECONDS;
    entry.holder.position.y = this.reducedMotion || this.earthRiseElapsed >= EARTH_RISE_SECONDS
      ? 0
      : -(EARTH_PREVIEW_HEIGHT * EARTH_PREVIEW_SCALE);
    if (triggerAnim && !this.reducedMotion) {
      this.emitStageSparkles(8, EARTH_SKIN_SPARKLES[id], { x: SHELF_X, y: 0.95, z: SHELF_Z });
    }
  }

  /** Displays a cached 3D god Sky Boulder on the left stage shelf, or hides it when null. */
  previewBoulderSkin(id: BoulderSkinId | null, triggerAnim = false) {
    this.previewBoulderId = id;
    if (!id) {
      for (const entry of this.boulderPreviewCache.values()) entry.holder.visible = false;
      return;
    }
    this.hideEarthPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
    const entry = this.getBoulderPreview(id);
    for (const [skinId, cached] of this.boulderPreviewCache) cached.holder.visible = skinId === id;
    entry.holder.visible = true;
    entry.holder.position.set(SHELF_X, BOULDER_SHELF_Y, SHELF_Z);
    entry.holder.rotation.set(0, 0, 0);
    if (triggerAnim && !this.reducedMotion) this.antics.play('pebble', 'tiny mountain!!');
    this.boulderAnimElapsed = triggerAnim && !this.reducedMotion
      ? 0
      : BOULDER_DROP_SECONDS + BOULDER_BOUNCE_SECONDS;
    if (triggerAnim && !this.reducedMotion) {
      entry.holder.position.y = BOULDER_SHELF_Y + 2.4;
      this.emitStageSparkles(9, BOULDER_SKIN_SPARKLES[id], { x: SHELF_X, y: 0.55, z: SHELF_Z });
    }
  }

  /** Displays a cached 3D Nimbus pad hovering beside Gary, or hides it when null. */
  previewNimbusSkin(id: NimbusSkinId | null, triggerAnim = false) {
    this.previewNimbusId = id;
    if (!id) {
      this.previewNimbus.visible = false;
      for (const entry of this.nimbusPreviewCache.values()) entry.group.visible = false;
      return;
    }
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
    const entry = this.getNimbusPreview(id);
    for (const [skinId, cached] of this.nimbusPreviewCache) cached.group.visible = skinId === id;
    this.previewNimbus.visible = true;
    this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y, SHELF_Z);
    this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
    entry.group.scale.setScalar(1);
    this.nimbusBounceElapsed = triggerAnim && !this.reducedMotion ? 0 : NIMBUS_BOUNCE_SECONDS;
    for (const matEntry of entry.mats) matEntry.mat.opacity = matEntry.baseOpacity;
    if (triggerAnim && !this.reducedMotion) {
      this.emitStageSparkles(8, NIMBUS_SKIN_SPARKLES[id], { x: SHELF_X, y: NIMBUS_PREVIEW_Y + 0.15, z: SHELF_Z });
    }
  }

  previewChronoSkin(id: ChronoSkinId | null, triggerAnim = false) {
    if (!id) {
      this.chronoDemo = null;
      this.chronoPreview.clear();
      return;
    }
    this.chronoPreview.setChronoSkin(id);
    if (triggerAnim && !this.reducedMotion) {
      this.host.triggerChronoReaction();
    }
    this.chronoElapsed = triggerAnim && !this.reducedMotion ? 0 : Infinity;
    this.chronoDemo = {
      id: 0, x: 0, y: 0, radius: UNIT * 0.72,
      phase: 'active', phaseAt: 0, bornAt: 0, frozen: new Map(), slipstreamPaid: false, stepPaidIds: new Set(),
    };
  }

  /** Displays a live 3D Halo Tether anchor + shimmering beam arcing toward Gary, or hides it when null. */
  previewTetherSkin(id: TetherSkinId | null, triggerAnim = false) {
    this.previewTetherId = id;
    if (!id) {
      this.hideTetherPreview();
      return;
    }
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    const needsRebuild =
      !this.previewTetherModel ||
      this.previewTetherModel.name !== `tetherSkin:${id}` ||
      (id === 'classic' && this.previewTetherBuiltPowerFx !== this.powerFxId);
    if (needsRebuild) this.buildTetherPreviewModel(id);
    else this.applyTetherPreviewPalette(id);
    this.previewTether.visible = true;
    this.previewTether.position.set(SHELF_X, TETHER_PREVIEW_Y, SHELF_Z);
    this.previewTether.scale.setScalar(TETHER_PREVIEW_SCALE);
    this.previewTetherAnim = triggerAnim && !this.reducedMotion ? 1 : 0;
    for (const sparkle of this.previewTetherSparkles) sparkle.visible = true;
    if (triggerAnim && !this.reducedMotion) {
      const sparklePal =
        id === 'classic'
          ? this.powerFxId === 'classic'
            ? [0xffe36a, 0xfff6c2, 0xffc532]
            : getPowerFxRecipe(this.powerFxId).sparkles
          : TETHER_SKIN_SPARKLES[id];
      this.emitStageSparkles(9, sparklePal, { x: SHELF_X, y: TETHER_PREVIEW_Y + 0.12, z: SHELF_Z });
    }
  }

  /** Re-triggers the live 3D Halo Tether preview animation, orbited sparkles and stage sparkle burst. */
  testTetherSkin(id: TetherSkinId) {
    this.previewTetherSkin(id, true);
  }

  /** Displays a cached 3D Shrine Monument beside Gary on the Title stage, or hides it when null. */
  previewShrine(id: ShrineMonumentId | null) {
    this.previewShrineId = id;
    if (!id) {
      this.shrineHolder.visible = false;
      this.shrineHolder.clear();
      return;
    }
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideTetherPreview();
    let monument = this.shrineCache.get(id);
    if (!monument) {
      monument = makeShrine('earth', 0, DEFAULT_BIOME_MAP, 2, id);
      monument.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.shrineCache.set(id, monument);
    }
    if (this.shrineHolder.children[0] !== monument) {
      this.shrineHolder.clear();
      this.shrineHolder.add(monument);
      this.shrinePop = this.reducedMotion ? 1 : 0;
    }
    this.shrineHolder.visible = true;
  }

  /** Softly warms/boosts the celestial halo behind Gary when previewing prestige Trophy unlocks. */
  setPrestigeHighlight(active: boolean) {
    this.prestigeActive = active;
    if (this.reducedMotion) {
      this.prestigeLevel = active ? 1 : 0;
      this.prestigeGlow.visible = active;
      this.prestigeGlowMat.opacity = active ? 0.58 : 0;
    }
  }

  get hasChronoDemo() {
    return this.chronoDemo !== null;
  }

  /** Updates every Locker preview mesh and effect; returns whether a shelf preview is active. */
  update(dt: number, t: number, turn: number): boolean {
    const shelfInUse =
      this.previewShrineId || this.previewEarthId || this.previewBoulderId || this.previewNimbusId || this.previewTetherId;
    const reducedMotion = this.reducedMotion;
    this.chronoHolder.rotation.y = turn;
    this.shrineHolder.rotation.y = turn;
    this.previewNimbus.rotation.y = turn;
    if (this.previewTetherModel) this.previewTetherModel.rotation.y = turn;

    if (dt > 0) {
      if (this.shrinePop < 1) {
        this.shrinePop = Math.min(1, this.shrinePop + dt / SHRINE_POP_SECONDS);
      }
      const prestigeTarget = this.prestigeActive ? 1 : 0;
      this.prestigeLevel = reducedMotion
        ? prestigeTarget
        : this.prestigeLevel + (prestigeTarget - this.prestigeLevel) * (1 - Math.exp(-dt * 7));

      for (const sp of this.stageSparkles) {
        if (!sp.active) continue;
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.active = false;
          sp.mesh.visible = false;
          continue;
        }
        const u = sp.life / sp.maxLife;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.vy -= dt * 1.4;
        sp.mesh.rotation.z += dt * 5.2;
        sp.mat.opacity = 0.96 * (1 - u);
      }
    }

    if (this.previewEarthId) {
      const activeEarth = this.earthPreviewCache.get(this.previewEarthId);
      if (activeEarth) {
        activeEarth.holder.rotation.y = turn;
        activeEarth.model.animate?.(reducedMotion ? 0 : t);
        if (reducedMotion) {
          activeEarth.holder.position.y = 0;
          activeEarth.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
        } else {
          this.earthRiseElapsed = Math.min(EARTH_RISE_SECONDS, this.earthRiseElapsed + dt);
          const u = Math.min(1, this.earthRiseElapsed / EARTH_RISE_SECONDS);
          const rise = easeOutBack(u);
          activeEarth.holder.position.y = -(1 - rise) * EARTH_PREVIEW_HEIGHT * EARTH_PREVIEW_SCALE;
          activeEarth.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
        }
      }
    }

    if (this.previewBoulderId) {
      const activeBoulder = this.boulderPreviewCache.get(this.previewBoulderId);
      if (activeBoulder) {
        activeBoulder.holder.rotation.y = turn;
        const custom = activeBoulder.model.getObjectByName(`boulderSkin:${this.previewBoulderId}`);
        if (custom) animatePowerModel(custom, reducedMotion ? 0 : t);
        const halo = activeBoulder.model.getObjectByName('halo');
        if (reducedMotion) {
          activeBoulder.holder.position.y = BOULDER_SHELF_Y;
          activeBoulder.holder.rotation.z = 0;
          if (halo) halo.rotation.set(Math.PI / 2, 0, 0, 'ZYX');
        } else {
          this.boulderAnimElapsed = Math.min(
            BOULDER_DROP_SECONDS + BOULDER_BOUNCE_SECONDS + 1,
            this.boulderAnimElapsed + dt,
          );
          const elapsed = this.boulderAnimElapsed;
          if (elapsed < BOULDER_DROP_SECONDS) {
            const u = elapsed / BOULDER_DROP_SECONDS;
            activeBoulder.holder.position.y = BOULDER_SHELF_Y + 2.4 * (1 - u * u);
          } else {
            const bounceT = elapsed - BOULDER_DROP_SECONDS;
            let bounce = 0;
            if (bounceT < BOULDER_BOUNCE_SECONDS) {
              const u = bounceT / BOULDER_BOUNCE_SECONDS;
              bounce = Math.sin(u * Math.PI) * 0.26 * (1 - u);
            }
            activeBoulder.holder.position.y = BOULDER_SHELF_Y + bounce;
          }
          const roll = t * 0.55;
          activeBoulder.holder.rotation.z = roll;
          if (halo) halo.rotation.set(Math.PI / 2, 0, -roll, 'ZYX');
        }
      }
    }

    if (this.previewNimbusId && this.previewNimbus.visible) {
      const activeNimbus = this.nimbusPreviewCache.get(this.previewNimbusId);
      if (activeNimbus) {
        animatePowerModel(activeNimbus.group, reducedMotion ? 0 : t);
        if (reducedMotion) {
          this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y, SHELF_Z);
          this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
          activeNimbus.group.scale.setScalar(1);
        } else {
          this.nimbusBounceElapsed = Math.min(NIMBUS_BOUNCE_SECONDS, this.nimbusBounceElapsed + dt);
          const u = Math.min(1, this.nimbusBounceElapsed / NIMBUS_BOUNCE_SECONDS);
          const env = u < 1 ? Math.exp(-u * 3.5) * Math.cos(u * Math.PI * 2) : 0;
          activeNimbus.group.scale.set(1 + 0.24 * env, 1 - 0.26 * env, 1 + 0.2 * env);
          this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y + Math.sin(t * 3.2) * 0.06, SHELF_Z);
          this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
        }
        for (const matEntry of activeNimbus.mats) matEntry.mat.opacity = matEntry.baseOpacity;
      }
    }

    if (this.chronoDemo) {
      const bubble = this.chronoDemo;
      const { windupMs, durationMs, dissolveMs } = POWERS.chrono;
      this.chronoElapsed += dt * 1000;
      const now = this.chronoElapsed;
      const end = windupMs + durationMs;
      const resting = now >= end + dissolveMs || reducedMotion;
      bubble.phase = resting ? 'active' : now < windupMs ? 'windup' : now < end ? 'active' : 'dissolve';
      bubble.phaseAt = resting || bubble.phase === 'windup' ? 0 : bubble.phase === 'active' ? windupMs : end;
      this.chronoPreview.setReducedMotion(reducedMotion);
      this.chronoPreview.update([bubble], { now: resting ? 0 : now }, t);
    }

    if (this.previewTetherId && this.previewTether.visible && this.previewTetherModel) {
      this.tetherTrim.update(this.previewTetherId, reducedMotion ? 0 : t, 1.5, TETHER_PREVIEW_CURVE);
      const anim = this.previewTetherAnim;
      this.previewTetherAnim = Math.max(0, anim - dt / TETHER_PREVIEW_ANIM_SECONDS);
      const bob = reducedMotion ? 0 : Math.sin(t * 2.6) * 0.055;
      const pop = reducedMotion || anim <= 0 ? 1 : 1 + Math.sin((1 - anim) * Math.PI) * 0.14;
      this.previewTether.position.set(SHELF_X, TETHER_PREVIEW_Y + bob, SHELF_Z);
      this.previewTether.scale.setScalar(TETHER_PREVIEW_SCALE * pop);
      for (const spinPart of this.previewTetherSpinParts) {
        const dir = typeof spinPart.userData.spinDir === 'number' ? spinPart.userData.spinDir : 1;
        spinPart.rotation.z = reducedMotion ? 0 : dir * t * 2.8;
      }
      this.previewTetherBeamMat.opacity = reducedMotion
        ? 0.62
        : 0.52 + 0.2 * Math.sin(t * 8.5) + anim * 0.22;
      this.previewTetherCoreMat.opacity = reducedMotion
        ? 0.9
        : 0.82 + 0.14 * Math.sin(t * 11 + 0.6);
      for (let i = 0; i < this.previewTetherSparkles.length; i++) {
        const sparkle = this.previewTetherSparkles[i];
        const ang = (i / this.previewTetherSparkles.length) * Math.PI * 2 + (reducedMotion ? 0 : t * 1.5);
        const radius = 0.58 + (reducedMotion ? 0 : 0.04 * Math.sin(t * 4 + i));
        sparkle.position.set(Math.cos(ang) * radius, Math.sin(ang) * radius * 0.72, 0.12);
        sparkle.rotation.z = reducedMotion ? 0 : ang + t * 0.6;
        const twinkle = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(t * 9 + i * 1.7);
        sparkle.scale.setScalar(twinkle * (0.85 + anim * 0.25));
      }
    }

    this.prestigeGlow.visible = this.prestigeLevel > 0.01;
    if (this.prestigeGlow.visible) {
      const pulse = reducedMotion ? 1 : 0.96 + 0.06 * Math.sin(t * 2.6);
      this.prestigeGlow.scale.setScalar(pulse * (0.85 + 0.15 * this.prestigeLevel));
      this.prestigeGlowMat.opacity = 0.62 * this.prestigeLevel;
    }

    if (this.shrineHolder.visible && this.shrineHolder.children.length > 0) {
      const activeShrine = this.shrineHolder.children[0];
      if (this.shrinePop < 1 && !reducedMotion) {
        const u = this.shrinePop;
        const bounce = Math.sin(u * Math.PI) * (1 - u) * 0.24;
        const sx = SHRINE_PREVIEW_SCALE * (0.72 + 0.28 * u + bounce);
        const sy = SHRINE_PREVIEW_SCALE * (1.22 - 0.22 * u - bounce * 0.8);
        this.shrineHolder.scale.set(sx, sy, SHRINE_PREVIEW_SCALE);
        this.shrineHolder.position.y = (1 - u) * (1 - u) * 0.42;
      } else {
        this.shrineHolder.scale.setScalar(SHRINE_PREVIEW_SCALE);
        this.shrineHolder.position.y = 0;
      }
      if (!reducedMotion) {
        const flame = activeShrine.getObjectByName('flame');
        if (flame) {
          flame.scale.set(1 + Math.sin(t * 16) * 0.12, 1 + Math.sin(t * 11) * 0.2, 1);
        }
        const halo = activeShrine.getObjectByName('devotionHalo');
        if (halo) {
          const baseY = typeof halo.userData.baseY === 'number' ? halo.userData.baseY : halo.position.y;
          halo.position.y = baseY + Math.sin(t * 2.2) * 0.04;
          halo.rotation.z += dt * 0.65;
        }
        const statueHalo = activeShrine.getObjectByName('statueHalo');
        if (statueHalo) {
          const baseY = typeof statueHalo.userData.baseY === 'number' ? statueHalo.userData.baseY : statueHalo.position.y;
          statueHalo.position.y = baseY + Math.sin(t * 2.2 + 0.9) * 0.035;
          statueHalo.rotation.z += dt * 0.65;
        }
        const lavaWax = activeShrine.getObjectByName('lavaWax');
        if (lavaWax) {
          for (let i = 0; i < lavaWax.children.length; i++) {
            const blob = lavaWax.children[i];
            const baseY = typeof blob.userData.baseY === 'number' ? blob.userData.baseY : blob.position.y;
            blob.position.y = baseY + Math.sin(t * 1.6 + i * 2.1) * 0.055;
          }
        }
      } else {
        const lavaWax = activeShrine.getObjectByName('lavaWax');
        if (lavaWax) {
          for (const blob of lavaWax.children) {
            if (typeof blob.userData.baseY === 'number') blob.position.y = blob.userData.baseY;
          }
        }
      }
    }

    return Boolean(shelfInUse);
  }

  /** Frees Locker stage preview resources; GPU traversal runs while meshes are still attached. */
  dispose(disposeGpuResources: () => void) {
    this.tetherTrim.dispose();
    this.chronoPreview.dispose();
    this.disposeTetherPreviewModel();
    this.shrineHolder.clear();
    this.shrineCache.clear();
    disposeGpuResources();
    for (const entry of this.earthPreviewCache.values()) this.stage.remove(entry.holder);
    for (const entry of this.boulderPreviewCache.values()) this.stage.remove(entry.holder);
    this.previewNimbus.clear();
    this.stage.remove(this.previewNimbus);
    this.previewTether.clear();
    this.stage.remove(this.previewTether);
    this.earthPreviewCache.clear();
    this.boulderPreviewCache.clear();
    this.nimbusPreviewCache.clear();
    this.previewEarthId = null;
    this.previewBoulderId = null;
    this.previewNimbusId = null;
    this.previewShrineId = null;
    this.previewTetherId = null;
    this.previewTetherModel = null;
    this.previewTetherSpinParts = [];
    this.previewTetherSparkMats = [];
    this.previewTetherSparkles = [];
    this.previewTetherAnim = 0;
    this.stageSparkles.length = 0;
  }
}
