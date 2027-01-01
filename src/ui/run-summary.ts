import { saveSummitPhoto } from './summit-photos';
import type { CoopInputConfig } from './coop-input';
import { getModeUiPolicy } from './mode-ui-policy';
import { MODE_CAPABILITIES } from '../sim/game-mode';
import { getLevel } from '../sim/level';
import {
  CITATIONS,
  type CitationId,
  type ChronoSkinId,
  type ClimbStarPayout,
  type GarySkinId,
  type PromotionEvent,
  type ShrineMonumentId,
} from '../sim/citations';
import { selectJanetComment } from '../sim/story-state';
import type { AffordableItemSummary, LockerFocusTarget } from './campaign-cta';
import { rankBadge, rankMeter } from './title-art';
import { type HrRankDef, type NextRankProgress, caseNumberForLevel } from '../sim/progression';
import type { AuditorRoundResult } from '../sim/auditor-shift';
import type { FriendRoundResult } from '../sim/friend-mode';
import type { Sim } from '../sim/sim';
import { activeChallenges } from './challenges';
import { clearSprintGhosts } from './sprint-ghost';
import { clearLocalSprintLeaderboard } from '../community/sprint-leaderboard-local';
import {
  COURSE_REVISION,
  SPRINT_BESTS_KEY,
  courseRevision,
  isCurrentCourseRevision,
  performanceReview,
  formatClimbTime,
  tallyDeaths,
  updateRecords,
  type RecordsByLevel,
  type RunRecords,
  type SprintRecord,
  type SprintRecordsByLevel,
} from './run-records';
import {
  BESTS_KEY,
  CAMERA_ICON,
  escapeHtml,
  folderChrome,
  pantheonStamps,
  readAllBests,
  readAllSprintBests,
  skillRecap,
  value,
} from './run-summary/helpers';
import { renderRewardsSummary } from './run-summary/rewards-summary';
import {
  auditorShiftChangeHtml,
  auditorVerdictHtml,
  coopBlameReportHtml,
  friendShiftChangeHtml,
  friendVerdictHtml,
} from './run-summary/coop-report';
import {
  renderSprintLeaderboardBar,
  showSprint as renderSprintView,
  type SprintLeaderboardSummaryState,
} from './run-summary/sprint-summary';

export { BESTS_KEY };
export type { SprintLeaderboardSummaryState };

export interface RunCompletionMeta {
  isFirstCampaignClear?: boolean;
  newlyAffordable?: readonly AffordableItemSummary[];
}

export interface RunSummaryHooks {
  onEquipSkin: (skinId: GarySkinId) => boolean;
  getEquippedChrono?: () => ChronoSkinId;
  onEquipChrono?: (id: ChronoSkinId) => boolean;
  onEquipShrine?: (shrineId: ShrineMonumentId) => boolean;
  onOpenWardrobe: (focus?: LockerFocusTarget) => void;
  onOpenCareer?: (focus?: LockerFocusTarget) => void;
  onTakeAssignment?: (levelId: string) => void;
  onViewSprintLeaderboard?: (levelId: string) => void;
  getProgress?: () => { rank: HrRankDef; next: NextRankProgress | null };
  onCue?: (cue: 'paper' | 'stamp') => void;
  onLayoutChange?: () => void;
  getEquippedSkin?: () => GarySkinId;
  getEquippedShrine?: () => ShrineMonumentId;
}

export class RunSummary {
  private pages?: HTMLElement;

  private bestsByLevel: RecordsByLevel = {};
  private sprintBestsByLevel: SprintRecordsByLevel = {};
  private latestUnlocks: CitationId[] = [];
  private latestStipend: ClimbStarPayout | null = null;
  private latestPromotions: PromotionEvent[] = [];
  private latestCompletion: RunCompletionMeta = {};
  private promotionBanner: HTMLElement | null = null;
  private assignmentCard: HTMLElement | null = null;
  private earnedStrip: HTMLElement | null = null;
  private affordableStrip: HTMLElement | null = null;
  private stipendStrip: HTMLElement | null = null;
  private unlockStrip: HTMLElement | null = null;
  private selectPage: ((page: string, userInitiated?: boolean) => void) | null = null;
  private equipButtons: Array<{ skinId: GarySkinId; button: HTMLButtonElement }> = [];
  private chronoEquipButtons = new Map<ChronoSkinId, HTMLButtonElement>();
  private shrineEquipButtons: Array<{ shrineId: ShrineMonumentId; button: HTMLButtonElement }> = [];
  private sprintLeaderboardState: SprintLeaderboardSummaryState | null = null;
  private sprintLeaderboardBar: HTMLElement | null = null;
  private currentSummaryLevelId: string | null = null;
  private currentSprintOfficial = false;
  private summaryKind: 'solo' | 'local-mp' | 'custom' = 'solo';

  constructor(private root: HTMLElement, private hooks: RunSummaryHooks = {
    onEquipSkin: () => false,
    onOpenWardrobe: () => {},
  }) {}

  attachPages(nav: HTMLElement) {
    this.pages = nav;
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Climb review');
  }

  private refreshPages() {
    if (!this.pages) return;
    const nav = this.pages;
    nav.replaceChildren();
    const buttons = new Map<string, HTMLButtonElement>();
    const select = (page: string, userInitiated = false) => {
      const changed = this.root.dataset.page !== page;
      this.root.dataset.page = page;
      if (this.root.parentElement) this.root.parentElement.scrollTop = 0;
      for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(key === page));
      if (userInitiated && changed) this.hooks.onCue?.('paper');
      this.hooks.onLayoutChange?.();
    };
    this.selectPage = select;
    const add = (page: string, label: string) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.review = page;
      button.addEventListener('click', () => select(page, true));
      buttons.set(page, button);
      nav.appendChild(button);
    };
    add('summit', 'Results');
    const label = this.latestUnlocks.length ? `Rewards (${this.latestUnlocks.length})` : 'Rewards';
    if (this.promotionBanner || this.stipendStrip || this.unlockStrip || this.affordableStrip) add('pay', label);
    add('log', 'Report');
    // Tabs live on the edge of the right-hand form, so they re-attach each time the form is rebuilt.
    const form = this.root.querySelector?.('.folder-form');
    if (form && nav.parentElement !== form) form.prepend(nav);
    select('summit');
  }

  setLatestUnlocks(
    ids: readonly CitationId[],
    stipend?: ClimbStarPayout | null,
    promotions?: readonly PromotionEvent[],
    meta?: RunCompletionMeta,
  ) {
    if (this.summaryKind !== 'solo') return;
    this.latestUnlocks = [...ids];
    if (stipend !== undefined) this.latestStipend = stipend;
    if (promotions !== undefined) this.latestPromotions = [...promotions];
    if (meta !== undefined) this.latestCompletion = meta;
    this.renderLatestUnlocks();
  }

  setLatestStipend(stipend: ClimbStarPayout | null) {
    if (this.summaryKind !== 'solo') return;
    this.latestStipend = stipend;
    this.renderLatestUnlocks();
  }

  syncEquippedSkin(equippedSkin: GarySkinId) {
    for (const { skinId, button } of this.equipButtons) {
      const equipped = skinId === equippedSkin;
      button.textContent = equipped ? 'Equipped ✓' : 'Equip';
      button.disabled = equipped;
    }
  }

  syncEquippedChrono(id: ChronoSkinId) {
    for (const [skin, button] of this.chronoEquipButtons) {
      button.disabled = skin === id;
      button.textContent = button.disabled ? 'Equipped ✓' : 'Equip';
    }
  }

  syncEquippedShrine(equippedShrine: ShrineMonumentId) {
    for (const { shrineId, button } of this.shrineEquipButtons) {
      const equipped = shrineId === equippedShrine;
      button.textContent = equipped ? 'Equipped ✓' : 'Equip';
      button.disabled = equipped;
    }
  }

  clearBests() {
    this.bestsByLevel = {};
    this.sprintBestsByLevel = {};
    try {
      localStorage.removeItem(BESTS_KEY);
      localStorage.removeItem(SPRINT_BESTS_KEY);
    } catch {
      // Ignore storage errors when storage is unavailable.
    }
    clearLocalSprintLeaderboard();
    clearSprintGhosts();
  }

  private isVisibleRecord(record: { courseRevision?: number } | null | undefined, levelId: string): boolean {
    if (!record) return false;
    const rev = courseRevision(levelId);
    if (rev > COURSE_REVISION) return isCurrentCourseRevision(record, rev);
    return record.courseRevision === undefined || record.courseRevision === rev;
  }

  getAllBests(): RecordsByLevel {
    this.bestsByLevel = this.readAllBests();
    const bests: RecordsByLevel = {};
    for (const [levelId, record] of Object.entries(this.bestsByLevel)) {
      if (this.isVisibleRecord(record, levelId)) bests[levelId] = record;
    }
    return bests;
  }

  getBest(levelId: string): RunRecords | null {
    this.bestsByLevel = this.readAllBests();
    const record = this.bestsByLevel[levelId];
    if (!this.isVisibleRecord(record, levelId)) return null;
    return record ?? null;
  }

  getAllSprintBests(): SprintRecordsByLevel {
    this.sprintBestsByLevel = this.readAllSprintBests();
    const bests: SprintRecordsByLevel = {};
    for (const [levelId, record] of Object.entries(this.sprintBestsByLevel)) {
      if (this.isVisibleRecord(record, levelId)) bests[levelId] = record;
    }
    return bests;
  }

  getSprintBest(levelId: string): SprintRecord | null {
    this.sprintBestsByLevel = this.readAllSprintBests();
    const record = this.sprintBestsByLevel[levelId];
    if (!this.isVisibleRecord(record, levelId)) return null;
    return record ?? null;
  }

  // Copy the winning frame before WebGL clears its drawing buffer.
  capture(source: HTMLCanvasElement, head: { x: number; y: number }, firstClearId?: string) {
    const photo = this.root.querySelector('canvas');
    if (!photo) return;
    if (photo.parentElement) {
      this.root.classList.remove('skip-reveal');
      const save = document.createElement('button');
      save.className = 'save-photo';
      save.type = 'button';
      save.title = 'Save photo';
      save.setAttribute('aria-label', 'Save photo');
      save.innerHTML = CAMERA_ICON;
      save.onclick = () => {
        const link = document.createElement('a');
        link.download = 'gary-summit.png';
        link.href = photo.toDataURL('image/png');
        link.click();
      };
      photo.parentElement.appendChild(save);
      if (this.summaryKind === 'solo') this.renderShift();
    }
    const ctx = photo.getContext('2d');
    const rect = source.getBoundingClientRect();
    const w = Math.min(source.width, source.height * 0.7);
    const h = w * photo.height / photo.width;
    const x = (head.x - rect.left) * source.width / rect.width;
    const y = (head.y - rect.top) * source.height / rect.height;
    if (!ctx || !Number.isFinite(x) || !Number.isFinite(y) || w <= 0) return;
    ctx.drawImage(source,
      Math.max(0, Math.min(source.width - w, x - w / 2)),
      Math.max(0, Math.min(source.height - h, y - h * 0.42)),
      w, h, 0, 0, photo.width, photo.height);
    if (firstClearId) saveSummitPhoto(firstClearId, photo);
  }

  private renderShift() {
    const progress = this.hooks.getProgress?.();
    if (!progress) return;
    const { rank, next } = progress;
    const stars = (this.latestStipend?.total ?? 0)
      + this.latestPromotions.reduce((total, event) => total + event.bonusStars, 0)
      + this.latestUnlocks.reduce((total, id) => total + (CITATIONS.find(c => c.id === id)?.rewardStars ?? 0), 0);
    const strip = document.createElement('section');
    strip.className = 'shift-recap';
    const count = this.latestUnlocks.length;
    strip.innerHTML = `
      <div class="shift-stars${stars ? '' : ' is-unpaid'}">+<span>${stars}</span> <i aria-hidden="true">★</i><small>${count ? `${count} new citation${count === 1 ? '' : 's'}` : stars ? 'Shift pay' : 'Unpaid shift'}</small></div>
      ${rankBadge(rank.rank)}
      <div class="shift-rank">
        <b>${this.latestPromotions.length ? 'Promoted! · ' : ''}${rank.title}</b>
        ${rankMeter(rank.rank, next)}
        <small>${next?.requirement ?? 'Highest rank reached'}</small>
      </div>
      <button>View Career</button>`;
    strip.querySelector('button')!.onclick = () => this.hooks.onOpenCareer?.();
    this.root.appendChild(strip);
    if (stars && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const amount = strip.querySelector('.shift-stars span')!;
      const start = performance.now() + 850;
      const tally = (now: number) => {
        if (!strip.isConnected) return;
        const fraction = this.root.classList.contains('skip-reveal') ? 1 : Math.min(1, Math.max(0, (now - start) / 450));
        amount.textContent = String(Math.round(stars * fraction));
        if (fraction < 1) requestAnimationFrame(tally);
      };
      requestAnimationFrame(tally);
    }
  }

  showCustomReport(sim: Sim, html: string, opts?: { isLocalMp?: boolean }) {
    this.summaryKind = (opts?.isLocalMp ?? sim.modeCapabilities?.isLocalMp) ? 'local-mp' : 'custom';
    this.currentSummaryLevelId = sim.level.id;
    this.currentSprintOfficial = false;
    this.equipButtons = [];
    this.chronoEquipButtons.clear();
    this.shrineEquipButtons = [];
    this.promotionBanner = null;
    this.assignmentCard = null;
    this.earnedStrip = null;
    this.affordableStrip = null;
    this.stipendStrip = null;
    this.unlockStrip = null;
    this.clearSprintLeaderboardBar();
    this.sprintLeaderboardState = null;
    this.pages?.replaceChildren();
    this.root.innerHTML = html;
    this.root.dataset.page = 'summit';
  }

  showAuditorIntermission(sim: Sim, round1: AuditorRoundResult, coopInput?: CoopInputConfig | null) {
    this.showCustomReport(sim, auditorShiftChangeHtml(sim, round1, coopInput), { isLocalMp: true });
  }

  showAuditorVerdict(sim: Sim, round1: AuditorRoundResult, round2: AuditorRoundResult) {
    this.showCustomReport(sim, auditorVerdictHtml(sim, round1, round2), { isLocalMp: true });
  }

  showFriendIntermission(sim: Sim, round1: FriendRoundResult, coopInput?: CoopInputConfig | null) {
    this.showCustomReport(sim, friendShiftChangeHtml(sim, round1, coopInput), { isLocalMp: true });
  }

  showFriendVerdict(sim: Sim, round1: FriendRoundResult, round2: FriendRoundResult) {
    this.showCustomReport(sim, friendVerdictHtml(sim, round1, round2), { isLocalMp: true });
  }

  show(sim: Sim, recordEligible: boolean) {
    // Summary snapshots can carry only the legacy Casual/Sprint traversal format.
    const capabilities = sim.modeCapabilities ?? MODE_CAPABILITIES[sim.mode ?? 'casual'];
    const html = getModeUiPolicy(sim.modeId ?? sim.mode).summaryPresentation?.(sim)?.renderHtml?.(sim);
    if (html !== undefined || capabilities.isLocalMp) {
      this.showCustomReport(sim, html ?? coopBlameReportHtml(sim), { isLocalMp: capabilities.isLocalMp });
      return;
    }
    recordEligible = recordEligible && capabilities.allowsSoloRecords;
    this.summaryKind = 'solo';
    this.currentSummaryLevelId = sim.level.id;
    this.currentSprintOfficial = false;
    this.clearSprintLeaderboardBar();
    if (sim.mode === 'sprint') {
      this.showSprint(sim, recordEligible);
      if (this.currentSprintOfficial && this.sprintLeaderboardState?.levelId === sim.level.id) {
        this.renderSprintLeaderboardBar();
      } else {
        this.sprintLeaderboardState = null;
      }
      this.renderLatestUnlocks();
      return;
    }
    this.sprintLeaderboardState = null;
    const isPractice = !recordEligible;
    const modes = activeChallenges(sim.modifiers);
    recordEligible = recordEligible && modes.length === 0;
    const elapsedMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
    const levelId = sim.level.id;
    this.bestsByLevel = this.readAllBests();
    let bests: RunRecords | null = this.bestsByLevel[levelId] ?? null;
    let newTime = false;
    let newDeaths = false;
    if (recordEligible) {
      const result = updateRecords(bests, elapsedMs, sim.deaths, courseRevision(levelId));
      bests = result.records;
      this.bestsByLevel[levelId] = bests;
      newTime = result.newTime;
      newDeaths = result.newDeaths;
      try {
        localStorage.setItem(BESTS_KEY, JSON.stringify(this.bestsByLevel));
      } catch {
        // Keep the record for this session when storage is unavailable.
      }
    }

    const causes = tallyDeaths(sim.gary.injuries);
    const reviewed = performanceReview(
      { elapsedMs, deaths: sim.deaths, friendlyFireDeaths: sim.friendlyFireDeaths, shrines: sim.shrines.length },
      sim.level.review,
    );
    const verdict = isPractice ? 'Practice · Not for Promotion' : reviewed.verdict;
    const grade = { exemplary: 'A+', cleared: 'A', incident: 'B', workshop: 'C' }[reviewed.shiftTier];
    const badges = reviewed.badges;
    const pantheon = [...new Set(sim.shrines.map((s) => s.to))];
    const topCause = Math.max(1, ...causes.map((c) => c.count));
    const hadPriorBest = Boolean(this.bestsByLevel[levelId]) && !newTime;
    const progress = this.hooks.getProgress?.();
    const janetLine = selectJanetComment({
      deaths: sim.deaths,
      friendlyFireDeaths: sim.friendlyFireDeaths,
      shrines: sim.shrines.length,
      clutchSaves: sim.clutchSaves ?? 0,
      levelId,
      isFirstCampaignClear: this.latestCompletion.isFirstCampaignClear,
      isRepeatClimb: !this.latestCompletion.isFirstCampaignClear && hadPriorBest,
      shiftTier: reviewed.shiftTier,
      elapsedMs,
      fastClear: Boolean(sim.level.review?.speedSeconds && elapsedMs <= sim.level.review.speedSeconds * 1000),
      rank: progress?.rank.rank,
    });
    const stamp = isPractice
      ? `<div class="case-stamp is-ghost"><small>Ungraded</small><span class="case-stamp-big">—</span><small>Practice</small></div>`
      : `<div class="case-stamp"><small>Performance</small><span class="case-stamp-big">${grade}</span><b class="verdict">${verdict}</b></div>`;
    this.root.innerHTML = `
      ${folderChrome(sim)}
      <div class="folder-form" data-code="${escapeHtml(caseNumberForLevel(sim.level.id) ?? 'FIELD REPORT')}">
        <div class="folder-pane" data-pane="summit">
          <div class="report" data-grade="${reviewed.shiftTier}">
            <div class="report-head">
              <div class="report-head-copy">
                ${isPractice ? `<div class="folder-tape"><b class="verdict practice">${verdict}</b></div>` : ''}
                <div class="summit-name">${escapeHtml(sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit')}</div>
                <span class="form-label">Climb time</span>
                <div class="time-row">
                  <div class="big-time">${formatClimbTime(elapsedMs)}</div>
                  ${newTime ? '<span class="time-pill is-best">New best</span>' : ''}
                </div>
                ${recordEligible ? '' : `<small class="form-aside">${modes.join(' + ') || 'Practice'} · Personal bests paused</small>`}
              </div>
              ${stamp}
            </div>
            <dl class="run-values case-tally">
              ${value('Deaths', sim.deaths, newDeaths)}
              ${value('By you', sim.friendlyFireDeaths)}
              ${value('Shrines', sim.shrines.length)}
            </dl>
            <p class="hr-note is-janet" data-janet-review>${escapeHtml(janetLine)} <i>— Janet</i></p>
          </div>
        </div>
        <div class="folder-pane" data-pane="log">
          <span class="form-no">Form 7-C · Incident appendix</span>
          <section class="review-log">
            ${sim.level.caseFile ? `<div class="run-epilogue"><b>Case closed · ${sim.level.caseFile.code}</b><p>${sim.level.caseFile.epilogue}</p></div>` : ''}
            <div class="badges">
              ${badges.map((badge) => `<span>★ ${badge}</span>`).join('') || 'No badges issued. You may appeal in 400 years.'}
            </div>
            <div class="run-details">
              <div>
                <h2>Personal bests</h2>
                ${bests ? `<dl class="run-values">
                  ${value('Fastest climb', formatClimbTime(bests.fastestMs), newTime)}
                  ${value('Fewest deaths', bests.fewestDeaths, newDeaths)}
                </dl>` : '<p>Finish a standard climb to set a best.</p>'}
                ${skillRecap(sim)}
                <h2>Gary’s Pantheon</h2>
                ${pantheonStamps(pantheon)}
              </div>
              <div class="run-causes">
                <h2>Deaths by cause</h2>
                ${causes.length ? `<dl class="run-values cause-bars">
                  ${causes.slice(0, 5).map(({ label, count }) => `<div style="--share:${count / topCause}"><dt>${label}</dt><dd>${count}</dd></div>`).join('')}
                </dl>${causes.length > 5 ? `<p>…and ${causes.length - 5} more ways.</p>` : ''}` : '<p>Gary made it in one piece!</p>'}
              </div>
            </div>
          </section>
        </div>
        <div class="folder-pane" data-pane="pay"><span class="form-no">Form 9 · Payroll &amp; citations</span></div>
      </div>`;
    this.renderLatestUnlocks();
  }

  private showSprint(sim: Sim, recordEligible: boolean) {
    const result = renderSprintView(sim, recordEligible, this.readAllSprintBests());
    this.currentSprintOfficial = result.official;
    this.sprintBestsByLevel = result.sprintBests;
    this.root.innerHTML = result.html;
  }

  /** Update the Official Sprint leaderboard badge/handle strip on the live summary. */
  setSprintLeaderboardState(state: SprintLeaderboardSummaryState | null): void {
    this.sprintLeaderboardState = state;
    this.renderSprintLeaderboardBar();
  }

  private clearSprintLeaderboardBar(): void {
    this.sprintLeaderboardBar?.remove();
    this.sprintLeaderboardBar = null;
  }

  private renderSprintLeaderboardBar(): void {
    this.clearSprintLeaderboardBar();
    const bar = renderSprintLeaderboardBar({
      root: this.root,
      state: this.sprintLeaderboardState,
      isOfficial: this.currentSprintOfficial,
      currentLevelId: this.currentSummaryLevelId,
      hooks: this.hooks,
    });
    this.sprintLeaderboardBar = bar;
    if (bar) this.hooks.onLayoutChange?.();
  }

  private renderLatestUnlocks() {
    if (this.summaryKind !== 'solo') return;
    this.renderRewards();
    this.refreshPages();
  }

  private renderRewards() {
    const result = renderRewardsSummary({
      root: this.root,
      latestUnlocks: this.latestUnlocks,
      latestStipend: this.latestStipend,
      latestPromotions: this.latestPromotions,
      completion: this.latestCompletion,
      hooks: this.hooks,
      mounted: {
        promotionBanner: this.promotionBanner,
        assignmentCard: this.assignmentCard,
        earnedStrip: this.earnedStrip,
        affordableStrip: this.affordableStrip,
        stipendStrip: this.stipendStrip,
        unlockStrip: this.unlockStrip,
      },
      equipButtons: this.equipButtons,
      chronoEquipButtons: this.chronoEquipButtons,
      shrineEquipButtons: this.shrineEquipButtons,
      selectPage: (page, userInitiated) => this.selectPage?.(page, userInitiated),
      syncEquippedSkin: (skinId) => this.syncEquippedSkin(skinId),
      syncEquippedChrono: (id) => this.syncEquippedChrono(id),
      syncEquippedShrine: (shrineId) => this.syncEquippedShrine(shrineId),
    });
    this.promotionBanner = result.promotionBanner;
    this.assignmentCard = result.assignmentCard;
    this.earnedStrip = result.earnedStrip;
    this.affordableStrip = result.affordableStrip;
    this.stipendStrip = result.stipendStrip;
    this.unlockStrip = result.unlockStrip;
  }

  private readAllBests(): RecordsByLevel {
    return readAllBests(this.bestsByLevel);
  }

  private readAllSprintBests(): SprintRecordsByLevel {
    return readAllSprintBests(this.sprintBestsByLevel);
  }
}
