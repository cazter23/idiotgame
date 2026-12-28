import * as T from 'three';
import type { CinematicContext, CinematicSceneHandle } from '../../cinematics/types';
import { Kit, group, ease, pulse, contact } from './kit';
import { makeActor } from './gary-poses';
import { makeSun } from './visitors';
import { porch as cottage } from '../audacity/porch';
import { sky, vista, porch } from '../ending-sets';

export function stitch(k: Kit, p: T.Object3D) {
  const star = group(p);
  for (const s of [1, -1]) k.oval(star, 0xffed6a, 0, 0, 0, 0.045, 0.21, 0.04).rotation.z = s * 0.78;
  k.oval(star, 0xfffaf1, 0, 0, 0.012, 0.061);
  return star;
}

// Share the last pose, lighting and lens across the reel boundary. The score
// starts on the second reel, even when Gary is already sitting on the step.
export function porchFilm(gl: T.WebGLRenderer, ctx: CinematicContext, epilogue = false): CinematicSceneHandle {
  const k = new Kit(),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(31, 16 / 9, 0.04, 80);
  const dusk = sky(false);
  scene.background = dusk;
  const key = new T.DirectionalLight(0xffe4b9, 1.82),
    rim = new T.DirectionalLight(0xffab54, 2.65);
  key.position.set(-4, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, far: 20 });
  key.shadow.camera.updateProjectionMatrix();
  rim.position.set(4, 3, -6);
  scene.add(key, rim, new T.HemisphereLight(0xfff3ea, 0xffab9a, 1.68));
  vista(k, group(scene));
  porch(k, group(scene));
  const house = group(scene, 1.55, 0, -0.32);
  house.scale.setScalar(0.55);
  house.rotation.y = -0.16;
  cottage(k.studio(house), -119, 0);
  const g = makeActor(k, ctx.skinId, ctx.pennant, true),
    r = g.rig,
    s = makeSun(k);
  scene.add(g.root, s.root);
  s.root.scale.setScalar(0.43);
  const shade = contact(scene, 0, 0, 0, 0.49, 0.29);
  const spark = stitch(k, scene),
    ash = Array.from({ length: 16 }, (_, i) =>
      k.oval(scene, [0xffebbb, 0xfcb766, 0xcf9075][i % 3], 0, 0, 0, 0.16),
    );
  const dust = Array.from({ length: 29 }, () => k.oval(scene, 0xffde80, 0, 0, 0, 0.022));
  const target = new T.Vector3(),
    direction = s.tip.position.clone().normalize();
  return {
    draw({ time, reducedMotion: low }) {
      const t = epilogue ? 18 + time : time,
        m = low ? 0 : t;
      const start = epilogue && !ctx.fromPorch,
        arms = pulse(t, 0, 1.46, 4.78, 6.67),
        step = ease(t, 6, 7.64),
        fetch = pulse(t, 8.86, 9.47, 9.57, 10.23),
        offer = pulse(t, 9.57, 10.45, 11.84, 11.85),
        hold = pulse(t, 9.57, 10.45, 12.68, 13.38);
      const hug = pulse(t, 15.21, 16.14, 16.91, 17.95),
        sit = start ? ease(time, 1, 2.65) : ease(t, 16.93, 18);
      const shy = pulse(t, 4.45, 6.25, 8.95, 9.41);
      if (sit)
        g.act({ pose: start ? 'idleBreath' : 'hugGentle', time: t }, low, { pose: 'sitDangle', time: m }, sit);
      else if (t >= 4.45 && t < 8.87)
        g.act({ pose: 'offer', time: t }, low, { pose: 'apologise', time: 1.26, intensity: shy }, 1 - arms);
      else if (t >= 9.57 && t < 11.85)
        g.act({ pose: 'lookBehind', time: t }, low, { pose: 'offerBlanket', time: 1.25 }, offer);
      else
        g.act(
          { pose: 'idleBreath', time: t },
          low,
          { pose: hug ? 'hugGentle' : fetch ? 'lookBehind' : 'offer', time: 1.25 },
          hug || fetch || arms || hold,
        );
      const x = -1.23 + 0.39 * ease(t, 0, 1.54) - 0.23 * step + 0.23 * hug;
      g.root.position.x = x;
      g.root.position.y -= 0.4 * sit;
      g.root.position.z = 0.18 * sit;
      shade.position.x = x;
      r.body.rotation.y = 0.91 - 0.46 * hold - 0.82 * sit;
      r.shoulderL.rotation.z -= arms * 0.92;
      r.shoulderR.rotation.z += arms * 0.92;
      r.shoulderR.rotation.x += fetch * 1.48;
      // Pull the bundle past his hip before turning the embroidery towards the Sun.
      if (offer) {
        g.grip.position.x += 0.32 * (1 - offer);
        g.grip.position.z -= 0.25 * (1 - offer);
      }
      const shuffle = low ? 0 : Math.sin(Math.PI * step) - Math.sin(Math.PI * ease(t, 0, 1.54));
      r.hipL.rotation.x += 0.4 * shuffle;
      r.hipR.rotation.x -= 0.4 * shuffle;
      r.head.rotation.y += -0.39 + 0.36 * hold + 0.32 * sit;
      r.head.rotation.x += -0.27 + 0.47 * pulse(t, 9.47, 11.31, 12.37, 13.79) + 0.31 * sit + 0.24 * hug;
      r.head.rotation.z += 0.225 * pulse(t, 4.42, 5.44, 6.08, 7.4) - 0.16 * hug;
      g.smile.visible = t < 4.9 || t > 14.51;
      r.mouth.visible = !g.smile.visible;
      if (start) r.shoulderR.rotation.z += 2.22 * pulse(time, 0, 0.45, 0.79, 1.3);
      const alarm = pulse(t, 0.65, 2.9, 5.6, 9),
        reach = pulse(t, 10.7, 11.86, 11.9, 12.2) + pulse(t, 14.04, 15.56, 16.86, 17.98);
      s.root.position.set(
        1.09 + 0.24 * alarm - 0.18 * hug,
        1.32 + 0.034 * Math.sin(m * 2) + 0.17 * alarm - 0.19 * hug,
        -0.52,
      );
      s.act(
        t < 6.8
          ? 'nervous'
          : t < 11.85
            ? 'concerned'
            : t < 12.54
              ? 'curious'
              : t < 14.7
                ? 'embarrassed'
                : t < 16
                  ? 'affectionate'
                  : 'relieved',
        t,
        low,
        {
          rayRetract: alarm * 0.96 + 0.14 * (1 - sit),
          shield: alarm,
          coldShiver: alarm * 0.61,
          lookX: -0.91,
          lookY: -0.8 + 0.61 * ease(t, 13, 14),
          hug,
          extendHugRay: reach,
        },
      );
      // Pin the soft end to the animated palm midpoint, including the squeeze.
      if (reach) {
        g.grip.getWorldPosition(target);
        s.root.worldToLocal(target).sub(s.ray.position);
        s.ray.scale.setScalar((reach * target.length()) / s.tip.position.length());
        s.ray.quaternion.setFromUnitVectors(direction, target.normalize());
      }
      const pop = ease(t, 11.85, 12.59);
      ash.forEach((a, i) => {
        a.visible = pop > 0 && pop < 1;
        a.position.set(
          -0.81 + Math.sin(i * 2.4) * pop * 0.51,
          0.75 + pop * (0.33 + (i % 5) * 0.12),
          0.47 + Math.cos(i) * pop * 0.28,
        );
        a.scale.setScalar((low ? 0.09 : 0.27) * (1 - pop) * Math.sin(Math.PI * pop));
      });
      spark.visible = t >= 11.85;
      spark.position.set(
        -0.77 + 0.72 * pop + 0.094 * Math.sin(m * 3),
        0.81 + 0.32 * pop - 0.83 * ease(t, 13.2, 18) + 0.06 * Math.sin(m * 2),
        0.39,
      );
      spark.rotation.z = m * 1.6;
      dust.forEach((d, i) => d.position.set(((i * 2.13) % 9) - 4.5, (i * 0.73 + 0.082 * m) % 4, -1.1 - (i % 4)));
      const close = low ? 0 : pulse(t, 1.25, 4.6, 8.72, 9.88),
        wide = low ? 1 : ease(t, 16.39, 20.7),
        detail = low ? 0 : pulse(t, 9.7, 11.37, 13, 14.37);
      const focus = -0.09 - 0.69 * close - 0.18 * detail;
      cam.position.set(
        focus - 0.44 * close + 0.53 * wide,
        1.59 + 0.29 * wide,
        5.71 - 1.94 * close - 1.15 * detail + 2 * wide + (low ? 0 : 3.6 * (1 - ease(t, 0, 2))),
      );
      cam.lookAt(focus, 1.12 - 0.36 * wide + 0.53 * (low ? 0 : 1 - ease(t, 0, 2)) - 0.12 * detail, 0);
      gl.render(scene, cam);
    },
    dispose() {
      key.shadow.dispose();
      dusk.dispose();
      k.dispose();
      scene.clear();
    },
  };
}
