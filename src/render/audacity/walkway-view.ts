import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import { toLen, toX, toY } from '../coords';
import { THIN_RING_GEO } from '../mountain-kit';
import {
  BELT_GLASS,
  BOX_GEO,
  BELT_SLATE,
  BRASS_DARK,
  BRASS_MAT,
  CRIMSON_MAT,
  CYL_GEO,
  DESK_WOOD,
  GOLD_MAT,
  INK_MAT,
  NAVY_TRIM,
  PAPER_MAT,
  SPHERE_GEO,
  VELVET_RED,
  boxed,
  outlined,
  type AudacityBuildContext,
} from './view-kit';

export interface WalkwayState {
  treadChevrons: THREE.Group[];
  cutoutGroups: THREE.Group[];
}

export function buildWalkway(ctx: AudacityBuildContext): WalkwayState {
  const state: WalkwayState = { treadChevrons: [], cutoutGroups: [] };
    const w = audacity.walkway;
    const len = toLen(w.x2 - w.x1);
    const cx = toX((w.x1 + w.x2) * 0.5);
    const y = toY(w.y);

    // 3D Art-Deco celestial airport moving walkway: recessed dark-slate belt, brushed brass skirts, end rollers & glass balustrade.
    const beltBed = boxed(len, 0.24, 1.32, BELT_SLATE, 0.05);
    beltBed.position.set(cx, y - 0.02, 0);
    ctx.root.add(beltBed);
    for (const sz of [-0.72, 0.72]) {
      const skirt = boxed(len + 0.36, 0.34, 0.16, BRASS_MAT, 0.04);
      skirt.position.set(cx, y + 0.03, sz);
      const navyTrim = boxed(len + 0.32, 0.12, 0.19, NAVY_TRIM, 0.02);
      navyTrim.position.set(cx, y - 0.05, sz);
      ctx.root.add(skirt, navyTrim);
    }
    // Rounded brass end-roller drums & yellow/navy safety comb-plates at both ends.
    for (const ex of [toX(w.x1), toX(w.x2)]) {
      const drum = outlined(CYL_GEO, 0.34, 1.48, 0.34, BRASS_DARK, 0.05);
      drum.rotation.x = Math.PI * 0.5;
      drum.position.set(ex, y - 0.02, 0);
      const comb = boxed(0.46, 0.1, 1.36, GOLD_MAT, 0.03);
      comb.position.set(ex, y + 0.11, 0);
      ctx.root.add(drum, comb);
    }
    // Rear frosted-glass & brass moving-walkway balustrade.
    const glassPanel = new THREE.Mesh(BOX_GEO, BELT_GLASS);
    glassPanel.scale.set(len, 0.78, 0.06);
    glassPanel.position.set(cx, y + 0.58, -0.78);
    const topRail = boxed(len + 0.2, 0.11, 0.16, BRASS_MAT, 0.03);
    topRail.position.set(cx, y + 1.0, -0.78);
    const cord = boxed(len, 0.06, 0.1, VELVET_RED, 0.02);
    cord.position.set(cx, y + 0.94, -0.72);
    ctx.root.add(glassPanel, topRail, cord);
    const postCount = 7;
    for (let i = 0; i <= postCount; i++) {
      const px = toX(w.x1) + (i / postCount) * len;
      const post = boxed(0.12, 0.96, 0.12, NAVY_TRIM, 0.03);
      post.position.set(px, y + 0.52, -0.78);
      const knob = outlined(SPHERE_GEO, 0.2, 0.2, 0.2, GOLD_MAT, 0.03);
      knob.position.set(px, y + 1.08, -0.78);
      ctx.root.add(post, knob);
    }

    // Visible crimson-and-gold VIP velvet runner along the front edge of the Act 1 overhead catwalk (1040..1760, y=5195)
    const vipLen = toLen(1760 - 1040);
    const vipCx = toX((1040 + 1760) * 0.5);
    const vipY = toY(5195);
    const vipRunner = boxed(vipLen, 0.18, 0.18, VELVET_RED, 0.04);
    vipRunner.position.set(vipCx, vipY + 0.05, 0.68);
    ctx.root.add(vipRunner);

    // 18 inlaid 3D golden directional V-chevron treads (`◄`) gliding leftward along the belt surface.
    const count = 18;
    for (let i = 0; i < count; i++) {
      const cg = new THREE.Group();
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(BOX_GEO, GOLD_MAT);
        arm.scale.set(0.46, 0.045, 0.13);
        arm.position.set(0.12, 0, side * 0.18);
        arm.rotation.y = side * 0.62;
        cg.add(arm);
      }
      const slat = new THREE.Mesh(BOX_GEO, NAVY_TRIM);
      slat.scale.set(0.06, 0.035, 1.24);
      slat.position.set(-0.34, -0.01, 0);
      cg.add(slat);
      cg.position.set(toX(w.x1) + (i / count) * len, y + 0.12, 0);
      state.treadChevrons.push(cg);
      ctx.root.add(cg);
    }

    // 4 sculpted 3D easel-mounted queue standees holding crimson waiting tickets.
    for (const cxPx of w.cutoutXs) {
      const g = new THREE.Group();
      g.position.set(toX(cxPx), y + 0.12, -0.45);
      // Wooden A-frame easel backing leg so it unmistakably reads as a comical cardboard standee.
      const easelLeg = boxed(0.14, 1.28, 0.1, DESK_WOOD, 0.03);
      easelLeg.position.set(0, 0.62, -0.34);
      easelLeg.rotation.x = 0.42;
      const baseFoot = boxed(0.76, 0.1, 0.44, DESK_WOOD, 0.03);
      baseFoot.position.set(0, 0.05, -0.06);
      const torso = boxed(0.74, 1.24, 0.14, PAPER_MAT, 0.06);
      torso.position.y = 0.72;
      const tie = boxed(0.14, 0.52, 0.06, NAVY_TRIM, 0.02);
      tie.position.set(0, 0.88, 0.09);
      const head = outlined(SPHERE_GEO, 0.56, 0.56, 0.18, PAPER_MAT, 0.06);
      head.position.y = 1.62;
      const halo = outlined(THIN_RING_GEO, 0.52, 0.52, 0.52, GOLD_MAT, 0.05);
      halo.rotation.x = Math.PI * 0.5;
      halo.position.y = 2.04;
      const ticket = boxed(0.32, 0.22, 0.06, CRIMSON_MAT, 0.03);
      ticket.position.set(0.42, 1.02, 0.09);
      ticket.rotation.z = -0.14;
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(SPHERE_GEO, INK_MAT);
        eye.scale.set(0.075, 0.11, 0.05);
        eye.position.set(side * 0.11, 1.63, 0.11);
        const brow = new THREE.Mesh(BOX_GEO, INK_MAT);
        brow.scale.set(0.13, 0.03, 0.04);
        brow.position.set(side * 0.11, 1.72, 0.11);
        g.add(eye, brow);
      }
      g.add(easelLeg, baseFoot, torso, tie, head, halo, ticket);
      state.cutoutGroups.push(g);
      ctx.root.add(g);
    }
  return state;
}

export function updateWalkway(state: WalkwayState, run: AudacityRun, ambient: number): void {
    const w = audacity.walkway;
    const wLen = toLen(w.x2 - w.x1);
    const wStart = toX(w.x1);
    const scroll = (ambient * 0.084) % 1;
    for (let i = 0; i < state.treadChevrons.length; i++) {
      const frac = (i / state.treadChevrons.length - scroll + 1) % 1;
      state.treadChevrons[i].position.x = wStart + frac * wLen;
    }
    for (let i = 0; i < state.cutoutGroups.length; i++) {
      state.cutoutGroups[i].rotation.z = run.cutouts[i].wobble;
    }
}
