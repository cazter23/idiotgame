import { CinematicTimeline, type TimelineCueEvent } from './timeline';
import type {
  CinematicContext,
  CinematicDefinition,
  CinematicFrameState,
  CinematicSceneHandle,
  FilmMusicSpec,
} from './types';

export interface CinematicPlayerHooks {
  canvas: HTMLCanvasElement;
  onMusic: (music: number | FilmMusicSpec | null) => void;
  onStopMusic: () => void;
  onCue: (event: TimelineCueEvent) => void;
  onStateChange?: (state: CinematicFrameState) => void;
  onDismissInput?: (event?: { type?: string; key?: string; pointerId?: number }) => void;
}

export interface CinematicPlayOptions {
  startScene?: number;
  startTime?: number;
  onDone: (skipped: boolean) => void;
  hasNextFilm?: boolean;
  onError?: (err: unknown) => void;
  /** Keep focus restored to caller target when returning (true by default). */
  restoreFocus?: boolean;
}

/** Max real wall-clock delta fed per animation frame so tab switches never jump ahead. */
const MAX_FRAME_DELTA_SEC = 0.1;

/**
 * Reusable full-screen cinematic player overlay.
 * Borrows the shared WebGL canvas via a comment-marker swap and guarantees idempotent restoration
 * of the canvas, focus, listeners, animation loop, and audio even on skip, cancellation, or failure.
 */
export class CinematicPlayer {
  private root?: HTMLElement;
  private textEl?: HTMLElement;
  private veilEl?: HTMLElement;
  private controlsEl?: HTMLElement;
  private promptBtn?: HTMLButtonElement;
  private prevBtn?: HTMLButtonElement;
  private pauseBtn?: HTMLButtonElement;
  private nextBtn?: HTMLButtonElement;
  private skipBtn?: HTMLButtonElement;
  private dots: HTMLButtonElement[] = [];

  private def?: CinematicDefinition<CinematicContext>;
  private ctx?: CinematicContext;
  private timeline?: CinematicTimeline;
  private scene?: CinematicSceneHandle;
  private restoreCanvas?: () => void;
  private previouslyFocused: HTMLElement | null = null;
  private finish?: (skipped: boolean) => void;
  private hasNextFilm = false;
  private failHandler?: (err: unknown) => void;
  private restoreFocusOnClose = true;

  private frame = 0;
  private last = 0;
  private lastInput = 0;
  private previousCaption = '';
  private previousAria = '';
  private previousChapter = -1;
  private previousPaused = false;
  private previousPromptId = '';
  private musicKey = 'init';
  private closed = true;
  private activeSession = 0;

  constructor(private parent: HTMLElement, private hooks: CinematicPlayerHooks) {}

  get isOpen(): boolean {
    return !this.closed && Boolean(this.root);
  }

  get currentScene(): number {
    return this.timeline?.chapter ?? 0;
  }

  get currentTime(): number {
    return this.timeline?.time ?? 0;
  }

  get duration(): number {
    return this.timeline?.duration ?? 0;
  }

  get isPaused(): boolean {
    return Boolean(this.timeline?.paused);
  }

  get speed(): number {
    return this.timeline?.speed ?? 1;
  }

  get activeId(): string | null {
    return this.def?.id ?? null;
  }

  get frameState(): CinematicFrameState | null {
    if (!this.timeline || !this.ctx) return null;
    return this.timeline.snapshot(this.ctx.reducedMotion);
  }

  play<TContext extends CinematicContext>(
    def: CinematicDefinition<TContext>,
    ctx: TContext,
    opts: CinematicPlayOptions,
  ): boolean {
    this.close(false, false);
    const session = ++this.activeSession;
    this.closed = false;
    this.def = def as unknown as CinematicDefinition<CinematicContext>;
    this.ctx = ctx;
    this.finish = opts.onDone;
    this.hasNextFilm = Boolean(opts.hasNextFilm);
    this.failHandler = opts.onError;
    this.restoreFocusOnClose = opts.restoreFocus ?? true;
    this.previousCaption = '';
    this.previousAria = '';
    this.previousChapter = -1;
    this.previousPaused = false;
    this.previousPromptId = '';
    this.musicKey = 'init';

    const active = typeof document !== 'undefined' ? document.activeElement : null;
    this.previouslyFocused =
      active && typeof (active as HTMLElement).focus === 'function' ? (active as HTMLElement) : null;

    const timeline = new CinematicTimeline({
      duration: def.duration,
      chapters: def.chapters,
      cues: def.cues,
      waits: def.waits,
    });
    this.timeline = timeline;

    const root = document.createElement('div');
    root.className =
      'ending-cutscene cinematic-player' +
      (def.rootClass ? ' ' + def.rootClass : '') +
      (ctx.reducedMotion ? ' is-reduced' : '');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', def.ariaLabel ?? def.title);
    root.dataset.cinematicId = def.id;
    root.tabIndex = -1;

    const stage = document.createElement('div');
    stage.className = 'ec-stage';

    const textEl = document.createElement('div');
    textEl.className = 'ec-caption';
    textEl.setAttribute('aria-live', 'polite');

    const promptBtn = document.createElement('button');
    promptBtn.type = 'button';
    promptBtn.className = 'ec-wind ec-wait-btn';
    promptBtn.hidden = true;
    promptBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this.triggerWaitAction();
    });

    const veilEl = document.createElement('div');
    veilEl.className = 'ec-veil';

    stage.append(textEl, promptBtn, veilEl);

    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Film controls');

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'ec-skip-btn';
    skipBtn.innerHTML = this.hasNextFilm ? 'Exit playlist <kbd>Esc</kbd>' : 'Skip <kbd>Esc</kbd>';
    skipBtn.setAttribute('aria-label', this.hasNextFilm ? 'Exit playlist' : 'Skip cinematic');
    skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hooks.onDismissInput?.({ type: 'pointer', pointerId: (e as PointerEvent).pointerId });
      this.skip();
    });

    const barLeft = document.createElement('div');
    barLeft.className = 'ec-controls-left';

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'ec-pause-btn';
    pauseBtn.setAttribute('aria-label', 'Pause cinematic');
    pauseBtn.setAttribute('aria-pressed', 'false');
    pauseBtn.textContent = 'Pause';
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePause();
    });

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'ec-prev-btn';
    prevBtn.setAttribute('aria-label', 'Previous chapter');
    prevBtn.textContent = '‹ Prev';
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.goToScene(this.currentScene - 1);
    });

    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'ec-dots';
    const dots: HTMLButtonElement[] = [];
    for (let i = 0; i < def.chapters.length; i++) {
      const ch = def.chapters[i];
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'ec-dot';
      dot.setAttribute('aria-label', ch.name);
      dot.title = ch.name;
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        this.goToScene(i);
      });
      dotsWrap.appendChild(dot);
      dots.push(dot);
    }

    barLeft.append(pauseBtn, prevBtn, dotsWrap);

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ec-next-btn';
    nextBtn.textContent = def.chapters.length > 1 ? 'Next ›' : 'Finish';
    nextBtn.setAttribute('aria-label', def.chapters.length > 1 ? 'Next chapter' : 'Finish cinematic');
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.advance({ type: 'pointer', pointerId: (e as PointerEvent).pointerId });
    });

    nav.append(skipBtn, barLeft, nextBtn);
    root.append(stage, nav);

    this.root = root;
    this.textEl = textEl;
    this.veilEl = veilEl;
    this.controlsEl = nav;
    this.promptBtn = promptBtn;
    this.skipBtn = skipBtn;
    this.pauseBtn = pauseBtn;
    this.prevBtn = prevBtn;
    this.nextBtn = nextBtn;
    this.dots = dots;

    // Create the isolated 3D/DOM scene BEFORE swapping the shared canvas so load errors fail cleanly.
    let scene: CinematicSceneHandle;
    try {
      scene = this.def.createScene(ctx, stage);
    } catch (err) {
      this.root = undefined;
      this.timeline = undefined;
      this.def = undefined;
      this.ctx = undefined;
      this.closed = true;
      this.fail(err);
      return false;
    }

    this.scene = scene;
    const canvas = this.hooks.canvas;
    const marker = document.createComment('game canvas');
    canvas.replaceWith(marker);
    stage.prepend(canvas);
    this.restoreCanvas = () => {
      if (marker.parentNode) marker.replaceWith(canvas);
    };

    this.parent.appendChild(root);
    this.lastInput = performance.now();
    this.last = this.lastInput;
    root.focus?.({ preventScroll: true });

    root.onpointermove = () => this.showControls();
    root.addEventListener('focusin', () => this.showControls());
    stage.onclick = () => {
      if (this.triggerWaitAction()) return;
      this.showControls();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKey, true);
      window.addEventListener('resize', this.onResize);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }

    if (typeof opts.startTime === 'number' && Number.isFinite(opts.startTime)) {
      this.seekTime(opts.startTime);
    } else {
      this.goToScene(opts.startScene ?? 0);
    }

    if (this.closed || session !== this.activeSession) return false;
    this.frame = requestAnimationFrame(this.update);
    return true;
  }

  /** Jump to a chapter start without replaying past audio cues. */
  goToScene(index: number) {
    if (!this.isOpen || !this.timeline) return;
    this.timeline.seekChapter(index);
    this.showControls();
    if (!this.paint()) return;
    this.syncMusic(true);
    this.emitState();
  }

  /** Seek to an exact timestamp (seconds) without replaying past audio cues. */
  seekTime(seconds: number) {
    if (!this.isOpen || !this.timeline) return;
    this.timeline.seekTime(seconds);
    this.showControls();
    if (!this.paint()) return;
    this.syncMusic(true);
    this.emitState();
  }

  /** Pause timeline advancement and mute/pause cinematic music without losing position. */
  pause() {
    if (!this.isOpen || !this.timeline || this.timeline.paused) return;
    this.timeline.pause();
    this.showControls();
    this.syncMusic(true);
    this.paintControls();
    this.emitState();
  }

  /** Resume timeline advancement and re-sync cinematic music from the current timestamp. */
  resume() {
    if (!this.isOpen || !this.timeline || !this.timeline.paused) return;
    this.timeline.resume();
    this.last = performance.now();
    this.showControls();
    this.syncMusic(true);
    this.paintControls();
    this.emitState();
  }

  togglePause(): boolean {
    if (!this.isOpen || !this.timeline) return false;
    if (this.timeline.paused) this.resume();
    else this.pause();
    return this.timeline.paused;
  }

  setSpeed(rate: number) {
    if (!this.timeline) return;
    this.timeline.setSpeed(rate);
    this.emitState();
  }

  /** Step forward/backward by frames (at 60 Hz) while paused for animation inspection. */
  stepFrames(deltaFrames: number) {
    if (!this.isOpen || !this.timeline) return;
    this.timeline.stepFrames(deltaFrames, 60);
    this.showControls();
    if (!this.paint()) return;
    this.emitState();
  }

  /** Answer an active interactive wait beat (e.g. gentle breeze). */
  triggerWaitAction(): boolean {
    if (!this.isOpen || !this.timeline) return false;
    const resolved = this.timeline.respond(undefined, (event) => this.hooks.onCue(event));
    if (!resolved) return false;
    this.showControls();
    this.paint();
    this.emitState();
    return true;
  }

  advance(dismissEvent?: { type?: string; key?: string; pointerId?: number }) {
    if (!this.isOpen || !this.def) return;
    if (this.currentScene >= this.def.chapters.length - 1) {
      this.hooks.onDismissInput?.(dismissEvent);
      this.close(true, false);
    } else {
      this.goToScene(this.currentScene + 1);
    }
  }

  skip(dismissEvent?: { type?: string; key?: string; pointerId?: number }) {
    if (!this.isOpen) return;
    this.hooks.onDismissInput?.(dismissEvent);
    this.close(true, false, true);
  }

  destroy() {
    this.close(false, false);
  }

  private showControls() {
    this.lastInput = performance.now();
    this.controlsEl?.classList.remove('ec-hide');
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.isOpen || !this.root || !this.controlsEl) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    if (e.key === 'Tab') {
      const buttons = this.navigableButtons();
      if (!buttons.length) return;
      const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = buttons[(idx + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length];
      next?.focus?.();
      e.preventDefault();
      e.stopImmediatePropagation?.();
      return;
    }

    const lower = e.key.toLowerCase();
    if (!['Escape', 'Enter', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && lower !== 'p') return;
    e.preventDefault();
    e.stopImmediatePropagation?.();
    if (e.repeat) return;

    if (e.key === 'Escape') {
      this.skip({ type: 'keydown', key: e.key });
    } else if (lower === 'p') {
      this.togglePause();
    } else if (e.key === 'ArrowLeft') {
      this.goToScene(this.currentScene - 1);
    } else if (e.key === 'ArrowRight') {
      this.advance({ type: 'keydown', key: e.key });
    } else if ((e.key === ' ' || e.key === 'Enter') && this.triggerWaitAction()) {
      // Answered interactive wait beat; do not advance or skip.
    } else if (e.key === 'Enter' && typeof HTMLButtonElement !== 'undefined' && e.target instanceof HTMLButtonElement) {
      e.target.click();
    } else {
      this.advance({ type: 'keydown', key: e.key });
    }
  };

  private navigableButtons(): HTMLButtonElement[] {
    const out: HTMLButtonElement[] = [];
    if (this.promptBtn && !this.promptBtn.hidden) out.push(this.promptBtn);
    if (this.skipBtn) out.push(this.skipBtn);
    if (this.pauseBtn) out.push(this.pauseBtn);
    if (this.prevBtn && !this.prevBtn.disabled) out.push(this.prevBtn);
    for (const dot of this.dots) out.push(dot);
    if (this.nextBtn) out.push(this.nextBtn);
    return out;
  }

  private onVisibility = () => {
    this.last = performance.now();
    this.syncMusic(true);
  };

  private onResize = () => {
    if (!this.isOpen) return;
    this.paint();
  };

  private syncMusic(forceSeek = false) {
    if (!this.timeline || !this.def) return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    let payload: number | FilmMusicSpec | null;
    if (hidden || this.timeline.paused) {
      payload = null;
    } else if (this.def.music) {
      payload = this.def.music(this.timeline.time);
    } else if (this.def.audioOffset) {
      payload = this.def.audioOffset(this.timeline.time);
    } else if (this.def.musicEnd !== undefined && this.timeline.time >= this.def.musicEnd) {
      payload = null;
    } else {
      payload = this.timeline.time;
    }
    const nextKey =
      payload === null
        ? 'stopped'
        : typeof payload === 'number'
          ? 'ending:timed'
          : `${payload.track}:${payload.loop ? 'loop' : 'timed'}`;
    if (!forceSeek && this.musicKey === nextKey) return;
    if (this.musicKey === 'stopped' && nextKey === 'stopped') return;
    if (forceSeek && this.musicKey === nextKey && typeof payload === 'object' && payload?.loop) return;
    this.musicKey = nextKey;
    this.hooks.onMusic(payload);
  }

  private update = (now: number) => {
    if (!this.isOpen || !this.timeline || !this.def) return;
    const session = this.activeSession;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (!hidden) {
      const rawDt = Math.max(0, (now - this.last) / 1000);
      const clampedDt = Math.min(MAX_FRAME_DELTA_SEC, rawDt);
      this.last = now;
      if (!this.timeline.paused) {
        this.timeline.tick(clampedDt, (event) => this.hooks.onCue(event));
        if (this.closed || session !== this.activeSession) return;
        if (this.timeline.isComplete) {
          this.close(true, false);
          return;
        }
        this.syncMusic(false);
      }
      const focusWithin =
        this.controlsEl && typeof this.controlsEl.matches === 'function'
          ? safeMatches(this.controlsEl, ':focus-within')
          : false;
      const shouldKeepControls = this.timeline.paused || this.timeline.waiting || focusWithin;
      if (!shouldKeepControls && now - this.lastInput > 2600) {
        this.controlsEl?.classList.add('ec-hide');
      }
      if (!this.paint()) return;
      this.emitState();
    } else {
      this.last = now;
    }
    if (!this.closed && session === this.activeSession) {
      this.frame = requestAnimationFrame(this.update);
    }
  };

  private paintControls() {
    if (!this.root || !this.def || !this.timeline) return;
    const ch = this.currentScene;
    const paused = this.timeline.paused;
    const wait = this.timeline.activeWait;
    this.root.classList.toggle('ec-waiting', Boolean(wait));
    this.root.classList.toggle('is-paused', paused);

    if (this.previousChapter !== ch) {
      this.previousChapter = ch;
      this.root.dataset.chapter = String(ch);
      this.dots.forEach((dot, i) => dot.classList.toggle('is-active', i === ch));
      if (this.prevBtn) this.prevBtn.disabled = ch <= 0;
      if (this.nextBtn) {
        const isLast = ch >= this.def.chapters.length - 1;
        const nextFilm = isLast && this.hasNextFilm;
        this.nextBtn.textContent = nextFilm ? 'Next film ›' : isLast ? 'Finish' : 'Next ›';
        this.nextBtn.setAttribute('aria-label', nextFilm ? 'Next film' : isLast ? 'Finish cinematic' : 'Next chapter');
      }
    }

    if (this.previousPaused !== paused && this.pauseBtn) {
      this.previousPaused = paused;
      this.pauseBtn.textContent = paused ? 'Resume' : 'Pause';
      this.pauseBtn.setAttribute('aria-label', paused ? 'Resume cinematic' : 'Pause cinematic');
      this.pauseBtn.setAttribute('aria-pressed', String(paused));
    }

    const promptId = wait?.id ?? '';
    if (this.previousPromptId !== promptId && this.promptBtn) {
      this.previousPromptId = promptId;
      if (wait) {
        this.promptBtn.hidden = false;
        this.promptBtn.innerHTML = wait.keyLabel
          ? `${wait.prompt} <kbd>${wait.keyLabel}</kbd>`
          : wait.prompt;
        this.promptBtn.setAttribute('aria-label', wait.prompt);
      } else {
        this.promptBtn.hidden = true;
        this.promptBtn.innerHTML = '';
      }
    }
  }

  private paint(): boolean {
    if (!this.root || !this.def || !this.ctx || !this.timeline || !this.textEl || !this.veilEl) {
      return false;
    }
    const state = this.timeline.snapshot(this.ctx.reducedMotion);
    const captionRaw = this.def.caption(state, this.ctx);
    const html = typeof captionRaw === 'string' ? captionRaw : captionRaw.html;
    const ariaLive = typeof captionRaw === 'string' ? 'polite' : captionRaw.ariaLive ?? 'polite';
    const ariaText = typeof captionRaw === 'string' ? '' : captionRaw.ariaText ?? '';

    if (this.previousCaption !== html) {
      this.previousCaption = html;
      this.textEl.innerHTML = html;
    }
    if (this.textEl.getAttribute('aria-live') !== ariaLive) {
      this.textEl.setAttribute('aria-live', ariaLive);
    }
    if (ariaText !== this.previousAria) {
      this.previousAria = ariaText;
      if (ariaText) this.textEl.setAttribute('aria-label', ariaText);
      else this.textEl.removeAttribute('aria-label');
    }

    this.paintControls();

    const opacity = this.def.veilOpacity ? Math.max(0, Math.min(1, this.def.veilOpacity(state))) : 0;
    this.veilEl.style.opacity = String(opacity);

    try {
      this.scene?.draw(state);
      return true;
    } catch (err) {
      this.fail(err);
      return false;
    }
  }

  private emitState() {
    if (!this.timeline || !this.ctx || !this.hooks.onStateChange) return;
    this.hooks.onStateChange(this.timeline.snapshot(this.ctx.reducedMotion));
  }

  private fail(err: unknown) {
    console.error('[CinematicPlayer] Playback failed:', err);
    const handler = this.failHandler;
    this.close(false, true);
    if (handler) handler(err);
  }

  private close(notify: boolean, failed: boolean, skipped = false) {
    if (this.closed && !this.root) return;
    this.closed = true;
    this.activeSession++;
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKey, true);
      window.removeEventListener('resize', this.onResize);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    try {
      this.restoreCanvas?.();
    } catch (err) {
      console.error('[CinematicPlayer] Failed to restore canvas:', err);
    }
    this.restoreCanvas = undefined;
    try {
      this.scene?.dispose();
    } catch (err) {
      console.error('[CinematicPlayer] Failed to dispose scene:', err);
    }
    this.scene = undefined;
    this.root?.remove();
    this.root = undefined;
    this.textEl = undefined;
    this.veilEl = undefined;
    this.controlsEl = undefined;
    this.promptBtn = undefined;
    this.prevBtn = undefined;
    this.pauseBtn = undefined;
    this.nextBtn = undefined;
    this.skipBtn = undefined;
    this.dots = [];
    this.musicKey = 'init';

    try {
      this.hooks.onStopMusic();
    } catch (err) {
      console.error('[CinematicPlayer] Failed to stop music:', err);
    }

    const done = this.finish;
    this.finish = undefined;
    this.failHandler = undefined;
    const prevFocus = this.previouslyFocused;
    this.previouslyFocused = null;

    if (this.restoreFocusOnClose && prevFocus && !failed && typeof prevFocus.focus === 'function') {
      try {
        prevFocus.focus({ preventScroll: true });
      } catch {
        // Element may have been detached during playback.
      }
    }

    this.def = undefined;
    this.ctx = undefined;
    this.timeline = undefined;

    if (notify) done?.(skipped);
  }
}

function safeMatches(el: HTMLElement, selector: string): boolean {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
}
