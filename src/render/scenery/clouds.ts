import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Sim } from '../../sim/sim';
import { fromX, toX, toY } from '../coords';
import { makeCloud } from '../models';
import { seededRng } from '../rng';
import { resolveTheme } from '../themes';
import type { OnDispose } from './backdrop-props';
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

/** Build wide, flat-bottomed layered volcanic ash-stratus / anvil plume geometry (distinct from puffy alpine clouds!). */
function buildVolcanicCloudVariantGeo(variant: number): THREE.BufferGeometry | null {
  const geos: THREE.BufferGeometry[] = [];
  // Flat wide drifting ash shelf + stepped billowing upper anvil domes
  const puffs: readonly [x: number, y: number, z: number, sx: number, sy: number, sz: number][] =
    variant === 0
      ? [
          [-2.1, -0.18, 0, 1.55, 0.42, 0.9],
          [-0.6, 0.14, 0.1, 1.85, 0.62, 1.05],
          [1.1, 0.02, -0.05, 1.7, 0.5, 0.95],
          [2.4, -0.2, 0.05, 1.25, 0.36, 0.8],
          [-0.1, 0.56, 0, 1.15, 0.46, 0.82],
        ]
      : [
          [-2.3, -0.16, 0, 1.35, 0.38, 0.85],
          [-0.9, 0.06, -0.06, 1.65, 0.52, 0.96],
          [0.65, 0.24, 0.08, 1.9, 0.64, 1.05],
          [2.15, -0.12, 0, 1.45, 0.42, 0.88],
          [0.95, 0.66, 0, 1.05, 0.42, 0.8],
        ];
  for (const [px, py, pz, sx, sy, sz] of puffs) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    nonIdx.scale(sx, sy, sz);
    nonIdx.translate(px, py, pz);
    for (const name of Object.keys(nonIdx.attributes)) {
      if (name !== 'position' && name !== 'normal') nonIdx.deleteAttribute(name);
    }
    nonIdx.computeVertexNormals();
    geos.push(nonIdx);
    if (nonIdx !== g) g.dispose();
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? null;
}

/** Underlit volcanic ash-stratus shader: dark smoky cloud tops lit from BELOW by molten caldera glow! */
function makeVolcanicCloudMaterial(cloudMat: THREE.Material): THREE.ShaderMaterial {
  const toonCloud = cloudMat as THREE.MeshToonMaterial;
  return new THREE.ShaderMaterial({
    uniforms: {
      // Share the exact THREE.Color references updated every frame by WorldView.applyAtmosphere()!
      uTopColor: { value: toonCloud.color },
      uUnderGlow: { value: toonCloud.emissive },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vLocalY;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vLocalY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uUnderGlow;
      varying vec3 vNormal;
      varying float vLocalY;
      void main() {
        float underMask = smoothstep(0.18, -0.62, vNormal.y) * 0.72 + smoothstep(0.28, -0.35, vLocalY) * 0.42;
        float rimBand = smoothstep(0.24, 0.82, clamp(underMask, 0.0, 1.0));
        // Soft smoky volcanic cloud body with warm underside glow that stays tucked in the distant sky
        vec3 body = uTopColor * mix(0.76, 1.04, smoothstep(-0.3, 0.7, vNormal.y));
        vec3 col = mix(body, uUnderGlow * 1.15, rimBand * 0.74);
        gl_FragColor = vec4(col, 0.84);
        #include <colorspace_fragment>
      }`,
  });
}

/** Build cohesive billowing supercell stormhead thundercloud geometry (Mt. Blunder, zero detached saucer seams). */
function buildStormCloudVariantGeo(variant: number): THREE.BufferGeometry | null {
  const geos: THREE.BufferGeometry[] = [];
  const puffs: readonly [x: number, y: number, z: number, sx: number, sy: number, sz: number][] =
    variant === 0
      ? [
          // Broad flat-bottomed dark storm belly
          [-1.65, -0.14, 0, 1.35, 0.44, 0.92],
          [0.0, -0.12, 0.06, 1.85, 0.48, 1.05],
          [1.62, -0.16, -0.04, 1.32, 0.42, 0.9],
          // Overlapping billowing cumulus core rising smoothly out of the base
          [-0.85, 0.24, 0.04, 1.25, 0.68, 0.96],
          [0.35, 0.36, 0.02, 1.38, 0.78, 1.02],
          [1.15, 0.16, -0.03, 1.05, 0.56, 0.9],
          // Nested wind-sheared anvil shoulder integrated directly into the dome crest
          [-0.15, 0.68, -0.02, 1.72, 0.42, 0.94],
        ]
      : [
          [-1.72, -0.14, 0, 1.28, 0.42, 0.9],
          [0.05, -0.12, -0.05, 1.8, 0.46, 1.02],
          [1.68, -0.15, 0.04, 1.3, 0.42, 0.9],
          [-0.45, 0.34, 0.05, 1.42, 0.76, 1.0],
          [0.82, 0.22, -0.03, 1.18, 0.64, 0.94],
          [-1.2, 0.14, 0.02, 0.98, 0.52, 0.88],
          [0.18, 0.66, 0, 1.78, 0.4, 0.94],
        ];
  for (const [px, py, pz, sx, sy, sz] of puffs) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    nonIdx.scale(sx, sy, sz);
    nonIdx.translate(px, py, pz);
    for (const name of Object.keys(nonIdx.attributes)) {
      if (name !== 'position' && name !== 'normal') nonIdx.deleteAttribute(name);
    }
    nonIdx.computeVertexNormals();
    geos.push(nonIdx);
    if (nonIdx !== g) g.dispose();
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? null;
}

/** Build sleek wind-sculpted high-altitude lenticular / wave lens clouds (Mt. Wipeout, tightly nested lenses). */
function buildGlacierCloudVariantGeo(variant: number): THREE.BufferGeometry | null {
  const geos: THREE.BufferGeometry[] = [];
  const puffs: readonly [x: number, y: number, z: number, sx: number, sy: number, sz: number][] =
    variant === 0
      ? [
          [0.0, -0.04, 0, 2.75, 0.3, 0.95],
          [-0.22, 0.18, 0.04, 1.95, 0.28, 0.86],
          [-0.38, 0.36, 0, 1.15, 0.22, 0.74],
          [1.45, -0.1, -0.04, 1.25, 0.2, 0.72],
        ]
      : [
          [0.0, -0.06, 0, 2.58, 0.28, 0.92],
          [0.28, 0.16, -0.04, 1.85, 0.26, 0.84],
          [0.44, 0.34, 0.04, 1.06, 0.2, 0.7],
          [-1.4, -0.1, 0.04, 1.28, 0.2, 0.74],
        ];
  for (const [px, py, pz, sx, sy, sz] of puffs) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    nonIdx.scale(sx, sy, sz);
    nonIdx.translate(px, py, pz);
    for (const name of Object.keys(nonIdx.attributes)) {
      if (name !== 'position' && name !== 'normal') nonIdx.deleteAttribute(name);
    }
    nonIdx.computeVertexNormals();
    geos.push(nonIdx);
    if (nonIdx !== g) g.dispose();
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? null;
}

/** Stormhead cumulonimbus shader: warm sunlit apricot/lavender anvil tops over heavy brooding storm-slate bases. */
function makeStormCloudMaterial(cloudMat: THREE.Material): THREE.ShaderMaterial {
  const toonCloud = cloudMat as THREE.MeshToonMaterial;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: toonCloud.color },
      uBaseColor: { value: toonCloud.emissive },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vLocalY;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vLocalY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uBaseColor;
      varying vec3 vNormal;
      varying float vLocalY;
      void main() {
        float topRim = smoothstep(-0.15, 0.78, vNormal.y) * 0.68 + smoothstep(0.05, 0.95, vLocalY) * 0.42;
        float rimBand = smoothstep(0.28, 0.85, clamp(topRim, 0.0, 1.0));
        vec3 darkBelly = uBaseColor * 0.72;
        vec3 litCrown = mix(uTopColor * 0.96, uTopColor * 1.12 + vec3(0.05, 0.03, 0.02), rimBand);
        vec3 col = mix(darkBelly, litCrown, rimBand);
        gl_FragColor = vec4(col, 0.82);
        #include <colorspace_fragment>
      }`,
  });
}

/** High-altitude lenticular glacier cloud shader: crisp snow-lit upper crest over cool arctic cyan undersides. */
function makeGlacierCloudMaterial(cloudMat: THREE.Material): THREE.ShaderMaterial {
  const toonCloud = cloudMat as THREE.MeshToonMaterial;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: toonCloud.color },
      uShadeColor: { value: toonCloud.emissive },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vLocalY;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vLocalY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uShadeColor;
      varying vec3 vNormal;
      varying float vLocalY;
      void main() {
        float lit = smoothstep(-0.4, 0.65, vNormal.y) * 0.75 + smoothstep(-0.18, 0.42, vLocalY) * 0.35;
        vec3 col = mix(uShadeColor * 0.92, uTopColor * 1.04, clamp(lit, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.78);
        #include <colorspace_fragment>
      }`,
  });
}

/** Build the instanced cloud backdrop lanes and their elevation profile. */
export function buildCloudBackdrop(
  sim: Sim,
  group: THREE.Group,
  cloudMat: THREE.Material,
  onDispose: OnDispose,
): CloudBackdrop {
  const r = seededRng(3);
  const style = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides).panorama.style;
  const isVolcanic = style === 'volcanic';
  const isStorm = style === 'autumn';
  const isGlacier = style === 'glacier';
  const minX = sim.level.surface[1].x;
  const maxX = sim.level.surface[sim.level.surface.length - 2].x;
  const startWorldX = toX(minX) - 55;
  const endWorldX = toX(maxX) + 55;
  const spacing = isStorm ? 63 : isVolcanic ? 78 : isGlacier ? 55 : 20;
  const count = style === 'celestial' ? 0 : Math.max(isStorm ? 4 : 12, Math.ceil((endWorldX - startWorldX) / spacing));
  const laneMinX = startWorldX;
  const span = Math.max(endWorldX - startWorldX, count * spacing + 12);

  // Precompute a dense 64-sample elevation profile so drifting clouds smoothly track deep bowls & valleys.
  const samples = 64;
  const profile: number[] = [];
  for (let s = 0; s < samples; s++) {
    const wx = laneMinX + (span * s) / (samples - 1);
    const sx = THREE.MathUtils.clamp(fromX(wx), minX, maxX);
    profile.push(toY(sim.terrain.heightAt(sx)));
  }

  const byVariant: [CloudDef[], CloudDef[]] = [[], []];
  for (let i = 0; i < count; i++) {
    const x = startWorldX + i * spacing + r() * 12;
    const scale = isVolcanic || isStorm ? 2.9 + r() * 2.4 : isGlacier ? 2.8 + r() * 2.3 : 2.4 + r() * 2.1;
    // Frame clouds cleanly inside the upper sky band instead of clipping 30% above the viewport.
    const yOffset = (isStorm ? 16 : isVolcanic ? 10.5 : isGlacier ? 11.2 : 9.5) + r() * 11.5;
    const z = -125 - r() * 40;
    byVariant[i % 2].push({ baseX: x, yOffset, z, scale });
  }

  const activeMat = isVolcanic
    ? makeVolcanicCloudMaterial(cloudMat)
    : isStorm
      ? makeStormCloudMaterial(cloudMat)
      : isGlacier
        ? makeGlacierCloudMaterial(cloudMat)
        : cloudMat;
  if (activeMat !== cloudMat) onDispose(() => activeMat.dispose());

  // Batch all 12–30 clouds into at most 2 InstancedMesh draw calls sharing activeMat.
  const batches: CloudBatch[] = [];
  for (let v = 0; v < 2; v++) {
    const defs = byVariant[v];
    if (defs.length === 0) continue;
    const geo = isVolcanic
      ? buildVolcanicCloudVariantGeo(v)
      : isStorm
        ? buildStormCloudVariantGeo(v)
        : isGlacier
          ? buildGlacierCloudVariantGeo(v)
          : buildCloudVariantGeo(v);
    if (!geo) continue;
    const inst = new THREE.InstancedMesh(geo, activeMat, defs.length);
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
