import {
  CUSTOM_LIMITS,
  type CustomLevelDoc,
  type ValidationIssue,
} from '../../sim/custom-level';
import { uiIcon } from '../editor-icons';
import { EditorInspector } from '../inspector';
import type { EditorSelection } from '../selection';
import type { EditorUiCallbacks } from './types';

export interface InspectorPanelCallbacks {
  ui: EditorUiCallbacks;
  getCameraX: () => number;
  onToggle: () => void;
}

export class EditorInspectorPanel {
  readonly element: HTMLElement;
  readonly toggleBtn: HTMLButtonElement;
  readonly inspector: EditorInspector;

  constructor(cb: InspectorPanelCallbacks) {
    this.element = document.createElement('aside');
    this.element.className = 'ed-inspector-shell';

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'ed-insp-toggle';
    this.toggleBtn.dataset.tour = 'inspector-toggle';
    this.toggleBtn.innerHTML = uiIcon('chevronRight');
    this.toggleBtn.addEventListener('click', () => cb.onToggle());

    const inspBody = document.createElement('div');
    inspBody.className = 'ed-inspector-body';
    this.inspector = new EditorInspector(inspBody, {
      onMutate: (mutator, commit) => cb.ui.onMutate(mutator, commit),
      onDuplicateItem: (id) => cb.ui.onDuplicateItem(id),
      onDeleteItem: (id) => cb.ui.onDeleteItem(id),
      onDeleteNode: (index) => {
        if (cb.ui.onDeleteNode) {
          cb.ui.onDeleteNode(index);
        } else {
          cb.ui.onMutate((d) => {
            if (index > 0 && index < d.surface.length - 1 && d.surface.length > CUSTOM_LIMITS.minNodes) {
              d.surface.splice(index, 1);
            }
          }, true);
        }
      },
      onFocusX: (x) => cb.ui.onFocusX(x),
      onGenerateTerrain: (opts) => cb.ui.onGenerateTerrain(opts),
      onApplyTerrainStamp: (stamp) => cb.ui.onApplyTerrainStamp(stamp),
      onRandomizeLook: () => cb.ui.onRandomizeLook(),
      getCameraX: () => cb.getCameraX(),
      onDeleteNodes: (indices) => {
        if (cb.ui.onDeleteNodes) cb.ui.onDeleteNodes(indices);
        else {
          cb.ui.onMutate((d) => {
            const sorted = [...new Set(indices)].sort((a, b) => b - a);
            for (const idx of sorted) {
              if (idx > 0 && idx < d.surface.length - 1 && d.surface.length > CUSTOM_LIMITS.minNodes) {
                d.surface.splice(idx, 1);
              }
            }
          }, true);
        }
      },
      onDuplicateSelection: () => cb.ui.onDuplicateSelection?.(),
      onDeleteSelection: () => cb.ui.onDeleteSelection?.(),
      onSetSelectionLocked: (locked) => cb.ui.onSetSelectionLocked?.(locked),
      onToggleItemLock: (id, locked) => cb.ui.onToggleItemLock?.(id, locked),
      onAlignSelection: (mode) => cb.ui.onAlignSelection?.(mode),
      onDistributeSelection: (axis) => cb.ui.onDistributeSelection?.(axis),
      onToggleLinkPick: (padId) => cb.ui.onToggleLinkPick?.(padId),
      getLinkingPadId: () => cb.ui.getLinkingPadId?.() ?? null,
    });

    this.element.append(this.toggleBtn, inspBody);
  }

  render(doc: CustomLevelDoc, selection: EditorSelection, issues: readonly ValidationIssue[]): void {
    this.inspector.render(doc, selection, issues);
  }

  openSection(sectionId: Parameters<EditorInspector['openSection']>[0]): void {
    this.inspector.openSection(sectionId);
  }

  applyVisibility(compactMode: boolean, open: boolean): void {
    if (compactMode) {
      this.element.classList.add('is-compact-drawer');
      this.element.classList.toggle('is-open', open);
      this.element.classList.remove('is-collapsed');
    } else {
      this.element.classList.remove('is-compact-drawer', 'is-open');
      this.element.classList.toggle('is-collapsed', !open);
    }
    this.toggleBtn.innerHTML = uiIcon(open ? 'chevronRight' : 'chevronLeft');
    this.toggleBtn.setAttribute('aria-label', open ? 'Hide Inspector' : 'Show Inspector');
    this.toggleBtn.title = open ? 'Hide Inspector panel' : 'Show Inspector panel';
    this.toggleBtn.setAttribute('aria-expanded', String(open));
  }

  destroy(): void {
    this.inspector.destroy();
  }
}
