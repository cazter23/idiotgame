import * as THREE from 'three';
import type { EarthSkinId, PowerFxId } from '../sim/citations';
import type { Pillar } from '../sim/powers';
import { POWERS, SYNERGY } from '../sim/config';
import { toLen, toX, toY } from './coords';
import { DEFAULT_BIOME_MAP, type Biome, type BiomeMap, type BiomePalette } from './biomes';
import { part, toon } from './materials';
import { getPowerFxRecipe } from './power-fx-themes';
import { COOP_RING_GEO, coopAccentHex, makeCoopMaterial } from './coop-accent';
import { buildEarthSkinModel, type EarthSkinModel } from './models/power-cosmetics';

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

/** Build a jagged V-fracture crack polygon so collapse cracks read like split stone, not straight bars. */
function makeJaggedCrackGeo(len: number, zig: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const h = len * 0.5;
  const w = 0.036;
  s.moveTo(-h, 0);
  s.lineTo(-h * 0.35, zig + w);
  s.lineTo(h * 0.15, -zig * 0.7 + w);
  s.lineTo(h, 0);
  s.lineTo(h * 0.15, -zig * 0.7 - w);
  s.lineTo(-h * 0.35, zig - w);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false });
  g.translate(0, 0, -0.0125);
  return g;
}

// Every pillar is the same shape (for a given width), so they all share one set of shapes and fixed materials.
// Each pillar used to make its own, and they stayed on the GPU after it sank, a dozen or so per wall, until
// the page was reloaded. Only the materials a pillar tints during its warning are its own (see clear()).
const CRACK_SHAPES = CRACKS.map(([, , len], idx) => makeJaggedCrackGeo(len, idx % 2 === 0 ? 0.07 : -0.065));
const PEBBLE_SHAPE = new THREE.DodecahedronGeometry(0.08, 0);
const CAP_ACCENT_SHAPE = new THREE.DodecahedronGeometry(0.075, 0);
const BOLT_SHAPE = new THREE.BoxGeometry(0.055, 0.48, 0.045);
const BAR_BACK_MAT = new THREE.MeshBasicMaterial({ color: 0x1b1d2b });
const GHOST_MAT = new THREE.LineBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.8 });
const ghostMatCache = new Map<number, THREE.LineBasicMaterial>([[0xfff3a0, GHOST_MAT]]);
const shapesByWidth = new Map<number, ReturnType<typeof makeShapes>>();

function ghostMatFor(color: number): THREE.LineBasicMaterial {
  let mat = ghostMatCache.get(color);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    ghostMatCache.set(color, mat);
  }
  return mat;
}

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
  const strata = new THREE.ExtrudeGeometry(chamferedRectShape(w + 0.05, 2.26, 0.14), {
    depth: 0.11,
    bevelEnabled: false,
  });
  strata.rotateX(-Math.PI / 2);
  strata.translate(0, -0.055, 0);
  return {
    rock: facet(rock),
    grass: facet(grass),
    strata: facet(strata),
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
  rock: THREE.Mesh;
  grass: THREE.Mesh;
  strata: THREE.Mesh[];
  custom?: EarthSkinModel;
  rockMat: THREE.MeshToonMaterial;
  grassMat: THREE.MeshToonMaterial;
  baseRockEmissive: THREE.Color;
  baseCapEmissive: THREE.Color;
  simX: number;
  capAccents: THREE.Mesh[];
  cracks: THREE.Group;
  timerBar: THREE.Group;
  timerFill: THREE.Mesh;
  timerMat: THREE.MeshBasicMaterial;
  pebbles: THREE.Mesh[];
  bolts: THREE.Group;
  boltMat: THREE.MeshBasicMaterial;
  coopRing: THREE.Mesh;
  coopRingMat: THREE.MeshBasicMaterial;
}

/**
 * Your earth pillars: the rock rising out of the ground, the outline of how high it will go while it winds up,
 * and the warning before it sinks. Keeps one view per pillar the sim has, under `parent`.
 */
export class PillarView {
  private pillars = new Map<number, PillarParts>();
  private live = new Set<number>();
  private powerFxId: PowerFxId = 'classic';
  private earthSkin: EarthSkinId = 'classic';
  private lastBiomes: BiomeMap = DEFAULT_BIOME_MAP;

  constructor(private parent: THREE.Object3D) {}

  setPowerFxTheme(id: PowerFxId) {
    if (this.powerFxId === id) return;
    this.powerFxId = id;
    for (const v of this.pillars.values()) {
      this.applyThemeToPillar(v, this.lastBiomes);
    }
  }

  setEarthSkin(id: EarthSkinId) {
    if (this.earthSkin === id) return;
    this.earthSkin = id;
    const w = toLen(POWERS.earth.width);
    for (const v of this.pillars.values()) {
      this.syncCustomModel(v, w);
      this.applyThemeToPillar(v, this.lastBiomes);
    }
  }

  private syncCustomModel(v: PillarParts, w: number) {
    if (this.earthSkin === 'classic') {
      if (v.custom) {
        v.mesh.remove(v.custom.group);
        v.custom = undefined;
      }
      return;
    }
    if (v.custom && v.custom.skinId !== this.earthSkin) {
      v.mesh.remove(v.custom.group);
      v.custom = undefined;
    }
    if (!v.custom) {
      v.custom = buildEarthSkinModel(this.earthSkin, w);
      v.mesh.add(v.custom.group);
    }
  }

  private applyThemeToPillar(v: PillarParts, biomes: BiomeMap) {
    const pillarFx = getPowerFxRecipe(this.powerFxId).pillar;
    const classic = this.earthSkin === 'classic';
    v.rock.visible = classic;
    v.grass.visible = classic;
    if (pillarFx) {
      v.rockMat.color.setHex(pillarFx.rock);
      v.baseRockEmissive.setHex(pillarFx.rockEmissive);
      v.grassMat.color.setHex(pillarFx.cap);
      v.baseCapEmissive.setHex(pillarFx.capEmissive);
      v.ghost.material = ghostMatFor(pillarFx.ghost);
      const pebMat = toon(pillarFx.pebble);
      for (const pb of v.pebbles) pb.material = pebMat;
      const showAccents = classic && pillarFx.capAccent !== undefined;
      const accentMat = showAccents ? toon(pillarFx.capAccent!) : null;
      for (const acc of v.capAccents) {
        acc.visible = showAccents;
        if (accentMat) acc.material = accentMat;
      }
    } else {
      biomes.color(v.simX, PILLAR_ROCK, v.rockMat.color);
      v.baseRockEmissive.setRGB(0, 0, 0);
      biomes.color(v.simX, PILLAR_CAP, v.grassMat.color);
      v.baseCapEmissive.copy(SNOW_CAP_GLOW).multiplyScalar(biomes.blendAt(v.simX).ridge);
      v.ghost.material = GHOST_MAT;
      const pebMat = toon(PILLAR_PEBBLE[biomes.at(v.simX)]);
      for (const pb of v.pebbles) pb.material = pebMat;
      for (const acc of v.capAccents) acc.visible = false;
    }
    v.rockMat.emissive.copy(v.baseRockEmissive);
    v.grassMat.emissive.copy(v.baseCapEmissive);
  }

  update(pillars: Pillar[], now: number, t: number, biomes: BiomeMap = DEFAULT_BIOME_MAP, reduced = false, coopActive = false) {
    this.lastBiomes = biomes;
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
        rock.material = rockMat;
        rock.position.y = -0.5;
        rock.name = 'rock';
        const grass = part(shapes.grass, PILLAR_CAP[0], { outline: 0.02 });
        const grassMat = (grass.material as THREE.MeshToonMaterial).clone();
        grass.material = grassMat;
        grass.position.y = -0.06;

        // Subtle carved horizontal stone-strata bands breaking up the classic vertical shaft.
        const strataGroup = new THREE.Group();
        const strata: THREE.Mesh[] = [];
        for (let sIdx = 0; sIdx < 2; sIdx++) {
          const band = new THREE.Mesh(shapes.strata, rockMat);
          band.castShadow = false;
          band.receiveShadow = true;
          band.scale.set(1.015 - sIdx * 0.008, 1, 1.01);
          band.visible = false;
          strataGroup.add(band);
          strata.push(band);
        }

        // Optional decorative cap chips for themed pillars (e.g. Sakura petals, Volcanic embers, Inkpop trim).
        const capAccents: THREE.Mesh[] = [];
        for (const [ax, az, sc] of [
          [-w * 0.28, 0.72, 1.0],
          [w * 0.22, 0.56, 0.85],
          [0.02, 0.88, 0.9],
        ] as const) {
          const acc = part(CAP_ACCENT_SHAPE, 0xff8fb8, { outline: 0.014, castShadow: false });
          acc.position.set(ax, 0.045, az);
          acc.scale.set(sc * 1.15, sc * 0.55, sc * 1.15);
          acc.visible = false;
          mesh.add(acc);
          capAccents.push(acc);
        }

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

        // Shared-geometry lightning arcs around the sides while electrified by a storm bolt.
        const bolts = new THREE.Group();
        const boltMat = new THREE.MeshBasicMaterial({ color: 0x8ff6ff, transparent: true, opacity: 0.9 });
        for (let i = 0; i < 3; i++) {
          bolts.add(new THREE.Mesh(BOLT_SHAPE, boltMat));
        }
        bolts.visible = false;

        // Small rock pebbles that shake loose and tumble down during collapse warning.
        const pebbleColor = PILLAR_PEBBLE[biomes.at(p.x)];
        const pebbles: THREE.Mesh[] = [];
        for (let i = 0; i < 4; i++) {
          const pb = part(PEBBLE_SHAPE, pebbleColor, { outline: 0.014 });
          pb.visible = false;
          mesh.add(pb);
          pebbles.push(pb);
        }

        const coopRingMat = makeCoopMaterial();
        const coopRing = new THREE.Mesh(COOP_RING_GEO, coopRingMat);
        coopRing.name = 'coopPillarRing';
        coopRing.rotation.x = -Math.PI / 2;
        coopRing.position.y = 0.08;
        coopRing.renderOrder = 17;
        coopRing.visible = false;
        mesh.add(rock, grass, strataGroup, cracks, timerBar, bolts, coopRing);
        const ghost = new THREE.LineSegments(shapes.ghost, GHOST_MAT);
        const baseRockEmissive = new THREE.Color(0x000000);
        const baseCapEmissive = new THREE.Color(0x000000);
        v = {
          mesh,
          ghost,
          rock,
          grass,
          strata,
          rockMat,
          grassMat,
          baseRockEmissive,
          baseCapEmissive,
          simX: p.x,
          capAccents,
          cracks,
          timerBar,
          timerFill,
          timerMat,
          pebbles,
          bolts,
          boltMat,
          coopRing,
          coopRingMat,
        };
        this.applyThemeToPillar(v, biomes);
        this.pillars.set(p.id, v);
        this.parent.add(mesh, ghost);
      }

      const h = toLen(p.h);
      const base = toY(p.baseY);
      const elapsed = now - p.phaseAt;
      const holdLeft = Math.max(0, cfg.holdMs - elapsed);
      const warnFrac = p.phase === 'hold' ? THREE.MathUtils.clamp(1 - holdLeft / WARN_MS, 0, 1) : p.phase === 'sink' ? 1 : 0;
      const electrified = p.electrifiedUntil !== undefined && now < p.electrifiedUntil;
      const electrifiedLeft = electrified ? Math.max(0, p.electrifiedUntil! - now) : 0;
      const warning = !electrified && warnFrac > 0;

      // Escalating horizontal rumble shake during windup, collapse warning, electrified buzz, and sinking.
      let jitter = 0;
      if (p.phase === 'windup') jitter = Math.sin(t * 90) * 0.04;
      else if (electrified) jitter = Math.sin(t * 46 + p.id) * 0.014;
      else if (warning) jitter = Math.sin(t * (38 + warnFrac * 42) + p.id) * (0.025 + warnFrac * 0.075);

      v.mesh.position.set(toX(p.x) + jitter, base + h, 0);
      this.syncCustomModel(v, w);
      const classic = this.earthSkin === 'classic';
      v.rock.visible = classic;
      v.grass.visible = classic;
      if (classic) {
        for (const acc of v.capAccents) {
          const showAccents = getPowerFxRecipe(this.powerFxId).pillar?.capAccent !== undefined;
          acc.visible = showAccents;
        }
      } else {
        for (const acc of v.capAccents) acc.visible = false;
      }
      if (classic) {
        v.rock.scale.y = Math.max(0.01, h);
        v.rock.position.y = -Math.max(0.01, h) / 2;
        v.strata.forEach((band, sIdx) => {
          band.visible = h > 0.7 + sIdx * 0.5;
          band.position.y = -h * (0.36 + sIdx * 0.34);
        });
      } else {
        for (const band of v.strata) band.visible = false;
        v.custom?.setHeight(h);
        v.custom?.animate?.(reduced ? 0 : t);
      }
      v.mesh.visible = p.h > 0.5;
      v.coopRing.visible = coopActive && p.actor !== undefined && p.h > 0.15;
      if (v.coopRing.visible) {
        v.coopRingMat.color.setHex(coopAccentHex(p.actor));
        v.coopRing.scale.setScalar(Math.max(0.35, w * 0.72));
      }
      const th = toLen(p.targetH);
      v.ghost.visible = p.phase === 'windup';
      v.ghost.scale.y = th;
      v.ghost.position.set(toX(p.x), base + th / 2, 0);

      // Visual warning: cracks (on classic stone depth), pulsing glow, shrinking timer bar, and falling pebbles.
      v.cracks.visible = classic && warning && h > 0.4;
      if (v.cracks.visible) {
        const s = 0.75 + warnFrac * 0.45;
        v.cracks.scale.set(s, Math.min(1.15, h * 0.65), 1);
      }

      if (electrified) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 24 + p.id * 1.7);
        // Energetic cyan-gold shimmer while the pillar holds its captured charge.
        v.rockMat.emissive.setRGB(0.12 + 0.22 * pulse, 0.55 + 0.3 * pulse, 0.7 + 0.28 * pulse);
        v.grassMat.emissive.setRGB(0.6 + 0.35 * pulse, 0.48 + 0.25 * pulse, 0.12 + 0.1 * pulse);
        v.mesh.scale.x = 1 + 0.03 * pulse;
        v.bolts.visible = h > 0.35;
        if (v.bolts.visible) {
          v.boltMat.color.setHex(Math.sin(t * 20 + p.id) > 0 ? 0x8ff6ff : 0xffe870);
          v.boltMat.opacity = 0.62 + 0.38 * pulse;
          v.bolts.children.forEach((bolt, idx) => {
            const flick = 0.5 + 0.5 * Math.sin(t * (34 + idx * 9) + p.id + idx * 2.1);
            const side = idx % 2 === 0 ? -1 : 1;
            const frac = 0.24 + idx * 0.26;
            bolt.position.set(
              side * (w * 0.58 + 0.05 * flick),
              -h * frac + 0.14 * Math.sin(t * 18 + idx),
              (idx - 1) * 0.08,
            );
            bolt.rotation.set(Math.sin(t * 14 + idx) * 0.5, 0, side * 0.4 + 0.3 * Math.sin(t * 22 + idx + p.id));
            bolt.scale.set(1, Math.max(0.55, Math.min(2.4, h * 0.22)) * (0.85 + 0.25 * flick), 1);
          });
        }
      } else if (warning) {
        const pulse = 0.5 + 0.5 * Math.sin(t * (10 + warnFrac * 18));
        const glow = (0.22 + warnFrac * 0.55) * (0.45 + 0.55 * pulse);
        v.rockMat.emissive.setRGB(glow * 1.0, glow * 0.34, glow * 0.08);
        v.grassMat.emissive.setRGB(glow * 0.7, glow * 0.22, glow * 0.05);
        v.mesh.scale.x = 1 + (0.03 + warnFrac * 0.06) * pulse;
        v.bolts.visible = false;
      } else {
        v.rockMat.emissive.copy(v.baseRockEmissive);
        v.grassMat.emissive.copy(v.baseCapEmissive);
        v.mesh.scale.x = 1;
        v.bolts.visible = false;
      }

      const showBar = electrified || (p.phase === 'hold' && holdLeft <= WARN_MS);
      v.timerBar.visible = showBar;
      if (showBar) {
        const frac = electrified
          ? THREE.MathUtils.clamp(electrifiedLeft / Math.max(1, SYNERGY.electrifiedMs), 0.02, 1)
          : THREE.MathUtils.clamp(holdLeft / WARN_MS, 0.02, 1);
        const barW = w * 0.92;
        v.timerFill.scale.x = frac;
        v.timerFill.position.x = -(barW * (1 - frac)) / 2;
        v.timerMat.color.setHex(electrified ? 0x5ef2ff : frac > 0.45 ? 0xffb833 : 0xff3b3b);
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
        v.boltMat.dispose();
        v.coopRingMat.dispose();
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
      v.boltMat.dispose();
      v.coopRingMat.dispose();
      this.parent.remove(v.mesh, v.ghost);
    }
    this.pillars.clear();
  }
}
