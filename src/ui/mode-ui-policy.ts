import type { MatchSummaryPayload } from '../app/match-summary';
import type { AuditorRoundResult } from '../sim/auditor-shift';
import type { FriendRoundResult } from '../sim/friend-mode';
import { powerOwner, type PlayerSlot } from '../sim/coop';
import type { BuiltInModeId, SimModeId } from '../sim/game-mode';
import type { PowerKind } from '../sim/powers';
import type { Sim } from '../sim/sim';
import { actorFriendHints, actorPowerHints, type CoopInputConfig, type CoopLaunchSetup, type LocalMpMode } from './coop-input';
import type { LevelLoadingLocalMp } from './level-loading';
import { loadoutSpotPowers } from './power-meta';
import {
  auditorShiftChangeHtml,
  auditorVerdictHtml,
  coopBlameReportHtml,
  doubleBookingReportHtml,
  friendShiftChangeHtml,
  friendVerdictHtml,
} from './run-summary/coop-report';
import type { GameSettings } from './settings';
import { escapeHtml } from './run-summary/helpers';

export interface LocalMpLoadingMeta {
  readonly kind: LevelLoadingLocalMp['kind'];
  readonly quoteLabel: string;
  readonly quoteText: string;
  readonly loadLines: readonly string[];
  detailLabel(setup: CoopLaunchSetup): string;
}

export interface LocalMpModeDescriptor {
  readonly id: LocalMpMode;
  readonly label: string;
  readonly subtitle: string;
  readonly tagline: string;
  readonly badge: string;
  readonly startButtonLabel: string;
  readonly brief: string;
  readonly isPvp: boolean;
  readonly loading: LocalMpLoadingMeta;
}

/** Single source of truth for local 2-player mode metadata shared by Lobby, Pause, and Loading cards. */
export const LOCAL_MP_MODES: readonly LocalMpModeDescriptor[] = [
  {
    id: 'coop',
    label: 'Committee of Gods',
    subtitle: 'Co-op · Save Gary together',
    tagline: 'two gods? i must be important',
    badge: 'Co-op',
    startButtonLabel: 'Start Co-Op Climb',
    brief: 'Two junior gods. One climber who thinks bears are for hugging. Keep him alive together.',
    isPvp: false,
    loading: {
      kind: 'committee',
      quoteLabel: 'HEAVEN HR:',
      quoteText: 'two junior gods, one doomed mortal. please sign the joint liability waiver.',
      loadLines: [
        'Assigning dual halos…',
        'Filing joint custody waiver…',
        'Briefing co-op gods…',
      ],
      detailLabel: (setup) => (setup.coop?.ruleset === 'split' ? 'Split Powers' : 'Shared Custody'),
    },
  },
  {
    id: 'auditor',
    label: "The Auditor's Shift",
    subtitle: '1v1 · Save vs. sabotage',
    tagline: 'i ate the paperwork',
    badge: '1v1 Sabotage',
    startButtonLabel: "Start Auditor's Shift",
    brief: 'Sabotage Gary on their watch. Trade jobs after round one. Fewest deaths as Guardian wins.',
    isPvp: true,
    loading: {
      kind: 'auditor',
      quoteLabel: 'AUDIT DIVISION:',
      quoteText: 'form 27b is stamped and the cardboard hug signs are freshly taped.',
      loadLines: [
        'Printing Form 27B…',
        'Taping cardboard hug signs…',
        'Calibrating Audit Budget…',
      ],
      detailLabel: (setup) =>
        setup.auditorShift?.shiftLength === 'quick' ? 'Quick Shift · 2 Rounds' : 'Full Mountain · 2 Rounds',
    },
  },
  {
    id: 'friend',
    label: 'Keep Your Friend Alive',
    subtitle: '1v1 · One of you plays Gary',
    tagline: 'i get to be me!',
    badge: '1v1 Chaos',
    startButtonLabel: 'Start Friend Shift',
    brief: 'As Gary, dive into trouble. As Guardian, keep him alive. Swap jobs after round one.',
    isPvp: true,
    loading: {
      kind: 'friend',
      quoteLabel: 'PLAYABLE GARY:',
      quoteText: 'i promise i will run straight at the first bear i see.',
      loadLines: [
        'Lacing sabotage boots…',
        'Warming up hug lunge…',
        'Checking Guardian reflexes…',
      ],
      detailLabel: (setup) =>
        setup.friendMode?.shiftLength === 'quick' ? 'Quick Shift · 2 Rounds' : 'Full Mountain · 2 Rounds',
    },
  },
  {
    id: 'doubleBooking',
    label: 'Double Booking',
    subtitle: 'Race · Two Garys, one summit',
    tagline: 'he looks just like me!',
    badge: '1v1 Race',
    startButtonLabel: 'Start Double Booking',
    brief: 'First Gary to the finish wins. You each get your own Faith, but powers hit both Garys.',
    isPvp: false,
    loading: {
      kind: 'double-booking',
      quoteLabel: 'GARY & GARY:',
      quoteText: 'clerical error approved. two mortals booked on the exact same slope.',
      loadLines: [
        'Issuing second beanie…',
        'Assigning dual halos…',
        'Separating Faith bars…',
      ],
      detailLabel: (setup) =>
        setup.doubleBooking?.shiftLength === 'quick' ? 'Quick Shift · 1v1 Race' : 'Full Mountain · 1v1 Race',
    },
  },
];

const localMpModesById = new Map<LocalMpMode, LocalMpModeDescriptor>(
  LOCAL_MP_MODES.map((entry) => [entry.id, entry]),
);

export function getLocalMpModeDescriptor(id: LocalMpMode): LocalMpModeDescriptor {
  return localMpModesById.get(id) ?? LOCAL_MP_MODES[0];
}

export function resolveLocalMpModeId(setup: CoopLaunchSetup): LocalMpMode {
  if (setup.auditorShift) return 'auditor';
  if (setup.friendMode) return 'friend';
  if (setup.doubleBooking) return 'doubleBooking';
  if (setup.modeId && localMpModesById.has(setup.modeId as LocalMpMode)) return setup.modeId as LocalMpMode;
  return 'coop';
}

export function buildLocalMpLoading(setup: CoopLaunchSetup): LevelLoadingLocalMp {
  const desc = getLocalMpModeDescriptor(resolveLocalMpModeId(setup));
  return {
    kind: desc.loading.kind,
    modeLabel: desc.label,
    detailLabel: desc.loading.detailLabel(setup),
    quoteLabel: desc.loading.quoteLabel,
    quoteText: desc.loading.quoteText,
    loadLines: desc.loading.loadLines,
  };
}

export interface PauseCapabilities {
  restartLabel: string;
  allowMountainPicker?: boolean;
  allowSwitchOfficial?: boolean;
  allowSprintGuide?: boolean;
  allowRequisition?: boolean;
}

export interface PauseMeta {
  modeLabel: string;
  targetX?: number;
  leadX?: number;
  checkpointX?: number;
}

export interface SummaryPresentation {
  heading?: string;
  againLabel?: string;
  coopBtnLabel?: string;
  primaryAction?: 'again' | 'title';
  renderHtml?(sim: Sim): string;
}

export interface MatchSummaryPresentation {
  heading: string;
  html: string;
  intermission: boolean;
  nextRoundLabel?: string;
  rematchLabel?: string;
  coopBtnLabel?: string;
}

export interface ModeUiPolicy {
  readonly id: SimModeId;
  pauseCapabilities(sim: Sim): PauseCapabilities;
  pauseMeta(sim: Sim): PauseMeta;
  renderPauseHelp?(
    sim: Sim,
    settings: Readonly<GameSettings>,
    coopInput: CoopInputConfig | null | undefined,
    loadout: readonly PowerKind[],
  ): string | null;
  summaryPresentation?(sim: Sim): SummaryPresentation;
  buildMatchSummary?(
    sim: Sim,
    payload: MatchSummaryPayload,
    coopInput: CoopInputConfig | null,
  ): MatchSummaryPresentation | undefined;
}

const chip = (label: string, key: string) =>
  `<span class="pause-mp-item"><b>${escapeHtml(label)}</b> <kbd class="kbd-cap">${escapeHtml(key)}</kbd></span>`;

type ControlRow = { label: string; tone: string; keys: string };

function renderControlCard(
  settings: Readonly<GameSettings>,
  input: CoopInputConfig | null | undefined,
  loadout: readonly PowerKind[],
  row: (actor: PlayerSlot, hints: ReturnType<typeof actorPowerHints>, keys: {
    aim: string; gust: string; spots: string;
  }) => ControlRow,
): string | null {
  if (!input) return null;
  const spots = loadoutSpotPowers(loadout);
  const rows = ([1, 2] as const).map((actor) => {
    const hints = actorPowerHints(input, actor, settings);
    const { label, tone, keys } = row(actor, hints, {
      aim: (hints.aim ? chip('Aim', hints.aim) : '') + (hints.snap ? chip('Snap', hints.snap) : ''),
      gust: chip('Gust', hints.drag),
      spots: chip(spots[0]?.label ?? 'Earth', hints.spot1) + chip(spots[1]?.label ?? 'Boulder', hints.spot2),
    });
    return (
      `<div class="pause-mp-row">` +
      `<span class="pause-mp-badge ${escapeHtml(tone)}">${escapeHtml(label)}</span>` +
      `<span class="pause-mp-keys">${keys}</span>` +
      `</div>`
    );
  });
  return `<div class="pause-mp-controls">${rows.join('')}</div>`;
}

const builtInPolicies = {
  casual: {
    id: 'casual',
    pauseCapabilities: () => ({ restartLabel: 'Restart climb' }),
    pauseMeta: () => ({ modeLabel: 'Casual Stroll' }),
    summaryPresentation: () => ({ againLabel: 'Climb again' }),
  },
  sprint: {
    id: 'sprint',
    pauseCapabilities: (sim) => ({
      restartLabel: 'Restart sprint',
      allowSwitchOfficial: !sim.officialSprint,
      allowSprintGuide: true,
    }),
    pauseMeta: (sim) => ({ modeLabel: `Sunset Sprint (${sim.officialSprint ? 'Official' : 'Practice'})` }),
    summaryPresentation: () => ({ againLabel: 'Sprint again' }),
  },
  coop: {
    id: 'coop',
    pauseCapabilities: (sim) => ({ restartLabel: sim.mode === 'sprint' ? 'Restart sprint' : 'Restart climb' }),
    pauseMeta: (sim) => ({
      modeLabel: `Committee · ${sim.coop?.ruleset === 'split' ? 'Split Powers' : 'Shared Custody'}`,
    }),
    renderPauseHelp: (sim, settings, input, loadout) => {
      const coop = sim.coop;
      return renderControlCard(settings, input, loadout, (actor, _hints, { aim, gust, spots }) => {
        const tone = `is-p${actor}`;
        if (coop?.ruleset !== 'split') return { label: `P${actor}`, tone, keys: aim + gust + spots };
        const ownsGust = powerOwner(coop, 'gust') === actor;
        return { label: `P${actor} · ${ownsGust ? 'Wind' : 'Spots'}`, tone, keys: aim + (ownsGust ? gust : spots) };
      });
    },
    summaryPresentation: () => ({ renderHtml: coopBlameReportHtml }),
  },
  auditor: {
    id: 'auditor',
    pauseCapabilities: () => ({ restartLabel: 'Restart match' }),
    pauseMeta: (sim) => ({
      modeLabel: `Auditor's Shift · Rd ${sim.auditorShift?.round ?? 1}/2`,
      targetX: sim.auditor?.goalX,
    }),
    renderPauseHelp: (sim, settings, input, loadout) =>
      renderControlCard(settings, input, loadout, (actor, hints, { aim, gust, spots }) =>
        actor === sim.auditorShift?.auditorActor
          ? { label: `P${actor} · Auditor`, tone: 'is-auditor', keys: aim + chip('Wind', hints.drag) + chip('Lure', hints.spot1) + chip('27B', hints.spot2) }
          : { label: `P${actor} · Guardian`, tone: 'is-p1', keys: aim + gust + spots }),
    buildMatchSummary: (sim, { stage, round1, round2 }, input) => {
      const first = round1 as AuditorRoundResult;
      if (stage === 'intermission') {
        return { heading: 'Shift Change', html: auditorShiftChangeHtml(sim, first, input), intermission: true };
      }
      if (round2) {
        return {
          heading: 'Audit Verdict',
          html: auditorVerdictHtml(sim, first, round2 as AuditorRoundResult),
          intermission: false,
        };
      }
    },
  },
  friend: {
    id: 'friend',
    pauseCapabilities: () => ({ restartLabel: 'Restart match' }),
    pauseMeta: (sim) => ({
      modeLabel: `Keep Your Friend Alive · Rd ${sim.friendMode?.round ?? 1}/2`,
      targetX: sim.friend?.goalX,
    }),
    renderPauseHelp: (sim, settings, input, loadout) => {
      if (!input) return null;
      return renderControlCard(settings, input, loadout, (actor, _hints, { aim, gust, spots }) => {
        if (actor !== sim.friendMode?.garyActor) {
          return { label: `P${actor} · Guardian`, tone: 'is-p1', keys: aim + gust + spots };
        }
        const { move, jump, dive } = actorFriendHints(input, actor);
        return { label: `P${actor} · Gary`, tone: 'is-gary', keys: chip('Move', move) + chip('Jump', jump) + chip('Dive', dive) };
      });
    },
    buildMatchSummary: (sim, { stage, round1, round2 }, input) => {
      const first = round1 as FriendRoundResult;
      if (stage === 'intermission') {
        return { heading: 'Shift Change', html: friendShiftChangeHtml(sim, first, input), intermission: true };
      }
      if (round2) {
        return {
          heading: 'Final Verdict',
          html: friendVerdictHtml(sim, first, round2 as FriendRoundResult),
          intermission: false,
        };
      }
    },
  },
  doubleBooking: {
    id: 'doubleBooking',
    pauseCapabilities: () => ({ restartLabel: 'Restart race' }),
    pauseMeta: (sim) => ({
      modeLabel: `Double Booking · ${sim.doubleBooking?.config.shiftLength === 'quick' ? 'Quick' : 'Full'}`,
      targetX: sim.doubleBooking?.goalX,
      leadX: Math.max(sim.gary.x, sim.gary2?.x ?? sim.gary.x),
      checkpointX: sim.doubleBooking?.leaderCheckpoint.x,
    }),
    renderPauseHelp: (_sim, settings, input, loadout) =>
      renderControlCard(settings, input, loadout, (actor, _hints, { aim, gust, spots }) => ({
        label: actor === 1 ? 'P1 · Gold Gary' : 'P2 · Blue Gary',
        tone: `is-p${actor}`,
        keys: aim + gust + spots,
      })),
    summaryPresentation: () => ({
      heading: 'Double Booking',
      againLabel: 'Race Again',
      coopBtnLabel: 'Change Mode / Mountain',
      primaryAction: 'again',
      renderHtml: doubleBookingReportHtml,
    }),
  },
} satisfies Record<BuiltInModeId, ModeUiPolicy>;

const policies = new Map<SimModeId, ModeUiPolicy>(
  Object.values(builtInPolicies).map((policy) => [policy.id, policy]),
);
export const MODE_UI_POLICIES: ReadonlyMap<SimModeId, ModeUiPolicy> = policies;

export function registerModeUiPolicy(policy: ModeUiPolicy): () => void {
  if (policies.has(policy.id)) throw new Error(`Mode UI policy already registered: ${policy.id}`);
  policies.set(policy.id, policy);
  return () => { if (policies.get(policy.id) === policy) policies.delete(policy.id); };
}

export function getModeUiPolicy(modeId?: SimModeId): ModeUiPolicy {
  return (modeId === undefined ? undefined : policies.get(modeId)) ?? builtInPolicies.casual;
}
