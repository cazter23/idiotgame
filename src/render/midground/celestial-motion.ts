import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Atmosphere } from '../atmosphere';
import { toX } from '../coords';
import { toonRamp } from '../materials';
import { STEAM_PUFF_COUNT, VOLCANO_PUFF_COUNT } from './ember-sand-landmarks';
import type { FogMaterialEntry, MidgroundMatFactory, QualityLevel } from './primitives';

const VOLCANO_PUFF_PERIOD = 13;
const VOLCANO_PUFF_LIFE = 5;

const _smokePos = new THREE.Vector3();
const _smokeScale = new THREE.Vector3();
const _smokeQuat = new THREE.Quaternion();
const _smokeMat = new THREE.Matrix4();

export function buildCloudSea(
  group: THREE.Group,
  disposables: (() => void)[],
  cloudSeaMat: THREE.MeshToonMaterial,
  fromXSim: number,
  toXSim: number,
  terrainAt: (sx: number) => number,
  r: () => number,
): { nearClouds: THREE.Mesh; farClouds: THREE.Mesh } {
  const buildLayer = (count: number, zMin: number, zSpan: number, yDrop: number, ySpread: number) => {
    const geos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const sx = THREE.MathUtils.lerp(fromXSim, toXSim, i / Math.max(1, count - 1)) + (r() - 0.5) * 140;
      const bx = toX(sx);
      const by = terrainAt(sx) - (yDrop + r() * ySpread);
      const bz = zMin - r() * zSpan;
      const puffs = 3 + (i % 3);
      for (let k = 0; k < puffs; k++) {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const rx = 1.85 + r() * 1.4;
        const ry = 0.58 + r() * 0.32;
        const rz = 1.3 + r() * 0.9;
        g.scale(rx, ry, rz);
        g.translate(
          bx + (k - (puffs - 1) * 0.5) * 1.9,
          by + (k % 2 ? 0.18 : -0.1) + (r() - 0.5) * 0.18,
          bz + (r() - 0.5) * 0.7,
        );
        geos.push(g);
      }
    }
    const merged = mergeGeometries(geos, false)!;
    for (const g of geos) g.dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, cloudSeaMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    disposables.push(() => merged.dispose());
    return mesh;
  };

  // Two batched parallax cloud layers seated cleanly in the valley gaps between nearBand (-27) and farBand (-48) so they never slice through ridge geometry.
  const nearClouds = buildLayer(8, -33.5, 4, 1.55, 0.85);
  const farClouds = buildLayer(8, -41.5, 4, 2.85, 1.15);
  group.add(nearClouds, farClouds);
  return { nearClouds, farClouds };
}

export function buildCableCarVehicle(
  decorGroup: THREE.Group,
  disposables: (() => void)[],
  factory: MidgroundMatFactory,
  isGlacier: boolean,
): THREE.Group {
  const car = new THREE.Group();
  const hangerGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4);
  const cabGeo = new THREE.BoxGeometry(0.62, 0.4, 0.4);
  const roofTrimGeo = new THREE.BoxGeometry(0.68, 0.1, 0.44);
  const glowGeo = new THREE.PlaneGeometry(0.38, 0.18);
  const hanger = factory.mgMesh(hangerGeo, isGlacier ? 0x45667e : 0x4f5a6c, { pull: 1.12 });
  hanger.position.y = 0.25;
  // Ski-resort red alpine gondola on Mt. Wipeout vs rugged slate logging tram on Mt. Blunder
  const cab = factory.mgMesh(cabGeo, isGlacier ? 0xc44c4a : 0x5b4c54, { pull: 1.1 });
  cab.position.y = -0.1;
  const roofTrim = factory.mgMesh(roofTrimGeo, isGlacier ? 0xdeeffa : 0x765648, { pull: 1.1 });
  roofTrim.position.y = 0.12;
  const glowMat = new THREE.MeshBasicMaterial({ color: isGlacier ? 0xffe8a8 : 0xffe29c, side: THREE.DoubleSide });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.position.set(0, -0.08, 0.21);
  car.add(hanger, cab, roofTrim, glow);
  decorGroup.add(car);
  disposables.push(() => {
    hangerGeo.dispose();
    cabGeo.dispose();
    roofTrimGeo.dispose();
    glowGeo.dispose();
    glowMat.dispose();
  });
  return car;
}

export function buildCabinSmoke(
  decorGroup: THREE.Group,
  disposables: (() => void)[],
): THREE.InstancedMesh {
  const smokeCount = 5;
  const smokeGeo = new THREE.SphereGeometry(0.12, 6, 4);
  const smokeMat = new THREE.MeshToonMaterial({
    color: 0xdde6ee,
    gradientMap: toonRamp,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const smoke = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
  smoke.frustumCulled = false;
  smoke.castShadow = false;
  smoke.receiveShadow = false;
  smoke.count = 0;
  smoke.name = 'cabinSmoke';
  decorGroup.add(smoke);
  disposables.push(
    () => smokeGeo.dispose(),
    () => smokeMat.dispose(),
    () => smoke.dispose(),
  );
  return smoke;
}

export interface MidgroundMotionState {
  waterfallTime: { value: number };
  nearClouds: THREE.Mesh | null;
  farClouds: THREE.Mesh | null;
  mistMesh: THREE.Mesh | null;
  mistBaseY: number;
  cableCar: THREE.Group | null;
  cableFrom: THREE.Vector3;
  cableTo: THREE.Vector3;
  cabinSmoke: THREE.InstancedMesh | null;
  cabinSmokeOrigin: THREE.Vector3;
  volcanoPuff: THREE.InstancedMesh | null;
  volcanoPuffMat: THREE.MeshToonMaterial | null;
  volcanoPuffOrigins: THREE.Vector3[];
  steamPlumes: THREE.InstancedMesh | null;
  steamOrigins: THREE.Vector3[];
  steamMode: 'volcanic' | 'timber' | 'glacier';
}

export function applyMidgroundAtmosphere(
  a: Atmosphere,
  nearMat: THREE.MeshToonMaterial,
  farMat: THREE.MeshToonMaterial,
  cloudSeaMat: THREE.MeshToonMaterial,
  fogMaterials: FogMaterialEntry[],
): void {
  // Sunny-grade aerial perspective: push the entire midground (ridges AND props/landmarks) behind a cohesive veil of atmospheric fog!
  const fogPull = 0.34 + 0.18 * a.climb;
  nearMat.color.setRGB(1, 1, 1).lerp(a.fog, fogPull);
  farMat.color.setRGB(1, 1, 1).lerp(a.fog, Math.min(0.82, fogPull + 0.14));
  cloudSeaMat.color.copy(a.cloud);
  cloudSeaMat.emissive.copy(a.cloudGlow);
  for (const entry of fogMaterials) {
    const w = THREE.MathUtils.clamp(fogPull * entry.pull, 0.25, 0.78);
    entry.mat.color.copy(entry.baseColor).lerp(a.fog, w);
    if (entry.baseEmissive.r > 0 || entry.baseEmissive.g > 0 || entry.baseEmissive.b > 0) {
      // Keep distant glowing windows/beacons warm but softly dimmed so they never rival foreground hazards.
      entry.mat.emissive.copy(entry.baseEmissive).multiplyScalar(0.52);
    }
  }
}

export function updateMidgroundMotion(
  state: MidgroundMotionState,
  t: number,
  quality: QualityLevel,
  reducedMotion: boolean,
): void {
  state.waterfallTime.value = t;
  if (state.mistMesh) {
    const pulse = 0.92 + 0.14 * Math.sin(t * 2.2);
    state.mistMesh.scale.set(pulse, 0.85 + 0.25 * Math.cos(t * 1.9), 1);
    state.mistMesh.position.y = state.mistBaseY + Math.sin(t * 1.7) * 0.08;
  }
  if (state.nearClouds) state.nearClouds.position.x = Math.sin(t * 0.08) * 1.8;
  if (state.farClouds) state.farClouds.position.x = Math.cos(t * 0.06) * 2.4;
  if (state.cableCar && quality !== 'low') {
    const u = 0.5 - 0.5 * Math.cos(t * 0.065 + 0.4);
    state.cableCar.position.set(
      THREE.MathUtils.lerp(state.cableFrom.x, state.cableTo.x, u),
      THREE.MathUtils.lerp(state.cableFrom.y, state.cableTo.y, u) - 0.22,
      state.cableFrom.z,
    );
    state.cableCar.rotation.z = Math.sin(t * 1.1) * 0.05;
  }
  if (state.cabinSmoke && quality !== 'low') {
    const count = state.cabinSmoke.count;
    for (let i = 0; i < 5; i++) {
      const u = (t * 0.13 + i / 5) % 1;
      _smokePos.set(
        state.cabinSmokeOrigin.x + Math.sin(u * 4.2 + i) * 0.08 + u * 0.22,
        state.cabinSmokeOrigin.y + u * 1.85,
        state.cabinSmokeOrigin.z + Math.cos(u * 3.4 + i) * 0.05,
      );
      _smokeScale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (0.55 + u * 1.1)));
      _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
      state.cabinSmoke.setMatrixAt(i, _smokeMat);
    }
    if (count !== 5) state.cabinSmoke.count = 5;
    state.cabinSmoke.instanceMatrix.needsUpdate = true;
  }
  if (state.volcanoPuff && state.volcanoPuffMat && state.volcanoPuffOrigins.length > 0) {
    const allowed = quality !== 'low' && !reducedMotion;
    const cycleT = ((t % VOLCANO_PUFF_PERIOD) + VOLCANO_PUFF_PERIOD) % VOLCANO_PUFF_PERIOD;
    const active = allowed && cycleT < VOLCANO_PUFF_LIFE;
    state.volcanoPuff.visible = active;
    if (active) {
      const u = cycleT / VOLCANO_PUFF_LIFE;
      state.volcanoPuffMat.opacity = Math.sin(u * Math.PI) * 0.62;
      const origins = state.volcanoPuffOrigins;
      for (let i = 0; i < VOLCANO_PUFF_COUNT; i++) {
        const origin = origins[i % origins.length];
        const delay = (i / VOLCANO_PUFF_COUNT) * 0.28;
        const lu = THREE.MathUtils.clamp((u - delay) / (1 - delay), 0, 1);
        const spread = (i - (VOLCANO_PUFF_COUNT - 1) * 0.5) * 0.58;
        _smokePos.set(
          origin.x + spread * (0.35 + lu * 1.8) + lu * 3.0,
          origin.y + lu * (6.6 + (i % 3) * 1.15),
          origin.z + ((i % 2) - 0.5) * 1.1,
        );
        const s = Math.max(0.01, Math.sin(lu * Math.PI) * (0.9 + lu * 2.3) * (0.85 + (i % 3) * 0.18));
        _smokeScale.set(s * 1.2, s * 0.88, s);
        _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
        state.volcanoPuff.setMatrixAt(i, _smokeMat);
      }
      state.volcanoPuff.count = VOLCANO_PUFF_COUNT;
      state.volcanoPuff.instanceMatrix.needsUpdate = true;
    } else {
      state.volcanoPuff.count = 0;
    }
  }
  if (state.steamPlumes && state.steamOrigins.length > 0) {
    const allowed = quality !== 'low' && !reducedMotion;
    state.steamPlumes.visible = allowed;
    if (allowed) {
      const origins = state.steamOrigins;
      for (let i = 0; i < STEAM_PUFF_COUNT; i++) {
        const origin = origins[i % origins.length];
        const localIdx = Math.floor(i / origins.length);
        const rate = state.steamMode === 'glacier' ? 0.24 : state.steamMode === 'timber' ? 0.08 : 0.16;
        const u = ((t * rate + localIdx * 0.25 + (i % origins.length) * 0.17) % 1 + 1) % 1;
        if (state.steamMode === 'glacier') {
          // Fast wind-whipped alpine spindrift blowing sideways off glacier ridge crests
          _smokePos.set(
            origin.x - u * 6.8 + Math.sin(u * 5.0 + i) * 0.35,
            origin.y + Math.sin(u * Math.PI) * 1.35 + u * 1.2,
            origin.z + ((i % 3) - 1) * 0.75,
          );
          const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.65 + u * 1.45));
          _smokeScale.set(s * 1.85, s * 0.52, s * 0.85);
        } else if (state.steamMode === 'timber') {
          // Slow drifting autumn valley fog banks hovering low across the timber gorges
          _smokePos.set(
            origin.x + (u - 0.5) * 7.2 + Math.sin(u * 3.1 + i) * 0.55,
            origin.y + u * 2.1 + Math.cos(u * 4.0 + i) * 0.22,
            origin.z + ((i % 3) - 1) * 0.9,
          );
          const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.95 + u * 1.45));
          _smokeScale.set(s * 2.1, s * 0.62, s * 0.95);
        } else {
          _smokePos.set(
            origin.x + Math.sin(u * 4.5 + i) * 0.45 + u * 0.9,
            origin.y + u * 5.2,
            origin.z + ((i % 3) - 1) * 0.65,
          );
          const s = Math.max(0.01, Math.sin(u * Math.PI) * (0.75 + u * 1.65));
          _smokeScale.set(s * 1.15, s * 0.92, s);
        }
        _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
        state.steamPlumes.setMatrixAt(i, _smokeMat);
      }
      state.steamPlumes.count = STEAM_PUFF_COUNT;
      state.steamPlumes.instanceMatrix.needsUpdate = true;
    } else {
      state.steamPlumes.count = 0;
    }
  }
}
