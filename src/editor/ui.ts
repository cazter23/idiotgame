import './editor-shell.css';
import './editor-inspector.css';
import './editor-palette.css';
import './editor-modals.css';
import type { CustomItemKind, CustomLevelDoc } from '../sim/custom-level';
import type { OrientationSignal, OrientationStepId } from './orientation';
import type { StorageError } from './storage';
import type { EditorTool, EditorViewportBounds } from './types';
import { EditorMinimap } from './ui-minimap';
import type { StorageErrorDialogOptions, UnsavedDialogOptions } from './ui-modals';
import { EditorPalettePanel } from './ui-palette';
import { EditorTourOverlay } from './ui-tour';
import type { EditorWelcomeView } from './ui-welcome';
import { EditorContextToolbar } from './ui/context-toolbar';
import { createEditorHomeScreen } from './ui/home-screen';
import { EditorInspectorPanel } from './ui/inspector-panel';
import { EditorModalController } from './ui/modal-controller';
import { EditorPaletteDock } from './ui/palette-dock';
import { EditorFocusPill, EditorPlayBanner, EditorToast } from './ui/play-banner';
import { EditorPrecisionBar } from './ui/precision-bar';
import { EditorTopbar } from './ui/topbar';
import { preparePanelsForStep, resolveTourTarget } from './ui/tour-bridge';
import type { EditorUiCallbacks, EditorUiState } from './ui/types';
import { isEditableElement as isEditableTarget } from './utils';

export type {
  DocumentLoadOrigin,
  DocumentLoadRequest,
  DocumentLoadSource,
  EditorMode,
  EditorUiCallbacks,
  EditorUiState,
  EditorViewportBounds,
  EditorWelcomeState,
  TerrainGenOptions,
  TerrainStampKind,
} from './ui/types';

export class EditorUi {
  private readonly root: HTMLDivElement;
  private readonly editChrome: HTMLDivElement;
  private readonly topbar: EditorTopbar;
  private readonly inspectorPanel: EditorInspectorPanel;
  private inspectorOpen = true;

  private readonly minimap: EditorMinimap;
  private readonly palette: EditorPalettePanel;
  private readonly welcome: EditorWelcomeView;
  private readonly tour: EditorTourOverlay;
  private readonly dock: EditorPaletteDock;
  private readonly contextToolbar: EditorContextToolbar;
  private readonly precision: EditorPrecisionBar;
  private readonly modals: EditorModalController;

  private paletteDrawerOpen = false;
  private readonly focusPill: EditorFocusPill;
  private focusMode = false;

  private readonly playBanner: EditorPlayBanner;

  private readonly toast: EditorToast;

  private compactMode = false;
  private readonly compactMql: MediaQueryList | null;
  private welcomeVisible = false;

  private lastState: EditorUiState | null = null;
  private lastViewport: EditorViewportBounds | null = null;
  private lastPlaceKind: CustomItemKind | null = null;
  private lastTool: EditorTool = 'select';
  private lastToastProp: string | undefined;

  private readonly handleRootKeyDown: (e: KeyboardEvent) => void;
  private readonly handleRootKeyUp: (e: KeyboardEvent) => void;
  private readonly handleCompactChange: (e: MediaQueryListEvent) => void;

  constructor(
    container: HTMLElement,
    private readonly cb: EditorUiCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'ed-root';

    this.handleRootKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) {
        if (e.key === 'Escape' && e.target instanceof HTMLElement) {
          if (this.palette.isSearchEscapeConsumed(e.target)) return;
          e.target.blur();
        }
        e.stopPropagation();
      }
    };
    this.handleRootKeyUp = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) {
        e.stopPropagation();
      }
    };
    this.root.addEventListener('keydown', this.handleRootKeyDown);
    this.root.addEventListener('keyup', this.handleRootKeyUp);
    this.root.addEventListener('click', (e) => {
      // Pointer-activated controls shouldn't trap keyboard shortcuts on focus.
      const btn = e.target instanceof HTMLElement ? e.target.closest('button, [role="button"]') : null;
      if (btn instanceof HTMLElement && e instanceof MouseEvent && e.detail > 0) btn.blur();
    });

    this.modals = new EditorModalController({
      getState: () => this.lastState,
      cb: this.cb,
      showToast: (text) => this.showToast(text),
    });

    this.compactMql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 900px), (max-height: 620px)')
        : null;
    this.compactMode = this.compactMql?.matches ?? false;
    this.inspectorOpen = !this.compactMode;
    this.handleCompactChange = (e: MediaQueryListEvent) => {
      this.compactMode = e.matches;
      this.inspectorOpen = !this.compactMode;
      this.paletteDrawerOpen = false;
      if (this.focusMode) this.setFocusMode(false, true);
      this.applyCompactState();
      this.updateInspectorVisibility();
      if (this.lastState) this.update(this.lastState);
      this.tour.scheduleHighlight();
    };
    this.compactMql?.addEventListener('change', this.handleCompactChange);

    // Edit chrome wrapper (full-viewport CSS grid; hidden in welcome / playtest / verify)
    this.editChrome = document.createElement('div');
    this.editChrome.className = 'ed-chrome';

    this.topbar = new EditorTopbar({
      onMutate: (mutator, commit) => this.cb.onMutate(mutator, commit),
      onUndo: () => this.cb.onUndo(),
      onRedo: () => this.cb.onRedo(),
      onOpenBlueprints: () => this.openBlueprintsModal(),
      onSaveBlueprint: () => this.cb.onSaveBlueprint(),
      onSaveAsNewBlueprint: () => this.cb.onSaveAsNewBlueprint(),
      onOpenReset: () => this.modals.openReset(),
      onPlaytest: (fromCamera) => this.cb.onPlaytest(fromCamera),
      onOpenShare: () => {
        if (this.lastState) this.openShareModal(this.lastState.doc);
      },
      onOpenHelp: () => this.openHelpModal(),
      onToggleFocus: () => this.toggleFocusMode(),
      onExit: () => this.cb.onExit(),
      onJumpToFirstIssue: () => this.jumpToFirstIssue(),
      onCue: this.cb.onCue,
    });

    const stage = document.createElement('div');
    stage.className = 'ed-stage';

    this.inspectorPanel = new EditorInspectorPanel({
      ui: this.cb,
      getCameraX: () => this.lastViewport?.camX ?? 0,
      onToggle: () => this.toggleInspector(),
    });
    stage.appendChild(this.inspectorPanel.element);

    this.dock = new EditorPaletteDock({
      onToolChange: (tool) => this.cb.onToolChange(tool),
      onZoomReset: () => this.cb.onZoomReset(),
      onTogglePaletteDrawer: () => this.togglePaletteDrawer(),
      onToggleInspector: () => this.toggleInspector(),
      onClearRepeatTemplate: this.cb.onClearRepeatTemplate,
      onCue: this.cb.onCue,
    });

    this.minimap = new EditorMinimap((worldX) => this.cb.onPanToX(worldX));
    this.palette = new EditorPalettePanel({
      root: this.root,
      minimap: this.minimap,
      isCompact: () => this.compactMode,
      isDrawerOpen: () => this.paletteDrawerOpen,
      setDrawerOpen: (open) => this.setPaletteDrawerOpen(open),
      isEditVisible: () => !this.welcomeVisible && this.lastState?.mode === 'edit',
      onPlaceKindChange: (kind, propKind) => this.cb.onPlaceKindChange(kind, propKind),
      onToolChange: (tool) => this.cb.onToolChange(tool),
      onDropPlace: (kind, cx, cy, propKind) => this.cb.onDropPlace(kind, cx, cy, propKind),
      onPrefabPlace: (id) => this.cb.onPrefabPlace?.(id),
      onDeletePrefab: (id) => this.cb.onDeletePrefab?.(id),
      onOpenSavePrefab: () => this.modals.openSavePrefab(),
      onOpenRenamePrefab: (prefab) => this.modals.openRenamePrefab(prefab),
      onCue: (cue) => this.cb.onCue?.(cue),
    });

    this.contextToolbar = new EditorContextToolbar({
      onFocusX: (x) => this.cb.onFocusX(x),
      onRepeatSelectedItem: this.cb.onRepeatSelectedItem,
      onToggleItemLock: this.cb.onToggleItemLock,
      onDuplicateItem: (id) => this.cb.onDuplicateItem(id),
      onDeleteItem: (id) => this.cb.onDeleteItem(id),
      onSetSelectionLocked: this.cb.onSetSelectionLocked,
      onDuplicateSelection: this.cb.onDuplicateSelection,
      onDeleteSelection: this.cb.onDeleteSelection,
      onDeleteNode: this.cb.onDeleteNode,
      onDeleteNodes: this.cb.onDeleteNodes,
      onMutate: (mutator, commit) => this.cb.onMutate(mutator, commit),
      onCue: this.cb.onCue,
      canShow: () => !this.modals.isOpen() && !this.editChrome.hidden,
    });

    // === FOCUS MODE PILL ===
    this.focusPill = new EditorFocusPill(() => {
      this.cb.onCue?.('paper');
      this.setFocusMode(false);
    });

    stage.appendChild(this.dock.toolDock);
    this.precision = new EditorPrecisionBar({
      onSnapChange: this.cb.onSnapChange,
      onBrushChange: this.cb.onBrushChange,
      onRepeatChange: this.cb.onRepeatChange,
    });
    this.editChrome.append(
      this.topbar.element,
      stage,
      this.palette.element,
      this.dock.placeChip,
      this.contextToolbar.element,
      this.focusPill.element,
      this.precision.element,
    );

    // === PLAYTEST / VERIFY BANNER ===
    this.playBanner = new EditorPlayBanner(() => this.cb.onStopPlaytest());

    // === TOAST ===
    this.toast = new EditorToast();

    // === ORIENTATION TOUR & WELCOME OVERLAY ===
    this.tour = new EditorTourOverlay({
      isEditVisible: () => this.lastState?.mode === 'edit' && !this.welcomeVisible && !this.editChrome.hidden,
      isCompact: () => this.compactMode,
      preparePanelsForStep: (stepId) => this.preparePanelsForStep(stepId),
      resolveTarget: (stepId) => this.resolveTourTarget(stepId),
      exitFocusMode: () => {
        if (this.focusMode) this.setFocusMode(false, true);
      },
      showToast: (text) => this.showToast(text),
      onCue: (cue) => this.cb.onCue?.(cue),
    });

    this.welcome = createEditorHomeScreen({
      cb: this.cb,
      modalCard: this.modals.card,
      openBlueprints: () => this.openBlueprintsModal(),
      openImport: () => this.openImportModal(),
    });

    this.root.append(
      this.editChrome,
      this.playBanner.element,
      this.welcome.element,
      this.tour.element,
      this.modals.overlay,
      this.palette.dragGhost,
      this.toast.element,
    );
    container.appendChild(this.root);

    this.applyCompactState();
    this.updateInspectorVisibility();
    this.palette.render();
  }

  update(state: EditorUiState): void {
    this.lastState = state;
    const isEditMode = state.mode === 'edit';
    const homeVisible = Boolean(state.welcome?.visible);
    const chromeVisible = isEditMode && !homeVisible;
    this.welcomeVisible = homeVisible;

    this.editChrome.hidden = !chromeVisible;
    this.playBanner.update(state.mode);
    this.root.dataset.mode = state.mode;
    this.welcome.update(state.welcome);

    if (!isEditMode) {
      if (this.modals.isOpen()) this.closeModal();
    } else if (!homeVisible) {
      this.topbar.update(state);
      this.dock.syncTools(state.tool);

      if (
        (state.tool === 'place' || state.tool === 'repeat') &&
        (state.placeKind !== this.lastPlaceKind || state.tool !== this.lastTool)
      ) {
        this.palette.syncCategoryForExternalPlace(state.placeKind, state.placeKind !== this.lastPlaceKind);
        this.palette.showInfo(state.placeKind, state.placePropKind);
      }
      this.lastPlaceKind = state.placeKind;
      this.lastTool = state.tool;
      this.precision.sync(state);

      this.palette.sync({
        tool: state.tool,
        placeKind: state.placeKind,
        placePropKind: state.placePropKind,
        activePrefabId: state.activePrefabId,
        prefabs: state.prefabs,
        selection: state.selection,
      });
      this.dock.updatePlaceChip(state);
      this.contextToolbar.update(state);

      this.minimap.renderIfChanged(state.doc);
      if (state.viewportBounds !== undefined) {
        this.updateViewport(state.viewportBounds);
      }

      this.inspectorPanel.render(state.doc, state.selection, state.issues);
      this.modals.syncBlueprints(state);
    }

    this.topbar.setFocusPressed(this.focusMode);
    this.updateFocusPill(state);
    this.tour.updateVisibility();

    if (state.statusToast && state.statusToast !== this.lastToastProp) {
      this.lastToastProp = state.statusToast;
      this.showToast(state.statusToast);
    } else if (!state.statusToast) {
      this.lastToastProp = undefined;
    }
  }

  private updateFocusPill(state: EditorUiState): void {
    const show = this.focusMode && state.mode === 'edit' && !this.welcomeVisible;
    this.focusPill.update(show, state);
    this.root.classList.toggle('is-focus-mode', this.focusMode && show);
  }

  setContextAnchor(anchor: { x: number; y: number } | null): void {
    this.contextToolbar.setAnchor(anchor);
  }

  frame(): void {
    if (this.tour.isActive && !this.tour.element.hidden) {
      this.tour.updateHighlight();
    }
  }

  noteRecentKind(kind: CustomItemKind): void {
    this.palette.noteRecentKind(kind);
  }

  focusPaletteSearch(): void {
    this.palette.focusSearch();
  }

  private togglePaletteDrawer(): void {
    if (!this.compactMode) return;
    this.setPaletteDrawerOpen(!this.paletteDrawerOpen);
  }

  private setPaletteDrawerOpen(open: boolean): void {
    this.paletteDrawerOpen = open;
    if (open) {
      this.inspectorOpen = false;
      this.updateInspectorVisibility();
    }
    this.applyCompactState();
  }

  private closeCompactPanels(): void {
    if (!this.compactMode) return;
    if (this.paletteDrawerOpen || this.inspectorOpen) {
      this.paletteDrawerOpen = false;
      this.inspectorOpen = false;
      this.applyCompactState();
      this.updateInspectorVisibility();
    }
  }

  private applyCompactState(): void {
    this.root.classList.toggle('is-compact', this.compactMode);
    const drawerOpen = this.compactMode && this.paletteDrawerOpen;
    this.root.classList.toggle('is-palette-open', drawerOpen);
    this.dock.dockObjectsBtn.setAttribute('aria-expanded', String(drawerOpen));
    this.dock.dockInspectorBtn.setAttribute('aria-expanded', String(this.compactMode && this.inspectorOpen));
    this.palette.updateCollapseUi();
  }

  private updateInspectorVisibility(): void {
    this.inspectorPanel.applyVisibility(this.compactMode, this.inspectorOpen);
    if (this.compactMode) {
      this.root.classList.toggle('is-inspector-open', this.inspectorOpen);
    } else {
      this.root.classList.remove('is-inspector-open');
    }
    this.dock.dockInspectorBtn.setAttribute('aria-expanded', String(this.compactMode && this.inspectorOpen));
  }

  private toggleInspector(): void {
    if (this.compactMode) {
      this.inspectorOpen = !this.inspectorOpen;
      if (this.inspectorOpen) this.paletteDrawerOpen = false;
    } else {
      this.inspectorOpen = !this.inspectorOpen;
    }
    this.updateInspectorVisibility();
    this.applyCompactState();
    this.cb.onCue?.('paper');
    this.tour.scheduleHighlight();
  }

  toggleFocusMode(force?: boolean): void {
    const next = force ?? !this.focusMode;
    if (next === this.focusMode) return;
    this.setFocusMode(next);
  }

  private setFocusMode(on: boolean, silent = false): void {
    this.focusMode = on;
    if (!silent) this.cb.onCue?.('paper');
    if (on) {
      this.paletteDrawerOpen = false;
      if (this.compactMode) {
        this.inspectorOpen = false;
        this.updateInspectorVisibility();
      }
      this.applyCompactState();
    }
    if (this.lastState) {
      this.topbar.setFocusPressed(this.focusMode);
      this.updateFocusPill(this.lastState);
      this.dock.updatePlaceChip(this.lastState);
    }
    this.tour.scheduleHighlight();
  }

  // ── ORIENTATION TOUR BRIDGE ──────────────────────────────────────────────

  startOrientation(): void {
    this.tour.start();
  }

  notifyOrientation(signal: OrientationSignal): void {
    this.tour.notify(signal);
  }

  private preparePanelsForStep(stepId: OrientationStepId): void {
    preparePanelsForStep(
      {
        isCompact: () => this.compactMode,
        ensurePaletteExpanded: () => this.palette.ensureExpanded(),
        closeCompactPanels: () => this.closeCompactPanels(),
        openPaletteDrawerOnly: () => {
          this.paletteDrawerOpen = true;
          this.inspectorOpen = false;
          this.applyCompactState();
          this.updateInspectorVisibility();
        },
        openInspectorOnly: () => {
          this.paletteDrawerOpen = false;
          this.applyCompactState();
          this.inspectorOpen = true;
          this.updateInspectorVisibility();
        },
        selectCategoryFilter: (cat) => this.palette.selectCategoryFilter(cat),
        clearSelection: () => this.cb.onClearSelection(),
        openInspectorLoadout: () => this.inspectorPanel.openSection('loadout'),
      },
      stepId,
    );
  }

  private resolveTourTarget(stepId: OrientationStepId): HTMLElement | null {
    return resolveTourTarget(
      {
        editChrome: this.editChrome,
        isCompact: () => this.compactMode,
        isPaletteCollapsed: () => this.palette.isCollapsed,
        isPaletteDrawerOpen: () => this.paletteDrawerOpen,
        isInspectorOpen: () => this.inspectorOpen,
        minimapTrack: this.minimap.track,
        toolDock: this.dock.toolDock,
        paletteGrid: this.palette.grid,
        dockInspectorBtn: this.dock.dockInspectorBtn,
        inspectorShell: this.inspectorPanel.element,
        inspectorToggleBtn: this.inspectorPanel.toggleBtn,
        topbarEl: this.topbar.element,
      },
      stepId,
    );
  }

  // ── MODALS ───────────────────────────────────────────────────────────────

  isModalOpen(): boolean { return this.modals.isOpen(); }
  closeModal(): void { this.modals.close(); }
  openBlueprintsModal(): void { this.modals.openBlueprints(); }
  openImportModal(): void { this.modals.openImport(); }
  openHelpModal(): void { this.modals.openHelp(); }
  openShareModal(doc: CustomLevelDoc): void { this.modals.openShare(doc); }
  openUnsavedDialog(opts: UnsavedDialogOptions): void { this.modals.openUnsaved(opts); }
  openStorageErrorDialog(error: StorageError, opts: StorageErrorDialogOptions = {}): void {
    this.modals.openStorageError(error, opts);
  }

  // ── TOAST / VIEWPORT / LIFECYCLE ─────────────────────────────────────────

  showToast(text: string): void {
    this.toast.show(text);
  }

  updateViewport(bounds: EditorViewportBounds | null): void {
    this.lastViewport = bounds;
    this.minimap.updateViewport(bounds, this.lastState?.doc);
  }

  private jumpToFirstIssue(): void {
    const issues = this.lastState?.issues ?? [];
    if (issues.length === 0) return;
    const firstErr = issues.find((i) => i.severity === 'error' && typeof i.x === 'number');
    const firstAny = issues.find((i) => typeof i.x === 'number');
    const target = firstErr ?? firstAny;
    if (target && typeof target.x === 'number') {
      this.cb.onFocusX(target.x);
    }
    this.inspectorOpen = true;
    this.updateInspectorVisibility();
    this.applyCompactState();
    this.cb.onCue?.('paper');
  }

  destroy(): void {
    this.toast.destroy();
    this.tour.destroy();
    this.palette.destroy();
    this.root.removeEventListener('keydown', this.handleRootKeyDown);
    this.root.removeEventListener('keyup', this.handleRootKeyUp);
    this.modals.destroy();
    this.compactMql?.removeEventListener('change', this.handleCompactChange);
    this.inspectorPanel.destroy();
    this.root.remove();
  }
}
