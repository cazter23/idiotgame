const CLIPS = [
  'gust', 'earth', 'impact', 'gravel', 'splash', 'roar', 'splat', 'thud', 'bonk', 'poof', 'shrine',
  'voice-a', 'voice-e', 'voice-i', 'voice-o', 'voice-u',
] as const;

export type Clip = typeof CLIPS[number];

export function fetchSamples() {
  return CLIPS.map(async (name) => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}assets/audio/${name}.wav`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { name, data: await response.arrayBuffer() };
    } catch (error) {
      console.warn(`Could not load audio clip "${name}".`, error);
      return null;
    }
  });
}

export async function decodeSamples(context: AudioContext, files: ReturnType<typeof fetchSamples>) {
  const clips = new Map<Clip, AudioBuffer>();
  await Promise.all(files.map(async (file) => {
    const sample = await file;
    if (!sample) return;
    try {
      clips.set(sample.name, await context.decodeAudioData(sample.data));
    } catch (error) {
      console.warn(`Could not decode audio clip "${sample.name}".`, error);
    }
  }));
  return clips;
}
