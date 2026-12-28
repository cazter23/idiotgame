import * as T from 'three';
import type { CinematicContext, CinematicSceneHandle } from '../../cinematics/types';
import { Kit, group, contact, teal, gold, ease, pulse, lerp } from './kit';
import { makeJanet, makeReceptionist, janetActs, receptionActs } from './staff';
import { makeAuditor, makeCourier, makeSun, auditActs, moods, marmotActs } from './visitors';
import { makeActor, poses } from './gary-poses';
import { officeSet } from './office-set';
import { blanket } from './props-story';

export function showcase(gl: T.WebGLRenderer, ctx: CinematicContext): CinematicSceneHandle {
  const k = new Kit(),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 16 / 9, 0.04, 60);
  const day = new T.Color(0xffe3bc),
    sky = new T.Color(0x508ac7);
  const mist = new T.FogExp2(0xffe1c0, 0.034);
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
  const office = officeSet(k),
    janet = makeJanet(k),
    reception = makeReceptionist(k),
    audit = makeAuditor(k),
    sun = makeSun(k),
    courier = makeCourier(k),
    gary = makeActor(k, ctx.skinId, ctx.pennant);
  const podium = group(scene),
    seat = group(podium);
  k.drum(podium, teal, 0, -0.259, 0, 3.94, 0.514);
  k.drum(podium, gold, 0, -0.067, 0, 3.955, 0.057);
  contact(podium, 0, 0, 0, 0.588, 0.457);
  k.box(seat, 0x955342, 0, 0.227, -0.328, 0.964, 0.455, 0.643);
  k.box(seat, gold, 0, 0.402, -0.328, 0.98, 0.028, 0.659);
  const cloths = (['folded', 'draped', 'offered'] as const).map((style) => blanket(k, style));
  const messenger = group(scene);
  messenger.add(courier.root);
  messenger.scale.setScalar(2.014);
  scene.add(office.root, janet.root, reception.root, audit.root, sun.root, gary.root, ...cloths);
  function shot(x: number, y: number, z: number, distance: number, yaw = 0, up = 0.12) {
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - up, yaw).add(new T.Vector3(x, y, z));
    camera.lookAt(x, y, z);
  }
  let lastFrame = '',
    lastSize = 0;
  return {
    draw({ time, chapter: i, chapterDef, reducedMotion: reduced, paused }) {
      // The player also polls while paused. Keep a paused frame until seek or resize.
      const frame = time + ':' + reduced,
        size = gl.domElement.width * gl.domElement.height;
      if (paused && lastFrame === frame && lastSize === size) return;
      lastFrame = frame;
      lastSize = size;
      const t = Math.min(time - chapterDef.start, chapterDef.end - chapterDef.start - 0.00001),
        m = reduced ? 0 : t,
        beat = Math.floor(t / 2),
        local = t % 2;
      scene.background = i === 4 ? sky : day;
      scene.fog = i === 4 ? null : mist;
      office.plaques.visible = i >= 10;
      office.stationery.visible = i !== 0;
      office.phone.visible = i !== 0;
      office.desk.visible = i < 2 || i >= 10;
      office.room.visible = i !== 4;
      janet.root.visible = office.desk.visible;
      reception.root.visible = i === 2;
      audit.root.visible = i === 3;
      sun.root.visible = i === 4;
      messenger.visible = i === 5;
      gary.root.visible = i >= 6 && i <= 8;
      podium.visible = i >= 5 && i <= 9;
      seat.visible = false;
      cloths.forEach((c) => (c.visible = false));
      const stage = i === 10 ? Math.min(5, Math.floor(t / 3)) : i === 1 ? Math.floor(t / 6) : 0;
      office.setStage(i === 10 ? stage : 0, i === 10 ? t % 3 : t, reduced);
      office.keys.visible = false;
      office.assignment.visible = false;
      office.assignment.rotation.z = 0;
      office.printer.feed(0, reduced);
      audit.root.position.set(0, -0.28, 0);
      audit.root.scale.setScalar(1);
      janet.act('work', m, stage, reduced);
      if (i === 0) {
        const look = -pulse(t, 2.77, 3.02, 7.03, 7.37) + pulse(t, 7.21, 7.57, 9.54, 10.41);
        const enter = ease(t, 6.68, 7.87);
        janet.act('sip', t, 0, reduced, { lift: pulse(t, 0.19, 1.53, 4.11, 6.77), look, raise: ease(t, 10.51, 11.27) });
        office.printer.feed(Math.min(16, Math.max(0, (t - 2.19) * (reduced ? 1.61 : 2.48))), reduced);
        audit.root.visible = t >= 6.68 && t < 9.72;
        audit.root.position.set(lerp(5, 2.229, reduced ? 1 : enter), 0, -0.381);
        audit.root.scale.setScalar(1.136);
        audit.act('deliver', Math.max(0, t - 7.91), reduced);
        if (t < 2.37) shot(0, 0.843, 0.26, 5.39 - 0.148 * m, 0.145, 0.16);
        else if (t < 4.15) shot(-2.11, 1.093, 1.09, 3.47, 0.24, 0.15);
        else if (t < 6.68) shot(-0.699, 0.934, 0.408, 5.124, -0.244, 0.18);
        else if (t < 9.72) shot(1.037, 0.912, 0.41, 5.807, 0.215, 0.247);
        else shot(0, 1.129, 0.27, 3.754 - 0.14 * Math.min(2, Math.max(0, m - 9.72)), 0, 0.04);
      } else if (i === 1) {
        const a = janetActs[beat];
        janet.act(a, local, stage, reduced);
        office.keys.visible = a === 'type';
        office.assignment.visible = a === 'work';
        shot(0, 0.908, 0.46, 5.143, 0.214, 0.162);
      } else if (i === 2) {
        reception.act(receptionActs[beat], local, reduced);
        shot(0, 0.636, 0.48, 5.839, -0.275, 0.157);
      } else if (i === 3) {
        audit.act(auditActs[beat], local, reduced);
        shot(0, 0.533, 0.29, 7.537, -0.158, 0.116);
      } else if (i === 4) {
        sun.act(moods[beat], local, reduced, {
          extendHugRay: beat === 8 ? ease(local, 0, 0.976) : 0,
          hug: beat === 8 ? ease(local, 0.894, 1.544) : 0,
        });
        shot(beat === 8 ? -0.448 : 0, 0, 0, 12.314, 0, 0);
      } else if (i === 5) {
        courier.act(marmotActs[beat], local, reduced);
        shot(0, 0.824, 0, 3.712, 0, 0.109);
      } else if (i <= 8) {
        const n = (i === 6 ? 0 : i === 7 ? 8 : 14) + beat;
        const blend = ease(local, 1.621, 2);
        gary.act({ pose: poses[n], time: local }, reduced, { pose: poses[(n + 1) % poses.length], time: 0 }, blend);
        seat.visible = poses[n] === 'sitDangle';
        shot(0, 1.076, 0.029, 5.014, poses[n] === 'lookPlayer' ? 0 : -0.227, 0.084);
      } else if (i === 9) {
        const n = Math.min(2, Math.floor(t / 3)),
          c = cloths[n];
        c.visible = true;
        c.position.y = 0.564;
        c.rotation.y = 0.33 * Math.sin(m);
        shot(0, 0.553, 0, 2.153, 0, 0.041);
      } else if (i === 10) {
        office.keys.visible = true;
        office.assignment.visible = stage === 0;
        janet.act(stage > 3 ? 'sigh' : 'type', t % 3, stage, reduced);
        shot(0, 0.953, 0.18, 10.904, -0.158, 0.174);
      } else {
        office.assignment.visible = true;
        const angle = Math.floor(t / 4);
        office.assignment.rotation.z = angle === 0 ? Math.PI : 0;
        if (angle === 0) shot(-0.06, 0.061, 1.389, 2.856, -2.411, 0.75);
        else if (angle === 1) shot(0, 0, 1.328, 6.662, 0, 1.569);
        else if (angle === 2) {
          office.printer.feed((t - 8) * 2, reduced);
          shot(-2.124, 0.838, 1, 3.92, 0.46, 0.382);
        } else {
          audit.root.visible = true;
          audit.root.position.set(2, 0, -0.583);
          audit.act('paperwork', m, reduced);
          shot(1.107, 1.198, 0, 6.325, -0.429, -0.088);
        }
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
