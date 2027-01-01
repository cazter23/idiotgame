import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import { toLen, toX, toY } from '../coords';
import { BOX_GEO, PLANE_GEO, RING_GEO, SPHERE_GEO } from '../mountain-kit';
import {
  BRASS_MAT,
  DEBRIS_MATS,
  GOLD_MAT,
  MARBLE_LIGHT,
  NAVY_TRIM,
  PAPER_MAT,
  TEAL_GLOW,
  TEAL_RING,
  boxed,
  outlined,
  type AudacityBuildContext,
} from './view-kit';

const POOL = 72;

function makeReqDeskFascia(): { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null } {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const c2d = canvas?.getContext('2d') ?? null;
  if (!canvas || !c2d) return { mat: new THREE.MeshBasicMaterial({ color: 0x263454 }), tex: null };
  canvas.width = 256;
  canvas.height = 128;
  c2d.fillStyle = '#263454';
  c2d.fillRect(0, 0, 256, 128);
  c2d.strokeStyle = '#ce9048';
  c2d.lineWidth = 8;
  c2d.strokeRect(8, 8, 240, 112);
  c2d.fillStyle = '#ffe69e';
  c2d.font = '900 30px system-ui, sans-serif';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText('REQUISITION', 128, 46);
  c2d.fillStyle = '#52fff0';
  c2d.font = '800 24px system-ui, sans-serif';
  c2d.fillText('LOADOUT [E]', 128, 86);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshBasicMaterial({ map: tex }), tex };
}

export interface PropsState {
  deskRings: THREE.Mesh[];
  debrisMeshes: THREE.Mesh[];
}

export function buildRequisitionDesks(ctx: AudacityBuildContext): THREE.Mesh[] {
  const state: PropsState = { deskRings: [], debrisMeshes: [] };
    const { mat: fasciaMat, tex: fasciaTex } = makeReqDeskFascia();
    ctx.ownMaterial(fasciaMat);
    if (fasciaTex) ctx.ownTexture(fasciaTex);

    for (const desk of audacity.requisitionDesks) {
      const dg = new THREE.Group();
      dg.position.set(toX(desk.x), toY(desk.y), -0.65);

      const plinth = boxed(2.58, 0.22, 1.24, NAVY_TRIM, 0.06);
      plinth.position.y = 0.11;
      const counter = boxed(2.36, 1.28, 1.08, MARBLE_LIGHT, 0.08);
      counter.position.y = 0.82;
      const fascia = new THREE.Mesh(PLANE_GEO, fasciaMat);
      fascia.scale.set(1.96, 0.96, 1);
      fascia.position.set(0, 0.82, 0.56);
      const top = boxed(2.68, 0.22, 1.28, BRASS_MAT, 0.06);
      top.position.y = 1.54;
      for (const side of [-1.06, 1.06]) {
        const post = boxed(0.14, 0.78, 0.14, BRASS_MAT, 0.04);
        post.position.set(side, 1.98, -0.18);
        const cap = outlined(SPHERE_GEO, 0.24, 0.24, 0.24, GOLD_MAT, 0.04);
        cap.position.set(side, 2.42, -0.18);
        dg.add(post, cap);
      }
      const holo = outlined(SPHERE_GEO, 0.68, 0.68, 0.68, TEAL_GLOW, 0.06);
      holo.position.y = 2.34;
      const ring = new THREE.Mesh(RING_GEO, TEAL_RING);
      ring.scale.setScalar(1.32);
      ring.position.y = 2.34;
      state.deskRings.push(ring);
      dg.add(plinth, counter, fascia, top, holo, ring);
      ctx.root.add(dg);
    }
  return state.deskRings;
}

export function buildDebrisPool(ctx: AudacityBuildContext): THREE.Mesh[] {
  const state: PropsState = { deskRings: [], debrisMeshes: [] };
    for (let i = 0; i < POOL; i++) {
      const m = new THREE.Mesh(BOX_GEO, PAPER_MAT);
      m.visible = false;
      state.debrisMeshes.push(m);
      ctx.root.add(m);
    }
  return state.debrisMeshes;
}

export function updateDesks(state: PropsState, run: AudacityRun, t: number): void {
    // 8) Requisition Desk range rings
    const activeDesk = run.deskInRange;
    for (let i = 0; i < state.deskRings.length; i++) {
      const isNear = activeDesk?.index === i;
      state.deskRings[i].rotation.z = t * (isNear ? 3.8 : 1.1);
      state.deskRings[i].scale.setScalar(isNear ? 1.55 + Math.sin(t * 9) * 0.16 : 1.15);
    }
}

export function updateDebris(state: PropsState, run: AudacityRun): void {
    // 9) Pooled debris
    for (let i = 0; i < POOL; i++) {
      const d = run.debris[i];
      const m = state.debrisMeshes[i];
      if (!d.active) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.material = DEBRIS_MATS[d.kind];
      m.position.set(toX(d.x), toY(d.y), 0.35);
      m.rotation.set(d.angle * 0.5, d.angle * 0.7, -d.angle);
      const fade = Math.max(0.15, 1 - d.age / d.life);
      const sz = toLen(d.size) * fade;
      m.scale.set(
        d.kind === 'paper' ? sz * 1.6 : sz,
        d.kind === 'paper' ? sz * 1.1 : sz,
        d.kind === 'paper' ? 0.04 : sz,
      );
    }
}
