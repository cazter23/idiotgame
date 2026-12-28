// Focused regression coverage for Field Architect Phase 1: reliable storage,
// bounded autosave snapshots, independent document identity, and portable files.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BlueprintStore,
  MAX_AUTOSAVE_SNAPSHOTS,
  MAX_BLUEPRINTS,
} from '../src/editor/storage';
import {
  exportBlueprintFileText,
  parseBlueprintFile,
} from '../src/editor/blueprint-file';
import { encodeCustomLevel, decodeCustomLevel } from '../src/sim/custom-codec';
import { createBlankCustomLevel, normalizeCustomLevel } from '../src/sim/custom-level';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();
  failWrites: 'quota' | null = null;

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
    if (this.failWrites === 'quota') {
      const err = new Error('quota');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(key, value);
  }
}

function withStorage(run: (storage: MemoryStorage) => void): void {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const mem = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true, writable: true });
  try {
    run(mem);
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

test('blueprint save refuses to silently drop old blueprints at 50 slots and reports quota failures', () => {
  withStorage(() => {
    const store = new BlueprintStore();
    for (let i = 0; i < MAX_BLUEPRINTS; i++) {
      const doc = normalizeCustomLevel(createBlankCustomLevel(`Peak ${i}`));
      doc.id = `custom-peak-${i}`;
      assert.equal(store.save(doc).ok, true);
    }
    const extra = normalizeCustomLevel(createBlankCustomLevel('Overflow Peak'));
    extra.id = 'custom-overflow';
    const limited = store.save(extra);
    assert.equal(limited.ok, false);
    if (!limited.ok) assert.equal(limited.error.code, 'limit');
    assert.equal(store.list().length, MAX_BLUEPRINTS);
    assert.ok(!store.list().some((b) => b.id === extra.id));

    // Updating an existing slot still works when the archive is full.
    const existing = store.list()[0];
    const updated = normalizeCustomLevel({ ...existing.doc, id: existing.id, name: 'Updated Slot' });
    assert.equal(store.save(updated).ok, true);
    assert.equal(store.list().length, MAX_BLUEPRINTS);

    const mem = globalThis.localStorage as MemoryStorage;
    mem.failWrites = 'quota';
    const failed = store.save({ ...updated, name: 'Should Not Save' });
    assert.equal(failed.ok, false);
    if (!failed.ok) assert.equal(failed.error.code, 'quota');
    assert.ok(store.list().some((b) => b.name === 'Updated Slot'));
  });
});

test('autosave coalesces rapid edits into bounded recoverable snapshots and reads legacy autosaves', () => {
  withStorage((mem) => {
    const store = new BlueprintStore();
    const base = normalizeCustomLevel(createBlankCustomLevel('Draft Run'));
    base.id = 'custom-draft-run';
    assert.equal(store.saveAutosave(base).ok, true);
    for (let i = 1; i <= 8; i++) {
      const next = normalizeCustomLevel({ ...base, name: `Draft Run ${i}` });
      assert.equal(store.saveAutosave(next).ok, true);
    }
    const snapshots = store.listAutosaveSnapshots();
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].name, 'Draft Run');
    assert.ok(snapshots[0].savedAt > 0);
    assert.equal(store.loadAutosave()?.name, 'Draft Run 8');

    // Seeding excess history still stays bounded when new snapshots are written.
    const seeded = Array.from({ length: MAX_AUTOSAVE_SNAPSHOTS + 6 }, (_, i) => ({
      id: `seeded-${i}`,
      savedAt: 1000 + i,
      doc: { ...cloneForTest(base), name: `Seeded ${i}` },
    }));
    mem.setItem('kga:custom-autosave-history:v1', JSON.stringify(seeded));
    mem.removeItem('kga:custom-autosave-meta:v1');
    const next = normalizeCustomLevel({ ...base, id: 'custom-draft-final', name: 'Draft Run Final' });
    assert.equal(store.saveAutosave(next).ok, true);
    assert.equal(store.listAutosaveSnapshots().length, MAX_AUTOSAVE_SNAPSHOTS);

    mem.clear();
    const legacy = normalizeCustomLevel(createBlankCustomLevel('Legacy Draft'));
    mem.setItem('kga:custom-autosave:v1', JSON.stringify(legacy));
    assert.equal(new BlueprintStore().loadAutosave()?.name, 'Legacy Draft');
  });
});

function cloneForTest(doc: ReturnType<typeof createBlankCustomLevel>) {
  return JSON.parse(JSON.stringify(doc));
}

test('remix attribution survives codec + portable blueprint files and malformed files fail safely', () => {
  const remix = normalizeCustomLevel({
    ...createBlankCustomLevel('Remixed Peak'),
    version: 2,
    author: 'NewAuthor',
    remixOf: { title: 'Original Peak', author: 'OldAuthor', shortCode: '1234', courseId: 'local-1234' },
  });
  remix.verified = false;
  const code = encodeCustomLevel(remix);
  assert.ok(code.startsWith('KGA2_'));
  const decoded = decodeCustomLevel(code);
  assert.equal(decoded.ok, true);
  if (decoded.ok) assert.deepEqual(decoded.doc.remixOf, remix.remixOf);

  const fileText = exportBlueprintFileText(remix);
  const parsed = parseBlueprintFile(fileText);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.doc.name, 'Remixed Peak');
    assert.equal(parsed.doc.author, 'NewAuthor');
    assert.deepEqual(parsed.doc.remixOf, remix.remixOf);
  }
  assert.equal(parseBlueprintFile(code).ok, true);
  assert.equal(parseBlueprintFile('').ok, false);
  assert.equal(parseBlueprintFile('not json').ok, false);
  assert.equal(parseBlueprintFile('{"format":"other","version":1}').ok, false);
  assert.equal(parseBlueprintFile('{"format":"kga-blueprint","version":99,"code":"KGA2_x"}').ok, false);
  assert.equal(parseBlueprintFile('{"format":"kga-blueprint","version":1,"code":"KGA2_broken"}').ok, false);
});
