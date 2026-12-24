import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { DIVINE_FX_THEMES, SHRINE_MONUMENTS, type PowerFxId } from '../src/sim/citations';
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
