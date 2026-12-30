import './editor-modals.css';
import { getCommunityService } from '../community/api';
import { getCommunityIdentity, resolveShareBaseUrl } from '../community/host-bridge';
import {
  buildCourseShareUrl,
  COMMUNITY_LIMITS,
  looksLikeCourseRef,
  type CommunityCourseDetail,
} from '../community/types';
import {
  buildCustomShareUrl,
  decodeCustomLevel,
  encodeCustomLevel,
  extractCustomParam,
} from '../sim/custom-codec';
import { cloneCustomLevel, type CustomLevelDoc, type ValidationIssue } from '../sim/custom-level';
import { CUSTOM_TEMPLATES, type CustomTemplate } from '../sim/custom-templates';
import {
  exportBlueprintFileText,
  makeBlueprintFilename,
  MAX_BLUEPRINT_FILE_CHARS,
  parseBlueprintFile,
} from './blueprint-file';
import { THEME_OPTIONS } from './catalog';
import { uiIcon } from './editor-icons';
import { formatClearTime } from './inspector';
import type { PrefabDef } from './prefabs';
import {
  MAX_BLUEPRINTS,
  type AutosaveSnapshot,
  type SavedBlueprint,
  type StorageError,
  type StorageResult,
} from './storage';
import type { DocumentLoadRequest } from './types';
import { formatSavedTime, formatSnapshotTime } from './utils';

export interface UnsavedDialogOptions {
  docName: string;
  actionLabel: string;
  onSave: () => StorageResult<SavedBlueprint>;
  onDiscard: () => void;
  onCancel: () => void;
}

export interface StorageErrorDialogOptions {
  onRetry?: () => StorageResult<unknown> | void | boolean;
}

export interface ModalHost {
  readonly modalCard: HTMLDivElement;
  beginModal: (compact?: boolean) => void;
  closeModal: () => void;
  cancelModal: () => void;
  isUnsavedModalActive: () => boolean;
  openBlueprintsModal: () => void;
  openDeleteBlueprintDialog: (bp: SavedBlueprint) => void;
  showToast: (text: string) => void;
  getDoc: () => CustomLevelDoc | undefined;
  getBlueprints: () => readonly SavedBlueprint[];
  getAutosaveSnapshots: () => readonly AutosaveSnapshot[];
  getStorageAvailable: () => boolean;
  getIssues: () => readonly ValidationIssue[];
  getClearCheckResult: () => { passed: boolean; clearTimeMs?: number } | null | undefined;
  onLoadDoc: (doc: CustomLevelDoc, request?: DocumentLoadRequest) => void;
  onDeleteBlueprint: (id: string) => boolean | void;
  onStartVerify: () => void;
  onResetLevel: (kind: 'items' | 'blank') => void;
  onStartOrientation: () => void;
  onSavePrefab?: (name: string, includeTerrain: boolean) => void;
  onRenamePrefab?: (id: string, name: string) => void;
  onPublishCourse?: (opts: {
    title: string;
    author: string;
    description: string;
    allowRemix: boolean;
  }) => Promise<CommunityCourseDetail>;
  onImportCourseById?: (idOrCode: string) => Promise<void>;
}

function getThemeSwatch(theme: string): string {
  return THEME_OPTIONS.find((t) => t.value === theme)?.swatch ?? '#f2b84b';
}

function getThemeLabel(theme: string): string {
  return THEME_OPTIONS.find((t) => t.value === theme)?.label ?? theme;
}

function describeStorageErrorTitle(error: StorageError): string {
  switch (error.code) {
    case 'quota':
      return 'Browser Storage Full';
    case 'unavailable':
      return 'Storage Unavailable';
    case 'limit':
      return 'Blueprint Slots Full';
    case 'not_found':
      return 'Blueprint Not Found';
    case 'invalid':
      return 'Invalid Blueprint';
    default:
      return 'Save Failed';
  }
}

function downloadTextFile(filename: string, text: string): boolean {
  try {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function getShareBaseUrl(): string {
  try {
    return `${window.location.origin}${window.location.pathname}`;
  } catch {
    return 'https://cazter23.github.io/idiotgame/';
  }
}

export function exportDocFile(
  host: Pick<ModalHost, 'showToast'>,
  doc: CustomLevelDoc | null | undefined,
  quiet = false,
): boolean {
  if (!doc) {
    host.showToast('Nothing to export right now.');
    return false;
  }
  const ok = downloadTextFile(makeBlueprintFilename(doc), exportBlueprintFileText(doc));
  if (!ok) {
    host.showToast('Could not start the blueprint file download.');
    return false;
  }
  if (!quiet) host.showToast(`Exported "${doc.name}" as a blueprint file.`);
  return true;
}

function makeModalHead(
  kickerText: string,
  titleText: string,
  onClose: () => void,
  closeLabel = 'Close',
): HTMLDivElement {
  const head = document.createElement('div');
  head.className = 'ed-modal-head';
  const titleWrap = document.createElement('div');
  const stamp = document.createElement('div');
  stamp.className = 'ed-modal-kicker';
  stamp.textContent = kickerText;
  const title = document.createElement('h2');
  title.className = 'ed-modal-title';
  title.textContent = titleText;
  titleWrap.append(stamp, title);
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ed-modal-close';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', closeLabel);
  closeBtn.addEventListener('click', onClose);
  head.append(titleWrap, closeBtn);
  return head;
}

export function renderPrefabFormModal(
  host: ModalHost,
  kind: 'save' | 'rename',
  prefab?: PrefabDef,
): void {
  host.beginModal(true);
  host.modalCard.appendChild(
    makeModalHead(
      'HEAVEN HR · PREFAB ARCHIVE',
      kind === 'save' ? 'Save Selection as Prefab' : 'Rename Prefab',
      () => host.closeModal(),
    ),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';
  const desc = document.createElement('p');
  desc.className = 'ed-modal-desc';
  desc.textContent =
    kind === 'save'
      ? 'Save the selected objects as a reusable local prefab. Internal trigger-pad links are preserved and remapped every time you place it.'
      : `Choose a new name for "${prefab?.name ?? 'prefab'}".`;
  const field = document.createElement('div');
  field.className = 'ed-field';
  const label = document.createElement('label');
  label.className = 'ed-insp-label';
  label.textContent = 'Prefab Name';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ed-input';
  input.maxLength = 48;
  input.value = kind === 'save' ? 'My Prefab' : prefab?.name ?? '';
  input.placeholder = 'e.g. Bear Alley';
  field.append(label, input);
  body.append(desc, field);

  let terrainCb: HTMLInputElement | null = null;
  if (kind === 'save') {
    const terrainRow = document.createElement('label');
    terrainRow.className = 'ed-check-row';
    terrainCb = document.createElement('input');
    terrainCb.type = 'checkbox';
    terrainCb.className = 'ed-checkbox';
    const text = document.createElement('span');
    text.textContent = 'Include terrain section (nodes around the selected objects)';
    terrainRow.append(terrainCb, text);
    body.appendChild(terrainRow);
  }

  const actions = document.createElement('div');
  actions.className = 'ed-modal-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'ed-btn ed-btn-secondary';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', () => host.closeModal());
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'ed-btn ed-btn-gold';
  save.textContent = kind === 'save' ? 'Save Prefab' : 'Rename';
  save.addEventListener('click', () => {
    const name = input.value.trim();
    if (!name) {
      input.focus();
      return;
    }
    if (kind === 'save') {
      host.onSavePrefab?.(name, Boolean(terrainCb?.checked));
    } else if (prefab) {
      host.onRenamePrefab?.(prefab.id, name);
    }
    host.closeModal();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save.click();
    }
  });
  actions.append(cancel, save);
  body.appendChild(actions);
  host.modalCard.appendChild(body);
  window.requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

export function renderImportModalContent(host: ModalHost): void {
  host.beginModal(false);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · INTAKE', 'Import a Mountain', () => host.closeModal()),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';
  const desc = document.createElement('p');
  desc.className = 'ed-modal-desc';
  desc.textContent =
    'Paste a Community Course ID (#1001), a ?course= link, a ?custom= link, or a KGA1_/KGA2_ blueprint code. You can also open a portable .kga.json blueprint file. Imported courses get a fresh local blueprint slot.';
  body.append(desc, buildImportBox(host));
  host.modalCard.appendChild(body);
}

export function renderHelpModalContent(host: ModalHost): void {
  host.beginModal(false);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · FIELD MANUAL', 'Field Architect Help', () => host.closeModal()),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body ed-help-body';

  const intro = document.createElement('p');
  intro.className = 'ed-modal-desc';
  intro.textContent =
    'Field Architect is a live mountain workshop. Pick an object from the Objects palette, click or drag it onto the trail, then press Test to watch Gary make poor decisions.';
  body.appendChild(intro);

  const quick = document.createElement('section');
  quick.className = 'ed-help-sec';
  quick.innerHTML = `
      <h3 class="ed-modal-sec-title">Building Basics</h3>
      <ul class="ed-help-list">
        <li><strong>Place objects:</strong> click an illustrated card (or drag it onto the mountain). The placing chip stays visible until you press Esc or pick the Select tool.</li>
        <li><strong>Multi-select:</strong> Shift-click objects to add/remove them, drag a selection rectangle, or press Ctrl+A. Drag any selected object to move the group; Shift+arrows moves faster and Alt bypasses snap.</li>
        <li><strong>Clipboard &amp; groups:</strong> Ctrl+C copy, Ctrl+X cut, Ctrl+V paste (repeated paste offsets), Ctrl+Shift+V starts a paste placement preview, Ctrl+D duplicates the whole selection.</li>
        <li><strong>Sculpt terrain:</strong> choose Sculpt (T), drag nodes, click a slope to add a node, or switch the brush bar to Raise / Lower / Smooth / Flatten with adjustable radius and strength. Shift-click nodes to sculpt a multi-node selection.</li>
        <li><strong>Repeat &amp; prefabs:</strong> pick Repeat (R) — or click Repeat on any selected object to clone its custom settings — then drag a line using <em>By Gap</em> or <em>Fit Count</em>, with <em>Follow Ground</em> or <em>Straight Line</em> (hold Shift for flat rows) and optional <em>Wave</em> stagger for timed hazards. Prefabs place whole encounters with live previews; save any selection from the Prefabs tab.</li>
        <li><strong>Rescue Gary:</strong> equip two extra powers in Inspector → Loadout &amp; Rules. Gust is always available.</li>
        <li><strong>Clear Zones:</strong> the red hatched strips near Base Camp and the Summit reject hazards — place items in the open middle of the trail.</li>
        <li><strong>Test &amp; certify:</strong> press Test (Ctrl+Enter) to playtest, then run HR Clear Check from Verify &amp; Publish to certify your mountain.</li>
      </ul>`;

  const rules = document.createElement('section');
  rules.className = 'ed-help-sec';
  rules.innerHTML = `
      <h3 class="ed-modal-sec-title">Placement &amp; Dimensions</h3>
      <ul class="ed-help-list">
        <li><strong>X</strong> is distance along the trail from Base Camp (0 px) to the Summit.</li>
        <li><strong>Height offsets</strong> are negative when they lift an object above the ground.</li>
        <li><strong>Sliders</strong> show their allowed range; orange/red ghost warnings flag clearance zones, overlapping pits, or objects inside a pit before you place them.</li>
        <li><strong>Fairness:</strong> every hazard must give Gary at least 1.2 seconds of warning between his “?” and the consequence.</li>
      </ul>`;

  const keys = document.createElement('section');
  keys.className = 'ed-help-sec';
  keys.innerHTML = `
      <h3 class="ed-modal-sec-title">Shortcuts &amp; Controls</h3>
      <div class="ed-help-keys">
        <div><kbd>V</kbd><span>Select tool</span></div>
        <div><kbd>T</kbd><span>Sculpt tool</span></div>
        <div><kbd>P</kbd><span>Place tool</span></div>
        <div><kbd>X</kbd><span>Erase tool</span></div>
        <div><kbd>F</kbd><span>Focus selection / reset view</span></div>
        <div><kbd>Ctrl</kbd><kbd>Z</kbd><span>Undo</span></div>
        <div><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Z</kbd><span>Redo</span></div>
        <div><kbd>Ctrl</kbd><kbd>S</kbd><span>Save blueprint</span></div>
        <div><kbd>Ctrl</kbd><kbd>A</kbd><span>Select all objects (or nodes in Sculpt)</span></div>
        <div><kbd>Ctrl</kbd><kbd>C</kbd><kbd>X</kbd><kbd>V</kbd><span>Copy / cut / paste selection</span></div>
        <div><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>V</kbd><span>Paste placement preview</span></div>
        <div><kbd>Ctrl</kbd><kbd>D</kbd><span>Duplicate selected group</span></div>
        <div><kbd>R</kbd><span>Repeat tool (repeats selected object if one is selected)</span></div>
        <div><kbd>Arrows</kbd><span>Nudge selection (Shift larger · Alt bypass snap) or pan camera when nothing is selected</span></div>
        <div><kbd>Alt</kbd><span>Bypass grid snapping while dragging/nudging</span></div>
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>Pan camera</span></div>
        <div><kbd>Ctrl</kbd><kbd>Enter</kbd><span>Playtest / back to edit</span></div>
        <div><kbd>Del</kbd><span>Delete selected item or node</span></div>
        <div><kbd>Space</kbd><span>Drag to pan with mouse</span></div>
        <div><kbd>←</kbd><kbd>→</kbd><span>Pan camera (Shift = faster)</span></div>
        <div><kbd>+</kbd><kbd>−</kbd><span>Zoom camera (or mouse wheel)</span></div>
        <div><kbd>H</kbd><span>Toggle distraction-free focus mode</span></div>
        <div><kbd>/</kbd><span>Search all objects</span></div>
        <div><kbd>?</kbd><span>Open this field manual</span></div>
        <div><kbd>Esc</kbd><span>Cancel placing / close panels / deselect</span></div>
      </div>
      <p class="ed-help-touch">Touch screens: tap to place, drag to pan, pinch to zoom, and use two fingers to pan.</p>`;

  const actions = document.createElement('div');
  actions.className = 'ed-modal-actions ed-help-actions';
  const tourBtn = document.createElement('button');
  tourBtn.type = 'button';
  tourBtn.className = 'ed-btn ed-btn-gold';
  tourBtn.innerHTML = `${uiIcon('compass')}<span>Start Field Architect Orientation</span>`;
  tourBtn.addEventListener('click', () => {
    host.closeModal();
    host.onStartOrientation();
  });
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'ed-btn ed-btn-secondary';
  close.textContent = 'Close';
  close.addEventListener('click', () => host.closeModal());
  actions.append(tourBtn, close);

  body.append(quick, rules, keys, actions);
  host.modalCard.appendChild(body);
}

export function renderUnsavedDialogContent(
  host: ModalHost,
  opts: UnsavedDialogOptions,
  lastError?: StorageError,
): void {
  host.beginModal(true);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · UNSAVED PAPERWORK', 'Unsaved Changes', () => host.cancelModal(), 'Cancel'),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';

  const desc = document.createElement('p');
  desc.className = 'ed-modal-desc';
  desc.textContent = `"${opts.docName}" has unsaved changes. Save before ${opts.actionLabel}?`;
  body.appendChild(desc);

  if (lastError) {
    const errBox = document.createElement('div');
    errBox.className = 'ed-storage-error-box';
    const msg = document.createElement('div');
    msg.className = 'ed-import-error';
    msg.textContent = lastError.message;
    const note = document.createElement('p');
    note.className = 'ed-storage-recovery';
    note.textContent =
      'Your current blueprint is still open and safe. Export a file copy, or free storage space, then try saving again.';
    errBox.append(msg, note);

    const recovery = document.createElement('div');
    recovery.className = 'ed-share-actions';
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'ed-btn ed-btn-secondary';
    exportBtn.textContent = 'Export Blueprint File';
    exportBtn.addEventListener('click', () => {
      exportDocFile(host, host.getDoc());
    });
    const manageBtn = document.createElement('button');
    manageBtn.type = 'button';
    manageBtn.className = 'ed-btn ed-btn-secondary';
    manageBtn.textContent = 'Manage Blueprints';
    manageBtn.addEventListener('click', () => {
      host.openBlueprintsModal();
    });
    recovery.append(exportBtn, manageBtn);
    errBox.appendChild(recovery);
    body.appendChild(errBox);
  }

  const actions = document.createElement('div');
  actions.className = 'ed-modal-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ed-btn ed-btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => host.cancelModal());

  const discardBtn = document.createElement('button');
  discardBtn.type = 'button';
  discardBtn.className = 'ed-btn ed-btn-danger';
  discardBtn.textContent = 'Discard Changes';
  discardBtn.addEventListener('click', () => {
    opts.onDiscard();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'ed-btn ed-btn-gold';
  saveBtn.textContent = 'Save & Continue';
  saveBtn.addEventListener('click', () => {
    saveBtn.disabled = true;
    discardBtn.disabled = true;
    cancelBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    const res = opts.onSave();
    if (res.ok) {
      if (host.isUnsavedModalActive()) host.closeModal();
      return;
    }
    renderUnsavedDialogContent(host, opts, res.error);
  });

  actions.append(cancelBtn, discardBtn, saveBtn);
  body.appendChild(actions);
  host.modalCard.appendChild(body);
}

export function renderStorageErrorDialogContent(
  host: ModalHost,
  error: StorageError,
  opts: StorageErrorDialogOptions,
): void {
  host.beginModal(true);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · STORAGE ALERT', describeStorageErrorTitle(error), () => host.closeModal()),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';

  const msg = document.createElement('div');
  msg.className = 'ed-import-error';
  msg.textContent = error.message;
  body.appendChild(msg);

  const guidance = document.createElement('p');
  guidance.className = 'ed-storage-recovery';
  if (error.code === 'quota') {
    guidance.textContent =
      'Export the blueprint as a file first — file downloads work even when browser storage is full. Then delete an old blueprint or free browser space before retrying.';
  } else if (error.code === 'unavailable') {
    guidance.textContent =
      'Export the blueprint as a file to keep a copy. Storage may become available in a normal browser window or after leaving private browsing.';
  } else if (error.code === 'limit') {
    guidance.textContent =
      'Export or delete an older blueprint in the archive to free a slot, then save again. Nothing was overwritten.';
  } else {
    guidance.textContent =
      'Your current blueprint is still open and unsaved. Export a file copy, then retry the save.';
  }
  body.appendChild(guidance);

  const actions = document.createElement('div');
  actions.className = 'ed-share-actions';
  if (opts.onRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'ed-btn ed-btn-gold';
    retryBtn.textContent = 'Retry Save';
    retryBtn.addEventListener('click', () => {
      const res = opts.onRetry?.();
      if (res === true) {
        host.closeModal();
      } else if (res && typeof res === 'object' && 'ok' in res) {
        if (res.ok) host.closeModal();
        else renderStorageErrorDialogContent(host, res.error, opts);
      } else if (res === false) {
        // Stay open so the recovery options remain visible.
      }
    });
    actions.appendChild(retryBtn);
  }
  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'ed-btn ed-btn-secondary';
  exportBtn.textContent = 'Export Blueprint File';
  exportBtn.addEventListener('click', () => {
    exportDocFile(host, host.getDoc());
  });
  const manageBtn = document.createElement('button');
  manageBtn.type = 'button';
  manageBtn.className = 'ed-btn ed-btn-secondary';
  manageBtn.textContent = 'Manage Blueprints';
  manageBtn.addEventListener('click', () => host.openBlueprintsModal());
  actions.append(exportBtn, manageBtn);
  body.appendChild(actions);

  const foot = document.createElement('div');
  foot.className = 'ed-reset-actions';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'ed-btn ed-btn-secondary';
  close.textContent = 'Close';
  close.addEventListener('click', () => host.closeModal());
  foot.appendChild(close);
  body.appendChild(foot);
  host.modalCard.appendChild(body);
}

export function renderResetModalContent(host: ModalHost): void {
  host.beginModal(false);
  const doc = host.getDoc();
  const itemCount = doc?.items.length ?? 0;

  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · DEMOLITION', 'Reset Level', () => host.closeModal()),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';

  const desc = document.createElement('p');
  desc.className = 'ed-modal-desc';
  desc.textContent =
    'Choose how much to clear from your current mountain. Either option can be undone immediately with Ctrl+Z.';
  body.appendChild(desc);

  const grid = document.createElement('div');
  grid.className = 'ed-reset-grid';

  const itemsCard = document.createElement('div');
  itemsCard.className = 'ed-reset-card';
  const itemsCopy = document.createElement('div');
  itemsCopy.className = 'ed-reset-card-copy';
  const itemsTitle = document.createElement('strong');
  itemsTitle.textContent = 'Clear All Items';
  const itemsDesc = document.createElement('p');
  itemsDesc.textContent =
    itemCount > 0
      ? `Remove all ${itemCount} placed hazard${itemCount === 1 ? '' : 's'}, pit${itemCount === 1 ? '' : 's'}, prop${itemCount === 1 ? '' : 's'}, and trigger${itemCount === 1 ? '' : 's'}. Keeps your terrain, theme, rules, and course details.`
      : 'There are no placed items to clear right now.';
  itemsCopy.append(itemsTitle, itemsDesc);
  const itemsBtn = document.createElement('button');
  itemsBtn.type = 'button';
  itemsBtn.className = 'ed-btn ed-btn-secondary';
  itemsBtn.textContent = itemCount > 0 ? `Clear ${itemCount} Item${itemCount === 1 ? '' : 's'}` : 'No Items';
  itemsBtn.disabled = itemCount === 0;
  itemsBtn.addEventListener('click', () => {
    host.closeModal();
    host.onResetLevel('items');
  });
  itemsCard.append(itemsCopy, itemsBtn);

  const blankCard = document.createElement('div');
  blankCard.className = 'ed-reset-card is-danger';
  const blankCopy = document.createElement('div');
  blankCopy.className = 'ed-reset-card-copy';
  const blankTitle = document.createElement('strong');
  blankTitle.textContent = 'Reset to Blank Slope';
  const blankDesc = document.createElement('p');
  blankDesc.textContent =
    'Wipe all items, terrain sculpting, custom look, biomes, and rules back to a fresh empty mountain while keeping this blueprint slot.';
  blankCopy.append(blankTitle, blankDesc);
  const blankBtn = document.createElement('button');
  blankBtn.type = 'button';
  blankBtn.className = 'ed-btn ed-btn-danger';
  blankBtn.textContent = '↺ Reset Everything';
  blankBtn.addEventListener('click', () => {
    host.closeModal();
    host.onResetLevel('blank');
  });
  blankCard.append(blankCopy, blankBtn);

  grid.append(itemsCard, blankCard);
  body.appendChild(grid);

  const actions = document.createElement('div');
  actions.className = 'ed-reset-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ed-btn ed-btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => host.closeModal());
  actions.appendChild(cancelBtn);
  body.appendChild(actions);

  host.modalCard.appendChild(body);
}

export function renderBlueprintsModalContent(host: ModalHost): void {
  host.beginModal(false);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · ARCHIVE', 'Blueprints & Starter Templates', () => host.closeModal()),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';

  const blueprints = host.getBlueprints();
  const snapshots = host.getAutosaveSnapshots();
  const storageAvailable = host.getStorageAvailable();

  if (!storageAvailable) {
    const warn = document.createElement('div');
    warn.className = 'ed-storage-warning is-error';
    warn.textContent =
      'Browser storage is unavailable in this browser mode. Saving blueprints will not persist — export a file copy to keep your work.';
    body.appendChild(warn);
  } else if (blueprints.length >= MAX_BLUEPRINTS) {
    const warn = document.createElement('div');
    warn.className = 'ed-storage-warning is-full';
    warn.textContent = `Blueprint storage is full (${blueprints.length}/${MAX_BLUEPRINTS}). Export or delete an older blueprint before saving a new one.`;
    body.appendChild(warn);
  } else if (blueprints.length >= MAX_BLUEPRINTS - 5) {
    const warn = document.createElement('div');
    warn.className = 'ed-storage-warning';
    warn.textContent = `Only ${MAX_BLUEPRINTS - blueprints.length} blueprint slot${MAX_BLUEPRINTS - blueprints.length === 1 ? '' : 's'} left (${blueprints.length}/${MAX_BLUEPRINTS}). Export or delete old blueprints to make room.`;
    body.appendChild(warn);
  }

  const tplSec = document.createElement('section');
  tplSec.className = 'ed-modal-sec';
  tplSec.dataset.section = 'templates';
  const tplTitle = document.createElement('h3');
  tplTitle.className = 'ed-modal-sec-title';
  tplTitle.textContent = 'Starter Templates';
  tplSec.appendChild(tplTitle);

  const tplGrid = document.createElement('div');
  tplGrid.className = 'ed-card-grid';
  for (const tpl of CUSTOM_TEMPLATES) {
    tplGrid.appendChild(buildTemplateCard(host, tpl));
  }
  tplSec.appendChild(tplGrid);
  body.appendChild(tplSec);

  const savedSec = document.createElement('section');
  savedSec.className = 'ed-modal-sec';
  savedSec.dataset.section = 'saved';
  const savedHead = document.createElement('div');
  savedHead.className = 'ed-insp-row-head';
  const savedTitle = document.createElement('h3');
  savedTitle.className = 'ed-modal-sec-title';
  savedTitle.textContent = `Saved Local Blueprints (${blueprints.length}/${MAX_BLUEPRINTS})`;
  const exportDraftBtn = document.createElement('button');
  exportDraftBtn.type = 'button';
  exportDraftBtn.className = 'ed-mini-btn';
  exportDraftBtn.textContent = 'Export Draft';
  exportDraftBtn.title = 'Download the current blueprint as a portable file';
  exportDraftBtn.addEventListener('click', () => {
    exportDocFile(host, host.getDoc());
  });
  savedHead.append(savedTitle, exportDraftBtn);
  savedSec.appendChild(savedHead);

  if (blueprints.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ed-empty-box';
    empty.textContent = 'No saved blueprints yet. Click Save in the top bar to store your mountain locally.';
    savedSec.appendChild(empty);
  } else {
    const list = document.createElement('div');
    list.className = 'ed-bp-list';
    for (const bp of blueprints) {
      list.appendChild(buildSavedBlueprintRow(host, bp));
    }
    savedSec.appendChild(list);
  }
  body.appendChild(savedSec);

  const snapSec = document.createElement('section');
  snapSec.className = 'ed-modal-sec';
  const snapTitle = document.createElement('h3');
  snapTitle.className = 'ed-modal-sec-title';
  snapTitle.textContent = `Autosave Recovery (${snapshots.length})`;
  snapSec.appendChild(snapTitle);

  if (snapshots.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ed-empty-box';
    empty.textContent = 'No earlier autosave drafts yet. Recent drafts are snapshotted automatically as you work.';
    snapSec.appendChild(empty);
  } else {
    const note = document.createElement('p');
    note.className = 'ed-modal-desc';
    note.textContent = 'Restore an earlier draft from this browser if you need to roll back.';
    snapSec.appendChild(note);
    const list = document.createElement('div');
    list.className = 'ed-bp-list';
    for (const snap of snapshots) {
      list.appendChild(buildSnapshotRow(host, snap));
    }
    snapSec.appendChild(list);
  }
  body.appendChild(snapSec);

  const impSec = document.createElement('section');
  impSec.className = 'ed-modal-sec';
  const impTitle = document.createElement('h3');
  impTitle.className = 'ed-modal-sec-title';
  impTitle.textContent = 'Import Share Link, Code or Blueprint File';
  impSec.appendChild(impTitle);
  impSec.appendChild(buildImportBox(host));
  body.appendChild(impSec);

  host.modalCard.appendChild(body);
}

function buildTemplateCard(host: ModalHost, tpl: CustomTemplate): HTMLElement {
  const card = document.createElement('div');
  card.className = 'ed-tpl-card';

  const top = document.createElement('div');
  top.className = 'ed-tpl-top';
  const dot = document.createElement('span');
  dot.className = 'ed-theme-swatch';
  dot.style.background = getThemeSwatch(tpl.theme);
  const name = document.createElement('strong');
  name.className = 'ed-tpl-name';
  name.textContent = tpl.name;
  top.append(dot, name);

  const sub = document.createElement('p');
  sub.className = 'ed-tpl-sub';
  sub.textContent = tpl.subtitle;

  const foot = document.createElement('div');
  foot.className = 'ed-tpl-foot';
  const themeLbl = document.createElement('span');
  themeLbl.className = 'ed-tpl-theme';
  themeLbl.textContent = getThemeLabel(tpl.theme);

  const loadBtn = document.createElement('button');
  loadBtn.type = 'button';
  loadBtn.className = 'ed-mini-btn ed-mini-primary';
  loadBtn.textContent = 'Load';
  loadBtn.addEventListener('click', () => {
    const built = tpl.build();
    host.onLoadDoc(built, {
      source: 'template',
      returnToBlueprints: true,
      targetLabel: `"${tpl.name}"`,
    });
  });

  foot.append(themeLbl, loadBtn);
  card.append(top, sub, foot);
  return card;
}

function buildSavedBlueprintRow(host: ModalHost, bp: SavedBlueprint): HTMLElement {
  const row = document.createElement('div');
  row.className = 'ed-bp-row';

  const dot = document.createElement('span');
  dot.className = 'ed-theme-swatch';
  dot.style.background = getThemeSwatch(bp.theme);

  const info = document.createElement('div');
  info.className = 'ed-bp-info';

  const top = document.createElement('div');
  top.className = 'ed-bp-top';
  const name = document.createElement('strong');
  name.className = 'ed-bp-name';
  name.textContent = bp.name;
  top.appendChild(name);

  if (bp.verified) {
    const badge = document.createElement('span');
    badge.className = 'ed-cert-pill is-certified';
    badge.textContent =
      typeof bp.clearTimeMs === 'number'
        ? `★ HR CERTIFIED · ${formatClearTime(bp.clearTimeMs)}`
        : '★ HR CERTIFIED';
    top.appendChild(badge);
  }

  const meta = document.createElement('div');
  meta.className = 'ed-bp-meta';
  const savedOn = formatSavedTime(bp.updatedAt);
  const remix = bp.doc.remixOf;
  const remixNote = remix ? ` · Remix${remix.author ? ` of ${remix.author}` : ''}` : '';
  meta.textContent = `${getThemeLabel(bp.theme)} · ${bp.doc.items.length} items${savedOn ? ` · ${savedOn}` : ''}${remixNote}`;

  info.append(top, meta);

  const actions = document.createElement('div');
  actions.className = 'ed-bp-actions';

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'ed-mini-btn';
  exportBtn.textContent = 'Export';
  exportBtn.title = 'Download this blueprint as a portable file';
  exportBtn.addEventListener('click', () => {
    exportDocFile(host, bp.doc);
  });

  const loadBtn = document.createElement('button');
  loadBtn.type = 'button';
  loadBtn.className = 'ed-mini-btn ed-mini-primary';
  loadBtn.textContent = 'Load';
  loadBtn.addEventListener('click', () => {
    host.onLoadDoc(cloneCustomLevel(bp.doc), {
      source: 'blueprint',
      returnToBlueprints: true,
      targetLabel: `"${bp.name}"`,
    });
  });

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'ed-mini-btn ed-mini-danger';
  delBtn.textContent = 'Delete';
  delBtn.addEventListener('click', () => {
    host.openDeleteBlueprintDialog(bp);
  });

  actions.append(exportBtn, loadBtn, delBtn);
  row.append(dot, info, actions);
  return row;
}

function buildSnapshotRow(host: ModalHost, snap: AutosaveSnapshot): HTMLElement {
  const row = document.createElement('div');
  row.className = 'ed-bp-row ed-snapshot-row';

  const dot = document.createElement('span');
  dot.className = 'ed-theme-swatch';
  dot.style.background = getThemeSwatch(snap.doc.theme);

  const info = document.createElement('div');
  info.className = 'ed-bp-info';

  const top = document.createElement('div');
  top.className = 'ed-bp-top';
  const name = document.createElement('strong');
  name.className = 'ed-bp-name';
  name.textContent = snap.name;
  const badge = document.createElement('span');
  badge.className = 'ed-cert-pill is-draft';
  badge.textContent = 'AUTOSAVE';
  top.append(name, badge);

  const meta = document.createElement('div');
  meta.className = 'ed-bp-meta';
  meta.textContent = `${formatSnapshotTime(snap.savedAt)} · ${getThemeLabel(snap.doc.theme)} · ${snap.doc.items.length} items`;
  info.append(top, meta);

  const actions = document.createElement('div');
  actions.className = 'ed-bp-actions';
  const restoreBtn = document.createElement('button');
  restoreBtn.type = 'button';
  restoreBtn.className = 'ed-mini-btn ed-mini-primary';
  restoreBtn.textContent = 'Restore';
  restoreBtn.title = 'Recover this earlier autosaved draft';
  restoreBtn.addEventListener('click', () => {
    host.onLoadDoc(cloneCustomLevel(snap.doc), {
      source: 'recovery',
      returnToBlueprints: true,
      targetLabel: `"${snap.name}"`,
    });
  });
  actions.appendChild(restoreBtn);

  row.append(dot, info, actions);
  return row;
}

export function renderDeleteBlueprintDialog(host: ModalHost, bp: SavedBlueprint): void {
  host.beginModal(true);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · ARCHIVE', 'Delete Blueprint?', () => host.cancelModal(), 'Cancel'),
  );

  const body = document.createElement('div');
  body.className = 'ed-modal-body';
  const desc = document.createElement('p');
  desc.className = 'ed-modal-desc';
  const extras: string[] = [];
  if (bp.publishedShortCode) extras.push(`Published course #${bp.publishedShortCode} stays online.`);
  if (host.getDoc()?.id === bp.id) {
    extras.push('It is currently open — you can keep editing it until you save again.');
  }
  desc.textContent = `"${bp.name}" will be permanently removed from this browser's local blueprints.${extras.length ? ` ${extras.join(' ')}` : ''}`;
  body.appendChild(desc);

  const actions = document.createElement('div');
  actions.className = 'ed-modal-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ed-btn ed-btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => host.cancelModal());
  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'ed-btn ed-btn-danger';
  delBtn.textContent = 'Delete Blueprint';
  delBtn.addEventListener('click', () => {
    const ok = host.onDeleteBlueprint(bp.id);
    if (ok) host.openBlueprintsModal();
  });
  actions.append(cancelBtn, delBtn);
  body.appendChild(actions);
  host.modalCard.appendChild(body);
}

export function renderShareModalContent(
  host: ModalHost,
  doc: CustomLevelDoc,
  tab: 'share' | 'import',
): void {
  host.beginModal(false);
  host.modalCard.appendChild(
    makeModalHead('HEAVEN HR · DISPATCH & CLEARANCE', 'Verify & Publish Course', () => host.closeModal()),
  );

  const tabBar = document.createElement('div');
  tabBar.className = 'ed-modal-tabs';

  const shareTabBtn = document.createElement('button');
  shareTabBtn.type = 'button';
  shareTabBtn.className = `ed-modal-tab${tab === 'share' ? ' is-active' : ''}`;
  shareTabBtn.textContent = 'Certify & Publish';
  shareTabBtn.addEventListener('click', () => renderShareModalContent(host, doc, 'share'));

  const importTabBtn = document.createElement('button');
  importTabBtn.type = 'button';
  importTabBtn.className = `ed-modal-tab${tab === 'import' ? ' is-active' : ''}`;
  importTabBtn.textContent = 'Import Blueprint';
  importTabBtn.addEventListener('click', () => renderShareModalContent(host, doc, 'import'));

  tabBar.append(shareTabBtn, importTabBtn);
  host.modalCard.appendChild(tabBar);

  const body = document.createElement('div');
  body.className = 'ed-modal-body';

  if (tab === 'import') {
    const impTitle = document.createElement('p');
    impTitle.className = 'ed-modal-desc';
    impTitle.textContent =
      'Paste a Community Course ID (#1001), a ?course= link, a ?custom= link, a KGA2_ code, or choose a .kga.json blueprint file to open and remix it.';
    body.append(impTitle, buildImportBox(host));
    host.modalCard.appendChild(body);
    return;
  }

  const certBox = document.createElement('div');
  const isCertified = Boolean(doc.verified);
  certBox.className = `ed-cert-box ${isCertified ? 'is-certified' : 'is-draft'}`;

  const issues = host.getIssues();
  const errorIssues = issues.filter((i) => i.severity === 'error');
  const clearCheckResult = host.getClearCheckResult();

  if (isCertified) {
    const seal = document.createElement('div');
    seal.className = 'ed-hr-stamp';
    seal.textContent = '★ HR CERTIFIED';

    const info = document.createElement('div');
    info.className = 'ed-cert-copy';
    const headline = document.createElement('strong');
    headline.textContent =
      typeof doc.clearTimeMs === 'number'
        ? `Cleared in ${formatClearTime(doc.clearTimeMs)}!`
        : 'Certified playable from Base Camp!';
    const detail = document.createElement('p');
    detail.textContent = `"${doc.name || 'Untitled Mountain'}" passed Heaven HR Clear Check from Base Camp without debug. Anyone opening your link will see the golden HR CERTIFIED stamp.`;
    info.append(headline, detail);

    const rerunBtn = document.createElement('button');
    rerunBtn.type = 'button';
    rerunBtn.className = 'ed-btn ed-btn-secondary';
    rerunBtn.textContent = 'Re-run Check';
    rerunBtn.disabled = errorIssues.length > 0;
    rerunBtn.addEventListener('click', () => {
      host.closeModal();
      host.onStartVerify();
    });

    certBox.append(seal, info, rerunBtn);
  } else {
    const seal = document.createElement('div');
    seal.className = 'ed-draft-stamp';
    seal.textContent = 'DRAFT · UNCERTIFIED';

    const info = document.createElement('div');
    info.className = 'ed-cert-copy';
    const headline = document.createElement('strong');
    headline.textContent = 'Beat your own mountain once to stamp it HR CERTIFIED';
    const detail = document.createElement('p');
    if (errorIssues.length > 0) {
      detail.textContent = `Fix ${errorIssues.length} validation error${errorIssues.length === 1 ? '' : 's'} in the Inspector before running Clear Check.`;
    } else if (clearCheckResult && !clearCheckResult.passed) {
      detail.textContent =
        'Clear Check ended before Gary touched the Sun. Tweak the slope or try again from Base Camp!';
    } else {
      detail.textContent =
        'Guide Gary from Base Camp to the Sun with debug disabled. Editing the course afterward resets the stamp.';
    }
    info.append(headline, detail);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'ed-btn ed-btn-gold ed-btn-lg';
    startBtn.textContent = '★ Start Clear Check';
    startBtn.disabled = errorIssues.length > 0;
    startBtn.addEventListener('click', () => {
      host.closeModal();
      host.onStartVerify();
    });

    certBox.append(seal, info, startBtn);
  }
  body.appendChild(certBox);

  if (host.onPublishCourse) {
    body.appendChild(buildPublishSection(host, doc, isCertified, errorIssues.length));
  }

  const shareSec = document.createElement('details');
  shareSec.className = 'ed-share-sec ed-offline-share';
  const offlineSum = document.createElement('summary');
  offlineSum.className = 'ed-offline-summary';
  offlineSum.textContent = 'Offline Blueprint Link & Raw Code (?custom=...)';
  shareSec.appendChild(offlineSum);

  const shareHead = document.createElement('div');
  shareHead.className = 'ed-insp-row-head';
  const shareLabel = document.createElement('span');
  shareLabel.className = 'ed-modal-sec-title';
  shareLabel.textContent = 'Shareable Blueprint Link';
  const tag = document.createElement('span');
  tag.className = `ed-cert-pill ${isCertified ? 'is-certified' : 'is-draft'}`;
  tag.textContent = isCertified ? 'HR CERTIFIED' : 'DRAFT · UNCERTIFIED';
  shareHead.append(shareLabel, tag);

  const code = encodeCustomLevel(doc);
  const url = buildCustomShareUrl(doc, getShareBaseUrl());

  const urlInput = document.createElement('input');
  urlInput.type = 'text';
  urlInput.readOnly = true;
  urlInput.className = 'ed-input ed-share-url';
  urlInput.value = url;
  urlInput.addEventListener('focus', () => urlInput.select());

  const btnRow = document.createElement('div');
  btnRow.className = 'ed-share-actions';

  const copyLinkBtn = document.createElement('button');
  copyLinkBtn.type = 'button';
  copyLinkBtn.className = 'ed-btn ed-btn-teal';
  copyLinkBtn.textContent = 'Copy Link';
  copyLinkBtn.addEventListener('click', () => {
    void copyText(url).then((ok) => {
      if (ok) {
        copyLinkBtn.textContent = 'Copied Link!';
        host.showToast('Shareable link copied to clipboard!');
        window.setTimeout(() => {
          copyLinkBtn.textContent = 'Copy Link';
        }, 1600);
      } else {
        host.showToast('Select and copy the URL manually.');
      }
    });
  });

  const copyCodeBtn = document.createElement('button');
  copyCodeBtn.type = 'button';
  copyCodeBtn.className = 'ed-btn ed-btn-secondary';
  copyCodeBtn.textContent = 'Copy Code';
  copyCodeBtn.addEventListener('click', () => {
    void copyText(code).then((ok) => {
      if (ok) {
        copyCodeBtn.textContent = 'Copied Code!';
        host.showToast('Blueprint code copied to clipboard!');
        window.setTimeout(() => {
          copyCodeBtn.textContent = 'Copy Code';
        }, 1600);
      } else {
        host.showToast('Could not copy automatically.');
      }
    });
  });

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.className = 'ed-btn ed-btn-secondary';
  downloadBtn.textContent = 'Download File';
  downloadBtn.title = 'Download this blueprint as a portable .kga.json file';
  downloadBtn.addEventListener('click', () => {
    exportDocFile(host, doc);
  });

  const sizeMeta = document.createElement('span');
  sizeMeta.className = 'ed-share-meta';
  sizeMeta.textContent = `${code.length} chars · ${doc.items.length} items`;

  btnRow.append(copyLinkBtn, copyCodeBtn, downloadBtn, sizeMeta);
  if (errorIssues.length > 0) {
    const warn = document.createElement('div');
    warn.className = 'ed-share-warn';
    warn.textContent = `Draft link includes ${errorIssues.length} unresolved validation error${errorIssues.length === 1 ? '' : 's'} — fix them in the Inspector before publishing.`;
    shareSec.append(shareHead, warn, urlInput, btnRow);
  } else {
    shareSec.append(shareHead, urlInput, btnRow);
  }
  body.appendChild(shareSec);

  host.modalCard.appendChild(body);
}

function buildPublishSection(
  host: ModalHost,
  doc: CustomLevelDoc,
  isCertified: boolean,
  errorCount: number,
): HTMLElement {
  const sec = document.createElement('div');
  sec.className = `ed-publish-sec ${isCertified && errorCount === 0 ? 'is-ready' : 'is-locked'}`;

  const serviceMode = getCommunityService().mode;
  const savedBp = host.getBlueprints().find((b) => b.id === doc.id);
  const identity = getCommunityIdentity();

  const head = document.createElement('div');
  head.className = 'ed-insp-row-head';
  const label = document.createElement('span');
  label.className = 'ed-modal-sec-title';
  label.textContent = 'Publish to Community Board';
  const modePill = document.createElement('span');
  modePill.className = `ed-cert-pill ${serviceMode === 'remote' ? 'is-certified' : 'is-draft'}`;
  modePill.textContent = serviceMode === 'remote' ? 'ONLINE BOARD' : 'LOCAL BOARD';
  head.append(label, modePill);
  sec.appendChild(head);

  const remix = doc.remixOf;
  if (remix) {
    const note = document.createElement('p');
    note.className = 'ed-remix-note';
    const bits: string[] = [];
    if (remix.title) bits.push(`"${remix.title}"`);
    if (remix.author) bits.push(`by ${remix.author}`);
    if (remix.shortCode) bits.push(`(#${remix.shortCode})`);
    note.textContent = `Original creator credit preserved${bits.length ? `: ${bits.join(' ')}` : ''}. This copy publishes as its own new course.`;
    sec.appendChild(note);
  }

  if (!isCertified || errorCount > 0) {
    const lockNote = document.createElement('p');
    lockNote.className = 'ed-publish-lock-note';
    lockNote.textContent =
      errorCount > 0
        ? `Fix ${errorCount} validation error${errorCount === 1 ? '' : 's'} and pass HR Clear Check above to unlock Community Publishing.`
        : savedBp?.publishedShortCode
          ? `Course #${savedBp.publishedShortCode} was edited — re-run HR Clear Check above to publish an updated version.`
          : remix && !savedBp?.publishedShortCode
            ? 'Remixes need their own independent HR Clear Check before publishing as a new creation.'
            : 'Pass HR Clear Check above to unlock publishing and get a short shareable Course ID (e.g. #1042).';
    sec.appendChild(lockNote);
    return sec;
  }

  const grid = document.createElement('div');
  grid.className = 'ed-publish-grid';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'ed-input';
  titleInput.maxLength = COMMUNITY_LIMITS.maxTitleLength;
  titleInput.value = doc.name || '';
  titleInput.placeholder = 'Course title';

  const authorInput = document.createElement('input');
  authorInput.type = 'text';
  authorInput.className = 'ed-input';
  authorInput.maxLength = COMMUNITY_LIMITS.maxHandleLength;
  authorInput.value = identity.isHostedAccount
    ? identity.handle
    : doc.remixOf
      ? identity.handle
      : doc.author?.trim() || identity.handle;
  authorInput.readOnly = identity.isHostedAccount;
  authorInput.placeholder = 'Your creator handle';

  const titleWrap = document.createElement('label');
  titleWrap.className = 'ed-publish-field';
  titleWrap.append('Title', titleInput);

  const authorWrap = document.createElement('label');
  authorWrap.className = 'ed-publish-field';
  authorWrap.append(identity.isHostedAccount ? 'Creator (Site Account)' : 'Creator Handle', authorInput);

  grid.append(titleWrap, authorWrap);

  const descInput = document.createElement('input');
  descInput.type = 'text';
  descInput.className = 'ed-input';
  descInput.maxLength = COMMUNITY_LIMITS.maxDescriptionLength;
  descInput.placeholder = 'Short blurb (optional) — e.g. "Timed Nimbus bounce run!"';
  const descWrap = document.createElement('label');
  descWrap.className = 'ed-publish-field is-full';
  descWrap.append('Description', descInput);
  grid.appendChild(descWrap);

  const remixRow = document.createElement('label');
  remixRow.className = 'ed-publish-check';
  const remixCheck = document.createElement('input');
  remixCheck.type = 'checkbox';
  remixCheck.checked = true;
  remixRow.append(remixCheck, 'Allow other players to Remix in Field Architect');

  const statusEl = document.createElement('div');
  statusEl.className = 'ed-publish-status';
  if (savedBp?.publishedShortCode) {
    statusEl.textContent = `Previously published as #${savedBp.publishedShortCode}. Publishing now updates that listing.`;
  } else {
    statusEl.hidden = true;
  }

  const actions = document.createElement('div');
  actions.className = 'ed-share-actions';

  const publishBtn = document.createElement('button');
  publishBtn.type = 'button';
  publishBtn.className = 'ed-btn ed-btn-gold';
  publishBtn.textContent = savedBp?.publishedShortCode
    ? `Update #${savedBp.publishedShortCode}`
    : 'Publish Course';

  const resultRow = document.createElement('div');
  resultRow.className = 'ed-publish-result';
  resultRow.hidden = true;

  const showPublishedLink = (shortCode: string) => {
    resultRow.textContent = '';
    resultRow.hidden = false;
    const badge = document.createElement('span');
    badge.className = 'ed-hr-stamp';
    badge.textContent = `#${shortCode}`;
    const shareUrl = buildCourseShareUrl(shortCode, resolveShareBaseUrl());
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'ed-btn ed-btn-teal';
    copyBtn.textContent = 'Copy Course Link';
    copyBtn.addEventListener('click', () => {
      void copyText(shareUrl).then((ok) => {
        copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
        if (ok) host.showToast(`Copied ?course=${shortCode} link!`);
        window.setTimeout(() => {
          copyBtn.textContent = 'Copy Course Link';
        }, 1600);
      });
    });
    resultRow.append(badge, copyBtn);
  };

  if (savedBp?.publishedShortCode) {
    showPublishedLink(savedBp.publishedShortCode);
  }

  publishBtn.addEventListener('click', () => {
    if (!host.onPublishCourse) return;
    publishBtn.disabled = true;
    const prevText = publishBtn.textContent;
    publishBtn.textContent = 'Publishing…';
    statusEl.hidden = true;
    statusEl.classList.remove('is-error');
    void host
      .onPublishCourse({
        title: titleInput.value.trim(),
        author: authorInput.value.trim(),
        description: descInput.value.trim(),
        allowRemix: remixCheck.checked,
      })
      .then((course) => {
        statusEl.hidden = false;
        statusEl.textContent =
          serviceMode === 'remote'
            ? `Published live as #${course.shortCode}!`
            : `Published to your Local Board as #${course.shortCode} (ready to go online once connected to Cloudflare Pages).`;
        publishBtn.textContent = `Update #${course.shortCode}`;
        showPublishedLink(course.shortCode);
      })
      .catch((err) => {
        statusEl.hidden = false;
        statusEl.classList.add('is-error');
        statusEl.textContent = err instanceof Error ? err.message : 'Failed to publish course.';
        publishBtn.textContent = prevText;
      })
      .finally(() => {
        publishBtn.disabled = false;
      });
  });

  actions.append(publishBtn);
  sec.append(grid, remixRow, actions, statusEl, resultRow);
  return sec;
}

function buildImportBox(host: ModalHost): HTMLElement {
  const box = document.createElement('div');
  box.className = 'ed-import-box';

  const textarea = document.createElement('textarea');
  textarea.className = 'ed-textarea';
  textarea.rows = 3;
  textarea.placeholder = 'Paste #1001, ?course=1001, ?custom=... link, or KGA1_/KGA2_ blueprint code';

  const errEl = document.createElement('div');
  errEl.className = 'ed-import-error';
  errEl.hidden = true;

  const showError = (message: string) => {
    errEl.textContent = message;
    errEl.hidden = false;
  };

  const fileRow = document.createElement('div');
  fileRow.className = 'ed-file-import-row';
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,.kga,application/json';
  fileInput.hidden = true;
  const fileBtn = document.createElement('button');
  fileBtn.type = 'button';
  fileBtn.className = 'ed-btn ed-btn-secondary';
  fileBtn.textContent = 'Import Blueprint File';
  fileBtn.title = 'Open a portable .kga.json blueprint file';
  fileBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > MAX_BLUEPRINT_FILE_CHARS) {
      showError('That blueprint file is too large to import.');
      return;
    }
    const readPromise =
      typeof file.text === 'function'
        ? file.text()
        : new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
            reader.readAsText(file);
          });
    void readPromise
      .then((text) => {
        const parsed = parseBlueprintFile(text);
        if (!parsed.ok) {
          showError(parsed.error);
          return;
        }
        errEl.hidden = true;
        host.onLoadDoc(parsed.doc, {
          source: 'import',
          returnToBlueprints: true,
          targetLabel: `"${file.name}"`,
        });
      })
      .catch(() => showError('Could not read that blueprint file.'));
  });
  const fileHint = document.createElement('span');
  fileHint.className = 'ed-file-hint';
  fileHint.textContent = 'Portable .kga.json files exported from Field Architect';
  fileRow.append(fileInput, fileBtn, fileHint);

  const actions = document.createElement('div');
  actions.className = 'ed-import-actions';

  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.className = 'ed-btn ed-btn-teal';
  importBtn.textContent = 'Load Blueprint';
  importBtn.addEventListener('click', () => {
    const raw = textarea.value.trim();
    if (!raw) {
      showError('Paste a Course ID, share link, or code first.');
      return;
    }
    if (host.onImportCourseById && looksLikeCourseRef(raw)) {
      errEl.hidden = true;
      importBtn.disabled = true;
      importBtn.textContent = 'Loading…';
      void host
        .onImportCourseById(raw)
        .catch((err) => {
          showError(err instanceof Error ? err.message : 'Could not load community course.');
        })
        .finally(() => {
          importBtn.disabled = false;
          importBtn.textContent = 'Load Blueprint';
        });
      return;
    }
    const extracted = extractCustomParam(raw);
    const res = decodeCustomLevel(extracted);
    if (!res.ok) {
      showError(res.error || 'Could not decode blueprint.');
      return;
    }
    errEl.hidden = true;
    host.onLoadDoc(res.doc, {
      source: 'import',
      returnToBlueprints: true,
      targetLabel: `"${res.doc.name}"`,
    });
  });

  actions.appendChild(importBtn);
  box.append(textarea, fileRow, errEl, actions);
  return box;
}
