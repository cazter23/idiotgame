import type { SpotPowerKind } from '../sim/powers';

export type BuiltInRevealTheme = 'autumn' | 'snow' | 'ember' | 'sand' | 'celestial';
export type RevealTheme = BuiltInRevealTheme | (string & {});

export interface MountainRevealAudioSpec {
  readonly sweepFreq: number;
  readonly chord: readonly number[];
}

export interface PromotionSynthApi {
  tone(f0: number, f1: number, t: number, dur: number, type: OscillatorType, peak: number, attack?: number): void;
  bell(midi: number, t: number, dur: number, peak: number): void;
  noise(t: number, dur: number, filterType: BiquadFilterType, freqHz: number, peak: number, attack?: number): void;
}

export type PowerAcquireAudioHandler = (api: PromotionSynthApi, t: number) => void;

const DEFAULT_REVEAL_AUDIO: MountainRevealAudioSpec = {
  sweepFreq: 1900,
  chord: [62, 66, 69, 74], // D major warm
};

const revealThemeAudio = new Map<string, MountainRevealAudioSpec>([
  ['autumn', DEFAULT_REVEAL_AUDIO],
  ['snow', { sweepFreq: 2800, chord: [64, 68, 71, 76, 83] }], // E crisp airy
  ['ember', { sweepFreq: 950, chord: [57, 62, 64, 69] }], // A sus power
  ['sand', { sweepFreq: 1400, chord: [60, 62, 67, 72, 74] }], // C open desert
  ['celestial', { sweepFreq: 1900, chord: [60, 64, 67, 72, 76, 79] }], // grand C shimmer
]);

/** Register a custom mountain-reveal sparkle chord and sweep frequency for an expansion theme. */
export function registerMountainRevealAudio(theme: string, spec: MountainRevealAudioSpec): () => void {
  revealThemeAudio.set(theme, spec);
  return () => {
    if (revealThemeAudio.get(theme) === spec) revealThemeAudio.delete(theme);
  };
}

/** Resolve mountain-reveal audio spec for `theme`, falling back cleanly for unknown themes. */
export function getMountainRevealAudio(theme?: RevealTheme): MountainRevealAudioSpec {
  return (theme ? revealThemeAudio.get(theme) : undefined) ?? DEFAULT_REVEAL_AUDIO;
}

const powerAcquireAudio = new Map<string, PowerAcquireAudioHandler>([
  [
    'nimbus',
    (api, t) => {
      // Airy, fluffy, springy upward bounce identity.
      api.noise(t, 0.24, 'bandpass', 1500, 0.07, 0.02);
      api.tone(280, 620, t, 0.16, 'sine', 0.15, 0.01);
      api.tone(420, 560, t + 0.14, 0.16, 'sine', 0.11, 0.01);
      [72, 76, 79, 84].forEach((m, i) => api.bell(m, t + 0.06 + i * 0.065, 0.78, 0.07));
    },
  ],
  [
    'tether',
    (api, t) => {
      // Bright, golden, elastic harp zip.
      api.tone(360, 1080, t, 0.18, 'triangle', 0.11, 0.008);
      api.tone(1080, 680, t + 0.14, 0.15, 'sine', 0.09, 0.008);
      [69, 73, 76, 81, 85].forEach((m, i) => api.bell(m, t + 0.04 + i * 0.05, 0.82, 0.068));
    },
  ],
  [
    'chrono',
    (api, t) => {
      // Crystalline, temporal, uncanny bell + frozen tick stop.
      api.tone(1320, 440, t, 0.28, 'sine', 0.09, 0.012);
      [88, 83, 79, 84, 91].forEach((m, i) => {
        const hz = midiToHz(m);
        api.tone(hz, hz * 0.992, t + i * 0.058, 0.88, 'sine', 0.062, 0.04);
      });
      // Crisp clock-stop double tick
      api.noise(t + 0.28, 0.024, 'bandpass', 4200, 0.11, 0.002);
      api.noise(t + 0.39, 0.024, 'bandpass', 3600, 0.08, 0.002);
    },
  ],
]);

/** Register a custom acquisition flourish for a new expansion power kind. */
export function registerPowerAcquireAudio(power: string, handler: PowerAcquireAudioHandler): () => void {
  powerAcquireAudio.set(power, handler);
  return () => {
    if (powerAcquireAudio.get(power) === handler) powerAcquireAudio.delete(power);
  };
}

export type PromotionAudioCue =
  | { type: 'heavenlyLight' }
  | { type: 'folderDrop' }
  | { type: 'stampImpact' }
  | { type: 'promotionFlourish' }
  | { type: 'folderOpen' }
  | { type: 'padlockOpen'; index?: number }
  | { type: 'mountainReveal'; theme?: RevealTheme }
  | { type: 'crateArrive' }
  | { type: 'crateImpact' }
  | { type: 'crateCharge' }
  | { type: 'crateOpen' }
  | { type: 'powerAcquire'; power: SpotPowerKind | (string & {}) }
  | { type: 'acceptEquipment' }
  | { type: 'audacityFinale' }
  | { type: 'audacityPowerLit'; index: number };

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Synthesizes Heaven HR promotion ceremony foley and original musical flourishes on the shared SFX bus.
 * Ducks the music bus smoothly while the ceremony plays and tracks every active source node so skipping
 * or dismissing cancels all ringing/scheduled sounds immediately without clicks or leaks.
 */
export class PromotionAudio {
  private readonly activeSources = new Set<AudioScheduledSourceNode>();
  private readonly activeNodes = new Set<AudioNode>();
  private readonly activeGains = new Set<GainNode>();
  private ducked = false;
  private savedMusicGain: number | null = null;
  private noiseCache: AudioBuffer | null = null;

  constructor(
    private readonly context: AudioContext,
    private readonly sfxBus: AudioNode,
    private readonly musicBus: GainNode,
  ) {}

  duckMusic(active: boolean, currentMusicVolume: number) {
    const now = this.context.currentTime;
    if (active && !this.ducked) {
      this.ducked = true;
      this.savedMusicGain = currentMusicVolume;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(currentMusicVolume * 0.16, now, 0.08);
    } else if (!active && this.ducked) {
      this.ducked = false;
      const target = this.savedMusicGain ?? currentMusicVolume;
      this.savedMusicGain = null;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(target, now, 0.22);
    }
  }

  /** Keep music ducked when volume sliders move during a ceremony. */
  syncMusicVolume(currentMusicVolume: number) {
    if (!this.ducked) return;
    this.savedMusicGain = currentMusicVolume;
    const now = this.context.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(currentMusicVolume * 0.16, now, 0.05);
  }

  cancelAll() {
    const now = this.context.currentTime;
    const release = 0.04;
    for (const gain of this.activeGains) {
      const param = gain.gain;
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
      param.linearRampToValueAtTime(0, now + release);
    }
    for (const src of this.activeSources) {
      try {
        src.stop(now + release + 0.01);
      } catch {
        // Already stopped or not yet started.
      }
    }
    // Each source's onended disconnects its chain after the short fade-out tail finishes.
    this.activeGains.clear();
    this.activeSources.clear();
    this.activeNodes.clear();
  }

  play(cue: PromotionAudioCue) {
    if (this.context.state !== 'running') return;
    const t = this.context.currentTime;

    switch (cue.type) {
      case 'heavenlyLight':
        this.playHeavenlyLight(t);
        break;
      case 'folderDrop':
        this.playFolderDrop(t);
        break;
      case 'stampImpact':
        this.playStampImpact(t);
        break;
      case 'promotionFlourish':
        this.playPromotionFlourish(t);
        break;
      case 'folderOpen':
        this.playFolderOpen(t);
        break;
      case 'padlockOpen':
        this.playPadlockOpen(t, cue.index ?? 0);
        break;
      case 'mountainReveal':
        this.playMountainReveal(t, cue.theme ?? 'autumn');
        break;
      case 'crateArrive':
        this.playCrateArrive(t);
        break;
      case 'crateImpact':
        this.playCrateImpact(t);
        break;
      case 'crateCharge':
        this.playCrateCharge(t);
        break;
      case 'crateOpen':
        this.playCrateOpen(t);
        break;
      case 'powerAcquire':
        this.playPowerAcquire(t, cue.power);
        break;
      case 'acceptEquipment':
        this.playAcceptEquipment(t);
        break;
      case 'audacityFinale':
        this.playAudacityFinale(t);
        break;
      case 'audacityPowerLit':
        this.playAudacityPowerLit(t, cue.index);
        break;
    }
  }

  private playHeavenlyLight(t: number) {
    const chord = [60, 64, 67, 71, 74]; // Cmaj9 soft ethereal shimmer
    chord.forEach((m, i) => {
      const hz = midiToHz(m);
      this.tone(hz, hz * 1.008, t + i * 0.055, 1.05, 'sine', 0.048, 0.14);
      this.tone(hz * 2, hz * 2.004, t + i * 0.055, 0.72, 'triangle', 0.016, 0.16);
    });
    this.noise(t, 0.9, 'bandpass', 1800, 0.025, 0.18);
  }

  private playFolderDrop(t: number) {
    // Paper flutter as folder tumbles in, then soft heavy desk thump.
    this.noise(t, 0.14, 'bandpass', 2200, 0.06, 0.015);
    this.noise(t + 0.08, 0.12, 'bandpass', 1650, 0.05, 0.01);
    this.tone(128, 46, t + 0.12, 0.18, 'sine', 0.28, 0.008);
    this.noise(t + 0.12, 0.09, 'lowpass', 620, 0.1, 0.006);
  }

  private playStampImpact(t: number) {
    // Big bureaucratic mechanical rubber-stamp slam!
    this.tone(190, 42, t, 0.24, 'sine', 0.36, 0.005);
    this.tone(92, 34, t, 0.18, 'triangle', 0.2, 0.004);
    this.noise(t, 0.075, 'bandpass', 1100, 0.22, 0.003);
    this.noise(t + 0.018, 0.045, 'highpass', 2400, 0.09, 0.002);
    // Tiny wood desk rattle rebound
    this.tone(140, 62, t + 0.085, 0.08, 'triangle', 0.09, 0.004);
  }

  private playPromotionFlourish(t: number) {
    // Short original warm brassy fanfare (G4 -> B4 -> D5 -> G5).
    const notes = [
      { midi: 67, offset: 0, dur: 0.16, peak: 0.09 },
      { midi: 71, offset: 0.085, dur: 0.16, peak: 0.095 },
      { midi: 74, offset: 0.17, dur: 0.2, peak: 0.1 },
      { midi: 79, offset: 0.26, dur: 0.65, peak: 0.12 },
    ];
    for (const n of notes) {
      const hz = midiToHz(n.midi);
      this.tone(hz, hz, t + n.offset, n.dur, 'triangle', n.peak, 0.014);
      this.tone(hz * 2, hz * 2, t + n.offset, n.dur * 0.72, 'sine', n.peak * 0.36, 0.02);
    }
    this.bell(86, t + 0.27, 0.75, 0.06);
  }

  private playFolderOpen(t: number) {
    this.noise(t, 0.09, 'bandpass', 1800, 0.065, 0.01);
    this.noise(t + 0.065, 0.13, 'bandpass', 2450, 0.075, 0.012);
    this.tone(240, 390, t + 0.05, 0.14, 'sine', 0.05, 0.02);
  }

  private playPadlockOpen(t: number, index: number) {
    // Crisp metallic latch click + spring pop, stepping slightly higher when unlocking multiple locks.
    const shift = 1 + index * 0.12;
    this.noise(t, 0.032, 'bandpass', 3200 * shift, 0.14, 0.002);
    this.tone(1120 * shift, 640 * shift, t, 0.045, 'square', 0.045, 0.002);
    this.tone(420 * shift, 960 * shift, t + 0.04, 0.14, 'triangle', 0.095, 0.006);
    this.tone(1560 * shift, 2180 * shift, t + 0.05, 0.18, 'sine', 0.06, 0.008);
  }

  private playMountainReveal(t: number, theme: RevealTheme) {
    // Expanding bright whoosh + biome-tinted sparkle chord.
    const spec = getMountainRevealAudio(theme);
    this.noise(t, 0.42, 'bandpass', spec.sweepFreq, 0.09, 0.04);
    spec.chord.forEach((m, i) => this.bell(m, t + 0.04 + i * 0.055, 0.72, 0.068));
  }

  private playCrateArrive(t: number) {
    // Cartoon sky-delivery descending whistle.
    this.tone(1480, 290, t, 0.34, 'sine', 0.1, 0.02);
    this.tone(2220, 460, t, 0.32, 'triangle', 0.032, 0.03);
    this.noise(t, 0.3, 'bandpass', 1400, 0.04, 0.02);
  }

  private playCrateImpact(t: number) {
    // Heavy wooden crate landing thud + plank bounce.
    this.tone(132, 38, t, 0.2, 'sine', 0.34, 0.004);
    this.tone(220, 88, t, 0.11, 'triangle', 0.18, 0.004);
    this.noise(t, 0.09, 'bandpass', 580, 0.19, 0.003);
    // Secondary settle bounce
    this.tone(106, 52, t + 0.11, 0.09, 'sine', 0.12, 0.004);
    this.noise(t + 0.11, 0.05, 'bandpass', 720, 0.07, 0.003);
  }

  private playCrateCharge(t: number) {
    // Rising magical hum as golden light leaks out the crate seams.
    this.tone(220, 660, t, 0.42, 'sine', 0.085, 0.04);
    this.tone(330, 990, t + 0.04, 0.38, 'triangle', 0.042, 0.05);
    this.noise(t + 0.06, 0.34, 'bandpass', 2400, 0.03, 0.08);
  }

  private playCrateOpen(t: number) {
    // Lid bursts off with a cheerful pop + sparkling burst.
    this.tone(260, 740, t, 0.09, 'sine', 0.2, 0.003);
    this.noise(t, 0.075, 'bandpass', 1600, 0.14, 0.003);
    [79, 83, 86, 91, 95].forEach((m, i) => this.bell(m, t + 0.03 + i * 0.04, 0.65, 0.058));
  }

  private playPowerAcquire(t: number, power: string) {
    const custom = powerAcquireAudio.get(power);
    if (custom) {
      custom(
        {
          tone: (f0, f1, start, dur, type, peak, attack) => this.tone(f0, f1, start, dur, type, peak, attack),
          bell: (midi, start, dur, peak) => this.bell(midi, start, dur, peak),
          noise: (start, dur, filterType, freqHz, peak, attack) =>
            this.noise(start, dur, filterType, freqHz, peak, attack),
        },
        t,
      );
      return;
    }
    [67, 71, 74, 79].forEach((m, i) => this.bell(m, t + i * 0.06, 0.68, 0.07));
  }

  private playAcceptEquipment(t: number) {
    this.bell(76, t, 0.42, 0.085);
    this.bell(83, t + 0.065, 0.56, 0.09);
  }

  private playAudacityFinale(t: number) {
    // Original grand Heaven HR brass-and-bells chord swell.
    const bass = [48, 55, 60];
    bass.forEach((m) => this.tone(midiToHz(m), midiToHz(m), t, 1.3, 'triangle', 0.065, 0.16));
    const upper = [60, 64, 67, 72, 76, 79, 84];
    upper.forEach((m, i) => {
      const hz = midiToHz(m);
      this.tone(hz, hz, t + i * 0.06, 1.15 - i * 0.04, 'triangle', 0.055, 0.08);
      this.bell(m, t + 0.22 + i * 0.05, 0.95, 0.052);
    });
    this.noise(t, 0.65, 'bandpass', 2200, 0.05, 0.16);
  }

  private playAudacityPowerLit(t: number, index: number) {
    const scale = [72, 74, 76, 79, 81, 84];
    const midi = scale[index % scale.length];
    this.bell(midi, t, 0.55, 0.082);
    this.tone(midiToHz(midi) * 0.5, midiToHz(midi) * 0.5, t, 0.22, 'triangle', 0.05, 0.01);
  }

  private track(src: AudioScheduledSourceNode, nodes: AudioNode[], gain?: GainNode) {
    this.activeSources.add(src);
    for (const n of nodes) this.activeNodes.add(n);
    if (gain) this.activeGains.add(gain);
    src.onended = () => {
      this.activeSources.delete(src);
      if (gain) this.activeGains.delete(gain);
      try {
        src.disconnect();
      } catch {
        // Already disconnected.
      }
      for (const n of nodes) {
        this.activeNodes.delete(n);
        try {
          n.disconnect();
        } catch {
          // Ignore cleanup errors on already-disconnected nodes.
        }
      }
    };
  }

  private tone(
    f0: number,
    f1: number,
    t: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    attack = 0.012,
  ) {
    const osc = this.context.createOscillator();
    const env = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, f0), t);
    if (f1 > 0 && f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    }
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + Math.min(attack, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(this.sfxBus);
    this.track(osc, [env], env);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private bell(midi: number, t: number, dur: number, peak: number) {
    const hz = midiToHz(midi);
    this.tone(hz, 0, t, dur, 'sine', peak, 0.008);
    this.tone(hz * 2, 0, t, dur * 0.65, 'triangle', peak * 0.25, 0.01);
  }

  private noiseBuffer(): AudioBuffer | null {
    if (this.noiseCache) return this.noiseCache;
    if (typeof this.context.createBuffer !== 'function') return null;
    const rate = this.context.sampleRate || 44100;
    const frames = Math.floor(rate * 1.0);
    const buf = this.context.createBuffer(1, frames, rate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseCache = buf;
    return buf;
  }

  private noise(
    t: number,
    dur: number,
    filterType: BiquadFilterType,
    freqHz: number,
    peak: number,
    attack = 0.01,
  ) {
    const buf = this.noiseBuffer();
    if (!buf) return;
    const src = this.context.createBufferSource();
    src.buffer = buf;
    const env = this.context.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + Math.min(attack, dur * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (typeof this.context.createBiquadFilter === 'function') {
      const filter = this.context.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freqHz, t);
      filter.Q.setValueAtTime(filterType === 'bandpass' ? 1.8 : 0.7, t);
      src.connect(filter).connect(env).connect(this.sfxBus);
      this.track(src, [filter, env], env);
    } else {
      src.connect(env).connect(this.sfxBus);
      this.track(src, [env], env);
    }
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
