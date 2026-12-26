import * as THREE from 'three';
import type { ChasmDef, IceZoneDef, PlatformDef, PlatformStyle, PondDef, Pt } from '../sim/level';
import { blunder } from '../sim/levels/mt-blunder';
import type { Sim } from '../sim/sim';
import { splitPolylineAtIce } from '../sim/terrain';
import { BACK_Z, FRONT_Z, fromX, fromY, toLen, toX, toY } from './coords';
import { bakeStatic } from './bake';
import { cliffPrint } from './cliff';
import { BiomeMap, patchNoise } from './biomes';
import { meadow, type GrassUniforms } from './meadow';
import { part, toonVertexColors } from './materials';
import { seededRng } from './rng';
import { getTheme } from './themes';

const DEPTH = FRONT_Z - BACK_Z;

type OnDispose = (...fns: (() => void)[]) => void;

/** How finely (px) the ground's outline is cut up for colouring. The outline itself doesn't change. */
const GROUND_STEP_PX = 30;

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
  const themeProfile = getTheme(sim.level.visualTheme);
  const pal = themeProfile.terrain;
  const noRidgeSnow = !themeProfile.ridgeSnow;
  const geysers = sim.level.geysers ?? [];
  const mineralCrust = new THREE.Color(0xd98a4a);
  const startX = sim.level.start.x;
  const summitX = sim.level.summitX;
  const ridgeSpan = Math.max(400, summitX - biomes.ridgeX);
  /** Glossy frosted cyan-white surface on ice stretches. */
  const resortIce = new THREE.Color(0x8de6ff);
  const iceTmp = new THREE.Color();
  const iceZones = sim.terrain.iceZones;
  /** Organic 0..1 snow-to-ice blend across every iceZone boundary so edges transition into slush instead of hard tape. */
  const iceWeight = (x: number, z: number) => {
    if (iceZones.length === 0) return 0;
    const sx = fromX(x);
    if (sim.winter && sim.terrain.isPowderAt(sx)) return 0;
    const jitter = (patchNoise(x * 0.42 + 9, z * 0.55 + 3) - 0.5) * 46;
    const edgeSpan = 92;
    let best = 0;
    for (let k = 0; k < iceZones.length; k++) {
      const iz = iceZones[k];
      if (sx < iz.x1 - edgeSpan || sx > iz.x2 + edgeSpan) continue;
      const a = ramp(sx + jitter, iz.x1 - edgeSpan * 0.55, iz.x1 + edgeSpan * 0.55);
      const b = 1 - ramp(sx + jitter, iz.x2 - edgeSpan * 0.55, iz.x2 + edgeSpan * 0.55);
      const w = Math.min(a, b);
      if (w > best) best = w;
    }
    return best;
  };
  const iceAt = (x: number, z: number, out: THREE.Color) => {
    const mottle = ramp(patchNoise(x * 0.32 + 17, z * 0.38 + 5), 0.3, 0.72);
    out.copy(ICE_TOP_A).lerp(ICE_TOP_B, mottle);
    if (sim.winter) out.multiply(resortIce);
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
    if (!noRidgeSnow) {
      out.lerp(SNOW, ramp(snowVal, snowEdge, snowEdge + 0.05));
    }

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
      // Dust the ridge footpath lightly where surrounding snowdrifts are thickest (alpine/glacier themes only).
      if (!noRidgeSnow) {
        const ridgeDust = ridge * ramp(snowVal, snowEdge + 0.02, snowEdge + 0.28) * 0.55;
        trailColor.lerp(SNOW, ridgeDust);
      }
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
    const inPond =
      ponds.some((p) => midSimX > p.x1 - 2 && midSimX < p.x2 + 2 && midSimY > p.surfaceY - 8) ||
      (!!sim.level.blunder &&
        ((midSimX > blunder.barrel.creek.x1 - 2 && midSimX < blunder.barrel.creek.x2 + 2 && midSimY > blunder.barrel.creek.surfaceY - 12) ||
          (midSimX > blunder.flume.gapX1 - 6 && midSimX < blunder.flume.gapX2 + 6 && midSimY > 4175) ||
          (midSimX > blunder.flume.splashPond.x1 - 2 &&
            midSimX < blunder.flume.splashPond.x2 + 2 &&
            midSimY > blunder.flume.splashPond.surfaceY - 8)));
    const inChasm =
      chasms.some((ch) => midSimX > ch.x1 - 2 && midSimX < ch.x2 + 2 && midSimY > ch.topY + 10) ||
      (!!sim.level.blunder &&
        ((midSimX > blunder.bridge.x1 - 2 && midSimX < blunder.bridge.x2 + 2 && midSimY > 3950) ||
          (midSimX > blunder.lookout.gorgeX1 - 2 && midSimX < blunder.lookout.gorgeX2 + 2 && midSimY > 3690)));
    for (let j = 0; j < 3; j++) {
      const x = pos.getX(i + j);
      const y = pos.getY(i + j);
      const z = pos.getZ(i + j);
      if (up) {
        uvs.set([x * 0.22, z * 0.22], (i + j) * 2);
        if (inPond) c.copy(shade > 0.5 ? pondBedA : pondBedB);
        else if (inChasm) c.copy(shade > 0.5 ? chasmFloorA : chasmFloorB);
        else {
          groundAt(x, z, c);
          const iw = iceWeight(x, z);
          if (iw > 0.001) {
            iceAt(x, z, iceTmp);
            c.lerp(iceTmp, iw);
          }
        }
      } else {
        uvs.set([x * 0.16, y * 0.16], (i + j) * 2);
        const sx = fromX(x);
        const sy = fromY(y);
        const surface = toY(surfaceTopAt(sim, path, chasms, sx));
        const depth = THREE.MathUtils.clamp((surface - y) / 12, 0, 1);
        biomes.color(sx, pal.rockTop, rockTop);
        biomes.color(sx, pal.rockDeep, rockDeep);
        c.copy(rockTop).lerp(rockDeep, depth);
        // Smooth pond-bank silt tinting so banks meet surrounding subsoil organically instead of a hard cut.
        for (const p of ponds) {
          if (sx >= p.x1 - 70 && sx <= p.x2 + 70 && sy > p.surfaceY - 24) {
            const edge = Math.min(ramp(sx, p.x1 - 70, p.x1 + 35), 1 - ramp(sx, p.x2 - 35, p.x2 + 70));
            const vFade = ramp(sy, p.surfaceY - 20, p.bottomY + 28) * (1 - ramp(sy, p.bottomY + 60, p.bottomY + 260));
            const bedTint = shade > 0.5 ? pondBedA : pondBedB;
            c.lerp(bedTint, edge * (0.45 * (1 - vFade * 0.6)));
          }
        }
        if (sim.level.blunder) {
          const blunderWaterBasins: readonly [number, number, number, number][] = [
            [blunder.barrel.creek.x1, blunder.barrel.creek.x2, blunder.barrel.creek.surfaceY, blunder.barrel.creek.floorY],
            [blunder.flume.gapX1, blunder.flume.gapX2, 4195, blunder.flume.gapFloorY],
            [blunder.flume.splashPond.x1, blunder.flume.splashPond.x2, blunder.flume.splashPond.surfaceY, blunder.flume.splashPond.floorY],
          ];
          for (const [x1, x2, surfY, botY] of blunderWaterBasins) {
            if (sx >= x1 - 65 && sx <= x2 + 65 && sy > surfY - 28 && sy <= botY + 140) {
              const edge = Math.min(ramp(sx, x1 - 65, x1 + 30), 1 - ramp(sx, x2 - 30, x2 + 65));
              const vFade = 1 - ramp(sy, botY + 20, botY + 140);
              const bedTint = shade > 0.5 ? pondBedA : pondBedB;
              c.lerp(bedTint, edge * vFade * 0.52);
            }
          }
        }
        // Soften vertical chasm & gorge cliff seams on Sunny Foothills and Mt. Blunder.
        if (sim.level.sunny || sim.level.blunder) {
          for (const ch of chasms) {
            if (sx >= ch.x1 - 48 && sx <= ch.x2 + 48 && sy > ch.topY - 12 && sy <= ch.floorY + 120) {
              const nearEdge = Math.min(ramp(sx, ch.x1 - 48, ch.x1 + 8), 1 - ramp(sx, ch.x2 - 8, ch.x2 + 48));
              const darkWall = shade > 0.5 ? chasmFloorA : chasmFloorB;
              c.lerp(darkWall, nearEdge * 0.42);
            }
          }
          if (sim.level.blunder) {
            const surfacePits: readonly [number, number, number, number][] = [
              [blunder.bridge.x1, blunder.bridge.x2, Math.min(blunder.bridge.leftY, blunder.bridge.rightY), blunder.bridge.floorY],
              [blunder.flume.gapX1, blunder.flume.gapX2, 4150, blunder.flume.gapFloorY],
              [blunder.lookout.gorgeX1, blunder.lookout.gorgeX2, 3660, blunder.lookout.gorgeFloorY],
            ];
            for (const [x1, x2, topY, floorY] of surfacePits) {
              if (sx >= x1 - 48 && sx <= x2 + 48 && sy > topY - 14 && sy <= floorY + 130) {
                const nearEdge = Math.min(ramp(sx, x1 - 48, x1 + 10), 1 - ramp(sx, x2 - 10, x2 + 48));
                const darkWall = shade > 0.5 ? chasmFloorA : chasmFloorB;
                c.lerp(darkWall, nearEdge * 0.48);
              }
            }
          }
        }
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
  const pal = getTheme(sim.level.visualTheme).terrain;
  const c = new THREE.Color();
  const pushLipColor = (sx: number, ice: boolean, top: boolean) => {
    if (ice && sim.winter) c.setHex(top ? 0x95ecff : 0x358ec1);
    else if (ice) c.copy(top ? ICE_LIP_TOP : ICE_LIP_TIP);
    else {
      biomes.color(sx, pal.lip, c);
      if (!top) c.multiplyScalar(0.82);
    }
    lipColors.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Math.abs(b.x - a.x) < 2) continue;
    const midX = (a.x + b.x) / 2;
    if (ponds.some((p) => midX > p.x1 && midX < p.x2)) continue;
    if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
    if (
      sim.level.blunder &&
      ((midX > blunder.barrel.creek.x1 && midX < blunder.barrel.creek.x2) ||
        (midX > blunder.bridge.x1 && midX < blunder.bridge.x2) ||
        (midX > blunder.flume.gapX1 && midX < blunder.flume.gapX2) ||
        (midX > blunder.flume.splashPond.x1 && midX < blunder.flume.splashPond.x2) ||
        (midX > blunder.lookout.gorgeX1 && midX < blunder.lookout.gorgeX2))
    ) {
      continue;
    }
    const segIce = sim.terrain.isIceAt(midX) && !(sim.winter && sim.terrain.isPowderAt(midX));
    const ax = toX(a.x);
    const ay = toY(a.y);
    const bx = toX(b.x);
    const by = toY(b.y);
    const z = FRONT_Z + 0.032;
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
  const lipMesh = new THREE.Mesh(lipGeo, lipMat);
  lipMesh.receiveShadow = true;
  group.add(lipMesh);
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
    if (
      sim.level.blunder &&
      ((midX > blunder.barrel.creek.x1 && midX < blunder.barrel.creek.x2) ||
        (midX > blunder.bridge.x1 && midX < blunder.bridge.x2) ||
        (midX > blunder.flume.gapX1 && midX < blunder.flume.gapX2) ||
        (midX > blunder.flume.splashPond.x1 && midX < blunder.flume.splashPond.x2) ||
        (midX > blunder.lookout.gorgeX1 && midX < blunder.lookout.gorgeX2))
    ) {
      continue;
    }
    if (!sim.terrain.isIceAt(midX) || (sim.winter && sim.terrain.isPowderAt(midX))) continue;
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

const PLATFORM_DECK_GEO = new THREE.BoxGeometry(1, 1, 2.02);
const PLATFORM_TRIM_GEO = new THREE.BoxGeometry(1.02, 0.28, 2.08);
const PLATFORM_COLUMN_GEO = new THREE.CylinderGeometry(0.24, 0.3, 1, 8);
const PLATFORM_CAP_GEO = new THREE.BoxGeometry(0.76, 0.24, 0.76);
const PLATFORM_POST_GEO = new THREE.BoxGeometry(0.2, 1, 0.22);
const PLATFORM_BRACE_GEO = new THREE.BoxGeometry(0.11, 1, 0.14);
const PLATFORM_RAIL_GEO = new THREE.BoxGeometry(1, 0.11, 0.12);
const PLATFORM_BASALT_PIER_GEO = new THREE.CylinderGeometry(0.36, 0.48, 1, 6);
const PLATFORM_ICICLE_GEO = new THREE.ConeGeometry(0.16, 1, 4);
const PLATFORM_PENNANT_GEO = new THREE.ConeGeometry(0.26, 0.76, 3);
const POWDER_MOUND_GEO = new THREE.SphereGeometry(0.65, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);

const PLATFORM_PALETTE: Record<PlatformStyle, { deck: number; trim: number; accent: number; support: number }> = {
  sandstone: { deck: 0xdca568, trim: 0xa66b3a, accent: 0xefc050, support: 0xc98b52 },
  wood: { deck: 0x91613a, trim: 0x5c3b20, accent: 0xc29258, support: 0x6b4528 },
  ice: { deck: 0xbcecff, trim: 0x86d0f0, accent: 0xf0fbff, support: 0x455a70 },
  basalt: { deck: 0x4b424d, trim: 0x2d2730, accent: 0xe6722b, support: 0x3b333d },
  celestial: { deck: 0xfaf7ef, trim: 0xe8be4a, accent: 0xffe47a, support: 0xe8e3d5 },
};

/**
 * Build physically grounded 3D bridge/aqueduct structures for `sim.level.platforms`.
 * Every structure extends full biome-matched supports straight down into the terrain behind Gary's lane
 * (`z = -0.92`) so nothing ever looks like a floating Mario platform!
 */
function buildPlatforms(sim: Sim, platforms: readonly PlatformDef[], group: THREE.Group, onDispose: OnDispose) {
  if (platforms.length === 0) return;
  const platGroup = new THREE.Group();
  platGroup.name = 'elevatedPlatforms';

  for (const p of platforms) {
    const w = Math.max(0.4, toLen(p.x2 - p.x1));
    const h = Math.max(0.25, toLen(p.thickness ?? 18));
    const cx = toX((p.x1 + p.x2) * 0.5);
    const cy = toY(p.y + (p.thickness ?? 18) * 0.5);
    const deckBottomY = cy - h * 0.5;
    const style = p.style ?? 'sandstone';
    const pal = PLATFORM_PALETTE[style];

    const slab = part(PLATFORM_DECK_GEO, pal.deck, { outline: 0.018, castShadow: true });
    slab.scale.set(w, h, 1);
    slab.position.set(cx, cy, 0);
    slab.receiveShadow = true;
    platGroup.add(slab);

    const trim = part(PLATFORM_TRIM_GEO, pal.trim, { outline: 0.012, castShadow: false });
    trim.scale.set(w, h, 1);
    trim.position.set(cx, cy - h * 0.36, 0);
    platGroup.add(trim);

    // Compute grounded vertical piers spanning straight down into the terrain floor below.
    const spanPx = p.x2 - p.x1;
    const pierCount = Math.max(2, Math.min(5, Math.round(spanPx / 160) + 1));
    const supportZ = -0.92;
    const pierXs: number[] = [];
    const pierBottoms: number[] = [];
    for (let i = 0; i < pierCount; i++) {
      const frac = pierCount === 1 ? 0.5 : i / (pierCount - 1);
      const simX = p.x1 + 26 + frac * Math.max(8, spanPx - 52);
      const wx = toX(simX);
      const groundY = toY(sim.terrain.heightAt(simX) + 45);
      const colH = Math.max(0.8, deckBottomY - groundY);
      pierXs.push(wx);
      pierBottoms.push(groundY);

      if (style === 'sandstone' || style === 'celestial') {
        const col = part(PLATFORM_COLUMN_GEO, pal.support, { outline: 0.016, castShadow: true });
        col.scale.set(1, colH, 1);
        col.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(col);

        const cap = part(PLATFORM_CAP_GEO, pal.trim, { outline: 0.012, castShadow: false });
        cap.position.set(wx, deckBottomY - 0.12, supportZ);
        platGroup.add(cap);
      } else if (style === 'basalt') {
        const pier = part(PLATFORM_BASALT_PIER_GEO, pal.support, { outline: 0.018, castShadow: true });
        pier.scale.set(1, colH, 1);
        pier.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(pier);
      } else {
        // Timber trestle pilings ('wood') or alpine ski-truss towers ('ice').
        const post = part(PLATFORM_POST_GEO, pal.support, { outline: 0.014, castShadow: true });
        post.scale.set(1, colH, 1);
        post.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(post);
      }
    }

    // Alpine ski-patrol truss & glacial ice deck detailing for 'ice' elevated shelves!
    if (style === 'ice') {
      const deckTopY = cy + h * 0.5;
      const leftEdgeX = cx - w * 0.5;
      const rightEdgeX = cx + w * 0.5;

      // Crisp frosted snow-cap lip along the top and luminous cyan glacier fascia underneath
      const snowCap = part(PLATFORM_TRIM_GEO, 0xf6feff, { outline: false, castShadow: false });
      snowCap.scale.set(w * 0.99, h * 0.42, 1.02);
      snowCap.position.set(cx, deckTopY + 0.02, 0);
      const cyanUnder = part(PLATFORM_TRIM_GEO, 0x4fc0ea, { outline: false, castShadow: false });
      cyanUnder.scale.set(w * 0.96, h * 0.65, 0.94);
      cyanUnder.position.set(cx, deckBottomY - 0.04, 0);
      // Bold ski-resort safety bumper stripe along the front deck edge (red + white alpine trim)
      const bumper = part(PLATFORM_RAIL_GEO, 0xe63344, { outline: 0.01, castShadow: false });
      bumper.scale.set(w * 0.98, 1.25, 0.85);
      bumper.position.set(cx, cy + 0.02, 1.02);
      platGroup.add(snowCap, cyanUnder, bumper);
      const chevronCount = Math.max(3, Math.floor(w / 1.5));
      for (let i = 0; i < chevronCount; i++) {
        const ch = part(PLATFORM_RAIL_GEO, i % 2 === 0 ? 0xffb634 : 0xf6feff, { outline: false, castShadow: false });
        ch.scale.set(0.34, 1.32, 0.95);
        ch.position.set(leftEdgeX + ((i + 0.5) / chevronCount) * w, cy + 0.02, 1.03);
        platGroup.add(ch);
      }

      // Faceted hanging crystal icicles fringing the front & rear overhang underneath
      const icicleCount = Math.max(5, Math.round(w * 1.45));
      for (let i = 0; i < icicleCount; i++) {
        const frac = (i + 0.5) / icicleCount;
        const ix = leftEdgeX + 0.22 + frac * Math.max(0.2, w - 0.44);
        const ih = 0.48 + ((i * 29) % 7) * 0.14;
        const ic = part(PLATFORM_ICICLE_GEO, i % 3 === 0 ? 0xe8fdff : 0x7ce2ff, {
          outline: 0.008,
          emissive: 0x1e6b8a,
          castShadow: false,
        });
        ic.scale.set(0.75 + (i % 3) * 0.18, ih, 0.75);
        ic.position.set(ix, deckBottomY - ih * 0.46, i % 2 === 0 ? 0.72 : -0.68);
        ic.rotation.z = Math.PI + ((i % 3) - 1) * 0.05;
        platGroup.add(ic);
      }

      // Industrial ski-lift steel X-bracing, horizontal truss chords & snow-anchored pier footings
      for (let i = 0; i < pierXs.length; i++) {
        const wx = pierXs[i];
        const gy = pierBottoms[i];
        // Steel base collar + anchor footing pad embedded into the mountainside
        const footing = part(PLATFORM_CAP_GEO, 0x33475c, { outline: 0.014, castShadow: false });
        footing.scale.set(1.05, 1.4, 1.05);
        footing.position.set(wx, gy + 0.95, supportZ);
        // Steel girder bracket cap bolting the tower to the underside of the ice deck
        const bracket = part(PLATFORM_CAP_GEO, 0x2a3b4f, { outline: 0.012, castShadow: false });
        bracket.scale.set(0.95, 1.0, 1.45);
        bracket.position.set(wx, deckBottomY - 0.14, supportZ + 0.15);
        // Yellow/red safety wrap near top of each truss tower
        const band = part(PLATFORM_CAP_GEO, 0xffb634, { outline: false, castShadow: false });
        band.scale.set(0.34, 1.15, 0.36);
        band.position.set(wx, deckBottomY - 0.48, supportZ);
        platGroup.add(footing, bracket, band);
      }
      for (let i = 0; i < pierXs.length - 1; i++) {
        const ax = pierXs[i];
        const bx = pierXs[i + 1];
        const bayW = bx - ax;
        const bayTop = deckBottomY - 0.18;
        const bayBot = Math.max(pierBottoms[i], pierBottoms[i + 1]) + 0.95;
        const bayH = Math.min(3.4, Math.max(0.85, bayTop - bayBot));
        const diagLen = Math.hypot(bayW, bayH);
        const angle = Math.atan2(bayW, bayH);
        const midX = (ax + bx) * 0.5;
        const midY = bayTop - bayH * 0.5;
        for (const dir of [-1, 1]) {
          const brace = part(PLATFORM_BRACE_GEO, 0x385068, { outline: 0.01, castShadow: false });
          brace.scale.set(1.05, diagLen, 1.05);
          brace.position.set(midX, midY, supportZ + 0.04);
          brace.rotation.z = dir * angle;
          platGroup.add(brace);
        }
        // Horizontal truss chord halfway down the bay
        const chord = part(PLATFORM_RAIL_GEO, 0x2e4359, { outline: 0.008, castShadow: false });
        chord.scale.set(bayW, 1.05, 1.1);
        chord.position.set(midX, midY, supportZ + 0.04);
        platGroup.add(chord);
      }

      // Rear ski-patrol safety handrail + double cables (kept behind Gary's lane at z = supportZ)
      for (const ry of [0.42, 0.82]) {
        const rail = part(PLATFORM_RAIL_GEO, ry > 0.6 ? 0xffb634 : 0x3b536b, { outline: 0.008, castShadow: false });
        rail.scale.set(w * 0.96, 0.72, 0.75);
        rail.position.set(cx, deckTopY + ry, supportZ);
        platGroup.add(rail);
      }
      for (const wx of pierXs) {
        const stanchion = part(PLATFORM_BRACE_GEO, 0x2c3f54, { outline: 0.01, castShadow: false });
        stanchion.scale.set(1.25, 0.88, 1.25);
        stanchion.position.set(wx, deckTopY + 0.44, supportZ);
        platGroup.add(stanchion);
      }
      // Alpine patrol wind-pennant mast at the uphill right end of the observation deck
      const mastX = rightEdgeX - 0.36;
      const mast = part(PLATFORM_BRACE_GEO, 0x26374b, { outline: 0.01, castShadow: false });
      mast.scale.set(0.95, 2.05, 0.95);
      mast.position.set(mastX, deckTopY + 1.02, supportZ - 0.04);
      const pennant = part(PLATFORM_PENNANT_GEO, 0xe63344, { outline: 0.012, emissive: 0x3b0b10, castShadow: false });
      pennant.position.set(mastX + 0.36, deckTopY + 1.84, supportZ - 0.04);
      pennant.rotation.z = -Math.PI / 2 + 0.08;
      const mastBall = part(PLATFORM_CAP_GEO, 0xffb634, { outline: false, castShadow: false });
      mastBall.scale.set(0.24, 0.75, 0.24);
      mastBall.position.set(mastX, deckTopY + 2.06, supportZ - 0.04);
      platGroup.add(mast, pennant, mastBall);
    }

    // Add rustic timber X-bracing & rear safety handrail on 'wood' alpine trestles!
    if (style === 'wood') {
      for (let i = 0; i < pierXs.length - 1; i++) {
        const ax = pierXs[i];
        const bx = pierXs[i + 1];
        const bayW = bx - ax;
        const bayTop = deckBottomY - 0.15;
        const bayBot = Math.max(pierBottoms[i], pierBottoms[i + 1]) + 0.5;
        const bayH = Math.min(3.6, Math.max(0.9, bayTop - bayBot));
        const diagLen = Math.hypot(bayW, bayH);
        const angle = Math.atan2(bayW, bayH);
        const midX = (ax + bx) * 0.5;
        const midY = bayTop - bayH * 0.5;
        for (const dir of [-1, 1]) {
          const brace = part(PLATFORM_BRACE_GEO, pal.trim, { outline: 0.01, castShadow: false });
          brace.scale.set(1, diagLen, 1);
          brace.position.set(midX, midY, supportZ + 0.04);
          brace.rotation.z = dir * angle;
          platGroup.add(brace);
        }
      }
      const rail = part(PLATFORM_RAIL_GEO, pal.trim, { outline: 0.01, castShadow: false });
      rail.scale.set(w, 1, 1);
      rail.position.set(cx, cy + h * 0.5 + 0.68, supportZ);
      platGroup.add(rail);
      for (const wx of pierXs) {
        const stanchion = part(PLATFORM_BRACE_GEO, pal.trim, { outline: 0.01, castShadow: false });
        stanchion.scale.set(1.2, 0.72, 1.2);
        stanchion.position.set(wx, cy + h * 0.5 + 0.36, supportZ);
        platGroup.add(stanchion);
      }

      // Role-specific storytelling cues (kept in the background/edge lane so one-way collision stays honest).
      const deckTopY = cy + h * 0.5;
      const leftEdgeX = cx - w * 0.5;
      const rightEdgeX = cx + w * 0.5;
      if (p.role === 'lookout') {
        // Picnic Lookout: warm timber entry chevron post on the left takeoff side + scenic lookout awning & exit lip.
        const entryPost = part(PLATFORM_POST_GEO, pal.trim, { outline: 0.012, castShadow: false });
        entryPost.scale.set(0.85, 1.25, 0.85);
        entryPost.position.set(leftEdgeX + 0.25, deckTopY + 0.62, supportZ - 0.08);
        const arrowBoard = part(PLATFORM_RAIL_GEO, 0xf2c94c, { outline: 0.012, castShadow: false });
        arrowBoard.scale.set(0.9, 2.2, 1.1);
        arrowBoard.position.set(leftEdgeX + 0.35, deckTopY + 1.05, supportZ - 0.04);
        arrowBoard.rotation.z = 0.24;
        // Small picnic bench silhouette tucked along the rear rail of the lookout.
        const bench = part(PLATFORM_RAIL_GEO, pal.accent, { outline: 0.01, castShadow: false });
        bench.scale.set(1.6, 1.6, 2.8);
        bench.position.set(cx, deckTopY + 0.34, supportZ + 0.28);
        // Gentle angled visual exit apron hinting the dry return toward the chasm approach.
        const exitApron = part(PLATFORM_RAIL_GEO, pal.accent, { outline: 0.012, castShadow: false });
        exitApron.scale.set(1.15, 1.5, 4.5);
        exitApron.position.set(rightEdgeX + 0.45, deckTopY - 0.22, supportZ + 0.25);
        exitApron.rotation.z = -0.34;
        platGroup.add(entryPost, arrowBoard, bench, exitApron);
      } else if (p.role === 'quarry') {
        // Quarry Loading Trestle: timber hoist A-frame on the uphill end + yellow/black quarry entry marker.
        const entryBeam = part(PLATFORM_RAIL_GEO, 0xe8b93c, { outline: 0.012, castShadow: false });
        entryBeam.scale.set(0.95, 2.0, 1.2);
        entryBeam.position.set(leftEdgeX + 0.3, deckTopY + 0.92, supportZ - 0.04);
        entryBeam.rotation.z = 0.28;
        const hoistLeft = part(PLATFORM_POST_GEO, pal.trim, { outline: 0.014, castShadow: false });
        hoistLeft.scale.set(0.9, 2.1, 0.9);
        hoistLeft.position.set(rightEdgeX - 1.1, deckTopY + 1.05, supportZ - 0.05);
        const hoistRight = part(PLATFORM_POST_GEO, pal.trim, { outline: 0.014, castShadow: false });
        hoistRight.scale.set(0.9, 2.1, 0.9);
        hoistRight.position.set(rightEdgeX - 0.2, deckTopY + 1.05, supportZ - 0.05);
        const hoistCross = part(PLATFORM_RAIL_GEO, 0x7a5230, { outline: 0.014, castShadow: false });
        hoistCross.scale.set(1.5, 1.8, 1.8);
        hoistCross.position.set(rightEdgeX - 0.65, deckTopY + 2.05, supportZ - 0.05);
        platGroup.add(entryBeam, hoistLeft, hoistRight, hoistCross);
      }
    }
  }
  const bakedPlatforms = bakeStatic(platGroup, 36);
  bakedPlatforms.name = 'elevatedPlatforms';
  bakedPlatforms.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).receiveShadow = true;
  });
  group.add(bakedPlatforms);
  onDispose(() => {
    group.remove(bakedPlatforms);
    bakedPlatforms.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
  });
}

/** Billowy snow powder landing cushions (`powderZones`), speckled gravel strips (`screeZones`), boulder catch pockets, and rock-source chute scars. */
function buildPowderAndScree(sim: Sim, group: THREE.Group, onDispose: OnDispose) {
  const powders = sim.level.powderZones ?? [];
  const screes = sim.level.screeZones ?? [];
  const catches = sim.level.boulderCatches ?? [];
  const boulderZones = sim.level.boulderZones ?? [];
  if (powders.length === 0 && screes.length === 0 && catches.length === 0 && boulderZones.length === 0) return;

  const extraGroup = new THREE.Group();
  extraGroup.name = 'mountainSurfaceZones';

  // Smooth slope-aligned, tapered windswept snow cushions hugging deep powder landing zones.
  for (const z of powders) {
    const span = Math.max(40, z.x2 - z.x1);
    const count = Math.max(5, Math.round(span / 42));
    for (let i = 0; i <= count; i++) {
      const frac = i / count;
      const envelope = 0.35 + 0.65 * Math.sin(frac * Math.PI);
      const sx = z.x1 + frac * span;
      const sy = sim.terrain.heightAt(sx);
      const slope = -sim.terrain.slopeAt(sx);
      // Soft pale-blue leeward snow shadow + crisp bright-white windward pillow, aligned to slope without chunky outlines.
      const mound = part(POWDER_MOUND_GEO, i % 3 === 0 ? 0xeaf6ff : 0xf7fcff, {
        outline: false,
        emissive: 0x1b2b3d,
        castShadow: false,
      });
      const scaleX = (1.15 + ((i * 37) % 10) * 0.04) * envelope;
      const scaleY = (0.24 + ((i * 19) % 7) * 0.025) * envelope;
      mound.scale.set(scaleX, scaleY, 1.55);
      mound.position.set(toX(sx), toY(sy) - 0.05, ((i % 3) - 1) * 0.26 - 0.08);
      mound.rotation.z = slope;
      extraGroup.add(mound);
    }
  }

  // Scattered loose shale pebbles marking scree slopes.
  for (const z of screes) {
    const span = Math.max(40, z.x2 - z.x1);
    const count = Math.max(5, Math.round(span / 44));
    for (let i = 0; i <= count; i++) {
      const sx = z.x1 + (i / count) * span;
      const sy = sim.terrain.heightAt(sx);
      const pebble = part(POWDER_MOUND_GEO, i % 2 === 0 ? 0x6f6760 : 0x8b7b6a, {
        outline: 0.01,
        castShadow: false,
      });
      pebble.scale.set(0.32 + (i % 3) * 0.08, 0.18, 0.55);
      pebble.position.set(toX(sx), toY(sy) - 0.02, ((i % 5) - 2) * 0.34);
      extraGroup.add(pebble);
    }
  }

  // Loose gravel runout beds + low rear timber crib-log stops for simulated boulder catch pockets.
  for (const z of catches) {
    const span = Math.max(40, z.x2 - z.x1);
    const count = Math.max(5, Math.round(span / 26));
    for (let i = 0; i <= count; i++) {
      const sx = z.x1 + (i / count) * span;
      const sy = sim.terrain.heightAt(sx);
      const gravel = part(POWDER_MOUND_GEO, i % 2 === 0 ? 0x7e756b : 0x655e57, {
        outline: 0.01,
        castShadow: false,
      });
      gravel.scale.set(0.36 + (i % 3) * 0.1, 0.22, 0.85);
      gravel.position.set(toX(sx), toY(sy) - 0.03, ((i % 3) - 1) * 0.38 - 0.2);
      extraGroup.add(gravel);
    }
    // Rear boulder-stop / timber crib behind the lane (Sunny uses staggered stones + short end posts instead of a flat plank).
    const midX = (z.x1 + z.x2) * 0.5;
    const midY = sim.terrain.heightAt(midX);
    if (sim.level.sunny) {
      const stopGeo = new THREE.DodecahedronGeometry(0.28, 0);
      for (const [f, sc, col] of [[-0.28, 1.0, 0x706962], [0.0, 1.15, 0x5d5752], [0.29, 0.92, 0x797169]] as const) {
        const bx = midX + span * f;
        const stop = part(stopGeo, col, { outline: 0.014, castShadow: false });
        stop.scale.set(1.25 * sc, 0.72 * sc, 0.85 * sc);
        stop.position.set(toX(bx), toY(sim.terrain.heightAt(bx)) + 0.08, -0.96);
        stop.rotation.set(0.18, f * 4.2, -0.1);
        extraGroup.add(stop);
      }
      stopGeo.dispose();
    } else {
      const bumper = part(PLATFORM_RAIL_GEO, 0x6b4528, { outline: 0.012, castShadow: false });
      bumper.scale.set(toLen(span * 0.82), 2.4, 2.2);
      bumper.position.set(toX(midX), toY(midY) + 0.16, -0.98);
      extraGroup.add(bumper);
    }
  }

  // Distinct rocky chute scars tucked behind each boulder zone spawn point so players read where rocks originate.
  // Skip redundant crags on Sunny Foothills where the sculptural teetering quarry stack already occupies the spawn lip.
  const cragGeo = sim.level.sunny ? new THREE.DodecahedronGeometry(0.58, 0) : null;
  for (let zi = 0; zi < boulderZones.length; zi++) {
    const bz = boulderZones[zi];
    if (sim.level.sunny && Math.abs(bz.spawn.x - 4235) < 80) continue;
    const sx = bz.spawn.x;
    const sy = sim.terrain.heightAt(sx);
    const wx = toX(sx);
    const wy = toY(sy);
    for (let k = 0; k < 3; k++) {
      const crag = part(cragGeo ?? POWDER_MOUND_GEO, k === 1 ? 0x6c6560 : 0x55504c, {
        outline: 0.014,
        castShadow: false,
      });
      if (cragGeo) {
        crag.scale.set(1.0 + k * 0.18, 0.92 + (k === 1 ? 0.65 : 0.12), 0.95);
        crag.position.set(wx + (k - 1) * 0.68, wy + 0.18, -1.25 - k * 0.18);
        crag.rotation.set(k * 0.35, k * 1.4, (k - 1) * 0.22);
      } else {
        crag.scale.set(1.05 + k * 0.25, 0.85 + (k === 1 ? 0.55 : 0.15), 0.9);
        crag.position.set(wx + (k - 1) * 0.65, wy - 0.05, -1.25 - k * 0.18);
      }
      extraGroup.add(crag);
    }
    const apron = part(POWDER_MOUND_GEO, 0x867a6d, { outline: 0.01, castShadow: false });
    apron.scale.set(1.5, 0.2, 0.75);
    apron.position.set(wx - 0.45, wy - 0.04, -0.82);
    extraGroup.add(apron);
  }
  cragGeo?.dispose();

  const bakedZones = bakeStatic(extraGroup, 36);
  bakedZones.name = 'mountainSurfaceZones';
  group.add(bakedZones);
  onDispose(() => {
    group.remove(bakedZones);
    bakedZones.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
  });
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
  const ponds = [...sim.level.ponds, ...(sim.level.lavaPits ?? []), ...(sim.level.quicksands ?? [])];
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
  if (sim.level.platforms && sim.level.platforms.length > 0) {
    buildPlatforms(sim, sim.level.platforms, group, onDispose);
  }
  buildPowderAndScree(sim, group, onDispose);

  const cliffStyle = getTheme(sim.level.visualTheme).terrain.cliffStyle;
  // Keep chasms out of cliffExclusions so cliffPrint paints seamless strata below the pit floor (vertical walls are skipped automatically).
  const cliffExclusions = [
    ...sim.level.ponds.map((p) => ({ x1: p.x1, x2: p.x2 })),
    ...(sim.level.lavaPits ?? []).map((p) => ({ x1: p.x1, x2: p.x2 })),
    ...(sim.level.quicksands ?? []).map((p) => ({ x1: p.x1, x2: p.x2 })),
  ];
  const cliff = cliffPrint(pts, cliffExclusions, seededRng(671), biomes, cliffStyle);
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
