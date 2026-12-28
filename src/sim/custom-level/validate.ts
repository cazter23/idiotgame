// Course validation for the Heaven HR Field Architect (Level Creator).
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

import type { Pt } from '../level';
import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  TRIGGERABLE_ITEM_KINDS,
  getTriggerPadTargets,
  isCutout,
  itemSpan,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type CutoutItem,
  type ValidationIssue,
} from './schema';

const NON_HAZARD_KINDS = new Set<CustomItemKind>([
  'sign',
  'split',
  'platform',
  'movingPlatform',
  'updraft',
  'mushroom',
  'crumbleBridge',
  'powderZone',
  'screeZone',
  'prop',
  'checkpoint',
  'triggerPad',
  'quipTrigger',
  'gravityZone',
]);
const GROUND_ANCHORED_KINDS = new Set<CustomItemKind>([
  'bear',
  'goat',
  'chomper',
  'fallingTree',
  'geyser',
  'blowhole',
  'mushroom',
  'dustDevil',
  'snowballPatch',
  'sunFlare',
  'rubberStamp',
  'soulTube',
  'prop',
  'checkpoint',
  'triggerPad',
  'quipTrigger',
]);

/** Validate a CustomLevelDoc and return actionable errors and warnings (never mutates `doc`). */
export function validateCustomLevel(doc: CustomLevelDoc): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!doc.name || !doc.name.trim()) {
    issues.push({ severity: 'error', message: 'Mountain name is required.' });
  } else if (doc.name.trim().length > CUSTOM_LIMITS.maxNameLength) {
    issues.push({
      severity: 'warning',
      message: `Mountain name exceeds ${CUSTOM_LIMITS.maxNameLength} characters and will be truncated.`,
    });
  }

  if (doc.author && doc.author.trim().length > CUSTOM_LIMITS.maxAuthorLength) {
    issues.push({
      severity: 'warning',
      message: `Author name exceeds ${CUSTOM_LIMITS.maxAuthorLength} characters and will be truncated.`,
    });
  }

  if (!Number.isFinite(doc.summitX)) {
    issues.push({ severity: 'error', message: 'Summit distance must be a valid number.' });
  } else if (doc.summitX < CUSTOM_LIMITS.minLength) {
    issues.push({
      severity: 'error',
      message: `Course is too short (${Math.round(doc.summitX)} px; minimum is ${CUSTOM_LIMITS.minLength} px).`,
      x: doc.summitX,
    });
  } else if (doc.summitX > CUSTOM_LIMITS.maxLength) {
    issues.push({
      severity: 'error',
      message: `Course is too long (${Math.round(doc.summitX)} px; maximum is ${CUSTOM_LIMITS.maxLength} px).`,
      x: doc.summitX,
    });
  }

  if (doc.surface.length < CUSTOM_LIMITS.minNodes) {
    issues.push({
      severity: 'error',
      message: `Terrain needs at least ${CUSTOM_LIMITS.minNodes} nodes (currently ${doc.surface.length}).`,
    });
  } else if (doc.surface.length > CUSTOM_LIMITS.maxNodes) {
    issues.push({
      severity: 'error',
      message: `Terrain has too many nodes (${doc.surface.length}; maximum is ${CUSTOM_LIMITS.maxNodes}).`,
    });
  }

  const finiteSurface: Pt[] = [];
  for (const pt of doc.surface) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      issues.push({ severity: 'error', message: 'Terrain contains a node with invalid coordinates.' });
    } else {
      finiteSurface.push(pt);
    }
  }

  const sortedSurface = [...finiteSurface].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sortedSurface.length - 1; i++) {
    const a = sortedSurface[i];
    const b = sortedSurface[i + 1];
    const dx = b.x - a.x;
    if (dx < 1) continue;
    const slope = Math.abs((b.y - a.y) / dx);
    if (slope > 1.35) {
      issues.push({
        severity: 'warning',
        message: 'Very steep terrain slope — Gary may need a gust, platform, or mushroom to climb here.',
        x: Math.round((a.x + b.x) / 2),
      });
    }
  }

  if (doc.items.length > CUSTOM_LIMITS.maxItems) {
    issues.push({
      severity: 'error',
      message: `Too many placed items (${doc.items.length}; maximum is ${CUSTOM_LIMITS.maxItems}).`,
    });
  } else if (doc.items.length > CUSTOM_LIMITS.softMaxItems) {
    issues.push({
      severity: 'warning',
      message: `Dense course (${doc.items.length} items) — may dip FPS on mobile devices.`,
    });
  }

  const seenIds = new Set<string>();
  const itemsById = new Map<string, CustomItem>();
  for (const item of doc.items) itemsById.set(item.id, item);

  const cutouts: { item: CutoutItem; x1: number; x2: number }[] = [];

  for (const item of doc.items) {
    if (seenIds.has(item.id)) {
      issues.push({ severity: 'warning', message: `Duplicate item id "${item.id}".`, itemId: item.id, x: item.x });
    }
    seenIds.add(item.id);

    if (!Number.isFinite(item.x)) {
      issues.push({ severity: 'error', message: `Item "${item.kind}" has an invalid x coordinate.`, itemId: item.id });
      continue;
    }

    if (item.x < 0 || item.x > doc.summitX) {
      issues.push({
        severity: 'error',
        message: `Item "${item.kind}" is placed outside the course [0, ${Math.round(doc.summitX)}].`,
        itemId: item.id,
        x: item.x,
      });
    }

    const span = itemSpan(item);
    const isHazard = !NON_HAZARD_KINDS.has(item.kind);
    if (isHazard) {
      if (span.x1 < CUSTOM_LIMITS.minClearanceFromStart) {
        issues.push({
          severity: 'error',
          message: `Hazard "${item.kind}" is too close to Base Camp (keep clear of x < ${CUSTOM_LIMITS.minClearanceFromStart}).`,
          itemId: item.id,
          x: item.x,
        });
      }
      if (span.x2 > doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit) {
        issues.push({
          severity: 'error',
          message: `Hazard "${item.kind}" is too close to the summit (keep clear of final ${CUSTOM_LIMITS.minClearanceFromSummit} px).`,
          itemId: item.id,
          x: item.x,
        });
      }
    }

    if (isCutout(item)) {
      if (!Number.isFinite(item.width) || item.width < 80) {
        issues.push({ severity: 'error', message: `"${item.kind}" width must be at least 80 px.`, itemId: item.id, x: item.x });
      }
      if (!Number.isFinite(item.depth) || item.depth < 50) {
        issues.push({ severity: 'error', message: `"${item.kind}" depth must be at least 50 px.`, itemId: item.id, x: item.x });
      }
      cutouts.push({ item, x1: span.x1, x2: span.x2 });
    } else if (
      item.kind === 'platform' ||
      item.kind === 'crumbleBridge' ||
      item.kind === 'iceZone' ||
      item.kind === 'windZone' ||
      item.kind === 'powderZone' ||
      item.kind === 'screeZone' ||
      item.kind === 'cornice' ||
      item.kind === 'gravityZone'
    ) {
      if (!Number.isFinite(item.width) || item.width <= 0) {
        issues.push({ severity: 'error', message: `"${item.kind}" must have positive width.`, itemId: item.id, x: item.x });
      }
    } else if (item.kind === 'movingPlatform') {
      if (!Number.isFinite(item.width) || item.width < 40) {
        issues.push({ severity: 'error', message: 'Moving platform width must be at least 40 px.', itemId: item.id, x: item.x });
      }
    } else if (item.kind === 'rotatingSlab') {
      if (!Number.isFinite(item.length) || item.length < 80) {
        issues.push({ severity: 'error', message: 'Rotating slab length must be at least 80 px.', itemId: item.id, x: item.x });
      }
    } else if (item.kind === 'blowhole' && item.height !== undefined && item.height < CUSTOM_ITEM_BOUNDS.blowholeHeight.min) {
      issues.push({
        severity: 'warning',
        message: `Blowhole height will be clamped up to ${CUSTOM_ITEM_BOUNDS.blowholeHeight.min} px.`,
        itemId: item.id,
        x: item.x,
      });
    } else if ((item.kind === 'boulderZone' || item.kind === 'snowballZone') && item.spawnOffsetX !== undefined) {
      const sx = item.x + item.spawnOffsetX;
      if (sx < 0 || sx > doc.summitX + 120) {
        issues.push({
          severity: 'warning',
          message: `"${item.kind}" spawn point (${Math.round(sx)} px) sits outside the course.`,
          itemId: item.id,
          x: sx,
        });
      }
    } else if (item.kind === 'lavaVent') {
      const tx = item.x + (item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default);
      if (tx < 0 || tx > doc.summitX) {
        issues.push({
          severity: 'warning',
          message: `Lava vent aim point (${Math.round(tx)} px) sits outside the course.`,
          itemId: item.id,
          x: tx,
        });
      }
    } else if (item.kind === 'triggerPad') {
      for (const targetId of getTriggerPadTargets(item)) {
        const target = itemsById.get(targetId);
        if (!target) {
          issues.push({
            severity: 'warning',
            message: `Trigger pad target "${targetId}" does not exist.`,
            itemId: item.id,
            x: item.x,
          });
        } else if (!TRIGGERABLE_ITEM_KINDS.has(target.kind)) {
          issues.push({
            severity: 'warning',
            message: `Trigger pad target "${target.kind}" is not triggerable.`,
            itemId: item.id,
            x: item.x,
          });
        }
      }
    } else if (item.kind === 'quipTrigger' && !item.text.trim()) {
      issues.push({ severity: 'warning', message: 'Quip trigger has empty text.', itemId: item.id, x: item.x });
    } else if (item.kind === 'sign' && !item.text.trim()) {
      issues.push({ severity: 'warning', message: 'Trail sign has empty text.', itemId: item.id, x: item.x });
    } else if (item.kind === 'split' && !item.label.trim()) {
      issues.push({ severity: 'warning', message: 'Sprint split gate has an empty label.', itemId: item.id, x: item.x });
    }
  }

  cutouts.sort((a, b) => a.x1 - b.x1);
  for (let i = 1; i < cutouts.length; i++) {
    const prev = cutouts[i - 1];
    const curr = cutouts[i];
    if (curr.x1 < prev.x2 + 40) {
      issues.push({
        severity: 'error',
        message: `Cutout "${curr.item.kind}" overlaps or crowds "${prev.item.kind}" (leave at least 40 px of bank between pits).`,
        itemId: curr.item.id,
        x: curr.item.x,
      });
    }
  }

  for (const item of doc.items) {
    if (!GROUND_ANCHORED_KINDS.has(item.kind)) continue;
    const yOffset = 'yOffset' in item && typeof item.yOffset === 'number' && Number.isFinite(item.yOffset) ? item.yOffset : 0;
    if (yOffset <= -20) continue;
    for (const cut of cutouts) {
      if (item.x > cut.x1 - 12 && item.x < cut.x2 + 12) {
        issues.push({
          severity: 'warning',
          message: `"${item.kind}" is placed inside a "${cut.item.kind}" pit.`,
          itemId: item.id,
          x: item.x,
        });
        break;
      }
    }
  }

  return issues;
}
