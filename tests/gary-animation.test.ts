import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { CHASE_POSES, GaryAnimation } from '../src/render/gary-animation';
import { GaryView } from '../src/render/gary-view';
import type { GaryTrapKind, LuringHazardKind } from '../src/sim/hazards/hazard';
import { mountain, run, ticks } from './helpers';

test('Gary looks, gasps, celebrates and crouches before charging the bear', () => {
  const sim = mountain(1700);
  const animation = new GaryAnimation();
  run(sim, 6, s => s.gary.state === 'notice');
  assert.equal(sim.gary.target?.kind, 'bear');
  const look = animation.sample(sim);
  assert.ok(look.gazeX > 0);
  assert.equal(look.headTurn, 0);
  ticks(sim, 21);
  const gasp = animation.sample(sim);
  assert.ok(gasp.headTurn > 0 && gasp.lean < 0);
  ticks(sim, 12);
  const delighted = animation.sample(sim);
  assert.ok(delighted.shLz > gasp.shLz);
  ticks(sim, 18);
  const crouch = animation.sample(sim);
  assert.ok(crouch.stretch < 1 && crouch.knL > delighted.knL);
  assert.equal(sim.gary.state, 'notice');
});

test('every hazard has a distinct arm pose and the dive follows the physics', () => {
  const arms = new Set<string>();
  for (const [at, kind] of [[650, 'pond'], [1700, 'bear'], [2450, 'chasm'], [3100, 'boulder'], [4380, 'storm']] as const) {
    const sim = mountain(at);
    run(sim, 10, s => s.gary.state === 'obsess');
    assert.equal(sim.gary.target?.kind, kind);
    const animation = new GaryAnimation();
    const p = animation.sample(sim);
    arms.add([p.shL, p.shR, p.shLz, p.elL].join(','));
    if (kind === 'storm') assert.equal(p.gazeY, 1);
    if (kind === 'pond') {
      assert.equal(p.bodyRotZ, 0);
      run(sim, 5, s => s.gary.diving);
      assert.ok(Math.abs(animation.sample(sim).bodyRotZ) > 2);
    }
  }
  assert.equal(arms.size, 5);
});

test('Gary ducks only for nearby player boulders and peeks before standing', () => {
  const sim = mountain();
  ticks(sim, 25);
  const animation = new GaryAnimation();
  const { x, y } = sim.gary;
  const rock = { type: 'boulderLanded', god: true, x, y } as const;
  const before = animation.sample(sim);
  animation.onEvents([{ ...rock, god: false }, { ...rock, x: x + 300 }], sim);
  assert.deepEqual(animation.sample(sim), before);
  animation.onEvents([rock], sim);
  assert.equal(animation.sample(sim).blink, 1);
  ticks(sim, 19);
  const peek = animation.sample(sim);
  assert.ok(peek.blink === 0 && peek.stretch < 1);
  ticks(sim, 16);
  assert.deepEqual(animation.sample(sim), new GaryAnimation().sample(sim));
});

test('pausing freezes the rig and a ragdoll hands it back with live eyes and boots', () => {
  const sim = mountain(1700);
  const view = new GaryView(new Scene());
  const r = view.rig;
  const frame = () => { sim.tick(); view.update(sim, 1 / 60); };
  for (let i = 0; i < 500 && sim.gary.state !== 'obsess'; i++) frame();
  for (let i = 0; i < 10; i++) frame();
  const snapshot = () => [r.body, r.head, r.hat, r.eyeL, r.pupilR, r.bootL, r.shoulderR]
    .flatMap(o => [...o.position, ...o.quaternion, ...o.scale]);
  const moving = snapshot();
  view.update(sim, 0);
  assert.deepEqual(snapshot(), moving);
  for (let i = 0; i < 300 && !sim.ragdoll; i++) frame();
  assert.ok(r.deadFace.visible && !r.pupilL.visible);
  assert.equal(r.bootL.rotation.x, 0);
  assert.equal(r.eyeR.scale.y, 1);
  for (let i = 0; i < 400 && sim.ragdoll; i++) frame();
  assert.ok(!r.deadFace.visible && r.pupilL.visible && r.hat.visible && r.bootR.visible);
  assert.ok(snapshot().every(Number.isFinite));
});

test('a gust interrupts a hug and the next climb clears the reaction', () => {
  const sim = mountain(1700);
  run(sim, 6, s => s.gary.state === 'obsess');
  const view = new GaryView(new Scene());
  const g = sim.gary;
  view.update(sim, 0.1);
  sim.powers.gust(g.x + 40, g.y, g.x - 200, g.y - 40);
  view.update(sim, 0.1);
  assert.ok(view.rig.hat.rotation.x < -0.1);
  assert.ok(view.rig.mouth.scale.x > 1.5);
  view.reset(1);
  assert.equal(view.rig.hat.rotation.x, 0);
  assert.equal(view.rig.body.scale.y, 1);
  assert.equal(view.rig.bootR.rotation.x, 0);
});

test('walking advances evenly between physics ticks on a 120 Hz display', () => {
  const sim = mountain();
  const view = new GaryView(new Scene());
  ticks(sim, 120);
  view.update(sim, 1 / 60);
  for (let i = 0; i < 20; i++) {
    const start = view.rig.root.position.x;
    sim.tick();
    view.update(sim, 1 / 120, false, 0.5);
    const middle = view.rig.root.position.x;
    view.update(sim, 1 / 120, false, 1);
    const end = view.rig.root.position.x;
    assert.ok(end > start);
    assert.ok(Math.abs(middle - (start + end) / 2) < 1e-8);
  }
});

test('contact velocity alone cannot shake the walking pose', () => {
  const sim = mountain();
  ticks(sim, 120);
  const animation = new GaryAnimation();
  const before = animation.sample(sim);
  sim.gary.body.velocity.x = 0;
  assert.deepEqual(animation.sample(sim), before);
});

test('all 16 luring hazards have bespoke CHASE_POSES and every trap/quicksand pose animates cleanly', () => {
  const allLuring: readonly LuringHazardKind[] = [
    'pond',
    'bear',
    'goat',
    'beehive',
    'chasm',
    'boulder',
    'snowball',
    'geyser',
    'storm',
    'chomper',
    'lava',
    'lavaBomb',
    'sunPendulum',
    'solarPrism',
    'dustDevil',
    'quicksand',
  ];
  const sim = mountain(300);
  ticks(sim, 20);
  const anim = new GaryAnimation();
  const signatures = new Set<string>();
  for (const kind of allLuring) {
    assert.equal(typeof CHASE_POSES[kind], 'function', `missing CHASE_POSES entry for ${kind}`);
    sim.gary.state = 'obsess';
    sim.gary.stateAt = sim.now - 350;
    sim.gary.target = {
      kind,
      id: 999,
      lureText: 'test',
      lureRadius: 300,
      ignoredUntil: 0,
      passed: false,
      removed: false,
      lurePoint: () => ({ x: sim.gary.x + 80, y: sim.gary.y }),
      alluring: () => true,
      checkPassed: () => {},
      obsess: () => false,
      update: () => {},
      reset: () => {},
    };
    const p = anim.sample(sim);
    const sig = [
      p.shL.toFixed(2),
      p.shR.toFixed(2),
      p.shLz.toFixed(2),
      p.elL.toFixed(2),
      p.lean.toFixed(2),
      p.headTilt.toFixed(2),
    ].join(',');
    signatures.add(sig);
    assert.ok(Object.values(p).every(Number.isFinite), `non-finite pose for ${kind}`);
  }
  assert.equal(signatures.size, allLuring.length, 'every luring hazard should yield a distinct chase pose');

  // Verify quicksand wading/sinking and every GaryTrapKind produce finite distinct poses.
  sim.gary.target = null;
  sim.gary.state = 'wander';
  sim.gary.inQuicksand = true;
  sim.gary.quicksandSink = 0.7;
  const qsPose = anim.sample(sim);
  assert.ok(qsPose.shL < -2.0 && Number.isFinite(qsPose.shL), 'quicksand should raise flailing arms');
  sim.gary.inQuicksand = false;

  const trapKinds: readonly GaryTrapKind[] = [
    'snowballCore',
    'geyserPlume',
    'chomperTug',
    'vortexOrbit',
    'pendulumCling',
  ];
  for (const kind of trapKinds) {
    sim.gary.setTrap({ kind, hazardId: 1, startedAt: sim.now - 200, progress: 0.5 });
    const tp = anim.sample(sim);
    assert.ok(Object.values(tp).every(Number.isFinite), `non-finite trap pose for ${kind}`);
  }
  sim.gary.clearTrap();
});
