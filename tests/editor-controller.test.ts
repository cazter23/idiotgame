import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import {
  cloneCustomLevel,
  createBlankCustomLevel,
  getTriggerPadTargets,
  normalizeCustomLevel,
  type CustomItem,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import type { Sim } from '../src/sim/sim';
import { DocOps, type DocOpsContext } from '../src/editor/controller/doc-ops';
import { PublishFlow, type PublishFlowContext } from '../src/editor/controller/publish-flow';
import { StorageFlow, type StorageFlowContext } from '../src/editor/controller/storage-flow';
import { EditorHistory, MAX_HISTORY } from '../src/editor/editor-history';
import { getEditorItemAnchor } from '../src/editor/item-geometry';
import { BUILTIN_PREFABS } from '../src/editor/prefabs';
import type { EditorSelection } from '../src/editor/selection';
import { BlueprintStore, PrefabStore, type SavedBlueprint, type StorageError } from '../src/editor/storage';
import { renderPrefabFormModal, type ModalHost, type UnsavedDialogOptions } from '../src/editor/ui-modals';
import type { Renderer } from '../src/render/renderer';
import { FakeElement, withFakeDom, type FakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

// Dynamically import after CSS hooks are registered so ui.ts's CSS imports resolve cleanly.
const { LevelEditorController } = await import('../src/editor/editor');

class QuotaStorage implements Storage {
  private readonly map = new Map<string, string>();
  failQuota = false;

  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.failQuota) {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(key, String(value));
  }
}

function flatDoc(name = 'Controller Test', id?: string): CustomLevelDoc {
  const doc = createBlankCustomLevel(name);
  if (id) doc.id = id;
  doc.summitX = 6000;
  doc.surface = [
    { x: 0, y: 1200 },
    { x: 2000, y: 1200 },
    { x: 4000, y: 1200 },
    { x: 6000, y: 1200 },
  ];
  return normalizeCustomLevel(doc);
}

function withEditorDom<T>(fn: (dom: FakeDom, storage: QuotaStorage) => T): T {
  return withFakeDom((dom) => {
    const quotaStorage = new QuotaStorage();
    const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: quotaStorage, configurable: true, writable: true });

    const docAny = dom.document as unknown as Record<string, unknown>;
    const head = new FakeElement('head');
    docAny.head = head;
    docAny.createElementNS = (_ns: string, tag: string) => dom.document.createElement(tag);
    docAny.getElementById = (id: string) => {
      const find = (el: FakeElement): FakeElement | null => {
        if (el.id === id) return el;
        for (const c of el.children) {
          const hit = find(c);
          if (hit) return hit;
        }
        return null;
      };
      return find(head) ?? find(dom.document.body);
    };

    const winAny = dom.window as unknown as Record<string, unknown>;
    winAny.innerWidth = 1280;
    winAny.innerHeight = 720;

    const prevSvgEl = Object.getOwnPropertyDescriptor(globalThis, 'SVGElement');
    Object.defineProperty(globalThis, 'SVGElement', { value: FakeElement, configurable: true, writable: true });
    const prevSelectEl = Object.getOwnPropertyDescriptor(globalThis, 'HTMLSelectElement');
    Object.defineProperty(globalThis, 'HTMLSelectElement', { value: FakeElement, configurable: true, writable: true });

    const proto = FakeElement.prototype as unknown as Record<string, unknown>;
    const prevInsertBefore = proto.insertBefore;
    const prevOptionsDesc = Object.getOwnPropertyDescriptor(proto, 'options');
    const prevTagNameDesc = Object.getOwnPropertyDescriptor(proto, 'tagName');
    Object.defineProperty(proto, 'tagName', {
      get(this: FakeElement) {
        return this.tag.toUpperCase();
      },
      configurable: true,
    });
    Object.defineProperty(proto, 'options', {
      get(this: FakeElement) {
        return this.children;
      },
      configurable: true,
    });
    proto.insertBefore = function (this: FakeElement, child: FakeElement, ref: FakeElement | null) {
      child.remove();
      child.parentNode = this;
      if (!ref) {
        this.children.push(child);
        return child;
      }
      const idx = this.children.indexOf(ref);
      if (idx < 0) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    };
    const prevQS = proto.querySelector;
    const prevQSA = proto.querySelectorAll;
    const matchSimple = (el: FakeElement, selector: string): boolean => {
      return selector.split(',').some((raw) => {
        let s = raw.trim();
        if (!s) return false;
        const dataMatch = s.match(/\[data-([a-z0-9-]+)="([^"]*)"\]/i);
        if (dataMatch) {
          const key = dataMatch[1].replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
          if (el.dataset[key] !== dataMatch[2]) return false;
          s = s.replace(dataMatch[0], '');
        }
        const attrMatch = s.match(/\[([a-z0-9-]+)="([^"]*)"\]/i);
        if (attrMatch) {
          if (el.getAttribute(attrMatch[1]) !== attrMatch[2]) return false;
          s = s.replace(attrMatch[0], '');
        }
        const classes = s.match(/\.[a-zA-Z0-9_-]+/g) ?? [];
        for (const cls of classes) {
          if (!el.classList.contains(cls.slice(1))) return false;
          s = s.replace(cls, '');
        }
        const tag = s.trim();
        if (tag && el.tag !== tag) return false;
        return true;
      });
    };
    proto.querySelectorAll = function (this: FakeElement, selector: string) {
      const out: FakeElement[] = [];
      const walk = (el: FakeElement) => {
        for (const child of el.children) {
          if (matchSimple(child, selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    };
    proto.querySelector = function (this: FakeElement, selector: string) {
      const walk = (el: FakeElement): FakeElement | null => {
        for (const child of el.children) {
          if (matchSimple(child, selector)) return child;
          const hit = walk(child);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this);
    };

    try {
      return fn(dom, quotaStorage);
    } finally {
      if (prevInsertBefore === undefined) delete proto.insertBefore;
      else proto.insertBefore = prevInsertBefore;
      if (prevTagNameDesc) Object.defineProperty(proto, 'tagName', prevTagNameDesc);
      else delete proto.tagName;
      if (prevOptionsDesc) Object.defineProperty(proto, 'options', prevOptionsDesc);
      else delete proto.options;
      if (prevQS === undefined) delete proto.querySelector;
      else proto.querySelector = prevQS;
      if (prevQSA === undefined) delete proto.querySelectorAll;
      else proto.querySelectorAll = prevQSA;
      if (prevSvgEl) Object.defineProperty(globalThis, 'SVGElement', prevSvgEl);
      else delete (globalThis as { SVGElement?: unknown }).SVGElement;
      if (prevSelectEl) Object.defineProperty(globalThis, 'HTMLSelectElement', prevSelectEl);
      else delete (globalThis as { HTMLSelectElement?: unknown }).HTMLSelectElement;
      if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
}

function findFake(root: FakeElement, pred: (el: FakeElement) => boolean): FakeElement | null {
  if (pred(root)) return root;
  for (const child of root.children) {
    const found = findFake(child, pred);
    if (found) return found;
  }
  return null;
}

function makeFakeRenderer() {
  const canvas = document.createElement('canvas') as unknown as FakeElement;
  canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    right: 1280,
    bottom: 720,
    width: 1280,
    height: 720,
    x: 0,
    y: 0,
    toJSON() {},
  });
  let cam = { x: 1400, y: 1200, zoom: 0.5 };
  const renderer = {
    canvas,
    setEditorCamera(next: typeof cam | null) {
      if (next) cam = { ...next };
    },
    worldToScreen(wx: number, wy: number) {
      return { x: (wx - cam.x) * cam.zoom + 640, y: (wy - cam.y) * cam.zoom + 360 };
    },
    screenToWorld(sx: number, sy: number) {
      return { x: (sx - 640) / cam.zoom + cam.x, y: (sy - 360) / cam.zoom + cam.y };
    },
  };
  return { renderer: renderer as unknown as Renderer, worldToScreen: renderer.worldToScreen };
}

function makeEditor(initialDoc?: CustomLevelDoc) {
  const container = document.createElement('div') as unknown as FakeElement;
  document.body.appendChild(container as unknown as Node);
  const { renderer, worldToScreen } = makeFakeRenderer();
  const controller = new LevelEditorController(
    {
      container: container as unknown as HTMLElement,
      renderer,
      setPreviewSim: () => {},
      startPlaytest: () => {},
      stopPlaytest: () => {},
      onExit: () => {},
    },
    initialDoc,
    initialDoc ? { source: 'blueprint' } : undefined,
  );
  controller.frame();

  const svg = findFake(container, (el) => el.tag === 'svg' && (el.getAttribute('class') ?? '').includes('kga-editor-gizmos'))!;
  assert.ok(svg, 'gizmo svg overlay should be mounted');
  svg.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    right: 1280,
    bottom: 720,
    width: 1280,
    height: 720,
    x: 0,
    y: 0,
    toJSON() {},
  });

  const pointer = (
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    wx: number,
    wy: number,
    extra: Record<string, unknown> = {},
  ) => {
    const sp = worldToScreen(wx, wy);
    svg.trigger(type, {
      type,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
      clientX: sp.x,
      clientY: sp.y,
      shiftKey: false,
      altKey: false,
      ...extra,
    });
  };

  const activeTool = (): string | null => {
    const btn = findFake(container, (el) => Boolean(el.dataset.tool) && el.getAttribute('aria-pressed') === 'true');
    return btn?.dataset.tool ?? null;
  };

  const undoBtn = () => findFake(container, (el) => el.tag === 'button' && el.getAttribute('aria-label') === 'Undo')!;
  const modalOverlay = () => findFake(container, (el) => el.classList.contains('ed-modal-overlay'))!;
  const nameInput = () => findFake(container, (el) => el.tag === 'input' && el.classList.contains('ed-top-name'))!;

  return { container, controller, svg, pointer, activeTool, undoBtn, modalOverlay, nameInput };
}

function makeStorageFlowHarness(initial: CustomLevelDoc) {
  let doc = cloneCustomLevel(initial);
  const history = new EditorHistory();
  history.markSaved(doc);
  const toasts: string[] = [];
  const storageErrors: Array<{ error: StorageError; retry?: () => unknown }> = [];
  let unsavedDialog: UnsavedDialogOptions | null = null;
  let clearedChecks = 0;

  const ctx: StorageFlowContext = {
    destroyed: false,
    mode: 'edit',
    get doc() {
      return doc;
    },
    setDoc: (next) => {
      doc = next;
    },
    setIssues: () => {},
    history,
    bumpDocRevision: () => {},
    resetSelection: () => {},
    resetPlacementState: () => {},
    clearCheckResult: () => {
      clearedChecks++;
    },
    resetVerifyTainted: () => {},
    setMode: () => {},
    setHomeActive: () => {},
    setGizmosVisible: () => {},
    setHostEditingClass: () => {},
    openUnsavedDialog: (opts) => {
      unsavedDialog = opts;
    },
    openStorageError: (error, retry) => {
      storageErrors.push({ error, retry });
    },
    closeModal: () => {
      unsavedDialog = null;
    },
    openBlueprintsModal: () => {},
    showToast: (msg) => {
      toasts.push(msg);
    },
    cue: () => {},
    setCameraToDefault: () => {},
    applyEditorCamera: () => {},
    clearPendingRebuild: () => {},
    rebuildPreviewNow: () => {},
    buildPreviewSim: () => null,
    stopPlaytestPreview: () => {},
    syncAll: () => {},
    notifyOrientation: () => {},
    isDirty: () => history.isDirty(doc),
  };

  const flow = new StorageFlow(ctx);
  return {
    flow,
    history,
    getDoc: () => doc,
    getToasts: () => toasts,
    getStorageErrors: () => storageErrors,
    getUnsavedDialog: () => unsavedDialog,
    getClearedChecks: () => clearedChecks,
  };
}

test('StorageFlow save, save-as-new, rename, load, delete, dirty tracking, and quota recovery', () => {
  withEditorDom((_dom, storage) => {
    const startDoc = flatDoc('Original Peak', 'custom-orig');
    startDoc.verified = true;
    startDoc.clearTimeMs = 4200;
    const h = makeStorageFlowHarness(startDoc);

    // Save baseline blueprint.
    assert.equal(h.history.isDirty(h.getDoc()), false);
    h.flow.saveCurrentBlueprint();
    assert.equal(h.flow.blueprints.length, 1);
    assert.equal(h.flow.blueprints[0].id, 'custom-orig');
    assert.equal(h.history.isDirty(h.getDoc()), false);

    // Renaming marks dirty; saving updates the same slot and preserves certification.
    h.getDoc().name = 'Renamed Peak';
    assert.equal(h.history.isDirty(h.getDoc()), true);
    h.flow.saveCurrentBlueprint();
    assert.equal(h.flow.blueprints.length, 1);
    assert.equal(h.flow.blueprints[0].name, 'Renamed Peak');
    assert.equal(h.getDoc().verified, true);
    assert.equal(h.history.isDirty(h.getDoc()), false);

    // Save As New assigns a fresh ID, strips verified/clearTimeMs, clears check result,
    // and rebases history snapshots to the new ID.
    h.history.pushUndo(cloneCustomLevel(h.getDoc()));
    const clearedBefore = h.getClearedChecks();
    h.flow.saveAsNewBlueprint();
    const copyId = h.getDoc().id;
    assert.notEqual(copyId, 'custom-orig');
    assert.equal(h.flow.blueprints.length, 2);
    assert.equal(h.getDoc().verified, false);
    assert.equal(h.getDoc().clearTimeMs, undefined);
    assert.equal(h.getClearedChecks(), clearedBefore + 1);
    assert.equal(h.history.isDirty(h.getDoc()), false);
    const undoneAfterCopy = h.history.undo(h.getDoc());
    assert.ok(undoneAfterCopy);
    assert.equal(undoneAfterCopy.id, copyId);
    assert.equal(undoneAfterCopy.verified, false);
    assert.equal(undoneAfterCopy.clearTimeMs, undefined);

    // Loading another blueprint while dirty opens the unsaved dialog; Discard proceeds.
    h.getDoc().items.push({ id: 'b1', kind: 'bear', x: 1000 });
    assert.equal(h.history.isDirty(h.getDoc()), true);
    const origBp = h.flow.blueprints.find((bp) => bp.id === 'custom-orig')!;
    h.flow.requestLoadDoc(origBp.doc, { source: 'blueprint' });
    assert.ok(h.getUnsavedDialog(), 'dirty load should ask before discarding');
    h.getUnsavedDialog()!.onDiscard();
    assert.equal(h.getDoc().id, 'custom-orig');
    assert.equal(h.getDoc().verified, true);
    assert.equal(h.history.isDirty(h.getDoc()), false);

    // Importing a course assigns a fresh local ID and resets certification.
    h.flow.requestLoadDoc(origBp.doc, { source: 'import', origin: { title: 'Remote Peak', author: 'Sky' } });
    assert.notEqual(h.getDoc().id, 'custom-orig');
    assert.equal(h.getDoc().verified, false);
    assert.equal(h.getDoc().remixOf?.author, 'Sky');

    // Quota errors during save surface a quota storage error, keep doc dirty, and retry cleanly.
    h.getDoc().items.push({ id: 'q1', kind: 'goat', x: 1500 });
    assert.equal(h.history.isDirty(h.getDoc()), true);
    storage.failQuota = true;
    h.flow.saveCurrentBlueprint();
    assert.equal(h.getStorageErrors().length, 1);
    assert.equal(h.getStorageErrors()[0].error.code, 'quota');
    assert.equal(h.history.isDirty(h.getDoc()), true);

    // Quota errors during saveAsNewBlueprint also surface without switching active doc ID.
    const idBeforeFailedCopy = h.getDoc().id;
    h.flow.saveAsNewBlueprint();
    assert.equal(h.getStorageErrors().length, 2);
    assert.equal(h.getStorageErrors()[1].error.code, 'quota');
    assert.equal(h.getDoc().id, idBeforeFailedCopy);

    // Repeated autosave quota errors do not spam duplicate toasts.
    const toastCount = h.getToasts().length;
    h.flow.autosaveCurrent();
    h.flow.autosaveCurrent();
    assert.equal(h.getToasts().length, toastCount + 1);

    // Retrying after clearing quota succeeds and marks doc clean.
    storage.failQuota = false;
    const retryRes = h.getStorageErrors()[0].retry?.() as { ok: boolean } | undefined;
    assert.equal(retryRes?.ok, true);
    assert.equal(h.history.isDirty(h.getDoc()), false);

    // Delete write failure surfaces storage error and keeps blueprint; retry removes and marks dirty.
    const activeId = h.getDoc().id;
    storage.failQuota = true;
    assert.equal(h.flow.deleteBlueprint(activeId), false);
    assert.equal(h.getStorageErrors().length, 3);
    assert.equal(h.getStorageErrors()[2].error.code, 'quota');
    storage.failQuota = false;
    assert.equal(h.flow.deleteBlueprint(activeId), true);
    assert.equal(h.history.isDirty(h.getDoc()), true);
  });
});

test('undo/redo invariants across place, drag, no-op drag, cut, paste, sculpt, rename, reset, and history cap', () => {
  withEditorDom((dom) => {
    const start = flatDoc('Certified Run', 'custom-cert');
    start.verified = true;
    start.clearTimeMs = 5500;
    start.items = [
      { id: 'pad1', kind: 'triggerPad', x: 1000, width: 64, targetIds: ['bridge1', 'bear1'] },
      { id: 'bridge1', kind: 'crumbleBridge', x: 1300, width: 160 },
      { id: 'bear1', kind: 'bear', x: 1600 },
    ];
    const ed = makeEditor(start);
    try {
      // 1. Non-gameplay rename via topbar input pushes an undo entry and preserves certification.
      const nameEl = ed.nameInput();
      nameEl.value = 'Certified Run II';
      nameEl.trigger('input');
      nameEl.trigger('change');
      assert.equal(ed.controller.doc.name, 'Certified Run II');
      assert.equal(ed.controller.doc.verified, true);
      assert.equal(ed.controller.doc.clearTimeMs, 5500);
      assert.equal(ed.undoBtn().disabled, false);

      // 2. No-op drag (move bear1 right, then return to origin before releasing)
      // pushes NO phantom undo entry and restores verified/clearTimeMs.
      ed.controller.frame();
      const bearAnchor = getEditorItemAnchor(ed.controller.doc.items[2], ed.controller.doc.surface);
      ed.pointer('pointerdown', bearAnchor.x, bearAnchor.y);
      ed.pointer('pointermove', bearAnchor.x + 120, bearAnchor.y);
      assert.equal(ed.controller.doc.verified, false, 'mid-drag gameplay change invalidates certification');
      ed.pointer('pointermove', bearAnchor.x, bearAnchor.y);
      ed.pointer('pointerup', bearAnchor.x, bearAnchor.y);
      assert.equal(ed.controller.doc.items[2].x, 1600);
      assert.equal(ed.controller.doc.verified, true, 'no-op drag must restore certification');
      assert.equal(ed.controller.doc.clearTimeMs, 5500);
      // Confirm only the single rename entry is on the undo stack.
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.name, 'Certified Run');
      assert.equal(ed.undoBtn().disabled, true);
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, shiftKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.name, 'Certified Run II');

      // 3. Place item via Place tool + click SVG -> invalidates certification; Undo/Redo works.
      dom.dispatchWindow('keydown', { key: 'p', target: dom.document.body });
      ed.controller.frame();
      ed.pointer('pointerdown', 2100, 1200);
      ed.pointer('pointerup', 2100, 1200);
      assert.equal(ed.controller.doc.items.length, 4);
      assert.equal(ed.controller.doc.verified, false);
      const placedId = ed.controller.doc.items[3].id;

      // 4. Multi-step drag collapses into a single undo entry.
      // Deselect first so the bear's yOffset handle (6px above anchor at zoom 0.5) doesn't intercept body drag.
      dom.dispatchWindow('keydown', { key: 'v', target: dom.document.body });
      dom.dispatchWindow('keydown', { key: 'Escape', target: dom.document.body });
      ed.controller.frame();
      const placedAnchor = getEditorItemAnchor(ed.controller.doc.items[3], ed.controller.doc.surface);
      ed.pointer('pointerdown', placedAnchor.x, placedAnchor.y);
      ed.pointer('pointermove', placedAnchor.x + 60, placedAnchor.y);
      ed.pointer('pointermove', placedAnchor.x + 120, placedAnchor.y);
      ed.pointer('pointerup', placedAnchor.x + 120, placedAnchor.y);
      assert.equal(ed.controller.doc.items.find((it) => it.id === placedId)?.x, 2220);

      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.find((it) => it.id === placedId)?.x, 2100);
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, shiftKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.find((it) => it.id === placedId)?.x, 2220);

      // 5. Cut removes bridge1 and strips dangling triggerPad link; Undo restores both; Paste adds copy.
      ed.controller.frame();
      const bridgeAnchor = getEditorItemAnchor(ed.controller.doc.items[1], ed.controller.doc.surface);
      ed.pointer('pointerdown', bridgeAnchor.x, bridgeAnchor.y);
      ed.pointer('pointerup', bridgeAnchor.x, bridgeAnchor.y);
      dom.dispatchWindow('keydown', { key: 'x', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.some((it) => it.id === 'bridge1'), false);
      const padAfterCut = ed.controller.doc.items.find((it) => it.id === 'pad1');
      assert.ok(padAfterCut && padAfterCut.kind === 'triggerPad');
      assert.deepEqual(getTriggerPadTargets(padAfterCut), ['bear1']);

      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.some((it) => it.id === 'bridge1'), true);
      const padAfterUndo = ed.controller.doc.items.find((it) => it.id === 'pad1');
      assert.ok(padAfterUndo && padAfterUndo.kind === 'triggerPad');
      assert.deepEqual(getTriggerPadTargets(padAfterUndo), ['bridge1', 'bear1']);

      dom.dispatchWindow('keydown', { key: 'v', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.filter((it) => it.kind === 'crumbleBridge').length, 2);

      // 6. Terrain sculpt (click midpoint of segment 0->1 inserts node); Undo removes it.
      const nodesBefore = ed.controller.doc.surface.length;
      dom.dispatchWindow('keydown', { key: 't', target: dom.document.body });
      ed.controller.frame();
      ed.pointer('pointerdown', 1000, 1200);
      ed.pointer('pointerup', 1000, 1200);
      assert.equal(ed.controller.doc.surface.length, nodesBefore + 1);
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.surface.length, nodesBefore);

      // 7. Reset items & blank via Reset modal; Undo restores both.
      const openReset = () => {
        const btn = findFake(ed.container, (el) => el.tag === 'button' && el.getAttribute('aria-label') === 'Reset')!;
        btn.click();
      };
      const itemsBeforeReset = ed.controller.doc.items.length;
      openReset();
      const clearItemsBtn = findFake(ed.modalOverlay(), (el) => el.tag === 'button' && el.textContent.startsWith('Clear '))!;
      clearItemsBtn.click();
      assert.equal(ed.controller.doc.items.length, 0);
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.length, itemsBeforeReset);

      openReset();
      const resetAllBtn = findFake(ed.modalOverlay(), (el) => el.tag === 'button' && el.textContent.includes('Reset Everything'))!;
      resetAllBtn.click();
      assert.equal(ed.controller.doc.items.length, 0);
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.controller.doc.items.length, itemsBeforeReset);

      // 8. Undo all the way back restores original certified doc and disables Undo button.
      while (!ed.undoBtn().disabled) {
        dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      }
      assert.equal(ed.controller.doc.name, 'Certified Run');
      assert.equal(ed.controller.doc.verified, true);
      assert.equal(ed.controller.doc.clearTimeMs, 5500);

      // 9. History stack stays capped at MAX_HISTORY.
      for (let i = 0; i < MAX_HISTORY + 15; i++) {
        nameEl.value = `Step ${i}`;
        nameEl.trigger('input');
        nameEl.trigger('change');
      }
      let undos = 0;
      while (!ed.undoBtn().disabled && undos < MAX_HISTORY + 10) {
        dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
        undos++;
      }
      assert.equal(undos, MAX_HISTORY);
      assert.equal(ed.undoBtn().disabled, true);
    } finally {
      ed.controller.destroy();
      ed.container.remove();
    }
  });
});

test('PublishFlow invalidates and clears clearCheckResult on edits and rejects tainted verify wins', () => {
  withEditorDom(() => {
    let doc = flatDoc('Verify Doc', 'custom-verify');
    doc.verified = true;
    doc.clearTimeMs = 4000;
    const store = new BlueprintStore();
    const history = new EditorHistory();
    let mode: 'edit' | 'verify' = 'verify';
    const ctx: PublishFlowContext = {
      destroyed: false,
      get mode() {
        return mode;
      },
      get doc() {
        return doc;
      },
      setDoc: (next) => {
        doc = next;
      },
      issues: [],
      store,
      setBlueprints: () => {},
      setStorageAvailable: () => {},
      history,
      autosaveCurrent: () => ({ ok: true, value: doc }),
      persistCurrentBlueprint: () => ({ ok: true, value: {} as SavedBlueprint }),
      openStorageError: () => {},
      stopPlaytest: () => {
        mode = 'edit';
      },
      syncAll: () => {},
      showToast: () => {},
      cue: () => {},
      openShareModal: () => {},
    };
    const flow = new PublishFlow(ctx);

    // Tainted debug win marks clearCheckResult as failed and does not overwrite verified state.
    const taintedSim = { debug: { invincible: true, infiniteFaith: false, ignoreLures: false }, wonAt: 2500 } as unknown as Sim;
    flow.onSimEvents([{ type: 'win', seconds: 2.5 }], taintedSim);
    assert.deepEqual(flow.clearCheckResult, { passed: false });
    assert.equal(mode, 'edit');

    // invalidation clears both certification and clearCheckResult.
    flow.invalidateCertification();
    assert.equal(doc.verified, false);
    assert.equal(doc.clearTimeMs, undefined);
    assert.equal(flow.clearCheckResult, null);

    // Clean verify win certifies the doc and stores clearTimeMs.
    mode = 'verify';
    const cleanSim = { debug: { invincible: false, infiniteFaith: false, ignoreLures: false }, wonAt: 3100 } as unknown as Sim;
    flow.onSimEvents([{ type: 'win', seconds: 3.1 }], cleanSim);
    assert.equal(doc.verified, true);
    assert.equal(doc.clearTimeMs, 3100);
    assert.deepEqual(flow.clearCheckResult, { passed: true, clearTimeMs: 3100 });
  });
});

test('modal Escape and typing inside inputs block editor hotkeys and undo/delete shortcuts', () => {
  withEditorDom((dom) => {
    const start = flatDoc('Hotkey Guard');
    start.items = [{ id: 'b1', kind: 'bear', x: 1500 }];
    const ed = makeEditor(start);
    try {
      // Select b1 on canvas.
      const bearAnchor = getEditorItemAnchor(ed.controller.doc.items[0], ed.controller.doc.surface);
      ed.pointer('pointerdown', bearAnchor.x, bearAnchor.y);
      ed.pointer('pointerup', bearAnchor.x, bearAnchor.y);

      const input = ed.nameInput();
      const textarea = dom.document.createElement('textarea') as unknown as FakeElement;
      const select = dom.document.createElement('select') as unknown as FakeElement;
      const editable = dom.document.createElement('div') as unknown as FakeElement;
      editable.isContentEditable = true;
      ed.container.append(textarea, select, editable);

      // Typing tool hotkeys / Delete / Ctrl+Z inside any editable control never fires editor actions.
      for (const el of [input, textarea, select, editable]) {
        el.focus();
        for (const key of ['v', 't', 'p', 'r', 'x', 'Delete', 'Backspace']) {
          dom.dispatchWindow('keydown', { key, target: el });
        }
        dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: el });
        assert.equal(ed.activeTool(), 'select');
        assert.equal(ed.controller.doc.items.length, 1);
        el.blur();
      }

      // Outside inputs, single-key tool hotkeys switch tools normally.
      dom.dispatchWindow('keydown', { key: 't', target: dom.document.body });
      assert.equal(ed.activeTool(), 'terrain');
      dom.dispatchWindow('keydown', { key: 'r', target: dom.document.body });
      assert.equal(ed.activeTool(), 'repeat');
      dom.dispatchWindow('keydown', { key: 'p', target: dom.document.body });
      assert.equal(ed.activeTool(), 'place');

      // Open Help modal via '?'; shortcuts inside/outside modal must not fire.
      dom.dispatchWindow('keydown', { key: '?', target: dom.document.body });
      assert.equal(ed.modalOverlay().hidden, false);
      dom.dispatchWindow('keydown', { key: 'v', target: dom.document.body });
      dom.dispatchWindow('keydown', { key: 'Delete', target: dom.document.body });
      dom.dispatchWindow('keydown', { key: 'z', ctrlKey: true, target: dom.document.body });
      assert.equal(ed.activeTool(), 'place', 'modal must block tool hotkeys');
      assert.equal(ed.controller.doc.items.length, 1, 'modal must block Delete');

      // Escape closes modal without resetting tool or erasing selection.
      dom.dispatchWindow('keydown', { key: 'Escape', target: dom.document.body });
      assert.equal(ed.modalOverlay().hidden, true);
      assert.equal(ed.activeTool(), 'place', 'modal Escape must not reset tool');
      assert.equal(ed.controller.doc.items.length, 1);

      // Inside a modal text input (Import modal), first Escape blurs, second closes modal.
      dom.dispatchWindow('keydown', { key: '?', target: dom.document.body });
      const modalInput = dom.document.createElement('input') as unknown as FakeElement;
      const modalCard = findFake(ed.modalOverlay(), (el) => el.classList.contains('ed-modal-card'))!;
      modalCard.appendChild(modalInput);
      modalInput.focus();
      dom.dispatchWindow('keydown', { key: 'Escape', target: modalInput });
      assert.equal(dom.document.activeElement, null, 'first Escape blurs modal input');
      assert.equal(ed.modalOverlay().hidden, false, 'first Escape keeps modal open');
      dom.dispatchWindow('keydown', { key: 'Escape', target: dom.document.body });
      assert.equal(ed.modalOverlay().hidden, true, 'second Escape closes modal');
      assert.equal(ed.activeTool(), 'place');
    } finally {
      ed.controller.destroy();
      ed.container.remove();
    }
  });
});

test('Save Selection as Prefab modal validates input, saves/remaps links, renames, and guards built-ins', () => {
  withEditorDom((dom) => {
    const doc = flatDoc('Prefab Workshop');
    doc.items = [
      { id: 'pad', kind: 'triggerPad', x: 1000, width: 64, targetId: 'bridge' },
      { id: 'bridge', kind: 'crumbleBridge', x: 1200, width: 160 },
      { id: 'lone', kind: 'prop', x: 2400, propKind: 'cairn' },
    ];

    const modalCard = dom.document.createElement('div') as unknown as FakeElement;
    modalCard.className = 'ed-modal-card';
    let savedArgs: { name: string; includeTerrain: boolean } | null = null;
    let closedCount = 0;
    const host = {
      modalCard: modalCard as unknown as HTMLDivElement,
      beginModal: () => {
        modalCard.textContent = '';
      },
      closeModal: () => {
        closedCount++;
        modalCard.textContent = '';
      },
      cancelModal: () => {},
      isUnsavedModalActive: () => false,
      openBlueprintsModal: () => {},
      openDeleteBlueprintDialog: () => {},
      showToast: () => {},
      getDoc: () => doc,
      getBlueprints: () => [],
      getAutosaveSnapshots: () => [],
      getStorageAvailable: () => true,
      getIssues: () => [],
      getClearCheckResult: () => null,
      onLoadDoc: () => {},
      onDeleteBlueprint: () => {},
      onStartVerify: () => {},
      onResetLevel: () => {},
      onStartOrientation: () => {},
      onSavePrefab: (name: string, includeTerrain: boolean) => {
        savedArgs = { name, includeTerrain };
      },
    } as ModalHost;

    renderPrefabFormModal(host, 'save');
    const input = findFake(modalCard, (el) => el.tag === 'input' && el.classList.contains('ed-input'))!;
    const checkbox = findFake(modalCard, (el) => el.tag === 'input' && el.classList.contains('ed-checkbox'))!;
    input.value = '   ';
    input.trigger('keydown', { key: 'Enter' });
    assert.equal(savedArgs, null, 'whitespace-only prefab name must not save');
    assert.equal(closedCount, 0);

    input.value = 'Trap Combo';
    checkbox.checked = true;
    input.trigger('keydown', { key: 'Enter' });
    assert.deepEqual(savedArgs, { name: 'Trap Combo', includeTerrain: true });
    assert.equal(closedCount, 1);

    // End-to-end save/place/rename/delete via DocOps + PrefabStore.
    const ctx: DocOpsContext = {
      destroyed: false,
      mode: 'edit',
      doc,
      selection: { kind: 'items', ids: ['pad', 'bridge'] } as EditorSelection,
      tool: 'select',
      mutate: (fn) => fn(doc),
      syncAll: () => {},
      clampSelection: () => {},
      notifyOrientation: () => {},
      toast: () => {},
      cue: () => {},
      noteRecentKind: () => {},
      openStorageError: () => {},
      resetCameraToDefault: () => {},
      cameraX: 0,
      clearCheckResult: () => {},
    };
    const ops = new DocOps(ctx);
    ops.saveSelectionAsPrefab('Trap Combo', true);
    const customPrefabs = new PrefabStore().list();
    assert.equal(customPrefabs.length, 1);
    assert.equal(customPrefabs[0].name, 'Trap Combo');
    assert.ok(customPrefabs[0].terrain && customPrefabs[0].terrain.nodes.length >= 2);

    // Placing the prefab remaps internal pad->bridge link to fresh IDs.
    ops.selectPrefabForPlacement(customPrefabs[0].id);
    ops.placeItemAt('bear', 3500, 1200);
    const placedPads = doc.items.filter((it) => it.kind === 'triggerPad' && it.id !== 'pad') as Array<
      Extract<CustomItem, { kind: 'triggerPad' }>
    >;
    assert.equal(placedPads.length, 1);
    const remappedTargets = getTriggerPadTargets(placedPads[0]);
    assert.equal(remappedTargets.length, 1);
    assert.notEqual(remappedTargets[0], 'bridge');
    assert.ok(doc.items.some((it) => it.id === remappedTargets[0] && it.kind === 'crumbleBridge'));

    // Rename and delete custom prefab; deleting built-in prefab is blocked.
    ops.renamePrefab(customPrefabs[0].id, 'Trap Combo v2');
    assert.equal(new PrefabStore().list()[0].name, 'Trap Combo v2');
    const builtinId = BUILTIN_PREFABS[0].id;
    ops.deletePrefab(builtinId);
    assert.ok(ops.prefabs.some((p) => p.id === builtinId));
    ops.deletePrefab(customPrefabs[0].id);
    assert.equal(new PrefabStore().list().length, 0);
  });
});
