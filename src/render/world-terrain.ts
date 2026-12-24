import * as THREE from 'three';
import type { ChasmDef, IceZoneDef, LevelVisualTheme, PondDef, Pt } from '../sim/level';
import type { Sim } from '../sim/sim';
import { splitPolylineAtIce } from '../sim/terrain';
import { BACK_Z, FRONT_Z, fromX, fromY, toX, toY } from './coords';
import { cliffPrint } from './cliff';
import { BiomeMap, patchNoise, type BiomePalette } from './biomes';
import { meadow, type GrassUniforms } from './meadow';
import { toonVertexColors } from './materials';
import { seededRng } from './rng';

const DEPTH = FRONT_Z - BACK_Z;

type OnDispose = (...fns: (() => void)[]) => void;

/** How finely (px) the ground's outline is cut up for colouring. The outline itself doesn't change. */
const GROUND_STEP_PX = 30;

interface TerrainPalettes {
  grassA: BiomePalette;
  grassB: BiomePalette;
  stone: BiomePalette;
  trailA: BiomePalette;
  trailB: BiomePalette;
  trailVerge: BiomePalette;
  rockTop: BiomePalette;
  rockDeep: BiomePalette;
  lip: BiomePalette;
}

// Ground colours per biome: [meadow, alpine crags, high ridge].
// The ridge's rock is a cool blue-grey, so it still reads as frost and stone (not sand) in the warm sunset light.
const SUNNY_PALETTES: TerrainPalettes = {
  grassA: [0x9dd84a, 0x97a653, 0xaab6bf],
  grassB: [0x64b648, 0x87954a, 0x98a4ae],
  stone: [0x9c957f, 0x9c957f, 0x8a8e9c],
  trailA: [0xc49f68, 0xb9ae96, 0xc7d3df],
  trailB: [0xb08a55, 0xa29780, 0xdce5ee],
  trailVerge: [0x89a944, 0x909850, 0xb2bec9],
  rockTop: [0xad7858, 0x8b8070, 0x9a99a2],
  rockDeep: [0x543953, 0x4e463d, 0x56555f],
  /** The scalloped lip along the front edge: grass, dry turf, then a snowy overhang. */
  lip: [0x74b739, 0x7a8a3a, 0xe9eff3],
};

// Mt. Blunder: warm autumn highlands -> dusk slate crags -> frosted storm glacier.
const AUTUMN_STORM_PALETTES: TerrainPalettes = {
  grassA: [0xc89a3e, 0x9b7e48, 0xa8b4c4],
  grassB: [0x9e6f34, 0x806a42, 0x94a2b4],
  stone: [0x8c8480, 0x7b7d8e, 0x8a90a2],
  trailA: [0xba9060, 0x9f9998, 0xc3d0df],
  trailB: [0xa37a4e, 0x8d8687, 0xd9e4ef],
  trailVerge: [0xb47e36, 0x8c7048, 0xb0bdd0],
  rockTop: [0x8b7e78, 0x737688, 0x8d93a8],
  rockDeep: [0x453b52, 0x3b3d54, 0x474961],
  lip: [0xb56930, 0x86643d, 0xe4eef8],
};

// Mt. Wipeout: crisp polar snow from x = 0 -> turquoise thermal crevasse -> indigo aurora glacier.
const GLACIER_AURORA_PALETTES: TerrainPalettes = {
  grassA: [0xedf6fc, 0xd8f1fa, 0xe8f3fc],
  grassB: [0xd5e9f5, 0xb6e3f2, 0xcadcf0],
  stone: [0x5c7c99, 0x4da9c9, 0x4b6488],
  trailA: [0xcde4f2, 0xbfe8f2, 0xd4e6f7],
  trailB: [0xe3f2fa, 0xd8f4fa, 0xe8f2fc],
  trailVerge: [0xb4d5e8, 0x8fd6ea, 0xa8c2df],
  rockTop: [0x47627d, 0x4da9c9, 0x3b5375],
  rockDeep: [0x2e4259, 0x26546e, 0x223052],
  lip: [0xf0f8ff, 0x9ce2f2, 0xe6f2ff],
};

function palettesFor(theme: LevelVisualTheme | undefined): TerrainPalettes {
  if (theme === 'glacier-aurora') return GLACIER_AURORA_PALETTES;
  return theme === 'autumn-storm' ? AUTUMN_STORM_PALETTES : SUNNY_PALETTES;
}

const SNOW = new THREE.Color(0xf2f6fa);
const ICE_TOP_A = new THREE.Color(0xbcecff);
const ICE_TOP_B = new THREE.Color(0xedfaff);
const ICE_STREAK = new THREE.Color(0x88d4f2);
const ICE_LIP_TOP = new THREE.Color(0xe6faff);
const ICE_LIP_TIP = new THREE.Color(0x9ce2fb);

/** The same outline with extra points every GROUND_STEP_PX along each sloped or flat segment. */
function subdivide(pts: { x: number; y: number }[]) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const n = Math.abs(b.x - a.x) < 2 ? 1 : Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / GROUND_STEP_PX));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

let cachedTerrainTex: THREE.CanvasTexture | null = null;

/** Deterministic painterly brush CanvasTexture multiplied over terrain vertex colours (cached across levels). */
function getTerrainTexture(): THREE.CanvasTexture {
  if (cachedTerrainTex) return cachedTerrainTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f5f1';
  ctx.fillRect(0, 0, size, size);

  const r = seededRng(109);
  // Soft horizontal gouache strokes (tiled across edges so wrapping is seamless).
  for (let i = 0; i < 140; i++) {
    const x = r() * size;
    const y = r() * size;
    const w = 18 + r() * 34;
    const h = 3 + r() * 6;
    const light = r() > 0.48;
    ctx.fillStyle = light ? 'rgba(255, 255, 245, 0.14)' : 'rgba(84, 82, 72, 0.065)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, w * 0.5, h * 0.5, (r() - 0.5) * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Subtle fine flecks for crisp storybook surface grain without heavy spotting.
  for (let i = 0; i < 220; i++) {
    const x = r() * size;
    const y = r() * size;
    ctx.fillStyle = r() > 0.5 ? 'rgba(255, 255, 238, 0.16)' : 'rgba(68, 66, 58, 0.07)';
    ctx.fillRect(x, y, 2 + r() * 4, 1.5 + r() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTerrainTex = tex;
  return tex;
}

let cachedIceTex: THREE.CanvasTexture | null = null;

/** Diagonal cartoon sheen texture for glossy ice surfaces (cached across levels). */
function getIceSheenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedIceTex) return cachedIceTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4f5ff';
  ctx.fillRect(0, 0, size, size);

  const drawBand = (offset: number, width: number, style: string) => {
    ctx.fillStyle = style;
    for (const ox of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(offset + ox, 0);
      ctx.lineTo(offset + width + ox, 0);
      ctx.lineTo(offset + width - size + ox, size);
      ctx.lineTo(offset - size + ox, size);
      ctx.closePath();
      ctx.fill();
    }
  };
  drawBand(26, 28, 'rgba(255, 255, 255, 0.72)');
  drawBand(72, 12, 'rgba(255, 255, 255, 0.55)');
  drawBand(152, 36, 'rgba(255, 255, 255, 0.65)');
  drawBand(212, 14, 'rgba(130, 212, 245, 0.45)');

  const r = seededRng(407);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = r() > 0.4 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(135, 214, 246, 0.35)';
    ctx.fillRect(r() * size, r() * size, 2 + r() * 4, 2 + r() * 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedIceTex = tex;
  return tex;
}

/** Top surface reference for rock depth shading: at chasm edges, terrain.heightAt() returns the deep floor. */
function surfaceTopAt(sim: Sim, path: Pt[], chasms: readonly ChasmDef[], simX: number) {
  for (const ch of chasms) {
    if (Math.abs(simX - ch.x1) < 2 || Math.abs(simX - ch.x2) < 2) return ch.topY;
  }
  return sim.terrain.heightAt(THREE.MathUtils.clamp(simX, path[0].x, path[path.length - 1].x));
}

/** Colour by face + clean world-space planar UVs for painterly terrain texture. */
function paintTerrainGeometry(
  ng: THREE.ExtrudeGeometry,
  sim: Sim,
  biomes: BiomeMap,
  path: Pt[],
  ponds: readonly PondDef[],
  chasms: readonly ChasmDef[],
) {
  const pos = ng.attributes.position;
  const nor = ng.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const uvs = new Float32Array(pos.count * 2);
  const grassA = new THREE.Color();
  const grassB = new THREE.Color();
  const stone = new THREE.Color();
  const trailA = new THREE.Color();
  const trailB = new THREE.Color();
  const trailVerge = new THREE.Color();
  const trailColor = new THREE.Color();
  const pondBedA = new THREE.Color(0x6d6653);
  const pondBedB = new THREE.Color(0x5f5847);
  const chasmFloorA = new THREE.Color(0x3a2d27);
  const chasmFloorB = new THREE.Color(0x302520);
  const rockTop = new THREE.Color();
  const rockDeep = new THREE.Color();
  const c = new THREE.Color();
  const ramp = THREE.MathUtils.smoothstep;
  const pal = palettesFor(sim.level.visualTheme);
  const geysers = sim.level.geysers ?? [];
  const mineralCrust = new THREE.Color(0xd98a4a);
  const startX = sim.level.start.x;
  const summitX = sim.level.summitX;
  const ridgeSpan = Math.max(400, summitX - biomes.ridgeX);
  /** Glossy frosted cyan-white surface on ice stretches. */
  const iceAt = (x: number, z: number, out: THREE.Color) => {
    const mottle = ramp(patchNoise(x * 0.32 + 17, z * 0.38 + 5), 0.3, 0.72);
    out.copy(ICE_TOP_A).lerp(ICE_TOP_B, mottle);
    const vein = ramp(patchNoise(x * 0.55 + 3, z * 0.5 + 19), 0.62, 0.78);
    out.lerp(ICE_STREAK, vein * 0.5);
    const band = Math.sin(x * 0.9 + z * 0.65) * 0.5 + 0.5;
    out.lerp(ICE_TOP_B, ramp(band, 0.76, 0.94) * 0.75);
    return out;
  };
  /** The ground's top at a point (units): grass mottled in broad patches, stone/snow, and a worn hiking trail. */
  const groundAt = (x: number, z: number, out: THREE.Color) => {
    const sx = fromX(x);
    biomes.color(sx, pal.grassA, grassA);
    biomes.color(sx, pal.grassB, grassB);
    biomes.color(sx, pal.stone, stone);
    const { alpine, ridge } = biomes.blendAt(sx);
    out.copy(grassA).lerp(grassB, ramp(patchNoise(x * 0.16 + 11, z * 0.22), 0.4, 0.6));
    // Bare stone shows through the dry alpine turf, and snow lies in patches on the ridge, more of it near the top.
    // Each patch's edge is a narrow ramp in the noise, so it's crisp without following the triangles.
    const stoneEdge = 1 - 0.34 * (alpine * (1 - ridge) + ridge * 0.55);
    out.lerp(stone, ramp(patchNoise(x * 0.5, z * 0.55 + 3), stoneEdge, stoneEdge + 0.05));
    const deep = THREE.MathUtils.clamp((sx - biomes.ridgeX) / ridgeSpan, 0, 1);
    const snowEdge = 1 - ridge * (0.36 + 0.16 * deep);
    const snowVal = patchNoise(x * 0.38 + 40, z * 0.42);
    out.lerp(SNOW, ramp(snowVal, snowEdge, snowEdge + 0.05));

    // Gently meandering hiking trail along z ≈ 0, widening into a cleared dirt pad around base camp.
    const trailFade = ramp(sx, startX - 340, startX - 250) * (1 - ramp(sx, summitX + 80, summitX + 200));
    if (trailFade > 0.001) {
      const trailZ = Math.sin(x * 0.14) * 0.22 + Math.cos(x * 0.31) * 0.1;
      const campWeight = ramp(sx, startX - 310, startX - 230) * (1 - ramp(sx, startX - 20, startX + 70));
      const centerZ = THREE.MathUtils.lerp(trailZ, -0.7, campWeight);
      const halfW = THREE.MathUtils.lerp(0.85, 2.35, campWeight);
      const dist = Math.abs(z - centerZ) + (patchNoise(x * 0.45 + 7, z * 0.45) - 0.5) * 0.32;
      biomes.color(sx, pal.trailVerge, trailVerge);
      biomes.color(sx, pal.trailA, trailA);
      biomes.color(sx, pal.trailB, trailB);
      const verge = (1 - ramp(dist, halfW * 0.9, halfW * 1.35)) * trailFade;
      out.lerp(trailVerge, verge * 0.72);
      const trailMask = (1 - ramp(dist, halfW * 0.55, halfW * 0.95)) * trailFade;
      const mottle = ramp(patchNoise(x * 0.65 + 23, z * 0.7 + 9), 0.35, 0.65);
      trailColor.copy(trailA).lerp(trailB, mottle);
      // Dust the ridge footpath lightly where surrounding snowdrifts are thickest.
      const ridgeDust = ridge * ramp(snowVal, snowEdge + 0.02, snowEdge + 0.28) * 0.55;
      trailColor.lerp(SNOW, ridgeDust);
      out.lerp(trailColor, trailMask);
    }
    // Warm mineral-orange crust surrounding hot-spring geyser vents.
    for (let k = 0; k < geysers.length; k++) {
      const dist = Math.hypot(sx - geysers[k].x, z * 40);
      if (dist < 110) {
        const crust = 1 - ramp(dist, 42, 108);
        out.lerp(mineralCrust, crust * 0.72);
      }
    }
    return out;
  };
  const r = seededRng(7);
  for (let i = 0; i < pos.count; i += 3) {
    const up = nor.getY(i) > 0.55;
    const shade = r();
    const midSimX = fromX((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3);
    const midSimY = fromY((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3);
    const inPond = ponds.some((p) => midSimX > p.x1 - 2 && midSimX < p.x2 + 2 && midSimY > p.surfaceY - 8);
    const inChasm = chasms.some((ch) => midSimX > ch.x1 - 2 && midSimX < ch.x2 + 2 && midSimY > ch.topY + 10);
    const onIce = !inPond && !inChasm && sim.terrain.isIceAt(midSimX);
    for (let j = 0; j < 3; j++) {
      const x = pos.getX(i + j);
      const y = pos.getY(i + j);
      const z = pos.getZ(i + j);
      if (up) {
        uvs.set([x * 0.22, z * 0.22], (i + j) * 2);
        if (inPond) c.copy(shade > 0.5 ? pondBedA : pondBedB);
        else if (inChasm) c.copy(shade > 0.5 ? chasmFloorA : chasmFloorB);
        else if (onIce) iceAt(x, z, c);
        else groundAt(x, z, c);
      } else {
        uvs.set([x * 0.16, y * 0.16], (i + j) * 2);
        const surface = toY(surfaceTopAt(sim, path, chasms, fromX(x)));
        const depth = THREE.MathUtils.clamp((surface - y) / 12, 0, 1);
        biomes.color(fromX(x), pal.rockTop, rockTop);
        biomes.color(fromX(x), pal.rockDeep, rockDeep);
        c.copy(rockTop).lerp(rockDeep, depth);
      }
      colors.set([c.r, c.g, c.b], (i + j) * 3);
    }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ng.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function buildTerrainGeometry(
  sim: Sim,
  biomes: BiomeMap,
  pts: Pt[],
  path: Pt[],
  ponds: readonly PondDef[],
  chasms: readonly ChasmDef[],
): THREE.ExtrudeGeometry {
  const maxSurfaceY = path.reduce((max, p) => Math.max(max, p.y), 3000);
  const bottomPx = Math.max(3900, maxSurfaceY + 900);
  const shape = new THREE.Shape();
  shape.moveTo(toX(pts[0].x), toY(bottomPx));
  // Same outline as the physics, cut finer (and in a few rows front to back) so its colour can vary.
  for (const p of subdivide(pts)) shape.lineTo(toX(p.x), toY(p.y));
  shape.lineTo(toX(pts[pts.length - 1].x), toY(bottomPx));
  const ng = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false, steps: 16 });
  ng.translate(0, 0, BACK_Z);
  ng.computeVertexNormals();
  paintTerrainGeometry(ng, sim, biomes, path, ponds, chasms);
  return ng;
}

/** Scalloped front lip depth for a world x, blended per biome (or frosted icicles on ice). */
function lipDepth(wx: number, sx: number, ice: boolean, biomes: BiomeMap) {
  if (ice) {
    return 0.24 + 0.16 * Math.abs(Math.sin(wx * 2.2)) + 0.06 * Math.abs(Math.cos(wx * 4.9));
  }
  const { alpine, ridge } = biomes.blendAt(sx);
  const meadowH = 0.23 + 0.13 * Math.abs(Math.sin(wx * 1.45)) + 0.05 * Math.sin(wx * 3.7);
  const alpineH = 0.18 + 0.09 * Math.abs(Math.sin(wx * 2.3 + 0.6)) + 0.04 * Math.max(0, Math.sin(wx * 4.1));
  const ridgeH = 0.3 + 0.16 * Math.abs(Math.sin(wx * 1.15)) + 0.06 * Math.cos(wx * 2.9);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(meadowH, alpineH, alpine), ridgeH, ridge);
}

/** Build the scalloped terrain lip (lush turf, craggy shale, snow cornice, or frosted icicles on ice). */
function buildTerrainLip(
  sim: Sim,
  biomes: BiomeMap,
  pts: Pt[],
  ponds: readonly PondDef[],
  chasms: readonly ChasmDef[],
  group: THREE.Group,
  onDispose: OnDispose,
) {
  const lip: number[] = [];
  const lipColors: number[] = [];
  const pal = palettesFor(sim.level.visualTheme);
  const c = new THREE.Color();
  const pushLipColor = (sx: number, ice: boolean, top: boolean) => {
    if (ice) c.copy(top ? ICE_LIP_TOP : ICE_LIP_TIP);
    else biomes.color(sx, pal.lip, c);
    lipColors.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Math.abs(b.x - a.x) < 2) continue;
    const midX = (a.x + b.x) / 2;
    if (ponds.some((p) => midX > p.x1 && midX < p.x2)) continue;
    if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
    const segIce = sim.terrain.isIceAt(midX);
    const ax = toX(a.x);
    const ay = toY(a.y);
    const bx = toX(b.x);
    const by = toY(b.y);
    const z = FRONT_Z + 0.025;
    const steps = Math.max(1, Math.ceil(Math.abs(bx - ax) / 0.45));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const x0 = THREE.MathUtils.lerp(ax, bx, t0);
      const y0 = THREE.MathUtils.lerp(ay, by, t0);
      const x1 = THREE.MathUtils.lerp(ax, bx, t1);
      const y1 = THREE.MathUtils.lerp(ay, by, t1);
      const sx0 = fromX(x0);
      const sx1 = fromX(x1);
      const h0 = lipDepth(x0, sx0, segIce, biomes);
      const h1 = lipDepth(x1, sx1, segIce, biomes);
      // Counter-clockwise from the front so the faces point at the camera.
      lip.push(x0, y0 + 0.025, z, x1, y1 - h1, z, x1, y1 + 0.025, z, x0, y0 + 0.025, z, x0, y0 - h0, z, x1, y1 - h1, z);
      pushLipColor(sx0, segIce, true);
      pushLipColor(sx1, segIce, false);
      pushLipColor(sx1, segIce, true);
      pushLipColor(sx0, segIce, true);
      pushLipColor(sx0, segIce, false);
      pushLipColor(sx1, segIce, false);
    }
  }
  const lipGeo = new THREE.BufferGeometry();
  lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lip, 3));
  lipGeo.setAttribute('color', new THREE.Float32BufferAttribute(lipColors, 3));
  lipGeo.computeVertexNormals();
  const lipMat = toonVertexColors();
  group.add(new THREE.Mesh(lipGeo, lipMat));
  onDispose(
    () => lipGeo.dispose(),
    () => lipMat.dispose(),
  );
}

/** Append one icy terrain segment's glossy top sheet + frosted front bevel. */
function appendIceSegment(pos: number[], uvs: number[], ax: number, ay: number, bx: number, by: number) {
  const zBack = BACK_Z + 0.08;
  const zFront = FRONT_Z + 0.032;
  const zRim = FRONT_Z + 0.036;
  const lift = 0.028;
  const yTopA = ay + lift;
  const yTopB = by + lift;
  // Top glossy sheet (CCW when viewed from +Y).
  pos.push(
    ax, yTopA, zBack, ax, yTopA, zFront, bx, yTopB, zFront,
    ax, yTopA, zBack, bx, yTopB, zFront, bx, yTopB, zBack,
  );
  uvs.push(
    ax * 0.22, zBack * 0.22, ax * 0.22, zFront * 0.22, bx * 0.22, zFront * 0.22,
    ax * 0.22, zBack * 0.22, bx * 0.22, zFront * 0.22, bx * 0.22, zBack * 0.22,
  );
  // Thin crisp frosted-glass front bevel along the ledge rim.
  const drop = 0.11;
  pos.push(
    ax, yTopA, zRim, bx, yTopB - drop, zRim, bx, yTopB, zRim,
    ax, yTopA, zRim, ax, yTopA - drop, zRim, bx, yTopB - drop, zRim,
  );
  uvs.push(
    ax * 0.22, 0, bx * 0.22, 0.12, bx * 0.22, 0,
    ax * 0.22, 0, ax * 0.22, 0.12, bx * 0.22, 0.12,
  );
}

/** Glossy translucent ice crust hugging icy terrain segments to catch specular highlights and diagonal sheen. */
function buildIceSheen(
  sim: Sim,
  pts: readonly Pt[],
  ponds: readonly PondDef[],
  chasms: readonly ChasmDef[],
  group: THREE.Group,
  onDispose: OnDispose,
) {
  const pos: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Math.abs(b.x - a.x) < 2) continue;
    const midX = (a.x + b.x) / 2;
    if (ponds.some((p) => midX > p.x1 && midX < p.x2)) continue;
    if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
    if (!sim.terrain.isIceAt(midX)) continue;
    appendIceSegment(pos, uvs, toX(a.x), toY(a.y), toX(b.x), toY(b.y));
  }
  if (pos.length === 0) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhongMaterial({
    color: 0xdff8ff,
    specular: 0xffffff,
    shininess: 140,
    emissive: 0x3a96bf,
    emissiveIntensity: 0.22,
    map: getIceSheenTexture(),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const sheen = new THREE.Mesh(geo, mat);
  sheen.receiveShadow = true;
  sheen.renderOrder = 1;
  group.add(sheen);
  onDispose(
    () => geo.dispose(),
    () => mat.dispose(),
  );
}

export interface TerrainBuildResult {
  cliff: ReturnType<typeof cliffPrint>;
  meadowMesh: THREE.Mesh;
}

/** Build the static diorama's terrain, front lip, ice sheen, cliff cutaway and animated meadow. */
export function buildTerrain(
  sim: Sim,
  biomes: BiomeMap,
  grassUniforms: GrassUniforms,
  group: THREE.Group,
  onDispose: OnDispose,
): TerrainBuildResult {
  // The two outer walls are physics stops. Continue the scenery beyond them on ultrawide screens.
  const path = sim.level.surface.slice(1, -1);
  const iceZones: readonly IceZoneDef[] = sim.level.iceZones ?? [];
  const pts = splitPolylineAtIce(
    [
      { x: path[0].x - 1500, y: path[0].y },
      ...path,
      { x: path[path.length - 1].x + 1500, y: path[path.length - 1].y },
    ],
    iceZones,
  );
  const ponds = sim.level.ponds;
  const chasms = sim.level.chasms;

  const ng = buildTerrainGeometry(sim, biomes, pts, path, ponds, chasms);
  const terrainMat = toonVertexColors(getTerrainTexture());
  const mesh = new THREE.Mesh(ng, terrainMat);
  mesh.receiveShadow = true;
  group.add(mesh);
  onDispose(
    () => ng.dispose(),
    () => terrainMat.dispose(),
  );

  buildTerrainLip(sim, biomes, pts, ponds, chasms, group, onDispose);
  if (iceZones.length > 0) buildIceSheen(sim, pts, ponds, chasms, group, onDispose);

  const cliff = cliffPrint(pts, chasms, seededRng(671), biomes);
  group.add(cliff.mesh);
  onDispose(() => cliff.dispose());

  const grassMesh = meadow(sim, seededRng(115), grassUniforms, biomes);
  group.add(grassMesh);
  onDispose(
    () => grassMesh.geometry.dispose(),
    () => (grassMesh.material as THREE.Material).dispose(),
  );

  return { cliff, meadowMesh: grassMesh };
}
