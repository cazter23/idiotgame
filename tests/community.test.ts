import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {
  buildCourseShareUrl,
  COMMUNITY_CODEC_VERSION,
  COMMUNITY_PHYSICS_VERSION,
  CommunityError,
  formatClearRate,
  looksLikeCourseRef,
  normalizeCourseId,
  sanitizeHandle,
} from '../src/community/types';
import { computeCourseDifficulty } from '../src/community/difficulty';
import {
  getCommunityIdentity,
  resetHostBridgeForTests,
  resolveCommunityApiUrl,
  setLocalHandle,
} from '../src/community/host-bridge';
import { LocalCommunityService } from '../src/community/local-service';
import { HttpCommunityService } from '../src/community/http-service';
import { decodeCustomLevel, encodeCustomLevel } from '../src/sim/custom-codec';
import { compileCustomLevel } from '../src/sim/custom-level';
import { CUSTOM_TEMPLATES } from '../src/sim/custom-templates';
import { withFakeDom } from './fake-dom';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

function makeCertifiedCode(name = 'Test Ridge'): string {
  const doc = CUSTOM_TEMPLATES[0].build();
  doc.id = `test-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  doc.name = name;
  doc.author = 'Tester';
  doc.verified = true;
  doc.clearTimeMs = 24_500;
  return encodeCustomLevel(doc);
}

test('course ID normalization, handle sanitization, and share URLs', () => {
  assert.equal(normalizeCourseId('#1042'), '1042');
  assert.equal(normalizeCourseId('KGA-1042'), '1042');
  assert.equal(normalizeCourseId('https://site.test/gary/?course=1042&foo=1'), '1042');
  assert.equal(looksLikeCourseRef('#1001'), true);
  assert.equal(looksLikeCourseRef('?course=1001'), true);
  assert.equal(looksLikeCourseRef('KGA2_abcdef'), false);
  assert.equal(looksLikeCourseRef('https://site.test/?custom=KGA2_abc'), false);
  assert.equal(sanitizeHandle('a'), '');
  assert.equal(sanitizeHandle('  Jr God  '), 'Jr God');
  assert.equal(buildCourseShareUrl('#1042', 'https://site.test/gary/?custom=OLD'), 'https://site.test/gary/?course=1042');
  assert.equal(formatClearRate(10, 4), '40%');
  assert.equal(formatClearRate(0, 0), '—');
});

test('auto-difficulty rating respects play minimum and clear-rate bands', () => {
  assert.equal(computeCourseDifficulty(0, 0), 'unrated');
  assert.equal(computeCourseDifficulty(4, 0), 'unrated');
  assert.equal(computeCourseDifficulty(10, 6), 'breezy');
  assert.equal(computeCourseDifficulty(10, 4), 'dicey');
  assert.equal(computeCourseDifficulty(10, 2), 'brutal');
  assert.equal(computeCourseDifficulty(20, 1), 'nightmare');
});

test('LocalCommunityService seeds valid courses and supports full GD lifecycle', async () => {
  await withFakeDom(async () => {
    resetHostBridgeForTests();
    const service = new LocalCommunityService();
    const featured = await service.listCourses({ tab: 'featured' });
    assert.ok(featured.items.length >= 3, 'expected seeded featured courses');

    // Every seeded course must decode and compile cleanly into a playable LevelDef.
    const all = await service.listCourses({ tab: 'recent', limit: 20 });
    for (const summary of all.items) {
      const detail = await service.getCourse(summary.shortCode);
      const decoded = decodeCustomLevel(detail.code);
      assert.ok(decoded.ok, `seeded course ${summary.shortCode} failed to decode: ${decoded.ok ? '' : decoded.error}`);
      const compiled = compileCustomLevel(decoded.doc);
      assert.ok(compiled.summitX > 0, `seeded course ${summary.shortCode} failed to compile`);
    }

    // Publish a new verified course and verify search, update, like, clear, and delete.
    setLocalHandle('ArchitectMax');
    const code = makeCertifiedCode('Breezy Bounce Test');
    const published = await service.publishCourse({
      title: 'Breezy Bounce Test',
      author: 'ArchitectMax',
      description: 'Quick verification run.',
      code,
      theme: 'sunny',
      loadout: ['gust', 'earth', 'boulder'],
      lockedLoadout: false,
      lengthPx: 3400,
      itemCount: 1,
      allowRemix: true,
      creatorClearMs: 24_500,
      physicsVersion: COMMUNITY_PHYSICS_VERSION,
      codecVersion: COMMUNITY_CODEC_VERSION,
    });
    assert.match(published.shortCode, /^\d{4,}$/);

    const byId = await service.listCourses({ tab: 'recent', q: `#${published.shortCode}` });
    assert.equal(byId.items.length, 1);
    assert.equal(byId.items[0].id, published.id);

    const mine = await service.listCourses({ tab: 'mine' });
    assert.ok(mine.items.some((c) => c.id === published.id));

    const updated = await service.publishCourse({
      existingId: published.id,
      title: 'Breezy Bounce v2',
      author: 'ArchitectMax',
      description: 'Updated description.',
      code,
      theme: 'sunny',
      loadout: ['gust', 'earth', 'boulder'],
      lockedLoadout: true,
      lengthPx: 3400,
      itemCount: 1,
      allowRemix: false,
      creatorClearMs: 21_000,
      physicsVersion: COMMUNITY_PHYSICS_VERSION,
      codecVersion: COMMUNITY_CODEC_VERSION,
    });
    assert.equal(updated.shortCode, published.shortCode);
    assert.equal(updated.title, 'Breezy Bounce v2');
    assert.equal(updated.allowRemix, false);

    const liked = await service.toggleLike(published.id);
    assert.equal(liked.liked, true);
    assert.equal(liked.likes, 1);
    const unliked = await service.toggleLike(published.id);
    assert.equal(unliked.liked, false);
    assert.equal(unliked.likes, 0);

    await service.recordAttempt(published.id);
    const cleared = await service.recordClear(published.id, {
      timeMs: 18_000,
      deaths: 0,
      loadout: ['gust', 'earth', 'boulder'],
    });
    assert.equal(cleared.newPersonalBest, true);
    assert.equal(cleared.bestTimeMs, 18_000);

    await service.reportCourse(featured.items[0].id, 'broken', 'test report');
    const afterReport = await service.listCourses({ tab: 'featured' });
    assert.ok(!afterReport.items.some((c) => c.id === featured.items[0].id));

    await service.deleteCourse(published.id);
    await assert.rejects(() => service.getCourse(published.id), (err: unknown) => {
      return err instanceof CommunityError && err.code === 'not_found';
    });
  });
});

test('host bridge prioritizes window.__KGA_HOST__ and falls back standalone', () => {
  withFakeDom(() => {
    resetHostBridgeForTests();
    const g = globalThis as unknown as { window?: { __KGA_HOST__?: unknown } };
    const prevHost = g.window?.__KGA_HOST__;
    try {
      const standalone = getCommunityIdentity();
      assert.equal(standalone.isHostedAccount, false);
      assert.ok(standalone.deviceId.startsWith('dev-'));
      assert.equal(resolveCommunityApiUrl(), '');

      g.window!.__KGA_HOST__ = {
        apiBaseUrl: 'https://portal.example.com/api/kga/',
        user: { id: 'usr_99', handle: 'PortalHero', token: 'tok_abc' },
      };
      const hosted = getCommunityIdentity();
      assert.equal(hosted.isHostedAccount, true);
      assert.equal(hosted.id, 'usr_99');
      assert.equal(hosted.handle, 'PortalHero');
      assert.equal(hosted.token, 'tok_abc');
      assert.equal(resolveCommunityApiUrl(), 'https://portal.example.com/api/kga');
      assert.equal(setLocalHandle('ShouldNotOverride'), 'PortalHero');
    } finally {
      if (g.window) g.window.__KGA_HOST__ = prevHost;
      resetHostBridgeForTests();
    }
  });
});

test('HttpCommunityService sends expected headers, query params, and error codes', async () => {
  await withFakeDom(async () => {
    resetHostBridgeForTests();
    const g = globalThis as unknown as { window?: { __KGA_HOST__?: unknown }; fetch?: typeof fetch };
    const prevHost = g.window?.__KGA_HOST__;
    const prevFetch = globalThis.fetch;
    const seen: Array<{ url: string; method: string; auth?: string; device?: string }> = [];

    try {
      g.window!.__KGA_HOST__ = { user: { id: 'u1', handle: 'Hero', token: 'secret-token' } };
      globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        seen.push({
          url: String(url),
          method: init?.method ?? 'GET',
          auth: headers.Authorization,
          device: headers['X-KGA-Device'],
        });
        if (String(url).includes('/missing')) {
          return new Response(JSON.stringify({ error: 'Nope' }), { status: 404 });
        }
        return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 });
      }) as typeof fetch;

      const http = new HttpCommunityService('https://portal.example.com/api/kga/');
      await http.listCourses({ tab: 'trending', q: 'bear', theme: 'sunny', difficulty: 'dicey', limit: 6 });
      assert.equal(seen[0].method, 'GET');
      assert.ok(seen[0].url.startsWith('https://portal.example.com/api/kga/levels?'));
      assert.ok(seen[0].url.includes('tab=trending'));
      assert.ok(seen[0].url.includes('q=bear'));
      assert.ok(seen[0].url.includes('theme=sunny'));
      assert.ok(seen[0].url.includes('difficulty=dicey'));
      assert.equal(seen[0].auth, 'Bearer secret-token');
      assert.ok(seen[0].device?.startsWith('dev-'));

      await assert.rejects(() => http.getCourse('missing'), (err: unknown) => {
        return err instanceof CommunityError && err.code === 'not_found' && err.status === 404;
      });
    } finally {
      globalThis.fetch = prevFetch;
      if (g.window) g.window.__KGA_HOST__ = prevHost;
      resetHostBridgeForTests();
    }
  });
});
