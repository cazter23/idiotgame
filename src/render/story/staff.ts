import * as T from 'three';
import { Kit, group, ink, teal, gold, cream, red, ease, lerp, pulse, type Point } from './kit';
import { badge, coffee, file, rubberStamp, ticketRoll } from './props-story';

export function chair(k: Kit, color: number) {
  const base = new T.Group(),
    seat = group(base);
  k.drum(base, ink, 0, -0.93, 0, 0.14, 0.7);
  for (let i = 0; i < 5; i++) {
    const leg = group(base);
    leg.rotation.y = (i * 2 * Math.PI) / 5;
    k.box(leg, gold, 0, -1.27, 0.29, 0.09, 0.08, 0.61);
    k.oval(leg, ink, 0, -1.355, 0.56, 0.14, 0.15, 0.17);
  }
  k.box(seat, color, 0, -0.59, 0, 1.14, 0.22, 1, 0.1);
  k.box(seat, color, 0, 0.01, -0.47, 1.14, 1.29, 0.21, 0.103);
  return { base, seat };
}
// Seated rigs share the counter plane y=0. Arm endpoints are in desk space so
// a shoulder slump or a chair turn doesn't pull the fingers off the props.
function clerk(k: Kit, janet: boolean) {
  const root = new T.Group(),
    swivel = chair(k, janet ? 0x783e38 : teal);
  root.add(swivel.base);
  const coat = janet ? 0x3d6c78 : 0x7a6b9e,
    hair = janet ? 0x4a3245 : 0xc1bcd3,
    skin = janet ? 0xffc699 : 0xb86d50;
  const body = group(swivel.seat),
    head = group(body),
    glasses = group(head),
    halo = group(head, 0, 0.89, -0.03);
  k.oval(body, coat, 0, 0.046, 0, janet ? 0.98 : 1.24, 1.19, 0.8);
  k.oval(body, cream, 0, 0.38, 0.275, 0.35, 0.54, 0.16);
  k.ring(halo, gold, 0, 0, 0, janet ? 0.58 : 0.44, 0.043).rotation.x = Math.PI / 2;
  const bun = group(head, -0.28, 0.54, -0.39);
  bun.visible = janet;
  k.oval(bun, hair, 0, 0, 0, 0.78, 0.74, 0.71);
  k.ring(bun, gold, 0, -0.205, 0, 0.31, 0.038).rotation.x = Math.PI / 2;
  k.wire(bun, 0x714356, 0.024, [-0.29, 0.1, 0.21], [-0.1, 0.23, 0.28], [0.22, 0.22, 0.18]);
  k.oval(head, hair, 0, 0.063, -0.145, janet ? 1.47 : 1.54, 1.38, 1.2);
  k.oval(head, skin, 0, -0.023, 0.041, 1.33, 1.17, 1.15);
  const loose = Array.from({ length: 5 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return k.wire(
      head,
      hair,
      0.018 + i * 0.006,
      [s * 0.48, 0.4, 0.28],
      [s * (0.7 + 0.05 * i), 0.14, 0.29],
      [s * (0.64 + 0.04 * i), -0.16 - i * 0.08, 0.32],
      [s * (0.74 - 0.023 * i), -0.19 - i * 0.1, 0.35],
    );
  });
  const headset = group(head);
  headset.visible = janet;
  k.wire(headset, ink, 0.037, [-0.68, -0.02, 0], [-0.61, 0.45, 0], [0, 0.78, 0], [0.63, 0.43, 0], [0.683, 0, 0]);
  k.oval(headset, ink, -0.68, -0.05, 0.012, 0.296, 0.46, 0.44);
  k.oval(headset, gold, -0.783, -0.05, 0.01, 0.115, 0.34, 0.32);
  k.wire(headset, gold, 0.022, [-0.695, -0.09, 0.115], [-0.63, -0.31, 0.46], [-0.34, -0.35, 0.64]);
  k.oval(headset, ink, -0.31, -0.35, 0.64, 0.2, 0.113, 0.117);
  if (janet) {
    k.oval(head, hair, -0.23, 0.48, 0.335, 0.91, 0.318, 0.45).rotation.z = 0.32;
    k.oval(head, hair, 0.44, 0.41, 0.29, 0.58, 0.32, 0.48).rotation.z = -0.62;
    k.oval(head, 0x704459, -0.28, 0.54, 0.542, 0.34, 0.046, 0.04).rotation.z = 0.31;
  } else {
    head.scale.set(1.07, 0.87, 1);
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI) / 8;
      k.oval(head, i % 2 ? hair : 0xe1d9e3, 0.65 * Math.cos(a), 0.62 * Math.sin(a) + 0.14, 0.05, 0.48, 0.5, 0.72);
    }
    k.oval(head, 0xe1d9e3, -0.19, 0.5, 0.4, 0.46, 0.35, 0.37);
  }
  const mouth = group(head, 0, -0.329, 0.545);
  k.oval(mouth, ink, 0, 0, 0, 0.194, 0.034, 0.045);
  const smile = k.ring(head, ink, 0, -0.284, 0.561, 0.105, 0.016, Math.PI);
  smile.rotation.z = Math.PI;
  k.oval(head, janet ? 0xf29570 : 0x924834, 0, -0.158, 0.636, 0.16, 0.128, 0.135);
  k.wire(glasses, janet ? ink : gold, 0.018, [-0.056, -0.045, 0.673], [0, -0.011, 0.69], [0.056, -0.045, 0.673]);
  const id = badge(k, body, janet ? 'JANET' : 'INTAKE');
  id.position.set(0.2, 0.191, 0.395);
  id.rotation.z = -0.12;
  const sides = [-1, 1].map((s) => {
    k.oval(body, cream, s * 0.151, 0.462, 0.326, 0.209, 0.375, 0.113).rotation.z = -s * 0.61;
    k.wire(body, janet ? gold : cream, 0.014, [s * 0.235, 0.51, 0.3], [s * 0.203, 0.36, 0.37], [0.19, 0.237, 0.401]);
    if (s === 1) k.oval(body, gold, 0, 0.135, 0.4, 0.064);
    k.oval(head, skin, s * 0.644, -0.079, 0, 0.21, 0.296, 0.19);
    k.oval(head, gold, s * 0.653, -0.215, 0.069, janet ? 0.075 : 0.14);
    const eye = group(head, s * 0.26, -0.028, 0.568);
    k.oval(eye, 0xfff9ea, 0, 0, 0, 0.28, 0.304, 0.11);
    const pupil = group(eye, 0, 0, 0.055);
    k.oval(pupil, ink, 0, 0, 0, 0.128, 0.192, 0.047);
    k.oval(pupil, 0xffffff, -0.025, 0.046, 0.023, 0.045);
    const bags = k.ring(head, 0xc57b6c, s * 0.263, -0.117, 0.555, 0.125, 0.012, Math.PI);
    bags.rotation.z = Math.PI;
    bags.scale.y = 0.53;
    k.oval(head, janet ? 0xfc947d : 0xad5144, s * 0.405, -0.208, 0.456, 0.203, 0.105, 0.055).rotation.y = s * 0.57;
    const brow = k.oval(head, ink, s * 0.274, 0.25, 0.593, 0.264, 0.064, 0.062);
    const rim = k.ring(
      glasses,
      janet ? ink : gold,
      s * 0.266,
      -0.034,
      0.67,
      0.222,
      0.021,
      janet ? 2 * Math.PI : Math.PI,
    );
    rim.rotation.z = Math.PI;
    if (!janet) {
      k.box(glasses, gold, s * 0.266, -0.034, 0.67, 0.47, 0.027, 0.025);
      k.wire(
        glasses,
        gold,
        0.012,
        [s * 0.47, -0.04, 0.666],
        [s * 0.658, -0.4, 0.32],
        [s * 0.72, -0.55, 0.025],
        [s * 0.684, 0, 0],
      );
    }
    k.wire(
      glasses,
      janet ? ink : gold,
      0.017,
      [s * 0.482, -0.034, 0.67],
      [s * 0.644, 0.012, 0.361],
      [s * 0.664, 0.01, 0],
    );
    const flash = k.oval(glasses, 0xffffff, s * 0.266 - 0.139, -0.012, 0.691, 0.026, 0.103, 0.012);
    flash.rotation.z = -0.4;
    const wing = group(body, s * 0.415, 0.211, -0.311);
    for (let i = 0; i < 4; i++)
      k.oval(
        wing,
        i % 2 ? cream : 0xfff8e6,
        s * (0.42 - i * 0.061),
        0.22 - i * 0.128,
        0.02 * i,
        0.887 - i * 0.12,
        0.21,
        0.173,
      ).rotation.z = s * (0.78 - i * 0.24);
    const upper = k.oval(root, coat, 0, 0, 0, 0.287, 1, 0.29),
      lower = k.oval(root, coat, 0, 0, 0, 0.25, 1, 0.25);
    const cuff = k.drum(root, cream, 0, 0, 0, 0.234, 0.083);
    const palm = group(root);
    k.oval(palm, skin, 0, 0, 0, 0.235, 0.198, 0.203);
    k.oval(palm, skin, -s * 0.079, 0.062, 0.039, 0.112, 0.137, 0.118);
    for (let i = 0; i < 3; i++) k.oval(palm, skin, s * (i - 1) * 0.059, -0.018, 0.067, 0.082, 0.151, 0.108);
    const axis = new T.Vector3(0, 1, 0);
    function hand(x: number, y: number, z: number) {
      const start = new T.Vector3(s * 0.39, 0.35, 0).applyAxisAngle(axis, swivel.seat.rotation.y);
      start.y += body.position.y;
      const end = palm.position.set(x, y, z),
        joint = start.clone().lerp(end, 0.51);
      joint.x += s * 0.219;
      joint.y = Math.max(-0.19, joint.y - 0.27);
      joint.z = Math.min(joint.z, 0.32);
      for (const [mesh, a, b] of [
        [upper, start, joint],
        [lower, joint, end],
      ] as const) {
        mesh.position.lerpVectors(a, b, 0.5);
        mesh.scale.y = a.distanceTo(b) + 0.177;
        mesh.quaternion.setFromUnitVectors(axis, b.clone().sub(a).normalize());
      }
      cuff.position.lerpVectors(joint, end, 0.77);
      cuff.quaternion.copy(lower.quaternion);
    }
    return { s, wing, eye, pupil, brow, bags, flash, hand };
  });
  function face(
    t: number,
    stage: number,
    yaw: number,
    pitch: number,
    tilt: number,
    open: number,
    raise: number,
    soft: number,
    drop: number,
    gaze: number,
  ) {
    const stress = stage / 5;
    body.position.y = -drop - 0.081 * stress + 0.012 * Math.sin(t * 2);
    head.position.y = janet ? 1.16 : 1.058;
    head.rotation.set(pitch, yaw, tilt, 'YXZ');
    halo.rotation.z = janet ? -0.18 - 0.16 * stress + 0.15 * Math.max(0, open - 1) * 2 : 0;
    halo.rotation.x = 0.13;
    bun.position.y = 0.54 - 0.307 * stress;
    loose.forEach((l, i) => (l.visible = janet && i <= stage));
    glasses.position.y = janet ? -0.034 * stress : -0.127 - 0.051 * raise;
    smile.visible = soft > 0.54;
    mouth.visible = !smile.visible;
    mouth.scale.y = 1 + Math.max(0, open - 1) * 7 + drop * 20;
    mouth.rotation.z = -0.22 * raise;
    for (const { s, wing, eye, pupil, brow, bags, flash } of sides) {
      wing.rotation.z = s * (-0.15 - stress * 0.62 - drop + 0.048 * Math.sin(t * 2.5));
      eye.scale.y = Math.max(0.065, open - (janet ? 0.32 * stress : 0.33) - (t % 3.61 > 3.48 ? 1 : 0));
      pupil.position.x = 0.061 * gaze;
      pupil.position.y = -0.033 * pitch;
      brow.position.y = (janet ? 0.228 : 0.167) + (s === 1 ? 0.109 * raise : 0) + 0.058 * (open - 1);
      brow.rotation.z = s * (-0.097 - 0.32 * soft + 0.21 * raise);
      bags.visible = stage > 0 && janet;
      flash.visible = janet && raise > 0.84;
    }
  }
  return { root, head, headset, swivel, face, left: sides[0].hand, right: sides[1].hand };
}

export const janetActs = [
  'work',
  'type',
  'read',
  'sip',
  'answer',
  'surprise',
  'brow',
  'blink',
  'sigh',
  'facepalm',
  'stamp',
  'slide',
  'nervous',
  'sympathy',
  'authorize',
] as const;
export type JanetAct = (typeof janetActs)[number];
export function makeJanet(k: Kit) {
  const { root, face, left, right, head, headset } = clerk(k, true);
  const mug = coffee(k),
    doc = file(k),
    stamp = rubberStamp(k, 'APPROVED');
  root.add(mug.root, doc, stamp);
  const handle = new T.Vector3();
  const mark = k.print(doc, 'approved', 0, 0.202, 0.027, 0.462, 0.114, (c) => {
    c.fillStyle = '#ce3434';
    c.fillRect(0, 0, 100, 100);
    c.fillStyle = '#fff6da';
    c.font = '900 75px sans-serif';
    c.textAlign = 'center';
    c.fillText('APPROVED', 50, 77, 94);
  });
  mark.rotation.z = -0.143;
  function act(
    action: JanetAct,
    t: number,
    stage = 0,
    reduced = false,
    options: { lift?: number; look?: number; raise?: number } = {},
  ) {
    const m = reduced ? 0 : t,
      w = ease(t, 0, 0.52),
      a = (name: JanetAct) => (action === name ? w : 0);
    const sip = options.lift ?? a('sip'),
      read = a('read'),
      nervous = a('nervous'),
      surprise = a('surprise'),
      soft = a('sympathy'),
      palm = a('facepalm'),
      approve = a('authorize'),
      slide = a('slide');
    const gaze = options.look ?? nervous + approve * 0.8 - read * 0.14;
    const sigh = a('sigh') * pulse(t, 0.18, 0.76, 1.38, 1.85);
    const drop = 0.091 * sigh + 0.068 * palm;
    face(
      m,
      stage,
      gaze * 0.53,
      -0.21 * surprise + 0.22 * read + 0.29 * palm - 0.1 * sip + 0.16 * sigh,
      -0.125 * soft - 0.096 * nervous + 0.08 * sip,
      1 +
        0.52 * surprise -
        0.92 * a('blink') * pulse(t, 0.26, 0.65, 1.33, 1.77) -
        0.63 * sigh -
        0.91 * palm -
        0.43 * sip,
      options.raise ?? a('brow') + nervous + 0.43 * approve,
      soft,
      drop,
      gaze,
    );
    mug.root.position.set(0.963 - 0.923 * sip, 0.012 + (0.484 - (0.076 * stage) / 5) * sip, 0.93 - 0.178 * sip);
    mug.root.rotation.set(-0.36 * sip, 0, 0.079 * sip);
    mug.chip.visible = stage >= 2;
    mug.steam.visible = stage < 3 && !sip;
    mug.steam.rotation.z = 0.084 * Math.sin(m * 4);
    handle.set(0.319, 0.22, 0).applyEuler(mug.root.rotation).add(mug.root.position);
    const typing = a('type'),
      answer = a('answer');
    const tap = typing * Math.sin(m * 19);
    let l: Point = [-0.42 + 0.166 * typing + 0.064 * tap, 0.121 + 0.21 * typing + 0.055 * tap, 0.761],
      r: Point = [0.42 - 0.166 * typing + 0.064 * tap, 0.121 + 0.21 * typing - 0.055 * tap, 0.761];
    doc.visible = ['read', 'stamp', 'slide', 'authorize'].includes(action);
    stamp.visible = action === 'stamp' || action === 'authorize';
    doc.position.set(0, 0.032 + 0.157 * read, 1.43 + 0.44 * slide);
    doc.rotation.x = -1.571 + 1.37 * read;
    if (read || slide) {
      l = [-0.294, 0.126 + 0.363 * read, 1.038 + 0.339 * read + 0.603 * slide];
      r = [0.294, l[1], l[2]];
    }
    if (action === 'sip' || options.lift !== undefined) r = [handle.x, handle.y, handle.z];
    if (action === 'answer') l = [-0.42 - 0.41 * answer, 0.12 + 0.981 * answer, 0.76 - 0.61 * answer];
    if (action === 'facepalm') r = [0.42 - 0.377 * palm, 0.12 + 1.218 * palm, 0.76 + 0.072 * palm];
    const hit = ease(t, 0.78, 0.858) - ease(t, 1.084, 1.446);
    stamp.position.set(0.05, 0.069 + (0.22 + 0.368 * w) * (1 - hit), 1.129);
    mark.visible = stamp.visible && t >= 0.849;
    if (stamp.visible) r = [0.155, stamp.position.y + 0.386, 1.134];
    left(...l);
    right(...r);
  }
  return { root, act, head, headset, mug, doc, stamp, left, right };
}

export const receptionActs = ['read', 'overGlasses', 'bell', 'turn', 'ticket', 'recognise', 'resume'] as const;
export function makeReceptionist(k: Kit) {
  const { root, face, left, right, swivel } = clerk(k, false);
  k.box(root, 0x86443a, 0, -0.686, 1.067, 4.6, 1.39, 1.016, 0.15);
  for (const y of [-0.22, -1.17]) k.box(root, gold, 0, y, 1.067, 4.64, 0.045, 1.04);
  k.box(root, cream, 0, -0.066, 1.067, 4.792, 0.132, 1.22, 0.066);
  k.text(root, 'AFTERLIFE   •   INTAKE', 0, -0.52, 1.58, 2.57, 0.24);
  k.drum(root, ink, 0.823, 0.049, 1, 0.522, 0.089);
  k.oval(root, gold, 0.823, 0.118, 1, 0.459, 0.287, 0.459);
  const bell = k.drum(root, gold, 0.823, 0.287, 1, 0.105, 0.092);
  const roll = ticketRoll(k);
  root.add(roll);
  roll.position.set(-1.347, 0.353, 1.418);
  k.box(root, red, -1.347, 0.281, 1.255, 0.614, 0.563, 0.49, 0.092);
  k.box(root, ink, -1.347, 0.226, 1.686, 0.552, 0.199, 0.057);
  k.text(root, 'NEXT', -1.347, 0.226, 1.719, 0.439, 0.136);
  const ticket = group(root);
  k.box(ticket, cream, 0, 0, 0, 0.687, 0.278, 0.021);
  k.text(ticket, '8,472,991', 0.021, 0, 0.013, 0.526, 0.157, '#982f3e');
  const page = file(k, 'Incident report');
  root.add(page);
  function act(action: (typeof receptionActs)[number], t: number, reduced = false) {
    const w = ease(t, 0, 1),
      turn = action === 'turn' ? w : 0,
      pass = action === 'ticket' ? w : 0,
      nod = action === 'recognise' ? pulse(t, 0.42, 0.71, 0.78, 1.2) : 0;
    const read = action === 'read' ? 1 : action === 'resume' ? w : action === 'overGlasses' ? 1 - w : 0;
    swivel.seat.rotation.y = -turn * 1.51;
    face(
      reduced ? 0 : t,
      0,
      turn * 0.27,
      0.239 * read + 0.18 * nod,
      -0.058,
      1,
      action === 'overGlasses' ? w : 0,
      action === 'recognise' ? w : 0,
      0,
      -turn,
    );
    const tap = action === 'bell' ? pulse(t, 0.17, 0.49, 0.56, 0.78) : 0;
    bell.position.y = 0.287 - 0.055 * tap;
    page.position.set(0, 0.034 + 0.135 * read, 1.414);
    page.rotation.x = -1.57 + 1.349 * read;
    ticket.visible = action === 'ticket';
    ticket.position.set(lerp(-1.19, -0.16, pass), 0.552 + 0.114 * Math.sin(pass * Math.PI), 1.56 + 0.221 * pass);
    if (ticket.visible) left(ticket.position.x - 0.369, ticket.position.y - 0.045, ticket.position.z);
    else left(-0.295 - 0.62 * turn, 0.124 + 0.363 * read, 1.05 + 0.283 * read - 0.68 * turn);
    if (action === 'bell') right(0.823, 0.561 - 0.179 * tap, 1);
    else right(0.295 - 1.02 * turn, 0.124 + 0.363 * read, 1.05 + 0.283 * read - 0.59 * turn);
  }
  return { root, act, swivel, bell, ticket, roll };
}
