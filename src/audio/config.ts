export const MIX = {
  /** Starting volume for a player who hasn't set their own. */
  defaultVolume: 0.72,
  /** Smooths volume changes and mute so they don't click, in seconds. */
  fade: 0.025,
  /** Drop a sound if loading delayed it past this many milliseconds. */
  maxCueDelayMs: 300,
};

export const EFFECTS = {
  /** Gain of a gentle gust and a full-strength gust. */
  gustGain: [0.22, 0.72],
  /** Playback rate at each end of the gust strength range. */
  gustRate: [0.87, 1.15],
  /** Gain of the crumbling earth pillar. */
  earthGain: 0.57,
  /** Gain of a nearby boulder landing. */
  impactGain: 0.61,
  /** Gain of breaking gravel from a small rock through a large one. */
  gravelGain: [0.24, 0.46],
  /** Playback rate drops as the rock gets larger. */
  gravelRate: [1.15, 0.83],
  /** Smallest and largest rock radii that change the sound, in simulation pixels. */
  gravelRadius: [18, 42],
  /** Gain of Gary entering a pond. */
  splashGain: 0.48,
  /** Minimum gap between splashes when Gary bobs at the surface, in milliseconds. */
  splashGapMs: 260,
  /** Gain of the bear's growl. */
  roarGain: 0.56,
  /** Gain of the cartoon death splat. */
  splatGain: 0.60,
  /** Gain range for soft through hard ragdoll impacts. */
  thudGain: [0.16, 0.48],
  /** Closing speed in pixels per step at which ragdoll impacts reach full volume. */
  fullThudSpeed: 19,
  /** Amount the impact pitch drops as a hit gets harder. */
  thudRate: [1.20, 0.82],
  /** Gain of the respawn puff. */
  poofGain: 0.46,
  /** Gain of the shrine's ascending bells. */
  shrineGain: 0.52,
  /** Gain of the crack of a lightning bolt, and of the thunder rolling after it. */
  thunderGain: [0.75, 0.6],
  /** Playback rate of the crack and the thunder (slowed right down, it rumbles). */
  thunderRate: [1.35, 0.45],
  /** Horizontal distance from Gary, in pixels, at which distant rocks fall silent. */
  rockRange: 880,
  /** Gain of the cartoon perk-up cue when Gary locks onto a hazard. */
  obsessGain: 0.14,
  /** Minimum gap between obsession cues, in milliseconds, so nudges don't re-trigger it. */
  obsessGapMs: 900,
};

export const WHISTLE = {
  /** Minimum downward speed in pixels per step before a rock starts whistling. */
  minSpeed: 4,
  /** A bouncing rolling boulder's whistle reaches the bottom of its pitch bend at this downward speed. (A rock from
   *  the sky slides by height instead, from POWERS.boulder.dropHeight down to the ground.) */
  fullSpeed: 23,
  /** Clearance under the rock, in pixels, below which it's too close to the ground to whistle. */
  minClearance: 16,
  /** Pitch in hertz glides down as the rock falls. */
  pitch: [990, 325],
  /** Gain range, rising as the rock falls. */
  gain: [0.035, 0.15],
  /** Smooths pitch and volume changes over a few frames, in seconds. */
  glide: 0.035,
};

export const VOICE = {
  /** Normal and excited vowel gains, respectively. */
  gain: [0.31, 0.42],
  /** Base sample playback rate for relaxed speech and excited shouts. */
  pitch: [0.96, 1.39],
  /** Relative pitches for the rising and falling rhythm of a phrase. */
  contour: [0.94, 1.08, 1.00, 1.17],
  /** Pitch lift on the last syllable of a question. */
  questionLift: 1.24,
  /** Pitch drop at the end of a statement. */
  finalDrop: 0.91,
  /** Normal and excited syllable spacing in seconds. */
  spacing: [0.132, 0.102],
  /** Extra silence between words, in seconds. */
  wordGap: 0.045,
  /** Shortest spacing allowed when fitting a line inside its bubble's lifetime. */
  minSpacing: 0.062,
  /** Upper limit on syllables in one babble so a long line doesn't dominate the mix. */
  maxSyllables: 12,
};

export const SOUNDTRACK = {
  /** Mix gain for the menu/review track (quiet screens, no competing SFX). */
  menuGain: 0.34,
  /** Mix gain during the climb so Gary's babble and hazard cues cut through clearly. */
  climbGain: 0.24,
  /** Fade-in duration when a track starts from silence, in seconds. */
  fadeIn: 0.45,
  /** Crossfade duration when transitioning between menu and climb music, in seconds. */
  crossfade: 0.8,
  /** Amplitude threshold used to trim leading/trailing MP3 encoder padding for tighter loops. */
  silenceThreshold: 0.004,
};

export const MUSIC = {
  /** Calm walking tempo and the faster tempo while Gary is obsessed, in beats per minute. */
  tempo: [84, 116],
  /** Schedule this far ahead in seconds to keep notes steady across render frames. */
  lookahead: 0.085,
  /** Give the first note a little lead time in seconds when starting or resuming. */
  lead: 0.018,
  /** Gain of the walking melody. */
  melodyGain: 0.071,
  /** Gain of the bass notes under the melody. */
  bassGain: 0.075,
  /** Gain of the extra syncopated notes while Gary is obsessed. */
  chaseGain: 0.066,
  /** Pluck attack time in seconds. */
  attack: 0.013,
  /** Decay time of melody, bass and chase notes, in seconds. */
  duration: { melody: 0.34, bass: 0.58, chase: 0.17 },
  /** Bass notes in MIDI pitch for the four measures of the loop. */
  bass: [48, 45, 41, 43],
  /** Main tune in MIDI pitch, with one entry per quarter note and null for a rest. */
  melody: [72, null, 76, 79, 76, 72, 69, null, 65, 69, 72, null, 74, 71, 67, 71],
  /** Offbeat chase notes in MIDI pitch. They follow the same chords as the main tune. */
  chase: [76, 84, 79, 84, 72, 81, 76, 81, 69, 77, 72, 77, 71, 79, 74, 79],
};
