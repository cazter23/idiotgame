import * as THREE from 'three';
import { DUST_DEVIL } from '../../sim/config';
import type { DustDevil } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { makeContactShadow, toonRamp } from '../materials';
import type { HazardView } from './view';

// Shared module-level geometries (zero per-instance GPU leaks).
const RING_GEO = new THREE.TorusGeometry(1, 0.14, 7, 20);
const PEBBLE_GEO = new THREE.DodecahedronGeometry(0.11, 0);
const MOTE_GEO = new THREE.OctahedronGeometry(0.09, 0);

const RING_COUNT = 6;
const PEBBLE_COUNT = 8;

/**
 * Swirling terracotta/ochre desert Dust Devil funnel with stacked tapered vortex rings
 * and orbiting sand pebbles; freezes rigid with shimmering time-dust motes inside Chrono Bubble.
 */
export const DUST_DEVIL_VIEW: HazardView<DustDevil> = {
  follow(devil) {
    const root = new THREE.Group();
    const baseR = toLen(devil.radius);
    const height = toLen(DUST_DEVIL.height);

    const ringMat = new THREE.MeshToonMaterial({
      color: 0xd99658,
      transparent: true,
      opacity: 0.78,
      gradientMap: toonRamp,
    });
    const pebbleMat = new THREE.MeshToonMaterial({
      color: 0xb0683c,
      gradientMap: toonRamp,
    });
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    const funnel = new THREE.Group();
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < RING_COUNT; i++) {
      const u = i / (RING_COUNT - 1);
      const mesh = new THREE.Mesh(RING_GEO, ringMat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = 0.25 + u * (height - 0.35);
      const rad = baseR * (0.42 + u * 0.92);
      mesh.scale.set(rad, rad, 1.15 - u * 0.25);
      funnel.add(mesh);
      rings.push(mesh);
    }

    const pebbles: THREE.Mesh[] = [];
    for (let i = 0; i < PEBBLE_COUNT; i++) {
      const p = new THREE.Mesh(PEBBLE_GEO, pebbleMat);
      p.castShadow = false;
      funnel.add(p);
      pebbles.push(p);
    }

    const freezeMotes: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(MOTE_GEO, moteMat);
      m.visible = false;
      funnel.add(m);
      freezeMotes.push(m);
    }

    const shadow = makeContactShadow(baseR * 0.95, baseR * 0.55);
    root.add(shadow, funnel);

    let spinClock = 0;
    const _normalCol = new THREE.Color(0xd99658);
    const _frozenCol = new THREE.Color(0x9ceeff);

    return {
      object: root,
      update(sim, dt, t) {
        const wx = toX(devil.x);
        const wy = toY(devil.y);
        funnel.position.set(wx, wy, 0);
        shadow.position.set(wx, wy + 0.025, 0);
        shadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(devil.x), 'ZYX');

        if (!devil.frozen) {
          spinClock += dt * (devil.capturedGary ? 2.1 : 1);
        }

        ringMat.color.copy(devil.frozen ? _frozenCol : _normalCol);
        ringMat.opacity = devil.frozen ? 0.62 : devil.capturedGary ? 0.9 : 0.78;

        for (let i = 0; i < RING_COUNT; i++) {
          const u = i / (RING_COUNT - 1);
          const swell = devil.capturedGary ? 1.24 : 1;
          const rad = baseR * (0.42 + u * 0.92) * swell;
          rings[i].scale.set(rad, rad, 1.15 - u * 0.25);
          const wobble = Math.sin(spinClock * 6.5 + i * 1.15) * 0.16 * (0.3 + u);
          rings[i].position.x = wobble;
          rings[i].rotation.z = spinClock * (4.2 + i * 0.6);
        }

        for (let i = 0; i < PEBBLE_COUNT; i++) {
          const u = ((i / PEBBLE_COUNT + spinClock * 0.35) % 1 + 1) % 1;
          const ang = spinClock * (5.2 + (i % 3)) + i * 1.7;
          const rad = baseR * (0.48 + u * 0.95);
          pebbles[i].position.set(Math.cos(ang) * rad, 0.25 + u * (height - 0.3), Math.sin(ang) * rad * 0.55);
          pebbles[i].rotation.set(ang, ang * 0.7, 0);
        }

        for (let i = 0; i < freezeMotes.length; i++) {
          const m = freezeMotes[i];
          m.visible = devil.frozen;
          if (!devil.frozen) continue;
          const ang = (i / freezeMotes.length) * Math.PI * 2 + t * 0.4;
          const u = (i + 0.5) / freezeMotes.length;
          m.position.set(Math.cos(ang) * baseR * 0.9, 0.35 + u * (height - 0.5), Math.sin(ang) * 0.5);
        }
      },
      dispose() {
        ringMat.dispose();
        pebbleMat.dispose();
        moteMat.dispose();
      },
    };
  },
};
