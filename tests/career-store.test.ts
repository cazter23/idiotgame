import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAREER_SCHEMA_VERSION,
  emptyCareerState,
  parseCareerState,
  parseCareerStateWithMeta,
  type CareerState,
} from '../src/sim/citations';
import { CareerStore, CAREER_STORAGE_KEY } from '../src/ui/career-store';
import { withFakeDom } from './fake-dom';

interface StorageWrite {
  key: string;
  value: string;
}

function trackStorageWrites(): StorageWrite[] {
  const writes: StorageWrite[] = [];
  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (key: string, value: string) => {
    writes.push({ key, value });
    originalSetItem(key, value);
  };
  return writes;
}

test('brand-new CareerStore starts at the current schemaVersion without writing storage', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    const store = new CareerStore();

    assert.equal(store.value.schemaVersion, CAREER_SCHEMA_VERSION);
    assert.equal(writes.length, 0);
    assert.equal(localStorage.getItem(CAREER_STORAGE_KEY), null);
    assert.equal(parseCareerStateWithMeta(null).migrated, false);
  });
});

test('legacy pre-schemaVersion saves migrate once and subsequent loads do not rewrite', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    const legacySave = {
      version: 2,
      v2Migrated: true,
      progressionMigrated: true,
      mirageRankMigrated: true,
      audacityRankMigrated: true,
      chronoTrophyMigrated: true,
      storyMigrated: true,
      legacyOrientationAccess: true,
      unseenChronoSkins: [],
      equippedEarthSkin: 'classic',
      equippedBoulderSkin: 'classic',
      equippedNimbusSkin: 'classic',
      equippedTetherSkin: 'classic',
      equippedChronoSkin: 'classic',
      goldStars: 123,
    };
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(legacySave));
    writes.length = 0;

    const migrated = new CareerStore();
    assert.equal(migrated.goldStars, 123);
    assert.equal(migrated.value.schemaVersion, CAREER_SCHEMA_VERSION);
    assert.equal(writes.length, 1);
    assert.equal(writes[0]?.key, CAREER_STORAGE_KEY);
    const persisted = JSON.parse(writes[0]!.value) as CareerState;
    assert.equal(persisted.schemaVersion, CAREER_SCHEMA_VERSION);

    writes.length = 0;
    const reloaded = new CareerStore();
    assert.equal(reloaded.goldStars, 123);
    assert.equal(reloaded.value.schemaVersion, CAREER_SCHEMA_VERSION);
    assert.equal(writes.length, 0);
  });
});

test('clean current-schema saves do not trigger a startup write', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(emptyCareerState()));
    writes.length = 0;

    const store = new CareerStore();
    assert.equal(store.value.schemaVersion, CAREER_SCHEMA_VERSION);
    assert.equal(writes.length, 0);

    // Corrupted v1 save with truncated nested story object must still self-heal and persist once.
    const truncated = { ...emptyCareerState(), story: { version: 1 } };
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(truncated));
    writes.length = 0;
    const healed = new CareerStore();
    assert.equal(healed.value.story.legacyOrientationAccess, false);
    assert.equal(writes.length, 1);
  });
});

test('substring lookalikes embedded in legacy JSON values cannot fool schema migration', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    const spoofed = {
      version: 2,
      goldStars: 55,
      spoof: [
        '"schemaVersion":1',
        '"v2Migrated":true',
        '"progressionMigrated":true',
        '"mirageRankMigrated":true',
        '"audacityRankMigrated":true',
        '"chronoTrophyMigrated":true',
        '"storyMigrated":true',
        '"legacyOrientationAccess"',
        '"unseenChronoSkins"',
        '"equippedEarthSkin"',
        '"equippedBoulderSkin"',
        '"equippedNimbusSkin"',
        '"equippedTetherSkin"',
        '"equippedChronoSkin"',
      ].join(' '),
    };
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(spoofed));
    writes.length = 0;

    const store = new CareerStore();
    assert.equal(store.goldStars, 55);
    assert.equal(store.value.schemaVersion, CAREER_SCHEMA_VERSION);
    assert.equal(writes.length, 1);
    const persisted = JSON.parse(writes[0]!.value) as CareerState;
    assert.equal(persisted.schemaVersion, CAREER_SCHEMA_VERSION);
    assert.equal(persisted.goldStars, 55);
  });
});

test('malformed and non-object JSON falls back cleanly to emptyCareerState', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    const invalidPayloads = ['{broken json', 'null', '[]', '"just a string"', '42'];

    for (const raw of invalidPayloads) {
      localStorage.setItem(CAREER_STORAGE_KEY, raw);
      writes.length = 0;

      assert.deepEqual(parseCareerState(raw), emptyCareerState());
      const meta = parseCareerStateWithMeta(raw);
      assert.equal(meta.migrated, true);
      assert.deepEqual(meta.state, emptyCareerState());

      const store = new CareerStore();
      assert.equal(store.goldStars, 0);
      assert.equal(store.value.schemaVersion, CAREER_SCHEMA_VERSION);
      assert.deepEqual(store.value, emptyCareerState());
      assert.equal(writes.length, 1);
      const persisted = JSON.parse(writes[0]!.value) as CareerState;
      assert.equal(persisted.schemaVersion, CAREER_SCHEMA_VERSION);
    }
  });
});

test('commitIfChanged skips unchanged states and notifies subscribers only on real commits', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    const store = new CareerStore();
    const seen: CareerState[] = [];
    const unsubscribe = store.subscribe((state) => seen.push(state as CareerState));
    assert.equal(seen.length, 1);
    writes.length = 0;

    // Reference fast path: an empty event batch leaves the state reference untouched.
    assert.deepEqual(store.recordSimEvents([]), []);
    assert.equal(writes.length, 0);
    assert.equal(seen.length, 1);

    // Structural equality path: reconciling identical records must not commit or notify.
    assert.deepEqual(store.reconcile({}, {}), []);
    assert.equal(writes.length, 0);
    assert.equal(seen.length, 1);

    // Real change commits once, persists once, and notifies subscribers.
    store.grantStars(10);
    assert.equal(writes.length, 1);
    assert.equal(seen.length, 2);
    assert.equal(seen[1]?.goldStars, 10);
    assert.equal(seen[1]?.schemaVersion, CAREER_SCHEMA_VERSION);

    unsubscribe();
    store.grantStars(5);
    assert.equal(seen.length, 2);
    assert.equal(writes.length, 2);
  });
});

test('future schemaVersion saves return migrated: false and are never downgraded in localStorage', () => {
  withFakeDom(() => {
    const writes = trackStorageWrites();
    const payloads = [
      { ...emptyCareerState(), schemaVersion: CAREER_SCHEMA_VERSION + 1, goldStars: 77 },
      { schemaVersion: CAREER_SCHEMA_VERSION + 2, goldStars: 88 },
    ];
    for (const payload of payloads) {
      const raw = JSON.stringify(payload);
      localStorage.setItem(CAREER_STORAGE_KEY, raw);
      writes.length = 0;

      const meta = parseCareerStateWithMeta(raw);
      assert.equal(meta.migrated, false, 'future schemaVersion must not trigger migration');
      assert.equal(meta.state.goldStars, payload.goldStars);

      const store = new CareerStore();
      assert.equal(store.goldStars, payload.goldStars);
      assert.equal(writes.length, 0, 'older build must never clobber future schemaVersion save on load');
      assert.equal(localStorage.getItem(CAREER_STORAGE_KEY), raw);
    }
  });
});
