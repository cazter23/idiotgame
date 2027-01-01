import { CUSTOM_LIMITS, type CustomLevelDoc } from '../../sim/custom-level';
import { uiIcon, type EditorIconName } from '../editor-icons';
import { formatClearTime } from '../inspector';
import { escapeHtml } from '../utils';
import type { EditorUiState } from './types';

export interface TopbarCallbacks {
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenBlueprints: () => void;
  onSaveBlueprint: () => void;
  onSaveAsNewBlueprint: () => void;
  onOpenReset: () => void;
  onPlaytest: (fromCamera: boolean) => void;
  onOpenShare: () => void;
  onOpenHelp: () => void;
  onToggleFocus: () => void;
  onExit: () => void;
  onJumpToFirstIssue: () => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
}

export class EditorTopbar {
  readonly element: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly dirtyDot: HTMLSpanElement;
  private readonly certPill: HTMLSpanElement;
  private readonly issuesPill: HTMLButtonElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly shareBtn: HTMLButtonElement;
  private readonly shareErrDot: HTMLSpanElement;
  private readonly focusModeBtn: HTMLButtonElement;

  constructor(cb: TopbarCallbacks) {
    this.element = document.createElement('header');
    this.element.className = 'ed-topbar';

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
      cb.onMutate((d) => {
        d.name = val;
      }, false);
    });
    this.nameInput.addEventListener('change', () => {
      const val = this.nameInput.value.trim() || 'Untitled Mountain';
      cb.onMutate((d) => {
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
    this.issuesPill.addEventListener('click', () => cb.onJumpToFirstIssue());

    leftGroup.append(brand, nameWrap, this.certPill, this.issuesPill);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'ed-topbar-actions';

    const historyGroup = document.createElement('div');
    historyGroup.className = 'ed-top-group ed-cluster-history';
    this.undoBtn = makeTopBtn('Undo', 'Undo (Ctrl+Z)', () => cb.onUndo(), {
      icon: 'undo',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Undo',
    });
    this.redoBtn = makeTopBtn('Redo', 'Redo (Ctrl+Shift+Z)', () => cb.onRedo(), {
      icon: 'redo',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Redo',
    });
    historyGroup.append(this.undoBtn, this.redoBtn);

    const fileGroup = document.createElement('div');
    fileGroup.className = 'ed-top-group ed-cluster-file';
    const bpBtn = makeTopBtn(
      'Blueprints',
      'Starter templates, saved blueprints & import',
      () => {
        cb.onCue?.('paper');
        cb.onOpenBlueprints();
      },
      { icon: 'archive' },
    );
    const saveBtn = makeTopBtn(
      'Save',
      'Save changes to current blueprint (Ctrl+S)',
      () => cb.onSaveBlueprint(),
      { icon: 'save', extraClass: 'ed-btn-save', dataset: { tour: 'save' } },
    );
    const saveAsBtn = makeTopBtn(
      'Save As New',
      'Save as a separate new blueprint copy',
      () => cb.onSaveAsNewBlueprint(),
      { icon: 'saveAs', extraClass: 'ed-btn-secondary' },
    );
    const resetBtn = makeTopBtn(
      'Reset',
      'Clear items or reset level to a blank slope',
      () => cb.onOpenReset(),
      { icon: 'reset', extraClass: 'ed-btn-danger' },
    );
    fileGroup.append(bpBtn, saveBtn, saveAsBtn, resetBtn);

    const playGroup = document.createElement('div');
    playGroup.className = 'ed-top-group ed-cluster-play';
    const testBtn = makeTopBtn(
      'Test',
      'Playtest from Base Camp (Ctrl+Enter)',
      () => cb.onPlaytest(false),
      { icon: 'play', extraClass: 'ed-btn-teal', dataset: { tour: 'playtest' } },
    );
    const testHereBtn = makeTopBtn(
      'Test Here',
      'Playtest from current camera position (Ctrl+Shift+Enter)',
      () => cb.onPlaytest(true),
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
    this.shareBtn.addEventListener('click', () => cb.onOpenShare());
    playGroup.append(testBtn, testHereBtn, this.shareBtn);

    const utilGroup = document.createElement('div');
    utilGroup.className = 'ed-top-group ed-cluster-util';
    const helpBtn = makeTopBtn('Help', 'Help & keyboard shortcuts (?)', () => cb.onOpenHelp(), {
      icon: 'help',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Help & keyboard shortcuts',
    });
    this.focusModeBtn = makeTopBtn('Focus', 'Focus mode — hide panels (H)', () => cb.onToggleFocus(), {
      icon: 'focus',
      extraClass: 'ed-btn-icon',
      iconOnly: true,
      ariaLabel: 'Toggle focus mode',
    });
    this.focusModeBtn.setAttribute('aria-pressed', 'false');
    const exitBtn = makeTopBtn('Exit', 'Exit Field Architect', () => cb.onExit(), {
      icon: 'exit',
      extraClass: 'ed-btn-exit',
    });
    utilGroup.append(helpBtn, this.focusModeBtn, exitBtn);

    actionsWrap.append(historyGroup, fileGroup, playGroup, utilGroup);
    this.element.append(leftGroup, actionsWrap);
  }

  update(state: EditorUiState): void {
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
  }

  setFocusPressed(focusMode: boolean): void {
    this.focusModeBtn.setAttribute('aria-pressed', String(focusMode));
    this.focusModeBtn.classList.toggle('is-active', focusMode);
  }
}

function makeTopBtn(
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
