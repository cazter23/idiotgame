import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import type { Bear, Chasm, Hazard, Pond, RollingBoulder } from '../sim/hazards';
import type { Pillar } from '../sim/powers';
import { POWERS } from '../sim/config';
import { BACK_Z, FRONT_Z, fromX, fromY, toLen, toX, toY } from './coords';
import { part, toon, toonVertexColors } from './materials';
import { bakeStatic } from './bake';
import {
  COLORS,
  makeBear,
  makeBoulder,
  makeBush,
  makeCampPack,
  makeCampTent,
  makeCampfire,
  makeCloud,
  makeCoin,
  makeFish,
  makeFlowers,
  makeGrassTuft,
  makeGrave,
  makeLilypad,
  makeMountain,
  makeRock,
  makeShrine,
  makeSign,
  makeStump,
  makeSummitFlag,
  makeTree,
  type BearRig,
} from './models';

const DEPTH = FRONT_Z - BACK_Z;

// Depth lanes (z). Gameplay is on z = 0. Things that move stay near it, and the things that stand still behind it
// each get their own lane, deep enough that nothing walks or rolls through them:
//   Gary, boulders, a calm bear   z ≥ −0.9 (Gary −0.45..0.75, the biggest boulders ±0.9, the bear −0.8..0.4)
//   shrines                       SHRINE_Z, ±0.35 deep
//   graves                        GRAVE_Z, give or take GRAVE_Z_SPREAD, ±0.12 deep
//   a spooked bear                BEAR_SCARED_Z, ±0.4 deep: it steps back out of Gary's way and turns side-on
//   trees, rocks and bushes       DECOR_FRONT_Z back to DECOR_BACK_Z
const BEAR_Z = -0.2;
const SHRINE_Z = -1.3;
const GRAVE_Z = -1.95;
const GRAVE_Z_SPREAD = 0.12;
const BEAR_SCARED_Z = -2.65;
const DECOR_FRONT_Z = -3.7;
const DECOR_BACK_Z = -6.5;
const BOTTOM_PX = 3900;

/** Small deterministic RNG so scenery is the same every run. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Deterministic painterly brush CanvasTexture multiplied over terrain vertex colours. */
function makeTerrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f5f1';
  ctx.fillRect(0, 0, size, size);

  const r = rng(109);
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
  return tex;
}

/**
 * Builds the static diorama and keeps the dynamic props (bears, boulders,
 * pillars, shrines, graves) in sync with the simulation.
 */
/** Visual height lift (Three.js units) above Chasm.coin so the shiny lure clears foreground spikes and HUD. */
export const CHASM_COIN_LIFT = 2.9;

export class WorldView {
  readonly group = new THREE.Group();
  private dynamic = new THREE.Group();
  private bears = new Map<number, BearRig>();
  private boulders = new Map<number, THREE.Group>();
  private pillars = new Map<
    number,
    {
      mesh: THREE.Group;
      ghost: THREE.LineSegments;
      rockMat: THREE.MeshToonMaterial;
      grassMat: THREE.MeshToonMaterial;
      cracks: THREE.Group;
      timerBar: THREE.Group;
      timerFill: THREE.Mesh;
      timerMat: THREE.MeshBasicMaterial;
      pebbles: THREE.Mesh[];
    }
  >();
  private shrineCount = 0;
  private graveCount = 0;
  private fish: { mesh: THREE.Group; pond: Pond }[] = [];
  private coins: { mesh: THREE.Group; chasm: Chasm }[] = [];
  private flames: THREE.Object3D[] = [];
  private staticFlames: THREE.Object3D[] = [];
  private markers: THREE.Group[] = [];
  private flag!: THREE.Object3D;
  private clouds: THREE.Group[] = [];
  /** Static props, merged into a few meshes after building. */
  private decor = new THREE.Group();

  constructor(
    scene: THREE.Scene,
    private sim: Sim,
  ) {
    scene.add(this.group);
    scene.add(this.dynamic);
    this.buildTerrain();
    for (const p of sim.ponds) this.buildPond(p);
    for (const c of sim.chasms) this.buildChasm(c);
    this.buildScenery();
    this.buildBackdrop();
    this.buildLandmarks();
    // Everything static that isn't special gets merged into a few draw calls.
    this.group.add(bakeStatic(this.decor));
  }

  /** Swap to a fresh simulation (restart) without rebuilding the static world. */
  setSim(sim: Sim) {
    this.sim = sim;
    this.dynamic.clear();
    this.bears.clear();
    this.boulders.clear();
    for (const v of this.pillars.values()) {
      v.rockMat.dispose();
      v.grassMat.dispose();
      v.timerMat.dispose();
    }
    this.pillars.clear();
    this.flames = [];
    this.markers = [];
    this.shrineCount = 0;
    this.graveCount = 0;
    this.fish.forEach((f, i) => (f.pond = sim.ponds[i]));
    this.coins.forEach((c, i) => (c.chasm = sim.chasms[i]));
  }

  // ------------------------------------------------------------------ static

  private buildTerrain() {
    const pts = this.sim.level.surface;
    const ponds = this.sim.level.ponds;
    const chasms = this.sim.level.chasms;
    const shape = new THREE.Shape();
    shape.moveTo(toX(pts[0].x), toY(BOTTOM_PX));
    for (const p of pts) shape.lineTo(toX(p.x), toY(p.y));
    shape.lineTo(toX(pts[pts.length - 1].x), toY(BOTTOM_PX));
    const ng = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false, steps: 1 });
    ng.translate(0, 0, BACK_Z);
    ng.computeVertexNormals();

    // Top surface reference for rock depth shading: at chasm edges, terrain.heightAt()
    // returns the deep floor instead of the rim, which caused a bright vertical seam.
    const surfaceTopAt = (simX: number) => {
      for (const ch of chasms) {
        if (Math.abs(simX - ch.x1) < 2 || Math.abs(simX - ch.x2) < 2) return ch.topY;
      }
      return this.sim.terrain.heightAt(simX);
    };

    // Colour by face + clean world-space planar UVs for painterly terrain texture.
    const pos = ng.attributes.position;
    const nor = ng.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const uvs = new Float32Array(pos.count * 2);
    const grassLowA = new THREE.Color(0x6cc44a);
    const grassLowB = new THREE.Color(0x5daa3c);
    const grassHighA = new THREE.Color(0x7daa42);
    const grassHighB = new THREE.Color(0x6d9738);
    const grassA = new THREE.Color();
    const grassB = new THREE.Color();
    const pondBedA = new THREE.Color(0x6d6653);
    const pondBedB = new THREE.Color(0x5f5847);
    const chasmFloorA = new THREE.Color(0x3a2d27);
    const chasmFloorB = new THREE.Color(0x302520);
    const rockTop = new THREE.Color(0x8a7462);
    const rockDeep = new THREE.Color(0x4a3c33);
    const c = new THREE.Color();
    const r = rng(7);
    for (let i = 0; i < pos.count; i += 3) {
      const up = nor.getY(i) > 0.55;
      const shade = r();
      const midSimX = fromX((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3);
      const midSimY = fromY((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3);
      const inPond = ponds.some((p) => midSimX > p.x1 - 2 && midSimX < p.x2 + 2 && midSimY > p.surfaceY - 8);
      const inChasm = chasms.some((ch) => midSimX > ch.x1 - 2 && midSimX < ch.x2 + 2 && midSimY > ch.topY + 10);
      const altFrac = THREE.MathUtils.clamp((midSimX - 1800) / 4200, 0, 1);
      grassA.copy(grassLowA).lerp(grassHighA, altFrac);
      grassB.copy(grassLowB).lerp(grassHighB, altFrac);
      for (let j = 0; j < 3; j++) {
        const x = pos.getX(i + j);
        const y = pos.getY(i + j);
        const z = pos.getZ(i + j);
        if (up) {
          uvs.set([x * 0.22, z * 0.22], (i + j) * 2);
          if (inPond) c.copy(shade > 0.5 ? pondBedA : pondBedB);
          else if (inChasm) c.copy(shade > 0.5 ? chasmFloorA : chasmFloorB);
          else c.copy(shade > 0.5 ? grassA : grassB);
        } else {
          uvs.set([x * 0.16, y * 0.16], (i + j) * 2);
          const surface = toY(surfaceTopAt(fromX(x)));
          const depth = THREE.MathUtils.clamp((surface - y) / 12, 0, 1);
          c.copy(rockTop).lerp(rockDeep, depth);
        }
        colors.set([c.r, c.g, c.b], (i + j) * 3);
      }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    ng.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const mesh = new THREE.Mesh(ng, toonVertexColors(makeTerrainTexture()));
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Scalloped cartoon grass lip along the front edge, skipping submerged pond basins and chasm pits.
    const lip: number[] = [];
    const lipDepth = (wx: number) => 0.17 + 0.12 * Math.abs(Math.sin(wx * 1.45)) + 0.05 * Math.sin(wx * 3.7);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(b.x - a.x) < 2) continue;
      const midX = (a.x + b.x) / 2;
      if (ponds.some((p) => midX > p.x1 && midX < p.x2)) continue;
      if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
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
        const h0 = lipDepth(x0);
        const h1 = lipDepth(x1);
        // Counter-clockwise from the front so the faces point at the camera.
        lip.push(x0, y0 + 0.025, z, x1, y1 - h1, z, x1, y1 + 0.025, z, x0, y0 + 0.025, z, x0, y0 - h0, z, x1, y1 - h1, z);
      }
    }
    const lipGeo = new THREE.BufferGeometry();
    lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lip, 3));
    lipGeo.computeVertexNormals();
    this.group.add(new THREE.Mesh(lipGeo, toon(0x4b9632)));

    // Rock strata on the cliff face, following the surface (clipped across chasms).
    const band = (offset: number, h: number, color: number) => {
      const v: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (Math.abs(b.x - a.x) < 2) continue;
        const midX = (a.x + b.x) / 2;
        if (chasms.some((ch) => midX > ch.x1 && midX < ch.x2)) continue;
        const z = FRONT_Z + 0.015;
        const ax = toX(a.x);
        const bx = toX(b.x);
        const ay = toY(a.y) - offset;
        const by = toY(b.y) - offset;
        v.push(ax, ay, z, bx, by - h, z, bx, by, z, ax, ay, z, ax, ay - h, z, bx, by - h, z);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, toon(color)));
    };
    band(1.1, 0.18, 0x7a6352);
    band(2.4, 0.3, 0x6a5546);
    band(4.2, 0.45, 0x5b4a3e);
  }

  private buildPond(pond: Pond) {
    const shape = new THREE.Shape(pond.poly.map((p) => new THREE.Vector2(toX(p.x), toY(p.y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH - 0.4, bevelEnabled: false });
    geo.translate(0, 0, BACK_Z + 0.2);
    const water = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x3d8fd6, transparent: true, opacity: 0.55, roughness: 0.15, depthWrite: false }),
    );
    water.renderOrder = 2;
    this.group.add(water);
    const fish = makeFish();
    fish.position.z = 0.4;
    this.group.add(fish);
    this.fish.push({ mesh: fish, pond });

    // Floating lilypads near the banks so the pond reads lively without blocking the fish or Gary.
    const surfaceY = toY(pond.def.surfaceY) + 0.03;
    const pads: [number, number, number, number][] = [
      [0.24, -1.5, 1.05, 0.4],
      [0.74, -1.2, 0.9, 2.1],
      [0.32, 1.25, 0.8, 3.8],
    ];
    for (const [frac, z, sc, rot] of pads) {
      const pad = makeLilypad(sc);
      const wx = toX(THREE.MathUtils.lerp(pond.def.x1, pond.def.x2, frac));
      pad.position.set(wx, surfaceY, z);
      pad.rotation.y = rot;
      this.decor.add(pad);
    }
  }

  private buildChasm(c: Chasm) {
    const d = c.def;
    const x1 = toX(d.x1);
    const x2 = toX(d.x2);
    const midX = (x1 + x2) / 2;
    const top = toY(d.topY);
    const floor = toY(d.floorY);
    // Dark back wall so it reads as a pit (trimmed cleanly to the ledge top).
    const pitH = top - floor - 0.04;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, pitH), toon(0x241b16));
    back.position.set(midX, floor + pitH / 2, BACK_Z + 0.02);
    this.group.add(back);
    // Spikes (leave a small sightline pocket in front of the coin so it reads clearly).
    const spikeGeo = new THREE.ConeGeometry(0.16, 0.55, 6);
    for (let x = x1 + 0.2; x < x2 - 0.1; x += 0.42) {
      for (let z = BACK_Z + 0.6; z < FRONT_Z - 0.2; z += 0.7) {
        const sx = x + (Math.round(z * 10) % 2 ? 0.2 : 0);
        if (Math.abs(sx - midX) < 0.45 && z > 0.2) continue;
        const s = part(spikeGeo, 0xd9d9d9, { outline: 0.015 });
        s.position.set(sx, floor + 0.27, z);
        this.decor.add(s);
      }
    }
    // Rope bridge: planks and two ropes.
    const plankGeo = new THREE.BoxGeometry(0.34, 0.12, 2.0);
    for (let x = x1 + 0.2; x < x2; x += 0.4) {
      const p = part(plankGeo, 0x9c6b3c, { outline: 0.015 });
      p.position.set(x, top - 0.08, 0);
      p.rotation.z = Math.sin(x * 13) * 0.05;
      this.decor.add(p);
    }
    // Anchor bridge posts slightly back onto the grassy banks so they don't graze-shadow the vertical walls.
    const postLeft = x1 - 0.1;
    const postRight = x2 + 0.1;
    for (const z of [-1.0, 1.0]) {
      for (const x of [postLeft, postRight]) {
        const post = part(new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6), COLORS.wood, { outline: 0.015 });
        post.position.set(x, top + 0.45, z);
        post.castShadow = false;
        this.group.add(post);
      }
      const curve = new THREE.CatmullRomCurve3(
        Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return new THREE.Vector3(postLeft + (postRight - postLeft) * t, top + 0.85 - Math.sin(t * Math.PI) * 0.35, z);
        }),
      );
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.03, 5), toon(0xd8b07a));
      this.group.add(rope);
    }
    const coin = makeCoin();
    coin.position.set(toX(c.coin.x), toY(c.coin.y) + CHASM_COIN_LIFT, 0.35);
    this.group.add(coin);
    this.coins.push({ mesh: coin, chasm: c });
  }

  private buildScenery() {
    const r = rng(42);
    const sim = this.sim;
    const startX = sim.level.start.x;
    const blocked = (x: number) =>
      sim.level.ponds.some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
      sim.level.chasms.some((c) => x > c.x1 - 30 && x < c.x2 + 30);
    const inCamp = (x: number) => x > startX - 275 && x < startX - 55;
    const last = sim.level.surface[sim.level.surface.length - 2].x;

    // Altitude-driven biome trees, rocks, bushes and stumps behind the gameplay lane.
    let idx = 0;
    for (let x = -320; x < last; x += 68 + r() * 82) {
      idx++;
      if (blocked(x)) continue;
      const y = toY(sim.terrain.heightAt(x)) - 0.05;
      const z = DECOR_BACK_Z + r() * (DECOR_FRONT_Z - DECOR_BACK_Z);
      // Keep base-camp clearing open near the foreground so tent/sign/campfire read cleanly.
      if (inCamp(x) && z > BACK_Z + 2.4) continue;

      const roll = r();
      let obj: THREE.Object3D;
      if (x < 2200) {
        // Lowland meadow: pines, occasional birch, berry bushes, mossy rocks, stumps.
        if (roll < 0.44) obj = makeTree(0.95 + r() * 0.75, 0.28 + r() * 0.08, 'pine', idx);
        else if (roll < 0.62) obj = makeTree(0.95 + r() * 0.6, 0.28 + r() * 0.08, 'birch', idx);
        else if (roll < 0.78) obj = makeBush(0.85 + r() * 0.55, r() < 0.45);
        else if (roll < 0.92) obj = makeRock(0.65 + r() * 0.7, true, idx);
        else obj = makeStump(0.8 + r() * 0.45);
      } else if (x < 4400) {
        // Mid-mountain forest: denser pines, mossy boulders, hardy bushes.
        if (roll < 0.56) obj = makeTree(0.85 + r() * 0.75, 0.28 + r() * 0.08, 'pine', idx);
        else if (roll < 0.72) obj = makeBush(0.75 + r() * 0.45, false);
        else obj = makeRock(0.7 + r() * 0.85, r() < 0.6, idx);
      } else {
        // High alpine ridge: sparse wind-battered pines, weathered dead trees, rocky scree.
        if (roll < 0.28) obj = makeTree(0.75 + r() * 0.55, 0.28 + r() * 0.08, 'pine', idx);
        else if (roll < 0.48) obj = makeTree(0.75 + r() * 0.55, 0.28, 'dead', idx);
        else obj = makeRock(0.75 + r() * 0.9, false, idx);
      }
      obj.position.set(toX(x), y, z);
      obj.rotation.y = r() * Math.PI * 2;
      this.decor.add(obj);
    }

    // Ground-cover tufts and wildflowers along the back edge & meadow floor.
    for (let x = -280; x < last - 120; x += 55 + r() * 65) {
      if (blocked(x)) continue;
      if (x > 4600 && r() < 0.65) continue;
      const y = toY(sim.terrain.heightAt(x)) - 0.03;
      const z = r() < 0.7 ? BACK_Z + 1.2 + r() * 4.4 : FRONT_Z - 0.45 - r() * 0.45;
      const tuft = x < 2600 && r() < 0.42 ? makeFlowers(0.85 + r() * 0.5) : makeGrassTuft(0.8 + r() * 0.55);
      tuft.position.set(toX(x), y, z);
      tuft.rotation.y = r() * Math.PI * 2;
      this.decor.add(tuft);
    }

    // Low foreground rocks and occasional bushes in front of the lane for 2.5D diorama depth.
    let fgIdx = 0;
    for (let x = -200; x < last; x += 240 + r() * 280) {
      fgIdx++;
      if (blocked(x)) continue;
      const mossy = x < 3600 && r() < 0.6;
      const prop = x < 2000 && r() < 0.3 ? makeBush(0.5 + r() * 0.25, r() < 0.5) : makeRock(0.4 + r() * 0.38, mossy, fgIdx);
      prop.position.set(toX(x), toY(sim.terrain.heightAt(x)) - 0.06, FRONT_Z - 0.6 - r() * 0.5);
      prop.rotation.y = r() * Math.PI * 2;
      this.decor.add(prop);
    }
  }

  private buildBackdrop() {
    const r = rng(3);
    const colors = [0x86a9cc, 0x7b9ec4, 0x93b4d4];
    // Distant alpine range: bases well below the lane so snow-capped peaks frame the horizon without hiding the sky.
    for (let i = 0; i < 16; i++) {
      const x = -180 + i * 40 + r() * 20;
      const laneY = toY(this.sim.terrain.heightAt(Math.max(0, Math.min(8000, fromX(x)))));
      const m = makeMountain(42 + r() * 32, 62 + r() * 58, colors[i % 3], i);
      m.position.set(x, laneY - 68 - r() * 18, -260 - r() * 60);
      this.decor.add(m);
    }
    for (let i = 0; i < 16; i++) {
      const x = -65 + i * 20 + r() * 12;
      const laneY = toY(this.sim.terrain.heightAt(Math.max(0, Math.min(8000, fromX(x)))));
      const cl = makeCloud(2.5 + r() * 2.2, i);
      cl.position.set(x, laneY + 14 + r() * 18, -125 - r() * 40);
      this.group.add(cl);
      this.clouds.push(cl);
    }
  }

  private buildLandmarks() {
    const { sun, start, summitX } = this.sim.level;
    // Frame the sun cleanly inside the upper-center viewport at the summit (camera pitches down slightly).
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(6.2, 32, 24), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    sunMesh.position.set(toX(sun.x), toY(sun.y) - 3.5, -70);
    this.group.add(sunMesh);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(9.6, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    glow.position.copy(sunMesh.position);
    this.group.add(glow);

    // Base Camp: hiker tent, backpack, crackling campfire, and signpost behind Gary's start.
    const sign = makeSign('BASE CAMP');
    sign.position.set(toX(start.x - 140), toY(this.sim.terrain.heightAt(start.x - 140)), -1.2);
    this.group.add(sign);

    const tentX = start.x - 235;
    const tent = makeCampTent();
    tent.position.set(toX(tentX), toY(this.sim.terrain.heightAt(tentX)) - 0.04, -2.5);
    tent.rotation.y = 0.38;
    this.decor.add(tent);

    const packX = start.x - 185;
    const pack = makeCampPack();
    pack.position.set(toX(packX), toY(this.sim.terrain.heightAt(packX)) - 0.02, -1.9);
    pack.rotation.y = 0.55;
    this.decor.add(pack);

    const fireX = start.x - 85;
    const campfire = makeCampfire();
    campfire.position.set(toX(fireX), toY(this.sim.terrain.heightAt(fireX)) - 0.02, -2.1);
    this.group.add(campfire);
    const campFlame = campfire.getObjectByName('flame');
    if (campFlame) this.staticFlames.push(campFlame);

    const sy = toY(this.sim.terrain.heightAt(summitX));
    const { group: summitFlag, flag } = makeSummitFlag();
    summitFlag.position.set(toX(summitX), sy, -0.8);
    this.group.add(summitFlag);
    this.flag = flag;
  }

  // ------------------------------------------------------------------ dynamic

  update(dt: number, t: number) {
    const sim = this.sim;
    const seen = new Set<number>();
    for (const h of sim.hazards) {
      seen.add(h.id);
      if (h.kind === 'bear') this.updateBear(h as Bear, t, dt);
      else if (h.kind === 'boulder') this.updateBoulder(h as RollingBoulder);
    }
    for (const [id, obj] of this.boulders) {
      if (!seen.has(id)) {
        this.dynamic.remove(obj);
        this.boulders.delete(id);
      }
    }
    this.updatePillars(sim.powers.pillars, t);
    this.updateMarkers(t);

    while (this.shrineCount < sim.shrines.length) {
      const s = sim.shrines[this.shrineCount++];
      const m = makeShrine();
      this.plant(m, s.x, toY(s.y), SHRINE_Z);
      this.dynamic.add(m);
      this.flames.push(m.getObjectByName('flame')!);
    }
    while (this.graveCount < sim.graves.length) {
      const gr = sim.graves[this.graveCount++];
      const m = makeGrave();
      this.plant(m, gr.x, toY(gr.y) - 0.05, GRAVE_Z + (Math.random() * 2 - 1) * GRAVE_Z_SPREAD);
      this.dynamic.add(m);
    }
    for (const f of this.flames) {
      f.scale.set(1 + Math.sin(t * 17) * 0.15, 1 + Math.sin(t * 11) * 0.25, 1);
    }
    for (const f of this.staticFlames) {
      f.scale.set(1 + Math.sin(t * 15) * 0.12, 1 + Math.sin(t * 10) * 0.2, 1 + Math.cos(t * 13) * 0.12);
    }
    for (const f of this.fish) {
      const p = f.pond;
      const s = Math.sin(t * 0.7);
      f.mesh.position.x = toX(p.midX) + s * 1.2;
      f.mesh.position.y = toY(p.def.surfaceY + 45) + Math.sin(t * 2.3) * 0.1;
      f.mesh.rotation.y = Math.cos(t * 0.7) > 0 ? 0 : Math.PI;
    }
    for (const c of this.coins) {
      const disc = c.mesh.getObjectByName('coinDisc');
      if (disc) disc.rotation.y = t * 2.8;
      const glint = c.mesh.getObjectByName('glint');
      if (glint) {
        glint.rotation.z = t * 1.6;
        glint.scale.setScalar(0.95 + Math.sin(t * 5) * 0.2);
      }
      c.mesh.position.y = toY(c.chasm.coin.y) + CHASM_COIN_LIFT + Math.sin(t * 3) * 0.12;
    }
    for (const cl of this.clouds) cl.position.x += dt * 0.25;
    this.flag.rotation.y = Math.sin(t * 3) * 0.22;
  }

  /** Stand a flat-bottomed prop at sim x, sunk just enough that its downhill edge still touches a slope. */
  private plant(m: THREE.Object3D, x: number, y: number, z: number) {
    const halfWidth = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).x / 2;
    m.position.set(toX(x), y - halfWidth * Math.abs(Math.tan(this.sim.slopeAt(x))), z);
  }

  private updateBear(b: Bear, t: number, dt: number) {
    let rig = this.bears.get(b.id);
    if (!rig) {
      rig = makeBear();
      rig.root.position.z = BEAR_Z;
      rig.root.userData.hindFoot = hindFoot(rig);
      this.bears.set(b.id, rig);
      this.dynamic.add(rig.root);
    }
    const now = this.sim.now;
    const scared = b.scared(now);
    // A spooked bear doesn't block Gary in the sim, so draw it stepping back out of his way.
    const z = rig.root.position.z;
    const zTo = scared ? BEAR_SCARED_Z : BEAR_Z;
    rig.root.position.set(toX(b.x), toY(b.body.position.y), z + (zTo - z) * Math.min(1, dt * 5));
    const face = b.facing;
    // Turned a little toward the camera so you see its face; side-on while spooked, so it fits in its lane.
    const was = (rig.root.userData.turn as number | undefined) ?? 0.35;
    const turn = was + ((scared ? 0 : 0.35) - was) * Math.min(1, dt * 5);
    rig.root.userData.turn = turn;
    rig.root.rotation.y = face > 0 ? -turn : Math.PI + turn;
    // Stand along the ground rather than level, so it doesn't look perched on a slope. The model faces +x,
    // so tilting about its own z axis pitches the nose up or down; flip it when it faces left.
    const ground = -this.sim.slopeAt(b.x);
    const pitch = face > 0 ? ground : -ground;
    rig.root.rotation.z += (pitch - rig.root.rotation.z) * Math.min(1, dt * 8);
    // Legs only run when it's actually going somewhere. Spooked and done running, it cowers:
    // crouched, head down, trembling.
    const moving = Math.abs(b.body.velocity.x) > 0.2;
    const cower = b.cowering;
    const speed = scared ? 22 : 7;
    const stride = moving ? (scared ? 0.7 : 0.35) : 0;
    rig.legs.forEach((l, i) => (l.rotation.z = Math.sin(t * speed + (i % 2 ? Math.PI : 0)) * stride));
    rig.body.position.y = cower ? -0.12 : moving ? Math.abs(Math.sin(t * speed)) * 0.04 : 0;
    rig.body.position.x = cower ? Math.sin(t * 55) * 0.018 : 0;
    rig.head.rotation.z = cower ? -0.3 : 0;
    for (const e of rig.eyes) e.scale.setScalar(scared ? 1.6 : 1);
    // The maul: rear up and swipe, pivoting on its hind feet (not its middle, which sank its rump into the ground).
    const since = (now - b.maulAt) / 1000;
    const rear = since < 1.2 ? Math.sin(Math.min(1, since * 3) * Math.PI) * 0.6 : 0;
    rig.body.rotation.z = rear;
    if (rear) {
      const p = rig.root.userData.hindFoot as THREE.Vector2;
      rig.body.position.x += p.x - (p.x * Math.cos(rear) - p.y * Math.sin(rear));
      rig.body.position.y += p.y - (p.x * Math.sin(rear) + p.y * Math.cos(rear));
    }
  }

  private updateBoulder(b: RollingBoulder) {
    let m = this.boulders.get(b.id);
    if (!m) {
      m = makeBoulder(toLen(b.radius), b.godMade, b.id);
      this.boulders.set(b.id, m);
      this.dynamic.add(m);
    }
    m.position.set(toX(b.body.position.x), toY(b.body.position.y), 0);
    m.rotation.z = -b.body.angle;
    this.seatRock(m, b);
    const halo = m.getObjectByName('halo');
    if (halo) {
      // Lie flat, cancelling the rock's roll ('ZYX' applies the un-roll last; the default order tipped the ring
      // over as the rock turned, dipping it into the ground).
      halo.rotation.set(Math.PI / 2, 0, b.body.angle, 'ZYX');
      // The halo means "this will smite him": a god-boulder at rest is just a rock.
      halo.visible = b.lethal;
    }
  }

  /**
   * The physics boulder is a circle but the rock isn't round, so on its own it would sink into the ground on its
   * long side and hover on its flat side. While it's on the ground, slide it along the ground's normal so its
   * lowest point sits on the ground, whichever way it has rolled. It bobs a little as it rolls, like a lumpy rock.
   */
  private seatRock(m: THREE.Object3D, b: RollingBoulder) {
    const reach = m.userData.reach as Float32Array | undefined;
    if (!reach) return;
    const r = toLen(b.radius);
    const x = b.body.position.x;
    const ground = -this.sim.slopeAt(x); // the ground's angle, rising to the right
    const nx = -Math.sin(ground);
    const ny = Math.cos(ground);
    // How far the circle's edge is off the ground (0 when it's rolling along it). Fade out as it leaves it.
    const gap = (m.position.y - toY(this.sim.terrain.heightAt(x))) * ny - r;
    const touching = Math.min(1, Math.max(0, 1 - gap / (0.5 * r)));
    if (touching === 0) return;
    // The rock's reach toward the ground, looked up in its own (rolled) frame.
    const n = reach.length;
    const a = Math.atan2(-ny, -nx) - m.rotation.z;
    const k = Math.round((a / (2 * Math.PI)) * n);
    const shift = (r - reach[((k % n) + n) % n]) * touching;
    m.position.x -= nx * shift;
    m.position.y -= ny * shift;
  }

  private updatePillars(pillars: Pillar[], t: number) {
    const live = new Set<number>();
    const cfg = POWERS.earth;
    const w = toLen(cfg.width);
    const WARN_MS = 1600;
    for (const p of pillars) {
      live.add(p.id);
      let v = this.pillars.get(p.id);
      if (!v) {
        const mesh = new THREE.Group();
        const rock = part(new THREE.BoxGeometry(w, 1, 2.2), 0x8a7462, { outline: 0.03 });
        const rockMat = (rock.material as THREE.MeshToonMaterial).clone();
        rock.material = rockMat;
        rock.position.y = -0.5;
        rock.name = 'rock';
        const grass = part(new THREE.BoxGeometry(w + 0.08, 0.16, 2.3), COLORS.grass, { outline: 0.02 });
        const grassMat = (grass.material as THREE.MeshToonMaterial).clone();
        grass.material = grassMat;
        grass.position.y = -0.06;

        // Jagged fracture cracks on the front face, revealed as the pillar is about to collapse.
        const cracks = new THREE.Group();
        const crackMat = toon(0x231a15);
        for (const [cx, cy, len, ang] of [
          [-0.22, -0.35, 0.52, -0.55],
          [0.18, -0.55, 0.48, 0.62],
          [-0.05, -0.78, 0.6, -0.35],
          [0.24, -0.26, 0.34, 0.85],
        ]) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.055, 0.02), crackMat);
          seg.position.set(cx, cy, 1.12);
          seg.rotation.z = ang;
          cracks.add(seg);
        }
        cracks.visible = false;

        // Shrinking warning bar tucked under the front grass lip so remaining hold time reads at a glance.
        const timerBar = new THREE.Group();
        const barW = w * 0.92;
        const barBg = new THREE.Mesh(
          new THREE.BoxGeometry(barW + 0.06, 0.14, 0.02),
          new THREE.MeshBasicMaterial({ color: 0x1b1d2b }),
        );
        const timerMat = new THREE.MeshBasicMaterial({ color: 0xffc93c });
        const timerFill = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.09, 0.03), timerMat);
        timerFill.position.z = 0.01;
        timerBar.add(barBg, timerFill);
        timerBar.position.set(0, -0.22, 1.16);
        timerBar.visible = false;

        // Small rock pebbles that shake loose and tumble down during collapse warning.
        const pebbles: THREE.Mesh[] = [];
        const pebbleGeo = new THREE.DodecahedronGeometry(0.08, 0);
        for (let i = 0; i < 4; i++) {
          const pb = part(pebbleGeo, 0x7a6555, { outline: 0.014 });
          pb.visible = false;
          mesh.add(pb);
          pebbles.push(pb);
        }

        mesh.add(rock, grass, cracks, timerBar);
        const ghost = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 1, 2.2)),
          new THREE.LineBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.8 }),
        );
        v = { mesh, ghost, rockMat, grassMat, cracks, timerBar, timerFill, timerMat, pebbles };
        this.pillars.set(p.id, v);
        this.dynamic.add(mesh, ghost);
      }

      const h = toLen(p.h);
      const base = toY(p.baseY);
      const elapsed = this.sim.now - p.phaseAt;
      const holdLeft = Math.max(0, cfg.holdMs - elapsed);
      const warnFrac = p.phase === 'hold' ? THREE.MathUtils.clamp(1 - holdLeft / WARN_MS, 0, 1) : p.phase === 'sink' ? 1 : 0;
      const warning = warnFrac > 0;

      // Escalating horizontal rumble shake during windup, collapse warning, and sinking.
      let jitter = 0;
      if (p.phase === 'windup') jitter = Math.sin(t * 90) * 0.04;
      else if (warning) jitter = Math.sin(t * (38 + warnFrac * 42) + p.id) * (0.025 + warnFrac * 0.075);

      v.mesh.position.set(toX(p.x) + jitter, base + h, 0);
      const rock = v.mesh.getObjectByName('rock')!;
      rock.scale.y = Math.max(0.01, h);
      rock.position.y = -Math.max(0.01, h) / 2;
      v.mesh.visible = p.h > 0.5;
      const th = toLen(p.targetH);
      v.ghost.visible = p.phase === 'windup';
      v.ghost.scale.y = th;
      v.ghost.position.set(toX(p.x), base + th / 2, 0);

      // Visual warning: cracks, pulsing amber-red emissive tint, shrinking timer bar, and falling pebbles.
      v.cracks.visible = warning && h > 0.4;
      if (v.cracks.visible) {
        const s = 0.75 + warnFrac * 0.45;
        v.cracks.scale.set(s, Math.min(1.15, h * 0.65), 1);
      }

      if (warning) {
        const pulse = 0.5 + 0.5 * Math.sin(t * (10 + warnFrac * 18));
        const glow = (0.22 + warnFrac * 0.55) * (0.45 + 0.55 * pulse);
        v.rockMat.emissive.setRGB(glow * 1.0, glow * 0.34, glow * 0.08);
        v.grassMat.emissive.setRGB(glow * 0.7, glow * 0.22, glow * 0.05);
        v.mesh.scale.x = 1 + (0.03 + warnFrac * 0.06) * pulse;
      } else {
        v.rockMat.emissive.setRGB(0, 0, 0);
        v.grassMat.emissive.setRGB(0, 0, 0);
        v.mesh.scale.x = 1;
      }

      const showBar = p.phase === 'hold' && holdLeft <= WARN_MS;
      v.timerBar.visible = showBar;
      if (showBar) {
        const frac = THREE.MathUtils.clamp(holdLeft / WARN_MS, 0.02, 1);
        const barW = w * 0.92;
        v.timerFill.scale.x = frac;
        v.timerFill.position.x = -(barW * (1 - frac)) / 2;
        v.timerMat.color.setHex(frac > 0.45 ? 0xffb833 : 0xff3b3b);
      }

      v.pebbles.forEach((pb, idx) => {
        pb.visible = warning && h > 0.35;
        if (!pb.visible) return;
        const cycle = (t * (1.5 + warnFrac * 1.2) + idx * 0.27 + p.id * 0.13) % 1;
        const side = idx % 2 === 0 ? -1 : 1;
        pb.position.set(side * (w * 0.42 + cycle * 0.35), -0.18 - cycle * cycle * Math.min(h, 2.6), 1.15 + (idx - 1.5) * 0.06);
        pb.rotation.set(t * 7 + idx, t * 5, t * 6);
        pb.scale.setScalar(1 - cycle * 0.65);
      });
    }
    for (const [id, v] of this.pillars) {
      if (!live.has(id)) {
        v.rockMat.dispose();
        v.grassMat.dispose();
        v.timerMat.dispose();
        this.dynamic.remove(v.mesh, v.ghost);
        this.pillars.delete(id);
      }
    }
  }

  /** Red target reticles where god-boulders are about to land: while they wind up, and all the way down. */
  private updateMarkers(t: number) {
    const sim = this.sim;
    const pend = sim.powers.pending.map((p) => p.x);
    for (const h of sim.hazards) {
      const b = h as RollingBoulder;
      const falling = b.godMade && b.body.velocity.y > 2;
      if (h.kind === 'boulder' && falling && sim.terrain.heightAt(b.x) - b.body.position.y > b.radius + 6) pend.push(b.x);
    }
    while (this.markers.length < pend.length) {
      const m = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 0.47, 24),
        new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, depthTest: false }),
      );
      const beam = new THREE.Mesh(
        new THREE.PlaneGeometry(0.08, 14),
        new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      beam.position.y = 7;
      ring.renderOrder = 10;
      m.add(ring, beam);
      this.dynamic.add(m);
      this.markers.push(m);
    }
    this.markers.forEach((m, i) => {
      const x = pend[i];
      m.visible = x !== undefined;
      if (x === undefined) return;
      m.position.set(toX(x), toY(sim.terrain.heightAt(x)) + 0.5, 0.6);
      m.scale.setScalar(1 + Math.sin(t * 25) * 0.12);
    });
  }
}

/** Where a bear's hind feet touch the ground, in its body's frame (it's built facing +x, so they're at the back). */
function hindFoot(rig: BearRig) {
  rig.root.updateMatrixWorld(true);
  const toBody = rig.body.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const hind = [...rig.legs].sort((a, b) => a.position.x - b.position.x).slice(0, 2);
  for (const leg of hind) box.expandByObject(leg);
  const centre = box.getCenter(new THREE.Vector3());
  const foot = new THREE.Vector3(centre.x, box.min.y, centre.z).applyMatrix4(toBody);
  return new THREE.Vector2(foot.x, foot.y);
}

export type { Hazard };
