import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { outline, toon, toonTextured } from './materials';

/** Every CC0 .glb asset preloaded at boot (paths relative to public/ via BASE_URL). */
const ASSET_PATHS = {
  // Quaternius Nature Pack
  pine1: 'assets/quaternius/PineTree_1.glb',
  pine2: 'assets/quaternius/PineTree_2.glb',
  pine3: 'assets/quaternius/PineTree_3.glb',
  birch: 'assets/quaternius/BirchTree_1.glb',
  deadTree: 'assets/quaternius/BirchTree_Dead_1.glb',
  bush: 'assets/quaternius/Bush_1.glb',
  bushBerries: 'assets/quaternius/BushBerries_1.glb',
  grass: 'assets/quaternius/Grass.glb',
  flowers: 'assets/quaternius/Flowers.glb',
  lilypad: 'assets/quaternius/Lilypad.glb',
  stump: 'assets/quaternius/TreeStump.glb',
  rock1: 'assets/quaternius/Rock_1.glb',
  rock3: 'assets/quaternius/Rock_3.glb',
  rockMoss1: 'assets/quaternius/Rock_Moss_1.glb',
  rockMoss4: 'assets/quaternius/Rock_Moss_4.glb',
  // Quaternius Survival / Fish / Platformer Packs
  tent: 'assets/quaternius/Tent.glb',
  bonfire: 'assets/quaternius/Bonfire_Fire.glb',
  backpack: 'assets/quaternius/Backpack.glb',
  fish: 'assets/quaternius/Goldfish.glb',
  cloud1: 'assets/quaternius/Cloud_1.glb',
  cloud2: 'assets/quaternius/Cloud_2.glb',
  // KayKit Halloween Bits & Medieval Hexagon Pack
  gravestone: 'assets/kaykit/gravestone.glb',
  shrine: 'assets/kaykit/shrine.glb',
  plaque: 'assets/kaykit/plaque.glb',
  flagRed: 'assets/kaykit/flag_red.glb',
  // Grab3D articulated low-poly bear (kept as a multi-node rig)
  bear: 'assets/grab3d/bear.glb',
  // Quaternius Ultimate Modular Men articulated Gary rig
  gary: 'assets/quaternius/gary.glb',
} as const;

export type AssetId = keyof typeof ASSET_PATHS;

interface CachedAsset {
  scene: THREE.Group;
  /** Bounds of the cached scene (for flattened static assets, height === 1, minY === 0, centered on X/Z). */
  size: THREE.Vector3;
}

const cache = new Map<AssetId, CachedAsset>();
let preloadPromise: Promise<void> | null = null;

/** Lift muted PBR flat colours slightly so Quaternius models match our bright storybook toon palette. */
function liftStorybookColor(src: THREE.Color): number {
  const hsl = { h: 0, s: 0, l: 0 };
  src.getHSL(hsl);
  if (hsl.l < 0.08) return src.getHex(); // keep eyes/charcoal dark
  const lifted = new THREE.Color().setHSL(
    hsl.h,
    Math.min(0.92, hsl.s * 1.25 + (hsl.s > 0.05 ? 0.04 : 0)),
    Math.min(0.9, hsl.l * 1.18 + 0.04),
  );
  return lifted.getHex();
}

/** Convert a single glTF material to our shared 3-step toon shader. */
function toToonMaterial(raw: THREE.Material): { mat: THREE.MeshToonMaterial; origName: string } {
  const std = raw as THREE.MeshStandardMaterial;
  const origName = raw.name || '';
  if (origName === 'Fire') {
    return { mat: toon(0xffaa33, { emissive: 0xff6a00 }), origName };
  }
  if (std.map) {
    std.map.colorSpace = THREE.SRGBColorSpace;
    const col = std.color ? std.color.getHex() : 0xffffff;
    const em = std.emissive ? std.emissive.getHex() : 0x000000;
    return { mat: toonTextured(std.map, col, { emissive: em, side: std.side }), origName };
  }
  const col = std.color ? liftStorybookColor(std.color) : 0xffffff;
  const em = std.emissive ? std.emissive.getHex() : 0x000000;
  return { mat: toon(col, { emissive: em }), origName };
}

/**
 * Flatten a static glTF scene into plain unit-height THREE.Mesh children (bottom at y = 0, centered on X/Z).
 * Baking internal FBX scales (e.g. Quaternius's 100x RootNode) and converting SkinnedMeshes here ensures:
 *   1. mergeVertices() in outline() operates in consistent unit scale, never collapsing tiny meshes.
 *   2. bakeStatic() merges outlines with uniform world-space thickness.
 *   3. Skinned static props (Goldfish) clone cleanly with Object3D.clone().
 */
function flattenStaticScene(rawScene: THREE.Group): CachedAsset {
  rawScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const normScale = rawSize.y > 1e-5 ? 1 / rawSize.y : 1;

  const normMat = new THREE.Matrix4()
    .makeScale(normScale, normScale, normScale)
    .multiply(new THREE.Matrix4().makeTranslation(-rawCenter.x, -rawBox.min.y, -rawCenter.z));

  const flat = new THREE.Group();
  rawScene.traverse((o) => {
    const src = o as THREE.Mesh;
    if (!src.isMesh) return;
    const matList = Array.isArray(src.material) ? src.material : [src.material];
    const { mat, origName } = toToonMaterial(matList[0]);

    const geo = src.geometry.clone();
    // Drop skinning attributes so converted SkinnedMeshes render as plain static meshes.
    geo.deleteAttribute('skinIndex');
    geo.deleteAttribute('skinWeight');
    const bakeMatrix = new THREE.Matrix4().multiplyMatrices(normMat, src.matrixWorld);
    geo.applyMatrix4(bakeMatrix);
    if (!geo.attributes.normal) geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = origName === 'Fire' ? 'flame' : src.name;
    mesh.userData.matName = origName;
    flat.add(mesh);
  });

  return {
    scene: flat,
    size: new THREE.Vector3(rawSize.x * normScale, 1, rawSize.z * normScale),
  };
}

/** Convert an articulated glTF rig (e.g. bear, gary) in-place, preserving its named pivot hierarchy. */
function prepareRigScene(scene: THREE.Group): CachedAsset {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    m.userData.matNames = mats.map((raw) => raw.name || '');
    const converted = mats.map((raw) => toToonMaterial(raw).mat);
    m.material = converted.length === 1 ? converted[0] : converted;
  });
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  return { scene, size: box.getSize(new THREE.Vector3()) };
}

/**
 * Preload all environment & prop .glb files once at boot.
 * Individual load failures are logged and skipped so models.ts falls back cleanly to primitives.
 */
export function preloadAssets(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL;
  const entries = Object.entries(ASSET_PATHS) as [AssetId, string][];

  preloadPromise = Promise.all(
    entries.map(async ([id, relPath]) => {
      const url = `${base}${relPath}`;
      try {
        const gltf = await loader.loadAsync(url);
        const prepared = id === 'bear' || id === 'gary' ? prepareRigScene(gltf.scene) : flattenStaticScene(gltf.scene);
        cache.set(id, prepared);
      } catch (err) {
        console.warn(`[assets] failed to load ${id} (${url}), using primitive fallback:`, err);
      }
    }),
  ).then(() => undefined);

  return preloadPromise;
}

export interface CloneOpts {
  /** Scale model uniformly to this world height (mutually exclusive with radius). */
  height?: number;
  /** Scale model uniformly so its bounding half-extent matches this radius (for boulders). */
  radius?: number;
  /** Non-uniform scale multiplier applied on top of height/radius (e.g. mountains). */
  scaleXYZ?: [number, number, number];
  /** Sit bottom on y = 0 (default true). Set false to center Y at 0 (for rolling boulders / fish). */
  groundBase?: boolean;
  /** Inverted-hull outline thickness in world units, or false for no outline. */
  outline?: number | false;
  /**
   * True when the returned group will be merged by bakeStatic() (which bakes scale into geometry,
   * so outline thickness is already in world units). False (default) for dynamic/unbaked objects.
   */
  baked?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Optional flat colour override applied to every sub-mesh (preserving textures if present). */
  tint?: number;
  emissive?: number;
  /** Optional per-original-material-name overrides (e.g. { Green: { color: 0x3f8f47 } }). */
  materialOverrides?: Record<string, { color?: number; emissive?: number }>;
}

/**
 * Synchronously clone a preloaded static .glb asset, scaled and styled with our toon shader
 * and optional ink outline. Returns null if the asset failed to load (triggering primitive fallback).
 */
export function cloneAsset(id: AssetId, opts: CloneOpts = {}): THREE.Group | null {
  const entry = cache.get(id);
  if (!entry) return null;

  const wrapper = new THREE.Group();
  const clone = entry.scene.clone(true);

  let scale = 1;
  if (opts.height !== undefined) {
    scale = opts.height;
  } else if (opts.radius !== undefined) {
    const maxDim = Math.max(entry.size.x, entry.size.y, entry.size.z);
    if (maxDim > 1e-5) scale = (opts.radius * 2) / maxDim;
  }

  const [sx, sy, sz] = opts.scaleXYZ ?? [1, 1, 1];
  clone.scale.set(scale * sx, scale * sy, scale * sz);
  if (opts.groundBase === false) {
    clone.position.y = -0.5 * scale * sy;
  }
  wrapper.add(clone);

  const cast = opts.castShadow ?? true;
  const receive = opts.receiveShadow ?? true;
  const wantOutline = opts.outline !== undefined ? opts.outline : false;
  const avgScale = (scale * (sx + sy + sz)) / 3 || 1;

  clone.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === 'outline') return;
    m.castShadow = cast;
    m.receiveShadow = receive;

    const matName = (m.userData.matName as string) || '';
    const perMat = opts.materialOverrides?.[matName];
    if (perMat || opts.tint !== undefined || opts.emissive !== undefined) {
      const raw = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshToonMaterial;
      const col = perMat?.color ?? opts.tint ?? (raw.color ? raw.color.getHex() : 0xffffff);
      const em = perMat?.emissive ?? opts.emissive ?? (raw.emissive ? raw.emissive.getHex() : 0x000000);
      m.material = raw.map ? toonTextured(raw.map, col, { emissive: em, side: raw.side }) : toon(col, { emissive: em });
    }

    if (wantOutline !== false && wantOutline > 0 && m.name !== 'flame') {
      // Baked static meshes have their transform baked into geometry so thickness is world-space;
      // unbaked meshes scale the outline with the mesh so divide by avgScale.
      const t = opts.baked ? wantOutline : wantOutline / avgScale;
      outline(m, t);
    }
  });

  return wrapper;
}

/** Return a clone of a raw articulated rig (e.g. BearRig) preserving its named node pivots. */
export function cloneRawAsset(id: AssetId): THREE.Group | null {
  const entry = cache.get(id);
  return entry ? entry.scene.clone(true) : null;
}
