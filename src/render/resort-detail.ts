import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import type { WinterRun } from '../sim/winter';
import { resort } from '../sim/levels/resort';

// Cache one cutaway per authored gap. The same rock faces survive retries and level switches.
const cuts = new Map<string, THREE.BufferGeometry>();
const ice = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
const hash = (i: number) => THREE.MathUtils.euclideanModulo(Math.sin(i * 71.13 + 3) * 1731, 1);
type Point = [number, number, number];

export function glacier(pit: THREE.Group, span: number, left: number, right: number) {
  const key = [span, left, right].join('/');
  let geo = cuts.get(key);
  if (!geo) {
    const positions: number[] = [], colors: number[] = [];
    const triangle = (a: Point, b: Point, c: Point, tint: number, light = 1) => {
      positions.push(...a, ...b, ...c);
      const col = new THREE.Color(tint).multiplyScalar(light);
      for (const point of [a, b, c]) {
        const shade = THREE.MathUtils.clamp(point[1] / 225, .12, 1);
        colors.push(col.r * shade, col.g * shade, col.b * shade);
      }
    };
    // A recessed blue throat, dark at its base, blended gently into the glacier strata at the lips.
    const depth = Math.min(left, right);
    for (let i = 0; i < 18; i++) {
      const x = i * span / 18, end = (i + 1) * span / 18;
      const rim = (u: number) => depth - 58 - Math.min(depth * .42, span * .2) * Math.sin(Math.PI * u / 18) + hash(u) * 26;
      const midY = (u: number) => rim(u) * .48 + hash(u + 9) * 18;
      const a: Point = [x, rim(i), -134], b: Point = [end, rim(i + 1), -134];
      const m1: Point = [x, midY(i), -134], m2: Point = [end, midY(i + 1), -134];
      const c: Point = [x, 0, -134], d: Point = [end, 0, -134];
      triangle(a, b, m1, 0x3b769d, .68 + hash(i) * .28);
      triangle(m1, b, m2, 0x2c5c82, .72 + hash(i + 3) * .26);
      triangle(m1, m2, c, 0x1d3f64, .75 + hash(i + 5) * .22);
      triangle(c, m2, d, 0x142b4a);
    }
    for (const side of [1, -1]) {
      const lip = side === 1 ? left : right;
      const edge = side === 1 ? 0 : span;
      const rows = Math.ceil(lip / 62);
      const point = (i: number, j: number): Point => {
        const v = i / rows;
        const seed = i * 7 + j + side * 4;
        const width = (1 - v) * Math.min(82, span * .19) + 7 + hash(seed) * 21;
        return [edge + side * (j === 0 ? -15 : width * (j === 2 ? 1 : .65)),
          lip * v + (i > 0 && i < rows ? (hash(seed + 2) - .5) * 30 : -10),
          [81, 41, -31, -137][j]];
      };
      for (let i = 0; i < rows; i++) for (let j = 0; j < 3; j++) {
        const a = point(i, j), b = point(i, j + 1), c = point(i + 1, j), d = point(i + 1, j + 1);
        const bright = .28 + .74 * (i / rows) ** 1.8;
        const tint = i === rows - 1 ? 0x7fd4f2 : i % 4 === 2 ? 0x4189b2 : 0x326288;
        triangle(a, b, c, tint, bright * (.58 + hash(i + j) * .38));
        triangle(c, b, d, tint, bright * (.42 + hash(i - j) * .45));
        if (j === 1) triangle(c, d, [c[0], c[1] - 5, c[2] + 1], 0xaef2ff, bright * .92);
      }
      // Recess icicle anchors cleanly below the top snow lip so cones only hang downward.
      for (let i = 0; i < 11; i++) {
        const x = edge + side * (4 + hash(i) * 26);
        const y = lip - 24 - hash(i + 7) * 18;
        const z = 70 - i * 12;
        const tip: Point = [x + side * 6, y - 30 - hash(i + 3) * 90, z];
        const ridge: Point = [x, Math.min(lip - 16, y), z + 8];
        triangle([x - 8, Math.min(lip - 16, y), z], ridge, tip, 0xd8faff);
        triangle(ridge, [x + 8, Math.min(lip - 16, y), z], tip, 0x4ec3ea);
      }
    }
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    cuts.set(key, geo);
  }
  pit.add(new THREE.Mesh(geo, ice));
}

// Batch the small, moving details into a single draw. All positions are in resort pixels.
export class Spindrift {
  readonly mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.5), new THREE.MeshBasicMaterial(), 640);
  private pose = new THREE.Object3D();
  private color = new THREE.Color();
  private n = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  private add(x: number, y: number, z: number, width: number, height: number, angle: number, tint: number) {
    if (this.n >= 640) return;
    const p = this.pose;
    p.position.set(x, y, z);
    p.scale.set(width, height, Math.min(width, height));
    p.rotation.z = angle;
    p.updateMatrix();
    this.mesh.setMatrixAt(this.n, p.matrix);
    this.mesh.setColorAt(this.n++, this.color.setHex(tint));
  }

  update(sim: Sim, w: WinterRun, x: number, feet: number) {
    this.n = 0;
    const g = sim.gary, t = sim.now / 1000;
    const wave = w.wave;
    const avTelegraph = wave?.state === 'telegraph' ? wave.telegraphProgress : 0;
    const wind = w.chase ? 132 : avTelegraph > 0 ? 38 + avTelegraph * 78 : 33;
    const flakeCount = w.chase ? 128 : avTelegraph > 0.35 ? 112 : 98;
    for (let i = 0; i < flakeCount; i++) {
      const scale = 1.2 + hash(i) * (w.chase ? 3.0 : 2.6);
      const px = x + THREE.MathUtils.euclideanModulo(i * 233 + wind * t + Math.sin(i + t) * 17 - x, 1560) - 780;
      const py = -feet + THREE.MathUtils.euclideanModulo(1309 * hash(i + 11) - t * (31 + scale * 14) + feet, 820) - 410;
      this.add(px, py, i % 6 ? -75 : 94, scale, scale * (w.chase ? 1.7 : 1.4), w.chase ? .62 : .43, 0xffffff);
    }
    // Broken sugar crust on the banks and long glints following the grain of the ice.
    const start = Math.floor(x / 21);
    for (let i = start - 40; i <= start + 40; i++) {
      const px = i * 21 + hash(i) * 16;
      if (w.overLake(px) || resort.gaps.some(([a, b]) => px > a - 15 && px < b + 15)) continue;
      const y = -sim.heightAt(px), slope = -sim.slopeAt(px);
      const powder = sim.terrain.isPowderAt(px), frozen = sim.terrain.isIceAt(px) && !powder;
      const size = hash(i + 4);
      if (frozen) {
        this.add(px, y + 2, 32 + size * 28, 16 + size * 40, 3, slope, i % 3 ? 0xffffff : 0x48c2ec);
        this.add(px, y + 2, -22, 39, 2, slope, 0x84d6f7);
        if (i % 4 === 0) {
          const sparkle = Math.max(0, Math.sin(t * 3 + i)) ** 10;
          this.add(px, y + 4, 45, 3, 22 * sparkle, .25, 0xffffff);
          this.add(px, y + 4, 45, 13 * sparkle, 2, .25, 0xffffff);
        }
      } else {
        // Subtle windswept snow-drift grain streaks & occasional crisp snow sparkles (no bumpy blobs).
        if (i % 2 === 0) {
          const wLen = (powder ? 26 : 18) + size * 20;
          const hStrip = powder ? 4.2 : 2.6;
          this.add(px, y + 1.5, -36 + size * 14, wLen, hStrip, slope, 0xf8feff);
        }
        if (i % 5 === 0) {
          const sparkle = Math.max(0, Math.sin(t * 2.4 + i * 1.7)) ** 12;
          if (sparkle > .08) {
            this.add(px, y + 3, 42, 2.5, 16 * sparkle, .2, 0xffffff);
            this.add(px, y + 3, 42, 11 * sparkle, 2, .2, 0xffffff);
          }
        }
      }
    }
    const speed = Math.abs(g.body.velocity.x);
    const gradient = Math.sin(sim.slopeAt(x));
    const brake = sim.now < w.brakingUntil || sim.now < w.carveUntil;
    const landing = (sim.now - w.landedAt) / 440;
    if (g.alive && w.ride && w.ride !== 'chair' && (g.grounded(sim.now) || landing < 1)) {
      for (let i = 0; i < 58; i++) {
        const burst = landing < 1 && i % 2 === 0;
        const age = burst ? landing : (t * 2.6 + hash(i)) % 1;
        const size = (1 - age) * (4 + hash(i + 7) * 16);
        const dx = burst ? (i % 4 ? -1 : 1) * age * 116 : -28 - age * speed * 15;
        const height = (burst || brake ? 91 : 35) * hash(i + 2) * 4 * age * (1 - age);
        this.add(x + dx, -feet + height - dx * gradient, i % 3 ? -18 : 22,
          size * 1.6, size, age * 3, i % 3 ? 0xffffff : 0xb9e8ff);
      }
    }
    // Powder kicked into the air where the collapsing shelf meets the wind.
    for (const [a, b] of resort.gaps) {
      if (a === resort.river.x || x < a - 600 || x > b + 600) continue;
      const rim = -sim.heightAt(a - 12);
      for (let i = 0; i < 22; i++) {
        const u = (hash(i + a) + t * .6) % 1;
        const r = (1 - u) * (3 + hash(i) * 7);
        this.add(a + u * (24 + hash(i + 7) * 60), rim - 12 - u * u * 178, 33, r, r, u, 0xc1f6ff);
      }
    }
    if (wave?.state === 'flowing') for (let i = 0; i < 90; i++) {
      const age = (hash(i) + t * .91) % 1;
      const px = wave.frontX - hash(i + 2) * 395 + age * 145;
      const r = (1 - age) * (7 + hash(i + 3) * 36);
      this.add(px, -wave.flowY(px) + age * (145 + hash(i + 11) * 250), -8, r, r, age * 6, 0xf4fbff);
    } else if (wave?.state === 'dissipated' && Number.isFinite(wave.dissipatedAt)) {
      const dissAge = t - wave.dissipatedAt / 1000;
      if (dissAge >= 0 && dissAge < 2.8) {
        const u = dissAge / 2.8;
        const fade = 1 - u * u;
        // Towering vertical crevasse powder geyser + billowing runout snow-cloud payoff!
        for (let i = 0; i < 110; i++) {
          const isGeyser = i < 42;
          if (isGeyser) {
            const gU = Math.min(1, dissAge / 1.9);
            const gFade = Math.max(0, 1 - gU * gU);
            const px = wave.frontX - 180 + (hash(i + 4) - 0.5) * (190 + gU * 240);
            const lift = (1 - Math.exp(-dissAge * 2.6)) * (240 + hash(i + 9) * 310) - gU * gU * 115;
            const r = gFade * (14 + hash(i + 6) * 44) * (0.75 + gU * 0.75);
            if (r > 0.8) {
              this.add(px, -wave.flowY(wave.frontX) + lift, -28 + (i % 3 - 1) * 26,
                r * 1.15, r * 1.25, gU * 5 + i, i % 3 ? 0xf6fdff : 0xc6eeff);
            }
          } else {
            const spread = (hash(i + 2) - .55) * 460 + dissAge * (55 + hash(i + 5) * 95);
            const px = wave.frontX + spread;
            const loft = (1 - Math.exp(-dissAge * 1.6)) * (115 + hash(i + 11) * 235) - u * u * 75;
            const r = fade * (8 + hash(i + 3) * 38) * (.85 + u * .5);
            if (r > .6) {
              this.add(px, -wave.flowY(wave.frontX) + loft, -12 + (i % 3 - 1) * 24,
                r * 1.25, r * .9, u * 4 + i, i % 3 ? 0xf4fbff : 0xd6f0ff);
            }
          }
        }
      }
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
