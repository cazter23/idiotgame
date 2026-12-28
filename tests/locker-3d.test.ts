import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import {
  BOULDER_SKINS,
  DIVINE_FX_THEMES,
  EARTH_SKINS,
  NIMBUS_SKINS,
  SHRINE_MONUMENTS,
  type PowerFxId,
} from '../src/sim/citations';
import type { NimbusPad, Pillar } from '../src/sim/powers';
import { DEFAULT_BIOME_MAP } from '../src/render/biomes';
import { Fx } from '../src/render/fx';
import { makeBoulder, makeShrine } from '../src/render/models';
import { NimbusView } from '../src/render/nimbus-view';
import { PillarView } from '../src/render/pillar-view';
import { POWER_FX_RECIPES, getPowerFxRecipe } from '../src/render/power-fx-themes';
import { TitleScene } from '../src/render/title-scene';
import { installFakeDom } from './fake-dom';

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

test('every PowerFxId in DIVINE_FX_THEMES has a complete POWER_FX_RECIPES entry', () => {
  const seenHaloColors = new Set<number>();
  for (const fx of DIVINE_FX_THEMES) {
    const recipe = POWER_FX_RECIPES[fx.id];
    assert.ok(recipe, `missing POWER_FX_RECIPES entry for ${fx.id}`);
    assert.equal(getPowerFxRecipe(fx.id), recipe);
    assert.ok(recipe.gustStreaks.length >= 1, `${fx.id} needs gustStreaks`);
    assert.equal(recipe.synergy.length, 3, `${fx.id} needs 3 synergy colors`);
    assert.ok(recipe.sparkles.length >= 3, `${fx.id} needs sparkle colors`);
    assert.equal(typeof recipe.nimbus.cloud, 'number');
    assert.equal(typeof recipe.nimbus.under, 'number');
    assert.equal(typeof recipe.nimbus.halo, 'number');
    assert.equal(typeof recipe.boulder.stone, 'number');
    assert.equal(typeof recipe.boulder.halo, 'number');
    if (fx.id === 'classic') {
      assert.equal(recipe.pillar, null, 'classic keeps biome-matched pillars');
    } else {
      assert.ok(recipe.pillar, `${fx.id} needs themed pillar colors`);
      assert.ok(recipe.gustChipCount > 0, `${fx.id} should emit themed gust chips`);
    }
    seenHaloColors.add(recipe.nimbus.halo);
  }
  assert.equal(seenHaloColors.size, DIVINE_FX_THEMES.length, 'each Divine FX theme should have a distinct halo color');
});

test('every ShrineMonumentId builds cleanly with mounts, contact shadow, shared geometries, and Devotion tier accents', () => {
  for (const def of SHRINE_MONUMENTS) {
    const baseA = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 0, def.id);
    const baseB = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 0, def.id);

    // Mount anchors & contact shadow exist on every monument
    assert.ok(baseA.getObjectByName('ribbonMount'), `${def.id} missing ribbonMount`);
    assert.ok(baseA.getObjectByName('lanternMount'), `${def.id} missing lanternMount`);
    let hasGroundShadow = false;
    baseA.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry instanceof THREE.CircleGeometry && Math.abs(m.position.y - 0.025) < 0.01) {
        hasGroundShadow = true;
      }
    });
    assert.ok(hasGroundShadow, `${def.id} should sit on a ground contact shadow`);

    // Zero per-shrine geometry leaks: repeated calls share identical BufferGeometry instances.
    const geosA = collectGeometries(baseA);
    const geosB = collectGeometries(baseB);
    assert.ok(geosA.size > 0);
    assert.equal(geosA.size, geosB.size, `${def.id} geometry count should be stable`);
    for (const geo of geosB) {
      assert.ok(geosA.has(geo), `${def.id} allocated a fresh geometry instead of reusing module cache`);
    }

    // Tier 2 adds devotionHalo; Tier 3 adds devotionHalo + 2 devotionSparks
    const tier2 = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 2, def.id);
    assert.ok(tier2.getObjectByName('devotionHalo'), `${def.id} tier 2 missing devotionHalo`);

    const tier3 = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 3, def.id);
    assert.ok(tier3.getObjectByName('devotionHalo'), `${def.id} tier 3 missing devotionHalo`);
    const sparks = tier3.children.filter((c) => c.name === 'devotionSpark');
    assert.equal(sparks.length, 2, `${def.id} tier 3 should expose 2 devotionSparks`);

    if (def.id === 'campfire') {
      assert.ok(baseA.getObjectByName('flame'), 'campfire monument should expose animated flame group');
    }
    if (def.id === 'goldengary') {
      assert.ok(baseA.getObjectByName('statueHalo'), 'goldengary trophy should expose permanent statueHalo');
    }
  }
});

test('makeBoulder applies Divine FX theme only to god boulders and leaves natural boulders identical', () => {
  const firstColorOf = (group: THREE.Group, skipName?: string): number | null => {
    let hex: number | null = null;
    group.traverse((obj) => {
      if (hex !== null) return;
      const m = obj as THREE.Mesh;
      if (!m.isMesh || m.name === 'outline' || (skipName && m.name === skipName)) return;
      const mat = m.material as THREE.MeshToonMaterial;
      if (mat && mat.color) hex = mat.color.getHex();
    });
    return hex;
  };

  const naturalClassic = makeBoulder(0.8, false, 0, 500, DEFAULT_BIOME_MAP, 'classic');
  const naturalVolcanic = makeBoulder(0.8, false, 0, 500, DEFAULT_BIOME_MAP, 'volcanic');
  const naturalInkpop = makeBoulder(0.8, false, 0, 500, DEFAULT_BIOME_MAP, 'inkpop');
  assert.equal(firstColorOf(naturalClassic), firstColorOf(naturalVolcanic));
  assert.equal(firstColorOf(naturalClassic), firstColorOf(naturalInkpop));
  assert.equal(naturalVolcanic.getObjectByName('halo'), undefined);

  const godColors = new Map<PowerFxId, { stone: number | null; halo: number | null }>();
  for (const fx of DIVINE_FX_THEMES) {
    const god = makeBoulder(0.8, true, 0, 500, DEFAULT_BIOME_MAP, fx.id);
    const halo = god.getObjectByName('halo') as THREE.Mesh | undefined;
    assert.ok(halo, `${fx.id} god boulder missing halo`);
    const stoneHex = firstColorOf(god, 'halo');
    const haloHex = (halo.material as THREE.MeshToonMaterial).color.getHex();
    assert.equal(stoneHex, POWER_FX_RECIPES[fx.id].boulder.stone);
    assert.equal(haloHex, POWER_FX_RECIPES[fx.id].boulder.halo);
    godColors.set(fx.id, { stone: stoneHex, halo: haloHex });
  }
  assert.notEqual(godColors.get('classic')?.stone, godColors.get('volcanic')?.stone);
  assert.notEqual(godColors.get('sakura')?.halo, godColors.get('aurora')?.halo);
});

test('PillarView, NimbusView, and Fx apply all 5 Divine FX themes cleanly and clear without leaking', () => {
  const scene = new THREE.Scene();
  const pillars = new PillarView(scene);
  const nimbuses = new NimbusView(scene);
  const fx = new Fx(scene);

  const samplePillar: Pillar = {
    id: 1,
    body: {} as Pillar['body'],
    x: 400,
    baseY: 400,
    fullH: 120,
    h: 90,
    targetH: 100,
    phase: 'hold',
    phaseAt: 1000,
  };
  const sampleNimbus: NimbusPad = {
    id: 1,
    x: 450,
    y: 320,
    width: 84,
    height: 22,
    phase: 'active',
    phaseAt: 1000,
    lastBounceAt: -9999,
    bouncedAt: new WeakMap(),
  };

  for (const theme of DIVINE_FX_THEMES) {
    pillars.setPowerFxTheme(theme.id);
    pillars.update([samplePillar], 1200, 1.0, DEFAULT_BIOME_MAP);

    nimbuses.setPowerFxTheme(theme.id);
    nimbuses.update([sampleNimbus], 1200, 1.0);

    fx.setPowerFxTheme(theme.id);
    fx.gust(10, 5, 1, 0, 3);
  }

  pillars.clear();
  nimbuses.clear();
  fx.clear();
});

test('TitleScene live 3D stage methods execute cleanly across all FX themes and Shrine monuments and dispose safely', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    scene.setWardrobePreview(true);
    scene.render(renderer, 0);

    // Pose & celebrate reactions return valid normalized screen anchors
    const poseAnchor = scene.poseGary();
    assert.ok(poseAnchor.screenX >= 0 && poseAnchor.screenX <= 1);
    assert.ok(poseAnchor.screenY >= 0 && poseAnchor.screenY <= 1);

    const equipAnchor = scene.celebrateLocker('equip');
    assert.ok(equipAnchor.screenX >= 0 && equipAnchor.screenX <= 1);
    const buyAnchor = scene.celebrateLocker('buy');
    assert.ok(buyAnchor.screenX >= 0 && buyAnchor.screenX <= 1);
    scene.render(renderer, 0.25);

    // Preview every Power FX theme with live showcase
    for (const fx of DIVINE_FX_THEMES) {
      scene.previewPowerFx(fx.id, true);
      scene.render(renderer, 0.15);
    }
    scene.previewPowerFx('classic', false);

    // Preview every Shrine Monument, then hide with null
    for (const monument of SHRINE_MONUMENTS) {
      scene.previewShrine(monument.id);
      scene.render(renderer, 0.1);
    }
    scene.previewShrine(null);
    scene.render(renderer, 0.1);

    // Prestige highlight on/off + Reduced Motion mode
    scene.setPrestigeHighlight(true);
    scene.render(renderer, 0.1);
    scene.setReducedMotion(true);
    scene.celebrateLocker('buy');
    scene.poseGary();
    scene.previewPowerFx('aurora', true);
    scene.previewShrine('goldengary');
    scene.setPrestigeHighlight(false);
    scene.render(renderer, 0.1);

    scene.dispose();
    // Calling dispose twice or rendering after dispose is a clean no-op
    scene.dispose();
    scene.render(renderer, 0.1);

    // Shared shrine geometries remain intact for future climbs after TitleScene.dispose()
    const freshShrine = makeShrine('earth', 400, DEFAULT_BIOME_MAP, 2, 'goldengary');
    assert.ok(freshShrine.getObjectByName('ribbonMount'));
  } finally {
    dom.restore();
  }
});

test('TitleScene.dispose() preserves shared module-level stage geometries and setSkin ignores no-op spins', () => {
  const dom = installFakeDom();
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const origDispose = THREE.BufferGeometry.prototype.dispose;
  THREE.BufferGeometry.prototype.dispose = function patchedDispose(this: THREE.BufferGeometry) {
    disposedGeos.add(this);
    return origDispose.call(this);
  };
  try {
    const first = new TitleScene();
    const renderer = fakeRenderer();
    first.setWardrobePreview(true);
    first.render(renderer, 0);

    // Calling setSkin with the already-equipped skin must not trigger a spurious spin.
    first.setSkin('classic', true);
    assert.equal((first as unknown as { garyPoke: number }).garyPoke, 0);
    first.setSkin('tourist', true);
    assert.ok((first as unknown as { garyPoke: number }).garyPoke > 0);

    // Activate every Locker stage prop + gust ribbon before disposing.
    first.previewPowerFx('sakura', true);
    first.previewShrine('campfire');
    first.setPrestigeHighlight(true);
    first.celebrateLocker('buy');
    first.render(renderer, 0.05);

    const firstInternals = first as unknown as {
      previewNimbus: THREE.Group;
      prestigeGlow: THREE.Mesh;
      stageSparkles: Array<{ mesh: THREE.Mesh }>;
      ribbons: Array<{ mesh: THREE.Mesh }>;
    };
    const sharedStageGeos = new Set<THREE.BufferGeometry>();
    for (const g of collectGeometries(firstInternals.previewNimbus)) sharedStageGeos.add(g);
    sharedStageGeos.add(firstInternals.prestigeGlow.geometry);
    for (const sp of firstInternals.stageSparkles) sharedStageGeos.add(sp.mesh.geometry);
    for (const rb of firstInternals.ribbons) sharedStageGeos.add(rb.mesh.geometry);
    assert.ok(sharedStageGeos.size >= 6, 'expected shared stage geometries to be collected');

    first.dispose();
    for (const geo of sharedStageGeos) {
      assert.equal(disposedGeos.has(geo), false, 'TitleScene.dispose() must not dispose shared stage BufferGeometry');
    }

    // A second TitleScene (after returning from a climb) reuses the exact same intact stage geometries.
    const second = new TitleScene();
    const secondInternals = second as unknown as { prestigeGlow: THREE.Mesh };
    assert.equal(sharedStageGeos.has(secondInternals.prestigeGlow.geometry), true);
    second.dispose();
  } finally {
    THREE.BufferGeometry.prototype.dispose = origDispose;
    dom.restore();
  }
});

test('architecture: src/render/** never imports from src/ui/**', () => {
  const renderRoot = join(import.meta.dirname, '../src/render');
  const renderFiles = readdirSync(renderRoot, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'));
  for (const file of renderFiles) {
    const code = readFileSync(join(renderRoot, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /from\s+['"][^'"]*\/ui\//, `${file} imports from src/ui/`);
  }
});

test('every EarthSkinId renders in PillarView across heights and clears without leaking', () => {
  for (const skin of EARTH_SKINS) {
    const scene = new THREE.Scene();
    const view = new PillarView(scene);
    view.setEarthSkin(skin.id);
    for (const [index, h] of [20, 90, 140].entries()) {
      const pillar: Pillar = {
        id: 1,
        body: {} as Pillar['body'],
        x: 400,
        baseY: 400,
        fullH: 160,
        h,
        targetH: 160,
        phase: index === 2 ? 'sink' : 'hold',
        phaseAt: 1000,
      };
      view.update([pillar], 1200 + index * 100, 0.5 + index, DEFAULT_BIOME_MAP);
      assert.ok(scene.children.length > 0, `${skin.id} should create pillar meshes at h=${h}`);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          assert.ok(Number.isFinite(mesh.position.x) && Number.isFinite(mesh.position.y));
          assert.ok(Number.isFinite(mesh.scale.x) && Number.isFinite(mesh.scale.y));
        }
      });
      const custom = scene.getObjectByName(`earthSkin:${skin.id}`);
      if (skin.id === 'classic') {
        assert.ok(scene.getObjectByName('rock'), 'classic pillar keeps its rock mesh');
      } else {
        assert.ok(custom, `${skin.id} should build its custom Earth model`);
      }
    }
    view.clear();
    assert.equal(scene.children.length, 0, `${skin.id} PillarView.clear() should remove meshes`);
  }
});

test('Sun Obelisk bands wrap strictly outside the sandstone shaft and hide capstone during windup', async () => {
  const { buildEarthSkinModel } = await import('../src/render/models/power-cosmetics');
  const obelisk = buildEarthSkinModel('obelisk', 1.6);
  obelisk.setHeight(0.08);
  const capstone = obelisk.group.children.find((child) => child.type === 'Group' && child.children.length === 1);
  assert.ok(capstone, 'obelisk should contain a capstone group');
  assert.equal(capstone.visible, false, 'capstone should stay hidden at tiny windup height');

  obelisk.setHeight(3.2);
  obelisk.group.updateMatrixWorld(true);
  assert.equal(capstone.visible, true, 'capstone should be visible once raised');
  // Shaft front face at middle (frac = 0.5) sits at z = 0.7071 * 0.8 * shaftSz (0.9) ≈ 0.509.
  const midBand = obelisk.group.children.find(
    (child) => child.type === 'Group' && child.visible && Math.abs(child.position.y + 1.6) < 0.05,
  );
  assert.ok(midBand, 'middle hieroglyph band should be visible at h=3.2');
  const bandBox = new THREE.Box3().setFromObject(midBand);
  assert.ok(bandBox.max.z > 0.52, `middle band max.z (${bandBox.max.z.toFixed(3)}) should extend proud of sandstone shaft`);
});

test('every BoulderSkinId builds god boulders cleanly while natural boulders stay identical', () => {
  const naturalSignature = (skin: (typeof BOULDER_SKINS)[number]['id']) => {
    const group = makeBoulder(0.8, false, 2, 500, DEFAULT_BIOME_MAP, 'classic', skin);
    const signature: string[] = [];
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshToonMaterial;
      const pos = mesh.geometry?.attributes?.position;
      signature.push(
        `${mesh.geometry?.type}|${pos?.count ?? 0}|${mesh.name}|${mat.color?.getHex?.() ?? ''}|${mat.emissive?.getHex?.() ?? ''}|` +
          `${mesh.scale.x.toFixed(3)},${mesh.scale.y.toFixed(3)},${mesh.scale.z.toFixed(3)}`,
      );
    });
    return { group, signature };
  };
  const baselineNatural = naturalSignature('classic');
  assert.equal(baselineNatural.group.getObjectByName('halo'), undefined);
  for (const skin of BOULDER_SKINS) {
    const natural = naturalSignature(skin.id);
    assert.deepEqual(natural.signature, baselineNatural.signature, `${skin.id} must not alter natural boulders`);
  }

  for (const skin of BOULDER_SKINS) {
    const god = makeBoulder(0.8, true, 0, 500, DEFAULT_BIOME_MAP, 'classic', skin.id);
    const halo = god.getObjectByName('halo') as THREE.Mesh | undefined;
    assert.ok(halo, `${skin.id} god boulder should attach a halo mesh`);
    assert.ok(god.userData.reach instanceof Float32Array, `${skin.id} should expose seating reach`);
    assert.ok((god.userData.reach as Float32Array).every((value) => Number.isFinite(value)));
    let meshCount = 0;
    god.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshCount++;
    });
    assert.ok(meshCount >= 2, `${skin.id} should have a visible model plus halo`);
  }
});

test('every NimbusSkinId renders across windup, active, dissolve, and electrified states and clears cleanly', () => {
  const scene = new THREE.Scene();
  const view = new NimbusView(scene);
  const basePad: NimbusPad = {
    id: 1,
    x: 450,
    y: 320,
    width: 84,
    height: 22,
    phase: 'windup',
    phaseAt: 1000,
    lastBounceAt: -9999,
    bouncedAt: new WeakMap(),
  };
  for (const skin of NIMBUS_SKINS) {
    view.setNimbusSkin(skin.id);
    const states: Array<Omit<NimbusPad, 'id'>> = [
      { ...basePad, phase: 'windup', phaseAt: 900 },
      { ...basePad, phase: 'active', phaseAt: 500, lastBounceAt: 1180 },
      { ...basePad, phase: 'dissolve', phaseAt: 1000 },
      { ...basePad, phase: 'active', phaseAt: 500, electrifiedUntil: 2000 },
    ];
    for (const [index, state] of states.entries()) {
      const pad: NimbusPad = { ...state, id: index + 1 };
      view.update([pad], 1200, 0.75 + index * 0.2);
      const root = scene.children[scene.children.length - 1];
      assert.ok(root, `${skin.id} ${pad.phase} should create a pad root`);
      const body = root.children[0];
      assert.ok(body && body.children.length > 0, `${skin.id} ${pad.phase} should populate the pad body`);
    }
    // Rebuilding an existing pad for a new skin should swap content without accumulating roots.
    const countBefore = scene.children.length;
    view.setNimbusSkin(skin.id);
    view.update([{ ...basePad, id: 1, phase: 'active', phaseAt: 1000 }], 1200, 1);
    assert.ok(scene.children.length <= countBefore);
  }
  view.clear();
  assert.equal(scene.children.length, 0, 'NimbusView.clear() should remove every pad');
});

test('TitleScene previews every Earth, Boulder, and Nimbus skin, swaps props cleanly, and never disposes shared geometries', () => {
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

    for (const skin of EARTH_SKINS) {
      title.previewEarthSkin(skin.id, true);
      title.render(renderer, 0.12);
      title.render(renderer, 0.3);
    }
    for (const skin of BOULDER_SKINS) {
      title.previewBoulderSkin(skin.id, true);
      title.render(renderer, 0.12);
      title.render(renderer, 0.4);
      const bEntry = (title as unknown as {
        boulderPreviewCache: Map<string, { holder: THREE.Object3D; model: THREE.Group }>;
      }).boulderPreviewCache.get(skin.id)!;
      const halo = bEntry.model.getObjectByName('halo');
      assert.ok(halo, `${skin.id} boulder preview should keep its halo`);
      assert.ok(Math.abs(halo.rotation.x - Math.PI / 2) < 1e-4, `${skin.id} preview halo should lie flat`);
      assert.ok(
        Math.abs(halo.rotation.z + bEntry.holder.rotation.z) < 1e-4,
        `${skin.id} preview halo should counter-rotate holder roll`,
      );
    }
    for (const skin of NIMBUS_SKINS) {
      title.previewNimbusSkin(skin.id, true);
      title.render(renderer, 0.12);
      title.render(renderer, 0.5);
    }
    title.previewEarthSkin(null);
    title.previewBoulderSkin(null);
    title.previewNimbusSkin(null);
    title.render(renderer, 0.1);

    // Reduced motion snaps previews instantaneously.
    title.setReducedMotion(true);
    title.previewEarthSkin('crystal', true);
    title.previewBoulderSkin('meteor', true);
    title.previewNimbusSkin('ufo', true);
    title.render(renderer, 0.016);

    const internals = title as unknown as {
      earthPreviewCache: Map<string, { holder: THREE.Object3D }>;
      boulderPreviewCache: Map<string, { holder: THREE.Object3D }>;
      nimbusPreviewCache: Map<string, { group: THREE.Object3D }>;
    };
    const sharedGeos = new Set<THREE.BufferGeometry>();
    for (const entry of internals.earthPreviewCache.values()) {
      for (const geo of collectGeometries(entry.holder)) sharedGeos.add(geo);
    }
    for (const entry of internals.boulderPreviewCache.values()) {
      for (const geo of collectGeometries(entry.holder)) sharedGeos.add(geo);
    }
    for (const entry of internals.nimbusPreviewCache.values()) {
      for (const geo of collectGeometries(entry.group)) sharedGeos.add(geo);
    }
    assert.ok(sharedGeos.size >= 10, 'preview caches should exercise many shared geometries');

    // Fresh models built after dispose must still reuse intact shared geometry buffers.
    const freshEarth = new TitleScene();
    const freshInternals = freshEarth as unknown as { earthPreviewCache: Map<string, { holder: THREE.Object3D }> };
    freshEarth.previewEarthSkin('crystal');
    const freshEarthGeos = collectGeometries(freshInternals.earthPreviewCache.get('crystal')!.holder);
    freshEarth.dispose();

    title.dispose();
    for (const geo of sharedGeos) {
      assert.equal(disposedGeos.has(geo), false, 'TitleScene.dispose() must preserve shared preview geometries');
    }
    for (const geo of freshEarthGeos) {
      assert.equal(disposedGeos.has(geo), false, 'cached Earth skin geometry must survive TitleScene teardown');
    }
  } finally {
    THREE.BufferGeometry.prototype.dispose = origDispose;
    dom.restore();
  }
});
