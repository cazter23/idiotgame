import {
  compileCustomLevel,
  createBlankCustomLevel,
  normalizeCustomLevel,
  sampleSurfaceY,
  validateCustomLevel,
  type CustomItemKind,
  type CustomLevelDoc,
  type CustomPropKind,
  type ValidationIssue,
} from '../sim/custom-level';
import type { LevelDef } from '../sim/level';
import { Sim, type SimEvent } from '../sim/sim';
import type { EditorCamera, Renderer } from '../render/renderer';
import { createCatalogItem, getCatalogEntry, getPropKindOption } from './catalog';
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
import { EditorUi } from './ui';
import { readOrientationStatus, type OrientationSignal } from './orientation';
import type { DocumentLoadRequest, EditorMode, EditorTool } from './types';
import { INSPECTOR_WIDTH_PX } from './utils';
import { DocOps } from './controller/doc-ops';
import { PublishFlow } from './controller/publish-flow';
import { StorageFlow } from './controller/storage-flow';

const DRAG_REBUILD_DEBOUNCE_MS = 120;
const HOST_STYLE_ID = 'kga-editor-host-style';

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
  private readonly gizmos: EditorGizmos;
  private readonly ui: EditorUi;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly docOps: DocOps;
  private readonly storageFlow: StorageFlow;
  private readonly publishFlow: PublishFlow;

  private currentDoc: CustomLevelDoc;
  private currentMode: EditorMode = 'edit';
  private tool: EditorTool = 'select';
  private placeKind: CustomItemKind = 'bear';
  private placePropKind: CustomPropKind = 'cairn';
  private selection: EditorSelection = { kind: 'none' };
  /** Active triggerPad being wired to triggerable items on the canvas, or null when idle. */
  private linkingPadId: string | null = null;
  private issues: ValidationIssue[] = [];
  private homeActive = false;

  private readonly history = new EditorHistory();
  private lastViewportKey = '';

  private cam: EditorCamera = { x: 420, y: 300, zoom: 0.72 };
  private playtestFromCamera = false;
  private rebuildTimer: number | undefined;
  private docRevision = 0;
  private destroyed = false;

  constructor(
    private readonly host: LevelEditorHost,
    initialDoc?: CustomLevelDoc,
    initialRequest?: DocumentLoadRequest,
  ) {
    ensureHostStyles();
    const self = this;

    this.storageFlow = new StorageFlow({
      get destroyed() {
        return self.destroyed;
      },
      get mode() {
        return self.currentMode;
      },
      get doc() {
        return self.currentDoc;
      },
      setDoc: (doc) => {
        self.currentDoc = doc;
      },
      setIssues: (issues) => {
        self.issues = issues;
      },
      get history() {
        return self.history;
      },
      bumpDocRevision: () => {
        self.docRevision++;
      },
      resetSelection: () => {
        self.selection = { kind: 'none' };
      },
      resetPlacementState: () => {
        self.docOps.activePrefabId = null;
        self.docOps.pastePreview = null;
        self.docOps.clearRepeatTemplate();
      },
      clearCheckResult: () => self.publishFlow.clearResult(),
      resetVerifyTainted: () => self.publishFlow.resetVerifyTainted(),
      setMode: (mode) => {
        self.currentMode = mode;
      },
      setHomeActive: (active) => {
        self.homeActive = active;
      },
      setGizmosVisible: (visible) => {
        self.gizmos.setVisible(visible);
      },
      setHostEditingClass: (editing) => {
        self.host.container.classList.toggle('editor-mode-edit', editing);
      },
      openUnsavedDialog: (opts) => self.ui.openUnsavedDialog(opts),
      openStorageError: (error, retry) => self.ui.openStorageErrorDialog(error, { onRetry: retry }),
      closeModal: () => self.ui.closeModal(),
      openBlueprintsModal: () => self.ui.openBlueprintsModal(),
      showToast: (message) => self.ui.showToast(message),
      cue: (cue) => self.host.onCue?.(cue),
      setCameraToDefault: () => {
        self.cam = self.defaultCameraFor(self.currentDoc);
      },
      applyEditorCamera: () => {
        self.host.renderer.setEditorCamera(self.cam);
      },
      clearPendingRebuild: () => self.clearPendingRebuild(),
      rebuildPreviewNow: () => self.rebuildPreviewNow(),
      buildPreviewSim: () => self.buildPreviewSim(),
      stopPlaytestPreview: (preview) => self.host.stopPlaytest(preview),
      syncAll: () => self.syncAll(),
      notifyOrientation: (signal) => self.notifyOrientation(signal),
      isDirty: () => self.isDirty(),
    });

    this.publishFlow = new PublishFlow({
      get destroyed() {
        return self.destroyed;
      },
      get mode() {
        return self.currentMode;
      },
      get doc() {
        return self.currentDoc;
      },
      docRevision: () => self.docRevision,
      setDoc: (doc) => {
        self.currentDoc = doc;
      },
      get issues() {
        return self.issues;
      },
      get store() {
        return self.storageFlow.store;
      },
      setBlueprints: (list) => {
        self.storageFlow.blueprints = list;
      },
      setStorageAvailable: (available) => {
        self.storageFlow.storageAvailable = available;
      },
      get history() {
        return self.history;
      },
      autosaveCurrent: () => self.storageFlow.autosaveCurrent(),
      persistCurrentBlueprint: () => self.storageFlow.persistCurrentBlueprint(),
      openStorageError: (error, retry) => self.storageFlow.openStorageError(error, retry),
      stopPlaytest: () => self.stopPlaytest(),
      syncAll: () => self.syncAll(),
      showToast: (message) => self.ui.showToast(message),
      cue: (cue) => self.host.onCue?.(cue),
      openShareModal: (doc) => self.ui.openShareModal(doc),
    });

    this.docOps = new DocOps({
      get destroyed() {
        return self.destroyed;
      },
      get mode() {
        return self.currentMode;
      },
      get doc() {
        return self.currentDoc;
      },
      get selection() {
        return self.selection;
      },
      set selection(selection) {
        self.selection = selection;
      },
      get tool() {
        return self.tool;
      },
      set tool(tool) {
        self.tool = tool;
      },
      mutate: (mutator, commitHistory) => self.mutate(mutator, commitHistory),
      syncAll: () => self.syncAll(),
      clampSelection: () => self.clampSelection(),
      notifyOrientation: (signal) => self.notifyOrientation(signal),
      toast: (message) => self.ui.showToast(message),
      cue: (cue) => self.host.onCue?.(cue),
      noteRecentKind: (kind) => self.ui.noteRecentKind(kind),
      openStorageError: (error, retry) => self.storageFlow.openStorageError(error, retry),
      resetCameraToDefault: () => {
        self.cam = self.defaultCameraFor(self.currentDoc);
        self.applyCamera();
      },
      get cameraX() {
        return self.cam.x;
      },
      clearCheckResult: () => self.publishFlow.clearResult(),
    });

    this.homeActive = !initialDoc;
    if (initialDoc) {
      this.currentDoc = this.storageFlow.resolveInitialDoc(initialDoc, initialRequest);
    } else {
      const welcomeDoc = this.storageFlow.resolveWelcomeDoc();
      this.currentDoc = welcomeDoc.doc;
      this.storageFlow.canResume = welcomeDoc.canResume;
      this.storageFlow.resumeUpdatedAt = welcomeDoc.updatedAt;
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
        onPlaceAt: (kind, worldX, worldY, propKind) =>
          this.docOps.placeItemAt(kind, worldX, worldY, propKind),
        onDeleteItem: (id) => this.docOps.deleteItem(id),
        onDeleteNode: (index) => this.docOps.deleteNode(index),
        onInsertNode: (afterIndex, pt) => this.docOps.insertNode(afterIndex, pt),
        onRepeatPlace: (kind, start, end, propKind) =>
          this.docOps.repeatPlace(kind, start, end, propKind),
        onPasteAt: (worldX, worldY) => this.docOps.pasteFromPreview(worldX, worldY),
        onToast: (msg) => this.ui.showToast(msg),
        onLinkingPadChange: (padId) => {
          this.linkingPadId = padId;
          this.gizmos.setLinkingPadId(padId);
          this.syncAll();
        },
      },
    );

    this.ui = new EditorUi(host.container, {
      onToolChange: (next) => this.setTool(next),
      onPlaceKindChange: (kind, propKind) => {
        this.cancelLinkPick();
        this.placeKind = kind;
        if (propKind) this.placePropKind = propKind;
        this.docOps.activePrefabId = null;
        this.docOps.pastePreview = null;
        this.docOps.clearRepeatTemplate();
        if (this.tool === 'repeat') {
          const sample = createCatalogItem(kind, '__sample', 0, undefined, kind === 'prop' ? this.placePropKind : undefined);
          this.docOps.applyRepeatDefaultsFor(sample);
        } else {
          this.tool = 'place';
        }
        this.syncAll();
      },
      onMutate: (mutator, commitHistory) => this.mutate(mutator, commitHistory),
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onPlaytest: (fromCamera) => this.startPlaytest(fromCamera, false),
      onStopPlaytest: () => this.stopPlaytest(),
      onStartVerify: () => this.startPlaytest(false, true),
      onLoadDoc: (doc, request) => this.storageFlow.requestLoadDoc(doc, request ?? {}),
      onSaveBlueprint: () => this.storageFlow.saveCurrentBlueprint(),
      onSaveAsNewBlueprint: () => this.storageFlow.saveAsNewBlueprint(),
      onDeleteBlueprint: (id) => this.storageFlow.deleteBlueprint(id),
      onDuplicateItem: (id) => this.docOps.duplicateItem(id),
      onDeleteItem: (id) => this.docOps.deleteItem(id),
      onDeleteNode: (index) => this.docOps.deleteNode(index),
      onDeleteNodes: (indices) => this.docOps.deleteNodes(indices),
      onFocusX: (x) => this.focusX(x),
      onPanToX: (x) => this.panToX(x),
      onZoomReset: () => this.resetCameraView(),
      onGenerateTerrain: (opts) => this.docOps.generateTerrain(opts),
      onApplyTerrainStamp: (stamp) => this.docOps.applyStamp(stamp),
      onRandomizeLook: () => this.docOps.randomizeLook(),
      onResetLevel: (kind) => this.docOps.resetLevel(kind),
      onExit: () => this.exit(),
      onPublishCourse: (opts) => this.publishFlow.publishCurrentCourse(opts),
      onImportCourseById: (idOrCode) => this.storageFlow.importCourseById(idOrCode),
      onNewMountain: () => this.startNewMountainFromWelcome(),
      onContinueEditing: () => this.continueEditingFromWelcome(),
      onStartOrientation: () => this.startOrientation(),
      onClearSelection: () => this.clearSelectionAndTool(),
      onDropPlace: (kind, clientX, clientY, propKind) => this.dropPlaceAt(kind, clientX, clientY, propKind),
      onCue: (cue) => this.host.onCue?.(cue),
      onPrefabPlace: (id) => this.docOps.selectPrefabForPlacement(id),
      onSavePrefab: (name, includeTerrain) => this.docOps.saveSelectionAsPrefab(name, includeTerrain),
      onRenamePrefab: (id, name) => this.docOps.renamePrefab(id, name),
      onDeletePrefab: (id) => this.docOps.deletePrefab(id),
      onSnapChange: (settings) => this.docOps.updateSnap(settings),
      onBrushChange: (settings) => this.docOps.updateBrush(settings),
      onRepeatChange: (settings) => this.docOps.updateRepeat(settings),
      onRepeatSelectedItem: (id) => this.startRepeatFromItem(id),
      onClearRepeatTemplate: () => {
        this.docOps.clearRepeatTemplate();
        const sample = createCatalogItem(
          this.placeKind,
          '__sample',
          0,
          undefined,
          this.placeKind === 'prop' ? this.placePropKind : undefined,
        );
        this.docOps.applyRepeatDefaultsFor(sample);
        this.syncAll();
      },
      onAlignSelection: (mode) => this.docOps.alignSelection(mode),
      onDistributeSelection: (axis) => this.docOps.distributeSelection(axis),
      onSetSelectionLocked: (locked) => this.docOps.setSelectionLocked(locked),
      onDuplicateSelection: () => this.docOps.duplicateSelection(),
      onDeleteSelection: () => this.docOps.deleteSelection(),
      onPasteFromClipboard: () => this.docOps.pasteClipboard(),
      onCopySelection: () => this.docOps.copySelection(),
      onCutSelection: () => this.docOps.cutSelection(),
      onToggleItemLock: (id, locked) => this.docOps.setItemLocked(id, locked),
      onToggleLinkPick: (padId) => this.toggleLinkPick(padId),
      getLinkingPadId: () => this.linkingPadId,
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
    this.publishFlow.markVerifyTainted();
  }

  /** Restart the active playtest or verify run cleanly from its starting point. */
  restartPlaytest(): void {
    if (this.destroyed || this.currentMode === 'edit') return;
    const verify = this.currentMode === 'verify';
    this.startPlaytest(verify ? false : this.playtestFromCamera, verify);
  }

  /** Receive live SimEvents during playtest/verify to handle HR Clear Check certification. */
  onSimEvents(events: readonly SimEvent[], sim: Sim): void {
    this.publishFlow.onSimEvents(events, sim);
  }

  loadDoc(nextDoc: CustomLevelDoc, request: DocumentLoadRequest = {}): void {
    this.cancelLinkPick();
    this.storageFlow.requestLoadDoc(nextDoc, request);
  }

  private cancelLinkPick(): void {
    if (!this.linkingPadId) return;
    this.linkingPadId = null;
    this.gizmos.setLinkingPadId(null);
  }

  private setTool(next: EditorTool): void {
    if (this.tool === next) return;
    this.cancelLinkPick();
    this.tool = next;
    if (next !== 'place') {
      this.docOps.activePrefabId = null;
      this.docOps.pastePreview = null;
    }
    if (next !== 'select') {
      this.docOps.pastePreview = null;
    }
    if (next === 'repeat') {
      const selectedIds = getSelectedItemIds(this.selection);
      const selectedItem =
        selectedIds.length === 1
          ? this.currentDoc.items.find((it) => it.id === selectedIds[0]) ?? null
          : null;
      if (selectedItem && !selectedItem.locked) {
        this.placeKind = selectedItem.kind;
        if (selectedItem.kind === 'prop') this.placePropKind = selectedItem.propKind;
        this.docOps.setRepeatTemplateFromItem(selectedItem);
      } else {
        this.docOps.clearRepeatTemplate();
        const sample = createCatalogItem(
          this.placeKind,
          '__sample',
          0,
          undefined,
          this.placeKind === 'prop' ? this.placePropKind : undefined,
        );
        this.docOps.applyRepeatDefaultsFor(sample);
      }
    } else {
      this.docOps.clearRepeatTemplate();
    }
    this.syncAll();
  }

  private startRepeatFromItem(itemId: string): void {
    if (this.destroyed || this.currentMode !== 'edit') return;
    const item = this.currentDoc.items.find((it) => it.id === itemId);
    if (!item) return;
    if (item.locked) {
      this.ui.showToast('Unlock this object to repeat it.');
      return;
    }
    this.cancelLinkPick();
    this.docOps.activePrefabId = null;
    this.docOps.pastePreview = null;
    this.placeKind = item.kind;
    if (item.kind === 'prop') this.placePropKind = item.propKind;
    this.docOps.setRepeatTemplateFromItem(item);
    this.tool = 'repeat';
    this.syncAll();
    const label =
      item.kind === 'prop'
        ? getPropKindOption(item.propKind)?.label ?? getCatalogEntry('prop').label
        : getCatalogEntry(item.kind).label;
    this.ui.showToast(`Repeating copy of ${label} — drag a line on the mountain.`);
  }

  private setSelection(sel: EditorSelection): void {
    this.selection = sel;
    this.syncAll();
  }

  private toggleLinkPick(padId: string): void {
    if (this.destroyed || this.currentMode !== 'edit') return;
    const pad = this.currentDoc.items.find((it) => it.id === padId);
    if (!pad || pad.kind !== 'triggerPad') return;
    const next = this.linkingPadId === padId ? null : padId;
    this.linkingPadId = next;
    this.gizmos.setLinkingPadId(next);
    this.syncAll();
    if (next) this.ui.showToast('Pick a triggerable item on the canvas — Esc cancels.');
    else this.ui.showToast('Done picking targets.');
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
        this.publishFlow.invalidateCertification();
      } else {
        this.restoreCertificationFrom(dragBaseline.snapshot);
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
      this.publishFlow.invalidateCertification();
    } else {
      // A drag that returns to its exact baseline gameplay state must not strip
      // certification or record a phantom undo entry.
      this.restoreCertificationFrom(baseline.snapshot);
    }
    this.currentDoc = normalizeCustomLevel(this.currentDoc);
    const afterFull = JSON.stringify(this.currentDoc);
    const afterSign = `${this.currentDoc.name}\0${this.currentDoc.author ?? ''}`;
    const visualChanged = visualSignature(this.currentDoc) !== baseline.visualSig || afterSign !== baseline.signKey;

    if (afterFull !== baseline.fullJson) {
      this.history.pushUndo(baseline.snapshot);
      this.storageFlow.autosaveCurrent();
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

  private restoreCertificationFrom(snapshot: CustomLevelDoc): void {
    if (snapshot.verified === undefined) delete this.currentDoc.verified;
    else this.currentDoc.verified = snapshot.verified;
    if (snapshot.clearTimeMs === undefined) delete this.currentDoc.clearTimeMs;
    else this.currentDoc.clearTimeMs = snapshot.clearTimeMs;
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

  private undo(): void {
    if (this.destroyed || this.currentMode !== 'edit' || !this.history.canUndo) return;
    this.clearPendingRebuild();
    const prev = this.history.undo(this.currentDoc);
    if (!prev) return;
    this.currentDoc = prev;
    this.docRevision++;
    this.publishFlow.clearResult();
    this.clampSelection();
    this.storageFlow.autosaveCurrent();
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
    this.publishFlow.clearResult();
    this.clampSelection();
    this.storageFlow.autosaveCurrent();
    this.issues = validateCustomLevel(this.currentDoc);
    this.rebuildPreviewNow();
    this.syncAll();
    this.host.onCue?.('paper');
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

    this.cancelLinkPick();
    this.playtestFromCamera = fromCamera && !verify;
    this.publishFlow.resetVerifyTainted();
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
    this.publishFlow.resetVerifyTainted();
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

  private startNewMountainFromWelcome(): void {
    if (!this.homeActive) return;
    const firstTime = readOrientationStatus() === 'new';
    const fresh = createBlankCustomLevel('Fresh Mountain');
    fresh.id = this.storageFlow.uniqueLocalId(fresh.name);
    fresh.verified = false;
    delete fresh.clearTimeMs;
    this.storageFlow.canResume = false;
    this.storageFlow.applyLoadDoc(normalizeCustomLevel(fresh), {
      source: 'blueprint',
      targetLabel: `"${fresh.name}"`,
    }, true);
    if (firstTime) this.startOrientation();
  }

  private continueEditingFromWelcome(): void {
    if (!this.homeActive || !this.storageFlow.canResume) return;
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
    this.cancelLinkPick();
    this.selection = { kind: 'none' };
    this.docOps.clearRepeatTemplate();
    if (this.tool !== 'select') this.tool = 'select';
    this.syncAll();
  }

  private dropPlaceAt(kind: CustomItemKind, clientX: number, clientY: number, propKind?: CustomPropKind): void {
    if (this.destroyed || this.currentMode !== 'edit' || this.homeActive) return;
    this.cancelLinkPick();
    const world = this.host.renderer.screenToWorld(clientX, clientY);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) return;
    this.placeKind = kind;
    if (propKind) this.placePropKind = propKind;
    this.docOps.activePrefabId = null;
    this.docOps.pastePreview = null;
    this.docOps.clearRepeatTemplate();
    this.tool = 'place';
    this.syncAll();
    this.docOps.placeItemAt(kind, world.x, world.y, kind === 'prop' ? propKind ?? this.placePropKind : undefined);
  }

  private notifyOrientation(signal: OrientationSignal): void {
    if (this.destroyed || this.homeActive) return;
    if (this.currentMode !== 'edit' && signal.type !== 'playtest') return;
    this.ui.notifyOrientation(signal);
  }

  private syncAll(): void {
    if (this.destroyed) return;
    if (this.linkingPadId) {
      const pad = this.currentDoc.items.find((it) => it.id === this.linkingPadId);
      if (!pad || pad.kind !== 'triggerPad') {
        this.linkingPadId = null;
        this.gizmos.setLinkingPadId(null);
      }
    }
    const activePrefab = this.docOps.activePrefabId
      ? this.docOps.prefabs.find((p) => p.id === this.docOps.activePrefabId) ?? null
      : null;
    this.gizmos.setLinkingPadId(this.linkingPadId);
    this.gizmos.setState(
      this.currentDoc,
      this.tool,
      this.placeKind,
      this.selection,
      {
        snap: this.docOps.snap,
        brush: this.docOps.brush,
        repeat: this.docOps.repeat,
        repeatTemplate: this.docOps.repeatTemplate,
        prefab: activePrefab,
        clipboardPreview: this.docOps.pastePreview,
      },
      this.placePropKind,
    );
    const orientationStatus = this.homeActive ? readOrientationStatus() : 'new';
    this.ui.update({
      doc: this.currentDoc,
      mode: this.currentMode,
      tool: this.tool,
      placeKind: this.placeKind,
      placePropKind: this.placePropKind,
      selection: this.selection,
      issues: this.issues,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      blueprints: this.storageFlow.blueprints,
      autosaveSnapshots: this.storageFlow.autosaveSnapshots,
      storageAvailable: this.storageFlow.storageAvailable,
      dirty: this.isDirty(),
      viewportBounds: this.getViewportWorldBounds(),
      clearCheckResult: this.publishFlow.clearCheckResult,
      prefabs: this.docOps.prefabs,
      activePrefabId: this.docOps.activePrefabId,
      snap: this.docOps.snap,
      brush: this.docOps.brush,
      repeat: this.docOps.repeat,
      repeatTemplate: this.docOps.repeatTemplate,
      hasClipboard: this.docOps.hasClipboard,
      welcome: this.homeActive
        ? {
            visible: true,
            resumeName: this.storageFlow.canResume ? this.currentDoc.name : undefined,
            resumeUpdatedAt: this.storageFlow.resumeUpdatedAt,
            firstTime: orientationStatus === 'new',
            orientationStatus,
            blueprintCount: this.storageFlow.blueprints.length,
            storageAvailable: this.storageFlow.storageAvailable,
          }
        : undefined,
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.destroyed) return;
    if (this.ui.isModalOpen()) return;
    const active = document.activeElement;
    if (isTypingTarget(event.target) || isTypingTarget(active)) return;
    if (this.homeActive) return;

    const mod = event.ctrlKey || event.metaKey;

    // Ctrl/Cmd+Enter toggles playtest; Ctrl/Cmd+Shift+Enter starts from the current camera.
    if (mod && event.key === 'Enter') {
      if (isFocusedControl(event.target) || isFocusedControl(active)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.currentMode === 'edit') this.startPlaytest(event.shiftKey, false);
      else this.stopPlaytest();
      return;
    }

    if (this.currentMode !== 'edit') {
      return;
    }

    if (event.key === 'Escape' && this.linkingPadId) {
      event.preventDefault();
      this.linkingPadId = null;
      this.gizmos.setLinkingPadId(null);
      this.syncAll();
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
      this.storageFlow.saveCurrentBlueprint();
      return;
    }
    if (mod && lower === 'c') {
      event.preventDefault();
      this.docOps.copySelection();
      return;
    }
    if (mod && lower === 'x') {
      event.preventDefault();
      this.docOps.cutSelection();
      return;
    }
    if (mod && lower === 'v') {
      event.preventDefault();
      if (event.shiftKey) this.docOps.startPastePreview();
      else this.docOps.pasteClipboard();
      return;
    }
    if (mod && lower === 'd') {
      event.preventDefault();
      this.docOps.duplicateSelection();
      return;
    }
    if (mod && lower === 'a') {
      event.preventDefault();
      this.docOps.selectAll();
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
        this.docOps.deleteSelection(itemIds);
      } else if (nodeIndices.length > 0) {
        event.preventDefault();
        this.docOps.deleteNodes(nodeIndices);
      }
    } else if (event.key === 'Escape') {
      if (this.docOps.activePrefabId || this.docOps.pastePreview) {
        event.preventDefault();
        this.docOps.activePrefabId = null;
        this.docOps.pastePreview = null;
        this.syncAll();
        return;
      }
      if (this.selection.kind !== 'none' || this.tool !== 'select') {
        event.preventDefault();
        this.selection = { kind: 'none' };
        this.docOps.clearRepeatTemplate();
        this.tool = 'select';
        this.syncAll();
      }
    } else if (isArrow) {
      event.preventDefault();
      if (this.docOps.nudgeWithArrow(event.key, event.altKey, event.shiftKey)) return;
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
    if (!this.homeActive) this.storageFlow.autosaveCurrent();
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
