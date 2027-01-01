import { CUSTOM_LIMITS, type CustomLevelDoc } from '../../sim/custom-level';
import { getCatalogEntry } from '../catalog';
import { uiIcon } from '../editor-icons';
import { objectArtSvg } from '../object-art';
import { getSelectedItemIds, getSelectedNodeIndices } from '../selection';
import { escapeHtml } from '../utils';
import type { EditorUiState } from './types';

export interface ContextToolbarCallbacks {
  onFocusX: (x: number) => void;
  onRepeatSelectedItem?: (id: string) => void;
  onToggleItemLock?: (id: string, locked: boolean) => void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onSetSelectionLocked?: (locked: boolean) => void;
  onDuplicateSelection?: () => void;
  onDeleteSelection?: () => void;
  onDeleteNode?: (index: number) => void;
  onDeleteNodes?: (indices: number[]) => void;
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
  canShow: () => boolean;
}

export class EditorContextToolbar {
  readonly element: HTMLDivElement;
  private contextAnchor: { x: number; y: number } | null = null;
  private lastContextSig = '';
  private currentFocusX = 0;

  constructor(private readonly cb: ContextToolbarCallbacks) {
    this.element = document.createElement('div');
    this.element.className = 'ed-context-toolbar';
    this.element.hidden = true;
    this.element.setAttribute('role', 'toolbar');
    this.element.setAttribute('aria-label', 'Selected object actions');
  }

  update(state: EditorUiState): void {
    if (state.selection.kind === 'none' || state.tool === 'repeat') {
      this.element.hidden = true;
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
        this.element.hidden = true;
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
        this.currentFocusX = single.x;
        sig += `|${single.kind}|${single.locked ? 1 : 0}`;
        actionsHtml = `
          <button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus</span></button>
          <button type="button" class="ed-ctx-btn" data-act="repeat" title="Repeat this object along a line (R)"${single.locked ? ' disabled' : ''}>${uiIcon('duplicate')}<span>Repeat</span></button>
          <button type="button" class="ed-ctx-btn" data-act="lock" title="${single.locked ? 'Unlock object' : 'Lock object'}">${uiIcon('sliders')}<span>${single.locked ? 'Unlock' : 'Lock'}</span></button>
          <button type="button" class="ed-ctx-btn" data-act="duplicate" title="Duplicate (Ctrl+D)"${single.locked ? ' disabled' : ''}>${uiIcon('duplicate')}<span>Duplicate</span></button>
          <button type="button" class="ed-ctx-btn is-danger" data-act="delete" title="Delete (Del)"${single.locked ? ' disabled' : ''}>${uiIcon('trash')}<span>Delete</span></button>`;
        bind = (toolbar) => {
          toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
            this.cb.onFocusX(this.currentFocusX);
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
        this.currentFocusX = items.reduce((sum, it) => sum + it.x, 0) / items.length;
        actionsHtml = `
          <button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus</span></button>
          <button type="button" class="ed-ctx-btn" data-act="lock" title="Lock selected group"${allLocked ? ' disabled' : ''}>${uiIcon('sliders')}<span>Lock</span></button>
          <button type="button" class="ed-ctx-btn" data-act="unlock" title="Unlock selected group"${anyLocked ? '' : ' disabled'}>${uiIcon('sliders')}<span>Unlock</span></button>
          <button type="button" class="ed-ctx-btn" data-act="duplicate" title="Duplicate group (Ctrl+D)"${allLocked ? ' disabled' : ''}>${uiIcon('duplicate')}<span>Duplicate</span></button>
          <button type="button" class="ed-ctx-btn is-danger" data-act="delete" title="Delete unlocked objects (Del)"${allLocked ? ' disabled' : ''}>${uiIcon('trash')}<span>Delete</span></button>`;
        bind = (toolbar) => {
          toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
            this.cb.onFocusX(this.currentFocusX);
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
        this.element.hidden = true;
        this.lastContextSig = '';
        return;
      }
      const canDelete =
        pts.some((e) => e.idx > 0 && e.idx < state.doc.surface.length - 1) &&
        state.doc.surface.length > CUSTOM_LIMITS.minNodes;
      sig = `node|${nodeIndices.join(',')}|${state.doc.surface.length}`;
      accent = '#2f9e95';
      label = pts.length === 1 ? `Terrain Node #${pts[0].idx + 1}` : `${pts.length} Terrain Nodes`;
      this.currentFocusX = pts.reduce((sum, e) => sum + (e.pt?.x ?? 0), 0) / pts.length;
      actionsHtml = `
        <button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus</span></button>
        <button type="button" class="ed-ctx-btn is-danger" data-act="delete" title="Delete terrain node(s) (Del)"${canDelete ? '' : ' disabled'}>${uiIcon('trash')}<span>Delete</span></button>`;
      bind = (toolbar) => {
        toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
          this.cb.onFocusX(this.currentFocusX);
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
      this.currentFocusX = state.doc.summitX;
      sig = 'summit';
      accent = '#f2b84b';
      label = 'Summit & Sun';
      actionsHtml = `<button type="button" class="ed-ctx-btn" data-act="focus" title="Focus camera (F)">${uiIcon('target')}<span>Focus Summit</span></button>`;
      bind = (toolbar) => {
        toolbar.querySelector<HTMLButtonElement>('[data-act="focus"]')?.addEventListener('click', () => {
          this.cb.onFocusX(this.currentFocusX);
        });
      };
    }

    this.element.hidden = false;
    if (sig !== this.lastContextSig) {
      this.lastContextSig = sig;
      this.element.innerHTML = `
        <span class="ed-ctx-thumb" style="--ed-ctx-accent:${accent}">${artHtml || uiIcon('mountain')}</span>
        <span class="ed-ctx-label">${escapeHtml(label)}</span>
        <span class="ed-ctx-actions">${actionsHtml}</span>`;
      bind(this.element);
    }
    this.position();
  }

  setAnchor(anchor: { x: number; y: number } | null): void {
    this.contextAnchor = anchor;
    this.position();
  }

  private position(): void {
    if (this.element.hidden) return;
    if (!this.cb.canShow()) {
      this.element.style.visibility = 'hidden';
      return;
    }
    const anchor = this.contextAnchor;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!anchor || anchor.x < -40 || anchor.x > vw + 40 || anchor.y < 0 || anchor.y > vh + 40) {
      this.element.style.visibility = 'hidden';
      return;
    }
    const rect = this.element.getBoundingClientRect();
    if (rect.width <= 0) {
      this.element.style.visibility = 'hidden';
      return;
    }
    let left = anchor.x - rect.width / 2;
    let top = anchor.y - rect.height - 18;
    if (top < 58) top = anchor.y + 24;
    left = Math.max(8, Math.min(vw - rect.width - 8, left));
    top = Math.max(58, Math.min(vh - rect.height - 8, top));
    this.element.style.visibility = 'visible';
    this.element.style.left = `${Math.round(left)}px`;
    this.element.style.top = `${Math.round(top)}px`;
  }
}
