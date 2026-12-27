import { porch } from './audacity/porch';
import { Studio } from './audacity/studio';
import * as THREE from 'three';
import { POWERS } from '../sim/config';
import { buildLevel, type LevelDef, type MarmotGag, type SceneryPropDef } from '../sim/level';
import type { Sim, SimEvent } from '../sim/sim';
import { BiomeMap, biomeInk } from './biomes';
import { fromX, fromY, toX, toY } from './coords';
import { slopeSinkY } from './grounding';
import { part, toon, toonRamp } from './materials';
import { resolveTheme, type BaseCampStyle } from './themes';
import {
  MARMOT_GAG_BUILDERS,
  makeBasaltColumn,
  makeCampPack,
  makeRock,
  makeSign,
  makeSnowyRock,
  makeStump,
  type DecorStyle,
} from './models';

export { MARMOT_GAG_BUILDERS };

export interface ClearZone {
  x: number;
  radius: number;
}

export interface PropBuildArgs {
  readonly decor: THREE.Group;
  readonly group: THREE.Group;
  readonly terrainY: (sx: number) => number;
  readonly slope: number;
  readonly style: DecorStyle;
  readonly ctx: PropBuildCtx;
  readonly incidentBoards: IncidentBoardState[];
  readonly camp?: BaseCampStyle;
}

export interface PropRegistryEntry<P extends SceneryPropDef = SceneryPropDef> {
  readonly clearRadius: number;
  readonly clearCenter?: (p: P) => number;
  readonly build: (p: P, args: PropBuildArgs) => void;
}

export type PropRegistry = {
  readonly [K in SceneryPropDef['kind']]: PropRegistryEntry<Extract<SceneryPropDef, { kind: K }>>;
};

export interface MarmotGagPose {
  hop: number;
  rotX: number;
  rotZ: number;
  headX: number;
  headY: number;
  leftX: number;
  rightX: number;
  leftZ: number;
  rightZ: number;
}

export interface MarmotGagAnimInput {
  readonly t: number;
  readonly x: number;
  readonly facing: 1 | -1;
  readonly near: boolean;
  readonly beanie: boolean;
  readonly prop?: THREE.Group;
}

/** Exhaustive marmot gag animation registry keyed by MarmotGag (mutates reusable `out` pose; zero allocations). */
export const MARMOT_GAG_ANIMATORS: Record<MarmotGag, (input: MarmotGagAnimInput, out: MarmotGagPose) => void> = {
  sketch({ t, x, facing, near }, out) {
    // Scribbles notes on his clipboard, then perks up and points at the sun when Gary passes.
    const p = t * (near ? 3.2 : 2.1) + x * 0.01;
    out.leftX = near ? -1.45 : -1.15;
    out.leftZ = -0.35;
    out.rightX = near ? -2.35 + Math.sin(p) * 0.16 : -1.25 + Math.sin(p * 3.4) * 0.18;
    out.rightZ = near ? 0.25 : -0.18 + Math.cos(p * 3.4) * 0.12;
    out.headX = near ? -0.34 + Math.sin(p) * 0.08 : 0.18 + Math.sin(p * 2) * 0.05;
    out.headY = near ? 0.28 * facing : Math.sin(p) * 0.12;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.025 : 0;
  },
  practiceHop({ t, x, near }, out) {
    // Enthusiastic little practice jumps with his leaf cap & twig pack.
    const p = t * (near ? 5.6 : 3.6) + x * 0.01;
    const jump = Math.max(0, Math.sin(p));
    out.hop = jump * jump * (near ? 0.2 : 0.11);
    out.rotX = -jump * 0.14;
    out.leftX = -1.3 - jump * 1.15;
    out.rightX = -1.3 - jump * 1.15;
    out.leftZ = -0.22 - jump * 0.25;
    out.rightZ = 0.22 + jump * 0.25;
    out.headX = -0.18 - jump * 0.16;
    out.headY = Math.sin(p * 0.5) * 0.18;
  },
  miniShrine({ t, x, facing, near }, out) {
    // Matching red beanie beside his tiny Gary shrine: joyful double-paw cheer.
    const p = t * (near ? 5.4 : 2.8) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.08 : 0.03);
    out.leftX = -2.45 + Math.sin(p) * 0.34;
    out.rightX = -2.45 + Math.sin(p + 0.35) * 0.34;
    out.leftZ = -0.36;
    out.rightZ = 0.36;
    out.headX = -0.16 + Math.sin(p) * 0.12;
    out.headY = Math.sin(p * 0.5) * 0.22 * facing;
  },
  honeyHeist({ t, x, near, prop }, out) {
    // Clutches the stolen honey jar while ducking nervously from the orbiting bee.
    const p = t * (near ? 4.8 : 3.1) + x * 0.01;
    out.leftX = -0.88;
    out.rightX = -0.88;
    out.leftZ = 0.34;
    out.rightZ = -0.34;
    out.headX = 0.16 + Math.sin(p * 1.6) * 0.12;
    out.headY = Math.cos(p) * 0.42;
    out.rotZ = Math.sin(p * 0.8) * 0.08;
    if (prop) {
      prop.rotation.y = p * 1.35;
      prop.position.y = 0.86 + Math.sin(p * 2.5) * 0.07;
    }
  },
  sled({ t, x, near }, out) {
    // Perched on a wooden toboggan at the Ice Luge crest, rocking eagerly forward!
    const p = t * (near ? 4.4 : 2.5) + x * 0.01;
    const rock = Math.sin(p);
    out.rotX = 0.16 + rock * (near ? 0.16 : 0.09);
    out.hop = 0.07 + Math.max(0, rock) * 0.03;
    out.leftX = -2.25 + rock * 0.28;
    out.rightX = -2.25 - rock * 0.2;
    out.leftZ = -0.32;
    out.rightZ = 0.32;
    out.headX = -0.24 - rock * 0.1;
    out.headY = Math.sin(p * 0.5) * 0.15;
  },
  staticSummit({ t, x, near }, out) {
    // Lightning-frizzy summit survivor shivering proudly while waving a bent mini-flag.
    const p = t * (near ? 4.8 : 3.0) + x * 0.01;
    const shiver = Math.sin(t * 36 + x) * (near ? 0.055 : 0.032);
    out.rotZ = shiver;
    out.leftX = -1.2 + Math.sin(p) * 0.18;
    out.leftZ = -0.18;
    out.rightX = -2.35 + Math.sin(p * 1.4) * 0.38;
    out.rightZ = 0.34 + Math.cos(p * 1.4) * 0.12;
    out.headX = -0.15 + Math.sin(p) * 0.08;
    out.headY = shiver * 1.4;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.045 : 0.015);
  },
  snowboard({ t, x, near }, out) {
    // Carves side-to-side on his glacier snowboard with arms out for balance.
    const p = t * (near ? 4.2 : 2.6) + x * 0.01;
    const carve = Math.sin(p);
    out.rotZ = carve * (near ? 0.24 : 0.14);
    out.hop = 0.05 + Math.abs(carve) * (near ? 0.06 : 0.025);
    out.leftX = -1.65 + carve * 0.3;
    out.rightX = -1.65 - carve * 0.3;
    out.leftZ = -0.58;
    out.rightZ = 0.58;
    out.headX = -0.14;
    out.headY = carve * 0.32;
  },
  marshmallow({ t, x, near }, out) {
    // Bobs his marshmallow stick over the tiny thermal steam vent.
    const p = t * (near ? 3.8 : 2.2) + x * 0.01;
    out.leftX = -1.1;
    out.leftZ = -0.2;
    out.rightX = -1.55 + Math.sin(p) * 0.18;
    out.rightZ = 0.24 + Math.cos(p * 0.5) * 0.08;
    out.headX = 0.14 + Math.sin(p) * 0.08;
    out.headY = 0.28 + Math.sin(p * 0.5) * 0.1;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.035 : 0;
  },
  auroraCheer({ t, x, facing, near }, out) {
    // Holds his glowing golden lantern high toward the aurora while cheering Gary home.
    const p = t * (near ? 5.2 : 3.0) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.095 : 0.035);
    out.leftX = -2.25 + Math.sin(p) * 0.28;
    out.leftZ = -0.35;
    out.rightX = -2.72 + Math.sin(p * 0.7) * 0.14;
    out.rightZ = 0.28;
    out.headX = -0.32 + Math.sin(p) * 0.08;
    out.headY = Math.sin(p * 0.5) * 0.24 * facing;
  },
  sunbathe({ t, x, near }, out) {
    // Lounges coolly in shades while fanning himself with a tropical leaf.
    const p = t * (near ? 4.4 : 2.6) + x * 0.01;
    out.rotX = -0.14;
    out.leftX = -1.2;
    out.leftZ = -0.22;
    out.rightX = -2.15 + Math.sin(p) * 0.32;
    out.rightZ = 0.32 + Math.cos(p) * 0.14;
    out.headX = -0.22;
    out.headY = Math.sin(p * 0.4) * 0.16;
  },
  lavaSmore({ t, x, near }, out) {
    // Gently bobs his marshmallow stick over the glowing basalt crack.
    const p = t * (near ? 4.0 : 2.4) + x * 0.01;
    out.leftX = -1.1;
    out.leftZ = -0.2;
    out.rightX = -1.55 + Math.sin(p) * 0.2;
    out.rightZ = 0.24 + Math.cos(p * 0.5) * 0.08;
    out.headX = 0.12 + Math.sin(p) * 0.07;
    out.headY = 0.26 + Math.sin(p * 0.5) * 0.1;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.03 : 0;
  },
  palmFan({ t, x, facing, near }, out) {
    // Frantically fans himself at the hot caldera summit with a mini palm frond!
    const p = t * (near ? 9.5 : 5.5) + x * 0.01;
    out.hop = Math.abs(Math.sin(p * 0.5)) * (near ? 0.075 : 0.025);
    out.leftX = -2.0 + Math.sin(p * 0.5) * 0.18;
    out.leftZ = -0.3;
    out.rightX = -2.45 + Math.sin(p) * 0.42;
    out.rightZ = 0.38 + Math.cos(p) * 0.22;
    out.headX = -0.22 + Math.sin(p * 0.5) * 0.08;
    out.headY = Math.sin(p * 0.35) * 0.22 * facing;
  },
  sunHat({ t, x, near }, out) {
    // Sketches ancient Gary hieroglyphs thoughtfully beneath his desert sun-hat.
    const p = t * (near ? 4.2 : 2.5) + x * 0.01;
    out.leftX = -1.45 + Math.sin(p * 0.6) * 0.12;
    out.leftZ = -0.24;
    out.rightX = -1.6 + Math.sin(p * 2.1) * 0.18;
    out.rightZ = 0.22;
    out.headX = 0.16 + Math.sin(p * 0.5) * 0.08;
    out.headY = Math.sin(p * 0.4) * 0.18;
    out.hop = near ? Math.abs(Math.sin(p * 0.5)) * 0.02 : 0;
  },
  sandCastle({ t, x, near }, out) {
    // Pats down his miniature pyramid sandcastle proudly with his bucket.
    const p = t * (near ? 4.8 : 2.8) + x * 0.01;
    out.leftX = -1.2;
    out.leftZ = -0.25;
    out.rightX = -1.75 + Math.sin(p) * 0.35;
    out.rightZ = 0.3;
    out.headX = 0.12 + Math.sin(p * 0.5) * 0.08;
    out.headY = 0.22 + Math.sin(p * 0.4) * 0.14;
    out.hop = near ? Math.abs(Math.sin(p)) * 0.03 : 0;
  },
  obeliskCheer({ t, x, facing, near }, out) {
    // Waves his golden sun-dial pennant triumphantly atop the desert summit.
    const p = t * (near ? 6.2 : 3.4) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.09 : 0.03);
    out.leftX = -2.2 + Math.sin(p) * 0.24;
    out.leftZ = -0.34;
    out.rightX = -2.65 + Math.sin(p * 1.1) * 0.32;
    out.rightZ = 0.34;
    out.headX = -0.28 + Math.sin(p * 0.7) * 0.08;
    out.headY = Math.sin(p * 0.45) * 0.22 * facing;
  },
  cloudClipboard({ t, x, near }, out) {
    // Inspects Gary's celestial HR paperwork while bobbing gently on a cloud puff.
    const p = t * (near ? 3.8 : 2.2) + x * 0.01;
    out.hop = 0.04 + Math.sin(p) * 0.03;
    out.leftX = -1.35;
    out.leftZ = -0.28;
    out.rightX = -1.65 + Math.sin(p * 2.5) * 0.22;
    out.rightZ = 0.24;
    out.headX = 0.12 + Math.sin(p * 0.6) * 0.08;
    out.headY = Math.sin(p * 0.5) * 0.16;
  },
  zeroGFloat({ t, x, near }, out) {
    // Slow zero-gravity tumbling float with arms out in pure delight!
    const p = t * (near ? 2.4 : 1.5) + x * 0.01;
    out.hop = 0.22 + Math.sin(p) * 0.12;
    out.rotZ = Math.sin(p * 0.8) * 0.24;
    out.leftX = -1.95 + Math.sin(p) * 0.25;
    out.rightX = -1.95 - Math.sin(p) * 0.25;
    out.leftZ = -0.52;
    out.rightZ = 0.52;
    out.headX = -0.18;
    out.headY = Math.sin(p * 0.7) * 0.24;
  },
  finalePanel({ t, x, facing, near }, out) {
    // All-Star Summit judge enthusiastically hoisting the 10/10 scorecard!
    const p = t * (near ? 6.4 : 3.4) + x * 0.01;
    out.hop = Math.abs(Math.sin(p)) * (near ? 0.1 : 0.035);
    out.leftX = -2.3 + Math.sin(p) * 0.25;
    out.leftZ = -0.32;
    out.rightX = -2.85 + Math.sin(p * 1.2) * 0.22;
    out.rightZ = 0.28;
    out.headX = -0.26 + Math.sin(p * 0.8) * 0.08;
    out.headY = Math.sin(p * 0.5) * 0.2 * facing;
  },
};

/** Fallback cheering/idle pose for a marmot cameo without a scene-specific gag. */
export function animateDefaultMarmot({ t, x, facing, near, beanie }: MarmotGagAnimInput, out: MarmotGagPose): void {
  const cheer = near && beanie;
  const pace = cheer ? 2.35 : near ? 1.55 : 0.95;
  const p = t * 2.2 * pace + x * 0.01;
  const swing = cheer ? 0.32 : near ? 0.18 : 0.1;
  out.leftX = (cheer ? -2.45 : -2.08) + Math.sin(p) * swing;
  out.rightX = (cheer ? -2.45 : -2.36) + Math.sin(p + (cheer ? 0.3 : Math.PI / 2)) * swing;
  const spread = cheer ? 0.34 : near ? 0.2 : 0.12;
  out.leftZ = -spread - Math.sin(p * 0.5) * 0.04;
  out.rightZ = spread + Math.sin(p * 0.5 + 0.4) * 0.04;
  out.headX = -0.1 + Math.sin(p * 0.8) * (near ? 0.12 : 0.06);
  out.headY = Math.sin(p * 0.45) * (near ? 0.2 : 0.1) * facing;
  out.hop = cheer ? Math.abs(Math.sin(p)) * 0.05 : Math.sin(p * 0.8) * 0.012;
}

/** Clear zones around a level's signs, props, chutes, biome cairns, and summit so random trees stay out of the way. */
export function vignetteClearZones(level: LevelDef): ClearZone[] {
  const zones: ClearZone[] = [];
  for (const s of level.signs ?? []) zones.push({ x: s.x, radius: 95 });
  for (const p of level.props ?? []) {
    const entry = PROP_REGISTRY[p.kind] as PropRegistryEntry<typeof p>;
    zones.push({ x: entry.clearCenter ? entry.clearCenter(p) : p.x, radius: entry.clearRadius });
  }
  const minX = level.surface[1].x;
  const maxX = level.surface[level.surface.length - 2].x;
  if (level.biomes.alpineX > minX + 100 && level.biomes.alpineX < level.summitX) {
    zones.push({ x: level.biomes.alpineX - 40, radius: 75 });
  }
  if (level.biomes.ridgeX > minX + 100 && level.biomes.ridgeX < level.summitX) {
    zones.push({ x: level.biomes.ridgeX - 20, radius: 75 });
  }
  for (const bz of level.boulderZones) {
    zones.push({ x: bz.spawn.x + 20, radius: 110 });
  }
  for (const sz of level.snowballZones ?? []) {
    zones.push({ x: sz.spawn.x + 20, radius: 105 });
  }
  for (const sp of level.solarPrisms ?? []) {
    zones.push({ x: sp.x, radius: 70 });
  }
  for (const g of level.geysers ?? []) {
    zones.push({ x: g.x, radius: 90 });
  }
  for (const ch of level.chompers ?? []) {
    zones.push({ x: ch.x, radius: 90 });
  }
  for (const lv of level.lavaVents ?? []) {
    zones.push({ x: lv.x, radius: 95 });
  }
  for (const cb of level.crumbleBridges ?? []) {
    zones.push({ x: (cb.x1 + cb.x2) * 0.5, radius: (cb.x2 - cb.x1) * 0.5 + 45 });
  }
  for (const st of level.storms) {
    zones.push({ x: st.x - 60, radius: 90 });
  }
  for (const bh of level.beehives ?? []) {
    zones.push({ x: bh.x, radius: 95 });
  }
  for (const gt of level.goats ?? []) {
    zones.push({ x: gt.x, radius: 85 });
  }
  for (const ft of level.fallingTrees ?? []) {
    zones.push({ x: ft.x, radius: 105 });
  }
  for (const rs of level.rubberStamps ?? []) {
    zones.push({ x: rs.x, radius: 110 });
  }
  for (const st of level.soulTubes ?? []) {
    zones.push({ x: st.x, radius: 115 });
  }
  for (const hm of level.hallMonitors ?? []) {
    zones.push({ x: (hm.minX + hm.maxX) * 0.5, radius: (hm.maxX - hm.minX) * 0.5 + 50 });
  }
  for (const sf of level.sunFlares ?? []) {
    zones.push({ x: sf.x, radius: 90 });
  }
  for (const av of level.avalanches ?? []) {
    zones.push({ x: av.triggerX, radius: 80 });
  }
  for (const cn of level.cornices ?? []) {
    zones.push({ x: (cn.x1 + cn.x2) * 0.5, radius: (cn.x2 - cn.x1) * 0.5 + 50 });
  }
  for (const bh of level.blowholes ?? []) {
    zones.push({ x: bh.x, radius: 95 });
  }
  for (const m of level.mushrooms ?? []) {
    zones.push({ x: m.x, radius: 75 });
  }
  for (const u of level.updrafts ?? []) {
    zones.push({ x: u.x, radius: 85 });
  }
  for (const sp of level.snowballPatches ?? []) {
    zones.push({ x: sp.x, radius: 85 });
  }
  for (const rs of level.rotatingSlabs ?? []) {
    zones.push({ x: rs.pivotX, radius: rs.length * 0.5 + 45 });
  }
  for (const sp of level.sunPendulums ?? []) {
    zones.push({ x: sp.pivotX, radius: 135 });
  }
  for (const mp of level.movingPlatforms ?? []) {
    zones.push({ x: (mp.x1 + mp.x2) * 0.5, radius: Math.abs(mp.x2 - mp.x1) * 0.5 + 75 });
  }
  for (const dd of level.dustDevils ?? []) {
    zones.push({ x: (dd.minX + dd.maxX) * 0.5, radius: 70 });
  }
  for (const pl of level.platforms ?? []) {
    zones.push({ x: (pl.x1 + pl.x2) * 0.5, radius: (pl.x2 - pl.x1) * 0.5 + 36 });
  }
  for (const mc of level.marmots ?? []) {
    zones.push({ x: mc.x, radius: 68 });
  }
  if (level.summitX < maxX) {
    zones.push({ x: level.summitX - 100, radius: 185 });
  }
  return zones;
}

function styleAt(sx: number, biomes: BiomeMap, castShadow = true): DecorStyle {
  return { outline: 0.015, ink: biomeInk(biomes.at(sx)), castShadow };
}

// ------------------------------------------------------------------ static prop builders

interface PropBuildCtx {
  disposables: (() => void)[];
  trackGeo<T extends THREE.BufferGeometry>(geo: T): T;
  part(geo: THREE.BufferGeometry, color: number, opts?: Parameters<typeof part>[2]): THREE.Mesh;
  textMaterial(
    text: string,
    width: number,
    height: number,
    opts: { bg: string; fg: string; border?: string; font: string; padding?: number },
  ): THREE.MeshToonMaterial;
}

function createPropCtx(disposables: (() => void)[]): PropBuildCtx {
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(() => geo.dispose());
    return geo;
  };
  return {
    disposables,
    trackGeo,
    part(geo, color, opts) {
      return part(trackGeo(geo), color, opts);
    },
    textMaterial(text, width, height, opts) {
      if (typeof document === 'undefined') {
        const mat = new THREE.MeshToonMaterial({ color: 0xe7d2a2, gradientMap: toonRamp });
        disposables.push(() => mat.dispose());
        return mat;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = opts.bg;
      ctx.fillRect(0, 0, width, height);
      if (opts.border) {
        ctx.strokeStyle = opts.border;
        ctx.lineWidth = Math.max(6, Math.round(Math.min(width, height) * 0.08));
        ctx.strokeRect(3, 3, width - 6, height - 6);
      }
      ctx.fillStyle = opts.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = opts.font;
      const pad = opts.padding ?? 0.1;
      const maxW = width * (1 - pad * 2);
      const lines = text.split('\n');
      const lineH = (height * (1 - pad * 2)) / lines.length;
      lines.forEach((line, i) => {
        let size = parseInt(/(\d+)px/.exec(opts.font)?.[1] ?? '48', 10);
        let drawFont = opts.font;
        while (size > 10) {
          ctx.font = drawFont;
          const measured = ctx.measureText(line) as { width?: number } | undefined;
          const textWidth = measured?.width ?? line.length * size * 0.6;
          if (textWidth <= maxW) break;
          size -= 2;
          drawFont = opts.font.replace(/\d+px/, `${size}px`);
        }
        ctx.fillText(line, width / 2, height * pad + lineH * (i + 0.5));
      });
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp });
      disposables.push(() => {
        tex.dispose();
        mat.dispose();
      });
      return mat;
    },
  };
}

function addCairn(decor: THREE.Object3D, wx: number, wy: number, wz: number, tone: number, style: DecorStyle, scale = 1) {
  const g = new THREE.Group();
  const sizes: [number, number, number][] = [
    [0.34, 0.16, 0.3],
    [0.24, 0.13, 0.22],
    [0.15, 0.1, 0.14],
  ];
  let y = 0;
  sizes.forEach(([rx, ry, rz], i) => {
    const stone = part(new THREE.DodecahedronGeometry(1, 0), tone, {
      outline: style.outline ?? 0.015,
      ink: style.ink,
      castShadow: style.castShadow,
    });
    stone.scale.set(rx, ry, rz);
    stone.position.set(i % 2 ? 0.03 : -0.02, y + ry * 0.78, 0);
    stone.rotation.y = i * 1.1;
    y += ry * 1.45;
    g.add(stone);
  });
  g.position.set(wx, wy - 0.03, wz);
  g.scale.setScalar(scale);
  decor.add(g);
}

function addPicnicClue(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };

  // Overturned woven picnic basket.
  const basket = part(new THREE.BoxGeometry(0.68, 0.42, 0.48), 0xc78f4a, opts);
  basket.position.set(0, 0.24, 0);
  basket.rotation.set(0.32, 0.35, -0.78);
  const lid = part(new THREE.BoxGeometry(0.72, 0.08, 0.52), 0xa87033, opts);
  lid.position.set(-0.28, 0.36, 0.08);
  lid.rotation.set(0.18, 0.2, 0.45);
  g.add(basket, lid);

  // Spilled golden honey jar + glossy amber puddle.
  const jar = part(new THREE.CylinderGeometry(0.13, 0.15, 0.28, 8), 0xe8b038, opts);
  jar.position.set(0.62, 0.14, 0.14);
  jar.rotation.z = Math.PI / 2 - 0.12;
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.36, 12), toon(0xf2a826, { emissive: 0x3b1f00 }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.84, 0.02, 0.2);
  g.add(jar, puddle);

  // Tipped hiker pack beside the basket.
  const pack = makeCampPack();
  pack.position.set(-0.78, 0.22, -0.18);
  pack.rotation.set(0.15, 0.7, 1.32);
  g.add(pack);

  g.position.set(wx, wy - 0.02, wz);
  decor.add(g);
}

function addSupplyCrate(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const body = part(new THREE.BoxGeometry(0.76, 0.58, 0.62), 0x8e6742, opts);
  body.position.y = 0.28;
  body.rotation.set(0.08, 0.28, -0.14);
  const slat = part(new THREE.BoxGeometry(0.72, 0.09, 0.18), 0x745130, opts);
  slat.position.set(0.42, 0.08, 0.34);
  slat.rotation.set(0, -0.5, 0.2);
  g.add(body, slat);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

const SNAPPED_STUMP_GEO = new THREE.CylinderGeometry(0.18, 0.34, 0.62, 8);
const SNAPPED_ROOT_GEO = new THREE.CylinderGeometry(0.06, 0.11, 0.48, 6);
const SNAPPED_TRUNK_GEO = new THREE.CylinderGeometry(0.11, 0.21, 1.62, 8);
const SNAPPED_BRANCH_GEO = new THREE.CylinderGeometry(0.04, 0.065, 0.46, 5);
const SNAPPED_SPLINTER_GEO = new THREE.ConeGeometry(0.085, 0.38, 5);
const SNAPPED_MOSS_GEO = new THREE.DodecahedronGeometry(0.18, 0);

function addSnappedTrunk(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, tone = 0x6f533c) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };
  // Rooted flared stump with buttress roots and jagged pale heartwood splinters at the break.
  const stump = part(SNAPPED_STUMP_GEO, tone, opts);
  stump.position.set(-0.92, 0.24, -0.04);
  stump.rotation.z = 0.08;
  g.add(stump);
  for (const [rx, rz, rot] of [
    [-1.16, 0.14, 0.72],
    [-0.72, -0.16, -0.68],
  ] as const) {
    const root = part(SNAPPED_ROOT_GEO, tone, noShadow);
    root.position.set(rx, 0.08, rz);
    root.rotation.z = rot;
    g.add(root);
  }
  const trunk = part(SNAPPED_TRUNK_GEO, tone, opts);
  trunk.position.set(-0.14, 0.34, 0.03);
  trunk.rotation.z = 1.28;
  g.add(trunk);
  // Broken side branch spur on the fallen timber so its tree silhouette reads immediately.
  const branch = part(SNAPPED_BRANCH_GEO, tone, noShadow);
  branch.position.set(0.18, 0.56, -0.12);
  branch.rotation.set(-0.28, 0.2, 0.42);
  g.add(branch);
  for (const [sx, sy, sz, rot, sc] of [
    [-0.84, 0.58, 0.02, -0.26, 0.95],
    [-0.98, 0.54, -0.06, 0.32, 0.75],
    [0.58, 0.44, 0.04, -1.22, 1.05],
    [0.52, 0.34, -0.04, -1.48, 0.78],
  ] as const) {
    const sp = part(SNAPPED_SPLINTER_GEO, sc > 0.9 ? 0xe6cca4 : 0xcfb082, noShadow);
    sp.position.set(sx, sy, sz);
    sp.rotation.z = rot;
    sp.scale.setScalar(sc);
    g.add(sp);
  }
  // Cushion of woodland moss & pebbles hugging the stump base.
  for (const [mx, my, mz, sx, sy] of [
    [-0.68, 0.1, 0.2, 1.25, 0.52],
    [-1.18, 0.08, 0.12, 0.95, 0.42],
  ] as const) {
    const moss = part(SNAPPED_MOSS_GEO, 0x5c9142, { outline: 0.01, castShadow: false });
    moss.scale.set(sx, sy, 0.9);
    moss.position.set(mx, my, mz);
    g.add(moss);
  }
  g.position.set(wx, wy - 0.05, wz);
  decor.add(g);
}

function addClawedPost(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  slope: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const trunk = ctx.part(new THREE.CylinderGeometry(0.17, 0.24, 2.25, 8), 0x6f533c, opts);
  trunk.position.y = 1.12;
  trunk.rotation.z = 0.08;
  g.add(trunk);
  const topSplinter = ctx.part(new THREE.ConeGeometry(0.16, 0.55, 5), 0xc8a878, opts);
  topSplinter.position.set(0.08, 2.4, 0);
  topSplinter.rotation.z = -0.25;
  g.add(topSplinter);
  // Gouged claw marks across the trunk.
  for (let i = 0; i < 3; i++) {
    const gouge = ctx.part(new THREE.BoxGeometry(0.055, 0.55, 0.035), 0x2e170d, {
      ...opts,
      castShadow: false,
    });
    gouge.position.set(-0.17 + i * 0.07, 1.28 + i * 0.08, 0.2);
    gouge.rotation.z = 0.34;
    g.add(gouge);
  }
  // Shredded red beanie scrap draped limply off the bark splinter.
  const cuff = ctx.part(new THREE.BoxGeometry(0.18, 0.16, 0.06), 0xfff2d4, { ...opts, castShadow: false });
  cuff.position.set(0.1, 1.56, 0.21);
  cuff.rotation.z = -0.35;
  const scrapTop = ctx.part(new THREE.BoxGeometry(0.19, 0.14, 0.05), 0xe0473c, { ...opts, castShadow: false });
  scrapTop.position.set(0.16, 1.44, 0.21);
  scrapTop.rotation.z = -1.05;
  const scrapTail = ctx.part(new THREE.ConeGeometry(0.1, 0.24, 5), 0xc7362c, { ...opts, castShadow: false });
  scrapTail.position.set(0.22, 1.24, 0.21);
  scrapTail.rotation.z = 2.95;
  const pom = ctx.part(new THREE.SphereGeometry(0.065, 6, 5), 0xfff2d4, { ...opts, castShadow: false });
  pom.position.set(0.23, 1.12, 0.22);
  g.add(cuff, scrapTop, scrapTail, pom);
  // Sticky honey pawprints following the hill's exact slope so none ever float downhill.
  const honeyMatOpts = { outline: 0.01, castShadow: false, emissive: 0x4a2a05 };
  const tanSlope = THREE.MathUtils.clamp(-Math.tan(slope), -0.9, 0.9);
  for (let i = 0; i < 5; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dx = -0.42 - i * 0.42;
    const pad = ctx.part(new THREE.SphereGeometry(0.14, 7, 5), 0xe3a62d, honeyMatOpts);
    pad.scale.set(1.25, 0.22, 0.9);
    pad.position.set(dx, 0.04 + dx * tanSlope, 0.18 + side * 0.12);
    pad.rotation.set(0, side * 0.4, Math.atan(tanSlope));
    g.add(pad);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addSingedGear(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  tone = 0x7c6f5e,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  // Soft translucent scorch ring grounding the lightning mishap vignette.
  const scorch = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.95, 16),
    new THREE.MeshBasicMaterial({
      color: 0x1c1824,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  ctx.disposables.push(() => {
    scorch.geometry.dispose();
    (scorch.material as THREE.Material).dispose();
  });
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.set(-0.18, 0.03, 0.05);
  g.add(scorch);

  const stump = ctx.part(new THREE.CylinderGeometry(0.28, 0.38, 0.5, 8), tone, opts);
  stump.position.y = 0.22;
  const stumpRing = ctx.part(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8), 0x3b332d, noShadow);
  stumpRing.position.y = 0.47;
  g.add(stump, stumpRing);

  // Recognizable hiking boot perched on the stump with dark lug sole, bright tan cuff & cross-laces.
  const boot = new THREE.Group();
  const sole = ctx.part(new THREE.BoxGeometry(0.42, 0.075, 0.22), 0x2a2528, noShadow);
  sole.position.set(0.08, 0.03, 0.03);
  const shaft = ctx.part(new THREE.CylinderGeometry(0.125, 0.16, 0.42, 7), 0x99603a, opts);
  shaft.position.y = 0.24;
  const cuff = ctx.part(new THREE.CylinderGeometry(0.155, 0.155, 0.085, 7), 0xefe0c2, noShadow);
  cuff.position.y = 0.43;
  const toe = ctx.part(new THREE.SphereGeometry(0.135, 8, 6), 0x6b4125, opts);
  toe.scale.set(1.3, 0.72, 0.85);
  toe.position.set(0.14, 0.11, 0.04);
  boot.add(sole, shaft, cuff, toe);
  for (let l = 0; l < 2; l++) {
    const lace = ctx.part(new THREE.BoxGeometry(0.05, 0.035, 0.16), 0xf6cf5c, { outline: false, castShadow: false });
    lace.position.set(0.1, 0.22 + l * 0.085, 0.04);
    boot.add(lace);
  }
  boot.position.set(0.02, 0.46, 0.06);
  boot.rotation.z = -0.18;
  g.add(boot);

  // Inside-out crimson-and-cream umbrella with bent metal ribs and curved J-handle!
  const umbrella = new THREE.Group();
  const pole = ctx.part(new THREE.CylinderGeometry(0.03, 0.034, 1.32, 6), 0xc2cbd6, opts);
  pole.rotation.z = 1.08;
  pole.position.set(-0.56, 0.4, 0.05);
  const handle = ctx.part(new THREE.TorusGeometry(0.095, 0.024, 5, 10, Math.PI * 1.15), 0x6b4324, noShadow);
  handle.position.set(-1.16, 0.12, 0.05);
  handle.rotation.z = 2.4;
  const canopyGeo = new THREE.SphereGeometry(0.48, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const canopy = ctx.part(canopyGeo, 0xc73c46, noShadow);
  canopy.scale.set(1.08, 0.52, 0.94);
  canopy.position.set(-0.56, 0.34, 0.1);
  canopy.rotation.set(0.16, 0.35, Math.PI + 0.12);
  const trim = ctx.part(new THREE.CylinderGeometry(0.46, 0.46, 0.065, 10, 1, true), 0xf7e8cb, noShadow);
  trim.position.set(-0.56, 0.36, 0.1);
  trim.rotation.set(0.16, 0.35, 0.12);
  umbrella.add(pole, handle, canopy, trim);
  // Bent umbrella wire ribs splaying outward from the inside-out cone
  for (let r = 0; r < 3; r++) {
    const rib = ctx.part(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), 0x525a66, {
      outline: false,
      castShadow: false,
    });
    rib.position.set(-0.44 + r * 0.14, 0.56 - r * 0.04, 0.14);
    rib.rotation.z = -0.35 + r * 0.45;
    umbrella.add(rib);
  }
  g.add(umbrella);

  // Rising smoke curls from the singed boot.
  for (let i = 0; i < 3; i++) {
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.085 + i * 0.024, 6, 5),
      toon(0xc8c4d0, { transparent: true, opacity: 0.36 - i * 0.07 }),
    );
    ctx.disposables.push(() => smoke.geometry.dispose());
    smoke.position.set(0.04 + i * 0.09, 1.0 + i * 0.27, 0.06);
    g.add(smoke);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addFlattenedCamp(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, ctx: PropBuildCtx) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const noShadow = { outline: style.outline ?? 0.012, ink: style.ink, castShadow: false };

  // Grounded camp footprint & kicked-up impact dirt mound framing the boulder smash.
  const mat = ctx.part(new THREE.CylinderGeometry(0.98, 1.08, 0.06, 10), 0x876a4a, noShadow);
  mat.scale.set(1.22, 1, 0.85);
  mat.position.set(0.18, 0.02, 0.1);
  g.add(mat);

  // Bright burnt-orange canvas dome tent visibly pancaked sideways beneath the boulder.
  const tentBody = ctx.part(new THREE.ConeGeometry(0.92, 1.2, 5), 0xe8702e, opts);
  tentBody.scale.set(1.38, 0.38, 0.98);
  tentBody.position.set(0.36, 0.22, 0.08);
  tentBody.rotation.set(0.16, 0.35, -0.56);
  const creamPanel = ctx.part(new THREE.BoxGeometry(0.84, 0.09, 0.62), 0xfff1d4, opts);
  creamPanel.position.set(0.76, 0.26, 0.2);
  creamPanel.rotation.set(0.24, 0.35, -0.24);
  const doorZip = ctx.part(new THREE.BoxGeometry(0.56, 0.05, 0.08), 0x3b2820, { outline: false, castShadow: false });
  doorZip.position.set(0.78, 0.32, 0.22);
  doorZip.rotation.set(0.24, 0.35, -0.24);
  g.add(tentBody, creamPanel, doorZip);

  // Bent/snapped tent poles jutting outward with wooden tent stakes.
  for (const [x, rz] of [
    [-0.84, 0.76],
    [0.98, -0.88],
  ] as const) {
    const pole = ctx.part(new THREE.CylinderGeometry(0.032, 0.038, 1.02, 6), 0x7c5535, noShadow);
    pole.position.set(x, 0.34, 0.26);
    pole.rotation.z = rz;
    g.add(pole);
  }

  // Craggy offending boulder squashing the left flank of the tent + kicked-up turf clods.
  const boulder = ctx.part(new THREE.DodecahedronGeometry(0.62, 0), 0x676b76, opts);
  boulder.scale.set(1.24, 0.9, 1.06);
  boulder.position.set(-0.24, 0.6, 0.02);
  boulder.rotation.set(0.22, 0.48, -0.16);
  const clod = ctx.part(new THREE.DodecahedronGeometry(0.22, 0), 0x7e6446, noShadow);
  clod.scale.set(1.3, 0.6, 1.0);
  clod.position.set(-0.78, 0.12, 0.28);
  g.add(boulder, clod);

  // Dented yellow hard hat & spilled enamel campfire mug knocked forward in clear view.
  const hat = new THREE.Group();
  const dome = ctx.part(new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xf6c93b, opts);
  dome.scale.set(1.08, 0.78, 1.08);
  const ridge = ctx.part(new THREE.BoxGeometry(0.08, 0.14, 0.36), 0xe6b52c, noShadow);
  ridge.position.y = 0.14;
  const brim = ctx.part(new THREE.CylinderGeometry(0.32, 0.34, 0.055, 10), 0xe6b52c, opts);
  brim.position.y = -0.03;
  hat.add(dome, ridge, brim);
  hat.position.set(1.06, 0.24, 0.42);
  hat.rotation.set(0.26, 0.55, 0.22);
  hat.scale.setScalar(1.22);
  g.add(hat);

  const mug = ctx.part(new THREE.CylinderGeometry(0.085, 0.08, 0.15, 8), 0xd84339, noShadow);
  mug.position.set(0.46, 0.11, 0.54);
  mug.rotation.set(0.3, 0.4, 1.38);
  g.add(mug);

  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addBentSign(decor: THREE.Object3D, wx: number, wy: number, wz: number, style: DecorStyle, ctx: PropBuildCtx) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const metal = 0x89919a;
  const base = ctx.part(new THREE.CylinderGeometry(0.075, 0.09, 1.25, 7), metal, opts);
  base.position.set(0, 0.62, 0);
  base.rotation.z = -0.06;
  const bend = ctx.part(new THREE.CylinderGeometry(0.07, 0.075, 0.92, 7), metal, opts);
  bend.position.set(0.3, 1.48, 0);
  bend.rotation.z = -0.9;
  const tip = ctx.part(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 7), metal, opts);
  tip.position.set(0.62, 1.16, 0);
  tip.rotation.z = 0.55;
  g.add(base, bend, tip);
  // Trail sign plate hanging from the kinked metal.
  const plate = ctx.part(new THREE.BoxGeometry(0.76, 0.34, 0.06), 0xd7dde3, opts);
  plate.position.set(0.4, 1.34, 0.05);
  plate.rotation.z = -0.62;
  g.add(plate);
  // Horn scuffs across the plate.
  for (let i = 0; i < 3; i++) {
    const scuff = ctx.part(new THREE.BoxGeometry(0.28, 0.022, 0.02), 0xf3f6f9, {
      ...opts,
      castShadow: false,
    });
    scuff.position.set(0.34 + i * 0.07, 1.34 + (i - 1) * 0.07, 0.09);
    scuff.rotation.z = -0.62 + (i - 1) * 0.28;
    g.add(scuff);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addOldShrine(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  tone = 0x8b867e,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const base = ctx.part(new THREE.DodecahedronGeometry(0.42, 0), tone, opts);
  base.scale.set(1.1, 0.55, 0.95);
  base.position.y = 0.2;
  const pillar = ctx.part(new THREE.BoxGeometry(0.46, 1.35, 0.42), tone, opts);
  pillar.position.set(0.08, 0.94, 0);
  pillar.rotation.z = -0.09;
  pillar.rotation.y = 0.18;
  const cap = ctx.part(new THREE.BoxGeometry(0.72, 0.18, 0.58), 0x77726b, opts);
  cap.position.set(0.03, 1.66, 0);
  cap.rotation.set(0.08, 0.18, 0.14);
  g.add(base, pillar, cap);
  // Mossy overgrowth draped over the old stone.
  for (const [x, y, z, sx] of [
    [-0.16, 0.5, 0.24, 0.34],
    [0.2, 1.2, 0.22, 0.28],
    [0.15, 1.74, -0.1, 0.3],
  ] as const) {
    const moss = ctx.part(new THREE.SphereGeometry(0.16, 7, 5), 0x557c3a, {
      ...opts,
      castShadow: false,
    });
    moss.scale.set(sx * 2.4, 0.35, 1.4);
    moss.position.set(x, y, z);
    g.add(moss);
  }
  // Hanging crooked wooden plaque: "BIG WHOOSH '98".
  const arm = ctx.part(new THREE.BoxGeometry(0.7, 0.08, 0.08), 0x6f533c, opts);
  arm.position.set(0.33, 1.48, 0.16);
  arm.rotation.z = -0.12;
  g.add(arm);
  const plaqueMat = ctx.textMaterial("BIG WHOOSH '98", 384, 128, {
    bg: '#cba878',
    fg: '#3c2614',
    border: '#6b4627',
    font: 'bold 54px Trebuchet MS, Arial, sans-serif',
  });
  const plaque = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(0.78, 0.28)), plaqueMat);
  plaque.position.set(0.42, 1.31, 0.21);
  plaque.rotation.z = -0.1;
  g.add(plaque);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addClosedBarrier(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Tilted A-frame sawhorse legs, one snapped and splayed.
  for (const [x, rz, y] of [
    [-0.78, 0.38, 0.38],
    [0.82, -0.32, 0.38],
    [-0.42, -0.5, 0.24],
    [0.52, 0.64, 0.27],
  ] as const) {
    const leg = ctx.part(new THREE.BoxGeometry(0.12, 0.95, 0.12), 0x8a6238, opts);
    leg.position.set(x, y, 0);
    leg.rotation.z = rz;
    g.add(leg);
  }
  const beam = ctx.part(new THREE.BoxGeometry(1.78, 0.14, 0.12), 0x7a5539, opts);
  beam.position.set(0, 0.84, 0);
  beam.rotation.z = 0.02;
  g.add(beam);
  const board = ctx.part(new THREE.BoxGeometry(1.95, 0.52, 0.09), 0x9c6b3c, opts);
  board.position.set(0.08, 0.7, 0.08);
  board.rotation.z = -0.2;
  g.add(board);
  const faceMat = ctx.textMaterial('TRAIL CLOSED', 512, 128, {
    bg: '#f0dfb7',
    fg: '#8a2b22',
    border: '#8a2b22',
    font: 'bold 68px Trebuchet MS, Arial, sans-serif',
  });
  const face = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(1.82, 0.4)), faceMat);
  face.position.set(0.08, 0.71, 0.135);
  face.rotation.z = -0.2;
  g.add(face);
  // Snow/ice shards caught in the broken barrier.
  const shard = ctx.part(new THREE.ConeGeometry(0.18, 0.42, 5), 0xdceaf5, { ...opts, castShadow: false });
  shard.position.set(-0.74, 0.66, 0.12);
  shard.rotation.z = 0.45;
  g.add(shard);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addBrokenSled(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Half-buried snapped vintage wooden sled tilted into a snowbank.
  const deckA = ctx.part(new THREE.BoxGeometry(0.95, 0.08, 0.56), 0xb86a35, opts);
  deckA.position.set(-0.22, 0.34, 0);
  deckA.rotation.set(0.18, 0.25, -0.46);
  const deckB = ctx.part(new THREE.BoxGeometry(0.62, 0.08, 0.54), 0xa45c2c, opts);
  deckB.position.set(0.48, 0.18, 0.12);
  deckB.rotation.set(-0.12, -0.32, 0.28);
  // Red painted ski resort racing stripe across the broken deck.
  const stripe = ctx.part(new THREE.BoxGeometry(0.86, 0.09, 0.12), 0xd94436, { ...opts, castShadow: false });
  stripe.position.set(-0.22, 0.35, 0);
  stripe.rotation.set(0.18, 0.25, -0.46);
  // Bent steel runner sticking up out of the snow.
  const runner = ctx.part(new THREE.BoxGeometry(1.1, 0.06, 0.05), 0xcbd5e2, opts);
  runner.position.set(-0.15, 0.22, 0.26);
  runner.rotation.set(0.1, 0.2, -0.35);
  const snowBank = ctx.part(new THREE.SphereGeometry(0.52, 8, 5), 0xf0f7fd, { ...opts, castShadow: false });
  snowBank.scale.set(1.4, 0.42, 0.9);
  snowBank.position.set(0.08, 0.1, 0.05);
  g.add(deckA, deckB, stripe, runner, snowBank);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addSlalomGate(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  tone = 0xe8483c,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Retro ski-resort slalom gate: twin angled poles with a numbered cloth flag between them.
  const poleL = ctx.part(new THREE.CylinderGeometry(0.045, 0.05, 1.95, 7), tone, opts);
  poleL.position.set(-0.48, 0.94, 0);
  poleL.rotation.z = 0.09;
  const poleR = ctx.part(new THREE.CylinderGeometry(0.045, 0.05, 1.92, 7), tone, opts);
  poleR.position.set(0.46, 0.92, 0);
  poleR.rotation.z = -0.14;
  const pennant = ctx.part(new THREE.BoxGeometry(0.92, 0.56, 0.04), tone, opts);
  pennant.position.set(0.02, 1.38, 0.01);
  pennant.rotation.z = -0.04;
  const stripe = ctx.part(new THREE.BoxGeometry(0.86, 0.14, 0.05), 0xfff4d6, { ...opts, castShadow: false });
  stripe.position.set(0.02, 1.38, 0.02);
  stripe.rotation.z = -0.04;
  g.add(poleL, poleR, pennant, stripe);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addHikerSnowman(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // 3-tier slightly lopsided snowman wearing hiker boots and a yellow hard hat!
  const base = ctx.part(new THREE.SphereGeometry(0.44, 10, 8), 0xf3f9ff, opts);
  base.scale.set(1.06, 0.9, 1.0);
  base.position.set(0, 0.42, 0);
  const mid = ctx.part(new THREE.SphereGeometry(0.32, 10, 8), 0xf6fbff, opts);
  mid.position.set(0.03, 0.96, 0);
  const head = ctx.part(new THREE.SphereGeometry(0.22, 10, 8), 0xf9fcff, opts);
  head.position.set(0.05, 1.4, 0);
  // Hiker boots poking out the bottom.
  for (const sx of [-0.22, 0.24]) {
    const boot = ctx.part(new THREE.BoxGeometry(0.2, 0.14, 0.3), 0x5c3a25, opts);
    boot.position.set(sx, 0.09, 0.24);
    g.add(boot);
  }
  // Carrot nose + coal buttons + scarf.
  const nose = ctx.part(new THREE.ConeGeometry(0.045, 0.22, 6), 0xf07a22, { ...opts, castShadow: false });
  nose.position.set(0.05, 1.39, 0.24);
  nose.rotation.x = Math.PI / 2;
  const scarf = ctx.part(new THREE.CylinderGeometry(0.24, 0.25, 0.09, 10), 0x3dc4b2, opts);
  scarf.position.set(0.04, 1.2, 0);
  // Dented yellow hard hat perched jauntily on top.
  const dome = ctx.part(new THREE.SphereGeometry(0.22, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xf4c63b, opts);
  dome.position.set(0.05, 1.56, 0);
  dome.rotation.z = -0.14;
  const brim = ctx.part(new THREE.CylinderGeometry(0.27, 0.29, 0.04, 10), 0xe6b62e, opts);
  brim.position.set(0.05, 1.56, 0);
  brim.rotation.z = -0.14;
  // Twig arms.
  for (const side of [-1, 1]) {
    const arm = ctx.part(new THREE.CylinderGeometry(0.025, 0.03, 0.55, 5), 0x6b4b32, { ...opts, castShadow: false });
    arm.position.set(0.03 + side * 0.42, 1.04, 0);
    arm.rotation.z = side * -1.15;
    g.add(arm);
  }
  g.add(base, mid, head, nose, scarf, dome, brim);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addIncidentBoard(
  decor: THREE.Object3D,
  group: THREE.Group,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
  camp: BaseCampStyle = 'meadow',
): IncidentBoardState {
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  const body = new THREE.Group();
  body.name = 'incidentBoard';
  // Keep the hinge at the same height so the incident flip survives every casing.
  const block = (
    color: number,
    x: number,
    y: number,
    width: number,
    height: number,
    depth: number,
    rotation = 0,
    z = -0.14,
  ) => {
    const piece = ctx.part(new THREE.BoxGeometry(width, height, depth), color, opts);
    piece.position.set(x, y, z);
    piece.rotation.z = rotation;
    body.add(piece);
  };
  let panel = '#4a2812';
  let lettering = '#fff4d2';
  if (camp === 'ranger') {
    panel = '#153f33';
    block(0x69351f, 0, 0.91, 2.6, 1.9, 0.18);
    for (const side of [-1, 1]) {
      block(0x26513e, side * 0.7, 2.32, 1.57, 0.21, 0.57, -side * 0.28);
      block(0xf6cc81, side * 0.85, 1, 0.59, 0.66, 0.08, side * 0.14, 0);
      block(0xb74724, side * 0.85, 1.17, 0.12, 0.12, 0.08, 0, 0.05);
    }
  } else if (camp === 'lodge') {
    panel = '#112441';
    lettering = '#a9f7ff';
    block(0x284b69, 0, 0.65, 0.32, 1.5, 0.36);
    block(0xdc3731, 0, 0.23, 1.46, 0.38, 0.52);
    block(0x102a45, 0, 1.4, 2.64, 1.59, 0.32);
    block(0xf5fbff, 0, 2.2, 2.85, 0.16, 0.5);
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) block(0xff4d38, side * (0.67 + 0.21 * j), 1.06, 0.12, 0.63, 0.14, -0.28, 0.04);
  } else if (camp === 'cabana') {
    panel = '#086364';
    block(0x9a502b, 0, 0.57, 2.77, 1.18, 0.56, 0, -0.5);
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) block(0xe39850, side * (0.61 + 0.25 * j), 0.57, 0.19, 1.13, 0.12, 0, -0.19);
    block(0x13867e, 0, 1.41, 2.98, 0.16, 0.74, 0, -0.43);
    for (const side of [-1, 1]) block(0xc58136, side * 1.15, 1.21, 0.14, 2.49, 0.15);
    for (let i = -3; i <= 3; i++) block(i % 2 ? 0xfff3cd : 0xf65936, i * 0.4, 2.38, 0.41, 0.45, 1.1);
  } else if (camp === 'oasis') {
    panel = '#342568';
    lettering = '#ffe89b';
    block(0xdd9f53, 0, 0.91, 1.75, 1.96, 0.53, 0, -0.3);
    for (const y of [0.21, 1.54, 2.1]) block(0xffc144, 0, y, 2.19, 0.2, 0.74, 0, -0.37);
    block(0x0b9899, 0, 2.38, 0.54, 0.54, 0.18, Math.PI / 4);
  } else {
    for (const x of [-1.02, 1.02]) block(0x7a5539, x, 1.09, 0.15, 2.18, 0.15);
  }
  block(0x9c6b3c, 0, 1.82, 2.48, 0.54, 0.12, 0, 0);
  const headerMat = ctx.textMaterial('DAYS SINCE LAST INCIDENT', 768, 128, {
    bg: panel,
    fg: lettering,
    border: '#d6a04e',
    font: 'bold 46px Trebuchet MS, Arial, sans-serif',
  });
  const headerFace = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(2.36, 0.42)), headerMat);
  headerFace.position.set(0, 1.82, 0.066);
  body.add(headerFace);
  const frame = ctx.part(new THREE.BoxGeometry(0.78, 0.84, 0.12), 0x6f4729, opts);
  frame.position.set(0, 1.08, 0);
  body.add(frame);
  const recess = ctx.part(new THREE.BoxGeometry(0.62, 0.68, 0.04), 0x3f2c20, { ...opts, castShadow: false });
  recess.position.set(0, 1.08, 0.05);
  body.add(recess);
  body.position.set(wx, wy - 0.04, wz);
  decor.add(body);

  // Animated hinged number tile: front shows 1, back shows 0 after the first death.
  // Proud enough of the recess face to avoid Z-fighting at camera distance.
  const pivot = new THREE.Group();
  pivot.name = 'incidentBoardTile';
  pivot.position.set(wx, wy - 0.04 + 1.08, wz + 0.105);
  const tile = new THREE.Group();
  tile.position.y = 0;
  const tileGeo = ctx.trackGeo(new THREE.PlaneGeometry(0.58, 0.64));
  const faceOne = ctx.textMaterial('1', 256, 256, {
    bg: '#ffe9a8',
    fg: '#3e2715',
    border: '#8b5a2d',
    font: 'bold 170px Trebuchet MS, Arial, sans-serif',
  });
  const faceZero = ctx.textMaterial('0', 256, 256, {
    bg: '#ffe9a8',
    fg: '#b83227',
    border: '#8b5a2d',
    font: 'bold 170px Trebuchet MS, Arial, sans-serif',
  });
  const front = new THREE.Mesh(tileGeo, faceOne);
  front.position.z = 0.004;
  const back = new THREE.Mesh(tileGeo, faceZero);
  back.position.z = -0.004;
  back.rotation.x = Math.PI;
  tile.add(front, back);
  pivot.add(tile);
  group.add(pivot);
  return { pivot, flipped: false, flipAge: 0, wobbleAge: Infinity };
}

function addTikiTotem(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.016, ink: style.ink, castShadow: style.castShadow ?? true };
  const trunk = ctx.part(new THREE.CylinderGeometry(0.32, 0.38, 2.2, 8), 0x7d4c2c, opts);
  trunk.position.y = 1.1;
  g.add(trunk);
  const brow = ctx.part(new THREE.BoxGeometry(0.74, 0.16, 0.42), 0x5c361e, opts);
  brow.position.set(0, 1.65, 0.14);
  g.add(brow);
  for (const side of [-1, 1]) {
    const eye = ctx.part(new THREE.SphereGeometry(0.11, 8, 6), 0xffd24a, { outline: false, emissive: 0xff8c1a });
    eye.position.set(side * 0.16, 1.46, 0.3);
    g.add(eye);
  }
  const mouth = ctx.part(new THREE.BoxGeometry(0.44, 0.16, 0.2), 0x3b2214, { ...opts, castShadow: false });
  mouth.position.set(0, 1.05, 0.28);
  g.add(mouth);
  // Tropical palm tuft crown.
  for (let i = 0; i < 4; i++) {
    const frond = ctx.part(new THREE.ConeGeometry(0.24, 0.85, 5), i % 2 ? 0x269e62 : 0x35b86c, { ...opts, castShadow: false });
    const a = (i * Math.PI) / 2 + 0.35;
    frond.position.set(Math.cos(a) * 0.34, 2.28, Math.sin(a) * 0.28);
    frond.rotation.set(Math.sin(a) * 0.85, 0, -Math.cos(a) * 0.85);
    g.add(frond);
  }
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addSeismograph(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: style.castShadow ?? true };
  // Tripod legs + Heaven HR hazard-monitoring drum.
  for (const [lx, lz, rx, rz] of [
    [-0.36, 0.24, -0.25, -0.28],
    [0.36, 0.24, -0.25, 0.28],
    [0, -0.36, 0.32, 0],
  ] as const) {
    const leg = ctx.part(new THREE.CylinderGeometry(0.036, 0.042, 1.05, 6), 0x525866, opts);
    leg.position.set(lx, 0.48, lz);
    leg.rotation.set(rx, 0, rz);
    g.add(leg);
  }
  const box = ctx.part(new THREE.BoxGeometry(0.76, 0.44, 0.5), 0xd9a838, opts);
  box.position.set(0, 1.05, 0);
  const drum = ctx.part(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 10), 0xfff8e6, { ...opts, castShadow: false });
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 1.12, 0.24);
  const beacon = ctx.part(new THREE.SphereGeometry(0.1, 8, 6), 0xff452b, { outline: false, emissive: 0xff2b14 });
  beacon.position.set(0.24, 1.34, 0);
  g.add(box, drum, beacon);
  g.position.set(wx, wy - 0.04, wz);
  decor.add(g);
}

function addObsidianSpire(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const main = ctx.part(new THREE.ConeGeometry(0.54, 2.75, 5), 0x2d2636, opts);
  main.position.set(0, 1.32, 0);
  main.rotation.z = -0.08;
  const side = ctx.part(new THREE.ConeGeometry(0.34, 1.65, 5), 0x3b3145, opts);
  side.position.set(0.46, 0.78, 0.12);
  side.rotation.z = -0.24;
  const vein = ctx.part(new THREE.BoxGeometry(0.1, 1.35, 0.14), 0xff621a, { outline: false, emissive: 0xff4500 });
  vein.position.set(-0.08, 0.85, 0.34);
  vein.rotation.z = -0.08;
  g.add(main, side, vein);
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Half-buried ancient sandstone Heaven HR Obelisk ("INCIDENT #0001"). */
function addHrObelisk(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const shaft = ctx.part(new THREE.BoxGeometry(0.62, 2.35, 0.58), 0xd8a362, opts);
  shaft.position.set(0, 1.15, 0);
  const cap = ctx.part(new THREE.ConeGeometry(0.45, 0.56, 4), 0xffd24a, { ...opts, emissive: 0xc28a18 });
  cap.position.set(0, 2.6, 0);
  cap.rotation.y = Math.PI / 4;
  // Carved HR sun glyph plaque embedded on front face.
  const plaque = ctx.part(new THREE.BoxGeometry(0.44, 0.72, 0.06), 0xb87a42, { outline: false });
  plaque.position.set(0, 1.4, 0.3);
  const glyph = ctx.part(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), 0xffe484, { outline: false, emissive: 0xd99b26 });
  glyph.rotation.x = Math.PI / 2;
  glyph.position.set(0, 1.56, 0.34);
  const base = ctx.part(new THREE.BoxGeometry(0.95, 0.28, 0.88), 0xc4884c, opts);
  base.position.set(0, 0.12, 0);
  g.add(shaft, cap, plaque, glyph, base);
  g.rotation.z = -0.11;
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Weathered sandstone hieroglyph mural of an ancient Gary hugging a stone bear & pointing at the sun. */
function addHieroglyphTablet(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const slab = ctx.part(new THREE.BoxGeometry(1.75, 1.48, 0.32), 0xd49d5c, opts);
  slab.position.set(0, 0.74, 0);
  const recess = ctx.part(new THREE.BoxGeometry(1.42, 1.14, 0.08), 0xb47740, { outline: false });
  recess.position.set(0, 0.78, 0.15);
  // Stylized carved relief: sun disc, stick-figure ancient Gary, and blocky bear silhouette.
  const sunRelief = ctx.part(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), 0xffd966, { outline: false, emissive: 0xc28a1c });
  sunRelief.rotation.x = Math.PI / 2;
  sunRelief.position.set(0.42, 1.06, 0.215);
  const garyBody = ctx.part(new THREE.BoxGeometry(0.14, 0.44, 0.05), 0x7c4528, { outline: false });
  garyBody.position.set(-0.32, 0.62, 0.215);
  const garyHead = ctx.part(new THREE.SphereGeometry(0.12, 8, 6), 0xe0473c, { outline: false });
  garyHead.position.set(-0.32, 0.94, 0.22);
  const bearSilhouette = ctx.part(new THREE.BoxGeometry(0.42, 0.32, 0.05), 0x6b3a22, { outline: false });
  bearSilhouette.position.set(0.14, 0.56, 0.215);
  g.add(slab, recess, sunRelief, garyBody, garyHead, bearSilhouette);
  g.rotation.z = 0.05;
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Giant sandstone Sphinx-Marmot monument wearing a pharaoh nemes headdress & holding a stone scorecard. */
function addSphinxMarmot(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.02, ink: style.ink, castShadow: style.castShadow ?? true };
  // Face left (-x) via positive-determinant Y rotation (never negative scale, which flips BackSide ink hulls!)
  const pose = new THREE.Group();
  pose.rotation.y = Math.PI;
  pose.scale.setScalar(1.18);

  // Stepped sandstone pedestal plinth
  const plinthBase = ctx.part(new THREE.BoxGeometry(2.95, 0.34, 1.48), 0xba7c42, opts);
  plinthBase.position.set(0.05, 0.16, 0);
  const plinthTop = ctx.part(new THREE.BoxGeometry(2.55, 0.24, 1.28), 0xcc8e50, opts);
  plinthTop.position.set(0.05, 0.42, 0);

  // Sculpted crouching lion-marmot torso, arched haunch & curled stone tail
  const body = ctx.part(new THREE.BoxGeometry(1.72, 0.78, 0.96), 0xdba562, opts);
  body.position.set(-0.18, 0.92, 0);
  const chest = ctx.part(new THREE.CylinderGeometry(0.42, 0.48, 0.84, 8), 0xe0ac68, opts);
  chest.position.set(0.46, 0.96, 0);
  chest.rotation.z = -0.14;
  const haunch = ctx.part(new THREE.SphereGeometry(0.46, 10, 8), 0xd49a56, opts);
  haunch.scale.set(1.18, 0.92, 1.04);
  haunch.position.set(-0.78, 0.88, 0);
  const tail = ctx.part(new THREE.TorusGeometry(0.28, 0.09, 6, 12, Math.PI * 1.25), 0xcf934f, opts);
  tail.position.set(-1.12, 0.98, 0.04);
  tail.rotation.z = 0.7;

  // Two distinct outstretched forepaws with carved knuckles
  for (const pz of [-0.28, 0.28]) {
    const paw = ctx.part(new THREE.BoxGeometry(0.98, 0.28, 0.32), 0xdba562, opts);
    paw.position.set(0.92, 0.66, pz);
    const toes = ctx.part(new THREE.SphereGeometry(0.16, 8, 6), 0xe3b170, opts);
    toes.scale.set(1.15, 0.8, 1.0);
    toes.position.set(1.38, 0.64, pz);
    pose.add(paw, toes);
  }

  // Carved Marmot-Sphinx head: round crown, snout, tiny nose, buck teeth, eyes & ears
  const head = ctx.part(new THREE.SphereGeometry(0.44, 12, 10), 0xe4b26e, opts);
  head.position.set(0.56, 1.62, 0);
  const snout = ctx.part(new THREE.SphereGeometry(0.24, 10, 8), 0xebd09c, opts);
  snout.scale.set(1.18, 0.82, 0.92);
  snout.position.set(0.92, 1.54, 0);
  const nose = ctx.part(new THREE.SphereGeometry(0.08, 8, 6), 0x5c3a22, { outline: false });
  nose.position.set(1.14, 1.58, 0);
  const tooth = ctx.part(new THREE.BoxGeometry(0.08, 0.11, 0.14), 0xfaf6eb, { outline: false });
  tooth.position.set(1.06, 1.44, 0);
  for (const ez of [-0.2, 0.2]) {
    const eye = ctx.part(new THREE.SphereGeometry(0.065, 8, 6), 0x1b1d2b, { outline: false });
    eye.position.set(0.84, 1.7, ez);
    const ear = ctx.part(new THREE.SphereGeometry(0.13, 8, 6), 0xdba562, opts);
    ear.position.set(0.48, 2.04, ez * 1.15);
    pose.add(eye, ear);
  }

  // Royal Lapis & Gold Pharaoh Nemes headdress with swept crown, side lappets & cobra crest
  const nemesCrown = ctx.part(new THREE.ConeGeometry(0.56, 0.86, 6), 0x2458b8, opts);
  nemesCrown.position.set(0.34, 1.64, 0);
  nemesCrown.rotation.z = 0.42;
  nemesCrown.scale.set(0.95, 1.0, 0.88);
  for (const lz of [-0.34, 0.34]) {
    const lappet = ctx.part(new THREE.BoxGeometry(0.32, 0.72, 0.18), 0x2458b8, opts);
    lappet.position.set(0.46, 1.38, lz);
    lappet.rotation.z = -0.14;
    const band = ctx.part(new THREE.BoxGeometry(0.35, 0.1, 0.2), 0xffd24a, { outline: false });
    band.position.set(0.46, 1.48, lz);
    pose.add(lappet, band);
  }
  const headband = ctx.part(new THREE.BoxGeometry(0.76, 0.13, 0.74), 0xffd24a, { outline: false });
  headband.position.set(0.5, 1.88, 0);
  const uraeus = ctx.part(new THREE.ConeGeometry(0.09, 0.24, 6), 0xffe066, opts);
  uraeus.position.set(0.84, 2.0, 0);
  uraeus.rotation.z = -0.25;

  // Stone Heaven-HR tablet propped between the Sphinx's forepaws
  const card = ctx.part(new THREE.BoxGeometry(0.36, 0.5, 0.12), 0xf4e3bd, opts);
  card.position.set(1.12, 0.96, 0);
  card.rotation.z = -0.22;

  pose.add(plinthBase, plinthTop, body, chest, haunch, tail, head, snout, nose, tooth, nemesCrown, headband, uraeus, card);
  g.add(pose);
  g.position.set(wx, wy - 0.1, wz);
  decor.add(g);
}

/** Giant collapsed Temporal Affairs hourglass spilling golden sand across the desert backdrop. */
function addCrackedHourglass(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.018, ink: style.ink, castShadow: style.castShadow ?? true };
  const frame = new THREE.Group();
  frame.rotation.z = -0.58;
  frame.position.set(0, 0.95, 0);
  const capTop = ctx.part(new THREE.CylinderGeometry(0.58, 0.62, 0.16, 10), 0xc48b3b, opts);
  capTop.position.set(0, 0.84, 0);
  const capBot = ctx.part(new THREE.CylinderGeometry(0.62, 0.58, 0.16, 10), 0xc48b3b, opts);
  capBot.position.set(0, -0.84, 0);
  const bulbTop = ctx.part(new THREE.ConeGeometry(0.48, 0.78, 10), 0x9be6f0, { ...opts, emissive: 0x267a8a });
  bulbTop.position.set(0, 0.4, 0);
  bulbTop.rotation.x = Math.PI;
  const bulbBot = ctx.part(new THREE.ConeGeometry(0.48, 0.78, 10), 0x9be6f0, { ...opts, emissive: 0x267a8a });
  bulbBot.position.set(0, -0.4, 0);
  frame.add(capTop, capBot, bulbTop, bulbBot);
  const spill = ctx.part(new THREE.ConeGeometry(0.95, 0.44, 10), 0xf0c874, opts);
  spill.position.set(0.58, 0.18, 0.1);
  g.add(frame, spill);
  g.position.set(wx, wy - 0.08, wz);
  decor.add(g);
}

/** Stepped sandstone Pyramid of the First Gary crowned by a golden sun-dial crest. */
function addDesertPyramid(
  decor: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  style: DecorStyle,
  ctx: PropBuildCtx,
) {
  const g = new THREE.Group();
  const opts = { outline: style.outline ?? 0.02, ink: style.ink, castShadow: style.castShadow ?? true };
  const tier1 = ctx.part(new THREE.BoxGeometry(3.2, 0.75, 2.2), 0xc9894c, opts);
  tier1.position.set(0, 0.36, 0);
  const tier2 = ctx.part(new THREE.BoxGeometry(2.35, 0.72, 1.7), 0xd89d5a, opts);
  tier2.position.set(0, 1.06, 0);
  const tier3 = ctx.part(new THREE.BoxGeometry(1.5, 0.68, 1.2), 0xe2af68, opts);
  tier3.position.set(0, 1.72, 0);
  const cap = ctx.part(new THREE.ConeGeometry(0.75, 0.85, 4), 0xffd84a, { ...opts, emissive: 0xd4941c });
  cap.position.set(0, 2.48, 0);
  cap.rotation.y = Math.PI / 4;
  const halo = ctx.part(new THREE.TorusGeometry(0.55, 0.06, 8, 24), 0xffe478, { outline: false, emissive: 0xffb830 });
  halo.position.set(0, 2.92, 0);
  g.add(tier1, tier2, tier3, cap, halo);
  g.position.set(wx, wy - 0.12, wz);
  decor.add(g);
}

function addBoulderChute(sim: Sim, decor: THREE.Object3D, spawnX: number, biomes: BiomeMap, spawnY?: number) {
  const ridge = biomes.at(spawnX) === 'ridge';
  const tone = ridge ? 0x9fa9b8 : 0x8d857b;
  const darkTone = ridge ? 0x768296 : 0x6b635b;
  const style = styleAt(spawnX, biomes, true);
  const makeBoulderProp = (sc: number, v: number) =>
    ridge ? makeSnowyRock(sc, v, style) : makeRock(sc, false, v, tone, style);

  // Tiered crag boulders framing the chute mouth cleanly behind the rolling lane (z <= -2.1) so rocks never clip.
  const mouth: [number, number, number, number][] = [
    [spawnX - 34, -3.55, 1.15, darkTone],
    [spawnX + 42, -3.45, 1.45, darkTone],
    [spawnX + 18, -4.45, 1.75, tone],
    [spawnX - 8, -4.85, 1.4, tone],
  ];
  mouth.forEach(([sx, sz, sc, t], idx) => {
    const r = ridge ? makeSnowyRock(sc, idx + 1, style) : makeRock(sc, false, idx + 1, t, style);
    r.position.set(toX(sx), slopeSinkY(sim, sx, sc * 0.65, 0.14), sz);
    r.rotation.y = idx * 1.3;
    decor.add(r);
  });

  // Grounded timber-cribbed rockfall hopper tucked strictly behind z = -1.75 (zero clipping with spawning boulders!).
  const groundY = toY(sim.terrain.heightAt(spawnX));
  const lipY = spawnY !== undefined ? Math.max(groundY + 0.55, toY(spawnY) - 0.1) : groundY + 0.85;
  const hopper = new THREE.Group();
  const timberOpts = { outline: style.outline ?? 0.015, ink: style.ink, castShadow: true };
  // Sloped timber chute trough + side guide boards channeling down-left from the rear crags.
  const floorPlank = part(new THREE.BoxGeometry(2.25, 0.16, 1.55), 0x7c5332, timberOpts);
  floorPlank.position.set(0, 0, 0);
  floorPlank.rotation.z = 0.28;
  hopper.add(floorPlank);
  for (const sz of [-0.74, 0.74]) {
    const wall = part(new THREE.BoxGeometry(2.15, 0.44, 0.12), 0x8f613b, timberOpts);
    wall.position.set(0.05, 0.24, sz);
    wall.rotation.z = 0.28;
    hopper.add(wall);
  }
  // Sturdy angled crib legs + horizontal brace sinking cleanly into the slope behind the trail.
  for (const [lx, h] of [
    [-0.78, 1.7],
    [0.72, 2.25],
  ] as const) {
    for (const lz of [-0.62, 0.62]) {
      const leg = part(new THREE.CylinderGeometry(0.095, 0.12, h, 6), 0x5c3c22, timberOpts);
      leg.position.set(lx, -h * 0.44 + (lx > 0 ? 0.24 : -0.16), lz);
      hopper.add(leg);
    }
  }
  const crossBeam = part(new THREE.BoxGeometry(1.75, 0.12, 0.14), 0x6b4528, { ...timberOpts, castShadow: false });
  crossBeam.position.set(-0.02, -0.58, 0.62);
  crossBeam.rotation.z = 0.26;
  // Caution chevron plank across the hopper mouth.
  const header = part(new THREE.BoxGeometry(0.18, 0.26, 1.66), 0xf0b83a, { ...timberOpts, castShadow: false });
  header.position.set(-0.96, 0.26, 0);
  hopper.add(crossBeam, header);
  hopper.position.set(toX(spawnX + 18), lipY, -2.55);
  decor.add(hopper);

  // Scree rubble stones fanning downhill along the back slope.
  const scree: [number, number, number][] = [
    [spawnX - 88, -3.75, 0.44],
    [spawnX - 150, -4.25, 0.36],
    [spawnX - 220, -3.65, 0.4],
    [spawnX - 310, -4.35, 0.32],
    [spawnX - 420, -3.95, 0.38],
  ];
  scree.forEach(([sx, sz, sc], idx) => {
    const r = makeBoulderProp(sc, idx + 2);
    r.position.set(toX(sx), slopeSinkY(sim, sx, sc * 0.5, 0.05), sz);
    r.rotation.y = idx * 1.9 + 0.4;
    decor.add(r);
  });
}

interface IncidentBoardState {
  pivot: THREE.Group;
  flipped: boolean;
  flipAge: number;
  wobbleAge: number;
}

interface SignRibbonState {
  x: number;
  y: number;
  z: number;
  phase: number;
  whip: number;
}

export interface VignettesView {
  update(t: number, sim?: Sim): void;
  onEvents(events: readonly SimEvent[]): void;
  reset(): void;
  dispose(): void;
}

/** Exhaustive storytelling prop registry (clear zone + 3D builder per SceneryPropDef['kind']). */
export const PROP_REGISTRY: PropRegistry = {
  picnic: {
    clearRadius: 90,
    clearCenter: (p) => (p.stumpX !== undefined ? (p.x + p.stumpX) * 0.5 : p.x),
    build(p, { decor, terrainY, style }) {
      if (p.stumpX !== undefined) {
        const stump = makeStump(1.05, style);
        stump.position.set(toX(p.stumpX), terrainY(p.stumpX) - 0.04, -4.3);
        stump.rotation.y = 0.6;
        decor.add(stump);
      }
      addPicnicClue(decor, toX(p.x), terrainY(p.x), -3.9, style);
    },
  },
  crate: {
    clearRadius: 90,
    clearCenter: (p) => (p.stumpX !== undefined ? (p.x + p.stumpX) * 0.5 : p.x),
    build(p, { decor, terrainY, style }) {
      addSupplyCrate(decor, toX(p.x), terrainY(p.x), -4.0, style);
      if (p.stumpX !== undefined) {
        const stump = makeStump(0.95, style);
        stump.position.set(toX(p.stumpX), terrainY(p.stumpX) - 0.04, -4.25);
        stump.rotation.y = -0.7;
        decor.add(stump);
      }
    },
  },
  snappedTrunk: {
    clearRadius: 80,
    build(p, { decor, terrainY, style }) {
      addSnappedTrunk(decor, toX(p.x), terrainY(p.x), -3.9, style, p.tone);
    },
  },
  cairn: {
    clearRadius: 75,
    build(p, { decor, terrainY, style }) {
      addCairn(decor, toX(p.x), terrainY(p.x), -3.8, p.tone ?? 0x93908c, style, 1.05);
    },
  },
  incidentBoard: {
    clearRadius: 115,
    build(p, { decor, group, terrainY, style, ctx, incidentBoards, camp }) {
      incidentBoards.push(addIncidentBoard(decor, group, toX(p.x), terrainY(p.x), -3.92, style, ctx, camp));
    },
  },
  clawedPost: {
    clearRadius: 85,
    build(p, { decor, terrainY, slope, style, ctx }) {
      addClawedPost(decor, toX(p.x), terrainY(p.x), -3.95, slope, style, ctx);
    },
  },
  singedGear: {
    clearRadius: 80,
    build(p, { decor, terrainY, style, ctx }) {
      addSingedGear(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx, p.tone);
    },
  },
  flattenedCamp: {
    clearRadius: 95,
    build(p, { decor, terrainY, style, ctx }) {
      addFlattenedCamp(decor, toX(p.x), terrainY(p.x), -4.0, style, ctx);
    },
  },
  bentSign: {
    clearRadius: 80,
    build(p, { decor, terrainY, style, ctx }) {
      addBentSign(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  oldShrine: {
    clearRadius: 88,
    build(p, { decor, terrainY, style, ctx }) {
      addOldShrine(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx, p.tone);
    },
  },
  closedBarrier: {
    clearRadius: 95,
    build(p, { decor, terrainY, style, ctx }) {
      addClosedBarrier(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  brokenSled: {
    clearRadius: 85,
    build(p, { decor, terrainY, style, ctx }) {
      addBrokenSled(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  slalomGate: {
    clearRadius: 85,
    build(p, { decor, terrainY, style, ctx }) {
      addSlalomGate(decor, toX(p.x), terrainY(p.x), -3.92, style, ctx, p.color);
    },
  },
  hikerSnowman: {
    clearRadius: 90,
    build(p, { decor, terrainY, style, ctx }) {
      addHikerSnowman(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  tikiTotem: {
    clearRadius: 88,
    build(p, { decor, terrainY, style, ctx }) {
      addTikiTotem(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  seismograph: {
    clearRadius: 88,
    build(p, { decor, terrainY, style, ctx }) {
      addSeismograph(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  obsidianSpire: {
    clearRadius: 92,
    build(p, { decor, terrainY, style, ctx }) {
      addObsidianSpire(decor, toX(p.x), terrainY(p.x), -4.15, style, ctx);
    },
  },
  hrObelisk: {
    clearRadius: 92,
    build(p, { decor, terrainY, style, ctx }) {
      addHrObelisk(decor, toX(p.x), terrainY(p.x), -4.0, style, ctx);
    },
  },
  hieroglyphTablet: {
    clearRadius: 96,
    build(p, { decor, terrainY, style, ctx }) {
      addHieroglyphTablet(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  sphinxMarmot: {
    clearRadius: 112,
    build(p, { decor, terrainY, style, ctx }) {
      addSphinxMarmot(decor, toX(p.x), terrainY(p.x), -4.25, style, ctx);
    },
  },
  crackedHourglass: {
    clearRadius: 98,
    build(p, { decor, terrainY, style, ctx }) {
      addCrackedHourglass(decor, toX(p.x), terrainY(p.x), -4.05, style, ctx);
    },
  },
  desertPyramid: {
    clearRadius: 120,
    build(p, { decor, terrainY, style, ctx }) {
      addDesertPyramid(decor, toX(p.x), terrainY(p.x), -4.45, style, ctx);
    },
  },
  goldenArch: {
    clearRadius: 105,
    build(p, { decor, terrainY, style, ctx }) {
      const g = new THREE.Group();
      const base = terrainY(p.x);
      for (const side of [-1.28, 1.28]) {
        const plinth = part(ctx.trackGeo(new THREE.BoxGeometry(0.76, 0.42, 0.72)), 0x263454, {
          outline: style.outline ?? 0.016,
          ink: style.ink,
          castShadow: true,
        });
        plinth.position.set(side, 0.21, 0);
        const plinthCap = part(ctx.trackGeo(new THREE.BoxGeometry(0.64, 0.16, 0.64)), 0xe9a854, {
          outline: style.outline ?? 0.012,
          ink: style.ink,
        });
        plinthCap.position.set(side, 0.48, 0);
        const col = part(ctx.trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 2.55, 10)), 0xfff4db, {
          outline: style.outline ?? 0.016,
          ink: style.ink,
          castShadow: true,
        });
        col.position.set(side, 1.82, 0);
        const capital = part(ctx.trackGeo(new THREE.BoxGeometry(0.74, 0.26, 0.72)), 0xe9a854, {
          outline: style.outline ?? 0.014,
          ink: style.ink,
        });
        capital.position.set(side, 3.16, 0);
        const capCrown = part(ctx.trackGeo(new THREE.BoxGeometry(0.84, 0.14, 0.78)), 0x263454, {
          outline: style.outline ?? 0.012,
          ink: style.ink,
        });
        capCrown.position.set(side, 3.34, 0);
        g.add(plinth, plinthCap, col, capital, capCrown);
      }
      const outerArch = part(ctx.trackGeo(new THREE.TorusGeometry(1.28, 0.3, 10, 22, Math.PI)), 0x263454, {
        outline: style.outline ?? 0.016,
        ink: style.ink,
      });
      outerArch.position.set(0, 3.32, -0.05);
      const arch = part(ctx.trackGeo(new THREE.TorusGeometry(1.28, 0.21, 10, 22, Math.PI)), 0xf2c952, {
        outline: style.outline ?? 0.014,
        ink: style.ink,
        emissive: 0x3b2608,
      });
      arch.position.set(0, 3.32, 0.06);
      const keystone = part(ctx.trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14)), 0x263454, {
        outline: style.outline ?? 0.014,
        ink: style.ink,
      });
      keystone.rotation.x = Math.PI / 2;
      keystone.position.set(0, 4.6, 0.14);
      const sunSeal = part(ctx.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.28, 14)), 0xffe47a, {
        outline: false,
        emissive: 0x6b450c,
      });
      sunSeal.rotation.x = Math.PI / 2;
      sunSeal.position.set(0, 4.6, 0.16);
      g.add(outerArch, arch, keystone, sunSeal);
      g.position.set(toX(p.x), base - 0.04, -4.15);
      decor.add(g);
    },
  },
  floatingDesk: {
    clearRadius: 92,
    build(p, { decor, terrainY, style, ctx }) {
      const g = new THREE.Group();
      const desk = part(ctx.trackGeo(new THREE.BoxGeometry(1.45, 0.72, 0.72)), 0xf2ece0, {
        outline: style.outline ?? 0.015,
        ink: style.ink,
      });
      desk.position.y = 1.45;
      desk.rotation.z = 0.14;
      const lamp = part(ctx.trackGeo(new THREE.ConeGeometry(0.22, 0.24, 8)), 0x26a869, {
        outline: style.outline ?? 0.012,
        ink: style.ink,
      });
      lamp.position.set(0.42, 2.02, 0.08);
      g.add(desk, lamp);
      g.position.set(toX(p.x), terrainY(p.x), -4.05);
      decor.add(g);
    },
  },
  velvetPost: {
    clearRadius: 72,
    build(p, { decor, terrainY, style, ctx }) {
      const g = new THREE.Group();
      for (const side of [-0.65, 0.65]) {
        const post = part(ctx.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 1.15, 8)), 0xf2c952, {
          outline: style.outline ?? 0.012,
          ink: style.ink,
        });
        post.position.set(side, 0.58, 0);
        const orb = part(ctx.trackGeo(new THREE.SphereGeometry(0.11, 8, 6)), 0xffe47a, {
          outline: style.outline ?? 0.01,
          ink: style.ink,
        });
        orb.position.set(side, 1.2, 0);
        g.add(post, orb);
      }
      const rope = part(ctx.trackGeo(new THREE.BoxGeometry(1.3, 0.09, 0.09)), 0xc82b3f, {
        outline: style.outline ?? 0.01,
        ink: style.ink,
      });
      rope.position.set(0, 0.88, 0);
      g.add(rope);
      g.position.set(toX(p.x), terrainY(p.x) - 0.04, -3.85);
      decor.add(g);
    },
  },
  hrCloudBoard: {
    clearRadius: 96,
    build(p, { decor, terrainY, style, ctx }) {
      const g = new THREE.Group();
      const post = part(ctx.trackGeo(new THREE.CylinderGeometry(0.09, 0.12, 1.9, 8)), 0xd8a846, {
        outline: style.outline ?? 0.015,
        ink: style.ink,
      });
      post.position.y = 0.95;
      const base = part(ctx.trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.2, 10)), 0xe8be4a, {
        outline: style.outline ?? 0.014,
        ink: style.ink,
      });
      base.position.y = 0.1;
      const frame = part(ctx.trackGeo(new THREE.BoxGeometry(2.05, 1.22, 0.16)), 0xd9a844, {
        outline: style.outline ?? 0.016,
        ink: style.ink,
      });
      frame.position.y = 1.95;
      const trim = part(ctx.trackGeo(new THREE.BoxGeometry(2.18, 0.14, 0.2)), 0xf2c952, {
        outline: style.outline ?? 0.014,
        ink: style.ink,
      });
      trim.position.y = 2.6;
      g.add(post, base, frame, trim);

      // Paint a legible Heaven HR ticket-counter face onto the board (never a blank white slab!).
      const faceGeo = ctx.trackGeo(new THREE.PlaneGeometry(1.88, 1.06));
      let faceMat: THREE.MeshBasicMaterial;
      const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      const c2d = canvas?.getContext('2d') ?? null;
      if (canvas && c2d) {
        canvas.width = 512;
        canvas.height = 288;
        c2d.fillStyle = '#fff9ea';
        c2d.fillRect(0, 0, 512, 288);
        c2d.fillStyle = '#25355c';
        c2d.fillRect(0, 0, 512, 74);
        c2d.fillStyle = '#ffd55a';
        c2d.font = '900 34px system-ui, sans-serif';
        c2d.textAlign = 'center';
        c2d.textBaseline = 'middle';
        c2d.fillText('HEAVEN HR · INTAKE', 256, 39);
        c2d.fillStyle = '#5c4b36';
        c2d.font = '800 26px system-ui, sans-serif';
        c2d.fillText('NOW SERVING', 256, 114);
        c2d.fillStyle = '#c92334';
        c2d.font = '900 76px system-ui, sans-serif';
        c2d.fillText('#0003', 256, 184);
        c2d.fillStyle = '#25355c';
        c2d.font = '800 24px system-ui, sans-serif';
        c2d.fillText('NO CUTTING · NO MIRACLES', 256, 250);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        faceMat = new THREE.MeshBasicMaterial({ map: tex });
        ctx.disposables.push(() => {
          tex.dispose();
          faceMat.dispose();
        });
      } else {
        faceMat = new THREE.MeshBasicMaterial({ color: 0xfff9ea });
        ctx.disposables.push(() => faceMat.dispose());
      }
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.set(0, 1.95, 0.09);
      g.add(face);

      g.position.set(toX(p.x), terrainY(p.x) - 0.04, -3.95);
      decor.add(g);
    },
  },
  sunPorch: {
    clearRadius: 120,
    build(p, { group, terrainY, ctx }) {
      // Keep instanced fence posts and flowers out of the static mesh merger.
      porch(new Studio(group, (...fns) => ctx.disposables.push(...fns)), p.x, fromY(terrainY(p.x)));
    },
  },
};

/** Clear zones for the default tutorial level (used by unit tests). */
export const VIGNETTE_CLEAR_ZONES: readonly ClearZone[] = vignetteClearZones(buildLevel());

/**
 * Handcrafted environmental storytelling vignettes kept behind z = -3.7 so they
 * never collide with Gary (z = 0), shrines (-1.3), graves (-1.95), spooked bears (-2.65),
 * or the summit flag (-3.35).
 */
export function buildVignettes(
  sim: Sim,
  group: THREE.Group,
  decor: THREE.Group,
  biomes: BiomeMap = new BiomeMap(sim.level.biomes),
): VignettesView {
  const terrainY = (sx: number) => toY(sim.terrain.heightAt(sx));
  const disposables: (() => void)[] = [];
  const ctx = createPropCtx(disposables);
  const level = sim.level;
  const incidentBoards: IncidentBoardState[] = [];
  const themeProfile = resolveTheme(level.visualTheme, level.themeOverrides);
  const camp = level.baseCampSign ? undefined : themeProfile.baseCamp.style;

  // Mount ski signs on the rear rail of an ice shelf when one crosses the slope.
  // Share the same anchor with the fluttering ribbon so it follows the board.
  const signAnchor = (x: number) => {
    const shelf = sim.winter && level.platforms?.find((p) => p.style === 'ice' && x >= p.x1 && x <= p.x2);
    return shelf ? { y: toY(shelf.y), z: -0.92 } : { y: slopeSinkY(sim, x, 0.28, 0.06), z: -3.7 };
  };

  // Comic trail signs (kept in `group` because each board owns a unique CanvasTexture).
  for (const s of level.signs ?? []) {
    const sign = makeSign(s.text, {
      subtitle: s.subtitle,
      clawed: s.clawed,
      snowy: s.snowy,
      width: s.width,
      piste: !!sim.winter,
      resort: sim.sizzle ? s.x / level.summitX : undefined,
    });
    const anchor = signAnchor(s.x);
    sign.position.set(toX(s.x), anchor.y, anchor.z);
    sign.rotation.z = s.rotZ ?? 0;
    group.add(sign);
    if (typeof sign.userData.dispose === 'function') disposables.push(sign.userData.dispose as () => void);
  }

  // Handcrafted storytelling props defined by the level, auto-sunk by half-width * |tan(slope)| so wide monuments never overhang hills.
  const propBox = new THREE.Box3();
  const propSize = new THREE.Vector3();
  for (const p of level.props ?? []) {
    const entry = PROP_REGISTRY[p.kind] as PropRegistryEntry<typeof p>;
    const slope = sim.slopeAt(p.x);
    const before = decor.children.length;
    entry.build(p, { decor, group, terrainY, slope, style: styleAt(p.x, biomes, true), ctx, incidentBoards, camp });
    if (p.kind !== 'clawedPost') {
      const tanAbs = Math.min(1.0, Math.abs(Math.tan(slope)));
      if (tanAbs > 0.04) {
        for (let i = before; i < decor.children.length; i++) {
          const child = decor.children[i];
          child.updateMatrixWorld(true);
          const hw = Math.min(1.65, propBox.setFromObject(child).getSize(propSize).x * 0.5);
          child.position.y -= Math.min(1.1, hw * tanAbs);
        }
      }
    }
  }

  // Automatic boulder chutes at the top of each boulder or snowball slope.
  for (const bz of level.boulderZones) {
    addBoulderChute(sim, decor, bz.spawn.x + 20, biomes, bz.spawn.y);
  }
  for (const sz of level.snowballZones ?? []) {
    addBoulderChute(sim, decor, sz.spawn.x + 20, biomes, sz.spawn.y);
  }

  // Trail cairns marking biome borders when they fall within the climb (theme-matched rock tones).
  const minX = level.surface[1].x;
  const themeId = level.visualTheme ?? 'sunny';

  const [cairnA, cairnB] = themeProfile.borderCairnTones;
  const borderCairns: [number, number][] = [
    [biomes.alpineX - 40, cairnA],
    [biomes.ridgeX - 20, cairnB],
  ];
  for (const [sx, tone] of borderCairns) {
    if (sx > minX + 100 && sx < level.summitX) {
      addCairn(decor, toX(sx), slopeSinkY(sim, sx, 0.42, 0.05), -3.75, tone, styleAt(sx, biomes, true), 1.05);
    }
  }

  // Lightning-split charred stump with visible ash bark, pale split heartwood splinters, flared roots & ember core.
  for (const st of level.storms) {
    const charredX = st.x - 68;
    const charred = new THREE.Group();
    const cStyle = styleAt(charredX, biomes, true);
    const opts = { outline: cStyle.outline ?? 0.015, ink: cStyle.ink, castShadow: true };
    const barkAsh = 0x544b52;
    const barkScorch = 0x3b333a;
    const heartwood = 0xc9ab82;
    const base = ctx.part(new THREE.CylinderGeometry(0.24, 0.38, 0.86, 8), barkAsh, opts);
    base.position.y = 0.42;
    // Flared anchor roots gripping the ridge slope so the stump reads naturally rooted.
    for (const [rx, rz, rotZ] of [
      [-0.36, 0.14, 0.74],
      [0.36, -0.1, -0.72],
      [0.08, 0.32, -0.25],
    ] as const) {
      const root = ctx.part(new THREE.CylinderGeometry(0.075, 0.13, 0.56, 6), barkScorch, { ...opts, castShadow: false });
      root.position.set(rx, 0.14, rz);
      root.rotation.z = rotZ;
      charred.add(root);
    }
    const forkL = ctx.part(new THREE.CylinderGeometry(0.07, 0.17, 1.08, 6), barkAsh, opts);
    forkL.position.set(-0.2, 1.18, 0.02);
    forkL.rotation.z = 0.32;
    const forkR = ctx.part(new THREE.CylinderGeometry(0.06, 0.15, 0.86, 6), barkScorch, opts);
    forkR.position.set(0.2, 1.08, -0.02);
    forkR.rotation.z = -0.38;
    // Exposed pale-amber jagged split heartwood splinters contrasting sharply against charred bark.
    const splinterL = ctx.part(new THREE.ConeGeometry(0.08, 0.56, 4), heartwood, { ...opts, castShadow: false });
    splinterL.position.set(-0.08, 1.16, 0.12);
    splinterL.rotation.z = 0.2;
    const splinterR = ctx.part(new THREE.ConeGeometry(0.065, 0.44, 4), heartwood, { ...opts, castShadow: false });
    splinterR.position.set(0.12, 1.04, 0.1);
    splinterR.rotation.z = -0.28;
    // Glowing scorched ember coals nestled cleanly inside the lightning-split fork.
    const emberCore = new THREE.Mesh(
      ctx.trackGeo(new THREE.DodecahedronGeometry(0.15, 0)),
      toon(0xffa438, { emissive: 0xff5a00 }),
    );
    emberCore.scale.set(1.15, 0.72, 0.9);
    emberCore.position.set(0, 0.86, 0.06);
    const scorchRing = new THREE.Mesh(
      ctx.trackGeo(new THREE.RingGeometry(0.32, 0.74, 14)),
      toon(0x3a343b, { transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    scorchRing.rotation.x = -Math.PI / 2;
    scorchRing.position.y = 0.03;
    charred.add(scorchRing, base, forkL, forkR, splinterL, splinterR, emberCore);
    charred.position.set(toX(charredX), slopeSinkY(sim, charredX, 0.4, 0.05), -4.15);
    charred.rotation.y = 0.22;
    decor.add(charred);
  }

  // Small fluttering cloth ribbons pinned to trail sign edges (one instanced draw call).
  const signs = level.signs ?? [];
  const ribbonStates: SignRibbonState[] = [];
  let ribbonInst: THREE.InstancedMesh | null = null;
  if (signs.length > 0) {
    const ribbonShape = new THREE.Shape();
    ribbonShape.moveTo(0, 0);
    ribbonShape.lineTo(0.3, -0.02);
    ribbonShape.lineTo(0.07, -0.2);
    ribbonShape.lineTo(0.02, -0.24);
    ribbonShape.closePath();
    const ribbonGeo = ctx.trackGeo(new THREE.ShapeGeometry(ribbonShape));
    const ribbonMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: toonRamp,
      side: THREE.DoubleSide,
    });
    disposables.push(() => ribbonMat.dispose());
    ribbonInst = new THREE.InstancedMesh(ribbonGeo, ribbonMat, signs.length);
    ribbonInst.castShadow = false;
    ribbonInst.receiveShadow = false;
    ribbonInst.frustumCulled = false;
    const colors = [0x5bc0eb, 0xff6b57, 0xffd23f, 0xfff3d6, 0x2a9d8f];
    const col = new THREE.Color();
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    signs.forEach((s, i) => {
      const boardW = s.width ?? 2.2;
      const rotZ = s.rotZ ?? 0;
      const ox = boardW * 0.5 + 0.03;
      const oy = 1.42;
      const cos = Math.cos(rotZ);
      const sin = Math.sin(rotZ);
      const anchor = signAnchor(s.x);
      const state: SignRibbonState = {
        x: toX(s.x) + ox * cos - oy * sin,
        y: (sim.winter ? anchor.y : terrainY(s.x) - 0.04) + ox * sin + oy * cos,
        z: anchor.z + 0.07,
        phase: i * 1.37 + 0.4,
        whip: 0,
      };
      ribbonStates.push(state);
      pos.set(state.x, state.y, state.z);
      mat4.compose(pos, quat.identity(), scale);
      ribbonInst!.setMatrixAt(i, mat4);
      ribbonInst!.setColorAt(i, col.setHex(colors[i % colors.length]));
    });
    ribbonInst.instanceMatrix.needsUpdate = true;
    if (ribbonInst.instanceColor) ribbonInst.instanceColor.needsUpdate = true;
    group.add(ribbonInst);
    disposables.push(() => ribbonInst!.dispose());
  }

  // Summit prayer flags strung around the finish line.
  const pLeftSimX = level.summitX - 90;
  const pRightSimX = level.summitX + 65;
  const pLeftX = toX(pLeftSimX);
  const pRightX = toX(pRightSimX);
  const pLeftY = terrainY(pLeftSimX);
  const pRightY = terrainY(pRightSimX);
  const poleMatStyle = styleAt(level.summitX - 10, biomes, true);
  for (const [px, py] of [
    [pLeftX, pLeftY],
    [pRightX, pRightY],
  ]) {
    const pole = part(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 6), 0x7a5539, {
      outline: poleMatStyle.outline ?? 0.015,
      ink: poleMatStyle.ink,
      castShadow: false,
    });
    pole.position.set(px, py + 1.0, -3.9);
    decor.add(pole);
  }
  const cordCurve = new THREE.CatmullRomCurve3(
    Array.from({ length: 9 }, (_, i) => {
      const f = i / 8;
      return new THREE.Vector3(
        THREE.MathUtils.lerp(pLeftX, pRightX, f),
        THREE.MathUtils.lerp(pLeftY, pRightY, f) + 1.92 - Math.sin(f * Math.PI) * 0.52,
        -3.9,
      );
    }),
  );
  const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 20, 0.02, 4), toon(0xdcccb2));
  decor.add(cord);

  const flagShape = new THREE.Shape();
  flagShape.moveTo(-0.18, 0);
  flagShape.lineTo(0.18, 0);
  flagShape.lineTo(0, -0.44);
  flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape);
  const flagMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp, side: THREE.DoubleSide });
  const flagColors = [0xe63946, 0xffd166, 0x3da5d9, 0xf8f9fa, 0x2a9d8f];
  const flagCount = 9;
  const flagPts: THREE.Vector3[] = [];
  const flagInst = new THREE.InstancedMesh(flagGeo, flagMat, flagCount);
  flagInst.castShadow = false;
  flagInst.receiveShadow = false;
  const tmpColor = new THREE.Color();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpMat = new THREE.Matrix4();
  for (let i = 0; i < flagCount; i++) {
    const f = (i + 0.8) / 9.6;
    const pt = cordCurve.getPoint(f);
    flagPts.push(pt);
    tmpMat.compose(pt, tmpQuat.identity(), tmpScale);
    flagInst.setMatrixAt(i, tmpMat);
    flagInst.setColorAt(i, tmpColor.setHex(flagColors[i % flagColors.length]));
  }
  flagInst.instanceMatrix.needsUpdate = true;
  if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
  // Tight bounding sphere around the prayer-flag span so Three.js frustum-culls them away from the summit.
  const midX = (pLeftX + pRightX) * 0.5;
  const flagMidY = (pLeftY + pRightY) * 0.5 + 1.4;
  const radius = Math.hypot(pRightX - pLeftX, pRightY - pLeftY) * 0.5 + 1.5;
  flagInst.boundingSphere = new THREE.Sphere(new THREE.Vector3(midX, flagMidY, -3.9), radius);
  group.add(flagInst);
  disposables.push(
    () => flagGeo.dispose(),
    () => flagMat.dispose(),
    () => flagInst.dispose(),
  );

  // Sculpted theme-matched summit crown framing the finish line beneath the giant sun.
  const crownX = level.summitX + 25;
  const crownStyle = styleAt(crownX, biomes, true);
  if (themeProfile.summitCrownStyle === 'none') {
    // Clean minimal summit: flagpole only, no campaign rock crown.
  } else if (themeProfile.summitCrownStyle === 'volcanic') {
    const cMain = makeBasaltColumn(1.45, 0, crownStyle);
    cMain.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.75, 0.14), -4.15);
    const cLeft = makeRock(1.15, false, 1, 0x3b333d, crownStyle, themeId);
    cLeft.position.set(toX(crownX - 42), slopeSinkY(sim, crownX - 42, 0.65, 0.14), -4.45);
    const cRight = makeBasaltColumn(1.1, 2, crownStyle);
    cRight.position.set(toX(crownX + 44), slopeSinkY(sim, crownX + 44, 0.6, 0.14), -4.45);
    decor.add(cMain, cLeft, cRight);
  } else if (themeProfile.summitCrownStyle === 'celestial') {
    // The Sun's cottage already frames the flag.
  } else if (themeProfile.summitCrownStyle === 'desert') {
    const cMain = makeRock(1.55, false, 0, 0xd4965b, crownStyle, themeId);
    cMain.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.85, 0.14), -4.15);
    const obL = part(new THREE.CylinderGeometry(0.18, 0.34, 2.3, 4), 0xdca568, {
      outline: crownStyle.outline ?? 0.015,
      ink: crownStyle.ink,
      castShadow: true,
    });
    obL.position.set(toX(crownX - 46), slopeSinkY(sim, crownX - 46, 0.45, 0.12) + 1.1, -4.45);
    obL.rotation.y = Math.PI / 4;
    const capL = part(new THREE.ConeGeometry(0.24, 0.48, 4), 0xf4c44e, {
      outline: crownStyle.outline ?? 0.014,
      emissive: 0x4a2f08,
    });
    capL.position.set(toX(crownX - 46), obL.position.y + 1.38, -4.45);
    capL.rotation.y = Math.PI / 4;
    const cRight = makeRock(1.1, false, 2, 0xc27b48, crownStyle, themeId);
    cRight.position.set(toX(crownX + 44), slopeSinkY(sim, crownX + 44, 0.65, 0.14), -4.45);
    decor.add(cMain, obL, capL, cRight);
  } else if (themeId === 'sunny') {
    // Staggered slate alpine crags with angled snow caps so the summit silhouettes sharply beneath the Practice Sun.
    const crownBase = makeRock(1.7, false, 0, 0x626c80, crownStyle);
    crownBase.scale.set(1.15, 1.25, 0.95);
    crownBase.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.85, 0.18), -4.25);
    crownBase.rotation.set(0.08, 0.4, -0.1);
    const crownSideL = makeRock(1.15, false, 1, 0x525c70, crownStyle);
    crownSideL.scale.set(0.9, 1.45, 0.9);
    crownSideL.position.set(toX(crownX - 48), slopeSinkY(sim, crownX - 48, 0.55, 0.2), -4.55);
    crownSideL.rotation.set(-0.05, 1.1, 0.16);
    const crownSideR = makeRock(0.92, false, 2, 0x6f798e, crownStyle);
    crownSideR.scale.set(1.25, 0.88, 0.85);
    crownSideR.position.set(toX(crownX + 52), slopeSinkY(sim, crownX + 52, 0.6, 0.2), -4.45);
    crownSideR.rotation.set(0.1, 2.0, -0.2);
    decor.add(crownBase, crownSideL, crownSideR);
  } else {
    const crownBase = makeSnowyRock(1.75, 0, crownStyle);
    crownBase.position.set(toX(crownX), slopeSinkY(sim, crownX, 0.9, 0.14), -4.15);
    const crownSideL = makeSnowyRock(1.05, 1, crownStyle);
    crownSideL.position.set(toX(crownX - 42), slopeSinkY(sim, crownX - 42, 0.6, 0.14), -4.45);
    const crownSideR = makeSnowyRock(1.1, 2, crownStyle);
    crownSideR.position.set(toX(crownX + 44), slopeSinkY(sim, crownX + 44, 0.6, 0.14), -4.45);
    decor.add(crownBase, crownSideL, crownSideR);
  }

  let lastT: number | null = null;
  let flagWhip = 0;
  const ribbonPos = new THREE.Vector3();
  const ribbonScale = new THREE.Vector3(1, 1, 1);
  const ribbonEuler = new THREE.Euler();

  return {
    onEvents(events: readonly SimEvent[]) {
      for (const e of events) {
        if (e.type === 'death') {
          for (const b of incidentBoards) {
            if (!b.flipped) {
              b.flipped = true;
              b.flipAge = 0;
              b.wobbleAge = 0;
            } else {
              b.wobbleAge = 0;
            }
          }
        } else if (e.type === 'gust') {
          const norm = Math.max(0.25, Math.min(1.3, e.strength / Math.max(0.1, POWERS.gust.maxStrength)));
          if (Math.abs(e.x - level.summitX) <= 720) {
            flagWhip = Math.max(flagWhip, norm);
          }
          for (const r of ribbonStates) {
            if (Math.abs(fromX(r.x) - e.x) <= 450) r.whip = Math.max(r.whip, norm);
          }
        }
      }
    },
    reset() {
      for (const b of incidentBoards) {
        b.flipped = false;
        b.flipAge = 0;
        b.wobbleAge = Infinity;
        b.pivot.rotation.x = 0;
      }
      flagWhip = 0;
      for (const r of ribbonStates) r.whip = 0;
      lastT = null;
    },
    update(t: number, activeSim?: Sim) {
      const dt = lastT === null ? 0.016 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;

      // Incident counter flips from 1 to 0 on first death, then wobbles on later deaths.
      const smooth = (p: number) => p * p * (3 - 2 * p);
      for (const b of incidentBoards) {
        if (!b.flipped) {
          b.pivot.rotation.x = 0;
          continue;
        }
        b.flipAge += dt;
        b.wobbleAge += dt;
        let angle = -Math.PI * smooth(Math.min(1, b.flipAge / 0.5));
        if (b.flipAge >= 0.5) {
          const settle = b.flipAge - 0.5;
          angle += Math.exp(-4.5 * settle) * Math.sin(15 * settle) * 0.26;
        }
        if (b.flipAge >= 0.5 && b.wobbleAge < 1.1) {
          angle += Math.exp(-5 * b.wobbleAge) * Math.sin(17 * b.wobbleAge) * 0.22;
        }
        b.pivot.rotation.x = angle;
      }

      const wind = activeSim && activeSim.wind.phase === 'blow' ? activeSim.wind.strength : 0;
      const windDir = activeSim?.wind.dir ?? -1;
      flagWhip = Math.max(0, flagWhip - dt * 1.7);
      const flagBoost = Math.max(flagWhip, wind * 1.15);
      for (let i = 0; i < flagPts.length; i++) {
        const amp = 0.34 + flagBoost * 1.0;
        const freq = 5.2 + flagBoost * 4.2;
        tmpEuler.set(
          Math.sin(t * freq + i * 0.75) * amp,
          Math.sin(t * freq * 0.45 + i * 0.3) * flagBoost * 0.32,
          Math.cos(t * (freq * 0.8) + i * 0.5) * 0.12 + windDir * flagBoost * 0.14,
        );
        tmpQuat.setFromEuler(tmpEuler);
        tmpMat.compose(flagPts[i], tmpQuat, tmpScale);
        flagInst.setMatrixAt(i, tmpMat);
      }
      flagInst.instanceMatrix.needsUpdate = true;

      if (ribbonInst) {
        for (let i = 0; i < ribbonStates.length; i++) {
          const r = ribbonStates[i];
          r.whip = Math.max(0, r.whip - dt * 2.1);
          const boost = Math.max(r.whip, wind * 0.9);
          const amp = 0.26 + boost * 0.9;
          const freq = 4.8 + boost * 4.0;
          ribbonEuler.set(
            Math.sin(t * freq * 0.42 + r.phase) * amp * 0.55,
            Math.sin(t * freq + r.phase) * amp * 0.9,
            -0.12 + Math.sin(t * freq * 0.7 + r.phase * 1.7) * amp * 0.45 + windDir * boost * 0.2,
          );
          ribbonQuat.setFromEuler(ribbonEuler);
          ribbonPos.set(r.x, r.y, r.z);
          tmpMat.compose(ribbonPos, ribbonQuat, ribbonScale);
          ribbonInst.setMatrixAt(i, tmpMat);
        }
        ribbonInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const fn of disposables) fn();
      disposables.length = 0;
    },
  };
}

// Local scratch used only by ribbon matrix updates.
const ribbonQuat = new THREE.Quaternion();
