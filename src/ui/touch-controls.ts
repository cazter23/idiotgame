import { icon } from './art';
import { POWERS } from '../sim/config';
import type { GodPowers } from '../sim/powers';

export type SpotPower = 'earth' | 'boulder';

export class TouchControls {
  private readonly bar: HTMLElement;
  private readonly earth: HTMLButtonElement;
  private readonly boulder: HTMLButtonElement;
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
    this.earth = this.powerButton('Raise earth', 'earth');
    this.boulder = this.powerButton('Drop boulder', 'boulder');
    powers.append(this.earth, this.boulder);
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
    this.earth.disabled = !powers.enabled || powers.energy < POWERS.earth.cost;
    this.boulder.disabled = !powers.enabled || powers.energy < POWERS.boulder.cost;
    if ((this.armed === 'earth' && this.earth.disabled) || (this.armed === 'boulder' && this.boulder.disabled)) {
      this.setPower(null);
    }
  }

  setPower(power: SpotPower | null) {
    this.armed = power;
    this.earth.setAttribute('aria-pressed', String(power === 'earth'));
    this.boulder.setAttribute('aria-pressed', String(power === 'boulder'));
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

  private powerButton(label: string, power: SpotPower) {
    const button = this.button(label);
    button.insertAdjacentHTML('afterbegin', icon(power));
    const cost = document.createElement('span');
    this.costNodes.set(power, cost);
    button.append(cost);
    button.addEventListener('click', () => this.setPower(this.armed === power ? null : power));
    return button;
  }

  private syncCosts() {
    const key = `${POWERS.earth.cost}|${POWERS.boulder.cost}`;
    if (key === this.costKey) return;
    this.costKey = key;
    for (const power of ['earth', 'boulder'] as const) {
      const node = this.costNodes.get(power);
      if (node) node.textContent = `${POWERS[power].cost} Faith`;
    }
  }
}
