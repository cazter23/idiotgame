import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setCommunityServiceForTests } from '../src/community/api';
import type { CommunityCourseDetail, CommunityService } from '../src/community/types';
import {
  ALL_CUSTOM_ITEM_KINDS,
  GROUND_Y_OFFSET_ITEM_KIND_SET,
  getRegisteredItemSpan,
} from '../src/sim/custom-registry';
import {
  CUSTOM_LIMITS,
  cloneCustomLevel,
  createBlankCustomLevel,
  getTriggerPadTargets,
  normalizeCustomLevel,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
} from '../src/sim/custom-level';
import { DocOps, type DocOpsContext } from '../src/editor/controller/doc-ops';
import { PublishFlow, type PublishFlowContext } from '../src/editor/controller/publish-flow';
import type { EditorHistory } from '../src/editor/editor-history';
import { getCatalogEntry } from '../src/editor/catalog';
import { getEditorItemSpan, getGhostWarning } from '../src/editor/item-geometry';
import { handleModalKeyDown } from '../src/editor/modal-keyboard';
import { applyItemAnchorY, makeIdGenerator, nudgeNodes } from '../src/editor/operations';
import { instantiatePrefab } from '../src/editor/prefabs';
import {
  BlueprintStore,
  MAX_AUTOSAVE_SNAPSHOTS,
  type SavedBlueprint,
  type StorageResult,
} from '../src/editor/storage';
import { EditorContextToolbar } from '../src/editor/ui/context-toolbar';
import { renderPrefabFormModal, type ModalHost } from '../src/editor/ui-modals';
import { escapeHtml } from '../src/editor/utils';
import { withFakeDom, type FakeElement } from './fake-dom';

function flatDoc(name = 'Wave 1 Test'): CustomLevelDoc {
  const doc = createBlankCustomLevel(name);
  doc.summitX = 8000;
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 4000, y: 3000 },
    { x: 8000, y: 3000 },
  ];
  return doc;
}

function findFake(root: FakeElement, pred: (el: FakeElement) => boolean): FakeElement | null {
  if (pred(root)) return root;
  for (const child of root.children) {
    const found = findFake(child, pred);
    if (found) return found;
  }
  return null;
}

function makeDocOpsContext(doc: CustomLevelDoc, selection = { kind: 'none' } as DocOpsContext['selection']): DocOpsContext {
  return {
    destroyed: false,
    mode: 'edit',
    doc,
    selection,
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
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

interface PublishHarness {
  flow: PublishFlow;
  docRef: { current: CustomLevelDoc };
  flags: { destroyed: boolean; revision: number };
  counts: {
    markPublished: number;
    markSaved: number;
    setBlueprints: number;
    setDoc: number;
    autosave: number;
    showToast: number;
    cue: number;
    syncAll: number;
    markPublishedArgs: Array<{ id: string; courseId: string; shortCode: string }>;
  };
}

function makePublishHarness(initialDoc: CustomLevelDoc, servicePromise: Promise<CommunityCourseDetail>): PublishHarness {
  const docRef = { current: initialDoc };
  const flags = { destroyed: false, revision: 1 };
  const counts: PublishHarness['counts'] = {
    markPublished: 0,
    markSaved: 0,
    setBlueprints: 0,
    setDoc: 0,
    autosave: 0,
    showToast: 0,
    cue: 0,
    syncAll: 0,
    markPublishedArgs: [],
  };
  const store = {
    save: () => ({
      ok: true as const,
      value: {
        id: docRef.current.id,
        name: docRef.current.name,
        theme: docRef.current.theme,
        updatedAt: Date.now(),
        verified: Boolean(docRef.current.verified),
        doc: cloneCustomLevel(docRef.current),
      } satisfies SavedBlueprint,
    }),
    list: () => [],
    markPublished: (id: string, courseId: string, shortCode: string) => {
      counts.markPublished += 1;
      counts.markPublishedArgs.push({ id, courseId, shortCode });
      return { ok: true as const, value: undefined };
    },
    isStorageAvailable: () => true,
  };
  const history = {
    markSaved: () => {
      counts.markSaved += 1;
    },
  };
  const ctx: PublishFlowContext = {
    get destroyed() {
      return flags.destroyed;
    },
    mode: 'edit',
    get doc() {
      return docRef.current;
    },
    docRevision: () => flags.revision,
    setDoc: (doc) => {
      counts.setDoc += 1;
      docRef.current = doc;
    },
    issues: [],
    store: store as unknown as BlueprintStore,
    setBlueprints: () => {
      counts.setBlueprints += 1;
    },
    setStorageAvailable: () => {},
    history: history as unknown as EditorHistory,
    autosaveCurrent: () => {
      counts.autosave += 1;
      return { ok: true, value: docRef.current } satisfies StorageResult<CustomLevelDoc>;
    },
    persistCurrentBlueprint: () => ({ ok: true, value: {} as SavedBlueprint }),
    openStorageError: () => {},
    stopPlaytest: () => {},
    syncAll: () => {
      counts.syncAll += 1;
    },
    showToast: () => {
      counts.showToast += 1;
    },
    cue: () => {
      counts.cue += 1;
    },
    openShareModal: () => {},
  };
  setCommunityServiceForTests({
    async publishCourse() {
      return servicePromise;
    },
  } as unknown as CommunityService);
  return { flow: new PublishFlow(ctx), docRef, flags, counts };
}

function verifiedDoc(name: string, id: string): CustomLevelDoc {
  const doc = normalizeCustomLevel(flatDoc(name));
  doc.id = id;
  doc.verified = true;
  doc.clearTimeMs = 5400;
  return doc;
}

const PUBLISH_OPTS = { title: 'Peak', author: 'Tester', description: 'Desc', allowRemix: true };

test('modal keyboard handling lets Enter reach prefab form input while blocking global shortcuts outside the modal', () => {
  withFakeDom((dom) => {
    let saved: { name: string; includeTerrain: boolean } | null = null;
    let closed = 0;
    const modalCard = dom.document.createElement('div') as unknown as FakeElement;
    modalCard.className = 'ed-modal-card';
    const host = {
      modalCard: modalCard as unknown as HTMLDivElement,
      beginModal: () => {
        modalCard.textContent = '';
      },
      closeModal: () => {
        closed += 1;
        modalCard.textContent = '';
      },
      cancelModal: () => {},
      isUnsavedModalActive: () => false,
      openBlueprintsModal: () => {},
      openDeleteBlueprintDialog: () => {},
      showToast: () => {},
      getDoc: () => undefined,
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
        saved = { name, includeTerrain };
      },
    } as ModalHost;

    dom.window.addEventListener(
      'keydown',
      (event) => {
        handleModalKeyDown(
          event as unknown as KeyboardEvent,
          modalCard as unknown as HTMLElement,
          () => {
            closed += 1;
          },
        );
      },
      true,
    );

    renderPrefabFormModal(host, 'save');
    const input = findFake(modalCard, (el) => el.tag === 'input' && el.classList.contains('ed-input'));
    assert.ok(input, 'prefab modal input rendered');
    input.value = 'Bearly Legal';

    // A global capture listener registered after the modal guard should still see
    // events that target modal controls (so the modal can handle Enter).
    let globalSawEnter = false;
    dom.window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter') globalSawEnter = true;
      },
      true,
    );

    dom.dispatchWindow('keydown', { key: 'Enter', target: input });
    assert.deepEqual(saved, { name: 'Bearly Legal', includeTerrain: false });
    assert.equal(closed, 1);
    assert.equal(globalSawEnter, true);

    // Outside-modal events are still swallowed before global shortcut listeners run.
    let globalSawP = false;
    dom.window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'p') globalSawP = true;
      },
      true,
    );
    dom.dispatchWindow('keydown', { key: 'p', target: dom.document.body });
    assert.equal(globalSawP, false);
  });
});

test('publish flow ignores completion after document switch or destroy', async () => {
  try {
    const original = deferred<CommunityCourseDetail>();
    const docA = verifiedDoc('Course A', 'custom-a');
    const harnessA = makePublishHarness(docA, original.promise);
    const publishingA = harnessA.flow.publishCurrentCourse(PUBLISH_OPTS);
    const baselineA = { ...harnessA.counts };
    harnessA.docRef.current = verifiedDoc('Course B', 'custom-b');
    const published: CommunityCourseDetail = {
      id: 'course-1',
      shortCode: '1234',
    } as CommunityCourseDetail;
    original.resolve(published);
    const resultA = await publishingA;
    assert.equal(resultA, published);
    assert.equal(harnessA.counts.markPublished, 0, 'must not tag the new document');
    assert.equal(harnessA.counts.markSaved, baselineA.markSaved);
    assert.equal(harnessA.counts.setBlueprints, baselineA.setBlueprints);
    assert.equal(harnessA.counts.showToast, baselineA.showToast);
    assert.equal(harnessA.counts.cue, baselineA.cue);
    assert.equal(harnessA.counts.syncAll, baselineA.syncAll);

    const second = deferred<CommunityCourseDetail>();
    const docC = verifiedDoc('Course C', 'custom-c');
    const harnessC = makePublishHarness(docC, second.promise);
    const publishingC = harnessC.flow.publishCurrentCourse(PUBLISH_OPTS);
    const baselineC = { ...harnessC.counts };
    harnessC.flags.destroyed = true;
    second.resolve(published);
    const resultC = await publishingC;
    assert.equal(resultC, published);
    assert.equal(harnessC.counts.markPublished, 0);
    assert.equal(harnessC.counts.markSaved, baselineC.markSaved);
    assert.equal(harnessC.counts.setBlueprints, baselineC.setBlueprints);
    assert.equal(harnessC.counts.showToast, baselineC.showToast);
    assert.equal(harnessC.counts.cue, baselineC.cue);
    assert.equal(harnessC.counts.syncAll, baselineC.syncAll);

    // Normal completion still links and announces the published course.
    const third = deferred<CommunityCourseDetail>();
    const docD = verifiedDoc('Course D', 'custom-d');
    const harnessD = makePublishHarness(docD, third.promise);
    const publishingD = harnessD.flow.publishCurrentCourse(PUBLISH_OPTS);
    third.resolve(published);
    await publishingD;
    assert.equal(harnessD.counts.markPublished, 1);
    assert.equal(harnessD.counts.markPublishedArgs[0]?.id, 'custom-d');
  } finally {
    setCommunityServiceForTests(null);
  }
});

test('publish flow rejects concurrent reentrant publish calls until the first settles', async () => {
  try {
    const first = deferred<CommunityCourseDetail>();
    const doc = verifiedDoc('Reentrant Course', 'custom-reent');
    const harness = makePublishHarness(doc, first.promise);
    const inFlight = harness.flow.publishCurrentCourse(PUBLISH_OPTS);
    await assert.rejects(() => harness.flow.publishCurrentCourse(PUBLISH_OPTS), /already in progress/i);
    const published = { id: 'course-r', shortCode: '9001' } as CommunityCourseDetail;
    first.resolve(published);
    assert.equal(await inFlight, published);
    assert.equal(harness.counts.markPublished, 1);

    // After settling, a subsequent publish succeeds cleanly.
    const second = deferred<CommunityCourseDetail>();
    setCommunityServiceForTests({
      async publishCourse() {
        return second.promise;
      },
    } as unknown as CommunityService);
    const retry = harness.flow.publishCurrentCourse(PUBLISH_OPTS);
    second.resolve(published);
    assert.equal(await retry, published);
    assert.equal(harness.counts.markPublished, 2);
  } finally {
    setCommunityServiceForTests(null);
  }
});

test('getEditorItemSpan matches the sim registry for every kind including beehive and soulTube', () => {
  const kinds = [...ALL_CUSTOM_ITEM_KINDS];
  assert.ok(kinds.includes('beehive' as CustomItemKind));
  assert.ok(kinds.includes('soulTube' as CustomItemKind));
  for (const kind of kinds) {
    const item = getCatalogEntry(kind).create(`wave_${kind}`, 1234, -80);
    assert.deepEqual(getEditorItemSpan(item), getRegisteredItemSpan(item), `span mismatch for ${kind}`);
  }
  const beehive: CustomItem = { id: 'bee', kind: 'beehive', x: 1000, height: 120 };
  assert.deepEqual(getEditorItemSpan(beehive), { x1: 974, x2: 1026 });
  const tube: CustomItem = {
    id: 'tube',
    kind: 'soulTube',
    x: 1000,
    rejectOffsetX: -220,
    expressOffsetX: 320,
  };
  assert.deepEqual(getEditorItemSpan(tube), getRegisteredItemSpan(tube));
  assert.ok(getEditorItemSpan(tube).x1 < 1000 && getEditorItemSpan(tube).x2 > 1000);
});

test('applyItemAnchorY uses the registry ground-offset kind set', () => {
  const doc = flatDoc();
  doc.surface = [
    { x: 0, y: 3000 },
    { x: 4000, y: 3000 },
  ];
  for (const kind of GROUND_Y_OFFSET_ITEM_KIND_SET) {
    const item = getCatalogEntry(kind).create(`g_${kind}`, 2000, undefined);
    applyItemAnchorY(item, doc.surface, 2800, null);
    assert.equal(typeof (item as { yOffset?: number }).yOffset, 'number', `${kind} should accept a yOffset`);
  }
});

test('cutSelection strips dangling trigger links from remaining pads', () => {
  withFakeDom(() => {
    const doc = flatDoc('Cut Links');
    doc.items = [
      { id: 'pad', kind: 'triggerPad', x: 1200, width: 64, targetIds: ['bridge', 'stamp'] },
      { id: 'bridge', kind: 'crumbleBridge', x: 1400, width: 200 },
      { id: 'stamp', kind: 'rubberStamp', x: 1800 },
    ];
    const ctx = makeDocOpsContext(doc, { kind: 'item', id: 'bridge' });
    const ops = new DocOps(ctx);
    ops.cutSelection();
    assert.equal(doc.items.some((it) => it.id === 'bridge'), false);
    const pad = doc.items.find((it) => it.id === 'pad');
    assert.ok(pad && pad.kind === 'triggerPad');
    assert.deepEqual(getTriggerPadTargets(pad), ['stamp']);
    assert.equal(pad.targetId, 'stamp');
    assert.equal(pad.targetIds, undefined);
    assert.equal(ops.hasClipboard, true);
  });
});

test('clipboard capture and paste preview deep-clone triggerPad targetIds', () => {
  withFakeDom(() => {
    const doc = flatDoc('Clipboard Clone');
    doc.items = [
      { id: 'pad', kind: 'triggerPad', x: 1200, width: 64, targetIds: ['a', 'b'] },
      { id: 'a', kind: 'geyser', x: 1500 },
      { id: 'b', kind: 'crumbleBridge', x: 1900, width: 200 },
    ];
    const ctx = makeDocOpsContext(doc, { kind: 'item', id: 'pad' });
    const ops = new DocOps(ctx);
    ops.copySelection();
    const clip = (ops as unknown as { clipboard: { items: CustomItem[] } | null }).clipboard;
    assert.ok(clip);
    const clipPad = clip.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>;
    assert.deepEqual(clipPad.targetIds, ['a', 'b']);

    const origPad = doc.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>;
    origPad.targetIds!.push('c');
    assert.deepEqual(clipPad.targetIds, ['a', 'b'], 'clipboard must not alias source document');

    ops.startPastePreview();
    const preview = ops.pastePreview;
    assert.ok(preview);
    const previewPad = preview.items[0] as Extract<CustomItem, { kind: 'triggerPad' }>;
    previewPad.targetIds!.push('z');
    assert.deepEqual(clipPad.targetIds, ['a', 'b'], 'preview must not alias clipboard');

    ops.pasteClipboardAt(3000);
    const pasted = doc.items.filter((it) => it.kind === 'triggerPad').at(-1) as
      | Extract<CustomItem, { kind: 'triggerPad' }>
      | undefined;
    assert.ok(pasted);
    pasted.targetIds?.push('q');
    assert.deepEqual(clipPad.targetIds, ['a', 'b'], 'pasted pad must not alias clipboard');
  });
});

test('instantiatePrefab slices to available room before remapping trigger links', () => {
  const doc = flatDoc('Prefab Truncate');
  doc.items = Array.from({ length: CUSTOM_LIMITS.maxItems - 1 }, (_, i) => ({
    id: `prop_${i}`,
    kind: 'prop' as const,
    x: 100 + i * 10,
    propKind: 'cairn' as const,
  }));
  const prefab = {
    id: 'prefab-cut',
    name: 'Cut Prefab',
    items: [
      { id: 'pad', kind: 'triggerPad' as const, x: 0, width: 64, targetId: 'target' },
      { id: 'target', kind: 'geyser' as const, x: 160 },
    ],
  };
  const placement = instantiatePrefab(prefab, doc, 3000, makeIdGenerator(doc));
  assert.equal(placement.items.length, 1);
  assert.equal(placement.skippedItems, 1);
  const pad = placement.items[0];
  assert.equal(pad.kind, 'triggerPad');
  assert.deepEqual(getTriggerPadTargets(pad), [], 'truncated pad must not keep dangling target');
});

test('vertical nudgeNodes keeps close terrain node X positions unchanged', () => {
  const doc = flatDoc('Vertical Nudge');
  doc.surface = [
    { x: 80, y: 3000 },
    { x: 100, y: 3000 },
    { x: 110, y: 3000 },
    { x: 500, y: 3000 },
    { x: 8000, y: 3000 },
  ];
  nudgeNodes(doc, [1, 2], 0, 40);
  assert.equal(doc.surface[1].x, 100);
  assert.equal(doc.surface[2].x, 110);
  assert.equal(doc.surface[1].y, 3040);
  assert.equal(doc.surface[2].y, 3040);
});

test('writeRawSnapshots retries down to a 1-snapshot history on quota errors', () => {
  class QuotaMemoryStorage implements Storage {
    private readonly map = new Map<string, string>();
    quotaLimitForKey: { match: string; maxChars: number } | null = null;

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
      if (
        this.quotaLimitForKey &&
        key.includes(this.quotaLimitForKey.match) &&
        value.length > this.quotaLimitForKey.maxChars
      ) {
        const err = new Error('quota');
        err.name = 'QuotaExceededError';
        throw err;
      }
      this.map.set(key, value);
    }
  }

  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const mem = new QuotaMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true, writable: true });
  try {
    const store = new BlueprintStore();
    const prevDoc = normalizeCustomLevel(flatDoc('Long ' + 'A'.repeat(1200)));
    prevDoc.id = 'custom-quota';
    const nextDoc = normalizeCustomLevel(flatDoc('Next ' + 'B'.repeat(1200)));
    nextDoc.id = 'custom-quota';
    mem.setItem('kga:custom-autosave:v1', JSON.stringify(prevDoc));

    const seeded = Array.from({ length: MAX_AUTOSAVE_SNAPSHOTS }, (_, i) => {
      const doc = cloneCustomLevel(prevDoc);
      doc.name = `Seeded ${i} ${'S'.repeat(1200)}`;
      return { id: `seeded-${i}`, savedAt: 10 + i, doc };
    });
    mem.setItem('kga:custom-autosave-history:v1', JSON.stringify(seeded));

    const newEntry = { id: 'snap-new', savedAt: Date.now(), doc: prevDoc };
    const entries = [newEntry, ...seeded].slice(0, MAX_AUTOSAVE_SNAPSHOTS);
    const len1 = JSON.stringify([entries[0]]).length;
    const len3 = JSON.stringify(entries.slice(0, 3)).length;
    assert.ok(len1 < len3);
    mem.quotaLimitForKey = {
      match: 'autosave-history',
      maxChars: Math.floor((len1 + len3) / 2),
    };

    const res = store.saveAutosave(nextDoc);
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.warning, undefined, '1-snapshot fallback should succeed');
    const snapshots = store.listAutosaveSnapshots();
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].doc.id, 'custom-quota');
    assert.equal(snapshots[0].doc.name, prevDoc.name);
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test('escapeHtml also escapes single quotes', () => {
  assert.equal(
    escapeHtml(`<a title="x" data-y='z'>&`),
    '&lt;a title=&quot;x&quot; data-y=&#39;z&#39;&gt;&amp;',
  );
});

test('handleModalKeyDown guards non-Node event targets without throwing', () => {
  withFakeDom((dom) => {
    const modalCard = dom.document.createElement('div') as unknown as FakeElement;
    let stopped = false;
    let containsCalled = false;
    const origContains = modalCard.contains.bind(modalCard);
    modalCard.contains = (node) => {
      containsCalled = true;
      return origContains(node);
    };
    assert.doesNotThrow(() => {
      handleModalKeyDown(
        {
          key: 'a',
          target: dom.window as unknown as EventTarget,
          preventDefault() {},
          stopImmediatePropagation() {
            stopped = true;
          },
        } as unknown as KeyboardEvent,
        modalCard as unknown as HTMLElement,
        () => {},
      );
    });
    assert.equal(containsCalled, false);
    assert.equal(stopped, true);
  });
});

test('EditorContextToolbar Focus button tracks updated coordinates after drag/nudge', () => {
  withFakeDom((dom) => {
    const focused: number[] = [];
    const toolbar = new EditorContextToolbar({
      onFocusX: (x) => focused.push(x),
      onDuplicateItem: () => {},
      onDeleteItem: () => {},
      onMutate: () => {},
      canShow: () => true,
    });
    const fakeEl = toolbar.element as unknown as FakeElement;
    // FakeElement.innerHTML does not parse markup, so stub querySelector to supply the Focus button.
    let activeFocusBtn: FakeElement | null = null;
    let focusBindCount = 0;
    const stubbedEl = fakeEl as unknown as {
      querySelector: (selector: string) => FakeElement | null;
    };
    const origQuery = stubbedEl.querySelector.bind(fakeEl);
    stubbedEl.querySelector = (selector: string) => {
      if (selector === '[data-act="focus"]') {
        focusBindCount += 1;
        activeFocusBtn = dom.document.createElement('button') as unknown as FakeElement;
        return activeFocusBtn;
      }
      return origQuery(selector);
    };

    // Single item dragged from 1000 to 1650 (same selection signature, no DOM rebuild).
    const doc = flatDoc('Toolbar Focus');
    doc.items = [
      { id: 'b1', kind: 'bear', x: 1000 },
      { id: 'b2', kind: 'bear', x: 1200 },
    ];
    const baseState = {
      doc,
      tool: 'select' as const,
      selection: { kind: 'item' as const, id: 'b1' },
    } as Parameters<EditorContextToolbar['update']>[0];
    toolbar.update(baseState);
    assert.equal(focusBindCount, 1);
    doc.items[0] = { ...doc.items[0], x: 1650 };
    toolbar.update({ ...baseState, doc });
    assert.equal(focusBindCount, 1, 'dragging must not rebind the Focus button');
    activeFocusBtn!.trigger('click');

    // Multi-item selection nudged together.
    const multiState = {
      doc,
      tool: 'select' as const,
      selection: { kind: 'items' as const, ids: ['b1', 'b2'] },
    } as Parameters<EditorContextToolbar['update']>[0];
    toolbar.update(multiState);
    assert.equal(focusBindCount, 2);
    doc.items[0] = { ...doc.items[0], x: 2000 };
    doc.items[1] = { ...doc.items[1], x: 2400 };
    toolbar.update({ ...multiState, doc });
    assert.equal(focusBindCount, 2);
    activeFocusBtn!.trigger('click');

    // Terrain node moved from 4000 to 4300.
    const nodeState = {
      doc,
      tool: 'terrain' as const,
      selection: { kind: 'node' as const, index: 1 },
    } as Parameters<EditorContextToolbar['update']>[0];
    toolbar.update(nodeState);
    assert.equal(focusBindCount, 3);
    doc.surface[1] = { x: 4300, y: 3000 };
    toolbar.update({ ...nodeState, doc });
    assert.equal(focusBindCount, 3);
    activeFocusBtn!.trigger('click');

    // Summit moved from 8000 to 8600.
    const summitState = {
      doc,
      tool: 'select' as const,
      selection: { kind: 'summit' as const },
    } as Parameters<EditorContextToolbar['update']>[0];
    toolbar.update(summitState);
    assert.equal(focusBindCount, 4);
    doc.summitX = 8600;
    toolbar.update({ ...summitState, doc });
    assert.equal(focusBindCount, 4);
    activeFocusBtn!.trigger('click');

    assert.deepEqual(focused, [1650, 2200, 4300, 8600]);
  });
});

test('getGhostWarning uses validationSpan for storm and soulTube boundary checks', () => {
  const doc = flatDoc('Ghost Warning');
  // Base camp clearance is CUSTOM_LIMITS.minClearanceFromStart.
  const startEdge = CUSTOM_LIMITS.minClearanceFromStart;
  const stormAtStart: CustomItem = { id: 'st1', kind: 'storm', x: startEdge };
  assert.equal(getGhostWarning(stormAtStart, doc), null, 'storm at exact clearance matches validation');
  const stormInside: CustomItem = { id: 'st2', kind: 'storm', x: startEdge - 1 };
  assert.equal(getGhostWarning(stormInside, doc), 'BASE CAMP ZONE');

  // soulTube visual span extends by rejectOffsetX/expressOffsetX, but validation checks item.x.
  const tubeAtStart: CustomItem = {
    id: 'tu1',
    kind: 'soulTube',
    x: startEdge,
    rejectOffsetX: -300,
    expressOffsetX: 300,
  };
  assert.equal(getGhostWarning(tubeAtStart, doc), null, 'soulTube at exact clearance matches validation');
  const tubeNearSummit: CustomItem = {
    id: 'tu2',
    kind: 'soulTube',
    x: doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit,
    rejectOffsetX: -300,
    expressOffsetX: 400,
  };
  assert.equal(getGhostWarning(tubeNearSummit, doc), null);
});
