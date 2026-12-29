import {
  evaluateAuditorMatch,
  type AuditStamp,
  type AuditorRoundResult,
} from '../../sim/auditor-shift';
import {
  evaluateFriendMatch,
  type FriendRoundResult,
  type FriendStamp,
} from '../../sim/friend-mode';
import {
  createDoubleBookingStats,
  type DoubleBookingPlayerStats,
  type DoubleBookingResult,
} from '../../sim/double-booking';
import { computeCoopHrSuperlatives, createCoopStats, type CoopPlayerStats, type PlayerSlot, type CoopStats } from '../../sim/coop';
import { resolveCoopInputMapping, type CoopInputConfig } from '../coop-input';
import { getLevel } from '../../sim/level';
import type { Sim } from '../../sim/sim';
import { formatClimbTime } from '../run-records';
import { escapeHtml, folderChrome } from './helpers';

function playerColumn(actor: PlayerSlot, stats: CoopPlayerStats, jointCount: number, isLiability: boolean, isEmployee: boolean): string {
  const totalKills = stats.kills + stats.jointKills;
  return (
    `<section class="coop-player-col is-p${actor}${isLiability ? ' is-liability' : ''}${isEmployee ? ' is-employee' : ''}" data-player="${actor}">` +
    `<header class="coop-col-head">` +
    `<span class="coop-col-halo is-p${actor}" aria-hidden="true"></span>` +
    `<div><b>P${actor}</b><small>${actor === 1 ? 'GOLD HALO' : 'SKY-BLUE HALO'}</small></div>` +
    `</header>` +
    `<dl class="coop-col-stats">` +
    `<div class="coop-col-stat" data-stat="saves"><dt>Miracles / Saves</dt><dd>${stats.saves}</dd></div>` +
    `<div class="coop-col-stat" data-stat="kills"><dt>Friendly-Fire Kills</dt><dd>${totalKills}${jointCount > 0 && stats.jointKills > 0 ? `<small>incl. ${stats.jointKills} joint</small>` : ''}</dd></div>` +
    `<div class="coop-col-stat" data-stat="faith"><dt>Faith Spent</dt><dd>${Math.round(stats.faithSpent)}</dd></div>` +
    `</dl>` +
    `<p class="coop-col-footer">${stats.casts} cast${stats.casts === 1 ? '' : 's'}</p>` +
    `</section>`
  );
}

/** Crisp 2-column Heaven HR Blame Report shown in the Run Summary folder for Co-Op climbs. */
export function coopBlameReportHtml(sim: Sim): string {
  const stats: CoopStats = sim.coopStats ?? createCoopStats();
  const verdict = computeCoopHrSuperlatives(stats);
  const jointCount = Math.max(stats[1].jointKills, stats[2].jointKills);
  const levelName = sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit';
  const ruleset = sim.coop?.ruleset === 'shared' ? 'Shared Custody' : 'Split Powers';
  const roleNote = sim.coop?.ruleset === 'shared'
    ? 'Both junior gods share all three powers and one Faith bar.'
    : sim.coop?.swapRoles
      ? 'Swapped roles: P2 owns Gust, P1 owns both Spot powers.'
      : 'P1 owns Gust, P2 owns both Spot powers.';

  let stamps = '';
  if (verdict.mutuallyIncompetent) {
    stamps = `<div class="coop-stamp is-mutual"><small>Heaven HR verdict</small><b>MUTUALLY INCOMPETENT</b><span>No measurable difference in negligence. Both filed under “supervision required”.</span></div>`;
  } else {
    const parts: string[] = [];
    if (verdict.employee) {
      parts.push(
        `<div class="coop-stamp is-employee"><small>Heaven HR stamp</small><b>EMPLOYEE OF THE SHIFT</b>` +
        `<span>P${verdict.employee} — more miracles on the books. Gary remains alive, statistically.</span></div>`,
      );
    }
    if (verdict.liability) {
      parts.push(
        `<div class="coop-stamp is-liability"><small>Heaven HR stamp</small><b>LIABILITY OF THE SHIFT</b>` +
        `<span>P${verdict.liability} — a bold approach to divine workplace safety.</span></div>`,
      );
    }
    stamps = parts.join('');
  }
  const jointNote = jointCount > 0
    ? `<p class="coop-joint-note"><b>Joint liability:</b> both P1 and P2 contributed to ${jointCount} friendly-fire incident${jointCount === 1 ? '' : 's'} within the blame window.</p>`
    : '';

  return `${folderChrome(sim)}
    <div class="folder-form coop-folder" data-code="CO-OP REPORT">
      <div class="folder-pane" data-pane="summit">
        <article class="coop-blame-report" data-ruleset="${escapeHtml(sim.coop?.ruleset ?? 'split')}">
          <header class="coop-report-head">
            <div>
              <span class="form-no">Heaven HR · Committee of Gods · Blame Report</span>
              <h2>${escapeHtml(levelName)}</h2>
              <p class="coop-report-meta">${escapeHtml(ruleset)} · ${escapeHtml(roleNote)} · Solo records untouched</p>
            </div>
            <span class="coop-report-stamp" aria-hidden="true">Filed</span>
          </header>
          <div class="coop-columns">
            ${playerColumn(1, stats[1], jointCount, verdict.liability === 1, verdict.employee === 1)}
            ${playerColumn(2, stats[2], jointCount, verdict.liability === 2, verdict.employee === 2)}
          </div>
          ${jointNote}
          <div class="coop-stamps">${stamps}</div>
        </article>
      </div>
      <div class="folder-pane" data-pane="log"></div>
      <div class="folder-pane" data-pane="pay"></div>
    </div>`;
}

function roundEndBadge(r: Pick<AuditorRoundResult, 'earlyCutoff' | 'mercyEnded' | 'progress'>): string {
  if (r.earlyCutoff) return '<small class="auditor-tag is-cutoff">Early cutoff</small>';
  if (r.mercyEnded) return `<small class="auditor-tag is-mercy">Mercy cap · ${Math.round(r.progress * 100)}%</small>`;
  return '';
}

function stampClass(stamp: AuditStamp): string {
  if (stamp === 'PROMOTED') return 'is-promoted';
  if (stamp === 'AUDITED OUT') return 'is-audited-out';
  return 'is-hung';
}

/** Build a clear Shared Keyboard swap prompt for Round 1 -> Round 2 Shift Change handoffs. */
function sharedKeyboardSwapNote(
  coopInput: CoopInputConfig | null | undefined,
  nextGuardian: PlayerSlot,
  nextRival: PlayerSlot,
  rivalRole: 'Auditor' | 'Playable Gary',
): string {
  if (coopInput?.mode !== 'shared-keyboard') return '';
  const mapping = resolveCoopInputMapping(coopInput);
  const gControls = mapping.pointerActor === nextGuardian ? 'Mouse + Q/F' : 'Arrows + J/K/L';
  const rControls =
    rivalRole === 'Playable Gary'
      ? mapping.pointerActor === nextRival ? 'WASD' : 'Arrows'
      : mapping.pointerActor === nextRival ? 'Mouse + Q/F' : 'Arrows + J/K/L';
  return `<p class="coop-swap-prompt">Swap spots! P${nextGuardian} is now Guardian (${gControls}) · P${nextRival} is now ${rivalRole} (${rControls})</p>`;
}

/** Snappy Heaven HR "SHIFT CHANGE" intermission handoff after Round 1 of The Auditor's Shift. */
export function auditorShiftChangeHtml(
  sim: Sim,
  round1: AuditorRoundResult,
  coopInput?: CoopInputConfig | null,
): string {
  const levelName = sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit';
  const shiftLabel = sim.auditorShift?.shiftLength === 'quick' ? 'Quick Shift (2 Checkpoints)' : 'Full Mountain';
  const nextGuardian = round1.auditorActor;
  const nextAuditor = round1.guardianActor;
  const targetCopy = round1.mercyEnded
    ? `Finish the shift cleanly (or pass ${Math.round(round1.progress * 100)}% progress) to win.`
    : `Beat ${round1.deaths} death${round1.deaths === 1 ? '' : 's'} (tiebreak: faster than ${formatClimbTime(round1.timeMs)}).`;

  return `${folderChrome(sim)}
    <div class="folder-form coop-folder auditor-folder" data-code="SHIFT CHANGE">
      <div class="folder-pane" data-pane="summit">
        <article class="coop-blame-report auditor-shift-change" data-round="1">
          <header class="coop-report-head">
            <div>
              <span class="form-no">Heaven HR · The Auditor’s Shift · Round 1 Complete</span>
              <h2>${escapeHtml(levelName)}</h2>
              <p class="coop-report-meta">${escapeHtml(shiftLabel)} · Swap roles for Round 2 · Solo records untouched</p>
            </div>
            <span class="coop-report-stamp is-shift-change" aria-hidden="true">SHIFT CHANGE</span>
          </header>
          <div class="coop-columns">
            <section class="coop-player-col is-guardian" data-player="${round1.guardianActor}" data-role="guardian">
              <header class="coop-col-head">
                <span class="coop-col-halo is-guardian" aria-hidden="true"></span>
                <div><b>P${round1.guardianActor}</b><small>ROUND 1 GUARDIAN · GOLD</small></div>
              </header>
              <dl class="coop-col-stats">
                <div class="coop-col-stat" data-stat="deaths"><dt>Deaths</dt><dd>${round1.deaths}${roundEndBadge(round1)}</dd></div>
                <div class="coop-col-stat" data-stat="time"><dt>Time</dt><dd>${escapeHtml(formatClimbTime(round1.timeMs))}</dd></div>
                <div class="coop-col-stat" data-stat="shrines"><dt>Shrines</dt><dd>${round1.shrines}</dd></div>
              </dl>
            </section>
            <section class="coop-player-col is-auditor" data-player="${round1.auditorActor}" data-role="auditor">
              <header class="coop-col-head">
                <span class="coop-col-halo is-auditor" aria-hidden="true"></span>
                <div><b>P${round1.auditorActor}</b><small>ROUND 1 AUDITOR · CRIMSON</small></div>
              </header>
              <dl class="coop-col-stats">
                <div class="coop-col-stat" data-stat="crosswinds"><dt>Crosswinds</dt><dd>${round1.auditorStats.crosswinds}</dd></div>
                <div class="coop-col-stat" data-stat="lures"><dt>Lure Signs</dt><dd>${round1.auditorStats.lures}</dd></div>
                <div class="coop-col-stat" data-stat="form27b"><dt>Form 27B Jams</dt><dd>${round1.auditorStats.form27bs}</dd></div>
              </dl>
            </section>
          </div>
          <div class="coop-stamps">
            <div class="coop-stamp is-handoff">
              <small>Round 2 Assignment</small>
              <b>P${nextGuardian} GUARDIAN vs. P${nextAuditor} AUDITOR</b>
              <span>${escapeHtml(targetCopy)}</span>
              ${sharedKeyboardSwapNote(coopInput, nextGuardian, nextAuditor, 'Auditor')}
            </div>
          </div>
        </article>
      </div>
      <div class="folder-pane" data-pane="log"></div>
      <div class="folder-pane" data-pane="pay"></div>
    </div>`;
}

function auditorPlayerColumn(
  player: PlayerSlot,
  guardianRun: AuditorRoundResult,
  auditorRun: AuditorRoundResult,
  stamp: AuditStamp,
): string {
  return (
    `<section class="coop-player-col auditor-verdict-col ${stampClass(stamp)}" data-player="${player}" data-stamp="${escapeHtml(stamp)}">` +
    `<header class="coop-col-head">` +
    `<span class="coop-col-halo ${stamp === 'PROMOTED' ? 'is-guardian' : stamp === 'AUDITED OUT' ? 'is-auditor' : 'is-p1'}" aria-hidden="true"></span>` +
    `<div><b>P${player}</b><small>${escapeHtml(stamp)}</small></div>` +
    `</header>` +
    `<p class="auditor-subhead">As Guardian (Round ${guardianRun.round})</p>` +
    `<dl class="coop-col-stats">` +
    `<div class="coop-col-stat" data-stat="deaths"><dt>Deaths</dt><dd>${guardianRun.deaths}${roundEndBadge(guardianRun)}</dd></div>` +
    `<div class="coop-col-stat" data-stat="time"><dt>Time</dt><dd>${escapeHtml(formatClimbTime(guardianRun.timeMs))}</dd></div>` +
    `<div class="coop-col-stat" data-stat="shrines"><dt>Shrines</dt><dd>${guardianRun.shrines}</dd></div>` +
    `</dl>` +
    `<p class="auditor-subhead">As Auditor (Round ${auditorRun.round})</p>` +
    `<dl class="coop-col-stats is-compact">` +
    `<div class="coop-col-stat" data-stat="crosswinds"><dt>Crosswinds</dt><dd>${auditorRun.auditorStats.crosswinds}</dd></div>` +
    `<div class="coop-col-stat" data-stat="lures"><dt>Lures</dt><dd>${auditorRun.auditorStats.lures}</dd></div>` +
    `<div class="coop-col-stat" data-stat="form27b"><dt>Form 27B Jams</dt><dd>${auditorRun.auditorStats.form27bs}</dd></div>` +
    `</dl>` +
    `</section>`
  );
}

/** Two-column Heaven HR Audit Verdict shown after Round 2 of The Auditor's Shift. */
export function auditorVerdictHtml(
  sim: Sim,
  round1: AuditorRoundResult,
  round2: AuditorRoundResult,
): string {
  const verdict = evaluateAuditorMatch(round1, round2);
  const levelName = sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit';
  const shiftLabel = sim.auditorShift?.shiftLength === 'quick' ? 'Quick Shift (2 Checkpoints)' : 'Full Mountain';
  const g1 = round1.guardianActor === 1 ? round1 : round2;
  const g2 = round1.guardianActor === 2 ? round1 : round2;
  const a1 = round1.auditorActor === 1 ? round1 : round2;
  const a2 = round1.auditorActor === 2 ? round1 : round2;

  const marginNote = verdict.hungTribunal
    ? 'Identical negligence on both shifts. Heaven HR declines to issue a promotion.'
    : verdict.reason === 'time'
      ? `Tied on deaths — P${verdict.winner} wins on faster climb time.`
      : verdict.reason === 'progress'
        ? `Both shifts hit the 10-death mercy cap — P${verdict.winner} escorted Gary further.`
        : `P${verdict.winner} kept Gary alive with fewer casualties on Guardian duty.`;

  const stampsHtml = verdict.hungTribunal
    ? `<div class="coop-stamp is-mutual is-hung"><small>Heaven HR Audit Verdict</small><b>HUNG TRIBUNAL</b><span>${escapeHtml(marginNote)}</span></div>`
    : `<div class="coop-stamp is-employee is-promoted"><small>Heaven HR Audit Verdict</small><b>PROMOTED · P${verdict.winner}</b><span>${escapeHtml(marginNote)}</span></div>` +
      `<div class="coop-stamp is-liability is-audited-out"><small>Heaven HR Notice</small><b>AUDITED OUT · P${verdict.loser}</b><span>Reassigned to filing Form 27B in triplicate.</span></div>`;

  return `${folderChrome(sim)}
    <div class="folder-form coop-folder auditor-folder" data-code="AUDIT VERDICT">
      <div class="folder-pane" data-pane="summit">
        <article class="coop-blame-report auditor-verdict" data-winner="${verdict.winner ?? 'tie'}">
          <header class="coop-report-head">
            <div>
              <span class="form-no">Heaven HR · The Auditor’s Shift · Audit Verdict</span>
              <h2>${escapeHtml(levelName)}</h2>
              <p class="coop-report-meta">${escapeHtml(shiftLabel)} · 2-Round Role Swap · Solo records untouched</p>
            </div>
            <span class="coop-report-stamp" aria-hidden="true">${verdict.hungTribunal ? 'HUNG TRIBUNAL' : `P${verdict.winner} WINS`}</span>
          </header>
          <div class="coop-columns">
            ${auditorPlayerColumn(1, g1, a1, verdict.stampFor(1))}
            ${auditorPlayerColumn(2, g2, a2, verdict.stampFor(2))}
          </div>
          <div class="coop-stamps">${stampsHtml}</div>
        </article>
      </div>
      <div class="folder-pane" data-pane="log"></div>
      <div class="folder-pane" data-pane="pay"></div>
    </div>`;
}

function friendStampClass(stamp: FriendStamp): string {
  if (stamp === 'PROMOTED') return 'is-promoted';
  if (stamp === 'FIRED') return 'is-audited-out';
  return 'is-hung';
}

/** Round 1 -> Round 2 "SHIFT CHANGE" intermission handoff for Keep Your Friend Alive. */
export function friendShiftChangeHtml(
  sim: Sim,
  round1: FriendRoundResult,
  coopInput?: CoopInputConfig | null,
): string {
  const levelName = sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit';
  const shiftLabel = sim.friendMode?.shiftLength === 'quick' ? 'Quick Shift (2 Checkpoints)' : 'Full Mountain';
  const nextGuardian = round1.garyActor;
  const nextGary = round1.guardianActor;
  const targetCopy = round1.mercyEnded
    ? `Finish the shift cleanly (or pass ${Math.round(round1.progress * 100)}% progress) to win.`
    : `Beat ${round1.deaths} death${round1.deaths === 1 ? '' : 's'} (tiebreak: faster than ${formatClimbTime(round1.timeMs)}).`;

  return `${folderChrome(sim)}
    <div class="folder-form coop-folder auditor-folder friend-folder" data-code="SHIFT CHANGE">
      <div class="folder-pane" data-pane="summit">
        <article class="coop-blame-report friend-shift-change" data-round="1">
          <header class="coop-report-head">
            <div>
              <span class="form-no">Heaven HR · Keep Your Friend Alive · Round 1 Complete</span>
              <h2>${escapeHtml(levelName)}</h2>
              <p class="coop-report-meta">${escapeHtml(shiftLabel)} · Swap roles for Round 2 · Solo records untouched</p>
            </div>
            <span class="coop-report-stamp is-shift-change" aria-hidden="true">SHIFT CHANGE</span>
          </header>
          <div class="coop-columns">
            <section class="coop-player-col is-guardian" data-player="${round1.guardianActor}" data-role="guardian">
              <header class="coop-col-head">
                <span class="coop-col-halo is-guardian" aria-hidden="true"></span>
                <div><b>P${round1.guardianActor}</b><small>ROUND 1 GUARDIAN · GOLD</small></div>
              </header>
              <dl class="coop-col-stats">
                <div class="coop-col-stat" data-stat="deaths"><dt>Deaths</dt><dd>${round1.deaths}${roundEndBadge(round1)}</dd></div>
                <div class="coop-col-stat" data-stat="time"><dt>Time</dt><dd>${escapeHtml(formatClimbTime(round1.timeMs))}</dd></div>
                <div class="coop-col-stat" data-stat="shrines"><dt>Shrines</dt><dd>${round1.shrines}</dd></div>
              </dl>
            </section>
            <section class="coop-player-col is-gary" data-player="${round1.garyActor}" data-role="gary">
              <header class="coop-col-head">
                <span class="coop-col-halo is-gary" aria-hidden="true"></span>
                <div><b>P${round1.garyActor}</b><small>ROUND 1 PLAYABLE GARY · MINT</small></div>
              </header>
              <dl class="coop-col-stats">
                <div class="coop-col-stat" data-stat="jumps"><dt>Jumps</dt><dd>${round1.garyStats.jumps}</dd></div>
                <div class="coop-col-stat" data-stat="dives"><dt>Ragdoll Dives</dt><dd>${round1.garyStats.dives}</dd></div>
                <div class="coop-col-stat" data-stat="sunPulls"><dt>Sun-Pulls Triggered</dt><dd>${round1.garyStats.sunPulls}</dd></div>
              </dl>
            </section>
          </div>
          <div class="coop-stamps">
            <div class="coop-stamp is-handoff">
              <small>Round 2 Assignment</small>
              <b>P${nextGuardian} GUARDIAN vs. P${nextGary} GARY</b>
              <span>${escapeHtml(targetCopy)}</span>
              ${sharedKeyboardSwapNote(coopInput, nextGuardian, nextGary, 'Playable Gary')}
            </div>
          </div>
        </article>
      </div>
      <div class="folder-pane" data-pane="log"></div>
      <div class="folder-pane" data-pane="pay"></div>
    </div>`;
}

function friendPlayerColumn(
  player: PlayerSlot,
  guardianRun: FriendRoundResult,
  garyRun: FriendRoundResult,
  stamp: FriendStamp,
): string {
  return (
    `<section class="coop-player-col auditor-verdict-col ${friendStampClass(stamp)}" data-player="${player}" data-stamp="${escapeHtml(stamp)}">` +
    `<header class="coop-col-head">` +
    `<span class="coop-col-halo ${stamp === 'PROMOTED' ? 'is-guardian' : stamp === 'FIRED' ? 'is-gary' : 'is-p1'}" aria-hidden="true"></span>` +
    `<div><b>P${player}</b><small>${escapeHtml(stamp)}</small></div>` +
    `</header>` +
    `<p class="auditor-subhead">As Guardian (Round ${guardianRun.round})</p>` +
    `<dl class="coop-col-stats">` +
    `<div class="coop-col-stat" data-stat="deaths"><dt>Deaths</dt><dd>${guardianRun.deaths}${roundEndBadge(guardianRun)}</dd></div>` +
    `<div class="coop-col-stat" data-stat="time"><dt>Time</dt><dd>${escapeHtml(formatClimbTime(guardianRun.timeMs))}</dd></div>` +
    `<div class="coop-col-stat" data-stat="shrines"><dt>Shrines</dt><dd>${guardianRun.shrines}</dd></div>` +
    `</dl>` +
    `<p class="auditor-subhead">As Playable Gary (Round ${garyRun.round})</p>` +
    `<dl class="coop-col-stats is-compact">` +
    `<div class="coop-col-stat" data-stat="jumps"><dt>Jumps</dt><dd>${garyRun.garyStats.jumps}</dd></div>` +
    `<div class="coop-col-stat" data-stat="dives"><dt>Ragdoll Dives</dt><dd>${garyRun.garyStats.dives}</dd></div>` +
    `<div class="coop-col-stat" data-stat="sunPulls"><dt>Sun-Pulls Triggered</dt><dd>${garyRun.garyStats.sunPulls}</dd></div>` +
    `</dl>` +
    `</section>`
  );
}

/** Two-column Final Verdict shown after Round 2 of Keep Your Friend Alive. */
export function friendVerdictHtml(
  sim: Sim,
  round1: FriendRoundResult,
  round2: FriendRoundResult,
): string {
  const verdict = evaluateFriendMatch(round1, round2);
  const levelName = sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit';
  const shiftLabel = sim.friendMode?.shiftLength === 'quick' ? 'Quick Shift (2 Checkpoints)' : 'Full Mountain';
  const g1 = round1.guardianActor === 1 ? round1 : round2;
  const g2 = round1.guardianActor === 2 ? round1 : round2;
  const p1Gary = round1.garyActor === 1 ? round1 : round2;
  const p2Gary = round1.garyActor === 2 ? round1 : round2;

  const marginNote = verdict.tied
    ? 'Both friends proved equally impossible to supervise. Heaven HR files this under mutually doomed.'
    : verdict.reason === 'time'
      ? `Tied on deaths — P${verdict.winner} wins on faster escort time.`
      : verdict.reason === 'progress'
        ? `Both shifts hit the 10-death mercy cap — P${verdict.winner} escorted Gary further.`
        : `P${verdict.winner} kept their friend alive with fewer casualties on Guardian duty.`;

  const stampsHtml = verdict.tied
    ? `<div class="coop-stamp is-mutual is-hung"><small>Heaven HR Final Verdict</small><b>MUTUALLY DOOMED</b><span>${escapeHtml(marginNote)}</span></div>`
    : `<div class="coop-stamp is-employee is-promoted"><small>Heaven HR Final Verdict</small><b>PROMOTED · P${verdict.winner}</b><span>${escapeHtml(marginNote)}</span></div>` +
      `<div class="coop-stamp is-liability is-audited-out"><small>Heaven HR Notice</small><b>FIRED · P${verdict.loser}</b><span>Relieved of friendship supervision duties effective immediately.</span></div>`;

  return `${folderChrome(sim)}
    <div class="folder-form coop-folder auditor-folder friend-folder" data-code="FINAL VERDICT">
      <div class="folder-pane" data-pane="summit">
        <article class="coop-blame-report friend-verdict" data-winner="${verdict.winner ?? 'tie'}">
          <header class="coop-report-head">
            <div>
              <span class="form-no">Heaven HR · Keep Your Friend Alive · Final Verdict</span>
              <h2>${escapeHtml(levelName)}</h2>
              <p class="coop-report-meta">${escapeHtml(shiftLabel)} · 2-Round Role Swap · Solo records untouched</p>
            </div>
            <span class="coop-report-stamp" aria-hidden="true">${verdict.tied ? 'MUTUALLY DOOMED' : `P${verdict.winner} WINS`}</span>
          </header>
          <div class="coop-columns">
            ${friendPlayerColumn(1, g1, p1Gary, verdict.stampFor(1))}
            ${friendPlayerColumn(2, g2, p2Gary, verdict.stampFor(2))}
          </div>
          <div class="coop-stamps">${stampsHtml}</div>
        </article>
      </div>
      <div class="folder-pane" data-pane="log"></div>
      <div class="folder-pane" data-pane="pay"></div>
    </div>`;
}

function doubleBookingPlayerColumn(
  slot: PlayerSlot,
  stats: DoubleBookingPlayerStats,
  result: DoubleBookingResult,
): string {
  const isWinner = result.winner === slot;
  const finishText = result.tied
    ? `TIED · ${formatClimbTime(result.timeMs)}`
    : isWinner
      ? `WINNER · ${formatClimbTime(result.timeMs)}`
      : `${Math.round(result.progress[slot] * 100)}%`;
  const warpBadge =
    stats.warps > 0 ? `<small>incl. ${stats.warps} warp${stats.warps === 1 ? '' : 's'}</small>` : '';
  return (
    `<section class="coop-player-col is-p${slot}${isWinner ? ' is-employee is-promoted' : ''}" data-player="${slot}">` +
    `<header class="coop-col-head">` +
    `<span class="coop-col-halo is-p${slot}" aria-hidden="true"></span>` +
    `<div><b>P${slot}</b><small>${slot === 1 ? 'GOLD-BEANIE GARY' : 'BLUE-BEANIE GARY'}</small></div>` +
    `</header>` +
    `<dl class="coop-col-stats">` +
    `<div class="coop-col-stat" data-stat="finish"><dt>Status / Finish</dt><dd>${escapeHtml(finishText)}</dd></div>` +
    `<div class="coop-col-stat" data-stat="deaths"><dt>Deaths</dt><dd>${stats.deaths}${warpBadge}</dd></div>` +
    `<div class="coop-col-stat" data-stat="saves"><dt>Saves</dt><dd>${stats.saves}</dd></div>` +
    `<div class="coop-col-stat" data-stat="sabotageKills"><dt>Sabotage Kills</dt><dd>${stats.sabotageKills}</dd></div>` +
    `<div class="coop-col-stat" data-stat="faith"><dt>Faith Spent</dt><dd>${Math.round(stats.faithSpent)}</dd></div>` +
    `</dl>` +
    `<p class="coop-col-footer">${stats.casts} cast${stats.casts === 1 ? '' : 's'}</p>` +
    `</section>`
  );
}

/** Two-column Heaven HR Race Report shown in the Run Summary folder for Double Booking races. */
export function doubleBookingReportHtml(sim: Sim): string {
  const db = sim.doubleBooking;
  const result: DoubleBookingResult = sim.doubleBookingResult() ?? {
    winner: null,
    tied: true,
    goalX: sim.level.summitX,
    timeMs: Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now),
    progress: { 1: 1, 2: 1 },
    stats: createDoubleBookingStats(),
  };
  const levelName = sim.level.name ?? getLevel(sim.level.id)?.name ?? 'Summit';
  const shiftLabel = db?.config.shiftLength === 'quick' ? 'Quick Shift (2 Checkpoints)' : 'Full Mountain';
  const headerStamp = result.tied ? 'DEAD HEAT' : `P${result.winner} WINS`;

  let verdictTitle: string;
  let verdictCopy: string;
  let verdictCls: string;
  if (result.tied || result.winner === null) {
    verdictTitle = 'DEAD HEAT — DOUBLE PAPERWORK';
    verdictCopy = 'Both Garys crossed on the exact same tick. Heaven HR is filing two identical forms.';
    verdictCls = 'is-mutual is-hung';
  } else if (result.stats[result.winner].sabotageKills > 0) {
    const k = result.stats[result.winner].sabotageKills;
    verdictTitle = 'SABOTAGE CITATION';
    verdictCopy = `P${result.winner} won the race with ${k} sabotage kill${k === 1 ? '' : 's'} on the rival Gary. HR approves reluctantly.`;
    verdictCls = 'is-employee is-promoted';
  } else {
    verdictTitle = 'FIRST TO THE SUN';
    verdictCopy = `P${result.winner} escorted their Gary to the finish first in ${formatClimbTime(result.timeMs)}.`;
    verdictCls = 'is-employee is-promoted';
  }

  return `${folderChrome(sim)}
    <div class="folder-form coop-folder double-booking-folder" data-code="RACE REPORT">
      <div class="folder-pane" data-pane="summit">
        <article class="coop-blame-report double-booking-report" data-winner="${result.tied ? 'tie' : result.winner ?? 'tie'}">
          <header class="coop-report-head">
            <div>
              <span class="form-no">Heaven HR · Double Booking · Race Report</span>
              <h2>${escapeHtml(levelName)}</h2>
              <p class="coop-report-meta">${escapeHtml(shiftLabel)} · 2P Same-Screen Race · Solo records untouched</p>
            </div>
            <span class="coop-report-stamp" aria-hidden="true">${escapeHtml(headerStamp)}</span>
          </header>
          <div class="coop-columns">
            ${doubleBookingPlayerColumn(1, result.stats[1], result)}
            ${doubleBookingPlayerColumn(2, result.stats[2], result)}
          </div>
          <div class="coop-stamps">
            <div class="coop-stamp ${verdictCls}">
              <small>Heaven HR Race Verdict</small>
              <b>${escapeHtml(verdictTitle)}</b>
              <span>${escapeHtml(verdictCopy)}</span>
            </div>
          </div>
        </article>
      </div>
      <div class="folder-pane" data-pane="log"></div>
      <div class="folder-pane" data-pane="pay"></div>
    </div>`;
}
