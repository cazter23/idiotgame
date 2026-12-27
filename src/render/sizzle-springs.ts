import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { toX, toY } from './coords';
import { makeGlowMesh } from './materials';

const box = new THREE.BoxGeometry();
const oval = new THREE.IcosahedronGeometry(0.5, 1);
const column = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const roof = new THREE.ConeGeometry(0.5, 1, 10);
// A split frond with a drooping tip. Both halves pivot at the trunk.
function palmLeaf(dir: number) {
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.quadraticCurveTo(dir * 0.52, 0.58, dir, -0.21);
  for (const [x, y] of [
    [0.75, -0.06],
    [0.69, 0.075],
    [0.7, -0.043],
    [0.53, 0.018],
    [0.46, 0.15],
    [0.48, 0.022],
    [0.18, 0.04],
  ])
    blade.lineTo(dir * x, y);
  blade.closePath();
  return new THREE.ExtrudeGeometry(blade, { depth: 0.12, bevelEnabled: false, curveSegments: 7 });
}
const fronds = [palmLeaf(-1), palmLeaf(1)];
const wood = 0x894735,
  ink = 0x342538,
  gold = 0xffbd49,
  cream = 0xffefc0,
  coral = 0xef5042,
  green = 0x126051;
const solid = new THREE.MeshLambertMaterial({ flatShading: true });
const light = new THREE.MeshBasicMaterial();

/** Group instances by stretch of trail so the jungle costs nothing at the summit. */
export function buildSprings(root: THREE.Group, sim: Sim) {
  const batches = new Map<
    string,
    { geo: THREE.BufferGeometry; mat: THREE.Material; poses: THREE.Matrix4[]; tints: number[] }
  >();
  const pose = new THREE.Object3D();
  const steam: { mist: ReturnType<typeof makeGlowMesh>; base: THREE.Vector3 }[] = [];
  const crowns: { mesh: THREE.InstancedMesh; i: number; base: THREE.Matrix4 }[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  let ox = 0,
    oy = 0,
    oz = 0;
  function site(x: number, z: number, y = sim.terrain.heightAt(x)) {
    ox = toX(x);
    oy = toY(y);
    oz = z;
  }
  function piece(
    geo: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    mat: THREE.Material = solid,
  ) {
    const key = [Math.floor(ox / 32), geo.id, mat.id].join('/');
    let batch = batches.get(key);
    if (!batch) {
      batch = { geo, mat, poses: [], tints: [] };
      batches.set(key, batch);
    }
    pose.position.set(ox + x, oy + y, oz + z);
    pose.scale.set(w, h, d);
    pose.rotation.z = angle;
    pose.updateMatrix();
    batch.poses.push(pose.matrix.clone());
    batch.tints.push(color);
  }
  function beam(color: number, x: number, y: number, u: number, v: number, z: number, w: number) {
    piece(box, color, (x + u) / 2, (y + v) / 2, z, Math.hypot(u - x, v - y), w, w, Math.atan2(v - y, u - x));
  }
  function vapour(x: number, y: number) {
    for (let i = 0; i < 4; i++) {
      const mist = makeGlowMesh(1, 0xfff6d5, 0.3);
      mist.position.set(ox + x, oy + y, oz + 1);
      mist.material.blending = THREE.NormalBlending;
      steam.push({ mist, base: mist.position.clone() });
      root.add(mist);
    }
  }
  function parasol() {
    piece(column, wood, 0, 1, 0, 0.09, 2.3, 0.09);
    piece(roof, coral, 0, 2.22, 0, 2.8, 0.65, 2.8);
    piece(roof, cream, 0, 2.35, 0, 1.94, 0.44, 1.94);
    piece(roof, coral, 0, 2.5, 0, 0.94, 0.24, 0.94);
    piece(oval, gold, 0, 2.64, 0, 0.19, 0.2, 0.19);
    for (let i = -3; i <= 3; i++)
      piece(oval, i % 2 ? coral : cream, i * 0.36, 1.9, 0.12 + Math.sqrt(1.45 - i * i * 0.13), 0.42, 0.31, 0.25);
    for (const x of [-0.6, 0.6]) beam(wood, x - 0.2, -0.14, x + 0.15, 0.48, 0.6, 0.09);
    piece(box, cream, 0, 0.41, 0.6, 1.65, 0.11, 0.74);
    piece(box, coral, -0.41, 0.47, 0.6, 0.35, 0.03, 0.74);
    piece(box, cream, 0.995, 0.74, 0.6, 0.84, 0.12, 0.74, 1.02);
    // A coconut with its own tiny parasol.
    piece(oval, wood, -0.87, 0.6, 0.67, 0.39, 0.39, 0.4);
    beam(cream, -0.85, 0.7, -0.73, 1, 0.67, 0.034);
    piece(roof, 0x46daba, -0.73, 1, 0.67, 0.42, 0.16, 0.42);
  }
  site(459, -4.6);
  parasol();
  site(4720, -5.3);
  parasol();
  function palm(h: number, side: number, charred = false) {
    const bark = charred ? ink : wood;
    const cx = h * 0.25 * side;
    beam(bark, 0, -1, cx * 0.85, h * 0.54, 0, 0.27);
    beam(bark, cx * 0.85, h * 0.52, cx, h, 0, 0.2);
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        if (charred && i !== 1) continue;
        const angle = dir * (0.68 - i * 0.64) + 0.18 * Math.sin(ox + dir);
        const color = charred ? 0x502b3d : [0x55bb68, 0x19995e, green][i];
        piece(fronds[dir === 1 ? 1 : 0], color, cx, h, 0.1 + i * 0.09, i === 1 ? 2.32 : 1.49, 1.72, 1, angle);
      }
    }
    for (const dir of [-1, 1]) piece(oval, charred ? ink : 0xa26832, cx + dir * 0.18, h - 0.19, 0.38, 0.4, 0.48, 0.43);
    if (!charred) {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.36 - 1.44;
        piece(
          oval,
          i % 2 ? 0x19865b : 0x5ec15a,
          Math.sin(a) * 0.78,
          0.35 + Math.cos(a) * 0.52,
          0.2,
          0.48,
          1.72,
          0.52,
          -a,
        );
      }
      for (const dx of [-0.64, 0.4]) {
        for (let j = 0; j < 5; j++) {
          const a = j * Math.PI * 0.4;
          piece(oval, coral, dx + 0.17 * Math.sin(a), 0.74 + 0.17 * Math.cos(a), 0.66, 0.32, 0.38, 0.17, -a);
        }
        piece(oval, gold, dx, 0.74, 0.78, 0.16, 0.16, 0.1);
      }
    }
  }
  for (const [x, h, dir] of [
    [-308, 4.8, 1],
    [570, 4.35, 1],
    [939, 5.8, -1],
    [1380, 4.2, 1],
    [2010, 5.2, -1],
    [2360, 6, 1],
    [2800, 4.5, -1],
    [3190, 5.4, 1],
  ]) {
    site(x, -5.6);
    palm(h, dir);
  }
  for (const [x, h, dir] of [
    [7300, 4.8, 1],
    [7920, 4.1, -1],
    [8380, 5.4, 1],
    [9540, 3.5, -1],
  ]) {
    site(x, -5.8);
    palm(h, dir, true);
    for (let i = 0; i < 4; i++) piece(oval, i % 2 ? 0xff6e28 : ink, 0.25 * i, 0.05, 0.35, 0.65, 0.45, 0.52, 0, light);
  }
  // Pools sit on the far bank. Cream rims and showers of steam distinguish them from rafts.
  for (const [x, y] of [
    [3860, 4190],
    [4300, 4190],
    [5390, 4110],
    [5900, 4110],
    [6760, 4045],
  ]) {
    site(x, -10, y);
    for (let k = 0; k < 3; k++) {
      const px = (k - 1) * 1.55,
        py = 0.1 + k * 0.61;
      piece(column, 0xc68258, px, py - 1.32, -k, 4.3, 2.64, 3.3);
      piece(column, cream, px, py, -k, 4.5, 0.34, 3.5);
      piece(column, 0x36c9bc, px, py + 0.16, -k, 4, 0.075, 3, 0, light);
      for (let j = -3; j <= 3; j++)
        piece(
          oval,
          0xffdfac,
          px + j * 0.49,
          py - 0.15,
          1.52 - k - j * j * 0.047,
          0.58,
          0.34 + 0.3 * Math.cos(j * 7 + k),
          0.42,
        );
    }
    vapour(-0.7, 0.6);
    vapour(1.7, 1.7);
  }
  for (const [x, y] of [
    [4080, 4190],
    [5650, 4110],
    [7040, 4045],
  ]) {
    site(x, -14, y);
    piece(box, wood, 0, 0.35, 0, 4.7, 3.6, 2.5);
    for (let j = 0; j < 5; j++) piece(box, j % 2 ? 0x8d4533 : 0xa95236, 0, 0.23 + j * 0.38, 1.3, 4.8, 0.344, 0.18);
    piece(box, ink, 0, 1.26, 1.42, 4.9, 0.19, 0.42);
    piece(box, ink, 1, 0.89, 1.46, 1.12, 1.74, 0.16);
    for (const dx of [0.74, 1.26]) piece(box, 0x1e827a, dx, 1.32, 1.61, 0.47, 0.88, 0.07);
    for (const dx of [-1.86, -1.28, -0.7, -0.12]) piece(box, 0xeeb456, dx, 0.75, 1.43, 0.105, 1.3, 0.1);
    piece(box, 0xffb956, 0, 2.38, 0, 4, 1.9, 1.8, 0, light);
    for (let j = -2; j <= 2; j++) piece(box, ink, j, 2.48, 1, 0.12, 2.16, 0.12);
    for (let j = 0; j < 3; j++)
      piece(roof, [wood, 0xca7535, 0xf0b449][j], 0, 4.04 + j * 0.29, 0, 6.42 - j * 0.78, 1.68, 4.8 - j * 0.46);
    for (const dir of [-1, 1]) {
      piece(box, wood, dir * 2.29, 1.41, 1, 0.22, 4.25, 0.22);
      piece(oval, coral, dir * 2.5, 2.86, 1, 0.53, 0.74, 0.53, 0, light);
      piece(box, ink, dir * 2.5, 3.32, 1, 0.07, 0.38, 0.07);
    }
    piece(box, wood, -1, 1.37, 1.7, 1.8, 0.11, 0.7);
    for (let i = 0; i < 3; i++) piece(column, i === 1 ? 0x4ecbc2 : cream, -1, 1.53 + i * 0.19, 1.75, 1, 0.19, 0.7);
  }
  // Collapsed beach shelter in the ash field.
  site(7620, -5.5);
  beam(ink, -1.3, -0.5, -1, 2.6, 0, 0.22);
  beam(wood, 1.3, -0.5, 1, 0.9, 0, 0.21);
  piece(box, coral, 0, 1.78, 0, 3.8, 0.21, 1.55, -0.61);
  for (let i = -2; i <= 2; i++) piece(box, cream, i * 0.52, 1.89 - i * 0.36, 0, 0.23, 0.08, 1.58, -0.61);
  // Folded edges of columnar basalt catch the light under the pressure terraces.
  for (const pit of sim.level.lavaPits ?? []) {
    if (pit.x1 < sim.level.biomes.ridgeX) continue;
    for (const bank of [pit.x1, pit.x2]) {
      site(bank, -6.9, pit.surfaceY);
      for (let k = 0; k < 5; k++) {
        const h = 1.35 + Math.sin(bank + k * 1.6) * 0.72;
        const x = (bank === pit.x1 ? -1 : 1) * (k * 0.56 - 0.35);
        piece(column, 0x503048, x, h / 2 - 1, -0.2, h * 0.22 + 0.54, h + 1, 0.9);
        piece(column, 0xef6228, x, h - 0.54, -0.2, h * 0.22 + 0.55, 0.065, 0.91, 0, light);
      }
    }
  }
  // Observation deck, coin-operated brass telescope and an optimistic fire extinguisher.
  site(12380, -4);
  piece(box, wood, 0, 0.17, 0, 6, 0.36, 2);
  for (let i = -2; i <= 2; i++) piece(box, wood, i * 1.4, 0.93, -0.72, 0.13, 1.4, 0.14);
  piece(box, gold, 0, 1.58, -0.72, 5.9, 0.13, 0.16);
  piece(column, ink, 0, 1.34, 0, 0.21, 2.18, 0.21);
  piece(column, gold, 0, 2.5, 0, 0.54, 2, 0.54, 1.12);
  for (const dx of [-0.61, 0.54]) piece(column, wood, dx, 2.5 - dx * 0.48, 0, 0.59, 0.105, 0.59, 1.12);
  piece(column, 0x52caca, -0.97, 2.96, 0, 0.61, 0.09, 0.61, 1.12, light);
  piece(column, ink, -0.88, 2.92, 0, 0.73, 0.22, 0.73, 1.12);
  piece(column, coral, 2, 0.77, 0.43, 0.44, 0.86, 0.44);
  piece(box, ink, 2, 1.27, 0.43, 0.48, 0.14, 0.21);
  piece(column, cream, 2, 0.77, 0.43, 0.45, 0.22, 0.45);
  for (const { geo, mat, poses, tints } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, poses.length);
    poses.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(tints[i]));
      if (geo === fronds[0] || geo === fronds[1]) crowns.push({ mesh, i, base: m });
    });
    root.add(mesh);
    meshes.push(mesh);
  }
  const bend = new THREE.Matrix4();
  let moving = false;
  return {
    update(t: number, animate: boolean, camX: number) {
      steam.forEach(({ mist, base }, i) => {
        const u = (t * 0.28 + i * 0.25) % 1;
        mist.visible = animate && Math.abs(mist.position.x - camX) < 22;
        if (!mist.visible) return;
        mist.position.copy(base);
        mist.position.y += u * 2.9;
        mist.position.x += u * 0.7 + Math.sin(u * 5 + i) * 0.22;
        mist.scale.set(0.63 + u, 1.15 + u, 1);
        mist.material.opacity = 0.32 * Math.sin(u * Math.PI);
      });
      if (animate || moving)
        for (const { mesh, i, base } of crowns) {
          if (animate && Math.abs(base.elements[12] - camX) > 22) continue;
          bend.makeRotationZ(animate ? 0.065 * Math.sin(t * 1.4 + base.elements[12]) : 0);
          mesh.setMatrixAt(i, bend.premultiply(base));
          mesh.instanceMatrix.needsUpdate = true;
        }
      moving = animate;
    },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const { mist } of steam) mist.material.dispose();
    },
  };
}
