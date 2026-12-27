import type { TutorialPower } from '../sim/level';
import type { Sim, SimEvent } from '../sim/sim';
import {
  parseTutorialSegments,
  TutorialState,
  type TutorialKeyCopy,
  type TutorialResetOptions,
} from './tutorial-state';

/**
 * Non-blocking Heaven HR Field Manual memo pinned above the power bar.
 * Pointer events pass through the card body so wind drags never get blocked;
 * only the small Skip button captures clicks.
 */
export class TutorialOverlay {
  private readonly state = new TutorialState();
  private readonly root: HTMLElement;
  private readonly header: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly body: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private copy: TutorialKeyCopy = {
    earth: 'Q',
    boulder: 'Space',
    earthMouse: 'Right-click',
    boulderMouse: '',
    isTouch: false,
  };
  private lastHighlight: TutorialPower | undefined;
  private lastKey = '';

  constructor(private hudRoot: HTMLElement) {
    this.root = document.createElement('aside');
    this.root.className = 'tutorial-memo';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');

    this.header = document.createElement('div');
    this.header.className = 'tutorial-head';
    const stamp = document.createElement('span');
    stamp.className = 'tutorial-stamp';
    stamp.textContent = 'HEAVEN HR';
    this.heading = document.createElement('strong');
    this.heading.className = 'tutorial-title';
    this.skipBtn = document.createElement('button');
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'tutorial-skip';
    this.skipBtn.textContent = 'Skip';
    this.skipBtn.title = 'Hide tutorial tips';
    this.skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.dismiss();
      this.hide();
    });
    this.header.append(stamp, this.heading, this.skipBtn);

    this.body = document.createElement('p');
    this.body.className = 'tutorial-body';

    this.root.append(this.header, this.body);
    hudRoot.appendChild(this.root);
  }

  applyKeyCopy(copy: TutorialKeyCopy) {
    this.copy = copy;
    this.lastKey = '';
  }

  reset(sim: Sim, keepDismissed = false, opts?: TutorialResetOptions) {
    this.root.classList.toggle('is-audacity', !!sim.level.audacity);
    this.state.reset(sim, keepDismissed, opts);
    this.hide();
  }

  onEvents(events: readonly SimEvent[], now: number) {
    this.state.onEvents(events, now);
  }

  update(sim: Sim) {
    const card = this.state.update(sim, this.copy);
    if (!card) {
      this.hide();
      return;
    }
    const key = `${card.kind}|${card.title}|${card.body}|${card.highlight ?? ''}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.root.classList.add('show');
      this.root.classList.toggle('is-done', card.kind === 'done');
      this.root.classList.toggle('is-tip', card.kind === 'tip');
      this.root.classList.toggle('is-ack', card.kind === 'ack');
      this.heading.textContent = card.kind === 'done' ? `✓ ${card.title}` : card.title;
      this.body.replaceChildren(
        ...parseTutorialSegments(card.body).map((seg) => {
          if (!seg.bold) return document.createTextNode(seg.text);
          const b = document.createElement('b');
          b.textContent = seg.text;
          return b;
        }),
      );
      this.setHighlight(card.highlight);
    }
  }

  private hide() {
    if (this.lastKey !== '') {
      this.lastKey = '';
      this.root.classList.remove('show', 'is-done', 'is-tip', 'is-ack');
    }
    this.setHighlight(undefined);
  }

  private setHighlight(power: TutorialPower | undefined) {
    if (power === this.lastHighlight) return;
    this.lastHighlight = power;
    for (const slot of this.hudRoot.querySelectorAll<HTMLElement>('[data-power-slot]')) {
      slot.classList.toggle('spotlight', slot.dataset.powerSlot === power);
    }
  }
}
