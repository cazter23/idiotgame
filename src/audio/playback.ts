import type { Clip } from './samples';

export interface CueOptions {
  rate?: number;
  jitter?: number;
  pan?: number;
  delay?: number;
  filter?: { type: BiquadFilterType; frequency: number };
  /** When true, waits briefly (up to MIX.maxCueDelayMs) if the clip is still decoding; otherwise no-ops gracefully. */
  critical?: boolean;
}

/** Picks random clip variants while avoiding back-to-back repeats within each named group. */
export class VariantPicker {
  private readonly last = new Map<string, number>();

  pick(group: string, choices: readonly Clip[]): Clip {
    if (choices.length <= 1) return choices[0];
    const prev = this.last.get(group) ?? -1;
    let index = Math.floor(Math.random() * choices.length);
    if (index === prev) index = (index + 1) % choices.length;
    this.last.set(group, index);
    return choices[index];
  }
}

export function playBuffer(
  context: AudioContext,
  bus: AudioNode,
  buffer: AudioBuffer,
  gain: number,
  rate: number,
  when: number,
  pan: number,
  active: Set<AudioBufferSourceNode>,
  filter?: { type: BiquadFilterType; frequency: number },
  onDone?: () => void,
) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const level = context.createGain();
  level.gain.value = gain;

  const filterNode = filter ? context.createBiquadFilter() : undefined;
  if (filterNode && filter) {
    filterNode.type = filter.type;
    filterNode.frequency.value = filter.frequency;
    source.connect(filterNode).connect(level);
  } else {
    source.connect(level);
  }

  let tail: AudioNode = level;
  if (Math.abs(pan) > 0.02 && typeof context.createStereoPanner === 'function') {
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    level.connect(panner);
    tail = panner;
  }
  tail.connect(bus);

  active.add(source);
  source.onended = () => {
    active.delete(source);
    filterNode?.disconnect();
    level.disconnect();
    if (tail !== level) tail.disconnect();
    onDone?.();
  };
  source.start(when);
}

export function stopSources(active: Set<AudioBufferSourceNode>) {
  for (const source of active) {
    try {
      source.stop();
    } catch {
      // Already ended.
    }
  }
  active.clear();
}
