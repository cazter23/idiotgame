import * as T from 'three';
import { makeGary } from '../gary-model';
import type { GarySkinId } from '../../sim/citations';
import { Kit, group, ease, pulse, ink } from './kit';
import { blanket } from './props-story';

export const poses = [
  'idleBreath',
  'headTiltCurious',
  'think',
  'realise',
  'waveBig',
  'hesitate',
  'lookBehind',
  'lookPlayer',
  'reach',
  'offer',
  'offerBlanket',
  'apologise',
  'embarrassed',
  'listenWind',
  'sitDangle',
  'appreciate',
  'hugGentle',
  'jumpShort',
  'thumbsUp',
  'knockDoor',
  'stepOverRope',
  'holdSled',
] as const;
export type GaryAct = (typeof poses)[number];
export interface Performance {
  pose: GaryAct;
  time: number;
  intensity?: number;
}

// Blend channels before applying them to the skeleton. Joint angles are local
// radians and both clips can run their own clocks during a dissolve.
export function makeActor(k: Kit, skin: GarySkinId, pennant?: number, singed = false) {
  const rig = makeGary(skin, pennant),
    r = rig;
  const smile = k.ring(r.head, ink, 0.01, 0.127, 0.246, 0.062, 0.011, Math.PI);
  smile.rotation.set(0.42, 0, Math.PI);
  const grip = group(r.torso),
    fleece = blanket(k, 'offered', singed);
  grip.add(fleece);
  fleece.position.set(0, -0.147, 0.046);
  fleece.scale.setScalar(0.817);
  const palms = [r.elbowL, r.elbowR].map((e) => group(e, 0, -0.24, 0));
  const point = new T.Vector3();
  function act(clip: Performance, reduced = false, next?: Performance, mix = 0) {
    let tilt = 0,
      yaw = 0,
      pitch = 0,
      turn = 0,
      lean = 0,
      gaze = 0,
      lift = 0,
      joy = 0,
      gasp = 0,
      close = 0,
      hat = 0,
      sit = 0,
      dangle = 0,
      bend = 0,
      step = 0,
      blanketWeight = 0,
      thumb = 0,
      shrug = 0,
      curl = 0,
      time = 0;
    let l = 0,
      b = 0,
      ls = -0.16,
      rs = 0.16,
      le = -0.23,
      re = -0.23;
    function apply({ pose, time: t, intensity = 1 }: Performance, weight: number) {
      const w = weight * intensity,
        m = reduced ? 0 : t,
        beat = ease(t, 0, 0.36),
        pop = reduced ? 0 : pulse(t, 0.12, 0.33, 0.36, 0.62);
      time += weight * m;
      const a = (name: GaryAct) => (pose === name ? w : 0);
      const realise = a('realise'),
        snap = ease(t, 0.35, 0.46),
        wave = a('waveBig'),
        offer = a('offer') + a('offerBlanket') + a('holdSled'),
        hug = a('hugGentle'),
        jump = a('jumpShort'),
        think = a('think'),
        wind = a('listenWind'),
        shy = a('embarrassed'),
        behind = a('lookBehind'),
        sorry = a('apologise'),
        knock = a('knockDoor'),
        reach = a('reach'),
        nerves = a('hesitate'),
        up = a('thumbsUp'),
        thanks = a('appreciate');
      const extend = offer + sorry * (1 - ease(t, 0.18, 1.26));
      tilt +=
        0.22 * (a('headTiltCurious') + realise * (1 - snap)) -
        0.19 * think +
        0.15 * wind +
        0.23 * shy +
        0.16 * hug -
        0.138 * wave -
        0.14 * thanks;
      pitch +=
        -0.23 * (realise * snap + think) +
        0.23 * (shy + sorry + hug) +
        0.19 * thanks * pulse(t, 0.18, 0.67, 0.77, 1.51);
      turn += behind * 0.979 + 0.52 * (reach + knock) + 0.18 * a('lookPlayer');
      yaw += behind * 1.21 - 0.38 * wind - 0.18 * a('lookPlayer') - 0.439 * shy + 0.221 * nerves * Math.sin(m * 5);
      gaze += think * 0.013 + behind * 0.021 - 0.016 * shy + 0.012 * nerves * Math.sin(m * 6);
      lean += 0.19 * extend * ease(t, 0.21, 0.66) + 0.163 * (reach + hug + sorry) - 0.123 * (wind + nerves);
      shrug += 0.044 * (nerves + shy) - 0.032 * (sorry + wind);
      hat += wind * (0.029 + 0.018 * Math.sin(m * 6)) + 0.026 * realise * pulse(m, 0.412, 0.53, 0.56, 0.856);
      joy += wave + offer + hug + up + jump + thanks;
      gasp += realise * snap * (1 + 0.39 * pulse(m, 0.36, 0.45, 0.49, 0.705)) + nerves * 0.37;
      close += hug + thanks * pulse(t, 0.28, 0.526, 0.991, 1.35);
      const knockBeat = knock * (reduced ? 0.5 : Math.pow(Math.max(0, Math.sin(t * 11)), 2));
      l -=
        extend * 1.127 +
        think * 1.16 +
        up * 1.184 +
        hug * 1.309 +
        reach * 1.451 +
        knock * 0.843 +
        knockBeat * 0.521 +
        shy * 1.85 +
        wave * 0.53 +
        jump * (0.318 + 1.156 * pulse(t, 0.155, 0.352, 0.582, 0.86));
      b -=
        extend * 1.127 +
        hug * 1.309 +
        wave * 0.498 +
        wind * 1.026 +
        nerves * 0.617 +
        jump * (0.318 + 1.156 * pulse(t, 0.155, 0.352, 0.582, 0.86));
      ls += 0.129 * extend + 0.236 * think - 0.619 * shy - 0.696 * jump - 0.139 * wind;
      rs -= 0.129 * extend - wave * (2.18 + 0.37 * Math.sin(m * 10) + 0.21 * pop) - 0.674 * jump - 0.579 * wind;
      le -= 0.379 * extend + think * 1.99 + up * 0.49 + knock * 1.046 - knockBeat * 1.01 + hug * 0.591 + shy * 1.228;
      re -=
        0.379 * extend + wave * (0.49 + 0.28 * Math.sin(m * 10 - 0.7)) + wind * 1.769 + hug * 0.591 + nerves * 1.376;
      curl += hug * 0.76 + think * 0.52;
      thumb += up;
      blanketWeight += a('offerBlanket');
      sit += a('sitDangle');
      dangle += a('sitDangle') * 0.407 * Math.sin(m * 4);
      bend += jump * (pulse(t, 0, 0.167, 0.19, 0.287) + 0.84 * pulse(t, 0.63, 0.738, 0.769, 1.083));
      const flight = T.MathUtils.clamp((t - 0.257) / 0.459, 0, 1);
      lift += jump * 4 * flight * (1 - flight) * (reduced ? 0.106 : 0.382);
      step += a('stepOverRope') * pulse(t, 0, 0.45, 0.774, 1.21);
      if (pose === 'idleBreath') tilt += w * 0.034 * Math.sin(m * 2);
      if (pose === 'waveBig') rs -= w * 0.74 * (1 - beat);
    }
    apply(clip, next ? 1 - mix : 1);
    if (next) apply(next, mix);
    r.body.rotation.y = turn;
    r.root.position.y = 0.43 + lift - 0.117 * bend;
    r.torso.rotation.x = lean + 0.036 * Math.sin(time * 3) + bend * 0.246;
    r.head.rotation.set(pitch, yaw, tilt);
    r.hat.position.y = 0.23 + hat;
    r.hat.rotation.z = -tilt * 0.21 + 0.021 * Math.sin(time * 4);
    r.mouth.scale.y = 0.45 + 0.71 * gasp;
    smile.visible = joy > 0.51;
    r.mouth.visible = !smile.visible;
    r.teeth.visible = gasp > 0.56;
    const eyes = 1 - 0.91 * Math.max(close, time % 3.1 > 3 && gasp < 0.4 ? 1 : 0);
    r.eyeL.scale.y = r.eyeR.scale.y = eyes;
    r.pupilL.scale.set(1 + gasp * 0.34, eyes * (1 + gasp * 0.34), 1);
    r.pupilR.scale.copy(r.pupilL.scale);
    r.pupilL.position.x = -0.088 + gaze;
    r.pupilR.position.x = 0.095 + gaze;
    r.browL.rotation.z = tilt + 0.15 * gasp;
    r.browR.rotation.z = -0.177 * gasp;
    r.shoulderL.position.y = r.shoulderR.position.y = 0.32 + shrug;
    r.shoulderL.rotation.set(l, 0, ls, 'ZXY');
    r.shoulderR.rotation.set(b, 0, rs, 'ZXY');
    r.elbowL.rotation.set(le, 0, curl);
    r.elbowR.rotation.set(re, 0, -curl);
    r.thumbL.position.z = 0.06 + 0.047 * thumb;
    r.thumbL.scale.z = 1 + 1.6 * thumb;
    r.hipL.rotation.x = -1.57 * sit - 0.621 * bend - 1.204 * step;
    r.hipR.rotation.x = -1.57 * sit - 0.621 * bend;
    r.kneeL.rotation.x = 1.32 * sit + dangle + 1.283 * bend + 0.763 * step;
    r.kneeR.rotation.x = 1.32 * sit - dangle + 1.283 * bend;
    r.skinExtras?.update(time, 0, reduced);
    grip.position.set(0, 0, 0);
    for (const palm of palms) grip.position.addScaledVector(r.torso.worldToLocal(palm.getWorldPosition(point)), 0.5);
    fleece.visible = blanketWeight > 0.01;
    fleece.scale.setScalar(0.817 * Math.min(1, blanketWeight * 3));
  }
  return { root: r.root, rig, grip, palms, smile, act };
}
