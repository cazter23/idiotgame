import * as THREE from 'three';
import type { SunPendulum } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { buildTempleArch } from '../grounding';
import { part } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries for the Giant Swinging Sun-Dial Pendulum.
const HUB_GEO = new THREE.CylinderGeometry(0.46, 0.54, 0.55, 10);
const HUB_CAP_GEO = new THREE.SphereGeometry(0.24, 10, 8);
const ARM_GEO = new THREE.BoxGeometry(0.22, 1, 0.26);
const BAND_GEO = new THREE.BoxGeometry(0.3, 0.14, 0.34);
const DISC_GEO = new THREE.CylinderGeometry(1, 1, 0.62, 20);
const INNER_DISC_GEO = new THREE.CylinderGeometry(0.72, 0.72, 0.68, 16);
const RAY_GEO = new THREE.ConeGeometry(0.2, 0.42, 4);
const STASIS_RING_GEO = new THREE.TorusGeometry(1.12, 0.065, 8, 28);
const ARROW_SHAFT_GEO = new THREE.CylinderGeometry(0.06, 0.06, 1, 8);
const ARROW_HEAD_GEO = new THREE.ConeGeometry(0.18, 0.38, 8);

const RAY_COUNT = 8;

/**
 * 3D view for Giant Swinging Sun-Dial Pendulum:
 * - Carved bronze-and-sandstone overhead temple pivot hub
 * - Swinging stone-and-bronze arm carrying a gleaming golden Sun-Dial disc
 * - Cyan-gold Chrono stasis ring when frozen into a safe mid-air stepping bridge
 * - Bright Kinetic Bank arrow on the bob when Gust/Sky Boulder banks whip force while frozen
 */
export const SUN_PENDULUM_VIEW: HazardView<SunPendulum> = {
  build(pendulum, sim, scene) {
    // Grounded sandstone temple portal archway supporting the suspended overhead pivot hub.
    const arch = buildTempleArch(sim, pendulum.def.pivotX, pendulum.def.pivotY, 2.75, -1.14);
    scene.decor.add(arch);
  },
  follow(pendulum) {
    const root = new THREE.Group();
    const pivotX = toX(pendulum.def.pivotX);
    const pivotY = toY(pendulum.def.pivotY);
    const armLen = toLen(pendulum.armLength);
    const bobR = toLen(pendulum.bobRadius);

    root.position.set(pivotX, pivotY, 0);

    // Overhead temple arch pivot housing.
    const hub = part(HUB_GEO, 0x9b6636, { outline: 0.02, castShadow: true });
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 0, -0.18);
    root.add(hub);

    const hubCap = part(HUB_CAP_GEO, 0xf2bf42, { outline: 0.015, emissive: 0x422a06, castShadow: false });
    hubCap.position.set(0, 0, 0.16);
    root.add(hubCap);

    // Swinging arm group rotated around pivot Z.
    const swing = new THREE.Group();
    const arm = part(ARM_GEO, 0x7b563a, { outline: 0.016, castShadow: true });
    arm.scale.set(1, armLen, 1);
    arm.position.set(0, -armLen * 0.5, -0.08);
    swing.add(arm);

    for (const frac of [0.28, 0.58]) {
      const band = part(BAND_GEO, 0xd8a038, { outline: 0.012, castShadow: false });
      band.position.set(0, -armLen * frac, -0.08);
      swing.add(band);
    }

    // Golden Sun-Dial bob at the tip of the arm.
    const bobGroup = new THREE.Group();
    bobGroup.position.set(0, -armLen, 0);

    const disc = part(DISC_GEO, 0xf0ba3c, { outline: 0.024, emissive: 0x3b2406, castShadow: true });
    disc.rotation.x = Math.PI / 2;
    disc.scale.set(bobR, 1, bobR);
    bobGroup.add(disc);

    const innerFace = part(INNER_DISC_GEO, 0xb8762e, { outline: 0.014, castShadow: false });
    innerFace.rotation.x = Math.PI / 2;
    innerFace.scale.set(bobR, 1, bobR);
    bobGroup.add(innerFace);
    // A sleepy sun face swings with the weight, independently of the spinning rays.
    for (const side of [-1, 1]) {
      const eye = part(HUB_CAP_GEO, 0x301a32, { castShadow: false });
      eye.scale.set(0.8 * bobR, 0.28 * bobR, 0.32);
      eye.position.set(side * bobR * 0.3, 0.12 * bobR, 0.35);
      eye.rotation.z = side * 0.22;
      bobGroup.add(eye);
    }
    const mouth = part(HUB_CAP_GEO, 0x351f39, { castShadow: false });
    mouth.position.set(0, -0.22 * bobR, 0.35);
    mouth.scale.set(0.49 * bobR, 0.68 * bobR, 0.31);
    bobGroup.add(mouth);

    const sunRays = new THREE.Group();
    for (let i = 0; i < RAY_COUNT; i++) {
      const a = (i / RAY_COUNT) * Math.PI * 2;
      const ray = part(RAY_GEO, 0xffd252, { outline: 0.014, emissive: 0x4a2f08, castShadow: false });
      ray.position.set(Math.cos(a) * (bobR + 0.14), Math.sin(a) * (bobR + 0.14), 0);
      ray.rotation.z = a - Math.PI / 2;
      sunRays.add(ray);
    }
    bobGroup.add(sunRays);

    // Chrono stasis ring around the frozen sun-disc.
    const stasisMat = new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const stasisRing = new THREE.Mesh(STASIS_RING_GEO, stasisMat);
    stasisRing.scale.setScalar(bobR);
    stasisRing.position.z = 0.28;
    stasisRing.visible = false;
    bobGroup.add(stasisRing);

    // Kinetic Bank arrow (visible when Gust/Sky Boulder banked whip force onto the frozen pendulum).
    const bankMat = new THREE.MeshBasicMaterial({
      color: 0xffd94a,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const bankArrow = new THREE.Group();
    bankArrow.position.z = 0.42;
    const arrowShaft = new THREE.Mesh(ARROW_SHAFT_GEO, bankMat);
    const arrowHead = new THREE.Mesh(ARROW_HEAD_GEO, bankMat);
    bankArrow.add(arrowShaft, arrowHead);
    bankArrow.visible = false;
    bobGroup.add(bankArrow);

    swing.add(bobGroup);
    root.add(swing);

    return {
      object: root,
      update(sim, _dt, t) {
        // Sim angle > 0 swings right (+X); in Three.js +Y is up, so rotating +angle around Z swings -Y tip to +X!
        swing.rotation.z = pendulum.angle;
        const stalled = !pendulum.frozen && sim.now < pendulum.stalledUntil;
        if (!pendulum.frozen && !stalled) {
          sunRays.rotation.z = t * 0.9;
        }

        if (pendulum.frozen || stalled) {
          stasisRing.visible = true;
          stasisMat.color.setHex(pendulum.frozen ? 0x62ecff : 0xffd058);
          stasisMat.opacity = 0.62 + 0.25 * Math.sin(t * 7);
          stasisRing.rotation.z = -t * 1.1;
        } else {
          stasisRing.visible = false;
        }

        if (pendulum.frozen && pendulum.bankHits > 0) {
          bankArrow.visible = true;
          const heat = Math.min(1, pendulum.bankHits / 3);
          const len = 0.9 + heat * 1.5;
          arrowShaft.scale.set(1 + heat * 0.3, len, 1 + heat * 0.3);
          arrowShaft.position.y = len * 0.5;
          arrowHead.position.y = len + 0.16;
          // Point roughly along the banked tangent direction (+X or -X, tilted slightly upward).
          bankArrow.rotation.z = -pendulum.angle + (pendulum.bankDir > 0 ? -Math.PI * 0.38 : Math.PI * 0.38);
          bankMat.color.setHex(pendulum.bankHits >= 2 ? 0xff7034 : 0xffd94a);
        } else {
          bankArrow.visible = false;
        }
      },
      dispose() {
        stasisMat.dispose();
        bankMat.dispose();
      },
    };
  },
};
