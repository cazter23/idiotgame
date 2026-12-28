import type {
  CinematicChapter,
  CinematicCueDef,
  CinematicFrameState,
  CinematicWaitBeat,
} from './types';

export interface CinematicTimelineSpec {
  readonly duration: number;
  readonly chapters: readonly CinematicChapter[];
  readonly cues: readonly CinematicCueDef[];
  readonly waits?: readonly CinematicWaitBeat[];
}

export interface TimelineCueEvent {
  readonly cue: string;
  readonly kind: 'sfx' | 'music' | 'custom';
  readonly at: number;
  readonly waitId?: string;
  readonly source: 'cue' | 'wait-timeout' | 'wait-respond';
}

/**
 * Pure, frame-rate independent cinematic clock supporting play, pause, resume, speed scaling,
 * chapter jumps, timestamp seeking, frame stepping, one-shot cue dispatch, and interactive waits.
 */
export class CinematicTimeline {
  readonly duration: number;
  readonly chapters: readonly CinematicChapter[];
  readonly cues: readonly CinematicCueDef[];
  readonly waits: readonly CinematicWaitBeat[];

  time = 0;
  paused = false;
  speed = 1;
  private responses: Record<string, number> = {};

  constructor(spec: CinematicTimelineSpec) {
    this.duration = Math.max(0, spec.duration);
    this.chapters = spec.chapters;
    this.cues = [...spec.cues].sort((a, b) => a.at - b.at);
    this.waits = spec.waits ? [...spec.waits] : [];
  }

  get isComplete(): boolean {
    return this.time >= this.duration;
  }

  get chapter(): number {
    let index = 0;
    while (index + 1 < this.chapters.length && this.time >= this.chapters[index + 1].start) {
      index++;
    }
    return index;
  }

  get chapterDef(): CinematicChapter {
    return (
      this.chapters[this.chapter] ?? {
        id: 'default',
        name: 'Scene',
        start: 0,
        end: this.duration,
      }
    );
  }

  get shotIndex(): number {
    const shots = this.chapterDef.shots;
    if (!shots?.length) return 0;
    let index = 0;
    while (index + 1 < shots.length && this.time >= shots[index + 1].start) {
      index++;
    }
    return index;
  }

  get activeWait(): CinematicWaitBeat | null {
    for (const beat of this.waits) {
      if (
        this.time >= beat.start &&
        this.time < beat.timeoutAt &&
        this.responses[beat.id] === undefined
      ) {
        return beat;
      }
    }
    return null;
  }

  get waiting(): boolean {
    return this.activeWait !== null;
  }

  get waitResponses(): Readonly<Record<string, number>> {
    return this.responses;
  }

  getWaitTime(id: string): number {
    const value = this.responses[id];
    return value === undefined ? Infinity : value;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
  }

  togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  setSpeed(rate: number) {
    if (!Number.isFinite(rate) || rate <= 0) return;
    this.speed = Math.min(4, Math.max(0.1, rate));
  }

  /** Jump directly to a chapter start, clearing interactive responses and without firing past cues. */
  seekChapter(index: number) {
    if (!this.chapters.length) {
      this.seekTime(0);
      return;
    }
    const clamped = Math.max(0, Math.min(this.chapters.length - 1, Math.floor(index)));
    this.seekTime(this.chapters[clamped].start);
  }

  /**
   * Jump to an exact timestamp, resetting interactive wait state so revisits replay cleanly
   * and historical one-shot cues are never re-dispatched.
   */
  seekTime(seconds: number) {
    const next = Number.isFinite(seconds) ? Math.max(0, Math.min(this.duration, seconds)) : 0;
    this.time = next;
    this.responses = {};
  }

  /** Single-step forward or backward by `deltaFrames` (at `fps`, default 60 Hz) without firing audio cues. */
  stepFrames(deltaFrames: number, fps = 60) {
    const dt = deltaFrames / Math.max(1, fps);
    const next = Math.max(0, Math.min(this.duration, this.time + dt));
    this.time = next;
    // Clear responses if stepping back before a wait beat so it can be re-inspected.
    for (const beat of this.waits) {
      if (this.time < beat.start || (this.responses[beat.id] !== undefined && this.time < this.responses[beat.id])) {
        delete this.responses[beat.id];
      }
    }
  }

  /** Respond to the currently active interactive wait beat (or a specific wait beat ID). */
  respond(waitId?: string, onEvent?: (event: TimelineCueEvent) => void): CinematicWaitBeat | null {
    const active = waitId
      ? this.waits.find(
          (w) =>
            w.id === waitId &&
            this.time >= w.start &&
            this.time < w.timeoutAt &&
            this.responses[w.id] === undefined,
        ) ?? null
      : this.activeWait;
    if (!active) return null;
    this.responses[active.id] = this.time;
    if (active.actionCue && active.emitOnRespond !== false) {
      onEvent?.({
        cue: active.actionCue,
        kind: 'sfx',
        at: this.time,
        waitId: active.id,
        source: 'wait-respond',
      });
    }
    return active;
  }

  /** Advance the timeline when unpaused and dispatch one-shot cues crossed in `(previous, time]`. */
  tick(rawDeltaSeconds: number, onEvent?: (event: TimelineCueEvent) => void, opts?: { ignorePaused?: boolean }) {
    if (this.paused && !opts?.ignorePaused) return;
    const dt = Math.max(0, Number.isFinite(rawDeltaSeconds) ? rawDeltaSeconds : 0) * this.speed;
    if (dt === 0) return;

    const previous = this.time;
    this.time = Math.min(this.duration, previous + dt);

    for (const def of this.cues) {
      if (previous < def.at && this.time >= def.at) {
        onEvent?.({
          cue: def.cue,
          kind: def.kind ?? 'sfx',
          at: def.at,
          source: 'cue',
        });
      }
    }

    for (const beat of this.waits) {
      if (previous < beat.timeoutAt && this.time >= beat.timeoutAt && this.responses[beat.id] === undefined) {
        this.responses[beat.id] = beat.timeoutAt;
        if (beat.actionCue) {
          onEvent?.({
            cue: beat.actionCue,
            kind: 'sfx',
            at: beat.timeoutAt,
            waitId: beat.id,
            source: 'wait-timeout',
          });
        }
      }
    }
  }

  snapshot(reducedMotion: boolean): CinematicFrameState {
    return {
      time: this.time,
      duration: this.duration,
      chapter: this.chapter,
      chapterDef: this.chapterDef,
      shotIndex: this.shotIndex,
      paused: this.paused,
      speed: this.speed,
      reducedMotion,
      activeWait: this.activeWait,
      waitResponses: { ...this.responses },
    };
  }
}
