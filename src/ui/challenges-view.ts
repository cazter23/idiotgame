import type { GameMode, LevelEntry } from '../sim/level';
import { waiverStarMultiplier } from '../sim/modifiers';
import type { Modifiers } from '../sim/sim';
import { challengeIcon } from './art';
import { activeBonusChallenges, activeChallengeCount, activeChallenges, challenges } from './challenges';
import { climbButtonLabel } from './level-select';
import { levelLockButtonLabel } from '../sim/progression';

interface ChallengeCardUi {
  card: HTMLElement;
  toggle: HTMLInputElement;
  state: HTMLElement;
}

export interface ChallengesViewHooks {
  getModifiers: () => Modifiers;
  setModifiers: (next: Modifiers) => void;
  getMode: () => GameMode;
  getSprintOfficial: () => boolean;
  onCue: (cue: 'paper' | 'stamp') => void;
  onChange: () => void;
  onBack: () => void;
  onStart: () => void;
}

/** Shared liability / bonus-tag tier label for both the Mountain picker summary bar and the Challenges screen. */
export function challengeTierSummary(
  selected: Readonly<Modifiers>,
  mode: GameMode,
  sprintOfficial: boolean,
  tuning: boolean,
) {
  const sprint = mode === 'sprint';
  const names = sprint ? activeBonusChallenges(selected) : activeChallenges(selected);
  const count = activeChallengeCount(selected, sprint);
  const tier = Math.min(3, count);
  const tierTitle = sprint
    ? count === 0
      ? sprintOfficial ? 'Official sprint' : 'Practice sprint'
      : count === 1
        ? 'Bonus tag'
        : count === 2
          ? 'Double bonus tag'
          : count === 3
            ? 'Triple bonus tag'
            : count === 4
              ? 'High-risk bonus tags'
              : 'MAXIMUM BONUS TAGS'
    : count === 0
      ? tuning
        ? 'Practice climb'
        : 'Standard climb'
      : count === 1
        ? 'Waiver active'
        : count === 2
          ? 'Double liability'
          : count === 3
            ? 'Triple liability'
            : count === 4
              ? 'High-risk climb'
              : count === 5
                ? 'Extreme liability'
                : 'MAXIMUM LIABILITY';
  return { sprint, names, count, tier, tierTitle };
}

/** Waiver / Challenge Assignments screen extracted from Pause. */
export class ChallengesView {
  readonly root: HTMLElement;
  readonly backButton: HTMLButtonElement;
  readonly startButton: HTMLButtonElement;
  private readonly banner: HTMLElement;
  private readonly tierLabel: HTMLElement;
  private readonly meter: HTMLElement;
  private meterBars: HTMLElement[] = [];
  private readonly mountainPill: HTMLElement;
  private readonly multiplierBadge: HTMLElement;
  private readonly status: HTMLElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly cards = new Map<string, ChallengeCardUi>();

  constructor(parent: HTMLElement, private readonly hooks: ChallengesViewHooks) {
    const view = el('div', 'challenge-view', parent);
    this.root = view;

    const banner = el('div', 'challenge-banner', view);
    banner.dataset.tier = '0';
    this.banner = banner;

    const bannerTop = el('div', 'challenge-banner-top', banner);
    const heading = el('div', 'challenge-banner-heading', bannerTop);
    this.tierLabel = el('span', 'challenge-tier-label', heading);

    const meter = el('span', 'challenge-meter', heading);
    meter.setAttribute('aria-hidden', 'true');
    this.meter = meter;
    this.setMeterBarCount(challenges.length);

    const clearBtn = el('button', 'challenge-clear-btn', bannerTop);
    clearBtn.type = 'button';
    clearBtn.textContent = 'Clear all';
    clearBtn.addEventListener('click', () => {
      const sprint = this.hooks.getMode() === 'sprint';
      this.hooks.setModifiers(sprint ? { ironGary: this.hooks.getSprintOfficial() } : {});
      this.resetToggles();
      this.hooks.onCue('paper');
      this.hooks.onChange();
    });
    this.clearBtn = clearBtn;

    const bannerSub = el('div', 'challenge-banner-sub', banner);
    this.mountainPill = el('span', 'challenge-mountain-pill', bannerSub);
    const multiplierBadge = el('span', 'challenge-mult-badge', bannerSub);
    multiplierBadge.hidden = true;
    this.multiplierBadge = multiplierBadge;
    const status = el('p', 'challenge-status', bannerSub);
    status.setAttribute('aria-live', 'polite');
    this.status = status;

    const options = el('fieldset', 'challenges', view);
    el('legend', 'sr-only', options).textContent = 'Combine any assignments';
    for (const [key, name, description] of challenges) {
      const row = el('label', 'challenge', options);
      const iconWrap = el('span', 'challenge-icon', row);
      iconWrap.innerHTML = challengeIcon(key);
      const copy = el('span', 'challenge-copy', row);
      el('b', '', copy).textContent = name;
      el('small', '', copy).textContent = description;
      const toggle = el('input', 'settings-toggle challenge-input', row);
      toggle.type = 'checkbox';
      const state = el('span', 'challenge-state', row);
      state.textContent = 'OFF';
      toggle.addEventListener('change', () => {
        if (this.hooks.getMode() === 'sprint' && key === 'ironGary') {
          toggle.checked = Boolean(this.hooks.getSprintOfficial());
          return;
        }
        const selected = this.hooks.getModifiers();
        selected[key] = toggle.checked;
        this.hooks.onCue(toggle.checked ? 'stamp' : 'paper');
        this.hooks.onChange();
      });
      this.cards.set(key, { card: row, toggle, state });
    }

    const actions = el('div', 'pause-buttons', view);
    this.backButton = action(actions, 'Back', () => this.hooks.onBack());
    this.startButton = action(actions, 'Start climb', () => this.hooks.onStart(), true);
  }

  /** Uncheck all waiver toggles cleanly (used on Clear all and returning to Title). */
  resetToggles() {
    for (const { toggle } of this.cards.values()) toggle.checked = false;
  }

  /** Sync waiver cards, liability tier banner, and launch button copy for the active selection. */
  sync(
    selected: Readonly<Modifiers>,
    mode: GameMode,
    sprintOfficial: boolean,
    activeLevel: LevelEntry | undefined,
    tuning: boolean,
    activeLevelUnlocked = true,
  ) {
    this.startButton.disabled = !activeLevelUnlocked;
    this.startButton.classList.toggle('is-locked', !activeLevelUnlocked);
    this.startButton.textContent = activeLevelUnlocked
      ? climbButtonLabel(activeLevel, mode)
      : (activeLevel ? (levelLockButtonLabel(activeLevel.id) ?? 'Locked') : 'Locked');
    const { sprint, count, tier, tierTitle } = challengeTierSummary(selected, mode, sprintOfficial, tuning);

    for (const [key, card] of this.cards) {
      if (sprint && key === 'ironGary') {
        card.card.hidden = true;
        card.card.classList.remove('is-active');
        card.toggle.checked = false;
        card.state.textContent = 'OFF';
        continue;
      }
      card.card.hidden = false;
      const on = Boolean(selected[key as keyof Modifiers]);
      card.card.classList.toggle('is-active', on);
      card.toggle.checked = on;
      card.state.textContent = on ? 'ACTIVE' : 'OFF';
    }

    this.banner.dataset.tier = String(tier);
    this.banner.dataset.count = String(count);
    this.clearBtn.hidden = count === 0;
    this.setMeterBarCount(sprint ? challenges.length - 1 : challenges.length);
    this.meterBars.forEach((bar, index) => bar.classList.toggle('is-lit', index < count));

    this.mountainPill.textContent = activeLevel ? activeLevel.name : '';
    this.mountainPill.hidden = !activeLevel;
    this.tierLabel.textContent = tierTitle;
    if (sprint) {
      this.multiplierBadge.hidden = true;
      this.multiplierBadge.textContent = '';
      this.status.textContent = 'Bonus tags only — no Official Sprint PBs or Medals.';
    } else {
      const multiplier = waiverStarMultiplier(selected);
      const bonusPct = Math.round((multiplier - 1) * 100);
      this.multiplierBadge.hidden = count === 0;
      this.multiplierBadge.textContent = count === 0 ? '' : `+${bonusPct}% Gold Stars`;
      this.multiplierBadge.title = count === 0 ? '' : `Waiver Multiplier ×${multiplier.toFixed(2)}`;
      this.status.textContent = count === 0
        ? tuning
          ? 'Personal bests paused'
          : 'Personal bests enabled'
        : count === 1
          ? 'Personal bests paused'
          : count === 2
            ? 'Personal bests paused · No HR blame'
            : 'Personal bests paused · Good luck, Gary';
    }
  }

  private setMeterBarCount(visibleCount: number) {
    if (this.meterBars.length === visibleCount) return;
    for (const bar of this.meterBars) bar.remove();
    this.meterBars = Array.from({ length: visibleCount }, () => {
      const bar = document.createElement('span');
      bar.className = 'challenge-meter-bar';
      this.meter.appendChild(bar);
      return bar;
    });
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

function action(parent: HTMLElement, label: string, run: () => void, primary = false) {
  const button = el('button', primary ? 'pause-action primary' : 'pause-action', parent);
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}
