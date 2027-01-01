import { DAY_SHIFT_CAMPAIGN, scopeToDayShift } from '../campaigns';
import type { DeathKind } from '../gary';
import { ALL_SYNERGY_KINDS, type SynergyKind } from '../synergies';
import { CHRONO_SKINS, SHRINE_BY_ID, SKIN_BY_ID } from './catalog';
import type {
  CareerState,
  CitationDef,
  CitationId,
  CitationProgress,
  SprintMedalTier,
  SprintRecordsSnapshot,
} from './types';

const CHRONO_SKIN_BY_ID = new Map(CHRONO_SKINS.map((skin) => [skin.id, skin]));

export const MEDAL_ORDER: readonly SprintMedalTier[] = ['bronze', 'silver', 'gold', 'deity'];

export function medalRank(medal: SprintMedalTier | null | undefined): number {
  if (!medal) return -1;
  return MEDAL_ORDER.indexOf(medal);
}

export function medalAtLeast(medal: SprintMedalTier | null | undefined, min: SprintMedalTier): boolean {
  return medalRank(medal) >= medalRank(min);
}

export const DEATH_KINDS: readonly DeathKind[] = [
  'drowned',
  'mauled',
  'spiked',
  'flattened',
  'snowballed',
  'smitten',
  'splat',
  'flung',
  'zapped',
  'stung',
  'toasted',
  'chomped',
  'quicksunk',
  'scorched',
  'gonged',
  'stamped',
  'flared',
  'returned',
];

export const CITATIONS: readonly CitationDef[] = [
  // Expedition (8)
  { id: 'foothills-graduate', title: 'Foothills Graduate', pillar: 'expedition', description: 'Summit Sunny Foothills in any non-tainted mode.', rewardStars: 45, targetCount: 1, levelId: 'tutorial' },
  { id: 'blunder-survivor', title: 'Blunder Survivor', pillar: 'expedition', description: 'Summit Mt. Blunder in any non-tainted mode.', rewardStars: 55, targetCount: 1, levelId: 'mt-blunder' },
  { id: 'wipeout-legend', title: 'Wipeout Legend', pillar: 'expedition', description: 'Summit Mt. Wipeout in any non-tainted mode.', rewardStars: 65, targetCount: 1, levelId: 'mt-wipeout' },
  { id: 'sizzle-survivor', title: 'Sizzle Survivor', pillar: 'expedition', description: 'Summit Mt. Sizzle in any non-tainted mode.', rewardStars: 75, targetCount: 1, levelId: 'mt-sizzle' },
  { id: 'mirage-survivor', title: 'Mirage Survivor', pillar: 'expedition', description: 'Summit Mt. Mirage in any non-tainted mode.', rewardStars: 85, targetCount: 1, levelId: 'mt-mirage', trophyReward: { kind: 'chrono', id: 'hourglass' } },
  { id: 'audacity-survivor', title: 'Executive Ascension', pillar: 'expedition', description: 'Summit Mt. Audacity in any non-tainted mode.', rewardStars: 100, targetCount: 1, levelId: 'mt-audacity', trophyReward: { kind: 'chrono', id: 'heaven-hr' } },
  { id: 'osha-compliant', title: 'OSHA Compliant', pillar: 'expedition', description: 'Summit any mountain with zero deaths.', rewardStars: 75, targetCount: 1 },
  { id: 'waiver-signed', title: 'Waiver Signed', pillar: 'expedition', description: 'Complete 3 climbs with a Challenge Waiver or Official Sprint active.', rewardStars: 75, targetCount: 3 },
  // Combo & Skill Mastery (12)
  { id: 'field-scientist', title: 'Field Scientist', pillar: 'combo', description: 'Trigger 4 distinct power or hazard synergies.', rewardStars: 50, targetCount: 4 },
  { id: 'mad-scientist', title: 'Mad Scientist', pillar: 'combo', description: `Trigger all ${ALL_SYNERGY_KINDS.length} distinct power and hazard synergies.`, rewardStars: 110, targetCount: ALL_SYNERGY_KINDS.length },
  { id: 'in-the-zone', title: 'In The Zone', pillar: 'combo', description: 'Reach Divine Flow (Devotion Tier ×3) 5 times across your career.', rewardStars: 70, targetCount: 5 },
  { id: 'air-mail', title: 'Air Mail', pillar: 'combo', description: 'Summit 2 different mountains with Gust + Nimbus + Boulder, without Earth.', rewardStars: 85, targetCount: 2 },
  { id: 'close-call', title: 'Close Call', pillar: 'combo', description: 'Pull off 15 Clutch Saves across your career.', rewardStars: 75, targetCount: 15 },
  { id: 'smooth-operator', title: 'Smooth Operator', pillar: 'combo', description: 'Land 15 Feather Landings across your career.', rewardStars: 70, targetCount: 15 },
  { id: 'alley-oop-ace', title: 'Alley-Oop Ace', pillar: 'combo', description: 'Chain 20 Nimbus Alley-Oops across your career.', rewardStars: 75, targetCount: 20 },
  { id: 'shrine-architect', title: 'Shrine Architect', pillar: 'combo', description: 'Build 60 Shrines across your career.', rewardStars: 80, targetCount: 60 },
  { id: 'combo-artist', title: 'Combo Artist', pillar: 'combo', description: 'Trigger 30 total synergies across your career.', rewardStars: 75, targetCount: 30 },
  { id: 'slingshot-ace', title: 'Airborne HR Policy', pillar: 'combo', description: 'Land 10 Slingshot or Trapeze synergies with Halo Tether.', rewardStars: 70, targetCount: 10 },
  { id: 'thermal-specialist', title: 'Thermal Hazard Specialist', pillar: 'combo', description: 'Trigger 6 Meteor Catch or Jawbreaker synergies on volcanic climbs.', rewardStars: 75, targetCount: 6 },
  { id: 'executive-clearance', title: 'Executive Clearance', pillar: 'combo', description: 'Trigger all 4 celestial synergies (Paper Jam, Express Mail, Halo Hop, Sunscreen).', rewardStars: 95, targetCount: 4 },
  // Comedy & Chaos (3)
  { id: 'hr-incident-report', title: 'HR Incident Report', pillar: 'comedy', description: 'Witness 7 unique kinds of Gary deaths.', rewardStars: 60, targetCount: 7 },
  { id: 'full-medical-chart', title: 'Full Medical Chart', pillar: 'comedy', description: `Witness all ${DEATH_KINDS.length} unique kinds of Gary deaths.`, rewardStars: 105, targetCount: DEATH_KINDS.length },
  { id: 'frequent-flyer', title: 'Frequent Flyer', pillar: 'comedy', description: 'Witness 50 total Gary deaths across your career.', rewardStars: 65, targetCount: 50 },
  // Sunset Sprint Prestige (4)
  { id: 'bronze-sprinter', title: 'Bronze Sprinter', pillar: 'sprint', description: 'Earn Official Sprint medals (Bronze or better) on every mountain.', rewardStars: 80, targetCount: DAY_SHIFT_CAMPAIGN.levelIds.length },
  {
    id: 'gold-standard',
    title: 'Gold Standard',
    pillar: 'sprint',
    description: 'Earn Gold or Deity on every mountain in Official Sprint.',
    rewardStars: 125,
    targetCount: DAY_SHIFT_CAMPAIGN.levelIds.length,
    trophyReward: { kind: 'shrine', id: 'goldengary' },
  },
  {
    id: 'silver-ascension',
    title: 'Silver Ascension',
    pillar: 'sprint',
    description: 'Earn a Deity medal on any 1 mountain in Official Sprint.',
    rewardStars: 105,
    targetCount: 1,
    trophyReward: { kind: 'skin', id: 'silver' },
  },
  {
    id: 'sunset-legend',
    title: 'Sunset Legend',
    pillar: 'sprint',
    description: 'Earn a Deity medal on every mountain in Official Sprint.',
    rewardStars: 220,
    targetCount: DAY_SHIFT_CAMPAIGN.levelIds.length,
    trophyReward: { kind: 'skin', id: 'deity' },
  },
];

export const CITATION_BY_ID = new Map(CITATIONS.map((citation) => [citation.id, citation]));
export const MOUNTAIN_CITATIONS = CITATIONS.filter(
  (citation): citation is CitationDef & { readonly levelId: string } => Boolean(citation.levelId),
);
export const ALL_CITATION_IDS = CITATIONS.map((citation) => citation.id);

/** Declaratively find the progression Citation tied to a mountain id, if any. */
export function citationForLevel(levelId: string): CitationDef | undefined {
  return MOUNTAIN_CITATIONS.find((citation) => citation.levelId === levelId);
}

export function citationDefById(id: CitationId): CitationDef | undefined {
  return CITATION_BY_ID.get(id);
}

/** Human-readable name of the Trophy skin or shrine granted by a Citation, or null if star-only. */
export function citationTrophyLabel(citation: CitationDef): string | null {
  const trophy = citation.trophyReward;
  if (!trophy) return null;
  if (trophy.kind === 'chrono') return (CHRONO_SKIN_BY_ID.get(trophy.id)?.name ?? trophy.id) + ' · Chrono';
  if (trophy.kind === 'skin') return SKIN_BY_ID.get(trophy.id)?.name ?? trophy.id;
  return SHRINE_BY_ID.get(trophy.id)?.name ?? trophy.id;
}

export function citationProgress(
  state: CareerState,
  id: CitationId,
  sprintRecords: SprintRecordsSnapshot = {},
  allLevelIds: readonly string[] = DAY_SHIFT_CAMPAIGN.levelIds,
): CitationProgress {
  const dayShiftIds = scopeToDayShift(allLevelIds);
  const definition = CITATION_BY_ID.get(id)!;
  const unlocked = state.unlockedCitations.includes(id);
  let target = definition.targetCount;
  let current = 0;
  let label = '0 / 1';

  if (definition.levelId) {
    target = 1;
    current = unlocked || state.mountainsCleared.includes(definition.levelId) ? 1 : 0;
    label = `${current} / 1`;
  } else {
    switch (id) {
      case 'osha-compliant':
        target = 1;
        current = unlocked ? 1 : 0;
        label = `${current} / 1`;
        break;
      case 'waiver-signed':
        current = unlocked ? target : Math.min(target, state.waiverClears);
        label = `${current} / ${target} climbs`;
        break;
      case 'field-scientist':
      case 'mad-scientist':
        current = unlocked ? target : Math.min(target, state.synergiesSeen.length);
        label = `${current} / ${target} tricks`;
        break;
      case 'in-the-zone':
        current = unlocked ? target : Math.min(target, state.totalDivineFlowRuns);
        label = `${current} / ${target} flows`;
        break;
      case 'air-mail':
        current = unlocked ? target : Math.min(target, state.airMailLevels.length);
        label = `${current} / ${target} peaks`;
        break;
      case 'close-call':
        current = unlocked ? target : Math.min(target, state.totalClutchSaves);
        label = `${current} / ${target} saves`;
        break;
      case 'smooth-operator':
        current = unlocked ? target : Math.min(target, state.totalFeatherLandings);
        label = `${current} / ${target} landings`;
        break;
      case 'alley-oop-ace':
        current = unlocked ? target : Math.min(target, state.totalAlleyOops);
        label = `${current} / ${target} alley-oops`;
        break;
      case 'shrine-architect':
        current = unlocked ? target : Math.min(target, state.totalShrines);
        label = `${current} / ${target} shrines`;
        break;
      case 'combo-artist':
        current = unlocked ? target : Math.min(target, state.totalSynergies);
        label = `${current} / ${target} combos`;
        break;
      case 'slingshot-ace':
        current = unlocked ? target : Math.min(target, state.tetherSynergies);
        label = `${current} / ${target} slingshots`;
        break;
      case 'thermal-specialist':
        current = unlocked ? target : Math.min(target, state.volcanicSynergies);
        label = `${current} / ${target} thermal combos`;
        break;
      case 'executive-clearance': {
        const celestial: readonly SynergyKind[] = ['paperJam', 'expressMail', 'haloHop', 'sunscreen'];
        const count = celestial.filter((k) => state.synergiesSeen.includes(k)).length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} celestial`;
        break;
      }
      case 'hr-incident-report':
      case 'full-medical-chart':
        current = unlocked ? target : Math.min(target, state.deathKindsSeen.length);
        label = `${current} / ${target} deaths`;
        break;
      case 'frequent-flyer':
        current = unlocked ? target : Math.min(target, state.totalDeaths);
        label = `${current} / ${target} deaths`;
        break;
      case 'bronze-sprinter': {
        target = Math.max(1, dayShiftIds.length);
        const count = dayShiftIds.filter((lvl) => medalAtLeast(sprintRecords[lvl]?.medal, 'bronze')).length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} medals`;
        break;
      }
      case 'gold-standard': {
        target = Math.max(1, dayShiftIds.length);
        const count = dayShiftIds.filter((lvl) => medalAtLeast(sprintRecords[lvl]?.medal, 'gold')).length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} Gold`;
        break;
      }
      case 'silver-ascension': {
        target = 1;
        const anyDeity = dayShiftIds.some((lvl) => sprintRecords[lvl]?.medal === 'deity');
        current = unlocked || anyDeity ? 1 : 0;
        label = `${current} / 1 Deity`;
        break;
      }
      case 'sunset-legend': {
        target = Math.max(1, dayShiftIds.length);
        const count = dayShiftIds.filter((lvl) => sprintRecords[lvl]?.medal === 'deity').length;
        current = unlocked ? target : Math.min(target, count);
        label = `${current} / ${target} Deity`;
        break;
      }
    }
  }

  return { current, target, done: unlocked || current >= target, label };
}
