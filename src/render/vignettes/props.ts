import * as THREE from 'three';
import type { SceneryPropDef } from '../../sim/level';
import { porch } from '../audacity/porch';
import { Studio } from '../audacity/studio';
import { fromY, toX } from '../coords';
import { part } from '../materials';
import { makeStump, type DecorStyle } from '../models';
import type { BaseCampStyle } from '../themes';
import type { IncidentBoardState, PropBuildCtx } from './prop-ctx';
import {
  addBentSign,
  addBrokenSled,
  addCairn,
  addClawedPost,
  addClosedBarrier,
  addFlattenedCamp,
  addHikerSnowman,
  addIncidentBoard,
  addOldShrine,
  addPicnicClue,
  addSingedGear,
  addSlalomGate,
  addSnappedTrunk,
  addSupplyCrate,
} from './props-nature';
import {
  addCrackedHourglass,
  addDesertPyramid,
  addHieroglyphTablet,
  addHrObelisk,
  addObsidianSpire,
  addSeismograph,
  addSphinxMarmot,
  addTikiTotem,
} from './props-monuments';
import {
  addCampfireRing,
  addCrystalCluster,
  addGlowShrooms,
  addIceStatue,
  addNeonGate,
  addRadarDish,
  addSaguaro,
  addSkiPylon,
  addStreetLamp,
  addSundial,
  addTikiTorch,
  addTrailLantern,
  addTrophyPlinth,
  addWaypost,
} from './props-custom';

export { createPropCtx } from './prop-ctx';
export * from './props-nature';
export * from './props-monuments';
export * from './props-custom';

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
  campfireRing: {
    clearRadius: 85,
    build(p, { decor, terrainY, style, ctx }) {
      addCampfireRing(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  trailLantern: {
    clearRadius: 70,
    build(p, { decor, terrainY, style, ctx }) {
      addTrailLantern(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  waypost: {
    clearRadius: 80,
    build(p, { decor, terrainY, style, ctx }) {
      addWaypost(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  iceStatue: {
    clearRadius: 90,
    build(p, { decor, terrainY, style, ctx }) {
      addIceStatue(decor, toX(p.x), terrainY(p.x), -4.0, style, ctx);
    },
  },
  skiPylon: {
    clearRadius: 105,
    build(p, { decor, terrainY, style, ctx }) {
      addSkiPylon(decor, toX(p.x), terrainY(p.x), -4.15, style, ctx);
    },
  },
  tikiTorch: {
    clearRadius: 80,
    build(p, { decor, terrainY, style, ctx }) {
      addTikiTorch(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  glowShrooms: {
    clearRadius: 75,
    build(p, { decor, terrainY, style, ctx }) {
      addGlowShrooms(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  saguaro: {
    clearRadius: 90,
    build(p, { decor, terrainY, style, ctx }) {
      addSaguaro(decor, toX(p.x), terrainY(p.x), -4.0, style, ctx);
    },
  },
  sundial: {
    clearRadius: 85,
    build(p, { decor, terrainY, style, ctx }) {
      addSundial(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  neonGate: {
    clearRadius: 115,
    build(p, { decor, terrainY, style, ctx }) {
      addNeonGate(decor, toX(p.x), terrainY(p.x), -4.1, style, ctx);
    },
  },
  crystalCluster: {
    clearRadius: 95,
    build(p, { decor, terrainY, style, ctx }) {
      addCrystalCluster(decor, toX(p.x), terrainY(p.x), -4.05, style, ctx);
    },
  },
  radarDish: {
    clearRadius: 95,
    build(p, { decor, terrainY, style, ctx }) {
      addRadarDish(decor, toX(p.x), terrainY(p.x), -4.05, style, ctx);
    },
  },
  streetLamp: {
    clearRadius: 80,
    build(p, { decor, terrainY, style, ctx }) {
      addStreetLamp(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
    },
  },
  trophyPlinth: {
    clearRadius: 85,
    build(p, { decor, terrainY, style, ctx }) {
      addTrophyPlinth(decor, toX(p.x), terrainY(p.x), -3.95, style, ctx);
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
