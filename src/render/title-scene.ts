import { guardianDesk, type DeskCue } from './story/guardian-desk';
import { TitleProps } from './title-props';
import { TitleAntics, type TitleVisitMemory } from './title-antics';
import * as THREE from 'three';
import type {
  BoulderSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  ShrineMonumentId,
  TetherSkinId,
  ChronoSkinId,
} from '../sim/citations';
import type { CosmeticPreviewPayload } from '../sim/cosmetic-slots';
import { TetherTrim } from './models/tether-trim';
import { ChronoView } from './chrono-view';
import { UNIT } from './coords';
import type { ChronoBubble } from '../sim/powers';
import { POWERS } from '../sim/config';
import { bakeStatic } from './bake';
import { DEFAULT_BIOME_MAP } from './biomes';
import { toLen } from './coords';
import { makeGary } from './gary-model';
import { makeContactShadow, part, toon } from './materials';
import { makeBoulder, makeCampTent, makeCloud, makeBush, makeMarmot, makeRock, makeShrine, makeTree } from './models';
import {
  BOULDER_SKIN_SPARKLES,
  EARTH_SKIN_SPARKLES,
  NIMBUS_SKIN_SPARKLES,
  TETHER_SKIN_BEAM,
  TETHER_SKIN_SPARKLES,
  buildEarthSkinModel,
  animatePowerModel,
  buildNimbusSkinModel,
  makeTetherAnchorModel,
  type EarthSkinModel,
  type NimbusSkinMatEntry,
} from './models/power-cosmetics';
import { getPowerFxRecipe } from './power-fx-themes';

function place<T extends THREE.Object3D>(parent: THREE.Object3D, item: T, x: number, y: number, z: number) {
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

export type TitlePokeTarget = 'gary' | 'marmot' | 'sun';
export type GaryPokeKind = 'beanie' | 'teeter' | 'spin';

export interface TitlePokeAnchor {
  target: TitlePokeTarget;
  ndcX: number;
  ndcY: number;
}

/** Generous normalized-device-coordinate hit radii for the three title landmarks. */
const POKE_HIT_RADII: Record<TitlePokeTarget, number> = { gary: 0.18, marmot: 0.13, sun: 0.15 };
/** How long the marmot and sun react after a poke before settling back to idle. */
const POKE_SECONDS = 0.85;
/** How long Gary's escalating poke reactions play. */
export const GARY_POKE_SECONDS = 1.45;
/** Resting local height of Gary's beanie above his head group (see makeHead in gary-model.ts). */
const GARY_HAT_REST_Y = 0.23;
const GARY_POKE_KINDS: readonly GaryPokeKind[] = ['beanie', 'teeter', 'spin'];
const WIND_DECAY = 2.4;
const WIND_LIMIT = 1.2;
const WIND_ACTIVE = 0.03;
const CLOUD_DRIFT_LIMIT = 3.4;

interface TitleWindRibbon {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  spin: number;
}

interface StageSparkle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

// Tapered brush-stroke curl, matching the in-game wind streaks in fx.ts.
const windRibbon = new THREE.Shape();
windRibbon.moveTo(-1.3, 0);
windRibbon.bezierCurveTo(-0.4, 0.04, 0.75, -0.25, 0.72, 0.1);
windRibbon.bezierCurveTo(0.7, 0.35, 0.35, 0.26, 0.51, 0.1);
windRibbon.bezierCurveTo(0.24, 0.26, 0.7, 0.46, 0.78, 0.14);
windRibbon.bezierCurveTo(0.88, -0.34, -0.1, -0.1, -1.3, 0);
const WIND_RIBBON_GEO = new THREE.ShapeGeometry(windRibbon);

// Shared module-level geometries for Locker 3D stage effects (never disposed on TitleScene teardown).
const STAGE_SPARKLE_GEO = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.028 : 0.095;
    const a = (i / 8) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
})();
const STAGE_PRESTIGE_GEO = new THREE.CircleGeometry(1.12, 28);
const TETHER_PREVIEW_CURVE = new THREE.QuadraticBezierCurve3(
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0.32, -0.5, 0.14),
  new THREE.Vector3(0.78, -1.16, -0.1),
);
const TETHER_PREVIEW_BEAM_GEO = new THREE.TubeGeometry(TETHER_PREVIEW_CURVE, 14, 0.05, 6, false);
const TETHER_PREVIEW_CORE_GEO = new THREE.TubeGeometry(TETHER_PREVIEW_CURVE, 14, 0.022, 5, false);
const STAGE_SPARKLE_POOL = 10;
const SHRINE_PREVIEW_SCALE = 0.68;
const SHRINE_POP_SECONDS = 0.26;
const LOCKER_NOD_SECONDS = 0.45;
const SHELF_X = -0.82;
const SHELF_Z = 0.28;
const EARTH_PREVIEW_HEIGHT = 1.6;
const EARTH_PREVIEW_SCALE = 0.78;
const EARTH_RISE_SECONDS = 0.26;
const BOULDER_PREVIEW_RADIUS = 0.46;
const BOULDER_SHELF_Y = BOULDER_PREVIEW_RADIUS + 0.02;
const BOULDER_DROP_SECONDS = 0.36;
const BOULDER_BOUNCE_SECONDS = 0.46;
const NIMBUS_PREVIEW_Y = 0.85;
const NIMBUS_PREVIEW_SCALE = 0.72;
const NIMBUS_BOUNCE_SECONDS = 0.52;
const TETHER_PREVIEW_Y = 2.0;
const TETHER_PREVIEW_SCALE = 0.82;
const TETHER_PREVIEW_ANIM_SECONDS = 0.55;
const TETHER_PREVIEW_SPARKLES = 4;

interface EarthPreviewEntry {
  holder: THREE.Group;
  model: EarthSkinModel;
}

interface BoulderPreviewEntry {
  holder: THREE.Group;
  model: THREE.Group;
}

interface NimbusPreviewEntry {
  group: THREE.Group;
  mats: NimbusSkinMatEntry[];
}

function easeOutBack(u: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

function makePrestigeGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 245, 178, 0.92)');
  grad.addColorStop(0.45, 'rgba(255, 208, 74, 0.48)');
  grad.addColorStop(0.8, 'rgba(255, 184, 48, 0.14)');
  grad.addColorStop(1, 'rgba(255, 184, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const scratchDirection = new THREE.Vector3();
const scratchCursor = new THREE.Vector3();
const scratchMarmotCursor = new THREE.Vector3();
const scratchHand = new THREE.Vector3();

/** Golden god-sparkle that hovers at the cursor while Gary and the marmot watch it. */
function makeGodSparkle(ownedMaterials: Set<THREE.Material>) {
  const group = new THREE.Group();
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffc83d,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    depthTest: false,
  });
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xffef9a,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfffbe0,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  ownedMaterials.add(haloMat);
  ownedMaterials.add(starMat);
  ownedMaterials.add(coreMat);

  const ray = 0.115,
    waist = 0.032;
  const starShape = new THREE.Shape();
  starShape.moveTo(0, ray);
  starShape.lineTo(waist, waist);
  starShape.lineTo(ray, 0);
  starShape.lineTo(waist, -waist);
  starShape.lineTo(0, -ray);
  starShape.lineTo(-waist, -waist);
  starShape.lineTo(-ray, 0);
  starShape.lineTo(-waist, waist);
  starShape.closePath();

  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), haloMat);
  halo.position.z = -0.01;
  halo.renderOrder = 9;
  const star = new THREE.Mesh(new THREE.ShapeGeometry(starShape), starMat);
  star.position.z = 0.01;
  star.renderOrder = 10;
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), coreMat);
  core.position.z = 0.02;
  core.renderOrder = 11;
  group.add(halo, star, core);
  return { group, star, halo };
}

/** Picks the closest pokeable title landmark within its hit radius, or null when none was clicked. */
export function pickTitlePokeTarget(
  anchors: readonly TitlePokeAnchor[],
  ndcX: number,
  ndcY: number,
): TitlePokeTarget | null {
  let best: TitlePokeTarget | null = null;
  let bestDistance = Infinity;
  for (const anchor of anchors) {
    const distance = Math.hypot(anchor.ndcX - ndcX, anchor.ndcY - ndcY);
    if (distance <= POKE_HIT_RADII[anchor.target] && distance < bestDistance) {
      best = anchor.target;
      bestDistance = distance;
    }
  }
  return best;
}

// Broken snow lines across the front ridges of a distant peak.
function mountain(light: number, shade: number, ownedMaterials: Set<THREE.Material>) {
  const vertices: number[] = [],
    colors: number[] = [];
  const apex = new THREE.Vector3(0, 0, 0);
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: number) {
    vertices.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    const rgb = new THREE.Color(color).toArray();
    colors.push(...rgb, ...rgb, ...rgb);
  }
  let foot = new THREE.Vector3(-1.25, -1, 0);
  let snow = foot.clone().multiplyScalar(0.4);
  const line = [0.23, 0.45, 0.29, 0.53, 0.32, 0.38, 0.22, 0.47, 0.3, 0.41];
  line.forEach((height, i) => {
    const end = new THREE.Vector3((i - 4) * 0.25, -1, i % 2 ? 0.4 : 0.1);
    const cap = end.clone().multiplyScalar(height);
    cap.x += 0.047 * Math.sin(i * 8);
    cap.y *= 0.86;
    const lit = i % 2 === 0;
    face(apex, snow, cap, lit ? 0xfffdf1 : 0xc7e8fc);
    face(snow, foot, end, lit ? light : shade);
    face(snow, end, cap, lit ? light : shade);
    foot = end;
    snow = cap;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  ownedMaterials.add(mat);
  return new THREE.Mesh(geo, mat);
}

/** Painterly clay-and-cobble face matching the in-game cliffPrint cutaway treatment. */
function cliffPrintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const shade = c.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, '#b9815d');
  shade.addColorStop(0.28, '#9e7558');
  shade.addColorStop(0.72, '#7e6352');
  shade.addColorStop(1, '#4b3b35');
  c.fillStyle = shade;
  c.fillRect(0, 0, 512, 256);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Wavy sediment strata.
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? 'rgba(255, 210, 160, 0.12)' : 'rgba(45, 26, 30, 0.16)';
    c.beginPath();
    c.moveTo(0, 18 + i * 38);
    for (let x = 0; x <= 512; x += 32) {
      c.lineTo(x, 18 + i * 38 + 9 * Math.sin(x * 0.018 + i * 1.7) + 4 * Math.sin(x * 0.06 + i));
    }
    c.lineTo(512, 256);
    c.lineTo(0, 256);
    c.closePath();
    c.fill();
  }

  // Faceted painted cobbles and soil flecks.
  for (let i = 0; i < 85; i++) {
    const x = rand() * 512;
    const y = 12 + rand() * 236;
    const r = 2.5 + rand() * 11;
    const sides = 5 + Math.floor(rand() * 3);
    const light = rand() > 0.48;
    c.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + rand() * 0.25;
      const rr = r * (0.72 + rand() * 0.34);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.62;
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = light ? 'rgba(255, 214, 166, 0.2)' : 'rgba(48, 28, 30, 0.24)';
    c.fill();
  }

  // Hanging soil roots under the top lip.
  c.lineCap = 'round';
  for (let x = 18; x < 512; x += 42 + rand() * 60) {
    const h = 18 + rand() * 34;
    c.strokeStyle = 'rgba(60, 30, 28, 0.48)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x - 4, h * 0.55);
    c.lineTo(x + 3, h);
    c.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function cliff(ownedMaterials: Set<THREE.Material>, ownedTextures: Set<THREE.Texture>) {
  const group = new THREE.Group();
  const rim = [
    [-2.56, -3],
    [-1, -3],
    [0.98, -1.5],
    [1.53, -0.35],
    [1.32, 0.44],
    [0.7, 0.78],
    [-0.2, 0.92],
    [-1, 1.22],
    [-2.1, 1.28],
    [-2.75, 1.75],
    [-3.19, 1.42],
    [-2.96, 0.32],
  ];
  const shape = new THREE.Shape(rim.map(([x, z]) => new THREE.Vector2(x, -z)));
  function layer(depth: number, y: number, color: number) {
    const slab = part(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), color, { outline: 0.014 });
    slab.rotation.x = -Math.PI / 2;
    slab.receiveShadow = true;
    return place(group, slab, 0, y - depth, 0);
  }
  layer(0.12, 0, 0x97d63d);
  // Split each face into uneven facets, sloping the bluff back below the lip.
  const points: number[] = [],
    uvs: number[] = [];
  const push = (p: number[]) => {
    points.push(p[0], p[1], p[2]);
    uvs.push(((p[0] + 3.2) / 5) * 2.2, (p[1] + 2.4) / 2.4);
  };
  for (let i = 0; i < rim.length; i++) {
    const [x, z] = rim[i],
      [u, v] = rim[(i + 1) % rim.length];
    const a = [x, -0.1, z],
      b = [u, -0.1, v];
    const c = [x * 0.72 - 0.88, -2.4, z * 0.7],
      d = [u * 0.72 - 0.88, -2.4, v * 0.7];
    const mid = [(x + u) / 2 - 0.18, -0.47 + 0.17 * Math.sin(i * 7), (z + v) / 2 + 0.22];
    for (const p of [a, b, mid, a, mid, c, c, mid, d, mid, b, d]) push(p);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  // Clone the cached 3-step toon material so the title cliff uses the same cel ramp as gameplay.
  const cliffMat = toon(0xffffff).clone();
  const cliffMap = cliffPrintTexture();
  cliffMat.map = cliffMap;
  cliffMat.side = THREE.DoubleSide;
  ownedMaterials.add(cliffMat);
  ownedTextures.add(cliffMap);
  group.add(new THREE.Mesh(geo, cliffMat));
  return group;
}

export class TitleScene {
  readonly desk?: ReturnType<typeof guardianDesk>;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-5, 5, 2.5, -2.5, 0.1, 80);
  private stage = new THREE.Group();
  private showroom = new THREE.Group();
  private backdropTint = new THREE.MeshBasicMaterial({ color: 0xffe6a7 });
  private lightRing = new THREE.MeshBasicMaterial({ color: 0xffd958 });
  private previewYaw = 0;
  private camp!: THREE.Object3D;
  private pennant?: number;
  private backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  /** GPU resources owned exclusively by this diorama (shared material caches are left untouched). */
  private ownedMaterials = new Set<THREE.Material>();
  private ownedTextures = new Set<THREE.Texture>();
  private retainedGeometries = new Set<THREE.BufferGeometry>();
  private sky = new THREE.Group();
  private props: TitleProps;
  private movingCloud: THREE.Group | null = null;
  private rewind = false;
  private lastPose: GaryPokeKind = 'spin';
  readonly antics: TitleAntics;
  private sunFace = new THREE.Group();
  private shades = new THREE.Group();
  private brows = new THREE.Group();
  private orbit = new THREE.Group();
  private borrowedHat = new THREE.Group();
  private sunCover = 0;
  private sun = new THREE.Group();
  private peak = mountain(0x85bce7, 0x5895d1, this.ownedMaterials);
  private clouds: THREE.Group[] = [];
  private gary = makeGary();
  private lockerSmile = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.063, 0.116, 0.231),
      new THREE.Vector3(0, 0.065, 0.23),
      new THREE.Vector3(0.063, 0.116, 0.231),
    ), 12, 0.009, 6),
    this.gary.mouth.material,
  );
  private skinId: GarySkinId = 'classic';
  private powerFxId: PowerFxId = 'classic';
  private previewShrineId: ShrineMonumentId | null = null;
  private shrineCache = new Map<ShrineMonumentId, THREE.Group>();
  private shrineHolder = new THREE.Group();
  private shrinePop = 1;
  private previewNimbus = new THREE.Group();
  private chronoHolder = new THREE.Group();
  private chronoPreview = new ChronoView(this.chronoHolder);
  private chronoDemo: ChronoBubble | null = null;
  private chronoElapsed = 0;
  private previewTether = new THREE.Group();
  private tetherTrim = new TetherTrim(this.previewTether);
  private previewTetherId: TetherSkinId | null = null;
  private previewTetherBuiltPowerFx: PowerFxId = 'classic';
  private previewTetherModel: THREE.Group | null = null;
  private previewTetherSpinParts: THREE.Object3D[] = [];
  private previewTetherAnim = 0;
  private previewTetherBeamMat!: THREE.MeshBasicMaterial;
  private previewTetherCoreMat!: THREE.MeshBasicMaterial;
  private previewTetherSparkMats: THREE.MeshBasicMaterial[] = [];
  private previewTetherSparkles: THREE.Mesh[] = [];
  private previewEarthId: EarthSkinId | null = null;
  private previewBoulderId: BoulderSkinId | null = null;
  private previewNimbusId: NimbusSkinId | null = null;
  private earthPreviewCache = new Map<EarthSkinId, EarthPreviewEntry>();
  private boulderPreviewCache = new Map<BoulderSkinId, BoulderPreviewEntry>();
  private nimbusPreviewCache = new Map<NimbusSkinId, NimbusPreviewEntry>();
  private earthRiseElapsed = EARTH_RISE_SECONDS;
  private boulderAnimElapsed = BOULDER_DROP_SECONDS + BOULDER_BOUNCE_SECONDS;
  private nimbusBounceElapsed = NIMBUS_BOUNCE_SECONDS;
  private prestigeGlow!: THREE.Mesh;
  private prestigeGlowMat!: THREE.MeshBasicMaterial;
  private prestigeActive = false;
  private prestigeLevel = 0;
  private stageSparkles: StageSparkle[] = [];
  private lockerNod = 0;
  private reducedMotion = false;
  private wardrobePreviewActive = false;
  private friend = makeMarmot();
  private time = 0;
  private disposed = false;
  private pointerActive = false;
  private dragTarget: THREE.Vector2 | null = null;
  private dragOffset = new THREE.Vector2();
  private headAim = new THREE.Vector2();
  private pointerX = 0;
  private pointerY = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private gazeX = 0;
  private gazeY = 0;
  private gazeWeight = 0;
  private marmotGazeX = 0;
  private marmotGazeY = 0;
  private marmotGazeWeight = 0;
  private garyPoke = 0;
  private garyPokeKind: GaryPokeKind = 'beanie';
  private garyPokeIndex = 0;
  private marmotPoke = 0;
  private sunPoke = 0;
  private windX = 0;
  private windY = 0;
  private cloudOffset = 0;
  private ribbons: TitleWindRibbon[] = [];
  private tent: THREE.Group;
  private sparkle: THREE.Group;
  private sparkleStar: THREE.Mesh;
  private sparkleHalo: THREE.Mesh;

  constructor(clears?: readonly string[], private readonly cue: (sound: DeskCue) => void = () => {}, visit?: TitleVisitMemory) {
    this.antics = new TitleAntics(visit);
    if (clears) this.desk = guardianDesk(this.camera, this.stage, this.sky, clears, cue);
    const { scene, camera, sky, stage, sun, gary, friend } = this;
    this.props = new TitleProps(stage, sky, this.ownedMaterials, this.retainedGeometries);
    this.ownedMaterials.add(this.backdrop.material as THREE.Material);
    scene.add(camera, stage, new THREE.HemisphereLight(0xfff9f0, 0xc7d6ff, 1.68));
    const key = place(scene, new THREE.DirectionalLight(0xffedcf, 2.12), 4, 7, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.014;
    key.shadow.bias = -0.0003;
    camera.position.set(0, 3.1, 10);
    camera.lookAt(0, 1.29, 0);
    camera.add(sky);
    const sparkle = makeGodSparkle(this.ownedMaterials);
    this.sparkle = sparkle.group;
    this.sparkleStar = sparkle.star;
    this.sparkleHalo = sparkle.halo;
    this.sparkle.visible = false;
    scene.add(this.sparkle);
    this.retainedGeometries.add(WIND_RIBBON_GEO);
    this.retainedGeometries.add(STAGE_SPARKLE_GEO);
    this.retainedGeometries.add(STAGE_PRESTIGE_GEO);
    const gradient = this.backdrop.geometry;
    const top = new THREE.Color(0x58bafa).toArray(),
      bottom = new THREE.Color(0xfffce1).toArray();
    gradient.setAttribute('color', new THREE.Float32BufferAttribute([...top, ...top, ...bottom, ...bottom], 3));
    place(sky, this.backdrop, 0, 0, -60);
    sky.add(this.peak, sun);
    for (let i = 0; i < 8; i++) {
      const m = mountain(0xb5ddf4, 0x95c5ed, this.ownedMaterials);
      place(sky, m, (i - 3) * 2.6, 0.35 + 0.65 * Math.cos(i * 4), -44 - i * 0.9).scale.set(4, 4.8, 3);
    }
    // Low foothills break up the long slopes behind the ledge.
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0x78b5cd : 0x8bc6dd });
      this.ownedMaterials.add(mat);
      const hill = new THREE.Mesh(new THREE.DodecahedronGeometry(1), mat);
      hill.rotation.z = 0.32 * Math.sin(i * 24);
      place(sky, hill, (i - 3) * 2, -3.2 + 0.38 * Math.sin(i * 5), -30 + i).scale.set(2.4, 1.98, 1);
    }
    const gold = new THREE.MeshBasicMaterial({ color: 0xffdb57 });
    this.ownedMaterials.add(gold);
    for (let i = 1; i <= 12; i++) {
      const glow = new THREE.MeshBasicMaterial({
        color: 0xffef96,
        transparent: true,
        opacity: 0.066,
        depthWrite: false,
      });
      this.ownedMaterials.add(glow);
      place(sun, new THREE.Mesh(new THREE.CircleGeometry(0.26 + i * 0.03, 48), glow), 0, 0, -0.1);
    }
    const sunInk = new THREE.MeshBasicMaterial({ color: 0x302237 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xbdf6ff });
    this.ownedMaterials.add(sunInk);
    this.ownedMaterials.add(shine);
    sun.add(this.sunFace);
    this.sunFace.add(this.brows, this.shades);
    for (const side of [-1, 1]) {
      place(this.sunFace, new THREE.Mesh(new THREE.SphereGeometry(0.027), sunInk), side * 0.09, 0.02, 0.25);
      place(this.brows, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.024, 0.02), sunInk),
        side * 0.09, 0.09, 0.26).rotation.z = side * 0.4;
      place(this.shades, new THREE.Mesh(new THREE.CircleGeometry(0.097, 18), sunInk),
        side * 0.108, 0.01, 0.29).scale.y = 0.81;
      place(this.shades, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.074, 0.01), shine),
        side * 0.108 - 0.03, 0.023, 0.30).rotation.z = -0.55;
    }
    place(this.shades, new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.032, 0.02), sunInk), 0, 0.056, 0.29);
    place(this.sunFace, new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 6, 16, Math.PI), sunInk),
      0, -0.065, 0.258).rotation.z = Math.PI;
    const amber = new THREE.MeshBasicMaterial({ color: 0xffa000 });
    this.ownedMaterials.add(amber);
    stage.add(this.orbit, this.borrowedHat);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      place(this.orbit, new THREE.Mesh(STAGE_SPARKLE_GEO, amber),
        Math.cos(angle) * 0.57, 0.055 * (i % 2), Math.sin(angle) * 0.57);
    }
    sun.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 24), gold));
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      const ray = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, i % 2 ? 0.12 : 0.22), gold);
      place(sun, ray, -0.46 * Math.sin(a), 0.46 * Math.cos(a), 0).rotation.z = a;
    }
    for (let i = 0; i < 5; i++)
      this.clouds.push(
        place(sky, makeCloud(0.25 + 0.05 * (i % 3), i), 0, [1.84, 1.46, -0.55, -1.72, -0.9][i], -23 - i),
      );
    this.clouds.forEach((c) => {
      c.scale.x *= 2.1;
      // Cloud meshes reuse the preloaded asset cache's geometries/materials; keep them alive.
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) this.retainedGeometries.add(m.geometry);
      });
    });
    const decor = new THREE.Group();
    decor.add(cliff(this.ownedMaterials, this.ownedTextures));
    for (const [x, size, variant] of [
      [-2.11, 0.69, 1],
      [-1.65, 0.45, 2],
      [-1.22, 0.58, 0],
      [-2.52, 0.4, 2],
    ]) {
      place(decor, makeTree(size, 0.4, 'pine', variant, { outline: false }), x, 0, -2.28);
    }
    for (const [x, z, size] of [
      [-2.31, -0.35, 0.62],
      [-0.82, -1, 0.45],
      [-2.54, 0.18, 0.42],
    ]) {
      place(decor, makeBush(size, true), x, 0, z);
    }
    for (const [x, z, size] of [
      [-0.88, 0.77, 0.35],
      [-0.58, 0.7, 0.18],
      [0.6, 0.49, 0.13],
      [-2.31, 0.98, 0.28],
    ]) {
      place(decor, makeRock(size, false, 2), x, 0, z).scale.y *= 0.65;
    }
    const blade = new THREE.ConeGeometry(0.026, 0.16, 4);
    const petal = new THREE.SphereGeometry(0.024, 6, 4);
    for (let i = 0; i < 17; i++) {
      const x = 1.28 - i * 0.259,
        z = 0.33 + i * 0.086 + 0.092 * Math.sin(i * 4);
      for (let j = -1; j <= 1; j++) {
        const grass = part(blade, j ? 0x418033 : 0x69a828, { outline: false, castShadow: false });
        place(decor, grass, x + 0.04 * j, 0.047, z).rotation.z = -0.63 * j + 0.24 * Math.cos(i);
        grass.scale.y = 0.68 + 0.3 * Math.sin(4 * i + j);
      }
      if (i % 5 === 4 || i === 10) {
        const flower = place(decor, new THREE.Group(), x, 0.124, z);
        for (let k = 0; k < 5; k++) {
          const a = (k * 2 * Math.PI) / 5;
          place(flower, part(petal, 0xfffcea, { outline: false }), 0.033 * Math.sin(a), 0.033 * Math.cos(a), 0);
        }
        place(flower, part(petal, 0xffb612, { outline: false }), 0, 0, 0.018);
      }
    }
    const bakedDecor = bakeStatic(decor);
    blade.dispose();
    petal.dispose();
    // The tent stays its own stage child so gusts can lean and squash it without re-baking the camp.
    const tent = makeCampTent();
    place(stage, tent, -1.53, 0, -0.95).scale.setScalar(0.5);
    tent.rotation.y = 0.63;
    tent.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) this.retainedGeometries.add(m.geometry);
    });
    this.tent = tent;
    stage.add(bakedDecor, gary.root, friend.root);
    this.camp = bakedDecor;
    this.ownedMaterials.add(this.backdropTint);
    this.ownedMaterials.add(this.lightRing);
    const ink = new THREE.MeshBasicMaterial({ color: 0x23334b });
    const ivory = new THREE.MeshBasicMaterial({ color: 0xfff6db });
    this.ownedMaterials.add(ink);
    this.ownedMaterials.add(ivory);
    // Concentric enamel disks frame the silhouette without changing the title camera.
    for (const [radius, z, mat] of [[1.67, -1.64, ink], [1.63, -1.63, ivory], [1.55, -1.62, this.backdropTint]] as const) {
      const disk = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), mat);
      disk.position.set(-0.23, 1.03, z);
      this.showroom.add(disk);
    }
    const glint = new THREE.OctahedronGeometry(1);
    for (const [x,y] of [[-1.28,1.55],[-0.99,1.92],[0.75,1.72],[0.97,1.37],[0.82,0.54]]) {
      const gem = new THREE.Mesh(glint, ivory);
      gem.position.set(x, y, -1.54);
      gem.scale.set(0.059, 0.126, 0.04);
      this.showroom.add(gem);
    }
    for (const [radius, y, mat] of [[1.4,-0.24,ink], [1.38,-0.17,this.lightRing], [1.38,-0.09,ink], [1.34,-0.052,ivory]] as const) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.1, 48), mat);
      base.position.set(-0.24, y, 0);
      this.showroom.add(base);
    }
    this.showroom.visible = false;
    stage.add(this.showroom);
    // Gary shares module-level geometries and outlineGeoCache buffers with gameplay GaryView/SouvenirView.
    gary.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) this.retainedGeometries.add(m.geometry);
    });
    const friendShadow = place(stage, makeContactShadow(0.72, 0.39), 0, 0.009, 0);
    const garyShadow = place(stage, makeContactShadow(0.41, 0.29), 1, 0.009, -0.09);
    // Contact-shadow geometry/material are shared with the gameplay scene.
    this.retainedGeometries.add(friendShadow.geometry);
    this.retainedGeometries.add(garyShadow.geometry);
    friend.root.position.set(1, 0, -0.09);
    friend.root.rotation.y = 1.23;
    this.applyGaryRestPose();
    this.buildLockerStageProps();
  }

  private buildLockerStageProps() {
    // Module-level shared stage geometries must survive TitleScene.dispose() across climbs.
    this.retainedGeometries.add(WIND_RIBBON_GEO);
    this.retainedGeometries.add(STAGE_SPARKLE_GEO);
    this.retainedGeometries.add(STAGE_PRESTIGE_GEO);

    // 1. Live 3D Shrine Monument pedestal seated on the clear left cliff shelf beside Gary.
    this.shrineHolder.name = 'lockerShrineHolder';
    this.shrineHolder.position.set(SHELF_X, 0, SHELF_Z);
    this.shrineHolder.scale.setScalar(SHRINE_PREVIEW_SCALE);
    this.shrineHolder.visible = false;
    this.chronoHolder.position.set(SHELF_X, 1.04, 0);
    this.stage.add(this.chronoHolder);
    this.stage.add(this.shrineHolder);

    // 2. Pooled Nimbus preview container (each skin cached lazily; classic prebuilt hidden for GEO reuse).
    this.previewNimbus.name = 'lockerPreviewNimbus';
    this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y, SHELF_Z);
    this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
    this.previewNimbus.visible = false;
    this.stage.add(this.previewNimbus);
    this.getNimbusPreview('classic');

    // 2b. Live 3D Halo Tether preview above the shelf with a shimmering beam arcing down toward Gary.
    this.retainedGeometries.add(TETHER_PREVIEW_BEAM_GEO);
    this.retainedGeometries.add(TETHER_PREVIEW_CORE_GEO);
    this.previewTether.name = 'lockerPreviewTether';
    this.previewTether.position.set(SHELF_X, TETHER_PREVIEW_Y, SHELF_Z);
    this.previewTether.scale.setScalar(TETHER_PREVIEW_SCALE);
    this.previewTether.visible = false;
    this.stage.add(this.previewTether);
    this.previewTetherBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.previewTetherCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf0,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.add(this.previewTetherBeamMat);
    this.ownedMaterials.add(this.previewTetherCoreMat);
    const tetherBeam = new THREE.Mesh(TETHER_PREVIEW_BEAM_GEO, this.previewTetherBeamMat);
    tetherBeam.name = 'tetherPreviewBeam';
    tetherBeam.renderOrder = 3;
    const tetherCore = new THREE.Mesh(TETHER_PREVIEW_CORE_GEO, this.previewTetherCoreMat);
    tetherCore.name = 'tetherPreviewBeamCore';
    tetherCore.renderOrder = 4;
    this.previewTether.add(tetherBeam, tetherCore);
    for (let i = 0; i < TETHER_PREVIEW_SPARKLES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe36a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMaterials.add(mat);
      this.previewTetherSparkMats.push(mat);
      const sparkle = new THREE.Mesh(STAGE_SPARKLE_GEO, mat);
      sparkle.name = `tetherPreviewSparkle:${i}`;
      sparkle.visible = false;
      sparkle.renderOrder = 5;
      this.previewTether.add(sparkle);
      this.previewTetherSparkles.push(sparkle);
    }

    // 3. Soft golden Prestige Rim Glow behind Gary for Trophy unlocks (Silver/Golden Deity, Golden Gary).
    const glowTex = makePrestigeGlowTexture();
    if (glowTex) this.ownedTextures.add(glowTex);
    this.prestigeGlowMat = new THREE.MeshBasicMaterial({
      color: glowTex ? 0xffffff : 0xffe066,
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.ownedMaterials.add(this.prestigeGlowMat);
    this.prestigeGlow = new THREE.Mesh(STAGE_PRESTIGE_GEO, this.prestigeGlowMat);
    this.prestigeGlow.name = 'lockerPrestigeGlow';
    this.prestigeGlow.position.set(0, 0.96, -0.46);
    this.prestigeGlow.visible = false;
    this.stage.add(this.prestigeGlow);

    // 4. Pooled celebration / Power FX sparkles around Gary's head.
    for (let i = 0; i < STAGE_SPARKLE_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe36a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMaterials.add(mat);
      const mesh = new THREE.Mesh(STAGE_SPARKLE_GEO, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.stage.add(mesh);
      this.stageSparkles.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.7, active: false });
    }
  }

  private applyGaryRestPose() {
    const gary = this.gary;
    gary.body.rotation.y = 1.22;
    gary.hipL.rotation.x = 0.33;
    gary.hipR.rotation.x = -0.32;
    gary.head.add(this.lockerSmile);
    this.setGaryExpression();
    gary.mouth.scale.y = 0.94;
    gary.pupilL.position.y += 0.016;
    gary.pupilR.position.y += 0.016;
  }

  private setGaryExpression() {
    this.lockerSmile.visible = this.wardrobePreviewActive;
    this.gary.mouth.visible = this.gary.teeth.visible = !this.wardrobePreviewActive;
  }

  setSkin(skinId: GarySkinId, celebrate = false, pennant?: number) {
    if (skinId === this.skinId && pennant === this.pennant) return;
    if (this.antics.stolen) this.antics.returnHat();
    this.borrowedHat.clear();
    this.pennant = pennant;
    if (this.antics.trick !== 'mismatch') this.antics.trick = null;
    this.antics.hatBackwards = false;
    this.stage.remove(this.gary.root);
    this.gary = makeGary(skinId, pennant);
    this.skinId = skinId;
    this.gary.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
    });
    this.applyGaryRestPose();
    this.stage.add(this.gary.root);
    if (celebrate && !this.reducedMotion) {
      this.garyPokeKind = 'spin';
      this.garyPoke = 0.65;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    if (reducedMotion && !this.reducedMotion) {
      this.antics.switchMenu();
      this.antics.returnHat();
      this.sunCover = 0;
    }
    this.reducedMotion = reducedMotion;
  }

  /** Frames Gary in the open right half while the title Wardrobe clipboard is docked left. */
  setShowcase(yaw: number, tint: string) {
    if (yaw !== this.previewYaw && this.wardrobePreviewActive && !this.reducedMotion) this.antics.turn(yaw - this.previewYaw);
    this.previewYaw = yaw;
    this.lightRing.color.set(tint);
    this.backdropTint.color.set(tint).lerp(new THREE.Color(0xfff8eb), 0.48);
  }

  setWardrobePreview(active: boolean) {
    if (this.wardrobePreviewActive !== active) {
      this.antics.switchMenu();
      this.garyPoke = this.sunPoke = this.sunCover = 0;
    }
    this.showroom.visible = active;
    this.releaseCloud();
    this.tent.visible = this.camp.visible = this.friend.root.visible = !active;
    if (!active) this.previewYaw = 0;
    this.wardrobePreviewActive = active;
    this.setGaryExpression();
  }

  private emitStageSparkles(
    count: number,
    colors: readonly number[],
    origin: { x?: number; y?: number; z?: number } = {},
  ) {
    if (this.reducedMotion) return;
    const cx = origin.x ?? 0;
    const cy = origin.y ?? 1.25;
    const cz = origin.z ?? 0.25;
    const n = Math.min(STAGE_SPARKLE_POOL, count);
    const palette = colors.length > 0 ? colors : [0xffe36a];
    for (let i = 0; i < n; i++) {
      const sp = this.stageSparkles[i];
      const angle = (i / n) * Math.PI * 2 + (i % 2) * 0.22;
      const spread = 0.22 + (i % 3) * 0.14;
      sp.active = true;
      sp.life = 0;
      sp.maxLife = 0.58 + (i % 4) * 0.09;
      sp.vx = Math.cos(angle) * (0.9 + (i % 3) * 0.35);
      sp.vy = 1.05 + Math.sin(angle) * 0.45 + (i % 2) * 0.35;
      sp.vz = ((i % 3) - 1) * 0.18;
      sp.mat.color.setHex(palette[i % palette.length]);
      sp.mat.opacity = 0.96;
      sp.mesh.position.set(cx + Math.cos(angle) * spread, cy + Math.sin(angle) * 0.18, cz);
      sp.mesh.scale.setScalar(0.85 + (i % 3) * 0.22);
      sp.mesh.rotation.z = angle;
      sp.mesh.visible = true;
    }
  }

  /** Enthusiastic Locker celebration reaction + pooled sparkle burst around Gary's head. */
  celebrateLocker(kind: 'equip' | 'buy'): { screenX: number; screenY: number } {
    if (this.reducedMotion) {
      this.lockerNod = 1;
    } else {
      this.garyPokeKind = kind === 'buy' ? 'spin' : 'beanie';
      this.garyPoke = kind === 'buy' ? 1 : 0.85;
      const palette = this.powerFxId === 'classic'
        ? [0xffe36a, 0xffc532, 0xfff6c2]
        : getPowerFxRecipe(this.powerFxId).sparkles;
      const colors = this.wardrobePreviewActive ? [this.lightRing.color.getHex(), ...palette] : palette;
      this.emitStageSparkles(kind === 'buy' ? 10 : 8, colors, {
        x: this.gary.root.position.x, y: 1.25 * this.gary.root.scale.y,
      });
    }
    return this.garyBubbleAnchor();
  }

  /** Cycles Gary's expressive pose reactions on demand (Pose! button or clicking Gary). */
  poseGary(): { screenX: number; screenY: number } {
    if (this.reducedMotion) {
      this.lockerNod = 1;
    } else {
      this.antics.trick = null;
      this.rewind = false;
      this.antics.pose();
      if (this.antics.flex) {
        this.garyPoke = 0;
        return this.garyBubbleAnchor();
      }
      if (this.pennant !== undefined) {
        this.garyPoke = 0;
        this.antics.play('set', 'the whole outfit!!');
        this.emitStageSparkles(12, [this.pennant, 0xffefae]);
        return this.garyBubbleAnchor();
      }
      const reaction = GARY_POKE_KINDS[this.garyPokeIndex];
      this.garyPokeIndex = (this.garyPokeIndex + 1) % GARY_POKE_KINDS.length;
      this.lastPose = this.garyPokeKind = reaction;
      this.garyPoke = 1;
    }
    return this.garyBubbleAnchor();
  }

  private hideEarthPreviews() {
    this.previewEarthId = null;
    for (const entry of this.earthPreviewCache.values()) {
      entry.holder.visible = false;
      entry.holder.position.y = 0;
      entry.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
    }
  }

  private hideBoulderPreviews() {
    this.previewBoulderId = null;
    for (const entry of this.boulderPreviewCache.values()) {
      entry.holder.visible = false;
      entry.holder.position.y = BOULDER_SHELF_Y;
      entry.holder.rotation.z = 0;
    }
  }

  private hideNimbusPreviews() {
    this.previewNimbusId = null;
    this.previewNimbus.visible = false;
    for (const entry of this.nimbusPreviewCache.values()) {
      entry.group.visible = false;
      entry.group.scale.setScalar(1);
    }
  }

  private hideShrinePreview() {
    this.previewShrineId = null;
    this.shrineHolder.visible = false;
    this.shrineHolder.clear();
  }

  private hideTetherPreview() {
    this.previewTetherId = null;
    this.previewTether.visible = false;
    this.previewTetherAnim = 0;
    this.disposeTetherPreviewModel();
    for (const sparkle of this.previewTetherSparkles) sparkle.visible = false;
  }

  private disposeTetherPreviewModel() {
    if (!this.previewTetherModel) return;
    const mats = new Set<THREE.Material>();
    const root = this.previewTetherModel;
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) mats.add(mat);
    });
    for (const mat of mats) mat.dispose();
    this.previewTether.remove(root);
    this.previewTetherModel = null;
    this.previewTetherSpinParts = [];
  }

  private applyTetherPreviewPalette(id: TetherSkinId) {
    const beamPal =
      id === 'classic'
        ? (() => {
            const recipe = getPowerFxRecipe(this.powerFxId);
            return { beam: recipe.nimbus.halo, core: 0xfffdf0 };
          })()
        : { beam: TETHER_SKIN_BEAM[id].beam, core: TETHER_SKIN_BEAM[id].core };
    const sparklePal =
      id === 'classic'
        ? this.powerFxId === 'classic'
          ? [0xffe36a, 0xfff6c2, 0xffc532]
          : getPowerFxRecipe(this.powerFxId).sparkles
        : TETHER_SKIN_SPARKLES[id];
    this.previewTetherBeamMat.color.setHex(beamPal.beam);
    this.previewTetherCoreMat.color.setHex(beamPal.core);
    for (let i = 0; i < this.previewTetherSparkMats.length; i++) {
      this.previewTetherSparkMats[i].color.setHex(sparklePal[i % sparklePal.length] ?? 0xffe36a);
    }
  }

  private buildTetherPreviewModel(id: TetherSkinId) {
    this.disposeTetherPreviewModel();
    const model = makeTetherAnchorModel(id, this.powerFxId);
    model.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
    });
    this.previewTetherModel = model.root;
    this.previewTetherBuiltPowerFx = this.powerFxId;
    this.previewTetherSpinParts = model.spinParts;
    this.previewTether.add(model.root);
    this.applyTetherPreviewPalette(id);
  }

  private hideShelfPreviews() {
    this.previewChronoSkin(null);
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
  }

  private getEarthPreview(id: EarthSkinId): EarthPreviewEntry {
    let entry = this.earthPreviewCache.get(id);
    if (!entry) {
      const width = toLen(POWERS.earth.width);
      const model = buildEarthSkinModel(id, width);
      model.setHeight(EARTH_PREVIEW_HEIGHT);
      model.group.position.y = EARTH_PREVIEW_HEIGHT;
      const holder = new THREE.Group();
      holder.name = `lockerPreviewEarth:${id}`;
      holder.position.set(SHELF_X, 0, SHELF_Z);
      holder.scale.setScalar(EARTH_PREVIEW_SCALE);
      holder.visible = false;
      holder.add(model.group);
      holder.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.stage.add(holder);
      entry = { holder, model };
      this.earthPreviewCache.set(id, entry);
    }
    return entry;
  }

  private getBoulderPreview(id: BoulderSkinId): BoulderPreviewEntry {
    let entry = this.boulderPreviewCache.get(id);
    if (!entry) {
      const model = makeBoulder(
        BOULDER_PREVIEW_RADIUS,
        true,
        0,
        400,
        DEFAULT_BIOME_MAP,
        'classic',
        id,
      );
      const halo = model.getObjectByName('halo');
      if (halo) halo.rotation.set(Math.PI / 2, 0, 0, 'ZYX');
      const holder = new THREE.Group();
      holder.name = `lockerPreviewBoulder:${id}`;
      holder.position.set(SHELF_X, BOULDER_SHELF_Y, SHELF_Z);
      holder.visible = false;
      holder.add(model);
      holder.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.stage.add(holder);
      entry = { holder, model };
      this.boulderPreviewCache.set(id, entry);
    }
    return entry;
  }

  private getNimbusPreview(id: NimbusSkinId): NimbusPreviewEntry {
    let entry = this.nimbusPreviewCache.get(id);
    if (!entry) {
      const build = buildNimbusSkinModel(id, this.powerFxId);
      const group = build.group;
      group.name = `lockerPreviewNimbus:${id}`;
      group.visible = false;
      for (const matEntry of build.mats) this.ownedMaterials.add(matEntry.mat);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.previewNimbus.add(group);
      entry = { group, mats: build.mats };
      this.nimbusPreviewCache.set(id, entry);
    }
    return entry;
  }

  private dropNimbusPreview(id: NimbusSkinId) {
    const entry = this.nimbusPreviewCache.get(id);
    if (!entry) return;
    this.previewNimbus.remove(entry.group);
    for (const matEntry of entry.mats) {
      matEntry.mat.dispose();
      this.ownedMaterials.delete(matEntry.mat);
    }
    this.nimbusPreviewCache.delete(id);
  }

  /** Unified Locker preview entry point for every cosmetic slot. */
  previewCosmetic(
    preview: CosmeticPreviewPayload & { active?: boolean; triggerAnim?: boolean; pennant?: number },
  ): void {
    const active = preview.active ?? true;
    const triggerAnim = Boolean(preview.triggerAnim) && active;
    switch (preview.slot) {
      case 'gary':
        this.setSkin(preview.id, false, preview.pennant);
        break;
      case 'gust':
        this.previewPowerFx(preview.id, triggerAnim);
        break;
      case 'earth':
        this.previewEarthSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'boulder':
        this.previewBoulderSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'nimbus':
        this.previewNimbusSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'tether':
        this.previewTetherSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'chrono':
        this.previewChronoSkin(active ? preview.id : null, triggerAnim);
        break;
      case 'shrines':
        this.previewShrine(active ? preview.id : null);
        break;
    }
  }

  /** Applies a Divine FX theme to the Gust stage and optionally fires themed wind ribbons + sparkles. */
  previewPowerFx(id: PowerFxId, fireDemo = false) {
    const changed = this.powerFxId !== id;
    this.powerFxId = id;
    this.chronoPreview.setPowerFxTheme(id);
    if (changed || !this.nimbusPreviewCache.has('classic')) {
      const wasClassicActive = this.previewNimbusId === 'classic';
      if (this.nimbusPreviewCache.has('classic')) this.dropNimbusPreview('classic');
      const classic = this.getNimbusPreview('classic');
      classic.group.visible = wasClassicActive;
      if (wasClassicActive) this.previewNimbus.visible = true;
    }
    if (changed && this.previewTetherId) {
      if (this.previewTetherId === 'classic') this.buildTetherPreviewModel('classic');
      else this.applyTetherPreviewPalette(this.previewTetherId);
    }
    if (!fireDemo) return;
    this.hideShelfPreviews();
    if (this.reducedMotion) return;
    if (this.wardrobePreviewActive) this.antics.play('wind', 'hold on hat!!');
    const recipe = getPowerFxRecipe(id);
    const anchor = this.garyBubbleAnchor();
    const ndcX = Math.max(-0.9, Math.min(0.9, (anchor.screenX - 0.14) * 2 - 1));
    const ndcY = Math.max(-0.8, Math.min(0.8, 1 - (anchor.screenY + 0.16) * 2));
    this.gust(ndcX, ndcY, 1, 0.14, 0.55);
    this.emitStageSparkles(10, recipe.sparkles);
  }

  /** Displays a cached 3D Earth mini-pillar on the left stage shelf, or hides it when null. */
  previewEarthSkin(id: EarthSkinId | null, triggerAnim = false) {
    this.previewEarthId = id;
    if (!id) {
      for (const entry of this.earthPreviewCache.values()) entry.holder.visible = false;
      return;
    }
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
    const entry = this.getEarthPreview(id);
    for (const [skinId, cached] of this.earthPreviewCache) cached.holder.visible = skinId === id;
    entry.holder.visible = true;
    entry.holder.position.set(SHELF_X, 0, SHELF_Z);
    entry.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
    if (triggerAnim && !this.reducedMotion) this.antics.play('pillar', 'i got taller!!');
    this.earthRiseElapsed = triggerAnim && !this.reducedMotion ? 0 : EARTH_RISE_SECONDS;
    entry.holder.position.y = this.reducedMotion || this.earthRiseElapsed >= EARTH_RISE_SECONDS
      ? 0
      : -(EARTH_PREVIEW_HEIGHT * EARTH_PREVIEW_SCALE);
    if (triggerAnim && !this.reducedMotion) {
      this.emitStageSparkles(8, EARTH_SKIN_SPARKLES[id], { x: SHELF_X, y: 0.95, z: SHELF_Z });
    }
  }

  /** Displays a cached 3D god Sky Boulder on the left stage shelf, or hides it when null. */
  previewBoulderSkin(id: BoulderSkinId | null, triggerAnim = false) {
    this.previewBoulderId = id;
    if (!id) {
      for (const entry of this.boulderPreviewCache.values()) entry.holder.visible = false;
      return;
    }
    this.hideEarthPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
    const entry = this.getBoulderPreview(id);
    for (const [skinId, cached] of this.boulderPreviewCache) cached.holder.visible = skinId === id;
    entry.holder.visible = true;
    entry.holder.position.set(SHELF_X, BOULDER_SHELF_Y, SHELF_Z);
    entry.holder.rotation.set(0, 0, 0);
    if (triggerAnim && !this.reducedMotion) this.antics.play('pebble', 'tiny mountain!!');
    this.boulderAnimElapsed = triggerAnim && !this.reducedMotion
      ? 0
      : BOULDER_DROP_SECONDS + BOULDER_BOUNCE_SECONDS;
    if (triggerAnim && !this.reducedMotion) {
      entry.holder.position.y = BOULDER_SHELF_Y + 2.4;
      this.emitStageSparkles(9, BOULDER_SKIN_SPARKLES[id], { x: SHELF_X, y: 0.55, z: SHELF_Z });
    }
  }

  /** Displays a cached 3D Nimbus pad hovering beside Gary, or hides it when null. */
  previewNimbusSkin(id: NimbusSkinId | null, triggerAnim = false) {
    this.previewNimbusId = id;
    if (!id) {
      this.previewNimbus.visible = false;
      for (const entry of this.nimbusPreviewCache.values()) entry.group.visible = false;
      return;
    }
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideShrinePreview();
    this.hideTetherPreview();
    const entry = this.getNimbusPreview(id);
    for (const [skinId, cached] of this.nimbusPreviewCache) cached.group.visible = skinId === id;
    this.previewNimbus.visible = true;
    this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y, SHELF_Z);
    this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
    entry.group.scale.setScalar(1);
    this.nimbusBounceElapsed = triggerAnim && !this.reducedMotion ? 0 : NIMBUS_BOUNCE_SECONDS;
    for (const matEntry of entry.mats) matEntry.mat.opacity = matEntry.baseOpacity;
    if (triggerAnim && !this.reducedMotion) {
      this.emitStageSparkles(8, NIMBUS_SKIN_SPARKLES[id], { x: SHELF_X, y: NIMBUS_PREVIEW_Y + 0.15, z: SHELF_Z });
    }
  }

  previewChronoSkin(id: ChronoSkinId | null, triggerAnim = false) {
    if (!id) {
      this.chronoDemo = null;
      this.chronoPreview.clear();
      return;
    }
    this.chronoPreview.setChronoSkin(id);
    if (triggerAnim && !this.reducedMotion) {
      this.antics.trick = null;
      this.garyPokeKind = this.lastPose;
      this.rewind = true;
      this.garyPoke = 1;
      this.antics.line = 'yesterday again!!';
    }
    this.chronoElapsed = triggerAnim && !this.reducedMotion ? 0 : Infinity;
    this.chronoDemo = {
      id: 0, x: 0, y: 0, radius: UNIT * 0.72,
      phase: 'active', phaseAt: 0, bornAt: 0, frozen: new Map(), slipstreamPaid: false, stepPaidIds: new Set(),
    };
  }

  /** Displays a live 3D Halo Tether anchor + shimmering beam arcing toward Gary, or hides it when null. */
  previewTetherSkin(id: TetherSkinId | null, triggerAnim = false) {
    this.previewTetherId = id;
    if (!id) {
      this.hideTetherPreview();
      return;
    }
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideShrinePreview();
    const needsRebuild =
      !this.previewTetherModel ||
      this.previewTetherModel.name !== `tetherSkin:${id}` ||
      (id === 'classic' && this.previewTetherBuiltPowerFx !== this.powerFxId);
    if (needsRebuild) this.buildTetherPreviewModel(id);
    else this.applyTetherPreviewPalette(id);
    this.previewTether.visible = true;
    this.previewTether.position.set(SHELF_X, TETHER_PREVIEW_Y, SHELF_Z);
    this.previewTether.scale.setScalar(TETHER_PREVIEW_SCALE);
    this.previewTetherAnim = triggerAnim && !this.reducedMotion ? 1 : 0;
    for (const sparkle of this.previewTetherSparkles) sparkle.visible = true;
    if (triggerAnim && !this.reducedMotion) {
      const sparklePal =
        id === 'classic'
          ? this.powerFxId === 'classic'
            ? [0xffe36a, 0xfff6c2, 0xffc532]
            : getPowerFxRecipe(this.powerFxId).sparkles
          : TETHER_SKIN_SPARKLES[id];
      this.emitStageSparkles(9, sparklePal, { x: SHELF_X, y: TETHER_PREVIEW_Y + 0.12, z: SHELF_Z });
    }
  }

  /** Re-triggers the live 3D Halo Tether preview animation, orbited sparkles and stage sparkle burst. */
  testTetherSkin(id: TetherSkinId) {
    this.previewTetherSkin(id, true);
  }

  /** Displays a cached 3D Shrine Monument beside Gary on the Title stage, or hides it when null. */
  previewShrine(id: ShrineMonumentId | null) {
    this.previewShrineId = id;
    if (!id) {
      this.shrineHolder.visible = false;
      this.shrineHolder.clear();
      return;
    }
    this.hideEarthPreviews();
    this.hideBoulderPreviews();
    this.hideNimbusPreviews();
    this.hideTetherPreview();
    let monument = this.shrineCache.get(id);
    if (!monument) {
      monument = makeShrine('earth', 0, DEFAULT_BIOME_MAP, 2, id);
      monument.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) this.retainedGeometries.add(mesh.geometry);
      });
      this.shrineCache.set(id, monument);
    }
    if (this.shrineHolder.children[0] !== monument) {
      this.shrineHolder.clear();
      this.shrineHolder.add(monument);
      this.shrinePop = this.reducedMotion ? 1 : 0;
    }
    this.shrineHolder.visible = true;
  }

  /** Softly warms/boosts the celestial halo behind Gary when previewing prestige Trophy unlocks. */
  setPrestigeHighlight(active: boolean) {
    this.prestigeActive = active;
    if (this.reducedMotion) {
      this.prestigeLevel = active ? 1 : 0;
      this.prestigeGlow.visible = active;
      this.prestigeGlowMat.opacity = active ? 0.58 : 0;
    }
  }

  /** Free every GPU resource owned by the title diorama (called when gameplay starts). */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.desk?.dispose();
    this.tetherTrim.dispose();
    this.chronoPreview.dispose();
    this.disposeTetherPreviewModel();
    this.shrineHolder.clear();
    this.shrineCache.clear();
    const geometries = new Set<THREE.BufferGeometry>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      if (mesh.geometry && !this.retainedGeometries.has(mesh.geometry)) geometries.add(mesh.geometry);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of this.ownedMaterials) material.dispose();
    for (const texture of this.ownedTextures) texture.dispose();
    this.scene.traverse((obj) => {
      const light = obj as THREE.Light;
      if (light.isLight && 'shadow' in light) (light as THREE.DirectionalLight).shadow.dispose();
    });
    for (const entry of this.earthPreviewCache.values()) this.stage.remove(entry.holder);
    for (const entry of this.boulderPreviewCache.values()) this.stage.remove(entry.holder);
    this.previewNimbus.clear();
    this.stage.remove(this.previewNimbus);
    this.previewTether.clear();
    this.stage.remove(this.previewTether);
    this.earthPreviewCache.clear();
    this.boulderPreviewCache.clear();
    this.nimbusPreviewCache.clear();
    this.previewEarthId = null;
    this.previewBoulderId = null;
    this.previewNimbusId = null;
    this.previewShrineId = null;
    this.previewTetherId = null;
    this.previewTetherModel = null;
    this.previewTetherSpinParts = [];
    this.previewTetherSparkMats = [];
    this.previewTetherSparkles = [];
    this.previewTetherAnim = 0;
    this.ownedMaterials.clear();
    this.ownedTextures.clear();
    this.retainedGeometries.clear();
    this.ribbons.length = 0;
    this.stageSparkles.length = 0;
    this.scene.clear();
  }

  /** Aims Gary's and the marmot's gaze at normalized device coordinates in [-1, 1] (y up). */
  setPointer(nx: number, ny: number) {
    if (!this.wardrobePreviewActive && !this.reducedMotion) {
      const head = this.gary.head.localToWorld(scratchCursor.set(0, 0.2, 0)).project(this.camera);
      this.antics.orbit((nx - head.x) * this.camera.right, (ny - head.y) * this.camera.top);
    }
    this.targetPointerX = Math.max(-1, Math.min(1, nx));
    this.targetPointerY = Math.max(-1, Math.min(1, ny));
    this.pointerActive = true;
  }

  /** Lets the gaze drift back to rest when the pointer leaves, or snaps immediately for reduced motion. */
  resetPointer(immediate = false) {
    this.pointerActive = false;
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    if (immediate) {
      this.headAim.set(0, 0);
      this.pointerX = 0;
      this.pointerY = 0;
      this.gazeX = 0;
      this.gazeY = 0;
      this.gazeWeight = 0;
      this.marmotGazeX = 0;
      this.marmotGazeY = 0;
      this.marmotGazeWeight = 0;
      this.sparkle.visible = false;
    }
  }

  /** Unprojects viewport NDC onto the world plane at `z` (used by the cursor sparkle and wind ribbons). */
  private worldAtNdc(nx: number, ny: number, z: number, out: THREE.Vector3) {
    const camera = this.camera;
    camera.updateMatrixWorld();
    out.set(nx, ny, 0.5).unproject(camera);
    camera.getWorldDirection(scratchDirection);
    if (Math.abs(scratchDirection.z) > 1e-6) {
      out.addScaledVector(scratchDirection, (z - out.z) / scratchDirection.z);
    }
    return out;
  }

  takeQuip() {
    const line = this.antics.line;
    if (!line) return;
    this.antics.line = '';
    return { line, ...this.garyBubbleAnchor() };
  }

  private garyBubbleAnchor() {
    const camera = this.camera;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.gary.root.updateWorldMatrix(true, false);
    const point = new THREE.Vector3(0, 0.7, 0).applyMatrix4(this.gary.root.matrixWorld);
    const ndc = point.project(camera);
    return {
      screenX: Math.min(1, Math.max(0, ndc.x * 0.5 + 0.5)),
      screenY: Math.min(1, Math.max(0, 1 - (ndc.y * 0.5 + 0.5) - 0.14)),
    };
  }

  beginCloudDrag(x: number, y: number) {
    if (this.wardrobePreviewActive || this.reducedMotion) return false;
    this.movingCloud = this.clouds.find(cloud => {
      const point = cloud.getWorldPosition(scratchCursor).project(this.camera);
      return Math.abs(point.x - x) < 0.15 && Math.abs(point.y - y) < 0.09;
    }) ?? null;
    return !!this.movingCloud;
  }

  moveCloud(x: number, y: number) {
    if (!this.movingCloud) return;
    this.movingCloud.position.set(x * this.camera.right / this.sky.scale.x, y * 2.5, this.movingCloud.position.z);
    if (Math.hypot(x - 0.74, y - 0.736) < 0.16 && this.antics.trick !== 'eclipse')
      this.antics.play('eclipse', 'i broke daytime', 5);
  }

  releaseCloud() {
    this.movingCloud = null;
  }

  private nearPart(part: THREE.Object3D, x: number, y: number, radius: number, localY = 0, localZ = 0) {
    const point = part.localToWorld(scratchHand.set(0, localY, localZ)).project(this.camera);
    return Math.hypot((x - point.x) * this.camera.right, (y - point.y) * this.camera.top) < radius;
  }

  canGrabPack(x: number, y: number) {
    return !this.wardrobePreviewActive && !this.reducedMotion && !this.antics.trick &&
      this.nearPart(this.gary.pack, x, y, 0.26, 0.12);
  }

  pullPack(dx: number, dy: number) {
    if (!this.dragTarget) this.dragTarget = new THREE.Vector2();
    this.garyPoke = 0;
    this.antics.wake();
    this.antics.trick = null;
    this.dragTarget.set(THREE.MathUtils.clamp(dx * this.camera.right, -0.32, 0.32),
      THREE.MathUtils.clamp(dy * this.camera.top, -0.05, 0.43));
  }

  releasePack(immediate = false) {
    this.dragTarget = null;
    if (immediate) this.dragOffset.set(0, 0);
  }

  /** Precise taps get a local reaction. Tapping Gary's centre still cycles the classic reactions. */
  poke(
    ndcX: number,
    ndcY: number,
  ): { target: TitlePokeTarget; screenX: number; screenY: number; garyReaction?: GaryPokeKind; quiet?: boolean } | null {
    const camera = this.camera;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const anchor = (root: THREE.Object3D, lift: number) => {
      const point = root.getWorldPosition(new THREE.Vector3());
      point.y += lift;
      return point.project(camera);
    };
    if (this.wardrobePreviewActive && !this.reducedMotion) {
      const zones = [
        ['hat', this.gary.hat, 0.14, 0.42],
        ['boot', this.gary.bootL, 0, 0.24],
        ['boot', this.gary.bootR, 0, 0.24],
        ['belly', this.gary.torso, 0.21, 0.39],
      ] as const;
      for (const [zone, part, lift, radius] of zones) {
        const point = anchor(part, lift * this.stage.scale.x);
        const distance = Math.hypot((point.x - ndcX) * this.camera.right, (point.y - ndcY) * this.camera.top);
        if (distance > radius * this.stage.scale.x || (zone === 'hat' && this.antics.stolen)) continue;
        this.garyPoke = 0;
        this.antics.lockerTap(zone);
        if (!this.antics.trick) this.lockerNod = 1;
        return { target: 'gary', ...this.garyBubbleAnchor() };
      }
    }
    const centre = anchor(this.gary.root, 0.7);
    const centreTap = Math.hypot((centre.x - ndcX) * camera.right, (centre.y - ndcY) * camera.top) < 0.09;
    if (!this.wardrobePreviewActive && !this.reducedMotion && !centreTap) {
      const g = this.gary;
      const zone = !this.antics.stolen && this.nearPart(g.hat, ndcX, ndcY, 0.23, 0.17) ? 'hat'
        : this.nearPart(g.head, ndcX, ndcY, 0.15, 0.12, 0.24) ? 'nose'
          : this.nearPart(g.bootL, ndcX, ndcY, 0.19) || this.nearPart(g.bootR, ndcX, ndcY, 0.19) ? 'boot'
            : this.canGrabPack(ndcX, ndcY) ? 'pack' : null;
      if (zone) {
        this.garyPoke = 0;
        this.antics.landmark('G');
        this.antics.tapGary(zone);
        return { target: 'gary', ...this.garyBubbleAnchor(), quiet: true };
      }
    }
    const anchors = [
      { target: 'gary' as const, point: centre },
      { target: 'marmot' as const, point: anchor(this.friend.root, 0.45) },
      ...(this.antics.stolen ? [{ target: 'marmot' as const, point: anchor(this.borrowedHat, 0.06) }] : []),
      { target: 'sun' as const, point: anchor(this.sun, 0) },
    ].filter(({ target }) => target !== 'marmot' || this.friend.root.visible)
      .map(({ target, point }) => ({ target, ndcX: point.x, ndcY: point.y }));
    const target = pickTitlePokeTarget(anchors, ndcX, ndcY);
    if (!target) return null;
    if (!this.wardrobePreviewActive && !this.reducedMotion && target !== 'sun')
      this.antics.landmark(target === 'gary' ? 'G' : 'M');
    const match = anchors.find((entry) => entry.target === target)!;
    let garyReaction: GaryPokeKind | undefined;
    if (target === 'gary') {
      this.rewind = false;
      garyReaction = GARY_POKE_KINDS[this.garyPokeIndex];
      this.garyPokeIndex = (this.garyPokeIndex + 1) % GARY_POKE_KINDS.length;
      this.garyPokeKind = garyReaction;
      this.garyPoke = 1;
    } else if (target === 'marmot') {
      this.marmotPoke = 1;
      if (this.antics.stolen) {
        this.antics.returnHat();
        this.antics.line = 'my hat came home!!';
      }
    } else {
      this.sunPoke = 1;
      if (!this.wardrobePreviewActive && !this.reducedMotion) this.antics.sun();
    }
    const screenX = Math.min(1, Math.max(0, match.ndcX * 0.5 + 0.5));
    const screenY = Math.min(1, Math.max(0, 1 - (match.ndcY * 0.5 + 0.5) - 0.14));
    return garyReaction ? { target, screenX, screenY, garyReaction } : { target, screenX, screenY };
  }

  /** Drag-to-gust: bends the camp and characters, drifts the clouds and spawns wind ribbons from the drag start. */
  gust(ndcX: number, ndcY: number, dirX: number, dirY: number, strength: number): { screenX: number; screenY: number } {
    const push = Math.max(0.25, Math.min(1, strength));
    const length = Math.hypot(dirX, dirY);
    const ux = length > 1e-6 ? dirX / length : 1;
    const uy = length > 1e-6 ? dirY / length : 0;
    this.windX = Math.max(-WIND_LIMIT, Math.min(WIND_LIMIT, this.windX + ux * push));
    this.windY = Math.max(-WIND_LIMIT, Math.min(WIND_LIMIT, this.windY + uy * push));

    if (!this.wardrobePreviewActive && !this.reducedMotion && push >= 0.35) {
      this.antics.gust(uy);
      if (this.antics.trick === 'fly' && this.antics.stolen) this.antics.returnHat();
    }
    const start = this.worldAtNdc(ndcX, ndcY, 1.4, new THREE.Vector3());
    if (!this.reducedMotion && !this.wardrobePreviewActive && !this.antics.stolen && ux > 0.55 && strength > 0.28) {
      const head = this.gary.head.getWorldPosition(new THREE.Vector3()).project(this.camera);
      if (Math.abs(ndcX - head.x) < 0.17 && Math.abs(ndcY - head.y) < 0.26) this.antics.steal();
    }
    const baseAngle = Math.atan2(uy, ux);
    const perpX = -uy,
      perpY = ux;
    const streakColors = this.powerFxId === 'classic' ? [0xffffff] : getPowerFxRecipe(this.powerFxId).gustStreaks;
    for (let i = 0; i < 4; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: streakColors[i % streakColors.length],
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMaterials.add(material);
      const mesh = new THREE.Mesh(WIND_RIBBON_GEO, material);
      const spread = (i - 1.5) * 0.11;
      const along = (i % 2 ? 1 : -1) * 0.08;
      mesh.position.copy(start);
      mesh.position.x += perpX * spread + ux * along;
      mesh.position.y += perpY * spread + uy * along;
      mesh.position.z += i % 2 ? 0.04 : -0.04;
      mesh.rotation.z = baseAngle + (i - 1.5) * 0.13;
      mesh.scale.setScalar((0.3 + 0.16 * push) * (0.9 + i * 0.05));
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      const speed = (2.8 + i * 0.35) * (0.75 + push * 0.55);
      const fan = (i - 1.5) * 0.26;
      const cos = Math.cos(fan),
        sin = Math.sin(fan);
      this.ribbons.push({
        mesh,
        vx: (ux * cos - uy * sin) * speed,
        vy: (ux * sin + uy * cos) * speed,
        life: 0,
        maxLife: 0.6,
        spin: (i % 2 ? 1 : -1) * 0.9,
      });
    }
    return this.garyBubbleAnchor();
  }

  render(renderer: THREE.WebGLRenderer, dt: number, idleDt = dt, active = true) {
    if (this.disposed) return;
    const { camera, sky, stage, sun, gary: g, friend: f, tent } = this;
    const canvas = renderer.domElement;
    const aspect = canvas.width / canvas.height;
    const h = Math.max(5, 7.45 / aspect),
      w = h * aspect;
    const a = this.antics;
    if (!this.reducedMotion) a.tick(idleDt, this.wardrobePreviewActive, this.previewYaw, this.skinId === 'tourist');
    const ease = THREE.MathUtils.smoothstep;
    this.time += dt;
    const t = this.time;
    const arrival = this.desk?.draw(w,h,t,idleDt,this.reducedMotion,this.wardrobePreviewActive) ?? 3;
    const inCamp = active && !this.reducedMotion && !this.wardrobePreviewActive && arrival >= 3;
    const dragEase = 1 - Math.exp(-dt * (this.dragTarget ? 15 : 8));
    this.dragOffset.x += ((this.dragTarget?.x ?? 0) - this.dragOffset.x) * dragEase;
    this.dragOffset.y += ((this.dragTarget?.y ?? 0) - this.dragOffset.y) * dragEase;
    const dragging = Boolean(this.dragTarget) || this.dragOffset.lengthSq() > 0.0001;
    const stageFree = inCamp && !dragging && !this.movingCloud && !this.garyPoke && !this.marmotPoke &&
      !this.sunPoke && !a.sunTaps && !a.recruits && !a.reading && !a.stolen && !this.windX && !this.windY;
    const nearSpark = inCamp && this.pointerActive &&
      this.nearPart(g.torso, this.targetPointerX, this.targetPointerY, 0.56, 0.29, 0.24);
    if (inCamp) a.watchSpark(idleDt, nearSpark, stageFree);
    a.updateIdleStory(dt, stageFree && !a.trick && !nearSpark, Boolean(this.desk?.play));
    const trick = a.trick;
    const p = a.progress;
    const env = ease(p, 0, 0.2) * (1 - ease(p, 0.8, 1));
    const eclipse = trick === 'eclipse' ? env : 0;

    if (dt > 0) {
      // Gary follows the cursor; the marmot copies his gaze half a beat later.
      const gazeEase = 1 - Math.exp(-dt * 7);
      this.pointerX += (this.targetPointerX - this.pointerX) * gazeEase;
      this.pointerY += (this.targetPointerY - this.pointerY) * gazeEase;
      this.gazeX = this.pointerX;
      this.gazeY = this.pointerY;
      this.gazeWeight += ((this.pointerActive ? 1 : 0) - this.gazeWeight) * gazeEase;
      const marmotEase = 1 - Math.exp(-dt * 3.5);
      this.marmotGazeX += (this.gazeX - this.marmotGazeX) * marmotEase;
      this.marmotGazeY += (this.gazeY - this.marmotGazeY) * marmotEase;
      this.marmotGazeWeight += (this.gazeWeight - this.marmotGazeWeight) * marmotEase;

      this.garyPoke = Math.max(0, this.garyPoke - dt / GARY_POKE_SECONDS);
      if (!this.garyPoke) this.rewind = false;
      this.lockerNod = Math.max(0, this.lockerNod - dt / LOCKER_NOD_SECONDS);
      const pokeDecay = dt / POKE_SECONDS;
      this.marmotPoke = Math.max(0, this.marmotPoke - pokeDecay);
      this.sunPoke = Math.max(0, this.sunPoke - pokeDecay);

      if (this.shrinePop < 1) {
        this.shrinePop = Math.min(1, this.shrinePop + dt / SHRINE_POP_SECONDS);
      }
      const prestigeTarget = this.prestigeActive ? 1 : 0;
      this.prestigeLevel = this.reducedMotion
        ? prestigeTarget
        : this.prestigeLevel + (prestigeTarget - this.prestigeLevel) * (1 - Math.exp(-dt * 7));

      for (const sp of this.stageSparkles) {
        if (!sp.active) continue;
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.active = false;
          sp.mesh.visible = false;
          continue;
        }
        const u = sp.life / sp.maxLife;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.vy -= dt * 1.4;
        sp.mesh.rotation.z += dt * 5.2;
        sp.mat.opacity = 0.96 * (1 - u);
      }

      const windDecay = Math.exp(-dt * WIND_DECAY);
      this.windX *= windDecay;
      this.windY *= windDecay;
      this.cloudOffset += this.windX * dt * 0.55;
      const wrap = CLOUD_DRIFT_LIMIT * 2;
      this.cloudOffset =
        ((((this.cloudOffset + CLOUD_DRIFT_LIMIT) % wrap) + wrap) % wrap) - CLOUD_DRIFT_LIMIT;
      if (Math.hypot(this.windX, this.windY) < WIND_ACTIVE) {
        this.windX = 0;
        this.windY = 0;
      }

      for (let i = this.ribbons.length - 1; i >= 0; i--) {
        const ribbon = this.ribbons[i];
        ribbon.life += dt;
        if (ribbon.life >= ribbon.maxLife) {
          this.scene.remove(ribbon.mesh);
          const material = ribbon.mesh.material as THREE.Material;
          material.dispose();
          this.ownedMaterials.delete(material);
          this.ribbons.splice(i, 1);
          continue;
        }
        ribbon.mesh.position.x += ribbon.vx * dt;
        ribbon.mesh.position.y += ribbon.vy * dt;
        ribbon.mesh.rotation.z += ribbon.spin * dt;
        (ribbon.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - ribbon.life / ribbon.maxLife);
      }
    }

    camera.left = -w / 2;
    camera.right = w / 2;
    camera.top = h / 2;
    camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.scale.set(h / 5, h / 5, 1);
    this.backdrop.scale.set(5 * aspect, 5, 1);
    const shelfInUse = this.previewShrineId || this.previewEarthId || this.previewBoulderId || this.previewNimbusId || this.previewTetherId;
    const turn = this.wardrobePreviewActive ? this.previewYaw : 0;
    this.chronoHolder.rotation.y = turn;
    this.shrineHolder.rotation.y = turn;
    this.previewNimbus.rotation.y = turn;
    if (this.previewTetherModel) this.previewTetherModel.rotation.y = turn;
    if (this.wardrobePreviewActive) {
      const stacked = aspect <= 1;
      const scale = stacked ? 0.077 * h : Math.min(1.12, w * 0.112);
      stage.scale.setScalar(scale);
      stage.position.set(stacked ? 0.22 * scale : w * 0.28 + 0.18 * scale,
        1.29 + h * (stacked ? 0.357 : 0.055) - 1.19 * scale, 0);
    } else {
      stage.scale.setScalar(1);
      stage.position.set(w * 0.155 + 0.022 * Math.sin(t * 0.65), (this.desk ? .245 : 0) - (h - 5) * 0.2, 0);
    }

    // Update Locker stage preview props (Earth mini-pillar, Sky Boulder, Nimbus pad, Prestige glow).
    if (this.previewEarthId) {
      const activeEarth = this.earthPreviewCache.get(this.previewEarthId);
      if (activeEarth) {
        activeEarth.holder.rotation.y = turn;
        activeEarth.model.animate?.(this.reducedMotion ? 0 : t);
        if (this.reducedMotion) {
          activeEarth.holder.position.y = 0;
          activeEarth.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
        } else {
          this.earthRiseElapsed = Math.min(EARTH_RISE_SECONDS, this.earthRiseElapsed + dt);
          const u = Math.min(1, this.earthRiseElapsed / EARTH_RISE_SECONDS);
          const rise = easeOutBack(u);
          activeEarth.holder.position.y = -(1 - rise) * EARTH_PREVIEW_HEIGHT * EARTH_PREVIEW_SCALE;
          activeEarth.holder.scale.setScalar(EARTH_PREVIEW_SCALE);
        }
      }
    }

    if (this.previewBoulderId) {
      const activeBoulder = this.boulderPreviewCache.get(this.previewBoulderId);
      if (activeBoulder) {
        activeBoulder.holder.rotation.y = turn;
        const custom = activeBoulder.model.getObjectByName(`boulderSkin:${this.previewBoulderId}`);
        if (custom) animatePowerModel(custom, this.reducedMotion ? 0 : t);
        const halo = activeBoulder.model.getObjectByName('halo');
        if (this.reducedMotion) {
          activeBoulder.holder.position.y = BOULDER_SHELF_Y;
          activeBoulder.holder.rotation.z = 0;
          if (halo) halo.rotation.set(Math.PI / 2, 0, 0, 'ZYX');
        } else {
          this.boulderAnimElapsed = Math.min(
            BOULDER_DROP_SECONDS + BOULDER_BOUNCE_SECONDS + 1,
            this.boulderAnimElapsed + dt,
          );
          const elapsed = this.boulderAnimElapsed;
          if (elapsed < BOULDER_DROP_SECONDS) {
            const u = elapsed / BOULDER_DROP_SECONDS;
            activeBoulder.holder.position.y = BOULDER_SHELF_Y + 2.4 * (1 - u * u);
          } else {
            const bounceT = elapsed - BOULDER_DROP_SECONDS;
            let bounce = 0;
            if (bounceT < BOULDER_BOUNCE_SECONDS) {
              const u = bounceT / BOULDER_BOUNCE_SECONDS;
              bounce = Math.sin(u * Math.PI) * 0.26 * (1 - u);
            }
            activeBoulder.holder.position.y = BOULDER_SHELF_Y + bounce;
          }
          const roll = t * 0.55;
          activeBoulder.holder.rotation.z = roll;
          if (halo) halo.rotation.set(Math.PI / 2, 0, -roll, 'ZYX');
        }
      }
    }

    if (this.previewNimbusId && this.previewNimbus.visible) {
      const activeNimbus = this.nimbusPreviewCache.get(this.previewNimbusId);
      if (activeNimbus) {
        animatePowerModel(activeNimbus.group, this.reducedMotion ? 0 : t);
        if (this.reducedMotion) {
          this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y, SHELF_Z);
          this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
          activeNimbus.group.scale.setScalar(1);
        } else {
          this.nimbusBounceElapsed = Math.min(NIMBUS_BOUNCE_SECONDS, this.nimbusBounceElapsed + dt);
          const u = Math.min(1, this.nimbusBounceElapsed / NIMBUS_BOUNCE_SECONDS);
          const env = u < 1 ? Math.exp(-u * 3.5) * Math.cos(u * Math.PI * 2) : 0;
          activeNimbus.group.scale.set(1 + 0.24 * env, 1 - 0.26 * env, 1 + 0.2 * env);
          this.previewNimbus.position.set(SHELF_X, NIMBUS_PREVIEW_Y + Math.sin(t * 3.2) * 0.06, SHELF_Z);
          this.previewNimbus.scale.setScalar(NIMBUS_PREVIEW_SCALE);
        }
        for (const matEntry of activeNimbus.mats) matEntry.mat.opacity = matEntry.baseOpacity;
      }
    }

    if (this.chronoDemo) {
      const bubble = this.chronoDemo;
      const { windupMs, durationMs, dissolveMs } = POWERS.chrono;
      this.chronoElapsed += dt * 1000;
      const now = this.chronoElapsed;
      const end = windupMs + durationMs;
      const resting = now >= end + dissolveMs || this.reducedMotion;
      bubble.phase = resting ? 'active' : now < windupMs ? 'windup' : now < end ? 'active' : 'dissolve';
      bubble.phaseAt = resting || bubble.phase === 'windup' ? 0 : bubble.phase === 'active' ? windupMs : end;
      this.chronoPreview.setReducedMotion(this.reducedMotion);
      this.chronoPreview.update([bubble], { now: resting ? 0 : now }, t);
    }
    if (this.previewTetherId && this.previewTether.visible && this.previewTetherModel) {
      this.tetherTrim.update(this.previewTetherId, this.reducedMotion ? 0 : t, 1.5, TETHER_PREVIEW_CURVE);
      const anim = this.previewTetherAnim;
      this.previewTetherAnim = Math.max(0, anim - dt / TETHER_PREVIEW_ANIM_SECONDS);
      const bob = this.reducedMotion ? 0 : Math.sin(t * 2.6) * 0.055;
      const pop = this.reducedMotion || anim <= 0 ? 1 : 1 + Math.sin((1 - anim) * Math.PI) * 0.14;
      this.previewTether.position.set(SHELF_X, TETHER_PREVIEW_Y + bob, SHELF_Z);
      this.previewTether.scale.setScalar(TETHER_PREVIEW_SCALE * pop);
      for (const spinPart of this.previewTetherSpinParts) {
        const dir = typeof spinPart.userData.spinDir === 'number' ? spinPart.userData.spinDir : 1;
        spinPart.rotation.z = this.reducedMotion ? 0 : dir * t * 2.8;
      }
      this.previewTetherBeamMat.opacity = this.reducedMotion
        ? 0.62
        : 0.52 + 0.2 * Math.sin(t * 8.5) + anim * 0.22;
      this.previewTetherCoreMat.opacity = this.reducedMotion
        ? 0.9
        : 0.82 + 0.14 * Math.sin(t * 11 + 0.6);
      for (let i = 0; i < this.previewTetherSparkles.length; i++) {
        const sparkle = this.previewTetherSparkles[i];
        const ang = (i / this.previewTetherSparkles.length) * Math.PI * 2 + (this.reducedMotion ? 0 : t * 1.5);
        const radius = 0.58 + (this.reducedMotion ? 0 : 0.04 * Math.sin(t * 4 + i));
        sparkle.position.set(Math.cos(ang) * radius, Math.sin(ang) * radius * 0.72, 0.12);
        sparkle.rotation.z = this.reducedMotion ? 0 : ang + t * 0.6;
        const twinkle = this.reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(t * 9 + i * 1.7);
        sparkle.scale.setScalar(twinkle * (0.85 + anim * 0.25));
      }
    }

    this.prestigeGlow.visible = this.prestigeLevel > 0.01;
    if (this.prestigeGlow.visible) {
      const pulse = this.reducedMotion ? 1 : 0.96 + 0.06 * Math.sin(t * 2.6);
      this.prestigeGlow.scale.setScalar(pulse * (0.85 + 0.15 * this.prestigeLevel));
      this.prestigeGlowMat.opacity = 0.62 * this.prestigeLevel;
    }

    if (this.shrineHolder.visible && this.shrineHolder.children.length > 0) {
      const activeShrine = this.shrineHolder.children[0];
      if (this.shrinePop < 1 && !this.reducedMotion) {
        const u = this.shrinePop;
        const bounce = Math.sin(u * Math.PI) * (1 - u) * 0.24;
        const sx = SHRINE_PREVIEW_SCALE * (0.72 + 0.28 * u + bounce);
        const sy = SHRINE_PREVIEW_SCALE * (1.22 - 0.22 * u - bounce * 0.8);
        this.shrineHolder.scale.set(sx, sy, SHRINE_PREVIEW_SCALE);
        this.shrineHolder.position.y = (1 - u) * (1 - u) * 0.42;
      } else {
        this.shrineHolder.scale.setScalar(SHRINE_PREVIEW_SCALE);
        this.shrineHolder.position.y = 0;
      }
      if (!this.reducedMotion) {
        const flame = activeShrine.getObjectByName('flame');
        if (flame) {
          flame.scale.set(1 + Math.sin(t * 16) * 0.12, 1 + Math.sin(t * 11) * 0.2, 1);
        }
        const halo = activeShrine.getObjectByName('devotionHalo');
        if (halo) {
          const baseY = typeof halo.userData.baseY === 'number' ? halo.userData.baseY : halo.position.y;
          halo.position.y = baseY + Math.sin(t * 2.2) * 0.04;
          halo.rotation.z += dt * 0.65;
        }
        const statueHalo = activeShrine.getObjectByName('statueHalo');
        if (statueHalo) {
          const baseY = typeof statueHalo.userData.baseY === 'number' ? statueHalo.userData.baseY : statueHalo.position.y;
          statueHalo.position.y = baseY + Math.sin(t * 2.2 + 0.9) * 0.035;
          statueHalo.rotation.z += dt * 0.65;
        }
        const lavaWax = activeShrine.getObjectByName('lavaWax');
        if (lavaWax) {
          for (let i = 0; i < lavaWax.children.length; i++) {
            const blob = lavaWax.children[i];
            const baseY = typeof blob.userData.baseY === 'number' ? blob.userData.baseY : blob.position.y;
            blob.position.y = baseY + Math.sin(t * 1.6 + i * 2.1) * 0.055;
          }
        }
      } else {
        const lavaWax = activeShrine.getObjectByName('lavaWax');
        if (lavaWax) {
          for (const blob of lavaWax.children) {
            if (typeof blob.userData.baseY === 'number') blob.position.y = blob.userData.baseY;
          }
        }
      }
    }
    sun.position.set(5 * aspect * 0.37, 1.84, -31);
    const sunP = this.sunPoke > 0 ? 1 - this.sunPoke : 0;
    sun.scale.setScalar(1 + Math.sin(sunP * Math.PI) * 0.16);
    sun.rotation.z = t * 0.05 + sunP * sunP * (3 - 2 * sunP) * Math.PI * 2;
    const sunCuriosity = trick === 'catchSpark' ? env : 0;
    this.sunFace.visible = a.sunTaps > 0 || sunCuriosity > 0.18;
    this.sunFace.rotation.z = -sun.rotation.z;
    this.sunFace.position.x = -0.035 * sunCuriosity;
    this.brows.visible = a.sunTaps >= 3 && a.sunTaps < 5;
    this.shades.visible = a.sunTaps >= 5;
    this.sunCover = THREE.MathUtils.damp(this.sunCover, a.sunTaps >= 10 ? 1 : 0, 4, dt);
    sun.scale.multiplyScalar(1 - ease(this.sunCover, 0.83, 1) * 0.99);
    this.peak.position.set(5 * aspect * 0.37, 1.46, -37);
    this.peak.scale.set(4.4, 4.85, 3);
    this.clouds.forEach((cloud, i) => {
      if (cloud === this.movingCloud) return;
      cloud.position.y = [1.84, 1.46, -0.55, -1.72, -0.9][i];
      cloud.position.x =
        5 * aspect * [-0.01, -0.46, 0.46, 0.39, -0.29][i] +
        0.48 * Math.sin(t * 0.14 + i) +
        this.cloudOffset;
      if (i === 0) cloud.position.x = THREE.MathUtils.lerp(cloud.position.x, sun.position.x, Math.max(this.sunCover, eclipse));
    });

    // Cursor sparkle: unprojected from the smoothed pointer onto a near world plane.
    this.worldAtNdc(this.pointerX, this.pointerY, 1.6, scratchCursor);
    this.sparkle.visible = this.gazeWeight > 0.02;
    this.sparkle.position.copy(scratchCursor);
    const twinkle = 0.92 + 0.08 * Math.sin(t * 9);
    this.sparkle.scale.setScalar(Math.max(0.0001, this.gazeWeight * twinkle));
    this.sparkleStar.rotation.z = t * 0.9;
    this.sparkleHalo.scale.setScalar(1 + 0.12 * Math.sin(t * 6));

    const windMag = Math.hypot(this.windX, this.windY);
    const gustActive = windMag > WIND_ACTIVE;
    if (gustActive) {
      tent.rotation.z = -this.windX * 0.14;
      tent.scale.y = 0.5 * (1 - 0.07 * Math.min(1, Math.abs(this.windX)));
    } else {
      tent.rotation.z = 0;
      tent.scale.y = 0.5;
    }

    // Leave long gaps between the larger movements. Small breaths and blinks carry the rest.
    const beat = t % 23;
    const pulse = (center: number, width: number) => Math.exp(-(((beat - center) / width) ** 2));
    const ambient = stageFree && !trick && !a.story && !a.callback ? 1 - ease(a.idle, 61, 115) : 0;
    const stretch = 0.48 * ambient * pulse(11, 1.1);
    const wobble = 0.42 * ambient * pulse(12.5, 0.6) * Math.sin(beat * 9);
    const glance = 0.38 * ambient * pulse(14, 1);
    const copy = 0.45 * ambient * pulse(14.5, 1);
    const blink = 1 - 0.96 * (pulse(2.2, 0.076) + pulse(6.7, 0.08) + pulse(9.2, 0.08) +
      pulse(9.45, 0.075) + pulse(16.1, 0.089) + pulse(21.2, 0.08));

    const garyPokeActive = this.garyPoke > 0 && !trick;
    const marmotPokeActive = this.marmotPoke > 0;
    const marmotP = marmotPokeActive ? 1 - this.marmotPoke : 0;
    const marmotEnvelope = marmotPokeActive ? Math.sin(marmotP * Math.PI) : 0;
    const dressing = this.wardrobePreviewActive;
    const garyTracking = dressing || garyPokeActive || gustActive || trick || a.story || a.callback || dragging ? 0 : this.gazeWeight;
    const marmotTracking = marmotPokeActive || garyPokeActive || gustActive ? 0 : this.marmotGazeWeight;

    // Cursor angle relative to Gary's head, plus the marmot's delayed copy of it.
    let garyAimX = 0,
      garyAimY = 0;
    if (garyTracking > 1e-4) {
      const dx = scratchCursor.x - stage.position.x;
      const dy = scratchCursor.y - (stage.position.y + 0.363 + 0.035 * stretch + 1.15);
      const length = Math.hypot(dx, dy);
      if (length > 1e-4) {
        const angle = Math.atan2(dy, dx);
        garyAimX = Math.cos(angle);
        garyAimY = Math.sin(angle);
      } else {
        garyAimX = 0.25;
        garyAimY = 1;
      }
    }
    let marmotAimX = 0,
      marmotAimY = 0;
    if (marmotTracking > 1e-4) {
      this.worldAtNdc(this.marmotGazeX, this.marmotGazeY, 1.6, scratchMarmotCursor);
      const hop = marmotPokeActive ? Math.abs(Math.sin(marmotP * Math.PI * 2)) * 0.12 : 0;
      const dx = scratchMarmotCursor.x - (stage.position.x + 1);
      const dy = scratchMarmotCursor.y - (stage.position.y + hop + 0.61);
      const length = Math.hypot(dx, dy);
      if (length > 1e-4) {
        const angle = Math.atan2(dy, dx);
        marmotAimX = Math.cos(angle);
        marmotAimY = Math.sin(angle);
      } else {
        marmotAimX = 0.25;
        marmotAimY = 1;
      }
    }

    let rootX = 0;
    let rootY = 0.363 + 0.035 * stretch + 0.006 * ambient * Math.sin(t * 2.7);
    let bodyX = 0;
    let bodyY = 1.22;
    let torsoX = 0.37 + 0.1 * stretch + 0.14 * wobble - 0.24 * glance;
    let torsoZ = 0;
    let headX = -1.04 + 0.05 * Math.sin(t * 2) + 1.29 * glance;
    let headY = -0.36 + 0.26 * glance;
    let headZ = 0;
    let hatY = GARY_HAT_REST_Y;
    let hatX = wobble * 0.25 + 0.021 * ambient * Math.sin(t * 2.7 - 0.55);
    let hatZ = 0;
    let shoulderLX = -2.33 - 0.2 * stretch + 1.56 * glance;
    let shoulderRX = -2.69 - 0.16 * stretch + 1.7 * glance;
    let shoulderLZ = 0.13;
    let shoulderRZ = 0.31;
    let elbowLX = -0.1;
    let elbowRX = -0.13;
    let hipLX = 0.33;
    let hipRX = -0.32;
    let eyeX = 1;
    let eyeY = blink;
    let marmotAlarm = 0;

    // Start the Locker from a planted stance so reactions and turns layer over it.
    if (dressing) {
      const breath = this.reducedMotion ? 0 : Math.sin(t * 2.2);
      rootY = 0.385;
      bodyY = 0.32 + this.previewYaw;
      torsoX = 0.045 + 0.016 * breath;
      torsoZ = -0.025;
      headX = 0.055 - 0.028 * breath;
      headY = -0.16;
      headZ = 0.05;
      hatX = 0;
      shoulderLX = 0.04 + 0.025 * breath;
      shoulderRX = -0.05 - 0.025 * breath;
      shoulderLZ = -0.23;
      shoulderRZ = 0.22;
      elbowLX = -0.27;
      elbowRX = -0.2;
      hipLX = 0.08;
      hipRX = -0.08;
    }

    const headEase = 1 - Math.exp(-dt * 9);
    this.headAim.x += (garyAimX * garyTracking - this.headAim.x) * headEase;
    this.headAim.y += (garyAimY * garyTracking - this.headAim.y) * headEase;
    if (garyTracking > 0) {
      const weight = garyTracking;
      headX += -0.62 * this.headAim.y;
      headY += this.headAim.x * (this.headAim.x < 0 ? 1.35 : 0.55);
      torsoX += (0.1 * garyAimY + 0.1 * garyAimX + 0.08 * Math.max(0, garyAimX)) * weight;
      shoulderLX += (-0.34 * garyAimY + 0.12 * garyAimX) * weight;
      shoulderRX += (-0.34 * garyAimY + 0.12 * garyAimX) * weight;
      shoulderLZ += (0.3 * garyAimX - 0.12) * weight;
      shoulderRZ += (0.3 * garyAimX + 0.12) * weight;
      elbowLX += -0.12 * garyAimY * weight;
      elbowRX += -0.12 * garyAimY * weight;
    }

    if (garyPokeActive) {
      const p = this.rewind ? this.garyPoke : Math.max(0, Math.min(1, 1 - this.garyPoke));
      if (this.garyPokeKind === 'beanie') {
        const arcEnd = 0.72;
        if (p < arcEnd) {
          const u = p / arcEnd;
          const air = Math.sin(u * Math.PI);
          hatY += air * (this.wardrobePreviewActive ? 0.39 : 0.62);
          rootY += air * 0.16;
          hatZ += u * Math.PI * 4;
          hatX += Math.sin(u * Math.PI * 2) * 0.5;
          headX += -0.62 * air;
          const wave = Math.sin(u * Math.PI * 9);
          const waveZ = Math.sin(u * Math.PI * 7);
          shoulderLX += wave * 0.55 * air;
          shoulderRX += -wave * 0.55 * air;
          shoulderLZ += waveZ * 0.4 * air - 0.12 * air;
          shoulderRZ += -waveZ * 0.4 * air + 0.12 * air;
          elbowLX += wave * 0.28 * air;
          elbowRX += -wave * 0.28 * air;
          eyeX += 0.2 * air;
          eyeY += 0.3 * air;
        } else {
          const settle = (p - arcEnd) / (1 - arcEnd);
          const fade = 1 - settle;
          const land = Math.sin(settle * Math.PI);
          hatZ += 0.24 * Math.sin(settle * Math.PI * 3) * fade;
          hatX += 0.1 * Math.sin(settle * Math.PI * 2) * fade;
          headX += 0.14 * Math.sin(settle * Math.PI * 2) * fade;
          eyeX += 0.2 * land;
          eyeY += 0.3 * land;
        }
      } else if (this.garyPokeKind === 'teeter') {
        const out = Math.sin(Math.PI * Math.min(1, p / 0.8));
        const phase = p * Math.PI * 10;
        rootX += 0.24 * out;
        torsoX += 0.55 * out + Math.sin(phase * 0.5) * 0.08 * out;
        torsoZ += Math.sin(phase * 0.6) * 0.1 * out;
        bodyX += 0.14 * out;
        headX += -0.35 * out + Math.sin(phase) * 0.08 * out;
        headY += Math.sin(phase * 0.5) * 0.15 * out;
        headZ += Math.sin(phase) * 0.12 * out;
        hipLX += 0.98 * out;
        hipRX += -0.08 * out;
        shoulderLX += Math.sin(phase) * 1.15 * out;
        shoulderRX += Math.sin(phase + Math.PI) * 1.15 * out;
        shoulderLZ += Math.cos(phase) * 0.6 * out;
        shoulderRZ += Math.cos(phase + Math.PI) * 0.6 * out;
        elbowLX += Math.sin(phase + Math.PI / 2) * 0.35 * out;
        elbowRX += Math.sin(phase + Math.PI * 1.5) * 0.35 * out;
        eyeX += 0.18 * out;
        eyeY += 0.25 * out;
        marmotAlarm = out;
      } else {
        const spinEnv = Math.sin(p * Math.PI);
        let angle = 0;
        if (p < 0.45) {
          const q = p / 0.45;
          angle = Math.PI * q * q * (3 - 2 * q);
        } else if (p < 0.6) {
          const q = (p - 0.45) / 0.15;
          angle = Math.PI + Math.sin(q * Math.PI * 2) * 0.14;
          headY += Math.sin(q * Math.PI * 2) * 0.45 * spinEnv;
        } else {
          const q = (p - 0.6) / 0.4;
          angle = Math.PI + Math.PI * q * q * (3 - 2 * q);
        }
        bodyY += angle;
        headZ += Math.sin(p * Math.PI * 8) * 0.2 * spinEnv;
        torsoZ += Math.sin(p * Math.PI * 6 + 0.7) * 0.08 * spinEnv;
        shoulderLZ += -0.55 * spinEnv;
        shoulderRZ += 0.55 * spinEnv;
        shoulderLX += 0.16 * spinEnv;
        shoulderRX += 0.16 * spinEnv;
        elbowLX += -0.2 * spinEnv;
        elbowRX += -0.2 * spinEnv;
        rootY += 0.02 * spinEnv;
      }
    }

    if (this.lockerNod > 0) {
      headX += Math.sin((1 - this.lockerNod) * Math.PI) * 0.22;
    }

    if (gustActive) {
      torsoX += this.windX * 0.16 + this.windY * 0.04;
      hatZ += -this.windX * 0.32;
      shoulderLZ += this.windX * 0.38;
      shoulderRZ += this.windX * 0.38;
      shoulderLX += this.windX * 0.18;
      shoulderRX += this.windX * 0.18;
      if (!garyPokeActive && this.windX > 0.6) {
        const flail = Math.sin(t * 18) * 0.38;
        shoulderLX += flail;
        shoulderRX -= flail;
        shoulderLZ += flail * 0.6;
        shoulderRZ += flail * 0.6;
        torsoX += Math.sin(t * 9) * 0.04;
      }
    }

    const sit = dressing ? 0 : ease(a.idle, 60, 61);
    const asleep = dressing ? 0 : ease(a.idle, 120, 121);
    const flex = ease(a.flex, 0, 0.4) * ease(2.2 - a.flex, 0, 0.3);
    const dizzy = ease(a.dizzy, 0, 0.6);
    if (dressing) {
      const peek = ease(a.backwards, 1.3, 2.2);
      headY -= peek * 1.48;
      bodyY -= peek * 0.69;
      headZ += 0.18 * peek;
      const shake = Math.sin(t * 32) * 0.065;
      shoulderLZ -= flex * (1.53 + shake);
      shoulderRZ += flex * (1.53 - shake);
      headX -= 0.25 * flex;
      rootX += 0.18 * dizzy * Math.sin(t * 6);
      torsoZ += 0.32 * dizzy * Math.sin(t * 6 + 1);
      headZ += 0.27 * dizzy * Math.cos(t * 8);
      shoulderLZ -= dizzy;
      shoulderRZ += dizzy;
    } else {
      const scratch = ambient * (ease(a.idle, 15, 15.4) - ease(a.idle, 17, 17.4));
      const read = ease(a.reading, 0, 0.45);
      const lookUp = ease(a.reading, 1.9, 2.35);
      const lower = Math.max(sit, read, this.sunCover, a.stolen ? 1 : 0, scratch);
      const relax = (angle: number, target = 0) => THREE.MathUtils.lerp(angle, target, lower);
      const stare = a.stolen ? 1 - Math.max(read, sit, scratch, this.sunCover) : 0;
      bodyY = relax(bodyY, 0.18 + 0.86 * stare);
      torsoX = relax(torsoX, 0.04);
      headX = relax(headX, 0.1 - lookUp * 0.7 + asleep * 0.41 + 0.5 * stare);
      headY = relax(headY, -0.18 - lookUp * 0.94);
      shoulderLX = relax(shoulderLX, -0.3 - scratch * 2.2);
      shoulderRX = relax(shoulderRX, -0.3);
      shoulderLZ = relax(shoulderLZ, -0.19 + scratch * 0.16 * Math.sin(t * 13));
      shoulderRZ = relax(shoulderRZ, 0.19);
      elbowLX -= scratch * 1.15;
      rootX += sit * 0.36;
      rootY -= sit * 0.27;
      hipLX -= sit * 1.75;
      hipRX -= sit * 1.2;
      torsoZ -= asleep * (0.28 + Math.sin(t * 2) * 0.025);
      eyeY *= 1 - asleep * 0.97;
    }

    let hatTurn = a.hatBackwards ? Math.PI : 0;
    let hatScale = 1;
    let hatOffset = 0;
    let knee = 0;
    let crossEyes = 0;
    let curious = 0;
    const mix = THREE.MathUtils.lerp;
    const beatBetween = (time: number, start: number, rise: number, fall: number, end: number) =>
      ease(time, start, rise) * (1 - ease(time, fall, end));
    const stare = a.story === 'stare' ? beatBetween(a.storyTime, 0, 1.05, 4.1, 5.1) * a.storyWeight : 0;
    const rock = a.story === 'rock' ? beatBetween(a.storyTime, 0, 0.75, 5.1, 5.9) * a.storyWeight : 0;
    const heft = rock * beatBetween(a.storyTime, 2, 3.1, 3.6, 4.15);
    const callback = a.callback ? beatBetween(a.callbackTime, 0, 0.48, 1.85, 2.8) : 0;
    const clasp = trick === 'handshake' ? env : 0;
    if (trick === 'hatSlip' || trick === 'hatGuard') {
      const slip = trick === 'hatSlip' ? beatBetween(p, 0, 0.25, 0.46, 0.87) : 0;
      const grab = beatBetween(p, 0.11, 0.45, 0.7, 1);
      hatY -= 0.105 * slip;
      hatOffset += 0.074 * slip;
      hatX += 0.54 * slip;
      hatZ += 0.13 * slip;
      hatScale += 0.1 * slip;
      headX += 0.48 * slip;
      eyeY *= 1 - 0.78 * slip;
      shoulderLX = mix(shoulderLX, -2.8, grab);
      shoulderRX = mix(shoulderRX, -2.8, grab);
      elbowLX -= grab;
      elbowRX -= grab;
    } else if (trick === 'nose') {
      crossEyes = env;
      headX = mix(headX, 0.08, env);
      headZ += 0.15 * env;
      eyeY = mix(eyeY, 1.12, env);
      curious = env;
    } else if (trick === 'lookBack') {
      bodyY += 0.65 * env;
      headY -= 1.1 * env;
      headZ += 0.22 * env;
      curious = env;
    } else if (trick === 'catchSpark' || trick === 'missSpark') {
      const cup = beatBetween(p, 0.17, 0.4, 0.67, 0.92);
      const open = beatBetween(p, 0.58, 0.72, 0.82, 0.96);
      bodyY = mix(bodyY, 0.11, env);
      torsoX = mix(torsoX, 0.25, env);
      headX = mix(headX, 0.45 + 0.22 * open, env);
      headZ += 0.17 * open;
      shoulderLX = mix(shoulderLX, -0.96, env);
      shoulderRX = mix(shoulderRX, -0.96, env);
      shoulderLZ = mix(shoulderLZ, 0.21 * cup - 0.37 * open, env);
      shoulderRZ = mix(shoulderRZ, -0.21 * cup + 0.37 * open, env);
      elbowLX = mix(elbowLX, -0.95, env);
      elbowRX = mix(elbowRX, -0.95, env);
      curious = 0.85 * open;
    } else if (trick === 'tickle') {
      torsoX += 0.66 * env;
      headX -= 0.5 * env;
      torsoZ += 0.15 * Math.sin(t * 20) * env;
      shoulderLZ += 0.65 * env;
      shoulderRZ -= 0.65 * env;
      elbowLX = elbowRX = -1.5 * env;
      eyeY *= 1 - 0.94 * env;
    } else if (trick === 'inspect') {
      const lift = Math.sin(p * Math.PI * 2) ** 2;
      hatOffset = env * 0.49;
      hatY += 0.56 * lift - 0.47 * env;
      hatTurn += Math.PI * ease(p, 0.3, 0.7);
      headX += 0.43 * env;
      shoulderLX = shoulderRX = -1.32 * env - lift;
      shoulderLZ += 0.38 * env;
      shoulderRZ -= 0.38 * env;
    } else if (trick === 'boot') {
      hipRX -= 1.85 * env;
      headX += 0.82 * env;
      torsoZ += env * (0.2 + Math.sin(t * 12) * 0.21);
      shoulderLZ -= 1.37 * env;
      shoulderRZ += 1.18 * env;
    } else if (trick === 'practice' || trick === 'set') {
      const theme = trick === 'practice' ? 'practice' : this.skinId;
      const heroic = theme === 'safety' || theme === 'deity';
      torsoZ += env * (heroic ? -0.12 : 0.23);
      bodyY += env * (theme === 'tourist' ? -0.82 : 0.35);
      headY -= env * 0.48;
      headX -= 0.23 * env;
      shoulderLX -= env * (theme === 'safety' ? 2.88 : 0.4);
      shoulderLZ -= env * (theme === 'deity' ? 2.13 : 0.61);
      shoulderRZ += env * (theme === 'beekeeper' ? 1.26 + 0.35 * Math.sin(t * 22) : 2.13);
      elbowRX -= env * (heroic ? 0.2 : 1.1);
      elbowLX -= 1.12 * env;
      if (theme === 'tinfoil') rootY += env * (0.22 + 0.06 * Math.sin(t * 4));
    } else if (trick === 'selfie') {
      shoulderRX -= 2.14 * env;
      shoulderRZ += 0.67 * env;
      headY += 0.98 * env;
      headX -= 0.28 * env;
      if (p > 0.6 && p - idleDt / 3 <= 0.6) this.emitStageSparkles(6, [0xffffff], { x: 0.62, y: 1.8 });
    } else if (trick === 'pockets') {
      headX += 0.75 * env;
      headY -= 0.43 * env;
      elbowLX -= ease(p, 0.23, 0.49) * 1.67 * env;
      shoulderRX += 0.23 * env;
    } else if (trick === 'wind') {
      hatY += 0.3 * env;
      hatZ += 2 * Math.PI * p;
      headX -= 0.43 * env;
    } else if (trick === 'pebble') {
      headX += 0.5 * Math.exp(-(((p - 0.42) / 0.07) ** 2));
    } else if (trick === 'pillar') {
      rootY += 0.29 * env;
      shoulderLZ -= env;
      shoulderRZ += env;
      headX += 0.68 * env;
    } else if (trick === 'mismatch') {
      torsoZ += env * Math.sin(t * 12) * 0.18;
      shoulderLZ -= 1.24 * env;
      shoulderRZ += 1.24 * env;
    } else if (trick === 'handshake') {
      const shake = Math.sin(p * Math.PI * 10);
      bodyY = 1.4;
      rootX -= 0.08 * env;
      torsoX = 0.16;
      headX = 0.32;
      headY = -0.15;
      shoulderRZ = shoulderLZ = 0;
      shoulderRX = -1.12 + shake * 0.17;
      shoulderLX = -0.45 - ease(p, 0.63, 0.77) * 2.1;
      elbowRX = -0.24;
      rootY += 0.13 * Math.sin(Math.PI * ease(p, 0.62, 0.91));
    } else if (trick === 'fall' || trick === 'prayer' || trick === 'eclipse') {
      const pray = trick === 'prayer';
      bodyY = 0.2;
      headX = pray ? -0.55 : -0.2;
      torsoX = 0.04;
      shoulderLX = shoulderRX = pray ? -0.7 : -0.3;
      shoulderLZ = pray ? 0.4 : -1.13;
      shoulderRZ = -shoulderLZ;
      elbowLX = elbowRX = pray ? -1.59 : -0.3;
      if (trick !== 'eclipse') rootY -= env * 0.24;
      if (pray) knee = 1.57 * env;
      if (trick === 'fall') {
        hipLX = hipRX = -1.44 * env;
        headZ = Math.sin(t * 9) * 0.33 * env;
      }
    } else if (trick === 'fly') {
      const parachute = ease(p, 0.29, 0.38) * (1 - ease(p, 0.85, 0.96));
      rootY += (h + 0.5) * (ease(p, 0, 0.25) - ease(p, 0.31, 0.94));
      rootX += 0.28 * Math.sin(t * 4) * parachute;
      bodyY = 0.12;
      headX = torsoX = 0;
      shoulderLX = shoulderRX = -2.85;
      shoulderLZ = -0.35;
      shoulderRZ = 0.35;
      hatY += parachute * 0.55;
      hatScale += parachute * 1.25;
    }

    if (!trick && !dragging) {
      if (stare > 0) {
        bodyY = mix(bodyY, 1.47, stare);
        headX = mix(headX, 0.44, stare);
        shoulderLX = mix(shoulderLX, -0.25, stare);
        shoulderRX = mix(shoulderRX, -0.25, stare);
        const blinkFirst = beatBetween(a.storyTime, 3.03, 3.13, 3.18, 3.3);
        eyeY = mix(eyeY, 1.08 - 1.04 * blinkFirst, stare);
        curious = stare * ease(a.storyTime, 3.23, 3.9);
      }
      if (rock > 0) {
        const bend = rock * beatBetween(a.storyTime, 0.42, 1.08, 1.33, 1.93);
        bodyY = mix(bodyY, 0.26, rock);
        torsoX = mix(torsoX, 0.04 + 0.64 * bend - 0.72 * heft, rock);
        headX = mix(headX, 0.53 + 0.46 * bend, rock);
        shoulderLX = mix(shoulderLX, -1.25 + 0.7 * bend, rock);
        elbowLX -= 0.9 * rock;
        knee += 0.6 * bend;
        rootY -= 0.15 * bend;
        shoulderRZ += 0.72 * heft;
        hatZ += 0.16 * heft;
      }
      if (callback > 0) {
        if (a.callback === 'heat') {
          hipRX -= 1.35 * callback;
          headX += 1.3 * callback;
          torsoZ += 0.22 * callback;
          shoulderRZ += 0.6 * callback;
        } else if (a.callback === 'bear') {
          bodyY = mix(bodyY, 0.22, callback);
          headX = mix(headX, -0.14, callback);
          shoulderLX = mix(shoulderLX, -1.35, callback);
          shoulderRX = mix(shoulderRX, -1.35, callback);
          shoulderLZ -= 0.6 * callback;
          shoulderRZ += 0.6 * callback;
        } else if (a.callback === 'sky') {
          headX -= 0.29 * callback;
          headY += 0.63 * callback * Math.sin(a.callbackTime * 1.9);
          curious = callback;
        } else {
          torsoZ += 0.1 * callback * Math.sin(t * 26);
          shoulderLX = mix(shoulderLX, -0.91, callback);
          shoulderRX = mix(shoulderRX, -0.91, callback);
          elbowLX -= 1.27 * callback;
          elbowRX -= 1.27 * callback;
        }
      }
    }

    if (dragging) {
      const { x, y } = this.dragOffset;
      const lift = Math.max(0, y) * 2.3;
      rootX += x;
      rootY += y;
      bodyY = mix(bodyY, 0.24, Math.min(1, Math.abs(x) * 2 + lift));
      torsoZ -= 0.84 * x;
      headZ += 0.46 * x;
      hipLX += 0.25 * lift * Math.sin(t * 16);
      hipRX -= 0.25 * lift * Math.sin(t * 16);
      knee += 0.26 * lift;
      shoulderLZ -= 0.55 * lift;
      shoulderRZ += 0.55 * lift;
      hatZ += 0.36 * x;
    }

    if (arrival > 2.2 && arrival < 3) {
      const u = (arrival - 2.2) / .8;
      const hop = Math.sin(Math.PI * ease(u, .16, .86));
      rootY += .25 * hop - .077 * Math.sin(Math.PI * ease(u, 0, .19));
      bodyY -= hop;
      headX += .69 * hop;
      shoulderRZ += 1.18 * hop;
      shoulderLZ -= .86 * hop;
      hatY += .15 * Math.sin(Math.PI * ease(u,.38,1));
    }
    const magnification = dressing ? (shelfInUse || this.chronoDemo ? 1.12 : 1.28) : 1;
    g.root.scale.setScalar(magnification);
    g.root.position.set(rootX + (dressing && !shelfInUse && !this.chronoDemo ? -0.18 : 0), rootY * magnification, 0);
    g.body.rotation.set(bodyX, bodyY, 0);
    g.torso.rotation.set(torsoX, 0, torsoZ);
    g.head.rotation.set(headX, headY, headZ);
    g.kneeL.rotation.x = g.kneeR.rotation.x = knee;
    g.hat.position.set(trick === 'wind' ? 0.69 * env : 0, hatY, hatOffset);
    g.hat.scale.setScalar(hatScale);
    g.hat.rotation.set(hatX, hatTurn, hatZ);
    g.shoulderL.rotation.set(shoulderLX, 0, shoulderLZ);
    g.shoulderR.rotation.set(shoulderRX, 0, shoulderRZ);
    g.elbowL.rotation.set(elbowLX, 0, -1.62 * flex);
    g.elbowR.rotation.set(elbowRX, 0, 1.62 * flex);
    g.hipL.rotation.set(hipLX, 0, dressing ? -0.11 : 0);
    g.hipR.rotation.set(hipRX, 0, dressing ? 0.11 : 0);
    g.eyeL.scale.x = g.eyeR.scale.x = eyeX;
    g.eyeL.scale.y = g.eyeR.scale.y = g.pupilL.scale.y = g.pupilR.scale.y = eyeY;
    g.pupilL.scale.x = g.pupilR.scale.x = 1;
    const pupilX = 0.029 * garyAimX * garyTracking;
    const pupilY = 0.021 * garyAimY * garyTracking;
    g.pupilL.position.set(-0.088 + pupilX + 0.036 * crossEyes, 0.231 + pupilY - 0.016 * crossEyes, 0.246);
    g.pupilR.position.set(0.095 + pupilX - 0.039 * crossEyes, 0.246 + pupilY - 0.019 * crossEyes, 0.248);
    g.browL.rotation.z = 0.14 * curious;
    g.browR.rotation.z = -0.22 * curious;
    g.browL.position.y = 0.305 + 0.022 * curious;
    g.browR.position.y = 0.322 + 0.035 * curious;
    g.skinExtras?.update(t, 0, this.reducedMotion);

    if (trick === 'catchSpark' || trick === 'missSpark') {
      const inHands = beatBetween(p, 0.31, 0.52, 0.79, 0.96);
      const hand = g.elbowL.localToWorld(scratchHand.set(0, -0.27, 0));
      const other = g.elbowR.localToWorld(scratchMarmotCursor.set(0, -0.27, 0));
      if (trick === 'catchSpark' && inHands > 0) {
        this.sparkle.position.lerp(hand.lerp(other, 0.5), inHands);
        this.sparkle.position.z += 0.08 * inHands;
        this.sparkle.visible = true;
        this.sparkle.scale.setScalar(0.6 + 0.4 * inHands);
        if (p >= 0.52 && p - idleDt / 3.4 < 0.52) this.cue('chime');
      } else if (trick === 'missSpark') {
        this.sparkle.scale.multiplyScalar(1 - 0.98 * inHands);
      }
      if (p >= 0.71 && p - idleDt / 3.4 < 0.71 && trick === 'missSpark') a.line = 'where did little sun go';
    }

    // Marmot idle copying, cursor tracking, teeter alarm and gust lean.
    let fRootY = Math.abs(Math.sin(marmotP * Math.PI * 2)) * 0.12;
    let fRootZ = 0;
    let fHeadX = -0.49 + 0.5 * copy + 0.06 * Math.sin(t * 3) - marmotEnvelope * 0.2;
    let fHeadY = -0.39 - 1.6 * copy;
    let fHeadZ = 0;
    const fArmBase = [-2.08, -2.36].map(
      (base, i) =>
        base -
        0.42 * pulse(4.5, 1.1) +
        1.93 * copy +
        Math.sin(marmotP * Math.PI * 8 + i * Math.PI) * 0.5 * marmotEnvelope,
    );
    const fArmX = [...fArmBase];
    const fArmZ = [0, 0];
    if (marmotTracking > 0) {
      const weight = marmotTracking;
      fHeadX += -0.5 * marmotAimY * weight;
      fHeadY += marmotAimX * 0.9 * weight;
      for (let i = 0; i < 2; i++) {
        fArmX[i] += (-0.38 * marmotAimY + 0.12 * marmotAimX) * weight;
        fArmZ[i] += (i === 0 ? -0.15 : 0.15) * weight + 0.2 * marmotAimX * weight;
      }
    }
    if (marmotAlarm > 0) {
      fHeadY += -0.95 * marmotAlarm;
      fHeadX += -0.15 * marmotAlarm;
      for (let i = 0; i < 2; i++) {
        fArmX[i] += -0.75 * marmotAlarm + Math.sin(t * 22 + i * Math.PI) * 0.12 * marmotAlarm;
        fArmZ[i] += (i === 0 ? -0.35 : 0.35) * marmotAlarm;
      }
    }
    if (gustActive) fRootZ = -this.windX * 0.24;

    const guest = dressing && (a.photobomb > 0 || a.stolen);
    f.root.visible = !dressing || guest;
    f.root.rotation.y = guest || a.stolen ? -0.32 : 1.23;
    if (guest || a.stolen) {
      fHeadX = guest ? headX : -0.15;
      fHeadY = guest ? headY * 0.5 : 0;
      const reach = a.idle >= 300 && !dressing;
      if (reach) {
        f.root.rotation.y = 1.12;
        fHeadX = -0.67;
      }
      fArmX[0] = guest ? shoulderLX : reach ? -2.16 : -0.3;
      fArmX[1] = guest ? shoulderRX : reach ? -2.52 : -0.3;
      fArmZ[0] = guest ? shoulderLZ : reach ? -0.09 : -0.55;
      fArmZ[1] = guest ? shoulderRZ : reach ? 0.09 : 0.55;
      if (guest) fRootZ += torsoZ;
    }
    if (clasp) {
      f.root.rotation.y = -1.3;
      fHeadY = 0;
      fHeadX = -0.3;
      fArmX[0] = -2.01 + Math.sin(p * Math.PI * 10) * 0.26;
      fArmX[1] = -0.5 - 2 * ease(p, 0.78, 0.94);
      fRootY = clasp * 0.21;
    }
    const nap = dressing || trick || garyPokeActive || marmotPokeActive || gustActive || a.stolen ? 0 : asleep;
    const judge = trick === 'hatGuard' ? env : dragging ? Math.min(1, this.dragOffset.length() * 3.5) : 0;
    if (stare > 0 || rock > 0 || judge > 0) {
      const watch = Math.max(stare, rock, judge);
      f.root.rotation.y = mix(f.root.rotation.y, -1.27, Math.max(stare, rock));
      fHeadX = mix(fHeadX, -0.29, watch);
      fHeadY = mix(fHeadY, -0.22 - 0.7 * judge, watch);
      fHeadZ = 0.2 * (judge + curious * stare);
      fArmX[0] = mix(fArmX[0], -0.29, watch);
      fArmX[1] = mix(fArmX[1], -0.29, watch);
    }
    if (nap > 0) {
      f.root.rotation.y = mix(f.root.rotation.y, -0.35, nap);
      fRootZ += 0.7 * nap;
      fHeadX = mix(fHeadX, 0.52 + 0.03 * Math.sin(t * 2), nap);
      fHeadY = mix(fHeadY, -0.3, nap);
      fArmX[0] = mix(fArmX[0], -0.6, nap);
      fArmX[1] = mix(fArmX[1], -0.6, nap);
    }
    f.root.position.set(guest ? 0.76 + (a.stolen ? 0 : 1 - a.photobomb) * 2 : 1,
      fRootY + (guest ? 0.1 : 0), guest ? 0.42 : -0.09);
    f.root.position.x -= 0.21 * nap;
    f.root.rotation.z = fRootZ;
    f.head.rotation.set(fHeadX, fHeadY, fHeadZ);
    f.arms.forEach((arm, i) => arm.rotation.set(fArmX[i], 0, fArmZ[i]));
    this.orbit.visible = dizzy > 0;
    if (dizzy) {
      this.orbit.position.set(g.root.position.x, 2.02 * magnification, 0);
      this.orbit.rotation.set(0.22, t * 5, 0.12);
      this.orbit.scale.setScalar(dizzy);
      for (const star of this.orbit.children) star.quaternion.copy(this.orbit.quaternion).invert();
    }
    g.hat.visible = !a.stolen;
    this.borrowedHat.visible = a.stolen;
    if (a.stolen) {
      if (!this.borrowedHat.children.length) {
        const hat = g.hat.clone();
        hat.visible = true;
        hat.position.set(0, 0, 0);
        hat.rotation.set(0, 0, 0);
        this.borrowedHat.add(hat);
      }
      const start = stage.worldToLocal(g.hat.getWorldPosition(scratchCursor));
      const end = stage.worldToLocal(f.head.localToWorld(scratchMarmotCursor.set(0, 0.125, 0)));
      this.borrowedHat.position.lerpVectors(start, end, a.flight);
      this.borrowedHat.position.y += 0.75 * Math.sin(a.flight * Math.PI);
      this.borrowedHat.rotation.set(fHeadX, f.root.rotation.y + fHeadY, fRootZ - 0.1 - Math.PI * 2 * a.flight);
      this.borrowedHat.scale.setScalar(1 - a.flight * 0.32);
    }
    this.desk?.play?.draw(g, f, sun, this.sunFace, this.brows, a.storyTime, aspect,
      stageFree && !trick && a.story === 'chapter' ? a.storyWeight : 0);
    this.props.update(a, g, t, eclipse);
    renderer.render(this.scene, camera);
  }
}
