import * as T from 'three';
import { Kit, group, ink, cream, red, teal, gold, contact, ease } from './kit';
import { envelope, file, stack, rubberStamp } from './props-story';
import { gradient, rect, ellipse } from '../audacity/studio';

const wood = 0x88483b,
  oak = 0xc17444,
  mint = 0x69a49a,
  wall = 0xefba83;
function architecture(k: Kit, p: T.Group) {
  k.box(p, wood, 0, -1.57, 0, 19, 0.25, 15);
  for (let i = -7; i <= 7; i++) k.box(p, i % 2 ? 0xaf6750 : 0xb96e51, i * 1.16, -1.46, 0, 1.156, 0.055, 14);
  k.box(p, wall, 0, 2, -4.5, 20, 9, 0.27);
  k.box(p, teal, 0, -0.48, -4.27, 20, 2, 0.23);
  for (let i = -9; i <= 9; i++) k.box(p, mint, i, -0.48, -4.13, 0.05, 2, 0.07);
  for (const y of [0.51, 0.62, 4.73]) k.box(p, gold, 0, y, -4.12, 20, 0.065, 0.16);
  for (const s of [-1, 1]) {
    k.box(p, wall, s * 7.1, 1.69, 0, 0.24, 8, 9);
    const win = group(p, s * 2.32, 2.53, -4.29);
    k.print(win, 'day', 0, -0.32, 0, 3.19, 3.84, (c) => {
      rect(c, gradient(c, 0, 100, '#5bbbe5', '#ffeab9'), 0, 0, 100, 100);
      for (let i = 0; i < 20; i++) ellipse(c, '#fff7dd', (i * 29) % 100, 62 + ((i * 19) % 33), 9 + (i % 7), 8);
      c.globalCompositeOperation = 'destination-in';
      c.beginPath();
      c.arc(50, 41.6, 50, Math.PI, 2 * Math.PI);
      c.lineTo(100, 100);
      c.lineTo(0, 100);
      c.fill();
    });
    for (let i = 0; i < 3; i++) {
      const color = [cream, oak, gold][i],
        r = 1.74 - i * 0.104;
      k.ring(win, color, 0, 0, 0.06, r, i ? 0.056 : 0.145, Math.PI);
      for (const side of [-1, 1]) k.drum(win, color, side * r, -1, 0.06, i ? 0.11 : 0.29, 2.04);
    }
    for (let i = -2; i <= 2; i++) {
      const bar = group(win, 0, 0, 0.122);
      bar.rotation.z = i * 0.526;
      k.box(bar, gold, 0, 0.76, 0, 0.039, 1.54, 0.052);
    }
    k.oval(win, gold, 0, 0, 0.14, 0.55, 0.55, 0.123);
    k.box(win, cream, 0, 0, 0.116, 3.19, 0.073, 0.09);
    for (let i = -1; i <= 1; i++) k.box(win, cream, i * 0.759, -0.97, 0.104, 0.066, 1.96, 0.089);
    k.box(win, cream, 0, -1.927, 0.118, 3.76, 0.189, 0.445);
    for (let i = 0; i < 9; i++)
      k.oval(win, 0xfff6de, ((i % 3) - 1) * 0.97, -1.72 + 0.18 * Math.sin(i * 3.6), 0.05 + i * 0.031, 0.94, 0.64, 0.21);
    const cab = group(p, s * 4.14, -1.43, -2.49);
    k.box(cab, 0x447982, 0, 1.35, 0, 1.42, 2.7, 1.27, 0.105);
    for (let i = 0; i < 5; i++) {
      const y = 0.31 + i * 0.52;
      k.box(cab, mint, 0, y, 0.637, 1.29, 0.471, 0.107);
      k.box(cab, gold, 0, y + 0.043, 0.712, 0.51, 0.223, 0.047);
      k.box(cab, cream, 0, y + 0.043, 0.743, 0.436, 0.138, 0.02);
      k.text(cab, ['A – F', 'GARY', 'GARY', 'GARY', 'H – Z'][i], 0, y + 0.043, 0.755, 0.356, 0.104, '#493041');
      k.box(cab, wood, 0, y - 0.138, 0.762, 0.412, 0.061, 0.113);
    }
    const pipe = group(p, 5.13 * s, 0, -3.45);
    for (let i = 0; i < 3; i++) {
      const x = s * i * 0.395;
      k.wire(
        pipe,
        0xbb6641,
        0.132,
        [x, 0, 0],
        [x, 2 + i * 0.43, 0],
        [x + s * 0.35, 2.42 + i * 0.43, 0],
        [x + s * 2.48, 2.42 + i * 0.43, 0],
      );
      for (let j = 0; j < 4; j++) k.drum(pipe, gold, x, j * 0.541, 0, 0.318, 0.088);
    }
  }
  const plaques = group(p),
    clock = group(plaques, 0, 3.54, -4.095);
  k.oval(clock, cream, 0, 0, 0, 1.115, 1.115, 0.134);
  k.ring(clock, gold, 0, 0, 0.04, 0.536, 0.066);
  for (let i = 0; i < 12; i++) {
    const hand = group(clock);
    hand.rotation.z = (i * Math.PI) / 6;
    k.box(hand, ink, 0, 0.437, 0.079, 0.032, 0.077, 0.03);
  }
  k.wire(clock, ink, 0.026, [-0.21, 0.14, 0.099], [0, 0, 0.093], [0.144, 0.306, 0.099]);
  k.oval(clock, red, 0, 0, 0.139, 0.09);
  const board = group(p, -4.99, 2.354, -3.72);
  k.box(board, wood, 0, 0, 0, 1.88, 1.591, 0.16);
  k.box(board, 0xc57e49, 0, 0, 0.084, 1.72, 1.423, 0.032);
  for (let i = 0; i < 4; i++) {
    const f = file(k, i % 2 ? 'Training' : 'Promotion', '', false);
    board.add(f);
    f.position.set(-0.55 + i * 0.35, -0.569 + (i % 2) * 0.463, 0.117 + 0.016 * i);
    f.rotation.z = 0.24 * Math.sin(i * 2);
    k.oval(board, red, f.position.x, 0.067 + (i % 2) * 0.463, 0.21, 0.079);
  }
  const sign = group(plaques, 0, 2.483, -4.005);
  k.box(sign, gold, 0, 0, 0, 2.85, 0.682, 0.163, 0.081);
  k.box(sign, teal, 0, 0, 0.074, 2.774, 0.59, 0.092);
  k.text(sign, '✦  HEAVEN HR  ✦', 0, 0.062, 0.123, 2.383, 0.291);
  k.text(sign, 'MORTAL PROTECTION', 0, -0.155, 0.123, 1.712, 0.135);
  return plaques;
}

function printer(k: Kit, p: T.Group) {
  const base = group(p, -2.113, 0, 1.067);
  base.rotation.y = 0.22;
  contact(base, 0, 0, 0, 1.15, 0.76);
  k.box(base, ink, 0, 0.122, 0, 1.398, 0.224, 0.949, 0.09);
  k.box(base, mint, 0, 0.463, 0, 1.412, 0.729, 1.028, 0.156);
  k.box(base, cream, 0, 0.643, 0, 1.427, 0.353, 1.043, 0.12);
  k.box(base, ink, 0, 0.824, 0, 1.042, 0.071, 0.195);
  k.box(base, teal, 0, 0.396, 0.51, 1.187, 0.277, 0.063);
  k.text(base, 'NIMBUS   3000', -0.15, 0.4, 0.545, 0.735, 0.14);
  const bulb = k.oval(base, gold, 0.424, 0.39, 0.546, 0.134);
  for (let i = 0; i < 3; i++) k.oval(base, i === 2 ? red : cream, 0.38 - i * 0.258, 0.67, 0.524, 0.109, 0.109, 0.045);
  const pages = Array.from({ length: 16 }, () => {
    const f = file(k, 'Incident report', 'GARY', false);
    base.add(f);
    return f;
  });
  return {
    base,
    feed(count: number, reduced: boolean) {
      bulb.visible = count > 0;
      pages.forEach((f, i) => {
        const progress = count - i,
          fall = ease(progress, 0.93, 2.47);
        f.visible = progress > 0;
        // Pivot the emerging sheet out of the slot, then drop it onto the growing pile.
        const drop = ease(progress, 1.61, 2.47);
        f.position.set(0.087 * Math.sin(i * 2) * fall, 0.864 + fall * 0.203 - drop * (1.021 - i * 0.049), fall * 0.587);
        f.rotation.x = fall * 1.57;
        f.rotation.z = reduced ? 0 : 0.075 * Math.sin(i * 19 + 2 * Math.min(progress, 2)) * fall;
        f.scale.setScalar(1.28);
        f.scale.y *= ease(progress, 0, 0.93);
      });
    },
  };
}

export const stages = ['First day', 'Blunder', 'Wipeout', 'Sizzle', 'Mirage', 'Audacity'] as const;
export function officeSet(k: Kit, inboxX = -1.15) {
  const root = new T.Group(),
    desk = group(root),
    room = group(root);
  const plaques = architecture(k, room);
  for (const [y, h, w, c] of [
    [-0.196, 0.228, 6.32, wood],
    [-0.092, 0.072, 6.39, gold],
    [-0.036, 0.072, 6.39, oak],
  ]) {
    k.box(desk, c, 0, y, 1.25, w, h, 1.756, 0.119);
  }
  k.box(desk, wood, 0, -0.804, 1.176, 5.925, 1.218, 1.536, 0.108);
  k.box(desk, teal, 0, -0.809, 1.925, 3.08, 0.924, 0.094);
  k.text(desk, '✦   HEAVEN HR   ✦', 0, -0.793, 1.978, 2.643, 0.343);
  const drawer = group(desk, 2.27, -0.994, 1.99);
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const d = s === 1 && i ? drawer : group(desk, s * 2.27, -0.54 - i * 0.454, 1.99);
      k.box(d, oak, 0, 0, -0.491, 1.275, 0.392, 1.062);
      k.box(d, gold, 0, 0, 0.074, 0.433, 0.097, 0.115);
    }
  k.box(desk, 0x643138, 0, 0.006, 1.175, 1.841, 0.012, 1.425);
  const name = group(desk, 0.01, 0.16, 2.026);
  k.box(name, gold, 0, 0, 0, 1.401, 0.315, 0.116);
  k.box(name, ink, 0, 0, 0.057, 1.342, 0.258, 0.045);
  k.text(name, 'JANET', 0, 0.038, 0.082, 0.821, 0.163);
  k.text(name, 'MORTAL PROTECTION', 0, -0.078, 0.082, 1.012, 0.064);
  k.drum(desk, wood, 0.963, 0.008, 0.93, 0.569, 0.016);
  const machine = printer(k, desk);
  const keys = group(desk, 0, 0.038, 0.953);
  k.box(keys, teal, 0, 0.053, 0, 1.293, 0.204, 0.639, 0.084);
  k.box(keys, mint, 0, 0.16, 0.175, 1.283, 0.334, 0.322, 0.081);
  k.drum(keys, ink, 0, 0.361, 0.172, 0.147, 1.416).rotation.z = Math.PI / 2;
  for (let i = 0; i < 30; i++)
    k.drum(keys, cream, (i % 10) * 0.11 - 0.49, 0.172, -0.236 + Math.floor(i / 10) * 0.115, 0.084, 0.07);
  for (const s of [-1, 1]) k.drum(keys, gold, s * 0.739, 0.361, 0.172, 0.182, 0.099).rotation.z = Math.PI / 2;
  k.text(keys, 'OLYMPIA', 0, 0.187, 0.341, 0.637, 0.123);
  const phone = group(desk, 2.461, 0, 1.375);
  phone.rotation.y = -0.25;
  contact(phone, 0, 0, 0, 0.8, 0.61);
  k.box(phone, red, 0, 0.145, 0, 0.976, 0.294, 0.732, 0.124);
  k.drum(phone, cream, 0, 0.3, 0.086, 0.442, 0.063);
  for (let i = 0; i < 10; i++)
    k.drum(phone, ink, Math.sin(i * 0.628) * 0.157, 0.336, 0.086 + Math.cos(i * 0.628) * 0.157, 0.057, 0.02);
  k.box(phone, 0x9f3038, 0, 0.496, -0.218, 1.053, 0.161, 0.246, 0.074);
  for (const s of [-1, 1]) k.oval(phone, red, s * 0.426, 0.417, -0.218, 0.316, 0.291, 0.371);
  k.wire(phone, ink, 0.024, [0.51, 0.48, -0.21], [0.758, 0.124, 0], [0.61, 0.04, 0.33], [0.41, 0.079, 0.209]);
  const stationery = group(desk),
    pens = group(stationery, 1.68, 0, 0.825);
  k.drum(pens, teal, 0, 0.169, 0, 0.261, 0.338);
  k.drum(pens, gold, 0, 0.336, 0, 0.264, 0.024);
  for (let i = 0; i < 4; i++)
    k.drum(pens, [gold, red, ink, cream][i], i * 0.063 - 0.106, 0.44, (i % 2) * 0.074, 0.041, 0.517).rotation.z =
      0.282 - i * 0.19;
  const pad = group(stationery, 1.428, 0.039, 1.768);
  pad.rotation.y = 0.13;
  k.box(pad, ink, 0, 0, 0, 0.773, 0.073, 0.452);
  k.box(pad, 0xa02e46, 0, 0.039, 0, 0.719, 0.027, 0.409);
  const seal = rubberStamp(k, 'FILED');
  pad.add(seal);
  seal.position.y = 0.049;
  const tray = group(desk, inboxX, 0, 1.642);
  for (let i = 0; i < 2; i++) k.box(tray, teal, 0, 0.032 + i * 0.32, 0, 0.861, 0.059, 0.68);
  for (const s of [-1, 1]) k.box(tray, gold, s * 0.424, 0.24, 0, 0.036, 0.472, 0.66);
  const assignment = file(k);
  desk.add(assignment);
  assignment.rotation.x = -Math.PI / 2;
  assignment.position.set(-0.166, 0.044, 1.764);
  const tube = group(room, -2.541, 0, -1.721);
  k.wire(tube, 0xb86740, 0.178, [0, 1.502, 0], [0, 3.14, 0], [-0.311, 3.63, 0], [-3.61, 3.635, 0]);
  for (const y of [0.29, 1.524]) k.drum(tube, gold, 0, y, 0, 0.532, 0.156);
  k.drum(tube, teal, 0, -0.484, 0, 0.618, 1.832);
  for (const s of [-1, 1]) k.drum(tube, gold, s * 0.209, 0.917, 0, 0.039, 1.173);
  const capsule = group(tube);
  k.oval(capsule, red, 0, 0, 0, 0.32, 0.62, 0.32);
  k.drum(capsule, cream, 0, 0, 0, 0.334, 0.297);
  const layers = stages.map(() => group(root));
  const letter = envelope(k);
  layers[1].add(letter);
  letter.position.set(inboxX, 0.599, 1.66);
  letter.rotation.x = -1.571;
  const warning = group(layers[4], 3.93, 1.291, -2.377);
  k.drum(warning, gold, 0, 0.061, 0, 0.57, 0.117);
  k.oval(warning, red, 0, 0.24, 0, 0.404, 0.509, 0.409);
  const alarm = new T.PointLight(0xff3415, 2, 3);
  warning.add(alarm);
  alarm.position.set(0, 0.483, 0.385);
  // Leave the central writing area clear for hero paperwork.
  const classified = file(k, 'Classified', 'RESTRICTED');
  layers[4].add(classified);
  classified.position.set(1.971, 0.052, 1.961);
  classified.rotation.x = -1.57;
  const piles = [
    [1, inboxX, 0.37, 1.65, 2],
    [2, inboxX, 0.55, 1.65, 6],
    [2, 2.76, 0, 0.725, 7],
    [3, 1.12, -1.43, -1, 26],
    [3, -1.41, -1.43, -1.8, 30],
    [4, 2.92, -1.43, -1, 41],
    [5, -2.93, 0, 1, 23],
    [5, 2.91, 0, 0.744, 26],
    [5, -1.38, -1.43, -0.694, 43],
    [5, 1.97, -1.43, -1.43, 48],
    [5, 3.53, -1.43, 1.104, 36],
  ];
  for (const [level, x, y, z, n] of piles) {
    const pile = stack(k, n);
    layers[level].add(pile);
    pile.position.set(x, y, z);
  }
  for (let i = 1; i <= 5; i++) {
    const note = file(
      k,
      (['Assignment', 'Assignment', 'Training', 'Evidence', 'Classified', 'Incident report'] as const)[i],
      ['', 'NEW', 'EQUIPMENT', 'URGENT', 'REVIEW', 'GARY'][i],
    );
    layers[i].add(note);
    note.position.set(-0.81 + i * 0.25, 0.054 + i * 0.046, 1.939);
    note.rotation.set(-1.57, 0, 0.52 * Math.sin(i * 7));
  }
  function setStage(stage: number, t: number, reduced = false) {
    layers.forEach((l, i) => (l.visible = i <= stage));
    alarm.intensity = reduced ? 1 : 1.76 + 1.19 * Math.sin(4 * t);
    letter.position.y = stage >= 2 ? 1.105 : 0.599;
    letter.rotation.x = -1.57 + (reduced ? 0 : 0.102 * Math.sin(t * 5));
    capsule.position.y = 1.49 - 1.01 * ease(reduced ? 1 : t % 3, 0, 0.624);
    drawer.position.z = 1.99 + 0.79 * (stage >= 2 ? (reduced ? 1 : ease(t, 0, 0.63)) : 0);
  }
  return {
    root,
    room,
    desk,
    plaques, tray, name,
    layers,
    stationery,
    phone,
    drawer,
    keys,
    assignment,
    printer: machine,
    capsule,
    letter,
    setStage,
  };
}
