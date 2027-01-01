import * as THREE from 'three';
import { blunder } from '../../sim/levels/mt-blunder';
import { flumeTroughY } from '../../sim/blunder';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  CYL_FINE_GEO as cyl,
  DODEC_GEO as rockGeo,
  SPHERE_GEO as sphere,
  makeGroup as group,
} from '../mountain-kit';
import {
  blunderWaterMat,
  curvedWaterfallGeo,
  flumeRapidsMat,
  foamMat,
  honeyMat,
  ringGeo,
  trapezoidWaterGeo,
  trunkGeo,
  waterfallShaderMat,
  addReedCluster,
  addShadow,
  addWindow,
  beam,
  detail,
  millWheel,
  solid,
  stripedPad,
  APPLE_RED,
  CEDAR,
  CREAM,
  HAZARD_YEL,
  MOSS,
  OAK_DARK,
  OAK_LIGHT,
  OAK_MID,
  PINE_LIGHT,
  PINE_TEAL,
  SIGNAL_RED,
  STONE_DARK,
  STONE_LIGHT,
  STONE_MID,
  STRAW,
  TEAL_IRON,
  WOOD_GRAIN,
  type BlunderContext,
} from './materials';
import { fillCanyonDepth } from './bridge-lookout';

export function buildHoneyBarrelMesh(parent: THREE.Object3D, hoopColor: number) {
  const bodyCyl = solid(parent, OAK_LIGHT, 0, 0, 0, 46, 48, 46, 0, cyl, 0.022);
  bodyCyl.rotation.x = Math.PI / 2;
  const endCapF = detail(parent, OAK_MID, 0, 0, 24.5, 42, 2, 42, 0, cyl);
  endCapF.rotation.x = Math.PI / 2;
  for (const zo of [-19, 0, 19]) {
    const hoop = detail(parent, hoopColor, 0, 0, zo, 48.5, 6.5, 48.5, 0, cyl);
    hoop.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    detail(parent, CREAM, Math.cos(a) * 16, Math.sin(a) * 16, 26.5, 11, 5, 2.5, a);
  }
  const bung = new THREE.Mesh(sphere, honeyMat);
  bung.position.set(0, 22, 0);
  bung.scale.set(14, 9, 14);
  parent.add(bung);
}

export function buildFlumeLogMesh(parent: THREE.Object3D, bandColor: number): THREE.Mesh {
  solid(parent, CEDAR, 0, 0, 0, 24, 88, 24, -Math.PI / 2, cyl, 0.02);
  detail(parent, OAK_DARK, 0, 9, 0, 56, 5, 16);
  detail(parent, WOOD_GRAIN, 44, 0, 0, 20, 3, 20, -Math.PI / 2, cyl);
  detail(parent, WOOD_GRAIN, -44, 0, 0, 20, 3, 20, -Math.PI / 2, cyl);
  detail(parent, bandColor, 22, 0, 0, 27, 6, 27, -Math.PI / 2, cyl);
  detail(parent, bandColor, -22, 0, 0, 27, 6, 27, -Math.PI / 2, cyl);
  const bowWake = new THREE.Mesh(sphere, foamMat);
  bowWake.position.set(42, -6, 0);
  bowWake.scale.set(16, 10, 26);
  bowWake.renderOrder = 3;
  parent.add(bowWake);
  return bowWake;
}

export function buildBarrelCreek(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    // =========================================================================
    // ACT 1B: RUNAWAY HONEY BARREL, ORCHARD CRATES, LOW PINE ARCH & CREEK RAPIDS
    // =========================================================================
    const chockX = blunder.barrel.startX + 24;
    const chock = stripedPad(root, chockX, -sim.heightAt(chockX) + 9, 4, 28, 18, 24, 4);
    moves.push((r) => {
      chock.visible = r.barrelChockBrokenAt < 0;
    });

    const barrelGrp = group(root, blunder.barrel.startX, -sim.heightAt(blunder.barrel.startX) + 24, 0);
    const barrelSpin = group(barrelGrp, 0, 0, 0);
    buildHoneyBarrelMesh(barrelSpin, TEAL_IRON);
    const barrelShadow = addShadow(root, blunder.barrel.startX, -sim.heightAt(blunder.barrel.startX), 0, 56, 34);
    moves.push((r, t, alpha) => {
      const intact = r.barrelBrokenAt < 0;
      barrelGrp.visible = intact;
      const bx = THREE.MathUtils.lerp(r.previousBarrelX, r.barrelX, alpha);
      const overCreek = bx > blunder.barrel.creek.x1 - 8 && bx < blunder.barrel.creek.x2 + 8;
      barrelShadow.visible = intact && !overCreek;
      if (!intact) return;
      const by = THREE.MathUtils.lerp(r.previousBarrelY, r.barrelY, alpha);
      const ang = THREE.MathUtils.lerp(r.previousBarrelAngle, r.barrelAngle, alpha);
      const idleRock = r.barrelChockBrokenAt < 0 ? Math.sin(t * 4.5) * 0.1 : 0;
      barrelGrp.position.set(bx, -by, 0);
      barrelSpin.rotation.z = -(ang + idleRock);
      barrelShadow.position.set(bx, -sim.heightAt(bx) + 1.5, 0);
    });

    const ofX = blunder.barrel.fenceX;
    const oFence = group(root, ofX, -sim.heightAt(ofX), 0);
    for (let i = -1; i <= 1; i++) solid(oFence, OAK_MID, i * 18, 22, 0, 8, 44, 8, 0, cube, 0.016);
    detail(oFence, CREAM, 0, 30, 5, 52, 7, 4);
    detail(oFence, SIGNAL_RED, 0, 16, 5, 52, 7, 4);
    addShadow(oFence, 0, 0, 2, 62, 20, -Math.atan(sim.slopeAt(ofX)));
    moves.push((r) => {
      oFence.visible = r.orchardFenceBrokenAt < 0;
    });

    const crX = blunder.barrel.cratesX;
    const oCrates = group(root, crX, -sim.heightAt(crX), 0);
    addShadow(oCrates, 0, 0, 4, 72, 34, -Math.atan(sim.slopeAt(crX)));
    for (const cx of [-16, 16]) {
      solid(oCrates, OAK_LIGHT, cx, 14, 0, 27, 26, 26, 0, cube, 0.018);
      for (const sx of [-11, 11]) detail(oCrates, OAK_DARK, cx + sx, 14, 14, 4, 26, 2);
      detail(oCrates, OAK_DARK, cx, 14, 14, 24, 3.5, 2);
    }
    for (let i = 0; i < 5; i++) detail(oCrates, APPLE_RED, -20 + i * 10, 31 + (i % 2) * 3, 4, 10, 10, 10, 0, sphere);
    // Charming autumn scarecrow behind the apple crates
    detail(oCrates, OAK_MID, 0, 46, -12, 7, 74, 7);
    detail(oCrates, OAK_MID, 0, 58, -12, 54, 6, 6);
    solid(oCrates, SIGNAL_RED, 0, 52, -12, 24, 26, 12, 0, cube, 0.018);
    detail(oCrates, STRAW, -28, 58, -12, 10, 8, 8, 0.3, cone);
    detail(oCrates, STRAW, 28, 58, -12, 10, 8, 8, -0.3, cone);
    solid(oCrates, STRAW, 0, 74, -12, 22, 22, 20, 0, sphere, 0.02);
    solid(oCrates, OAK_DARK, 0, 84, -12, 32, 6, 30, 0.08, cyl, 0.015);
    solid(oCrates, OAK_DARK, 0, 92, -12, 18, 12, 18, 0.08, cyl, 0.015);
    moves.push((r) => {
      oCrates.visible = r.orchardCratesBrokenAt < 0;
    });

    // Unmistakable Low Overhanging Splintered Pine Arch (set at Gary's head height atop the grounded barrel!)
    const pineX = blunder.barrel.pineX;
    const oPine = group(root, pineX, -sim.heightAt(pineX), 0);
    addShadow(oPine, 0, 0, 4, 96, 38, -Math.atan(sim.slopeAt(pineX)));
    // Broken stump rooted behind the lane so the barrel rolls cleanly below while the low bough overhangs head height!
    solid(oPine, OAK_DARK, 28, 42, -22, 22, 86, 22, 0.08, trunkGeo, 0.02);
    solid(oPine, STONE_MID, 38, 10, -18, 28, 18, 24, 0.14, rockGeo, 0.015, false);
    const pineArch = group(oPine, 24, 78, -16);
    // Cracked horizontal-leaning main trunk arching straight across Gary's head lane (z = 0)!
    solid(pineArch, OAK_MID, -26, 8, 16, 86, 18, 18, -0.14, trunkGeo, 0.02);
    // Exposed pale wood splinters at the snapped elbow
    detail(pineArch, WOOD_GRAIN, 12, 4, 16, 16, 14, 14, 0.25);
    // Bold weathered hazard clearance board & dangling flags hanging right at Gary's head height!
    stripedPad(pineArch, -24, 2, 22, 56, 15, 16, 5);
    const pineFlagL = detail(pineArch, SIGNAL_RED, -42, -14, 22, 11, 18, 3);
    const pineFlagR = detail(pineArch, HAZARD_YEL, -8, -14, 22, 11, 18, 3);
    // Autumn steel-blue pine foliage tiers crowning above the arch (matching Mt. Blunder's mountain pines!)
    for (const [bx, by, tw, th, col, rot] of [
      [-14, 34, 88, 52, PINE_TEAL, 0.12],
      [-28, 62, 68, 46, PINE_LIGHT, 0.05],
      [-38, 86, 46, 38, PINE_TEAL, -0.04],
    ] as const) {
      solid(pineArch, col, bx, by, 10, tw, th, tw * 0.85, rot, cone, 0.018);
    }
    moves.push((r, t) => {
      oPine.visible = r.orchardPineBrokenAt < 0;
      if (oPine.visible) {
        pineArch.rotation.z = Math.sin(t * 3.6) * 0.035;
        pineFlagL.rotation.z = Math.sin(t * 7.5) * 0.22;
        pineFlagR.rotation.z = Math.sin(t * 7.5 + 1.1) * 0.22;
      }
    });

    // Forest Creek Crossing: sunlit mountain stream sitting naturally near bank level (never a dark basement shaft!).
    const ck = blunder.barrel.creek;
    const ckSpan = ck.x2 - ck.x1;
    const ckMid = (ck.x1 + ck.x2) * 0.5;
    const ckDepth = Math.max(48, ck.floorY - ck.surfaceY);
    // Submerged riverbed cobbles & a sunken honey barrel visible through the translucent stream!
    for (let i = 0; i < 7; i++) {
      const sx = ck.x1 + 24 + (i / 6) * (ckSpan - 48);
      detail(root, i % 2 ? STONE_DARK : STONE_MID, sx, -ck.floorY + 12 + (i % 2) * 7, -28 + (i % 3) * 28, 28, 16, 26, i * 0.4, rockGeo);
    }
    const sunkBarrel = detail(root, OAK_DARK, ckMid + 10, -ck.floorY + 24, -18, 30, 32, 30, 0.42, cyl);
    sunkBarrel.rotation.x = Math.PI / 2;
    // Natural bank-side mossy boulders cradling both sloped creek lips so the stream never looks rectangular!
    for (const [bx, by, bz, bw, bh, rot] of [
      [ck.x1 + 4, -4322, 54, 34, 24, 0.22],
      [ck.x1 + 14, -4348, -48, 38, 26, -0.18],
      [ck.x2 - 4, -4340, 56, 36, 24, -0.2],
      [ck.x2 - 14, -4362, -46, 34, 24, 0.16],
    ] as const) {
      solid(root, STONE_MID, bx, by, bz, bw, bh, 30, rot, rockGeo, 0.015, false);
      detail(root, MOSS, bx, by + bh * 0.42, bz, bw * 0.65, 7, 20, rot * 0.5, sphere);
    }
    // Contoured trapezoidal water volume tucked cleanly inside the sloped U-shaped creek banks!
    const creekWater = new THREE.Mesh(trapezoidWaterGeo, blunderWaterMat);
    creekWater.position.set(ckMid, -ck.surfaceY - ckDepth * 0.5, -6);
    creekWater.scale.set(ckSpan - 6, ckDepth, 150);
    creekWater.renderOrder = 2;
    root.add(creekWater);
    // Bank reeds & driftwood flanking both creek lips.
    addReedCluster(root, ck.x1 - 18, -sim.heightAt(ck.x1 - 18), -26, 1.0);
    addReedCluster(root, ck.x2 + 22, -sim.heightAt(ck.x2 + 22), -22, 0.92);
    detail(root, OAK_DARK, ck.x1 + 8, -4324, -36, 38, 7, 8, -0.25);
    const creekFoams = Array.from({ length: 4 }, () => {
      const fm = new THREE.Mesh(sphere, foamMat);
      fm.scale.set(22, 4.5, 18);
      fm.renderOrder = 3;
      root.add(fm);
      return fm;
    });
    moves.push((_r, t) => {
      creekFoams.forEach((fm, i) => {
        const u = (t * 0.65 + i / creekFoams.length) % 1;
        fm.position.set(ck.x1 + 20 + u * (ckSpan - 40), -ck.surfaceY + 1.5 + Math.sin(t * 7 + i * 2) * 2.2, (i % 2 ? 22 : -18));
      });
    });

    const bumper = group(root, blunder.barrel.bumperX, -sim.heightAt(blunder.barrel.bumperX), 0);
    addShadow(bumper, 0, 0, 2, 54, 28);
    solid(bumper, STONE_LIGHT, 0, 22, 0, 44, 42, 38, 0.2, rockGeo, 0.022);
    detail(bumper, MOSS, -2, 38, 6, 28, 9, 24, 0.14, sphere);
 }

export function buildFlume(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    // =========================================================================
    // ACT 3B: RIBBED CEDAR LOG FLUME (stave trough, battered bents, GLSL rapids, curved waterfall, millpond)
    // =========================================================================
    const fl = blunder.flume;
    // Mill race behind the loading platform. Keep all paddles behind the ride.
    const millX = fl.startX + 82;
    const mill = group(root, millX, -flumeTroughY(millX), -218);
    detail(mill, OAK_DARK, -115, 68, -40, 174, 180, 66);
    for (const x of [-195, -118, -35]) detail(mill, CEDAR, x, 68, -4, 11, 182, 8);
    for (const x of [-158, -77]) addWindow(mill, x, 114, -5, 44, 46, OAK_MID);
    detail(mill, TEAL_IRON, -115, 163, -37, 202, 14, 98, -0.08);
    detail(mill, CEDAR, -110, 181, 2, 248, 12, 21, -0.06);
    for (const side of [-1, 1]) beam(mill, OAK_DARK, side * 53, -23, 0, 80, -28, 14);
    const wheel = millWheel();
    wheel.position.y = 77;
    mill.add(wheel);
    moves.push((_run, t) => { wheel.rotation.z = ctx.reducedMotion() ? 0 : -t * 0.46; });
    fillCanyonDepth(root, fl.gapX1, fl.gapX2, 4155, fl.gapFloorY, 'flume');

    const buildFlumeSpan = (ax: number, bx2: number, splinterLeft: boolean, splinterRight: boolean) => {
      const ay = -flumeTroughY(ax);
      const by2 = -flumeTroughY(bx2);
      const len = Math.hypot(bx2 - ax, by2 - ay);
      const ang = Math.atan2(by2 - ay, bx2 - ax);
      const midX = (ax + bx2) * 0.5;
      const midY = (ay + by2) * 0.5;
      // Weathered board-sided timber trough: tall plank back, recessed lower front lip, heavy bottom sill
      solid(root, OAK_MID, midX, midY - 2, -25, len, 26, 7, ang, cube, 0.012, true);
      detail(root, OAK_LIGHT, midX, midY + 9, -25, len, 5, 8, ang);
      solid(root, OAK_MID, midX, midY - 8, 25, len, 13, 6, ang, cube, 0.012, false);
      detail(root, OAK_DARK, midX, midY - 16, 0, len, 9, 54, ang);
      // Animated GLSL whitewater rapids flowing downhill inside the chute!
      const water = new THREE.Mesh(cube, flumeRapidsMat);
      water.position.set(midX, midY - 2, 0);
      water.scale.set(len - 4, 15, 44);
      water.rotation.z = ang;
      water.renderOrder = 2;
      root.add(water);

      // External timber yoke ribs & iron tie bands every 68 px so the chute reads as crafted timber!
      for (let rx = ax + 34; rx < bx2 - 20; rx += 68) {
        const ry = -flumeTroughY(rx);
        detail(root, OAK_DARK, rx, ry - 17, 0, 7, 10, 62, ang);
        detail(root, OAK_DARK, rx, ry - 2, -29, 7, 30, 7, ang);
        detail(root, OAK_DARK, rx, ry - 6, 29, 7, 18, 7, ang);
        detail(root, TEAL_IRON, rx, ry - 12, 29, 8, 5, 8, ang);
      }

      // Splintered broken plank ends jutting dramatically into the broken trestle gap!
      if (splinterRight) {
        const ey = -flumeTroughY(bx2);
        detail(root, OAK_LIGHT, bx2 + 12, ey - 10, -18, 28, 6, 6, ang - 0.14);
        detail(root, WOOD_GRAIN, bx2 + 16, ey - 15, 8, 34, 5, 6, ang - 0.24);
        detail(root, OAK_MID, bx2 + 9, ey - 6, 22, 22, 5, 5, ang + 0.08);
      }
      if (splinterLeft) {
        const sy = -flumeTroughY(ax);
        detail(root, OAK_LIGHT, ax - 12, sy - 11, -18, 28, 6, 6, ang + 0.16);
        detail(root, WOOD_GRAIN, ax - 15, sy - 16, 6, 32, 5, 6, ang + 0.22);
      }

      // Battered (angled) timber trestle bents + horizontal ledger beams + bay-to-bay X-bracing + stone footings
      const bents: { x: number; topY: number; botY: number }[] = [];
      for (let px = ax + 56; px < bx2 - 26; px += 124) {
        const topY = -flumeTroughY(px) - 18;
        const botY = -sim.terrain.heightAt(px) - 12;
        const drop = Math.max(24, topY - botY);
        bents.push({ x: px, topY, botY });
        // Slight outward batter on front/rear posts + horizontal cap ledger
        const legMidY = topY - drop * 0.5;
        solid(root, OAK_DARK, px, legMidY, -22, 10, drop, 10, 0.04, cube, 0.012, true);
        solid(root, OAK_MID, px, legMidY, 22, 10, drop, 10, -0.04, cube, 0.012, false);
        detail(root, OAK_DARK, px, topY - 4, 0, 14, 9, 58);
        solid(root, STONE_MID, px, botY + 6, 0, 28, 18, 56, 0, rockGeo, 0.014, false);
      }
      // Bay-to-bay diagonal X-bracing connecting adjacent trestle bents
      for (let bi = 0; bi < bents.length - 1; bi++) {
        const aB = bents[bi];
        const bB = bents[bi + 1];
        const lowTop = Math.min(aB.topY, bB.topY) - 8;
        const highBot = Math.max(aB.botY, bB.botY) + 14;
        if (lowTop - highBot > 34) {
          beam(root, OAK_LIGHT, aB.x, lowTop, bB.x, highBot, -20, 4.5);
          beam(root, OAK_LIGHT, bB.x, lowTop, aB.x, highBot, -20, 4.5);
          beam(root, OAK_DARK, aB.x, (lowTop + highBot) * 0.5, bB.x, (lowTop + highBot) * 0.5, -20, 5);
        }
      }
    };
    buildFlumeSpan(fl.startX - 40, fl.gapX1, false, true);
    buildFlumeSpan(fl.gapX2, fl.endX, true, false);

    // Flared timber discharge spout collar & continuous parabolic exit waterfall spilling into the scooped plunge pool!
    const exitY = -flumeTroughY(fl.endX);
    const spout = group(root, fl.endX, exitY, 0);
    solid(spout, OAK_DARK, 8, -14, 0, 26, 10, 60, -0.18, cube, 0.014, false);
    detail(spout, TEAL_IRON, 0, -4, 28, 10, 22, 6, -0.18);
    detail(spout, TEAL_IRON, 0, -4, -28, 10, 22, 6, -0.18);
    const sp = fl.splashPond;
    const spSpan = sp.x2 - sp.x1;
    const spMid = (sp.x1 + sp.x2) * 0.5;
    const spDepth = Math.max(38, sp.floorY - sp.surfaceY);
    const exitDrop = Math.max(26, exitY - (-sp.surfaceY));
    const exitWf = new THREE.Mesh(curvedWaterfallGeo, waterfallShaderMat);
    exitWf.position.set(fl.endX + 4, exitY - 6, 0);
    exitWf.scale.set(54, exitDrop + 18, 40);
    exitWf.renderOrder = 3;
    root.add(exitWf);

    // Rustic Timber Sluice Gatehouse at startX (replaces flat single slab)
    const loadY = -flumeTroughY(fl.startX);
    const gate = group(root, fl.startX - 42, loadY, 0);
    solid(gate, OAK_DARK, 0, -14, 0, 62, 12, 62, 0, cube, 0.015);
    for (const zp of [-26, 26]) solid(gate, OAK_MID, -16, 26, zp, 10, 76, 10, 0, cube, 0.016);
    solid(gate, SIGNAL_RED, -16, 68, 0, 26, 14, 68, 0, cube, 0.015);
    detail(gate, TEAL_IRON, -16, 46, 0, 6, 24, 52);
    detail(gate, OAK_LIGHT, -16, 80, -24, 5, 28, 5);
    const startFlag = detail(gate, HAZARD_YEL, -4, 88, -24, 24, 13, 3, -Math.PI / 2, cone);

    // Curved parabolic cascading waterfall pouring out of gapX1 into the rocky rapids below!
    const gapTopY = -flumeTroughY(fl.gapX1);
    const gapDrop = Math.max(64, gapTopY - (-fl.gapFloorY + 22));
    const wfMesh = new THREE.Mesh(curvedWaterfallGeo, waterfallShaderMat);
    wfMesh.position.set(fl.gapX1 - 2, gapTopY - 6, 0);
    wfMesh.scale.set(66, gapDrop, 40);
    wfMesh.renderOrder = 3;
    root.add(wfMesh);
    const gapMists = Array.from({ length: 5 }, () => {
      const m = new THREE.Mesh(sphere, foamMat);
      m.renderOrder = 3;
      root.add(m);
      return m;
    });

    // Natural Scooped Splashdown Plunge Pool tucked INSIDE the carved hillside basin (zero above-ground rectangular box!)
    const pondGrp = group(root, spMid, -sp.surfaceY, 0);
    const basinWater = new THREE.Mesh(trapezoidWaterGeo, blunderWaterMat);
    basinWater.position.set(0, -spDepth * 0.5 + 2, -6);
    basinWater.scale.set(spSpan - 6, spDepth + 4, 148);
    basinWater.renderOrder = 2;
    pondGrp.add(basinWater);
    // Submerged riverbed stones & mossy bank boulders framing the natural shoreline organically!
    for (let i = 0; i < 6; i++) {
      const rx = -spSpan * 0.36 + (i / 5) * spSpan * 0.72;
      detail(pondGrp, i % 2 ? STONE_DARK : STONE_MID, rx, -spDepth + 12 + (i % 2) * 6, -24 + (i % 3) * 24, 28, 14, 24, i * 0.35, rockGeo);
    }
    for (const [bx, by, bz, s] of [
      [-spSpan * 0.48, 2, 54, 1.05],
      [spSpan * 0.48, 4, 52, 1.0],
      [-spSpan * 0.34, 4, -56, 1.12],
      [spSpan * 0.38, 6, -54, 0.95],
    ] as const) {
      solid(pondGrp, STONE_MID, bx, by, bz, 36 * s, 24 * s, 28 * s, 0.18, rockGeo, 0.015, false);
      detail(pondGrp, MOSS, bx, by + 11 * s, bz, 22 * s, 7 * s, 18 * s, 0, sphere);
    }
    addReedCluster(pondGrp, -spSpan * 0.46, 2, -36, 1.0);
    addReedCluster(pondGrp, spSpan * 0.48, 6, -34, 0.95);
    const splashRing = new THREE.Mesh(ringGeo, foamMat);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(-spSpan * 0.16, 2.5, 0);
    splashRing.renderOrder = 3;
    pondGrp.add(splashRing);
    const exitMists = Array.from({ length: 4 }, () => {
      const em = new THREE.Mesh(sphere, foamMat);
      em.renderOrder = 3;
      pondGrp.add(em);
      return em;
    });

    const bmX = fl.beamX;
    const bmY = -flumeTroughY(bmX);
    const flumeBeam = group(root, bmX, bmY, 0);
    solid(flumeBeam, OAK_MID, 0, 44, -26, 12, 88, 12, 0, cube, 0.016);
    solid(flumeBeam, OAK_MID, 0, 44, 26, 12, 88, 12, 0, cube, 0.016);
    stripedPad(flumeBeam, 0, 62, 0, 42, 20, 62, 5);
    const beamFlagL = detail(flumeBeam, SIGNAL_RED, -10, 44, 24, 10, 20, 3);
    const beamFlagR = detail(flumeBeam, HAZARD_YEL, 10, 44, 24, 10, 20, 3);

    // Sculpted hollowed cedar flume log with iron nose bands & bow wake foam
    const flumeLog = group(root, fl.startX, -flumeTroughY(fl.startX) + 10, 0);
    const bowWake = buildFlumeLogMesh(flumeLog, TEAL_IRON);
    flumeLog.rotation.z = -0.24;

    moves.push((r, t, alpha) => {
      startFlag.rotation.z = -Math.PI / 2 + Math.sin(t * 7) * 0.16;
      const ringCycle = (t * 0.95) % 1;
      splashRing.scale.setScalar(14 + ringCycle * 36);
      exitMists.forEach((em, i) => {
        const u = (t * 1.1 + i / exitMists.length) % 1;
        em.position.set(-spSpan * 0.18 + Math.sin(t * 5 + i * 1.7) * 18, 4 + u * 34, (i % 2 ? 14 : -12));
        em.scale.setScalar(12 + u * 18);
      });
      gapMists.forEach((m, i) => {
        const u = (t * 0.95 + i / gapMists.length) % 1;
        m.position.set(fl.gapX1 + 58 + Math.sin(t * 4.5 + i) * 16, -fl.gapFloorY + 26 + u * 54, (i % 2 ? 12 : -10));
        m.scale.setScalar(16 + u * 24);
      });
      flumeBeam.visible = r.flumeBeamBrokenAt < 0;
      if (flumeBeam.visible) {
        beamFlagL.rotation.z = Math.sin(t * 9) * 0.25;
        beamFlagR.rotation.z = Math.sin(t * 9 + 1) * 0.25;
      }
      // Keep the hollowed cedar log visible even after dismount so it dives & bobs naturally in the splashdown pool!
      flumeLog.visible = true;
      const lx = THREE.MathUtils.lerp(r.previousFlumeLogX, r.flumeLogX, alpha);
      const ly = THREE.MathUtils.lerp(r.previousFlumeLogY, r.flumeLogY, alpha);
      const lang = THREE.MathUtils.lerp(r.previousFlumeLogAngle, r.flumeLogAngle, alpha);
      const bob = r.flumeLogFree ? 0 : r.ride === 'flume' ? Math.sin(t * 16) * 2.5 : Math.sin(t * 4) * 3.5;
      flumeLog.position.set(lx, -ly + bob, 0);
      flumeLog.rotation.z = -lang;
      bowWake.visible = r.ride === 'flume' || (r.flumeLogFree && !r.flumeLogFloating);
      if (bowWake.visible) {
        bowWake.scale.set(16 + Math.sin(t * 22) * 4, 10 + Math.cos(t * 18) * 3, 26);
      }
    });
 }
