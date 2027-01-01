import type * as THREE from 'three';

/** Cosmetic colours only: none of these values are allowed to reach the simulation. */
export interface GaryPalette {
  shirt: number;
  shirtDark: number;
  sleeve: number;
  shorts: number;
  pack: number;
  strap: number;
  roll: number;
  boot: number;
  sole: number;
  sock: number;
  sockStripe: number;
  lace: number;
}

export interface GarySkinExtras {
  update(t: number, speed: number, reducedMotion: boolean): void;
}

export interface AccessoryRig {
  torso: THREE.Group;
  pack: THREE.Group;
  head: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  hat: THREE.Object3D;
}

export interface SkinRecipe {
  palette: GaryPalette;
  makeHat: () => THREE.Group;
  makeEmblem: () => THREE.Group;
  /** Optional overrides — default implementations handle palette-tinted boots, bedrolls, and mugs automatically! */
  makeBoot?: (palette: GaryPalette) => THREE.Object3D;
  makePackRoll?: (palette: GaryPalette) => THREE.Object3D;
  mugColors?: readonly [body: number, rim: number, drink: number];
  fillMug?: (mug: THREE.Group, palette: GaryPalette) => void;
  addAccessories?: (rig: AccessoryRig, palette: GaryPalette) => GarySkinExtras | undefined;
}
