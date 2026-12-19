import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { biomeAt, biomeInk } from './biomes';
import { toX, toY } from './coords';
import { part, toon } from './materials';
import { makeCampPack, makeRock, makeSign, makeSnowyRock, makeStump, makeTree, type DecorStyle } from './models';

/** Handcrafted vignette clear zones so random background trees never spawn directly over signs or set pieces. */
export const VIGNETTE_CLEAR_ZONES: readonly { x: number; radius: number }[] = [
  { x: 760, radius: 95 }, // NO SWIMMING sign
  { x: 1690, radius: 95 }, // BEARS sign
  { x: 1795, radius: 90 }, // Bear #1 picnic clue
  { x: 2360, radius: 75 }, // Meadow-alpine cairn
  { x: 2990, radius: 95 }, // FALLING ROCKS sign
  { x: 3460, radius: 80 }, // Boulder slope #1 snapped trunk
  { x: 3890, radius: 110 }, // Boulder chute #1
  { x: 4660, radius: 90 }, // Bear #2 crate & clawed stump
  { x: 4780, radius: 75 }, // Alpine-ridge cairn
  { x: 4980, radius: 95 }, // THIN AIR sign
  { x: 5720, radius: 80 }, // Boulder slope #2 snapped trunk
  { x: 6190, radius: 110 }, // Boulder chute #2
  { x: 6450, radius: 185 }, // Storm tree, prayer flags, summit cairns, summit crown
];

function styleAt(sx: number, castShadow = true): DecorStyle {
  return { outline: 0.015, ink: biomeInk(biomeAt(sx)), castShadow };
}

function addCairn(decor: THREE.Object3D, wx: number, wy: number, wz: number, tone: number, style: DecorStyle, scale = 1) {
  const g = new THREE.Group();
  const sizes: [number, number, number][] = [
    [0.34, 0.16, 0.3],
    [0.24, 0.13, 0.22],
    [0.15, 0.1, 0.14],
  ];
  let y = 0;
  sizes.forEach(([rx, ry, rz], i) => {
    const stone = part(new THREE.DodecahedronGeometry(1, 0), tone, {
      outline: style.outline ?? 0.015,
      ink: style.ink,
      castShadow: style.castShadow,
    });
    stone.scale.set(rx, ry, rz);
    stone.position.set(i % 2 ? 0.03 : -0.02, y + ry * 0.78, 0);
    stone.rotation.y = i * 1.1;
    y += ry * 1.45;
    g.add(stone);
  });
  g.position.set(wx, wy - 0.03, wz);
  g.scale.setScalar(scale);
  decor.add(g);
}

function addPicnicClue(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };

  // Overturned woven picnic basket.
  const basket = part(new THREE.BoxGeometry(0.68, 0.42, 0.48), 0xc78f4a, opts);
  basket.position.set(0, 0.24, 0);
  basket.rotation.set(0.32, 0.35, -0.78);
  const lid = part(new THREE.BoxGeometry(0.72, 0.08, 0.52), 0xa87033, opts);
  lid.position.set(-0.28, 0.36, 0.08);
  lid.rotation.set(0.18, 0.2, 0.45);
  g.add(basket, lid);

  // Spilled golden honey jar + glossy amber puddle.
  const jar = part(new THREE.CylinderGeometry(0.13, 0.15, 0.28, 8), 0xe8b038, opts);
  jar.position.set(0.62, 0.14, 0.14);
  jar.rotation.z = Math.PI / 2 - 0.12;
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.36, 12), toon(0xf2a826, { emissive: 0x3b1f00 }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.84, 0.02, 0.2);
  g.add(jar, puddle);

  // Tipped hiker pack beside the basket.
  const pack = makeCampPack();
  pack.position.set(-0.78, 0.22, -0.18);
  pack.rotation.set(0.15, 0.7, 1.32);
  g.add(pack);

  g.position.set(wx, wy - 0.02, wz);
  decor.add(g);
}

function addSupplyCrate(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const body = part(new THREE.BoxGeometry(0.76, 0.58, 0.62), 0x8e6742, opts);
  body.position.y = 0.28;
  body.rotation.set(0.08, 0.28, -0.14);
  const slat = part(new THREE.BoxGeometry(0.72, 0.09, 0.18), 0x745130, opts);
  slat.position.set(0.42, 0.08, 0.34);
  slat.rotation.set(0, -0.5, 0.2);
  g.add(body, slat);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addSnappedTrunk(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, tone = 0x6f533c) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const trunk = part(new THREE.CylinderGeometry(0.11, 0.19, 1.65, 7), tone, opts);
  trunk.position.set(-0.42, 0.36, 0);
  trunk.rotation.z = 1.18;
  const splinter = part(new THREE.ConeGeometry(0.12, 0.36, 5), 0xd4b68c, opts);
  splinter.position.set(0.32, 0.66, 0);
  splinter.rotation.z = -0.39;
  g.add(trunk, splinter);
  g.position.set(wx, wy - 0.05, wz);
  decor.add(g);
}

function addBoulderChute(sim: Sim, decor: THREE.Object3D, spawnX: number, ridge: boolean) {
  const tone = ridge ? 0x9fa9b8 : 0x8d857b;
  const style = styleAt(spawnX, true);
  const makeBoulderProp = (sc: number, v: number) =>
    ridge ? makeSnowyRock(sc, v, style) : makeRock(sc, false, v, tone, style);

  // Overhanging crag boulders framing the chute mouth.
  const mouth: [number, number, number][] = [
    [spawnX - 28, -4.4, 1.25],
    [spawnX + 26, -4.6, 1.45],
    [spawnX + 8, -5.0, 1.6],
  ];
  mouth.forEach(([sx, sz, sc], idx) => {
    const r = makeBoulderProp(sc, idx + 1);
    r.position.set(toX(sx), toY(sim.terrain.heightAt(sx)) - 0.1, sz);
    r.rotation.y = idx * 1.3;
    decor.add(r);
  });

  // Scree rubble stones fanning downhill along the back slope.
  const scree: [number, number, number][] = [
    [spawnX - 88, -3.95, 0.42],
    [spawnX - 150, -4.35, 0.34],
    [spawnX - 220, -3.85, 0.38],
    [spawnX - 310, -4.45, 0.3],
    [spawnX - 420, -4.05, 0.36],
  ];
  scree.forEach(([sx, sz, sc], idx) => {
    const r = makeRock(sc, false, idx + 2, tone, { ...style, castShadow: false });
    r.position.set(toX(sx), toY(sim.terrain.heightAt(sx)) - 0.05, sz);
    r.rotation.y = idx * 1.9 + 0.4;
    decor.add(r);
  });
}

/**
 * Handcrafted environmental storytelling vignettes kept behind z = -3.6 so they
 * never collide with Gary (z = 0), shrines (-1.3), graves (-1.95), spooked bears (-2.65),
 * or the summit flag (-3.35).
 */
export function buildVignettes(sim: Sim, group: THREE.Group, decor: THREE.Group): { update(t: number): void } {
  const terrainY = (sx: number) => toY(sim.terrain.heightAt(sx));

  // 4 comic trail signs (kept in `group` because each board owns a unique CanvasTexture).
  const signs: [number, number, number, string, Parameters<typeof makeSign>[1]][] = [
    [760, -3.7, -0.07, 'NO SWIMMING', { width: 2.35 }],
    [1690, -3.7, 0.09, 'BEARS:', { subtitle: 'DO NOT HUG', clawed: true, width: 2.3 }],
    [2990, -3.7, -0.06, 'FALLING ROCKS', { width: 2.45 }],
    [4980, -3.7, 0.05, 'THIN AIR', { subtitle: 'ALMOST SUN', snowy: true, width: 2.2 }],
  ];
  for (const [sx, wz, rotZ, text, opts] of signs) {
    const sign = makeSign(text, opts);
    sign.position.set(toX(sx), terrainY(sx) - 0.04, wz);
    sign.rotation.z = rotZ;
    group.add(sign);
  }

  // Bear territory clues.
  const b1Style = styleAt(1795, true);
  const s1 = makeStump(1.05, b1Style);
  s1.position.set(toX(1760), terrainY(1760) - 0.04, -4.3);
  s1.rotation.y = 0.6;
  decor.add(s1);
  addPicnicClue(decor, toX(1815), terrainY(1815), -3.9, b1Style);

  const b2Style = styleAt(4660, true);
  addSupplyCrate(decor, toX(4640), terrainY(4640), -4.0, b2Style);
  const s2 = makeStump(0.95, b2Style);
  s2.position.set(toX(4692), terrainY(4692) - 0.04, -4.25);
  s2.rotation.y = -0.7;
  decor.add(s2);

  // Boulder chutes and mid-slope splintered trunks.
  addBoulderChute(sim, decor, 3890, false);
  addSnappedTrunk(decor, toX(3460), terrainY(3460), -3.9, styleAt(3460, true));
  addBoulderChute(sim, decor, 6190, true);
  addSnappedTrunk(decor, toX(5720), terrainY(5720), -3.9, styleAt(5720, true), 0x767378);

  // Trail cairns marking biome borders and summit approach.
  const cairns: [number, number, number][] = [
    [2360, -3.75, 0x8d897c],
    [4780, -3.75, 0x93908c],
    [6260, -3.8, 0xa2abb8],
    [6500, -3.8, 0xa8b2c2],
  ];
  for (const [sx, wz, tone] of cairns) {
    addCairn(decor, toX(sx), terrainY(sx), wz, tone, styleAt(sx, true), 1.05);
  }

  // Charred lightning-struck tree flanking the storm cloud cleanly left of the red summit flag.
  const charredX = 6340;
  const charred = makeTree(0.92, 0.28, 'dead', 1, styleAt(charredX, true));
  charred.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.name !== 'outline') m.material = toon(0x322f38);
  });
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), toon(0xffa438, { emissive: 0xff6200 }));
  ember.position.set(0.15, 2.25, 0);
  charred.add(ember);
  charred.position.set(toX(charredX), terrainY(charredX) - 0.05, -4.3);
  charred.rotation.z = -0.14;
  decor.add(charred);

  // Summit prayer flags strung uphill of the red summit flag (6460..6615, z = -3.9).
  const pLeftX = toX(6460);
  const pRightX = toX(6615);
  const pLeftY = terrainY(6460);
  const pRightY = terrainY(6615);
  const poleMatStyle = styleAt(6540, true);
  for (const [px, py] of [
    [pLeftX, pLeftY],
    [pRightX, pRightY],
  ]) {
    const pole = part(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 6), 0x7a5539, {
      outline: poleMatStyle.outline ?? 0.015,
      ink: poleMatStyle.ink,
      castShadow: false,
    });
    pole.position.set(px, py + 1.0, -3.9);
    decor.add(pole);
  }
  const cordCurve = new THREE.CatmullRomCurve3(
    Array.from({ length: 9 }, (_, i) => {
      const f = i / 8;
      return new THREE.Vector3(
        THREE.MathUtils.lerp(pLeftX, pRightX, f),
        THREE.MathUtils.lerp(pLeftY, pRightY, f) + 1.92 - Math.sin(f * Math.PI) * 0.52,
        -3.9,
      );
    }),
  );
  const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 20, 0.02, 4), toon(0xdcccb2));
  decor.add(cord);

  const flagShape = new THREE.Shape();
  flagShape.moveTo(-0.18, 0);
  flagShape.lineTo(0.18, 0);
  flagShape.lineTo(0, -0.44);
  flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape);
  const flagColors = [0xe63946, 0xffd166, 0x3da5d9, 0xf8f9fa, 0x2a9d8f];
  const flags: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const f = (i + 0.8) / 9.6;
    const pt = cordCurve.getPoint(f);
    const mat = toon(flagColors[i % flagColors.length]).clone();
    mat.side = THREE.DoubleSide;
    const flag = new THREE.Mesh(flagGeo, mat);
    flag.position.copy(pt);
    group.add(flag);
    flags.push(flag);
  }

  // Sculpted frosted summit crown framing the finish line beneath the giant sun.
  const crownX = 6575;
  const crownStyle = styleAt(crownX, true);
  const crownBase = makeSnowyRock(1.75, 0, crownStyle);
  crownBase.position.set(toX(crownX), terrainY(crownX) - 0.12, -4.15);
  const crownSideL = makeSnowyRock(1.05, 1, crownStyle);
  crownSideL.position.set(toX(crownX - 42), terrainY(crownX - 42) - 0.12, -4.45);
  const crownSideR = makeSnowyRock(1.1, 2, crownStyle);
  crownSideR.position.set(toX(crownX + 44), terrainY(crownX + 44) - 0.12, -4.45);
  decor.add(crownBase, crownSideL, crownSideR);

  return {
    update(t: number) {
      for (let i = 0; i < flags.length; i++) {
        flags[i].rotation.x = Math.sin(t * 5.2 + i * 0.75) * 0.34;
        flags[i].rotation.z = Math.cos(t * 3.8 + i * 0.5) * 0.12;
      }
    },
  };
}
