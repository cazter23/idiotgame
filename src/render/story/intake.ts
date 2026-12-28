import * as T from 'three';
import type { CinematicContext, CinematicSceneHandle } from '../../cinematics/types';
import { Kit, group, ease, pulse, contact, cream, gold, ink, red, teal } from './kit';
import { makeActor } from './gary-poses';
import { makeSun, makeAuditor } from './visitors';
import { makeReceptionist } from './staff';
import { coffee } from './props-story';
import { admissions, buildClerk3D } from '../audacity/admissions';
import { cloud } from './ridge';

export function intakeFilm(gl: T.WebGLRenderer, ctx: CinematicContext): CinematicSceneHandle {
  const k = new Kit(),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 16 / 9, 0.04, 110);
  scene.background = new T.Color(0xffe5b7);
  scene.fog = new T.FogExp2(0xffefcf, 0.036);
  const key = new T.DirectionalLight(0xffe4b4, 2.02),
    alarm = new T.PointLight(0xff3520, 0, 12);
  key.position.set(-4, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.015;
  key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -12, right: 16, top: 8, bottom: -4, far: 30 });
  key.shadow.camera.updateProjectionMatrix();
  alarm.position.set(1, 4, 1);
  scene.add(key, alarm, new T.HemisphereLight(0xfff5e9, 0xffbf99, 1.69));
  const hall = group(scene, -38.4, 80.79, -8);
  hall.scale.setScalar(0.6);
  admissions(k.studio(hall));
  k.box(scene, 0xeccf9f, 0, -0.14, -3, 52, 0.28, 17);
  for (let i = -7; i <= 7; i++) {
    k.box(scene, 0xc1a07d, i * 2, -0.01, -3, 0.025, 0.03, 17);
    k.box(scene, 0xc1a07d, 0, -0.01, i * 2, 52, 0.03, 0.025);
  }
  k.box(scene, 0x953548, 1, 0.012, 0.24, 40, 0.029, 1.92);
  for (const z of [-0.63, 1.09]) k.box(scene, gold, 1, 0.031, z, 40, 0.012, 0.044);
  for (let i = -2; i <= 3; i++) {
    const x = i * 5;
    k.drum(scene, cream, x, 4.5, -6, 0.69, 9);
    for (const y of [0.32, 0.73, 4.9, 5.21]) k.drum(scene, gold, x, y, -6, 0.9, 0.18);
    k.ring(scene, cream, x + 2.5, 5.13, -6, 2.49, 0.35, Math.PI);
    k.ring(scene, gold, x + 2.5, 5.13, -5.74, 2.49, 0.09, Math.PI);
    cloud(k, scene, x, 2 + (i % 3), -8).scale.setScalar(2.61);
    k.box(scene, 0x854738, x, 0.53, -4, 3.39, 0.19, 0.81);
    k.box(scene, 0x9e5146, x, 0.97, -4.35, 3.39, 0.78, 0.17);
    for (const s of [-1, 1]) k.box(scene, ink, x + s * 1.28, 0.27, -4, 0.13, 0.55, 0.67);
  }
  for (let i = 0; i < 3; i++)
    k.wire(
      scene,
      i === 0 ? gold : teal,
      0.112,
      [-12, 5.6 + i * 0.31, -4],
      [-3, 5.6 + i * 0.31, -4],
      [1 + i * 0.36, 5.01, -4],
      [1 + i * 0.36, 1, -4],
    );
  const desk = makeReceptionist(k);
  scene.add(desk.root);
  desk.root.position.set(0, 1.1, -1.99);
  desk.root.scale.setScalar(0.8);
  desk.roll.visible = false;
  const stool = group(scene, 2.13, 0, -0.85);
  stool.visible = ctx.totalDeaths >= 100;
  k.drum(stool, gold, 0, 0.28, 0, 0.18, 0.58);
  k.drum(stool, red, 0, 0.57, 0, 0.87, 0.22);
  k.box(stool, cream, 0, 0.6, 0.44, 0.51, 0.23, 0.02);
  k.text(stool, 'GARY', 0, 0.6, 0.46, 0.44, 0.18, '#803921');
  function sign(x: number, y: number, z: number, w: number, label: string) {
    const p = group(scene, x, y, z);
    k.box(p, gold, 0, 0, 0, w, 0.81, 0.156);
    k.box(p, ink, 0, 0, 0.064, w - 0.11, 0.703, 0.104);
    k.text(p, label, 0, 0, 0.122, w - 0.31, 0.38);
    return p;
  }
  sign(-0.34, 3.46, -1.69, 3.85, 'NOW SERVING    12');
  for (const x of [-1.91, 1.23]) k.drum(scene, gold, x, 5, -1.69, 0.04, 2.36);
  sign(3.77, 2.29, -0.93, 3.42, 'SOLAR RELATIONS  →');
  k.drum(scene, teal, 3.77, 0.95, -0.93, 0.13, 1.94);
  const breach = sign(0, 3.46, -1.41, 4.72, 'MORTAL ON PREMISES');
  k.box(breach, red, 0, 0, 0.117, 4.56, 0.621, 0.006);
  const ticket = group(scene, -1.077, 1.24, -0.55);
  k.box(ticket, cream, 0, -0.58, 0, 0.64, 1.16, 0.018);
  k.text(ticket, '8,472,991', 0, -0.25, 0.012, 0.596, 0.168, '#9e2034');
  k.text(ticket, 'RETAIN FOR ETERNITY', 0, -0.441, 0.012, 0.544, 0.064, '#4a2533');
  for (let i = 0; i < 7; i++)
    k.box(ticket, 0x785040, 0, -0.55 - i * 0.075, 0.012, i % 2 ? 0.47 : 0.52, 0.009, 0.006);
  const guest = group(scene, 2.59, 0.12, -0.15);
  function soul(p: T.Group) {
    k.oval(p, 0xb5e3e6, 0, 0.67, 0, 0.61, 0.92, 0.56);
    k.oval(p, cream, 0, 1.24, 0, 0.705, 0.745, 0.65);
    for (const s of [-1, 1]) k.oval(p, ink, 0.113 * s, 1.3, 0.301, 0.059, 0.121, 0.052);
    k.ring(p, gold, 0, 1.77, 0, 0.274, 0.029).rotation.x = 1.4;
  }
  soul(guest);
  const mouth = k.oval(guest, ink, 0, 1.12, 0.301, 0.083);
  const line = k.studio(group(scene));
  for (let i = 0; i < 46; i++) {
    const x = -3.35 - (i % 12) * 1.04,
      z = -0.54 - Math.floor(i / 12) * 0.98;
    line.solid(x * 40, -30, z, 27, 41, 0.61, i % 2 ? 0xb5e3e6 : 0xe1c9df, 0, 'orb');
    line.solid(x * 40, -53, z, 29, 31, 0.64, cream, 0, 'orb');
    for (const s of [-1, 1]) line.solid(x * 40 + 4 * s, -54, z + 0.31, 2, 5, 0.062, ink, 0, 'orb');
    line.solid(x * 40, -74, z, 22, 5, 0.43, gold, 0, 'ring');
  }
  line.flush();
  for (let i = -6; i <= 1; i++) {
    const x = 1.67 + i * 2.03;
    k.drum(scene, ink, x, 0.088, 0.015, 0.417, 0.115);
    k.drum(scene, gold, x, 0.46, 0.015, 0.08, 0.81);
    k.oval(scene, gold, x, 0.91, 0.015, 0.21);
    if (i < 1 && i !== -1 && i !== -2)
      k.wire(scene, red, 0.052, [x, 0.8, 0.015], [x + 1, 0.53, 0.015], [x + 2.03, 0.8, 0.015]);
  }
  // Cross-corridor velvet rope right where Gary performs stepOverRope (t=16.3..16.6)
  for (const rz of [0.015, 1.18]) {
    k.drum(scene, ink, -0.45, 0.088, rz, 0.417, 0.115);
    k.drum(scene, gold, -0.45, 0.46, rz, 0.08, 0.81);
    k.oval(scene, gold, -0.45, 0.91, rz, 0.21);
  }
  k.wire(scene, red, 0.052, [-0.45, 0.78, 0.015], [-0.45, 0.56, 0.6], [-0.45, 0.78, 1.18]);
  const balcony = group(scene, 5, 3.37, -3.82),
    audit = makeAuditor(k);
  balcony.add(audit.root);
  audit.root.position.y = 0.71;
  for (const side of [-1, 1]) {
    k.drum(balcony, cream, side * 1.78, -1.8, -0.68, 0.33, 3.14);
    k.drum(balcony, gold, side * 1.78, -0.53, -0.68, 0.51, 0.18);
    k.box(balcony, teal, side * 0.69, 0.35, -0.51, 0.108, 1.58, 0.13);
  }
  k.box(balcony, 0x9b4144, 0, 0.72, -0.69, 1.61, 1.72, 0.38, 0.15);
  k.box(balcony, ink, 0, -0.22, 0, 4.21, 0.47, 2.78);
  k.box(balcony, gold, 0, -0.071, 1.39, 4.29, 0.081, 0.09);
  const cup = coffee(k);
  scene.add(cup.root);
  const spill = k.oval(scene, 0x572936, -2.18, 1.15, -2.03, 0.1);
  const drips = Array.from({ length: 6 }, () => k.oval(scene, 0x572936, 0, 0, 0, 0.06));
  const workers = [-1, 1].map((s) => {
    const p = group(scene, s * 2.93, 1.22, -2.82);
    const a = k.studio(p);
    buildClerk3D(a, 0, 0, 0);
    a.flush();
    k.box(scene, teal, s * 2.93, 0.56, -2.39, 1.99, 1.14, 0.88);
    return p;
  });
  const paper = Array.from({ length: 19 }, (_, i) =>
    k.box(scene, i % 3 ? cream : gold, 0, 0, 0, 0.35, 0.41, 0.012),
  );
  const sun = makeSun(k);
  scene.add(sun.root);
  sun.root.scale.setScalar(0.42);
  // Mini "Office break" corner around the Sun: striped beach lounger, iced parasol drink & potted palm
  const breakArea = group(scene, 9.6, 0, -1.28);
  k.box(breakArea, 0xd8a86a, 0, 0.34, 0, 1.65, 0.12, 0.72);
  k.box(breakArea, teal, -0.55, 0.62, 0, 0.68, 0.1, 0.66).rotation.z = -0.68;
  k.box(breakArea, cream, 0.15, 0.41, 0, 1.15, 0.05, 0.64);
  k.drum(breakArea, gold, 1.25, 0.36, 0.42, 0.08, 0.72);
  k.drum(breakArea, cream, 1.25, 0.72, 0.42, 0.62, 0.06);
  k.drum(breakArea, 0x35d6c6, 1.22, 0.88, 0.42, 0.16, 0.28);
  k.prop(breakArea, red, 1.26, 1.07, 0.42, 0.24, 0.12, 0.24, 'cone');
  const pot = group(breakArea, -1.35, 0, -0.25);
  k.drum(pot, 0xb85e3e, 0, 0.26, 0, 0.44, 0.52);
  k.drum(pot, 0x7b4c28, 0, 0.95, 0, 0.12, 1.05);
  for (let i = 0; i < 5; i++) {
    const f = group(pot, 0, 1.48, 0);
    f.rotation.y = (i * Math.PI * 2) / 5;
    f.rotation.z = -0.45;
    k.oval(f, 0x3c9159, 0.46, 0.06, 0, 0.92, 0.12, 0.3);
  }
  const shades = group(scene);
  for (const s of [-1, 1]) k.oval(shades, ink, s * 0.241, 0, 0, 0.458, 0.315, 0.107);
  k.box(shades, ink, 0, 0.079, 0, 1.02, 0.053, 0.058);
  const g = makeActor(k, ctx.skinId, ctx.pennant);
  scene.add(g.root);
  // Tiny #8,472,991 ticket slip held in Gary's hand as he stares at NOW SERVING 12
  const handTicket = group(g.palms[0], 0.04, -0.06, 0.08);
  k.box(handTicket, cream, 0, 0, 0, 0.18, 0.28, 0.015);
  k.box(handTicket, red, 0, 0.06, 0.01, 0.14, 0.045, 0.008);
  handTicket.rotation.set(-0.2, 0.3, -0.15);
  handTicket.visible = false;
  const shadow = contact(scene, 0, 0.033, 0.54, 0.46, 0.26);
  const shot = (x: number, y: number, z: number, d: number, pan = 0, up = 0.38) => {
    cam.position.set(x + pan, y + up, z + d);
    cam.lookAt(x, y, z);
  };
  return {
    draw({ time: t, reducedMotion: low }) {
      const m = low ? 0 : t,
        enter = ease(t, 0.3, 4.19),
        pass = ease(t, 15.61, 19.47),
        run = ease(t, 27.51, 30.17);
      const walk = Math.sin(m * 14),
        stride = pulse(t, 0.14, 0.79, 3.74, 4.23) + pulse(t, 15.65, 16.11, 19.24, 19.74) + ease(t, 27.54, 28);
      const x = -6.7 + 5.14 * enter + 8.55 * pass + 6.65 * run;
      g.act(
        {
          pose:
            t >= 26.8
              ? 'reach'
              : t >= 15.7 && t < 17.2
                ? 'stepOverRope'
                : t >= 13.58 && t < 15.7
                  ? 'realise'
                  : t < 8 && t > 6
                    ? 'reach'
                    : 'idleBreath',
          time: t >= 26.8 ? t - 26.8 : t >= 15.7 ? t - 15.7 : t >= 13.58 ? t - 13.58 : t,
        },
        low,
      );
      g.root.position.set(x, 0.46 + Math.abs(walk) * stride * 0.072, 0.57);
      shadow.position.x = x;
      g.rig.body.rotation.y = 1.07 + 0.99 * pulse(t, 3.33, 4.31, 9.48, 10) - 1.01 * pulse(t, 9.54, 10, 13, 14.72);
      g.smile.visible = t >= 14.15;
      g.rig.mouth.visible = !g.smile.visible;
      g.rig.head.rotation.x = -0.17 - 0.32 * pulse(t, 7.94, 8.52, 10.34, 10.93);
      g.rig.head.rotation.y = 0.67 * ease(t, 13, 13.9) - 0.67 * ease(t, 14.8, 15.64);
      g.rig.hipL.rotation.x += stride * walk * 0.69;
      g.rig.hipR.rotation.x -= stride * walk * 0.69;
      g.rig.shoulderL.rotation.x -= stride * walk * 0.58;
      g.rig.shoulderR.rotation.x += stride * walk * 0.58;
      desk.act(
        t < 3.51 ? 'read' : t < 4.63 ? 'overGlasses' : t < 5.48 ? 'recognise' : t < 6.49 ? 'bell' : 'resume',
        t < 3.51 ? t : t < 4.63 ? t - 3.51 : t < 5.48 ? t - 4.63 : t < 6.49 ? t - 5.48 : t - 6.49,
        low,
      );
      ticket.scale.y = Math.max(0.001, ease(t, 7, 7.92));
      ticket.rotation.x = -0.31;
      handTicket.visible = t >= 8.4 && t < 13.7;
      if (handTicket.visible) {
        g.rig.shoulderL.rotation.x = -0.95;
        g.rig.elbowL.rotation.x = -0.65;
      }
      guest.rotation.y = -1.26 + 2.11 * ease(t, 16.42, 17.3);
      guest.rotation.z = -0.34 * ease(t, 16.4, 17.1);
      mouth.scale.y = 0.035 + 0.16 * ease(t, 16.43, 16.8);
      audit.act('newspaper', Math.max(0, t - 19), low);
      const chaos = ease(t, 22.12, 22.82);
      breach.visible = t >= 22.11;
      alarm.intensity = chaos * (low ? 5 : 14 + 8 * Math.sin(m * 4));
      workers.forEach((w, i) => (w.rotation.z = chaos * (i ? 1 : -1) * (0.51 + 0.14 * Math.sin(m * 11))));
      cup.root.position.set(-2.47 + chaos * 0.42, 1.15, -2.01);
      cup.root.rotation.z = -chaos * 1.64;
      spill.scale.set(0.7 * chaos, 0.055, 0.44 * chaos);
      drips.forEach((d, i) => {
        const u = ease(t, 22.56 + i * 0.069, 23.17 + i * 0.069);
        d.visible = u > 0 && u < 1;
        d.position.set(-2.05 + 0.39 * u, 1.16 - u * u * 1.14, -1.96 + 0.54 * u);
      });
      paper.forEach((a, i) => {
        const u = ease(t, 22 + i * 0.05, 24.52 + i * 0.04);
        a.visible = u > 0 && u < 1 && (!low || i < 4);
        a.position.set(
          (i % 2 ? 1 : -1) * (2.74 - u * (i % 6)),
          1.16 + Math.sin(u * Math.PI) * (1.26 + (i % 5) * 0.48) - u,
          0.14 - u,
        );
        a.rotation.set(low ? 0 : u * 7, low ? 0 : i + u * 3, low ? u : u * 6);
      });
      const flee = ease(t, 27.93, 29.69);
      sun.root.position.set(9.34 + 5.52 * flee, 1.56 + flee * 0.78, -0.44);
      sun.act(t < 26.73 ? 'happy' : t < 27.28 ? 'curious' : 'terrified', t, low);
      const drop = ease(t, 27.17, 27.93);
      shades.position.set(9.34, 1.69 - drop * 1.58, 0.346);
      shades.rotation.z = drop * 3.2;
      if (t < 4) {
        const u = low ? 1 : ease(t, 0, 4);
        shot(-2.67 + u * 2, 3.44 - 2 * u, -1.47, 17 - 11.31 * u, -4 + u * 3, 4.38 - 3.84 * u);
      } else if (t < 7) shot(-0.31, 1.42, -0.97, stool.visible ? 6.45 : 5.26, 1.44);
      else if (t < 8.58) shot(-1.077, 0.917, -0.51, 1.62, 0, 0.08);
      else if (t < 10) shot(-0.34, 3.46, -1.69, 4.56, 0, -0.3);
      else if (t < 13) shot(-1.54, 1.01, 0.5, 4.69, 0, 0.05);
      else if (t < 15.7) shot(1.57, 1.21, 0, 8.34);
      else if (t < 19) shot(1.6 + pass * 2.31, 1.12, 0.05, 6.24);
      else if (t < 22.12) shot(5, 4.41, -3.25, 4.77, 0, -0.41);
      else if (t < 25) shot(0, 1.88, -1, 8.58);
      else shot(8.23 + 4.8 * run, 1.24, -0.15, 5.73 + run * 2.4);
      gl.render(scene, cam);
    },
    dispose() {
      key.shadow.dispose();
      k.dispose();
      scene.clear();
    },
  };
}
