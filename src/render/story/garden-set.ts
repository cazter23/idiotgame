import * as T from 'three';
import { Kit, group, cream, teal, gold, red, ink } from './kit';
import { portrait } from './props-story';
import { ellipse, line, label, rect, type Paint, navy } from '../audacity/studio';

export function drawing(c: Paint) {
  rect(c, '#fff5d5', 0, 0, 100, 100);
  c.lineCap = 'round';
  const stroke = (color: string, ...points: number[][]) => {
    c.strokeStyle = color;
    c.lineWidth = 2.1;
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      points.forEach(([x, y], i) => c.lineTo(x + Math.sin(i + j), y + Math.cos(j + i * 3)));
      c.stroke();
    }
  };
  stroke('#84be46', [4, 82], [29, 77], [60, 83], [94, 73]);
  const blue = '#3854a0';
  stroke(blue, [17, 78], [26, 63], [36, 78]);
  stroke(blue, [26, 63], [25, 45]);
  stroke(blue, [10, 48], [25, 55], [52, 40]);
  ellipse(c, '#ffc893', 25, 37, 12);
  stroke('#ef4944', [13, 32], [22, 24], [35, 29], [14, 31]);
  ellipse(c, '#ffd533', 71, 30, 14);
  for (let i = 0; i < 11; i++)
    stroke(
      '#ffb730',
      [71 + 16 * Math.sin(i * 0.57), 30 + 16 * Math.cos(i * 0.57)],
      [71 + 22 * Math.sin(i * 0.57), 30 + 22 * Math.cos(i * 0.57)],
    );
  for (const [x, y] of [
    [26, 37],
    [70, 29],
  ]) {
    for (const s of [-1, 1]) ellipse(c, navy, x + s * 4, y, 1.6);
    stroke(navy, [x - 4, y + 4], [x, y + 6], [x + 4, y + 3]);
  }
  stroke('#4acee7', [52, 66], [72, 63], [81, 58], [77, 53], [71, 56], [74, 59]);
  label(c, 'FRENDS', 50, 92, 12, blue);
}
export function leaflet(c: Paint) {
  rect(c, '#fff6db', 0, 0, 100, 100);
  rect(c, '#287884', 4, 4, 92, 25);
  label(c, 'HEAVEN HR', 50, 17, 13, 'white');
  label(c, 'DO NOT', 50, 44, 16, navy);
  label(c, 'DISCLOSE', 50, 61, 16, navy);
  label(c, 'IN 1347', 50, 81, 16, '#cd3837');
  line(c, navy, 1, 10, 93, 90, 93);
}
export function snapshot(c: Paint) {
  portrait(c);
  for (const x of [38, 62]) {
    rect(c, '#ffbc86', x - 11, 42, 22, 12);
    line(c, navy, 1.8, x - 9, 54, x + 9, 53);
  }
}
const wood = 0x974937,
  honey = 0xdb8650;
export function fence(k: Kit, p: T.Group, x: number, z: number, n: number) {
  const rail = group(p, x, 0, z);
  for (const y of [0.22, 0.57]) k.box(rail, honey, 0, y, 0, n * 0.32, 0.115, 0.092);
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * 0.32;
    k.box(rail, cream, u, 0.36, 0.08, 0.22, 0.87 + 0.05 * Math.sin(i), 0.09, 0.044);
  }
  return rail;
}
export function toast(k: Kit, p: T.Group) {
  const slice = group(p);
  for (const [z, d, col] of [
    [0, 0.33, 0xb05524],
    [0.036, 0.28, 0xffbc58],
  ]) {
    k.box(slice, col, 0, 0, z, d, d, 0.073, 0.045);
    k.oval(slice, col, 0, 0.118, z, d * 1.2, 0.18, 0.072);
  }
  k.box(slice, 0xffe773, 0.02, 0.02, 0.081, 0.12, 0.11, 0.022, 0.019).rotation.z = 0.28;
  return slice;
}
// Origin on the lawn. The door, plate and window are also staging marks for 001B.
export function gardenSet(k: Kit, live = false) {
  const root = new T.Group(),
    home = group(root, live ? -0.14 : -1.45, 0, -3);
  k.box(home, 0xffd588, 0, 1.28, -1.44, 6.6, 2.86, 2.85, 0.13);
  k.box(home, wood, 0, 0.15, 0, 6.7, 0.36, 0.12);
  for (const s of [-1, 1]) {
    const roof = group(home, 0, 3.21, -1.45 + s * 0.91);
    roof.rotation.x = s * 0.53;
    k.box(roof, wood, 0, 0, 0, 7.23, 0.24, 2.21, 0.09);
    for (let j = 0; j < 4; j++)
      k.box(roof, j % 2 ? 0xe45437 : 0xc43c31, 0, 0.13, s * (0.86 - j * 0.57), 7.26, 0.18, 0.64, 0.087);
    k.box(home, cream, s * 3.21, 1.4, 0, 0.21, 2.76, 0.2);
  }
  k.box(home, 0xa54337, -2.2, 3.75, -1.23, 0.65, 1.43, 0.66);
  k.box(home, wood, -2.2, 4.48, -1.23, 0.81, 0.24, 0.82);
  const smoke = Array.from({ length: 5 }, () => k.oval(home, 0xffefda, -2, 5, -1, 0.4));
  const entry = group(home, -0.38, 0, 0.03);
  k.box(entry, cream, 0, 1.05, 0, 1.59, 2.28, 0.18, 0.09);
  k.box(entry, ink, 0, 1, 0.11, 1.36, 2.06, 0.08);
  const door = group(entry, -0.68, 0, 0.16);
  k.box(door, teal, 0.68, 1, 0, 1.35, 2.05, 0.13, 0.06);
  for (let i = 0; i < 4; i++) k.box(door, 0x398489, 0.18 + i * 0.33, 1, 0.076, 0.306, 1.92, 0.043);
  k.oval(door, gold, 1.18, 0.92, 0.17, 0.17);
  k.ring(door, gold, 0.68, 1.47, 0.125, 0.285, 0.043);
  k.oval(door, 0x93dcf5, 0.68, 1.47, 0.12, 0.55, 0.55, 0.05);
  const sun = group(entry, 0, 2.43, 0.19);
  sun.rotation.z = -0.24;
  k.oval(sun, gold, 0, 0, 0, 0.44, 0.44, 0.14);
  for (let i = 0; i < 10; i++)
    k.box(sun, gold, 0.31 * Math.sin(i * 0.628), 0.31 * Math.cos(i * 0.628), 0, 0.068, 0.16, 0.07).rotation.z =
      -i * 0.628;
  for (const s of [-1, 1]) k.oval(sun, ink, s * 0.075, 0.04, 0.07, 0.04);
  k.ring(sun, wood, 0, -0.03, 0.07, 0.075, 0.016, Math.PI).rotation.z = Math.PI;
  for (const x of [-2.19, 1.88]) {
    const w = group(home, x, 1.45, 0.09);
    k.box(w, cream, 0, 0, 0, 1.82, 1.61, 0.19, 0.085);
    k.box(w, 0x427698, 0, 0, 0.1, 1.63, 1.43, 0.06);
    for (const s of [-1, 1]) {
      k.box(w, teal, s * 1.06, 0, -0.06, 0.34, 1.58, 0.1);
      for (let i = 0; i < 3; i++)
        k.oval(w, red, s * (0.76 - i * 0.079), 0.22, 0.15, 0.18, 1.02, 0.1).rotation.z = s * 0.21;
    }
    k.box(w, cream, 0, 0, 0.16, 0.06, 1.46, 0.067);
    k.box(w, honey, 0, -0.8, 0.15, 2, 0.125, 0.43);
    if (x > 0) {
      const page = group(w, 0, 0, 0.21);
      page.rotation.z = 0.11;
      k.print(page, 'frends', 0, 0, 0, 1.05, 1.07, drawing).name = '001-d1';
      for (const s of [-1, 1])
        k.box(page, 0xffc674, s * 0.4, 0.51, 0.01, 0.27, 0.103, 0.02).rotation.z = s * -0.35;
    }
  }
  fence(k, root, 3.7, -2.29, 12);
  fence(k, root, -5.36, -1.98, 6);
  const table = group(root, live ? -1.37 : -0.34, 0, 0.71);
  for (const s of [-1, 1])
    for (const j of [-1, 1]) k.box(table, wood, s * 0.65, 0.32, j * 0.31, 0.118, 0.67, 0.118);
  for (let i = -1; i <= 1; i++) k.box(table, honey, 0, 0.649, i * 0.373, 1.91, 0.115, 0.362, 0.038);
  k.drum(table, cream, 0, 0.727, 0, 0.83, 0.058);
  k.ring(table, red, 0, 0.759, 0, 0.369, 0.016).rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++)
    k.oval(table, wood, 0.26 * Math.sin(i * 3), 0.765, 0.24 * Math.cos(i * 5), 0.034, 0.019, 0.046);
  const bread = toast(k, table);
  bread.position.set(0, 0.796, 0);
  bread.rotation.set(-1.57, 0.26, 0);
  k.drum(table, teal, -0.65, 0.877, -0.09, 0.319, 0.329);
  k.drum(table, wood, -0.65, 1.043, -0.09, 0.27, 0.01);
  k.ring(table, teal, -0.82, 0.89, -0.09, 0.1, 0.032);
  k.oval(table, gold, -0.65, 0.9, 0.067, 0.14, 0.14, 0.018);
  k.drum(root, wood, -0.34, 0.235, -0.26, 0.27, 0.47);
  k.drum(root, red, -0.34, 0.446, -0.26, 0.63, 0.102);
  for (let i = 0; i < (live ? 9 : 27); i++) {
    const x = (i % 2 ? 1 : -1) * (1.6 + 3.6 * Math.abs(Math.cos(i * 7.2)));
    const f = group(root, x, 0, -1.45 + 1.6 * Math.sin(i * 5));
    k.oval(f, 0x609f38, 0, 0.12, 0, 0.36, 0.32, 0.31);
    k.oval(f, i % 3 ? cream : 0xec5a68, 0, 0.32, 0, 0.218, 0.21, 0.09);
    k.oval(f, gold, 0, 0.326, 0.05, 0.083);
  }
  const bed = group(root, 2.38, 0, -1.44);
  k.box(bed, wood, 0, 0.12, 0, 1.31, 0.25, 0.59);
  for (let i = -1; i <= 1; i++) {
    k.oval(bed, 0xef8032, 0.38 * i, 0.44, 0, 0.18, 0.47, 0.19).rotation.z = i * 0.29;
    k.oval(bed, 0x73b133, 0.38 * i, 0.247, 0, 0.32, 0.15, 0.22);
  }
  k.box(bed, cream, 0, 0.62, 0.26, 1.14, 0.29, 0.04);
  k.text(bed, 'T O A S T', 0, 0.62, 0.287, 0.94, 0.18, '#92402d');
  function animate(t: number) {
    smoke.forEach((m, i) => {
      const u = (t * 0.34 + i / 5) % 1;
      m.position.set(-2.2 + 0.81 * u, 4.69 + 1.78 * u, -1.23);
      m.scale.setScalar(0.48 * Math.sin(u * Math.PI));
    });
  }
  return { root, door, bread, animate };
}
