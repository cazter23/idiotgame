import type { SimModeId } from './game-mode';
import type { AudacityBeatKind } from './audacity';
import type { DeathKind, SpeechCue } from './gary';
import type { HazardKind } from './hazards';
import type { GameMode, LevelDef } from './level';
import type { CoopConfig, PlayerSlot } from './coop';
import type { AuditorRoundEndReason, AuditorShiftConfig } from './auditor-shift';
import type { DoubleBookingConfig } from './double-booking';
import type { FriendModeConfig, FriendRoundEndReason } from './friend-mode';
import type { PowerKind } from './powers';
import type { SynergyKind } from './synergies';
import type { WorldAction } from './world-rules';

export interface Modifiers {
  ironGary?: boolean;
  extraDumb?: boolean;
  clumsyGod?: boolean;
  turboGary?: boolean;
  tightFaith?: boolean;
  lowGravity?: boolean;
}

export interface SimDebugFlags {
  /** Gary cannot die (still bounces/reacts so hazards & terrain can be inspected). */
  invincible: boolean;
  /** Faith never decreases when casting powers (still clamps to ENERGY.max). */
  infiniteFaith: boolean;
  /** Gary ignores hazard lures and keeps walking uphill uninterrupted. */
  ignoreLures: boolean;
}

export interface Shrine {
  x: number;
  y: number;
  /** Who he built it to (his name for whatever saved him). */
  to: string;
  /** Which power actually saved him. */
  power: PowerKind;
  /** Devotion tier when this shrine was planted (2+ gilds the shrine). */
  tier?: 0 | 1 | 2 | 3;
  /** Player slot who earned this shrine in Double Booking (undefined in single-Gary modes). */
  actor?: PlayerSlot;
}

export interface Grave {
  x: number;
  y: number;
  kind: DeathKind;
}

/** Compact ghost breadcrumb: [elapsedMs, x, y] rounded to integers. */
export type GhostSample = readonly [number, number, number];

/** How Gary touched the sun during the summit climax. */
export type SunBoopStyle = 'highFive' | 'cosmicDunk' | 'sunBonk' | 'superBoop';
export type SummitGagKind = 'moonBounce' | 'sunLasso' | 'podiumLaunch' | 'goldenPinball';
export type SummitContactPower = Extract<PowerKind, 'gust' | 'earth' | 'nimbus' | 'tether'>;
export interface SummitPerformance {
  autoJumpAt: number | null;
  nearMissAt: number | null;
  airAt: number | null;
  landedAt: number | null;
  landedFrom: number | null;
  touchAt: number;
  power: SummitContactPower | null;
  powerAt: number;
  direction: number;
  boopPower: SummitContactPower | null;
  bonkAt: number;
  bonkX: number;
}

export type ResortBeatKind =
  | 'sledMount'
  | 'ravineLaunch'
  | 'hutSmash'
  | 'ballCrack'
  | 'floeBreak'
  | 'submerge'
  | 'chairMount'
  | 'chairSnap'
  | 'chairSave'
  | 'flipLaunch'
  | 'flipStomp'
  | 'flipFlub'
  | 'avalancheRockDrop'
  | 'avalancheStart'
  | 'avalancheRunout'
  | 'bridgeLaunch'
  | 'riverBreak'
  | 'finishGate';

/** Things that happened this tick, for the renderer, HUD and audio. */
export type SimEvent =
  | { type: 'death'; cause: string; kind: DeathKind; x: number; y: number; victimSlot?: PlayerSlot; sabotageBy?: PlayerSlot; friendlyFireBy?: PlayerSlot }
  | { type: 'respawn'; x: number; y: number; actor?: PlayerSlot }
  | { type: 'shrine'; x: number; y: number; to: string; power: PowerKind; inStride?: boolean; tier?: 1 | 2 | 3 }
  | { type: 'trialLaunch'; kind: 'snow' | 'steam' | 'nimbus' | 'jump'; x: number; y: number }
  | { type: 'gust'; x: number; y: number; dx: number; dy: number; strength: number; actor?: PlayerSlot; auditor?: boolean }
  | { type: 'pillar'; x: number; y: number; actor?: PlayerSlot }
  | { type: 'boulderLanded'; x: number; y: number; god: boolean; actor?: PlayerSlot }
  | { type: 'message'; text: string; ms: number }
  | { type: 'denied'; auditor?: boolean; actor?: PlayerSlot }
  | { type: 'win'; seconds: number }
  /** Gary booped (or a flung rock bonked) the giant sun during the summit climax. */
  | { type: 'sunBoop'; style: SunBoopStyle; x: number; y: number; count?: number; power?: PowerKind }
  | { type: 'summitGag'; kind: SummitGagKind; x: number; y: number }
  /** A ragdoll part hit something hard. `speed` is the closing speed in px/step. */
  | { type: 'thud'; x: number; y: number; speed: number; head: boolean }
  /** A lightning bolt from a storm cloud hit (x, y): Gary, or something taller next to him. */
  | { type: 'lightning'; x: number; y: number; hitGary: boolean }
  /** The corpse vanishes in a puff when Gary respawns. */
  | { type: 'poof'; x: number; y: number }
  /** A natural rolling boulder just dropped out of an uphill rock chute. */
  | { type: 'boulderSpawn'; x: number; y: number; r: number }
  /** A boulder broke up: smashed by one from the sky, or crumbled after lying around. */
  | { type: 'boulderSmash'; x: number; y: number; r: number }
  /** A mountain goat headbutted Gary or bonked itself dizzy on a pillar/boulder. */
  | { type: 'goatHit'; x: number; y: number; kind: 'butt' | 'bonk' }
  /** A beehive burst into an angry swarm or the swarm was scattered by wind. */
  | { type: 'beeSwarm'; x: number; y: number; kind: 'burst' | 'scatter' }
  /** A hanging beehive was knocked down early by a boulder. */
  | { type: 'hiveKnock'; x: number; y: number }
  /** A hazard changed state in a way that triggers a one-shot audio/visual cue. */
  | { type: 'hazardCue'; kind: 'bearSpook' | 'goatWindup' | 'goatDaze' | 'stormScatter'; x: number; y: number }
  /** A player power directly countered a hazard (used for truthful tutorial feedback & analytics). */
  | {
      type: 'hazardCounter';
      hazard: HazardKind;
      hazardId: number;
      power: PowerKind;
      outcome: 'block' | 'ricochet' | 'smash' | 'bullseye' | 'spook' | 'scatter' | 'rod';
      x: number;
      y: number;
    }
  /** A god power entered a lifecycle phase (sky rock summon windup, pillar sinking). */
  | { type: 'powerCue'; kind: 'boulderSummon' | 'pillarSink'; x: number; y: number }
  /** Gary transitioned state or triggered a physical cue (notice, obsess, dazed, hop, souvenir pop). */
  | {
      type: 'garyCue';
      kind: 'notice' | 'obsess' | 'dazed' | 'hop' | 'souvenir';
      x: number;
      y: number;
      hazard?: HazardKind;
      fast?: boolean;
      actor?: PlayerSlot;
    }
  /** Gary spoke a speech-bubble line with a stable semantic cue so audio never parses text strings. */
  | { type: 'garySpeak'; text: string; ms: number; cue: SpeechCue; x: number; y: number }
  /** Periodic alpine crosswind transitioned into a full gust. */
  | { type: 'windGust'; dir: -1 | 1 }
  /** Gary caught a fast fall with an upward gust and landed softly (both modes). */
  | { type: 'featherLanding'; x: number; y: number }
  /** Sunset Sprint tailwind gust boosted Gary forward and added Zeal. */
  | { type: 'tailwind'; x: number; y: number }
  /** Sunset Sprint Zeal crossed upward past a milestone tier. */
  | { type: 'zealTier'; tier: 1 | 2; x: number; y: number }
  /** Official Sunset Sprint death beat finished: the run should restart cleanly at 0:00.00. */
  | { type: 'sprintReset' }
  /** Gary crossed a Sunset Sprint split gate for the first time this attempt. */
  | { type: 'sprintSplit'; index: number; label: string; elapsedMs: number; segmentMs: number }
  /** A creative cross-power or hazard-on-hazard combo paid out bonus Faith. */
  | { type: 'synergy'; kind: SynergyKind; x: number; y: number; refund: number; joint?: boolean }
  /** A last-second rescue paid bonus Faith, Hyped speed, and (in Sprint) Zeal. */
  | { type: 'clutchSave'; x: number; y: number; refund: number }
  /** A deathless miracle extended the Devotion Streak to a new tier. */
  | { type: 'devotion'; streak: number; tier: 1 | 2 | 3; x: number; y: number }
  /** A death reset the Devotion Streak. */
  | { type: 'devotionLost'; previousStreak: number }
  /** A shallow forward gust started or chained an Ice Surf glide. */
  | { type: 'iceSurf'; x: number; y: number }
  /** A counter-gust or safe Earth pillar backstop cleanly ended an Ice Surf. */
  | { type: 'surfBrake'; x: number; y: number }
  /** A Nimbus Cloud cushion was conjured at (x, y). */
  | { type: 'nimbusSpawn'; x: number; y: number; actor?: PlayerSlot }
  /** Gary, a rock, a snowball, or a creature bounced on a Nimbus Cloud. */
  | { type: 'nimbusBounce'; x: number; y: number; kind: 'gary' | 'boulder' | 'snowball' | 'creature'; electrified?: boolean }
  /** A forward gust shortly after a Nimbus bounce triggered an Alley-Oop surge. */
  | { type: 'alleyOop'; x: number; y: number }
  /** A Growing Snowball broke into snow dust. */
  | { type: 'snowballSmash'; x: number; y: number; r: number }
  /** A small non-lethal snowball playfully bonked Gary. */
  | { type: 'snowballBonk'; x: number; y: number }
  /** A Hot-Spring Geyser entered its bubbling rumble telegraph. */
  | { type: 'geyserRumble'; x: number; y: number }
  /** A Hot-Spring Geyser erupted skyward. */
  | { type: 'geyserErupt'; x: number; y: number }
  /** A Halo Tether anchor was cast at (x, y). */
  | { type: 'tetherSpawn'; x: number; y: number; actor?: PlayerSlot }
  /** A Halo Tether latched onto Gary or a moveable hazard. */
  | { type: 'tetherLatch'; x: number; y: number; kind: 'gary' | 'hazard' }
  /** A latched Halo Tether released cleanly. */
  | { type: 'tetherRelease'; x: number; y: number }
  /** A forward Gust slingshotted Gary out of a Halo Tether swing. */
  | { type: 'tetherSlingshot'; x: number; y: number }
  /** Lava splashed (from Gary, a rock, or a magma bomb). */
  | { type: 'lavaSplash'; x: number; y: number }
  /** A Chomper Plant snapped its jaws (or chomped down on a clogging boulder). */
  | { type: 'chomperSnap'; x: number; y: number; clogged: boolean }
  /** A Crumbling Basalt Bridge began cracking under Gary's boots. */
  | { type: 'bridgeCrack'; x: number; y: number }
  /** A Crumbling Basalt Bridge collapsed into the pit below. */
  | { type: 'bridgeCollapse'; x: number; y: number }
  /** A Chrono Bubble temporal stasis dome was conjured at (x, y). */
  | { type: 'chronoSpawn'; x: number; y: number; actor?: PlayerSlot }
  /** A Chrono Bubble popped or shattered early, releasing frozen bodies. */
  | { type: 'chronoPop'; x: number; y: number; bankedCount: number }
  /** A Gust or Sky Boulder banked kinetic velocity into a Chrono-frozen projectile. */
  | { type: 'chronoBank'; x: number; y: number; dx: number; dy: number; power: 'gust' | 'boulder' }
  /** A Giant Sun-Dial Pendulum struck Gary mid-swing. */
  | { type: 'pendulumHit'; x: number; y: number }
  /** A Sweeping Solar Prism beam scorched Gary. */
  | { type: 'solarScorch'; x: number; y: number }
  /** Gary surfed uphill out of a desert Dust Devil. */
  | { type: 'dustSurf'; x: number; y: number }
  /** Gary bounced off a rooted Giant Jungle Mushroom cap. */
  | { type: 'mushroomBounce'; x: number; y: number }
  /** Gary landed softly in a deep snow Powder Drift cushion. */
  | { type: 'powderLand'; x: number; y: number }
  /** Theatrical Mt. Wipeout beat cue for camera, FX, aurora, and layered audio. */
  | { type: 'resortBeat'; kind: ResortBeatKind; x: number; y: number; intensity?: number }
  /** Gary walked blindly into a Dust Devil and got flung backward. */
  | { type: 'dustFling'; x: number; y: number }
  /** A snowy ridge cracked to telegraph an incoming Avalanche. */
  | { type: 'avalancheCrack'; x: number; y: number }
  /** An overhanging snow Cornice started cracking under weight. */
  | { type: 'corniceCrack'; x: number; y: number }
  /** An overhanging snow Cornice sheared off locally. */
  | { type: 'corniceFall'; x: number; y: number }
  /** Gary mounted a loose-snow Growing Snowball roll. */
  | { type: 'snowballMount'; x: number; y: number }
  /** Gary bailed tangentially off a Growing Snowball with carried speed. */
  | { type: 'snowballBailout'; x: number; y: number }
  /** A weakened tree began groaning before tipping. */
  | { type: 'treeGroan'; x: number; y: number }
  /** A falling tree slammed into place (clearing actors or forming a bridge). */
  | { type: 'treeFall'; x: number; y: number; cleared: number }
  /** A Cosmic Rubber Stamp slammed onto the marble floor (or bounced off Nimbus). */
  | { type: 'stampSlam'; x: number; y: number; bounced: boolean }
  /** An Earth Pillar jammed a Cosmic Rubber Stamp open (Paper Jam). */
  | { type: 'stampJam'; x: number; y: number }
  /** Gary clung desperately to a Pneumatic Soul-Tube rim. */
  | { type: 'tubeCling'; x: number; y: number }
  /** Gary (or a loose boulder) zipped through a Pneumatic Soul-Tube pipe. */
  | { type: 'tubeZip'; x: number; y: number; route: 'reject' | 'express' }
  /** A Pneumatic Soul-Tube Brass Diverter flipped between REJECT and EXPRESS UP. */
  | { type: 'tubeFlip'; x: number; y: number; route: 'reject' | 'express' }
  /** A Winged Hall Monitor blew its whistle to evict Gary. */
  | { type: 'monitorWhistle'; x: number; y: number }
  /** A Winged Hall Monitor punted Gary backward with its velvet rope. */
  | { type: 'monitorPunt'; x: number; y: number }
  /** A Winged Hall Monitor got bonked dizzy with a spinning halo. */
  | { type: 'monitorDaze'; x: number; y: number }
  /** Gary drifted into a Zero-G Starlight Dome. */
  | { type: 'zeroGEnter'; x: number; y: number }
  /** A Nervous Sun Flare began glowing its floor sigil telegraph. */
  | { type: 'flareTelegraph'; x: number; y: number }
  /** A Nervous Sun Flare erupted downward from the sky. */
  | { type: 'flareErupt'; x: number; y: number }
  /** A Sky Boulder superheated inside an active Nervous Sun Flare. */
  | { type: 'flareSuperheat'; x: number; y: number }
  /** Mt. Audacity set-piece beat cue (gates, auditor, spire, gravity office, nervous sun, voids). */
  | { type: 'audacityBeat'; kind: AudacityBeatKind; x: number; y: number }
  /** Mid-climb Requisition Desk swapped the active power loadout. */
  | { type: 'requisitioned'; loadout: readonly PowerKind[] }
  /** Auditor's Shift: FREE HUGS Lure Sign placed, smashed by a Guardian Boulder, or expired. */
  | { type: 'auditorLure'; x: number; y: number; kind: 'place' | 'smash' | 'expire' | 'gust'; actor: PlayerSlot }
  /** Auditor's Shift: Form 27B jammed a Guardian power for 4 s. */
  | { type: 'auditorForm27B'; power: PowerKind; until: number; x: number; y: number; actor: PlayerSlot }
  /** Auditor's Shift: one round ended by reaching goal, mercy death cap, or Round 2 early cutoff. */
  | { type: 'auditorRoundEnd'; round: 1 | 2; reason: AuditorRoundEndReason }
  /** Keep Your Friend Alive: Playable Gary launched a Ragdoll Dive / Hug Lunge. */
  | { type: 'garyDive'; x: number; y: number; dir: -1 | 1; actor: PlayerSlot }
  /** Keep Your Friend Alive: Anti-stall Sun Pull urge overrode braking and pulled Gary uphill. */
  | { type: 'sunPull'; x: number; y: number; actor: PlayerSlot }
  | { type: 'friendIntercept'; x: number; y: number; refund: number; actor: PlayerSlot }
  /** Keep Your Friend Alive: one round ended by reaching goal, mercy death cap, or Round 2 early cutoff. */
  | { type: 'friendRoundEnd'; round: 1 | 2; reason: FriendRoundEndReason }
  /** Double Booking: trailing Gary rubber-band warped forward to catch up (counts as +1 death & +1 warp). */
  | { type: 'doubleBookingWarp'; actor: PlayerSlot; fromX: number; fromY: number; toX: number; toY: number }
  /** Double Booking: rival god's power caused the other Gary's death within the sabotage window. */
  | { type: 'doubleBookingSabotage'; victim: PlayerSlot; attacker: PlayerSlot; x: number; y: number; kind: DeathKind }
  /** Double Booking: race concluded with a winner or exact tie. */
  | { type: 'doubleBookingWin'; winner: PlayerSlot | null; tied: boolean; seconds: number; x: number; y: number }
  /** A composable world rule changed state in response to a world action. */
  | {
      type: 'worldRuleChanged';
      ruleId: string;
      action: WorldAction;
      state: Readonly<Record<string, unknown>>;
      x: number;
      y: number;
    };

export interface WindState {
  phase: 'calm' | 'telegraph' | 'blow';
  dir: -1 | 1;
  strength: number;
  sheltered: boolean;
}

export interface SimOptions {
  /** Registered level id (defaults to DEFAULT_LEVEL_ID). Ignored if `level` is passed directly. */
  levelId?: string;
  /** Custom level definition (useful for tests or procedural climbs). */
  level?: LevelDef;
  /** True when `level` is an editor/community custom course (never records Official Sprint replays). */
  customLevel?: boolean;
  /** Power loadout for this climb (defaults to the level's defaultLoadout, then DEFAULT_LOADOUT). */
  loadout?: readonly PowerKind[];
  /** Pool of unlocked powers permitted at mid-climb Requisition Desks (defaults to ALL_POWERS). */
  requisitionPool?: readonly PowerKind[];
  startX?: number;
  seed?: number;
  modifiers?: Modifiers;
  /** Game mode (defaults to casual stroll). Sunset Sprint uses a fixed canonical seed per mountain. */
  mode?: GameMode;
  /** Explicit driver selection for registered modes. */
  modeId?: SimModeId;
  /** Local two-player Committee of Gods rules. Omit for solo climbs. */
  coop?: CoopConfig;
  /** Local 1v1 PvP The Auditor's Shift round configuration. Omit for solo/Co-Op climbs. */
  auditorShift?: AuditorShiftConfig;
  /** Local 1v1 PvP Keep Your Friend Alive round configuration. Omit outside Friend Mode. */
  friendMode?: FriendModeConfig;
  /** Local 2-player same-screen mountain race configuration. Omit outside Double Booking. */
  doubleBooking?: DoubleBookingConfig;
}
