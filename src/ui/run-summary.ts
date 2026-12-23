import type { Sim } from '../sim/sim';
import { pickLine, SUMMIT } from '../sim/lines';
import { activeBonusChallenges, activeChallenges } from './challenges';
import {
  SPRINT_BESTS_KEY,
  formatSprintTime,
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

export class RunSummary {
  private bestsByLevel: RecordsByLevel = {};
  private sprintBestsByLevel: SprintRecordsByLevel = {};

  constructor(private root: HTMLElement) {}

  clearBests() {
    this.bestsByLevel = {};
    this.sprintBestsByLevel = {};
    try {
      localStorage.removeItem(BESTS_KEY);
      localStorage.removeItem(SPRINT_BESTS_KEY);
    } catch {
      // Ignore storage errors when storage is unavailable.
    }
  }

  getAllBests(): RecordsByLevel {
    this.bestsByLevel = this.readAllBests();
    return { ...this.bestsByLevel };
  }

  getBest(levelId: string): RunRecords | null {
    this.bestsByLevel = this.readAllBests();
    return this.bestsByLevel[levelId] ?? null;
  }

  getAllSprintBests(): SprintRecordsByLevel {
    this.sprintBestsByLevel = this.readAllSprintBests();
    return { ...this.sprintBestsByLevel };
  }

  getSprintBest(levelId: string): SprintRecord | null {
    this.sprintBestsByLevel = this.readAllSprintBests();
    return this.sprintBestsByLevel[levelId] ?? null;
  }

  // Copy the winning frame before WebGL clears its drawing buffer.
  capture(source: HTMLCanvasElement, head: { x: number; y: number }) {
    const photo = this.root.querySelector('canvas')!;
    const rect = source.getBoundingClientRect();
    const w = Math.min(source.width, source.height * 0.7);
    const h = w * photo.height / photo.width;
    const x = (head.x - rect.left) * source.width / rect.width;
    const y = (head.y - rect.top) * source.height / rect.height;
    photo.getContext('2d')?.drawImage(source,
      Math.max(0, Math.min(source.width - w, x - w / 2)),
      Math.max(0, Math.min(source.height - h, y - h * 0.42)),
      w, h, 0, 0, photo.width, photo.height);
  }

  show(sim: Sim, recordEligible: boolean) {
    if (sim.mode === 'sprint') {
      this.showSprint(sim, recordEligible);
      return;
    }
    const isPractice = !recordEligible;
    const modes = activeChallenges(sim.modifiers);
    recordEligible = recordEligible && modes.length === 0;
    const elapsedMs = Math.round(sim.now);
    const levelId = sim.level.id;
    this.bestsByLevel = this.readAllBests();
    let bests: RunRecords | null = this.bestsByLevel[levelId] ?? null;
    let newTime = false;
    let newDeaths = false;
    if (recordEligible) {
      const result = updateRecords(bests, elapsedMs, sim.deaths);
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
    const badges = reviewed.badges;
    const pantheon = [...new Set(sim.shrines.map((s) => s.to))];
    this.root.innerHTML = `
      <div class="report">
        <div>
          <dl class="run-values">
            ${value('Climb time', formatClimbTime(elapsedMs))}
            ${value('Deaths', sim.deaths)}
            ${value('Friendly fire', sim.friendlyFireDeaths)}
            ${value('Shrines built', sim.shrines.length)}
          </dl>
          ${recordEligible ? '' : `<small>${modes.join(' + ') || 'Practice'} · Personal bests paused</small>`}
          <p class="run-quip">${pickLine(SUMMIT, Math.random)}</p>
        </div>
        <div class="snapshot">
          <canvas width="480" height="320" role="img" aria-label="Gary at the summit"></canvas>
          <b class="verdict${isPractice ? ' practice' : ''}">${verdict}</b>
        </div>
      </div>
      ${sim.level.caseFile ? `<div class="run-epilogue"><b>Case closed · ${sim.level.caseFile.code}</b><p>${sim.level.caseFile.epilogue}</p></div>` : ''}
      <details>
        <summary>Badges, records &amp; incident log</summary>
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
          </div>
          <div class="run-causes">
            <h2>Gary’s Pantheon</h2>
            <p>${pantheon.join(' · ') || 'No gods on file. Gary credits his legs.'}</p>
            <h2>Deaths by cause</h2>
            ${causes.length ? `<dl class="run-values">
              ${causes.map(({ label, count }) => value(label, count)).join('')}
            </dl>` : '<p>Gary made it in one piece!</p>'}
          </div>
        </div>
      </details>`;
  }

  private showSprint(sim: Sim, recordEligible: boolean) {
    const elapsedMs = Math.round(sim.now);
    const targets = sim.level.sprint;
    const modifiers = sim.modifiers ?? {};
    const official =
      recordEligible &&
      Boolean(modifiers.ironGary) &&
      !modifiers.extraDumb &&
      !modifiers.clumsyGod;
    const medal = targets ? sprintMedalForTime(elapsedMs, targets) : null;
    const peakZeal = Math.max(0, Math.min(1, sim.peakZeal ?? 0));
    const featherLandings = sim.featherLandings ?? 0;
    const miracles = sim.miracles ?? 0;
    const deaths = sim.deaths ?? 0;
    const bonusTags = activeBonusChallenges(modifiers);
    let newPB = false;
    this.sprintBestsByLevel = this.readAllSprintBests();

    if (official) {
      const candidate: SprintRecord = { fastestMs: elapsedMs, medal, peakZeal, featherLandings };
      const previous = this.sprintBestsByLevel[sim.level.id] ?? null;
      const result = updateSprintRecord(previous, candidate);
      this.sprintBestsByLevel[sim.level.id] = result.record;
      newPB = result.newBest;
      try {
        localStorage.setItem(SPRINT_BESTS_KEY, JSON.stringify(this.sprintBestsByLevel));
      } catch {
        // Keep the record for this session when storage is unavailable.
      }
    }

    const next = targets ? nextSprintMedal(elapsedMs, targets) : null;
    const nextText = next
      ? `${(next.deltaMs / 1000).toFixed(2)} s to ${medalLabel(next.medal)}`
      : 'Top tier achieved!';
    const unrankedTags: string[] = [];
    if (!modifiers.ironGary) unrankedTags.push('Practice');
    if (!recordEligible) unrankedTags.push('Unranked run');
    for (const tag of bonusTags) unrankedTags.push(tag);
    const wouldMedal = medal ? `${medalLabel(medal)} pace` : 'No medal pace';
    const unrankedHtml = official
      ? ''
      : `<div class="sprint-unranked">
          <b>Unranked</b>
          ${unrankedTags.map((tag) => `<span class="tag-pill">${tag}</span>`).join('')}
          <small>${wouldMedal} · No Official Sprint PBs or Medals</small>
        </div>`;
    const verdictLabel = official
      ? 'Official Sprint'
      : !modifiers.ironGary
        ? 'Unranked · Practice'
        : bonusTags.length
          ? 'Unranked · Modifiers'
          : 'Unranked Sprint';
    const pbHtml = newPB && official ? '<div class="new-pb">New Sprint PB!</div>' : '';
    const medalEmblem = sprintMedalIcon(medal);
    const tierBar = sprintMedalBar(medal, next?.medal ?? null);

    this.root.innerHTML = `
      <div class="report sprint-report">
        <div>
          <div class="sprint-headline">
            <span class="sprint-time-label">Final time</span>
            <div class="sprint-time">${formatSprintTime(elapsedMs)}</div>
            <div class="medal-stamp is-${medal ?? 'none'}">${medalEmblem}<span class="medal-stamp-label">${medalLabel(medal)}</span></div>
          </div>
          ${pbHtml}
          ${unrankedHtml}
          <div class="next-medal">${tierBar}<span class="next-medal-text">${nextText}</span></div>
          <dl class="run-values sprint-stats">
            ${value('Peak Zeal', `${Math.round(peakZeal * 100)}%`)}
            ${value('Feather Landings', featherLandings)}
            ${value('Miracles', miracles)}
            ${!modifiers.ironGary ? value('Deaths', deaths) : ''}
          </dl>
        </div>
        <div class="snapshot">
          <canvas width="480" height="320" role="img" aria-label="Gary at the summit"></canvas>
          <b class="verdict${official ? '' : ' practice'}">${verdictLabel}</b>
        </div>
      </div>
      ${sim.level.caseFile ? `<div class="run-epilogue"><b>Case closed · ${sim.level.caseFile.code}</b><p>${sim.level.caseFile.epilogue}</p></div>` : ''}
      <details>
        <summary>Sprint details &amp; incident log</summary>
        <div class="run-details">
          <div>
            <h2>Sprint summary</h2>
            <p>${official ? 'Official One Life run on the canonical seed.' : 'Practice or modifier run — bonus tags only, no Official Sprint PB.'}</p>
          </div>
          <div class="run-causes">
            <h2>Gary’s Pantheon</h2>
            <p>${[...new Set((sim.shrines ?? []).map((s) => s.to))].join(' · ') || 'No gods on file. Gary credits his legs.'}</p>
          </div>
        </div>
      </details>`;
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
