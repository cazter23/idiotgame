import type { Renderer } from '../../render/renderer';
import type { Sim, SimEvent } from '../../sim/sim';
import {
  courseRevision,
  evaluateSplitDelta,
  formatSplitDelta,
  formatSprintTime,
  sprintMedalForTime,
  type SprintMedal,
  type SprintRecord,
} from '../run-records';
import { el } from './dom';
import type { HudModePlugin, HudModePluginInstance, HudPluginHost } from './mode-plugin';

class SprintHud implements HudModePluginInstance {
  private sprintHud: HTMLElement;
  private sprintClock: HTMLElement;
  private sprintTimer: HTMLElement;
  private sprintPace: HTMLElement;
  private sprintZeal: HTMLElement;
  private sprintZealTrack: HTMLElement;
  private sprintZealFill: HTMLElement;
  private sprintZealMult: HTMLElement;
  private sprintBadge: HTMLElement;
  private splitToast: HTMLElement;
  private splitToastTimer: number | undefined;
  private sprintRef: SprintRecord | null = null;
  private lastPaceMedal: SprintMedal | null | undefined = undefined;
  private lastZealPct = -1;
  private lastZealNow = -1;
  private lastZealMax = false;
  private lastZealHot = false;
  private lastSprintModMask = -1;
  private lastSprintWon = false;
  private lastSprintStopped = false;
  private lastSprintPaceHidden = true;
  private lastGhostVisible = false;
  private lastGhostPct = -1;
  private readonly ascentGhost: HTMLElement;
  private oneLife = false;

  constructor(private readonly host: HudPluginHost) {
    this.sprintHud = el('div', 'sprint-hud', host.topBar);
    this.sprintHud.hidden = true;
    const sprintClock = el('div', 'sprint-clock', this.sprintHud);
    this.sprintClock = sprintClock;
    this.sprintTimer = el('div', 'sprint-timer', sprintClock);
    this.sprintTimer.textContent = '0:00.00';
    this.sprintPace = el('span', 'sprint-pace', sprintClock);
    this.sprintPace.hidden = true;
    this.sprintZeal = el('div', 'sprint-zeal', this.sprintHud);
    const zealLabel = el('span', 'sprint-zeal-label', this.sprintZeal);
    zealLabel.textContent = 'ZEAL';
    this.sprintZealTrack = el('div', 'sprint-zeal-track', this.sprintZeal);
    this.sprintZealTrack.setAttribute('role', 'meter');
    this.sprintZealTrack.setAttribute('aria-label', 'Zeal');
    this.sprintZealTrack.setAttribute('aria-valuemin', '0');
    this.sprintZealTrack.setAttribute('aria-valuemax', '100');
    this.sprintZealTrack.setAttribute('aria-valuenow', '0');
    this.sprintZealFill = el('div', 'sprint-zeal-fill', this.sprintZealTrack);
    this.sprintZealMult = el('span', 'sprint-zeal-mult', this.sprintZeal);
    this.sprintZealMult.textContent = '1.2×';
    this.sprintBadge = el('div', 'sprint-badge', this.sprintHud);
    this.sprintBadge.hidden = true;
    this.splitToast = el('div', 'sprint-split-toast', this.sprintHud);
    this.splitToast.hidden = true;
    this.splitToast.setAttribute('role', 'status');
    this.ascentGhost = el('span', 'ascent-ghost', host.ascent);
    this.ascentGhost.hidden = true;
    this.ascentGhost.setAttribute('aria-hidden', 'true');
  }

  setActive(active: boolean, sim?: Sim) {
    this.sprintHud.hidden = !active;
    if (active) {
      this.oneLife = Boolean(sim?.modifiers.ironGary);
      this.sprintRef = this.host.getSprintReference();
    } else {
      this.reset();
    }
  }

  reset(sim?: Sim) {
    if (sim) this.oneLife = Boolean(sim.modifiers.ironGary);
    this.sprintTimer.textContent = '0:00.00';
    this.sprintClock.classList.remove('is-finished', 'is-stopped');
    this.lastSprintWon = false;
    this.lastSprintStopped = false;
    this.sprintPace.hidden = true;
    this.lastSprintPaceHidden = true;
    this.sprintPace.textContent = '';
    this.sprintPace.className = 'sprint-pace';
    this.lastPaceMedal = undefined;
    this.sprintZealFill.style.width = '0%';
    this.sprintZealFill.classList.remove('is-max', 'is-hot');
    this.sprintZeal.classList.remove('is-max', 'is-hot');
    this.sprintZealTrack.setAttribute('aria-valuenow', '0');
    this.sprintZealMult.textContent = '1.2×';
    this.lastZealPct = 0;
    this.lastZealNow = 0;
    this.lastZealMax = false;
    this.lastZealHot = false;
    this.sprintBadge.hidden = true;
    this.sprintBadge.textContent = '';
    this.lastSprintModMask = -1;
    if (this.splitToastTimer !== undefined) {
      window.clearTimeout(this.splitToastTimer);
      this.splitToastTimer = undefined;
    }
    this.splitToast.hidden = true;
    this.splitToast.className = 'sprint-split-toast';
    this.splitToast.textContent = '';
    this.sprintRef = this.host.getSprintReference();
    this.ascentGhost.hidden = true;
    this.lastGhostVisible = false;
    this.lastGhostPct = -1;
  }

  onSprintReferenceChanged(record: SprintRecord | null) {
    this.sprintRef = record;
  }

  getDeathHint(sim?: Sim) {
    return (sim ? sim.modifiers.ironGary : this.oneLife) ? 'R / Space — Retry now' : undefined;
  }

  handleEvent(e: SimEvent, _now: number, sim?: Sim): boolean {
    switch (e.type) {
      case 'sprintSplit':
        this.showSplitToast(e, sim);
        return true;
      case 'sprintReset':
        this.host.clearDeathCard();
        return true;
      case 'alleyOop':
        this.host.queueCallout('ALLEY-OOP! +ZEAL', 'gold', e.x, e.y);
        return true;
      default:
        return false;
    }
  }

  private showSplitToast(e: Extract<SimEvent, { type: 'sprintSplit' }>, sim?: Sim) {
    const revision = courseRevision(sim?.level.id ?? '');
    const { deltaMs, gold } = evaluateSplitDelta(e.index, e.elapsedMs, e.segmentMs, this.sprintRef, revision);
    let tone: 'is-gold' | 'is-ahead' | 'is-behind' | 'is-neutral';
    let text: string;
    if (gold) {
      tone = 'is-gold';
      text = `★ GOLD · ${e.label} · ${deltaMs !== null ? formatSplitDelta(deltaMs) : formatSprintTime(e.elapsedMs)}`;
    } else if (deltaMs === null) {
      tone = 'is-neutral';
      text = `${e.label} · ${formatSprintTime(e.elapsedMs)}`;
    } else if (deltaMs < 0) {
      tone = 'is-ahead';
      text = `${e.label} · ${formatSplitDelta(deltaMs)}`;
    } else if (deltaMs === 0) {
      tone = 'is-neutral';
      text = `${e.label} · ${formatSplitDelta(deltaMs)}`;
    } else {
      tone = 'is-behind';
      text = `${e.label} · ${formatSplitDelta(deltaMs)}`;
    }
    if (this.splitToastTimer !== undefined) window.clearTimeout(this.splitToastTimer);
    this.splitToast.className = `sprint-split-toast ${tone}`;
    this.splitToast.textContent = text;
    this.splitToast.hidden = false;
    this.splitToastTimer = window.setTimeout(() => {
      this.splitToast.hidden = true;
      this.splitToastTimer = undefined;
    }, 2600);
  }

  update(sim: Sim, renderer: Renderer) {
    const now = sim.now;
    const clockMs = Math.round(sim.runTimeMs ?? now);
    const time = formatSprintTime(clockMs);
    if (this.sprintTimer.textContent !== time) this.sprintTimer.textContent = time;
    const sprintWon = sim.won;
    if (sprintWon !== this.lastSprintWon) {
      this.lastSprintWon = sprintWon;
      this.sprintClock.classList.toggle('is-finished', sprintWon);
    }
    const sprintStopped = !sim.won && !sim.gary.alive && Boolean(sim.modifiers.ironGary);
    if (sprintStopped !== this.lastSprintStopped) {
      this.lastSprintStopped = sprintStopped;
      this.sprintClock.classList.toggle('is-stopped', sprintStopped);
    }
    const targets = sim.level.sprint;
    if (targets) {
      const pace = sprintMedalForTime(clockMs, targets);
      if (pace !== this.lastPaceMedal) {
        this.lastPaceMedal = pace;
        if (this.lastSprintPaceHidden) {
          this.lastSprintPaceHidden = false;
          this.sprintPace.hidden = false;
        }
        this.sprintPace.textContent = pace ? pace.toUpperCase() : 'NO MEDAL';
        this.sprintPace.className = `sprint-pace is-${pace ?? 'none'}`;
      }
    } else if (!this.lastSprintPaceHidden) {
      this.lastSprintPaceHidden = true;
      this.sprintPace.hidden = true;
    }
    const zeal = Math.max(0, Math.min(1, sim.zeal));
    const pct = Math.round(zeal * 1000) / 10;
    if (pct !== this.lastZealPct) {
      this.lastZealPct = pct;
      this.sprintZealFill.style.width = `${pct}%`;
    }
    const zealNow = Math.round(zeal * 100);
    if (zealNow !== this.lastZealNow) {
      this.lastZealNow = zealNow;
      this.sprintZealTrack.setAttribute('aria-valuenow', String(zealNow));
    }
    const isMax = zeal >= 0.999;
    if (isMax !== this.lastZealMax) {
      this.lastZealMax = isMax;
      this.sprintZealFill.classList.toggle('is-max', isMax);
      this.sprintZeal.classList.toggle('is-max', isMax);
    }
    const isHot = zeal >= 0.5;
    if (isHot !== this.lastZealHot) {
      this.lastZealHot = isHot;
      this.sprintZealFill.classList.toggle('is-hot', isHot);
      this.sprintZeal.classList.toggle('is-hot', isHot);
    }
    const multText = isMax ? 'MAX' : `${sim.gary.zealSpeedFactor(now).toFixed(1)}×`;
    if (this.sprintZealMult.textContent !== multText) this.sprintZealMult.textContent = multText;
    const modMask =
      (!sim.modifiers.ironGary ? 1 : 0) |
      (sim.modifiers.extraDumb ? 2 : 0) |
      (sim.modifiers.clumsyGod ? 4 : 0) |
      (sim.modifiers.turboGary ? 8 : 0) |
      (sim.modifiers.tightFaith ? 16 : 0) |
      (sim.modifiers.lowGravity ? 32 : 0);
    if (modMask !== this.lastSprintModMask) {
      this.lastSprintModMask = modMask;
      if (modMask === 0) {
        this.sprintBadge.hidden = true;
        this.sprintBadge.textContent = '';
      } else {
        let badge = '';
        if (modMask & 1) badge += 'PRACTICE';
        if (modMask & 2) badge += (badge ? ' · ' : '') + 'EXTRA DUMB';
        if (modMask & 4) badge += (badge ? ' · ' : '') + 'CLUMSY GOD';
        if (modMask & 8) badge += (badge ? ' · ' : '') + 'TURBO GARY';
        if (modMask & 16) badge += (badge ? ' · ' : '') + 'TIGHT FAITH';
        if (modMask & 32) badge += (badge ? ' · ' : '') + 'LOW GRAVITY';
        this.sprintBadge.hidden = false;
        this.sprintBadge.textContent = badge;
      }
    }
    const ghostProgress = typeof renderer.ghostProgress === 'function'
      ? renderer.ghostProgress()
      : null;
    if (ghostProgress !== null && Number.isFinite(ghostProgress)) {
      if (!this.lastGhostVisible) {
        this.lastGhostVisible = true;
        this.ascentGhost.hidden = false;
      }
      const ghostPct = Math.round(Math.max(0, Math.min(1, ghostProgress)) * 1000) / 10;
      if (ghostPct !== this.lastGhostPct) {
        this.lastGhostPct = ghostPct;
        this.ascentGhost.style.left = `${ghostPct}%`;
      }
    } else if (this.lastGhostVisible) {
      this.lastGhostVisible = false;
      this.ascentGhost.hidden = true;
    }
  }
}

export const sprintHudPlugin: HudModePlugin = {
  id: 'sprint',
  mount: (host) => new SprintHud(host),
};
