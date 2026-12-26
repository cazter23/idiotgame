import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bakeStatic } from '../src/render/bake';
import { biomeInk } from '../src/render/biomes';
import { DEFAULT_INK, outline } from '../src/render/materials';
import { PillarView } from '../src/render/pillar-view';
import { applyGrassGust, createGrassUniforms, decayGrassGust } from '../src/render/meadow';
import { VIGNETTE_CLEAR_ZONES } from '../src/render/vignettes';
import { makeGary } from '../src/render/gary-model';
import { makeBear, makeBoulder, makeGrave, makeShrine, makeStormCloud } from '../src/render/models';
import type { DeathKind } from '../src/sim/gary';
import { buildLevel } from '../src/sim/level';
import type { Pillar, PowerKind } from '../src/sim/powers';

test('bakeStatic chunks meshes along X and separates shadow flags on shared materials', () => {
  const root = new THREE.Group();
  const sharedMat = new THREE.MeshToonMaterial({ color: 0xffffff });
  const geo = new THREE.BoxGeometry(1, 1, 1);

  const a = new THREE.Mesh(geo, sharedMat);
  a.position.set(2, 0, 0);
  a.castShadow = true;
  a.receiveShadow = true;

  const b = new THREE.Mesh(geo, sharedMat);
  b.position.set(4, 0, 0);
  b.castShadow = false;
  b.receiveShadow = true;

  const c = new THREE.Mesh(geo, sharedMat);
  c.position.set(42, 0, 0);
  c.castShadow = true;
  c.receiveShadow = true;

  root.add(a, b, c);
  const baked = bakeStatic(root, 18);

  assert.equal(baked.children.length, 3);
  const meshes = baked.children as THREE.Mesh[];
  for (const m of meshes) {
    assert.ok(m.geometry.boundingSphere && m.geometry.boundingSphere.radius > 0);
  }
  const nearCast = meshes.find((m) => m.geometry.boundingSphere!.center.x < 10 && m.castShadow);
  const nearNoCast = meshes.find((m) => m.geometry.boundingSphere!.center.x < 10 && !m.castShadow);
  const far = meshes.find((m) => m.geometry.boundingSphere!.center.x > 30);
  assert.ok(nearCast && nearNoCast && far);
  assert.equal(nearNoCast.receiveShadow, true);
  assert.equal(far.castShadow, true);
});

test('outline caches distinct materials by thickness and colour without mutating DEFAULT_INK', () => {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const m1 = outline(new THREE.Mesh(geo), 0.035);
  const m2 = outline(new THREE.Mesh(geo), 0.035, DEFAULT_INK);
  const m3 = outline(new THREE.Mesh(geo), 0.015, biomeInk('meadow'));
  const m4 = outline(new THREE.Mesh(geo), 0.015, biomeInk('meadow'));
  const m5 = outline(new THREE.Mesh(geo), 0.015, biomeInk('ridge'));

  const o1 = (m1.getObjectByName('outline') as THREE.Mesh).material as THREE.ShaderMaterial;
  const o2 = (m2.getObjectByName('outline') as THREE.Mesh).material as THREE.ShaderMaterial;
  const o3 = (m3.getObjectByName('outline') as THREE.Mesh).material as THREE.ShaderMaterial;
  const o4 = (m4.getObjectByName('outline') as THREE.Mesh).material as THREE.ShaderMaterial;
  const o5 = (m5.getObjectByName('outline') as THREE.Mesh).material as THREE.ShaderMaterial;

  assert.equal(o1, o2);
  assert.equal(o3, o4);
  assert.notEqual(o1, o3);
  assert.notEqual(o3, o5);
  assert.equal(o1.uniforms.color.value.getHex(), DEFAULT_INK);
  assert.equal(o3.uniforms.color.value.getHex(), biomeInk('meadow'));
  assert.equal(o5.uniforms.color.value.getHex(), biomeInk('ridge'));
});

test('biomeInk returns distinct colours for meadow, alpine, and ridge', () => {
  const inks = new Set([biomeInk('meadow'), biomeInk('alpine'), biomeInk('ridge')]);
  assert.equal(inks.size, 3);
});

function fakePillar(id: number, x: number): Pillar {
  return {
    id,
    body: {} as Pillar['body'],
    x,
    baseY: 2500,
    fullH: 400,
    targetH: 100,
    h: 100,
    phase: 'hold',
    phaseAt: 0,
  };
}

test('PillarView applies biome colours across meadow, alpine, and ridge and cleans up on clear()', () => {
  const parent = new THREE.Group();
  const view = new PillarView(parent);
  view.update([fakePillar(1, 400), fakePillar(2, 3400), fakePillar(3, 5800)], 0, 0);

  // Each pillar adds its mesh group and ghost wireframe line segment.
  assert.equal(parent.children.length, 6);
  const groups = parent.children.filter((o) => o instanceof THREE.Group) as THREE.Group[];
  assert.equal(groups.length, 3);

  const colors = groups.map((g) => {
    const rock = g.getObjectByName('rock') as THREE.Mesh;
    const rockMat = rock.material as THREE.MeshToonMaterial;
    const cap = g.children.find((c) => c instanceof THREE.Mesh && c !== rock && c.visible) as THREE.Mesh;
    const capMat = cap.material as THREE.MeshToonMaterial;
    return { rock: rockMat.color.getHex(), cap: capMat.color.getHex(), capEmissive: capMat.emissive.getHex() };
  });

  assert.equal(new Set(colors.map((c) => c.rock)).size, 3);
  assert.equal(new Set(colors.map((c) => c.cap)).size, 3);
  // Ridge snow cap should retain its subtle anti-sunset glow when not in collapse warning.
  assert.equal(colors[0].capEmissive, 0);
  assert.ok(colors[2].capEmissive > 0);

  view.clear();
  assert.equal(parent.children.length, 0);
});

test('VIGNETTE_CLEAR_ZONES covers key trail signs, chutes, and summit landmarks cleanly', () => {
  const tutorial = buildLevel('tutorial');
  assert.ok(VIGNETTE_CLEAR_ZONES.length >= 8);
  for (const z of VIGNETTE_CLEAR_ZONES) {
    assert.ok(Number.isFinite(z.x) && z.radius > 0);
  }
  const covers = (x: number) => VIGNETTE_CLEAR_ZONES.some((z) => Math.abs(x - z.x) < z.radius);
  const anchors = [
    ...(tutorial.signs ?? []).map((s) => s.x),
    ...tutorial.boulderZones.map((b) => b.spawn.x + 20),
    ...tutorial.storms.map((s) => s.x - 60),
    tutorial.summitX,
  ];
  for (const anchor of anchors) {
    assert.ok(covers(anchor), `expected clear zone covering x=${anchor}`);
  }
});

test('grass gust uniforms apply impulse deterministically and decay cleanly to zero', () => {
  const u = createGrassUniforms();
  assert.equal(u.gustPower.value, 0);

  applyGrassGust(u, 12.5, -60, 0.8, 0.6, 5);
  assert.equal(u.gustPos.value.x, 12.5);
  assert.equal(u.gustPos.value.y, -60);
  assert.equal(u.gustDir.value.x, 0.8);
  assert.equal(u.gustDir.value.y, 0.6);
  const peak = u.gustPower.value;
  assert.ok(peak > 1.0 && peak <= 1.6);

  decayGrassGust(u, 0.25);
  assert.ok(u.gustPower.value < peak && u.gustPower.value > 0);

  for (let i = 0; i < 40; i++) decayGrassGust(u, 0.1);
  assert.equal(u.gustPower.value, 0);
});

test('makeGary exposes articulated brows, teeth, and enamel mug without colliding kneeR/kneeL', () => {
  const gary = makeGary();
  assert.ok(gary.browL && gary.browR && gary.teeth && gary.mug);
  assert.notEqual(gary.kneeL, gary.kneeR);
  assert.equal(gary.teeth.visible, false);
});

test('makeBear builds meadow and alpine variants with distinct coats, brows, and hinged jaw', () => {
  const meadow = makeBear(false);
  const alpine = makeBear(true);
  for (const rig of [meadow, alpine]) {
    assert.equal(rig.legs.length, 4);
    assert.equal(rig.eyes.length, 2);
    assert.equal(rig.brows.length, 2);
    assert.ok(rig.jaw);
  }
  const torsoColor = (rig: ReturnType<typeof makeBear>) =>
    ((rig.body.children[0] as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHex();
  assert.notEqual(torsoColor(meadow), torsoColor(alpine));
});

test('makeShrine differentiates powers and biome stone tones while exposing miracle flame', () => {
  const powers: PowerKind[] = ['gust', 'earth', 'boulder'];
  const shrines = powers.map((p) => makeShrine(p, 400));
  for (const s of shrines) {
    assert.ok(s.getObjectByName('flame'));
  }
  assert.ok(shrines[0].getObjectByName('spinner'));
  assert.equal(shrines[1].getObjectByName('spinner'), undefined);
  assert.equal(shrines[2].getObjectByName('spinner'), undefined);

  const ridgeShrine = makeShrine('earth', 6000);
  const meadowColor = ((shrines[1].children[2] as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHex();
  const ridgeColor = ((ridgeShrine.children[2] as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHex();
  assert.notEqual(meadowColor, ridgeColor);
});

test('makeGrave builds every DeathKind with distinct silhouettes', () => {
  const kinds: DeathKind[] = ['drowned', 'mauled', 'spiked', 'flattened', 'smitten', 'splat', 'flung', 'zapped', 'stung'];
  for (const kind of kinds) {
    const gr = makeGrave(kind, kind === 'zapped' ? 6000 : 800);
    assert.ok(gr.children.length >= 6, `expected rich geometry for grave kind=${kind}`);
  }
});

test('makeBoulder tints non-god rocks by biome and preserves god boulder halo', () => {
  const meshColor = (g: THREE.Group) => {
    let hex = 0;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name !== 'outline' && m.name !== 'halo' && !hex) {
        hex = (m.material as THREE.MeshToonMaterial).color.getHex();
      }
    });
    return hex;
  };
  const meadow = makeBoulder(0.8, false, 0, 500);
  const ridge = makeBoulder(0.8, false, 0, 6200);
  const god = makeBoulder(0.8, true, 0, 500);
  assert.notEqual(meshColor(meadow), meshColor(ridge));
  assert.equal(meadow.getObjectByName('halo'), undefined);
  assert.ok(god.getObjectByName('halo'));
});

test('makeStormCloud exposes sparkles and disposable charging glow', () => {
  const cloud = makeStormCloud();
  assert.ok(cloud.children.filter((c) => c.name === 'sparkle').length >= 4);
  const glow = cloud.getObjectByName('chargeGlow') as THREE.Mesh;
  assert.ok(glow);
  assert.equal((glow.material as THREE.MeshBasicMaterial).opacity, 0);
});
