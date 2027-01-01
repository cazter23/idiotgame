import { uiIcon } from '../editor-icons';
import type { EditorMode } from '../types';
import type { EditorUiState } from './types';

export class EditorPlayBanner {
  readonly element: HTMLDivElement;
  private readonly badge: HTMLSpanElement;
  private readonly text: HTMLSpanElement;
  private readonly stopBtn: HTMLButtonElement;

  constructor(onStopPlaytest: () => void) {
    this.element = document.createElement('div');
    this.element.className = 'ed-play-banner';
    this.element.hidden = true;
    this.badge = document.createElement('span');
    this.badge.className = 'ed-play-badge';
    this.text = document.createElement('span');
    this.text.className = 'ed-play-text';
    this.stopBtn = document.createElement('button');
    this.stopBtn.type = 'button';
    this.stopBtn.className = 'ed-btn ed-btn-gold';
    this.stopBtn.textContent = '← Back to Edit';
    this.stopBtn.addEventListener('click', onStopPlaytest);
    this.element.append(this.badge, this.text, this.stopBtn);
  }

  update(mode: EditorMode): void {
    const isEditMode = mode === 'edit';
    this.element.hidden = isEditMode;
    if (isEditMode) return;
    this.element.classList.toggle('is-verify', mode === 'verify');
    if (mode === 'verify') {
      this.badge.textContent = 'HR CLEAR CHECK';
      this.text.textContent = 'Reach the Sun from Base Camp without debug!';
      this.stopBtn.textContent = '✕ Back to Edit';
    } else {
      this.badge.textContent = 'PLAYTEST';
      this.text.textContent = 'Ctrl+Enter or click Back to Edit';
      this.stopBtn.textContent = '← Back to Edit';
    }
  }
}

export class EditorFocusPill {
  readonly element: HTMLDivElement;
  private readonly label: HTMLSpanElement;

  constructor(onExitFocus: () => void) {
    this.element = document.createElement('div');
    this.element.className = 'ed-focus-pill';
    this.element.hidden = true;
    const brand = document.createElement('span');
    brand.className = 'ed-focus-pill-brand';
    brand.innerHTML = `${uiIcon('focus')}<span>Focus Mode</span>`;
    this.label = document.createElement('span');
    this.label.className = 'ed-focus-pill-name';
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'ed-btn ed-btn-gold ed-focus-exit';
    exitBtn.innerHTML = `${uiIcon('panels')}<span>Show Panels</span><kbd class="ed-kbd">H</kbd>`;
    exitBtn.addEventListener('click', onExitFocus);
    this.element.append(brand, this.label, exitBtn);
  }

  update(show: boolean, state: EditorUiState): void {
    this.element.hidden = !show;
    if (show) {
      this.label.textContent = `${state.doc.name || 'Untitled Mountain'}${state.dirty ? ' · unsaved' : ''}`;
    }
  }
}

export class EditorToast {
  readonly element: HTMLDivElement;
  private timer: number | null = null;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'ed-toast';
    this.element.setAttribute('role', 'status');
    this.element.setAttribute('aria-live', 'polite');
    this.element.hidden = true;
  }

  show(text: string): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.element.textContent = text;
    this.element.hidden = false;
    this.element.classList.add('is-visible');
    this.timer = window.setTimeout(() => {
      this.element.classList.remove('is-visible');
      this.element.hidden = true;
      this.timer = null;
    }, 2500);
  }

  destroy(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
