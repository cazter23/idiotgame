import { getCommunityIdentity, setLocalHandle } from '../../community/host-bridge';
import { COMMUNITY_LIMITS } from '../../community/types';
import type { SprintSubmitResult } from '../../community/sprint-leaderboard-types';
import { getLevel, type SprintSplitDef } from '../../sim/level';
import { countActiveModifiers } from '../../sim/modifiers';
import type { Sim } from '../../sim/sim';
import { activeBonusChallenges } from '../challenges';
import { saveSprintGhost } from '../sprint-ghost';
import {
  SPRINT_BESTS_KEY,
  courseRevision,
  formatSprintTime,
  isCurrentCourseRevision,
  nextSprintMedal,
  sprintMedalForTime,
  updateSprintRecord,
  type SprintRecord,
  type SprintRecordsByLevel,
} from '../run-records';
import {
  escapeHtml,
  folderChrome,
  hrNote,
  medalLabel,
  pantheonStamps,
  skillRecap,
  splitDeltaCell,
  sprintKitHtml,
  sprintMedalBar,
  sprintMedalIcon,
  sprintSplitBreakdown,
  statChip,
} from './helpers';

export type SprintLeaderboardSummaryState =
  | { state: 'pending'; levelId: string }
  | { state: 'success'; levelId: string; result: SprintSubmitResult }
  | { state: 'error'; levelId: string; error: string };

export interface SprintSummaryResult {
  official: boolean;
  sprintBests: SprintRecordsByLevel;
  html: string;
}

export function showSprint(
  sim: Sim,
  recordEligible: boolean,
  sprintBests: SprintRecordsByLevel,
): SprintSummaryResult {
  const elapsedMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
  const targets = sim.level.sprint;
  const modifiers = sim.modifiers ?? {};
  const official =
    recordEligible &&
    Boolean(modifiers.ironGary) &&
    countActiveModifiers(modifiers, true) === 0 &&
    !sim.tainted;
  const medal = targets ? sprintMedalForTime(elapsedMs, targets) : null;
  const peakZeal = Math.max(0, Math.min(1, sim.peakZeal ?? 0));
  const featherLandings = sim.featherLandings ?? 0;
  const miracles = sim.miracles ?? 0;
  const deaths = sim.deaths ?? 0;
  const bonusTags = activeBonusChallenges(modifiers);
  let newPB = false;
  const previous = sprintBests[sim.level.id] ?? null;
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
    sprintBests[sim.level.id] = result.record;
    newPB = result.newBest;
    try {
      localStorage.setItem(SPRINT_BESTS_KEY, JSON.stringify(sprintBests));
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

  const html = `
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
  return { official: Boolean(official), sprintBests, html };
}

export interface SprintLeaderboardHooks {
  onCue?: (cue: 'paper' | 'stamp') => void;
  onViewSprintLeaderboard?: (levelId: string) => void;
}

export interface SprintLeaderboardRenderContext {
  root: HTMLElement;
  state: SprintLeaderboardSummaryState | null;
  isOfficial: boolean;
  currentLevelId: string | null;
  hooks: SprintLeaderboardHooks;
}

/** Builds and mounts the Official Sprint leaderboard badge/handle strip. */
export function renderSprintLeaderboardBar(ctx: SprintLeaderboardRenderContext): HTMLElement | null {
  const { state, root, hooks } = ctx;
  if (!state || !ctx.isOfficial || state.levelId !== ctx.currentLevelId) return null;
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
    hooks.onCue?.('paper');
    hooks.onViewSprintLeaderboard?.(state.levelId);
  });
  actions.appendChild(viewBtn);
  actions.appendChild(buildSprintHandleEditor(hooks));
  bar.appendChild(actions);

  const slot = root.querySelector?.<HTMLElement>('[data-sprint-lb-slot]');
  const host = slot ?? root;
  if (typeof host.appendChild === 'function') host.appendChild(bar);
  return bar;
}

export function buildSprintHandleEditor(hooks: SprintLeaderboardHooks = {}): HTMLElement {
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
    hooks.onCue?.('paper');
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
