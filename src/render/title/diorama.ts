import * as THREE from 'three';
import { bakeStatic } from '../bake';
import type { GaryRig } from '../gary-model';
import { makeContactShadow, part, toon } from '../materials';
import { makeBush, makeCampTent, makeCloud, makeMarmot, makeRock, makeTree } from '../models';
import { TitleProps } from '../title-props';

function place<T extends THREE.Object3D>(parent: THREE.Object3D, item: T, x: number, y: number, z: number) {
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

// Tapered brush-stroke curl, matching the in-game wind streaks in fx.ts.
const windRibbon = new THREE.Shape();
windRibbon.moveTo(-1.3, 0);
windRibbon.bezierCurveTo(-0.4, 0.04, 0.75, -0.25, 0.72, 0.1);
windRibbon.bezierCurveTo(0.7, 0.35, 0.35, 0.26, 0.51, 0.1);
windRibbon.bezierCurveTo(0.24, 0.26, 0.7, 0.46, 0.78, 0.14);
windRibbon.bezierCurveTo(0.88, -0.34, -0.1, -0.1, -1.3, 0);
export const WIND_RIBBON_GEO = new THREE.ShapeGeometry(windRibbon);

// Shared module-level geometry for title-stage sparkles (never disposed on TitleScene teardown).
export const STAGE_SPARKLE_GEO = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.028 : 0.095;
    const a = (i / 8) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
})();

/** Golden god-sparkle that hovers at the cursor while Gary and the marmot watch it. */
export function makeGodSparkle(ownedMaterials: Set<THREE.Material>) {
  const group = new THREE.Group();
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffc83d,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    depthTest: false,
  });
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xffef9a,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfffbe0,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  ownedMaterials.add(haloMat);
  ownedMaterials.add(starMat);
  ownedMaterials.add(coreMat);

  const ray = 0.115,
    waist = 0.032;
  const starShape = new THREE.Shape();
  starShape.moveTo(0, ray);
  starShape.lineTo(waist, waist);
  starShape.lineTo(ray, 0);
  starShape.lineTo(waist, -waist);
  starShape.lineTo(0, -ray);
  starShape.lineTo(-waist, -waist);
  starShape.lineTo(-ray, 0);
  starShape.lineTo(-waist, waist);
  starShape.closePath();

  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), haloMat);
  halo.position.z = -0.01;
  halo.renderOrder = 9;
  const star = new THREE.Mesh(new THREE.ShapeGeometry(starShape), starMat);
  star.position.z = 0.01;
  star.renderOrder = 10;
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), coreMat);
  core.position.z = 0.02;
  core.renderOrder = 11;
  group.add(halo, star, core);
  return { group, star, halo };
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

/** Builds and owns the static/animated title diorama environment around Gary and the marmot. */
export class TitleDiorama {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-5, 5, 2.5, -2.5, 0.1, 80);
  readonly stage = new THREE.Group();
  readonly showroom = new THREE.Group();
  readonly backdropTint = new THREE.MeshBasicMaterial({ color: 0xffe6a7 });
  readonly lightRing = new THREE.MeshBasicMaterial({ color: 0xffd958 });
  readonly backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  readonly sky = new THREE.Group();
  readonly sunFace = new THREE.Group();
  readonly shades = new THREE.Group();
  readonly brows = new THREE.Group();
  readonly orbit = new THREE.Group();
  readonly borrowedHat = new THREE.Group();
  readonly sun = new THREE.Group();
  readonly peak: THREE.Mesh;
  readonly clouds: THREE.Group[] = [];
  readonly friend = makeMarmot();
  props!: TitleProps;
  tent!: THREE.Group;
  camp!: THREE.Object3D;
  sparkle!: THREE.Group;
  sparkleStar!: THREE.Mesh;
  sparkleHalo!: THREE.Mesh;

  constructor(
    private readonly ownedMaterials: Set<THREE.Material>,
    private readonly ownedTextures: Set<THREE.Texture>,
    private readonly retainedGeometries: Set<THREE.BufferGeometry>,
  ) {
    this.peak = mountain(0x85bce7, 0x5895d1, this.ownedMaterials);
  }

  build(gary: GaryRig) {
    const { scene, camera, sky, stage, sun, friend, ownedMaterials, retainedGeometries } = this;
    this.props = new TitleProps(stage, sky, ownedMaterials, retainedGeometries);
    ownedMaterials.add(this.backdrop.material as THREE.Material);
    scene.add(camera, stage, new THREE.HemisphereLight(0xfff9f0, 0xc7d6ff, 1.68));
    const key = place(scene, new THREE.DirectionalLight(0xffedcf, 2.12), 4, 7, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.014;
    key.shadow.bias = -0.0003;
    camera.position.set(0, 3.1, 10);
    camera.lookAt(0, 1.29, 0);
    camera.add(sky);
    const sparkle = makeGodSparkle(ownedMaterials);
    this.sparkle = sparkle.group;
    this.sparkleStar = sparkle.star;
    this.sparkleHalo = sparkle.halo;
    this.sparkle.visible = false;
    scene.add(this.sparkle);
    retainedGeometries.add(WIND_RIBBON_GEO);
    retainedGeometries.add(STAGE_SPARKLE_GEO);
    const gradient = this.backdrop.geometry;
    const top = new THREE.Color(0x58bafa).toArray(),
      bottom = new THREE.Color(0xfffce1).toArray();
    gradient.setAttribute('color', new THREE.Float32BufferAttribute([...top, ...top, ...bottom, ...bottom], 3));
    place(sky, this.backdrop, 0, 0, -60);
    sky.add(this.peak, sun);
    for (let i = 0; i < 8; i++) {
      const m = mountain(0xb5ddf4, 0x95c5ed, ownedMaterials);
      place(sky, m, (i - 3) * 2.6, 0.35 + 0.65 * Math.cos(i * 4), -44 - i * 0.9).scale.set(4, 4.8, 3);
    }
    // Low foothills break up the long slopes behind the ledge.
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0x78b5cd : 0x8bc6dd });
      ownedMaterials.add(mat);
      const hill = new THREE.Mesh(new THREE.DodecahedronGeometry(1), mat);
      hill.rotation.z = 0.32 * Math.sin(i * 24);
      place(sky, hill, (i - 3) * 2, -3.2 + 0.38 * Math.sin(i * 5), -30 + i).scale.set(2.4, 1.98, 1);
    }
    const gold = new THREE.MeshBasicMaterial({ color: 0xffdb57 });
    ownedMaterials.add(gold);
    for (let i = 1; i <= 12; i++) {
      const glow = new THREE.MeshBasicMaterial({
        color: 0xffef96,
        transparent: true,
        opacity: 0.066,
        depthWrite: false,
      });
      ownedMaterials.add(glow);
      place(sun, new THREE.Mesh(new THREE.CircleGeometry(0.26 + i * 0.03, 48), glow), 0, 0, -0.1);
    }
    const sunInk = new THREE.MeshBasicMaterial({ color: 0x302237 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xbdf6ff });
    ownedMaterials.add(sunInk);
    ownedMaterials.add(shine);
    sun.add(this.sunFace);
    this.sunFace.add(this.brows, this.shades);
    for (const side of [-1, 1]) {
      place(this.sunFace, new THREE.Mesh(new THREE.SphereGeometry(0.027), sunInk), side * 0.09, 0.02, 0.25);
      place(this.brows, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.024, 0.02), sunInk),
        side * 0.09, 0.09, 0.26).rotation.z = side * 0.4;
      place(this.shades, new THREE.Mesh(new THREE.CircleGeometry(0.097, 18), sunInk),
        side * 0.108, 0.01, 0.29).scale.y = 0.81;
      place(this.shades, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.074, 0.01), shine),
        side * 0.108 - 0.03, 0.023, 0.30).rotation.z = -0.55;
    }
    place(this.shades, new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.032, 0.02), sunInk), 0, 0.056, 0.29);
    place(this.sunFace, new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 6, 16, Math.PI), sunInk),
      0, -0.065, 0.258).rotation.z = Math.PI;
    const amber = new THREE.MeshBasicMaterial({ color: 0xffa000 });
    ownedMaterials.add(amber);
    stage.add(this.orbit, this.borrowedHat);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      place(this.orbit, new THREE.Mesh(STAGE_SPARKLE_GEO, amber),
        Math.cos(angle) * 0.57, 0.055 * (i % 2), Math.sin(angle) * 0.57);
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
        if (m.isMesh) retainedGeometries.add(m.geometry);
      });
    });
    const decor = new THREE.Group();
    decor.add(cliff(ownedMaterials, this.ownedTextures));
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
    // The tent stays its own stage child so gusts can lean and squash it without re-baking the camp.
    const tent = makeCampTent();
    place(stage, tent, -1.53, 0, -0.95).scale.setScalar(0.5);
    tent.rotation.y = 0.63;
    tent.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) retainedGeometries.add(m.geometry);
    });
    this.tent = tent;
    stage.add(bakedDecor, gary.root, friend.root);
    this.camp = bakedDecor;
    ownedMaterials.add(this.backdropTint);
    ownedMaterials.add(this.lightRing);
    const ink = new THREE.MeshBasicMaterial({ color: 0x23334b });
    const ivory = new THREE.MeshBasicMaterial({ color: 0xfff6db });
    ownedMaterials.add(ink);
    ownedMaterials.add(ivory);
    // Concentric enamel disks frame the silhouette without changing the title camera.
    for (const [radius, z, mat] of [[1.67, -1.64, ink], [1.63, -1.63, ivory], [1.55, -1.62, this.backdropTint]] as const) {
      const disk = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), mat);
      disk.position.set(-0.23, 1.03, z);
      this.showroom.add(disk);
    }
    const glint = new THREE.OctahedronGeometry(1);
    for (const [x,y] of [[-1.28,1.55],[-0.99,1.92],[0.75,1.72],[0.97,1.37],[0.82,0.54]]) {
      const gem = new THREE.Mesh(glint, ivory);
      gem.position.set(x, y, -1.54);
      gem.scale.set(0.059, 0.126, 0.04);
      this.showroom.add(gem);
    }
    for (const [radius, y, mat] of [[1.4,-0.24,ink], [1.38,-0.17,this.lightRing], [1.38,-0.09,ink], [1.34,-0.052,ivory]] as const) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.1, 48), mat);
      base.position.set(-0.24, y, 0);
      this.showroom.add(base);
    }
    this.showroom.visible = false;
    stage.add(this.showroom);
    // Gary shares module-level geometries and outlineGeoCache buffers with gameplay GaryView/SouvenirView.
    gary.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) retainedGeometries.add(m.geometry);
    });
    const friendShadow = place(stage, makeContactShadow(0.72, 0.39), 0, 0.009, 0);
    const garyShadow = place(stage, makeContactShadow(0.41, 0.29), 1, 0.009, -0.09);
    // Contact-shadow geometry/material are shared with the gameplay scene.
    retainedGeometries.add(friendShadow.geometry);
    retainedGeometries.add(garyShadow.geometry);
    friend.root.position.set(1, 0, -0.09);
    friend.root.rotation.y = 1.23;
  }

  /** Frees the GPU resources owned by the title diorama while keeping shared caches intact. */
  disposeGpuResources() {
    const geometries = new Set<THREE.BufferGeometry>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      if (mesh.geometry && !this.retainedGeometries.has(mesh.geometry)) geometries.add(mesh.geometry);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of this.ownedMaterials) material.dispose();
    for (const texture of this.ownedTextures) texture.dispose();
    this.scene.traverse((obj) => {
      const light = obj as THREE.Light;
      if (light.isLight && 'shadow' in light) (light as THREE.DirectionalLight).shadow.dispose();
    });
  }
}
