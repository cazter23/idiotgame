import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  GROUND_Y_OFFSET_KIND_SET,
  applyTerrainStamp,
  createBlankCustomLevel,
  generateProceduralTerrain,
  getTriggerPadTargets,
  sampleSurfaceY,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type CustomPropKind,
  type TerrainStampKind,
} from '../../sim/custom-level';
import type { Pt } from '../../sim/level';
import { buildRandomHarmonizedLook } from '../mood-presets';
import { writeTriggerPadTargets } from '../trigger-links';
import { createCatalogItem, getCatalogEntry, getPropKindOption } from '../catalog';
import {
  getDefaultRepeatAlign,
  getMinSafeSummitX,
  getSuggestedRepeatSpacing,
  PHASE_STAGGER_KINDS,
} from '../item-geometry';
import {
  getSelectedItemIds,
  getSelectedNodeIndices,
  makeItemSelection,
  makeNodeSelection,
  type EditorSelection,
} from '../selection';
import {
  alignItems,
  buildRepeatItems,
  cloneItemGroup,
  deleteInteriorNodes,
  distributeItems,
  makeIdGenerator,
  nudgeItems,
  nudgeNodes,
  type AlignMode,
} from '../operations';
import {
  applyPrefabTerrain,
  BUILTIN_PREFABS,
  capturePrefab,
  instantiatePrefab,
  type PrefabDef,
} from '../prefabs';
import { DEFAULT_BRUSH, DEFAULT_REPEAT, DEFAULT_SNAP, type RepeatSettings, type SnapSettings } from '../settings';
import type { TerrainBrushSettings } from '../terrain-brush';
import {
  PrefabStore,
  makeUniqueCustomId,
  type StorageError,
  type StorageResult,
} from '../storage';
import type { OrientationSignal } from '../orientation';
import type { EditorMode, EditorTool } from '../types';

export type EditorCue = 'paper' | 'start' | 'stamp' | 'chime';

export interface DocOpsContext {
  readonly destroyed: boolean;
  readonly mode: EditorMode;
  readonly doc: CustomLevelDoc;
  selection: EditorSelection;
  tool: EditorTool;
  mutate(mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean): void;
  syncAll(): void;
  clampSelection(): void;
  notifyOrientation(signal: OrientationSignal): void;
  toast(message: string): void;
  cue(cue: EditorCue): void;
  noteRecentKind(kind: CustomItemKind): void;
  openStorageError(error: StorageError, retry?: () => StorageResult<unknown>): void;
  resetCameraToDefault(): void;
  readonly cameraX: number;
  clearCheckResult(): void;
}

export class DocOps {
  private readonly prefabStore = new PrefabStore();
  prefabs: PrefabDef[];
  activePrefabId: string | null = null;
  private clipboard: { items: CustomItem[]; centerX: number } | null = null;
  pastePreview: { items: CustomItem[]; label?: string } | null = null;
  private pasteCount = 0;
  snap: SnapSettings = { ...DEFAULT_SNAP };
  brush: TerrainBrushSettings = { ...DEFAULT_BRUSH };
  repeat: RepeatSettings = { ...DEFAULT_REPEAT };
  repeatTemplate: CustomItem | null = null;
  private repeatSpacingTouched = false;
  private repeatAlignTouched = false;
  private nextItemSeq = 1;

  constructor(private readonly ctx: DocOpsContext) {
    this.prefabs = [...BUILTIN_PREFABS, ...this.prefabStore.list()];
  }

  get hasClipboard(): boolean {
    return Boolean(this.clipboard);
  }

  // ── ITEM PLACEMENT / DEFAULTS ──────────────────────────────────────────────

  nextItemId(kind: CustomItemKind): string {
    let candidate = '';
    do {
      candidate = `${kind}_${Date.now().toString(36)}_${this.nextItemSeq++}`;
    } while (this.ctx.doc.items.some((item) => item.id === candidate));
    return candidate;
  }

  snapXValue(x: number): number {
    const raw = this.snap.enabled && this.snap.step > 0 ? Math.round(x / this.snap.step) * this.snap.step : Math.round(x);
    return raw;
  }

  placeItemAt(kind: CustomItemKind, worldX: number, worldY: number, propKind?: CustomPropKind): void {
    if (this.activePrefabId) {
      this.placePrefabAt(this.activePrefabId, worldX, worldY);
      return;
    }
    if (this.ctx.doc.items.length >= CUSTOM_LIMITS.maxItems) {
      this.ctx.toast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const clampedX = Math.max(40, Math.min(this.ctx.doc.summitX - 40, this.snapXValue(worldX)));
    const surface = this.ctx.doc.surface;
    const groundY = sampleSurfaceY(surface, clampedX);
    let yOffset: number | undefined;
    if (GROUND_Y_OFFSET_KIND_SET.has(kind)) {
      let bestTopY: number | null = null;
      let bestDiff = 70;
      for (const other of this.ctx.doc.items) {
        if (other.kind !== 'platform') continue;
        if (Math.abs(clampedX - other.x) > other.width / 2) continue;
        const platformTopY = sampleSurfaceY(surface, other.x) + other.yOffset;
        const diff = Math.abs(worldY - platformTopY);
        if (diff <= 70 && diff <= bestDiff) {
          bestDiff = diff;
          bestTopY = platformTopY;
        }
      }
      if (bestTopY !== null) {
        const bounds = CUSTOM_ITEM_BOUNDS.groundItemYOffset;
        const snapped = Math.round(Math.max(bounds.min, Math.min(bounds.max, bestTopY - groundY)));
        if (snapped !== 0) yOffset = snapped;
      }
    } else {
      yOffset = Math.round(Math.max(-360, Math.min(120, worldY - groundY)));
    }
    const id = this.nextItemId(kind);
    const item = createCatalogItem(kind, id, clampedX, yOffset, kind === 'prop' ? propKind : undefined);
    this.ctx.noteRecentKind(kind);
    this.ctx.mutate((doc) => {
      doc.items.push(item);
    }, true);
    this.ctx.selection = { kind: 'item', id };
    this.ctx.syncAll();
    this.ctx.notifyOrientation({ type: 'place', kind });
    this.ctx.cue('paper');
  }

  // ── MULTI-SELECT DUPLICATE / DELETE / NUDGE / ALIGN ────────────────────────

  duplicateItem(id: string): void {
    this.duplicateSelection([id]);
  }

  duplicateSelection(explicitIds?: readonly string[]): void {
    const ids = explicitIds ?? getSelectedItemIds(this.ctx.selection);
    const source = this.ctx.doc.items.filter((it) => ids.includes(it.id) && !it.locked);
    if (source.length === 0) {
      if (ids.length > 0) this.ctx.toast('Locked objects cannot be duplicated — unlock them first.');
      return;
    }
    const room = CUSTOM_LIMITS.maxItems - this.ctx.doc.items.length;
    if (room <= 0) {
      this.ctx.toast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const trimmed = source.slice(0, room);
    const nextId = makeIdGenerator(this.ctx.doc);
    const stride = this.snap.enabled ? Math.max(120, this.snap.step * 4) : 120;
    const copies = cloneItemGroup(trimmed, nextId, {
      dx: stride,
      summitX: this.ctx.doc.summitX,
      keepExternalTargets: true,
    });
    this.ctx.mutate((doc) => {
      doc.items.push(...copies);
    }, true);
    this.ctx.selection = makeItemSelection(copies.map((c) => c.id));
    this.ctx.syncAll();
    this.ctx.cue('paper');
  }

  deleteItem(id: string): void {
    this.deleteSelection([id]);
  }

  deleteSelection(explicitIds?: readonly string[]): void {
    const ids = explicitIds ?? getSelectedItemIds(this.ctx.selection);
    const targets = this.ctx.doc.items.filter((it) => ids.includes(it.id));
    if (targets.length === 0) return;
    const unlocked = targets.filter((it) => !it.locked);
    const lockedCount = targets.length - unlocked.length;
    if (unlocked.length === 0) {
      this.ctx.toast('Locked objects are protected — unlock them to delete.');
      return;
    }
    const removeIds = new Set(unlocked.map((it) => it.id));
    this.ctx.mutate((doc) => {
      doc.items = doc.items.filter((item) => !removeIds.has(item.id));
      for (const item of doc.items) {
        if (item.kind !== 'triggerPad') continue;
        const current = getTriggerPadTargets(item);
        const kept = current.filter((id) => !removeIds.has(id));
        if (kept.length !== current.length) writeTriggerPadTargets(item, kept);
      }
    }, true);
    this.ctx.clampSelection();
    this.ctx.syncAll();
    if (lockedCount > 0) {
      this.ctx.toast(`Deleted ${unlocked.length}; ${lockedCount} locked object${lockedCount === 1 ? '' : 's'} kept.`);
    }
    this.ctx.cue('paper');
  }

  setSelectionLocked(locked: boolean, explicitIds?: readonly string[]): void {
    const ids = explicitIds ?? getSelectedItemIds(this.ctx.selection);
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    let changed = 0;
    this.ctx.mutate((doc) => {
      for (const item of doc.items) {
        if (!idSet.has(item.id)) continue;
        const currently = Boolean(item.locked);
        if (locked && !currently) {
          item.locked = true;
          changed++;
        } else if (!locked && currently) {
          delete item.locked;
          changed++;
        }
      }
    }, true);
    if (changed > 0) {
      this.ctx.syncAll();
      this.ctx.toast(
        locked
          ? `Locked ${changed} object${changed === 1 ? '' : 's'}.`
          : `Unlocked ${changed} object${changed === 1 ? '' : 's'}.`,
      );
    }
  }

  setItemLocked(id: string, locked: boolean): void {
    this.setSelectionLocked(locked, [id]);
  }

  alignSelection(mode: AlignMode): void {
    const ids = getSelectedItemIds(this.ctx.selection);
    if (ids.length < 2) return;
    const step = this.snap.enabled ? this.snap.step : null;
    this.ctx.mutate((doc) => {
      alignItems(doc, ids, mode, step);
    }, true);
    this.ctx.syncAll();
    this.ctx.cue('paper');
  }

  distributeSelection(axis: 'x' | 'y'): void {
    const ids = getSelectedItemIds(this.ctx.selection);
    if (ids.length < 3) {
      this.ctx.toast('Select at least three objects to distribute evenly.');
      return;
    }
    this.ctx.mutate((doc) => {
      distributeItems(doc, ids, axis);
    }, true);
    this.ctx.syncAll();
    this.ctx.cue('paper');
  }

  nudgeWithArrow(key: string, altKey: boolean, shiftKey: boolean): boolean {
    const itemIds = getSelectedItemIds(this.ctx.selection);
    const nodeIndices = getSelectedNodeIndices(this.ctx.selection);
    if (itemIds.length === 0 && nodeIndices.length === 0) return false;
    const baseStep = altKey ? 1 : this.snap.enabled ? this.snap.step : 10;
    const step = shiftKey ? baseStep * 5 : baseStep;
    const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
    const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
    if (itemIds.length > 0) {
      this.ctx.mutate((doc) => nudgeItems(doc, itemIds, dx, dy, null), true);
    } else {
      this.ctx.mutate((doc) => nudgeNodes(doc, nodeIndices, dx, dy), true);
    }
    this.ctx.syncAll();
    return true;
  }

  selectAll(): void {
    if (this.ctx.mode !== 'edit') return;
    if (this.ctx.tool === 'terrain') {
      const indices = this.ctx.doc.surface.map((_, idx) => idx);
      this.ctx.selection = makeNodeSelection(indices);
    } else {
      this.ctx.selection = makeItemSelection(this.ctx.doc.items.map((it) => it.id));
    }
    this.ctx.syncAll();
  }

  // ── CLIPBOARD ──────────────────────────────────────────────────────────────

  private captureSelectionToClipboard(explicitIds?: readonly string[]): boolean {
    const ids = explicitIds ?? getSelectedItemIds(this.ctx.selection);
    const items = this.ctx.doc.items.filter((it) => ids.includes(it.id));
    if (items.length === 0) return false;
    const clones = items.map((it) =>
      it.kind === 'triggerPad' && it.targetIds
        ? ({ ...it, targetIds: [...it.targetIds] } as CustomItem)
        : ({ ...it } as CustomItem),
    );
    let minX = Infinity;
    let maxX = -Infinity;
    for (const it of clones) {
      minX = Math.min(minX, it.x);
      maxX = Math.max(maxX, it.x);
    }
    const centerX = (minX + maxX) * 0.5;
    this.clipboard = { items: clones, centerX };
    this.pasteCount = 0;
    this.pastePreview = null;
    return true;
  }

  copySelection(): void {
    if (this.ctx.mode !== 'edit') return;
    if (!this.captureSelectionToClipboard()) return;
    const count = this.clipboard?.items.length ?? 0;
    this.ctx.syncAll();
    this.ctx.toast(`Copied ${count} object${count === 1 ? '' : 's'}.`);
  }

  cutSelection(): void {
    if (this.ctx.mode !== 'edit') return;
    const ids = getSelectedItemIds(this.ctx.selection);
    const unlockedIds = this.ctx.doc.items.filter((it) => ids.includes(it.id) && !it.locked).map((it) => it.id);
    if (unlockedIds.length === 0) {
      if (ids.length > 0) this.ctx.toast('Locked objects are protected — unlock them to cut.');
      return;
    }
    this.captureSelectionToClipboard(unlockedIds);
    const count = unlockedIds.length;
    const idSet = new Set(unlockedIds);
    this.ctx.mutate((doc) => {
      doc.items = doc.items.filter((it) => !idSet.has(it.id));
      for (const item of doc.items) {
        if (item.kind !== 'triggerPad') continue;
        const current = getTriggerPadTargets(item);
        const kept = current.filter((id) => !idSet.has(id));
        if (kept.length !== current.length) writeTriggerPadTargets(item, kept);
      }
    }, true);
    this.ctx.selection = makeItemSelection(ids.filter((id) => !idSet.has(id)));
    this.ctx.syncAll();
    this.ctx.toast(`Cut ${count} object${count === 1 ? '' : 's'}.`);
    this.ctx.cue('paper');
  }

  pasteClipboardAt(worldX?: number): void {
    if (this.ctx.mode !== 'edit') return;
    const clip = this.clipboard;
    if (!clip) {
      this.ctx.toast('Clipboard is empty — copy a selection first.');
      return;
    }
    const room = CUSTOM_LIMITS.maxItems - this.ctx.doc.items.length;
    if (room <= 0) {
      this.ctx.toast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    if (clip.items.length > room) {
      this.ctx.toast(`Only ${room} item slot${room === 1 ? '' : 's'} left — cannot paste ${clip.items.length}.`);
      return;
    }
    const stride = this.snap.enabled ? Math.max(120, this.snap.step * 4) : 120;
    this.pasteCount++;
    const dx = worldX !== undefined ? Math.round(worldX) - clip.centerX : this.pasteCount * stride;
    const nextId = makeIdGenerator(this.ctx.doc);
    const copies = cloneItemGroup(clip.items, nextId, {
      dx,
      summitX: this.ctx.doc.summitX,
      keepExternalTargets: true,
    });
    this.ctx.mutate((doc) => {
      doc.items.push(...copies);
    }, true);
    this.ctx.selection = makeItemSelection(copies.map((c) => c.id));
    this.pastePreview = null;
    this.ctx.syncAll();
    this.ctx.toast(`Pasted ${copies.length} object${copies.length === 1 ? '' : 's'}.`);
    this.ctx.cue('paper');
  }

  pasteClipboard(): void {
    this.pasteClipboardAt();
  }

  startPastePreview(): void {
    if (this.ctx.mode !== 'edit') return;
    if (!this.clipboard) {
      this.ctx.toast('Clipboard is empty — copy a selection first.');
      return;
    }
    const clip = this.clipboard;
    const relative = clip.items.map((it) => ({
      ...(it.kind === 'triggerPad' && it.targetIds
        ? ({ ...it, targetIds: [...it.targetIds] } as CustomItem)
        : ({ ...it } as CustomItem)),
      x: Math.round(it.x - clip.centerX),
    }));
    this.pastePreview = { items: relative, label: `Paste ${relative.length} object${relative.length === 1 ? '' : 's'}` };
    this.activePrefabId = null;
    this.ctx.tool = 'select';
    this.ctx.syncAll();
  }

  pasteFromPreview(worldX: number, _worldY: number): void {
    if (!this.clipboard) {
      this.pastePreview = null;
      this.ctx.syncAll();
      return;
    }
    this.pasteClipboardAt(worldX);
  }

  // ── REPEAT PLACEMENT ───────────────────────────────────────────────────────

  applyRepeatDefaultsFor(item: CustomItem): void {
    if (!this.repeatAlignTouched) {
      this.repeat.align = getDefaultRepeatAlign(item.kind);
    }
    if (!this.repeatSpacingTouched) {
      this.repeat.spacing = getSuggestedRepeatSpacing(item);
    }
  }

  setRepeatTemplateFromItem(item: CustomItem): void {
    const copy =
      item.kind === 'triggerPad' && item.targetIds
        ? ({ ...item, targetIds: [...item.targetIds] } as CustomItem)
        : ({ ...item } as CustomItem);
    delete copy.locked;
    this.repeatTemplate = copy;
    this.applyRepeatDefaultsFor(copy);
  }

  clearRepeatTemplate(): void {
    this.repeatTemplate = null;
  }

  repeatPlace(
    kind: CustomItemKind,
    start: Pt,
    end: Pt,
    propKind?: CustomPropKind,
  ): void {
    if (this.ctx.mode !== 'edit') return;
    const activeKind = this.repeatTemplate?.kind ?? kind;
    const activePropKind =
      this.repeatTemplate?.kind === 'prop'
        ? this.repeatTemplate.propKind
        : activeKind === 'prop'
          ? propKind
          : undefined;
    const entry = getCatalogEntry(activeKind);
    const nextId = makeIdGenerator(this.ctx.doc);
    const create = (id: string, x: number, yOffset?: number) =>
      createCatalogItem(activeKind, id, x, yOffset, activePropKind);
    const built = buildRepeatItems(
      this.ctx.doc,
      activeKind,
      create,
      start.x,
      start.y,
      end.x,
      end.y,
      {
        mode: this.repeat.mode,
        spacing: this.repeat.spacing,
        count: this.repeat.count,
        align: this.repeat.align,
        phaseStaggerMs: this.repeat.phaseStaggerMs,
        template: this.repeatTemplate,
      },
      nextId,
    );
    if (built.items.length === 0) {
      this.ctx.toast('No valid placement spots — check bounds, pit spacing, and item limit.');
      return;
    }
    const ids = built.items.map((it) => it.id);
    this.ctx.mutate((doc) => {
      doc.items.push(...built.items);
    }, true);
    this.ctx.selection = makeItemSelection(ids);
    this.ctx.noteRecentKind(activeKind);
    this.ctx.syncAll();
    const shortLabel =
      (activeKind === 'prop' && activePropKind ? getPropKindOption(activePropKind)?.shortLabel : undefined) ??
      entry.shortLabel;
    const staggerNote =
      this.repeat.phaseStaggerMs > 0 && PHASE_STAGGER_KINDS.has(activeKind) && built.items.length > 1
        ? ` · +${(this.repeat.phaseStaggerMs / 1000).toFixed(1)}s wave`
        : '';
    this.ctx.toast(
      `Placed ${built.items.length} × ${shortLabel}${staggerNote}${built.skipped > 0 ? ` (${built.skipped} skipped)` : ''}.`,
    );
    this.ctx.notifyOrientation({ type: 'place', kind: activeKind });
    this.ctx.cue('paper');
  }

  // ── PREFABS ────────────────────────────────────────────────────────────────

  private refreshPrefabs(): void {
    this.prefabs = [...BUILTIN_PREFABS, ...this.prefabStore.list()];
  }

  selectPrefabForPlacement(id: string): void {
    const prefab = this.prefabs.find((p) => p.id === id);
    if (!prefab) return;
    this.activePrefabId = id;
    this.pastePreview = null;
    this.repeatTemplate = null;
    this.ctx.tool = 'place';
    this.ctx.syncAll();
    this.ctx.toast(`Placing prefab "${prefab.name}" — click the mountain. Esc cancels.`);
  }

  private placePrefabAt(prefabId: string, worldX: number, _worldY: number): void {
    const prefab = this.prefabs.find((p) => p.id === prefabId);
    if (!prefab) return;
    if (this.ctx.doc.items.length >= CUSTOM_LIMITS.maxItems) {
      this.ctx.toast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const targetX = Math.max(40, Math.min(this.ctx.doc.summitX - 40, this.snapXValue(worldX)));
    const nextId = makeIdGenerator(this.ctx.doc);
    const placement = instantiatePrefab(prefab, this.ctx.doc, targetX, nextId);
    if (placement.items.length === 0) {
      this.ctx.toast('No room to place that prefab.');
      return;
    }
    const ids = placement.items.map((it) => it.id);
    const hasTerrain = Boolean(prefab.terrain && prefab.terrain.nodes.length >= 2);
    this.ctx.mutate((doc) => {
      doc.items.push(...placement.items);
      if (hasTerrain) applyPrefabTerrain(doc, prefab, targetX);
    }, true);
    this.ctx.selection = makeItemSelection(ids);
    this.ctx.syncAll();
    const firstKind = placement.items[0]?.kind;
    if (firstKind) this.ctx.notifyOrientation({ type: 'place', kind: firstKind });
    this.ctx.toast(
      `Placed prefab "${prefab.name}" (${placement.items.length} object${placement.items.length === 1 ? '' : 's'}${placement.skippedItems > 0 ? `, ${placement.skippedItems} skipped` : ''}).`,
    );
    this.ctx.cue('paper');
  }

  private uniquePrefabId(name: string): string {
    let id = makeUniqueCustomId(name).replace(/^custom-/, 'prefab-');
    for (let i = 0; i < 8 && this.prefabs.some((p) => p.id === id); i++) {
      id = makeUniqueCustomId(name).replace(/^custom-/, 'prefab-');
    }
    return id;
  }

  saveSelectionAsPrefab(name: string, includeTerrain: boolean): void {
    const ids = getSelectedItemIds(this.ctx.selection);
    if (ids.length === 0) {
      this.ctx.toast('Select one or more objects to save as a prefab.');
      return;
    }
    const prefab = capturePrefab(this.ctx.doc, ids, name, includeTerrain, this.uniquePrefabId(name || 'prefab'));
    if (!prefab) {
      this.ctx.toast('Nothing to save in that selection.');
      return;
    }
    const res = this.prefabStore.save(prefab);
    if (!res.ok) {
      if (res.error.code === 'limit' || res.error.code === 'quota') {
        this.ctx.openStorageError(res.error, () => {
          const retry = this.prefabStore.save(prefab);
          if (retry.ok) {
            this.refreshPrefabs();
            this.ctx.syncAll();
            this.ctx.toast(`Saved prefab "${retry.value.name}".`);
          }
          return retry;
        });
      } else {
        this.ctx.toast(res.error.message);
      }
      return;
    }
    this.refreshPrefabs();
    this.ctx.syncAll();
    this.ctx.toast(`Saved prefab "${res.value.name}".`);
    this.ctx.cue('stamp');
  }

  renamePrefab(id: string, name: string): void {
    if (BUILTIN_PREFABS.some((p) => p.id === id)) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const res = this.prefabStore.rename(id, trimmed);
    if (!res.ok) {
      this.ctx.toast(res.error.message);
      return;
    }
    this.refreshPrefabs();
    this.ctx.syncAll();
    this.ctx.toast(`Renamed prefab to "${res.value.name}".`);
  }

  deletePrefab(id: string): void {
    if (BUILTIN_PREFABS.some((p) => p.id === id)) {
      this.ctx.toast('Built-in prefabs cannot be deleted.');
      return;
    }
    const res = this.prefabStore.remove(id);
    if (!res.ok) {
      this.ctx.toast(res.error.message);
      return;
    }
    if (this.activePrefabId === id) this.activePrefabId = null;
    this.refreshPrefabs();
    this.ctx.syncAll();
    this.ctx.toast(`Deleted prefab "${res.value.name}".`);
    this.ctx.cue('paper');
  }

  // ── PRECISION SETTINGS ─────────────────────────────────────────────────────

  updateSnap(settings: Partial<SnapSettings>): void {
    this.snap = { ...this.snap, ...settings };
    if (this.snap.step <= 0) this.snap.step = 5;
    this.ctx.syncAll();
  }

  updateBrush(settings: Partial<TerrainBrushSettings>): void {
    this.brush = { ...this.brush, ...settings };
    this.brush.radius = Math.max(16, Math.min(600, this.brush.radius));
    this.brush.strength = Math.max(0.05, Math.min(1, this.brush.strength));
    this.ctx.syncAll();
  }

  updateRepeat(settings: Partial<RepeatSettings>): void {
    if (settings.spacing !== undefined) this.repeatSpacingTouched = true;
    if (settings.align !== undefined) this.repeatAlignTouched = true;
    this.repeat = { ...this.repeat, ...settings };
    this.repeat.spacing = Math.max(40, Math.min(800, Math.round(this.repeat.spacing)));
    this.repeat.count = Math.max(2, Math.min(24, Math.round(this.repeat.count)));
    this.repeat.phaseStaggerMs = Math.max(0, Math.min(2000, Math.round(this.repeat.phaseStaggerMs)));
    this.ctx.syncAll();
  }

  // ── TERRAIN / SURFACE MUTATION ─────────────────────────────────────────────

  insertNode(afterIndex: number, pt: Pt): void {
    if (this.ctx.doc.surface.length >= CUSTOM_LIMITS.maxNodes) {
      this.ctx.toast(`Terrain node limit reached (${CUSTOM_LIMITS.maxNodes} max).`);
      return;
    }
    const newPt: Pt = { x: Math.round(pt.x), y: Math.round(pt.y) };
    this.ctx.mutate((doc) => {
      const idx = Math.max(0, Math.min(doc.surface.length, afterIndex + 1));
      doc.surface.splice(idx, 0, newPt);
    }, true);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.ctx.doc.surface.length; i++) {
      const p = this.ctx.doc.surface[i];
      const d = Math.hypot(p.x - newPt.x, p.y - newPt.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    this.ctx.selection = { kind: 'node', index: bestIdx };
    this.ctx.syncAll();
    this.ctx.cue('paper');
  }

  deleteNode(index: number): void {
    this.deleteNodes([index]);
  }

  deleteNodes(indices: readonly number[]): void {
    if (this.ctx.doc.surface.length <= CUSTOM_LIMITS.minNodes) {
      this.ctx.toast(`At least ${CUSTOM_LIMITS.minNodes} terrain nodes are required.`);
      return;
    }
    const validInterior = indices.filter(
      (idx) => idx > 0 && idx < this.ctx.doc.surface.length - 1,
    );
    if (validInterior.length === 0) {
      this.ctx.toast('Start and end terrain anchor nodes cannot be deleted.');
      return;
    }
    let deleted = 0;
    let skipped = 0;
    this.ctx.mutate((doc) => {
      const res = deleteInteriorNodes(doc, indices);
      deleted = res.deleted;
      skipped = res.skipped;
    }, true);
    if (deleted === 0) {
      this.ctx.toast('Start and end terrain anchor nodes cannot be deleted.');
      return;
    }
    this.ctx.selection = { kind: 'none' };
    this.ctx.syncAll();
    if (skipped > 0) this.ctx.toast(`Deleted ${deleted} node${deleted === 1 ? '' : 's'}; ${skipped} kept.`);
    this.ctx.cue('paper');
  }

  generateTerrain(opts: { length: number; steepness: number; roughness: number; peaks: number; seed: number }): void {
    const nextSurface = generateProceduralTerrain(opts);
    const nextSummitX = Math.max(CUSTOM_LIMITS.minLength, Math.min(CUSTOM_LIMITS.maxLength, Math.round(opts.length)));
    this.ctx.mutate((doc) => {
      doc.surface = nextSurface;
      const minSafe = getMinSafeSummitX(doc);
      doc.summitX = Math.max(nextSummitX, minSafe);
      const last = doc.surface[doc.surface.length - 1];
      if (last && last.x < doc.summitX) last.x = doc.summitX;
      doc.seed = opts.seed;
    }, true);
    this.ctx.resetCameraToDefault();
    this.ctx.cue('stamp');
    this.ctx.toast('Generated new mountain profile.');
  }

  applyStamp(stamp: TerrainStampKind): void {
    const stampX = Math.max(120, Math.min(this.ctx.doc.summitX - 120, Math.round(this.ctx.cameraX)));
    this.ctx.mutate((doc) => {
      doc.surface = applyTerrainStamp(doc.surface, stampX, stamp);
    }, true);
    this.ctx.cue('paper');
    this.ctx.toast(`Applied ${stamp} stamp at x=${stampX}.`);
  }

  randomizeLook(): void {
    this.ctx.mutate((doc) => {
      doc.look = buildRandomHarmonizedLook();
    }, true);
    this.ctx.cue('paper');
    this.ctx.toast('Synthesized a fresh original mood!');
  }

  resetLevel(kind: 'items' | 'blank'): void {
    if (this.ctx.destroyed || this.ctx.mode !== 'edit') return;
    if (kind === 'items') {
      if (this.ctx.doc.items.length === 0) return;
      const count = this.ctx.doc.items.length;
      this.ctx.mutate((doc) => {
        doc.items = [];
      }, true);
      if (getSelectedItemIds(this.ctx.selection).length > 0) {
        this.ctx.selection = { kind: 'none' };
        this.ctx.syncAll();
      }
      this.ctx.cue('paper');
      this.ctx.toast(`Cleared ${count} item${count === 1 ? '' : 's'}. Press Ctrl+Z to undo.`);
      return;
    }

    const blank = createBlankCustomLevel();
    const keepId = this.ctx.doc.id;
    this.ctx.mutate((doc) => {
      doc.id = keepId;
      doc.name = blank.name;
      delete doc.author;
      delete doc.remixOf;
      doc.theme = blank.theme;
      delete doc.look;
      delete doc.biomes;
      delete doc.midground;
      delete doc.rules;
      delete doc.story;
      doc.loadout = [...blank.loadout];
      delete doc.lockedLoadout;
      doc.summitX = blank.summitX;
      doc.surface = blank.surface.map((pt) => ({ ...pt }));
      doc.items = [];
      doc.verified = false;
      delete doc.clearTimeMs;
    }, true);
    this.ctx.selection = { kind: 'none' };
    this.activePrefabId = null;
    this.pastePreview = null;
    this.ctx.clearCheckResult();
    this.ctx.resetCameraToDefault();
    this.ctx.syncAll();
    this.ctx.cue('paper');
    this.ctx.toast('Reset to blank slope. Press Ctrl+Z to undo.');
  }
}
