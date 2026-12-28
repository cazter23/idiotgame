import { clearSummitPhotos } from './summit-photos';
import { COLLECTIONS, EQUIPMENT, pieceOwned, wornSet, type CosmeticSet } from '../sim/cosmetic-sets';
import {
  BOULDER_SKINS,
  CITATIONS,
  INCIDENT_IDS,
  type Incident,
  DIVINE_FX_THEMES,
  EARTH_SKINS,
  GARY_SKINS,
  NIMBUS_SKINS,
  SHRINE_MONUMENTS,
  TETHER_SKINS,
  CHRONO_SKINS,
  applyClimbWin,
  applyMidRunEvent,
  buyBoulderSkin,
  buyEarthSkin,
  buyNimbusSkin,
  buyPowerFx,
  buyShrine,
  buySkin,
  buyTetherSkin,
  buyChronoSkin,
  citationProgress,
  emptyCareerState,
  isBoulderSkinUnlocked,
  isEarthSkinUnlocked,
  isNimbusSkinUnlocked,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
  isTetherSkinUnlocked,
  isChronoSkinUnlocked,
  parseCareerState,
  reconcileCareerFromRecords,
  unlockedSkinIds,
  type BoulderSkinId,
  type CareerState,
  type CitationId,
  type CitationProgress,
  type ClimbStarPayout,
  type ClimbWinSnapshot,
  type EarthSkinId,
  type GarySkinId,
  type NimbusSkinId,
  type PowerFxId,
  type PromotionEvent,
  type ShrineMonumentId,
  type SprintRecordsSnapshot,
  type TetherSkinId,
  type ChronoSkinId,
} from '../sim/citations';
import {
  STORY_DISCOVERY_IDS,
  STORY_DOCUMENT_IDS,
  STORY_FILM_IDS,
  appendStoryId,
  isStoryCaseId,
  sortStoryCaseIds,
  type CareerStoryState,
} from '../sim/story-state';
import { LEVELS } from '../sim/level';
import type { PowerKind, SpotPowerKind } from '../sim/powers';
import {
  CAMPAIGN_ORDER,
  HR_RANKS,
  computeCareerRank,
  getNextRankProgress,
  isLevelUnlocked as isLevelUnlockedForState,
  isPowerUnlocked as isPowerUnlockedForState,
  isSprintUnlockedForLevel,
  sanitizeLoadoutForProgression,
  type HrRankDef,
  type NextRankProgress,
} from '../sim/progression';
import type { SimEvent } from '../sim/sim';
import type { RecordsByLevel, SprintRecordsByLevel } from './run-records';

export const CAREER_STORAGE_KEY = 'keep-gary-alive:career-v1';

type CareerListener = (state: Readonly<CareerState>) => void;

/** Reactive localStorage-backed Gold Star bank, Locker unlocks, and Citations (separate from time records). */
export class CareerStore {
  private current: CareerState;
  private listeners = new Set<CareerListener>();
  private sprintRecords: SprintRecordsSnapshot = {};

  constructor() {
    this.current = this.load();
  }

  get value(): Readonly<CareerState> {
    return this.current;
  }

  get collection() {
    return wornSet(this.current);
  }

  equipCollection(set: CosmeticSet) {
    if (!COLLECTIONS.includes(set) || !set.pieces.every(piece => pieceOwned(this.current, piece))) return false;
    const changes = Object.fromEntries(set.pieces.map(piece => [EQUIPMENT[piece.slot], piece.id]));
    this.commit({ ...this.current, ...changes });
    return true;
  }

  get goldStars(): number {
    return this.current.goldStars;
  }

  get equippedSkin(): GarySkinId {
    return this.current.equippedSkin;
  }

  get equippedPowerFx(): PowerFxId {
    return this.current.equippedPowerFx;
  }

  get equippedEarthSkin(): EarthSkinId {
    return this.current.equippedEarthSkin;
  }

  get equippedBoulderSkin(): BoulderSkinId {
    return this.current.equippedBoulderSkin;
  }

  get equippedNimbusSkin(): NimbusSkinId {
    return this.current.equippedNimbusSkin;
  }

  get equippedTetherSkin(): TetherSkinId {
    return this.current.equippedTetherSkin;
  }

  get equippedChronoSkin(): ChronoSkinId {
    return this.current.equippedChronoSkin;
  }

  get equippedShrine(): ShrineMonumentId {
    return this.current.equippedShrine;
  }

  get rank(): HrRankDef {
    return computeCareerRank(
      this.current,
      this.sprintRecords,
      LEVELS.map((level) => level.id),
    );
  }

  getRank(sprintRecords: SprintRecordsSnapshot = this.sprintRecords): HrRankDef {
    return computeCareerRank(
      this.current,
      sprintRecords,
      LEVELS.map((level) => level.id),
    );
  }

  nextRankProgress(sprintRecords: SprintRecordsSnapshot = this.sprintRecords): NextRankProgress | null {
    return getNextRankProgress(
      this.current,
      sprintRecords,
      LEVELS.map((level) => level.id),
    );
  }

  isLevelUnlocked(levelId: string): boolean {
    return isLevelUnlockedForState(this.current, levelId);
  }

  isPowerUnlocked(power: PowerKind): boolean {
    return isPowerUnlockedForState(this.current, power);
  }

  isSprintUnlocked(levelId: string): boolean {
    return isSprintUnlockedForLevel(this.current, levelId);
  }

  sanitizeLoadout(loadout?: readonly PowerKind[] | null, fallbackLevelId?: string): readonly PowerKind[] {
    return sanitizeLoadoutForProgression(this.current, loadout, fallbackLevelId);
  }

  hasSeenPowerHint(power: SpotPowerKind): boolean {
    return this.current.seenPowerHints.includes(power);
  }

  markPowerHintSeen(power: SpotPowerKind): void {
    if (this.current.seenPowerHints.includes(power)) return;
    this.commit({
      ...this.current,
      seenPowerHints: [...this.current.seenPowerHints, power],
    });
  }

  isLevelNew(levelId: string): boolean {
    return this.isLevelUnlocked(levelId) && this.current.unseenLevels.includes(levelId);
  }

  markLevelSeen(levelId: string): void {
    if (!this.current.unseenLevels.includes(levelId)) return;
    this.commit({
      ...this.current,
      unseenLevels: this.current.unseenLevels.filter((id) => id !== levelId),
    });
  }

  get pendingArrivals(): readonly string[] {
    return sortStoryCaseIds(this.current.story.pendingArrivals);
  }

  get story(): Readonly<CareerStoryState> {
    return this.current.story;
  }

  recordCaseEntry(levelId: string): void {
    if (!isStoryCaseId(levelId)) return;
    if (this.current.story.enteredCases.includes(levelId)) return;
    this.commit({
      ...this.current,
      story: {
        ...this.current.story,
        enteredCases: appendStoryId(this.current.story.enteredCases, levelId),
      },
    });
  }

  markFilmHandled(filmId: string): void {
    if (!STORY_FILM_IDS.includes(filmId)) return;
    if (this.current.story.handledFilms.includes(filmId)) return;
    this.commit({
      ...this.current,
      story: {
        ...this.current.story,
        handledFilms: appendStoryId(this.current.story.handledFilms, filmId),
      },
    });
  }

  recordDiscovery(discoveryId: string): boolean {
    if (!STORY_DISCOVERY_IDS.includes(discoveryId)) return false;
    if (this.current.story.discoveries.includes(discoveryId)) return false;
    this.commit({
      ...this.current,
      story: {
        ...this.current.story,
        discoveries: appendStoryId(this.current.story.discoveries, discoveryId),
      },
    });
    return true;
  }

  markDocumentRead(docId: string): void {
    if (!STORY_DOCUMENT_IDS.includes(docId)) return;
    if (this.current.story.readDocuments.includes(docId)) return;
    this.commit({
      ...this.current,
      story: {
        ...this.current.story,
        readDocuments: appendStoryId(this.current.story.readDocuments, docId),
      },
    });
  }

  /** Atomically read and clear pending first-clear homecoming arrivals (sorted in campaign order). */
  consumePendingArrivals(): string[] {
    const arrivals = sortStoryCaseIds(this.current.story.pendingArrivals);
    if (!arrivals.length && !this.current.story.pendingArrivals.length) return [];
    this.commit({
      ...this.current,
      story: {
        ...this.current.story,
        pendingArrivals: [],
      },
    });
    return arrivals;
  }

  isPowerNew(power: PowerKind): boolean {
    if (power === 'gust') return false;
    return this.isPowerUnlocked(power) && this.current.unseenPowers.includes(power);
  }

  markPowerUsed(power: SpotPowerKind): void {
    if (!this.current.unseenPowers.includes(power)) return;
    this.commit({
      ...this.current,
      unseenPowers: this.current.unseenPowers.filter((id) => id !== power),
    });
  }

  syncSprintRecords(sprintRecords: SprintRecordsSnapshot): void {
    this.sprintRecords = { ...sprintRecords };
  }

  subscribe(listener: CareerListener): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => this.listeners.delete(listener);
  }

  reconcile(casualRecords: RecordsByLevel, sprintRecords: SprintRecordsByLevel): CitationId[] {
    this.sprintRecords = { ...sprintRecords };
    const result = reconcileCareerFromRecords(
      this.current,
      casualRecords,
      sprintRecords,
      LEVELS.map((level) => level.id),
    );
    this.commitIfChanged(result.state);
    return result.newlyUnlocked;
  }

  recordSimEvents(events: readonly SimEvent[], levelId?: string): CitationId[] {
    let state = this.current;
    const newlyUnlocked: CitationId[] = [];
    for (const event of events) {
      const result = applyMidRunEvent(state, event, levelId);
      state = result.state;
      newlyUnlocked.push(...result.newlyUnlocked);
    }
    this.commitIfChanged(state);
    return newlyUnlocked;
  }

  recordWin(snapshot: ClimbWinSnapshot): {
    newlyUnlocked: CitationId[];
    payout: ClimbStarPayout;
    promotions: PromotionEvent[];
    isFirstCampaignClear: boolean;
  } {
    this.sprintRecords = { ...snapshot.sprintRecords };
    const result = applyClimbWin(this.current, snapshot);
    this.commitIfChanged(result.state);
    return {
      newlyUnlocked: result.newlyUnlocked,
      payout: result.payout,
      promotions: result.promotions,
      isFirstCampaignClear: result.isFirstCampaignClear,
    };
  }

  progress(id: CitationId): CitationProgress {
    return citationProgress(this.current, id, this.sprintRecords);
  }

  equipSkin(skinId: GarySkinId): boolean {
    if (!isSkinUnlocked(this.current, skinId)) return false;
    if (this.current.equippedSkin !== skinId) {
      this.commit({ ...this.current, equippedSkin: skinId });
    }
    return true;
  }

  equipPowerFx(fxId: PowerFxId): boolean {
    if (!isPowerFxUnlocked(this.current, fxId)) return false;
    if (this.current.equippedPowerFx !== fxId) {
      this.commit({ ...this.current, equippedPowerFx: fxId });
    }
    return true;
  }

  equipEarthSkin(skinId: EarthSkinId): boolean {
    if (!isEarthSkinUnlocked(this.current, skinId)) return false;
    if (this.current.equippedEarthSkin !== skinId) {
      this.commit({ ...this.current, equippedEarthSkin: skinId });
    }
    return true;
  }

  equipBoulderSkin(skinId: BoulderSkinId): boolean {
    if (!isBoulderSkinUnlocked(this.current, skinId)) return false;
    if (this.current.equippedBoulderSkin !== skinId) {
      this.commit({ ...this.current, equippedBoulderSkin: skinId });
    }
    return true;
  }

  equipNimbusSkin(skinId: NimbusSkinId): boolean {
    if (!isNimbusSkinUnlocked(this.current, skinId)) return false;
    if (this.current.equippedNimbusSkin !== skinId) {
      this.commit({ ...this.current, equippedNimbusSkin: skinId });
    }
    return true;
  }

  equipTetherSkin(skinId: TetherSkinId): boolean {
    if (!isTetherSkinUnlocked(this.current, skinId)) return false;
    if (this.current.equippedTetherSkin !== skinId) {
      this.commit({ ...this.current, equippedTetherSkin: skinId });
    }
    return true;
  }

  equipChronoSkin(skinId: ChronoSkinId): boolean {
    if (!this.isPowerUnlocked('chrono') || !isChronoSkinUnlocked(this.current, skinId)) return false;
    if (this.current.equippedChronoSkin !== skinId) {
      this.commit({ ...this.current, equippedChronoSkin: skinId });
    }
    return true;
  }

  equipShrine(shrineId: ShrineMonumentId): boolean {
    if (!isShrineUnlocked(this.current, shrineId)) return false;
    if (this.current.equippedShrine !== shrineId) {
      this.commit({ ...this.current, equippedShrine: shrineId });
    }
    return true;
  }

  buySkin(skinId: GarySkinId): boolean {
    const result = buySkin(this.current, skinId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  buyPowerFx(fxId: PowerFxId): boolean {
    const result = buyPowerFx(this.current, fxId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  buyEarthSkin(skinId: EarthSkinId): boolean {
    const result = buyEarthSkin(this.current, skinId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  buyBoulderSkin(skinId: BoulderSkinId): boolean {
    const result = buyBoulderSkin(this.current, skinId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  buyNimbusSkin(skinId: NimbusSkinId): boolean {
    const result = buyNimbusSkin(this.current, skinId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  buyTetherSkin(skinId: TetherSkinId): boolean {
    const result = buyTetherSkin(this.current, skinId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  isTetherSkinOwned(skinId: TetherSkinId): boolean {
    return isTetherSkinUnlocked(this.current, skinId);
  }

  buyChronoSkin(skinId: ChronoSkinId): boolean {
    if (!this.isPowerUnlocked('chrono')) return false;
    const result = buyChronoSkin(this.current, skinId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  isChronoSkinOwned(skinId: ChronoSkinId): boolean {
    return isChronoSkinUnlocked(this.current, skinId);
  }

  buyShrine(shrineId: ShrineMonumentId): boolean {
    const result = buyShrine(this.current, shrineId);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  grantStars(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const delta = Math.floor(amount);
    if (delta <= 0) return;
    this.commit({
      ...this.current,
      goldStars: this.current.goldStars + delta,
      lifetimeStarsEarned: this.current.lifetimeStarsEarned + delta,
    });
  }

  setShuffleUnlocked(enabled: boolean): boolean {
    const next = enabled && unlockedSkinIds(this.current).length >= 2;
    if (this.current.shuffleUnlocked !== next) {
      this.commit({ ...this.current, shuffleUnlocked: next });
    }
    return next;
  }

  markSkinsSeen() {
    if (!this.current.unseenSkins.length) return;
    this.commit({ ...this.current, unseenSkins: [] });
  }

  markLockerSeen(section: 'all' | 'career' | 'locker' = 'all') {
    if (section === 'career') {
      if (this.current.unseenCitations.length) this.commit({ ...this.current, unseenCitations: [] });
      return;
    }
    if (section === 'locker') {
      if (!this.current.unseenSkins.length && !this.current.unseenChronoSkins.length && !this.current.unseenShrines.length) return;
      this.commit({ ...this.current, unseenSkins: [], unseenChronoSkins: [], unseenShrines: [] });
      return;
    }
    if (
      !this.current.unseenSkins.length &&
      !this.current.unseenChronoSkins.length &&
      !this.current.unseenShrines.length &&
      !this.current.unseenCitations.length
    ) {
      return;
    }
    this.commit({
      ...this.current,
      unseenSkins: [],
      unseenChronoSkins: [],
      unseenShrines: [],
      unseenCitations: [],
    });
  }

  unlockAll() {
    const unlockedCitations = CITATIONS.map((citation) => citation.id);
    const ownedSkins = GARY_SKINS.map((skin) => skin.id);
    const ownedPowerFx = DIVINE_FX_THEMES.map((fx) => fx.id);
    const ownedEarthSkins = EARTH_SKINS.map((skin) => skin.id);
    const ownedBoulderSkins = BOULDER_SKINS.map((skin) => skin.id);
    const ownedNimbusSkins = NIMBUS_SKINS.map((skin) => skin.id);
    const ownedTetherSkins = TETHER_SKINS.map((skin) => skin.id);
    const ownedChronoSkins = CHRONO_SKINS.map((skin) => skin.id);
    const ownedShrines = SHRINE_MONUMENTS.map((shrine) => shrine.id);
    const unseenSkins = GARY_SKINS.filter((skin) => skin.id !== 'classic').map((skin) => skin.id);
    const allRankNumbers = HR_RANKS.filter((rank) => rank.rank > 0).map((rank) => rank.rank);
    this.commit({
      ...this.current,
      unlockedCitations,
      ownedSkins,
      ownedPowerFx,
      ownedEarthSkins,
      ownedBoulderSkins,
      ownedNimbusSkins,
      ownedTetherSkins,
      ownedChronoSkins,
      ownedShrines,
      unseenSkins,
      campaignClears: [...CAMPAIGN_ORDER],
      claimedRanks: allRankNumbers,
      progressionUnlockedAll: true,
      progressionMigrated: true,
      mirageRankMigrated: true,
      audacityRankMigrated: true,
      chronoTrophyMigrated: true,
      storyMigrated: true,
      goldStars: Math.max(this.current.goldStars, 999),
      lifetimeStarsEarned: Math.max(this.current.lifetimeStarsEarned, 999),
    });
  }

  recordIncident(id: Incident) {
    const state = this.current;
    if (state.incidents.includes(id)) return false;
    const incidents = [...state.incidents, id];
    const reward = incidents.length === INCIDENT_IDS.length && !state.ownedSkins.includes('marmot');
    this.commit({
      ...state, incidents,
      ownedSkins: reward ? [...state.ownedSkins, 'marmot'] : state.ownedSkins,
      unseenSkins: reward ? [...state.unseenSkins, 'marmot'] : state.unseenSkins,
    });
    return reward;
  }

  reset() {
    clearSummitPhotos();
    this.commit(emptyCareerState());
  }

  private load(): CareerState {
    try {
      const raw = localStorage.getItem(CAREER_STORAGE_KEY);
      const parsed = parseCareerState(raw);
      // Persist upgraded saves immediately so the one-time migration flag and new defaults stick.
      if (
        raw !== null &&
        (!raw.includes('"v2Migrated":true') ||
          !raw.includes('"progressionMigrated":true') ||
          !raw.includes('"mirageRankMigrated":true') ||
          !raw.includes('"audacityRankMigrated":true') ||
          !raw.includes('"chronoTrophyMigrated":true') ||
          !raw.includes('"storyMigrated":true') ||
          !raw.includes('"legacyOrientationAccess"') ||
          !raw.includes('"unseenChronoSkins"') ||
          !raw.includes('"equippedEarthSkin"') ||
          !raw.includes('"equippedBoulderSkin"') ||
          !raw.includes('"equippedNimbusSkin"') ||
          !raw.includes('"equippedTetherSkin"') ||
          !raw.includes('"equippedChronoSkin"'))
      ) {
        try {
          localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore storage write errors when storage is unavailable.
        }
      }
      return parsed;
    } catch {
      return emptyCareerState();
    }
  }

  private commitIfChanged(next: CareerState) {
    if (JSON.stringify(next) === JSON.stringify(this.current)) return;
    this.commit(next);
  }

  private commit(next: CareerState) {
    this.current = next;
    try {
      localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Keep unlocks active for this session when storage is unavailable.
    }
    for (const listener of this.listeners) listener(next);
  }
}
