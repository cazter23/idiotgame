import {
  evaluateAuditorMatch,
  type AuditStamp,
  type AuditorRoundResult,
} from '../../sim/auditor-shift';
import { computeCoopHrSuperlatives, createCoopStats, type CoopPlayerStats, type PlayerSlot, type CoopStats } from '../../sim/coop';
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

function roundEndBadge(r: AuditorRoundResult): string {
  if (r.earlyCutoff) return '<small class="auditor-tag is-cutoff">Early cutoff</small>';
  if (r.mercyEnded) return `<small class="auditor-tag is-mercy">Mercy cap · ${Math.round(r.progress * 100)}%</small>`;
  return '';
}

function stampClass(stamp: AuditStamp): string {
  if (stamp === 'PROMOTED') return 'is-promoted';
  if (stamp === 'AUDITED OUT') return 'is-audited-out';
  return 'is-hung';
}

/** Snappy Heaven HR "SHIFT CHANGE" intermission handoff after Round 1 of The Auditor's Shift. */
export function auditorShiftChangeHtml(sim: Sim, round1: AuditorRoundResult): string {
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
