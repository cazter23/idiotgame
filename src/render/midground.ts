import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Sim } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { bakeStatic } from './bake';
import { BiomeMap, type BiomePalette } from './biomes';
import { fromX, toX, toY } from './coords';
import { toon, toonRamp, toonVertexColors, part } from './materials';
import { seededRng } from './rng';
import { getTheme, type LandmarkStyle } from './themes';

type QualityLevel = 'low' | 'medium' | 'high';
const _smokePos = new THREE.Vector3();
const _smokeScale = new THREE.Vector3();
const _smokeQuat = new THREE.Quaternion();
const _smokeMat = new THREE.Matrix4();
const midgroundByScene = new WeakMap<THREE.Scene, MidgroundView>();

const VOLCANO_PUFF_COUNT = 8;
const VOLCANO_PUFF_PERIOD = 13;
const VOLCANO_PUFF_LIFE = 5;

/** Forward WorldView quality preset changes to the MidgroundView registered on the same scene. */
export function setMidgroundQualityForScene(scene: THREE.Scene, q: QualityLevel) {
  midgroundByScene.get(scene)?.setQuality(q);
}

/** Forward reducedMotion changes to the MidgroundView registered on the same scene. */
export function setMidgroundReducedMotionForScene(scene: THREE.Scene, rm: boolean) {
  midgroundByScene.get(scene)?.setReducedMotion(rm);
}

function buildRidgeBand(
  sim: Sim,
  biomes: BiomeMap,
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
  },
) {
  const minDomain = sim.level.surface[1].x;
  const maxDomain = sim.level.surface[sim.level.surface.length - 2].x;
  // Smooth over narrow crevasse drops so distant mountain ridges flow continuously behind ravines.
  const rawTerrainAt = (sx: number) => toY(sim.terrain.heightAt(THREE.MathUtils.clamp(sx, minDomain, maxDomain)));
  const terrainAt = (sx: number) =>
    Math.max(rawTerrainAt(sx), (rawTerrainAt(sx - 360) + rawTerrainAt(sx + 360)) * 0.5);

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
    colors.set([out.r, out.g, out.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, opts.mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Un-outlined, non-shadowing midground ridges tucked below the Panorama peaks
 * and summit sun, plus an optional animated waterfall, baked lookout tower, and a
 * batched two-layer drifting cloud sea below the summit ridge.
 */
export class MidgroundView {
  private group = new THREE.Group();
  private nearMat = toonVertexColors();
  private farMat = toonVertexColors();
  private cloudSeaMat = toon(0xffffff, { emissive: 0x9ab0c4 }).clone();
  private nearClouds: THREE.Mesh | null = null;
  private farClouds: THREE.Mesh | null = null;
  private waterfallTime = { value: 0 };
  private mistMesh: THREE.Mesh | null = null;
  private mistBaseY = 0;
  private decorGroup: THREE.Group | null = null;
  private cableCar: THREE.Group | null = null;
  private cableFrom = new THREE.Vector3();
  private cableTo = new THREE.Vector3();
  private cabinSmoke: THREE.InstancedMesh | null = null;
  private cabinSmokeOrigin = new THREE.Vector3();
  private volcanoPuff: THREE.InstancedMesh | null = null;
  private volcanoPuffMat: THREE.MeshToonMaterial | null = null;
  private volcanoPuffOrigin = new THREE.Vector3();
  private quality: QualityLevel = 'high';
  private reducedMotion = false;
  private levelId = '';
  private disposables: (() => void)[] = [];

  constructor(scene: THREE.Scene, sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes), build = true) {
    scene.add(this.group);
    this.group.name = 'midgroundView';
    midgroundByScene.set(scene, this);
    if (build) this.build(sim, biomes);
  }

  /** Hide non-essential distant spur clutter on low quality while keeping ridge bands and landmarks intact. */
  setQuality(q: QualityLevel) {
    this.quality = q;
    if (this.decorGroup) this.decorGroup.visible = q !== 'low';
    if (this.volcanoPuff && (q === 'low' || this.reducedMotion)) {
      this.volcanoPuff.visible = false;
      this.volcanoPuff.count = 0;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    if (this.volcanoPuff && reducedMotion) {
      this.volcanoPuff.visible = false;
      this.volcanoPuff.count = 0;
    }
  }

  /** Rebuild midground ridges and landmarks only when switching to a different mountain. */
  setSim(sim: Sim, biomes: BiomeMap = new BiomeMap(sim.level.biomes)) {
    if (sim.level.id === this.levelId) return;
    this.clearStatic();
    this.build(sim, biomes);
  }

  private clearStatic() {
    for (const fn of this.disposables) fn();
    this.disposables.length = 0;
    this.group.clear();
    this.nearClouds = null;
    this.farClouds = null;
    this.mistMesh = null;
    this.decorGroup = null;
    this.cableCar = null;
    this.cabinSmoke = null;
    this.volcanoPuff = null;
    this.volcanoPuffMat = null;
  }

  private addBaked(root: THREE.Object3D, chunkWidth: number) {
    const baked = bakeStatic(root, chunkWidth);
    this.group.add(baked);
    this.disposables.push(() => {
      baked.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
    });
    return baked;
  }

  private build(sim: Sim, biomes: BiomeMap) {
    this.levelId = sim.level.id;
    const minDomain = sim.level.surface[1].x;
    const maxDomain = sim.level.surface[sim.level.surface.length - 2].x;
    const terrainAt = (sx: number) => toY(sim.terrain.heightAt(THREE.MathUtils.clamp(sx, minDomain, maxDomain)));
    const waterfallX = sim.level.midground?.waterfallX;
    const towerX = sim.level.midground?.towerX;
    const dropStart = biomes.ridgeX - 400;
    const dropEnd = Math.max(dropStart + 200, sim.level.summitX - 450);

    // Frame ridges above the camera's BACK_Z=-7 occlusion ray while tapering gracefully below the summit sun.
    const nearHeight = (sx: number) => {
      const ridgeDrop = THREE.MathUtils.smoothstep(sx, dropStart, dropEnd);
      const bluff = waterfallX !== undefined ? 2.1 * Math.exp(-(((sx - waterfallX) / 150) ** 2)) : 0;
      return -0.65 + Math.sin(sx * 0.0029 + 0.5) * 0.72 + Math.cos(sx * 0.0067) * 0.35 + bluff - ridgeDrop * 1.65;
    };
    const farHeight = (sx: number) => {
      const ridgeDrop = THREE.MathUtils.smoothstep(sx, dropStart, dropEnd);
      return -1.85 + Math.sin(sx * 0.0022 + 1.8) * 1.05 + Math.cos(sx * 0.0051 + 0.3) * 0.5 - ridgeDrop * 2.2;
    };

    const mg = getTheme(sim.level.visualTheme).midground;
    const nearBand = buildRidgeBand(sim, biomes, {
      startX: minDomain - 1000,
      endX: maxDomain + 800,
      stepX: 120,
      z: -27,
      depth: 8,
      baseDrop: 20,
      heightAt: nearHeight,
      topPalette: mg.nearTop,
      lowPalette: mg.nearLow,
      mat: this.nearMat,
    });
    const farBand = buildRidgeBand(sim, biomes, {
      startX: minDomain - 1400,
      endX: maxDomain + 1200,
      stepX: 180,
      z: -48,
      depth: 10,
      baseDrop: 28,
      heightAt: farHeight,
      topPalette: mg.farTop,
      lowPalette: mg.farLow,
      mat: this.farMat,
    });
    this.group.add(nearBand, farBand);
    this.disposables.push(
      () => nearBand.geometry.dispose(),
      () => farBand.geometry.dispose(),
    );

    // Distant low-poly pines (or palms) and alpine crag teeth along the near spur crest (no outlines/shadows).
    const r = seededRng(229);
    const decor = new THREE.Group();
    const coneBot = new THREE.ConeGeometry(0.55, 1.45, 5);
    const coneTop = new THREE.ConeGeometry(0.4, 1.15, 5);
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.45, 5);
    const palmTrunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 1.5, 5);
    const palmLeafGeo = new THREE.ConeGeometry(0.24, 1.05, 4);
    const cragGeo = new THREE.ConeGeometry(0.85, 2.2, 4);
    const butteGeo = new THREE.CylinderGeometry(0.45, 0.88, 2.1, 6);
    const meadowPineMat = toon(mg.meadowPineColor);
    const alpinePineMat = toon(mg.alpinePineColor);
    const trunkMat = toon(0x56463b);
    const alpineCragMat = toon(mg.alpineCragColor);
    const ridgeCragMat = toon(mg.ridgeCragColor);

    for (let sx = minDomain - 500; sx < maxDomain + 200; sx += 115 + r() * 145) {
      // Keep clear sightline around the waterfall and lookout tower.
      if (waterfallX !== undefined && Math.abs(sx - waterfallX) < 150) continue;
      if (towerX !== undefined && Math.abs(sx - towerX) < 170) continue;
      const b = biomes.at(sx);
      // Sample flanking terrain so steep ridge drops never leave cone/crag bases hanging above the slope.
      const yMin = Math.min(
        terrainAt(sx) + nearHeight(sx),
        terrainAt(sx - 45) + nearHeight(sx - 45),
        terrainAt(sx + 45) + nearHeight(sx + 45),
      );
      const y = yMin - 0.55;
      const z = -24.2 - r() * 6.4;
      if (b === 'meadow' || (b === 'alpine' && r() < 0.55)) {
        const count = 1 + Math.floor(r() * 3);
        const leafMat = b === 'meadow' ? meadowPineMat : alpinePineMat;
        const usePalms = mg.treeStyle === 'palm' && b === 'meadow';
        const useButtes = mg.treeStyle === 'butte';
        for (let k = 0; k < count; k++) {
          const s = 0.85 + r() * 0.7;
          const tree = new THREE.Group();
          if (useButtes) {
            // Carved terracotta desert spires & stepped sandstone buttes (zero palms on Mt. Mirage!).
            const spire = new THREE.Mesh(butteGeo, b === 'alpine' ? alpineCragMat : ridgeCragMat);
            spire.scale.set(0.85 + r() * 0.5, 0.8 + r() * 0.75, 0.85);
            spire.position.y = 0.85;
            tree.add(spire);
          } else if (usePalms) {
            const lean = (r() < 0.5 ? 1 : -1) * (0.14 + r() * 0.12);
            const tr = new THREE.Mesh(palmTrunkGeo, trunkMat);
            tr.position.set(lean * 0.6, 0.72, 0);
            tr.rotation.z = -lean;
            tree.add(tr);
            for (let f = 0; f < 3; f++) {
              const leaf = new THREE.Mesh(palmLeafGeo, leafMat);
              const ang = (f * Math.PI * 2) / 3 + r() * 0.6;
              leaf.scale.set(0.85, 0.9, 0.32);
              leaf.position.set(lean * 1.15 + Math.cos(ang) * 0.36, 1.5, Math.sin(ang) * 0.25);
              leaf.rotation.set(Math.sin(ang) * 0.85, ang, -Math.cos(ang) * 1.05);
              tree.add(leaf);
            }
          } else {
            const tr = new THREE.Mesh(trunkGeo, trunkMat);
            tr.position.y = 0.2;
            const c1 = new THREE.Mesh(coneBot, leafMat);
            c1.position.y = 1.0;
            const c2 = new THREE.Mesh(coneTop, leafMat);
            c2.position.y = 1.7;
            tree.add(tr, c1, c2);
          }
          tree.scale.setScalar(s);
          tree.position.set(toX(sx) + (k - 1) * 0.75 + (r() - 0.5) * 0.3, y - r() * 0.25, z + (r() - 0.5) * 1.4);
          decor.add(tree);
        }
      } else {
        const crag = new THREE.Mesh(cragGeo, b === 'ridge' ? ridgeCragMat : alpineCragMat);
        const s = 0.8 + r() * 0.9;
        crag.scale.set(s * (0.9 + r() * 0.5), s * (0.85 + r() * 0.6), s);
        crag.position.set(toX(sx), y + s * 0.35, z);
        crag.rotation.set((r() - 0.5) * 0.15, r() * Math.PI, (r() - 0.5) * 0.2);
        decor.add(crag);
      }
    }
    const cable = sim.level.midground?.cableCar;
    const cabinX = sim.level.midground?.cabinX;
    const extraGeos: THREE.BufferGeometry[] = [];
    if (cable && cable.x2 > cable.x1) {
      const ax = toX(cable.x1);
      const bx = toX(cable.x2);
      const ay = terrainAt(cable.x1) + 3.5;
      const by = terrainAt(cable.x2) + 4.0;
      this.cableFrom.set(ax, ay, -18);
      this.cableTo.set(bx, by, -18);
      const dx = bx - ax;
      const dy = by - ay;
      const span = Math.hypot(dx, dy);
      const wireGeo = new THREE.CylinderGeometry(0.035, 0.035, span, 5);
      extraGeos.push(wireGeo);
      const wire = part(wireGeo, 0x4a566a, { outline: false, castShadow: false });
      wire.castShadow = false;
      wire.receiveShadow = false;
      wire.position.set((ax + bx) * 0.5, (ay + by) * 0.5, -18);
      wire.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      decor.add(wire);
      // Grounded alpine cable-car towers with stone footings, tapered masts, and T-bar crossarms.
      const pylonGeo = new THREE.CylinderGeometry(0.08, 0.14, 1, 6);
      const footingGeo = new THREE.BoxGeometry(0.72, 0.52, 0.62);
      const crossarmGeo = new THREE.BoxGeometry(0.88, 0.1, 0.14);
      const pulleyGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.08, 7);
      extraGeos.push(pylonGeo, footingGeo, crossarmGeo, pulleyGeo);
      const segments = Math.max(1, Math.min(4, Math.ceil(span / 42)));
      for (let i = 0; i <= segments; i++) {
        const f = i / segments;
        const sx = THREE.MathUtils.lerp(cable.x1, cable.x2, f);
        const px = THREE.MathUtils.lerp(ax, bx, f);
        const topY = THREE.MathUtils.lerp(ay, by, f);
        const baseY = terrainAt(sx) - 0.65;
        const h = Math.max(1, topY - baseY + 0.2);
        const pylon = part(pylonGeo, 0x3d485b, { outline: false, castShadow: false });
        pylon.castShadow = false;
        pylon.receiveShadow = false;
        pylon.scale.y = h;
        pylon.position.set(px, baseY + h * 0.5, -18);
        decor.add(pylon);

        const footing = part(footingGeo, 0x565a6e, { outline: false, castShadow: false });
        footing.castShadow = false;
        footing.receiveShadow = false;
        footing.position.set(px, baseY + 0.34, -18);
        decor.add(footing);

        const arm = part(crossarmGeo, 0x485468, { outline: false, castShadow: false });
        arm.castShadow = false;
        arm.receiveShadow = false;
        arm.position.set(px, topY + 0.04, -18);
        decor.add(arm);

        for (const side of [-0.34, 0.34]) {
          const wheel = part(pulleyGeo, 0x2e3748, { outline: false, castShadow: false });
          wheel.castShadow = false;
          wheel.receiveShadow = false;
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(px + side, topY + 0.04, -18);
          decor.add(wheel);
        }
      }
    }
    if (cabinX !== undefined) {
      const cx = toX(cabinX);
      const cy = terrainAt(cabinX) + nearHeight(cabinX) + 0.42;
      const cabin = new THREE.Group();
      const bodyGeo = new THREE.BoxGeometry(1.15, 0.82, 0.86);
      const roofGeo = new THREE.ConeGeometry(0.92, 0.55, 4);
      const winGeo = new THREE.BoxGeometry(0.36, 0.24, 0.04);
      const chimneyGeo = new THREE.BoxGeometry(0.14, 0.45, 0.14);
      extraGeos.push(bodyGeo, roofGeo, winGeo, chimneyGeo);
      if (mg.landmarkStyle === 'volcanic') {
        // Obsidian caldera shrine sanctuary with glowing magma brazier instead of an alpine log cabin.
        const body = part(bodyGeo, 0x3d3540, { outline: false, castShadow: false });
        const roof = part(roofGeo, 0x2a232e, { outline: false, castShadow: false });
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.72;
        const glowWin = new THREE.Mesh(winGeo, toon(0xff7e28, { emissive: 0xff5214 }));
        glowWin.position.set(0.05, 0.05, 0.45);
        cabin.add(body, roof, glowWin);
        this.cabinSmokeOrigin.set(cx, cy + 1.05, -25.1);
      } else if (mg.landmarkStyle === 'desert') {
        // Carved sandstone desert oasis pavilion with gilded cupola.
        const body = part(bodyGeo, 0xd4965b, { outline: false, castShadow: false });
        const roof = part(roofGeo, 0xe8b84b, { outline: false, castShadow: false });
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.68;
        const glowWin = new THREE.Mesh(winGeo, toon(0xffe184, { emissive: 0xffb838 }));
        glowWin.position.set(0.05, 0.05, 0.45);
        cabin.add(body, roof, glowWin);
        this.cabinSmokeOrigin.set(cx, cy + 1.02, -25.1);
      } else {
        const body = part(bodyGeo, 0x6e4d3d, { outline: false, castShadow: false });
        const roof = part(roofGeo, mg.snowRoof ? 0xeaf6ff : 0x3d3b4c, { outline: false, castShadow: false });
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.67;
        const windowMesh = new THREE.Mesh(winGeo, toon(0xffd26a, { emissive: 0xffb340 }));
        windowMesh.position.set(0.05, 0.05, 0.45);
        const chimney = part(chimneyGeo, 0x555264, { outline: false, castShadow: false });
        chimney.position.set(-0.32, 0.86, -0.12);
        cabin.add(body, roof, windowMesh, chimney);
        this.cabinSmokeOrigin.set(cx - 0.32, cy + 1.08, -25.1);
      }
      cabin.position.set(cx, cy, -25.2);
      cabin.rotation.y = -0.22;
      decor.add(cabin);
    }
    this.decorGroup = this.addBaked(decor, 48);
    this.decorGroup.name = 'midgroundDecor';
    this.decorGroup.visible = this.quality !== 'low';
    coneBot.dispose();
    coneTop.dispose();
    trunkGeo.dispose();
    palmTrunkGeo.dispose();
    palmLeafGeo.dispose();
    cragGeo.dispose();
    butteGeo.dispose();
    for (const geo of extraGeos) geo.dispose();

    if (cable && cable.x2 > cable.x1) {
      const car = new THREE.Group();
      const hangerGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4);
      const cabGeo = new THREE.BoxGeometry(0.56, 0.36, 0.38);
      const glowGeo = new THREE.PlaneGeometry(0.34, 0.16);
      const hanger = part(hangerGeo, 0x3d4656, { outline: false, castShadow: false });
      hanger.position.y = 0.25;
      hanger.castShadow = false;
      hanger.receiveShadow = false;
      const cab = part(cabGeo, 0x414c60, { outline: false, castShadow: false });
      cab.position.y = -0.1;
      cab.castShadow = false;
      cab.receiveShadow = false;
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffdf8a, side: THREE.DoubleSide });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.set(0, -0.08, 0.2);
      car.add(hanger, cab, glow);
      this.decorGroup.add(car);
      this.cableCar = car;
      this.disposables.push(() => {
        hangerGeo.dispose();
        cabGeo.dispose();
        glowGeo.dispose();
        glowMat.dispose();
      });
    }
    if (cabinX !== undefined && this.decorGroup) {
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
      this.decorGroup.add(smoke);
      this.cabinSmoke = smoke;
      this.disposables.push(
        () => smokeGeo.dispose(),
        () => smokeMat.dispose(),
        () => smoke.dispose(),
      );
    }

    if (mg.waterfallKind === 'lava') {
      const puffGeo = new THREE.SphereGeometry(0.68, 7, 5);
      const puffMat = new THREE.MeshToonMaterial({
        color: 0x453b42,
        emissive: 0xb04818,
        emissiveIntensity: 0.42,
        gradientMap: toonRamp,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      const puff = new THREE.InstancedMesh(puffGeo, puffMat, VOLCANO_PUFF_COUNT);
      puff.name = 'volcanoPuff';
      puff.frustumCulled = false;
      puff.castShadow = false;
      puff.receiveShadow = false;
      puff.count = 0;
      puff.visible = false;
      const puffSimX = THREE.MathUtils.clamp(
        biomes.alpineX + (sim.level.summitX - biomes.alpineX) * 0.42,
        minDomain + 800,
        maxDomain - 400,
      );
      const coneTopY = terrainAt(puffSimX) + farHeight(puffSimX) + 5.6;
      // Anchor an actual 3D silhouetted midground volcano cone directly beneath the eruption puff!
      const coneGeo = new THREE.CylinderGeometry(2.2, 8.8, 12.5, 9);
      const coneMat = toon(0x3a2b38);
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      coneMesh.position.set(toX(puffSimX), coneTopY - 6.2, -46.4);
      const glowRimGeo = new THREE.CylinderGeometry(2.0, 2.25, 0.65, 9);
      const glowRimMat = new THREE.MeshBasicMaterial({ color: 0xff6e24 });
      const glowRim = new THREE.Mesh(glowRimGeo, glowRimMat);
      glowRim.position.set(toX(puffSimX), coneTopY - 0.15, -46.2);
      this.group.add(coneMesh, glowRim);
      this.disposables.push(
        () => coneGeo.dispose(),
        () => glowRimGeo.dispose(),
        () => glowRimMat.dispose(),
      );
      this.volcanoPuffOrigin.set(toX(puffSimX), coneTopY + 0.25, -46);
      this.group.add(puff);
      this.volcanoPuff = puff;
      this.volcanoPuffMat = puffMat;
      this.disposables.push(
        () => puffGeo.dispose(),
        () => puffMat.dispose(),
        () => puff.dispose(),
      );
    }

    if (waterfallX !== undefined)
      this.buildWaterfall(
        waterfallX,
        terrainAt(waterfallX) + nearHeight(waterfallX) - 0.05,
        mg.waterfallTint,
        mg.waterfallKind,
        sim.level.midground?.waterfallStyle ?? 'cliff',
      );
    if (towerX !== undefined)
      this.buildLookoutTower(towerX, terrainAt(towerX) + nearHeight(towerX) + 0.35, mg.landmarkStyle);
    this.buildCloudSea(sim.level.summitX - 700, Math.max(sim.level.summitX + 900, maxDomain - 150), terrainAt, r);
  }

  private buildWaterfall(
    waterfallX: number,
    crestY: number,
    tint = 0x6bc7e6,
    kind: 'water' | 'lava' = 'water',
    style: 'meadow' | 'cliff' = 'cliff',
  ) {
    const x = toX(waterfallX);
    const meadow = style === 'meadow' && kind === 'water';
    const height = meadow ? 3.5 : 4.35;
    const lava = kind === 'lava';
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.waterfallTime,
        uBase: { value: new THREE.Color(tint) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: lava
        ? /* glsl */ `
        uniform float uTime;
        uniform vec3 uBase;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          float flowA = sin(vUv.x * 16.0 + sin(vUv.y * 7.0 + uTime * 2.4)) * 0.5 +
                        sin(vUv.y * 10.0 + uTime * 2.8) * 0.5;
          float flowB = cos(vUv.x * 22.0 - 1.2) * 0.5 + sin(vUv.y * 14.0 + uTime * 3.6 + 0.9) * 0.5;
          float centerHot = 1.0 - abs(vUv.x - 0.5) * 1.85;
          float core = clamp(smoothstep(0.25, 0.88, max(flowA, flowB) * 0.7 + centerHot * 0.55), 0.0, 1.0);
          float fadeBot = smoothstep(0.0, 0.14, vUv.y);
          vec3 darkCrust = vec3(0.24, 0.09, 0.09);
          vec3 brightCore = vec3(1.0, 0.86, 0.30);
          vec3 col = mix(darkCrust, uBase, clamp(0.45 + centerHot * 0.55 + flowA * 0.25, 0.0, 1.0));
          col = mix(col, brightCore, core * 0.88);
          float alpha = edge * fadeBot * (0.86 + core * 0.14);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`
        : /* glsl */ `
        uniform float uTime;
        uniform vec3 uBase;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float streakA = smoothstep(0.68, 0.9, sin(vUv.x * 26.0) * 0.5 + sin(vUv.y * 12.0 + uTime * 3.8) * 0.5);
          float streakB = smoothstep(0.75, 0.95, sin(vUv.x * 19.0 + 1.9) * 0.5 + sin(vUv.y * 18.0 + uTime * 5.2 + 1.1) * 0.5);
          float topFoam = smoothstep(0.9, 1.0, vUv.y);
          float fadeBot = smoothstep(0.0, 0.14, vUv.y);
          float foam = clamp(max(max(streakA, streakB) * 0.85, topFoam), 0.0, 1.0);
          vec3 baseCol = mix(uBase, vec3(0.94, 0.99, 1.0), foam);
          float alpha = edge * fadeBot * (0.72 + foam * 0.2);
          gl_FragColor = vec4(baseCol, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const ribbonGeo = new THREE.PlaneGeometry(meadow ? 1.05 : 1.35, height);
    const ribbon = new THREE.Mesh(ribbonGeo, mat);
    ribbon.position.set(x, crestY - height * 0.5 - (meadow ? 0.35 : 0.12), -22.75);
    this.group.add(ribbon);
    this.disposables.push(
      () => ribbonGeo.dispose(),
      () => mat.dispose(),
    );

    // Rocky cliff spillway shoulders & backing. Meadow waterfalls use terraced mossy banks + feeder brook + plunge pool
    // instead of a vertical dark cliff slab so they read naturally nestled into Sunny Foothills' rolling ridge.
    const ledgeGroup = new THREE.Group();
    const rockCol = lava ? 0x3a2e38 : meadow ? 0x6f7c78 : 0x4b6a82;
    const bluffDark = lava ? 0x2b222a : 0x325069;
    const shoulderGeo = new THREE.DodecahedronGeometry(0.75, 0);
    if (meadow) {
      const grassBankMat = toon(0x639856);
      const rockMat = toon(rockCol);
      const brookGeo = new THREE.CylinderGeometry(0.58, 0.72, 0.22, 10);
      const brookMat = toon(tint);
      const brook = new THREE.Mesh(brookGeo, brookMat);
      brook.scale.set(1.35, 1, 0.85);
      brook.position.set(x, crestY - 0.3, -23.1);
      // Compact mossy rock ledges tucked gently behind the ribbon so they frame the cascade without winging outward.
      const leftBank = new THREE.Mesh(shoulderGeo, grassBankMat);
      leftBank.scale.set(1.18, 0.72, 0.92);
      leftBank.position.set(x - 0.96, crestY - 0.72, -23.16);
      leftBank.rotation.set(0.08, 0.3, 0.38);
      const rightBank = new THREE.Mesh(shoulderGeo, grassBankMat);
      rightBank.scale.set(1.22, 0.76, 0.92);
      rightBank.position.set(x + 1.0, crestY - 0.7, -23.16);
      rightBank.rotation.set(-0.06, -0.26, -0.35);
      const leftStone = new THREE.Mesh(shoulderGeo, rockMat);
      leftStone.scale.set(0.76, 0.68, 0.8);
      leftStone.position.set(x - 0.7, crestY - 0.62, -22.92);
      leftStone.rotation.set(0.12, 0.6, 0.22);
      const rightStone = new THREE.Mesh(shoulderGeo, rockMat);
      rightStone.scale.set(0.72, 0.62, 0.78);
      rightStone.position.set(x + 0.72, crestY - 0.6, -22.92);
      rightStone.rotation.set(-0.1, 1.3, -0.18);
      // Shallow recessed rock bed tucked tightly behind the ribbon (no tall doorway slab).
      const bedGeo = new THREE.BoxGeometry(1.45, height - 0.35, 0.55);
      const bed = new THREE.Mesh(bedGeo, toon(0x4b6a7a));
      bed.position.set(x, crestY - height * 0.5 - 0.35, -23.22);
      // Turquoise plunge pool & foam rim nestled cleanly beneath the base mist.
      const poolGeo = new THREE.CylinderGeometry(1.55, 1.35, 0.28, 12);
      const pool = new THREE.Mesh(poolGeo, brookMat);
      pool.scale.set(1.2, 1, 0.75);
      pool.position.set(x, crestY - height - 0.28, -22.55);
      const foamGeo = new THREE.RingGeometry(0.45, 0.95, 12);
      const foam = new THREE.Mesh(foamGeo, toon(0xe8fbff));
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(x, crestY - height - 0.12, -22.45);
      ledgeGroup.add(leftBank, rightBank, leftStone, rightStone, bed, brook, pool, foam);
      this.addBaked(ledgeGroup, 64);
      shoulderGeo.dispose();
      brookGeo.dispose();
      bedGeo.dispose();
      poolGeo.dispose();
      foamGeo.dispose();
    } else {
      const lipGeo = new THREE.BoxGeometry(1.65, 0.36, 0.7);
      const bluffGeo = new THREE.BoxGeometry(2.6, height + 2.4, 0.9);
      const bluff = new THREE.Mesh(bluffGeo, toon(bluffDark));
      bluff.position.set(x, crestY - height * 0.5 - 0.95, -23.38);
      const leftRock = new THREE.Mesh(shoulderGeo, toon(rockCol));
      leftRock.scale.set(1.25, 0.9, 0.85);
      leftRock.position.set(x - 0.95, crestY - 0.12, -22.92);
      leftRock.rotation.set(0.1, 0.4, 0.18);
      const rightRock = new THREE.Mesh(shoulderGeo, toon(rockCol));
      rightRock.scale.set(1.3, 0.95, 0.85);
      rightRock.position.set(x + 0.98, crestY - 0.08, -22.92);
      rightRock.rotation.set(-0.08, 1.1, -0.15);
      const backLip = new THREE.Mesh(lipGeo, toon(bluffDark));
      backLip.position.set(x, crestY - 0.14, -23.08);
      ledgeGroup.add(bluff, leftRock, rightRock, backLip);
      this.addBaked(ledgeGroup, 64);
      shoulderGeo.dispose();
      lipGeo.dispose();
      bluffGeo.dispose();
    }

    // Merge the 4 base mist puffs into one draw call.
    const mistGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.SphereGeometry(0.45, 7, 5);
      g.scale(1.15, 0.72, 1);
      g.translate((i - 1.5) * 0.42, 0, (i % 2) * 0.18);
      mistGeos.push(g);
    }
    const mergedMist = mergeGeometries(mistGeos, false);
    for (const g of mistGeos) g.dispose();
    if (mergedMist) {
      mergedMist.computeBoundingBox();
      mergedMist.computeBoundingSphere();
      const mistMat = new THREE.MeshToonMaterial({
        color: lava ? 0xd9a082 : 0xebf7ff,
        emissive: lava ? 0x8a3818 : 0x000000,
        emissiveIntensity: lava ? 0.5 : 0,
        gradientMap: toonRamp,
        transparent: true,
        opacity: lava ? 0.54 : 0.48,
        depthWrite: false,
      });
      this.mistMesh = new THREE.Mesh(mergedMist, mistMat);
      this.mistBaseY = crestY - height + 0.35;
      this.mistMesh.position.set(x, this.mistBaseY, -22.5);
      this.group.add(this.mistMesh);
      this.disposables.push(
        () => mergedMist.dispose(),
        () => mistMat.dispose(),
      );
    }
  }

  private buildLookoutTower(towerX: number, crestY: number, landmarkStyle: LandmarkStyle = 'alpine') {
    const tower = new THREE.Group();
    if (landmarkStyle === 'desert') {
      // Tall sandstone temple obelisk spire with gleaming golden pyramidion.
      const shaftGeo = new THREE.CylinderGeometry(0.32, 0.56, 3.6, 4);
      const capGeo = new THREE.ConeGeometry(0.42, 0.85, 4);
      const shaft = new THREE.Mesh(shaftGeo, toon(0xd4965b));
      shaft.position.y = 1.8;
      shaft.rotation.y = Math.PI / 4;
      const cap = new THREE.Mesh(capGeo, toon(0xffcf4d, { emissive: 0x6b4208 }));
      cap.position.y = 4.0;
      cap.rotation.y = Math.PI / 4;
      tower.add(shaft, cap);
      tower.position.set(toX(towerX), crestY - 0.35, -27);
      this.addBaked(tower, 100);
      shaftGeo.dispose();
      capGeo.dispose();
      return;
    }
    if (landmarkStyle === 'volcanic') {
      // Basalt caldera watch-shrine beacon with glowing magma lantern.
      const baseGeo = new THREE.CylinderGeometry(0.45, 0.72, 2.2, 6);
      const lanternGeo = new THREE.OctahedronGeometry(0.44, 0);
      const capGeo = new THREE.ConeGeometry(0.86, 0.65, 6);
      const base = new THREE.Mesh(baseGeo, toon(0x3a323d));
      base.position.y = 1.1;
      const lantern = new THREE.Mesh(lanternGeo, toon(0xff8428, { emissive: 0xff5a12 }));
      lantern.position.y = 2.45;
      const cap = new THREE.Mesh(capGeo, toon(0x28222c));
      cap.position.y = 3.05;
      tower.add(base, lantern, cap);
      tower.position.set(toX(towerX), crestY - 0.35, -27);
      this.addBaked(tower, 100);
      baseGeo.dispose();
      lanternGeo.dispose();
      capGeo.dispose();
      return;
    }
    const wood = toon(0x6d5244);
    const roofMat = toon(0x88483c);
    const winMat = toon(0xffd26a, { emissive: 0xffb340 });

    const legGeo = new THREE.BoxGeometry(0.14, 1.9, 0.14);
    const footGeo = new THREE.BoxGeometry(0.32, 0.24, 0.32);
    const braceGeo = new THREE.BoxGeometry(1.22, 0.08, 0.08);
    const deckGeo = new THREE.BoxGeometry(1.5, 0.12, 1.5);
    const cabinGeo = new THREE.BoxGeometry(1.1, 0.92, 1.1);
    const winGeo = new THREE.BoxGeometry(0.76, 0.34, 1.14);
    const roofGeo = new THREE.ConeGeometry(1.06, 0.65, 4);
    const footMat = toon(0x5d6166);
    for (const [lx, lz] of [
      [-0.45, -0.45],
      [0.45, -0.45],
      [-0.45, 0.45],
      [0.45, 0.45],
    ]) {
      const leg = new THREE.Mesh(legGeo, wood);
      leg.position.set(lx, 0.65, lz);
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(lx, -0.18, lz);
      tower.add(leg, foot);
    }
    // Diagonal X-bracing across the front/back and side faces so stilts read anchored to the crest.
    for (const [z, ry, ang] of [
      [0.45, 0, 0.72],
      [0.45, 0, -0.72],
      [-0.45, 0, 0.72],
      [-0.45, 0, -0.72],
      [0.45, Math.PI / 2, 0.72],
      [-0.45, Math.PI / 2, -0.72],
    ] as const) {
      const b = new THREE.Mesh(braceGeo, wood);
      b.position.set(ry === 0 ? 0 : z, 0.78, ry === 0 ? z : 0);
      b.rotation.set(0, ry, ang);
      tower.add(b);
    }
    const deck = new THREE.Mesh(deckGeo, wood);
    deck.position.y = 1.6;
    const cabin = new THREE.Mesh(cabinGeo, wood);
    cabin.position.y = 2.1;
    const windowMesh = new THREE.Mesh(winGeo, winMat);
    windowMesh.position.y = 2.22;
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 2.86;
    roof.rotation.y = Math.PI / 4;
    tower.add(deck, cabin, windowMesh, roof);

    tower.position.set(toX(towerX), crestY - 0.35, -27);
    tower.rotation.y = -0.28;
    // Merge static tower parts by material.
    this.addBaked(tower, 100);
    legGeo.dispose();
    footGeo.dispose();
    braceGeo.dispose();
    deckGeo.dispose();
    cabinGeo.dispose();
    winGeo.dispose();
    roofGeo.dispose();
  }

  private buildCloudSea(fromXSim: number, toXSim: number, terrainAt: (sx: number) => number, r: () => number) {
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
      const mesh = new THREE.Mesh(merged, this.cloudSeaMat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.disposables.push(() => merged.dispose());
      return mesh;
    };

    // Two batched parallax cloud layers seated cleanly in the valley gaps between nearBand (-27) and farBand (-48) so they never slice through ridge geometry.
    this.nearClouds = buildLayer(8, -33.5, 4, 1.55, 0.85);
    this.farClouds = buildLayer(8, -41.5, 4, 2.85, 1.15);
    this.group.add(this.nearClouds, this.farClouds);
  }

  applyAtmosphere(a: Atmosphere) {
    const fogPull = 0.25 + 0.2 * a.climb;
    this.nearMat.color.setRGB(1, 1, 1).lerp(a.fog, fogPull);
    this.farMat.color.setRGB(1, 1, 1).lerp(a.fog, fogPull + 0.12);
    this.cloudSeaMat.color.copy(a.cloud);
    this.cloudSeaMat.emissive.copy(a.cloudGlow);
  }

  update(_dt: number, t: number) {
    this.waterfallTime.value = t;
    if (this.mistMesh) {
      const pulse = 0.92 + 0.14 * Math.sin(t * 2.2);
      this.mistMesh.scale.set(pulse, 0.85 + 0.25 * Math.cos(t * 1.9), 1);
      this.mistMesh.position.y = this.mistBaseY + Math.sin(t * 1.7) * 0.08;
    }
    if (this.nearClouds) this.nearClouds.position.x = Math.sin(t * 0.08) * 1.8;
    if (this.farClouds) this.farClouds.position.x = Math.cos(t * 0.06) * 2.4;
    if (this.cableCar && this.quality !== 'low') {
      const u = 0.5 - 0.5 * Math.cos(t * 0.065 + 0.4);
      this.cableCar.position.set(
        THREE.MathUtils.lerp(this.cableFrom.x, this.cableTo.x, u),
        THREE.MathUtils.lerp(this.cableFrom.y, this.cableTo.y, u) - 0.22,
        this.cableFrom.z,
      );
      this.cableCar.rotation.z = Math.sin(t * 1.1) * 0.05;
    }
    if (this.cabinSmoke && this.quality !== 'low') {
      const count = this.cabinSmoke.count;
      for (let i = 0; i < 5; i++) {
        const u = (t * 0.13 + i / 5) % 1;
        _smokePos.set(
          this.cabinSmokeOrigin.x + Math.sin(u * 4.2 + i) * 0.08 + u * 0.22,
          this.cabinSmokeOrigin.y + u * 1.85,
          this.cabinSmokeOrigin.z + Math.cos(u * 3.4 + i) * 0.05,
        );
        _smokeScale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (0.55 + u * 1.1)));
        _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
        this.cabinSmoke.setMatrixAt(i, _smokeMat);
      }
      if (count !== 5) this.cabinSmoke.count = 5;
      this.cabinSmoke.instanceMatrix.needsUpdate = true;
    }
    if (this.volcanoPuff && this.volcanoPuffMat) {
      const allowed = this.quality !== 'low' && !this.reducedMotion;
      const cycleT = ((t % VOLCANO_PUFF_PERIOD) + VOLCANO_PUFF_PERIOD) % VOLCANO_PUFF_PERIOD;
      const active = allowed && cycleT < VOLCANO_PUFF_LIFE;
      this.volcanoPuff.visible = active;
      if (active) {
        const u = cycleT / VOLCANO_PUFF_LIFE;
        this.volcanoPuffMat.opacity = Math.sin(u * Math.PI) * 0.56;
        for (let i = 0; i < VOLCANO_PUFF_COUNT; i++) {
          const delay = (i / VOLCANO_PUFF_COUNT) * 0.28;
          const lu = THREE.MathUtils.clamp((u - delay) / (1 - delay), 0, 1);
          const spread = (i - (VOLCANO_PUFF_COUNT - 1) * 0.5) * 0.65;
          _smokePos.set(
            this.volcanoPuffOrigin.x + spread * (0.4 + lu * 1.9) + lu * 2.8,
            this.volcanoPuffOrigin.y + lu * (5.6 + (i % 3) * 1.1),
            this.volcanoPuffOrigin.z + ((i % 2) - 0.5) * 1.2,
          );
          const s = Math.max(0.01, Math.sin(lu * Math.PI) * (0.75 + lu * 2.1) * (0.85 + (i % 3) * 0.18));
          _smokeScale.setScalar(s);
          _smokeMat.compose(_smokePos, _smokeQuat, _smokeScale);
          this.volcanoPuff.setMatrixAt(i, _smokeMat);
        }
        this.volcanoPuff.count = VOLCANO_PUFF_COUNT;
        this.volcanoPuff.instanceMatrix.needsUpdate = true;
      } else {
        this.volcanoPuff.count = 0;
      }
    }
  }

  dispose() {
    this.clearStatic();
    this.nearMat.dispose();
    this.farMat.dispose();
    this.cloudSeaMat.dispose();
    this.group.removeFromParent();
  }
}
