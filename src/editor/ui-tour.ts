import {
  ORIENTATION_STEPS,
  orientationStepAcceptSignal,
  writeOrientationStatus,
  type OrientationSignal,
  type OrientationStepId,
} from './orientation';
import { isElementVisible } from './utils';

export interface TourHost {
  isEditVisible: () => boolean;
  isCompact: () => boolean;
  preparePanelsForStep: (stepId: OrientationStepId) => void;
  resolveTarget: (stepId: OrientationStepId) => HTMLElement | null;
  exitFocusMode: () => void;
  showToast: (text: string) => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
}

export class EditorTourOverlay {
  readonly element: HTMLDivElement;
  private readonly spotlight: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private readonly memo: HTMLDivElement;
  private readonly title: HTMLHeadingElement;
  private readonly instruction: HTMLParagraphElement;
  private readonly tip: HTMLParagraphElement;
  private readonly pips: HTMLDivElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly finishBtn: HTMLButtonElement;

  private active = false;
  private finished = false;
  private stepIndex = 0;
  private raf: number | null = null;
  private scrollPending = false;

  constructor(private readonly host: TourHost) {
    this.element = document.createElement('div');
    this.element.className = 'ed-tour-layer';
    this.element.hidden = true;

    this.spotlight = document.createElement('div');
    this.spotlight.className = 'ed-tour-spotlight';
    this.spotlight.hidden = true;

    this.card = document.createElement('div');
    this.card.className = 'ed-tour-card';
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-label', 'Field Architect Orientation');
    this.card.setAttribute('aria-live', 'polite');

    this.memo = document.createElement('div');
    this.memo.className = 'ed-tour-memo';
    this.title = document.createElement('h2');
    this.title.className = 'ed-tour-title';
    this.instruction = document.createElement('p');
    this.instruction.className = 'ed-tour-instruction';
    this.tip = document.createElement('p');
    this.tip.className = 'ed-tour-tip';
    this.pips = document.createElement('div');
    this.pips.className = 'ed-tour-pips';
    this.pips.setAttribute('aria-hidden', 'true');

    const actions = document.createElement('div');
    actions.className = 'ed-tour-actions';
    this.skipBtn = document.createElement('button');
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'ed-btn ed-btn-secondary ed-btn-sm';
    this.skipBtn.textContent = 'Skip Orientation';
    this.skipBtn.addEventListener('click', () => this.skip());

    this.finishBtn = document.createElement('button');
    this.finishBtn.type = 'button';
    this.finishBtn.className = 'ed-btn ed-btn-gold';
    this.finishBtn.textContent = 'Finish Orientation';
    this.finishBtn.hidden = true;
    this.finishBtn.addEventListener('click', () => this.finish());
    actions.append(this.skipBtn, this.finishBtn);

    this.card.append(this.memo, this.title, this.instruction, this.tip, this.pips, actions);
    this.element.append(this.spotlight, this.card);
  }

  get isActive(): boolean {
    return this.active;
  }

  start(): void {
    this.host.exitFocusMode();
    this.active = true;
    this.finished = false;
    this.stepIndex = 0;
    this.updateCard();
    this.prepareStep(ORIENTATION_STEPS[0]?.id ?? 'navigate');
    this.updateVisibility();
    this.host.onCue?.('paper');
  }

  notify(signal: OrientationSignal): void {
    if (!this.active || this.finished) return;
    const step = ORIENTATION_STEPS[this.stepIndex];
    if (!step || !orientationStepAcceptSignal(step, signal)) return;
    this.host.onCue?.('chime');
    if (this.stepIndex >= ORIENTATION_STEPS.length - 1) {
      this.finished = true;
      writeOrientationStatus('done');
      this.updateCard();
      return;
    }
    this.stepIndex += 1;
    this.updateCard();
    this.prepareStep(ORIENTATION_STEPS[this.stepIndex].id);
    this.updateVisibility();
  }

  updateVisibility(): void {
    const visible = this.active && this.host.isEditVisible();
    this.element.hidden = !visible;
    if (visible) {
      this.scheduleHighlight();
    } else {
      this.spotlight.hidden = true;
    }
  }

  scheduleHighlight(): void {
    if (!this.active && !this.finished) return;
    if (this.raf !== null) return;
    this.raf = window.requestAnimationFrame(() => {
      this.raf = null;
      this.updateHighlight();
    });
  }

  destroy(): void {
    if (this.raf !== null) {
      window.cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  }

  private prepareStep(stepId: OrientationStepId): void {
    this.host.preparePanelsForStep(stepId);
    this.scrollPending = true;
    this.scheduleHighlight();
  }

  private updateCard(): void {
    if (!this.active) return;
    this.card.classList.remove('is-advancing', 'is-complete');
    // Trigger a short step animation when content changes.
    void this.card.offsetWidth;
    this.card.classList.add('is-advancing');

    this.pips.textContent = '';
    if (this.finished) {
      this.card.classList.add('is-complete');
      this.memo.textContent = 'HEAVEN HR · ORIENTATION COMPLETE';
      this.title.textContent = 'Orientation Complete!';
      this.instruction.textContent =
        'You have navigated, sculpted, placed hazards, tuned powers, playtested, and filed your mountain. Gary is already heading toward something dangerous.';
      this.tip.textContent = 'Replay this tour anytime from Help (?) or the Field Architect welcome screen.';
      this.skipBtn.hidden = true;
      this.finishBtn.hidden = false;
      for (let i = 0; i < ORIENTATION_STEPS.length; i++) {
        const pip = document.createElement('span');
        pip.className = 'ed-tour-pip is-done';
        this.pips.appendChild(pip);
      }
    } else {
      const step = ORIENTATION_STEPS[this.stepIndex];
      if (!step) return;
      this.memo.textContent = step.memo;
      this.title.textContent = step.title;
      this.instruction.textContent = step.instruction;
      this.tip.textContent = step.tip;
      this.skipBtn.hidden = false;
      this.finishBtn.hidden = true;
      for (let i = 0; i < ORIENTATION_STEPS.length; i++) {
        const pip = document.createElement('span');
        pip.className = `ed-tour-pip${i < this.stepIndex ? ' is-done' : i === this.stepIndex ? ' is-active' : ''}`;
        this.pips.appendChild(pip);
      }
    }
    this.scheduleHighlight();
  }

  updateHighlight(): void {
    if (!this.active || !this.host.isEditVisible() || this.element.hidden) return;
    const stepId: OrientationStepId = this.finished
      ? 'save'
      : ORIENTATION_STEPS[this.stepIndex]?.id ?? 'navigate';
    let target = this.finished ? null : this.host.resolveTarget(stepId);
    if (target && !isElementVisible(target)) target = null;
    if (target && this.scrollPending) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.scrollPending = false;
      target = this.finished ? null : this.host.resolveTarget(stepId);
      if (target && !isElementVisible(target)) target = null;
    } else if (!target) {
      this.scrollPending = false;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    let rect: DOMRect | null = null;
    if (target) {
      const candidate = target.getBoundingClientRect();
      if (candidate.width > 1 && candidate.height > 1) {
        rect = candidate;
      }
    }

    if (rect) {
      const pad = 6;
      const left = Math.max(4, rect.left - pad);
      const top = Math.max(4, rect.top - pad);
      const width = Math.min(vw - 8, rect.width + pad * 2);
      const height = Math.min(vh - 8, rect.height + pad * 2);
      this.spotlight.hidden = false;
      this.spotlight.style.left = `${Math.round(left)}px`;
      this.spotlight.style.top = `${Math.round(top)}px`;
      this.spotlight.style.width = `${Math.round(width)}px`;
      this.spotlight.style.height = `${Math.round(height)}px`;
    } else {
      this.spotlight.hidden = true;
    }

    const cardW = this.card.offsetWidth || Math.min(340, vw - 24);
    const cardH = this.card.offsetHeight || 210;
    let cardLeft: number;
    let cardTop: number;
    if (rect) {
      const centerX = rect.left + rect.width / 2;
      if (rect.top > vh * 0.52) {
        cardLeft = centerX - cardW / 2;
        cardTop = rect.top - cardH - 16;
      } else if (rect.left > cardW + 28 && rect.right > vw * 0.55) {
        cardLeft = rect.left - cardW - 16;
        cardTop = rect.top;
      } else {
        cardLeft = centerX - cardW / 2;
        cardTop = rect.bottom + 16;
        if (cardTop + cardH > vh - margin) {
          cardTop = rect.top - cardH - 16;
        }
      }
    } else {
      cardLeft = (vw - cardW) / 2;
      cardTop = vh - cardH - (this.host.isCompact() ? 76 : 28);
    }
    cardLeft = Math.max(margin, Math.min(vw - cardW - margin, cardLeft));
    cardTop = Math.max(margin, Math.min(vh - cardH - margin, cardTop));
    this.card.style.left = `${Math.round(cardLeft)}px`;
    this.card.style.top = `${Math.round(cardTop)}px`;
  }

  private skip(): void {
    writeOrientationStatus('skipped');
    this.active = false;
    this.finished = false;
    this.element.hidden = true;
    this.spotlight.hidden = true;
    this.host.onCue?.('paper');
    this.host.showToast('Orientation skipped — replay it anytime from Help (?)');
  }

  private finish(): void {
    writeOrientationStatus('done');
    this.active = false;
    this.finished = false;
    this.element.hidden = true;
    this.spotlight.hidden = true;
    this.host.onCue?.('stamp');
    this.host.showToast('Orientation complete — you’re cleared to build!');
  }
}
