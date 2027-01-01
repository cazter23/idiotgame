import * as THREE from 'three';
import { BLUNDER } from '../../sim/config';
import { blunder } from '../../sim/levels/mt-blunder';
import type { BlunderRun } from '../../sim/blunder';
import { part } from '../materials';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  CYL_FINE_GEO as cyl,
  DODEC_GEO as rockGeo,
  SPHERE_GEO as sphere,
  makeGroup as group,
} from '../mountain-kit';
import {
  boltCoreMat,
  boltGlowMat,
  cellBaseMat,
  cellCrownMat,
  cellGlowMat,
  cellMidMat,
  cellRimMat,
  honeyMat,
  makeBoltRig,
  rainMat,
  reticleCaughtMat,
  reticleGoldMat,
  reticleWarnMat,
  ringGeo,
  rodArcCoreMat,
  rodArcGlowMat,
  shockwaveMat,
  sparkMat,
  splashDebrisMat,
  addBaseDressing,
  addShadow,
  beam,
  detail,
  solid,
  stripedPad,
  APPLE_RED,
  COPPER,
  CREAM,
  DEEP_RED,
  HAZARD_YEL,
  INK,
  INSULATOR,
  LEAF_RUST,
  OAK_LIGHT,
  SIGNAL_RED,
  STRAW,
  STONE_DARK,
  STONE_MID,
  TEAL_IRON,
  type BlunderContext,
} from './materials';

export function buildSupercell(ctx: BlunderContext, b: BlunderRun) {
  const { root, sim, moves } = ctx;
    // =========================================================================
    // ACT 5: SCULPTED STALKING SUPERCELL + RAIN STREAKS + LIVE ROD-CATCH TETHER + WEATHER-VANE
    // =========================================================================
    const sc = blunder.supercell;
    const supercellGrp = group(root, sc.startX + 180, -sim.heightAt(sc.startX) + 520, -18);
    const cloudPuffs: { mesh: THREE.Mesh; bx: number; by: number; bz: number; sx: number; sy: number; sz: number }[] = [];
    const addLobe = (mat: THREE.Material, lx: number, ly: number, lz: number, lw: number, lh: number, ld: number) => {
      const m = new THREE.Mesh(sphere, mat);
      m.position.set(lx, ly, lz);
      m.scale.set(lw, lh, ld);
      supercellGrp.add(m);
      cloudPuffs.push({ mesh: m, bx: lx, by: ly, bz: lz, sx: lw, sy: lh, sz: ld });
      return m;
    };
    // Layered rounded cartoon thunderhead anvil (11 smooth billows + asymmetric central electric belly glow!)
    addLobe(cellBaseMat, -108, -22, 4, 132, 62, 76);
    addLobe(cellBaseMat, 0, -28, 8, 178, 66, 86);
    addLobe(cellBaseMat, 108, -20, 4, 128, 60, 74);
    const glowCoreL = addLobe(cellGlowMat, -12, -40, 10, 138, 22, 52);
    const glowCoreR = addLobe(cellGlowMat, 36, -34, 12, 74, 18, 42);
    addLobe(cellMidMat, -82, 16, -2, 122, 82, 74);
    addLobe(cellMidMat, 76, 14, -2, 118, 78, 72);
    addLobe(cellCrownMat, -18, 36, -4, 148, 98, 80);
    addLobe(cellCrownMat, 42, 44, -6, 118, 86, 72);
    addLobe(cellRimMat, -36, 80, -8, 142, 54, 66);
    addLobe(cellRimMat, 28, 76, -8, 134, 50, 64);

    // 14 animated diagonal rain-streak shafts beneath the thunderhead (replaces single flat grey sheet!)
    const rainStreaks = Array.from({ length: 14 }, (_, i) => {
      const rs = new THREE.Mesh(cube, rainMat);
      rs.scale.set(2.4, 32 + (i % 3) * 14, 2);
      rs.rotation.z = -0.18;
      supercellGrp.add(rs);
      return { mesh: rs, x0: -125 + (i / 13) * 250, phase: (i * 0.37) % 1, z: -26 + (i % 3) * 12 };
    });

    // Ground strike target reticle: ONLY visible during active 'locking' (never wanders ambiguously while stalking!)
    const targetReticle = group(root, sc.startX, -sim.heightAt(sc.startX), 6);
    const outerRing = new THREE.Mesh(ringGeo, reticleWarnMat);
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(ringGeo, reticleGoldMat);
    innerRing.rotation.x = -Math.PI / 2;
    const risingSparks = Array.from({ length: 4 }, () => {
      const sp = new THREE.Mesh(sphere, sparkMat);
      targetReticle.add(sp);
      return sp;
    });
    targetReticle.add(outerRing, innerRing);
    targetReticle.visible = false;

    // Crisp vertical static leader beam connecting cloud -> ground target (or snapping directly onto a caught Earth rod!)
    const leaderRig = makeBoltRig(root, 5, 7, boltCoreMat, boltGlowMat);
    const rodCatchRig = makeBoltRig(root, 5, 8, rodArcCoreMat, rodArcGlowMat);
    const boltRig = makeBoltRig(root, 6, 9, boltCoreMat, boltGlowMat);
    const arcRig = makeBoltRig(root, 4, 10, rodArcCoreMat, rodArcGlowMat);
    const shockwave = new THREE.Mesh(ringGeo, shockwaveMat);
    shockwave.rotation.x = -Math.PI / 2;
    shockwave.visible = false;
    root.add(shockwave);

    // Ornate Copper Summit Weather-Vane Lightning Tower
    const vaneY = -sim.heightAt(sc.vaneX);
    const vaneGrp = group(root, sc.vaneX, vaneY, 0);
    addShadow(vaneGrp, 0, 0, 2, 66, 36);
    addBaseDressing(vaneGrp, 24, -10, 7);
    solid(vaneGrp, STONE_MID, 0, 10, 0, 42, 22, 36, 0, cube, 0.016);
    solid(vaneGrp, COPPER, 0, 62, 0, 12, 106, 12, 0, cyl, 0.018);
    for (const iy of [46, 62, 78]) detail(vaneGrp, INSULATOR, 0, iy, 0, 20, 6, 20, 0, cyl);
    detail(vaneGrp, TEAL_IRON, 0, 96, 0, 56, 5, 5);
    detail(vaneGrp, TEAL_IRON, 0, 96, 0, 5, 5, 56);
    // Copper lightning collector with a porcelain collar and a gilded rooster.
    for (const side of [-1, 1]) {
      beam(vaneGrp, COPPER, side * 25, 12, 0, 46, -6, 6);
      detail(vaneGrp, HAZARD_YEL, side * 29, 96, 0, 9, 9, 9, 0, sphere);
    }
    const vaneSpin = group(vaneGrp, 0, 114, 0);
    detail(vaneSpin, HAZARD_YEL, 0, 0, 0, 72, 7, 5);
    detail(vaneSpin, SIGNAL_RED, 34, 0, 0, 18, 22, 5, -Math.PI / 2, cone);
    detail(vaneSpin, CREAM, -32, 0, 0, 22, 18, 4);
    detail(vaneSpin, COPPER, -13, 17, 0, 29, 20, 11, 0.22, sphere);
    detail(vaneSpin, HAZARD_YEL, -3, 27, 0, 15, 16, 11, 0, sphere);
    detail(vaneSpin, INK, 0, 29, 0, 3, 3, 12, 0, sphere);
    detail(vaneSpin, SIGNAL_RED, -6, 35, 0, 13, 8, 7, 0.3, sphere);
    detail(vaneSpin, COPPER, 8, 26, 0, 8, 11, 7, -Math.PI / 2, cone);
    detail(vaneSpin, SIGNAL_RED, -26, 22, 0, 11, 25, 8, 0.78, sphere);
    stripedPad(vaneGrp, -26, 8, 6, 48, 12, 32, 4);
    const vaneSpark = new THREE.Mesh(sphere, sparkMat);
    vaneSpark.position.set(0, 124, 0);
    vaneSpark.scale.setScalar(13);
    vaneGrp.add(vaneSpark);

    // Smoothly interpolated cloud render state (eliminates every 1-frame pop-in / pop-out / stun snap / chasm dip!)
    let cloudAlt = 345;
    let cloudScale = 0.88;
    let cloudOpacity = 0;
    let cloudGroundY = b.ridgeGroundY(b.supercellX);

    moves.push((r, t, alpha) => {
      const gx = sim.gary.x;
      const idleApproaching = r.supercellState === 'idle' && gx > 10150;
      const vaneAge = r.vaneStruckAt >= 0 ? (sim.now - r.vaneStruckAt) / 1000 : -1;
      const shattering = r.supercellState === 'dissipated' && vaneAge >= 0 && vaneAge < 1.45;
      const active = r.supercellState !== 'idle' && r.supercellState !== 'dissipated';

      const targetAlt = r.supercellState === 'idle'
        ? 345
        : r.supercellState === 'stunned'
          ? 360
          : r.supercellYielding
            ? 410
            : r.supercellState === 'locking'
              ? 275
              : 300;
      const targetScale = r.supercellState === 'idle'
        ? 0.86
        : r.supercellState === 'stunned'
          ? 0.85
          : r.supercellState === 'locking'
            ? 1.05
            : 1.0;
      const targetOp = shattering
        ? Math.max(0, 1 - vaneAge / 1.35)
        : active
          ? 1
          : idleApproaching
            ? THREE.MathUtils.smoothstep(gx, 10150, sc.startX - 40) * 0.92
            : 0;

      cloudAlt += (targetAlt - cloudAlt) * 0.08;
      cloudScale += (targetScale - cloudScale) * 0.09;
      cloudOpacity += (targetOp - cloudOpacity) * (shattering ? 0.25 : 0.1);

      const sx = r.supercellState === 'idle'
        ? sc.startX + 40
        : THREE.MathUtils.lerp(r.previousSupercellX, r.supercellX, alpha);
      // Track ridge rim height (ignoring chasm floor drops!) with gentle smoothing so the cloud glides cleanly over bridges.
      const targetGroundY = r.ridgeGroundY(sx);
      cloudGroundY += (targetGroundY - cloudGroundY) * 0.14;

      const showCloud = cloudOpacity > 0.02;
      supercellGrp.visible = showCloud;
      if (showCloud) {
        const sy = -cloudGroundY + cloudAlt + Math.sin(t * 2.1) * 9 + (shattering ? vaneAge * 130 : 0) + r.supercellGustRecoil * 16;
        supercellGrp.position.set(sx, sy, -18);
        supercellGrp.rotation.z = THREE.MathUtils.clamp(-r.supercellPushVx * 0.016, -0.24, 0.24);
        supercellGrp.scale.set(
          cloudScale * (1 + r.supercellGustRecoil * 0.14),
          cloudScale * (1 - r.supercellGustRecoil * 0.1),
          cloudScale,
        );

        const charged = r.supercellState === 'locking' || r.supercellState === 'striking';
        const flicker = charged ? 0.72 + Math.sin(t * 28) * 0.28 + Math.sin(t * 47) * 0.14 : 0.22 + Math.sin(t * 3) * 0.08;
        cellGlowMat.emissiveIntensity = r.supercellState === 'stunned' ? 0.08 : flicker;
        cellBaseMat.opacity = cloudOpacity;
        cellMidMat.opacity = cloudOpacity;
        cellCrownMat.opacity = cloudOpacity;
        cellRimMat.opacity = cloudOpacity;
        cellGlowMat.opacity = cloudOpacity * (charged ? 0.86 : 0.42);

        // Gently breathe billows (or burst them apart cleanly on Weather-Vane shatter!)
        const burst = shattering ? vaneAge * 115 : 0;
        for (let i = 0; i < cloudPuffs.length; i++) {
          const cp = cloudPuffs[i];
          const breathe = 1 + Math.sin(t * 1.9 + i * 1.3) * 0.035;
          cp.mesh.position.set(
            cp.bx + (shattering ? Math.sign(cp.bx || (i % 2 ? 1 : -1)) * burst * 0.85 : 0),
            cp.by + (shattering ? Math.abs(cp.by) * vaneAge * 0.6 : 0),
            cp.bz,
          );
          cp.mesh.scale.set(cp.sx * breathe, cp.sy * breathe, cp.sz * breathe);
        }
        glowCoreL.scale.x = 138 + (charged ? Math.sin(t * 24) * 20 : 0);
        glowCoreR.scale.x = 74 + (charged ? Math.cos(t * 22) * 14 : 0);

        // Animate diagonal rain streaks falling beneath the cloud (only once cloud is actively stalking!)
        const rainOp = !active || shattering ? 0 : cloudOpacity * (r.supercellState === 'stunned' ? 0.08 : 0.34);
        rainMat.opacity = rainOp;
        for (let i = 0; i < rainStreaks.length; i++) {
          const rs = rainStreaks[i];
          rs.mesh.visible = rainOp > 0.02;
          if (!rs.mesh.visible) continue;
          const u = (t * 1.65 + rs.phase) % 1;
          rs.mesh.position.set(rs.x0 - u * 44, -44 - u * 230, rs.z);
        }
      }

      // Ground targeting & vertical static leader beam ONLY while actively 'locking'!
      const locking = r.supercellState === 'locking';
      const caught = locking && !!r.supercellRodLocked;
      targetReticle.visible = locking;
      leaderRig.group.visible = locking && !caught;
      rodCatchRig.group.visible = caught;
      if (locking) {
        const tx = r.supercellTargetX;
        const ty = -r.ridgeGroundY(tx) + 5;
        const prog = THREE.MathUtils.clamp((sim.now - r.supercellLockAt) / BLUNDER.supercellTelegraphMs, 0, 1);
        const cx = THREE.MathUtils.lerp(r.previousSupercellX, r.supercellX, alpha);
        const cy = -cloudGroundY + cloudAlt - 32;

        targetReticle.position.set(tx, ty, 6);
        outerRing.material = caught ? reticleCaughtMat : reticleWarnMat;
        innerRing.material = caught ? reticleCaughtMat : reticleGoldMat;
        outerRing.scale.setScalar(BLUNDER.supercellStrikeRadius * (1.1 - prog * 0.22));
        innerRing.scale.setScalar(BLUNDER.supercellStrikeRadius * (0.25 + (1 - prog) * 0.58));

        risingSparks.forEach((sp, i) => {
          const su = (t * 2.4 + i * 0.25) % 1;
          const ang = i * 1.57 + t * 4;
          sp.position.set(Math.cos(ang) * 28 * (1 - su), 6 + su * 54, Math.sin(ang) * 16);
          sp.scale.setScalar((1 - su) * (6 + prog * 5));
        });

        if (caught && r.supercellRodLocked) {
          // Immediately snap a crackling cyan-gold capture arc to the player's Earth pillar!
          rodCatchRig.update(cx, cy, r.supercellRodLocked.x, -r.supercellRodLocked.y, 4.5 + prog * 4.5, Math.floor(t * 20), 0.72);
        } else {
          // Thin flickering vertical static leader connecting cloud belly straight down to the ground target!
          leaderRig.update(cx, cy, tx, ty, 2.2 + prog * 4.2, Math.floor(t * 16), 0.45);
        }
      }

      const boltAge = (sim.now - r.supercellStrikeAt) / 1000;
      const boltActive = boltAge >= 0 && boltAge < 0.34;
      boltRig.group.visible = boltActive;
      shockwave.visible = boltActive;
      if (boltActive) {
        const endX = r.supercellRodPos ? r.supercellRodPos.x : r.supercellTargetX;
        const endY = r.supercellRodPos ? -r.supercellRodPos.y : -r.ridgeGroundY(r.supercellTargetX);
        const startX = r.supercellX;
        const startY = -cloudGroundY + cloudAlt - 28;
        const w = (1 - boltAge / 0.34) * 16;
        boltRig.update(startX, startY, endX, endY, w, Math.floor(t * 24), 1);
        shockwave.position.set(endX, endY + 4, 6);
        shockwave.scale.setScalar(22 + (boltAge / 0.34) * 115);
      }

      arcRig.group.visible = boltActive && !!r.supercellRodPos && !!r.supercellArcTarget;
      if (arcRig.group.visible && r.supercellRodPos && r.supercellArcTarget) {
        arcRig.update(
          r.supercellRodPos.x,
          -r.supercellRodPos.y,
          r.supercellArcTarget.x,
          -r.supercellArcTarget.y,
          10 * (1 - boltAge / 0.34),
          Math.floor(t * 28) + 7,
          0.9,
        );
      }

      const vaneSpinRate = r.vaneStruckAt >= 0 ? 18 : 2.8;
      vaneSpin.rotation.y = t * vaneSpinRate;
      vaneSpark.scale.setScalar(r.vaneStruckAt >= 0 ? 22 + Math.sin(t * 25) * 6 : 11 + Math.sin(t * 8) * 3);
    });

    // =========================================================================
    // POOLED TYPED DEBRIS SYSTEM (72 meshes, zero per-burst allocations)
    // =========================================================================
    const debrisMeshes: THREE.Mesh[] = [];
    const kindMat = {
      wood: part(cube, OAK_LIGHT, { outline: false, castShadow: false }).material as THREE.Material,
      honey: honeyMat,
      apple: part(sphere, APPLE_RED, { outline: false, castShadow: false }).material as THREE.Material,
      straw: part(cube, STRAW, { outline: false, castShadow: false }).material as THREE.Material,
      leaf: part(cube, LEAF_RUST, { outline: false, castShadow: false }).material as THREE.Material,
      rock: part(rockGeo, STONE_DARK, { outline: false, castShadow: false }).material as THREE.Material,
      spark: sparkMat,
      water: splashDebrisMat,
      shingle: part(cube, DEEP_RED, { outline: false, castShadow: false }).material as THREE.Material,
    };
    const kindGeo = {
      wood: cube,
      honey: sphere,
      apple: sphere,
      straw: cube,
      leaf: cube,
      rock: rockGeo,
      spark: cube,
      water: sphere,
      shingle: cube,
    };
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(cube, kindMat.wood);
      m.visible = false;
      root.add(m);
      debrisMeshes.push(m);
    }
    moves.push((r) => {
      const now = sim.now;
      for (let i = 0; i < debrisMeshes.length; i++) {
        const d = r.debris[i];
        const m = debrisMeshes[i];
        if (!d) {
          m.visible = false;
          continue;
        }
        const fade = Math.max(0, 1 - (now - d.born) / Math.max(1, d.life));
        m.visible = fade > 0.02;
        if (!m.visible) continue;
        if (m.geometry !== kindGeo[d.kind]) m.geometry = kindGeo[d.kind];
        if (m.material !== kindMat[d.kind]) m.material = kindMat[d.kind];
        m.position.set(d.x, -d.y, (d.seed - 0.5) * 32);
        m.rotation.set(d.angle * 0.5, d.angle * 0.3, -d.angle);
        const s = d.size * (0.45 + fade * 0.55);
        if (d.kind === 'wood') m.scale.set(22 * s, 6 * s, 7 * s);
        else if (d.kind === 'shingle') m.scale.set(16 * s, 4 * s, 12 * s);
        else if (d.kind === 'spark') m.scale.set(16 * s, 4 * s, 4 * s);
        else if (d.kind === 'straw' || d.kind === 'leaf') m.scale.set(12 * s, 3 * s, 8 * s);
        else m.scale.set(10 * s, 10 * s, 10 * s);
      }
    });
 }
