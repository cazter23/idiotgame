import { MENU, MIX } from './config';
import { decodeClips, fetchSamples, MENU_CLIPS, type Clip, type SampleFiles } from './samples';

const PAPER_CLIPS: readonly Clip[] = ['menuPageTurn', 'menuPaperTouch', 'menuBookFlip1', 'menuBookFlip2'];

/**
 * The gameplay mixer is suspended in menus, so Heaven HR interface cues run on their own clock
 * using recorded paper rustles, book flips, rubber stamp knocks and a warm marimba start flourish.
 */
export class MenuAudio {
  private context?: AudioContext;
  private output?: GainNode;
  private loading?: Promise<Map<Clip, AudioBuffer>>;
  private clips?: Map<Clip, AudioBuffer>;
  private volume = 0;
  private lastPaperIndex = -1;

  constructor(private samples?: SampleFiles) {}

  setVolume(volume: number) {
    this.volume = volume;
    if (this.output) this.output.gain.value = volume;
  }

  play(cue: 'paper' | 'start' | 'stamp') {
    if (!this.volume || typeof AudioContext === 'undefined') return;
    try {
      const ctx = this.context ??= new AudioContext();
      if (!this.output) {
        this.output = ctx.createGain();
        this.output.gain.value = this.volume;
        this.output.connect(ctx.destination);
      }
      if (!this.loading) {
        const files = this.samples ??= fetchSamples();
        this.loading = decodeClips(ctx, files, MENU_CLIPS);
        void this.loading.then((decoded) => { this.clips = decoded; });
      }
      const at = performance.now();
      const schedule = () => {
        if (!this.volume || !this.output || ctx.state !== 'running' || performance.now() - at > MIX.maxCueDelayMs) return;
        const trigger = (clips: Map<Clip, AudioBuffer>) => {
          if (!this.volume || !this.output || ctx.state !== 'running' || performance.now() - at > MIX.maxCueDelayMs) return;
          const now = ctx.currentTime;
          if (cue === 'start') {
            this.fire(ctx, clips.get('menuStart'), MENU.startGain, 1, now);
          } else if (cue === 'stamp') {
            const when = now + MENU.stampDelay;
            this.fire(ctx, clips.get('menuBookClose'), MENU.stampGain[0], 0.92, when);
            this.fire(ctx, clips.get('woodHeavy'), MENU.stampGain[1], 0.78, when + 0.012);
          } else {
            const idx = nextNonRepeatingIndex(PAPER_CLIPS.length, this.lastPaperIndex);
            this.lastPaperIndex = idx;
            const rate = 0.95 + Math.random() * 0.12;
            this.fire(ctx, clips.get(PAPER_CLIPS[idx]), MENU.paperGain, rate, now);
          }
        };
        if (this.clips) trigger(this.clips);
        else void this.loading?.then(trigger);
      };
      if (ctx.state === 'suspended') void ctx.resume().then(schedule, () => {});
      else schedule();
    } catch {
      // Audio can be unavailable or locked until a trusted gesture.
    }
  }

  private fire(ctx: AudioContext, buffer: AudioBuffer | undefined, gain: number, rate: number, when: number) {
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
