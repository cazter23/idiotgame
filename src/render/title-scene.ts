import * as THREE from 'three';
import { bakeStatic } from './bake';
import { makeGary } from './gary-model';
import { makeContactShadow, part, toon } from './materials';
import { makeCampTent, makeCloud, makeBush, makeRock, makeTree } from './models';

function place<T extends THREE.Object3D>(parent: THREE.Object3D, item: T, x: number, y: number, z: number) {
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function marmot() {
  const root = new THREE.Group();
  const fur = 0xc47438,
    cream = 0xffd493,
    ink = 0x342032;
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  function oval(
    parent: THREE.Group,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge = true,
  ) {
    const mesh = place(parent, part(sphere, color, { outline: edge ? 0.012 : false }), x, y, z);
    mesh.scale.set(w, h, d);
    return mesh;
  }
  oval(root, fur, 0, 0.32, -0.03, 0.19, 0.31, 0.18);
  oval(root, cream, 0, 0.32, 0.06, 0.16, 0.25, 0.13, false);
  oval(root, 0x965032, 0, 0.16, -0.28, 0.11, 0.12, 0.29).rotation.x = 0.27;
  const head = place(root, new THREE.Group(), 0, 0.61, 0.045);
  oval(head, fur, 0, 0, 0, 0.216, 0.19, 0.18);
  oval(head, cream, 0, -0.055, 0.12, 0.16, 0.1, 0.11, false);
  oval(head, ink, 0, -0.01, 0.23, 0.047, 0.031, 0.025, false);
  oval(head, ink, 0, -0.086, 0.212, 0.041, 0.04, 0.012, false);
  const arms = [-1, 1].map((side) => {
    oval(root, 0x834128, 0.105 * side, 0.048, 0.074, 0.087, 0.05, 0.14);
    oval(head, fur, 0.163 * side, 0.114, -0.04, 0.071, 0.074, 0.05);
    oval(head, 0x884029, 0.163 * side, 0.114, -0.006, 0.04, 0.045, 0.024, false);
    oval(head, 0xffffff, 0.081 * side, 0.046, 0.152, 0.065, 0.076, 0.044);
    oval(head, ink, 0.081 * side + 0.017, 0.065, 0.191, 0.026, 0.036, 0.015, false);
    const arm = place(root, new THREE.Group(), side * 0.144, 0.406, 0.09);
    oval(arm, fur, 0, -0.167, 0, 0.053, 0.212, 0.057);
    oval(arm, 0x8f4824, 0, -0.354, 0, 0.055, 0.064, 0.059, false);
    return arm;
  });
  root.rotation.y = 1.23;
  return { root, head, arms };
}

// Broken snow lines across the front ridges of a distant peak.
function mountain(light: number, shade: number, ownedMaterials: Set<THREE.Material>) {
  const vertices: number[] = [],
    colors: number[] = [];
  const apex = new THREE.Vector3(0, 0, 0);
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: number) {
    vertices.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    const rgb = new THREE.Color(color).toArray();
    colors.push(...rgb, ...rgb, ...rgb);
  }
  let foot = new THREE.Vector3(-1.25, -1, 0);
  let snow = foot.clone().multiplyScalar(0.4);
  const line = [0.23, 0.45, 0.29, 0.53, 0.32, 0.38, 0.22, 0.47, 0.3, 0.41];
  line.forEach((height, i) => {
    const end = new THREE.Vector3((i - 4) * 0.25, -1, i % 2 ? 0.4 : 0.1);
    const cap = end.clone().multiplyScalar(height);
    cap.x += 0.047 * Math.sin(i * 8);
    cap.y *= 0.86;
    const lit = i % 2 === 0;
    face(apex, snow, cap, lit ? 0xfffdf1 : 0xc7e8fc);
    face(snow, foot, end, lit ? light : shade);
    face(snow, end, cap, lit ? light : shade);
    foot = end;
    snow = cap;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  ownedMaterials.add(mat);
  return new THREE.Mesh(geo, mat);
}

/** Painterly clay-and-cobble face matching the in-game cliffPrint cutaway treatment. */
function cliffPrintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const shade = c.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, '#b9815d');
  shade.addColorStop(0.28, '#9e7558');
  shade.addColorStop(0.72, '#7e6352');
  shade.addColorStop(1, '#4b3b35');
  c.fillStyle = shade;
  c.fillRect(0, 0, 512, 256);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Wavy sediment strata.
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? 'rgba(255, 210, 160, 0.12)' : 'rgba(45, 26, 30, 0.16)';
    c.beginPath();
    c.moveTo(0, 18 + i * 38);
    for (let x = 0; x <= 512; x += 32) {
      c.lineTo(x, 18 + i * 38 + 9 * Math.sin(x * 0.018 + i * 1.7) + 4 * Math.sin(x * 0.06 + i));
    }
    c.lineTo(512, 256);
    c.lineTo(0, 256);
    c.closePath();
    c.fill();
  }

  // Faceted painted cobbles and soil flecks.
  for (let i = 0; i < 85; i++) {
    const x = rand() * 512;
    const y = 12 + rand() * 236;
    const r = 2.5 + rand() * 11;
    const sides = 5 + Math.floor(rand() * 3);
    const light = rand() > 0.48;
    c.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + rand() * 0.25;
      const rr = r * (0.72 + rand() * 0.34);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.62;
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = light ? 'rgba(255, 214, 166, 0.2)' : 'rgba(48, 28, 30, 0.24)';
    c.fill();
  }

  // Hanging soil roots under the top lip.
  c.lineCap = 'round';
  for (let x = 18; x < 512; x += 42 + rand() * 60) {
    const h = 18 + rand() * 34;
    c.strokeStyle = 'rgba(60, 30, 28, 0.48)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x - 4, h * 0.55);
    c.lineTo(x + 3, h);
    c.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function cliff(ownedMaterials: Set<THREE.Material>, ownedTextures: Set<THREE.Texture>) {
  const group = new THREE.Group();
  const rim = [
    [-2.56, -3],
    [-1, -3],
    [0.98, -1.5],
    [1.53, -0.35],
    [1.32, 0.44],
    [0.7, 0.78],
    [-0.2, 0.92],
    [-1, 1.22],
    [-2.1, 1.28],
    [-2.75, 1.75],
    [-3.19, 1.42],
    [-2.96, 0.32],
  ];
  const shape = new THREE.Shape(rim.map(([x, z]) => new THREE.Vector2(x, -z)));
  function layer(depth: number, y: number, color: number) {
    const slab = part(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), color, { outline: 0.014 });
    slab.rotation.x = -Math.PI / 2;
    slab.receiveShadow = true;
    return place(group, slab, 0, y - depth, 0);
  }
  layer(0.12, 0, 0x97d63d);
  // Split each face into uneven facets, sloping the bluff back below the lip.
  const points: number[] = [],
    uvs: number[] = [];
  const push = (p: number[]) => {
    points.push(p[0], p[1], p[2]);
    uvs.push(((p[0] + 3.2) / 5) * 2.2, (p[1] + 2.4) / 2.4);
  };
  for (let i = 0; i < rim.length; i++) {
    const [x, z] = rim[i],
      [u, v] = rim[(i + 1) % rim.length];
    const a = [x, -0.1, z],
      b = [u, -0.1, v];
    const c = [x * 0.72 - 0.88, -2.4, z * 0.7],
      d = [u * 0.72 - 0.88, -2.4, v * 0.7];
    const mid = [(x + u) / 2 - 0.18, -0.47 + 0.17 * Math.sin(i * 7), (z + v) / 2 + 0.22];
    for (const p of [a, b, mid, a, mid, c, c, mid, d, mid, b, d]) push(p);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  // Clone the cached 3-step toon material so the title cliff uses the same cel ramp as gameplay.
  const cliffMat = toon(0xffffff).clone();
  const cliffMap = cliffPrintTexture();
  cliffMat.map = cliffMap;
  cliffMat.side = THREE.DoubleSide;
  ownedMaterials.add(cliffMat);
  ownedTextures.add(cliffMap);
  group.add(new THREE.Mesh(geo, cliffMat));
  return group;
}

export class TitleScene {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-5, 5, 2.5, -2.5, 0.1, 80);
  private stage = new THREE.Group();
  private backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  /** GPU resources owned exclusively by this diorama (shared material caches are left untouched). */
  private ownedMaterials = new Set<THREE.Material>();
  private ownedTextures = new Set<THREE.Texture>();
  private retainedGeometries = new Set<THREE.BufferGeometry>();
  private sky = new THREE.Group();
  private sun = new THREE.Group();
  private peak = mountain(0x85bce7, 0x5895d1, this.ownedMaterials);
  private clouds: THREE.Group[] = [];
  private gary = makeGary();
  private friend = marmot();
  private time = 0;
  private disposed = false;

  constructor() {
    const { scene, camera, sky, stage, sun, gary, friend } = this;
    this.ownedMaterials.add(this.backdrop.material as THREE.Material);
    scene.add(camera, stage, new THREE.HemisphereLight(0xfff9f0, 0xc7d6ff, 1.68));
    const key = place(scene, new THREE.DirectionalLight(0xffedcf, 2.12), 4, 7, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.014;
    key.shadow.bias = -0.0003;
    camera.position.set(0, 3.1, 10);
    camera.lookAt(0, 1.29, 0);
    camera.add(sky);
    const gradient = this.backdrop.geometry;
    const top = new THREE.Color(0x58bafa).toArray(),
      bottom = new THREE.Color(0xfffce1).toArray();
    gradient.setAttribute('color', new THREE.Float32BufferAttribute([...top, ...top, ...bottom, ...bottom], 3));
    place(sky, this.backdrop, 0, 0, -60);
    sky.add(this.peak, sun);
    for (let i = 0; i < 8; i++) {
      const m = mountain(0xb5ddf4, 0x95c5ed, this.ownedMaterials);
      place(sky, m, (i - 3) * 2.6, 0.35 + 0.65 * Math.cos(i * 4), -44 - i * 0.9).scale.set(4, 4.8, 3);
    }
    // Low foothills break up the long slopes behind the ledge.
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0x78b5cd : 0x8bc6dd });
      this.ownedMaterials.add(mat);
      const hill = new THREE.Mesh(new THREE.DodecahedronGeometry(1), mat);
      hill.rotation.z = 0.32 * Math.sin(i * 24);
      place(sky, hill, (i - 3) * 2, -3.2 + 0.38 * Math.sin(i * 5), -30 + i).scale.set(2.4, 1.98, 1);
    }
    const gold = new THREE.MeshBasicMaterial({ color: 0xffdb57 });
    this.ownedMaterials.add(gold);
    for (let i = 1; i <= 12; i++) {
      const glow = new THREE.MeshBasicMaterial({
        color: 0xffef96,
        transparent: true,
        opacity: 0.066,
        depthWrite: false,
      });
      this.ownedMaterials.add(glow);
      place(sun, new THREE.Mesh(new THREE.CircleGeometry(0.26 + i * 0.03, 48), glow), 0, 0, -0.1);
    }
    sun.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 24), gold));
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      const ray = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, i % 2 ? 0.12 : 0.22), gold);
      place(sun, ray, -0.46 * Math.sin(a), 0.46 * Math.cos(a), 0).rotation.z = a;
    }
    for (let i = 0; i < 5; i++)
      this.clouds.push(
        place(sky, makeCloud(0.25 + 0.05 * (i % 3), i), 0, [1.84, 1.46, -0.55, -1.72, -0.9][i], -23 - i),
      );
    this.clouds.forEach((c) => {
      c.scale.x *= 2.1;
      // Cloud meshes reuse the preloaded asset cache's geometries/materials; keep them alive.
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) this.retainedGeometries.add(m.geometry);
      });
    });
    const decor = new THREE.Group();
    decor.add(cliff(this.ownedMaterials, this.ownedTextures));
    const tent = place(decor, makeCampTent(), -1.53, 0, -0.95);
    tent.scale.setScalar(0.5);
    tent.rotation.y = 0.63;
    for (const [x, size, variant] of [
      [-2.11, 0.69, 1],
      [-1.65, 0.45, 2],
      [-1.22, 0.58, 0],
      [-2.52, 0.4, 2],
    ]) {
      place(decor, makeTree(size, 0.4, 'pine', variant, { outline: false }), x, 0, -2.28);
    }
    for (const [x, z, size] of [
      [-2.31, -0.35, 0.62],
      [-0.82, -1, 0.45],
      [-2.54, 0.18, 0.42],
    ]) {
      place(decor, makeBush(size, true), x, 0, z);
    }
    for (const [x, z, size] of [
      [-0.88, 0.77, 0.35],
      [-0.58, 0.7, 0.18],
      [0.6, 0.49, 0.13],
      [-2.31, 0.98, 0.28],
    ]) {
      place(decor, makeRock(size, false, 2), x, 0, z).scale.y *= 0.65;
    }
    const blade = new THREE.ConeGeometry(0.026, 0.16, 4);
    const petal = new THREE.SphereGeometry(0.024, 6, 4);
    for (let i = 0; i < 17; i++) {
      const x = 1.28 - i * 0.259,
        z = 0.33 + i * 0.086 + 0.092 * Math.sin(i * 4);
      for (let j = -1; j <= 1; j++) {
        const grass = part(blade, j ? 0x418033 : 0x69a828, { outline: false, castShadow: false });
        place(decor, grass, x + 0.04 * j, 0.047, z).rotation.z = -0.63 * j + 0.24 * Math.cos(i);
        grass.scale.y = 0.68 + 0.3 * Math.sin(4 * i + j);
      }
      if (i % 5 === 4 || i === 10) {
        const flower = place(decor, new THREE.Group(), x, 0.124, z);
        for (let k = 0; k < 5; k++) {
          const a = (k * 2 * Math.PI) / 5;
          place(flower, part(petal, 0xfffcea, { outline: false }), 0.033 * Math.sin(a), 0.033 * Math.cos(a), 0);
        }
        place(flower, part(petal, 0xffb612, { outline: false }), 0, 0, 0.018);
      }
    }
    const bakedDecor = bakeStatic(decor);
    blade.dispose();
    petal.dispose();
    stage.add(bakedDecor, gary.root, friend.root);
    // Gary shares module-level geometries and outlineGeoCache buffers with gameplay GaryView/SouvenirView.
    gary.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) this.retainedGeometries.add(m.geometry);
    });
    const friendShadow = place(stage, makeContactShadow(0.72, 0.39), 0, 0.009, 0);
    const garyShadow = place(stage, makeContactShadow(0.41, 0.29), 1, 0.009, -0.09);
    // Contact-shadow geometry/material are shared with the gameplay scene.
    this.retainedGeometries.add(friendShadow.geometry);
    this.retainedGeometries.add(garyShadow.geometry);
    friend.root.position.set(1, 0, -0.09);
    gary.body.rotation.y = 1.22;
    gary.hipL.rotation.x = 0.33;
    gary.hipR.rotation.x = -0.32;
    gary.teeth.visible = true;
    gary.mouth.scale.y = 0.94;
    gary.pupilL.position.y += 0.016;
    gary.pupilR.position.y += 0.016;
  }

  /** Free every GPU resource owned by the title diorama (called when gameplay starts). */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const geometries = new Set<THREE.BufferGeometry>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry && !this.retainedGeometries.has(mesh.geometry)) geometries.add(mesh.geometry);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of this.ownedMaterials) material.dispose();
    for (const texture of this.ownedTextures) texture.dispose();
    this.scene.traverse((obj) => {
      const light = obj as THREE.Light;
      if (light.isLight && 'shadow' in light) (light as THREE.DirectionalLight).shadow.dispose();
    });
    this.ownedMaterials.clear();
    this.ownedTextures.clear();
    this.retainedGeometries.clear();
    this.scene.clear();
  }

  render(renderer: THREE.WebGLRenderer, dt: number) {
    if (this.disposed) return;
    const { camera, sky, stage, sun, gary: g, friend: f } = this;
    const canvas = renderer.domElement;
    const aspect = canvas.width / canvas.height;
    const h = Math.max(5, 7.45 / aspect),
      w = h * aspect;
    this.time += dt;
    const t = this.time;
    camera.left = -w / 2;
    camera.right = w / 2;
    camera.top = h / 2;
    camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
    sky.scale.set(h / 5, h / 5, 1);
    this.backdrop.scale.set(5 * aspect, 5, 1);
    stage.position.set(w * 0.155 + 0.022 * Math.sin(t * 0.65), -(h - 5) * 0.2, 0);
    sun.position.set(5 * aspect * 0.37, 1.84, -31);
    sun.rotation.z = t * 0.05;
    this.peak.position.set(5 * aspect * 0.37, 1.46, -37);
    this.peak.scale.set(4.4, 4.85, 3);
    this.clouds.forEach((cloud, i) => {
      cloud.position.x = 5 * aspect * [-0.01, -0.46, 0.46, 0.39, -0.29][i] + 0.48 * Math.sin(t * 0.14 + i);
    });

    // Gary strains a little too hard, wobbles, then checks who was watching.
    const beat = t % 12;
    const pulse = (center: number, width: number) => Math.exp(-(((beat - center) / width) ** 2));
    const stretch = pulse(4, 1.1);
    const wobble = pulse(6, 0.6) * Math.sin(beat * 9);
    const glance = pulse(8, 1);
    g.root.position.y = 0.363 + 0.035 * stretch;
    g.torso.rotation.x = 0.37 + 0.1 * stretch + 0.14 * wobble - 0.24 * glance;
    g.head.rotation.x = -1.04 + 0.05 * Math.sin(t * 2) + 1.29 * glance;
    g.head.rotation.y = -0.36 + 0.26 * glance;
    g.shoulderL.rotation.x = -2.33 - 0.2 * stretch + 1.56 * glance;
    g.shoulderR.rotation.x = -2.69 - 0.16 * stretch + 1.7 * glance;
    g.shoulderL.rotation.z = 0.13;
    g.shoulderR.rotation.z = 0.31;
    g.elbowL.rotation.x = -0.1;
    g.elbowR.rotation.x = -0.13;
    const blink = 1 - 0.96 * (pulse(2.2, 0.076) + pulse(6.7, 0.08) + pulse(9.2, 0.09));
    g.eyeL.scale.y = g.eyeR.scale.y = g.pupilL.scale.y = g.pupilR.scale.y = blink;
    g.hat.rotation.x = wobble * 0.25;
    const copy = pulse(8.5, 1);
    f.head.rotation.x = -0.49 + 0.5 * copy + 0.06 * Math.sin(t * 3);
    f.head.rotation.y = -0.39 - 1.6 * copy;
    f.arms.forEach((arm, i) => {
      arm.rotation.x = -2.08 - i * 0.28 - 0.42 * pulse(4.5, 1.1) + 1.93 * copy;
    });
    renderer.render(this.scene, camera);
  }
}
