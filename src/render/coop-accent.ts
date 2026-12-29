import * as THREE from 'three';
import type { PlayerSlot } from '../sim/coop';

/** Shared committee halo colors: P1 Gold, P2 Sky-Blue; Auditor Crimson; Playable Gary Mint. */
export const COOP_GOLD = 0xffd447;
export const COOP_SKY = 0x5cc8ff;
export const AUDITOR_CRIMSON = 0xff4d4d;
export const FRIEND_MINT = 0x39d98a;

export const COOP_RING_GEO = new THREE.RingGeometry(0.78, 1, 36);
export const COOP_TORUS_GEO = new THREE.TorusGeometry(1.06, 0.035, 6, 36);

export function coopAccentHex(
  actor: PlayerSlot | undefined,
  auditorActor?: PlayerSlot | null,
  friendGuardianActor?: PlayerSlot | null,
): number {
  if (auditorActor !== undefined && auditorActor !== null) {
    return actor === auditorActor ? AUDITOR_CRIMSON : COOP_GOLD;
  }
  if (friendGuardianActor !== undefined && friendGuardianActor !== null) {
    return actor === friendGuardianActor ? COOP_GOLD : FRIEND_MINT;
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
