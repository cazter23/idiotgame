import type { CommunityView } from '../../community/community-view';
import type {
  BoulderSkinId,
  ChronoSkinId,
  EarthSkinId,
  NimbusSkinId,
  TetherSkinId,
} from '../../sim/citations';
import type { CosmeticPreviewPayload } from '../../sim/cosmetic-slots';
import { getLevel, resolveLevelId } from '../../sim/level';
import { isIronGaryOnly } from '../../sim/modifiers';
import type { GameMode } from '../../sim/level';
import type { PowerKind } from '../../sim/powers';
import type { CoopLaunchSetup } from '../coop-input';
import type { LevelLoadingLocalMp } from '../level-loading';
import type { Modifiers } from '../../sim/sim';
import { isStoryCaseId } from '../../sim/story-state';
import type { LockerFocusTarget } from '../campaign-cta';
import type { CareerStore } from '../career-store';
import type { LevelsView } from '../levels-view';
import type { RunSummary } from '../run-summary';
import type { SettingsStore } from '../settings';
import type { SprintLeaderboardView } from '../sprint-leaderboard-view';
import type { WardrobeView, PowerSkinSubtab } from '../wardrobe-view';
import { action, el, type PauseHooks, type PauseState } from './pause-dom';

export interface PauseLazyHost {
  container: HTMLElement;
  menu: HTMLElement;
  career: CareerStore;
  settings: SettingsStore;
  hooks: PauseHooks;
  levels: LevelsView;
  getSummary: () => RunSummary;
  getState: () => PauseState;
  setState: (state: PauseState) => void;
  getStarting: () => boolean;
  setStarting: (starting: boolean) => void;
  getSelected: () => Modifiers;
  setSelected: (selected: Modifiers) => void;
  getLoadout: (levelId?: string) => readonly PowerKind[];
  isReducedMotion: () => boolean;
  saveLastLevel: (levelId: string) => void;
  setFirstButton: (view: 'wardrobe' | 'community' | 'leaderboard', button: HTMLButtonElement) => void;
  onWardrobeBack: () => void;
  onCommunityBack: () => void;
  onLeaderboardBack: () => void;
  getLockerEntry: () => 'gary' | 'citations';
  getWardrobeFocus: () => LockerFocusTarget | undefined;
  isWardrobeOnTitle: () => boolean;
  startOfficialSprintFromLeaderboard: (levelId: string) => void;
  setReturnFromLevels: (from: 'menu' | 'title') => void;
}

const touch = () => matchMedia('(pointer: coarse)').matches;

function buildLocalMpLoading(coopSetup: CoopLaunchSetup): LevelLoadingLocalMp {
  if (coopSetup.auditorShift) {
    const quick = coopSetup.auditorShift.shiftLength === 'quick';
    return {
      kind: 'auditor',
      modeLabel: "The Auditor's Shift",
      detailLabel: quick ? 'Quick Shift · 2 Rounds' : 'Full Mountain · 2 Rounds',
      quoteLabel: 'AUDIT DIVISION:',
      quoteText: 'form 27b is stamped and the cardboard hug signs are freshly taped.',
      loadLines: [
        'Printing Form 27B…',
        'Taping cardboard hug signs…',
        'Calibrating Audit Budget…',
      ],
    };
  }
  if (coopSetup.friendMode) {
    const quick = coopSetup.friendMode.shiftLength === 'quick';
    return {
      kind: 'friend',
      modeLabel: 'Keep Your Friend Alive',
      detailLabel: quick ? 'Quick Shift · 2 Rounds' : 'Full Mountain · 2 Rounds',
      quoteLabel: 'PLAYABLE GARY:',
      quoteText: 'i promise i will run straight at the first bear i see.',
      loadLines: [
        'Lacing sabotage boots…',
        'Warming up hug lunge…',
        'Checking Guardian reflexes…',
      ],
    };
  }
  if (coopSetup.doubleBooking) {
    const quick = coopSetup.doubleBooking.shiftLength === 'quick';
    return {
      kind: 'double-booking',
      modeLabel: 'Double Booking',
      detailLabel: quick ? 'Quick Shift · 1v1 Race' : 'Full Mountain · 1v1 Race',
      quoteLabel: 'GARY & GARY:',
      quoteText: 'clerical error approved. two mortals booked on the exact same slope.',
      loadLines: [
        'Issuing second beanie…',
        'Assigning dual halos…',
        'Separating Faith bars…',
      ],
    };
  }
  const split = coopSetup.coop?.ruleset === 'split';
  return {
    kind: 'committee',
    modeLabel: 'Committee of Gods',
    detailLabel: split ? 'Split Powers' : 'Shared Custody',
    quoteLabel: 'HEAVEN HR:',
    quoteText: 'two junior gods, one doomed mortal. please sign the joint liability waiver.',
    loadLines: [
      'Assigning dual halos…',
      'Filing joint custody waiver…',
      'Briefing co-op gods…',
    ],
  };
}

export class PauseLazy {
  readonly wardrobeHost: HTMLElement;
  readonly communityHost: HTMLElement;
  readonly leaderboardHost: HTMLElement;
  readonly wardrobePlaceholderBack: HTMLButtonElement;
  readonly communityPlaceholderBack: HTMLButtonElement;
  readonly leaderboardPlaceholderBack: HTMLButtonElement;

  private readonly host: PauseLazyHost;
  private loadingOverlay: import('../level-loading').LevelLoadingOverlay | null = null;
  private levelLoadingModPromise: Promise<typeof import('../level-loading')> | null = null;
  private loadSeq = 0;
  private wardrobe: WardrobeView | null = null;
  private wardrobeModPromise: Promise<typeof import('../wardrobe-view')> | null = null;
  private wardrobeInitPromise: Promise<WardrobeView> | null = null;
  private wardrobeOpenSeq = 0;
  private community: CommunityView | null = null;
  private communityModPromise: Promise<typeof import('../../community/community-view')> | null = null;
  private communityInitPromise: Promise<CommunityView> | null = null;
  private communityOpenSeq = 0;
  private leaderboard: SprintLeaderboardView | null = null;
  private leaderboardModPromise: Promise<typeof import('../sprint-leaderboard-view')> | null = null;
  private leaderboardInitPromise: Promise<SprintLeaderboardView> | null = null;
  private leaderboardOpenSeq = 0;
  private leaderboardLevelId: string;

  constructor(host: PauseLazyHost, panel: HTMLElement) {
    this.host = host;
    this.wardrobeHost = el('div', 'wardrobe-view', panel);
    this.wardrobePlaceholderBack = this.renderWardrobePlaceholder();
    this.communityHost = el('div', 'community-view', panel);
    this.communityPlaceholderBack = this.renderCommunityPlaceholder();
    this.leaderboardHost = el('div', 'sprint-leaderboard-view', panel);
    this.leaderboardLevelId = host.levels.getSelectedLevelId();
    this.leaderboardPlaceholderBack = this.renderLeaderboardPlaceholder();
  }

  private renderWardrobePlaceholder(failed = false): HTMLButtonElement {
    this.wardrobeHost.replaceChildren();
    const head = el('div', 'wardrobe-head', this.wardrobeHost);
    const back = action(head, 'Back', () => this.host.onWardrobeBack());
    const status = el('p', 'pause-note', this.wardrobeHost);
    status.textContent = failed ? 'Couldn’t load Locker.' : 'Loading Locker…';
    if (failed) {
      action(this.wardrobeHost, 'Retry', () => this.openLazyWardrobe());
    }
    return back;
  }

  openLazyWardrobe() {
    const seq = ++this.wardrobeOpenSeq;
    this.host.setFirstButton('wardrobe', this.renderWardrobePlaceholder(false));
    void this.ensureWardrobe().then(
      (view) => {
        if (this.host.getState() === 'wardrobe' && seq === this.wardrobeOpenSeq && !view.isOpen) {
          view.show(this.host.getLockerEntry(), this.host.getWardrobeFocus());
          view.backButton.focus({ preventScroll: true });
        }
      },
      () => {
        if (this.host.getState() === 'wardrobe' && seq === this.wardrobeOpenSeq && !this.wardrobe) {
          const back = this.renderWardrobePlaceholder(true);
          this.host.setFirstButton('wardrobe', back);
          back.focus({ preventScroll: true });
        }
      },
    );
  }

  loadWardrobeModule(): Promise<typeof import('../wardrobe-view')> {
    if (!this.wardrobeModPromise) {
      this.wardrobeModPromise = import('../wardrobe-view').catch((err) => {
        this.wardrobeModPromise = null;
        throw err;
      });
    }
    return this.wardrobeModPromise;
  }

  loadLevelLoadingModule(): Promise<typeof import('../level-loading')> {
    if (!this.levelLoadingModPromise) {
      this.levelLoadingModPromise = import('../level-loading').catch((err) => {
        this.levelLoadingModPromise = null;
        throw err;
      });
    }
    return this.levelLoadingModPromise;
  }

  private renderCommunityPlaceholder(failed = false): HTMLButtonElement {
    this.communityHost.replaceChildren();
    const head = el('div', 'comm-head', this.communityHost);
    const back = action(head, 'Back', () => this.host.onCommunityBack());
    const status = el('p', 'pause-note', this.communityHost);
    status.textContent = failed ? 'Couldn’t load Community Board.' : 'Loading Community Board…';
    if (failed) {
      action(this.communityHost, 'Retry', () => this.openLazyCommunity());
    }
    return back;
  }

  loadCommunityModule(): Promise<typeof import('../../community/community-view')> {
    if (!this.communityModPromise) {
      this.communityModPromise = import('../../community/community-view').catch((err) => {
        this.communityModPromise = null;
        throw err;
      });
    }
    return this.communityModPromise;
  }

  ensureCommunity(): Promise<CommunityView> {
    if (this.community) return Promise.resolve(this.community);
    if (!this.communityInitPromise) {
      this.communityInitPromise = this.loadCommunityModule().then(({ CommunityView }) => {
        this.communityHost.replaceChildren();
        const view = new CommunityView(this.communityHost, {
          onBack: () => this.host.onCommunityBack(),
          onPlayCourse: async (course) => {
            if (this.host.hooks.onPlayCommunityCourse) {
              await this.host.hooks.onPlayCommunityCourse(course);
            }
          },
          onRemixCourse: (course) => {
            this.host.hooks.onRemixCommunityCourse?.(course);
          },
          onCreateCourse: () => {
            this.host.hooks.onOpenEditor?.();
          },
          onCue: (cue) => this.host.hooks.onCue(cue),
        });
        this.community = view;
        this.host.setFirstButton('community', view.backButton);
        return view;
      }).catch((err) => {
        this.communityInitPromise = null;
        throw err;
      });
    }
    return this.communityInitPromise;
  }

  openLazyCommunity() {
    const seq = ++this.communityOpenSeq;
    this.host.setFirstButton('community', this.renderCommunityPlaceholder(false));
    void this.ensureCommunity().then(
      (view) => {
        if (this.host.getState() === 'community' && seq === this.communityOpenSeq && !view.isOpen) {
          view.show();
          view.backButton.focus({ preventScroll: true });
        }
      },
      () => {
        if (this.host.getState() === 'community' && seq === this.communityOpenSeq && !this.community) {
          const back = this.renderCommunityPlaceholder(true);
          this.host.setFirstButton('community', back);
          back.focus({ preventScroll: true });
        }
      },
    );
  }

  private renderLeaderboardPlaceholder(failed = false): HTMLButtonElement {
    this.leaderboardHost.replaceChildren();
    const head = el('div', 'sl-head', this.leaderboardHost);
    const back = action(head, '← Back', () => this.host.onLeaderboardBack());
    const status = el('p', 'pause-note', this.leaderboardHost);
    status.textContent = failed ? 'Couldn’t load Sprint Leaderboards.' : 'Loading Sprint Leaderboards…';
    if (failed) {
      action(this.leaderboardHost, 'Retry', () => this.openLazyLeaderboard(this.leaderboardLevelId));
    }
    return back;
  }

  loadLeaderboardModule(): Promise<typeof import('../sprint-leaderboard-view')> {
    if (!this.leaderboardModPromise) {
      this.leaderboardModPromise = import('../sprint-leaderboard-view').catch((err) => {
        this.leaderboardModPromise = null;
        throw err;
      });
    }
    return this.leaderboardModPromise;
  }

  ensureLeaderboard(): Promise<SprintLeaderboardView> {
    if (this.leaderboard) return Promise.resolve(this.leaderboard);
    if (!this.leaderboardInitPromise) {
      this.leaderboardInitPromise = this.loadLeaderboardModule().then(({ SprintLeaderboardView: View }) => {
        this.leaderboardHost.replaceChildren();
        const summary = this.host.getSummary();
        const view = new View(this.leaderboardHost, {
          onBack: () => this.host.onLeaderboardBack(),
          onSprintMountain: (levelId) => this.host.startOfficialSprintFromLeaderboard(levelId),
          getSprintBest: (levelId) => summary.getSprintBest(levelId),
          isLevelUnlocked: (levelId) => this.host.career.isLevelUnlocked(levelId),
          isSprintUnlocked: (levelId) => this.host.career.isSprintUnlocked(levelId),
          onCue: (cue) => this.host.hooks.onCue(cue),
        });
        this.leaderboard = view;
        this.host.setFirstButton('leaderboard', view.backButton);
        return view;
      }).catch((err) => {
        this.leaderboardInitPromise = null;
        throw err;
      });
    }
    return this.leaderboardInitPromise;
  }

  openLazyLeaderboard(levelId: string) {
    this.leaderboardLevelId = levelId;
    const seq = ++this.leaderboardOpenSeq;
    this.host.setFirstButton('leaderboard', this.renderLeaderboardPlaceholder(false));
    void this.ensureLeaderboard().then(
      (view) => {
        if (this.host.getState() === 'leaderboard' && seq === this.leaderboardOpenSeq && !view.isOpen) {
          view.show(this.leaderboardLevelId);
          view.backButton.focus({ preventScroll: true });
        }
      },
      () => {
        if (this.host.getState() === 'leaderboard' && seq === this.leaderboardOpenSeq && !this.leaderboard) {
          const back = this.renderLeaderboardPlaceholder(true);
          this.host.setFirstButton('leaderboard', back);
          back.focus({ preventScroll: true });
        }
      },
    );
  }

  setLeaderboardLevelId(levelId: string) {
    this.leaderboardLevelId = levelId;
  }

  showWardrobe() {
    if (this.wardrobe) {
      this.wardrobe.show(this.host.getLockerEntry(), this.host.getWardrobeFocus());
    } else {
      this.openLazyWardrobe();
    }
  }

  leaveWardrobe(clearFocus: () => void) {
    ++this.wardrobeOpenSeq;
    clearFocus();
    this.wardrobe?.close();
  }

  showCommunity() {
    if (this.community) {
      this.community.show();
    } else {
      this.openLazyCommunity();
    }
  }

  leaveCommunity() {
    ++this.communityOpenSeq;
    this.community?.close();
  }

  showLeaderboard() {
    if (this.leaderboard) {
      this.leaderboard.show(this.leaderboardLevelId);
    } else {
      this.openLazyLeaderboard(this.leaderboardLevelId);
    }
  }

  leaveLeaderboard() {
    ++this.leaderboardOpenSeq;
    this.leaderboard?.close();
  }

  cancelLeaderboardEdit(): boolean {
    return Boolean(this.leaderboard?.cancelHandleEditIfOpen());
  }

  dismissCommunitySubModal(): boolean {
    return Boolean(this.community?.dismissSubModal());
  }

  private forwardPreview(preview: CosmeticPreviewPayload & { active: boolean; triggerAnim?: boolean }) {
    if (this.host.hooks.onPreviewCosmetic) {
      this.host.hooks.onPreviewCosmetic(preview);
      return;
    }
    if (preview.slot === 'gary') {
      this.host.hooks.onPreviewSkin?.(preview.id, preview.active);
    }
  }

  ensureWardrobe(): Promise<WardrobeView> {
    if (this.wardrobe) return Promise.resolve(this.wardrobe);
    if (!this.wardrobeInitPromise) {
      this.wardrobeInitPromise = this.loadWardrobeModule().then(({ WardrobeView }) => {
        this.wardrobeHost.replaceChildren();
        const hooks = this.host.hooks;
        const view = new WardrobeView(this.wardrobeHost, this.host.career, {
          stageHost: this.host.menu,
          onOutfit: hooks.onOutfit,
          onShowcase: hooks.onShowcase,
          onPreviewCosmetic: (preview) => this.forwardPreview(preview),
          onBack: () => this.host.onWardrobeBack(),
          getSprintRecords: () => this.host.getSummary().getAllSprintBests(),
          getPersonalBests: () => ({
            casual: this.host.getSummary().getAllBests(),
            sprint: this.host.getSummary().getAllSprintBests(),
          }),
          onCue: (cue) => hooks.onCue(cue),
          prefersReducedMotion: () => this.host.isReducedMotion(),
          hasStage: () => this.host.isWardrobeOnTitle(),
          onCelebrate: (kind) => {
            if (this.host.isWardrobeOnTitle()) hooks.onCelebrateLocker?.(kind);
          },
          onPoseGary: () => {
            if (this.host.isWardrobeOnTitle()) hooks.onPoseGary?.();
          },
          onTestPowerFx: (fxId) => {
            if (this.host.isWardrobeOnTitle()) hooks.onTestPowerFx?.(fxId);
          },
          onTestPowerSkin: (subtab, skinId) => {
            if (this.host.isWardrobeOnTitle()) {
              hooks.onTestPowerSkin?.(
                subtab as Exclude<PowerSkinSubtab, 'gust'>,
                skinId as EarthSkinId | BoulderSkinId | NimbusSkinId | TetherSkinId | ChronoSkinId,
              );
            }
          },
          onPrestigeHighlight: (active) => {
            if (this.host.isWardrobeOnTitle() || !active) hooks.onPrestigeHighlight?.(active);
          },
        });
        this.wardrobe = view;
        this.host.setFirstButton('wardrobe', view.backButton);
        return view;
      }).catch((err) => {
        this.wardrobeInitPromise = null;
        throw err;
      });
    }
    return this.wardrobeInitPromise;
  }

  async openLoading(
    levelId: string,
    selected: Modifiers,
    coopSetup?: CoopLaunchSetup,
    coopLoadout?: readonly PowerKind[],
  ) {
    if (this.host.getStarting()) return;
    const resolvedId = resolveLevelId(levelId);
    const entry = getLevel(resolvedId);
    if (!entry) return;
    if (!this.host.career.isLevelUnlocked(resolvedId)) return;

    const isCoop = Boolean(coopSetup);
    const initialMode: GameMode = isCoop ? 'casual' : this.host.levels.getMode();
    if (!isCoop && initialMode === 'sprint' && !this.host.career.isSprintUnlocked(resolvedId)) return;

    this.host.setStarting(true);
    if (!isCoop) {
      this.host.setSelected({ ...selected });
      this.host.levels.setSelectionState({
        levelId: resolvedId,
        ...(initialMode === 'sprint'
          ? { sprintOfficial: isIronGaryOnly(this.host.getSelected()) }
          : { casualIronGary: Boolean(this.host.getSelected().ironGary) }),
      });
      this.host.saveLastLevel(resolvedId);
    }
    this.host.menu.inert = true;
    this.loadingOverlay?.dispose();
    const seq = ++this.loadSeq;

    const activeLoadout = isCoop
      ? [...(coopLoadout ?? this.host.getLoadout(resolvedId))]
      : this.host.getLoadout(resolvedId);
    let LevelLoadingOverlay: (typeof import('../level-loading'))['LevelLoadingOverlay'];
    try {
      ({ LevelLoadingOverlay } = await this.loadLevelLoadingModule());
    } catch (err) {
      if (seq === this.loadSeq) {
        this.host.menu.inert = false;
        this.host.setStarting(false);
        if (this.host.getState() !== 'levels') this.host.setState('levels');
      }
      throw err;
    }
    if (seq !== this.loadSeq) return;
    const overlay = new LevelLoadingOverlay(this.host.container, {
      entry,
      isReducedMotion: () => this.host.isReducedMotion(),
      mode: initialMode,
      modifiers: isCoop ? {} : { ...this.host.getSelected() },
      loadout: activeLoadout,
      skinId: this.host.career.equippedSkin,
      ...(coopSetup ? { localMp: buildLocalMpLoading(coopSetup) } : {}),
      onDeploy: () => {
        if (seq !== this.loadSeq) return;
        this.loadingOverlay = null;
        this.host.menu.inert = false;
        if (!isCoop) {
          this.host.career.markLevelSeen(resolvedId);
          if (
            this.host.levels.getMode() === 'casual' &&
            isStoryCaseId(resolvedId) &&
            (this.host.hooks.canRecordStory?.() ?? true)
          ) {
            this.host.career.recordCaseEntry(resolvedId);
          }
        }
        this.host.hooks.onCue('start');
        if (isCoop) {
          this.host.hooks.onCoopInput?.(coopSetup!.input);
          this.host.hooks.onDeploy?.({}, resolvedId, 'casual', activeLoadout, coopSetup);
        } else {
          this.host.hooks.onCoopInput?.(null);
          this.host.hooks.onDeploy?.({ ...this.host.getSelected() }, resolvedId, this.host.levels.getMode(), activeLoadout);
        }
        const portrait = touch() && matchMedia('(orientation: portrait)').matches;
        const awayPaused = this.host.settings.value.autoPause && (document.hidden || !document.hasFocus());
        // Keep `starting` true through the state change so `set()` doesn't emit a spurious 'paper' cue.
        this.host.setState(awayPaused || portrait ? 'menu' : 'running');
        this.host.setStarting(false);
      },
      onCancel: () => {
        if (seq !== this.loadSeq) return;
        ++this.loadSeq;
        this.loadingOverlay = null;
        this.host.menu.inert = false;
        this.host.setStarting(false);
        if (isCoop) {
          this.host.hooks.onCoopInput?.(null);
          this.host.setState('coop');
          return;
        }
        this.host.setReturnFromLevels('title');
        this.host.setState('levels');
      },
    });
    this.loadingOverlay = overlay;
    this.host.setState('loading');

    try {
      if (this.host.hooks.onPrepareLevel) {
        await this.host.hooks.onPrepareLevel(
          { ...this.host.getSelected() },
          resolvedId,
          (pct, stage) => {
            if (seq === this.loadSeq) overlay.setProgress(pct, stage);
          },
          initialMode,
          activeLoadout,
          () => seq !== this.loadSeq,
          coopSetup,
        );
      } else {
        this.host.hooks.onStart?.({ ...this.host.getSelected() }, resolvedId, initialMode, activeLoadout, coopSetup);
        overlay.setProgress(100);
      }
    } catch (err) {
      if (seq === this.loadSeq) {
        overlay.dispose();
        this.loadingOverlay = null;
        this.host.menu.inert = false;
        this.host.setStarting(false);
        if (isCoop) {
          this.host.hooks.onCoopInput?.(null);
          this.host.setState('coop');
        } else {
          this.host.setReturnFromLevels('title');
          this.host.setState('levels');
        }
      }
      throw err;
    }

    if (seq !== this.loadSeq) return;
    overlay.setReady();
    this.host.hooks.onCue('stamp');
  }
}
