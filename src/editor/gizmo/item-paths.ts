import { BEEHIVE, BLOWHOLE, GEYSER, MUSHROOM, STORM, TREE, UPDRAFT } from '../../sim/config';
import {
  CUSTOM_ITEM_BOUNDS,
  sampleSurfaceY,
  type CustomItem,
} from '../../sim/custom-level';
import type { Pt } from '../../sim/level';
import type { ScreenPt } from '../gizmo-handles';
import { getLavaVentTriggerBounds } from '../item-geometry';
import { CREAM, GOLD, LINK_PINK, fmt, truncateText } from './types';

export function buildItemPaths(
  item: CustomItem,
  surface: readonly Pt[],
  color: string,
  project: (wx: number, wy: number) => ScreenPt | null,
): { shapeD: string; fillOpacity: number; accentD: string; accentDash?: string; accentStroke?: string } {
  const gy = sampleSurfaceY(surface, item.x);

  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand': {
      const hw = item.width * 0.5;
      const x1 = item.x - hw;
      const x2 = item.x + hw;
      const y1 = sampleSurfaceY(surface, x1);
      const y2 = sampleSurfaceY(surface, x2);
      // Align chasm topY with sim compiler average; liquid pits use rim max.
      const topY = item.kind === 'chasm' ? (y1 + y2) * 0.5 : Math.max(y1, y2);
      const botY = Math.max(y1, y2) + item.depth;
      const tl = project(x1, topY);
      const tr = project(x2, topY);
      const br = project(x2, botY);
      const bl = project(x1, botY);
      if (!tl || !tr || !br || !bl) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} L ${fmt(bl.x)} ${fmt(bl.y)} Z`;
      let accentD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)}`;
      if (item.kind === 'chasm') {
        const teeth = 5;
        const step = (br.x - bl.x) / teeth;
        let spikes = `M ${fmt(bl.x)} ${fmt(bl.y)}`;
        for (let i = 0; i < teeth; i++) {
          const mx = bl.x + step * (i + 0.5);
          const ex = bl.x + step * (i + 1);
          spikes += ` L ${fmt(mx)} ${fmt(bl.y - 8)} L ${fmt(ex)} ${fmt(bl.y)}`;
        }
        accentD += ' ' + spikes;
      }
      return { shapeD, fillOpacity: 0.28, accentD, accentDash: '5 3', accentStroke: CREAM };
    }

    case 'bear':
    case 'goat':
    case 'dustDevil':
    case 'hallMonitor': {
      const fallback =
        item.kind === 'bear'
          ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault
          : item.kind === 'goat'
            ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault
            : item.kind === 'dustDevil'
              ? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault
              : CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault;
      const hw = item.patrolHalfWidth ?? fallback;
      const yOff =
        item.kind === 'hallMonitor'
          ? (item.yOffset ?? CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.default)
          : item.kind === 'bear' || item.kind === 'goat'
            ? (item.yOffset ?? 0)
            : 0;
      const pL = project(item.x - hw, sampleSurfaceY(surface, item.x - hw) + yOff);
      const pM = project(item.x, gy + yOff);
      const pR = project(item.x + hw, sampleSurfaceY(surface, item.x + hw) + yOff);
      if (!pL || !pM || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(pL.x)} ${fmt(pL.y - 7)} L ${fmt(pL.x)} ${fmt(pL.y + 4)} M ${fmt(pL.x)} ${fmt(pL.y)} L ${fmt(pM.x)} ${fmt(pM.y)} L ${fmt(pR.x)} ${fmt(pR.y)} M ${fmt(pR.x)} ${fmt(pR.y - 7)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`;
      let accentD = '';
      if (item.kind !== 'dustDevil') {
        const facing = item.facing ?? -1;
        const pCenter = project(item.x, gy + yOff - 26);
        const pFace = project(item.x + facing * 34, gy + yOff - 26);
        if (pCenter && pFace) {
          const dir = pFace.x >= pCenter.x ? 1 : -1;
          accentD = `M ${fmt(pCenter.x)} ${fmt(pCenter.y)} L ${fmt(pFace.x)} ${fmt(pFace.y)} M ${fmt(pFace.x - dir * 6)} ${fmt(pFace.y - 5)} L ${fmt(pFace.x)} ${fmt(pFace.y)} L ${fmt(pFace.x - dir * 6)} ${fmt(pFace.y + 5)}`;
        }
      }
      return { shapeD, fillOpacity: 0, accentD, accentStroke: CREAM };
    }

    case 'beehive': {
      const h = item.height ?? BEEHIVE.hangHeight;
      const ground = project(item.x, gy);
      const hive = project(item.x, gy - h);
      if (!ground || !hive) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const accentD = `M ${fmt(ground.x)} ${fmt(ground.y)} L ${fmt(hive.x)} ${fmt(hive.y)} M ${fmt(hive.x - 14)} ${fmt(hive.y - 14)} L ${fmt(hive.x + 14)} ${fmt(hive.y - 14)}`;
      return { shapeD: '', fillOpacity: 0, accentD, accentDash: '4 4', accentStroke: GOLD };
    }

    case 'chomper': {
      const facing = item.facing ?? -1;
      const baseGy = gy + (item.yOffset ?? 0);
      const base = project(item.x, baseGy);
      const head = project(item.x, baseGy - 26);
      const tip = project(item.x + facing * 34, baseGy - 26);
      if (!base || !head || !tip) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const dir = tip.x >= head.x ? 1 : -1;
      const shapeD = `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(head.x)} ${fmt(head.y)}`;
      const accentD = `M ${fmt(head.x)} ${fmt(head.y)} L ${fmt(tip.x)} ${fmt(tip.y)} M ${fmt(tip.x - dir * 6)} ${fmt(tip.y - 5)} L ${fmt(tip.x)} ${fmt(tip.y)} L ${fmt(tip.x - dir * 6)} ${fmt(tip.y + 5)}`;
      return { shapeD, fillOpacity: 0, accentD, accentStroke: CREAM };
    }

    case 'boulderZone':
    case 'snowballZone': {
      const hw = (item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default) * 0.5;
      const spawnX = item.x + (item.spawnOffsetX ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetX.default);
      const spawnY = sampleSurfaceY(surface, spawnX) + (item.spawnOffsetY ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetY.default);
      const pL = project(item.x - hw, sampleSurfaceY(surface, item.x - hw));
      const pM = project(item.x, gy);
      const pR = project(item.x + hw, sampleSurfaceY(surface, item.x + hw));
      const pSpawn = project(spawnX, spawnY);
      if (!pL || !pM || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(pL.x)} ${fmt(pL.y - 10)} L ${fmt(pL.x)} ${fmt(pL.y + 4)} M ${fmt(pL.x)} ${fmt(pL.y)} L ${fmt(pM.x)} ${fmt(pM.y)} L ${fmt(pR.x)} ${fmt(pR.y)} M ${fmt(pR.x)} ${fmt(pR.y - 10)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`;
      let accentD = '';
      if (pSpawn) {
        const r = 9;
        accentD =
          `M ${fmt(pM.x)} ${fmt(pM.y - 22)} L ${fmt(pSpawn.x)} ${fmt(pSpawn.y)} ` +
          `M ${fmt(pSpawn.x - r)} ${fmt(pSpawn.y)} A ${r} ${r} 0 1 0 ${fmt(pSpawn.x + r)} ${fmt(pSpawn.y)} A ${r} ${r} 0 1 0 ${fmt(pSpawn.x - r)} ${fmt(pSpawn.y)} ` +
          `M ${fmt(pSpawn.x - 4)} ${fmt(pSpawn.y)} L ${fmt(pSpawn.x + 4)} ${fmt(pSpawn.y)} M ${fmt(pSpawn.x)} ${fmt(pSpawn.y - 4)} L ${fmt(pSpawn.x)} ${fmt(pSpawn.y + 4)}`;
      }
      return { shapeD, fillOpacity: 0, accentD, accentDash: '6 4', accentStroke: CREAM };
    }

    case 'fallingTree': {
      const h = item.height ?? TREE.height;
      const leanDir = item.leanDir ?? 1;
      const base = project(item.x, gy);
      const top = project(item.x + leanDir * h * 0.14, gy - h);
      const land = project(item.x + leanDir * h, sampleSurfaceY(surface, item.x + leanDir * h));
      if (!base || !top || !land) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(top.x)} ${fmt(top.y)}`;
      const ctrlX = (top.x + land.x) * 0.5 + leanDir * 16;
      const ctrlY = Math.min(top.y, land.y) - 10;
      const accentD = `M ${fmt(top.x)} ${fmt(top.y)} Q ${fmt(ctrlX)} ${fmt(ctrlY)} ${fmt(land.x)} ${fmt(land.y)} M ${fmt(land.x - 5)} ${fmt(land.y - 5)} L ${fmt(land.x + 5)} ${fmt(land.y + 5)} M ${fmt(land.x + 5)} ${fmt(land.y - 5)} L ${fmt(land.x - 5)} ${fmt(land.y + 5)}`;
      return { shapeD, fillOpacity: 0, accentD, accentDash: '5 4', accentStroke: '#d9f99d' };
    }

    case 'geyser': {
      const rad = ((item.angleDeg ?? 0) * Math.PI) / 180;
      const h = GEYSER.jetHeight;
      const baseGy = gy + (item.yOffset ?? 0);
      const baseL = project(item.x - 22, baseGy);
      const baseR = project(item.x + 22, baseGy);
      const tipX = item.x + Math.sin(rad) * h;
      const tipY = baseGy - Math.cos(rad) * h;
      const topL = project(tipX - 38, tipY);
      const topR = project(tipX + 38, tipY);
      const midBase = project(item.x, baseGy);
      const midTop = project(tipX, tipY);
      if (!baseL || !baseR || !topL || !topR) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(baseL.x)} ${fmt(baseL.y)} L ${fmt(topL.x)} ${fmt(topL.y)} L ${fmt(topR.x)} ${fmt(topR.y)} L ${fmt(baseR.x)} ${fmt(baseR.y)} Z`;
      const accentD = midBase && midTop ? `M ${fmt(midBase.x)} ${fmt(midBase.y)} L ${fmt(midTop.x)} ${fmt(midTop.y)}` : '';
      return { shapeD, fillOpacity: 0.22, accentD, accentDash: '6 4', accentStroke: CREAM };
    }

    case 'blowhole': {
      const h = item.height ?? BLOWHOLE.height;
      const bl = project(item.x - 30, gy);
      const br = project(item.x + 30, gy);
      const tl = project(item.x - 48, gy - h);
      const tr = project(item.x + 48, gy - h);
      if (!bl || !br || !tl || !tr) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} Z`;
      const cx = (bl.x + br.x) * 0.5;
      const accentD = `M ${fmt(cx)} ${fmt(bl.y)} L ${fmt(cx)} ${fmt(tl.y)}`;
      return { shapeD, fillOpacity: 0.24, accentD, accentDash: '6 4', accentStroke: '#fed7aa' };
    }

    case 'lavaVent': {
      const trig = getLavaVentTriggerBounds(item);
      const targetX = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
      const targetY = sampleSurfaceY(surface, targetX);
      const pL = project(trig.fromX, sampleSurfaceY(surface, trig.fromX));
      const pM = project(item.x, gy);
      const pR = project(trig.toX, sampleSurfaceY(surface, trig.toX));
      const pT = project(targetX, targetY);
      const pPeak = project((item.x + targetX) * 0.5, Math.min(gy, targetY) - 180);
      if (!pL || !pM || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(pL.x)} ${fmt(pL.y - 8)} L ${fmt(pL.x)} ${fmt(pL.y + 4)} M ${fmt(pL.x)} ${fmt(pL.y)} L ${fmt(pR.x)} ${fmt(pR.y)} M ${fmt(pR.x)} ${fmt(pR.y - 8)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`;
      let accentD = '';
      if (pT && pPeak) {
        accentD =
          `M ${fmt(pM.x)} ${fmt(pM.y - 10)} Q ${fmt(pPeak.x)} ${fmt(pPeak.y)} ${fmt(pT.x)} ${fmt(pT.y)} ` +
          `M ${fmt(pT.x - 6)} ${fmt(pT.y - 6)} L ${fmt(pT.x + 6)} ${fmt(pT.y + 6)} M ${fmt(pT.x + 6)} ${fmt(pT.y - 6)} L ${fmt(pT.x - 6)} ${fmt(pT.y + 6)}`;
      }
      return { shapeD, fillOpacity: 0, accentD, accentDash: '6 4', accentStroke: '#fca5a5' };
    }

    case 'crumbleBridge':
    case 'platform':
    case 'cornice': {
      const hw = item.width * 0.5;
      const py = gy + (item.kind === 'platform' ? item.yOffset : (item.yOffset ?? 0));
      const thick = item.kind === 'platform' && item.solid ? 20 : 12;
      const tl = project(item.x - hw, py);
      const tr = project(item.x + hw, py);
      const br = project(item.x + hw, py + thick);
      const bl = project(item.x - hw, py + thick);
      const ground = project(item.x, gy);
      if (!tl || !tr || !br || !bl) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} L ${fmt(bl.x)} ${fmt(bl.y)} Z`;
      const cx = (tl.x + tr.x) * 0.5;
      const accentD = ground && Math.abs(ground.y - bl.y) > 8 ? `M ${fmt(cx)} ${fmt(bl.y)} L ${fmt(ground.x)} ${fmt(ground.y)}` : '';
      return { shapeD, fillOpacity: 0.42, accentD, accentDash: '3 4', accentStroke: CREAM };
    }

    case 'movingPlatform': {
      // Align center-Y with Matter body centered at (x, yA).
      const hw = item.width * 0.5;
      const yA = gy + item.yOffset;
      const xB = item.x + item.dx;
      const yB = yA + item.dy;
      const aTL = project(item.x - hw, yA - 8);
      const aTR = project(item.x + hw, yA - 8);
      const aBR = project(item.x + hw, yA + 8);
      const aBL = project(item.x - hw, yA + 8);
      const aC = project(item.x, yA);
      const bTL = project(xB - hw, yB - 8);
      const bTR = project(xB + hw, yB - 8);
      const bBR = project(xB + hw, yB + 8);
      const bBL = project(xB - hw, yB + 8);
      const bC = project(xB, yB);
      if (!aTL || !aTR || !aBR || !aBL) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(aTL.x)} ${fmt(aTL.y)} L ${fmt(aTR.x)} ${fmt(aTR.y)} L ${fmt(aBR.x)} ${fmt(aBR.y)} L ${fmt(aBL.x)} ${fmt(aBL.y)} Z`;
      let accentD = '';
      if (aC && bC && bTL && bTR && bBR && bBL) {
        accentD =
          `M ${fmt(aC.x)} ${fmt(aC.y)} L ${fmt(bC.x)} ${fmt(bC.y)} ` +
          `M ${fmt(bTL.x)} ${fmt(bTL.y)} L ${fmt(bTR.x)} ${fmt(bTR.y)} L ${fmt(bBR.x)} ${fmt(bBR.y)} L ${fmt(bBL.x)} ${fmt(bBL.y)} Z`;
      }
      return { shapeD, fillOpacity: 0.44, accentD, accentDash: '5 4', accentStroke: '#c7d2fe' };
    }

    case 'rotatingSlab': {
      const hl = item.length * 0.5;
      const py = gy + item.yOffset;
      const l = project(item.x - hl, py);
      const r = project(item.x + hl, py);
      const c = project(item.x, py);
      if (!l || !r || !c) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const halfH = 7;
      const shapeD = `M ${fmt(l.x)} ${fmt(l.y - halfH)} L ${fmt(r.x)} ${fmt(r.y - halfH)} L ${fmt(r.x)} ${fmt(r.y + halfH)} L ${fmt(l.x)} ${fmt(l.y + halfH)} Z`;
      const arcR = Math.max(18, Math.abs(r.x - c.x) * 0.65);
      const accentD = `M ${fmt(c.x - arcR)} ${fmt(c.y)} A ${arcR} ${arcR} 0 0 1 ${fmt(c.x + arcR)} ${fmt(c.y)}`;
      return { shapeD, fillOpacity: 0.4, accentD, accentDash: '4 4', accentStroke: '#e9d5ff' };
    }

    case 'updraft': {
      const hw = (item.width ?? UPDRAFT.width) * 0.5;
      const h = item.height ?? UPDRAFT.height;
      const bl = project(item.x - hw, gy);
      const br = project(item.x + hw, gy);
      const tl = project(item.x - hw, gy - h);
      const tr = project(item.x + hw, gy - h);
      if (!bl || !br || !tl || !tr) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} Z`;
      const cx = (bl.x + br.x) * 0.5;
      const m1 = bl.y + (tl.y - bl.y) * 0.35;
      const m2 = bl.y + (tl.y - bl.y) * 0.7;
      const accentD =
        `M ${fmt(cx - 8)} ${fmt(m1 + 5)} L ${fmt(cx)} ${fmt(m1 - 3)} L ${fmt(cx + 8)} ${fmt(m1 + 5)} ` +
        `M ${fmt(cx - 8)} ${fmt(m2 + 5)} L ${fmt(cx)} ${fmt(m2 - 3)} L ${fmt(cx + 8)} ${fmt(m2 + 5)}`;
      return { shapeD, fillOpacity: 0.2, accentD, accentStroke: '#99f6e4' };
    }

    case 'mushroom': {
      const rad = item.radius ?? MUSHROOM.radius;
      const baseGy = gy + (item.yOffset ?? 0);
      const left = project(item.x - rad, baseGy - 14);
      const right = project(item.x + rad, baseGy - 14);
      const base = project(item.x, baseGy);
      const top = project(item.x, baseGy - rad - 16);
      if (!left || !right || !base || !top) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const rx = Math.max(10, Math.abs(right.x - left.x) * 0.5);
      const shapeD = `M ${fmt(left.x)} ${fmt(left.y)} A ${fmt(rx)} ${fmt(rx * 0.7)} 0 0 1 ${fmt(right.x)} ${fmt(right.y)} Z`;
      const accentD = `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(base.x)} ${fmt(left.y)} M ${fmt(top.x - 6)} ${fmt(top.y + 6)} L ${fmt(top.x)} ${fmt(top.y)} L ${fmt(top.x + 6)} ${fmt(top.y + 6)}`;
      return { shapeD, fillOpacity: 0.38, accentD, accentStroke: CREAM };
    }

    case 'storm': {
      const ground = project(item.x, gy);
      const cloud = project(item.x, gy - STORM.cloudHeight);
      if (!ground || !cloud) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const rX = 34;
      const rY = 16;
      const shapeD = `M ${fmt(cloud.x - rX)} ${fmt(cloud.y)} A ${rX} ${rY} 0 1 0 ${fmt(cloud.x + rX)} ${fmt(cloud.y)} A ${rX} ${rY} 0 1 0 ${fmt(cloud.x - rX)} ${fmt(cloud.y)}`;
      const midY = (cloud.y + ground.y) * 0.5;
      const accentD = `M ${fmt(cloud.x)} ${fmt(cloud.y + rY)} L ${fmt(cloud.x - 7)} ${fmt(midY)} L ${fmt(cloud.x + 5)} ${fmt(midY)} L ${fmt(ground.x)} ${fmt(ground.y)}`;
      return { shapeD, fillOpacity: 0.3, accentD, accentDash: '5 4', accentStroke: '#fde047' };
    }

    case 'iceZone':
    case 'windZone':
    case 'powderZone':
    case 'screeZone': {
      const hw = item.width * 0.5;
      const steps = 6;
      let pathD = '';
      for (let i = 0; i <= steps; i++) {
        const wx = item.x - hw + (item.width * i) / steps;
        const sp = project(wx, sampleSurfaceY(surface, wx) - 4);
        if (!sp) continue;
        pathD += (pathD ? ' L ' : 'M ') + `${fmt(sp.x)} ${fmt(sp.y)}`;
      }
      let accentD = '';
      if (item.kind === 'windZone') {
        const dir = item.dir ?? -1;
        const c = project(item.x, gy - 54);
        if (c) {
          accentD =
            `M ${fmt(c.x - 24 * dir)} ${fmt(c.y)} L ${fmt(c.x + 24 * dir)} ${fmt(c.y)} ` +
            `M ${fmt(c.x + 17 * dir)} ${fmt(c.y - 6)} L ${fmt(c.x + 24 * dir)} ${fmt(c.y)} L ${fmt(c.x + 17 * dir)} ${fmt(c.y + 6)}`;
        }
      }
      return { shapeD: pathD, fillOpacity: 0, accentD, accentStroke: color };
    }

    case 'sunPendulum': {
      const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.default);
      const arm = item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default;
      const maxA = item.maxAngle ?? CUSTOM_ITEM_BOUNDS.sunPendulumMaxAngle.default;
      const piv = project(item.x, py);
      const leftBob = project(item.x - Math.sin(maxA) * arm, py + Math.cos(maxA) * arm);
      const rightBob = project(item.x + Math.sin(maxA) * arm, py + Math.cos(maxA) * arm);
      if (!piv || !leftBob || !rightBob) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(piv.x)} ${fmt(piv.y)} L ${fmt(leftBob.x)} ${fmt(leftBob.y)} M ${fmt(piv.x)} ${fmt(piv.y)} L ${fmt(rightBob.x)} ${fmt(rightBob.y)}`;
      const accentD = `M ${fmt(leftBob.x)} ${fmt(leftBob.y)} Q ${fmt(piv.x)} ${fmt(Math.max(leftBob.y, rightBob.y) + 34)} ${fmt(rightBob.x)} ${fmt(rightBob.y)}`;
      return { shapeD, fillOpacity: 0, accentD, accentDash: '5 4', accentStroke: GOLD };
    }

    case 'solarPrism': {
      const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.solarPrismYOffset.default);
      const range = item.range ?? CUSTOM_ITEM_BOUNDS.solarPrismRange.default;
      const a1 = item.minAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.minDefault;
      const a2 = item.maxAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.maxDefault;
      const piv = project(item.x, py);
      const p1 = project(item.x + Math.cos(a1) * range, py + Math.sin(a1) * range);
      const p2 = project(item.x + Math.cos(a2) * range, py + Math.sin(a2) * range);
      if (!piv || !p1 || !p2) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(piv.x)} ${fmt(piv.y)} L ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)} Z`;
      return { shapeD, fillOpacity: 0.16, accentD: `M ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)}`, accentDash: '5 4', accentStroke: '#fde047' };
    }

    case 'avalanche': {
      const trigX = item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default);
      const runX = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default);
      const pS = project(item.x, gy - 26);
      const pT = project(trigX, sampleSurfaceY(surface, trigX));
      const pR = project(runX, sampleSurfaceY(surface, runX));
      if (!pS || !pT || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(pS.x)} ${fmt(pS.y)} L ${fmt(pR.x)} ${fmt(pR.y - 20)}`;
      const accentD = `M ${fmt(pT.x)} ${fmt(pT.y)} L ${fmt(pT.x)} ${fmt(pT.y - 42)}`;
      return { shapeD, fillOpacity: 0, accentD, accentDash: '6 4', accentStroke: '#bae6fd' };
    }

    case 'snowballPatch': {
      const runX = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default);
      const pS = project(item.x, gy - 4);
      const pR = project(runX, sampleSurfaceY(surface, runX) - 4);
      if (!pS || !pR) return { shapeD: '', fillOpacity: 0, accentD: '' };
      return { shapeD: `M ${fmt(pS.x)} ${fmt(pS.y)} L ${fmt(pR.x)} ${fmt(pR.y)}`, fillOpacity: 0, accentD: `M ${fmt(pR.x)} ${fmt(pR.y - 16)} L ${fmt(pR.x)} ${fmt(pR.y + 4)}`, accentStroke: color };
    }

    case 'starlightDome': {
      const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default);
      const r = item.radius ?? CUSTOM_ITEM_BOUNDS.starlightDomeRadius.default;
      const c = project(item.x, py);
      const edge = project(item.x + r, py);
      if (!c || !edge) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const rpx = Math.max(12, Math.abs(edge.x - c.x));
      const shapeD = `M ${fmt(c.x - rpx)} ${fmt(c.y)} A ${rpx} ${rpx} 0 1 0 ${fmt(c.x + rpx)} ${fmt(c.y)} A ${rpx} ${rpx} 0 1 0 ${fmt(c.x - rpx)} ${fmt(c.y)}`;
      return { shapeD, fillOpacity: 0.16, accentD: '', accentStroke: '#c7d2fe' };
    }

    case 'sunFlare': {
      const hw = item.halfWidth ?? CUSTOM_ITEM_BOUNDS.sunFlareHalfWidth.default;
      const h = item.height ?? CUSTOM_ITEM_BOUNDS.sunFlareHeight.default;
      const bl = project(item.x - hw, gy);
      const br = project(item.x + hw, gy);
      const tl = project(item.x - hw, gy - h);
      const tr = project(item.x + hw, gy - h);
      if (!bl || !br || !tl || !tr) return { shapeD: '', fillOpacity: 0, accentD: '' };
      return { shapeD: `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} Z`, fillOpacity: 0.2, accentD: '', accentStroke: '#fed7aa' };
    }

    case 'rubberStamp': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.rubberStampWidth.default) * 0.5;
      const py = gy - (item.hoverHeight ?? CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.default);
      const tl = project(item.x - hw, py - 14);
      const tr = project(item.x + hw, py - 14);
      const bl = project(item.x - hw, gy);
      const br = project(item.x + hw, gy);
      if (!tl || !tr || !bl || !br) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(tr.x)} ${fmt(tl.y + 18)} L ${fmt(tl.x)} ${fmt(tl.y + 18)} Z`;
      const accentD = `M ${fmt(bl.x)} ${fmt(bl.y)} L ${fmt(tl.x)} ${fmt(tl.y + 18)} M ${fmt(br.x)} ${fmt(br.y)} L ${fmt(tr.x)} ${fmt(tr.y + 18)}`;
      return { shapeD, fillOpacity: 0.35, accentD, accentDash: '4 4', accentStroke: '#fda4af' };
    }

    case 'soulTube': {
      const rx = item.x + (item.rejectOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultX);
      const ry = gy + (item.rejectOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultY);
      const ex = item.x + (item.expressOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultX);
      const ey = gy + (item.expressOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultY);
      const base = project(item.x, gy - 50);
      const pRej = project(rx, ry);
      const pExp = project(ex, ey);
      if (!base) return { shapeD: '', fillOpacity: 0, accentD: '' };
      let accentD = '';
      if (pRej) accentD += `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(pRej.x)} ${fmt(pRej.y)} `;
      if (pExp) accentD += `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(pExp.x)} ${fmt(pExp.y)}`;
      return { shapeD: '', fillOpacity: 0, accentD, accentDash: '5 4', accentStroke: '#c4b5fd' };
    }

    case 'sign':
    case 'checkpoint':
    case 'prop': {
      const yOff = item.kind === 'checkpoint' || item.kind === 'prop' ? (item.yOffset ?? 0) : 0;
      const base = project(item.x, gy + yOff);
      const top = project(item.x, gy + yOff - (item.kind === 'prop' ? 32 : 54));
      if (!base || !top) return { shapeD: '', fillOpacity: 0, accentD: '' };
      return { shapeD: `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(top.x)} ${fmt(top.y)}`, fillOpacity: 0, accentD: '' };
    }

    case 'triggerPad': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.triggerPadWidth.default) * 0.5;
      const baseGy = gy + (item.yOffset ?? 0);
      const l = project(item.x - hw, baseGy - 4);
      const r = project(item.x + hw, baseGy - 4);
      if (!l || !r) return { shapeD: '', fillOpacity: 0, accentD: '' };
      return { shapeD: `M ${fmt(l.x)} ${fmt(l.y)} L ${fmt(r.x)} ${fmt(r.y)}`, fillOpacity: 0.4, accentD: '', accentStroke: LINK_PINK };
    }

    case 'gravityZone': {
      const hw = Math.max(0, item.width) * 0.5;
      const height = item.height ?? CUSTOM_ITEM_BOUNDS.gravityZoneHeight.default;
      const yBottom = gy + (item.yOffset ?? 0);
      const yTop = yBottom - height;
      const tl = project(item.x - hw, yTop);
      const tr = project(item.x + hw, yTop);
      const br = project(item.x + hw, yBottom);
      const bl = project(item.x - hw, yBottom);
      if (!tl || !tr || !br || !bl) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(tl.x)} ${fmt(tl.y)} L ${fmt(tr.x)} ${fmt(tr.y)} L ${fmt(br.x)} ${fmt(br.y)} L ${fmt(bl.x)} ${fmt(bl.y)} Z`;
      const warm = (item.gravityScale ?? CUSTOM_ITEM_BOUNDS.gravityZoneScale.default) > 1;
      const accentD = `M ${fmt(bl.x + 8)} ${fmt((bl.y + tl.y) * 0.5)} L ${fmt(bl.x + 8)} ${fmt((bl.y + tl.y) * 0.5 + (warm ? -8 : 8))}`;
      return {
        shapeD,
        fillOpacity: 0.14,
        accentD,
        accentDash: '5 4',
        accentStroke: warm ? '#fde68a' : '#c4b5fd',
      };
    }

    case 'quipTrigger': {
      const baseGy = gy + (item.yOffset ?? 0);
      const anchor = project(item.x, baseGy - 26);
      const left = project(item.x - 24, baseGy - 40);
      const right = project(item.x + 24, baseGy - 40);
      if (!anchor || !left || !right) return { shapeD: '', fillOpacity: 0, accentD: '' };
      const shapeD = `M ${fmt(left.x)} ${fmt(left.y)} L ${fmt(right.x)} ${fmt(right.y)} L ${fmt(right.x)} ${fmt(left.y + 20)} L ${fmt(left.x)} ${fmt(left.y + 20)} Z`;
      const tail = project(item.x - 6, baseGy - 14);
      const accentD = tail
        ? `M ${fmt(anchor.x)} ${fmt(left.y + 20)} L ${fmt(tail.x)} ${fmt(tail.y)} M ${fmt(left.x + 6)} ${fmt(left.y + 7)} L ${fmt(right.x - 6)} ${fmt(left.y + 7)}`
        : '';
      return { shapeD, fillOpacity: 0.28, accentD, accentDash: '3 3', accentStroke: GOLD };
    }

    case 'split': {
      const base = project(item.x, gy);
      const top = project(item.x, gy - 200);
      if (!base || !top) return { shapeD: '', fillOpacity: 0, accentD: '' };
      return {
        shapeD: '',
        fillOpacity: 0,
        accentD: `M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(top.x)} ${fmt(top.y)}`,
        accentDash: '6 5',
        accentStroke: GOLD,
      };
    }
  }
}

export function getItemBadgeText(
  item: CustomItem,
  shortLabel: string,
  isEraseHover: boolean,
): string {
  let badgeText = shortLabel;
  if (item.kind === 'sign') badgeText = truncateText(item.text || 'Sign', 12);
  else if (item.kind === 'split') badgeText = truncateText(item.label || 'Split', 12);
  else if (item.kind === 'checkpoint') badgeText = truncateText(item.label || 'Flag', 10);
  else if (item.kind === 'quipTrigger') badgeText = truncateText(item.text || 'Quip', 12);
  else if (item.kind === 'prop') {
    const readableProp = item.propKind.replace(/([a-z])([A-Z])/g, '$1 $2');
    badgeText = truncateText(readableProp, 12);
  }
  if (isEraseHover) badgeText = `× ${badgeText}`;
  return badgeText;
}

export function getItemBadgePill(text: string): { width: number; height: number } {
  return {
    width: Math.max(34, text.length * 6.6 + 16),
    height: 21,
  };
}
