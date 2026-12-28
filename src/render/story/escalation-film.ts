import * as T from 'three';
import type { CinematicContext, CinematicSceneHandle } from '../../cinematics/types';
import type { EscalationEpisode } from '../../cinematics/escalation';
import { Kit, group, ease, lerp } from './kit';
import { makeActor } from './gary-poses';
import { buildSizzleIntro, buildSizzleOutro, type ShotFn } from './sizzle-film';
import { buildMirageIntro, buildMirageOutro } from './mirage-film';

export function escalationFilm(
  gl: T.WebGLRenderer,
  ctx: CinematicContext,
  id: EscalationEpisode,
): CinematicSceneHandle {
  const k = new Kit(),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 16 / 9, 0.03, 120);

  const isSizzle = id.startsWith('004');
  const key = new T.DirectionalLight(isSizzle ? 0xffdfb8 : 0xffe4b8, 2.2),
    rim = new T.DirectionalLight(isSizzle ? 0xff7a3c : 0xffc66e, 2.45);
  key.position.set(-4, 7.5, 5.5);
  rim.position.set(3.5, 4.5, -5.5);
  key.castShadow = true;
  key.shadow.normalBias = 0.014;
  key.shadow.bias = -0.0004;
  key.shadow.mapSize.set(1024, 1024);
  const fill = new T.HemisphereLight(0xfff6ea, isSizzle ? 0xa3483c : 0x996b4e, 1.62);
  scene.add(key, rim, fill);

  const sky = new T.Color(),
    fog = new T.FogExp2(0xffe0be, 0.032),
    cA = new T.Color(),
    cB = new T.Color();
  scene.background = sky;
  scene.fog = fog;
  const blend = (target: T.Color, a: number, b: number, u: number) => target.lerpColors(cA.setHex(a), cB.setHex(b), u);

  const outside = group(scene),
    hr = group(scene);

  const shot: ShotFn = (x, y, z, d, yaw = 0, up = 0.12) => {
    camera.position.setFromSphericalCoords(d, Math.PI / 2 - up, yaw).add(new T.Vector3(x, y, z));
    camera.lookAt(x, y, z);
  };

  const actor = makeActor(k, ctx.skinId, ctx.pennant);
  outside.add(actor.root);

  const film =
    id === '004A'
      ? buildSizzleIntro(k, outside, hr, actor, shot)
      : id === '004B'
        ? buildSizzleOutro(k, outside, hr, actor, shot)
        : id === '005A'
          ? buildMirageIntro(k, outside, hr, actor, shot)
          : buildMirageOutro(k, outside, hr, actor, shot);

  let held = '';
  return {
    draw({ time: t, reducedMotion: r, paused }) {
      const frame = [t, r, gl.domElement.width, gl.domElement.height].join();
      if (paused && held === frame) return;
      held = frame;

      const out = film.isOutside(t);
      outside.visible = out;
      hr.visible = !out;

      if (out) {
        if (id === '004A') {
          const rev = ease(t, 2.5, 3.8);
          blend(sky, 0x62d0e6, 0xd96b43, rev);
          blend(fog.color, 0xdff8f5, 0xf08c54, rev);
          fog.density = lerp(0.015, 0.034, rev);
          key.color.setHex(0xffdfc2);
          key.intensity = 2.2;
          rim.color.setHex(0xff6b24);
          rim.intensity = lerp(1.4, 2.8, rev);
        } else if (id === '004B') {
          sky.setHex(0x6b2f48);
          fog.color.setHex(0xd46745);
          fog.density = 0.036;
          key.color.setHex(0xffd2a8);
          key.intensity = 2.2;
          rim.color.setHex(0xff7728);
          rim.intensity = 2.9;
        } else if (id === '005A') {
          const mural = ease(t, 4.9, 5.4);
          blend(sky, 0xf5be6c, 0xc98a52, mural);
          blend(fog.color, 0xffe2a8, 0xe5b175, mural);
          fog.density = lerp(0.026, 0.02, mural);
          key.color.setHex(0xffe9c2);
          key.intensity = 2.2;
          rim.color.setHex(0xffc966);
          rim.intensity = 2.4;
        } else {
          // 005B: Dramatic twilight celestial indigo -> soft cloudtop office blue-cream
          if (t < 9) {
            const soar = ease(t, 4.2, 8.8);
            blend(sky, 0x2a2352, 0x3b356e, soar);
            blend(fog.color, 0x8f5b69, 0xc28a6c, soar);
            fog.density = 0.018;
            key.color.setHex(0xffdf99);
            key.intensity = 2.2;
            rim.color.setHex(0xffc34d);
            rim.intensity = 2.85;
          } else {
            // Mundane flat daylight cloudtop landing for maximum comic contrast!
            sky.setHex(0xdbe8f5);
            fog.color.setHex(0xeef4fa);
            fog.density = 0.016;
            key.color.setHex(0xfff9ee);
            key.intensity = 2.15;
            rim.color.setHex(0xd4e2f0);
            rim.intensity = 1.2;
          }
        }
      } else {
        if (id === '005A') {
          // Dim forgotten Heaven HR control corner
          sky.setHex(0x282033);
          fog.color.setHex(0x31263c);
          fog.density = 0.026;
          key.color.setHex(0xd9c2a8);
          key.intensity = 1.45;
          rim.color.setHex(0xff7d47);
          rim.intensity = 1.4;
        } else if (id === '005B') {
          const quiet = ease(t, 20.9, 22.5);
          const ring = ease(t, 32.3, 33.4);
          blend(sky, 0x5c2e38, 0x3a2a38, quiet);
          blend(fog.color, 0x783838, 0x4d3436, quiet);
          blend(key.color, 0xffcfc4, 0xffd79e, quiet);
          blend(rim.color, 0xff5438, 0xffb85c, quiet);
          key.intensity = lerp(1.75, 1.35, quiet);
          rim.intensity = lerp(1.5, 1.85, quiet);
          if (ring > 0) {
            // Deepen seamlessly into Mt. Audacity PromotionCeremony midnight-gold backdrop!
            sky.lerp(cB.setHex(0x111734), ring);
            fog.color.lerp(cB.setHex(0x141b3d), ring);
            key.color.lerp(cB.setHex(0xffe6a6), ring);
            rim.color.lerp(cB.setHex(0xffc94d), ring);
            key.intensity = lerp(key.intensity, 1.9, ring);
            rim.intensity = lerp(rim.intensity, 2.2, ring);
          }
          fog.density = lerp(0.016, 0.015, ring);
        } else {
          // 004A / 004B Heaven HR office
          sky.setHex(0xffe4c4);
          fog.color.setHex(0xffe4c4);
          fog.density = 0.018;
          key.color.setHex(0xffedd7);
          key.intensity = 2.1;
          rim.color.setHex(0xffc982);
          rim.intensity = 1.8;
        }
      }

      film.draw(t, r);
      gl.render(scene, camera);
    },
    dispose() {
      key.shadow.dispose();
      k.dispose();
      scene.clear();
    },
  };
}
