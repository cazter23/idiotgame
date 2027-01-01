import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import type { Sim } from '../../sim/sim';
import { AUDACITY } from '../../sim/config';
import { toLen, toX, toY } from '../coords';
import { BOX_GEO, RING_GEO, THIN_RING_GEO } from '../mountain-kit';
import { archive } from './archive';
import {
  BRASS_DARK,
  BRASS_MAT,
  CABINET_HOUSING,
  CABINET_MAT,
  CRIMSON_MAT,
  CYL_GEO,
  DESK_WOOD,
  DISC_GEO,
  GOLD_MAT,
  PAPER_MAT,
  PEARL_MAT,
  TEAL_GLOW,
  TEAL_RING,
  boxed,
  outlined,
  type AudacityBuildContext,
} from './view-kit';

export interface SpireState {
  pedalMeshes: THREE.Group[];
  bumperGroups: THREE.Group[];
  drawerGroups: THREE.Group[];
}

export function buildArchiveSpire(ctx: AudacityBuildContext): SpireState {
  const state: SpireState = { pedalMeshes: [], bumperGroups: [], drawerGroups: [] };
    archive(ctx.studio());

    // Diagonal brass wall brackets beneath the 2 fire-escape step ledges so they never float
    for (const [lx, ly] of [
      [3990, 4960],
      [5690, 4210],
    ] as const) {
      for (const side of [-1.45, 1.45]) {
        const strut = new THREE.Mesh(BOX_GEO, BRASS_DARK);
        strut.scale.set(0.16, 1.35, 0.24);
        strut.position.set(toX(lx) + side, toY(ly) - 0.72, -0.58);
        strut.rotation.z = side > 0 ? 0.36 : -0.36;
        ctx.root.add(strut);
      }
    }

    // 3 Brass Pressure Pedals + visible brass pipes up to each Soul-Tube diverter
    const tubeDiverters = [
      { x: 3960, y: 5025 },
      { x: 4742, y: 4665 },
      { x: 5660, y: 4285 },
    ];
    for (let i = 0; i < audacity.spirePedals.length; i++) {
      const p = audacity.spirePedals[i];
      const pg = new THREE.Group();
      pg.position.set(toX(p.x), toY(p.y), 0.15);
      const base = boxed(1.65, 0.25, 0.9, BRASS_DARK, 0.05);
      base.position.y = 0.12;
      const plate = boxed(1.35, 0.28, 0.72, TEAL_GLOW, 0.06);
      plate.position.y = 0.36;
      pg.add(base, plate);
      state.pedalMeshes.push(plate);
      ctx.root.add(pg);

      const div = tubeDiverters[i];
      if (div) {
        const x1 = toX(p.x);
        const y1 = toY(p.y) + 0.2;
        const x2 = toX(div.x);
        const y2 = toY(div.y);
        const horiz = new THREE.Mesh(CYL_GEO, BRASS_MAT);
        horiz.scale.set(0.2, Math.abs(x2 - x1), 0.2);
        horiz.rotation.z = Math.PI * 0.5;
        horiz.position.set((x1 + x2) * 0.5, y1, -0.62);
        const vert = new THREE.Mesh(CYL_GEO, BRASS_MAT);
        vert.scale.set(0.2, Math.abs(y2 - y1), 0.2);
        vert.position.set(x2, (y1 + y2) * 0.5, -0.62);
        ctx.root.add(horiz, vert);
      }
    }

    // 3 Pinball Stamp Bumpers mounted on brass pinball backplates with ink rims
    for (const b of audacity.spireBumpers) {
      const bg = new THREE.Group();
      bg.position.set(toX(b.x), toY(b.y), -0.05);
      const backplate = outlined(DISC_GEO, toLen(b.radius * 2.35), 0.9, toLen(b.radius * 2.35), BRASS_DARK, 0.08);
      backplate.rotation.x = Math.PI * 0.5;
      backplate.position.z = -0.3;
      const mountRod = new THREE.Mesh(CYL_GEO, BRASS_DARK);
      mountRod.rotation.x = Math.PI * 0.5;
      mountRod.scale.set(0.28, 3.6, 0.28);
      mountRod.position.z = -2.1;
      const disc = outlined(DISC_GEO, toLen(b.radius * 2), 1.6, toLen(b.radius * 2), CRIMSON_MAT, 0.08);
      disc.rotation.x = Math.PI * 0.5;
      const rim = new THREE.Mesh(RING_GEO, TEAL_RING);
      rim.scale.setScalar(toLen(b.radius * 2.1));
      rim.position.z = 0.14;
      const seal = outlined(THIN_RING_GEO, 1.1, 1.1, 0.28, GOLD_MAT, 0.03);
      seal.position.z = 0.16;
      for (const side of [-1, 1]) {
        const chevron = boxed(0.44, 0.13, 0.07, PEARL_MAT, 0.02);
        chevron.rotation.z = -side * 0.66;
        chevron.position.set(side * 0.16, 0.04, 0.22);
        bg.add(chevron);
      }
      bg.add(backplate, mountRod, disc, rim, seal);
      state.bumperGroups.push(bg);
      ctx.root.add(bg);
    }

    // 2 Sliding Filing Drawers seated cleanly inside framed slate-and-brass cabinet housings (z = -0.36)
    for (const d of audacity.spireDrawers) {
      const housing = boxed(toLen(d.width) + 0.55, toLen(d.height) + 1.1, 1.0, CABINET_HOUSING, 0.07);
      housing.position.set(toX(d.x) - d.dir * 0.35, toY(d.y) + 0.05, -0.95);
      ctx.root.add(housing);

      const dg = new THREE.Group();
      dg.position.set(toX(d.x), toY(d.y), -0.36);
      const box = boxed(toLen(d.width), toLen(d.height), 0.78, CABINET_MAT, 0.06);
      const handle = boxed(0.22, 0.28, 0.42, BRASS_MAT, 0.04);
      handle.position.set(d.dir * toLen(d.width * 0.52), 0, 0.22);
      const folders = boxed(toLen(d.width * 0.76), 0.32, 0.55, PAPER_MAT, 0.04);
      folders.position.y = toLen(d.height * 0.54);
      const slot = boxed(0.83, 0.39, 0.09, BRASS_MAT, 0.035);
      slot.position.z = 0.45;
      const ticket = boxed(0.64, 0.2, 0.04, PAPER_MAT, 0.01);
      ticket.position.z = 0.51;
      for (let i = 0; i < 4; i++) {
        const file = boxed(0.36, 0.45, 0.16, i % 2 ? GOLD_MAT : DESK_WOOD, 0.03);
        file.position.set(i * 0.37 - 0.55, 0.49 + Math.sin(i) * 0.06, 0.21);
        file.rotation.z = i * 0.1 - 0.2;
        dg.add(file);
      }
      dg.add(box, handle, folders, slot, ticket);
      state.drawerGroups.push(dg);
      ctx.root.add(dg);
    }

    // 3 Golden Hook Rings anchored cleanly by vertical brass ceiling drop-rods
    for (const ring of audacity.spireHookRings) {
      const rx = toX(ring.x);
      const ry = toY(ring.y);
      const rod = new THREE.Mesh(CYL_GEO, BRASS_MAT);
      rod.scale.set(0.14, 2.2, 0.14);
      rod.position.set(rx, ry + 1.45, -0.15);
      const collar = boxed(0.45, 0.22, 0.45, BRASS_DARK, 0.04);
      collar.position.set(rx, ry + 2.52, -0.15);
      const rg = outlined(RING_GEO, 0.88, 0.88, 0.88, TEAL_GLOW, 0.06);
      rg.position.set(rx, ry, 0);
      ctx.root.add(rod, collar, rg);
    }
  return state;
}

export function updateArchiveSpire(state: SpireState, run: AudacityRun, sim: Sim): void {
    // 4) Archive Spire Pedals, Bumpers, Drawers
    for (let i = 0; i < state.pedalMeshes.length; i++) {
      state.pedalMeshes[i].position.y = 0.36 - run.pedals[i].depressed * 0.16;
    }
    for (let i = 0; i < state.bumperGroups.length; i++) {
      const age = (sim.now - run.bumpers[i].lastHitAt) * 0.001;
      const bounce = age >= 0 && age < 0.28 ? 1 + Math.sin((age / 0.28) * Math.PI) * 0.32 : 1;
      state.bumperGroups[i].scale.setScalar(bounce);
    }
    for (let i = 0; i < state.drawerGroups.length; i++) {
      const d = run.drawers[i];
      const extPx = d.extension * AUDACITY.spireDrawerReach;
      state.drawerGroups[i].position.x = toX(d.def.x + d.def.dir * extPx);
    }
}
