import * as THREE from 'three';
import type { Biome } from '../biomes';
import { toX } from '../coords';
import { toon } from '../materials';
import { seededRng } from '../rng';
import {
  addBakedToGroup,
  type DecorGeos,
  type DecorMats,
  type MidgroundMatFactory,
  type MidgroundTheme,
} from './primitives';

export function addTimberFirLine(
  decor: THREE.Group,
  factory: MidgroundMatFactory,
  geos: DecorGeos,
  minDomain: number,
  ridgeX: number,
  waterfallX: number | undefined,
  terrainAt: (sx: number) => number,
  nearHeight: (sx: number) => number,
): void {
  // A continuous fir line breaks up the straight edges of the extruded ridge.
  // Keep its seed independent from the cabins and cable car.
  const grove = seededRng(823);
  const needles = factory.mgMat(0x234758, { pull: 0.53 });
  for (let sx = minDomain - 500; sx < ridgeX; sx += 21 + grove() * 23) {
    if (waterfallX !== undefined && Math.abs(sx - waterfallX) < 115) continue;
    const y = terrainAt(sx) + nearHeight(sx) - 0.55;
    const h = (1.1 + grove() ** 2 * 2.2) * (0.9 + Math.sin(sx * 0.014) * 0.27);
    const z = -22.8 + grove() * 0.9;
    for (let tier = 0; tier < 3; tier++) {
      const fir = new THREE.Mesh(geos.coneBot, needles);
      const w = h * (0.33 - tier * 0.065);
      fir.scale.set(w, h * 0.42, w);
      fir.position.set(toX(sx), y + h * (0.2 + 0.24 * tier), z);
      decor.add(fir);
    }
  }
}

export function buildTimberCluster(
  geos: DecorGeos,
  mats: DecorMats,
  b: Biome,
  r: () => number,
): THREE.Group {
  // Pacific Northwest Autumn Timber Reserve: flaming multi-lobe maple groves, towering slender redwoods,
  // warm-lit timber bunkhouses/water-towers, and stepped granite monolith bluffs!
  const pick = r();
  const cluster = new THREE.Group();
  const s = 0.95 + r() * 0.68;
  if (b !== 'ridge' && pick < 0.18) {
    if (r() < 0.55) {
      const body = new THREE.Mesh(geos.cabanaBodyGeo, mats.timberWallMat);
      body.scale.set(1.12, 1.05, 0.92);
      body.position.y = 0.72;
      const roof = new THREE.Mesh(geos.cabanaRoofGeo, mats.timberRoofMat);
      roof.scale.set(1.15, 0.95, 1.08);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.44;
      const winL = new THREE.Mesh(geos.emberDotGeo, mats.warmWinMat);
      winL.scale.set(0.72, 0.72, 0.45);
      winL.position.set(-0.34, 0.75, 0.44);
      const winR = new THREE.Mesh(geos.emberDotGeo, mats.warmWinMat);
      winR.scale.set(0.72, 0.72, 0.45);
      winR.position.set(0.34, 0.75, 0.44);
      cluster.add(body, roof, winL, winR);
    } else {
      for (const lx of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(geos.palmTrunkGeo, mats.trunkMat);
        leg.scale.set(1.1, 0.95, 1.1);
        leg.position.set(lx, 0.68, 0);
        cluster.add(leg);
      }
      const tank = new THREE.Mesh(geos.hexSpireGeo, mats.timberWallMat);
      tank.scale.set(1.6, 0.48, 1.6);
      tank.position.y = 1.82;
      const cap = new THREE.Mesh(geos.cabanaRoofGeo, mats.timberRoofMat);
      cap.scale.set(0.86, 0.85, 0.86);
      cap.position.y = 2.58;
      cluster.add(tank, cap);
    }
  } else if (b === 'ridge' || (b === 'alpine' && pick > 0.62)) {
    for (const [ox, hMul, wMul, tilt, dark] of [
      [0, 1.08, 1.05, 0.08, false],
      [-0.78, 0.72, 0.88, -0.22, true],
      [0.74, 0.64, 0.82, 0.26, true],
    ] as const) {
      const tor = new THREE.Mesh(geos.graniteSlabGeo, dark ? mats.graniteDarkMat : mats.graniteMat);
      tor.scale.set(wMul, hMul, wMul * 0.85);
      tor.position.set(ox, hMul * 0.76, 0);
      tor.rotation.set(0, r() * Math.PI, tilt);
      cluster.add(tor);
    }
  } else {
    const count = 2 + Math.floor(r() * 3);
    for (let k = 0; k < count; k++) {
      const sub = new THREE.Group();
      const isRedwood = b === 'alpine' ? r() < 0.62 : r() < 0.38;
      if (isRedwood) {
        const tr = new THREE.Mesh(geos.palmTrunkGeo, mats.trunkMat);
        tr.scale.set(1.25, 1.15, 1.25);
        tr.position.y = 0.78;
        const c1 = new THREE.Mesh(geos.coneBot, mats.redwoodMat);
        c1.scale.set(0.76, 1.28, 0.76);
        c1.position.y = 1.55;
        const c2 = new THREE.Mesh(geos.coneMid, mats.redwoodMat);
        c2.scale.set(0.72, 1.32, 0.72);
        c2.position.y = 2.32;
        const c3 = new THREE.Mesh(geos.coneTop, mats.redwoodMat);
        c3.scale.set(0.68, 1.38, 0.68);
        c3.position.y = 3.05;
        sub.add(tr, c1, c2, c3);
      } else {
        const tr = new THREE.Mesh(geos.trunkGeo, mats.trunkMat);
        tr.scale.set(1.2, 1.85, 1.2);
        tr.position.y = 0.45;
        const leafMat = mats.autumnMapleMats[Math.floor(r() * mats.autumnMapleMats.length)];
        const mainCrown = new THREE.Mesh(geos.mapleCanopyGeo, leafMat);
        mainCrown.scale.set(1.18, 0.92, 0.95);
        mainCrown.position.y = 1.35;
        const sideA = new THREE.Mesh(geos.mapleCanopyGeo, leafMat);
        sideA.scale.set(0.78, 0.72, 0.75);
        sideA.position.set(-0.56, 1.08, 0.14);
        const sideB = new THREE.Mesh(geos.mapleCanopyGeo, leafMat);
        sideB.scale.set(0.74, 0.68, 0.72);
        sideB.position.set(0.54, 1.12, -0.1);
        sub.add(tr, mainCrown, sideA, sideB);
      }
      const subS = 0.8 + r() * 0.55;
      sub.scale.setScalar(subS);
      sub.position.set((k - (count - 1) * 0.5) * 0.95 + (r() - 0.5) * 0.25, -r() * 0.18, (r() - 0.5) * 1.1);
      cluster.add(sub);
    }
  }
  cluster.scale.setScalar(s);
  return cluster;
}

export function buildGlacierCluster(
  geos: DecorGeos,
  mats: DecorMats,
  b: Biome,
  r: () => number,
): THREE.Group {
  const pick = r();
  const cluster = new THREE.Group();
  const s = 0.95 + r() * 0.68;
  if (b !== 'ridge' && pick < 0.2) {
    const walls = new THREE.Mesh(geos.cabanaBodyGeo, mats.chaletWallMat);
    walls.scale.set(1.5, 1.8, 1.35);
    walls.position.y = 0.63;
    const roof = new THREE.Mesh(geos.cabanaRoofGeo, mats.snowCapMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.65, 1.45, 1.15);
    roof.position.y = 1.68;
    cluster.add(walls, roof);
    for (const x of [-0.68, -0.24, 0.24, 0.68]) {
      const win = new THREE.Mesh(geos.cabanaBodyGeo, mats.warmWinMat);
      win.scale.set(0.18, 0.47, 0.08);
      win.position.set(x, 0.95, 0.65);
      cluster.add(win);
    }
  } else if (b === 'ridge' || (b === 'alpine' && pick > 0.46)) {
    for (const [ox, hMul, rMul, tilt, mat] of [
      [0, 1.28, 1.05, 0.14, mats.glacierIceMat],
      [-0.58, 0.92, 0.84, -0.24, mats.glacierIceDeepMat],
      [0.54, 0.82, 0.78, 0.28, mats.glacierIceDeepMat],
      [-0.18, 0.72, 0.65, 0.06, mats.snowCapMat],
    ] as const) {
      const fin = new THREE.Mesh(geos.iceFinGeo, mat);
      fin.scale.set(rMul, hMul, rMul * 0.68);
      fin.position.set(ox, hMul * 1.02, mat === mats.snowCapMat ? 0.14 : 0);
      fin.rotation.set(0, Math.PI / 4 + ox, tilt);
      cluster.add(fin);
    }
  } else {
    const count = 2 + Math.floor(r() * 3);
    const spruceMat = b === 'meadow' ? mats.meadowPineMat : mats.alpinePineMat;
    for (let k = 0; k < count; k++) {
      const tree = new THREE.Group();
      const tr = new THREE.Mesh(geos.trunkGeo, mats.trunkMat);
      tr.position.y = 0.24;
      const c1 = new THREE.Mesh(geos.coneBot, spruceMat);
      c1.position.y = 0.92;
      const s1 = new THREE.Mesh(geos.coneBot, mats.snowCapMat);
      s1.scale.set(0.66, 0.42, 0.66);
      s1.position.y = 1.22;
      const c2 = new THREE.Mesh(geos.coneMid, spruceMat);
      c2.position.y = 1.56;
      const s2 = new THREE.Mesh(geos.coneMid, mats.snowCapMat);
      s2.scale.set(0.64, 0.4, 0.64);
      s2.position.y = 1.84;
      const c3 = new THREE.Mesh(geos.coneTop, spruceMat);
      c3.position.y = 2.18;
      tree.add(tr, c1, s1, c2, s2, c3);
      const ts = 0.82 + r() * 0.58;
      tree.scale.setScalar(ts);
      tree.position.set((k - (count - 1) * 0.5) * 0.88 + (r() - 0.5) * 0.25, -r() * 0.18, (r() - 0.5) * 1.0);
      cluster.add(tree);
    }
    if (b === 'meadow' && r() < 0.35) {
      const pole = new THREE.Mesh(geos.palmTrunkGeo, mats.skiPoleRedMat);
      pole.scale.set(0.45, 0.9, 0.45);
      pole.position.set(1.25, 0.65, 0.4);
      cluster.add(pole);
    }
  }
  cluster.scale.setScalar(s);
  return cluster;
}

export function addGenericDecorAt(
  decor: THREE.Group,
  geos: DecorGeos,
  mats: DecorMats,
  mg: MidgroundTheme,
  b: Biome,
  sx: number,
  y: number,
  z: number,
  r: () => number,
): void {
  if (b === 'meadow' || (b === 'alpine' && r() < 0.55)) {
    const count = mg.landmarkStyle === 'volcanic' ? 2 + Math.floor(r() * 3) : 1 + Math.floor(r() * 3);
    const leafMat = b === 'meadow' ? mats.meadowPineMat : mats.alpinePineMat;
    const usePalms = mg.treeStyle === 'palm' && b === 'meadow';
    const useButtes = mg.treeStyle === 'butte';
    for (let k = 0; k < count; k++) {
      const s = (usePalms ? 1.0 : 0.85) + r() * 0.72;
      const tree = new THREE.Group();
      if (useButtes) {
        const spire = new THREE.Mesh(geos.butteGeo, b === 'alpine' ? mats.alpineCragMat : mats.ridgeCragMat);
        spire.scale.set(0.85 + r() * 0.5, 0.8 + r() * 0.75, 0.85);
        spire.position.y = 0.85;
        tree.add(spire);
      } else if (usePalms) {
        const lean = (r() < 0.5 ? 1 : -1) * (0.14 + r() * 0.12);
        const tr = new THREE.Mesh(geos.palmTrunkGeo, mats.trunkMat);
        tr.scale.set(1.05, 1.18, 1.05);
        tr.position.set(lean * 0.65, 0.84, 0);
        tr.rotation.z = -lean;
        tree.add(tr);
        const crownX = lean * 1.28;
        const crownY = 1.66;
        const hub = new THREE.Mesh(geos.palmLeafGeo, leafMat);
        hub.scale.set(1.05, 0.52, 0.85);
        hub.position.set(crownX, crownY + 0.08, 0);
        tree.add(hub);
        for (let f = 0; f < 4; f++) {
          const leaf = new THREE.Mesh(geos.palmLeafGeo, leafMat);
          const side = f < 2 ? -1 : 1;
          const tier = f % 2;
          leaf.scale.set(1.38 - tier * 0.2, 0.34, 0.62);
          leaf.position.set(crownX + side * (0.58 - tier * 0.1), crownY - 0.06 + tier * 0.18, (tier - 0.5) * 0.22);
          leaf.rotation.z = side * -(0.46 - tier * 0.16);
          tree.add(leaf);
        }
      } else {
        const lean = (r() - 0.5) * 0.1;
        const tr = new THREE.Mesh(geos.trunkGeo, mats.trunkMat);
        tr.position.y = 0.24;
        const c1 = new THREE.Mesh(geos.coneBot, leafMat);
        c1.position.set(lean * 0.4, 0.92, 0);
        c1.rotation.set(0, r() * Math.PI, lean);
        const c2 = new THREE.Mesh(geos.coneMid, leafMat);
        c2.position.set(-lean * 0.35, 1.48, 0);
        c2.rotation.set(0, r() * Math.PI, -lean * 0.7);
        const c3 = new THREE.Mesh(geos.coneTop, leafMat);
        c3.position.set(lean * 0.5, 1.98, 0);
        c3.rotation.set(0, r() * Math.PI, lean * 0.9);
        tree.add(tr, c1, c2, c3);
      }
      tree.scale.setScalar(s);
      tree.position.set(toX(sx) + (k - 1) * 0.75 + (r() - 0.5) * 0.3, y - r() * 0.25, z + (r() - 0.5) * 1.4);
      decor.add(tree);
    }
  } else {
    const crag = new THREE.Mesh(geos.cragGeo, b === 'ridge' ? mats.ridgeCragMat : mats.alpineCragMat);
    const s = 0.8 + r() * 0.9;
    crag.scale.set(s * (0.9 + r() * 0.5), s * (0.85 + r() * 0.6), s);
    crag.position.set(toX(sx), y + s * 0.35, z);
    crag.rotation.set((r() - 0.5) * 0.15, r() * Math.PI, (r() - 0.5) * 0.2);
    decor.add(crag);
  }
}

export function addCableCarInfrastructure(
  decor: THREE.Group,
  factory: MidgroundMatFactory,
  extraGeos: THREE.BufferGeometry[],
  cable: { x1: number; x2: number },
  terrainAt: (sx: number) => number,
  cableFrom: THREE.Vector3,
  cableTo: THREE.Vector3,
): void {
  const cableZ = -23.5;
  const ax = toX(cable.x1);
  const bx = toX(cable.x2);
  const ay = terrainAt(cable.x1) + 3.5;
  const by = terrainAt(cable.x2) + 4.0;
  cableFrom.set(ax, ay, cableZ);
  cableTo.set(bx, by, cableZ);
  const dx = bx - ax;
  const dy = by - ay;
  const span = Math.hypot(dx, dy);
  const wireGeo = new THREE.CylinderGeometry(0.035, 0.035, span, 5);
  extraGeos.push(wireGeo);
  const wire = factory.mgMesh(wireGeo, 0x5c6a7e, { pull: 1.15 });
  wire.position.set((ax + bx) * 0.5, (ay + by) * 0.5, cableZ);
  wire.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  decor.add(wire);
  const pylonGeo = new THREE.CylinderGeometry(0.08, 0.14, 1, 6);
  const footingGeo = new THREE.BoxGeometry(0.72, 0.52, 0.62);
  const crossarmGeo = new THREE.BoxGeometry(0.88, 0.1, 0.14);
  const pulleyGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.08, 7);
  extraGeos.push(pylonGeo, footingGeo, crossarmGeo, pulleyGeo);
  const segments = Math.max(1, Math.min(4, Math.ceil(span / 42)));
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const sx = THREE.MathUtils.lerp(cable.x1, cable.x2, f);
    const px = THREE.MathUtils.lerp(ax, bx, f);
    const topY = THREE.MathUtils.lerp(ay, by, f);
    const baseY = terrainAt(sx) - 0.65;
    const h = Math.max(1, topY - baseY + 0.2);
    const pylon = factory.mgMesh(pylonGeo, 0x4f5c70, { pull: 1.12 });
    pylon.scale.y = h;
    pylon.position.set(px, baseY + h * 0.5, cableZ);
    decor.add(pylon);

    const footing = factory.mgMesh(footingGeo, 0x62687c, { pull: 1.12 });
    footing.position.set(px, baseY + 0.34, cableZ);
    decor.add(footing);

    const arm = factory.mgMesh(crossarmGeo, 0x566478, { pull: 1.12 });
    arm.position.set(px, topY + 0.04, cableZ);
    decor.add(arm);

    for (const side of [-0.34, 0.34]) {
      const wheel = factory.mgMesh(pulleyGeo, 0x434e62, { pull: 1.12 });
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(px + side, topY + 0.04, cableZ);
      decor.add(wheel);
    }
  }
}

export function buildGlacierLookoutTower(
  group: THREE.Group,
  disposables: (() => void)[],
  factory: MidgroundMatFactory,
  towerX: number,
  crestY: number,
): void {
  const tower = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(2.1, 1.35, 1.6);
  const upperGeo = new THREE.BoxGeometry(1.72, 1.18, 1.36);
  const winGeo = new THREE.BoxGeometry(1.36, 0.48, 1.42);
  const roofGeo = new THREE.ConeGeometry(1.65, 1.15, 4);
  const mastGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.55, 6);
  const domeGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const stoneMat = factory.mgMat(0x55718a);
  const lodgeWood = factory.mgMat(0x664e48);
  const snowMat = factory.mgMat(0xdeeffa);
  const redMat = factory.mgMat(0xc44c4a);
  const glowMat = factory.mgMat(0xffde7a, { emissive: 0xffb338, pull: 0.9 });

  const base = new THREE.Mesh(baseGeo, stoneMat);
  base.position.y = 0.52;
  const upper = new THREE.Mesh(upperGeo, lodgeWood);
  upper.position.y = 1.72;
  const win = new THREE.Mesh(winGeo, glowMat);
  win.position.y = 1.82;
  const roof = new THREE.Mesh(roofGeo, snowMat);
  roof.position.y = 2.86;
  roof.rotation.y = Math.PI / 4;
  const mast = new THREE.Mesh(mastGeo, redMat);
  mast.position.set(0.68, 3.35, -0.15);
  const dome = new THREE.Mesh(domeGeo, snowMat);
  dome.position.set(0.68, 4.18, -0.15);
  tower.add(base, upper, win, roof, mast, dome);
  tower.position.set(toX(towerX), crestY - 0.35, -27);
  tower.rotation.y = -0.22;
  addBakedToGroup(group, disposables, tower, 100);
  baseGeo.dispose();
  upperGeo.dispose();
  winGeo.dispose();
  roofGeo.dispose();
  mastGeo.dispose();
  domeGeo.dispose();
}

export function buildAlpineLookoutTower(
  group: THREE.Group,
  disposables: (() => void)[],
  factory: MidgroundMatFactory,
  towerX: number,
  crestY: number,
): void {
  const tower = new THREE.Group();
  const wood = factory.mgMat(0x6d5244);
  const darkWood = factory.mgMat(0x584238);
  const roofMat = factory.mgMat(0x884c42);
  const eavesMat = factory.mgMat(0x623b34);
  const winMat = factory.mgMat(0xffd26a, { emissive: 0xffb340, pull: 0.9 });
  const metalMat = factory.mgMat(0x545d6b);

  const legGeo = new THREE.CylinderGeometry(0.065, 0.09, 2.05, 6);
  const footGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const braceGeo = new THREE.BoxGeometry(1.32, 0.075, 0.075);
  const kneeGeo = new THREE.BoxGeometry(0.45, 0.08, 0.08);
  const deckGeo = new THREE.BoxGeometry(1.92, 0.13, 1.92);
  const railPostGeo = new THREE.BoxGeometry(0.065, 0.42, 0.065);
  const railBarGeo = new THREE.BoxGeometry(1.94, 0.06, 0.06);
  const cabinGeo = new THREE.BoxGeometry(1.16, 0.98, 1.16);
  const winGeo = new THREE.BoxGeometry(0.86, 0.36, 1.2);
  const winSideGeo = new THREE.BoxGeometry(1.2, 0.36, 0.86);
  const eaveGeo = new THREE.BoxGeometry(1.88, 0.1, 1.88);
  const roofGeo = new THREE.ConeGeometry(1.36, 0.72, 4);
  const antennaGeo = new THREE.CylinderGeometry(0.018, 0.028, 0.85, 5);
  const footMat = toon(0x5d6166);
  for (const [lx, lz] of [
    [-0.48, -0.48],
    [0.48, -0.48],
    [-0.48, 0.48],
    [0.48, 0.48],
  ]) {
    const leg = new THREE.Mesh(legGeo, wood);
    leg.position.set(lx * 1.12, 0.68, lz * 1.12);
    leg.rotation.set(-lz * 0.14, 0, lx * 0.14);
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.scale.set(1.2, 0.7, 1.1);
    foot.position.set(lx * 1.24, -0.22, lz * 1.24);
    tower.add(leg, foot);
  }
  for (const [z, ry, ang] of [
    [0.52, 0, 0.72],
    [0.52, 0, -0.72],
    [-0.52, 0, 0.72],
    [-0.52, 0, -0.72],
    [0.52, Math.PI / 2, 0.72],
    [-0.52, Math.PI / 2, 0.72],
  ] as const) {
    const b = new THREE.Mesh(braceGeo, darkWood);
    b.position.set(ry === 0 ? 0 : z, 0.78, ry === 0 ? z : 0);
    b.rotation.set(0, ry, ang);
    tower.add(b);
  }
  for (const side of [-1, 1] as const) {
    const knee = new THREE.Mesh(kneeGeo, darkWood);
    knee.position.set(side * 0.68, 1.48, 0.5);
    knee.rotation.z = side * 0.72;
    tower.add(knee);
  }
  const deck = new THREE.Mesh(deckGeo, darkWood);
  deck.position.y = 1.66;
  tower.add(deck);
  for (const [rx, rz] of [
    [-0.9, -0.9],
    [0.9, -0.9],
    [-0.9, 0.9],
    [0.9, 0.9],
    [0, 0.9],
  ]) {
    const rp = new THREE.Mesh(railPostGeo, wood);
    rp.position.set(rx, 1.92, rz);
    tower.add(rp);
  }
  for (const [x, z, ry] of [
    [0, 0.9, 0],
    [0, -0.9, 0],
    [0.9, 0, Math.PI / 2],
    [-0.9, 0, Math.PI / 2],
  ]) {
    const rail = new THREE.Mesh(railBarGeo, wood);
    rail.position.set(x, 2.08, z);
    rail.rotation.y = ry;
    tower.add(rail);
  }
  const cabin = new THREE.Mesh(cabinGeo, wood);
  cabin.position.y = 2.2;
  const windowFront = new THREE.Mesh(winGeo, winMat);
  windowFront.position.y = 2.34;
  const windowSide = new THREE.Mesh(winSideGeo, winMat);
  windowSide.position.y = 2.34;
  const eaves = new THREE.Mesh(eaveGeo, eavesMat);
  eaves.position.y = 2.72;
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 3.12;
  roof.rotation.y = Math.PI / 4;
  const antenna = new THREE.Mesh(antennaGeo, metalMat);
  antenna.position.set(0, 3.82, 0);
  tower.add(cabin, windowFront, windowSide, eaves, roof, antenna);

  tower.position.set(toX(towerX), crestY - 0.35, -27);
  tower.rotation.y = -0.28;
  addBakedToGroup(group, disposables, tower, 100);
  legGeo.dispose();
  footGeo.dispose();
  braceGeo.dispose();
  kneeGeo.dispose();
  deckGeo.dispose();
  railPostGeo.dispose();
  railBarGeo.dispose();
  cabinGeo.dispose();
  winGeo.dispose();
  winSideGeo.dispose();
  eaveGeo.dispose();
  roofGeo.dispose();
  antennaGeo.dispose();
}
