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
  type CustomRemixSource,
  type TerrainStampKind,
  type ValidationIssue,
} from '../sim/custom-level';
import { buildRandomHarmonizedLook } from './mood-presets';
import { CUSTOM_TEMPLATES } from '../sim/custom-templates';
import type { LevelDef, Pt } from '../sim/level';
import { Sim, type SimEvent } from '../sim/sim';
import type { EditorCamera, Renderer } from '../render/renderer';
import { getCatalogEntry } from './catalog';
import { EditorGizmos } from './gizmos';
import {
  clampCamera as clampEditorCamera,
  computeViewportWorldBounds,
  defaultCameraFor as computeDefaultCamera,
  focusCameraOnX,
  panCameraToX,
  resetCameraForSelection,
  zoomFactorToWheelDelta,
} from './editor-camera';
import {
  EditorHistory,
  gameplaySignature,
  visualSignature,
} from './editor-history';
import {
  CUTOUT_SET,
  getEditorItemAnchor,
  getEditorItemSpan,
  getMinSafeSummitX,
} from './item-geometry';
import {
  getSelectedItemIds,
  getSelectedNodeIndices,
  makeItemSelection,
  makeNodeSelection,
  type EditorSelection,
} from './selection';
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
} from './operations';
import { applyPrefabTerrain, BUILTIN_PREFABS, capturePrefab, instantiatePrefab, type PrefabDef } from './prefabs';
import { DEFAULT_BRUSH, DEFAULT_REPEAT, DEFAULT_SNAP, type RepeatSettings, type SnapSettings } from './settings';
import type { TerrainBrushSettings } from './terrain-brush';
import {
  BlueprintStore,
  PrefabStore,
  makeUniqueCustomId,
  type AutosaveSnapshot,
  type SavedBlueprint,
  type StorageError,
  type StorageErrorCode,
  type StorageResult,
} from './storage';
import { EditorUi } from './ui';
import { readOrientationStatus, type OrientationSignal } from './orientation';
import type { DocumentLoadRequest, DocumentLoadSource, EditorMode, EditorTool } from './types';
import { INSPECTOR_WIDTH_PX } from './utils';

const DRAG_REBUILD_DEBOUNCE_MS = 120;
const HOST_STYLE_ID = 'kga-editor-host-style';
const TEMPLATE_IDS = new Set<string>(CUSTOM_TEMPLATES.map((t) => t.build().id));

function ensureHostStyles(): void {
  if (document.getElementById(HOST_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HOST_STYLE_ID;
  style.textContent = `
#game.editor-mode-edit > .hud,
#game.editor-mode-edit > .touch-controls {
  display: none !important;
}
#game.editor-mode-edit,
#game.editor-mode-edit canvas {
  touch-action: none;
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

function isFocusedControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (isTypingTarget(target)) return true;
  const tag = target.tagName;
  return tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || target.getAttribute('role') === 'button';
}

function describeLoadAction(
  source: DocumentLoadSource,
  nextDoc: CustomLevelDoc,
  request: DocumentLoadRequest,
): string {
  const name = nextDoc.name?.trim() || 'Untitled Mountain';
  const target = request.targetLabel?.trim() || `"${name}"`;
  switch (source) {
    case 'template':
      return `starting template ${target}`;
    case 'recovery':
      return `restoring earlier draft ${target}`;
    case 'import':
      return `importing ${target}`;
    case 'remix':
      return `importing remix ${target}`;
    default:
      return `loading ${target}`;
  }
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
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
}

export class LevelEditorController {
  private readonly store = new BlueprintStore();
  private readonly prefabStore = new PrefabStore();
  private readonly gizmos: EditorGizmos;
  private readonly ui: EditorUi;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;

  private prefabs: PrefabDef[] = [...BUILTIN_PREFABS];
  private activePrefabId: string | null = null;
  private clipboard: { items: CustomItem[]; centerX: number } | null = null;
  private pastePreview: { items: CustomItem[]; label?: string } | null = null;
  private pasteCount = 0;
  private snap: SnapSettings = { ...DEFAULT_SNAP };
  private brush: TerrainBrushSettings = { ...DEFAULT_BRUSH };
  private repeat: RepeatSettings = { ...DEFAULT_REPEAT };

  private currentDoc: CustomLevelDoc;
  private currentMode: EditorMode = 'edit';
  private tool: EditorTool = 'select';
  private placeKind: CustomItemKind = 'bear';
  private selection: EditorSelection = { kind: 'none' };
  private issues: ValidationIssue[] = [];
  private blueprints: SavedBlueprint[] = [];
  private autosaveSnapshots: AutosaveSnapshot[] = [];
  private storageAvailable = true;
  private lastAutosaveErrorCode: StorageErrorCode | null = null;
  private lastAutosaveWarning: string | null = null;
  private clearCheckResult: { passed: boolean; clearTimeMs?: number } | null = null;
  private homeActive = false;
  private canResume = false;
  private resumeUpdatedAt: number | undefined;

  private readonly history = new EditorHistory();
  private lastViewportKey = '';

  private cam: EditorCamera = { x: 420, y: 300, zoom: 0.72 };
  private playtestFromCamera = false;
  private verifyTainted = false;
  private rebuildTimer: number | undefined;
  private nextItemSeq = 1;
  private docRevision = 0;
  private destroyed = false;

  constructor(
    private readonly host: LevelEditorHost,
    initialDoc?: CustomLevelDoc,
    initialRequest?: DocumentLoadRequest,
  ) {
    ensureHostStyles();
    this.blueprints = this.store.list();
    this.prefabs = [...BUILTIN_PREFABS, ...this.prefabStore.list()];
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    this.storageAvailable = this.store.isStorageAvailable();
    this.homeActive = !initialDoc;
    if (initialDoc) {
      this.currentDoc = this.resolveInitialDoc(initialDoc, initialRequest);
    } else {
      const welcomeDoc = this.resolveWelcomeDoc();
      this.currentDoc = welcomeDoc.doc;
      this.canResume = welcomeDoc.canResume;
      this.resumeUpdatedAt = welcomeDoc.updatedAt;
    }
    this.history.markSaved(this.currentDoc);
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
        onRepeatPlace: (kind, start, end, spacing, maxCount) =>
          this.repeatPlace(kind, start, end, spacing, maxCount),
        onPasteAt: (worldX, worldY) => this.pasteFromPreview(worldX, worldY),
        onToast: (msg) => this.ui.showToast(msg),
      },
    );

    this.ui = new EditorUi(host.container, {
      onToolChange: (next) => this.setTool(next),
      onPlaceKindChange: (kind) => {
        this.placeKind = kind;
        this.activePrefabId = null;
        this.pastePreview = null;
        this.tool = 'place';
        this.syncAll();
      },
      onMutate: (mutator, commitHistory) => this.mutate(mutator, commitHistory),
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onPlaytest: (fromCamera) => this.startPlaytest(fromCamera, false),
      onStopPlaytest: () => this.stopPlaytest(),
      onStartVerify: () => this.startPlaytest(false, true),
      onLoadDoc: (doc, request) => this.requestLoadDoc(doc, request ?? {}),
      onSaveBlueprint: () => this.saveCurrentBlueprint(),
      onSaveAsNewBlueprint: () => this.saveAsNewBlueprint(),
      onDeleteBlueprint: (id) => this.deleteBlueprint(id),
      onDuplicateItem: (id) => this.duplicateItem(id),
      onDeleteItem: (id) => this.deleteItem(id),
      onDeleteNode: (index) => this.deleteNode(index),
      onDeleteNodes: (indices) => this.deleteNodes(indices),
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
      onNewMountain: () => this.startNewMountainFromWelcome(),
      onContinueEditing: () => this.continueEditingFromWelcome(),
      onStartOrientation: () => this.startOrientation(),
      onClearSelection: () => this.clearSelectionAndTool(),
      onDropPlace: (kind, clientX, clientY) => this.dropPlaceAt(kind, clientX, clientY),
      onCue: (cue) => this.host.onCue?.(cue),
      onPrefabPlace: (id) => this.selectPrefabForPlacement(id),
      onSavePrefab: (name, includeTerrain) => this.saveSelectionAsPrefab(name, includeTerrain),
      onRenamePrefab: (id, name) => this.renamePrefab(id, name),
      onDeletePrefab: (id) => this.deletePrefab(id),
      onSnapChange: (settings) => this.updateSnap(settings),
      onBrushChange: (settings) => this.updateBrush(settings),
      onRepeatChange: (settings) => this.updateRepeat(settings),
      onAlignSelection: (mode) => this.alignSelection(mode),
      onDistributeSelection: (axis) => this.distributeSelection(axis),
      onSetSelectionLocked: (locked) => this.setSelectionLocked(locked),
      onDuplicateSelection: () => this.duplicateSelection(),
      onDeleteSelection: () => this.deleteSelection(),
      onPasteFromClipboard: () => this.pasteClipboard(),
      onCopySelection: () => this.copySelection(),
      onCutSelection: () => this.cutSelection(),
      onToggleItemLock: (id, locked) => this.setItemLocked(id, locked),
    });

    this.onKeyDownBound = (e) => this.onKeyDown(e);
    window.addEventListener('keydown', this.onKeyDownBound, true);

    host.container.classList.add('editor-mode-edit');
    host.renderer.setEditorCamera(this.cam);
    this.rebuildPreviewNow();
    this.syncAll();
    this.gizmos.setVisible(!this.homeActive);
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

  private isDirty(): boolean {
    return this.history.isDirty(this.currentDoc);
  }

  private resolveLoadSource(doc: CustomLevelDoc): DocumentLoadSource {
    if (TEMPLATE_IDS.has(doc.id)) return 'template';
    return 'import';
  }

  private uniqueLocalId(name: string): string {
    let id = makeUniqueCustomId(name);
    for (let i = 0; i < 8 && this.blueprints.some((bp) => bp.id === id); i++) {
      id = makeUniqueCustomId(name);
    }
    return id;
  }

  private prepareDocumentForLoad(
    nextDoc: CustomLevelDoc,
    request: DocumentLoadRequest,
  ): { doc: CustomLevelDoc; source: DocumentLoadSource } {
    const source = request.source ?? this.resolveLoadSource(nextDoc);
    const cloned = cloneCustomLevel(nextDoc);

    if (source === 'blueprint' || source === 'recovery') {
      return { doc: normalizeCustomLevel(cloned), source };
    }

    // Templates, imports and remixes always get an independent local identity so
    // saving them can never overwrite another blueprint or published course.
    if (source === 'import' || source === 'remix') {
      const originAuthor = request.origin?.author?.trim() || cloned.author?.trim() || '';
      const originTitle = request.origin?.title?.trim() || cloned.name?.trim() || '';
      if (!cloned.remixOf) {
        const remix: CustomRemixSource = {};
        if (originTitle) remix.title = originTitle;
        if (originAuthor) remix.author = originAuthor;
        if (request.origin?.shortCode) remix.shortCode = request.origin.shortCode;
        if (request.origin?.courseId) remix.courseId = request.origin.courseId;
        if (Object.keys(remix).length > 0) cloned.remixOf = remix;
      }
      if (!cloned.author && request.origin?.author) cloned.author = request.origin.author;
    }

    cloned.id = this.uniqueLocalId(cloned.name || 'Untitled Mountain');
    // New identities must pass their own Clear Check before publishing.
    cloned.verified = false;
    delete cloned.clearTimeMs;
    return { doc: normalizeCustomLevel(cloned), source };
  }

  private resolveInitialDoc(
    initialDoc?: CustomLevelDoc,
    initialRequest?: DocumentLoadRequest,
  ): CustomLevelDoc {
    if (initialDoc) {
      const request: DocumentLoadRequest = initialRequest ?? {
        source: this.resolveLoadSource(initialDoc),
      };
      return this.prepareDocumentForLoad(initialDoc, request).doc;
    }
    const autosaved = this.store.loadAutosave();
    if (autosaved) return normalizeCustomLevel(cloneCustomLevel(autosaved));
    const starter = CUSTOM_TEMPLATES[0]?.build() ?? createBlankCustomLevel();
    const cloned = cloneCustomLevel(starter);
    cloned.id = this.uniqueLocalId(cloned.name);
    cloned.verified = false;
    delete cloned.clearTimeMs;
    return normalizeCustomLevel(cloned);
  }

  private resolveWelcomeDoc(): { doc: CustomLevelDoc; canResume: boolean; updatedAt?: number } {
    const autosaved = this.store.loadAutosave();
    if (autosaved) {
      const doc = normalizeCustomLevel(cloneCustomLevel(autosaved));
      const matching = this.blueprints.find((bp) => bp.id === doc.id);
      return {
        doc,
        canResume: true,
        updatedAt: matching?.updatedAt ?? this.autosaveSnapshots[0]?.savedAt,
      };
    }
    if (this.blueprints.length > 0) {
      const latest = [...this.blueprints].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      return {
        doc: normalizeCustomLevel(cloneCustomLevel(latest.doc)),
        canResume: true,
        updatedAt: latest.updatedAt,
      };
    }
    const starter = CUSTOM_TEMPLATES[0]?.build() ?? createBlankCustomLevel();
    const cloned = cloneCustomLevel(starter);
    cloned.id = this.uniqueLocalId(cloned.name);
    cloned.verified = false;
    delete cloned.clearTimeMs;
    return { doc: normalizeCustomLevel(cloned), canResume: false };
  }

  private defaultCameraFor(doc: CustomLevelDoc): EditorCamera {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    return computeDefaultCamera(doc, rect.width);
  }

  private getViewportWorldBounds(): { xMin: number; xMax: number; camX: number } | null {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    return computeViewportWorldBounds(this.cam, rect, (cx, cy) => this.host.renderer.screenToWorld(cx, cy));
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
    this.ui.setContextAnchor(this.selectionAnchor());
    this.ui.frame();
  }

  private selectionAnchor(): { x: number; y: number } | null {
    if (this.homeActive) return null;
    const sel = this.selection;
    const itemIds = getSelectedItemIds(sel);
    if (itemIds.length > 0) {
      let sx = 0;
      let sy = 0;
      let count = 0;
      for (const id of itemIds) {
        const item = this.currentDoc.items.find((it) => it.id === id);
        if (!item) continue;
        const anchor = getEditorItemAnchor(item, this.currentDoc.surface);
        sx += anchor.x;
        sy += anchor.y;
        count++;
      }
      if (count === 0) return null;
      return this.host.renderer.worldToScreen(sx / count, sy / count);
    }
    const nodeIndices = getSelectedNodeIndices(sel);
    if (nodeIndices.length > 0) {
      let sx = 0;
      let sy = 0;
      let count = 0;
      for (const idx of nodeIndices) {
        const pt = this.currentDoc.surface[idx];
        if (!pt) continue;
        sx += pt.x;
        sy += pt.y;
        count++;
      }
      if (count === 0) return null;
      return this.host.renderer.worldToScreen(sx / count, sy / count);
    }
    if (sel.kind === 'summit') {
      const y = sampleSurfaceY(this.currentDoc.surface, this.currentDoc.summitX) - 42;
      return this.host.renderer.worldToScreen(this.currentDoc.summitX, y);
    }
    return null;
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
      const saveRes = this.store.save(this.currentDoc);
      this.storageAvailable = saveRes.ok ? this.store.isStorageAvailable() : saveRes.error.storageAvailable;
      if (saveRes.ok) {
        this.blueprints = this.store.list();
        this.history.markSaved(this.currentDoc);
      }
      this.autosaveCurrent();
      this.clearCheckResult = { passed: true, clearTimeMs };
      this.host.onCue?.('stamp');
      this.stopPlaytest();
      const certifiedLine = `HR CERTIFIED! Cleared in ${(clearTimeMs / 1000).toFixed(1)}s`;
      if (saveRes.ok) {
        this.ui.showToast(certifiedLine);
        this.ui.openShareModal(this.currentDoc);
      } else {
        this.ui.showToast(`${certifiedLine} — saving failed, export a copy.`);
        this.openStorageError(saveRes.error, () => this.persistCurrentBlueprint());
      }
    } else {
      this.ui.showToast('Summit reached! Press Ctrl+Enter to return to Field Architect.');
    }
  }

  private autosaveCurrent(): StorageResult<CustomLevelDoc> {
    const res = this.store.saveAutosave(this.currentDoc);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    if (!res.ok) {
      if (this.lastAutosaveErrorCode !== res.error.code) {
        this.lastAutosaveErrorCode = res.error.code;
        this.ui.showToast(`Autosave unavailable — use Save and keep an exported copy.`);
      }
    } else {
      this.lastAutosaveErrorCode = null;
      if (res.warning && this.lastAutosaveWarning !== res.warning) {
        this.lastAutosaveWarning = res.warning;
        this.ui.showToast('Draft saved, but autosave recovery history could not be updated.');
      } else if (!res.warning) {
        this.lastAutosaveWarning = null;
      }
    }
    return res;
  }

  loadDoc(nextDoc: CustomLevelDoc, request: DocumentLoadRequest = {}): void {
    this.requestLoadDoc(nextDoc, request);
  }

  private requestLoadDoc(nextDoc: CustomLevelDoc, request: DocumentLoadRequest): void {
    if (this.destroyed) return;
    const source = request.source ?? this.resolveLoadSource(nextDoc);
    const action = describeLoadAction(source, nextDoc, { ...request, source });
    const proceed = () => this.applyLoadDoc(nextDoc, { ...request, source });
    if (!this.isDirty()) {
      proceed();
      return;
    }
    this.ui.openUnsavedDialog({
      docName: this.currentDoc.name,
      actionLabel: action,
      onSave: () => {
        const res = this.persistCurrentBlueprint();
        if (res.ok) {
          this.host.onCue?.('stamp');
          this.ui.showToast(`Saved "${res.value.name}"`);
          proceed();
        }
        return res;
      },
      onDiscard: () => {
        proceed();
      },
      onCancel: () => {
        if (request.returnToBlueprints) this.ui.openBlueprintsModal();
        else this.ui.closeModal();
      },
    });
  }

  private applyLoadDoc(nextDoc: CustomLevelDoc, request: DocumentLoadRequest, silent = false): void {
    if (this.destroyed) return;
    const wasPlaytesting = this.currentMode !== 'edit';
    this.homeActive = false;
    this.gizmos.setVisible(true);
    this.clearPendingRebuild();
    const prepared = this.prepareDocumentForLoad(nextDoc, request);
    this.currentDoc = prepared.doc;
    this.history.reset(this.currentDoc);
    this.docRevision++;
    this.selection = { kind: 'none' };
    this.activePrefabId = null;
    this.pastePreview = null;
    this.clearCheckResult = null;
    this.cam = this.defaultCameraFor(this.currentDoc);
    this.issues = validateCustomLevel(this.currentDoc);
    if (wasPlaytesting) {
      this.currentMode = 'edit';
      this.verifyTainted = false;
      this.host.container.classList.add('editor-mode-edit');
      const preview = this.buildPreviewSim();
      if (preview) {
        this.host.stopPlaytest(preview);
      }
      this.host.renderer.setEditorCamera(this.cam);
    } else {
      this.host.renderer.setEditorCamera(this.cam);
      this.rebuildPreviewNow();
    }
    this.autosaveCurrent();
    this.ui.closeModal();
    this.syncAll();
    if (silent) return;
    this.host.onCue?.('paper');
    if (prepared.source === 'recovery') {
      this.ui.showToast(`Restored earlier draft "${this.currentDoc.name}".`);
    } else if (prepared.source === 'import' || prepared.source === 'remix') {
      this.ui.showToast(`Imported "${this.currentDoc.name}" as a new local blueprint.`);
    } else if (prepared.source === 'template') {
      this.ui.showToast(`Started template "${this.currentDoc.name}".`);
    } else {
      this.ui.showToast(`Loaded "${this.currentDoc.name}".`);
    }
  }

  private setTool(next: EditorTool): void {
    if (this.tool === next) return;
    this.tool = next;
    if (next !== 'place') {
      this.activePrefabId = null;
      this.pastePreview = null;
    }
    if (next !== 'select') {
      this.pastePreview = null;
    }
    this.syncAll();
  }

  private setSelection(sel: EditorSelection): void {
    this.selection = sel;
    this.syncAll();
  }

  private clampSelection(): void {
    if (this.selection.kind === 'node' || this.selection.kind === 'nodes') {
      const valid = getSelectedNodeIndices(this.selection).filter(
        (idx) => idx >= 0 && idx < this.currentDoc.surface.length,
      );
      this.selection = makeNodeSelection(valid);
    } else if (this.selection.kind === 'item' || this.selection.kind === 'items') {
      const existing = new Set(this.currentDoc.items.map((item) => item.id));
      const valid = getSelectedItemIds(this.selection).filter((id) => existing.has(id));
      this.selection = makeItemSelection(valid);
    }
  }

  private mutate(mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean): void {
    if (this.destroyed || this.currentMode !== 'edit') return;

    if (!commitHistory) {
      const dragBaseline = this.history.ensureDragSnapshot(this.currentDoc);
      const beforeSurface = this.docSurfaceKey(this.currentDoc);
      const beforeLoadout = this.docLoadoutKey(this.currentDoc);
      const prevSummitX = this.currentDoc.summitX;
      mutator(this.currentDoc);
      if (this.currentDoc.summitX < prevSummitX) {
        const minSafe = getMinSafeSummitX(this.currentDoc);
        if (this.currentDoc.summitX < minSafe) {
          this.currentDoc.summitX = minSafe;
        }
      }
      if (gameplaySignature(this.currentDoc) !== dragBaseline.gameplaySig) {
        this.invalidateCertification();
      }
      const visualChanged = visualSignature(this.currentDoc) !== dragBaseline.visualSig;
      this.clampSelection();
      this.issues = validateCustomLevel(this.currentDoc);
      this.syncAll();
      if (visualChanged) {
        this.docRevision++;
        this.scheduleDebouncedRebuild();
      }
      this.notifyDocChangeSenses(beforeSurface, beforeLoadout);
      return;
    }

    const baseline = this.history.consumeCommitBaseline(this.currentDoc);

    const beforeSurface = this.docSurfaceKey(this.currentDoc);
    const beforeLoadout = this.docLoadoutKey(this.currentDoc);
    const prevSummitX = this.currentDoc.summitX;
    mutator(this.currentDoc);
    if (this.currentDoc.summitX < prevSummitX) {
      const minSafe = getMinSafeSummitX(this.currentDoc);
      if (this.currentDoc.summitX < minSafe) {
        this.currentDoc.summitX = minSafe;
        this.ui.showToast(`Summit kept at x=${minSafe} so placed items stay safe.`);
      }
    }
    if (gameplaySignature(this.currentDoc) !== baseline.gameplaySig) {
      this.invalidateCertification();
    }
    this.currentDoc = normalizeCustomLevel(this.currentDoc);
    const afterFull = JSON.stringify(this.currentDoc);
    const afterSign = `${this.currentDoc.name}\0${this.currentDoc.author ?? ''}`;
    const visualChanged = visualSignature(this.currentDoc) !== baseline.visualSig || afterSign !== baseline.signKey;

    if (afterFull !== baseline.fullJson) {
      this.history.pushUndo(baseline.snapshot);
      this.autosaveCurrent();
    }

    this.clampSelection();
    this.issues = validateCustomLevel(this.currentDoc);
    if (visualChanged) {
      this.docRevision++;
      this.clearPendingRebuild();
      this.rebuildPreviewNow();
    }
    this.syncAll();
    this.notifyDocChangeSenses(beforeSurface, beforeLoadout);
  }

  private docSurfaceKey(doc: CustomLevelDoc): string {
    return doc.surface.map((p) => `${p.x},${p.y}`).join('|');
  }

  private docLoadoutKey(doc: CustomLevelDoc): string {
    return doc.loadout.join(',');
  }

  private notifyDocChangeSenses(beforeSurface: string, beforeLoadout: string): void {
    if (this.homeActive) return;
    if (this.docSurfaceKey(this.currentDoc) !== beforeSurface) {
      this.notifyOrientation({ type: 'terrain' });
    }
    if (this.docLoadoutKey(this.currentDoc) !== beforeLoadout) {
      this.notifyOrientation({ type: 'powers' });
    }
  }

  private invalidateCertification(): void {
    if (this.currentDoc.verified || this.currentDoc.clearTimeMs !== undefined) {
      this.currentDoc.verified = false;
      delete this.currentDoc.clearTimeMs;
      this.clearCheckResult = null;
    }
  }

  private undo(): void {
    if (this.destroyed || this.currentMode !== 'edit' || !this.history.canUndo) return;
    this.clearPendingRebuild();
    const prev = this.history.undo(this.currentDoc);
    if (!prev) return;
    this.currentDoc = prev;
    this.docRevision++;
    this.clampSelection();
    this.autosaveCurrent();
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private redo(): void {
    if (this.destroyed || this.currentMode !== 'edit' || !this.history.canRedo) return;
    this.clearPendingRebuild();
    const next = this.history.redo(this.currentDoc);
    if (!next) return;
    this.currentDoc = next;
    this.docRevision++;
    this.clampSelection();
    this.autosaveCurrent();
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

  private snapXValue(x: number): number {
    const raw = this.snap.enabled && this.snap.step > 0 ? Math.round(x / this.snap.step) * this.snap.step : Math.round(x);
    return raw;
  }

  private placeItemAt(kind: CustomItemKind, worldX: number, worldY: number): void {
    if (this.activePrefabId) {
      this.placePrefabAt(this.activePrefabId, worldX, worldY);
      return;
    }
    if (this.currentDoc.items.length >= CUSTOM_LIMITS.maxItems) {
      this.ui.showToast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const clampedX = Math.max(40, Math.min(this.currentDoc.summitX - 40, this.snapXValue(worldX)));
    const groundY = sampleSurfaceY(this.currentDoc.surface, clampedX);
    const yOffset = Math.round(Math.max(-360, Math.min(120, worldY - groundY)));
    const id = this.nextItemId(kind);
    const entry = getCatalogEntry(kind);
    const item = entry.create(id, clampedX, yOffset);
    this.ui.noteRecentKind(kind);
    this.mutate((doc) => {
      doc.items.push(item);
    }, true);
    this.selection = { kind: 'item', id };
    this.syncAll();
    this.notifyOrientation({ type: 'place', kind });
    this.host.onCue?.('paper');
  }

  private duplicateItem(id: string): void {
    this.duplicateSelection([id]);
  }

  private duplicateSelection(explicitIds?: readonly string[]): void {
    const ids = explicitIds ?? getSelectedItemIds(this.selection);
    const source = this.currentDoc.items.filter((it) => ids.includes(it.id) && !it.locked);
    if (source.length === 0) {
      if (ids.length > 0) this.ui.showToast('Locked objects cannot be duplicated — unlock them first.');
      return;
    }
    const room = CUSTOM_LIMITS.maxItems - this.currentDoc.items.length;
    if (room <= 0) {
      this.ui.showToast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const trimmed = source.slice(0, room);
    const nextId = makeIdGenerator(this.currentDoc);
    const stride = this.snap.enabled ? Math.max(120, this.snap.step * 4) : 120;
    const copies = cloneItemGroup(trimmed, nextId, {
      dx: stride,
      summitX: this.currentDoc.summitX,
      keepExternalTargets: true,
    });
    this.mutate((doc) => {
      doc.items.push(...copies);
    }, true);
    this.selection = makeItemSelection(copies.map((c) => c.id));
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private deleteItem(id: string): void {
    this.deleteSelection([id]);
  }

  private deleteSelection(explicitIds?: readonly string[]): void {
    const ids = explicitIds ?? getSelectedItemIds(this.selection);
    const targets = this.currentDoc.items.filter((it) => ids.includes(it.id));
    if (targets.length === 0) return;
    const unlocked = targets.filter((it) => !it.locked);
    const lockedCount = targets.length - unlocked.length;
    if (unlocked.length === 0) {
      this.ui.showToast('Locked objects are protected — unlock them to delete.');
      return;
    }
    const removeIds = new Set(unlocked.map((it) => it.id));
    this.mutate((doc) => {
      doc.items = doc.items.filter((item) => !removeIds.has(item.id));
    }, true);
    this.clampSelection();
    this.syncAll();
    if (lockedCount > 0) {
      this.ui.showToast(`Deleted ${unlocked.length}; ${lockedCount} locked object${lockedCount === 1 ? '' : 's'} kept.`);
    }
    this.host.onCue?.('paper');
  }

  private setSelectionLocked(locked: boolean, explicitIds?: readonly string[]): void {
    const ids = explicitIds ?? getSelectedItemIds(this.selection);
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    let changed = 0;
    this.mutate((doc) => {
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
      this.syncAll();
      this.ui.showToast(
        locked
          ? `Locked ${changed} object${changed === 1 ? '' : 's'}.`
          : `Unlocked ${changed} object${changed === 1 ? '' : 's'}.`,
      );
    }
  }

  private setItemLocked(id: string, locked: boolean): void {
    this.setSelectionLocked(locked, [id]);
  }

  private alignSelection(mode: AlignMode): void {
    const ids = getSelectedItemIds(this.selection);
    if (ids.length < 2) return;
    const step = this.snap.enabled ? this.snap.step : null;
    this.mutate((doc) => {
      alignItems(doc, ids, mode, step);
    }, true);
    this.syncAll();
    this.host.onCue?.('paper');
  }

  private distributeSelection(axis: 'x' | 'y'): void {
    const ids = getSelectedItemIds(this.selection);
    if (ids.length < 3) {
      this.ui.showToast('Select at least three objects to distribute evenly.');
      return;
    }
    this.mutate((doc) => {
      distributeItems(doc, ids, axis);
    }, true);
    this.syncAll();
    this.host.onCue?.('paper');
  }

  // ── CLIPBOARD ──────────────────────────────────────────────────────────────

  private captureSelectionToClipboard(explicitIds?: readonly string[]): boolean {
    const ids = explicitIds ?? getSelectedItemIds(this.selection);
    const items = this.currentDoc.items.filter((it) => ids.includes(it.id));
    if (items.length === 0) return false;
    const clones = items.map((it) => ({ ...it }));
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

  private copySelection(): void {
    if (this.currentMode !== 'edit') return;
    if (!this.captureSelectionToClipboard()) return;
    const count = this.clipboard?.items.length ?? 0;
    this.syncAll();
    this.ui.showToast(`Copied ${count} object${count === 1 ? '' : 's'}.`);
  }

  private cutSelection(): void {
    if (this.currentMode !== 'edit') return;
    const ids = getSelectedItemIds(this.selection);
    const unlockedIds = this.currentDoc.items.filter((it) => ids.includes(it.id) && !it.locked).map((it) => it.id);
    if (unlockedIds.length === 0) {
      if (ids.length > 0) this.ui.showToast('Locked objects are protected — unlock them to cut.');
      return;
    }
    this.captureSelectionToClipboard(unlockedIds);
    const count = unlockedIds.length;
    const idSet = new Set(unlockedIds);
    this.mutate((doc) => {
      doc.items = doc.items.filter((it) => !idSet.has(it.id));
    }, true);
    this.selection = makeItemSelection(ids.filter((id) => !idSet.has(id)));
    this.syncAll();
    this.ui.showToast(`Cut ${count} object${count === 1 ? '' : 's'}.`);
    this.host.onCue?.('paper');
  }

  private pasteClipboardAt(worldX?: number): void {
    if (this.currentMode !== 'edit') return;
    const clip = this.clipboard;
    if (!clip) {
      this.ui.showToast('Clipboard is empty — copy a selection first.');
      return;
    }
    const room = CUSTOM_LIMITS.maxItems - this.currentDoc.items.length;
    if (room <= 0) {
      this.ui.showToast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    if (clip.items.length > room) {
      this.ui.showToast(`Only ${room} item slot${room === 1 ? '' : 's'} left — cannot paste ${clip.items.length}.`);
      return;
    }
    const stride = this.snap.enabled ? Math.max(120, this.snap.step * 4) : 120;
    this.pasteCount++;
    const dx = worldX !== undefined ? Math.round(worldX) - clip.centerX : this.pasteCount * stride;
    const nextId = makeIdGenerator(this.currentDoc);
    const copies = cloneItemGroup(clip.items, nextId, {
      dx,
      summitX: this.currentDoc.summitX,
      keepExternalTargets: true,
    });
    this.mutate((doc) => {
      doc.items.push(...copies);
    }, true);
    this.selection = makeItemSelection(copies.map((c) => c.id));
    this.pastePreview = null;
    this.syncAll();
    this.ui.showToast(`Pasted ${copies.length} object${copies.length === 1 ? '' : 's'}.`);
    this.host.onCue?.('paper');
  }

  private pasteClipboard(): void {
    this.pasteClipboardAt();
  }

  private startPastePreview(): void {
    if (this.currentMode !== 'edit') return;
    if (!this.clipboard) {
      this.ui.showToast('Clipboard is empty — copy a selection first.');
      return;
    }
    const clip = this.clipboard;
    const relative = clip.items.map((it) => ({ ...it, x: Math.round(it.x - clip.centerX) }));
    this.pastePreview = { items: relative, label: `Paste ${relative.length} object${relative.length === 1 ? '' : 's'}` };
    this.activePrefabId = null;
    this.tool = 'select';
    this.syncAll();
  }

  private pasteFromPreview(worldX: number, _worldY: number): void {
    if (!this.clipboard) {
      this.pastePreview = null;
      this.syncAll();
      return;
    }
    this.pasteClipboardAt(worldX);
  }

  // ── REPEAT PLACEMENT ───────────────────────────────────────────────────────

  private repeatPlace(
    kind: CustomItemKind,
    start: Pt,
    end: Pt,
    spacing: number,
    maxCount: number,
  ): void {
    if (this.currentMode !== 'edit') return;
    const entry = getCatalogEntry(kind);
    const nextId = makeIdGenerator(this.currentDoc);
    const built = buildRepeatItems(
      this.currentDoc,
      kind,
      entry.create,
      start.x,
      start.y,
      end.x,
      end.y,
      spacing,
      maxCount,
      nextId,
    );
    if (built.items.length === 0) {
      this.ui.showToast('No valid placement spots — check bounds and item limit.');
      return;
    }
    const ids = built.items.map((it) => it.id);
    this.mutate((doc) => {
      doc.items.push(...built.items);
    }, true);
    this.selection = makeItemSelection(ids);
    this.ui.noteRecentKind(kind);
    this.syncAll();
    this.ui.showToast(
      `Placed ${built.items.length} × ${entry.shortLabel}${built.skipped > 0 ? ` (${built.skipped} skipped)` : ''}.`,
    );
    this.notifyOrientation({ type: 'place', kind });
    this.host.onCue?.('paper');
  }

  // ── PREFABS ────────────────────────────────────────────────────────────────

  private refreshPrefabs(): void {
    this.prefabs = [...BUILTIN_PREFABS, ...this.prefabStore.list()];
  }

  private selectPrefabForPlacement(id: string): void {
    const prefab = this.prefabs.find((p) => p.id === id);
    if (!prefab) return;
    this.activePrefabId = id;
    this.pastePreview = null;
    this.tool = 'place';
    this.syncAll();
    this.ui.showToast(`Placing prefab "${prefab.name}" — click the mountain. Esc cancels.`);
  }

  private placePrefabAt(prefabId: string, worldX: number, _worldY: number): void {
    const prefab = this.prefabs.find((p) => p.id === prefabId);
    if (!prefab) return;
    if (this.currentDoc.items.length >= CUSTOM_LIMITS.maxItems) {
      this.ui.showToast(`Item limit reached (${CUSTOM_LIMITS.maxItems} max).`);
      return;
    }
    const targetX = Math.max(40, Math.min(this.currentDoc.summitX - 40, this.snapXValue(worldX)));
    const nextId = makeIdGenerator(this.currentDoc);
    const placement = instantiatePrefab(prefab, this.currentDoc, targetX, nextId);
    if (placement.items.length === 0) {
      this.ui.showToast('No room to place that prefab.');
      return;
    }
    const ids = placement.items.map((it) => it.id);
    const hasTerrain = Boolean(prefab.terrain && prefab.terrain.nodes.length >= 2);
    this.mutate((doc) => {
      doc.items.push(...placement.items);
      if (hasTerrain) applyPrefabTerrain(doc, prefab, targetX);
    }, true);
    this.selection = makeItemSelection(ids);
    this.syncAll();
    const firstKind = placement.items[0]?.kind;
    if (firstKind) this.notifyOrientation({ type: 'place', kind: firstKind });
    this.ui.showToast(
      `Placed prefab "${prefab.name}" (${placement.items.length} object${placement.items.length === 1 ? '' : 's'}${placement.skippedItems > 0 ? `, ${placement.skippedItems} skipped` : ''}).`,
    );
    this.host.onCue?.('paper');
  }

  private uniquePrefabId(name: string): string {
    let id = makeUniqueCustomId(name).replace(/^custom-/, 'prefab-');
    for (let i = 0; i < 8 && this.prefabs.some((p) => p.id === id); i++) {
      id = makeUniqueCustomId(name).replace(/^custom-/, 'prefab-');
    }
    return id;
  }

  private saveSelectionAsPrefab(name: string, includeTerrain: boolean): void {
    const ids = getSelectedItemIds(this.selection);
    if (ids.length === 0) {
      this.ui.showToast('Select one or more objects to save as a prefab.');
      return;
    }
    const prefab = capturePrefab(this.currentDoc, ids, name, includeTerrain, this.uniquePrefabId(name || 'prefab'));
    if (!prefab) {
      this.ui.showToast('Nothing to save in that selection.');
      return;
    }
    const res = this.prefabStore.save(prefab);
    if (!res.ok) {
      if (res.error.code === 'limit' || res.error.code === 'quota') {
        this.openStorageError(res.error, () => {
          const retry = this.prefabStore.save(prefab);
          if (retry.ok) {
            this.refreshPrefabs();
            this.syncAll();
            this.ui.showToast(`Saved prefab "${retry.value.name}".`);
          }
          return retry;
        });
      } else {
        this.ui.showToast(res.error.message);
      }
      return;
    }
    this.refreshPrefabs();
    this.syncAll();
    this.ui.showToast(`Saved prefab "${res.value.name}".`);
    this.host.onCue?.('stamp');
  }

  private renamePrefab(id: string, name: string): void {
    if (BUILTIN_PREFABS.some((p) => p.id === id)) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const res = this.prefabStore.rename(id, trimmed);
    if (!res.ok) {
      this.ui.showToast(res.error.message);
      return;
    }
    this.refreshPrefabs();
    this.syncAll();
    this.ui.showToast(`Renamed prefab to "${res.value.name}".`);
  }

  private deletePrefab(id: string): void {
    if (BUILTIN_PREFABS.some((p) => p.id === id)) {
      this.ui.showToast('Built-in prefabs cannot be deleted.');
      return;
    }
    const res = this.prefabStore.remove(id);
    if (!res.ok) {
      this.ui.showToast(res.error.message);
      return;
    }
    if (this.activePrefabId === id) this.activePrefabId = null;
    this.refreshPrefabs();
    this.syncAll();
    this.ui.showToast(`Deleted prefab "${res.value.name}".`);
    this.host.onCue?.('paper');
  }

  // ── PRECISION SETTINGS ─────────────────────────────────────────────────────

  private updateSnap(settings: Partial<SnapSettings>): void {
    this.snap = { ...this.snap, ...settings };
    if (this.snap.step <= 0) this.snap.step = 5;
    this.syncAll();
  }

  private updateBrush(settings: Partial<TerrainBrushSettings>): void {
    this.brush = { ...this.brush, ...settings };
    this.brush.radius = Math.max(16, Math.min(600, this.brush.radius));
    this.brush.strength = Math.max(0.05, Math.min(1, this.brush.strength));
    this.syncAll();
  }

  private updateRepeat(settings: Partial<RepeatSettings>): void {
    this.repeat = { ...this.repeat, ...settings };
    this.repeat.spacing = Math.max(20, Math.min(1200, this.repeat.spacing));
    this.repeat.maxCount = Math.max(1, Math.min(CUSTOM_LIMITS.maxItems, Math.round(this.repeat.maxCount)));
    this.syncAll();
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
    this.deleteNodes([index]);
  }

  private deleteNodes(indices: readonly number[]): void {
    if (this.currentDoc.surface.length <= CUSTOM_LIMITS.minNodes) {
      this.ui.showToast(`At least ${CUSTOM_LIMITS.minNodes} terrain nodes are required.`);
      return;
    }
    const validInterior = indices.filter(
      (idx) => idx > 0 && idx < this.currentDoc.surface.length - 1,
    );
    if (validInterior.length === 0) {
      this.ui.showToast('Start and end terrain anchor nodes cannot be deleted.');
      return;
    }
    let deleted = 0;
    let skipped = 0;
    this.mutate((doc) => {
      const res = deleteInteriorNodes(doc, indices);
      deleted = res.deleted;
      skipped = res.skipped;
    }, true);
    if (deleted === 0) {
      this.ui.showToast('Start and end terrain anchor nodes cannot be deleted.');
      return;
    }
    this.selection = { kind: 'none' };
    this.syncAll();
    if (skipped > 0) this.ui.showToast(`Deleted ${deleted} node${deleted === 1 ? '' : 's'}; ${skipped} kept.`);
    this.host.onCue?.('paper');
  }

  private persistCurrentBlueprint(): StorageResult<SavedBlueprint> {
    const res = this.store.save(this.currentDoc);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    if (!res.ok) {
      this.syncAll();
      return res;
    }
    const autoRes = this.store.saveAutosave(this.currentDoc);
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    this.lastAutosaveErrorCode = autoRes.ok ? null : autoRes.error.code;
    this.blueprints = this.store.list();
    this.history.markSaved(this.currentDoc);
    this.syncAll();
    this.notifyOrientation({ type: 'save' });
    return res;
  }

  private openStorageError(error: StorageError, retry?: () => StorageResult<unknown>): void {
    this.ui.openStorageErrorDialog(error, { onRetry: retry });
  }

  private saveCurrentBlueprint(): void {
    const res = this.persistCurrentBlueprint();
    if (!res.ok) {
      this.openStorageError(res.error, () => {
        const retryRes = this.persistCurrentBlueprint();
        if (retryRes.ok) {
          this.host.onCue?.('stamp');
          this.ui.showToast(`Saved "${retryRes.value.name}"`);
        }
        return retryRes;
      });
      return;
    }
    this.host.onCue?.('stamp');
    this.ui.showToast(`Saved "${res.value.name}"`);
  }

  private trySaveAsNewBlueprint(): StorageResult<SavedBlueprint> {
    const base = cloneCustomLevel(this.currentDoc);
    const newId = this.uniqueLocalId(base.name);
    base.id = newId;
    base.verified = false;
    delete base.clearTimeMs;
    const nextDoc = normalizeCustomLevel(base);
    const res = this.store.save(nextDoc);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    if (!res.ok) {
      this.syncAll();
      return res;
    }
    this.currentDoc = nextDoc;
    this.clearCheckResult = null;
    this.history.rebaseForIdentity(newId);
    this.history.markSaved(this.currentDoc);
    const autoRes = this.store.saveAutosave(this.currentDoc);
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    this.lastAutosaveErrorCode = autoRes.ok ? null : autoRes.error.code;
    this.blueprints = this.store.list();
    this.docRevision++;
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    return res;
  }

  private saveAsNewBlueprint(): void {
    const res = this.trySaveAsNewBlueprint();
    if (!res.ok) {
      this.openStorageError(res.error, () => {
        const retryRes = this.trySaveAsNewBlueprint();
        if (retryRes.ok) {
          this.host.onCue?.('stamp');
          this.ui.showToast(`Saved new copy "${retryRes.value.name}" — run Clear Check before publishing.`);
        }
        return retryRes;
      });
      return;
    }
    this.host.onCue?.('stamp');
    this.ui.showToast(`Saved new copy "${res.value.name}" — run Clear Check before publishing.`);
  }

  private deleteBlueprint(id: string): boolean {
    const res = this.store.remove(id);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    if (!res.ok) {
      this.openStorageError(res.error, () => {
        const retryRes = this.store.remove(id);
        if (retryRes.ok) {
          this.blueprints = this.store.list();
          if (this.currentDoc.id === id) this.history.clearSaved();
          this.storageAvailable = this.store.isStorageAvailable();
          this.syncAll();
          this.ui.showToast(`Deleted "${retryRes.value.name}".`);
        }
        return retryRes;
      });
      return false;
    }
    this.blueprints = this.store.list();
    if (this.currentDoc.id === id) this.history.clearSaved();
    this.syncAll();
    this.ui.showToast(`Deleted "${res.value.name}".`);
    return true;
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
      if (getSelectedItemIds(this.selection).length > 0) {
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
    this.selection = { kind: 'none' };
    this.activePrefabId = null;
    this.pastePreview = null;
    this.clearCheckResult = null;
    this.cam = this.defaultCameraFor(this.currentDoc);
    this.applyCamera();
    this.syncAll();
    this.host.onCue?.('paper');
    this.ui.showToast('Reset to blank slope. Press Ctrl+Z to undo.');
  }

  private clampCamera(): void {
    clampEditorCamera(this.cam, this.currentDoc);
  }

  private applyCamera(): void {
    this.clampCamera();
    if (this.currentMode === 'edit') {
      this.host.renderer.setEditorCamera(this.cam);
      this.syncViewportBounds();
      this.notifyOrientation({ type: 'camera' });
    }
  }

  private panToX(x: number): void {
    panCameraToX(this.cam, this.currentDoc, x);
    this.applyCamera();
  }

  private zoomByFactor(factor: number): void {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    const cx = rect.left + (rect.width > 900 ? (rect.width - INSPECTOR_WIDTH_PX) * 0.5 : rect.width * 0.5);
    const cy = rect.top + rect.height * 0.5;
    this.zoomAtScreenPoint(zoomFactorToWheelDelta(factor), cx, cy);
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
    focusCameraOnX(this.cam, this.currentDoc, x);
    this.applyCamera();
  }

  private resetCameraView(): void {
    const rect = this.host.renderer.canvas.getBoundingClientRect();
    this.cam = resetCameraForSelection(this.currentDoc, this.selection, rect.width);
    this.applyCamera();
  }

  private startPlaytest(fromCamera: boolean, verify: boolean): void {
    if (this.destroyed) return;
    this.clearPendingRebuild();
    this.history.clearDrag();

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
        if (!CUTOUT_SET.has(item.kind)) continue;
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
    this.notifyOrientation({ type: 'playtest' });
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
    // while keeping Ctrl+Enter playtest & restartPlaytest on the same revision flat on GPU geometries.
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
    const previousVisibleAuthor = this.currentDoc.author?.trim();
    const nextDoc = cloneCustomLevel(this.currentDoc);
    nextDoc.name = opts.title.trim() || nextDoc.name;
    nextDoc.author = handle;
    if (!nextDoc.remixOf && previousVisibleAuthor && previousVisibleAuthor !== handle) {
      const remix: CustomRemixSource = { author: previousVisibleAuthor };
      const originalTitle = this.currentDoc.name?.trim();
      if (originalTitle) remix.title = originalTitle;
      nextDoc.remixOf = remix;
    }
    const normalizedDoc = normalizeCustomLevel(nextDoc);
    const saveRes = this.store.save(normalizedDoc);
    this.storageAvailable = saveRes.ok ? this.store.isStorageAvailable() : saveRes.error.storageAvailable;
    if (!saveRes.ok) throw new Error(saveRes.error.message);
    this.currentDoc = normalizedDoc;
    this.blueprints = this.store.list();
    this.history.markSaved(this.currentDoc);
    this.autosaveCurrent();
    const code = encodeCustomLevel(this.currentDoc);
    const published = await getCommunityService().publishCourse({
      existingId: saveRes.value.publishedCourseId,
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
    const markRes = this.store.markPublished(this.currentDoc.id, published.id, published.shortCode);
    if (!markRes.ok) {
      this.storageAvailable = markRes.error.storageAvailable;
      this.ui.showToast(`Published as #${published.shortCode}, but local publish link could not be saved.`);
    }
    this.blueprints = this.store.list();
    this.history.markSaved(this.currentDoc);
    this.host.onCue?.('stamp');
    this.syncAll();
    if (markRes.ok) this.ui.showToast(`Published as #${published.shortCode}!`);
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
    this.requestLoadDoc(decoded.doc, {
      source: 'remix',
      origin: {
        courseId: course.id,
        shortCode: course.shortCode,
        title: course.title,
        author: course.author,
      },
      targetLabel: `#${course.shortCode}`,
      returnToBlueprints: true,
    });
  }

  private startNewMountainFromWelcome(): void {
    if (!this.homeActive) return;
    const firstTime = readOrientationStatus() === 'new';
    const fresh = createBlankCustomLevel('Fresh Mountain');
    fresh.id = this.uniqueLocalId(fresh.name);
    fresh.verified = false;
    delete fresh.clearTimeMs;
    this.canResume = false;
    this.applyLoadDoc(normalizeCustomLevel(fresh), {
      source: 'blueprint',
      targetLabel: `"${fresh.name}"`,
    }, true);
    if (firstTime) this.startOrientation();
  }

  private continueEditingFromWelcome(): void {
    if (!this.homeActive || !this.canResume) return;
    const firstTime = readOrientationStatus() === 'new';
    this.homeActive = false;
    this.gizmos.setVisible(true);
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    this.host.onCue?.('paper');
    if (firstTime) this.startOrientation();
  }

  private startOrientation(): void {
    if (this.destroyed) return;
    if (this.homeActive) {
      this.homeActive = false;
      this.gizmos.setVisible(true);
      this.issues = validateCustomLevel(this.currentDoc);
      this.rebuildPreviewNow();
      this.syncAll();
    }
    if (this.currentMode !== 'edit') return;
    this.ui.startOrientation();
  }

  private clearSelectionAndTool(): void {
    if (this.destroyed || this.currentMode !== 'edit') return;
    this.selection = { kind: 'none' };
    if (this.tool !== 'select') this.tool = 'select';
    this.syncAll();
  }

  private dropPlaceAt(kind: CustomItemKind, clientX: number, clientY: number): void {
    if (this.destroyed || this.currentMode !== 'edit' || this.homeActive) return;
    const world = this.host.renderer.screenToWorld(clientX, clientY);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) return;
    this.placeKind = kind;
    this.activePrefabId = null;
    this.pastePreview = null;
    this.tool = 'place';
    this.syncAll();
    this.placeItemAt(kind, world.x, world.y);
  }

  private notifyOrientation(signal: OrientationSignal): void {
    if (this.destroyed || this.homeActive) return;
    if (this.currentMode !== 'edit' && signal.type !== 'playtest') return;
    this.ui.notifyOrientation(signal);
  }

  private syncAll(): void {
    if (this.destroyed) return;
    const activePrefab = this.activePrefabId
      ? this.prefabs.find((p) => p.id === this.activePrefabId) ?? null
      : null;
    this.gizmos.setState(this.currentDoc, this.tool, this.placeKind, this.selection, {
      snap: this.snap,
      brush: this.brush,
      repeat: this.repeat,
      prefab: activePrefab,
      clipboardPreview: this.pastePreview,
    });
    const orientationStatus = this.homeActive ? readOrientationStatus() : 'new';
    this.ui.update({
      doc: this.currentDoc,
      mode: this.currentMode,
      tool: this.tool,
      placeKind: this.placeKind,
      selection: this.selection,
      issues: this.issues,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      blueprints: this.blueprints,
      autosaveSnapshots: this.autosaveSnapshots,
      storageAvailable: this.storageAvailable,
      dirty: this.isDirty(),
      viewportBounds: this.getViewportWorldBounds(),
      clearCheckResult: this.clearCheckResult,
      prefabs: this.prefabs,
      activePrefabId: this.activePrefabId,
      snap: this.snap,
      brush: this.brush,
      repeat: this.repeat,
      hasClipboard: Boolean(this.clipboard),
      welcome: this.homeActive
        ? {
            visible: true,
            resumeName: this.canResume ? this.currentDoc.name : undefined,
            resumeUpdatedAt: this.resumeUpdatedAt,
            firstTime: orientationStatus === 'new',
            orientationStatus,
            blueprintCount: this.blueprints.length,
            storageAvailable: this.storageAvailable,
          }
        : undefined,
    });
  }

  private selectAll(): void {
    if (this.currentMode !== 'edit') return;
    if (this.tool === 'terrain') {
      const indices = this.currentDoc.surface.map((_, idx) => idx);
      this.selection = makeNodeSelection(indices);
    } else {
      this.selection = makeItemSelection(this.currentDoc.items.map((it) => it.id));
    }
    this.syncAll();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.destroyed) return;
    const active = document.activeElement;
    if (isTypingTarget(event.target) || isTypingTarget(active)) return;
    if (this.homeActive) return;

    const mod = event.ctrlKey || event.metaKey;

    // Ctrl/Cmd+Enter toggles playtest without stealing Tab from keyboard focus navigation.
    if (mod && event.key === 'Enter') {
      if (isFocusedControl(event.target) || isFocusedControl(active)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.currentMode === 'edit') this.startPlaytest(false, false);
      else this.stopPlaytest();
      return;
    }

    if (this.currentMode !== 'edit') {
      return;
    }

    // Let focused buttons, links and summaries keep their native keyboard behavior.
    if (!mod && (isFocusedControl(event.target) || isFocusedControl(active))) return;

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
    if (mod && lower === 'c') {
      event.preventDefault();
      this.copySelection();
      return;
    }
    if (mod && lower === 'x') {
      event.preventDefault();
      this.cutSelection();
      return;
    }
    if (mod && lower === 'v') {
      event.preventDefault();
      if (event.shiftKey) this.startPastePreview();
      else this.pasteClipboard();
      return;
    }
    if (mod && lower === 'd') {
      event.preventDefault();
      this.duplicateSelection();
      return;
    }
    if (mod && lower === 'a') {
      event.preventDefault();
      this.selectAll();
      return;
    }

    const isArrow =
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown';
    if (mod || (event.altKey && !isArrow)) return;

    if (event.key === '?') {
      event.preventDefault();
      this.ui.openHelpModal();
      return;
    }
    if (event.key === '/') {
      event.preventDefault();
      this.ui.focusPaletteSearch();
      return;
    }
    if (lower === 'v') {
      event.preventDefault();
      this.setTool('select');
    } else if (lower === 't') {
      event.preventDefault();
      this.setTool('terrain');
    } else if (lower === 'p') {
      event.preventDefault();
      this.setTool('place');
    } else if (lower === 'r') {
      event.preventDefault();
      this.setTool('repeat');
    } else if (lower === 'x') {
      event.preventDefault();
      this.setTool('erase');
    } else if (lower === 'h') {
      event.preventDefault();
      this.ui.toggleFocusMode();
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
      const itemIds = getSelectedItemIds(this.selection);
      const nodeIndices = getSelectedNodeIndices(this.selection);
      if (itemIds.length > 0) {
        event.preventDefault();
        this.deleteSelection(itemIds);
      } else if (nodeIndices.length > 0) {
        event.preventDefault();
        this.deleteNodes(nodeIndices);
      }
    } else if (event.key === 'Escape') {
      if (this.activePrefabId || this.pastePreview) {
        event.preventDefault();
        this.activePrefabId = null;
        this.pastePreview = null;
        this.syncAll();
        return;
      }
      if (this.selection.kind !== 'none' || this.tool !== 'select') {
        event.preventDefault();
        this.selection = { kind: 'none' };
        this.tool = 'select';
        this.syncAll();
      }
    } else if (isArrow) {
      event.preventDefault();
      const itemIds = getSelectedItemIds(this.selection);
      const nodeIndices = getSelectedNodeIndices(this.selection);
      if (itemIds.length > 0 || nodeIndices.length > 0) {
        const baseStep = event.altKey ? 1 : this.snap.enabled ? this.snap.step : 10;
        const step = event.shiftKey ? baseStep * 5 : baseStep;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        if (itemIds.length > 0) {
          this.mutate((doc) => nudgeItems(doc, itemIds, dx, dy, null), true);
        } else {
          this.mutate((doc) => nudgeNodes(doc, nodeIndices, dx, dy), true);
        }
        this.syncAll();
        return;
      }
      const step = (event.shiftKey ? 420 : 180) / Math.max(0.25, this.cam.zoom);
      if (event.key === 'ArrowLeft') this.cam.x -= step;
      else if (event.key === 'ArrowRight') this.cam.x += step;
      else if (event.key === 'ArrowUp') this.cam.y -= step * 0.6;
      else if (event.key === 'ArrowDown') this.cam.y += step * 0.6;
      this.applyCamera();
    } else if (lower === 'w' || lower === 'a' || lower === 's' || lower === 'd') {
      event.preventDefault();
      const step = (event.shiftKey ? 420 : 180) / Math.max(0.25, this.cam.zoom);
      if (lower === 'a') this.cam.x -= step;
      else if (lower === 'd') this.cam.x += step;
      else if (lower === 'w') this.cam.y -= step * 0.6;
      else if (lower === 's') this.cam.y += step * 0.6;
      this.applyCamera();
    }
  }

  private exit(): void {
    if (!this.homeActive) this.autosaveCurrent();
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
