import * as THREE from 'three';
import { mirage } from '../sim/levels/mt-mirage';
import type { MirageRun } from '../sim/mirage';
import type { Sim } from '../sim/sim';
import { toX, toY, FRONT_Z } from './coords';
import { dial, templeBay } from './mirage-art';
import { makeGlowMesh } from './materials';

const plane = new THREE.PlaneGeometry();
const box = new THREE.BoxGeometry();
const round = new THREE.SphereGeometry(0.5, 12, 8);
const drum = new THREE.CylinderGeometry(0.5, 0.55, 1, 12);
const point = new THREE.ConeGeometry(0.5, 1, 8);
const solid = new THREE.MeshLambertMaterial({ flatShading: true });
const lapis = 0x29396e,
  gold = 0xffc453,
  jade = 0x19958a,
  stone = 0xd89b64,
  cream = 0xffe6ae,
  ink = 0x322036;

export function buildMonuments(root: THREE.Group, sim: Sim) {
  const owned: { dispose(): void }[] = [];
  const batches = new Map<string, { geo: THREE.BufferGeometry; poses: THREE.Matrix4[]; colors: number[] }>();
  const pose = new THREE.Object3D();
  let ox = 0,
    oy = 0,
    oz = 0;
  function site(x: number, z: number, y = sim.terrain.heightAt(x)) {
    ox = toX(x);
    oy = toY(y);
    oz = z;
  }
  function add(
    geo: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    const key = Math.floor(ox / 30) + '/' + geo.id;
    let batch = batches.get(key);
    if (!batch) {
      batch = { geo, poses: [], colors: [] };
      batches.set(key, batch);
    }
    pose.position.set(ox + x, oy + y, oz + z);
    pose.scale.set(w, h, d);
    pose.rotation.z = angle;
    pose.updateMatrix();
    batch.poses.push(pose.matrix.clone());
    batch.colors.push(color);
  }
  function art(map: THREE.Texture) {
    const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.35, fog: false, side: THREE.DoubleSide });
    owned.push(map, mat);
    return mat;
  }
  function panel(mat: THREE.MeshBasicMaterial, x: number, y: number, z: number, w: number, h = w) {
    const mesh = new THREE.Mesh(plane, mat);
    mesh.position.set(toX(x), toY(y), z);
    mesh.scale.set(w, h, 1);
    root.add(mesh);
    return mesh;
  }
  const gear = art(dial(true)),
    calendar = art(dial());
  gear.color.setHex(0xc299ad);
  const cogs: THREE.Mesh[] = [];
  const { x1, x2 } = mirage.templeSpan;
  const span = (x2 - x1) / 4;
  for (let i = 0; i < 4; i++) {
    const x = x1 + span * (i + 0.5),
      floor = sim.terrain.heightAt(x);
    panel(art(templeBay(i)), x, floor - 350, -9, toX(span) + 0.01, 32).material.color.setHex(0xb4b3cf);
    cogs.push(panel(gear, x - 478, floor - 320, -8.7, 8), panel(gear, x - 286, floor - 465, -8.6, 4));
  }
  // Massive lotus pillars carry the roof. Keep their values behind the moving puzzle pieces.
  for (let i = 0; i <= 4; i++) {
    site(x1 + span * i, -6.4);
    add(drum, 0x665781, 0, 5, 0, 1.45, 19, 1.5);
    for (const y of [0.45, 7.7, 9.4]) {
      add(drum, lapis, 0, y, 0, 1.85, 0.75, 1.85);
      for (const j of [-1, 1]) add(drum, 0xbc8651, 0, y + j * 0.39, 0, 1.9, 0.09, 1.9);
    }
    for (let j = -2; j <= 2; j++)
      add(round, 0x278286, j * 0.34, 8.68, 0.68 - 0.067 * j * j, 0.45, 1.27, 0.31, -j * 0.19);
    add(box, 0x403553, 0, 10.2, 0, 2.9, 0.8, 2.3);
  }
  // The First Gary: a striped nemes, monumental nose and unmistakable pom-pom.
  for (const x of [3280, 3770, 7470, 7870]) {
    site(x, -5.3);
    const s = x < 4000 ? 1.15 : 0.82;
    const statue = (
      g: THREE.BufferGeometry,
      col: number,
      dx: number,
      dy: number,
      dz: number,
      w: number,
      h: number,
      d: number,
      a = 0,
    ) => add(g, col, dx * s, dy * s, dz * s, w * s, h * s, d * s, a);
    statue(box, stone, 0, 0, 0, 3.6, 1.2, 2.6);
    statue(box, lapis, 0, 0.7, 0, 3.4, 0.28, 2.5);
    statue(drum, stone, 0, 2.2, 0, 2.35, 2.9, 1.86);
    statue(round, jade, 0, 3.1, 0.32, 2.78, 1.65, 1.64);
    statue(round, gold, 0, 3.1, 1.1, 0.63, 0.63, 0.2);
    for (const j of [-1, 1]) {
      statue(box, cream, j * 0.79, 1.72, 0.63, 1, 1.83, 1.42);
      statue(round, stone, j * 1.26, 2.54, 0.84, 0.79, 1.2, 1.1);
      statue(box, lapis, j * 1.07, 4.63, 0, 0.84, 2.8, 1.6, j * 0.15);
      for (let k = 0; k < 6; k++)
        statue(box, gold, j * (1.21 - 0.055 * k), 3.8 + k * 0.36, 0.83, 0.6, 0.135, 0.13, j * 0.15);
      statue(round, ink, 0.42 * j, 4.95, 0.97, 0.16, 0.31, 0.13);
    }
    statue(round, cream, 0, 4.84, 0, 2.26, 2.32, 2.06);
    statue(round, stone, 0, 4.64, 1, 0.62, 0.55, 0.54);
    statue(round, lapis, 0, 5.77, 0, 2.78, 1.55, 2.37);
    statue(drum, gold, 0, 5.5, 0, 2.71, 0.31, 2.42);
    statue(round, gold, 0, 6.61, 0, 0.54, 0.54, 0.54);
  }
  for (const [x, h] of [
    [-219, 4.4],
    [-142, 6.9],
    [261, 4.5],
    [355, 3.2],
    [820, 5.8],
    [1670, 4.2],
    [2460, 5.5],
    [2730, 3.8],
  ]) {
    site(x, -5.6);
    for (let i = 0; i < 9; i++)
      add(
        drum,
        i % 2 ? 0x96503b : 0xb96439,
        0.011 * i * i,
        ((i + 0.1) * h) / 9,
        0,
        0.44 - i * 0.023,
        h / 8,
        0.42 - i * 0.02,
        -0.17,
      );
    for (const j of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const a = 0.74 - i * 0.54;
        add(
          round,
          [0x52ad69, 0x158e76, 0x196555][i],
          0.8 + j * 0.88,
          h + Math.sin(a) * 0.84,
          0,
          2.23,
          0.44,
          0.72,
          a * j,
        );
        add(
          point,
          [0x91c960, 0x42ad6b, 0x307451][i],
          0.8 + j * 1.98,
          h + Math.sin(a) * 1.55 - 0.38,
          0,
          0.47,
          1.28,
          0.5,
          -j * (2.31 - a),
        );
        add(round, 0xd96230, 0.8 + j * 0.25, h - 0.33 - i * 0.14, 0.34, 0.21, 0.32, 0.19);
      }
  }
  // A pair of fennecs hiding among pots of desert flowers.
  for (const x of [710, 2820]) {
    site(x, -4.1);
    add(round, stone, 0, 0.49, 0, 1.15, 0.95, 0.78);
    add(round, cream, -0.19, 0.94, 0.16, 1.16, 0.86, 0.84);
    add(round, stone, 0.69, 0.44, 0.15, 1.12, 0.37, 0.39, 0.46);
    add(round, ink, 1.17, 0.68, 0.15, 0.24, 0.19, 0.29, 0.46);
    for (const j of [-1, 1]) {
      add(point, stone, -0.19 + j * 0.41, 1.49, 0.15, 0.64, 1.07, 0.47, -j * 0.33);
      add(point, 0xe88168, -0.19 + j * 0.42, 1.48, 0.26, 0.42, 0.77, 0.38, -j * 0.33);
      add(round, ink, -0.19 + j * 0.237, 0.97, 0.56, 0.105, 0.145, 0.11);
    }
    add(round, ink, -0.204, 0.83, 0.58, 0.17, 0.1, 0.11);
    for (const j of [-1, 1]) {
      add(drum, 0xc05639, j * 1.56, 0.33, 0, 0.8, 0.82, 0.8);
      add(drum, jade, j * 1.56, 0.69, 0, 0.91, 0.16, 0.91);
      for (let k = -2; k <= 2; k++) {
        add(round, 0x518f4f, j * 1.56 + k * 0.19, 0.98, 0.1, 0.19, 0.78, 0.21, -k * 0.55);
        add(round, k % 2 ? gold : 0xf64e4b, j * 1.56 + k * 0.24, 1.39 - k * k * 0.073, 0.1, 0.26, 0.26, 0.28);
      }
    }
  }
  // Camp rugs, awning and pack camel.
  site(250, -4.1);
  for (let i = -4; i <= 4; i++) {
    const col = i % 2 ? 0xc9433c : cream;
    add(box, col, i * 0.47, 2.52, 0.2, 0.48, 0.18, 2.33);
    add(round, col, i * 0.47, 2.36, 1.33, 0.48, 0.58, 0.22);
    add(box, i % 2 ? jade : lapis, i * 0.47, 0.08, 0.2, 0.47, 0.09, 2.32);
  }
  for (const j of [-1, 1]) add(drum, stone, j * 1.96, 1.21, 0, 0.16, 2.5, 0.16);
  site(493, -5.5);
  for (const j of [-1, 1])
    for (const z of [-0.32, 0.32]) {
      add(drum, stone, j * 0.73, 1, z, 0.26, 2, 0.26, j * 0.09);
      add(round, ink, j * 0.84, 0.14, z, 0.41, 0.28, 0.35);
    }
  add(round, stone, 0, 1.98, 0, 2.65, 1.25, 1.32);
  add(round, stone, 0.07, 2.45, 0, 1.54, 1.49, 1.1);
  add(box, jade, 0.06, 2.19, 0.61, 1.34, 0.95, 0.15);
  add(box, gold, 0.06, 1.8, 0.71, 1.35, 0.13, 0.1);
  add(round, stone, 1.2, 2.67, 0, 0.69, 2.16, 0.73, -0.41);
  add(round, stone, 1.75, 3.62, 0, 1.15, 0.86, 0.84);
  add(round, cream, 2.15, 3.43, 0.06, 0.88, 0.54, 0.77);
  add(round, ink, 1.78, 3.73, 0.39, 0.14, 0.15, 0.09);
  add(round, stone, 1.41, 4, 0.1, 0.25, 0.56, 0.3, 0.4);
  add(box, ink, 1.8, 3.82, 0.42, 0.32, 0.067, 0.08, -0.16);
  // Recessed gear trains below the playable lane.
  for (const [i, x] of mirage.pyramidSpan.gearXs.entries()) {
    const floor = sim.terrain.heightAt(x);
    site(x, FRONT_Z + 0.012, floor);
    add(box, ink, 0, -5.3, 0, 3.9, 5.7, 0.025);
    add(box, lapis, 0, -8.22, 0, 4.39, 0.32, 0.05);
    add(box, gold, 0, -8.15, 0.04, 4.41, 0.09, 0.035);
    for (const j of [-1, 1]) {
      add(box, lapis, j * 2, -5.3, 0, 0.36, 5.9, 0.04);
      add(box, gold, j * 1.93, -5.3, 0.03, 0.073, 5.95, 0.035);
    }
    cogs.push(
      panel(gear, x, floor + 215, FRONT_Z + 0.045, 3.42),
      panel(gear, x + 52, floor + 301, FRONT_Z + 0.055, 1.66),
    );
    site(x + (i % 2 ? 142 : 165), -5.7);
    add(box, stone, 0, 0.17, 0, 2.4, 2.7, 1.72);
    add(box, lapis, 0, 1.51, 0, 2.59, 0.42, 1.91);
    add(box, gold, 0, 1.78, 0, 2.74, 0.13, 2);
    add(drum, cream, 0, 2.66, 0, 1.12, 1.72, 1.15);
    add(drum, jade, 0, 3.48, 0, 1.32, 0.34, 1.31);
    add(drum, gold, 0, 3.7, 0, 1.51, 0.12, 1.51);
    add(round, lapis, 0, 4.08, 0, 1.18, 1.15, 1.18);
    add(round, gold, 0, 4.08, 0.53, 0.68, 0.68, 0.18);
    add(point, gold, 0, 4.81, 0, 0.39, 0.62, 0.4);
  }
  // Backlit crystal channels run through the chamber when a mirror locks.
  const channels = mirage.mirrors.map((mirror) => {
    const lit = new THREE.MeshBasicMaterial({ color: 0x70ffee, transparent: true, depthWrite: false });
    owned.push(lit);
    const tracks = new THREE.InstancedMesh(box, lit, 28);
    owned.push(tracks);
    root.add(tracks);
    tracks.position.set(toX(mirror.crystalX), toY(mirror.crystalY), -4.2);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const mark = pose;
        mark.position.set(sign * (i * 0.54 + 0.73), 0.82 * Math.min(1, i / 3), 0);
        mark.scale.set(0.38, 0.065, 0.09);
        mark.rotation.z = sign * (i < 3 ? 0.46 : 0);
        mark.updateMatrix();
        tracks.setMatrixAt(i + (sign > 0 ? 14 : 0), mark.matrix);
      }
    }
    return { tracks, lit };
  });
  const orbits: THREE.Mesh[] = [];

  const frost = panel(calendar, mirage.hourglass.spoutX, mirage.hourglass.spoutY - 92, -3.2, 7.2);
  frost.material = calendar.clone();
  frost.material.color.setHex(0x7efaff);
  owned.push(frost.material);
  const gateLight = makeGlowMesh(8, 0x55f7f6, 0.48);
  gateLight.position.set(toX(7075), toY(4210), -4);
  owned.push(gateLight.material);
  root.add(gateLight);
  const corona = makeGlowMesh(29, 0xffaa56, 0.55);
  corona.position.set(toX(11940), toY(2400), -13);
  owned.push(corona.material);
  root.add(corona);
  for (let i = 0; i < 3; i++) {
    const ring = panel(calendar, 11910, 2460, -13 + i, 17 - i * 2.6);
    orbits.push(ring);
    const planetMat = new THREE.MeshLambertMaterial({ color: [0xffba59, 0x4ecdd2, 0xe78caf][i] });
    owned.push(planetMat);
    const planet = new THREE.Mesh(round, planetMat);
    planet.scale.set(0.074, 0.074, 1.1);
    planet.position.x = 0.44;
    ring.add(planet);
  }
  const stair = new THREE.Group();
  root.add(stair);
  const stairMat = new THREE.MeshBasicMaterial({
    color: 0xffe594,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  });
  owned.push(stairMat);
  for (let i = 0; i < 14; i++) {
    const tread = new THREE.Mesh(box, stairMat);
    tread.position.set(toX(12130) + i * 0.64, toY(2570) + i * 0.57, -6 - i * 0.37);
    tread.scale.set(2.2, 0.27, 1.6);
    stair.add(tread);
  }
  for (const { geo, poses, colors } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geo, solid, poses.length);
    poses.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(colors[i]));
    });
    root.add(mesh);
    owned.push(mesh);
  }
  return {
    update(run: MirageRun, t: number, now: number) {
      const lit = (i: number) => run.mirrors[i].crystalCharged || run.mirrors[i].updraftActiveUntil > now;
      const aligned = lit(1);
      frost.visible = run.hourglass.frozen;
      gateLight.visible = lit(0);
      channels.forEach(({ tracks, lit: material }, i) => {
        tracks.visible = lit(i);
        material.opacity = 0.64 + 0.26 * Math.sin(t * 4);
      });
      stair.visible = aligned || sim.won;
      corona.material.opacity = aligned ? 0.91 : 0.46;
      calendar.color.setHex(aligned ? 0xfff6af : 0xb5909e);
      for (let i = 0; i < orbits.length; i++) {
        const a = aligned ? 0 : Math.sin(t * 0.23 + i * 2) * 0.92;
        orbits[i].rotation.set(a * 0.54, a * 0.69 + i * 0.12, t * (i % 2 ? -0.14 : 0.09) + i * 2.15);
      }
      for (let i = 0; i < cogs.length; i++) {
        cogs[i].rotation.z = (i % 2 ? -0.28 : 0.14) * t;
      }
    },
    dispose() {
      for (const resource of owned) resource.dispose();
    },
  };
}
