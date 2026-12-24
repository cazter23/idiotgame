import * as THREE from 'three';
import type { Sim, SimEvent } from '../sim/sim';
import { GRAVE_Z, GRAVE_Z_SPREAD, SHRINE_Z, toX, toY } from './coords';
import { isOutlineMaterial, toon, toonRamp } from './materials';
import { bakeStatic } from './bake';
import { PillarView } from './pillar-view';
import { NimbusView } from './nimbus-view';
import { SkyRockMarkers } from './sky-rock-markers';
import { viewOf, type Follower } from './hazards';
import type { Atmosphere } from './atmosphere';
import { setAmbientQualityForScene } from './ambient';
import { setMidgroundQualityForScene } from './midground';
import { BiomeMap } from './biomes';
import { applyGrassGust, createGrassUniforms, decayGrassGust } from './meadow';
import { buildTerrain } from './world-terrain';
import {
  buildCloudBackdrop,
  buildLandmarks,
  scatterScenery,
  scorecardIndex,
  updateCloudBatches,
  type CloudBackdrop,
  type LandmarksResult,
} from './world-scenery';
import { PerchedBirds, buildPerchPoints, type BirdFlushInfo, type PerchPoint } from './wildlife';
import { RunScars } from './scars';
import { makeGrave, makeShrine } from './models';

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
const MAX_SHRINE_RIBBONS = 32;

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
  private nimbusView = new NimbusView(this.dynamic);
  private markers = new SkyRockMarkers(this.dynamic);
  private shrineCount = 0;
  private graveCount = 0;
  private flames: THREE.Object3D[] = [];
  private spinners: THREE.Object3D[] = [];
  private shrineAccents: THREE.Object3D[] = [];
  private staticFlames: THREE.Object3D[] = [];
  private flag!: THREE.Object3D;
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
  private biomes!: BiomeMap;
  private marmots: LandmarksResult['marmots'] = [];
  private scorecardGeos: THREE.BufferGeometry[] = [];
  private birds: PerchedBirds | null = null;
  private readonly scars = new RunScars();
  private shrineRibbons: THREE.InstancedMesh | null = null;
  private ribbonAnchors: { x: number; y: number; z: number; phase: number; scale: number }[] = [];
  private readonly shrineGlowGeo = new THREE.SphereGeometry(0.19, 8, 6);
  private readonly shrineGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc46a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private dusk = 0;
  private staticDisposables: (() => void)[] = [];

  constructor(
    private scene: THREE.Scene,
    private sim: Sim,
    build = true,
  ) {
    scene.add(this.group);
    scene.add(this.dynamic);
    scene.add(this.scars.group);
    this.group.name = 'worldStatic';
    this.dynamic.name = 'worldDynamic';
    if (build) this.buildStatic();
  }

  /** Release static, dynamic and pooled GPU resources owned by this world view. */
  dispose() {
    this.disposeStatic();
    for (const f of this.followers.values()) f.dispose?.();
    this.followers.clear();
    this.pillarView.clear();
    this.nimbusView.clear();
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
    this.sim = sim;
    this.dynamic.clear();
    for (const f of this.followers.values()) f.dispose?.();
    this.followers.clear();
    this.pillarView.clear();
    this.nimbusView.clear();
    this.markers.clear();
    this.flames = [];
    this.spinners = [];
    this.shrineAccents = [];
    this.shrineCount = 0;
    this.graveCount = 0;
    this.ribbonAnchors = [];
    if (this.shrineRibbons) this.shrineRibbons.count = 0;
    this.vignettes?.reset();
    this.resetMarmots();
    this.birds?.reset();
    this.scars.clear();

    if (sim.level.id !== this.levelId) {
      this.disposeStatic();
      this.buildStatic();
    } else {
      // Reset cloud drift on same-mountain restart so clouds never drift off-mountain across sessions.
      this.cloudDrift = 0;
      this.updateClouds();
    }
  }

  private resetMarmots() {
    for (const m of this.marmots) {
      m.paddleTimer = 0;
      m.eyeCoverTimer = 0;
      m.cheerTimer = 0;
      m.cheerTier = 0;
      m.duckTimer = 0;
      m.gustReact = 0;
      if (m.paddle) m.paddle.visible = false;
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
    this.cliff = null;
    this.vignettes = null;
    this.staticFlames = [];
    this.marmots = [];
    this.scorecardGeos = [];
    this.birds = null;
    this.shrineRibbons = null;
    this.ribbonAnchors = [];
    this.cloudBackdrop = { batches: [], minX: 0, span: 1, profile: [] };
    this.cloudDrift = 0;
    this.levelId = '';
  }

  private buildStatic() {
    this.levelId = this.sim.level.id;
    this.biomes = new BiomeMap(this.sim.level.biomes, this.sim.level.visualTheme);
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
    this.flag = landmarks.flag;
    this.vignettes = landmarks.vignettes;
    this.staticFlames = landmarks.staticFlames;
    this.marmots = landmarks.marmots;
    this.scorecardGeos = landmarks.scorecardGeos;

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
        for (const m of this.marmots) {
          if (Math.abs(e.x - m.x) <= 320) {
            m.gustReact = 1;
            m.gustDir = e.dx < 0 ? -1 : 1;
          }
        }
      } else if (e.type === 'death') {
        for (const m of this.marmots) {
          if (Math.abs(e.x - m.x) > 420) continue;
          if (e.kind === 'splat' || e.kind === 'flattened') {
            m.eyeCoverTimer = 2.2;
            m.paddleTimer = 0;
            if (m.paddle) m.paddle.visible = false;
          } else {
            m.eyeCoverTimer = 0;
            const idx = scorecardIndex(this.sim.deaths, e.kind);
            if (m.paddle && this.scorecardGeos[idx]) {
              m.paddle.geometry = this.scorecardGeos[idx];
              m.paddle.visible = true;
            }
            m.paddleTimer = 2.5;
          }
        }
      } else if (e.type === 'shrine') {
        for (const m of this.marmots) {
          if (Math.abs(e.x - m.x) > 420) continue;
          m.cheerTier = e.tier ?? 1;
          m.cheerTimer = m.cheerTier >= 3 ? 2.2 : 1.5;
        }
      } else if (e.type === 'boulderLanded' || e.type === 'lightning') {
        for (const m of this.marmots) {
          if (Math.abs(e.x - m.x) <= 420) m.duckTimer = 1.0;
        }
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

  update(dt: number, t: number, alpha = 1) {
    if (!this.levelId) return;
    this.grassUniforms.breeze.value = t;
    decayGrassGust(this.grassUniforms, dt);
    this.vignettes?.update(t, this.sim);
    const sim = this.sim;
    this.scars.update(dt, sim);
    this.birds?.update(dt, t);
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
    this.nimbusView.update(sim.powers.nimbuses, sim.now, t);
    this.markers.update(sim, t);

    while (this.shrineCount < sim.shrines.length) {
      const s = sim.shrines[this.shrineCount++];
      const m = makeShrine(s.power, s.x, this.biomes, s.tier ?? 0);
      this.plant(m, s.x, toY(s.y), SHRINE_Z);
      const glow = new THREE.Mesh(this.shrineGlowGeo, this.shrineGlowMat);
      glow.name = 'lanternGlow';
      glow.position.set(0, 0.68, 0.06);
      glow.scale.setScalar(s.tier && s.tier >= 3 ? 1.25 : 1);
      glow.castShadow = false;
      glow.receiveShadow = false;
      m.add(glow);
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
          });
          const col =
            s.power === 'gust' ? 0x5bc0eb : s.power === 'earth' ? 0x7bc96f : s.power === 'nimbus' ? 0xfff0a8 : 0xffd166;
          this.shrineRibbons.setColorAt(idx, _ribbonColor.setHex(col));
          if (this.shrineRibbons.instanceColor) this.shrineRibbons.instanceColor.needsUpdate = true;
          this.shrineRibbons.count = this.ribbonAnchors.length;
        }
      }
      this.dynamic.add(m);
      const flame = m.getObjectByName('flame');
      if (flame) this.flames.push(flame);
      const spinner = m.getObjectByName('spinner');
      if (spinner) this.spinners.push(spinner);
      const halo = m.getObjectByName('devotionHalo');
      if (halo) this.shrineAccents.push(halo);
      for (const child of m.children) {
        if (child.name === 'devotionSpark') this.shrineAccents.push(child);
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
    for (const f of this.flames) {
      f.scale.set(
        (1 + Math.sin(t * 17) * 0.15) * flameScale,
        (1 + Math.sin(t * 11) * 0.25) * flameScale,
        flameScale,
      );
    }
    for (const sp of this.spinners) sp.rotation.z -= dt * 4.5;
    this.shrineGlowMat.opacity = (0.035 + dusk * 0.46) * (0.9 + 0.1 * Math.sin(t * 8.5));
    if (this.shrineRibbons && this.ribbonAnchors.length > 0) {
      const wind = sim.wind.phase === 'blow' ? sim.wind.strength : 0;
      const windDir = sim.wind.dir;
      for (let i = 0; i < this.ribbonAnchors.length; i++) {
        const a = this.ribbonAnchors[i];
        const boost = 0.22 + wind * 0.9;
        _ribbonEuler.set(
          Math.sin(t * (3.2 + wind * 3.5) + a.phase) * boost * 0.35,
          Math.sin(t * (4.4 + wind * 4.2) + a.phase) * boost,
          -0.15 + Math.sin(t * (5.1 + wind * 4.8) + a.phase * 1.7) * boost * 0.55 + windDir * wind * 0.18,
        );
        _ribbonQuat.setFromEuler(_ribbonEuler);
        _ribbonPos.set(a.x, a.y, a.z);
        _ribbonScale.setScalar(a.scale);
        _ribbonMat.compose(_ribbonPos, _ribbonQuat, _ribbonScale);
        this.shrineRibbons.setMatrixAt(i, _ribbonMat);
      }
      this.shrineRibbons.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < this.shrineAccents.length; i++) {
      const accent = this.shrineAccents[i];
      const baseY = typeof accent.userData.baseY === 'number' ? accent.userData.baseY : accent.position.y;
      const phase = typeof accent.userData.phase === 'number' ? accent.userData.phase : i * 1.3;
      accent.position.y = baseY + Math.sin(t * 2.1 + phase) * (accent.name === 'devotionSpark' ? 0.06 : 0.045);
      if (accent.name === 'devotionHalo') accent.rotation.z += dt * 0.55;
      else accent.rotation.y += dt * 1.4;
    }
    for (const f of this.staticFlames) {
      f.scale.set(
        (1 + Math.sin(t * 15) * 0.12) * (1 + dusk * 0.18),
        (1 + Math.sin(t * 10) * 0.2) * (1 + dusk * 0.18),
        (1 + Math.cos(t * 13) * 0.12) * (1 + dusk * 0.18),
      );
    }
    for (const m of this.marmots) {
      m.gustReact = m.gustReact > 0 ? Math.max(0, m.gustReact - dt / 0.85) : 0;
      m.paddleTimer = Math.max(0, m.paddleTimer - dt);
      m.eyeCoverTimer = Math.max(0, m.eyeCoverTimer - dt);
      m.cheerTimer = Math.max(0, m.cheerTimer - dt);
      m.duckTimer = Math.max(0, m.duckTimer - dt);
      const near = Math.abs(sim.gary.x - m.x) <= 380;
      const baseY = m.rig.root.userData.baseY as number;
      const baseRotY = (m.rig.root.userData.baseRotY as number) ?? m.facing * 1.23;
      const [left, right] = m.rig.arms;

      const gustEnv = m.gustReact > 0 ? Math.sin(m.gustReact * Math.PI) : 0;

      let hop = 0;
      let rotX = 0;
      let rotZ = 0;
      let headX = -0.1;
      let headY = 0;
      let leftX = -2.08;
      let rightX = -2.36;
      let leftZ = -0.12;
      let rightZ = 0.12;

      switch (m.gag) {
        case 'sketch': {
          // Scribbles notes on his clipboard, then perks up and points at the sun when Gary passes.
          const p = t * (near ? 3.2 : 2.1) + m.x * 0.01;
          leftX = near ? -1.45 : -1.15;
          leftZ = -0.35;
          rightX = near ? -2.35 + Math.sin(p) * 0.16 : -1.25 + Math.sin(p * 3.4) * 0.18;
          rightZ = near ? 0.25 : -0.18 + Math.cos(p * 3.4) * 0.12;
          headX = near ? -0.34 + Math.sin(p) * 0.08 : 0.18 + Math.sin(p * 2) * 0.05;
          headY = near ? 0.28 * m.facing : Math.sin(p) * 0.12;
          hop = near ? Math.abs(Math.sin(p)) * 0.025 : 0;
          break;
        }
        case 'practiceHop': {
          // Enthusiastic little practice jumps with his leaf cap & twig pack.
          const p = t * (near ? 5.6 : 3.6) + m.x * 0.01;
          const jump = Math.max(0, Math.sin(p));
          hop = jump * jump * (near ? 0.2 : 0.11);
          rotX = -jump * 0.14;
          leftX = -1.3 - jump * 1.15;
          rightX = -1.3 - jump * 1.15;
          leftZ = -0.22 - jump * 0.25;
          rightZ = 0.22 + jump * 0.25;
          headX = -0.18 - jump * 0.16;
          headY = Math.sin(p * 0.5) * 0.18;
          break;
        }
        case 'miniShrine': {
          // Matching red beanie beside his tiny Gary shrine: joyful double-paw cheer.
          const p = t * (near ? 5.4 : 2.8) + m.x * 0.01;
          hop = Math.abs(Math.sin(p)) * (near ? 0.08 : 0.03);
          leftX = -2.45 + Math.sin(p) * 0.34;
          rightX = -2.45 + Math.sin(p + 0.35) * 0.34;
          leftZ = -0.36;
          rightZ = 0.36;
          headX = -0.16 + Math.sin(p) * 0.12;
          headY = Math.sin(p * 0.5) * 0.22 * m.facing;
          break;
        }
        case 'honeyHeist': {
          // Clutches the stolen honey jar while ducking nervously from the orbiting bee.
          const p = t * (near ? 4.8 : 3.1) + m.x * 0.01;
          leftX = -0.88;
          rightX = -0.88;
          leftZ = 0.34;
          rightZ = -0.34;
          headX = 0.16 + Math.sin(p * 1.6) * 0.12;
          headY = Math.cos(p) * 0.42;
          rotZ = Math.sin(p * 0.8) * 0.08;
          if (m.rig.prop) {
            m.rig.prop.rotation.y = p * 1.35;
            m.rig.prop.position.y = 0.86 + Math.sin(p * 2.5) * 0.07;
          }
          break;
        }
        case 'sled': {
          // Perched on a wooden toboggan at the Ice Luge crest, rocking eagerly forward!
          const p = t * (near ? 4.4 : 2.5) + m.x * 0.01;
          const rock = Math.sin(p);
          rotX = 0.16 + rock * (near ? 0.16 : 0.09);
          hop = 0.07 + Math.max(0, rock) * 0.03;
          leftX = -2.25 + rock * 0.28;
          rightX = -2.25 - rock * 0.2;
          leftZ = -0.32;
          rightZ = 0.32;
          headX = -0.24 - rock * 0.1;
          headY = Math.sin(p * 0.5) * 0.15;
          break;
        }
        case 'staticSummit': {
          // Lightning-frizzy summit survivor shivering proudly while waving a bent mini-flag.
          const p = t * (near ? 4.8 : 3.0) + m.x * 0.01;
          const shiver = Math.sin(t * 36 + m.x) * (near ? 0.055 : 0.032);
          rotZ = shiver;
          leftX = -1.2 + Math.sin(p) * 0.18;
          leftZ = -0.18;
          rightX = -2.35 + Math.sin(p * 1.4) * 0.38;
          rightZ = 0.34 + Math.cos(p * 1.4) * 0.12;
          headX = -0.15 + Math.sin(p) * 0.08;
          headY = shiver * 1.4;
          hop = Math.abs(Math.sin(p)) * (near ? 0.045 : 0.015);
          break;
        }
        case 'snowboard': {
          // Carves side-to-side on his glacier snowboard with arms out for balance.
          const p = t * (near ? 4.2 : 2.6) + m.x * 0.01;
          const carve = Math.sin(p);
          rotZ = carve * (near ? 0.24 : 0.14);
          hop = 0.05 + Math.abs(carve) * (near ? 0.06 : 0.025);
          leftX = -1.65 + carve * 0.3;
          rightX = -1.65 - carve * 0.3;
          leftZ = -0.58;
          rightZ = 0.58;
          headX = -0.14;
          headY = carve * 0.32;
          break;
        }
        case 'marshmallow': {
          // Bobs his marshmallow stick over the tiny thermal steam vent.
          const p = t * (near ? 3.8 : 2.2) + m.x * 0.01;
          leftX = -1.1;
          leftZ = -0.2;
          rightX = -1.55 + Math.sin(p) * 0.18;
          rightZ = 0.24 + Math.cos(p * 0.5) * 0.08;
          headX = 0.14 + Math.sin(p) * 0.08;
          headY = 0.28 + Math.sin(p * 0.5) * 0.1;
          hop = near ? Math.abs(Math.sin(p)) * 0.035 : 0;
          break;
        }
        case 'auroraCheer': {
          // Holds his glowing golden lantern high toward the aurora while cheering Gary home.
          const p = t * (near ? 5.2 : 3.0) + m.x * 0.01;
          hop = Math.abs(Math.sin(p)) * (near ? 0.095 : 0.035);
          leftX = -2.25 + Math.sin(p) * 0.28;
          leftZ = -0.35;
          rightX = -2.72 + Math.sin(p * 0.7) * 0.14;
          rightZ = 0.28;
          headX = -0.32 + Math.sin(p) * 0.08;
          headY = Math.sin(p * 0.5) * 0.24 * m.facing;
          break;
        }
        default: {
          const cheer = near && m.beanie;
          const pace = cheer ? 2.35 : near ? 1.55 : 0.95;
          const p = t * 2.2 * pace + m.x * 0.01;
          const swing = cheer ? 0.32 : near ? 0.18 : 0.1;
          leftX = (cheer ? -2.45 : -2.08) + Math.sin(p) * swing;
          rightX = (cheer ? -2.45 : -2.36) + Math.sin(p + (cheer ? 0.3 : Math.PI / 2)) * swing;
          const spread = cheer ? 0.34 : near ? 0.2 : 0.12;
          leftZ = -spread - Math.sin(p * 0.5) * 0.04;
          rightZ = spread + Math.sin(p * 0.5 + 0.4) * 0.04;
          headX = -0.1 + Math.sin(p * 0.8) * (near ? 0.12 : 0.06);
          headY = Math.sin(p * 0.45) * (near ? 0.2 : 0.1) * m.facing;
          hop = cheer ? Math.abs(Math.sin(p)) * 0.05 : Math.sin(p * 0.8) * 0.012;
        }
      }

      // Startled wind lean + arm flail Easter egg when the player gusts nearby.
      if (gustEnv > 0) {
        hop += gustEnv * 0.16;
        rotZ += -m.gustDir * gustEnv * 0.36;
        leftX = THREE.MathUtils.lerp(leftX, -2.75, gustEnv);
        rightX = THREE.MathUtils.lerp(rightX, -2.75, gustEnv);
        leftZ -= gustEnv * 0.3;
        rightZ += gustEnv * 0.3;
        headX -= gustEnv * 0.25;
      }

      // Greek-chorus reactions to nearby deaths, shrines, boulder impacts and lightning.
      if (m.eyeCoverTimer > 0) {
        const cover = Math.min(1, m.eyeCoverTimer / 0.22);
        leftX = THREE.MathUtils.lerp(leftX, -2.72, cover);
        rightX = THREE.MathUtils.lerp(rightX, -2.72, cover);
        leftZ = THREE.MathUtils.lerp(leftZ, 0.62, cover);
        rightZ = THREE.MathUtils.lerp(rightZ, -0.62, cover);
        headX = THREE.MathUtils.lerp(headX, 0.22, cover);
        hop *= 1 - cover;
        rotX *= 1 - cover;
      }
      if (m.cheerTimer > 0) {
        const gilded = m.cheerTier >= 3;
        const env = Math.min(1, m.cheerTimer * 2.4);
        const boost = gilded ? 1 : 0.55;
        const p = t * (gilded ? 8.5 : 5.8) + m.x * 0.02;
        leftX = THREE.MathUtils.lerp(leftX, -2.62 + Math.sin(p) * 0.18, env * boost);
        rightX = THREE.MathUtils.lerp(rightX, -2.62 + Math.sin(p + 0.25) * 0.18, env * boost);
        leftZ = THREE.MathUtils.lerp(leftZ, -0.38, env * boost);
        rightZ = THREE.MathUtils.lerp(rightZ, 0.38, env * boost);
        headX = THREE.MathUtils.lerp(headX, -0.34 + Math.sin(p * 0.5) * 0.08, env * boost);
        headY = THREE.MathUtils.lerp(headY, Math.sin(p * 0.5) * 0.26 * m.facing, env * boost);
        hop += Math.abs(Math.sin(p)) * (gilded ? 0.15 : 0.075) * env;
        if (gilded) rotZ += Math.sin(p * 0.5) * 0.12 * env;
      }
      let duck = 0;
      if (m.duckTimer > 0) {
        duck = Math.min(1, (1 - m.duckTimer) / 0.1, m.duckTimer / 0.3);
        headX = THREE.MathUtils.lerp(headX, 0.28, duck);
        leftX = THREE.MathUtils.lerp(leftX, -0.7, duck);
        rightX = THREE.MathUtils.lerp(rightX, -0.7, duck);
        hop *= 1 - duck;
      }
      if (m.paddle) {
        const show = m.paddleTimer > 0;
        m.paddle.visible = show;
        if (show) {
          const pop = Math.min(1, (2.5 - m.paddleTimer) / 0.16);
          const bob = Math.sin(t * 14 + m.x) * 0.025;
          m.paddle.scale.setScalar(0.92 * (0.5 + 0.5 * pop));
          m.paddle.position.set(0.06 + m.facing * 0.08, 0.98 + bob, 0.12);
          m.paddle.rotation.set(0, -baseRotY, Math.sin(t * 9 + m.x) * 0.09 * pop);
        }
      }

      left.rotation.x = leftX;
      right.rotation.x = rightX;
      left.rotation.z = leftZ;
      right.rotation.z = rightZ;
      m.rig.head.rotation.x = headX;
      m.rig.head.rotation.y = headY;
      m.rig.root.position.y = baseY + hop - duck * 0.25;
      m.rig.root.rotation.set(rotX, baseRotY, rotZ);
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
