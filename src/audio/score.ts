import { MUSIC, SOUNDTRACK } from './config';
import type { AudioLoader } from './loader';
import type { MusicTrack } from './samples';

interface PlayingTrack {
  track: MusicTrack;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Plays the looping menu and climb soundtrack with smooth crossfades, loading each track lazily
 * when first requested and falling back to a synth loop if loading fails.
 */
export class Score {
  private readonly buffers: Partial<Record<MusicTrack, AudioBuffer>> = {};
  private readonly requested = new Set<MusicTrack>();
  private readonly failed = new Set<MusicTrack>();
  private readonly fading = new Set<PlayingTrack>();
  private desired: MusicTrack | null = null;
  private active?: PlayingTrack;
  private nextNote = 0;
  private step = 0;
  private endingOrigin = 0;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    private readonly loader: AudioLoader,
  ) {}

  /** Preserve the edit when jumping chapters or waiting for the MP3 to decode. */
  seekEnding(offset: number | null) {
    this.setTrack(null, 0.18);
    if (offset === null) return;
    this.endingOrigin = this.context.currentTime - offset;
    this.setTrack('ending');
  }

  setTrack(track: MusicTrack | null, fadeOutSeconds?: number) {
    if (track === this.desired) return;
    this.desired = track;
    if (track === null) {
      if (this.active) this.fadeOut(this.active, fadeOutSeconds ?? SOUNDTRACK.fadeIn);
      this.active = undefined;
      return;
    }
    if (this.active?.track === track) return;
    const hadActive = Boolean(this.active);
    if (this.active) {
      this.fadeOut(this.active, SOUNDTRACK.crossfade);
      this.active = undefined;
    }
    const buffer = this.buffers[track];
    if (buffer) {
      this.startTrack(track, buffer, hadActive ? SOUNDTRACK.crossfade : SOUNDTRACK.fadeIn);
    } else {
      this.ensureTrack(track);
    }
  }

  /** Drives the fallback synth loop only when the climb MP3 could not be loaded or decoded. */
  update(obsessed: boolean) {
    if (this.desired !== 'climb' || !this.failed.has('climb')) return;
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
    this.requested.add(name);
    void this.loader.loadTrack(name).then((buffer) => {
      if (!buffer) {
        this.failed.add(name);
        return;
      }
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
    const film = track === 'ending';
    const { start, end } = film
      ? { start: Math.max(0, this.context.currentTime - this.endingOrigin), end: buffer.duration }
      : trimLoopBounds(buffer, SOUNDTRACK.silenceThreshold);
    if (film && start >= end) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = !film;
    source.loopStart = start;
    source.loopEnd = end;

    const gain = this.context.createGain();
    const now = this.context.currentTime;
    const target =
      track === 'menu'
        ? SOUNDTRACK.menuGain
        : track === 'summary'
          ? SOUNDTRACK.summaryGain
          : track === 'ending'
            ? SOUNDTRACK.endingGain
            : SOUNDTRACK.climbGain;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(target, now + fadeSeconds);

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

/** Finds non-silent start/end points so MP3 encoder padding doesn't leave a gap on loop wrap. */
function trimLoopBounds(buffer: AudioBuffer, threshold: number) {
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
  if (end - start <= 5) return { start: 0, end: buffer.duration };
  return { start, end };
}
