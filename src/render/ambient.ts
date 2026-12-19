import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { biomeBlend } from './biomes';
import { fromX, toX, toY } from './coords';
import { toon } from './materials';

const PARTICLE_COUNT = 110;
const MEADOW_MOTE = new THREE.Color(0xfff6c4);
const ALPINE_WISP = new THREE.Color(0xd8c882);
const RIDGE_SPINDRIFT = new THREE.Color(0xf2f8ff);
const BIRD_BASE = new THREE.Color(0x303b52);

function softCircleTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Butterfly {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
}

interface Bird {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  offsetX: number;
  baseYOffset: number;
  z: number;
  speed: number;
  phase: number;
}

/**
 * Lightweight living-world ambience: biome-adaptive pollen/wisps/spindrift,
 * meadow butterflies, distant gliding valley birds, and rising base-camp smoke.
 */
export class AmbientLife {
  private group = new THREE.Group();
  private driftPos = new THREE.BufferAttribute(new Float32Array(PARTICLE_COUNT * 3), 3);
  private driftMat = new THREE.PointsMaterial({
    size: 0.19,
    map: softCircleTexture(),
    alphaTest: 0.04,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    color: MEADOW_MOTE.getHex(),
  });
  private driftPoints: THREE.Points;
  private driftPhase = 0;

  private butterflies: Butterfly[] = [];
  private birds: Bird[] = [];
  private birdMat = new THREE.MeshBasicMaterial({ color: BIRD_BASE.getHex(), side: THREE.DoubleSide });
  private smokePuffs: THREE.Mesh[] = [];
  private smokeOrigin = new THREE.Vector3();

  constructor(scene: THREE.Scene, sim: Sim) {
    // 1) Single-draw-call biome-adaptive ambient particles wrapped in camera space.
    const driftGeo = new THREE.BufferGeometry();
    driftGeo.setAttribute('position', this.driftPos);
    this.driftPoints = new THREE.Points(driftGeo, this.driftMat);
    this.driftPoints.frustumCulled = false;
    this.group.add(this.driftPoints);

    // 2) Meadow cartoon butterflies around flower patches.
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.11, 0.13, 0.16, 0.02);
    wingShape.quadraticCurveTo(0.12, -0.09, 0, -0.02);
    const wingGeo = new THREE.ShapeGeometry(wingShape);
    const colors = [0xfff3b0, 0x9ce2ff, 0xffb48a];
    const spots: [number, number][] = [
      [240, -1.9],
      [640, -2.6],
      [1230, -1.7],
      [1380, -3.1],
      [1680, -2.2],
      [2060, -2.8],
    ];
    spots.forEach(([sx, z], i) => {
      const mat = toon(colors[i % colors.length]).clone();
      mat.side = THREE.DoubleSide;
      const g = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeo, mat);
      wingL.rotation.y = Math.PI;
      const wingR = new THREE.Mesh(wingGeo, mat);
      g.add(wingL, wingR);
      const baseX = toX(sx);
      const baseY = toY(sim.terrain.heightAt(sx)) + 0.95 + (i % 3) * 0.25;
      g.position.set(baseX, baseY, z);
      g.rotation.y = 0.4;
      this.butterflies.push({ group: g, wingL, wingR, baseX, baseY, baseZ: z, phase: i * 1.37 });
      this.group.add(g);
    });

    // 3) Distant gliding mountain birds high in the valley/alpine sky.
    const birdWing = new THREE.BufferGeometry();
    birdWing.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 1.15, 0.18, 0.15, 0.55, -0.1, -0.22], 3),
    );
    birdWing.computeVertexNormals();
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const wingL = new THREE.Mesh(birdWing, this.birdMat);
      wingL.scale.x = -1;
      const wingR = new THREE.Mesh(birdWing, this.birdMat);
      g.add(wingL, wingR);
      g.scale.setScalar(0.85 + (i % 3) * 0.22);
      this.birds.push({
        group: g,
        wingL,
        wingR,
        offsetX: i * 16,
        baseYOffset: 7.5 + (i % 3) * 2.4,
        z: -85 - i * 5.0,
        speed: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.5),
        phase: i * 1.9,
      });
      this.group.add(g);
    }

    // 4) Rising base-camp campfire smoke (6 pooled shared-geometry puffs, zero leaks).
    const fireX = sim.level.start.x - 85;
    this.smokeOrigin.set(toX(fireX), toY(sim.terrain.heightAt(fireX)) + 0.72, -2.1);
    const smokeGeo = new THREE.SphereGeometry(0.18, 7, 5);
    const smokeMat = new THREE.MeshToonMaterial({
      color: 0xeaf0f5,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      this.smokePuffs.push(puff);
      this.group.add(puff);
    }

    scene.add(this.group);
  }

  applyAtmosphere(a: Atmosphere) {
    this.birdMat.color.copy(BIRD_BASE).lerp(a.fog, 0.42 + 0.25 * a.climb);
  }

  update(center: THREE.Vector3, dt: number, t: number) {
    const sx = fromX(center.x);
    const { alpine, ridge } = biomeBlend(sx);

    // Biome-adaptive particle drift colour, size, and velocity.
    this.driftMat.color.copy(MEADOW_MOTE).lerp(ALPINE_WISP, alpine).lerp(RIDGE_SPINDRIFT, ridge);
    this.driftMat.size = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.19, 0.16, alpine), 0.22, ridge);
    this.driftMat.opacity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.68, 0.58, alpine), 0.78, ridge);
    const windSpeedX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.55, -3.2, alpine), -7.6, ridge);
    const windSpeedY = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.28, -0.35, alpine), -1.1, ridge);
    this.driftPhase += dt;

    this.driftPoints.position.copy(center);
    const wrap = THREE.MathUtils.euclideanModulo;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const speedMul = 0.7 + (i % 7) * 0.12;
      const x = wrap(i * 4.71 - center.x + this.driftPhase * windSpeedX * speedMul + Math.sin(t + i) * 0.35, 38) - 19;
      const y = wrap(i * 3.13 - center.y + this.driftPhase * windSpeedY * speedMul + Math.cos(t * 1.1 + i) * 0.3, 14) - 6.5;
      const z = ridge > 0.4 ? -1.5 + ((i * 19) % 31) * 0.1 : -2.6 + ((i * 13) % 42) * 0.1;
      this.driftPos.setXYZ(i, x, y, z);
    }
    this.driftPos.needsUpdate = true;

    // Meadow butterflies fluttering in figure-8s (culled when far off-screen).
    for (const b of this.butterflies) {
      b.group.visible = Math.abs(b.baseX - center.x) < 18;
      if (!b.group.visible) continue;
      const p = t * 1.45 + b.phase;
      b.group.position.set(
        b.baseX + Math.sin(p) * 0.65,
        b.baseY + Math.sin(p * 2) * 0.24,
        b.baseZ + Math.cos(p) * 0.28,
      );
      b.group.rotation.y = Math.cos(p) > 0 ? 0.25 : Math.PI - 0.25;
      const flap = Math.sin(t * 18 + b.phase) * 0.95;
      b.wingL.rotation.z = -flap;
      b.wingR.rotation.z = flap;
    }

    // Gliding valley birds wrapping smoothly around camera X.
    const showBirds = 1 - THREE.MathUtils.smoothstep(sx, 5000, 6100);
    for (const bird of this.birds) {
      bird.group.visible = showBirds > 0.05;
      if (!bird.group.visible) continue;
      const x = center.x + (wrap(bird.offsetX + t * bird.speed - center.x, 76) - 38);
      const y = center.y + bird.baseYOffset + Math.sin(t * 0.7 + bird.phase) * 0.65;
      bird.group.position.set(x, y, bird.z);
      const flap = Math.sin(t * 4.5 + bird.phase) * 0.45;
      bird.wingL.rotation.z = -flap;
      bird.wingR.rotation.z = flap;
    }

    // Rising base-camp smoke puffs looping cleanly (hidden past base camp).
    const showSmoke = sx < 650;
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const puff = this.smokePuffs[i];
      puff.visible = showSmoke;
      if (!showSmoke) continue;
      const u = (t * 0.34 + i / this.smokePuffs.length) % 1;
      const scale = Math.sin(u * Math.PI) * (0.65 + u * 1.75);
      puff.scale.setScalar(Math.max(0.001, scale));
      puff.position.set(
        this.smokeOrigin.x + Math.sin(t * 1.4 + i * 1.1) * 0.22 + u * 0.55,
        this.smokeOrigin.y + u * 3.1,
        this.smokeOrigin.z + Math.cos(t * 1.1 + i) * 0.08,
      );
    }
  }
}
