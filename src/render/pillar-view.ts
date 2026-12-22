import * as THREE from 'three';
import type { Pillar } from '../sim/powers';
import { POWERS } from '../sim/config';
import { toLen, toX, toY } from './coords';
import { DEFAULT_BIOME_MAP, type Biome, type BiomeMap, type BiomePalette } from './biomes';
import { part, toon } from './materials';

/** The collapse warning (cracks, glow, timer bar, falling pebbles) starts this long before a pillar sinks. */
const WARN_MS = 1600;

const PILLAR_ROCK: BiomePalette = [0x9a6d52, 0x857c6f, 0x9097a6];
const PILLAR_CAP: BiomePalette = [0x74b739, 0x89964b, 0xf0f4f8];
const PILLAR_PEBBLE: Record<Biome, number> = {
  meadow: 0x7c5640,
  alpine: 0x6b6459,
  ridge: 0x767e8d,
};
const SNOW_CAP_GLOW = new THREE.Color(0x1c2026);

/** Where the cracks run across a pillar's front face: [x, y, length, angle]. */
const CRACKS = [
  [-0.22, -0.35, 0.52, -0.55],
  [0.18, -0.55, 0.48, 0.62],
  [-0.05, -0.78, 0.6, -0.35],
  [0.24, -0.26, 0.34, 0.85],
] as const;

// Every pillar is the same shape (for a given width), so they all share one set of shapes and fixed materials.
// Each pillar used to make its own, and they stayed on the GPU after it sank, a dozen or so per wall, until
// the page was reloaded. Only the materials a pillar tints during its warning are its own (see clear()).
const CRACK_SHAPES = CRACKS.map(([, , len]) => new THREE.BoxGeometry(len, 0.055, 0.02));
const PEBBLE_SHAPE = new THREE.DodecahedronGeometry(0.08, 0);
const BAR_BACK_MAT = new THREE.MeshBasicMaterial({ color: 0x1b1d2b });
const GHOST_MAT = new THREE.LineBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.8 });
const shapesByWidth = new Map<number, ReturnType<typeof makeShapes>>();

/** Symmetric 8-vertex chamfered rectangle so stone pillars read carved rather than blocky. */
function chamferedRectShape(w: number, d: number, bevel: number) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.min(w, d) * bevel;
  const s = new THREE.Shape();
  s.moveTo(-hw + c, -hd);
  s.lineTo(hw - c, -hd);
  s.lineTo(hw, -hd + c);
  s.lineTo(hw, hd - c);
  s.lineTo(hw - c, hd);
  s.lineTo(-hw + c, hd);
  s.lineTo(-hw, hd - c);
  s.lineTo(-hw, -hd + c);
  s.closePath();
  return s;
}

function facet(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

function makeShapes(w: number) {
  const barW = w * 0.92;
  // Horizontal (XZ) chamfer only so scaling rock.scale.y = h never stretches the bevel.
  const rock = new THREE.ExtrudeGeometry(chamferedRectShape(w, 2.2, 0.13), { depth: 1, bevelEnabled: false });
  rock.rotateX(-Math.PI / 2);
  rock.translate(0, -0.5, 0);
  const grass = new THREE.ExtrudeGeometry(chamferedRectShape(w + 0.08, 2.3, 0.14), {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1,
  });
  grass.rotateX(-Math.PI / 2);
  grass.translate(0, -0.065, 0);
  return {
    rock: facet(rock),
    grass: facet(grass),
    barBack: new THREE.BoxGeometry(barW + 0.06, 0.14, 0.02),
    timerFill: new THREE.BoxGeometry(barW, 0.09, 0.03),
    ghost: new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 1, 2.2)),
  };
}

/** The shapes for pillars of width w (only changes if you tune the width). */
function shapesFor(w: number) {
  let shapes = shapesByWidth.get(w);
  if (!shapes) shapesByWidth.set(w, (shapes = makeShapes(w)));
  return shapes;
}

interface PillarParts {
  mesh: THREE.Group;
  ghost: THREE.LineSegments;
  rockMat: THREE.MeshToonMaterial;
  grassMat: THREE.MeshToonMaterial;
  baseCapEmissive: THREE.Color;
  cracks: THREE.Group;
  timerBar: THREE.Group;
  timerFill: THREE.Mesh;
  timerMat: THREE.MeshBasicMaterial;
  pebbles: THREE.Mesh[];
}

/**
 * Your earth pillars: the rock rising out of the ground, the outline of how high it will go while it winds up,
 * and the warning before it sinks. Keeps one view per pillar the sim has, under `parent`.
 */
export class PillarView {
  private pillars = new Map<number, PillarParts>();
  private live = new Set<number>();

  constructor(private parent: THREE.Object3D) {}

  update(pillars: Pillar[], now: number, t: number, biomes: BiomeMap = DEFAULT_BIOME_MAP) {
    const live = this.live;
    live.clear();
    const cfg = POWERS.earth;
    const w = toLen(cfg.width);
    for (const p of pillars) {
      live.add(p.id);
      let v = this.pillars.get(p.id);
      if (!v) {
        const shapes = shapesFor(w);
        const mesh = new THREE.Group();
        const rock = part(shapes.rock, PILLAR_ROCK[0], { outline: 0.03 });
        const rockMat = (rock.material as THREE.MeshToonMaterial).clone();
        biomes.color(p.x, PILLAR_ROCK, rockMat.color);
        rock.material = rockMat;
        rock.position.y = -0.5;
        rock.name = 'rock';
        const grass = part(shapes.grass, PILLAR_CAP[0], { outline: 0.02 });
        const grassMat = (grass.material as THREE.MeshToonMaterial).clone();
        biomes.color(p.x, PILLAR_CAP, grassMat.color);
        const baseCapEmissive = SNOW_CAP_GLOW.clone().multiplyScalar(biomes.blendAt(p.x).ridge);
        grassMat.emissive.copy(baseCapEmissive);
        grass.material = grassMat;
        grass.position.y = -0.06;

        // Jagged fracture cracks on the front face, revealed as the pillar is about to collapse.
        const cracks = new THREE.Group();
        const crackMat = toon(0x231a15);
        CRACKS.forEach(([cx, cy, , ang], i) => {
          const seg = new THREE.Mesh(CRACK_SHAPES[i], crackMat);
          seg.position.set(cx, cy, 1.12);
          seg.rotation.z = ang;
          cracks.add(seg);
        });
        cracks.visible = false;

        // Shrinking warning bar tucked under the front grass lip so remaining hold time reads at a glance.
        const timerBar = new THREE.Group();
        const barBg = new THREE.Mesh(shapes.barBack, BAR_BACK_MAT);
        const timerMat = new THREE.MeshBasicMaterial({ color: 0xffc93c });
        const timerFill = new THREE.Mesh(shapes.timerFill, timerMat);
        timerFill.position.z = 0.01;
        timerBar.add(barBg, timerFill);
        timerBar.position.set(0, -0.22, 1.16);
        timerBar.visible = false;

        // Small rock pebbles that shake loose and tumble down during collapse warning.
        const pebbleColor = PILLAR_PEBBLE[biomes.at(p.x)];
        const pebbles: THREE.Mesh[] = [];
        for (let i = 0; i < 4; i++) {
          const pb = part(PEBBLE_SHAPE, pebbleColor, { outline: 0.014 });
          pb.visible = false;
          mesh.add(pb);
          pebbles.push(pb);
        }

        mesh.add(rock, grass, cracks, timerBar);
        const ghost = new THREE.LineSegments(shapes.ghost, GHOST_MAT);
        v = { mesh, ghost, rockMat, grassMat, baseCapEmissive, cracks, timerBar, timerFill, timerMat, pebbles };
        this.pillars.set(p.id, v);
        this.parent.add(mesh, ghost);
      }

      const h = toLen(p.h);
      const base = toY(p.baseY);
      const elapsed = now - p.phaseAt;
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
        v.grassMat.emissive.copy(v.baseCapEmissive);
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
        this.parent.remove(v.mesh, v.ghost);
        this.pillars.delete(id);
      }
    }
  }

  /** Drop every pillar's view (a fresh climb). */
  clear() {
    for (const v of this.pillars.values()) {
      v.rockMat.dispose();
      v.grassMat.dispose();
      v.timerMat.dispose();
      this.parent.remove(v.mesh, v.ghost);
    }
    this.pillars.clear();
  }
}
