import type { SprintSplitDef } from '../../sim/level';
import { pickLine, SUMMIT } from '../../sim/lines';
import { caseNumberForLevel } from '../../sim/progression';
import type { PowerKind, SpotPowerKind } from '../../sim/powers';
import type { Sim } from '../../sim/sim';
import {
  evaluateSplitDelta,
  formatSplitDelta,
  formatSprintTime,
  isCurrentCourseRevision,
  parseAllRecords,
  parseAllSprintRecords,
  SPRINT_BESTS_KEY,
  type RecordsByLevel,
  type SprintMedal,
  type SprintRecord,
  type SprintRecordsByLevel,
} from '../run-records';
import { loadoutMeta } from '../power-meta';

export const BESTS_KEY = 'keep-gary-alive:run-records';

export const CAMERA_ICON =
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">` +
  `<path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" fill="#fff3d6"/><circle cx="12" cy="13.2" r="3.6" fill="#9fd4ee"/></svg>`;

export const PROMO_POWER_LABELS: Record<SpotPowerKind, string> = {
  earth: 'Raise Earth',
  boulder: 'Sky Boulder',
  nimbus: 'Nimbus Cloud',
  tether: 'Halo Tether',
  chrono: 'Chrono Bubble',
};

export function medalLabel(medal: SprintMedal | null) {
  if (!medal) return 'No Medal';
  return medal[0].toUpperCase() + medal.slice(1);
}

export const MEDAL_TIERS: readonly SprintMedal[] = ['bronze', 'silver', 'gold', 'deity'];

export const MEDAL_PALETTES: Record<SprintMedal, {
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

export function sprintMedalIcon(medal: SprintMedal | null) {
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
export function sprintSplitBreakdown(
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
export function folderChrome(sim: Sim): string {
  const num = caseNumberForLevel(sim.level.id);
  const tag = num ? `<span>${escapeHtml(num)}</span>` : '';
  return `<span class="folder-label"><span>Heaven HR · Form 7-B</span>${tag}</span>
    <div class="snapshot">
      <span class="photo-sticker" aria-hidden="true"></span>
      <canvas width="480" height="320" role="img" aria-label="Gary at the summit"></canvas>
      <p class="run-quip">${pickLine(SUMMIT, Math.random)}</p>
    </div>`;
}

export const HR_NOTES: Record<string, readonly string[]> = {
  pb: ['Fastest idiot on file. Framing this.', 'New record. HR is suspicious.', 'Personal best. Gary thinks it was the wind.'],
  official: ['Clean paperwork. Rare.', 'Filed under: somehow fine.', 'Approved. Do not ask how.'],
  unranked: ['Nice pace. Shame nobody was watching.', 'Off the record. Like most of Gary.', 'Great run. Wrong form.'],
  practice: ['Practice shift. Unpaid, unfiled, unbothered.', 'Rehearsal noted. Bandages were real.'],
  flawless: ['Zero deaths. HR assumes a typo.', 'Not a scratch. Gary credits his legs.'],
  friendly: ['Some of those deaths were you. Noted.', 'Friendly fire logged. Smile for the file.'],
  rough: ['Bandage budget exceeded. Again.', 'Gary is fine. Gary is always fine.'],
};

export function hrNote(kind: keyof typeof HR_NOTES): string {
  const pool = HR_NOTES[kind] ?? HR_NOTES.official;
  return `<p class="hr-note">${pool[Math.floor(Math.random() * pool.length)]} <i>—HR</i></p>`;
}

export function statChip(label: string, result: string | number, quiet = false): string {
  return `<div${quiet ? ' class="is-quiet"' : ''}><dt>${label}</dt><dd>${result}</dd></div>`;
}

export function pantheonStamps(gods: readonly string[]): string {
  if (!gods.length) return '<p class="pantheon-empty">No gods on file. Gary credits his legs.</p>';
  return `<p class="pantheon-stamps">${gods.map((god) => `<span>${escapeHtml(god)}</span>`).join('')}</p>`;
}

export function splitDeltaCell(deltaMs: number | null, gold: boolean): string {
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

export function formatSegmentTime(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(2)} s`;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sprintMedalBar(medal: SprintMedal | null, nextMedal: SprintMedal | null) {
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

export function value(label: string, result: string | number, newBest = false) {
  return `<div><dt>${label}</dt><dd>${result}${newBest ? '<strong>New best!</strong>' : ''}</dd></div>`;
}

export function sprintKitHtml(loadout: readonly PowerKind[]): string {
  const pills = loadoutMeta(loadout)
    .map((meta) => `<span class="sprint-kit-pill" data-power-kit="${meta.kind}">${meta.icon()}<span>${meta.label}</span></span>`)
    .join('');
  return `<div class="sprint-kit-strip" aria-label="Sprint loadout">${pills}</div>`;
}

export function skillRecap(sim: Sim): string {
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

export function readAllBests(fallback: RecordsByLevel): RecordsByLevel {
  try {
    return parseAllRecords(localStorage.getItem(BESTS_KEY));
  } catch {
    // Only fall back to in-memory records when storage itself is unavailable.
    return fallback;
  }
}

export function readAllSprintBests(fallback: SprintRecordsByLevel): SprintRecordsByLevel {
  try {
    return parseAllSprintRecords(localStorage.getItem(SPRINT_BESTS_KEY));
  } catch {
    return fallback;
  }
}
