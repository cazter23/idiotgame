import { ALL_SPOT_POWERS, type PowerKind, type SpotPowerKind } from '../sim/powers';
import { trapTabKey } from './menu-nav';
import { POWER_META_BY_KIND } from './power-meta';
import './requisition.css';

const POWER_BLURB: Record<SpotPowerKind, string> = {
  earth: 'Raise stone pillar',
  boulder: 'Drop sky rock',
  nimbus: 'Bouncy cloud pad',
  tether: 'Swing or yank',
  chrono: 'Freeze time dome',
};

export interface RequisitionCallbacks {
  onApply(loadout: readonly PowerKind[]): void;
  onClose(): void;
  onAudio?(cue: 'click' | 'stamp'): void;
}

/**
 * Mid-climb Heaven HR Requisition Desk modal for Mt. Audacity.
 * Opt-in only: pauses the climb cleanly while open, lets the player pick 2 unlocked Spot powers
 * alongside Gust, and emits `onApply` on confirmation.
 */
export class RequisitionModal {
  readonly el: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly subEl: HTMLParagraphElement;
  private readonly gridEl: HTMLDivElement;
  private readonly applyBtn: HTMLButtonElement;
  private readonly cancelBtn: HTMLButtonElement;

  private _open = false;
  private pool: ReadonlySet<PowerKind> = new Set();
  private selected: SpotPowerKind[] = ['nimbus', 'tether'];
  private buttons = new Map<SpotPowerKind, HTMLButtonElement>();

  constructor(
    parent: HTMLElement,
    private readonly cb: RequisitionCallbacks,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'requisition-overlay';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-label', 'Heaven HR Requisition Desk');

    const card = document.createElement('div');
    card.className = 'requisition-card';

    const stamp = document.createElement('div');
    stamp.className = 'requisition-stamp';
    stamp.textContent = 'HEAVEN HR · FIELD REQUISITION';

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'requisition-title';
    this.titleEl.textContent = 'Requisition Desk';

    this.subEl = document.createElement('p');
    this.subEl.className = 'requisition-sub';
    this.subEl.textContent = 'Gust stays in Drag Slot. Pick 2 Spot powers for the next act.';

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'requisition-grid';

    for (const kind of ALL_SPOT_POWERS) {
      const meta = POWER_META_BY_KIND[kind];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'req-power-btn';
      btn.dataset.power = kind;
      btn.innerHTML = `<span class="req-icon">${meta.icon()}</span><span class="req-name">${meta.label}</span><span class="req-cost">${meta.costLabel()} Faith</span><span class="req-blurb">${POWER_BLURB[kind]}</span>`;
      btn.addEventListener('click', () => this.toggle(kind));
      this.buttons.set(kind, btn);
      this.gridEl.appendChild(btn);
    }

    const actions = document.createElement('div');
    actions.className = 'requisition-actions';

    this.cancelBtn = document.createElement('button');
    this.cancelBtn.type = 'button';
    this.cancelBtn.className = 'req-btn-secondary';
    this.cancelBtn.textContent = 'Keep Current (Esc)';
    this.cancelBtn.addEventListener('click', () => this.close());

    this.applyBtn = document.createElement('button');
    this.applyBtn.type = 'button';
    this.applyBtn.className = 'req-btn-primary';
    this.applyBtn.textContent = 'Confirm Loadout';
    this.applyBtn.addEventListener('click', () => this.confirm());

    actions.append(this.cancelBtn, this.applyBtn);
    card.append(stamp, this.titleEl, this.subEl, this.gridEl, actions);
    this.el.appendChild(card);

    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.close();
    });

    window.addEventListener('keydown', this.onKeyDown);
    parent.appendChild(this.el);
  }

  get open(): boolean {
    return this._open;
  }

  show(label: string, currentLoadout: readonly PowerKind[], pool: readonly PowerKind[]): void {
    this.pool = new Set(pool);
    this.titleEl.textContent = label;
    this.selected = currentLoadout.filter((k): k is SpotPowerKind => k !== 'gust').slice(0, 2);
    this.sync();
    this._open = true;
    this.el.hidden = false;
    this.applyBtn.focus();
  }

  close(): void {
    if (!this._open) return;
    this._open = false;
    this.el.hidden = true;
    this.cb.onClose();
  }

  private toggle(kind: SpotPowerKind): void {
    if (!this.pool.has(kind)) return;
    const idx = this.selected.indexOf(kind);
    if (idx >= 0) {
      if (this.selected.length > 1) this.selected.splice(idx, 1);
    } else if (this.selected.length < 2) {
      this.selected.push(kind);
    } else {
      // Replace the oldest pick for effortless 1-click swapping
      this.selected = [this.selected[1], kind];
    }
    this.cb.onAudio?.('click');
    this.sync();
  }

  private confirm(): void {
    if (this.selected.length !== 2) return;
    const next: readonly PowerKind[] = ['gust', this.selected[0], this.selected[1]];
    this.cb.onAudio?.('stamp');
    this._open = false;
    this.el.hidden = true;
    this.cb.onApply(next);
  }

  private sync(): void {
    for (const kind of ALL_SPOT_POWERS) {
      const btn = this.buttons.get(kind)!;
      const unlocked = this.pool.has(kind);
      const picked = this.selected.includes(kind);
      btn.disabled = !unlocked;
      btn.classList.toggle('is-selected', picked);
      btn.classList.toggle('is-locked', !unlocked);
      btn.setAttribute('aria-pressed', String(picked));
    }
    this.applyBtn.disabled = this.selected.length !== 2;
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this._open) return;
    if (trapTabKey(e, this.el)) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
    } else if (e.code === 'Enter' && this.selected.length === 2) {
      const focused = e.target instanceof Element ? e.target : document.activeElement;
      if (focused instanceof Element && focused.closest('button')) return;
      e.preventDefault();
      this.confirm();
    }
  };

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.el.remove();
  }
}
