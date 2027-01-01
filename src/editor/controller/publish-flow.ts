import { getCommunityService } from '../../community/api';
import { setLocalHandle } from '../../community/host-bridge';
import {
  COMMUNITY_CODEC_VERSION,
  COMMUNITY_PHYSICS_VERSION,
  type CommunityCourseDetail,
} from '../../community/types';
import { encodeCustomLevel } from '../../sim/custom-codec';
import {
  cloneCustomLevel,
  normalizeCustomLevel,
  type CustomLevelDoc,
  type CustomRemixSource,
  type ValidationIssue,
} from '../../sim/custom-level';
import type { Sim, SimEvent } from '../../sim/sim';
import type { EditorHistory } from '../editor-history';
import type {
  BlueprintStore,
  SavedBlueprint,
  StorageError,
  StorageResult,
} from '../storage';
import type { EditorMode } from '../types';

export type PublishCue = 'paper' | 'start' | 'stamp' | 'chime';

export interface PublishFlowContext {
  readonly destroyed: boolean;
  readonly mode: EditorMode;
  readonly doc: CustomLevelDoc;
  docRevision?(): number;
  setDoc(doc: CustomLevelDoc): void;
  readonly issues: readonly ValidationIssue[];
  readonly store: BlueprintStore;
  setBlueprints(list: SavedBlueprint[]): void;
  setStorageAvailable(available: boolean): void;
  readonly history: EditorHistory;
  autosaveCurrent(): StorageResult<CustomLevelDoc>;
  persistCurrentBlueprint(): StorageResult<SavedBlueprint>;
  openStorageError(error: StorageError, retry?: () => StorageResult<unknown>): void;
  stopPlaytest(): void;
  syncAll(): void;
  showToast(message: string): void;
  cue(cue: PublishCue): void;
  openShareModal(doc: CustomLevelDoc): void;
}

export class PublishFlow {
  private verifyTainted = false;
  private clearCheckResultValue: { passed: boolean; clearTimeMs?: number } | null = null;
  private publishing = false;

  constructor(private readonly ctx: PublishFlowContext) {}

  get clearCheckResult(): { passed: boolean; clearTimeMs?: number } | null {
    return this.clearCheckResultValue;
  }

  get isVerifyTainted(): boolean {
    return this.verifyTainted;
  }

  resetVerifyTainted(): void {
    this.verifyTainted = false;
  }

  clearResult(): void {
    this.clearCheckResultValue = null;
  }

  /** Called by main.ts whenever debug tools taint a running playtest/verify session. */
  markVerifyTainted(): void {
    if (this.ctx.mode === 'verify' && !this.verifyTainted) {
      this.verifyTainted = true;
      this.ctx.showToast('Debug used — HR Clear Check invalidated. Restart to certify.');
    }
  }

  invalidateCertification(): void {
    const doc = this.ctx.doc;
    if (doc.verified || doc.clearTimeMs !== undefined) {
      doc.verified = false;
      delete doc.clearTimeMs;
      this.clearCheckResultValue = null;
    }
  }

  /** Receive live SimEvents during playtest/verify to handle HR Clear Check certification. */
  onSimEvents(events: readonly SimEvent[], sim: Sim): void {
    if (this.ctx.destroyed || this.ctx.mode === 'edit') return;
    const winEvent = events.find((e): e is Extract<SimEvent, { type: 'win' }> => e.type === 'win');
    if (!winEvent) return;

    if (this.ctx.mode === 'verify') {
      const tainted =
        this.verifyTainted ||
        sim.debug.invincible ||
        sim.debug.infiniteFaith ||
        sim.debug.ignoreLures;
      if (tainted) {
        this.clearCheckResultValue = { passed: false };
        this.ctx.stopPlaytest();
        this.ctx.showToast('Clear Check tainted by debug flags — retry cleanly to certify!');
        return;
      }
      const clearTimeMs = Math.max(100, Math.round(sim.wonAt ?? sim.runTimeMs ?? winEvent.seconds * 1000));
      this.ctx.setDoc({
        ...this.ctx.doc,
        verified: true,
        clearTimeMs,
      });
      const saveRes = this.ctx.store.save(this.ctx.doc);
      this.ctx.setStorageAvailable(
        saveRes.ok ? this.ctx.store.isStorageAvailable() : saveRes.error.storageAvailable,
      );
      if (saveRes.ok) {
        this.ctx.setBlueprints(this.ctx.store.list());
        this.ctx.history.markSaved(this.ctx.doc);
      }
      this.ctx.autosaveCurrent();
      this.clearCheckResultValue = { passed: true, clearTimeMs };
      this.ctx.cue('stamp');
      this.ctx.stopPlaytest();
      const certifiedLine = `HR CERTIFIED! Cleared in ${(clearTimeMs / 1000).toFixed(1)}s`;
      if (saveRes.ok) {
        this.ctx.showToast(certifiedLine);
        this.ctx.openShareModal(this.ctx.doc);
      } else {
        this.ctx.showToast(`${certifiedLine} — saving failed, export a copy.`);
        this.ctx.openStorageError(saveRes.error, () => this.ctx.persistCurrentBlueprint());
      }
    } else {
      this.ctx.showToast('Summit reached! Press Ctrl+Enter to return to Field Architect.');
    }
  }

  async publishCurrentCourse(opts: {
    title: string;
    author: string;
    description: string;
    allowRemix: boolean;
  }): Promise<CommunityCourseDetail> {
    if (this.publishing) {
      throw new Error('A publish request is already in progress.');
    }
    this.publishing = true;
    try {
      const creatorClearMs = this.ctx.doc.clearTimeMs;
      if (!this.ctx.doc.verified || typeof creatorClearMs !== 'number' || creatorClearMs <= 0) {
        throw new Error('Pass HR Clear Check before publishing to the Community Board.');
      }
      const errors = this.ctx.issues.filter((i) => i.severity === 'error');
      if (errors.length > 0) {
        throw new Error(`Fix ${errors.length} validation error${errors.length === 1 ? '' : 's'} first.`);
      }
      const handle = setLocalHandle(opts.author);
      const previousVisibleAuthor = this.ctx.doc.author?.trim();
      const nextDoc = cloneCustomLevel(this.ctx.doc);
      nextDoc.name = opts.title.trim() || nextDoc.name;
      nextDoc.author = handle;
      if (!nextDoc.remixOf && previousVisibleAuthor && previousVisibleAuthor !== handle) {
        const remix: CustomRemixSource = { author: previousVisibleAuthor };
        const originalTitle = this.ctx.doc.name?.trim();
        if (originalTitle) remix.title = originalTitle;
        nextDoc.remixOf = remix;
      }
      const normalizedDoc = normalizeCustomLevel(nextDoc);
      const saveRes = this.ctx.store.save(normalizedDoc);
      this.ctx.setStorageAvailable(
        saveRes.ok ? this.ctx.store.isStorageAvailable() : saveRes.error.storageAvailable,
      );
      if (!saveRes.ok) throw new Error(saveRes.error.message);
      this.ctx.setDoc(normalizedDoc);
      this.ctx.setBlueprints(this.ctx.store.list());
      this.ctx.history.markSaved(this.ctx.doc);
      this.ctx.autosaveCurrent();
      const publishedDoc = this.ctx.doc;
      const publishedDocId = publishedDoc.id;
      const publishedRevision = this.ctx.docRevision?.();
      const code = encodeCustomLevel(publishedDoc);
      const published = await getCommunityService().publishCourse({
        existingId: saveRes.value.publishedCourseId,
        title: publishedDoc.name,
        author: handle,
        description: opts.description,
        code,
        theme: publishedDoc.theme,
        loadout: [...publishedDoc.loadout],
        lockedLoadout: Boolean(publishedDoc.lockedLoadout),
        lengthPx: Math.round(publishedDoc.summitX),
        itemCount: publishedDoc.items.length,
        allowRemix: opts.allowRemix,
        creatorClearMs,
        physicsVersion: COMMUNITY_PHYSICS_VERSION,
        codecVersion: COMMUNITY_CODEC_VERSION,
      });
      const docChangedDuringPublish =
        this.ctx.destroyed ||
        this.ctx.doc.id !== publishedDocId ||
        this.ctx.doc !== publishedDoc ||
        (publishedRevision !== undefined && this.ctx.docRevision?.() !== publishedRevision);
      if (docChangedDuringPublish) return published;
      const markRes = this.ctx.store.markPublished(publishedDocId, published.id, published.shortCode);
      if (!markRes.ok) {
        this.ctx.setStorageAvailable(markRes.error.storageAvailable);
        this.ctx.showToast(`Published as #${published.shortCode}, but local publish link could not be saved.`);
      }
      this.ctx.setBlueprints(this.ctx.store.list());
      this.ctx.history.markSaved(this.ctx.doc);
      this.ctx.cue('stamp');
      this.ctx.syncAll();
      if (markRes.ok) this.ctx.showToast(`Published as #${published.shortCode}!`);
      return published;
    } finally {
      this.publishing = false;
    }
  }
}
