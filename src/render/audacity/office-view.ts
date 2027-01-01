import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import type { Sim } from '../../sim/sim';
import { toLen, toX, toY } from '../coords';
import { BOX_GEO, RING_GEO, THIN_RING_GEO, createBasicMat as ownBasic } from '../mountain-kit';
import { buildOffice, furnish, officeMotion } from './office';
import {
  BRASS_DARK,
  BRASS_MAT,
  CABINET_MAT,
  COOLER_WATER,
  COPIER_MAT,
  CRIMSON_MAT,
  CYL_GEO,
  DESK_WOOD,
  DISC_GEO,
  FROST_MAT,
  GOLD_MAT,
  OFFICE_MULLION,
  SPHERE_GEO,
  TEAL_GLOW,
  boxed,
  outlined,
  type AudacityBuildContext,
} from './view-kit';

export interface OfficeState {
  animateOffice?: ReturnType<typeof officeMotion>;
  klaxonLights: THREE.Mesh[];
  klaxonRings: THREE.Mesh[];
  furnitureGroups: { group: THREE.Group; frost: THREE.Mesh; shadow: THREE.Mesh }[];
  breakerLever?: THREE.Group;
  breakerGlow?: THREE.Mesh;
}

export function buildGravityOffice(ctx: AudacityBuildContext, run: AudacityRun): OfficeState {
  const state: OfficeState = { klaxonLights: [], klaxonRings: [], furnitureGroups: [] };
    const o = audacity.officeSpan;
    const w = toLen(o.x2 - o.x1);
    const cx = toX((o.x1 + o.x2) * 0.5);
    const ceilY = toY(3610);

    const studio = ctx.studio();
    buildOffice(studio);
    state.animateOffice = officeMotion(studio);

    // Slim slate-blue window mullions & gilded top cornice letting clouds/horizon shine through
    const cornice = new THREE.Mesh(BOX_GEO, OFFICE_MULLION);
    cornice.scale.set(w + 0.6, 0.5, 0.75);
    cornice.position.set(cx, ceilY, -2.55);
    const goldRail = new THREE.Mesh(BOX_GEO, BRASS_MAT);
    goldRail.scale.set(w + 0.6, 0.14, 0.82);
    goldRail.position.set(cx, ceilY - 0.28, -2.52);
    ctx.root.add(cornice, goldRail);

    // Caged industrial-brass Gravity Klaxon strobe fixtures bolted cleanly to the ceiling beam
    for (const [kx, ky] of [
      [7050, 3675],
      [7900, 3675],
      [9005, 3632],
      [9640, 3648],
    ] as const) {
      const wx = toX(kx);
      const wy = toY(ky);
      const mountH = Math.max(0.4, ceilY - wy - 0.35);
      const stem = new THREE.Mesh(CYL_GEO, BRASS_DARK);
      stem.scale.set(0.24, mountH, 0.24);
      stem.position.set(wx, wy + 0.35 + mountH * 0.5, -1.85);
      const hood = boxed(1.1, 0.26, 0.85, BRASS_DARK, 0.05);
      hood.position.set(wx, wy + 0.32, -1.85);
      const kMat = ownBasic(0x40c8ff, 0.94);
      ctx.ownMaterial(kMat);
      const dome = new THREE.Mesh(SPHERE_GEO, kMat);
      dome.scale.set(0.74, 0.72, 0.74);
      dome.position.set(wx, wy - 0.06, -1.85);
      const cage = outlined(THIN_RING_GEO, 0.94, 0.94, 0.94, BRASS_MAT, 0.04);
      cage.position.set(wx, wy - 0.06, -1.85);
      const pulseMat = ownBasic(0x40c8ff, 0.45);
      ctx.ownMaterial(pulseMat);
      const pulseRing = new THREE.Mesh(THIN_RING_GEO, pulseMat);
      pulseRing.scale.setScalar(1.35);
      pulseRing.position.set(wx, wy - 0.06, -1.8);
      state.klaxonLights.push(dome);
      state.klaxonRings.push(pulseRing);
      ctx.root.add(stem, hood, dome, cage, pulseRing);
    }

    // 4 Ceiling Sprinkler Rings anchored cleanly by vertical ceiling pipes + brass sprinkler heads
    for (const ring of audacity.sprinklerRings) {
      const rx = toX(ring.x);
      const ry = toY(ring.y);
      const pipeH = Math.max(0.8, ceilY - ry - 0.35);
      const pipe = new THREE.Mesh(CYL_GEO, OFFICE_MULLION);
      pipe.scale.set(0.14, pipeH, 0.14);
      pipe.position.set(rx, ry + 0.38 + pipeH * 0.5, -0.15);
      const nozzle = boxed(0.46, 0.22, 0.46, BRASS_MAT, 0.04);
      nozzle.position.set(rx, ry + 0.42, -0.15);
      const m = outlined(RING_GEO, 0.82, 0.82, 0.82, TEAL_GLOW, 0.06);
      m.position.set(rx, ry, 0);
      ctx.root.add(pipe, nozzle, m);
    }

    // Gravity Breaker Box on brass pedestal at x = 8965 (clear of furniture!)
    const bb = audacity.breakerBox;
    const bg = new THREE.Group();
    bg.position.set(toX(bb.x), toY(bb.deckY), -0.15);
    const stand = boxed(0.75, 1.5, 0.75, BRASS_DARK, 0.06);
    stand.position.y = 0.75;
    const panel = boxed(1.35, 1.55, 0.72, BRASS_MAT, 0.07);
    panel.position.y = 1.95;
    const glow = new THREE.Mesh(BOX_GEO, TEAL_GLOW);
    glow.scale.set(0.95, 0.35, 0.16);
    glow.position.set(0, 2.32, 0.35);
    state.breakerGlow = glow;
    const lever = new THREE.Group();
    lever.position.set(0, 1.75, 0.38);
    const rod = boxed(0.16, 0.82, 0.16, CRIMSON_MAT, 0.03);
    rod.position.y = 0.35;
    const knob = outlined(SPHERE_GEO, 0.32, 0.32, 0.32, GOLD_MAT, 0.04);
    knob.position.y = 0.76;
    lever.add(rod, knob);
    state.breakerLever = lever;
    bg.add(stand, panel, glow, lever);
    ctx.root.add(bg);

    // 12 dynamic office furniture meshes bound to Matter bodies (cleanly behind Gary at z = -0.62, human-scaled visuals)
    const contact = ownBasic(0x49314f, 0.22);
    ctx.ownMaterial(contact);
    for (const f of run.furniture) {
      const fg = new THREE.Group();
      const visual = new THREE.Group();
      const fw = toLen(f.def.width);
      const fh = toLen(f.def.height);
      const visScale = 1.22;
      visual.scale.setScalar(visScale);
      visual.position.y = fh * (visScale - 1) * 0.5;
      if (f.def.kind === 'desk') {
        const top = boxed(fw, fh * 0.32, 0.9, DESK_WOOD, 0.06);
        top.position.y = fh * 0.34;
        for (const sx of [-fw * 0.38, fw * 0.38]) {
          const leg = boxed(0.18, fh * 0.72, 0.72, BRASS_DARK, 0.04);
          leg.position.set(sx, -fh * 0.14, 0);
          visual.add(leg);
        }
        visual.add(top);
      } else if (f.def.kind === 'cooler') {
        const base = boxed(fw, fh * 0.56, 0.75, COPIER_MAT, 0.07);
        base.position.y = -fh * 0.22;
        const jug = outlined(CYL_GEO, fw * 0.78, fh * 0.48, fw * 0.78, COOLER_WATER, 0.06);
        jug.position.y = fh * 0.28;
        visual.add(base, jug);
      } else if (f.def.kind === 'cabinet') {
        const body = boxed(fw, fh, 0.82, CABINET_MAT, 0.07);
        visual.add(body);
      } else {
        const body = boxed(fw, fh, 0.92, COPIER_MAT, 0.07);
        const lid = boxed(fw * 0.96, 0.16, 0.88, TEAL_GLOW, 0.04);
        lid.position.y = fh * 0.56;
        visual.add(body, lid);
      }
      visual.add(furnish(studio, f.def));
      fg.add(visual);
      const frost = new THREE.Mesh(BOX_GEO, FROST_MAT);
      frost.scale.set(fw * visScale + 0.24, fh * visScale + 0.24, 1.25);
      frost.position.y = visual.position.y;
      frost.visible = false;
      fg.add(frost);
      const shadow = new THREE.Mesh(DISC_GEO, contact);
      shadow.position.set(toX(f.def.x), toY(f.def.deckY) + 0.025, -0.6);
      state.furnitureGroups.push({ group: fg, frost, shadow });
      ctx.root.add(fg, shadow);
    }
  return state;
}

export function updateGravityOffice(
  state: OfficeState,
  run: AudacityRun,
  sim: Sim,
  t: number,
  ambient: number,
  reducedMotion: boolean,
): void {
    // 5) Gravity Office Klaxons, Breaker, 12 Furniture bodies
    const o = run.office;
    state.animateOffice?.(o, ambient, reducedMotion);
    for (let i = 0; i < state.klaxonLights.length; i++) {
      const mat = state.klaxonLights[i].material as THREE.MeshBasicMaterial;
      const ring = state.klaxonRings[i];
      const rMat = ring.material as THREE.MeshBasicMaterial;
      if (o.phase === 'warnOn') {
        const blink = reducedMotion || Math.sin(t * 26 + i) > 0;
        mat.color.setHex(blink ? 0xff2b22 : 0x551111);
        rMat.color.setHex(0xff2b22);
        rMat.opacity = blink ? 0.85 : 0.15;
        ring.scale.setScalar(1.3 + 0.45 * (0.5 + 0.5 * Math.sin(t * 26)));
      } else if (o.phase === 'warnOff') {
        const blink = reducedMotion || Math.sin(t * 20 + i) > 0;
        mat.color.setHex(blink ? 0xffb824 : 0x5c3e08);
        rMat.color.setHex(0xffb824);
        rMat.opacity = blink ? 0.78 : 0.15;
        ring.scale.setScalar(1.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 20)));
      } else if (o.phase === 'off') {
        mat.color.setHex(0x46f0ff);
        rMat.color.setHex(0x46f0ff);
        rMat.opacity = 0.65;
        ring.scale.setScalar(1.35 + 0.18 * Math.sin(t * 6 + i));
      } else {
        mat.color.setHex(0x5288a8);
        rMat.opacity = 0.08;
        ring.scale.setScalar(1.1);
      }
    }
    if (state.breakerLever) {
      const offTarget = o.phase === 'off' || o.phase === 'warnOn' ? -0.55 : 0.55;
      state.breakerLever.rotation.z += (offTarget - state.breakerLever.rotation.z) * 0.2;
    }
    if (state.breakerGlow) {
      state.breakerGlow.scale.x = sim.now < o.breakerFlashUntil ? 1.25 : 0.95;
    }
    for (let i = 0; i < state.furnitureGroups.length; i++) {
      const f = run.furniture[i];
      const entry = state.furnitureGroups[i];
      entry.group.position.set(toX(f.body.position.x), toY(f.body.position.y), -0.62);
      entry.group.rotation.z = -f.body.angle;
      entry.frost.visible = f.frozen;
      const falloff = THREE.MathUtils.clamp(1 - (f.def.deckY - f.body.position.y - f.def.height / 2) / 250, 0, 1);
      entry.shadow.position.x = entry.group.position.x;
      entry.shadow.scale.set(toLen(f.def.width + 18) * falloff, 0.09, 1.1 * falloff);
    }
}
