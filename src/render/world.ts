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
  makeCloud,
  makeCoin,
  makeFish,
  makeGrave,
  makeMountain,
  makeRock,
  makeShrine,
  makeSign,
  makeTree,
  type BearRig,
} from './models';

const DEPTH = FRONT_Z - BACK_Z;
const BOTTOM_PX = 3900;

/** Small deterministic RNG so scenery is the same every run. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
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
  private markers: THREE.Group[] = [];
  private flag!: THREE.Mesh;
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

    // Colour by face: grass on exposed top, muddy bed in ponds, dark rock in chasms,
    // and depth-shaded rock on cliff faces.
    const pos = ng.attributes.position;
    const nor = ng.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const grassA = new THREE.Color(COLORS.grass);
    const grassB = new THREE.Color(0x5daa3c);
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
      for (let j = 0; j < 3; j++) {
        const x = pos.getX(i + j);
        const y = pos.getY(i + j);
        if (up) {
          if (inPond) c.copy(shade > 0.5 ? pondBedA : pondBedB);
          else if (inChasm) c.copy(shade > 0.5 ? chasmFloorA : chasmFloorB);
          else c.copy(shade > 0.5 ? grassA : grassB);
        } else {
          const surface = toY(surfaceTopAt(fromX(x)));
          const depth = THREE.MathUtils.clamp((surface - y) / 12, 0, 1);
          c.copy(rockTop).lerp(rockDeep, depth);
        }
        colors.set([c.r, c.g, c.b], (i + j) * 3);
      }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(ng, toonVertexColors());
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // A cartoon grass lip along the front edge, skipping submerged pond basins and chasm pits.
    const lip: number[] = [];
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
      const z = FRONT_Z + 0.02;
      const h = 0.22;
      // Counter-clockwise from the front so the faces point at the camera.
      lip.push(ax, ay + 0.02, z, bx, by - h, z, bx, by + 0.02, z, ax, ay + 0.02, z, ax, ay - h, z, bx, by - h, z);
    }
    const lipGeo = new THREE.BufferGeometry();
    lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lip, 3));
    lipGeo.computeVertexNormals();
    this.group.add(new THREE.Mesh(lipGeo, toon(0x4f9a33)));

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
    const blocked = (x: number) =>
      sim.level.ponds.some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
      sim.level.chasms.some((c) => x > c.x1 - 30 && x < c.x2 + 30);
    const last = sim.level.surface[sim.level.surface.length - 2].x;
    // Trees and rocks behind the lane.
    for (let x = -300; x < last; x += 70 + r() * 90) {
      if (blocked(x)) continue;
      const y = toY(sim.terrain.heightAt(x)) - 0.05;
      const z = BACK_Z + 0.8 + r() * 3.6;
      const obj = r() < 0.65 ? makeTree(0.9 + r() * 0.9, 0.28 + r() * 0.08) : makeRock(0.6 + r() * 0.9);
      obj.position.set(toX(x), y, z);
      obj.rotation.y = r() * Math.PI;
      this.decor.add(obj);
    }
    // A few low rocks in front of the lane, for depth.
    for (let x = -200; x < last; x += 260 + r() * 300) {
      if (blocked(x)) continue;
      const rock = makeRock(0.35 + r() * 0.35);
      rock.position.set(toX(x), toY(sim.terrain.heightAt(x)) - 0.05, FRONT_Z - 0.6 - r() * 0.5);
      this.decor.add(rock);
    }
  }

  private buildBackdrop() {
    const r = rng(3);
    const colors = [0x86a9cc, 0x7b9ec4, 0x93b4d4];
    // Distant range: far back, bases well below the lane so peaks rise behind it.
    for (let i = 0; i < 16; i++) {
      const x = -180 + i * 40 + r() * 20;
      const laneY = toY(this.sim.terrain.heightAt(Math.max(0, Math.min(8000, fromX(x)))));
      const m = makeMountain(45 + r() * 40, 70 + r() * 80, colors[i % 3]);
      m.position.set(x, laneY - 70 - r() * 20, -260 - r() * 60);
      this.decor.add(m);
    }
    for (let i = 0; i < 14; i++) {
      const x = -60 + i * 22 + r() * 12;
      const laneY = toY(this.sim.terrain.heightAt(Math.max(0, Math.min(8000, fromX(x)))));
      const cl = makeCloud(3 + r() * 3);
      cl.position.set(x, laneY + 22 + r() * 22, -130 - r() * 40);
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

    const sign = makeSign('BASE CAMP');
    sign.position.set(toX(start.x - 140), toY(this.sim.terrain.heightAt(start.x - 140)), -1.2);
    this.group.add(sign);

    const sy = toY(this.sim.terrain.heightAt(summitX));
    const pole = part(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), 0xdddddd, { outline: 0.02 });
    pole.position.set(toX(summitX), sy + 1.5, -0.8);
    this.group.add(pole);
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0);
    flagShape.lineTo(1.4, -0.4);
    flagShape.lineTo(0, -0.8);
    this.flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), new THREE.MeshToonMaterial({ color: 0xe63946, side: THREE.DoubleSide }));
    this.flag.position.set(toX(summitX) + 0.05, sy + 3, -0.8);
    this.group.add(this.flag);
  }

  // ------------------------------------------------------------------ dynamic

  update(dt: number, t: number) {
    const sim = this.sim;
    const seen = new Set<number>();
    for (const h of sim.hazards) {
      seen.add(h.id);
      if (h.kind === 'bear') this.updateBear(h as Bear, t);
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
      m.position.set(toX(s.x), toY(s.y), -0.9);
      this.dynamic.add(m);
      this.flames.push(m.getObjectByName('flame')!);
    }
    while (this.graveCount < sim.graves.length) {
      const gr = sim.graves[this.graveCount++];
      const m = makeGrave();
      m.position.set(toX(gr.x), toY(gr.y) - 0.05, -1.3 - Math.random() * 0.8);
      this.dynamic.add(m);
    }
    for (const f of this.flames) {
      f.scale.set(1 + Math.sin(t * 17) * 0.15, 1 + Math.sin(t * 11) * 0.25, 1);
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
    this.flag.rotation.y = Math.sin(t * 3) * 0.3;
  }

  private updateBear(b: Bear, t: number) {
    let rig = this.bears.get(b.id);
    if (!rig) {
      rig = makeBear();
      this.bears.set(b.id, rig);
      this.dynamic.add(rig.root);
    }
    const now = this.sim.now;
    rig.root.position.set(toX(b.x), toY(b.body.position.y), -0.2);
    const face = b.facing;
    rig.root.rotation.y = face > 0 ? -0.35 : Math.PI + 0.35;
    const scared = b.scared(now);
    const speed = scared ? 22 : 7;
    rig.legs.forEach((l, i) => (l.rotation.z = Math.sin(t * speed + (i % 2 ? Math.PI : 0)) * (scared ? 0.7 : 0.35)));
    rig.body.position.y = Math.abs(Math.sin(t * speed)) * 0.04;
    for (const e of rig.eyes) e.scale.setScalar(scared ? 1.6 : 1);
    // The maul: rear up and swipe.
    const since = (now - b.maulAt) / 1000;
    rig.body.rotation.z = since < 1.2 ? Math.sin(Math.min(1, since * 3) * Math.PI) * 0.6 : 0;
  }

  private updateBoulder(b: RollingBoulder) {
    let m = this.boulders.get(b.id);
    if (!m) {
      m = makeBoulder(toLen(b.radius), b.godMade);
      this.boulders.set(b.id, m);
      this.dynamic.add(m);
    }
    m.position.set(toX(b.body.position.x), toY(b.body.position.y), 0);
    m.rotation.z = -b.body.angle;
    const halo = m.getObjectByName('halo');
    if (halo) halo.rotation.set(Math.PI / 2, 0, b.body.angle);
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

  /** Red target reticles where god-boulders are about to land. */
  private updateMarkers(t: number) {
    const pend = this.sim.powers.pending;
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
      const p = pend[i];
      m.visible = !!p;
      if (!p) return;
      m.position.set(toX(p.x), toY(this.sim.terrain.heightAt(p.x)) + 0.5, 0.6);
      m.scale.setScalar(1 + Math.sin(t * 25) * 0.12);
    });
  }
}

export type { Hazard };
