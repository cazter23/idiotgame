import type { Sim } from '../sim/sim';
import { pickLine, SUMMIT } from '../sim/lines';
import { formatClimbTime, parseRecords, tallyDeaths, updateRecords, type RunRecords } from './run-records';

const BESTS_KEY = 'keep-gary-alive:run-records';

export class RunSummary {
  private bests: RunRecords | null = null;

  constructor(private root: HTMLElement) {}

  show(sim: Sim, recordEligible: boolean) {
    const elapsedMs = Math.round(sim.now);
    this.bests = this.readBests();
    let newTime = false;
    let newDeaths = false;
    if (recordEligible) {
      const result = updateRecords(this.bests, elapsedMs, sim.deaths);
      this.bests = result.records;
      newTime = result.newTime;
      newDeaths = result.newDeaths;
      try {
        localStorage.setItem(BESTS_KEY, JSON.stringify(this.bests));
      } catch {
        // Keep the record for this session when storage is unavailable.
      }
    }

    const causes = tallyDeaths(sim.gary.injuries);
    this.root.innerHTML = `
      <p class="run-quip">${pickLine(SUMMIT, Math.random)}</p>
      ${recordEligible ? '' : '<p class="run-practice">This practice climb doesn’t count toward your bests.</p>'}
      <div class="run-details">
        <div>
          <dl class="run-values">
            ${value('Climb time', formatClimbTime(elapsedMs))}
            ${value('Deaths', sim.deaths)}
            ${value('Shrines built', sim.shrines.length)}
          </dl>
          <h2>Personal bests</h2>
          ${this.bests ? `<dl class="run-values">
            ${value('Fastest climb', formatClimbTime(this.bests.fastestMs), newTime)}
            ${value('Fewest deaths', this.bests.fewestDeaths, newDeaths)}
          </dl>` : '<p>Finish a full climb to set a best.</p>'}
        </div>
        <div class="run-causes">
          <h2>Deaths by cause</h2>
          ${causes.length ? `<dl class="run-values">
            ${causes.map(({ label, count }) => value(label, count)).join('')}
          </dl>` : '<p>Gary made it in one piece!</p>'}
        </div>
      </div>`;
  }

  private readBests() {
    try {
      return parseRecords(localStorage.getItem(BESTS_KEY)) ?? this.bests;
    } catch {
      return this.bests;
    }
  }
}

function value(label: string, result: string | number, newBest = false) {
  return `<div><dt>${label}</dt><dd>${result}${newBest ? '<strong>New best!</strong>' : ''}</dd></div>`;
}
