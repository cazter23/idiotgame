import * as T from 'three';
import type { GaryRig } from '../gary-model';
import type { makeMarmot } from '../models';
import { Kit, cream, gold, red, teal, ink, group, lerp, pulse, ease } from './kit';
import { honey } from './desk-souvenirs';

// One prop set per visit. Apply the vignette last so dismissing it restores the
// ordinary title pose (including look-at, hat tricks and equipped sleeves).
export function activity(k: Kit, stage: T.Group, sky: T.Group, chapter: number) {
  if (!chapter) return;
  const root = group(stage),
    prop = group(root),
    moon = group(sky);
  const moving = group(root);
  if (chapter === 1) {
    for (let i = -1; i <= 1; i++) {
      const fold = group(prop, i * 0.189);
      fold.rotation.y = i === 0 ? -0.2 : 0.2;
      k.box(fold, cream, 0, 0, 0, 0.201, 0.406, 0.024, 0.01);
      k.oval(fold, 0x75c7a2, 0, 0.053 * i, 0.011, 0.159, 0.197, 0.019);
    }
    k.wire(
      prop,
      red,
      0.012,
      [-0.254, 0.095, 0.041],
      [-0.167, -0.091, 0.042],
      [0.03, 0.044, 0.043],
      [0.142, -0.09, 0.044],
      [0.221, 0.094, 0.045],
    );
    k.text(prop, '×', 0.216, 0.103, 0.051, 0.107, 0.118, '#982320');
  } else if (chapter === 2) {
    const { lid } = honey(k, prop);
    moving.add(lid);
    lid.position.y = 0;
  } else if (chapter === 3) {
    k.oval(prop, 0xf6ffff, 0, 0.225, 0, 0.484, 0.466, 0.476);
    for (let i = 0; i < 2; i++) k.oval(prop, ink, 0, 0.189 + i * 0.122, 0.219, 0.051);
    k.ring(prop, red, 0, 0.402, 0, 0.162, 0.049).rotation.x = Math.PI / 2;
    k.oval(moving, cream, 0, 0, 0, 0.37);
    for (const i of [-1, 1]) k.oval(moving, ink, i * 0.07, 0.046, 0.161, 0.038, 0.056, 0.043);
    k.mesh(moving, 0xff7724, k.own(new T.ConeGeometry(0.039, 0.166, 7)), 0, -0.007, 0.211).rotation.x =
      Math.PI / 2;
    k.drum(moving, teal, 0, 0.169, 0, 0.398, 0.044);
    k.drum(moving, teal, 0, 0.24, 0, 0.25, 0.142);
  } else if (chapter === 4) {
    for (let i = 0; i < 6; i++) k.oval(prop, i % 2 ? 0xa69391 : 0xe5ddd3, 0, 0, 0, 0.1);
  } else if (chapter === 5) {
    for (const side of [-1, 1]) {
      k.box(prop, 0x974923, side * 0.154, 0, 0, 0.117, 0.452, 0.215);
      k.box(prop, gold, 0, side * 0.158, 0, 0.443, 0.089, 0.261);
      k.oval(prop, ink, side * 0.156, 0.156, 0.127, 0.039);
    }
    k.box(moving, teal, 0, 0, 0, 0.178, 0.199, 0.253);
    k.text(moving, '✦', 0, 0, 0.131, 0.14, 0.148);
    prop.add(moving);
  } else {
    k.oval(moon, 0xfff5d3, 0, 0, 0, 0.491);
    for (const [x, y] of [
      [-0.1, 0.115],
      [0.058, -0.143],
      [0.119, 0.089],
    ])
      k.oval(moon, 0xd4c8b3, x, y, 0.199, 0.091, 0.083, 0.052);
    for (const i of [-1, 1]) k.oval(moon, ink, 0.046 * i, 0.016, 0.245, 0.022, 0.037, 0.028);
  }
  const a = new T.Vector3(),
    b = new T.Vector3();
  const local = (bone: T.Object3D, v: T.Vector3, y: number) =>
    stage.worldToLocal(bone.localToWorld(v.set(0, y, 0)));
  return {
    dispose() {
      root.removeFromParent();
      moon.removeFromParent();
    },
    draw(
      g: GaryRig,
      f: ReturnType<typeof makeMarmot>,
      sun: T.Group,
      face: T.Group,
      brows: T.Group,
      t: number,
      aspect: number,
      opacity: number,
    ) {
      const weight = opacity * pulse(t, 0, 0.68, 7.4, 8.2);
      moon.visible = false;
      root.visible = weight > 0;
      if (!weight) return;
      const blend = (from: number, to: number) => lerp(from, to, weight);
      const turn = ease(t, 3.19, 4.12),
        surprise = pulse(t, 3.75, 4.12, 4.29, 4.88);
      const share = pulse(t, 1.62, 2.71, 4.28, 5.07);
      const proud = pulse(t, 4.38, 4.74, 5.14, 6.51);
      const jump = chapter === 5 ? Math.sin(Math.PI * ease(t, 4.53, 5.02)) : 0;
      const sit = chapter === 6 ? pulse(t, 0.43, 1.39, 6.93, 7.77) : 0;
      const bend = chapter === 3 ? pulse(t, 1.57, 2.78, 3.91, 4.65) : 0;
      const smoke = pulse(t, 0.96, 1.43, 3.72, 4.47);
      const check = pulse(t, 4.42, 4.75, 5.16, 5.48) - pulse(t, 5.54, 5.86, 6.14, 6.43);
      const seeMoon = ease(t, 4.86, 5.87);
      const wave = pulse(t, 1.74, 2.17, 3.12, 3.47);
      const flip = turn * Math.PI + 0.12 * surprise;
      const shake = Math.sin(17 * t);
      const held = chapter === 1 || chapter === 5;
      g.root.position.y = blend(g.root.position.y, 0.376 - 0.267 * sit - 0.108 * bend + 0.272 * jump);
      g.body.rotation.y = blend(
        g.body.rotation.y,
        chapter === 2 || chapter === 3 ? 0.92 : chapter === 4 ? -0.18 : 0.17,
      );
      g.torso.rotation.x = blend(
        g.torso.rotation.x,
        0.062 + bend * 0.59 + 0.026 * Math.sin(3 * t) - 0.17 * surprise + 0.16 * jump,
      );
      g.head.rotation.x = blend(
        g.head.rotation.x,
        chapter === 6
          ? -0.19 - 0.46 * seeMoon
          : chapter === 4
            ? 0.81 * smoke
            : 0.418 - 0.541 * proud - 0.32 * surprise + 0.166 * Math.sin(9 * t) * proud,
      );
      g.head.rotation.y = blend(
        g.head.rotation.y,
        chapter === 6
          ? 0.67 * (1 - wave) - 1.59 * seeMoon
          : chapter === 4
            ? check * 1.17
            : chapter === 2
              ? 0.31 * share
              : -0.19,
      );
      g.head.rotation.z = blend(g.head.rotation.z, 0.45 * pulse(t, 2, 2.64, 3.28, 3.92) - 0.199 * surprise);
      for (const side of [-1, 1]) {
        const shoulder = side < 0 ? g.shoulderL : g.shoulderR,
          elbow = side < 0 ? g.elbowL : g.elbowR,
          hip = side < 0 ? g.hipL : g.hipR;
        const fan = chapter === 4 ? smoke * (0.67 + 0.4 * shake * side) : 0;
        const lift = chapter === 2 ? share : chapter === 3 ? bend : 0;
        shoulder.rotation.x = blend(
          shoulder.rotation.x,
          held ? -1.126 - 0.21 * side * Math.sin(flip) : -0.31 - 0.83 * lift - fan - (chapter === 2 ? 0.59 : 0),
        );
        shoulder.rotation.z = blend(
          shoulder.rotation.z,
          side * (held ? 0.028 : 0.199) +
            (chapter === 6 && side === 1 ? wave * (2.2 + 0.34 * Math.sin(11 * t)) : 0) +
            side * (chapter === 5 || chapter === 3 ? proud * 1.83 : 0),
        );
        elbow.rotation.x = blend(elbow.rotation.x, held ? -0.76 : chapter === 2 ? -0.88 + 0.71 * share : -0.33);
        hip.rotation.x = blend(
          hip.rotation.x,
          -1.53 * sit - 0.56 * bend - (chapter === 4 && side === 1 ? smoke * (1.32 + 0.252 * shake) : 0),
        );
      }
      g.kneeR.rotation.x = g.kneeL.rotation.x = blend(g.kneeL.rotation.x, 1.11 * bend + 0.284 * sit);
      local(g.elbowL, a, -0.24);
      local(g.elbowR, b, -0.24);
      prop.scale.setScalar(weight);
      if (held) {
        prop.position.lerpVectors(a, b, 0.5);
        prop.position.z += 0.047;
        prop.rotation.set(
          -0.168,
          chapter === 5 ? 1.62 * Math.sin(4 * t) * pulse(t, 0.95, 1.45, 2.69, 3.1) : 0,
          flip,
        );
        if (chapter === 1) prop.scale.x *= 0.13 + 0.87 * ease(t, 0.48, 1.54);
        else moving.position.z = 0.31 * turn + 0.134 * surprise;
      } else if (chapter === 2) {
        const snatch = ease(t, 2.87, 3.26);
        prop.scale.multiplyScalar(0.398);
        prop.position.copy(b);
        prop.position.y -= 0.127;
        prop.position.lerp(a.set(0.786, 0.287, 0.122), snatch);
        moving.scale.setScalar(0.39 * weight);
        moving.position.copy(prop.position).add(a.set(-0.176 * share, 0.347 + 0.24 * share, 0));
        moving.position.lerp(local(g.elbowL, a, -0.24), ease(t, 0.83, 1.39));
        f.root.rotation.y = blend(f.root.rotation.y, -1.07);
        f.head.rotation.set(
          blend(f.head.rotation.x, 0.11 + 0.44 * snatch * Math.abs(Math.sin(t * 9))),
          blend(f.head.rotation.y, 0),
          0,
        );
        f.root.position.y = 0.145 * Math.sin(Math.PI * ease(t, 2.62, 3.21));
        for (const arm of f.arms) arm.rotation.x = blend(arm.rotation.x, -1.6 - 0.41 * share);
      } else if (chapter === 3) {
        prop.position.set(0.538, 0, 0.486);
        prop.rotation.z = -0.247 * turn;
        moving.scale.setScalar(weight);
        moving.position
          .lerpVectors(a, b, 0.5)
          .lerp(a.set(0.538 + 0.147 * turn, 0.566 - 0.03 * turn, 0.486), ease(t, 2.15, 2.93));
        moving.rotation.z = 0.18 * shake * pulse(t, 2.83, 3, 3.28, 3.52) - 0.41 * turn;
      } else if (chapter === 4) {
        prop.position.copy(local(g.kneeR, a, -0.204));
        prop.children.forEach((p, i) => {
          const u = (t * 1.36 + i / 6) % 1;
          p.position.set(0.13 * Math.sin(u * 5), 0.121 + 0.7 * u, 0.159);
          p.scale.setScalar((0.067 + 0.142 * u) * pulse(t, 0.32, 0.82, 3.91, 4.58) * (1 - u * u));
        });
      } else {
        sun.position.x = lerp(sun.position.x, aspect * 0.772 + 0.856, sit);
        sun.position.y = lerp(sun.position.y, 0.125 + 0.056 * Math.sin(3 * t), sit);
        face.visible = true;
        brows.visible = seeMoon > 0.53;
        moon.visible = t > 3.18;
        moon.position.set(0.183 * aspect, 1.28 + 0.32 * ease(t, 3.18, 4.71), -29);
        moon.scale.setScalar(weight * ease(t, 3.18, 4.56));
        // Marmot watches companionably beside Gary, then eyes the Moon too
        f.root.rotation.y = blend(f.root.rotation.y, -0.45 + 0.55 * seeMoon);
        f.head.rotation.x = blend(f.head.rotation.x, -0.22 * seeMoon - 0.08 * wave);
        for (const arm of f.arms) arm.rotation.x = blend(arm.rotation.x, -0.35 - 0.5 * wave);
      }
    },
  };
}
