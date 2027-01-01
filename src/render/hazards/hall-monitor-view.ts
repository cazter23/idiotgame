import * as THREE from 'three';
import type { WingedHallMonitor } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

const TUNIC_GEO = new THREE.CylinderGeometry(0.36, 0.56, 1.06, 12);
const COLLAR_GEO = new THREE.TorusGeometry(0.34, 0.08, 8, 16);
const HEAD_GEO = new THREE.SphereGeometry(0.4, 14, 12);
const CAP_GEO = new THREE.CylinderGeometry(0.38, 0.42, 0.2, 12);
const VISOR_GEO = new THREE.BoxGeometry(0.68, 0.1, 0.44);
const BROW_GEO = new THREE.BoxGeometry(0.18, 0.055, 0.08);
const HALO_GEO = new THREE.TorusGeometry(0.38, 0.065, 8, 22);
const FEATHER_GEO = new THREE.BoxGeometry(0.56, 0.22, 0.08);
const ROPE_BATON_GEO = new THREE.CylinderGeometry(0.06, 0.06, 0.96, 8);
const TIP_GEO = new THREE.SphereGeometry(0.11, 8, 6);
const BADGE_GEO = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8);
const EYE_GEO = new THREE.SphereGeometry(0.065, 8, 6);
const STASIS_GEO = new THREE.SphereGeometry(0.95, 14, 12);
const PADDLE_GEO = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 8);
const WHISTLE_RING_GEO = new THREE.TorusGeometry(0.42, 0.055, 6, 20);
const STAR_GEO = new THREE.OctahedronGeometry(0.11, 0);

function makeFeatheredWing(): THREE.Group {
  const wg = new THREE.Group();
  const top = part(FEATHER_GEO, 0xfffdf6, { outline: 0.015, castShadow: false });
  top.position.set(0, 0.08, 0);
  const bot = part(FEATHER_GEO, 0xf2ede0, { outline: 0.014, castShadow: false });
  bot.scale.set(0.76, 0.82, 0.92);
  bot.position.set(-0.08, -0.1, 0);
  bot.rotation.z = 0.24;
  wg.add(top, bot);
  return wg;
}

/**
 * 3D view for Winged Hall Monitor (Heaven HR Celestial Bouncer):
 * - Collared celestial tunic with crimson Hall Monitor sash & golden HR star badge
 * - Grumpy cherub head with emerald HR visor cap, furrowed brows, and crookedly spinning halo
 * - Layered feathered wings and brass-tipped velvet-rope eviction baton
 */
export const HALL_MONITOR_VIEW: HazardView<WingedHallMonitor> = {
  follow(mon) {
    const root = new THREE.Group();

    // Sculpted collared celestial bouncer tunic + gold collar + diagonal crimson sash + brass badge.
    const robe = part(TUNIC_GEO, 0xfaf6eb, { outline: 0.022, castShadow: true });
    robe.position.y = -0.18;
    root.add(robe);

    const collar = part(COLLAR_GEO, 0xf2c952, { outline: 0.014, castShadow: false });
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.3;
    root.add(collar);

    const sash = part(VISOR_GEO, 0xc82b3f, { outline: 0.014, castShadow: false });
    sash.scale.set(1.3, 1.35, 1.38);
    sash.position.set(0.04, -0.1, 0.02);
    sash.rotation.z = 0.48;
    root.add(sash);

    const badge = part(BADGE_GEO, 0xffd24a, { outline: 0.012, emissive: 0x6b4506, castShadow: false });
    badge.rotation.z = Math.PI / 2;
    badge.position.set(0.42, 0.04, 0.16);
    root.add(badge);

    // Head with sculpted emerald HR visor cap, furrowed brows, eyes, and halo.
    const head = new THREE.Group();
    head.position.set(0, 0.56, 0.02);
    const skull = part(HEAD_GEO, 0xffdfb8, { outline: 0.02, castShadow: true });
    head.add(skull);

    const cap = part(CAP_GEO, 0x26a869, { outline: 0.016, castShadow: false });
    cap.position.set(-0.02, 0.28, 0);
    head.add(cap);

    const visor = part(VISOR_GEO, 0x1e8f58, { outline: 0.015, emissive: 0x0c3822, castShadow: false });
    visor.position.set(0.24, 0.17, 0);
    visor.rotation.z = -0.14;
    head.add(visor);

    for (const ez of [-0.14, 0.14]) {
      const eye = part(EYE_GEO, 0x1b1d2b, { outline: false, castShadow: false });
      eye.position.set(0.35, 0.03, ez);
      const brow = part(BROW_GEO, 0x5c3a22, { outline: false, castShadow: false });
      brow.position.set(0.35, 0.12, ez);
      brow.rotation.z = -0.22;
      head.add(eye, brow);
    }

    const halo = part(HALO_GEO, 0xffe052, { outline: 0.016, emissive: 0xb87a10, castShadow: false });
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.58, 0);
    head.add(halo);
    root.add(head);

    // Layered fluttering feathered wings.
    const wingL = makeFeatheredWing();
    wingL.position.set(-0.36, 0.14, -0.42);
    const wingR = makeFeatheredWing();
    wingR.position.set(-0.36, 0.14, 0.42);
    root.add(wingL, wingR);

    // Brass-tipped velvet-rope eviction baton + crimson octagonal STOP paddle!
    const batonGroup = new THREE.Group();
    batonGroup.position.set(0.46, -0.08, 0.24);
    const baton = part(ROPE_BATON_GEO, 0xd62839, { outline: 0.015, castShadow: false });
    baton.position.y = 0.28;
    const tip = part(TIP_GEO, 0xf7cf4c, { outline: 0.012, castShadow: false });
    tip.position.y = 0.78;
    const paddle = part(PADDLE_GEO, 0xd62839, { outline: 0.018, emissive: 0x5c0c14, castShadow: false });
    paddle.rotation.x = Math.PI * 0.5;
    paddle.position.set(0, 0.96, 0.02);
    const paddleRim = part(HALO_GEO, 0xfff8e6, { outline: false, castShadow: false });
    paddleRim.scale.setScalar(0.76);
    paddleRim.position.set(0, 0.96, 0.05);
    batonGroup.add(baton, tip, paddle, paddleRim);
    batonGroup.rotation.z = -0.65;
    root.add(batonGroup);

    // Expanding crimson-gold whistle sound-wave rings pulsing out during the 1.36 s windup telegraph.
    const whistleRingMatA = new THREE.MeshBasicMaterial({
      color: 0xffdf59,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const whistleRingMatB = new THREE.MeshBasicMaterial({
      color: 0xff4554,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const whistleRingA = new THREE.Mesh(WHISTLE_RING_GEO, whistleRingMatA);
    whistleRingA.position.set(0.56, 0.44, 0.24);
    whistleRingA.visible = false;
    const whistleRingB = new THREE.Mesh(WHISTLE_RING_GEO, whistleRingMatB);
    whistleRingB.position.set(0.56, 0.44, 0.24);
    whistleRingB.visible = false;
    root.add(whistleRingA, whistleRingB);

    // Orbiting dizzy gold stars shown when bonked or pillar-stunned.
    const dizzyStars = new THREE.Group();
    dizzyStars.position.set(0, 1.15, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = part(STAR_GEO, 0xffe45c, { outline: 0.012, emissive: 0x996608, castShadow: false });
      star.position.set(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
      dizzyStars.add(star);
    }
    dizzyStars.visible = false;
    root.add(dizzyStars);

    // Chrono stasis shell.
    const stasisMat = new THREE.MeshBasicMaterial({
      color: 0x62ecff,
      transparent: true,
      opacity: 0,
      wireframe: true,
      depthWrite: false,
    });
    const stasis = new THREE.Mesh(STASIS_GEO, stasisMat);
    stasis.visible = false;
    root.add(stasis);

    return {
      object: root,
      update(_sim, _dt, t) {
        root.position.set(toX(mon.x), toY(mon.y), 0);
        const targetYaw = mon.facing >= 0 ? 0 : Math.PI;
        root.rotation.y += (targetYaw - root.rotation.y) * 0.24;

        const dazed = mon.state === 'dazed';
        const whistling = mon.state === 'whistle';
        const punting = mon.state === 'punt';

        const flapRate = mon.frozen ? 0 : whistling ? 28 : dazed ? 8 : 16;
        const flap = Math.sin(t * flapRate) * (whistling ? 0.58 : 0.38);
        wingL.rotation.x = 0.35 + flap;
        wingR.rotation.x = -0.35 - flap;

        if (dazed) {
          halo.rotation.z = t * 9;
          halo.rotation.x = Math.PI / 2 + 0.42 * Math.sin(t * 6);
          head.rotation.z = Math.sin(t * 8) * 0.22;
        } else {
          halo.rotation.z = 0;
          halo.rotation.x = Math.PI / 2;
          head.rotation.z = whistling ? -0.14 + Math.sin(t * 36) * 0.08 : 0;
        }

        batonGroup.rotation.z = punting ? -1.92 : whistling ? 0.58 + Math.sin(t * 28) * 0.24 : -0.65;
        root.scale.setScalar(whistling ? 1 + 0.11 * mon.whistleProgress : punting ? 1.08 : 1);

        whistleRingA.visible = whistling;
        whistleRingB.visible = whistling;
        if (whistling) {
          const pA = (t * 2.4) % 1;
          const pB = (t * 2.4 + 0.5) % 1;
          whistleRingA.scale.setScalar(0.55 + pA * 1.9);
          whistleRingMatA.opacity = (1 - pA) * 0.85;
          whistleRingB.scale.setScalar(0.55 + pB * 1.9);
          whistleRingMatB.opacity = (1 - pB) * 0.82;
        }

        dizzyStars.visible = dazed;
        if (dazed) dizzyStars.rotation.y = t * 7.5;

        stasis.visible = mon.frozen;
        stasisMat.opacity = mon.frozen ? 0.55 + 0.16 * Math.sin(t * 6) : 0;
      },
      dispose() {
        whistleRingMatA.dispose();
        whistleRingMatB.dispose();
        stasisMat.dispose();
      },
    };
  },
};
