import { evaluateFilmEligibility, type FilmEligibilityDecision } from './eligibility';
import { InputReleaseGuard } from './input-guard';
import { CinematicPlayer, type CinematicPlayerHooks } from './player';
import { CinematicRegistry } from './registry';
import type {
  CinematicContext,
  CinematicDefinition,
  CinematicFrameState,
  CinematicId,
  CinematicKind,
} from './types';
import type { FilmPlaybackMode } from '../ui/settings';

export type PresentationOwner = 'none' | 'film' | 'ceremony';

export interface StoryDirectorHooks {
  player: Omit<CinematicPlayerHooks, 'onDismissInput'>;
  getFilmMode: () => FilmPlaybackMode;
  getHandledFilms: () => readonly string[];
  onFilmHandled?: (filmId: string, skipped?: boolean) => void;
  setCutsceneActive: (active: boolean) => void;
  suspendGameplay: () => void;
  resumeGameplay: () => void;
  onFilmError?: (filmId: CinematicId, kind: CinematicKind, err: unknown) => void;
  onStateChange?: (state: CinematicFrameState | null) => void;
}

export interface PlayFilmOptions<TContext extends CinematicContext = CinematicContext> {
  kind: CinematicKind;
  context: TContext;
  startScene?: number;
  startTime?: number;
  /** Called once when playback finishes or is skipped. */
  onDone?: () => void;
  onSkip?: () => void;
  /** Called once when an in-flight playback is aborted by `cancelAll()`. */
  onCancel?: () => void;
  hasNextFilm?: boolean;
  /** Optional override when preparation or rendering fails. */
  onError?: (err: unknown) => void;
  /** Force skipping playback restoration of prior focus (e.g. when opening Results right after). */
  restoreFocus?: boolean;
  /** Whether the active climb is a legitimate casual campaign run. */
  isCasualCampaign?: boolean;
  isEligible?: boolean;
  isQuickRestart?: boolean;
}

/**
 * Central presentation coordinator ensuring only one sequence (film or ceremony) owns the
 * canvas, audio mode, focus, and input at a time. Guards against double completion, stale async
 * preparation callbacks, rapid navigation, and boundary key/pointer bleed-through.
 */
export class StoryDirector {
  readonly registry = new CinematicRegistry();
  readonly player: CinematicPlayer;
  readonly inputGuard = new InputReleaseGuard();

  private owner: PresentationOwner = 'none';
  private activeKind: CinematicKind | null = null;
  private activeFilmId: CinematicId | null = null;
  private activeSession = 0;
  private preparingAbort: AbortController | null = null;
  private prepVeil: HTMLElement | null = null;
  private activeCeremonyCleanup: (() => void) | null = null;
  private activeCancel: (() => void) | null = null;
  private listeners = new Set<(state: CinematicFrameState | null) => void>();

  constructor(private readonly parent: HTMLElement, private readonly hooks: StoryDirectorHooks) {
    this.inputGuard.attach();
    this.player = new CinematicPlayer(parent, {
      ...hooks.player,
      onDismissInput: (event) => this.inputGuard.arm(event),
      onStateChange: (state) => {
        this.hooks.onStateChange?.(state);
        for (const fn of this.listeners) fn(state);
      },
    });
  }

  get currentOwner(): PresentationOwner {
    return this.owner;
  }

  get isFilmOpen(): boolean {
    return this.owner === 'film' && this.player.isOpen;
  }

  get isBusy(): boolean {
    return this.owner !== 'none' || this.preparingAbort !== null;
  }

  get currentFilmId(): CinematicId | null {
    return this.activeFilmId;
  }

  get currentKind(): CinematicKind | null {
    return this.activeKind;
  }

  subscribeState(listener: (state: CinematicFrameState | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Pure eligibility check backed by Settings filmMode + CareerStore handledFilms. */
  checkEligibility(
    filmId: CinematicId,
    opts: {
      isCasualCampaign?: boolean;
      isEligible?: boolean;
      isQuickRestart?: boolean;
      isReplay?: boolean;
      isPreview?: boolean;
    } = {},
  ): FilmEligibilityDecision {
    return evaluateFilmEligibility({
      filmMode: this.hooks.getFilmMode(),
      filmId,
      implemented: this.registry.has(filmId),
      isCasualCampaign: Boolean(opts.isCasualCampaign),
      isEligible: Boolean(opts.isEligible),
      handledFilms: this.hooks.getHandledFilms(),
      isQuickRestart: opts.isQuickRestart,
      isReplay: opts.isReplay,
      isPreview: opts.isPreview,
    });
  }

  /**
   * Play a registered cinematic by stable ID with async preparation, cancellation safety,
   * and kind-specific failure recovery:
   * - opening failure -> safely enters gameplay
   * - closing failure -> safely invokes onDone (proceeding to ceremony/results)
   * - preview/replay failure -> safely restores prior state
   */
  async playById(filmId: CinematicId, opts: PlayFilmOptions): Promise<boolean> {
    const existing = this.registry.get(filmId);
    if (existing) {
      return this.playDefinition(existing, opts);
    }
    if (!this.registry.has(filmId)) {
      this.cancelAll();
      const err = new Error(`Cinematic '${filmId}' is not registered.`);
      this.handleFailure(filmId, opts.kind, err, opts.onDone, opts.onError);
      return false;
    }
    return this.playLazy(filmId, () => this.registry.resolve(filmId), opts);
  }

  /**
   * Claim director ownership immediately, display the prep veil, and dynamically resolve a cinematic
   * definition before launching so mid-load cancellations (`cancelAll`) cannot race with playback.
   */
  async playLazy<TContext extends CinematicContext>(
    filmId: CinematicId,
    load: () => Promise<CinematicDefinition<TContext> | undefined>,
    opts: PlayFilmOptions<TContext>,
  ): Promise<boolean> {
    const isReplay = opts.kind === 'replay';
    const isPreview = opts.kind === 'preview';
    if (!isReplay && !isPreview) {
      const decision = evaluateFilmEligibility({
        filmMode: this.hooks.getFilmMode(),
        filmId,
        implemented: true,
        isCasualCampaign: opts.isCasualCampaign ?? true,
        isEligible: opts.isEligible ?? true,
        handledFilms: this.hooks.getHandledFilms(),
        isQuickRestart: opts.isQuickRestart,
        isReplay: false,
        isPreview: false,
      });
      if (!decision.play) {
        if (decision.markHandledOnSkip) this.hooks.onFilmHandled?.(filmId);
        opts.onDone?.();
        return false;
      }
    }

    this.cancelAll();
    const session = ++this.activeSession;
    this.owner = 'film';
    this.activeKind = opts.kind;
    this.activeFilmId = filmId;
    this.activeCancel = opts.onCancel ?? null;
    this.hooks.setCutsceneActive(true);
    this.hooks.suspendGameplay();
    this.showPrepVeil();

    let def: CinematicDefinition<TContext> | undefined;
    try {
      def = await load();
    } catch (err) {
      if (session !== this.activeSession) return false;
      this.handleFailure(filmId, opts.kind, err, opts.onDone, opts.onError);
      return false;
    }
    if (session !== this.activeSession) return false;
    if (!def) {
      const err = new Error(`Cinematic '${filmId}' is not registered.`);
      this.handleFailure(filmId, opts.kind, err, opts.onDone, opts.onError);
      return false;
    }
    return this.launchDefinition(session, def, opts, isReplay, isPreview);
  }

  /** Play an explicit CinematicDefinition (used by reference ending & isolated tests). */
  async playDefinition<TContext extends CinematicContext>(
    def: CinematicDefinition<TContext>,
    opts: PlayFilmOptions<TContext>,
  ): Promise<boolean> {
    const isReplay = opts.kind === 'replay';
    const isPreview = opts.kind === 'preview';

    if (!isReplay && !isPreview) {
      const decision = evaluateFilmEligibility({
        filmMode: this.hooks.getFilmMode(),
        filmId: def.id,
        implemented: true,
        isCasualCampaign: opts.isCasualCampaign ?? true,
        isEligible: opts.isEligible ?? true,
        handledFilms: this.hooks.getHandledFilms(),
        isQuickRestart: opts.isQuickRestart,
        isReplay: false,
        isPreview: false,
      });
      if (!decision.play) {
        if (decision.markHandledOnSkip) this.hooks.onFilmHandled?.(def.id);
        opts.onDone?.();
        return false;
      }
    }

    this.cancelAll();
    const session = ++this.activeSession;
    this.owner = 'film';
    this.activeKind = opts.kind;
    this.activeFilmId = def.id;
    this.activeCancel = opts.onCancel ?? null;

    this.hooks.setCutsceneActive(true);
    this.hooks.suspendGameplay();

    return this.launchDefinition(session, def, opts, isReplay, isPreview);
  }

  private async launchDefinition<TContext extends CinematicContext>(
    session: number,
    def: CinematicDefinition<TContext>,
    opts: PlayFilmOptions<TContext>,
    isReplay: boolean,
    isPreview: boolean,
  ): Promise<boolean> {
    let abort: AbortController | null = null;
    if (def.prepare) {
      abort = new AbortController();
      this.preparingAbort = abort;
      this.showPrepVeil();
      try {
        await def.prepare(opts.context, abort.signal);
      } catch (err) {
        if (session !== this.activeSession || abort.signal.aborted) return false;
        this.preparingAbort = null;
        this.hidePrepVeil();
        this.handleFailure(def.id, opts.kind, err, opts.onDone, opts.onError);
        return false;
      }
      if (session !== this.activeSession || abort.signal.aborted) return false;
      this.preparingAbort = null;
    }

    const markAndComplete = (skipped: boolean) => {
      if (session !== this.activeSession) return;
      this.activeCancel = null;
      this.releaseOwnership();
      if (!isPreview && !isReplay) {
        this.hooks.onFilmHandled?.(def.id, skipped);
      }
      this.notifyState(null);
      (skipped ? opts.onSkip ?? opts.onDone : opts.onDone)?.();
    };

    const started = this.player.play(def, opts.context, {
      startScene: opts.startScene,
      startTime: opts.startTime,
      restoreFocus: opts.restoreFocus ?? (opts.kind === 'preview' || opts.kind === 'replay'),
      onDone: markAndComplete,
      hasNextFilm: opts.hasNextFilm,
      onError: (err) => {
        if (session !== this.activeSession) return;
        this.handleFailure(def.id, opts.kind, err, opts.onDone, opts.onError);
      },
    });
    this.hidePrepVeil();

    if (!started && session === this.activeSession && this.owner === 'film') {
      // onError already invoked synchronously by player.play when createScene throws.
      return false;
    }
    return started;
  }

  /**
   * Claim exclusive ownership for a promotion ceremony so it cannot overlap a running film.
   * Returns a release callback to invoke when the ceremony completes or is aborted.
   */
  beginCeremony(cancelPrevious: () => void): () => void {
    this.cancelAll();
    const session = ++this.activeSession;
    this.owner = 'ceremony';
    this.activeKind = null;
    this.activeFilmId = null;
    this.activeCeremonyCleanup = cancelPrevious;
    this.hooks.setCutsceneActive(true);
    this.hooks.suspendGameplay();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (session !== this.activeSession) return;
      this.activeCeremonyCleanup = null;
      this.inputGuard.arm();
      this.releaseOwnership();
    };
  }

  /** Cancel any in-flight preparation, film, or ceremony immediately without firing completion callbacks. */
  cancelAll() {
    this.activeSession++;
    const cancel = this.activeCancel;
    this.activeCancel = null;
    const wasPreparing = this.preparingAbort !== null || (this.owner === 'film' && !this.player.isOpen);
    if (this.preparingAbort) {
      this.preparingAbort.abort();
      this.preparingAbort = null;
    }
    this.hidePrepVeil();
    if (wasPreparing) {
      try {
        this.hooks.player.onStopMusic();
      } catch {
        // Best-effort cleanup if preparation was aborted before the player mounted.
      }
    }
    if (this.player.isOpen) {
      this.player.destroy();
    }
    if (this.activeCeremonyCleanup) {
      const cleanup = this.activeCeremonyCleanup;
      this.activeCeremonyCleanup = null;
      cleanup();
    }
    if (this.owner !== 'none') {
      this.releaseOwnership();
      this.notifyState(null);
    }
    if (cancel) {
      try {
        cancel();
      } catch (err) {
        console.error('[StoryDirector] Cancel handler failed:', err);
      }
    }
  }

  dispose() {
    this.cancelAll();
    this.inputGuard.detach();
    this.listeners.clear();
  }

  private releaseOwnership() {
    this.owner = 'none';
    this.activeKind = null;
    this.activeFilmId = null;
    this.hooks.setCutsceneActive(false);
    this.hooks.resumeGameplay();
  }

  private notifyState(state: CinematicFrameState | null) {
    this.hooks.onStateChange?.(state);
    for (const fn of this.listeners) fn(state);
  }

  private showPrepVeil() {
    if (this.prepVeil || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const veil = document.createElement('div');
    veil.className = 'ec-prep-veil';
    veil.setAttribute('aria-hidden', 'true');
    Object.assign(veil.style, {
      position: 'absolute',
      inset: '0',
      zIndex: '29',
      background: '#100e20',
      pointerEvents: 'auto',
    });
    this.parent.appendChild(veil);
    this.prepVeil = veil;
  }

  private hidePrepVeil() {
    this.prepVeil?.remove();
    this.prepVeil = null;
  }

  private handleFailure(
    filmId: CinematicId,
    kind: CinematicKind,
    err: unknown,
    onDone?: () => void,
    onError?: (err: unknown) => void,
  ) {
    console.error(`[StoryDirector] Cinematic '${filmId}' (${kind}) failed:`, err);
    this.activeCancel = null;
    this.hidePrepVeil();
    try {
      this.hooks.player.onStopMusic();
    } catch {
      // Ensure failed async preparation never leaves endingPlaying stuck on.
    }
    this.releaseOwnership();
    this.notifyState(null);
    this.hooks.onFilmError?.(filmId, kind, err);
    if (onError) {
      onError(err);
    } else if (kind === 'closing') {
      // Closing films must still advance into the promotion ceremony or results summary.
      onDone?.();
    } else if (kind === 'preview' || kind === 'replay') {
      onDone?.();
    }
    // Opening failures simply resume gameplay cleanly (releaseOwnership already ran).
  }
}
