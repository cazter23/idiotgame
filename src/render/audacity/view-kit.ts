import * as THREE from 'three';
import type { AudacityDebrisKind } from '../../sim/audacity';
import { BOX_GEO, basicMat as basic, celMat as toon } from '../mountain-kit';
import type { Studio } from './studio';

export const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
export const SPHERE_GEO = new THREE.SphereGeometry(0.5, 12, 10);
export const ARC_GEO = new THREE.TorusGeometry(0.5, 0.055, 6, 16, Math.PI * 0.72);
export const DISC_GEO = new THREE.CylinderGeometry(0.5, 0.5, 0.16, 18);
export const PYRAMID_GEO = new THREE.ConeGeometry(0.56, 1, 4);

// Mt. Audacity Signal Palette:
// - Burnished Brass + Glowing Teal = interactive poke-able mechanisms (hinges, pedals, bumpers, breaker, desks)
// - Crimson Ink + Amber Klaxon = danger zones (VOID target, void rims, gate warning, gravity alarm)
// - Open-Air Marble & Translucent Skylight = architectural framing that lets the real sky & clouds breathe behind!
export const BRASS_MAT = toon(0xd9a438, { emissive: 0x4f3204, emissiveIntensity: 0.28 });
export const BRASS_DARK = toon(0x7c551a);
export const TEAL_GLOW = toon(0x2cdbc8, { emissive: 0x0e7368, emissiveIntensity: 0.5 });
export const TEAL_RING = basic(0x52fff0, 0.88);
export const PEARL_MAT = toon(0xfff9ee, { emissive: 0x524b3a, emissiveIntensity: 0.15 });
export const GOLD_MAT = toon(0xffcf48, { emissive: 0x6e4a05, emissiveIntensity: 0.25 });
export const MARBLE_LIGHT = toon(0xf1eadb);
export const OFFICE_MULLION = toon(0x7b92ab);

export const DESK_WOOD = toon(0xc28a52);
export const COOLER_WATER = basic(0x5ed2ff, 0.88);
export const CABINET_MAT = toon(0x6d8094);
export const CABINET_HOUSING = toon(0x4a5969);
export const COPIER_MAT = toon(0xeef2f6);
export const INK_MAT = basic(0x1a1c28);
export const CRIMSON_MAT = toon(0xd92e2e, { emissive: 0x6b0b0b, emissiveIntensity: 0.35 });
export const AMBER_MAT = toon(0xffa424, { emissive: 0x7c3e00, emissiveIntensity: 0.4 });
export const CLOUD_MAT = toon(0xffffff, { emissive: 0x7c9ec2, emissiveIntensity: 0.14 });
export const PAPER_MAT = basic(0xfffaf0);
export const FROST_MAT = basic(0x7af2ff, 0.52);
export const VELVET_RED = toon(0xb82238);
export const NAVY_TRIM = toon(0x263454);
export const BELT_SLATE = toon(0x2f3b54);
export const BELT_GLASS = basic(0xb8e6ff, 0.28);
export const INK_BACK_MAT = new THREE.MeshBasicMaterial({ color: 0x1a1c28, side: THREE.BackSide });

export function boxed(w: number, h: number, d: number, mat: THREE.Material, outline = 0.08): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(BOX_GEO, mat);
  mesh.scale.set(w, h, d);
  const ink = new THREE.Mesh(BOX_GEO, INK_BACK_MAT);
  ink.scale.set(w + outline, h + outline, d + outline);
  g.add(mesh, ink);
  return g;
}

/** Positive-scale BackSide ink-outlined mesh helper (preserves winding order on every primitive). */
export function outlined(
  geo: THREE.BufferGeometry,
  sx: number,
  sy: number,
  sz: number,
  mat: THREE.Material,
  pad = 0.08,
): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(sx, sy, sz);
  const ink = new THREE.Mesh(geo, INK_BACK_MAT);
  ink.scale.set(sx + pad, sy + pad, sz + pad);
  g.add(mesh, ink);
  return g;
}

export const DEBRIS_MATS: Record<AudacityDebrisKind, THREE.Material> = {
  paper: PAPER_MAT,
  pearl: PEARL_MAT,
  brass: GOLD_MAT,
  ink: CRIMSON_MAT,
  sunspark: basic(0xffe46b, 0.95),
  cloud: basic(0xffffff, 0.85),
  spark: TEAL_RING,
};

export { BOX_GEO };

export interface AudacityBuildContext {
  root: THREE.Group;
  studio: (root?: THREE.Group) => Studio;
  ownMaterial: (mat: THREE.Material) => void;
  ownTexture: (tex: THREE.Texture) => void;
}
