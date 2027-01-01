import { resort } from '../../sim/levels/resort';
import * as THREE from 'three';
import { bakeStatic } from '../bake';
import { type BiomeMap, type BiomePalette } from '../biomes';
import { fromX, toX } from '../coords';
import { toonRamp } from '../materials';
import type { ThemeProfile } from '../themes';

export type MidgroundTheme = ThemeProfile['midground'];

export type QualityLevel = 'low' | 'medium' | 'high';

export interface FogMaterialEntry {
  mat: THREE.MeshToonMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  pull: number;
}

export class MidgroundMatFactory {
  readonly fogMaterials: FogMaterialEntry[] = [];
  private readonly cache = new Map<string, THREE.MeshToonMaterial>();

  constructor(private readonly disposables: (() => void)[]) {}

  /** Create or reuse a per-mountain midground material that dynamically fog-washes toward atmosphere fog (never mutates shared foreground toon cache). */
  mgMat(hex: number, opts?: { emissive?: number; pull?: number }): THREE.MeshToonMaterial {
    const emissive = opts?.emissive ?? 0x000000;
    const pull = opts?.pull ?? 1.08;
    const key = `${hex}:${emissive}:${pull}`;
    let mat = this.cache.get(key);
    if (!mat) {
      mat = new THREE.MeshToonMaterial({
        color: hex,
        gradientMap: toonRamp,
        ...(emissive !== 0 ? { emissive } : {}),
      });
      this.cache.set(key, mat);
      this.fogMaterials.push({
        mat,
        baseColor: new THREE.Color(hex),
        baseEmissive: new THREE.Color(emissive),
        pull,
      });
      this.disposables.push(() => mat!.dispose());
    }
    return mat;
  }

  mgMesh(geo: THREE.BufferGeometry, hex: number, opts?: { emissive?: number; pull?: number }): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.mgMat(hex, opts));
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }

  clear(): void {
    this.fogMaterials.length = 0;
    this.cache.clear();
  }
}

export function addBakedToGroup(
  group: THREE.Group,
  disposables: (() => void)[],
  root: THREE.Object3D,
  chunkWidth: number,
) {
  const baked = bakeStatic(root, chunkWidth);
  group.add(baked);
  disposables.push(() => {
    baked.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
  });
  return baked;
}

export interface DecorGeos {
  coneBot: THREE.ConeGeometry;
  coneMid: THREE.ConeGeometry;
  coneTop: THREE.ConeGeometry;
  trunkGeo: THREE.CylinderGeometry;
  palmTrunkGeo: THREE.CylinderGeometry;
  palmLeafGeo: THREE.SphereGeometry;
  cragGeo: THREE.ConeGeometry;
  butteGeo: THREE.CylinderGeometry;
  hexSpireGeo: THREE.CylinderGeometry;
  cabanaBodyGeo: THREE.BoxGeometry;
  cabanaRoofGeo: THREE.ConeGeometry;
  emberDotGeo: THREE.OctahedronGeometry;
  graniteSlabGeo: THREE.CylinderGeometry;
  mapleCanopyGeo: THREE.DodecahedronGeometry;
  iceFinGeo: THREE.ConeGeometry;
}

export function createDecorGeos(): DecorGeos {
  return {
    coneBot: new THREE.ConeGeometry(0.62, 1.25, 6),
    coneMid: new THREE.ConeGeometry(0.48, 1.1, 6),
    coneTop: new THREE.ConeGeometry(0.32, 0.92, 6),
    trunkGeo: new THREE.CylinderGeometry(0.08, 0.12, 0.5, 5),
    palmTrunkGeo: new THREE.CylinderGeometry(0.06, 0.1, 1.5, 5),
    palmLeafGeo: new THREE.SphereGeometry(0.42, 6, 5),
    cragGeo: new THREE.ConeGeometry(0.85, 2.2, 4),
    butteGeo: new THREE.CylinderGeometry(0.45, 0.88, 2.1, 6),
    hexSpireGeo: new THREE.CylinderGeometry(0.32, 0.44, 2.3, 6),
    cabanaBodyGeo: new THREE.BoxGeometry(1.35, 0.72, 0.92),
    cabanaRoofGeo: new THREE.ConeGeometry(1.12, 0.62, 4),
    emberDotGeo: new THREE.OctahedronGeometry(0.28, 0),
    graniteSlabGeo: new THREE.CylinderGeometry(0.42, 0.98, 2.0, 6),
    mapleCanopyGeo: new THREE.DodecahedronGeometry(0.68, 0),
    iceFinGeo: new THREE.ConeGeometry(0.46, 2.35, 4),
  };
}

export function disposeDecorGeos(geos: DecorGeos): void {
  geos.coneBot.dispose();
  geos.coneMid.dispose();
  geos.coneTop.dispose();
  geos.trunkGeo.dispose();
  geos.palmTrunkGeo.dispose();
  geos.palmLeafGeo.dispose();
  geos.cragGeo.dispose();
  geos.butteGeo.dispose();
  geos.hexSpireGeo.dispose();
  geos.cabanaBodyGeo.dispose();
  geos.cabanaRoofGeo.dispose();
  geos.emberDotGeo.dispose();
  geos.graniteSlabGeo.dispose();
  geos.mapleCanopyGeo.dispose();
  geos.iceFinGeo.dispose();
}

export interface DecorMats {
  meadowPineMat: THREE.MeshToonMaterial;
  alpinePineMat: THREE.MeshToonMaterial;
  trunkMat: THREE.MeshToonMaterial;
  alpineCragMat: THREE.MeshToonMaterial;
  ridgeCragMat: THREE.MeshToonMaterial;
  basaltDarkMat: THREE.MeshToonMaterial;
  basaltMidMat: THREE.MeshToonMaterial;
  thatchMat: THREE.MeshToonMaterial;
  cabanaGlowMat: THREE.MeshToonMaterial;
  autumnMapleMats: THREE.MeshToonMaterial[];
  redwoodMat: THREE.MeshToonMaterial;
  timberWallMat: THREE.MeshToonMaterial;
  timberRoofMat: THREE.MeshToonMaterial;
  warmWinMat: THREE.MeshToonMaterial;
  graniteMat: THREE.MeshToonMaterial;
  graniteDarkMat: THREE.MeshToonMaterial;
  snowCapMat: THREE.MeshToonMaterial;
  glacierIceMat: THREE.MeshToonMaterial;
  glacierIceDeepMat: THREE.MeshToonMaterial;
  chaletWallMat: THREE.MeshToonMaterial;
  skiPoleRedMat: THREE.MeshToonMaterial;
}

export function createDecorMats(factory: MidgroundMatFactory, mg: MidgroundTheme): DecorMats {
  return {
    meadowPineMat: factory.mgMat(mg.meadowPineColor),
    alpinePineMat: factory.mgMat(mg.alpinePineColor),
    trunkMat: factory.mgMat(0x56463b),
    alpineCragMat: factory.mgMat(mg.alpineCragColor),
    ridgeCragMat: factory.mgMat(mg.ridgeCragColor),
    basaltDarkMat: factory.mgMat(0x3a2e3e),
    basaltMidMat: factory.mgMat(0x4c3f52),
    thatchMat: factory.mgMat(0xb8863c),
    cabanaGlowMat: factory.mgMat(0xffa83c, { emissive: 0xff6a18, pull: 0.92 }),
    autumnMapleMats: [
      factory.mgMat(0xb85838),
      factory.mgMat(0xc9823c),
      factory.mgMat(0x96403c),
      factory.mgMat(0xc26e3a),
    ],
    redwoodMat: factory.mgMat(0x3b536e),
    timberWallMat: factory.mgMat(0x6e5042),
    timberRoofMat: factory.mgMat(0x824442),
    warmWinMat: factory.mgMat(0xffd76e, { emissive: 0xffa82c, pull: 0.9 }),
    graniteMat: factory.mgMat(0x656a82),
    graniteDarkMat: factory.mgMat(0x4f546e),
    snowCapMat: factory.mgMat(0xdceef8),
    glacierIceMat: factory.mgMat(0x7ccce6),
    glacierIceDeepMat: factory.mgMat(0x498cb0),
    chaletWallMat: factory.mgMat(0x5e4d4e),
    skiPoleRedMat: factory.mgMat(0xc45858),
  };
}

export function buildRidgeBand(
  biomes: BiomeMap,
  rawTerrainAt: (sx: number) => number,
  opts: {
    startX: number;
    endX: number;
    stepX: number;
    z: number;
    depth: number;
    baseDrop: number;
    heightAt: (simX: number) => number;
    topPalette: BiomePalette;
    lowPalette: BiomePalette;
    mat: THREE.MeshToonMaterial;
    ridgeStyle?: 'alpine' | 'timber' | 'glacier' | 'volcanic';
  },
) {
  // Smooth over narrow crevasse drops so distant mountain ridges flow continuously behind ravines.
  // The chairlift gap is wider than the smoothing kernel. Span it with a
  // recessed valley so the far ridge does not echo the vertical collision walls.
  const lift = resort.rides[1];
  const terrainAt = (sx: number) => {
    if (opts.ridgeStyle === 'glacier' && sx >= lift.x && sx <= lift.end) {
      const u = (sx - lift.x) / (lift.end - lift.x);
      return THREE.MathUtils.lerp(rawTerrainAt(lift.x), rawTerrainAt(lift.end), u) - 8 * Math.sin(Math.PI * u);
    }
    return Math.max(rawTerrainAt(sx), (rawTerrainAt(sx - 360) + rawTerrainAt(sx + 360)) * 0.5);
  };

  const pts: [number, number][] = [];
  let minY = Infinity;
  for (let sx = opts.startX; sx <= opts.endX; sx += opts.stepX) {
    const wy = terrainAt(sx) + opts.heightAt(sx);
    pts.push([toX(sx), wy]);
    if (wy < minY) minY = wy;
  }
  const bottomY = minY - opts.baseDrop;
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], bottomY);
  for (const [wx, wy] of pts) shape.lineTo(wx, wy);
  shape.lineTo(pts[pts.length - 1][0], bottomY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: opts.depth, bevelEnabled: false });
  geo.translate(0, 0, opts.z - opts.depth * 0.5);
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const topC = new THREE.Color();
  const lowC = new THREE.Color();
  const magmaGlow = new THREE.Color(0x7a2418);
  const timberMist = new THREE.Color(0x63557a);
  const glacierCrevasse = new THREE.Color(0x1f628a);
  const out = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wy = pos.getY(i);
    const sx = fromX(wx);
    const crest = terrainAt(sx) + opts.heightAt(sx);
    const depthFrac = THREE.MathUtils.clamp((crest - wy) / (opts.baseDrop * 0.85), 0, 1);
    biomes.color(sx, opts.topPalette, topC);
    biomes.color(sx, opts.lowPalette, lowC);
    out.copy(topC).lerp(lowC, depthFrac);
    if (opts.ridgeStyle === 'volcanic') {
      // Subtle molten caldera underglow rising up the lower volcanic cliff face in Zones 2-3!
      const zoneW = THREE.MathUtils.smoothstep(sx, biomes.alpineX - 300, biomes.alpineX + 900);
      const glowW = THREE.MathUtils.smoothstep(depthFrac, 0.35, 0.92) * zoneW * 0.42;
      out.lerp(magmaGlow, glowW);
    } else if (opts.ridgeStyle === 'timber') {
      // Cool twilight gorge mist pooling down in the Pacific Northwest timber valleys.
      const mistW = THREE.MathUtils.smoothstep(depthFrac, 0.38, 0.94) * 0.34;
      out.lerp(timberMist, mistW);
    } else if (opts.ridgeStyle === 'glacier') {
      // Crisp sunlit snow crest highlight + deep turquoise glacial crevasse shading below.
      const crevW = THREE.MathUtils.smoothstep(depthFrac, 0.3, 0.9) * 0.36;
      out.lerp(glacierCrevasse, crevW);
    }
    colors.set([out.r, out.g, out.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, opts.mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function computeExtraLavaFalls(
  mg: MidgroundTheme,
  biomes: BiomeMap,
  dropStart: number,
  dropEnd: number,
  minDomain: number,
  maxDomain: number,
  waterfallX: number | undefined,
  towerX: number | undefined,
): number[] {
  const extraLavaFalls: number[] = [];
  if (mg.waterfallKind !== 'lava') return extraLavaFalls;
  const candidates: number[] = [];
  const alpineSpan = dropStart - biomes.alpineX;
  if (alpineSpan > 900) {
    candidates.push(Math.round(biomes.alpineX + alpineSpan * 0.49));
  }
  const ridgeSpan = dropEnd - dropStart;
  if (ridgeSpan > 900) {
    candidates.push(Math.round(dropStart + ridgeSpan * 0.2));
    if (ridgeSpan > 1800) {
      candidates.push(Math.round(dropStart + ridgeSpan * 0.64));
    }
  }
  for (const fx of candidates) {
    if (fx <= minDomain + 400 || fx >= maxDomain - 400) continue;
    if (waterfallX !== undefined && Math.abs(fx - waterfallX) < 260) continue;
    if (towerX !== undefined && Math.abs(fx - towerX) < 220) continue;
    extraLavaFalls.push(fx);
  }
  return extraLavaFalls;
}

export function createRidgeHeightFns(
  mg: MidgroundTheme,
  dropStart: number,
  dropEnd: number,
  waterfallX: number | undefined,
  extraLavaFalls: number[],
): { nearHeight: (sx: number) => number; farHeight: (sx: number) => number } {
  const isVolcanic = mg.landmarkStyle === 'volcanic';
  const isTimber = mg.landmarkStyle === 'timber';
  const isGlacier = mg.landmarkStyle === 'glacier';

  // Frame ridges above the camera's BACK_Z=-7 occlusion ray while tapering gracefully below the summit sun.
  // Volcanic, timber, and glacier themes each get bespoke ridge silhouettes instead of reusing Sunny's smooth hills!
  const nearHeight = (sx: number) => {
    if (mg.landmarkStyle === 'desert') return -12;
    const ridgeDrop = THREE.MathUtils.smoothstep(sx, dropStart, dropEnd);
    let bluff = waterfallX !== undefined ? 2.1 * Math.exp(-(((sx - waterfallX) / 150) ** 2)) : 0;
    for (const fx of extraLavaFalls) {
      bluff = Math.max(bluff, 1.85 * Math.exp(-(((sx - fx) / 145) ** 2)));
    }
    if (isVolcanic) {
      const raw = Math.sin(sx * 0.0031 + 0.4) * 1.1 + Math.cos(sx * 0.0079) * 0.65;
      const stepped = Math.round(raw * 2.1) / 2.1;
      const tooth = Math.abs(((sx * 0.0042) % 2) - 1) * 0.65;
      return -2.7 + stepped + tooth + bluff - ridgeDrop * 2.4 - 4.7 * (1 - THREE.MathUtils.smoothstep(sx, 500, 1900));
    }
    if (isTimber) {
      // Broad terraced granite bluffs & notched river gorges for Pacific Northwest timber highlands
      const plateau = Math.tanh(Math.sin(sx * 0.0024 + 0.8) * 1.9) * 1.15;
      const notch = -Math.pow(Math.max(0, Math.sin(sx * 0.0046 + 1.2)), 4) * 1.1;
      const crag = Math.cos(sx * 0.0092) * 0.34;
      return -1.52 + plateau + notch + crag + bluff - ridgeDrop * 1.55;
    }
    if (isGlacier) {
      // Sharp faceted glacial arêtes & crystalline snow cornices (zero soft rolling pastures!)
      const triA = (Math.abs((((sx * 0.0026) % 2) + 2) % 2 - 1) - 0.5) * 2.15;
      const triB = (Math.abs((((sx * 0.0063 + 0.7) % 2) + 2) % 2 - 1) - 0.5) * 1.05;
      return -2.05 + triA + triB + bluff - ridgeDrop * 1.55;
    }
    return -0.65 + Math.sin(sx * 0.0029 + 0.5) * 0.72 + Math.cos(sx * 0.0067) * 0.35 + bluff - ridgeDrop * 1.65;
  };

  const farHeight = (sx: number) => {
    if (mg.landmarkStyle === 'desert') return -12;
    const ridgeDrop = THREE.MathUtils.smoothstep(sx, dropStart, dropEnd);
    if (isVolcanic) {
      const raw = Math.sin(sx * 0.0024 + 1.6) * 1.45 + Math.cos(sx * 0.0061 + 0.3) * 0.85;
      const jagged = Math.round(raw * 1.8) / 1.8;
      return -4 + jagged - ridgeDrop * 3 - 6 * (1 - THREE.MathUtils.smoothstep(sx, 500, 1900));
    }
    if (isTimber) {
      const massif = Math.tanh(Math.sin(sx * 0.0019 + 2.1) * 2.1) * 1.48;
      const shoulder = Math.cos(sx * 0.0056 + 0.4) * 0.62;
      return -2.28 + massif + shoulder - ridgeDrop * 2.05;
    }
    if (isGlacier) {
      const hornA = (Math.abs((((sx * 0.0021 + 0.4) % 2) + 2) % 2 - 1) - 0.5) * 2.95;
      const hornB = (Math.abs((((sx * 0.0052 + 1.3) % 2) + 2) % 2 - 1) - 0.5) * 1.25;
      return -2.83 + hornA + hornB - ridgeDrop * 2.05;
    }
    return -1.85 + Math.sin(sx * 0.0022 + 1.8) * 1.05 + Math.cos(sx * 0.0051 + 0.3) * 0.5 - ridgeDrop * 2.2;
  };

  return { nearHeight, farHeight };
}
