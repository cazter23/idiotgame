import * as T from 'three';
import { Kit, ink, cream, red, teal, gold, group } from './kit';
import { label, line, rect, ellipse, ivory, navy, type Paint } from '../audacity/studio';

export function portrait(c: Paint) {
  rect(c, '#fffcf1', 0, 0, 100, 100);
  rect(c, '#8fd6ea', 5, 5, 90, 82);
  ellipse(c, '#ee9a30', 50, 85, 31, 12);
  ellipse(c, '#542f32', 50, 51, 34, 29);
  ellipse(c, '#ffbc86', 50, 54, 30, 26);
  for (const x of [38, 62]) {
    ellipse(c, 'white', x, 53, 11, 10);
    ellipse(c, navy, x + 3, 52, 5);
  }
  ellipse(c, navy, 52, 68, 9, 7);
  ellipse(c, '#f0736a', 52, 71, 6, 3);
  ellipse(c, '#db393c', 50, 33, 33, 19);
  rect(c, '#ff6354', 14, 30, 72, 11, 5);
  ellipse(c, ivory, 60, 14, 9);
  label(c, 'GARY', 50, 94, 10, navy);
}
export const forms = [
  'Assignment',
  'Incident report',
  'Classified',
  'Training',
  'Promotion',
  'Official form',
  'Evidence',
] as const;
export type Form = (typeof forms)[number];
export function paperwork(c: Paint, kind: Form, stamp = '') {
  rect(c, ivory, 0, 0, 100, 100);
  rect(c, navy, 4, 4, 92, 12);
  label(c, '✦   HEAVEN HR   ✦', 50, 10, 7);
  label(c, kind.toUpperCase(), 50, 24, kind === 'Incident report' ? 8 : 10, navy);
  line(c, '#d7a063', 1, 7, 31, 93, 31);
  c.save();
  c.translate(7, 35);
  c.scale(0.4, 0.37);
  portrait(c);
  c.restore();
  label(c, 'GARY', 69, 40, 10, navy);
  for (let i = 0; i < 8; i++) rect(c, '#a49585', i < 5 ? 51 : 9, 49 + i * 5, (i < 5 ? 40 : 82) - (i % 3) * 5, 1.6);
  if (stamp) {
    c.save();
    c.translate(52, 76);
    c.rotate(-0.18);
    rect(c, '#c93938', -42, -9, 84, 18, 2);
    label(c, stamp, 0, 0, Math.min(12, 116 / stamp.length), ivory);
    c.restore();
  }
}
// Local XY, bottom edge on y=0. Lay flat with rotation.x = -PI/2.
export function file(k: Kit, kind: Form = 'Assignment', stamp = '', cover = true) {
  const f = new T.Group(),
    color = kind === 'Classified' || kind === 'Evidence' ? 0xa43646 : 0xe9ac46;
  if (cover) {
    k.box(f, color, 0, 0.36, 0, 0.61, 0.72, 0.045, 0.02);
    k.box(f, color, -0.15, 0.72, 0, 0.23, 0.09, 0.04);
    k.box(f, teal, 0.28, 0.56, 0, 0.1, 0.15, 0.04);
  }
  k.print(f, kind + stamp, 0, 0.36, 0.024, 0.52, 0.67, (c) => paperwork(c, kind, stamp));
  return f;
}
export function stack(k: Kit, n: number) {
  const g = new T.Group();
  for (let i = 0; i < n; i++) {
    const p = group(g, 0.024 * Math.sin(i * 3), i * 0.084 + 0.042, 0);
    p.rotation.y = Math.sin(i * 8) * 0.13;
    k.box(p, i % 3 ? 0xf7bf64 : 0xb95b45, 0, 0, 0, 0.78, 0.084, 0.61, 0.012);
    k.box(p, cream, 0, 0, 0.004, 0.785, 0.058, 0.614, 0.006);
    k.box(p, [red, teal, gold][i % 3], (i % 4) * 0.14 - 0.24, 0.023, 0.32, 0.12, 0.024, 0.062);
  }
  return g;
}
export function envelope(k: Kit) {
  const g = new T.Group();
  k.box(g, cream, 0, 0, 0, 0.6, 0.37, 0.042);
  k.wire(g, 0xc08556, 0.009, [-0.29, 0.16, 0.024], [0, -0.04, 0.024], [0.29, 0.16, 0.024]);
  k.oval(g, red, 0, 0, 0.028, 0.12, 0.12, 0.035);
  k.text(g, '✦', 0, 0, 0.05, 0.085, 0.09);
  return g;
}
export function badge(k: Kit, p: T.Object3D, name: string) {
  const b = group(p);
  k.box(b, gold, 0, 0, 0, 0.27, 0.18, 0.03);
  k.box(b, cream, 0, 0, 0.015, 0.245, 0.155, 0.015);
  k.box(b, ink, 0, 0.094, 0, 0.06, 0.05, 0.03);
  k.text(b, '★', 0, 0.025, 0.025, 0.09, 0.09, '#d69223');
  k.text(b, name, 0, -0.044, 0.026, 0.19, 0.057, '#243157');
  return b;
}
export function rubberStamp(k: Kit, plate: string) {
  const g = new T.Group();
  k.box(g, ink, 0, 0.033, 0, 0.6, 0.06, 0.24);
  k.box(g, red, 0, 0.131, 0, 0.62, 0.152, 0.25);
  k.text(g, plate, 0, 0.131, 0.127, 0.56, 0.114);
  k.box(g, gold, 0, 0.22, 0, 0.63, 0.046, 0.26);
  k.drum(g, 0x793644, 0, 0.32, 0, 0.115, 0.2);
  k.oval(g, red, 0, 0.43, 0, 0.31, 0.19, 0.22);
  return g;
}
export function coffee(k: Kit) {
  const root = new T.Group(),
    steam = group(root),
    chip = group(root);
  k.ring(root, 0xe06543, 0.213, 0.22, 0, 0.128, 0.038);
  k.drum(root, 0xe06543, 0, 0.21, 0, 0.429, 0.4);
  k.ring(root, cream, 0, 0.412, 0, 0.202, 0.017).rotation.x = Math.PI / 2;
  k.drum(root, 0x562734, 0, 0.412, 0, 0.39, 0.005);
  k.ring(root, gold, 0, 0.035, 0, 0.202, 0.014).rotation.x = Math.PI / 2;
  ["WORLD'S", 'OKAYEST', 'GUARDIAN'].forEach((s, i) => k.text(root, s, 0, 0.291 - 0.077 * i, 0.217, 0.308, 0.077));
  k.oval(chip, cream, -0.12, 0.4, 0.174, 0.07, 0.064, 0.024);
  for (let i = 0; i < 2; i++)
    k.wire(
      steam,
      cream,
      0.009,
      [i * 0.12 - 0.08, 0.47, 0],
      [i * 0.12 - 0.05, 0.57, 0],
      [i * 0.12 - 0.09, 0.69, 0],
      [i * 0.12 - 0.04, 0.78, 0],
    );
  return { root, steam, chip };
}
export function ticketRoll(k: Kit) {
  const g = new T.Group();
  k.drum(g, cream, 0, 0, 0, 0.38, 0.25).rotation.z = Math.PI / 2;
  k.drum(g, ink, 0, 0, 0, 0.135, 0.265).rotation.z = Math.PI / 2;
  const path = new T.CatmullRomCurve3(
    [
      [0, 0, 0.183],
      [0, -0.4, 0.24],
      [0.05, -0.65, 0.55],
      [0.1, -1.55, 0.65],
      [0.17, -1.74, 0.95],
      [0.23, -1.58, 1.19],
      [0.23, -1.44, 1],
      [0.23, -1.56, 0.89],
    ].map((a) => new T.Vector3(...a)),
  );
  for (let i = 0; i < 45; i++) {
    const v = path.getPoint(i / 45),
      next = path.getPoint((i + 1) / 45);
    const m = k.box(g, i % 5 ? cream : 0xffbe90, 0, 0, 0, 0.245, 0.1, 0.012);
    m.position.lerpVectors(v, next, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), next.sub(v).normalize());
  }
  return g;
}
export function blanket(k: Kit, style: 'folded' | 'draped' | 'offered', singed = false) {
  const g = new T.Group(),
    folded = style === 'folded',
    height = folded ? 0.34 : style === 'offered' ? 0.47 : 0.85;
  // Sample the same fleece surface for the bound edge and embroidered appliqué.
  function sample(u: number, v: number, offset = 0): [number, number, number] {
    const sag = folded ? 0 : 1 - u * u;
    return [
      u * (0.295 + 0.016 * v),
      height * (0.5 - v) - sag * 0.036,
      0.035 * Math.cos(u * 9 + v * 1.8) * (0.28 + v) + 0.06 * Math.exp(-v * 12) - 0.055 * v * v + offset,
    ];
  }
  const geo = k.own(new T.PlaneGeometry(1, 1, 48, 32)),
    pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...sample(2 * pos.getX(i), 0.5 - pos.getY(i)));
  geo.computeVertexNormals();
  const cloth = k.mesh(g, 0x5da9e8, geo);
  cloth.material.side = T.DoubleSide;
  for (const v of [0, 1])
    k.wire(g, 0x9ddcff, v ? 0.012 : 0.024, ...Array.from({ length: 21 }, (_, i) => sample(i / 10 - 1, v)));
  for (const u of [-1, 1]) k.wire(g, 0x4381c6, 0.01, ...Array.from({ length: 15 }, (_, i) => sample(u, i / 14)));
  if (folded) for (let i = 1; i <= 2; i++) k.box(g, 0x438bd6, 0, 0, -0.068 * i, 0.61, 0.35, 0.073);
  if (singed) {
    // Subtle toasted/charred lower-right corner for 004B continuity — blanket stays wholly intact.
    for (const [u, v, r, c] of [
      [0.82, 0.86, 0.075, 0x4a312c],
      [0.92, 0.78, 0.062, 0x2d1e24],
      [0.72, 0.92, 0.055, 0x6b4333],
      [0.88, 0.9, 0.044, 0x24171f],
    ] as const) {
      const [sx, sy, sz] = sample(u, v, 0.012);
      k.oval(g, c, sx, sy, sz, r * 1.4, r * 1.2, 0.032);
    }
  }
  const sun = 0xffd84d;
  function stitch(a: number, r: number) {
    return sample((Math.cos(a) * r) / 0.3, 0.44 + (Math.sin(a) * r) / height, 0.013);
  }
  k.oval(g, sun, ...stitch(0, 0), 0.154, 0.154, 0.045);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.wire(g, sun, 0.011, stitch(a, 0.093), stitch(a, 0.112), stitch(a, 0.135));
    k.wire(g, cream, 0.004, stitch(a, 0.073), stitch(a + 0.15, 0.073), stitch(a + 0.32, 0.073));
  }
  return g;
}
