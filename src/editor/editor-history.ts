import {
  cloneCustomLevel,
  normalizeCustomLevel,
  type CustomLevelDoc,
} from '../sim/custom-level';

export const MAX_HISTORY = 40;

export function serializeDoc(doc: CustomLevelDoc): string {
  return JSON.stringify(normalizeCustomLevel(doc));
}

export function gameplaySignature(doc: CustomLevelDoc): string {
  return JSON.stringify({
    surface: doc.surface,
    summitX: doc.summitX,
    items: doc.items.map(({ locked: _locked, ...rest }) => rest),
    loadout: doc.loadout,
    lockedLoadout: Boolean(doc.lockedLoadout),
    rules: doc.rules,
    seed: doc.seed ?? 1337,
  });
}

export function visualSignature(doc: CustomLevelDoc): string {
  return JSON.stringify({
    theme: doc.theme,
    look: doc.look,
    biomes: doc.biomes,
    midground: doc.midground,
    rules: doc.rules,
    loadout: doc.loadout,
    lockedLoadout: Boolean(doc.lockedLoadout),
    surface: doc.surface,
    summitX: doc.summitX,
    items: doc.items.map(({ locked: _locked, ...rest }) => rest),
    seed: doc.seed ?? 1337,
  });
}

export interface DragBaseline {
  readonly gameplaySig: string;
  readonly visualSig: string;
  readonly snapshot: CustomLevelDoc;
}

export interface CommitBaseline {
  readonly snapshot: CustomLevelDoc;
  readonly gameplaySig: string;
  readonly visualSig: string;
  readonly fullJson: string;
  readonly signKey: string;
}

export class EditorHistory {
  private undoStack: CustomLevelDoc[] = [];
  private redoStack: CustomLevelDoc[] = [];
  private dragSnapshot: CustomLevelDoc | null = null;
  private dragGameplaySig: string | null = null;
  private dragVisualSig: string | null = null;
  private lastSavedJson = '';

  constructor(private readonly maxHistory = MAX_HISTORY) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get undoDepth(): number {
    return this.undoStack.length;
  }

  get redoDepth(): number {
    return this.redoStack.length;
  }

  markSaved(doc: CustomLevelDoc): void {
    this.lastSavedJson = serializeDoc(doc);
  }

  clearSaved(): void {
    this.lastSavedJson = '';
  }

  isDirty(doc: CustomLevelDoc): boolean {
    return !this.lastSavedJson || serializeDoc(doc) !== this.lastSavedJson;
  }

  clearDrag(): void {
    this.dragSnapshot = null;
    this.dragGameplaySig = null;
    this.dragVisualSig = null;
  }

  reset(doc: CustomLevelDoc): void {
    this.clearDrag();
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.markSaved(doc);
  }

  ensureDragSnapshot(doc: CustomLevelDoc): DragBaseline {
    if (!this.dragSnapshot) {
      this.dragSnapshot = cloneCustomLevel(doc);
      this.dragGameplaySig = gameplaySignature(this.dragSnapshot);
      this.dragVisualSig = visualSignature(this.dragSnapshot);
    }
    return {
      gameplaySig: this.dragGameplaySig!,
      visualSig: this.dragVisualSig!,
      snapshot: this.dragSnapshot,
    };
  }

  consumeCommitBaseline(doc: CustomLevelDoc): CommitBaseline {
    const snapshot = this.dragSnapshot ?? cloneCustomLevel(doc);
    const gameplaySig = this.dragGameplaySig ?? gameplaySignature(snapshot);
    const visualSig = this.dragVisualSig ?? visualSignature(snapshot);
    const fullJson = JSON.stringify(snapshot);
    const signKey = `${snapshot.name}\0${snapshot.author ?? ''}`;
    this.clearDrag();
    return { snapshot, gameplaySig, visualSig, fullJson, signKey };
  }

  pushUndo(snapshot: CustomLevelDoc): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.splice(0, this.undoStack.length - this.maxHistory);
    }
    this.redoStack.length = 0;
  }

  undo(currentDoc: CustomLevelDoc): CustomLevelDoc | null {
    if (this.undoStack.length === 0) return null;
    this.clearDrag();
    const prev = this.undoStack.pop()!;
    this.redoStack.push(cloneCustomLevel(currentDoc));
    return normalizeCustomLevel(prev);
  }

  redo(currentDoc: CustomLevelDoc): CustomLevelDoc | null {
    if (this.redoStack.length === 0) return null;
    this.clearDrag();
    const next = this.redoStack.pop()!;
    this.undoStack.push(cloneCustomLevel(currentDoc));
    return normalizeCustomLevel(next);
  }

  rebaseForIdentity(id: string): void {
    const rebase = (snapshot: CustomLevelDoc): CustomLevelDoc => {
      const next = cloneCustomLevel(snapshot);
      next.id = id;
      next.verified = false;
      delete next.clearTimeMs;
      return normalizeCustomLevel(next);
    };
    this.undoStack = this.undoStack.map(rebase);
    this.redoStack = this.redoStack.map(rebase);
    if (this.dragSnapshot) this.dragSnapshot = rebase(this.dragSnapshot);
  }
}
