export const storySounds = [
  'lobby', 'ticket', 'ray', 'puff',
  'leaves',
  'creak',
  'gentle',
  'fabric',
  'gale',
  'clip',
  'review',
  'tock',
  'sled',
  'ukulele',
  'scratch',
  'volcano',
  'steam',
  'crack',
  'tether',
  'heavy',
  'shrink',
  'chrono',
  'desert',
  'mirage',
  'mural',
  'alarm',
  'spin',
  'machinery',
  'staircase',
  'knock',
  'piano',
  'drawer',
] as const;
export type StorySound = (typeof storySounds)[number] | 'birds' | 'printer' | 'scribble' | 'tube';
export function storySound(
  cue: StorySound,
  tone: (delay: number, from: number, to: number, length: number, gain: number) => void,
  noise: (delay: number, length: number, hz: number, gain: number) => void,
) {
  if (cue === 'ticket') {
    for (let i=0;i<11;i++) noise(i*.074,.068,1240+i*80,.047);
    tone(.83,780,320,.12,.039);
  } else if (cue === 'lobby') {
    for(let i=0;i<12;i++) noise(i*.43,.94,320+i%4*90,.016);
    for(let i=0;i<8;i++) tone(.25+i*.41,230,120,.085,.021);
  } else if (cue === 'ray') {
    tone(0,416,628,1.24,.024);
    tone(.58,941,940,1.35,.014);
  } else if (cue === 'puff') {
    noise(0,.31,780,.074);
    tone(0,520,112,.15,.053);
    tone(.21,1680,1660,.43,.017);
  } else if (cue === 'gentle') {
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
    tone(0, 114, 38, 0.62, 0.16);
    tone(0.11, 440, 202, 0.22, 0.048);
    noise(0.08, 0.28, 305, 0.1);
  } else if (cue === 'birds') {
    for (const t of [0, 0.14, 0.52, 0.71]) tone(t, 1570 + 400 * t, 2910, 0.117, 0.026);
    noise(0, 1.4, 740, 0.018);
  } else if (cue === 'printer') {
    for (let i = 0; i < 9; i++) {
      noise(i * 0.045, 0.032, 1250 + i * 127, 0.072);
      tone(i * 0.045, 278 + i * 43, 198, 0.039, 0.045);
    }
  } else if (cue === 'tube') {
    tone(0, 167, 990, 0.37, 0.076);
    noise(0.12, 0.42, 965, 0.068);
  } else if (cue === 'ukulele') {
    // Cheerful tropical C6 resort strum
    [392, 523.25, 659.25, 880, 1046.5].forEach((hz, i) => {
      tone(i * 0.055, hz, hz * 0.996, 0.62, 0.048);
    });
    tone(0.56, 659.25, 658, 0.45, 0.036);
    tone(0.62, 880, 878, 0.48, 0.038);
    noise(0, 0.9, 1400, 0.012);
  } else if (cue === 'scratch') {
    tone(0, 980, 195, 0.14, 0.095);
    tone(0.13, 210, 740, 0.11, 0.075);
    noise(0, 0.22, 2400, 0.09);
  } else if (cue === 'volcano') {
    tone(0, 98, 34, 0.92, 0.18);
    tone(0.14, 142, 52, 0.72, 0.11);
    for (let i = 0; i < 6; i++) noise(i * 0.14, 0.44, 240 + i * 95, 0.078 - i * 0.008);
  } else if (cue === 'steam') {
    for (let i = 0; i < 9; i++) noise(i * 0.11, 0.52, 1650 + 480 * Math.sin(i * 0.7), 0.052 - i * 0.004);
    tone(0.08, 340, 560, 0.48, 0.025);
  } else if (cue === 'crack') {
    noise(0, 0.08, 1950, 0.14);
    tone(0, 420, 128, 0.12, 0.11);
    noise(0.09, 0.11, 2600, 0.095);
    tone(0.1, 310, 96, 0.14, 0.08);
  } else if (cue === 'tether') {
    tone(0, 392, 784, 0.24, 0.064);
    tone(0.08, 587.33, 1174.66, 0.42, 0.052);
    tone(0.19, 880, 1318.5, 0.56, 0.036);
  } else if (cue === 'heavy') {
    // Colossal monolithic dossier impact + porcelain mug rattle
    tone(0, 108, 31, 0.52, 0.2);
    noise(0, 0.22, 340, 0.13);
    tone(0.14, 1520, 1480, 0.07, 0.048);
    tone(0.24, 1640, 1590, 0.06, 0.04);
    tone(0.35, 1580, 1550, 0.08, 0.032);
    noise(0.12, 0.28, 2200, 0.036);
  } else if (cue === 'shrink') {
    tone(0, 1040, 310, 0.44, 0.065);
    tone(0.08, 780, 230, 0.36, 0.042);
  } else if (cue === 'chrono') {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((hz, i) => {
      tone(i * 0.08, hz, hz * 1.004, 0.72, 0.042);
    });
    for (let i = 0; i < 4; i++) tone(i * 0.12, 1980, 1720, 0.03, 0.032);
  } else if (cue === 'desert') {
    for (let i = 0; i < 10; i++) noise(i * 0.13, 0.65, 620 + 280 * Math.sin(i * 0.6), 0.028);
    tone(0.18, 293.66, 329.63, 0.85, 0.015);
  } else if (cue === 'mirage') {
    [587.33, 739.99, 880, 1174.66].forEach((hz, i) => tone(i * 0.07, hz, hz * 1.03, 0.46, 0.032));
    tone(0.36, 620, 160, 0.14, 0.082);
    noise(0.38, 0.24, 1580, 0.065);
  } else if (cue === 'mural') {
    tone(0, 118, 88, 0.68, 0.11);
    noise(0, 0.56, 380, 0.068);
    [440, 554.37, 659.25, 880].forEach((hz, i) => tone(0.14 + i * 0.09, hz, hz, 0.78, 0.038));
  } else if (cue === 'alarm') {
    // Dignified office warning pulse + brass relay clack (no harsh shrill strobe)
    noise(0, 0.05, 1800, 0.072);
    tone(0, 440, 310, 0.07, 0.05);
    tone(0.12, 330, 294, 0.42, 0.055);
    tone(0.76, 330, 294, 0.42, 0.045);
  } else if (cue === 'spin') {
    for (let i = 0; i < 16; i++) {
      const f = 520 + (i % 2) * 190 - i * 16;
      tone(i * 0.11, f, f * 0.86, 0.085, 0.036 - i * 0.0016);
      noise(i * 0.11, 0.06, 1300 + (i % 3) * 320, 0.028 - i * 0.0012);
    }
  } else if (cue === 'machinery') {
    tone(0, 96, 68, 1.35, 0.16);
    tone(0.25, 144, 108, 1.1, 0.09);
    for (let i = 0; i < 8; i++) {
      noise(i * 0.16, 0.24, 340 + i * 70, 0.082);
      tone(i * 0.16, 260 + i * 24, 195, 0.09, 0.048);
    }
  } else if (cue === 'staircase') {
    // Monumental ascending golden celestial resonance swell
    const chord = [261.63, 329.63, 392, 493.88, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((hz, i) => {
      tone(i * 0.16, hz, hz * 1.005, 1.85 - i * 0.09, 0.042 + i * 0.003);
      tone(i * 0.16 + 0.04, hz * 2, hz * 2, 1.2, 0.014);
    });
    for (let i = 0; i < 8; i++) noise(i * 0.22, 0.65, 920 + i * 160, 0.022);
  } else if (cue === 'knock') {
    // Three mundane wooden knocks on an office door
    for (const d of [0, 0.26, 0.52]) {
      tone(d, 310, 145, 0.075, 0.125);
      noise(d, 0.055, 860, 0.085);
    }
  } else if (cue === 'piano') {
    // Quiet, warm felt-piano chord for Janet's emotional decision
    [261.63, 329.63, 392, 493.88].forEach((hz, i) => {
      tone(i * 0.045, hz, hz * 0.998, 2.35, 0.036);
    });
    tone(0.18, 587.33, 586, 1.9, 0.024);
  } else if (cue === 'drawer') {
    // Heavy mahogany drawer glide + 6 ascending golden authorisation harp notes
    for (let i = 0; i < 6; i++) noise(i * 0.09, 0.18, 420 + i * 45, 0.052);
    tone(0.04, 175, 130, 0.42, 0.065);
    [392, 440, 523.25, 587.33, 659.25, 783.99].forEach((hz, i) => {
      tone(0.46 + i * 0.13, hz, hz * 1.004, 1.15, 0.044);
    });
  } else for (let i = 0; i < 9; i++) noise(i * 0.086, 0.103, 2950 + 820 * Math.sin(i), 0.047);
}
