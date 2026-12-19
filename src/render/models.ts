import * as THREE from 'three';
import { outline, part, toon } from './materials';
import { cloneAsset, cloneRawAsset, type AssetId } from './assets';

// 3D models for the bear, boulders and props (Gary's is in gary-model.ts). They clone preloaded CC0
// glTF assets synchronously and fall back to primitives if an asset fails to load.

export const COLORS = {
  bear: 0x7a4b2a,
  bearLight: 0xc89b6d,
  rock: 0x8c8073,
  rockDark: 0x6e655b,
  grass: 0x6fbf4a,
  wood: 0x8a5a2b,
  gold: 0xffc93c,
  ink: 0x1b1d2b,
};

/** Faceted low-poly look: every triangle gets its own flat normal. */
function facet(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ Bear

export interface BearRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  eyes: THREE.Mesh[];
}

// Every bear's eyes are the same shape, so they share them (each climb makes new bears, and their own eyes
// used to stay on the GPU).
const BEAR_EYE = new THREE.SphereGeometry(0.06, 10, 8);
const BEAR_PUPIL = new THREE.SphereGeometry(0.032, 8, 6);

/** A big friendly-looking bear, built facing +x. Body size matches the 74x44 px physics box. */
export function makeBear(): BearRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const raw = cloneRawAsset('bear');
  if (raw) {
    const scale = 0.96;
    const rigWrap = new THREE.Group();
    rigWrap.scale.setScalar(scale);
    rigWrap.position.y = -0.56;
    body.add(rigWrap);

    const torso = raw.getObjectByName('torso');
    const headMesh = raw.getObjectByName('head');
    const legNames = ['legFL', 'legFR', 'legBL', 'legBR'];
    const legMeshes = legNames.map((n) => raw.getObjectByName(n));

    if (torso && headMesh && legMeshes.every(Boolean)) {
      const styleMesh = (obj: THREE.Object3D, thickness: number) => {
        obj.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || m.name === 'outline') return;
          m.castShadow = true;
          m.receiveShadow = true;
          outline(m, thickness / scale);
        });
      };

      styleMesh(torso, 0.026);
      rigWrap.add(torso);

      const head = new THREE.Group();
      head.position.copy(headMesh.position);
      headMesh.position.set(0, 0, 0);
      styleMesh(headMesh, 0.024);
      head.add(headMesh);
      rigWrap.add(head);

      // Expressive cartoon eyes mounted on the head so scared bulging reads clearly from side-on.
      const eyes: THREE.Mesh[] = [];
      for (const z of [-0.21, 0.05]) {
        const eye = part(BEAR_EYE, 0xffffff, { outline: 0.014 });
        eye.position.set(0.27, 0.11, z);
        const pupil = new THREE.Mesh(BEAR_PUPIL, toon(COLORS.ink));
        pupil.position.set(0.044, 0, z > 0 ? 0.012 : -0.012);
        eye.add(pupil);
        head.add(eye);
        eyes.push(eye);
      }

      const legs: THREE.Group[] = [];
      for (const lm of legMeshes) {
        const pivot = new THREE.Group();
        pivot.position.copy(lm!.position);
        lm!.position.set(0, 0, 0);
        styleMesh(lm!, 0.022);
        pivot.add(lm!);
        rigWrap.add(pivot);
        legs.push(pivot);
      }

      return { root, body, head, legs, eyes };
    }
  }

  // Primitive fallback if bear.glb failed to load.
  const torso = part(new THREE.SphereGeometry(0.5, 20, 14), COLORS.bear, { outline: 0.04 });
  torso.scale.set(1.75, 1.0, 1.0);
  torso.position.y = 0.05;
  body.add(torso);
  const head = new THREE.Group();
  head.position.set(0.8, 0.3, 0);
  body.add(head);
  head.add(part(new THREE.SphereGeometry(0.36, 18, 14), COLORS.bear, { outline: 0.035 }));
  for (const z of [-0.2, 0.2]) {
    const ear = part(new THREE.SphereGeometry(0.12, 10, 8), COLORS.bear, { outline: 0.025 });
    ear.position.set(-0.05, 0.3, z);
    head.add(ear);
  }
  const snout = part(new THREE.SphereGeometry(0.17, 12, 10), COLORS.bearLight, { outline: 0.025 });
  snout.position.set(0.3, -0.06, 0);
  snout.scale.set(1.2, 0.85, 1);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), toon(COLORS.ink));
  nose.position.set(0.5, 0.0, 0);
  head.add(nose);
  const eyes: THREE.Mesh[] = [];
  for (const z of [-0.17, 0.17]) {
    const eye = part(BEAR_EYE, 0xffffff, { outline: 0.015 });
    eye.position.set(0.2, 0.13, z);
    const pupil = new THREE.Mesh(BEAR_PUPIL, toon(COLORS.ink));
    pupil.position.set(0.045, 0, Math.sign(z) * 0.01);
    eye.add(pupil);
    head.add(eye);
    eyes.push(eye);
  }
  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [0.5, 0.25],
    [0.5, -0.25],
    [-0.5, 0.25],
    [-0.5, -0.25],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.15, z);
    const leg = part(new THREE.CapsuleGeometry(0.14, 0.2, 4, 10), COLORS.bear, { outline: 0.03 });
    leg.position.y = -0.2;
    pivot.add(leg);
    body.add(pivot);
    legs.push(pivot);
  }
  return { root, body, head, legs, eyes };
}

// ------------------------------------------------------------------ Props

/** How many directions a rock's reach is measured in (see fitRockToCircle). */
export const ROCK_REACH_STEPS = 72;

/**
 * The physics boulder is a circle; the rock model isn't round. Centre the model on the middle of its outline
 * (as seen side-on, the plane it rolls in) and size it so its average radius is the circle's, r.
 * Returns how far it reaches from the centre in each of ROCK_REACH_STEPS directions around its own z axis
 * (direction k is at angle 2πk/steps), so the view can sit it on the ground whichever way it has rolled.
 * Call before adding the model to its group.
 */
export function fitRockToCircle(model: THREE.Object3D, r: number): Float32Array {
  model.updateMatrixWorld(true);
  const xs: number[] = [];
  const ys: number[] = [];
  const v = new THREE.Vector3();
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === 'outline') return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      xs.push(v.x);
      ys.push(v.y);
    }
  });
  const n = ROCK_REACH_STEPS;
  const reachFrom = (cx: number, cy: number) => {
    const reach = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const ux = Math.cos((2 * Math.PI * k) / n);
      const uy = Math.sin((2 * Math.PI * k) / n);
      let best = -Infinity;
      for (let i = 0; i < xs.length; i++) best = Math.max(best, (xs[i] - cx) * ux + (ys[i] - cy) * uy);
      reach[k] = best;
    }
    return reach;
  };
  // The outline's middle (its Steiner point): the centre that keeps the rock's wobble as it rolls smallest.
  const first = reachFrom(0, 0);
  let cx = 0;
  let cy = 0;
  first.forEach((h, k) => {
    cx += (2 / n) * h * Math.cos((2 * Math.PI * k) / n);
    cy += (2 / n) * h * Math.sin((2 * Math.PI * k) / n);
  });
  const reach = reachFrom(cx, cy);
  const s = r / (reach.reduce((a, h) => a + h, 0) / n);
  // New transform = scale(s) · translate(−c) · old (s is uniform, so it commutes with the rotation).
  model.position.set((model.position.x - cx) * s, (model.position.y - cy) * s, model.position.z * s);
  model.scale.multiplyScalar(s);
  return reach.map((h) => h * s);
}

/** Sky rocks' halos, one per size, shared (a new one per rock stayed on the GPU after the rock was gone). */
const haloShapes = new Map<number, THREE.TorusGeometry>();

/** A lumpy low-poly boulder matching its physics circle radius r (units). */
export function makeBoulder(r: number, god: boolean, variant = 0) {
  const group = new THREE.Group();
  // Rock_3 is chunky and nearly round (~1.1:1.2:1.0). fitRockToCircle centres it and sizes it to the physics circle.
  const model = cloneAsset('rock3', {
    radius: r * 1.06,
    scaleXYZ: [1.0, 1.08, 1.0],
    groundBase: false,
    outline: 0.032,
    tint: god ? 0x9aa4c2 : COLORS.rock,
    emissive: god ? 0x2a2410 : 0,
  });

  if (model) {
    // Vary the static orientation per boulder so consecutive rolling rocks look distinct.
    model.rotation.set((variant % 3) * 0.9, (variant % 5) * 1.2, 0);
    group.userData.reach = fitRockToCircle(model, r);
    group.add(model);
  } else {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = 1 + 0.12 * Math.sin(v.x * 9.1 + v.y * 5.3) * Math.cos(v.z * 7.7);
      v.multiplyScalar(n);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    const mesh = part(facet(g), god ? 0x9aa0bd : COLORS.rock, { outline: 0.04, emissive: god ? 0x2a2410 : 0 });
    group.userData.reach = fitRockToCircle(mesh, r);
    group.add(mesh);
  }

  if (god) {
    let ring = haloShapes.get(r);
    if (!ring) haloShapes.set(r, (ring = new THREE.TorusGeometry(r * 1.25, 0.05, 6, 24)));
    const halo = new THREE.Mesh(ring, toon(0xfff3a0, { emissive: 0xffd84a }));
    halo.name = 'halo';
    group.add(halo);
  }
  return group;
}

const PINE_PALETTE = [0x2f7d44, 0x3b8c4a, 0x4b9944] as const;
/** Hardy high-altitude pines: darker and bluer than the meadow's. */
const ALPINE_PINE_PALETTE = [0x2c6a4e, 0x35755a, 0x3d7d55] as const;
/** Frost-dusted pines on the ridge. */
const FROSTED_PINE_PALETTE = [0x5d8c7c, 0x6b9888, 0x789f8c] as const;
const BIRCH_PALETTE = [0x67b344, 0x7ac24b] as const;

/** Optional outline and shadow settings so background scenery can sit behind gameplay entities. */
export interface DecorStyle {
  outline?: number | false;
  ink?: number;
  castShadow?: boolean;
}

/** Snow (with a touch of glow so it stays white in the sunset light). */
const snowPart = (geo: THREE.BufferGeometry, defaultOutline: number, style?: DecorStyle) =>
  part(geo, 0xf2f6fa, {
    outline: style?.outline ?? defaultOutline,
    ink: style?.ink,
    castShadow: style?.castShadow,
    emissive: 0x1c2026,
  });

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
) {
  const pines: AssetId[] = ['pine1', 'pine2', 'pine3'];
  const assetId: AssetId = kind === 'birch' ? 'birch' : kind === 'dead' ? 'deadTree' : pines[variant % pines.length];
  const colorIdx = Math.abs(Math.floor(hue * 100) + variant);
  const palette = kind === 'alpine' ? ALPINE_PINE_PALETTE : kind === 'frosted' ? FROSTED_PINE_PALETTE : PINE_PALETTE;
  const materialOverrides: Record<string, { color?: number; emissive?: number }> | undefined =
    kind === 'pine' || kind === 'alpine' || kind === 'frosted'
      ? { Green: { color: palette[colorIdx % palette.length] } }
      : kind === 'birch'
        ? {
            Green: { color: BIRCH_PALETTE[colorIdx % BIRCH_PALETTE.length] },
            DarkGreen: { color: 0x4b8f38 },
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
    if (kind === 'frosted') addSnowTip(model, style);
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
export function makeRock(scale: number, mossy = false, variant = 0, tone?: number, style?: DecorStyle) {
  // Rock_1 / Rock_Moss_1 are taller standing stones; widen them slightly so they read as grounded crags.
  const tall = variant % 3 === 0;
  const assetId: AssetId = mossy ? (tall ? 'rockMoss1' : 'rockMoss4') : tall ? 'rock1' : 'rock3';
  const overrides: Record<string, { color?: number }> = {};
  if (mossy) overrides.Green = { color: 0x5cad44 };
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

/** Lumpy low-poly blob (radius 1) that snow caps and drifts are squashed from. */
const SNOW_LUMP = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(1 + 0.1 * Math.sin(v.x * 7.3 + v.z * 4.1));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return facet(g);
})();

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

const BROADLEAF_PALETTE = [0x5fae45, 0x6dbb4c, 0x52a23f, 0x7cc251] as const;
const BROADLEAF = {
  trunk: new THREE.CylinderGeometry(0.09, 0.15, 1, 7),
  branch: new THREE.CylinderGeometry(0.045, 0.07, 0.62, 6),
  canopy: facet(new THREE.IcosahedronGeometry(1, 1)),
};

/** A round broadleaf (deciduous) tree for the meadow: a forked trunk under four two-tone faceted lobes. */
export function makeBroadleafTree(scale: number, variant = 0, style?: DecorStyle) {
  const g = new THREE.Group();
  const outlineThickness = style?.outline ?? 0.022;
  const partOpts = { outline: outlineThickness, ink: style?.ink, castShadow: style?.castShadow };

  const trunk = part(BROADLEAF.trunk, 0x7a5232, partOpts);
  trunk.scale.y = 1.28;
  trunk.position.y = 0.64;
  g.add(trunk);

  const fork = part(BROADLEAF.branch, 0x704a2c, partOpts);
  const forkSide = variant % 2 === 0 ? 1 : -1;
  fork.position.set(forkSide * 0.2, 1.08, 0.02);
  fork.rotation.z = -forkSide * 0.58;
  g.add(fork);

  const base = new THREE.Color(BROADLEAF_PALETTE[variant % BROADLEAF_PALETTE.length]);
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
    const blob = part(BROADLEAF.canopy, color, partOpts);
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

export function makeFlowers(scale: number) {
  const model = cloneAsset('flowers', {
    height: 0.42 * scale,
    baked: true,
    outline: false,
    castShadow: false,
    materialOverrides: {
      Green: { color: 0x54ad42 },
      Yellow: { color: 0xffd54f },
      Cyan: { color: 0x80d8ff },
    },
  });
  if (model) return model;
  return makeGrassTuft(scale);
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

// Shrines are made again every climb, so their flames share one shape rather than leaving a new one on the GPU.
const SHRINE_FLAME = new THREE.ConeGeometry(0.12, 0.36, 8);

/** A stone shrine with a little miracle flame: what Gary builds when he witnesses a miracle. */
export function makeShrine() {
  const g = new THREE.Group();
  const model = cloneAsset('shrine', {
    height: 1.55,
    outline: 0.022,
  });
  if (model) {
    g.add(model);
    const flame = new THREE.Mesh(SHRINE_FLAME, toon(0xffb732, { emissive: 0xff7a00 }));
    flame.position.y = 1.72;
    flame.name = 'flame';
    g.add(flame);
    return g;
  }

  // Primitive cairn fallback.
  const sizes = [0.42, 0.32, 0.22];
  let y = 0;
  sizes.forEach((s, i) => {
    const stone = part(new THREE.SphereGeometry(s, 10, 8), i % 2 ? 0x9b9186 : 0x837a70, { outline: 0.025 });
    stone.scale.set(1, 0.55, 0.9);
    stone.position.set(i % 2 ? 0.04 : -0.03, y + s * 0.5, 0);
    y += s * 0.95;
    g.add(stone);
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8), toon(0xffa62b, { emissive: 0xff7a00 }));
  flame.position.y = y + 0.2;
  flame.name = 'flame';
  g.add(flame);
  return g;
}

export function makeGrave() {
  const model = cloneAsset('gravestone', {
    height: 0.92,
    outline: 0.02,
  });
  if (model) {
    model.rotation.z = (Math.random() - 0.5) * 0.22;
    return model;
  }

  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.25, 0);
  shape.lineTo(-0.25, 0.4);
  shape.absarc(0, 0.4, 0.25, Math.PI, 0, true);
  shape.lineTo(0.25, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  geo.translate(0, 0, -0.06);
  g.add(part(geo, 0xa5a5a5, { outline: 0.025 }));
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.02), toon(0x5e5e5e));
  crossV.position.set(0, 0.4, 0.07);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.02), toon(0x5e5e5e));
  crossH.position.set(0, 0.45, 0.07);
  g.add(crossV, crossH);
  g.rotation.z = (Math.random() - 0.5) * 0.25;
  return g;
}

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
  for (const [x, y, r] of [
    [0, 0, 1],
    [1.1, 0.3, 1.3],
    [2.3, 0, 0.95],
    [1.2, -0.3, 0.9],
  ]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    s.position.set(x, y, 0);
    g.add(s);
  }
  g.scale.setScalar(scale);
  return g;
}

// Sparkles in the storm cloud: little four-point stars, shared by every cloud.
const SPARKLE_SHAPE = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.035 : 0.14;
    const a = (i / 8) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
})();
const SPARKLE_MAT = new THREE.MeshBasicMaterial({ color: 0xfff27a, side: THREE.DoubleSide });

/** A little sparkle (four-point star), facing the camera. */
export function makeSparkle() {
  return new THREE.Mesh(SPARKLE_SHAPE, SPARKLE_MAT);
}

/**
 * A small dark storm cloud with sparkles in it (the storm hazard), centred on its middle. Its sparkles are the
 * children named 'sparkle'.
 */
export function makeStormCloud(): THREE.Group {
  const g = new THREE.Group();
  const body =
    cloneAsset('cloud1', {
      height: 1.5,
      groundBase: false,
      outline: 0.03,
      castShadow: false,
      receiveShadow: false,
      tint: 0x737b92,
      emissive: 0x1a1d2b,
    }) ??
    (() => {
      const f = new THREE.Group();
      for (const [x, y, r] of [
        [-0.8, 0, 0.6],
        [0, 0.25, 0.8],
        [0.85, 0, 0.6],
        [0, -0.2, 0.6],
      ]) {
        const puff = part(new THREE.SphereGeometry(r, 12, 10), 0x737b92, { outline: 0.03, emissive: 0x1a1d2b });
        puff.position.set(x, y, 0);
        f.add(puff);
      }
      return f;
    })();
  g.add(body);
  for (const [x, y] of [
    [-0.7, -0.15],
    [-0.25, 0.3],
    [0.2, -0.25],
    [0.6, 0.2],
    [0.95, -0.1],
  ]) {
    const sparkle = makeSparkle();
    sparkle.name = 'sparkle';
    sparkle.position.set(x, y, 0.75);
    g.add(sparkle);
  }
  return g;
}

// The coin is made again every climb, so it shares its shapes and materials rather than leaving new ones on the GPU.
const COIN = {
  disc: new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20),
  halo: new THREE.RingGeometry(0.46, 0.58, 24),
  haloMat: new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
  rayV: new THREE.PlaneGeometry(0.11, 1.35),
  rayH: new THREE.PlaneGeometry(1.35, 0.11),
  rayMat: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
};

export function makeCoin() {
  const g = new THREE.Group();
  const discHolder = new THREE.Group();
  discHolder.name = 'coinDisc';
  const coin = part(COIN.disc, 0xffdc4a, { outline: 0.025, emissive: 0x996300 });
  coin.rotation.x = Math.PI / 2;
  discHolder.add(coin);
  g.add(discHolder);

  // Bright camera-facing sparkle halo + star glint so the lure pops against the dark pit.
  const glint = new THREE.Group();
  glint.name = 'glint';
  const halo = new THREE.Mesh(COIN.halo, COIN.haloMat);
  const rayV = new THREE.Mesh(COIN.rayV, COIN.rayMat);
  const rayH = new THREE.Mesh(COIN.rayH, COIN.rayMat);
  glint.add(halo, rayV, rayH);
  glint.position.z = 0.08;
  g.add(glint);
  return g;
}

export function makeFish() {
  const model = cloneAsset('fish', {
    height: 0.62,
    groundBase: false,
    outline: 0.018,
    castShadow: false,
    receiveShadow: false,
    materialOverrides: {
      Goldfish_Main: { color: 0xff7a2e, emissive: 0x5c2000 },
      Goldfish_Fins: { color: 0xffbf47, emissive: 0x451c00 },
      Goldfish_Light: { color: 0xffe8bf },
      'Material.016': { color: 0xffe8bf },
      Eyes: { color: 0x1b1d2b },
    },
  });
  if (model) {
    // Goldfish model is authored swimming along +Z; rotate so it swims horizontally along +X.
    model.rotation.y = Math.PI / 2;
    const g = new THREE.Group();
    g.add(model);
    return g;
  }

  const g = new THREE.Group();
  const b = part(new THREE.SphereGeometry(0.2, 10, 8), 0xff6e2e, { outline: 0.02 });
  b.scale.set(1.5, 0.8, 0.6);
  g.add(b);
  const tail = part(new THREE.ConeGeometry(0.15, 0.25, 4), 0xff6e2e, { outline: 0.02 });
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.38;
  g.add(tail);
  return g;
}

export interface SignOpts {
  subtitle?: string;
  clawed?: boolean;
  snowy?: boolean;
  width?: number;
}

/** Wooden signpost anchored in a KayKit carved stone base plaque. */
export function makeSign(text: string, opts: SignOpts = {}) {
  const g = new THREE.Group();
  const stoneBase = cloneAsset('plaque', { height: 0.24, scaleXYZ: [0.85, 1, 0.7], outline: 0.02 });
  if (stoneBase) {
    g.add(stoneBase);
  }
  const post = part(new THREE.BoxGeometry(0.16, 1.65, 0.16), COLORS.wood, { outline: 0.02 });
  post.position.y = 0.85;
  g.add(post);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c6b3c';
  ctx.fillRect(0, 0, 512, 160);
  // Subtle hand-painted plank grain streaks.
  ctx.fillStyle = 'rgba(72, 42, 18, 0.16)';
  for (const [gy, gh] of [
    [22, 6],
    [54, 4],
    [98, 5],
    [130, 6],
  ]) {
    ctx.fillRect(10, gy, 492, gh);
  }
  ctx.strokeStyle = '#5b3a1e';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (opts.subtitle) {
    const size1 = Math.min(54, Math.floor(420 / Math.max(4, text.length * 0.56)));
    const size2 = Math.min(50, Math.floor(440 / Math.max(4, opts.subtitle.length * 0.55)));
    ctx.font = `bold ${size1}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(text, 256, 54);
    ctx.font = `bold ${size2}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(opts.subtitle, 256, 110);
  } else {
    const size = Math.min(72, Math.floor(450 / Math.max(4, text.length * 0.58)));
    ctx.font = `bold ${size}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(text, 256, 84);
  }
  if (opts.clawed) {
    // Three diagonal bear claw gouges across the corner of the sign.
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const ox = 365 + i * 28;
      ctx.beginPath();
      ctx.moveTo(ox - 18, 12);
      ctx.lineTo(ox + 26, 134);
      ctx.strokeStyle = '#3b2112';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#d4a36e';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const boardW = opts.width ?? 2.2;
  const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, 0.7, 0.1), [
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    toon(0x9c6b3c),
    new THREE.MeshToonMaterial({ map: tex }),
    toon(0x9c6b3c),
  ]);
  board.position.set(0, 1.55, 0.085);
  board.castShadow = true;
  outline(board, 0.03);
  g.add(board);

  if (opts.snowy) {
    const cap = snowPart(SNOW_LUMP, 0.018);
    cap.scale.set(boardW * 0.48, 0.11, 0.16);
    cap.position.set(0.06, 1.94, 0.095);
    g.add(cap);
  }
  return g;
}

/** Summit victory flag; returns the whole group plus the waving flag pivot. */
export function makeSummitFlag(): { group: THREE.Group; flag: THREE.Object3D } {
  const group = new THREE.Group();
  const model = cloneAsset('flagRed', {
    height: 2.9,
    scaleXYZ: [0.65, 1, 0.95],
    outline: 0.022,
  });
  if (model) {
    // KayKit flag streams along -Z; rotate -PI/2 around Y so it streams toward +X (the sun).
    model.rotation.y = -Math.PI / 2;
    const pivot = new THREE.Group();
    pivot.add(model);
    group.add(pivot);
    return { group, flag: pivot };
  }

  const pole = part(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), 0xdddddd, { outline: 0.02 });
  pole.position.y = 1.5;
  group.add(pole);
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(1.4, -0.4);
  flagShape.lineTo(0, -0.8);
  const flag = new THREE.Mesh(
    new THREE.ShapeGeometry(flagShape),
    new THREE.MeshToonMaterial({ color: 0xe63946, side: THREE.DoubleSide }),
  );
  flag.position.set(0.05, 3, 0);
  group.add(flag);
  return { group, flag };
}
