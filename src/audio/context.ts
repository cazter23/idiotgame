/** Mouse activates audio on pointerdown; touch and pen activate on pointerup. */
export function shouldUnlockAudio(event: { type: string; pointerType?: string; isTrusted?: boolean }): boolean {
  if (!event.isTrusted) return false;
  if (event.type === 'pointerdown') return event.pointerType === 'mouse';
  if (event.type === 'pointerup') return event.pointerType !== 'mouse';
  return true;
}

export type AudioContextFactory = () => AudioContext | undefined;

const defaultContextFactory: AudioContextFactory = () =>
  typeof AudioContext !== 'undefined' ? new AudioContext() : undefined;

/**
 * Owns the single Web Audio `AudioContext` and shared soft-limiter output stage used by both
 * `MenuAudio` and `AudioMixer` so menus and gameplay never duplicate contexts or decoded buffers.
 */
export class SharedAudioContext {
  private context?: AudioContext;
  private outputNode?: AudioNode;
  private readonly readyListeners = new Set<(ctx: AudioContext) => void>();
  private sleepHold = false;

  constructor(private readonly createContext: AudioContextFactory = defaultContextFactory) {}

  get current(): AudioContext | undefined {
    return this.context;
  }

  /** Shared output node (soft-limited when supported) feeding `context.destination`. */
  get output(): AudioNode | undefined {
    return this.outputNode;
  }

  /** Lazily creates the single `AudioContext` on first user gesture. */
  ensure(): AudioContext | undefined {
    if (this.context) return this.context;
    try {
      const ctx = this.createContext();
      if (!ctx) return undefined;
      this.context = ctx;
      this.outputNode = buildOutputStage(ctx);
      for (const listener of this.readyListeners) listener(ctx);
      this.readyListeners.clear();
      return ctx;
    } catch (error) {
      console.warn('Could not start game audio.', error);
      return undefined;
    }
  }

  /** Runs `listener` immediately if the context already exists, otherwise once when it is first created. */
  onReady(listener: (ctx: AudioContext) => void) {
    if (this.context) {
      listener(this.context);
      return;
    }
    this.readyListeners.add(listener);
  }

  /** Resumes a suspended/interrupted context, swallowing autoplay rejections cleanly. */
  async resume(): Promise<boolean> {
    if (this.sleepHold) return false;
    const ctx = this.context;
    if (!ctx) return false;
    const state: string = ctx.state;
    if (state === 'running') return true;
    if (state === 'suspended' || state === 'interrupted') {
      try {
        await ctx.resume();
      } catch {
        // Retry on the next trusted gesture if the browser still blocks playback.
        return false;
      }
    }
    return ctx.state === 'running';
  }

  /** Holds the AudioContext suspended while Focus Mode is sleeping. */
  setSleepHold(hold: boolean) {
    if (this.sleepHold === hold) return;
    this.sleepHold = hold;
    if (hold) {
      this.suspend();
    } else if (typeof document === 'undefined' || !document.hidden) {
      void this.resume();
    }
  }

  suspend() {
    if (this.context?.state === 'running') {
      void this.context.suspend().catch(() => {});
    }
  }
}

function buildOutputStage(context: AudioContext): AudioNode {
  // Gentle soft-limiter keeps chaotic multi-hazard moments punchy without clipping.
  if (typeof context.createDynamicsCompressor === 'function') {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.12;
    limiter.connect(context.destination);
    return limiter;
  }
  return context.destination;
}
