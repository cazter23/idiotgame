import type * as THREE from 'three';
import type { MarmotGag } from '../../sim/level';

export interface MarmotGagPose {
  hop: number;
  rotX: number;
  rotZ: number;
  headX: number;
  headY: number;
  leftX: number;
  rightX: number;
  leftZ: number;
  rightZ: number;
}

export interface MarmotGagAnimInput {
  readonly t: number;
  readonly x: number;
  readonly facing: 1 | -1;
  readonly near: boolean;
  readonly beanie: boolean;
  readonly prop?: THREE.Group;
}

/** Exhaustive marmot gag animation registry keyed by MarmotGag (mutates reusable `out` pose; zero allocations). */
export const MARMOT_GAG_ANIMATORS: Record<MarmotGag, (input: MarmotGagAnimInput, out: MarmotGagPose) => void> = {
  sketch({ t, x, facing, near }, out) {
    // Scribbles notes on his clipboard, then perks up and points at the sun when Gary passes.
    const p = t * (near ? 3.2 : 2.1) + x * 0.01;
    out.leftX = near ? -1.45 : -1.15;
    out.leftZ = -0.35;
    out.rightX = near ? -2.35 + Math.sin(p) * 0.16 : -1.25 + Math.sin(p * 3.4) * 0.18;
    out.rightZ = near ? 0.25 : -0.18 + Math.cos(p * 3.4) * 0.12;
    out.headX = near ? -0.34 + Math.sin(p) * 0.08 : 0.18 + Math.sin(p * 2) * 0.05;
    out.headY = near ? 0.28 * facing : Math.sin(p) * 0.12;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.025 : 0;
  },
  practiceHop({ t, x, near }, out) {
    // Enthusiastic little practice jumps with his leaf cap & twig pack.
    const p = t * (near ? 5.6 : 3.6) + x * 0.01;
    const jump = Math.max(0, Math.sin(p));
    out.hop = jump * jump * (near ? 0.2 : 0.11);
    out.rotX = -jump * 0.14;
    out.leftX = -1.3 - jump * 1.15;
    out.rightX = -1.3 - jump * 1.15;
    out.leftZ = -0.22 - jump * 0.25;
    out.rightZ = 0.22 + jump * 0.25;
    out.headX = -0.18 - jump * 0.16;
    out.headY = Math.sin(p * 0.5) * 0.18;
  },
  miniShrine({ t, x, facing, near }, out) {
    // Matching red beanie beside his tiny Gary shrine: joyful double-paw cheer.
    const p = t * (near ? 5.4 : 2.8) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.08 : 0.03);
    out.leftX = -2.45 + Math.sin(p) * 0.34;
    out.rightX = -2.45 + Math.sin(p + 0.35) * 0.34;
    out.leftZ = -0.36;
    out.rightZ = 0.36;
    out.headX = -0.16 + Math.sin(p) * 0.12;
    out.headY = Math.sin(p * 0.5) * 0.22 * facing;
  },
  honeyHeist({ t, x, near, prop }, out) {
    // Clutches the stolen honey jar while ducking nervously from the orbiting bee.
    const p = t * (near ? 4.8 : 3.1) + x * 0.01;
    out.leftX = -0.88;
    out.rightX = -0.88;
    out.leftZ = 0.34;
    out.rightZ = -0.34;
    out.headX = 0.16 + Math.sin(p * 1.6) * 0.12;
    out.headY = Math.cos(p) * 0.42;
    out.rotZ = Math.sin(p * 0.8) * 0.08;
    if (prop) {
      prop.rotation.y = p * 1.35;
      prop.position.y = 0.86 + Math.sin(p * 2.5) * 0.07;
    }
  },
  sled({ t, x, near }, out) {
    // Perched on a wooden toboggan at the Ice Luge crest, rocking eagerly forward!
    const p = t * (near ? 4.4 : 2.5) + x * 0.01;
    const rock = Math.sin(p);
    out.rotX = 0.16 + rock * (near ? 0.16 : 0.09);
    out.hop = 0.07 + Math.max(0, rock) * 0.03;
    out.leftX = -2.25 + rock * 0.28;
    out.rightX = -2.25 - rock * 0.2;
    out.leftZ = -0.32;
    out.rightZ = 0.32;
    out.headX = -0.24 - rock * 0.1;
    out.headY = Math.sin(p * 0.5) * 0.15;
  },
  staticSummit({ t, x, near }, out) {
    // Lightning-frizzy summit survivor shivering proudly while waving a bent mini-flag.
    const p = t * (near ? 4.8 : 3.0) + x * 0.01;
    const shiver = Math.sin(t * 36 + x) * (near ? 0.055 : 0.032);
    out.rotZ = shiver;
    out.leftX = -1.2 + Math.sin(p) * 0.18;
    out.leftZ = -0.18;
    out.rightX = -2.35 + Math.sin(p * 1.4) * 0.38;
    out.rightZ = 0.34 + Math.cos(p * 1.4) * 0.12;
    out.headX = -0.15 + Math.sin(p) * 0.08;
    out.headY = shiver * 1.4;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.045 : 0.015);
  },
  snowboard({ t, x, near }, out) {
    // Carves side-to-side on his glacier snowboard with arms out for balance.
    const p = t * (near ? 4.2 : 2.6) + x * 0.01;
    const carve = Math.sin(p);
    out.rotZ = carve * (near ? 0.24 : 0.14);
    out.hop = 0.05 + Math.abs(carve) * (near ? 0.06 : 0.025);
    out.leftX = -1.65 + carve * 0.3;
    out.rightX = -1.65 - carve * 0.3;
    out.leftZ = -0.58;
    out.rightZ = 0.58;
    out.headX = -0.14;
    out.headY = carve * 0.32;
  },
  marshmallow({ t, x, near }, out) {
    // Bobs his marshmallow stick over the tiny thermal steam vent.
    const p = t * (near ? 3.8 : 2.2) + x * 0.01;
    out.leftX = -1.1;
    out.leftZ = -0.2;
    out.rightX = -1.55 + Math.sin(p) * 0.18;
    out.rightZ = 0.24 + Math.cos(p * 0.5) * 0.08;
    out.headX = 0.14 + Math.sin(p) * 0.08;
    out.headY = 0.28 + Math.sin(p * 0.5) * 0.1;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.035 : 0;
  },
  auroraCheer({ t, x, facing, near }, out) {
    // Holds his glowing golden lantern high toward the aurora while cheering Gary home.
    const p = t * (near ? 5.2 : 3.0) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.095 : 0.035);
    out.leftX = -2.25 + Math.sin(p) * 0.28;
    out.leftZ = -0.35;
    out.rightX = -2.72 + Math.sin(p * 0.7) * 0.14;
    out.rightZ = 0.28;
    out.headX = -0.32 + Math.sin(p) * 0.08;
    out.headY = Math.sin(p * 0.5) * 0.24 * facing;
  },
  sunbathe({ t, x, near }, out) {
    // Lounges coolly in shades while fanning himself with a tropical leaf.
    const p = t * (near ? 4.4 : 2.6) + x * 0.01;
    out.rotX = -0.14;
    out.leftX = -1.2;
    out.leftZ = -0.22;
    out.rightX = -2.15 + Math.sin(p) * 0.32;
    out.rightZ = 0.32 + Math.cos(p) * 0.14;
    out.headX = -0.22;
    out.headY = Math.sin(p * 0.4) * 0.16;
  },
  lavaSmore({ t, x, near }, out) {
    // Gently bobs his marshmallow stick over the glowing basalt crack.
    const p = t * (near ? 4.0 : 2.4) + x * 0.01;
    out.leftX = -1.1;
    out.leftZ = -0.2;
    out.rightX = -1.55 + Math.sin(p) * 0.2;
    out.rightZ = 0.24 + Math.cos(p * 0.5) * 0.08;
    out.headX = 0.12 + Math.sin(p) * 0.07;
    out.headY = 0.26 + Math.sin(p * 0.5) * 0.1;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.03 : 0;
  },
  palmFan({ t, x, facing, near }, out) {
    // Frantically fans himself at the hot caldera summit with a mini palm frond!
    const p = t * (near ? 9.5 : 5.5) + x * 0.01;
    out.hop = Math.abs(Math.sin(p * 0.5)) * (near ? 0.075 : 0.025);
    out.leftX = -2.0 + Math.sin(p * 0.5) * 0.18;
    out.leftZ = -0.3;
    out.rightX = -2.45 + Math.sin(p) * 0.42;
    out.rightZ = 0.38 + Math.cos(p) * 0.22;
    out.headX = -0.22 + Math.sin(p * 0.5) * 0.08;
    out.headY = Math.sin(p * 0.35) * 0.22 * facing;
  },
  sunHat({ t, x, near }, out) {
    // Sketches ancient Gary hieroglyphs thoughtfully beneath his desert sun-hat.
    const p = t * (near ? 4.2 : 2.5) + x * 0.01;
    out.leftX = -1.45 + Math.sin(p * 0.6) * 0.12;
    out.leftZ = -0.24;
    out.rightX = -1.6 + Math.sin(p * 2.1) * 0.18;
    out.rightZ = 0.22;
    out.headX = 0.16 + Math.sin(p * 0.5) * 0.08;
    out.headY = Math.sin(p * 0.4) * 0.18;
    out.hop = near ? Math.abs(Math.sin(p * 0.5)) * 0.02 : 0;
  },
  sandCastle({ t, x, near }, out) {
    // Pats down his miniature pyramid sandcastle proudly with his bucket.
    const p = t * (near ? 4.8 : 2.8) + x * 0.01;
    out.leftX = -1.2;
    out.leftZ = -0.25;
    out.rightX = -1.75 + Math.sin(p) * 0.35;
    out.rightZ = 0.3;
    out.headX = 0.12 + Math.sin(p * 0.5) * 0.08;
    out.headY = 0.22 + Math.sin(p * 0.4) * 0.14;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.03 : 0;
  },
  obeliskCheer({ t, x, facing, near }, out) {
    // Waves his golden sun-dial pennant triumphantly atop the desert summit.
    const p = t * (near ? 6.2 : 3.4) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.09 : 0.03);
    out.leftX = -2.2 + Math.sin(p) * 0.24;
    out.leftZ = -0.34;
    out.rightX = -2.65 + Math.sin(p * 1.1) * 0.32;
    out.rightZ = 0.34;
    out.headX = -0.28 + Math.sin(p * 0.7) * 0.08;
    out.headY = Math.sin(p * 0.45) * 0.22 * facing;
  },
  cloudClipboard({ t, x, near }, out) {
    // Inspects Gary's celestial HR paperwork while bobbing gently on a cloud puff.
    const p = t * (near ? 3.8 : 2.2) + x * 0.01;
    out.hop = 0.04 + Math.sin(p) * 0.03;
    out.leftX = -1.35;
    out.leftZ = -0.28;
    out.rightX = -1.65 + Math.sin(p * 2.5) * 0.22;
    out.rightZ = 0.24;
    out.headX = 0.12 + Math.sin(p * 0.6) * 0.08;
    out.headY = Math.sin(p * 0.5) * 0.16;
  },
  zeroGFloat({ t, x, near }, out) {
    // Slow zero-gravity tumbling float with arms out in pure delight!
    const p = t * (near ? 2.4 : 1.5) + x * 0.01;
    out.hop = 0.22 + Math.sin(p) * 0.12;
    out.rotZ = Math.sin(p * 0.8) * 0.24;
    out.leftX = -1.95 + Math.sin(p) * 0.25;
    out.rightX = -1.95 - Math.sin(p) * 0.25;
    out.leftZ = -0.52;
    out.rightZ = 0.52;
    out.headX = -0.18;
    out.headY = Math.sin(p * 0.7) * 0.24;
  },
  finalePanel({ t, x, facing, near }, out) {
    // All-Star Summit judge enthusiastically hoisting the 10/10 scorecard!
    const p = t * (near ? 6.4 : 3.4) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.1 : 0.035);
    out.leftX = -2.3 + Math.sin(p) * 0.25;
    out.leftZ = -0.32;
    out.rightX = -2.85 + Math.sin(p * 1.2) * 0.22;
    out.rightZ = 0.28;
    out.headX = -0.26 + Math.sin(p * 0.8) * 0.08;
    out.headY = Math.sin(p * 0.5) * 0.2 * facing;
  },
};

/** Fallback cheering/idle pose for a marmot cameo without a scene-specific gag. */
export function animateDefaultMarmot({ t, x, facing, near, beanie }: MarmotGagAnimInput, out: MarmotGagPose): void {
  const cheer = near && beanie;
  const pace = cheer ? 2.35 : near ? 1.55 : 0.95;
  const p = t * 2.2 * pace + x * 0.01;
  const swing = cheer ? 0.32 : near ? 0.18 : 0.1;
  out.leftX = (cheer ? -2.45 : -2.08) + Math.sin(p) * swing;
  out.rightX = (cheer ? -2.45 : -2.36) + Math.sin(p + (cheer ? 0.3 : Math.PI / 2)) * swing;
  const spread = cheer ? 0.34 : near ? 0.2 : 0.12;
  out.leftZ = -spread - Math.sin(p * 0.5) * 0.04;
  out.rightZ = spread + Math.sin(p * 0.5 + 0.4) * 0.04;
  out.headX = -0.1 + Math.sin(p * 0.8) * (near ? 0.12 : 0.06);
  out.headY = Math.sin(p * 0.45) * (near ? 0.2 : 0.1) * facing;
  out.hop = cheer ? Math.abs(Math.sin(p)) * 0.05 : Math.sin(p * 0.8) * 0.012;
}
