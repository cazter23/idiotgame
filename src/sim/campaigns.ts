// Campaign / Shift registry. Pure data + lookup helpers with zero DOM, Three.js, or level-registry runtime dependencies.
import type { LevelEntry } from './level';

export type CampaignId = string;
export type SummitTargetKind = 'sun' | 'moon' | (string & {});

export interface CampaignDef {
  readonly id: CampaignId;
  readonly name: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly casePrefix: string;
  readonly levelIds: readonly string[];
  readonly defaultSummitTarget: SummitTargetKind;
  readonly unlockRequirement?: { readonly requiredClearLevelId: string };
}

export const DEFAULT_CAMPAIGN_ID = 'day-shift';

export const DAY_SHIFT_CAMPAIGN: CampaignDef = {
  id: DEFAULT_CAMPAIGN_ID,
  name: 'Day Shift',
  subtitle: 'Keep Gary alive from base camp to the sun.',
  badge: 'Day Shift',
  casePrefix: 'Case',
  levelIds: ['tutorial', 'mt-blunder', 'mt-wipeout', 'mt-sizzle', 'mt-mirage', 'mt-audacity'],
  defaultSummitTarget: 'sun',
};

export const CAMPAIGNS: readonly CampaignDef[] = [DAY_SHIFT_CAMPAIGN];

const DAY_SHIFT_LEVEL_ID_SET: ReadonlySet<string> = new Set(DAY_SHIFT_CAMPAIGN.levelIds);

/** Scope an explicit level-ID list to Day Shift peaks (or return all Day Shift peaks when omitted). */
export function scopeToDayShift(levelIds?: readonly string[]): readonly string[] {
  if (levelIds === undefined) return DAY_SHIFT_CAMPAIGN.levelIds;
  return levelIds.filter((id) => DAY_SHIFT_LEVEL_ID_SET.has(id));
}

export function getCampaign(id: CampaignId, campaigns: readonly CampaignDef[] = CAMPAIGNS): CampaignDef | undefined {
  return campaigns.find((campaign) => campaign.id === id);
}

export function campaignForLevel(
  levelId: string,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): CampaignDef | undefined {
  return campaigns.find((campaign) => campaign.levelIds.includes(levelId));
}

export function nextLevelIdInCampaign(
  levelId: string,
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): string | null {
  const campaign = campaignForLevel(levelId, campaigns);
  if (!campaign) return null;
  const idx = campaign.levelIds.indexOf(levelId);
  if (idx < 0 || idx + 1 >= campaign.levelIds.length) return null;
  return campaign.levelIds[idx + 1];
}

export function filterLevelsForCampaign(
  campaignId: CampaignId,
  allLevels: readonly LevelEntry[],
  campaigns: readonly CampaignDef[] = CAMPAIGNS,
): LevelEntry[] {
  const campaign = getCampaign(campaignId, campaigns);
  if (!campaign) return [];
  const byId = new Map(allLevels.map((entry) => [entry.id, entry]));
  const out: LevelEntry[] = [];
  for (const levelId of campaign.levelIds) {
    const entry = byId.get(levelId);
    if (entry) out.push(entry);
  }
  return out;
}
