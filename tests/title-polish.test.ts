import { TitleAntics } from '../src/render/title-antics';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import {
  GARY_POKE_SECONDS,
  TitleScene,
  pickTitlePokeTarget,
  type GaryPokeKind,
} from '../src/render/title-scene';
import type { GaryRig } from '../src/render/gary-model';
import { titleLogo } from '../src/ui/art';
import { SettingsStore } from '../src/ui/settings';
import { GARY_REACTION_QUIPS, GUST_QUIPS, TITLE_QUIPS, TitleQuipPicker } from '../src/ui/title-quips';
import { FakeElement, installFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

interface TitleSceneInternals {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  stage: THREE.Group;
  tent: THREE.Group;
  sun: THREE.Group;
  peak: THREE.Object3D;
  clouds: THREE.Group[];
  gary: GaryRig;
  friend: { root: THREE.Group; head: THREE.Group; arms: THREE.Group[] };
  sparkle: THREE.Group;
  time: number;
  pointerActive: boolean;
  pointerX: number;
  pointerY: number;
  targetPointerX: number;
  targetPointerY: number;
  gazeX: number;
  gazeY: number;
  gazeWeight: number;
  marmotGazeX: number;
  marmotGazeY: number;
  marmotGazeWeight: number;
  garyPoke: number;
  garyPokeKind: GaryPokeKind;
  marmotPoke: number;
  sunPoke: number;
  windX: number;
  windY: number;
  cloudOffset: number;
  ribbons: { mesh: THREE.Mesh; life: number }[];
  ownedMaterials: Set<THREE.Material>;
  retainedGeometries: Set<THREE.BufferGeometry>;
}

function fakeRenderer(): THREE.WebGLRenderer {
  return {
    domElement: { width: 1280, height: 720 },
    render() {},
  } as unknown as THREE.WebGLRenderer;
}

function projectAnchor(scene: TitleSceneInternals, root: THREE.Object3D, lift: number) {
  const point = root.getWorldPosition(new THREE.Vector3());
  point.y += lift;
  const camera = scene.camera;
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  return point.project(camera);
}

test('titleLogo wraps the clipboard and stamp with stable outer transforms', () => {
  const svg = titleLogo();
  assert.match(svg, /<g transform="translate\(274 184\) rotate\(-2\.5\)">\s*<g class="title-logo-board">/);
  assert.match(svg, /<g transform="translate\(342 296\) rotate\(-6\)">\s*<g class="title-logo-stamp">/);
});

test('title CSS keeps the staggered entrance, mute button and quip styling', () => {
  const css = readFileSync(new URL('../src/ui/pause.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-view=title\] \.title-logo-board\s*\{[^}]*animation:\s*title-board-in/);
  assert.match(css, /\[data-view=title\] \.title-logo-stamp\s*\{[^}]*animation:\s*title-stamp-in/);
  assert.match(css, /\[data-view=title\] \.title-view \.pause-action\s*\{[^}]*animation:\s*title-action-in/);
  assert.match(css, /\[data-view=title\] \.title-mute-btn\s*\{[^}]*animation:\s*title-mute-in/);
  assert.match(css, /\.title-mute-btn\s*\{[\s\S]*?border-radius:\s*50%/);
  assert.match(css, /\[data-view=title\] \.title-mute-btn\s*\{\s*display:\s*grid/);
  assert.match(css, /\.title-quip\s*\{[\s\S]*?pointer-events:\s*none/);
  for (const name of ['title-board-in', 'title-stamp-in', 'title-action-in', 'title-mute-in']) {
    const keyframes = css.match(new RegExp(`@keyframes ${name} \\{[\\s\\S]*?\\n\\}`));
    assert.ok(keyframes, `missing @keyframes ${name}`);
    assert.doesNotMatch(keyframes[0], /\btransform\s*:/, `${name} should not override resting transforms`);
  }
  assert.match(css, /\.title-view \.primary\s*\{[\s\S]*?transform:\s*rotate\(-1deg\)/);
  // Returning from a menu keeps the resting transforms but swaps in a short quick-fade entrance.
  assert.match(css, /\.pause-menu\.title-reentry\[data-view=title\] \.title-logo-board\s*\{[^}]*animation:\s*title-quick-in 180ms/);
  assert.match(css, /\.pause-menu\.title-reentry\[data-view=title\] \.title-logo-stamp\s*\{[^}]*animation:\s*title-quick-in 180ms 30ms/);
  assert.match(css, /\.pause-menu\.title-reentry\[data-view=title\] \.title-view \.pause-action\s*\{[^}]*animation:\s*title-quick-in 170ms/);
  assert.match(css, /\.pause-menu\.title-reentry\[data-view=title\] \.title-mute-btn\s*\{[^}]*animation:\s*title-quick-in 170ms/);
  assert.match(css, /\.pause-menu\.title-reentry\[data-view=title\] \.title-view \.pause-action:nth-child\(1\)\s*\{\s*animation-delay:\s*40ms/);
  assert.match(css, /\.pause-menu\.title-reentry\[data-view=title\] \.title-view \.pause-action:nth-child\(2\)\s*\{\s*animation-delay:\s*70ms/);
  const quickKeyframes = css.match(/@keyframes title-quick-in \{[\s\S]*?\n\}/);
  assert.ok(quickKeyframes);
  assert.doesNotMatch(quickKeyframes[0], /\btransform\s*:/);
});

test('pickTitlePokeTarget honours per-landmark radii and picks the closest hit', () => {
  const anchors = [
    { target: 'gary' as const, ndcX: 0, ndcY: 0 },
    { target: 'marmot' as const, ndcX: 0.12, ndcY: 0 },
    { target: 'sun' as const, ndcX: 0.5, ndcY: 0.5 },
  ];
  assert.equal(pickTitlePokeTarget(anchors, 0.01, 0), 'gary');
  assert.equal(pickTitlePokeTarget(anchors, 0.115, 0), 'marmot');
  // Just inside Gary's 0.18 radius but outside the marmot's 0.13 radius.
  assert.equal(pickTitlePokeTarget(anchors, -0.125, 0), 'gary');
  assert.equal(pickTitlePokeTarget(anchors, 0.5, 0.5), 'sun');
  // Inside the sun's 0.15 radius only when close enough.
  assert.equal(pickTitlePokeTarget(anchors, 0.5, 0.4), 'sun');
  assert.equal(pickTitlePokeTarget(anchors, 0.5, 0.34), null);
  assert.equal(pickTitlePokeTarget(anchors, -0.5, -0.5), null);
});

test('TitleScene tracks the cursor with Gary leading and the marmot following, and snaps reset immediately', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    scene.render(renderer, 0);
    const inner = scene as unknown as TitleSceneInternals;
    const rest = {
      headX: inner.gary.head.rotation.x,
      headY: inner.gary.head.rotation.y,
      torsoX: inner.gary.torso.rotation.x,
      friendHeadX: inner.friend.head.rotation.x,
      friendHeadY: inner.friend.head.rotation.y,
    };
    assert.equal(inner.pointerActive, false);
    assert.equal(inner.sparkle.visible, false);

    scene.setPointer(2, -2);
    assert.equal(inner.pointerActive, true);
    assert.equal(inner.targetPointerX, 1);
    assert.equal(inner.targetPointerY, -1);

    // dt = 0 skips smoothing, so a snapshot never jumps.
    scene.render(renderer, 0);
    assert.equal(inner.pointerX, 0);
    assert.equal(inner.pointerY, 0);
    assert.equal(inner.gazeWeight, 0);
    assert.equal(inner.sparkle.visible, false);

    scene.render(renderer, 0.1);
    const gazeEase = 1 - Math.exp(-0.1 * 7);
    const marmotEase = 1 - Math.exp(-0.1 * 3.5);
    assert.ok(Math.abs(inner.pointerX - gazeEase) < 1e-9);
    assert.ok(Math.abs(inner.pointerY + gazeEase) < 1e-9);
    assert.ok(Math.abs(inner.gazeWeight - gazeEase) < 1e-9);
    assert.ok(Math.abs(inner.gazeX - inner.pointerX) < 1e-9);
    assert.ok(Math.abs(inner.gazeY - inner.pointerY) < 1e-9);
    assert.ok(Math.abs(inner.marmotGazeX - inner.gazeX * marmotEase) < 1e-9);
    assert.ok(Math.abs(inner.marmotGazeY - inner.gazeY * marmotEase) < 1e-9);
    assert.ok(Math.abs(inner.marmotGazeWeight - inner.gazeWeight * marmotEase) < 1e-9);
    assert.ok(inner.marmotGazeX < inner.gazeX, 'marmot gaze should trail Gary');
    assert.ok(inner.marmotGazeWeight < inner.gazeWeight);

    // Sparkle appears at the cursor's unprojected spot.
    assert.equal(inner.sparkle.visible, true);
    assert.ok(inner.sparkle.scale.x > 0.4 && inner.sparkle.scale.x < 0.6);
    inner.camera.updateMatrixWorld();
    inner.camera.matrixWorldInverse.copy(inner.camera.matrixWorld).invert();
    const projected = inner.sparkle.position.clone().project(inner.camera);
    assert.ok(Math.abs(projected.x - inner.pointerX) < 1e-6);
    assert.ok(Math.abs(projected.y - inner.pointerY) < 1e-6);
    assert.ok(Math.abs(inner.sparkle.position.z - 1.6) < 1e-6);

    // Gary leans into the cursor aim; the marmot follows his delayed gaze.
    assert.notEqual(inner.gary.head.rotation.x, rest.headX);
    assert.notEqual(inner.gary.head.rotation.y, rest.headY);
    assert.notEqual(inner.gary.torso.rotation.x, rest.torsoX);
    assert.notEqual(inner.friend.head.rotation.x, rest.friendHeadX);
    assert.notEqual(inner.friend.head.rotation.y, rest.friendHeadY);

    // No more world/camera parallax: stage, sun, peak and clouds use resting positions.
    const aspect = 1280 / 720;
    const h = Math.max(5, 7.45 / aspect);
    const w = h * aspect;
    const t = inner.time;
    assert.ok(Math.abs(inner.stage.position.x - (w * 0.155 + 0.022 * Math.sin(t * 0.65))) < 1e-9);
    assert.ok(Math.abs(inner.stage.position.y - -(h - 5) * 0.2) < 1e-9);
    assert.ok(Math.abs(inner.sun.position.x - 5 * aspect * 0.37) < 1e-9);
    assert.ok(Math.abs(inner.sun.position.y - 1.84) < 1e-9);
    assert.ok(Math.abs(inner.peak.position.x - 5 * aspect * 0.37) < 1e-9);
    assert.ok(
      Math.abs(inner.clouds[1].position.x - (5 * aspect * -0.46 + 0.48 * Math.sin(t * 0.14 + 1))) < 1e-9,
    );

    // Cursor moving left behind Gary cranes his head back.
    const rightHeadY = inner.gary.head.rotation.y;
    scene.setPointer(-1, 1);
    for (let i = 0; i < 20; i++) scene.render(renderer, 0.1);
    assert.ok(inner.gary.head.rotation.y < rightHeadY);
    assert.ok(inner.gary.head.rotation.y < rest.headY);
    assert.ok(inner.gary.head.rotation.x < rest.headX);

    // Smooth reset eases gaze and sparkle away.
    const beforeX = inner.pointerX;
    scene.resetPointer();
    assert.equal(inner.pointerActive, false);
    assert.equal(inner.targetPointerX, 0);
    assert.equal(inner.targetPointerY, 0);
    scene.render(renderer, 0.1);
    assert.ok(Math.abs(inner.pointerX) < Math.abs(beforeX) && Math.abs(inner.pointerX) > 0.05);
    scene.render(renderer, 2);
    assert.ok(Math.abs(inner.pointerX) < 1e-4);
    assert.ok(Math.abs(inner.pointerY) < 1e-4);
    assert.equal(inner.sparkle.visible, false);

    // Immediate reset snaps gaze + sparkle off for reduced motion.
    scene.setPointer(1, 1);
    scene.render(renderer, 0.3);
    assert.equal(inner.sparkle.visible, true);
    scene.resetPointer(true);
    assert.equal(inner.pointerX, 0);
    assert.equal(inner.pointerY, 0);
    assert.equal(inner.gazeX, 0);
    assert.equal(inner.gazeY, 0);
    assert.equal(inner.gazeWeight, 0);
    assert.equal(inner.marmotGazeX, 0);
    assert.equal(inner.marmotGazeY, 0);
    assert.equal(inner.marmotGazeWeight, 0);
    assert.equal(inner.sparkle.visible, false);
  } finally {
    dom.restore();
  }
});

test('TitleScene Gary pokes cycle beanie, teeter and spin, then restore his resting rig', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    scene.render(renderer, 0);
    const inner = scene as unknown as TitleSceneInternals;
    assert.equal(GARY_POKE_SECONDS, 1.45);
    const garyPoint = () => projectAnchor(inner, inner.gary.root, 0.7);
    const pokeGary = () => {
      const point = garyPoint();
      return scene.poke(point.x, point.y);
    };

    // 1. Beanie pop & catch: hat launches, Gary hops, stares up with wide eyes.
    const beanie = pokeGary();
    assert.ok(beanie);
    assert.equal(beanie.target, 'gary');
    assert.equal(beanie.garyReaction, 'beanie');
    assert.ok(beanie.screenX > 0 && beanie.screenX < 1);
    assert.ok(beanie.screenY > 0 && beanie.screenY < 1);
    assert.ok(beanie.screenY < 1 - (garyPoint().y * 0.5 + 0.5));
    assert.equal(inner.garyPoke, 1);
    assert.equal(inner.marmotPoke, 0);
    assert.equal(inner.sunPoke, 0);
    assert.ok(Math.abs(inner.gary.hat.position.y - 0.23) < 0.05);

    scene.render(renderer, 0.4);
    assert.ok(inner.garyPoke > 0 && inner.garyPoke < 1);
    assert.ok(inner.gary.hat.position.y > 0.33);
    assert.ok(inner.gary.root.position.y > 0.45);
    assert.ok(inner.gary.eyeL.scale.y > 1.02);
    assert.ok(inner.gary.head.rotation.x < -1.4);
    scene.render(renderer, GARY_POKE_SECONDS);
    assert.equal(inner.garyPoke, 0);
    assert.ok(Math.abs(inner.gary.hat.position.y - 0.23) < 1e-9);
    assert.ok(Math.abs(inner.gary.root.position.y - 0.363) < 0.01);
    assert.ok(Math.abs(inner.gary.root.position.x) < 1e-9);
    assert.ok(Math.abs(inner.gary.body.rotation.x) < 1e-9);
    assert.ok(Math.abs(inner.gary.body.rotation.y - 1.22) < 1e-9);
    assert.ok(Math.abs(inner.gary.hipL.rotation.x - 0.33) < 1e-9);
    assert.ok(Math.abs(inner.gary.hipR.rotation.x + 0.32) < 1e-9);
    assert.ok(Math.abs(inner.gary.hat.rotation.z) < 1e-9);

    // 2. Teeter: stumbles toward the edge, windmills arms, marmot raises its paws.
    const teeter = pokeGary();
    assert.ok(teeter);
    assert.equal(teeter.garyReaction, 'teeter');
    scene.render(renderer, 0.35);
    assert.ok(inner.gary.root.position.x > 0.05);
    assert.ok(inner.gary.torso.rotation.x > 0.7);
    assert.ok(inner.gary.body.rotation.x > 0.05);
    assert.ok(inner.gary.hipL.rotation.x > 0.6);
    assert.ok(inner.friend.head.rotation.y < -0.8);
    assert.ok(inner.friend.arms[0].rotation.x < -2.3);
    scene.render(renderer, 3);
    assert.equal(inner.garyPoke, 0);
    assert.ok(Math.abs(inner.gary.root.position.x) < 1e-9);
    assert.ok(Math.abs(inner.gary.body.rotation.x) < 1e-9);
    assert.ok(Math.abs(inner.gary.torso.rotation.x) < 1);
    assert.ok(Math.abs(inner.gary.hipL.rotation.x - 0.33) < 1e-9);
    assert.ok(Math.abs(inner.gary.hipR.rotation.x + 0.32) < 1e-9);
    assert.ok(inner.friend.head.rotation.y > -0.45);
    assert.ok(Math.abs(inner.friend.root.rotation.z) < 1e-9);

    // 3. Spin: full 360 with a mid-spin double-take, shrug, then back to reaching.
    const spin = pokeGary();
    assert.ok(spin);
    assert.equal(spin.garyReaction, 'spin');
    scene.render(renderer, 0.35);
    assert.ok(Math.abs(inner.gary.body.rotation.y - 1.22) > 0.4);
    assert.ok(inner.gary.shoulderL.rotation.z < -0.1);
    assert.ok(inner.gary.shoulderR.rotation.z > 0.5);
    scene.render(renderer, 0.4);
    assert.ok(Math.abs(inner.gary.body.rotation.y - (1.22 + Math.PI)) < 0.16);
    scene.render(renderer, 3);
    assert.equal(inner.garyPoke, 0);
    assert.ok(Math.abs(inner.gary.body.rotation.y - 1.22) < 1e-9);
    assert.ok(Math.abs(inner.gary.head.rotation.z) < 1e-9);
    assert.ok(Math.abs(inner.gary.shoulderL.rotation.z - 0.13) < 0.01);
    assert.ok(Math.abs(inner.gary.shoulderR.rotation.z - 0.31) < 0.01);
    assert.ok(Math.abs(inner.gary.root.position.x) < 1e-9);

    // 4. Fourth poke wraps back around to the beanie.
    const wrap = pokeGary();
    assert.ok(wrap);
    assert.equal(wrap.garyReaction, 'beanie');
    scene.render(renderer, 2);

    // Marmot and sun keep their original short reactions.
    const marmotPoint = projectAnchor(inner, inner.friend.root, 0.45);
    const marmotHit = scene.poke(marmotPoint.x, marmotPoint.y);
    assert.ok(marmotHit);
    assert.equal(marmotHit.target, 'marmot');
    assert.equal(marmotHit.garyReaction, undefined);
    scene.render(renderer, 0.1);
    assert.ok(inner.friend.root.position.y > 0.05);
    scene.render(renderer, 2);
    assert.ok(Math.abs(inner.friend.root.position.y) < 1e-9);

    const sunPoint = projectAnchor(inner, inner.sun, 0);
    const sunHit = scene.poke(sunPoint.x, sunPoint.y);
    assert.ok(sunHit);
    assert.equal(sunHit.target, 'sun');
    assert.equal(sunHit.garyReaction, undefined);
    scene.render(renderer, 0.1);
    assert.ok(inner.sun.scale.x > 1.02);
    assert.ok(inner.sun.rotation.z - inner.time * 0.05 > 0.1);
    scene.render(renderer, 2);
    assert.ok(Math.abs(inner.sun.scale.x - 1) < 1e-9);
    assert.ok(Math.abs(inner.sun.rotation.z - inner.time * 0.05) < 1e-9);
    assert.equal(scene.poke(-1, -1), null);
  } finally {
    dom.restore();
  }
});

test('TitleScene.gust spawns wind ribbons, bends the diorama, and restores once spent', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    scene.render(renderer, 0);
    const inner = scene as unknown as TitleSceneInternals;
    assert.equal(inner.tent.parent, inner.stage);
    assert.equal(inner.tent.rotation.z, 0);
    assert.equal(inner.tent.scale.y, 0.5);

    const baseMaterials = inner.ownedMaterials.size;
    // Strength clamps up to 0.25 and spawns four owned ribbon meshes.
    const anchor = scene.gust(0, 0, 1, 0, 0.01);
    assert.ok(anchor.screenX > 0 && anchor.screenX < 1);
    assert.ok(anchor.screenY > 0 && anchor.screenY < 1);
    assert.ok(Math.abs(inner.windX - 0.25) < 1e-9);
    assert.equal(inner.windY, 0);
    assert.equal(inner.ribbons.length, 4);
    assert.equal(inner.ownedMaterials.size, baseMaterials + 4);
    for (const ribbon of inner.ribbons) assert.equal(ribbon.mesh.parent, inner.scene);

    scene.render(renderer, 1.5);
    assert.equal(inner.ribbons.length, 0);
    assert.equal(inner.ownedMaterials.size, baseMaterials);
    assert.ok(inner.cloudOffset > 0);
    assert.equal(inner.windX, 0);
    assert.equal(inner.windY, 0);
    assert.equal(inner.tent.rotation.z, 0);
    assert.equal(inner.tent.scale.y, 0.5);
    assert.equal(inner.friend.root.rotation.z, 0);

    // Strong rightward gust decays exponentially, drifts clouds and leans the whole camp.
    const cloudBefore = inner.clouds[1].position.x;
    scene.gust(0, 0, 1, 0, 1);
    const windStart = inner.windX;
    assert.ok(Math.abs(windStart - 1) < 1e-9);
    assert.equal(inner.ribbons.length, 4);
    const strongMaterials = inner.ownedMaterials.size;
    assert.equal(strongMaterials, baseMaterials + 4);
    scene.render(renderer, 0.1);
    const windDecayed = windStart * Math.exp(-0.1 * 2.4);
    assert.ok(Math.abs(inner.windX - windDecayed) < 1e-9);
    assert.ok(inner.tent.rotation.z < 0 && inner.tent.rotation.z >= -0.14 - 1e-9);
    assert.ok(inner.tent.scale.y < 0.5);
    assert.ok(inner.friend.root.rotation.z < 0);
    assert.ok(inner.gary.hat.rotation.z < 0);
    assert.ok(inner.gary.torso.rotation.x > 0.45);
    assert.ok(inner.clouds[1].position.x > cloudBefore);
    assert.ok(inner.cloudOffset > 0);

    scene.render(renderer, 0.55);
    assert.equal(inner.ribbons.length, 0);
    assert.equal(inner.ownedMaterials.size, baseMaterials);
    assert.ok(inner.windX > 0.03);

    scene.render(renderer, 5);
    assert.equal(inner.windX, 0);
    assert.equal(inner.windY, 0);
    assert.equal(inner.tent.rotation.z, 0);
    assert.equal(inner.tent.scale.y, 0.5);
    assert.equal(inner.friend.root.rotation.z, 0);
    assert.equal(inner.gary.hat.rotation.z, 0);
    assert.equal(inner.gary.root.position.x, 0);
    assert.ok(Math.abs(inner.cloudOffset) <= 3.4 + 1e-9);
    assert.ok(Number.isFinite(inner.clouds[1].position.x));

    // Directions are normalized before entering the wind state.
    scene.gust(0, 0, 0, -3, 1);
    assert.ok(Math.abs(inner.windX) < 1e-9);
    assert.ok(Math.abs(inner.windY + 1) < 1e-9);
  } finally {
    dom.restore();
  }
});

test('title quips cover gust and Gary reaction pools, all short and cycling independently', () => {
  for (const lines of [...Object.values(TITLE_QUIPS), ...Object.values(GARY_REACTION_QUIPS), GUST_QUIPS]) {
    assert.ok(lines.length >= 3);
    for (const line of lines) {
      assert.ok(line.length <= 30, `quip too long: "${line}"`);
      assert.ok(!/\b[A-Z][a-z]/.test(line), `no Capitalised Words in quips: "${line}"`);
    }
  }
  assert.deepEqual(GARY_REACTION_QUIPS, {
    beanie: ['my beanie!!', 'catch it!!', 'hey!! my hat!!'],
    teeter: ['WHOA WHOA!!', 'too close!!', 'almost fell!!'],
    spin: ['ghost??', 'who did that?!', 'must be wind'],
  });
  assert.deepEqual(GUST_QUIPS, ['WHOA!!', 'breezy!!', 'so windy!!', 'my hat!!']);

  const picker = new TitleQuipPicker();
  for (const reaction of ['beanie', 'teeter', 'spin'] as const) {
    const lines: readonly string[] = GARY_REACTION_QUIPS[reaction];
    assert.deepEqual(lines.map(() => picker.next('gary', reaction)), [...lines]);
    assert.equal(picker.next('gary', reaction), lines[0]);
  }
  // Base landmark pools use their original lists and are untouched by reaction/gust picks.
  for (const target of ['gary', 'marmot', 'sun'] as const) {
    const lines: readonly string[] = TITLE_QUIPS[target];
    assert.deepEqual(lines.map(() => picker.next(target)), [...lines]);
    assert.equal(picker.next(target), lines[0]);
  }
  assert.deepEqual(GUST_QUIPS.map(() => picker.nextGust()), [...GUST_QUIPS]);
  assert.equal(picker.nextGust(), GUST_QUIPS[0]);
  assert.equal(picker.next('gary', 'beanie'), GARY_REACTION_QUIPS.beanie[1]);
  assert.equal(picker.next('marmot'), TITLE_QUIPS.marmot[1]);
  assert.equal(picker.next('sun'), TITLE_QUIPS.sun[1]);
});

test('Pause renders and syncs the title quick-mute button without starting a climb', async () => {
  const dom = installFakeDom();
  try {
    const { Pause } = await import('../src/ui/pause');
    const store = new SettingsStore(false);
    const container = new FakeElement('div');
    let starts = 0;
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => { throw new Error('sim not needed on the title screen'); },
      store,
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onStart: () => { starts++; },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
    );
    void pause;

    const menu = container.children.find((child) => child.classList.contains('pause-menu'));
    assert.ok(menu);
    assert.equal(menu.dataset.view, 'title');
    const panel = menu.children.find((child) => child.classList.contains('pause-panel'));
    assert.ok(panel);
    const muteBtn = menu.children.find((child) => child.classList.contains('title-mute-btn'));
    assert.ok(muteBtn);
    assert.equal(muteBtn.parentNode, menu);
    assert.ok(!panel.contains(muteBtn));

    assert.equal(muteBtn.type, 'button');
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(muteBtn.getAttribute('aria-label'), 'Mute audio');
    assert.equal(muteBtn.title, 'Mute audio (M)');
    assert.match(muteBtn.innerHTML, /viewBox/);
    assert.doesNotMatch(muteBtn.innerHTML, /#b82920/);
    assert.equal((muteBtn.innerHTML.match(/<path/g) ?? []).length, 3);

    muteBtn.trigger('click');
    assert.equal(store.value.muted, true);
    assert.equal(menu.dataset.view, 'title');
    assert.equal(starts, 0);
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(muteBtn.getAttribute('aria-label'), 'Unmute audio');
    assert.equal(muteBtn.title, 'Unmute audio (M)');
    assert.match(muteBtn.innerHTML, /#b82920/);
    assert.equal((muteBtn.innerHTML.match(/<path/g) ?? []).length, 2);

    dom.dispatchWindow('keydown', {
      key: 'm',
      target: container,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
    });
    assert.equal(store.value.muted, false);
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'false');

    store.update({ muted: true });
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true');
    store.setKeybind('mute', 'n');
    assert.equal(muteBtn.title, 'Unmute audio (N)');

    let prevented = 0;
    dom.dispatchWindow('keydown', {
      key: ' ',
      target: muteBtn,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: () => { prevented++; },
    });
    assert.equal(menu.dataset.view, 'title');
    assert.equal(starts, 0);
    assert.equal(prevented, 0);
  } finally {
    dom.restore();
  }
});

test('the marmot can steal a hat, follow Gary into the Locker and give it back', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    const inner = scene as unknown as TitleSceneInternals;
    scene.render(renderer, 0);
    const head = projectAnchor(inner, inner.gary.head, 0);
    scene.gust(head.x, head.y, -1, 0, 1);
    scene.render(renderer, 0.1);
    assert.ok(inner.gary.hat.visible);
    scene.gust(head.x, head.y, 1, -0.5, 1);
    scene.render(renderer, 1);
    assert.ok(!inner.gary.hat.visible);
    scene.setWardrobePreview(true);
    scene.render(renderer, 0);
    assert.ok(inner.friend.root.visible);
    assert.ok(!inner.gary.hat.visible);
    const friend = projectAnchor(inner, inner.friend.root, 0.45);
    assert.equal(scene.poke(friend.x, friend.y)?.target, 'marmot');
    scene.render(renderer, 0.1);
    assert.ok(inner.gary.hat.visible);
    scene.dispose();
  } finally {
    dom.restore();
  }
});

test('Locker secrets respect timing and reset on exit', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    scene.setWardrobePreview(true);
    for (let i = 1; i <= 16; i++) {
      scene.setShowcase(i * Math.PI / 4, '#ffffff');
      scene.render(renderer, 0.1, 1);
    }
    assert.ok(!scene.takeQuip());
    for (let i = 17; i <= 32; i++) scene.setShowcase(i * Math.PI / 4, '#ffffff');
    assert.ok(scene.takeQuip());
    scene.setShowcase(9 * Math.PI, '#ffffff');
    scene.render(renderer, 0.1, 3);
    assert.ok(scene.takeQuip());
    scene.render(renderer, 0.1, 3);
    assert.ok(!scene.takeQuip());
    for (let i = 0; i < 5; i++) scene.poseGary();
    assert.ok(scene.takeQuip());
    scene.setWardrobePreview(false);
    scene.render(renderer, 0);
    assert.ok(!scene.takeQuip());
    scene.dispose();
  } finally {
    dom.restore();
  }
});

test('title secrets time out, and the idle takeover waits for uninterrupted inactivity', () => {
  const dom = installFakeDom();
  try {
    const scene = new TitleScene();
    const renderer = fakeRenderer();
    const inner = scene as unknown as TitleSceneInternals;
    scene.render(renderer, 0);
    const sun = projectAnchor(inner, inner.sun, 0);
    for (let i = 0; i < 10; i++) scene.poke(sun.x, sun.y);
    assert.ok(scene.takeQuip());
    scene.render(renderer, 0.1, 6);
    scene.poke(sun.x, sun.y);
    assert.ok(!scene.takeQuip());
    for (let i = 0; i < 3; i++) scene.antics.logo();
    assert.ok(!scene.takeQuip());
    scene.render(renderer, 0.1, 1.2);
    assert.ok(scene.takeQuip());
    scene.render(renderer, 0.1, 250);
    scene.antics.wake();
    scene.render(renderer, 0.1, 120);
    assert.ok(inner.gary.hat.visible);
    scene.render(renderer, 0.1, 180);
    assert.ok(!inner.gary.hat.visible);
    scene.setReducedMotion(true);
    scene.render(renderer, 0, 301);
    assert.ok(inner.gary.hat.visible);
    scene.dispose();
  } finally {
    dom.restore();
  }
});

test('title gesture sequences expire, and a full marmot crowd disperses after filing', () => {
  const a = new TitleAntics();
  a.landmark('G');
  a.landmark('M');
  a.tick(2, false, 0);
  a.landmark('G');
  a.landmark('M');
  assert.equal(a.trick, null);
  a.landmark('G');
  a.landmark('M');
  assert.equal(a.trick, 'handshake');
  a.tick(4, false, 0);
  for (let i = 0; i < 7; i++) a.landmark('M');
  assert.ok(a.discoveries.has('army'));
  assert.ok(a.recruits > 0);
  a.tick(10, false, 0);
  assert.equal(a.recruits, 0);
  for (let i = 0; i <= 40; i++) a.orbit(Math.sin(i * Math.PI / 10), Math.cos(i * Math.PI / 10));
  assert.equal(a.trick, 'fall');
  a.switchMenu();
  for (let i = 0; i < 3; i++) a.lockerTap('hat');
  assert.equal(a.trick, 'inspect');
  a.tick(3, true, 0);
  assert.ok(a.hatBackwards);
  a.switchMenu();
  assert.ok(!a.hatBackwards);
});

test('idle vignettes wait for quiet, yield to input and vary between title visits', () => {
  const memory = {};
  const first = new TitleAntics(memory);
  first.tick(29, false, 0);
  first.updateIdleStory(0.1, false, true);
  assert.equal(first.story, null);
  first.updateIdleStory(0.1, true, true);
  assert.equal(first.story, 'chapter');
  first.wake();
  first.updateIdleStory(0.2, true, true);
  assert.equal(first.story, null);

  const next = new TitleAntics(memory);
  next.tick(29, false, 0);
  next.updateIdleStory(0.1, true, true);
  assert.equal(next.story, 'stare');
});

test('sparkle attempts require deliberate proximity and can be interrupted', () => {
  const a = new TitleAntics();
  a.watchSpark(2, false, true);
  assert.equal(a.trick, null);
  a.watchSpark(1, true, true);
  assert.equal(a.trick, 'missSpark');
  a.tick(3.4, false, 0);
  a.watchSpark(1, true, true);
  assert.equal(a.trick, null);
  a.tick(3, false, 0);
  a.watchSpark(1, true, true);
  a.tick(6, false, 0);
  a.watchSpark(1, true, true);
  assert.equal(a.trick, 'catchSpark');
  a.watchSpark(0.1, false, true);
  assert.equal(a.trick, 'missSpark');
});
