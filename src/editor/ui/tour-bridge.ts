import type { OrientationStepId } from '../orientation';
import { isElementVisible } from '../utils';

export interface TourTargetDeps {
  editChrome: HTMLElement;
  isCompact: () => boolean;
  isPaletteCollapsed: () => boolean;
  isPaletteDrawerOpen: () => boolean;
  isInspectorOpen: () => boolean;
  minimapTrack: HTMLElement;
  toolDock: HTMLElement;
  paletteGrid: HTMLElement;
  dockInspectorBtn: HTMLElement;
  inspectorShell: HTMLElement;
  inspectorToggleBtn: HTMLElement;
  topbarEl: HTMLElement;
}

export function resolveTourTarget(deps: TourTargetDeps, stepId: OrientationStepId): HTMLElement | null {
  if (deps.editChrome.hidden) return null;
  if (stepId === 'navigate') {
    const paletteVisible = !deps.isCompact() ? !deps.isPaletteCollapsed() : deps.isPaletteDrawerOpen();
    return paletteVisible && isElementVisible(deps.minimapTrack) ? deps.minimapTrack : null;
  }
  if (stepId === 'sculpt') {
    const btn = deps.toolDock.querySelector<HTMLElement>('[data-tool="terrain"]');
    return isElementVisible(btn) ? btn : null;
  }
  if (stepId === 'bear') {
    const card = deps.paletteGrid.querySelector<HTMLElement>('[data-kind="bear"]');
    return isElementVisible(card) ? card : null;
  }
  if (stepId === 'pit') {
    const cards = deps.paletteGrid.querySelectorAll<HTMLElement>('.ed-object-card');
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
    if (deps.isCompact() && !deps.isInspectorOpen()) return deps.dockInspectorBtn;
    const section = deps.inspectorShell.querySelector<HTMLElement>('details[data-tour="powers"]');
    if (section && isElementVisible(section)) return section;
    return deps.inspectorToggleBtn;
  }
  if (stepId === 'playtest') {
    const btn = deps.topbarEl.querySelector<HTMLElement>('[data-tour="playtest"]');
    return isElementVisible(btn) ? btn : null;
  }
  const saveBtn = deps.topbarEl.querySelector<HTMLElement>('[data-tour="save"]');
  return isElementVisible(saveBtn) ? saveBtn : null;
}

export interface TourPanelPrepDeps {
  isCompact: () => boolean;
  ensurePaletteExpanded: () => void;
  closeCompactPanels: () => void;
  openPaletteDrawerOnly: () => void;
  openInspectorOnly: () => void;
  selectCategoryFilter: (cat: 'wildlife' | 'pits') => void;
  clearSelection: () => void;
  openInspectorLoadout: () => void;
}

export function preparePanelsForStep(deps: TourPanelPrepDeps, stepId: OrientationStepId): void {
  if (stepId === 'navigate') {
    deps.ensurePaletteExpanded();
  } else if (stepId === 'sculpt') {
    deps.closeCompactPanels();
  } else if (stepId === 'bear' || stepId === 'pit') {
    if (deps.isCompact()) {
      deps.openPaletteDrawerOnly();
    } else {
      deps.ensurePaletteExpanded();
    }
    deps.selectCategoryFilter(stepId === 'bear' ? 'wildlife' : 'pits');
  } else if (stepId === 'powers') {
    deps.clearSelection();
    deps.openInspectorOnly();
    deps.openInspectorLoadout();
  } else if (stepId === 'playtest' || stepId === 'save') {
    deps.closeCompactPanels();
  }
}
