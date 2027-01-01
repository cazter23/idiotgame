import { MENU, MIX } from './config';
import type { SharedAudioContext } from './context';
import type { AudioLoader } from './loader';
import type { Clip } from './samples';

const PAPER_CLIPS: readonly Clip[] = ['menuPageTurn', 'menuPaperTouch', 'menuBookFlip1', 'menuBookFlip2'];

/**
 * Heaven HR interface foley (paper rustles, book flips, rubber stamp knocks and the warm marimba
 * start flourish). Shares the single `AudioContext` and decoded clip cache with `AudioMixer`, routed
 * to its own bus so menu clicks stay audible even when gameplay buses are muted while paused.
 */
export class MenuAudio {
  private output?: GainNode;
  private volume = 0;
  private lastPaperIndex = -1;

  constructor(
    private readonly sharedContext: SharedAudioContext,
    private readonly loader: AudioLoader,
  ) {}

  setVolume(volume: number) {
    this.volume = volume;
    if (this.output) this.output.gain.value = volume;
  }

  private lastToy = -Infinity;

  play(cue: 'paper' | 'start' | 'stamp' | 'bee' | 'snow' | 'land' | 'lava' | 'chime') {
    if (!this.volume) return;
    const ctx = this.sharedContext.ensure();
    const dest = this.sharedContext.output;
    if (!ctx || !dest) return;
    if (!this.output) {
      this.output = ctx.createGain();
      this.output.gain.value = this.volume;
      this.output.connect(dest);
    }

    const at = performance.now();
    const fire = async () => {
      if (ctx.state !== 'running') {
        const running = await this.sharedContext.resume();
        if (!running) return;
      }
      if (!this.volume || !this.output || ctx.state !== 'running' || performance.now() - at > MIX.maxCueDelayMs) {
        return;
      }

      if (cue !== 'start' && cue !== 'stamp' && cue !== 'paper') {
        if (at - this.lastToy < 240) return;
        this.lastToy = at;
        const tone = (delay: number, freq: number, end: number, duration: number, volume: number, type: OscillatorType = 'sine') => {
          const osc = ctx.createOscillator(), gain = ctx.createGain(), start = ctx.currentTime + delay;
          osc.type = type;
          osc.frequency.setValueAtTime(freq,start);
          osc.frequency.exponentialRampToValueAtTime(end,start+duration);
          gain.gain.setValueAtTime(0,start);
          gain.gain.linearRampToValueAtTime(volume,start+.012);
          gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
          osc.onended = () => { gain.disconnect(); osc.disconnect(); };
          osc.connect(gain).connect(this.output!);
          osc.start(start);
          osc.stop(start+duration);
        };
        if (cue === 'bee') {
          tone(0,1670,1340,.13,.066);
          tone(.087,1690,1510,.112,.054);
          tone(.23,191,354,.73,.036,'sawtooth');
          tone(.78,348,157,.64,.024,'sawtooth');
        } else if (cue === 'snow') {
          for(let i=0;i<15;i++) tone(i*.03,2300+800*Math.sin(i),1600,.087,.024,'triangle');
        } else if (cue === 'lava') {
          for(let i=0;i<5;i++) tone(i*.187,156+34*i,536+i*62,.172,.078);
        } else if (cue === 'chime') {
          for (const f of [938,1877,2809]) tone(0,f,f+.8,1.29,.043);
        } else tone(0,385,108,.23,.114,'triangle');
      } else if (cue === 'start') {
        const buf = this.loader.get('menuStart') ?? (await this.loader.load('menuStart'));
        if (!this.canPlay(ctx, at)) return;
        this.trigger(ctx, buf, MENU.startGain, 1, ctx.currentTime);
      } else if (cue === 'stamp') {
        const [closeBuf, woodBuf] = await Promise.all([
          this.loader.get('menuBookClose') ?? this.loader.load('menuBookClose'),
          this.loader.get('woodHeavy') ?? this.loader.load('woodHeavy'),
        ]);
        if (!this.canPlay(ctx, at)) return;
        const when = ctx.currentTime + MENU.stampDelay;
        this.trigger(ctx, closeBuf, MENU.stampGain[0], 0.92, when);
        this.trigger(ctx, woodBuf, MENU.stampGain[1], 0.78, when + 0.012);
      } else {
        const idx = nextNonRepeatingIndex(PAPER_CLIPS.length, this.lastPaperIndex);
        this.lastPaperIndex = idx;
        const name = PAPER_CLIPS[idx];
        const buf = this.loader.get(name) ?? (await this.loader.load(name));
        if (!this.canPlay(ctx, at)) return;
        const rate = 0.95 + Math.random() * 0.12;
        this.trigger(ctx, buf, MENU.paperGain, rate, ctx.currentTime);
      }
    };
    void fire();
  }

  private canPlay(ctx: AudioContext, startedAt: number): boolean {
    return Boolean(this.volume && this.output && ctx.state === 'running' && performance.now() - startedAt <= MIX.maxCueDelayMs);
  }

  private trigger(ctx: AudioContext, buffer: AudioBuffer | undefined, gain: number, rate: number, when: number) {
    if (!buffer || !this.output) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = ctx.createGain();
    level.gain.value = gain;
    source.connect(level).connect(this.output);
    source.onended = () => level.disconnect();
    source.start(when);
  }
}

function nextNonRepeatingIndex(length: number, previous: number) {
  if (length <= 1) return 0;
  let index = Math.floor(Math.random() * length);
  if (index === previous) index = (index + 1) % length;
  return index;
}
