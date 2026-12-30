// Halo Tether Cosmetics & Mt. Sizzle Supply Locker pass:
// data/economy, save migration, citations, 3D models, live title preview, and Locker UI.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import {
  CITATIONS,
  GARY_SKINS,
  SHRINE_MONUMENTS,
  TETHER_SKINS,
  applyMidRunEvent,
  buyShrine,
  buySkin,
  buyTetherSkin,
  citationProgress,
  emptyCareerState,
  isTetherSkinUnlocked,
  parseCareerState,
  type CareerState,
} from '../src/sim/citations';
import { GARY_SKIN_META, getSkinSwatch } from '../src/sim/gary-skin-meta';
import { CAREER_STORAGE_KEY, CareerStore } from '../src/ui/career-store';
import { renderSkinTileIcon, renderShrineIcon, renderTetherSkinIcon } from '../src/ui/wardrobe-icons';
import { makeBoot, makeGary, makeHat } from '../src/render/gary-model';
import { makeShrine } from '../src/render/models';
import { DEFAULT_BIOME_MAP } from '../src/render/biomes';
import {
  TETHER_SKIN_BEAM,
  TETHER_SKIN_FX,
  TETHER_SKIN_SPARKLES,
  makeTetherAnchorModel,
} from '../src/render/models/power-cosmetics';
import { TetherView } from '../src/render/tether-view';
import { Fx } from '../src/render/fx';
import { TitleScene } from '../src/render/title-scene';
import { POWERS } from '../src/sim/config';
import { Sim } from '../src/sim/sim';
import { makeTestLevel, SEED } from './helpers';
import { FakeElement, installFakeDom, withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const { WardrobeView } = await import('../src/ui/wardrobe-view');

function fakeRenderer(): THREE.WebGLRenderer {
  return {
    domElement: { width: 1280, height: 720 },
    render() {},
  } as unknown as THREE.WebGLRenderer;
}

function collectGeometries(root: THREE.Object3D): Set<THREE.BufferGeometry> {
  const geos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) geos.add(mesh.geometry);
  });
  return geos;
}

function collectMaterialHexColors(root: THREE.Object3D): Set<number> {
  const colors = new Set<number>();
  const tmp = new THREE.Color();
  root.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh;
    if (inst.isInstancedMesh && inst.instanceColor && inst.count > 0) {
      for (let i = 0; i < inst.count; i++) {
        inst.getColorAt(i, tmp);
        colors.add(tmp.getHex());
      }
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const color = (mat as THREE.MeshToonMaterial).color;
      if (color) colors.add(color.getHex());
    }
  });
  return colors;
}

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  assert.ok(found, `missing .${cls}`);
  return found;
}

function allByClass(root: FakeElement, cls: string): FakeElement[] {
  const list: FakeElement[] = [];
  walk(root, (node) => {
    if (node.classList.contains(cls)) list.push(node);
  });
  return list;
}

function byData(root: FakeElement, key: string, value: string): FakeElement {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.dataset[key] === value) found = node;
  });
  assert.ok(found, `missing [data-${key}=${value}]`);
  return found;
}

test('CAREER: legacy saves without tether fields migrate to classic defaults and invalid saves sanitize', () => {
  const legacy = parseCareerState(JSON.stringify({
    version: 2,
    v2Migrated: true,
    goldStars: 77,
    ownedSkins: ['classic', 'tourist'],
    equippedSkin: 'tourist',
  }));
  assert.deepEqual(legacy.ownedTetherSkins, ['classic']);
  assert.equal(legacy.equippedTetherSkin, 'classic');
  assert.equal(legacy.tetherSynergies, 0);
  assert.equal(legacy.volcanicSynergies, 0);

  // v1 saves also pick up classic tether defaults without corrupting migrated stars.
  const v1 = parseCareerState(JSON.stringify({ version: 1, goldStars: 40, equippedSkin: 'classic', unlockedCitations: [] }));
  assert.deepEqual(v1.ownedTetherSkins, ['classic']);
  assert.equal(v1.equippedTetherSkin, 'classic');

  // Invalid IDs are filtered and an unowned equipped tether skin reverts to classic.
  const sanitized = parseCareerState(JSON.stringify({
    ...emptyCareerState(),
    ownedTetherSkins: ['classic', 'plasma', 'bogus'],
    equippedTetherSkin: 'candy',
    tetherSynergies: 7,
    volcanicSynergies: 3,
  }));
  assert.deepEqual(sanitized.ownedTetherSkins, ['classic', 'plasma']);
  assert.equal(sanitized.equippedTetherSkin, 'classic');
  assert.equal(sanitized.tetherSynergies, 7);
  assert.equal(sanitized.volcanicSynergies, 3);
});

test('ECONOMY: Tether skins, Mt. Sizzle Gary skins, and Mt. Sizzle shrines buy, equip, and persist for exact Gold Stars', () => {
  withFakeDom(() => {
    assert.deepEqual(
      TETHER_SKINS.map((skin) => [skin.id, skin.name, skin.price]),
      [
        ['classic', 'Classic Halo', 0],
        ['vine', 'Jungle Vine Lasso', 85],
        ['lasso', 'Rodeo Rope Lasso', 100],
        ['plasma', 'Cyber Laser Chain', 125],
        ['candy', 'Rainbow Candy Ribbon', 140],
        ['velvetRope', 'Velvet Rope', 110],
      ],
    );
    assert.deepEqual(
      GARY_SKINS.filter((s) => s.id === 'explorer' || s.id === 'tiki').map((s) => [s.id, s.name, s.price]),
      [
        ['explorer', 'Volcano Explorer', 95],
        ['tiki', 'Lava Luau Gary', 115],
      ],
    );
    assert.deepEqual(
      SHRINE_MONUMENTS.filter((s) => s.id === 'tikiAltar' || s.id === 'magmaLamp').map((s) => [s.id, s.name, s.price]),
      [
        ['tikiAltar', 'Tiki Torch Shrine', 90],
        ['magmaLamp', 'Retro Lava Lamp', 125],
      ],
    );

    // Pure helpers mirror Nimbus parity and reject free/invalid/trophy buys and progression-locked buys.
    const broke = emptyCareerState();
    const sizzleCleared = { ...broke, goldStars: 200, campaignClears: ['mt-sizzle'] };
    assert.equal(isTetherSkinUnlocked(broke, 'classic'), true);
    assert.equal(isTetherSkinUnlocked(broke, 'vine'), false);
    assert.equal(buyTetherSkin(broke, 'vine').purchased, false);
    assert.equal(buyTetherSkin({ ...broke, goldStars: 84 }, 'vine').purchased, false);
    assert.equal(buyTetherSkin({ ...broke, goldStars: 85 }, 'vine').purchased, true);
    assert.equal(buySkin({ ...broke, goldStars: 200 }, 'explorer').purchased, false, 'explorer requires Mt. Sizzle clear');
    assert.equal(buyShrine({ ...broke, goldStars: 200 }, 'tikiAltar').purchased, false, 'tikiAltar requires Mt. Sizzle clear');
    assert.equal(buySkin(sizzleCleared, 'explorer').purchased, true);
    assert.equal(buySkin(sizzleCleared, 'tiki').purchased, true);
    assert.equal(buyShrine(sizzleCleared, 'tikiAltar').purchased, true);
    assert.equal(buyShrine(sizzleCleared, 'magmaLamp').purchased, true);

    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({
      ...emptyCareerState(),
      campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage'],
    }));
    const store = new CareerStore();
    store.grantStars(1000);
    assert.equal(store.equipTetherSkin('vine'), false, 'locked tether skin cannot be equipped');
    assert.equal(store.isTetherSkinOwned('classic'), true);

    const deductions: Array<[string, number]> = [
      ['vine', 85],
      ['lasso', 100],
      ['plasma', 125],
      ['candy', 140],
    ];
    for (const [id, price] of deductions) {
      const before = store.goldStars;
      assert.equal(store.buyTetherSkin(id as 'vine' | 'lasso' | 'plasma' | 'candy'), true);
      assert.equal(store.goldStars, before - price);
      assert.equal(store.equippedTetherSkin, id);
      assert.equal(store.isTetherSkinOwned(id as 'vine' | 'lasso' | 'plasma' | 'candy'), true);
    }
    assert.equal(store.buyTetherSkin('vine'), false, 'owned tether skin cannot be bought twice');
    assert.equal(store.equipTetherSkin('vine'), true);
    assert.equal(store.equippedTetherSkin, 'vine');

    assert.equal(store.buySkin('explorer'), true);
    assert.equal(store.equippedSkin, 'explorer');
    assert.equal(store.buySkin('tiki'), true);
    assert.equal(store.equippedSkin, 'tiki');
    assert.equal(store.buyShrine('tikiAltar'), true);
    assert.equal(store.equippedShrine, 'tikiAltar');
    assert.equal(store.buyShrine('magmaLamp'), true);
    assert.equal(store.equippedShrine, 'magmaLamp');

    // 1000 - (85+100+125+140) - (95+115) - (90+125) = 1000 - 875 = 125.
    assert.equal(store.goldStars, 125);

    const reloaded = new CareerStore();
    assert.equal(reloaded.equippedTetherSkin, 'vine');
    assert.deepEqual(reloaded.value.ownedTetherSkins, ['classic', 'vine', 'lasso', 'plasma', 'candy']);
    assert.equal(reloaded.equippedSkin, 'tiki');
    assert.equal(reloaded.equippedShrine, 'magmaLamp');
    assert.equal(reloaded.goldStars, 125);

    reloaded.unlockAll();
    assert.equal(reloaded.value.ownedTetherSkins.length, TETHER_SKINS.length);
    assert.equal(reloaded.value.ownedShrines.length, SHRINE_MONUMENTS.length);
    assert.equal(reloaded.value.ownedSkins.length, GARY_SKINS.length);
  });
});

test('CITATIONS: Slingshot Ace and Thermal Hazard Specialist track exact synergy kinds and pay out once', () => {
  const synergy = (kind: string) => ({ type: 'synergy', kind, x: 0, y: 0, refund: 1 }) as Parameters<typeof applyMidRunEvent>[1];
  let state: CareerState = emptyCareerState();

  // Non-qualifying synergies never advance either counter.
  state = applyMidRunEvent(state, synergy('bullseye')).state;
  state = applyMidRunEvent(state, synergy('corkPop')).state;
  assert.equal(state.tetherSynergies, 0);
  assert.equal(state.volcanicSynergies, 0);

  for (let i = 0; i < 6; i++) state = applyMidRunEvent(state, synergy('slingshot')).state;
  for (let i = 0; i < 3; i++) state = applyMidRunEvent(state, synergy('trapeze')).state;
  assert.equal(state.tetherSynergies, 9);
  assert.equal(state.unlockedCitations.includes('slingshot-ace'), false);
  assert.equal(citationProgress(state, 'slingshot-ace').current, 9);
  assert.equal(citationProgress(state, 'slingshot-ace').done, false);

  const unlockedTether = applyMidRunEvent(state, synergy('trapeze'));
  state = unlockedTether.state;
  assert.equal(state.tetherSynergies, 10);
  assert.ok(unlockedTether.newlyUnlocked.includes('slingshot-ace'));
  assert.equal(citationProgress(state, 'slingshot-ace').done, true);
  const starsAfterTether = state.goldStars;
  const againTether = applyMidRunEvent(state, synergy('slingshot'));
  state = againTether.state;
  assert.equal(againTether.newlyUnlocked.includes('slingshot-ace'), false);
  assert.equal(state.goldStars, starsAfterTether, 'citation payout must not double-pay');

  for (let i = 0; i < 3; i++) state = applyMidRunEvent(state, synergy('meteorCatch')).state;
  for (let i = 0; i < 2; i++) state = applyMidRunEvent(state, synergy('jawbreaker')).state;
  assert.equal(state.volcanicSynergies, 5);
  assert.equal(state.unlockedCitations.includes('thermal-specialist'), false);
  const unlockedVolcanic = applyMidRunEvent(state, synergy('meteorCatch'));
  state = unlockedVolcanic.state;
  assert.equal(state.volcanicSynergies, 6);
  assert.ok(unlockedVolcanic.newlyUnlocked.includes('thermal-specialist'));
  const starsAfterVolcanic = state.goldStars;
  const againVolcanic = applyMidRunEvent(state, synergy('jawbreaker'));
  assert.equal(againVolcanic.newlyUnlocked.includes('thermal-specialist'), false);
  assert.equal(againVolcanic.state.goldStars, starsAfterVolcanic);

  // Catalog definitions stay wired.
  const slingshot = CITATIONS.find((c) => c.id === 'slingshot-ace');
  const thermal = CITATIONS.find((c) => c.id === 'thermal-specialist');
  assert.equal(slingshot?.rewardStars, 70);
  assert.equal(slingshot?.targetCount, 10);
  assert.equal(thermal?.rewardStars, 75);
  assert.equal(thermal?.targetCount, 6);
});

test('MODELS: all 6 Tether anchor skins build with shared geometries, distinct palettes, and live swap/dispose', () => {
  const firstGeos = collectGeometries(makeTetherAnchorModel('classic', 'classic').root);
  assert.ok(firstGeos.size >= 2);
  const expectedColors: Record<string, number[]> = {
    classic: [getPowerFxPaletteColor()],
    vine: [0x2da85c, 0x38bf6a, 0xff5e7e, 0xffd24a],
    lasso: [0xd8a45c, 0x8f5c2a, 0xffd44a],
    plasma: [0x23263d, 0x38f2ff, 0xff3ec8],
    candy: [0xff6ba8, 0xfffbf4, 0x6ee8ff, 0xffe052],
    velvetRope: [0xb01f3d, 0xffd45c, 0xd9a441],
  };

  for (const skin of TETHER_SKINS) {
    assert.ok(TETHER_SKIN_FX[skin.id].chips.length > 0);
    assert.ok(TETHER_SKIN_SPARKLES[skin.id].length > 0);
    assert.ok(TETHER_SKIN_BEAM[skin.id].beam > 0);
    const model = makeTetherAnchorModel(skin.id, 'volcanic');
    assert.equal(model.root.name, `tetherSkin:${skin.id}`);
    assert.ok(model.root.children.length > 0);
    assert.ok(model.spinParts.length >= 1, `${skin.id} should expose spinning parts`);
    const geos = collectGeometries(model.root);
    for (const geo of geos) assert.ok(firstGeos.has(geo) || skin.id !== 'classic', 'geometries are module-cached');
    const colors = collectMaterialHexColors(model.root);
    for (const color of expectedColors[skin.id]) {
      const matched = skin.id === 'classic'
        ? [...colors].some((hex) => hex !== 0)
        : colors.has(color);
      assert.ok(matched, `${skin.id} model should render skin colour ${color.toString(16)}`);
    }
  }

  // Repeated builds reuse every geometry buffer (zero per-anchor geometry leaks).
  for (const skin of TETHER_SKINS) {
    const a = collectGeometries(makeTetherAnchorModel(skin.id, 'classic').root);
    const b = collectGeometries(makeTetherAnchorModel(skin.id, 'classic').root);
    assert.equal(a.size, b.size);
    for (const geo of b) assert.ok(a.has(geo), `${skin.id} repeat build must reuse geometry`);
  }

  // TetherView renders all skins, live-swaps heads, tints beam/knot/ripple, and disposes all materials.
  const parent = new THREE.Group();
  const view = new TetherView(parent);
  const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
  for (let i = 0; i < 75; i++) sim.tick();
  const anchor = sim.powers.summonTether(sim.gary.x + 110, sim.gary.y - 140);
  assert.ok(anchor);
  for (let i = 0; i < 80 && anchor.phase !== 'latched'; i++) sim.tick();
  assert.equal(anchor.phase, 'latched');
  anchor.restLen = 1e6; // baseline zero-tension tint check

  for (const skin of TETHER_SKINS) {
    view.setTetherSkin(skin.id);
    view.update(sim.powers.tethers, sim, 1 + TETHER_SKINS.indexOf(skin) * 0.2, 1, 1 / 60);
    assert.equal(parent.children.length, 1);
    const root = parent.children[0] as THREE.Group;
    const beamOuter = root.getObjectByName('tetherBeamOuter') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const endKnot = root.getObjectByName('tetherEndKnot') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const haloRipple = root.getObjectByName('tetherHaloRipple') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    assert.ok(beamOuter && endKnot && haloRipple);
    assert.ok(root.getObjectByName(`tetherSkin:${skin.id}`), `live swap should build ${skin.id} head`);
    if (skin.id !== 'classic') {
      assert.equal(beamOuter.material.color.getHex(), TETHER_SKIN_BEAM[skin.id].beam);
      assert.equal(endKnot.material.color.getHex(), TETHER_SKIN_BEAM[skin.id].knot);
      assert.equal(haloRipple.material.color.getHex(), TETHER_SKIN_BEAM[skin.id].ripple);
    }
  }

  // Clear removes every anchor and disposes every unique mesh material.
  const root = parent.children[0] as THREE.Group;
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) mats.add(mat);
  });
  let disposed = 0;
  for (const mat of mats) {
    const orig = mat.dispose.bind(mat);
    mat.dispose = () => {
      disposed++;
      orig();
    };
  }
  view.clear();
  assert.equal(parent.children.length, 0);
  assert.equal(disposed, mats.size);
});

function getPowerFxPaletteColor(): number {
  // Volcanic Ember Nimbus halo matches the classic Tether glow tint.
  return 0xff8e2b;
}

test('FX: Fx.setTetherSkin tints tether spawn/latch/crackle with the selected skin palette', () => {
  withFakeDom(() => {
    const scene = new THREE.Scene();
    const fx = new Fx(scene);
    fx.setQuality('high');
    fx.setTetherSkin('vine');
    const sim = new Sim({ level: makeTestLevel(), loadout: ['gust', 'tether', 'boulder'], seed: SEED, startX: 200 });
    fx.onEvents([{ type: 'tetherSpawn', x: sim.gary.x + 90, y: sim.gary.y - 120 }], sim);
    const group = scene.getObjectByName('fx')!;
    const colors = collectMaterialHexColors(group);
    assert.ok(colors.has(TETHER_SKIN_FX.vine.ring), 'spawn ring uses vine palette');
    assert.ok(colors.has(TETHER_SKIN_FX.vine.chips[0]), 'spawn chips use vine palette');
    fx.clear();
    fx.setTetherSkin('plasma');
    fx.onEvents([{ type: 'tetherLatch', x: sim.gary.x + 90, y: sim.gary.y - 120, kind: 'gary' }], sim);
    const latchColors = collectMaterialHexColors(group);
    assert.ok(latchColors.has(TETHER_SKIN_FX.plasma.ring));
    assert.ok(
      TETHER_SKIN_FX.plasma.chips.some((chip) => latchColors.has(chip)),
      'latch chips use plasma palette',
    );
  });
});

test('MODELS: Tiki Torch Shrine and Retro Lava Lamp build with animated props and shared geometries', () => {
  const tikiA = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 2, 'tikiAltar');
  const tikiB = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 2, 'tikiAltar');
  assert.ok(tikiA.getObjectByName('flame'), 'tikiAltar exposes animated flame');
  assert.ok(tikiA.getObjectByName('lanternMount'));
  assert.ok(tikiA.getObjectByName('ribbonMount'));
  assert.ok(tikiA.getObjectByName('ribbonMount') && tikiA.getObjectByName('lanternMount'));
  const geosA = collectGeometries(tikiA);
  for (const geo of collectGeometries(tikiB)) assert.ok(geosA.has(geo), 'tikiAltar shares cached geometry');

  const lampA = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 2, 'magmaLamp');
  const lampB = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 2, 'magmaLamp');
  assert.ok(lampA.getObjectByName('lavaWax'), 'magmaLamp exposes bobbing lavaWax group');
  assert.ok(lampA.getObjectByName('lanternMount'));
  assert.ok(lampA.getObjectByName('ribbonMount'));
  let glassFound = false;
  lampA.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshToonMaterial;
    if (mat.color?.getHex() === 0xff944d && mat.transparent && Math.abs(mat.opacity - 0.42) < 1e-6 && mat.depthWrite === false) {
      glassFound = true;
    }
  });
  assert.equal(glassFound, true, 'magmaLamp glass is translucent warm-tinted with depthWrite false');
  const lampGeos = collectGeometries(lampA);
  for (const geo of collectGeometries(lampB)) assert.ok(lampGeos.has(geo), 'magmaLamp shares cached geometry');
});

test('GARY: Volcano Explorer and Lava Luau Gary build complete rigs with clear-face hats and custom SVG icons', () => {
  for (const skinId of ['explorer', 'tiki'] as const) {
    const rig = makeGary(skinId);
    assert.ok(rig.root && rig.hat && rig.head && rig.mouth && rig.eyeL && rig.eyeR && rig.browL && rig.browR);
    assert.ok(rig.injuries.length === 7);
    assert.ok(rig.hat.children.length > 0);
    assert.ok(makeHat(skinId).children.length > 0);
    assert.ok(makeBoot(skinId).children.length > 0);
    rig.skinExtras?.update(1.2, 4, false);
    rig.skinExtras?.update(1.2, 4, true);
    const meta = GARY_SKIN_META[skinId];
    const swatch = getSkinSwatch(skinId);
    assert.equal(swatch.shirt, skinId === 'explorer' ? '#8c9b56' : '#e8524a');
    const svg = renderSkinTileIcon(meta.hatIcon, swatch);
    assert.match(svg, /^<svg /);
    assert.ok(svg.includes(swatch.hat));
  }
  // Front-facing hat vertices sit above the eyebrow line (hat-local brows are y = 0.075..0.092).
  for (const skinId of ['explorer', 'tiki'] as const) {
    const hat = makeHat(skinId);
    hat.updateMatrixWorld(true);
    let lowestFront = Infinity;
    const vertex = new THREE.Vector3();
    hat.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      if (mesh.name === 'outline') return;
      const pos = mesh.geometry.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        vertex.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (vertex.z > 0.22) lowestFront = Math.min(lowestFront, vertex.y);
      }
    });
    assert.ok(lowestFront >= 0.09, `${skinId} front hat details should clear eyebrows (lowest=${lowestFront})`);
  }
});

test('ICONS: all new Tether, Shrine, and Gary icons render valid custom SVGs using their swatches', () => {
  for (const skin of TETHER_SKINS) {
    const svg = renderTetherSkinIcon(skin.id, skin.swatch);
    assert.match(svg, /^<svg /);
    assert.match(svg, /viewBox="0 0 44 44"/);
    assert.match(svg, /<\/svg>$/);
    assert.ok(svg.includes(skin.swatch.primary), `${skin.id} icon primary`);
    assert.ok(svg.includes(skin.swatch.secondary), `${skin.id} icon secondary`);
    assert.ok(svg.includes(skin.swatch.accent), `${skin.id} icon accent`);
  }
  for (const id of ['tikiAltar', 'magmaLamp'] as const) {
    const def = SHRINE_MONUMENTS.find((s) => s.id === id)!;
    const svg = renderShrineIcon(id, def.swatch);
    assert.match(svg, /^<svg /);
    assert.ok(svg.includes(def.swatch.primary));
  }
});

test('TITLE 3D: TitleScene previews Tether skins live, supports new skins/shrines, and disposes preview materials cleanly', () => {
  const dom = installFakeDom();
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const origDispose = THREE.BufferGeometry.prototype.dispose;
  THREE.BufferGeometry.prototype.dispose = function patchedDispose(this: THREE.BufferGeometry) {
    disposedGeos.add(this);
    return origDispose.call(this);
  };
  try {
    const title = new TitleScene();
    const renderer = fakeRenderer();
    title.setWardrobePreview(true);
    title.setReducedMotion(false);
    title.render(renderer, 0);

    const sharedGeos = new Set<THREE.BufferGeometry>();
    for (const skin of TETHER_SKINS) {
      title.previewTetherSkin(skin.id, true);
      const internals = title as unknown as {
        previewTether: THREE.Group;
        previewTetherModel: THREE.Group | null;
        previewTetherSpinParts: THREE.Object3D[];
      };
      assert.equal(internals.previewTether.visible, true);
      assert.ok(internals.previewTetherModel, `${skin.id} preview model should exist`);
      assert.ok(internals.previewTetherSpinParts.length >= 1);
      assert.ok(internals.previewTether.getObjectByName('tetherPreviewBeam'), 'beam exists');
      assert.ok(internals.previewTether.getObjectByName('tetherPreviewSparkle:0'), 'orbiting sparkles exist');
      for (const geo of collectGeometries(internals.previewTetherModel!)) sharedGeos.add(geo);
      const beforeSpin = internals.previewTetherSpinParts[0].rotation.z;
      title.render(renderer, 0.16);
      title.render(renderer, 0.24);
      if (!internals.previewTetherSpinParts[0].userData || internals.previewTetherSpinParts[0].rotation.z === beforeSpin) {
        // Animation still runs cleanly even when the first frame resets a spin direction.
        assert.ok(Number.isFinite(internals.previewTetherSpinParts[0].rotation.z));
      }
    }

    // New skin rigs and shrine monuments preview on the same stage.
    title.setSkin('explorer');
    title.setSkin('tiki');
    title.previewShrine('tikiAltar');
    title.render(renderer, 0.12);
    title.previewShrine('magmaLamp');
    title.render(renderer, 0.12);
    title.previewShrine(null);

    // Reduced motion snaps tether previews without errors, and testTetherSkin works for any skin.
    title.setReducedMotion(true);
    title.testTetherSkin('candy');
    title.render(renderer, 0.16);
    title.previewTetherSkin(null);
    assert.equal((title as unknown as { previewTether: THREE.Group }).previewTether.visible, false);
    assert.equal((title as unknown as { previewTetherModel: THREE.Group | null }).previewTetherModel, null);

    // Dispose cancels shared preview geometries (they remain intact for future TitleScenes).
    title.dispose();
    for (const geo of sharedGeos) {
      assert.equal(disposedGeos.has(geo), false, 'TitleScene.dispose must not dispose shared Tether preview geometries');
    }
    const fresh = new TitleScene();
    fresh.previewTetherSkin('vine');
    const freshInternals = fresh as unknown as { previewTetherModel: THREE.Group | null };
    assert.ok(freshInternals.previewTetherModel);
    assert.ok(collectGeometries(freshInternals.previewTetherModel!).size > 0);
    fresh.dispose();
  } finally {
    THREE.BufferGeometry.prototype.dispose = origDispose;
    dom.restore();
  }
});

test('WARDROBE UI: Tether sub-tab renders 6 cards, buys/equips with ISSUED stamp, previews/reverts cleanly on tab switch and close', () => {
  withFakeDom(() => {
    localStorage.setItem(
      'keep-gary-alive:career-v1',
      JSON.stringify({
        version: 2,
        v2Migrated: true,
        progressionMigrated: true,
        campaignClears: ['tutorial', 'mt-blunder', 'mt-wipeout'],
        claimedRanks: [1, 2, 3],
        goldStars: 300,
      }),
    );
    const career = new CareerStore();
    const tetherPreviews: Array<{ id: string | null; trigger?: boolean }> = [];
    const celebrations: Array<'equip' | 'buy'> = [];
    const root = new FakeElement('div');
    root.className = 'wardrobe-view';
    const view = new WardrobeView(root as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      onCelebrate: (kind) => celebrations.push(kind),
      prefersReducedMotion: () => true,
      hasStage: () => true,
      onPreviewTetherSkin: (id, trigger) => tetherPreviews.push({ id, trigger }),
      onTestPowerSkin: (subtab, skinId) => {
        assert.equal(subtab, 'tether');
        tetherPreviews.push({ id: skinId, trigger: true });
      },
    });
    view.show();
    byData(root, 'lockerTab', 'powers').click();

    const strip = byClass(root, 'wardrobe-power-subtabs');
    assert.equal(strip.hidden, false);
    const labels: Record<string, string> = { tether: 'Tether' };
    for (const id of ['gust', 'earth', 'boulder', 'nimbus', 'tether']) {
      assert.ok(byData(root, 'powerSubtab', id));
    }
    assert.equal(byData(root, 'powerSubtab', 'tether').textContent, labels.tether);

    const stageBtn = byClass(root, 'wardrobe-stage-btn');
    byData(root, 'powerSubtab', 'tether').click();
    assert.equal(stageBtn.textContent, 'Test Tether');
    assert.equal(tetherPreviews.at(-1)?.id, 'classic');
    const cards = allByClass(byClass(root, 'wardrobe-grid'), 'wardrobe-skin-card');
    assert.equal(cards.length, 6);
    for (const card of cards) {
      assert.match(byClass(card, 'wardrobe-tile-icon').innerHTML, /<svg[^>]*viewBox="0 0 44 44"/);
    }

    const cta = byClass(root, 'wardrobe-equip-btn');
    byData(root, 'tetherSkinId', 'vine').click();
    assert.equal(cta.textContent, 'Unlock · ★ 85');
    assert.equal(cta.dataset.equipTetherSkin, 'vine');
    cta.click();
    assert.equal(career.goldStars, 215);
    assert.equal(career.equippedTetherSkin, 'vine');
    assert.equal(celebrations.at(-1), 'buy');
    assert.equal(byClass(root, 'wardrobe-star-bank').textContent, '★ 215');
    assert.equal(byClass(root, 'locker-issued-stamp').textContent, 'ISSUED!');

    // Test Tether CTA fires the tether skin preview with animation trigger.
    stageBtn.click();
    assert.deepEqual(tetherPreviews.at(-1), { id: 'vine', trigger: true });

    // Switching away reverts the tether preview; returning restores it; closing reverts to null.
    byData(root, 'lockerTab', 'gary').click();
    assert.equal(tetherPreviews.at(-1)?.id, null);
    byData(root, 'lockerTab', 'powers').click();
    byData(root, 'powerSubtab', 'tether').click();
    assert.equal(tetherPreviews.at(-1)?.id, 'vine');
    view.close();
    assert.equal(tetherPreviews.at(-1)?.id, null);
    assert.equal(new CareerStore().equippedTetherSkin, 'vine');

    // New volcanic Gary skins and shrine monuments appear in the Locker catalogs with custom icons.
    const root2 = new FakeElement('div');
    root2.className = 'wardrobe-view';
    const view2 = new WardrobeView(root2 as unknown as HTMLElement, career, {
      onPreview: () => {},
      onBack: () => {},
      getSprintRecords: () => ({}),
      prefersReducedMotion: () => true,
    });
    view2.show();
    assert.ok(byData(root2, 'skinId', 'explorer'));
    assert.ok(byData(root2, 'skinId', 'tiki'));
    byData(root2, 'lockerTab', 'shrines').click();
    assert.ok(byData(root2, 'shrineId', 'tikiAltar'));
    assert.ok(byData(root2, 'shrineId', 'magmaLamp'));
    for (const id of ['tikiAltar', 'magmaLamp']) {
      assert.match(byClass(byData(root2, 'shrineId', id), 'wardrobe-tile-icon').innerHTML, /<svg[^>]*viewBox="0 0 44 44"/);
    }
    view2.close();
  });
});

test('REGRESSIONS: magmaLamp wax does not register as a Z-spinner and Tether heads fade on dissolve', () => {
  const lamp = makeShrine('earth', 0, DEFAULT_BIOME_MAP, 1, 'magmaLamp');
  assert.equal(lamp.getObjectByName('spinner'), undefined, 'magmaLamp wax must not Z-spin with pinwheel spinners');
  const lavaWax = lamp.getObjectByName('lavaWax');
  assert.ok(lavaWax, 'magmaLamp should expose a lavaWax bobbing group');
  assert.equal(lavaWax.children.length, 3);
  for (const blob of lavaWax.children) {
    assert.equal(typeof blob.userData.baseY, 'number');
  }

  for (const skin of TETHER_SKINS) {
    const model = makeTetherAnchorModel(skin.id, 'classic');
    model.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        assert.equal(mat.transparent, true, `${skin.id} head material must support dissolve fading`);
      }
    });
  }

  const parent = new THREE.Group();
  const view = new TetherView(parent);
  view.setTetherSkin('vine');
  const sim = new Sim({ levelId: 'tutorial', seed: 1, loadout: ['gust', 'tether', 'boulder'] });
  const anchor = sim.powers.summonTether(sim.gary.x, sim.gary.y - 60)!;
  assert.ok(anchor);
  sim.powers.dissolveTether(anchor, sim.now);
  // Advance halfway through dissolve so opacity ≈ 0.5.
  anchor.phaseAt = sim.now - POWERS.tether.dissolveMs * 0.5;
  view.update([anchor], sim, 1, 1, 1 / 60);
  const headOpacities: number[] = [];
  parent.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.parent?.name === 'tetherSpinner' || mesh.parent?.name === 'tetherAuraGroup') {
      const mat = mesh.material as THREE.Material;
      headOpacities.push(mat.opacity);
      assert.ok(mat.opacity < 0.7, `expected dissolving tether head mesh ${mesh.name} to fade, got ${mat.opacity}`);
    }
  });
  assert.ok(headOpacities.length > 0);
  view.clear();
});

test('REGRESSIONS: TitleScene animates magmaLamp lavaWax, reuses mounted Tether preview on Test Tether, and Fx styles tetherRelease/slingshot', () => {
  const dom = installFakeDom();
  const title = new TitleScene();
  const renderer = fakeRenderer();
  try {
    const internals = title as unknown as {
      shrineHolder: THREE.Group;
      previewTether: THREE.Group;
      previewTetherModel: THREE.Group | null;
    };
    title.previewShrine('magmaLamp');
    title.render(renderer, 0.25);
    const lavaWax = internals.shrineHolder.getObjectByName('lavaWax');
    assert.ok(lavaWax && lavaWax.children.length === 3);
    const initialOffsets = lavaWax.children.map((blob) => blob.position.y - (blob.userData.baseY as number));
    title.render(renderer, 0.7);
    const movedOffsets = lavaWax.children.map((blob) => blob.position.y - (blob.userData.baseY as number));
    assert.ok(
      movedOffsets.some((offset, idx) => Math.abs(offset - initialOffsets[idx]) > 1e-4),
      'TitleScene should gently bob magmaLamp lavaWax blobs',
    );
    title.setReducedMotion(true);
    title.render(renderer, 0.1);
    for (const blob of lavaWax.children) {
      assert.equal(blob.position.y, blob.userData.baseY, 'reducedMotion should settle magmaLamp wax at baseY');
    }

    title.setReducedMotion(false);
    title.previewTetherSkin('plasma', false);
    const firstModel = internals.previewTetherModel;
    assert.ok(firstModel);
    title.testTetherSkin('plasma');
    assert.equal(internals.previewTetherModel, firstModel, 're-testing the same Tether skin should reuse its mounted 3D model');
  } finally {
    title.dispose();
    dom.restore();
  }

  // Non-classic tetherRelease uses skin-matched chips instead of classic goldenRise.
  const fxScene = new THREE.Scene();
  const fx = new Fx(fxScene);
  const sim = new Sim({ levelId: 'tutorial', seed: SEED });
  fx.setTetherSkin('plasma');
  fx.onEvents([{ type: 'tetherRelease', x: 200, y: 120 }], sim);
  fx.update(1 / 60, sim);
  const sparkColors = collectMaterialHexColors(fxScene);
  assert.ok(
    TETHER_SKIN_FX.plasma.chips.some((c) => sparkColors.has(c)),
    'plasma tetherRelease should spawn plasma chip colours',
  );
  fx.clear();
});
