import type { GodPowers } from '../sim/powers';
import { SPOT_POWER_META, type SpotPower, type SpotPowerMeta } from './power-meta';

export type { SpotPower };

export class TouchControls {
  private readonly bar: HTMLElement;
  private readonly buttons = new Map<SpotPower, HTMLButtonElement>();
  private readonly prompt: HTMLElement;
  private readonly reticle: HTMLElement;
  private readonly costNodes = new Map<SpotPower, HTMLElement>();
  private costKey = '';
  private armed: SpotPower | null = null;

  constructor(private game: HTMLElement, restart: () => void) {
    game.classList.add('touch-game');
    const bar = document.createElement('div');
    bar.className = 'touch-controls';
    this.bar = bar;

    const restartButton = this.button('Restart');
    restartButton.addEventListener('click', restart);
    this.prompt = document.createElement('span');
    this.prompt.className = 'touch-prompt';
    this.prompt.setAttribute('aria-live', 'polite');
    const powers = document.createElement('div');
    powers.className = 'touch-powers';
    for (const meta of SPOT_POWER_META) powers.append(this.powerButton(meta));
    bar.append(restartButton, this.prompt, powers);
    // Space on a focused button activates it without also playing the desktop shortcut.
    bar.addEventListener('keydown', (event) => {
      if (event.key === ' ') event.stopPropagation();
    });

    this.reticle = document.createElement('div');
    this.reticle.className = 'touch-reticle';
    this.reticle.setAttribute('aria-hidden', 'true');

    const rotate = document.createElement('div');
    rotate.className = 'touch-rotate';
    rotate.innerHTML = '<strong>Turn your phone sideways</strong><span>Gary needs a little more room to climb.</span>';
    game.append(bar, this.reticle, rotate);
    this.syncCosts();
    this.setPower(null);
  }

  get power() {
    return this.armed;
  }

  setHandedness(handedness: 'right' | 'left') {
    this.bar.classList.toggle('left-handed', handedness === 'left');
  }

  update(powers: GodPowers) {
    this.syncCosts();
    for (const meta of SPOT_POWER_META) {
      const button = this.buttons.get(meta.kind);
      if (button) button.disabled = !powers.enabled || powers.energy < meta.cost();
    }
    if (this.armed && this.buttons.get(this.armed)?.disabled) this.setPower(null);
  }

  setPower(power: SpotPower | null) {
    this.armed = power;
    for (const [kind, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(power === kind));
    }
    this.prompt.textContent = power ? 'Tap a spot to cast' : 'Drag for a gust';
    this.reticle.hidden = !power;
    this.aimAt();
  }

  aimAt(point?: { clientX: number; clientY: number }) {
    if (point) {
      const bounds = this.game.getBoundingClientRect();
      this.reticle.style.left = `${point.clientX - bounds.left}px`;
      this.reticle.style.top = `${point.clientY - bounds.top}px`;
    } else {
      this.reticle.style.left = '';
      this.reticle.style.top = '';
    }
  }

  private button(label: string) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    return button;
  }

  private powerButton(meta: SpotPowerMeta) {
    const button = this.button(meta.actionLabel);
    button.insertAdjacentHTML('afterbegin', meta.icon());
    const cost = document.createElement('span');
    this.costNodes.set(meta.kind, cost);
    this.buttons.set(meta.kind, button);
    button.append(cost);
    button.addEventListener('click', () => this.setPower(this.armed === meta.kind ? null : meta.kind));
    return button;
  }

  private syncCosts() {
    const key = SPOT_POWER_META.map((meta) => `${meta.kind}:${meta.cost()}`).join('|');
    if (key === this.costKey) return;
    this.costKey = key;
    for (const meta of SPOT_POWER_META) {
      const node = this.costNodes.get(meta.kind);
      if (node) node.textContent = `${meta.cost()} Faith`;
    }
  }
}
