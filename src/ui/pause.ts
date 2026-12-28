import './pause.css';
import './field-kit.css';
import './summary-folder.css';
import { fieldGary } from './level-posters';
import { backpack, gear, rankBadge, sunTrail } from './title-art';
import './levels.css';
import type { AudioMode } from '../audio/game-audio';
import { LEVELS, getLevel, nextLevel, resolveLevelId, type GameMode } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import { art, modeIcon, mountainPoster, titleLogo } from './art';
import { isIronGaryOnly } from '../sim/modifiers';
import { activeBonusChallenges, activeChallenges } from './challenges';
import type { Modifiers, Sim } from '../sim/sim';
import {
  type BoulderSkinId,
  type CitationId,
  type ClimbStarPayout,
  type EarthSkinId,
  type GarySkinId,
  type NimbusSkinId,
  type PowerFxId,
  type PromotionEvent,
  type TetherSkinId,
  type ChronoSkinId,
} from '../sim/citations';
import type { CosmeticPreviewPayload } from '../sim/cosmetic-slots';
import { CAMPAIGN_ORDER, caseNumberForLevel, getUnlockedLevelIds } from '../sim/progression';
import { isStoryCaseId } from '../sim/story-state';
import { CITATIONS, GARY_SKINS, CHRONO_SKINS, SHRINE_MONUMENTS } from '../sim/citations';
import { collectAffordableItems, getRewardCounts, type LockerFocusTarget } from './campaign-cta';
import { CareerStore } from './career-store';
import { ChallengesView } from './challenges-view';
import { LevelsView } from './levels-view';
import type { CommunityView } from '../community/community-view';
import type { CommunityCourseDetail } from '../community/types';
import { buildCourseShareUrl } from '../community/types';
import { getCommunityService } from '../community/api';
import { resolveShareBaseUrl } from '../community/host-bridge';
import type { WardrobeView, PowerSkinSubtab } from './wardrobe-view';
import type { LevelLoadingOverlay } from './level-loading';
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
import {
  loadoutMeta,
  POWER_META,
  powerKeyHint,
  powerMousePrefix,
  touchShortcutHelp,
} from './power-meta';
import { directionForKey, focusInDirection, isTypingTarget, trapTabKey, type NavDirection } from './menu-nav';
import type { SprintLeaderboardView } from './sprint-leaderboard-view';
import { RunSummary, type RunCompletionMeta, type SprintLeaderboardSummaryState } from './run-summary';
import { formatSprintTime, nextSprintMedal, type SprintMedal, type SprintRecord } from './run-records';
import { formatKeyLabel, type GameSettings, type SettingsStore } from './settings';
import { SettingsPanel } from './settings-panel';

export type PauseState = 'running' | 'paused' | 'menu' | 'title' | 'levels' | 'challenges' | 'loading' | 'settings' | 'summary' | 'wardrobe' | 'community' | 'leaderboard';
type MenuView = 'menu' | 'title' | 'levels' | 'challenges' | 'settings' | 'summary' | 'wardrobe' | 'community' | 'leaderboard';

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
};

interface PauseChrome {
  button: HTMLButtonElement;
  pill: HTMLButtonElement;
  menu: HTMLElement;
  panel: HTMLElement;
  heading: HTMLElement;
  muteBtn: HTMLButtonElement;
}

interface PauseViewUi {
  view: HTMLElement;
  resume: HTMLButtonElement;
  restart: HTMLButtonElement;
  switchOfficial: HTMLButtonElement;
  meta: HTMLElement;
  trail: HTMLElement;
  trailReadout: HTMLElement;
  trailTrack: HTMLElement;
  stats: HTMLElement;
  pauseHelp: HTMLElement;
}

interface SummaryViewUi {
  view: HTMLElement;
  summary: RunSummary;
  nextLevelBtn: HTMLButtonElement;
  replayEndingBtn: HTMLButtonElement;
  againBtn: HTMLButtonElement;
  titleBtn: HTMLButtonElement;
  communityBar: HTMLElement;
}

interface PauseHooks {
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
  onChange: (paused: boolean, audioMode: AudioMode) => void;
  tuning: boolean;
  onStart?: (selected: Modifiers, levelId: string, mode: GameMode, loadout?: readonly PowerKind[]) => void;
  onPrepareLevel?: (
    selected: Modifiers,
    levelId: string,
    onProgress: (pct: number, stage: number) => void,
    mode: GameMode,
    loadout?: readonly PowerKind[],
    isCancelled?: () => boolean,
  ) => Promise<void>;
  onDeploy?: (selected: Modifiers, levelId: string, mode: GameMode, loadout?: readonly PowerKind[]) => void;
  onRestart: () => void;
  onSwitchOfficial?: () => void;
  onNextLevel: (levelId: string) => void;
  onArrival?: (ids: readonly string[]) => void;
  onSouvenir?: (index: number, activate: boolean) => void;
  onArchives?: () => void;
  onReplayEnding?: () => void;
  onTitle: () => void;
  canRecordStory?: () => boolean;
  onOpenEditor?: () => void;
  onPlayCommunityCourse?: (course: CommunityCourseDetail) => Promise<void>;
  onRemixCommunityCourse?: (course: CommunityCourseDetail) => void;
  onOutfit?: (poor: boolean) => void;
  onShowcase?: (yaw: number, tint: string) => void;
  onPreviewCosmetic?: (preview: CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean }) => void;
  /** @deprecated Use onPreviewCosmetic (kept as a compatibility adapter for older callers/tests). */
  onPreviewSkin?: (skinId: GarySkinId, active: boolean) => void;
  onCelebrateLocker?: (kind: 'equip' | 'buy') => void;
  onPoseGary?: () => void;
  onTestPowerFx?: (fxId: PowerFxId) => void;
  onTestPowerSkin?: (
    subtab: Exclude<PowerSkinSubtab, 'gust'>,
    skinId: EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId,
  ) => void;
  onPrestigeHighlight?: (active: boolean) => void;
}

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
  private readonly summaryCommunityBar: HTMLElement;
  private latestCompletion: RunCompletionMeta = {};
  private activeCommunityCourse: CommunityCourseDetail | null = null;
  private readonly levels: LevelsView;
  private readonly challengesView: ChallengesView;
  private loadingOverlay: LevelLoadingOverlay | null = null;
  private levelLoadingModPromise: Promise<typeof import('./level-loading')> | null = null;
  private loadSeq = 0;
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
  private readonly wardrobeHost: HTMLElement;
  private lockerEntry: 'gary' | 'citations' = 'gary';
  private wardrobeFocus: LockerFocusTarget | undefined;
  private pendingArrivalIds: string[] = [];
  private wardrobe: WardrobeView | null = null;
  private wardrobeModPromise: Promise<typeof import('./wardrobe-view')> | null = null;
  private wardrobeInitPromise: Promise<WardrobeView> | null = null;
  private wardrobeOpenSeq = 0;
  private readonly communityHost: HTMLElement;
  private community: CommunityView | null = null;
  private communityModPromise: Promise<typeof import('../community/community-view')> | null = null;
  private communityInitPromise: Promise<CommunityView> | null = null;
  private communityOpenSeq = 0;
  private returnFromCommunity: 'title' | 'summary' = 'title';
  private readonly leaderboardHost: HTMLElement;
  private leaderboard: SprintLeaderboardView | null = null;
  private leaderboardModPromise: Promise<typeof import('./sprint-leaderboard-view')> | null = null;
  private leaderboardInitPromise: Promise<SprintLeaderboardView> | null = null;
  private leaderboardOpenSeq = 0;
  private leaderboardLevelId: string;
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

    const chrome = this.buildChrome(isTouch);
    this.button = chrome.button;
    this.pill = chrome.pill;
    this.menu = chrome.menu;
    this.panel = chrome.panel;
    this.heading = chrome.heading;
    this.muteBtn = chrome.muteBtn;

    const pause = this.buildPauseView(isTouch);
    this.restartBtn = pause.restart;
    this.switchOfficialBtn = pause.switchOfficial;
    this.pauseMeta = pause.meta;
    this.trailReadout = pause.trailReadout;
    this.trailTrack = pause.trailTrack;
    this.stats = pause.stats;
    this.pauseHelp = pause.pauseHelp;

    const title = this.buildTitleView();
    this.titleArrivalNote = title.arrivalNote;
    this.titleWardrobeBtn = title.wardrobe;
    this.titleRankBadge = title.rankBadge;

    const summary = this.buildSummaryView();
    this.summary = summary.summary;
    this.nextLevelBtn = summary.nextLevelBtn;
    this.replayEndingBtn = summary.replayEndingBtn;
    this.againBtn = summary.againBtn;
    this.summaryTitleBtn = summary.titleBtn;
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

    const settingsView = this.buildSettingsView(isTouch);
    this.settingsPanel = settingsView.panel;
    const wardrobeView = el('div', 'wardrobe-view', this.panel);
    this.wardrobeHost = wardrobeView;
    const wardrobePlaceholderBack = this.renderWardrobePlaceholder();
    const communityView = el('div', 'community-view', this.panel);
    this.communityHost = communityView;
    const communityPlaceholderBack = this.renderCommunityPlaceholder();
    const leaderboardView = el('div', 'sprint-leaderboard-view', this.panel);
    this.leaderboardHost = leaderboardView;
    this.leaderboardLevelId = this.levels.getSelectedLevelId();
    const leaderboardPlaceholderBack = this.renderLeaderboardPlaceholder();

    this.views = {
      menu: pause.view,
      title: title.view,
      levels: this.levels.root,
      challenges: this.challengesView.root,
      settings: settingsView.view,
      summary: summary.view,
      wardrobe: wardrobeView,
      community: communityView,
      leaderboard: leaderboardView,
    };
    this.firstButton = {
      menu: pause.resume,
      title: title.start,
      levels: this.levels.primaryButton,
      challenges: this.challengesView.backButton,
      settings: this.settingsPanel.backButton,
      summary: this.againBtn,
      wardrobe: wardrobePlaceholderBack,
      community: communityPlaceholderBack,
      leaderboard: leaderboardPlaceholderBack,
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
        void this.loadWardrobeModule().catch(() => {});
        void this.loadLevelLoadingModule().catch(() => {});
      });
    }
  }

  private renderWardrobePlaceholder(failed = false): HTMLButtonElement {
    this.wardrobeHost.replaceChildren();
    const head = el('div', 'wardrobe-head', this.wardrobeHost);
    const back = action(head, 'Back', () => this.set(this.returnFromWardrobe));
    const status = el('p', 'pause-note', this.wardrobeHost);
    status.textContent = failed ? 'Couldn’t load Locker.' : 'Loading Locker…';
    if (failed) {
      action(this.wardrobeHost, 'Retry', () => this.openLazyWardrobe());
    }
    return back;
  }

  private openLazyWardrobe() {
    const seq = ++this.wardrobeOpenSeq;
    this.firstButton.wardrobe = this.renderWardrobePlaceholder(false);
    void this.ensureWardrobe().then(
      (view) => {
        if (this.state === 'wardrobe' && seq === this.wardrobeOpenSeq && !view.isOpen) {
          view.show(this.lockerEntry, this.wardrobeFocus);
          view.backButton.focus({ preventScroll: true });
        }
      },
      () => {
        if (this.state === 'wardrobe' && seq === this.wardrobeOpenSeq && !this.wardrobe) {
          const back = this.renderWardrobePlaceholder(true);
          this.firstButton.wardrobe = back;
          back.focus({ preventScroll: true });
        }
      },
    );
  }

  private loadWardrobeModule(): Promise<typeof import('./wardrobe-view')> {
    if (!this.wardrobeModPromise) {
      this.wardrobeModPromise = import('./wardrobe-view').catch((err) => {
        this.wardrobeModPromise = null;
        throw err;
      });
    }
    return this.wardrobeModPromise;
  }

  private loadLevelLoadingModule(): Promise<typeof import('./level-loading')> {
    if (!this.levelLoadingModPromise) {
      this.levelLoadingModPromise = import('./level-loading').catch((err) => {
        this.levelLoadingModPromise = null;
        throw err;
      });
    }
    return this.levelLoadingModPromise;
  }

  private renderCommunityPlaceholder(failed = false): HTMLButtonElement {
    this.communityHost.replaceChildren();
    const head = el('div', 'comm-head', this.communityHost);
    const back = action(head, 'Back', () => this.set(this.returnFromCommunity));
    const status = el('p', 'pause-note', this.communityHost);
    status.textContent = failed ? 'Couldn’t load Community Board.' : 'Loading Community Board…';
    if (failed) {
      action(this.communityHost, 'Retry', () => this.openLazyCommunity());
    }
    return back;
  }

  private loadCommunityModule(): Promise<typeof import('../community/community-view')> {
    if (!this.communityModPromise) {
      this.communityModPromise = import('../community/community-view').catch((err) => {
        this.communityModPromise = null;
        throw err;
      });
    }
    return this.communityModPromise;
  }

  private ensureCommunity(): Promise<CommunityView> {
    if (this.community) return Promise.resolve(this.community);
    if (!this.communityInitPromise) {
      this.communityInitPromise = this.loadCommunityModule().then(({ CommunityView }) => {
        this.communityHost.replaceChildren();
        const view = new CommunityView(this.communityHost, {
          onBack: () => this.set(this.returnFromCommunity),
          onPlayCourse: async (course) => {
            if (this.hooks.onPlayCommunityCourse) {
              await this.hooks.onPlayCommunityCourse(course);
            }
          },
          onRemixCourse: (course) => {
            this.hooks.onRemixCommunityCourse?.(course);
          },
          onCreateCourse: () => {
            this.hooks.onOpenEditor?.();
          },
          onCue: (cue) => this.hooks.onCue(cue),
        });
        this.community = view;
        this.firstButton.community = view.backButton;
        return view;
      }).catch((err) => {
        this.communityInitPromise = null;
        throw err;
      });
    }
    return this.communityInitPromise;
  }

  private openLazyCommunity() {
    const seq = ++this.communityOpenSeq;
    this.firstButton.community = this.renderCommunityPlaceholder(false);
    void this.ensureCommunity().then(
      (view) => {
        if (this.state === 'community' && seq === this.communityOpenSeq && !view.isOpen) {
          view.show();
          view.backButton.focus({ preventScroll: true });
        }
      },
      () => {
        if (this.state === 'community' && seq === this.communityOpenSeq && !this.community) {
          const back = this.renderCommunityPlaceholder(true);
          this.firstButton.community = back;
          back.focus({ preventScroll: true });
        }
      },
    );
  }

  openCommunity(from: 'title' | 'summary' = 'title') {
    this.returnFromCommunity = from;
    this.set('community');
  }

  private renderLeaderboardPlaceholder(failed = false): HTMLButtonElement {
    this.leaderboardHost.replaceChildren();
    const head = el('div', 'sl-head', this.leaderboardHost);
    const back = action(head, '← Back', () => this.set(this.returnFromLeaderboard));
    const status = el('p', 'pause-note', this.leaderboardHost);
    status.textContent = failed ? 'Couldn’t load Sprint Leaderboards.' : 'Loading Sprint Leaderboards…';
    if (failed) {
      action(this.leaderboardHost, 'Retry', () => this.openLazyLeaderboard(this.leaderboardLevelId));
    }
    return back;
  }

  private loadLeaderboardModule(): Promise<typeof import('./sprint-leaderboard-view')> {
    if (!this.leaderboardModPromise) {
      this.leaderboardModPromise = import('./sprint-leaderboard-view').catch((err) => {
        this.leaderboardModPromise = null;
        throw err;
      });
    }
    return this.leaderboardModPromise;
  }

  private ensureLeaderboard(): Promise<SprintLeaderboardView> {
    if (this.leaderboard) return Promise.resolve(this.leaderboard);
    if (!this.leaderboardInitPromise) {
      this.leaderboardInitPromise = this.loadLeaderboardModule().then(({ SprintLeaderboardView: View }) => {
        this.leaderboardHost.replaceChildren();
        const view = new View(this.leaderboardHost, {
          onBack: () => this.set(this.returnFromLeaderboard),
          onSprintMountain: (levelId) => this.startOfficialSprintFromLeaderboard(levelId),
          getSprintBest: (levelId) => this.summary.getSprintBest(levelId),
          isLevelUnlocked: (levelId) => this.career.isLevelUnlocked(levelId),
          isSprintUnlocked: (levelId) => this.career.isSprintUnlocked(levelId),
          onCue: (cue) => this.hooks.onCue(cue),
        });
        this.leaderboard = view;
        this.firstButton.leaderboard = view.backButton;
        return view;
      }).catch((err) => {
        this.leaderboardInitPromise = null;
        throw err;
      });
    }
    return this.leaderboardInitPromise;
  }

  private openLazyLeaderboard(levelId: string) {
    this.leaderboardLevelId = levelId;
    const seq = ++this.leaderboardOpenSeq;
    this.firstButton.leaderboard = this.renderLeaderboardPlaceholder(false);
    void this.ensureLeaderboard().then(
      (view) => {
        if (this.state === 'leaderboard' && seq === this.leaderboardOpenSeq && !view.isOpen) {
          view.show(this.leaderboardLevelId);
          view.backButton.focus({ preventScroll: true });
        }
      },
      () => {
        if (this.state === 'leaderboard' && seq === this.leaderboardOpenSeq && !this.leaderboard) {
          const back = this.renderLeaderboardPlaceholder(true);
          this.firstButton.leaderboard = back;
          back.focus({ preventScroll: true });
        }
      },
    );
  }

  openLeaderboard(from: 'title' | 'summary' | 'levels' = 'title', levelId?: string) {
    this.returnFromLeaderboard = from;
    this.leaderboardLevelId = resolveLevelId(levelId ?? this.levels.getSelectedLevelId());
    this.set('leaderboard');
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
    void this.openLoading(resolved, { ...this.selected }).catch((err) => {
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
      void getCommunityService()
        .toggleLike(course.id)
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

  private forwardPreview(preview: CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean }) {
    if (this.hooks.onPreviewCosmetic) {
      this.hooks.onPreviewCosmetic(preview);
      return;
    }
    if (preview.slot === 'gary') {
      this.hooks.onPreviewSkin?.(preview.id, preview.active);
    }
  }

  private ensureWardrobe(): Promise<WardrobeView> {
    if (this.wardrobe) return Promise.resolve(this.wardrobe);
    if (!this.wardrobeInitPromise) {
      this.wardrobeInitPromise = this.loadWardrobeModule().then(({ WardrobeView }) => {
        this.wardrobeHost.replaceChildren();
        const view = new WardrobeView(this.wardrobeHost, this.career, {
          stageHost: this.menu,
          onOutfit: this.hooks.onOutfit,
          onShowcase: this.hooks.onShowcase,
          onPreviewCosmetic: (preview) => this.forwardPreview(preview),
          onBack: () => this.set(this.returnFromWardrobe),
          getSprintRecords: () => this.getAllSprintBests(),
          getPersonalBests: () => ({ casual: this.getAllBests(), sprint: this.getAllSprintBests() }),
          onCue: (cue) => this.hooks.onCue(cue),
          prefersReducedMotion: () => this.isReducedMotion(),
          hasStage: () => this.wardrobeOnTitle,
          onCelebrate: (kind) => {
            if (this.wardrobeOnTitle) this.hooks.onCelebrateLocker?.(kind);
          },
          onPoseGary: () => {
            if (this.wardrobeOnTitle) this.hooks.onPoseGary?.();
          },
          onTestPowerFx: (fxId) => {
            if (this.wardrobeOnTitle) this.hooks.onTestPowerFx?.(fxId);
          },
          onTestPowerSkin: (subtab, skinId) => {
            if (this.wardrobeOnTitle) {
              this.hooks.onTestPowerSkin?.(
                subtab,
                skinId as EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId,
              );
            }
          },
          onPrestigeHighlight: (active) => {
            if (this.wardrobeOnTitle || !active) this.hooks.onPrestigeHighlight?.(active);
          },
        });
        this.wardrobe = view;
        this.firstButton.wardrobe = view.backButton;
        return view;
      }).catch((err) => {
        this.wardrobeInitPromise = null;
        throw err;
      });
    }
    return this.wardrobeInitPromise;
  }

  /** Resolves once the lazy-loaded Supply Locker chunk has finished mounting. */
  whenWardrobeReady(): Promise<WardrobeView> {
    return this.ensureWardrobe();
  }

  private buildChrome(isTouch: boolean): PauseChrome {
    const button = el('button', 'pause-btn', this.container);
    button.type = 'button';
    button.title = isTouch ? 'Pause' : 'Pause (Esc)';
    button.setAttribute('aria-label', 'Pause');
    button.textContent = '❚❚';
    button.addEventListener('click', () => this.set('menu'));

    const pill = el('button', 'pause-pill', this.container);
    pill.type = 'button';
    pill.addEventListener('click', () => this.resume());

    const menu = el('div', 'pause-menu', this.container);
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-modal', 'true');
    menu.setAttribute('aria-labelledby', 'game-menu-heading');
    const panel = el('div', 'pause-panel', menu);
    const heading = el('h1', 'pause-title', panel);
    heading.id = 'game-menu-heading';
    const clip = el('div', 'panel-clip', panel);
    clip.setAttribute('aria-hidden', 'true');
    // Direct child of the menu so the title view's left-aligned panel never confines it.
    const muteBtn = el('button', 'title-mute-btn', menu);
    muteBtn.type = 'button';
    muteBtn.addEventListener('click', () => this.settings.toggleMute());
    return { button, pill, menu, panel, heading, muteBtn };
  }

  private buildPauseView(isTouch: boolean): PauseViewUi {
    const view = el('div', 'pause-view', this.panel);
    const layout = el('div', 'pause-layout', view);

    const actions = el('div', 'pause-buttons pause-menu-actions', layout);
    const resume = action(actions, 'Resume', () => this.resume(), true);
    resume.classList.add('pause-resume');
    if (!isTouch) resume.dataset.key = 'Esc';
    const restart = action(actions, 'Restart climb', () => this.hooks.onRestart());
    const switchOfficial = action(actions, 'Try Official', () => this.switchToOfficial());
    switchOfficial.classList.add('pause-official-cta');
    switchOfficial.hidden = true;
    const mountains = action(actions, 'Mountains', () => this.openLevels('menu'));
    mountains.hidden = LEVELS.length <= 1;
    action(actions, 'Settings', () => this.openSettings());
    if (this.hooks.onOpenEditor) {
      action(actions, 'Field Architect', () => this.hooks.onOpenEditor?.()).classList.add('kit-editor');
    }
    action(actions, 'Title screen', () => this.toTitle());

    const dossier = el('div', 'pause-dossier', layout);
    const meta = el('div', 'pause-meta-bar', dossier);
    const trail = el('div', 'pause-trail', dossier);
    const trailTrack = el('div', 'pause-trail-track', trail);
    trailTrack.setAttribute('role', 'progressbar');
    trailTrack.setAttribute('aria-valuemin', '0');
    trailTrack.setAttribute('aria-valuemax', '100');
    const trailReadout = el('span', 'pause-trail-readout', trail);
    const stats = el('div', 'pause-stats pause-stats-grid', dossier);
    const pauseHelp = el('div', 'pause-help', dossier);
    return { view, resume, restart, switchOfficial, meta, trail, trailReadout, trailTrack, stats, pauseHelp };
  }

  private buildTitleView() {
    const view = el('div', 'title-view', this.panel);
    el('div', 'title-trail', view).innerHTML = sunTrail;
    if (this.hooks.onArchives) {
      const archiveButton = action(view, 'Case Archives', this.hooks.onArchives);
      archiveButton.className = 'case-ticket';
    }
    const arrivalNote = el('div', 'title-arrival-note sr-only', view);
    arrivalNote.hidden = true;
    arrivalNote.setAttribute('role', 'status');
    arrivalNote.setAttribute('aria-live', 'polite');
    const actions = el('div', 'pause-buttons', view);
    const start = action(actions, 'Start climb', () => this.openStartFlow(), true);
    if (this.hooks.onPlayCommunityCourse || this.hooks.onOpenEditor) {
      const community = action(actions, 'Community', () => this.openCommunity('title'));
      community.classList.add('title-community-btn');
      community.innerHTML = COMMUNITY_ICON + 'Community';
      const prefetchCommunity = () => {
        void this.loadCommunityModule().catch(() => {});
      };
      community.addEventListener('pointerenter', prefetchCommunity, { once: true });
      community.addEventListener('focus', prefetchCommunity, { once: true });
    }
    if (this.hooks.onOpenEditor) {
      const architect = action(actions, 'Field Architect', () => this.hooks.onOpenEditor?.());
      architect.classList.add('title-architect-btn');
      architect.innerHTML = ARCHITECT_ICON + 'Field Architect';
    }
    const utilityRow = el('div', 'title-utility-row', actions);
    const wardrobe = action(utilityRow, 'Locker', () => this.openWardrobe('title', 'gary', this.lockerTarget));
    wardrobe.classList.add('title-wardrobe-btn');
    const prefetchWardrobe = () => {
      void this.loadWardrobeModule().catch(() => {});
    };
    wardrobe.addEventListener('pointerenter', prefetchWardrobe, { once: true });
    wardrobe.addEventListener('focus', prefetchWardrobe, { once: true });
    const leaderboard = action(utilityRow, 'Sprints', () =>
      this.openLeaderboard('title', this.levels.getSelectedLevelId()));
    leaderboard.classList.add('title-leaderboard-btn');
    leaderboard.innerHTML = LEADERBOARD_ICON + 'Sprints';
    leaderboard.title = 'Official Sunset Sprint Leaderboards';
    const prefetchLeaderboard = () => {
      void this.loadLeaderboardModule().catch(() => {});
    };
    leaderboard.addEventListener('pointerenter', prefetchLeaderboard, { once: true });
    leaderboard.addEventListener('focus', prefetchLeaderboard, { once: true });
    const settings = action(utilityRow, 'Settings', () => this.openSettings());
    settings.innerHTML = gear + 'Settings';
    const rankBadge = action(actions, 'Career', () => this.openWardrobe('title', 'citations', this.careerTarget));
    rankBadge.classList.add('title-rank-badge');
    rankBadge.dataset.titleRankBadge = '';
    rankBadge.addEventListener('pointerenter', prefetchWardrobe, { once: true });
    rankBadge.addEventListener('focus', prefetchWardrobe, { once: true });
    if (this.hooks.onSouvenir) {
      const tray = el('div','desk-tray',view);
      tray.setAttribute('role','group');
      tray.setAttribute('aria-label','Assignment souvenirs');
      const caption = el('div','desk-caption',tray);
      caption.setAttribute('role','status');
      const names = ['First day • Wave to Gary','Blunder honey • One live sample','Wipeout • Localised blizzard',
        'Sizzle Spa • Gary takes a dip','Mirage • Borrow an afternoon','Permanent tenure • Turn over'];
      let timer = 0;
      this.souvenirButtons = CAMPAIGN_ORDER.map((id,index) => {
        const show = (activate: boolean) => {
          window.clearTimeout(timer);
          this.hooks.onSouvenir?.(index,activate);
          caption.textContent = activate && index === 5 ? 'RETIREMENT DENIED' : names[index];
          timer = window.setTimeout(() => { caption.textContent = ''; }, 2900);
        };
        const button = action(tray,'',() => show(true));
        button.className = 'desk-toy';
        button.setAttribute('aria-label',getLevel(id)?.name + ' • ' + names[index]);
        button.style.gridColumn = String(index+1);
        for (const event of ['focus','pointerenter']) button.addEventListener(event,() => show(false));
        for (const event of ['blur','pointerleave']) button.addEventListener(event,() => this.hooks.onSouvenir?.(-1,false));
        return button;
      });
    }
    return { view, start, arrivalNote, wardrobe, rankBadge };
  }

  private buildSummaryView(): SummaryViewUi {
    const view = el('div', 'summary-view case-folder', this.panel);
    const nav = el('div', 'review-pages', view);
    const paper = el('div', 'review-paper', view);
    const report = el('div', 'run-summary', paper);
    // Keep results readable on small screens. Longer reward and report pages scroll.
    const fitSummary = () => {
      report.style.zoom = '1';
    };
    this.fitSummaryLayout = fitSummary;
    const summary = new RunSummary(report, {
      onEquipSkin: (skinId) => {
        const equipped = this.career.equipSkin(skinId);
        if (equipped) this.hooks.onCue('stamp');
        return equipped;
      },
      getEquippedChrono: () => this.career.equippedChronoSkin,
      onEquipChrono: (id) => {
        const equipped = this.career.equipChronoSkin(id);
        if (equipped) this.hooks.onCue('stamp');
        return equipped;
      },
      onEquipShrine: (shrineId) => {
        const equipped = this.career.equipShrine(shrineId);
        if (equipped) this.hooks.onCue('stamp');
        return equipped;
      },
      onOpenWardrobe: (focus) => this.openWardrobe('summary', 'gary', focus),
      onOpenCareer: (focus) => this.openWardrobe('summary', 'citations', focus),
      onTakeAssignment: (targetLevelId) => this.takeAssignment(targetLevelId),
      onViewSprintLeaderboard: (levelId) => this.openLeaderboard('summary', levelId),
      getProgress: () => ({ rank: this.career.getRank(), next: this.career.nextRankProgress() }),
      onCue: (cue) => this.hooks.onCue(cue),
      onLayoutChange: fitSummary,
      getEquippedSkin: () => this.career.equippedSkin,
      getEquippedShrine: () => this.career.equippedShrine,
    });
    summary.attachPages(nav);
    view.addEventListener('click', () => report.classList.add('skip-reveal'), true);
    // Observe only the outer viewport container so mutating report.style.zoom cannot loop.
    if (typeof ResizeObserver !== 'undefined') {
      const fit = new ResizeObserver(fitSummary);
      fit.observe(paper);
    }
    const communityBar = el('div', 'summary-community-bar', view);
    communityBar.hidden = true;
    const actions = el('div', 'pause-buttons menu-actions', view);
    const titleBtn = action(actions, 'Main menu', () => this.toTitle(), true);
    titleBtn.classList.add('summary-title-btn');
    const againBtn = action(actions, 'Climb again', () => this.hooks.onRestart());
    againBtn.classList.add('summary-again');
    const nextLevelBtn = action(actions, 'Next mountain', () => {
      const next = nextLevel(this.getSim().level.id);
      if (!next || !this.career.isLevelUnlocked(next.id)) return;
      this.takeAssignment(next.id);
    });
    nextLevelBtn.classList.add('travel-ticket');
    nextLevelBtn.hidden = true;
    const replayEndingBtn = action(actions, 'Replay Ending', () => this.hooks.onReplayEnding?.());
    replayEndingBtn.classList.add('summary-replay-ending-btn');
    replayEndingBtn.hidden = true;
    return { view, summary, nextLevelBtn, replayEndingBtn, againBtn, titleBtn, communityBar };
  }

  private buildSettingsView(isTouch: boolean) {
    const view = el('div', 'settings-view', this.panel);
    const panel = new SettingsPanel({
      parent: view,
      store: this.settings,
      isTouch,
      onBack: () => this.set(this.returnFromSettings),
      onClearBests: () => {
        this.summary.clearBests();
        this.career.syncSprintRecords({});
        this.syncCareerButtons();
        this.syncLevelPicker();
      },
      onResetCareer: () => {
        this.career.reset();
        this.hooks.onCue('stamp');
      },
      onCue: () => this.hooks.onCue('paper'),
    });
    return { view, panel };
  }

  private bindListeners(isTouch: boolean) {
    // Clicking the dim backdrop resumes during play, never dismisses the title or review.
    this.menu.addEventListener('click', (e) => {
      if (e.target === this.menu && this.state === 'menu') this.resume();
    });
    // Capture navigation before the running game's bubble shortcuts see keys like restart or powers.
    window.addEventListener('keydown', (event) => this.onNavKey(event), true);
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
    const keepOfficial = this.levels.getMode() === 'sprint' && this.levels.getSprintOfficial();
    this.selected = keepOfficial ? { ironGary: true } : {};
    this.levels.setSelectionState({ casualIronGary: false, clearSwap: true });
    this.challengesView.resetToggles();
    this.syncLevelPicker();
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
    void this.loadLevelLoadingModule().catch(() => {});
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
    const s = this.settings.value;
    const sprint = sim.mode === 'sprint';
    const mods = sprint ? activeBonusChallenges(sim.modifiers) : activeChallenges(sim.modifiers);
    const modeLabel = sprint
      ? `Sunset Sprint (${sim.officialSprint ? 'Official' : 'Practice'})`
      : 'Casual Stroll';
    const mountain = getLevel(sim.level.id);
    const falling = sim.gary.body.velocity.y > 6;
    const note = falling ? 'am i flying' : sim.gary.target?.kind === 'bear' ? 'i can still see the bear' :
      sim.gary.x > sim.level.sun.x - 500 ? 'i can taste the sun' :
      sim.deaths ? 'pretty easy so far' : 'are we there yet';
    this.menu.dataset.stationery = mountain?.posterTheme ?? 'sunny';
    this.pauseMeta.innerHTML =
      (mountain ? `<div class="pause-postcard" aria-hidden="true">${mountainPoster({ ...mountain, id: 'pause-' + mountain.id })}<div class="kit-note">${note}</div>${fieldGary(this.career.equippedSkin, falling)}</div>` : '') +
      `<span class="pause-mountain-pill">${sim.level.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</span> ` +
      `<span class="pause-meta-sep" aria-hidden="true">·</span> ` +
      `<span class="pause-mode-pill ${sprint ? 'is-sprint' : 'is-casual'}">${modeIcon(sim.mode)}` +
      `<span>${modeLabel}</span></span>` +
      (mods.length
        ? ` <span class="pause-mod-tags">${mods.map((name) => `<span class="mod-pill">${name}</span>`).join('')}</span>`
        : '');

    const levelWithX = sim.level as typeof sim.level & {
      sunX?: number;
      checkpoints?: readonly { x: number }[];
    };
    const startX = sim.level.start.x;
    const sunX = levelWithX.sunX ?? sim.level.sun.x;
    const span = Math.max(1, sunX - startX);
    const frac = clamp01((sim.gary.x - startX) / span);
    const pct = Math.round(frac * 100);
    const checkpoints = levelWithX.checkpoints?.length
      ? levelWithX.checkpoints
      : (sim.level.signs ?? []).map((sign) => ({ x: sign.x }));
    const ticks = checkpoints
      .map((cp) => {
        const lit = sim.checkpoint.x >= cp.x;
        const left = clamp01((cp.x - startX) / span) * 100;
        return `<span class="pause-trail-tick${lit ? ' is-lit' : ''}" style="left:${left.toFixed(1)}%" aria-hidden="true"></span>`;
      })
      .join('');
    let bestMarker = '';
    if (!sprint && sim.bestAlt > sim.altitude + 0.5) {
      const ratio = sim.altitude > 0.01 ? sim.bestAlt / sim.altitude : 1;
      const bestFrac = clamp01(frac * ratio);
      bestMarker =
        `<span class="pause-trail-best" style="left:${(bestFrac * 100).toFixed(1)}%" ` +
        `title="Run best ${Math.round(sim.bestAlt)} m"></span>`;
    }
    this.trailReadout.textContent = `${pct}%`;
    this.trailTrack.setAttribute('aria-valuenow', String(pct));
    this.trailTrack.setAttribute('aria-label', `Summit trail progress ${pct}%`);
    this.trailTrack.innerHTML =
      `<span class="pause-trail-fill" style="width:${(frac * 100).toFixed(1)}%"></span>` +
      ticks +
      bestMarker +
      `<span class="pause-trail-gary" style="left:${(frac * 100).toFixed(1)}%" aria-hidden="true"></span>` +
      `<span class="pause-trail-sun" aria-hidden="true">${SUN_ICON}</span>`;

    const clockMs = Math.round(sim.runTimeMs ?? sim.now);
    if (sprint) {
      const targets = sim.level.sprint;
      const next = targets ? nextSprintMedal(clockMs, targets) : null;
      const zeal = sim.gary.zeal;
      const factor = sim.gary.zealSpeedFactor(sim.now);
      const zealValue = zeal >= 1 ? 'MAX' : `${factor.toFixed(1)}×`;
      let nextValue = '—';
      let nextSub = '';
      if (targets) {
        if (next) {
          nextValue = medalName(next.medal);
          const targetSeconds = next.medal === 'deity'
            ? targets.deitySeconds
            : next.medal === 'gold'
              ? targets.goldSeconds
              : next.medal === 'silver'
                ? targets.silverSeconds
                : targets.bronzeSeconds;
          nextSub = formatSprintTime(targetSeconds * 1000);
        } else {
          nextValue = 'Deity!';
          nextSub = `< ${formatSprintTime(targets.deitySeconds * 1000)}`;
        }
      }
      this.stats.innerHTML =
        statTileHtml('clock', 'Clock', formatSprintTime(clockMs)) +
        statTileHtml('zeal', 'Zeal', zealValue, '', zeal > 0 ? 'warm' : '') +
        statTileHtml('medal', 'Next medal', nextValue, nextSub) +
        statTileHtml('shrines', 'Shrines', String(sim.shrines.length));
    } else {
      const sec = Math.floor(clockMs / 1000);
      const bestSub = sim.bestAlt > sim.altitude + 0.01 ? `best ${Math.round(sim.bestAlt)} m` : '';
      this.stats.innerHTML =
        statTileHtml('altitude', 'Altitude', `${Math.round(sim.altitude)} m`, bestSub) +
        statTileHtml('time', 'Time', `${Math.floor(sec / 60)}m ${sec % 60}s`) +
        statTileHtml('deaths', 'Deaths', String(sim.deaths)) +
        statTileHtml('shrines', 'Shrines', String(sim.shrines.length));
    }

    this.restartBtn.textContent = sprint ? 'Restart sprint' : 'Restart climb';
    if (!this.isTouch) this.restartBtn.dataset.key = formatKeyLabel(s.keybinds.restart);
    this.switchOfficialBtn.hidden = !(sprint && !sim.officialSprint && this.hooks.onSwitchOfficial);
    this.renderPauseHelp(sim, s);
  }

  private renderPauseHelp(sim: Sim, s: Readonly<GameSettings>) {
    const loadout = sim.loadout && sim.loadout.length ? sim.loadout : POWER_META.map((meta) => meta.kind);
    if (this.isTouch) {
      this.pauseHelp.innerHTML =
        `<div class="pause-controls-card is-touch"><div class="pause-touch-help">${touchShortcutHelp(loadout)}</div></div>`;
      return;
    }
    const metas = loadoutMeta(loadout);
    const powers = metas
      .map((meta) => {
        const gesture = meta.gesture === 'drag'
          ? 'Drag'
          : `${powerMousePrefix(meta, s.swapMousePowers, loadout)}${powerKeyHint(meta, s.keybinds, loadout)}`;
        return (
          `<div class="pause-power-chip">` +
          `<span class="pause-power-icon">${meta.icon()}</span>` +
          `<span class="pause-power-copy"><b>${meta.label}</b>` +
          `<span class="pause-power-keys">${keycapsHtml(gesture)}</span></span>` +
          `</div>`
        );
      })
      .join('');
    this.pauseHelp.innerHTML = `<div class="pause-power-row">${powers}</div>`;
  }

  get onTitleScreen() {
    return this.state === 'title' ||
      ((this.state === 'levels' || this.state === 'challenges') &&
        this.returnFromLevels === 'title') ||
      (this.state === 'settings' && this.returnFromSettings === 'title') ||
      (this.state === 'wardrobe' && this.returnFromWardrobe === 'title') ||
      (this.state === 'community' && this.returnFromCommunity === 'title') ||
      (this.state === 'leaderboard' && this.returnFromLeaderboard === 'title');
  }

  get isLoading() {
    return this.state === 'loading';
  }

  get paused() {
    return this.state !== 'running';
  }

  get audioMode(): AudioMode {
    if (this.state === 'summary') return 'summary';
    if (this.onTitleScreen || this.state === 'wardrobe' || this.state === 'community' || this.state === 'leaderboard' || this.state === 'loading') return 'menu';
    if (this.state === 'running' || (this.starting && this.state === 'paused')) return 'climb';
    return 'paused';
  }

  get canRestart() {
    return !this.editorActive &&
      !this.cutsceneActive &&
      !this.starting &&
      this.state !== 'title' &&
      this.state !== 'levels' &&
      this.state !== 'loading' &&
      this.state !== 'settings' &&
      this.state !== 'challenges' &&
      this.state !== 'wardrobe' &&
      this.state !== 'community' &&
      this.state !== 'leaderboard';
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
      this.set('running', true);
      this.editorActive = true;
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

  private async openLoading(levelId: string, selected: Modifiers) {
    if (this.starting) return;
    const resolvedId = resolveLevelId(levelId);
    const entry = getLevel(resolvedId);
    if (!entry) return;
    if (!this.career.isLevelUnlocked(resolvedId)) return;

    const initialMode = this.levels.getMode();
    if (initialMode === 'sprint' && !this.career.isSprintUnlocked(resolvedId)) return;

    this.starting = true;
    this.selected = { ...selected };
    this.levels.setSelectionState({
      levelId: resolvedId,
      ...(initialMode === 'sprint'
        ? { sprintOfficial: isIronGaryOnly(this.selected) }
        : { casualIronGary: Boolean(this.selected.ironGary) }),
    });
    saveLastLevel(resolvedId);
    this.menu.inert = true;
    this.loadingOverlay?.dispose();
    const seq = ++this.loadSeq;

    const activeLoadout = this.getLoadout(resolvedId);
    let LevelLoadingOverlay: (typeof import('./level-loading'))['LevelLoadingOverlay'];
    try {
      ({ LevelLoadingOverlay } = await this.loadLevelLoadingModule());
    } catch (err) {
      if (seq === this.loadSeq) {
        this.menu.inert = false;
        this.starting = false;
        if (this.state !== 'levels') this.set('levels');
      }
      throw err;
    }
    if (seq !== this.loadSeq) return;
    const overlay = new LevelLoadingOverlay(this.container, {
      entry,
      isReducedMotion: () => this.isReducedMotion(),
      mode: initialMode,
      modifiers: { ...this.selected },
      loadout: activeLoadout,
      skinId: this.career.equippedSkin,
      onDeploy: () => {
        if (seq !== this.loadSeq) return;
        this.loadingOverlay = null;
        this.menu.inert = false;
        this.career.markLevelSeen(resolvedId);
        if (
          this.levels.getMode() === 'casual' &&
          isStoryCaseId(resolvedId) &&
          (this.hooks.canRecordStory?.() ?? true)
        ) {
          this.career.recordCaseEntry(resolvedId);
        }
        this.hooks.onCue('start');
        this.hooks.onDeploy?.({ ...this.selected }, resolvedId, this.levels.getMode(), activeLoadout);
        const portrait = touch() && matchMedia('(orientation: portrait)').matches;
        const awayPaused = this.settings.value.autoPause && (document.hidden || !document.hasFocus());
        // Keep `starting` true through the state change so `set()` doesn't emit a spurious 'paper' cue.
        this.set(awayPaused || portrait ? 'menu' : 'running');
        this.starting = false;
      },
      onCancel: () => {
        if (seq !== this.loadSeq) return;
        ++this.loadSeq;
        this.loadingOverlay = null;
        this.menu.inert = false;
        this.starting = false;
        this.returnFromLevels = 'title';
        this.set('levels');
      },
    });
    this.loadingOverlay = overlay;
    this.set('loading');

    try {
      if (this.hooks.onPrepareLevel) {
        await this.hooks.onPrepareLevel(
          { ...this.selected },
          resolvedId,
          (pct, stage) => {
            if (seq === this.loadSeq) overlay.setProgress(pct, stage);
          },
          initialMode,
          activeLoadout,
          () => seq !== this.loadSeq,
        );
      } else {
        this.hooks.onStart?.({ ...this.selected }, resolvedId, initialMode, activeLoadout);
        overlay.setProgress(100);
      }
    } catch (err) {
      if (seq === this.loadSeq) {
        overlay.dispose();
        this.loadingOverlay = null;
        this.menu.inert = false;
        this.starting = false;
        this.returnFromLevels = 'title';
        this.set('levels');
      }
      throw err;
    }

    if (seq !== this.loadSeq) return;
    overlay.setReady();
    this.hooks.onCue('stamp');
  }

  private takeAssignment(levelId: string) {
    const resolved = resolveLevelId(levelId);
    if (!this.career.isLevelUnlocked(resolved)) return;
    this.levels.setSelectionState({ levelId: resolved, clearSwap: true });
    saveLastLevel(resolved);
    this.syncLevelPicker();
    void this.openLoading(resolved, { ...this.selected }).catch((err) => {
      console.error('Failed to open mountain loading screen:', err);
    });
  }

  private start() {
    if (this.starting) return;
    const selectedLevelId = this.levels.getSelectedLevelId();
    if (!this.career.isLevelUnlocked(selectedLevelId)) return;
    if (this.levels.getMode() === 'sprint' && !this.career.isSprintUnlocked(selectedLevelId)) return;
    void this.openLoading(selectedLevelId, { ...this.selected }).catch((err) => {
      console.error('Failed to open mountain loading screen:', err);
    });
  }

  resume(silent = false) {
    this.set('running', silent);
  }

  private syncSummaryActions(sim: Sim, promotions: readonly PromotionEvent[]) {
    const next = nextLevel(sim.level.id);
    const nextUnlocked = Boolean(next && this.career.isLevelUnlocked(next.id));
    const justUnlockedNext = Boolean(next && promotions.some((promo) => promo.unlockedLevelId === next.id));
    const canReplayEnding = sim.level.id === 'mt-audacity' && Boolean(this.hooks.onReplayEnding);
    const isCasualCampaign = sim.mode === 'casual' && !this.activeCommunityCourse && isStoryCaseId(sim.level.id);
    const isFirstCampaignClear = isCasualCampaign && Boolean(this.latestCompletion.isFirstCampaignClear);

    this.summaryTitleBtn.textContent = 'Main menu';
    this.nextLevelBtn.hidden = !nextUnlocked;
    if (next && nextUnlocked) {
      this.nextLevelBtn.textContent = `${justUnlockedNext ? 'Next Case' : 'Next'}: ${next.name}`;
    }
    this.replayEndingBtn.hidden = !canReplayEnding;
    this.againBtn.textContent = sim.mode === 'sprint' ? 'Sprint again' : 'Climb again';
    this.summaryTitleBtn.classList.add('primary');
    this.summaryTitleBtn.classList.toggle('is-homecoming', isFirstCampaignClear);
    this.nextLevelBtn.classList.remove('primary');
    this.againBtn.classList.remove('primary');
    this.firstButton.summary = this.summaryTitleBtn;
  }

  /** Gary just reached the sun: note the climb (and any personal bests) right away, so they count
   *  even if you restart during his celebration. The summary itself comes up with showSummary(). */
  recordClimb(recordEligible: boolean) {
    const sim = this.getSim();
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
        return this.state;
      default:
        return null;
    }
  }

  private isTextEntryTarget(target: EventTarget | null): boolean {
    if (!isTypingTarget(target)) return false;
    const node = target as { tagName?: string; type?: string };
    const isInput =
      (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) ||
      node.tagName?.toUpperCase() === 'INPUT';
    if (isInput && (node.type === 'range' || node.type === 'checkbox' || node.type === 'radio')) {
      return false;
    }
    return true;
  }

  private isInsideArchives(target: EventTarget | null): boolean {
    if (target instanceof Element && target.closest('.first-case')) return true;
    const active = document.activeElement;
    if (active instanceof Element && active.closest('.first-case')) return true;
    return Boolean(document.querySelector?.('dialog.first-case[open]'));
  }

  /** WASD/arrow focus navigation for the visible menu overlay. */
  private onNavKey(event: KeyboardEvent) {
    if (event.target instanceof Element && event.target.closest('.first-case')) return;
    if (this.editorActive || this.cutsceneActive || this.starting || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.settingsPanel.isCapturingKey) return;
    const view = this.menuView();
    if (!view) return;
    const target = event.target;
    if (this.isTextEntryTarget(target)) return;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    const direction = directionForKey(key);
    if (!direction) return;

    // The tab strips handle selection themselves before the spatial navigation fallback.
    if (target instanceof Element && target.closest('.settings-tab') &&
        (direction === 'up' || direction === 'down')) return;
    if (
      target instanceof Element &&
      target.closest('.wardrobe-cat-tab, .wardrobe-power-subtab, .wardrobe-filter-tab') &&
      (key === 'a' || key === 'd' || key === 'arrowleft' || key === 'arrowright')
    ) {
      return;
    }
    if (this.adjustMenuControl(event, view, direction)) return;

    if (view === 'levels' && (direction === 'left' || direction === 'right')) {
      const focused = document.activeElement instanceof Element ? document.activeElement : target;
      if (this.levels.isMapTarget(focused)) {
        event.preventDefault();
        this.levels.stepLevel(direction === 'left' ? -1 : 1);
        return;
      }
    }

    event.preventDefault();
    this.moveMenuFocus(view, direction);
  }

  /** A/D on sliders, toggles and segmented radios adjusts the value instead of moving focus. */
  private adjustMenuControl(event: KeyboardEvent, view: MenuView, direction: NavDirection): boolean {
    if (direction !== 'left' && direction !== 'right') return false;
    const target = event.target;
    if (view === 'challenges') {
      if (target instanceof HTMLInputElement && target.type === 'checkbox') {
        event.preventDefault();
        this.setCheckbox(target, direction === 'right');
        return true;
      }
      return false;
    }
    if (view !== 'settings' || !(target instanceof HTMLElement)) return false;
    if (target instanceof HTMLInputElement && target.type === 'range') {
      event.preventDefault();
      this.nudgeSlider(target, direction === 'right' ? 5 : -5);
      return true;
    }
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      event.preventDefault();
      this.setCheckbox(target, direction === 'right');
      return true;
    }
    const group = target.closest<HTMLElement>('[role="radiogroup"]');
    const radio = target.closest<HTMLButtonElement>('[role="radio"]');
    if (group && radio) {
      event.preventDefault();
      if (!event.repeat) this.stepRadioGroup(group, radio, direction === 'right' ? 1 : -1);
      return true;
    }
    return false;
  }

  private setCheckbox(input: HTMLInputElement, checked: boolean) {
    if (input.checked !== checked) input.click();
  }

  private nudgeSlider(input: HTMLInputElement, deltaPct: number) {
    const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(input.value);
    const next = Math.min(100, Math.max(0, Math.round(current) + deltaPct));
    if (next === current) return;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private stepRadioGroup(group: HTMLElement, current: HTMLButtonElement, step: number) {
    const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
      .filter((radio) => !radio.hidden && !radio.disabled);
    if (!radios.length) return;
    const index = radios.indexOf(current);
    if (index < 0) return;
    const next = radios[(index + step + radios.length) % radios.length];
    next.click();
    next.focus();
  }

  private moveMenuFocus(view: MenuView, direction: NavDirection) {
    const root = this.views[view];
    const fallback = this.firstButton[view];
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !root.contains(active)) {
      fallback.focus();
      return;
    }
    focusInDirection(root, direction, fallback);
  }

  private onKey(event: KeyboardEvent) {
    if (this.isInsideArchives(event.target)) return;
    if (this.editorActive || this.cutsceneActive || this.starting || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.settingsPanel.isCapturingKey) return;
    const target = event.target;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    const isTextInput = this.isTextEntryTarget(target);
    if (!event.repeat && !isTextInput && key === this.settings.value.keybinds.mute) {
      this.settings.toggleMute();
      return;
    }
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
          this.set(this.returnFromCommunity);
        }
        return;
      }
      if (view === 'leaderboard') {
        if (!event.repeat && event.key === 'Escape') {
          event.preventDefault();
          if (this.leaderboard?.cancelHandleEditIfOpen()) return;
          this.set(this.returnFromLeaderboard);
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
    if (this.state === 'settings') this.settingsPanel.onClose();
    if (this.state === 'wardrobe') {
      ++this.wardrobeOpenSeq;
      this.wardrobeFocus = undefined;
      this.wardrobe?.close();
    }
    if (this.state === 'community') {
      ++this.communityOpenSeq;
      this.community?.close();
    }
    if (this.state === 'leaderboard') {
      ++this.leaderboardOpenSeq;
      this.leaderboard?.close();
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
    if (state === 'wardrobe') {
      if (this.wardrobe) {
        this.wardrobe.show(this.lockerEntry, this.wardrobeFocus);
      } else {
        this.openLazyWardrobe();
      }
    }
    if (state === 'community') {
      if (this.community) {
        this.community.show();
      } else {
        this.openLazyCommunity();
      }
    }
    if (state === 'leaderboard') {
      if (this.leaderboard) {
        this.leaderboard.show(this.leaderboardLevelId);
      } else {
        this.openLazyLeaderboard(this.leaderboardLevelId);
      }
    }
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
      this.heading.textContent = view === 'wardrobe' && this.lockerEntry === 'citations' ? 'Career' : HEADINGS[view];
      if (view === 'title') this.heading.innerHTML = titleLogo();
      for (const [name, section] of Object.entries(this.views)) section.hidden = name !== view;
      if (view === 'summary') this.fitSummaryLayout();
      const focusTarget = this.firstButton[view];
      focusTarget.focus({ preventScroll: true });
    }
  }
}

function muteIcon(muted: boolean) {
  const waves = muted
    ? '<path d="M4.5 4.5 19.5 19.5" stroke="#b82920" stroke-width="3"/>'
    : '<path d="M14.5 9.2a3.8 3.8 0 0 1 0 5.6"/><path d="M17.2 6.6a7.4 7.4 0 0 1 0 10.8"/>';
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--ink)" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `<path d="M4 9.5h3.6L12 5.7v12.6L7.6 14.5H4z"/>${waves}</svg>`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

function action(parent: HTMLElement, label: string, run: () => void, primary = false) {
  const button = el('button', primary ? 'pause-action primary' : 'pause-action', parent);
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

const HALO_ICON =
  `<svg viewBox="0 0 24 24" fill="none" stroke="#151930" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">` +
  `<ellipse cx="12" cy="10.5" rx="8" ry="3.4" fill="#ffe680"/>` +
  `<path d="M12 15.2v3.2M9 20.2h6"/></svg>`;

const SUN_ICON =
  `<svg viewBox="0 0 24 24" fill="none" stroke="#151930" stroke-width="2" stroke-linecap="round">` +
  `<circle cx="12" cy="12" r="4.5" fill="#ffc532"/>` +
  `<path d="M12 2.5v2.4M12 19.1v2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>` +
  `</svg>`;

const COMMUNITY_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="currentColor" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<circle cx="24" cy="24" r="16" fill="#ffdf75"/>` +
  `<ellipse cx="24" cy="24" rx="7" ry="16" stroke="#151930" stroke-width="2.4"/>` +
  `<path d="M9 19h30M9 29h30" stroke="#151930" stroke-width="2.4"/>` +
  `</svg>`;

const LEADERBOARD_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#151930" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<path d="M14 10h20v10a10 10 0 0 1-20 0V10Z" fill="#ffd859"/>` +
  `<path d="M14 13H8v4a6 6 0 0 0 6 6M34 13h6v4a6 6 0 0 1-6 6"/>` +
  `<path d="M24 30v7M16 37h16"/>` +
  `<path d="M19 15v5" stroke="#fff9db" stroke-width="2.4"/>` +
  `</svg>`;

const ARCHITECT_ICON =
  `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="currentColor" stroke-width="2.8" ` +
  `stroke-linejoin="round" stroke-linecap="round" fill="none">` +
  `<rect x="6" y="10" width="36" height="28" rx="5" fill="#56c5b6"/>` +
  `<path d="M12 31 20 21l7 5 9-10" stroke="#fff6df" stroke-width="3"/>` +
  `<circle cx="20" cy="21" r="2.6" fill="#ffdb67"/><circle cx="36" cy="16" r="2.6" fill="#ffdb67"/>` +
  `<path d="M13 15h8M13 35h22" stroke="#b3f5d9" stroke-width="2"/>` +
  `</svg>`;

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function keycapsHtml(text: string) {
  return text
    .split(' / ')
    .filter(Boolean)
    .map((part) => `<kbd class="kbd-cap">${part}</kbd>`)
    .join('<span class="kbd-sep">/</span>');
}

function statTileHtml(stat: string, label: string, value: string, sub = '', tone = '') {
  return (
    `<div class="pause-stat${tone ? ` is-${tone}` : ''}" data-stat="${stat}">` +
    `<span class="pause-stat-label">${label}</span>` +
    `<span class="pause-stat-right">` +
    `<b class="pause-stat-value">${value}</b>` +
    (sub ? `<small class="pause-stat-sub">${sub}</small>` : '') +
    `</span>` +
    `</div>`
  );
}

function medalName(medal: SprintMedal) {
  return medal[0].toUpperCase() + medal.slice(1);
}
