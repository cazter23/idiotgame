import { getCommunityService } from '../../community/api';
import { decodeCustomLevel } from '../../sim/custom-codec';
import {
  cloneCustomLevel,
  createBlankCustomLevel,
  normalizeCustomLevel,
  validateCustomLevel,
  type CustomLevelDoc,
  type CustomRemixSource,
  type ValidationIssue,
} from '../../sim/custom-level';
import { CUSTOM_TEMPLATES } from '../../sim/custom-templates';
import type { Sim } from '../../sim/sim';
import type { EditorHistory } from '../editor-history';
import type { OrientationSignal } from '../orientation';
import {
  BlueprintStore,
  makeUniqueCustomId,
  type AutosaveSnapshot,
  type SavedBlueprint,
  type StorageError,
  type StorageErrorCode,
  type StorageResult,
} from '../storage';
import type { DocumentLoadRequest, DocumentLoadSource, EditorMode } from '../types';

const TEMPLATE_IDS = new Set<string>(CUSTOM_TEMPLATES.map((t) => t.build().id));

export type StorageCue = 'paper' | 'start' | 'stamp' | 'chime';

export interface StorageFlowContext {
  readonly destroyed: boolean;
  readonly mode: EditorMode;
  readonly doc: CustomLevelDoc;
  setDoc(doc: CustomLevelDoc): void;
  setIssues(issues: ValidationIssue[]): void;
  readonly history: EditorHistory;
  bumpDocRevision(): void;
  resetSelection(): void;
  resetPlacementState(): void;
  clearCheckResult(): void;
  resetVerifyTainted(): void;
  setMode(mode: EditorMode): void;
  setHomeActive(active: boolean): void;
  setGizmosVisible(visible: boolean): void;
  setHostEditingClass(editing: boolean): void;
  openUnsavedDialog(opts: {
    docName: string;
    actionLabel: string;
    onSave: () => StorageResult<SavedBlueprint>;
    onDiscard: () => void;
    onCancel: () => void;
  }): void;
  openStorageError(error: StorageError, retry?: () => StorageResult<unknown>): void;
  closeModal(): void;
  openBlueprintsModal(): void;
  showToast(message: string): void;
  cue(cue: StorageCue): void;
  setCameraToDefault(): void;
  applyEditorCamera(): void;
  clearPendingRebuild(): void;
  rebuildPreviewNow(): void;
  buildPreviewSim(): Sim | null;
  stopPlaytestPreview(preview: Sim): void;
  syncAll(): void;
  notifyOrientation(signal: OrientationSignal): void;
  isDirty(): boolean;
}

function describeLoadAction(
  source: DocumentLoadSource,
  nextDoc: CustomLevelDoc,
  request: DocumentLoadRequest,
): string {
  const name = nextDoc.name?.trim() || 'Untitled Mountain';
  const target = request.targetLabel?.trim() || `"${name}"`;
  switch (source) {
    case 'template':
      return `starting template ${target}`;
    case 'recovery':
      return `restoring earlier draft ${target}`;
    case 'import':
      return `importing ${target}`;
    case 'remix':
      return `importing remix ${target}`;
    default:
      return `loading ${target}`;
  }
}

export class StorageFlow {
  readonly store = new BlueprintStore();
  blueprints: SavedBlueprint[] = [];
  autosaveSnapshots: AutosaveSnapshot[] = [];
  storageAvailable = false;
  private lastAutosaveErrorCode: StorageErrorCode | null = null;
  private lastAutosaveWarning: string | null = null;
  canResume = false;
  resumeUpdatedAt: number | undefined;

  constructor(private readonly ctx: StorageFlowContext) {
    this.blueprints = this.store.list();
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    this.storageAvailable = this.store.isStorageAvailable();
  }

  resolveLoadSource(doc: CustomLevelDoc): DocumentLoadSource {
    if (TEMPLATE_IDS.has(doc.id)) return 'template';
    return 'import';
  }

  uniqueLocalId(name: string): string {
    let id = makeUniqueCustomId(name);
    for (let i = 0; i < 8 && this.blueprints.some((bp) => bp.id === id); i++) {
      id = makeUniqueCustomId(name);
    }
    return id;
  }

  prepareDocumentForLoad(
    nextDoc: CustomLevelDoc,
    request: DocumentLoadRequest,
  ): { doc: CustomLevelDoc; source: DocumentLoadSource } {
    const source = request.source ?? this.resolveLoadSource(nextDoc);
    const cloned = cloneCustomLevel(nextDoc);

    if (source === 'blueprint' || source === 'recovery') {
      return { doc: normalizeCustomLevel(cloned), source };
    }

    // Templates, imports and remixes always get an independent local identity so
    // saving them can never overwrite another blueprint or published course.
    if (source === 'import' || source === 'remix') {
      const originAuthor = request.origin?.author?.trim() || cloned.author?.trim() || '';
      const originTitle = request.origin?.title?.trim() || cloned.name?.trim() || '';
      if (!cloned.remixOf) {
        const remix: CustomRemixSource = {};
        if (originTitle) remix.title = originTitle;
        if (originAuthor) remix.author = originAuthor;
        if (request.origin?.shortCode) remix.shortCode = request.origin.shortCode;
        if (request.origin?.courseId) remix.courseId = request.origin.courseId;
        if (Object.keys(remix).length > 0) cloned.remixOf = remix;
      }
      if (!cloned.author && request.origin?.author) cloned.author = request.origin.author;
    }

    cloned.id = this.uniqueLocalId(cloned.name || 'Untitled Mountain');
    // New identities must pass their own Clear Check before publishing.
    cloned.verified = false;
    delete cloned.clearTimeMs;
    return { doc: normalizeCustomLevel(cloned), source };
  }

  resolveInitialDoc(
    initialDoc?: CustomLevelDoc,
    initialRequest?: DocumentLoadRequest,
  ): CustomLevelDoc {
    if (initialDoc) {
      const request: DocumentLoadRequest = initialRequest ?? {
        source: this.resolveLoadSource(initialDoc),
      };
      return this.prepareDocumentForLoad(initialDoc, request).doc;
    }
    const autosaved = this.store.loadAutosave();
    if (autosaved) return normalizeCustomLevel(cloneCustomLevel(autosaved));
    const starter = CUSTOM_TEMPLATES[0]?.build() ?? createBlankCustomLevel();
    const cloned = cloneCustomLevel(starter);
    cloned.id = this.uniqueLocalId(cloned.name);
    cloned.verified = false;
    delete cloned.clearTimeMs;
    return normalizeCustomLevel(cloned);
  }

  resolveWelcomeDoc(): { doc: CustomLevelDoc; canResume: boolean; updatedAt?: number } {
    const autosaved = this.store.loadAutosave();
    if (autosaved) {
      const doc = normalizeCustomLevel(cloneCustomLevel(autosaved));
      const matching = this.blueprints.find((bp) => bp.id === doc.id);
      return {
        doc,
        canResume: true,
        updatedAt: matching?.updatedAt ?? this.autosaveSnapshots[0]?.savedAt,
      };
    }
    if (this.blueprints.length > 0) {
      const latest = [...this.blueprints].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      return {
        doc: normalizeCustomLevel(cloneCustomLevel(latest.doc)),
        canResume: true,
        updatedAt: latest.updatedAt,
      };
    }
    const starter = CUSTOM_TEMPLATES[0]?.build() ?? createBlankCustomLevel();
    const cloned = cloneCustomLevel(starter);
    cloned.id = this.uniqueLocalId(cloned.name);
    cloned.verified = false;
    delete cloned.clearTimeMs;
    return { doc: normalizeCustomLevel(cloned), canResume: false };
  }

  autosaveCurrent(): StorageResult<CustomLevelDoc> {
    const res = this.store.saveAutosave(this.ctx.doc);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    if (!res.ok) {
      if (this.lastAutosaveErrorCode !== res.error.code) {
        this.lastAutosaveErrorCode = res.error.code;
        this.ctx.showToast(`Autosave unavailable — use Save and keep an exported copy.`);
      }
    } else {
      this.lastAutosaveErrorCode = null;
      if (res.warning && this.lastAutosaveWarning !== res.warning) {
        this.lastAutosaveWarning = res.warning;
        this.ctx.showToast('Draft saved, but autosave recovery history could not be updated.');
      } else if (!res.warning) {
        this.lastAutosaveWarning = null;
      }
    }
    return res;
  }

  requestLoadDoc(nextDoc: CustomLevelDoc, request: DocumentLoadRequest): void {
    if (this.ctx.destroyed) return;
    const source = request.source ?? this.resolveLoadSource(nextDoc);
    const action = describeLoadAction(source, nextDoc, { ...request, source });
    const proceed = () => this.applyLoadDoc(nextDoc, { ...request, source });
    if (!this.ctx.isDirty()) {
      proceed();
      return;
    }
    this.ctx.openUnsavedDialog({
      docName: this.ctx.doc.name,
      actionLabel: action,
      onSave: () => {
        const res = this.persistCurrentBlueprint();
        if (res.ok) {
          this.ctx.cue('stamp');
          this.ctx.showToast(`Saved "${res.value.name}"`);
          proceed();
        }
        return res;
      },
      onDiscard: () => {
        proceed();
      },
      onCancel: () => {
        if (request.returnToBlueprints) this.ctx.openBlueprintsModal();
        else this.ctx.closeModal();
      },
    });
  }

  applyLoadDoc(nextDoc: CustomLevelDoc, request: DocumentLoadRequest, silent = false): void {
    if (this.ctx.destroyed) return;
    const wasPlaytesting = this.ctx.mode !== 'edit';
    this.ctx.setHomeActive(false);
    this.ctx.setGizmosVisible(true);
    this.ctx.clearPendingRebuild();
    const prepared = this.prepareDocumentForLoad(nextDoc, request);
    this.ctx.setDoc(prepared.doc);
    this.ctx.history.reset(this.ctx.doc);
    this.ctx.bumpDocRevision();
    this.ctx.resetSelection();
    this.ctx.resetPlacementState();
    this.ctx.clearCheckResult();
    this.ctx.setCameraToDefault();
    this.ctx.setIssues(validateCustomLevel(this.ctx.doc));
    if (wasPlaytesting) {
      this.ctx.setMode('edit');
      this.ctx.resetVerifyTainted();
      this.ctx.setHostEditingClass(true);
      const preview = this.ctx.buildPreviewSim();
      if (preview) {
        this.ctx.stopPlaytestPreview(preview);
      }
      this.ctx.applyEditorCamera();
    } else {
      this.ctx.applyEditorCamera();
      this.ctx.rebuildPreviewNow();
    }
    this.autosaveCurrent();
    this.ctx.closeModal();
    this.ctx.syncAll();
    if (silent) return;
    this.ctx.cue('paper');
    if (prepared.source === 'recovery') {
      this.ctx.showToast(`Restored earlier draft "${this.ctx.doc.name}".`);
    } else if (prepared.source === 'import' || prepared.source === 'remix') {
      this.ctx.showToast(`Imported "${this.ctx.doc.name}" as a new local blueprint.`);
    } else if (prepared.source === 'template') {
      this.ctx.showToast(`Started template "${this.ctx.doc.name}".`);
    } else {
      this.ctx.showToast(`Loaded "${this.ctx.doc.name}".`);
    }
  }

  persistCurrentBlueprint(): StorageResult<SavedBlueprint> {
    const res = this.store.save(this.ctx.doc);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    if (!res.ok) {
      this.ctx.syncAll();
      return res;
    }
    const autoRes = this.store.saveAutosave(this.ctx.doc);
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    this.lastAutosaveErrorCode = autoRes.ok ? null : autoRes.error.code;
    this.blueprints = this.store.list();
    this.ctx.history.markSaved(this.ctx.doc);
    this.ctx.syncAll();
    this.ctx.notifyOrientation({ type: 'save' });
    return res;
  }

  openStorageError(error: StorageError, retry?: () => StorageResult<unknown>): void {
    this.ctx.openStorageError(error, retry);
  }

  saveCurrentBlueprint(): void {
    const res = this.persistCurrentBlueprint();
    if (!res.ok) {
      this.openStorageError(res.error, () => {
        const retryRes = this.persistCurrentBlueprint();
        if (retryRes.ok) {
          this.ctx.cue('stamp');
          this.ctx.showToast(`Saved "${retryRes.value.name}"`);
        }
        return retryRes;
      });
      return;
    }
    this.ctx.cue('stamp');
    this.ctx.showToast(`Saved "${res.value.name}"`);
  }

  trySaveAsNewBlueprint(): StorageResult<SavedBlueprint> {
    const base = cloneCustomLevel(this.ctx.doc);
    const newId = this.uniqueLocalId(base.name);
    base.id = newId;
    base.verified = false;
    delete base.clearTimeMs;
    const nextDoc = normalizeCustomLevel(base);
    const res = this.store.save(nextDoc);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    if (!res.ok) {
      this.ctx.syncAll();
      return res;
    }
    this.ctx.setDoc(nextDoc);
    this.ctx.clearCheckResult();
    this.ctx.history.rebaseForIdentity(newId);
    this.ctx.history.markSaved(this.ctx.doc);
    const autoRes = this.store.saveAutosave(this.ctx.doc);
    this.autosaveSnapshots = this.store.listAutosaveSnapshots();
    this.lastAutosaveErrorCode = autoRes.ok ? null : autoRes.error.code;
    this.blueprints = this.store.list();
    this.ctx.bumpDocRevision();
    this.ctx.setIssues(validateCustomLevel(this.ctx.doc));
    this.ctx.rebuildPreviewNow();
    this.ctx.syncAll();
    return res;
  }

  saveAsNewBlueprint(): void {
    const res = this.trySaveAsNewBlueprint();
    if (!res.ok) {
      this.openStorageError(res.error, () => {
        const retryRes = this.trySaveAsNewBlueprint();
        if (retryRes.ok) {
          this.ctx.cue('stamp');
          this.ctx.showToast(`Saved new copy "${retryRes.value.name}" — run Clear Check before publishing.`);
        }
        return retryRes;
      });
      return;
    }
    this.ctx.cue('stamp');
    this.ctx.showToast(`Saved new copy "${res.value.name}" — run Clear Check before publishing.`);
  }

  deleteBlueprint(id: string): boolean {
    const res = this.store.remove(id);
    this.storageAvailable = res.ok ? this.store.isStorageAvailable() : res.error.storageAvailable;
    if (!res.ok) {
      this.openStorageError(res.error, () => {
        const retryRes = this.store.remove(id);
        if (retryRes.ok) {
          this.blueprints = this.store.list();
          if (this.ctx.doc.id === id) this.ctx.history.clearSaved();
          this.storageAvailable = this.store.isStorageAvailable();
          this.ctx.syncAll();
          this.ctx.showToast(`Deleted "${retryRes.value.name}".`);
        }
        return retryRes;
      });
      return false;
    }
    this.blueprints = this.store.list();
    if (this.ctx.doc.id === id) this.ctx.history.clearSaved();
    this.ctx.syncAll();
    this.ctx.showToast(`Deleted "${res.value.name}".`);
    return true;
  }

  async importCourseById(idOrCode: string): Promise<void> {
    const course = await getCommunityService().getCourse(idOrCode);
    if (!course.allowRemix) {
      throw new Error(`Course #${course.shortCode} has remixing disabled by its creator.`);
    }
    const decoded = decodeCustomLevel(course.code);
    if (!decoded.ok) {
      throw new Error(decoded.error || 'Could not decode community course.');
    }
    this.requestLoadDoc(decoded.doc, {
      source: 'remix',
      origin: {
        courseId: course.id,
        shortCode: course.shortCode,
        title: course.title,
        author: course.author,
      },
      targetLabel: `#${course.shortCode}`,
      returnToBlueprints: true,
    });
  }
}
