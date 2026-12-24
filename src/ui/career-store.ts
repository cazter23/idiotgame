import {
  CITATIONS,
  DIVINE_FX_THEMES,
  GARY_SKINS,
  SHRINE_MONUMENTS,
  applyClimbWin,
  applyMidRunEvent,
  buyPowerFx,
  buyShrine,
  buySkin,
  citationProgress,
  emptyCareerState,
  isPowerFxUnlocked,
  isShrineUnlocked,
  isSkinUnlocked,
  parseCareerState,
  reconcileCareerFromRecords,
  unlockedSkinIds,
  type CareerState,
  type CitationId,
  type CitationProgress,
  type ClimbStarPayout,
  type ClimbWinSnapshot,
  type GarySkinId,
  type PowerFxId,
  type ShrineMonumentId,
  type SprintRecordsSnapshot,
} from '../sim/citations';
import { LEVELS } from '../sim/level';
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

  get goldStars(): number {
    return this.current.goldStars;
  }

  get equippedSkin(): GarySkinId {
    return this.current.equippedSkin;
  }

  get equippedPowerFx(): PowerFxId {
    return this.current.equippedPowerFx;
  }

  get equippedShrine(): ShrineMonumentId {
    return this.current.equippedShrine;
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

  recordSimEvents(events: readonly SimEvent[]): CitationId[] {
    let state = this.current;
    const newlyUnlocked: CitationId[] = [];
    for (const event of events) {
      const result = applyMidRunEvent(state, event);
      state = result.state;
      newlyUnlocked.push(...result.newlyUnlocked);
    }
    this.commitIfChanged(state);
    return newlyUnlocked;
  }

  recordWin(snapshot: ClimbWinSnapshot): { newlyUnlocked: CitationId[]; payout: ClimbStarPayout } {
    this.sprintRecords = { ...snapshot.sprintRecords };
    const result = applyClimbWin(this.current, snapshot);
    this.commitIfChanged(result.state);
    return { newlyUnlocked: result.newlyUnlocked, payout: result.payout };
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

  markLockerSeen() {
    if (!this.current.unseenSkins.length && !this.current.unseenShrines.length && !this.current.unseenCitations.length) {
      return;
    }
    this.commit({
      ...this.current,
      unseenSkins: [],
      unseenShrines: [],
      unseenCitations: [],
    });
  }

  unlockAll() {
    const unlockedCitations = CITATIONS.map((citation) => citation.id);
    const ownedSkins = GARY_SKINS.map((skin) => skin.id);
    const ownedPowerFx = DIVINE_FX_THEMES.map((fx) => fx.id);
    const ownedShrines = SHRINE_MONUMENTS.map((shrine) => shrine.id);
    const unseenSkins = GARY_SKINS.filter((skin) => skin.id !== 'classic').map((skin) => skin.id);
    this.commit({
      ...this.current,
      unlockedCitations,
      ownedSkins,
      ownedPowerFx,
      ownedShrines,
      unseenSkins,
      goldStars: Math.max(this.current.goldStars, 999),
      lifetimeStarsEarned: Math.max(this.current.lifetimeStarsEarned, 999),
    });
  }

  reset() {
    this.commit(emptyCareerState());
  }

  private load(): CareerState {
    try {
      const raw = localStorage.getItem(CAREER_STORAGE_KEY);
      const parsed = parseCareerState(raw);
      // Persist upgraded v1 → v2 saves immediately so the one-time migration flag sticks.
      if (raw !== null && !raw.includes('"v2Migrated":true')) {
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
