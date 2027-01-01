import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import type { Sim } from '../../sim/sim';
import { toLen, toX, toY } from '../coords';
import { BOX_GEO, PLANE_GEO, RING_GEO, SPHERE_GEO, THIN_RING_GEO, basicMat as basic, createBasicMat as ownBasic } from '../mountain-kit';
import { auditor } from './cast';
import {
  AMBER_MAT,
  CYL_GEO,
  DISC_GEO,
  FROST_MAT,
  GOLD_MAT,
  PAPER_MAT,
  PYRAMID_GEO,
  TEAL_RING,
  boxed,
  outlined,
  type AudacityBuildContext,
} from './view-kit';
import { buildCaseClosedBadge } from './gates-view';

function makeOnBreakSign(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: new THREE.MeshBasicMaterial({ color: 0xffa424 }), tex: null };
  canvas.width = 256;
  canvas.height = 96;
  c2d.fillStyle = '#ffbe3d';
  c2d.fillRect(0, 0, 256, 96);
  c2d.strokeStyle = '#1a1c28';
  c2d.lineWidth = 10;
  c2d.strokeRect(5, 5, 246, 86);
  c2d.fillStyle = '#1a1c28';
  c2d.font = '900 38px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText('ON BREAK', 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex }), tex };
}

export interface AuditorState {
  animateAuditor?: ReturnType<typeof auditor>;
  auditorGroup?: THREE.Group;
  auditorStampHand?: THREE.Group;
  auditorDazeStars?: THREE.Group;
  auditorBreakSign?: THREE.Group;
  auditorCaseClosedBadge?: THREE.Group;
  auditorFrost?: THREE.Mesh;
  auditorGroundShadow?: THREE.Mesh;
  auditorSightGroup?: THREE.Group;
  auditorSightBeam?: THREE.Mesh;
  auditorSightGlow?: THREE.Mesh;
  auditorSightTicks: THREE.Mesh[];
  auditorVoidPad?: THREE.Group;
  auditorLockRing?: THREE.Mesh;
  auditorVoidBadge?: THREE.Mesh;
}

export interface ReturnVoidsState {
  voidCoin?: THREE.Group;
  voidWisps: { mesh: THREE.Object3D; baseX: number; baseY: number; phase: number }[];
  voidStreaks: { mesh: THREE.Object3D; baseY: number; phase: number }[];
}

function makeVoidPadSign(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: basic(0xe6293b, 0.72), tex: null };
  canvas.width = 256;
  canvas.height = 256;
  const rad = c2d.createRadialGradient(128, 128, 12, 128, 128, 118);
  rad.addColorStop(0, 'rgba(235, 36, 56, 0.56)');
  rad.addColorStop(0.72, 'rgba(215, 24, 48, 0.28)');
  rad.addColorStop(1, 'rgba(215, 24, 48, 0)');
  c2d.fillStyle = rad;
  c2d.beginPath();
  c2d.arc(128, 128, 118, 0, Math.PI * 2);
  c2d.fill();
  c2d.strokeStyle = '#ff384b';
  c2d.lineWidth = 10;
  c2d.setLineDash([22, 14]);
  c2d.beginPath();
  c2d.arc(128, 128, 102, 0, Math.PI * 2);
  c2d.stroke();
  c2d.setLineDash([]);
  c2d.strokeStyle = '#fff0f2';
  c2d.lineWidth = 4;
  c2d.beginPath();
  c2d.arc(128, 128, 82, 0, Math.PI * 2);
  c2d.stroke();
  c2d.save();
  c2d.translate(128, 128);
  c2d.rotate(-0.14);
  c2d.fillStyle = '#fff5f5';
  c2d.strokeStyle = '#1a1c28';
  c2d.lineWidth = 8;
  c2d.font = '900 54px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.strokeText('VOID', 0, 2);
  c2d.fillText('VOID', 0, 2);
  c2d.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return {
    mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    tex,
  };
}

function makeVoidFloatingBadge(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: basic(0xd92e2e, 0.9), tex: null };
  canvas.width = 256;
  canvas.height = 96;
  c2d.fillStyle = 'rgba(28, 14, 24, 0.84)';
  c2d.beginPath();
  c2d.roundRect(10, 10, 236, 76, 14);
  c2d.fill();
  c2d.strokeStyle = '#ff384b';
  c2d.lineWidth = 8;
  c2d.beginPath();
  c2d.roundRect(10, 10, 236, 76, 14);
  c2d.stroke();
  c2d.fillStyle = '#ff4b5c';
  c2d.font = '900 48px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText('VOID', 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), tex };
}

export function buildAuditor(ctx: AudacityBuildContext): AuditorState {
    const g = new THREE.Group();
    g.visible = false;
    const state: AuditorState = { auditorSightTicks: [] };

    // Giant VOID Rubber Stamp Hand (populated exclusively by cast.ts auditor())
    const stamp = new THREE.Group();
    stamp.position.set(0.98, -0.35, 0.35);
    state.auditorStampHand = stamp;
    g.add(stamp);
    state.animateAuditor = auditor(ctx.studio(g), stamp);

    // Dazed spinning stars
    const stars = new THREE.Group();
    stars.position.y = 2.08;
    for (let i = 0; i < 3; i++) {
      const s = outlined(PYRAMID_GEO, 0.3, 0.3, 0.3, GOLD_MAT, 0.04);
      const a = (i / 3) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78);
      stars.add(s);
    }
    stars.visible = false;
    state.auditorDazeStars = stars;
    g.add(stars);

    // ON BREAK coffee cup + painted readable sign
    const brk = new THREE.Group();
    const cup = outlined(CYL_GEO, 0.42, 0.52, 0.42, PAPER_MAT, 0.05);
    cup.position.set(0.92, 0.1, 0.46);
    const { mat: signMat, tex: signTex } = makeOnBreakSign();
    ctx.ownMaterial(signMat);
    if (signTex) ctx.ownTexture(signTex);
    const signBack = boxed(1.85, 0.66, 0.12, AMBER_MAT, 0.06);
    signBack.position.set(0, 2.38, 0.14);
    const signFace = new THREE.Mesh(PLANE_GEO, signMat);
    signFace.scale.set(1.78, 0.62, 1);
    signFace.position.set(0, 2.38, 0.22);
    brk.add(cup, signBack, signFace);
    brk.visible = false;
    state.auditorBreakSign = brk;
    g.add(brk);

    // Gleaming floating 3D golden CASE CLOSED ribbon/seal badge beside the off-duty Auditor on the porch!
    const closedBadge = buildCaseClosedBadge(ctx);
    g.add(closedBadge);
    state.auditorCaseClosedBadge = closedBadge;

    // Chrono frost shell
    const frost = new THREE.Mesh(SPHERE_GEO, FROST_MAT);
    frost.scale.setScalar(2.7);
    frost.visible = false;
    state.auditorFrost = frost;
    g.add(frost);

    state.auditorGroup = g;
    ctx.root.add(g);

    // Ground-projected crimson shadow disc directly beneath the Auditor for clear spatial tracking
    const shadowMat = ownBasic(0x28365e, 0.24);
    ctx.ownMaterial(shadowMat);
    const gShadow = new THREE.Mesh(DISC_GEO, shadowMat);
    gShadow.scale.set(1.9, 0.2, 1.1);
    gShadow.visible = false;
    state.auditorGroundShadow = gShadow;
    ctx.root.add(gShadow);

    // Crisp pulsing crimson audit sightline from the Auditor down to inspectPos (construct VOIDs & Violation Stamps!).
    const sightGroup = new THREE.Group();
    const beamCoreMat = ownBasic(0xff2e44, 0.92);
    const beamGlowMat = ownBasic(0xff5268, 0.34);
    beamGlowMat.blending = THREE.AdditiveBlending;
    const tickMat = ownBasic(0xffe46b, 0.95);
    ctx.ownMaterial(beamCoreMat);
    ctx.ownMaterial(beamGlowMat);
    ctx.ownMaterial(tickMat);
    const beamCore = new THREE.Mesh(BOX_GEO, beamCoreMat);
    beamCore.scale.set(1, 0.09, 0.06);
    const beamGlow = new THREE.Mesh(BOX_GEO, beamGlowMat);
    beamGlow.scale.set(1, 0.28, 0.04);
    sightGroup.add(beamGlow, beamCore);
    for (let i = 0; i < 5; i++) {
      const tick = new THREE.Mesh(PYRAMID_GEO, tickMat);
      tick.scale.set(0.24, 0.32, 0.12);
      sightGroup.add(tick);
      state.auditorSightTicks.push(tick);
    }
    sightGroup.visible = false;
    state.auditorSightGroup = sightGroup;
    state.auditorSightBeam = beamCore;
    state.auditorSightGlow = beamGlow;
    ctx.root.add(sightGroup);

    // Unmistakable pulsing crimson VOID ground reticle pad + shrinking lock-on ring + floating VOID stamp badge!
    const voidPad = new THREE.Group();
    const { mat: padMat, tex: padTex } = makeVoidPadSign();
    const { mat: badgeMat, tex: badgeTex } = makeVoidFloatingBadge();
    const lockRingMat = ownBasic(0xff2e44, 0.92);
    ctx.ownMaterial(padMat);
    ctx.ownMaterial(badgeMat);
    ctx.ownMaterial(lockRingMat);
    if (padTex) ctx.ownTexture(padTex);
    if (badgeTex) ctx.ownTexture(badgeTex);

    const padPlane = new THREE.Mesh(PLANE_GEO, padMat);
    padPlane.rotation.x = -Math.PI * 0.42;
    padPlane.scale.set(2.85, 2.85, 1);
    padPlane.position.y = 0.08;
    const lockRing = new THREE.Mesh(RING_GEO, lockRingMat);
    lockRing.rotation.x = -Math.PI * 0.42;
    lockRing.position.y = 0.14;
    const badgeMesh = new THREE.Mesh(PLANE_GEO, badgeMat);
    badgeMesh.scale.set(1.75, 0.66, 1);
    badgeMesh.position.set(0, 1.05, 0.48);
    voidPad.add(padPlane, lockRing, badgeMesh);
    voidPad.visible = false;
    state.auditorVoidPad = voidPad;
    state.auditorLockRing = lockRing;
    state.auditorVoidBadge = badgeMesh;
    ctx.root.add(voidPad);
    return state;
}
export function updateAuditor(
  state: AuditorState,
  run: AudacityRun,
  sim: Sim,
  t: number,
  ambient: number,
  reducedMotion: boolean,
): void {
    // 3) The Auditor + ground-projected tracking shadow
    const aud = run.auditor;
    state.animateAuditor?.(aud, ambient);
    if (state.auditorGroup) {
      state.auditorGroup.visible = aud.mode !== 'hidden';
      state.auditorGroup.position.set(toX(aud.x), toY(aud.y), 0.35);
      state.auditorGroup.rotation.z = reducedMotion
        ? 0
        : aud.mode === 'dazed'
          ? Math.sin(t * 14) * 0.28
          : Math.sin(t * 2.5) * 0.06;
      if (state.auditorStampHand) {
        state.auditorStampHand.position.y =
          aud.mode === 'inspect'
            ? -0.25 + aud.stampHeight * 1.15
            : aud.mode === 'stamp'
              ? -1.25
              : -0.35 + Math.sin(t * 4) * 0.08;
      }
      if (state.auditorDazeStars) {
        state.auditorDazeStars.visible = aud.mode === 'dazed';
        state.auditorDazeStars.rotation.y = t * 6.5;
      }
      const ccProgress = run.sun.caseClosedProgress ?? 0;
      const showCaseClosed = aud.mode === 'onBreak' && ccProgress > 0.01;
      if (state.auditorBreakSign) {
        state.auditorBreakSign.visible = aud.mode === 'onBreak' && !showCaseClosed;
      }
      if (state.auditorCaseClosedBadge) {
        state.auditorCaseClosedBadge.visible = showCaseClosed;
        if (showCaseClosed) {
          const elastic =
            reducedMotion || ccProgress >= 1
              ? 1
              : 1 - Math.pow(2, -10 * ccProgress) * Math.cos((ccProgress * 10 - 0.75) * ((2 * Math.PI) / 3));
          state.auditorCaseClosedBadge.scale.setScalar(Math.max(0.01, elastic));
          state.auditorCaseClosedBadge.position.y = 2.52 + Math.sin(ambient * 3.8) * 0.08;
          state.auditorCaseClosedBadge.position.z =
            0.52 + (reducedMotion ? 0 : (1 - Math.min(1, ccProgress * 3.2)) * 1.5);
        }
      }
      if (state.auditorFrost) {
        state.auditorFrost.visible = aud.frozen;
      }
    }
    if (state.auditorGroundShadow) {
      const showShadow = aud.mode === 'hover' || aud.mode === 'inspect' || aud.mode === 'stamp';
      state.auditorGroundShadow.visible = showShadow;
      if (showShadow) {
        const gy = toY(sim.terrain.heightAt(aud.x));
        state.auditorGroundShadow.position.set(toX(aud.x), gy + 0.05, 0.05);
        const sMat = state.auditorGroundShadow.material as THREE.MeshBasicMaterial;
        sMat.color.setHex(aud.mode === 'inspect' || aud.mode === 'stamp' ? 0xd92e2e : 0x28365e);
        sMat.opacity = aud.mode === 'inspect' ? 0.38 + 0.2 * Math.sin(t * 16) : 0.22;
      }
    }
    const inspectPos = aud.inspectPos ?? aud.inspectTarget;
    const showAuditTelegraph = aud.mode === 'inspect' && inspectPos !== null;
    if (state.auditorSightGroup && state.auditorSightBeam && state.auditorSightGlow) {
      state.auditorSightGroup.visible = showAuditTelegraph;
      if (showAuditTelegraph && inspectPos) {
        const sx = toX(aud.x) + 0.48;
        const sy = toY(aud.y) - 0.12;
        const ex = toX(inspectPos.x);
        const ey = toY(inspectPos.y);
        const dx = ex - sx;
        const dy = ey - sy;
        const dist = Math.max(0.15, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        const urgent = aud.inspectIsViolation ? 1.3 : 1;
        const pulse = reducedMotion ? 1 : 0.78 + 0.32 * Math.sin(t * (16 + aud.inspectProgress * 18) * urgent);
        state.auditorSightBeam.position.set((sx + ex) * 0.5, (sy + ey) * 0.5, 0.44);
        state.auditorSightBeam.rotation.z = ang;
        state.auditorSightBeam.scale.set(dist, (0.075 + aud.inspectProgress * 0.06) * pulse, 0.06);
        state.auditorSightGlow.position.set((sx + ex) * 0.5, (sy + ey) * 0.5, 0.41);
        state.auditorSightGlow.rotation.z = ang;
        state.auditorSightGlow.scale.set(dist, (0.24 + aud.inspectProgress * 0.16) * pulse, 0.04);
        for (let i = 0; i < state.auditorSightTicks.length; i++) {
          const frac = (i / state.auditorSightTicks.length + (reducedMotion ? 0 : t * (1.2 + aud.inspectProgress * 1.1))) % 1;
          const tick = state.auditorSightTicks[i];
          tick.position.set(sx + dx * frac, sy + dy * frac, 0.47);
          tick.rotation.z = ang - Math.PI * 0.5;
        }
      }
    }
    if (state.auditorVoidPad && state.auditorLockRing && state.auditorVoidBadge) {
      state.auditorVoidPad.visible = showAuditTelegraph;
      if (showAuditTelegraph && inspectPos) {
        const ex = toX(inspectPos.x);
        const ey = toY(inspectPos.y);
        state.auditorVoidPad.position.set(ex, ey, 0.22);
        const lockScale = 2.65 - aud.inspectProgress * 1.7;
        state.auditorLockRing.scale.setScalar(lockScale);
        state.auditorLockRing.rotation.z = ambient * (3.8 + aud.inspectProgress * 5.0);
        const badgePulse = reducedMotion ? 1 : 1 + 0.12 * Math.sin(t * (14 + aud.inspectProgress * 14));
        state.auditorVoidBadge.scale.set(1.75 * badgePulse, 0.66 * badgePulse, 1);
        state.auditorVoidBadge.position.y = 1.05 + Math.sin(ambient * 10) * 0.08;
      }
    }
}

export function buildReturnVoids(ctx: AudacityBuildContext, sim: Sim): ReturnVoidsState {
    const state: ReturnVoidsState = { voidWisps: [], voidStreaks: [] };
    const cloudPuffMat = ownBasic(0xf5f9ff, 0.86);
    ctx.ownMaterial(cloudPuffMat);

    for (const v of audacity.voids) {
      const w = toLen(v.x2 - v.x1);
      const cx = toX((v.x1 + v.x2) * 0.5);
      const topY = toY(v.deckY);

      // Crisp amber-and-ink warning curb markers flanking the cloud hole
      for (const sx of [toX(v.x1) - 0.14, toX(v.x2) + 0.14]) {
        const edge = boxed(0.28, 0.32, 1.45, AMBER_MAT, 0.05);
        const right = sx > cx;
        const curbY = right ? toY(sim.terrain.heightAt(v.x2 + 1)) : topY;
        edge.position.set(sx, curbY - 0.08, 0.05);
        ctx.root.add(edge);
      }

      // Soft multi-sphere cloud wisps & vertical downward sky-draft wind streaks rushing through the bottomless abyss.
      const streakMat = ownBasic(0xdcf0ff, 0.34);
      ctx.ownMaterial(streakMat);
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Mesh(BOX_GEO, streakMat);
        st.scale.set(0.08, 1.85 + (i % 2) * 0.7, 0.08);
        const sx = cx + (i - 1) * (w * 0.26);
        const sy = topY - 2.6 - i * 1.4;
        st.position.set(sx, sy, -0.55);
        state.voidStreaks.push({ mesh: st, baseY: topY - 1.2, phase: v.id * 1.3 + i * 2.1 });
        ctx.root.add(st);
      }
      for (let i = 0; i < 2; i++) {
        const wisp = new THREE.Group();
        for (const [ox, oy, sc] of [
          [-0.35, 0, 0.52],
          [0, 0.1, 0.68],
          [0.38, -0.02, 0.5],
        ] as const) {
          const p = new THREE.Mesh(SPHERE_GEO, cloudPuffMat);
          p.scale.set(sc * 1.35, sc * 0.68, 0.28);
          p.position.set(ox, oy, 0);
          wisp.add(p);
        }
        const bx = cx + (i === 0 ? -w * 0.2 : w * 0.2);
        const by = topY - 2.8 - i * 2.2;
        wisp.position.set(bx, by, -0.36);
        state.voidWisps.push({ mesh: wisp, baseX: bx, baseY: by, phase: v.id * 1.7 + i * 3.1 });
        ctx.root.add(wisp);
      }

      // Void #1 gleaming Lost & Found coin lure
      if (v.lureCoin) {
        const cg = new THREE.Group();
        cg.position.set(toX(v.lureCoin.x), toY(v.lureCoin.y), 0.1);
        const coin = outlined(DISC_GEO, 0.85, 0.85, 0.85, GOLD_MAT, 0.06);
        coin.rotation.x = Math.PI * 0.5;
        const glint = new THREE.Mesh(THIN_RING_GEO, TEAL_RING);
        glint.scale.setScalar(1.08);
        cg.add(coin, glint);
        state.voidCoin = cg;
        ctx.root.add(cg);
      }
    }
    return state;
}

export function updateVoidCoin(state: ReturnVoidsState, t: number): void {
    // Void #1 coin spin
    if (state.voidCoin) {
      state.voidCoin.rotation.y = t * 3.8;
      state.voidCoin.position.y = toY(audacity.voids[0].lureCoin!.y) + Math.sin(t * 4.2) * 0.14;
    }

}

export function updateReturnVoids(state: ReturnVoidsState, ambient: number): void {
    // 7) Return-to-Sender Void rushing cloud puffs & downward air-draft streaks
    for (const wisp of state.voidWisps) {
      wisp.mesh.position.x = wisp.baseX + Math.sin(ambient * 1.4 + wisp.phase) * 0.7;
      wisp.mesh.position.y = wisp.baseY + ((ambient * 1.8 + wisp.phase) % 2.4) - 1.2;
    }
    for (const st of state.voidStreaks) {
      const cycle = (ambient * 3.2 + st.phase) % 7.5;
      st.mesh.position.y = st.baseY - cycle;
    }

}
