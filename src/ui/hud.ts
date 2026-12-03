import type { Sim, SimEvent } from '../sim/sim';
import type { Renderer } from '../render/renderer';
import { ENERGY, POWERS } from '../sim/config';
import './hud.css';

/** HTML overlay: Faith meter, stats, messages, Gary's speech bubble, death and win cards. */
export class Hud {
  private root: HTMLElement;
  private faithFill: HTMLElement;
  private faith: HTMLElement;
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
    const bar = el('div', 'faith-bar', this.faith);
    this.faithFill = el('div', 'faith-fill', bar);
    for (const c of [POWERS.earth.cost, POWERS.boulder.cost]) {
      const tick = el('div', 'faith-tick', bar);
      tick.style.left = `${(c / ENERGY.max) * 100}%`;
    }
    this.stats = el('div', 'stats', top);
    this.msg = el('div', 'msg', this.root);
    this.bubble = el('div', 'bubble', this.root);
    this.drown = el('div', 'drown', this.root);
    this.drownFill = el('div', 'drown-fill', this.drown);
    this.card = el('div', 'card', this.root);
    this.cardTitle = el('div', 'card-title', this.card);
    this.cardSub = el('div', 'card-sub', this.card);
    el('div', 'controls', this.root).innerHTML =
      '<b>LEFT-DRAG</b> gust of wind &nbsp;·&nbsp; <b>RIGHT-CLICK / Q</b> raise earth &nbsp;·&nbsp; <b>F / SPACE</b> drop boulder &nbsp;·&nbsp; <b>R</b> restart';
  }

  reset() {
    this.card.classList.remove('show');
    this.msg.classList.remove('show');
  }

  onEvents(events: SimEvent[], sim: Sim) {
    for (const e of events) {
      switch (e.type) {
        case 'death':
          this.showCard('GARY DIED', e.cause, 'death');
          break;
        case 'respawn':
          this.card.classList.remove('show');
          break;
        case 'denied':
          this.deniedUntil = performance.now() + 600;
          break;
        case 'win': {
          const s = e.seconds;
          this.showCard(
            'GARY MADE IT',
            `He is reaching for the sun. The sun is not reaching back.<br>` +
              `${Math.floor(s / 60)}m ${s % 60}s · ${sim.deaths} deaths · ${sim.miracles} miracles<br>Press R to do it all again.`,
            'win',
          );
          break;
        }
      }
    }
  }

  private showCard(title: string, sub: string, kind: 'death' | 'win') {
    this.cardTitle.textContent = title;
    this.cardSub.innerHTML = sub;
    this.card.className = `card show ${kind}`;
  }

  update(sim: Sim, renderer: Renderer) {
    const now = sim.now;
    this.faithFill.style.width = `${(sim.powers.energy / ENERGY.max) * 100}%`;
    this.faith.classList.toggle('denied', performance.now() < this.deniedUntil);
    this.stats.innerHTML =
      `ALTITUDE <b>${sim.altitude.toFixed(0)} m</b> <span class="dim">(best ${sim.bestAlt.toFixed(0)} m)</span>` +
      `<br>DEATHS <b>${sim.deaths}</b> &nbsp; SHRINES <b>${sim.shrines.length}</b>`;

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
