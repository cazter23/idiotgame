import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import type { Sim } from '../../sim/sim';
import { toLen, toX, toY } from '../coords';
import { BOX_GEO, PLANE_GEO, RING_GEO, createBasicMat as ownBasic } from '../mountain-kit';
import { admissions, lattice } from './admissions';
import { Studio } from './studio';
import {
  AMBER_MAT,
  BRASS_MAT,
  CRIMSON_MAT,
  CYL_GEO,
  DISC_GEO,
  GOLD_MAT,
  INK_BACK_MAT,
  INK_MAT,
  PEARL_MAT,
  PYRAMID_GEO,
  SPHERE_GEO,
  TEAL_GLOW,
  VELVET_RED,
  boxed,
  outlined,
  type AudacityBuildContext,
} from './view-kit';

export const GATE_ARCH_MOLD_GEO = new THREE.TorusGeometry(1.34, 0.095, 8, 18, Math.PI * 0.5);

function makeGateLeafGeo(dir: -1 | 1, pad: number, depth: number): THREE.ExtrudeGeometry {
  const w = 1.34;
  const straightH = 4.28;
  const r = 1.34 + pad;
  const shape = new THREE.Shape();
  if (dir === 1) {
    shape.moveTo(-pad, -pad);
    shape.lineTo(w + pad, -pad);
    shape.lineTo(w + pad, straightH + r);
    shape.absarc(w, straightH, r, Math.PI * 0.5, Math.PI, false);
    shape.lineTo(-pad, -pad);
  } else {
    shape.moveTo(-w - pad, -pad);
    shape.lineTo(pad, -pad);
    shape.lineTo(pad, straightH);
    shape.absarc(-w, straightH, r, 0, Math.PI * 0.5, false);
    shape.lineTo(-w - pad, straightH + r);
    shape.lineTo(-w - pad, -pad);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export const GATE_LEAF_LEFT_GEO = makeGateLeafGeo(1, 0, 0.36);
export const GATE_LEAF_LEFT_INK_GEO = makeGateLeafGeo(1, 0.075, 0.42);
export const GATE_LEAF_RIGHT_GEO = makeGateLeafGeo(-1, 0, 0.36);
export const GATE_LEAF_RIGHT_INK_GEO = makeGateLeafGeo(-1, 0.075, 0.42);

export interface GatesState {
  denial?: THREE.Mesh;
  gateLeftDoor?: THREE.Group;
  gateRightDoor?: THREE.Group;
  gateKnockers: THREE.Group[];
  gateWarnGlow?: THREE.Mesh;
  gateJamProp?: THREE.Mesh;
}

export function makeCaseClosedSign(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: new THREE.MeshBasicMaterial({ color: 0xffd24a }), tex: null };
  canvas.width = 448;
  canvas.height = 128;
  const grad = c2d.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#fff4b8');
  grad.addColorStop(0.5, '#ffd24a');
  grad.addColorStop(1, '#e09a24');
  c2d.fillStyle = grad;
  c2d.fillRect(0, 0, 448, 128);
  c2d.strokeStyle = '#1a1c28';
  c2d.lineWidth = 10;
  c2d.strokeRect(5, 5, 438, 118);
  c2d.strokeStyle = '#a82236';
  c2d.lineWidth = 5;
  c2d.strokeRect(16, 16, 416, 96);
  c2d.fillStyle = '#a82236';
  c2d.font = '900 40px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  // Shift text right to give the sculpted 3D wax seal on the left generous clearance.
  c2d.fillText('CASE CLOSED', 262, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex }), tex };
}

export function buildCaseClosedBadge(ctx: AudacityBuildContext): THREE.Group {
    // Gleaming floating 3D golden CASE CLOSED ribbon/seal badge beside the off-duty Auditor on the porch!
    const closedBadge = new THREE.Group();
    closedBadge.position.set(0.28, 2.52, 0.52);
    closedBadge.rotation.z = -0.09;
    const { mat: ccMat, tex: ccTex } = makeCaseClosedSign();
    ctx.ownMaterial(ccMat);
    if (ccTex) ctx.ownTexture(ccTex);
    const ccGlowMat = ownBasic(0xffe46b, 0.32);
    ccGlowMat.blending = THREE.AdditiveBlending;
    ctx.ownMaterial(ccGlowMat);
    const ccGlow = new THREE.Mesh(SPHERE_GEO, ccGlowMat);
    ccGlow.scale.set(3.95, 1.65, 0.15);
    ccGlow.position.z = -0.14;
    const ccPlaque = boxed(3.04, 0.88, 0.14, GOLD_MAT, 0.07);
    const ccFace = new THREE.Mesh(PLANE_GEO, ccMat);
    ccFace.scale.set(2.92, 0.8, 1);
    ccFace.position.z = 0.09;
    // Crimson velvet ribbon tails + sculpted golden wax-seal medallion rosette parked cleanly left of the lettering.
    for (const [rx, rz] of [
      [-1.4, 0.22],
      [-1.1, -0.18],
    ] as const) {
      const tail = boxed(0.26, 0.72, 0.06, VELVET_RED, 0.03);
      tail.position.set(rx, -0.58, -0.04);
      tail.rotation.z = rz;
      closedBadge.add(tail);
    }
    const sealDisc = outlined(DISC_GEO, 0.68, 0.48, 0.68, GOLD_MAT, 0.06);
    sealDisc.rotation.x = Math.PI * 0.5;
    sealDisc.position.set(-1.3, -0.02, 0.12);
    const sealRing = outlined(RING_GEO, 0.58, 0.58, 0.38, CRIMSON_MAT, 0.04);
    sealRing.position.set(-1.3, -0.02, 0.18);
    closedBadge.add(ccGlow, ccPlaque, ccFace, sealDisc, sealRing);
    closedBadge.visible = false;
  return closedBadge;
}

export function buildPearlyGates(ctx: AudacityBuildContext): GatesState {
    const studio = ctx.studio();
    const state: GatesState = { gateKnockers: [] };
    state.denial = admissions(studio);
    const gd = audacity.pearlyGates;
    const gx = toX(gd.x);
    const gy = toY(gd.groundY);
    const h = toLen(gd.height);
    const archGroup = new THREE.Group();
    archGroup.position.set(gx, gy, 0);

    // Twin golden columns + recessed lintel framing a wider, less obstructive doorway
    for (const side of [-1, 1]) {
      const col = boxed(0.48, h + 0.6, 0.78, GOLD_MAT, 0.08);
      col.position.set(side * 1.84, (h + 0.6) * 0.5, -0.78);
      archGroup.add(col);
      // Glowing brass/teal interactive hinge knob
      const hinge = outlined(SPHERE_GEO, 0.44, 0.44, 0.44, TEAL_GLOW, 0.06);
      hinge.position.set(side * 1.68, h * 0.72, -0.18);
      archGroup.add(hinge);
    }
    const lintel = boxed(4.5, 0.58, 0.84, PEARL_MAT, 0.08);
    lintel.position.set(0, h + 0.42, -0.68);
    archGroup.add(lintel);

    // Left & right arched pearl-and-gold double crusher doors with gilded arch moldings, finials, brass knockers,
    // ornamental vertical bars, and interlocking crimson-and-gold crusher teeth along the center seam!
    const makeDoor = (dir: -1 | 1) => {
      const dg = new THREE.Group();
      const leafGeo = dir === 1 ? GATE_LEAF_LEFT_GEO : GATE_LEAF_RIGHT_GEO;
      const inkGeo = dir === 1 ? GATE_LEAF_LEFT_INK_GEO : GATE_LEAF_RIGHT_INK_GEO;
      const leafInk = new THREE.Mesh(inkGeo, INK_MAT);
      leafInk.position.z = -0.05;
      const leafSlab = new THREE.Mesh(leafGeo, PEARL_MAT);
      dg.add(leafInk, leafSlab);

      // Recessed navy-and-gold filigree lattice panel inset cleanly in the lower door bay.
      new Studio(dg, studio.cleanup).panel('lattice', dir * 26, -92, 0.23, 40, 168, lattice, 2);

      // Gilded top quarter-arch molding curve + golden crest finial & springline rosette!
      const archMold = new THREE.Mesh(GATE_ARCH_MOLD_GEO, GOLD_MAT);
      archMold.position.set(dir * 1.34, 4.28, 0.22);
      archMold.rotation.z = dir === 1 ? Math.PI * 0.5 : 0;
      const archMoldInk = new THREE.Mesh(GATE_ARCH_MOLD_GEO, INK_BACK_MAT);
      archMoldInk.position.copy(archMold.position);
      archMoldInk.rotation.z = archMold.rotation.z;
      archMoldInk.scale.setScalar(1.045);
      dg.add(archMold, archMoldInk);

      // Crown crest jewel finial along the arch shoulder & apex (sits cleanly beneath the marble lintel!) + outer rosette.
      const finialStem = outlined(CYL_GEO, 0.13, 0.28, 0.13, GOLD_MAT, 0.035);
      finialStem.position.set(dir * 1.18, 5.44, 0.26);
      const finialOrb = outlined(SPHERE_GEO, 0.28, 0.28, 0.24, GOLD_MAT, 0.04);
      finialOrb.position.set(dir * 1.18, 5.58, 0.28);
      const shoulderFinial = outlined(SPHERE_GEO, 0.22, 0.22, 0.2, GOLD_MAT, 0.035);
      shoulderFinial.position.set(dir * 0.54, 5.18, 0.27);
      const hingeRosette = outlined(SPHERE_GEO, 0.26, 0.26, 0.22, GOLD_MAT, 0.04);
      hingeRosette.position.set(dir * 0.12, 4.3, 0.26);
      dg.add(finialStem, finialOrb, shoulderFinial, hingeRosette);

      // 3 ornamental 3D gilded vertical bars + 2 horizontal brass cross-rails.
      for (const bx of [0.34, 0.68, 1.02]) {
        const barH = 3.88 + bx * 0.68;
        const bar = outlined(CYL_GEO, 0.095, barH, 0.095, GOLD_MAT, 0.03);
        bar.position.set(dir * bx, 0.24 + barH * 0.5, 0.25);
        dg.add(bar);
      }
      for (const ry of [0.32, 2.0, 4.22]) {
        const rail = boxed(1.18, 0.14, 0.12, BRASS_MAT, 0.03);
        rail.position.set(dir * 0.64, ry, 0.25);
        dg.add(rail);
      }

      // Gleaming 3D brass ring knocker + lion-rosette backplate (rattles during telegraph!).
      const knockerPlate = outlined(DISC_GEO, 0.44, 0.34, 0.44, GOLD_MAT, 0.05);
      knockerPlate.rotation.x = Math.PI * 0.5;
      knockerPlate.position.set(dir * 0.72, 2.75, 0.27);
      const knockerPivot = new THREE.Group();
      knockerPivot.position.set(dir * 0.72, 2.66, 0.34);
      const knockerRing = outlined(RING_GEO, 0.46, 0.46, 0.46, GOLD_MAT, 0.05);
      knockerRing.position.y = -0.2;
      knockerPivot.add(knockerRing);
      state.gateKnockers.push(knockerPivot);
      dg.add(knockerPlate, knockerPivot);

      // Crimson-and-gold jaw bar + 6 sharp interlocking 3D warning crusher teeth along the center seam!
      const jaw = boxed(0.18, 5.42, 0.48, CRIMSON_MAT, 0.04);
      jaw.position.set(dir * 1.3, 2.76, 0.03);
      dg.add(jaw);
      const toothOffset = dir === 1 ? 0.52 : 0.92;
      for (let i = 0; i < 6; i++) {
        const ty = toothOffset + i * 0.82;
        if (ty > 5.38) continue;
        const collar = boxed(0.12, 0.26, 0.32, GOLD_MAT, 0.03);
        collar.position.set(dir * 1.36, ty, 0.06);
        const tooth = outlined(PYRAMID_GEO, 0.32, 0.38, 0.26, i % 2 === 0 ? CRIMSON_MAT : GOLD_MAT, 0.04);
        tooth.position.set(dir * 1.54, ty, 0.06);
        tooth.rotation.z = dir === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
        dg.add(collar, tooth);
      }

      return dg;
    };
    state.gateLeftDoor = makeDoor(1);
    state.gateLeftDoor.position.set(-1.36, 0.05, 0);
    state.gateRightDoor = makeDoor(-1);
    state.gateRightDoor.position.set(1.36, 0.05, 0);
    archGroup.add(state.gateLeftDoor, state.gateRightDoor);

    // Permanent subtle floor caution strip + pulsing crimson telegraph glow
    const baseThreshold = new THREE.Mesh(BOX_GEO, AMBER_MAT);
    baseThreshold.scale.set(2.9, 0.06, 1.4);
    baseThreshold.position.set(0, 0.02, 0);
    archGroup.add(baseThreshold);

    state.gateWarnGlow = new THREE.Mesh(PLANE_GEO, ownBasic(0xff3b30, 0.0));
    ctx.ownMaterial(state.gateWarnGlow.material as THREE.Material);
    state.gateWarnGlow.rotation.x = -Math.PI * 0.5;
    state.gateWarnGlow.scale.set(2.9, 1.5, 1);
    state.gateWarnGlow.position.set(0, 0.07, 0);
    archGroup.add(state.gateWarnGlow);

    // Jammed visual wedge
    state.gateJamProp = new THREE.Mesh(BOX_GEO, TEAL_GLOW);
    state.gateJamProp.scale.set(0.68, 0.68, 0.68);
    state.gateJamProp.position.set(0, h * 0.68, 0.18);
    state.gateJamProp.visible = false;
    archGroup.add(state.gateJamProp);

    ctx.root.add(archGroup);
    return state;
}
export function updateGates(
  state: GatesState,
  run: AudacityRun,
  sim: Sim,
  t: number,
  reducedMotion: boolean,
): void {
    // 2) Pearly Gates animation (keep crimson warning jaws visibly peeking when open!)
    const gate = run.gates;
    if (state.denial) {
      state.denial.visible = gate.state === 'closed';
      state.denial.scale.y = 0.95 * (reducedMotion ? 1 : Math.min(1, (sim.now - gate.stateAt) / 140));
    }
    const shudder = !reducedMotion && gate.state === 'telegraph' ? Math.sin(t * 42) * 0.08 * gate.telegraphProgress : 0;
    const openOffset = gate.doorOpen * 1.18;
    const openRecessZ = -0.46 * gate.doorOpen;
    if (state.gateLeftDoor) {
      state.gateLeftDoor.position.x = -1.36 - openOffset + shudder;
      state.gateLeftDoor.position.z = openRecessZ;
    }
    if (state.gateRightDoor) {
      state.gateRightDoor.position.x = 1.36 + openOffset - shudder;
      state.gateRightDoor.position.z = openRecessZ;
    }
    for (let i = 0; i < state.gateKnockers.length; i++) {
      state.gateKnockers[i].rotation.x =
        !reducedMotion && gate.state === 'telegraph' ? Math.abs(Math.sin(t * 36 + i)) * 0.55 : 0;
    }
    if (state.gateWarnGlow) {
      const mat = state.gateWarnGlow.material as THREE.MeshBasicMaterial;
      mat.opacity =
        gate.state === 'telegraph' ? 0.3 + 0.48 * (0.5 + 0.5 * Math.sin(t * 24)) : gate.state === 'closed' ? 0.65 : 0;
    }
    if (state.gateJamProp) {
      state.gateJamProp.visible = gate.state === 'jammed';
      state.gateJamProp.rotation.y = t * 2.4;
    }
}
