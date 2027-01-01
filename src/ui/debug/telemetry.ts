import type { Sim } from '../../sim/sim';
import { chip, el } from './dom-helpers';
import type { TimeScale } from './snapshot';

export class DebugTelemetryBar {
  private readonly telemetry: HTMLElement;
  private readonly telemetryData: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly chipFrozen: HTMLElement;
  private readonly chipScale: HTMLElement;
  private readonly chipInv: HTMLElement;
  private readonly chipInf: HTMLElement;
  private readonly chipGhost: HTMLElement;
  private telemetryText = '';

  constructor(container: HTMLElement) {
    this.telemetry = el('div', 'debug-telemetry', container);
    el('span', 'debug-badge', this.telemetry).textContent = 'DEBUG';
    this.chipFrozen = chip(this.telemetry);
    this.chipFrozen.dataset.chip = 'frozen';
    this.chipScale = chip(this.telemetry);
    this.chipScale.dataset.chip = 'scale';
    this.chipInv = chip(this.telemetry);
    this.chipInv.dataset.chip = 'inv';
    this.chipInf = chip(this.telemetry);
    this.chipInf.dataset.chip = 'inf';
    this.chipGhost = chip(this.telemetry);
    this.chipGhost.dataset.chip = 'ghost';
    this.telemetryData = el('span', 'debug-telemetry-data', this.telemetry);

    this.legend = el('div', 'debug-legend', container);
    this.legend.setAttribute('aria-hidden', 'true');
    el('div', 'debug-legend-title', this.legend).textContent = 'OVERLAY KEY';
    const legendGrid = el('div', 'debug-legend-grid', this.legend);
    for (const [swatch, text] of [
      ['gary', 'Gary'],
      ['lure', 'Lure radius'],
      ['zap', 'Zap / splash'],
      ['grace', 'Grace / halo'],
      ['zone', 'Ice / wind zone'],
    ] as const) {
      const item = el('div', 'debug-legend-item', legendGrid);
      const dot = el('span', 'debug-swatch', item);
      dot.dataset.swatch = swatch;
      el('span', '', item).textContent = text;
    }
    this.legend.style.display = 'none';
  }

  setLegendVisible(visible: boolean): void {
    const next = visible ? '' : 'none';
    if (this.legend.style.display !== next) this.legend.style.display = next;
  }

  update(sim: Sim, frozen: boolean, timeScale: TimeScale): void {
    this.setChip(this.chipFrozen, 'FROZEN', frozen);
    this.setChip(this.chipScale, `${timeScale}×`, timeScale !== 1);
    this.setChip(this.chipInv, 'INVINCIBLE', sim.debug.invincible);
    this.setChip(this.chipInf, '∞ FAITH', sim.debug.infiniteFaith);
    this.setChip(this.chipGhost, 'NO LURES', sim.debug.ignoreLures);

    const g = sim.gary;
    const v = g.body.velocity;
    const parts = [
      `x: ${Math.round(g.x)} y: ${Math.round(g.y)} alt: ${Math.round(sim.altitude)}m`,
      `v: (${v.x.toFixed(1)}, ${v.y.toFixed(1)}) imp: ${g.impactSinceLastTick().toFixed(1)}`,
      `state: ${g.state} target: ${g.target?.kind ?? '—'}`,
    ];
    if (sim.mode === 'sprint') parts.push(`zeal: ${Math.round(sim.zeal * 100)}%`);
    if (sim.terrain.isIceAt(g.x)) parts.push('ice');
    if (g.inWater) parts.push('water');
    if (sim.wind.phase !== 'calm') {
      parts.push(`wind: ${sim.wind.phase}${sim.wind.sheltered ? ' (sheltered)' : ''}`);
    }
    parts.push(`seed: ${sim.seed}`);
    const line = parts.join('  ·  ');
    if (line !== this.telemetryText) {
      this.telemetryText = line;
      this.telemetryData.textContent = line;
    }
  }

  private setChip(chipEl: HTMLElement, text: string, on: boolean): void {
    if (chipEl.textContent !== text) chipEl.textContent = text;
    if (chipEl.classList.contains('on') !== on) chipEl.classList.toggle('on', on);
  }

  destroy(): void {
    this.telemetry.remove();
    this.legend.remove();
  }
}
