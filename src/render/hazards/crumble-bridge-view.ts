import * as THREE from 'three';
import { BRIDGE } from '../../sim/config';
import type { CrumbleBridge } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for crumbling basalt bridge slabs and end piers.
const SLAB_GEO = new THREE.BoxGeometry(1, 1, 1.9);
const CRACK_GEO = new THREE.BoxGeometry(0.08, 1.05, 1.94);
const PIER_GEO = new THREE.BoxGeometry(0.56, 3.2, 2.08);
const PIER_CAP_GEO = new THREE.BoxGeometry(0.72, 0.24, 2.18);

const SLAB_COUNT = 5;

/**
 * Crumbling Basalt Bridge: 5 fractured basalt slabs spanning a molten pit, trembling with glowing
 * magma cracks when stepped on, dropping apart on collapse, and re-assembling cleanly on rebuild.
 */
export const CRUMBLE_BRIDGE_VIEW: HazardView<CrumbleBridge> = {
  follow(bridge) {
    const root = new THREE.Group();
    const x1 = toX(bridge.def.x1);
    const x2 = toX(bridge.def.x2);
    const span = x2 - x1;
    const deckY = toY(bridge.def.y + BRIDGE.deckThickness * 0.5);
    const deckH = toLen(BRIDGE.deckThickness);

    // Deep anchored stone abutment piers descending cleanly into both pit rims.
    for (const px of [x1 - 0.18, x2 + 0.18]) {
      const pier = part(PIER_GEO, 0x3b343d, { outline: 0.018, castShadow: true });
      pier.position.set(px, deckY - 1.48, 0);
      const cap = part(PIER_CAP_GEO, 0x564c56, { outline: 0.014, castShadow: false });
      cap.position.set(px, deckY - 0.02, 0);
      root.add(pier, cap);
    }

    const slabW = span / SLAB_COUNT;
    const slabs: { group: THREE.Group; baseX: number; baseY: number; crack: THREE.Mesh }[] = [];
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.25 });

    for (let i = 0; i < SLAB_COUNT; i++) {
      const g = new THREE.Group();
      const baseX = x1 + slabW * (i + 0.5);
      const stone = part(SLAB_GEO, i % 2 ? 0x524952 : 0x433b44, { outline: 0.018, castShadow: true });
      stone.scale.set(slabW * 0.94, deckH, 1);
      g.add(stone);

      const crack = new THREE.Mesh(CRACK_GEO, crackMat);
      crack.scale.set(1, deckH, 1);
      crack.rotation.z = (i % 2 ? 1 : -1) * 0.12;
      g.add(crack);

      g.position.set(baseX, deckY, 0);
      root.add(g);
      slabs.push({ group: g, baseX, baseY: deckY, crack });
    }

    return {
      object: root,
      update(sim, _dt, t) {
        const now = sim.now;
        if (bridge.state === 'intact') {
          crackMat.opacity = 0.22;
          for (let i = 0; i < slabs.length; i++) {
            const s = slabs[i];
            s.group.visible = true;
            s.group.position.set(s.baseX, s.baseY, 0);
            s.group.rotation.set(0, 0, 0);
            s.group.scale.setScalar(1);
          }
        } else if (bridge.state === 'shaking') {
          const p = bridge.shakeProgress;
          crackMat.opacity = 0.45 + 0.55 * p * (0.6 + 0.4 * Math.sin(t * 28));
          for (let i = 0; i < slabs.length; i++) {
            const s = slabs[i];
            const jitterX = Math.sin(t * 58 + i * 2.1) * 0.045 * (0.3 + p);
            const jitterY = Math.cos(t * 47 + i * 1.7) * 0.055 * (0.3 + p) - p * 0.08;
            s.group.visible = true;
            s.group.position.set(s.baseX + jitterX, s.baseY + jitterY, 0);
            s.group.rotation.set(0, 0, Math.sin(t * 36 + i) * 0.08 * p);
            s.group.scale.setScalar(1);
          }
        } else {
          // Collapsed: drop slabs into the magma pit for the first 0.5s, then fade back in near rebuild.
          const elapsed = now - bridge.stateAt;
          const rebuildMs = Math.max(1500, bridge.def.rebuildMs ?? BRIDGE.rebuildMs);
          if (elapsed < 550) {
            const u = elapsed / 550;
            crackMat.opacity = Math.max(0, 0.8 * (1 - u));
            for (let i = 0; i < slabs.length; i++) {
              const s = slabs[i];
              s.group.visible = true;
              const drop = u * u * (2.6 + (i % 3) * 0.5);
              s.group.position.set(s.baseX, s.baseY - drop, 0);
              s.group.rotation.set(u * 0.6 * (i % 2 ? 1 : -1), 0, u * 1.1 * (i - 2));
              s.group.scale.setScalar(Math.max(0.05, 1 - u * 0.7));
            }
          } else if (elapsed > rebuildMs - 140) {
            const u = Math.min(1, (elapsed - (rebuildMs - 140)) / 140);
            crackMat.opacity = 0.25 * u;
            for (let i = 0; i < slabs.length; i++) {
              const s = slabs[i];
              s.group.visible = true;
              s.group.position.set(s.baseX, s.baseY - (1 - u) * 0.28, 0);
              s.group.rotation.set(0, 0, 0);
              s.group.scale.setScalar(0.55 + 0.45 * u);
            }
          } else {
            for (const s of slabs) s.group.visible = false;
          }
        }
      },
      dispose() {
        crackMat.dispose();
      },
    };
  },
};
