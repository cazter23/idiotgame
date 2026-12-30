import * as THREE from 'three';
import type { MarmotGag } from '../../sim/level';
import type { Sim, SimEvent } from '../../sim/sim';
import { SUMMIT_FLAG_Z, toX, toY } from '../coords';
import type { BiomeMap } from '../biomes';
import { slopeSinkY } from '../grounding';
import { glowsEnabled, makeGlowMesh, part, toon, toonVertexColors } from '../materials';
import { resolveTheme, type BaseCampStyle } from '../themes';
import { buildTrailhead } from '../trailheads';
import { buildVignettes } from '../vignettes';
import {
  makeCampPack,
  makeCampTent,
  makeCampfire,
  makeMarmot,
  makeSign,
  makeSummitFlag,
} from '../models';
import {
  makeMarmotPerformance, showMarmotScore, triggerMarmotReaction, type MarmotPerformance,
} from '../vignettes/marmot-anim';
import { makeMarmotShapes, type MarmotBatches } from '../models/creatures';
import { disposeSubtreeGeos, topSurfaceY, type OnDispose } from './backdrop-props';

/** How far before the finish line (px) the summit flag's origin is (its pole stands ~40 px uphill of that, aligning with summitX). */
const SUMMIT_FLAG_BACK_PX = 42;
/** Deterministic marmot scorecard labels rendered into one shared CanvasTexture atlas. */
export const SCORECARD_LABELS = ['10!', '9.4', '8.7', '7.2', '5.6', '4.1', '2.1', '0.4'] as const;

/** Pick a scorecard cell deterministically from the death count and how Gary died. */
export function scorecardIndex(deaths: number, kind: string): number {
  if (deaths >= 3) return 0;
  let code = 0;
  for (let i = 0; i < kind.length; i++) code = (code * 31 + kind.charCodeAt(i)) % 997;
  return 1 + ((Math.max(0, deaths) * 3 + code) % (SCORECARD_LABELS.length - 1));
}

function makeScorecardAtlas(): { material: THREE.MeshBasicMaterial; dispose: () => void } {
  const cols = 4;
  const rows = 2;
  const cellW = 160;
  const cellH = 120;
  const mat = new THREE.MeshBasicMaterial({ color: 0xe7d2a2 });
  if (typeof document === 'undefined') {
    return { material: mat, dispose: () => mat.dispose() };
  }
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d')!;
  SCORECARD_LABELS.forEach((label, i) => {
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * cellH;
    ctx.fillStyle = '#8e5f35';
    ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
    ctx.fillStyle = '#f4dfb1';
    ctx.fillRect(x + 11, y + 11, cellW - 22, cellH - 22);
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 5;
    ctx.strokeRect(x + 11, y + 11, cellW - 22, cellH - 22);
    ctx.fillStyle = '#3a2415';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${label.length > 2 ? 58 : 68}px Trebuchet MS, Arial, sans-serif`;
    ctx.fillText(label, x + cellW / 2, y + cellH / 2 + 3);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  mat.map = tex;
  mat.color.setHex(0xffffff);
  mat.needsUpdate = true;
  return {
    material: mat,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

function scorecardGeo(index: number, cols = 4, rows = 2): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.48, 0.36);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const col = index % cols;
  const row = Math.floor(index / cols);
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, (col + u) / cols, 1 - (row + 1 - v) / rows);
  }
  uv.needsUpdate = true;
  return geo;
}
export type MarmotActor = MarmotPerformance;

export function onMarmotEvent(
  actor: MarmotActor, event: SimEvent, summitX: number, deaths: number, scorecardGeos: readonly THREE.BufferGeometry[],
) {
  if (event.type === 'win' || event.type === 'sunBoop') {
    if (!actor.summitParty && Math.abs(actor.x - summitX) > 900) return;
    triggerMarmotReaction(actor, 'summit', { tier: 3 });
    if (event.type === 'win') return;
    const index = event.style === 'sunBonk' ? 2 : event.style === 'highFive' && (event.count ?? 1) <= 1 ? 1 : 0;
    if (scorecardGeos[index]) showMarmotScore(actor, scorecardGeos[index], index, true, event.style === 'superBoop');
    return;
  }

  if (actor.summitParty && actor.partyPop === 0) return;
  if (!('x' in event) || !('y' in event)) return;
  if (Math.abs(event.x - actor.x) > (event.type === 'gust' ? 320 : 420)) return;
  switch (event.type) {
    case 'gust':
      triggerMarmotReaction(actor, 'gust', { dir: event.dx < 0 ? -1 : 1 });
      break;
    case 'boulderLanded':
    case 'boulderSmash':
      triggerMarmotReaction(actor, 'impact');
      break;
    case 'lightning':
      triggerMarmotReaction(actor, 'lightning');
      break;
    case 'shrine':
      triggerMarmotReaction(actor, 'shrine', { tier: event.tier });
      break;
    case 'hiveKnock':
    case 'beeSwarm':
      if (actor.gag === 'honeyHeist') triggerMarmotReaction(actor, 'bees');
      break;
    case 'death': {
      const eyesCovered = event.kind === 'splat' || event.kind === 'flattened';
      triggerMarmotReaction(actor, 'death', { eyesCovered });
      actor.card.duration = 0;
      if (actor.paddle) actor.paddle.visible = false;
      const index = scorecardIndex(deaths, event.kind);
      if (!eyesCovered && scorecardGeos[index]) showMarmotScore(actor, scorecardGeos[index], index, false);
      break;
    }
  }
}

export interface LandmarksResult {
  flag: THREE.Object3D;
  flagX: number;
  tent: THREE.Object3D;
  tentX: number;
  updateCamp?: (time: number) => void;
  campGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null;
  vignettes: ReturnType<typeof buildVignettes>;
  staticFlames: THREE.Object3D[];
  marmots: MarmotActor[];
  scorecardGeos: THREE.BufferGeometry[];
}

/**
 * Build a genuinely distinct per-mountain Base Camp shelter + bespoke trailhead props:
 * - meadow: cheerful meadow hiker tent + backpack
 * - ranger: timber ranger A-frame trailhead shelter + stacked firewood & axe stump
 * - lodge: snow-roofed alpine ski chalet hut + crossed skis rack
 * - cabana: bamboo-stilt thatched palm cabana + expedition supply crate
 * - oasis: striped saffron-and-crimson sun-canopy pavilion + woven rug & sandstone amphorae
 */
function buildThemedBaseCampShelter(
  style: BaseCampStyle,
  decor: THREE.Group,
  packX: number,
  packY: number,
  _fireX: number,
  _fireY: number,
  onDispose: OnDispose,
  customSignTitle?: string,
): THREE.Object3D {
  if (style === 'meadow') {
    const pack = makeCampPack();
    pack.position.set(toX(packX), packY, -2.05);
    pack.rotation.y = 0.52;
    decor.add(pack);

    // Cozy Sunny Foothills camp yard: timber tent deck, checkered picnic blanket, camp cooler,
    // rolled sleeping pad, and a stump-table with an enamel campfire mug.
    const meadowGeos: THREE.BufferGeometry[] = [];
    const track = <G extends THREE.BufferGeometry>(geo: G): G => {
      meadowGeos.push(geo);
      return geo;
    };
    const mOpts = { outline: 0.015, castShadow: true };
    const mNoShadow = { outline: 0.012, castShadow: false };

    // Grounded timber deck mat tucked under the tent footprint
    const deckX = toX(packX - 40);
    const deck = part(track(new THREE.BoxGeometry(2.35, 0.14, 1.85)), 0x8a5d36, mOpts);
    deck.position.set(deckX, packY + 0.03, -2.5);
    deck.rotation.y = 0.36;
    decor.add(deck);

    // Checkered picnic blanket beside the tent
    const blanketX = toX(packX + 26);
    const blanketBase = part(track(new THREE.BoxGeometry(1.18, 0.045, 0.88)), 0xd6453a, mNoShadow);
    blanketBase.position.set(blanketX, packY + 0.04, -2.22);
    blanketBase.rotation.y = 0.14;
    decor.add(blanketBase);
    const stripeGeo = track(new THREE.BoxGeometry(0.18, 0.052, 0.89));
    for (const sx of [-0.36, 0, 0.36]) {
      const st = part(stripeGeo, 0xfff3d8, { outline: false, castShadow: false });
      st.position.set(sx, 0.004, 0);
      blanketBase.add(st);
    }

    // Classic red-and-cream camp cooler with carry handle
    const cooler = new THREE.Group();
    const coolerBody = part(track(new THREE.BoxGeometry(0.56, 0.36, 0.34)), 0xd43d34, mOpts);
    coolerBody.position.y = 0.18;
    const coolerLid = part(track(new THREE.BoxGeometry(0.6, 0.09, 0.38)), 0xf7f0df, mNoShadow);
    coolerLid.position.y = 0.38;
    const coolerHandle = part(track(new THREE.TorusGeometry(0.12, 0.022, 5, 10, Math.PI)), 0xd8dce3, {
      outline: false,
      castShadow: false,
    });
    coolerHandle.position.set(0, 0.41, 0);
    cooler.add(coolerBody, coolerLid, coolerHandle);
    cooler.position.set(blanketX + 0.28, packY + 0.04, -2.32);
    cooler.rotation.y = -0.35;
    decor.add(cooler);

    // Rolled teal sleeping pad tucked against the deck corner
    const pad = part(track(new THREE.CylinderGeometry(0.13, 0.13, 0.68, 9)), 0x3ba89a, mOpts);
    pad.rotation.set(0, 0.45, Math.PI / 2);
    pad.position.set(toX(packX - 10), packY + 0.13, -1.78);
    const strapGeo = track(new THREE.CylinderGeometry(0.142, 0.142, 0.05, 9));
    for (const sy of [-0.18, 0.18]) {
      const strap = part(strapGeo, 0x4b3424, { outline: false, castShadow: false });
      strap.position.y = sy;
      pad.add(strap);
    }
    decor.add(pad);

    // Cozy stump side-table with a yellow enamel campfire mug near the hearth
    const stumpSeat = part(track(new THREE.CylinderGeometry(0.24, 0.31, 0.42, 8)), 0x7a502d, mOpts);
    stumpSeat.position.set(toX(_fireX - 36), _fireY + 0.18, -2.25);
    const stumpTop = part(track(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 8)), 0xd8b482, {
      outline: false,
      castShadow: false,
    });
    stumpTop.position.y = 0.21;
    stumpSeat.add(stumpTop);
    const mug = part(track(new THREE.CylinderGeometry(0.075, 0.07, 0.13, 8)), 0xf2be38, mNoShadow);
    mug.position.set(0.04, 0.28, 0.02);
    const mugHandle = part(track(new THREE.TorusGeometry(0.045, 0.014, 5, 8)), 0xf2be38, {
      outline: false,
      castShadow: false,
    });
    mugHandle.position.set(0.08, 0, 0);
    mug.add(mugHandle);
    stumpSeat.add(mug);
    decor.add(stumpSeat);

    onDispose(() => {
      for (const geo of meadowGeos) geo.dispose();
    });
    return makeCampTent();
  }

  const g = new THREE.Group();
  const opts = { outline: 0.02, castShadow: true };

  if (style === 'ranger') {
    // Two-story Autumn Timber Reserve Ranger Headquarters with river-stone foundation, log porch,
    // glowing mullioned windows, stone fireplace chimney, copper weather-vane, fascia sign, and yard props!
    const stonePlinth = part(new THREE.BoxGeometry(3.05, 0.72, 2.15), 0x5d5a6b, opts);
    stonePlinth.position.y = 0.08;
    const walls = part(new THREE.BoxGeometry(2.72, 2.02, 1.82), 0x8f5d32, opts);
    walls.position.y = 1.42;
    // Horizontal notched timber log trim & corner posts
    for (const ty of [0.85, 1.45, 2.05]) {
      const logBand = part(new THREE.BoxGeometry(2.86, 0.12, 1.94), 0x613c20, { outline: 0.012, castShadow: false });
      logBand.position.y = ty;
      g.add(logBand);
    }
    // Steep pitched rustic autumn-shingle gable roof with timber ridge beam
    const roofL = part(new THREE.BoxGeometry(1.98, 0.18, 2.24), 0x8f302c, opts);
    roofL.position.set(-0.82, 2.86, 0);
    roofL.rotation.z = 0.46;
    const roofR = part(new THREE.BoxGeometry(1.98, 0.18, 2.24), 0x752624, opts);
    roofR.position.set(0.82, 2.86, 0);
    roofR.rotation.z = -0.46;
    const gableFill = part(new THREE.ConeGeometry(1.72, 1.05, 4), 0xdccfba, { outline: false, castShadow: false });
    gableFill.position.set(0, 2.82, 0);
    gableFill.rotation.y = Math.PI / 4;
    gableFill.scale.set(1.08, 0.92, 0.74);
    const ridgeBeam = part(new THREE.CylinderGeometry(0.08, 0.08, 2.34, 6), 0x523118, opts);
    ridgeBeam.rotation.x = Math.PI / 2;
    ridgeBeam.position.set(0, 3.36, 0);

    // Copper weather-vane finial atop the Ranger Post roof ridge
    const vanePole = part(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 6), 0xc97b42, { outline: 0.01, castShadow: false });
    vanePole.position.set(-0.45, 3.68, 0);
    const vaneBar = part(new THREE.BoxGeometry(0.68, 0.05, 0.05), 0xe5a928, { outline: false, castShadow: false });
    vaneBar.position.set(-0.45, 3.92, 0);
    const vaneTip = part(new THREE.ConeGeometry(0.09, 0.2, 4), 0xa83834, { outline: false, castShadow: false });
    vaneTip.position.set(-0.1, 3.92, 0);
    vaneTip.rotation.z = -Math.PI / 2;

    // Stacked river-stone fireplace chimney
    const chimney = part(new THREE.BoxGeometry(0.52, 1.85, 0.52), 0x5d5a6b, opts);
    chimney.position.set(1.02, 3.05, -0.35);
    const chimCap = part(new THREE.BoxGeometry(0.64, 0.14, 0.64), 0x3b384a, opts);
    chimCap.position.set(1.02, 3.98, -0.35);

    // Covered timber porch roof + deck posts + warm brass hanging storm lantern
    const porchDeck = part(new THREE.BoxGeometry(2.84, 0.16, 0.78), 0x613c20, opts);
    porchDeck.position.set(0, 0.44, 1.24);
    const porchRoof = part(new THREE.BoxGeometry(2.92, 0.14, 0.84), 0x752624, opts);
    porchRoof.position.set(0, 1.62, 1.24);
    porchRoof.rotation.x = 0.24;
    for (const px of [-1.24, 0.12, 1.24]) {
      const pPost = part(new THREE.CylinderGeometry(0.06, 0.075, 1.18, 6), 0x523118, opts);
      pPost.position.set(px, 1.04, 1.54);
      g.add(pPost);
    }
    const porchRail = part(new THREE.BoxGeometry(1.18, 0.07, 0.07), 0x6b4528, { outline: false, castShadow: false });
    porchRail.position.set(0.68, 0.86, 1.54);
    const lantern = part(new THREE.BoxGeometry(0.22, 0.3, 0.22), 0xffd25a, {
      outline: 0.012,
      emissive: 0xffa624,
      castShadow: false,
    });
    lantern.position.set(-0.56, 1.4, 1.48);

    // Glowing mullioned windows (upstairs lookout + downstairs office) and sturdy timber door
    const winMat = toon(0xffd46a, { emissive: 0xe69524 });
    for (const [wx, wy, ww, wh] of [
      [-0.76, 2.02, 0.56, 0.42],
      [0.76, 2.02, 0.56, 0.42],
      [0.0, 2.02, 0.58, 0.42],
      [0.72, 1.02, 0.76, 0.54],
    ] as const) {
      const wf = part(new THREE.BoxGeometry(ww + 0.14, wh + 0.12, 0.1), 0x354d62, opts);
      wf.position.set(wx, wy, 0.92);
      const wp = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.13), winMat);
      wp.position.set(wx, wy, 0.93);
      const mull = part(new THREE.BoxGeometry(0.04, wh, 0.15), 0x354d62, { outline: false, castShadow: false });
      mull.position.set(wx, wy, 0.94);
      g.add(wf, wp, mull);
    }
    const door = part(new THREE.BoxGeometry(0.66, 1.08, 0.1), 0x4f2f1a, opts);
    door.position.set(-0.62, 0.98, 0.92);
    const knob = part(new THREE.SphereGeometry(0.05, 6, 5), 0xe5a928, { outline: false, castShadow: false });
    knob.position.set(-0.42, 0.96, 0.99);

    // Painted wooden fascia board: "RANGER POST"
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 64;
      const cx = cv.getContext('2d');
      if (cx) {
        cx.fillStyle = '#3d2514';
        cx.fillRect(0, 0, 256, 64);
        cx.strokeStyle = '#e5a928';
        cx.lineWidth = 6;
        cx.strokeRect(4, 4, 248, 56);
        cx.fillStyle = '#ffd25a';
        cx.font = '900 28px Impact, "Arial Black", Lilita, sans-serif';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText((customSignTitle ?? 'RANGER POST').toUpperCase(), 128, 34, 224);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sMat = new THREE.MeshBasicMaterial({ map: tex });
      const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.44), sMat);
      signBoard.position.set(0, 2.52, 1.18);
      g.add(signBoard);
      onDispose(() => {
        tex.dispose();
        sMat.dispose();
        signBoard.geometry.dispose();
      });
    }
    g.add(
      stonePlinth,
      walls,
      roofL,
      roofR,
      gableFill,
      ridgeBeam,
      vanePole,
      vaneBar,
      vaneTip,
      chimney,
      chimCap,
      porchDeck,
      porchRoof,
      porchRail,
      lantern,
      door,
      knob,
    );

    // Side prop 1: Chopping stump with embedded axe, firewood stack & spare honey barrel!
    const yardProp = new THREE.Group();
    const stump = part(new THREE.CylinderGeometry(0.24, 0.3, 0.48, 8), 0x7c4e2e, opts);
    stump.position.set(-0.34, 0.24, 0.14);
    const stumpTop = part(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 8), 0xd9ba8c, { outline: false, castShadow: false });
    stumpTop.position.set(-0.34, 0.49, 0.14);
    const axeHandle = part(new THREE.BoxGeometry(0.06, 0.56, 0.05), 0xbf864b, opts);
    axeHandle.position.set(-0.24, 0.72, 0.14);
    axeHandle.rotation.z = -0.58;
    const axeHead = part(new THREE.BoxGeometry(0.22, 0.16, 0.07), 0x50667a, opts);
    axeHead.position.set(-0.36, 0.54, 0.14);
    axeHead.rotation.z = -0.35;
    // Weathered reserve honey barrel beside the chopping block
    const hBarrel = part(new THREE.CylinderGeometry(0.28, 0.28, 0.62, 10), 0xbf864b, opts);
    hBarrel.position.set(0.32, 0.32, -0.08);
    for (const hy of [0.16, 0.48]) {
      const hoop = part(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 10), 0x354d62, { outline: false, castShadow: false });
      hoop.position.set(0.32, hy, -0.08);
      yardProp.add(hoop);
    }
    for (let i = 0; i < 4; i++) {
      const log = part(new THREE.CylinderGeometry(0.09, 0.1, 0.66, 6), i % 2 ? 0x7c4e2e : 0x613c20, opts);
      log.rotation.z = Math.PI / 2;
      log.position.set(0.02, 0.1 + (i >= 3 ? 0.16 : 0), -0.34 + (i % 3) * 0.16);
      yardProp.add(log);
    }
    yardProp.add(stump, stumpTop, axeHandle, axeHead, hBarrel);
    yardProp.position.set(toX(packX - 8), packY, -1.85);
    decor.add(yardProp);

    // Side prop 2: Covered Timber Reserve Trail Map & Fire-Danger Notice Kiosk!
    if (typeof document !== 'undefined') {
      const kiosk = new THREE.Group();
      for (const kx of [-0.46, 0.46]) {
        const kp = part(new THREE.BoxGeometry(0.085, 1.32, 0.085), 0x5c3a22, opts);
        kp.position.set(kx, 0.66, 0);
        kiosk.add(kp);
      }
      const kRoof = part(new THREE.BoxGeometry(1.28, 0.14, 0.54), 0x8f302c, opts);
      kRoof.position.set(0, 1.38, 0);
      const mcv = document.createElement('canvas');
      mcv.width = 180;
      mcv.height = 112;
      const mg = mcv.getContext('2d');
      if (mg) {
        mg.fillStyle = '#f0e2c4';
        mg.fillRect(0, 0, 180, 112);
        mg.strokeStyle = '#4f2f1a';
        mg.lineWidth = 6;
        mg.strokeRect(3, 3, 174, 106);
        // Fire-danger semicircular gauge at top!
        const gaugeCols = ['#4d9e4d', '#e5c138', '#e07a24', '#b82e2a'];
        for (let gi = 0; gi < 4; gi++) {
          mg.beginPath();
          mg.strokeStyle = gaugeCols[gi];
          mg.lineWidth = 14;
          mg.arc(90, 62, 34, Math.PI + (gi * Math.PI) / 4, Math.PI + ((gi + 1) * Math.PI) / 4);
          mg.stroke();
        }
        // Needle pinned hard to EXTREME!
        mg.strokeStyle = '#1e1c28';
        mg.lineWidth = 4;
        mg.beginPath();
        mg.moveTo(90, 62);
        mg.lineTo(122, 54);
        mg.stroke();
        mg.fillStyle = '#8f2420';
        mg.font = 'bold 16px Trebuchet MS, Arial, sans-serif';
        mg.textAlign = 'center';
        mg.fillText('BEAR & FIRE RISK: MAX', 90, 94);
      }
      const mTex = new THREE.CanvasTexture(mcv);
      mTex.colorSpace = THREE.SRGBColorSpace;
      const mMat = new THREE.MeshBasicMaterial({ map: mTex });
      const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.58), mMat);
      boardMesh.position.set(0, 0.96, 0.06);
      kiosk.add(kRoof, boardMesh);
      kiosk.position.set(toX(packX + 415), packY, -2.25);
      decor.add(kiosk);
      disposeSubtreeGeos(onDispose, kiosk);
      onDispose(() => {
        mTex.dispose();
        mMat.dispose();
      });
    }
    disposeSubtreeGeos(onDispose, g, yardProp);
    return g;
  }

  if (style === 'lodge') {
    // Two-story Mt. Wipeout Ski-Resort Base Lodge with stone foundation, overhanging snow eaves, icicles,
    // glowing lobby windows, chimney, and a fascia sign (replaces the old single-box hut).
    const stonePlinth = part(new THREE.BoxGeometry(2.95, 0.72, 2.0), 0x4b5c72, opts);
    stonePlinth.position.y = 0.08;
    const walls = part(new THREE.BoxGeometry(2.75, 2.05, 1.82), 0x7a4e32, opts);
    walls.position.y = 1.42;
    const upperBeam = part(new THREE.BoxGeometry(2.86, 0.14, 1.92), 0x4d3020, opts);
    upperBeam.position.y = 1.38;
    const roof = part(new THREE.ConeGeometry(2.38, 1.32, 4), 0xa82e2e, opts);
    roof.position.y = 3.04;
    roof.scale.set(1.06, 1, 0.88);
    roof.rotation.y = Math.PI / 4;
    const snowCap = part(new THREE.ConeGeometry(2.44, 0.82, 4), 0xf4faff, {
      outline: 0.016,
      emissive: 0x1c2838,
      castShadow: false,
    });
    snowCap.position.y = 3.28;
    snowCap.scale.set(1.06, 1, 0.88);
    snowCap.rotation.y = Math.PI / 4;
    // Hanging eaves icicles along the front roofline (clear of roof slope).
    const icGeo = new THREE.ConeGeometry(0.05, 0.28, 4);
    for (let i = -3; i <= 3; i++) {
      const ic = part(icGeo, 0xccf4ff, { outline: false, castShadow: false });
      ic.position.set(i * 0.34, 2.28, 1.06);
      ic.rotation.z = Math.PI;
      ic.scale.set(1, 0.72 + ((i * 7 + 10) % 3) * 0.3, 1);
      g.add(ic);
    }
    icGeo.dispose();
    // Glowing arched lobby windows (upper + lower floor) and timber porch entry.
    const winMat = toon(0xffe07a, { emissive: 0xffb338 });
    for (const [wx, wy, ww, wh] of [
      [-0.78, 1.92, 0.54, 0.44],
      [0.78, 1.92, 0.54, 0.44],
      [0.0, 1.92, 0.62, 0.46],
      [0.76, 0.88, 0.74, 0.56],
    ] as const) {
      const wf = part(new THREE.BoxGeometry(ww + 0.14, wh + 0.12, 0.1), 0x42291c, opts);
      wf.position.set(wx, wy, 0.92);
      const wp = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.13), winMat);
      wp.position.set(wx, wy, 0.93);
      const mull = part(new THREE.BoxGeometry(0.04, wh, 0.15), 0x42291c, { outline: false, castShadow: false });
      mull.position.set(wx, wy, 0.94);
      g.add(wf, wp, mull);
    }
    const porchRoof = part(new THREE.BoxGeometry(1.12, 0.12, 0.58), 0x42291c, opts);
    porchRoof.position.set(-0.62, 1.32, 1.12);
    porchRoof.rotation.x = 0.22;
    const porchSnow = part(new THREE.BoxGeometry(1.14, 0.08, 0.58), 0xf4faff, { outline: false, castShadow: false });
    porchSnow.position.set(-0.62, 1.4, 1.12);
    porchSnow.rotation.x = 0.22;
    const door = part(new THREE.BoxGeometry(0.68, 1.06, 0.1), 0x52311c, opts);
    door.position.set(-0.62, 0.76, 0.92);
    const chimney = part(new THREE.BoxGeometry(0.46, 1.6, 0.46), 0x4b5c72, opts);
    chimney.position.set(0.95, 3.0, -0.35);
    const chimSnow = part(new THREE.BoxGeometry(0.54, 0.12, 0.54), 0xf4faff, { outline: false, castShadow: false });
    chimSnow.position.set(0.95, 3.82, -0.35);
    // Fascia sign board: "MT. WIPEOUT · BASE LODGE" (lazy CanvasTexture, safely skipped under headless fake DOM).
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 64;
      const cx = cv.getContext('2d');
      if (cx) {
        cx.fillStyle = '#243651';
        cx.fillRect(0, 0, 256, 64);
        cx.strokeStyle = '#ffd166';
        cx.lineWidth = 6;
        cx.strokeRect(4, 4, 248, 56);
        cx.fillStyle = '#fff6df';
        cx.font = 'italic 900 26px Nunito, Arial, sans-serif';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText((customSignTitle ?? 'BASE LODGE').toUpperCase(), 128, 34, 224);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sMat = new THREE.MeshBasicMaterial({ map: tex });
      const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.44), sMat);
      signBoard.position.set(0, 2.36, 1.18);
      g.add(signBoard);
      onDispose(() => {
        tex.dispose();
        sMat.dispose();
        signBoard.geometry.dispose();
      });
    }
    g.add(stonePlinth, walls, upperBeam, roof, snowCap, porchRoof, porchSnow, door, chimney, chimSnow);

    // Non-flickering wooden A-frame Ski & Snowboard Rack (skis offset in Z to prevent coplanar Z-fighting!).
    const skiRack = new THREE.Group();
    const drift = part(new THREE.IcosahedronGeometry(0.68, 1), 0xf2f9ff, { outline: 0.012, castShadow: false });
    drift.scale.set(1.45, 0.24, 0.72);
    drift.position.set(0, 0.05, 0);
    skiRack.add(drift);
    // Wooden rack posts & crossbar.
    for (const rx of [-0.52, 0.52]) {
      const post = part(new THREE.BoxGeometry(0.09, 1.05, 0.1), 0x5c3a22, opts);
      post.position.set(rx, 0.5, -0.14);
      skiRack.add(post);
    }
    const bar = part(new THREE.BoxGeometry(1.18, 0.08, 0.09), 0x6b4528, opts);
    bar.position.set(0, 0.94, -0.14);
    skiRack.add(bar);
    // Paired red & blue skis cleanly separated in Z (-0.045 vs +0.045) with curved tips & dark bindings.
    const skiDefs: readonly [number, number, number, number][] = [
      [-0.36, -0.05, -0.16, 0xe63946],
      [-0.22, 0.05, -0.08, 0xe63946],
      [0.02, -0.05, 0.12, 0x38c6e8],
      [0.16, 0.05, 0.2, 0x38c6e8],
    ];
    for (const [sx, sz, rz, col] of skiDefs) {
      const ski = part(new THREE.BoxGeometry(0.11, 1.48, 0.04), col, opts);
      ski.position.set(sx, 0.74, sz);
      ski.rotation.z = rz;
      const tip = part(new THREE.BoxGeometry(0.11, 0.22, 0.04), col, opts);
      tip.position.set(0, 0.78, 0.04);
      tip.rotation.x = 0.45;
      const bind = part(new THREE.BoxGeometry(0.12, 0.16, 0.065), 0x243651, { outline: false, castShadow: false });
      bind.position.set(0, -0.08, 0.02);
      ski.add(tip, bind);
      skiRack.add(ski);
    }
    // Propped teal snowboard leaning at right end of rack.
    const board = part(new THREE.BoxGeometry(0.28, 1.24, 0.045), 0x16cbb7, opts);
    board.position.set(0.42, 0.62, 0.12);
    board.rotation.set(-0.12, -0.18, -0.14);
    skiRack.add(board);
    // Trail-map kiosk beside the rack showing green / blue / black-diamond runs.
    if (typeof document !== 'undefined') {
      const kiosk = new THREE.Group();
      for (const kx of [-0.42, 0.42]) {
        const kp = part(new THREE.BoxGeometry(0.08, 1.25, 0.08), 0x5c3a22, opts);
        kp.position.set(kx, 0.62, 0);
        kiosk.add(kp);
      }
      const kRoof = part(new THREE.BoxGeometry(1.16, 0.12, 0.48), 0x8f2d2e, opts);
      kRoof.position.set(0, 1.32, 0);
      const kSnow = part(new THREE.BoxGeometry(1.18, 0.08, 0.5), 0xf4faff, { outline: false, castShadow: false });
      kSnow.position.set(0, 1.4, 0);
      const mcv = document.createElement('canvas');
      mcv.width = 160;
      mcv.height = 100;
      const mg = mcv.getContext('2d');
      if (mg) {
        mg.fillStyle = '#edf8ff';
        mg.fillRect(0, 0, 160, 100);
        mg.strokeStyle = '#243651';
        mg.lineWidth = 6;
        mg.strokeRect(3, 3, 154, 94);
        mg.lineWidth = 5;
        mg.strokeStyle = '#2ca05a';
        mg.beginPath(); mg.moveTo(22, 82); mg.quadraticCurveTo(58, 34, 134, 24); mg.stroke();
        mg.strokeStyle = '#168dba';
        mg.beginPath(); mg.moveTo(30, 82); mg.quadraticCurveTo(85, 62, 138, 32); mg.stroke();
        mg.strokeStyle = '#1b1d2b';
        mg.beginPath(); mg.moveTo(46, 82); mg.lineTo(140, 44); mg.stroke();
        mg.fillStyle = '#e63344';
        mg.beginPath(); mg.arc(136, 24, 6, 0, Math.PI * 2); mg.fill();
      }
      const mTex = new THREE.CanvasTexture(mcv);
      mTex.colorSpace = THREE.SRGBColorSpace;
      const mMat = new THREE.MeshBasicMaterial({ map: mTex });
      const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.54), mMat);
      boardMesh.position.set(0, 0.94, 0.06);
      kiosk.add(kRoof, kSnow, boardMesh);
      kiosk.position.set(toX(packX + 75), packY, -2.55);
      decor.add(kiosk);
      disposeSubtreeGeos(onDispose, kiosk);
      onDispose(() => {
        mTex.dispose();
        mMat.dispose();
      });
    }
    skiRack.position.set(toX(packX - 10), packY, -1.9);
    decor.add(skiRack);
    disposeSubtreeGeos(onDispose, g, skiRack);
    return g;
  }

  if (style === 'cabana') {
    // Volcanic Hot-Tub Spa Resort Cabana: raised bamboo-railed deck, sculpted layered palm-thatch roof,
    // surfboard/towel rack, and a steaming miniature volcanic stone hot-spring foot-bath!
    const cabanaGeos: THREE.BufferGeometry[] = [];
    const track = <G extends THREE.BufferGeometry>(geo: G): G => {
      cabanaGeos.push(geo);
      return geo;
    };
    const postGeo = track(new THREE.CylinderGeometry(0.085, 0.1, 2.22, 7));
    const ringGeo = track(new THREE.TorusGeometry(0.105, 0.025, 5, 10));
    for (const [px, pz] of [
      [-1.08, -0.78],
      [1.08, -0.78],
      [-1.08, 0.78],
      [1.08, 0.78],
    ] as const) {
      const bamboo = part(postGeo, 0xd4b26a, opts);
      bamboo.position.set(px, 1.12, pz);
      g.add(bamboo);
      for (const ry of [0.65, 1.32, 1.92]) {
        const ring = part(ringGeo, 0x6f4c24, { outline: false, castShadow: false });
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, ry, pz);
        g.add(ring);
      }
    }
    const deck = part(track(new THREE.BoxGeometry(2.42, 0.24, 1.82)), 0x8f6236, opts);
    deck.position.y = 0.34;
    const step = part(track(new THREE.BoxGeometry(1.05, 0.14, 0.42)), 0xa87544, opts);
    step.position.set(0.15, 0.12, 0.98);
    // Rear & side bamboo spa railings + hanging turquoise spa towel
    const railBack = part(track(new THREE.BoxGeometry(2.24, 0.08, 0.08)), 0xead59a, { outline: 0.01, castShadow: false });
    railBack.position.set(0, 0.92, -0.78);
    const towel = part(track(new THREE.BoxGeometry(0.46, 0.44, 0.12)), 0x38d8c8, { outline: 0.01, castShadow: false });
    towel.position.set(-0.55, 0.76, -0.72);
    // Layered pitched tropical thatch pavilion roof + palm-leaf ridge crest + coral finial
    const roofEave = part(track(new THREE.ConeGeometry(2.12, 0.78, 7)), 0xd8a84a, opts);
    roofEave.position.y = 2.26;
    const roofMid = part(track(new THREE.ConeGeometry(1.68, 0.66, 7)), 0xc99638, opts);
    roofMid.position.y = 2.58;
    const roofCrown = part(track(new THREE.ConeGeometry(1.08, 0.56, 7)), 0x349c4c, opts);
    roofCrown.position.y = 2.94;
    const valance = part(track(new THREE.CylinderGeometry(1.52, 1.62, 0.16, 7)), 0x38d8c8, { outline: 0.012, castShadow: false });
    valance.position.y = 1.94;
    const finial = part(track(new THREE.SphereGeometry(0.16, 7, 6)), 0xf05d4e, { outline: 0.01, castShadow: false });
    finial.position.y = 3.26;
    // Leaning colorful tropical surfboard beside the cabana deck
    const board = part(track(new THREE.BoxGeometry(0.38, 1.48, 0.08)), 0xf05d4e, opts);
    board.position.set(-1.38, 0.76, 0.22);
    board.rotation.set(0.08, 0.25, -0.2);
    const stripe = part(track(new THREE.BoxGeometry(0.12, 1.44, 0.09)), 0xfff3c4, { outline: false, castShadow: false });
    stripe.position.set(-1.38, 0.76, 0.22);
    stripe.rotation.set(0.08, 0.25, -0.2);
    g.add(deck, step, railBack, towel, roofEave, roofMid, roofCrown, valance, finial, board, stripe);

    // Side prop: steaming stone hot-spring foot-bath tub + volcanic research crate!
    const tub = new THREE.Group();
    const tubRim = part(track(new THREE.CylinderGeometry(0.68, 0.76, 0.42, 9)), 0x4b424d, opts);
    tubRim.position.y = 0.21;
    const tubWater = part(track(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 9)), 0x52ecd8, {
      outline: false,
      emissive: 0x168074,
      castShadow: false,
    });
    tubWater.position.y = 0.41;
    const steamGeo = track(new THREE.SphereGeometry(0.14, 7, 5));
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(steamGeo, toon(0xdffcf8, { transparent: true, opacity: 0.52 - s * 0.1 }));
      puff.position.set((s - 1) * 0.16, 0.64 + s * 0.24, (s % 2) * 0.1);
      puff.scale.set(1.1 + s * 0.2, 0.75, 1.1);
      tub.add(puff);
    }
    tub.position.set(toX(packX), packY, -2.02);
    const crate = part(track(new THREE.BoxGeometry(0.62, 0.46, 0.52)), 0x7c5534, opts);
    crate.position.set(toX(packX + 42), packY + 0.23, -1.85);
    crate.rotation.y = 0.34;
    decor.add(tub, crate);
    onDispose(() => {
      for (const geo of cabanaGeos) geo.dispose();
    });
    return g;
  }

  if (style === 'celestial') {
    // Golden marble Sky Campus Reception Gazebo with velvet carpet & gilded dome roof!
    for (const [px, pz] of [
      [-1.08, -0.74],
      [1.08, -0.74],
      [-1.08, 0.74],
      [1.08, 0.74],
    ] as const) {
      const col = part(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 8), 0xfaf7ef, opts);
      col.position.set(px, 1.1, pz);
      const cap = part(new THREE.BoxGeometry(0.28, 0.14, 0.28), 0xf2c952, opts);
      cap.position.set(px, 2.22, pz);
      g.add(col, cap);
    }
    const dome = part(new THREE.SphereGeometry(1.45, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xf4cc56, opts);
    dome.position.y = 2.24;
    const finial = part(new THREE.OctahedronGeometry(0.24, 0), 0xfff5b8, { outline: 0.012, emissive: 0xc28e18 });
    finial.position.y = 3.82;
    const carpet = part(new THREE.BoxGeometry(2.1, 0.06, 1.5), 0xc82b3f, { outline: 0.012, castShadow: false });
    carpet.position.y = 0.05;
    g.add(dome, finial, carpet);

    const desk = part(new THREE.BoxGeometry(0.86, 0.68, 0.56), 0xf2ece0, opts);
    desk.position.set(toX(packX), packY + 0.34, -1.9);
    decor.add(desk);
    disposeSubtreeGeos(onDispose, g, desk);
    return g;
  }

  // 'oasis': Saffron & crimson striped Oasis Sun-Canopy Pavilion + terracotta amphorae & woven rug!
  for (const [px, pz] of [
    [-1.1, -0.78],
    [1.1, -0.78],
    [-1.1, 0.78],
    [1.1, 0.78],
  ] as const) {
    const pole = part(new THREE.CylinderGeometry(0.06, 0.075, 2.1, 6), 0xa86b3a, opts);
    pole.position.set(px, 1.05, pz);
    const finial = part(new THREE.SphereGeometry(0.11, 7, 5), 0xf4c44e, { outline: 0.012, emissive: 0x422a06 });
    finial.position.set(px, 2.15, pz);
    g.add(pole, finial);
  }
  const canopy = part(new THREE.ConeGeometry(1.9, 0.85, 4), 0xe6a63c, opts);
  canopy.position.y = 2.28;
  canopy.rotation.y = Math.PI / 4;
  const trimBand = part(new THREE.BoxGeometry(2.38, 0.26, 1.72), 0xc44336, opts);
  trimBand.position.y = 1.88;
  const rug = part(new THREE.BoxGeometry(2.05, 0.06, 1.45), 0xa8383b, { outline: 0.012, castShadow: false });
  rug.position.y = 0.05;
  g.add(canopy, trimBand, rug);

  // Side prop: twin terracotta desert amphorae jars.
  const jars = new THREE.Group();
  for (const [jx, jz, sc] of [
    [-0.18, 0, 1.0],
    [0.24, 0.16, 0.78],
  ] as const) {
    const jar = part(new THREE.CylinderGeometry(0.14 * sc, 0.22 * sc, 0.62 * sc, 8), 0xc87442, opts);
    jar.position.set(jx, 0.31 * sc, jz);
    jars.add(jar);
  }
  jars.position.set(toX(packX), packY, -1.9);
  decor.add(jars);
  disposeSubtreeGeos(onDispose, g, jars);
  return g;
}

/** Build a theme-matched camp hearth/brazier whose flickering flame mesh is named `'flame'`. */
function buildThemedCampHearth(style: BaseCampStyle, onDispose: OnDispose): THREE.Object3D {
  if (style === 'meadow') return makeCampfire();
  const g = new THREE.Group();
  const opts = { outline: 0.018, castShadow: true };
  if (style === 'ranger') {
    // Stone-ring camp firepit with iron tripod & hanging cast-iron ranger kettle!
    const baseFire = makeCampfire();
    g.add(baseFire);
    const extras = new THREE.Group();
    for (const [tx, tz, rz] of [
      [-0.42, 0.08, -0.32],
      [0.42, 0.08, 0.32],
      [0, -0.38, 0],
    ] as const) {
      const leg = part(new THREE.CylinderGeometry(0.028, 0.032, 1.38, 5), 0x354d62, { outline: 0.01, castShadow: false });
      leg.position.set(tx * 0.6, 0.66, tz * 0.6);
      leg.rotation.z = rz;
      if (tz < -0.2) leg.rotation.x = 0.28;
      extras.add(leg);
    }
    const pot = part(new THREE.SphereGeometry(0.24, 8, 6), 0x262a36, opts);
    pot.scale.set(1, 0.82, 1);
    pot.position.set(0, 0.68, 0);
    extras.add(pot);
    g.add(extras);
    disposeSubtreeGeos(onDispose, extras);
    return g;
  }
  if (style === 'lodge') {
    // Cast-iron alpine warming stove barrel with glowing grate & tall flame.
    const stove = part(new THREE.CylinderGeometry(0.32, 0.36, 0.65, 8), 0x364252, opts);
    stove.position.y = 0.32;
    const coals = part(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8), 0xff621a, {
      outline: false,
      emissive: 0xff4500,
    });
    coals.position.y = 0.65;
    g.add(stove, coals);
  } else if (style === 'cabana') {
    // Carved basalt tiki fire-brazier pedestal.
    const ped = part(new THREE.CylinderGeometry(0.36, 0.28, 0.72, 6), 0x3b333d, opts);
    ped.position.y = 0.36;
    const bowl = part(new THREE.CylinderGeometry(0.42, 0.28, 0.22, 6), 0x4f444e, opts);
    bowl.position.y = 0.74;
    g.add(ped, bowl);
  } else {
    // Golden bronze desert fire-bowl on tripod legs.
    const bowl = part(new THREE.CylinderGeometry(0.42, 0.22, 0.28, 10), 0xc98b32, opts);
    bowl.position.y = 0.56;
    const stand = part(new THREE.CylinderGeometry(0.14, 0.34, 0.48, 6), 0x8f5d24, opts);
    stand.position.y = 0.24;
    g.add(stand, bowl);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.58, 7),
    toon(0xffa82b, { emissive: 0xff6600 }),
  );
  flame.name = 'flame';
  flame.position.y = style === 'cabana' ? 1.05 : 0.92;
  g.add(flame);
  disposeSubtreeGeos(onDispose, g);
  return g;
}

/** Base camp sign/tent/pack/fire, the summit flag, and the handcrafted vignettes along the trail. */
export function buildLandmarks(
  sim: Sim,
  group: THREE.Group,
  decor: THREE.Group,
  biomes: BiomeMap,
  onDispose: OnDispose,
): LandmarksResult {
  // The sun itself is drawn by SunView (it keeps its place on screen rather than in the world).
  const { start, summitX } = sim.level;
  const profile = resolveTheme(sim.level.visualTheme, sim.level.themeOverrides);
  const cfg = profile.baseCamp;
  const customSign = sim.level.baseCampSign;
  const camp = customSign || cfg.style === 'none' ? undefined : buildTrailhead(cfg.style, onDispose);
  if (customSign) {
    const sign = makeSign(customSign.title, {
      subtitle: customSign.subtitle,
      snowy: cfg.snowySign,
      theme: sim.level.visualTheme ?? 'sunny',
    });
    const signX = cfg.style === 'meadow' ? start.x - 122 : start.x - 140;
    sign.position.set(toX(signX), toY(sim.terrain.heightAt(signX)), -1.2);
    group.add(sign);
    if (typeof sign.userData.dispose === 'function') onDispose(sign.userData.dispose as () => void);
  }

  const tentX = cfg.style === 'meadow' ? start.x - 195 : start.x - 235;
  const tentY = toY(sim.terrain.heightAt(tentX)) - 0.04;
  const garden = sim.level.id === 'tutorial' && sim.mode === 'casual';
  const fireX = start.x - (garden ? 218 : 85);
  const fireY = toY(sim.terrain.heightAt(fireX)) - 0.02;
  const packX = cfg.style === 'meadow' ? start.x - 155 : start.x - 185;
  const packY = toY(sim.terrain.heightAt(packX)) - 0.02;

  let tent: THREE.Object3D;
  let campGlow: ReturnType<typeof makeGlowMesh> | null = null;
  const staticFlames: THREE.Object3D[] = [];
  if (cfg.style === 'none') {
    // Minimal Base Camp: custom trailhead sign only, no campaign shelter or hearth.
    tent = new THREE.Group();
    tent.name = 'campTent';
  } else {
    tent = camp?.root ?? buildThemedBaseCampShelter(cfg.style, decor, packX, packY, fireX, fireY, onDispose, customSign?.title);
    tent.name = 'campTent';
    if (camp) tent.position.set(toX(start.x) - (garden ? 1.8 : 0), toY(sim.terrain.heightAt(start.x)) - 0.04, 0);
    else {
      tent.position.set(toX(tentX), tentY, -2.5);
      tent.rotation.y = cfg.style === 'meadow' ? 0.38 : 0.14;
    }
    group.add(tent);

    if (!camp || cfg.style === 'meadow') {
      const campfire = buildThemedCampHearth(cfg.style, onDispose);
      campfire.position.set(toX(fireX), fireY, -2.1);
      group.add(campfire);
      const glow = makeGlowMesh(1.45, cfg.glowColor, 0.34);
      glow.name = 'campGlow';
      glow.visible = glowsEnabled();
      glow.position.set(toX(fireX), fireY + 0.52, -2.02);
      group.add(glow);
      campGlow = glow;
      onDispose(() => glow.material.dispose());
      const campFlame = campfire.getObjectByName('flame');
      if (campFlame) staticFlames.push(campFlame);
    }
  }
  // Custom maps keep the author's configurable shelter and gate.
  // Sunny Foothills wooden trailhead entry arch + festive pennant bunting framing Gary's start.
  if (customSign && cfg.style === 'meadow') {
    const archX = start.x + 16;
    const archY = toY(sim.terrain.heightAt(archX)) - 0.04;
    const archZ = -2.25;
    const meadowArchGeos: THREE.BufferGeometry[] = [];
    const track = <G extends THREE.BufferGeometry>(geo: G): G => {
      meadowArchGeos.push(geo);
      return geo;
    };
    const postGeo = track(new THREE.CylinderGeometry(0.095, 0.12, 3.08, 8));
    const stoneGeo = track(new THREE.DodecahedronGeometry(0.28, 0));
    const braceGeo = track(new THREE.BoxGeometry(0.11, 0.78, 0.11));
    for (const side of [-1, 1] as const) {
      const px = toX(archX + side * 82);
      const p = part(postGeo, 0x7d512d, { outline: 0.016, castShadow: true });
      p.position.set(px, archY + 1.5, archZ);
      const foot = part(stoneGeo, 0x7c7974, { outline: 0.014, castShadow: false });
      foot.position.set(px, archY + 0.12, archZ);
      foot.scale.set(1.25, 0.68, 1.05);
      const brace = part(braceGeo, 0x623d20, { outline: false, castShadow: false });
      brace.position.set(px - side * 0.26, archY + 2.5, archZ);
      brace.rotation.z = side * 0.76;
      decor.add(p, foot, brace);
    }
    const lintel = part(track(new THREE.BoxGeometry(4.65, 0.42, 0.22)), 0x5c381c, {
      outline: 0.016,
      castShadow: true,
    });
    lintel.position.set(toX(archX), archY + 2.84, archZ);
    const roofL = part(track(new THREE.BoxGeometry(2.5, 0.11, 0.52)), 0x3b7a47, {
      outline: 0.012,
      castShadow: false,
    });
    roofL.position.set(toX(archX) - 1.18, archY + 3.12, archZ);
    roofL.rotation.z = 0.09;
    const roofR = part(track(new THREE.BoxGeometry(2.5, 0.11, 0.52)), 0x2f683a, {
      outline: 0.012,
      castShadow: false,
    });
    roofR.position.set(toX(archX) + 1.18, archY + 3.12, archZ);
    roofR.rotation.z = -0.09;
    // Hanging warm brass trailhead lantern under the right brace
    const hook = part(track(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 5)), 0x3a3735, {
      outline: false,
      castShadow: false,
    });
    hook.position.set(toX(archX + 54), archY + 2.54, archZ + 0.05);
    const lanternCap = part(track(new THREE.ConeGeometry(0.14, 0.1, 6)), 0x3a3735, {
      outline: 0.01,
      castShadow: false,
    });
    lanternCap.position.set(toX(archX + 54), archY + 2.41, archZ + 0.05);
    const lanternGlass = part(track(new THREE.CylinderGeometry(0.095, 0.08, 0.22, 6)), 0xffe078, {
      outline: 0.01,
      emissive: 0xffa624,
      castShadow: false,
    });
    lanternGlass.position.set(toX(archX + 54), archY + 2.26, archZ + 0.05);
    decor.add(lintel, roofL, roofR, hook, lanternCap, lanternGlass);

    if (typeof document !== 'undefined') {
      const acv = document.createElement('canvas');
      acv.width = 512;
      acv.height = 64;
      const ag = acv.getContext('2d');
      if (ag) {
        ag.fillStyle = '#5c381c';
        ag.fillRect(0, 0, 512, 64);
        ag.strokeStyle = '#ffd166';
        ag.lineWidth = 6;
        ag.strokeRect(4, 4, 504, 56);
        ag.fillStyle = '#fff5dc';
        ag.font = '32px Lilita, "Trebuchet MS", sans-serif';
        ag.textAlign = 'center';
        ag.textBaseline = 'middle';
        ag.fillText(customSign.title.toUpperCase(), 256, 34, 464);
      }
      const aTex = new THREE.CanvasTexture(acv);
      aTex.colorSpace = THREE.SRGBColorSpace;
      const aMat = new THREE.MeshBasicMaterial({ map: aTex });
      const banner = new THREE.Mesh(track(new THREE.PlaneGeometry(4.42, 0.34)), aMat);
      banner.position.set(toX(archX), archY + 2.84, archZ + 0.12);
      decor.add(banner);
      onDispose(() => {
        aTex.dispose();
        aMat.dispose();
      });
    }

    // Cheerful pennant bunting strung from the camp tent peak to the left trailhead post
    const buntCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(toX(tentX) + 0.55, tentY + 1.52, -2.35),
      new THREE.Vector3(toX((tentX + archX - 82) * 0.5), Math.min(tentY, archY) + 1.38, -2.3),
      new THREE.Vector3(toX(archX - 82), archY + 2.66, archZ),
    );
    const ropeGeo = track(new THREE.TubeGeometry(buntCurve, 14, 0.016, 4));
    decor.add(new THREE.Mesh(ropeGeo, toon(0x523924)));
    const flagGeo = track(new THREE.ConeGeometry(0.12, 0.24, 3));
    const flagColors = [0xe84a3c, 0xffd166, 0x3eb489, 0x4ca3e8, 0xf27d32] as const;
    for (let i = 1; i <= 7; i++) {
      const f = part(flagGeo, flagColors[i % flagColors.length], { outline: 0.008, castShadow: false });
      const pt = buntCurve.getPoint(i / 8);
      f.position.set(pt.x, pt.y - 0.11, pt.z);
      f.rotation.z = Math.PI;
      decor.add(f);
    }
    onDispose(() => {
      for (const geo of meadowArchGeos) geo.dispose();
    });
  } else if (customSign && cfg.style === 'lodge') {
    const archX = start.x + 18;
    const archY = toY(sim.terrain.heightAt(archX)) - 0.04;
    const archZ = -2.25;
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.0, 7);
    const postL = part(postGeo, 0x21324e, { outline: 0.015, castShadow: true });
    postL.position.set(toX(archX - 85), archY + 1.48, archZ);
    const postR = part(postGeo, 0x21324e, { outline: 0.015, castShadow: true });
    postR.position.set(toX(archX + 85), archY + 1.48, archZ);
    const beam = part(new THREE.BoxGeometry(4.65, 0.82, 0.16), 0xb83232, { outline: 0.014, castShadow: false });
    beam.position.set(toX(archX), archY + 2.86, archZ);
    const beamSnow = part(new THREE.BoxGeometry(4.72, 0.1, 0.2), 0xf4faff, { outline: false, castShadow: false });
    beamSnow.position.set(toX(archX), archY + 3.31, archZ);
    decor.add(postL, postR, beam, beamSnow);
    if (typeof document !== 'undefined') {
      const acv = document.createElement('canvas');
      acv.width = 512;
      acv.height = 96;
      const ag = acv.getContext('2d');
      if (ag) {
        ag.fillStyle = '#c22b38';
        ag.fillRect(0, 0, 512, 96);
        ag.strokeStyle = '#ffd166';
        ag.lineWidth = 6;
        ag.strokeRect(4, 4, 504, 88);
        ag.fillStyle = '#fff6df';
        ag.font = 'italic 900 52px Nunito, Arial, sans-serif';
        ag.textAlign = 'center';
        ag.textBaseline = 'middle';
        ag.fillText(customSign.title.toUpperCase(), 256, 52, 351);
        for (const x of [12, 446]) {
          for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
            ag.fillStyle = (i + j) % 2 ? '#fff6df' : '#1c2947';
            ag.fillRect(x + i * 18, 12 + j * 18, 18, 18);
          }
        }
      }
      const aTex = new THREE.CanvasTexture(acv);
      aTex.colorSpace = THREE.SRGBColorSpace;
      const aMat = new THREE.MeshBasicMaterial({ map: aTex });
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.55, 0.79), aMat);
      banner.position.set(toX(archX), archY + 2.86, archZ + 0.09);
      decor.add(banner);
      onDispose(() => {
        aTex.dispose();
        aMat.dispose();
        banner.geometry.dispose();
      });
    }
    // Warm patio fairy-light strand draping from lodge eave to launch post.
    const lightCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(toX(tentX) + 1.1, tentY + 2.32, -1.75),
      new THREE.Vector3(toX((tentX + archX - 85) * 0.5), Math.min(tentY, archY) + 1.85, -2.0),
      new THREE.Vector3(toX(archX - 85), archY + 2.75, archZ),
    );
    const strandGeo = new THREE.TubeGeometry(lightCurve, 12, 0.018, 4);
    const strand = new THREE.Mesh(strandGeo, toon(0x243651));
    decor.add(strand);
    const bulbGeo = new THREE.SphereGeometry(0.065, 6, 5);
    const bulbMat = toon(0xffe07a, { emissive: 0xffb338 });
    for (let i = 1; i <= 6; i++) {
      const b = new THREE.Mesh(bulbGeo, bulbMat);
      b.position.copy(lightCurve.getPoint(i / 7));
      b.position.y -= 0.05;
      decor.add(b);
    }
    onDispose(() => {
      postGeo.dispose();
      strandGeo.dispose();
      bulbGeo.dispose();
    });
    disposeSubtreeGeos(onDispose, beam, beamSnow);
  } else if (customSign && cfg.style === 'ranger') {
    // National-Park Carved-Log Entry Arch ("MT. BLUNDER · RESERVE") + hanging autumn lanterns & flagpole!
    const archX = start.x + 22;
    const archY = toY(sim.terrain.heightAt(archX)) - 0.04;
    const archZ = -2.25;
    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.18, 8);
    const footGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const braceGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);
    for (const side of [-1, 1] as const) {
      const px = toX(archX + side * 88);
      const p = part(postGeo, 0x6b4528, { outline: 0.016, castShadow: true });
      p.position.set(px, archY + 1.56, archZ);
      const foot = part(footGeo, 0x5d5a6b, { outline: 0.014, castShadow: false });
      foot.position.set(px, archY + 0.14, archZ);
      foot.scale.set(1.2, 0.72, 1.1);
      const brace = part(braceGeo, 0x523118, { outline: false, castShadow: false });
      brace.position.set(px - side * 0.28, archY + 2.58, archZ);
      brace.rotation.z = side * 0.78;
      decor.add(p, foot, brace);
    }
    const lintel = part(new THREE.BoxGeometry(4.95, 0.44, 0.24), 0x4f2f1a, { outline: 0.016, castShadow: true });
    lintel.position.set(toX(archX), archY + 2.94, archZ);
    const capL = part(new THREE.BoxGeometry(2.65, 0.12, 0.56), 0x8f302c, { outline: 0.012, castShadow: false });
    capL.position.set(toX(archX) - 1.24, archY + 3.24, archZ);
    capL.rotation.z = 0.09;
    const capR = part(new THREE.BoxGeometry(2.65, 0.12, 0.56), 0x752624, { outline: 0.012, castShadow: false });
    capR.position.set(toX(archX) + 1.24, archY + 3.24, archZ);
    capR.rotation.z = -0.09;
    decor.add(lintel, capL, capR);
    if (typeof document !== 'undefined') {
      const acv = document.createElement('canvas');
      acv.width = 512;
      acv.height = 64;
      const ag = acv.getContext('2d');
      if (ag) {
        ag.fillStyle = '#3d2514';
        ag.fillRect(0, 0, 512, 64);
        ag.strokeStyle = '#e5a928';
        ag.lineWidth = 6;
        ag.strokeRect(4, 4, 504, 56);
        ag.fillStyle = '#ffd25a';
        ag.font = '900 34px Impact, "Arial Black", Lilita, sans-serif';
        ag.textAlign = 'center';
        ag.textBaseline = 'middle';
        ag.fillText(customSign.title.toUpperCase(), 256, 34, 464);
      }
      const aTex = new THREE.CanvasTexture(acv);
      aTex.colorSpace = THREE.SRGBColorSpace;
      const aMat = new THREE.MeshBasicMaterial({ map: aTex });
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(5.06, 1.42), aMat);
      banner.position.set(toX(archX), archY + 3.36, archZ + 0.34);
      decor.add(banner);
      onDispose(() => {
        aTex.dispose();
        aMat.dispose();
        banner.geometry.dispose();
      });
    }
    // Warm string lanterns draping from Ranger Post eave to the carved-log Reserve Arch!
    const lightCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(toX(tentX) + 1.25, tentY + 2.45, -1.7),
      new THREE.Vector3(toX((tentX + archX - 88) * 0.5), Math.min(tentY, archY) + 1.92, -2.0),
      new THREE.Vector3(toX(archX - 88), archY + 2.84, archZ),
    );
    const strandGeo = new THREE.TubeGeometry(lightCurve, 12, 0.018, 4);
    const strand = new THREE.Mesh(strandGeo, toon(0x2d2620));
    decor.add(strand);
    const bulbGeo = new THREE.SphereGeometry(0.072, 6, 5);
    const bulbMat = toon(0xffd46a, { emissive: 0xffa624 });
    for (let i = 1; i <= 6; i++) {
      const b = new THREE.Mesh(bulbGeo, bulbMat);
      b.position.copy(lightCurve.getPoint(i / 7));
      b.position.y -= 0.06;
      decor.add(b);
    }
    // Reserve Ranger Flagpole behind the cabin
    const fPoleGeo = new THREE.CylinderGeometry(0.04, 0.055, 3.8, 6);
    const fPole = part(fPoleGeo, 0xdccfba, { outline: 0.012, castShadow: false });
    fPole.position.set(toX(tentX - 75), tentY + 1.88, -3.1);
    const fBanner = part(new THREE.BoxGeometry(0.86, 0.44, 0.04), 0xa83834, { outline: 0.01, castShadow: false });
    fBanner.position.set(toX(tentX - 75) + 0.44, tentY + 3.44, -3.1);
    const fStripe = part(new THREE.BoxGeometry(0.86, 0.12, 0.05), 0xe5a928, { outline: false, castShadow: false });
    fStripe.position.set(toX(tentX - 75) + 0.44, tentY + 3.44, -3.1);
    decor.add(fPole, fBanner, fStripe);
    onDispose(() => {
      postGeo.dispose();
      footGeo.dispose();
      braceGeo.dispose();
      strandGeo.dispose();
      bulbGeo.dispose();
      fPoleGeo.dispose();
    });
    disposeSubtreeGeos(onDispose, lintel, capL, capR, fBanner, fStripe);
  } else if (customSign && cfg.style === 'cabana') {
    // Resort reception with tropical bunting and hanging lanterns.
    const archX = start.x + 18;
    const archY = toY(sim.terrain.heightAt(archX)) - 0.04;
    const archZ = -2.25;
    const sizzleArchGeos: THREE.BufferGeometry[] = [];
    const track = <G extends THREE.BufferGeometry>(geo: G): G => {
      sizzleArchGeos.push(geo);
      return geo;
    };
    const postGeo = track(new THREE.CylinderGeometry(0.11, 0.135, 3.16, 8));
    const ringGeo = track(new THREE.TorusGeometry(0.14, 0.032, 5, 10));
    const footGeo = track(new THREE.DodecahedronGeometry(0.36, 0));
    const braceGeo = track(new THREE.CylinderGeometry(0.06, 0.065, 0.88, 6));
    for (const side of [-1, 1] as const) {
      const px = toX(archX + side * 88);
      const p = part(postGeo, 0xd9be84, { outline: 0.016, castShadow: true });
      p.position.set(px, archY + 1.56, archZ);
      const foot = part(footGeo, 0x3b333d, { outline: 0.015, emissive: 0x260d05, castShadow: false });
      foot.position.set(px, archY + 0.16, archZ);
      foot.scale.set(1.25, 0.72, 1.1);
      const brace = part(braceGeo, 0x8f6b36, { outline: false, castShadow: false });
      brace.position.set(px - side * 0.28, archY + 2.58, archZ);
      brace.rotation.z = side * 0.78;
      decor.add(p, foot, brace);
      for (const ry of [0.85, 1.75, 2.45]) {
        const ring = part(ringGeo, 0x6b4a24, { outline: false, castShadow: false });
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, archY + ry, archZ);
        decor.add(ring);
      }
    }
    const lintel = part(track(new THREE.BoxGeometry(4.95, 0.44, 0.24)), 0x6b4726, { outline: 0.016, castShadow: true });
    lintel.position.set(toX(archX), archY + 2.94, archZ);
    const thatchL = part(track(new THREE.BoxGeometry(2.7, 0.14, 0.62)), 0xd8a84a, { outline: 0.013, castShadow: false });
    thatchL.position.set(toX(archX) - 1.24, archY + 3.24, archZ);
    thatchL.rotation.z = 0.1;
    const thatchR = part(track(new THREE.BoxGeometry(2.7, 0.14, 0.62)), 0xc49438, { outline: 0.013, castShadow: false });
    thatchR.position.set(toX(archX) + 1.24, archY + 3.24, archZ);
    thatchR.rotation.z = -0.1;
    const crownFrond = part(track(new THREE.BoxGeometry(3.2, 0.12, 0.34)), 0x34a85a, { outline: 0.01, castShadow: false });
    crownFrond.position.set(toX(archX), archY + 3.4, archZ);
    decor.add(lintel, thatchL, thatchR, crownFrond);

    // Twin warm brass hanging lanterns under the arch braces
    const lHookGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 5));
    const lCapGeo = track(new THREE.ConeGeometry(0.14, 0.1, 6));
    const lGlassGeo = track(new THREE.CylinderGeometry(0.095, 0.08, 0.22, 6));
    for (const side of [-1, 1] as const) {
      const lx = toX(archX + side * 56);
      const hook = part(lHookGeo, 0x3a3238, { outline: false, castShadow: false });
      hook.position.set(lx, archY + 2.62, archZ + 0.06);
      const cap = part(lCapGeo, 0x3a3238, { outline: 0.01, castShadow: false });
      cap.position.set(lx, archY + 2.49, archZ + 0.06);
      const glass = part(lGlassGeo, 0xffe078, { outline: 0.01, emissive: 0xffa624, castShadow: false });
      glass.position.set(lx, archY + 2.34, archZ + 0.06);
      decor.add(hook, cap, glass);
    }

    if (typeof document !== 'undefined') {
      const acv = document.createElement('canvas');
      acv.width = 512;
      acv.height = 160;
      const ag = acv.getContext('2d');
      if (ag) {
        ag.fillStyle = '#3b251c';
        ag.fillRect(0, 0, 512, 160);
        ag.strokeStyle = '#ffd372';
        ag.lineWidth = 8;
        ag.strokeRect(6, 6, 500, 148);
        ag.textAlign = 'center';
        ag.textBaseline = 'middle';
        ag.fillStyle = '#fff5dc';
        ag.font = '50px Lilita, "Trebuchet MS", sans-serif';
        ag.fillText(customSign.title.toUpperCase(), 256, customSign.subtitle ? 60 : 80, 456);
        if (customSign.subtitle) {
          ag.fillStyle = '#ffd576';
          ag.font = '900 28px Nunito, "Trebuchet MS", sans-serif';
          ag.fillText(customSign.subtitle.toUpperCase(), 256, 114, 444);
        }
      }
      const aTex = new THREE.CanvasTexture(acv);
      aTex.colorSpace = THREE.SRGBColorSpace;
      const aMat = new THREE.MeshBasicMaterial({ map: aTex });
      const banner = new THREE.Mesh(track(new THREE.PlaneGeometry(5.06, 1.42)), aMat);
      banner.position.set(toX(archX), archY + 3.36, archZ + 0.34);
      decor.add(banner);
      onDispose(() => {
        aTex.dispose();
        aMat.dispose();
      });
    }

    // Tropical turquoise/coral/gold pennant bunting draping from the Resort Cabana to the Spa Arch
    const buntCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(toX(tentX) + 1.05, tentY + 2.15, -1.85),
      new THREE.Vector3(toX((tentX + archX - 88) * 0.5), Math.min(tentY, archY) + 1.72, -2.05),
      new THREE.Vector3(toX(archX - 88), archY + 2.8, archZ),
    );
    const strandGeo = track(new THREE.TubeGeometry(buntCurve, 12, 0.018, 4));
    decor.add(new THREE.Mesh(strandGeo, toon(0x5a3e22)));
    const flagGeo = track(new THREE.ConeGeometry(0.13, 0.26, 3));
    const flagColors = [0x38d8c8, 0xf05d4e, 0xffd166, 0x34b868] as const;
    for (let i = 1; i <= 7; i++) {
      const f = part(flagGeo, flagColors[i % flagColors.length], { outline: 0.008, castShadow: false });
      const pt = buntCurve.getPoint(i / 8);
      f.position.set(pt.x, pt.y - 0.12, pt.z);
      f.rotation.z = Math.PI;
      decor.add(f);
    }
    onDispose(() => {
      for (const geo of sizzleArchGeos) geo.dispose();
    });
  }

  // Planted a step before the finish and well back in its own lane, sunk cleanly on sloped crowns.
  const flagX = summitX - SUMMIT_FLAG_BACK_PX;
  const { group: summitFlag, flag } = makeSummitFlag();
  summitFlag.name = 'summitFlag';
  summitFlag.position.set(toX(flagX), slopeSinkY(sim, flagX, 0.22, 0.05), SUMMIT_FLAG_Z);
  summitFlag.rotation.y = Math.PI;
  group.add(summitFlag);
  if (profile.id === 'sunny') {
    // Festive alpine prayer-flag bunting framing the final crest up to the practice sun.
    const buntingZ = SUMMIT_FLAG_Z - 0.15;
    const xA = summitX - 235;
    const xB = summitX - 95;
    const yA = slopeSinkY(sim, xA, 0.18, 0.04);
    const yB = slopeSinkY(sim, xB, 0.18, 0.04);
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.85, 6);
    const poleA = part(poleGeo, 0x7b5635, { outline: 0.012, castShadow: false });
    poleA.position.set(toX(xA), yA + 0.88, buntingZ);
    const poleB = part(poleGeo, 0x7b5635, { outline: 0.012, castShadow: false });
    poleB.position.set(toX(xB), yB + 0.88, buntingZ);
    decor.add(poleA, poleB);
    const pennantColors = [0xe85d4a, 0xf2c94c, 0x4aa3df, 0x6fcf97, 0xf2994a, 0xbb6bd9];
    const pennantGeo = new THREE.ConeGeometry(0.14, 0.3, 3);
    const pA = new THREE.Vector3(toX(xA), yA + 1.72, buntingZ);
    const pB = new THREE.Vector3(toX(xB), yB + 1.72, buntingZ);
    const mid = pA.clone().lerp(pB, 0.5);
    mid.y -= 0.34;
    const cordCurve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
    const cordGeo = new THREE.TubeGeometry(cordCurve, 14, 0.016, 4);
    const cord = new THREE.Mesh(cordGeo, toon(0xd8c39e));
    decor.add(cord);
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      const pt = cordCurve.getPoint(t);
      const pennant = part(pennantGeo, pennantColors[(i - 1) % pennantColors.length], { outline: 0.01, castShadow: false });
      pennant.position.set(pt.x, pt.y - 0.14, buntingZ);
      pennant.rotation.z = Math.PI + (t - 0.5) * 0.25;
      decor.add(pennant);
    }
    onDispose(() => {
      poleGeo.dispose();
      pennantGeo.dispose();
      cordGeo.dispose();
    });
  } else if (profile.summitSpectacle === 'lightning') {
    // Storm-lashed autumn warning pennants framing WindZones and the final summit break.
    const pennantZ = SUMMIT_FLAG_Z - 0.15;
    const poleGeo = new THREE.CylinderGeometry(0.036, 0.052, 1.85, 6);
    const flagGeo = new THREE.ConeGeometry(0.24, 0.62, 3);
    const pennantColors = [0xd94b2b, 0xf2a52e, 0xc73636, 0xf0c14b];
    const windAnchors: { x: number; dir: 1 | -1 }[] = [];
    for (const wz of sim.level.windZones ?? []) {
      const d: 1 | -1 = wz.dir ?? -1;
      windAnchors.push({ x: wz.x1 + 35, dir: d }, { x: wz.x2 - 35, dir: d });
    }
    windAnchors.push({ x: summitX - 180, dir: 1 }, { x: summitX - 75, dir: 1 });
    windAnchors.forEach(({ x, dir }, idx) => {
      const y = slopeSinkY(sim, x, 0.18, 0.04);
      const pole = part(poleGeo, 0x5c3c24, { outline: 0.016, castShadow: true });
      pole.position.set(toX(x), y + 0.88, pennantZ);
      pole.rotation.z = -dir * 0.12;
      decor.add(pole);
      const flag = part(flagGeo, pennantColors[idx % pennantColors.length], { outline: 0.014, castShadow: false });
      flag.position.set(toX(x) + dir * 0.34, y + 1.56, pennantZ);
      flag.rotation.z = -dir * (Math.PI * 0.5 - 0.16);
      decor.add(flag);
    });
    onDispose(() => {
      poleGeo.dispose();
      flagGeo.dispose();
    });
  }
  const vignettes = buildVignettes(sim, group, decor, biomes);
  onDispose(() => vignettes.dispose());

  // Marmot spectators watch the climb from behind the lane, plus 2 Summit Party marmots that pop up on win!
  const marmots: MarmotActor[] = [];
  const levelMarmots = sim.level.marmots ?? [];
  const rawSummitPartyDefs: { x: number; facing: 1 | -1; z: number; beanie: boolean; summitParty: true }[] = [
    { x: summitX - 185, facing: 1, z: -2.35, beanie: true, summitParty: true },
    { x: summitX - 55, facing: -1, z: -2.15, beanie: false, summitParty: true },
  ];
  const summitPartyDefs = sim.level.sunny
    ? rawSummitPartyDefs.map((p) => {
        const collides = levelMarmots.some((m) => Math.abs(m.x - p.x) < 75);
        return collides ? { ...p, x: summitX + 55, z: -2.2 } : p;
      })
    : rawSummitPartyDefs;
  const marmotDefs: readonly {
    x: number;
    y?: number;
    facing?: 1 | -1;
    z?: number;
    beanie?: boolean;
    gag?: MarmotGag;
    summitParty?: boolean;
  }[] = [...levelMarmots, ...summitPartyDefs];
  const scorecardGeos: THREE.BufferGeometry[] = [];
  let scorecardAtlas: ReturnType<typeof makeScorecardAtlas> | null = null;
  if (marmotDefs.length > 0) {
    scorecardAtlas = makeScorecardAtlas();
    onDispose(scorecardAtlas.dispose);
    for (let i = 0; i < SCORECARD_LABELS.length; i++) {
      const geo = scorecardGeo(i);
      scorecardGeos.push(geo);
      onDispose(() => geo.dispose());
    }
  }
  const shapes = marmotDefs.length > 0 ? makeMarmotShapes() : undefined;
  if (shapes) onDispose(shapes.dispose);
  const batches: MarmotBatches | undefined = marmotDefs.length > 24
    ? { material: toonVertexColors(), geometries: new Map() }
    : undefined;
  if (batches) {
    onDispose(() => {
      for (const geometry of batches.geometries.values()) geometry.dispose();
      batches.geometries.clear();
      batches.material.dispose();
    });
  }
  for (const cameo of marmotDefs) {
    const rig = makeMarmot({ beanie: cameo.beanie, gag: cameo.gag, batches, stage: true }, shapes);
    const facing = cameo.facing ?? 1;
    rig.root.scale.setScalar(cameo.gag ? 1.29 : 0.95);
    const groundY = cameo.y !== undefined ? toY(cameo.y) : toY(topSurfaceY(sim, cameo.x));
    rig.root.position.set(toX(cameo.x), groundY, cameo.z ?? -2.1);
    if (cameo.gag && cameo.y === undefined) {
      // Sample the trail grade across the set so the uphill props stay above the terrain shell.
      const grade = THREE.MathUtils.clamp((topSurfaceY(sim, cameo.x - 40) - topSurfaceY(sim, cameo.x + 40)) / 80, -0.32, 0.46);
      for (const child of rig.root.children) child.position.y += child.position.x * grade;
    }
    rig.root.name = cameo.gag ?? 'marmot';
    if (cameo.summitParty) {
      rig.root.name = 'summitPartyMarmot';
      rig.root.visible = false;
    }
    let paddle: THREE.Mesh | undefined;
    if (scorecardAtlas && scorecardGeos.length > 0) {
      paddle = new THREE.Mesh(scorecardGeos[0], scorecardAtlas.material);
      paddle.name = 'scorecard';
      paddle.position.set(0.06, 0.98, 0.12);
      paddle.scale.setScalar(0.92);
      paddle.castShadow = false;
      paddle.receiveShadow = false;
      paddle.visible = false;
      rig.root.add(paddle);
    }
    group.add(rig.root);
    marmots.push(makeMarmotPerformance(rig, cameo.x, facing, cameo.gag, Boolean(cameo.beanie), cameo.summitParty, paddle));
  }
  return { flag, flagX, tent, tentX, updateCamp: camp?.update, campGlow, vignettes, staticFlames, marmots, scorecardGeos };
}
