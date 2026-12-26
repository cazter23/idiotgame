import * as THREE from 'three';
import { BRIDGE } from '../../sim/config';
import type { CrumbleBridge } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for crumbling bridge slabs and end piers.
const SLAB_GEO = new THREE.BoxGeometry(1, 1, 1.9);
const SNOW_CAP_GEO = new THREE.BoxGeometry(1, 0.24, 1.96);
const STRINGER_GEO = new THREE.BoxGeometry(1, 0.22, 0.2);
const SPLINTER_GEO = new THREE.BoxGeometry(0.45, 0.14, 0.34);
const CRACK_GEO = new THREE.BoxGeometry(0.08, 1.05, 1.94);
const PIER_GEO = new THREE.BoxGeometry(0.56, 3.2, 2.08);
const PIER_CAP_GEO = new THREE.BoxGeometry(0.72, 0.24, 2.18);

const SLAB_COUNT = 5;

/**
 * Crumbling bridge spanning a LavaPit or crevasse.
 * Basalt variant uses fractured stone slabs with glowing magma cracks (Mt. Sizzle).
 * Alpine variant uses weathered snow-dusted timber planks, steel stringers, pale-cyan ice cracks,
 * and omits any end pier hovering over open air when the bridge terminates mid-chasm.
 */
export const CRUMBLE_BRIDGE_VIEW: HazardView<CrumbleBridge> = {
  follow(bridge) {
    const root = new THREE.Group();
    const alpine = bridge.def.style === 'alpine';
    const x1 = toX(bridge.def.x1);
    const x2 = toX(bridge.def.x2);
    const span = x2 - x1;
    const deckY = toY(bridge.def.y + BRIDGE.deckThickness * 0.5);
    const deckH = toLen(BRIDGE.deckThickness);

    // Build abutment piers; terrain grounding check runs once on first update so mid-gap ends never dangle.
    const leftPier = new THREE.Group();
    const rightPier = new THREE.Group();
    const pierColor = alpine ? 0x3b4e63 : 0x3b343d;
    const capColor = alpine ? 0x6b8aa3 : 0x564c56;
    for (const [grp, px] of [[leftPier, x1 - 0.18], [rightPier, x2 + 0.18]] as const) {
      const pier = part(PIER_GEO, pierColor, { outline: 0.018, castShadow: true });
      pier.position.set(px, deckY - 1.48, 0);
      const cap = part(PIER_CAP_GEO, capColor, { outline: 0.014, castShadow: false });
      cap.position.set(px, deckY - 0.02, 0);
      grp.add(pier, cap);
      root.add(grp);
    }

    // Alpine snapped end splinters & dangling cable stubs (shown only when rightPier is hidden).
    const brokenEnd = new THREE.Group();
    if (alpine) {
      for (const [i, z] of [-0.62, -0.18, 0.25, 0.64].entries()) {
        const sp = part(SPLINTER_GEO, i % 2 ? 0x8f5532 : 0xb87643, { outline: 0.012, castShadow: false });
        sp.position.set(x2 + 0.12 + (i % 2) * 0.08, deckY - 0.02 + (i % 3 - 1) * 0.06, z);
        sp.rotation.set(0, (i - 1.5) * 0.08, -0.18 - (i % 3) * 0.14);
        brokenEnd.add(sp);
      }
      for (const z of [-0.88, 0.88]) {
        const stub = part(SPLINTER_GEO, 0x26374b, { outline: 0.01, castShadow: false });
        stub.scale.set(0.95, 0.65, 0.35);
        stub.position.set(x2 + 0.18, deckY - 0.24, z);
        stub.rotation.z = -1.18;
        brokenEnd.add(stub);
      }
      brokenEnd.visible = false;
      root.add(brokenEnd);
    }

    const slabW = span / SLAB_COUNT;
    const slabs: { group: THREE.Group; baseX: number; baseY: number; crack: THREE.Mesh }[] = [];
    const crackMat = new THREE.MeshBasicMaterial({
      color: alpine ? 0xbef2ff : 0xff7b24,
      transparent: true,
      opacity: alpine ? 0.38 : 0.25,
    });

    for (let i = 0; i < SLAB_COUNT; i++) {
      const g = new THREE.Group();
      const baseX = x1 + slabW * (i + 0.5);
      const plankColor = alpine
        ? (i % 3 === 0 ? 0x8a5230 : i % 3 === 1 ? 0xa3663a : 0x7a4829)
        : (i % 2 ? 0x524952 : 0x433b44);
      const deck = part(SLAB_GEO, plankColor, { outline: 0.018, castShadow: true });
      deck.scale.set(slabW * (alpine ? 0.92 : 0.94), deckH, 1);
      g.add(deck);

      if (alpine) {
        const snowCap = part(SNOW_CAP_GEO, i % 2 ? 0xf2fbff : 0xdcf2ff, { outline: 0.01, castShadow: false });
        snowCap.scale.set(slabW * 0.91, 0.62, 0.99);
        snowCap.position.y = deckH * 0.44;
        g.add(snowCap);
        for (const z of [-0.92, 0.92]) {
          const beam = part(STRINGER_GEO, 0x2c4057, { outline: 0.01, castShadow: false });
          beam.scale.set(slabW * 0.98, 0.72, 1);
          beam.position.set(0, -deckH * 0.38, z);
          g.add(beam);
        }
      }

      const crack = new THREE.Mesh(CRACK_GEO, crackMat);
      crack.scale.set(1, deckH, 1);
      crack.rotation.z = (i % 2 ? 1 : -1) * (alpine ? 0.16 : 0.12);
      g.add(crack);

      g.position.set(baseX, deckY, 0);
      root.add(g);
      slabs.push({ group: g, baseX, baseY: deckY, crack });
    }

    let checkedPiers = false;

    return {
      object: root,
      update(sim, _dt, t) {
        if (!checkedPiers) {
          checkedPiers = true;
          const leftGround = sim.terrain.heightAt(bridge.def.x1 - 16);
          const rightGround = sim.terrain.heightAt(bridge.def.x2 + 16);
          const hasLeftLip = Math.abs(leftGround - bridge.def.y) < 110;
          const hasRightLip = Math.abs(rightGround - bridge.def.y) < 110;
          leftPier.visible = hasLeftLip;
          rightPier.visible = hasRightLip;
          if (alpine) brokenEnd.visible = !hasRightLip;
        }
        const now = sim.now;
        if (bridge.state === 'intact') {
          crackMat.opacity = alpine ? 0.35 : 0.22;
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
