import type { LevelDef } from '../sim/level';
import type { SharedAudioContext } from './context';
import {
  clipsForLevel,
  fetchClipBuffer,
  fetchTrackBuffer,
  TIER1_CLIPS,
  type Clip,
  type MusicTrack,
} from './samples';

export interface AudioLoaderOptions {
  fetchClip?: (name: Clip) => Promise<ArrayBuffer | null>;
  fetchTrack?: (name: MusicTrack) => Promise<ArrayBuffer | null>;
  /** Maximum concurrent clip fetches during active Tier 1 / Tier 2 loading. */
  maxConcurrent?: number;
  /** Maximum concurrent clip fetches for low-priority idle background batches. */
  idleConcurrency?: number;
  /** Scheduler for pacing low-priority idle batches (defaults to requestIdleCallback / setTimeout). */
  scheduleIdle?: (fn: () => void) => void;
}

const DEFAULT_MAX_CONCURRENT = 6;
const DEFAULT_IDLE_CONCURRENCY = 2;

function defaultScheduleIdle(fn: () => void) {
  const win = typeof globalThis !== 'undefined'
    ? (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    : undefined;
  if (typeof win?.requestIdleCallback === 'function') {
    win.requestIdleCallback(fn, { timeout: 600 });
  } else {
    setTimeout(fn, 24);
  }
}

/**
 * Tiered lazy audio fetcher & shared decoder cache.
 *
 * - Tier 1 (boot/title): Menu clips + minimal core SFX only (~13 tiny clips).
 * - Tier 2 (climb start / level switch): Core gameplay SFX, footsteps, voice & active-mountain
 *   hazard banks in small concurrent batches, plus summit fanfare in idle batches.
 * - Music tracks are fetched lazily on demand when `Score.setTrack()` requests them.
 * - Every clip is fetched and decoded at most once and shared across `MenuAudio` and `AudioMixer`.
 */
export class AudioLoader {
  private readonly fetchClip: (name: Clip) => Promise<ArrayBuffer | null>;
  private readonly fetchTrack: (name: MusicTrack) => Promise<ArrayBuffer | null>;
  private readonly maxConcurrent: number;
  private readonly idleConcurrency: number;
  private readonly scheduleIdle: (fn: () => void) => void;

  private readonly raw = new Map<Clip, ArrayBuffer>();
  private readonly buffers = new Map<Clip, AudioBuffer>();
  private readonly fetched = new Set<Clip>();
  private readonly failed = new Set<Clip>();
  private readonly queuedHigh = new Set<Clip>();
  private readonly queuedLow = new Set<Clip>();
  private readonly highQueue: Clip[] = [];
  private readonly lowQueue: Clip[] = [];
  private readonly waiters = new Map<Clip, Set<(buf: AudioBuffer | undefined) => void>>();

  private readonly trackPromises = new Map<MusicTrack, Promise<AudioBuffer | null>>();

  private activeFetches = 0;
  private idleScheduled = false;
  private tier1Started = false;
  private readonly startedLevels = new Set<string>();

  constructor(
    private readonly sharedContext: SharedAudioContext,
    options: AudioLoaderOptions = {},
  ) {
    this.fetchClip = options.fetchClip ?? fetchClipBuffer;
    this.fetchTrack = options.fetchTrack ?? fetchTrackBuffer;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? DEFAULT_MAX_CONCURRENT);
    this.idleConcurrency = Math.max(1, options.idleConcurrency ?? DEFAULT_IDLE_CONCURRENCY);
    this.scheduleIdle = options.scheduleIdle ?? defaultScheduleIdle;

    this.sharedContext.onReady((ctx) => {
      this.decodePendingRaw(ctx);
    });
  }

  /** Number of unique clips for which a fetch has been initiated. */
  get fetchedCount(): number {
    return this.fetched.size;
  }

  /** Number of unique clips decoded into playable `AudioBuffer`s. */
  get decodedCount(): number {
    return this.buffers.size;
  }

  hasFetched(clip: Clip): boolean {
    return this.fetched.has(clip);
  }

  isLoaded(clip: Clip): boolean {
    return this.buffers.has(clip);
  }

  /** Synchronous O(1) lookup for gameplay cues (graceful no-op when a clip is still decoding). */
  get(clip: Clip): AudioBuffer | undefined {
    return this.buffers.get(clip);
  }

  /** Tier 1 (boot/title): Menu clips + minimal core SFX only. */
  startTier1() {
    if (this.tier1Started) return;
    this.tier1Started = true;
    this.enqueue(TIER1_CLIPS, 'high');
    this.drain();
  }

  /** Tier 2 (climb start / level change): Core gameplay SFX + active-mountain hazard banks in batches. */
  startTier2(level?: LevelDef) {
    const key = level?.id ?? '__core__';
    if (this.startedLevels.has(key)) return;
    this.startedLevels.add(key);
    const { priority, idle } = clipsForLevel(level);
    this.enqueue(priority, 'high');
    this.enqueue(idle, 'low');
    this.drain();
  }

  /** Moves urgently needed clips to the front of the active fetch queue without blocking callers. */
  prioritize(clips: readonly Clip[]) {
    let added = false;
    for (let i = clips.length - 1; i >= 0; i--) {
      const clip = clips[i];
      if (this.buffers.has(clip) || this.fetched.has(clip)) continue;
      if (this.queuedLow.delete(clip)) {
        const idx = this.lowQueue.indexOf(clip);
        if (idx >= 0) this.lowQueue.splice(idx, 1);
      }
      if (this.queuedHigh.has(clip)) {
        const idx = this.highQueue.indexOf(clip);
        if (idx > 0) {
          this.highQueue.splice(idx, 1);
          this.highQueue.unshift(clip);
        }
      } else {
        this.queuedHigh.add(clip);
        this.highQueue.unshift(clip);
        added = true;
      }
    }
    if (added || this.highQueue.length > 0) this.drain();
  }

  /** Resolves when `clip` is decoded (or `undefined` if loading/decoding fails). */
  load(clip: Clip): Promise<AudioBuffer | undefined> {
    const ready = this.buffers.get(clip);
    if (ready) return Promise.resolve(ready);
    if (this.failed.has(clip)) return Promise.resolve(undefined);

    const promise = new Promise<AudioBuffer | undefined>((resolve) => {
      let set = this.waiters.get(clip);
      if (!set) {
        set = new Set();
        this.waiters.set(clip, set);
      }
      set.add(resolve);
    });

    if (this.raw.has(clip)) {
      const ctx = this.sharedContext.current;
      if (ctx) void this.decodeOne(ctx, clip);
    } else if (!this.fetched.has(clip)) {
      this.prioritize([clip]);
    }
    return promise;
  }

  /** Lazily fetches and decodes a soundtrack MP3 only when `Score` actually requests it. */
  loadTrack(track: MusicTrack): Promise<AudioBuffer | null> {
    const existing = this.trackPromises.get(track);
    if (existing) return existing;
    const ctx = this.sharedContext.current;
    if (!ctx) return Promise.resolve(null);

    const promise = (async () => {
      let data: ArrayBuffer | null = null;
      try {
        data = await this.fetchTrack(track);
      } catch (error) {
        console.warn(`Could not fetch soundtrack "${track}".`, error);
        return null;
      }
      if (!data) return null;
      try {
        return await ctx.decodeAudioData(data.slice(0));
      } catch (error) {
        console.warn(`Could not decode soundtrack "${track}".`, error);
        return null;
      }
    })();
    this.trackPromises.set(track, promise);
    // Failed fetches/decodes must not poison the cache for the rest of the session; the caller can retry.
    void promise.then((buffer) => {
      if (!buffer && this.trackPromises.get(track) === promise) this.trackPromises.delete(track);
    });
    return promise;
  }

  private enqueue(clips: readonly Clip[], lane: 'high' | 'low') {
    for (const clip of clips) {
      if (this.buffers.has(clip) || this.fetched.has(clip)) continue;
      if (lane === 'high') {
        if (this.queuedHigh.has(clip)) continue;
        if (this.queuedLow.delete(clip)) {
          const idx = this.lowQueue.indexOf(clip);
          if (idx >= 0) this.lowQueue.splice(idx, 1);
        }
        this.queuedHigh.add(clip);
        this.highQueue.push(clip);
      } else {
        if (this.queuedHigh.has(clip) || this.queuedLow.has(clip)) continue;
        this.queuedLow.add(clip);
        this.lowQueue.push(clip);
      }
    }
  }

  private drain() {
    while (this.activeFetches < this.maxConcurrent && this.highQueue.length > 0) {
      const clip = this.highQueue.shift()!;
      this.queuedHigh.delete(clip);
      this.startFetch(clip);
    }
    if (this.highQueue.length === 0 && this.lowQueue.length > 0 && !this.idleScheduled) {
      this.idleScheduled = true;
      this.scheduleIdle(() => {
        this.idleScheduled = false;
        this.drainIdle();
      });
    }
  }

  private drainIdle() {
    while (this.activeFetches < this.idleConcurrency && this.highQueue.length === 0 && this.lowQueue.length > 0) {
      const clip = this.lowQueue.shift()!;
      this.queuedLow.delete(clip);
      this.startFetch(clip);
    }
    if (this.highQueue.length > 0) {
      this.drain();
    } else if (this.lowQueue.length > 0 && this.activeFetches === 0 && !this.idleScheduled) {
      this.idleScheduled = true;
      this.scheduleIdle(() => {
        this.idleScheduled = false;
        this.drainIdle();
      });
    }
  }

  private startFetch(clip: Clip) {
    if (this.fetched.has(clip) || this.buffers.has(clip)) return;
    this.fetched.add(clip);
    this.activeFetches++;
    void this.fetchClip(clip)
      .then(async (data) => {
        if (!data) {
          this.failed.add(clip);
          this.resolveWaiters(clip, undefined);
          return;
        }
        const ctx = this.sharedContext.current;
        if (ctx) {
          await this.decodeData(ctx, clip, data);
        } else {
          // Hold tiny Tier 1 raw bytes until the first user gesture unlocks the shared AudioContext.
          this.raw.set(clip, data);
        }
      })
      .finally(() => {
        this.activeFetches--;
        this.drain();
      });
  }

  private decodePendingRaw(ctx: AudioContext) {
    for (const clip of [...this.raw.keys()]) {
      void this.decodeOne(ctx, clip);
    }
  }

  private async decodeOne(ctx: AudioContext, clip: Clip) {
    const data = this.raw.get(clip);
    if (!data) return;
    this.raw.delete(clip);
    await this.decodeData(ctx, clip, data);
  }

  private async decodeData(ctx: AudioContext, clip: Clip, data: ArrayBuffer) {
    if (this.buffers.has(clip)) {
      this.resolveWaiters(clip, this.buffers.get(clip));
      return;
    }
    try {
      const decoded = await ctx.decodeAudioData(data.slice(0));
      this.buffers.set(clip, decoded);
      this.resolveWaiters(clip, decoded);
    } catch (error) {
      console.warn(`Could not decode audio clip "${clip}".`, error);
      this.failed.add(clip);
      this.resolveWaiters(clip, undefined);
    }
  }

  private resolveWaiters(clip: Clip, buffer: AudioBuffer | undefined) {
    const set = this.waiters.get(clip);
    if (!set) return;
    this.waiters.delete(clip);
    for (const resolve of set) resolve(buffer);
  }
}
