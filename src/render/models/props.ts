import * as THREE from 'three';
import type { LevelVisualTheme } from '../../sim/level';
import { outline, part, toon, toonVertexColors } from '../materials';
import { cloneAsset, type AssetId } from '../assets';
import { getTheme } from '../themes';
import { COLORS, facet, snowPart, SNOW_LUMP, type DecorStyle } from './shared';

// ------------------------------------------------------------------ Trees, rocks & snow

/**
 * Trees. 'pine' and 'birch' grow in the meadow, 'alpine' pines higher up, 'frosted' pines (with a snowy tip)
 * and bare 'dead' trees on the ridge.
 */
export function makeTree(
  scale: number,
  hue: number,
  kind: 'pine' | 'alpine' | 'frosted' | 'birch' | 'dead' = 'pine',
  variant = 0,
  style?: DecorStyle,
  theme: LevelVisualTheme = 'sunny',
) {
  const sc = getTheme(theme).scenery;
  const pines: AssetId[] = ['pine1', 'pine2', 'pine3'];
  const assetId: AssetId = kind === 'birch' ? 'birch' : kind === 'dead' ? 'deadTree' : pines[variant % pines.length];
  const colorIdx = Math.abs(Math.floor(hue * 100) + variant);
  const palette =
    kind === 'frosted' ? sc.frostedPinePalette : kind === 'alpine' ? sc.alpinePinePalette : sc.pinePalette;
  const materialOverrides: Record<string, { color?: number; emissive?: number }> | undefined =
    kind === 'pine' || kind === 'alpine' || kind === 'frosted'
      ? { Green: { color: palette[colorIdx % palette.length] } }
      : kind === 'birch'
        ? {
            Green: { color: sc.birchPalette[colorIdx % sc.birchPalette.length] },
            DarkGreen: { color: sc.birchDarkColor },
          }
        : undefined;

  const model = cloneAsset(assetId, {
    height: (kind === 'dead' ? 2.6 : 3.0) * scale,
    baked: true,
    outline: style?.outline ?? 0.022,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides,
  });
  if (model) {
    if (kind === 'frosted' || (sc.snowTipAlpine && kind === 'alpine') || (sc.snowCoveredProps && kind !== 'dead')) {
      addSnowTip(model, style);
    }
    return model;
  }

  const g = new THREE.Group();
  const trunk = part(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 7), COLORS.wood, {
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  trunk.position.y = 0.4;
  g.add(trunk);
  const leaf = new THREE.Color().setHSL(hue, 0.5, 0.36).getHex();
  for (let i = 0; i < 3; i++) {
    const cone = part(new THREE.ConeGeometry(0.75 - i * 0.18, 0.9, 7), leaf, {
      outline: style?.outline ?? 0.03,
      ink: style?.ink,
      castShadow: style?.castShadow,
    });
    cone.position.y = 0.95 + i * 0.5;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

/** A rock. `tone` recolours the stone itself (drier, paler rock higher up). */
export function makeRock(
  scale: number,
  mossy = false,
  variant = 0,
  tone?: number,
  style?: DecorStyle,
  theme: LevelVisualTheme = 'sunny',
) {
  // Rock_1 / Rock_Moss_1 are taller standing stones; widen them slightly so they read as grounded crags.
  const tall = variant % 3 === 0;
  const assetId: AssetId = mossy ? (tall ? 'rockMoss1' : 'rockMoss4') : tall ? 'rock1' : 'rock3';
  const overrides: Record<string, { color?: number }> = {};
  if (mossy) overrides.Green = { color: getTheme(theme).scenery.mossColor };
  if (tone !== undefined) overrides.Rock = { color: tone };
  const model = cloneAsset(assetId, {
    height: (tall ? 0.72 : 0.92) * scale,
    scaleXYZ: tall ? [1.45, 1, 1.35] : [1, 1, 1],
    baked: true,
    outline: style?.outline ?? 0.022,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides: overrides,
  });
  if (model) return model;

  const mesh = part(facet(new THREE.DodecahedronGeometry(0.5, 0)), tone ?? COLORS.rock, {
    outline: style?.outline ?? 0.03,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  mesh.scale.set(scale * 1.3, scale * 0.8, scale);
  mesh.position.y = scale * 0.25;
  const grp = new THREE.Group();
  grp.add(mesh);
  return grp;
}

/** A pale frosted rock with a cap of snow on top (the high ridge). */
export function makeSnowyRock(scale: number, variant = 0, style?: DecorStyle) {
  const rock = makeRock(scale, false, variant, 0xb4bcc8, style);
  const box = new THREE.Box3().setFromObject(rock);
  const size = box.getSize(new THREE.Vector3());
  const cap = snowPart(SNOW_LUMP, 0.02, style);
  cap.scale.set(size.x * 0.42, size.y * 0.2, size.z * 0.4);
  cap.position.set((box.min.x + box.max.x) / 2, box.max.y - size.y * 0.1, (box.min.z + box.max.z) / 2);
  rock.add(cap);
  return rock;
}

/** A low drift of snow, half buried in the ground. */
export function makeSnowDrift(scale: number, style?: DecorStyle) {
  const g = new THREE.Group();
  const drift = snowPart(SNOW_LUMP, 0.02, style);
  drift.scale.set(0.9 * scale, 0.28 * scale, 0.6 * scale);
  g.add(drift);
  const lump = snowPart(SNOW_LUMP, 0.02, style);
  lump.scale.set(0.45 * scale, 0.2 * scale, 0.4 * scale);
  lump.position.set(0.6 * scale, 0, 0.15 * scale);
  g.add(lump);
  return g;
}

/** Build a 2-segment arched, center-folded low-poly tropical frond extending along +X from origin. */
function makeArchedFrondGeo(length: number, width: number, archHeight: number, droop: number): THREE.BufferGeometry {
  // Cross-sections at root (0), mid-arch (0.48), and tapered tip (1.0), folded along a central ridge for cel shading.
  const x0 = 0;
  const x1 = length * 0.48;
  const x2 = length;
  const y0 = 0;
  const y1 = archHeight;
  const y2 = -droop;
  const hw0 = width * 0.22;
  const hw1 = width * 0.5;
  const ridge = width * 0.14;
  const thick = 0.045;

  const verts = [
    // Top-left & top-right halves: root -> mid
    x0, y0 + ridge, 0,  x1, y1 + ridge, 0,  x1, y1, -hw1,
    x0, y0 + ridge, 0,  x1, y1, -hw1,       x0, y0, -hw0,
    x0, y0 + ridge, 0,  x0, y0, hw0,        x1, y1, hw1,
    x0, y0 + ridge, 0,  x1, y1, hw1,        x1, y1 + ridge, 0,
    // Top-left & top-right halves: mid -> drooping tip
    x1, y1 + ridge, 0,  x2, y2, 0,          x1, y1, -hw1,
    x1, y1 + ridge, 0,  x1, y1, hw1,        x2, y2, 0,
    // Subtle underside faces so low-angle silhouettes and inverted-hull outlines stay watertight.
    x0, y0 - thick, 0,  x1, y1, -hw1,       x1, y1 - thick, 0,
    x0, y0 - thick, 0,  x0, y0, -hw0,       x1, y1, -hw1,
    x0, y0 - thick, 0,  x1, y1 - thick, 0,  x1, y1, hw1,
    x0, y0 - thick, 0,  x1, y1, hw1,        x0, y0, hw0,
    x1, y1 - thick, 0,  x1, y1, -hw1,       x2, y2, 0,
    x1, y1 - thick, 0,  x2, y2, 0,          x1, y1, hw1,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

// Shared unit geometries for glacial & volcanic exclusive backdrop props (baked cleanly into chunks).
const ICE_SPIRE_GEO = facet(new THREE.ConeGeometry(0.42, 1.85, 5));
const SKI_FENCE_POST_GEO = new THREE.BoxGeometry(0.11, 1.05, 0.11);
const SKI_FENCE_RAIL_GEO = new THREE.BoxGeometry(1.38, 0.11, 0.06);
const PALM_TRUNK_GEO = new THREE.CylinderGeometry(0.105, 0.14, 0.64, 6);
const PALM_FROND_GEO = makeArchedFrondGeo(1.48, 0.56, 0.3, 0.24);
const COCONUT_GEO = new THREE.SphereGeometry(0.11, 6, 5);
const FERN_FROND_GEO = makeArchedFrondGeo(0.96, 0.44, 0.26, 0.1);
const BASALT_HEX_GEO = new THREE.CylinderGeometry(0.24, 0.27, 1, 6);
const CHARRED_STUMP_GEO = facet(new THREE.CylinderGeometry(0.18, 0.27, 0.72, 7));
const EMBER_ACCENT_GEO = new THREE.DodecahedronGeometry(0.1, 0);

/** A jagged cluster of faceted glacial teal-cyan crystal spires (Mt. Wipeout Acts 2–3). */
export function makeIceSpire(scale: number, variant = 0, style?: DecorStyle) {
  const g = new THREE.Group();
  const opts = {
    outline: style?.outline ?? 0.018,
    ink: style?.ink,
    castShadow: style?.castShadow ?? true,
    emissive: 0x163848,
  };
  const mainColor = variant % 2 === 0 ? 0x6cd8f0 : 0x58c4e4;
  const sideColor = variant % 2 === 0 ? 0xaef1ff : 0x8be4f8;

  const main = part(ICE_SPIRE_GEO, mainColor, opts);
  main.scale.set(1.0, 1.15 + (variant % 3) * 0.18, 0.85);
  main.position.set(0, 0.9 * main.scale.y, 0);
  main.rotation.set(0.06, variant * 1.1, (variant % 2 === 0 ? 1 : -1) * 0.12);
  g.add(main);

  const sideA = part(ICE_SPIRE_GEO, sideColor, { ...opts, castShadow: false });
  sideA.scale.set(0.68, 0.78, 0.62);
  sideA.position.set(-0.46, 0.64, 0.18);
  sideA.rotation.set(-0.1, variant * 0.7 + 0.5, 0.36);
  g.add(sideA);

  const sideB = part(ICE_SPIRE_GEO, sideColor, { ...opts, castShadow: false });
  sideB.scale.set(0.56, 0.62, 0.54);
  sideB.position.set(0.42, 0.52, -0.12);
  sideB.rotation.set(0.08, variant * 1.3 + 1.2, -0.34);
  g.add(sideB);

  g.scale.setScalar(scale);
  return g;
}

/** A snow-drifted wooden ski-resort trail fence section (Mt. Wipeout Act 1). */
export function makeSkiFence(scale: number, style?: DecorStyle) {
  const g = new THREE.Group();
  const opts = {
    outline: style?.outline ?? 0.016,
    ink: style?.ink,
    castShadow: style?.castShadow ?? true,
  };
  for (const [px, rz] of [
    [-0.52, 0.08],
    [0.54, -0.12],
  ] as const) {
    const post = part(SKI_FENCE_POST_GEO, 0x7b563a, opts);
    post.position.set(px, 0.48, 0);
    post.rotation.z = rz;
    g.add(post);
  }
  const topRail = part(SKI_FENCE_RAIL_GEO, 0x9c6e49, { ...opts, castShadow: false });
  topRail.position.set(0, 0.76, 0.06);
  topRail.rotation.z = -0.06;
  const botRail = part(SKI_FENCE_RAIL_GEO, 0x8b613f, { ...opts, castShadow: false });
  botRail.position.set(0.02, 0.42, 0.06);
  botRail.rotation.z = 0.04;
  const snowCap = snowPart(SNOW_LUMP, 0.014, { ...style, castShadow: false });
  snowCap.scale.set(0.62, 0.11, 0.18);
  snowCap.position.set(0, 0.84, 0.06);
  snowCap.rotation.z = -0.06;
  g.add(topRail, botRail, snowCap);
  g.scale.setScalar(scale);
  return g;
}

/** A curved tropical palm tree with ringed trunk, arched emerald fronds, and coconuts (Mt. Sizzle Acts 1–2). */
export function makePalmTree(scale: number, variant = 0, style?: DecorStyle) {
  const g = new THREE.Group();
  const opts = {
    outline: style?.outline ?? 0.018,
    ink: style?.ink,
    castShadow: style?.castShadow ?? true,
  };
  const leanDir = variant % 2 === 0 ? 1 : -1;
  const trunkColors = [0x8c623d, 0x785132];
  let cx = 0;
  let cy = 0;
  let tilt = 0;
  for (let i = 0; i < 4; i++) {
    const segScale = 1 - i * 0.09;
    const segH = 0.62 * segScale;
    tilt += leanDir * (0.075 + i * 0.025);
    const seg = part(PALM_TRUNK_GEO, trunkColors[i % 2], opts);
    seg.scale.set(segScale, segScale, segScale);
    seg.position.set(cx + Math.sin(tilt) * segH * 0.5, cy + Math.cos(tilt) * segH * 0.5, 0);
    seg.rotation.z = -tilt;
    g.add(seg);
    cx += Math.sin(tilt) * segH * 0.92;
    cy += Math.cos(tilt) * segH * 0.92;
  }

  const frondPalette = [0x28a85e, 0x38bf6a, 0x1e874e];
  const frondCount = 6 + (variant % 2);
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + variant * 0.6;
    const frond = part(PALM_FROND_GEO, frondPalette[(i + variant) % frondPalette.length], {
      ...opts,
      outline: style?.outline ?? 0.016,
      castShadow: i < 4 && (style?.castShadow ?? true),
    });
    const fLen = 0.88 + (i % 3) * 0.14;
    frond.scale.set(fLen, 0.92 + (i % 2) * 0.16, 0.95);
    const pivot = new THREE.Group();
    pivot.position.set(cx, cy + 0.04, 0);
    pivot.rotation.y = yaw;
    frond.rotation.z = 0.14 - (i % 2) * 0.14;
    pivot.add(frond);
    g.add(pivot);
  }

  const coconutCount = 2 + (variant % 2);
  for (let i = 0; i < coconutCount; i++) {
    const ang = (i / coconutCount) * Math.PI * 2 + variant * 0.8;
    const nut = part(COCONUT_GEO, 0x5c3820, { ...opts, outline: style?.outline ?? 0.012, castShadow: false });
    nut.position.set(cx + Math.cos(ang) * 0.16, cy - 0.12, Math.sin(ang) * 0.16);
    g.add(nut);
  }

  g.scale.setScalar(scale);
  return g;
}

/** A lush radial rosette of drooping faceted tropical fronds (Mt. Sizzle Act 1 understory). */
export function makeJungleFern(scale: number, variant = 0, style?: DecorStyle) {
  const g = new THREE.Group();
  const opts = {
    outline: style?.outline ?? 0.015,
    ink: style?.ink,
    castShadow: style?.castShadow ?? false,
  };
  const colors = [0x1f9454, 0x32b868];
  const count = 6 + (variant % 2);
  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + variant * 0.5;
    const frond = part(FERN_FROND_GEO, colors[(i + variant) % 2], opts);
    const fLen = 0.78 + (i % 3) * 0.14;
    frond.scale.set(fLen, 0.95 + (i % 2) * 0.15, 0.9);
    const pivot = new THREE.Group();
    pivot.position.y = 0.05;
    pivot.rotation.y = yaw;
    frond.rotation.z = 0.28 - (i % 2) * 0.16;
    pivot.add(frond);
    g.add(pivot);
  }
  g.scale.setScalar(scale);
  return g;
}

/** A staggered cluster of 3–4 hexagonal vertical dark basalt pillars, with optional ember crevice on odd variants. */
export function makeBasaltColumn(scale: number, variant = 0, style?: DecorStyle) {
  const g = new THREE.Group();
  const opts = {
    outline: style?.outline ?? 0.018,
    ink: style?.ink,
    castShadow: style?.castShadow ?? true,
  };
  const pillars: readonly [number, number, number, number, number][] = [
    [0, 1.55 + (variant % 3) * 0.2, 0, 1.0, 0x3e363e],
    [-0.36, 1.05 + ((variant + 1) % 3) * 0.16, 0.18, 0.85, 0x4f444c],
    [0.36, 0.88 + ((variant + 2) % 3) * 0.15, -0.14, 0.8, 0x3e363e],
    [0.14, 0.58, 0.3, 0.72, 0x4f444c],
  ];
  const count = variant % 3 === 0 ? 3 : 4;
  for (let i = 0; i < count; i++) {
    const [px, h, pz, r, col] = pillars[i];
    const colMesh = part(BASALT_HEX_GEO, col, { ...opts, castShadow: i < 2 && (style?.castShadow ?? true) });
    colMesh.scale.set(r, h, r);
    colMesh.position.set(px, h * 0.5, pz);
    colMesh.rotation.y = i * 0.5 + variant * 0.3;
    g.add(colMesh);
  }
  // Odd variants (used on Act 3 Molten Caldera) get a subtle glowing ember crevice tucked between pillars.
  if (variant % 2 === 1) {
    const ember = part(EMBER_ACCENT_GEO, 0xff7a24, {
      outline: false,
      castShadow: false,
      emissive: 0xc83e0c,
    });
    ember.scale.set(1.2, 0.65, 1.2);
    ember.position.set(-0.08, 0.24, 0.24);
    g.add(ember);
  }
  g.scale.setScalar(scale);
  return g;
}

/** A singed charcoal broken trunk with a tiny glowing ember tip (Mt. Sizzle Acts 2–3). */
export function makeCharredStump(scale: number, style?: DecorStyle) {
  const g = new THREE.Group();
  const opts = {
    outline: style?.outline ?? 0.016,
    ink: style?.ink,
    castShadow: style?.castShadow ?? true,
  };
  const trunk = part(CHARRED_STUMP_GEO, 0x352c30, opts);
  trunk.position.y = 0.34;
  trunk.rotation.z = 0.08;
  g.add(trunk);

  const splinter = part(CHARRED_STUMP_GEO, 0x2a2226, { ...opts, castShadow: false });
  splinter.scale.set(0.42, 0.55, 0.42);
  splinter.position.set(-0.1, 0.66, 0.05);
  splinter.rotation.set(0.12, 0.4, 0.34);
  g.add(splinter);

  const ember = part(EMBER_ACCENT_GEO, 0xe0581b, {
    outline: false,
    castShadow: false,
    emissive: 0x8a2c0a,
  });
  ember.scale.set(0.75, 0.55, 0.75);
  ember.position.set(0.06, 0.72, 0.04);
  g.add(ember);

  g.scale.setScalar(scale);
  return g;
}

/** A white snowy tip on a pine, sized from the tree's own bounds. */
function addSnowTip(tree: THREE.Object3D, style?: DecorStyle) {
  const box = new THREE.Box3().setFromObject(tree);
  const size = box.getSize(new THREE.Vector3());
  const tip = snowPart(SNOW_TIP, 0.018, style);
  tip.scale.set(size.x * 0.13, size.y * 0.15, size.z * 0.13);
  tip.position.set((box.min.x + box.max.x) / 2, box.max.y - size.y * 0.08, (box.min.z + box.max.z) / 2);
  tree.add(tip);
}

const SNOW_TIP = facet(new THREE.ConeGeometry(1, 1, 7));

const BROADLEAF = {
  trunk: new THREE.CylinderGeometry(0.09, 0.15, 1, 7),
  branch: new THREE.CylinderGeometry(0.045, 0.07, 0.62, 6),
  canopy: facet(new THREE.IcosahedronGeometry(1, 1)),
};
const BROADLEAF_CANOPY_MAT = toonVertexColors();
const broadleafCanopyGeoCache = new Map<number, THREE.BufferGeometry>();

function getBroadleafCanopyGeo(hex: number): THREE.BufferGeometry {
  let geo = broadleafCanopyGeoCache.get(hex);
  if (!geo) {
    geo = BROADLEAF.canopy.clone();
    const col = new THREE.Color(hex);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    broadleafCanopyGeoCache.set(hex, geo);
  }
  return geo;
}

/** A round broadleaf (deciduous) tree for the meadow: a forked trunk under four two-tone faceted lobes. */
export function makeBroadleafTree(scale: number, variant = 0, style?: DecorStyle, theme: LevelVisualTheme = 'sunny') {
  const g = new THREE.Group();
  const outlineThickness = style?.outline ?? 0.022;
  const partOpts = { outline: outlineThickness, ink: style?.ink, castShadow: style?.castShadow };

  const trunk = part(BROADLEAF.trunk, 0x7a5232, partOpts);
  trunk.scale.y = 1.28;
  trunk.position.y = 0.64;
  g.add(trunk);

  const fork = part(BROADLEAF.branch, 0x7a5232, partOpts);
  const forkSide = variant % 2 === 0 ? 1 : -1;
  fork.position.set(forkSide * 0.2, 1.08, 0.02);
  fork.rotation.z = -forkSide * 0.58;
  g.add(fork);

  const pal = getTheme(theme).scenery.broadleafPalette;
  const base = new THREE.Color(pal[variant % pal.length]);
  const sunlit = base.clone().offsetHSL(-0.015, 0.05, 0.09).getHex();
  const shaded = base.clone().offsetHSL(0.02, -0.02, -0.08).getHex();
  const mid = base.getHex();
  // [x, y, z, rx, ry, rz, color] — slightly brighter upper-left crown and deeper lower-right lobe.
  const lobes: [number, number, number, number, number, number, number][] = [
    [-0.18, 2.02, 0.08, 0.56, 0.44, 0.52, sunlit],
    [0.06, 1.66, 0.0, 0.68, 0.54, 0.62, mid],
    [-0.46, 1.48, 0.14, 0.48, 0.39, 0.45, mid],
    [0.44, 1.46, -0.1, 0.52, 0.41, 0.48, shaded],
  ];
  lobes.forEach(([x, y, z, rx, ry, rz, color], i) => {
    const blob = new THREE.Mesh(getBroadleafCanopyGeo(color), BROADLEAF_CANOPY_MAT);
    blob.castShadow = partOpts.castShadow ?? true;
    blob.receiveShadow = true;
    if (partOpts.outline !== false) outline(blob, partOpts.outline ?? 0.035, partOpts.ink);
    blob.scale.set(rx, ry, rz);
    blob.rotation.set(i * 0.65 + variant * 0.9, i * 1.25, (i - 1.5) * 0.12);
    blob.position.set(x, y, z);
    g.add(blob);
  });
  g.scale.setScalar(scale);
  return g;
}

/** A bush. `color` is for drier, hardier bushes higher up. */
export function makeBush(scale: number, berries = false, color?: number, style?: DecorStyle) {
  const model = cloneAsset(berries ? 'bushBerries' : 'bush', {
    height: 0.85 * scale,
    baked: true,
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides: {
      Green: { color: color ?? (berries ? 0x3b8e46 : 0x4ca146) },
      Berry: { color: 0xe64545 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const s = part(new THREE.SphereGeometry(0.38 * scale, 10, 8), color ?? 0x4ca146, {
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  s.position.y = 0.3 * scale;
  g.add(s);
  return g;
}

/** A tuft of grass: green in the meadow, dry olive or frosted straw higher up. */
export function makeGrassTuft(scale: number, color = 0x5cb844) {
  const model = cloneAsset('grass', {
    height: 0.42 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    materialOverrides: { Green: { color } },
  });
  if (model) return model;
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.12 * scale, 0.35 * scale, 5), toon(color));
  c.position.y = 0.17 * scale;
  g.add(c);
  return g;
}

export function makeFlowers(scale: number, theme: LevelVisualTheme = 'sunny') {
  const fc = getTheme(theme).scenery.flowerColors;
  const model = cloneAsset('flowers', {
    height: 0.42 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    materialOverrides: {
      Green: { color: fc.green },
      Yellow: { color: fc.yellow },
      Cyan: { color: fc.cyan },
    },
  });
  if (model) return model;
  return makeGrassTuft(scale, fc.fallback);
}

export function makeLilypad(scale: number) {
  const model = cloneAsset('lilypad', {
    height: 0.16 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    receiveShadow: false,
    materialOverrides: {
      Green: { color: 0x4ca84a },
      Pink: { color: 0xff85a1 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * scale, 0.35 * scale, 0.04, 12), toon(0x4ca84a));
  g.add(disc);
  return g;
}

/**
 * A tree stump. Weathered grey-brown bark with a pale cut top and squat proportions: the model's own reddish
 * wood and height made it read as a little animal from a distance, which matters in a game about not chasing them.
 */
export function makeStump(scale: number, style?: DecorStyle) {
  const model = cloneAsset('stump', {
    height: 0.42 * scale,
    scaleXYZ: [1.3, 1, 1.3],
    baked: true,
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
    materialOverrides: {
      Wood: { color: 0x7c6f5e },
      LightWood: { color: 0xdcc69c },
      Green: { color: 0x5c9e44 },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const c = part(new THREE.CylinderGeometry(0.22 * scale, 0.28 * scale, 0.4 * scale, 8), 0x7c6f5e, {
    outline: style?.outline ?? 0.02,
    ink: style?.ink,
    castShadow: style?.castShadow,
  });
  c.position.y = 0.2 * scale;
  g.add(c);
  return g;
}

// ------------------------------------------------------------------ Camp props

/** Base-camp hiker tent in warm terracotta & cream so it reads cheerfully against the meadow. */
export function makeCampTent() {
  const model = cloneAsset('tent', {
    height: 2.0,
    baked: true,
    outline: 0.024,
    materialOverrides: {
      Green: { color: 0xe37c3b },
      LightGreen: { color: 0xf4c77b },
      DarkWood: { color: 0x7a4e2a },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const tent = part(new THREE.ConeGeometry(1.1, 1.8, 4), 0xe37c3b, { outline: 0.025 });
  tent.position.y = 0.9;
  g.add(tent);
  return g;
}

/** Base-camp bonfire (unbaked so its 'flame' child flickers each frame). */
export function makeCampfire() {
  const model = cloneAsset('bonfire', {
    height: 0.85,
    outline: 0.02,
  });
  if (model) return model;
  const g = new THREE.Group();
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 7), toon(0xffa62b, { emissive: 0xff6a00 }));
  flame.position.y = 0.35;
  flame.name = 'flame';
  g.add(flame);
  return g;
}

/** Base-camp hiker backpack propped beside the tent. */
export function makeCampPack() {
  const model = cloneAsset('backpack', {
    height: 0.72,
    baked: true,
    outline: 0.02,
    materialOverrides: {
      Green: { color: 0xd94b3d },
      LightGreen: { color: 0xf2b134 },
      Brown: { color: 0x7c4d2b },
    },
  });
  if (model) return model;
  const g = new THREE.Group();
  const b = part(new THREE.BoxGeometry(0.45, 0.6, 0.3), 0xd94b3d, { outline: 0.02 });
  b.position.y = 0.3;
  g.add(b);
  return g;
}

// ------------------------------------------------------------------ Clouds

const CLOUD_FALLBACK_PUFFS: readonly [x: number, y: number, geo: THREE.SphereGeometry][] = [
  [0, 0, new THREE.SphereGeometry(1, 12, 10)],
  [1.1, 0.3, new THREE.SphereGeometry(1.3, 12, 10)],
  [2.3, 0, new THREE.SphereGeometry(0.95, 12, 10)],
  [1.2, -0.3, new THREE.SphereGeometry(0.9, 12, 10)],
];

export function makeCloud(scale: number, variant = 0) {
  const model = cloneAsset(variant % 2 === 0 ? 'cloud1' : 'cloud2', {
    height: 1.55 * scale,
    groundBase: false,
    outline: false,
    castShadow: false,
    receiveShadow: false,
    tint: 0xffffff,
    emissive: 0x9ab0c4,
  });
  if (model) return model;

  const g = new THREE.Group();
  const mat = toon(0xffffff, { emissive: 0x8fa6b8 });
  for (const [x, y, geo] of CLOUD_FALLBACK_PUFFS) {
    const s = new THREE.Mesh(geo, mat);
    s.position.set(x, y, 0);
    g.add(s);
  }
  g.scale.setScalar(scale);
  return g;
}
