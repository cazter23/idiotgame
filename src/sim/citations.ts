import { SKILL } from './config';
import type { DeathKind } from './gary';
import { LEVELS } from './level';
import type { PowerKind } from './powers';
import type { Modifiers, SimEvent } from './sim';
import { ALL_SYNERGY_KINDS, type SynergyKind } from './synergies';

export type GarySkinId =
  | 'classic'
  | 'tourist'
  | 'beekeeper'
  | 'skipro'
  | 'crashtest'
  | 'tinfoil'
  | 'wizard'
  | 'cloudhopper'
  | 'safety'
  | 'stunt'
  | 'deity';

export type CitationId =
  | 'foothills-graduate'
  | 'blunder-survivor'
  | 'wipeout-legend'
  | 'hr-incident-report'
  | 'field-scientist'
  | 'osha-compliant'
  | 'in-the-zone'
  | 'air-mail'
  | 'waiver-signed'
  | 'sunset-legend';

export type CitationPillar =
  | 'progression'
  | 'comedy'
  | 'physics'
  | 'guardian'
  | 'flow'
  | 'loadout'
  | 'waiver'
  | 'sprint';

export type UnlockSource = 'default' | 'citation' | 'secret';

export interface GarySkinDef {
  id: GarySkinId;
  name: string;
  tagline: string;
  citationId: CitationId | null;
  /** How this outfit is unlocked; omitted means 'default' for classic and 'citation' otherwise. */
  unlockSource?: UnlockSource;
  /** Playful hint shown in the inspector for easter-egg skins without a Citation card. */
  secretText?: string;
}

export interface CitationDef {
  id: CitationId;
  title: string;
  pillar: CitationPillar;
  description: string;
  skinId: Exclude<GarySkinId, 'classic'>;
  targetCount: number;
  /** Declarative mountain completion target (e.g. 'tutorial', 'mt-blunder', 'mt-wipeout'). */
  readonly levelId?: string;
}

export const GARY_SKINS: readonly GarySkinDef[] = [
  { id: 'classic', name: 'Classic Gary', tagline: 'Original beanie. Zero survival instincts.', citationId: null },
  { id: 'tourist', name: 'Sunscreen Tourist', tagline: 'Here for the view and several preventable accidents.', citationId: 'foothills-graduate' },
  { id: 'beekeeper', name: 'Bee-Keeper Gary', tagline: 'The veil is protective. The hugging is not.', citationId: 'blunder-survivor' },
  { id: 'skipro', name: '80s Ski-Pro', tagline: 'Neon is a legally recognised safety feature.', citationId: 'wipeout-legend' },
  { id: 'crashtest', name: 'Crash-Test Gary', tagline: 'Seven incidents. Somehow still employee of the month.', citationId: 'hr-incident-report' },
  { id: 'tinfoil', name: 'Tin-Foil Gary', tagline: 'The mountain is hiding something. Probably another mountain.', citationId: 'field-scientist' },
  { id: 'safety', name: 'HR Safety Intern', tagline: 'High-vis vest. Low-risk climb. Paperwork immaculate.', citationId: 'osha-compliant' },
  { id: 'wizard', name: 'Combo Wizard', tagline: 'Turns three good saves into one suspicious robe.', citationId: 'in-the-zone' },
  { id: 'cloudhopper', name: 'Cloud Hopper', tagline: 'Fragile cargo. Miraculous delivery.', citationId: 'air-mail' },
  { id: 'stunt', name: 'Stunt Gary', tagline: 'Signed the waiver without reading past “danger”.', citationId: 'waiver-signed' },
  { id: 'deity', name: 'Golden Deity Gary', tagline: 'Officially too shiny for ordinary performance review.', citationId: 'sunset-legend' },
];

export const CITATIONS: readonly CitationDef[] = [
  { id: 'foothills-graduate', title: 'Foothills Graduate', pillar: 'progression', description: 'Summit Sunny Foothills in any non-tainted mode.', skinId: 'tourist', targetCount: 1, levelId: 'tutorial' },
  { id: 'blunder-survivor', title: 'Blunder Survivor', pillar: 'progression', description: 'Summit Mt. Blunder in any non-tainted mode.', skinId: 'beekeeper', targetCount: 1, levelId: 'mt-blunder' },
  { id: 'wipeout-legend', title: 'Wipeout Legend', pillar: 'progression', description: 'Summit Mt. Wipeout in any non-tainted mode.', skinId: 'skipro', targetCount: 1, levelId: 'mt-wipeout' },
  { id: 'hr-incident-report', title: 'HR Incident Report', pillar: 'comedy', description: 'Witness 7 unique kinds of Gary incident.', skinId: 'crashtest', targetCount: 7 },
  { id: 'field-scientist', title: 'Field Scientist', pillar: 'physics', description: 'Trigger 3 distinct hazard tricks or power synergies.', skinId: 'tinfoil', targetCount: 3 },
  { id: 'osha-compliant', title: 'OSHA Compliant', pillar: 'guardian', description: 'Summit any mountain with zero deaths.', skinId: 'safety', targetCount: 1 },
  { id: 'in-the-zone', title: 'In The Zone', pillar: 'flow', description: 'Reach Divine Flow (Devotion Tier ×3) during a climb.', skinId: 'wizard', targetCount: 1 },
  { id: 'air-mail', title: 'Air Mail', pillar: 'loadout', description: 'Summit with Gust + Nimbus + Boulder, without Earth.', skinId: 'cloudhopper', targetCount: 1 },
  { id: 'waiver-signed', title: 'Waiver Signed', pillar: 'waiver', description: 'Summit with any Challenge Waiver or Official Sprint active.', skinId: 'stunt', targetCount: 1 },
  { id: 'sunset-legend', title: 'Sunset Legend', pillar: 'sprint', description: 'Earn Gold or Deity on every mountain, or any Deity medal in Official Sprint.', skinId: 'deity', targetCount: 3 },
];

export type SprintRecordsSnapshot = Record<string, { medal: 'deity' | 'gold' | 'silver' | 'bronze' | null }>;

export interface CareerState {
  version: 1;
  equippedSkin: GarySkinId;
  /** Rotate a fresh unlocked outfit at the start of each climb. */
  shuffleUnlocked: boolean;
  unlockedCitations: CitationId[];
  /** Citations unlocked since the player last opened Wardrobe (for notification dot). */
  unseenSkins: GarySkinId[];
  /** Unique DeathKinds witnessed across non-tainted runs. */
  deathKindsSeen: DeathKind[];
  /** Unique SynergyKinds triggered across non-tainted runs. */
  synergiesSeen: SynergyKind[];
  /** Mountain IDs summited at least once. */
  mountainsCleared: string[];
}

export interface ClimbWinSnapshot {
  levelId: string;
  deaths: number;
  loadout: readonly PowerKind[];
  modifiers: Readonly<Modifiers>;
  bestDevotionStreak: number;
  sprintRecords: SprintRecordsSnapshot;
  allLevelIds: readonly string[];
}

export interface CitationProgress {
  current: number;
  target: number;
  done: boolean;
  label: string;
}

export type CareerUpdate = { state: CareerState; newlyUnlocked: CitationId[] };

const DEATH_KINDS: readonly DeathKind[] = ['drowned', 'mauled', 'spiked', 'flattened', 'snowballed', 'smitten', 'splat', 'flung', 'zapped', 'stung'];
const CITATION_BY_ID = new Map(CITATIONS.map((citation) => [citation.id, citation]));
const SKIN_BY_ID = new Map(GARY_SKINS.map((skin) => [skin.id, skin]));
const MOUNTAIN_CITATIONS = CITATIONS.filter(
  (citation): citation is CitationDef & { readonly levelId: string } => Boolean(citation.levelId),
);

/** Declaratively find the progression Citation tied to a mountain id, if any. */
export function citationForLevel(levelId: string): CitationDef | undefined {
  return MOUNTAIN_CITATIONS.find((citation) => citation.levelId === levelId);
}

export function emptyCareerState(): CareerState {
  return {
    version: 1,
    equippedSkin: 'classic',
    shuffleUnlocked: false,
    unlockedCitations: [],
    unseenSkins: [],
    deathKindsSeen: [],
    synergiesSeen: [],
    mountainsCleared: [],
  };
}

export function skinUnlockSource(skin: GarySkinDef): UnlockSource {
  if (skin.unlockSource) return skin.unlockSource;
  return skin.id === 'classic' || skin.citationId === null ? 'default' : 'citation';
}

export function isSkinUnlocked(state: CareerState, skinId: GarySkinId): boolean {
  const skin = SKIN_BY_ID.get(skinId);
  if (!skin) return false;
  if (skinUnlockSource(skin) === 'default') return true;
  const citationId = skin.citationId;
  return Boolean(citationId && state.unlockedCitations.includes(citationId));
}

export function unlockedSkinIds(state: CareerState): GarySkinId[] {
  return GARY_SKINS.filter((skin) => isSkinUnlocked(state, skin.id)).map((skin) => skin.id);
}

/** Picks a random unlocked outfit for a climb; skips `avoid` so consecutive climbs feel fresh. */
export function pickShuffleSkin(
  state: CareerState,
  random: () => number,
  avoid?: GarySkinId,
): GarySkinId {
  if (!state.shuffleUnlocked) return state.equippedSkin;
  const unlocked = unlockedSkinIds(state);
  if (unlocked.length < 2) return state.equippedSkin;
  const pool = avoid ? unlocked.filter((id) => id !== avoid) : unlocked;
  const choices = pool.length > 0 ? pool : unlocked;
  const roll = Math.max(0, Math.min(0.999999, random()));
  return choices[Math.floor(roll * choices.length)] ?? state.equippedSkin;
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function medalAtLeastGold(medal: SprintRecordsSnapshot[string]['medal'] | undefined): boolean {
  return medal === 'gold' || medal === 'deity';
}

function sunsetQualifies(records: SprintRecordsSnapshot, allLevelIds: readonly string[]): boolean {
  return Object.values(records).some((record) => record.medal === 'deity') ||
    allLevelIds.length > 0 && allLevelIds.every((id) => medalAtLeastGold(records[id]?.medal));
}

function unlock(state: CareerState, ids: readonly CitationId[]): CareerUpdate {
  const newlyUnlocked = ids.filter((id, index) =>
    ids.indexOf(id) === index && !state.unlockedCitations.includes(id));
  if (!newlyUnlocked.length) return { state, newlyUnlocked: [] };
  const unseenSkins = newlyUnlocked.map((id) => CITATION_BY_ID.get(id)!.skinId);
  return {
    state: {
      ...state,
      unlockedCitations: [...state.unlockedCitations, ...newlyUnlocked],
      unseenSkins: unique([...state.unseenSkins, ...unseenSkins]),
    },
    newlyUnlocked,
  };
}

function unlockAfter(state: CareerState, ids: CitationId[]): CareerUpdate {
  const result = unlock(state, ids);
  return result.newlyUnlocked.length ? result : { state, newlyUnlocked: [] };
}

export function citationProgress(
  state: CareerState,
  id: CitationId,
  sprintRecords: SprintRecordsSnapshot = {},
): CitationProgress {
  const definition = CITATION_BY_ID.get(id)!;
  const unlocked = state.unlockedCitations.includes(id);
  const target = id === 'sunset-legend' ? LEVELS.length : definition.targetCount;
  const anyDeity = id === 'sunset-legend' && Object.values(sprintRecords).some((record) => record.medal === 'deity');
  let current = 0;
  let label = '0 / 1';
  if (definition.levelId) {
    current = unlocked || state.mountainsCleared.includes(definition.levelId) ? 1 : 0;
    label = `${current} / 1`;
  } else {
    switch (id) {
      case 'hr-incident-report':
        current = unlocked ? target : Math.min(target, state.deathKindsSeen.length);
        label = `${current} / ${target} deaths`;
        break;
      case 'field-scientist':
        current = unlocked ? target : Math.min(target, state.synergiesSeen.length);
        label = `${current} / ${target} tricks`;
        break;
      case 'sunset-legend': {
        const goldCount = LEVELS.filter((level) => medalAtLeastGold(sprintRecords[level.id]?.medal)).length;
        if (anyDeity) {
          current = target;
          label = 'Deity earned!';
        } else {
          current = unlocked ? target : Math.min(target, goldCount);
          label = `${current} / ${target} Gold`;
        }
        break;
      }
      default:
        current = unlocked ? 1 : 0;
        label = `${current} / 1`;
    }
  }
  return { current, target, done: unlocked || anyDeity || current >= target, label };
}

export function applyMidRunEvent(state: CareerState, event: SimEvent): CareerUpdate {
  let next = state;
  const candidates: CitationId[] = [];
  if (event.type === 'death' && !state.deathKindsSeen.includes(event.kind)) {
    next = { ...next, deathKindsSeen: [...next.deathKindsSeen, event.kind] };
  }
  if (next.deathKindsSeen.length >= 7) candidates.push('hr-incident-report');
  if (event.type === 'synergy' && !next.synergiesSeen.includes(event.kind)) {
    next = { ...next, synergiesSeen: [...next.synergiesSeen, event.kind] };
  }
  if (next.synergiesSeen.length >= 3) candidates.push('field-scientist');
  if (event.type === 'devotion' && event.tier === 3) candidates.push('in-the-zone');
  return unlockAfter(next, candidates);
}

export function applyClimbWin(state: CareerState, summary: ClimbWinSnapshot): CareerUpdate {
  const next = state.mountainsCleared.includes(summary.levelId)
    ? state
    : { ...state, mountainsCleared: [...state.mountainsCleared, summary.levelId] };
  const candidates: CitationId[] = [];
  const mountainCitation = citationForLevel(summary.levelId);
  if (mountainCitation) candidates.push(mountainCitation.id);
  if (summary.deaths === 0) candidates.push('osha-compliant');
  if (summary.bestDevotionStreak >= SKILL.devotionTier3) candidates.push('in-the-zone');
  if (summary.loadout.includes('nimbus') && summary.loadout.includes('boulder') && !summary.loadout.includes('earth')) {
    candidates.push('air-mail');
  }
  if (summary.modifiers.ironGary || summary.modifiers.extraDumb || summary.modifiers.clumsyGod) {
    candidates.push('waiver-signed');
  }
  if (sunsetQualifies(summary.sprintRecords, summary.allLevelIds)) candidates.push('sunset-legend');
  return unlockAfter(next, candidates);
}

export function reconcileCareerFromRecords(
  state: CareerState,
  casualRecords: Record<string, { fewestDeaths: number }>,
  sprintRecords: SprintRecordsSnapshot,
  allLevelIds: readonly string[],
): CareerUpdate {
  const cleared = unique([
    ...state.mountainsCleared,
    ...Object.keys(casualRecords),
    ...Object.keys(sprintRecords),
  ]);
  const next = cleared.length === state.mountainsCleared.length ? state : { ...state, mountainsCleared: cleared };
  const candidates: CitationId[] = [];
  for (const citation of MOUNTAIN_CITATIONS) {
    if (cleared.includes(citation.levelId)) candidates.push(citation.id);
  }
  const hasSprintRecord = Object.keys(sprintRecords).length > 0;
  if (Object.values(casualRecords).some((record) => record.fewestDeaths === 0) || hasSprintRecord) {
    candidates.push('osha-compliant');
  }
  if (hasSprintRecord) candidates.push('waiver-signed');
  if (sunsetQualifies(sprintRecords, allLevelIds)) candidates.push('sunset-legend');
  return unlockAfter(next, candidates);
}

function validIds<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return unique(value.filter((entry): entry is T => typeof entry === 'string' && allowed.includes(entry as T)));
}

export function parseCareerState(raw: string | null): CareerState {
  const empty = emptyCareerState();
  if (raw === null) return empty;
  try {
    const saved = JSON.parse(raw) as Partial<CareerState> | null;
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return empty;
    const unlockedCitations = validIds(saved.unlockedCitations, CITATIONS.map((citation) => citation.id));
    const deathKindsSeen = validIds(saved.deathKindsSeen, DEATH_KINDS);
    const synergiesSeen = validIds(saved.synergiesSeen, ALL_SYNERGY_KINDS);
    const mountainIds = LEVELS.map((level) => level.id);
    const mountainsCleared = validIds(saved.mountainsCleared, mountainIds);
    const candidate: CareerState = {
      ...empty,
      unlockedCitations,
      shuffleUnlocked: saved.shuffleUnlocked === true,
      deathKindsSeen,
      synergiesSeen,
      mountainsCleared,
      unseenSkins: validIds(saved.unseenSkins, GARY_SKINS.map((skin) => skin.id))
        .filter((id) => isSkinUnlocked({ ...empty, unlockedCitations }, id)),
    };
    const equippedSkin = validIds([saved.equippedSkin], GARY_SKINS.map((skin) => skin.id))[0];
    candidate.equippedSkin = equippedSkin && isSkinUnlocked(candidate, equippedSkin) ? equippedSkin : 'classic';
    candidate.shuffleUnlocked = saved.shuffleUnlocked === true && unlockedSkinIds(candidate).length >= 2;
    return candidate;
  } catch {
    return empty;
  }
}
