import type { GameAudio } from '../audio/game-audio';
import { trackForLevel } from '../audio/samples';
import type { CinematicContext, CinematicDefinition } from '../cinematics/types';
import { getSprintLeaderboardService } from '../community/sprint-leaderboard-api';
import type { RunCallback } from '../render/title-antics';
import {
  CITATIONS,
  citationTrophyLabel,
  pickShuffleSkin,
  type CitationId,
  type ClimbStarPayout,
  type GarySkinId,
  type PromotionEvent,
} from '../sim/citations';
import { SKILL, SUMMIT, TICK_MS } from '../sim/config';
import type { CustomLevelDoc } from '../sim/custom-level';
import { LEVELS, resolveLevelId, type GameMode, type LevelDef } from '../sim/level';
import { ALL_POWERS, resolveAllowedLoadout, type PowerKind } from '../sim/powers';
import { countActiveModifiers } from '../sim/modifiers';
import type { CoopConfig } from '../sim/coop';
import {
  swapAuditorShiftForRound2,
  type AuditorRoundResult,
  type AuditorShiftConfig,
} from '../sim/auditor-shift';
import {
  swapFriendModeForRound2,
  type FriendModeConfig,
  type FriendRoundResult,
} from '../sim/friend-mode';
import type { DoubleBookingConfig } from '../sim/double-booking';
import type { CoopLaunchSetup } from '../ui/coop-input';
import { Sim, type Modifiers, type SimEvent } from '../sim/sim';
import { isStoryCaseId } from '../sim/story-state';
import { collectAffordableItems } from '../ui/campaign-cta';
import type { TimeScale } from '../ui/debug-tools';
import type { Input } from '../ui/input';
import { isTypingTarget } from '../ui/menu-nav';
import { buildCeremonyPayload, type CeremonyPreviewPreset } from '../ui/promotion-payload';
import { RequisitionModal } from '../ui/requisition';
import { courseRevision, performanceReview } from '../ui/run-records';
import { loadSprintGhost } from '../ui/sprint-ghost';
import { pickUnseenEquipmentHint } from '../ui/tutorial-state';
import { effectiveClimbSpeed } from '../ui/settings';
import { castPowersFromEvents } from '../ui/unlock-indicators';
import type {
  ClimbSessionDeps,
  ClimbSessionRuntime,
  RequisitionLike,
  ResetClimbStateOptions,
} from './climb-session-types';
import {
  debugHooks as debugHooksFor,
  setDebugRun as setDebugRunFor,
  skipAudacityFinale as skipAudacityFinaleFor,
} from './session-debug';
import {
  ENDING_CINEMATIC_ID,
  buildCinematicContext as buildCinematicContextFor,
  canRecordStory as canRecordStoryFor,
  chapter as chapterFor,
  createEndingCutsceneHandle as createEndingCutsceneHandleFor,
  eligibleCampaignClimb as eligibleCampaignClimbFor,
  freshEligible as freshEligibleFor,
  openArchives as openArchivesFor,
  playEndingCutscene as playEndingCutsceneFor,
  playPromotionPreview as playPromotionPreviewFor,
  registerStoryChapters as registerStoryChaptersFor,
  releaseCeremony as releaseCeremonyFor,
  type StoryRunnerHost,
} from './story-runner';

export { ENDING_CINEMATIC_ID };

export type {
  RequisitionLike,
  EditorStateBridge,
  TitleStateBridge,
  ClimbSessionRenderer,
  ClimbSessionHud,
  ClimbSessionInput,
  ClimbSessionPause,
  ClimbSessionStoryDirector,
  ClimbSessionCeremony,
  ClimbSessionAudio,
  ClimbSessionRestartWipe,
  ClimbSessionDeps,
  ClimbSessionRuntime,
  ResetClimbStateOptions,
} from './climb-session-types';

/** Coordinates active-climb state, Sim lifecycle, event dispatch, summit/finale timing, and resets. */
export class ClimbSession {
  sim: Sim;
  levelId: string;
  climbStart: number | undefined;
  mode: GameMode;
  modifiers: Modifiers;
  coop: CoopConfig | undefined;
  auditorShift: AuditorShiftConfig | undefined;
  auditorRound1Config: AuditorShiftConfig | undefined;
  auditorRound1Result: AuditorRoundResult | null = null;
  auditorRound2Result: AuditorRoundResult | null = null;
  auditorRoundEndAt: number | null = null;
  friendMode: FriendModeConfig | undefined;
  friendRound1Config: FriendModeConfig | undefined;
  friendRound1Result: FriendRoundResult | null = null;
  friendRound2Result: FriendRoundResult | null = null;
  friendRoundEndAt: number | null = null;
  doubleBooking: DoubleBookingConfig | undefined;
  loadout: readonly PowerKind[] | undefined;
  recordEligible: boolean;
  careerEligible: boolean;
  activeClimbSkin: GarySkinId;
  summitAt: number | null = null;
  skipSummitSummary = false;
  skipped3DFinale = false;
  liveTail = false;
  summitHitstopMs = 0;
  beatHitstopMs = 0;
  beatSlowMoMs = 0;
  beatSlowMoTotalMs = 0;
  climbUnlocked: CitationId[] = [];
  pendingPromotions: PromotionEvent[] = [];
  synergiesThisClimb = 0;
  clutchSavesThisClimb = 0;
  divineFlowThisClimb = 0;
  firstClearPhotoId: string | undefined;
  preparedOpening: { levelId: string; mode: GameMode; def: CinematicDefinition } | null = null;
  requisition: RequisitionLike | undefined;
  climbCallback: RunCallback | undefined;

  acc = 0;
  debugTimeScale: TimeScale = 1;
  debugFrozen = false;

  private lastEquippedSkin: GarySkinId;
  private releaseCeremonyOwner: (() => void) | null = null;
  private runtime: ClimbSessionRuntime | null = null;
  private sprintSubmitSeq = 0;

  constructor(private readonly deps: ClimbSessionDeps) {
    this.levelId = deps.initialLevelId;
    this.climbStart = deps.startX;
    this.mode = deps.initialMode;
    this.modifiers = deps.initialModifiers;
    this.coop = undefined;
    this.loadout = deps.initialLoadout;
    this.recordEligible =
      deps.canRecordClean && !deps.editor.customLevelDef && !deps.editorRequested;
    // Waivers and Practice Sprint still earn non-medal Citations; only dev/cheat/custom runs are excluded.
    this.careerEligible = this.recordEligible;
    this.activeClimbSkin = deps.career.equippedSkin;
    this.lastEquippedSkin = deps.career.equippedSkin;
    if (deps.skipTitle && deps.career.value.shuffleUnlocked) {
      this.activeClimbSkin = pickShuffleSkin(deps.career.value, Math.random);
    }
    this.sim = this.makeSim();
  }

  get isRequisitionOpen(): boolean {
    return Boolean(this.requisition?.open);
  }

  /** Debug-tools callbacks wired to the active climb session (no static import of debug-tools). */
  debugHooks(onTaintEditor: () => void) {
    return debugHooksFor(this, this.requireRuntime(), onTaintEditor);
  }

  /** Console/debug facade for the ending cutscene player exposed on `window.__game`. */
  createEndingCutsceneHandle() {
    return createEndingCutsceneHandleFor(this.storyHost());
  }

  openArchives(onRedraw: () => void): Promise<void> {
    return openArchivesFor(this.storyHost(), onRedraw);
  }

  attach(runtime: ClimbSessionRuntime): void {
    this.runtime = runtime;
    this.requisition =
      runtime.requisition ??
      new RequisitionModal(this.deps.container, {
        onApply: (nextLoadout) => {
          this.sim.requisition(nextLoadout);
          runtime.hud.setLoadout(this.sim.loadout);
          runtime.input.reset(this.sim);
          runtime.input.paused = runtime.pause.paused || this.deps.restartWipe.covering;
          this.deps.resetClock();
        },
        onClose: () => {
          runtime.input.paused = runtime.pause.paused || this.deps.restartWipe.covering;
          this.deps.resetClock();
        },
        onAudio: (cue) => this.deps.audio.menu.play(cue === 'stamp' ? 'stamp' : 'paper'),
      });
    this.resetHud();
    this.syncSprintAssist();
    if (runtime.bindListeners !== false) {
      this.bindDomListeners();
    }
  }

  /** Register all lazy story chapter cinematics with the StoryDirector registry. */
  registerStoryChapters(): void {
    registerStoryChaptersFor(this.storyHost());
  }

  freshEligible(): boolean {
    return freshEligibleFor(this.storyHost());
  }

  canRecordStory(): boolean {
    return canRecordStoryFor(this.storyHost());
  }

  eligibleCampaignClimb(): boolean {
    return eligibleCampaignClimbFor(this.storyHost());
  }

  chapter() {
    return chapterFor(this.storyHost());
  }

  /** Prepares the outfit for a fresh climb, honouring Shuffle when it is enabled. */
  syncClimbSkin(): void {
    const state = this.deps.career.value;
    this.activeClimbSkin = state.shuffleUnlocked
      ? pickShuffleSkin(this.deps.career.value, Math.random, this.activeClimbSkin)
      : state.equippedSkin;
    this.runtime?.renderer.setGarySkin(
      this.activeClimbSkin,
      this.activeClimbSkin === this.deps.career.equippedSkin
        ? this.deps.career.collection?.color
        : undefined,
    );
  }

  /** Respond to career cosmetic changes (keeping Shuffle active unless the equipped skin changed). */
  syncCareerSkinChange(state: { shuffleUnlocked: boolean; equippedSkin: GarySkinId }): void {
    if (!state.shuffleUnlocked || state.equippedSkin !== this.lastEquippedSkin) {
      this.activeClimbSkin = state.equippedSkin;
    }
    this.lastEquippedSkin = state.equippedSkin;
    this.runtime?.renderer.setGarySkin(
      this.activeClimbSkin,
      this.activeClimbSkin === this.deps.career.equippedSkin
        ? this.deps.career.collection?.color
        : undefined,
    );
  }

  releaseCeremony(): void {
    releaseCeremonyFor(this.storyHost());
  }

  playPromotionPreview(preset: CeremonyPreviewPreset, forceReducedMotion = false): void {
    playPromotionPreviewFor(this.storyHost(), preset, forceReducedMotion);
  }

  buildCinematicContext(opts?: {
    isPreview?: boolean;
    isManualReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  }): CinematicContext {
    return buildCinematicContextFor(this.storyHost(), opts);
  }

  playEndingCutscene(opts?: {
    onDone?: () => void;
    scene?: number;
    isPreview?: boolean;
    isReplay?: boolean;
    skinOverride?: GarySkinId | null;
    forceReducedMotion?: boolean;
  }): void {
    playEndingCutsceneFor(this.storyHost(), opts);
  }

  openRequisitionDesk(): void {
    const rt = this.runtime;
    const desk = this.sim.audacity?.deskInRange;
    if (
      !rt ||
      !desk ||
      rt.pause.paused ||
      rt.pause.onTitleScreen ||
      rt.pause.isLoading ||
      this.deps.restartWipe.covering ||
      this.requisition?.open
    ) {
      return;
    }
    rt.input.paused = true;
    rt.input.reset(this.sim);
    this.requisition?.show(desk.label, this.sim.loadout, this.sim.requisitionPool);
  }

  skipAudacityFinale(): void {
    skipAudacityFinaleFor(this, this.runtime, this.deps);
  }

  makeSim(): Sim {
    const { editor, career, requestedSeed, invincibleParam, infFaithParam, getDebugTools } = this.deps;
    const customLevelDef = editor.customLevelDef;
    const activeCustomDoc = editor.activeCustomDoc;
    const allowedPool = customLevelDef?.rules?.allowedPowers;
    const customModifiers: Modifiers = customLevelDef?.rules?.ironGary ? { ironGary: true } : {};
    const requestedCustomLoadout = customLevelDef
      ? activeCustomDoc?.lockedLoadout
        ? customLevelDef.defaultLoadout
        : (this.loadout ?? customLevelDef.defaultLoadout)
      : this.loadout;
    const next = new Sim({
      ...(customLevelDef ? { level: customLevelDef } : { levelId: this.levelId }),
      customLevel: Boolean(customLevelDef),
      startX: this.climbStart,
      seed: customLevelDef ? (activeCustomDoc?.seed ?? requestedSeed) : requestedSeed,
      modifiers: customLevelDef ? customModifiers : this.modifiers,
      mode: customLevelDef ? 'casual' : this.mode,
      coop: customLevelDef ? undefined : this.coop,
      auditorShift: customLevelDef ? undefined : this.auditorShift,
      friendMode: customLevelDef ? undefined : this.friendMode,
      doubleBooking: customLevelDef ? undefined : this.doubleBooking,
      loadout: customLevelDef ? resolveAllowedLoadout(requestedCustomLoadout, allowedPool) : this.loadout,
      requisitionPool:
        allowedPool && allowedPool.length > 0 ? [...allowedPool] : this.requisitionPoolForCareer(),
    });
    if (!customLevelDef && !this.coop && !this.auditorShift && !this.friendMode && !this.doubleBooking && this.mode === 'casual' && isStoryCaseId(next.level.id)) {
      const cleared = career.value.campaignClears;
      next.gary.awareness =
        cleared.includes('mt-audacity') ? 6
        : next.level.id === 'mt-audacity' || cleared.includes('mt-mirage') ? 5
        : next.level.id === 'mt-mirage' || cleared.includes('mt-sizzle') ? 4
        : next.level.id === 'mt-sizzle' || cleared.includes('mt-wipeout') ? 3
        : next.level.id === 'mt-wipeout' || cleared.includes('mt-blunder') ? 2
        : next.level.id === 'mt-blunder' || cleared.includes('tutorial') ? 1 : 0;
    }
    if (invincibleParam) next.debug.invincible = true;
    if (infFaithParam) next.debug.infiniteFaith = true;
    getDebugTools()?.bindSim(next);
    return next;
  }

  /** Reset summit/finale/hitstop/slow-mo timing flags shared across climb & editor transitions. */
  private clearTimingFlags(): void {
    this.summitAt = null;
    this.auditorRoundEndAt = null;
    this.friendRoundEndAt = null;
    this.skipSummitSummary = false;
    this.skipped3DFinale = false;
    this.liveTail = false;
    this.summitHitstopMs = 0;
    this.beatHitstopMs = 0;
    this.beatSlowMoMs = 0;
    this.beatSlowMoTotalMs = 0;
  }

  /** Clear all climb-scoped modals, ceremonies, timers, and per-climb counters without spawning a Sim. */
  private clearSessionState(keepPreparedOpening = false): void {
    const rt = this.runtime;
    this.sprintSubmitSeq += 1;
    rt?.pause.setSprintLeaderboardState?.(null);
    this.climbCallback = undefined;
    this.firstClearPhotoId = undefined;
    if (!keepPreparedOpening) this.preparedOpening = null;
    this.requisition?.close();
    this.releaseCeremony();
    rt?.storyDirector.cancelAll();
    rt?.promotionCeremony.destroy();
    this.pendingPromotions = [];
    rt?.pause.setCutsceneActive(false);
    this.clearTimingFlags();
    this.climbUnlocked = [];
    this.synergiesThisClimb = 0;
    this.clutchSavesThisClimb = 0;
    this.divineFlowThisClimb = 0;
    this.acc = 0;
    if (rt) rt.renderer.holdPorch = false;
  }

  /**
   * Canonical climb-scoped state reset used by every transition path:
   * closes any open Requisition modal, cancels active ceremonies/films, clears summit/hitstop/slow-mo
   * timers and per-climb counters, optionally syncs active climb skin, spawns a fresh Sim, and
   * updates audio/renderer/HUD/Input.
   */
  resetClimbState(opts: ResetClimbStateOptions = {}): void {
    const {
      syncSkin = false,
      keepTutorialDismissed = false,
      keepPreparedOpening = false,
      mountRenderer = true,
      prepareAudio = true,
      syncUi = true,
    } = opts;
    const rt = this.runtime;
    this.clearSessionState(keepPreparedOpening);
    this.deps.resetClock();
    if (syncSkin) this.syncClimbSkin();
    this.sim = this.makeSim();
    if (prepareAudio) this.deps.audio.prepareLevel(this.sim);
    if (mountRenderer) rt?.renderer.setSim(this.sim);
    if (syncUi) this.syncUiForSim(keepTutorialDismissed);
  }

  resetClimb(keepTutorialDismissed = false): void {
    this.resetClimbState({ keepTutorialDismissed });
  }

  setLevel(nextId: string): void {
    const rt = this.requireRuntime();
    this.deps.editor.closeEditorIfOpen();
    this.deps.editor.clearCustomCourse();
    this.deps.restartWipe.cancel();
    rt.input.paused = rt.pause.paused;
    this.levelId = resolveLevelId(nextId);
    this.climbStart = undefined;
    this.coop = undefined;
    this.clearAuditorMatch();
    rt.pause.clearCoopInput?.();
    this.loadout = rt.pause.getLoadout(this.levelId);
    this.recordEligible = this.freshEligible();
    this.careerEligible = this.recordEligible;
    rt.pause.selectLevel(this.levelId);
    this.resetClimbState({ syncSkin: true });
  }

  /** Reset all local PvP match state (called when leaving Local MP or starting another mode). */
  private clearAuditorMatch(): void {
    this.auditorShift = undefined;
    this.auditorRound1Config = undefined;
    this.auditorRound1Result = null;
    this.auditorRound2Result = null;
    this.auditorRoundEndAt = null;
    this.friendMode = undefined;
    this.friendRound1Config = undefined;
    this.friendRound1Result = null;
    this.friendRound2Result = null;
    this.friendRoundEndAt = null;
    this.doubleBooking = undefined;
  }

  /** Advance from Round 1 Shift Change handoff directly into Round 2 with swapped roles (no asset reload). */
  startAuditorRound2(): void {
    if (this.friendRound1Config && this.friendRound1Result) {
      this.startFriendRound2();
      return;
    }
    const rt = this.requireRuntime();
    if (!this.auditorRound1Config || !this.auditorRound1Result) return;
    this.deps.restartWipe.cancel();
    this.deps.audio.menu.play('start');
    this.auditorShift = swapAuditorShiftForRound2(this.auditorRound1Config, this.auditorRound1Result);
    this.auditorRound2Result = null;
    this.auditorRoundEndAt = null;
    this.recordEligible = false;
    this.careerEligible = false;
    this.resetClimbState({ syncSkin: true, keepTutorialDismissed: true });
    rt.pause.resume(true);
    rt.input.paused = rt.pause.paused;
  }

  /** Advance from Round 1 Shift Change handoff into Round 2 of Keep Your Friend Alive (no asset reload). */
  startFriendRound2(): void {
    const rt = this.requireRuntime();
    if (!this.friendRound1Config || !this.friendRound1Result) return;
    this.deps.restartWipe.cancel();
    this.deps.audio.menu.play('start');
    this.friendMode = swapFriendModeForRound2(this.friendRound1Config, this.friendRound1Result);
    this.friendRound2Result = null;
    this.friendRoundEndAt = null;
    this.recordEligible = false;
    this.careerEligible = false;
    this.resetClimbState({ syncSkin: true, keepTutorialDismissed: true });
    rt.pause.resume(true);
    rt.input.paused = rt.pause.paused;
  }

  /** Reset active 2-round PvP matches back to Round 1 so mid-Round-2 restarts can't retry only Round 2. */
  private resetTwoRoundMatchToRound1(): void {
    if (this.auditorRound1Config) {
      this.auditorShift = { ...this.auditorRound1Config, round: 1 };
      this.auditorRound1Result = null;
      this.auditorRound2Result = null;
    }
    if (this.friendRound1Config) {
      this.friendMode = { ...this.friendRound1Config, round: 1 };
      this.friendRound1Result = null;
      this.friendRound2Result = null;
    }
  }

  restart(): void {
    const rt = this.requireRuntime();
    this.deps.restartWipe.cancel();
    this.resetTwoRoundMatchToRound1();
    this.resetClimbState({ syncSkin: true, keepTutorialDismissed: true });
    rt.pause.resume();
    rt.input.paused = rt.pause.paused;
  }

  triggerRestart(opts?: {
    keepTutorialDismissed?: boolean;
    cue?: 'paper' | 'start';
    beforeReset?: () => void;
  }): void {
    const rt = this.requireRuntime();
    const wasPaused = rt.pause.paused;
    this.deps.audio.menu.play(opts?.cue ?? 'paper');
    rt.input.reset();
    rt.input.paused = true;
    this.deps.restartWipe.run(() => {
      if (!rt.pause.canRestart) {
        rt.input.paused = rt.pause.paused;
        return;
      }
      opts?.beforeReset?.();
      this.resetTwoRoundMatchToRound1();
      this.deps.editor.recordCommunityAttemptIfActive();
      this.resetClimbState({
        syncSkin: true,
        keepTutorialDismissed: opts?.keepTutorialDismissed ?? true,
      });
      rt.renderer.playRestartArrival();
      const awayPaused = this.deps.settings.value.autoPause && (document.hidden || !document.hasFocus());
      if (wasPaused && !awayPaused) rt.pause.resume(true);
      rt.input.paused = rt.pause.paused;
    });
  }

  onSwitchOfficial(): void {
    this.mode = 'sprint';
    this.modifiers = { ironGary: true };
    this.coop = undefined;
    this.clearAuditorMatch();
    this.runtime?.pause.clearCoopInput?.();
    this.recordEligible = this.freshEligible();
    this.careerEligible = this.recordEligible;
    this.triggerRestart({ cue: 'start' });
  }

  setDebugRun(nextLevelId: string, nextMode: GameMode, official: boolean): void {
    setDebugRunFor(this, this.deps, this.requireRuntime(), nextLevelId, nextMode, official);
  }

  /** Start a decoded community course climb via the canonical climb reset path. */
  startCommunityClimb(opts: { doc: CustomLevelDoc; levelDef: LevelDef }): void {
    this.climbStart = undefined;
    this.coop = undefined;
    this.clearAuditorMatch();
    this.runtime?.pause.clearCoopInput?.();
    this.mode = 'casual';
    this.modifiers = opts.doc.rules?.ironGary ? { ironGary: true } : {};
    this.loadout = [
      ...resolveAllowedLoadout(
        opts.levelDef.defaultLoadout ?? opts.doc.loadout,
        opts.doc.rules?.allowedPowers,
      ),
    ];
    this.recordEligible = false;
    this.careerEligible = false;
    this.resetClimbState();
  }

  async onPrepareLevel(
    selected: Modifiers,
    chosenLevelId: string,
    onProgress: (pct: number, stage: number) => void,
    selectedMode?: GameMode,
    selectedLoadout?: readonly PowerKind[],
    isCancelled?: () => boolean,
    coopSetup?: CoopLaunchSetup,
  ): Promise<void> {
    const rt = this.requireRuntime();
    const prepTrack = (track: Parameters<GameAudio['prepareTrack']>[0]) =>
      this.deps.audio.prepareTrack(track);
    rt.title.clearRunCallback();
    this.deps.editor.closeEditorIfOpen();
    this.deps.editor.clearCustomCourse();
    this.deps.restartWipe.cancel();
    rt.input.paused = rt.pause.paused;
    rt.title.clearTitleQuip();
    // Free the title diorama before allocating the new mountain's meshes.
    rt.title.disposeTitle();
    this.levelId = resolveLevelId(chosenLevelId);
    this.climbStart = undefined;
    this.modifiers = coopSetup ? {} : selected;
    this.mode = coopSetup ? 'casual' : selectedMode ?? 'casual';
    this.coop = coopSetup?.auditorShift || coopSetup?.friendMode || coopSetup?.doubleBooking ? undefined : coopSetup?.coop;
    this.clearAuditorMatch();
    if (coopSetup?.auditorShift) {
      this.auditorShift = { ...coopSetup.auditorShift, round: 1 };
      this.auditorRound1Config = { ...this.auditorShift };
    } else if (coopSetup?.friendMode) {
      this.friendMode = { ...coopSetup.friendMode, round: 1 };
      this.friendRound1Config = { ...this.friendMode };
    } else if (coopSetup?.doubleBooking) {
      this.doubleBooking = { ...coopSetup.doubleBooking };
    }
    this.loadout = selectedLoadout
      ? coopSetup
        ? [...selectedLoadout]
        : this.deps.career.sanitizeLoadout(selectedLoadout, this.levelId)
      : rt.pause.getLoadout(this.levelId);
    const isLocalMp = Boolean(this.coop || this.auditorShift || this.friendMode || this.doubleBooking);
    if (!isLocalMp) rt.pause.clearCoopInput?.();
    this.recordEligible = isLocalMp ? false : this.freshEligible();
    this.careerEligible = this.recordEligible;
    this.resetClimbState({ syncSkin: true, mountRenderer: false, syncUi: false });
    onProgress(10, 0);
    await rt.renderer.prepareSim(this.sim, onProgress, isCancelled);
    if (isCancelled?.()) {
      if (isLocalMp) {
        this.coop = undefined;
        this.clearAuditorMatch();
        rt.pause.clearCoopInput?.();
      }
      return;
    }
    const film = isLocalMp ? undefined : this.chapter();
    const willPlayOpening = Boolean(
      film && rt.storyDirector.checkEligibility(film.intro, { isCasualCampaign: true, isEligible: true }).play,
    );
    if (willPlayOpening && film) {
      try {
        const openingDef =
          film.intro === '001A'
            ? (await import('../cinematics/foothills')).foothills(
                rt.renderer.renderer,
                '001A',
                () => rt.renderer.render(0, rt.input as Input, false, 1),
                prepTrack,
              )
            : await rt.storyDirector.registry.resolve(film.intro);
        if (isCancelled?.()) return;
        if (openingDef) {
          if (openingDef.prepare) {
            await openingDef.prepare(this.buildCinematicContext(), new AbortController().signal);
          }
          if (isCancelled?.()) return;
          this.preparedOpening = { levelId: this.sim.level.id, mode: this.sim.mode, def: openingDef };
        }
      } catch {
        // Fall back to StoryDirector's normal async prepare + error recovery on Deploy.
      }
    } else {
      const climbTrack = trackForLevel(this.sim.level);
      if (climbTrack) void this.deps.audio.prepareTrack(climbTrack);
    }
    this.syncUiForSim(false);
  }

  onDeploy(
    selected?: Modifiers,
    deployedLevelId?: string,
    deployedMode?: GameMode,
    deployedLoadout?: readonly PowerKind[],
    coopSetup?: CoopLaunchSetup,
  ): void {
    const rt = this.requireRuntime();
    const prepTrack = (track: Parameters<GameAudio['prepareTrack']>[0]) =>
      this.deps.audio.prepareTrack(track);
    this.firstClearPhotoId = undefined;
    if (selected && deployedLevelId && deployedMode) {
      // Casual and Sprint share terrain + 3D world, so re-init only the lightweight Sim/HUD/atmosphere.
      this.modifiers = coopSetup ? {} : { ...selected };
      this.levelId = resolveLevelId(deployedLevelId);
      this.mode = coopSetup ? 'casual' : deployedMode;
      this.coop = coopSetup?.auditorShift || coopSetup?.friendMode || coopSetup?.doubleBooking ? undefined : coopSetup?.coop;
      this.clearAuditorMatch();
      if (coopSetup?.auditorShift) {
        this.auditorShift = { ...coopSetup.auditorShift, round: 1 };
        this.auditorRound1Config = { ...this.auditorShift };
      } else if (coopSetup?.friendMode) {
        this.friendMode = { ...coopSetup.friendMode, round: 1 };
        this.friendRound1Config = { ...this.friendMode };
      } else if (coopSetup?.doubleBooking) {
        this.doubleBooking = { ...coopSetup.doubleBooking };
      }
      if (deployedLoadout) {
        this.loadout = coopSetup
          ? [...deployedLoadout]
          : this.deps.career.sanitizeLoadout(deployedLoadout, this.levelId);
      }
      const isLocalMp = Boolean(this.coop || this.auditorShift || this.friendMode || this.doubleBooking);
      this.recordEligible = isLocalMp ? false : this.freshEligible();
      this.careerEligible = this.recordEligible;
      this.resetClimbState({ syncSkin: true, keepPreparedOpening: true, prepareAudio: false });
    }
    this.deps.audio.prepareLevel(this.sim);
    this.deps.resetClock();
    const film = this.coop || this.auditorShift || this.friendMode || this.doubleBooking ? undefined : this.chapter();
    const ready =
      film &&
      this.preparedOpening &&
      this.preparedOpening.levelId === this.sim.level.id &&
      this.preparedOpening.mode === this.sim.mode &&
      this.preparedOpening.def.id === film.intro
        ? this.preparedOpening.def
        : null;
    this.preparedOpening = null;
    if (film) {
      const willPlay = rt.storyDirector.checkEligibility(film.intro, {
        isCasualCampaign: true,
        isEligible: true,
      }).play;
      if (willPlay && ready) {
        // Mount frame 0 synchronously under the fading loading overlay and lock endingPlaying before running.
        void rt.storyDirector.playDefinition(
          { ...ready, prepare: undefined },
          { kind: 'opening', context: this.buildCinematicContext() },
        );
      } else if (willPlay) {
        this.deps.audio.playEndingCutsceneMusic(null);
        if (film.intro !== '001A') {
          void rt.storyDirector.playById(film.intro, {
            kind: 'opening',
            context: this.buildCinematicContext(),
          });
        } else {
          void rt.storyDirector.playLazy(
            '001A',
            async () =>
              (await import('../cinematics/foothills')).foothills(
                rt.renderer.renderer,
                '001A',
                () => rt.renderer.render(0, rt.input as Input, false, 1),
                prepTrack,
              ),
            { kind: 'opening', context: this.buildCinematicContext() },
          );
        }
      }
    }
  }

  onTitle(): void {
    const rt = this.requireRuntime();
    if (this.climbCallback) rt.title.setRunCallback(this.climbCallback);
    this.deps.editor.closeEditorIfOpen();
    this.deps.editor.clearCustomCourse();
    this.deps.restartWipe.cancel();
    rt.input.paused = rt.pause.paused;
    rt.title.clearTitleQuip();
    rt.title.disposeTitle();
    this.climbStart = undefined;
    this.modifiers = {};
    this.mode = 'casual';
    this.coop = undefined;
    this.clearAuditorMatch();
    rt.pause.clearCoopInput?.();
    this.loadout = undefined;
    this.recordEligible = this.freshEligible();
    this.careerEligible = this.recordEligible;
    this.resetClimbState({ mountRenderer: false });
  }

  /** Clear active climb/presentation state before mounting the Level Editor. */
  prepareForEditor(): void {
    this.clearSessionState();
    this.coop = undefined;
    this.clearAuditorMatch();
    this.runtime?.pause.clearCoopInput?.();
    this.recordEligible = false;
    this.careerEligible = false;
  }

  setPreviewSim(previewSim: Sim): void {
    this.sim = previewSim;
    this.runtime?.renderer.setSim(previewSim);
    this.deps.getDebugTools()?.bindSim(previewSim);
  }

  startEditorPlaytest(opts: { level: LevelDef; startX?: number; verify?: boolean }): void {
    const { renderer, input, pause } = this.requireRuntime();
    const { audio, resetClock, getDebugTools, invincibleParam, infFaithParam } = this.deps;
    this.clearSessionState();
    resetClock();
    this.coop = undefined;
    this.clearAuditorMatch();
    pause.clearCoopInput?.();
    this.recordEligible = false;
    this.careerEligible = false;
    if (opts.verify) {
      this.debugTimeScale = 1;
      this.debugFrozen = false;
    }
    const testSim = new Sim({
      level: opts.level,
      startX: opts.startX,
      seed: opts.level.sprint?.seed ?? 1337,
      modifiers: opts.level.rules?.ironGary ? { ironGary: true } : {},
      mode: 'casual',
      loadout: resolveAllowedLoadout(opts.level.defaultLoadout, opts.level.rules?.allowedPowers),
      requisitionPool:
        opts.level.rules?.allowedPowers && opts.level.rules.allowedPowers.length > 0
          ? [...opts.level.rules.allowedPowers]
          : [...ALL_POWERS],
    });
    if (!opts.verify) {
      if (invincibleParam) testSim.debug.invincible = true;
      if (infFaithParam) testSim.debug.infiniteFaith = true;
    } else {
      testSim.debug.invincible = false;
      testSim.debug.infiniteFaith = false;
      testSim.debug.ignoreLures = false;
    }
    this.sim = testSim;
    renderer.setSim(this.sim);
    getDebugTools()?.bindSim(this.sim);
    this.resetHud(true);
    input.reset(this.sim);
    pause.setEditorActive(false);
    pause.resume(true);
    input.paused = false;
    audio.prepareLevel(this.sim);
    audio.setMode('climb');
  }

  stopEditorPlaytest(previewSim: Sim): void {
    const { renderer, input, pause } = this.requireRuntime();
    this.requisition?.close();
    this.clearTimingFlags();
    this.acc = 0;
    this.sim = previewSim;
    renderer.setSim(this.sim);
    this.deps.getDebugTools()?.bindSim(this.sim);
    pause.setEditorActive(true);
    input.reset();
    input.paused = true;
    this.deps.audio.setMode('editor');
  }

  /** Load the saved PB ghost (if enabled) and HUD split reference for the active climb. */
  syncSprintAssist(): void {
    const rt = this.runtime;
    if (!rt) return;
    const sprint = this.sim.mode === 'sprint';
    rt.renderer.setSprintGhost(
      sprint ? loadSprintGhost(this.sim.level.id) : null,
      this.deps.settings.value.sprintGhost,
    );
    rt.hud.setSprintReference(sprint ? rt.pause.getSprintBest(this.sim.level.id) : null);
  }

  setFrozen(frozen: boolean): void {
    this.debugFrozen = frozen;
    if (frozen) this.acc = 0;
  }

  handleSimEvents(events: SimEvent[]): void {
    const rt = this.requireRuntime();
    const { career, audio, editor, reducedMotion, getDebugTools } = this.deps;
    for (const event of events) {
      if (event.type === 'synergy') this.synergiesThisClimb++;
      else if (event.type === 'clutchSave') this.clutchSavesThisClimb++;
      else if (event.type === 'devotion' && event.tier === 3 && event.streak === SKILL.devotionTier3) {
        this.divineFlowThisClimb++;
      }
    }
    const eligible = this.careerEligible;
    if (eligible) {
      for (const event of events) {
        if (event.type === 'win') this.climbCallback = undefined;
        else if (event.type === 'death') {
          if (event.kind === 'mauled') this.climbCallback = 'bear';
          else if (event.kind === 'scorched' || event.kind === 'toasted') this.climbCallback = 'heat';
          else if (event.kind === 'smitten' || event.kind === 'flattened' || event.kind === 'stamped') {
            this.climbCallback = 'sky';
          } else if (event.kind === 'snowballed') this.climbCallback = 'snow';
          else this.climbCallback = undefined;
        }
      }
      const midUnlocked = career.recordSimEvents(events, this.sim.level.id);
      if (midUnlocked.length) {
        this.climbUnlocked = [...new Set([...this.climbUnlocked, ...midUnlocked])];
        this.showCitationUnlocks(midUnlocked);
      }
      for (const usedPower of castPowersFromEvents(events)) {
        career.markPowerUsed(usedPower);
      }
    }
    if (events.some((event) => event.type === 'sprintReset')) {
      this.triggerRestart({ cue: 'paper' });
      return;
    }
    // Keep the death animation, then give Iron Gary a clean clock, world and review. Reset before replaying
    // events so setSim's fx.clear() doesn't immediately wipe the corpse-poof and resurrection-beam VFX.
    if ((this.modifiers.ironGary || this.sim.modifiers.ironGary) && events.some((event) => event.type === 'respawn')) {
      if (editor.isPlaytesting) {
        editor.restartPlaytest();
        return;
      }
      this.resetClimb();
    }
    rt.renderer.onEvents(events);
    rt.hud.onEvents(events, this.sim.now, this.sim);
    audio.update(this.sim, events);
    audio.onEvents(events, this.sim);
    rt.onSimEvents?.(events);
    if (!reducedMotion()) {
      for (const event of events) {
        if (event.type === 'sunBoop' && (event.style === 'superBoop' || event.style === 'cosmicDunk')) {
          this.summitHitstopMs = Math.max(
            this.summitHitstopMs,
            event.style === 'superBoop' ? SUMMIT.superBoopHitstopMs : SUMMIT.superBoopHitstopMs * 0.65,
          );
        } else if (event.type === 'resortBeat' && this.sim.mode === 'casual') {
          if (event.kind === 'chairSnap') {
            this.beatHitstopMs = Math.max(this.beatHitstopMs, 65);
            this.beatSlowMoMs = this.beatSlowMoTotalMs = 360;
          } else if (event.kind === 'flipLaunch' && (event.intensity ?? 0) >= 1) {
            this.beatSlowMoMs = this.beatSlowMoTotalMs = 320;
          } else if (event.kind === 'avalancheStart') {
            this.beatHitstopMs = Math.max(this.beatHitstopMs, 45);
          } else if (event.kind === 'finishGate') {
            this.beatHitstopMs = Math.max(this.beatHitstopMs, 50);
          }
        }
      }
    }
    const auditorEnd = events.find(
      (event): event is Extract<SimEvent, { type: 'auditorRoundEnd' }> => event.type === 'auditorRoundEnd',
    );
    if (auditorEnd && this.sim.auditor) {
      const result = this.sim.auditorRoundResult();
      if (result) {
        if (result.round === 1) {
          this.auditorRound1Result = result;
          this.auditorRound2Result = null;
          rt.pause.showAuditorIntermission?.(this.sim, result);
        } else {
          this.auditorRound2Result = result;
          if (this.auditorRound1Result) {
            rt.pause.showAuditorVerdict?.(this.sim, this.auditorRound1Result, result);
          }
        }
      }
      if (auditorEnd.reason !== 'goal') {
        this.auditorRoundEndAt = this.sim.now;
      }
    }
    const friendEnd = events.find(
      (event): event is Extract<SimEvent, { type: 'friendRoundEnd' }> => event.type === 'friendRoundEnd',
    );
    if (friendEnd && this.sim.friend) {
      const result = this.sim.friendRoundResult();
      if (result) {
        if (result.round === 1) {
          this.friendRound1Result = result;
          this.friendRound2Result = null;
          rt.pause.showFriendIntermission?.(this.sim, result);
        } else {
          this.friendRound2Result = result;
          if (this.friendRound1Result) {
            rt.pause.showFriendVerdict?.(this.sim, this.friendRound1Result, result);
          }
        }
      }
      if (friendEnd.reason !== 'goal') {
        this.friendRoundEndAt = this.sim.now;
      }
    }
    if (events.some((event) => event.type === 'doubleBookingWin')) {
      rt.pause.recordClimb(false);
      this.summitAt = this.sim.now;
      return;
    }
    if (events.some((event) => event.type === 'win')) {
      if (editor.isPlaytesting) {
        editor.onPlaytestSimEvents(events, this.sim);
        return;
      }
      if (this.sim.auditor || this.sim.friend) {
        this.summitAt = this.sim.now;
        return;
      }
      if (this.sim.doubleBooking) {
        rt.pause.recordClimb(false);
        this.summitAt = this.sim.now;
        return;
      }
      editor.recordCommunityClear(this.sim, Boolean(getDebugTools()?.tainted));
      // Official Sprint medals must be persisted before Sprint prestige Citations read the records.
      rt.pause.recordClimb(this.recordEligible);
      this.submitOfficialSprintIfEligible();
      let winUnlocked: CitationId[] = [];
      let winPayout: ClimbStarPayout | null = null;
      let winPromotions: PromotionEvent[] = [];
      let isFirstCampaignClear = false;
      const preWinGoldStars = career.goldStars;
      if (eligible) {
        const elapsedMs = Math.round(this.sim.wonAt ?? this.sim.runTimeMs ?? this.sim.now);
        const shiftReview =
          this.sim.mode === 'casual'
            ? performanceReview(
                {
                  elapsedMs,
                  deaths: this.sim.deaths,
                  friendlyFireDeaths: this.sim.friendlyFireDeaths,
                  shrines: this.sim.shrines.length,
                },
                this.sim.level.review,
              )
            : null;
        const result = career.recordWin({
          levelId: this.sim.level.id,
          deaths: this.sim.deaths,
          loadout: this.sim.loadout,
          modifiers: this.sim.modifiers,
          bestDevotionStreak: this.sim.bestDevotionStreak,
          sprintRecords: rt.pause.getAllSprintBests(),
          allLevelIds: LEVELS.map((level) => level.id),
          shrinesBuilt: this.sim.shrines.length,
          synergiesCount: this.synergiesThisClimb,
          clutchSavesCount: this.clutchSavesThisClimb,
          mode: this.sim.mode,
          officialSprint: this.sim.officialSprint && this.recordEligible,
          shiftReviewStars: shiftReview?.shiftBonusStars,
          shiftReviewLabel: shiftReview?.verdict,
          divineFlowRecordedMidRun: this.divineFlowThisClimb > 0,
        });
        winUnlocked = result.newlyUnlocked;
        winPayout = result.payout;
        winPromotions = result.promotions;
        isFirstCampaignClear = result.isFirstCampaignClear;
        this.firstClearPhotoId = isFirstCampaignClear ? this.sim.level.id : undefined;
      }
      const newlyAffordable = eligible ? collectAffordableItems(career.value, preWinGoldStars) : [];
      const allClimbUnlocks = [...new Set([...this.climbUnlocked, ...winUnlocked])];
      this.pendingPromotions = winPromotions;
      rt.pause.setLatestUnlocks(allClimbUnlocks, winPayout, winPromotions, {
        isFirstCampaignClear,
        newlyAffordable,
      });
      this.showCitationUnlocks(winUnlocked);
      this.liveTail = false;
      rt.renderer.holdPorch =
        this.eligibleCampaignClimb() &&
        Boolean(this.sim.audacity) &&
        rt.storyDirector.checkEligibility('006B', { isCasualCampaign: true, isEligible: true }).play;
      // Pre-fetch the closing cinematic module during the summit victory lap so the transition is hitch-free.
      const winFilm = this.chapter();
      if (
        winFilm &&
        rt.storyDirector.checkEligibility(winFilm.ending, { isCasualCampaign: true, isEligible: true }).play
      ) {
        void rt.storyDirector.registry.resolve(winFilm.ending).catch(() => {});
      }
      if (this.sim.audacity && !this.sim.coop) {
        void audio.prepareEnding();
        if (
          rt.storyDirector.checkEligibility(ENDING_CINEMATIC_ID, {
            isCasualCampaign: true,
            isEligible: true,
          }).play
        ) {
          void rt.storyDirector.registry.resolve(ENDING_CINEMATIC_ID).catch(() => {});
        }
      }
      this.summitAt = this.sim.now;
    }
  }

  private submitOfficialSprintIfEligible(): void {
    const rt = this.runtime;
    if (!rt) return;
    const sim = this.sim;
    const ed = this.deps.editor;
    const modifiers = sim.modifiers ?? {};
    const isCustom = Boolean(
      ed.customLevelDef ||
      ed.activeCustomDoc ||
      ed.activeCommunityCourse ||
      ed.isPlaytesting ||
      ed.editor,
    );
    const official =
      this.recordEligible &&
      this.freshEligible() &&
      sim.mode === 'sprint' &&
      sim.officialSprint &&
      countActiveModifiers(modifiers, true) === 0 &&
      !sim.tainted &&
      !isCustom;
    if (!official) return;

    const seq = ++this.sprintSubmitSeq;
    const runSim = sim;
    const levelId = sim.level.id;
    const revision = courseRevision(levelId);
    const timeMs = Math.round(sim.wonAt ?? sim.runTimeMs ?? sim.now);
    const replay = sim.exportSprintReplay(revision);
    rt.pause.setSprintLeaderboardState?.({ state: 'pending', levelId });
    const service = getSprintLeaderboardService();
    void service.submitRun({
      levelId,
      courseRevision: revision,
      timeMs,
      loadout: [...sim.loadout],
      replay,
    }).then(
      (result) => {
        if (seq !== this.sprintSubmitSeq || this.sim !== runSim) return;
        rt.pause.setSprintLeaderboardState?.({ state: 'success', levelId, result });
      },
      (err) => {
        if (seq !== this.sprintSubmitSeq || this.sim !== runSim) return;
        rt.pause.setSprintLeaderboardState?.({
          state: 'error',
          levelId,
          error: err instanceof Error ? err.message : 'Could not file leaderboard time.',
        });
      },
    );
  }

  /** Effective accessibility climb-speed scale for the current sim/settings (1 in Sprint/cinematics/editor). */
  climbSpeedScale(): number {
    return effectiveClimbSpeed(this.deps.settings.value, {
      mode: this.sim.mode,
      blocked: Boolean(
        this.deps.editor.isPlaytesting ||
        this.runtime?.storyDirector.isBusy ||
        this.runtime?.storyDirector.isFilmOpen,
      ),
    });
  }

  stepOneTick(): void {
    this.sim.tick();
    this.handleSimEvents(this.sim.drainEvents());
  }

  tickSimulation(dt: number): void {
    if (this.debugFrozen) {
      const events = this.sim.drainEvents();
      if (events.length) this.handleSimEvents(events);
      return;
    }
    let simScale = this.debugTimeScale;
    // Accessibility climb speed scales only the frame dt fed to fixed 60 Hz ticks;
    // Sprint, cinematics and the editor are forced to 1 for fairness (see effectiveClimbSpeed).
    simScale *= this.climbSpeedScale();
    if (this.beatSlowMoMs > 0 && this.beatSlowMoTotalMs > 0) {
      const progress = 1 - this.beatSlowMoMs / this.beatSlowMoTotalMs;
      simScale *= 0.42 + 0.58 * progress;
      this.beatSlowMoMs = Math.max(0, this.beatSlowMoMs - dt * 1000);
    }
    this.acc += dt * 1000 * simScale;
    let ticks = 0;
    const maxTicks = Math.ceil(6 * this.debugTimeScale);
    const wasWon = this.sim.won;
    while (this.acc >= TICK_MS && ticks < maxTicks) {
      this.sim.tick();
      this.acc -= TICK_MS;
      ticks++;
      if (this.sim.won && !wasWon) break; // stop on the winning tick, so the climb time is exact
    }
    if (this.acc >= TICK_MS) this.acc %= TICK_MS; // Keep the fractional tick even after a slow frame.
    this.handleSimEvents(this.sim.drainEvents());
  }

  /** Advance hitstop/simulation and return true when the summit victory lap is ready for review. */
  advanceFrame(dt: number): boolean {
    if (this.summitHitstopMs > 0 || this.beatHitstopMs > 0) {
      this.summitHitstopMs = Math.max(0, this.summitHitstopMs - dt * 1000);
      this.beatHitstopMs = Math.max(0, this.beatHitstopMs - dt * 1000);
    } else {
      this.tickSimulation(dt);
    }
    // Let him have his moment at the sun before the summary covers it.
    // Sim time, so pausing during it waits too.
    if (this.skipSummitSummary) {
      this.skipSummitSummary = false;
      this.summitHitstopMs = 0;
      this.beatHitstopMs = this.beatSlowMoMs = this.beatSlowMoTotalMs = 0;
      return true;
    }
    if (this.auditorRoundEndAt !== null && this.sim.now - this.auditorRoundEndAt >= 900) {
      this.auditorRoundEndAt = null;
      this.summitAt = null;
      this.summitHitstopMs = 0;
      this.beatHitstopMs = this.beatSlowMoMs = this.beatSlowMoTotalMs = 0;
      return true;
    }
    if (this.friendRoundEndAt !== null && this.sim.now - this.friendRoundEndAt >= 900) {
      this.friendRoundEndAt = null;
      this.summitAt = null;
      this.summitHitstopMs = 0;
      this.beatHitstopMs = this.beatSlowMoMs = this.beatSlowMoTotalMs = 0;
      return true;
    }
    if (
      this.summitAt !== null &&
      (this.sim.summitReadyForSummary ||
        (Boolean(this.sim.doubleBooking) && this.sim.now - this.summitAt >= 900) ||
        (Boolean(this.sim.auditor) &&
          this.sim.auditor!.goalX < this.sim.level.summitX &&
          this.sim.now - this.summitAt >= 900) ||
        (Boolean(this.sim.friend) &&
          this.sim.friend!.goalX < this.sim.level.summitX &&
          this.sim.now - this.summitAt >= 900) ||
        // Keep the photo at the star shower. Only the short live fallback continues to the Moon.
        (!this.liveTail &&
          this.sim.audacity?.sun.porchPhase === 'beaming' &&
          this.sim.now - this.sim.audacity.sun.porchPhaseAt >= 1200) ||
        (this.liveTail &&
          this.sim.audacity?.sun.porchPhase === 'moonSpot' &&
          this.sim.now - this.sim.audacity.sun.porchPhaseAt >= 1450))
    ) {
      this.summitAt = null;
      this.summitHitstopMs = 0;
      this.beatHitstopMs = this.beatSlowMoMs = this.beatSlowMoTotalMs = 0;
      return true;
    }
    return false;
  }

  /** Handle post-render discoveries and footsteps during active gameplay frames. */
  handlePostRenderFrame(): void {
    const rt = this.requireRuntime();
    if (this.eligibleCampaignClimb() && this.sim.gary.alive && !this.sim.won) {
      let discovered = false;
      for (const { id } of rt.renderer.visibleDiscoveries()) {
        if (this.deps.career.recordDiscovery(id)) discovered = true;
      }
      if (discovered && !this.sim.inPeril) this.deps.audio.playCutsceneCue('shutter');
    }
    if (rt.renderer.footContact) this.deps.audio.footstep(this.sim, rt.renderer.footContact.x);
  }

  /** Run closing cinematics, promotion ceremony, and/or Results summary after summit completion. */
  finishSummitReview(): void {
    const rt = this.requireRuntime();
    if (
      this.sim.coop ||
      this.coop ||
      this.sim.auditorShift ||
      this.auditorShift ||
      this.sim.friendMode ||
      this.friendMode ||
      this.sim.doubleBooking ||
      this.doubleBooking
    ) {
      rt.hud.setCinemascope(false);
      const winnerSlot = this.sim.doubleBooking?.winner ?? 1;
      rt.pause.captureSummaryPhoto(rt.renderer.canvas, rt.renderer.garyHeadScreen(winnerSlot), undefined);
      this.deps.audio.setMode('summary');
      rt.pause.openSummary();
      return;
    }
    const isAudacityFinale = this.sim.level.id === 'mt-audacity' && !this.deps.editor.isPlaytesting;
    const skipFinale = this.skipped3DFinale;
    this.skipped3DFinale = false;
    const photoId =
      this.firstClearPhotoId === this.sim.level.id &&
      this.deps.career.value.campaignClears.includes(this.firstClearPhotoId)
        ? this.firstClearPhotoId
        : undefined;
    this.firstClearPhotoId = undefined;
    const ceremonyPromotions = this.pendingPromotions;
    this.pendingPromotions = [];
    if (isAudacityFinale) {
      if (!this.liveTail) rt.pause.captureSummaryPhoto(rt.renderer.canvas, rt.renderer.garyHeadScreen(), photoId);
      const fromPorch = rt.renderer.holdPorch;
      rt.renderer.holdPorch = false;
      const finish = () => {
        this.deps.audio.setMode('summary');
        rt.pause.openSummary();
      };
      const fallback = () => {
        if (!this.sim.audacity || this.sim.summitReadyForSummary) return finish();
        this.liveTail = true;
        this.summitAt = this.sim.now;
      };
      if (this.liveTail || skipFinale || !this.eligibleCampaignClimb()) {
        finish();
      } else {
        const context = this.buildCinematicContext();
        void rt.storyDirector.playById('006B', {
          kind: 'closing',
          context,
          onSkip: fallback,
          onError: fallback,
          onDone: () => {
            const showEnding = rt.storyDirector.checkEligibility('006C', {
              isCasualCampaign: true,
              isEligible: true,
            }).play;
            void rt.storyDirector.playById('006C', {
              kind: 'closing',
              context: { ...context, fromPorch },
              onDone: showEnding || fromPorch ? finish : fallback,
              onError: fallback,
            });
          },
        });
      }
    } else if (this.chapter() || buildCeremonyPayload(ceremonyPromotions)) {
      rt.hud.setCinemascope(false);
      rt.pause.captureSummaryPhoto(rt.renderer.canvas, rt.renderer.garyHeadScreen(), photoId);
      this.deps.audio.setMode('summary');
      const finishClimb = (skipIntroAct = false) => {
        if (!buildCeremonyPayload(ceremonyPromotions)) {
          rt.pause.openSummary();
          return;
        }
        this.releaseCeremonyOwner = rt.storyDirector.beginCeremony(() => rt.promotionCeremony.destroy());
        const done = () => {
          this.releaseCeremony();
          this.deps.resetClock();
          rt.pause.openSummary();
        };
        if (!rt.promotionCeremony.play(ceremonyPromotions, done, { skipIntroAct })) done();
      };
      const film = this.chapter();
      if (film) {
        let stamped = false;
        const unsubscribe = rt.storyDirector.subscribeState((state) => {
          if (state) stamped = state.time >= film.handoff;
          else unsubscribe();
        });
        void rt.storyDirector.playById(film.ending, {
          kind: 'closing',
          context: this.buildCinematicContext(),
          onDone: () => {
            unsubscribe();
            finishClimb(stamped);
          },
          onError: () => {
            unsubscribe();
            finishClimb();
          },
        });
      } else {
        finishClimb();
      }
    } else {
      rt.hud.setCinemascope(false);
      rt.pause.showSummary(rt.renderer.canvas, rt.renderer.garyHeadScreen(), photoId);
    }
  }

  private requisitionPoolForCareer(): readonly PowerKind[] {
    // Mt. Audacity is the all-powers finale (unlocked after Case #005); also keep all 6 powers available on direct ?level=mt-audacity playtests.
    if (this.deps.editor.customLevelDef || this.levelId === 'mt-audacity') return [...ALL_POWERS];
    return ALL_POWERS.filter((p) => p === 'gust' || this.deps.career.isPowerUnlocked(p));
  }

  private resetHud(keepTutorialDismissed = false): void {
    const rt = this.runtime;
    if (!rt) return;
    const equipmentHint = pickUnseenEquipmentHint(
      this.sim.loadout,
      (power) => this.deps.career.isPowerUnlocked(power),
      this.deps.career.value.seenPowerHints,
      this.sim.mode,
      this.careerEligible,
    );
    rt.hud.reset(this.sim, keepTutorialDismissed, {
      equipmentHint,
      onEquipmentHintDone: (power) => this.deps.career.markPowerHintSeen(power),
    });
  }

  private syncUiForSim(keepTutorialDismissed: boolean): void {
    const rt = this.runtime;
    if (!rt) return;
    this.resetHud(keepTutorialDismissed);
    rt.input.reset(this.sim);
    this.syncSprintAssist();
  }

  private showCitationUnlocks(ids: readonly CitationId[]): void {
    const rt = this.runtime;
    if (!rt) return;
    for (const id of ids) {
      const citation = CITATIONS.find((entry) => entry.id === id);
      if (!citation) continue;
      rt.hud.showCitationToast(citation, citationTrophyLabel(citation));
    }
  }

  private bindDomListeners(): void {
    const rt = this.requireRuntime();
    // Speedrunners can skip the summit victory lap and open the summary on the next rendered frame (preserving Polaroid capture).
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.repeat) return;
        if (isTypingTarget(event.target)) return;
        if (
          event.code === 'KeyE' &&
          !rt.pause.paused &&
          !rt.pause.onTitleScreen &&
          !rt.pause.isLoading &&
          !this.deps.restartWipe.covering &&
          !this.requisition?.open &&
          this.sim.audacity?.deskInRange
        ) {
          event.preventDefault();
          this.openRequisitionDesk();
          return;
        }
        if (
          this.summitAt !== null &&
          !rt.storyDirector.isFilmOpen &&
          !rt.promotionCeremony.isOpen &&
          !rt.pause.paused &&
          !rt.pause.onTitleScreen &&
          !rt.pause.isLoading &&
          !this.deps.restartWipe.covering &&
          (event.code === 'Space' || event.code === 'Enter')
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.skipAudacityFinale();
        }
      },
      true,
    );

    // A deliberate live skip dismisses the whole finale, including both closing reels.
    this.deps.container.addEventListener('click', (event) => {
      if (
        this.summitAt === null ||
        !this.sim.won ||
        !this.sim.audacity ||
        rt.storyDirector.isFilmOpen ||
        rt.pause.paused ||
        rt.pause.onTitleScreen ||
        rt.pause.isLoading ||
        this.deps.restartWipe.covering
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, .debug-drawer, .tune-panel')) return;
      if (this.sim.now - this.summitAt >= 450) {
        this.skipAudacityFinale();
      }
    });
  }

  private storyHost(): StoryRunnerHost {
    return {
      deps: this.deps,
      requireRuntime: () => this.requireRuntime(),
      getActiveClimbSkin: () => this.activeClimbSkin,
      getCareerEligible: () => this.careerEligible,
      getSim: () => this.sim,
      isRequisitionOpen: () => Boolean(this.requisition?.open),
      getCeremonyOwner: () => this.releaseCeremonyOwner,
      setCeremonyOwner: (owner) => { this.releaseCeremonyOwner = owner; },
    };
  }

  private requireRuntime(): ClimbSessionRuntime {
    if (!this.runtime) {
      throw new Error('ClimbSession runtime has not been attached.');
    }
    return this.runtime;
  }
}
