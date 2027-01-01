import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import {
  BoulderZone,
  CosmicRubberStamp,
  CrumbleBridge,
  HotSpringGeyser,
  MovingPlatform,
  NervousSunFlare,
  PneumaticSoulTube,
  RollingBoulder,
  RotatingSlab,
  VolcanicBlowhole,
} from '../src/sim/hazards';
import { activateTriggerTarget, type TriggerHost } from '../src/sim/sim-triggers';
import { modeCapabilities, registerGameMode } from '../src/sim/game-mode';
import { Sim } from '../src/sim/sim';
import { registerHudModePlugin } from '../src/ui/hud/mode-plugin';
import { escapeHtml } from '../src/ui/html';
import { escapeHtml as escapeHtmlFromHelpers } from '../src/ui/run-summary/helpers';
import { escapeHtml as escapeHtmlFromEditor } from '../src/editor/utils';
import { requestCommunityJson, type CommunityHttpMessages } from '../src/community/http-client';
import { LocalCommunityService } from '../src/community/local-service';
import {
  COMMUNITY_CODEC_VERSION,
  COMMUNITY_PHYSICS_VERSION,
  CommunityError,
} from '../src/community/types';
import { createSeededLocalCourses } from '../src/community/seed-courses';
import { encodeCustomLevel } from '../src/sim/custom-codec';
import { CUSTOM_TEMPLATES } from '../src/sim/custom-templates';
import { resetHostBridgeForTests } from '../src/community/host-bridge';
import { installFakeDom } from './fake-dom';
import { makeTestLevel } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
let Hud: typeof import('../src/ui/hud').Hud;
try {
  ({ Hud } = await import('../src/ui/hud'));
} finally {
  cssHooks.deregister();
}

const COURSES_KEY = 'kga:community:courses:v1';

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function certifiedCode(name: string): string {
  const doc = CUSTOM_TEMPLATES[0].build();
  doc.id = `wave2c-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  doc.name = name;
  doc.author = 'WaveTester';
  doc.verified = true;
  doc.clearTimeMs = 21_000;
  return encodeCustomLevel(doc);
}

test('polymorphic trigger dispatch activates all nine triggerable hazard types without instanceof', () => {
  const simTriggersSrc = stripComments(readFileSync(new URL('../src/sim/sim-triggers.ts', import.meta.url), 'utf8'));
  assert.doesNotMatch(simTriggersSrc, /\binstanceof\b/, 'sim-triggers should dispatch via trigger hooks');

  const level = makeTestLevel({
    geysers: [{ id: 't-geyser', x: 200, y: 1760 }],
    blowholes: [{ id: 't-blowhole', x: 260, height: 320 }],
    boulderZones: [{
      id: 't-boulder',
      fromX: 300,
      toX: 420,
      spawn: { x: 320, y: 1200 },
      minGapMs: 1000,
      maxGapMs: 2000,
    }],
    crumbleBridges: [{ id: 't-bridge', x1: 460, x2: 580, y: 1200 }],
    movingPlatforms: [{
      id: 't-platform',
      x1: 620,
      y1: 1200,
      x2: 700,
      y2: 1200,
      width: 120,
      trigger: 'cycle',
    }],
    rotatingSlabs: [{ id: 't-slab', pivotX: 760, pivotY: 1200, length: 160, mode: 'seesaw' }],
    rubberStamps: [{ id: 't-stamp', x: 840, groundY: 1200 }],
    sunFlares: [{ id: 't-flare', x: 920, groundY: 1200 }],
    soulTubes: [{
      id: 't-tube',
      x: 1000,
      intakeY: 1180,
      rejectExit: { x: 1100, y: 1050 },
      expressExit: { x: 1100, y: 980 },
    }],
  });
  const sim = new Sim({ level, seed: 42 });
  const host = sim as unknown as TriggerHost;
  const geyser = sim.hazardsOf(HotSpringGeyser)[0];
  const blowhole = sim.hazardsOf(VolcanicBlowhole)[0];
  const bridge = sim.hazardsOf(CrumbleBridge)[0];
  const platform = sim.hazardsOf(MovingPlatform)[0];
  const slab = sim.hazardsOf(RotatingSlab)[0];
  const stamp = sim.hazardsOf(CosmicRubberStamp)[0];
  const flare = sim.hazardsOf(NervousSunFlare)[0];
  const tube = sim.hazardsOf(PneumaticSoulTube)[0];
  const zone = sim.spawners.find((s): s is BoulderZone => s instanceof BoulderZone);
  assert.ok(geyser && blowhole && bridge && platform && slab && stamp && flare && tube && zone);

  const now = sim.now;
  activateTriggerTarget(host, 't-geyser', now);
  activateTriggerTarget(host, 't-blowhole', now);
  activateTriggerTarget(host, 't-bridge', now);
  activateTriggerTarget(host, 't-platform', now);
  activateTriggerTarget(host, 't-slab', now);
  activateTriggerTarget(host, 't-stamp', now);
  activateTriggerTarget(host, 't-flare', now);
  activateTriggerTarget(host, 't-tube', now);
  const bouldersBefore = sim.hazardsOf(RollingBoulder).length;
  activateTriggerTarget(host, 't-boulder', now);

  assert.equal(geyser.externalCapUntil, now + 60_000);
  assert.equal(blowhole.externalCapUntil, now + 60_000);
  assert.equal(bridge.state, 'shaking');
  assert.equal(stamp.externalPaused, true);
  assert.equal(flare.externalPaused, true);
  assert.equal(tube.route, 'express');
  assert.equal(sim.hazardsOf(RollingBoulder).length, bouldersBefore + 1);
  sim.tick();
  assert.equal(platform.frozen, true);
  assert.equal(slab.frozen, true);

  // Toggle-style targets flip back on a second dispatch.
  activateTriggerTarget(host, 't-geyser', now);
  activateTriggerTarget(host, 't-tube', now);
  assert.equal(geyser.externalCapUntil, 0);
  assert.equal(tube.route, 'reject');
});

test('shared http-client keeps its timeout armed across slow res.json() reads', async () => {
  const dom = installFakeDom();
  const prevFetch = globalThis.fetch;
  try {
    resetHostBridgeForTests();
    let aborted = false;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const signal = init?.signal;
      const body = {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: () =>
          new Promise<never>((_resolve, reject) => {
            const fail = () => {
              aborted = true;
              const err = new Error('The operation was aborted.');
              err.name = 'AbortError';
              reject(err);
            };
            if (signal?.aborted) fail();
            else signal?.addEventListener('abort', fail, { once: true });
          }),
      };
      return body as unknown as Response;
    }) as typeof fetch;
    const messages: CommunityHttpMessages = {
      timeout: 'Community Board request timed out.',
      offline: 'Could not reach the Community Board.',
      unexpectedResponse: 'Unexpected response from Community Board.',
      notFound: 'Course not found.',
      unauthorized: 'Not authorized.',
      rateLimited: 'Too many requests — slow down a beat.',
      invalid: 'Invalid request.',
      server: 'Community server error.',
    };
    await assert.rejects(
      () => requestCommunityJson('https://example.test', '/slow', {}, { messages, timeoutMs: 20 }),
      (err: unknown) =>
        err instanceof CommunityError &&
        err.code === 'offline' &&
        err.message === 'Community Board request timed out.',
    );
    assert.equal(aborted, true, 'timer should abort the body read after fetch resolved');
  } finally {
    globalThis.fetch = prevFetch;
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('local-service survives corrupt storage, drops malformed courses, and does not resurrect seeds', async () => {
  const dom = installFakeDom();
  try {
    resetHostBridgeForTests();
    localStorage.clear();
    localStorage.setItem('kga:community:likes:v1', '{broken');
    localStorage.setItem('kga:community:clears:v1', JSON.stringify({ a: 'nope', b: 123 }));
    localStorage.setItem('kga:community:reports:v1', JSON.stringify([null, 4, { courseId: 9 }]));

    // Corrupt JSON recovers cleanly instead of throwing.
    localStorage.setItem(COURSES_KEY, '{definitely not json');
    const recovered = new LocalCommunityService();
    const recoveredPage = await recovered.listCourses({ tab: 'recent', limit: 20 });
    assert.ok(recoveredPage.items.length > 0, 'corrupt storage should recover to seeded courses');

    // Malformed entries are dropped while valid entries survive.
    const validSeed = createSeededLocalCourses()[0];
    localStorage.setItem(
      COURSES_KEY,
      JSON.stringify([null, 42, 'oops', { id: 'broken' }, validSeed]),
    );
    const filtered = new LocalCommunityService();
    const filteredPage = await filtered.listCourses({ tab: 'recent', limit: 20 });
    assert.equal(filteredPage.total, 1);
    assert.equal(filteredPage.items[0].id, validSeed.id);
    const storedAfterFilter = JSON.parse(localStorage.getItem(COURSES_KEY) ?? '[]') as unknown[];
    assert.equal(storedAfterFilter.length, 1, 'malformed entries are pruned from storage');

    // Explicit empty array means the user deleted everything; never resurrect seeds.
    localStorage.setItem(COURSES_KEY, '[]');
    const empty = new LocalCommunityService();
    const emptyPage = await empty.listCourses({ tab: 'recent', limit: 20 });
    assert.equal(emptyPage.total, 0);
    assert.equal(emptyPage.items.length, 0);

    // Publishing one course and deleting it writes [] again and stays empty across reloads.
    const service = new LocalCommunityService();
    const published = await service.publishCourse({
      title: 'Wave2C Delete Me',
      author: 'WaveTester',
      description: 'Delete last course check.',
      code: certifiedCode('Delete Me'),
      theme: 'sunny',
      loadout: ['gust', 'earth', 'boulder'],
      lockedLoadout: false,
      lengthPx: 3200,
      itemCount: 1,
      allowRemix: true,
      creatorClearMs: 21_000,
      physicsVersion: COMMUNITY_PHYSICS_VERSION,
      codecVersion: COMMUNITY_CODEC_VERSION,
    });
    await service.deleteCourse(published.id);
    assert.deepEqual(JSON.parse(localStorage.getItem(COURSES_KEY) ?? 'null'), []);

    const reloaded = new LocalCommunityService();
    const reloadedPage = await reloaded.listCourses({ tab: 'recent', limit: 20 });
    assert.equal(reloadedPage.total, 0, 'deleting the final course must not respawn seed courses');
  } finally {
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('late-registered GameModeDriver and HudModePlugin mount on an already-constructed Hud', () => {
  const dom = installFakeDom();
  const id = 'wave2c-late-mode';
  let unregisterMode: (() => void) | undefined;
  let unregisterPlugin: (() => void) | undefined;
  try {
    resetHostBridgeForTests();
    const host = document.createElement('div');
    const hud = new Hud(host);
    const calls: string[] = [];
    let overlay: HTMLElement | undefined;
    unregisterPlugin = registerHudModePlugin({
      id,
      mount(pluginHost) {
        overlay = document.createElement('div');
        overlay.className = id;
        pluginHost.root.appendChild(overlay);
        return {
          setActive(active: boolean, sim?: Sim) {
            overlay!.hidden = !active;
            calls.push(`active:${active}:${sim?.modeId ?? ''}`);
          },
          update(sim: Sim) {
            calls.push(`update:${sim.modeId}`);
          },
        };
      },
    });
    const capabilities = modeCapabilities(id);
    unregisterMode = registerGameMode({
      capabilities,
      create: () => ({ id, capabilities }),
    });

    const simByMode = new Sim({ level: makeTestLevel(), seed: 11, mode: id as never });
    assert.equal(simByMode.modeId, id, 'late-registered driver should resolve via opts.mode');
    const simByModeId = new Sim({ level: makeTestLevel(), seed: 11, modeId: id });
    assert.equal(simByModeId.modeId, id, 'late-registered driver should resolve via opts.modeId');

    const renderer = {
      garyHeadScreen: () => ({ x: 120, y: 80 }),
      worldToScreen: (x: number, y: number) => ({ x, y }),
      ghostProgress: () => 0.5,
    };
    hud.reset(simByModeId);
    assert.ok(overlay, 'late plugin should mount when its mode becomes active');
    assert.equal(overlay!.hidden, false);
    assert.ok(calls.includes(`active:true:${id}`));
    hud.update(simByModeId, renderer as never);
    assert.ok(calls.includes(`update:${id}`));

    const casual = new Sim({ level: makeTestLevel(), seed: 11 });
    hud.reset(casual);
    assert.equal(overlay!.hidden, true);
  } finally {
    unregisterPlugin?.();
    unregisterMode?.();
    resetHostBridgeForTests();
    dom.restore();
  }
});

test('shared escapeHtml escapes all five HTML metacharacters everywhere', () => {
  const raw = `Tom & Jerry <3 "quoted" 'single' > all`;
  const expected = 'Tom &amp; Jerry &lt;3 &quot;quoted&quot; &#39;single&#39; &gt; all';
  assert.equal(escapeHtml(raw), expected);
  assert.equal(escapeHtmlFromHelpers(raw), expected);
  assert.equal(escapeHtmlFromEditor(raw), expected);
  assert.equal(escapeHtmlFromHelpers, escapeHtml);
  assert.equal(escapeHtmlFromEditor, escapeHtml);

  for (const path of [
    'src/ui/promotion-ceremony.ts',
    'src/ui/sprint-guide.ts',
    'src/ui/run-summary/helpers.ts',
    'src/editor/utils.ts',
  ]) {
    const src = stripComments(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
    assert.doesNotMatch(src, /function\s+escapeHtml\s*\(/, `${path} should use shared src/ui/html.ts`);
  }
});
