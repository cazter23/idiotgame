import './pause.css';
import './pause/title.css';
import './pause/pause-menu.css';
import './pause/summary.css';
import './pause/responsive.css';
import './field-kit.css';
import './summary-folder.css';
import './levels.css';
import './sprint-guide.css';
import type { AudioMode } from '../audio/game-audio';
import { LEVELS, getLevel, nextLevel, resolveLevelId, type GameMode } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import type { CoopInputConfig, CoopLaunchSetup } from './coop-input';
import { CoopLobby, type CoopLobbyStartRequest } from './coop-lobby';
import { art, titleLogo } from './art';
import type { AuditorRoundResult } from '../sim/auditor-shift';
import type { FriendRoundResult } from '../sim/friend-mode';
import type { Modifiers, Sim } from '../sim/sim';
import type {
  CitationId,
  ClimbStarPayout,
  PromotionEvent,
} from '../sim/citations';
import { CAMPAIGN_ORDER, caseNumberForLevel, getUnlockedLevelIds } from '../sim/progression';
import { isStoryCaseId } from '../sim/story-state';
import { CITATIONS, GARY_SKINS, CHRONO_SKINS, SHRINE_MONUMENTS } from '../sim/citations';
import { collectAffordableItems, getRewardCounts, type LockerFocusTarget } from './campaign-cta';
import { CareerStore } from './career-store';
import { ChallengesView } from './challenges-view';
import { LevelsView } from './levels-view';
import type { CommunityCourseDetail } from '../community/types';
import { buildCourseShareUrl } from '../community/types';
import { resolveShareBaseUrl } from '../community/host-bridge';
import type { WardrobeView } from './wardrobe-view';
import {
  LAST_LEVEL_STORAGE_KEY,
  LAST_MODE_STORAGE_KEY,
  LAST_SPRINT_OFFICIAL_STORAGE_KEY,
  defaultSelectedLevel,
  defaultSelectedMode,
  defaultSprintOfficial,
  parseSavedMode,
  parseSavedSprintOfficial,
} from './level-select';
import { trapTabKey, isTypingTarget } from './menu-nav';
import { RunSummary, type RunCompletionMeta, type SprintLeaderboardSummaryState } from './run-summary';
import { closeSprintGuideIfOpen, isSprintGuideOpen, openSprintGuide } from './sprint-guide';
import type { SprintRecord } from './run-records';
import { formatKeyLabel, type GameSettings, type SettingsStore } from './settings';
import { SettingsPanel } from './settings-panel';
import { backpack, rankBadge } from './title-art';
import {
  buildChrome,
  buildPauseView,
  buildTitleView,
  buildSummaryView,
  buildSettingsView,
  renderPauseMenu,
  el,
  muteIcon,
  HALO_ICON,
  type MenuView,
  type PauseHooks,
  type PauseState,
} from './pause/pause-dom';
import { PauseLazy } from './pause/pause-lazy';
import {
  isInsideArchives,
  isTextEntryTarget,
  onNavKey,
  type PauseNavContext,
} from './pause/pause-nav';

export type { PauseState };

const touch = () => matchMedia('(pointer: coarse)').matches;

const HEADINGS: Record<MenuView, string> = {
  menu: 'Paused',
  title: 'Keep Gary Alive',
  levels: 'Pick a Mountain',
  settings: 'Settings',
  challenges: 'Challenges',
  summary: 'Gary survived!',
  wardrobe: 'LOCKER',
  community: 'Community Board',
  leaderboard: 'Sunset Sprint Leaderboards',
  coop: 'Local MP',
};

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors when storage is unavailable.
  }
}

function readSavedLevel(): string | null {
  return readStored(LAST_LEVEL_STORAGE_KEY);
}

function saveLastLevel(levelId: string) {
  writeStored(LAST_LEVEL_STORAGE_KEY, levelId);
}

/** Pause controls and the shared panel router for the game's menu views. */
export class Pause {
  private starting = false;
  private selected: Modifiers = {};
  private state: PauseState = 'running';
  private readonly button: HTMLButtonElement;
  private readonly pill: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly restartBtn: HTMLButtonElement;
  private readonly switchOfficialBtn: HTMLButtonElement;
  private readonly sprintGuideBtn: HTMLButtonElement;
  private readonly pauseMeta: HTMLElement;
  private readonly trailReadout: HTMLElement;
  private readonly trailTrack: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly pauseHelp: HTMLElement;
  private readonly isTouch: boolean;
  private readonly summary: RunSummary;
  private fitSummaryLayout: () => void = () => {};
  private readonly nextLevelBtn: HTMLButtonElement;
  private readonly replayEndingBtn: HTMLButtonElement;
  private readonly againBtn: HTMLButtonElement;
  private readonly summaryTitleBtn: HTMLButtonElement;
  private readonly summaryCoopBtn: HTMLButtonElement;
  private readonly auditorNextRoundBtn: HTMLButtonElement;
  private summaryHeadingOverride: string | null = null;
  private summaryIsIntermission = false;
  private readonly summaryCommunityBar: HTMLElement;
  private readonly coopLobby: CoopLobby;
  private coopInput: CoopInputConfig | null = null;
  private returnFromCoop: 'title' | 'summary' = 'title';
  private latestCompletion: RunCompletionMeta = {};
  private activeCommunityCourse: CommunityCourseDetail | null = null;
  private readonly levels: LevelsView;
  private readonly challengesView: ChallengesView;
  private readonly settingsPanel: SettingsPanel;
  private readonly views: Record<MenuView, HTMLElement>;
  private readonly firstButton: Record<MenuView, HTMLButtonElement>;
  private returnFromSettings: 'menu' | 'title' = 'title';
  private returnFromLevels: 'menu' | 'title' = 'title';
  private returnFromWardrobe: 'title' | 'summary' = 'title';
  private wardrobeOnTitle = false;
  private readonly titleArrivalNote: HTMLElement;
  private souvenirButtons: HTMLButtonElement[] = [];
  private lockerTarget?: LockerFocusTarget;
  private careerTarget?: LockerFocusTarget;
  private readonly titleWardrobeBtn: HTMLButtonElement;
  private readonly titleRankBadge: HTMLElement;
  private lockerEntry: 'gary' | 'citations' = 'gary';
  private wardrobeFocus: LockerFocusTarget | undefined;
  private pendingArrivalIds: string[] = [];
  private readonly lazy: PauseLazy;
  private returnFromCommunity: 'title' | 'summary' = 'title';
  private returnFromLeaderboard: 'title' | 'summary' | 'levels' = 'title';
  private titleIntroDone = false;
  private titleVisible = false;
  private editorActive = false;
  private cutsceneActive = false;

  constructor(
    private container: HTMLElement,
    private getSim: () => Sim,
    private settings: SettingsStore,
    private hooks: PauseHooks,
    showTitle: boolean,
    explicitLevelId?: string | null,
    private readonly career: CareerStore = new CareerStore(),
    explicitMode?: GameMode | null,
    explicitSprintOfficial?: boolean | null,
  ) {
    const isTouch = touch();
    this.isTouch = isTouch;
    container.style.setProperty('--wing', `url("${art}wing.svg")`);
    container.style.setProperty('--beanie', `url("${art}beanie.svg")`);

    const chrome = buildChrome(container, isTouch, {
      onPause: () => this.set('menu'),
      onResume: () => this.resume(),
      onToggleMute: () => this.settings.toggleMute(),
    });
    this.button = chrome.button;
    this.pill = chrome.pill;
    this.menu = chrome.menu;
    this.panel = chrome.panel;
    this.heading = chrome.heading;
    this.muteBtn = chrome.muteBtn;

    const pause = buildPauseView(this.panel, isTouch, this.hooks, {
      resume: () => this.resume(),
      restart: () => this.hooks.onRestart(),
      switchOfficial: () => this.switchToOfficial(),
      openSprintGuide: () => {
        openSprintGuide({
          levelId: this.getSim().level.id,
          onCue: (cue) => this.hooks.onCue(cue),
          returnFocus: this.sprintGuideBtn,
        });
      },
      openLevels: () => this.openLevels('menu'),
      openSettings: () => this.openSettings(),
      toTitle: () => this.toTitle(),
    });
    this.restartBtn = pause.restart;
    this.switchOfficialBtn = pause.switchOfficial;
    this.sprintGuideBtn = pause.sprintGuide;
    this.pauseMeta = pause.meta;
    this.trailReadout = pause.trailReadout;
    this.trailTrack = pause.trailTrack;
    this.stats = pause.stats;
    this.pauseHelp = pause.pauseHelp;

    const title = buildTitleView(this.panel, this.hooks, {
      openStartFlow: () => this.openStartFlow(),
      openCoop: () => this.openCoop('title'),
      openCommunity: () => this.openCommunity('title'),
      openLocker: () => this.openWardrobe('title', 'gary', this.lockerTarget),
      openLeaderboard: () => this.openLeaderboard('title', this.levels.getSelectedLevelId()),
      openSettings: () => this.openSettings(),
      openCareer: () => this.openWardrobe('title', 'citations', this.careerTarget),
      loadCommunityModule: () => this.lazy.loadCommunityModule(),
      loadWardrobeModule: () => this.lazy.loadWardrobeModule(),
      loadLeaderboardModule: () => this.lazy.loadLeaderboardModule(),
    });
    this.titleArrivalNote = title.arrivalNote;
    this.titleWardrobeBtn = title.wardrobe;
    this.titleRankBadge = title.rankBadge;
    this.souvenirButtons = title.souvenirButtons;

    const summary = buildSummaryView(this.panel, this.career, this.hooks, {
      openWardrobe: (focus) => this.openWardrobe('summary', 'gary', focus),
      openCareer: (focus) => this.openWardrobe('summary', 'citations', focus),
      takeAssignment: (targetLevelId) => this.takeAssignment(targetLevelId),
      openLeaderboard: (levelId) => this.openLeaderboard('summary', levelId),
      restart: () => this.hooks.onRestart(),
      title: () => this.toTitle(),
      openCoop: () => this.openCoop('summary'),
      startAuditorRound2: () => this.hooks.onStartAuditorRound2?.(),
    }, () => this.getSim());
    this.summary = summary.summary;
    this.fitSummaryLayout = summary.fitSummary;
    this.nextLevelBtn = summary.nextLevelBtn;
    this.replayEndingBtn = summary.replayEndingBtn;
    this.againBtn = summary.againBtn;
    this.summaryTitleBtn = summary.titleBtn;
    this.summaryCoopBtn = summary.coopLobbyBtn;
    this.auditorNextRoundBtn = summary.auditorNextRoundBtn;
    this.summaryCommunityBar = summary.communityBar;

    this.levels = new LevelsView(this.panel, {
      isTouch,
      tuning: this.hooks.tuning,
      getSettings: () => this.settings.value,
      getModifiers: () => this.selected,
      setModifiers: (next) => {
        this.selected = next;
      },
      getBest: (id) => this.summary.getBest(id),
      getSprintBest: (id) => this.summary.getSprintBest(id),
      getCareerRank: () => this.career.getRank(this.getAllSprintBests()),
      isLevelUnlocked: (id) => this.career.isLevelUnlocked(id),
      isPowerUnlocked: (power) => this.career.isPowerUnlocked(power),
      isSprintUnlocked: (id) => this.career.isSprintUnlocked(id),
      isLevelNew: (id) => this.career.isLevelNew(id),
      isPowerNew: (power) => this.career.isPowerNew(power),
      sanitizeLoadout: (loadout, id) => this.career.sanitizeLoadout(loadout, id),
      onCue: (cue) => this.hooks.onCue(cue),
      onOpenChallenges: () => this.set('challenges'),
      onOpenLeaderboard: (levelId) => this.openLeaderboard('levels', levelId),
      onBack: () => this.set(this.returnFromLevels),
      onStart: () => this.start(),
      onStateChange: () => this.syncLevelPicker(),
    });

    this.challengesView = new ChallengesView(this.panel, {
      getModifiers: () => this.selected,
      setModifiers: (next) => {
        this.selected = next;
      },
      getMode: () => this.levels.getMode(),
      getSprintOfficial: () => this.levels.getSprintOfficial(),
      onCue: (cue) => this.hooks.onCue(cue),
      onChange: () => this.syncChallengeCopy(),
      onBack: () => this.set('levels'),
      onStart: () => this.start(),
    });

    const settingsView = buildSettingsView(this.panel, isTouch, this.settings, this.hooks, {
      back: () => this.set(this.returnFromSettings),
      clearBests: () => {
        this.summary.clearBests();
        this.career.syncSprintRecords({});
        this.syncCareerButtons();
        this.syncLevelPicker();
      },
      resetCareer: () => {
        this.career.reset();
        this.hooks.onCue('stamp');
      },
    });
    this.settingsPanel = settingsView.panel;

    this.coopLobby = new CoopLobby(this.panel, {
      isLevelUnlocked: (id) => id === 'tutorial' || this.career.isLevelUnlocked(id),
      getLoadout: (id) => this.getLoadout(id),
      onStart: (req) => this.startCoop(req),
      onBack: () => this.set(this.returnFromCoop),
      onCue: (cue) => this.hooks.onCue(cue),
    });

    this.lazy = new PauseLazy({
      container: this.container,
      menu: this.menu,
      career: this.career,
      settings: this.settings,
      hooks: this.hooks,
      levels: this.levels,
      getSummary: () => this.summary,
      getState: () => this.state,
      setState: (state) => this.set(state),
      getStarting: () => this.starting,
      setStarting: (starting) => { this.starting = starting; },
      getSelected: () => this.selected,
      setSelected: (selected) => { this.selected = selected; },
      getLoadout: (levelId) => this.getLoadout(levelId),
      isReducedMotion: () => this.isReducedMotion(),
      saveLastLevel,
      setFirstButton: (view, button) => { this.firstButton[view] = button; },
      onWardrobeBack: () => this.set(this.returnFromWardrobe),
      onCommunityBack: () => this.set(this.returnFromCommunity),
      onLeaderboardBack: () => this.set(this.returnFromLeaderboard),
      getLockerEntry: () => this.lockerEntry,
      getWardrobeFocus: () => this.wardrobeFocus,
      isWardrobeOnTitle: () => this.wardrobeOnTitle,
      startOfficialSprintFromLeaderboard: (levelId) => this.startOfficialSprintFromLeaderboard(levelId),
      setReturnFromLevels: (from) => { this.returnFromLevels = from; },
    }, this.panel);

    this.views = {
      menu: pause.view,
      title: title.view,
      levels: this.levels.root,
      challenges: this.challengesView.root,
      settings: settingsView.view,
      summary: summary.view,
      wardrobe: this.lazy.wardrobeHost,
      community: this.lazy.communityHost,
      leaderboard: this.lazy.leaderboardHost,
      coop: this.coopLobby.root,
    };
    this.firstButton = {
      menu: pause.resume,
      title: title.start,
      levels: this.levels.primaryButton,
      challenges: this.challengesView.backButton,
      settings: this.settingsPanel.backButton,
      summary: this.againBtn,
      wardrobe: this.lazy.wardrobePlaceholderBack,
      community: this.lazy.communityPlaceholderBack,
      leaderboard: this.lazy.leaderboardPlaceholderBack,
      coop: this.coopLobby.startButton,
    };

    const savedMode = parseSavedMode(readStored(LAST_MODE_STORAGE_KEY));
    const savedSprintOfficial = parseSavedSprintOfficial(readStored(LAST_SPRINT_OFFICIAL_STORAGE_KEY));
    this.career.syncSprintRecords(this.summary.getAllSprintBests());
    const unlockedLevelIds = getUnlockedLevelIds(this.career.value);
    const restoredLevelId = defaultSelectedLevel(
      this.summary.getAllBests(),
      readSavedLevel(),
      explicitLevelId,
      unlockedLevelIds,
    );
    const restoredMode = defaultSelectedMode(
      savedMode,
      explicitMode,
      this.career.isSprintUnlocked(restoredLevelId),
    );
    const restoredOfficial = defaultSprintOfficial(savedSprintOfficial, explicitSprintOfficial);
    this.levels.setSelectionState({
      levelId: restoredLevelId,
      mode: restoredMode,
      sprintOfficial: restoredOfficial,
    });
    if (restoredMode === 'sprint' && restoredOfficial) this.selected = { ironGary: true };
    this.syncLevelPicker();

    this.settings.subscribe((s) => {
      this.syncShortcutCopy(s, isTouch);
      this.levels.syncLoadoutUi();
      if (this.state === 'menu') this.renderPauseMenu(this.getSim());
    });
    let careerSubscribed = false;
    this.career.subscribe((state) => {
      this.syncCareerButtons();
      this.summary.syncEquippedSkin(state.equippedSkin);
      this.summary.syncEquippedShrine(state.equippedShrine);
      this.summary.syncEquippedChrono(state.equippedChronoSkin);
      if (careerSubscribed) {
        this.levels.clampSelectionToProgression();
        this.syncLevelPicker();
      }
    });
    careerSubscribed = true;
    this.bindListeners(isTouch);
    // Only a title-first startup earns the full staggered entrance; later visits get a quick fade.
    this.titleIntroDone = !showTitle;
    if (showTitle) this.set('title');
    else this.render();
    if (showTitle && typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => {
        void this.lazy.loadWardrobeModule().catch(() => {});
        void this.lazy.loadLevelLoadingModule().catch(() => {});
      });
    }
  }

  /** Resolves once the lazy-loaded Supply Locker chunk has finished mounting. */
  whenWardrobeReady(): Promise<WardrobeView> {
    return this.lazy.ensureWardrobe();
  }

  openCommunity(from: 'title' | 'summary' = 'title') {
    this.returnFromCommunity = from;
    this.set('community');
  }

  openLeaderboard(from: 'title' | 'summary' | 'levels' = 'title', levelId?: string) {
    this.returnFromLeaderboard = from;
    this.lazy.setLeaderboardLevelId(resolveLevelId(levelId ?? this.levels.getSelectedLevelId()));
    this.set('leaderboard');
  }

  /** Open the dedicated Heaven HR 2P Assignment Lobby. */
  openCoop(from: 'title' | 'summary' = 'title') {
    this.returnFromCoop = from;
    this.set('coop');
  }

  /** Let P2's controller join the lobby by pressing any button. Returns true when consumed. */
  notifyGamepadButton(padIndex: number): boolean {
    if (this.state !== 'coop') return false;
    return this.coopLobby.notifyGamepadButton(padIndex);
  }

  /** Refresh live controller connection cards while the lobby is open. */
  tickCoopLobby() {
    if (this.state === 'coop') this.coopLobby.tick();
  }

  /** Store the active Local MP input pairing so the Pause menu displays live 2P controls. */
  setCoopInput(config: CoopInputConfig | null) {
    this.coopInput = config ? { ...config, swapDevices: Boolean(config.swapDevices) } : null;
    if (this.state === 'menu') this.renderPauseMenu(this.getSim());
  }

  /** Clear any active Local MP input routing on Pause, Input, Gamepad, and HUD. */
  clearCoopInput() {
    this.coopInput = null;
    this.hooks.onCoopInput?.(null);
    if (this.state === 'menu') this.renderPauseMenu(this.getSim());
  }

  private startCoop(req: CoopLobbyStartRequest) {
    if (this.starting) return;
    if (!this.career.isLevelUnlocked(req.levelId) && req.levelId !== 'tutorial') return;
    const setup: CoopLaunchSetup =
      req.mode === 'auditor'
        ? { auditorShift: req.auditorShift, input: req.input }
        : req.mode === 'friend'
          ? { friendMode: req.friendMode, input: req.input }
          : req.mode === 'doubleBooking'
            ? { doubleBooking: req.doubleBooking, input: req.input }
            : { coop: req.coop, input: req.input };
    const loadout = req.loadout ?? this.getLoadout(req.levelId);
    void this.lazy.openLoading(req.levelId, {}, setup, loadout).catch((err) => {
      console.error('Failed to open Local MP mountain loading screen:', err);
    });
  }

  private startOfficialSprintFromLeaderboard(levelId: string) {
    const resolved = resolveLevelId(levelId);
    if (!this.career.isLevelUnlocked(resolved)) return;
    if (!this.career.isSprintUnlocked(resolved)) return;
    this.levels.setSelectionState({
      levelId: resolved,
      mode: 'sprint',
      sprintOfficial: true,
      clearSwap: true,
    });
    this.selected = { ironGary: true };
    saveLastLevel(resolved);
    writeStored(LAST_MODE_STORAGE_KEY, 'sprint');
    writeStored(LAST_SPRINT_OFFICIAL_STORAGE_KEY, 'true');
    this.syncLevelPicker();
    void this.lazy.openLoading(resolved, { ...this.selected }).catch((err) => {
      console.error('Failed to open official sprint loading screen:', err);
    });
  }

  setSprintLeaderboardState(state: SprintLeaderboardSummaryState | null) {
    this.summary.setSprintLeaderboardState(state);
  }

  setActiveCommunityCourse(course: CommunityCourseDetail | null) {
    this.activeCommunityCourse = course;
    this.renderSummaryCommunityBar();
  }

  private renderSummaryCommunityBar() {
    const course = this.activeCommunityCourse;
    this.summaryCommunityBar.replaceChildren();
    this.summaryCommunityBar.hidden = !course;
    if (!course) return;

    const info = el('span', 'summary-comm-info', this.summaryCommunityBar);
    info.textContent = `#${course.shortCode} · ${course.title} by ${course.author}`;

    const btns = el('div', 'summary-comm-btns', this.summaryCommunityBar);
    const likeBtn = el('button', `comm-btn comm-btn-like${course.likedByMe ? ' is-liked' : ''}`, btns);
    likeBtn.type = 'button';
    likeBtn.textContent = `${course.likedByMe ? '♥' : '♡'} ${course.likes}`;
    likeBtn.addEventListener('click', () => {
      likeBtn.disabled = true;
      void import('../community/api')
        .then(({ getCommunityService }) => getCommunityService().toggleLike(course.id))
        .then((res) => {
          course.likedByMe = res.liked;
          course.likes = res.likes;
          likeBtn.classList.toggle('is-liked', res.liked);
          likeBtn.textContent = `${res.liked ? '♥' : '♡'} ${res.likes}`;
          this.hooks.onCue('paper');
        })
        .finally(() => { likeBtn.disabled = false; });
    });

    const copyBtn = el('button', 'comm-btn comm-btn-secondary', btns);
    copyBtn.type = 'button';
    copyBtn.textContent = 'Copy Link';
    copyBtn.addEventListener('click', () => {
      const url = buildCourseShareUrl(course.shortCode, resolveShareBaseUrl());
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        void navigator.clipboard.writeText(url).then(() => {
          copyBtn.textContent = 'Copied!';
          window.setTimeout(() => { copyBtn.textContent = 'Copy Link'; }, 1500);
        });
      }
    });

    if (course.allowRemix && this.hooks.onRemixCommunityCourse) {
      const remixBtn = el('button', 'comm-btn comm-btn-secondary', btns);
      remixBtn.type = 'button';
      remixBtn.textContent = 'Remix';
      remixBtn.addEventListener('click', () => this.hooks.onRemixCommunityCourse?.(course));
    }
  }

  get onTitleScreen() {
    return this.state === 'title' ||
      ((this.state === 'levels' || this.state === 'challenges') &&
        this.returnFromLevels === 'title') ||
      (this.state === 'settings' && this.returnFromSettings === 'title') ||
      (this.state === 'wardrobe' && this.returnFromWardrobe === 'title') ||
      (this.state === 'community' && this.returnFromCommunity === 'title') ||
      (this.state === 'leaderboard' && this.returnFromLeaderboard === 'title') ||
      (this.state === 'coop' && this.returnFromCoop === 'title');
  }

  get isLoading() {
    return this.state === 'loading';
  }

  get paused() {
    return this.state !== 'running';
  }

  get audioMode(): AudioMode {
    if (this.editorActive) return 'editor';
    if (this.state === 'summary') return 'summary';
    if (this.onTitleScreen || this.state === 'wardrobe' || this.state === 'community' || this.state === 'leaderboard' || this.state === 'coop' || this.state === 'loading') return 'menu';
    if (this.state === 'running' || (this.starting && this.state === 'paused')) return 'climb';
    return 'paused';
  }

  get canRestart() {
    return !this.editorActive &&
      !this.cutsceneActive &&
      !this.starting &&
      !(this.state === 'summary' && this.summaryIsIntermission) &&
      this.state !== 'title' &&
      this.state !== 'levels' &&
      this.state !== 'loading' &&
      this.state !== 'settings' &&
      this.state !== 'challenges' &&
      this.state !== 'wardrobe' &&
      this.state !== 'community' &&
      this.state !== 'leaderboard' &&
      this.state !== 'coop';
  }

  /** Suspend pause hotkeys and chrome while the full-screen Ending Cutscene is playing. */
  setCutsceneActive(active: boolean) {
    this.cutsceneActive = active;
    this.button.hidden = active || this.editorActive;
    if (!active && this.state === 'summary') {
      const target = this.firstButton.summary ?? (!this.replayEndingBtn.hidden ? this.replayEndingBtn : this.againBtn);
      target.focus({ preventScroll: true });
    }
  }

  /** Toggle Field Architect edit mode: hides pause chrome and suspends menu hotkeys while editing. */
  setEditorActive(active: boolean) {
    if (active) {
      this.editorActive = true;
      this.set('running', true);
      this.button.hidden = true;
    } else {
      this.editorActive = false;
      this.button.hidden = false;
    }
  }

  /** Cleanly exit back to the Title screen (used when closing the Field Architect). */
  returnToTitle() {
    this.editorActive = false;
    this.button.hidden = false;
    this.toTitle();
  }

  private isReducedMotion() {
    return this.settings.value.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private takeAssignment(levelId: string) {
    const resolved = resolveLevelId(levelId);
    if (!this.career.isLevelUnlocked(resolved)) return;
    this.levels.setSelectionState({ levelId: resolved, clearSwap: true });
    saveLastLevel(resolved);
    this.syncLevelPicker();
    void this.lazy.openLoading(resolved, { ...this.selected }).catch((err) => {
      console.error('Failed to open mountain loading screen:', err);
    });
  }

  private start() {
    if (this.starting) return;
    const selectedLevelId = this.levels.getSelectedLevelId();
    if (!this.career.isLevelUnlocked(selectedLevelId)) return;
    if (this.levels.getMode() === 'sprint' && !this.career.isSprintUnlocked(selectedLevelId)) return;
    void this.lazy.openLoading(selectedLevelId, { ...this.selected }).catch((err) => {
      console.error('Failed to open mountain loading screen:', err);
    });
  }

  resume(silent = false) {
    this.set('running', silent);
  }

  /** Silently pauses an active climb when Focus Mode puts the game to sleep. */
  pauseForFocus(): boolean {
    if (this.editorActive || this.cutsceneActive || this.state !== 'running') return false;
    this.set('menu', true);
    return true;
  }

  private syncSummaryActions(sim: Sim, promotions: readonly PromotionEvent[]) {
    const next = nextLevel(sim.level.id);
    const nextUnlocked = Boolean(next && this.career.isLevelUnlocked(next.id));
    const justUnlockedNext = Boolean(next && promotions.some((promo) => promo.unlockedLevelId === next.id));
    const canReplayEnding = sim.level.id === 'mt-audacity' && Boolean(this.hooks.onReplayEnding);
    const isCasualCampaign = sim.mode === 'casual' && !this.activeCommunityCourse && isStoryCaseId(sim.level.id);
    const isCoop = Boolean(sim.coop || sim.auditorShift || sim.friendMode || sim.doubleBooking);
    const isDoubleBooking = Boolean(sim.doubleBooking);
    const isFirstCampaignClear = !isCoop && isCasualCampaign && Boolean(this.latestCompletion.isFirstCampaignClear);

    this.auditorNextRoundBtn.hidden = true;
    this.auditorNextRoundBtn.classList.remove('primary');
    this.againBtn.hidden = false;
    this.summaryTitleBtn.textContent = 'Main menu';
    this.summaryCoopBtn.hidden = !isCoop;
    this.summaryCoopBtn.textContent = isDoubleBooking ? 'Change Mode / Mountain' : '2P Lobby';
    this.nextLevelBtn.hidden = isCoop || !nextUnlocked;
    if (next && nextUnlocked) {
      this.nextLevelBtn.textContent = `${justUnlockedNext ? 'Next Case' : 'Next'}: ${next.name}`;
    }
    this.replayEndingBtn.hidden = isCoop || !canReplayEnding;
    this.againBtn.textContent = isDoubleBooking ? 'Race Again' : sim.mode === 'sprint' ? 'Sprint again' : 'Climb again';
    this.summaryTitleBtn.classList.toggle('primary', !isDoubleBooking);
    this.summaryTitleBtn.classList.toggle('is-homecoming', isFirstCampaignClear);
    this.nextLevelBtn.classList.remove('primary');
    this.againBtn.classList.toggle('primary', isDoubleBooking);
    this.firstButton.summary = isDoubleBooking ? this.againBtn : this.summaryTitleBtn;
  }

  /** Show the Round 1 -> Round 2 "SHIFT CHANGE" intermission overlay for The Auditor's Shift. */
  showAuditorIntermission(sim: Sim, round1: AuditorRoundResult) {
    this.summaryHeadingOverride = 'Shift Change';
    this.summaryIsIntermission = true;
    this.latestCompletion = { isFirstCampaignClear: false, newlyAffordable: [] };
    this.summary.showAuditorIntermission(sim, round1, this.coopInput);
    this.auditorNextRoundBtn.hidden = false;
    this.auditorNextRoundBtn.classList.add('primary');
    this.againBtn.hidden = true;
    this.againBtn.classList.remove('primary');
    this.nextLevelBtn.hidden = true;
    this.replayEndingBtn.hidden = true;
    this.summaryCoopBtn.hidden = false;
    this.summaryCoopBtn.textContent = '2P Lobby';
    this.summaryTitleBtn.textContent = 'Main menu';
    this.summaryTitleBtn.classList.remove('primary', 'is-homecoming');
    this.firstButton.summary = this.auditorNextRoundBtn;
  }

  /** Show the final 2-column Heaven HR Audit Verdict after Round 2 of The Auditor's Shift. */
  showAuditorVerdict(sim: Sim, round1: AuditorRoundResult, round2: AuditorRoundResult) {
    this.summaryHeadingOverride = 'Audit Verdict';
    this.summaryIsIntermission = false;
    this.latestCompletion = { isFirstCampaignClear: false, newlyAffordable: [] };
    this.summary.showAuditorVerdict(sim, round1, round2);
    this.auditorNextRoundBtn.hidden = true;
    this.auditorNextRoundBtn.classList.remove('primary');
    this.againBtn.hidden = false;
    this.againBtn.textContent = 'Rematch';
    this.againBtn.classList.add('primary');
    this.nextLevelBtn.hidden = true;
    this.replayEndingBtn.hidden = true;
    this.summaryCoopBtn.hidden = false;
    this.summaryCoopBtn.textContent = '2P Lobby';
    this.summaryTitleBtn.textContent = 'Main menu';
    this.summaryTitleBtn.classList.remove('primary', 'is-homecoming');
    this.firstButton.summary = this.againBtn;
  }

  /** Show the Round 1 -> Round 2 "SHIFT CHANGE" handoff for Keep Your Friend Alive. */
  showFriendIntermission(sim: Sim, round1: FriendRoundResult) {
    this.summaryHeadingOverride = 'Shift Change';
    this.summaryIsIntermission = true;
    this.latestCompletion = { isFirstCampaignClear: false, newlyAffordable: [] };
    this.summary.showFriendIntermission(sim, round1, this.coopInput);
    this.auditorNextRoundBtn.hidden = false;
    this.auditorNextRoundBtn.classList.add('primary');
    this.againBtn.hidden = true;
    this.againBtn.classList.remove('primary');
    this.nextLevelBtn.hidden = true;
    this.replayEndingBtn.hidden = true;
    this.summaryCoopBtn.hidden = false;
    this.summaryCoopBtn.textContent = '2P Lobby';
    this.summaryTitleBtn.textContent = 'Main menu';
    this.summaryTitleBtn.classList.remove('primary', 'is-homecoming');
    this.firstButton.summary = this.auditorNextRoundBtn;
  }

  /** Show the final 2-column verdict after Round 2 of Keep Your Friend Alive. */
  showFriendVerdict(sim: Sim, round1: FriendRoundResult, round2: FriendRoundResult) {
    this.summaryHeadingOverride = 'Final Verdict';
    this.summaryIsIntermission = false;
    this.latestCompletion = { isFirstCampaignClear: false, newlyAffordable: [] };
    this.summary.showFriendVerdict(sim, round1, round2);
    this.auditorNextRoundBtn.hidden = true;
    this.auditorNextRoundBtn.classList.remove('primary');
    this.againBtn.hidden = false;
    this.againBtn.textContent = 'Rematch';
    this.againBtn.classList.add('primary');
    this.nextLevelBtn.hidden = true;
    this.replayEndingBtn.hidden = true;
    this.summaryCoopBtn.hidden = false;
    this.summaryCoopBtn.textContent = '2P Lobby';
    this.summaryTitleBtn.textContent = 'Main menu';
    this.summaryTitleBtn.classList.remove('primary', 'is-homecoming');
    this.firstButton.summary = this.againBtn;
  }

  /** Gary just reached the sun: note the climb (and any personal bests) right away, so they count
   *  even if you restart during his celebration. The summary itself comes up with showSummary(). */
  recordClimb(recordEligible: boolean) {
    this.summaryHeadingOverride = null;
    this.summaryIsIntermission = false;
    const sim = this.getSim();
    if (sim.coop || sim.auditorShift || sim.friendMode || sim.doubleBooking) {
      if (sim.doubleBooking) this.summaryHeadingOverride = 'Double Booking';
      // Local MP climbs are isolated from solo progression, PBs, Sprint boards, and story state.
      this.latestCompletion = { isFirstCampaignClear: false, newlyAffordable: [] };
      this.summary.show(sim, false);
      this.syncSummaryActions(sim, []);
      return;
    }
    const mode: GameMode = sim.mode === 'sprint' ? 'sprint' : 'casual';
    this.selected = { ...sim.modifiers };
    this.levels.setSelectionState({
      mode,
      ...(mode === 'sprint'
        ? { sprintOfficial: sim.officialSprint }
        : { casualIronGary: Boolean(sim.modifiers.ironGary) }),
    });
    this.setLatestUnlocks([], null, [], { isFirstCampaignClear: false, newlyAffordable: [] });
    this.summary.show(sim, recordEligible);
    this.career.syncSprintRecords(this.summary.getAllSprintBests());
    this.syncCareerButtons();
    this.syncSummaryActions(sim, []);
  }

  /** Snapshot the summit WebGL frame before a full-screen cutscene covers the canvas. */
  captureSummaryPhoto(canvas: HTMLCanvasElement, head: { x: number; y: number }, firstClearId?: string) {
    this.summary.capture(canvas, head, firstClearId);
  }

  /** Open the summary view using a previously captured Polaroid photo. */
  openSummary() {
    this.set('summary');
  }

  showSummary(canvas: HTMLCanvasElement, head: { x: number; y: number }, firstClearId?: string) {
    this.summary.capture(canvas, head, firstClearId);
    this.set('summary');
  }

  private openSettings() {
    this.returnFromSettings = this.state === 'title' ? 'title' : 'menu';
    this.set('settings');
  }

  private menuView(): MenuView | null {
    switch (this.state) {
      case 'menu':
      case 'title':
      case 'levels':
      case 'challenges':
      case 'settings':
      case 'summary':
      case 'wardrobe':
      case 'community':
      case 'leaderboard':
      case 'coop':
        return this.state;
      default:
        return null;
    }
  }

  private navContext(): PauseNavContext {
    return {
      isEditorActive: () => this.editorActive,
      isCutsceneActive: () => this.cutsceneActive,
      isStarting: () => this.starting,
      isCapturingKey: () => this.settingsPanel.isCapturingKey,
      menuView: () => this.menuView(),
      levels: this.levels,
      views: this.views,
      firstButton: this.firstButton,
    };
  }

  private bindListeners(isTouch: boolean) {
    // Clicking the dim backdrop resumes during play, never dismisses the title or review.
    this.menu.addEventListener('click', (e) => {
      if (e.target === this.menu && this.state === 'menu') this.resume();
    });
    // Capture navigation before the running game's bubble shortcuts see keys like restart or powers.
    window.addEventListener('keydown', (event) => onNavKey(event, this.navContext()), true);
    window.addEventListener('keydown', (e) => this.onKey(e));
    // Pause automatically when switching away, so Gary doesn't walk into a bear unseen.
    document.addEventListener('visibilitychange', () => {
      if (!this.editorActive && !this.cutsceneActive && document.hidden && this.state === 'running' && this.settings.value.autoPause) this.set('menu');
    });
    window.addEventListener('blur', () => {
      if (!this.editorActive && !this.cutsceneActive && this.state === 'running' && this.settings.value.autoPause) this.set('menu');
    });
    // Don't leave the pause pill focused: Space would toggle it back on.
    if (isTouch) {
      matchMedia('(orientation: portrait)').addEventListener('change', (e) => {
        if (!this.editorActive && !this.cutsceneActive && e.matches && this.state === 'running') this.set('menu');
      });
    }
    this.pill.addEventListener('click', () => this.pill.blur());
  }

  private toTitle() {
    this.summaryHeadingOverride = null;
    this.summaryIsIntermission = false;
    const keepOfficial = this.levels.getMode() === 'sprint' && this.levels.getSprintOfficial();
    this.selected = keepOfficial ? { ironGary: true } : {};
    this.levels.setSelectionState({ casualIronGary: false, clearSwap: true });
    this.challengesView.resetToggles();
    this.syncLevelPicker();
    this.clearCoopInput();
    this.hooks.onTitle();
    this.set('title');
  }

  /** Active normalized 3-power loadout for a mountain (or the currently selected mountain). */
  getLoadout(levelId?: string): readonly PowerKind[] {
    return this.levels.getLoadout(levelId);
  }

  selectLevel(levelId: string) {
    this.levels.setSelectionState({ levelId: resolveLevelId(levelId), clearSwap: true });
    this.syncLevelPicker();
  }

  /** Best saved Official Sprint record for a mountain, or null when it has no PB yet. */
  getSprintBest(levelId: string): SprintRecord | null {
    return this.summary.getSprintBest(levelId);
  }

  /** True while the Settings keybind capture is listening for the next key. */
  get capturingKeybind() {
    return this.settingsPanel.isCapturingKey;
  }

  /** Clear saved Casual and Sprint bests/medals (debug utilities). Citations are intentionally separate. */
  clearRecords() {
    this.summary.clearBests();
    this.career.syncSprintRecords({});
    this.syncCareerButtons();
    this.syncLevelPicker();
  }

  getAllBests() {
    return this.summary.getAllBests();
  }

  getAllSprintBests() {
    return this.summary.getAllSprintBests();
  }

  setLatestUnlocks(
    ids: readonly CitationId[],
    stipend?: ClimbStarPayout | null,
    promotions?: readonly PromotionEvent[],
    meta?: RunCompletionMeta,
  ) {
    if (meta !== undefined) this.latestCompletion = meta;
    this.summary.setLatestUnlocks(ids, stipend, promotions, meta);
    if (promotions !== undefined || meta !== undefined) {
      this.syncSummaryActions(this.getSim(), promotions ?? []);
      if (promotions && promotions.length > 0 && this.state === 'summary') {
        this.hooks.onCue('stamp');
      }
    }
  }

  private openWardrobe(from: 'title' | 'summary', entry: 'gary' | 'citations' = 'gary', focus?: LockerFocusTarget) {
    this.lockerEntry = focus?.tab === 'citations' ? 'citations' : entry;
    this.wardrobeFocus = focus;
    this.returnFromWardrobe = from;
    this.wardrobeOnTitle = from === 'title' && this.lockerEntry !== 'citations';
    this.set('wardrobe');
  }

  private syncCareerButtons() {
    const state = this.career.value;
    const sprintRecords = this.getAllSprintBests();
    const rank = this.career.getRank(sprintRecords);
    const next = this.career.nextRankProgress(sprintRecords);
    const cta = next?.nextRank.requiredClearLevelId;
    const counts = getRewardCounts(state);
    const promotion = cta ? `Clear ${getLevel(cta)?.name} for promotion`
      : next ? `Promotion progress · ${next.current} / ${next.target}` : 'Highest rank reached';

    this.souvenirButtons.forEach((button,i) => { button.hidden = !state.campaignClears.includes(CAMPAIGN_ORDER[i]); });
    const skin = GARY_SKINS.find(item => state.unseenSkins.includes(item.id));
    const chrono = CHRONO_SKINS.find(item => state.unseenChronoSkins.includes(item.id));
    const shrine = SHRINE_MONUMENTS.find(item => state.unseenShrines.includes(item.id));
    const citation = CITATIONS.find(item => state.unseenCitations.includes(item.id));
    const affordable = this.latestCompletion.newlyAffordable?.length ? collectAffordableItems(state) : [];
    const newly = this.latestCompletion.newlyAffordable?.find(item =>
      affordable.some(candidate => candidate.label === item.label));
    this.careerTarget = citation ? {tab:'citations',citationId:citation.id,citationFilter:'done'} : undefined;
    this.lockerTarget = skin ? {tab:'gary',skinId:skin.id,filter:'all'}
      : chrono ? {tab:'powers',powerSubtab:'chrono',chronoSkinId:chrono.id,filter:'all'}
      : shrine ? {tab:'shrines',shrineId:shrine.id,filter:'all'} : newly?.focus;
    const item = skin ?? chrono ?? shrine;
    this.titleWardrobeBtn.title = item ? 'Earned • ' + item.name : newly ? 'Now affordable • ' + newly.label : 'Locker';

    if (this.pendingArrivalIds.length > 0) {
      const codes = this.pendingArrivalIds
        .map((id) => caseNumberForLevel(id) ?? getLevel(id)?.name ?? id);
      const latestName = getLevel(this.pendingArrivalIds[this.pendingArrivalIds.length - 1])?.name;
      this.titleArrivalNote.textContent =
        codes.length === 1
          ? `Filed: ${codes[0]}${latestName ? ` · ${latestName}` : ''}`
          : `Filed: ${codes.join(', ')}`;
      this.titleArrivalNote.hidden = false;
    } else {
      this.titleArrivalNote.hidden = true;
      this.titleArrivalNote.textContent = '';
    }

    const citePill = counts.unseenCitations > 0
      ? `<span class="title-count-pill is-new">${counts.unseenCitations} new</span>`
      : state.unlockedCitations.length > 0
        ? `<span class="title-count-pill is-earned">${state.unlockedCitations.length}/${CITATIONS.length}</span>`
        : '';
    this.titleRankBadge.innerHTML = `${rankBadge(rank.rank)}
      <span class="title-career-copy">
        <span class="title-career-label">Career · Citations ${citePill}</span>
        <span class="title-rank-heading">RANK ${rank.rank} · ${rank.title.toUpperCase()}</span>
        <span class="title-rank-sub">${citation ? "★ " + citation.title : promotion}</span>
      </span>`;
    this.titleRankBadge.title = citation ? 'New Citation • ' + citation.title : next?.requirement ?? promotion;

    const lockerPill = counts.unseenOwnedCosmetics > 0
      ? `<span class="title-count-pill is-new">${counts.unseenOwnedCosmetics} new<span class="earned-name"> · ${item?.name ?? ''}</span></span>`
      : counts.affordableCount > 0
        ? `<span class="title-count-pill is-shop">${newly ? "Now affordable" : counts.affordableCount + " shop"}</span>`
        : '';
    const starBadge = `<small class="wardrobe-entry-progress">★ ${state.goldStars}</small>`;
    this.titleWardrobeBtn.innerHTML = `${backpack}Locker${starBadge}${lockerPill}`;
    const lockerAriaParts = [`Locker`, `${state.goldStars} Gold Stars`];
    if (counts.unseenOwnedCosmetics > 0) lockerAriaParts.push(`${counts.unseenOwnedCosmetics} new owned`);
    if (counts.affordableCount > 0) lockerAriaParts.push(`${counts.affordableCount} affordable`);
    if (item || newly) lockerAriaParts.push(this.titleWardrobeBtn.title);
    this.titleWardrobeBtn.setAttribute('aria-label', lockerAriaParts.join(', '));
  }

  private switchToOfficial() {
    this.levels.setSelectionState({ mode: 'sprint', sprintOfficial: true });
    writeStored(LAST_MODE_STORAGE_KEY, 'sprint');
    writeStored(LAST_SPRINT_OFFICIAL_STORAGE_KEY, 'true');
    this.selected = { ironGary: true };
    if (!this.hooks.onSwitchOfficial) this.hooks.onCue('start');
    this.hooks.onSwitchOfficial?.();
  }

  private openStartFlow() {
    if (LEVELS.length > 1) this.openLevels('title');
    else void this.start();
  }

  private openLevels(from: 'title' | 'menu') {
    this.returnFromLevels = from;
    this.levels.showMap();
    if (from === 'menu') {
      const sim = this.getSim();
      const mode: GameMode = sim.mode === 'sprint' ? 'sprint' : 'casual';
      this.selected = { ...sim.modifiers };
      this.levels.setSelectionState({
        levelId: resolveLevelId(sim.level.id),
        mode,
        ...(mode === 'sprint'
          ? { sprintOfficial: sim.officialSprint }
          : { casualIronGary: Boolean(sim.modifiers.ironGary) }),
      });
    }
    this.syncLevelPicker();
    void this.lazy.loadLevelLoadingModule().catch(() => {});
    this.set('levels');
  }

  private syncLevelPicker() {
    this.menu.dataset.mode = this.levels.getMode();
    this.levels.sync(this.selected);
    this.syncChallengeCopy();
  }

  private syncChallengeCopy() {
    const mode = this.levels.getMode();
    const sprintOfficial = this.levels.getSprintOfficial();
    const selectedLevelId = this.levels.getSelectedLevelId();
    this.levels.syncModifiersBar(this.selected);
    this.challengesView.sync(
      this.selected,
      mode,
      sprintOfficial,
      getLevel(selectedLevelId),
      this.hooks.tuning,
      this.career.isLevelUnlocked(selectedLevelId),
    );
  }

  private syncShortcutCopy(s: Readonly<GameSettings>, isTouch: boolean) {
    const muteLabel = s.muted ? 'Unmute audio' : 'Mute audio';
    this.muteBtn.innerHTML = muteIcon(s.muted);
    this.muteBtn.setAttribute('aria-pressed', String(s.muted));
    this.muteBtn.setAttribute('aria-label', muteLabel);
    this.muteBtn.title = isTouch ? muteLabel : `${muteLabel} (${formatKeyLabel(s.keybinds.mute)})`;
    const pauseKey = formatKeyLabel(s.keybinds.pause);
    const halo = `<span class="pause-pill-halo" aria-hidden="true">${HALO_ICON}</span>`;
    this.pill.innerHTML = isTouch
      ? `${halo}<b>Paused</b> · tap to resume`
      : `${halo}<b>Paused</b> · <kbd class="kbd-cap">${pauseKey}</kbd> resume · <kbd class="kbd-cap">Esc</kbd> menu`;
  }

  private renderPauseMenu(sim: Sim) {
    renderPauseMenu({
      sim,
      settings: this.settings.value,
      career: this.career,
      hooks: this.hooks,
      isTouch: this.isTouch,
      coopInput: this.coopInput,
      ui: {
        menu: this.menu,
        pauseMeta: this.pauseMeta,
        trailReadout: this.trailReadout,
        trailTrack: this.trailTrack,
        stats: this.stats,
        restartBtn: this.restartBtn,
        switchOfficialBtn: this.switchOfficialBtn,
        sprintGuideBtn: this.sprintGuideBtn,
        pauseHelp: this.pauseHelp,
      },
    });
  }

  private onKey(event: KeyboardEvent) {
    if (isInsideArchives(event.target)) return;
    if (isSprintGuideOpen()) return;
    if (this.cutsceneActive || this.starting || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.settingsPanel.isCapturingKey) return;
    const target = event.target;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    const isTextInput = isTextEntryTarget(target);
    if (
      !event.repeat &&
      !isTextInput &&
      key === this.settings.value.keybinds.mute &&
      (!this.editorActive || !'vtprxhfwasd'.includes(key))
    ) {
      this.settings.toggleMute();
      return;
    }
    if (this.editorActive) return;
    const view = this.menuView();
    if (view) {
      if (trapTabKey(event, this.menu)) return;
      // Buttons already activate on Enter; checkboxes only toggle on Space natively.
      if (!event.repeat && event.key === 'Enter' && target instanceof HTMLInputElement && target.type === 'checkbox') {
        event.preventDefault();
        target.click();
        return;
      }
      if (view === 'title') {
        if (target instanceof HTMLInputElement) return;
        if ((event.key === 'Enter' || event.key === ' ') &&
            (!(target instanceof HTMLButtonElement) || target === this.firstButton.title)) {
          event.preventDefault();
          this.openStartFlow();
        }
        return;
      }
      if (view === 'summary') return;
      if (view === 'wardrobe') {
        const closeByPause = key === this.settings.value.keybinds.pause && !(target instanceof HTMLButtonElement && key === ' ');
        if (!event.repeat && (event.key === 'Escape' || closeByPause)) {
          event.preventDefault();
          this.set(this.returnFromWardrobe);
        }
        return;
      }
      if (view === 'community') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          if (this.lazy.dismissCommunitySubModal()) return;
          this.set(this.returnFromCommunity);
        }
        return;
      }
      if (view === 'leaderboard') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          if (this.lazy.cancelLeaderboardEdit()) return;
          this.set(this.returnFromLeaderboard);
        }
        return;
      }
      if (view === 'coop') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.set(this.returnFromCoop);
        }
        return;
      }
      if (view === 'settings') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.set(this.returnFromSettings);
        }
        return;
      }
      if (view === 'challenges') {
        const resumeByPause =
          this.returnFromLevels === 'menu' &&
          key === this.settings.value.keybinds.pause &&
          !(target instanceof HTMLButtonElement && key === ' ');
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.set('levels');
        } else if (!event.repeat && resumeByPause) {
          if (key === ' ') event.preventDefault();
          this.set('running');
        }
        return;
      }
      if (view === 'levels') {
        const resumeByPause =
          this.returnFromLevels === 'menu' &&
          key === this.settings.value.keybinds.pause &&
          !(target instanceof HTMLButtonElement && key === ' ');
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          this.levels.back();
        } else if (!event.repeat && resumeByPause) {
          if (key === ' ') event.preventDefault();
          this.set('running');
        }
        return;
      }
      // Full pause menu: Esc and the pause key both resume.
      if (!event.repeat && event.key === 'Escape') {
        event.preventDefault();
        this.set('running');
        return;
      }
    }
    if (event.repeat) return;
    if (isTypingTarget(target)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.set(this.state === 'menu' ? 'running' : 'menu');
    } else if (key === this.settings.value.keybinds.pause) {
      if (key === ' ') event.preventDefault();
      this.set(this.state === 'running' ? 'paused' : 'running');
    }
  }

  private set(state: PauseState, silent = false) {
    if (state === this.state) return;
    closeSprintGuideIfOpen();
    if (this.state === 'settings') this.settingsPanel.onClose();
    if (this.state === 'summary' && state !== 'summary') this.summaryIsIntermission = false;
    if (this.state === 'wardrobe') {
      this.lazy.leaveWardrobe(() => { this.wardrobeFocus = undefined; });
    }
    if (this.state === 'community') {
      this.lazy.leaveCommunity();
    }
    if (this.state === 'leaderboard') {
      this.lazy.leaveLeaderboard();
    }
    if (!this.starting && !silent) {
      if (state === 'summary') this.hooks.onCue('stamp');
      else if (state === 'running' && this.state === 'summary') this.hooks.onCue('start');
      else if (this.state !== 'running' || state !== 'title') this.hooks.onCue('paper');
    }
    const wasPaused = this.paused;
    const wasMode = this.audioMode;
    if ((state === 'running' || state === 'loading') && this.menu.contains(document.activeElement)) {
      (document.activeElement as HTMLElement)?.blur();
    }
    this.state = state;

    if (state === 'settings') this.settingsPanel.onOpen();
    if (state === 'wardrobe') this.lazy.showWardrobe();
    if (state === 'community') this.lazy.showCommunity();
    if (state === 'leaderboard') this.lazy.showLeaderboard();
    if (state === 'coop') this.coopLobby.show();
    if (state === 'levels' || state === 'title' || state === 'challenges') this.syncLevelPicker();
    this.render();
    if (this.paused !== wasPaused || this.audioMode !== wasMode) {
      this.hooks.onChange(this.paused, this.audioMode);
    }
  }

  private render() {
    const view = this.state === 'running' || this.state === 'paused' || this.state === 'loading' ? null : this.state;
    const showingTitle = view === 'title';
    const quickTitle = showingTitle && this.titleIntroDone;
    this.pill.classList.toggle('show', this.state === 'paused');
    this.menu.classList.toggle('show', view !== null);
    this.menu.classList.toggle('title-reentry', quickTitle);
    this.button.classList.toggle('active', this.paused);
    this.container.classList.toggle('menu-open', view !== null || this.state === 'loading');
    this.container.classList.toggle('menu-title', this.onTitleScreen);
    this.menu.dataset.view = view ?? '';
    if (view === 'summary') this.menu.dataset.stationery = getLevel(this.getSim().level.id)?.posterTheme ?? 'sunny';
    this.menu.classList.toggle('is-career', view === 'wardrobe' && this.lockerEntry === 'citations');
    this.menu.classList.toggle('is-title-wardrobe', view === 'wardrobe' && this.wardrobeOnTitle);
    if (showingTitle) {
      if (!this.titleVisible) {
        // Consume any deferred first-clear arrivals once when landing on the title view.
        const consumed = this.career.consumePendingArrivals();
        if (consumed.length > 0) {
          this.menu.classList.add('is-arriving');
          this.pendingArrivalIds = consumed;
          this.hooks.onArrival?.(consumed);
          this.syncCareerButtons();
        }
      }
      this.titleVisible = true;
    } else if (this.titleVisible) {
      // Leaving the title ends its one-time startup intro and clears the transient arrival note.
      this.menu.classList.remove('is-arriving');
      this.titleVisible = false;
      this.titleIntroDone = true;
      if (this.pendingArrivalIds.length > 0) {
        this.pendingArrivalIds = [];
        this.syncCareerButtons();
      }
    }

    if (view === 'menu') {
      this.renderPauseMenu(this.getSim());
    }
    if (view) {
      this.panel.scrollTop = 0;
      this.heading.textContent =
        view === 'wardrobe' && this.lockerEntry === 'citations'
          ? 'Career'
          : view === 'summary' && this.summaryHeadingOverride
            ? this.summaryHeadingOverride
            : HEADINGS[view];
      if (view === 'title') this.heading.innerHTML = titleLogo();
      for (const [name, section] of Object.entries(this.views)) section.hidden = name !== view;
      if (view === 'summary') this.fitSummaryLayout();
      const focusTarget = this.firstButton[view];
      focusTarget.focus({ preventScroll: true });
    }
  }
}
