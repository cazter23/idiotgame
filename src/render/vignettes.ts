import * as THREE from 'three';
import { POWERS } from '../sim/config';
import { buildLevel, type LevelDef } from '../sim/level';
import type { Sim, SimEvent } from '../sim/sim';
import { BiomeMap } from './biomes';
import { fromX, toX, toY } from './coords';
import { slopeSinkY } from './grounding';
import { part, toon, toonRamp } from './materials';
import { resolveTheme } from './themes';
import { MARMOT_GAG_BUILDERS, makeBasaltColumn, makeRock, makeSign, makeSnowyRock } from './models';
import { createPropCtx, styleAt, type IncidentBoardState } from './vignettes/prop-ctx';
import { PROP_REGISTRY, type PropRegistryEntry } from './vignettes/props';
import { addBoulderChute, addCairn } from './vignettes/props-nature';

export { MARMOT_GAG_BUILDERS };
export { MARMOT_GAG_ANIMATORS, animateDefaultMarmot } from './vignettes/marmot-anim';
export type { MarmotGagPose, MarmotGagAnimInput } from './vignettes/marmot-anim';
export { PROP_REGISTRY };
export type { PropBuildArgs, PropRegistryEntry, PropRegistry } from './vignettes/props';

export interface ClearZone {
  x: number;
  radius: number;
}

/** Clear zones around a level's signs, props, chutes, biome cairns, and summit so random trees stay out of the way. */
export function vignetteClearZones(level: LevelDef): ClearZone[] {
  const zones: ClearZone[] = [];
  for (const s of level.signs ?? []) zones.push({ x: s.x, radius: 95 });
  for (const p of level.props ?? []) {
    const entry = PROP_REGISTRY[p.kind] as PropRegistryEntry<typeof p>;
    zones.push({ x: entry.clearCenter ? entry.clearCenter(p) : p.x, radius: entry.clearRadius });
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
  for (const sz of level.snowballZones ?? []) {
    zones.push({ x: sz.spawn.x + 20, radius: 105 });
  }
  for (const sp of level.solarPrisms ?? []) {
    zones.push({ x: sp.x, radius: 70 });
  }
  for (const g of level.geysers ?? []) {
    zones.push({ x: g.x, radius: 90 });
  }
  for (const ch of level.chompers ?? []) {
    zones.push({ x: ch.x, radius: 90 });
  }
  for (const lv of level.lavaVents ?? []) {
    zones.push({ x: lv.x, radius: 95 });
  }
  for (const cb of level.crumbleBridges ?? []) {
    zones.push({ x: (cb.x1 + cb.x2) * 0.5, radius: (cb.x2 - cb.x1) * 0.5 + 45 });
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
  for (const ft of level.fallingTrees ?? []) {
    zones.push({ x: ft.x, radius: 105 });
  }
  for (const rs of level.rubberStamps ?? []) {
    zones.push({ x: rs.x, radius: 110 });
  }
  for (const st of level.soulTubes ?? []) {
    zones.push({ x: st.x, radius: 115 });
  }
  for (const hm of level.hallMonitors ?? []) {
    zones.push({ x: (hm.minX + hm.maxX) * 0.5, radius: (hm.maxX - hm.minX) * 0.5 + 50 });
  }
  for (const sf of level.sunFlares ?? []) {
    zones.push({ x: sf.x, radius: 90 });
  }
  for (const av of level.avalanches ?? []) {
    zones.push({ x: av.triggerX, radius: 80 });
  }
  for (const cn of level.cornices ?? []) {
    zones.push({ x: (cn.x1 + cn.x2) * 0.5, radius: (cn.x2 - cn.x1) * 0.5 + 50 });
  }
  for (const bh of level.blowholes ?? []) {
    zones.push({ x: bh.x, radius: 95 });
  }
  for (const m of level.mushrooms ?? []) {
    zones.push({ x: m.x, radius: 75 });
  }
  for (const u of level.updrafts ?? []) {
    zones.push({ x: u.x, radius: 85 });
  }
  for (const sp of level.snowballPatches ?? []) {
    zones.push({ x: sp.x, radius: 85 });
  }
  for (const rs of level.rotatingSlabs ?? []) {
    zones.push({ x: rs.pivotX, radius: rs.length * 0.5 + 45 });
  }
  for (const sp of level.sunPendulums ?? []) {
    zones.push({ x: sp.pivotX, radius: 135 });
  }
  for (const mp of level.movingPlatforms ?? []) {
    zones.push({ x: (mp.x1 + mp.x2) * 0.5, radius: Math.abs(mp.x2 - mp.x1) * 0.5 + 75 });
  }
  for (const dd of level.dustDevils ?? []) {
    zones.push({ x: (dd.minX + dd.maxX) * 0.5, radius: 70 });
  }
  for (const pl of level.platforms ?? []) {
    zones.push({ x: (pl.x1 + pl.x2) * 0.5, radius: (pl.x2 - pl.x1) * 0.5 + 36 });
  }
  for (const mc of level.marmots ?? []) {
    zones.push({ x: mc.x, radius: 68 });
  }
  if (level.summitX < maxX) {
    zones.push({ x: level.summitX - 100, radius: 185 });
  }
  return zones;
}

interface SignRibbonState {
  x: number;
  y: number;
  z: number;
  phase: number;
  whip: number;
}

export interface VignettesView {
  update(t: number, sim?: Sim): void;
  onEvents(events: readonly SimEvent[]): void;
  reset(): void;
  dispose(): void;
}

/** Clear zones for the default tutorial level (used by unit tests). */
export const VIGNETTE_CLEAR_ZONES: readonly ClearZone[] = vignetteClearZones(buildLevel());

/**
 * Handcrafted environmental storytelling vignettes kept behind z = -3.7 so they
 * never collide with Gary (z = 0), shrines (-1.3), graves (-1.95), spooked bears (-2.65),
 * or the summit flag (-3.35).
 */
export function buildVignettes(
  sim: Sim,
  group: THREE.Group,
  decor: THREE.Group,
  biomes: BiomeMap = new BiomeMap(sim.level.biomes),
): VignettesView {
  const terrainY = (sx: number) => toY(sim.terrain.heightAt(sx));
  const disposables: (() => void)[] = [];
  const ctx = createPropCtx(disposables);
  const level = sim.level;
  const incidentBoards: IncidentBoardState[] = [];
  const themeProfile = resolveTheme(level.visualTheme, level.themeOverrides);
  const camp = level.baseCampSign ? undefined : themeProfile.baseCamp.style;

  // Mount ski signs on the rear rail of an ice shelf when one crosses the slope.
  // Share the same anchor with the fluttering ribbon so it follows the board.
  const signAnchor = (x: number) => {
    const shelf = sim.winter && level.platforms?.find((p) => p.style === 'ice' && x >= p.x1 && x <= p.x2);
    return shelf ? { y: toY(shelf.y), z: -0.92 } : { y: slopeSinkY(sim, x, 0.28, 0.06), z: -3.7 };
  };

  // Comic trail signs (kept in `group` because each board owns a unique CanvasTexture).
  for (const s of level.signs ?? []) {
    const sign = makeSign(s.text, {
      subtitle: s.subtitle,
      clawed: s.clawed,
      snowy: s.snowy,
      width: s.width,
      theme: level.visualTheme ?? 'sunny',
      piste: !!sim.winter,
      resort: sim.sizzle ? s.x / level.summitX : undefined,
    });
    const anchor = signAnchor(s.x);
    sign.position.set(toX(s.x), anchor.y, anchor.z);
    sign.rotation.z = s.rotZ ?? 0;
    group.add(sign);
    if (typeof sign.userData.dispose === 'function') disposables.push(sign.userData.dispose as () => void);
  }

  // Handcrafted storytelling props defined by the level, auto-sunk by half-width * |tan(slope)| so wide monuments never overhang hills.
  const propBox = new THREE.Box3();
  const propSize = new THREE.Vector3();
  for (const p of level.props ?? []) {
    const entry = PROP_REGISTRY[p.kind] as PropRegistryEntry<typeof p>;
    const slope = p.y !== undefined ? 0 : sim.slopeAt(p.x);
    const propTerrainY = p.y !== undefined ? () => toY(p.y as number) : terrainY;
    const before = decor.children.length;
    entry.build(p, { decor, group, terrainY: propTerrainY, slope, style: styleAt(p.x, biomes, true), ctx, incidentBoards, camp });
    if (p.kind !== 'clawedPost') {
      const tanAbs = Math.min(1.0, Math.abs(Math.tan(slope)));
      if (tanAbs > 0.04) {
        for (let i = before; i < decor.children.length; i++) {
          const child = decor.children[i];
          child.updateMatrixWorld(true);
          const hw = Math.min(1.65, propBox.setFromObject(child).getSize(propSize).x * 0.5);
          child.position.y -= Math.min(1.1, hw * tanAbs);
        }
      }
    }
  }

  // Automatic boulder chutes at the top of each boulder or snowball slope.
  for (const bz of level.boulderZones) {
    addBoulderChute(sim, decor, bz.spawn.x + 20, biomes, bz.spawn.y);
  }
  for (const sz of level.snowballZones ?? []) {
    addBoulderChute(sim, decor, sz.spawn.x + 20, biomes, sz.spawn.y);
  }

  // Trail cairns marking biome borders when they fall within the climb (theme-matched rock tones).
  const minX = level.surface[1].x;
  const themeId = level.visualTheme ?? 'sunny';

  const [cairnA, cairnB] = themeProfile.borderCairnTones;
  const borderCairns: [number, number][] = [
    [biomes.alpineX - 40, cairnA],
    [biomes.ridgeX - 20, cairnB],
  ];
  for (const [sx, tone] of borderCairns) {
    if (sx > minX + 100 && sx < level.summitX) {
      addCairn(decor, toX(sx), slopeSinkY(sim, sx, 0.42, 0.05), -3.75, tone, styleAt(sx, biomes, true), 1.05);
    }
  }

  // Lightning-split charred stump with visible ash bark, pale split heartwood splinters, flared roots & ember core.
  for (const st of level.storms) {
    const charredX = st.x - 68;
    const charred = new THREE.Group();
    const cStyle = styleAt(charredX, biomes, true);
    const opts = { outline: cStyle.outline ?? 0.015, ink: cStyle.ink, castShadow: true };
    const barkAsh = 0x544b52;
    const barkScorch = 0x3b333a;
    const heartwood = 0xc9ab82;
    const base = ctx.part(new THREE.CylinderGeometry(0.24, 0.38, 0.86, 8), barkAsh, opts);
    base.position.y = 0.42;
    // Flared anchor roots gripping the ridge slope so the stump reads naturally rooted.
    for (const [rx, rz, rotZ] of [
      [-0.36, 0.14, 0.74],
      [0.36, -0.1, -0.72],
      [0.08, 0.32, -0.25],
    ] as const) {
      const root = ctx.part(new THREE.CylinderGeometry(0.075, 0.13, 0.56, 6), barkScorch, { ...opts, castShadow: false });
      root.position.set(rx, 0.14, rz);
      root.rotation.z = rotZ;
      charred.add(root);
    }
    const forkL = ctx.part(new THREE.CylinderGeometry(0.07, 0.17, 1.08, 6), barkAsh, opts);
    forkL.position.set(-0.2, 1.18, 0.02);
    forkL.rotation.z = 0.32;
    const forkR = ctx.part(new THREE.CylinderGeometry(0.06, 0.15, 0.86, 6), barkScorch, opts);
    forkR.position.set(0.2, 1.08, -0.02);
    forkR.rotation.z = -0.38;
    // Exposed pale-amber jagged split heartwood splinters contrasting sharply against charred bark.
    const splinterL = ctx.part(new THREE.ConeGeometry(0.08, 0.56, 4), heartwood, { ...opts, castShadow: false });
    splinterL.position.set(-0.08, 1.16, 0.12);
    splinterL.rotation.z = 0.2;
    const splinterR = ctx.part(new THREE.ConeGeometry(0.065, 0.44, 4), heartwood, { ...opts, castShadow: false });
    splinterR.position.set(0.12, 1.04, 0.1);
    splinterR.rotation.z = -0.28;
    // Glowing scorched ember coals nestled cleanly inside the lightning-split fork.
    const emberCore = new THREE.Mesh(
      ctx.trackGeo(new THREE.DodecahedronGeometry(0.15, 0)),
      toon(0xffa438, { emissive: 0xff5a00 }),
    );
    emberCore.scale.set(1.15, 0.72, 0.9);
    emberCore.position.set(0, 0.86, 0.06);
    const scorchRing = new THREE.Mesh(
      ctx.trackGeo(new THREE.RingGeometry(0.32, 0.74, 14)),
      toon(0x3a343b, { transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    scorchRing.rotation.x = -Math.PI / 2;
    scorchRing.position.y = 0.03;
    charred.add(scorchRing, base, forkL, forkR, splinterL, splinterR, emberCore);
    charred.position.set(toX(charredX), slopeSinkY(sim, charredX, 0.4, 0.05), -4.15);
    charred.rotation.y = 0.22;
    decor.add(charred);
  }

  // Small fluttering cloth ribbons pinned to trail sign edges (one instanced draw call).
  const signs = level.signs ?? [];
  const ribbonStates: SignRibbonState[] = [];
  let ribbonInst: THREE.InstancedMesh | null = null;
  if (signs.length > 0) {
    const ribbonShape = new THREE.Shape();
    ribbonShape.moveTo(0, 0);
    ribbonShape.lineTo(0.3, -0.02);
    ribbonShape.lineTo(0.07, -0.2);
    ribbonShape.lineTo(0.02, -0.24);
    ribbonShape.closePath();
    const ribbonGeo = ctx.trackGeo(new THREE.ShapeGeometry(ribbonShape));
    const ribbonMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: toonRamp,
      side: THREE.DoubleSide,
    });
    disposables.push(() => ribbonMat.dispose());
    ribbonInst = new THREE.InstancedMesh(ribbonGeo, ribbonMat, signs.length);
    ribbonInst.castShadow = false;
    ribbonInst.receiveShadow = false;
    ribbonInst.frustumCulled = false;
    const colors = [0x5bc0eb, 0xff6b57, 0xffd23f, 0xfff3d6, 0x2a9d8f];
    const col = new THREE.Color();
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    signs.forEach((s, i) => {
      const boardW = s.width ?? 2.2;
      const rotZ = s.rotZ ?? 0;
      const ox = boardW * 0.5 + 0.03;
      const oy = 1.42;
      const cos = Math.cos(rotZ);
      const sin = Math.sin(rotZ);
      const anchor = signAnchor(s.x);
      const state: SignRibbonState = {
        x: toX(s.x) + ox * cos - oy * sin,
        y: (sim.winter ? anchor.y : terrainY(s.x) - 0.04) + ox * sin + oy * cos,
        z: anchor.z + 0.07,
        phase: i * 1.37 + 0.4,
        whip: 0,
      };
      ribbonStates.push(state);
      pos.set(state.x, state.y, state.z);
      mat4.compose(pos, quat.identity(), scale);
      ribbonInst!.setMatrixAt(i, mat4);
      ribbonInst!.setColorAt(i, col.setHex(colors[i % colors.length]));
    });
    ribbonInst.instanceMatrix.needsUpdate = true;
    if (ribbonInst.instanceColor) ribbonInst.instanceColor.needsUpdate = true;
    group.add(ribbonInst);
    disposables.push(() => ribbonInst!.dispose());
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
  const flagMidY = (pLeftY + pRightY) * 0.5 + 1.4;
  const radius = Math.hypot(pRightX - pLeftX, pRightY - pLeftY) * 0.5 + 1.5;
  flagInst.boundingSphere = new THREE.Sphere(new THREE.Vector3(midX, flagMidY, -3.9), radius);
  group.add(flagInst);
  disposables.push(
    () => flagGeo.dispose(),
    () => flagMat.dispose(),
    () => flagInst.dispose(),
  );

  // Sculpted theme-matched summit crown framing the finish line beneath the giant sun.
  const crownX = level.summitX + 25;
  const crownStyle = styleAt(crownX, biomes, true);
  if (themeProfile.summitCrownStyle === 'none') {
    // Clean minimal summit: flagpole only, no campaign rock crown.
  } else if (themeProfile.summitCrownStyle === 'volcanic') {
    const cMain = makeBasaltColumn(1.45, 0, crownStyle);
    cMain.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.75, 0.14), -4.15);
    const cLeft = makeRock(1.15, false, 1, 0x3b333d, crownStyle, themeId);
    cLeft.position.set(toX(crownX - 42), slopeSinkY(sim, crownX - 42, 0.65, 0.14), -4.45);
    const cRight = makeBasaltColumn(1.1, 2, crownStyle);
    cRight.position.set(toX(crownX + 44), slopeSinkY(sim, crownX + 44, 0.6, 0.14), -4.45);
    decor.add(cMain, cLeft, cRight);
  } else if (themeProfile.summitCrownStyle === 'celestial') {
    // The Sun's cottage already frames the flag.
  } else if (themeProfile.summitCrownStyle === 'desert') {
    const cMain = makeRock(1.55, false, 0, 0xd4965b, crownStyle, themeId);
    cMain.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.85, 0.14), -4.15);
    const obL = part(new THREE.CylinderGeometry(0.18, 0.34, 2.3, 4), 0xdca568, {
      outline: crownStyle.outline ?? 0.015,
      ink: crownStyle.ink,
      castShadow: true,
    });
    obL.position.set(toX(crownX - 46), slopeSinkY(sim, crownX - 46, 0.45, 0.12) + 1.1, -4.45);
    obL.rotation.y = Math.PI / 4;
    const capL = part(new THREE.ConeGeometry(0.24, 0.48, 4), 0xf4c44e, {
      outline: crownStyle.outline ?? 0.014,
      emissive: 0x4a2f08,
    });
    capL.position.set(toX(crownX - 46), obL.position.y + 1.38, -4.45);
    capL.rotation.y = Math.PI / 4;
    const cRight = makeRock(1.1, false, 2, 0xc27b48, crownStyle, themeId);
    cRight.position.set(toX(crownX + 44), slopeSinkY(sim, crownX + 44, 0.65, 0.14), -4.45);
    decor.add(cMain, obL, capL, cRight);
  } else if (themeId === 'sunny') {
    // Staggered slate alpine crags with angled snow caps so the summit silhouettes sharply beneath the Practice Sun.
    const crownBase = makeRock(1.7, false, 0, 0x626c80, crownStyle);
    crownBase.scale.set(1.15, 1.25, 0.95);
    crownBase.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.85, 0.18), -4.25);
    crownBase.rotation.set(0.08, 0.4, -0.1);
    const crownSideL = makeRock(1.15, false, 1, 0x525c70, crownStyle);
    crownSideL.scale.set(0.9, 1.45, 0.9);
    crownSideL.position.set(toX(crownX - 48), slopeSinkY(sim, crownX - 48, 0.55, 0.2), -4.55);
    crownSideL.rotation.set(-0.05, 1.1, 0.16);
    const crownSideR = makeRock(0.92, false, 2, 0x6f798e, crownStyle);
    crownSideR.scale.set(1.25, 0.88, 0.85);
    crownSideR.position.set(toX(crownX + 52), slopeSinkY(sim, crownX + 52, 0.6, 0.2), -4.45);
    crownSideR.rotation.set(0.1, 2.0, -0.2);
    decor.add(crownBase, crownSideL, crownSideR);
  } else {
    const crownBase = makeSnowyRock(1.75, 0, crownStyle);
    crownBase.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.9, 0.14), -4.15);
    const crownSideL = makeSnowyRock(1.05, 1, crownStyle);
    crownSideL.position.set(toX(crownX - 42), slopeSinkY(sim, crownX - 42, 0.6, 0.14), -4.45);
    const crownSideR = makeSnowyRock(1.1, 2, crownStyle);
    crownSideR.position.set(toX(crownX + 44), slopeSinkY(sim, crownX + 44, 0.6, 0.14), -4.45);
    decor.add(crownBase, crownSideL, crownSideR);
  }

  let lastT: number | null = null;
  let flagWhip = 0;
  const ribbonPos = new THREE.Vector3();
  const ribbonScale = new THREE.Vector3(1, 1, 1);
  const ribbonEuler = new THREE.Euler();

  return {
    onEvents(events: readonly SimEvent[]) {
      for (const e of events) {
        if (e.type === 'death') {
          for (const b of incidentBoards) {
            if (!b.flipped) {
              b.flipped = true;
              b.flipAge = 0;
              b.wobbleAge = 0;
            } else {
              b.wobbleAge = 0;
            }
          }
        } else if (e.type === 'gust') {
          const norm = Math.max(0.25, Math.min(1.3, e.strength / Math.max(0.1, POWERS.gust.maxStrength)));
          if (Math.abs(e.x - level.summitX) <= 720) {
            flagWhip = Math.max(flagWhip, norm);
          }
          for (const r of ribbonStates) {
            if (Math.abs(fromX(r.x) - e.x) <= 450) r.whip = Math.max(r.whip, norm);
          }
        }
      }
    },
    reset() {
      for (const b of incidentBoards) {
        b.flipped = false;
        b.flipAge = 0;
        b.wobbleAge = Infinity;
        b.pivot.rotation.x = 0;
      }
      flagWhip = 0;
      for (const r of ribbonStates) r.whip = 0;
      lastT = null;
    },
    update(t: number, activeSim?: Sim) {
      const dt = lastT === null ? 0.016 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;

      // Incident counter flips from 1 to 0 on first death, then wobbles on later deaths.
      const smooth = (p: number) => p * p * (3 - 2 * p);
      for (const b of incidentBoards) {
        if (!b.flipped) {
          b.pivot.rotation.x = 0;
          continue;
        }
        b.flipAge += dt;
        b.wobbleAge += dt;
        let angle = -Math.PI * smooth(Math.min(1, b.flipAge / 0.5));
        if (b.flipAge >= 0.5) {
          const settle = b.flipAge - 0.5;
          angle += Math.exp(-4.5 * settle) * Math.sin(15 * settle) * 0.26;
        }
        if (b.flipAge >= 0.5 && b.wobbleAge < 1.1) {
          angle += Math.exp(-5 * b.wobbleAge) * Math.sin(17 * b.wobbleAge) * 0.22;
        }
        b.pivot.rotation.x = angle;
      }

      const wind = activeSim && activeSim.wind.phase === 'blow' ? activeSim.wind.strength : 0;
      const windDir = activeSim?.wind.dir ?? -1;
      flagWhip = Math.max(0, flagWhip - dt * 1.7);
      const flagBoost = Math.max(flagWhip, wind * 1.15);
      for (let i = 0; i < flagPts.length; i++) {
        const amp = 0.34 + flagBoost * 1.0;
        const freq = 5.2 + flagBoost * 4.2;
        tmpEuler.set(
          Math.sin(t * freq + i * 0.75) * amp,
          Math.sin(t * freq * 0.45 + i * 0.3) * flagBoost * 0.32,
          Math.cos(t * (freq * 0.8) + i * 0.5) * 0.12 + windDir * flagBoost * 0.14,
        );
        tmpQuat.setFromEuler(tmpEuler);
        tmpMat.compose(flagPts[i], tmpQuat, tmpScale);
        flagInst.setMatrixAt(i, tmpMat);
      }
      flagInst.instanceMatrix.needsUpdate = true;

      if (ribbonInst) {
        for (let i = 0; i < ribbonStates.length; i++) {
          const r = ribbonStates[i];
          r.whip = Math.max(0, r.whip - dt * 2.1);
          const boost = Math.max(r.whip, wind * 0.9);
          const amp = 0.26 + boost * 0.9;
          const freq = 4.8 + boost * 4.0;
          ribbonEuler.set(
            Math.sin(t * freq * 0.42 + r.phase) * amp * 0.55,
            Math.sin(t * freq + r.phase) * amp * 0.9,
            -0.12 + Math.sin(t * freq * 0.7 + r.phase * 1.7) * amp * 0.45 + windDir * boost * 0.2,
          );
          ribbonQuat.setFromEuler(ribbonEuler);
          ribbonPos.set(r.x, r.y, r.z);
          tmpMat.compose(ribbonPos, ribbonQuat, ribbonScale);
          ribbonInst.setMatrixAt(i, tmpMat);
        }
        ribbonInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const fn of disposables) fn();
      disposables.length = 0;
    },
  };
}

// Local scratch used only by ribbon matrix updates.
const ribbonQuat = new THREE.Quaternion();
