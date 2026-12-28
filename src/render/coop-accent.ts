import * as THREE from 'three';
import type { PlayerSlot } from '../sim/coop';

/** Shared committee halo colors: P1 Gold, P2 Sky-Blue; Auditor's Shift Crimson. */
export const COOP_GOLD = 0xffd447;
export const COOP_SKY = 0x5cc8ff;
export const AUDITOR_CRIMSON = 0xff4d4d;

export const COOP_RING_GEO = new THREE.RingGeometry(0.78, 1, 36);
export const COOP_TORUS_GEO = new THREE.TorusGeometry(1.06, 0.035, 6, 36);

export function coopAccentHex(actor: PlayerSlot | undefined, auditorActor?: PlayerSlot | null): number {
  if (auditorActor !== undefined && auditorActor !== null) {
    return actor === auditorActor ? AUDITOR_CRIMSON : COOP_GOLD;
  }
  return actor === 2 ? COOP_SKY : COOP_GOLD;
}

export function makeCoopMaterial(actor?: PlayerSlot): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: coopAccentHex(actor),
    transparent: true,
    opacity: 0.68,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
