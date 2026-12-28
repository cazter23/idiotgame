import * as T from 'three';
import type { CinematicContext, CinematicSceneHandle } from '../../cinematics/types';
import type { Reel } from '../../cinematics/foothills';
import { Kit, group, contact, teal, ink, red, cream, gold, ease, pulse, lerp } from './kit';
import { makeJanet } from './staff';
import { makeSun } from './visitors';
import { makeActor } from './gary-poses';
import { officeSet } from './office-set';
import { gardenSet, toast, drawing } from './garden-set';
import { orientation } from './orientation';
import { rubberStamp } from './props-story';

function clouds(k: Kit, p: T.Group, n: number) {
  for (let i = 0; i < n; i++) {
    const x = ((i % 5) - 2) * 2.1,
      y = Math.sin(i * 17) * 0.35,
      z = -Math.floor(i / 5) * 1.6;
    k.oval(p, 0xfff9ef, x, y, z, 3.71, 1.06, 2);
    k.oval(p, 0xfff9ef, x + 0.37, y + 0.38, z, 1.64, 1.47, 1.46);
  }
}
function blunder(k: Kit, p: T.Group) {
  const peak = group(p, 5.34, -4.14, -6);
  for (const [x, h, w, c] of [
    [-2, 6, 6, 0xb15741],
    [1.91, 7, 5, 0xbd643b],
    [0, 9, 7, 0xe58b48],
  ]) {
    k.prop(peak, c, x, h / 2, 0, w, h, w, 'cone');
    k.prop(peak, 0xffdb95, x, h * 0.87, 0, w * 0.28, h * 0.28, w * 0.28, 'cone');
  }
  for (let i = 0; i < 31; i++) {
    const y = 3 + (i % 9) * 0.48,
      x = (9 - y) * 0.38 * Math.sin(i * 7),
      z = (9 - y) * 0.38 * Math.cos(i * 7);
    k.prop(peak, [0x974034, 0xee652d, 0xffbd34][i % 3], x, y, z, 0.64, 1.29, 0.64, 'cone');
  }
  for (const s of [-1, 1]) {
    k.box(peak, ink, s * 0.29, 9.29, 0, 0.08, 1.21, 0.08);
    k.box(peak, ink, 0, 9.34, 0.02, 0.046, 0.88, 0.06).rotation.z = s * 0.78;
  }
  k.box(peak, red, 0, 9.92, 0, 0.99, 0.44, 0.77);
  k.box(peak, gold, 0, 9.95, 0.4, 0.86, 0.22, 0.04);
  k.prop(peak, ink, 0, 10.34, 0, 1.64, 0.46, 1.38, 'cone');
  k.ring(peak, 0x746183, 0, 10.83, 0, 1.22, 0.102).rotation.x = 1.42;
  for (let i = 0; i < 5; i++)
    k.oval(peak, 0x776587, -0.8 + i * 0.4, 11 + 0.16 * Math.sin(i), -0.2, 0.94, 0.71, 0.77);
  k.wire(peak, gold, 0.056, [1, 10.9, 0], [0.74, 10.46, 0], [0.98, 10.45, 0], [0.78, 10, 0]);
  const flag = group(p, -1.41, 0, -0.62);
  k.drum(flag, ink, 0, 1.33, 0, 0.069, 2.73);
  k.oval(flag, gold, 0, 2.7, 0, 0.17);
  const cloth = group(flag, 0, 2.34, 0);
  k.box(cloth, red, -0.49, 0, 0, 0.99, 0.49, 0.054);
  k.text(cloth, '★', -0.46, 0, 0.032, 0.33, 0.35);
  const bank = group(p, 3, 1.73, -3.2);
  clouds(k, bank, 5);
  bank.position.x = 7.4;
  const dirt = Array.from({ length: 9 }, () => k.oval(p, cream, 0, 0, 0, 0.22));
  return (t: number, r: boolean) => {
    cloth.rotation.y = r ? 0 : 0.36 * Math.sin(t * 5);
    cloth.rotation.z = r ? 0 : 0.076 * Math.sin(t * 4);
    bank.position.y = 1.93 - 3.2 * (r ? Number(t >= 5.7) : ease(t, 5, 6.64));
    dirt.forEach((d, i) => {
      const u = ease(t, 3.11, 3.67);
      d.position.set((i % 2 ? 1 : -1) * (0.12 + u * (0.48 + i * 0.072)), u * 0.26, 0.18 * Math.cos(i));
      d.scale.setScalar(r ? 0 : 0.25 * Math.sin(Math.PI * u));
    });
  };
}

export function firstDay(
  gl: T.WebGLRenderer,
  ctx: CinematicContext,
  id: Reel,
  trail?: () => void,
): CinematicSceneHandle {
  const k = new Kit(),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 16 / 9, 0.025, 80);
  const key = new T.DirectionalLight(0xffedcf, 2.15),
    rim = new T.DirectionalLight(0xffca85, 2.24);
  key.position.set(-4, 7, 4);
  rim.position.set(3, 4, -4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.015;
  key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, far: 21 });
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key, rim, new T.HemisphereLight(0xfffafa, 0xffcbcd, 1.68));
  scene.background = new T.Color(0x85cbef);
  const fog = new T.FogExp2(0xffe6cc, 0.032);
  scene.fog = fog;
  const office = officeSet(k),
    janet = makeJanet(k),
    hr = group(scene),
    outside = group(scene);
  hr.add(office.root, janet.root);
  office.assignment.visible = office.phone.visible = false;
  const paperwork = id === '001A' ? orientation(k, hr) : undefined;
  const mist = group(hr, 0, 0.12, 3.64);
  clouds(k, mist, 5);
  const files = group(hr);
  k.box(files, gold, 0, 0, 0, 1.21, 0.32, 0.88);
  k.box(files, cream, 0, 0.02, 0, 1.24, 0.254, 0.9);
  for (let j = 0; j < 4; j++) k.box(files, 0xd99549, 0, 0.061 * j - 0.09, 0, 1.27, 0.015, 0.913);
  k.box(files, red, 0, 0.02, 0, 0.047, 0.34, 0.93);
  k.box(files, teal, 0, 0, 0.48, 0.86, 0.224, 0.03);
  k.text(files, 'CASE  #002', 0, 0, 0.504, 0.711, 0.146);
  const seal = rubberStamp(k, 'JUNIOR WATCHMAN');
  hr.add(seal);
  k.text(seal, 'JUNIOR WATCHMAN', 0, -0.003, 0, 0.568, 0.117).rotation.x = Math.PI / 2;
  const ticker = group(hr, -1.96, 0.04, 2.04);
  const folds = Array.from({ length: 26 }, (_, i) => {
    const page = group(ticker);
    k.box(page, cream, 0, 0, 0, 0.82, 0.019, 0.46);
    k.text(page, i % 2 ? 'GARY   •   001' : 'ROUTE PREDICTION', 0, 0.012, 0, 0.69, 0.127, '#286172').rotation.x =
      -1.57;
    return page;
  });
  const sun = makeSun(k),
    actor = makeActor(k, ctx.skinId, ctx.pennant),
    walk = group(outside);
  walk.add(actor.root);
  outside.add(sun.root);
  const shadow = contact(walk, 0, 0, 0, 0.69, 0.46);
  const summit = id === '001C',
    hill = summit ? blunder(k, outside) : undefined;
  const garden = !summit ? gardenSet(k) : undefined;
  if (garden) outside.add(garden.root);
  const breakfast = makeActor(k, 'classic'),
    chair = group(outside, -0.34, 0.141, -0.24);
  chair.add(breakfast.root);
  breakfast.rig.pack.visible = false;
  breakfast.rig.hat.visible = false;
  // The climbing kit stays inside until Gary has had his bright idea.
  const hair = group(breakfast.rig.head, 0, 0.36, -0.035);
  k.oval(hair, 0x5b3a1e, 0, 0, 0, 0.473, 0.234, 0.443);
  for (const side of [-1, 1]) {
    k.oval(hair, 0x5b3a1e, 0.19 * side, -0.04, 0.043, 0.118, 0.213, 0.219);
    k.oval(hair, 0x734326, 0.067 * side, 0.108, 0.016, 0.106, 0.226, 0.137).rotation.z = side * 0.73;
  }
  for (const part of breakfast.rig.torso.children) {
    if (part.name === 'packStrap') part.visible = false;
  }
  const bite = toast(k, breakfast.palms[0]);
  bite.scale.setScalar(0.69);
  bite.position.y = 0.103;
  const sketch = k.print(chair, 'frends', 0.31, 0.726, 0.49, 0.7, 0.7, drawing);
  sketch.rotation.set(-0.22, -0.22, 0.067);
  const packBoot = group(outside);
  k.box(packBoot, 0x87442d, 0, 0.08, 0, 0.24, 0.24, 0.34, 0.04);
  k.box(packBoot, cream, 0, 0.2, -0.02, 0.25, 0.07, 0.24, 0.02);
  packBoot.visible = false;
  const tmpV = new T.Vector3();
  k.oval(outside, 0x9ace52, 0, -0.48, 0, summit ? 9 : 26, 1, 10);
  k.oval(outside, 0xa97050, 0, -2.13, 0, 10, 3.79, 10);
  const horizon = group(outside, 0, -1.08, -9);
  clouds(k, horizon, 15);
  for (let i = 0; i < 11; i++)
    k.prop(outside, 0x7296ba, i * 3 - 15, -3, -15, 9, 12 + Math.sin(i * 4) * 6, 8, 'cone');
  const glow = new T.PointLight(0xffd24c, 0, 5);
  outside.add(glow);
  glow.position.set(0.66, 2, 0.89);
  function shot(x: number, y: number, z: number, d: number, yaw = 0, up = 0.12) {
    camera.position.setFromSphericalCoords(d, Math.PI / 2 - up, yaw).add(new T.Vector3(x, y, z));
    camera.lookAt(x, y, z);
  }
  function march(t: number, r: boolean) {
    actor.act({ pose: 'idleBreath', time: t }, r);
    const stride = r ? 0 : Math.sin(t * 18);
    actor.rig.hipL.rotation.x = stride * 0.72;
    actor.rig.hipR.rotation.x = -stride * 0.72;
    actor.rig.shoulderL.rotation.x = -stride * 0.66;
    actor.rig.shoulderR.rotation.x = stride * 0.66;
    actor.root.position.y += 0.096 * Math.abs(stride);
    actor.rig.torso.rotation.x = 0.17;
  }
  let held = '';
  return {
    draw({ time, reducedMotion: r, paused }) {
      const frame = [time, r, gl.domElement.width, gl.domElement.height].join('/');
      if (paused && held === frame) return;
      held = frame;
      const pair = id === '001A' && trail && time >= 15;
      const reel = pair ? '001B' : id,
        t = pair ? time - 15 : time,
        m = r ? 0 : t;
      if (trail && pair && t >= 19.35) {
        trail();
        return;
      }
      const intro = reel === '001A',
        end = reel === '001C';
      hr.visible = intro || (end ? t >= 11.3 : t >= 14 && t < 18);
      outside.visible = !hr.visible;
      if (hr.visible) {
        office.setStage(0, Math.max(0, t - 7.55), r);
        office.keys.visible = intro && t < 3;
        const overhead = intro && t >= 3;
        office.tray.visible = !overhead && !end;
        office.name.visible = !overhead;
        janet.root.visible = !overhead;
        files.visible = seal.visible = end;
        ticker.visible = !intro && !end;
        mist.visible = intro && t < 1.4 && !r;
        mist.position.y = 0.56 - 3.12 * ease(t, 0, 1.33);
        office.printer.base.rotation.z = 0;
        office.printer.feed(0, r);
        paperwork?.(intro ? t : 0, r);
        if (intro) {
          janet.act(t < 3 ? 'type' : 'work', t, 0, r);
          if (t < 3) {
            const rise = r ? 1 : ease(t, 0, 1.49),
              hit = pulse(t, 1.54, 1.94, 2.29, 2.75);
            shot(-0.84, 0.69, 1, 9.61 - 4.38 * rise, 0.062, 0.027 + 0.146 * rise);
            office.printer.base.rotation.z = r ? 0 : 0.062 * Math.sin(56 * t) * pulse(t, 1, 1.35, 2.1, 2.23);
            office.printer.feed(0.36 * ease(t, 0.93, 1.42) + 0.64 * ease(t, 2.18, 2.49), r);
            if (hit)
              janet.left(-0.32 - 1.26 * hit, 0.31 + 0.62 * hit + 0.68 * pulse(t, 1.61, 1.99, 2, 2.14), 0.89);
          } else if (t < 7.55) shot(0, 0.06, 1.23, 2.35, 0, 1.569);
          else if (t < 8.7) shot(-2.54, 0.98, -1.72, 3.69, 0.33, 0.02);
          else {
            const zoom = r ? 0 : ease(t, 13.66, 15);
            shot(0.534 * zoom, 0.112 + 0.018 * zoom, 1.2 + 0.351 * zoom, 2.21 - 1.16 * zoom, 0, 1.569);
          }
        } else if (!end) {
          const u = t - 14;
          office.printer.feed(Math.min(16, u * 5.89), r);
          janet.act('sip', u, 0, r, {
            lift: 1 - ease(u, 0.44, 2.76),
            look: -pulse(u, 0.3, 0.9, 2.44, 3.1),
            raise: ease(u, 1.94, 3.16),
          });
          folds.forEach((f, i) => {
            const fall = ease(u, 0.36 + i * 0.084, 0.61 + i * 0.084);
            f.visible = fall > 0;
            f.position.set(
              i * 0.043,
              0.09 - 1.44 * fall + Math.max(0, i - 4) * 0.029,
              i < 4 ? 0.12 + i * 0.168 : 0.78 + (i % 2) * 0.112,
            );
            f.rotation.set(i < 4 ? 1.21 : (i % 2 ? 1 : -1) * 0.093, 0.16 * Math.sin(i), 0);
            if (i < 4) f.position.y = 0.036 - i * 0.378 * fall;
          });
          if (u < 2.89) shot(-0.85, 0.29, 1, 7.66, -0.22, 0.19);
          else shot(0, 1.1, 0.2, 3.79, 0, 0.035);
        } else {
          const lift = ease(t, 11.3, 12.02),
            drop = ease(t, 12.02, 12.26),
            slam = ease(t, 14.16, 14.69);
          janet.act('work', t, 0, r, { raise: 0.63 });
          files.position.set(-1.02 + 0.71 * lift, -0.44 + 1.14 * lift - 0.51 * drop, 0.1 + 0.997 * lift);
          files.rotation.z = -0.28 * (1 - drop);
          janet.left(files.position.x - 0.58, files.position.y + 0.14, files.position.z);
          const raise = ease(t, 13.27, 14.12);
          seal.position.set(
            0.64 - 0.64 * slam,
            0.026 + 0.65 * raise + 0.47 * slam,
            1.38 + (r ? 0.38 : 3.25) * slam,
          );
          seal.rotation.x = -1.57 * slam;
          seal.scale.setScalar(1.23 + slam * (r ? 2 : 0.44));
          janet.right(seal.position.x + 0.09, seal.position.y + 0.47 * (1 - slam), seal.position.z - 0.38 * slam);
          shot(0, 0.87, 0.64, 5.21, 0, 0.048);
        }
      } else if (end) {
        hill?.(t, r);
        chair.visible = false;
        const reveal = r ? Number(t >= 5.7) : ease(t, 5, 6.6),
          look = ease(t, 9.6, 10.85);
        sun.root.position.set(1.72 - 1.72 * reveal, 3.21 + 0.14 * Math.sin(m * 2), -0.52);
        sun.root.scale.setScalar(0.291);
        sun.act(t < 4 ? 'amused' : t < 10.83 ? 'curious' : 'nervous', t, r, {
          lookX: lerp(t < 6 ? -1 : 1, 0, look),
          lookY: look - 1,
          blink: pulse(t, 10.69, 10.84, 10.92, 11.01),
          coldShiver: 0,
          wave: 0,
        });
        walk.position.set(7.2 * ease(t, 7.45, 9.25), 0, 0);
        walk.rotation.y = 0.72 + 0.74 * ease(t, 5, 7.59);
        const jump = Math.max(0, (t - 1.46) * 0.43);
        if (t > 7.56) march(t - 7.56, r);
        else
          actor.act(
            { pose: 'jumpShort', time: jump },
            r,
            { pose: t < 5 ? 'thumbsUp' : 'reach', time: t },
            ease(t, 3.51, 4.13),
          );
        const air = pulse(t, 2.06, 2.59, 2.59, 3.12);
        if (!r) actor.root.position.y += air * 0.96;
        actor.rig.head.rotation.x -= 0.53 * (1 - ease(t, 7, 7.64));
        shadow.scale.setScalar(1 - 0.56 * air);
        if (t < 9) shot(0.17 + 1.76 * reveal, 1.68 + 1.19 * reveal, 0, 7.89 + 4.35 * reveal, 0, 0.035);
        else shot(0.08, 3.19, -0.5, 4.76 - 0.42 * (r ? 0 : look), 0, 0);
      } else if (garden) {
        garden.animate(m);
        garden.root.rotation.z = r ? 0 : 0.024 * Math.sin(t * 48) * pulse(t, 12.58, 12.72, 13.2, 13.38);
        const bootT = ease(t, 12.76, 13.34);
        packBoot.visible = !r && bootT > 0 && bootT < 1;
        packBoot.position.set(-1.7 + bootT * 1.1, 0.95 + Math.sin(bootT * Math.PI) * 0.72, -2.55 + bootT * 1.35);
        packBoot.rotation.set(bootT * 5, bootT * 3, bootT * 8);
        const dash = ease(t, 11.78, 12.66),
          out = ease(t, 13.32, 13.98);
        garden.door.rotation.y =
          -1.67 * (pulse(t, 11.77, 12.19, 12.53, 12.72) + pulse(t, 13.23, 13.51, 13.89, 14.2));
        chair.visible = t < 12.59;
        walk.visible = t >= 13.38;
        chair.position.set(-0.34 - 1.49 * dash, 0.141 * (1 - dash), -0.24 - 2.62 * dash);
        chair.rotation.y = -2.78 * dash;
        const wave = pulse(t, 4.36, 4.97, 6.89, 7.47);
        breakfast.act(
          { pose: 'sitDangle', time: t },
          r,
          {
            pose: t < 7 ? 'waveBig' : t < 9.81 ? 'offer' : t < 10.75 ? 'headTiltCurious' : 'realise',
            time: Math.max(0, t - (t < 7 ? 4.53 : 10.76)),
          },
          t < 7 ? wave : ease(t, 7, 7.66),
        );
        const b = breakfast.rig;
        b.head.rotation.x += -0.45 * pulse(t, 2.48, 3.35, 6.85, 7.65) + 0.32 * pulse(t, 7.06, 7.68, 9.68, 10.16);
        b.head.rotation.y = 0.69 * pulse(t, 2.35, 3.31, 6.98, 7.65);
        if (t < 11.7) {
          const dangle = 0.31 * Math.sin(m * 5);
          b.hipL.rotation.x = b.hipR.rotation.x = -1.55;
          b.kneeL.rotation.x = 1.38 + dangle;
          b.kneeR.rotation.x = 1.38 - dangle;
        }
        if (t < 7) {
          b.shoulderL.rotation.x = -1.14 - 0.4 * wave;
          b.elbowL.rotation.x = -0.78 - 1.06 * pulse(t, 1.36, 1.97, 2.28, 2.82);
        }
        const idea = pulse(t, 11.08, 11.24, 11.61, 11.8);
        b.shoulderL.rotation.z -= idea * 1.82;
        b.shoulderR.rotation.z += idea * 1.82;
        b.torso.rotation.x -= idea * 0.14;
        if (t > 11.78) {
          const stride = r ? 0 : 0.69 * Math.sin(20 * t);
          b.hipL.rotation.x = stride;
          b.hipR.rotation.x = -stride;
          b.shoulderL.rotation.x = -stride;
          b.shoulderR.rotation.x = stride;
        }
        garden.bread.visible = t < 1.26;
        bite.visible = t >= 1.26 && t < 5.23;
        bite.rotation.x = 1.12 + 0.57 * pulse(t, 1.36, 1.97, 2.28, 2.82);
        if (t >= 7.48 && t < 9.89) {
          b.shoulderL.rotation.x = b.shoulderR.rotation.x = -1.29;
          b.elbowL.rotation.x = b.elbowR.rotation.x = -0.82;
        }
        sketch.visible = t >= 7.48 && t < 9.89;
        if (sketch.visible) {
          chair.updateMatrixWorld(true);
          breakfast.grip.getWorldPosition(tmpV);
          chair.worldToLocal(tmpV);
          sketch.position.set(tmpV.x + 0.02, tmpV.y + 0.07, tmpV.z + 0.12);
        }
        march(t, r);
        actor.rig.pack.rotation.x = r ? 0 : 0.14 * Math.sin(18 * t);
        walk.rotation.y = 1.27 * out;
        walk.position.set(
          -1.83 + 0.71 * out + 2.61 * ease(t, 18, 19.45),
          0,
          -2.66 + 1.62 * out + 1.06 * ease(t, 18, 19.49),
        );
        sun.root.scale.setScalar(0.296 + 0.024 * wave);
        sun.root.position.set(1.74, 2.37 + 0.07 * Math.sin(m * 2), -0.33);
        sun.act(t < 4.63 ? 'affectionate' : 'amused', t, r, { wave, lookY: -1 });
        glow.intensity = 1.71 * wave;
        const rise = r ? 1 : ease(t, 0.29, 2.89);
        if (t < 5.48)
          shot(
            -0.34 + 0.82 * rise,
            0.76 + 0.72 * rise,
            0.71 - 0.71 * rise,
            1.66 + 4.94 * rise,
            -0.18 * rise,
            1.569 - 1.46 * rise,
          );
        else if (t < 7.24) shot(1.74, 2.37, -0.33, 4.51, 0, 0);
        else if (t < 9.87) shot(-0.14, 1.16, 0.11, 3.67, -0.09, 0.17);
        else if (t < 11.8) shot(-0.34, 1.22, -0.21, 4.33, 0.1, 0.063);
        else if (t < 14) shot(-1.71, 1.13, -1.93, 5.4, 0.23, 0.13);
        else shot(0.67, 1.19, -0.72, 7.35 + (r ? 0 : 6 * ease(t, 18, 19.69)), 0, 0.16);
      }
      gl.render(scene, camera);
    },
    dispose() {
      key.shadow.dispose();
      k.dispose();
      scene.clear();
    },
  };
}
