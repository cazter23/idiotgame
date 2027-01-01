import { getCatalogEntry, getPropKindOption } from '../catalog';
import { uiIcon, type EditorIconName } from '../editor-icons';
import { objectArtSvg } from '../object-art';
import type { EditorTool } from '../types';
import type { EditorUiState } from './types';

export interface PaletteDockCallbacks {
  onToolChange: (tool: EditorTool) => void;
  onZoomReset: () => void;
  onTogglePaletteDrawer: () => void;
  onToggleInspector: () => void;
  onClearRepeatTemplate?: () => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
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

export class EditorPaletteDock {
  readonly toolDock: HTMLDivElement;
  readonly dockObjectsBtn: HTMLButtonElement;
  readonly dockInspectorBtn: HTMLButtonElement;
  readonly placeChip: HTMLDivElement;

  private readonly toolBtns = new Map<EditorTool, HTMLButtonElement>();
  private readonly placeChipArt: HTMLSpanElement;
  private readonly placeChipLabel: HTMLSpanElement;
  private readonly placeChipHint: HTMLSpanElement;
  private readonly placeChipResetBtn: HTMLButtonElement;
  private placeChipKey = '';

  constructor(cb: PaletteDockCallbacks) {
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
        cb.onCue?.('paper');
        cb.onToolChange(spec.id);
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
      cb.onCue?.('paper');
      cb.onZoomReset();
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
      cb.onCue?.('paper');
      cb.onTogglePaletteDrawer();
    });
    this.toolDock.appendChild(this.dockObjectsBtn);

    this.dockInspectorBtn = document.createElement('button');
    this.dockInspectorBtn.type = 'button';
    this.dockInspectorBtn.className = 'ed-dock-btn ed-dock-compact-only ed-dock-label-btn';
    this.dockInspectorBtn.innerHTML = `${uiIcon('sliders')}<span class="ed-dock-label">Inspector</span>`;
    this.dockInspectorBtn.title = 'Toggle Inspector';
    this.dockInspectorBtn.setAttribute('aria-expanded', 'false');
    this.dockInspectorBtn.addEventListener('click', () => {
      cb.onCue?.('paper');
      cb.onToggleInspector();
    });
    this.toolDock.appendChild(this.dockInspectorBtn);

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
      cb.onCue?.('paper');
      cb.onClearRepeatTemplate?.();
    });
    const cancelPlaceBtn = document.createElement('button');
    cancelPlaceBtn.type = 'button';
    cancelPlaceBtn.className = 'ed-place-chip-cancel';
    cancelPlaceBtn.innerHTML = `${uiIcon('close')}<span>Cancel</span>`;
    cancelPlaceBtn.title = 'Cancel placement (Esc)';
    cancelPlaceBtn.addEventListener('click', () => {
      cb.onCue?.('paper');
      cb.onToolChange('select');
    });
    this.placeChip.append(this.placeChipArt, placeCopy, this.placeChipResetBtn, cancelPlaceBtn);
  }

  syncTools(activeTool: EditorTool): void {
    for (const [toolId, btn] of this.toolBtns) {
      const active = toolId === activeTool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  updatePlaceChip(state: EditorUiState): void {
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
}
