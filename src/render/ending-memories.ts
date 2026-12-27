import * as T from 'three';
import { makeBear, makePalmTree, makeTree } from './models';
import { group, Sets } from './ending-sets';
import type { GaryRig } from './gary-model';

export function memories(set: Sets, root: T.Group, gary: GaryRig) {
  const shots = Array.from({length: 6}, () => group(root));
  const bear = makeBear();
  shots[0].add(bear.root);
  bear.root.rotation.y = -2.75;
  bear.root.scale.setScalar(1.12);
  const planks = Array.from({length: 14}, (_, i) => {
    const plank = group(shots[1], i * 0.45 - 3, -0.07, 0);
    set.prop(plank, i % 2 ? 0xbd6743 : 0xe19252, 0, 0, 0, 0.42, 0.13, 1.4);
    for (const z of [-0.5,0.5]) set.prop(plank, 0x46253c, 0, 0.075, z, 0.06, 0.025, 0.06);
    return plank;
  });
  const ball = group(shots[2]);
  set.prop(ball, 0xd4edff, 0, 0, 0, 2.23, 2.23, 2.23, 'orb');
  for (let i = 0; i < 16; i++) {
    set.prop(ball, 0xf2faff, Math.sin(i * 2.4) * 0.96, Math.cos(i * 2.4) * 0.96, 0.35, 0.44, 0.45, 0.58, 'orb');
  }
  const stick = group(shots[3], -0.94, 0.76, 0.46);
  set.prop(stick, 0x773536, 0.99, 0, 0, 2, 0.053, 0.047);
  set.prop(stick, 0xfff1d5, 1.87, 0, 0, 0.37, 0.34, 0.34);
  set.prop(shots[3], 0x5e3144, 1, -0.25, 0, 3.5, 1.24, 2.5, 'cone');
  set.prop(shots[3], 0xff5825, 1, 0.28, 0, 1.13, 0.24, 1.1, 'orb');
  for (let j = 0; j < 9; j++) {
    const a = j * Math.PI * 2 / 9;
    const lava = set.prop(shots[3], 0xff7825, 1 + 0.52 * Math.cos(a), 0.18, Math.sin(a) * 0.44,
      0.12, 0.35 + (j % 3) * 0.15, 0.13, 'orb');
    lava.rotation.z = 0.78 * Math.cos(a);
  }
  const sparks = Array.from({length: 23}, (_, i) =>
    set.prop(shots[3], i % 2 ? 0xffb52c : 0xff6025, 0, 0, 0, 0.13, 0.24, 0.13, 'orb'));
  const mirage = gary.root.clone();
  shots[4].add(mirage);
  const original: T.Object3D[] = [], reflected: T.Object3D[] = [];
  gary.root.traverse(o => original.push(o));
  mirage.traverse(o => reflected.push(o));
  const mirroredArm = reflected[original.indexOf(gary.shoulderR)];
  const palm = makePalmTree(0.86);
  palm.position.set(2.5, 0, -1.2);
  shots[4].add(palm);
  for (const i of [0,2,3,4]) {
    const details = set.studio(shots[i]);
    for (let j = 0; j < 44; j++) {
      const x = (j * 7.83 % 7) - 3.5;
      const z = Math.sin(j * 4.7);
      const stone = [0x748942,0,0xc2d9ff,0xc15b39,0xe39a4c][i];
      details.solid(x * 40, -0.35, z, 2 + j % 6, 1.3, 0.06, stone, 0, 'orb');
    }
    details.flush();
    const tint = [0x9ec754,0,0xdef4ff,0x6b3746,0xffc367][i];
    set.prop(shots[i], tint, 0, -0.51, 0, 9, 1, 2.55);
    if (i === 0 || i === 2) {
      for (const x of [-2.75,2.68]) {
        const tree = makeTree(0.83, 0.4, i === 2 ? 'frosted' : 'pine');
        tree.position.set(x, 0, -0.93);
        shots[i].add(tree);
      }
    }
  }

  return (index: number, u: number, reduced: boolean) => {
    shots.forEach((s, i) => s.visible = index === i);
    const r = gary;
    const stride = Math.sin(14 * u);
    r.body.rotation.y = 1.02;
    r.root.position.set(-1.35, 0.43, 0.12);
    r.mouth.scale.y = 1.15;
    if (index < 2) {
      r.root.position.x = index === 0 ? -2.45 + 2.35 * u : -1.78 + u * 3.48;
      r.root.position.y += Math.abs(stride) * 0.12;
      r.hipL.rotation.x = stride * 0.7;
      r.hipR.rotation.x = -stride * 0.7;
      r.shoulderL.rotation.x = r.shoulderR.rotation.x = -1.46;
      bear.root.position.set(1.39 + 0.5 * u, 0.78, 0);
      bear.head.rotation.z = -0.45 * u;
      bear.jaw.rotation.z = 0.7 * u;
      bear.eyes.forEach(eye => eye.scale.setScalar(1 + 0.65 * u));
      planks.forEach(p => {
        const drop = Math.max(0, r.root.position.x - p.position.x - 0.55);
        p.position.y = -0.07 - drop * drop * 1.7;
        p.rotation.z = drop * 2.4;
      });
    } else if (index === 2) {
      ball.position.set(1.9 - u * 3.4, 1.1, 0.1);
      ball.rotation.z = reduced ? 0 : 3.2 * u;
      if (u < 0.36) {
        r.root.position.x += u * 3;
        r.shoulderL.rotation.z = -2.45;
        r.shoulderR.rotation.z = 2.45;
      } else {
        const a = ball.rotation.z - 1.5;
        r.root.position.set(ball.position.x - 1.14 * Math.sin(a), 1.1 + 1.14 * Math.cos(a), 0.1);
        r.root.rotation.z = a + Math.PI;
        r.body.rotation.y = 0.25;
        r.hipL.rotation.z = -0.3;
        r.hipR.rotation.z = 0.3;
      }
    } else if (index === 3) {
      r.shoulderL.rotation.x = -1.55;
      stick.rotation.z = 0.04 + 0.33 * u;
      r.head.rotation.x = -0.34 * u;
      sparks.forEach((s, i) => {
        const p = (u * 2 + i * 0.37) % 1;
        s.position.set(1 + p * Math.cos(i) * 1.15, 0.38 + (1 + u * 7) * p * (1 - p), Math.sin(i) * p);
        s.rotation.z = -Math.cos(i) * p;
      });
    } else if (index === 4) {
      r.root.position.x = -1;
      r.body.rotation.y = 0.7;
      r.shoulderR.rotation.z = 2.47 + 0.41 * stride;
      mirage.position.set(1, 0.45 + 0.08 * stride, 0.04);
      mirroredArm.rotation.z = r.shoulderR.rotation.z;
      mirage.rotation.y = -0.7;
      mirage.scale.set(-1, 1 + 0.05 * stride, 1);
    } else {
      r.root.position.set(-2.64 + 3.15 * u, 0.23 + u * 1.1, 0);
      r.root.rotation.z = -0.91;
      r.shoulderL.rotation.x = r.shoulderR.rotation.x = -2.63;
      r.hipL.rotation.x = stride * 0.47;
      r.hipR.rotation.x = -stride * 0.47;
    }
  };
}
