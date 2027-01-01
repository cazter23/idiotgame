// Lazy-loaded Official Sunset Sprint Leaderboards screen ("Heaven HR · Timeclock").
// Two-column zero-scroll dispatch layout: all 6 mountains on a left folder rail,
// biome-tinted peak banner with Sprint CTA, and runner plaques interleaved with
// speedrun Medal Par-Line Dividers.

import { getSprintLeaderboardService } from '../community/sprint-leaderboard-api';
import { getCommunityIdentity, setLocalHandle } from '../community/host-bridge';
import { COMMUNITY_LIMITS } from '../community/types';
import type {
  SprintLeaderboardBoard,
  SprintLeaderboardEntry,
} from '../community/sprint-leaderboard-types';
import { DEFAULT_CAMPAIGN_ID, type CampaignId } from '../sim/campaigns';
import { getLevel, levelsForCampaign, type MountainPosterTheme } from '../sim/level';
import { ALL_POWERS, type PowerKind } from '../sim/powers';
import { caseNumberForLevel } from '../sim/progression';
import { getPowerMeta } from './power-meta';
import {
  courseRevision,
  formatSprintTime,
  isCurrentCourseRevision,
  sprintMedalForTime,
  type SprintMedal,
  type SprintRecord,
} from './run-records';
import './sprint-leaderboard.css';

export interface SprintLeaderboardViewHooks {
  onBack: () => void;
  onSprintMountain: (levelId: string) => void;
  getSprintBest?: (levelId: string) => SprintRecord | null;
  isLevelUnlocked?: (levelId: string) => boolean;
  isSprintUnlocked?: (levelId: string) => boolean;
  onCue?: (cue: 'paper' | 'start' | 'stamp') => void;
}

const TOP_LIMIT = 25;
const VALID_POWERS: ReadonlySet<string> = new Set<string>(ALL_POWERS);

const STOPWATCH_SVG =
  `<svg class="sl-clock-icon" viewBox="0 0 36 36" aria-hidden="true" fill="none">` +
  `<path d="M14 5h8M18 5v3" stroke="#151930" stroke-width="2.6" stroke-linecap="round"/>` +
  `<path d="M6 15c-3.2-1.2-4.4 1.2-2.7 3 1.2 1.2 2.8 1 4 .4" fill="#fffdf5" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>` +
  `<path d="M30 15c3.2-1.2 4.4 1.2 2.7 3-1.2 1.2-2.8 1-4 .4" fill="#fffdf5" stroke="#151930" stroke-width="2" stroke-linejoin="round"/>` +
  `<circle cx="18" cy="20" r="11" fill="#ffd859" stroke="#151930" stroke-width="2.6"/>` +
  `<circle cx="18" cy="20" r="7.8" fill="#fffdf5"/>` +
  `<path d="M18 20v-5.2M18 20l4.2 2.2" stroke="#c8372d" stroke-width="2.5" stroke-linecap="round"/>` +
  `<circle cx="18" cy="20" r="1.5" fill="#151930"/>` +
  `</svg>`;

const THEME_ACCENT: Record<MountainPosterTheme, { dot: string; banner: string }> = {
  sunny: { dot: '#7be08a', banner: 'linear-gradient(135deg, #dcfce7 0%, #fef08a 100%)' },
  storm: { dot: '#b6a4f4', banner: 'linear-gradient(135deg, #e9d5ff 0%, #fde68a 100%)' },
  glacier: { dot: '#7dd3fc', banner: 'linear-gradient(135deg, #bae6fd 0%, #a7f3d0 100%)' },
  volcano: { dot: '#fb923c', banner: 'linear-gradient(135deg, #fed7aa 0%, #fecaca 100%)' },
  desert: { dot: '#fcd34d', banner: 'linear-gradient(135deg, #fef08a 0%, #fed7aa 100%)' },
  celestial: { dot: '#fde047', banner: 'linear-gradient(135deg, #fef9c3 0%, #dbeafe 100%)' },
};

function makeEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function medalLabel(medal: SprintMedal): string {
  return medal[0].toUpperCase() + medal.slice(1);
}

interface RailTabUi {
  button: HTMLButtonElement;
  medalEl: HTMLElement;
  timeEl: HTMLElement;
}

export class SprintLeaderboardView {
  readonly backButton: HTMLButtonElement;
  isOpen = false;

  private readonly modePill: HTMLElement;
  private readonly handleBtn: HTMLButtonElement;
  private readonly handleReadOnly: HTMLElement;
  private readonly handleForm: HTMLFormElement;
  private readonly handleInput: HTMLInputElement;
  private readonly tabButtons = new Map<string, RailTabUi>();
  private readonly banner: HTMLElement;
  private readonly bannerCase: HTMLElement;
  private readonly bannerTitle: HTMLElement;
  private readonly bannerQuick: HTMLElement;
  private readonly sprintBtn: HTMLButtonElement;
  private readonly statusBar: HTMLElement;
  private readonly tableHost: HTMLElement;
  private readonly yourRankBar: HTMLElement;
  private readonly sweepCount: HTMLElement;
  private readonly sweepPips: HTMLElement;
  private readonly sweepTotal: HTMLElement;

  private activeCampaignId: CampaignId = DEFAULT_CAMPAIGN_ID;
  private selectedLevelId: string = levelsForCampaign(DEFAULT_CAMPAIGN_ID)[0]?.id ?? 'tutorial';
  private loadSeq = 0;
  private disposed = false;

  private readonly onWindowKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen || this.disposed) return;
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== 'Escape') return;
    if (!this.handleForm.hidden) {
      event.preventDefault();
      event.stopPropagation();
      this.cancelHandleEdit();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.hooks.onBack();
  };

  constructor(private readonly root: HTMLElement, private readonly hooks: SprintLeaderboardViewHooks) {
    this.root.replaceChildren();

    // 1. Single tight Heaven HR header row
    const head = makeEl('div', 'sl-head');
    const headLeft = makeEl('div', 'sl-head-left');
    this.backButton = makeEl('button', 'pause-action sl-back', '← Back');
    this.backButton.type = 'button';
    this.backButton.addEventListener('click', () => this.hooks.onBack());

    const brand = makeEl('div', 'sl-brand');
    const iconWrap = makeEl('span', 'sl-brand-icon');
    iconWrap.innerHTML = STOPWATCH_SVG;
    const titleGroup = makeEl('div', 'sl-title-group');
    titleGroup.appendChild(makeEl('div', 'sl-kicker', 'HEAVEN HR · TIMECLOCK'));
    titleGroup.appendChild(makeEl('h2', 'sl-title', 'Sunset Sprint Standings'));
    brand.append(iconWrap, titleGroup);

    this.modePill = makeEl('span', 'sl-mode-pill', 'Local Board');
    headLeft.append(this.backButton, brand, this.modePill);

    this.handleBtn = makeEl('button', 'sl-handle-btn');
    this.handleBtn.type = 'button';
    this.handleBtn.addEventListener('click', () => this.openHandleEditor());
    this.handleReadOnly = makeEl('span', 'sl-handle-readonly', '');
    this.handleReadOnly.hidden = true;

    this.handleForm = makeEl('form', 'sl-handle-form');
    this.handleForm.hidden = true;
    this.handleForm.setAttribute('aria-label', 'Edit leaderboard handle');
    this.handleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.saveHandleEdit();
    });
    this.handleForm.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.cancelHandleEdit();
    });
    this.handleInput = makeEl('input', 'sl-handle-input');
    this.handleInput.type = 'text';
    this.handleInput.maxLength = COMMUNITY_LIMITS.maxHandleLength;
    this.handleInput.placeholder = 'Handle (2–24 chars)';
    this.handleInput.setAttribute('aria-label', 'Leaderboard handle');
    this.handleInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        this.saveHandleEdit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.cancelHandleEdit();
      }
    });
    const handleSave = makeEl('button', 'sl-btn sl-btn-gold sl-handle-save', 'Save');
    handleSave.type = 'button';
    handleSave.addEventListener('click', () => this.saveHandleEdit());
    const handleCancel = makeEl('button', 'sl-btn sl-btn-secondary sl-handle-cancel', 'Cancel');
    handleCancel.type = 'button';
    handleCancel.addEventListener('click', () => this.cancelHandleEdit());
    this.handleForm.append(this.handleInput, handleSave, handleCancel);

    const handleWrap = makeEl('div', 'sl-handle-wrap');
    handleWrap.append(this.handleBtn, this.handleReadOnly, this.handleForm);
    head.append(headLeft, handleWrap);

    // 2. Two-column zero-scroll body: Left 6-Peak Rail + Sweep Card | Right Peak Punch-Card
    const body = makeEl('div', 'sl-body');

    const railCol = makeEl('div', 'sl-rail-col');
    const rail = makeEl('div', 'sl-rail');
    rail.setAttribute('role', 'tablist');
    rail.setAttribute('aria-label', 'Mountains');
    const campaignLevels = levelsForCampaign(this.activeCampaignId);
    for (const entry of campaignLevels) {
      const tab = makeEl('button', 'sl-tab');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.dataset.level = entry.id;

      const left = makeEl('span', 'sl-tab-left');
      const dot = makeEl('span', 'sl-tab-dot');
      dot.style.background = (THEME_ACCENT[entry.posterTheme] ?? THEME_ACCENT.sunny).dot;
      const labels = makeEl('span', 'sl-tab-labels');
      labels.appendChild(makeEl('span', 'sl-tab-case', caseNumberForLevel(entry.id) ?? entry.badge ?? 'CASE'));
      labels.appendChild(makeEl('span', 'sl-tab-name', entry.name));
      left.append(dot, labels);

      const right = makeEl('span', 'sl-tab-right');
      const medalEl = makeEl('span', 'sl-tab-medal is-none', '—');
      const timeEl = makeEl('span', 'sl-tab-time', 'No time');
      right.append(medalEl, timeEl);

      tab.append(left, right);
      tab.addEventListener('click', () => this.selectLevel(entry.id, true));
      this.tabButtons.set(entry.id, { button: tab, medalEl, timeEl });
      rail.appendChild(tab);
    }

    const sweepCard = makeEl('div', 'sl-sweep-card');
    const sweepTop = makeEl('div', 'sl-sweep-top');
    sweepTop.appendChild(makeEl('span', 'sl-sweep-label', 'Official Sweep'));
    this.sweepCount = makeEl('span', 'sl-sweep-count', `0/${campaignLevels.length}`);
    sweepTop.appendChild(this.sweepCount);
    this.sweepPips = makeEl('div', 'sl-sweep-pips');
    this.sweepTotal = makeEl('div', 'sl-sweep-total', 'Set times on all peaks for Shift Total');
    sweepCard.append(sweepTop, this.sweepPips, this.sweepTotal);
    railCol.append(rail, sweepCard);

    const main = makeEl('div', 'sl-main');

    // Biome-tinted Peak Banner with integrated Sprint Peak button
    this.banner = makeEl('div', 'sl-banner');
    const bannerInfo = makeEl('div', 'sl-banner-info');
    const bannerTop = makeEl('div', 'sl-banner-top');
    this.bannerCase = makeEl('span', 'sl-banner-case', 'CASE #001');
    this.bannerTitle = makeEl('h3', 'sl-banner-title', 'Sunny Foothills');
    bannerTop.append(this.bannerCase, this.bannerTitle);
    this.bannerQuick = makeEl('div', 'sl-banner-quick', '');
    this.bannerQuick.setAttribute('aria-live', 'polite');
    bannerInfo.append(bannerTop, this.bannerQuick);

    this.sprintBtn = makeEl('button', 'sl-sprint-btn', 'Sprint Peak →');
    this.sprintBtn.type = 'button';
    this.sprintBtn.addEventListener('click', () => {
      if (this.sprintBtn.disabled) return;
      this.hooks.onCue?.('start');
      this.hooks.onSprintMountain(this.selectedLevelId);
    });
    this.banner.append(bannerInfo, this.sprintBtn);

    const scroll = makeEl('div', 'sl-scroll');
    this.statusBar = makeEl('div', 'sl-status', '');
    this.statusBar.hidden = true;
    this.tableHost = makeEl('div', 'sl-ledger');
    this.yourRankBar = makeEl('div', 'sl-your-rank');
    this.yourRankBar.hidden = true;
    scroll.append(this.statusBar, this.tableHost, this.yourRankBar);

    main.append(this.banner, scroll);
    body.append(railCol, main);
    this.root.append(head, body);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', this.onWindowKeyDown);
    }
    this.syncHeaderMeta();
    this.syncRailPbs();
    this.syncSelectedLevel();
  }

  private syncHeaderMeta(): void {
    const service = getSprintLeaderboardService();
    const remote = service.mode === 'remote';
    this.modePill.textContent = remote ? 'Global Board' : 'Local Board';
    this.modePill.classList.toggle('is-remote', remote);
    this.modePill.title = remote
      ? 'Connected to live Official Sprint Leaderboard API'
      : 'Offline local file (ready for Cloudflare Pages + D1)';

    const identity = getCommunityIdentity();
    if (identity.isHostedAccount) {
      if (!this.handleForm.hidden) this.closeHandleEditor(false);
      this.handleBtn.hidden = true;
      this.handleReadOnly.hidden = false;
      this.handleReadOnly.textContent = `@${identity.handle} · Account`;
      this.handleReadOnly.title = 'Signed in with your portal account';
    } else {
      this.handleReadOnly.hidden = true;
      this.handleBtn.hidden = false;
      this.handleBtn.textContent = `@${identity.handle} ✎`;
      this.handleBtn.title = 'Click to change your leaderboard handle';
    }
  }

  private syncRailPbs(): void {
    let medaled = 0;
    let cleared = 0;
    let totalMs = 0;
    this.sweepPips.replaceChildren();
    const campaignLevels = levelsForCampaign(this.activeCampaignId);
    for (const entry of campaignLevels) {
      const ui = this.tabButtons.get(entry.id);
      if (!ui) continue;
      const raw = this.hooks.getSprintBest?.(entry.id) ?? null;
      const rev = courseRevision(entry.id);
      const best = raw && isCurrentCourseRevision(raw, rev) ? raw : null;
      const medal = best && entry.sprint ? sprintMedalForTime(best.fastestMs, entry.sprint) : null;
      if (best) {
        cleared += 1;
        totalMs += best.fastestMs;
      }
      if (medal) medaled += 1;
      ui.medalEl.className = `sl-tab-medal ${medal ? `is-${medal}` : 'is-none'}`;
      ui.medalEl.textContent = medal ? medalLabel(medal) : '—';
      ui.timeEl.textContent = best ? formatSprintTime(best.fastestMs) : 'No time';

      const pip = makeEl('span', `sl-sweep-pip ${medal ? `is-${medal}` : 'is-none'}`);
      pip.title = `${entry.name}: ${best ? formatSprintTime(best.fastestMs) : 'No time'}`;
      this.sweepPips.appendChild(pip);
    }
    this.sweepCount.textContent = `${medaled}/${campaignLevels.length} Medals`;
    if (cleared === campaignLevels.length && cleared > 0) {
      this.sweepTotal.textContent = `Full-Shift Total · ${formatSprintTime(totalMs)}`;
    } else if (cleared > 0) {
      this.sweepTotal.textContent = `${cleared}/${campaignLevels.length} peaks filed · ${formatSprintTime(totalMs)}`;
    } else {
      this.sweepTotal.textContent = `File all ${campaignLevels.length} peaks for Shift Total`;
    }
  }

  private openHandleEditor(): void {
    if (getCommunityIdentity().isHostedAccount) return;
    this.handleBtn.hidden = true;
    this.handleForm.hidden = false;
    this.handleInput.value = getCommunityIdentity().handle;
    this.handleInput.removeAttribute('aria-invalid');
    this.handleInput.focus();
    if (typeof this.handleInput.select === 'function') this.handleInput.select();
  }

  /** Cancel the inline handle editor if currently open; returns true if handled. */
  cancelHandleEditIfOpen(): boolean {
    if (this.handleForm.hidden) return false;
    this.cancelHandleEdit();
    return true;
  }

  private cancelHandleEdit(): void {
    this.closeHandleEditor(true);
  }

  private closeHandleEditor(returnFocus: boolean): void {
    this.handleInput.value = '';
    this.handleInput.removeAttribute('aria-invalid');
    this.handleForm.hidden = true;
    this.handleBtn.hidden = false;
    if (returnFocus) this.handleBtn.focus();
  }

  private saveHandleEdit(): void {
    const identity = getCommunityIdentity();
    if (identity.isHostedAccount) {
      this.closeHandleEditor(false);
      return;
    }
    const next = this.handleInput.value;
    const saved = setLocalHandle(next);
    if (saved === identity.handle && next.trim() !== identity.handle) {
      this.flashStatus('Handle must be at least 2 characters.', true);
      this.handleInput.setAttribute('aria-invalid', 'true');
      this.handleInput.focus();
      return;
    }
    this.closeHandleEditor(true);
    this.syncHeaderMeta();
    this.hooks.onCue?.('paper');
    void this.refresh().then(() => {
      if (this.isOpen) this.flashStatus(`Handle updated to @${saved}.`);
    });
  }

  private flashStatus(message: string, isError = false): void {
    this.statusBar.hidden = false;
    this.statusBar.classList.toggle('is-error', isError);
    this.statusBar.textContent = message;
  }

  private selectLevel(levelId: string, userInitiated = false): void {
    if (!this.tabButtons.has(levelId) || !getLevel(levelId)) return;
    const changed = this.selectedLevelId !== levelId;
    this.selectedLevelId = levelId;
    this.syncSelectedLevel();
    if (userInitiated && changed) {
      this.hooks.onCue?.('paper');
      if (this.isOpen) void this.refresh();
    }
  }

  private syncSelectedLevel(myEntry?: SprintLeaderboardEntry | null): void {
    for (const [levelId, ui] of this.tabButtons) {
      const active = levelId === this.selectedLevelId;
      ui.button.classList.toggle('is-active', active);
      ui.button.setAttribute('aria-selected', String(active));
    }
    const entry = getLevel(this.selectedLevelId);
    const theme = entry ? (THEME_ACCENT[entry.posterTheme] ?? THEME_ACCENT.sunny) : THEME_ACCENT.sunny;
    this.banner.style.background = theme.banner;
    this.bannerCase.textContent = caseNumberForLevel(this.selectedLevelId) ?? entry?.badge ?? 'CASE';
    this.bannerTitle.textContent = entry?.name ?? this.selectedLevelId;

    const targets = entry?.sprint;
    if (myEntry) {
      const medalText = myEntry.medal ? ` · ${medalLabel(myEntry.medal)}` : '';
      let gapText = '';
      if (targets) {
        const deityMs = Math.round(targets.deitySeconds * 1000);
        if (myEntry.timeMs <= deityMs) {
          gapText = ' · Deity pace!';
        } else {
          gapText = ` · ${((myEntry.timeMs - deityMs) / 1000).toFixed(2)}s to Deity`;
        }
      }
      this.bannerQuick.textContent = `Your PB: ${formatSprintTime(myEntry.timeMs)}${medalText}${gapText}`;
    } else if (targets) {
      this.bannerQuick.textContent = `No Official Sprint time yet — beat ${formatSprintTime(targets.bronzeSeconds * 1000)} for Bronze!`;
    } else {
      this.bannerQuick.textContent = 'Official 1-Life Sunset Sprint';
    }

    const levelLocked = this.hooks.isLevelUnlocked ? !this.hooks.isLevelUnlocked(this.selectedLevelId) : false;
    const sprintLocked = this.hooks.isSprintUnlocked ? !this.hooks.isSprintUnlocked(this.selectedLevelId) : false;
    this.sprintBtn.disabled = levelLocked || sprintLocked;
    this.sprintBtn.textContent = levelLocked
      ? 'Mountain Locked'
      : sprintLocked
        ? 'Clear Casual First'
        : 'Sprint Peak →';
    this.sprintBtn.title = levelLocked
      ? 'Clear earlier mountains to unlock this one.'
      : sprintLocked
        ? 'Clear this mountain in Casual to unlock Sunset Sprint.'
        : 'Start Official Sunset Sprint on this mountain';
  }

  show(levelId?: string): void {
    this.isOpen = true;
    this.closeHandleEditor(false);
    this.statusBar.hidden = true;
    if (levelId && this.tabButtons.has(levelId) && getLevel(levelId)) this.selectedLevelId = levelId;
    this.syncHeaderMeta();
    this.syncRailPbs();
    this.syncSelectedLevel();
    void this.refresh();
  }

  close(): void {
    this.isOpen = false;
    this.loadSeq++;
    this.closeHandleEditor(false);
    this.statusBar.hidden = true;
  }

  dispose(): void {
    this.disposed = true;
    this.close();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('keydown', this.onWindowKeyDown);
    }
    this.root.replaceChildren();
  }

  private async refresh(): Promise<void> {
    const seq = ++this.loadSeq;
    const levelId = this.selectedLevelId;
    const revision = courseRevision(levelId);
    this.statusBar.hidden = true;
    this.yourRankBar.hidden = true;
    this.yourRankBar.replaceChildren();
    this.tableHost.replaceChildren(makeEl('div', 'sl-empty', 'Loading timeclock ledger…'));
    try {
      const board = await getSprintLeaderboardService().getBoard(levelId, revision, TOP_LIMIT);
      if (seq !== this.loadSeq || this.disposed) return;
      this.renderBoard(board);
    } catch (err) {
      if (seq !== this.loadSeq || this.disposed) return;
      const message = err instanceof Error ? err.message : 'Could not load the leaderboard.';
      const box = makeEl('div', 'sl-empty is-error');
      box.appendChild(makeEl('p', '', message));
      const retry = makeEl('button', 'sl-btn sl-btn-secondary', 'Retry');
      retry.type = 'button';
      retry.addEventListener('click', () => void this.refresh());
      box.appendChild(retry);
      this.tableHost.replaceChildren(box);
    }
  }

  private renderBoard(board: SprintLeaderboardBoard): void {
    this.tableHost.replaceChildren();
    this.syncSelectedLevel(board.myEntry);

    // Filter out synthetic benchmark rows — we render medal targets as speedrun Par-Line Dividers instead.
    const runners = board.entries.filter((entry) => !entry.isBenchmark).slice(0, TOP_LIMIT);
    const level = getLevel(board.levelId);
    const targets = level?.sprint;

    type LedgerItem =
      | { kind: 'runner'; sortMs: number; rank: number; entry: SprintLeaderboardEntry }
      | { kind: 'par'; sortMs: number; medal: SprintMedal; label: string; timeMs: number };

    const items: LedgerItem[] = runners.map((entry, idx) => ({
      kind: 'runner',
      sortMs: entry.timeMs,
      rank: board.mode === 'remote' ? entry.rank : idx + 1,
      entry,
    }));

    if (targets) {
      const pars: ReadonlyArray<{ medal: SprintMedal; label: string; seconds: number }> = [
        { medal: 'deity', label: 'Deity Par', seconds: targets.deitySeconds },
        { medal: 'gold', label: 'Gold Par', seconds: targets.goldSeconds },
        { medal: 'silver', label: 'Silver Par', seconds: targets.silverSeconds },
        { medal: 'bronze', label: 'Bronze Par', seconds: targets.bronzeSeconds },
      ];
      for (const par of pars) {
        if (!Number.isFinite(par.seconds) || par.seconds <= 0) continue;
        const ms = Math.round(par.seconds * 1000);
        // Place par lines right after any run that beats or ties that par.
        items.push({ kind: 'par', sortMs: ms + 0.5, medal: par.medal, label: par.label, timeMs: ms });
      }
    }

    items.sort((a, b) => a.sortMs - b.sortMs);

    if (runners.length === 0) {
      const hint = makeEl(
        'div',
        'sl-empty-hint',
        'No Official Sprint times filed yet — beat a Par Line below to claim #1!',
      );
      this.tableHost.appendChild(hint);
    }

    for (const item of items) {
      if (item.kind === 'par') {
        const line = makeEl('div', `sl-par-line is-${item.medal}`);
        line.appendChild(makeEl('span', 'sl-par-label', item.label));
        line.appendChild(makeEl('span', 'sl-par-rule'));
        line.appendChild(makeEl('span', 'sl-par-time', formatSprintTime(item.timeMs)));
        this.tableHost.appendChild(line);
      } else {
        this.tableHost.appendChild(this.buildRunnerRow(item.entry, item.rank));
      }
    }

    const seedLabel = targets?.seed !== undefined ? `Seed #${targets.seed}` : 'Canonical Seed';
    const foot = makeEl(
      'div',
      'sl-ledger-foot',
      `Official 1-Life Rules · ${seedLabel} · Replay Verified`,
    );
    this.tableHost.appendChild(foot);

    this.renderYourRank(board, runners);
  }

  private buildRunnerRow(entry: SprintLeaderboardEntry, displayRank: number): HTMLElement {
    const row = makeEl('div', 'sl-runner');
    if (entry.isMine) row.classList.add('is-mine');

    const left = makeEl('div', 'sl-runner-left');
    const rankClass =
      displayRank === 1 ? 'is-r1' : displayRank === 2 ? 'is-r2' : displayRank === 3 ? 'is-r3' : '';
    left.appendChild(makeEl('span', `sl-rank-badge ${rankClass}`.trim(), `#${displayRank}`));
    left.appendChild(makeEl('span', 'sl-handle', entry.handle));
    if (entry.isMine) left.appendChild(makeEl('span', 'sl-pill is-you', 'YOU'));

    const right = makeEl('div', 'sl-runner-right');
    right.appendChild(makeEl('span', 'sl-time', formatSprintTime(entry.timeMs)));
    const medal = makeEl(
      'span',
      `sl-medal ${entry.medal ? `is-${entry.medal}` : 'is-none'}`,
      entry.medal ? medalLabel(entry.medal) : '—',
    );
    right.appendChild(medal);
    right.appendChild(this.loadoutKit(entry.loadout));

    row.append(left, right);
    return row;
  }

  private loadoutKit(loadout: unknown): HTMLElement {
    const kit = makeEl('span', 'sl-kit');
    const valid = Array.isArray(loadout)
      ? loadout.filter((kind): kind is PowerKind => typeof kind === 'string' && VALID_POWERS.has(kind))
      : [];
    if (valid.length === 0) {
      kit.appendChild(makeEl('span', 'sl-kit-empty', '—'));
      return kit;
    }
    for (const kind of valid) {
      const meta = getPowerMeta(kind);
      const chip = makeEl('span', 'sl-power');
      chip.title = meta.label;
      chip.setAttribute('aria-label', meta.label);
      chip.innerHTML = meta.icon();
      kit.appendChild(chip);
    }
    return kit;
  }

  private renderYourRank(board: SprintLeaderboardBoard, shown: readonly SprintLeaderboardEntry[]): void {
    const my = board.myEntry;
    const visible = my ? shown.some((entry) => entry.isMine || entry.rank === my.rank) : false;
    // Only pin the bottom bar when the player has a rank outside Top 25 (when unranked, the Peak Banner already invites them).
    if (!my || visible) {
      this.yourRankBar.hidden = true;
      this.yourRankBar.replaceChildren();
      return;
    }
    this.yourRankBar.hidden = false;
    this.yourRankBar.replaceChildren();
    this.yourRankBar.appendChild(makeEl('b', 'sl-your-rank-label', 'Your Rank'));
    this.yourRankBar.appendChild(makeEl('span', 'sl-rank-badge', `#${my.rank}`));
    const handle = makeEl('span', 'sl-runner-left');
    handle.appendChild(makeEl('span', 'sl-handle', my.handle));
    if (my.isMine) handle.appendChild(makeEl('span', 'sl-pill is-you', 'YOU'));
    this.yourRankBar.appendChild(handle);
    this.yourRankBar.appendChild(makeEl('span', 'sl-time', formatSprintTime(my.timeMs)));
    this.yourRankBar.appendChild(
      makeEl('span', `sl-medal ${my.medal ? `is-${my.medal}` : 'is-none'}`, my.medal ? medalLabel(my.medal) : '—'),
    );
    this.yourRankBar.appendChild(this.loadoutKit(my.loadout));
  }
}
