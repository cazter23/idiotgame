import type { Sim, SimEvent } from '../sim/sim';
import type { Renderer } from '../render/renderer';
import type { Input } from './input';
import { ENERGY, POWERS } from '../sim/config';
import { gustStrength } from '../sim/powers';
import './hud.css';

/** HTML overlay: Faith meter, stats, messages, Gary's speech bubble, and the death card. */
export class Hud {
  private root: HTMLElement;
  private faithFill: HTMLElement;
  private faithCostPreview: HTMLElement;
  private faith: HTMLElement;
  private ascent: HTMLElement;
  private stats: HTMLElement;
  private msg: HTMLElement;
  private bubble: HTMLElement;
  private drown: HTMLElement;
  private drownFill: HTMLElement;
  private card: HTMLElement;
  private cardTitle: HTMLElement;
  private cardSub: HTMLElement;
  private deniedUntil = 0;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud', parent);
    const top = el('div', 'hud-top', this.root);
    this.faith = el('div', 'faith', top);
    el('span', 'faith-label', this.faith).textContent = 'FAITH';
    const barWrap = el('div', 'faith-wrap', this.faith);
    const bar = el('div', 'faith-bar', barWrap);
    this.faithFill = el('div', 'faith-fill', bar);
    this.faithCostPreview = el('div', 'faith-preview', bar);
    for (const cost of [POWERS.earth.cost, POWERS.boulder.cost]) {
      const tick = el('div', 'faith-tick', bar);
      tick.style.left = `${(cost / ENERGY.max) * 100}%`;
    }
    const maxGustCost = Math.round(POWERS.gust.baseCost + POWERS.gust.maxStrength * POWERS.gust.costPerStrength);
    this.stats = el('div', 'stats', top);
    this.ascent = el('div', 'ascent-fill', el('div', 'ascent', top));
    this.msg = el('div', 'msg', this.root);
    this.bubble = el('div', 'bubble', this.root);
    this.drown = el('div', 'drown', this.root);
    this.drownFill = el('div', 'drown-fill', this.drown);
    this.card = el('div', 'card', this.root);
    this.cardTitle = el('div', 'card-title', this.card);
    this.cardSub = el('div', 'card-sub', this.card);
    el('div', 'controls', this.root).innerHTML =
      `<span><svg viewBox="0 0 32 32"><path d="M3 12h16a5 5 0 1 0-5-5M2 18h24a4 4 0 1 0-4-4M6 24h11a3 3 0 1 1-3 3"/></svg>
        Gust <b>Drag</b> <small>${POWERS.gust.baseCost}–${maxGustCost}</small></span>
       <span><svg viewBox="0 0 32 32"><path fill="#cb844d" d="M7 13h18l3 16H4z"/><path fill="#ade459" d="M4 10h24v6H4z"/><path d="M12 6l4-4 4 4"/></svg>
        Raise earth <b>Right-click / Q</b> <small>${POWERS.earth.cost}</small></span>
       <span><svg viewBox="0 0 32 32"><path fill="#aebbd0" d="M3 18l5-9 13-2 8 11-5 10H8z"/><path d="M9 17l4-5h5M16 1v3M6 3l2 3M26 3l-2 3"/></svg>
        Boulder <b>F / Space</b> <small>${POWERS.boulder.cost}</small></span>
       <span class="shortcuts">R Restart · P Pause</span>`;
  }

  reset() {
    this.card.classList.remove('show');
    this.msg.classList.remove('show');
  }

  onEvents(events: SimEvent[]) {
    for (const e of events) {
      switch (e.type) {
        case 'death':
          this.showDeath(e.cause);
          break;
        case 'respawn':
          this.card.classList.remove('show');
          break;
        case 'denied':
          this.deniedUntil = performance.now() + 600;
          break;
      }
    }
  }

  private showDeath(cause: string) {
    this.cardTitle.textContent = 'GARY DIED';
    this.cardSub.textContent = cause;
    this.card.className = 'card show death';
  }

  update(sim: Sim, renderer: Renderer, preview?: Input) {
    preview?.touch?.update(sim.powers);
    const now = sim.now;
    const energyPct = (sim.powers.energy / ENERGY.max) * 100;
    this.faithFill.style.width = `${energyPct}%`;
    this.faith.classList.toggle('denied', performance.now() < this.deniedUntil);

    // Show how much Faith the current gust drag will consume.
    let gustCost = 0;
    if (preview?.dragStart) {
      const len = Math.hypot(preview.dragNow.x - preview.dragStart.x, preview.dragNow.y - preview.dragStart.y);
      if (len >= 12) gustCost = POWERS.gust.baseCost + gustStrength(len) * POWERS.gust.costPerStrength;
    }
    if (gustCost > 0) {
      const costPct = Math.min(energyPct, (gustCost / ENERGY.max) * 100);
      this.faithCostPreview.style.display = 'block';
      this.faithCostPreview.style.left = `${Math.max(0, energyPct - costPct)}%`;
      this.faithCostPreview.style.width = `${costPct}%`;
      this.faithCostPreview.classList.toggle('over', gustCost > sim.powers.energy);
    } else {
      this.faithCostPreview.style.display = 'none';
    }

    const progress = (sim.gary.x - sim.level.start.x) / (sim.level.summitX - sim.level.start.x);
    this.ascent.style.width = Math.max(0, Math.min(1, progress)) * 100 + '%';
    this.stats.innerHTML =
      `Altitude <b>${sim.altitude.toFixed(0)} m</b> <span class="dim">(best ${sim.bestAlt.toFixed(0)} m)</span>` +
      `<br>Deaths <b>${sim.deaths}</b> &nbsp; Shrines <b>${sim.shrines.length}</b>`;

    const m = sim.message_;
    if (now < m.until) {
      if (this.msg.textContent !== m.text) this.msg.textContent = m.text;
      this.msg.classList.add('show');
    } else this.msg.classList.remove('show');

    const g = sim.gary;
    const head = renderer.garyHeadScreen();
    const speaking = now < g.speech.until && g.speech.text;
    this.bubble.classList.toggle('show', !!speaking);
    if (speaking) {
      if (this.bubble.textContent !== g.speech.text) this.bubble.textContent = g.speech.text;
      this.bubble.style.transform = `translate(${head.x}px, ${head.y}px) translate(-50%, -100%)`;
    }
    const drowning = g.drown > 0.05 && g.alive;
    this.drown.classList.toggle('show', drowning);
    if (drowning) {
      this.drownFill.style.width = `${(1 - g.drown) * 100}%`;
      this.drown.style.transform = `translate(${head.x}px, ${head.y - (speaking ? 44 : 6)}px) translate(-50%, -100%)`;
    }
  }
}

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}
