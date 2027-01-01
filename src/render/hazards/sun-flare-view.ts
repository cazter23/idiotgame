import * as THREE from 'three';
import type { NervousSunFlare } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import type { HazardView } from './view';

const SIGIL_RING_GEO = new THREE.RingGeometry(0.72, 1.0, 28);
const SIGIL_CORE_GEO = new THREE.CircleGeometry(0.7, 24);
const BEAM_CORE_GEO = new THREE.CylinderGeometry(0.55, 0.55, 1, 14, 1, true);
const BEAM_HALO_GEO = new THREE.CylinderGeometry(1.0, 1.0, 1, 14, 1, true);
const SHIELD_SPLASH_GEO = new THREE.TorusGeometry(0.92, 0.1, 8, 22);

/**
 * 3D view for Nervous Sun Flare (Act 4 — The Solar Threshold):
 * - Glowing golden floor sigil that intensifies during the >= 1.45 s telegraph
 * - Towering vertical golden-white solar flare column that physically clips to `flare.occludedY`
 *   when shielded by an Earth Pillar canopy (with a sparkling cyan-gold parasol splash ring!)
 * - Crystallizes into shimmering translucent cyan-gold glass when frozen by Chrono Bubble
 */
export const SUN_FLARE_VIEW: HazardView<NervousSunFlare> = {
  follow(flare) {
    const root = new THREE.Group();
    const wx = toX(flare.x);
    const floorY = toY(flare.groundY);
    const topY = toY(flare.topY);
    const halfW = toLen(flare.halfWidth);

    const sigilRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sigilRing = new THREE.Mesh(SIGIL_RING_GEO, sigilRingMat);
    sigilRing.rotation.x = -Math.PI / 2;
    sigilRing.position.set(wx, floorY + 0.04, 0);
    sigilRing.scale.set(halfW * 1.15, 0.95, 1);
    sigilRing.renderOrder = 4;
    root.add(sigilRing);

    const sigilCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff5b8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sigilCore = new THREE.Mesh(SIGIL_CORE_GEO, sigilCoreMat);
    sigilCore.rotation.x = -Math.PI / 2;
    sigilCore.position.set(wx, floorY + 0.035, 0);
    sigilCore.scale.set(halfW * 1.1, 0.9, 1);
    sigilCore.renderOrder = 3;
    root.add(sigilCore);

    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffce0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamCore = new THREE.Mesh(BEAM_CORE_GEO, beamCoreMat);
    beamCore.renderOrder = 5;
    root.add(beamCore);

    const beamHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffb830,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamHalo = new THREE.Mesh(BEAM_HALO_GEO, beamHaloMat);
    beamHalo.renderOrder = 4;
    root.add(beamHalo);

    const splashMat = new THREE.MeshBasicMaterial({
      color: 0x72f0ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const splashRing = new THREE.Mesh(SHIELD_SPLASH_GEO, splashMat);
    splashRing.rotation.x = Math.PI / 2;
    splashRing.renderOrder = 6;
    splashRing.visible = false;
    root.add(splashRing);

    return {
      object: root,
      update(_sim, _dt, t) {
        const botY = toY(flare.occludedY);
        const h = Math.max(0.2, topY - botY);
        const midY = (topY + botY) * 0.5;
        const active = flare.phase === 'active';
        const tele = flare.phase === 'telegraph';

        if (flare.frozen) {
          beamCoreMat.color.setHex(0x8ff4ff);
          beamHaloMat.color.setHex(0x5ee0ff);
        } else {
          beamCoreMat.color.setHex(0xfffce0);
          beamHaloMat.color.setHex(0xffb830);
        }

        // Floor sigil glow.
        sigilRing.visible = tele || active;
        sigilCore.visible = tele || active;
        if (tele) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 22);
          sigilRingMat.opacity = 0.35 + flare.intensity * 0.55;
          sigilCoreMat.opacity = 0.15 + flare.intensity * 0.4 + pulse * 0.12;
          const s = 1 - flare.intensity * 0.15;
          sigilRing.scale.set(halfW * 1.15 * s, 0.95 * s, 1);
        } else if (active) {
          sigilRingMat.opacity = flare.shieldedByEarth ? 0.25 : 0.88;
          sigilCoreMat.opacity = flare.shieldedByEarth ? 0.1 : 0.72;
          sigilRing.scale.set(halfW * 1.25, 1.0, 1);
        }

        // Vertical beam shaft (thin warning shimmer during telegraph, blazing pillar when active).
        beamCore.visible = tele || active;
        beamHalo.visible = tele || active;
        if (beamCore.visible) {
          const wobble = active ? 1 + 0.08 * Math.sin(t * 32) : 0.22 + flare.intensity * 0.16;
          beamCore.position.set(wx, midY, 0.05);
          beamHalo.position.set(wx, midY, 0.04);
          beamCore.scale.set(halfW * wobble, h, halfW * wobble);
          beamHalo.scale.set(halfW * 1.35 * wobble, h, halfW * 1.35 * wobble);
          beamCoreMat.opacity = active ? (flare.frozen ? 0.55 : 0.92 * flare.intensity) : 0.18 * flare.intensity;
          beamHaloMat.opacity = active ? (flare.frozen ? 0.32 : 0.48 * flare.intensity) : 0.12 * flare.intensity;
        }

        // Earth Pillar parasol shield splash at exact occlusion height!
        splashRing.visible = active && flare.shieldedByEarth;
        if (splashRing.visible) {
          splashRing.position.set(wx, botY + 0.14, 0.05);
          splashRing.scale.setScalar(halfW * (1.05 + 0.12 * Math.sin(t * 20)));
          splashMat.opacity = 0.85;
        }
      },
      dispose() {
        sigilRingMat.dispose();
        sigilCoreMat.dispose();
        beamCoreMat.dispose();
        beamHaloMat.dispose();
        splashMat.dispose();
      },
    };
  },
};
