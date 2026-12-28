import { DEFAULT_LOADOUT, type GodPowers, type PowerKind } from '../sim/powers';
import {
  loadoutDragPower,
  loadoutSpotPowers,
  type PowerMeta,
  type SpotPower,
  type SpotPowerMeta,
} from './power-meta';

export type { SpotPower };

export class TouchControls {
  private readonly bar: HTMLElement;
  private readonly powersBar: HTMLElement;
  private readonly buttons = new Map<SpotPower, HTMLButtonElement>();
  private readonly prompt: HTMLElement;
  private readonly reticle: HTMLElement;
  private readonly costNodes = new Map<SpotPower, HTMLElement>();
  private dragPower: PowerMeta | undefined;
  private spotPowers: SpotPowerMeta[] = [];
  private loadoutKey: string | null = null;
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
    this.powersBar = powers;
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
    this.setLoadout(DEFAULT_LOADOUT);
    this.setPower(null);
  }

  get power() {
    return this.armed;
  }

  setHandedness(handedness: 'right' | 'left') {
    this.bar.classList.toggle('left-handed', handedness === 'left');
  }

  setLoadout(loadout: readonly PowerKind[]) {
    const drag = loadoutDragPower(loadout);
    const spots = loadoutSpotPowers(loadout);
    const key = `${drag?.kind ?? ''}|${spots.map((meta) => meta.kind).join('|')}`;
    if (key === this.loadoutKey) {
      this.syncCosts();
      return;
    }
    this.loadoutKey = key;
    this.dragPower = drag;
    this.spotPowers = spots;
    this.powersBar.replaceChildren();
    this.buttons.clear();
    this.costNodes.clear();
    this.costKey = '';
    for (const meta of spots) this.powersBar.appendChild(this.powerButton(meta));
    const keepArmed = this.armed && spots.some((meta) => meta.kind === this.armed) ? this.armed : null;
    this.setPower(keepArmed);
    this.syncCosts();
  }

  update(powers: GodPowers) {
    this.syncCosts(powers);
    const effectiveCost = (baseCost: number) =>
      typeof powers.effectiveCost === 'function' ? powers.effectiveCost(baseCost) : baseCost;
    for (const meta of this.spotPowers) {
      const button = this.buttons.get(meta.kind);
      if (!button) continue;
      const suspended = typeof powers.isSuspended === 'function' && powers.isSuspended(meta.kind);
      button.classList.toggle('is-suspended', suspended);
      if (suspended) {
        button.dataset.suspendLabel = 'Suspended';
      } else {
        delete button.dataset.suspendLabel;
      }
      button.disabled = !powers.enabled || suspended || powers.energy < effectiveCost(meta.cost());
    }
    if (this.armed && this.buttons.get(this.armed)?.disabled) this.setPower(null);
  }

  setPower(power: SpotPower | null) {
    this.armed = power;
    for (const [kind, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(power === kind));
    }
    this.prompt.textContent = power
      ? 'Tap a spot to cast'
      : this.dragPower
        ? `Drag for a ${this.dragPower.label.toLowerCase()}`
        : 'Pick a power';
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

  private syncCosts(powers?: GodPowers) {
    const costOf = (meta: SpotPowerMeta) => {
      const base = meta.cost();
      return powers && typeof powers.effectiveCost === 'function' ? powers.effectiveCost(base) : base;
    };
    const key = this.spotPowers.map((meta) => `${meta.kind}:${costOf(meta)}`).join('|');
    if (key === this.costKey) return;
    this.costKey = key;
    for (const meta of this.spotPowers) {
      const node = this.costNodes.get(meta.kind);
      if (node) node.textContent = `${costOf(meta)} Faith`;
    }
  }
}
