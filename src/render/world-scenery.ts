import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LevelVisualTheme } from '../sim/level';
import type { MarmotGag } from '../sim/level';
import type { Sim } from '../sim/sim';
import {
  BACK_Z,
  DECOR_BACK_Z,
  DECOR_FRONT_Z,
  FRONT_Z,
  SUMMIT_FLAG_Z,
  fromX,
  toX,
  toY,
} from './coords';
import { BiomeMap, biomeInk, type Biome } from './biomes';
import { seededRng } from './rng';
import { buildVignettes, vignetteClearZones } from './vignettes';
import {
  makeBroadleafTree,
  makeBush,
  makeCampPack,
  makeCampTent,
  makeCampfire,
  makeCloud,
  makeFlowers,
  makeGrassTuft,
  makeMarmot,
  makeRock,
  makeSign,
  makeSnowDrift,
  makeSnowyRock,
  makeStump,
  makeSummitFlag,
  makeTree,
  type DecorStyle,
  type MarmotRig,
} from './models';

/** How far before the finish line (px) the summit flag's origin is (its pole stands ~40 px uphill of that). */
const SUMMIT_FLAG_BACK_PX = 125;

type OnDispose = (...fns: (() => void)[]) => void;

export interface CloudDef {
  baseX: number;
  yOffset: number;
  z: number;
  scale: number;
}

export interface CloudBatch {
  inst: THREE.InstancedMesh;
  defs: CloudDef[];
}

export interface CloudBackdrop {
  batches: CloudBatch[];
  minX: number;
  span: number;
  profile: number[];
}

const _cloudPos = new THREE.Vector3();
const _cloudScale = new THREE.Vector3();
const _cloudQuat = new THREE.Quaternion();
const _cloudMat = new THREE.Matrix4();

/** Merge a cloud template group into a single BufferGeometry for instanced rendering. */
function buildCloudVariantGeo(variant: number): THREE.BufferGeometry | null {
  const sample = makeCloud(1, variant);
  sample.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  sample.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    geos.push(g);
  });
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? null;
}

/** Lean a tree away from the wind blowing down off the summit. */
function makeWindswept(tree: THREE.Object3D, amount: number, r: () => number) {
  const wrap = new THREE.Group();
  tree.rotation.y = r() * Math.PI * 2;
  wrap.add(tree);
  wrap.rotation.z = amount;
  return wrap;
}

/**
 * Topmost walkable surface at x (Terrain.heightAt picks the deepest point inside a chasm, which would
 * drop a rim-side spectator to the pit floor).
 */
function topSurfaceY(sim: Sim, x: number): number {
  const surface = sim.level.surface;
  let best = Infinity;
  for (let i = 0; i < surface.length - 1; i++) {
    const a = surface[i];
    const b = surface[i + 1];
    if (a.x === b.x) continue;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    if (x < lo || x > hi) continue;
    const t = (x - a.x) / (b.x - a.x);
    best = Math.min(best, a.y + t * (b.y - a.y));
  }
  return Number.isFinite(best) ? best : sim.terrain.heightAt(x);
}

/** A few bare rocks huddled together. */
function makeOutcrop(scale: number, tone: number, variant: number, style: DecorStyle, r: () => number) {
  const g = new THREE.Group();
  g.add(makeRock(scale, false, variant, tone, style));
  const extra = 1 + Math.floor(r() * 2);
  for (let k = 0; k < extra; k++) {
    const rock = makeRock(scale * (0.4 + r() * 0.3), false, variant + k + 1, tone, style);
    rock.position.set((r() < 0.5 ? -1 : 1) * scale * (0.5 + r() * 0.3), 0, (r() - 0.5) * 0.6);
    rock.rotation.y = r() * Math.PI * 2;
    g.add(rock);
  }
  return g;
}

const AUTUMN_BUSH_COLORS = [0xc96c2c, 0xb8432b, 0xd49635] as const;

/** Pick one background tree, rock, bush or snow prop for the biome (preserving exact RNG call order). */
function pickBackdropProp(
  biome: Biome,
  onIce: boolean,
  z: number,
  roll: number,
  idx: number,
  style: DecorStyle,
  farBack: boolean,
  r: () => number,
  theme: LevelVisualTheme,
): { obj: THREE.Object3D; spin: boolean; isClutter: boolean } | null {
  const autumn = theme === 'autumn-storm';
  let obj: THREE.Object3D;
  let spin = true;
  let isClutter = farBack;
  if (onIce) {
    // Keep pure flat ice free of rooted trees/bushes; frame only the far back fringe with frosted rocks & drifts.
    if (z > -4.6) return null;
    obj = roll < 0.65 ? makeSnowyRock(0.75 + r() * 0.75, idx, style) : makeSnowDrift(0.85 + r() * 0.65, style);
  } else if (biome === 'meadow') {
    // Lush meadow (or warm autumn highlands on Mt. Blunder).
    if (roll < 0.3) obj = makeTree(0.95 + r() * 0.75, 0.28 + r() * 0.08, 'pine', idx, style, theme);
    else if (roll < 0.43) obj = makeTree(0.95 + r() * 0.6, 0.28 + r() * 0.08, 'birch', idx, style, theme);
    else if (roll < 0.6) obj = makeBroadleafTree(0.95 + r() * 0.5, idx, style, theme);
    else if (roll < 0.76) {
      const bushColor = autumn ? AUTUMN_BUSH_COLORS[idx % AUTUMN_BUSH_COLORS.length] : undefined;
      obj = makeBush(0.85 + r() * 0.55, r() < 0.45, bushColor, style);
      isClutter = true;
    } else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx, autumn ? 0x847e82 : undefined, style, theme);
    else {
      obj = makeStump(0.8 + r() * 0.45, style);
      isClutter = true;
    }
  } else if (biome === 'alpine') {
    // Alpine crags: sparse hardy pines bent by the wind, scrubby dry bushes, exposed rock outcrops.
    if (roll < 0.4) {
      obj = makeWindswept(makeTree(0.8 + r() * 0.65, 0.28 + r() * 0.08, 'alpine', idx, style, theme), 0.07 + r() * 0.1, r);
      spin = false;
    } else if (roll < 0.52) {
      obj = makeBush(0.65 + r() * 0.4, false, autumn ? 0x826c4c : 0x7d9246, style);
      isClutter = true;
    } else obj = makeOutcrop(0.75 + r() * 0.9, autumn ? 0x7d8094 : 0x9a9384, idx, style, r);
  } else {
    // High ridge: bare windswept trees, a few frost-dusted pines, snow-capped rocks and drifts.
    if (roll < 0.28) {
      obj = makeWindswept(makeTree(0.7 + r() * 0.55, 0.28, 'dead', idx, style, theme), 0.1 + r() * 0.12, r);
      spin = false;
    } else if (roll < 0.42) {
      obj = makeWindswept(makeTree(0.7 + r() * 0.5, 0.28 + r() * 0.08, 'frosted', idx, style, theme), 0.06 + r() * 0.08, r);
      spin = false;
    } else if (roll < 0.76) obj = makeSnowyRock(0.75 + r() * 0.8, idx, style);
    else {
      obj = makeSnowDrift(0.9 + r() * 0.7, style);
      isClutter = true;
    }
  }
  return { obj, spin, isClutter };
}

/** Scatter trees, rocks, bushes, ground cover and foreground props by biome behind and in front of the lane. */
export function scatterScenery(sim: Sim, biomes: BiomeMap, decor: THREE.Group, clutterDecor: THREE.Group) {
  const r = seededRng(42);
  const theme: LevelVisualTheme = sim.level.visualTheme ?? 'sunny';
  const autumn = theme === 'autumn-storm';
  const clearZones = vignetteClearZones(sim.level);
  const startX = sim.level.start.x;
  const campPineStyle: DecorStyle = { outline: 0.015, ink: biomeInk(biomes.at(startX)), castShadow: true };
  for (let i = 0; i < 6; i++) {
    const pine = makeTree(1.45 + 0.65 * Math.cos(i * 3), 0.32, 'pine', i, campPineStyle, theme);
    pine.position.set(toX(startX - 390 - 86 * i), toY(sim.terrain.heightAt(startX - 390)), -3.9 - (i % 2));
    decor.add(pine);
  }
  const blocked = (x: number) =>
    sim.level.ponds.some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    sim.level.chasms.some((c) => x > c.x1 - 30 && x < c.x2 + 30);
  const onIceNear = (x: number) => (sim.level.iceZones ?? []).some((z) => x > z.x1 - 14 && x < z.x2 + 14);
  const inCamp = (x: number) => x > startX - 275 && x < startX - 55;
  const last = sim.level.surface[sim.level.surface.length - 2].x;

  // A biome for each prop, a little jittered at the borders so the change isn't a straight line.
  const biomeNear = (x: number) => biomes.at(x + (r() - 0.5) * 1.6 * biomes.blend);

  // Trees, rocks, bushes and snow behind the gameplay lane, by biome.
  let idx = 0;
  let x = startX - 320;
  while (x < last) {
    idx++;
    const biome = biomeNear(x);
    const here = x;
    x += biome === 'meadow' ? 68 + r() * 82 : biome === 'alpine' ? 82 + r() * 105 : 78 + r() * 95;
    if (blocked(here)) continue;
    const y = toY(sim.terrain.heightAt(here)) - 0.05;
    const z = DECOR_BACK_Z + r() * (DECOR_FRONT_Z - DECOR_BACK_Z);
    // Keep base-camp clearing open near the foreground so tent/sign/campfire read cleanly.
    if (inCamp(here) && z > BACK_Z + 2.4) continue;
    // Keep handcrafted signs and vignettes unobstructed in the mid background lane.
    if (z > -4.9 && clearZones.some((zone) => Math.abs(here - zone.x) < zone.radius)) continue;
    // Far back silhouettes skip outlines and shadows (their shadows fall off the back slab edge).
    const farBack = z < -5.2;
    const style: DecorStyle = farBack
      ? { outline: false, castShadow: false }
      : { outline: 0.015, ink: biomeInk(biome), castShadow: true };

    const roll = r();
    const onIce = sim.terrain.isIceAt(here) || onIceNear(here);
    const picked = pickBackdropProp(biome, onIce, z, roll, idx, style, farBack, r, theme);
    if (!picked) continue;
    picked.obj.position.set(toX(here), y, z);
    if (picked.spin) picked.obj.rotation.y = r() * Math.PI * 2;
    (picked.isClutter ? clutterDecor : decor).add(picked.obj);
  }

  // Ground cover: wildflowers in the meadow, dry tufts on the crags, frosted straw and snow on the ridge.
  for (let x = startX - 280; x < last - 120; x += 22 + r() * 36) {
    if (blocked(x) || onIceNear(x)) continue;
    const biome = biomeNear(x);
    if (biome === 'alpine' && r() < 0.3) continue;
    if (biome === 'ridge' && r() < 0.55) continue;
    const y = toY(sim.terrain.heightAt(x)) - 0.03;
    const front = r() >= 0.7;
    const z = front ? FRONT_Z - 0.45 - r() * 0.45 : BACK_Z + 1.2 + r() * 4.4;
    const driftStyle: DecorStyle =
      z < -5.2 ? { outline: false, castShadow: false } : { outline: 0.015, ink: biomeInk(biome), castShadow: true };
    let tuft: THREE.Object3D;
    if (biome === 'meadow') {
      tuft =
        r() < 0.5
          ? makeFlowers(1.35 + r() * 0.5, theme)
          : makeGrassTuft(0.8 + r() * 0.55, autumn ? 0xc48a34 : undefined);
    } else if (biome === 'alpine') {
      const c = autumn ? (r() < 0.5 ? 0x9b7e48 : 0x876c44) : r() < 0.5 ? 0xa2a851 : 0x8f9a48;
      tuft = makeGrassTuft(0.75 + r() * 0.5, c);
    }
    // Drifts stay out of the lanes where Gary, shrines and graves stand.
    else if (r() < 0.35 && (front || z < DECOR_FRONT_Z)) tuft = makeSnowDrift(0.45 + r() * 0.35, driftStyle);
    else tuft = makeGrassTuft(0.65 + r() * 0.4, 0xcfc89c);
    tuft.position.set(toX(x), y, z);
    tuft.rotation.y = r() * Math.PI * 2;
    clutterDecor.add(tuft);
  }

  // Low foreground rocks and occasional bushes in front of the lane for 2.5D diorama depth.
  let fgIdx = 0;
  for (let x = startX - 200; x < last; x += 240 + r() * 280) {
    fgIdx++;
    if (blocked(x) || onIceNear(x)) continue;
    const biome = biomeNear(x);
    const fgStyle: DecorStyle = { outline: 0.016, ink: biomeInk(biome), castShadow: true };
    const scale = 0.4 + r() * 0.38;
    let prop: THREE.Object3D;
    if (biome === 'meadow') {
      prop =
        r() < 0.3
          ? makeBush(0.5 + r() * 0.25, r() < 0.5, autumn ? AUTUMN_BUSH_COLORS[fgIdx % AUTUMN_BUSH_COLORS.length] : undefined, fgStyle)
          : makeRock(scale, r() < 0.6, fgIdx, autumn ? 0x847e82 : undefined, fgStyle, theme);
    } else if (biome === 'alpine') prop = makeRock(scale, false, fgIdx, autumn ? 0x7d8094 : 0x9a9384, fgStyle, theme);
    else prop = r() < 0.6 ? makeSnowyRock(scale, fgIdx, fgStyle) : makeSnowDrift(scale * 1.2, fgStyle);
    prop.position.set(toX(x), toY(sim.terrain.heightAt(x)) - 0.06, FRONT_Z - 0.6 - r() * 0.5);
    prop.rotation.y = r() * Math.PI * 2;
    clutterDecor.add(prop);
  }
}

function sampleCloudLaneY(profile: readonly number[], minX: number, span: number, wx: number): number {
  const n = profile.length;
  if (n === 0) return 0;
  const t = THREE.MathUtils.clamp((wx - minX) / span, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(t));
  return THREE.MathUtils.lerp(profile[i], profile[i + 1], t - i);
}

/** Position every drifting cloud instance along its wrapped lane and the mountain's elevation profile. */
export function updateCloudBatches(backdrop: CloudBackdrop, drift: number) {
  const wrap = THREE.MathUtils.euclideanModulo;
  const { batches, minX, span, profile } = backdrop;
  for (const batch of batches) {
    const count = batch.inst.count;
    for (let i = 0; i < count; i++) {
      const c = batch.defs[i];
      const x = minX + wrap(c.baseX - minX + drift, span);
      const y = sampleCloudLaneY(profile, minX, span, x) + c.yOffset;
      _cloudPos.set(x, y, c.z);
      _cloudScale.setScalar(c.scale);
      _cloudMat.compose(_cloudPos, _cloudQuat, _cloudScale);
      batch.inst.setMatrixAt(i, _cloudMat);
    }
    batch.inst.instanceMatrix.needsUpdate = true;
  }
}

/** Build the instanced cloud backdrop lanes and their elevation profile. */
export function buildCloudBackdrop(
  sim: Sim,
  group: THREE.Group,
  cloudMat: THREE.Material,
  onDispose: OnDispose,
): CloudBackdrop {
  const r = seededRng(3);
  const minX = sim.level.surface[1].x;
  const maxX = sim.level.surface[sim.level.surface.length - 2].x;
  const startWorldX = toX(minX) - 55;
  const endWorldX = toX(maxX) + 55;
  const count = Math.max(12, Math.ceil((endWorldX - startWorldX) / 20));
  const laneMinX = startWorldX;
  const span = Math.max(endWorldX - startWorldX, count * 20 + 12);

  // Precompute a smooth 16-sample elevation profile so drifting clouds track mountain altitude without bobbing.
  const samples = 16;
  const profile: number[] = [];
  for (let s = 0; s < samples; s++) {
    const wx = laneMinX + (span * s) / (samples - 1);
    const sx = THREE.MathUtils.clamp(fromX(wx), minX, maxX);
    profile.push(toY(sim.terrain.heightAt(sx)));
  }

  const byVariant: [CloudDef[], CloudDef[]] = [[], []];
  for (let i = 0; i < count; i++) {
    const x = startWorldX + i * 20 + r() * 12;
    const scale = 2.5 + r() * 2.2;
    const yOffset = 14 + r() * 18;
    const z = -125 - r() * 40;
    byVariant[i % 2].push({ baseX: x, yOffset, z, scale });
  }

  // Batch all 12–30 clouds into at most 2 InstancedMesh draw calls sharing this.cloudMat.
  const batches: CloudBatch[] = [];
  for (let v = 0; v < 2; v++) {
    const defs = byVariant[v];
    if (defs.length === 0) continue;
    const geo = buildCloudVariantGeo(v);
    if (!geo) continue;
    const inst = new THREE.InstancedMesh(geo, cloudMat, defs.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.frustumCulled = false;
    group.add(inst);
    batches.push({ inst, defs });
    onDispose(
      () => geo.dispose(),
      () => inst.dispose(),
    );
  }
  const backdrop: CloudBackdrop = { batches, minX: laneMinX, span, profile };
  updateCloudBatches(backdrop, 0);
  return backdrop;
}

export interface MarmotActor {
  rig: MarmotRig;
  x: number;
  facing: 1 | -1;
  beanie: boolean;
  gag?: MarmotGag;
  /** Gust reaction intensity (0..1) decayed over time when the player gusts near this marmot. */
  gustReact: number;
  gustDir: number;
}

export interface LandmarksResult {
  flag: THREE.Object3D;
  vignettes: ReturnType<typeof buildVignettes>;
  staticFlames: THREE.Object3D[];
  marmots: MarmotActor[];
}

/** Base camp sign/tent/pack/fire, the summit flag, and the handcrafted vignettes along the trail. */
export function buildLandmarks(
  sim: Sim,
  group: THREE.Group,
  decor: THREE.Group,
  biomes: BiomeMap,
  onDispose: OnDispose,
): LandmarksResult {
  // The sun itself is drawn by SunView (it keeps its place on screen rather than in the world).
  const { start, summitX } = sim.level;

  // Base Camp: hiker tent, backpack, crackling campfire, and signpost behind Gary's start.
  const sign = makeSign('BASE CAMP');
  sign.position.set(toX(start.x - 140), toY(sim.terrain.heightAt(start.x - 140)), -1.2);
  group.add(sign);
  if (typeof sign.userData.dispose === 'function') onDispose(sign.userData.dispose as () => void);

  const tentX = start.x - 235;
  const tent = makeCampTent();
  tent.position.set(toX(tentX), toY(sim.terrain.heightAt(tentX)) - 0.04, -2.5);
  tent.rotation.y = 0.38;
  decor.add(tent);

  const packX = start.x - 185;
  const pack = makeCampPack();
  pack.position.set(toX(packX), toY(sim.terrain.heightAt(packX)) - 0.02, -1.9);
  pack.rotation.y = 0.55;
  decor.add(pack);

  const fireX = start.x - 85;
  const campfire = makeCampfire();
  campfire.position.set(toX(fireX), toY(sim.terrain.heightAt(fireX)) - 0.02, -2.1);
  group.add(campfire);
  const staticFlames: THREE.Object3D[] = [];
  const campFlame = campfire.getObjectByName('flame');
  if (campFlame) staticFlames.push(campFlame);

  // Planted a step before the finish and well back in its own lane, so it frames Gary when he wins instead of
  // sitting on top of him. Its pennant streams away from him, in the wind coming down off the summit (the same wind
  // that bends the trees up here).
  const flagX = summitX - SUMMIT_FLAG_BACK_PX;
  const { group: summitFlag, flag } = makeSummitFlag();
  summitFlag.position.set(toX(flagX), toY(sim.terrain.heightAt(flagX)), SUMMIT_FLAG_Z);
  summitFlag.rotation.y = Math.PI;
  group.add(summitFlag);
  const vignettes = buildVignettes(sim, group, decor, biomes);
  onDispose(() => vignettes.dispose());

  // Marmot spectators watch the climb from behind the lane, each performing a mountain-specific gag.
  const marmots: MarmotActor[] = [];
  for (const cameo of sim.level.marmots ?? []) {
    const rig = makeMarmot({ beanie: cameo.beanie, gag: cameo.gag });
    const facing = cameo.facing ?? 1;
    rig.root.scale.setScalar(0.95);
    const groundY = toY(topSurfaceY(sim, cameo.x));
    rig.root.position.set(toX(cameo.x), groundY, cameo.z ?? -2.1);
    rig.root.userData.baseY = groundY;
    rig.root.userData.baseRotY = facing * 1.23;
    rig.root.rotation.y = facing * 1.23;
    group.add(rig.root);
    const geometries = new Set<THREE.BufferGeometry>();
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) geometries.add(m.geometry);
    });
    for (const geometry of geometries) onDispose(() => geometry.dispose());
    marmots.push({
      rig,
      x: cameo.x,
      facing,
      beanie: Boolean(cameo.beanie),
      gag: cameo.gag,
      gustReact: 0,
      gustDir: 1,
    });
  }
  return { flag, vignettes, staticFlames, marmots };
}
