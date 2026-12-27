import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DIVINE_FX_THEMES, GARY_SKINS, SHRINE_MONUMENTS } from '../src/sim/citations';
import { makeBoot, makeGary, makeHat, type GaryRig } from '../src/render/gary-model';
import { GARY_SKIN_META, getSkinSwatch } from '../src/sim/gary-skin-meta';
import { GARY_PALETTES, SKIN_RECIPES } from '../src/render/gary-skins';
import { GaryView } from '../src/render/gary-view';
import { SouvenirView } from '../src/render/souvenir-view';
import { renderPowerFxIcon, renderShrineIcon, renderSkinTileIcon } from '../src/ui/wardrobe-icons';
import { mountain } from './helpers';

const skinIds = GARY_SKINS.map((skin) => skin.id);

function geometries(root: THREE.Object3D): Set<THREE.BufferGeometry> {
  const result = new Set<THREE.BufferGeometry>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) result.add(mesh.geometry);
  });
  return result;
}

function assertCached(first: THREE.Object3D, second: THREE.Object3D) {
  const shared = geometries(first);
  assert.ok(shared.size > 0);
  for (const geometry of geometries(second)) {
    assert.ok(shared.has(geometry), 'repeat construction must reuse every BufferGeometry');
  }
}

test('all locker skins (including Silver Deity Gary) preserve the complete rig, injuries, hats and boots', () => {
  assert.ok(skinIds.includes('marmot'));
  assert.ok(skinIds.includes('silver'));
  for (const skinId of skinIds) {
    const rig = makeGary(skinId);
    const joints = [
      'root', 'body', 'hips', 'torso', 'pack', 'head', 'shoulderL', 'shoulderR',
      'elbowL', 'elbowR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'eyeL', 'eyeR',
      'pupilL', 'pupilR', 'browL', 'browR', 'mouth', 'teeth', 'mug', 'deadFace',
    ] as const;
    for (const joint of joints) assert.ok(rig[joint], `${skinId} is missing ${joint}`);
    assert.equal(rig.injuries.length, 7, skinId);
    assert.ok(rig.injuries.every((injury) => !injury.visible), `${skinId} injuries start hidden`);
    assert.ok(rig.hat.children.length > 0, `${skinId} needs recognizable headgear`);
    assert.ok(rig.bootL.children.length > 0 && rig.bootR.children.length > 0, skinId);
    assert.ok(makeHat(skinId).children.length > 0, skinId);
    assert.ok(makeBoot(skinId).children.length > 0, skinId);
    rig.skinExtras?.update(1.25, 4, false);
    rig.skinExtras?.update(1.25, 4, true);
  }
});

test('face gear stays on the head and reduced motion disables cosmetic glints (including Silver Deity)', () => {
  const tourist = makeGary('tourist');
  const faceAccessories = tourist.head.getObjectByName('tourist-face-accessories')!;
  assert.ok(faceAccessories);
  assert.equal(tourist.hat.getObjectByName('tourist-face-accessories'), undefined);
  // Lenses must sit cleanly ahead of Gary's pupils (z <= 0.288) so eyes never poke through.
  const lensZ = faceAccessories.children[0].position.z;
  assert.ok(lensZ > 0.288, `expected sunglasses z (${lensZ}) > 0.288`);

  // Stunt cape must swing backward (+rotation.x) as speed increases, never forward into Gary's pack.
  const stunt = makeGary('stunt');
  const cape = stunt.torso.children.find((c) => c.position.z < -0.28)!;
  assert.ok(cape, 'stunt cape should mount behind the backpack');
  stunt.skinExtras?.update(0, 0, false);
  const restCapeRot = cape.rotation.x;
  stunt.skinExtras?.update(0, 12, false);
  assert.ok(restCapeRot > 0 && cape.rotation.x > restCapeRot, 'stunt cape must stream backward (+rotation.x) with speed');

  const tinfoil = makeGary('tinfoil');
  const staticGlint = tinfoil.hat.getObjectByName('tinfoil-static-glint')!;
  tinfoil.skinExtras?.update(0.3, 0, false);
  assert.equal(staticGlint.visible, true);
  tinfoil.skinExtras?.update(0.3, 0, true);
  assert.equal(staticGlint.visible, false);

  const silver = makeGary('silver');
  const silverOrbit = silver.head.getObjectByName('silver-orbit-glints')!;
  assert.ok(silverOrbit, 'Silver Deity Gary should have cool-silver orbiting glints');
  silver.skinExtras?.update(1, 0, false);
  assert.equal(silverOrbit.visible, true);
  silver.skinExtras?.update(1, 0, true);
  assert.equal(silverOrbit.visible, false);

  const deity = makeGary('deity');
  const orbit = deity.head.getObjectByName('deity-orbit-glints')!;
  deity.skinExtras?.update(1, 0, false);
  assert.equal(orbit.visible, true);
  deity.skinExtras?.update(1, 0, true);
  assert.equal(orbit.visible, false);
});

test('repeat Gary, hat and boot construction shares all GPU geometry across all skins', () => {
  for (const skinId of skinIds) {
    assertCached(makeGary(skinId).root, makeGary(skinId).root);
    assertCached(makeHat(skinId), makeHat(skinId));
    assertCached(makeBoot(skinId), makeBoot(skinId));
  }
});

test('live view skin swaps keep injuries synchronized and souvenirs accept every skin', () => {
  const scene = new THREE.Scene();
  const view = new GaryView(scene);
  const souvenirs = new SouvenirView(scene);
  const sim = mountain();
  sim.gary.injuries.push('flattened', 'drowned', 'mauled');

  for (const skinId of skinIds) {
    const previous = view.rig;
    view.setSkin(skinId);
    souvenirs.setSkin(skinId);
    if (skinId !== 'classic') assert.notEqual(view.rig, previous);
    assert.equal(view.rig.injuries.filter((injury) => injury.visible).length, 0);
    view.update(sim, 0);
    assert.equal(view.rig.injuries.filter((injury) => injury.visible).length, 3, skinId);
    assertRigFinite(view.rig);
  }
});

function assertRigFinite(rig: GaryRig) {
  rig.root.updateMatrixWorld(true);
  rig.root.traverse((object) => {
    assert.ok(object.position.toArray().every(Number.isFinite));
    assert.ok(object.quaternion.toArray().every(Number.isFinite));
    assert.ok(object.scale.toArray().every(Number.isFinite));
  });
}

test('declarative SKIN_RECIPES, GARY_SKIN_META, DIVINE_FX_THEMES, and SHRINE_MONUMENTS stay in sync and render valid SVG tile icons', () => {
  const hex = (color: number) => `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
  assert.deepEqual(Object.keys(SKIN_RECIPES).sort(), skinIds.slice().sort());
  assert.deepEqual(Object.keys(GARY_SKIN_META).sort(), skinIds.slice().sort());
  const iconKinds = new Set<string>();
  for (const skinId of skinIds) {
    const recipe = SKIN_RECIPES[skinId];
    const meta = GARY_SKIN_META[skinId];
    const palette = GARY_PALETTES[skinId];
    assert.ok(recipe, skinId);
    assert.ok(recipe.palette, `${skinId} needs a palette`);
    assert.equal(typeof recipe.makeHat, 'function', skinId);
    assert.equal(typeof recipe.makeEmblem, 'function', skinId);
    iconKinds.add(meta.hatIcon);

    const swatch = getSkinSwatch(skinId);
    for (const key of ['hat', 'shirt', 'shorts', 'accent'] as const) {
      assert.match(swatch[key], /^#[0-9a-f]{6}$/, `${skinId}.${key}`);
    }
    assert.equal(swatch.shirt, hex(palette.shirt), `${skinId}.shirt must match palette`);
    assert.equal(swatch.shorts, hex(palette.shorts), `${skinId}.shorts must match palette`);
    assert.equal(swatch.accent, hex(palette.shirtDark), `${skinId}.accent must match palette.shirtDark`);
    const svg = renderSkinTileIcon(meta.hatIcon, swatch);
    assert.match(svg, /^<svg /, skinId);
    assert.match(svg, /viewBox="0 0 44 44"/, skinId);
    assert.match(svg, /<\/svg>$/, skinId);
    assert.ok(svg.includes(swatch.hat), `${skinId} icon should be tinted from its swatch`);
  }
  assert.ok(iconKinds.has('marmot'));
  assert.deepEqual(getSkinSwatch('classic'), {
    hat: '#e0473c',
    shirt: '#f2b134',
    shorts: '#3b6bb5',
    accent: '#d9952a',
  });
  assert.equal(GARY_SKIN_META.silver.hatIcon, 'halo');
  assert.equal(getSkinSwatch('silver').shirt, '#f2f7fc');

  for (const fx of DIVINE_FX_THEMES) {
    const svg = renderPowerFxIcon(fx.id, fx.swatch);
    assert.match(svg, /^<svg /);
    assert.match(svg, /<\/svg>$/);
    assert.ok(svg.includes(fx.swatch.primary), `${fx.id} icon should use primary swatch`);
  }

  for (const shrine of SHRINE_MONUMENTS) {
    const svg = renderShrineIcon(shrine.id, shrine.swatch);
    assert.match(svg, /^<svg /);
    assert.match(svg, /<\/svg>$/);
    assert.ok(svg.includes(shrine.swatch.primary), `${shrine.id} icon should use primary swatch`);
  }
});
