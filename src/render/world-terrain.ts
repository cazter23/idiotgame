import { Studio } from './audacity/studio';
import { buildDecks, buildCloudCity } from './audacity/campus';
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
import { resolveTheme } from './themes';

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
  const themeProfile = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides);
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
        // Soften vertical cliff rims around volcanic lava basins so caldera cuts blend organically into rock.
        const lavaPits = sim.level.lavaPits ?? [];
        for (const lp of lavaPits) {
          if (sx >= lp.x1 - 56 && sx <= lp.x2 + 56 && sy > lp.surfaceY - 36 && sy <= lp.bottomY + 120) {
            const nearEdge = Math.min(ramp(sx, lp.x1 - 56, lp.x1 + 14), 1 - ramp(sx, lp.x2 - 14, lp.x2 + 56));
            const vFade = 1 - ramp(sy, lp.bottomY + 18, lp.bottomY + 120);
            c.lerp(chasmFloorB, nearEdge * vFade * 0.48);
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
  const pal = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).terrain;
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
const PLATFORM_BAMBOO_POST_GEO = new THREE.CylinderGeometry(0.11, 0.135, 1, 7);
const PLATFORM_BAMBOO_RING_GEO = new THREE.TorusGeometry(0.145, 0.036, 5, 10);
const PLATFORM_BOULDER_FOOT_GEO = new THREE.DodecahedronGeometry(0.42, 0);
const PLATFORM_THATCH_GEO = new THREE.BoxGeometry(1, 0.14, 1.38);
const PLATFORM_UMBRELLA_GEO = new THREE.ConeGeometry(1.05, 0.42, 7);
const PLATFORM_ICICLE_GEO = new THREE.ConeGeometry(0.16, 1, 4);
const PLATFORM_PENNANT_GEO = new THREE.ConeGeometry(0.26, 0.76, 3);
const POWDER_MOUND_GEO = new THREE.SphereGeometry(0.65, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);

const PLATFORM_PALETTE: Record<PlatformStyle, { deck: number; trim: number; accent: number; support: number }> = {
  sandstone: { deck: 0xdca568, trim: 0xa66b3a, accent: 0xefc050, support: 0xc98b52 },
  wood: { deck: 0x91613a, trim: 0x5c3b20, accent: 0xc29258, support: 0x6b4528 },
  ice: { deck: 0xbcecff, trim: 0x86d0f0, accent: 0xf0fbff, support: 0x455a70 },
  basalt: { deck: 0x4b424d, trim: 0x2d2730, accent: 0xe6722b, support: 0x3b333d },
  celestial: { deck: 0xfaf7ef, trim: 0xe8be4a, accent: 0xffe47a, support: 0xe8e3d5 },
  bamboo: { deck: 0xd9be84, trim: 0x8f6b36, accent: 0x38d8c8, support: 0xc4a462 },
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

      if (style === 'celestial') {
        // Ornate celestial Art-Deco column: ivory shaft, stepped navy/brass floor plinth, and gilded corbel capital.
        const floorY = toY(sim.terrain.heightAt(simX));
        const col = part(PLATFORM_COLUMN_GEO, 0xfff4db, { outline: 0.016, castShadow: true });
        col.scale.set(1.04, colH, 1.04);
        col.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(col);

        const capTop = part(PLATFORM_CAP_GEO, 0x263454, { outline: 0.014, castShadow: false });
        capTop.scale.set(1.32, 1.05, 1.25);
        capTop.position.set(wx, deckBottomY - 0.12, supportZ);
        const capBrass = part(PLATFORM_CAP_GEO, 0xe9a854, { outline: 0.012, castShadow: false });
        capBrass.scale.set(1.18, 0.72, 1.15);
        capBrass.position.set(wx, deckBottomY - 0.34, supportZ);
        const plinthBase = part(PLATFORM_CAP_GEO, 0x263454, { outline: 0.014, castShadow: false });
        plinthBase.scale.set(1.38, 1.35, 1.28);
        plinthBase.position.set(wx, floorY + 0.16, supportZ);
        const plinthTrim = part(PLATFORM_CAP_GEO, 0xce9048, { outline: 0.012, castShadow: false });
        plinthTrim.scale.set(1.22, 0.65, 1.18);
        plinthTrim.position.set(wx, floorY + 0.38, supportZ);
        platGroup.add(capTop, capBrass, plinthBase, plinthTrim);
      } else if (style === 'sandstone') {
        const col = part(PLATFORM_COLUMN_GEO, pal.support, { outline: 0.016, castShadow: true });
        col.scale.set(1, colH, 1);
        col.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(col);

        const cap = part(PLATFORM_CAP_GEO, pal.trim, { outline: 0.012, castShadow: false });
        cap.position.set(wx, deckBottomY - 0.12, supportZ);
        platGroup.add(cap);
      } else if (style === 'basalt') {
        // Sculpted volcanic viaduct pier: bundled organ-pipe basalt ribs, ember seam, stepped plinth & corbel capital.
        const hostPit = (sim.level.lavaPits ?? []).find((lp) => simX >= lp.x1 - 24 && simX <= lp.x2 + 24);
        const footY = hostPit ? toY(hostPit.surfaceY) : groundY + 1.05;

        const pier = part(PLATFORM_BASALT_PIER_GEO, 0x312a38, { outline: 0.018, castShadow: true });
        pier.scale.set(1.02, colH, 1.02);
        pier.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(pier);

        // Flanking staggered hexagonal organ-pipe basalt ribs giving authentic columnar rock silhouettes
        const ribLH = Math.max(0.7, colH * 0.66);
        const ribL = part(PLATFORM_BASALT_PIER_GEO, 0x443b4c, { outline: 0.014, castShadow: false });
        ribL.scale.set(0.62, ribLH, 0.62);
        ribL.position.set(wx - 0.42, groundY + ribLH * 0.5, supportZ + 0.14);
        ribL.rotation.y = 0.52;
        const ribRH = Math.max(0.6, colH * 0.52);
        const ribR = part(PLATFORM_BASALT_PIER_GEO, 0x26202d, { outline: 0.014, castShadow: false });
        ribR.scale.set(0.56, ribRH, 0.56);
        ribR.position.set(wx + 0.44, groundY + ribRH * 0.5, supportZ - 0.12);
        ribR.rotation.y = -0.4;
        platGroup.add(ribL, ribR);

        // Recessed vertical glowing magma vein carved along the front face of the column
        const seamH = Math.max(0.55, (deckBottomY - footY) * 0.68);
        const seam = part(PLATFORM_BRACE_GEO, 0xff6e24, {
          outline: false,
          emissive: 0xc83a0a,
          castShadow: false,
        });
        seam.scale.set(0.85, seamH, 0.55);
        seam.position.set(wx, footY + (deckBottomY - footY) * 0.5, supportZ + 0.42);
        platGroup.add(seam);

        // Two-tier stepped cantilevered stone corbel capital gripping the terrace underside
        const capTop = part(PLATFORM_CAP_GEO, 0x26202c, { outline: 0.014, castShadow: false });
        capTop.scale.set(1.36, 1.18, 1.28);
        capTop.position.set(wx, deckBottomY - 0.14, supportZ + 0.08);
        const capMid = part(PLATFORM_CAP_GEO, 0x3b3342, { outline: 0.012, castShadow: false });
        capMid.scale.set(1.12, 0.92, 1.1);
        capMid.position.set(wx, deckBottomY - 0.38, supportZ + 0.04);
        platGroup.add(capTop, capMid);

        // Stepped basalt plinth & jagged volcanic collar rocks visibly gripping the lava/trench waterline
        const plinth = part(PLATFORM_CAP_GEO, 0x241e2a, { outline: 0.014, castShadow: false });
        plinth.scale.set(1.42, 1.65, 1.32);
        plinth.position.set(wx, footY + 0.18, supportZ);
        platGroup.add(plinth);
        for (const [bx, bz, sc, rot] of [
          [-0.48, 0.24, 0.95, 0.5],
          [0.46, -0.18, 0.85, 1.8],
        ] as const) {
          const collar = part(PLATFORM_BOULDER_FOOT_GEO, 0x3a323f, {
            outline: 0.014,
            emissive: 0x381206,
            castShadow: false,
          });
          collar.scale.set(sc * 1.18, sc * 0.78, sc);
          collar.position.set(wx + bx, footY + 0.06, supportZ + bz);
          collar.rotation.set(0.15, rot + i, 0.1);
          platGroup.add(collar);
        }
      } else if (style === 'bamboo') {
        // Segmented bamboo stilt culms anchored into jagged basalt pier boulders (never bare sticks in lava!).
        const post = part(PLATFORM_BAMBOO_POST_GEO, pal.support, { outline: 0.014, castShadow: true });
        post.scale.set(1, colH, 1);
        post.position.set(wx, deckBottomY - colH * 0.5, supportZ);
        platGroup.add(post);
        const joints = Math.max(1, Math.min(4, Math.floor(colH / 1.45)));
        for (let j = 1; j <= joints; j++) {
          const ring = part(PLATFORM_BAMBOO_RING_GEO, 0x6b4a24, { outline: false, castShadow: false });
          ring.rotation.x = Math.PI / 2;
          ring.position.set(wx, deckBottomY - (j / (joints + 1)) * colH, supportZ);
          platGroup.add(ring);
        }
        const foot = part(PLATFORM_BOULDER_FOOT_GEO, 0x3a323d, {
          outline: 0.015,
          emissive: 0x301006,
          castShadow: false,
        });
        foot.scale.set(1.32, 0.95, 1.15);
        foot.position.set(wx, groundY + 1.05, supportZ);
        foot.rotation.set(0.15, i * 1.3, 0.1);
        platGroup.add(foot);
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

      // Organic multi-scale icicle clusters & frozen overhang fillets (replaces uniform comb teeth)
      const clusterCount = Math.max(3, Math.round(w * 0.72));
      for (let i = 0; i < clusterCount; i++) {
        const frac = (i + 0.5) / clusterCount;
        const cxIc = leftEdgeX + 0.34 + frac * Math.max(0.4, w - 0.68) + (((i * 19) % 5) - 2) * 0.08;
        const mainH = 0.58 + ((i * 29) % 7) * 0.14;
        const zSide = i % 2 === 0 ? 0.78 : -0.7;
        // Ice-shelf fillet anchoring the cluster to the beam underside
        const fillet = part(POWDER_MOUND_GEO, 0xc9f3ff, { outline: false, emissive: 0x1c5c7a, castShadow: false });
        fillet.scale.set(0.56, 0.22, 0.34);
        fillet.rotation.x = Math.PI;
        fillet.position.set(cxIc, deckBottomY - 0.02, zSide);
        platGroup.add(fillet);
        // Primary icicle + 1–2 shorter irregular side shards per cluster
        for (const [dx, hMul, wMul, tilt, col] of [
          [0, 1.0, 0.92, ((i % 3) - 1) * 0.04, 0xe8fdff],
          [-0.18, 0.58, 0.62, 0.08, 0x8ce8ff],
          [0.17, 0.44 + (i % 2) * 0.2, 0.56, -0.07, 0xbef5ff],
        ] as const) {
          const ih = mainH * hMul;
          const ic = part(PLATFORM_ICICLE_GEO, col, {
            outline: 0.008,
            emissive: 0x1e6b8a,
            castShadow: false,
          });
          ic.scale.set(wMul, ih, wMul * 0.9);
          ic.position.set(cxIc + dx, deckBottomY - ih * 0.46, zSide + dx * 0.25);
          ic.rotation.z = Math.PI + tilt;
          platGroup.add(ic);
        }
      }

      // Industrial ski-lift steel X-bracing, horizontal truss chords & snow-anchored pier footings
      for (let i = 0; i < pierXs.length; i++) {
        const wx = pierXs[i];
        const gy = pierBottoms[i];
        // Steel base collar + anchor footing pad embedded into the mountainside + snow-drift mound
        const footing = part(PLATFORM_CAP_GEO, 0x33475c, { outline: 0.014, castShadow: false });
        footing.scale.set(1.05, 1.4, 1.05);
        footing.position.set(wx, gy + 0.95, supportZ);
        const snowCollar = part(POWDER_MOUND_GEO, 0xeff7ff, {
          outline: 0.012,
          emissive: 0x1b2838,
          castShadow: false,
        });
        snowCollar.scale.set(1.42, 0.62, 1.25);
        snowCollar.position.set(wx, gy + 0.72, supportZ);
        // Steel girder bracket cap bolting the tower to the underside of the ice deck
        const bracket = part(PLATFORM_CAP_GEO, 0x2a3b4f, { outline: 0.012, castShadow: false });
        bracket.scale.set(0.95, 1.0, 1.45);
        bracket.position.set(wx, deckBottomY - 0.14, supportZ + 0.15);
        // Yellow/red safety wrap near top of each truss tower
        const band = part(PLATFORM_CAP_GEO, 0xffb634, { outline: false, castShadow: false });
        band.scale.set(0.34, 1.15, 0.36);
        band.position.set(wx, deckBottomY - 0.48, supportZ);
        platGroup.add(footing, snowCollar, bracket, band);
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

    // Volcanic Jungle Bamboo Canopy Decks & Sun-Deck Spa Gazebo detailing!
    if (style === 'bamboo') {
      const deckTopY = cy + h * 0.5;
      const leftEdgeX = cx - w * 0.5;
      const rightEdgeX = cx + w * 0.5;

      // Cross-lashed bamboo front fascia pole + rope lash bindings
      const fascia = part(PLATFORM_RAIL_GEO, 0xf0dfa8, { outline: 0.01, castShadow: false });
      fascia.scale.set(w * 0.99, 1.35, 1.1);
      fascia.position.set(cx, cy + 0.02, 0.98);
      platGroup.add(fascia);
      const bindCount = Math.max(3, Math.floor(w / 1.8));
      for (let i = 0; i < bindCount; i++) {
        const bx = leftEdgeX + ((i + 0.5) / bindCount) * w;
        const lash = part(PLATFORM_BRACE_GEO, 0x6b4a24, { outline: false, castShadow: false });
        lash.scale.set(1.25, h * 1.15, 14.5);
        lash.position.set(bx, cy, 0);
        platGroup.add(lash);
      }
      // Diagonal bamboo X-bracing between piers
      for (let i = 0; i < pierXs.length - 1; i++) {
        const ax = pierXs[i];
        const bx = pierXs[i + 1];
        const bayW = bx - ax;
        const bayTop = deckBottomY - 0.14;
        const bayBot = Math.max(pierBottoms[i], pierBottoms[i + 1]) + 0.85;
        const bayH = Math.min(3.5, Math.max(0.85, bayTop - bayBot));
        const diagLen = Math.hypot(bayW, bayH);
        const angle = Math.atan2(bayW, bayH);
        const midX = (ax + bx) * 0.5;
        const midY = bayTop - bayH * 0.5;
        for (const dir of [-1, 1]) {
          const brace = part(PLATFORM_BAMBOO_POST_GEO, pal.trim, { outline: 0.008, castShadow: false });
          brace.scale.set(0.68, diagLen, 0.68);
          brace.position.set(midX, midY, supportZ + 0.04);
          brace.rotation.z = dir * angle;
          platGroup.add(brace);
        }
      }
      // Rear bamboo safety handrail with turquoise spa rope trim
      const rail = part(PLATFORM_RAIL_GEO, 0xf2e3be, { outline: 0.01, castShadow: false });
      rail.scale.set(w * 0.98, 1.05, 1.05);
      rail.position.set(cx, deckTopY + 0.72, supportZ);
      const midRail = part(PLATFORM_RAIL_GEO, pal.accent, { outline: false, castShadow: false });
      midRail.scale.set(w * 0.96, 0.52, 0.72);
      midRail.position.set(cx, deckTopY + 0.38, supportZ);
      platGroup.add(rail, midRail);
      for (const wx of pierXs) {
        const stanchion = part(PLATFORM_BAMBOO_POST_GEO, pal.support, { outline: 0.01, castShadow: false });
        stanchion.scale.set(0.85, 0.84, 0.85);
        stanchion.position.set(wx, deckTopY + 0.42, supportZ);
        platGroup.add(stanchion);
      }

      if (p.role === 'gazebo') {
        // Sun-Deck Spa Gazebo: pitched palm-thatch pavilion roof, turquoise/coral valance, lanterns & beach umbrella (rear lane).
        const roofH = 2.65;
        const pavPosts = [leftEdgeX + 0.8, cx, rightEdgeX - 0.8];
        for (const px of pavPosts) {
          const col = part(PLATFORM_BAMBOO_POST_GEO, 0xd9be84, { outline: 0.012, castShadow: false });
          col.scale.set(1.05, roofH, 1.05);
          col.position.set(px, deckTopY + roofH * 0.5, supportZ - 0.06);
          platGroup.add(col);
        }
        const roofL = part(PLATFORM_THATCH_GEO, 0xd4a448, { outline: false, castShadow: false });
        roofL.scale.set(w * 0.54, 1.85, 1.12);
        roofL.position.set(cx - w * 0.24, deckTopY + roofH + 0.32, supportZ - 0.05);
        roofL.rotation.z = 0.14;
        const roofR = part(PLATFORM_THATCH_GEO, 0xc4943c, { outline: false, castShadow: false });
        roofR.scale.set(w * 0.54, 1.85, 1.12);
        roofR.position.set(cx + w * 0.24, deckTopY + roofH + 0.32, supportZ - 0.05);
        roofR.rotation.z = -0.14;
        const ridgeCap = part(PLATFORM_RAIL_GEO, 0x34a85a, { outline: false, castShadow: false });
        ridgeCap.scale.set(w * 0.28, 2.1, 3.8);
        ridgeCap.position.set(cx, deckTopY + roofH + 0.66, supportZ - 0.05);
        const valance = part(PLATFORM_RAIL_GEO, 0x38d8c8, { outline: false, castShadow: false });
        valance.scale.set(w * 0.96, 2.1, 1.5);
        valance.position.set(cx, deckTopY + roofH - 0.06, supportZ + 0.14);
        platGroup.add(roofL, roofR, ridgeCap, valance);
        // Twin warm spa lanterns hanging under eaves + coral beach umbrella on the sun-deck
        for (const lx of [leftEdgeX + 1.5, rightEdgeX - 1.5]) {
          const globe = part(PLATFORM_BOULDER_FOOT_GEO, 0xffe07a, {
            outline: 0.008,
            emissive: 0xffa624,
            castShadow: false,
          });
          globe.scale.set(0.45, 0.52, 0.45);
          globe.position.set(lx, deckTopY + roofH - 0.52, supportZ + 0.2);
          platGroup.add(globe);
        }
        const uPole = part(PLATFORM_BAMBOO_POST_GEO, 0x8f6b36, { outline: 0.008, castShadow: false });
        uPole.scale.set(0.42, 1.75, 0.42);
        uPole.position.set(cx + 1.4, deckTopY + 0.88, supportZ + 0.22);
        uPole.rotation.z = -0.14;
        const uTop = part(PLATFORM_UMBRELLA_GEO, 0xf05d4e, { outline: 0.012, castShadow: false });
        uTop.position.set(cx + 1.52, deckTopY + 1.78, supportZ + 0.22);
        uTop.rotation.z = -0.14;
        platGroup.add(uPole, uTop);
      }
    }

      // Carved volcanic aqueduct arch bracing, flagstone masonry fascia & rear brazier parapet on 'basalt' terraces!
    if (style === 'celestial') {
      const deckTopY = cy + h * 0.5;
      // Art-Deco navy frieze band & gilded lower molding matching the floating marble campus decks.
      const navyBand = part(PLATFORM_RAIL_GEO, 0x263454, { outline: 0.01, castShadow: false });
      navyBand.scale.set(w * 0.99, 2.25, 1.05);
      navyBand.position.set(cx, cy - 0.02, 0.96);
      const goldLip = part(PLATFORM_RAIL_GEO, 0xffcc63, { outline: false, castShadow: false });
      goldLip.scale.set(w * 1.0, 0.62, 1.15);
      goldLip.position.set(cx, deckTopY - 0.02, 0.99);
      const rearRail = part(PLATFORM_RAIL_GEO, 0xce9048, { outline: 0.01, castShadow: false });
      rearRail.scale.set(w * 0.96, 0.85, 0.95);
      rearRail.position.set(cx, deckTopY + 0.62, supportZ);
      platGroup.add(navyBand, goldLip, rearRail);
      for (const wx of pierXs) {
        const post = part(PLATFORM_BRACE_GEO, 0x263454, { outline: 0.01, castShadow: false });
        post.scale.set(1.25, 0.66, 1.25);
        post.position.set(wx, deckTopY + 0.32, supportZ);
        const finial = part(PLATFORM_CAP_GEO, 0xffe69e, { outline: 0.008, castShadow: false });
        finial.scale.set(0.32, 0.72, 0.32);
        finial.position.set(wx, deckTopY + 0.7, supportZ);
        platGroup.add(post, finial);
      }
    }

    if (style === 'basalt') {
      const deckTopY = cy + h * 0.5;
      const leftEdgeX = cx - w * 0.5;
      const rightEdgeX = cx + w * 0.5;

      // Subtle glowing volcanic ember mortar seam along the underside lip
      const emberTrim = part(PLATFORM_RAIL_GEO, 0xff6e24, {
        outline: false,
        emissive: 0xd9460c,
        castShadow: false,
      });
      emberTrim.scale.set(w * 0.96, 0.52, 1.15);
      emberTrim.position.set(cx, deckBottomY + 0.05, 0.92);
      platGroup.add(emberTrim);

      // Alternating beveled basalt flagstone blocks along the front edge (replaces flat chocolate bar)
      const blockCount = Math.max(4, Math.round(w / 1.45));
      const blockW = (w * 0.96) / blockCount;
      for (let i = 0; i < blockCount; i++) {
        const bx = leftEdgeX + w * 0.02 + (i + 0.5) * blockW;
        const stone = part(PLATFORM_RAIL_GEO, i % 2 === 0 ? 0x4a4152 : 0x373040, {
          outline: false,
          castShadow: false,
        });
        stone.scale.set(blockW * 0.88, h * 5.2, 2.2);
        stone.position.set(bx, cy + 0.02, 0.96);
        platGroup.add(stone);
      }

      // Carved arched volcanic buttress struts & glowing magma keystone spanning each pier bay
      for (let i = 0; i < pierXs.length - 1; i++) {
        const ax = pierXs[i];
        const bx = pierXs[i + 1];
        const bayW = bx - ax;
        const midX = (ax + bx) * 0.5;
        const dropH = Math.min(1.38, Math.max(0.75, bayW * 0.25));
        const strutLen = Math.hypot(bayW * 0.46, dropH);
        const strutAng = Math.atan2(bayW * 0.46, dropH);
        for (const side of [-1, 1]) {
          const strut = part(PLATFORM_BRACE_GEO, 0x2c2533, { outline: 0.012, castShadow: false });
          strut.scale.set(2.35, strutLen, 2.4);
          strut.position.set(midX + side * bayW * 0.24, deckBottomY - dropH * 0.52, supportZ - 0.06);
          strut.rotation.z = side * strutAng;
          platGroup.add(strut);
        }
        // Central carved basalt keystone block + glowing ember medallion under the span arch
        const keystone = part(PLATFORM_CAP_GEO, 0x3e3547, { outline: 0.012, castShadow: false });
        keystone.scale.set(0.76, 1.55, 0.85);
        keystone.position.set(midX, deckBottomY - 0.22, supportZ + 0.14);
        const emberCore = part(PLATFORM_CAP_GEO, 0xff7a24, {
          outline: false,
          emissive: 0xd9460c,
          castShadow: false,
        });
        emberCore.scale.set(0.36, 0.88, 0.96);
        emberCore.position.set(midX, deckBottomY - 0.22, supportZ + 0.2);
        platGroup.add(keystone, emberCore);
      }

      // Low carved obsidian temple parapet rail & corner glowing braziers in the rear lane (z = supportZ)
      const parapetRail = part(PLATFORM_RAIL_GEO, 0x3c3444, { outline: false, castShadow: false });
      parapetRail.scale.set(w * 0.95, 2.2, 2.2);
      parapetRail.position.set(cx, deckTopY + 0.34, supportZ);
      platGroup.add(parapetRail);
      for (const wx of pierXs) {
        const merlon = part(PLATFORM_CAP_GEO, 0x2c2533, { outline: 0.012, castShadow: false });
        merlon.scale.set(0.56, 2.6, 0.58);
        merlon.position.set(wx, deckTopY + 0.32, supportZ);
        platGroup.add(merlon);
      }
      for (const bx of [leftEdgeX + 0.65, rightEdgeX - 0.65]) {
        const bowl = part(PLATFORM_CAP_GEO, 0x26202d, { outline: 0.012, castShadow: false });
        bowl.scale.set(0.62, 1.5, 0.62);
        bowl.position.set(bx, deckTopY + 0.72, supportZ);
        const ember = part(PLATFORM_BOULDER_FOOT_GEO, 0xff942e, {
          outline: false,
          emissive: 0xe64e10,
          castShadow: false,
        });
        ember.scale.set(0.46, 0.52, 0.46);
        ember.position.set(bx, deckTopY + 1.02, supportZ);
        platGroup.add(bowl, ember);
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
  cliff: ReturnType<typeof cliffPrint> | null;
  meadowMesh: THREE.Mesh | null;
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
  if (sim.level.audacity) {
    const studio = new Studio(group, onDispose);
    buildCloudCity(studio);
    buildDecks(studio, pts);
    buildPlatforms(sim, sim.level.platforms ?? [], group, onDispose);
    return { cliff: null, meadowMesh: null };
  }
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

  const cliffStyle = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).terrain.cliffStyle;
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
