import {
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomItem,
  type CustomLevelDoc,
} from '../sim/custom-level';
import { getCatalogEntry } from './catalog';
import { getEditorItemSpan } from './item-geometry';
import { cloneItemGroup, type IdGenerator } from './operations';
import { SURFACE_Y_MAX, SURFACE_Y_MIN, clamp } from './utils';

export interface PrefabTerrainNode {
  dx: number;
  dy: number;
}

export interface PrefabTerrainSection {
  nodes: PrefabTerrainNode[];
}

export interface PrefabDef {
  id: string;
  name: string;
  description?: string;
  builtin?: boolean;
  /** Items stored around x = 0 (relative to the group center). */
  items: CustomItem[];
  /** Optional terrain profile stored relative to the prefab anchor ground. */
  terrain?: PrefabTerrainSection;
  updatedAt?: number;
}

function makeBuiltItem(id: string, kind: CustomItem['kind'], x: number, props: Record<string, unknown> = {}): CustomItem {
  const item = getCatalogEntry(kind).create(id, x) as CustomItem & Record<string, unknown>;
  Object.assign(item, props);
  return item;
}

export const BUILTIN_PREFABS: readonly PrefabDef[] = [
  {
    id: 'builtin-bear-mushroom',
    name: 'Bear & Mushroom Encounter',
    description: 'A patrolling bear beside a bouncy mushroom escape plus a warning sign.',
    builtin: true,
    items: [
      makeBuiltItem('bear', 'bear', -120, { patrolHalfWidth: 95, facing: -1 }),
      makeBuiltItem('shroom', 'mushroom', 110, { radius: 38, bounceVy: 16 }),
      makeBuiltItem('sign', 'sign', -230, { text: 'HUG ZONE', subtitle: 'probably fine' }),
    ],
  },
  {
    id: 'builtin-boulder-gauntlet',
    name: 'Boulder Gauntlet',
    description: 'Two staggered rolling-boulder chutes with a raised platform to weave between.',
    builtin: true,
    items: [
      makeBuiltItem('zone_a', 'boulderZone', -260, {
        triggerWidth: 300,
        spawnOffsetX: 300,
        minGapMs: 2200,
        maxSpawns: 4,
      }),
      makeBuiltItem('platform', 'platform', 0, {
        width: 240,
        yOffset: -150,
        style: 'basalt',
      }),
      makeBuiltItem('zone_b', 'boulderZone', 260, {
        triggerWidth: 300,
        spawnOffsetX: 320,
        minGapMs: 2600,
        maxSpawns: 3,
      }),
    ],
  },
  {
    id: 'builtin-moving-platform-crossing',
    name: 'Moving Platform Crossing',
    description: 'A chasm crossed by a linked moving platform and its trigger pedal.',
    builtin: true,
    items: [
      makeBuiltItem('chasm', 'chasm', 0, { width: 520, depth: 240 }),
      makeBuiltItem('mover', 'movingPlatform', -170, {
        width: 150,
        yOffset: -90,
        dx: 380,
        dy: 0,
        periodMs: 4200,
        trigger: 'cycle',
        style: 'counterweight',
      }),
      makeBuiltItem('pedal', 'triggerPad', -360, { width: 70, targetId: 'mover' }),
    ],
  },
  {
    id: 'builtin-volcano-launch',
    name: 'Volcano Launch Sequence',
    description: 'Blowhole thermal lift, high landing platform and an arcing lava mortar.',
    builtin: true,
    items: [
      makeBuiltItem('lift', 'blowhole', -220, {
        height: 380,
        periodMs: 5200,
        phaseOffsetMs: 0,
      }),
      makeBuiltItem('updraft', 'updraft', -60, { width: 140, height: 340, lift: 0.95 }),
      makeBuiltItem('landing', 'platform', 170, { width: 250, yOffset: -190, style: 'basalt' }),
      makeBuiltItem('mortar', 'lavaVent', 420, {
        triggerWidth: 420,
        triggerOffsetX: -230,
        targetOffsetX: -300,
        periodMs: 4000,
        maxSpawns: 3,
      }),
    ],
  },
  {
    id: 'builtin-avalanche-escape',
    name: 'Avalanche Escape',
    description: 'A triggered avalanche runout with a snowball roller and high ice shelf.',
    builtin: true,
    items: [
      makeBuiltItem('avalanche', 'avalanche', -280, {
        triggerOffsetX: 240,
        runoutOffsetX: 1100,
        speed: 5.2,
        massCount: 4,
      }),
      makeBuiltItem('roller', 'snowballPatch', 80, {
        runoutOffsetX: 560,
        growthPerPx: 0.06,
      }),
      makeBuiltItem('shelf', 'platform', 240, {
        width: 260,
        yOffset: -210,
        style: 'ice',
      }),
    ],
  },
  {
    id: 'builtin-trigger-encounter',
    name: 'Trigger-Controlled Encounter',
    description: 'A pressure pedal wired to a spinning slab hazard and a tilted geyser.',
    builtin: true,
    items: [
      makeBuiltItem('pedal', 'triggerPad', -180, { width: 76, targetId: 'slab' }),
      makeBuiltItem('slab', 'rotatingSlab', 140, {
        length: 240,
        yOffset: -100,
        mode: 'continuous',
        periodMs: 4200,
        dir: 1,
      }),
      makeBuiltItem('geyser', 'geyser', 320, {
        gentle: false,
        angleDeg: 18,
        periodMs: 4400,
      }),
    ],
  },
  {
    id: 'builtin-campsite',
    name: 'Decorative Campsite',
    description: 'A harmless storytelling cluster of props for trailhead or summit rest stops.',
    builtin: true,
    items: [
      makeBuiltItem('picnic', 'prop', -170, { propKind: 'picnic' }),
      makeBuiltItem('crate', 'prop', -70, { propKind: 'crate' }),
      makeBuiltItem('cairn', 'prop', 10, { propKind: 'cairn' }),
      makeBuiltItem('shrine', 'prop', 100, { propKind: 'oldShrine' }),
      makeBuiltItem('sign', 'sign', 190, { text: 'CAMP', subtitle: 'rest stop' }),
    ],
  },
];

/** Capture selected items (plus an optional local terrain strip) as a reusable prefab. */
export function capturePrefab(
  doc: CustomLevelDoc,
  itemIds: readonly string[],
  name: string,
  includeTerrain: boolean,
  prefabId: string,
): PrefabDef | null {
  const selected = doc.items.filter((it) => itemIds.includes(it.id));
  if (selected.length === 0) return null;

  let minSpan = Infinity;
  let maxSpan = -Infinity;
  for (const item of selected) {
    const span = getEditorItemSpan(item);
    minSpan = Math.min(minSpan, span.x1);
    maxSpan = Math.max(maxSpan, span.x2);
  }
  if (!Number.isFinite(minSpan) || !Number.isFinite(maxSpan)) {
    minSpan = Math.min(...selected.map((it) => it.x));
    maxSpan = Math.max(...selected.map((it) => it.x));
  }
  const centerX = Math.round((minSpan + maxSpan) * 0.5);

  const items = selected.map((src) => {
    const copy =
      src.kind === 'triggerPad' && src.targetIds
        ? ({ ...src, targetIds: [...src.targetIds] } as CustomItem)
        : ({ ...src } as CustomItem);
    copy.x = Math.round(src.x - centerX);
    delete copy.locked;
    // Store trigger links as local ids (source ids are already unique inside the group).
    return copy;
  });

  const prefab: PrefabDef = {
    id: prefabId,
    name: name.trim() || 'Custom Prefab',
    items,
  };

  if (includeTerrain) {
    const pad = 120;
    const minSurfaceX = doc.surface[0]?.x ?? 0;
    const left = Math.max(minSurfaceX, Math.min(doc.summitX, minSpan - pad));
    const right = Math.max(minSurfaceX, Math.min(doc.summitX, maxSpan + pad));
    const baseY = sampleSurfaceY(doc.surface, centerX);
    const xs = new Set<number>([left, right]);
    for (const p of doc.surface) {
      if (p.x >= left && p.x <= right) xs.add(p.x);
    }
    const sorted = [...xs].sort((a, b) => a - b);
    const nodes: PrefabTerrainNode[] = [];
    for (const x of sorted.slice(0, 24)) {
      const dx = Math.round(x - centerX);
      const dy = Math.round(sampleSurfaceY(doc.surface, x) - baseY);
      const prev = nodes[nodes.length - 1];
      if (prev && prev.dx === dx) prev.dy = dy;
      else nodes.push({ dx, dy });
    }
    if (nodes.length >= 2) prefab.terrain = { nodes };
  }
  return prefab;
}

export interface PrefabPlacement {
  items: CustomItem[];
  skippedItems: number;
}

/** Instantiate a prefab at a target world X with fresh IDs and internal trigger links remapped. */
export function instantiatePrefab(
  prefab: PrefabDef,
  doc: CustomLevelDoc,
  targetX: number,
  nextId: IdGenerator,
): PrefabPlacement {
  const baseX = Math.round(targetX);
  const room = Math.max(0, CUSTOM_LIMITS.maxItems - doc.items.length);
  // Slice before remapping trigger links so a truncated pad can never point at a dropped item.
  const relativeItems = prefab.items
    .slice(0, room)
    .map((it) => ({ ...it, x: it.x + baseX }));
  const items = cloneItemGroup(relativeItems, nextId, {
    summitX: doc.summitX,
    keepExternalTargets: false,
  });
  return { items, skippedItems: prefab.items.length - items.length };
}

/**
 * Merge a prefab's optional terrain strip into the current surface. Keeps anchors,
 * X ordering and summit constraints intact.
 */
export function applyPrefabTerrain(
  doc: CustomLevelDoc,
  prefab: PrefabDef,
  targetX: number,
): boolean {
  if (!prefab.terrain || prefab.terrain.nodes.length < 2) return false;
  const baseX = Math.round(targetX);
  const targetY = sampleSurfaceY(doc.surface, baseX);
  let changed = false;
  const patch = prefab.terrain.nodes
    .map((n) => ({
      x: Math.round(clamp(baseX + n.dx, 4, doc.summitX - 4)),
      y: Math.round(clamp(targetY + n.dy, SURFACE_Y_MIN, SURFACE_Y_MAX)),
    }))
    .sort((a, b) => a.x - b.x);

  for (const p of patch) {
    if (p.x <= 0 || p.x >= doc.summitX) continue;
    let nearestIdx = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < doc.surface.length; i++) {
      const d = Math.abs(doc.surface[i].x - p.x);
      if (d < nearestDist) {
        nearestDist = d;
        nearestIdx = i;
      }
    }
    if (nearestIdx >= 0 && nearestDist <= 18) {
      if (doc.surface[nearestIdx].y !== p.y) {
        doc.surface[nearestIdx].y = p.y;
        changed = true;
      }
    } else if (doc.surface.length < CUSTOM_LIMITS.maxNodes) {
      doc.surface.push({ x: p.x, y: p.y });
      changed = true;
    }
  }
  if (changed) {
    doc.surface.sort((a, b) => a.x - b.x);
    // Deduplicate points sharing an X after sorting without dropping start/summit anchors.
    const dedup: CustomLevelDoc['surface'] = [];
    for (const pt of doc.surface) {
      if (dedup.length > 0 && dedup[dedup.length - 1].x === pt.x) dedup[dedup.length - 1] = pt;
      else dedup.push(pt);
    }
    if (dedup.length > CUSTOM_LIMITS.maxNodes) {
      const first = dedup[0];
      const last = dedup[dedup.length - 1];
      doc.surface = [first, ...dedup.slice(1, CUSTOM_LIMITS.maxNodes - 1), last];
    } else {
      doc.surface = dedup;
    }
  }
  return changed;
}

/** Clone a prefab definition for storage or state handoff. */
export function clonePrefab(prefab: PrefabDef): PrefabDef {
  const copy: PrefabDef = {
    id: prefab.id,
    name: prefab.name,
    items: prefab.items.map((it) =>
      it.kind === 'triggerPad' && it.targetIds ? { ...it, targetIds: [...it.targetIds] } : { ...it },
    ),
  };
  if (prefab.description) copy.description = prefab.description;
  if (prefab.builtin) copy.builtin = true;
  if (prefab.updatedAt !== undefined) copy.updatedAt = prefab.updatedAt;
  if (prefab.terrain) {
    copy.terrain = { nodes: prefab.terrain.nodes.map((n) => ({ dx: n.dx, dy: n.dy })) };
  }
  return copy;
}

/** Convenience helper for tests/tools: add a prefab to a document at targetX. */
export function placePrefabOnDoc(
  doc: CustomLevelDoc,
  prefab: PrefabDef,
  targetX: number,
  nextId: IdGenerator,
): { items: CustomItem[]; terrainChanged: boolean } {
  const placement = instantiatePrefab(prefab, doc, targetX, nextId);
  doc.items.push(...placement.items);
  const terrainChanged = applyPrefabTerrain(doc, prefab, targetX);
  return { items: placement.items, terrainChanged };
}
