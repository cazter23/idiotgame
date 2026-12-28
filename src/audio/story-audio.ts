export const storySounds = [
  'leaves',
  'creak',
  'gentle',
  'fabric',
  'gale',
  'clip',
  'review',
  'tock',
  'sled',
] as const;
export type StorySound = (typeof storySounds)[number] | 'birds' | 'printer' | 'scribble' | 'tube';
export function storySound(
  cue: StorySound,
  tone: (delay: number, from: number, to: number, length: number, gain: number) => void,
  noise: (delay: number, length: number, hz: number, gain: number) => void,
) {
  if (cue === 'gentle') {
    for (let i = 0; i < 6; i++) noise(i * 0.1, 0.62, 760 + i * 120, 0.015);
    tone(0.1, 620, 933, 0.58, 0.019);
    tone(0.46, 1398, 1394, 0.74, 0.013);
  } else if (cue === 'gale' || cue === 'sled') {
    for (let i = 0; i < 12; i++)
      noise(i * 0.105, 0.68, (cue === 'sled' ? 1700 : 480) + 220 * Math.sin(i * 0.51), 0.055 - i * 0.003);
    if (cue === 'sled') tone(0, 840, 288, 0.46, 0.045);
  } else if (cue === 'fabric' || cue === 'leaves') {
    for (let i = 0; i < (cue === 'leaves' ? 18 : 5); i++)
      noise(i * (cue === 'leaves' ? 0.124 : 0.052), 0.17, 870 + 1600 * Math.abs(Math.sin(i)), 0.032);
  } else if (cue === 'creak') {
    for (let i = 0; i < 8; i++) tone(i * 0.051, 260 + i * 18, 210 + i * 23, 0.08, 0.027);
  } else if (cue === 'clip' || cue === 'tock') {
    tone(0, cue === 'clip' ? 2390 : 690, cue === 'clip' ? 1880 : 310, 0.08, 0.061);
    noise(0.023, 0.061, 1700, 0.052);
  } else if (cue === 'review') {
    tone(0, 114, 38, 0.66, 0.23);
    tone(0.11, 440, 202, 0.24, 0.058);
    noise(0.08, 0.32, 305, 0.14);
  } else if (cue === 'birds') {
    for (const t of [0, 0.14, 0.52, 0.71]) tone(t, 1570 + 400 * t, 2910, 0.117, 0.026);
    noise(0, 1.4, 740, 0.018);
  } else if (cue === 'printer') {
    for (let i = 0; i < 9; i++) {
      noise(i * 0.045, 0.032, 1250 + i * 127, 0.094);
      tone(i * 0.045, 278 + i * 43, 198, 0.039, 0.056);
    }
  } else if (cue === 'tube') {
    tone(0, 167, 990, 0.37, 0.097);
    noise(0.12, 0.42, 965, 0.085);
  } else for (let i = 0; i < 9; i++) noise(i * 0.086, 0.103, 2950 + 820 * Math.sin(i), 0.047);
}
