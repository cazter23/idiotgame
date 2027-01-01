export const MIX = {
  /** Starting volume for a player who hasn't set their own. */
  defaultVolume: 0.72,
  /** Smooths volume changes and mute so they don't click, in seconds. */
  fade: 0.025,
  /** Drop a sound if loading delayed it past this many milliseconds. */
  maxCueDelayMs: 300,
  /** Horizontal offset from camera focus, in pixels, at which stereo panning reaches maxPan. */
  stereoRange: 560,
  /** Maximum stereo pan magnitude so off-center sounds stay anchored to the diorama. */
  maxPan: 0.65,
};

export const MENU = {
  /** Gain for Heaven HR paper flips and button clicks. */
  paperGain: 0.34,
  /** Gain for the rubber stamp thump and wood knock on the performance review. */
  stampGain: [0.46, 0.32],
  /** Delay before the rubber stamp lands, matching the CSS stamp drop animation, in seconds. */
  stampDelay: 0.28,
  /** Gain for the warm marimba flourish when starting a climb. */
  startGain: 0.42,
};

export const EFFECTS = {
  /** Gain of a gentle gust through a full-strength gust. */
  gustGain: [0.24, 0.62],
  /** Playback rate at each end of the gust strength range. */
  gustRate: [0.92, 1.12],
  /** Gain of the periodic alpine crosswind swell when a ridge gale begins blowing. */
  windGustGain: 0.24,
  /** Gain of the sky-rock summon swish when pressing Space/F. */
  summonGain: 0.28,
  /** Gain of the rising earth pillar rumble and its layered rock crunch. */
  earthRumbleGain: 0.44,
  earthCrunchGain: 0.38,
  /** Gain of a pillar crumbling when sinking early or shattering. */
  pillarSinkGain: 0.24,
  /** Gain of conjuring a Nimbus Cloud cushion and bouncing off it. */
  nimbusSpawnGain: 0.34,
  nimbusBounceGain: 0.44,
  /** Gain of a Growing Snowball crunching/breaking and a Hot-Spring Geyser rumbling/erupting. */
  snowballSmashGain: 0.38,
  geyserRumbleGain: 0.28,
  geyserEruptGain: 0.52,
  /** Gain of a nearby boulder landing and its layered stone crunch. */
  impactGain: 0.56,
  impactRockGain: 0.30,
  /** Gain of a sky rock splashing into a pond. */
  pondRockSplashGain: 0.66,
  /** Gain of breaking gravel from a small rock through a large one. */
  gravelGain: [0.26, 0.48],
  /** Gain of the debris burst layered onto larger boulder smashes. */
  burstGain: [0.10, 0.32],
  /** Playback rate drops as the rock gets larger. */
  gravelRate: [1.14, 0.84],
  /** Smallest and largest rock radii that change the sound, in simulation pixels. */
  gravelRadius: [18, 42],
  /** Gain of Gary entering a pond. */
  splashGain: 0.48,
  /** Minimum gap between splashes when Gary bobs at the surface, in milliseconds. */
  splashGapMs: 260,
  /** Gain and interval range (ms, shrinking as drowning gets critical) for underwater bubbles. */
  bubbleGain: 0.22,
  bubbleGapMs: [430, 175],
  /** Gain of the bear's growl and swat on maul. */
  roarGain: 0.52,
  maulWhackGain: 0.48,
  maulSwishGain: 0.34,
  /** Gain of a spooked bear's startled yelp and retreating paw thumps. */
  bearSpookGain: 0.36,
  bearScurryGain: 0.22,
  /** Gain of the mountain goat's windup bleat/paw, headbutt whack, pillar bonk, and dizzy spin. */
  goatWindupGain: 0.30,
  goatButtGain: 0.48,
  goatBonkGain: 0.44,
  goatDazedGain: 0.28,
  /** Gain of the beehive swarm burst, wind scatter, boulder knock-down, and stung death. */
  beeBurstGain: 0.40,
  beeScatterGain: 0.42,
  hiveKnockGain: 0.42,
  stungDeathGain: 0.44,
  /** Gain of cartoon death layers by kind. */
  splatGain: 0.50,
  punchDeathGain: 0.42,
  drownDeathGain: 0.46,
  spikeHitGain: 0.44,
  spikeBoingGain: 0.34,
  flattenImpactGain: 0.54,
  flattenDeflateGain: 0.42,
  pancakeSpringGain: 0.38,
  zapDeathGain: 0.46,
  /** Gain range for soft through hard ragdoll impacts. */
  thudGain: [0.15, 0.44],
  /** Closing speed in pixels per step at which ragdoll impacts reach full volume. */
  fullThudSpeed: 19,
  /** Amount the impact pitch drops as a hit gets harder. */
  thudRate: [1.16, 0.84],
  /** Gain of the corpse vanish poof and respawn pop-in. */
  poofGain: 0.44,
  respawnGain: 0.34,
  /** Gain of Gary's beanie or boot popping off. */
  souvenirGain: 0.24,
  /** Gain of the shrine's kalimba sparkle and celestial shimmer. */
  shrineGain: 0.46,
  shrineShimmerGain: 0.34,
  /** Gain of the real thunderclap and crisp crack on a lightning strike. */
  thunderGain: 0.68,
  lightningCrackGain: 0.38,
  lightningRodZapGain: 0.28,
  /** Gain of blowing the storm cloud apart with a gust. */
  cloudScatterGain: 0.42,
  /** Gain of the playful "not enough Faith" cue. */
  deniedGain: 0.34,
  /** Gain of the subtle wing-flutter when perched scatter birds flush from a nearby impact or gust. */
  birdFlutterGain: 0.12,
  /** Minimum gap between denied cues in milliseconds so mashing keys stays tidy. */
  deniedGapMs: 220,
  /** Horizontal distance from Gary, in pixels, at which distant rocks fall silent. */
  rockRange: 880,
  /** Gain of the inquisitive pop when Gary first spots a hazard ("?"). */
  noticeGain: 0.24,
  /** Gain of the hazard-tailored musical sting when Gary locks on ("!"). */
  obsessGain: 0.30,
  /** Minimum gap between obsession cues, in milliseconds, so nudges don't re-trigger it. */
  obsessGapMs: 900,
  /** Gain of Gary's cartoon hop and chasm leap. */
  hopGain: 0.24,
  chasmJumpGain: 0.34,
  /** Gain of Gary's woozy spin when gust-dazed. */
  dazedGain: 0.28,
  dazedYelpGain: 0.24,
  /** Gain of boot contacts. */
  footstepGain: 0.11,
  /** Gain of the summit victory fanfare, party popper and warm applause. */
  winFanfareGain: 0.52,
  winPopperGain: 0.42,
  winApplauseGain: 0.34,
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
  pitch: [940, 310],
  /** Gain range, rising as the rock falls. */
  gain: [0.025, 0.11],
  /** Relative gain of the subtle 2nd harmonic and breathy air noise so the slide whistle sounds wooden, not buzzy. */
  harmonic2Ratio: 0.16,
  breathRatio: 0.32,
  /** Smooths pitch and volume changes over a few frames, in seconds. */
  glide: 0.035,
};

export const AMBIENCE = {
  /** Subtle low rolling rumble under nearby ground boulders. */
  rumbleMaxGain: 0.11,
  rumbleMinSpeed: 3.5,
  rumbleFullSpeed: 13,
  rumbleMaxClearance: 42,
  /** Rising electric crackle & hum while a storm cloud charges over Gary. */
  stormMaxGain: 0.16,
  stormSparkRateHz: [4, 22],
  /** Buzzing bee swarm bed near hanging hives and active swarms. */
  beeMaxGain: 0.13,
  beeRange: 520,
  /** Gentle high-altitude breeze fading in smoothly as Gary climbs higher. */
  windStartAltM: 55,
  windFullAltM: 220,
  windMaxGain: 0.035,
  /** Extra continuous wind howl added while an alpine crosswind gust is telegraphing or blowing. */
  crosswindMaxGain: 0.085,
  /** Continuous low roar and snow-hiss bed during an avalanche telegraph and downhill chase. */
  avalancheMaxGain: 0.17,
  /** Gentle creek/waterfall bed swelling near ponds and midground waterfalls. */
  waterMaxGain: 0.065,
  waterRangePx: 760,
  /** Soft flapping cloth and low wooden creak accents near summit flags and windy ridges. */
  summitClothMaxGain: 0.055,
  summitCreakMaxGain: 0.028,
  summitRangePx: 680,
  /** Smoothing time constant for continuous beds, in seconds. */
  glide: 0.08,
};

export const GARY_VOICE = {
  /** Gain for spoken exclamations and short voicelines (notice, obsess, thanks, miracle, win). */
  lineGain: 0.38,
  /** Gain for short effort hops and physical impact grunts (hup, oof, ow). */
  gruntGain: 0.30,
  /** Gain for big comedic death yelps and screams. */
  deathGain: 0.40,
  /** Natural pitch variation around 1.0 so repeated grunts stay lively without sounding chipmunky. */
  jitter: 0.045,
  /** Minimum gap between hop grunts, in milliseconds. */
  hopGapMs: 850,
  /** Minimum gap between ragdoll impact grunts, in milliseconds. */
  thudGapMs: 420,
  /** Minimum ragdoll closing speed (px/step) required to trigger an oof/ow grunt. */
  thudMinSpeed: 7.5,
  /** Minimum gap between notice "?" voice reactions, in milliseconds. */
  noticeGapMs: 900,
  /** Suppress syllable babble for this long (ms) after a spoken Gary voiceline so he never talks over himself. */
  babbleSuppressMs: 1200,
};

export const VOICE = {
  /** Normal and excited real-voice babble syllable gains, respectively. */
  gain: [0.19, 0.25],
  /** Low-pass filter cutoff (Hz) keeping C3's bright gremlin syllables clear without harshness. */
  warmthHz: [4200, 5600],
  /** Base sample playback rate for relaxed speech and excited shouts. */
  pitch: [0.96, 1.12],
  /** Relative pitches for the rising and falling rhythm of a phrase. */
  contour: [0.94, 1.08, 0.98, 1.12, 1.02],
  /** Subtle per-syllable pitch variation so repeated lines feel lively, not robotic. */
  jitter: 0.05,
  /** Pitch lift on the last syllable of a question. */
  questionLift: 1.15,
  /** Pitch drop at the end of a statement. */
  finalDrop: 0.92,
  /** Normal and excited syllable spacing in seconds. */
  spacing: [0.126, 0.098],
  /** Extra silence between words, in seconds. */
  wordGap: 0.042,
  /** Shortest spacing allowed when fitting a line inside its bubble's lifetime. */
  minSpacing: 0.064,
  /** Upper limit on syllables in one babble so a long line doesn't dominate the mix. */
  maxSyllables: 10,
};

export const SOUNDTRACK = {
  /** Mix gain for the menu/review track (quiet screens, no competing SFX). */
  menuGain: 0.44,
  /** Mix gain for the Field Architect drafting-table soundtrack while editing courses. */
  editorGain: 0.38,
  /** Mix gain for the post-level performance review bossa lounge track. */
  summaryGain: 0.40,
  /** Mix gain for the One Last Miracle ending score. */
  endingGain: 0.50,
  /** Mix gain for campaign cutscene scores and thematic beds. */
  cutsceneGain: 0.44,
  /** Mix gain during the climb so the soundtrack sits warmly alongside Gary's voice and SFX. */
  climbGain: 0.36,
  /** Fade-in duration when a track starts from silence, in seconds. */
  fadeIn: 0.45,
  /** Crossfade duration when transitioning between menu and climb music, in seconds. */
  crossfade: 0.8,
  /** Fast fade-out when Gary reaches the summit so the fanfare resets the ear cleanly. */
  summitFadeOut: 0.35,
  /** Seconds before Score retries a soundtrack whose fetch/decode failed. */
  trackRetryCooldown: 20,
  /** Maximum fetch attempts per soundtrack in a session so persistent failures stay bounded. */
  trackMaxAttempts: 3,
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
