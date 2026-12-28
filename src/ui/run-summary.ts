import { saveSummitPhoto } from './summit-photos';
import { getCommunityIdentity, setLocalHandle } from '../community/host-bridge';
import { COMMUNITY_LIMITS } from '../community/types';
import type { SprintSubmitResult } from '../community/sprint-leaderboard-types';
import { getLevel, type SprintSplitDef } from '../sim/level';
import {
  CITATIONS,
  CHRONO_SKINS,
  SHRINE_MONUMENTS,
  citationTrophyLabel,
  type CitationId,
  type ChronoSkinId,
  type ClimbStarPayout,
  type GarySkinId,
  type PromotionEvent,
  type ShrineMonumentId,
} from '../sim/citations';
import type { PowerKind, SpotPowerKind } from '../sim/powers';
import { selectJanetComment } from '../sim/story-state';
import { GARY_SKIN_META } from '../sim/gary-skin-meta';
import type { AffordableItemSummary, LockerFocusTarget } from './campaign-cta';
import { renderChronoSkinIcon, renderShrineIcon, renderSkinTileIcon } from './wardrobe-icons';
import { rankBadge, rankMeter } from './title-art';
import { renderLevelPoster } from './level-posters';
import { icon } from './art';
import { type HrRankDef, type NextRankProgress, HR_RANKS, caseNumberForLevel } from '../sim/progression';
import type { Sim } from '../sim/sim';
import { pickLine, SUMMIT } from '../sim/lines';
import { countActiveModifiers } from '../sim/modifiers';
import { activeBonusChallenges, activeChallenges } from './challenges';
import { loadoutMeta } from './power-meta';
import { saveSprintGhost, clearSprintGhosts } from './sprint-ghost';
import {
  SPRINT_BESTS_KEY,
  evaluateSplitDelta,
  formatSplitDelta,
  formatSprintTime,
  courseRevision,
  isCurrentCourseRevision,
  nextSprintMedal,
  parseAllSprintRecords,
  performanceReview,
  formatClimbTime,
  parseAllRecords,
  sprintMedalForTime,
  tallyDeaths,
  updateRecords,
  updateSprintRecord,
  type RecordsByLevel,
  type RunRecords,
  type SprintMedal,
  type SprintRecord,
  type SprintRecordsByLevel,
} from './run-records';

export const BESTS_KEY = 'keep-gary-alive:run-records';

export interface RunCompletionMeta {
  isFirstCampaignClear?: boolean;
  newlyAffordable?: readonly AffordableItemSummary[];
}

export type SprintLeaderboardSummaryState =
  | { state: 'pending'; levelId: string }
  | { state: 'success'; levelId: string; result: SprintSubmitResult }
  | { state: 'error'; levelId: string; error: string };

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
    this.latestUnlocks = [...ids];
    if (stipend !== undefined) this.latestStipend = stipend;
    if (promotions !== undefined) this.latestPromotions = [...promotions];
    if (meta !== undefined) this.latestCompletion = meta;
    this.renderLatestUnlocks();
  }

  setLatestStipend(stipend: ClimbStarPayout | null) {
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
    clearSprintGhosts();
  }

  getAllBests(): RecordsByLevel {
    this.bestsByLevel = this.readAllBests();
    const bests = { ...this.bestsByLevel };
    if (!isCurrentCourseRevision(bests['mt-wipeout'], courseRevision('mt-wipeout'))) delete bests['mt-wipeout'];
    return bests;
  }

  getBest(levelId: string): RunRecords | null {
    this.bestsByLevel = this.readAllBests();
    const record = this.bestsByLevel[levelId];
    if (levelId === 'mt-wipeout' && !isCurrentCourseRevision(record, courseRevision(levelId))) return null;
    return record ?? null;
  }

  getAllSprintBests(): SprintRecordsByLevel {
    this.sprintBestsByLevel = this.readAllSprintBests();
    const bests = { ...this.sprintBestsByLevel };
    if (!isCurrentCourseRevision(bests['mt-wipeout'], courseRevision('mt-wipeout'))) delete bests['mt-wipeout'];
    return bests;
  }

  getSprintBest(levelId: string): SprintRecord | null {
    this.sprintBestsByLevel = this.readAllSprintBests();
    const record = this.sprintBestsByLevel[levelId];
    if (levelId === 'mt-wipeout' && !isCurrentCourseRevision(record, courseRevision(levelId))) return null;
    return record ?? null;
  }

  // Copy the winning frame before WebGL clears its drawing buffer.
  capture(source: HTMLCanvasElement, head: { x: number; y: number }, firstClearId?: string) {
    const photo = this.root.querySelector('canvas')!;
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
      this.renderShift();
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

  show(sim: Sim, recordEligible: boolean) {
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
    const elapsedMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
    const targets = sim.level.sprint;
    const modifiers = sim.modifiers ?? {};
    const official =
      recordEligible &&
      Boolean(modifiers.ironGary) &&
      countActiveModifiers(modifiers, true) === 0 &&
      !sim.tainted;
    this.currentSprintOfficial = Boolean(official);
    const medal = targets ? sprintMedalForTime(elapsedMs, targets) : null;
    const peakZeal = Math.max(0, Math.min(1, sim.peakZeal ?? 0));
    const featherLandings = sim.featherLandings ?? 0;
    const miracles = sim.miracles ?? 0;
    const deaths = sim.deaths ?? 0;
    const bonusTags = activeBonusChallenges(modifiers);
    let newPB = false;
    this.sprintBestsByLevel = this.readAllSprintBests();
    const previous = this.sprintBestsByLevel[sim.level.id] ?? null;
    const splitDefs: readonly SprintSplitDef[] = sim.sprintSplits ?? [];
    const splitTimes = [...(sim.sprintSplitTimes ?? [])];
    const splitSegments = [...(sim.sprintSegmentTimes ?? [])];
    const completedSegments = typeof sim.completedSprintSegments === 'function'
      ? sim.completedSprintSegments()
      : [...splitSegments];
    const finalSegment = completedSegments[splitDefs.length]
      ?? (splitTimes.length ? elapsedMs - (splitTimes[splitDefs.length - 1] ?? 0) : elapsedMs);
    const currentSegments = splitDefs.map((_, i) => {
      const time = splitTimes[i];
      if (splitSegments[i] !== undefined) return splitSegments[i];
      if (time === undefined) return 0;
      return time - (splitTimes[i - 1] ?? 0);
    });
    currentSegments.push(finalSegment);

    if (official) {
      const candidate: SprintRecord = { fastestMs: elapsedMs, medal, peakZeal, featherLandings };
      if (Array.isArray(sim.loadout) && sim.loadout.length > 0) {
        candidate.loadout = [...sim.loadout];
      }
      if (splitDefs.length > 0 && splitTimes.length >= splitDefs.length) {
        candidate.splits = splitTimes.slice(0, splitDefs.length);
        candidate.bestSegments = currentSegments.slice(0, splitDefs.length + 1);
      }
      const result = updateSprintRecord(previous, candidate, courseRevision(sim.level.id));
      this.sprintBestsByLevel[sim.level.id] = result.record;
      newPB = result.newBest;
      try {
        localStorage.setItem(SPRINT_BESTS_KEY, JSON.stringify(this.sprintBestsByLevel));
      } catch {
        // Keep the record for this session when storage is unavailable.
      }
      if (newPB && Array.isArray(sim.ghostSamples)) {
        saveSprintGhost(sim.level.id, elapsedMs, sim.ghostSamples);
      }
    }

    const splitsHtml = splitDefs.length > 0
      ? sprintSplitBreakdown(splitDefs, splitTimes, currentSegments, elapsedMs, previous, courseRevision(sim.level.id))
      : '';

    const next = targets ? nextSprintMedal(elapsedMs, targets) : null;
    const nextText = next
      ? `${(next.deltaMs / 1000).toFixed(2)} s to ${medalLabel(next.medal)}`
      : 'Top tier achieved!';
    const unrankedTags: string[] = [];
    if (!modifiers.ironGary) unrankedTags.push('Practice');
    for (const tag of bonusTags) unrankedTags.push(tag);
    const wouldMedal = medal ? `${medalLabel(medal)} pace` : 'No medal pace';
    const unrankedHtml = official
      ? ''
      : `<div class="sprint-unranked">
          <b>Unranked</b>
          ${unrankedTags.map((tag) => `<span class="tag-pill">${tag}</span>`).join('')}
        </div>`;
    const verdictLabel = official
      ? 'Official Sprint'
      : !modifiers.ironGary
        ? 'Unranked · Practice'
        : bonusTags.length
          ? 'Unranked · Modifiers'
          : 'Unranked Sprint';
    const comparison = previous && isCurrentCourseRevision(previous, courseRevision(sim.level.id))
      ? `<div class="race-comparison">${splitDeltaCell(elapsedMs - previous.fastestMs, false)} vs previous best</div>`
      : '';
    const pbHtml = newPB && official ? '<div class="new-pb">New Sprint PB!</div>' : '';
    const kitHtml = Array.isArray(sim.loadout) && sim.loadout.length > 0 ? sprintKitHtml(sim.loadout) : '';
    const medalEmblem = sprintMedalIcon(medal);
    const tierBar = sprintMedalBar(medal, next?.medal ?? null);
    // Unranked runs show the medal as a faded "pace" stamp so it never reads as an awarded medal.
    const stampNote = official ? 'Medal issued' : medal ? 'Pace · not filed' : 'Not filed';
    const medalText = official ? nextText : `${wouldMedal} · No Official Sprint PBs or Medals`;
    const note = !official ? 'unranked' : newPB ? 'pb' : 'official';
    const chips = [
      statChip('Peak Zeal', `${Math.round(peakZeal * 100)}%`, peakZeal <= 0),
      statChip('Feather Landings', featherLandings, featherLandings <= 0),
      statChip('Miracles', miracles, miracles <= 0),
      ...(!modifiers.ironGary ? [statChip('Deaths', deaths, deaths <= 0)] : []),
    ];

    this.root.innerHTML = `
      ${folderChrome(sim)}
      <div class="folder-form" data-code="${official ? 'SPRINT · OFFICIAL' : 'SPRINT · UNRANKED'}">
        <div class="folder-pane" data-pane="summit">
          <div class="report sprint-report">
            <div class="report-head">
              <div class="report-head-copy">
                ${official ? '' : `<div class="folder-tape"><b class="verdict practice">${verdictLabel}</b></div>`}
                <div class="summit-name">${escapeHtml(sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit')}</div>
                <span class="form-label">Final time</span>
                <div class="time-row">
                  <div class="big-time sprint-time">${formatSprintTime(elapsedMs)}</div>
                  ${comparison}${pbHtml}
                </div>
              </div>
              <div class="medal-stamp is-${medal ?? 'none'}${official ? '' : ' is-ghost'}">${medalEmblem}<span class="medal-stamp-label">${medalLabel(medal)}</span><small>${stampNote}</small></div>
            </div>
            <div class="next-medal${official ? '' : ' is-unranked'}">${tierBar}<span class="next-medal-text">${medalText}</span></div>
            ${official ? '<div class="summary-sprint-lb-slot" data-sprint-lb-slot></div>' : ''}
            ${hrNote(note)}
          </div>
        </div>
        <div class="folder-pane" data-pane="log">
          <span class="form-no">Form 7-C · Climb log</span>
          <div class="log-head">${kitHtml}${unrankedHtml}</div>
          ${splitsHtml}
          <section class="review-log">
            <dl class="run-values sprint-stats">${chips.join('')}</dl>
            ${skillRecap(sim)}
            <div class="log-pantheon"><h2>Gary’s Pantheon</h2>${pantheonStamps([...new Set((sim.shrines ?? []).map((s) => s.to))])}</div>
          </section>
        </div>
        <div class="folder-pane" data-pane="pay"><span class="form-no">Form 9 · Payroll &amp; citations</span></div>
      </div>`;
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
    const state = this.sprintLeaderboardState;
    if (!state || !this.currentSprintOfficial || state.levelId !== this.currentSummaryLevelId) return;
    const bar = document.createElement('div');
    bar.className = 'summary-sprint-lb';
    bar.dataset.state = state.state;
    bar.setAttribute('aria-label', 'Official Sprint leaderboard');

    const badge = document.createElement('span');
    badge.className = 'summary-sprint-lb-badge';
    if (state.state === 'pending') {
      badge.textContent = 'Filing Official Sprint time…';
    } else if (state.state === 'error') {
      badge.className = 'summary-sprint-lb-note';
      badge.textContent = 'Leaderboard not updated right now — run saved on this device.';
      bar.title = state.error;
    } else {
      const result = state.result;
      const modeLabel = result.mode === 'remote' ? 'Global' : 'Local';
      if (!result.accepted) {
        badge.className = 'summary-sprint-lb-note';
        badge.textContent = 'Leaderboard did not accept this time.';
      } else if (result.rank !== null) {
        badge.textContent = `Rank #${result.rank} · ${modeLabel} Board${result.newPersonalBest ? ' · New PB!' : ''}`;
      } else {
        badge.textContent = `${modeLabel} Board${result.newPersonalBest ? ' · New PB!' : ''}`;
      }
    }
    bar.appendChild(badge);

    const actions = document.createElement('div');
    actions.className = 'summary-sprint-lb-actions';
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'summary-sprint-lb-view';
    viewBtn.textContent = 'View Leaderboard';
    viewBtn.addEventListener('click', () => {
      this.hooks.onCue?.('paper');
      this.hooks.onViewSprintLeaderboard?.(state.levelId);
    });
    actions.appendChild(viewBtn);
    actions.appendChild(this.buildSprintHandleEditor());
    bar.appendChild(actions);

    const slot = this.root.querySelector?.<HTMLElement>('[data-sprint-lb-slot]');
    const host = slot ?? this.root;
    if (typeof host.appendChild === 'function') host.appendChild(bar);
    this.sprintLeaderboardBar = bar;
    this.hooks.onLayoutChange?.();
  }

  private buildSprintHandleEditor(): HTMLElement {
    const identity = getCommunityIdentity();
    if (identity.isHostedAccount) {
      const readOnly = document.createElement('span');
      readOnly.className = 'summary-sprint-lb-handle is-readonly';
      readOnly.textContent = `@${identity.handle}`;
      readOnly.title = 'Signed in with your portal account';
      return readOnly;
    }
    const wrap = document.createElement('span');
    wrap.className = 'summary-sprint-lb-handle';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'summary-sprint-lb-handle-btn';
    const paint = () => {
      button.textContent = `@${getCommunityIdentity().handle} ✎`;
    };
    paint();
    button.title = 'Click to change your leaderboard handle';

    const form = document.createElement('form');
    form.className = 'summary-sprint-lb-handle-form';
    form.hidden = true;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'summary-sprint-lb-handle-input';
    input.maxLength = COMMUNITY_LIMITS.maxHandleLength;
    input.placeholder = 'Handle (2–24 chars)';
    input.setAttribute('aria-label', 'Leaderboard handle');
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'summary-sprint-lb-save';
    save.textContent = 'Save';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'summary-sprint-lb-cancel';
    cancel.textContent = 'Cancel';

    const close = (returnFocus: boolean) => {
      input.value = '';
      input.removeAttribute('aria-invalid');
      form.hidden = true;
      button.hidden = false;
      if (returnFocus) button.focus();
    };
    const open = () => {
      if (getCommunityIdentity().isHostedAccount) return;
      button.hidden = true;
      form.hidden = false;
      input.value = getCommunityIdentity().handle;
      input.removeAttribute('aria-invalid');
      input.focus();
      if (typeof input.select === 'function') input.select();
    };
    const commit = () => {
      const current = getCommunityIdentity();
      if (current.isHostedAccount) {
        close(false);
        return;
      }
      const next = input.value;
      const saved = setLocalHandle(next);
      if (saved === current.handle && next.trim() !== current.handle) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      close(true);
      paint();
      this.hooks.onCue?.('paper');
    };

    button.addEventListener('click', open);
    save.addEventListener('click', commit);
    cancel.addEventListener('click', () => close(true));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      commit();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    });
    form.append(input, save, cancel);
    wrap.append(button, form);
    return wrap;
  }

  private renderLatestUnlocks() {
    this.renderRewards();
    this.refreshPages();
  }

  private renderRewards() {
    this.promotionBanner?.remove();
    this.promotionBanner = null;
    this.assignmentCard?.remove();
    this.assignmentCard = null;
    this.earnedStrip?.remove();
    this.earnedStrip = null;
    this.affordableStrip?.remove();
    this.affordableStrip = null;
    this.stipendStrip?.remove();
    this.stipendStrip = null;
    this.unlockStrip?.remove();
    this.unlockStrip = null;
    this.equipButtons = [];
    this.shrineEquipButtons = [];
    this.chronoEquipButtons.clear();

    const newlyAffordable = this.latestCompletion.newlyAffordable ?? [];
    const trophyCount = this.latestUnlocks.filter((id) => Boolean(CITATIONS.find((c) => c.id === id)?.trophyReward)).length;
    const summitPane = this.root.querySelector?.<HTMLElement>('[data-pane="summit"]') ?? null;

    if (summitPane && (this.latestUnlocks.length > 0 || trophyCount > 0 || newlyAffordable.length > 0)) {
      const strip = document.createElement('div');
      strip.className = 'summary-earned-strip';
      strip.setAttribute('aria-label', 'Run rewards summary');
      const parts: string[] = [];
      if (this.latestUnlocks.length > 0) {
        parts.push(this.latestUnlocks.length === 1 ? '1 new citation' : `${this.latestUnlocks.length} new citations`);
      }
      if (trophyCount > 0) {
        parts.push(trophyCount === 1 ? '1 trophy unlocked' : `${trophyCount} trophies unlocked`);
      }
      if (newlyAffordable.length > 0) {
        parts.push(newlyAffordable.length === 1 ? '1 item now affordable' : `${newlyAffordable.length} items now affordable`);
      }
      const summaryBtn = document.createElement('button');
      summaryBtn.type = 'button';
      summaryBtn.className = 'summary-earned-link';
      summaryBtn.innerHTML = `<span>★ ${escapeHtml(parts.join(' · '))}</span><b>View Rewards ›</b>`;
      summaryBtn.addEventListener('click', () => this.selectPage?.('pay', true));
      strip.appendChild(summaryBtn);
      summitPane.appendChild(strip);
      this.earnedStrip = strip;
    }

    if (this.latestPromotions.length > 0 && typeof this.root.appendChild === 'function') {
      const first = this.latestPromotions[0];
      const last = this.latestPromotions[this.latestPromotions.length - 1];
      const prevRank = HR_RANKS[Math.max(0, first.rank.rank - 1)] ?? HR_RANKS[0];
      const totalBonus = this.latestPromotions.reduce((sum, item) => sum + item.bonusStars, 0);

      // Feature newly unlocked campaign mountain directly on the main Results page.
      const unlockedLevels = this.latestPromotions
        .map((p) => p.unlockedLevelId)
        .filter((id): id is string => Boolean(id));
      const unlockedPowers = this.latestPromotions
        .map((p) => p.unlockedPower)
        .filter((p): p is SpotPowerKind => Boolean(p));
      const featuredLevelId = unlockedLevels.includes('mt-audacity')
        ? 'mt-audacity'
        : unlockedLevels[unlockedLevels.length - 1];
      const featuredLevel = featuredLevelId ? getLevel(featuredLevelId) : undefined;
      if (featuredLevel && (summitPane ?? this.root)) {
        const isFirst = Boolean(this.latestCompletion.isFirstCampaignClear);
        const card = document.createElement('section');
        card.className = `summary-assignment-card${isFirst ? ' is-secondary-cta' : ''}`;
        card.dataset.assignmentLevel = featuredLevel.id;
        card.setAttribute('aria-label', `New assignment available: ${featuredLevel.name}`);
        const caseCode = caseNumberForLevel(featuredLevel.id) ?? 'NEW CASE';
        const poster = document.createElement('div');
        poster.className = 'summary-assignment-poster';
        poster.setAttribute('aria-hidden', 'true');
        poster.innerHTML = renderLevelPoster(
          {
            id: `summary-${featuredLevel.id}`,
            name: featuredLevel.name,
            posterTheme: featuredLevel.posterTheme,
            altitudeM: featuredLevel.altitudeM,
          },
          { mode: 'casual', skinId: 'classic', variant: 0 },
        );

        const body = document.createElement('div');
        body.className = 'summary-assignment-body';
        const eyebrow = document.createElement('div');
        eyebrow.className = 'summary-assignment-eyebrow';
        eyebrow.textContent = featuredLevel.id === 'mt-audacity' ? 'FINALE AUTHORISED' : 'NEW ASSIGNMENT AVAILABLE';
        const name = document.createElement('div');
        name.className = 'summary-assignment-name';
        name.textContent = featuredLevel.name.toUpperCase();
        const code = document.createElement('div');
        code.className = 'summary-assignment-code';
        code.textContent = caseCode.toUpperCase();
        body.append(eyebrow, name, code);

        if (unlockedPowers.length > 0) {
          const powerRow = document.createElement('div');
          powerRow.className = 'summary-assignment-powers';
          for (const p of [...new Set(unlockedPowers)]) {
            const pill = document.createElement('span');
            pill.className = 'summary-assignment-power';
            pill.innerHTML = `${icon(p)}<span>+ ${escapeHtml(PROMO_POWER_LABELS[p])}</span>`;
            powerRow.appendChild(pill);
          }
          body.appendChild(powerRow);
        }

        if (this.hooks.onTakeAssignment) {
          const take = document.createElement('button');
          take.type = 'button';
          take.className = `summary-assignment-cta${isFirst ? ' is-secondary' : ''}`;
          take.textContent = isFirst ? `Start ${featuredLevel.name} →` : 'TAKE ASSIGNMENT →';
          take.addEventListener('click', () => this.hooks.onTakeAssignment?.(featuredLevel.id));
          body.appendChild(take);
        }

        card.append(poster, body);
        this.rewardsHost().appendChild(card);
        this.assignmentCard = card;
      }

      const banner = document.createElement('section');
      banner.className = 'summary-promotion';
      banner.dataset.promotionRank = String(last.rank.rank);
      banner.setAttribute('aria-label', 'HR Promotion Approved');
      this.promotionBanner = banner;

      const head = document.createElement('div');
      head.className = 'summary-promotion-head';
      const stamp = document.createElement('span');
      stamp.className = 'summary-promotion-stamp';
      stamp.textContent = 'HR PROMOTION APPROVED';
      const bonus = document.createElement('b');
      bonus.className = 'summary-promotion-bonus';
      bonus.textContent = `+${totalBonus} ★`;
      head.append(stamp, bonus);

      const title = document.createElement('div');
      title.className = 'summary-promotion-title';
      title.textContent = `R${prevRank.rank} → R${last.rank.rank}: ${last.rank.title}`;

      const payLine = document.createElement('div');
      payLine.className = 'summary-promotion-rate';
      const rankIrony =
        last.rank.id === 'temporal-auditor'
          ? ' · Promoted into the department investigating you'
          : last.rank.id === 'field-director'
            ? ' · Formal investigation remains open concurrently'
            : '';
      payLine.textContent =
        `Stipend ${prevRank.payGradeMultiplier.toFixed(2)}× → ${last.rank.payGradeMultiplier.toFixed(2)}×` +
        (this.latestPromotions.length > 1
          ? ` · ${this.latestPromotions.length} ranks promoted`
          : rankIrony);

      banner.append(head, title, payLine);

      const unlockChips: string[] = [];
      for (const promo of this.latestPromotions) {
        if (promo.unlockedLevelId) {
          const code = caseNumberForLevel(promo.unlockedLevelId);
          const name = getLevel(promo.unlockedLevelId)?.name ?? promo.unlockedLevelId;
          unlockChips.push(code ? `${code} Opened: ${name}` : `Case Opened: ${name}`);
        }
        if (promo.unlockedPower) {
          unlockChips.push(`Equipment Issued: ${PROMO_POWER_LABELS[promo.unlockedPower]}`);
        }
        if (promo.unlockedSprintLevelId) {
          const name = getLevel(promo.unlockedSprintLevelId)?.name ?? promo.unlockedSprintLevelId;
          unlockChips.push(`Sunset Sprint Unlocked: ${name}`);
        }
      }
      if (unlockChips.length > 0) {
        const chips = document.createElement('div');
        chips.className = 'summary-promotion-chips';
        for (const text of unlockChips) {
          const chip = document.createElement('span');
          chip.className = 'summary-promotion-chip';
          chip.textContent = text;
          chips.appendChild(chip);
        }
        banner.appendChild(chips);
      }

      const host = this.rewardsHost();
      if (typeof host.prepend === 'function') host.prepend(banner);
      else host.appendChild(banner);
    }

    if (this.latestStipend && this.latestStipend.total > 0) {
      const stipend = document.createElement('section');
      stipend.className = 'summary-stipend';
      stipend.setAttribute('aria-label', 'Heaven HR Stipend');
      this.stipendStrip = stipend;

      const head = document.createElement('div');
      head.className = 'summary-stipend-head';
      const label = document.createElement('span');
      label.className = 'summary-stipend-label';
      label.textContent = 'HR Stipend';
      const total = document.createElement('b');
      total.className = 'summary-stipend-total';
      total.textContent = `+${this.latestStipend.total} ★ Earned`;
      head.append(label, total);

      const chips = document.createElement('div');
      chips.className = 'summary-stipend-chips';
      this.latestStipend.items.forEach((item) => {
        const chip = document.createElement('span');
        chip.className = 'summary-stipend-chip';
        const amount = document.createElement('b');
        amount.textContent = `+${item.stars}`;
        chip.append(`${item.label} `, amount);
        chips.appendChild(chip);
      });
      stipend.append(head, chips);

      if (!this.latestUnlocks.length) {
        const footer = document.createElement('div');
        footer.className = 'summary-stipend-footer';
        const openLocker = document.createElement('button');
        openLocker.type = 'button';
        openLocker.className = 'summary-wardrobe-btn summary-locker-link';
        openLocker.textContent = 'Open Locker';
        openLocker.addEventListener('click', () => this.hooks.onOpenWardrobe());
        footer.appendChild(openLocker);
        stipend.appendChild(footer);
      }

      this.rewardsHost().appendChild(stipend);
    }

    const renderAffordable = () => {
      if (newlyAffordable.length <= 0 || typeof this.root.appendChild !== 'function') return;
      const box = document.createElement('section');
      box.className = 'summary-affordable-strip';
      box.setAttribute('aria-label', 'Newly affordable Locker items');
      const head = document.createElement('div');
      head.className = 'summary-affordable-head';
      const title = document.createElement('b');
      title.textContent = newlyAffordable.length === 1
        ? 'Now affordable in Locker'
        : `${newlyAffordable.length} items now affordable in Locker`;
      head.appendChild(title);
      const list = document.createElement('div');
      list.className = 'summary-affordable-list';
      for (const item of newlyAffordable.slice(0, 3)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'summary-affordable-chip';
        chip.textContent = `${item.label} · ★ ${item.price}`;
        chip.addEventListener('click', () => this.hooks.onOpenWardrobe(item.focus));
        list.appendChild(chip);
      }
      box.append(head, list);
      this.rewardsHost().appendChild(box);
      this.affordableStrip = box;
    };

    if (!this.latestUnlocks.length) {
      renderAffordable();
      return;
    }
    const strip = document.createElement('section');
    strip.className = 'summary-unlocks';
    strip.setAttribute('aria-label', 'New Heaven HR Citations');
    this.unlockStrip = strip;
    const heading = document.createElement('b');
    heading.className = 'summary-unlocks-title';
    heading.textContent = this.latestUnlocks.length === 1 ? 'New Heaven HR Citation!' : 'New Heaven HR Citations!';
    strip.appendChild(heading);

    const equippedSkinNow = this.hooks.getEquippedSkin?.();
    const equippedShrineNow = this.hooks.getEquippedShrine?.();
    const cards: HTMLElement[] = [];
    for (const id of this.latestUnlocks) {
      const citation = CITATIONS.find((entry) => entry.id === id);
      if (!citation) continue;
      const trophyName = citationTrophyLabel(citation);
      const card = document.createElement('div');
      card.className = 'summary-unlock-card';
      card.dataset.citationId = id;
      const trophy = citation.trophyReward;
      const badge = document.createElement('span');
      badge.className = 'award-art';
      badge.setAttribute('aria-hidden', 'true');
      if (trophy?.kind === 'skin') {
        const skin = GARY_SKIN_META[trophy.id];
        badge.innerHTML = renderSkinTileIcon(skin.hatIcon, skin.swatch);
      } else if (trophy?.kind === 'chrono') {
        const skin = CHRONO_SKINS.find(item => item.id === trophy.id);
        if (skin) badge.innerHTML = renderChronoSkinIcon(skin.id, skin.swatch);
      } else if (trophy?.kind === 'shrine') {
        const skin = SHRINE_MONUMENTS.find(item => item.id === trophy.id);
        if (skin) badge.innerHTML = renderShrineIcon(skin.id, skin.swatch);
      } else {
        badge.textContent = '★';
      }
      card.appendChild(badge);

      const copy = document.createElement('span');
      copy.className = 'summary-unlock-copy';
      const title = document.createElement('b');
      title.textContent = `${citation.title} · +${citation.rewardStars} ★`;
      const unlocked = document.createElement('small');
      unlocked.textContent = trophyName ? `Unlocked Trophy: ${trophyName}` : citation.description;
      copy.append(title, unlocked);
      card.appendChild(copy);

      if (citation.trophyReward?.kind === 'chrono' && this.hooks.onEquipChrono) {
        const id = citation.trophyReward.id;
        const equip = document.createElement('button');
        equip.type = 'button';
        equip.className = 'settings-mini-btn summary-equip-btn';
        equip.dataset.equipChronoSkin = id;
        equip.setAttribute('aria-label', `Equip ${trophyName ?? id}`);
        equip.addEventListener('click', () => {
          if (this.hooks.onEquipChrono?.(id)) this.syncEquippedChrono(id);
        });
        this.chronoEquipButtons.set(id, equip);
        this.syncEquippedChrono(this.hooks.getEquippedChrono?.() ?? 'classic');
        card.appendChild(equip);
      } else if (citation.trophyReward?.kind === 'skin') {
        const skinId = citation.trophyReward.id;
        const equip = document.createElement('button');
        equip.type = 'button';
        equip.className = 'settings-mini-btn summary-equip-btn';
        equip.dataset.equipSkin = skinId;
        const alreadyEquipped = equippedSkinNow === skinId;
        equip.textContent = alreadyEquipped ? 'Equipped ✓' : 'Equip';
        equip.disabled = alreadyEquipped;
        equip.setAttribute('aria-label', `Equip ${trophyName ?? skinId}`);
        equip.addEventListener('click', () => {
          if (this.hooks.onEquipSkin(skinId)) {
            this.syncEquippedSkin(skinId);
          }
        });
        this.equipButtons.push({ skinId, button: equip });
        card.appendChild(equip);
      } else if (citation.trophyReward?.kind === 'shrine' && this.hooks.onEquipShrine) {
        const shrineId = citation.trophyReward.id;
        const equip = document.createElement('button');
        equip.type = 'button';
        equip.className = 'settings-mini-btn summary-equip-btn';
        equip.dataset.equipShrine = shrineId;
        const alreadyEquipped = equippedShrineNow === shrineId;
        equip.textContent = alreadyEquipped ? 'Equipped ✓' : 'Equip';
        equip.disabled = alreadyEquipped;
        equip.setAttribute('aria-label', `Equip ${trophyName ?? shrineId}`);
        equip.addEventListener('click', () => {
          if (this.hooks.onEquipShrine?.(shrineId)) {
            this.syncEquippedShrine(shrineId);
          }
        });
        this.shrineEquipButtons.push({ shrineId, button: equip });
        card.appendChild(equip);
      }

      cards.push(card);
      if (this.hooks.onOpenCareer || trophy) {
        const links = document.createElement('div');
        links.className = 'summary-unlock-links';
        if (this.hooks.onOpenCareer) {
          const inspect = document.createElement('button');
          inspect.type = 'button';
          inspect.className = 'summary-inline-link';
          inspect.dataset.inspectCitation = id;
          inspect.textContent = 'Citation ›';
          inspect.addEventListener('click', () =>
            this.hooks.onOpenCareer?.({ tab: 'citations', citationId: id, citationFilter: 'all' }));
          links.appendChild(inspect);
        }
        if (trophy) {
          const focus: LockerFocusTarget = trophy.kind === 'skin'
            ? { tab: 'gary', skinId: trophy.id, filter: 'owned' }
            : trophy.kind === 'chrono'
              ? { tab: 'powers', powerSubtab: 'chrono', chronoSkinId: trophy.id, filter: 'owned' }
              : { tab: 'shrines', shrineId: trophy.id, filter: 'owned' };
          const viewBtn = document.createElement('button');
          viewBtn.type = 'button';
          viewBtn.className = 'summary-inline-link';
          viewBtn.dataset.viewLockerItem = trophy.id;
          viewBtn.textContent = 'Locker ›';
          viewBtn.addEventListener('click', () => this.hooks.onOpenWardrobe(focus));
          links.appendChild(viewBtn);
        }
        copy.appendChild(links);
      }
      strip.appendChild(card);
    }

    // Large hauls should never push the next-climb controls out of reach.
    const perPage = 2;
    if (cards.length > perPage) {
      const pager = document.createElement('div');
      pager.className = 'citation-pager';
      const count = Math.ceil(cards.length / perPage);
      let page = 0;
      const label = document.createElement('span');
      label.setAttribute('aria-live', 'polite');
      const turn = (step: number, userInitiated = false) => {
        page = (page + step + count) % count;
        label.textContent = `${page + 1} / ${count}`;
        cards.forEach((card, index) => { card.hidden = Math.floor(index / perPage) !== page; });
        if (userInitiated) this.hooks.onCue?.('paper');
        this.hooks.onLayoutChange?.();
      };
      for (const step of [-1, 1]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = step < 0 ? 'Previous' : 'Next';
        button.addEventListener('click', () => turn(step, true));
        pager.appendChild(button);
        if (step < 0) pager.appendChild(label);
      }
      turn(0);
      strip.appendChild(pager);
    }

    const locker = document.createElement('button');
    locker.type = 'button';
    locker.className = 'pause-action summary-wardrobe-btn';
    locker.textContent = 'Open Locker';
    locker.addEventListener('click', () => this.hooks.onOpenWardrobe());
    strip.appendChild(locker);
    this.rewardsHost().appendChild(strip);
    if (newlyAffordable.length > 0 && typeof this.root.appendChild === 'function') {
      const box = document.createElement('section');
      box.className = 'summary-affordable-strip';
      box.setAttribute('aria-label', 'Newly affordable Locker items');
      const head = document.createElement('div');
      head.className = 'summary-affordable-head';
      const title = document.createElement('b');
      title.textContent = newlyAffordable.length === 1
        ? 'Now affordable in Locker'
        : `${newlyAffordable.length} items now affordable in Locker`;
      head.appendChild(title);
      const list = document.createElement('div');
      list.className = 'summary-affordable-list';
      for (const item of newlyAffordable.slice(0, 3)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'summary-affordable-chip';
        chip.textContent = `${item.label} · ★ ${item.price}`;
        chip.addEventListener('click', () => this.hooks.onOpenWardrobe(item.focus));
        list.appendChild(chip);
      }
      box.append(head, list);
      this.rewardsHost().appendChild(box);
      this.affordableStrip = box;
    }
  }

  /** Rewards fill the payroll pane of the folder when it exists (plain roots in tests have none). */
  private rewardsHost(): HTMLElement {
    const pane = this.root.querySelector?.<HTMLElement>('[data-pane="pay"]');
    return pane ?? this.root;
  }

  private readAllBests(): RecordsByLevel {
    try {
      return parseAllRecords(localStorage.getItem(BESTS_KEY));
    } catch {
      // Only fall back to in-memory records when storage itself is unavailable.
      return this.bestsByLevel;
    }
  }

  private readAllSprintBests(): SprintRecordsByLevel {
    try {
      return parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY));
    } catch {
      return this.sprintBestsByLevel;
    }
  }
}

const CAMERA_ICON =
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">` +
  `<path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" fill="#fff3d6"/><circle cx="12" cy="13.2" r="3.6" fill="#9fd4ee"/></svg>`;

const PROMO_POWER_LABELS: Record<SpotPowerKind, string> = {
  earth: 'Raise Earth',
  boulder: 'Sky Boulder',
  nimbus: 'Nimbus Cloud',
  tether: 'Halo Tether',
  chrono: 'Chrono Bubble',
};

function medalLabel(medal: SprintMedal | null) {
  if (!medal) return 'No Medal';
  return medal[0].toUpperCase() + medal.slice(1);
}

const MEDAL_TIERS: readonly SprintMedal[] = ['bronze', 'silver', 'gold', 'deity'];

const MEDAL_PALETTES: Record<SprintMedal, {
  ribbon: string;
  ribbonDark: string;
  base: string;
  hi: string;
  rim: string;
}> = {
  bronze: { ribbon: '#c07a4a', ribbonDark: '#8c4e28', base: '#e2a676', hi: '#ffe1c6', rim: '#a45f33' },
  silver: { ribbon: '#93a0b4', ribbonDark: '#68758b', base: '#dbe3ee', hi: '#ffffff', rim: '#93a2b7' },
  gold: { ribbon: '#e5aa22', ribbonDark: '#af7a12', base: '#ffd75e', hi: '#fff8c8', rim: '#d99b22' },
  deity: { ribbon: '#ff7a45', ribbonDark: '#d94a24', base: '#ffcf4a', hi: '#fff9c4', rim: '#ff8a3c' },
};

function sprintMedalIcon(medal: SprintMedal | null) {
  if (!medal) {
    return `<svg class="medal-emblem is-none" viewBox="0 0 48 48" aria-hidden="true" fill="none">` +
      `<path d="M14.5 4h7.2l2.6 16-7.2 2.2z" fill="#d9cdb6" stroke="#6c5b4a" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M33.5 4h-7.2l-2.6 16 7.2 2.2z" fill="#c9bca2" stroke="#6c5b4a" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<circle cx="24" cy="31" r="12.5" fill="#f1e8d6" stroke="#6c5b4a" stroke-width="2.6" stroke-dasharray="4 3"/>` +
      `<path d="M24 24v14M17 31h14" stroke="#9a8b76" stroke-width="2" stroke-linecap="round" opacity=".45"/>` +
      `</svg>`;
  }
  const p = MEDAL_PALETTES[medal];
  const rays = medal === 'deity'
    ? `<g stroke="#ffb02e" stroke-width="2.4" stroke-linecap="round">` +
      `<path d="M24 2.5v4M24 41.5v4M2.5 31h4M41.5 31h4M8.5 13.5l2.8 2.8M36.7 39.7l2.8 2.8M39.5 13.5l-2.8 2.8M11.3 39.7l-2.8 2.8"/>` +
      `</g>`
    : '';
  const star = medal === 'deity'
    ? `<path d="M24 22.5l2.4 5 5.6.7-4.1 3.9 1 5.5-4.9-2.7-4.9 2.7 1-5.5-4.1-3.9 5.6-.7z" fill="${p.hi}" stroke="#b8391c" stroke-width="1.6" stroke-linejoin="round"/>`
    : `<path d="M24 23l2.2 4.5 5 .6-3.7 3.5.9 5-4.4-2.4-4.4 2.4.9-5-3.7-3.5 5-.6z" fill="${p.hi}" stroke="#151930" stroke-width="1.5" stroke-linejoin="round"/>`;
  return `<svg class="medal-emblem is-${medal}" viewBox="0 0 48 48" aria-hidden="true" fill="none">` +
    rays +
    `<path d="M14.5 4h7.2l2.6 16-7.2 2.2z" fill="${p.ribbon}" stroke="#151930" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path d="M33.5 4h-7.2l-2.6 16 7.2 2.2z" fill="${p.ribbonDark}" stroke="#151930" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<circle cx="24" cy="31" r="12.5" fill="${p.rim}" stroke="#151930" stroke-width="2.6"/>` +
    `<circle cx="24" cy="30.5" r="9.6" fill="${p.base}" stroke="#151930" stroke-width="1.8"/>` +
    `<path d="M16 27a8.5 8.5 0 0 1 7-7.6" stroke="${p.hi}" stroke-width="2.4" stroke-linecap="round"/>` +
    star +
    `</svg>`;
}

/** Splits render as flags climbing a slope: one row of checkpoints instead of a scrolling table. */
function sprintSplitBreakdown(
  splitDefs: readonly SprintSplitDef[],
  splitTimes: readonly number[],
  currentSegments: readonly number[],
  elapsedMs: number,
  previous: SprintRecord | null,
  revision: number,
): string {
  const flags: string[] = [];
  const flag = (cls: string, label: string, time: string, seg: string, delta: string, step: number) =>
    `<li class="${cls}" style="--step:${step}">` +
    `<span class="split-vs-pb">${delta}</span>` +
    `<span class="split-flag" aria-hidden="true"></span>` +
    `<b>${escapeHtml(label)}</b>` +
    `<span class="split-time">${time}</span>` +
    `<span class="split-seg">${seg}</span>` +
    `</li>`;
  for (let i = 0; i < splitDefs.length; i++) {
    const time = splitTimes[i];
    const segment = currentSegments[i] ?? 0;
    const label = splitDefs[i].label;
    if (time === undefined) {
      flags.push(flag('is-missed', label, '—', '', '<span class="split-delta is-empty">—</span>', i));
      continue;
    }
    // A teleport can cross several checkpoints in one tick; a zero-length split is skipped, not fast.
    if (i > 0 && segment <= 0) {
      flags.push(flag('is-skipped', label, formatSprintTime(time), 'skipped', '<span class="split-delta is-empty">—</span>', i));
      continue;
    }
    const { deltaMs, gold } = evaluateSplitDelta(i, time, segment, previous, revision);
    flags.push(flag(gold ? 'is-gold-split' : '', label, formatSprintTime(time), formatSegmentTime(segment), splitDeltaCell(deltaMs, gold), i));
  }
  const finalSegment = currentSegments[splitDefs.length] ?? elapsedMs;
  const comparablePrev = previous && isCurrentCourseRevision(previous, revision) ? previous : null;
  const prevBest = comparablePrev?.bestSegments?.[splitDefs.length];
  const finalGold = prevBest !== undefined && finalSegment < prevBest;
  const finalDelta = comparablePrev ? elapsedMs - comparablePrev.fastestMs : null;
  flags.push(flag(`is-summit${finalGold ? ' is-gold-split' : ''}`, 'Summit', formatSprintTime(elapsedMs),
    formatSegmentTime(finalSegment), splitDeltaCell(finalDelta, finalGold), splitDefs.length));
  return (
    `<div class="sprint-splits-block split-trail" style="--flags:${flags.length}">` +
    `<h2>Climb log · vs PB</h2>` +
    `<ol class="sprint-splits-table">${flags.join('')}</ol>` +
    `</div>`
  );
}

/** Folder label and evidence photo stay outside the tab panes so switching tabs never moves them. */
function folderChrome(sim: Sim): string {
  const num = caseNumberForLevel(sim.level.id);
  const tag = num ? `<span>${escapeHtml(num)}</span>` : '';
  return `<span class="folder-label"><span>Heaven HR · Form 7-B</span>${tag}</span>
    <div class="snapshot">
      <span class="photo-sticker" aria-hidden="true"></span>
      <canvas width="480" height="320" role="img" aria-label="Gary at the summit"></canvas>
      <p class="run-quip">${pickLine(SUMMIT, Math.random)}</p>
    </div>`;
}

const HR_NOTES: Record<string, readonly string[]> = {
  pb: ['Fastest idiot on file. Framing this.', 'New record. HR is suspicious.', 'Personal best. Gary thinks it was the wind.'],
  official: ['Clean paperwork. Rare.', 'Filed under: somehow fine.', 'Approved. Do not ask how.'],
  unranked: ['Nice pace. Shame nobody was watching.', 'Off the record. Like most of Gary.', 'Great run. Wrong form.'],
  practice: ['Practice shift. Unpaid, unfiled, unbothered.', 'Rehearsal noted. Bandages were real.'],
  flawless: ['Zero deaths. HR assumes a typo.', 'Not a scratch. Gary credits his legs.'],
  friendly: ['Some of those deaths were you. Noted.', 'Friendly fire logged. Smile for the file.'],
  rough: ['Bandage budget exceeded. Again.', 'Gary is fine. Gary is always fine.'],
};

function hrNote(kind: keyof typeof HR_NOTES): string {
  const pool = HR_NOTES[kind] ?? HR_NOTES.official;
  return `<p class="hr-note">${pool[Math.floor(Math.random() * pool.length)]} <i>—HR</i></p>`;
}

function statChip(label: string, result: string | number, quiet = false): string {
  return `<div${quiet ? ' class="is-quiet"' : ''}><dt>${label}</dt><dd>${result}</dd></div>`;
}

function pantheonStamps(gods: readonly string[]): string {
  if (!gods.length) return '<p class="pantheon-empty">No gods on file. Gary credits his legs.</p>';
  return `<p class="pantheon-stamps">${gods.map((god) => `<span>${escapeHtml(god)}</span>`).join('')}</p>`;
}

function splitDeltaCell(deltaMs: number | null, gold: boolean): string {
  const parts: string[] = [];
  if (deltaMs !== null) {
    const cls = deltaMs < 0 ? 'is-ahead' : deltaMs > 0 ? 'is-behind' : 'is-even';
    parts.push(`<span class="split-delta ${cls}">${formatSplitDelta(deltaMs)}</span>`);
  } else if (!gold) {
    parts.push('<span class="split-delta is-empty">—</span>');
  }
  if (gold) parts.push('<span class="split-gold">★ Gold</span>');
  return parts.join(' ');
}

function formatSegmentTime(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(2)} s`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sprintMedalBar(medal: SprintMedal | null, nextMedal: SprintMedal | null) {
  const achievedIndex = medal ? MEDAL_TIERS.indexOf(medal) : -1;
  return (
    `<span class="medal-tier-bar" aria-hidden="true">` +
    MEDAL_TIERS.map((tier, index) => {
      const lit = index <= achievedIndex ? ' is-lit' : '';
      const next = tier === nextMedal ? ' is-next' : '';
      return `<span class="medal-tier is-${tier}${lit}${next}">${medalLabel(tier)}</span>`;
    }).join('') +
    `</span>`
  );
}

function value(label: string, result: string | number, newBest = false) {
  return `<div><dt>${label}</dt><dd>${result}${newBest ? '<strong>New best!</strong>' : ''}</dd></div>`;
}

function sprintKitHtml(loadout: readonly PowerKind[]): string {
  const pills = loadoutMeta(loadout)
    .map((meta) => `<span class="sprint-kit-pill" data-power-kit="${meta.kind}">${meta.icon()}<span>${meta.label}</span></span>`)
    .join('');
  return `<div class="sprint-kit-strip" aria-label="Sprint loadout">${pills}</div>`;
}

function skillRecap(sim: Sim): string {
  const synergies = sim.synergies ?? 0;
  const featherLandings = sim.mode !== 'sprint' ? (sim.featherLandings ?? 0) : 0;
  const clutchSaves = sim.clutchSaves ?? 0;
  const bestDevotion = sim.bestDevotionStreak ?? 0;
  if (synergies <= 0 && featherLandings <= 0 && clutchSaves <= 0 && bestDevotion <= 0) return '';
  const rows: string[] = [];
  if (synergies > 0) rows.push(value('Combos & synergies', synergies));
  if (featherLandings > 0) rows.push(value('Feather landings', featherLandings));
  if (clutchSaves > 0) rows.push(value('Clutch saves', clutchSaves));
  if (bestDevotion > 0) rows.push(value('Best devotion streak', bestDevotion));
  return `<dl class="run-values skill-recap">${rows.join('')}</dl>`;
}
