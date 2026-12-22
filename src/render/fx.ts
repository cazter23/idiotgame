import * as THREE from 'three';
import type { Sim, SimEvent } from '../sim/sim';
import { toX, toY } from './coords';
import { toon, toonRamp } from './materials';

interface Puff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  grow: number;
}

interface Streak {
  gravity?: number;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const puffGeo = new THREE.SphereGeometry(0.2, 8, 6);
// Taper the tail and curl the leading end of the wind like a brush stroke.
const curl = new THREE.Shape();
curl.moveTo(-1.3,0);
curl.bezierCurveTo(-.4,.04,.75,-.25,.72,.1);
curl.bezierCurveTo(.7,.35,.35,.26,.51,.1);
curl.bezierCurveTo(.24,.26,.7,.46,.78,.14);
curl.bezierCurveTo(.88,-.34,-.1,-.1,-1.3,0);
const streakGeo = new THREE.ShapeGeometry(curl);
const chipGeo = new THREE.DodecahedronGeometry(.12);
const rayGeo = new THREE.PlaneGeometry(1,16).translate(0,8,0);
const impactGeo = new THREE.RingGeometry(.87,1,32);

let screenShakeEnabled = true;
let cartoonSplatsEnabled = true;

export function setScreenShake(enabled: boolean) {
  screenShakeEnabled = enabled;
}

export function setCartoonSplats(enabled: boolean) {
  cartoonSplatsEnabled = enabled;
}

/** Short-lived cartoon effects: dust, gust streaks, splats, bubbles, camera shake. */
export class Fx {
  private group = new THREE.Group();
  private puffs: Puff[] = [];
  private streaks: Streak[] = [];
  /** Each splat with its droplets: its own shapes, so they're freed when it goes. */
  private splats: THREE.Mesh[][] = [];
  /** Small splats from ragdoll bounces this death. Capped: a little splat, not a lot. */
  private thudSplats = 0;
  private bubbleT = 0;
  private shakeAmount = 0;
  private puffMatPool: THREE.MeshToonMaterial[] = [];
  private basicMatPool: THREE.MeshBasicMaterial[] = [];

  get shake() {
    return screenShakeEnabled ? this.shakeAmount : 0;
  }

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  private acquirePuffMaterial(color: number) {
    const mat = this.puffMatPool.pop() ?? new THREE.MeshToonMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      gradientMap: toonRamp,
    });
    mat.color.setHex(color);
    mat.opacity = 0.9;
    return mat;
  }

  private releasePuffMaterial(mat: THREE.Material) {
    this.puffMatPool.push(mat as THREE.MeshToonMaterial);
  }

  private acquireBasicMaterial(color: number, opacity: number) {
    const mat = this.basicMatPool.pop() ?? new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    mat.color.setHex(color);
    mat.opacity = opacity;
    return mat;
  }

  private releaseBasicMaterial(mat: THREE.Material) {
    this.basicMatPool.push(mat as THREE.MeshBasicMaterial);
  }

  clear() {
    this.shakeAmount = 0;
    this.group.clear();
    // Splats' shapes are their own: free them, or every restart leaves them on the GPU.
    for (const splat of this.splats) for (const m of splat) m.geometry.dispose();
    // Particle materials are pooled and reused across restarts.
    for (const p of this.puffs) this.releasePuffMaterial(p.mesh.material as THREE.Material);
    for (const s of this.streaks) this.releaseBasicMaterial(s.mesh.material as THREE.Material);
    this.puffs = [];
    this.streaks = [];
    this.splats = [];
  }

  puff(x: number, y: number, z: number, n: number, color = 0xd9c8aa, speed = 2) {
    for (let i = 0; i < n; i++) {
      const mat = this.acquirePuffMaterial(color);
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 1.2);
      const a = Math.random() * Math.PI;
      this.puffs.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * speed, Math.sin(a) * speed * 0.6 + 0.5, (Math.random() - 0.5) * speed),
        life: 0,
        max: 0.5 + Math.random() * 0.4,
        grow: 1.5 + Math.random(),
      });
      this.group.add(mesh);
    }
  }

  setSplatsVisible(visible: boolean) {
    for (const splat of this.splats) for (const m of splat) m.visible = visible;
  }

  /** A cartoon splat decal: a flat blobby stain, mostly comedic, a little red. */
  splat(x: number, y: number, slope: number, size: 'big' | 'medium' | 'small') {
    if (!cartoonSplatsEnabled) return;
    const s = new THREE.Shape();
    const n = 14;
    const R = size === 'big' ? 0.9 : size === 'medium' ? 0.55 : 0.32;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = R * (0.65 + Math.random() * 0.5) * (i % 3 === 0 ? 1.35 : 1);
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(s), toon(0xc8283c));
    // Lie flat, then tilt to match the slope.
    mesh.rotation.order = 'ZYX';
    mesh.rotation.set(-Math.PI / 2, 0, slope);
    mesh.position.set(x, y + 0.03, 0);
    mesh.scale.set(1, 0.6, 1);
    this.group.add(mesh);
    const splat: THREE.Mesh[] = [mesh];
    this.splats.push(splat);
    // Droplets.
    for (let i = 0; i < (size === 'small' ? 2 : 4); i++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.08 + Math.random() * 0.08, 8), toon(0xc8283c));
      d.rotation.order = 'ZYX';
      d.rotation.set(-Math.PI / 2, 0, slope);
      const ox = (Math.random() - 0.5) * (size === 'small' ? 1.2 : 2.4);
      d.position.set(x + ox, y + Math.tan(slope) * ox + 0.03, (Math.random() - 0.5) * 1.2);
      this.group.add(d);
      splat.push(d);
    }
    this.puff(x, y, 0, size === 'small' ? 3 : 6, 0xd94a5a, size === 'small' ? 2 : 3);
    if (this.splats.length > 40) {
      for (const m of this.splats.shift()!) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    }
  }

  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    for (let i = 0; i < 7; i++) {
      const mat = this.acquireBasicMaterial(0xeaffff, 0.85);
      const mesh = new THREE.Mesh(streakGeo, mat);
      const off = (i - 3) * 0.35;
      mesh.position.set(x - dy * off - dx * 1.2, y + dx * off - dy * 1.2, 0.8 + (Math.random() - 0.5));
      mesh.rotation.z = Math.atan2(dy, dx);
      mesh.scale.set(.6 + strength * .1 + .2 * (i % 3), i % 2 ? 1 : -1, 1);
      this.streaks.push({ mesh, vel: new THREE.Vector3(dx, dy, 0).multiplyScalar(6 + strength), life: 0 });
      this.group.add(mesh);
    }
  }

  private burst(x: number, y: number, kind: 'stone' | 'light') {
    const stone = kind === 'stone';
    for (let i = 0; i < 10; i++) {
      const color = stone ? (i % 2 ? 0x995a39 : 0xe2a760) : (i % 2 ? 0xffe356 : 0xffffdf);
      const mat = this.acquireBasicMaterial(color, 1);
      const mesh = new THREE.Mesh(i ? chipGeo : stone ? impactGeo : rayGeo, mat);
      const vel = new THREE.Vector3();
      mesh.position.set(x,y,.8);
      if (i) {
        mesh.position.x += (Math.random()-.5) * 1.8;
        mesh.rotation.z = i * 1.8;
        vel.set((Math.random()-.5) * (stone ? 10 : 3), 3+Math.random()*5, 0);
        if (!stone) mesh.scale.set(.4,1.2,.4);
      } else if (!stone) {
        mesh.position.z = -.6;
        mesh.scale.x = 2.3;
      }
      this.group.add(mesh);
      this.streaks.push({mesh, vel, life: 0, gravity: stone ? 28 : 0});
    }
  }

  onEvents(events: SimEvent[], sim: Sim) {
    for (const e of events) {
      switch (e.type) {
        case 'death': {
          const gx = toX(e.x);
          const ground = toY(sim.terrain.heightAt(e.x));
          this.thudSplats = 0;
          if (e.kind === 'drowned') this.puff(gx, toY(e.y), 0.4, 8, 0xbfe6ff, 1.2);
          // Lightning: a puff of smoke; stung: puffy golden cloud, not a splat.
          else if (e.kind === 'zapped') this.puff(gx, toY(e.y) + 0.5, 0.4, 12, 0x4a4a52, 1.6);
          else if (e.kind === 'stung') this.puff(gx, toY(e.y) + 0.35, 0.4, 10, 0xffe066, 2.0);
          else {
            const big = e.kind === 'flattened' || e.kind === 'smitten' || e.kind === 'splat';
            this.splat(gx, ground, -sim.slopeAt(e.x), big ? 'big' : 'medium');
          }
          this.shakeAmount = e.kind === 'flattened' || e.kind === 'smitten' ? 0.5 : 0.3;
          break;
        }
        case 'gust': {
          // Gust direction in 3D: sim y points down.
          this.gust(toX(e.x), toY(e.y), e.dx, -e.dy, e.strength);
          break;
        }
        case 'boulderLanded':
          this.puff(toX(e.x), toY(e.y) - 0.4, 0, e.god ? 10 : 5);
          if (e.god) this.burst(toX(e.x), toY(e.y)-.4, 'stone');
          if (e.god) this.shakeAmount = Math.max(this.shakeAmount, 0.25);
          break;
        case 'pillar':
          this.burst(toX(e.x), toY(e.y), 'stone');
          this.puff(toX(e.x), toY(e.y), 0, 8);
          break;
        case 'lightning':
          this.puff(toX(e.x), toY(e.y), 0.4, 6, 0xfff3a0, 2.4);
          this.shakeAmount = Math.max(this.shakeAmount, 0.35);
          break;
        case 'shrine':
          this.puff(toX(e.x), toY(e.y), -0.9, 10, 0xfff3a0, 1.5);
          break;
        case 'respawn':
          this.burst(toX(e.x), toY(e.y)-.8, 'light');
          this.puff(toX(e.x), toY(e.y), 0, 8, 0xffffff, 1.5);
          break;
        case 'thud': {
          // Ragdoll bounce: dust, a bit of shake, and the odd small splat where he lands.
          const x = toX(e.x);
          const y = toY(e.y);
          const ground = toY(sim.terrain.heightAt(e.x));
          this.puff(x, y - 0.2, 0.3, Math.min(7, 2 + Math.floor(e.speed * 0.4)), 0xd9c8aa, 1.4);
          if (e.speed > 7.5 && this.thudSplats < 3 && Math.abs(y - ground) < 1.2) {
            this.thudSplats++;
            this.splat(x, ground, -sim.slopeAt(e.x), 'small');
          }
          this.shakeAmount = Math.max(this.shakeAmount, Math.min(0.3, e.speed * 0.025));
          break;
        }
        case 'boulderSmash': {
          // Gravel and grit where the boulder was.
          const x = toX(e.x);
          const y = toY(e.y);
          const n = Math.round(6 + e.r * 0.4);
          this.puff(x, y, 0.3, n, 0x9a8f80, 2.6);
          this.puff(x, y, 0.3, Math.round(n / 2), 0xd9c8aa, 1.6);
          this.shakeAmount = Math.max(this.shakeAmount, 0.2);
          break;
        }
        case 'poof':
          // Cartoon corpse disposal.
          this.puff(toX(e.x), toY(e.y), 0.3, 12, 0xffffff, 2.2);
          break;
        case 'goatHit':
          this.puff(toX(e.x), toY(e.y), 0.3, e.kind === 'butt' ? 9 : 7, e.kind === 'butt' ? 0xf5efe0 : 0xcbc2b0, 2.4);
          this.shakeAmount = Math.max(this.shakeAmount, e.kind === 'butt' ? 0.28 : 0.18);
          break;
        case 'beeSwarm':
          this.puff(toX(e.x), toY(e.y), 0.35, e.kind === 'burst' ? 10 : 9, e.kind === 'burst' ? 0xffd84a : 0xfff5cc, e.kind === 'burst' ? 2.2 : 3.2);
          if (e.kind === 'burst') this.shakeAmount = Math.max(this.shakeAmount, 0.14);
          break;
        case 'hiveKnock':
          this.puff(toX(e.x), toY(e.y), 0.3, 8, 0xe8b23a, 2.1);
          this.shakeAmount = Math.max(this.shakeAmount, 0.16);
          break;
      }
    }
  }

  update(dt: number, sim: Sim) {
    const rd = sim.ragdoll;
    if (rd?.kind === 'drowned') {
      this.bubbleT += dt;
      if (this.bubbleT > 0.3) {
        this.bubbleT = 0;
        const h = rd.parts.head.position;
        this.puff(toX(h.x), toY(h.y), 0.4, 1, 0xbfe6ff, 0.5);
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life += dt;
      const k = p.life / p.max;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.92);
      p.mesh.scale.setScalar(1 + k * p.grow);
      (p.mesh.material as THREE.MeshToonMaterial).opacity = 0.9 * (1 - k);
      if (k >= 1) {
        this.group.remove(p.mesh);
        this.releasePuffMaterial(p.mesh.material as THREE.Material);
        this.puffs.splice(i, 1);
      }
    }
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i];
      s.life += dt;
      const geo = s.mesh.geometry;
      if (geo === chipGeo) {
        s.mesh.rotation.z += dt * 9;
        s.vel.y -= dt * (s.gravity ?? 0);
      } else if (geo === impactGeo) {
        const size = .5 + s.life * 6;
        s.mesh.scale.set(size, size*.28, 1);
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (geo === rayGeo ? .48 : .85) * (1 - s.life / .45);
      if (s.life > 0.45) {
        this.group.remove(s.mesh);
        this.releaseBasicMaterial(s.mesh.material as THREE.Material);
        this.streaks.splice(i, 1);
      }
    }
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.6);
  }
}
