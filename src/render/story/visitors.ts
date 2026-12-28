import * as T from 'three';
import { buildAuditorBody, buildNervousSunHero } from '../audacity/cast';
import { makeMarmot } from '../models/creatures';
import { Kit, group, ink, cream, teal, gold, ease, pulse } from './kit';
import { badge, envelope, file, rubberStamp, portrait } from './props-story';
import { label, rect, navy, ivory } from '../audacity/studio';

export const auditActs = [
  'paperwork',
  'straighten',
  'newspaper',
  'disbelief',
  'binoculars',
  'inspect',
  'point',
  'stamp',
  'deliver',
] as const;
export function makeAuditor(k: Kit, plate = 'UNDER REVIEW') {
  const root = new T.Group();
  const studio = k.studio(root),
    { head } = buildAuditorBody(studio, false);
  studio.flush();
  k.oval(head, 0xde855e, 0, -0.203, 0.866, 0.23, 0.164, 0.172);
  const mouth = k.oval(head, ink, 0, -0.401, 0.778, 0.327, 0.051, 0.064);
  const news = group(root);
  k.box(news, cream, 0, 0, 0, 2.01, 1.303, 0.041);
  k.print(news, 'news', 0, 0, 0.026, 2, 1.29, (c) => {
    rect(c, ivory, 0, 0, 100, 100);
    label(c, 'HEAVEN CHRONICLE', 50, 12, 8, navy);
    rect(c, navy, 4, 21, 92, 1);
    label(c, 'HE LIVED.', 50, 33, 14, navy);
    c.save();
    c.translate(32, 44);
    c.scale(0.36, 0.51);
    portrait(c);
    c.restore();
    for (let i = 0; i < 11; i++) for (const x of [4, 69]) rect(c, '#887466', x, 47 + i * 4, 26 - (i % 3) * 2, 2);
  });
  const specs = group(root),
    lens = group(root),
    stamp = rubberStamp(k, plate);
  k.ring(lens, gold, 0, 0, 0, 0.398, 0.057);
  k.drum(lens, ink, 0, -0.64, 0, 0.114, 0.498);
  k.ring(lens, cream, 0, 0, 0.042, 0.332, 0.017, 1.2).rotation.z = 1.345;
  const folder = file(k, 'Evidence', 'REVIEW');
  folder.scale.setScalar(1.33);
  root.add(folder, stamp);
  stamp.scale.setScalar(1.43);
  k.wire(head, gold, 0.033, [-0.076, -0.092, 0.86], [0, -0.043, 0.871], [0.076, -0.092, 0.86]);
  const sides = [-1, 1].map((s) => {
    const x = 0.313 * s;
    k.oval(head, cream, x, -0.096, 0.782, 0.575, 0.43, 0.125);
    const pupil = k.oval(head, ink, x, -0.086, 0.86, 0.177, 0.268, 0.061);
    k.ring(head, gold, x, -0.096, 0.85, 0.286, 0.039).scale.y = 0.78;
    const brow = k.oval(head, ink, x, 0.168, 0.864, 0.534, 0.115, 0.084);
    k.drum(specs, ink, x, 0, 0, 0.614, 0.619).rotation.x = 1.57;
    k.drum(specs, gold, x, 0, 0.278, 0.642, 0.088).rotation.x = 1.57;
    k.oval(specs, teal, x, 0, 0.337, 0.515, 0.515, 0.083);
    k.oval(specs, cream, x - 0.103, 0.103, 0.371, 0.116);
    const glove = group(root);
    k.oval(glove, cream, 0, 0, 0, 0.349, 0.391, 0.321);
    k.oval(glove, cream, -s * 0.129, 0.069, 0.086, 0.164, 0.206, 0.156);
    const finger = k.oval(glove, cream, -0.273, 0.091, 0.031, 0.639, 0.145, 0.148);
    return { s, brow, pupil, glove, finger };
  });
  function act(action: (typeof auditActs)[number], t: number, reduced = false) {
    const down = action === 'newspaper' ? ease(t, 0.55, 1.58) : 0;
    const shock = action === 'disbelief' ? ease(t, 0.28, 0.4) : down;
    const tap = action === 'straighten' ? pulse(t, 0.03, 0.29, 0.31, 0.41) + pulse(t, 0.52, 0.72, 0.74, 0.82) : 0;
    const place = action === 'deliver' ? ease(t, 0.37, 0.93) : 0;
    head.rotation.set(0.17 * (1 - shock - place), -0.289 * place, 0.139 * shock);
    const inspect = action === 'inspect' ? ease(t, 0.12, 0.69) : 0;
    const raised = action === 'binoculars' ? ease(t, 0.13, 0.54) : 0;
    mouth.scale.y = 0.051 + shock * 0.074;
    specs.visible = action === 'binoculars';
    specs.position.set(0, 0.125 + raised * 0.75, 1.222);
    lens.visible = action === 'inspect';
    lens.position.set(0.32, 0.366 + inspect * 0.535, 1.069);
    lens.rotation.z = 0.314;
    news.visible = action === 'newspaper';
    news.position.set(0, 1.193 - down * 1.146, 1.246);
    stamp.visible = action === 'stamp';
    stamp.position.set(-0.239, 0.076 + 1.25 * (ease(t, 0.06, 0.58) - ease(t, 0.64, 0.744)), 1.44);
    folder.visible = ['paperwork', 'straighten', 'deliver', 'stamp', 'inspect'].includes(action);
    const flat = stamp.visible ? 1 : place;
    folder.position.set(
      -0.292 - 0.09 * place,
      0.046 + tap * 0.28 + 0.173 * Math.sin(place * Math.PI),
      1.168 + 0.78 * flat,
    );
    folder.rotation.set(
      -0.14 - 1.431 * flat,
      0,
      -0.094 * (1 - flat) * (action === 'straighten' ? 1 - ease(t, 0.23, 0.44) : 1),
    );
    for (const { s, brow, pupil, glove, finger } of sides) {
      brow.rotation.z = s * (0.342 - shock * 0.31);
      brow.position.y = 0.166 + (s === 1 ? 0.164 : 0) * shock;
      pupil.position.set(0.313 * s - 0.051 * place, -0.131 + 0.07 * shock, 0.86);
      pupil.scale.y = reduced || t % 3.2 < 3.11 ? 0.268 : 0.022;
      finger.visible = action === 'point' && s === -1;
      glove.position.set(s * 0.836, 0.235, 0.682);
      if (news.visible) glove.position.set(s * 0.939, news.position.y - 0.218, 1.321);
      else if (specs.visible) glove.position.set(s * 0.657, specs.position.y - 0.11, 1.197);
      else if (lens.visible && s === 1) glove.position.set(0.528, lens.position.y - 0.669, 1.118);
      else if (finger.visible) glove.position.set(-0.873 - 0.32 * ease(t, 0.24, 0.389), 0.272, 1.134);
      else if (stamp.visible && s === 1) glove.position.set(-0.112, stamp.position.y + 0.577, 1.434);
      else if (folder.visible && (s === -1 || action !== 'stamp'))
        glove.position.set(folder.position.x + s * 0.362, 0.42 + tap * 0.28 - 0.206 * flat, 1.159 + 0.372 * flat);
    }
  }
  return { root, act, folder, head, stamp, glove: sides[1].glove, otherGlove: sides[0].glove };
}

export const moods = [
  'happy',
  'amused',
  'curious',
  'concerned',
  'nervous',
  'terrified',
  'embarrassed',
  'relieved',
  'affectionate',
] as const;
export interface SolarControls {
  lookX?: number;
  lookY?: number;
  blink?: number;
  brow?: number;
  rayRetract?: number;
  coldShiver?: number;
  wave?: number;
  shield?: number;
  extendHugRay?: number;
  hug?: number;
}
export function makeSun(k: Kit) {
  const root = new T.Group(),
    sun = buildNervousSunHero(k.studio(root), root, new T.Group()).joints;
  const ray = group(root, -1.21, -0.943, 0.751);
  k.wire(ray, 0xffc333, 0.227, [0, 0, 0], [-0.714, -0.446, 0.41], [-1.683, -0.414, 0.95], [-2.476, 0.048, 1.382]);
  const tip = group(ray, -2.476, 0.048, 1.382);
  k.oval(tip, 0xffd34d, 0, 0, 0, 0.499);
  function act(mood: (typeof moods)[number], time: number, reduced = false, o: SolarControls = {}) {
    const m = reduced ? 0 : time,
      fear = mood === 'terrified',
      worry = mood === 'nervous' || fear,
      shy = mood === 'embarrassed',
      happy = ['amused', 'happy', 'relieved', 'affectionate'].includes(mood);
    const hug = o.hug ?? 0,
      shield = o.shield ?? (fear ? 1 : 0),
      wave = o.wave ?? (mood === 'amused' ? 1 : 0);
    const closed = mood === 'happy' || mood === 'relieved' || hug > 0.55,
      blink = 1 - 0.92 * (o.blink ?? (m % 3.4 > 3.26 ? 1 : 0));
    const scale = 1 - 0.48 * (o.rayRetract ?? (fear ? 1 : worry ? 0.45 : shy ? 0.29 : 0));
    sun.outerRays.scale.setScalar(scale);
    sun.innerRays.scale.setScalar(scale);
    sun.outerRays.rotation.z = m * 0.169;
    sun.innerRays.rotation.z = -m * 0.16;
    sun.body.scale.set(1 + 0.042 * hug, 1 - 0.062 * hug, 1);
    sun.body.position.x = (o.coldShiver ?? (worry ? 1 : 0)) * 0.061 * Math.sin(m * 32);
    sun.body.rotation.z = mood === 'curious' ? 0.195 : -0.141 * hug;
    sun.happyEyes.visible = closed;
    sun.openEyes.visible = !closed;
    sun.happyMouth.visible = happy;
    sun.panicMouth.visible = fear || mood === 'curious';
    sun.panicMouth.scale.setScalar(fear ? 1 : 0.56);
    sun.nervousMouth.visible = !happy && !sun.panicMouth.visible;
    sun.sweat.visible = worry;
    sun.sweat.position.y = 0.92 - 0.19 * (m % 1);
    sun.blushMat.opacity = shy || hug ? 0.99 : happy ? 0.79 : 0.39;
    sun.blushMat.color.setHex(shy ? 0xf33c75 : 0xff7866);
    sun.pupils.forEach(({ white, group, baseX }, i) => {
      white.scale.y = group.scale.y = blink;
      group.position.set(
        baseX + 0.124 * (o.lookX ?? (shy ? 1 : -0.51)),
        0.28 + 0.11 * (o.lookY ?? (shy ? -1 : 0)),
        0.18,
      );
      sun.brows[i].rotation.z = 1.57 + (i ? -1 : 1) * (o.brow ?? (happy ? -0.162 : worry ? 0.49 : 0.267));
      sun.brows[i].position.y = 0.895 + (i && mood === 'curious' ? 0.199 : 0);
      const s = i ? 1 : -1,
        hand = i ? sun.handR : sun.handL;
      hand.position.set(
        s * (2.09 - 1.48 * shield - 0.91 * hug),
        -0.44 + 0.81 * shield + 0.19 * hug + i * wave * (1.34 + 0.188 * Math.sin(m * 7)),
        1 + shield * 0.973,
      );
      hand.rotation.z = s * (-0.26 + 0.959 * shield) + i * wave * (0.84 + 0.55 * Math.sin(m * 9));
      if (shy) hand.position.set(s * 1.347, -0.276, 1.71);
    });
    ray.scale.setScalar(o.extendHugRay ?? 0);
    ray.visible = ray.scale.x > 0;
  }
  return { root, act, tip, ray };
}

export const marmotActs = ['watch', 'camera', 'check', 'carry', 'hide', 'upright', 'employee'] as const;
export function makeCourier(k: Kit, { lanyard = true, mail = true } = {}) {
  const { root, head, arms } = makeMarmot();
  // This model creates its own sphere and outline hull. Its toon paints are shared.
  const owned = new Set<T.BufferGeometry>();
  root.traverse((m) => {
    if (m instanceof T.Mesh) owned.add(m.geometry);
  });
  owned.forEach((g) => k.own(g));
  const card = badge(k, root, 'HR');
  card.scale.setScalar(0.586);
  card.position.set(0, 0.299, 0.211);
  card.visible = lanyard;
  if (lanyard)
    for (const s of [-1, 1])
      k.wire(root, 0x305fcc, 0.013, [s * 0.119, 0.457, 0.076], [s * 0.083, 0.404, 0.161], [0, 0.329, 0.219]);
  const letter = envelope(k);
  letter.scale.setScalar(0.49);
  root.add(letter);
  const key = badge(k, root, 'ACCESS');
  key.scale.setScalar(0.493);
  key.position.set(0.179, 0.222, 0.254);
  key.rotation.z = 0.18;
  const pen = k.drum(root, gold, 0.194, 0.419, 0.19, 0.029, 0.313);
  function act(action: (typeof marmotActs)[number], t: number, reduced = false) {
    const stare = pulse(t, 0, 0.21, 0.86, 1.103),
      turn =
        action === 'camera'
          ? 1 - stare
          : action === 'check'
            ? 1 - 2 * pulse(t, 0.23, 0.416, 0.957, 1.156)
            : action === 'watch'
              ? -1
              : 0;
    const hide = action === 'hide' ? ease(t, 0.17, 0.543) : 0,
      work = action === 'employee';
    head.rotation.set(0.139 * Number(work), 0.725 * turn, -turn * 0.13);
    root.scale.y = action === 'upright' ? 1.112 : action === 'watch' ? 0.865 : 1;
    letter.visible = mail && (action === 'carry' || action === 'hide');
    letter.position.set(0.343 * Math.sin(hide * Math.PI), 0.288, 0.298 - 0.644 * hide);
    letter.rotation.y = hide * Math.PI;
    key.visible = work;
    pen.visible = work;
    pen.rotation.z = 0.285 + (reduced ? 0 : 0.209 * Math.sin(t * 11));
    arms.forEach((arm, i) => {
      arm.rotation.x = letter.visible ? -0.975 + hide * 1.81 : work && i ? -0.78 : -0.229;
      arm.scale.y = letter.visible || (work && i) ? 0.56 : 0.923;
    });
  }
  return { root, act, letter, card };
}
