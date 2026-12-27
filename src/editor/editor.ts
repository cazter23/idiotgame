import { getCommunityService } from '../community/api';
import { setLocalHandle } from '../community/host-bridge';
import {
  COMMUNITY_CODEC_VERSION,
  COMMUNITY_PHYSICS_VERSION,
  type CommunityCourseDetail,
} from '../community/types';
import { decodeCustomLevel, encodeCustomLevel } from '../sim/custom-codec';
import {
  CUSTOM_LIMITS,
  applyTerrainStamp,
  cloneCustomLevel,
  compileCustomLevel,
  createBlankCustomLevel,
  generateProceduralTerrain,
  normalizeCustomLevel,
  sampleSurfaceY,
  validateCustomLevel,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type TerrainStampKind,
  type ValidationIssue,
} from '../sim/custom-level';
import { buildRandomHarmonizedLook } from './mood-presets';
import { CUSTOM_TEMPLATES } from '../sim/custom-templates';
import type { LevelDef, Pt } from '../sim/level';
import { Sim, type SimEvent } from '../sim/sim';
import type { EditorCamera, Renderer } from '../render/renderer';
import { getCatalogEntry } from './catalog';
import { EditorGizmos, getEditorItemSpan, getMinSafeSummitX, type EditorSelection, type EditorTool } from './gizmos';
import { BlueprintStore, makeUniqueCustomId, type SavedBlueprint } from './storage';
import { EditorUi, type EditorMode } from './ui';

const MAX_HISTORY = 40;
const DRAG_REBUILD_DEBOUNCE_MS = 120;
const HOST_STYLE_ID = 'kga-editor-host-style';
const INSPECTOR_WIDTH_PX = 268;
const TEMPLATE_IDS = new Set<string>(CUSTOM_TEMPLATES.map((t) => t.build().id));
const CUTOUT_KINDS = new Set<CustomItemKind>(['pond', 'chasm', 'lavaPit', 'quicksand']);

function ensureHostStyles(): void {
  if (document.getElementById(HOST_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HOST_STYLE_ID;
  style.textContent = `
#game.editor-mode-edit > .hud,
#game.editor-mode-edit > .touch-controls {
  display: none !important;
}
`;
  document.head.appendChild(style);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function gameplaySignature(doc: CustomLevelDoc): string {
  return JSON.stringify({
    surface: doc.surface,
    summitX: doc.summitX,
    items: doc.items,
    loadout: doc.loadout,
    lockedLoadout: Boolean(doc.lockedLoadout),
    rules: doc.rules,
    seed: doc.seed ?? 1337,
  });
}

function visualSignature(doc: CustomLevelDoc): string {
  return JSON.stringify({
    theme: doc.theme,
    look: doc.look,
    biomes: doc.biomes,
    midground: doc.midground,
    rules: doc.rules,
    loadout: doc.loadout,
    lockedLoadout: Boolean(doc.lockedLoadout),
    surface: doc.surface,
    summitX: doc.summitX,
    items: doc.items,
    seed: doc.seed ?? 1337,
  });
}

export interface LevelEditorHost {
  container: HTMLElement;
  renderer: Renderer;
  /** Hand a compiled preview Sim to main.ts + renderer while editing. */
  setPreviewSim: (sim: Sim) => void;
  /** Start live playtest or HR Clear Check run in main.ts's simulation loop. */
  startPlaytest: (opts: {
    level: LevelDef;
    startX?: number;
    verify: boolean;
  }) => void;
  /** Return from playtest/verify back to frozen editor preview. */
  stopPlaytest: (previewSim: Sim) => void;
  /** Close the editor and return cleanly to Title/game. */
  onExit: () => void;
  /** Optional menu sound cue. */
  onCue?: (cue: 'paper' | 'start' | 'stamp') => void;
}

export class LevelEditorController {
  private readonly store = new BlueprintStore();
  private readonly gizmos: EditorGizmos;
  private readonly ui: EditorUi;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;

  private currentDoc: CustomLevelDoc;
  private currentMode: EditorMode = 'edit';
  private tool: EditorTool = 'select';
  private placeKind: CustomItemKind = 'bear';
  private selection: EditorSelection = { kind: 'none' };
  private issues: ValidationIssue[] = [];
  private blueprints: SavedBlueprint[] = [];
  private clearCheckResult: { passed: boolean; clearTimeMs?: number } | null = null;

  private undoStack: CustomLevelDoc[] = [];
  private redoStack: CustomLevelDoc[] = [];
  private dragSnapshot: CustomLevelDoc | null = null;
  private dragGameplaySig: string | null = null;
  private dragVisualSig: string | null = null;
  private lastSavedJson = '';
  private lastViewportKey = '';

  private cam: EditorCamera = { x: 420, y: 300, zoom: 0.72 };
  private playtestFromCamera = false;
  private verifyTainted = false;
  private rebuildTimer: number | undefined;
  private nextItemSeq = 1;
  private docRevision = 0;
  private destroyed = false;

  constructor(private readonly host: LevelEditorHost, initialDoc?: CustomLevelDoc) {
    ensureHostStyles();
    this.currentDoc = this.resolveInitialDoc(initialDoc);
    this.blueprints = this.store.list();
    this.lastSavedJson = this.savedJsonForDoc(this.currentDoc.id);
    this.issues = validateCustomLevel(this.currentDoc);
    this.cam = this.defaultCameraFor(this.currentDoc);

    this.gizmos = new EditorGizmos(
      host.container,
      {
        worldToScreen: (x, y) => host.renderer.worldToScreen(x, y),
        screenToWorld: (clientX, clientY) => host.renderer.screenToWorld(clientX, clientY),
      },
      {
        onSelect: (sel) => this.setSelection(sel),
        onMutate: (mutator, commitHistory) => this.mutate(mutator, commitHistory),
        onPanDelta: (dx, dy) => this.panByScreenDelta(dx, dy),
        onZoomWheel: (deltaY, clientX, clientY) => this.zoomAtScreenPoint(deltaY, clientX, clientY),
        onPlaceAt: (kind, worldX, worldY) => this.placeItemAt(kind, worldX, worldY),
        onDeleteItem: (id) => this.deleteItem(id),
        onDeleteNode: (index) => this.deleteNode(index),
        onInsertNode: (afterIndex, pt) => this.insertNode(afterIndex, pt),
        onToast: (msg) => this.ui.showToast(msg),
      },
    );

    this.ui = new EditorUi(host.container, {
      onToolChange: (next) => this.setTool(next),
      onPlaceKindChange: (kind) => {
        this.placeKind = kind;
        this.tool = 'place';
        this.syncAll();
      },
      onMutate: (mutator, commitHistory) => this.mutate(mutator, commitHistory),
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onPlaytest: (fromCamera) => this.startPlaytest(fromCamera, false),
      onStopPlaytest: () => this.stopPlaytest(),
      onStartVerify: () => this.startPlaytest(false, true),
      onLoadDoc: (doc) => this.loadDoc(doc),
      onSaveBlueprint: () => this.saveCurrentBlueprint(),
      onSaveAsNewBlueprint: () => this.saveAsNewBlueprint(),
      onDeleteBlueprint: (id) => this.deleteBlueprint(id),
      onDuplicateItem: (id) => this.duplicateItem(id),
      onDeleteItem: (id) => this.deleteItem(id),
      onDeleteNode: (index) => this.deleteNode(index),
      onFocusX: (x) => this.focusX(x),
      onPanToX: (x) => this.panToX(x),
      onZoomReset: () => this.resetCameraView(),
      onGenerateTerrain: (opts) => this.generateTerrain(opts),
      onApplyTerrainStamp: (stamp) => this.applyStamp(stamp),
      onRandomizeLook: () => this.randomizeLook(),
      onResetLevel: (kind) => this.resetLevel(kind),
      onExit: () => this.exit(),
      onPublishCourse: (opts) => this.publishCurrentCourse(opts),
      onImportCourseById: (idOrCode) => this.importCourseById(idOrCode),
    });

    this.onKeyDownBound = (e) => this.onKeyDown(e);
    window.addEventListener('keydown', this.onKeyDownBound, true);

    host.container.classList.add('editor-mode-edit');
    host.renderer.setEditorCamera(this.cam);
    this.rebuildPreviewNow();
    this.syncAll();
    this.gizmos.setVisible(true);
  }

  get mode(): EditorMode {
    return this.currentMode;
  }

  get isEditing(): boolean {
    return !this.destroyed && this.currentMode === 'edit';
  }

  get isPlaytesting(): boolean {
    return !this.destroyed && (this.currentMode === 'playtest' || this.currentMode === 'verify');
  }

  get doc(): CustomLevelDoc {
    return this.currentDoc;
  }

  get camera(): EditorCamera {
    return { ...this.cam };
  }

  private savedJsonForDoc(id: string): string {
    const match = this.blueprints.find((bp) => bp.id === id);
    return match ? JSON.stringify(normalizeCustomLevel(match.doc)) : '';
  }

  private isDirty(): boolean {
    return !this.lastSavedJson || JSON.stringify(this.currentDoc) !== this.lastSavedJson;
  }

  private resolveInitialDoc(initialDoc?: CustomLevelDoc): CustomLevelDoc {
    if (initialDoc) {
      const cloned = cloneCustomLevel(initialDoc);
      if (TEMPLATE_IDS.has(cloned.id)) cloned.id = makeUniqueCustomId(cloned.name);
      return normalizeCustomLevel(cloned);
    }
    const autosaved = this.store.loadAutosave();
    if (autosaved) return normalizeCustomLevel(cloneCustomLevel(autosaved));
    const starter = CUSTOM_TEMPLATES[0]?.build() ?? createBlankCustomLevel();
    const cloned = cloneCustomLevel(starter);
    cloned.id = makeUniqueCustomId(cloned.name);
    return normalizeCustomLevel(cloned);
  }

  private defaultCameraFor(doc: CustomLevelDoc): EditorCamera {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    const zoom = 0.72;
    // Shift camera slightly right of center so START (x=0) sits well inside the left side
    // while leaving room for the 268 px right inspector on desktop screens.
    const visibleW = Math.max(480, (rect.width || 1280) - (rect.width > 900 ? INSPECTOR_WIDTH_PX : 0));
    const inspectorBiasPx = rect.width > 900 ? INSPECTOR_WIDTH_PX * 0.5 : 0;
    const focusX = Math.max(240, Math.min(580, visibleW * 0.5 + inspectorBiasPx * 0.65) * 0.85);
    const groundY = sampleSurfaceY(doc.surface, Math.max(0, Math.min(doc.summitX, focusX)));
    return { x: Math.min(focusX, doc.summitX * 0.35), y: groundY - 75, zoom };
  }

  private getViewportWorldBounds(): { xMin: number; xMax: number; camX: number } | null {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const midY = rect.top + rect.height * 0.5;
    const rightPx = rect.right - (rect.width > 900 ? INSPECTOR_WIDTH_PX : 0);
    const leftW = this.host.renderer.screenToWorld(rect.left, midY);
    const rightW = this.host.renderer.screenToWorld(Math.max(rect.left + 80, rightPx), midY);
    if (!leftW || !rightW || !Number.isFinite(leftW.x) || !Number.isFinite(rightW.x)) return null;
    return {
      xMin: Math.min(leftW.x, rightW.x),
      xMax: Math.max(leftW.x, rightW.x),
      camX: this.cam.x,
    };
  }

  private syncViewportBounds(): void {
    const bounds = this.getViewportWorldBounds();
    const key = bounds ? `${Math.round(bounds.xMin)}:${Math.round(bounds.xMax)}:${Math.round(bounds.camX)}` : 'null';
    if (key === this.lastViewportKey) return;
    this.lastViewportKey = key;
    this.ui.updateViewport(bounds);
  }

  /** Called every animation frame by main.ts while editing. */
  frame(): void {
    if (this.destroyed || this.currentMode !== 'edit') return;
    this.gizmos.render();
    this.syncViewportBounds();
  }

  /** Called by main.ts whenever debug tools taint a running playtest/verify session. */
  markVerifyTainted(): void {
    if (this.currentMode === 'verify' && !this.verifyTainted) {
      this.verifyTainted = true;
      this.ui.showToast('Debug used — HR Clear Check invalidated. Restart to certify.');
    }
  }

  /** Restart the active playtest or verify run cleanly from its starting point. */
  restartPlaytest(): void {
    if (this.destroyed || this.currentMode === 'edit') return;
    const verify = this.currentMode === 'verify';
    this.startPlaytest(verify ? false : this.playtestFromCamera, verify);
  }

  /** Receive live SimEvents during playtest/verify to handle HR Clear Check certification. */
  onSimEvents(events: readonly SimEvent[], sim: Sim): void {
    if (this.destroyed || this.currentMode === 'edit') return;
    const winEvent = events.find((e): e is Extract<SimEvent, { type: 'win' }> => e.type === 'win');
    if (!winEvent) return;

    if (this.currentMode === 'verify') {
      const tainted =
        this.verifyTainted ||
        sim.debug.invincible ||
        sim.debug.infiniteFaith ||
        sim.debug.ignoreLures;
      if (tainted) {
        this.clearCheckResult = { passed: false };
        this.stopPlaytest();
        this.ui.showToast('Clear Check tainted by debug flags — retry cleanly to certify!');
        return;
      }
      const clearTimeMs = Math.max(100, Math.round(sim.wonAt ?? sim.runTimeMs ?? winEvent.seconds * 1000));
      this.currentDoc = {
        ...this.currentDoc,
        verified: true,
        clearTimeMs,
      };
      this.store.save(this.currentDoc);
      this.store.saveAutosave(this.currentDoc);
      this.blueprints = this.store.list();
      this.lastSavedJson = JSON.stringify(this.currentDoc);
      this.clearCheckResult = { passed: true, clearTimeMs };
      this.host.onCue?.('stamp');
      this.stopPlaytest();
      this.ui.showToast(`HR CERTIFIED! Cleared in ${(clearTimeMs / 1000).toFixed(1)}s`);
      this.ui.openShareModal(this.currentDoc);
    } else {
      this.ui.showToast('Summit reached! Press Tab to return to Field Architect.');
    }
  }

  loadDoc(nextDoc: CustomLevelDoc): void {
    if (this.destroyed) return;
    if (this.currentMode !== 'edit') this.stopPlaytest();
    this.clearPendingRebuild();
    this.dragSnapshot = null;
    this.dragGameplaySig = null;
    this.dragVisualSig = null;
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    const cloned = cloneCustomLevel(nextDoc);
    // Assign a fresh ID when starting from a built-in template so saving never overwrites another course.
    const isTemplate = TEMPLATE_IDS.has(cloned.id);
    if (isTemplate) cloned.id = makeUniqueCustomId(cloned.name);
    this.currentDoc = normalizeCustomLevel(cloned);
    this.lastSavedJson = isTemplate ? '' : this.savedJsonForDoc(this.currentDoc.id);
    this.docRevision++;
    this.selection = { kind: 'none' };
    this.clearCheckResult = null;
    this.cam = this.defaultCameraFor(this.currentDoc);
    this.host.renderer.setEditorCamera(this.cam);
    this.store.saveAutosave(this.currentDoc);
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    this.host.onCue?.('paper');
    this.ui.showToast(`Loaded "${this.currentDoc.name}"`);
  }

  private setTool(next: EditorTool): void {
    if (this.tool === next) return;
    this.tool = next;
    this.syncAll();
  }

  private setSelection(sel: EditorSelection): void {
    this.selection = sel;
    this.syncAll();
  }

  private clampSelection(): void {
    if (this.selection.kind === 'node') {
      if (this.selection.index < 0 || this.selection.index >= this.currentDoc.surface.length) {
        this.selection = { kind: 'none' };
      }
    } else if (this.selection.kind === 'item') {
      const selectedId = this.selection.id;
      if (!this.currentDoc.items.some((item) => item.id === selectedId)) {
        this.selection = { kind: 'none' };
      }
    }
  }

  private pushUndo(snapshot: CustomLevelDoc): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.splice(0, this.undoStack.length - MAX_HISTORY);
    }
    this.redoStack.length = 0;
  }

  private mutate(mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean): void {
    if (this.destroyed || this.currentMode !== 'edit') return;

    if (!commitHistory) {
      if (!this.dragSnapshot) {
        this.dragSnapshot = cloneCustomLevel(this.currentDoc);
        this.dragGameplaySig = gameplaySignature(this.dragSnapshot);
        this.dragVisualSig = visualSignature(this.dragSnapshot);
      }
      const prevSummitX = this.currentDoc.summitX;
      mutator(this.currentDoc);
      if (this.currentDoc.summitX < prevSummitX) {
        const minSafe = getMinSafeSummitX(this.currentDoc);
        if (this.currentDoc.summitX < minSafe) {
          this.currentDoc.summitX = minSafe;
        }
      }
      if (this.dragGameplaySig !== null && gameplaySignature(this.currentDoc) !== this.dragGameplaySig) {
        this.invalidateCertification();
      }
      const visualChanged = this.dragVisualSig !== null && visualSignature(this.currentDoc) !== this.dragVisualSig;
      this.clampSelection();
      this.issues = validateCustomLevel(this.currentDoc);
      this.syncAll();
      if (visualChanged) {
        this.docRevision++;
        this.scheduleDebouncedRebuild();
      }
      return;
    }

    const beforeSnapshot = this.dragSnapshot ?? cloneCustomLevel(this.currentDoc);
    const beforeGameplaySig = this.dragGameplaySig ?? gameplaySignature(beforeSnapshot);
    const beforeVisualSig = this.dragVisualSig ?? visualSignature(beforeSnapshot);
    const beforeFull = JSON.stringify(beforeSnapshot);
    const beforeSign = `${beforeSnapshot.name}\0${beforeSnapshot.author ?? ''}`;
    this.dragSnapshot = null;
    this.dragGameplaySig = null;
    this.dragVisualSig = null;

    const prevSummitX = this.currentDoc.summitX;
    mutator(this.currentDoc);
    if (this.currentDoc.summitX < prevSummitX) {
      const minSafe = getMinSafeSummitX(this.currentDoc);
      if (this.currentDoc.summitX < minSafe) {
        this.currentDoc.summitX = minSafe;
        this.ui.showToast(`Summit kept at x=${minSafe} so placed items stay safe.`);
      }
    }
    if (gameplaySignature(this.currentDoc) !== beforeGameplaySig) {
      this.invalidateCertification();
    }
    this.currentDoc = normalizeCustomLevel(this.currentDoc);
    const afterFull = JSON.stringify(this.currentDoc);
    const afterSign = `${this.currentDoc.name}\0${this.currentDoc.author ?? ''}`;
    const visualChanged = visualSignature(this.currentDoc) !== beforeVisualSig || afterSign !== beforeSign;

    if (afterFull !== beforeFull) {
      this.pushUndo(beforeSnapshot);
      this.store.saveAutosave(this.currentDoc);
    }

    this.clampSelection();
    this.issues = validateCustomLevel(this.currentDoc);
    if (visualChanged) {
      this.docRevision++;
      this.clearPendingRebuild();
      this.rebuildPreviewNow();
    }
    this.syncAll();
  }

  private invalidateCertification(): void {
    if (this.currentDoc.verified || this.currentDoc.clearTimeMs !== undefined) {
      this.currentDoc.verified = false;
      delete this.currentDoc.clearTimeMs;
      this.clearCheckResult = null;
    }
  }

  private undo(): void {
    if (this.destroyed || this.currentMode !== 'edit' || this.undoStack.length === 0) return;
    this.clearPendingRebuild();
    this.dragSnapshot = null;
    this.dragGameplaySig = null;
    this.dragVisualSig = null;
    const prev = this.undoStack.pop()!;
    this.redoStack.push(cloneCustomLevel(this.currentDoc));
    this.currentDoc = normalizeCustomLevel(prev);
    this.docRevision++;
    this.clampSelection();
    this.store.saveAutosave(this.currentDoc);
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private redo(): void {
    if (this.destroyed || this.currentMode !== 'edit' || this.redoStack.length === 0) return;
    this.clearPendingRebuild();
    this.dragSnapshot = null;
    this.dragGameplaySig = null;
    this.dragVisualSig = null;
    const next = this.redoStack.pop()!;
    this.undoStack.push(cloneCustomLevel(this.currentDoc));
    this.currentDoc = normalizeCustomLevel(next);
    this.docRevision++;
    this.clampSelection();
    this.store.saveAutosave(this.currentDoc);
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private nextItemId(kind: CustomItemKind): string {
    let candidate = '';
    do {
      candidate = `${kind}_${Date.now().toString(36)}_${this.nextItemSeq++}`;
    } while (this.currentDoc.items.some((item) => item.id === candidate));
    return candidate;
  }

  private placeItemAt(kind: CustomItemKind, worldX: number, worldY: number): void {
    if (this.currentDoc.items.length >= CUSTOM_LIMITS.maxItems) {
      this.ui.showToast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const clampedX = Math.round(Math.max(40, Math.min(this.currentDoc.summitX - 40, worldX)));
    const groundY = sampleSurfaceY(this.currentDoc.surface, clampedX);
    const yOffset = Math.round(Math.max(-360, Math.min(120, worldY - groundY)));
    const id = this.nextItemId(kind);
    const entry = getCatalogEntry(kind);
    const item = entry.create(id, clampedX, yOffset);
    this.mutate((doc) => {
      doc.items.push(item);
    }, true);
    this.selection = { kind: 'item', id };
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private duplicateItem(id: string): void {
    const src = this.currentDoc.items.find((item) => item.id === id);
    if (!src) return;
    if (this.currentDoc.items.length >= CUSTOM_LIMITS.maxItems) {
      this.ui.showToast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const nextId = this.nextItemId(src.kind);
    const copy: CustomItem = {
      ...src,
      id: nextId,
      x: Math.round(Math.min(this.currentDoc.summitX - 60, src.x + 120)),
    };
    this.mutate((doc) => {
      doc.items.push(copy);
    }, true);
    this.selection = { kind: 'item', id: nextId };
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private deleteItem(id: string): void {
    const exists = this.currentDoc.items.some((item) => item.id === id);
    if (!exists) return;
    this.mutate((doc) => {
      doc.items = doc.items.filter((item) => item.id !== id);
    }, true);
    if (this.selection.kind === 'item' && this.selection.id === id) {
      this.selection = { kind: 'none' };
      this.syncAll();
    }
    this.host.onCue?.('paper');
  }

  private insertNode(afterIndex: number, pt: Pt): void {
    if (this.currentDoc.surface.length >= CUSTOM_LIMITS.maxNodes) {
      this.ui.showToast(`Terrain node limit reached (${CUSTOM_LIMITS.maxNodes} max).`);
      return;
    }
    const newPt: Pt = { x: Math.round(pt.x), y: Math.round(pt.y) };
    this.mutate((doc) => {
      const idx = Math.max(0, Math.min(doc.surface.length, afterIndex + 1));
      doc.surface.splice(idx, 0, newPt);
    }, true);
    // Find the inserted node index after normalization.
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.currentDoc.surface.length; i++) {
      const p = this.currentDoc.surface[i];
      const d = Math.hypot(p.x - newPt.x, p.y - newPt.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    this.selection = { kind: 'node', index: bestIdx };
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private deleteNode(index: number): void {
    if (this.currentDoc.surface.length <= CUSTOM_LIMITS.minNodes) {
      this.ui.showToast(`At least ${CUSTOM_LIMITS.minNodes} terrain nodes are required.`);
      return;
    }
    if (index <= 0 || index >= this.currentDoc.surface.length - 1) {
      this.ui.showToast('Start and end terrain anchor nodes cannot be deleted.');
      return;
    }
    this.mutate((doc) => {
      doc.surface.splice(index, 1);
    }, true);
    this.selection = { kind: 'none' };
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private saveCurrentBlueprint(): void {
    const saved = this.store.save(this.currentDoc);
    this.store.saveAutosave(this.currentDoc);
    this.blueprints = this.store.list();
    this.lastSavedJson = JSON.stringify(this.currentDoc);
    this.syncAll();
    this.host.onCue?.('stamp');
    this.ui.showToast(`Saved "${saved.name}"`);
  }

  private saveAsNewBlueprint(): void {
    this.currentDoc = {
      ...this.currentDoc,
      id: makeUniqueCustomId(this.currentDoc.name),
    };
    const saved = this.store.save(this.currentDoc);
    this.store.saveAutosave(this.currentDoc);
    this.blueprints = this.store.list();
    this.lastSavedJson = JSON.stringify(this.currentDoc);
    this.syncAll();
    this.host.onCue?.('stamp');
    this.ui.showToast(`Saved new copy "${saved.name}"`);
  }

  private deleteBlueprint(id: string): void {
    this.store.remove(id);
    this.blueprints = this.store.list();
    if (this.currentDoc.id === id) this.lastSavedJson = '';
    this.syncAll();
    this.ui.showToast('Blueprint removed.');
  }

  private generateTerrain(opts: { length: number; steepness: number; roughness: number; peaks: number; seed: number }): void {
    const nextSurface = generateProceduralTerrain(opts);
    const nextSummitX = Math.max(CUSTOM_LIMITS.minLength, Math.min(CUSTOM_LIMITS.maxLength, Math.round(opts.length)));
    this.mutate((doc) => {
      doc.surface = nextSurface;
      const minSafe = getMinSafeSummitX(doc);
      doc.summitX = Math.max(nextSummitX, minSafe);
      const last = doc.surface[doc.surface.length - 1];
      if (last && last.x < doc.summitX) last.x = doc.summitX;
      doc.seed = opts.seed;
    }, true);
    this.cam = this.defaultCameraFor(this.currentDoc);
    this.applyCamera();
    this.host.onCue?.('stamp');
    this.ui.showToast('Generated new mountain profile.');
  }

  private applyStamp(stamp: TerrainStampKind): void {
    const stampX = Math.max(120, Math.min(this.currentDoc.summitX - 120, Math.round(this.cam.x)));
    this.mutate((doc) => {
      doc.surface = applyTerrainStamp(doc.surface, stampX, stamp);
    }, true);
    this.host.onCue?.('paper');
    this.ui.showToast(`Applied ${stamp} stamp at x=${stampX}.`);
  }

  private randomizeLook(): void {
    this.mutate((doc) => {
      doc.look = buildRandomHarmonizedLook();
    }, true);
    this.host.onCue?.('paper');
    this.ui.showToast('Synthesized a fresh original mood!');
  }

  private resetLevel(kind: 'items' | 'blank'): void {
    if (this.destroyed || this.currentMode !== 'edit') return;
    if (kind === 'items') {
      if (this.currentDoc.items.length === 0) return;
      const count = this.currentDoc.items.length;
      this.mutate((doc) => {
        doc.items = [];
      }, true);
      if (this.selection.kind === 'item') {
        this.selection = { kind: 'none' };
        this.syncAll();
      }
      this.host.onCue?.('paper');
      this.ui.showToast(`Cleared ${count} item${count === 1 ? '' : 's'}. Press Ctrl+Z to undo.`);
      return;
    }

    const blank = createBlankCustomLevel();
    const keepId = this.currentDoc.id;
    this.mutate((doc) => {
      doc.id = keepId;
      doc.name = blank.name;
      delete doc.author;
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
    this.selection = { kind: 'none' };
    this.cam = this.defaultCameraFor(this.currentDoc);
    this.applyCamera();
    this.syncAll();
    this.host.onCue?.('paper');
    this.ui.showToast('Reset to blank slope. Press Ctrl+Z to undo.');
  }

  private clampCamera(): void {
    const maxX = Math.max(this.currentDoc.summitX + 800, 2000);
    let minSurfY = 400;
    let maxSurfY = 6500;
    for (const p of this.currentDoc.surface) {
      if (p.y < minSurfY) minSurfY = p.y;
      if (p.y > maxSurfY) maxSurfY = p.y;
    }
    this.cam.x = Math.max(-500, Math.min(maxX, this.cam.x));
    this.cam.y = Math.max(minSurfY - 1200, Math.min(maxSurfY + 900, this.cam.y));
    this.cam.zoom = Math.max(0.2, Math.min(2.5, this.cam.zoom));
  }

  private applyCamera(): void {
    this.clampCamera();
    if (this.currentMode === 'edit') {
      this.host.renderer.setEditorCamera(this.cam);
      this.syncViewportBounds();
    }
  }

  private panToX(x: number): void {
    const clampedX = Math.max(0, Math.min(this.currentDoc.summitX, x));
    this.cam.x = clampedX;
    this.cam.y = sampleSurfaceY(this.currentDoc.surface, clampedX) - 70;
    this.applyCamera();
  }

  private zoomByFactor(factor: number): void {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    const cx = rect.left + (rect.width > 900 ? (rect.width - INSPECTOR_WIDTH_PX) * 0.5 : rect.width * 0.5);
    const cy = rect.top + rect.height * 0.5;
    const deltaY = -Math.log(factor) / 0.0012;
    this.zoomAtScreenPoint(deltaY, cx, cy);
  }

  private panByScreenDelta(dxScreen: number, dyScreen: number): void {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const w0 = this.host.renderer.screenToWorld(cx, cy);
    const w1 = this.host.renderer.screenToWorld(cx - dxScreen, cy - dyScreen);
    this.cam.x += w1.x - w0.x;
    this.cam.y += w1.y - w0.y;
    this.applyCamera();
  }

  private zoomAtScreenPoint(deltaY: number, clientX: number, clientY: number): void {
    const before = this.host.renderer.screenToWorld(clientX, clientY);
    const factor = Math.exp(-deltaY * 0.0012);
    this.cam.zoom = Math.max(0.2, Math.min(2.5, this.cam.zoom * factor));
    this.applyCamera();
    const after = this.host.renderer.screenToWorld(clientX, clientY);
    this.cam.x += before.x - after.x;
    this.cam.y += before.y - after.y;
    this.applyCamera();
  }

  private focusX(x: number): void {
    this.cam.x = x;
    this.cam.y = sampleSurfaceY(this.currentDoc.surface, x) - 70;
    if (this.cam.zoom < 0.65) this.cam.zoom = 0.72;
    this.applyCamera();
  }

  private resetCameraView(): void {
    if (this.selection.kind === 'item') {
      const selectedId = this.selection.id;
      const item = this.currentDoc.items.find((entry) => entry.id === selectedId);
      if (item) {
        this.cam = { x: item.x, y: sampleSurfaceY(this.currentDoc.surface, item.x) - 70, zoom: 0.85 };
        this.applyCamera();
        return;
      }
    } else if (this.selection.kind === 'node') {
      const pt = this.currentDoc.surface[this.selection.index];
      if (pt) {
        this.cam = { x: pt.x, y: pt.y - 70, zoom: 0.85 };
        this.applyCamera();
        return;
      }
    } else if (this.selection.kind === 'summit') {
      this.cam = {
        x: this.currentDoc.summitX,
        y: sampleSurfaceY(this.currentDoc.surface, this.currentDoc.summitX) - 90,
        zoom: 0.8,
      };
      this.applyCamera();
      return;
    }
    this.cam = this.defaultCameraFor(this.currentDoc);
    this.applyCamera();
  }

  private startPlaytest(fromCamera: boolean, verify: boolean): void {
    if (this.destroyed) return;
    this.clearPendingRebuild();
    this.dragSnapshot = null;
    this.dragGameplaySig = null;

    this.issues = validateCustomLevel(this.currentDoc);
    const firstError = this.issues.find((issue) => issue.severity === 'error');
    if (firstError) {
      if (typeof firstError.x === 'number') this.focusX(firstError.x);
      this.syncAll();
      this.ui.showToast(`Fix before ${verify ? 'Clear Check' : 'playtest'}: ${firstError.message}`);
      return;
    }

    let compiled: LevelDef;
    try {
      compiled = this.compileCurrentLevel();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not compile mountain';
      this.ui.showToast(msg);
      return;
    }

    this.playtestFromCamera = fromCamera && !verify;
    this.verifyTainted = false;
    this.currentMode = verify ? 'verify' : 'playtest';
    this.host.container.classList.remove('editor-mode-edit');
    this.gizmos.setVisible(false);
    this.host.renderer.setEditorCamera(null);

    let startX: number | undefined;
    if (!verify && fromCamera) {
      const center = this.cam.x;
      let candidate = Math.max(0, Math.min(this.currentDoc.summitX - 180, Math.round(center)));
      // Nudge spawn onto the left bank rim if the camera sits over a carved pit.
      for (const item of this.currentDoc.items) {
        if (!CUTOUT_KINDS.has(item.kind)) continue;
        const span = getEditorItemSpan(item);
        if (candidate >= span.x1 - 16 && candidate <= span.x2 + 16) {
          candidate = Math.max(0, Math.round(span.x1 - 50));
          this.ui.showToast('Nudged Test Here spawn clear of pit.');
          break;
        }
      }
      startX = candidate < 40 ? undefined : candidate;
    }

    this.host.startPlaytest({ level: compiled, startX, verify });
    this.syncAll();
    this.host.onCue?.('start');
  }

  private stopPlaytest(): void {
    if (this.destroyed || this.currentMode === 'edit') return;
    this.currentMode = 'edit';
    this.verifyTainted = false;
    this.host.container.classList.add('editor-mode-edit');
    this.host.renderer.setEditorCamera(this.cam);
    const preview = this.buildPreviewSim();
    if (preview) {
      this.host.stopPlaytest(preview);
    }
    this.gizmos.setVisible(true);
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private compileCurrentLevel(): LevelDef {
    const compiled = compileCustomLevel(this.currentDoc);
    // Tag compiled level id with docRevision so WorldView/Midground/Ambient rebuild static meshes on edits
    // while keeping Tab playtest & restartPlaytest on the same revision flat on GPU geometries.
    return { ...compiled, id: `${compiled.id}#r${this.docRevision}` };
  }

  private buildPreviewSim(): Sim | null {
    try {
      const compiled = this.compileCurrentLevel();
      return new Sim({
        level: compiled,
        seed: this.currentDoc.seed ?? 1337,
        mode: 'casual',
        loadout: compiled.defaultLoadout,
      });
    } catch {
      return null;
    }
  }

  private clearPendingRebuild(): void {
    if (this.rebuildTimer !== undefined) {
      window.clearTimeout(this.rebuildTimer);
      this.rebuildTimer = undefined;
    }
  }

  private scheduleDebouncedRebuild(): void {
    this.clearPendingRebuild();
    this.rebuildTimer = window.setTimeout(() => {
      this.rebuildTimer = undefined;
      if (this.currentMode === 'edit') this.rebuildPreviewNow();
    }, DRAG_REBUILD_DEBOUNCE_MS);
  }

  private rebuildPreviewNow(): void {
    if (this.destroyed || this.currentMode !== 'edit') return;
    const preview = this.buildPreviewSim();
    if (!preview) return;
    this.host.setPreviewSim(preview);
    this.host.renderer.setEditorCamera(this.cam);
  }

  private async publishCurrentCourse(opts: {
    title: string;
    author: string;
    description: string;
    allowRemix: boolean;
  }): Promise<CommunityCourseDetail> {
    const creatorClearMs = this.currentDoc.clearTimeMs;
    if (!this.currentDoc.verified || typeof creatorClearMs !== 'number' || creatorClearMs <= 0) {
      throw new Error('Pass HR Clear Check before publishing to the Community Board.');
    }
    const errors = this.issues.filter((i) => i.severity === 'error');
    if (errors.length > 0) {
      throw new Error(`Fix ${errors.length} validation error${errors.length === 1 ? '' : 's'} first.`);
    }
    const handle = setLocalHandle(opts.author);
    this.currentDoc = {
      ...this.currentDoc,
      name: opts.title.trim() || this.currentDoc.name,
      author: handle,
    };
    const code = encodeCustomLevel(this.currentDoc);
    const savedBp = this.store.save(this.currentDoc);
    this.store.saveAutosave(this.currentDoc);
    const published = await getCommunityService().publishCourse({
      existingId: savedBp.publishedCourseId,
      title: this.currentDoc.name,
      author: handle,
      description: opts.description,
      code,
      theme: this.currentDoc.theme,
      loadout: [...this.currentDoc.loadout],
      lockedLoadout: Boolean(this.currentDoc.lockedLoadout),
      lengthPx: Math.round(this.currentDoc.summitX),
      itemCount: this.currentDoc.items.length,
      allowRemix: opts.allowRemix,
      creatorClearMs,
      physicsVersion: COMMUNITY_PHYSICS_VERSION,
      codecVersion: COMMUNITY_CODEC_VERSION,
    });
    this.store.markPublished(this.currentDoc.id, published.id, published.shortCode);
    this.blueprints = this.store.list();
    this.lastSavedJson = JSON.stringify(this.currentDoc);
    this.host.onCue?.('stamp');
    this.syncAll();
    this.ui.showToast(`Published as #${published.shortCode}!`);
    return published;
  }

  private async importCourseById(idOrCode: string): Promise<void> {
    const course = await getCommunityService().getCourse(idOrCode);
    if (!course.allowRemix) {
      throw new Error(`Course #${course.shortCode} has remixing disabled by its creator.`);
    }
    const decoded = decodeCustomLevel(course.code);
    if (!decoded.ok) {
      throw new Error(decoded.error || 'Could not decode community course.');
    }
    this.loadDoc(decoded.doc);
  }

  private syncAll(): void {
    if (this.destroyed) return;
    this.gizmos.setState(this.currentDoc, this.tool, this.placeKind, this.selection);
    this.ui.update({
      doc: this.currentDoc,
      mode: this.currentMode,
      tool: this.tool,
      placeKind: this.placeKind,
      selection: this.selection,
      issues: this.issues,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      blueprints: this.blueprints,
      dirty: this.isDirty(),
      viewportBounds: this.getViewportWorldBounds(),
      clearCheckResult: this.clearCheckResult,
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.destroyed) return;
    if (isTypingTarget(event.target)) return;

    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.currentMode === 'edit') this.startPlaytest(false, false);
      else this.stopPlaytest();
      return;
    }

    if (this.currentMode !== 'edit') {
      return;
    }

    const mod = event.ctrlKey || event.metaKey;
    const lower = event.key.toLowerCase();

    if (mod && lower === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && lower === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }
    if (mod && lower === 's') {
      event.preventDefault();
      this.saveCurrentBlueprint();
      return;
    }
    if (mod && lower === 'd') {
      if (this.selection.kind === 'item') {
        event.preventDefault();
        this.duplicateItem(this.selection.id);
      }
      return;
    }

    if (mod || event.altKey) return;

    if (lower === 'v') {
      event.preventDefault();
      this.setTool('select');
    } else if (lower === 't') {
      event.preventDefault();
      this.setTool('terrain');
    } else if (lower === 'p') {
      event.preventDefault();
      this.setTool('place');
    } else if (lower === 'x') {
      event.preventDefault();
      this.setTool('erase');
    } else if (lower === 'f') {
      event.preventDefault();
      this.resetCameraView();
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      this.zoomByFactor(1.22);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      this.zoomByFactor(1 / 1.22);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.selection.kind === 'item') {
        event.preventDefault();
        this.deleteItem(this.selection.id);
      } else if (this.selection.kind === 'node') {
        event.preventDefault();
        this.deleteNode(this.selection.index);
      }
    } else if (event.key === 'Escape') {
      if (this.selection.kind !== 'none' || this.tool !== 'select') {
        event.preventDefault();
        this.selection = { kind: 'none' };
        this.tool = 'select';
        this.syncAll();
      }
    } else if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      event.preventDefault();
      const step = (event.shiftKey ? 420 : 180) / Math.max(0.25, this.cam.zoom);
      if (event.key === 'ArrowLeft') this.cam.x -= step;
      else if (event.key === 'ArrowRight') this.cam.x += step;
      else if (event.key === 'ArrowUp') this.cam.y -= step * 0.6;
      else if (event.key === 'ArrowDown') this.cam.y += step * 0.6;
      this.applyCamera();
    }
  }

  private exit(): void {
    this.store.saveAutosave(this.currentDoc);
    this.destroy();
    this.host.onExit();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearPendingRebuild();
    window.removeEventListener('keydown', this.onKeyDownBound, true);
    this.host.container.classList.remove('editor-mode-edit');
    this.host.renderer.setEditorCamera(null);
    this.gizmos.destroy();
    this.ui.destroy();
  }
}
