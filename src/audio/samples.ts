import type { HazardKind } from '../sim/hazards/hazard';
import type { LevelDef } from '../sim/level';

/**
 * Manifest of all SFX clips under `public/assets/audio/`.
 * Short percussive clips use 24 kHz mono WAV for zero-latency onset across all browsers (including Safari);
 * longer stingers and ambient impacts use stereo MP3 to keep total bundle weight small.
 */
export const CLIP_FILES = {
  // Wind & air
  gustLight: 'sfx-kit/whoosh-fast-medium.wav',
  gustMed: 'sfx-kit/whoosh-medium-medium.wav',
  gustStrong: 'sfx-kit/whoosh-medium-hard.wav',
  swishMed: 'sfx-kit/swish-medium.wav',
  swishHard: 'sfx-kit/swish-hard.wav',

  // Earth, stone & impacts
  earthRumble: 'sfx-kit/bass-rumble-short.wav',
  impactHeavy1: 'sfx-kit/impact-deep-hard.wav',
  impactHeavy2: 'sfx-kit/impact-heavy-hard.wav',
  impactSoft: 'sfx-kit/impact-deep-soft.wav',
  rockBreak1: 'kenney/impactMining_000.wav',
  rockBreak2: 'kenney/impactMining_001.wav',
  rockBreak3: 'kenney/impactMining_002.wav',
  debrisBurst: 'sfx-kit/appear-burst.wav',

  // Water
  splash: 'sfx-kit/props-splash.wav',
  bubbleSmall: 'sfx-kit/pop-small-bubble.wav',
  bubbleMed: 'sfx-kit/pop-medium-bubble.wav',
  bubbleLarge: 'sfx-kit/pop-large-bubble.wav',
  drownGurgle: 'sfx-kit/transform-empty.wav',

  // Cartoon slapstick & physical hits
  roar: 'roar.wav',
  splat: 'splat.wav',
  punchHeavy1: 'kenney/impactPunch_heavy_000.wav',
  punchHeavy2: 'kenney/impactPunch_heavy_001.wav',
  thud1: 'kenney/impactSoft_heavy_000.wav',
  thud2: 'kenney/impactSoft_heavy_001.wav',
  thud3: 'kenney/impactSoft_heavy_002.wav',
  bonk1: 'kenney/impactWood_medium_000.wav',
  bonk2: 'kenney/impactWood_medium_001.wav',
  woodHeavy: 'kenney/impactWood_heavy_000.wav',
  spikeHit1: 'kenney/impactMetal_medium_000.wav',
  spikeHit2: 'kenney/impactMetal_medium_001.wav',
  deflate: 'sfx-kit/transform-deflate.wav',
  springBoing: 'sfx-kit/move-spring.wav',
  dazedSpin: 'sfx-kit/move-spin.wav',
  boing1: 'ezduzziteh/bing_01.wav',
  boing2: 'ezduzziteh/bing_02.wav',
  bloop: 'ezduzziteh/bloop.wav',
  hopPlup: 'ezduzziteh/plup.wav',
  yelp: 'ezduzziteh/uah.wav',

  // Storm & electricity
  thunder: 'sfx-kit/cinematic-thunder-big.mp3',
  zap: 'sfx-kit/digital-interference.wav',
  cloudScatter: 'sfx-kit/appear-dissolve.wav',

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
  obsessAlert: 'sfx-kit/notification-alert-soft.wav',
  obsessBubble: 'sfx-kit/notification-message-in-soft.wav',
  obsessCoin: 'sfx-kit/tone-ding-high.wav',
  deniedKnock: 'sfx-kit/notification-failure-knock.wav',
  deniedWobble: 'sfx-kit/notification-failure-wobble.wav',
  shrineChime: 'sfx-kit/notification-success-sparkle.wav',
  shrineShimmer: 'sfx-kit/shimmer-medium-sparkle.wav',
  poof: 'sfx-kit/appear-poof.wav',
  winFanfare: 'sfx-kit/sting-playful-long.mp3',
  winPopper: 'sfx-kit/celebration-popper.wav',
  winApplause: 'sfx-kit/celebration-applause-small.mp3',

  // Heaven HR menu foley
  menuPageTurn: 'sfx-kit/props-page-turn.wav',
  menuPaperTouch: 'sfx-kit/foley-paper-touch.wav',
  menuBookFlip1: 'kenney/bookFlip1.wav',
  menuBookFlip2: 'kenney/bookFlip2.wav',
  menuBookClose: 'sfx-kit/props-book-close.wav',
  menuStart: 'sfx-kit/sting-warm-short.mp3',

  // Gary's custom voicelines & grunts (Gemini 3.8 Flash TTS)
  garyHuh1: 'gary/huh-1.wav',
  garyHuh2: 'gary/huh-2.wav',
  garyHuh3: 'gary/huh-3.wav',
  garyOoh: 'gary/ooh-1.wav',
  garyOoh2: 'gary/ooh-2.wav',
  garyOoh3: 'gary/ooh-3.wav',
  garyObsessBear: 'gary/obsess-bear.wav',
  garyObsessPond: 'gary/obsess-pond.wav',
  garyObsessChasm: 'gary/obsess-chasm.wav',
  garyObsessBoulder: 'gary/obsess-boulder.wav',
  garyObsessStorm: 'gary/obsess-storm.wav',
  garyObsessGoat: 'gary/obsess-goat.wav',
  garyObsessBeehive: 'gary/obsess-beehive.wav',
  garyObsessGeyser: 'gary/obsess-geyser.wav',
  garyObsessLava: 'gary/obsess-lava.wav',
  garyObsessChomper: 'gary/obsess-chomper.wav',
  garyObsessSnowball: 'gary/obsess-snowball.wav',
  garyObsessSnowpatch: 'gary/obsess-snowpatch.wav',
  garyObsessAvalanche: 'gary/obsess-avalanche.wav',
  garyObsessTree: 'gary/obsess-tree.wav',
  garyObsessLavaBomb: 'gary/obsess-lavabomb.wav',
  garyObsessPendulum: 'gary/obsess-pendulum.wav',
  garyObsessPrism: 'gary/obsess-prism.wav',
  garyObsessQuicksand: 'gary/obsess-quicksand.wav',
  garyObsessDustDevil: 'gary/obsess-dustdevil.wav',
  garyObsessStamp: 'gary/obsess-stamp.wav',
  garyObsessTube: 'gary/obsess-tube.wav',
  garyObsessMonitor: 'gary/obsess-monitor.wav',
  garyObsessDome: 'gary/obsess-dome.wav',
  garyObsessFlare: 'gary/obsess-flare.wav',
  garyHop1: 'gary/hop-1.wav',
  garyHop2: 'gary/hop-2.wav',
  garyJump1: 'gary/jump-1.wav',
  garyJump2: 'gary/jump-2.wav',
  garyWhoa1: 'gary/whoa-1.wav',
  garyWhoa2: 'gary/whoa-2.wav',
  garyDazed: 'gary/dazed-1.wav',
  garyDazed2: 'gary/dazed-2.wav',
  garyStartled: 'gary/startled.wav',
  garyStartled2: 'gary/startled-2.wav',
  garyOof1: 'gary/oof-1.wav',
  garyOof2: 'gary/oof-2.wav',
  garyOw1: 'gary/ow-1.wav',
  garyOw2: 'gary/ow-2.wav',
  garyDive1: 'gary/dive-1.wav',
  garyDive2: 'gary/dive-2.wav',
  garyDeathFlung: 'gary/death-flung.wav',
  garyDeathSpiked: 'gary/death-spiked.wav',
  garyDeathFlat: 'gary/death-flat.wav',
  garyDeathDrown: 'gary/death-drown.wav',
  garyDeathZapped: 'gary/death-zapped.wav',
  garyDeathToasted: 'gary/death-toasted.wav',
  garyDeathStung: 'gary/death-stung.wav',
  garyDeathSnowballed: 'gary/death-snowballed.wav',
  garyDeathChomped: 'gary/death-chomped.wav',
  garyDeathQuicksunk: 'gary/death-quicksunk.wav',
  garyDeathScorched: 'gary/death-scorched.wav',
  garyDeathGonged: 'gary/death-gonged.wav',
  garyDeathStamped: 'gary/death-stamped.wav',
  garyDeathReturned: 'gary/death-returned.wav',
  garyAww: 'gary/aww.wav',
  garyAww2: 'gary/aww-2.wav',
  garyAww3: 'gary/aww-3.wav',
  garyThanks1: 'gary/thanks-1.wav',
  garyThanks2: 'gary/thanks-2.wav',
  garyThanks3: 'gary/thanks-3.wav',
  garyMiracle: 'gary/miracle.wav',
  garyMiracle2: 'gary/miracle-2.wav',
  garyMiracle3: 'gary/miracle-3.wav',
  garyRespawn1: 'gary/respawn-1.wav',
  garyRespawn2: 'gary/respawn-2.wav',
  garyRespawn3: 'gary/respawn-3.wav',
  garyPowerNimbus: 'gary/power-nimbus.wav',
  garyPowerTether: 'gary/power-tether.wav',
  garyPowerChrono: 'gary/power-chrono.wav',
  garyBeePanic: 'gary/bee-panic.wav',
  garyClutch1: 'gary/clutch-1.wav',
  garyHotFoot: 'gary/hot-foot.wav',
  garyTubeWhee: 'gary/tube-whee.wav',
  garyAuditorUhOh: 'gary/auditor-uhoh.wav',
  garyWin: 'gary/win.wav',
  garyWin2: 'gary/win-2.wav',
  garySunBoop2: 'gary/sun-boop-2.wav',
  garyFinaleStars: 'gary/finale-stars.wav',
  garyFinaleMoon: 'gary/finale-moon.wav',
  garyFinaleNext: 'gary/finale-next.wav',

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
