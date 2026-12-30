import type { GameAudio } from '../audio/game-audio';
import type { StoryDirector } from '../cinematics/director';
import type { CommunityCourseDetail } from '../community/types';
import type { Renderer } from '../render/renderer';
import type { RunCallback } from '../render/title-antics';
import type { AuditorRoundResult } from '../sim/auditor-shift';
import type { FriendRoundResult } from '../sim/friend-mode';
import type { GarySkinId } from '../sim/citations';
import type { CustomLevelDoc } from '../sim/custom-level';
import type { GameMode, LevelDef } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import type { Modifiers, Sim, SimEvent } from '../sim/sim';
import type { CareerStore } from '../ui/career-store';
import type { DebugTools } from '../ui/debug-tools';
import type { Hud } from '../ui/hud';
import type { Input } from '../ui/input';
import type { Pause } from '../ui/pause';
import type { PromotionCeremony } from '../ui/promotion-ceremony';
import type { SprintLeaderboardSummaryState } from '../ui/run-summary';
import type { SettingsStore } from '../ui/settings';
import { loadSprintGhost } from '../ui/sprint-ghost';
import type { MatchSummaryPayload } from './match-summary';

export interface RequisitionLike {
  readonly open: boolean;
  show(deskLabel: string, currentLoadout: readonly PowerKind[], pool: readonly PowerKind[]): void;
  close(): void;
}

export interface EditorStateBridge {
  readonly isPlaytesting: boolean;
  readonly editor: unknown | null;
  readonly customLevelDef: LevelDef | null;
  readonly activeCustomDoc: CustomLevelDoc | null;
  readonly activeCommunityCourse: CommunityCourseDetail | null;
  closeEditorIfOpen(): void;
  clearCustomCourse(): void;
  recordCommunityAttemptIfActive(): void;
  recordCommunityClear(sim: Sim, tainted: boolean): void;
  onPlaytestSimEvents(events: SimEvent[], sim: Sim): void;
  restartPlaytest(): void;
}

export interface TitleStateBridge {
  clearTitleQuip(): void;
  disposeTitle(): void;
  setRunCallback(cb: RunCallback | undefined): void;
  clearRunCallback(): void;
  titleIsActive(): boolean;
}

export interface ClimbSessionRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: Renderer['renderer'];
  readonly footContact: Renderer['footContact'];
  holdPorch: boolean;
  setSim(sim: Sim): void;
  prepareSim(
    sim: Sim,
    onProgress?: (pct: number, stage: number) => void,
    isCancelled?: () => boolean,
  ): Promise<void>;
  render(dt: number, input: Input, title: boolean, alpha: number): void;
  setGarySkin(skinId: GarySkinId, pennant?: number): void;
  setSprintGhost(ghost: ReturnType<typeof loadSprintGhost>, visible: boolean): void;
  onEvents(events: SimEvent[]): void;
  playRestartArrival(): void;
  visibleDiscoveries(): Iterable<{ id: string }>;
  garyHeadScreen(slot?: 1 | 2): { x: number; y: number };
}

export interface ClimbSessionHud {
  reset: Hud['reset'];
  setLoadout(loadout: readonly PowerKind[]): void;
  setCinemascope(active: boolean): void;
  setSprintReference(best: ReturnType<Pause['getSprintBest']>): void;
  showCitationToast: Hud['showCitationToast'];
  onEvents(events: SimEvent[], now: number, sim: Sim): void;
}

export interface ClimbSessionInput {
  paused: boolean;
  reset(sim?: Sim): void;
}

export interface ClimbSessionPause {
  readonly paused: boolean;
  readonly onTitleScreen: boolean;
  readonly isLoading: boolean;
  readonly canRestart: boolean;
  setCutsceneActive(active: boolean): void;
  setEditorActive(active: boolean): void;
  selectLevel(levelId: string): void;
  getLoadout(levelId: string): readonly PowerKind[];
  resume(silent?: boolean): void;
  getSprintBest: Pause['getSprintBest'];
  getAllBests: Pause['getAllBests'];
  getAllSprintBests: Pause['getAllSprintBests'];
  clearCoopInput?(): void;
  recordClimb(eligible: boolean): void;
  showMatchSummary?(sim: Sim, payload: MatchSummaryPayload): void;
  showAuditorIntermission?(sim: Sim, round1: AuditorRoundResult): void;
  showAuditorVerdict?(sim: Sim, round1: AuditorRoundResult, round2: AuditorRoundResult): void;
  showFriendIntermission?(sim: Sim, round1: FriendRoundResult): void;
  showFriendVerdict?(sim: Sim, round1: FriendRoundResult, round2: FriendRoundResult): void;
  setLatestUnlocks: Pause['setLatestUnlocks'];
  captureSummaryPhoto: Pause['captureSummaryPhoto'];
  openSummary(): void;
  showSummary: Pause['showSummary'];
  setSprintLeaderboardState?: (state: SprintLeaderboardSummaryState | null) => void;
}

export interface ClimbSessionStoryDirector {
  readonly isFilmOpen: boolean;
  readonly isBusy: boolean;
  readonly player: StoryDirector['player'];
  readonly registry: StoryDirector['registry'];
  cancelAll(): void;
  beginCeremony(cleanup: () => void): () => void;
  checkEligibility: StoryDirector['checkEligibility'];
  playById: StoryDirector['playById'];
  playDefinition: StoryDirector['playDefinition'];
  playLazy: StoryDirector['playLazy'];
  subscribeState: StoryDirector['subscribeState'];
}

export interface ClimbSessionCeremony {
  readonly isOpen: boolean;
  destroy(): void;
  play: PromotionCeremony['play'];
}

export interface ClimbSessionAudio {
  readonly menu: { play(cue: 'paper' | 'start' | 'stamp'): void };
  prepareLevel(sim: Sim): void;
  prepareTrack: GameAudio['prepareTrack'];
  prepareEnding: GameAudio['prepareEnding'];
  playEndingCutsceneMusic: GameAudio['playEndingCutsceneMusic'];
  setMode: GameAudio['setMode'];
  update(sim: Sim, events: SimEvent[]): void;
  onEvents(events: SimEvent[], sim: Sim): void;
  playCutsceneCue: GameAudio['playCutsceneCue'];
  footstep(sim: Sim, x: number): void;
}

export interface ClimbSessionRestartWipe {
  readonly covering: boolean;
  cancel(): void;
  run(onCovered: () => void): void;
}

export interface ClimbSessionDeps {
  container: HTMLElement;
  career: CareerStore;
  audio: ClimbSessionAudio;
  settings: Pick<SettingsStore, 'value'>;
  restartWipe: ClimbSessionRestartWipe;
  reducedMotion: () => boolean;
  editor: EditorStateBridge;
  resetClock: () => void;
  getDebugTools: () => DebugTools | undefined;
  canRecordClean: boolean;
  initialLevelId: string;
  startX?: number;
  requestedSeed?: number;
  invincibleParam: boolean;
  infFaithParam: boolean;
  initialMode: GameMode;
  initialModifiers: Modifiers;
  initialLoadout?: readonly PowerKind[];
  skipTitle: boolean;
  editorRequested: boolean;
}

export interface ClimbSessionRuntime {
  renderer: ClimbSessionRenderer;
  hud: ClimbSessionHud;
  input: ClimbSessionInput;
  pause: ClimbSessionPause;
  storyDirector: ClimbSessionStoryDirector;
  promotionCeremony: ClimbSessionCeremony;
  title: TitleStateBridge;
  /** Optional custom requisition modal (primarily for headless tests); defaults to `new RequisitionModal(...)`. */
  requisition?: RequisitionLike;
  /** Bind window/container hotkeys for requisition desk and Audacity finale skip. Default: true. */
  bindListeners?: boolean;
  /** Optional post-tick SimEvent listener (e.g., gamepad/mobile haptics). */
  onSimEvents?: (events: readonly SimEvent[]) => void;
}

export interface ResetClimbStateOptions {
  /** Re-roll shuffle / sync equipped skin to renderer before creating the new Sim. Default: false. */
  syncSkin?: boolean;
  /** Preserve HUD tutorial dismissal state. Default: false. */
  keepTutorialDismissed?: boolean;
  /** Preserve a pre-loaded opening cinematic (true during onDeploy when re-initializing Sim). Default: false. */
  keepPreparedOpening?: boolean;
  /** Mount the new Sim into Renderer immediately (false during onPrepareLevel and onTitle). Default: true. */
  mountRenderer?: boolean;
  /** Prepare level audio immediately (false during onDeploy which calls prepareLevel after the branch). Default: true. */
  prepareAudio?: boolean;
  /** Reset HUD, Input, and sprint assist now (false during onPrepareLevel until prepareSim resolves). Default: true. */
  syncUi?: boolean;
}
