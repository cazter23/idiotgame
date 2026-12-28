import type { SpeechCue } from '../sim/gary';
import type { Sim, SimEvent } from '../sim/sim';
import { GARY_VOICE, MIX, VOICE } from './config';
import type { AudioLoader } from './loader';
import type { Clip } from './samples';
import { playBuffer, stopSources, VariantPicker, type CueOptions } from './playback';

/** Voice channel priority so Gary never speaks or grunts over himself. */
export type VoicePriority = 0 | 1 | 2 | 3;
export const PRI_BABBLE: VoicePriority = 0;
export const PRI_GRUNT: VoicePriority = 1;
export const PRI_LINE: VoicePriority = 2;
export const PRI_MAJOR: VoicePriority = 3;

export const GARY_HUH: readonly Clip[] = ['garyHuh1', 'garyHuh2', 'garyHuh3', 'garyOoh', 'garyOoh2', 'garyOoh3'];
export const GARY_OOH: readonly Clip[] = ['garyOoh', 'garyOoh2', 'garyOoh3'];
export const GARY_HOP: readonly Clip[] = ['garyHop1', 'garyHop2'];
export const GARY_JUMP: readonly Clip[] = ['garyJump1', 'garyJump2'];
export const GARY_DIVE: readonly Clip[] = ['garyDive1', 'garyDive2'];
export const GARY_WHOA: readonly Clip[] = ['garyWhoa1', 'garyWhoa2'];
export const GARY_DAZED: readonly Clip[] = ['garyDazed', 'garyDazed2'];
export const GARY_STARTLED: readonly Clip[] = ['garyStartled', 'garyStartled2'];
export const GARY_OOF: readonly Clip[] = ['garyOof1', 'garyOof2'];
export const GARY_OW: readonly Clip[] = ['garyOw1', 'garyOw2'];
export const GARY_AWW: readonly Clip[] = ['garyAww', 'garyAww2', 'garyAww3'];
export const GARY_THANKS: readonly Clip[] = ['garyThanks1', 'garyThanks2', 'garyThanks3'];
export const GARY_MIRACLE: readonly Clip[] = ['garyMiracle', 'garyMiracle2', 'garyMiracle3'];
export const GARY_RESPAWN: readonly Clip[] = ['garyRespawn1', 'garyRespawn2', 'garyRespawn3'];
export const GARY_WIN: readonly Clip[] = ['garyWin', 'garyWin2'];

/**
 * Owns Gary's single-voice channel: spoken reaction voicelines, physical grunts, and vowel
 * syllable babble driven directly by `garySpeak` semantic cues (never matching `LINES.*` text).
 */
export class VoiceController {
  private readonly active = new Set<AudioBufferSourceNode>();
  private readonly picker = new VariantPicker();
  private sim?: Sim;
  private priority: VoicePriority = PRI_BABBLE;
  private suppressBabbleUntil = -Infinity;

  constructor(
    private readonly context: AudioContext,
    private readonly bus: AudioNode,
    private readonly loader: AudioLoader,
  ) {}

  reset(sim: Sim) {
    this.stop();
    this.sim = sim;
    this.suppressBabbleUntil = -Infinity;
  }

  stop() {
    stopSources(this.active);
    this.priority = PRI_BABBLE;
  }

  /** Stops syllable babble once its speech bubble expires (never interrupts spoken voicelines mid-word). */
  update(sim: Sim) {
    const speech = sim.gary.speech;
    const visible = speech.until > sim.now && Boolean(speech.text);
    if (!visible && this.priority === PRI_BABBLE && this.active.size > 0) {
      this.stop();
    }
  }

  /** The film can also play from the menu without a live simulation. */
  filmLine(clip: Clip) {
    const buffer = this.loader.get(clip);
    if (!buffer) return;
    this.stop();
    playBuffer(this.context, this.bus, buffer, GARY_VOICE.lineGain, 1, this.context.currentTime, 0, this.active);
  }

  /** Handles a `garySpeak` SimEvent using its explicit semantic cue. */
  onSpeak(sim: Sim, event: Extract<SimEvent, { type: 'garySpeak' }>) {
    const clip = this.clipForCue(event.cue);
    if (clip === 'skip') return;
    if (clip) {
      const gain = event.cue === 'miracleAgain' ? GARY_VOICE.lineGain * 0.9 : GARY_VOICE.lineGain;
      this.speak(sim, clip, gain, PRI_LINE);
      return;
    }
    this.babble(sim, event.text, event.ms / 1000);
  }

  /** Plays a single spoken voiceline or grunt on Gary's dedicated voice channel with priority control. */
  speak(sim: Sim, name: Clip, gain: number, priority: VoicePriority, opts: CueOptions = {}) {
    if (gain <= 0) return;
    if (this.active.size > 0 && this.priority > priority) return;
    if (priority >= PRI_LINE) {
      this.suppressBabbleUntil = Math.max(this.suppressBabbleUntil, sim.now + GARY_VOICE.babbleSuppressMs);
    }
    const baseRate = opts.rate ?? 1;
    const spread = opts.jitter ?? GARY_VOICE.jitter;
    const rate = spread > 0 ? baseRate * (1 + (Math.random() * 2 - 1) * spread) : baseRate;
    const pan = opts.pan ?? 0;
    const delay = opts.delay ?? 0;

    const ready = this.loader.get(name);
    if (ready) {
      this.startVoiceline(sim, ready, gain, rate, pan, delay, priority);
      return;
    }

    // Non-critical grunts gracefully no-op while prioritizing the clip for next time.
    if (priority <= PRI_GRUNT) {
      this.loader.prioritize([name]);
      return;
    }

    const at = performance.now();
    void this.loader.load(name).then((buffer) => {
      if (!buffer || sim !== this.sim || this.context.state !== 'running' || performance.now() - at > MIX.maxCueDelayMs) {
        return;
      }
      this.startVoiceline(sim, buffer, gain, rate, pan, delay, priority);
    });
  }

  private clipForCue(cue: SpeechCue): Clip | 'skip' | null {
    switch (cue) {
      case 'notice':
      case 'lure':
      case 'respawn':
      case 'miracle':
      case 'win':
        // Already voiced by their dedicated state/event cues.
        return 'skip';
      case 'miracleAgain':
        return this.picker.pick('gary-thanks', GARY_THANKS);
      case 'startled':
        return this.picker.pick('gary-startled', GARY_STARTLED);
      case 'aww':
        return this.picker.pick('gary-aww', GARY_AWW);
      case 'far':
        return this.picker.pick('gary-huh', GARY_HUH);
      case 'thanks':
        return this.picker.pick('gary-thanks', GARY_THANKS);
      case 'dive':
        return this.picker.pick('gary-dive', GARY_DIVE);
      case 'jump':
        return this.picker.pick('gary-jump', GARY_JUMP);
      case 'scrambled':
        return this.picker.pick('gary-whoa', GARY_WHOA);
      case 'babble':
        return null;
    }
  }

  private startVoiceline(
    sim: Sim,
    buffer: AudioBuffer,
    gain: number,
    rate: number,
    pan: number,
    delay: number,
    priority: VoicePriority,
  ) {
    if (sim !== this.sim || this.context.state !== 'running') return;
    if (this.active.size > 0 && this.priority > priority) return;
    this.stop();
    this.priority = priority;
    playBuffer(this.context, this.bus, buffer, gain, rate, this.context.currentTime + delay, pan, this.active, undefined, () => {
      if (this.active.size === 0) this.priority = PRI_BABBLE;
    });
  }

  private babble(sim: Sim, text: string, durationSec: number) {
    if (durationSec <= 0 || !text) return;
    // Don't start babble syllables right over a spoken Gary voiceline or grunt.
    if (sim.now < this.suppressBabbleUntil || (this.active.size > 0 && this.priority > PRI_BABBLE)) return;
    if (this.context.state !== 'running') return;
    this.stop();

    const words = text.match(/[a-z]+/gi) ?? [];
    const syllables = words.flatMap((word, index) => {
      const vowels = word.toLowerCase().match(/[aeiou]+/g) ?? ['u'];
      return vowels.map((group, i) => ({ vowel: group[0], wordBreak: index > 0 && i === 0 }));
    });
    if (!syllables.length) syllables.push({ vowel: 'u', wordBreak: false });

    const excited = /!!|[A-Z]{2,}/.test(text) ? 1 : 0;
    const count = Math.min(VOICE.maxSyllables, syllables.length);
    const spacing = Math.max(VOICE.minSpacing, Math.min(VOICE.spacing[excited], durationSec / count));
    const now = this.context.currentTime;
    let delay = 0;
    let missing: Clip[] | undefined;
    this.priority = PRI_BABBLE;
    for (let i = 0; i < count; i++) {
      const { vowel, wordBreak } = syllables[i];
      if (wordBreak) delay += VOICE.wordGap;
      if (delay >= durationSec) break;
      let rate = VOICE.pitch[excited] * VOICE.contour[i % VOICE.contour.length];
      rate *= 1 + (Math.random() * 2 - 1) * VOICE.jitter;
      if (i === count - 1) rate *= text.endsWith('?') ? VOICE.questionLift : VOICE.finalDrop;
      const clip = `voice-${vowel}` as Clip;
      const buffer = this.loader.get(clip);
      if (buffer) {
        this.playSyllable(buffer, VOICE.gain[excited], rate, VOICE.warmthHz[excited], now + delay);
      } else {
        (missing ??= []).push(clip);
      }
      delay += spacing;
    }
    if (missing) this.loader.prioritize(missing);
  }

  private playSyllable(buffer: AudioBuffer, gain: number, rate: number, warmthHz: number, when: number) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(rate * 0.97, when);
    source.playbackRate.linearRampToValueAtTime(rate, when + 0.045);

    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = warmthHz;

    const level = this.context.createGain();
    level.gain.value = gain;

    source.connect(filter).connect(level).connect(this.bus);
    this.active.add(source);
    source.onended = () => {
      this.active.delete(source);
      filter.disconnect();
      level.disconnect();
      if (this.active.size === 0) this.priority = PRI_BABBLE;
    };
    source.start(when);
  }
}
