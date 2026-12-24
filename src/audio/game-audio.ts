import type { Sim, SimEvent, SummitGagKind, SunBoopStyle } from '../sim/sim';
import { AmbientBeds } from './ambient-beds';
import { MIX } from './config';
import { SharedAudioContext, shouldUnlockAudio } from './context';
import { footstepSurface, FootstepTracker, type FootstepSurface } from './footsteps';
import { AudioLoader } from './loader';
import { MenuAudio } from './menu-audio';
import { Score } from './score';
import { SfxController } from './sfx';
import { VoiceController } from './voice';

export { footstepSurface, shouldUnlockAudio };
export type { FootstepSurface };

export type AudioMode = 'menu' | 'climb' | 'paused';

export interface AudioMix {
  master: number;
  music: number;
  sfx: number;
  voice: number;
}

/**
 * Top-level audio coordinator: owns the single shared `AudioContext`, tiered lazy `AudioLoader`,
 * `MenuAudio`, and lazily-created `AudioMixer`. Public API is kept stable for `src/main.ts` and UI.
 */
export class GameAudio {
  readonly menu: MenuAudio;
  readonly sharedContext: SharedAudioContext;
  readonly loader: AudioLoader;
  private mixer?: AudioMixer;
  private mode: AudioMode = 'menu';
  private mix: AudioMix = { master: MIX.defaultVolume, music: 1, sfx: 1, voice: 1 };

  constructor() {
    this.sharedContext = new SharedAudioContext();
    this.loader = new AudioLoader(this.sharedContext);
    // Boot/title only fetches Tier 1 (menu foley + minimal core SFX).
    this.loader.startTier1();

    this.menu = new MenuAudio(this.sharedContext, this.loader);
    this.menu.setVolume(this.mix.master * this.mix.sfx);

    // Lazily attach AudioMixer the moment the single AudioContext is created (by gesture or MenuAudio).
    this.sharedContext.onReady((ctx) => {
      const dest = this.sharedContext.output ?? ctx.destination;
      this.mixer = new AudioMixer(ctx, dest, this.mix, this.loader, this.mode);
    });

    const unlock = (event: Event) => {
      if (typeof AudioContext === 'undefined') return;
      if (!shouldUnlockAudio(event as Event & { pointerType?: string })) return;
      if (!this.sharedContext.ensure()) return;
      if (!document.hidden) void this.sharedContext.resume();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('pointerup', unlock, true);
    window.addEventListener('click', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sharedContext.suspend();
      else void this.sharedContext.resume();
    });
  }

  setMix(mix: AudioMix) {
    this.mix = { ...mix };
    this.menu.setVolume(mix.master * mix.sfx);
    this.mixer?.setMix(mix);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    this.loader.startTier2(sim.level);
    this.mixer?.update(sim, events);
  }

  /** Routes event-driven audio extras (summit Sun Boop & power finale gags) through the mixer. */
  onEvents(events: readonly SimEvent[], sim: Sim) {
    for (const event of events) {
      if (event.type === 'sunBoop') this.mixer?.sunBoop(sim, event.style, event.x, event.count);
      else if (event.type === 'summitGag') this.mixer?.summitGag(sim, event.kind, event.x);
    }
  }

  /** Positional scatter-bird wing flutter, mixed on the SFX bus so mute and SFX volume apply. */
  birdFlutter(x: number) {
    this.mixer?.birdFlutter(x);
  }

  /** Switches between menu music, active climb audio, and mid-climb pause (muting gameplay while keeping menu clicks live). */
  setMode(mode: AudioMode) {
    if (mode === 'climb') this.loader.startTier2();
    if (mode === this.mode) return;
    this.mode = mode;
    this.mixer?.setMode(mode);
    if (!document.hidden) void this.sharedContext.resume();
  }
}

/**
 * Coordinates the gameplay audio buses (`music`, `sfx`, `voice`), `Score`, `AmbientBeds`,
 * `SfxController`, `VoiceController`, and `FootstepTracker` on the shared `AudioContext`.
 */
export class AudioMixer {
  private readonly master: GainNode;
  private readonly musicBus: GainNode;
  private readonly sfxBus: GainNode;
  private readonly voiceBus: GainNode;
  private readonly beds: AmbientBeds;
  private readonly score: Score;
  private readonly sfx: SfxController;
  private readonly voice: VoiceController;
  private readonly footsteps = new FootstepTracker();
  private mix: AudioMix;
  private mode: AudioMode;
  private sim?: Sim;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    mix: AudioMix,
    loader: AudioLoader,
    initialMode: AudioMode,
  ) {
    this.mix = { ...mix };
    this.mode = initialMode;

    this.master = context.createGain();
    this.master.gain.value = initialMode === 'paused' ? 0 : mix.master;
    this.master.connect(output);

    this.musicBus = context.createGain();
    this.musicBus.gain.value = mix.music;
    this.musicBus.connect(this.master);

    this.sfxBus = context.createGain();
    this.sfxBus.gain.value = mix.sfx;
    this.sfxBus.connect(this.master);

    this.voiceBus = context.createGain();
    this.voiceBus.gain.value = mix.voice;
    this.voiceBus.connect(this.master);

    this.beds = new AmbientBeds(context, this.sfxBus);
    this.score = new Score(context, this.musicBus, loader);
    this.sfx = new SfxController(context, this.sfxBus, loader);
    this.voice = new VoiceController(context, this.voiceBus, loader);
    this.applyMode(initialMode);
  }

  setMode(mode: AudioMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.applyMode(mode);
  }

  setMix(mix: AudioMix) {
    this.mix = { ...mix };
    const now = this.context.currentTime;
    const masterGain = this.mode === 'paused' ? 0 : mix.master;
    this.master.gain.setTargetAtTime(masterGain, now, MIX.fade);
    this.musicBus.gain.setTargetAtTime(mix.music, now, MIX.fade);
    this.sfxBus.gain.setTargetAtTime(mix.sfx, now, MIX.fade);
    this.voiceBus.gain.setTargetAtTime(mix.voice, now, MIX.fade);
  }

  birdFlutter(x: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    this.sfx.birdFlutter(x);
  }

  /** Play a summit Sun Boop celebration layer on the SFX bus. */
  sunBoop(sim: Sim, style: SunBoopStyle, x?: number, count?: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    if (sim !== this.sim) this.resetSimState(sim);
    this.sfx.sunBoop(style, x, count);
  }

  /** Play a power-specific summit finale gag cue on the SFX bus. */
  summitGag(sim: Sim, kind: SummitGagKind, x?: number) {
    if (this.mode === 'paused' || this.context.state !== 'running') return;
    if (sim !== this.sim) this.resetSimState(sim);
    this.sfx.summitGag(kind, x);
  }

  update(sim: Sim, events: readonly SimEvent[]) {
    if (sim !== this.sim) {
      this.resetSimState(sim);
    }
    // Events from a paused modal or suspended tab shouldn't all play at once when resuming.
    if (this.mode === 'paused' || this.context.state !== 'running') return;

    for (const event of events) {
      this.sfx.onEvent(sim, event, this.voice);
    }
    this.sfx.update(sim, this.voice);
    this.footsteps.update(sim, this.sfx);
    this.voice.update(sim);
    this.beds.update(sim);
    this.score.update(sim.gary.alive && (sim.gary.state === 'obsess' || sim.gary.panicking));
  }

  private applyMode(mode: AudioMode) {
    const now = this.context.currentTime;
    if (mode === 'paused') {
      // Mute gameplay buses cleanly while leaving the shared AudioContext running for MenuAudio foley.
      this.master.gain.setTargetAtTime(0, now, MIX.fade);
      this.beds.silence();
      return;
    }
    this.master.gain.setTargetAtTime(this.mix.master, now, MIX.fade);
    if (mode === 'menu') {
      this.sfx.stop();
      this.voice.stop();
      this.beds.silence();
      this.score.setTrack('menu');
    } else {
      this.score.setTrack('climb');
    }
  }

  private resetSimState(sim: Sim) {
    this.sim = sim;
    this.beds.silence();
    this.sfx.reset(sim);
    this.voice.reset(sim);
    this.footsteps.reset(sim.gary.x);
  }
}
