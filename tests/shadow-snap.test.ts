import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { ShadowSnap } from '../src/render/shadow-snap';

const TEXEL = 48 / 2048;

function lightAxes(from: Vector3) {
  const x = new Vector3(), y = new Vector3(), z = new Vector3();
  new Matrix4().lookAt(from, new Vector3(), new Vector3(0, 1, 0)).extractBasis(x, y, z);
  return { x, y };
}

test('the shadow map steps a whole texel at a time while the camera glides after Gary', () => {
  const snap = new ShadowSnap();
  const from = new Vector3(-12, 22, 18);
  const { x, y } = lightAxes(from);
  const first = snap.snap(new Vector3(10, -3, 0), from, TEXEL, TEXEL).clone();
  let moves = 0;
  let last = first.clone();
  for (let i = 1; i <= 400; i++) {
    // A walking camera: about a fifth of a texel per frame, uphill.
    const want = new Vector3(10 + i * 0.005, -3 + i * 0.002, 0);
    const got = snap.snap(want.clone(), from, TEXEL, TEXEL);
    const d = got.clone().sub(first);
    for (const axis of [x, y]) {
      const texels = d.dot(axis) / TEXEL;
      assert.ok(Math.abs(texels - Math.round(texels)) < 1e-6, 'never a fraction of a texel');
    }
    // Still centred on the camera, to within half a texel.
    const off = got.clone().sub(want);
    assert.ok(Math.abs(off.dot(x)) <= TEXEL / 2 + 1e-9 && Math.abs(off.dot(y)) <= TEXEL / 2 + 1e-9);
    // Sliding along the light's own axis doesn't move the shadow map, so only count moves across it.
    const step = got.clone().sub(last);
    if (Math.abs(step.dot(x)) > 1e-9 || Math.abs(step.dot(y)) > 1e-9) moves++;
    last = got.clone();
  }
  // Plenty of frames leave the shadows exactly where they were.
  assert.ok(moves > 0 && moves < 300, `${moves} moves`);
});
