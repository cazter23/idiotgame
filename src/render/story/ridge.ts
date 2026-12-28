import type { Object3D } from 'three';
import { Kit, group, gold, ink, red, cream } from './kit';
export const wood = 0x884732,
  plank = 0xc87942,
  snow = 0xf1faff,
  frost = 0xa5d5f3;
export function pine(k: Kit, p: Object3D, x: number, y: number, z: number, cold: boolean) {
  const tree = group(p, x, y, z);
  k.drum(tree, wood, 0, 0.62, 0, 0.19, 1.32);
  for (let i = 0; i < 3; i++) {
    const w = 1.48 - i * 0.29,
      h = 1 + i * 0.46;
    k.prop(tree, cold ? 0x295072 : 0x346053, 0, h, 0, w, 1.31, w, 'cone');
    if (cold) k.prop(tree, snow, 0, h + 0.19, 0, w * 0.91, 1.12, w * 0.91, 'cone');
  }
  return tree;
}
export function cloud(k: Kit, p: Object3D, x: number, y: number, z: number) {
  const g = group(p, x, y, z);
  k.oval(g, 0xdae5fc, 0, 0, 0, 2, 0.49, 0.86);
  for (const s of [-1, 0, 1]) k.oval(g, snow, s * 0.48, 0.22 - 0.13 * s * s, 0, 0.89, 0.92 - 0.23 * s * s, 0.78);
  return g;
}
export function moon(k: Kit, p: Object3D, x: number, y: number, z: number) {
  return k.print(p, 'moon', x, y, z, 1.31, 1.31, (c) => {
    c.fillStyle = '#fff4c5';
    c.beginPath();
    c.arc(50, 50, 45, -1.33, 1.12, true);
    c.bezierCurveTo(30, 68, 32, 34, 61, 6);
    c.fill();
    c.strokeStyle = '#84799b';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(26, 51, 8, 0.22, 2.97);
    c.stroke();
  });
}
export function barrier(k: Kit, p: Object3D) {
  const g = group(p);
  for (const s of [-1, 1]) {
    k.box(g, wood, 1.36 * s, 0.55, 0, 0.22, 1.34, 0.2).rotation.z = 0.06 * s;
    k.box(g, plank, s * 1.36, 0.13, 0, 0.39, 0.22, 1);
    k.box(g, cream, 1.36 * s, 1.15, 0, 0.23, 0.08, 0.22);
    for (let i = 0; i < 3; i++)
      k.box(g, plank, 1.36 * s + 0.068 * (i - 1), 1.25, 0, 0.051, 0.19 + 0.12 * (i % 2), 0.13, 0.01).rotation.z =
        0.14 * (i - 1);
  }
  for (const y of [0.42, 0.88]) {
    k.box(g, plank, 0, y, 0, 3.22, 0.27, 0.15).rotation.z = y === 0.42 ? 0.07 : -0.05;
    for (const s of [-1, 1]) k.oval(g, ink, s * 1.36, y, 0.115, 0.078);
  }
  const notice = group(g, 0.52, 1.05, 0.16);
  notice.rotation.z = -0.068;
  k.box(notice, wood, 0, 0, 0, 1.37, 1.23, 0.12);
  k.box(notice, cream, 0, 0, 0.061, 1.26, 1.12, 0.04);
  k.box(notice, red, 0, 0.398, 0.085, 1.24, 0.303, 0.03);
  k.text(notice, 'CONDEMNED', 0, 0.41, 0.108, 1.14, 0.215);
  k.text(notice, 'TRAIL   •   WILDLIFE', 0, 0.169, 0.103, 1.065, 0.116, '#562a27');
  const bear = group(notice, 0, -0.22, 0.108);
  for (const s of [-1, 1]) {
    k.oval(bear, wood, s * 0.238, 0.172, 0, 0.204, 0.206, 0.04);
    k.oval(bear, plank, s * 0.238, 0.17, 0.02, 0.115, 0.111, 0.03);
  }
  k.oval(bear, 0xb66937, 0, 0, 0.038, 0.62, 0.534, 0.05);
  k.oval(bear, cream, 0, -0.096, 0.068, 0.255, 0.19, 0.03);
  for (const s of [-1, 1]) {
    k.oval(bear, ink, 0.129 * s, 0.037, 0.074, 0.052, 0.079, 0.025);
    k.oval(bear, 0xf59063, 0.209 * s, -0.04, 0.07, 0.093, 0.053, 0.021);
  }
  k.oval(bear, ink, 0, -0.05, 0.096, 0.103, 0.068, 0.034);
  k.ring(bear, ink, 0, -0.084, 0.096, 0.052, 0.01, Math.PI).rotation.z = Math.PI;
  const tape = group(g, -1.44, 0.83, 0.148);
  k.box(tape, gold, 0.704, 0, 0, 1.48, 0.148, 0.025);
  for (let i = 0; i < 8; i++) k.box(tape, ink, i * 0.187, 0, 0.015, 0.068, 0.159, 0.01).rotation.z = -0.53;
  const tail = group(tape, 1.42, 0, 0);
  k.box(tail, gold, 0, -0.19, 0, 0.15, 0.43, 0.026);
  for (let i = 0; i < 3; i++) k.box(tail, ink, 0, -0.14 * i, 0.016, 0.153, 0.062, 0.01).rotation.z = 0.3;
  return { g, tail, tape };
}
export function ladder(k: Kit, p: Object3D, n = 11) {
  const height = 0.57 + n * 0.39;
  for (const s of [-1, 1]) k.box(p, 0xa4653c, 0.39 * s, height / 2, 0, 0.114, height, 0.14);
  for (let i = 0; i < n; i++) k.box(p, 0xdb9a58, 0, 0.35 + i * 0.39, 0.034, 0.84, 0.093, 0.12);
}
