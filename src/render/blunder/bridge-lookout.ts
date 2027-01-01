import * as THREE from 'three';
import { BLUNDER } from '../../sim/config';
import { bridgeDeckY, type BlunderRun } from '../../sim/blunder';
import { blunder } from '../../sim/levels/mt-blunder';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  CYL_FINE_GEO as cyl,
  DODEC_GEO as rockGeo,
  PLANE_GEO as planeGeo,
  PYRAMID_GEO as pyramid,
  SPHERE_GEO as sphere,
  makeGroup as group,
} from '../mountain-kit';
import {
  blunderWaterMat,
  canyonMistMat,
  chasmBackMat,
  bridgeFalls,
  lookoutFalls,
  crackGlowMat,
  sparkMat,
  smokeMat,
  trapezoidWaterGeo,
  trunkGeo,
  windowGlowMat,
  ropeCyl,
  addBaseDressing,
  addShadow,
  addWindow,
  beam,
  detail,
  solid,
  stripedPad,
  CREAM,
  COPPER,
  CEDAR,
  DEEP_RED,
  HAZARD_YEL,
  INK,
  MOSS,
  OAK_DARK,
  OAK_LIGHT,
  OAK_MID,
  PINE_TEAL,
  ROPE_CREAM,
  SIGNAL_RED,
  STONE_DARK,
  STONE_LIGHT,
  STONE_MID,
  TEAL_IRON,
  WHITE,
  WOOD_GRAIN,
  WOOD_HEART,
  type BlunderContext,
} from './materials';

/**
 * Layered gorge interior shared by Mt. Blunder's bridge, flume and lookout chasms.
 */
export function fillCanyonDepth(
  parent: THREE.Object3D,
  x1: number,
  x2: number,
  topY: number,
  floorY: number,
  kind: 'creek' | 'bridge' | 'flume' | 'lookout',
) {
  const span = x2 - x1;
  const midX = (x1 + x2) * 0.5;
  // Keep cavern back wall cleanly below camera sightline (camera looks slightly down across topY).
  const pitH = Math.max(70, floorY - topY - 48);
  const floor3D = -floorY;
  const top3D = -topY;

  // 1. Dark vertically shaded gorge backdrop tucked inside BACK_Z (-280 px).
  const wallMat = kind === 'bridge' ? bridgeFalls : kind === 'lookout' ? lookoutFalls : chasmBackMat;
  const backWall = new THREE.Mesh(planeGeo, wallMat);
  backWall.position.set(midX, floor3D + pitH * 0.5, -210);
  backWall.scale.set(span + 12, pitH, 1);
  parent.add(backWall);

  // 2. Stepped jagged rocky cliff ribs hugging both vertical walls at two depths.
  const tiers = Math.max(2, Math.min(5, Math.floor(pitH / 88)));
  for (const side of [-1, 1] as const) {
    const wallX = side < 0 ? x1 : x2;
    for (let t = 0; t < tiers; t++) {
      const frac = (t + 0.5) / tiers;
      const ry = floor3D + frac * (pitH - 12);
      const rw = 44 + ((t * 17 + (side > 0 ? 9 : 0)) % 30) + (1 - frac) * 26;
      const rh = 78 + (t % 2) * 32;
      detail(parent, t % 2 ? STONE_DARK : STONE_MID, wallX - side * (rw * 0.28), ry, -125 - (t % 2) * 32, rw, rh, 64, side * 0.14, rockGeo);
      if (t % 2 === 0) {
        detail(parent, STONE_MID, wallX - side * (rw * 0.18), ry - 12, -48, rw * 0.72, rh * 0.72, 42, -side * 0.12, rockGeo);
      }
    }
    // Overhanging rim-shoulder boulders breaking the harsh 90° terrain cutaway edge!
    solid(parent, STONE_MID, wallX + side * 8, top3D - 10, 68, 34, 24, 28, side * 0.18, rockGeo, 0.015, false);
    solid(parent, STONE_DARK, wallX + side * 4, top3D - 42, 58, 28, 32, 24, -side * 0.15, rockGeo, 0.014, false);
    detail(parent, MOSS, wallX + side * 12, top3D + 2, 70, 22, 8, 20, 0, sphere);
    // Exposed gnarled root dangling beneath the upper cliff lip.
    detail(parent, OAK_DARK, wallX - side * 14, top3D - 36, -34, 7, 52, 7, side * 0.22, trunkGeo);
  }

  // 3. Rocky gorge floor boulders & mid-span terraced crag buttresses so wide gorges never look flat!
  const rockCount = Math.max(3, Math.floor(span / 95));
  for (let i = 0; i < rockCount; i++) {
    const rx = x1 + ((i + 0.5) / rockCount) * span + Math.sin(i * 2.7) * 14;
    const rw = 58 + (i % 3) * 28;
    const rh = (kind === 'lookout' || kind === 'bridge' ? 110 : 48) + ((i * 5) % 3) * 48;
    detail(parent, i % 2 ? STONE_DARK : STONE_MID, rx, floor3D + rh * 0.42, -165 - (i % 2) * 24, rw, rh, 56, i % 2 ? 0.1 : -0.09, rockGeo);
    detail(parent, STONE_MID, rx + (i % 2 ? 12 : -12), floor3D + 16, -46 + (i % 3) * 28, 36, 22, 32, 0.15, rockGeo);
  }

  // 4. Two layered animated GLSL canyon mist planes.
  if (kind !== 'creek') {
    const mistH = Math.min(pitH * 0.78, 240);
    const backMist = new THREE.Mesh(planeGeo, canyonMistMat);
    backMist.position.set(midX, floor3D + mistH * 0.48, -110);
    backMist.scale.set(span + 16, mistH, 1);
    const frontMist = new THREE.Mesh(planeGeo, canyonMistMat);
    frontMist.position.set(midX, floor3D + mistH * 0.34, -26);
    frontMist.scale.set(span + 8, mistH * 0.72, 1);
    parent.add(backMist, frontMist);
  }

  // 5. Pit-specific storytelling debris so every chasm feels distinct.
  if (kind === 'bridge') {
    // Deep canyon pines & distant crag peaks inside the gorge (no stray floating beam near East Tower).
    for (const px of [x1 + span * 0.24, x1 + span * 0.76]) {
      detail(parent, OAK_DARK, px, floor3D + 44, -145, 10, 88, 10, 0.08, trunkGeo);
      detail(parent, PINE_TEAL, px, floor3D + 92, -145, 58, 72, 48, 0.08, cone);
    }
  } else if (kind === 'flume') {
    // Smashed trestle timber beams jutting out from the rocky creek bed below the broken flume!
    detail(parent, OAK_DARK, midX - 24, floor3D + 24, -14, 68, 9, 10, 0.42);
    detail(parent, OAK_MID, midX + 26, floor3D + 20, 12, 58, 8, 9, -0.32);
    // Frothy creek rapids pool tucked organically inside the sloped gully banks catching the waterfall!
    const pool = new THREE.Mesh(trapezoidWaterGeo, blunderWaterMat);
    pool.position.set(midX, floor3D + 22, -4);
    pool.scale.set(span - 8, 42, 148);
    pool.renderOrder = 2;
    parent.add(pool);
    for (const side of [-1, 1] as const) {
      solid(parent, STONE_MID, midX + side * (span * 0.44), floor3D + 30, 56, 34, 24, 28, side * 0.22, rockGeo, 0.015, false);
      detail(parent, MOSS, midX + side * (span * 0.44), floor3D + 40, 56, 20, 7, 18, 0, sphere);
    }
  } else if (kind === 'lookout') {
    // Central layered gorge ridges + dead windswept pine snags jutting from the cliff walls.
    detail(parent, STONE_DARK, midX - 55, floor3D + pitH * 0.48, -180, 145, pitH * 0.72, 48, 0.06, rockGeo);
    detail(parent, STONE_MID, midX + 62, floor3D + pitH * 0.38, -172, 130, pitH * 0.58, 46, -0.08, rockGeo);
    detail(parent, OAK_DARK, x1 + 36, top3D - 110, -44, 9, 76, 9, -0.95, trunkGeo);
    detail(parent, OAK_DARK, x2 - 38, top3D - 145, -52, 10, 84, 10, 0.85, trunkGeo);
    detail(parent, SIGNAL_RED, midX + 18, floor3D + 16, -24, 42, 8, 18, 0.22);
  }

}

export function buildSuspensionBridge(ctx: BlunderContext, b: BlunderRun) {
  const { root, sim, moves } = ctx;
    const br = blunder.bridge;
    fillCanyonDepth(root, br.x1, br.x2, Math.min(br.leftY, br.rightY), br.floorY, 'bridge');

    // Stone cairn & fluttering ochre trail pennant marking the mid-canyon Earth spire anchor (replaces sci-fi ring!)
    const spireMarker = group(root, br.spireX, -br.spireTopY, -16);
    // A bright shelf outlines the actual landing width against the gorge.
    detail(spireMarker, STONE_LIGHT, 0, -5, -66, br.spireHalfW * 2, 13, 374);
    for (const side of [-1, 1]) {
      detail(spireMarker, STONE_MID, side * 39, -43, 109, 40, 85, 43, side * 0.14, rockGeo);
      detail(spireMarker, MOSS, side * 39, 0, 106, 25, 9, 31, 0, sphere);
    }
    solid(spireMarker, STONE_LIGHT, 0, 8, 0, 24, 16, 20, 0.1, rockGeo, 0.015, false);
    detail(spireMarker, OAK_DARK, 0, 32, 0, 5, 48, 5);
    const spireFlag = detail(spireMarker, HAZARD_YEL, 19, 48, 0, 24, 37, 5, -Math.PI / 2, cone);

    for (const [tx, ty, side] of [
      [br.leftTowerX, -br.leftY, -1],
      [br.rightTowerX, -br.rightY, 1],
    ] as const) {
      const tw = group(root, tx, ty, 0);
      // Heavy stacked stone & log cribbing anchoring tower to the cliff lip
      solid(tw, STONE_MID, 0, -10, 0, 52, 26, 78, 0, cube, 0.015);
      solid(tw, OAK_DARK, 0, 4, 0, 44, 10, 74, 0, cube, 0.014);
      addShadow(tw, 0, 0, 0, 62, 82);
      addBaseDressing(tw, 28, -22, side < 0 ? 4 : 5);
      for (const zp of [-26, 26]) {
        solid(tw, OAK_MID, 0, 78, zp, 15, 156, 15, 0, cube, 0.016);
      }
      // Timber X-bracing & crossbeam + cable saddle cap
      beam(tw, OAK_LIGHT, -4, 24, 4, 90, 28, 5.5);
      beam(tw, OAK_LIGHT, 4, 24, -4, 90, 28, 5.5);
      beam(tw, OAK_DARK, -4, 90, 4, 140, -28, 5.5);
      solid(tw, OAK_DARK, 0, 146, 0, 28, 14, 78, 0, cube, 0.015);
      solid(tw, TEAL_IRON, 0, 156, -24, 20, 8, 14, 0, cube, 0.014);
      solid(tw, TEAL_IRON, 0, 156, 24, 20, 8, 14, 0, cube, 0.014);
      solid(tw, SIGNAL_RED, 0, 166, 0, 34, 20, 84, 0, pyramid, 0.016);
      // Brass-capped lantern hanging toward the span.
      detail(tw, TEAL_IRON, -side * 15, 136, 34, 39, 5, 6);
      detail(tw, INK, -side * 32, 127, 34, 3, 18, 3);
      const lamp = new THREE.Mesh(cyl, windowGlowMat);
      lamp.position.set(-side * 32, 112, 34);
      lamp.scale.set(14, 19, 14);
      tw.add(lamp);
      for (const y of [102, 122]) detail(tw, COPPER, -side * 32, y, 34, 18, 4, 18, 0, cyl);
      // Angled rear tie-back cables staked into a mossy deadman boulder
      const anchorX = side * 124;
      const anchorY = -sim.heightAt(tx + anchorX) - ty;
      const tieBack = beam(tw, ROPE_CREAM, 0, 148, anchorX, anchorY + 12, 24, 5, ropeCyl);
      const tieBackB = beam(tw, ROPE_CREAM, 0, 148, anchorX, anchorY + 12, -24, 5, ropeCyl);
      const tieBaseX = anchorX * 0.5;
      const tieBaseY = (148 + anchorY + 12) * 0.5;
      const tieBaseAng = Math.atan2(anchorY + 12 - 148, anchorX) - Math.PI / 2;
      const tieBaseLen = Math.hypot(anchorX, anchorY + 12 - 148) + 2;
      solid(tw, STONE_DARK, anchorX, anchorY + 10, 0, 36, 26, 48, 0.15, rockGeo, 0.02);
      detail(tw, MOSS, anchorX, anchorY + 20, 4, 22, 8, 22, 0, sphere);
      moves.push((r, t) => {
        const snappedAt = side > 0 ? r.eastAnchorSnappedAt : r.westAnchorSnappedAt;
        const aAge = snappedAt < 0 ? -1 : Math.max(0, (sim.now - snappedAt) / 1000);
        // Brief structural shudder when this tower's tie-back anchor snaps!
        const shudder = aAge >= 0 && aAge < 0.36 ? Math.sin(t * 58) * (1 - aAge / 0.36) * 0.045 : 0;
        tw.rotation.z = shudder;
        const showTie = aAge < 0 || aAge < 0.72;
        tieBack.visible = tieBackB.visible = showTie;
        if (!showTie) return;
        if (aAge < 0) {
          tieBack.position.set(tieBaseX, tieBaseY, 24);
          tieBackB.position.set(tieBaseX, tieBaseY, -24);
          tieBack.rotation.z = tieBackB.rotation.z = tieBaseAng;
          tieBack.scale.set(5, tieBaseLen, 5);
          tieBackB.scale.set(5, tieBaseLen, 5);
        } else {
          // Whip loose & drop from the tower saddle as tension releases.
          const u = aAge / 0.72;
          const drop = u * u * 165;
          const recoilX = -side * u * 34;
          tieBack.position.set(tieBaseX + recoilX, tieBaseY - drop, 24);
          tieBackB.position.set(tieBaseX + recoilX, tieBaseY - drop, -24);
          tieBack.rotation.z = tieBaseAng - side * u * 1.35;
          tieBackB.rotation.z = tieBaseAng - side * u * 1.15;
          const lenScale = Math.max(0.15, 1 - u * 0.55);
          tieBack.scale.set(5, tieBaseLen * lenScale, 5);
          tieBackB.scale.set(5, tieBaseLen * lenScale, 5);
        }
      });
    }

    // Multi-slat weathered bridge sections (6 individual narrow boards + twin under-stringers + dynamic suspenders!)
    const plankTones = [OAK_LIGHT, OAK_MID, CEDAR, OAK_LIGHT, OAK_DARK, OAK_MID];
    const plankNodes = b.planks.map((p, pIdx) => {
      const n = group(root, p.homeX, -p.baseY, 0);
      const leftHalf = group(n, -p.width * 0.25, 0, 0);
      const rightHalf = group(n, p.width * 0.25, 0, 0);
      const halfW = p.width * 0.5;
      // Twin longitudinal timber/rope carrier stringers beneath each half
      for (const half of [leftHalf, rightHalf]) {
        detail(half, OAK_DARK, 0, -10, -15, halfW * 0.96, 6, 7);
        detail(half, OAK_DARK, 0, -10, 15, halfW * 0.96, 6, 7);
      }
      // 2 narrow weathered slats per half (4 slats per section); rotted planks use darker crooked boards so danger telegraphs!
      const slatW = (halfW - 5) / 2;
      const isRotted = p.rotted;
      for (let s = 0; s < 2; s++) {
        const sx = -halfW * 0.5 + (s + 0.5) * (halfW / 2);
        const jitterL = Math.sin(pIdx * 7.3 + s * 2.1) * (isRotted ? 0.14 : 0.04);
        const jitterR = Math.cos(pIdx * 5.7 + s * 3.1) * (isRotted ? 0.14 : 0.04);
        const colL = isRotted ? (s === 0 ? OAK_DARK : STONE_DARK) : plankTones[(pIdx + s) % plankTones.length];
        const colR = isRotted ? (s === 1 ? OAK_DARK : OAK_MID) : plankTones[(pIdx + s + 2) % plankTones.length];
        detail(leftHalf, colL, sx, -3.5 + (s % 2) * 0.8, 0, slatW * (isRotted ? 0.86 : 1), 7.5, 44, jitterL);
        detail(rightHalf, colR, sx, -3.5 + ((s + 1) % 2) * 0.8, 0, slatW * (isRotted ? 0.84 : 1), 7.5, 44, jitterR);
      }
      // Dynamic vertical suspender ropes (scaled live in moves() from upper handrail cable down to p.y!)
      const suspBack = detail(root, ROPE_CREAM, p.homeX, -p.baseY + 36, -24, 3.6, 72, 3.6, 0, ropeCyl);
      const suspFront = detail(root, ROPE_CREAM, p.homeX, -p.baseY + 36, 24, 3.0, 72, 3.0, 0, ropeCyl);
      const crackMesh = new THREE.Mesh(cube, crackGlowMat);
      crackMesh.position.set(0, 1.5, 0);
      crackMesh.scale.set(5, 4, 44);
      crackMesh.visible = false;
      n.add(crackMesh);
      return { n, leftHalf, rightHalf, suspBack, suspFront, crackMesh };
    });

    // Smooth 16-segment curved catenary main cables (handrails + lower carrier cables + rear safety netting)
    const cableSegs: { mesh: THREE.Mesh; ax: number; ay: number; bx: number; by: number; z: number; segFrac: number }[] = [];
    const pennants: { mesh: THREE.Mesh; y0: number; segFrac: number }[] = [];
    const segCount = 16;
    for (let i = 0; i < segCount; i++) {
      const ax = br.leftTowerX + ((br.rightTowerX - br.leftTowerX) * i) / segCount;
      const bx2 = br.leftTowerX + ((br.rightTowerX - br.leftTowerX) * (i + 1)) / segCount;
      const segFrac = (i + 0.5) / segCount;
      const ayTop = -(bridgeDeckY(ax) - 74);
      const byTop = -(bridgeDeckY(bx2) - 74);
      const ayMid = -(bridgeDeckY(ax) - 36);
      const byMid = -(bridgeDeckY(bx2) - 36);
      const ayBot = -(bridgeDeckY(ax) + 8);
      const byBot = -(bridgeDeckY(bx2) + 8);
      // Upper front & rear handrail cables
      cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayTop, bx2, byTop, -24, 6, ropeCyl), ax, ay: ayTop, bx: bx2, by: byTop, z: -24, segFrac });
      cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayTop, bx2, byTop, 24, 5, ropeCyl), ax, ay: ayTop, bx: bx2, by: byTop, z: 24, segFrac });
      // Lower deck carrier cables
      cableSegs.push({ mesh: beam(root, OAK_DARK, ax, ayBot, bx2, byBot, -22, 4.5, ropeCyl), ax, ay: ayBot, bx: bx2, by: byBot, z: -22, segFrac });
      cableSegs.push({ mesh: beam(root, OAK_DARK, ax, ayBot, bx2, byBot, 22, 4, ropeCyl), ax, ay: ayBot, bx: bx2, by: byBot, z: 22, segFrac });
      // Rear mid-height rope safety netting diagonals
      if (i % 2 === 0) {
        cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayTop, bx2, byMid, -24, 2.5, ropeCyl), ax, ay: ayTop, bx: bx2, by: byMid, z: -24, segFrac });
        cableSegs.push({ mesh: beam(root, ROPE_CREAM, ax, ayMid, bx2, byTop, -24, 2.5, ropeCyl), ax, ay: ayMid, bx: bx2, by: byTop, z: -24, segFrac });
      }
      if (i % 4 === 2) {
        const y0 = (ayTop + byTop) * 0.5 - 12;
        const pen = detail(root, i % 8 === 2 ? SIGNAL_RED : HAZARD_YEL, (ax + bx2) * 0.5, y0, 26, 16, 20, 3, Math.PI, cone);
        pennants.push({ mesh: pen, y0, segFrac });
      }
    }

    moves.push((r, t, alpha) => {
      const sway = THREE.MathUtils.lerp(r.previousBridgeSway, r.bridgeSway, alpha);
      spireFlag.rotation.z = -Math.PI / 2 + Math.sin(t * 7.5) * 0.16;
      const snapAge = r.bridgeSnappedAt < 0 ? -1 : Math.max(0, (sim.now - r.bridgeSnappedAt) / 1000);
      const totalCascadeSec = Math.max(0.05, ((r.planks.length - 1) * BLUNDER.bridgeCascadeStepMs) / 1000);
      const anchorLeadSec = BLUNDER.bridgeAnchorSnapMs / 1000;
      const cableDelayFor = (segFrac: number) => anchorLeadSec * 0.65 + (1 - segFrac) * totalCascadeSec;

      for (let i = 0; i < cableSegs.length; i++) {
        const c = cableSegs[i];
        const localAge = snapAge < 0 ? -1 : snapAge - cableDelayFor(c.segFrac);
        const showSeg = localAge < 1.05;
        c.mesh.visible = showSeg;
        if (!showSeg) continue;
        const baseAng = Math.atan2(c.by - c.ay, c.bx - c.ax) - Math.PI / 2;
        if (localAge <= 0) {
          // Pre-fail tension shudder while the unzipping wave approaches from the East tower.
          const tension = snapAge >= 0 ? Math.sin(t * 46 + i) * 3.5 : 0;
          c.mesh.position.set((c.ax + c.bx) * 0.5, (c.ay + c.by) * 0.5 + tension, c.z + sway * 4);
          c.mesh.rotation.z = baseAng;
        } else {
          const drop = localAge * localAge * 410;
          c.mesh.position.set((c.ax + c.bx) * 0.5 - localAge * 18, (c.ay + c.by) * 0.5 - drop, c.z);
          c.mesh.rotation.z = baseAng - localAge * (0.95 + (i % 3) * 0.28);
        }
      }
      for (let i = 0; i < pennants.length; i++) {
        const p = pennants[i];
        const localAge = snapAge < 0 ? -1 : snapAge - cableDelayFor(p.segFrac);
        const showPen = localAge < 1.05;
        p.mesh.visible = showPen;
        if (!showPen) continue;
        const drop = localAge <= 0 ? 0 : localAge * localAge * 390;
        p.mesh.position.y = p.y0 - drop;
        p.mesh.rotation.z = Math.PI + sway * 0.45 + Math.sin(t * 8 + i) * 0.14 + (localAge > 0 ? localAge * 2.2 : 0);
      }
      for (let i = 0; i < r.planks.length; i++) {
        const p = r.planks[i];
        const v = plankNodes[i];
        // Suspender ropes fail independently right before each plank drops (with recoil animation instead of popping).
        const topY = -(bridgeDeckY(p.homeX) - 74);
        const botY = -p.y - 2;
        const suspH = Math.max(12, topY - botY);
        const midY = (topY + botY) * 0.5;
        const suspAge = p.suspenderSnappedAt < 0 ? -1 : Math.max(0, (sim.now - p.suspenderSnappedAt) / 1000);
        if (suspAge < 0) {
          v.suspBack.visible = true;
          v.suspFront.visible = true;
          v.suspBack.position.set(p.homeX, midY, -24 + sway * 5);
          v.suspBack.rotation.z = 0;
          v.suspBack.scale.set(3.6, suspH, 3.6);
          v.suspFront.position.set(p.homeX, midY, 24 + sway * 5);
          v.suspFront.rotation.z = 0;
          v.suspFront.scale.set(3.0, suspH, 3.0);
        } else if (suspAge < 0.45) {
          const u = suspAge / 0.45;
          const drop = u * u * 175;
          v.suspBack.visible = true;
          v.suspFront.visible = true;
          v.suspBack.position.set(p.homeX - u * 16, midY - drop, -24);
          v.suspBack.rotation.z = -u * 1.4;
          v.suspBack.scale.set(3.6, suspH * Math.max(0.15, 1 - u * 0.65), 3.6);
          v.suspFront.position.set(p.homeX + u * 14, midY - drop, 24);
          v.suspFront.rotation.z = u * 1.2;
          v.suspFront.scale.set(3.0, suspH * Math.max(0.15, 1 - u * 0.65), 3.0);
        } else {
          v.suspBack.visible = false;
          v.suspFront.visible = false;
        }

        if (!p.broken) {
          v.n.visible = true;
          v.n.position.set(p.homeX, -p.y, sway * 10);
          // Negate p.tilt to match Matter.js clockwise y-down angle on Three.js y-up axes; add tiny visual shudder when cracking.
          const crackBuzz = p.cracks > 0.45 ? Math.sin(t * 48 + i) * 0.03 * p.cracks : 0;
          v.n.rotation.z = -p.tilt + crackBuzz;
          v.leftHalf.position.set(-p.width * 0.25, 0, 0);
          v.leftHalf.rotation.z = 0;
          v.rightHalf.position.set(p.width * 0.25, 0, 0);
          v.rightHalf.rotation.z = 0;
          v.crackMesh.visible = p.cracks > 0.15;
          if (v.crackMesh.visible) v.crackMesh.scale.set(3 + p.cracks * 10, 4, 44);
        } else {
          const age = (sim.now - p.brokenAt) / 1000;
          v.n.visible = age >= 0 && age < 1.35;
          if (v.n.visible) {
            const drop = age * age * 460;
            v.n.position.set(p.homeX, -p.y - drop, 0);
            v.n.rotation.z = -p.tilt;
            v.leftHalf.position.set(-p.width * 0.25 - age * 35, 0, 0);
            v.leftHalf.rotation.z = -age * 2.8;
            v.rightHalf.position.set(p.width * 0.25 + age * 35, 0, 0);
            v.rightHalf.rotation.z = age * 2.8;
            v.crackMesh.visible = false;
          }
        }
      }
    });
 }

export function buildLogPile(ctx: BlunderContext, b: BlunderRun) {
  const { root, sim, moves } = ctx;
    const lpX = blunder.lumberyard.logPileX;
    const lpY = -sim.heightAt(lpX);
    const logRack = group(root, lpX, lpY, 0);
    addShadow(logRack, 0, 0, 4, 92, 44, -Math.atan(sim.slopeAt(lpX)));
    solid(logRack, OAK_DARK, -18, 6, 0, 52, 12, 58, 0, cube, 0.015);
    solid(logRack, OAK_MID, -42, 24, 0, 9, 44, 52, 0, cube, 0.016);
    const lpChock = stripedPad(logRack, 34, 11, 6, 32, 22, 28, 4);
    const lpFlag = detail(logRack, SIGNAL_RED, 44, 32, 8, 16, 10, 3, -Math.PI / 2, cone);
    const lpFlagPost = detail(logRack, OAK_DARK, 36, 24, 8, 4, 28, 4);
    const stampedeMeshes = b.stampedeLogs.map(() => {
      const lg = group(root, lpX, lpY + 18, 0);
      solid(lg, CEDAR, 0, 0, 0, 32, 54, 32, 0, cyl, 0.02).rotation.x = Math.PI / 2;
      detail(lg, WOOD_GRAIN, 0, 0, 27.6, 25, 2.5, 25, 0, cyl).rotation.x = Math.PI / 2;
      detail(lg, WOOD_HEART, 0, 0, 29, 13, 1.5, 13, 0, cyl).rotation.x = Math.PI / 2;
      detail(lg, TEAL_IRON, 0, 0, 14, 34, 5.5, 34, 0, cyl).rotation.x = Math.PI / 2;
      detail(lg, TEAL_IRON, 0, 0, -14, 34, 5.5, 34, 0, cyl).rotation.x = Math.PI / 2;
      return lg;
    });
    moves.push((r, t, alpha) => {
      const intact = r.logChockBrokenAt < 0;
      lpChock.visible = intact;
      lpFlag.visible = intact;
      lpFlagPost.visible = intact;
      if (intact) lpFlag.rotation.z = -Math.PI / 2 + Math.sin(t * 7) * 0.16;
      for (let i = 0; i < r.stampedeLogs.length; i++) {
        const l = r.stampedeLogs[i];
        const m = stampedeMeshes[i];
        m.visible = intact || l.active;
        if (!m.visible) continue;
        const lx = THREE.MathUtils.lerp(l.previousX, l.x, alpha);
        const ly = THREE.MathUtils.lerp(l.previousY, l.y, alpha);
        const ang = THREE.MathUtils.lerp(l.previousAngle, l.angle, alpha);
        m.position.set(lx, -ly, 0);
        m.rotation.z = -ang;
      }
    });
 }

export function buildLookoutTower(ctx: BlunderContext) {
  const { root, sim, moves } = ctx;
    // ACT 4B: CONDEMNED FIRE LOOKOUT TOWER (walk-on-top settled truss + shattered cabin on impact!)
    // =========================================================================
    const lo = blunder.lookout;
    const loBaseY = -sim.heightAt(lo.baseX);
    fillCanyonDepth(root, lo.gorgeX1, lo.gorgeX2, 3670, lo.gorgeFloorY, 'lookout');
    // Heavy stone cliff abutment footing cantilevered onto the cliff lip at gorgeX1
    solid(root, STONE_MID, lo.baseX - 4, loBaseY - 24, 0, 76, 52, 68, 0, cube, 0.015);
    solid(root, STONE_DARK, lo.baseX + 8, loBaseY - 58, 0, 56, 44, 62, 0, rockGeo, 0.018);
    addShadow(root, lo.baseX - 10, loBaseY + 2, 0, 74, 58);

    const loBrace = group(root, lo.braceX, -sim.heightAt(lo.braceX), 0);
    stripedPad(loBrace, 0, 14, 0, 44, 24, 34, 5);
    beam(loBrace, ROPE_CREAM, 0, 24, lo.baseX - lo.braceX - 18, 170, 0, 5, ropeCyl);
    const braceFlag = detail(loBrace, SIGNAL_RED, -24, 34, 14, 16, 11, 3, Math.PI / 2, cone);
    detail(loBrace, OAK_DARK, -16, 20, 14, 4, 32, 4);

    const towerPivot = group(root, lo.baseX, loBaseY, 0);
    // Structural timber stilt shaft (±20 px width -> when lying flat at loBaseY - 20, top face sits flush at loBaseY!)
    for (const sx of [-20, 20]) {
      solid(towerPivot, OAK_MID, sx, 136, -18, 12, 272, 12, 0, cube, 0.016);
      solid(towerPivot, OAK_LIGHT, sx, 136, 18, 12, 272, 12, 0, cube, 0.016);
    }
    // Planked timber walkway deck attached along the LEFT side (-20 px, which becomes the TOP walking surface when tipped RIGHT!)
    detail(towerPivot, OAK_LIGHT, -22, 152, 0, 7, 296, 42);
    for (let tier = 0; tier < 3; tier++) {
      const y0 = 18 + tier * 84;
      const y1 = y0 + 78;
      beam(towerPivot, CREAM, -20, y0, 20, y1, 22, 5.5);
      beam(towerPivot, CREAM, 20, y0, -20, y1, 22, 5.5);
      detail(towerPivot, OAK_LIGHT, 0, y1, 0, 52, 8, 42);
      // Zigzag exterior staircase on rear side (z = -24, clear of Gary's walking lane!)
      beam(towerPivot, OAK_DARK, tier % 2 ? 20 : -20, y0 + 4, tier % 2 ? -20 : 20, y1 - 2, -24, 6.5);
    }

    // Intact upright cabin & hip roof (shatters cleanly on far-cliff impact when bridged so Gary never clips through it!)
    const cabinIntact = group(towerPivot, 0, 0, 0);
    solid(cabinIntact, CREAM, 0, 274, 0, 104, 10, 72, 0, cube, 0.015);
    for (const rx of [-48, -24, 0, 24, 48]) detail(cabinIntact, OAK_DARK, rx, 290, 32, 4, 24, 4);
    detail(cabinIntact, OAK_DARK, 0, 302, 32, 102, 4, 4);
    solid(cabinIntact, CREAM, 0, 314, 0, 82, 70, 58, 0, cube, 0.018);
    addWindow(cabinIntact, 0, 320, 30, 62, 28, TEAL_IRON);
    solid(cabinIntact, SIGNAL_RED, 0, 368, 0, 110, 42, 82, 0, pyramid, 0.018);
    solid(cabinIntact, COPPER, 0, 404, 0, 9, 44, 9, 0, cyl, 0.016);
    detail(cabinIntact, DEEP_RED, 0, 348, 0, 111, 7, 87);
    detail(cabinIntact, SIGNAL_RED, 0, 310, 33, 87, 5, 6);
    for (const x of [-39, 39]) detail(cabinIntact, CEDAR, x, 315, 31, 6, 65, 5);
    // Striped wind sock stays attached to the cabin as it tips.
    const sock = group(cabinIntact, 0, 409, 0);
    for (let i = 0; i < 5; i++) {
      const d = 19 - i * 2;
      detail(sock, i % 2 ? WHITE : SIGNAL_RED, -8 - i * 13, 0, 0, d, 14, d, Math.PI / 2, cyl);
    }
    moves.push((_run, t) => { sock.rotation.z = ctx.reducedMotion() ? 0.15 : 0.15 + Math.sin(t * 4) * 0.08; });
    const towerTipGlow = new THREE.Mesh(sphere, sparkMat);
    towerTipGlow.position.set(0, 426, 0);
    towerTipGlow.scale.setScalar(13);
    cabinIntact.add(towerTipGlow);
    const bell = detail(cabinIntact, HAZARD_YEL, -44, 264, 22, 13, 15, 13, 0, cone);

    // Crushed flat cabin deck ruin shown after bridging RIGHT: sits flush with walkway & tucked behind z = -22!
    const cabinBridgedRuin = group(towerPivot, 0, 0, 0);
    solid(cabinBridgedRuin, OAK_LIGHT, -22, 342, 0, 10, 128, 44, 0, cube, 0.015);
    solid(cabinBridgedRuin, CREAM, 10, 320, -24, 44, 86, 36, 0.14, cube, 0.015);
    solid(cabinBridgedRuin, SIGNAL_RED, 22, 376, -26, 56, 34, 46, -0.22, cube, 0.015);
    detail(cabinBridgedRuin, COPPER, 12, 405, -24, 8, 36, 8, 0.35, cyl);
    cabinBridgedRuin.visible = false;

    // Collapsed-LEFT cabin wreckage: under +90° CCW rotation, local +X maps to world +Y (UPWARD above ground!),
    // and keeping local y <= 338 keeps the entire flattened ruin squarely on the flat 9560..9920 Lookout mesa!
    const cabinCollapsedLeftRuin = group(towerPivot, 0, 0, 0);
    solid(cabinCollapsedLeftRuin, CREAM, 6, 286, -4, 34, 72, 54, 0.14, cube, 0.016);
    solid(cabinCollapsedLeftRuin, SIGNAL_RED, 26, 316, 2, 34, 58, 62, -0.26, cube, 0.016);
    solid(cabinCollapsedLeftRuin, OAK_MID, 14, 258, 16, 22, 48, 12, 0.28, cube, 0.014);
    detail(cabinCollapsedLeftRuin, COPPER, 22, 336, 0, 8, 32, 8, 0.42, cyl);
    cabinCollapsedLeftRuin.visible = false;

    const roofSmokes: THREE.Mesh[] = Array.from({ length: 4 }, () => {
      const sm = new THREE.Mesh(sphere, smokeMat);
      sm.visible = false;
      root.add(sm);
      return sm;
    });

    moves.push((r, t, alpha) => {
      loBrace.visible = r.lookoutBraceBrokenAt < 0 && r.lookoutState !== 'bridged' && r.lookoutState !== 'collapsedLeft';
      if (loBrace.visible) braceFlag.rotation.z = Math.PI / 2 + Math.sin(t * 7.8) * 0.2;
      const ang = THREE.MathUtils.lerp(r.previousLookoutAngle, r.lookoutAngle, alpha);
      const idleSway = r.lookoutState === 'standing' ? Math.sin(t * 2.4) * 0.022 : 0;
      towerPivot.rotation.z = -(ang + idleSway);
      // Right fall settles -20 px so the upper plank face sits flush with the gorge lip;
      // Left fall LIFTS +26 px so the lower stilt leg outer edge (localX = -26) rests flush ON TOP of the mesa!
      let pivotOffsetY = 0;
      if (r.lookoutState === 'bridged') {
        pivotOffsetY = -20;
      } else if (r.lookoutState === 'collapsedLeft') {
        pivotOffsetY = 26;
      } else if (r.lookoutState === 'falling') {
        const u = THREE.MathUtils.clamp((sim.now - r.lookoutStateAt) / BLUNDER.towerFallMs, 0, 1);
        const s = THREE.MathUtils.smoothstep(u, 0.45, 1);
        pivotOffsetY = r.lookoutFallDir === 1 ? -s * 20 : s * 26;
      }
      towerPivot.position.set(lo.baseX, loBaseY + pivotOffsetY, 0);

      const bridged = r.lookoutState === 'bridged';
      const collapsedLeft = r.lookoutState === 'collapsedLeft';
      cabinIntact.visible = !bridged && !collapsedLeft;
      cabinBridgedRuin.visible = bridged;
      cabinCollapsedLeftRuin.visible = collapsedLeft;
      bell.rotation.z = Math.sin(t * (r.lookoutState === 'groaning' ? 18 : 5)) * 0.35;
      towerTipGlow.visible = r.lookoutState === 'standing' || r.lookoutState === 'groaning';
      if (towerTipGlow.visible) {
        towerTipGlow.scale.setScalar(r.lookoutState === 'groaning' ? 18 + Math.sin(t * 28) * 6 : 10 + Math.sin(t * 12) * 3);
      }
      for (let i = 0; i < roofSmokes.length; i++) {
        const sm = roofSmokes[i];
        sm.visible = bridged;
        if (bridged) {
          const cyc = (t * 0.42 + i / roofSmokes.length) % 1;
          sm.position.set(lo.baseX + 320 + Math.sin(t * 2 + i) * 14, loBaseY + 12 + cyc * 96, -18);
          sm.scale.setScalar(14 + cyc * 28);
        }
      }
    });
 }
