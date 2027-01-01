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
  initHostMessageBridge,
  resetHostBridgeForTests,
  resolveCommunityApiUrl,
  resolveShareBaseUrl,
  setLocalHandle,
} from '../src/community/host-bridge';
import { LocalCommunityService } from '../src/community/local-service';
import { HttpCommunityService } from '../src/community/http-service';
import { requestCommunityJson, type CommunityHttpMessages } from '../src/community/http-client';
import { HttpSprintLeaderboardService } from '../src/community/sprint-leaderboard-http';
import { decodeCustomLevel, encodeCustomLevel } from '../src/sim/custom-codec';
import { compileCustomLevel } from '../src/sim/custom-level';
import { CUSTOM_TEMPLATES } from '../src/sim/custom-templates';
import { FakeElement, installFakeDom, withFakeDom } from './fake-dom';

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

test('HttpCommunityService turns non-JSON 2xx responses into CommunityError(server)', async () => {
  await withFakeDom(async () => {
    resetHostBridgeForTests();
    const prevFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (url: string | URL | Request) => {
        if (String(url).includes('/empty')) {
          return new Response('', { status: 200, headers: { 'Content-Type': 'text/plain' } });
        }
        return new Response('<!doctype html><html><body>Captive Portal</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }) as typeof fetch;

      const http = new HttpCommunityService('https://portal.example.com/api/kga');

      await assert.rejects(
        () => http.listCourses({ tab: 'featured' }),
        (err: unknown) =>
          err instanceof CommunityError &&
          err.code === 'server' &&
          err.status === 200 &&
          !(err instanceof SyntaxError),
      );

      await assert.rejects(
        () => http.getCourse('empty'),
        (err: unknown) => err instanceof CommunityError && err.code === 'server' && err.status === 200,
      );
    } finally {
      globalThis.fetch = prevFetch;
      resetHostBridgeForTests();
    }
  });
});

test('host message bridge validates event.origin and never posts kga:host-hello to *', () => {
  withFakeDom((dom) => {
    const win = dom.window as unknown as {
      parent?: { postMessage: (msg: unknown, targetOrigin: string) => void };
      location?: { origin: string; pathname: string };
    };
    const doc = dom.document as unknown as { referrer?: string };
    const posted: Array<{ msg: unknown; targetOrigin: string }> = [];
    const fakeParent = {
      postMessage(msg: unknown, targetOrigin: string) {
        posted.push({ msg, targetOrigin });
      },
    };
    win.parent = fakeParent;
    win.location = { origin: 'https://game.example.com', pathname: '/idiotgame/' };

    try {
      // 1. No allowlist and no referrer: skips postMessage, rejects untrusted/null origins, accepts same-origin.
      resetHostBridgeForTests();
      doc.referrer = '';
      initHostMessageBridge({ allowedOrigins: [] });
      assert.equal(posted.length, 0, 'should skip kga:host-hello when no allowed host origins are configured');

      dom.dispatchWindow('message', {
        source: fakeParent,
        origin: 'https://evil.example.net',
        data: {
          type: 'kga:host-init',
          payload: {
            apiBaseUrl: 'https://evil.example.net/api',
            shareOrigin: 'https://evil.example.net',
            user: { id: 'spoof', handle: 'Attacker', token: 'bad' },
          },
        },
      });
      dom.dispatchWindow('message', {
        source: fakeParent,
        origin: 'null',
        data: {
          type: 'kga:host-init',
          payload: { apiBaseUrl: 'https://evil.example.net/api' },
        },
      });
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');
      assert.equal(getCommunityIdentity().isHostedAccount, false);

      dom.dispatchWindow('message', {
        source: fakeParent,
        origin: 'https://game.example.com',
        data: {
          type: 'kga:host-init',
          payload: {
            apiBaseUrl: 'https://game.example.com/api/kga',
            shareOrigin: 'https://game.example.com',
            user: { id: 'same_1', handle: 'SameOriginHero', token: 'tok_same' },
          },
        },
      });
      assert.equal(resolveCommunityApiUrl(), 'https://game.example.com/api/kga');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/');
      assert.equal(getCommunityIdentity().handle, 'SameOriginHero');

      // 2. Untrusted referrer: skips postMessage and rejects messages from that referrer.
      resetHostBridgeForTests();
      posted.length = 0;
      doc.referrer = 'https://evil.example.net/embed';
      initHostMessageBridge({ allowedOrigins: ['https://portal.example.com/'] });
      assert.equal(posted.length, 0, 'should not send kga:host-hello to an untrusted referrer');

      // 3. Allowlisted referrer: sends kga:host-hello only to matched origin and accepts its init message.
      resetHostBridgeForTests();
      posted.length = 0;
      doc.referrer = 'https://portal.example.com/play/gary';
      initHostMessageBridge({ allowedOrigins: ['https://portal.example.com/', 'https://staging.example.com'] });
      assert.deepEqual(posted, [{ msg: { type: 'kga:host-hello' }, targetOrigin: 'https://portal.example.com' }]);

      dom.dispatchWindow('message', {
        source: fakeParent,
        origin: 'https://portal.example.com',
        data: {
          type: 'kga:host-init',
          payload: {
            apiBaseUrl: 'https://portal.example.com/api/kga',
            shareOrigin: 'https://portal.example.com',
            user: { id: 'portal_7', handle: 'PortalPlayer' },
          },
        },
      });
      assert.equal(resolveCommunityApiUrl(), 'https://portal.example.com/api/kga');
      assert.equal(resolveShareBaseUrl(), 'https://portal.example.com/');
      assert.equal(getCommunityIdentity().handle, 'PortalPlayer');

      // 4. Allowlist configured without referrer: sends kga:host-hello only to explicit allowlisted origins.
      resetHostBridgeForTests();
      posted.length = 0;
      doc.referrer = '';
      initHostMessageBridge({ allowedOrigins: ['https://portal.example.com', '*'] });
      assert.deepEqual(posted, [{ msg: { type: 'kga:host-hello' }, targetOrigin: 'https://portal.example.com' }]);
      assert.ok(posted.every((p) => p.targetOrigin !== '*'));
    } finally {
      resetHostBridgeForTests();
    }
  });
});

function findElementsByClass(root: FakeElement, cls: string): FakeElement[] {
  const found: FakeElement[] = [];
  const visit = (node: FakeElement) => {
    if (node.classList.contains(cls)) found.push(node);
    for (const child of node.children) visit(child);
  };
  visit(root);
  return found;
}

function requireElementByClass(root: FakeElement, cls: string): FakeElement {
  const found = findElementsByClass(root, cls)[0];
  assert.ok(found, `expected .${cls}`);
  return found;
}

test('CommunityView inline handle editor saves on Enter, cancels on Escape, and never calls prompt', async () => {
  const { CommunityView } = await import('../src/community/community-view');
  withFakeDom((dom) => {
    resetHostBridgeForTests();
    try {
      let promptCalls = 0;
      (dom.window as unknown as { prompt: () => string | null }).prompt = () => {
        promptCalls += 1;
        return 'PromptedName';
      };

      const root = new FakeElement('div');
      let backCalls = 0;
      const view = new CommunityView(root as unknown as HTMLElement, {
        onBack: () => { backCalls += 1; },
        onPlayCourse: async () => {},
        onRemixCourse: () => {},
        onCreateCourse: () => {},
      });
      assert.equal(view.isOpen, false);

      const handleBtn = requireElementByClass(root, 'comm-handle-btn');
      const form = requireElementByClass(root, 'comm-handle-form');
      const input = requireElementByClass(root, 'comm-handle-input');
      const saveBtn = requireElementByClass(root, 'comm-handle-save');
      const cancelBtn = requireElementByClass(root, 'comm-handle-cancel');

      assert.equal(form.hidden, true);
      handleBtn.trigger('click');
      assert.equal(form.hidden, false);
      assert.equal(handleBtn.hidden, true);
      assert.equal(input.value, getCommunityIdentity().handle);
      assert.equal(dom.document.activeElement, input);

      input.value = 'InlineHero';
      let prevented = false;
      let stopped = false;
      input.trigger('keydown', {
        key: 'Enter',
        preventDefault() { prevented = true; },
        stopPropagation() { stopped = true; },
      });
      assert.equal(prevented, true);
      assert.equal(stopped, true);
      assert.equal(form.hidden, true);
      assert.equal(handleBtn.hidden, false);
      assert.equal(getCommunityIdentity().handle, 'InlineHero');
      assert.match(handleBtn.textContent, /@InlineHero/);
      assert.equal(dom.document.activeElement, handleBtn);

      // Escape cancels and stops propagation so the board-level Escape handler stays out of it.
      handleBtn.trigger('click');
      assert.equal(form.hidden, false);
      input.value = 'DiscardMe';
      let cancelPrevented = false;
      let cancelStopped = false;
      input.trigger('keydown', {
        key: 'Escape',
        preventDefault() { cancelPrevented = true; },
        stopPropagation() { cancelStopped = true; },
      });
      assert.equal(cancelPrevented, true);
      assert.equal(cancelStopped, true);
      assert.equal(form.hidden, true);
      assert.equal(handleBtn.hidden, false);
      assert.equal(getCommunityIdentity().handle, 'InlineHero');
      assert.match(handleBtn.textContent, /@InlineHero/);
      assert.equal(dom.document.activeElement, handleBtn);
      assert.equal(backCalls, 0);

      // Save/Cancel buttons are wired as well.
      handleBtn.trigger('click');
      input.value = 'ButtonHero';
      saveBtn.trigger('click');
      assert.equal(getCommunityIdentity().handle, 'ButtonHero');
      assert.equal(dom.document.activeElement, handleBtn);

      handleBtn.trigger('click');
      input.value = 'CancelledHero';
      cancelBtn.trigger('click');
      assert.equal(getCommunityIdentity().handle, 'ButtonHero');
      assert.equal(dom.document.activeElement, handleBtn);

      assert.equal(promptCalls, 0);
    } finally {
      resetHostBridgeForTests();
    }
  });
});

test('host bridge rejects protocol-relative URLs and normalizes share origins', () => {
  withFakeDom((dom) => {
    resetHostBridgeForTests();
    const win = dom.window as unknown as {
      __KGA_HOST__?: unknown;
      location?: { origin: string; pathname: string };
    };
    win.location = { origin: 'https://game.example.com', pathname: '/idiotgame/' };
    try {
      win.__KGA_HOST__ = { apiBaseUrl: '//evil.example/api', shareOrigin: '//evil.example/steal' };
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');

      win.__KGA_HOST__ = {
        apiBaseUrl: 'https://portal.example.com/api/kga//',
        shareOrigin: '  https://portal.example.com/embed/path?x=1#frag  ',
      };
      assert.equal(resolveCommunityApiUrl(), 'https://portal.example.com/api/kga');
      assert.equal(resolveShareBaseUrl(), 'https://portal.example.com/embed/path/');

      win.__KGA_HOST__ = {
        apiBaseUrl: 'https://user:pass@portal.example.com/api',
        shareOrigin: 'https://user:pass@portal.example.com/games/gary',
      };
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');

      win.__KGA_HOST__ = { apiBaseUrl: 'https://', shareOrigin: 'javascript:alert(1)' };
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');

      win.__KGA_HOST__ = { apiBaseUrl: '/api/kga/', shareOrigin: 'http://portal.example.com/foo?q=1' };
      assert.equal(resolveCommunityApiUrl(), '/api/kga');
      assert.equal(resolveShareBaseUrl(), 'http://portal.example.com/foo/');

      // ASCII tab/newline/control-character URL bypasses and malformed non-string payloads.
      win.__KGA_HOST__ = { apiBaseUrl: '/\t/evil.com', shareOrigin: 12345 as unknown as string };
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');

      win.__KGA_HOST__ = { apiBaseUrl: '/\n/user:pass@evil.com', shareOrigin: { bad: true } as unknown as string };
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');

      win.__KGA_HOST__ = { apiBaseUrl: ['https://evil.example'] as unknown as string };
      assert.equal(resolveCommunityApiUrl(), '');
    } finally {
      win.__KGA_HOST__ = undefined;
      resetHostBridgeForTests();
    }
  });
});

test('host message bridge ignores non-string event.origin and payload URL fields without throwing', () => {
  withFakeDom((dom) => {
    const win = dom.window as unknown as {
      parent?: { postMessage: (msg: unknown, targetOrigin: string) => void };
      location?: { origin: string; pathname: string };
    };
    const fakeParent = { postMessage() {} };
    win.parent = fakeParent;
    win.location = { origin: 'https://game.example.com', pathname: '/idiotgame/' };
    try {
      resetHostBridgeForTests();
      initHostMessageBridge({ allowedOrigins: ['https://portal.example.com'] });
      assert.doesNotThrow(() => {
        dom.dispatchWindow('message', {
          source: fakeParent,
          origin: 42 as unknown as string,
          data: { type: 'kga:host-init', payload: { apiBaseUrl: 'https://portal.example.com/api' } },
        });
        dom.dispatchWindow('message', {
          source: fakeParent,
          origin: 'https://portal.example.com',
          data: {
            type: 'kga:host-init',
            payload: { apiBaseUrl: { nested: true }, shareOrigin: 99 },
          },
        });
      });
      assert.equal(resolveCommunityApiUrl(), '');
      assert.equal(resolveShareBaseUrl(), 'https://game.example.com/idiotgame/');
    } finally {
      resetHostBridgeForTests();
    }
  });
});

test('LocalCommunityService re-seeds and persists when COURSES_KEY is cleared or corrupted', async () => {
  await withFakeDom(async () => {
    resetHostBridgeForTests();
    const service = new LocalCommunityService();
    const initial = await service.listCourses({ tab: 'featured' });
    assert.ok(initial.items.length >= 3);

    // Clear storage after memoryCourses was populated: should re-seed and persist back.
    localStorage.removeItem('kga:community:courses:v1');
    const afterClear = await service.listCourses({ tab: 'featured' });
    assert.ok(afterClear.items.length >= 3);
    const persistedAfterClear = localStorage.getItem('kga:community:courses:v1');
    assert.ok(persistedAfterClear && Array.isArray(JSON.parse(persistedAfterClear)));

    // Corrupt storage to non-array JSON: should re-seed and persist back instead of stale memory.
    localStorage.setItem('kga:community:courses:v1', '{"not":"an-array"}');
    const afterCorrupt = await service.listCourses({ tab: 'featured' });
    assert.ok(afterCorrupt.items.length >= 3);
    const persistedAfterCorrupt = localStorage.getItem('kga:community:courses:v1');
    assert.ok(persistedAfterCorrupt && Array.isArray(JSON.parse(persistedAfterCorrupt)));
  });
});

test('requestCommunityJson preserves Headers instances and tuple header arrays', async () => {
  await withFakeDom(async () => {
    resetHostBridgeForTests();
    const prevFetch = globalThis.fetch;
    const seen: Array<Record<string, string>> = [];
    const messages: CommunityHttpMessages = {
      timeout: 'timeout',
      offline: 'offline',
      unexpectedResponse: 'unexpected',
      notFound: 'not found',
      unauthorized: 'unauthorized',
      rateLimited: 'rate limited',
      invalid: 'invalid',
      server: 'server',
    };
    try {
      globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        seen.push((init?.headers ?? {}) as Record<string, string>);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as typeof fetch;

      await requestCommunityJson(
        'https://portal.example.com',
        '/from-headers',
        { headers: new Headers({ 'X-Custom-One': 'alpha', 'Content-Type': 'text/plain' }), body: 'hi' },
        { messages },
      );
      await requestCommunityJson(
        'https://portal.example.com',
        '/from-tuples',
        { headers: [['X-Custom-Two', 'beta']] },
        { messages },
      );

      assert.equal(seen[0]['x-custom-one'], 'alpha');
      assert.equal(seen[0]['Content-Type'], 'text/plain');
      assert.equal(seen[0].Accept, 'application/json');
      assert.ok(seen[0]['X-KGA-Device']?.startsWith('dev-'));
      assert.equal(seen[1]['x-custom-two'], 'beta');
      assert.equal(seen[1].Accept, 'application/json');
      assert.ok(seen[1]['X-KGA-Device']?.startsWith('dev-'));
    } finally {
      globalThis.fetch = prevFetch;
      resetHostBridgeForTests();
    }
  });
});

test('HttpSprintLeaderboardService turns null/non-object 200 JSON into CommunityError(server)', async () => {
  await withFakeDom(async () => {
    resetHostBridgeForTests();
    const prevFetch = globalThis.fetch;
    let body = 'null';
    try {
      globalThis.fetch = (async () =>
        new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

      const service = new HttpSprintLeaderboardService('https://portal.example.com/api/kga');
      for (const payload of ['null', '[]', '"text"', '42']) {
        body = payload;
        await assert.rejects(
          () => service.getBoard('tutorial', 1),
          (err: unknown) => err instanceof CommunityError && err.code === 'server',
        );
        await assert.rejects(
          () =>
            service.submitRun({
              levelId: 'tutorial',
              courseRevision: 1,
              timeMs: 12_000,
              loadout: ['gust', 'earth', 'boulder'],
            }),
          (err: unknown) => err instanceof CommunityError && err.code === 'server',
        );
      }
    } finally {
      globalThis.fetch = prevFetch;
      resetHostBridgeForTests();
    }
  });
});

test('EditorHost ?course=&editor=1 never opens an allowRemix=false course in the editor', async () => {
  const { EditorHost } = await import('../src/app/editor-host');
  const dom = installFakeDom();
  try {
    const host = new EditorHost(new FakeElement('div') as unknown as HTMLElement);
    host.attach({} as never);
    const doc = { id: 'locked-doc' } as never;
    const lockedCourse = {
      id: 'course-1',
      shortCode: '1001',
      title: 'Locked Course',
      author: 'Architect',
      allowRemix: false,
      code: '',
      updatedAt: 1,
    } as never;
    host.activeCustomDoc = doc;
    host.activeCommunityCourse = lockedCourse;
    const opened: Array<{ doc: unknown; request: unknown }> = [];
    (host as unknown as {
      openEditor: (doc?: unknown, request?: unknown) => Promise<void>;
    }).openEditor = async (nextDoc, request) => {
      opened.push({ doc: nextDoc, request });
    };

    await host.initBootView({ editorRequested: true });
    assert.equal(opened.length, 1);
    assert.equal(opened[0].doc, undefined, 'locked community doc must not open in editor');
    assert.equal(opened[0].request, undefined);

    opened.length = 0;
    host.activeCommunityCourse = { ...(lockedCourse as object), allowRemix: true } as never;
    await host.initBootView({ editorRequested: true });
    assert.equal(opened.length, 1);
    assert.equal(opened[0].doc, doc);
    assert.equal((opened[0].request as unknown as { source?: string } | undefined)?.source, 'remix');
  } finally {
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('CommunityView paginates large catalogs, supports compact view, filter reset, and keyboard tab navigation', async () => {
  const { CommunityView } = await import('../src/community/community-view');
  const dom = installFakeDom();
  resetHostBridgeForTests();
  try {
    const root = new FakeElement('div');
    const view = new CommunityView(root as unknown as HTMLElement, {
      onBack: () => {},
      onPlayCourse: async () => {},
      onRemixCourse: () => {},
      onCreateCourse: () => {},
      pageSize: 2,
    });

    // Seeded local board has >= 4 featured courses, so pageSize=2 spans at least 2 pages.
    await view.refresh(true);
    const pager = requireElementByClass(root, 'comm-pager');
    const prevBtn = requireElementByClass(root, 'comm-prev-btn');
    const nextBtn = requireElementByClass(root, 'comm-next-btn');
    const pageLabel = requireElementByClass(root, 'comm-page-label');
    const countLabel = requireElementByClass(root, 'comm-count');
    const resetBtn = requireElementByClass(root, 'comm-reset-btn');
    const densityBtn = requireElementByClass(root, 'comm-density-btn');
    const grid = requireElementByClass(root, 'comm-grid');

    assert.equal(pager.hidden, false);
    assert.equal(prevBtn.disabled, true);
    assert.equal(nextBtn.disabled, false);
    assert.match(pageLabel.textContent, /^Page 1 of /);
    assert.match(countLabel.textContent, /^Showing 1–2 of /);
    assert.equal(findElementsByClass(grid, 'comm-card').length, 2);
    assert.equal(resetBtn.hidden, true);

    // Step forward to Page 2 and back to Page 1.
    const firstPageTitles = findElementsByClass(grid, 'comm-card-title').map((el) => el.textContent);
    nextBtn.trigger('click');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(prevBtn.disabled, false);
    assert.match(pageLabel.textContent, /^Page 2 of /);
    assert.match(countLabel.textContent, /^Showing 3–/);
    const secondPageTitles = findElementsByClass(grid, 'comm-card-title').map((el) => el.textContent);
    assert.notDeepEqual(secondPageTitles, firstPageTitles);

    prevBtn.trigger('click');
    await new Promise((r) => setTimeout(r, 0));
    assert.match(pageLabel.textContent, /^Page 1 of /);
    assert.deepEqual(
      findElementsByClass(grid, 'comm-card-title').map((el) => el.textContent),
      firstPageTitles,
    );

    // Compact density toggle updates grid class and aria-pressed.
    densityBtn.trigger('click');
    assert.equal(grid.classList.contains('is-compact'), true);
    assert.equal(densityBtn.getAttribute('aria-pressed'), 'true');

    // Filtering shows Reset filters and clicking Reset restores page 1 results.
    const themeSelect = findElementsByClass(root, 'comm-select')[0];
    themeSelect.value = 'celestial';
    themeSelect.trigger('change');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(resetBtn.hidden, false);
    resetBtn.trigger('click');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(resetBtn.hidden, true);
    assert.equal(themeSelect.value, 'all');

    // ArrowRight on the active tab switches to Trending and moves focus cleanly.
    const tabs = findElementsByClass(root, 'comm-tab');
    tabs[0].focus();
    tabs[0].trigger('keydown', { key: 'ArrowRight', preventDefault() {} });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(tabs[1].classList.contains('is-active'), true);
    assert.equal(dom.document.activeElement, tabs[1]);
  } finally {
    resetHostBridgeForTests();
    dom.restore();
  }
});
