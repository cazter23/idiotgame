import * as T from 'three';
import { Kit, group, cream, gold, ink, red, teal, ease, pulse } from './kit';
import { firstPhoto } from './souvenir';

const wood = 0x723429,
  amber = 0xf18219,
  jade = 0x198681;
function glass(k: Kit, parent: T.Group, shape: T.BufferGeometry, y: number, tint: number) {
  const mat = new T.MeshPhongMaterial({
    color: tint,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    shininess: 75,
    specular: 0xffffff,
  });
  k.release.push(() => mat.dispose());
  const shell = new T.Mesh(k.own(shape), mat);
  shell.position.y = y;
  parent.add(shell);
}
function lathe(points: number[][]) {
  return new T.LatheGeometry(
    points.map(([x, y]) => new T.Vector2(x, y)),
    32,
  );
}
function miniature(k: Kit, p: T.Group) {
  const g = group(p);
  k.oval(g, gold, 0, 0, 0, 0.32, 0.38, 0.25);
  k.oval(g, 0xffbc84, 0, 0.22, 0, 0.44, 0.43, 0.4);
  k.oval(g, red, 0, 0.37, 0, 0.49, 0.3, 0.46);
  k.oval(g, cream, 0, 0.54, 0, 0.13);
  k.oval(g, red, 0, 0.3, 0, 0.53, 0.108, 0.47);
  for (const i of [-1, 1]) {
    k.oval(g, ink, i * 0.083, 0.215, 0.184, 0.046, 0.081, 0.044);
    k.oval(g, wood, i * 0.102, -0.18, 0, 0.167, 0.16, 0.25);
    k.oval(g, 0xffc791, i * 0.21, 0.04, 0, 0.13, 0.26, 0.14).rotation.z = -i * 0.65;
  }
  k.oval(g, ink, 0, 0.123, 0.18, 0.063, 0.077, 0.043);
  return g;
}
export function honey(k: Kit, p: T.Group) {
  const jar = group(p);
  const outline = [
    [0, 0.02],
    [0.32, 0.02],
    [0.406, 0.11],
    [0.406, 0.61],
    [0.39, 0.7],
    [0.3, 0.77],
    [0.3, 0.86],
  ];
  glass(k, jar, lathe(outline), 0, 0xffe59c);
  k.mesh(
    jar,
    amber,
    k.own(
      lathe([
        [0, 0.04],
        [0.31, 0.04],
        [0.38, 0.12],
        [0.38, 0.59],
        [0.36, 0.66],
        [0, 0.66],
      ]),
    ),
  );
  k.oval(jar, gold, 0, 0.664, 0, 0.733, 0.05, 0.733);
  k.oval(jar, 0xfff9cf, -0.312, 0.43, 0.246, 0.044, 0.31, 0.055);
  k.box(jar, cream, 0, 0.34, 0.38, 0.51, 0.316, 0.054, 0.026);
  k.text(jar, 'honey', 0, 0.33, 0.411, 0.45, 0.18, '#853b23').rotation.z = 0.09;
  for (const side of [-1, 1]) k.ring(jar, gold, side * 0.18, 0.77, 0.32, 0.1, 0.026).scale.y = 0.6;
  const lid = group(jar, 0, 0.81);
  k.drum(lid, red, 0, 0.11, 0, 0.77, 0.14);
  k.drum(lid, 0xff8c7b, 0, 0.19, 0, 0.69, 0.037);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.oval(
      lid,
      i % 2 === 0 ? red : 0xffe9bb,
      0.332 * Math.sin(a),
      0.037,
      0.332 * Math.cos(a),
      0.215,
      0.225,
      0.197,
    );
  }
  k.ring(lid, wood, 0, 0.086, 0, 0.399, 0.026).rotation.x = Math.PI / 2;
  for (const [x, h] of [
    [0.24, 0.265],
    [0.11, 0.13],
    [-0.21, 0.18],
  ])
    k.oval(jar, gold, x, 0.77 - h / 2, Math.sqrt(0.16 - x * x), 0.09, h, 0.084);
  return { jar, lid };
}
function apiary(k: Kit, p: T.Group) {
  const { lid } = honey(k, p);
  const bee = group(p);
  k.oval(bee, ink, 0, 0, 0, 0.34, 0.23, 0.235);
  for (const i of [-1, 1]) {
    k.oval(bee, gold, 0.07 * i, 0, 0, 0.092, 0.246, 0.236);
    k.oval(bee, 0xe2fdff, i * 0.068, 0.13, 0, 0.11, 0.212, 0.09).rotation.z = -i * 0.51;
  }
  return (t: number) => {
    const out = pulse(t, 0, 0.42, 2.04, 2.44),
      u = ease(t, 0.21, 2.28);
    lid.rotation.z =
      out * (0.64 + 0.14 * Math.sin(36 * t)) + 0.09 * pulse(t, 2.25, 2.43, 2.44, 2.61) * Math.sin(t * 40);
    lid.position.y = 0.81 + 0.27 * out;
    bee.position.set(
      -0.23 - 0.42 * Math.sin(2 * Math.PI * u),
      0.52 + 0.92 * Math.sin(Math.PI * u) + 0.12 * Math.sin(6 * Math.PI * u),
      0.39 + 0.13 * Math.sin(Math.PI * 2 * u),
    );
    bee.rotation.z = 0.34 * Math.sin(10 * Math.max(0, t));
  };
}
function globe(k: Kit, p: T.Group) {
  const r = group(p);
  k.drum(r, wood, 0, 0.128, 0, 0.85, 0.225);
  k.drum(r, teal, 0, 0.127, 0, 0.867, 0.107);
  for (const y of [0.044, 0.216]) k.drum(r, gold, 0, y, 0, 0.899, 0.049);
  glass(k, r, new T.SphereGeometry(0.488, 32, 22), 0.61, 0x82deff);
  k.oval(r, 0xe5fbff, 0, 0.309, 0, 0.74, 0.218, 0.74);
  k.mesh(r, 0x6987cc, k.own(new T.ConeGeometry(0.27, 0.54, 6)), 0, 0.65, -0.072);
  k.mesh(r, cream, k.own(new T.ConeGeometry(0.14, 0.265, 6)), 0, 0.809, -0.072);
  const pine = k.own(new T.ConeGeometry(0.096, 0.347, 7));
  for (const x of [-0.258, 0.21]) {
    k.mesh(r, jade, pine, x, 0.527, 0.033);
    k.mesh(r, cream, pine, x, 0.611, 0.033).scale.setScalar(0.64);
  }
  const g = miniature(k, r);
  g.position.set(-0.07, 0.456, 0.244);
  g.scale.setScalar(0.36);
  k.box(r, red, -0.07, 0.38, 0.25, 0.287, 0.04, 0.13);
  k.wire(r, 0xffffff, 0.021, [-0.407, 0.53, 0.26], [-0.403, 0.72, 0.246], [-0.31, 0.91, 0.213]);
  const buffer = k.own(new T.BufferGeometry()),
    pos = new T.BufferAttribute(new Float32Array(88 * 3), 3);
  buffer.setAttribute('position', pos);
  const mat = new T.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: true });
  // Orthographic point sizes are pixels.

  k.release.push(() => mat.dispose());
  const flakes = new T.Points(buffer, mat);
  flakes.frustumCulled = false;
  r.add(flakes);
  return (t: number) => {
    const storm = pulse(t, 0, 0.36, 0.88, 2.72);
    mat.size = 2 + 2 * storm;
    r.rotation.z = 0.17 * Math.sin(27 * t) * pulse(t, 0, 0.12, 0.19, 0.64);
    for (let i = 0; i < pos.count; i++) {
      const a = i * 2.4 + Math.max(0, t) * (3 + (i % 4));
      const y = -0.24 + 0.103 * Math.sin(i * 48) + storm * (0.31 + 0.303 * Math.sin(a * 0.52 + i));
      const radius = Math.sqrt(0.213 - y * y) * (0.52 + (i % 9) * 0.051);
      pos.setXYZ(i, radius * Math.sin(a), 0.61 + y, radius * Math.cos(a));
    }
    pos.needsUpdate = true;
  };
}
function lamp(k: Kit, p: T.Group) {
  const cap = k.own(
    lathe([
      [0, 0],
      [0.39, 0],
      [0.37, 0.12],
      [0.266, 0.26],
      [0, 0.26],
    ]),
  );
  k.mesh(p, wood, cap);
  k.drum(p, gold, 0, 0.046, 0, 0.796, 0.045);
  k.drum(p, red, 0, 0.181, 0, 0.686, 0.111);
  k.text(p, 'SPA', 0, 0.175, 0.355, 0.346, 0.112);
  glass(
    k,
    p,
    lathe([
      [0.26, 0.224],
      [0.316, 0.445],
      [0.17, 1.018],
    ]),
    0,
    0xff6534,
  );
  k.mesh(p, red, cap, 0, 1, 0).scale.set(0.49, 0.65, 0.49);
  k.drum(p, gold, 0, 1, 0, 0.416, 0.062);
  k.wire(p, cream, 0.017, [-0.255, 0.427, 0.177], [-0.216, 0.594, 0.156], [-0.158, 0.86, 0.11]);
  const blobs = Array.from({ length: 6 }, (_, i) => k.oval(p, i % 2 ? 0xff411a : gold, 0, 0, 0, 0.2));
  const g = miniature(k, p);
  return (t: number, clock: number) => {
    const u = pulse(t, 0.04, 1.29, 1.7, 2.64);
    blobs.forEach((b, i) => {
      const a = clock * 1.3 + i * 3.88 + u * 6;
      b.position.set(0.107 * Math.cos(a), 0.587 + 0.244 * Math.sin(a * 0.8 + i), -0.071);
      b.scale.set(0.185, 0.24 + 0.098 * Math.sin(a * 2), 0.18);
    });
    g.position.set(0.033 * Math.sin(t * 6), 0.24 + 0.507 * u, 0.095);
    g.rotation.z = 0.41 * Math.sin(t * 5);
    g.scale.setScalar(0.55 * pulse(t, 0.15, 0.61, 2, 2.51));
  };
}
function dial(k: Kit, p: T.Group) {
  k.drum(p, 0xc76e38, 0, 0.09, 0, 0.886, 0.16);
  k.drum(p, gold, 0, 0.15, 0, 0.961, 0.069);
  const face = group(p, 0, 0.442);
  face.rotation.x = 0.97;
  k.drum(face, 0xffd394, 0, 0, 0, 1, 0.156);
  k.drum(face, teal, 0, 0.081, 0, 0.859, 0.052);
  for (const radius of [0.429, 0.319, 0.104])
    k.ring(face, gold, 0, 0.117, 0, radius, 0.017).rotation.x = Math.PI / 2;
  const hand = group(face, 0, 0.124);
  for (let i = 0; i < 16; i++) {
    const mark = group(face);
    mark.rotation.y = (Math.PI * i) / 8;
    k.box(mark, gold, 0, 0.119, 0.369, i % 4 ? 0.018 : 0.062, 0.025, 0.081);
  }
  k.text(face, '✦ HR ✦', 0, 0.122, 0.222, 0.381, 0.107).rotation.x = -Math.PI / 2;
  k.mesh(hand, gold, k.own(new T.ConeGeometry(0.085, 0.367, 4)), 0, 0.19, 0);
  k.box(hand, gold, 0, 0.012, -0.166, 0.046, 0.025, 0.33);
  k.oval(hand, cream, 0, 0.04, -0.293, 0.076);
  return (t: number) => {
    hand.rotation.y = 2 * Math.PI * ease(t, 0, 2.5);
    face.rotation.z = 0.19 * Math.sin(hand.rotation.y);
  };
}
function tenure(k: Kit, p: T.Group) {
  const frame = group(p, 0, 0.53);
  k.box(frame, wood, 0, 0, 0, 1.09, 1.026, 0.14);
  for (const side of [1, -1]) {
    const f = group(frame);
    f.rotation.y = side < 0 ? Math.PI : 0;
    k.box(f, gold, 0, 0, 0.074, 1.068, 1, 0.069);
    k.box(f, ink, 0, 0, 0.11, 0.984, 0.906, 0.026);
    k.box(f, cream, 0, 0, 0.125, 0.929, 0.854, 0.017);
    for (const s of [-1, 1]) for (const y of [-1, 1]) k.oval(f, gold, s * 0.471, y * 0.444, 0.122, 0.127);
    k.text(f, 'HEAVEN  HR', 0, 0.297, 0.14, 0.619, 0.099, '#764324');
    if (side > 0) {
      k.text(f, 'PERMANENT', 0, 0.096, 0.14, 0.82, 0.135, '#743428');
      k.text(f, 'TENURE', 0, -0.054, 0.14, 0.693, 0.165, '#272039');
      for (const s of [-1, 1]) k.box(f, red, 0.065 * s, -0.411, 0.142, 0.082, 0.25, 0.031).rotation.z = s * 0.31;
      k.oval(f, red, 0, -0.274, 0.16, 0.273, 0.263, 0.054);
      k.text(f, '★', 0, -0.263, 0.199, 0.172, 0.172);
    } else {
      const mark = group(f, 0, -0.045, 0.145);
      mark.rotation.z = 0.095;
      k.box(mark, red, 0, 0, 0, 0.929, 0.47, 0.015);
      k.text(mark, 'RETIREMENT', 0, 0.105, 0.013, 0.877, 0.169);
      k.text(mark, 'DENIED', 0, -0.086, 0.013, 0.839, 0.241);
    }
  }
  k.ring(frame, gold, 0, 0.554, 0, 0.116, 0.037);
  return (t: number) => {
    frame.rotation.y = -0.106 + Math.PI * pulse(t, 0, 0.57, 2.17, 2.79);
  };
}
export const souvenirs = [firstPhoto, apiary, globe, lamp, dial, tenure];
