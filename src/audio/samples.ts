import type { HazardKind } from '../sim/hazards/hazard';
import type { LevelDef } from '../sim/level';

/**
 * Manifest of all SFX clips under `public/assets/audio/`.
 * Tiny percussive clips (<15 KB) stay 24 kHz mono WAV for zero-latency onset across all browsers (including Safari);
 * voice lines and longer SFX use mono 96 kbps MP3, and music/stingers use stereo MP3 to keep bundle weight small.
 */
export const CLIP_FILES = {
  // Wind & air
  gustLight: 'sfx-kit/whoosh-fast-medium.wav',
  gustMed: 'sfx-kit/whoosh-medium-medium.mp3',
  gustStrong: 'sfx-kit/whoosh-medium-hard.mp3',
  swishMed: 'sfx-kit/swish-medium.wav',
  swishHard: 'sfx-kit/swish-hard.wav',

  // Earth, stone & impacts
  earthRumble: 'sfx-kit/bass-rumble-short.mp3',
  impactHeavy1: 'sfx-kit/impact-deep-hard.mp3',
  impactHeavy2: 'sfx-kit/impact-heavy-hard.wav',
  impactSoft: 'sfx-kit/impact-deep-soft.mp3',
  rockBreak1: 'kenney/impactMining_000.mp3',
  rockBreak2: 'kenney/impactMining_001.mp3',
  rockBreak3: 'kenney/impactMining_002.mp3',
  debrisBurst: 'sfx-kit/appear-burst.mp3',

  // Water
  splash: 'sfx-kit/props-splash.mp3',
  bubbleSmall: 'sfx-kit/pop-small-bubble.wav',
  bubbleMed: 'sfx-kit/pop-medium-bubble.wav',
  bubbleLarge: 'sfx-kit/pop-large-bubble.wav',
  drownGurgle: 'sfx-kit/transform-empty.mp3',

  // Cartoon slapstick & physical hits
  roar: 'roar.mp3',
  splat: 'splat.wav',
  punchHeavy1: 'kenney/impactPunch_heavy_000.mp3',
  punchHeavy2: 'kenney/impactPunch_heavy_001.mp3',
  thud1: 'kenney/impactSoft_heavy_000.mp3',
  thud2: 'kenney/impactSoft_heavy_001.mp3',
  thud3: 'kenney/impactSoft_heavy_002.mp3',
  bonk1: 'kenney/impactWood_medium_000.wav',
  bonk2: 'kenney/impactWood_medium_001.wav',
  woodHeavy: 'kenney/impactWood_heavy_000.wav',
  spikeHit1: 'kenney/impactMetal_medium_000.wav',
  spikeHit2: 'kenney/impactMetal_medium_001.wav',
  deflate: 'sfx-kit/transform-deflate.mp3',
  springBoing: 'sfx-kit/move-spring.mp3',
  dazedSpin: 'sfx-kit/move-spin.mp3',
  boing1: 'ezduzziteh/bing_01.mp3',
  boing2: 'ezduzziteh/bing_02.wav',
  bloop: 'ezduzziteh/bloop.wav',
  hopPlup: 'ezduzziteh/plup.wav',
  yelp: 'ezduzziteh/uah.wav',

  // Storm & electricity
  thunder: 'sfx-kit/cinematic-thunder-big.mp3',
  zap: 'sfx-kit/digital-interference.mp3',
  cloudScatter: 'sfx-kit/appear-dissolve.mp3',

  // Footsteps (grass, wood bridge, stone/pillar)
  stepGrass1: 'kenney/footstep_grass_000.wav',
  stepGrass2: 'kenney/footstep_grass_001.wav',
  stepGrass3: 'kenney/footstep_grass_002.wav',
  stepWood1: 'kenney/footstep_wood_000.wav',
  stepWood2: 'kenney/footstep_wood_001.wav',
  stepWood3: 'kenney/footstep_wood_002.wav',
  stepStone1: 'kenney/footstep_concrete_000.wav',
  stepStone2: 'kenney/footstep_concrete_001.wav',
  stepStone3: 'kenney/footstep_concrete_002.wav',

  // Alerts, magic, shrines, respawn & celebration
  noticePop: 'sfx-kit/pop-medium-in.wav',
  respawnPop: 'sfx-kit/pop-large-in.wav',
  obsessAlert: 'sfx-kit/notification-alert-soft.mp3',
  obsessBubble: 'sfx-kit/notification-message-in-soft.mp3',
  obsessCoin: 'sfx-kit/tone-ding-high.mp3',
  deniedKnock: 'sfx-kit/notification-failure-knock.wav',
  deniedWobble: 'sfx-kit/notification-failure-wobble.mp3',
  shrineChime: 'sfx-kit/notification-success-sparkle.mp3',
  shrineShimmer: 'sfx-kit/shimmer-medium-sparkle.mp3',
  poof: 'sfx-kit/appear-poof.mp3',
  winFanfare: 'sfx-kit/sting-playful-long.mp3',
  winPopper: 'sfx-kit/celebration-popper.mp3',
  winApplause: 'sfx-kit/celebration-applause-small.mp3',

  // Heaven HR menu foley
  menuPageTurn: 'sfx-kit/props-page-turn.mp3',
  menuPaperTouch: 'sfx-kit/foley-paper-touch.wav',
  menuBookFlip1: 'kenney/bookFlip1.mp3',
  menuBookFlip2: 'kenney/bookFlip2.mp3',
  menuBookClose: 'sfx-kit/props-book-close.wav',
  menuStart: 'sfx-kit/sting-warm-short.mp3',

  // Gary's custom voicelines & grunts (Gemini 3.8 Flash TTS)
  garyHuh1: 'gary/huh-1.wav',
  garyHuh2: 'gary/huh-2.mp3',
  garyHuh3: 'gary/huh-3.mp3',
  garyOoh: 'gary/ooh-1.mp3',
  garyOoh2: 'gary/ooh-2.mp3',
  garyOoh3: 'gary/ooh-3.mp3',
  garyObsessBear: 'gary/obsess-bear.mp3',
  garyObsessPond: 'gary/obsess-pond.mp3',
  garyObsessChasm: 'gary/obsess-chasm.mp3',
  garyObsessBoulder: 'gary/obsess-boulder.mp3',
  garyObsessStorm: 'gary/obsess-storm.mp3',
  garyObsessGoat: 'gary/obsess-goat.mp3',
  garyObsessBeehive: 'gary/obsess-beehive.mp3',
  garyObsessGeyser: 'gary/obsess-geyser.mp3',
  garyObsessLava: 'gary/obsess-lava.mp3',
  garyObsessChomper: 'gary/obsess-chomper.mp3',
  garyObsessSnowball: 'gary/obsess-snowball.mp3',
  garyObsessSnowpatch: 'gary/obsess-snowpatch.mp3',
  garyObsessAvalanche: 'gary/obsess-avalanche.mp3',
  garyObsessTree: 'gary/obsess-tree.mp3',
  garyObsessLavaBomb: 'gary/obsess-lavabomb.mp3',
  garyObsessPendulum: 'gary/obsess-pendulum.mp3',
  garyObsessPrism: 'gary/obsess-prism.mp3',
  garyObsessQuicksand: 'gary/obsess-quicksand.mp3',
  garyObsessDustDevil: 'gary/obsess-dustdevil.mp3',
  garyObsessStamp: 'gary/obsess-stamp.mp3',
  garyObsessTube: 'gary/obsess-tube.mp3',
  garyObsessMonitor: 'gary/obsess-monitor.mp3',
  garyObsessDome: 'gary/obsess-dome.mp3',
  garyObsessFlare: 'gary/obsess-flare.mp3',
  garyHop1: 'gary/hop-1.wav',
  garyHop2: 'gary/hop-2.mp3',
  garyJump1: 'gary/jump-1.mp3',
  garyJump2: 'gary/jump-2.mp3',
  garyWhoa1: 'gary/whoa-1.wav',
  garyWhoa2: 'gary/whoa-2.mp3',
  garyDazed: 'gary/dazed-1.mp3',
  garyDazed2: 'gary/dazed-2.mp3',
  garyStartled: 'gary/startled.mp3',
  garyStartled2: 'gary/startled-2.mp3',
  garyOof1: 'gary/oof-1.wav',
  garyOof2: 'gary/oof-2.mp3',
  garyOw1: 'gary/ow-1.mp3',
  garyOw2: 'gary/ow-2.mp3',
  garyDive1: 'gary/dive-1.mp3',
  garyDive2: 'gary/dive-2.mp3',
  garyDeathFlung: 'gary/death-flung.mp3',
  garyDeathSpiked: 'gary/death-spiked.mp3',
  garyDeathFlat: 'gary/death-flat.mp3',
  garyDeathDrown: 'gary/death-drown.mp3',
  garyDeathZapped: 'gary/death-zapped.mp3',
  garyDeathToasted: 'gary/death-toasted.mp3',
  garyDeathStung: 'gary/death-stung.mp3',
  garyDeathSnowballed: 'gary/death-snowballed.mp3',
  garyDeathChomped: 'gary/death-chomped.mp3',
  garyDeathQuicksunk: 'gary/death-quicksunk.mp3',
  garyDeathScorched: 'gary/death-scorched.mp3',
  garyDeathGonged: 'gary/death-gonged.mp3',
  garyDeathStamped: 'gary/death-stamped.mp3',
  garyDeathReturned: 'gary/death-returned.mp3',
  garyAww: 'gary/aww.mp3',
  garyAww2: 'gary/aww-2.mp3',
  garyAww3: 'gary/aww-3.mp3',
  garyThanks1: 'gary/thanks-1.mp3',
  garyThanks2: 'gary/thanks-2.mp3',
  garyThanks3: 'gary/thanks-3.mp3',
  garyMiracle: 'gary/miracle.mp3',
  garyMiracle2: 'gary/miracle-2.mp3',
  garyMiracle3: 'gary/miracle-3.mp3',
  garyRespawn1: 'gary/respawn-1.mp3',
  garyRespawn2: 'gary/respawn-2.mp3',
  garyRespawn3: 'gary/respawn-3.mp3',
  garyPowerNimbus: 'gary/power-nimbus.mp3',
  garyPowerTether: 'gary/power-tether.mp3',
  garyPowerChrono: 'gary/power-chrono.mp3',
  garyBeePanic: 'gary/bee-panic.mp3',
  garyClutch1: 'gary/clutch-1.mp3',
  garyHotFoot: 'gary/hot-foot.mp3',
  garyTubeWhee: 'gary/tube-whee.mp3',
  garyAuditorUhOh: 'gary/auditor-uhoh.mp3',
  garyWin: 'gary/win.mp3',
  garyWin2: 'gary/win-2.mp3',
  garySunBoop2: 'gary/sun-boop-2.mp3',
  garyFinaleStars: 'gary/finale-stars.mp3',
  garyFinaleMoon: 'gary/finale-moon.mp3',
  garyFinaleNext: 'gary/finale-next.mp3',

  // Gary's real-voice babble syllables (Gemini 3.8 Flash TTS)
  'voice-a': 'voice-a.wav',
  'voice-e': 'voice-e.wav',
  'voice-i': 'voice-i.wav',
  'voice-o': 'voice-o.wav',
  'voice-u': 'voice-u.wav',
} as const;

export type Clip = keyof typeof CLIP_FILES;

export const MENU_CLIPS: readonly Clip[] = [
  'menuPageTurn',
  'menuPaperTouch',
  'menuBookFlip1',
  'menuBookFlip2',
  'menuBookClose',
  'woodHeavy',
  'menuStart',
];

/** Minimal core gameplay SFX preloaded alongside menu foley at boot so first gestures feel instant. */
export const TIER1_CORE_CLIPS: readonly Clip[] = [
  'gustLight',
  'gustMed',
  'noticePop',
  'deniedKnock',
  'hopPlup',
  'stepGrass1',
];

/** Tier 1 (boot/title): Menu clips + minimal core SFX only. */
export const TIER1_CLIPS: readonly Clip[] = [...MENU_CLIPS, ...TIER1_CORE_CLIPS];

/** Tier 2 core bank: powers, footsteps, Gary basic reactions, shrines, impacts and babble vowels. */
export const CORE_GAMEPLAY_CLIPS: readonly Clip[] = [
  'gustStrong',
  'swishMed',
  'earthRumble',
  'rockBreak1',
  'rockBreak2',
  'rockBreak3',
  'impactHeavy1',
  'impactHeavy2',
  'impactSoft',
  'debrisBurst',
  'deflate',
  'springBoing',
  'splat',
  'punchHeavy1',
  'punchHeavy2',
  'thud1',
  'thud2',
  'thud3',
  'bonk1',
  'bonk2',
  'dazedSpin',
  'bloop',
  'obsessAlert',
  'obsessBubble',
  'deniedWobble',
  'shrineChime',
  'shrineShimmer',
  'poof',
  'respawnPop',
  'stepGrass2',
  'stepGrass3',
  'stepStone1',
  'stepStone2',
  'stepStone3',
  'voice-a',
  'voice-e',
  'voice-i',
  'voice-o',
  'voice-u',
  'garyHuh1',
  'garyHuh2',
  'garyHuh3',
  'garyOoh',
  'garyOoh2',
  'garyOoh3',
  'garyHop1',
  'garyHop2',
  'garyWhoa1',
  'garyWhoa2',
  'garyDazed',
  'garyDazed2',
  'garyOof1',
  'garyOof2',
  'garyOw1',
  'garyOw2',
  'garyDeathFlung',
  'garyDeathFlat',
  'garyAww',
  'garyAww2',
  'garyAww3',
  'garyThanks1',
  'garyThanks2',
  'garyThanks3',
  'garyMiracle',
  'garyMiracle2',
  'garyMiracle3',
  'garyRespawn1',
  'garyRespawn2',
  'garyRespawn3',
  'garyClutch1',
];

/** Hazard-specific SFX & voice banks loaded selectively based on the active mountain. */
export const HAZARD_CLIPS: Record<HazardKind, readonly Clip[]> = {
  pond: [
    'splash',
    'bubbleSmall',
    'bubbleMed',
    'bubbleLarge',
    'drownGurgle',
    'obsessBubble',
    'garyObsessPond',
    'garyDive1',
    'garyDive2',
    'garyDeathDrown',
  ],
  bear: ['roar', 'punchHeavy1', 'punchHeavy2', 'swishHard', 'yelp', 'garyObsessBear', 'garyDeathFlung'],
  goat: [
    'yelp',
    'punchHeavy1',
    'punchHeavy2',
    'boing1',
    'boing2',
    'bonk1',
    'bonk2',
    'dazedSpin',
    'stepStone1',
    'stepStone2',
    'garyObsessGoat',
    'garyWhoa1',
    'garyWhoa2',
  ],
  beehive: [
    'swishHard',
    'obsessAlert',
    'cloudScatter',
    'bonk1',
    'bonk2',
    'hopPlup',
    'boing1',
    'boing2',
    'poof',
    'garyObsessBeehive',
    'garyBeePanic',
    'garyDeathStung',
    'garyWhoa1',
    'garyWhoa2',
    'garyThanks1',
    'garyThanks2',
    'garyOw1',
    'garyOw2',
  ],
  chasm: [
    'obsessCoin',
    'boing1',
    'boing2',
    'spikeHit1',
    'spikeHit2',
    'stepWood1',
    'stepWood2',
    'stepWood3',
    'garyObsessChasm',
    'garyJump1',
    'garyJump2',
    'garyDeathSpiked',
  ],
  boulder: [
    'rockBreak1',
    'rockBreak2',
    'rockBreak3',
    'impactHeavy1',
    'impactHeavy2',
    'impactSoft',
    'debrisBurst',
    'deflate',
    'springBoing',
    'garyObsessBoulder',
    'garyDeathFlat',
  ],
  snowball: [
    'impactSoft',
    'debrisBurst',
    'poof',
    'bonk1',
    'bonk2',
    'springBoing',
    'garyObsessSnowball',
    'garyDeathSnowballed',
  ],
  snowballPatch: [
    'impactSoft',
    'debrisBurst',
    'poof',
    'bonk1',
    'springBoing',
    'garyObsessSnowpatch',
    'garyDeathSnowballed',
  ],
  avalanche: [
    'earthRumble',
    'rockBreak1',
    'debrisBurst',
    'impactHeavy1',
    'gustStrong',
    'poof',
    'garyObsessAvalanche',
    'garyDeathSnowballed',
  ],
  cornice: ['rockBreak1', 'rockBreak2', 'earthRumble', 'debrisBurst', 'poof'],
  fallingTree: ['stepWood1', 'stepWood2', 'earthRumble', 'impactHeavy1', 'debrisBurst', 'boing1', 'garyObsessTree'],
  geyser: [
    'earthRumble',
    'splash',
    'bubbleSmall',
    'bubbleMed',
    'bubbleLarge',
    'gustStrong',
    'obsessBubble',
    'garyObsessGeyser',
  ],
  chomper: ['bonk1', 'bonk2', 'punchHeavy1', 'punchHeavy2', 'rockBreak1', 'boing1', 'boing2', 'garyObsessChomper', 'garyDeathChomped'],
  lava: ['splash', 'bubbleLarge', 'poof', 'obsessBubble', 'garyObsessLava', 'garyHotFoot', 'garyDeathToasted'],
  blowhole: ['earthRumble', 'gustStrong', 'splash', 'bubbleLarge', 'poof', 'garyDeathToasted'],
  lavaBomb: ['splash', 'bubbleLarge', 'poof', 'garyObsessLavaBomb', 'garyHotFoot', 'garyDeathToasted'],
  crumbleBridge: ['rockBreak1', 'rockBreak2', 'earthRumble', 'debrisBurst'],
  movingPlatform: ['earthRumble', 'stepStone1', 'stepStone2'],
  rotatingSlab: ['earthRumble', 'stepStone1', 'stepStone2', 'boing1'],
  sunPendulum: ['impactHeavy1', 'impactHeavy2', 'spikeHit1', 'spikeHit2', 'shrineShimmer', 'garyObsessPendulum', 'garyDeathGonged'],
  solarPrism: ['zap', 'shrineShimmer', 'poof', 'garyObsessPrism', 'garyDeathScorched'],
  updraft: ['gustLight', 'swishMed'],
  mushroom: ['springBoing', 'boing1', 'boing2'],
  dustDevil: ['gustStrong', 'swishHard', 'swishMed', 'poof', 'garyObsessDustDevil', 'garyDeathFlung'],
  quicksand: ['bubbleSmall', 'bubbleMed', 'bubbleLarge', 'drownGurgle', 'poof', 'obsessBubble', 'garyObsessQuicksand', 'garyDeathQuicksunk'],
  storm: ['thunder', 'zap', 'cloudScatter', 'garyObsessStorm', 'garyDeathZapped', 'garyStartled', 'garyStartled2'],
  rubberStamp: ['impactHeavy1', 'splat', 'springBoing', 'bonk1', 'bonk2', 'deflate', 'garyObsessStamp', 'garyDeathStamped', 'garyAuditorUhOh'],
  soulTube: ['gustStrong', 'noticePop', 'shrineShimmer', 'swishHard', 'hopPlup', 'garyObsessTube', 'garyTubeWhee', 'garyDeathReturned'],
  hallMonitor: ['obsessAlert', 'boing1', 'boing2', 'bonk1', 'bonk2', 'garyObsessMonitor', 'garyWhoa1', 'garyWhoa2'],
  starlightDome: ['shrineShimmer', 'garyObsessDome'],
  sunFlare: ['shrineShimmer', 'gustStrong', 'zap', 'poof', 'garyObsessFlare', 'garyDeathScorched'],
  lureSign: ['woodHeavy', 'hopPlup', 'debrisBurst', 'poof'],
};

/** Summit celebration stingers loaded in low-priority idle batches during the climb. */
export const SUMMIT_CLIPS: readonly Clip[] = [
  'winFanfare',
  'winPopper',
  'winApplause',
  'garyWin',
  'garyWin2',
  'garySunBoop2',
  'garyFinaleStars',
  'garyFinaleMoon',
  'garyFinaleNext',
  'garyPowerNimbus',
  'garyPowerTether',
  'garyPowerChrono',
];

/** Returns which hazard kinds appear on a level so Tier 2 can prioritize only what's needed. */
export function levelHazardKinds(level: LevelDef): HazardKind[] {
  const kinds: HazardKind[] = [];
  if (level.ponds.length > 0) kinds.push('pond');
  if (level.bears.length > 0) kinds.push('bear');
  if ((level.goats?.length ?? 0) > 0) kinds.push('goat');
  if ((level.beehives?.length ?? 0) > 0) kinds.push('beehive');
  if (level.chasms.length > 0) kinds.push('chasm');
  if (level.boulderZones.length > 0) kinds.push('boulder');
  if ((level.snowballZones?.length ?? 0) > 0) kinds.push('snowball');
  if ((level.geysers?.length ?? 0) > 0) kinds.push('geyser');
  if ((level.chompers?.length ?? 0) > 0) kinds.push('chomper');
  if ((level.lavaPits?.length ?? 0) > 0) kinds.push('lava');
  if ((level.lavaVents?.length ?? 0) > 0) kinds.push('lavaBomb');
  if ((level.crumbleBridges?.length ?? 0) > 0) kinds.push('crumbleBridge');
  if ((level.movingPlatforms?.length ?? 0) > 0) kinds.push('movingPlatform');
  if ((level.sunPendulums?.length ?? 0) > 0) kinds.push('sunPendulum');
  if ((level.solarPrisms?.length ?? 0) > 0) kinds.push('solarPrism');
  if ((level.updrafts?.length ?? 0) > 0) kinds.push('updraft');
  if ((level.mushrooms?.length ?? 0) > 0) kinds.push('mushroom');
  if ((level.dustDevils?.length ?? 0) > 0) kinds.push('dustDevil');
  if ((level.quicksands?.length ?? 0) > 0) kinds.push('quicksand');
  if ((level.rubberStamps?.length ?? 0) > 0) kinds.push('rubberStamp');
  if ((level.soulTubes?.length ?? 0) > 0) kinds.push('soulTube');
  if ((level.hallMonitors?.length ?? 0) > 0) kinds.push('hallMonitor');
  if ((level.starlightDomes?.length ?? 0) > 0) kinds.push('starlightDome');
  if ((level.sunFlares?.length ?? 0) > 0) kinds.push('sunFlare');
  if (level.storms.length > 0) kinds.push('storm');
  return kinds;
}

/** Builds deduplicated Tier 2 priority and idle clip lists tailored to a mountain. */
export function clipsForLevel(level?: LevelDef): { priority: Clip[]; idle: Clip[] } {
  const tier1 = new Set<Clip>(TIER1_CLIPS);
  const seen = new Set<Clip>(tier1);
  const priority: Clip[] = [];
  const push = (list: readonly Clip[], target: Clip[]) => {
    for (const clip of list) {
      if (seen.has(clip)) continue;
      seen.add(clip);
      target.push(clip);
    }
  };
  push(CORE_GAMEPLAY_CLIPS, priority);
  if (level) {
    for (const kind of levelHazardKinds(level)) {
      push(HAZARD_CLIPS[kind], priority);
    }
  }
  const idle: Clip[] = [];
  push(SUMMIT_CLIPS, idle);
  return { priority, idle };
}

export const MUSIC_TRACKS = [
  'menu',
  'editor',
  'climb',
  'blunder',
  'wipeout',
  'sizzle',
  'mirage',
  'audacity',
  'summary',
  'ending',
  'cutscene-hr-bossa',
  'cutscene-gary-whimsy',
  'cutscene-auditor-loop',
  'cutscene-003b-someone-there',
  'cutscene-004a-tiki-contrast',
  'cutscene-004b-review',
  'cutscene-005a-mirage-mural',
  'cutscene-005b-the-door',
  'cutscene-006a-intake-lobby',
  'cutscene-006b-front-porch',
] as const;
export type MusicTrack = (typeof MUSIC_TRACKS)[number];

/** Picks the looping climb soundtrack for a mountain (or null for ambient-only 'none'), falling back to Sunny Foothills. */
export function trackForLevel(level?: Pick<LevelDef, 'id' | 'musicTrack'> | string): MusicTrack | null {
  const id = typeof level === 'object' && level ? level.id : level;
  if (typeof level === 'object' && level?.musicTrack) {
    if (level.musicTrack === 'none') return null;
    if ((MUSIC_TRACKS as readonly string[]).includes(level.musicTrack)) {
      return level.musicTrack as MusicTrack;
    }
  }
  if (id === 'mt-blunder') return 'blunder';
  if (id === 'mt-wipeout') return 'wipeout';
  if (id === 'mt-sizzle') return 'sizzle';
  if (id === 'mt-mirage') return 'mirage';
  if (id === 'mt-audacity') return 'audacity';
  return 'climb';
}

function audioBaseUrl(): string {
  return import.meta.env?.BASE_URL ?? '/';
}

export async function fetchClipBuffer(name: Clip): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(`${audioBaseUrl()}assets/audio/${CLIP_FILES[name]}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.arrayBuffer();
  } catch (error) {
    console.warn(`Could not load audio clip "${name}".`, error);
    return null;
  }
}

export function musicFile(name: MusicTrack): string {
  if (name === 'ending') return 'music-ending-v2.mp3';
  return name.startsWith('cutscene-') ? `${name}.mp3` : `music-${name}.mp3`;
}

export async function fetchTrackBuffer(name: MusicTrack): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(`${audioBaseUrl()}assets/audio/${musicFile(name)}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.arrayBuffer();
  } catch (error) {
    console.warn(`Could not load soundtrack "${name}".`, error);
    return null;
  }
}
