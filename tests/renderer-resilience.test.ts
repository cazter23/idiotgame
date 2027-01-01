import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { AmbientLife } from '../src/render/ambient';
import { Atmosphere } from '../src/render/atmosphere';
import { Fx, isScreenShakeEnabled, setScreenShake } from '../src/render/fx';
import { CHASM_VIEW } from '../src/render/hazards/chasm-view';
import { HALL_MONITOR_VIEW } from '../src/render/hazards/hall-monitor-view';
import { RUBBER_STAMP_VIEW } from '../src/render/hazards/rubber-stamp-view';
import { SOUL_TUBE_VIEW } from '../src/render/hazards/soul-tube-view';
import { STARLIGHT_DOME_VIEW } from '../src/render/hazards/starlight-dome-view';
import { SUN_FLARE_VIEW } from '../src/render/hazards/sun-flare-view';
import { MidgroundView } from '../src/render/midground';
import { MOUNTAIN_VIEW_KEYS, MOUNTAIN_VIEW_SPECS } from '../src/render/mountain-views';
import { Flurries } from '../src/render/panorama';
import { PillarView } from '../src/render/pillar-view';
import type { Renderer as RendererType } from '../src/render/renderer';
import { scatterScenery } from '../src/render/scenery/foreground';
import { WinterView } from '../src/render/winter-view';
import { WorldView } from '../src/render/world';
import { BiomeMap } from '../src/render/biomes';
import {
  Chasm,
  CosmicRubberStamp,
  NervousSunFlare,
  PneumaticSoulTube,
  StarlightDome,
  WingedHallMonitor,
} from '../src/sim/hazards';
import { audacity } from '../src/sim/levels/mt-audacity';
import { Sim } from '../src/sim/sim';
import { makeTestLevel } from './helpers';
import { installFakeDom, withFakeDom } from './fake-dom';

function withCssStub<T>(fn: () => Promise<T>): Promise<T> {
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
      return nextLoad(url, context);
    },
  });
  return fn().finally(() => hooks.deregister());
}

test('isScreenShakeEnabled tracks setScreenShake and gates Fx.shake', () => {
  const scene = new THREE.Scene();
  const fx = new Fx(scene);
  const prev = isScreenShakeEnabled();
  try {
    setScreenShake(true);
    assert.equal(isScreenShakeEnabled(), true);
    const sim = new Sim(makeTestLevel(), { seed: 1 });
    fx.onEvents([{ type: 'death', x: 100, y: 200, kind: 'splat', cause: 'oops' }], sim);
    assert.ok(fx.shake > 0, 'expected non-zero shake when screen shake is enabled');

    setScreenShake(false);
    assert.equal(isScreenShakeEnabled(), false);
    assert.equal(fx.shake, 0, 'expected zero shake when screen shake is disabled');

    setScreenShake(true);
    assert.equal(isScreenShakeEnabled(), true);
  } finally {
    setScreenShake(prev);
  }
});

test('Fx instanced particle pools stay bounded, add zero child meshes, and batch splats (A1)', () => {
  const scene = new THREE.Scene();
  const fx = new Fx(scene);
  const fxGroup = scene.getObjectByName('fx')!;
  const baseChildren = fxGroup.children.length;
  const puffMesh = fxGroup.getObjectByName('puffParticles') as THREE.InstancedMesh;
  const streakMesh = fxGroup.getObjectByName('streakParticles') as THREE.InstancedMesh;
  assert.ok(puffMesh?.isInstancedMesh, 'puffParticles should be an InstancedMesh');
  assert.ok(streakMesh?.isInstancedMesh, 'streakParticles should be an InstancedMesh');

  // Puff pool: spawning past capacity must clamp count at pool capacity with zero extra meshes.
  fx.puff(0, 0, 0, 600);
  assert.equal(puffMesh.count, 512, 'puffParticles should clamp at PUFF_POOL (512)');
  assert.equal(fxGroup.children.length, baseChildren, 'puffs should not allocate scene children');

  // Streak pool: spawning past capacity must clamp count at pool capacity with zero extra meshes.
  for (let i = 0; i < 50; i++) fx.gust(0, 0, 1, 0, 1);
  assert.equal(streakMesh.count, 256, 'streakParticles should clamp at STREAK_POOL (256)');
  assert.equal(fxGroup.children.length, baseChildren, 'gusts should not allocate scene children');

  // Splat batching: each splat (blob + droplets) is merged into 1 draw call (1 mesh).
  fx.splat(0, 0, 0, 'big');
  assert.equal(fxGroup.children.length, baseChildren + 1, 'merged splat should add exactly 1 mesh');

  // clear() resets active counts and frees splat geometries while keeping persistent instanced pools.
  fx.clear();
  assert.equal(puffMesh.count, 0, 'puffParticles count should reset to 0 on clear');
  assert.equal(streakMesh.count, 0, 'streakParticles count should reset to 0 on clear');
  assert.equal(fxGroup.children.length, baseChildren, 'clear should remove splats and keep instanced pools');
});

test('WorldView.rebuildStatic and MidgroundView.rebuildStatic respect deferred build and rebuild cleanly', () => {
  withFakeDom(() => {
    const sim = new Sim(makeTestLevel(), { seed: 1 });
    const biomes = new BiomeMap(sim.level.biomes, sim.level.visualTheme, sim.level.themeOverrides);
    const scene = new THREE.Scene();

    const world = new WorldView(scene, sim, false);
    const midground = new MidgroundView(scene, sim, biomes, false);

    // Deferred views must stay empty if context restores before any level is built (e.g. Title screen).
    world.rebuildStatic();
    midground.rebuildStatic(sim, biomes);
    assert.equal(world.hasLevel, false);

    // Once built, rebuildStatic must cleanly dispose and repopulate static meshes.
    world.setSim(sim);
    midground.setSim(sim, biomes);
    assert.equal(world.hasLevel, true);

    world.rebuildStatic();
    midground.rebuildStatic(sim, biomes);
    assert.equal(world.hasLevel, true);
    const worldStatic = scene.getObjectByName('worldStatic');
    assert.ok(worldStatic && worldStatic.children.length > 0, 'expected rebuilt static world children');

    world.dispose();
  });
});

test('WorldView, MidgroundView, and AmbientLife rebuild distinct custom levels sharing the same id while keeping restarts flat', () => {
  withFakeDom(() => {
    const levelA = makeTestLevel({ id: 'shared-custom-id', summitX: 1600 });
    const levelB = makeTestLevel({ id: 'shared-custom-id', summitX: 2400 });
    const simA1 = new Sim({ level: levelA, seed: 1 });
    const simA2 = new Sim({ level: levelA, seed: 2 });
    const simB = new Sim({ level: levelB, seed: 1 });

    const scene = new THREE.Scene();
    const world = new WorldView(scene, simA1);
    const midground = new MidgroundView(scene, simA1);
    const ambient = new AmbientLife(scene, simA1);

    const worldGroup = scene.getObjectByName('worldStatic')!;
    const midGroup = scene.getObjectByName('midgroundView')!;
    const worldFirstA = worldGroup.children[0];
    const midFirstA = midGroup.children[0];
    assert.ok(worldFirstA && midFirstA);

    // Restarting the same custom LevelDef keeps static terrain & midground intact.
    world.setSim(simA2);
    midground.setSim(simA2);
    ambient.setSim(simA2);
    assert.equal(worldGroup.children[0], worldFirstA, 'same custom level restart should reuse static world');
    assert.equal(midGroup.children[0], midFirstA, 'same custom level restart should reuse static midground');

    // Switching to another custom LevelDef with the same id must rebuild 3D terrain & midground.
    world.setSim(simB);
    midground.setSim(simB);
    ambient.setSim(simB);
    assert.notEqual(worldGroup.children[0], worldFirstA, 'distinct custom level with same id must rebuild WorldView');
    assert.notEqual(midGroup.children[0], midFirstA, 'distinct custom level with same id must rebuild MidgroundView');

    // Campaign mountain restarts (fresh LevelDef from buildLevel) must still skip rebuilds.
    const camp1 = new Sim({ levelId: 'tutorial', seed: 1 });
    const camp2 = new Sim({ levelId: 'tutorial', seed: 2 });
    world.setSim(camp1);
    midground.setSim(camp1);
    const campWorldFirst = worldGroup.children[0];
    const campMidFirst = midGroup.children[0];
    world.setSim(camp2);
    midground.setSim(camp2);
    assert.equal(worldGroup.children[0], campWorldFirst, 'campaign restart should reuse static WorldView');
    assert.equal(midGroup.children[0], campMidFirst, 'campaign restart should reuse static MidgroundView');

    world.dispose();
  });
});

test('every MountainViewSpec loads lazily and disposes cleanly from the scene without leaking roots or lifted hats', async () => {
  await withFakeDom(async () => {
    const scene = new THREE.Scene();
    for (const key of MOUNTAIN_VIEW_KEYS) {
      const before = scene.children.length;
      const view = await MOUNTAIN_VIEW_SPECS[key].load(scene);
      assert.ok(scene.children.length > before, `expected ${key} view to mount onto scene`);
      view.dispose?.();
      assert.equal(scene.children.length, before, `expected ${key} view dispose() to detach its root from scene`);
    }

    // WinterView.dispose() must restore a lifted hat so Gary's beanie isn't stranded floating after teardown.
    const winter = new WinterView(scene);
    const hat = new THREE.Object3D();
    hat.position.y = 0.5;
    (winter as unknown as { liftedHat?: { hat: THREE.Object3D; y: number } }).liftedHat = { hat, y: 0.15 };
    winter.dispose();
    assert.equal(hat.position.y, 0.15);
    assert.equal(scene.children.length, 0);
  });
});

test('review-diff regressions: Fx.dispose isolation and Casual->Sprint story field teardown', async () => {
  const dom = installFakeDom();
  try {
    // 1) Fx.dispose() detaches cleanly and does not corrupt shared base geometries for a later Fx instance.
    const scene = new THREE.Scene();
    const fx1 = new Fx(scene);
    fx1.puff(0, 0, 0, 4);
    fx1.splat(0, 0, 0, 'small');
    fx1.dispose();
    assert.equal(scene.getObjectByName('fx'), undefined, 'Fx.dispose() should remove its group from the scene');
    const fx2 = new Fx(scene);
    fx2.puff(1, 2, 0, 3);
    const puffMesh = scene.getObjectByName('fx')!.getObjectByName('puffParticles') as THREE.InstancedMesh;
    assert.equal(puffMesh.count, 3);
    assert.ok(puffMesh.geometry.getAttribute('position'), 'subsequent Fx instance keeps valid geometry attributes');
    fx2.dispose();

    // 2) Casual -> Sprint on mt-sizzle (hasStoryCamp without hasDynamicCamp) must tear down story field & discoveries.
    const worldScene = new THREE.Scene();
    const casualSizzle = new Sim({ levelId: 'mt-sizzle', mode: 'casual', seed: 11 });
    const world = new WorldView(worldScene, casualSizzle);
    await world.ensureStoryField();
    assert.ok(world.field, 'casual mt-sizzle should mount its story field');
    assert.ok(world.discoveries.length > 0, 'casual mt-sizzle should register discoveries');
    world.setSim(new Sim({ levelId: 'mt-sizzle', mode: 'sprint', seed: 11 }));
    await world.ensureStoryField();
    assert.equal(world.field, undefined, 'switching mt-sizzle from Casual to Sprint must dispose story field');
    assert.equal(world.discoveries.length, 0, 'switching mt-sizzle from Casual to Sprint must clear discoveries');
    world.dispose();
  } finally {
    dom.restore();
  }
});

test('Audacity hazard followers follow (sim, dt, t) signature and animate across increasing t', () => {
  withFakeDom(() => {
    const sim = new Sim({ levelId: 'mt-audacity', seed: 7 });
    const stamp = sim.hazards.find((h): h is CosmicRubberStamp => h instanceof CosmicRubberStamp)!;
    const tube = sim.hazards.find((h): h is PneumaticSoulTube => h instanceof PneumaticSoulTube)!;
    const monitor = sim.hazards.find((h): h is WingedHallMonitor => h instanceof WingedHallMonitor)!;
    const dome =
      sim.hazards.find((h): h is StarlightDome => h instanceof StarlightDome) ??
      new StarlightDome(sim, { x: 500, y: 500, radius: 140 });
    const flare = sim.hazards.find((h): h is NervousSunFlare => h instanceof NervousSunFlare)!;
    assert.ok(stamp && tube && monitor && dome && flare, 'expected all 5 Audacity hazard types');

    // Rubber stamp: bounce squash must use sim.now (not t * 1000) and telegraph wobble must use t.
    const stampFollower = RUBBER_STAMP_VIEW.follow!(stamp);
    stamp.state = 'telegraph';
    stamp.telegraphProgress = 0.8;
    sim.now = 5000;
    stamp.lastBounceAt = 4940;
    stampFollower.update(sim, 1 / 60, 0.25, 1);
    const headAtA = stampFollower.object.children.find((c): c is THREE.Group => c instanceof THREE.Group)!;
    const squashA = headAtA.scale.y;
    const xA = headAtA.position.x;
    assert.ok(Math.abs(squashA - 1) > 0.01, `expected bounce squash from sim.now, got scale.y=${squashA}`);
    // Advance t while holding sim.now/lastBounceAt steady: wobble moves with t while squash stays tied to sim.now.
    stampFollower.update(sim, 1 / 60, 0.28, 1);
    assert.notEqual(headAtA.position.x, xA, 'rubber stamp telegraph wobble must advance with t');
    assert.equal(headAtA.scale.y, squashA, 'rubber stamp bounce squash must track sim.now, not t');
    // Advance sim.now past bounce window (0.45 s): squash returns to 1 regardless of small t.
    sim.now = 6000;
    stampFollower.update(sim, 1 / 60, 0.05, 1);
    assert.equal(headAtA.scale.y, 1, 'rubber stamp squash must settle once sim.now passes bounce window');
    stampFollower.dispose?.();

    // Soul tube: suction ring phase & shader uTime advance with t while dt stays constant.
    const tubeFollower = SOUL_TUBE_VIEW.follow!(tube);
    tubeFollower.update(sim, 1 / 60, 0.1, 1);
    const rejectPipe = tubeFollower.object.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const uTimeA = rejectPipe.material.uniforms.uTime.value;
    tubeFollower.update(sim, 1 / 60, 1.4, 1);
    assert.equal(rejectPipe.material.uniforms.uTime.value, 1.4, 'soul tube uTime must read t (3rd arg)');
    assert.notEqual(rejectPipe.material.uniforms.uTime.value, uTimeA);
    tubeFollower.dispose?.();

    // Hall monitor: wing flap rotates with t while dt stays constant.
    const monFollower = HALL_MONITOR_VIEW.follow!(monitor);
    monFollower.update(sim, 1 / 60, 0.05, 1);
    const wingL = monFollower.object.children[5] as THREE.Object3D;
    const rotA = wingL.rotation.x;
    monFollower.update(sim, 1 / 60, 0.2, 1);
    assert.notEqual(wingL.rotation.x, rotA, 'hall monitor wings must animate across increasing t');
    monFollower.dispose?.();

    // Starlight dome: astrolabe ring rotates with t while dt stays constant.
    const domeFollower = STARLIGHT_DOME_VIEW.follow!(dome);
    domeFollower.update(sim, 1 / 60, 0.2, 1);
    const ringOuter = domeFollower.object.children[1] as THREE.Mesh;
    const zA = ringOuter.rotation.z;
    domeFollower.update(sim, 1 / 60, 1.2, 1);
    assert.notEqual(ringOuter.rotation.z, zA, 'starlight dome ring must rotate across increasing t');
    domeFollower.dispose?.();

    // Sun flare: telegraph shimmer opacity pulses with t while dt stays constant.
    const flareFollower = SUN_FLARE_VIEW.follow!(flare);
    flare.phase = 'telegraph';
    flare.intensity = 0.5;
    flareFollower.update(sim, 1 / 60, 0.02, 1);
    const sigilCore = flareFollower.object.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const opA = sigilCore.material.opacity;
    flareFollower.update(sim, 1 / 60, 0.16, 1);
    assert.notEqual(sigilCore.material.opacity, opA, 'sun flare sigil must pulse across increasing t');
    flareFollower.dispose?.();
  });
});

test('Renderer context restore refreshes MountainPresentations, preserves colorblindSafe, and resets fogDensity', async () => {
  await withCssStub(async () => {
    const { Renderer } = await import('../src/render/renderer');
    withFakeDom(() => {
      const baseSim = new Sim({ levelId: 'mt-blunder', seed: 3 });
      const fake = Object.create(Renderer.prototype) as Record<string, unknown>;
      let refreshedWith: Sim | null = null;
      fake.disposed = false;
      fake.contextLost = true;
      fake.sim = baseSim;
      fake.world = { hasLevel: true, applyAtmosphere() {}, setReducedMotion() {}, setQuality() {} };
      fake.quality = 'high';
      fake.fpsMode = 'off';
      fake.fps = null;
      fake.midground = { applyAtmosphere() {} };
      fake.ambient = { applyAtmosphere() {} };
      fake.panorama = { update() {}, setReduceFlashes() {}, setReducedMotion() {} };
      fake.snow = { update() {} };
      fake.sunView = { update() {}, setReduceFlashes() {}, setReducedMotion() {} };
      fake.sky = { paint() {} };
      fake.fog = new THREE.Fog(0xc4e5fb, 54, 340);
      fake.hemi = new THREE.HemisphereLight();
      const sun = new THREE.DirectionalLight();
      sun.shadow.mapSize.set(1024, 1024);
      fake.sun = sun;
      fake.camTarget = new THREE.Vector3();
      fake.sunCenter = new THREE.Vector3();
      fake.shadowSnap = { snap: (v: THREE.Vector3) => v };
      fake.atmo = new Atmosphere(baseSim.level.summitX, baseSim.level.start.x, baseSim.level.visualTheme);
      fake.activePresentations = [];
      fake.stormMood = 0;
      fake.stormSkyTint = new THREE.Color();
      fake.stormFogTint = new THREE.Color();
      fake.camera = new THREE.PerspectiveCamera();
      fake.t = 0;
      fake.reducedMotion = false;
      fake.colorblindSafe = false;
      fake.editorCamera = null;
      fake.dangerInnerMat = new THREE.MeshBasicMaterial({ color: 0xff4747 });
      fake.reticleMat = new THREE.MeshBasicMaterial();
      fake.reticleSoftMat = new THREE.MeshBasicMaterial();
      fake.reticleMat2 = new THREE.MeshBasicMaterial();
      fake.reticleSoftMat2 = new THREE.MeshBasicMaterial();
      fake.gary = { setReducedMotion() {} };
      fake.fx = { setSplatsVisible() {} };
      fake.hideContextNotice = () => {};
      const restoreOrder: string[] = [];
      fake.disposeMountainViews = () => {
        restoreOrder.push('dispose');
        fake.activePresentations = [];
      };
      fake.rebuildAfterContextRestore = () => {
        restoreOrder.push('rebuild');
      };
      fake.ensureMountainView = () => Promise.resolve();
      fake.refreshActivePresentations = (s: Sim) => {
        restoreOrder.push('refresh');
        refreshedWith = s;
        fake.activePresentations = [{ id: 'stub' }];
      };

      // Context restore must re-populate activePresentations BEFORE rebuildAfterContextRestore renders the first frame.
      (fake as unknown as { restoreAfterContextLost(): void }).restoreAfterContextLost();
      assert.equal(refreshedWith, baseSim);
      assert.equal((fake.activePresentations as unknown[]).length, 1);
      assert.deepEqual(restoreOrder, ['dispose', 'refresh', 'rebuild']);

      // colorblindSafe amber danger color must survive applyAtmosphere().
      const prevLocation = (globalThis as { location?: unknown }).location;
      (globalThis as { location?: { search: string } }).location = { search: '' };
      try {
        const r = fake as unknown as RendererType;
        r.applyDisplaySettings({
          graphicsQuality: 'high',
          cartoonSplats: true,
          dangerLines: true,
          aimReticle: true,
          performanceOverlay: 'off',
          colorblindSafe: true,
        });
        (fake as unknown as { applyAtmosphere(dt: number): void }).applyAtmosphere(1 / 60);
        assert.equal((fake.dangerInnerMat as THREE.MeshBasicMaterial).color.getHex(), 0xffb52e);
        r.applyDisplaySettings({
          graphicsQuality: 'high',
          cartoonSplats: true,
          dangerLines: true,
          aimReticle: true,
          performanceOverlay: 'off',
          colorblindSafe: false,
        });
        (fake as unknown as { applyAtmosphere(dt: number): void }).applyAtmosphere(1 / 60);
        assert.notEqual((fake.dangerInnerMat as THREE.MeshBasicMaterial).color.getHex(), 0xffb52e);
      } finally {
        if (prevLocation === undefined) delete (globalThis as { location?: unknown }).location;
        else (globalThis as { location?: unknown }).location = prevLocation;
      }

      // fogDensity override from a custom level must reset to defaults (respecting editorCamera zoom) on campaign levels.
      fake.sim = new Sim(makeTestLevel({ themeOverrides: { fogDensity: 0.01 } }), { seed: 1 });
      (fake as unknown as { applyAtmosphere(dt: number): void }).applyAtmosphere(1 / 60);
      assert.equal((fake.fog as THREE.Fog).near, 900);
      assert.equal((fake.fog as THREE.Fog).far, 1600);

      fake.sim = baseSim;
      (fake as unknown as { applyAtmosphere(dt: number): void }).applyAtmosphere(1 / 60);
      assert.equal((fake.fog as THREE.Fog).near, 54);
      assert.equal((fake.fog as THREE.Fog).far, 340);

      fake.editorCamera = { x: 0, y: 0, zoom: 0.5 };
      (fake as unknown as { applyAtmosphere(dt: number): void }).applyAtmosphere(1 / 60);
      assert.equal((fake.fog as THREE.Fog).near, 54 + 25);
      assert.equal((fake.fog as THREE.Fog).far, 340 + 25);
    });
  });
});

test('GPU/DOM resource teardown: PillarView.clear, Flurries.dispose, FpsMeter.dispose, Chasm drop-panel, Renderer.dispose', async () => {
  await withCssStub(async () => {
    const { FpsMeter } = await import('../src/render/fps-meter');
    const { Renderer } = await import('../src/render/renderer');
    withFakeDom(() => {
      // PillarView.clear() disposes coopRingMat.
      const pillarParent = new THREE.Group();
      const pv = new PillarView(pillarParent);
      const sim = new Sim(makeTestLevel(), { seed: 2 });
      sim.powers.cast('earth', { kind: 'spot', x: 200, y: 1680 });
      const pillar = sim.powers.pillars[0];
      assert.ok(pillar, 'expected a cast Earth Pillar');
      pv.update([pillar], 0, 1);
      const entries = (pv as unknown as { pillars: Map<number, { coopRingMat: THREE.Material }> }).pillars;
      const entry = entries.get(pillar.id)!;
      let ringDisposed = 0;
      const origRingDispose = entry.coopRingMat.dispose.bind(entry.coopRingMat);
      entry.coopRingMat.dispose = () => {
        ringDisposed++;
        origRingDispose();
      };
      pv.clear();
      assert.equal(ringDisposed, 1, 'PillarView.clear() must dispose coopRingMat');

      // Flurries.dispose() disposes geometry, material, CanvasTexture, and detaches from scene.
      const flurryScene = new THREE.Scene();
      const flurries = new Flurries(flurryScene);
      assert.equal(flurryScene.children.length, 1);
      const points = flurryScene.children[0] as THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
      let geoD = 0;
      let matD = 0;
      let texD = 0;
      points.geometry.addEventListener('dispose', () => geoD++);
      points.material.addEventListener('dispose', () => matD++);
      points.material.map!.addEventListener('dispose', () => texD++);
      flurries.dispose();
      assert.equal(geoD, 1);
      assert.equal(matD, 1);
      assert.equal(texD, 1);
      assert.equal(flurryScene.children.length, 0);

      // FpsMeter.dispose() removes its overlay element from the container.
      const container = document.createElement('div');
      const meter = new FpsMeter(container);
      assert.equal(container.children.length, 1);
      meter.dispose();
      assert.equal(container.children.length, 0);

      // Chasm drop-panel follower disposes both leafGeo and its outline hull geometry.
      const chasm = new Chasm(sim, { x1: 300, x2: 520, topY: 1800, floorY: 2050, dropPanelWidth: 80 });
      const chasmFollower = CHASM_VIEW.follow!(chasm);
      let leafOutlineDisposed = 0;
      const leftLeaf = chasmFollower.object.children[1] as THREE.Group;
      const leftMesh = leftLeaf.children[0] as THREE.Mesh;
      const outlineChild = leftMesh.getObjectByName('outline') as THREE.Mesh;
      assert.ok(outlineChild?.geometry, 'expected drop-panel leaf outline mesh');
      outlineChild.geometry.addEventListener('dispose', () => leafOutlineDisposed++);
      chasmFollower.dispose?.();
      assert.equal(leafOutlineDisposed, 1, 'Chasm drop-panel dispose() must dispose leaf outline geometry');

      // Renderer.dispose() calls dispose() on all owned subsystems, shadow map, and FpsMeter.
      const calls: string[] = [];
      const spy = (name: string) => ({
        dispose() {
          calls.push(name);
        },
      });
      const fakeRenderer = Object.create(Renderer.prototype) as Record<string, unknown>;
      fakeRenderer.disposed = false;
      fakeRenderer.disposeMountainViews = () => calls.push('mountainViews');
      fakeRenderer.fx = spy('fx');
      fakeRenderer.world = spy('world');
      fakeRenderer.panorama = spy('panorama');
      fakeRenderer.snow = spy('snow');
      fakeRenderer.midground = spy('midground');
      fakeRenderer.ambient = spy('ambient');
      fakeRenderer.sunView = spy('sunView');
      fakeRenderer.ghost = spy('ghost');
      fakeRenderer.souvenirs = spy('souvenirs');
      fakeRenderer.gary = spy('gary');
      fakeRenderer.disposeDoubleBookingViews = () => calls.push('doubleBooking');
      fakeRenderer.sun = { shadow: { map: spy('shadowMap') } };
      fakeRenderer.fps = spy('fps');
      fakeRenderer.sky = { texture: spy('skyTex') };
      fakeRenderer.dangerDashesOuter = { geometry: spy('dOutGeo'), dispose: () => calls.push('dOut') };
      fakeRenderer.dangerDashesInner = spy('dIn');
      fakeRenderer.dangerOuterMat = spy('dOutMat');
      fakeRenderer.dangerInnerMat = spy('dInMat');
      const emptyGroup = new THREE.Group();
      fakeRenderer.aim = emptyGroup;
      fakeRenderer.aim2 = emptyGroup;
      fakeRenderer.reticle = emptyGroup;
      fakeRenderer.reticle2 = emptyGroup;
      fakeRenderer.hideContextNotice = () => {};
      fakeRenderer.renderer = {
        domElement: { removeEventListener() {}, remove() {} },
        dispose: () => calls.push('webgl'),
      };
      (fakeRenderer as unknown as RendererType).dispose();
      for (const expected of ['panorama', 'snow', 'midground', 'ambient', 'sunView', 'ghost', 'souvenirs', 'shadowMap', 'fps']) {
        assert.ok(calls.includes(expected), `Renderer.dispose() must dispose ${expected}`);
      }
      assert.equal((fakeRenderer.sun as { shadow: { map: unknown } }).shadow.map, null);
      assert.equal(fakeRenderer.fps, null);
    });
  });
});

test('celestial foreground foliage ignores Mt. Audacity clearSpans on custom courses without level.audacity', () => {
  withFakeDom(() => {
    const span = audacity.clearSpans[0];
    const customSim = new Sim(
      makeTestLevel({
        visualTheme: 'celestial',
        surface: [
          { x: span.x1 - 400, y: 1200 },
          { x: span.x1 - 400, y: 1800 },
          { x: span.x2 + 400, y: 1800 },
          { x: span.x2 + 400, y: 1200 },
        ],
        start: { x: span.x1 + 20, y: 1770 },
        summitX: span.x2 - 20,
        biomes: { alpineX: span.x2 + 100, ridgeX: span.x2 + 200, blend: 50 },
      }),
      { seed: 5 },
    );
    const decor = new THREE.Group();
    const clutter = new THREE.Group();
    const biomes = new BiomeMap(customSim.level.biomes, customSim.level.visualTheme);
    scatterScenery(customSim, biomes, decor, clutter);
    assert.ok(clutter.children.length > 0, 'expected celestial foreground pebbles inside clearSpan when level.audacity is absent');
  });
});
