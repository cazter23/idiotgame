import * as THREE from 'three';
import type { WingedHallMonitor } from '../../sim/hazards';
import { toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

const BODY_GEO = new THREE.SphereGeometry(0.54, 14, 12);
const HEAD_GEO = new THREE.SphereGeometry(0.42, 14, 12);
const VISOR_GEO = new THREE.BoxGeometry(0.68, 0.11, 0.42);
const HALO_GEO = new THREE.TorusGeometry(0.38, 0.065, 8, 22);
const WING_GEO = new THREE.BoxGeometry(0.58, 0.34, 0.08);
const ROPE_BATON_GEO = new THREE.CylinderGeometry(0.06, 0.06, 0.95, 8);
const EYE_GEO = new THREE.SphereGeometry(0.065, 8, 6);
const STASIS_GEO = new THREE.SphereGeometry(0.95, 14, 12);

/**
 * 3D view for Winged Hall Monitor (Heaven HR Celestial Bouncer):
 * - Plump cartoon cherub-bouncer with emerald/gold HR visor, fluttering wings, velvet-rope baton, and floating halo
 * - Flaps furiously when gusted, puffs up glowing golden when blowing its whistle, and spins its halo crookedly when dazed!
 */
export const HALL_MONITOR_VIEW: HazardView<WingedHallMonitor> = {
  follow(mon) {
    const root = new THREE.Group();

    const robe = part(BODY_GEO, 0xfaf7ef, { outline: 0.02, castShadow: true });
    robe.scale.set(0.95, 1.08, 0.9);
    robe.position.y = -0.15;
    root.add(robe);

    const sash = part(VISOR_GEO, 0xc82b3f, { outline: 0.012, castShadow: false });
    sash.scale.set(1.25, 1.1, 1.45);
    sash.position.set(0, -0.08, 0.02);
    sash.rotation.z = 0.42;
    root.add(sash);

    const head = new THREE.Group();
    head.position.set(0, 0.52, 0.04);
    const skull = part(HEAD_GEO, 0xffdfb8, { outline: 0.018, castShadow: true });
    head.add(skull);

    // Classic grumpy green-and-gold HR visor.
    const visor = part(VISOR_GEO, 0x26a869, { outline: 0.014, emissive: 0x0c3822, castShadow: false });
    visor.position.set(0.18, 0.14, 0.14);
    visor.rotation.z = -0.12;
    head.add(visor);

    for (const ez of [-0.14, 0.14]) {
      const eye = part(EYE_GEO, 0x1b1d2b, { outline: false, castShadow: false });
      eye.position.set(0.36, 0.04, ez);
      head.add(eye);
    }

    // Floating golden halo (spins crookedly when bonked dizzy!).
    const halo = part(HALO_GEO, 0xffe052, { outline: 0.014, emissive: 0xb87a10, castShadow: false });
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.54, 0);
    head.add(halo);
    root.add(head);

    // Fluttering feathered wings.
    const wingL = part(WING_GEO, 0xfffdf6, { outline: 0.015, castShadow: false });
    wingL.position.set(-0.34, 0.16, -0.44);
    const wingR = part(WING_GEO, 0xfffdf6, { outline: 0.015, castShadow: false });
    wingR.position.set(-0.34, 0.16, 0.44);
    root.add(wingL, wingR);

    // Velvet-rope eviction baton swung during whistle/punt.
    const baton = part(ROPE_BATON_GEO, 0xd62839, { outline: 0.014, castShadow: false });
    baton.position.set(0.56, -0.05, 0.24);
    baton.rotation.z = -0.65;
    root.add(baton);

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
      update(_alpha, t) {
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

        baton.rotation.z = punting ? -1.75 : whistling ? 0.45 + Math.sin(t * 24) * 0.2 : -0.65;
        root.scale.setScalar(whistling ? 1 + 0.08 * mon.whistleProgress : 1);

        stasis.visible = mon.frozen;
        stasisMat.opacity = mon.frozen ? 0.55 + 0.16 * Math.sin(t * 6) : 0;
      },
      dispose() {
        stasisMat.dispose();
      },
    };
  },
};
