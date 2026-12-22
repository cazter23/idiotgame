import type { Sim, SimEvent } from '../sim/sim';
import type { Renderer } from '../render/renderer';
import type { Input } from './input';
import { ENERGY, POWERS } from '../sim/config';
import { gustStrength, type PowerKind } from '../sim/powers';
import { POWER_META, SPOT_POWER_META, powerHudKeyHint } from './power-meta';
import { DEFAULT_KEYBINDS } from './settings';
import { TutorialOverlay } from './tutorial';
import './hud.css';

/** HTML overlay: Faith meter, stats, messages, Gary's speech bubble, tutorial memos, and the death card. */
export class Hud {
  private root: HTMLElement;
  private faithFill: HTMLElement;
  private faithCostPreview: HTMLElement;
  private faith: HTMLElement;
  private ascent: HTMLElement;
  private altitude: HTMLElement;
  private stats: HTMLElement;
  private msg: HTMLElement;
  private bubble: HTMLElement;
  private drown: HTMLElement;
  private drownFill: HTMLElement;
  private card: HTMLElement;
  private cardTitle: HTMLElement;
  private cardSub: HTMLElement;
  private controls: HTMLElement;
  private readonly slotHints = new Map<PowerKind, HTMLElement>();
  private readonly slotCosts = new Map<PowerKind, HTMLElement>();
  private readonly faithTicks: HTMLElement[] = [];
  private tuningKey = '';

  // Compatibility accessors for tests/settings.test.ts (outside Track 3C's owned files).
  get gustCost() { return this.slotCosts.get('gust')!; }
  get earthCost() { return this.slotCosts.get('earth')!; }
  get boulderCost() { return this.slotCosts.get('boulder')!; }
  private tutorial: TutorialOverlay;
  private reducedMotion = false;
  private deniedUntil = 0;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud', parent);
    const top = el('div', 'hud-top', this.root);
    this.faith = el('div', 'faith', top);
    el('span', 'faith-label', this.faith).textContent = 'FAITH';
    const barWrap = el('div', 'faith-wrap', this.faith);
    const bar = el('div', 'faith-bar', barWrap);
    this.faith.setAttribute('role', 'meter');
    this.faith.setAttribute('aria-label', 'Faith');
    this.faithFill = el('div', 'faith-fill', bar);
    this.faithCostPreview = el('div', 'faith-preview', bar);
    for (let i = 0; i < SPOT_POWER_META.length; i++) this.faithTicks.push(el('div', 'faith-tick', bar));
    this.stats = el('div', 'stats', top);
    const route = el('div', 'route', this.root);
    this.ascent = el('div', 'ascent-fill', el('div', 'ascent', route));
    this.altitude = el('div', 'altitude', route);
    this.msg = el('div', 'msg', this.root);
    this.bubble = el('div', 'bubble', this.root);
    this.drown = el('div', 'drown', this.root);
    this.drownFill = el('div', 'drown-fill', this.drown);
    this.card = el('div', 'card', this.root);
    this.cardTitle = el('div', 'card-title', this.card);
    this.cardSub = el('div', 'card-sub', this.card);
    for (const notice of [this.bubble, this.card, this.msg]) notice.setAttribute('role', 'status');
    this.controls = el('div', 'controls', this.root);
    for (const meta of POWER_META) {
      const span = el('span', '', this.controls);
      span.dataset.powerSlot = meta.kind;
      span.innerHTML = meta.icon();
      span.append(meta.label);
      const b = el('b', '', span);
      if (meta.keybindAction) {
        const hint = el('em', 'key-hint', b);
        hint.textContent = powerHudKeyHint(meta, DEFAULT_KEYBINDS);
        this.slotHints.set(meta.kind, hint);
        b.append(' ');
      } else {
        b.append('Drag ');
      }
      const cost = el('small', '', b);
      this.slotCosts.set(meta.kind, cost);
    }
    this.syncTuning();
    this.tutorial = new TutorialOverlay(this.root);
  }

  applySettings(opts: {
    hudControls: boolean;
    reducedMotion: boolean;
    earthLabel: string;
    boulderLabel: string;
    swapMousePowers: boolean;
  }) {
    this.controls.hidden = !opts.hudControls;
    this.reducedMotion = opts.reducedMotion;
    const earthHint = this.slotHints.get('earth');
    if (earthHint) earthHint.textContent = opts.earthLabel;
    const boulderHint = this.slotHints.get('boulder');
    if (boulderHint) boulderHint.textContent = opts.boulderLabel;
    this.tutorial.applyKeyCopy({
      earth: opts.earthLabel,
      boulder: opts.boulderLabel,
      earthMouse: opts.swapMousePowers ? 'Middle-click' : 'Right-click',
      boulderMouse: opts.swapMousePowers ? ' or Right-click' : '',
      isTouch: matchMedia('(pointer: coarse)').matches,
    });
  }

  reset(sim?: Sim, keepTutorialDismissed = false) {
    this.card.classList.remove('show');
    this.msg.classList.remove('show');
    this.deniedUntil = 0;
    this.faith.classList.remove('denied');
    this.bubble.classList.remove('show', 'shout');
    this.bubble.textContent = '';
    this.bubble.style.transform = '';
    this.drown.classList.remove('show');
    this.drown.style.transform = '';
    this.drownFill.style.width = '';
    if (sim) this.tutorial.reset(sim, keepTutorialDismissed);
  }

  onEvents(events: SimEvent[], now = 0) {
    this.tutorial.onEvents(events, now);
    for (const e of events) {
      switch (e.type) {
        case 'gust':
          this.pulse('gust', 'translateX(9px)');
          break;
        case 'pillar':
          this.pulse('earth', 'translateY(-9px)');
          break;
        case 'boulderLanded':
          if (e.god) this.pulse('boulder', 'translateY(4px) scaleY(.8)');
          break;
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

  private syncTuning() {
    const key = `${ENERGY.max}|${POWER_META.map((meta) => `${meta.kind}:${meta.costLabel()}`).join('|')}`;
    if (key === this.tuningKey) return;
    this.tuningKey = key;
    this.faith.setAttribute('aria-valuemax', String(ENERGY.max));
    const maxEnergy = Math.max(1, ENERGY.max);
    SPOT_POWER_META.forEach((meta, i) => {
      const tick = this.faithTicks[i];
      if (!tick) return;
      const pct = Math.max(0, Math.min(100, (meta.cost() / maxEnergy) * 100));
      tick.style.left = `${pct}%`;
    });
    for (const meta of POWER_META) {
      const cost = this.slotCosts.get(meta.kind);
      if (cost) cost.textContent = meta.costLabel();
    }
  }

  private pulse(power: string, transform: string) {
    if (this.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.root.parentElement?.querySelectorAll<SVGElement>(`[data-power="${power}"]`).forEach(svg => {
      svg.animate([{ transform: 'none' }, { transform }, { transform: 'none' }], 210);
    });
  }

  private showDeath(cause: string) {
    this.cardTitle.textContent = 'GARY DIED';
    this.cardSub.textContent = cause;
    this.card.className = 'card show death';
  }

  update(sim: Sim, renderer: Renderer, preview?: Input) {
    this.syncTuning();
    preview?.touch?.update(sim.powers);
    const now = sim.now;
    const energyPct = (sim.powers.energy / ENERGY.max) * 100;
    this.faith.setAttribute('aria-valuenow', String(Math.round(sim.powers.energy)));
    this.faith.classList.toggle('low', sim.powers.energy < POWERS.gust.baseCost);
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
    const altitude = `${sim.altitude.toFixed(0)} m`;
    if (this.altitude.textContent !== altitude) this.altitude.textContent = altitude;
    const stats = `Deaths ${sim.deaths}` + (sim.shrines.length ? ` · Shrines ${sim.shrines.length}` : '');
    if (this.stats.textContent !== stats) this.stats.textContent = stats;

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
      const shout = g.speech.text.startsWith('!');
      this.bubble.classList.toggle('shout', shout);
      const line = shout ? g.speech.text.slice(1).trim() : g.speech.text;
      if (this.bubble.textContent !== line) this.bubble.textContent = line;
      this.bubble.style.transform = `translate(${head.x}px, ${head.y}px) translate(-50%, -100%)`;
    }
    const drowning = g.drown > 0.05 && g.alive;
    this.drown.classList.toggle('show', drowning);
    if (drowning) {
      this.drownFill.style.width = `${(1 - g.drown) * 100}%`;
      this.drown.style.transform = `translate(${head.x}px, ${head.y - (speaking ? 44 : 6)}px) translate(-50%, -100%)`;
    }

    this.tutorial.update(sim);
  }
}

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}
