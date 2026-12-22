import type { Sim } from '../sim/sim';
import { pickLine, SUMMIT } from '../sim/lines';
import { activeChallenges } from './challenges';
import {
  performanceReview,
  formatClimbTime,
  parseAllRecords,
  tallyDeaths,
  updateRecords,
  type RecordsByLevel,
  type RunRecords,
} from './run-records';

export const BESTS_KEY = 'keep-gary-alive:run-records';

export class RunSummary {
  private bestsByLevel: RecordsByLevel = {};

  constructor(private root: HTMLElement) {}

  clearBests() {
    this.bestsByLevel = {};
    try {
      localStorage.removeItem(BESTS_KEY);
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

  private readAllBests(): RecordsByLevel {
    try {
      return parseAllRecords(localStorage.getItem(BESTS_KEY));
    } catch {
      // Only fall back to in-memory records when storage itself is unavailable.
      return this.bestsByLevel;
    }
  }
}

function value(label: string, result: string | number, newBest = false) {
  return `<div><dt>${label}</dt><dd>${result}${newBest ? '<strong>New best!</strong>' : ''}</dd></div>`;
}
