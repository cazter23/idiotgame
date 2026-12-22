import * as THREE from 'three';
import { buildLevel, type LevelDef } from '../sim/level';
import type { Sim } from '../sim/sim';
import { BiomeMap, biomeInk } from './biomes';
import { toX, toY } from './coords';
import { part, toon, toonRamp } from './materials';
import { makeCampPack, makeRock, makeSign, makeSnowyRock, makeStump, makeTree, type DecorStyle } from './models';

export interface ClearZone {
  x: number;
  radius: number;
}

/** Clear zones around a level's signs, props, chutes, biome cairns, and summit so random trees stay out of the way. */
export function vignetteClearZones(level: LevelDef): ClearZone[] {
  const zones: ClearZone[] = [];
  for (const s of level.signs ?? []) zones.push({ x: s.x, radius: 95 });
  for (const p of level.props ?? []) {
    if (p.kind === 'picnic' || p.kind === 'crate') {
      const center = p.stumpX !== undefined ? (p.x + p.stumpX) * 0.5 : p.x;
      zones.push({ x: center, radius: 90 });
    } else if (p.kind === 'snappedTrunk') {
      zones.push({ x: p.x, radius: 80 });
    } else if (p.kind === 'cairn') {
      zones.push({ x: p.x, radius: 75 });
    }
  }
  const minX = level.surface[1].x;
  const maxX = level.surface[level.surface.length - 2].x;
  if (level.biomes.alpineX > minX + 100 && level.biomes.alpineX < level.summitX) {
    zones.push({ x: level.biomes.alpineX - 40, radius: 75 });
  }
  if (level.biomes.ridgeX > minX + 100 && level.biomes.ridgeX < level.summitX) {
    zones.push({ x: level.biomes.ridgeX - 20, radius: 75 });
  }
  for (const bz of level.boulderZones) {
    zones.push({ x: bz.spawn.x + 20, radius: 110 });
  }
  for (const st of level.storms) {
    zones.push({ x: st.x - 60, radius: 90 });
  }
  for (const bh of level.beehives ?? []) {
    zones.push({ x: bh.x, radius: 95 });
  }
  for (const gt of level.goats ?? []) {
    zones.push({ x: gt.x, radius: 85 });
  }
  if (level.summitX < maxX) {
    zones.push({ x: level.summitX - 100, radius: 185 });
  }
  return zones;
}

/** Clear zones for the default tutorial level (used by unit tests). */
export const VIGNETTE_CLEAR_ZONES: readonly ClearZone[] = vignetteClearZones(buildLevel());

function styleAt(sx: number, biomes: BiomeMap, castShadow = true): DecorStyle {
  return { outline: 0.015, ink: biomeInk(biomes.at(sx)), castShadow };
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

function addBoulderChute(sim: Sim, decor: THREE.Object3D, spawnX: number, biomes: BiomeMap) {
  const ridge = biomes.at(spawnX) === 'ridge';
  const tone = ridge ? 0x9fa9b8 : 0x8d857b;
  const style = styleAt(spawnX, biomes, true);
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
export function buildVignettes(
  sim: Sim,
  group: THREE.Group,
  decor: THREE.Group,
  biomes: BiomeMap = new BiomeMap(sim.level.biomes),
): { update(t: number): void; dispose(): void } {
  const terrainY = (sx: number) => toY(sim.terrain.heightAt(sx));
  const disposables: (() => void)[] = [];
  const level = sim.level;

  // Comic trail signs (kept in `group` because each board owns a unique CanvasTexture).
  for (const s of level.signs ?? []) {
    const sign = makeSign(s.text, {
      subtitle: s.subtitle,
      clawed: s.clawed,
      snowy: s.snowy,
      width: s.width,
    });
    sign.position.set(toX(s.x), terrainY(s.x) - 0.04, -3.7);
    sign.rotation.z = s.rotZ ?? 0;
    group.add(sign);
    if (typeof sign.userData.dispose === 'function') disposables.push(sign.userData.dispose as () => void);
  }

  // Handcrafted storytelling props defined by the level.
  for (const p of level.props ?? []) {
    const st = styleAt(p.x, biomes, true);
    if (p.kind === 'picnic') {
      if (p.stumpX !== undefined) {
        const stump = makeStump(1.05, st);
        stump.position.set(toX(p.stumpX), terrainY(p.stumpX) - 0.04, -4.3);
        stump.rotation.y = 0.6;
        decor.add(stump);
      }
      addPicnicClue(decor, toX(p.x), terrainY(p.x), -3.9, st);
    } else if (p.kind === 'crate') {
      addSupplyCrate(decor, toX(p.x), terrainY(p.x), -4.0, st);
      if (p.stumpX !== undefined) {
        const stump = makeStump(0.95, st);
        stump.position.set(toX(p.stumpX), terrainY(p.stumpX) - 0.04, -4.25);
        stump.rotation.y = -0.7;
        decor.add(stump);
      }
    } else if (p.kind === 'snappedTrunk') {
      addSnappedTrunk(decor, toX(p.x), terrainY(p.x), -3.9, st, p.tone);
    } else if (p.kind === 'cairn') {
      addCairn(decor, toX(p.x), terrainY(p.x), -3.8, p.tone ?? 0x93908c, st, 1.05);
    }
  }

  // Automatic boulder chutes at the top of each boulder slope.
  for (const bz of level.boulderZones) {
    addBoulderChute(sim, decor, bz.spawn.x + 20, biomes);
  }

  // Trail cairns marking biome borders when they fall within the climb.
  const minX = level.surface[1].x;
  const borderCairns: [number, number][] = [
    [biomes.alpineX - 40, 0x8d897c],
    [biomes.ridgeX - 20, 0x93908c],
  ];
  for (const [sx, tone] of borderCairns) {
    if (sx > minX + 100 && sx < level.summitX) {
      addCairn(decor, toX(sx), terrainY(sx), -3.75, tone, styleAt(sx, biomes, true), 1.05);
    }
  }

  // Charred lightning-struck tree flanking each storm cloud cleanly left of the cloud.
  for (const st of level.storms) {
    const charredX = st.x - 60;
    const charred = makeTree(0.92, 0.28, 'dead', 1, styleAt(charredX, biomes, true));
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
  }

  // Summit prayer flags strung around the finish line.
  const pLeftSimX = level.summitX - 90;
  const pRightSimX = level.summitX + 65;
  const pLeftX = toX(pLeftSimX);
  const pRightX = toX(pRightSimX);
  const pLeftY = terrainY(pLeftSimX);
  const pRightY = terrainY(pRightSimX);
  const poleMatStyle = styleAt(level.summitX - 10, biomes, true);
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
  const flagMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp, side: THREE.DoubleSide });
  const flagColors = [0xe63946, 0xffd166, 0x3da5d9, 0xf8f9fa, 0x2a9d8f];
  const flagCount = 9;
  const flagPts: THREE.Vector3[] = [];
  const flagInst = new THREE.InstancedMesh(flagGeo, flagMat, flagCount);
  flagInst.castShadow = false;
  flagInst.receiveShadow = false;
  const tmpColor = new THREE.Color();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpMat = new THREE.Matrix4();
  for (let i = 0; i < flagCount; i++) {
    const f = (i + 0.8) / 9.6;
    const pt = cordCurve.getPoint(f);
    flagPts.push(pt);
    tmpMat.compose(pt, tmpQuat.identity(), tmpScale);
    flagInst.setMatrixAt(i, tmpMat);
    flagInst.setColorAt(i, tmpColor.setHex(flagColors[i % flagColors.length]));
  }
  flagInst.instanceMatrix.needsUpdate = true;
  if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
  // Tight bounding sphere around the prayer-flag span so Three.js frustum-culls them away from the summit.
  const midX = (pLeftX + pRightX) * 0.5;
  const midY = (pLeftY + pRightY) * 0.5 + 1.4;
  const radius = Math.hypot(pRightX - pLeftX, pRightY - pLeftY) * 0.5 + 1.5;
  flagInst.boundingSphere = new THREE.Sphere(new THREE.Vector3(midX, midY, -3.9), radius);
  group.add(flagInst);
  disposables.push(
    () => flagGeo.dispose(),
    () => flagMat.dispose(),
    () => flagInst.dispose(),
  );

  // Sculpted frosted summit crown framing the finish line beneath the giant sun.
  const crownX = level.summitX + 25;
  const crownStyle = styleAt(crownX, biomes, true);
  const crownBase = makeSnowyRock(1.75, 0, crownStyle);
  crownBase.position.set(toX(crownX), terrainY(crownX) - 0.12, -4.15);
  const crownSideL = makeSnowyRock(1.05, 1, crownStyle);
  crownSideL.position.set(toX(crownX - 42), terrainY(crownX - 42) - 0.12, -4.45);
  const crownSideR = makeSnowyRock(1.1, 2, crownStyle);
  crownSideR.position.set(toX(crownX + 44), terrainY(crownX + 44) - 0.12, -4.45);
  decor.add(crownBase, crownSideL, crownSideR);

  return {
    update(t: number) {
      for (let i = 0; i < flagPts.length; i++) {
        tmpEuler.set(Math.sin(t * 5.2 + i * 0.75) * 0.34, 0, Math.cos(t * 3.8 + i * 0.5) * 0.12);
        tmpQuat.setFromEuler(tmpEuler);
        tmpMat.compose(flagPts[i], tmpQuat, tmpScale);
        flagInst.setMatrixAt(i, tmpMat);
      }
      flagInst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const fn of disposables) fn();
      disposables.length = 0;
    },
  };
}
