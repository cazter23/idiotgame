import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import { blunder } from '../../sim/levels/mt-blunder';
import { mirage } from '../../sim/levels/mt-mirage';
import { sizzle } from '../../sim/levels/mt-sizzle';
import type { CustomLookDef, LevelVisualTheme } from '../../sim/level';
import type { Sim } from '../../sim/sim';
import { BACK_Z, DECOR_BACK_Z, DECOR_FRONT_Z, FRONT_Z, toX, toY } from '../coords';
import { BiomeMap, biomeInk } from '../biomes';
import { slopeSinkY } from '../grounding';
import { part } from '../materials';
import { seededRng } from '../rng';
import { resolveTheme } from '../themes';
import { vignetteClearZones } from '../vignettes';
import type { PerchPoint } from '../wildlife';
import {
  makeBasaltColumn,
  makeBroadleafTree,
  makeFlowers,
  makeGrassTuft,
  makePalmTree,
  makeRock,
  makeSnowDrift,
  makeSnowyRock,
  makeTree,
  type DecorStyle,
} from '../models';
import {
  VOLC_TORCH_FOOT_GEO,
  makeCalderaTorch,
  makeCustomCrystalCluster,
  makeCustomGiantMushroom,
  makeOutcrop,
  makeSandstoneRuin,
  makeWindswept,
  pickBackdropProp,
} from './backdrop-props';
/**
 * Seat a low-profile foreground verge prop naturally ON TOP of the front terrain shelf (strictly inside
 * FRONT_Z so nothing ever floats off the vertical soil cutaway face), while capping its height below the
 * camera-to-Gary sightline so it never occludes Gary or hazards.
 */
function placeOnFrontVerge(obj: THREE.Object3D, simX: number, z: number, sim: Sim, maxHeight = 0.36) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const height = box.max.y - box.min.y;
  if (height > maxHeight && height > 1e-4) {
    obj.scale.y *= maxHeight / height;
    obj.updateMatrixWorld(true);
    box.setFromObject(obj);
  }
  const hw = Math.min(0.85, (box.max.x - box.min.x) * 0.5);
  const groundedY = slopeSinkY(sim, simX, hw, 0.04) - Math.min(0, box.min.y);
  // Keep every vertex inside the top tabletop shelf (FRONT_Z - 0.16) so wide props never poke past the lip.
  const halfD = (box.max.z - box.min.z) * 0.5;
  const clampedZ = Math.min(z, FRONT_Z - 0.16 - halfD);
  obj.position.set(toX(simX), groundedY, Math.max(1.25, clampedZ));
}

// Shared unit geometries for foreground clutter props (baked into static chunks with zero per-prop geo churn).
const FG_GEO = {
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cone5: new THREE.ConeGeometry(1, 1, 5),
  pebble: new THREE.DodecahedronGeometry(1, 0),
  sphere6: new THREE.SphereGeometry(1, 6, 4),
  sphere8: new THREE.SphereGeometry(1, 8, 5),
  leaf: new THREE.CircleGeometry(1, 5),
  twig: new THREE.CylinderGeometry(0.74, 1, 1, 4),
};

function makeFgGrassBlades(scale: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const blade = part(FG_GEO.cone4, color, {
      outline: false,
      castShadow: false,
    });
    blade.scale.set(0.055 * scale, (0.24 + (i % 2) * 0.1) * scale, 0.055 * scale);
    blade.position.set((i - 1.5) * 0.1 * scale, 0.12 * scale, ((i % 2) - 0.5) * 0.1);
    blade.rotation.z = (i - 1.5) * 0.16;
    g.add(blade);
  }
  return g;
}

function makeFgFernTip(scale: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const frond = part(FG_GEO.cone5, color, {
      outline: false,
      castShadow: false,
    });
    frond.scale.set(0.085 * scale, (0.34 - i * 0.04) * scale, 0.085 * 0.35 * scale);
    frond.position.set(0, 0.16 * scale, 0);
    frond.rotation.set(0.1, (i * Math.PI * 2) / 3, 0.55 + i * 0.12);
    g.add(frond);
  }
  return g;
}

function makeFgPebble(scale: number, tone: number, frosty = false): THREE.Group {
  const g = new THREE.Group();
  const stone = part(FG_GEO.pebble, tone, {
    outline: false,
    castShadow: false,
  });
  stone.scale.set(0.16 * 1.2 * scale, 0.16 * 0.55 * scale, 0.16 * 0.9 * scale);
  stone.position.y = 0.06 * scale;
  g.add(stone);
  if (frosty) {
    const cap = part(FG_GEO.sphere6, 0xf0f6fb, {
      outline: false,
      castShadow: false,
    });
    cap.scale.set(0.11 * 1.25 * scale, 0.11 * 0.32 * scale, 0.11 * 0.9 * scale);
    cap.position.y = 0.125 * scale;
    g.add(cap);
  }
  return g;
}

function makeFgFallenLeaves(scale: number, theme: LevelVisualTheme, themeOverrides?: CustomLookDef): THREE.Group {
  const g = new THREE.Group();
  const cols = resolveTheme(theme, themeOverrides).scenery.leafScatterColors;
  for (let i = 0; i < 4; i++) {
    const leaf = part(FG_GEO.leaf, cols[i % cols.length], {
      outline: false,
      castShadow: false,
    });
    leaf.scale.set(0.11 * 1.25 * scale, 0.11 * 0.72 * scale, 1);
    leaf.position.set((i - 1.5) * 0.14 * scale, 0.03 + i * 0.005, ((i % 2) - 0.5) * 0.16 * scale);
    leaf.rotation.set(-Math.PI / 2 + 0.08 * (i - 1), (i * 0.7) % Math.PI, 0);
    g.add(leaf);
  }
  return g;
}

function makeFgDryTwig(scale: number, theme: LevelVisualTheme, themeOverrides?: CustomLookDef): THREE.Group {
  const g = new THREE.Group();
  const col = resolveTheme(theme, themeOverrides).scenery.twigColor;
  const twig = part(FG_GEO.twig, col, {
    outline: false,
    castShadow: false,
  });
  twig.scale.set(0.03 * scale, 0.42 * scale, 0.03 * scale);
  twig.rotation.z = Math.PI / 2 + 0.16;
  twig.position.set(0, 0.04 * scale, 0);
  const fork = part(FG_GEO.twig, col, {
    outline: false,
    castShadow: false,
  });
  fork.scale.set(0.02 * scale, 0.22 * scale, 0.02 * scale);
  fork.rotation.set(0.2, 0, 2.2);
  fork.position.set(0.09 * scale, 0.07 * scale, 0);
  g.add(twig, fork);
  return g;
}

function makeFgSnowMound(scale: number): THREE.Group {
  const g = new THREE.Group();
  const mound = part(FG_GEO.sphere8, 0xf2f7fc, {
    outline: false,
    castShadow: false,
  });
  mound.scale.set(0.22 * 1.25 * scale, 0.22 * 0.42 * scale, 0.22 * 0.9 * scale);
  mound.position.y = 0.07 * scale;
  g.add(mound);
  return g;
}

function makeFgLowLeaf(scale: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = part(FG_GEO.cone4, color, {
      outline: false,
      castShadow: false,
    });
    blade.scale.set(0.06 * scale, 0.18 * scale, 0.06 * scale);
    blade.position.set((i - 1) * 0.09 * scale, 0.07 * scale, ((i % 2) - 0.5) * 0.08 * scale);
    blade.rotation.z = (i - 1) * 0.3;
    g.add(blade);
  }
  return g;
}

function makeFgIceShard(scale: number): THREE.Group {
  const g = new THREE.Group();
  const cols = [0x78dcf4, 0xbef5ff, 0x58c2e2];
  for (let i = 0; i < 3; i++) {
    const shard = part(FG_GEO.cone5, cols[i], {
      outline: false,
      castShadow: false,
      emissive: 0x133344,
    });
    const h = (0.16 + (i === 1 ? 0.08 : 0)) * scale;
    shard.scale.set(0.055 * scale, h, 0.045 * scale);
    shard.position.set((i - 1) * 0.09 * scale, h * 0.42, ((i % 2) - 0.5) * 0.06 * scale);
    shard.rotation.z = (i - 1) * 0.26;
    g.add(shard);
  }
  return g;
}

function makeFgBasaltShard(scale: number): THREE.Group {
  const g = new THREE.Group();
  const cols = [0x3b333d, 0x4f444c, 0x2d2630];
  for (let i = 0; i < 3; i++) {
    const shard = part(FG_GEO.cone5, cols[i], {
      outline: false,
      castShadow: false,
      emissive: i === 1 ? 0x3d1608 : 0x000000,
    });
    const h = (0.15 + (i === 1 ? 0.08 : 0)) * scale;
    shard.scale.set(0.06 * scale, h, 0.05 * scale);
    shard.position.set((i - 1) * 0.09 * scale, h * 0.42, ((i % 2) - 0.5) * 0.06 * scale);
    shard.rotation.z = (i - 1) * 0.22;
    g.add(shard);
  }
  return g;
}

/** Scatter trees, rocks, bushes, ground cover and foreground props by biome behind and in front of the lane. */
export function scatterScenery(
  sim: Sim,
  biomes: BiomeMap,
  decor: THREE.Group,
  clutterDecor: THREE.Group,
  perchSink?: PerchPoint[],
) {
  const r = seededRng(42);
  const theme: LevelVisualTheme = sim.level.visualTheme ?? 'sunny';
  const themeOverrides = sim.level.themeOverrides;
  const palTheme: LevelVisualTheme = themeOverrides?.palette ?? theme;
  const resolvedProfile = resolveTheme(theme, themeOverrides);
  const sc = resolvedProfile.scenery;
  const foliageDensity = resolvedProfile.foliageDensity ?? 1;
  const foliageStyle = resolvedProfile.foliageStyle ?? 'auto';
  if (sim.level.audacity) return;
  if (foliageDensity <= 0.01) return;
  const clearZones = vignetteClearZones(sim.level);
  const startX = sim.level.start.x;
  const campPineStyle: DecorStyle = { outline: 0.015, ink: biomeInk(biomes.at(startX)), castShadow: true };
  if (foliageStyle !== 'none') {
    for (let i = 0; i < 6; i++) {
      const s = 1.2 + 0.45 * Math.cos(i * 3);
      const tree =
        foliageStyle === 'crystal'
          ? makeCustomCrystalCluster(s, sc.broadleafPalette[i % sc.broadleafPalette.length], campPineStyle)
          : foliageStyle === 'mushroom'
            ? makeCustomGiantMushroom(s, sc.broadleafPalette[i % sc.broadleafPalette.length], campPineStyle)
            : foliageStyle === 'palm'
              ? makePalmTree(s, i, campPineStyle)
              : foliageStyle === 'broadleaf'
                ? makeBroadleafTree(s, i, campPineStyle, palTheme)
                : foliageStyle === 'birch'
                  ? makeTree(s, 0.32, 'birch', i, campPineStyle, palTheme)
                  : foliageStyle === 'pine'
                    ? makeTree(1.45 + 0.65 * Math.cos(i * 3), 0.32, 'pine', i, campPineStyle, palTheme)
                    : sc.exclusiveBackdrop === 'volcanic'
                      ? makePalmTree(1.22 + 0.42 * Math.cos(i * 3), i, campPineStyle)
                      : sc.exclusiveBackdrop === 'desert'
                        ? makeSandstoneRuin(1.05 + 0.32 * Math.cos(i * 3), i, campPineStyle)
                        : makeTree(1.45 + 0.65 * Math.cos(i * 3), 0.32, 'pine', i, campPineStyle, palTheme);
      tree.position.set(toX(startX - 390 - 86 * i), toY(sim.terrain.heightAt(startX - 390)), -3.9 - (i % 2));
      decor.add(tree);
    }
  }
  const inBlunderPit = (x: number) =>
    !!sim.level.blunder &&
    (
      (x > blunder.barrel.creek.x1 - 35 && x < blunder.barrel.creek.x2 + 35) ||
      (x > blunder.bridge.x1 - 50 && x < blunder.bridge.x2 + 50) ||
      (x > blunder.flume.gapX1 - 35 && x < blunder.flume.gapX2 + 35) ||
      (x > blunder.lookout.gorgeX1 - 45 && x < blunder.lookout.gorgeX2 + 45)
    );
  const inBlunderSetPiece = (x: number) =>
    !!sim.level.blunder && blunder.clearSpans.some(([x1, x2]) => x >= x1 && x <= x2);
  const inSizzleSetPiece = (x: number) =>
    !!sim.level.sizzle && sizzle.clearSpans.some(([x1, x2]) => x >= x1 && x <= x2);
  const inMirageSetPiece = (x: number) =>
    !!sim.level.mirage && mirage.clearSpans.some(([x1, x2]) => x >= x1 && x <= x2);
  const inAudacitySetPiece = (x: number) =>
    !!sim.level.audacity && audacity.clearSpans.some(({ x1, x2 }) => x >= x1 && x <= x2);
  const blocked = (x: number) =>
    inBlunderPit(x) ||
    sim.level.ponds.some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    sim.level.chasms.some((c) => x > c.x1 - 30 && x < c.x2 + 30) ||
    (sim.level.lavaPits ?? []).some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    (sim.level.quicksands ?? []).some((p) => x > p.x1 - 30 && x < p.x2 + 30) ||
    (sim.level.cornices ?? []).some((c) => x > c.x1 - 24 && x < c.x2 + 24);
  const onIceNear = (x: number) => (sim.level.iceZones ?? []).some((z) => x > z.x1 - 14 && x < z.x2 + 14);
  const inCamp = (x: number) => x > startX - 275 && x < startX - 55;
  const last = sim.level.surface[sim.level.surface.length - 2].x;

  // A biome for each prop, a little jittered at the borders so the change isn't a straight line.
  const biomeNear = (x: number) => biomes.at(x + (r() - 0.5) * 1.6 * biomes.blend);

  // Trees, rocks, bushes and snow behind the gameplay lane, by biome.
  let idx = 0;
  let x = startX - 320;
  while (x < last) {
    idx++;
    const biome = biomeNear(x);
    const here = x;
    const stepMul = 1 / Math.max(0.25, foliageDensity);
    x += (biome === 'meadow' ? 68 + r() * 82 : biome === 'alpine' ? 82 + r() * 105 : 78 + r() * 95) * stepMul;
    if (blocked(here)) continue;
    if (sim.level.sizzle && (here < 630 || here > sim.level.summitX - 250)) continue;
    // Leave a clear silhouette around the start arch and first sled.
    if (sc.exclusiveBackdrop === 'glacier' && here < startX + 420) continue;
    const y = toY(sim.terrain.heightAt(here)) - 0.05;
    const z = DECOR_BACK_Z + r() * (DECOR_FRONT_Z - DECOR_BACK_Z);
    // Keep base-camp clearing open near the foreground so tent/sign/campfire read cleanly.
    if (inCamp(here) && z > BACK_Z + 2.4) continue;
    // Keep handcrafted signs and vignettes unobstructed in the mid-to-rear background lane.
    if (z > -5.5 && clearZones.some((zone) => Math.abs(here - zone.x) < zone.radius)) continue;
    // Keep Mt. Blunder, Mt. Sizzle, Mt. Mirage & Mt. Audacity interactive set-pieces clean near the trail while framing the rear hillside.
    if (z > -3.8 && (inBlunderSetPiece(here) || inSizzleSetPiece(here) || inMirageSetPiece(here) || inAudacitySetPiece(here))) continue;
    // Far back silhouettes skip outlines and shadows (their shadows fall off the back slab edge).
    const farBack = z < -5.2;
    const style: DecorStyle = farBack
      ? { outline: false, castShadow: false }
      : { outline: 0.015, ink: biomeInk(biome), castShadow: true };

    const roll = r();
    const onIce = sim.terrain.isIceAt(here) || onIceNear(here);
    let picked = pickBackdropProp(biome, onIce, z, roll, idx, style, farBack, r, theme, themeOverrides);
    if (foliageStyle === 'none') {
      if (roll < 0.72) picked = null;
    } else if (foliageStyle !== 'auto' && roll < 0.68 && !onIce) {
      const s = 0.85 + r() * 0.75;
      const col = sc.broadleafPalette[idx % sc.broadleafPalette.length];
      const obj =
        foliageStyle === 'crystal'
          ? makeCustomCrystalCluster(s, col, style)
          : foliageStyle === 'mushroom'
            ? makeCustomGiantMushroom(s, col, style)
            : foliageStyle === 'palm'
              ? makePalmTree(s, idx, style)
              : foliageStyle === 'broadleaf'
                ? makeBroadleafTree(s, idx, style, palTheme)
                : foliageStyle === 'birch'
                  ? makeTree(s, 0.3, 'birch', idx, style, palTheme)
                  : makeTree(s, 0.32, 'pine', idx, style, palTheme);
      picked = { obj, spin: true, isClutter: false };
    }
    if (!picked) continue;
    picked.obj.updateMatrixWorld(true);
    const propHw = Math.min(1.4, new THREE.Box3().setFromObject(picked.obj).getSize(new THREE.Vector3()).x * 0.5);
    const groundedY = Math.min(y, slopeSinkY(sim, here, propHw, 0.05));
    picked.obj.position.set(toX(here), groundedY, z);
    if (picked.spin) picked.obj.rotation.y = r() * Math.PI * 2;
    (picked.isClutter ? clutterDecor : decor).add(picked.obj);
    if (
      perchSink &&
      !picked.isClutter &&
      biome === 'ridge' &&
      !onIce &&
      z <= -4.0 &&
      z >= -5.35 &&
      ((roll < 0.28) || (roll >= 0.42 && roll < 0.76))
    ) {
      picked.obj.updateMatrixWorld(true);
      if (sim.level.sunny) {
        // Sample vertex height directly above the prop center so birds never hover inside U-shaped dead-tree forks.
        const cx = toX(here);
        let centerTop = -Infinity;
        picked.obj.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.geometry?.attributes.position) return;
          const p = m.geometry.attributes.position;
          const v = new THREE.Vector3();
          for (let vi = 0; vi < p.count; vi++) {
            v.fromBufferAttribute(p, vi).applyMatrix4(m.matrixWorld);
            if (Math.abs(v.x - cx) <= 0.09 && v.y > centerTop) centerTop = v.y;
          }
        });
        if (centerTop > groundedY + 0.35) {
          perchSink.push({ x: cx, y: centerTop + 0.015, z: z + 0.18 });
        }
      } else {
        const top = new THREE.Box3().setFromObject(picked.obj).max.y;
        perchSink.push({ x: toX(here), y: top + 0.025, z: z + 0.18 });
      }
    }
  }

  // Volcanic rear-bank caldera framing behind every lava bay (deep rear lane z in [-6.5, -3.7], zero gameplay clutter).
  if (sc.exclusiveBackdrop === 'volcanic') {
    const vr = seededRng(4207);
    let vIdx = 0;
    for (const lp of sim.level.lavaPits ?? []) {
      const span = lp.x2 - lp.x1;
      if (span < 140 || biomes.at(lp.x1 + span / 2) === 'alpine') continue;
      const bankY = toY(lp.surfaceY) - 0.28;
      for (let lx = lp.x1 + 42; lx < lp.x2 - 42; lx += 96 + vr() * 78) {
        vIdx++;
        const biome = biomes.at(lx);
        const z = -3.75 - vr() * 2.55;
        const farBack = z < -5.2;
        const style: DecorStyle = farBack
          ? { outline: false, castShadow: false }
          : { outline: 0.015, ink: biomeInk(biome), castShadow: false };
        const pick = vr();
        let obj: THREE.Object3D;
        if (pick < 0.44) {
          obj = makeBasaltColumn(1.05 + vr() * 0.85, vIdx * 2 + 1, style);
        } else if (pick < 0.68 && biome !== 'ridge') {
          // Seat leaning rear-bank palm atop a jagged basalt rock islet so trunks never poke straight into magma
          const palmIsland = new THREE.Group();
          const rockFoot = part(VOLC_TORCH_FOOT_GEO, 0x2b2432, { outline: style.outline, ink: style.ink, castShadow: false });
          rockFoot.scale.set(2.05, 1.45, 1.65);
          rockFoot.position.y = 0.22;
          const palm = makeWindswept(
            makePalmTree(0.95 + vr() * 0.55, vIdx, style),
            (vr() < 0.5 ? 1 : -1) * (0.1 + vr() * 0.1),
            vr,
          );
          palm.position.y = 0.65;
          palmIsland.add(rockFoot, palm);
          obj = palmIsland;
        } else if (pick < 0.84) {
          obj = makeOutcrop(0.9 + vr() * 0.75, 0x38303d, vIdx, style, vr);
        } else {
          obj = makeCalderaTorch(0.88 + vr() * 0.24, style);
        }
        obj.position.set(toX(lx), bankY, z);
        if (pick < 0.44 || (pick >= 0.68 && pick < 0.84)) obj.rotation.y = vr() * Math.PI * 2;
        (farBack ? clutterDecor : decor).add(obj);
      }
    }
  }

  // Ground cover: wildflowers in the meadow, dry tufts on the crags, frosted straw and snow on the ridge.
  for (let x = startX - 280; x < last - 120; x += 22 + r() * 36) {
    if (blocked(x) || onIceNear(x)) continue;
    const biome = biomeNear(x);
    if (biome === 'alpine' && r() < 0.3) continue;
    if (biome === 'ridge' && r() < 0.55) continue;
    const y = toY(sim.terrain.heightAt(x)) - 0.03;
    const front = r() >= 0.7;
    const z = front ? 1.45 + r() * 0.72 : BACK_Z + 1.2 + r() * 4.4;
    const driftStyle: DecorStyle =
      z < -5.2 ? { outline: false, castShadow: false } : { outline: 0.015, ink: biomeInk(biome), castShadow: true };
    let tuft: THREE.Object3D;
    if (sc.exclusiveBackdrop === 'celestial') {
      // Keep indoor Heaven HR Sky Campus marble spotless; only subtle gilded marble pebbles on outdoor ledges.
      if (audacity.clearSpans.some(({ x1, x2 }) => x >= x1 && x <= x2)) continue;
      tuft = makeFgPebble(0.62 + r() * 0.32, 0xefe7d4, false);
    } else if (sc.snowCoveredProps) {
      if (r() < 0.55 && (front || z < DECOR_FRONT_Z)) tuft = makeSnowDrift(0.42 + r() * 0.36, driftStyle);
      else tuft = makeFgPebble(0.7 + r() * 0.45, 0x8ea2b8, true);
    } else if (biome === 'meadow') {
      tuft =
        r() < 0.5
          ? makeFlowers(1.35 + r() * 0.5, palTheme)
          : makeGrassTuft(0.8 + r() * 0.55, sc.meadowTuftColor);
    } else if (biome === 'alpine') {
      const c = r() < 0.5 ? sc.alpineTuftColors[0] : sc.alpineTuftColors[1];
      tuft = makeGrassTuft(0.75 + r() * 0.5, c);
    } else if (sc.exclusiveBackdrop === 'volcanic') {
      // Act 3 Molten Caldera: dark volcanic pebbles and ember-tinted tufts instead of snow.
      tuft = r() < 0.52 ? makeFgPebble(0.72 + r() * 0.45, 0x3b333d, false) : makeGrassTuft(0.65 + r() * 0.4, 0x7c4332);
    } else if (sc.exclusiveBackdrop === 'desert') {
      // Act 3 Pyramid Ridge: warm sandstone pebbles and golden desert scrub instead of snow.
      tuft = r() < 0.58 ? makeFgPebble(0.72 + r() * 0.45, 0xb87042, false) : makeGrassTuft(0.62 + r() * 0.35, 0xc99c52);
    }
    // Drifts stay out of the lanes where Gary, shrines and graves stand.
    else if (r() < 0.35 && (front || z < DECOR_FRONT_Z)) tuft = makeSnowDrift(0.45 + r() * 0.35, driftStyle);
    else tuft = makeGrassTuft(0.65 + r() * 0.4, 0xcfc89c);
    tuft.rotation.y = r() * Math.PI * 2;
    if (front) placeOnFrontVerge(tuft, x, z, sim, 0.34);
    else tuft.position.set(toX(x), y, z);
    clutterDecor.add(tuft);
  }

  if (sim.level.blunder) {
    // Tiny chanterelles in leaf litter along the lower trail. Their own seed
    // leaves the placement of rocks and hero props unchanged.
    const patch = seededRng(438);
    for (let x = startX; x < blunder.lookout.triggerX; x += 150 + patch() * 240) {
      if (blocked(x) || (x >= blunder.flume.startX && x <= blunder.flume.splashPond.x2)) continue;
      const cluster = makeFgFallenLeaves(1.6, theme, themeOverrides);
      for (const dx of [-0.16, 0, 0.19]) {
        const h = 0.12 + patch() * 0.16;
        const stem = part(FG_GEO.twig, 0xffdf9d, { outline: false, castShadow: false });
        stem.position.set(dx, h / 2, dx);
        stem.scale.set(0.036, h, 0.036);
        const cap = part(FG_GEO.sphere8, dx ? 0xfba826 : 0xe65021, { outline: false, castShadow: false });
        cap.scale.set(h * 0.59, h * 0.3, h * 0.59);
        cap.position.set(dx, h, dx);
        cap.rotation.z = dx * 2;
        cluster.add(stem, cap);
      }
      placeOnFrontVerge(cluster, x, 1.95, sim);
      clutterDecor.add(cluster);
    }
  }

  // Low-profile foreground stones and snow cushions seated cleanly on the front verge (no cliff-face overhang).
  let fgIdx = 0;
  for (let x = startX - 200; x < last; x += 260 + r() * 300) {
    fgIdx++;
    if (blocked(x) || onIceNear(x)) continue;
    const biome = biomeNear(x);
    const fgStyle: DecorStyle = { outline: 0.014, ink: biomeInk(biome), castShadow: false };
    const scale = 0.26 + r() * 0.22;
    let prop: THREE.Object3D;
    if (sc.exclusiveBackdrop === 'celestial') {
      if (audacity.clearSpans.some(({ x1, x2 }) => x >= x1 && x <= x2)) continue;
      prop = makeRock(scale, false, fgIdx, 0xede6d6, fgStyle, theme);
    } else if (sc.snowCoveredProps) {
      prop = r() < 0.58 ? makeSnowyRock(scale, fgIdx, fgStyle) : makeSnowDrift(scale * 1.15, fgStyle);
    } else if (biome === 'meadow') {
      prop = makeRock(scale, r() < 0.65, fgIdx, sc.meadowRockTone, fgStyle, theme);
    } else if (biome === 'alpine') prop = makeRock(scale, false, fgIdx, sc.alpineRockTone, fgStyle, theme);
    else if (sc.exclusiveBackdrop === 'volcanic') {
      prop = r() < 0.62 ? makeRock(scale, false, fgIdx, 0x3b333d, fgStyle, theme) : makeFgBasaltShard(scale * 1.35);
    } else if (sc.exclusiveBackdrop === 'desert') {
      prop = makeRock(scale, false, fgIdx, 0xb87042, fgStyle, theme);
    } else prop = r() < 0.55 ? makeSnowyRock(scale, fgIdx, fgStyle) : makeSnowDrift(scale * 1.15, fgStyle);
    prop.rotation.y = r() * Math.PI * 2;
    placeOnFrontVerge(prop, x, 1.55 + r() * 0.62, sim, 0.3);
    clutterDecor.add(prop);
  }

  // Sparse low-profile foreground verge details seated on top of the front edge (strictly inside FRONT_Z).
  let lipIdx = 0;
  for (let x = startX - 260; x < last; x += 58 + r() * 78) {
    lipIdx++;
    if (blocked(x)) continue;
    if (r() < 0.3) continue;
    const biome = biomeNear(x);
    const scale = 0.72 + r() * 0.45;
    let prop: THREE.Object3D;
    if (sc.exclusiveBackdrop === 'celestial') {
      if (audacity.clearSpans.some(({ x1, x2 }) => x >= x1 && x <= x2)) continue;
      prop = makeFgPebble(scale * 0.85, 0xefe7d4, false);
    } else if (sc.snowCoveredProps) {
      const pick = r();
      if (biome !== 'meadow' && pick < 0.34) prop = makeFgIceShard(scale);
      else if (pick < 0.68) prop = makeFgSnowMound(scale);
      else prop = makeFgPebble(scale, 0x8fa4b8, true);
    } else if (biome === 'meadow') {
      const pick = r();
      if (pick < 0.36) prop = makeFgGrassBlades(scale, sc.fgGrassColor);
      else if (pick < 0.62) prop = makeFgFernTip(scale, sc.fgFernColor);
      else if (pick < 0.74) prop = makeFgLowLeaf(scale, sc.fgMeadowLeafColor);
      else prop = makeFgPebble(scale, sc.fgMeadowPebbleColor);
    } else if (biome === 'alpine') {
      const pick = r();
      if (pick < 0.36) prop = makeFgFallenLeaves(scale, theme, themeOverrides);
      else if (pick < 0.62) prop = makeFgPebble(scale, sc.fgAlpinePebbleColor);
      else if (pick < 0.82) prop = makeFgDryTwig(scale, theme, themeOverrides);
      else prop = makeFgLowLeaf(scale, sc.fgAlpineLeafColor);
    } else if (sc.exclusiveBackdrop === 'volcanic') {
      const pick = r();
      if (pick < 0.46) prop = makeFgBasaltShard(scale);
      else if (pick < 0.82) prop = makeFgPebble(scale, 0x3b333d, false);
      else prop = makeFgLowLeaf(scale, 0x7a4232);
    } else if (sc.exclusiveBackdrop === 'desert') {
      const pick = r();
      if (pick < 0.68) prop = makeFgPebble(scale, 0xb87042, false);
      else prop = makeFgDryTwig(scale, theme, themeOverrides);
    } else {
      const pick = r();
      if (pick < 0.55) prop = makeFgSnowMound(scale);
      else prop = makeFgPebble(scale, 0x9aa5b4, true);
    }
    prop.rotation.y = r() * Math.PI * 2;
    placeOnFrontVerge(prop, x, 1.62 + r() * 0.58, sim, 0.32);
    clutterDecor.add(prop);
  }
}
