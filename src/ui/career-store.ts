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
  citationProgress,
  emptyCareerState,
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
import {
  canEquipCosmetic,
  buyCosmetic as buyCosmeticState,
  equipCosmetic as equipCosmeticState,
  getEquippedCosmetic,
  isCosmeticUnlocked,
  type CosmeticIdBySlot,
  type CosmeticSlot,
} from '../sim/cosmetic-slots';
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

  getEquipped<S extends CosmeticSlot>(slot: S): CosmeticIdBySlot[S] {
    return getEquippedCosmetic(this.current, slot);
  }

  get equippedSkin(): GarySkinId {
    return this.getEquipped('gary');
  }

  get equippedPowerFx(): PowerFxId {
    return this.getEquipped('gust');
  }

  get equippedEarthSkin(): EarthSkinId {
    return this.getEquipped('earth');
  }

  get equippedBoulderSkin(): BoulderSkinId {
    return this.getEquipped('boulder');
  }

  get equippedNimbusSkin(): NimbusSkinId {
    return this.getEquipped('nimbus');
  }

  get equippedTetherSkin(): TetherSkinId {
    return this.getEquipped('tether');
  }

  get equippedChronoSkin(): ChronoSkinId {
    return this.getEquipped('chrono');
  }

  get equippedShrine(): ShrineMonumentId {
    return this.getEquipped('shrines');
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

  equipCosmetic<S extends CosmeticSlot>(slot: S, id: CosmeticIdBySlot[S]): boolean {
    if (!canEquipCosmetic(this.current, slot, id)) return false;
    const next = equipCosmeticState(this.current, slot, id);
    if (next !== this.current) this.commit(next);
    return true;
  }

  buyCosmetic<S extends CosmeticSlot>(slot: S, id: CosmeticIdBySlot[S]): boolean {
    const result = buyCosmeticState(this.current, slot, id);
    if (!result.purchased) return false;
    this.commit(result.state);
    return true;
  }

  equipSkin(skinId: GarySkinId): boolean {
    return this.equipCosmetic('gary', skinId);
  }

  equipPowerFx(fxId: PowerFxId): boolean {
    return this.equipCosmetic('gust', fxId);
  }

  equipEarthSkin(skinId: EarthSkinId): boolean {
    return this.equipCosmetic('earth', skinId);
  }

  equipBoulderSkin(skinId: BoulderSkinId): boolean {
    return this.equipCosmetic('boulder', skinId);
  }

  equipNimbusSkin(skinId: NimbusSkinId): boolean {
    return this.equipCosmetic('nimbus', skinId);
  }

  equipTetherSkin(skinId: TetherSkinId): boolean {
    return this.equipCosmetic('tether', skinId);
  }

  equipChronoSkin(skinId: ChronoSkinId): boolean {
    return this.equipCosmetic('chrono', skinId);
  }

  equipShrine(shrineId: ShrineMonumentId): boolean {
    return this.equipCosmetic('shrines', shrineId);
  }

  buySkin(skinId: GarySkinId): boolean {
    return this.buyCosmetic('gary', skinId);
  }

  buyPowerFx(fxId: PowerFxId): boolean {
    return this.buyCosmetic('gust', fxId);
  }

  buyEarthSkin(skinId: EarthSkinId): boolean {
    return this.buyCosmetic('earth', skinId);
  }

  buyBoulderSkin(skinId: BoulderSkinId): boolean {
    return this.buyCosmetic('boulder', skinId);
  }

  buyNimbusSkin(skinId: NimbusSkinId): boolean {
    return this.buyCosmetic('nimbus', skinId);
  }

  buyTetherSkin(skinId: TetherSkinId): boolean {
    return this.buyCosmetic('tether', skinId);
  }

  isTetherSkinOwned(skinId: TetherSkinId): boolean {
    return isCosmeticUnlocked(this.current, 'tether', skinId);
  }

  buyChronoSkin(skinId: ChronoSkinId): boolean {
    return this.buyCosmetic('chrono', skinId);
  }

  isChronoSkinOwned(skinId: ChronoSkinId): boolean {
    return isCosmeticUnlocked(this.current, 'chrono', skinId);
  }

  buyShrine(shrineId: ShrineMonumentId): boolean {
    return this.buyCosmetic('shrines', shrineId);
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
