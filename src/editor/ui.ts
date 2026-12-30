import './editor-shell.css';
import './editor-inspector.css';
import './editor-palette.css';
import type { CommunityCourseDetail } from '../community/types';
import {
  CUSTOM_LIMITS,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type CustomPropKind,
  type ValidationIssue,
} from '../sim/custom-level';
import { getCatalogEntry, getPropKindOption } from './catalog';
import { uiIcon, type EditorIconName } from './editor-icons';
import { EditorInspector, formatClearTime } from './inspector';
import { PHASE_STAGGER_KINDS } from './item-geometry';
import { objectArtSvg } from './object-art';
import type { AlignMode } from './operations';
import type { OrientationSignal, OrientationStepId } from './orientation';
import type { PrefabDef } from './prefabs';
import { getSelectedItemIds, getSelectedNodeIndices, type EditorSelection } from './selection';
import { SNAP_STEP_OPTIONS, type RepeatAlign, type RepeatMode, type RepeatSettings, type SnapSettings } from './settings';
import type { AutosaveSnapshot, SavedBlueprint, StorageError } from './storage';
import type { TerrainBrushMode, TerrainBrushSettings } from './terrain-brush';
import type {
  DocumentLoadRequest,
  EditorMode,
  EditorTool,
  EditorViewportBounds,
  EditorWelcomeState,
  TerrainGenOptions,
  TerrainStampKind,
} from './types';
import { EditorMinimap } from './ui-minimap';
import {
  renderBlueprintsModalContent,
  renderDeleteBlueprintDialog,
  renderHelpModalContent,
  renderImportModalContent,
  renderPrefabFormModal,
  renderResetModalContent,
  renderShareModalContent,
  renderStorageErrorDialogContent,
  renderUnsavedDialogContent,
  type ModalHost,
  type StorageErrorDialogOptions,
  type UnsavedDialogOptions,
} from './ui-modals';
import { EditorPalettePanel } from './ui-palette';
import { EditorTourOverlay } from './ui-tour';
import { EditorWelcomeView } from './ui-welcome';
import { escapeHtml, isEditableElement as isEditableTarget, isElementVisible } from './utils';

export type {
  DocumentLoadOrigin,
  DocumentLoadRequest,
  DocumentLoadSource,
  EditorMode,
  EditorViewportBounds,
  EditorWelcomeState,
  TerrainGenOptions,
  TerrainStampKind,
} from './types';

export interface EditorUiCallbacks {
  onToolChange: (tool: EditorTool) => void;
  onPlaceKindChange: (kind: CustomItemKind, propKind?: CustomPropKind) => void;
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPlaytest: (fromCamera: boolean) => void;
  onStopPlaytest: () => void;
  onStartVerify: () => void;
  onLoadDoc: (doc: CustomLevelDoc, request?: DocumentLoadRequest) => void;
  onSaveBlueprint: () => void;
  onSaveAsNewBlueprint: () => void;
  onDeleteBlueprint: (id: string) => boolean | void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode?: (index: number) => void;
  onDeleteNodes?: (indices: number[]) => void;
  onFocusX: (x: number) => void;
  onPanToX: (x: number) => void;
  onZoomReset: () => void;
  onGenerateTerrain: (opts: TerrainGenOptions) => void;
  onApplyTerrainStamp: (stamp: TerrainStampKind) => void;
  onRandomizeLook: () => void;
  onResetLevel: (kind: 'items' | 'blank') => void;
  onExit: () => void;
  onNewMountain: () => void;
  onContinueEditing: () => void;
  onStartOrientation: () => void;
  onClearSelection: () => void;
  onDropPlace: (kind: CustomItemKind, clientX: number, clientY: number, propKind?: CustomPropKind) => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
  onPrefabPlace?: (id: string) => void;
  onSavePrefab?: (name: string, includeTerrain: boolean) => void;
  onRenamePrefab?: (id: string, name: string) => void;
  onDeletePrefab?: (id: string) => void;
  onSnapChange?: (settings: Partial<SnapSettings>) => void;
  onBrushChange?: (settings: Partial<TerrainBrushSettings>) => void;
  onRepeatChange?: (settings: Partial<RepeatSettings>) => void;
  onRepeatSelectedItem?: (id: string) => void;
  onClearRepeatTemplate?: () => void;
  onAlignSelection?: (mode: AlignMode) => void;
  onDistributeSelection?: (axis: 'x' | 'y') => void;
  onSetSelectionLocked?: (locked: boolean) => void;
  onDuplicateSelection?: () => void;
  onDeleteSelection?: () => void;
  onPasteFromClipboard?: () => void;
  onCopySelection?: () => void;
  onCutSelection?: () => void;
  onToggleItemLock?: (id: string, locked: boolean) => void;
  onToggleLinkPick?: (padId: string) => void;
  getLinkingPadId?: () => string | null;
  onPublishCourse?: (opts: {
    title: string;
    author: string;
    description: string;
    allowRemix: boolean;
  }) => Promise<CommunityCourseDetail>;
  onImportCourseById?: (idOrCode: string) => Promise<void>;
}

export interface EditorUiState {
  doc: CustomLevelDoc;
  mode: EditorMode;
  tool: EditorTool;
  placeKind: CustomItemKind;
  placePropKind?: CustomPropKind;
  selection: EditorSelection;
  issues: readonly ValidationIssue[];
  canUndo: boolean;
  canRedo: boolean;
  blueprints: readonly SavedBlueprint[];
  autosaveSnapshots?: readonly AutosaveSnapshot[];
  storageAvailable?: boolean;
  dirty: boolean;
  viewportBounds?: EditorViewportBounds | null;
  statusToast?: string;
  clearCheckResult?: { passed: boolean; clearTimeMs?: number } | null;
  welcome?: EditorWelcomeState;
  prefabs?: readonly PrefabDef[];
  activePrefabId?: string | null;
  snap?: SnapSettings;
  brush?: TerrainBrushSettings;
  repeat?: RepeatSettings;
  repeatTemplate?: CustomItem | null;
  hasClipboard?: boolean;
}

interface PrecisionBarRefs {
  root: HTMLDivElement;
  snapToggle: HTMLInputElement;
  snapStep: HTMLSelectElement;
  gridToggle: HTMLInputElement;
  brushPanel: HTMLDivElement;
  brushMode: HTMLSelectElement;
  brushRadius: HTMLInputElement;
  brushRadiusVal: HTMLSpanElement;
  brushStrength: HTMLInputElement;
  brushStrengthVal: HTMLSpanElement;
  repeatPanel: HTMLDivElement;
  repeatMode: HTMLSelectElement;
  repeatSpacingWrap: HTMLSpanElement;
  repeatSpacing: HTMLInputElement;
  repeatSpacingVal: HTMLSpanElement;
  repeatCountWrap: HTMLSpanElement;
  repeatCount: HTMLInputElement;
  repeatCountVal: HTMLSpanElement;
  repeatAlign: HTMLSelectElement;
  repeatStaggerWrap: HTMLSpanElement;
  repeatStagger: HTMLInputElement;
  repeatStaggerVal: HTMLSpanElement;
}

const TOOL_SPECS: ReadonlyArray<{
  id: EditorTool;
  label: string;
  key: string;
  title: string;
  icon: EditorIconName;
}> = [
  { id: 'select', label: 'Select', key: 'V', title: 'Select & move items (V)', icon: 'cursor' },
  { id: 'terrain', label: 'Sculpt', key: 'T', title: 'Sculpt terrain nodes (T)', icon: 'mountain' },
  { id: 'place', label: 'Place', key: 'P', title: 'Place selected object or prefab (P)', icon: 'pin' },
  { id: 'repeat', label: 'Repeat', key: 'R', title: 'Drag a line to repeat-place the selected object (R)', icon: 'duplicate' },
  { id: 'erase', label: 'Erase', key: 'X', title: 'Click items or nodes to erase (X)', icon: 'eraser' },
];

type ActiveModalKind =
  | 'none'
  | 'blueprints'
  | 'share'
  | 'reset'
  | 'unsaved'
  | 'storage-error'
  | 'delete-confirm'
  | 'import'
  | 'help'
  | 'prefab-save'
  | 'prefab-rename';

export class EditorUi {
  private readonly root: HTMLDivElement;
  private readonly editChrome: HTMLDivElement;
  private readonly topbar: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly dirtyDot: HTMLSpanElement;
  private readonly certPill: HTMLSpanElement;
  private readonly issuesPill: HTMLButtonElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly shareBtn: HTMLButtonElement;
  private readonly shareErrDot: HTMLSpanElement;
  private readonly focusModeBtn: HTMLButtonElement;

  private readonly inspectorShell: HTMLElement;
  private readonly inspectorToggleBtn: HTMLButtonElement;
  private readonly inspector: EditorInspector;
  private inspectorOpen = true;

  private readonly minimap: EditorMinimap;
  private readonly palette: EditorPalettePanel;
  private readonly welcome: EditorWelcomeView;
  private readonly tour: EditorTourOverlay;

  private readonly toolDock: HTMLDivElement;
  private readonly toolBtns = new Map<EditorTool, HTMLButtonElement>();
  private readonly dockObjectsBtn: HTMLButtonElement;
  private readonly dockInspectorBtn: HTMLButtonElement;
  private paletteDrawerOpen = false;

  private readonly placeChip: HTMLDivElement;
  private readonly placeChipArt: HTMLSpanElement;
  private readonly placeChipLabel: HTMLSpanElement;
  private readonly placeChipHint: HTMLSpanElement;
  private readonly placeChipResetBtn: HTMLButtonElement;
  private placeChipKey = '';

  private readonly contextToolbar: HTMLDivElement;
  private contextAnchor: { x: number; y: number } | null = null;
  private lastContextSig = '';

  private readonly precision: PrecisionBarRefs;

  private readonly focusPill: HTMLDivElement;
  private readonly focusPillLabel: HTMLSpanElement;
  private focusMode = false;

  private readonly playBanner: HTMLDivElement;
  private readonly playBannerBadge: HTMLSpanElement;
  private readonly playBannerText: HTMLSpanElement;
  private readonly playBannerStopBtn: HTMLButtonElement;

  private readonly modalOverlay: HTMLDivElement;
  private readonly modalCard: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;

  private compactMode = false;
  private readonly compactMql: MediaQueryList | null;
  private welcomeVisible = false;

  private activeModal: ActiveModalKind = 'none';
  private modalCancel: (() => void) | null = null;
  private lastState: EditorUiState | null = null;
  private lastViewport: EditorViewportBounds | null = null;
  private lastBlueprintsRef: readonly SavedBlueprint[] | null = null;
  private lastSnapshotsRef: readonly AutosaveSnapshot[] | null = null;
  private lastStorageAvailableRef: boolean | null = null;
  private lastPlaceKind: CustomItemKind | null = null;
  private lastTool: EditorTool = 'select';
  private lastToastProp: string | undefined;
  private toastTimer: number | null = null;

  private readonly handleRootKeyDown: (e: KeyboardEvent) => void;
  private readonly handleRootKeyUp: (e: KeyboardEvent) => void;
  private readonly handleGlobalKeyDown: (e: KeyboardEvent) => void;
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

    this.handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (this.activeModal === 'none') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (isEditableTarget(e.target) && e.target instanceof HTMLElement) {
          e.target.blur();
        } else {
          this.cancelModal();
        }
        return;
      }
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', this.handleGlobalKeyDown, true);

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

    // === TOP BAR (grid row 1) ===
    this.topbar = document.createElement('header');
    this.topbar.className = 'ed-topbar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'ed-top-group ed-top-identity';

    const brand = document.createElement('span');
    brand.className = 'ed-brand';
    brand.title = 'Heaven HR · Field Architect';
    brand.innerHTML = `<span class="ed-brand-icon">${uiIcon('mountain')}</span><span class="ed-brand-text">FIELD ARCHITECT</span>`;

    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.className = 'ed-top-name';
    this.nameInput.maxLength = CUSTOM_LIMITS.maxNameLength;
    this.nameInput.placeholder = 'Course Name';
    this.nameInput.setAttribute('aria-label', 'Course Name');
    this.nameInput.addEventListener('input', () => {
      const val = this.nameInput.value;
      this.cb.onMutate((d) => {
        d.name = val;
      }, false);
    });
    this.nameInput.addEventListener('change', () => {
      const val = this.nameInput.value.trim() || 'Untitled Mountain';
      this.cb.onMutate((d) => {
        d.name = val;
      }, true);
    });

    this.dirtyDot = document.createElement('span');
    this.dirtyDot.className = 'ed-dirty-dot';
    this.dirtyDot.title = 'Unsaved changes';
    this.dirtyDot.hidden = true;

    const nameWrap = document.createElement('div');
    nameWrap.className = 'ed-name-wrap';
    nameWrap.append(this.nameInput, this.dirtyDot);

    this.certPill = document.createElement('span');
    this.certPill.className = 'ed-top-cert is-draft';
    this.certPill.textContent = 'DRAFT';

    this.issuesPill = document.createElement('button');
    this.issuesPill.type = 'button';
    this.issuesPill.className = 'ed-top-issues is-ok';
    this.issuesPill.title = 'HR Inspection status — click to jump to first issue';
    this.issuesPill.addEventListener('click', () => this.jumpToFirstIssue());

    leftGroup.append(brand, nameWrap, this.certPill, this.issuesPill);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'ed-topbar-actions';

    const historyGroup = document.createElement('div');
    historyGroup.className = 'ed-top-group ed-cluster-history';
    this.undoBtn = this.makeTopBtn('Undo', 'Undo (Ctrl+Z)', () => this.cb.onUndo(), {
      icon: 'undo',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Undo',
    });
    this.redoBtn = this.makeTopBtn('Redo', 'Redo (Ctrl+Shift+Z)', () => this.cb.onRedo(), {
      icon: 'redo',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Redo',
    });
    historyGroup.append(this.undoBtn, this.redoBtn);

    const fileGroup = document.createElement('div');
    fileGroup.className = 'ed-top-group ed-cluster-file';
    const bpBtn = this.makeTopBtn(
      'Blueprints',
      'Starter templates, saved blueprints & import',
      () => {
        this.cb.onCue?.('paper');
        this.openBlueprintsModal();
      },
      { icon: 'archive' },
    );
    const saveBtn = this.makeTopBtn(
      'Save',
      'Save changes to current blueprint (Ctrl+S)',
      () => this.cb.onSaveBlueprint(),
      { icon: 'save', extraClass: 'ed-btn-save', dataset: { tour: 'save' } },
    );
    const saveAsBtn = this.makeTopBtn(
      'Save As New',
      'Save as a separate new blueprint copy',
      () => this.cb.onSaveAsNewBlueprint(),
      { icon: 'saveAs', extraClass: 'ed-btn-secondary' },
    );
    const resetBtn = this.makeTopBtn(
      'Reset',
      'Clear items or reset level to a blank slope',
      () => this.openResetModal(),
      { icon: 'reset', extraClass: 'ed-btn-danger' },
    );
    fileGroup.append(bpBtn, saveBtn, saveAsBtn, resetBtn);

    const playGroup = document.createElement('div');
    playGroup.className = 'ed-top-group ed-cluster-play';
    const testBtn = this.makeTopBtn(
      'Test',
      'Playtest from Base Camp (Ctrl+Enter)',
      () => this.cb.onPlaytest(false),
      { icon: 'play', extraClass: 'ed-btn-teal', dataset: { tour: 'playtest' } },
    );
    const testHereBtn = this.makeTopBtn(
      'Test Here',
      'Playtest from current camera position (Ctrl+Shift+Enter)',
      () => this.cb.onPlaytest(true),
      { icon: 'playHere' },
    );

    this.shareBtn = document.createElement('button');
    this.shareBtn.type = 'button';
    this.shareBtn.className = 'ed-btn ed-btn-gold ed-btn-publish';
    this.shareBtn.title = 'Certify & get shareable link';
    this.shareBtn.setAttribute('aria-label', 'Verify & Publish');
    this.shareBtn.innerHTML = `${uiIcon('publish')}<span class="ed-btn-label">Verify &amp; Publish</span>`;
    this.shareErrDot = document.createElement('span');
    this.shareErrDot.className = 'ed-err-badge';
    this.shareErrDot.hidden = true;
    this.shareBtn.append(this.shareErrDot);
    this.shareBtn.addEventListener('click', () => {
      if (this.lastState) this.openShareModal(this.lastState.doc);
    });
    playGroup.append(testBtn, testHereBtn, this.shareBtn);

    const utilGroup = document.createElement('div');
    utilGroup.className = 'ed-top-group ed-cluster-util';
    const helpBtn = this.makeTopBtn('Help', 'Help & keyboard shortcuts (?)', () => this.openHelpModal(), {
      icon: 'help',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Help & keyboard shortcuts',
    });
    this.focusModeBtn = this.makeTopBtn('Focus', 'Focus mode — hide panels (H)', () => this.toggleFocusMode(), {
      icon: 'focus',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Toggle focus mode',
    });
    this.focusModeBtn.setAttribute('aria-pressed', 'false');
    const exitBtn = this.makeTopBtn('Exit', 'Exit Field Architect', () => this.cb.onExit(), {
      icon: 'exit',
      extraClass: 'ed-btn-exit',
    });
    utilGroup.append(helpBtn, this.focusModeBtn, exitBtn);

    actionsWrap.append(historyGroup, fileGroup, playGroup, utilGroup);
    this.topbar.append(leftGroup, actionsWrap);

    // === MIDDLE STAGE ===
    const stage = document.createElement('div');
    stage.className = 'ed-stage';

    this.inspectorShell = document.createElement('aside');
    this.inspectorShell.className = 'ed-inspector-shell';

    this.inspectorToggleBtn = document.createElement('button');
    this.inspectorToggleBtn.type = 'button';
    this.inspectorToggleBtn.className = 'ed-insp-toggle';
    this.inspectorToggleBtn.dataset.tour = 'inspector-toggle';
    this.inspectorToggleBtn.innerHTML = uiIcon('chevronRight');
    this.inspectorToggleBtn.addEventListener('click', () => this.toggleInspector());

    const inspBody = document.createElement('div');
    inspBody.className = 'ed-inspector-body';
    this.inspector = new EditorInspector(inspBody, {
      onMutate: (mutator, commit) => this.cb.onMutate(mutator, commit),
      onDuplicateItem: (id) => this.cb.onDuplicateItem(id),
      onDeleteItem: (id) => this.cb.onDeleteItem(id),
      onDeleteNode: (index) => {
        if (this.cb.onDeleteNode) {
          this.cb.onDeleteNode(index);
        } else {
          this.cb.onMutate((d) => {
            if (index > 0 && index < d.surface.length - 1 && d.surface.length > CUSTOM_LIMITS.minNodes) {
              d.surface.splice(index, 1);
            }
          }, true);
        }
      },
      onFocusX: (x) => this.cb.onFocusX(x),
      onGenerateTerrain: (opts) => this.cb.onGenerateTerrain(opts),
      onApplyTerrainStamp: (stamp) => this.cb.onApplyTerrainStamp(stamp),
      onRandomizeLook: () => this.cb.onRandomizeLook(),
      getCameraX: () => this.lastViewport?.camX ?? 0,
      onDeleteNodes: (indices) => {
        if (this.cb.onDeleteNodes) this.cb.onDeleteNodes(indices);
        else {
          this.cb.onMutate((d) => {
            const sorted = [...new Set(indices)].sort((a, b) => b - a);
            for (const idx of sorted) {
              if (idx > 0 && idx < d.surface.length - 1 && d.surface.length > CUSTOM_LIMITS.minNodes) {
                d.surface.splice(idx, 1);
              }
            }
          }, true);
        }
      },
      onDuplicateSelection: () => this.cb.onDuplicateSelection?.(),
      onDeleteSelection: () => this.cb.onDeleteSelection?.(),
      onSetSelectionLocked: (locked) => this.cb.onSetSelectionLocked?.(locked),
      onToggleItemLock: (id, locked) => this.cb.onToggleItemLock?.(id, locked),
      onAlignSelection: (mode) => this.cb.onAlignSelection?.(mode),
      onDistributeSelection: (axis) => this.cb.onDistributeSelection?.(axis),
      onToggleLinkPick: (padId) => this.cb.onToggleLinkPick?.(padId),
      getLinkingPadId: () => this.cb.getLinkingPadId?.() ?? null,
    });

    this.inspectorShell.append(this.inspectorToggleBtn, inspBody);
    stage.appendChild(this.inspectorShell);

    // === FLOATING TOOL DOCK ===
    this.toolDock = document.createElement('div');
    this.toolDock.className = 'ed-tool-dock';
    this.toolDock.setAttribute('role', 'toolbar');
    this.toolDock.setAttribute('aria-label', 'Editing tools');
    for (const spec of TOOL_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-dock-btn ed-tool-pill';
      btn.dataset.tool = spec.id;
      btn.title = spec.title;
      btn.setAttribute('aria-label', `${spec.label} tool (${spec.key})`);
      btn.innerHTML = `${uiIcon(spec.icon)}<span class="ed-dock-label">${spec.label}</span><kbd class="ed-kbd">${spec.key}</kbd>`;
      btn.addEventListener('click', () => {
        this.cb.onCue?.('paper');
        this.cb.onToolChange(spec.id);
      });
      this.toolBtns.set(spec.id, btn);
      this.toolDock.appendChild(btn);
    }
    const dockSep = document.createElement('span');
    dockSep.className = 'ed-dock-sep';
    dockSep.setAttribute('aria-hidden', 'true');
    this.toolDock.appendChild(dockSep);
    const resetViewBtn = document.createElement('button');
    resetViewBtn.type = 'button';
    resetViewBtn.className = 'ed-dock-btn';
    resetViewBtn.title = 'Focus selected / reset camera framing (F · +/- to zoom)';
    resetViewBtn.setAttribute('aria-label', 'Reset or focus camera view');
    resetViewBtn.innerHTML = `${uiIcon('frame')}<span class="ed-dock-label">Reset View</span>`;
    resetViewBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.cb.onZoomReset();
    });
    this.toolDock.appendChild(resetViewBtn);

    this.dockObjectsBtn = document.createElement('button');
    this.dockObjectsBtn.type = 'button';
    this.dockObjectsBtn.className = 'ed-dock-btn ed-dock-compact-only ed-dock-label-btn';
    this.dockObjectsBtn.dataset.tour = 'objects-toggle';
    this.dockObjectsBtn.innerHTML = `${uiIcon('grid')}<span class="ed-dock-label">Objects</span>`;
    this.dockObjectsBtn.title = 'Open object palette';
    this.dockObjectsBtn.setAttribute('aria-expanded', 'false');
    this.dockObjectsBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.togglePaletteDrawer();
    });
    this.toolDock.appendChild(this.dockObjectsBtn);

    this.dockInspectorBtn = document.createElement('button');
    this.dockInspectorBtn.type = 'button';
    this.dockInspectorBtn.className = 'ed-dock-btn ed-dock-compact-only ed-dock-label-btn';
    this.dockInspectorBtn.innerHTML = `${uiIcon('sliders')}<span class="ed-dock-label">Inspector</span>`;
    this.dockInspectorBtn.title = 'Toggle Inspector';
    this.dockInspectorBtn.setAttribute('aria-expanded', 'false');
    this.dockInspectorBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.toggleInspector();
    });
    this.toolDock.appendChild(this.dockInspectorBtn);

    // === MINIMAP & BOTTOM OBJECT PALETTE ===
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
      onOpenSavePrefab: () => this.openSavePrefabModal(),
      onOpenRenamePrefab: (prefab) => this.openRenamePrefabModal(prefab),
      onCue: (cue) => this.cb.onCue?.(cue),
    });

    // === PLACEMENT STATE CHIP ===
    this.placeChip = document.createElement('div');
    this.placeChip.className = 'ed-place-chip';
    this.placeChip.hidden = true;
    this.placeChipArt = document.createElement('span');
    this.placeChipArt.className = 'ed-place-chip-art';
    const placeCopy = document.createElement('span');
    placeCopy.className = 'ed-place-chip-copy';
    this.placeChipLabel = document.createElement('strong');
    this.placeChipLabel.className = 'ed-place-chip-label';
    this.placeChipHint = document.createElement('span');
    this.placeChipHint.className = 'ed-place-chip-hint';
    placeCopy.append(this.placeChipLabel, this.placeChipHint);
    this.placeChipResetBtn = document.createElement('button');
    this.placeChipResetBtn.type = 'button';
    this.placeChipResetBtn.className = 'ed-place-chip-reset';
    this.placeChipResetBtn.textContent = 'Default';
    this.placeChipResetBtn.title = 'Switch from copied object settings back to catalog default';
    this.placeChipResetBtn.hidden = true;
    this.placeChipResetBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.cb.onClearRepeatTemplate?.();
    });
    const cancelPlaceBtn = document.createElement('button');
    cancelPlaceBtn.type = 'button';
    cancelPlaceBtn.className = 'ed-place-chip-cancel';
    cancelPlaceBtn.innerHTML = `${uiIcon('close')}<span>Cancel</span>`;
    cancelPlaceBtn.title = 'Cancel placement (Esc)';
    cancelPlaceBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.cb.onToolChange('select');
    });
    this.placeChip.append(this.placeChipArt, placeCopy, this.placeChipResetBtn, cancelPlaceBtn);

    // === CONTEXTUAL TOOLBAR ===
    this.contextToolbar = document.createElement('div');
    this.contextToolbar.className = 'ed-context-toolbar';
    this.contextToolbar.hidden = true;
    this.contextToolbar.setAttribute('role', 'toolbar');
    this.contextToolbar.setAttribute('aria-label', 'Selected object actions');

    // === FOCUS MODE PILL ===
    this.focusPill = document.createElement('div');
    this.focusPill.className = 'ed-focus-pill';
    this.focusPill.hidden = true;
    const focusPillBrand = document.createElement('span');
    focusPillBrand.className = 'ed-focus-pill-brand';
    focusPillBrand.innerHTML = `${uiIcon('focus')}<span>Focus Mode</span>`;
    this.focusPillLabel = document.createElement('span');
    this.focusPillLabel.className = 'ed-focus-pill-name';
    const focusExitBtn = document.createElement('button');
    focusExitBtn.type = 'button';
    focusExitBtn.className = 'ed-btn ed-btn-gold ed-focus-exit';
    focusExitBtn.innerHTML = `${uiIcon('panels')}<span>Show Panels</span><kbd class="ed-kbd">H</kbd>`;
    focusExitBtn.addEventListener('click', () => {
      this.cb.onCue?.('paper');
      this.setFocusMode(false);
    });
    this.focusPill.append(focusPillBrand, this.focusPillLabel, focusExitBtn);

    stage.appendChild(this.toolDock);
    this.precision = this.buildPrecisionBar();
    this.editChrome.append(
      this.topbar,
      stage,
      this.palette.element,
      this.placeChip,
      this.contextToolbar,
      this.focusPill,
      this.precision.root,
    );

    // === PLAYTEST / VERIFY BANNER ===
    this.playBanner = document.createElement('div');
    this.playBanner.className = 'ed-play-banner';
    this.playBanner.hidden = true;
    this.playBannerBadge = document.createElement('span');
    this.playBannerBadge.className = 'ed-play-badge';
    this.playBannerText = document.createElement('span');
    this.playBannerText.className = 'ed-play-text';
    this.playBannerStopBtn = document.createElement('button');
    this.playBannerStopBtn.type = 'button';
    this.playBannerStopBtn.className = 'ed-btn ed-btn-gold';
    this.playBannerStopBtn.textContent = '← Back to Edit';
    this.playBannerStopBtn.addEventListener('click', () => this.cb.onStopPlaytest());
    this.playBanner.append(this.playBannerBadge, this.playBannerText, this.playBannerStopBtn);

    // === MODAL OVERLAY ===
    this.modalOverlay = document.createElement('div');
    this.modalOverlay.className = 'ed-modal-overlay';
    this.modalOverlay.hidden = true;
    this.modalOverlay.setAttribute('role', 'dialog');
    this.modalOverlay.setAttribute('aria-modal', 'true');
    this.modalOverlay.addEventListener('click', (e) => {
      if (e.target === this.modalOverlay) this.cancelModal();
    });
    this.modalCard = document.createElement('div');
    this.modalCard.className = 'ed-modal-card';
    this.modalOverlay.appendChild(this.modalCard);

    // === TOAST ===
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'ed-toast';
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.setAttribute('aria-live', 'polite');
    this.toastEl.hidden = true;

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

    this.welcome = new EditorWelcomeView({
      onNewMountain: () => this.cb.onNewMountain(),
      onContinueEditing: () => this.cb.onContinueEditing(),
      onOpenBlueprints: () => this.openBlueprintsModal(),
      onOpenTemplates: () => {
        this.openBlueprintsModal();
        window.requestAnimationFrame(() => {
          const section = this.modalCard.querySelector<HTMLElement>('[data-section="templates"]');
          section?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
      },
      onOpenImport: () => this.openImportModal(),
      onStartOrientation: () => this.cb.onStartOrientation(),
      onExit: () => this.cb.onExit(),
      onCue: (cue) => this.cb.onCue?.(cue),
    });

    this.root.append(
      this.editChrome,
      this.playBanner,
      this.welcome.element,
      this.tour.element,
      this.modalOverlay,
      this.palette.dragGhost,
      this.toastEl,
    );
    container.appendChild(this.root);

    this.applyCompactState();
    this.updateInspectorVisibility();
    this.palette.render();
  }

  private createModalHost(): ModalHost {
    return {
      modalCard: this.modalCard,
      beginModal: (compact = false) => this.beginModal(compact),
      closeModal: () => this.closeModal(),
      cancelModal: () => this.cancelModal(),
      isUnsavedModalActive: () => this.activeModal === 'unsaved',
      openBlueprintsModal: () => this.openBlueprintsModal(),
      openDeleteBlueprintDialog: (bp) => this.openDeleteBlueprintDialog(bp),
      showToast: (text) => this.showToast(text),
      getDoc: () => this.lastState?.doc,
      getBlueprints: () => this.lastState?.blueprints ?? [],
      getAutosaveSnapshots: () => this.lastState?.autosaveSnapshots ?? [],
      getStorageAvailable: () => this.lastState?.storageAvailable !== false,
      getIssues: () => this.lastState?.issues ?? [],
      getClearCheckResult: () => this.lastState?.clearCheckResult,
      onLoadDoc: (doc, req) => this.cb.onLoadDoc(doc, req),
      onDeleteBlueprint: (id) => this.cb.onDeleteBlueprint(id),
      onStartVerify: () => this.cb.onStartVerify(),
      onResetLevel: (kind) => this.cb.onResetLevel(kind),
      onStartOrientation: () => this.cb.onStartOrientation(),
      onSavePrefab: this.cb.onSavePrefab,
      onRenamePrefab: this.cb.onRenamePrefab,
      onPublishCourse: this.cb.onPublishCourse,
      onImportCourseById: this.cb.onImportCourseById,
    };
  }

  private buildPrecisionBar(): PrecisionBarRefs {
    const root = document.createElement('div');
    root.className = 'ed-precision-bar';
    root.setAttribute('role', 'toolbar');
    root.setAttribute('aria-label', 'Precision and brush tools');

    const snapGroup = document.createElement('div');
    snapGroup.className = 'ed-precision-group';
    const snapLabel = document.createElement('label');
    snapLabel.className = 'ed-precision-check';
    const snapToggle = document.createElement('input');
    snapToggle.type = 'checkbox';
    snapToggle.setAttribute('aria-label', 'Snap to grid');
    const snapText = document.createElement('span');
    snapText.textContent = 'Snap';
    snapLabel.append(snapToggle, snapText);

    const snapStep = document.createElement('select');
    snapStep.className = 'ed-precision-select';
    snapStep.setAttribute('aria-label', 'Snap increment');
    for (const step of SNAP_STEP_OPTIONS) {
      const o = document.createElement('option');
      o.value = String(step);
      o.textContent = `${step}px`;
      snapStep.appendChild(o);
    }
    snapStep.addEventListener('change', () => {
      this.cb.onSnapChange?.({ step: Number(snapStep.value) });
    });
    snapToggle.addEventListener('change', () => {
      this.cb.onSnapChange?.({ enabled: snapToggle.checked });
    });

    const gridLabel = document.createElement('label');
    gridLabel.className = 'ed-precision-check';
    const gridToggle = document.createElement('input');
    gridToggle.type = 'checkbox';
    gridToggle.setAttribute('aria-label', 'Show world grid');
    const gridText = document.createElement('span');
    gridText.textContent = 'Grid';
    gridLabel.append(gridToggle, gridText);
    gridToggle.addEventListener('change', () => {
      this.cb.onSnapChange?.({ showGrid: gridToggle.checked });
    });
    const snapHint = document.createElement('span');
    snapHint.className = 'ed-precision-hint';
    snapHint.textContent = 'Alt = bypass';
    snapGroup.append(snapLabel, snapStep, gridLabel, snapHint);

    const brushPanel = document.createElement('div');
    brushPanel.className = 'ed-precision-group ed-precision-terrain';
    brushPanel.hidden = true;
    const brushMode = document.createElement('select');
    brushMode.className = 'ed-precision-select';
    brushMode.setAttribute('aria-label', 'Sculpt brush mode');
    const brushModes: readonly { value: TerrainBrushMode; label: string }[] = [
      { value: 'nodes', label: 'Node edit' },
      { value: 'raise', label: 'Raise' },
      { value: 'lower', label: 'Lower' },
      { value: 'smooth', label: 'Smooth' },
      { value: 'flatten', label: 'Flatten' },
    ];
    for (const m of brushModes) {
      const o = document.createElement('option');
      o.value = m.value;
      o.textContent = m.label;
      brushMode.appendChild(o);
    }
    const brushRadius = document.createElement('input');
    brushRadius.type = 'range';
    brushRadius.className = 'ed-precision-range';
    brushRadius.min = '40';
    brushRadius.max = '420';
    brushRadius.step = '10';
    brushRadius.title = 'Brush radius';
    const brushRadiusVal = document.createElement('span');
    brushRadiusVal.className = 'ed-precision-value';
    const brushStrength = document.createElement('input');
    brushStrength.type = 'range';
    brushStrength.className = 'ed-precision-range';
    brushStrength.min = '0.05';
    brushStrength.max = '1';
    brushStrength.step = '0.05';
    brushStrength.title = 'Brush strength';
    const brushStrengthVal = document.createElement('span');
    brushStrengthVal.className = 'ed-precision-value';
    const emitBrush = () => {
      const mode = (brushMode.value as TerrainBrushMode) || 'nodes';
      this.cb.onBrushChange?.({
        mode,
        radius: Number(brushRadius.value),
        strength: Number(brushStrength.value),
      });
    };
    brushMode.addEventListener('change', () => emitBrush());
    brushRadius.addEventListener('input', () => {
      brushRadiusVal.textContent = `${brushRadius.value}px`;
      emitBrush();
    });
    brushStrength.addEventListener('input', () => {
      brushStrengthVal.textContent = Number(brushStrength.value).toFixed(2);
      emitBrush();
    });
    const radiusLbl = document.createElement('span');
    radiusLbl.className = 'ed-precision-label';
    radiusLbl.textContent = 'R';
    const strengthLbl = document.createElement('span');
    strengthLbl.className = 'ed-precision-label';
    strengthLbl.textContent = 'S';
    brushPanel.append(brushMode, radiusLbl, brushRadius, brushRadiusVal, strengthLbl, brushStrength, brushStrengthVal);

    const repeatPanel = document.createElement('div');
    repeatPanel.className = 'ed-precision-group ed-precision-repeat';
    repeatPanel.hidden = true;

    const repeatMode = document.createElement('select');
    repeatMode.className = 'ed-precision-select';
    repeatMode.setAttribute('aria-label', 'Repeat mode');
    for (const opt of [
      { value: 'spacing', label: 'By Gap' },
      { value: 'count', label: 'Fit Count' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      repeatMode.appendChild(o);
    }

    const repeatSpacingWrap = document.createElement('span');
    repeatSpacingWrap.className = 'ed-precision-seg';
    const spacingLbl = document.createElement('span');
    spacingLbl.className = 'ed-precision-label';
    spacingLbl.textContent = 'Gap';
    const repeatSpacing = document.createElement('input');
    repeatSpacing.type = 'range';
    repeatSpacing.className = 'ed-precision-range';
    repeatSpacing.min = '40';
    repeatSpacing.max = '800';
    repeatSpacing.step = '10';
    repeatSpacing.title = 'Spacing between repeated copies';
    repeatSpacing.setAttribute('aria-label', 'Repeat gap');
    const repeatSpacingVal = document.createElement('span');
    repeatSpacingVal.className = 'ed-precision-value';
    repeatSpacingWrap.append(spacingLbl, repeatSpacing, repeatSpacingVal);

    const repeatCountWrap = document.createElement('span');
    repeatCountWrap.className = 'ed-precision-seg';
    repeatCountWrap.hidden = true;
    const countLbl = document.createElement('span');
    countLbl.className = 'ed-precision-label';
    countLbl.textContent = 'Count';
    const repeatCount = document.createElement('input');
    repeatCount.type = 'range';
    repeatCount.className = 'ed-precision-range';
    repeatCount.min = '2';
    repeatCount.max = '24';
    repeatCount.step = '1';
    repeatCount.title = 'Exact number of copies to fit along drag';
    repeatCount.setAttribute('aria-label', 'Repeat count');
    const repeatCountVal = document.createElement('span');
    repeatCountVal.className = 'ed-precision-value';
    repeatCountWrap.append(countLbl, repeatCount, repeatCountVal);

    const repeatAlign = document.createElement('select');
    repeatAlign.className = 'ed-precision-select';
    repeatAlign.setAttribute('aria-label', 'Repeat alignment');
    for (const opt of [
      { value: 'ground', label: 'Follow Ground' },
      { value: 'line', label: 'Straight Line' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      repeatAlign.appendChild(o);
    }

    const repeatStaggerWrap = document.createElement('span');
    repeatStaggerWrap.className = 'ed-precision-seg';
    repeatStaggerWrap.hidden = true;
    const staggerLbl = document.createElement('span');
    staggerLbl.className = 'ed-precision-label';
    staggerLbl.textContent = 'Wave';
    const repeatStagger = document.createElement('input');
    repeatStagger.type = 'range';
    repeatStagger.className = 'ed-precision-range';
    repeatStagger.min = '0';
    repeatStagger.max = '2000';
    repeatStagger.step = '100';
    repeatStagger.title = 'Phase offset added per copy for timed hazards';
    repeatStagger.setAttribute('aria-label', 'Phase stagger');
    const repeatStaggerVal = document.createElement('span');
    repeatStaggerVal.className = 'ed-precision-value';
    repeatStaggerWrap.append(staggerLbl, repeatStagger, repeatStaggerVal);

    repeatMode.addEventListener('change', () => {
      this.cb.onRepeatChange?.({ mode: (repeatMode.value as RepeatMode) || 'spacing' });
    });
    repeatSpacing.addEventListener('input', () => {
      repeatSpacingVal.textContent = `${repeatSpacing.value}px`;
      this.cb.onRepeatChange?.({ spacing: Number(repeatSpacing.value) });
    });
    repeatCount.addEventListener('input', () => {
      repeatCountVal.textContent = `×${repeatCount.value}`;
      this.cb.onRepeatChange?.({ count: Number(repeatCount.value) });
    });
    repeatAlign.addEventListener('change', () => {
      this.cb.onRepeatChange?.({ align: (repeatAlign.value as RepeatAlign) || 'ground' });
    });
    repeatStagger.addEventListener('input', () => {
      const ms = Number(repeatStagger.value);
      repeatStaggerVal.textContent = ms > 0 ? `+${(ms / 1000).toFixed(1)}s` : 'Off';
      this.cb.onRepeatChange?.({ phaseStaggerMs: ms });
    });

    repeatPanel.append(repeatMode, repeatSpacingWrap, repeatCountWrap, repeatAlign, repeatStaggerWrap);

    root.append(snapGroup, brushPanel, repeatPanel);
    return {
      root,
      snapToggle,
      snapStep,
      gridToggle,
      brushPanel,
      brushMode,
      brushRadius,
      brushRadiusVal,
      brushStrength,
      brushStrengthVal,
      repeatPanel,
      repeatMode,
      repeatSpacingWrap,
      repeatSpacing,
      repeatSpacingVal,
      repeatCountWrap,
      repeatCount,
      repeatCountVal,
      repeatAlign,
      repeatStaggerWrap,
      repeatStagger,
      repeatStaggerVal,
    };
  }

  private makeTopBtn(
    text: string,
    title: string,
    onClick: () => void,
    opts: {
      icon?: EditorIconName;
      extraClass?: string;
      iconOnly?: boolean;
      ariaLabel?: string;
      dataset?: Record<string, string>;
    } = {},
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = opts.extraClass ? `ed-btn ${opts.extraClass}` : 'ed-btn';
    btn.title = title;
    if (opts.ariaLabel) btn.setAttribute('aria-label', opts.ariaLabel);
    else if (opts.icon) btn.setAttribute('aria-label', text);
    if (opts.dataset) {
      for (const [k, v] of Object.entries(opts.dataset)) btn.dataset[k] = v;
    }
    if (opts.icon) {
      const iconHtml = uiIcon(opts.icon);
      btn.innerHTML = opts.iconOnly
        ? iconHtml
        : `${iconHtml}<span class="ed-btn-label">${escapeHtml(text)}</span>`;
    } else {
      btn.textContent = text;
    }
    btn.addEventListener('click', onClick);
    return btn;
  }

  update(state: EditorUiState): void {
    this.lastState = state;
    const isEditMode = state.mode === 'edit';
    const homeVisible = Boolean(state.welcome?.visible);
    const chromeVisible = isEditMode && !homeVisible;
    this.welcomeVisible = homeVisible;

    this.editChrome.hidden = !chromeVisible;
    this.playBanner.hidden = isEditMode;
    this.root.dataset.mode = state.mode;
    this.welcome.update(state.welcome);

    if (!isEditMode) {
      if (this.activeModal !== 'none') this.closeModal();
      this.playBanner.classList.toggle('is-verify', state.mode === 'verify');
      if (state.mode === 'verify') {
        this.playBannerBadge.textContent = 'HR CLEAR CHECK';
        this.playBannerText.textContent = 'Reach the Sun from Base Camp without debug!';
        this.playBannerStopBtn.textContent = '✕ Back to Edit';
      } else {
        this.playBannerBadge.textContent = 'PLAYTEST';
        this.playBannerText.textContent = 'Ctrl+Enter or click Back to Edit';
        this.playBannerStopBtn.textContent = '← Back to Edit';
      }
    } else if (!homeVisible) {
      if (document.activeElement !== this.nameInput) {
        this.nameInput.value = state.doc.name;
      }

      this.dirtyDot.hidden = !state.dirty;

      if (state.doc.verified) {
        this.certPill.className = 'ed-top-cert is-certified';
        this.certPill.textContent =
          typeof state.doc.clearTimeMs === 'number'
            ? `★ CERTIFIED ${formatClearTime(state.doc.clearTimeMs)}`
            : '★ CERTIFIED';
      } else {
        this.certPill.className = 'ed-top-cert is-draft';
        this.certPill.textContent = 'DRAFT';
      }

      this.undoBtn.disabled = !state.canUndo;
      this.redoBtn.disabled = !state.canRedo;

      const errorCount = state.issues.filter((i) => i.severity === 'error').length;
      const warnCount = state.issues.filter((i) => i.severity === 'warning').length;
      this.shareErrDot.hidden = errorCount === 0;
      this.shareErrDot.textContent = String(errorCount);

      if (errorCount > 0) {
        this.issuesPill.className = 'ed-top-issues is-error';
        this.issuesPill.textContent =
          warnCount > 0
            ? `! ${errorCount} err · ${warnCount} warn`
            : `! ${errorCount} error${errorCount === 1 ? '' : 's'}`;
        this.issuesPill.title = 'Click to jump to the first HR Inspection error';
      } else if (warnCount > 0) {
        this.issuesPill.className = 'ed-top-issues is-warning';
        this.issuesPill.textContent = `▲ ${warnCount} warn`;
        this.issuesPill.title = 'Click to jump to the first HR Inspection warning';
      } else {
        this.issuesPill.className = 'ed-top-issues is-ok';
        this.issuesPill.textContent = '✓ OK';
        this.issuesPill.title = 'All HR Inspection checks passed';
      }

      for (const [toolId, btn] of this.toolBtns) {
        const active = toolId === state.tool;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      }

      if (
        (state.tool === 'place' || state.tool === 'repeat') &&
        (state.placeKind !== this.lastPlaceKind || state.tool !== this.lastTool)
      ) {
        this.palette.syncCategoryForExternalPlace(state.placeKind, state.placeKind !== this.lastPlaceKind);
        this.palette.showInfo(state.placeKind, state.placePropKind);
      }
      this.lastPlaceKind = state.placeKind;
      this.lastTool = state.tool;
      this.syncPrecisionBar(state);

      this.palette.sync({
        tool: state.tool,
        placeKind: state.placeKind,
        placePropKind: state.placePropKind,
        activePrefabId: state.activePrefabId,
        prefabs: state.prefabs,
        selection: state.selection,
      });
      this.updatePlaceChip(state);
      this.updateContextToolbar(state);

      this.minimap.renderIfChanged(state.doc);
      if (state.viewportBounds !== undefined) {
        this.updateViewport(state.viewportBounds);
      }

      this.inspector.render(state.doc, state.selection, state.issues);

      const snapshots = state.autosaveSnapshots ?? [];
      const storageAvailable = state.storageAvailable !== false;
      const changed =
        state.blueprints !== this.lastBlueprintsRef ||
        snapshots !== this.lastSnapshotsRef ||
        storageAvailable !== this.lastStorageAvailableRef;
      this.lastBlueprintsRef = state.blueprints;
      this.lastSnapshotsRef = snapshots;
      this.lastStorageAvailableRef = storageAvailable;
      if (this.activeModal === 'blueprints' && changed) {
        renderBlueprintsModalContent(this.createModalHost());
      }
    }

    this.focusModeBtn.setAttribute('aria-pressed', String(this.focusMode));
    this.focusModeBtn.classList.toggle('is-active', this.focusMode);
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
    this.focusPill.hidden = !show;
    this.root.classList.toggle('is-focus-mode', this.focusMode && show);
    if (show) {
      this.focusPillLabel.textContent = `${state.doc.name || 'Untitled Mountain'}${state.dirty ? ' · unsaved' : ''}`;
    }
  }

  private updatePlaceChip(state: EditorUiState): void {
    const isRepeat = state.tool === 'repeat';
    const show = state.tool === 'place' || isRepeat;
    this.placeChip.hidden = !show;
    this.placeChip.classList.toggle('is-repeat', isRepeat);
    if (!show) return;

    if (isRepeat) {
      const tpl = state.repeatTemplate ?? null;
      const activeKind = tpl?.kind ?? state.placeKind;
      const activePropKind =
        tpl?.kind === 'prop'
          ? tpl.propKind
          : activeKind === 'prop'
            ? state.placePropKind
            : undefined;
      const entry = getCatalogEntry(activeKind);
      const propVariant = activePropKind ? getPropKindOption(activePropKind) : undefined;
      const alignHint = state.repeat?.align === 'line' ? 'Shift locks flat' : 'hugs terrain';
      const key = `repeat:${tpl ? tpl.id : 'default'}:${activeKind}:${propVariant?.propKind ?? ''}:${alignHint}`;
      this.placeChipResetBtn.hidden = !tpl;
      if (this.placeChipKey !== key) {
        this.placeChipKey = key;
        this.placeChipArt.innerHTML = objectArtSvg(activeKind);
        this.placeChipLabel.textContent = tpl
          ? `Repeating Copy: ${propVariant?.label ?? entry.label}`
          : `Repeating: ${propVariant?.label ?? entry.label}`;
        this.placeChipHint.textContent = tpl
          ? `Keeps tuned settings · drag a line (${alignHint}) · Esc cancels`
          : `Drag a line (${alignHint}) · pick any object below · Esc cancels`;
      }
      return;
    }

    this.placeChipResetBtn.hidden = true;
    const prefab = state.activePrefabId
      ? state.prefabs?.find((p) => p.id === state.activePrefabId) ?? null
      : null;
    if (prefab) {
      const key = `prefab:${prefab.id}:${prefab.name}`;
      if (this.placeChipKey !== key) {
        this.placeChipKey = key;
        const firstKind = prefab.items[0]?.kind ?? state.placeKind;
        this.placeChipArt.innerHTML = objectArtSvg(firstKind);
        this.placeChipLabel.textContent = `Placing prefab: ${prefab.name}`;
        this.placeChipHint.textContent = `${prefab.items.length} object${prefab.items.length === 1 ? '' : 's'}${prefab.terrain ? ' + terrain' : ''} · click to place · Esc cancels`;
      }
      return;
    }
    const entry = getCatalogEntry(state.placeKind);
    const propVariant =
      state.placeKind === 'prop' && state.placePropKind ? getPropKindOption(state.placePropKind) : undefined;
    const key = `kind:${state.placeKind}:${propVariant?.propKind ?? ''}`;
    if (this.placeChipKey !== key) {
      this.placeChipKey = key;
      this.placeChipArt.innerHTML = objectArtSvg(state.placeKind);
      this.placeChipLabel.textContent = `Placing: ${propVariant?.label ?? entry.label}`;
      this.placeChipHint.textContent = 'Click or drag onto the mountain · Esc to cancel';
    }
  }

  private updateContextToolbar(state: EditorUiState): void {
    if (state.selection.kind === 'none' || state.tool === 'repeat') {
      this.contextToolbar.hidden = true;
      this.lastContextSig = '';
      return;
    }
    let sig = '';
    let artHtml = '';
    let accent = '#2f9e95';
    let label = '';
    let actionsHtml = '';
    let bind: (toolbar: HTMLDivElement) => void = () => {};

    const itemIds = getSelectedItemIds(state.selection);
    const nodeIndices = getSelectedNodeIndices(state.selection);

    if (state.selection.kind === 'item' || state.selection.kind === 'items') {
      const items = state.doc.items.filter((it) => itemIds.includes(it.id));
      if (items.length === 0) {
        this.contextToolbar.hidden = true;
        this.lastContextSig = '';
        return;
      }
      const single = items.length === 1 ? items[0] : null;
      const entry = single ? getCatalogEntry(single.kind) : null;
      const lockedCount = items.filter((it) => it.locked).length;
      const allLocked = lockedCount === items.length;
      const anyLocked = lockedCount > 0;
      sig = `item|${items.map((it) => `${it.id}:${it.locked ? 1 : 0}`).join(',')}`;
      artHtml = single ? objectArtSvg(single.kind) : objectArtSvg(items[0].kind);
      accent = entry?.color ?? '#8b5cf6';
      label = single
        ? `${entry?.label ?? single.kind}${single.locked ? ' · Locked' : ''}`
        : `${items.length} Objects Selected${anyLocked ? ` · ${lockedCount} locked` : ''}`;
      if (single) {
        sig += `|${single.kind}|${single.locked ? 1 : 0}`;
        actionsHtml = `
          <button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus</span></button>
          <button type="button" class="ed-ctx-btn" data-act="repeat" title="Repeat this object along a line (R)"${single.locked ? ' disabled' : ''}>${uiIcon('duplicate')}<span>Repeat</span></button>
          <button type="button" class="ed-ctx-btn" data-act="lock" title="${single.locked ? 'Unlock object' : 'Lock object'}">${uiIcon('sliders')}<span>${single.locked ? 'Unlock' : 'Lock'}</span></button>
          <button type="button" class="ed-ctx-btn" data-act="duplicate" title="Duplicate (Ctrl+D)"${single.locked ? ' disabled' : ''}>${uiIcon('duplicate')}<span>Duplicate</span></button>
          <button type="button" class="ed-ctx-btn is-danger" data-act="delete" title="Delete (Del)"${single.locked ? ' disabled' : ''}>${uiIcon('trash')}<span>Delete</span></button>`;
        bind = (toolbar) => {
          toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
            this.cb.onFocusX(single.x);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="repeat"]')?.addEventListener('click', () => {
            if (single.locked) return;
            this.cb.onCue?.('paper');
            this.cb.onRepeatSelectedItem?.(single.id);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="lock"]')?.addEventListener('click', () => {
            this.cb.onCue?.('paper');
            this.cb.onToggleItemLock?.(single.id, !single.locked);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="duplicate"]')?.addEventListener('click', () => {
            if (single.locked) return;
            this.cb.onCue?.('paper');
            this.cb.onDuplicateItem(single.id);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="delete"]')?.addEventListener('click', () => {
            if (single.locked) return;
            this.cb.onCue?.('paper');
            this.cb.onDeleteItem(single.id);
          });
        };
      } else {
        const cx = items.reduce((sum, it) => sum + it.x, 0) / items.length;
        actionsHtml = `
          <button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus</span></button>
          <button type="button" class="ed-ctx-btn" data-act="lock" title="Lock selected group"${allLocked ? ' disabled' : ''}>${uiIcon('sliders')}<span>Lock</span></button>
          <button type="button" class="ed-ctx-btn" data-act="unlock" title="Unlock selected group"${anyLocked ? '' : ' disabled'}>${uiIcon('sliders')}<span>Unlock</span></button>
          <button type="button" class="ed-ctx-btn" data-act="duplicate" title="Duplicate group (Ctrl+D)"${allLocked ? ' disabled' : ''}>${uiIcon('duplicate')}<span>Duplicate</span></button>
          <button type="button" class="ed-ctx-btn is-danger" data-act="delete" title="Delete unlocked objects (Del)"${allLocked ? ' disabled' : ''}>${uiIcon('trash')}<span>Delete</span></button>`;
        bind = (toolbar) => {
          toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
            this.cb.onFocusX(cx);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="lock"]')?.addEventListener('click', () => {
            this.cb.onCue?.('paper');
            this.cb.onSetSelectionLocked?.(true);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="unlock"]')?.addEventListener('click', () => {
            this.cb.onCue?.('paper');
            this.cb.onSetSelectionLocked?.(false);
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="duplicate"]')?.addEventListener('click', () => {
            this.cb.onCue?.('paper');
            this.cb.onDuplicateSelection?.();
          });
          toolbar.querySelector<HTMLButtonElement>('[data-act="delete"]')?.addEventListener('click', () => {
            this.cb.onCue?.('paper');
            this.cb.onDeleteSelection?.();
          });
        };
      }
    } else if (state.selection.kind === 'node' || state.selection.kind === 'nodes') {
      const pts = nodeIndices.map((idx) => ({ idx, pt: state.doc.surface[idx] })).filter((e) => Boolean(e.pt));
      if (pts.length === 0) {
        this.contextToolbar.hidden = true;
        this.lastContextSig = '';
        return;
      }
      const canDelete =
        pts.some((e) => e.idx > 0 && e.idx < state.doc.surface.length - 1) &&
        state.doc.surface.length > CUSTOM_LIMITS.minNodes;
      sig = `node|${nodeIndices.join(',')}|${state.doc.surface.length}`;
      accent = '#2f9e95';
      label = pts.length === 1 ? `Terrain Node #${pts[0].idx + 1}` : `${pts.length} Terrain Nodes`;
      const focusX = pts.reduce((sum, e) => sum + (e.pt?.x ?? 0), 0) / pts.length;
      actionsHtml = `
        <button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus</span></button>
        <button type="button" class="ed-ctx-btn is-danger" data-act="delete" title="Delete terrain node(s) (Del)"${canDelete ? '' : ' disabled'}>${uiIcon('trash')}<span>Delete</span></button>`;
      bind = (toolbar) => {
        toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
          this.cb.onFocusX(focusX);
        });
        toolbar.querySelector<HTMLButtonElement>('[data-act="delete"]')?.addEventListener('click', () => {
          if (!canDelete) return;
          this.cb.onCue?.('paper');
          if (pts.length > 1 && this.cb.onDeleteNodes) {
            this.cb.onDeleteNodes(pts.map((e) => e.idx));
          } else if (this.cb.onDeleteNode) {
            this.cb.onDeleteNode(pts[0].idx);
          } else {
            this.cb.onMutate((d) => {
              d.surface.splice(pts[0].idx, 1);
            }, true);
          }
        });
      };
    } else {
      sig = 'summit';
      accent = '#f2b84b';
      label = 'Summit & Sun';
      actionsHtml = `<button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus Summit</span></button>`;
      bind = (toolbar) => {
        toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
          this.cb.onFocusX(state.doc.summitX);
        });
      };
    }

    this.contextToolbar.hidden = false;
    if (sig !== this.lastContextSig) {
      this.lastContextSig = sig;
      this.contextToolbar.innerHTML = `
        <span class="ed-ctx-thumb" style="--ed-ctx-accent:${accent}">${artHtml || uiIcon('mountain')}</span>
        <span class="ed-ctx-label">${escapeHtml(label)}</span>
        <span class="ed-ctx-actions">${actionsHtml}</span>`;
      bind(this.contextToolbar);
    }
    this.positionContextToolbar();
  }

  setContextAnchor(anchor: { x: number; y: number } | null): void {
    this.contextAnchor = anchor;
    this.positionContextToolbar();
  }

  private positionContextToolbar(): void {
    if (this.contextToolbar.hidden) return;
    if (this.activeModal !== 'none' || this.editChrome.hidden) {
      this.contextToolbar.style.visibility = 'hidden';
      return;
    }
    const anchor = this.contextAnchor;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!anchor || anchor.x < -40 || anchor.x > vw + 40 || anchor.y < 0 || anchor.y > vh + 40) {
      this.contextToolbar.style.visibility = 'hidden';
      return;
    }
    const rect = this.contextToolbar.getBoundingClientRect();
    if (rect.width <= 0) {
      this.contextToolbar.style.visibility = 'hidden';
      return;
    }
    let left = anchor.x - rect.width / 2;
    let top = anchor.y - rect.height - 18;
    if (top < 58) top = anchor.y + 24;
    left = Math.max(8, Math.min(vw - rect.width - 8, left));
    top = Math.max(58, Math.min(vh - rect.height - 8, top));
    this.contextToolbar.style.visibility = 'visible';
    this.contextToolbar.style.left = `${Math.round(left)}px`;
    this.contextToolbar.style.top = `${Math.round(top)}px`;
  }

  frame(): void {
    if (this.tour.isActive && !this.tour.element.hidden) {
      this.tour.updateHighlight();
    }
  }

  private syncPrecisionBar(state: EditorUiState): void {
    const p = this.precision;
    if (!p) return;
    const snap = state.snap;
    if (snap) {
      if (document.activeElement !== p.snapToggle) p.snapToggle.checked = snap.enabled;
      if (document.activeElement !== p.snapStep) {
        const hasOpt = [...p.snapStep.options].some((o) => Number(o.value) === snap.step);
        if (!hasOpt) {
          const o = document.createElement('option');
          o.value = String(snap.step);
          o.textContent = `${snap.step}px`;
          p.snapStep.appendChild(o);
        }
        p.snapStep.value = String(snap.step);
      }
      if (document.activeElement !== p.gridToggle) p.gridToggle.checked = snap.showGrid;
    }
    const brush = state.brush;
    p.brushPanel.hidden = state.mode !== 'edit' || state.tool !== 'terrain';
    if (brush) {
      if (document.activeElement !== p.brushMode) p.brushMode.value = brush.mode;
      if (document.activeElement !== p.brushRadius) p.brushRadius.value = String(brush.radius);
      p.brushRadiusVal.textContent = `${Math.round(brush.radius)}px`;
      if (document.activeElement !== p.brushStrength) p.brushStrength.value = String(brush.strength);
      p.brushStrengthVal.textContent = Number(brush.strength).toFixed(2);
    }
    const repeat = state.repeat;
    p.repeatPanel.hidden = state.mode !== 'edit' || state.tool !== 'repeat';
    if (repeat) {
      const activeRepeatKind = state.repeatTemplate?.kind ?? state.placeKind;
      if (document.activeElement !== p.repeatMode) p.repeatMode.value = repeat.mode;
      p.repeatSpacingWrap.hidden = repeat.mode !== 'spacing';
      p.repeatCountWrap.hidden = repeat.mode !== 'count';
      if (document.activeElement !== p.repeatSpacing) p.repeatSpacing.value = String(repeat.spacing);
      p.repeatSpacingVal.textContent = `${Math.round(repeat.spacing)}px`;
      if (document.activeElement !== p.repeatCount) p.repeatCount.value = String(repeat.count);
      p.repeatCountVal.textContent = `×${repeat.count}`;
      if (document.activeElement !== p.repeatAlign) p.repeatAlign.value = repeat.align;
      const showStagger = PHASE_STAGGER_KINDS.has(activeRepeatKind);
      p.repeatStaggerWrap.hidden = !showStagger;
      if (document.activeElement !== p.repeatStagger) p.repeatStagger.value = String(repeat.phaseStaggerMs);
      p.repeatStaggerVal.textContent =
        repeat.phaseStaggerMs > 0 ? `+${(repeat.phaseStaggerMs / 1000).toFixed(1)}s` : 'Off';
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
    this.dockObjectsBtn.setAttribute('aria-expanded', String(drawerOpen));
    this.dockInspectorBtn.setAttribute('aria-expanded', String(this.compactMode && this.inspectorOpen));
    this.palette.updateCollapseUi();
  }

  private updateInspectorVisibility(): void {
    if (this.compactMode) {
      this.inspectorShell.classList.add('is-compact-drawer');
      this.inspectorShell.classList.toggle('is-open', this.inspectorOpen);
      this.inspectorShell.classList.remove('is-collapsed');
      this.root.classList.toggle('is-inspector-open', this.inspectorOpen);
    } else {
      this.inspectorShell.classList.remove('is-compact-drawer', 'is-open');
      this.inspectorShell.classList.toggle('is-collapsed', !this.inspectorOpen);
      this.root.classList.remove('is-inspector-open');
    }
    this.inspectorToggleBtn.innerHTML = uiIcon(this.inspectorOpen ? 'chevronRight' : 'chevronLeft');
    this.inspectorToggleBtn.setAttribute('aria-label', this.inspectorOpen ? 'Hide Inspector' : 'Show Inspector');
    this.inspectorToggleBtn.title = this.inspectorOpen ? 'Hide Inspector panel' : 'Show Inspector panel';
    this.inspectorToggleBtn.setAttribute('aria-expanded', String(this.inspectorOpen));
    this.dockInspectorBtn.setAttribute('aria-expanded', String(this.compactMode && this.inspectorOpen));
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
      this.focusModeBtn.setAttribute('aria-pressed', String(this.focusMode));
      this.focusModeBtn.classList.toggle('is-active', this.focusMode);
      this.updateFocusPill(this.lastState);
      this.updatePlaceChip(this.lastState);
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
    if (stepId === 'navigate') {
      this.palette.ensureExpanded();
    } else if (stepId === 'sculpt') {
      this.closeCompactPanels();
    } else if (stepId === 'bear' || stepId === 'pit') {
      if (this.compactMode) {
        this.paletteDrawerOpen = true;
        this.inspectorOpen = false;
        this.applyCompactState();
        this.updateInspectorVisibility();
      } else {
        this.palette.ensureExpanded();
      }
      this.palette.selectCategoryFilter(stepId === 'bear' ? 'wildlife' : 'pits');
    } else if (stepId === 'powers') {
      this.cb.onClearSelection();
      this.paletteDrawerOpen = false;
      this.applyCompactState();
      this.inspectorOpen = true;
      this.updateInspectorVisibility();
      this.inspector.openSection('loadout');
    } else if (stepId === 'playtest' || stepId === 'save') {
      this.closeCompactPanels();
    }
  }

  private resolveTourTarget(stepId: OrientationStepId): HTMLElement | null {
    if (this.editChrome.hidden) return null;
    if (stepId === 'navigate') {
      const paletteVisible = !this.compactMode ? !this.palette.isCollapsed : this.paletteDrawerOpen;
      return paletteVisible && isElementVisible(this.minimap.track) ? this.minimap.track : null;
    }
    if (stepId === 'sculpt') {
      const btn = this.toolDock.querySelector<HTMLElement>('[data-tool="terrain"]');
      return isElementVisible(btn) ? btn : null;
    }
    if (stepId === 'bear') {
      const card = this.palette.grid.querySelector<HTMLElement>('[data-kind="bear"]');
      return isElementVisible(card) ? card : null;
    }
    if (stepId === 'pit') {
      const cards = this.palette.grid.querySelectorAll<HTMLElement>('.ed-object-card');
      for (const card of cards) {
        if (
          card.dataset.kind &&
          ['pond', 'chasm', 'lavaPit', 'quicksand'].includes(card.dataset.kind) &&
          isElementVisible(card)
        ) {
          return card;
        }
      }
      return null;
    }
    if (stepId === 'powers') {
      if (this.compactMode && !this.inspectorOpen) return this.dockInspectorBtn;
      const section = this.inspectorShell.querySelector<HTMLElement>('details[data-tour="powers"]');
      if (section && isElementVisible(section)) return section;
      return this.inspectorToggleBtn;
    }
    if (stepId === 'playtest') {
      const btn = this.topbar.querySelector<HTMLElement>('[data-tour="playtest"]');
      return isElementVisible(btn) ? btn : null;
    }
    const saveBtn = this.topbar.querySelector<HTMLElement>('[data-tour="save"]');
    return isElementVisible(saveBtn) ? saveBtn : null;
  }

  // ── MODALS ───────────────────────────────────────────────────────────────

  private beginModal(compact = false): void {
    this.modalCard.textContent = '';
    this.modalCard.classList.toggle('is-compact', compact);
  }

  closeModal(): void {
    this.activeModal = 'none';
    this.modalCancel = null;
    this.modalOverlay.hidden = true;
    this.modalCard.textContent = '';
    this.modalCard.classList.remove('is-compact');
  }

  private cancelModal(): void {
    const cancel = this.modalCancel;
    this.modalCancel = null;
    if (cancel) cancel();
    else this.closeModal();
  }

  openBlueprintsModal(): void {
    this.activeModal = 'blueprints';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderBlueprintsModalContent(this.createModalHost());
  }

  openImportModal(): void {
    this.activeModal = 'import';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderImportModalContent(this.createModalHost());
  }

  openHelpModal(): void {
    this.activeModal = 'help';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderHelpModalContent(this.createModalHost());
    this.cb.onCue?.('paper');
  }

  openShareModal(doc: CustomLevelDoc): void {
    this.activeModal = 'share';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderShareModalContent(this.createModalHost(), doc, 'share');
  }

  openUnsavedDialog(opts: UnsavedDialogOptions): void {
    this.activeModal = 'unsaved';
    this.modalCancel = opts.onCancel;
    this.modalOverlay.hidden = false;
    renderUnsavedDialogContent(this.createModalHost(), opts);
  }

  openStorageErrorDialog(error: StorageError, opts: StorageErrorDialogOptions = {}): void {
    this.activeModal = 'storage-error';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderStorageErrorDialogContent(this.createModalHost(), error, opts);
  }

  private openResetModal(): void {
    this.activeModal = 'reset';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderResetModalContent(this.createModalHost());
  }

  private openSavePrefabModal(): void {
    this.activeModal = 'prefab-save';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderPrefabFormModal(this.createModalHost(), 'save');
  }

  private openRenamePrefabModal(prefab: PrefabDef): void {
    this.activeModal = 'prefab-rename';
    this.modalCancel = null;
    this.modalOverlay.hidden = false;
    renderPrefabFormModal(this.createModalHost(), 'rename', prefab);
  }

  private openDeleteBlueprintDialog(bp: SavedBlueprint): void {
    this.activeModal = 'delete-confirm';
    this.modalCancel = () => this.openBlueprintsModal();
    this.modalOverlay.hidden = false;
    renderDeleteBlueprintDialog(this.createModalHost(), bp);
  }

  // ── TOAST / VIEWPORT / LIFECYCLE ─────────────────────────────────────────

  showToast(text: string): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    this.toastEl.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
      this.toastEl.hidden = true;
      this.toastTimer = null;
    }, 2500);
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
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.tour.destroy();
    this.palette.destroy();
    this.root.removeEventListener('keydown', this.handleRootKeyDown);
    this.root.removeEventListener('keyup', this.handleRootKeyUp);
    window.removeEventListener('keydown', this.handleGlobalKeyDown, true);
    this.compactMql?.removeEventListener('change', this.handleCompactChange);
    this.inspector.destroy();
    this.root.remove();
  }
}
