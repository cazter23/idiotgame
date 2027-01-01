import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { GaryAnimation } from '../src/render/gary-animation';
import { GaryView } from '../src/render/gary-view';
import { UNIT } from '../src/render/coords';
import { GARY, TICK_MS } from '../src/sim/config';
import { MovingPlatform } from '../src/sim/hazards/moving-platform';
import { Sim } from '../src/sim/sim';
import { makeTestLevel } from './helpers';

function walker() {
  const sim = new Sim(makeTestLevel(), { mode: 'sprint' });
  const animation = new GaryAnimation();
  const g = sim.gary;
  g.drive = GARY.walkSpeed;
  return { sim, animation, sample(x: number) {
    sim.now += TICK_MS;
    g.lastGroundAt = sim.now;
    return animation.sample(sim, undefined, x, 1800 - GARY.radius);
  } };
}

test('changing Zeal and mountain position cannot retime the feet', () => {
  const a = walker();
  const b = walker();
  for (let i = 0; i < 180; i++) {
    b.sim.gary.zeal = Math.abs(Math.sin(i / 24));
    const near = a.sample(i * 1.5);
    const far = b.sample(10000 + i * 1.5);
    assert.deepEqual([near.hipL, near.knR, near.bootR], [far.hipL, far.knR, far.bootR]);
    assert.equal(!!a.animation.locomotion.contact, !!b.animation.locomotion.contact);
  }
});

test('footfalls slow to a stop against resistance and stay bounded during a sprint', () => {
  const { sample, animation, sim } = walker();
  let x = 0;
  function steps(speed: number) {
    let count = 0;
    for (let i = 0; i < 120; i++) {
      sample(x += speed);
      if (animation.locomotion.contact) count++;
    }
    return count;
  }
  const shuffle = steps(0.4);
  const walk = steps(GARY.walkSpeed);
  sim.gary.zeal = 1;
  const sprint = steps(GARY.walkSpeed * sim.gary.zealSpeedFactor(sim.now));
  assert.ok(shuffle > 0 && shuffle < walk && walk < sprint && sprint <= 11);
  assert.equal(steps(0), 0);
  const idle = sample(x);
  assert.equal(idle.hipL, sample(x).hipL);
  sample(x += 500);
  assert.equal(animation.locomotion.contact, undefined);
});

test('a boot stays planted on the local slope through stance and pause', () => {
  const sim = new Sim(makeTestLevel({ surface: [{ x: -200, y: 1860 }, { x: 1400, y: 1380 }] }));
  const g = sim.gary;
  const view = new GaryView(new Scene());
  const world = new Vector3();
  let checks = 0;
  for (let i = 0; i < 100; i++) {
    sim.now += TICK_MS;
    g.lastGroundAt = sim.now;
    g.body.position.x = i * 1.5;
    g.body.position.y = sim.terrain.heightAt(g.x) - GARY.radius - 0.7;
    view.update(sim, 1 / 60);
    const hit = view.footContact;
    if (!hit) continue;
    assert.ok(Math.abs(hit.y - sim.terrain.heightAt(hit.x)) < 0.01);
    const boots = [view.rig.bootL, view.rig.bootR];
    const planted = boots.find(boot => Math.abs(boot.getWorldPosition(world).x * UNIT - hit.x) < 0.2);
    assert.ok(planted);
    view.update(sim, 0);
    assert.equal(view.footContact, undefined);
    for (let j = 0; j < 3; j++) {
      sim.now += TICK_MS;
      g.lastGroundAt = sim.now;
      g.body.position.x = ++i * 1.5;
      g.body.position.y = sim.terrain.heightAt(g.x) - GARY.radius - 0.7;
      view.update(sim, 1 / 60);
      planted.getWorldPosition(world);
      assert.ok(Math.abs(world.x * UNIT - hit.x) < 0.2);
      assert.ok(Math.abs(-world.y * UNIT + 0.055 * UNIT * 1.2 - hit.y) < 0.3);
    }
    checks++;
  }
  assert.ok(checks >= 4);
});

test('being carried by a deck, turning and leaving the ground do not emit steps', () => {
  const sim = new Sim(makeTestLevel({
    movingPlatforms: [{ x1: 0, x2: 300, y1: 1500, y2: 1500, width: 150 }],
  }));
  const deck = sim.hazardsOf(MovingPlatform)[0];
  const animation = new GaryAnimation();
  const g = sim.gary;
  for (let i = 0; i < 90; i++) {
    sim.now += TICK_MS;
    g.lastGroundAt = sim.now;
    deck.prevX = deck.x;
    deck.x += 2;
    g.body.position.x = deck.x;
    g.body.position.y = deck.y - deck.thickness / 2 - GARY.radius;
    animation.sample(sim);
    assert.equal(animation.locomotion.contact, undefined);
  }
  g.facing = -1;
  animation.sample(sim);
  assert.equal(animation.locomotion.contact, undefined);
  g.lastGroundAt = -Infinity;
  animation.sample(sim);
  assert.equal(animation.locomotion.active, false);
});

test('Gary leans into climbs and braces with wider arms on descents', () => {
  function slopePose(grade: number) {
    const sim = new Sim(makeTestLevel({ surface: [{ x: 0, y: 1800 }, { x: 200, y: 1800 + grade * 200 }] }));
    const animation = new GaryAnimation();
    const pose = (x: number) => {
      sim.now += TICK_MS;
      sim.gary.lastGroundAt = sim.now;
      return animation.sample(sim, undefined, x, sim.terrain.heightAt(x) - GARY.radius);
    };
    for (let x = 20; x < 60; x++) pose(x);
    return pose(60);
  }
  const climb = slopePose(-0.5);
  const flat = slopePose(0);
  const descent = slopePose(0.5);
  assert.ok(climb.lean > flat.lean && flat.lean > descent.lean);
  assert.ok(descent.shLz > flat.shLz);
});

test('Gary.respawn resets stale position/flags and Sim.respawn clears triggerPadPressed latch', () => {
  const sim = new Sim(makeTestLevel({
    triggerPads: [{ x: 300, width: 80, targetId: 'dummy-target' }],
  }));
  const g = sim.gary;

  // Dirty all fields that respawn() must reset.
  g.previousX = 9999;
  g.previousY = 8888;
  g.inWater = true;
  g.engaging = true;
  g.panicking = true;
  g.drive = 4.5;
  g.facing = -1;
  g.miracleSurgeUntil = sim.now + 5000;
  (g as unknown as { stuckMs: number }).stuckMs = 1500;

  g.respawn(240, 1760, sim.now);
  assert.equal(g.previousX, 240);
  assert.equal(g.previousY, 1760);
  assert.equal(g.inWater, false);
  assert.equal(g.engaging, false);
  assert.equal(g.panicking, false);
  assert.equal(g.drive, null);
  assert.equal(g.facing, 1);
  assert.equal(g.miracleSurgeUntil, 0);
  assert.equal(g.body.angularVelocity, 0);
  assert.equal((g as unknown as { stuckMs: number }).stuckMs, 0);

  // Step onto trigger pad, die while pressed, respawn, and verify triggerPadPressed clears.
  sim.teleportGary(300);
  sim.tick();
  assert.equal(sim.triggerPadPressed[0], true, 'standing on trigger pad should press it');

  sim.checkpoint = { x: 100, y: sim.terrain.heightAt(100) - GARY.radius - 4 };
  sim.killGary('Test death on pad', 'splat');
  for (let i = 0; i < Math.ceil((GARY.respawnMs + 200) / TICK_MS); i++) {
    sim.tick();
    if (sim.gary.alive) break;
  }
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.triggerPadPressed[0], false, 'respawn must clear latched triggerPadPressed state');
});
