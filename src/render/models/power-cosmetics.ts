import * as THREE from 'three';
import type { BoulderSkinId, EarthSkinId, NimbusSkinId, PowerFxId, TetherSkinId } from '../../sim/citations';
import { getPowerFxRecipe } from '../power-fx-themes';
import { outline, part, toon, toonRamp } from '../materials';

/** Shared particle palette for a cosmetic skin's spawn/impact Fx. */
export interface SkinFxPalette {
  ring: number;
  chips: readonly number[];
  dust: number;
  puff: number;
}

export const EARTH_SKIN_FX: Record<EarthSkinId, SkinFxPalette> = {
  classic: { ring: 0x995a39, chips: [0xe2a760, 0x995a39], dust: 0xd9c8aa, puff: 0xd9c8aa },
  cabinet: { ring: 0xf1c232, chips: [0xefe8d8, 0x465368, 0xc9972e], dust: 0xe6dcc4, puff: 0xe6dcc4 },
  pancakes: { ring: 0x8b4a1a, chips: [0xd99a4e, 0xffd95a], dust: 0xf0d49a, puff: 0xf0d49a },
  totem: { ring: 0x5d7f3a, chips: [0xa66a3e, 0x5d7f3a], dust: 0xc79a6a, puff: 0xc79a6a },
  crystal: { ring: 0xc9a8ff, chips: [0x9d6bff, 0x5ff0ff], dust: 0xd9c4ff, puff: 0xd9c4ff },
  obelisk: { ring: 0xffd65c, chips: [0xd9a45b, 0x2c9fb8, 0xffd65c], dust: 0xf1dfbf, puff: 0xf1dfbf },
};

export const BOULDER_SKIN_FX: Record<BoulderSkinId, SkinFxPalette> = {
  classic: { ring: 0x995a39, chips: [0xe2a760, 0x995a39], dust: 0xd9c8aa, puff: 0xd9c8aa },
  cheese: { ring: 0xf0a91e, chips: [0xffd24a, 0x8a4a14], dust: 0xffe08a, puff: 0xffe08a },
  bowling: { ring: 0xff42c8, chips: [0x2b1a6e, 0xffffff, 0x5ef2ff], dust: 0x6d5ac4, puff: 0x6d5ac4 },
  disco: { ring: 0xffffff, chips: [0x5ef2ff, 0xff5fb0, 0xffe052, 0xffffff], dust: 0xeef4ff, puff: 0xeef4ff },
  meteor: { ring: 0xff5a14, chips: [0x2d2628, 0xffd24a], dust: 0x443b3d, puff: 0x443b3d },
  fullMoon: { ring: 0xa9d8ff, chips: [0x2e3a6a, 0xe8edf7, 0x8fe7ff], dust: 0xd8e2f3, puff: 0xd8e2f3 },
};

export const NIMBUS_SKIN_FX: Record<NimbusSkinId, SkinFxPalette> = {
  classic: { ring: 0xffdf70, chips: [0xfffbf0, 0xffd966], dust: 0xfffbf0, puff: 0xfffbf0 },
  trampoline: { ring: 0xffd24a, chips: [0xe0473c, 0xfff3d6], dust: 0xfff3d6, puff: 0xfff3d6 },
  donut: { ring: 0xff8fb8, chips: [0xff8fb8, 0x5ef2ff, 0xffe052, 0xffffff], dust: 0xffd6e6, puff: 0xffd6e6 },
  jello: { ring: 0x8ce63a, chips: [0x8ce63a, 0xd9ff9e], dust: 0xd9ff9e, puff: 0xc8ff8a },
  ufo: { ring: 0x5ef2ff, chips: [0x5ef2ff, 0xcfd8e4, 0xff42a1], dust: 0xbdf6ff, puff: 0xbdf6ff },
  cushion: { ring: 0xffd55a, chips: [0xb5223e, 0x7a1228, 0xffd55a], dust: 0xf7e3c8, puff: 0xf7e3c8 },
};

export const BOULDER_SKIN_HALO: Record<BoulderSkinId, { color: number; emissive: number }> = {
  classic: { color: 0xfff3a0, emissive: 0xffd84a },
  cheese: { color: 0xffd24a, emissive: 0xc97810 },
  bowling: { color: 0xffe14d, emissive: 0xd99b1a },
  disco: { color: 0xf4f9ff, emissive: 0xa9cfff },
  meteor: { color: 0xff7a22, emissive: 0xff3a08 },
  fullMoon: { color: 0xcfe6ff, emissive: 0x4a8dc4 },
};

export const EARTH_SKIN_SPARKLES: Record<EarthSkinId, readonly number[]> = {
  classic: [0xffe36a, 0xc79a6a, 0x9a6d52],
  cabinet: [0xf1c232, 0xefe8d8, 0x465368],
  pancakes: [0xffd95a, 0xd99a4e, 0x8b4a1a],
  totem: [0xa66a3e, 0x5d7f3a, 0xf2c48a],
  crystal: [0xc9a8ff, 0x9d6bff, 0x5ff0ff],
  obelisk: [0xffd65c, 0x2c9fb8, 0xd9a45b],
};

export const BOULDER_SKIN_SPARKLES: Record<BoulderSkinId, readonly number[]> = {
  classic: [0xffe36a, 0xfff6c2, 0xffc532],
  cheese: [0xffd24a, 0xf0a91e, 0xfff1b8],
  bowling: [0xff42c8, 0x5ef2ff, 0xffffff, 0x2b1a6e],
  disco: [0xffffff, 0x5ef2ff, 0xff5fb0, 0xffe052],
  meteor: [0xff5a14, 0xffd24a, 0x443b3d],
  fullMoon: [0xe8edf7, 0x8fe7ff, 0x2e3a6a],
};

export const NIMBUS_SKIN_SPARKLES: Record<NimbusSkinId, readonly number[]> = {
  classic: [0xffe36a, 0xfffbf0, 0xffd966],
  trampoline: [0xe0473c, 0xffd24a, 0xfff3d6],
  donut: [0xff8fb8, 0x5ef2ff, 0xffe052, 0xffffff],
  jello: [0x8ce63a, 0xd9ff9e, 0xffffff],
  ufo: [0x5ef2ff, 0xcfd8e4, 0xff42a1],
  cushion: [0xffd55a, 0xb5223e, 0xfff1c8],
};

export const TETHER_SKIN_FX: Record<TetherSkinId, SkinFxPalette> = {
  classic: { ring: 0xffdf70, chips: [0xfffbf0, 0xffd966, 0xffe36a], dust: 0xfffbf0, puff: 0xfffbf0 },
  vine: { ring: 0x2da85c, chips: [0x38bf6a, 0xff5e7e, 0xffd24a], dust: 0xd8f5c8, puff: 0xd8f5c8 },
  lasso: { ring: 0xd8a45c, chips: [0xd8a45c, 0x8f5c2a, 0xffd44a], dust: 0xf3e2c0, puff: 0xf3e2c0 },
  plasma: { ring: 0x38f2ff, chips: [0x38f2ff, 0xff3ec8, 0x23263d], dust: 0xc8f6ff, puff: 0xc8f6ff },
  candy: { ring: 0xff6ba8, chips: [0xff6ba8, 0xffe052, 0x6ee8ff, 0xfffbf4], dust: 0xffe6f0, puff: 0xffe6f0 },
  velvetRope: { ring: 0xb01f3d, chips: [0xb01f3d, 0xffd45c, 0xfff1d6], dust: 0xffe8d8, puff: 0xffe8d8 },
};

export const TETHER_SKIN_SPARKLES: Record<TetherSkinId, readonly number[]> = {
  classic: [0xffe36a, 0xfff6c2, 0xffd966],
  vine: [0x2da85c, 0x38bf6a, 0xff5e7e, 0xffd24a],
  lasso: [0xd8a45c, 0x8f5c2a, 0xffd44a],
  plasma: [0x38f2ff, 0xff3ec8, 0x23263d],
  candy: [0xff6ba8, 0xffe052, 0x6ee8ff, 0xfffbf4],
  velvetRope: [0xb01f3d, 0xffd45c, 0xfff1d6],
};

export interface TetherSkinBeamPalette {
  beam: number;
  core: number;
  hot: number;
  ripple: number;
  knot: number;
  spark: number;
}

export const TETHER_SKIN_BEAM: Record<TetherSkinId, TetherSkinBeamPalette> = {
  classic: { beam: 0xffe066, core: 0xfffdf0, hot: 0xfff5b8, ripple: 0xffe066, knot: 0xfffdf0, spark: 0xffe36a },
  vine: { beam: 0x2da85c, core: 0xd8ffb0, hot: 0xfff08a, ripple: 0x38bf6a, knot: 0xff5e7e, spark: 0xffd24a },
  lasso: { beam: 0xd8a45c, core: 0xfff0c8, hot: 0xffd88a, ripple: 0xd8a45c, knot: 0xffd44a, spark: 0xffd44a },
  plasma: { beam: 0x38f2ff, core: 0xffffff, hot: 0xff3ec8, ripple: 0x38f2ff, knot: 0xff3ec8, spark: 0x38f2ff },
  candy: { beam: 0xff6ba8, core: 0xfffbf4, hot: 0xffe052, ripple: 0xff6ba8, knot: 0x6ee8ff, spark: 0xffe052 },
  velvetRope: { beam: 0xb01f3d, core: 0xfff1d6, hot: 0xffd45c, ripple: 0xb01f3d, knot: 0xffd45c, spark: 0xffd45c },
};

// ------------------------------------------------------------------ Shared cached geometries

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
const UNIT_CYL_12 = new THREE.CylinderGeometry(1, 1, 1, 12);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 12, 8);
const UNIT_SPHERE_SMOOTH = new THREE.SphereGeometry(1, 20, 14);
const UNIT_DODECA = new THREE.DodecahedronGeometry(1, 0);
const UNIT_CONE_4 = new THREE.ConeGeometry(1, 1, 4);
const UNIT_CONE_6 = new THREE.ConeGeometry(1, 1, 6);
const UNIT_TORUS = new THREE.TorusGeometry(1, 0.16, 8, 20);
const UNIT_CAPSULE = new THREE.CapsuleGeometry(0.5, 1, 4, 8);
const HEX_PRISM = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  const flat = g.index ? g.toNonIndexed() : g;
  flat.computeVertexNormals();
  return flat;
})();
const DOME_GEO = (() => {
  const g = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const angle = Math.atan2(v.z, v.x);
    const ridge = 1 + 0.045 * Math.cos(angle * 8);
    pos.setXYZ(i, v.x * ridge, v.y, v.z * ridge);
  }
  g.computeVertexNormals();
  return g;
})();
const FACE_HOLE_GEO = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 14);
  g.rotateX(Math.PI / 2);
  return g;
})();
const DISCO_BASE_GEO = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const flat = g.index ? g.toNonIndexed() : g;
  flat.computeVertexNormals();
  return flat;
})();
const METEOR_BASE_GEO = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 1 + 0.13 * Math.sin(v.x * 9.1 + v.y * 5.3) * Math.cos(v.z * 7.7);
    v.multiplyScalar(n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
})();
const CHEESE_WHEEL_GEO = new THREE.CylinderGeometry(1, 1, 0.54, 24);
const SPRINKLE_GEO = new THREE.CapsuleGeometry(0.028, 0.1, 3, 6);
const FRUSTUM_HULL_GEO = new THREE.CylinderGeometry(0.42, 0.95, 0.2, 20);
const FRUSTUM_TOP_GEO = new THREE.CylinderGeometry(0.68, 0.98, 0.13, 20);
const BEAM_GEO = new THREE.CylinderGeometry(0.45, 0.7, 0.55, 18, 1, true);
const WEDGE_GEO = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, 0, Math.PI / 4);
const NIMBUS_LOBE_UNDER_GEO = new THREE.SphereGeometry(0.42, 12, 8);
const NIMBUS_LOBE_MAIN_GEO = new THREE.SphereGeometry(0.46, 14, 10);
const NIMBUS_LOBE_SIDE_GEO = new THREE.SphereGeometry(0.34, 12, 9);
const NIMBUS_HALO_GEO = new THREE.TorusGeometry(0.86, 0.055, 8, 28);
const DONUT_DOUGH_GEO = new THREE.TorusGeometry(0.64, 0.34, 12, 24);
const DONUT_ICING_GEO = new THREE.TorusGeometry(0.64, 0.352, 10, 20, Math.PI);
// Tapered 4-sided obelisk shaft, face-aligned so the inlay bands sit flush on its flats.
const OBELISK_SHAFT_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.6, 1, 1, 4, 1);
  g.rotateY(Math.PI / 4);
  return g;
})();
// Elliptical gold rope piping for the cushion, with a twisted cross-section for a braided read.
const CUSHION_PIPING_GEO = (() => {
  const source = new THREE.TorusGeometry(1, 0.055, 8, 40);
  const pos = source.attributes.position;
  const rx = 0.93;
  const ry = 0.37;
  const tube = 0.055;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = Math.atan2(y, x);
    const ring = Math.hypot(x, y);
    const cosV = Math.max(-1, Math.min(1, (ring - 1) / 0.055));
    const sinV = z / 0.055;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    let nx = ry * cu;
    let ny = rx * su;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    const twist = u * 12;
    const v = Math.atan2(sinV, cosV) + twist;
    const tubeR = tube * (1 + 0.16 * Math.cos(2 * v));
    const c = tubeR * Math.cos(v);
    const s = tubeR * Math.sin(v);
    pos.setXYZ(i, rx * cu + c * nx, ry * su + c * ny, s);
  }
  source.computeVertexNormals();
  return source;
})();

// Halo Tether skin geometries: interned once and shared across every anchor and Locker preview.
const TETHER_HALO_GEO = new THREE.TorusGeometry(0.42, 0.085, 8, 22);
const TETHER_AURA_GEO = new THREE.CircleGeometry(0.36, 18);
const TETHER_TWIST_GEO = new THREE.TorusGeometry(0.42, 0.032, 6, 18);
const TETHER_OCT_RING_GEO = new THREE.TorusGeometry(0.42, 0.085, 4, 8);
const TETHER_LEAF_GEO = new THREE.ConeGeometry(0.075, 0.2, 4);
const TETHER_PETAL_GEO = new THREE.SphereGeometry(0.055, 8, 6);
const TETHER_BLOSSOM_CENTER_GEO = new THREE.SphereGeometry(0.034, 8, 6);
const TETHER_ROPE_WRAP_GEO = new THREE.TorusGeometry(0.45, 0.024, 6, 18);
const TETHER_KNOT_GEO = new THREE.DodecahedronGeometry(0.12, 0);
const TETHER_TAIL_GEO = new THREE.CapsuleGeometry(0.035, 0.24, 3, 6);
const TETHER_EMITTER_GEO = new THREE.BoxGeometry(0.11, 0.16, 0.1);
const TETHER_CANDY_SEGMENT_GEO = new THREE.TorusGeometry(0.42, 0.085, 8, 4, Math.PI / 4);
const TETHER_SPRINKLE_GEO = new THREE.OctahedronGeometry(0.045, 0);
const MOON_DUST_GEO = new THREE.OctahedronGeometry(0.075, 0);

const CRYSTAL_SHARD_MAT = toon(0xb388ff, { emissive: 0x3d1e8a, transparent: true, opacity: 0.78 });

function styledMesh(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  opts: { outline?: number | false; ink?: number; castShadow?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = true;
  if (opts.outline !== false) outline(m, opts.outline ?? 0.025, opts.ink);
  return m;
}

function makePart(
  geo: THREE.BufferGeometry,
  color: number,
  opts: { outline?: number | false; ink?: number; castShadow?: boolean; emissive?: number } = {},
): THREE.Mesh {
  return part(geo, color, opts);
}

// ------------------------------------------------------------------ Earth skin models

export interface EarthSkinModel {
  readonly group: THREE.Group;
  readonly skinId: EarthSkinId;
  setHeight(h: number): void;
  animate?(t: number): void;
}

const MAX_PANCAKES = 22;
const PANCAKE_SPACING = 0.42;

export function buildEarthSkinModel(id: EarthSkinId, w: number): EarthSkinModel {
  const group = new THREE.Group();
  group.name = `earthSkin:${id}`;
  const clampH = (h: number) => Math.max(0.05, h);

  if (id === 'classic') {
    const shaft = makePart(UNIT_BOX, 0x9a6d52, { outline: 0.03 });
    const cap = makePart(UNIT_BOX, 0x74b739, { outline: 0.02 });
    group.add(shaft, cap);
    return {
      group,
      skinId: id,
      setHeight(rawH) {
        const h = clampH(rawH);
        shaft.scale.set(w * 0.92, h, 1.9);
        shaft.position.y = -h / 2;
        cap.scale.set(w + 0.08, 0.14, 2.0);
        cap.position.y = -0.07;
      },
    };
  }

  if (id === 'cabinet') {
    const shaft = makePart(UNIT_BOX, 0xefe8d8, { outline: 0.03 });
    const topCap = makePart(UNIT_BOX, 0x465368, { outline: 0.022 });
    const bottomTrim = makePart(UNIT_BOX, 0x465368, { outline: 0.018 });
    const drawers: THREE.Mesh[] = [];
    const handles: THREE.Mesh[] = [];
    const seams: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const drawer = makePart(UNIT_BOX, 0xe3dac4, { outline: 0.018 });
      drawer.scale.set(w * 0.72, 0.44, 0.08);
      drawer.position.z = 0.76;
      const handle = makePart(UNIT_BOX, 0xc9972e, { outline: 0.014, emissive: 0x2a1c05 });
      handle.scale.set(0.24, 0.055, 0.08);
      handle.position.z = 0.83;
      drawers.push(drawer);
      handles.push(handle);
      group.add(drawer, handle);
    }
    for (let i = 0; i < 5; i++) {
      const seam = makePart(UNIT_BOX, 0x3f4857, { outline: false });
      seam.scale.set(w * 0.8, 0.035, 0.04);
      seam.position.z = 0.765;
      seams.push(seam);
      group.add(seam);
    }
    const folder = makePart(UNIT_BOX, 0xf1c232, { outline: 0.02, emissive: 0x2b1f00 });
    folder.scale.set(0.34, 0.26, 0.05);
    folder.position.set(w * 0.18, 0.17, 0.52);
    folder.rotation.z = 0.24;
    const papers = [-1, 1].map(side => {
      const paper = makePart(UNIT_BOX, 0xfff9d7, { outline: 0.009, castShadow: false });
      paper.scale.set(0.26, 0.32, 0.016);
      paper.position.set(side * w * 0.25, 0, 0.87);
      group.add(paper);
      return paper;
    });
    group.add(shaft, topCap, bottomTrim, folder);
    return {
      group,
      skinId: id,
      animate(t) {
        drawers.forEach((drawer, i) => {
          const slide = Math.max(0, Math.sin(t * 3 - i * 1.6)) ** 4;
          drawer.position.z = 0.76 + slide * 0.25;
          drawer.position.x = handles[i].position.x = slide * (i % 2 ? -0.09 : 0.09);
          handles[i].position.z = drawer.position.z + 0.07;
        });
        papers.forEach((paper, i) => {
          const u = (t * 0.7 + i * 0.5) % 1;
          const flight = Math.sin(u * Math.PI);
          paper.visible = folder.visible && flight > 0.05;
          paper.position.y = flight * 0.56 - 0.17;
          paper.rotation.z = (i ? 1 : -1) * u * 3;
          paper.rotation.y = u * Math.PI;
        });
      },
      setHeight(rawH) {
        const h = clampH(rawH);
        shaft.scale.set(w * 0.88, h, 1.45);
        shaft.position.y = -h / 2;
        topCap.scale.set(w * 0.97, 0.12, 1.53);
        topCap.position.y = -0.04;
        bottomTrim.scale.set(w * 0.93, 0.09, 1.49);
        bottomTrim.position.y = -h + 0.045;
        const count = h < 1.4 ? 1 : h < 2.8 ? 2 : h < 5 ? 3 : 4;
        for (let i = 0; i < 4; i++) {
          const on = i < count;
          drawers[i].visible = on;
          handles[i].visible = on;
          if (on) {
            const span = h / count;
            const y = -(i + 0.5) * span;
            drawers[i].position.y = y;
            handles[i].position.set(0, y + 0.02, 0.83);
          }
        }
        for (let i = 0; i < 5; i++) {
          const on = i <= count;
          seams[i].visible = on && h > 0.25;
          if (on) {
            const y = i === 0 ? -0.09 : -Math.min(h - 0.02, (h * i) / count);
            seams[i].position.y = y;
          }
        }
        folder.visible = h > 0.22;
        folder.position.y = 0.17;
      },
    };
  }

  if (id === 'pancakes') {
    const discs: THREE.Mesh[] = [];
    const radius = w * 0.5;
    for (let i = 0; i < MAX_PANCAKES; i++) {
      const disc = makePart(UNIT_CYL, i % 2 === 0 ? 0xd99a4e : 0xc9873e, { outline: 0.02 });
      disc.scale.set(radius, 0.34, radius * 0.78);
      discs.push(disc);
      group.add(disc);
    }
    const syrup = makePart(UNIT_CYL, 0xb5651d, { outline: 0.018, emissive: 0x2a1204 });
    syrup.scale.set(radius * 0.93, 0.09, radius * 0.72);
    syrup.position.y = 0.0;
    const drips: THREE.Mesh[] = [];
    for (const [dx, dz] of [
      [-0.3, 0.44],
      [0.22, 0.48],
      [0.41, 0.18],
    ] as const) {
      const drip = makePart(UNIT_SPHERE, 0x9c5318, { outline: 0.014, emissive: 0x2a1204 });
      drip.scale.set(0.075, 0.1, 0.075);
      drip.position.set(dx * w, -0.05, dz * radius);
      drips.push(drip);
      group.add(drip);
    }
    const butter = makePart(UNIT_BOX, 0xffd95a, { outline: 0.02, emissive: 0x3a2a00 });
    butter.scale.set(0.28, 0.12, 0.28);
    butter.position.set(0.1, 0.14, 0.12);
    butter.rotation.set(0.14, 0.2, -0.24);
    group.add(syrup, butter);
    return {
      group,
      skinId: id,
      animate(t) {
        discs.forEach((disc, i) => {
          disc.position.x = 0.048 * Math.sin(4 * t - i * 0.75);
          disc.rotation.z = 0.035 * Math.sin(4 * t - i * 0.75);
        });
        butter.position.x = 0.21 * Math.sin(t * 2.8);
        drips.forEach((drip, i) => {
          const length = 0.13 + 0.16 * (1 + Math.sin(t * 3 + i * 2));
          drip.position.y = -length + 0.03;
          drip.scale.y = length;
          drip.position.z = radius * 0.76 * Math.sqrt(1 - (drip.position.x / radius) ** 2);
        });
      },
      setHeight(rawH) {
        const h = clampH(rawH);
        const count = Math.min(MAX_PANCAKES, Math.max(1, Math.ceil(h / PANCAKE_SPACING)));
        for (let i = 0; i < MAX_PANCAKES; i++) {
          const on = i < count;
          discs[i].visible = on;
          if (on) discs[i].position.y = -(i * PANCAKE_SPACING + 0.17);
        }
        const topY = discs[0].position.y + 0.17;
        syrup.position.y = topY + 0.03;
        butter.position.y = topY + 0.15;
        const showTop = h > 0.15;
        syrup.visible = showTop;
        butter.visible = showTop;
        for (const drip of drips) drip.visible = showTop;
      },
    };
  }

  if (id === 'totem') {
    const shaft = makePart(UNIT_BOX, 0xa66a3e, { outline: 0.03 });
    const faceGroups: Record<'marmot' | 'bear' | 'gary', THREE.Group> = {
      marmot: makeTotemFace('marmot'),
      bear: makeTotemFace('bear'),
      gary: makeTotemFace('gary'),
    };
    faceGroups.marmot.scale.setScalar(0.92);
    faceGroups.bear.scale.setScalar(0.98);
    faceGroups.gary.scale.setScalar(1.02);
    const ears: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const ear = makePart(UNIT_BOX, 0x8c5634, { outline: 0.016 });
      ear.scale.set(0.28, 0.12, 0.34);
      ears.push(ear);
      group.add(ear);
    }
    const moss = makePart(UNIT_DODECA, 0x5d7f3a, { outline: 0.02 });
    moss.scale.set(w * 0.55, 0.14, 0.52);
    moss.position.set(0, 0.02, -0.06);
    group.add(shaft, faceGroups.marmot, faceGroups.bear, faceGroups.gary, moss);
    return {
      group,
      skinId: id,
      animate(t) {
        faceGroups.gary.rotation.z = 0.12 * Math.sin(t * 4);
        faceGroups.bear.rotation.z = -faceGroups.gary.rotation.z;
        faceGroups.marmot.rotation.y = 0.38 * Math.sin(t * 3);
      },
      setHeight(rawH) {
        const h = clampH(rawH);
        shaft.scale.set(w * 0.8, h, 1.1);
        shaft.position.y = -h / 2;
        const showGary = h > 0.18;
        const showBear = h >= 1.45;
        const showMarmot = h >= 2.6;
        faceGroups.gary.visible = showGary;
        faceGroups.bear.visible = showBear;
        faceGroups.marmot.visible = showMarmot;
        faceGroups.gary.position.set(0, -0.38, 0.6);
        faceGroups.bear.position.set(0, -h * 0.52, 0.6);
        faceGroups.marmot.position.set(0, -h + 0.44, 0.6);
        for (let i = 0; i < 4; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const tier = Math.floor(i / 2);
          const y = -h * (tier === 0 ? 0.28 : 0.74);
          const ear = ears[i];
          ear.visible = h >= 1.2;
          ear.position.set(side * (w * 0.48), y, 0.15);
          ear.rotation.z = side * 0.52;
        }
        moss.visible = showGary;
        moss.position.y = 0.03;
      },
    };
  }

  if (id === 'obelisk') {
    const shaftSx = w * 0.66;
    const shaftSz = 0.9;
    const shaft = makePart(OBELISK_SHAFT_GEO, 0xd9a45b, { outline: 0.03 });
    const plinthLower = makePart(UNIT_BOX, 0xc48a45, { outline: 0.022 });
    const plinthUpper = makePart(UNIT_BOX, 0xd9a45b, { outline: 0.018 });
    const capstone = new THREE.Group();
    const capCone = makePart(UNIT_CONE_4, 0xffd65c, { outline: 0.024, emissive: 0x4a3200 });
    capstone.add(capCone);
    capstone.rotation.y = Math.PI / 4;
    group.add(shaft, plinthLower, plinthUpper, capstone);

    const bandDefs = [
      { frac: 0.14, minH: 0.35, color: 0x2c9fb8 },
      { frac: 0.5, minH: 1.1, color: 0x2a66c4 },
      { frac: 0.84, minH: 2.6, color: 0x2c9fb8 },
    ] as const;
    const bandGlyphSpecs: [number, number, number][] = [
      [-0.43, 0.1, 0.075],
      [-0.15, 0.13, 0.1],
      [0.15, 0.09, 0.08],
      [0.42, 0.12, 0.07],
    ];
    const bands = bandDefs.map((def) => {
      const bandGroup = new THREE.Group();
      // Uniform box prism matching the inscribed square of OBELISK_SHAFT_GEO (side = sqrt(2) * r)
      // so the turquoise inlay and gold trims wrap cleanly outside the tapered sandstone shaft.
      const ring = makePart(UNIT_BOX, def.color, { outline: 0.014 });
      const trimTop = makePart(UNIT_BOX, 0xffd65c, {
        outline: false,
        emissive: 0x4a3200,
      });
      const trimBottom = makePart(UNIT_BOX, 0xffd65c, {
        outline: false,
        emissive: 0x4a3200,
      });
      bandGroup.add(ring, trimTop, trimBottom);
      for (const [x, sx, sy] of bandGlyphSpecs) {
        const glyph = makePart(UNIT_BOX, 0xffd65c, { outline: 0.008, emissive: 0x4a3200 });
        glyph.scale.set(sx, sy, 0.045);
        glyph.position.set(x, 0, Math.SQRT1_2 * 1.045 + 0.02);
        bandGroup.add(glyph);
      }
      group.add(bandGroup);
      return { def, bandGroup, ring, trimTop, trimBottom };
    });

    return {
      group,
      skinId: id,
      animate(t) {
        capstone.position.y = 0.4 + 0.045 * Math.sin(t * 2.6);
        capstone.rotation.y = Math.PI / 4 + t * 0.55;
      },
      setHeight(rawH) {
        const h = clampH(rawH);
        shaft.scale.set(shaftSx, h, shaftSz);
        shaft.position.y = -h / 2;

        const lowerH = Math.min(0.2, h * 0.4);
        plinthLower.scale.set(w * 1.12, lowerH, 1.62);
        plinthLower.position.y = -h + lowerH / 2;
        const upperH = Math.min(0.14, h * 0.28);
        plinthUpper.scale.set(w * 0.98, upperH, 1.42);
        plinthUpper.position.y = -h + lowerH + upperH / 2;

        capCone.scale.set(shaftSx * 0.7, 0.56, shaftSz * 0.7);
        capstone.visible = h > 0.12;
        capstone.position.y = 0.4;

        const bandH = Math.min(0.17, h * 0.28);
        for (const { def, bandGroup, ring, trimTop, trimBottom } of bands) {
          const visible = h >= def.minH;
          bandGroup.visible = visible;
          if (!visible) continue;
          const r = 0.6 + 0.4 * def.frac;
          bandGroup.position.y = -h * def.frac;
          bandGroup.scale.set(shaftSx * r, 1, shaftSz * r);
          const ringW = Math.SQRT2 * 1.045;
          const trimW = Math.SQRT2 * 1.07;
          ring.scale.set(ringW, bandH, ringW);
          const trimH = Math.min(0.035, bandH * 0.22);
          trimTop.scale.set(trimW, trimH, trimW);
          trimBottom.scale.set(trimW, trimH, trimW);
          trimTop.position.y = bandH * 0.5 - trimH * 0.5;
          trimBottom.position.y = -bandH * 0.5 + trimH * 0.5;
        }
      },
    };
  }

  // crystal
  const shaft = makePart(HEX_PRISM, 0x7d4ce0, { outline: 0.03, emissive: 0x2a1158 });
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const shard = styledMesh(UNIT_CONE_4, CRYSTAL_SHARD_MAT, { outline: 0.018 });
    shards.push(shard);
    group.add(shard);
  }
  const crown = new THREE.Group();
  const crownParts: [number, number, number, number][] = [
    [0, 0.25, 0, 0],
    [-0.2, 0.12, 0.04, 0.5],
    [0.2, 0.12, 0.01, -0.5],
    [-0.12, 0.08, -0.16, 0.72],
    [0.15, 0.07, 0.14, -0.38],
  ];
  crownParts.forEach(([x, y, z, rot], i) => {
    const geo = i === 0 ? UNIT_CONE_6 : UNIT_CONE_4;
    const color = i === 0 ? 0xc9a8ff : i % 2 === 0 ? 0x9d6bff : 0x5ff0ff;
    const piece = makePart(geo, color, { outline: 0.018, emissive: 0x3a1c88 });
    piece.scale.set(i === 0 ? 0.15 : 0.11, i === 0 ? 0.55 : 0.4, i === 0 ? 0.15 : 0.11);
    piece.position.set(x, y, z);
    piece.rotation.z = rot;
    crown.add(piece);
  });
  group.add(shaft, crown);
  return {
    group,
    skinId: id,
    animate(t) {
      crown.rotation.y = t * 0.7;
      crown.position.y = 0.045 * Math.sin(t * 3);
    },
    setHeight(rawH) {
      const h = clampH(rawH);
      shaft.scale.set(w * 0.45, h, w * 0.45);
      shaft.position.y = -h / 2;
      const tops: [number, number, number, number, number, number][] = [
        [-w * 0.52, -0.12 - Math.min(0.1, h * 0.04), 0.12, 0.62, 0.16, 0.86],
        [w * 0.52, -0.2 - Math.min(0.1, h * 0.05), -0.04, -0.58, 0.15, 0.78],
        [-w * 0.38, -h * 0.55, 0.28, 0.78, 0.12, 0.62],
        [w * 0.4, -h * 0.72, 0.1, -0.85, 0.12, 0.58],
      ];
      tops.forEach(([x, y, z, rz, sx, sy], i) => {
        const shard = shards[i];
        shard.visible = i < 2 ? h > 0.18 : h > 1.45;
        shard.position.set(x, y, z);
        shard.rotation.z = rz;
        shard.scale.set(sx, sy, sx);
      });
      crown.visible = h > 0.12;
      crown.position.y = 0.02;
    },
  };
}

function makeTotemFace(kind: 'marmot' | 'bear' | 'gary'): THREE.Group {
  const g = new THREE.Group();
  const block = makePart(UNIT_BOX, 0xb97a48, { outline: 0.024 });
  block.scale.set(0.78, 0.58, 0.22);
  g.add(block);

  const eyeMat = 0xfff4d8;
  const ink = 0x2a1b12;
  if (kind === 'marmot') {
    for (const sx of [-0.2, 0.2]) {
      const eye = makePart(UNIT_SPHERE, eyeMat, { outline: 0.014 });
      eye.scale.set(0.12, 0.12, 0.06);
      eye.position.set(sx, 0.12, 0.12);
      const pupil = makePart(UNIT_SPHERE, ink, { outline: false });
      pupil.scale.set(0.052, 0.052, 0.04);
      pupil.position.set(sx, 0.12, 0.175);
      g.add(eye, pupil);
    }
    const ears = makePart(UNIT_BOX, 0x8c5634, { outline: 0.014 });
    ears.scale.set(0.58, 0.12, 0.16);
    ears.position.set(0, 0.34, 0);
    const muzzle = makePart(UNIT_SPHERE, 0xe6bd8a, { outline: 0.014 });
    muzzle.scale.set(0.2, 0.14, 0.07);
    muzzle.position.set(0, -0.08, 0.12);
    const tooth = makePart(UNIT_BOX, 0xfff6e0, { outline: false });
    tooth.scale.set(0.1, 0.13, 0.04);
    tooth.position.set(0, -0.22, 0.16);
    g.add(ears, muzzle, tooth);
  } else if (kind === 'bear') {
    for (const sx of [-0.28, 0.28]) {
      const ear = makePart(UNIT_SPHERE, 0x8c5634, { outline: 0.014 });
      ear.scale.set(0.11, 0.11, 0.08);
      ear.position.set(sx, 0.26, 0);
      g.add(ear);
    }
    for (const sx of [-0.18, 0.18]) {
      const brow = makePart(UNIT_BOX, ink, { outline: false });
      brow.scale.set(0.22, 0.045, 0.04);
      brow.position.set(sx, 0.14, 0.13);
      brow.rotation.z = sx > 0 ? 0.34 : -0.34;
      const eye = makePart(UNIT_SPHERE, 0xffe8b8, { outline: false });
      eye.scale.set(0.045, 0.04, 0.03);
      eye.position.set(sx, 0.08, 0.145);
      g.add(brow, eye);
    }
    const snout = makePart(UNIT_SPHERE, 0xd7a675, { outline: 0.016 });
    snout.scale.set(0.22, 0.16, 0.1);
    snout.position.set(0, -0.13, 0.14);
    const nose = makePart(UNIT_SPHERE, ink, { outline: false });
    nose.scale.set(0.07, 0.055, 0.04);
    nose.position.set(0, -0.06, 0.21);
    const mouth = makePart(UNIT_TORUS, ink, { outline: false });
    mouth.scale.set(0.1, 0.055, 0.04);
    mouth.rotation.set(0, 0, Math.PI);
    mouth.position.set(0, -0.2, 0.21);
    g.add(snout, nose, mouth);
  } else {
    for (const sx of [-0.2, 0.2]) {
      const eye = makePart(UNIT_SPHERE, eyeMat, { outline: 0.014 });
      eye.scale.set(0.11, 0.1, 0.06);
      eye.position.set(sx, 0.1, 0.12);
      const pupil = makePart(UNIT_SPHERE, ink, { outline: false });
      pupil.scale.set(0.046, 0.046, 0.035);
      pupil.position.set(sx, 0.1, 0.17);
      g.add(eye, pupil);
    }
    const smile = makePart(UNIT_TORUS, ink, { outline: false });
    smile.scale.set(0.18, 0.11, 0.06);
    smile.position.set(0, -0.11, 0.16);
    smile.rotation.z = 0;
    const teeth = makePart(UNIT_BOX, 0xfff6e0, { outline: false });
    teeth.scale.set(0.28, 0.055, 0.04);
    teeth.position.set(0, -0.14, 0.18);
    const beanie = makePart(UNIT_BOX, 0x8c3b2a, { outline: 0.018 });
    beanie.scale.set(0.56, 0.12, 0.22);
    beanie.position.set(0, 0.34, 0);
    const ridge = makePart(UNIT_BOX, 0x6f2d22, { outline: 0.014 });
    ridge.scale.set(0.62, 0.08, 0.24);
    ridge.position.set(0, 0.4, 0);
    g.add(smile, teeth, beanie, ridge);
  }
  return g;
}

// ------------------------------------------------------------------ Boulder skin models

// Keep the per-model transforms out of shared materials and Three's serialised userData.
const motion = new WeakMap<THREE.Object3D, (t: number) => void>();
export function animatePowerModel(model: THREE.Object3D, t: number) {
  motion.get(model)?.(t);
}

export function buildBoulderSkinModel(id: Exclude<BoulderSkinId, 'classic'>): THREE.Group {
  const group = new THREE.Group();
  group.name = `boulderSkin:${id}`;

  if (id === 'cheese') {
    const wheel = makePart(CHEESE_WHEEL_GEO, 0xffd24a, { outline: 0.038, emissive: 0x332000 });
    wheel.rotation.x = Math.PI / 2;
    const rind = makePart(UNIT_TORUS, 0xf0a91e, { outline: 0.028, emissive: 0x3d1f05 });
    rind.scale.set(0.99, 0.99, 0.7);
    rind.position.z = 0.1;
    group.add(wheel, rind);
    const holes: [number, number, number, number][] = [
      [-0.36, 0.26, 0.28, 0.18],
      [0.3, 0.42, 0.25, 0.14],
      [0.44, -0.18, 0.29, 0.2],
      [-0.2, -0.38, 0.27, 0.16],
    ];
    for (const [x, y, z, r] of holes) {
      const hole = makePart(FACE_HOLE_GEO, 0x8a4a14, { outline: false });
      hole.scale.set(r, r, 0.05);
      hole.position.set(x, y, Math.max(0.28, z));
      hole.scale.y *= 0.8;
      const lip = makePart(FACE_HOLE_GEO, 0xffa31c, { outline: false });
      lip.scale.set(r * 1.17, r, 0.02);
      lip.position.set(x, y - 0.018, 0.273);
      group.add(lip);
      group.add(hole);
    }
    for (const [x, y] of [
      [-0.25, 0.2],
      [0.22, -0.24],
    ] as const) {
      const hole = makePart(FACE_HOLE_GEO, 0x8a4a14, { outline: false });
      hole.scale.set(0.16, 0.16, 0.05);
      hole.position.set(x, y, -0.283);
      group.add(hole);
    }
    const edgeHole = makePart(UNIT_SPHERE, 0x8a4a14, { outline: false });
    edgeHole.scale.set(0.16, 0.18, 0.12);
    edgeHole.position.set(0.99, -0.06, 0);
    group.add(edgeHole);
    return group;
  }

  if (id === 'bowling') {
    const ball = makePart(UNIT_SPHERE_SMOOTH, 0x2b1a6e, { outline: 0.038, emissive: 0x0d0828 });
    group.add(ball);
    const bandA = makePart(UNIT_TORUS, 0xff42c8, { outline: 0.014, emissive: 0x65155a });
    bandA.rotation.set(Math.PI / 2, 0.2, 0.34);
    bandA.scale.set(1.01, 1.01, 0.9);
    const bandB = makePart(UNIT_TORUS, 0x5ef2ff, { outline: 0.014, emissive: 0x0e5a72 });
    bandB.rotation.set(Math.PI / 2, -0.16, 0.22);
    bandB.scale.set(1.0, 1.0, 1);
    group.add(bandA, bandB);
    const gleam = makePart(UNIT_SPHERE, 0xfffaff, { outline: false, castShadow: false });
    gleam.scale.set(0.18, 0.065, 0.07);
    gleam.rotation.z = -0.63;
    group.add(gleam);
    motion.set(group, t => {
      const x = 0.5 + 0.08 * Math.sin(t * 3);
      gleam.position.set(x, 0.45, Math.sqrt(1 - x * x - 0.45 ** 2));
    });
    const holes: [number, number][] = [
      [-0.22, 0.28],
      [0.16, 0.34],
      [0.02, 0.02],
    ];
    for (const [x, y] of holes) {
      const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
      const hole = makePart(UNIT_SPHERE, 0x0c0818, { outline: false });
      hole.scale.set(0.16, 0.16, 0.055);
      hole.position.set(x, y, z * 0.98);
      group.add(hole);
    }
    return group;
  }

  if (id === 'disco') {
    const ball = makePart(DISCO_BASE_GEO, 0xcfd8e4, { outline: 0.032, emissive: 0x2a3140 });
    group.add(ball);
    const tileColors = [0xffffff, 0x9ff8ff, 0xff6fc4];
    const tileEmissive = [0x9aa7b8, 0x1f7c96, 0x8a1a52];
    const mirrors: THREE.Mesh[] = [];
    const count = 42;
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963229728653;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;
      const colorIndex = i % 3;
      const tile = makePart(UNIT_BOX, tileColors[colorIndex], {
        outline: 0.012,
        emissive: tileEmissive[colorIndex],
        castShadow: false,
      });
      tile.scale.set(0.31, 0.31, 0.045);
      mirrors.push(tile);
      tile.position.set(x * 1.025, y * 1.025, z * 1.025);
      tile.lookAt(x * 2, y * 2, z * 2);
      group.add(tile);
    }
    motion.set(group, t => {
      mirrors.forEach((tile, i) => {
        const flare = Math.max(0, Math.cos(t * 4 + i * 0.85)) ** 6;
        tile.scale.x = tile.scale.y = 0.31 + 0.16 * flare;
      });
    });
    return group;
  }

  if (id === 'fullMoon') {
    const moon = makePart(UNIT_SPHERE_SMOOTH, 0xe8edf7, { outline: 0.036, emissive: 0x283142 });
    group.add(moon);
    const craters: [number, number, number][] = [
      [-0.34, 0.28, 0.20],
      [0.26, 0.42, 0.14],
      [0.42, -0.16, 0.22],
      [-0.18, -0.40, 0.18],
      [0.05, 0.08, 0.12],
      [-0.54, -0.08, 0.11],
      [0.58, 0.34, 0.09],
      [0.12, -0.62, 0.10],
    ];
    for (const [x, y, r] of craters) {
      const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
      const rim = makePart(FACE_HOLE_GEO, 0xf7faff, { outline: false, castShadow: false });
      rim.scale.set(r * 1.16, r * 1.16, 0.018);
      rim.position.set(x * 0.968, y * 0.968, z * 0.968);
      rim.lookAt(x * 2, y * 2, z * 2);
      const crater = makePart(FACE_HOLE_GEO, 0x2e3a6a, { outline: false, emissive: 0x101833 });
      crater.scale.set(r, r, 0.045);
      crater.position.set(x * 0.985, y * 0.985, z * 0.985);
      crater.lookAt(x * 2, y * 2, z * 2);
      group.add(rim, crater);
    }
    const dust = [0xe8edf7, 0x8fe7ff, 0x2e3a6a].map((color, i) => {
      const chip = makePart(MOON_DUST_GEO, color, { outline: false, castShadow: false });
      chip.scale.setScalar(0.8 - i * 0.12);
      group.add(chip);
      return chip;
    });
    motion.set(group, t => {
      dust.forEach((chip, i) => {
        const a = t * 1.3 + i * Math.PI * 2 / dust.length;
        chip.position.set(Math.cos(a) * 1.18, Math.sin(a * 1.4) * 0.85, Math.sin(a) * 0.45);
        chip.rotation.set(t * 2 + i, a, t);
        chip.scale.setScalar((0.8 - i * 0.12) * (0.8 + 0.25 * Math.sin(t * 5 + i * 2)));
      });
    });
    return group;
  }

  // meteor
  const rock = makePart(METEOR_BASE_GEO, 0x2d2628, { outline: 0.038, emissive: 0x120d0d });
  group.add(rock);
  const cracks: THREE.Mesh[] = [];
  const fissures: [[number, number, number], number][] = [
    [[0.4, 0.2, 0.2], 0.065],
    [[1.2, 0.7, -0.3], 0.055],
    [[2.1, -0.5, 0.6], 0.05],
    [[0.9, 1.5, 0.8], 0.045],
  ];
  for (const [rot, tube] of fissures) {
    const ring = makePart(UNIT_TORUS, 0xff5a14, { outline: 0.012, emissive: 0xff5a14, castShadow: false });
    ring.rotation.set(rot[0], rot[1], rot[2]);
    ring.scale.set(1.03, 1.03, tube / 0.16);
    cracks.push(ring);
    group.add(ring);
  }
  motion.set(group, t => {
    cracks.forEach((line, i) => {
      line.scale.x = line.scale.y = 1.015 + 0.022 * Math.sin(t * 5 + i);
    });
  });
  return group;
}

// ------------------------------------------------------------------ Nimbus skin models

export interface NimbusSkinMatEntry {
  mat: THREE.MeshToonMaterial;
  baseOpacity: number;
  baseEmissive: THREE.Color;
}

export interface NimbusSkinBuild {
  group: THREE.Group;
  mats: NimbusSkinMatEntry[];
  halo: THREE.Object3D | null;
}

function freshNimbusMat(
  color: number,
  opts: {
    emissive?: number;
    opacity?: number;
    depthWrite?: boolean;
    side?: THREE.Side;
  } = {},
): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color,
    emissive: opts.emissive ?? 0x000000,
    gradientMap: toonRamp,
    transparent: true,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
    side: opts.side ?? THREE.FrontSide,
  });
  return m;
}

export function buildNimbusSkinModel(id: NimbusSkinId, powerFxId: PowerFxId = 'classic'): NimbusSkinBuild {
  const group = new THREE.Group();
  group.name = `nimbusSkin:${id}`;
  const mats: NimbusSkinMatEntry[] = [];
  const track = (mat: THREE.MeshToonMaterial, baseOpacity = mat.opacity): THREE.MeshToonMaterial => {
    mats.push({ mat, baseOpacity, baseEmissive: mat.emissive.clone() });
    return mat;
  };
  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.MeshToonMaterial,
    opts: {
      outline?: number | false;
      castShadow?: boolean;
      scale?: [number, number, number];
      position?: [number, number, number];
      rotation?: [number, number, number];
    } = {},
    parent: THREE.Object3D = group,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = opts.castShadow ?? true;
    m.receiveShadow = true;
    if (opts.outline !== false) outline(m, opts.outline ?? 0.022);
    if (opts.scale) m.scale.set(...opts.scale);
    if (opts.position) m.position.set(...opts.position);
    if (opts.rotation) m.rotation.set(...opts.rotation);
    parent.add(m);
    return m;
  };

  if (id === 'classic') {
    const recipe = getPowerFxRecipe(powerFxId).nimbus;
    const cloudMat = track(freshNimbusMat(recipe.cloud, { emissive: recipe.cloudEmissive }), 1);
    const underMat = track(freshNimbusMat(recipe.under, { emissive: recipe.underEmissive }), 0.92);
    const haloMat = track(freshNimbusMat(recipe.halo, { emissive: recipe.haloEmissive }), 0.92);
    const under = add(
      NIMBUS_LOBE_UNDER_GEO,
      underMat,
      { scale: [2.0, 0.44, 1.08], position: [0, -0.16, 0], outline: false, castShadow: false },
    );
    under.receiveShadow = false;
    add(NIMBUS_LOBE_MAIN_GEO, cloudMat, {
      scale: [1.25, 0.72, 0.98],
      position: [0, 0.08, 0],
      outline: 0.024,
    });
    add(NIMBUS_LOBE_SIDE_GEO, cloudMat, {
      scale: [1.18, 0.76, 0.92],
      position: [-0.58, -0.02, 0.04],
      outline: 0.022,
    });
    add(NIMBUS_LOBE_SIDE_GEO, cloudMat, {
      scale: [1.18, 0.76, 0.92],
      position: [0.58, -0.02, -0.04],
      outline: 0.022,
    });
    const halo = add(
      NIMBUS_HALO_GEO,
      haloMat,
      { rotation: [Math.PI / 2, 0, 0], scale: [1.15, 0.72, 1], position: [0, 0.05, 0], outline: false, castShadow: false },
    );
    halo.receiveShadow = false;
    return { group, mats, halo };
  }

  if (id === 'trampoline') {
    const cream = track(freshNimbusMat(0xfff3d6, { emissive: 0x3a321f }), 1);
    const red = track(freshNimbusMat(0xe0473c, { emissive: 0x45100c }), 1);
    const steel = track(freshNimbusMat(0x394152, { emissive: 0x10131c }), 1);
    const brass = track(freshNimbusMat(0xd6a12e, { emissive: 0x3a2706 }), 1);
    const gold = track(freshNimbusMat(0xffd24a, { emissive: 0x5c3a00 }), 1);
    add(UNIT_CYL, cream, { scale: [0.9, 0.14, 0.9], position: [0, 0, 0], outline: 0.024 });
    for (let i = 0; i < 4; i++) {
      add(WEDGE_GEO, red, {
        scale: [0.89, 0.04, 0.89],
        position: [0, 0.075, 0],
        rotation: [0, (i * Math.PI) / 2, 0],
        outline: 0.016,
      });
    }
    add(UNIT_TORUS, steel, {
      scale: [0.92, 0.92, 0.5],
      position: [0, 0, 0],
      rotation: [Math.PI / 2, 0, 0],
      outline: 0.024,
    });
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      add(UNIT_CYL_12, brass, {
        scale: [0.065, 0.19, 0.065],
        position: [Math.cos(angle) * 0.6, -0.15, Math.sin(angle) * 0.42],
        rotation: [0, 0, Math.cos(angle) * 0.25],
        outline: 0.014,
      });
    }
    add(UNIT_TORUS, gold, {
      scale: [0.3, 0.3, 0.38],
      position: [0, 0.11, 0],
      rotation: [Math.PI / 2, 0, 0],
      outline: 0.014,
    });
    const center = add(UNIT_CYL, gold, {
      scale: [0.1, 0.035, 0.1],
      position: [0, 0.1, 0],
      outline: 0.012,
    });
    center.receiveShadow = false;
    motion.set(group, t => { center.position.y = 0.13 + 0.06 * Math.sin(t * 5); });
    return { group, mats, halo: null };
  }

  if (id === 'donut') {
    const dough = track(freshNimbusMat(0xe8a65a, { emissive: 0x4a2608 }), 1);
    const icing = track(freshNimbusMat(0xff8fb8, { emissive: 0x4a1730 }), 1);
    const gloss = track(freshNimbusMat(0xffebf9, { emissive: 0x683c48 }), 1);
    const streak = add(UNIT_SPHERE, gloss, { position: [-0.36, 0.48, 0.31], scale: [0.14, 0.04, 0.04], outline: false });
    streak.rotation.z = 0.38;
    motion.set(group, t => {
      streak.scale.x = 0.14 + 0.055 * Math.sin(t * 3.8);
      group.rotation.z = 0.05 * Math.sin(t * 3.8);
    });
    const sprinkleColors = [0x5ef2ff, 0xffe052, 0xffffff, 0x8ce63a, 0xff6fb5];
    const sprinkleMats = sprinkleColors.map((c) => track(freshNimbusMat(c, { emissive: 0x1c2c33 }), 1));
    add(DONUT_DOUGH_GEO, dough, { scale: [1.06, 0.66, 0.9], outline: 0.026 });
    add(DONUT_ICING_GEO, icing, {
      scale: [1.07, 0.67, 0.92],
      position: [0, 0.01, 0.03],
      outline: 0.02,
    });
    for (let i = 0; i < 11; i++) {
      const a = 0.13 * Math.PI + (i / 10) * 0.74 * Math.PI;
      const mat = sprinkleMats[i % sprinkleMats.length];
      const sprinkle = add(SPRINKLE_GEO, mat, {
        position: [
          Math.cos(a) * 0.64 * 1.07,
          Math.sin(a) * 0.64 * 0.67 + 0.02,
          0.355,
        ],
        rotation: [0.2, 0, a + (i % 2 ? 0.9 : -0.7)],
        outline: false,
        castShadow: false,
      });
      sprinkle.receiveShadow = false;
    }
    return { group, mats, halo: null };
  }

  if (id === 'jello') {
    const jello = track(freshNimbusMat(0x8ce63a, { emissive: 0x23520a, opacity: 0.78 }), 0.78);
    const highlight = track(freshNimbusMat(0xd9ff9e, { emissive: 0x4f7a22, opacity: 0.7 }), 0.7);
    const plate = track(freshNimbusMat(0xf2f5f8, { emissive: 0x4a5560 }), 1);
    const cream = track(freshNimbusMat(0xfffbf0, { emissive: 0x30291c }), 0.96);
    const cherry = track(freshNimbusMat(0xd92626, { emissive: 0x4a0808 }), 1);
    const stem = track(freshNimbusMat(0x5d7f3a, { emissive: 0x1a2a0a }), 1);
    add(UNIT_CYL, plate, { scale: [0.95, 0.075, 0.95], position: [0, -0.22, 0], outline: 0.022 });
    add(UNIT_TORUS, plate, {
      scale: [0.9, 0.9, 0.35],
      position: [0, -0.19, 0],
      rotation: [Math.PI / 2, 0, 0],
      outline: 0.02,
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const scallop = add(UNIT_SPHERE, plate, {
        scale: [0.09, 0.055, 0.08],
        position: [Math.cos(a) * 0.93, -0.185, Math.sin(a) * 0.55],
        outline: 0.012,
        castShadow: false,
      });
      scallop.receiveShadow = false;
    }
    const jelly = add(DOME_GEO, jello, { scale: [0.72, 0.6, 0.66], position: [0, -0.08, 0], outline: 0.026 });
    add(UNIT_TORUS, highlight, {
      scale: [0.66, 0.66, 0.4],
      position: [0, -0.02, 0],
      rotation: [Math.PI / 2, 0, 0],
      outline: 0.015,
    });
    add(UNIT_SPHERE, cream, { scale: [0.16, 0.12, 0.14], position: [0, 0.54, 0.02], outline: 0.018 });
    add(UNIT_SPHERE, cream, { scale: [0.12, 0.1, 0.11], position: [0.06, 0.63, 0], outline: 0.016 });
    add(UNIT_SPHERE, cream, { scale: [0.09, 0.08, 0.09], position: [-0.04, 0.7, 0], outline: 0.014 });
    motion.set(group, t => {
      jelly.scale.x = 0.72 + 0.035 * Math.sin(t * 6);
      jelly.scale.y = 0.6 - 0.035 * Math.sin(t * 6);
      group.rotation.z = 0.05 * Math.sin(t * 6);
    });
    add(UNIT_SPHERE, cherry, { scale: [0.13, 0.13, 0.13], position: [0.02, 0.83, 0.04], outline: 0.02 });
    add(UNIT_CAPSULE, stem, {
      scale: [0.045, 0.18, 0.045],
      position: [0.05, 0.98, 0.03],
      rotation: [0.2, 0, -0.35],
      outline: 0.01,
      castShadow: false,
    });
    return { group, mats, halo: null };
  }

  if (id === 'cushion') {
    const velvet = track(freshNimbusMat(0xb5223e, { emissive: 0x3a0814 }), 1);
    const velvetDeep = track(freshNimbusMat(0x7a1228, { emissive: 0x24040a }), 1);
    const gold = track(freshNimbusMat(0xffd55a, { emissive: 0x5c3a00 }), 1);
    const brass = track(freshNimbusMat(0xc9952e, { emissive: 0x3a2606 }), 1);

    const pillow = new THREE.Group();
    group.add(pillow);
    add(
      NIMBUS_LOBE_MAIN_GEO,
      velvet,
      { scale: [2.0, 0.78, 1.04], outline: 0.026 },
      pillow,
    );
    add(
      CUSHION_PIPING_GEO,
      gold,
      { outline: false, castShadow: false },
      pillow,
    );

    for (const side of [-1, 1] as const) {
      const dimple = add(
        UNIT_SPHERE,
        velvetDeep,
        {
          scale: [0.19, 0.17, 0.06],
          position: [0, 0.04, side * 0.445],
          outline: false,
          castShadow: false,
        },
        pillow,
      );
      dimple.receiveShadow = false;
      const button = add(
        UNIT_SPHERE,
        brass,
        {
          scale: [0.075, 0.075, 0.04],
          position: [0, 0.04, side * 0.505],
          outline: 0.01,
          castShadow: false,
        },
        pillow,
      );
      button.receiveShadow = false;
    }

    const tassels: THREE.Group[] = [];
    const corners: [number, number][] = [
      [-0.78, -0.2],
      [0.78, -0.2],
      [-0.78, 0.2],
      [0.78, 0.2],
    ];
    for (const [x, z] of corners) {
      const tassel = new THREE.Group();
      tassel.position.set(x, -0.11, z);
      add(UNIT_SPHERE, gold, {
        scale: [0.06, 0.06, 0.06],
        outline: 0.01,
        castShadow: false,
      }, tassel);
      add(UNIT_CYL_12, brass, {
        scale: [0.022, 0.16, 0.022],
        position: [0, -0.09, 0],
        outline: 0.008,
        castShadow: false,
      }, tassel);
      add(UNIT_CONE_6, gold, {
        scale: [0.075, 0.2, 0.075],
        position: [0, -0.25, 0],
        outline: 0.012,
        castShadow: false,
      }, tassel);
      group.add(tassel);
      tassels.push(tassel);
    }

    motion.set(group, t => {
      const breath = Math.sin(t * 2.4);
      pillow.scale.set(1 - 0.01 * breath, 1 + 0.025 * breath, 1);
      tassels.forEach((tassel, i) => {
        const phase = i * 1.7;
        tassel.rotation.z = 0.16 * Math.sin(t * 2.9 + phase);
        tassel.rotation.x = 0.1 * Math.sin(t * 2.4 + phase * 0.7);
      });
    });
    return { group, mats, halo: null };
  }

  // ufo
  const chrome = track(freshNimbusMat(0xcfd8e4, { emissive: 0x3a4654 }), 1);
  const darkChrome = track(freshNimbusMat(0x7f8ea3, { emissive: 0x1e2732 }), 1);
  const glass = track(freshNimbusMat(0x5ef2ff, { emissive: 0x1a6b7a, opacity: 0.58 }), 0.58);
  const gold = track(freshNimbusMat(0xffd24a, { emissive: 0x5c3a00 }), 1);
  const magenta = track(freshNimbusMat(0xff42a1, { emissive: 0x5a1240 }), 1);
  const beamColor = 0x5ef2ff;
  const beam = freshNimbusMat(beamColor, {
    emissive: 0x1a6b7a,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  track(beam, 0.24);
  const beamMesh = add(BEAM_GEO, beam, {
    position: [0, -0.36, 0],
    outline: false,
    castShadow: false,
  });
  beamMesh.receiveShadow = false;
  const lights: THREE.Mesh[] = [];
  add(FRUSTUM_HULL_GEO, darkChrome, { position: [0, -0.03, 0], outline: 0.024 });
  add(FRUSTUM_TOP_GEO, chrome, { position: [0, 0.09, 0], outline: 0.024 });
  add(UNIT_TORUS, chrome, {
    scale: [0.93, 0.93, 0.42],
    position: [0, 0.04, 0],
    rotation: [Math.PI / 2, 0, 0],
    outline: 0.02,
  });
  add(UNIT_SPHERE, glass, {
    scale: [0.36, 0.3, 0.34],
    position: [0, 0.24, 0],
    outline: 0.018,
  });
  add(UNIT_TORUS, chrome, {
    scale: [0.36, 0.36, 0.35],
    position: [0, 0.16, 0],
    rotation: [Math.PI / 2, 0, 0],
    outline: 0.014,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const mat = i % 2 === 0 ? gold : magenta;
    const beacon = add(UNIT_SPHERE, mat, {
      scale: [0.075, 0.075, 0.075],
      position: [Math.cos(a) * 0.78, 0.015, Math.sin(a) * 0.4],
      outline: 0.012,
      castShadow: false,
    });
    beacon.receiveShadow = false;
    lights.push(beacon);
  }
  motion.set(group, t => {
    beamMesh.scale.x = 1 + Math.sin(t * 4) * 0.19;
    lights.forEach((light, i) => {
      const a = i * Math.PI / 3 + t * 2;
      light.position.set(Math.cos(a) * 0.84, 0.015, Math.sin(a) * 0.75);
      light.scale.setScalar(0.09 + 0.035 * Math.sin(a));
    });
  });
  return { group, mats, halo: null };
}

// ------------------------------------------------------------------ Halo Tether skin models

export interface TetherAnchorModel {
  readonly root: THREE.Group;
  readonly spinParts: THREE.Object3D[];
  readonly auraMesh?: THREE.Mesh;
}

type TetherFreshMatOpts = {
  emissive?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
};

function freshTetherToon(color: number, opts: TetherFreshMatOpts = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    emissive: opts.emissive ?? 0x000000,
    gradientMap: toonRamp,
    transparent: opts.transparent ?? true,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
    side: opts.side ?? THREE.FrontSide,
  });
}

function freshTetherBasic(color: number, opts: TetherFreshMatOpts = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opts.transparent ?? true,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? (opts.opacity === undefined || opts.opacity >= 1),
    side: opts.side ?? THREE.FrontSide,
  });
}

/**
 * Builds the spinning 3D visual head for one Halo Tether anchor skin.
 * Geometries are shared module-level buffers; materials are fresh per model so the owning
 * TetherView / TitleScene preview can dispose them without touching cached toon materials.
 */
export function makeTetherAnchorModel(
  skinId: TetherSkinId,
  powerFxId: PowerFxId = 'classic',
): TetherAnchorModel {
  const root = new THREE.Group();
  root.name = `tetherSkin:${skinId}`;
  root.rotation.x = 0.45;

  const spinner = new THREE.Group();
  spinner.name = 'tetherSpinner';
  spinner.userData.spinDir = 1;
  root.add(spinner);
  const spinParts: THREE.Object3D[] = [spinner];
  let auraMesh: THREE.Mesh | undefined;

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    opts: {
      position?: readonly [number, number, number];
      rotation?: readonly [number, number, number];
      scale?: readonly [number, number, number];
      name?: string;
    } = {},
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (opts.position) mesh.position.set(...opts.position);
    if (opts.rotation) mesh.rotation.set(...opts.rotation);
    if (opts.scale) mesh.scale.set(...opts.scale);
    if (opts.name) mesh.name = opts.name;
    parent.add(mesh);
    return mesh;
  };

  const addAura = (mat: THREE.MeshBasicMaterial) => {
    const auraGroup = new THREE.Group();
    auraGroup.name = 'tetherAuraGroup';
    auraGroup.userData.spinDir = -1;
    auraMesh = add(auraGroup, TETHER_AURA_GEO, mat, { name: 'tetherAuraDisc' });
    root.add(auraGroup);
    spinParts.push(auraGroup);
  };

  if (skinId === 'classic') {
    const recipe = getPowerFxRecipe(powerFxId).nimbus;
    const haloMat = freshTetherToon(recipe.halo, { emissive: recipe.haloEmissive });
    add(spinner, TETHER_HALO_GEO, haloMat, { name: 'tetherHaloRing' });
    addAura(freshTetherBasic(recipe.ring, { opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }));
    return { root, spinParts, auraMesh };
  }

  if (skinId === 'vine') {
    const vineMat = freshTetherToon(0x2da85c, { emissive: 0x0a3a1c });
    const leafMat = freshTetherToon(0x38bf6a, { emissive: 0x0c4a24 });
    const petalMat = freshTetherToon(0xff5e7e, { emissive: 0x4a1024 });
    const centerMat = freshTetherToon(0xffd24a, { emissive: 0x6b4100 });
    add(spinner, TETHER_HALO_GEO, vineMat, { name: 'tetherVineRing' });
    for (let i = 0; i < 3; i++) {
      add(spinner, TETHER_TWIST_GEO, leafMat, {
        rotation: [0, 0, (i * Math.PI) / 3],
        position: [0, 0, i === 1 ? 0.05 : -0.03],
        scale: [0.99, 0.99, 0.8],
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      add(spinner, TETHER_LEAF_GEO, leafMat, {
        position: [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.11],
        rotation: [0, 0, a - Math.PI / 2],
        scale: [0.9, 0.95, 0.7],
      });
    }
    for (const [x, y] of [[-0.3, 0.28], [0.31, -0.27]] as const) {
      const blossom = new THREE.Group();
      blossom.position.set(x, y, 0.13);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        add(blossom, TETHER_PETAL_GEO, petalMat, {
          position: [Math.sin(a) * 0.075, Math.cos(a) * 0.075, 0],
          rotation: [0, 0, -a],
          scale: [0.8, 1.15, 0.32],
        });
      }
      add(blossom, TETHER_BLOSSOM_CENTER_GEO, centerMat, { position: [0, 0, 0.035], scale: [1, 1, 0.6] });
      spinner.add(blossom);
    }
    return { root, spinParts, auraMesh };
  }

  if (skinId === 'lasso') {
    const ropeMat = freshTetherToon(0xd8a45c, { emissive: 0x3a230a });
    const darkRopeMat = freshTetherToon(0x8f5c2a, { emissive: 0x241204 });
    const brassMat = freshTetherToon(0xffd44a, { emissive: 0x5c3a00 });
    add(spinner, TETHER_HALO_GEO, ropeMat, { name: 'tetherLassoRope' });
    for (let i = 0; i < 3; i++) {
      add(spinner, TETHER_ROPE_WRAP_GEO, darkRopeMat, {
        rotation: [0, 0, (i * Math.PI) / 3 + 0.2],
        position: [0, 0, -0.05 + i * 0.05],
        scale: [0.98 + (i % 2) * 0.05, 0.98 + (i % 2) * 0.05, 0.7],
      });
    }
    add(spinner, TETHER_KNOT_GEO, brassMat, {
      position: [0.42, 0.02, 0.12],
      rotation: [0.4, 0.3, 0.2],
      scale: [1.05, 1.05, 0.85],
      name: 'tetherLassoKnot',
    });
    add(spinner, TETHER_TAIL_GEO, darkRopeMat, {
      position: [0.54, -0.23, 0.09],
      rotation: [0, 0, -0.58],
      scale: [0.9, 1, 0.9],
    });
    return { root, spinParts, auraMesh };
  }

  if (skinId === 'plasma') {
    const metalMat = freshTetherToon(0x23263d, { emissive: 0x0a0d1c });
    const cyanMat = freshTetherBasic(0x38f2ff);
    const magentaMat = freshTetherBasic(0xff3ec8);
    add(spinner, TETHER_OCT_RING_GEO, metalMat, {
      rotation: [0, 0, Math.PI / 8],
      name: 'tetherPlasmaRing',
    });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      add(spinner, TETHER_EMITTER_GEO, i % 2 === 0 ? cyanMat : magentaMat, {
        position: [Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0.06],
        rotation: [0, 0, a + Math.PI / 2],
        scale: [1, 1, 0.9],
      });
    }
    addAura(freshTetherBasic(0x38f2ff, { opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    return { root, spinParts, auraMesh };
  }

  if (skinId === 'velvetRope') {
    const brassMat = freshTetherToon(0xd9a441, { emissive: 0x5c3a00 });
    const goldMat = freshTetherToon(0xffd45c, { emissive: 0x6b4100 });
    const crimsonMat = freshTetherToon(0xb01f3d, { emissive: 0x4a0a1a });
    add(spinner, TETHER_HALO_GEO, brassMat, { name: 'tetherVelvetRopeRing' });
    for (let i = 0; i < 3; i++) {
      add(spinner, TETHER_TWIST_GEO, crimsonMat, {
        rotation: [0, 0, (i * Math.PI) / 3],
        position: [0, 0, -0.04 + i * 0.04],
        scale: [0.97, 0.97, 0.95],
      });
    }
    add(spinner, TETHER_ROPE_WRAP_GEO, goldMat, {
      rotation: [0, 0, 0.3],
      scale: [0.98, 0.98, 0.72],
      name: 'tetherVelvetGoldClasp',
    });
    for (const [x, y] of [[-0.42, 0], [0.42, 0]] as const) {
      add(spinner, TETHER_KNOT_GEO, goldMat, {
        position: [x, y, 0.1],
        rotation: [0.4, 0.3, 0.2],
        scale: [0.58, 0.58, 0.58],
        name: 'tetherVelvetGoldFinial',
      });
    }
    add(spinner, TETHER_KNOT_GEO, brassMat, {
      position: [0, 0.42, 0.12],
      rotation: [0.2, 0.4, 0.1],
      scale: [0.72, 0.72, 0.72],
      name: 'tetherVelvetStanchionCap',
    });
    addAura(freshTetherBasic(0xb01f3d, { opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    return { root, spinParts, auraMesh };
  }

  // candy
  const pinkMat = freshTetherToon(0xff6ba8, { emissive: 0x4a122d });
  const creamMat = freshTetherToon(0xfffbf4, { emissive: 0x4a443a });
  const mintMat = freshTetherToon(0x6ee8ff, { emissive: 0x0b4a5c });
  const yellowMat = freshTetherToon(0xffe052, { emissive: 0x5c4200 });
  const candyMats = [pinkMat, creamMat, mintMat];
  for (let i = 0; i < 8; i++) {
    add(spinner, TETHER_CANDY_SEGMENT_GEO, candyMats[i % 3], {
      rotation: [0, 0, (i * Math.PI) / 4],
    });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.25;
    add(spinner, TETHER_SPRINKLE_GEO, i % 3 === 0 ? yellowMat : candyMats[i % 3], {
      position: [Math.cos(a) * 0.6, Math.sin(a) * 0.6, i % 2 === 0 ? 0.11 : -0.08],
      rotation: [a, a * 0.5, a],
      scale: [0.95, 0.95, 0.55],
    });
  }
  addAura(freshTetherBasic(0xff6ba8, { opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
  return { root, spinParts, auraMesh };
}
