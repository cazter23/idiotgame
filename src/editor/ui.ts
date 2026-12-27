import { getCommunityService } from '../community/api';
import { getCommunityIdentity, resolveShareBaseUrl } from '../community/host-bridge';
import {
  buildCourseShareUrl,
  COMMUNITY_LIMITS,
  looksLikeCourseRef,
  type CommunityCourseDetail,
} from '../community/types';
import {
  buildCustomShareUrl,
  decodeCustomLevel,
  encodeCustomLevel,
  extractCustomParam,
} from '../sim/custom-codec';
import {
  cloneCustomLevel,
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomItemKind,
  type CustomLevelDoc,
  type ValidationIssue,
} from '../sim/custom-level';
import { CUSTOM_TEMPLATES, type CustomTemplate } from '../sim/custom-templates';
import {
  CATALOG,
  getCatalogEntry,
  PALETTE_CATEGORIES,
  THEME_OPTIONS,
  type PaletteCategory,
} from './catalog';
import './editor.css';
import type { EditorSelection, EditorTool } from './gizmos';
import { EditorInspector, formatClearTime } from './inspector';
import type { SavedBlueprint } from './storage';

export type EditorMode = 'edit' | 'playtest' | 'verify';

export type TerrainStampKind = 'mesa' | 'switchback' | 'bowl' | 'staircase' | 'cliffDrop';

export interface TerrainGenOptions {
  length: number;
  steepness: number;
  roughness: number;
  peaks: number;
  seed: number;
}

export interface EditorViewportBounds {
  xMin: number;
  xMax: number;
  camX: number;
}

export interface EditorUiCallbacks {
  onToolChange: (tool: EditorTool) => void;
  onPlaceKindChange: (kind: CustomItemKind) => void;
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPlaytest: (fromCamera: boolean) => void;
  onStopPlaytest: () => void;
  onStartVerify: () => void;
  onLoadDoc: (doc: CustomLevelDoc) => void;
  onSaveBlueprint: () => void;
  onSaveAsNewBlueprint: () => void;
  onDeleteBlueprint: (id: string) => void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode?: (index: number) => void;
  onFocusX: (x: number) => void;
  onPanToX: (x: number) => void;
  onZoomReset: () => void;
  onGenerateTerrain: (opts: TerrainGenOptions) => void;
  onApplyTerrainStamp: (stamp: TerrainStampKind) => void;
  onRandomizeLook: () => void;
  onResetLevel: (kind: 'items' | 'blank') => void;
  onExit: () => void;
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
  selection: EditorSelection;
  issues: readonly ValidationIssue[];
  canUndo: boolean;
  canRedo: boolean;
  dirty?: boolean;
  viewportBounds?: EditorViewportBounds | null;
  blueprints: readonly SavedBlueprint[];
  statusToast?: string;
  clearCheckResult?: { passed: boolean; clearTimeMs?: number } | null;
}

const TOOL_SPECS: ReadonlyArray<{ id: EditorTool; label: string; key: string; title: string }> = [
  { id: 'select', label: 'Select', key: 'V', title: 'Select & move items (V) · Ctrl+D duplicate · Del delete' },
  { id: 'terrain', label: 'Sculpt', key: 'T', title: 'Sculpt terrain nodes (T) · Click slope to insert · Del/RMB to remove' },
  { id: 'place', label: 'Place', key: 'P', title: 'Place selected hazard or prop (P)' },
  { id: 'erase', label: 'Erase', key: 'X', title: 'Click items to erase (X)' },
];

const PIT_COLORS: Record<string, string> = {
  pond: '#2b9cd8',
  chasm: '#475569',
  lavaPit: '#e8512c',
  quicksand: '#d49d43',
};

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function getThemeSwatch(theme: string): string {
  return THEME_OPTIONS.find((t) => t.value === theme)?.swatch ?? '#f2b84b';
}

function getThemeLabel(theme: string): string {
  return THEME_OPTIONS.find((t) => t.value === theme)?.label ?? theme;
}

function formatSavedTime(ts: number): string {
  try {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function getShareBaseUrl(): string {
  try {
    return `${window.location.origin}${window.location.pathname}`;
  } catch {
    return 'https://cazter23.github.io/idiotgame/';
  }
}

export class EditorUi {
  private readonly root: HTMLDivElement;
  private readonly editChrome: HTMLDivElement;
  private readonly nameInput: HTMLInputElement;
  private readonly dirtyDot: HTMLSpanElement;
  private readonly certPill: HTMLSpanElement;
  private readonly issuesPill: HTMLButtonElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly shareBtn: HTMLButtonElement;
  private readonly shareErrDot: HTMLSpanElement;

  private readonly inspectorShell: HTMLElement;
  private readonly inspectorToggleBtn: HTMLButtonElement;
  private readonly inspector: EditorInspector;

  private readonly minimapTrack: HTMLDivElement;
  private readonly minimapSvg: SVGSVGElement;
  private readonly minimapViewport: HTMLDivElement;
  private readonly minimapReadout: HTMLSpanElement;
  private minimapScrubbing = false;
  private lastMinimapSig = '';

  private readonly toolBtns = new Map<EditorTool, HTMLButtonElement>();
  private readonly catBtns = new Map<PaletteCategory, HTMLButtonElement>();
  private readonly itemStrip: HTMLDivElement;

  private readonly playBanner: HTMLDivElement;
  private readonly playBannerBadge: HTMLSpanElement;
  private readonly playBannerText: HTMLSpanElement;
  private readonly playBannerStopBtn: HTMLButtonElement;

  private readonly modalOverlay: HTMLDivElement;
  private readonly modalCard: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;

  private activeCategory: PaletteCategory = PALETTE_CATEGORIES[0]?.id ?? 'pits';
  private inspectorCollapsed = false;
  private activeModal: 'none' | 'blueprints' | 'share' | 'reset' = 'none';
  private lastState: EditorUiState | null = null;
  private lastViewport: EditorViewportBounds | null = null;
  private lastBlueprintsRef: readonly SavedBlueprint[] | null = null;
  private lastPlaceKind: CustomItemKind | null = null;
  private lastTool: EditorTool = 'select';
  private lastToastProp: string | undefined;
  private toastTimer: number | null = null;

  private readonly handleRootKeyDown: (e: KeyboardEvent) => void;
  private readonly handleRootKeyUp: (e: KeyboardEvent) => void;
  private readonly handleGlobalKeyDown: (e: KeyboardEvent) => void;

  constructor(
    container: HTMLElement,
    private readonly cb: EditorUiCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'ed-root';

    this.handleRootKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) {
        if (e.key === 'Escape' && e.target instanceof HTMLElement) {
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

    this.handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (this.activeModal === 'none') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (isEditableTarget(e.target) && e.target instanceof HTMLElement) {
          e.target.blur();
        } else {
          this.closeModal();
        }
        return;
      }
      // Block editor/game hotkeys (Tab, Delete, V/T/P/X, arrows) while a modal is open,
      // while still allowing native typing, Tab focus navigation, and copy/paste inside the modal.
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', this.handleGlobalKeyDown, true);

    // Edit chrome wrapper (full-viewport CSS grid; hidden in playtest / verify)
    this.editChrome = document.createElement('div');
    this.editChrome.className = 'ed-chrome';

    // === TOP BAR (grid row 1) ===
    const topbar = document.createElement('header');
    topbar.className = 'ed-topbar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'ed-top-group';

    const brand = document.createElement('span');
    brand.className = 'ed-brand';
    brand.textContent = 'FIELD ARCHITECT';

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

    this.certPill = document.createElement('span');
    this.certPill.className = 'ed-top-cert is-draft';
    this.certPill.textContent = 'DRAFT';

    this.issuesPill = document.createElement('button');
    this.issuesPill.type = 'button';
    this.issuesPill.className = 'ed-top-issues is-ok';
    this.issuesPill.title = 'HR Inspection status — click to jump to first issue';
    this.issuesPill.addEventListener('click', () => this.jumpToFirstIssue());

    leftGroup.append(brand, this.nameInput, this.dirtyDot, this.certPill, this.issuesPill);

    const midGroup = document.createElement('div');
    midGroup.className = 'ed-top-group';

    this.undoBtn = this.makeTopBtn('↶', 'Undo (Ctrl+Z)', () => this.cb.onUndo(), 'ed-btn-icon');
    this.redoBtn = this.makeTopBtn('↷', 'Redo (Ctrl+Shift+Z)', () => this.cb.onRedo(), 'ed-btn-icon');
    const bpBtn = this.makeTopBtn('Blueprints', 'Starter templates, saved blueprints & import', () => {
      this.openBlueprintsModal();
    });
    const saveBtn = this.makeTopBtn('Save', 'Save changes to current blueprint', () => {
      this.cb.onSaveBlueprint();
    });
    const saveAsBtn = this.makeTopBtn('Save As New', 'Save as a separate new blueprint copy', () => {
      this.cb.onSaveAsNewBlueprint();
    }, 'ed-btn-secondary');
    const resetBtn = this.makeTopBtn('↺ Reset', 'Clear items or reset level to a blank slope', () => {
      this.openResetModal();
    }, 'ed-btn-danger');

    midGroup.append(this.undoBtn, this.redoBtn, bpBtn, saveBtn, saveAsBtn, resetBtn);

    const rightGroup = document.createElement('div');
    rightGroup.className = 'ed-top-group';

    const testBtn = this.makeTopBtn('▶ Test', 'Playtest from Base Camp (Tab)', () => {
      this.cb.onPlaytest(false);
    }, 'ed-btn-teal');
    const testHereBtn = this.makeTopBtn('▶ Test Here', 'Playtest from current camera position', () => {
      this.cb.onPlaytest(true);
    });

    this.shareBtn = document.createElement('button');
    this.shareBtn.type = 'button';
    this.shareBtn.className = 'ed-btn ed-btn-gold';
    this.shareBtn.title = 'Certify & get shareable link';
    const shareLabel = document.createElement('span');
    shareLabel.textContent = 'Verify & Publish';
    this.shareErrDot = document.createElement('span');
    this.shareErrDot.className = 'ed-err-badge';
    this.shareErrDot.hidden = true;
    this.shareBtn.append(shareLabel, this.shareErrDot);
    this.shareBtn.addEventListener('click', () => {
      if (this.lastState) {
        this.openShareModal(this.lastState.doc);
      }
    });

    const exitBtn = this.makeTopBtn('✕ Exit', 'Exit Field Architect', () => {
      this.cb.onExit();
    }, 'ed-btn-exit');

    rightGroup.append(testBtn, testHereBtn, this.shareBtn, exitBtn);
    topbar.append(leftGroup, midGroup, rightGroup);

    // === MIDDLE STAGE (grid row 2; keeps inspector clear of topbar & palette) ===
    const stage = document.createElement('div');
    stage.className = 'ed-stage';

    this.inspectorShell = document.createElement('aside');
    this.inspectorShell.className = 'ed-inspector-shell';

    this.inspectorToggleBtn = document.createElement('button');
    this.inspectorToggleBtn.type = 'button';
    this.inspectorToggleBtn.className = 'ed-insp-toggle';
    this.inspectorToggleBtn.title = 'Toggle Inspector panel';
    this.inspectorToggleBtn.textContent = '›';
    this.inspectorToggleBtn.addEventListener('click', () => {
      this.inspectorCollapsed = !this.inspectorCollapsed;
      this.inspectorShell.classList.toggle('is-collapsed', this.inspectorCollapsed);
      this.inspectorToggleBtn.textContent = this.inspectorCollapsed ? '‹' : '›';
    });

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
    });

    this.inspectorShell.append(this.inspectorToggleBtn, inspBody);
    stage.appendChild(this.inspectorShell);

    // === BOTTOM PALETTE BAR (grid row 3) ===
    const palette = document.createElement('div');
    palette.className = 'ed-palette';

    // Elevation Minimap Scrubber
    const minimapRow = document.createElement('div');
    minimapRow.className = 'ed-minimap-row';

    const minimapLabel = document.createElement('span');
    minimapLabel.className = 'ed-minimap-label';
    minimapLabel.textContent = 'Profile';

    this.minimapTrack = document.createElement('div');
    this.minimapTrack.className = 'ed-minimap-track';
    this.minimapTrack.title = 'Click or drag to pan along the mountain profile';

    this.minimapSvg = svgEl('svg', {
      class: 'ed-minimap-svg',
      viewBox: '0 0 1000 32',
      preserveAspectRatio: 'none',
    });

    this.minimapViewport = document.createElement('div');
    this.minimapViewport.className = 'ed-minimap-viewport';
    this.minimapViewport.hidden = true;

    this.minimapTrack.append(this.minimapSvg, this.minimapViewport);

    this.minimapReadout = document.createElement('span');
    this.minimapReadout.className = 'ed-minimap-readout';
    this.minimapReadout.textContent = '0 px';

    this.wireMinimapPointer();
    minimapRow.append(minimapLabel, this.minimapTrack, this.minimapReadout);

    // Tools + Catalog strip
    const paletteMain = document.createElement('div');
    paletteMain.className = 'ed-palette-main';

    const toolsWrap = document.createElement('div');
    toolsWrap.className = 'ed-tools';

    for (const spec of TOOL_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-tool-pill';
      btn.title = spec.title;
      btn.dataset.tool = spec.id;

      const lbl = document.createElement('span');
      lbl.textContent = spec.label;
      const kbd = document.createElement('kbd');
      kbd.className = 'ed-kbd';
      kbd.textContent = spec.key;

      btn.append(lbl, kbd);
      btn.addEventListener('click', () => this.cb.onToolChange(spec.id));
      this.toolBtns.set(spec.id, btn);
      toolsWrap.appendChild(btn);
    }

    const resetViewBtn = document.createElement('button');
    resetViewBtn.type = 'button';
    resetViewBtn.className = 'ed-tool-pill ed-tool-reset';
    resetViewBtn.title = 'Focus selected / Reset camera framing (F · +/- to zoom)';
    resetViewBtn.textContent = 'Reset View';
    resetViewBtn.addEventListener('click', () => this.cb.onZoomReset());
    toolsWrap.appendChild(resetViewBtn);

    const catalogWrap = document.createElement('div');
    catalogWrap.className = 'ed-catalog';

    const catRow = document.createElement('div');
    catRow.className = 'ed-cat-tabs';
    for (const cat of PALETTE_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-cat-tab';
      btn.dataset.cat = cat.id;

      const dot = document.createElement('span');
      dot.className = 'ed-cat-dot';
      dot.style.background = cat.color;

      const text = document.createElement('span');
      text.textContent = cat.label;

      btn.append(dot, text);
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this.syncCategoryTabs();
        this.renderCatalogStrip();
      });
      this.catBtns.set(cat.id, btn);
      catRow.appendChild(btn);
    }

    this.itemStrip = document.createElement('div');
    this.itemStrip.className = 'ed-item-strip';

    catalogWrap.append(catRow, this.itemStrip);
    paletteMain.append(toolsWrap, catalogWrap);
    palette.append(minimapRow, paletteMain);

    this.editChrome.append(topbar, stage, palette);

    // === PLAYTEST / VERIFY BANNER (top-center) ===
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
      if (e.target === this.modalOverlay) {
        this.closeModal();
      }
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

    this.root.append(this.editChrome, this.playBanner, this.modalOverlay, this.toastEl);
    container.appendChild(this.root);

    this.syncCategoryTabs();
    this.renderCatalogStrip();
  }

  update(state: EditorUiState): void {
    this.lastState = state;
    const isEdit = state.mode === 'edit';

    this.editChrome.hidden = !isEdit;
    this.playBanner.hidden = isEdit;
    this.root.dataset.mode = state.mode;

    if (!isEdit) {
      if (this.activeModal !== 'none') {
        this.closeModal();
      }
      if (state.mode === 'verify') {
        this.playBanner.classList.add('is-verify');
        this.playBannerBadge.textContent = 'HR CLEAR CHECK';
        this.playBannerText.textContent = 'Reach the Sun from Base Camp without debug!';
        this.playBannerStopBtn.textContent = '✕ Back to Edit';
      } else {
        this.playBanner.classList.remove('is-verify');
        this.playBannerBadge.textContent = 'PLAYTEST';
        this.playBannerText.textContent = 'Tab or click Back to Edit';
        this.playBannerStopBtn.textContent = '← Back to Edit';
      }
    } else {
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
        this.issuesPill.textContent = warnCount > 0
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
        btn.classList.toggle('is-active', toolId === state.tool);
      }

      // Auto-sync the palette category tab when switching into Place mode or changing placeKind.
      if (
        state.tool === 'place' &&
        (state.placeKind !== this.lastPlaceKind || this.lastTool !== 'place')
      ) {
        const entry = getCatalogEntry(state.placeKind);
        if (entry.category !== this.activeCategory) {
          this.activeCategory = entry.category;
          this.syncCategoryTabs();
          this.renderCatalogStrip();
        }
      }
      this.lastPlaceKind = state.placeKind;
      this.lastTool = state.tool;

      // Sync active item highlight in catalog strip without rebuilding unnecessarily
      const itemCards = this.itemStrip.querySelectorAll<HTMLButtonElement>('.ed-item-card');
      for (const card of itemCards) {
        const active = state.tool === 'place' && card.dataset.kind === state.placeKind;
        card.classList.toggle('is-active', active);
      }

      this.renderMinimapIfChanged(state.doc);
      if (state.viewportBounds !== undefined) {
        this.updateViewport(state.viewportBounds);
      }

      this.inspector.render(state.doc, state.selection, state.issues);

      // Keep blueprints modal refreshed only when the saved blueprints list actually changed
      if (this.activeModal === 'blueprints' && state.blueprints !== this.lastBlueprintsRef) {
        this.lastBlueprintsRef = state.blueprints;
        this.renderBlueprintsModalContent();
      } else {
        this.lastBlueprintsRef = state.blueprints;
      }
    }

    if (state.statusToast && state.statusToast !== this.lastToastProp) {
      this.lastToastProp = state.statusToast;
      this.showToast(state.statusToast);
    } else if (!state.statusToast) {
      this.lastToastProp = undefined;
    }
  }

  /** Lightweight viewport update so panning/zooming never rebuilds the Inspector DOM. */
  updateViewport(bounds: EditorViewportBounds | null): void {
    this.lastViewport = bounds;
    const doc = this.lastState?.doc;
    if (!bounds || !doc || doc.summitX <= 0) {
      this.minimapViewport.hidden = true;
      return;
    }
    const total = Math.max(1, doc.summitX);
    const leftPct = Math.max(0, Math.min(100, (bounds.xMin / total) * 100));
    const rightPct = Math.max(leftPct + 1.5, Math.min(100, (bounds.xMax / total) * 100));
    this.minimapViewport.hidden = false;
    this.minimapViewport.style.left = `${leftPct}%`;
    this.minimapViewport.style.width = `${Math.max(1.5, rightPct - leftPct)}%`;
    if (!this.minimapScrubbing) {
      this.minimapReadout.textContent = `${Math.round(Math.max(0, bounds.camX)).toLocaleString()} px`;
    }
  }

  openShareModal(doc: CustomLevelDoc): void {
    this.activeModal = 'share';
    this.modalOverlay.hidden = false;
    this.renderShareModalContent(doc, 'share');
  }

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

  destroy(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.root.removeEventListener('keydown', this.handleRootKeyDown);
    this.root.removeEventListener('keyup', this.handleRootKeyUp);
    window.removeEventListener('keydown', this.handleGlobalKeyDown, true);
    this.inspector.destroy();
    this.root.remove();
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
    if (this.inspectorCollapsed) {
      this.inspectorCollapsed = false;
      this.inspectorShell.classList.remove('is-collapsed');
      this.inspectorToggleBtn.textContent = '›';
    }
  }

  private wireMinimapPointer(): void {
    const panAtClientX = (clientX: number) => {
      const doc = this.lastState?.doc;
      if (!doc || doc.summitX <= 0) return;
      const rect = this.minimapTrack.getBoundingClientRect();
      if (rect.width <= 0) return;
      const t = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const worldX = Math.round(t * doc.summitX);
      this.minimapReadout.textContent = `${worldX.toLocaleString()} px`;
      this.cb.onPanToX(worldX);
    };

    this.minimapTrack.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.minimapScrubbing = true;
      try {
        this.minimapTrack.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in synthetic events.
      }
      panAtClientX(e.clientX);
    });
    this.minimapTrack.addEventListener('pointermove', (e) => {
      if (!this.minimapScrubbing) return;
      panAtClientX(e.clientX);
    });
    const endScrub = (e: PointerEvent) => {
      if (!this.minimapScrubbing) return;
      this.minimapScrubbing = false;
      try {
        this.minimapTrack.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore.
      }
    };
    this.minimapTrack.addEventListener('pointerup', endScrub);
    this.minimapTrack.addEventListener('pointercancel', endScrub);
  }

  private renderMinimapIfChanged(doc: CustomLevelDoc): void {
    const maybeBiomes = (doc as { biomes?: { alpineX: number; ridgeX: number } }).biomes;
    const alpineX = maybeBiomes?.alpineX ?? Math.round(doc.summitX * 0.35);
    const ridgeX = maybeBiomes?.ridgeX ?? Math.round(doc.summitX * 0.7);
    const surfKey = doc.surface.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';');
    const itemsKey = doc.items
      .map((it) => {
        const w = 'width' in it && typeof it.width === 'number' ? Math.round(it.width) : 0;
        return `${it.kind}:${Math.round(it.x)}:${w}`;
      })
      .join(';');
    const sig = `${doc.summitX}|${alpineX}|${ridgeX}|${surfKey}|${itemsKey}`;
    if (sig === this.lastMinimapSig) return;
    this.lastMinimapSig = sig;

    this.minimapSvg.textContent = '';
    const W = 1000;
    const H = 32;
    const maxX = Math.max(1, doc.summitX);
    const toX = (x: number) => (Math.max(0, Math.min(maxX, x)) / maxX) * W;

    // Sample terrain range for crisp vertical framing
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of doc.surface) {
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
      minY = 2000;
      maxY = 3200;
    }
    const spanY = Math.max(260, maxY - minY);
    const padTop = 5;
    const padBot = 3;
    const toY = (y: number) => padTop + ((y - minY) / spanY) * (H - padTop - padBot);

    // Subtle biome bands
    const ax = toX(alpineX);
    const rx = toX(ridgeX);
    this.minimapSvg.append(
      svgEl('rect', { x: 0, y: 0, width: ax, height: H, fill: 'rgba(130, 198, 122, 0.16)' }),
      svgEl('rect', { x: ax, y: 0, width: Math.max(0, rx - ax), height: H, fill: 'rgba(148, 178, 198, 0.18)' }),
      svgEl('rect', { x: rx, y: 0, width: Math.max(0, W - rx), height: H, fill: 'rgba(218, 228, 240, 0.34)' }),
    );

    // Terrain area fill
    const pts: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * maxX;
      pts.push(`${toX(x).toFixed(1)},${toY(sampleSurfaceY(doc.surface, x)).toFixed(1)}`);
    }
    const areaD = `M0,${H} L${pts.join(' L')} L${W},${H} Z`;
    this.minimapSvg.append(
      svgEl('path', {
        d: areaD,
        fill: '#d9c5a0',
        stroke: '#5c4b36',
        'stroke-width': 1.2,
      }),
    );

    // Biome border markers
    this.minimapSvg.append(
      svgEl('line', {
        x1: ax, y1: 0, x2: ax, y2: H,
        stroke: '#2f9e95', 'stroke-width': 1, 'stroke-dasharray': '2,2',
      }),
      svgEl('line', {
        x1: rx, y1: 0, x2: rx, y2: H,
        stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '2,2',
      }),
    );

    // Pits + color-coded item pips
    for (const item of doc.items) {
      const surfY = toY(sampleSurfaceY(doc.surface, item.x));
      if (item.kind in PIT_COLORS && 'width' in item && typeof item.width === 'number') {
        const x1 = toX(item.x - item.width / 2);
        const x2 = toX(item.x + item.width / 2);
        this.minimapSvg.append(
          svgEl('rect', {
            x: x1.toFixed(1),
            y: Math.max(2, surfY - 1).toFixed(1),
            width: Math.max(3, x2 - x1).toFixed(1),
            height: Math.max(4, H - surfY + 1).toFixed(1),
            fill: PIT_COLORS[item.kind],
          }),
        );
      } else {
        const color = getCatalogEntry(item.kind).color;
        this.minimapSvg.append(
          svgEl('circle', {
            cx: toX(item.x).toFixed(1),
            cy: Math.max(4, Math.min(H - 4, surfY - 2)).toFixed(1),
            r: item.kind === 'checkpoint' ? 3.1 : 2.3,
            fill: color,
            stroke: '#1e2433',
            'stroke-width': 0.6,
          }),
        );
      }
    }

    // START & SUMMIT flags
    this.minimapSvg.append(
      svgEl('line', { x1: 2, y1: 2, x2: 2, y2: H - 1, stroke: '#16a34a', 'stroke-width': 2.5 }),
      svgEl('circle', { cx: W - 5, cy: Math.max(6, toY(sampleSurfaceY(doc.surface, maxX)) - 5), r: 4, fill: '#f2b84b', stroke: '#1e2433', 'stroke-width': 1 }),
    );
  }

  private makeTopBtn(
    text: string,
    title: string,
    onClick: () => void,
    extraClass?: string,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = extraClass ? `ed-btn ${extraClass}` : 'ed-btn';
    btn.textContent = text;
    btn.title = title;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private syncCategoryTabs(): void {
    for (const [id, btn] of this.catBtns) {
      btn.classList.toggle('is-active', id === this.activeCategory);
    }
  }

  private renderCatalogStrip(): void {
    this.itemStrip.textContent = '';
    const entries = CATALOG.filter((e) => e.category === this.activeCategory);
    const activeTool = this.lastState?.tool ?? 'select';
    const activeKind = this.lastState?.placeKind;

    for (const entry of entries) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ed-item-card';
      card.dataset.kind = entry.kind;
      card.title = `${entry.label} — ${entry.blurb}`;
      if (activeTool === 'place' && activeKind === entry.kind) {
        card.classList.add('is-active');
      }

      const top = document.createElement('div');
      top.className = 'ed-item-top';

      const dot = document.createElement('span');
      dot.className = 'ed-item-dot';
      dot.style.background = entry.color;

      const badge = document.createElement('span');
      badge.className = 'ed-item-badge';
      badge.textContent = entry.badge;

      top.append(dot, badge);

      const label = document.createElement('span');
      label.className = 'ed-item-label';
      label.textContent = entry.shortLabel;

      card.append(top, label);
      card.addEventListener('click', () => {
        this.cb.onPlaceKindChange(entry.kind);
        this.cb.onToolChange('place');
      });
      this.itemStrip.appendChild(card);
    }
  }

  private closeModal(): void {
    this.activeModal = 'none';
    this.modalOverlay.hidden = true;
    this.modalCard.textContent = '';
  }

  private openBlueprintsModal(): void {
    this.activeModal = 'blueprints';
    this.modalOverlay.hidden = false;
    this.renderBlueprintsModalContent();
  }

  private openResetModal(): void {
    this.activeModal = 'reset';
    this.modalOverlay.hidden = false;
    this.renderResetModalContent();
  }

  private renderResetModalContent(): void {
    this.modalCard.textContent = '';

    const doc = this.lastState?.doc;
    const itemCount = doc?.items.length ?? 0;

    const head = document.createElement('div');
    head.className = 'ed-modal-head';

    const titleWrap = document.createElement('div');
    const stamp = document.createElement('div');
    stamp.className = 'ed-modal-kicker';
    stamp.textContent = 'HEAVEN HR · DEMOLITION';
    const title = document.createElement('h2');
    title.className = 'ed-modal-title';
    title.textContent = 'Reset Level';
    titleWrap.append(stamp, title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ed-modal-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', () => this.closeModal());

    head.append(titleWrap, closeBtn);
    this.modalCard.appendChild(head);

    const body = document.createElement('div');
    body.className = 'ed-modal-body';

    const desc = document.createElement('p');
    desc.className = 'ed-modal-desc';
    desc.textContent = 'Choose how much to clear from your current mountain. Either option can be undone immediately with Ctrl+Z.';
    body.appendChild(desc);

    const grid = document.createElement('div');
    grid.className = 'ed-reset-grid';

    // Option 1: Clear Items Only
    const itemsCard = document.createElement('div');
    itemsCard.className = 'ed-reset-card';
    const itemsCopy = document.createElement('div');
    itemsCopy.className = 'ed-reset-card-copy';
    const itemsTitle = document.createElement('strong');
    itemsTitle.textContent = 'Clear All Items';
    const itemsDesc = document.createElement('p');
    itemsDesc.textContent =
      itemCount > 0
        ? `Remove all ${itemCount} placed hazard${itemCount === 1 ? '' : 's'}, pit${itemCount === 1 ? '' : 's'}, prop${itemCount === 1 ? '' : 's'}, and trigger${itemCount === 1 ? '' : 's'}. Keeps your terrain, theme, rules, and course details.`
        : 'There are no placed items to clear right now.';
    itemsCopy.append(itemsTitle, itemsDesc);
    const itemsBtn = document.createElement('button');
    itemsBtn.type = 'button';
    itemsBtn.className = 'ed-btn ed-btn-secondary';
    itemsBtn.textContent = itemCount > 0 ? `Clear ${itemCount} Item${itemCount === 1 ? '' : 's'}` : 'No Items';
    itemsBtn.disabled = itemCount === 0;
    itemsBtn.addEventListener('click', () => {
      this.closeModal();
      this.cb.onResetLevel('items');
    });
    itemsCard.append(itemsCopy, itemsBtn);

    // Option 2: Reset to Blank Mountain
    const blankCard = document.createElement('div');
    blankCard.className = 'ed-reset-card is-danger';
    const blankCopy = document.createElement('div');
    blankCopy.className = 'ed-reset-card-copy';
    const blankTitle = document.createElement('strong');
    blankTitle.textContent = 'Reset to Blank Slope';
    const blankDesc = document.createElement('p');
    blankDesc.textContent = 'Wipe all items, terrain sculpting, custom look, biomes, and rules back to a fresh empty mountain while keeping this blueprint slot.';
    blankCopy.append(blankTitle, blankDesc);
    const blankBtn = document.createElement('button');
    blankBtn.type = 'button';
    blankBtn.className = 'ed-btn ed-btn-danger';
    blankBtn.textContent = '↺ Reset Everything';
    blankBtn.addEventListener('click', () => {
      this.closeModal();
      this.cb.onResetLevel('blank');
    });
    blankCard.append(blankCopy, blankBtn);

    grid.append(itemsCard, blankCard);
    body.appendChild(grid);

    const actions = document.createElement('div');
    actions.className = 'ed-reset-actions';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ed-btn ed-btn-secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => this.closeModal());
    actions.appendChild(cancelBtn);
    body.appendChild(actions);

    this.modalCard.appendChild(body);
  }

  private renderBlueprintsModalContent(): void {
    this.modalCard.textContent = '';

    const head = document.createElement('div');
    head.className = 'ed-modal-head';

    const titleWrap = document.createElement('div');
    const stamp = document.createElement('div');
    stamp.className = 'ed-modal-kicker';
    stamp.textContent = 'HEAVEN HR · ARCHIVE';
    const title = document.createElement('h2');
    title.className = 'ed-modal-title';
    title.textContent = 'Blueprints & Starter Templates';
    titleWrap.append(stamp, title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ed-modal-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', () => this.closeModal());

    head.append(titleWrap, closeBtn);
    this.modalCard.appendChild(head);

    const body = document.createElement('div');
    body.className = 'ed-modal-body';

    // Starter Templates
    const tplSec = document.createElement('section');
    tplSec.className = 'ed-modal-sec';
    const tplTitle = document.createElement('h3');
    tplTitle.className = 'ed-modal-sec-title';
    tplTitle.textContent = 'Starter Templates';
    tplSec.appendChild(tplTitle);

    const tplGrid = document.createElement('div');
    tplGrid.className = 'ed-card-grid';
    for (const tpl of CUSTOM_TEMPLATES) {
      tplGrid.appendChild(this.buildTemplateCard(tpl));
    }
    tplSec.appendChild(tplGrid);
    body.appendChild(tplSec);

    // Saved Blueprints
    const savedSec = document.createElement('section');
    savedSec.className = 'ed-modal-sec';
    const savedTitle = document.createElement('h3');
    savedTitle.className = 'ed-modal-sec-title';
    const blueprints = this.lastState?.blueprints ?? [];
    savedTitle.textContent = `Saved Local Blueprints (${blueprints.length})`;
    savedSec.appendChild(savedTitle);

    if (blueprints.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ed-empty-box';
      empty.textContent = 'No saved blueprints yet. Click Save in the top bar to store your mountain locally.';
      savedSec.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'ed-bp-list';
      for (const bp of blueprints) {
        list.appendChild(this.buildSavedBlueprintRow(bp));
      }
      savedSec.appendChild(list);
    }
    body.appendChild(savedSec);

    // Quick Import box
    const impSec = document.createElement('section');
    impSec.className = 'ed-modal-sec';
    const impTitle = document.createElement('h3');
    impTitle.className = 'ed-modal-sec-title';
    impTitle.textContent = 'Import Share Link or Code';
    impSec.appendChild(impTitle);
    impSec.appendChild(this.buildImportBox());
    body.appendChild(impSec);

    this.modalCard.appendChild(body);
  }

  private buildTemplateCard(tpl: CustomTemplate): HTMLElement {
    const card = document.createElement('div');
    card.className = 'ed-tpl-card';

    const top = document.createElement('div');
    top.className = 'ed-tpl-top';
    const dot = document.createElement('span');
    dot.className = 'ed-theme-swatch';
    dot.style.background = getThemeSwatch(tpl.theme);
    const name = document.createElement('strong');
    name.className = 'ed-tpl-name';
    name.textContent = tpl.name;
    top.append(dot, name);

    const sub = document.createElement('p');
    sub.className = 'ed-tpl-sub';
    sub.textContent = tpl.subtitle;

    const foot = document.createElement('div');
    foot.className = 'ed-tpl-foot';
    const themeLbl = document.createElement('span');
    themeLbl.className = 'ed-tpl-theme';
    themeLbl.textContent = getThemeLabel(tpl.theme);

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'ed-mini-btn ed-mini-primary';
    loadBtn.textContent = 'Load';
    loadBtn.addEventListener('click', () => {
      const built = tpl.build();
      this.cb.onLoadDoc(built);
      this.closeModal();
    });

    foot.append(themeLbl, loadBtn);
    card.append(top, sub, foot);
    return card;
  }

  private buildSavedBlueprintRow(bp: SavedBlueprint): HTMLElement {
    const row = document.createElement('div');
    row.className = 'ed-bp-row';

    const dot = document.createElement('span');
    dot.className = 'ed-theme-swatch';
    dot.style.background = getThemeSwatch(bp.theme);

    const info = document.createElement('div');
    info.className = 'ed-bp-info';

    const top = document.createElement('div');
    top.className = 'ed-bp-top';
    const name = document.createElement('strong');
    name.className = 'ed-bp-name';
    name.textContent = bp.name;
    top.appendChild(name);

    if (bp.verified) {
      const badge = document.createElement('span');
      badge.className = 'ed-cert-pill is-certified';
      badge.textContent =
        typeof bp.clearTimeMs === 'number'
          ? `★ HR CERTIFIED · ${formatClearTime(bp.clearTimeMs)}`
          : '★ HR CERTIFIED';
      top.appendChild(badge);
    }

    const meta = document.createElement('div');
    meta.className = 'ed-bp-meta';
    const savedOn = formatSavedTime(bp.updatedAt);
    meta.textContent = `${getThemeLabel(bp.theme)} · ${bp.doc.items.length} items${savedOn ? ` · ${savedOn}` : ''}`;

    info.append(top, meta);

    const actions = document.createElement('div');
    actions.className = 'ed-bp-actions';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'ed-mini-btn ed-mini-primary';
    loadBtn.textContent = 'Load';
    loadBtn.addEventListener('click', () => {
      this.cb.onLoadDoc(cloneCustomLevel(bp.doc));
      this.closeModal();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-mini-btn ed-mini-danger';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      this.cb.onDeleteBlueprint(bp.id);
    });

    actions.append(loadBtn, delBtn);
    row.append(dot, info, actions);
    return row;
  }

  private renderShareModalContent(doc: CustomLevelDoc, tab: 'share' | 'import'): void {
    this.modalCard.textContent = '';

    const head = document.createElement('div');
    head.className = 'ed-modal-head';

    const titleWrap = document.createElement('div');
    const stamp = document.createElement('div');
    stamp.className = 'ed-modal-kicker';
    stamp.textContent = 'HEAVEN HR · DISPATCH & CLEARANCE';
    const title = document.createElement('h2');
    title.className = 'ed-modal-title';
    title.textContent = 'Verify & Publish Course';
    titleWrap.append(stamp, title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ed-modal-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', () => this.closeModal());

    head.append(titleWrap, closeBtn);
    this.modalCard.appendChild(head);

    // Tabs
    const tabBar = document.createElement('div');
    tabBar.className = 'ed-modal-tabs';

    const shareTabBtn = document.createElement('button');
    shareTabBtn.type = 'button';
    shareTabBtn.className = `ed-modal-tab${tab === 'share' ? ' is-active' : ''}`;
    shareTabBtn.textContent = 'Certify & Publish';
    shareTabBtn.addEventListener('click', () => this.renderShareModalContent(doc, 'share'));

    const importTabBtn = document.createElement('button');
    importTabBtn.type = 'button';
    importTabBtn.className = `ed-modal-tab${tab === 'import' ? ' is-active' : ''}`;
    importTabBtn.textContent = 'Import Blueprint';
    importTabBtn.addEventListener('click', () => this.renderShareModalContent(doc, 'import'));

    tabBar.append(shareTabBtn, importTabBtn);
    this.modalCard.appendChild(tabBar);

    const body = document.createElement('div');
    body.className = 'ed-modal-body';

    if (tab === 'import') {
      const impTitle = document.createElement('p');
      impTitle.className = 'ed-modal-desc';
      impTitle.textContent = 'Paste a Community Course ID (#1001), a ?course= link, a ?custom= link, or a KGA2_ code to open and remix it.';
      body.append(impTitle, this.buildImportBox());
      this.modalCard.appendChild(body);
      return;
    }

    // Certification card
    const certBox = document.createElement('div');
    const isCertified = Boolean(doc.verified);
    certBox.className = `ed-cert-box ${isCertified ? 'is-certified' : 'is-draft'}`;

    const issues = this.lastState?.issues ?? [];
    const errorIssues = issues.filter((i) => i.severity === 'error');
    const clearCheckResult = this.lastState?.clearCheckResult;

    if (isCertified) {
      const seal = document.createElement('div');
      seal.className = 'ed-hr-stamp';
      seal.textContent = '★ HR CERTIFIED';

      const info = document.createElement('div');
      info.className = 'ed-cert-copy';
      const headline = document.createElement('strong');
      headline.textContent =
        typeof doc.clearTimeMs === 'number'
          ? `Cleared in ${formatClearTime(doc.clearTimeMs)}!`
          : 'Certified playable from Base Camp!';
      const detail = document.createElement('p');
      detail.textContent = `"${doc.name || 'Untitled Mountain'}" passed Heaven HR Clear Check from Base Camp without debug. Anyone opening your link will see the golden HR CERTIFIED stamp.`;
      info.append(headline, detail);

      const rerunBtn = document.createElement('button');
      rerunBtn.type = 'button';
      rerunBtn.className = 'ed-btn ed-btn-secondary';
      rerunBtn.textContent = 'Re-run Check';
      rerunBtn.disabled = errorIssues.length > 0;
      rerunBtn.addEventListener('click', () => {
        this.closeModal();
        this.cb.onStartVerify();
      });

      certBox.append(seal, info, rerunBtn);
    } else {
      const seal = document.createElement('div');
      seal.className = 'ed-draft-stamp';
      seal.textContent = 'DRAFT · UNCERTIFIED';

      const info = document.createElement('div');
      info.className = 'ed-cert-copy';
      const headline = document.createElement('strong');
      headline.textContent = 'Beat your own mountain once to stamp it HR CERTIFIED';
      const detail = document.createElement('p');
      if (errorIssues.length > 0) {
        detail.textContent = `Fix ${errorIssues.length} validation error${errorIssues.length === 1 ? '' : 's'} in the Inspector before running Clear Check.`;
      } else if (clearCheckResult && !clearCheckResult.passed) {
        detail.textContent = 'Clear Check ended before Gary touched the Sun. Tweak the slope or try again from Base Camp!';
      } else {
        detail.textContent = 'Guide Gary from Base Camp to the Sun with debug disabled. Editing the course afterward resets the stamp.';
      }
      info.append(headline, detail);

      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'ed-btn ed-btn-gold ed-btn-lg';
      startBtn.textContent = '★ Start Clear Check';
      startBtn.disabled = errorIssues.length > 0;
      startBtn.addEventListener('click', () => {
        this.closeModal();
        this.cb.onStartVerify();
      });

      certBox.append(seal, info, startBtn);
    }
    body.appendChild(certBox);

    // Community Board Publish section
    if (this.cb.onPublishCourse) {
      body.appendChild(this.buildPublishSection(doc, isCertified, errorIssues.length));
    }

    // Offline Share URL & Code (always available as fallback / backup)
    const shareSec = document.createElement('details');
    shareSec.className = 'ed-share-sec ed-offline-share';
    const offlineSum = document.createElement('summary');
    offlineSum.className = 'ed-offline-summary';
    offlineSum.textContent = 'Offline Blueprint Link & Raw Code (?custom=...)';
    shareSec.appendChild(offlineSum);

    const shareHead = document.createElement('div');
    shareHead.className = 'ed-insp-row-head';
    const shareLabel = document.createElement('span');
    shareLabel.className = 'ed-modal-sec-title';
    shareLabel.textContent = 'Shareable Blueprint Link';
    const tag = document.createElement('span');
    tag.className = `ed-cert-pill ${isCertified ? 'is-certified' : 'is-draft'}`;
    tag.textContent = isCertified ? 'HR CERTIFIED' : 'DRAFT · UNCERTIFIED';
    shareHead.append(shareLabel, tag);

    const code = encodeCustomLevel(doc);
    const url = buildCustomShareUrl(doc, getShareBaseUrl());

    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.readOnly = true;
    urlInput.className = 'ed-input ed-share-url';
    urlInput.value = url;
    urlInput.addEventListener('focus', () => urlInput.select());

    const btnRow = document.createElement('div');
    btnRow.className = 'ed-share-actions';

    const copyLinkBtn = document.createElement('button');
    copyLinkBtn.type = 'button';
    copyLinkBtn.className = 'ed-btn ed-btn-teal';
    copyLinkBtn.textContent = 'Copy Link';
    copyLinkBtn.addEventListener('click', () => {
      void copyText(url).then((ok) => {
        if (ok) {
          copyLinkBtn.textContent = 'Copied Link!';
          this.showToast('Shareable link copied to clipboard!');
          window.setTimeout(() => {
            copyLinkBtn.textContent = 'Copy Link';
          }, 1600);
        } else {
          this.showToast('Select and copy the URL manually.');
        }
      });
    });

    const copyCodeBtn = document.createElement('button');
    copyCodeBtn.type = 'button';
    copyCodeBtn.className = 'ed-btn ed-btn-secondary';
    copyCodeBtn.textContent = 'Copy Code';
    copyCodeBtn.addEventListener('click', () => {
      void copyText(code).then((ok) => {
        if (ok) {
          copyCodeBtn.textContent = 'Copied Code!';
          this.showToast('Blueprint code copied to clipboard!');
          window.setTimeout(() => {
            copyCodeBtn.textContent = 'Copy Code';
          }, 1600);
        } else {
          this.showToast('Could not copy automatically.');
        }
      });
    });

    const sizeMeta = document.createElement('span');
    sizeMeta.className = 'ed-share-meta';
    sizeMeta.textContent = `${code.length} chars · ${doc.items.length} items`;

    btnRow.append(copyLinkBtn, copyCodeBtn, sizeMeta);
    if (errorIssues.length > 0) {
      const warn = document.createElement('div');
      warn.className = 'ed-share-warn';
      warn.textContent = `Draft link includes ${errorIssues.length} unresolved validation error${errorIssues.length === 1 ? '' : 's'} — fix them in the Inspector before publishing.`;
      shareSec.append(shareHead, warn, urlInput, btnRow);
    } else {
      shareSec.append(shareHead, urlInput, btnRow);
    }
    body.appendChild(shareSec);

    this.modalCard.appendChild(body);
  }

  private buildPublishSection(doc: CustomLevelDoc, isCertified: boolean, errorCount: number): HTMLElement {
    const sec = document.createElement('div');
    sec.className = `ed-publish-sec ${isCertified && errorCount === 0 ? 'is-ready' : 'is-locked'}`;

    const serviceMode = getCommunityService().mode;
    const savedBp = this.lastState?.blueprints.find((b) => b.id === doc.id);
    const identity = getCommunityIdentity();

    const head = document.createElement('div');
    head.className = 'ed-insp-row-head';
    const label = document.createElement('span');
    label.className = 'ed-modal-sec-title';
    label.textContent = 'Publish to Community Board';
    const modePill = document.createElement('span');
    modePill.className = `ed-cert-pill ${serviceMode === 'remote' ? 'is-certified' : 'is-draft'}`;
    modePill.textContent = serviceMode === 'remote' ? 'ONLINE BOARD' : 'LOCAL BOARD';
    head.append(label, modePill);
    sec.appendChild(head);

    if (!isCertified || errorCount > 0) {
      const lockNote = document.createElement('p');
      lockNote.className = 'ed-publish-lock-note';
      lockNote.textContent = errorCount > 0
        ? `Fix ${errorCount} validation error${errorCount === 1 ? '' : 's'} and pass HR Clear Check above to unlock Community Publishing.`
        : savedBp?.publishedShortCode
          ? `Course #${savedBp.publishedShortCode} was edited — re-run HR Clear Check above to publish an updated version.`
          : 'Pass HR Clear Check above to unlock publishing and get a short shareable Course ID (e.g. #1042).';
      sec.appendChild(lockNote);
      return sec;
    }

    const grid = document.createElement('div');
    grid.className = 'ed-publish-grid';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'ed-input';
    titleInput.maxLength = COMMUNITY_LIMITS.maxTitleLength;
    titleInput.value = doc.name || '';
    titleInput.placeholder = 'Course title';

    const authorInput = document.createElement('input');
    authorInput.type = 'text';
    authorInput.className = 'ed-input';
    authorInput.maxLength = COMMUNITY_LIMITS.maxHandleLength;
    authorInput.value = identity.isHostedAccount ? identity.handle : (doc.author?.trim() || identity.handle);
    authorInput.readOnly = identity.isHostedAccount;
    authorInput.placeholder = 'Your creator handle';

    const titleWrap = document.createElement('label');
    titleWrap.className = 'ed-publish-field';
    titleWrap.append('Title', titleInput);

    const authorWrap = document.createElement('label');
    authorWrap.className = 'ed-publish-field';
    authorWrap.append(identity.isHostedAccount ? 'Creator (Site Account)' : 'Creator Handle', authorInput);

    grid.append(titleWrap, authorWrap);

    const descInput = document.createElement('input');
    descInput.type = 'text';
    descInput.className = 'ed-input';
    descInput.maxLength = COMMUNITY_LIMITS.maxDescriptionLength;
    descInput.placeholder = 'Short blurb (optional) — e.g. "Timed Nimbus bounce run!"';
    const descWrap = document.createElement('label');
    descWrap.className = 'ed-publish-field is-full';
    descWrap.append('Description', descInput);
    grid.appendChild(descWrap);

    const remixRow = document.createElement('label');
    remixRow.className = 'ed-publish-check';
    const remixCheck = document.createElement('input');
    remixCheck.type = 'checkbox';
    remixCheck.checked = true;
    remixRow.append(remixCheck, 'Allow other players to Remix in Field Architect');

    const statusEl = document.createElement('div');
    statusEl.className = 'ed-publish-status';
    if (savedBp?.publishedShortCode) {
      statusEl.textContent = `Previously published as #${savedBp.publishedShortCode}. Publishing now updates that listing.`;
    } else {
      statusEl.hidden = true;
    }

    const actions = document.createElement('div');
    actions.className = 'ed-share-actions';

    const publishBtn = document.createElement('button');
    publishBtn.type = 'button';
    publishBtn.className = 'ed-btn ed-btn-gold';
    publishBtn.textContent = savedBp?.publishedShortCode ? `Update #${savedBp.publishedShortCode}` : 'Publish Course';

    const resultRow = document.createElement('div');
    resultRow.className = 'ed-publish-result';
    resultRow.hidden = true;

    const showPublishedLink = (shortCode: string) => {
      resultRow.textContent = '';
      resultRow.hidden = false;
      const badge = document.createElement('span');
      badge.className = 'ed-hr-stamp';
      badge.textContent = `#${shortCode}`;
      const shareUrl = buildCourseShareUrl(shortCode, resolveShareBaseUrl());
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ed-btn ed-btn-teal';
      copyBtn.textContent = 'Copy Course Link';
      copyBtn.addEventListener('click', () => {
        void copyText(shareUrl).then((ok) => {
          copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
          if (ok) this.showToast(`Copied ?course=${shortCode} link!`);
          window.setTimeout(() => { copyBtn.textContent = 'Copy Course Link'; }, 1600);
        });
      });
      resultRow.append(badge, copyBtn);
    };

    if (savedBp?.publishedShortCode) {
      showPublishedLink(savedBp.publishedShortCode);
    }

    publishBtn.addEventListener('click', () => {
      if (!this.cb.onPublishCourse) return;
      publishBtn.disabled = true;
      const prevText = publishBtn.textContent;
      publishBtn.textContent = 'Publishing…';
      statusEl.hidden = true;
      statusEl.classList.remove('is-error');
      void this.cb.onPublishCourse({
        title: titleInput.value.trim(),
        author: authorInput.value.trim(),
        description: descInput.value.trim(),
        allowRemix: remixCheck.checked,
      })
        .then((course) => {
          statusEl.hidden = false;
          statusEl.textContent = serviceMode === 'remote'
            ? `Published live as #${course.shortCode}!`
            : `Published to your Local Board as #${course.shortCode} (ready to go online once connected to Cloudflare Pages).`;
          publishBtn.textContent = `Update #${course.shortCode}`;
          showPublishedLink(course.shortCode);
        })
        .catch((err) => {
          statusEl.hidden = false;
          statusEl.classList.add('is-error');
          statusEl.textContent = err instanceof Error ? err.message : 'Failed to publish course.';
          publishBtn.textContent = prevText;
        })
        .finally(() => {
          publishBtn.disabled = false;
        });
    });

    actions.append(publishBtn);
    sec.append(grid, remixRow, actions, statusEl, resultRow);
    return sec;
  }

  private buildImportBox(): HTMLElement {
    const box = document.createElement('div');
    box.className = 'ed-import-box';

    const textarea = document.createElement('textarea');
    textarea.className = 'ed-textarea';
    textarea.rows = 3;
    textarea.placeholder = 'Paste #1001, ?course=1001, ?custom=... link, or KGA1_/KGA2_ blueprint code';

    const errEl = document.createElement('div');
    errEl.className = 'ed-import-error';
    errEl.hidden = true;

    const actions = document.createElement('div');
    actions.className = 'ed-import-actions';

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'ed-btn ed-btn-teal';
    importBtn.textContent = 'Load Blueprint';
    importBtn.addEventListener('click', () => {
      const raw = textarea.value.trim();
      if (!raw) {
        errEl.textContent = 'Paste a Course ID, share link, or code first.';
        errEl.hidden = false;
        return;
      }
      if (this.cb.onImportCourseById && looksLikeCourseRef(raw)) {
        errEl.hidden = true;
        importBtn.disabled = true;
        importBtn.textContent = 'Loading…';
        void this.cb.onImportCourseById(raw)
          .then(() => {
            this.closeModal();
          })
          .catch((err) => {
            errEl.textContent = err instanceof Error ? err.message : 'Could not load community course.';
            errEl.hidden = false;
          })
          .finally(() => {
            importBtn.disabled = false;
            importBtn.textContent = 'Load Blueprint';
          });
        return;
      }
      const extracted = extractCustomParam(raw);
      const res = decodeCustomLevel(extracted);
      if (!res.ok) {
        errEl.textContent = res.error || 'Could not decode blueprint.';
        errEl.hidden = false;
        return;
      }
      errEl.hidden = true;
      this.cb.onLoadDoc(res.doc);
      this.closeModal();
    });

    actions.appendChild(importBtn);
    box.append(textarea, errEl, actions);
    return box;
  }
}
