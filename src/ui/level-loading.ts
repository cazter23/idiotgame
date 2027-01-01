import type { GarySkinId } from '../sim/citations';
import type { GameMode, LevelEntry } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import type { Modifiers } from '../sim/sim';
import { isIronGaryOnly } from '../sim/modifiers';
import { modeIcon, sprintRuleIcon } from './art';
import { activeBonusChallenges, activeChallenges } from './challenges';
import { loadoutMeta } from './power-meta';
import {
  beanieBadgeIcon,
  dispatchWatermark,
  haloBadgeIcon,
  hazardBadgeIcon,
  renderLevelPoster,
} from './level-posters';
import { formatSprintTime } from './run-records';
import './level-loading.css';

export interface LevelLoadingLocalMp {
  readonly kind: 'committee' | 'auditor' | 'friend' | 'double-booking' | (string & {});
  readonly modeLabel: string;
  readonly detailLabel: string;
  readonly quoteLabel: string;
  readonly quoteText: string;
  readonly loadLines?: readonly string[];
}

export interface LevelLoadingOptions {
  readonly entry: LevelEntry;
  readonly isReducedMotion: () => boolean;
  readonly onDeploy: () => void;
  /** Back out of the loading screen without deploying. */
  readonly onCancel?: () => void;
  /** Game mode selected on Pick a Mountain (defaults to casual). */
  readonly mode?: GameMode;
  /** Modifiers selected for this climb. */
  readonly modifiers?: Modifiers;
  /** Equipped power loadout selected for this climb. */
  readonly loadout?: readonly PowerKind[];
  /** Equipped Wardrobe skin, painted onto Gary in the loading poster. */
  readonly skinId?: GarySkinId;
  /** Optional deterministic poster cameo variant (0–2). */
  readonly posterVariant?: number;
  /** Optional Local Multiplayer dispatch descriptor replacing solo mode/quote copy. */
  readonly localMp?: LevelLoadingLocalMp;
}

let posterVisitCount = 0;

function normalizePosterVariant(value: number): number {
  const whole = Number.isFinite(value) ? Math.trunc(value) : 0;
  return ((whole % 3) + 3) % 3;
}

const SNOW_FLAKES = Array.from({ length: 22 }, (_, i) => {
  const x = ((i * 37 + 9) % 100);
  const sz = 4 + (i % 4) * 1.8;
  const dur = 4.2 + (i % 5) * 1.3;
  const delay = -((i * 0.7) % 6);
  const op = 0.45 + (i % 3) * 0.2;
  return `<span class="ll-flake" style="--x:${x}%;--sz:${sz.toFixed(1)}px;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s;--op:${op.toFixed(2)}"></span>`;
}).join('');

function makeEl<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

/**
 * Full-bleed travel-poster loading and dispatch screen shown when entering a mountain.
 * Blocks dismissal until staged world building calls `setReady()`, then holds at 100%
 * until the player clicks Deploy or presses Space / Enter.
 */
export class LevelLoadingOverlay {
  readonly root: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly pctEl: HTMLElement;
  private readonly barEl: HTMLElement;
  private readonly barFillEl: HTMLElement;
  private readonly progressWrap: HTMLElement;
  private readonly deployWrap: HTMLElement;
  private readonly deployBtn: HTMLButtonElement;
  private readonly backBtn: HTMLButtonElement | null;
  private readonly hintEl: HTMLElement;
  private readonly stampEl: HTMLElement;
  private readonly loadLines: readonly string[];
  private ready = false;
  private dismissed = false;
  private lineIndex = 0;
  private readonly mode: GameMode;
  private readonly modifiers: Modifiers;
  private readonly sprintOfficial: boolean;

  private readonly onWindowKey = (event: KeyboardEvent) => {
    if (this.dismissed || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && this.opts.onCancel) {
      event.preventDefault();
      event.stopPropagation();
      this.cancel();
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      // A focused Back button must activate on its own (both while loading and when ready) instead of deploying.
      if (this.backBtn && document.activeElement === this.backBtn) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.ready) this.deploy();
    }
  };

  constructor(container: HTMLElement, private opts: LevelLoadingOptions) {
    const { entry } = opts;
    const caseFile = entry.caseFile;
    const localMp = opts.localMp;
    this.loadLines = localMp?.loadLines?.length
      ? localMp.loadLines
      : caseFile?.loadLines.length
        ? caseFile.loadLines
        : ['Preparing mountain…'];
    this.mode = opts.mode ?? 'casual';
    this.modifiers = { ...opts.modifiers };
    this.sprintOfficial = this.mode === 'sprint' ? isIronGaryOnly(this.modifiers) : false;

    const root = makeEl('div', 'level-loading', container);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'level-loading-title');
    root.dataset.levelId = entry.id;
    root.dataset.theme = entry.posterTheme ?? 'sunny';
    root.dataset.mode = this.mode;
    if (localMp) root.dataset.localMp = localMp.kind;
    this.root = root;

    const posterLayer = makeEl('div', 'll-poster-layer', root);
    const visit = posterVisitCount++;
    const posterVariant = normalizePosterVariant(opts.posterVariant ?? visit);
    posterLayer.innerHTML = renderLevelPoster(entry, {
      skinId: opts.skinId,
      mode: this.mode,
      variant: posterVariant,
    });

    if (entry.posterTheme === 'storm' || entry.posterTheme === 'glacier') {
      const snowLayer = makeEl('div', 'll-snow', root);
      snowLayer.setAttribute('aria-hidden', 'true');
      snowLayer.innerHTML = SNOW_FLAKES;
    }

    const slip = makeEl('section', 'll-slip', root);

    // Faint winged-halo letterhead watermark behind the paper copy.
    const watermark = makeEl('div', 'll-watermark', slip);
    watermark.setAttribute('aria-hidden', 'true');
    watermark.innerHTML = dispatchWatermark();

    // The case code doubles as the manila folder tab breaking out of the slip's top edge.
    if (caseFile?.code) {
      const code = makeEl('span', 'll-code', slip);
      code.textContent = caseFile.code;
    }

    // Animated red-ink APPROVED stamp, revealed when world building finishes.
    const stamp = makeEl('div', 'll-stamp', slip);
    stamp.setAttribute('aria-hidden', 'true');
    stamp.hidden = true;
    stamp.innerHTML = '<span class="ll-stamp-text">APPROVED</span>';
    this.stampEl = stamp;

    // Left column: Mountain Dossier (title, story brief, Gary's quote, and danger forecast).
    const storyCol = makeEl('div', 'll-story', slip);

    const title = makeEl('h2', 'll-title', storyCol);
    title.id = 'level-loading-title';
    title.textContent = entry.name;

    const brief = makeEl('p', 'll-brief', storyCol);
    brief.textContent = caseFile?.brief ?? entry.subtitle;

    if (localMp) {
      const quote = makeEl('div', 'll-quote is-local-mp', storyCol);
      const badge = makeEl('span', 'll-beanie-wrap', quote);
      badge.innerHTML = beanieBadgeIcon();
      const qLabel = makeEl('span', 'll-quote-label', quote);
      qLabel.textContent = localMp.quoteLabel;
      const qText = makeEl('span', 'll-quote-text', quote);
      qText.textContent = `“${localMp.quoteText}”`;
    } else if (caseFile?.garyQuote) {
      const quote = makeEl('div', 'll-quote', storyCol);
      const badge = makeEl('span', 'll-beanie-wrap', quote);
      badge.innerHTML = beanieBadgeIcon();
      const qLabel = makeEl('span', 'll-quote-label', quote);
      qLabel.textContent = 'GARY:';
      const qText = makeEl('span', 'll-quote-text', quote);
      qText.textContent = `“${caseFile.garyQuote}”`;
    }

    if (caseFile?.hazards.length) {
      const hazards = makeEl('div', 'll-hazards', storyCol);
      const hLabel = makeEl('span', 'll-section-label ll-hazards-label', hazards);
      hLabel.textContent = 'Forecast';
      for (const hazard of caseFile.hazards) {
        const chip = makeEl('span', 'll-hazard-chip', hazards);
        const iconWrap = makeEl('span', 'll-hazard-icon-wrap', chip);
        iconWrap.setAttribute('aria-hidden', 'true');
        iconWrap.innerHTML = hazardBadgeIcon(hazard);
        const label = makeEl('span', 'll-hazard-label', chip);
        label.textContent = hazard;
      }
    }

    // Right column: Tear-Off Dispatch Ticket (mode, kit, medals, progress / Deploy CTA).
    const dispatchCol = makeEl('div', 'll-dispatch', slip);
    const dispatchMeta = makeEl('div', 'll-dispatch-meta', dispatchCol);
    this.buildDispatchSummary(dispatchMeta, entry.sprint);

    const footer = makeEl('div', 'll-footer', dispatchCol);

    const progressWrap = makeEl('div', 'll-progress-wrap', footer);
    this.progressWrap = progressWrap;
    const statusRow = makeEl('div', 'll-status-row', progressWrap);
    const statusEl = makeEl('p', 'll-status', statusRow);
    statusEl.textContent = this.loadLines[0];
    this.statusEl = statusEl;
    const pctEl = makeEl('span', 'll-pct', statusRow);
    pctEl.textContent = '0%';
    this.pctEl = pctEl;

    const barEl = makeEl('div', 'll-bar', progressWrap);
    barEl.setAttribute('role', 'progressbar');
    barEl.setAttribute('aria-label', `Loading ${entry.name}`);
    barEl.setAttribute('aria-valuemin', '0');
    barEl.setAttribute('aria-valuemax', '100');
    barEl.setAttribute('aria-valuenow', '0');
    this.barEl = barEl;
    const barClip = makeEl('div', 'll-bar-clip', barEl);
    this.barFillEl = makeEl('div', 'll-bar-fill', barClip);
    const rider = makeEl('span', 'll-bar-rider', barEl);
    rider.setAttribute('aria-hidden', 'true');
    rider.innerHTML = haloBadgeIcon();

    let backBtn: HTMLButtonElement | null = null;
    if (opts.onCancel) {
      backBtn = makeEl('button', 'll-back-btn', footer);
      backBtn.type = 'button';
      backBtn.textContent = '← Back';
      backBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        this.cancel();
      });
    }
    this.backBtn = backBtn;

    const deployWrap = makeEl('div', 'll-deploy-wrap', footer);
    deployWrap.hidden = true;
    this.deployWrap = deployWrap;
    const deployBtn = makeEl('button', 'll-deploy-btn', deployWrap);
    deployBtn.type = 'button';
    deployBtn.textContent = 'Start';
    deployBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this.ready) this.deploy();
    });
    this.deployBtn = deployBtn;
    const hint = makeEl('span', 'll-hint', deployWrap);
    hint.textContent = opts.onCancel ? 'Space · Esc' : 'Space / Enter';
    this.hintEl = hint;

    window.addEventListener('keydown', this.onWindowKey, true);

    if (opts.isReducedMotion()) {
      root.classList.add('is-open');
    } else if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => root.classList.add('is-open'));
    } else {
      root.classList.add('is-open');
    }
  }

  private buildDispatchSummary(parent: HTMLElement, sprintTargets: LevelEntry['sprint']) {
    const localMp = this.opts.localMp;
    const sprint = !localMp && this.mode === 'sprint';
    const head = makeEl('div', 'll-dispatch-head', parent);

    const badge = makeEl('div', `ll-mode-badge ${localMp ? 'is-local-mp' : sprint ? 'is-sprint' : 'is-casual'}`, head);
    const iconWrap = makeEl('span', 'll-mode-icon', badge);
    iconWrap.innerHTML = modeIcon(this.mode);
    const label = makeEl('span', 'll-mode-label', badge);
    label.textContent = localMp ? localMp.modeLabel : sprint ? 'Sunset Sprint' : 'Casual Stroll';
    if (localMp) {
      const rule = makeEl('span', 'll-rule-pill is-local-mp', badge);
      const ruleText = makeEl('span', '', rule);
      ruleText.textContent = localMp.detailLabel;
      const untouched = makeEl('span', 'll-mod-chip is-records-untouched', head);
      untouched.textContent = 'Solo records untouched';
    } else if (sprint) {
      const rule = makeEl('span', `ll-rule-pill ${this.sprintOfficial ? 'is-official' : 'is-practice'}`, badge);
      const ruleIcon = makeEl('span', 'll-rule-icon', rule);
      ruleIcon.innerHTML = sprintRuleIcon(this.sprintOfficial);
      const ruleText = makeEl('span', '', rule);
      ruleText.textContent = this.sprintOfficial ? 'Official · 1 Life' : 'Practice';
    }

    const activeMods = localMp
      ? []
      : sprint
        ? activeBonusChallenges(this.modifiers)
        : activeChallenges(this.modifiers);
    for (const name of activeMods) {
      const chip = makeEl('span', 'll-mod-chip', head);
      chip.textContent = name;
    }

    if (this.opts.loadout && this.opts.loadout.length > 0) {
      const kitRow = makeEl('div', 'll-loadout-row', parent);
      kitRow.setAttribute('aria-label', 'Equipped powers');
      const kitLabel = makeEl('span', 'll-section-label', kitRow);
      kitLabel.textContent = 'Kit';
      for (const meta of loadoutMeta(this.opts.loadout)) {
        const chip = makeEl('span', 'll-loadout-chip', kitRow);
        chip.dataset.power = meta.kind;
        chip.innerHTML = `<span class="ll-loadout-icon" aria-hidden="true">${meta.icon()}</span><span>${meta.label}</span>`;
      }
    }

    if (sprint && sprintTargets) {
      const medalBlock = makeEl('div', 'll-medal-block', parent);
      const medalLabel = makeEl('span', 'll-section-label', medalBlock);
      medalLabel.textContent = 'Medals';
      const medalStrip = makeEl('div', 'll-medal-strip', medalBlock);
      medalStrip.setAttribute('aria-label', 'Medal target times');
      const targets: Array<[string, number]> = [
        ['Bronze', sprintTargets.bronzeSeconds],
        ['Silver', sprintTargets.silverSeconds],
        ['Gold', sprintTargets.goldSeconds],
        ['Deity', sprintTargets.deitySeconds],
      ];
      for (const [tier, seconds] of targets) {
        const chip = makeEl('span', 'll-medal-chip', medalStrip);
        chip.dataset.medal = tier.toLowerCase();
        const tierEl = makeEl('span', 'll-medal-tier', chip);
        tierEl.textContent = `${tier} `;
        const timeEl = makeEl('span', 'll-medal-time', chip);
        timeEl.textContent = formatSprintTime(seconds * 1000);
      }
    }
  }

  get isReady(): boolean {
    return this.ready;
  }

  get selectedMode(): GameMode {
    return this.mode;
  }

  get selectedModifiers(): Modifiers {
    return { ...this.modifiers };
  }

  /** Advance progress bar (0..100) and cycle through mountain-specific loading lines. */
  setProgress(pct: number, stageIndex?: number) {
    if (this.dismissed || this.ready) return;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    this.barFillEl.style.width = `${clamped}%`;
    this.barEl.style.setProperty('--ll-pct', `${clamped}%`);
    this.barEl.setAttribute('aria-valuenow', String(clamped));
    this.pctEl.textContent = `${clamped}%`;

    const nextIdx = stageIndex !== undefined
      ? Math.max(0, Math.min(this.loadLines.length - 1, stageIndex))
      : Math.min(this.loadLines.length - 1, Math.floor((clamped / 100) * this.loadLines.length));
    if (nextIdx !== this.lineIndex) {
      this.lineIndex = nextIdx;
      this.statusEl.textContent = this.loadLines[this.lineIndex];
    }
  }

  /** Reveal the stamped Deploy button once world building and GPU pre-warming finish. */
  setReady() {
    if (this.dismissed || this.ready) return;
    this.setProgress(100, this.loadLines.length - 1);
    this.ready = true;
    this.stampEl.hidden = false;
    this.root.classList.add('is-ready');
    this.progressWrap.hidden = true;
    this.deployWrap.hidden = false;
    if (this.backBtn) {
      this.deployWrap.appendChild(this.backBtn);
      this.deployWrap.appendChild(this.hintEl);
    }
    this.deployBtn.focus({ preventScroll: true });
  }

  /** Dismiss the screen and trigger gameplay start. Ignored while still loading. */
  deploy() {
    if (!this.ready || this.dismissed) return;
    this.dismissed = true;
    this.detachListeners();
    this.opts.onDeploy();
    this.removeRoot();
  }

  /** Back out without deploying, whether still loading or already ready. */
  cancel() {
    if (this.dismissed || !this.opts.onCancel) return;
    this.dismissed = true;
    this.detachListeners();
    this.opts.onCancel();
    this.removeRoot();
  }

  /** Immediately remove the overlay without calling onDeploy. */
  dispose() {
    if (this.dismissed) return;
    this.dismissed = true;
    this.detachListeners();
    this.root.remove();
  }

  private detachListeners() {
    window.removeEventListener('keydown', this.onWindowKey, true);
  }

  private removeRoot() {
    if (this.opts.isReducedMotion()) {
      this.root.remove();
      return;
    }
    let removed = false;
    const finish = () => {
      if (removed) return;
      removed = true;
      window.clearTimeout(timer);
      this.root.remove();
    };
    const timer = window.setTimeout(finish, 300);
    this.root.addEventListener('transitionend', (event) => {
      if (event.target === this.root && event.propertyName === 'opacity') finish();
    });
    this.root.classList.add('is-leaving');
  }
}
