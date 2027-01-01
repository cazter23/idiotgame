import { MUSIC, SOUNDTRACK } from './config';
import type { AudioLoader } from './loader';
import type { MusicTrack } from './samples';
import type { FilmMusicSpec } from '../cinematics/types';

interface PlayingTrack {
  track: MusicTrack;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Non-climb tracks (menus, editor, summary, ending) excluded from the climb synth fallback. */
const NON_CLIMB_TRACKS: ReadonlySet<string> = new Set(['menu', 'editor', 'summary', 'ending']);

/**
 * True for any looping mountain climb soundtrack (Sunny Foothills, Mountains 2-6, and future
 * Night Shift / expansion tracks) eligible for the fallback synth loop if MP3 decoding fails.
 */
export function isClimbMusicTrack(track: string): boolean {
  return !NON_CLIMB_TRACKS.has(track) && !track.startsWith('cutscene-');
}

/**
 * Plays the looping menu and climb soundtrack with smooth crossfades, loading each track lazily
 * when first requested and falling back to a synth loop if loading fails.
 */
export class Score {
  private readonly buffers: Partial<Record<MusicTrack, AudioBuffer>> = {};
  private readonly requested = new Set<MusicTrack>();
  private readonly failed = new Set<MusicTrack>();
  private readonly attempts = new Map<MusicTrack, number>();
  private readonly retryAt = new Map<MusicTrack, number>();
  private readonly fading = new Set<PlayingTrack>();
  private desired: MusicTrack | null = null;
  private active?: PlayingTrack;
  private nextNote = 0;
  private step = 0;
  private filmTrack?: MusicTrack;
  private filmLoop = false;
  private filmOrigin = 0;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    private readonly loader: AudioLoader,
  ) {}

  /** Seek a timed film score, crossfade to a looping cutscene bed, or drop to intentional silence. */
  seekFilm(spec: FilmMusicSpec | number | null) {
    if (spec === null) {
      this.filmTrack = undefined;
      this.filmLoop = false;
      this.setTrack(null, 0.15);
      return;
    }
    const resolved: FilmMusicSpec = typeof spec === 'number' ? { track: 'ending', offset: spec, loop: false } : spec;
    if (resolved.loop) {
      this.filmTrack = resolved.track;
      this.filmLoop = true;
      this.setTrack(resolved.track);
      return;
    }
    this.setTrack(null, resolved.fade ?? 0.14);
    this.filmTrack = resolved.track;
    this.filmLoop = false;
    this.filmOrigin = this.context.currentTime - (resolved.offset ?? 0);
    this.setTrack(resolved.track);
  }

  /** Preserve the edit when jumping chapters or waiting for the MP3 to decode. */
  seekEnding(offset: number | null) {
    this.seekFilm(offset);
  }

  setTrack(track: MusicTrack | null, fadeOutSeconds?: number) {
    if (track !== this.filmTrack) {
      this.filmTrack = undefined;
      this.filmLoop = false;
    }
    if (track === this.desired) return;
    this.desired = track;
    if (track === null) {
      if (this.active) this.fadeOut(this.active, fadeOutSeconds ?? SOUNDTRACK.fadeIn);
      this.active = undefined;
      return;
    }
    if (this.active?.track === track) return;
    const isFilmBed = this.filmTrack === track && this.filmLoop;
    const xfade = isFilmBed ? 0.45 : SOUNDTRACK.crossfade;
    const hadActive = Boolean(this.active);
    if (this.active) {
      this.fadeOut(this.active, xfade);
      this.active = undefined;
    }
    const buffer = this.buffers[track];
    if (buffer) {
      this.startTrack(track, buffer, hadActive ? xfade : SOUNDTRACK.fadeIn);
    } else {
      this.ensureTrack(track);
    }
  }

  /** Drives the fallback synth loop only when the climb MP3 could not be loaded or decoded. */
  update(obsessed: boolean) {
    if (!this.desired) return;
    // Retry failed soundtracks lazily after a cooldown (bounded attempts).
    if (this.failed.has(this.desired)) this.ensureTrack(this.desired);
    if (this.filmTrack === this.desired || !isClimbMusicTrack(this.desired) || !this.failed.has(this.desired)) return;
    const { currentTime } = this.context;
    // A backgrounded tab can miss frames. Pick up the phrase without playing missed notes all at once.
    if (this.nextNote < currentTime) this.nextNote = currentTime + MUSIC.lead;
    const tempo = MUSIC.tempo[obsessed ? 1 : 0];
    const eighth = 60 / tempo / 2;
    while (this.nextNote < currentTime + MUSIC.lookahead) {
      const beat = Math.floor(this.step / 2);
      if (this.step % 2 === 0) {
        const melody = MUSIC.melody[beat];
        if (melody !== null) this.note(melody, 'sine', MUSIC.melodyGain, MUSIC.duration.melody);
        if (beat % 4 === 0) this.note(MUSIC.bass[beat / 4], 'triangle', MUSIC.bassGain, MUSIC.duration.bass);
      } else if (obsessed) {
        this.note(MUSIC.chase[beat], 'triangle', MUSIC.chaseGain, MUSIC.duration.chase);
      }
      this.step = (this.step + 1) % (MUSIC.melody.length * 2);
      this.nextNote += eighth;
    }
  }

  private ensureTrack(name: MusicTrack) {
    if (this.requested.has(name)) return;
    const attempts = this.attempts.get(name) ?? 0;
    if (attempts >= SOUNDTRACK.trackMaxAttempts) return;
    const retryAt = this.retryAt.get(name);
    if (retryAt !== undefined && this.context.currentTime < retryAt) return;
    this.requested.add(name);
    this.attempts.set(name, attempts + 1);
    void this.loader.loadTrack(name).then((buffer) => {
      this.requested.delete(name);
      if (!buffer) {
        this.failed.add(name);
        this.retryAt.set(name, this.context.currentTime + SOUNDTRACK.trackRetryCooldown);
        return;
      }
      this.failed.delete(name);
      this.retryAt.delete(name);
      this.buffers[name] = buffer;
      if (this.desired === name && this.active?.track !== name) {
        const hadActive = Boolean(this.active);
        if (this.active) {
          this.fadeOut(this.active, SOUNDTRACK.crossfade);
          this.active = undefined;
        }
        this.startTrack(name, buffer, hadActive ? SOUNDTRACK.crossfade : SOUNDTRACK.fadeIn);
      }
    });
  }

  private startTrack(track: MusicTrack, buffer: AudioBuffer, fadeSeconds: number) {
    const timedFilm = this.filmTrack === track && !this.filmLoop;
    const { start, end } = timedFilm
      ? { start: Math.max(0, this.context.currentTime - this.filmOrigin), end: buffer.duration }
      : trimLoopBounds(buffer, SOUNDTRACK.silenceThreshold);
    if (timedFilm && start >= end) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = !timedFilm;
    source.loopStart = start;
    source.loopEnd = end;

    const gain = this.context.createGain();
    const now = this.context.currentTime;
    const target =
      track === 'menu'
        ? SOUNDTRACK.menuGain
        : track === 'editor'
          ? SOUNDTRACK.editorGain
          : track === 'summary'
            ? SOUNDTRACK.summaryGain
            : track === 'ending'
              ? SOUNDTRACK.endingGain
              : this.filmTrack === track
                ? SOUNDTRACK.cutsceneGain
                : SOUNDTRACK.climbGain;
    const ramp = timedFilm ? 0.06 : fadeSeconds;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(target, now + ramp);

    source.connect(gain).connect(this.output);
    const entry: PlayingTrack = { track, source, gain };
    source.onended = () => {
      this.fading.delete(entry);
      if (this.active === entry) this.active = undefined;
      gain.disconnect();
    };
    source.start(now, start);
    this.active = entry;
  }

  private fadeOut(entry: PlayingTrack, duration: number) {
    this.fading.add(entry);
    const now = this.context.currentTime;
    const param = entry.gain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(0, now + duration);
    try {
      entry.source.stop(now + duration + 0.05);
    } catch {
      // Already stopped.
    }
  }

  private note(midi: number, type: OscillatorType, gain: number, duration: number) {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    const envelope = this.context.createGain();
    const start = this.nextNote;
    const end = start + duration;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + MUSIC.attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope).connect(this.output);
    oscillator.onended = () => envelope.disconnect();
    oscillator.start(start);
    oscillator.stop(end);
  }
}

const loopBoundsCache = new WeakMap<AudioBuffer, { start: number; end: number }>();

/** Finds non-silent start/end points so MP3 encoder padding doesn't leave a gap on loop wrap. Cached per buffer so menu/climb transitions don't rescan full MP3s. */
export function trimLoopBounds(buffer: AudioBuffer, threshold: number) {
  const cached = loopBoundsCache.get(buffer);
  if (cached) return cached;
  const { length, sampleRate, numberOfChannels } = buffer;
  const channels: Float32Array[] = [];
  for (let c = 0; c < numberOfChannels; c++) channels.push(buffer.getChannelData(c));

  let first = 0;
  while (first < length && !channels.some((ch) => Math.abs(ch[first]) > threshold)) first++;
  let last = length - 1;
  while (last > first && !channels.some((ch) => Math.abs(ch[last]) > threshold)) last--;

  const pad = Math.round(sampleRate * 0.01);
  const start = Math.max(0, first - pad) / sampleRate;
  const end = Math.min(length, last + 1 + pad) / sampleRate;
  const bounds = end - start <= 5 ? { start: 0, end: buffer.duration } : { start, end };
  loopBoundsCache.set(buffer, bounds);
  return bounds;
}
