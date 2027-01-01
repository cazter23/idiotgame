import * as THREE from 'three';
import type { StarlightDome } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { part } from '../materials';
import type { HazardView } from './view';

const SHELL_GEO = new THREE.SphereGeometry(1, 24, 18);
const RING_GEO = new THREE.TorusGeometry(1, 0.025, 8, 36);
const MOTES_GEO = new THREE.DodecahedronGeometry(0.14, 0);
const MEMO_GEO = new THREE.BoxGeometry(0.28, 0.36, 0.04);

/**
 * 3D view for Zero-G Starlight Dome (Heaven HR Weightlessness Dept.):
 * - Iridescent translucent starry sphere spanning celestial sky-chasms
 * - Twin counter-rotating golden astrolabe rings framing the low-gravity boundary
 * - Slowly drifting floating marble pebbles and golden HR memo sheets inside!
 */
export const STARLIGHT_DOME_VIEW: HazardView<StarlightDome> = {
  follow(dome) {
    const root = new THREE.Group();
    const wx = toX(dome.x);
    const wy = toY(dome.y);
    const r = toLen(dome.radius);
    root.position.set(wx, wy, -0.3);

    const shellMat = new THREE.MeshBasicMaterial({
      color: 0x8be4ff,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(SHELL_GEO, shellMat);
    shell.scale.setScalar(r);
    shell.renderOrder = 3;
    root.add(shell);

    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const ringOuter = new THREE.Mesh(RING_GEO, rimMat);
    ringOuter.scale.setScalar(r);
    ringOuter.renderOrder = 4;
    root.add(ringOuter);

    const ringInnerMat = new THREE.MeshBasicMaterial({
      color: 0xa8f2ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const ringInner = new THREE.Mesh(RING_GEO, ringInnerMat);
    ringInner.scale.setScalar(r * 0.92);
    ringInner.rotation.y = 0.55;
    ringInner.renderOrder = 4;
    root.add(ringInner);

    // Floating marble pebbles & drifting golden HR memos orbiting slowly inside the dome.
    const floaters: { mesh: THREE.Object3D; angle: number; dist: number; speed: number; z: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const isMemo = i % 2 === 0;
      const m = part(isMemo ? MEMO_GEO : MOTES_GEO, isMemo ? 0xfff4c2 : 0xe9eef8, {
        outline: 0.012,
        emissive: isMemo ? 0x3b2e0c : 0x1e2b40,
        castShadow: false,
      });
      const angle = (i / 8) * Math.PI * 2;
      const dist = r * (0.34 + (i % 3) * 0.2);
      const z = ((i % 3) - 1) * 0.55;
      m.position.set(Math.cos(angle) * dist, Math.sin(angle) * dist, z);
      root.add(m);
      floaters.push({ mesh: m, angle, dist, speed: 0.25 + (i % 4) * 0.1, z });
    }

    return {
      object: root,
      update(_sim, _dt, t) {
        const pulse = dome.garyInside ? 0.22 + 0.06 * Math.sin(t * 7) : 0.13 + 0.02 * Math.sin(t * 2.5);
        shellMat.opacity = pulse;
        ringOuter.rotation.z = t * 0.22;
        ringInner.rotation.z = -t * 0.34;
        ringInner.rotation.x = 0.28 * Math.sin(t * 0.6);

        for (const f of floaters) {
          const a = f.angle + t * f.speed;
          f.mesh.position.set(Math.cos(a) * f.dist, Math.sin(a) * f.dist * 0.85, f.z);
          f.mesh.rotation.z = t * f.speed * 1.4;
          f.mesh.rotation.y = t * f.speed * 0.9;
        }
      },
      dispose() {
        shellMat.dispose();
        rimMat.dispose();
        ringInnerMat.dispose();
      },
    };
  },
};
