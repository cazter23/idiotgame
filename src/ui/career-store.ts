import {
  CITATIONS,
  GARY_SKINS,
  applyClimbWin,
  applyMidRunEvent,
  citationProgress,
  emptyCareerState,
  isSkinUnlocked,
  parseCareerState,
  reconcileCareerFromRecords,
  unlockedSkinIds,
  type CareerState,
  type CitationId,
  type CitationProgress,
  type ClimbWinSnapshot,
  type GarySkinId,
  type SprintRecordsSnapshot,
} from '../sim/citations';
import { LEVELS } from '../sim/level';
import type { SimEvent } from '../sim/sim';
import type { RecordsByLevel, SprintRecordsByLevel } from './run-records';

export const CAREER_STORAGE_KEY = 'keep-gary-alive:career-v1';

type CareerListener = (state: Readonly<CareerState>) => void;

/** Reactive localStorage-backed unlocks and equipped outfit, separate from time records. */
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

  get equippedSkin(): GarySkinId {
    return this.current.equippedSkin;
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

  recordWin(snapshot: ClimbWinSnapshot): CitationId[] {
    this.sprintRecords = { ...snapshot.sprintRecords };
    const result = applyClimbWin(this.current, snapshot);
    this.commitIfChanged(result.state);
    return result.newlyUnlocked;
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

  unlockAll() {
    const unlockedCitations = CITATIONS.map((citation) => citation.id);
    const unseenSkins = GARY_SKINS.filter((skin) => skin.id !== 'classic').map((skin) => skin.id);
    this.commit({ ...this.current, unlockedCitations, unseenSkins });
  }

  reset() {
    this.commit(emptyCareerState());
  }

  private load(): CareerState {
    try {
      return parseCareerState(localStorage.getItem(CAREER_STORAGE_KEY));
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
