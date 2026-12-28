import type { PowerKind } from './powers';

/** Local two-player slot identifier. P1 is Gold, P2 is Sky-Blue. */
export type PlayerSlot = 1 | 2;

/** How the Committee of Gods divides (or shares) the three god powers. */
export type CoopRuleset = 'split' | 'shared';

/** Pure co-op configuration passed to Sim. Omit for solo climbs. */
export interface CoopConfig {
  ruleset: CoopRuleset;
  /** In `split`, P2 owns Gust and P1 owns both Spot powers. Ignored in `shared`. */
  swapRoles?: boolean;
}

export interface CoopPlayerStats {
  casts: number;
  faithSpent: number;
  /** Shrines built plus last-second Clutch Saves credited to this player. */
  saves: number;
  /** Friendly-fire deaths attributed solely to this player. */
  kills: number;
  /** Friendly-fire deaths where both P1 and P2 were jointly liable. */
  jointKills: number;
}

export interface CoopStats {
  1: CoopPlayerStats;
  2: CoopPlayerStats;
}

export interface CoopHrSuperlatives {
  employee: PlayerSlot | null;
  liability: PlayerSlot | null;
  mutuallyIncompetent: boolean;
}

export function createCoopStats(): CoopStats {
  return {
    1: { casts: 0, faithSpent: 0, saves: 0, kills: 0, jointKills: 0 },
    2: { casts: 0, faithSpent: 0, saves: 0, kills: 0, jointKills: 0 },
  };
}

/** True when `actor` is permitted to cast `kind` under the active co-op ruleset. */
export function playerCanUsePower(coop: CoopConfig | undefined, actor: PlayerSlot, kind: PowerKind): boolean {
  if (!coop || coop.ruleset === 'shared') return true;
  const gustOwner: PlayerSlot = coop.swapRoles ? 2 : 1;
  return kind === 'gust' ? actor === gustOwner : actor !== gustOwner;
}

/** Which player owns a power in split custody, or 'both' in shared custody. */
export function powerOwner(coop: CoopConfig | undefined, kind: PowerKind): PlayerSlot | 'both' {
  if (!coop || coop.ruleset === 'shared') return 'both';
  const gustOwner: PlayerSlot = coop.swapRoles ? 2 : 1;
  return kind === 'gust' ? gustOwner : gustOwner === 1 ? 2 : 1;
}

/** Dry Heaven HR superlatives for the two-column Blame Report. */
export function computeCoopHrSuperlatives(stats: CoopStats): CoopHrSuperlatives {
  const p1 = stats[1];
  const p2 = stats[2];
  const kills1 = p1.kills + p1.jointKills;
  const kills2 = p2.kills + p2.jointKills;
  if (
    p1.saves === p2.saves &&
    p1.kills === p2.kills &&
    p1.jointKills === p2.jointKills &&
    p1.faithSpent === p2.faithSpent
  ) {
    return { employee: null, liability: null, mutuallyIncompetent: true };
  }

  let employee: PlayerSlot | null = null;
  if (p1.saves !== p2.saves) employee = p1.saves > p2.saves ? 1 : 2;
  else if (kills1 !== kills2) employee = kills1 < kills2 ? 1 : 2;

  let liability: PlayerSlot | null = null;
  if (kills1 !== kills2) liability = kills1 > kills2 ? 1 : 2;
  else if (p1.kills !== p2.kills) liability = p1.kills > p2.kills ? 1 : 2;
  else if (p1.faithSpent !== p2.faithSpent) liability = p1.faithSpent > p2.faithSpent ? 1 : 2;

  if (!employee && !liability) return { employee: null, liability: null, mutuallyIncompetent: true };
  return { employee, liability, mutuallyIncompetent: false };
}
