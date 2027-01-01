import type { CustomLevelDoc } from '../../sim/custom-level';
import { handleModalKeyDown } from '../modal-keyboard';
import type { PrefabDef } from '../prefabs';
import type { AutosaveSnapshot, SavedBlueprint, StorageError } from '../storage';
import {
  renderBlueprintsModalContent,
  renderDeleteBlueprintDialog,
  renderHelpModalContent,
  renderImportModalContent,
  renderPrefabFormModal,
  renderResetModalContent,
  renderShareModalContent,
  renderStorageErrorDialogContent,
  renderUnsavedDialogContent,
  type ModalHost,
  type StorageErrorDialogOptions,
  type UnsavedDialogOptions,
} from '../ui-modals';
import type { EditorUiCallbacks, EditorUiState } from './types';

type ActiveModalKind =
  | 'none'
  | 'blueprints'
  | 'share'
  | 'reset'
  | 'unsaved'
  | 'storage-error'
  | 'delete-confirm'
  | 'import'
  | 'help'
  | 'prefab-save'
  | 'prefab-rename';

export interface ModalControllerDeps {
  getState: () => EditorUiState | null;
  cb: EditorUiCallbacks;
  showToast: (text: string) => void;
}

export class EditorModalController {
  readonly overlay: HTMLDivElement;
  readonly card: HTMLDivElement;

  private activeModal: ActiveModalKind = 'none';
  private modalCancel: (() => void) | null = null;
  private lastBlueprintsRef: readonly SavedBlueprint[] | null = null;
  private lastSnapshotsRef: readonly AutosaveSnapshot[] | null = null;
  private lastStorageAvailableRef: boolean | null = null;
  private readonly handleGlobalKeyDown: (e: KeyboardEvent) => void;

  constructor(private readonly deps: ModalControllerDeps) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'ed-modal-overlay';
    this.overlay.hidden = true;
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.cancel();
    });
    this.card = document.createElement('div');
    this.card.className = 'ed-modal-card';
    this.overlay.appendChild(this.card);

    this.handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (this.activeModal === 'none') return;
      handleModalKeyDown(e, this.card, () => this.cancel());
    };
    window.addEventListener('keydown', this.handleGlobalKeyDown, true);
  }

  private createHost(): ModalHost {
    return {
      modalCard: this.card,
      beginModal: (compact = false) => this.beginModal(compact),
      closeModal: () => this.close(),
      cancelModal: () => this.cancel(),
      isUnsavedModalActive: () => this.activeModal === 'unsaved',
      openBlueprintsModal: () => this.openBlueprints(),
      openDeleteBlueprintDialog: (bp) => this.openDeleteBlueprint(bp),
      showToast: (text) => this.deps.showToast(text),
      getDoc: () => this.deps.getState()?.doc,
      getBlueprints: () => this.deps.getState()?.blueprints ?? [],
      getAutosaveSnapshots: () => this.deps.getState()?.autosaveSnapshots ?? [],
      getStorageAvailable: () => this.deps.getState()?.storageAvailable !== false,
      getIssues: () => this.deps.getState()?.issues ?? [],
      getClearCheckResult: () => this.deps.getState()?.clearCheckResult,
      onLoadDoc: (doc, req) => this.deps.cb.onLoadDoc(doc, req),
      onDeleteBlueprint: (id) => this.deps.cb.onDeleteBlueprint(id),
      onStartVerify: () => this.deps.cb.onStartVerify(),
      onResetLevel: (kind) => this.deps.cb.onResetLevel(kind),
      onStartOrientation: () => this.deps.cb.onStartOrientation(),
      onSavePrefab: this.deps.cb.onSavePrefab,
      onRenamePrefab: this.deps.cb.onRenamePrefab,
      onPublishCourse: this.deps.cb.onPublishCourse,
      onImportCourseById: this.deps.cb.onImportCourseById,
    };
  }

  isOpen(): boolean {
    return this.activeModal !== 'none';
  }

  syncBlueprints(state: EditorUiState): void {
    const snapshots = state.autosaveSnapshots ?? [];
    const storageAvailable = state.storageAvailable !== false;
    const changed =
      state.blueprints !== this.lastBlueprintsRef ||
      snapshots !== this.lastSnapshotsRef ||
      storageAvailable !== this.lastStorageAvailableRef;
    this.lastBlueprintsRef = state.blueprints;
    this.lastSnapshotsRef = snapshots;
    this.lastStorageAvailableRef = storageAvailable;
    if (this.activeModal === 'blueprints' && changed) {
      renderBlueprintsModalContent(this.createHost());
    }
  }

  private beginModal(compact = false): void {
    this.card.textContent = '';
    this.card.classList.toggle('is-compact', compact);
  }

  close(): void {
    this.activeModal = 'none';
    this.modalCancel = null;
    this.overlay.hidden = true;
    this.card.textContent = '';
    this.card.classList.remove('is-compact');
  }

  cancel(): void {
    const cancel = this.modalCancel;
    this.modalCancel = null;
    if (cancel) cancel();
    else this.close();
  }

  openBlueprints(): void {
    this.activeModal = 'blueprints';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderBlueprintsModalContent(this.createHost());
  }

  openImport(): void {
    this.activeModal = 'import';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderImportModalContent(this.createHost());
  }

  openHelp(): void {
    this.activeModal = 'help';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderHelpModalContent(this.createHost());
    this.deps.cb.onCue?.('paper');
  }

  openShare(doc: CustomLevelDoc): void {
    this.activeModal = 'share';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderShareModalContent(this.createHost(), doc, 'share');
  }

  openUnsaved(opts: UnsavedDialogOptions): void {
    this.activeModal = 'unsaved';
    this.modalCancel = opts.onCancel;
    this.overlay.hidden = false;
    renderUnsavedDialogContent(this.createHost(), opts);
  }

  openStorageError(error: StorageError, opts: StorageErrorDialogOptions = {}): void {
    this.activeModal = 'storage-error';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderStorageErrorDialogContent(this.createHost(), error, opts);
  }

  openReset(): void {
    this.activeModal = 'reset';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderResetModalContent(this.createHost());
  }

  openSavePrefab(): void {
    this.activeModal = 'prefab-save';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderPrefabFormModal(this.createHost(), 'save');
  }

  openRenamePrefab(prefab: PrefabDef): void {
    this.activeModal = 'prefab-rename';
    this.modalCancel = null;
    this.overlay.hidden = false;
    renderPrefabFormModal(this.createHost(), 'rename', prefab);
  }

  private openDeleteBlueprint(bp: SavedBlueprint): void {
    this.activeModal = 'delete-confirm';
    this.modalCancel = () => this.openBlueprints();
    this.overlay.hidden = false;
    renderDeleteBlueprintDialog(this.createHost(), bp);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleGlobalKeyDown, true);
  }
}
