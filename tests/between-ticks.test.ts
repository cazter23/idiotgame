import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { BEAR_VIEW } from '../src/render/hazards/bear-view';
import { toX } from '../src/render/coords';
import { mountain, ticks } from './helpers';
import type { Bear } from '../src/sim/hazards';

test('the bear is drawn gliding between physics ticks, not stepping', () => {
  const sim = mountain(1000);
  const bear = sim.hazards.find(h => h.kind === 'bear') as Bear;
  const view = BEAR_VIEW.follow!(bear);
  new Scene().add(view.object);
  ticks(sim, 60);
  for (let i = 0; i < 20; i++) {
    view.update(sim, 1 / 120, i / 60, 1);
    const start = view.object.position.x;
    sim.tick();
    view.update(sim, 1 / 120, i / 60, 0);
    assert.equal(view.object.position.x, start, 'alpha 0 is where the last frame left it');
    view.update(sim, 1 / 120, i / 60, 0.5);
    const middle = view.object.position.x;
    view.update(sim, 1 / 120, i / 60, 1);
    const end = view.object.position.x;
    assert.equal(end, toX(bear.x));
    assert.ok(end !== start, 'it is patrolling');
    assert.ok(Math.abs(middle - (start + end) / 2) < 1e-9);
  }
});

test('a body that only just appeared is drawn where it is', () => {
  const sim = mountain(1000);
  ticks(sim, 5);
  const body = sim.gary.body;
  const fresh = { ...body, position: { x: 1, y: 2 }, angle: 0.5 } as typeof body;
  assert.deepEqual(sim.poseBetweenTicks(fresh, 0.3), { x: 1, y: 2, angle: 0.5 });
});
