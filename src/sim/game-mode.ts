import { SprintModeDriver } from './sprint-mode';
import { AuditorModeDriver, type AuditorAbilityKind, type AuditorRoundResult, type AuditorShiftConfig, type AuditorShiftRuntime } from './auditor-shift';
import { FriendModeDriver, type FriendInputState, type FriendModeConfig, type FriendModeRuntime, type FriendRoundResult } from './friend-mode';
import type { Ctx } from './hazards';
import type { PerilState } from './synergies';
import { CoopModeDriver, type CoopConfig, type CoopStats, type PlayerSlot } from './coop';
import { DoubleBookingModeDriver, type DoubleBookingResult, type DoubleBookingRuntime } from './double-booking';
import type { Gary, DeathKind } from './gary';
import type { LevelDef } from './level';
import type { GodPowers, PowerGesture, PowerKind } from './powers';
import type { Sim } from './sim';
import type { SimOptions } from './sim-events';

export type BuiltInModeId = 'casual' | 'sprint' | 'coop' | 'auditor' | 'friend' | 'doubleBooking';
export type SimModeId = BuiltInModeId | (string & {});

export interface ModeCapabilities {
  readonly id: SimModeId;
  readonly isLocalMp: boolean;
  readonly allowsSoloRecords: boolean;
  readonly allowsCareerProgression: boolean;
  readonly allowsStoryCinematics: boolean;
  readonly allowsSummitClimax: boolean;
  readonly twoRoundMatch: boolean;
  readonly dualGary: boolean;
  readonly clampLeftEdge: boolean;
  readonly summaryDelayMs: number | null;
  /** Enables Sunset Sprint Zeal momentum, Zeal Faith bonus, and Zeal-granting tech. */
  readonly zealEnabled: boolean;
  /** Skips the standing post-respawn pause so Gary resumes running immediately. */
  readonly instantRespawn: boolean;
  /** Uses the level's deterministic sprint seed (or fallback 1337) when no explicit seed is supplied. */
  readonly deterministicDefaultSeed: boolean;
  /** Applies the brisker `SPRINT.noticeFactor` notice-beat multiplier while staying fair. */
  readonly sprintNoticeFactor: boolean;
  /** Miracles happen in-stride without stopping Gary to kneel and pray at shrines. */
  readonly inStrideMiracles: boolean;
  /** Allows Space / Restart quick-retry immediately after an Iron Gary death. */
  readonly quickRetryAllowed: boolean;
}

/** Live simulation services and the private state shared with mode drivers. */
export interface ModeHost {
  readonly sim: Pick<Sim, 'level' | 'now' | 'world' | 'terrain' | 'directors' | 'gary' | 'gary2' | 'garys' |
    'garyForSlot' | 'slotForGary' | 'hazards' | 'powers' | 'events' | 'debug' | 'graves' |
    'ragdoll' | 'ragdoll2' | 'deaths' | 'friendlyFireDeaths' | 'won' | 'wonAt' | 'runTimeMs' | 'message' |
    'inPeril' | 'checkpoint' | 'shrines' | 'emit' | 'addHazard' | 'officialSprint' | 'tainted' |
    'seed' | 'modifiers' | 'boostZeal' | 'peakZeal' | 'bestDevotionStreak'>;
  readonly ticksRun: number;
  readonly hazardContext: Ctx;
  readonly peril: PerilState;
  readonly lastPowerKind: PowerKind;
  stopRespawning(): void;
  auditorCrosswind(x: number, y: number, dx: number, dy: number, strength: number, actor: PlayerSlot): void;
  killerAt: Sim['level']['start'] | null;
  setKillerAt(slot: PlayerSlot, pt: Sim['level']['start'] | null): void;
  summitGroundY: number;
  clearPeril(slot: PlayerSlot, reset: boolean): void;
  withGary<T>(gary: Gary, fn: () => T): T;
  spawnRagdoll(gary: Gary, slot: PlayerSlot, now: number): void;
}

export interface GameModeDriver {
  readonly id: SimModeId;
  readonly capabilities: Readonly<ModeCapabilities>;
  readonly goalX?: number;
  readonly isQuickShiftGoal?: boolean;
  readonly roundEnded?: boolean;
  readonly endedAt?: number | null;
  readonly faithRegenScale?: number;
  readonly introMessage?: string;
  /** Compatibility bindings consumed by Sim's existing public accessors. */
  readonly coop?: CoopConfig;
  readonly coopStats?: CoopStats;
  readonly auditorShift?: AuditorShiftConfig;
  readonly auditor?: AuditorShiftRuntime;
  readonly friendMode?: FriendModeConfig;
  readonly friend?: FriendModeRuntime;
  readonly guardianActor?: PlayerSlot;
  readonly lastGuardianPower?: PowerKind | null;
  castAuditor?(ability: AuditorAbilityKind, gesture: PowerGesture, actor?: PlayerSlot): boolean;
  auditorRoundResult?(): AuditorRoundResult;
  setFriendInput?(input: Partial<FriendInputState>): void;
  clearFriendInput?(): void;
  friendRoundResult?(): FriendRoundResult;
  readonly doubleBooking?: DoubleBookingRuntime;
  readonly secondGarySpawnOffset?: number;
  updateSplitFaith?(faithRegenScale: number): Parameters<GodPowers['update']>[4];
  advanceDevotion?(g: Gary): 1 | 2 | 3;
  placeRacers?(first: Gary, second: Gary): void;
  onStartAt?(x: number): void;
  onPowerUsed?(kind: PowerKind, actor: PlayerSlot): void;
  onFaithSpent?(cost: number, actor: PlayerSlot): void;
  onPowerContact?(actor: PlayerSlot, now: number, target: Gary, kind?: PowerKind): void;
  onClutchSave?(actor: PlayerSlot | undefined, target: Gary | undefined): void;
  onShrineBuilt?(actor: PlayerSlot, target: Gary): void;
  onPillarRise?(x: number, y: number, actor?: PlayerSlot): void;
  onGaryDeath?(target: Gary, cause: string, kind: DeathKind, force: boolean): boolean | { handled?: boolean; finalCause?: string };
  /** After the standard death event and devotion loss have been recorded. */
  onDeathRecorded?(): void;
  onPreGaryUpdate?(now: number): void;
  getGaryControl?(racer: Gary): Parameters<Gary['update']>[3];
  onPostGaryUpdate?(now: number): void;
  onTick?(now: number): void;
  onRespawn?(now: number): void;
  onWin?(now: number): boolean | void;
  /** After the standard summit arrival and win event. */
  onWinRecorded?(now: number): void;
  spawnPendingRagdolls?(now: number): boolean;
  advanceTrailCheckpoint?(g: Gary, x: number, y: number, announce?: boolean): boolean;
  doubleBookingResult?(): DoubleBookingResult;
}

/** Safe defaults for new modes. Built-ins opt in to the campaign features they support. */
export function modeCapabilities(id: SimModeId, overrides: Partial<Omit<ModeCapabilities, 'id'>> = {}): Readonly<ModeCapabilities> {
  return {
    id,
    isLocalMp: false,
    allowsSoloRecords: false,
    allowsCareerProgression: false,
    allowsStoryCinematics: false,
    allowsSummitClimax: true,
    twoRoundMatch: false,
    dualGary: false,
    clampLeftEdge: false,
    summaryDelayMs: null,
    zealEnabled: false,
    instantRespawn: false,
    deterministicDefaultSeed: false,
    sprintNoticeFactor: false,
    inStrideMiracles: false,
    quickRetryAllowed: false,
    ...overrides,
  };
}

export const MODE_CAPABILITIES = {
  casual: modeCapabilities('casual', { allowsSoloRecords: true, allowsCareerProgression: true, allowsStoryCinematics: true }),
  sprint: modeCapabilities('sprint', {
    allowsSoloRecords: true,
    allowsCareerProgression: true,
    allowsStoryCinematics: true,
    zealEnabled: true,
    instantRespawn: true,
    deterministicDefaultSeed: true,
    sprintNoticeFactor: true,
    inStrideMiracles: true,
    quickRetryAllowed: true,
  }),
  coop: modeCapabilities('coop', { isLocalMp: true }),
  auditor: modeCapabilities('auditor', { isLocalMp: true, twoRoundMatch: true, summaryDelayMs: 900 }),
  friend: modeCapabilities('friend', { isLocalMp: true, twoRoundMatch: true, clampLeftEdge: true, summaryDelayMs: 900 }),
  doubleBooking: modeCapabilities('doubleBooking', {
    isLocalMp: true, dualGary: true, clampLeftEdge: true, allowsSummitClimax: false, summaryDelayMs: 900,
  }),
} satisfies Record<BuiltInModeId, ModeCapabilities>;

export interface GameModeType {
  readonly capabilities: Readonly<ModeCapabilities>;
  create(host: ModeHost, opts: SimOptions, level: LevelDef): GameModeDriver | undefined;
}

export class CasualModeDriver implements GameModeDriver {
  readonly id = 'casual';
  readonly capabilities = MODE_CAPABILITIES.casual;
}

/** Launch precedence is the order here. Casual accepts any remaining launch. */
const builtInModes: readonly GameModeType[] = [
  { capabilities: MODE_CAPABILITIES.doubleBooking, create: (host, opts, level) =>
    opts.doubleBooking && new DoubleBookingModeDriver(host, opts.doubleBooking, level, MODE_CAPABILITIES.doubleBooking) },
  { capabilities: MODE_CAPABILITIES.friend, create: (host, opts, level) =>
    opts.friendMode && new FriendModeDriver(host, opts.friendMode, level, MODE_CAPABILITIES.friend) },
  { capabilities: MODE_CAPABILITIES.auditor, create: (host, opts, level) =>
    opts.auditorShift && new AuditorModeDriver(host, opts.auditorShift, level, MODE_CAPABILITIES.auditor) },
  { capabilities: MODE_CAPABILITIES.coop, create: (host, opts) =>
    opts.coop && new CoopModeDriver(host, opts.coop, MODE_CAPABILITIES.coop) },
  { capabilities: MODE_CAPABILITIES.sprint, create: (host, opts, level) =>
    opts.mode === 'sprint' || opts.modeId === 'sprint' ? new SprintModeDriver(host, level, MODE_CAPABILITIES.sprint) : undefined },
  { capabilities: MODE_CAPABILITIES.casual, create: () => new CasualModeDriver() },
];

const registeredModes = new Map(builtInModes.map((mode) => [mode.capabilities.id, mode]));
export const GAME_MODES: ReadonlyMap<SimModeId, GameModeType> = registeredModes;
const builtInModeIds = new Set<SimModeId>(builtInModes.map((mode) => mode.capabilities.id));

export function registerGameMode(mode: GameModeType): () => void {
  const id = mode.capabilities.id;
  if (registeredModes.has(id)) throw new Error(`Game mode already registered: ${id}`);
  registeredModes.set(id, mode);
  return () => {
    if (registeredModes.get(id) === mode) registeredModes.delete(id);
  };
}

export function createGameModeDriver(host: ModeHost, opts: SimOptions, level: LevelDef): GameModeDriver {
  if (opts.modeId !== undefined) {
    const driver = GAME_MODES.get(opts.modeId)?.create(host, opts, level);
    if (!driver) throw new Error(`Game mode could not be launched: ${opts.modeId}`);
    return driver;
  }
  // Late-registered expansion modes may be selected via the legacy `mode` string as well.
  const modeKey = opts.mode as SimModeId | undefined;
  if (modeKey !== undefined && !builtInModeIds.has(modeKey)) {
    const descriptor = GAME_MODES.get(modeKey);
    if (descriptor) {
      const driver = descriptor.create(host, opts, level);
      if (!driver) throw new Error(`Game mode could not be launched: ${modeKey}`);
      return driver;
    }
  }
  for (const mode of builtInModes) {
    const driver = mode.create(host, opts, level);
    if (driver) return driver;
  }
  throw new Error('No game mode accepted the launch options');
}
