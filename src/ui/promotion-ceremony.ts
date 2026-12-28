import type { PromotionAudioCue } from '../audio/promotion';
import type { PromotionEvent } from '../sim/citations';
import { getLevel, type LevelEntry } from '../sim/level';
import { ALL_POWERS, type PowerKind, type SpotPowerKind } from '../sim/powers';
import { HR_RANKS, caseNumberForLevel, type HrRankDef } from '../sim/progression';
import { icon } from './art';
import { renderLevelPoster } from './level-posters';
import { getPowerMeta, slotKeyHint, slotMousePrefix } from './power-meta';
import { createPowerDemonstration, type PowerDemoHandle } from './power-demonstration';
import {
  POWER_CEREMONY_META,
  POWER_RING_COLORS,
  RANK_PROMOTION_REMARKS,
  mountainCeremonyMeta,
  renderBiomeBurstHtml,
  renderEquipmentCrateSvg,
  renderGoldenPadlockSvg,
  renderHeavenHrCrestSvg,
  renderOfficialSealSvg,
  renderRubberStampSvg,
  renderStampBurstHtml,
} from './promotion-art';
import type { GameSettings } from './settings';
import './promotion-ceremony.css';

export type CeremonyStage =
  | 'idle'
  | 'introduction'
  | 'promotion'
  | 'mountainReveal'
  | 'equipmentArrival'
  | 'equipmentReveal'
  | 'rewardReady'
  | 'complete';

export type CeremonyVariant = 'standard' | 'mountain-only' | 'equipment-only' | 'audacity';

export type CeremonyPreviewPreset = 'blunder' | 'wipeout' | 'sizzle' | 'mirage' | 'audacity' | 'multi';

export interface CeremonyPayload {
  readonly variant: CeremonyVariant;
  readonly promotions: readonly PromotionEvent[];
  readonly fromRank: HrRankDef;
  readonly toRank: HrRankDef;
  readonly totalBonusStars: number;
  readonly unlockedLevels: readonly LevelEntry[];
  readonly heroLevel: LevelEntry | null;
  readonly unlockedPowers: readonly SpotPowerKind[];
  readonly heroPower: SpotPowerKind | null;
  readonly unlockedSprintLevels: readonly LevelEntry[];
  readonly preview: boolean;
}

export interface PromotionCeremonyHooks {
  isReducedMotion: () => boolean;
  isScreenShakeEnabled?: () => boolean;
  isTouch?: () => boolean;
  getSettings?: () => Readonly<GameSettings>;
  onAudioCue?: (cue: PromotionAudioCue) => void;
  onDuckMusic?: (active: boolean) => void;
  onCancelAudio?: () => void;
}

interface TimelineCue {
  readonly atMs: number;
  readonly run: () => void;
}

interface StageSpan {
  readonly stage: CeremonyStage;
  readonly startMs: number;
}

/**
 * Pure extractor turning earned PromotionEvents into a ceremony payload.
 * Returns null for empty arrays or promotions that unlock neither a campaign mountain nor a power
 * (so repeat victories and rank-only / sprint-only promotions never replay the full ceremony).
 */
export function buildCeremonyPayload(
  promotions: readonly PromotionEvent[],
  opts: { preview?: boolean } = {},
): CeremonyPayload | null {
  if (!promotions.length) return null;

  const unlockedLevelIds: string[] = [];
  const unlockedPowers: SpotPowerKind[] = [];
  const unlockedSprintIds: string[] = [];

  for (const promo of promotions) {
    if (promo.unlockedLevelId && !unlockedLevelIds.includes(promo.unlockedLevelId)) {
      unlockedLevelIds.push(promo.unlockedLevelId);
    }
    if (promo.unlockedPower && !unlockedPowers.includes(promo.unlockedPower)) {
      unlockedPowers.push(promo.unlockedPower);
    }
    if (promo.unlockedSprintLevelId && !unlockedSprintIds.includes(promo.unlockedSprintLevelId)) {
      unlockedSprintIds.push(promo.unlockedSprintLevelId);
    }
  }

  const unlockedLevels = unlockedLevelIds
    .map((id) => getLevel(id))
    .filter((entry): entry is LevelEntry => Boolean(entry));
  const unlockedSprintLevels = unlockedSprintIds
    .map((id) => getLevel(id))
    .filter((entry): entry is LevelEntry => Boolean(entry));

  if (unlockedLevels.length === 0 && unlockedPowers.length === 0) {
    return null;
  }

  const first = promotions[0];
  const last = promotions[promotions.length - 1];
  const fromRank = HR_RANKS[Math.max(0, first.rank.rank - 1)] ?? HR_RANKS[0];
  const toRank = last.rank;
  const totalBonusStars = promotions.reduce((sum, p) => sum + p.bonusStars, 0);

  const isAudacity = unlockedLevels.some((lvl) => lvl.id === 'mt-audacity');
  const heroLevel = isAudacity
    ? (unlockedLevels.find((lvl) => lvl.id === 'mt-audacity') ?? unlockedLevels[unlockedLevels.length - 1])
    : (unlockedLevels[unlockedLevels.length - 1] ?? null);
  const heroPower = unlockedPowers[unlockedPowers.length - 1] ?? null;

  const variant: CeremonyVariant = isAudacity
    ? 'audacity'
    : heroLevel && heroPower
      ? 'standard'
      : heroLevel
        ? 'mountain-only'
        : 'equipment-only';

  return {
    variant,
    promotions: [...promotions],
    fromRank,
    toRank,
    totalBonusStars,
    unlockedLevels,
    heroLevel,
    unlockedPowers,
    heroPower,
    unlockedSprintLevels,
    preview: Boolean(opts.preview),
  };
}

/** Synthesize preview PromotionEvent[] directly from HR_RANKS (never modifies saved career state). */
export function buildPreviewPromotions(preset: CeremonyPreviewPreset): PromotionEvent[] {
  const toEvent = (rankDef: HrRankDef): PromotionEvent => ({
    rank: rankDef,
    bonusStars: rankDef.promoBonusStars,
    unlockedLevelId: rankDef.unlocksLevelId,
    unlockedPower: rankDef.unlocksPower,
    unlockedSprintLevelId: rankDef.unlocksSprintLevelId,
  });

  if (preset === 'multi') {
    const r1 = HR_RANKS.find((r) => r.unlocksLevelId === 'mt-blunder');
    const r2 = HR_RANKS.find((r) => r.unlocksLevelId === 'mt-wipeout');
    return [r1, r2].filter((r): r is HrRankDef => Boolean(r)).map(toEvent);
  }

  const targetLevel: Record<Exclude<CeremonyPreviewPreset, 'multi'>, string> = {
    blunder: 'mt-blunder',
    wipeout: 'mt-wipeout',
    sizzle: 'mt-sizzle',
    mirage: 'mt-mirage',
    audacity: 'mt-audacity',
  };
  const match = HR_RANKS.find((r) => r.unlocksLevelId === targetLevel[preset]);
  return match ? [toEvent(match)] : [];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInputBindingHint(isTouch: boolean, settings?: Readonly<GameSettings>): string {
  if (isTouch) return 'Equip in Powers · Tap slot, then tap trail';
  if (!settings) return 'Equip in Powers · Right-click / Q or F / Space';
  const s1 = `${slotMousePrefix(0, settings.swapMousePowers)}${slotKeyHint(0, settings.keybinds)}`;
  const s2 = slotKeyHint(1, settings.keybinds);
  return `Equip in Powers · Spot slot (${s1} or ${s2})`;
}

/**
 * Theatrical Heaven HR promotion, mountain unlock, and divine equipment ceremony overlay.
 * Drives every beat from a single rAF elapsed-time clock so skipping, pausing, reduced motion,
 * and idempotent cleanup are all deterministic and leak-free.
 */
export class PromotionCeremony {
  private root: HTMLElement | null = null;
  private stage: CeremonyStage = 'idle';
  private payload: CeremonyPayload | null = null;
  private onComplete: (() => void) | null = null;
  private previousFocus: HTMLElement | null = null;
  private reduced = false;
  private rafId = 0;
  private startAt = 0;
  private elapsedMs = 0;
  private rewardReadyAt = 0;
  private finished = false;
  private firedCues = new Set<number>();
  private cues: TimelineCue[] = [];
  private spans: StageSpan[] = [];
  private endMs = 6000;
  private demo: PowerDemoHandle | null = null;
  private primaryBtn: HTMLButtonElement | null = null;
  private skipBtn: HTMLButtonElement | null = null;
  private liveRegion: HTMLElement | null = null;
  private ringItems: HTMLElement[] = [];
  private lockUnits: HTMLElement[] = [];

  constructor(
    private readonly parent: HTMLElement,
    private readonly hooks: PromotionCeremonyHooks,
  ) {}

  get isOpen(): boolean {
    return this.root !== null && this.stage !== 'idle' && this.stage !== 'complete';
  }

  get currentStage(): CeremonyStage {
    return this.stage;
  }

  get currentPayload(): CeremonyPayload | null {
    return this.payload;
  }

  /**
   * Launch a promotion ceremony. Returns true if opened, false if payload was empty or already open.
   */
  play(
    promotions: readonly PromotionEvent[],
    onComplete: () => void,
    opts: { preview?: boolean; forceReducedMotion?: boolean; skipIntroAct?: boolean } = {},
  ): boolean {
    if (this.isOpen) return false;
    const payload = buildCeremonyPayload(promotions, { preview: opts.preview });
    if (!payload) return false;

    this.payload = payload;
    this.onComplete = onComplete;
    this.finished = false;
    this.firedCues.clear();
    this.elapsedMs = 0;
    this.startAt = 0;
    this.rewardReadyAt = 0;
    this.reduced = opts.forceReducedMotion ?? this.hooks.isReducedMotion();
    this.previousFocus =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    this.mount(payload, !!opts.skipIntroAct && !opts.preview);
    this.configureTimeline(payload);
    this.hooks.onDuckMusic?.(true);

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.handleKeyDown, true);
    }

    if (this.reduced) {
      // Jump straight to an accessible, dignified reward state with a short fade.
      this.enterRewardReady(false);
    } else {
      if (
        opts.skipIntroAct &&
        !opts.preview &&
        (payload.variant === 'mountain-only' || payload.variant === 'standard' || payload.variant === 'audacity')
      ) {
        this.root?.classList.add('did-intro');
        this.elapsedMs = payload.variant === 'audacity' ? 1620 : 1580;
        this.cues.forEach((cue, i) => { if (cue.atMs < this.elapsedMs) this.firedCues.add(i); });
      }
      this.setStage(this.stageAt(this.elapsedMs));
      this.fireDueCues(this.elapsedMs);
      if (typeof requestAnimationFrame === 'function') {
        this.rafId = requestAnimationFrame(this.tick);
      }
    }

    return true;
  }

  /** Skip active animations and jump straight to the readable final reward state (never drops rewards). */
  skip(): void {
    if (!this.isOpen || this.stage === 'rewardReady') return;
    this.stopRaf();
    this.hooks.onCancelAudio?.();
    this.enterRewardReady(true);
  }

  /** Confirm and dismiss the final reward screen, invoking onComplete exactly once. */
  accept(): void {
    if (!this.isOpen || this.stage !== 'rewardReady' || this.finished) return;
    this.hooks.onAudioCue?.({ type: 'acceptEquipment' });
    this.close(true);
  }

  /** Immediately tear down DOM, timers, audio, and listeners without firing onComplete. */
  destroy(): void {
    this.close(false);
  }

  private close(notify: boolean): void {
    if (!this.root && this.stage === 'idle') return;
    const done = this.onComplete;
    const shouldNotify = notify && !this.finished;
    this.finished = true;
    this.onComplete = null;
    this.stopRaf();
    this.hooks.onCancelAudio?.();
    this.hooks.onDuckMusic?.(false);

    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown, true);
    }

    this.demo?.dispose();
    this.demo = null;

    const prevFocus = this.previousFocus;
    this.previousFocus = null;

    this.root?.remove();
    this.root = null;
    this.primaryBtn = null;
    this.skipBtn = null;
    this.liveRegion = null;
    this.ringItems = [];
    this.lockUnits = [];
    this.payload = null;
    this.cues = [];
    this.spans = [];
    this.firedCues.clear();
    this.stage = 'complete';

    if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') {
      prevFocus.focus({ preventScroll: true });
    }
    if (shouldNotify) done?.();
  }

  private stopRaf(): void {
    if (this.rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
  }

  private setStage(next: CeremonyStage): void {
    if (this.stage === next) return;
    this.stage = next;
    if (this.root) {
      this.root.dataset.stage = next;
      this.root.classList.toggle('is-reward-ready', next === 'rewardReady');
    }
    if (this.skipBtn) {
      this.skipBtn.hidden = next === 'rewardReady';
    }
    if (next === 'rewardReady') {
      this.demo?.setActive(true);
      this.demo?.setReducedMotion(this.reduced);
      this.primaryBtn?.focus({ preventScroll: true });
    }
  }

  private enterRewardReady(fromSkip: boolean): void {
    this.rewardReadyAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const root = this.root;
    if (root) {
      root.classList.remove('is-shake', 'is-impact-flash');
      root.classList.add(
        'did-intro',
        'did-promo',
        'did-stamp',
        'did-folder-open',
        'did-lock-shake',
        'did-lock-open',
        'did-mountain-color',
        'did-crate-drop',
        'did-crate-land',
        'did-crate-charge',
        'did-crate-open',
        'did-power-reveal',
        'did-audacity-seal',
      );
      if (fromSkip) root.classList.add('is-skipped');
      const rootRef = this.root;
      if (rootRef) {
        rootRef.querySelectorAll('.promo-lock-unit').forEach((el) => el.classList.add('is-unlocked'));
        rootRef.querySelectorAll('.promo-ring-item').forEach((el) => el.classList.add('is-lit'));
        this.ringItems.forEach((el) => el.classList.add('is-lit'));
        this.lockUnits.forEach((el) => el.classList.add('is-unlocked'));
      }
      root.dataset.locksOpen = '3';
    }
    this.announceReward();
    this.setStage('rewardReady');
  }

  private announceReward(): void {
    if (!this.liveRegion || !this.payload) return;
    const parts = [`Promoted to ${this.payload.toRank.title}.`];
    if (this.payload.heroLevel) {
      parts.push(`Unlocked ${this.payload.heroLevel.name}.`);
    }
    if (this.payload.heroPower) {
      parts.push(`Acquired ${POWER_CEREMONY_META[this.payload.heroPower].name}.`);
    }
    this.liveRegion.textContent = parts.join(' ');
  }

  private pulseClass(cls: string, ms: number): void {
    if (!this.root || this.reduced) return;
    this.root.classList.remove(cls);
    // Force layout reflow only in real browsers when restarting a transient pulse.
    if (typeof this.root.getBoundingClientRect === 'function') {
      void this.root.getBoundingClientRect();
    }
    this.root.classList.add(cls);
    const rootRef = this.root;
    const removeAt = this.elapsedMs + ms;
    this.cues.push({
      atMs: removeAt,
      run: () => {
        if (this.root === rootRef) rootRef.classList.remove(cls);
      },
    });
  }

  private shake(): void {
    const enabled = this.hooks.isScreenShakeEnabled ? this.hooks.isScreenShakeEnabled() : true;
    if (!enabled || this.reduced) return;
    this.pulseClass('is-shake', 260);
  }

  private cue(c: PromotionAudioCue): void {
    if (this.reduced) return;
    this.hooks.onAudioCue?.(c);
  }

  private configureTimeline(payload: CeremonyPayload): void {
    const add = (atMs: number, run: () => void) => this.cues.push({ atMs, run });
    this.cues = [];
    const mountainMeta = payload.heroLevel ? mountainCeremonyMeta(payload.heroLevel.id) : null;

    if (payload.variant === 'audacity') {
      this.endMs = 7400;
      this.spans = [
        { stage: 'introduction', startMs: 0 },
        { stage: 'promotion', startMs: 260 },
        { stage: 'mountainReveal', startMs: 1620 },
        { stage: 'equipmentReveal', startMs: 4200 },
        { stage: 'rewardReady', startMs: 7400 },
      ];
      add(0, () => {
        this.root?.classList.add('did-intro');
        this.cue({ type: 'heavenlyLight' });
      });
      add(260, () => {
        this.root?.classList.add('did-promo');
        this.cue({ type: 'folderDrop' });
      });
      add(840, () => {
        this.root?.classList.add('did-stamp');
        this.pulseClass('is-impact-flash', 140);
        this.shake();
        this.cue({ type: 'stampImpact' });
      });
      add(1020, () => this.cue({ type: 'promotionFlourish' }));
      add(1620, () => {
        this.root?.classList.add('did-folder-open');
        this.cue({ type: 'folderOpen' });
      });
      add(2020, () => this.root?.classList.add('did-lock-shake'));
      [2300, 2620, 2940].forEach((ms, idx) => {
        add(ms, () => {
          const lock = this.root?.querySelector<HTMLElement>(`.promo-lock-unit[data-lock="${idx}"]`);
          lock?.classList.add('is-unlocked');
          if (this.root) this.root.dataset.locksOpen = String(idx + 1);
          this.shake();
          this.cue({ type: 'padlockOpen', index: idx });
        });
      });
      add(3140, () => {
        this.root?.classList.add('did-lock-open', 'did-mountain-color');
        this.pulseClass('is-impact-flash', 160);
        this.cue({ type: 'mountainReveal', theme: 'celestial' });
      });
      ALL_POWERS.forEach((_power, idx) => {
        add(4450 + idx * 340, () => {
          const item = this.root?.querySelector<HTMLElement>(`.promo-ring-item[data-ring-index="${idx}"]`);
          item?.classList.add('is-lit');
          this.cue({ type: 'audacityPowerLit', index: idx });
        });
      });
      add(6620, () => {
        this.root?.classList.add('did-audacity-seal', 'did-power-reveal');
        this.pulseClass('is-impact-flash', 180);
        this.shake();
        this.cue({ type: 'stampImpact' });
        this.cue({ type: 'audacityFinale' });
      });
      return;
    }

    // Common Act I (0 -> 1580 ms)
    add(0, () => {
      this.root?.classList.add('did-intro');
      this.cue({ type: 'heavenlyLight' });
    });
    add(240, () => {
      this.root?.classList.add('did-promo');
      this.cue({ type: 'folderDrop' });
    });
    add(820, () => {
      this.root?.classList.add('did-stamp');
      this.pulseClass('is-impact-flash', 130);
      this.shake();
      this.cue({ type: 'stampImpact' });
    });
    add(990, () => this.cue({ type: 'promotionFlourish' }));

    if (payload.variant === 'mountain-only') {
      this.endMs = 3850;
      this.spans = [
        { stage: 'introduction', startMs: 0 },
        { stage: 'promotion', startMs: 240 },
        { stage: 'mountainReveal', startMs: 1580 },
        { stage: 'rewardReady', startMs: 3850 },
      ];
      add(1580, () => {
        this.root?.classList.add('did-folder-open');
        this.cue({ type: 'folderOpen' });
      });
      add(2020, () => this.root?.classList.add('did-lock-shake'));
      add(2420, () => {
        this.root?.classList.add('did-lock-open');
        this.root?.querySelector('.promo-lock-unit')?.classList.add('is-unlocked');
        this.cue({ type: 'padlockOpen', index: 0 });
      });
      add(2580, () => {
        this.root?.classList.add('did-mountain-color');
        this.pulseClass('is-impact-flash', 140);
        this.shake();
        this.cue({ type: 'mountainReveal', theme: mountainMeta?.theme ?? 'autumn' });
      });
      return;
    }

    if (payload.variant === 'equipment-only') {
      this.endMs = 4250;
      this.spans = [
        { stage: 'introduction', startMs: 0 },
        { stage: 'promotion', startMs: 240 },
        { stage: 'equipmentArrival', startMs: 1580 },
        { stage: 'equipmentReveal', startMs: 2780 },
        { stage: 'rewardReady', startMs: 4250 },
      ];
      this.scheduleEquipmentCues(add, payload.heroPower!, 1580);
      return;
    }

    // Standard: Mountain + Equipment (~6.0 s)
    this.endMs = 6050;
    this.spans = [
      { stage: 'introduction', startMs: 0 },
      { stage: 'promotion', startMs: 240 },
      { stage: 'mountainReveal', startMs: 1580 },
      { stage: 'equipmentArrival', startMs: 3560 },
      { stage: 'equipmentReveal', startMs: 4720 },
      { stage: 'rewardReady', startMs: 6050 },
    ];
    add(1580, () => {
      this.root?.classList.add('did-folder-open');
      this.cue({ type: 'folderOpen' });
    });
    add(1980, () => this.root?.classList.add('did-lock-shake'));
    add(2360, () => {
      this.root?.classList.add('did-lock-open');
      this.root?.querySelector('.promo-lock-unit')?.classList.add('is-unlocked');
      this.cue({ type: 'padlockOpen', index: 0 });
    });
    add(2520, () => {
      this.root?.classList.add('did-mountain-color');
      this.pulseClass('is-impact-flash', 130);
      this.shake();
      this.cue({ type: 'mountainReveal', theme: mountainMeta?.theme ?? 'autumn' });
    });
    this.scheduleEquipmentCues(add, payload.heroPower!, 3560);
  }

  private scheduleEquipmentCues(
    add: (atMs: number, run: () => void) => void,
    power: SpotPowerKind,
    arrivalStartMs: number,
  ): void {
    add(arrivalStartMs, () => {
      this.root?.classList.add('did-crate-drop');
      this.cue({ type: 'crateArrive' });
    });
    add(arrivalStartMs + 420, () => {
      this.root?.classList.add('did-crate-land');
      this.shake();
      this.cue({ type: 'crateImpact' });
    });
    add(arrivalStartMs + 680, () => {
      this.root?.classList.add('did-crate-charge');
      this.cue({ type: 'crateCharge' });
    });
    add(arrivalStartMs + 1160, () => {
      this.root?.classList.add('did-crate-open');
      this.pulseClass('is-impact-flash', 140);
      this.shake();
      this.cue({ type: 'crateOpen' });
    });
    add(arrivalStartMs + 1340, () => {
      this.root?.classList.add('did-power-reveal');
      this.cue({ type: 'powerAcquire', power });
      this.demo?.setActive(true);
    });
  }

  private fireDueCues(elapsed: number): void {
    // Iterate by index because pulseClass may append removal callbacks during firing.
    for (let i = 0; i < this.cues.length; i++) {
      if (this.firedCues.has(i)) continue;
      if (elapsed >= this.cues[i].atMs) {
        this.firedCues.add(i);
        this.cues[i].run();
      }
    }
  }

  private stageAt(elapsed: number): CeremonyStage {
    let active: CeremonyStage = 'introduction';
    for (const span of this.spans) {
      if (elapsed >= span.startMs) active = span.stage;
    }
    return active;
  }

  private tick = (now: number): void => {
    if (!this.isOpen || this.stage === 'rewardReady') {
      this.rafId = 0;
      return;
    }
    if (!document.hidden) {
      if (!this.startAt) this.startAt = now - this.elapsedMs;
      this.elapsedMs = Math.max(0, now - this.startAt);
      this.fireDueCues(this.elapsedMs);
      const nextStage = this.stageAt(this.elapsedMs);
      if (nextStage === 'rewardReady' || this.elapsedMs >= this.endMs) {
        this.enterRewardReady(false);
        this.rafId = 0;
        return;
      }
      this.setStage(nextStage);
    } else {
      // Shift startAt forward so hidden-tab time doesn't skip the ceremony.
      if (this.startAt) this.startAt = now - this.elapsedMs;
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === 'Tab') {
      const buttons = Array.from(this.root?.querySelectorAll<HTMLButtonElement>('button:not([hidden]):not([disabled])') ?? []);
      if (buttons.length === 0) return;
      const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = buttons[(idx + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length];
      next.focus({ preventScroll: true });
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (this.stage !== 'rewardReady') this.skip();
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (this.stage !== 'rewardReady') {
        this.skip();
      } else {
        // Brief guard so skipping right as the frame flips can't accidentally dismiss rewards.
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - this.rewardReadyAt >= 180) {
          this.accept();
        }
      }
    }
  };

  private mount(payload: CeremonyPayload, joined: boolean): void {
    const root = document.createElement('div');
    root.className = `promo-ceremony is-variant-${payload.variant}${this.reduced ? ' is-reduced' : ''}`;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Heaven HR Promotion Ceremony');
    root.dataset.variant = payload.variant;
    root.dataset.stage = 'introduction';
    if (payload.preview) root.dataset.preview = 'true';
    root.tabIndex = -1;

    const mountainMeta = payload.heroLevel ? mountainCeremonyMeta(payload.heroLevel.id) : null;
    if (mountainMeta) {
      root.style.setProperty('--promo-accent', mountainMeta.accent);
      root.style.setProperty('--promo-glow', mountainMeta.glow);
      root.style.setProperty('--promo-bg-tint', mountainMeta.bgTint);
    }

    const rankRemark = RANK_PROMOTION_REMARKS[payload.toRank.id] ?? 'Heaven HR acknowledges your survival rate.';
    const extraLevels = payload.heroLevel
      ? payload.unlockedLevels.filter((lvl) => lvl.id !== payload.heroLevel!.id)
      : [];
    const extraPowers = payload.heroPower
      ? payload.unlockedPowers.filter((p) => p !== payload.heroPower)
      : [];

    const primaryLabel =
      payload.variant === 'audacity'
        ? 'ACKNOWLEDGE RESPONSIBILITY'
        : payload.variant === 'mountain-only'
          ? 'VIEW ASSIGNMENT'
          : 'ACCEPT EQUIPMENT';

    const rankRangeText = payload.fromRank.rank < payload.toRank.rank
      ? `RANK ${payload.fromRank.rank} → RANK ${payload.toRank.rank}`
      : `RANK ${payload.toRank.rank}`;

    const sprintNote = payload.unlockedSprintLevels.length > 0
      ? `<span class="promo-sprint-note">Sunset Sprint Unlocked: ${escapeHtml(payload.unlockedSprintLevels.map((l) => l.name).join(', '))}</span>`
      : '';

    const extraLevelsHtml = extraLevels.length > 0
      ? `<div class="promo-multi-chips">${extraLevels
          .map((l) => `<span class="promo-multi-chip">Case Opened: ${escapeHtml(l.name)}</span>`)
          .join('')}</div>`
      : '';

    const extraPowersHtml = extraPowers.length > 0
      ? `<div class="promo-multi-chips">${extraPowers
          .map((p) => `<span class="promo-multi-chip">Also Issued: ${escapeHtml(POWER_CEREMONY_META[p].name)}</span>`)
          .join('')}</div>`
      : '';

    // Backdrop: Heaven HR Blueprint Mat + parting opening clouds
    const blueprintRef = payload.heroLevel
      ? `${(caseNumberForLevel(payload.heroLevel.id) ?? 'CASE FILE').toUpperCase()} · FORM 9-B`
      : `RANK ${payload.toRank.rank} · FORM 9-B`;
    const backdropHtml = `
      <div class="promo-backdrop" aria-hidden="true">
        <div class="promo-blueprint-grid"></div>
        <div class="promo-blueprint-ring"></div>
        <div class="promo-blueprint-frame"></div>
        <div class="promo-blueprint-stamp">HEAVEN HR · DEPT OF SURVIVAL<br>${escapeHtml(blueprintRef)}</div>
        <div class="promo-cloud promo-cloud-left"></div>
        <div class="promo-cloud promo-cloud-right"></div>
        <div class="promo-impact-flash"></div>
      </div>`;

    // Act I: Heaven HR Personnel Folder + Rubber Stamp
    const act1Html = `
      <section class="promo-act promo-act-folder" aria-label="Promotion details">
        <div class="promo-folder-card">
          <div class="promo-folder-tab">PERSONNEL FILE · ${escapeHtml(rankRangeText)}</div>
          <div class="promo-paper-clip" aria-hidden="true"></div>
          ${renderHeavenHrCrestSvg()}
          <div class="promo-dept">HEAVEN HR</div>
          <div class="promo-subdept">Department of Human Survival</div>
          <div class="promo-file-rows">
            <div><span>Employee</span><b>YOU</b></div>
            <div><span>Assigned Human</span><b>Gary</b></div>
            <div><span>Pay Grade</span><b>${payload.toRank.payGradeMultiplier.toFixed(2)}× ★</b></div>
            ${payload.totalBonusStars > 0 ? `<div><span>Promotion Bonus</span><b class="promo-bonus-val">+${payload.totalBonusStars} ★</b></div>` : ''}
          </div>
          <div class="promo-stamp-wrap">
            <div class="promo-stamp-mark" aria-hidden="true">PROMOTED</div>
            ${renderStampBurstHtml()}
          </div>
          <div class="promo-rank-title">${escapeHtml(payload.toRank.title.toUpperCase())}</div>
          <p class="promo-rank-remark">“${escapeHtml(rankRemark)}”</p>
          ${sprintNote}
        </div>
        <div class="promo-stamp-tool" aria-hidden="true">${renderRubberStampSvg()}</div>
      </section>`;

    // Act II: Mountain Unlock Poster + Padlock(s) + Biome Particles
    let act2Html = '';
    if (payload.heroLevel && mountainMeta) {
      const caseCode = caseNumberForLevel(payload.heroLevel.id) ?? 'CASE FILE';
      const isAudacity = payload.variant === 'audacity';
      const posterSvg = renderLevelPoster(
        {
          id: `ceremony-${payload.heroLevel.id}`,
          name: payload.heroLevel.name,
          posterTheme: payload.heroLevel.posterTheme,
          altitudeM: payload.heroLevel.altitudeM,
        },
        { mode: 'casual', skinId: 'classic', variant: 0 },
      );
      const lockMarkup = isAudacity
        ? `<div class="promo-lock-row is-triple">
            <div class="promo-lock-unit" data-lock="0">${renderGoldenPadlockSvg(0)}</div>
            <div class="promo-lock-unit" data-lock="1">${renderGoldenPadlockSvg(1)}</div>
            <div class="promo-lock-unit" data-lock="2">${renderGoldenPadlockSvg(2)}</div>
          </div>`
        : `<div class="promo-lock-row">
            <div class="promo-lock-unit" data-lock="0">${renderGoldenPadlockSvg(0)}</div>
          </div>`;

      act2Html = `
        <section class="promo-act promo-act-mountain" aria-label="New mountain unlocked">
          <div class="promo-eyebrow">${isAudacity ? 'FINAL CASE FILE AUTHORISED' : 'NEW MOUNTAIN UNLOCKED'}</div>
          <div class="promo-case-pill">${escapeHtml(caseCode.toUpperCase())}${(payload.variant === 'mountain-only' || joined) ? ' · ' + escapeHtml(payload.toRank.title.toUpperCase()) : ''}</div>
          <div class="promo-poster-stage">
            ${renderBiomeBurstHtml(mountainMeta.theme)}
            <div class="promo-poster-card">
              <div class="promo-poster-art">${posterSvg}</div>
              <div class="promo-poster-frost" aria-hidden="true"></div>
              ${lockMarkup}
            </div>
          </div>
          <h2 class="promo-mountain-name">${escapeHtml(payload.heroLevel.name.toUpperCase())}</h2>
          <p class="promo-mountain-tagline">${escapeHtml(mountainMeta.tagline)}</p>
          ${extraLevelsHtml}
        </section>`;
    }

    // Act III: Either Standard Equipment Crate + Demo OR Mt. Audacity 6-Power Finale Ring
    let act3Html = '';
    if (payload.variant === 'audacity') {
      const ringItems = ALL_POWERS.map((p: PowerKind, idx: number) => {
        const meta = getPowerMeta(p);
        const angleDeg = -90 + idx * 60;
        return `<div class="promo-ring-item" data-ring-index="${idx}" data-power="${p}" style="--ang:${angleDeg}deg;--pcol:${POWER_RING_COLORS[p]}">
          <div class="promo-ring-icon">${icon(p)}</div>
          <span class="promo-ring-label">${escapeHtml(meta.label)}</span>
        </div>`;
      }).join('');
      act3Html = `
        <section class="promo-act promo-act-audacity" aria-label="All six divine powers authorised">
          <div class="promo-eyebrow is-gold">ALL DIVINE EQUIPMENT AUTHORISED</div>
          <p class="promo-audacity-sub">Six powers. One human. No further excuses.</p>
          <div class="promo-audacity-ring">
            <div class="promo-ring-pulse" aria-hidden="true"></div>
            <div class="promo-ring-core">
              ${renderOfficialSealSvg('AUTHORISED', 'ALL 6 POWERS')}
            </div>
            ${ringItems}
          </div>
        </section>`;
    } else if (payload.heroPower) {
      const pMeta = POWER_CEREMONY_META[payload.heroPower];
      const costVal = pMeta.cost();
      const bindingHint = formatInputBindingHint(
        this.hooks.isTouch ? this.hooks.isTouch() : false,
        this.hooks.getSettings?.(),
      );
      act3Html = `
        <section class="promo-act promo-act-equipment" aria-label="New divine power acquired">
          <div class="promo-delivery-beam" aria-hidden="true"></div>
          <div class="promo-crate-stage">
            ${renderEquipmentCrateSvg(pMeta.name.toUpperCase())}
            <div class="promo-power-burst" aria-hidden="true"></div>
            <div class="promo-power-emblem" style="--p-accent:${pMeta.accent};--p-glow:${pMeta.glow}">
              <span class="promo-power-badge">${escapeHtml(pMeta.badgeText)}</span>
              <div class="promo-power-icon">${icon(payload.heroPower)}</div>
            </div>
          </div>
          <div class="promo-equipment-card">
            <div class="promo-eyebrow is-cyan">DIVINE POWER ACQUIRED</div>
            <h2 class="promo-power-name">${escapeHtml(pMeta.name.toUpperCase())}</h2>
            <div class="promo-demo-slot"></div>
            <p class="promo-power-desc">${escapeHtml(pMeta.description)}</p>
            <div class="promo-power-meta-row">
              <span class="promo-meta-pill">Faith cost: <b>${costVal}</b></span>
              <span class="promo-meta-pill is-quiet">${escapeHtml(bindingHint)}</span>
            </div>
            ${extraPowersHtml}
          </div>
        </section>`;
    }

    root.innerHTML = `
      ${backdropHtml}
      <div class="promo-topbar">
        ${payload.preview ? '<span class="promo-preview-badge">PREVIEW · NO REWARDS SAVED</span>' : '<span></span>'}
        <button type="button" class="promo-skip-btn" aria-label="Skip animation">Skip <kbd>Esc</kbd></button>
      </div>
      <div class="promo-stage-shell">
        <div class="promo-stage-grid">
          ${act1Html}
          ${act2Html}
          ${act3Html}
        </div>
        <footer class="promo-footer">
          <button type="button" class="promo-accept-btn">${escapeHtml(primaryLabel)}</button>
        </footer>
      </div>
      <div class="sr-only" aria-live="polite" data-promo-live></div>`;

    const demoSlot = root.querySelector<HTMLElement>('.promo-demo-slot');
    if (demoSlot && payload.heroPower) {
      this.demo = createPowerDemonstration(payload.heroPower, { reducedMotion: this.reduced });
      demoSlot.appendChild(this.demo.element);
    }

    // Build explicit DOM refs for ring items, lock units, and buttons so both real DOM & fake-dom tests work cleanly.
    this.ringItems = Array.from(root.querySelectorAll<HTMLElement>('.promo-ring-item'));
    this.lockUnits = Array.from(root.querySelectorAll<HTMLElement>('.promo-lock-unit'));
    this.skipBtn = root.querySelector<HTMLButtonElement>('.promo-skip-btn');
    this.primaryBtn = root.querySelector<HTMLButtonElement>('.promo-accept-btn');
    this.liveRegion = root.querySelector<HTMLElement>('[data-promo-live]');

    if (!this.skipBtn) {
      const btn = document.createElement('button');
      btn.className = 'promo-skip-btn';
      btn.textContent = 'Skip';
      this.skipBtn = btn;
    }
    if (!this.primaryBtn) {
      const btn = document.createElement('button');
      btn.className = 'promo-accept-btn';
      btn.textContent = primaryLabel;
      this.primaryBtn = btn;
    }
    if (!this.liveRegion) {
      const live = document.createElement('div');
      live.className = 'sr-only';
      this.liveRegion = live;
    }

    this.skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.skip();
    });
    this.primaryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.accept();
    });

    this.parent.appendChild(root);
    this.root = root;
    root.focus({ preventScroll: true });
  }
}
