import { BEEHIVE, BLOWHOLE, MUSHROOM, TREE, UPDRAFT } from '../sim/config';
import {
  CUSTOM_ITEM_BOUNDS,
  sampleSurfaceY,
  type CustomItem,
} from '../sim/custom-level';
import type { Pt } from '../sim/level';
import { getLavaVentTriggerBounds } from './item-geometry';
import { clamp, snap } from './utils';

export type ScreenPt = { x: number; y: number };

export type HandleKind =
  | 'width-left'
  | 'width-right'
  | 'depth'
  | 'height'
  | 'yOffset'
  | 'patrol-left'
  | 'patrol-right'
  | 'trigger-left'
  | 'trigger-right'
  | 'length-left'
  | 'length-right'
  | 'radius'
  | 'endpoint-b'
  | 'spawn'
  | 'target-x'
  | 'runout'
  | 'trigger-point'
  | 'reject-exit'
  | 'express-exit';

export interface HandleSpec {
  kind: HandleKind;
  itemId: string;
  wx: number;
  wy: number;
  sx: number;
  sy: number;
  cursor: string;
  shape: 'square' | 'diamond' | 'circle';
  label: string;
}

export interface HandleDragOrigin {
  handleKind: HandleKind;
  origX: number;
  origSpan: number;
  origOffset: number;
}

export function clampNonZeroAbs(v: number, lo: number, hi: number, minAbs: number): number {
  const c = clamp(v, lo, hi);
  return Math.abs(c) < minAbs ? (c < 0 ? -minAbs : minAbs) : c;
}

export function computeHandles(
  item: CustomItem,
  surface: readonly Pt[],
  project: (wx: number, wy: number) => ScreenPt | null,
): HandleSpec[] {
  const specs: HandleSpec[] = [];
  const gy = sampleSurfaceY(surface, item.x);

  const push = (
    kind: HandleKind,
    wx: number,
    wy: number,
    cursor: string,
    shape: 'square' | 'diamond' | 'circle',
    label: string,
  ) => {
    const sp = project(wx, wy);
    if (!sp) return;
    specs.push({ kind, itemId: item.id, wx, wy, sx: sp.x, sy: sp.y, cursor, shape, label });
  };

  switch (item.kind) {
    case 'pond':
    case 'chasm':
    case 'lavaPit':
    case 'quicksand': {
      const hw = item.width * 0.5;
      const yL = sampleSurfaceY(surface, item.x - hw);
      const yR = sampleSurfaceY(surface, item.x + hw);
      const topY = item.kind === 'chasm' ? (yL + yR) * 0.5 : Math.max(yL, yR);
      push('width-left', item.x - hw, topY, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, topY, 'ew-resize', 'square', '');
      push('depth', item.x, Math.max(yL, yR) + item.depth, 'ns-resize', 'diamond', 'D');
      break;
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
      push('patrol-left', item.x - hw, sampleSurfaceY(surface, item.x - hw) + yOff, 'ew-resize', 'square', '');
      push('patrol-right', item.x + hw, sampleSurfaceY(surface, item.x + hw) + yOff, 'ew-resize', 'square', '');
      if (item.kind === 'bear' || item.kind === 'goat') {
        push('yOffset', item.x, gy + yOff - 38, 'ns-resize', 'diamond', 'Y');
      }
      break;
    }

    case 'chomper':
    case 'geyser': {
      const yOff = item.yOffset ?? 0;
      push('yOffset', item.x, gy + yOff - 34, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'checkpoint': {
      const yOff = item.yOffset ?? 0;
      push('yOffset', item.x, gy + yOff - 54, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'prop': {
      const yOff = item.yOffset ?? 0;
      push('yOffset', item.x, gy + yOff - 32, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'beehive': {
      const h = item.height ?? BEEHIVE.hangHeight;
      push('height', item.x, gy - h - 22, 'ns-resize', 'diamond', 'H');
      break;
    }

    case 'boulderZone':
    case 'snowballZone': {
      const hw = (item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default) * 0.5;
      push('trigger-left', item.x - hw, sampleSurfaceY(surface, item.x - hw), 'ew-resize', 'square', '');
      push('trigger-right', item.x + hw, sampleSurfaceY(surface, item.x + hw), 'ew-resize', 'square', '');
      const spawnX = item.x + (item.spawnOffsetX ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetX.default);
      const spawnY = sampleSurfaceY(surface, spawnX) + (item.spawnOffsetY ?? CUSTOM_ITEM_BOUNDS.boulderSpawnOffsetY.default);
      push('spawn', spawnX, spawnY, 'move', 'circle', 'SPAWN');
      break;
    }

    case 'lavaVent': {
      const trig = getLavaVentTriggerBounds(item);
      push('trigger-left', trig.fromX, sampleSurfaceY(surface, trig.fromX), 'ew-resize', 'square', 'L');
      push('trigger-right', trig.toX, sampleSurfaceY(surface, trig.toX), 'ew-resize', 'square', 'R');
      const tx = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
      push('target-x', tx, sampleSurfaceY(surface, tx), 'ew-resize', 'circle', 'AIM');
      break;
    }

    case 'fallingTree': {
      const h = item.height ?? TREE.height;
      const lean = item.leanDir ?? 1;
      push('height', item.x + lean * h * 0.14, gy - h, 'ns-resize', 'diamond', 'H');
      break;
    }

    case 'blowhole': {
      const h = item.height ?? BLOWHOLE.height;
      push('height', item.x, gy - h, 'ns-resize', 'diamond', 'H');
      break;
    }

    case 'crumbleBridge':
    case 'platform':
    case 'cornice': {
      const hw = item.width * 0.5;
      const py = gy + (item.kind === 'platform' ? item.yOffset : (item.yOffset ?? 0));
      push('width-left', item.x - hw, py + 6, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, py + 6, 'ew-resize', 'square', '');
      push('yOffset', item.x, py - 24, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'movingPlatform': {
      const hw = item.width * 0.5;
      const py = gy + item.yOffset;
      push('width-left', item.x - hw, py, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, py, 'ew-resize', 'square', '');
      push('yOffset', item.x, py - 24, 'ns-resize', 'diamond', 'Y');
      push('endpoint-b', item.x + item.dx, py + item.dy, 'move', 'circle', 'END B');
      break;
    }

    case 'rotatingSlab': {
      const hl = item.length * 0.5;
      const py = gy + item.yOffset;
      push('length-left', item.x - hl, py, 'ew-resize', 'square', '');
      push('length-right', item.x + hl, py, 'ew-resize', 'square', '');
      push('yOffset', item.x, py - 26, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'updraft': {
      const hw = (item.width ?? UPDRAFT.width) * 0.5;
      const h = item.height ?? UPDRAFT.height;
      push('width-left', item.x - hw, gy - h * 0.5, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, gy - h * 0.5, 'ew-resize', 'square', '');
      push('height', item.x, gy - h, 'ns-resize', 'diamond', 'H');
      break;
    }

    case 'mushroom': {
      const rad = item.radius ?? MUSHROOM.radius;
      const yOff = item.yOffset ?? 0;
      push('radius', item.x + rad, gy + yOff - 14, 'ew-resize', 'square', 'R');
      push('yOffset', item.x, gy + yOff - 46, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'iceZone':
    case 'windZone':
    case 'powderZone':
    case 'screeZone': {
      const hw = item.width * 0.5;
      push('width-left', item.x - hw, sampleSurfaceY(surface, item.x - hw) - 4, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, sampleSurfaceY(surface, item.x + hw) - 4, 'ew-resize', 'square', '');
      break;
    }

    case 'quipTrigger': {
      const yOff = item.yOffset ?? 0;
      push('yOffset', item.x, gy + yOff - 34, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'gravityZone': {
      const hw = Math.max(0, item.width) * 0.5;
      const height = item.height ?? CUSTOM_ITEM_BOUNDS.gravityZoneHeight.default;
      const yBottom = gy + (item.yOffset ?? 0);
      const yTop = yBottom - height;
      push('width-left', item.x - hw, yTop, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, yTop, 'ew-resize', 'square', '');
      push('height', item.x, yTop, 'ns-resize', 'diamond', 'H');
      push('yOffset', item.x, yBottom, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'triggerPad': {
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.triggerPadWidth.default) * 0.5;
      const yOff = item.yOffset ?? 0;
      push('width-left', item.x - hw, gy + yOff - 4, 'ew-resize', 'square', '');
      push('width-right', item.x + hw, gy + yOff - 4, 'ew-resize', 'square', '');
      push('yOffset', item.x, gy + yOff - 28, 'ns-resize', 'diamond', 'Y');
      break;
    }

    case 'avalanche': {
      const tx = item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default);
      const rx = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default);
      push('trigger-point', tx, sampleSurfaceY(surface, tx) - 24, 'ew-resize', 'circle', 'TRIG');
      push('runout', rx, sampleSurfaceY(surface, rx) - 18, 'ew-resize', 'circle', 'END');
      break;
    }

    case 'snowballPatch': {
      const rx = item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default);
      push('runout', rx, sampleSurfaceY(surface, rx) - 12, 'ew-resize', 'circle', 'END');
      break;
    }

    case 'starlightDome': {
      const py = gy + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default);
      const r = item.radius ?? CUSTOM_ITEM_BOUNDS.starlightDomeRadius.default;
      push('radius', item.x + r, py, 'ew-resize', 'square', 'R');
      break;
    }

    case 'sunFlare': {
      const h = item.height ?? CUSTOM_ITEM_BOUNDS.sunFlareHeight.default;
      push('height', item.x, gy - h, 'ns-resize', 'diamond', 'H');
      break;
    }

    case 'rubberStamp': {
      const hh = item.hoverHeight ?? CUSTOM_ITEM_BOUNDS.rubberStampHoverHeight.default;
      const hw = (item.width ?? CUSTOM_ITEM_BOUNDS.rubberStampWidth.default) * 0.5;
      push('height', item.x, gy - hh - 26, 'ns-resize', 'diamond', 'H');
      push('width-right', item.x + hw, gy - hh, 'ew-resize', 'square', '');
      break;
    }

    case 'soulTube': {
      const rx = item.x + (item.rejectOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultX);
      const ry = gy + (item.rejectOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultY);
      const ex = item.x + (item.expressOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultX);
      const ey = gy + (item.expressOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultY);
      push('reject-exit', rx, ry, 'move', 'circle', 'REJ');
      push('express-exit', ex, ey, 'move', 'circle', 'EXP');
      break;
    }

    default:
      break;
  }

  return specs;
}

export function resizeSpanSingleEdge(
  origX: number,
  origSpan: number,
  isLeft: boolean,
  worldX: number,
  minW: number,
  maxW: number,
  step: number,
  summitX: number,
  symmetric: boolean,
): { x: number; width: number } {
  if (symmetric) {
    const w = clamp(snap(Math.abs(worldX - origX) * 2, step), minW, maxW);
    return { x: origX, width: w };
  }
  const anchor = isLeft ? origX + origSpan * 0.5 : origX - origSpan * 0.5;
  const rawW = isLeft ? anchor - worldX : worldX - anchor;
  const w = clamp(snap(rawW, step), minW, maxW);
  const nextX = isLeft ? anchor - w * 0.5 : anchor + w * 0.5;
  return { x: clamp(Math.round(nextX), 0, summitX), width: w };
}

export function mutateHandle(
  item: CustomItem,
  drag: HandleDragOrigin,
  world: Pt,
  gy: number,
  surface: readonly Pt[],
  summitX: number,
  symmetric: boolean,
): void {
  const kind = drag.handleKind;
  const B = CUSTOM_ITEM_BOUNDS;
  switch (kind) {
    case 'width-left':
    case 'width-right': {
      const isLeft = kind === 'width-left';
      let minW = 60;
      let maxW = 600;
      let step = 10;
      if (item.kind === 'pond' || item.kind === 'chasm' || item.kind === 'lavaPit' || item.kind === 'quicksand') {
        minW = B.cutoutWidth.min; maxW = B.cutoutWidth.max;
      } else if (item.kind === 'crumbleBridge') {
        minW = B.crumbleBridgeWidth.min; maxW = B.crumbleBridgeWidth.max;
      } else if (item.kind === 'platform') {
        minW = B.platformWidth.min; maxW = B.platformWidth.max;
      } else if (item.kind === 'movingPlatform') {
        minW = B.movingPlatformWidth.min; maxW = B.movingPlatformWidth.max;
      } else if (item.kind === 'cornice') {
        minW = B.corniceWidth.min; maxW = B.corniceWidth.max;
      } else if (item.kind === 'updraft') {
        minW = B.updraftWidth.min; maxW = B.updraftWidth.max;
      } else if (item.kind === 'iceZone') {
        minW = B.iceZoneWidth.min; maxW = B.iceZoneWidth.max; step = 20;
      } else if (item.kind === 'windZone') {
        minW = B.windZoneWidth.min; maxW = B.windZoneWidth.max; step = 20;
      } else if (item.kind === 'powderZone') {
        minW = B.powderZoneWidth.min; maxW = B.powderZoneWidth.max; step = 20;
      } else if (item.kind === 'screeZone') {
        minW = B.screeZoneWidth.min; maxW = B.screeZoneWidth.max; step = 20;
      } else if (item.kind === 'rubberStamp') {
        minW = B.rubberStampWidth.min; maxW = B.rubberStampWidth.max; step = 8;
      } else if (item.kind === 'triggerPad') {
        minW = B.triggerPadWidth.min; maxW = B.triggerPadWidth.max; step = 4;
      } else if (item.kind === 'gravityZone') {
        minW = B.gravityZoneWidth.min; maxW = B.gravityZoneWidth.max; step = 20;
      } else {
        return;
      }
      const res = resizeSpanSingleEdge(drag.origX, drag.origSpan, isLeft, world.x, minW, maxW, step, summitX, symmetric);
      if (item.kind === 'rubberStamp') {
        item.width = res.width;
      } else if (item.kind === 'movingPlatform') {
        item.width = res.width;
        item.x = res.x;
      } else if ('width' in item) {
        item.width = res.width;
        item.x = res.x;
      }
      break;
    }

    case 'depth': {
      if (item.kind === 'pond' || item.kind === 'chasm' || item.kind === 'lavaPit' || item.kind === 'quicksand') {
        const hw = item.width * 0.5;
        const topY = Math.max(sampleSurfaceY(surface, item.x - hw), sampleSurfaceY(surface, item.x + hw));
        const minDepth = item.kind === 'chasm' ? 120 : item.kind === 'pond' ? 50 : 60;
        item.depth = clamp(snap(world.y - topY, 10), minDepth, B.cutoutDepth.max);
      }
      break;
    }

    case 'height': {
      const rawH = gy - world.y;
      if (item.kind === 'beehive') {
        item.height = clamp(snap(rawH, 5), B.beehiveHeight.min, B.beehiveHeight.max);
      } else if (item.kind === 'fallingTree') {
        item.height = clamp(snap(rawH, 10), B.fallingTreeHeight.min, B.fallingTreeHeight.max);
      } else if (item.kind === 'blowhole') {
        item.height = clamp(snap(rawH, 20), B.blowholeHeight.min, B.blowholeHeight.max);
      } else if (item.kind === 'updraft') {
        item.height = clamp(snap(rawH, 20), B.updraftHeight.min, B.updraftHeight.max);
      } else if (item.kind === 'sunFlare') {
        item.height = clamp(snap(rawH, 20), B.sunFlareHeight.min, B.sunFlareHeight.max);
      } else if (item.kind === 'rubberStamp') {
        item.hoverHeight = clamp(snap(rawH, 10), B.rubberStampHoverHeight.min, B.rubberStampHoverHeight.max);
      } else if (item.kind === 'gravityZone') {
        const bottomY = gy + (item.yOffset ?? 0);
        item.height = clamp(snap(bottomY - world.y, 10), B.gravityZoneHeight.min, B.gravityZoneHeight.max);
      }
      break;
    }

    case 'yOffset': {
      const raw = snap(world.y - gy, 5);
      if (
        item.kind === 'bear' ||
        item.kind === 'goat' ||
        item.kind === 'chomper' ||
        item.kind === 'geyser' ||
        item.kind === 'mushroom' ||
        item.kind === 'prop' ||
        item.kind === 'checkpoint' ||
        item.kind === 'triggerPad' ||
        item.kind === 'quipTrigger'
      ) {
        const clamped = clamp(raw, B.groundItemYOffset.min, B.groundItemYOffset.max);
        if (clamped === 0) delete item.yOffset;
        else item.yOffset = clamped;
      } else if (item.kind === 'gravityZone') {
        item.yOffset = clamp(raw, B.gravityZoneYOffset.min, B.gravityZoneYOffset.max);
      } else if (item.kind === 'platform' || item.kind === 'movingPlatform') {
        item.yOffset = clamp(raw, B.platformYOffset.min, -20);
      } else if (item.kind === 'rotatingSlab') {
        item.yOffset = clamp(raw, B.rotatingSlabYOffset.min, -30);
      } else if (item.kind === 'crumbleBridge' || item.kind === 'cornice') {
        item.yOffset = Math.abs(raw) <= 14 ? 0 : clamp(raw, B.crumbleBridgeYOffset.min, B.crumbleBridgeYOffset.max);
      }
      break;
    }

    case 'patrol-left':
    case 'patrol-right': {
      if (item.kind === 'bear' || item.kind === 'goat' || item.kind === 'dustDevil' || item.kind === 'hallMonitor') {
        const res = resizeSpanSingleEdge(
          drag.origX,
          drag.origSpan,
          kind === 'patrol-left',
          world.x,
          B.patrolHalfWidth.min * 2,
          B.patrolHalfWidth.max * 2,
          10,
          summitX,
          symmetric,
        );
        item.x = res.x;
        item.patrolHalfWidth = Math.round(res.width * 0.5);
      }
      break;
    }

    case 'trigger-left':
    case 'trigger-right': {
      const isLeft = kind === 'trigger-left';
      if (item.kind === 'boulderZone' || item.kind === 'snowballZone') {
        const res = resizeSpanSingleEdge(
          drag.origX,
          drag.origSpan,
          isLeft,
          world.x,
          B.boulderTriggerWidth.min,
          B.boulderTriggerWidth.max,
          20,
          summitX,
          symmetric,
        );
        item.x = res.x;
        item.triggerWidth = res.width;
      } else if (item.kind === 'lavaVent') {
        const origCenter = drag.origX + drag.origOffset;
        const res = resizeSpanSingleEdge(
          origCenter,
          drag.origSpan,
          isLeft,
          world.x,
          B.lavaVentTriggerWidth.min,
          B.lavaVentTriggerWidth.max,
          20,
          summitX,
          symmetric,
        );
        item.triggerWidth = res.width;
        item.triggerOffsetX = clamp(Math.round(res.x - item.x), B.lavaVentTriggerOffsetX.min, B.lavaVentTriggerOffsetX.max);
      }
      break;
    }

    case 'length-left':
    case 'length-right': {
      if (item.kind === 'rotatingSlab') {
        const res = resizeSpanSingleEdge(
          drag.origX,
          drag.origSpan,
          kind === 'length-left',
          world.x,
          B.rotatingSlabLength.min,
          B.rotatingSlabLength.max,
          10,
          summitX,
          symmetric,
        );
        item.x = res.x;
        item.length = res.width;
      }
      break;
    }

    case 'radius': {
      if (item.kind === 'mushroom') {
        item.radius = clamp(snap(Math.abs(world.x - item.x), 2), B.mushroomRadius.min, B.mushroomRadius.max);
      } else if (item.kind === 'starlightDome') {
        item.radius = clamp(snap(Math.abs(world.x - item.x), 10), B.starlightDomeRadius.min, B.starlightDomeRadius.max);
      }
      break;
    }

    case 'endpoint-b': {
      if (item.kind === 'movingPlatform') {
        const yA = gy + item.yOffset;
        item.dx = clamp(snap(world.x - item.x, 10), B.movingPlatformDx.min, B.movingPlatformDx.max);
        item.dy = clamp(snap(world.y - yA, 10), B.movingPlatformDy.min, B.movingPlatformDy.max);
      }
      break;
    }

    case 'spawn': {
      if (item.kind === 'boulderZone' || item.kind === 'snowballZone') {
        const offsetX = clampNonZeroAbs(
          snap(world.x - item.x, 20),
          B.boulderSpawnOffsetX.min,
          B.boulderSpawnOffsetX.max,
          B.boulderSpawnOffsetX.minAbs,
        );
        const spawnGroundY = sampleSurfaceY(surface, item.x + offsetX);
        const offsetY = clamp(snap(world.y - spawnGroundY, 10), B.boulderSpawnOffsetY.min, B.boulderSpawnOffsetY.max);
        item.spawnOffsetX = offsetX;
        item.spawnOffsetY = offsetY;
      }
      break;
    }

    case 'target-x': {
      if (item.kind === 'lavaVent') {
        item.targetOffsetX = clamp(snap(world.x - item.x, 20), B.lavaVentTargetOffsetX.min, B.lavaVentTargetOffsetX.max);
      }
      break;
    }

    case 'trigger-point': {
      if (item.kind === 'avalanche') {
        item.triggerOffsetX = clamp(snap(world.x - item.x, 20), B.avalancheTriggerOffsetX.min, B.avalancheTriggerOffsetX.max);
      }
      break;
    }

    case 'runout': {
      if (item.kind === 'avalanche') {
        item.runoutOffsetX = clamp(snap(world.x - item.x, 20), B.avalancheRunoutOffsetX.min, B.avalancheRunoutOffsetX.max);
      } else if (item.kind === 'snowballPatch') {
        item.runoutOffsetX = clamp(snap(world.x - item.x, 20), B.snowballPatchRunoutOffsetX.min, B.snowballPatchRunoutOffsetX.max);
      }
      break;
    }

    case 'reject-exit': {
      if (item.kind === 'soulTube') {
        item.rejectOffsetX = clamp(snap(world.x - item.x, 20), B.soulTubeRejectOffset.minX, B.soulTubeRejectOffset.maxX);
        item.rejectOffsetY = clamp(snap(world.y - gy, 10), B.soulTubeRejectOffset.minY, B.soulTubeRejectOffset.maxY);
      }
      break;
    }

    case 'express-exit': {
      if (item.kind === 'soulTube') {
        item.expressOffsetX = clamp(snap(world.x - item.x, 20), B.soulTubeExpressOffset.minX, B.soulTubeExpressOffset.maxX);
        item.expressOffsetY = clamp(snap(world.y - gy, 10), B.soulTubeExpressOffset.minY, B.soulTubeExpressOffset.maxY);
      }
      break;
    }
  }
}
