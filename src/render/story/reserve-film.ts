import * as T from 'three';
import type { CinematicContext, CinematicSceneHandle } from '../../cinematics/types';
import type { Episode } from '../../cinematics/reserve';
import { Kit, group, contact, ease, pulse, ink, red, gold, cream, teal } from './kit';
import { cloud, moon, barrier, pine, snow, plank, wood, frost } from './ridge';
import { makeActor } from './gary-poses';
import { blanket } from './props-story';
import { makeSun } from './visitors';
import { reviewRoom } from './review-room';

type Shot = (x: number, y: number, z: number, distance: number, yaw?: number, up?: number) => void;
function landscape(k: Kit, p: T.Group, cold: boolean, summit: boolean) {
  const top = cold ? snow : 0xd98a42;
  k.box(p, cold ? 0x697caa : wood, 0, -1.91, -3.68, 22, 3.38, 8, 0.24);
  k.box(p, top, 0, -0.21, -3.68, 22, 0.42, 8, 0.17);
  if (!summit) k.box(p, top, 0, -0.17, 1.83, 22, 0.34, 4);
  for (let i = 0; i < 15; i++) {
    const h = 6 + Math.sin(i * 21) * 2.7,
      x = (i - 7) * 2.47,
      z = -12 - (i % 3) * 2;
    k.prop(p, cold ? 0x6076a6 : 0x956273, x, -3, z, 8, h * 2, 7, 'cone');
    k.prop(p, cold ? 0xc7dbff : 0xf6b679, x, -3 + h * 0.78, z, 1.93, h * 0.46, 1.73, 'cone');
    cloud(k, p, x, Math.cos(i) * 0.49 - 0.66, -7 - (i % 3)).scale.setScalar(1.94);
  }
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 1.29,
      z = -4.23 - Math.cos(i) * 1.35;
    if (summit && Math.abs(x) < 2.3) continue;
    if (cold || i % 3 === 0) pine(k, p, x, 0, z, cold).scale.setScalar(1.02 + 0.45 * Math.sin(i * 4));
    else {
      const tree = group(p, x, 0, z);
      k.drum(tree, wood, 0, 1.55, 0, 0.28, 3.4);
      for (let j = 0; j < 4; j++) {
        const dx = Math.sin(j * 2) * 0.68;
        k.box(tree, wood, dx * 0.56, 2, 0, 0.14, 1.75, 0.14).rotation.z = -dx;
        k.oval(
          tree,
          [0xd64e30, 0xfba72e, 0xf0702b][(i + j) % 3],
          dx,
          3.35 - Math.abs(dx) + 0.35 * Math.cos(i),
          0.3 * Math.cos(j),
          1.56,
          1.95,
          1.46,
        );
      }
    }
  }
  for (let i = 0; i < 27; i++)
    k.oval(
      p,
      cold ? snow : i % 2 ? 0xecaf28 : 0xad512f,
      Math.sin(i * 54) * 6,
      0.018,
      -0.7 - (i % 4) * 0.76,
      cold ? 1.4 : 0.27,
      cold ? 0.46 : 0.07,
      cold ? 0.97 : 0.15,
    );
  // Small low-poly flecks share a single draw, even at the peak of the storm.
  const count = cold && summit ? 156 : cold ? 64 : 27;
  const material = new T.MeshBasicMaterial();
  const flakes = new T.InstancedMesh(k.own(new T.IcosahedronGeometry(0.5)), material, count);
  const f = new T.Object3D();
  for (let i = 0; i < count; i++) flakes.setColorAt(i, new T.Color(cold ? 0xffffff : i % 2 ? 0xf79517 : 0xc74926));
  flakes.frustumCulled = false;
  p.add(flakes);
  k.release.push(() => {
    flakes.dispose();
    material.dispose();
  });
  return (t: number, r: boolean) => {
    const storm = cold && summit ? 1 - ease(t, 0.51, 5.8) : 0,
      m = r ? 0 : t;
    flakes.count = cold && summit ? Math.round(27 + storm * 129) : count;
    for (let i = 0; i < flakes.count; i++) {
      const fall =
        (i * 1.618 + m * (0.36 + (i % 4) * 0.1) + (!r && cold && summit ? Math.min(t, 5) * 0.62 : 0)) % 5;
      const dx = cold && summit ? Math.min(m, 5) * 3.1 + m * 0.126 : m * (cold ? 0.28 : 1.26);
      f.position.set(
        ((i * 5.78 + dx + 1 + Math.sin(m + i) * 0.46) % 11) - 5.5,
        4.5 - fall,
        ((i * 1.774) % 5) - 3.76,
      );
      const w = cold ? 0.016 + 0.005 * (i % 4) : 0.17;
      f.scale.set(w * (1 + storm * 3), w * 0.84, cold ? w : w * 0.17);
      f.rotation.set(m + i, 1.3 * m + i, cold ? -0.38 : 2 * m + i);
      f.updateMatrix();
      flakes.setMatrixAt(i, f.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
  };
}
// Crop the path at both ends so the same curl can catch a hat or brush an open palm.
function breeze(k: Kit, p: T.Group) {
  const g = group(p);
  const curves = [0, 1, 2].map((i) => {
    const a = i * 0.04;
    const m = k.wire(
      g,
      i === 1 ? 0xf2ffff : 0x54e9ff,
      i === 0 ? 0.019 : 0.009,
      [-2, 0.1 + a, 0],
      [-0.93, 0.13 + a, 0],
      [-0.38, 0.21 + a, 0],
      [0.11, 0.16 + a, 0],
      [0.32, 0.37 + a, 0],
      [0.09, 0.54 + a, 0],
      [-0.04, 0.31 + a, 0],
      [0.18, 0.11 + a, 0],
      [0.65, 0.14 + a, 0],
      [1.6, 0.58 + a, 0],
    );
    m.material.emissive.setHex(0x3798a8);
    m.castShadow = false;
    return m;
  });
  return (u: number, r: boolean, x: number, y: number, z: number, scale: number) => {
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    g.visible = u > 0 && u < 1;
    curves.forEach((m, i) => {
      const a = r ? 0 : Math.floor(24 * ease(u, 0.31 + i * 0.03, 1)),
        b = r ? 24 : Math.ceil(24 * ease(u, 0.03 * i, 0.69));
      m.geometry.setDrawRange(a * 48, (b - a) * 48);
    });
  };
}

function quietSummit(k: Kit, p: T.Group, actor: ReturnType<typeof makeActor>, shot: Shot) {
  const b = actor.rig;
  moon(k, p, 3.2, 2.12, -5);
  pine(k, p, 1.72, 0, -1.36, true);
  k.oval(p, 0x6a6b80, -1.34, 0.26, -0.42, 1.12, 0.74, 0.95);
  k.oval(p, 0x7e995b, -1.36, 0.51, -0.38, 0.86, 0.36, 0.84);
  k.oval(p, snow, -1.31, 0.636, -0.42, 0.77, 0.21, 0.73);
  const flag = group(p, -1.88, 2.24, -1.4);
  k.drum(flag, ink, 0, -1.09, 0, 0.046, 2.36);
  k.oval(flag, gold, 0, 0.13, 0, 0.126);
  const cloth = group(flag);
  k.box(cloth, red, -0.42, -0.2, 0, 0.85, 0.42, 0.042);
  k.text(cloth, '003', -0.41, -0.19, 0.024, 0.48, 0.26);
  actor.root.position.z = 0.28;
  contact(p, 0, 0.002, 0.12, 1.42, 0.73);
  const cape = blanket(k, 'draped');
  p.add(cape);
  const folds = group(cape);
  for (const s of [-1, 1]) {
    k.wire(
      folds,
      0x91cffa,
      0.018,
      [s * 0.268, 0.398, 0.031],
      [s * 0.237, 0.228, 0.052],
      [s * 0.219, 0.103, 0.019],
    );
  }
  const collar = group(b.torso, 0, 0.35, 0.022);
  for (const s of [-1, 1]) {
    k.oval(collar, 0x569ae0, s * 0.166, 0, 0, 0.39, 0.154, 0.51).rotation.z = s * 0.26;
    k.oval(collar, 0x8ecfff, s * 0.16, 0.028, 0.077, 0.34, 0.089, 0.41).rotation.z = s * 0.29;
  }
  const palm = group(actor.palms[1]);
  k.oval(palm, 0xffc194, 0.047, 0, 0.054, 0.137, 0.079, 0.143);
  const wind = breeze(k, p);
  return (t: number, r: boolean, response: number) => {
    const m = r ? 0 : t,
      storm = 1 - ease(t, 0.3, 5.53),
      warm = ease(t, 8.4, 9.75),
      reactAt = Math.min(16.1, response + 0.55),
      hand = ease(t, 10.27, 11.91) - ease(t, reactAt + 1.25, reactAt + 2.3);
    palm.visible = hand > 0.5;
    const dt = t - response,
      brush = pulse(dt, 0.14, 0.54, 0.67, 1.45);
    const look = pulse(t, reactAt, reactAt + 0.68, reactAt + 0.9, reactAt + 1.6),
      tree = pulse(t, reactAt + 0.9, reactAt + 1.58, reactAt + 1.82, reactAt + 2.6);
    const meet = ease(t, reactAt + 1.8, reactAt + 2.65),
      smile = ease(t, reactAt + 2.75, reactAt + 3.35);
    const lift = ease(t, 5.9, 7.16),
      tug = pulse(t, 7.14, 7.98, 8.09, 9.26);
    actor.act({ pose: 'sitDangle', time: m * 0.48 }, r);
    b.root.position.y = -0.047;
    b.kneeL.rotation.x = 1.44 + 0.08 * Math.sin(m * 2);
    b.kneeR.rotation.x = 1.36 - 0.061 * Math.sin(m * 2);
    b.torso.rotation.x += 0.153 * (1 - warm) - 0.08 * brush;
    b.head.rotation.set(
      0.114 * (1 - lift) + 0.24 * look - 0.14 * tree - 0.08 * brush - 0.055 * meet,
      0.28 * (1 - meet) + 0.52 * tug - 0.97 * look + 0.49 * tree,
      -0.136 * (1 - warm) + 0.12 * brush + 0.165 * meet,
    );
    b.browL.rotation.z = 0.34 * (1 - warm) + 0.14 * meet;
    b.browR.rotation.z = -0.29 * (1 - warm);
    for (const pupil of [b.pupilL, b.pupilR]) pupil.position.x += 0.021 * (tree - look + tug);
    const blink = Math.max(0.09, 1 - 0.91 * pulse(t, 3.52, 3.87, 4.45, 4.98) - 0.43 * storm);
    for (const eye of [b.eyeL, b.eyeR, b.pupilL, b.pupilR]) eye.scale.y = blink;
    b.mouth.visible = smile < 0.12;
    actor.smile.visible = !b.mouth.visible;
    actor.smile.scale.set(0.58 + 0.28 * smile, 0.22 + 0.41 * smile, 1);
    b.mouth.scale.y = 0.31 + 0.29 * brush + 0.35 * pulse(t, reactAt + 2.55, reactAt + 2.7, reactAt + 2.78, reactAt + 3.0);
    const hug = lift - warm;
    b.shoulderL.rotation.x = -1.16 - 0.31 * hug + 0.87 * warm;
    b.shoulderL.rotation.z = -0.22 - 0.39 * warm;
    b.shoulderR.rotation.set(-1.16 - 0.49 * hug + 0.76 * warm - 0.21 * hand, 0, 0.26 + 1.36 * hand + 0.56 * tug);
    b.elbowR.rotation.x = -0.74 + 0.48 * hand - 0.16 * brush;
    b.elbowR.rotation.y = hand * 1.12;
    b.elbowL.rotation.x = -0.81;
    b.shoulderL.position.y = b.shoulderR.position.y = 0.327 + 0.055 * (1 - warm);
    b.hat.rotation.z += r ? 0 : brush * 0.082 * Math.sin(10 * dt);
    cloth.rotation.y = r ? 0 : (0.68 * storm + 0.06 + 0.46 * brush) * Math.sin(m * 7);
    cloth.rotation.z = -0.49 + 0.47 * storm + 0.54 * brush;
    cape.visible = t > 5.92;
    cape.position.set(
      -0.52 * (1 - lift) + 0.43 * tug - 0.073 * warm,
      0.16 + 0.43 * lift + 0.27 * tug - 0.196 * warm,
      0.04 + 0.93 * lift - 0.35 * warm,
    );
    cape.scale.set(0.97 + 0.32 * warm, 0.57 + 0.22 * warm, 1);
    cape.rotation.set(
      -0.06 - 0.32 * warm,
      -0.15 * warm,
      -0.44 * (1 - lift) + 0.39 * tug + 0.092 * warm + (r ? 0 : 0.23 * brush),
    );
    collar.visible = t >= 8.89;
    collar.scale.setScalar(warm);
    const catchWind = t < 10;
    wind(
      catchWind ? (t - 7.51) / 1.66 : dt / 1.47,
      r,
      0.61,
      catchWind ? 0.78 : 0.55,
      catchWind ? 1.14 : 0.99,
      0.71,
    );
    const push = r ? 1 : ease(t, 0.14, 6.65),
      close = r ? Number(t > reactAt + 1.7) : ease(t, reactAt + 0.15, Math.min(19.6, reactAt + 2.85));
    shot(
      0.23 * hand,
      0.82 + 0.27 * close,
      0.25,
      (r ? 4.38 : 8.8 - 4.66 * push - 0.55 * warm) - (r ? 2.39 : 1.55) * close,
      -0.14 * (1 - push),
      0.07 + 0.19 * (1 - push),
    );
  };
}

function condemned(k: Kit, p: T.Group, actor: ReturnType<typeof makeActor>, shot: Shot) {
  const gate = barrier(k, p),
    b = actor.rig;
  for (const s of [-1, 1]) {
    const rail = group(p, 3.34 * s, 0, -0.7);
    for (let i = -1; i <= 1; i++) k.box(rail, wood, i * 1.46, 0.6, 0, 0.17, 1.41, 0.22);
    for (const y of [0.46, 1]) k.box(rail, plank, 0, y, 0.03, 3, 0.186, 0.166);
  }
  k.box(p, teal, -2.38, 1.54, -0.68, 1.83, 0.66, 0.11);
  k.text(p, 'RANGER   →', -2.38, 1.56, -0.61, 1.49, 0.293);
  for (let i = 0; i < 3; i++) {
    const paw = group(p, 1.48 + i * 0.32, 0.009, 0.54 + i * 0.44);
    k.oval(paw, wood, 0, 0, 0, 0.27, 0.019, 0.24);
    for (let j = -1; j <= 1; j++) k.oval(paw, wood, 0.106 * j, 0, -0.147 + 0.029 * j * j, 0.089, 0.02, 0.102);
  }
  const walk = group(p);
  walk.add(actor.root);
  const shade = contact(walk, 0, 0.002, 0, 1, 0.72);
  return (t: number, r: boolean) => {
    const inFrame = ease(t, 0.25, 3.15),
      trace = pulse(t, 3.35, 4.2, 5.55, 6.1),
      hop = ease(t, 6.05, 7.25),
      jump = Math.sin(Math.PI * hop);
    const stride = r ? 0 : Math.sin(t * 12) * (1 - ease(t, 2.55, 3.22));
    walk.position.set(-3.28 + 2.99 * inFrame - 0.31 * hop, 0, 0.81 - 1.83 * hop);
    walk.rotation.y = 1.39 + 0.61 * inFrame - 0.55 * ease(t, 4.55, 5.35) + 1.53 * ease(t, 5.75, 6.35);
    actor.act({ pose: 'headTiltCurious', time: t }, r, { pose: 'realise', time: t - 4.5 }, ease(t, 4.35, 4.95));
    b.root.position.y +=
      0.064 * Math.abs(stride) +
      1.31 * jump -
      0.15 * pulse(t, 5.75, 6.0, 6.04, 6.4) -
      0.13 * pulse(t, 6.95, 7.22, 7.29, 7.62);
    b.head.rotation.x += 0.41 * trace - 0.17 * jump;
    b.head.rotation.y = -0.37 * inFrame - 0.52 * ease(t, 5.14, 5.58);
    b.torso.rotation.x += 0.17 * trace + 0.36 * jump;
    b.hipL.rotation.x = -1.41 * jump + stride * 0.7;
    b.hipR.rotation.x = -0.9 * jump - stride * 0.7;
    b.kneeR.rotation.x = jump * 1.53;
    b.shoulderR.rotation.x = -stride * 0.56 - 0.82 * trace - 0.37 * trace * Math.sin(t * 5);
    b.shoulderR.rotation.z += trace * 0.25 + 1.42 * jump;
    b.shoulderL.rotation.z -= 1.59 * jump;
    shade.visible = jump < 0.47;
    gate.tail.rotation.z = r ? 0.32 : 0.52 * Math.sin(t * 5);
    gate.tape.rotation.z = -0.39 + (r ? 0 : 0.16 * pulse(t, 6.67, 6.97, 7.08, 7.52) * Math.sin(t * 25));
    if (t < 4) shot(r ? 0 : -1.86 + 2.06 * ease(t, 0, 4), 0.98, 0.17, 4.56, 0.13, -0.053);
    else {
      const back = r ? Number(t >= 6.16) : ease(t, 5.77, 6.87);
      shot(
        0.21 - 0.54 * back,
        1.29 + 0.36 * back,
        0.45,
        3.26 + 3.55 * back,
        0.26 + 0.29 * back,
        0.04 + 0.14 * back,
      );
    }
  };
}
function attribution(k: Kit, p: T.Group, actor: ReturnType<typeof makeActor>, shot: Shot, ctx: CinematicContext) {
  const b = actor.rig,
    walk = group(p, -0.73, 0, 0);
  walk.add(actor.root);
  contact(walk, 0, 0, 0, 1, 0.71);
  pine(k, p, 1.76, 0, -0.69, false).scale.setScalar(0.85);
  const rock = group(p, 0.24, 0, 0.16);
  k.oval(rock, 0x83737a, 0, 0.29, 0, 0.89, 0.69, 0.78);
  k.oval(rock, 0x7e963d, 0, 0.539, 0, 0.71, 0.28, 0.64);
  const gifts = [-1, 1, 0].map((s) => {
    const g = group(rock, 0.216 * s, 0.62, 0.04);
    if (s) {
      k.box(g, wood, 0, 0.19, 0, 0.054, 0.46, 0.054).rotation.z = -0.24 * s;
      k.oval(g, gold, 0.048 * s, 0.42, 0, 0.136, 0.059, 0.081).rotation.z = 0.36 * s;
    } else {
      for (let i = 0; i < 4; i++) k.oval(g, wood, 0, 0.072 * i, 0, 0.23 - 0.032 * i, 0.14, 0.17);
      k.box(g, cream, 0, 0.01, 0.31, 0.49, 0.28, 0.03);
      k.text(g, '♥', 0, 0.02, 0.33, 0.18, 0.21, '#b83243');
    }
    return g;
  });
  const wind = breeze(k, p);
  const loose = ['classic', 'tourist', 'explorer', 'skipro', 'executive'].includes(ctx.skinId);
  const leaf = group(p);
  leaf.visible = !loose;
  k.box(leaf, cream, 0, 0, 0, 0.41, 0.52, 0.024);
  k.text(leaf, 'TRAIL', 0, 0.147, 0.014, 0.36, 0.102, '#983a32');
  k.prop(leaf, teal, 0, -0.05, 0.03, 0.27, 0.21, 0.04, 'cone');
  const point = new T.Vector3();
  return (t: number, r: boolean) => {
    const flight = ease(t, 1.04, 2.93),
      home = ease(t, 3.86, 5.55),
      aloft = flight - home,
      spin = ease(t, 2.49, 4.56);
    const listen = pulse(t, 5.55, 6.2, 6.55, 7.2),
      notice = ease(t, 6.8, 7.5),
      build = pulse(t, 8.0, 8.5, 9.45, 9.95);
    const reach = pulse(t, 1.15, 1.97, 4.86, 5.7);
    walk.rotation.y = 0.33 + 0.58 * reach + 0.81 * notice;
    actor.act({ pose: 'idleBreath', time: t }, r, { pose: 'listenWind', time: t - 5.55 }, listen);
    b.head.rotation.x += -0.61 * reach + 0.63 * notice - 0.19 * ease(t, 9.5, 10.1);
    b.head.rotation.z += 0.16 * notice;
    b.mouth.scale.y += 0.78 * reach;
    actor.smile.visible = notice > 0.67 || t < 1;
    b.mouth.visible = !actor.smile.visible;
    b.torso.rotation.x += 0.17 * reach + build * (0.56 + (r ? 0 : 0.14 * Math.cos((t - 8.6) * 17)));
    b.shoulderL.rotation.x = -reach * 2.19 - 0.82 * build;
    b.shoulderR.rotation.x -= reach * 1.84 + (0.88 + (r ? 0 : 0.39 * Math.cos(17 * t))) * build;
    b.shoulderR.rotation.z += reach * 0.58;
    b.kneeL.rotation.x = b.kneeR.rotation.x = build * 0.75;
    b.root.position.y -= 0.16 * build;
    gifts.forEach((g, i) => {
      const u = ease(t - i * 0.32, 8.45, 8.66);
      g.visible = u > 0;
      g.position.y = 0.62 + 0.29 * (1 - u);
      g.scale.setScalar(u);
    });
    // Transform the flight into the head joint's space. The landing inherits the equipped hat's exact anchor.
    if (loose) {
      // Only Y is set by the acting rig. Do not feed the last frame's flight back into this sample.
      b.hat.position.set(0, b.hat.position.y, 0);
      b.hat.getWorldPosition(point);
    } else {
      b.pack.localToWorld(point.set(-0.15, 0.22, -0.21));
      point.lerp(actor.palms[1].getWorldPosition(new T.Vector3()), home);
    }
    point.lerp(new T.Vector3(1.72, 2.34, -0.42), aloft);
    const arc = spin * 2 * Math.PI;
    point.x += 0.86 * Math.sin(arc) * aloft;
    point.y += 0.62 * Math.sin(Math.PI * (flight + home)) ** 2 + 0.52 * (Math.cos(arc) - 0.14) * aloft;
    point.z += (0.18 - 0.93 * Math.cos(arc)) * aloft;
    if (loose) {
      b.hat.position.copy(b.head.worldToLocal(point));
      b.hat.rotation.z += r ? 0 : 2 * Math.PI * (flight + home);
      b.hat.rotation.x = 0.69 * aloft;
    } else {
      leaf.position.copy(point);
      leaf.rotation.set(0, -0.55 + 0.72 * home, (r ? 0 : 6.28 * (flight + home)) - 0.28);
    }
    wind((t - 2.94) / 2.59, r, 1.72 - 1.57 * home, 2.01 - 0.76 * home, 0.56, 1);
    const push = r ? Number(t > 7.67) : ease(t, 6.51, 9.22);
    shot(
      -0.08 + (r ? 0.64 : 1.07 * aloft),
      1.13 + 0.51 * aloft - 0.24 * push,
      0,
      5.68 - 1.75 * push,
      0.11,
      0.12 + 0.22 * push,
    );
  };
}
function resort(k: Kit, p: T.Group, actor: ReturnType<typeof makeActor>, shot: Shot) {
  const b = actor.rig,
    walk = group(p);
  walk.add(actor.root);
  for (let i = 0; i < 20; i++) k.box(p, i % 2 ? plank : wood, i * 0.53 - 5, -0.051, -0.14, 0.52, 0.119, 5.12);
  for (let i = 0; i < 14; i++) k.box(p, i % 2 ? 0xb76539 : plank, -2.47, 0.14 + i * 0.279, -2.72, 6, 0.29, 0.61);
  k.box(p, teal, -2.47, 3.61, -2.44, 6.52, 0.31, 1.96).rotation.x = 0.19;
  k.box(p, snow, -2.47, 3.79, -2.43, 6.62, 0.24, 2.01, 0.11).rotation.x = 0.19;
  for (let i = 0; i < 13; i++)
    k.prop(p, frost, -4.24 + i * 0.37, 3.19, -1.55, 0.16, 0.43 + 0.2 * Math.sin(i), 0.16, 'cone').rotation.z =
      Math.PI;
  const ad = group(p, -1.96, 2.94, -2.33);
  k.box(ad, cream, 0, -1.18, 0, 1.82, 2.36, 0.04);
  k.box(ad, teal, 0, -1.22, 0.026, 1.64, 1.48, 0.022);
  k.text(ad, 'MT. WIPEOUT', 0, -0.27, 0.04, 1.56, 0.275, '#b63628');
  k.text(ad, 'LAST CHAIR!', 0, -0.72, 0.051, 1.45, 0.28);
  k.oval(ad, gold, 0.37, -1.22, 0.047, 0.58, 0.58, 0.02);
  for (const s of [-1, 1]) k.prop(ad, snow, -0.17 + 0.28 * s, -1.48 + 0.09 * s, 0.079, 0.85, 0.77, 0.04, 'cone');
  k.text(ad, 'NO REFUNDS', 0, -2.15, 0.04, 1.37, 0.18, '#983833');
  for (let i = 0; i < 4; i++) {
    const ski = group(p, -3.67 + i * 0.18, 0, -1.86 + i * 0.12);
    ski.rotation.z = i * 0.17 - 0.27;
    k.box(ski, i % 2 ? red : gold, 0, 1.16, 0, 0.145, 2.39, 0.088);
    k.box(ski, ink, 0, 0.86, 0.073, 0.13, 0.29, 0.14);
    k.box(ski, cream, 0, 2.08, 0.049, 0.14, 0.092, 0.013);
    const fence = group(p, 1 + i * 1.33, 0, -2.23);
    k.box(fence, wood, 0, 0.69, 0, 0.19, 1.48, 0.26);
    k.box(fence, wood, 0.61, 1.09, 0, 1.42, 0.18, 0.19);
    k.oval(fence, snow, 0.55, 1.22, 0, 1.62, 0.23, 0.39);
  }
  k.wire(p, ink, 0.037, [-1, 5.63, -6], [3, 4.73, -6], [9, 4.16, -6]);
  for (let j = 0; j < 3; j++) {
    const lift = group(p, 2 + j * 2, 4.86 - 0.24 * j, -6);
    k.box(lift, ink, 0, -0.61, 0, 0.062, 1.32, 0.06);
    k.box(lift, red, 0, -1.22, 0, 1.06, 0.42, 0.52);
  }
  // Lost-and-found lodge bin behind Gary so the gag scarves arc out of a real prop
  const bin = group(p, -1.25, 0, -0.96);
  k.box(bin, wood, 0, 0.32, 0, 0.78, 0.64, 0.56, 0.04);
  k.box(bin, cream, 0, 0.4, 0.29, 0.62, 0.22, 0.02);
  k.text(bin, 'LOST', 0, 0.4, 0.31, 0.46, 0.13, '#983833');
  const scarves = [0xef661a, 0x18a689].map((c, i) => {
    const g = group(p);
    k.ring(g, c, 0, 0, 0, 0.306, 0.091).rotation.x = Math.PI / 2;
    const tail = group(g, 0.18, 0, 0.24);
    for (let j = 0; j < (i ? 7 : 12); j++) k.box(tail, j % 3 ? c : cream, 0, -0.106 * j, 0, 0.216, 0.119, 0.096);
    return { g, tail };
  });
  const sun = makeSun(k);
  p.add(sun.root);
  const bank = cloud(k, p, 1.64, 2.53, -1.75);
  bank.scale.setScalar(1.41);
  const box = group(p, -0.96, 0, -0.27);
  k.box(box, teal, 0, 0.256, 0, 0.89, 0.49, 0.75);
  const lid = group(box, 0, 0.52, -0.35);
  k.box(lid, plank, 0, 0, 0.35, 0.92, 0.12, 0.76);
  k.box(box, gold, 0, 0.39, 0.39, 0.17, 0.26, 0.04);
  const fleece = blanket(k, 'folded');
  p.add(fleece);
  const sled = group(p, 1.44, 0, 0);
  for (const s of [-1, 1]) {
    k.box(sled, red, 0, 0.138, s * 0.32, 1.73, 0.14, 0.107);
    k.ring(sled, red, 0.83, 0.399, s * 0.32, 0.26, 0.063, Math.PI * 1.43).rotation.z = -1.57;
    k.box(sled, wood, 0, 0.221, s * 0.32, 1.57, 0.148, 0.092);
  }
  for (let i = -2; i <= 2; i++) k.box(sled, i % 2 ? 0xe33524 : 0xff6140, 0, 0.302, 0.16 * i, 1.76, 0.095, 0.154);
  k.wire(sled, cream, 0.027, [0.93, 0.63, -0.32], [0.61, 0.45, 0], [0.93, 0.63, 0.32]);
  const sign = group(p, 2.61, 0, -1.09);
  sign.rotation.z = -0.104;
  k.box(sign, wood, 0, 0.8, 0, 0.16, 1.73, 0.18);
  k.box(sign, red, 0, 1.38, 0.1, 2.45, 0.92, 0.11);
  k.text(sign, 'BRAKES:', 0, 1.53, 0.17, 1.73, 0.367);
  k.text(sign, 'SOLD SEPARATELY', 0, 1.17, 0.17, 2.15, 0.243);
  const shade = contact(walk, 0, 0.017, 0, 1, 0.73);
  return (t: number, r: boolean) => {
    const m = r ? 0 : t,
      trip = pulse(t, 1.31, 1.92, 2.06, 2.55),
      itch = pulse(t, 3.04, 3.31, 3.92, 4.21);
    const look = pulse(t, 4.54, 5.72, 7.07, 7.96),
      take = ease(t, 7.63, 8.69),
      pack = ease(t, 9.62, 10.68);
    const jump = ease(t, 12.74, 13.55),
      air = Math.sin(jump * Math.PI),
      run = ease(t, 13.56, 15.46);
    sled.position.x = 1.44 + run * 5;
    walk.position.set(
      1.36 * jump + run * 5,
      0.34 * jump + 0.86 * air - 0.117 * pulse(t, 12.43, 12.68, 12.72, 12.96),
      0,
    );
    walk.rotation.y = 0.14 + 0.61 * look - 1.07 * pulse(t, 7, 7.67, 8, 8.71) + 1.29 * pack;
    shade.visible = jump === 0;
    actor.act(
      { pose: 'idleBreath', time: t },
      r,
      { pose: 'offer', time: t - 7.33 },
      pulse(t, 7.37, 7.88, 10, 10.77),
    );
    b.head.rotation.x +=
      0.53 * trip - 0.55 * look + 0.34 * (take - pack) + 0.28 * pulse(t, 11, 11.65, 12.55, 12.91);
    b.head.rotation.z += 0.18 * look + (r ? 0.13 : 0.17 * Math.sin(m * 21)) * itch;
    b.browL.rotation.z = 0.33 * look;
    b.browR.rotation.z = -0.28 * look;
    b.torso.rotation.x += 0.46 * trip + 0.48 * pulse(t, 7.22, 7.79, 8.01, 8.66) + 0.21 * run;
    b.hipL.rotation.x = -trip - 0.74 * air - 0.53 * run;
    b.hipR.rotation.x = trip * 0.7 - 0.6 * air - 0.46 * run;
    b.kneeL.rotation.x = b.kneeR.rotation.x = 0.96 * run;
    b.shoulderR.rotation.z += 1.34 * trip + 1.13 * air;
    b.shoulderL.rotation.z -= 1.32 * trip + 1.1 * air;
    b.shoulderR.rotation.x -= 1.32 * itch + 1.28 * run;
    b.shoulderL.rotation.x -= 1.28 * run;
    b.elbowR.rotation.x -= 1.6 * itch;
    ad.rotation.x = r ? -0.12 : -0.18 + 0.14 * Math.sin(9 * t);
    scarves.forEach(({ g, tail }, i) => {
      const wear = i ? ease(t, 2.59, 3.03) : ease(t, 0.34, 1.03),
        off = i ? ease(t, 4.02, 4.85) : ease(t, 2.22, 2.76);
      g.position.set(
        -1.25 * (1 - wear) - 1.25 * off,
        0.58 + 0.57 * wear - 0.57 * off + 0.52 * Math.sin(Math.PI * (wear + off)),
        -0.96 + 1.09 * wear - 1.09 * off,
      );
      g.rotation.z = (i ? 1 : -1) * (off * 3.1416 + 1 - wear);
      tail.rotation.z = 0.43 + trip * 1.21 + 0.32 * Math.sin(m * 4) + 1.32 * (1 - wear + off);
      g.visible = wear > 0.02 && off < 0.98;
    });
    sun.root.position.set(1.81, 2.43 + 0.79 * ease(t, 5, 6.29), -2.3);
    sun.root.scale.setScalar(0.348 * ease(t, 4.78, 5.47));
    sun.root.visible = t >= 4.78 && t < 11;
    sun.act('concerned', t, r, { coldShiver: 1, lookX: -1, lookY: -1, rayRetract: 0.63 });
    bank.position.x = 1.99 + 0.91 * ease(t, 5.21, 7.64);
    lid.rotation.x = -1.74 * pulse(t, 7.33, 7.81, 10.47, 10.92);
    fleece.visible = t > 7.54;
    fleece.position
      .set(-0.96, 0.29, -0.26)
      .lerp(actor.grip.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, -0.014, 0.11)), take);
    fleece.position.lerp(b.pack.localToWorld(new T.Vector3(0, -0.03, -0.207)), pack);
    // Pass around the side of his head, clearing wide veils and helmets.
    fleece.position.x -= 0.63 * Math.sin(Math.PI * pack);
    fleece.position.y += 0.29 * Math.sin(Math.PI * pack);
    fleece.rotation.set(-0.2, pack * 1.52, -0.23 * (1 - take));
    fleece.scale.setScalar(1.15 - 0.37 * pack);
    if (t < 7.61) {
      const crane = r ? Number(t >= 5) : ease(t, 4.48, 6.08);
      shot(-0.36 + 1.25 * crane, 1.13 + 0.85 * crane, -0.13, 5.42 + 0.91 * crane, -0.07, 0.065);
    } else if (t < 11) shot(-0.29 + 0.23 * take, 1.18, 0.24, 4.06 - (r ? 0 : 0.44 * (take - pack)), 0.14, 0.12);
    else shot(1.62 + ease(t, 13.78, 15.2) * 4.4, 1.14, -0.1, 5.95, 0.054, 0.115);
  };
}

export function reserveFilm(gl: T.WebGLRenderer, ctx: CinematicContext, id: Episode): CinematicSceneHandle {
  const k = new Kit(),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 16 / 9, 0.03, 80);
  const cold = id.startsWith('003'),
    summit = id.endsWith('B');
  const key = new T.DirectionalLight(0xffebce, 2.13),
    rim = new T.DirectionalLight(cold ? 0xffd8df : 0xffb266, 2.42);
  key.position.set(-4, 7, 5);
  rim.position.set(3, 4, -5);
  key.castShadow = true;
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.00037;
  key.shadow.mapSize.set(1024, 1024);
  const fill = new T.HemisphereLight(0xfffaff, cold ? 0x8998e1 : 0xffb488, 1.64);
  scene.add(key, rim, fill);
  const sky = new T.Color(),
    fog = new T.FogExp2(0xfaf5ec, 0.043);
  scene.background = sky;
  scene.fog = fog;
  const outside = group(scene),
    hr = group(scene);
  const shot: Shot = (x, y, z, d, yaw = 0, up = 0.12) => {
    camera.position.setFromSphericalCoords(d, Math.PI / 2 - up, yaw).add(new T.Vector3(x, y, z));
    camera.lookAt(x, y, z);
  };
  const actor = makeActor(k, ctx.skinId, ctx.pennant);
  outside.add(actor.root);
  const weather = landscape(k, outside, cold, summit);
  const performance =
    id === '002A'
      ? condemned(k, outside, actor, shot)
      : id === '002B'
        ? attribution(k, outside, actor, shot, ctx)
        : id === '003A'
          ? resort(k, outside, actor, shot)
          : quietSummit(k, outside, actor, shot);
  const office = id === '003A' ? null : reviewRoom(k, hr, id, shot);
  function mountain(t: number, r: boolean, response: number) {
    outside.visible = true;
    hr.visible = false;
    sky.setHex(cold ? (summit ? 0x847db1 : 0x72bbed) : 0xffcf8f);
    const squall = cold && summit ? 1 - ease(t, 0, 5) : 0;
    fog.color.setHex(cold ? 0xd8dcfa : 0xffddb0);
    fog.density = 0.045 + squall * 0.115;
    key.color.setHex(cold && summit ? 0xffe1dc : 0xffebce);
    weather(t, r);
    performance(t, r, response);
    gl.render(scene, camera);
  }
  let capturedKey = '',
    held = '';
  return {
    draw({ time: t, reducedMotion: r, waitResponses, paused }) {
      const response = waitResponses.breeze ?? 16;
      const frame = [t, r, response, gl.domElement.width, gl.domElement.height].join();
      if (paused && held === frame) return;
      held = frame;
      if (!office || t < office.start) {
        mountain(t, r, response);
        return;
      }
      const nextCaptureKey = `${r}:${response}`;
      if (id === '003B' && capturedKey !== nextCaptureKey) {
        mountain(19.96, r, response);
        office.freeze(gl.domElement);
        capturedKey = nextCaptureKey;
      }
      outside.visible = false;
      hr.visible = true;
      sky.setHex(0xffe8cc);
      fog.density = 0.019;
      key.color.setHex(0xffedd7);
      office.draw(t, r);
      gl.render(scene, camera);
    },
    dispose() {
      key.shadow.dispose();
      k.dispose();
      scene.clear();
    },
  };
}
