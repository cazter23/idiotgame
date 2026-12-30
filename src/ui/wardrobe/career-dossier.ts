import {
  INCIDENTS,
  INCIDENT_IDS,
  citationTrophyLabel,
  type CareerState,
  type CitationDef,
  type CitationId,
  type CitationProgress,
} from '../../sim/citations';
import { LEVELS } from '../../sim/level';
import { HR_RANKS, computeCareerRank, getNextRankProgress } from '../../sim/progression';
import { mountainPoster } from '../art';
import type { CareerStore } from '../career-store';
import { CAUSE_LABELS, formatClimbTime, formatSprintTime } from '../run-records';
import { medal, rankBadge, rankMeter } from '../title-art';
import {
  CITATION_FILTER_LABELS,
  PILLAR_LABELS,
  el,
  type CareerPage,
  type CitationFilter,
  type WardrobeHooks,
} from './types';

export interface CareerDossierContext {
  careerLadder: HTMLElement;
  shiftNote: HTMLElement;
  careerStats: HTMLElement;
  bountySpotlight: HTMLElement;
  citationsList: HTMLElement;
  empty: HTMLElement;
  detail: HTMLElement;
  citationFilterButtons: ReadonlyMap<CitationFilter, HTMLButtonElement>;
  careerPage: CareerPage | null;
  citationFilter: CitationFilter;
  focusedCitationId: string | null;
  sessionUnseenCitations: ReadonlySet<CitationId>;
  citations: readonly CitationDef[];
  career: CareerStore;
  hooks: WardrobeHooks;
  progressForCitation(citation: CitationDef, state?: Readonly<CareerState>): CitationProgress;
  openCitation(citationId?: CitationId, filter?: CitationFilter): void;
}

export function renderCitationsTab(ctx: CareerDossierContext, state: Readonly<CareerState>) {
  renderCareerLadder(ctx, state);
  const rows = ctx.citations.map((citation, index) => {
    const progress = ctx.progressForCitation(citation, state);
    const done = state.unlockedCitations.includes(citation.id) || progress.done;
    const ratio = progress.target > 0 ? progress.current / progress.target : 0;
    const remaining = Math.max(0, progress.target - progress.current);
    return { citation, index, progress, done, ratio, remaining };
  });

  const total = rows.length;
  const doneCount = rows.filter((r) => r.done).length;
  const activeCount = total - doneCount;

  const filterCounts: Record<CitationFilter, number> = {
    active: activeCount,
    all: total,
    done: doneCount,
  };
  for (const [filter, tab] of ctx.citationFilterButtons) {
    const active = filter === ctx.citationFilter;
    tab.textContent = `${CITATION_FILTER_LABELS[filter]} (${filterCounts[filter]})`;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  // Featured "Next Payout" spotlight card (closest unfinished Citation) in Active or All views.
  const sprintOpen = LEVELS.some(entry => ctx.career.isSprintUnlocked(entry.id));
  const unfinished = rows.filter(({ done, citation }) => !done &&
    (!citation.levelId || ctx.career.isLevelUnlocked(citation.levelId)) &&
    (citation.pillar !== 'sprint' || sprintOpen));
  const showGoal = ctx.careerPage === 'Overview' || (!ctx.careerPage && ctx.citationFilter !== 'done');
  if (showGoal && unfinished.length > 0) {
    const nextBest = [...unfinished].sort((a, b) => {
      if (Math.abs(b.ratio - a.ratio) > 1e-9) return b.ratio - a.ratio;
      if (Boolean(a.citation.levelId) !== Boolean(b.citation.levelId)) return a.citation.levelId ? -1 : 1;
      if (a.remaining !== b.remaining) return a.remaining - b.remaining;
      if (b.citation.rewardStars !== a.citation.rewardStars) return b.citation.rewardStars - a.citation.rewardStars;
      return a.index - b.index;
    })[0];
    renderBountySpotlight(ctx.bountySpotlight, nextBest.citation, nextBest.progress);
    ctx.bountySpotlight.hidden = false;
  } else {
    ctx.bountySpotlight.replaceChildren();
    delete ctx.bountySpotlight.dataset.spotlightCitation;
    ctx.bountySpotlight.hidden = true;
  }

  ctx.detail.replaceChildren();
  const summary = el('div', 'bounty-footer-summary', ctx.detail);
  el('b', '', summary).textContent = `Total earned: ★ ${state.lifetimeStarsEarned}`;
  el('small', '', summary).textContent =
    `Completed ${doneCount} / ${total} Citations · Spend ★ in the Locker`;

  if (ctx.careerPage && ctx.careerPage !== 'Citations') return;
  const visible = rows.filter((row) => {
    if (ctx.citationFilter === 'all') return true;
    return ctx.citationFilter === 'done' ? row.done : !row.done;
  });

  // Keep new awards visible before sorting by proximity to the next payout.
  visible.sort((a, b) => {
    const recent = Number(ctx.sessionUnseenCitations.has(b.citation.id)) - Number(ctx.sessionUnseenCitations.has(a.citation.id));
    if (recent) return recent;
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.done && Math.abs(b.ratio - a.ratio) > 1e-9) return b.ratio - a.ratio;
    return a.index - b.index;
  });

  ctx.citationsList.replaceChildren();
  for (const { citation, progress, done } of visible) {
    const isFocused = ctx.focusedCitationId === citation.id;
    const slip = el(
      'article',
      `bounty-slip${done ? ' is-done' : ''}${citation.trophyReward ? ' has-trophy' : ''}${isFocused ? ' is-focused' : ''}`,
      ctx.citationsList,
    );
    slip.setAttribute('role', 'listitem');
    slip.dataset.citationId = citation.id;
    if (isFocused && typeof slip.scrollIntoView === 'function') {
      slip.scrollIntoView({ block: 'nearest' });
    }

    const body = el('div', 'bounty-slip-body', slip);
    const top = el('div', 'bounty-slip-top', body);
    if (ctx.careerPage) {
      el('span', 'citation-pin', top).innerHTML = medal;
      if (ctx.sessionUnseenCitations.has(citation.id)) el('b', 'new-ribbon', top).textContent = 'New';
    }
    const pillar = el('span', `wardrobe-pillar is-${citation.pillar}`, top);
    pillar.textContent = PILLAR_LABELS[citation.pillar] ?? citation.pillar;
    el('b', 'bounty-slip-title', top).textContent = citation.title;

    el('p', 'bounty-slip-desc', body).textContent = citation.description +
      (citation.id === 'foothills-graduate' ? ' HR note — Your fifteen minutes have been extended indefinitely.' : '');

    const progRow = el('div', 'wardrobe-progress-row', body);
    const meter = el('div', 'wardrobe-progress', progRow);
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-label', `${citation.title} progress`);
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', String(progress.target));
    meter.setAttribute('aria-valuenow', String(progress.current));
    const fill = el('span', 'wardrobe-progress-fill', meter);
    fill.style.width = `${Math.min(100, (progress.current / Math.max(1, progress.target)) * 100)}%`;
    el('span', 'wardrobe-progress-label', progRow).textContent = progress.label;

    const seal = el('div', `bounty-seal${done ? ' is-paid' : citation.trophyReward ? ' is-trophy' : ''}`, slip);
    const trophyName = citationTrophyLabel(citation);
    if (done) {
      el('b', 'bounty-seal-main', seal).textContent = '✓ PAID';
      el('small', 'bounty-seal-sub', seal).textContent = trophyName ?? `+${citation.rewardStars} ★`;
      seal.title = trophyName ? `+${citation.rewardStars} ★ · ${trophyName}` : `+${citation.rewardStars} ★`;
    } else {
      if (trophyName) {
        el('b', 'bounty-seal-main', seal).textContent = `🏆 +${citation.rewardStars} ★`;
        el('small', 'bounty-seal-sub', seal).textContent = trophyName;
      } else {
        el('b', 'bounty-seal-main', seal).textContent = `+${citation.rewardStars} ★`;
        el('small', 'bounty-seal-sub', seal).textContent = 'Bounty';
      }
    }
  }

  ctx.citationsList.hidden = visible.length === 0;
  ctx.empty.hidden = visible.length > 0;
  if (visible.length === 0) {
    ctx.empty.textContent = ctx.citationFilter === 'active'
      ? `All ${total} Heaven HR Citations completed — you’ve maxed out the personnel file!`
      : 'No completed Citations yet — finish climbs and pull off tricks to earn Gold Stars!';
  }
}

export function renderPersonnelFile(ctx: CareerDossierContext, state: Readonly<CareerState>) {
  const overview = ctx.careerPage === 'Overview';
  const promotions = ctx.careerPage === 'Promotions';
  ctx.careerLadder.hidden = !overview && !promotions;
  if (!overview) ctx.bountySpotlight.hidden = true;
  if (ctx.careerPage === 'Citations') return;
  ctx.citationsList.hidden = true;
  ctx.empty.hidden = true;
  ctx.careerStats.replaceChildren();
  if (promotions) return;
  if (overview) {
    const note = ctx.shiftNote;
    note.replaceChildren();
    const shift = state.lastShift;
    const peak = LEVELS.find(entry => entry.id === shift?.levelId);
    el('b', '', note).textContent = shift && peak
      ? `Last shift · ${peak.name} · ${shift.deaths} deaths · ${shift.stars} ★ stipend`
      : 'A note from Heaven HR';
    el('div', '', note).textContent = shift?.deaths === 0 ? '“A clean shift. Gary has requested a second sun.”'
      : state.friendlyFire ? '“Please remember which side of the boulder Gary belongs on.”'
      : state.totalDeaths ? '“We have approved your request for more bandages.”'
      : '“Your first assignment is simple. Keep the human in one piece.”';
    if (state.incidents.length) {
      const log = el('details', 'incident-log', note);
      el('summary', '', log).textContent = `Heaven HR Incident Log · ${state.incidents.length}/${INCIDENT_IDS.length}`;
      const list = el('ol', '', log);
      for (const id of state.incidents) el('li', '', list).textContent = INCIDENTS[id];
      el('small', '', log).textContent = state.incidents.length === INCIDENT_IDS.length
        ? 'Case closed. Marmot Gary issued to your Locker.'
        : 'Complete the file for a classified outfit.';
    }
    const earnedTotal = state.unlockedCitations.length;
    const showcase = el('div', 'career-earned-box', note);
    const showcaseHead = el('div', 'career-earned-head', showcase);
    el('strong', '', showcaseHead).textContent = `Earned Citations · ${earnedTotal} / ${ctx.citations.length}`;
    const browseBtn = el('button', 'career-earned-link', showcaseHead);
    browseBtn.type = 'button';
    browseBtn.textContent = earnedTotal > 0 ? 'View all ›' : 'Browse Citations ›';
    browseBtn.addEventListener('click', () => ctx.openCitation(undefined, earnedTotal > 0 ? 'done' : 'all'));

    if (earnedTotal > 0) {
      const chips = el('div', 'career-earned-chips', showcase);
      const recentIds = state.unlockedCitations.slice(-4).reverse();
      for (const id of recentIds) {
        const entry = ctx.citations.find((c) => c.id === id);
        if (!entry) continue;
        const chip = el('button', `career-citation-chip${entry.trophyReward ? ' is-trophy' : ''}`, chips);
        chip.type = 'button';
        chip.dataset.overviewCitation = entry.id;
        el('span', 'career-citation-chip-pin', chip).innerHTML = medal;
        el('span', '', chip).textContent = entry.title;
        chip.addEventListener('click', () => ctx.openCitation(entry.id, 'all'));
      }
    } else {
      el('small', 'career-earned-empty', showcase).textContent =
        'Complete peaks, clutch saves, and tricks to earn Citations, Gold Stars, and Trophy unlocks.';
    }

    for (const [label, count] of [
      ['Peaks cleared', state.mountainsCleared.length], ['Clutch saves', state.totalClutchSaves],
      ['Deaths', state.totalDeaths], ['Shrines', state.totalShrines],
    ] as const) {
      const stat = el('div', 'career-stat', ctx.careerStats);
      el('b', '', stat).textContent = String(count);
      el('span', '', stat).textContent = label;
    }
    return;
  }
  const records = ctx.hooks.getPersonalBests?.();
  const danger = LEVELS.filter(level => state.deathsByLevel[level.id])
    .sort((a, b) => state.deathsByLevel[b.id] - state.deathsByLevel[a.id])[0];
  const causes = state.deathsByKind;
  const favourite = (Object.keys(causes) as Array<keyof typeof causes>)
    .sort((a, b) => causes[b]! - causes[a]!)[0];
  el('p', 'career-record-note', ctx.careerStats).textContent =
    `Most dangerous peak · ${danger?.name ?? '—'}   /   Favourite accident · ${favourite ? CAUSE_LABELS[favourite] : '—'}   /   Friendly fire · ${state.friendlyFire}`;
  const table = el('table', 'career-records', ctx.careerStats);
  const head = el('tr', '', el('thead', '', table));
  for (const label of ['Mountain', 'Fastest climb', 'Fewest deaths', 'Sprint', 'Medal']) {
    el('th', '', head).textContent = label;
  }
  const body = el('tbody', '', table);
  for (const entry of LEVELS) {
    const run = records?.casual[entry.id];
    const sprint = records?.sprint[entry.id];
    const row = el('tr', '', body);
    const name = el('th', '', row);
    name.scope = 'row';
    const scene = el('span', 'record-scene', name);
    scene.innerHTML = mountainPoster({ ...entry, id: 'record-' + entry.id });
    el('span', '', name).textContent = entry.name;
    for (const value of [run ? formatClimbTime(run.fastestMs) : '—', run?.fewestDeaths ?? '—',
      sprint ? formatSprintTime(sprint.fastestMs) : '—']) {
      el('td', '', row).textContent = String(value);
    }
    const award = el('td', '', row);
    if (sprint?.medal) el('span', 'record-seal is-' + sprint.medal, award).textContent = sprint.medal;
    else award.textContent = '—';
  }
  el('p', 'career-record-note', ctx.careerStats).textContent =
    'Standard climbs and Official Sprints count toward personal bests.';
}

function renderCareerLadder(ctx: CareerDossierContext, state: Readonly<CareerState>) {
  const sprintRecords = ctx.hooks.getSprintRecords();
  const current = computeCareerRank(state, sprintRecords);
  const next = getNextRankProgress(state, sprintRecords);

  ctx.careerLadder.replaceChildren();
  ctx.careerLadder.dataset.currentRank = String(current.rank);

  const head = el('div', 'hr-ladder-head', ctx.careerLadder);
  const titleWrap = el('div', 'hr-ladder-title-wrap', head);
  if (ctx.careerPage) el('span', 'career-medal', titleWrap).innerHTML = rankBadge(current.rank);
  const badge = el('span', 'hr-ladder-rank-badge', titleWrap);
  badge.textContent = `RANK ${current.rank}`;
  el('b', 'hr-ladder-title', titleWrap).textContent = current.title;
  const rate = el('span', 'hr-ladder-rate', head);
  rate.textContent = `${current.payGradeMultiplier.toFixed(2)}× Climb Stipend`;

  const nextRow = el('div', 'hr-ladder-next', ctx.careerLadder);
  if (next) {
    el('span', 'hr-ladder-next-label', nextRow).textContent =
      `Next: R${next.nextRank.rank} ${next.nextRank.title} (+${next.nextRank.promoBonusStars} ★) · ${next.requirement}`;
  } else {
    el('span', 'hr-ladder-next-label is-max', nextRow).textContent =
      `Max Rank Reached · ${current.title} (${current.payGradeMultiplier.toFixed(2)}× Stipend)`;
  }

  el('div', 'hr-ladder-meter', nextRow).innerHTML = rankMeter(current.rank, next);
  if (ctx.careerPage && ctx.careerPage !== 'Promotions') return;
  const ladder = ctx.careerPage ? ctx.careerLadder : el('details', 'rank-history', ctx.careerLadder);
  if (!ctx.careerPage) el('summary', '', ladder).textContent = 'All ranks & pay grades';
  const steps = el('ol', 'hr-ladder-steps', ladder);
  for (const rankDef of HR_RANKS) {
    const done = rankDef.rank < current.rank;
    const isCurrent = rankDef.rank === current.rank;
    const li = el(
      'li',
      `hr-ladder-step${done ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`,
      steps,
    );
    li.dataset.rankStep = String(rankDef.rank);
    const mark = el('span', 'hr-ladder-step-mark', li);
    if (ctx.careerPage) {
      mark.innerHTML = rankBadge(rankDef.rank);
      const label = el('div', 'rank-description', li);
      el('b', '', label).textContent = `R${rankDef.rank} · ${rankDef.title}${isCurrent ? ' · You are here' : ''}`;
      el('small', '', label).textContent = rankDef.requirementSummary;
      el('span', '', li).textContent = `${rankDef.payGradeMultiplier.toFixed(2)}× · +${rankDef.promoBonusStars} ★`;
      continue;
    }
    mark.textContent = done ? '✓' : `R${rankDef.rank}`;
    el('span', 'hr-ladder-step-name', li).textContent = rankDef.title;
    el('span', 'hr-ladder-step-rate', li).textContent = `${rankDef.payGradeMultiplier.toFixed(2)}×`;
  }
}

function renderBountySpotlight(spotlight: HTMLElement, citation: CitationDef, progress: CitationProgress) {
  spotlight.replaceChildren();
  spotlight.dataset.spotlightCitation = citation.id;

  const body = el('div', 'bounty-spotlight-body', spotlight);
  const eyebrowRow = el('div', 'bounty-spotlight-head', body);
  el('span', 'bounty-spotlight-eyebrow', eyebrowRow).textContent = 'NEXT PAYOUT';
  const pillar = el('span', `wardrobe-pillar is-${citation.pillar}`, eyebrowRow);
  pillar.textContent = PILLAR_LABELS[citation.pillar] ?? citation.pillar;

  el('b', 'bounty-spotlight-title', body).textContent = citation.title;
  el('p', 'bounty-spotlight-desc', body).textContent = citation.description;

  const progRow = el('div', 'wardrobe-progress-row is-spotlight', body);
  const meter = el('div', 'wardrobe-progress is-spotlight', progRow);
  meter.setAttribute('role', 'progressbar');
  meter.setAttribute('aria-label', `Next payout ${citation.title} progress`);
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(progress.target));
  meter.setAttribute('aria-valuenow', String(progress.current));
  const fill = el('span', 'wardrobe-progress-fill', meter);
  fill.style.width = `${Math.min(100, (progress.current / Math.max(1, progress.target)) * 100)}%`;
  el('span', 'wardrobe-progress-label', progRow).textContent = progress.label;

  const seal = el('div', `bounty-seal is-wax${citation.trophyReward ? ' is-trophy' : ''}`, spotlight);
  const trophyName = citationTrophyLabel(citation);
  if (trophyName) {
    el('b', 'bounty-seal-main', seal).textContent = `🏆 +${citation.rewardStars} ★`;
    el('small', 'bounty-seal-sub', seal).textContent = trophyName;
  } else {
    el('b', 'bounty-seal-main', seal).textContent = `+${citation.rewardStars} ★`;
    el('small', 'bounty-seal-sub', seal).textContent = 'Wax Seal';
  }
}
