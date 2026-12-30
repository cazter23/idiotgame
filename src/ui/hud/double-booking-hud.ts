import type { Renderer } from '../../render/renderer';
import { ENERGY } from '../../sim/config';
import type { PowerKind } from '../../sim/powers';
import type { Sim, SimEvent } from '../../sim/sim';
import type { Input } from '../input';
import { clampBubbleX, el, elBefore } from './dom';
import { LocalMpSlots } from './local-mp-slots';
import { gustPreviewCost } from './power-preview';
import type { HudModePlugin, HudModePluginInstance, HudPluginHost, HudSpeechPosition } from './mode-plugin';

class DoubleBookingHud implements HudModePluginInstance {
  private faith2: HTMLElement;
  private faith2Bar: HTMLElement;
  private faith2Fill: HTMLElement;
  private faith2CostPreview: HTMLElement;
  private lastDivineFlow2 = false;
  private lastPreview2Visible = false;
  private lastPreview2Left = -1;
  private lastPreview2Width = -1;
  private lastPreview2Over = false;
  private dbRaceStrip: HTMLElement;
  private faith2DeniedUntil = 0;
  private lastFaith2Now = -1;
  private lastFaith2Width = -1;
  private lastFaith2Low = false;
  private lastFaith2Denied = false;
  private lastDbRaceText = '';
  private bubble2: HTMLElement;
  private lastSpeaking2 = false;
  private lastBubble2Shout = false;
  private lastBubble2X = NaN;
  private lastBubble2Y = NaN;
  private dbPip1: HTMLElement;
  private dbPip2: HTMLElement;
  private lastDbPip1Vis = false;
  private lastDbPip1X = NaN;
  private lastDbPip1Y = NaN;
  private lastDbPip2Vis = false;
  private lastDbPip2X = NaN;
  private lastDbPip2Y = NaN;
  private drown2: HTMLElement;
  private drown2Fill: HTMLElement;
  private lastSinking2 = false;
  private lastQuicksand2 = false;
  private lastDrown2Pct = -1;
  private lastDrown2X = NaN;
  private lastDrown2Y = NaN;
  private readonly dbDots = new WeakMap<
    HTMLElement,
    { wrap: HTMLElement; p1: HTMLElement; p2: HTMLElement; visible: boolean; p1Empty: boolean; p2Empty: boolean }
  >();
  readonly hideStats = true;
  private readonly slots: LocalMpSlots;

  constructor(private readonly host: HudPluginHost) {
    this.slots = new LocalMpSlots(host);
    const { anchors, root } = host;
    const faithRow = anchors.faithRow;
    this.faith2 = elBefore('div', 'faith is-p2-faith', faithRow, anchors.devotion);
    this.faith2.hidden = true;
    this.faith2.setAttribute('role', 'meter');
    this.faith2.setAttribute('aria-label', 'P2 Faith');
    this.faith2.setAttribute('aria-valuemin', '0');
    el('span', 'faith-label', this.faith2).textContent = 'P2';
    const barWrap2 = el('div', 'faith-wrap', this.faith2);
    const bar2 = el('div', 'faith-bar', barWrap2);
    this.faith2Bar = bar2;
    this.faith2Fill = el('div', 'faith-fill', bar2);
    this.faith2CostPreview = el('div', 'faith-preview', bar2);
    this.dbRaceStrip = elBefore('div', 'db-race-strip', root, anchors.route);
    this.dbRaceStrip.hidden = true;
    this.dbRaceStrip.setAttribute('role', 'status');
    this.bubble2 = elBefore('div', 'bubble is-p2-team', root, anchors.drown);
    this.bubble2.setAttribute('role', 'status');
    this.dbPip1 = elBefore('span', 'db-pip is-p1', root, anchors.drown);
    this.dbPip1.setAttribute('aria-hidden', 'true');
    this.dbPip1.textContent = 'P1';
    this.dbPip1.hidden = true;
    this.dbPip2 = elBefore('span', 'db-pip is-p2', root, anchors.drown);
    this.dbPip2.setAttribute('aria-hidden', 'true');
    this.dbPip2.textContent = 'P2';
    this.dbPip2.hidden = true;
    this.drown2 = elBefore('div', 'drown is-p2-team', root, anchors.deathCard);
    this.drown2Fill = el('div', 'drown-fill', this.drown2);
  }

  setActive(active: boolean) {
    this.faith2.hidden = !active;
    this.dbRaceStrip.hidden = !active;
    this.host.setPrimaryTeamStyle(active);
    this.host.root.classList.toggle('is-double-booking', active);
    if (!active) {
      this.slots.hideBadges();
      for (const kind of this.host.getLoadout()) {
        const slot = this.host.getPowerSlot(kind);
        const dots = slot && this.dbDots.get(slot);
        if (!dots) continue;
        dots.visible = false;
        dots.wrap.hidden = true;
      }
      this.reset();
    }
  }

  reset() {
    this.faith2DeniedUntil = 0;
    this.faith2.classList.remove('denied', 'low');
    this.faith2Bar.classList.remove('is-divine-flow');
    this.lastDivineFlow2 = false;
    this.faith2Fill.style.width = '100%';
    this.faith2CostPreview.style.display = 'none';
    this.faith2CostPreview.classList.remove('over');
    this.lastPreview2Visible = false;
    this.lastPreview2Left = -1;
    this.lastPreview2Width = -1;
    this.lastPreview2Over = false;
    this.dbRaceStrip.textContent = '';
    this.lastFaith2Now = -1;
    this.lastFaith2Width = -1;
    this.lastFaith2Low = false;
    this.lastFaith2Denied = false;
    this.lastDbRaceText = '';
    this.bubble2.classList.remove('show', 'shout');
    this.bubble2.textContent = '';
    this.bubble2.style.transform = '';
    this.lastSpeaking2 = false;
    this.lastBubble2Shout = false;
    this.lastBubble2X = NaN;
    this.lastBubble2Y = NaN;
    this.dbPip1.hidden = true;
    this.dbPip1.style.transform = '';
    this.lastDbPip1Vis = false;
    this.lastDbPip1X = NaN;
    this.lastDbPip1Y = NaN;
    this.dbPip2.hidden = true;
    this.dbPip2.style.transform = '';
    this.lastDbPip2Vis = false;
    this.lastDbPip2X = NaN;
    this.lastDbPip2Y = NaN;
    this.drown2.classList.remove('show', 'is-quicksand');
    this.drown2.style.transform = '';
    this.drown2Fill.style.width = '';
    this.lastSinking2 = false;
    this.lastQuicksand2 = false;
    this.lastDrown2Pct = -1;
    this.lastDrown2X = NaN;
    this.lastDrown2Y = NaN;
    this.slots.invalidate();
  }

  decoratePowerSlot(_kind: PowerKind, slot: HTMLElement) {
    const dotsWrap = el('span', 'db-ready-dots', slot);
    dotsWrap.hidden = true;
    dotsWrap.setAttribute('aria-hidden', 'true');
    const dot1 = el('i', 'db-dot is-p1', dotsWrap);
    const dot2 = el('i', 'db-dot is-p2', dotsWrap);
    this.dbDots.set(slot, { wrap: dotsWrap, p1: dot1, p2: dot2, visible: false, p1Empty: false, p2Empty: false });
  }

  onLoadoutChanged() {
    this.slots.invalidate();
  }

  onSettingsChanged() { this.slots.invalidate(); }
  onCoopInputChanged() { this.slots.invalidate(); }

  syncControlHints() {
    return this.slots.syncHints('shared', () => 'both');
  }

  getDevotionOverride(sim: Sim) {
    const streak = sim.doubleBooking?.devotionStreaks[1] ?? 0;
    return { streak, tier: Math.min(3, streak), hideBadge: true };
  }

  getGustPreviewCost(sim: Sim, preview?: Input) {
    return gustPreviewCost(sim, preview, 1);
  }

  getSlotDepleted(sim: Sim, kind: PowerKind, suspended: boolean, cost: number): boolean {
    const p1Ready = !suspended && sim.powers.energyFor(1) >= sim.powers.effectiveCost(cost, 1);
    const p2Ready = !suspended && sim.powers.energyFor(2) >= sim.powers.effectiveCost(cost, 2);
    const slot = this.host.getPowerSlot(kind);
    const dots = slot && this.dbDots.get(slot);
    if (dots) {
      if (!dots.visible) {
        dots.visible = true;
        dots.wrap.hidden = false;
      }
      const p1Empty = !p1Ready;
      const p2Empty = !p2Ready;
      if (p1Empty !== dots.p1Empty) {
        dots.p1Empty = p1Empty;
        dots.p1.classList.toggle('is-empty', p1Empty);
      }
      if (p2Empty !== dots.p2Empty) {
        dots.p2Empty = p2Empty;
        dots.p2.classList.toggle('is-empty', p2Empty);
      }
    }
    return !suspended && !p1Ready && !p2Ready;
  }

  handleEvent(e: SimEvent): boolean {
    switch (e.type) {
      case 'death': {
        const slot = e.victimSlot ?? 1;
        if (!e.sabotageBy) this.host.queueCallout(`P${slot} DOWN!`, slot === 1 ? 'gold' : 'sky', e.x, e.y);
        return true;
      }
      case 'respawn':
        return true;
      case 'denied':
        if (e.actor !== 2) return false;
        this.faith2DeniedUntil = performance.now() + 600;
        return true;
      case 'doubleBookingWarp':
        this.host.queueCallout(`P${e.actor} WARP! +1 DEATH`, e.actor === 1 ? 'gold' : 'sky', e.toX, e.toY);
        return true;
      case 'doubleBookingSabotage':
        this.host.queueCallout(`SABOTAGED BY P${e.attacker}!`, 'ember', e.x, e.y);
        return true;
      default:
        return false;
    }
  }

  update(sim: Sim, _renderer: Renderer, preview: Input | undefined, minCost: number) {
    const db = sim.doubleBooking;
    if (!db || !sim.gary2) return;
    this.slots.syncBadges('shared', () => 'both');

    const energyMax = Math.max(1, ENERGY.max);
    const e2 = sim.powers.energyFor(2);
    const e2Now = Math.round(e2);
    if (e2Now !== this.lastFaith2Now) {
      this.lastFaith2Now = e2Now;
      this.faith2.setAttribute('aria-valuenow', String(e2Now));
      this.faith2.setAttribute('aria-valuemax', String(Math.round(sim.powers.energyCap)));
    }
    const e2Width = Math.round(Math.max(0, Math.min(100, (e2 / energyMax) * 100)) * 10) / 10;
    if (e2Width !== this.lastFaith2Width) {
      this.lastFaith2Width = e2Width;
      this.faith2Fill.style.width = `${e2Width}%`;
    }
    const e2Low = e2 < minCost;
    if (e2Low !== this.lastFaith2Low) {
      this.lastFaith2Low = e2Low;
      this.faith2.classList.toggle('low', e2Low);
    }
    const e2Denied = performance.now() < this.faith2DeniedUntil;
    if (e2Denied !== this.lastFaith2Denied) {
      this.lastFaith2Denied = e2Denied;
      this.faith2.classList.toggle('denied', e2Denied);
    }

    const span = Math.max(1, db.goalX - sim.level.start.x);
    const p1Pct = Math.round(Math.max(0, Math.min(1, (sim.gary.x - sim.level.start.x) / span)) * 100);
    const p2Pct = Math.round(Math.max(0, Math.min(1, (sim.gary2.x - sim.level.start.x) / span)) * 100);
    const lead = p1Pct > p2Pct ? 'P1 LEADS' : p2Pct > p1Pct ? 'P2 LEADS' : 'NECK & NECK';
    const quick = db.config.shiftLength === 'quick' ? ' · QUICK SHIFT' : '';
    const text = `P1 ${p1Pct}% (${db.stats[1].deaths}☠)  ·  ${lead}  ·  P2 ${p2Pct}% (${db.stats[2].deaths}☠)${quick}`;
    if (text !== this.lastDbRaceText) {
      this.lastDbRaceText = text;
      this.dbRaceStrip.textContent = text;
    }
    const divineFlow2 = db.devotionStreaks[2] >= 3;
    if (divineFlow2 !== this.lastDivineFlow2) {
      this.lastDivineFlow2 = divineFlow2;
      this.faith2Bar.classList.toggle('is-divine-flow', divineFlow2);
    }
    const gustCost2 = gustPreviewCost(sim, preview, 2);
    if (gustCost2 > 0) {
      const e2Pct = Math.max(0, Math.min(100, (e2 / ENERGY.max) * 100));
      const cost2Pct = Math.round(Math.min(e2Pct, (gustCost2 / ENERGY.max) * 100) * 10) / 10;
      const left2Pct = Math.round(Math.max(0, e2Pct - cost2Pct) * 10) / 10;
      const over2 = gustCost2 > e2;
      if (!this.lastPreview2Visible) {
        this.lastPreview2Visible = true;
        this.faith2CostPreview.style.display = 'block';
      }
      if (left2Pct !== this.lastPreview2Left) {
        this.lastPreview2Left = left2Pct;
        this.faith2CostPreview.style.left = `${left2Pct}%`;
      }
      if (cost2Pct !== this.lastPreview2Width) {
        this.lastPreview2Width = cost2Pct;
        this.faith2CostPreview.style.width = `${cost2Pct}%`;
      }
      if (over2 !== this.lastPreview2Over) {
        this.lastPreview2Over = over2;
        this.faith2CostPreview.classList.toggle('over', over2);
      }
    } else if (this.lastPreview2Visible) {
      this.lastPreview2Visible = false;
      this.faith2CostPreview.style.display = 'none';
    }
  }

  layoutSpeech(sim: Sim, renderer: Renderer, primary: HudSpeechPosition) {
    const g2 = sim.gary2;
    if (!g2) return primary;
    const g = sim.gary;
    const now = sim.now;
    const { speaking, sinking: sinking1, shout: shout1, viewWidth: viewW } = primary;
    const viewH = this.host.root.clientHeight || (typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 720);
    const head = primary.head ?? (g.alive ? renderer.garyHeadScreen(1) : null);
    const headX = head ? Math.round(head.x * 2) / 2 : 0;
    const headY = head ? Math.round(head.y * 2) / 2 : 0;
    const speaking2 = Boolean(g2 && now < g2.speech.until && g2.speech.text);
    const sink2 = g2.alive ? Math.max(g2.drown, g2.quicksandSink) : 0;
    const sinking2 = g2.alive && sink2 > 0.05;
    const head2 = (speaking2 || sinking2 || g2.alive) ? renderer.garyHeadScreen(2) : null;
    const h2xRaw = head2 ? Math.round(head2.x * 2) / 2 : 0;
    const h2yRaw = head2 ? Math.round(head2.y * 2) / 2 : 0;
    const shout2 = speaking2 && g2.speech.text.startsWith('!');
    if (speaking2 !== this.lastSpeaking2) {
      this.lastSpeaking2 = speaking2;
      this.bubble2.classList.toggle('show', speaking2);
    }
    if (speaking2) {
      if (shout2 !== this.lastBubble2Shout) {
        this.lastBubble2Shout = shout2;
        this.bubble2.classList.toggle('shout', shout2);
      }
      const line2 = shout2 ? g2.speech.text.slice(1).trim() : g2.speech.text;
      if (this.bubble2.textContent !== line2) this.bubble2.textContent = line2;
    }
    const bubble = this.host.primaryBubble;
    const clamp = (x: number, element: HTMLElement) => clampBubbleX(x, element, viewW);
    let bubble1X = primary.x;
    const bubble1Y = speaking ? primary.y - 22 : primary.y;
    let bubble2X = speaking2 ? clamp(h2xRaw, this.bubble2) : h2xRaw;
    let bubble2Y = speaking2 ? h2yRaw - 22 : h2yRaw;
    if (speaking && speaking2) {
      const b1H = bubble.offsetHeight || (shout1 ? 78 : 48);
      const b2H = this.bubble2.offsetHeight || (shout2 ? 78 : 48);
      const stackGap = Math.max(b1H + 14, shout1 || shout2 ? 84 : 54);
      const overlapX = Math.max(190, ((bubble.offsetWidth || 150) + (this.bubble2.offsetWidth || 150)) * 0.5 + 16);
      if (Math.abs(bubble1X - bubble2X) < overlapX && Math.abs(bubble1Y - bubble2Y) < Math.max(stackGap, b2H + 10)) {
        bubble2Y = Math.max(66, Math.min(bubble1Y, bubble2Y) - stackGap);
        if (Math.abs(bubble1X - bubble2X) < 40) {
          bubble1X = clamp(bubble1X - 14, bubble);
          bubble2X = clamp(bubble2X + 14, this.bubble2);
        }
      }
    }
    if (speaking2 && (bubble2X !== this.lastBubble2X || bubble2Y !== this.lastBubble2Y)) {
      this.lastBubble2X = bubble2X;
      this.lastBubble2Y = bubble2Y;
      this.bubble2.style.transform = `translate(${bubble2X}px, ${bubble2Y}px) translate(-50%, -100%)`;
    }
    const pip1Vis = Boolean(g.alive && head && head.x > -40 && head.x < viewW + 40 && head.y > -40 && head.y < viewH + 40);
    if (pip1Vis !== this.lastDbPip1Vis) {
      this.lastDbPip1Vis = pip1Vis;
      this.dbPip1.hidden = !pip1Vis;
    }
    const pip2Vis = Boolean(g2.alive && head2 && head2.x > -40 && head2.x < viewW + 40 && head2.y > -40 && head2.y < viewH + 40);
    if (pip2Vis !== this.lastDbPip2Vis) {
      this.lastDbPip2Vis = pip2Vis;
      this.dbPip2.hidden = !pip2Vis;
    }
    const pip1Y = speaking ? headY - 4 : sinking1 ? headY - 26 : headY - 10;
    const pip2Y = speaking2 ? h2yRaw - 4 : sinking2 ? h2yRaw - 26 : h2yRaw - 10;
    const pipsClose = pip1Vis && pip2Vis && Math.abs(headX - h2xRaw) < 34 && Math.abs(pip1Y - pip2Y) < 20;
    const pip1X = pipsClose ? headX - 15 : headX;
    const pip2X = pipsClose ? h2xRaw + 15 : h2xRaw;
    if (pip1Vis) {
      if (pip1X !== this.lastDbPip1X || pip1Y !== this.lastDbPip1Y) {
        this.lastDbPip1X = pip1X;
        this.lastDbPip1Y = pip1Y;
        this.dbPip1.style.transform = `translate(${pip1X}px, ${pip1Y}px) translate(-50%, -100%)`;
      }
    }
    if (pip2Vis) {
      if (pip2X !== this.lastDbPip2X || pip2Y !== this.lastDbPip2Y) {
        this.lastDbPip2X = pip2X;
        this.lastDbPip2Y = pip2Y;
        this.dbPip2.style.transform = `translate(${pip2X}px, ${pip2Y}px) translate(-50%, -100%)`;
      }
    }
    if (sinking2 !== this.lastSinking2) {
      this.lastSinking2 = sinking2;
      this.drown2.classList.toggle('show', sinking2);
    }
    const isQuicksand2 = g2.quicksandSink > g2.drown;
    if (isQuicksand2 !== this.lastQuicksand2) {
      this.lastQuicksand2 = isQuicksand2;
      this.drown2.classList.toggle('is-quicksand', isQuicksand2);
    }
    if (sinking2) {
      const drown2Pct = Math.round((1 - sink2) * 1000) / 10;
      if (drown2Pct !== this.lastDrown2Pct) {
        this.lastDrown2Pct = drown2Pct;
        this.drown2Fill.style.width = `${drown2Pct}%`;
      }
      const drown2Y = (speaking2 ? bubble2Y : h2yRaw) - (speaking2 ? 44 : 6);
      if (h2xRaw !== this.lastDrown2X || drown2Y !== this.lastDrown2Y) {
        this.lastDrown2X = h2xRaw;
        this.lastDrown2Y = drown2Y;
        this.drown2.style.transform = `translate(${h2xRaw}px, ${drown2Y}px) translate(-50%, -100%)`;
      }
    }
    return { x: bubble1X, y: bubble1Y };
  }
}

export const doubleBookingHudPlugin: HudModePlugin = {
  id: 'doubleBooking',
  mount: (host) => new DoubleBookingHud(host),
};
