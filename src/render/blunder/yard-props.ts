import * as THREE from 'three';
import { blunder } from '../../sim/levels/mt-blunder';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  CYL_FINE_GEO as cyl,
  DISC_GEO as discGeo,
  DODEC_GEO as rockGeo,
  PYRAMID_GEO as pyramid,
  SPHERE_GEO as sphere,
  makeGroup as group,
} from '../mountain-kit';
import {
  honeyMat,
  smokeMat,
  addBaseDressing,
  addGableRoof,
  addShadow,
  addWindow,
  beam,
  detail,
  solid,
  stripedPad,
  CEDAR,
  COPPER,
  CREAM,
  DEEP_RED,
  HAZARD_YEL,
  INK,
  OAK_DARK,
  OAK_LIGHT,
  OAK_MID,
  SIGNAL_RED,
  STONE_DARK,
  STONE_LIGHT,
  STONE_MID,
  TEAL_IRON,
  WHITE,
  WOOD_GRAIN,
  type BlunderContext,
} from './materials';

export function buildApiary(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    // =========================================================================
    // ACT 1A: RANGER APIARY YARD (harmonized autumn palette + hillside dressing)
    // =========================================================================
    const standX = blunder.apiary.standX;
    const standSlope = -Math.atan(sim.slopeAt(standX));
    const stand = group(root, standX, -sim.heightAt(standX), -44);
    solid(stand, STONE_MID, 0, -8, 0, 128, 22, 48, standSlope, cube, 0.015);
    addShadow(stand, 0, 0, 8, 134, 52, standSlope);
    addBaseDressing(stand, 60, -8, 1);
    for (let i = 0; i < 2; i++) {
      const ox = (i - 0.5) * 44;
      solid(stand, CREAM, ox, 24, 0, 32, 46, 28, 0, cube, 0.018);
      solid(stand, TEAL_IRON, ox, 50, 0, 38, 7, 34, 0, cube, 0.014);
      for (const hy of [16, 27, 38]) detail(stand, OAK_DARK, ox, hy, 15, 22, 3, 2);
      detail(stand, honeyMat.color.getHex(), ox + (i ? -4 : 5), 22, 16, 6, 8, 2);
    }
    for (const px of [-54, 54]) {
      solid(stand, OAK_DARK, px, 46, 6, 8, 92, 8, 0, cube, 0.016);
      beam(stand, OAK_MID, px, 72, px * 0.72, 92, 6, 5);
    }
    for (let i = 0; i < 6; i++) {
      const col = i % 2 === 0 ? SIGNAL_RED : WHITE;
      detail(stand, col, -45 + i * 18, 96, 8, 18.4, 10, 44, -0.06);
      detail(stand, col, -45 + i * 18, 88, 28, 16, 11, 5, 0, sphere);
    }
    solid(stand, STONE_LIGHT, -68, 12, 10, 14, 24, 14, 0, cyl, 0.016);
    detail(stand, COPPER, -68, 27, 10, 10, 10, 10, 0, cone);
    const apiaryDrip = new THREE.Mesh(sphere, honeyMat);
    apiaryDrip.scale.set(7, 11, 7);
    apiaryDrip.position.set(16, 80, 22);
    stand.add(apiaryDrip);
    moves.push((_r, t) => {
      const cycle = (t * 0.9) % 1;
      apiaryDrip.position.y = 82 - cycle * 44;
      apiaryDrip.scale.set(6.5 + cycle * 2, 10.5 - cycle * 3, 6.5);
    });

    // Destructible Weathered Cedar Split-Rail Apiary Fence + perched honey pot
    const fenceX = blunder.apiary.fenceX;
    const fence = group(root, fenceX, -sim.heightAt(fenceX), 0);
    // Three sturdy bark-brown timber posts with beveled caps
    for (const [px, hVar, tilt] of [
      [-28, 46, 0.05],
      [0, 44, -0.04],
      [28, 48, -0.06],
    ] as const) {
      solid(fence, OAK_DARK, px, hVar * 0.5, 0, 8, hVar, 8, tilt, cyl, 0.015);
      detail(fence, OAK_MID, px, hVar + 2, 0, 9.5, 4, 9.5, tilt, cyl);
    }
    // Two hand-split cedar cross-rails & a rustic diagonal brace
    solid(fence, OAK_MID, 0, 33, 2, 68, 6.5, 5, 0.025, cube, 0.012);
    solid(fence, OAK_LIGHT, 0, 16, 2, 68, 6.5, 5, -0.02, cube, 0.012);
    detail(fence, OAK_DARK, -14, 24, -1, 30, 5, 4, 0.58);
    // Tiny golden honey pot balanced atop the right fence post (flies away when smashed!)
    const postPot = new THREE.Mesh(sphere, honeyMat);
    postPot.position.set(28, 55, 0);
    postPot.scale.set(9.5, 10, 9.5);
    fence.add(postPot);
    detail(fence, OAK_MID, 28, 61, 0, 8, 3, 8, 0, cyl);
    addShadow(fence, 0, 0, 2, 74, 22, -Math.atan(sim.slopeAt(fenceX)));
    moves.push((r) => {
      fence.visible = r.apiaryFenceBrokenAt < 0;
    });

    // Destructible Honey Shed (weathered barn-rust gable, stone plinth, mullioned amber window, jars)
    const shedX = blunder.apiary.shedX;
    const shedSlope = -Math.atan(sim.slopeAt(shedX));
    const shed = group(root, shedX, -sim.heightAt(shedX), -22);
    solid(shed, STONE_MID, 0, -14, 0, 108, 32, 64, shedSlope, cube, 0.015);
    addShadow(shed, 0, 0, 18, 128, 52, shedSlope);
    addBaseDressing(shed, 54, -2, 2);
    solid(shed, CREAM, 0, 40, 0, 96, 78, 54, 0, cube, 0.018);
    for (const sx of [-48, 48]) detail(shed, OAK_MID, sx, 40, 27, 6, 78, 5);
    addGableRoof(shed, 0x246565, 0x173846, 78, 102, 56, 36);
    // A striped market awning and a bee-shaped gilded trade sign.
    for (let i = 0; i < 7; i++) {
      const color = i % 2 ? CREAM : HAZARD_YEL;
      detail(shed, color, (i - 3) * 14, 73, 39, 14, 5, 28).rotation.x = 0.29;
      detail(shed, color, (i - 3) * 14, 68, 51, 14, 12, 5, 0, sphere);
    }
    const bee = group(shed, 0, 94, 37);
    for (const side of [-1, 1]) detail(bee, WHITE, side * 8, 8, 0, 14, 21, 6, -side * 0.6, sphere);
    detail(bee, INK, 0, 0, 2, 38, 23, 10, 0, sphere);
    for (const x of [-7, 5]) detail(bee, HAZARD_YEL, x, 0, 5, 8, 21, 7, 0, sphere);
    detail(bee, WHITE, 13, 2, 7, 4, 4, 4, 0, sphere);
    detail(shed, OAK_DARK, -24, 3, 30, 32, 6, 12);
    detail(shed, TEAL_IRON, -24, 28, 28, 24, 48, 4);
    detail(shed, OAK_LIGHT, -17, 26, 31, 4, 4, 3, 0, sphere);
    addWindow(shed, 20, 48, 27, 28, 22, OAK_DARK);
    detail(shed, OAK_MID, 20, 32, 31, 42, 4, 10);
    for (let i = 0; i < 3; i++) {
      const jar = new THREE.Mesh(cyl, honeyMat);
      jar.position.set(8 + i * 12, 39, 32);
      jar.scale.set(8, 12, 8);
      shed.add(jar);
      detail(shed, SIGNAL_RED, 8 + i * 12, 46, 32, 9, 3, 9, 0, cyl);
    }
    const shedRuins = group(root, shedX, -sim.heightAt(shedX), -22);
    solid(shedRuins, OAK_MID, -26, 8, 0, 28, 14, 38, -0.35, cube, 0.018);
    solid(shedRuins, SIGNAL_RED, 22, 10, 4, 48, 10, 42, 0.25, cube, 0.018);
    const honeyPuddle = new THREE.Mesh(discGeo, honeyMat);
    honeyPuddle.rotation.x = -Math.PI / 2;
    honeyPuddle.position.set(4, 2, 14);
    honeyPuddle.scale.set(82, 44, 1);
    shedRuins.add(honeyPuddle);
    shedRuins.visible = false;
    moves.push((r) => {
      shed.visible = r.honeyShedBrokenAt < 0;
      shedRuins.visible = r.honeyShedBrokenAt >= 0;
    });
 }

export function buildSeesaw(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    // =========================================================================
    // ACT 2A: PHYSICAL WALKABLE SEESAW CRAG (at z = 0 matching seesawBody 1:1!)
    // =========================================================================
    const ssX = blunder.seesaw.pivotX;
    const ssY = -sim.heightAt(ssX);
    const fulcrum = group(root, ssX, ssY, 0);
    addShadow(fulcrum, 0, 0, 2, 92, 42, -Math.atan(sim.slopeAt(ssX)));
    addBaseDressing(fulcrum, 38, -14, 3);
    // Heavy stone-cribbed timber fulcrum sitting solidly under the pivot
    solid(fulcrum, STONE_MID, 0, 8, -4, 62, 20, 44, 0, pyramid, 0.018);
    beam(fulcrum, OAK_DARK, -18, 2, 0, 22, 20, 7);
    beam(fulcrum, OAK_DARK, 18, 2, 0, 22, 20, 7);
    beam(fulcrum, OAK_DARK, -18, 2, 0, 22, -20, 7);
    beam(fulcrum, OAK_DARK, 18, 2, 0, 22, -20, 7);
    detail(fulcrum, TEAL_IRON, 0, 20, 22, 12, 12, 6, 0, cyl).rotation.x = Math.PI / 2;
    const ssPlank = group(root, ssX, ssY + 20, 0);
    solid(ssPlank, OAK_LIGHT, 0, 0, 0, blunder.seesaw.halfSpan * 2 + 12, 12, 36, 0, cube, 0.015);
    detail(ssPlank, OAK_MID, 0, 6.2, 0, blunder.seesaw.halfSpan * 2 + 8, 3, 30);
    for (const sx of [-blunder.seesaw.halfSpan, blunder.seesaw.halfSpan]) {
      detail(ssPlank, TEAL_IRON, sx, 0, 0, 9, 15, 38);
    }
    // Left launch end: subtle painted cream boot-launch chevron pad
    detail(ssPlank, CREAM, -blunder.seesaw.halfSpan * 0.62, 8.2, 0, 42, 3.5, 28);
    detail(ssPlank, SIGNAL_RED, -blunder.seesaw.halfSpan * 0.62, 10.4, 0, 20, 3, 18);
    // Right boulder drop end: weathered striped timber bullseye target (no sci-fi cyan ring!)
    const ssPad = stripedPad(ssPlank, blunder.seesaw.padX - ssX, 11, 0, 56, 11, 34, 5);
    const ssBullOuter = detail(ssPlank, SIGNAL_RED, blunder.seesaw.padX - ssX, 17.2, 0, 28, 2.5, 24, 0, cyl);
    const ssBullInner = detail(ssPlank, WHITE, blunder.seesaw.padX - ssX, 18.2, 0, 14, 2.5, 14, 0, cyl);
    moves.push((r, t, alpha) => {
      const ang = THREE.MathUtils.lerp(r.previousSeesawAngle, r.seesawAngle, alpha);
      ssPlank.rotation.z = -ang;
      const pulse = 1 + Math.sin(t * 5) * 0.05;
      ssBullOuter.scale.set(28 * pulse, 2.5, 24 * pulse);
      ssBullInner.scale.set(14 * pulse, 2.5, 14 * pulse);
      ssPad.position.y = 11;
    });
 }

export function buildCrane(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    // =========================================================================
    // ACT 3A: LUMBERYARD DOMINOES (Autumn-harmonized Crane, Log Cradle, Cookhouse)
    // =========================================================================
    const craneX = blunder.lumberyard.craneX + 95;
    const crane = group(root, craneX, -sim.heightAt(craneX), -62);
    solid(crane, STONE_MID, -16, -6, 0, 48, 22, 42, 0, cube, 0.015);
    addShadow(crane, -16, 0, 8, 66, 36);
    solid(crane, OAK_MID, -18, 86, 0, 14, 174, 14, 0, cube, 0.016);
    solid(crane, SIGNAL_RED, 16, 164, 0, 96, 14, 14, 0, cube, 0.015);
    beam(crane, CREAM, -18, 114, 34, 164, 6, 6);
    beam(crane, TEAL_IRON, -18, 164, -42, 44, 0, 3.5);
    solid(crane, STONE_DARK, -38, 158, 0, 26, 20, 24, 0, cube, 0.018);
    const craneHook = group(crane, 52, 162, 0);
    detail(craneHook, INK, 0, -28, 0, 3, 56, 3);
    detail(craneHook, HAZARD_YEL, 0, -58, 0, 14, 14, 10, 0, rockGeo);
    moves.push((r, t) => {
      crane.visible = r.craneBrokenAt < 0;
      if (crane.visible) craneHook.rotation.z = Math.sin(t * 2.2) * 0.14;
    });

 }

export function buildCookhouse(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    const ckX = blunder.lumberyard.cookhouseX;
    const ckSlope = -Math.atan(sim.slopeAt(ckX));
    const cookhouse = group(root, ckX, -sim.heightAt(ckX), -22);
    solid(cookhouse, STONE_MID, 0, -14, 0, 118, 32, 66, ckSlope, cube, 0.015);
    addShadow(cookhouse, 0, 0, 18, 138, 56, ckSlope);
    addBaseDressing(cookhouse, 60, -4, 6);
    solid(cookhouse, CEDAR, 0, 44, 0, 104, 86, 56, 0, cube, 0.018);
    for (const sx of [-52, 52]) detail(cookhouse, OAK_MID, sx, 44, 28, 6, 86, 5);
    for (let y = 7; y < 86; y += 11) {
      detail(cookhouse, OAK_DARK, 0, y, 28, 106, 2, 1);
      for (const side of [-1, 1]) {
        detail(cookhouse, WOOD_GRAIN, side * 52, y, 32, 9, 4, 9, 0, cyl).rotation.x = Math.PI / 2;
      }
    }
    addGableRoof(cookhouse, SIGNAL_RED, DEEP_RED, 86, 112, 58, 48);
    detail(cookhouse, DEEP_RED, 0, 88, 33, 110, 9, 8);
    detail(cookhouse, INK, 0, 104, 33, 21, 4, 21, 0, cyl).rotation.x = Math.PI / 2;
    detail(cookhouse, HAZARD_YEL, 0, 104, 36, 15, 3, 15, 0, cyl).rotation.x = Math.PI / 2;
    for (const x of [-4, 40]) detail(cookhouse, TEAL_IRON, x, 48, 31, 8, 30, 5);
    solid(cookhouse, STONE_MID, 36, 116, -12, 20, 48, 20, 0, cube, 0.016);
    detail(cookhouse, STONE_LIGHT, 36, 141, -12, 24, 6, 24);
    detail(cookhouse, OAK_DARK, -26, 3, 32, 30, 6, 12);
    detail(cookhouse, TEAL_IRON, -26, 28, 29, 24, 52, 4);
    detail(cookhouse, HAZARD_YEL, -19, 26, 32, 4, 4, 3, 0, sphere);
    detail(cookhouse, HAZARD_YEL, -44, 68, 30, 12, 14, 12, 0, cone);
    addWindow(cookhouse, 18, 48, 28, 34, 24, TEAL_IRON);
    solid(cookhouse, OAK_MID, -72, 12, 16, 22, 24, 22, 0, cyl, 0.018);
    detail(cookhouse, WOOD_GRAIN, -72, 24.5, 16, 20, 2, 20, 0, cyl);
    for (let li = 0; li < 3; li++) detail(cookhouse, li % 2 ? OAK_LIGHT : OAK_DARK, 66, 8 + li * 8, 18, 24, 7, 16);
    const cookSmokes = Array.from({ length: 3 }, () => {
      const sm = new THREE.Mesh(sphere, smokeMat);
      cookhouse.add(sm);
      return sm;
    });
    const cookRuins = group(root, ckX, -sim.heightAt(ckX), -22);
    solid(cookRuins, SIGNAL_RED, 16, 12, 0, 62, 12, 48, 0.22, cube, 0.018);
    solid(cookRuins, CREAM, -26, 10, 4, 34, 18, 36, -0.3, cube, 0.018);
    cookRuins.visible = false;
    moves.push((r, t) => {
      cookhouse.visible = r.cookhouseBrokenAt < 0;
      cookRuins.visible = r.cookhouseBrokenAt >= 0;
      if (cookhouse.visible) {
        cookSmokes.forEach((sm, i) => {
          const cyc = (t * 0.42 + i / cookSmokes.length) % 1;
          sm.position.set(36 - cyc * 34 + Math.sin(t * 2 + i) * 6, 146 + cyc * 64, -12);
          sm.scale.setScalar(10 + cyc * 22);
        });
      }
    });
 }
