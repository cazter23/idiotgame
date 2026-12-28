import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { makeMarmot, makeMarmotShapes } from '../src/render/models/creatures';
import { toonVertexColors } from '../src/render/materials';
import { buildLandmarks, onMarmotEvent } from '../src/render/scenery/landmarks';
import { BiomeMap } from '../src/render/biomes';
import { WorldView } from '../src/render/world';
import {
  makeMarmotPerformance, resetMarmotPerformance, updateMarmotPerformance, type MarmotPerformance,
} from '../src/render/vignettes/marmot-anim';
import { LEVELS, MARMOT_GAGS, type MarmotGag } from '../src/sim/level';
import { Sim, type SimEvent } from '../src/sim/sim';
import { withFakeDom } from './fake-dom';
import { SEED, makeTestLevel } from './helpers';

function makeActor(gag?: MarmotGag, party = false, paddle?: Mesh) {
  return makeMarmotPerformance(makeMarmot({ gag, beanie: true, stage: true }), 600, 1, gag, true, party, paddle);
}

function tick(actor: MarmotPerformance, offset: number, seconds: number, start = 0, reduced = false, won = false) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    updateMarmotPerformance(actor, actor.x + offset, 1 / 60, start + i / 60, reduced, won);
  }
}

function cue(actor: MarmotPerformance, event: SimEvent) {
  onMarmotEvent(actor, event, actor.x + 100, 1, []);
}

test('all campaign mountains have three distinct cameos and every original gag is represented once', () => {
  const gags = LEVELS.flatMap((entry) => {
    const cameos = entry.build().marmots ?? [];
    assert.equal(cameos.length, 3, entry.id);
    assert.equal(new Set(cameos.map(({ x }) => x)).size, cameos.length, entry.id);
    for (const cameo of cameos) {
      assert.ok(cameo.gag, entry.id);
      assert.ok((cameo.z ?? -2.1) < 0, entry.id);
    }
    return cameos.map(({ gag }) => gag);
  });
  assert.deepEqual([...gags].sort(), [...MARMOT_GAGS.slice(0, 18)].sort());
});

test('every gag builds and completes a performance with finite transforms and the same scene objects', () => {
  for (const gag of MARMOT_GAGS) {
    const actor = makeActor(gag);
    const stage = actor.rig.root;
    const objects = new Set<number>();
    stage.traverse((node) => objects.add(node.id));
    assert.ok(objects.size > 1, gag);
    tick(actor, -120, 0.55);
    tick(actor, 35, 1.08, 0.55);
    assert.equal(actor.phase, 'payoff', gag);
    tick(actor, 105, 1, 1.63);
    assert.equal(actor.phase, 'done', gag);
    stage.updateMatrixWorld();
    stage.traverse((node) => {
      assert.ok(objects.delete(node.id), gag);
      assert.ok(node.matrixWorld.elements.every(Number.isFinite), gag);
    });
    assert.equal(objects.size, 0, gag);
  }
});

test('dense courses reuse baked prop buffers while keeping every animated pivot', () => {
  const batches = { material: toonVertexColors(), geometries: new Map() };
  const shapes = makeMarmotShapes();
  for (const gag of MARMOT_GAGS) {
    const rig = makeMarmot({ gag, batches }, shapes);
    const cached = batches.geometries.size;
    const second = makeMarmot({ gag, batches }, shapes);
    assert.equal(batches.geometries.size, cached, gag);
    assert.ok(cached > 0 && rig.pupils.every((pupil) => pupil.parent === rig.head), gag);
    const actor = makeMarmotPerformance(second, 600, 1, gag, false);
    tick(actor, -140, 0.4);
    tick(actor, 15, 0.8);
    assert.equal(actor.phase, 'payoff', gag);
    if (second.set.tool) assert.ok(second.root.getObjectById(second.set.tool.id), gag);
  }
});

test('an encounter needs a fresh approach after Gary leaves the rearm radius', () => {
  const actor = makeActor('practiceHop');
  const doll = actor.rig.set.doll!;
  const idle = doll.quaternion.clone();
  tick(actor, -175, 0.4);
  assert.equal(actor.phase, 'notice');
  tick(actor, 25, 0.72);
  assert.equal(actor.phase, 'payoff');
  assert.ok(doll.quaternion.angleTo(idle) > 0.5);
  tick(actor, 30, 2.1);
  for (const offset of [220, -214, 218, -220]) tick(actor, offset, 0.2);
  assert.equal(actor.phase, 'done');
  assert.ok(doll.quaternion.equals(idle));
  tick(actor, 620, 0.2);
  tick(actor, 90, 2);
  assert.equal(actor.phase, 'payoff', 'the scene also plays when Gary pauses during his approach');
});

test('portrait framing can start the payoff while Gary is still approaching', () => {
  const actor = makeActor('practiceHop');
  for (let i = 0; i < 62; i++) {
    updateMarmotPerformance(actor, actor.x - 288 + i * 2, 1 / 60, i / 60, false, false, 150);
  }
  assert.equal(actor.phase, 'payoff');
});

test('the six new gags react through their equipment and assistants', () => {
  const x = 600, y = 0;
  const impact: SimEvent = { type: 'boulderLanded', x, y, god: true };
  const lightning: SimEvent = { type: 'lightning', x, y, hitGary: false };
  const gust: SimEvent = { type: 'gust', x, y, dx: -1, dy: 0, strength: 4 };
  const safety = makeActor('safetyDemo');
  const dollX = safety.rig.set.doll!.position.x;
  cue(safety, gust);
  tick(safety, -280, 0.2);
  assert.ok(safety.rig.set.doll!.position.x < dollX, 'the dummy blows back into the instructor');
  cue(safety, impact);
  tick(safety, -280, 0.2);
  assert.ok(safety.rig.helmet?.visible && safety.rig.set.assistant?.helmet?.visible);

  const burrow = makeActor('burrowRelay');
  tick(burrow, -130, 0.45);
  tick(burrow, 10, 0.7);
  const moustache = burrow.rig.set.tool!;
  assert.ok(moustache.visible);
  const attached = moustache.position.clone();
  cue(burrow, gust);
  tick(burrow, 10, 0.2);
  assert.ok(moustache.position.distanceTo(attached) > 0.3);
  cue(burrow, lightning);
  tick(burrow, 10, 0.2);
  assert.ok(!moustache.visible && burrow.rig.performer.position.y < -0.6);

  const camera = makeActor('fieldCamera');
  tick(camera, -100, 0.45);
  tick(camera, 10, 0.7);
  assert.ok(camera.rig.set.detail?.visible, 'the photo ejects at the end of the shot');
  const tracking = camera.rig.set.tool!.quaternion.clone();
  cue(camera, gust);
  tick(camera, 10, 0.2);
  assert.ok(camera.rig.set.tool!.quaternion.angleTo(tracking) > 0.75);

  const gauge = makeActor('impactLab');
  const needle = gauge.rig.set.detail!;
  const center = needle.quaternion.clone();
  cue(gauge, impact);
  tick(gauge, -280, 0.7);
  assert.ok(needle.quaternion.angleTo(center) > 0.8);
  assert.ok(Math.abs(gauge.rig.set.tool!.rotation.z) > 1);
  const markings = gauge.rig.set.extra!;
  const height = markings.position.y;
  cue(gauge, lightning);
  tick(gauge, -280, 0.25);
  assert.ok(markings.position.y < height);

  const rescue = makeActor('emergencyCrew');
  const trampoline = rescue.rig.set.tool!;
  const width = trampoline.scale.x;
  const foldedX = trampoline.position.x;
  cue(rescue, gust);
  tick(rescue, -280, 0.2);
  assert.ok(trampoline.scale.x < width);
  cue(rescue, { type: 'death', kind: 'splat', cause: '', x, y });
  tick(rescue, -280, 0.35);
  assert.ok(trampoline.position.x > foldedX && trampoline.scale.x > width, 'the crew deploys for a nearby death');

  const office = makeActor('stampOffice');
  const marked = () => office.rig.set.extra?.children.find((child) => child.visible)?.name;
  cue(office, { type: 'shrine', tier: 1, to: '', power: 'gust', x, y });
  tick(office, -280, 0.2);
  assert.equal(marked(), 'check');
  cue(office, impact);
  tick(office, -280, 0.2);
  assert.equal(marked(), 'cross');
  cue(office, { type: 'win', seconds: 80 });
  tick(office, -280, 0.2);
  assert.equal(marked(), 'star');
});

test('higher-priority lightning supersedes flailing and reset clears the reaction and prop pose', () => {
  const actor = makeActor('impactLab');
  const markings = actor.rig.set.extra!;
  const height = markings.position.y;
  cue(actor, { type: 'lightning', x: 600, y: 0, hitGary: false });
  cue(actor, { type: 'gust', x: 610, y: 0, dx: 1, dy: 0, strength: 5 });
  tick(actor, -150, 0.3);
  assert.equal(actor.reaction, 'lightning');
  assert.ok(markings.position.y < height);
  resetMarmotPerformance(actor);
  assert.equal(actor.reaction, null);
  assert.equal(actor.phase, 'busy');
  assert.equal(markings.position.y, height);
});

test('reduced motion keeps reactive poses readable without a spinning gauge or bouncing performers', () => {
  const actor = makeActor('impactLab');
  const needle = actor.rig.set.detail!;
  cue(actor, { type: 'gust', x: 600, y: 0, dx: 1, dy: 0, strength: 4 });
  tick(actor, -260, 0.2, 0, true);
  const pose = needle.quaternion.clone();
  const height = actor.rig.performer.position.y;
  tick(actor, -260, 0.35, 0.2, true);
  assert.ok(needle.quaternion.equals(pose));
  assert.equal(actor.rig.performer.position.y, height);
  resetMarmotPerformance(actor);
  cue(actor, { type: 'gust', x: 600, y: 0, dx: 1, dy: 0, strength: 4 });
  tick(actor, -260, 0.2);
  assert.ok(needle.quaternion.angleTo(pose) > 0.5);
});

test('summit party appears on win, lifts a large Super-Boop score and hides on restart', () => {
  const scores = [new PlaneGeometry(), new PlaneGeometry(), new PlaneGeometry()];
  const paddle = new Mesh(scores[0]);
  const actor = makeActor(undefined, true, paddle);
  assert.ok(!actor.rig.root.visible);
  onMarmotEvent(actor, { type: 'sunBoop', x: 700, y: 0, style: 'highFive', count: 1 }, 700, 0, scores);
  tick(actor, 80, 0.7, 0, false, true);
  assert.ok(actor.rig.root.visible && paddle.visible);
  assert.equal(paddle.geometry, scores[1]);
  const regular = paddle.scale.x;
  onMarmotEvent(actor, { type: 'sunBoop', x: 700, y: 0, style: 'superBoop' }, 700, 0, scores);
  tick(actor, 80, 0.3, 0.7, false, true);
  const startingHeight = paddle.position.y;
  tick(actor, 80, 0.7, 1, false, true);
  assert.equal(paddle.geometry, scores[0]);
  assert.ok(paddle.scale.x > regular && paddle.position.y > startingHeight);
  resetMarmotPerformance(actor);
  assert.ok(!actor.rig.root.visible && !paddle.visible);
});

test('marmot shape disposal and batched landmark cleanup never leak primitive buffers', () => {
  const shapes = makeMarmotShapes();
  const disposed: string[] = [];
  const track = (geo: { dispose: () => void }, name: string) => {
    const orig = geo.dispose.bind(geo);
    geo.dispose = () => {
      disposed.push(name);
      orig();
    };
  };
  track(shapes.sphere, 'sphere');
  track(shapes.getBox(), 'box');
  track(shapes.getCyl(), 'cyl');
  track(shapes.getCone(), 'cone');
  shapes.dispose();
  assert.deepEqual(disposed, ['sphere', 'box', 'cyl', 'cone']);

  // Batched dense course (>24 marmots) registers disposers and tears down cleanly without throwing.
  const denseCameos = Array.from({ length: 26 }, (_, i) => ({
    x: 200 + i * 60,
    z: -2.1,
    facing: 1 as const,
    gag: MARMOT_GAGS[i % MARMOT_GAGS.length],
  }));
  const sim = new Sim({ level: makeTestLevel({ marmots: denseCameos }), seed: SEED });
  const disposers: (() => void)[] = [];
  const res = buildLandmarks(sim, new Group(), new Group(), new BiomeMap(sim.level.biomes), (fn) => disposers.push(fn));
  assert.ok(res.marmots.length >= 26);
  for (const fn of disposers) fn();
});

test('WorldView frame-1 marmot frustum culling syncs fresh camera and marmot matrices', () => {
  withFakeDom(() => {
    const sim = new Sim({
      level: makeTestLevel({
        marmots: [{ x: 1600, z: -2.1, facing: 1, gag: 'safetyDemo' }],
      }),
      seed: SEED,
    });
    const scene = new Scene();
    const world = new WorldView(scene, sim, true);
    // Simulate frame 1 before WebGLRenderer runs scene.updateMatrixWorld() or camera.updateMatrixWorld().
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 200);
    camera.position.set(1600 / 40, -1800 / 40 + 4, 24);
    camera.lookAt(1600 / 40, -1800 / 40 + 2, -2.1);
    // Deliberately leave scene/camera world matrices un-updated to mirror Three.js onBeforeRender timing.
    scene.onBeforeRender(
      {} as WebGLRenderer,
      scene,
      camera,
      new PlaneGeometry(),
      toonVertexColors(),
      new Group(),
    );
    const cameo = scene.getObjectByName('safetyDemo');
    assert.ok(cameo, 'expected safetyDemo marmot in scene');
    assert.equal(cameo.visible, true, 'frame-1 culling must not hide an on-screen marmot with un-synced matrixWorld');
    world.dispose();
  });
});
