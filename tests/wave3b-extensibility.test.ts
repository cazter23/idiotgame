import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import Matter from 'matter-js';
import {
  getMountainRevealAudio,
  PromotionAudio,
  registerMountainRevealAudio,
  registerPowerAcquireAudio,
} from '../src/audio/promotion';
import { isClimbMusicTrack, Score } from '../src/audio/score';
import { SharedAudioContext } from '../src/audio/context';
import { AudioLoader } from '../src/audio/loader';
import { GARY, SPRINT, WIPEOUT } from '../src/sim/config';
import { MODE_CAPABILITIES, modeCapabilities, registerGameMode } from '../src/sim/game-mode';
import { Avalanche } from '../src/sim/hazards/avalanche';
import { CrumbleBridge } from '../src/sim/hazards/crumble-bridge';
import { nextHazardId, type Hazard } from '../src/sim/hazards/hazard';
import { WingedHallMonitor } from '../src/sim/hazards/hall-monitor';
import { buildLevel, getLevel } from '../src/sim/level';
import { registerMountainDirector } from '../src/sim/mountains';
import { Sim } from '../src/sim/sim';
import { Input } from '../src/ui/input';
import { buildLocalMpLoading, LOCAL_MP_MODES, resolveLocalMpModeId } from '../src/ui/mode-ui-policy';
import { installFakeDom, type FakeElement } from './fake-dom';
import { makeTestLevel } from './helpers';

const cssHooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: 'data:text/javascript,export default "";', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => cssHooks.deregister());

const ROOT = join(import.meta.dirname, '..');

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function makeFakeAudioContext() {
  const oscillators: Array<{ type: string; frequency: { value: number; setValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void }; connect(dest: unknown): unknown; start(): void; stop(): void; disconnect(): void; onended: (() => void) | null }> = [];
  const gainNodes: Array<{ gain: { value: number; setValueAtTime(v: number, t: number): void; linearRampToValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void; setTargetAtTime(v: number, t: number, tc: number): void; cancelScheduledValues(t: number): void }; connect(dest: unknown): unknown; disconnect(): void }> = [];
  const context = {
    state: 'running' as AudioContextState,
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    createGain() {
      const node = {
        gain: {
          value: 1,
          setValueAtTime(v: number) { this.value = v; },
          linearRampToValueAtTime(v: number) { this.value = v; },
          exponentialRampToValueAtTime(v: number) { this.value = v; },
          setTargetAtTime(v: number) { this.value = v; },
          cancelScheduledValues() {},
        },
        connect(dest: unknown) { return dest; },
        disconnect() {},
      };
      gainNodes.push(node);
      return node;
    },
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          value: 440,
          setValueAtTime(v: number) { this.value = v; },
          exponentialRampToValueAtTime(v: number) { this.value = v; },
        },
        connect(dest: unknown) { return dest; },
        start() {},
        stop() { this.onended?.(); },
        disconnect() {},
        onended: null as (() => void) | null,
      };
      oscillators.push(osc);
      return osc;
    },
    createBuffer(_ch: number, len: number) {
      const data = new Float32Array(len);
      return {
        duration: len / 44100,
        length: len,
        sampleRate: 44100,
        numberOfChannels: 1,
        getChannelData: () => data,
      };
    },
    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        connect(dest: unknown) { return dest; },
        start() {},
        stop() {},
        disconnect() {},
        onended: null as (() => void) | null,
      };
    },
    createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: { value: 1000, setValueAtTime() {} },
        Q: { value: 1, setValueAtTime() {} },
        connect(dest: unknown) { return dest; },
        disconnect() {},
      };
    },
  };
  return { context: context as unknown as AudioContext, oscillators, gainNodes };
}

test('Track 3B: custom ModeCapabilities opt into Zeal, deterministic seed, instant respawn, and in-stride miracles without mode === sprint', () => {
  assert.equal(MODE_CAPABILITIES.casual.zealEnabled, false);
  assert.equal(MODE_CAPABILITIES.casual.instantRespawn, false);
  assert.equal(MODE_CAPABILITIES.casual.deterministicDefaultSeed, false);
  assert.equal(MODE_CAPABILITIES.casual.sprintNoticeFactor, false);
  assert.equal(MODE_CAPABILITIES.casual.inStrideMiracles, false);
  assert.equal(MODE_CAPABILITIES.casual.quickRetryAllowed, false);

  assert.equal(MODE_CAPABILITIES.sprint.zealEnabled, true);
  assert.equal(MODE_CAPABILITIES.sprint.instantRespawn, true);
  assert.equal(MODE_CAPABILITIES.sprint.deterministicDefaultSeed, true);
  assert.equal(MODE_CAPABILITIES.sprint.sprintNoticeFactor, true);
  assert.equal(MODE_CAPABILITIES.sprint.inStrideMiracles, true);
  assert.equal(MODE_CAPABILITIES.sprint.quickRetryAllowed, true);

  const id = 'daily-shift-cap-test';
  const capabilities = modeCapabilities(id, {
    zealEnabled: true,
    instantRespawn: true,
    deterministicDefaultSeed: true,
    sprintNoticeFactor: true,
    inStrideMiracles: true,
    quickRetryAllowed: true,
  });
  const unregister = registerGameMode({
    capabilities,
    create: () => ({ id, capabilities }),
  });

  try {
    const level = makeTestLevel({
      sprint: { seed: 7777, bronzeSeconds: 90, silverSeconds: 70, goldSeconds: 50, deitySeconds: 35 },
      ponds: [{ x1: 420, x2: 520, surfaceY: 1800, bottomY: 1880 }],
    });
    const sim = new Sim({ level, modeId: id });
    assert.equal(sim.mode, 'casual', 'custom mode does not need legacy mode === sprint');
    assert.equal(sim.seed, 7777, 'deterministicDefaultSeed uses level.sprint.seed automatically');
    assert.equal(sim.capabilities.quickRetryAllowed, true);

    // Zeal boosts and persists into peakZeal automatically via capabilities.zealEnabled.
    sim.boostZeal(0.6);
    assert.ok(sim.gary.zeal >= 0.59, 'boostZeal activates via capabilities.zealEnabled');
    assert.ok(sim.gary.zealSpeedFactor(sim.now) > SPRINT.baseSpeedFactor, 'zealSpeedFactor scales via capabilities');

    // In-stride miracle does not force Gary into pray state and emits inStride: true.
    sim.debugTriggerMiracle('gust');
    const shrineEv = sim.drainEvents().find((ev) => ev.type === 'shrine');
    assert.ok(shrineEv && shrineEv.type === 'shrine');
    assert.equal(shrineEv.inStride, true);
    assert.notEqual(sim.gary.state, 'pray');

    // Instant respawn clears standing pause immediately.
    sim.gary.respawn(level.start.x, level.start.y, sim.now, false);
    sim.tick();
    assert.ok(sim.gary.drive !== 0, 'instantRespawn lets Gary walk immediately on respawn');

    // Shortened notice beat activates via sprintNoticeFactor.
    const simNotice = new Sim({
      level: makeTestLevel({ ponds: [{ x1: 240, x2: 340, surfaceY: 1800, bottomY: 1880 }] }),
      modeId: id,
    });
    let enteredNoticeAt = -1;
    let enteredObsessAt = -1;
    for (let i = 0; i < 300; i++) {
      simNotice.tick();
      if (enteredNoticeAt < 0 && simNotice.gary.state === 'notice') enteredNoticeAt = simNotice.now;
      if (enteredNoticeAt >= 0 && simNotice.gary.state === 'obsess') {
        enteredObsessAt = simNotice.now;
        break;
      }
    }
    assert.ok(enteredNoticeAt >= 0 && enteredObsessAt > enteredNoticeAt);
    const noticeDur = enteredObsessAt - enteredNoticeAt;
    assert.ok(
      noticeDur < GARY.noticeMs * 0.85,
      `expected shortened sprint notice duration (${noticeDur} ms < ${GARY.noticeMs * 0.85} ms)`,
    );
  } finally {
    unregister();
  }
});

test('Track 3B: custom MountainDirector drives Avalanche chase mode and HallMonitor punt spans without level.resort or level.audacity', () => {
  // Architectural guard: hazards and gary.ts must not read level.resort/level.audacity or import level files.
  for (const rel of ['src/sim/hazards/avalanche.ts', 'src/sim/hazards/hall-monitor.ts', 'src/sim/gary.ts']) {
    const src = stripComments(readFileSync(join(ROOT, rel), 'utf8'));
    assert.doesNotMatch(src, /level\??\.(?:resort|audacity)\b/, `${rel} must not branch on level.resort / level.audacity`);
    assert.doesNotMatch(src, /from\s+['"]\.\.?\/levels\/(?:resort|mt-audacity)['"]/, `${rel} must not import level data directly`);
  }

  // Built-in Mt. Wipeout and Mt. Audacity preserve director-derived metadata.
  const wipeoutSim = new Sim({ level: buildLevel('mt-wipeout'), seed: 42 });
  assert.equal(wipeoutSim.avalancheBehavior?.mode, 'chase');
  assert.equal(wipeoutSim.avalancheBehavior, wipeoutSim.avalancheBehavior, 'avalancheBehavior should be cached without per-tick allocation');
  assert.ok((wipeoutSim.avalancheBehavior?.bridgeGapSpans?.length ?? 0) > 0);
  assert.ok(wipeoutSim.trialPhysics !== undefined);
  assert.equal(wipeoutSim.trialPhysics, wipeoutSim.trialPhysics, 'trialPhysics should be cached without per-tick allocation');
  assert.equal(wipeoutSim.gary.trialPhysics, true);
  // Live ?tune mutation of WIPEOUT.summitSpeed must flow through the cached trialPhysics getter.
  const origSummitSpeed = WIPEOUT.summitSpeed;
  try {
    WIPEOUT.summitSpeed = origSummitSpeed + 1.5;
    assert.equal(wipeoutSim.trialPhysics.minLaunchVx, origSummitSpeed + 1.5);
  } finally {
    WIPEOUT.summitSpeed = origSummitSpeed;
  }

  const audacitySim = new Sim({ level: buildLevel('mt-audacity'), seed: 42 });
  assert.ok(audacitySim.puntTargetSpans().length > 0);

  // Custom director supplies chase avalanche & punt void span on a plain test level.
  const unregister = registerMountainDirector({
    key: 'wave3b-custom-director',
    fromLevel: (_sim, lvl) =>
      lvl.id === 'wave3b-custom-level'
        ? {
            tick() {},
            gust() {},
            reset() {},
          }
        : undefined,
    avalancheBehavior: (lvl) =>
      lvl.id === 'wave3b-custom-level'
        ? { mode: 'chase', bridgeGapSpans: [[340, 460]] }
        : undefined,
    puntTargetSpans: (lvl) =>
      lvl.id === 'wave3b-custom-level'
        ? [{ x1: 680, x2: 780, deckY: 500 }]
        : [],
  });

  try {
    const level = makeTestLevel({
      id: 'wave3b-custom-level',
      surface: [
        { x: 0, y: 500 },
        { x: 340, y: 500 },
        { x: 400, y: 760 },
        { x: 460, y: 500 },
        { x: 1600, y: 500 },
      ],
      avalanches: [{ ridgeX: 120, triggerX: 200, runoutX: 1200 }],
      hallMonitors: [{ minX: 520, maxX: 600, y: 460 }],
    });
    const sim = new Sim({ level, seed: 11 });
    const av = sim.hazardsOf(Avalanche)[0];
    assert.ok(av);
    assert.equal(av.avalancheMode, 'chase');
    assert.ok(
      Math.abs(av.flowY(400) - 500) < 5,
      `chase avalanche should bridge custom ravine at lip height (~500), got ${av.flowY(400)}`,
    );

    const monitor = sim.hazardsOf(WingedHallMonitor)[0];
    assert.ok(monitor);
    // Punt target span sits uphill at x=[680, 780], so computePuntVelocity aims uphill (+x) into the void!
    const punt = (monitor as unknown as { computePuntVelocity(g: Sim['gary']): { vx: number; vy: number } }).computePuntVelocity(sim.gary);
    assert.ok(punt.vx > 0, `HallMonitor should aim eviction toward custom director void (+x), got vx=${punt.vx}`);
  } finally {
    unregister();
  }
});

test('Track 3B: polymorphic Hazard deck, field, crosswind, and projectile synergy hooks work without core sim edits', () => {
  const level = makeTestLevel({
    windZones: [{ x1: -100, x2: 1400, dir: 1 }],
    crumbleBridges: [{ x1: 300, x2: 420, y: 1740 }],
  });
  const sim = new Sim({ level, seed: 5, loadout: ['gust', 'chrono', 'boulder'] });

  let phaseCalls = 0;
  let fieldCalls = 0;
  let crosswindCalls = 0;
  let smashed = false;

  const customProjBody = Matter.Bodies.circle(260, 1740, 18, { label: 'customProj' });
  Matter.Body.setVelocity(customProjBody, { x: -4, y: 0 });
  Matter.Composite.add(sim.world, customProjBody);

  const customDeckAndField: Hazard = {
    kind: 'movingPlatform',
    id: nextHazardId(),
    lureText: '',
    lureRadius: 0,
    ignoredUntil: 0,
    passed: false,
    removed: false,
    lurePoint: () => ({ x: 500, y: 1700 }),
    alluring: () => false,
    checkPassed() {},
    obsess: () => false,
    update() {},
    reset() {},
    shouldPhaseOneWay() {
      phaseCalls++;
      return false;
    },
    getThinDeck: () => ({ x1: 480, x2: 560, topY: 1700 }),
    applyFieldForce() {
      fieldCalls++;
    },
    onCrosswind() {
      crosswindCalls++;
    },
    owns: (b) => b === customProjBody,
    getSynergyProjectile: () => ({
      body: customProjBody,
      radius: 18,
      chronoFreezable: true,
      wreckingEligible: true,
    }),
  };

  const customTarget: Hazard = {
    kind: 'bear',
    id: nextHazardId(),
    lureText: '',
    lureRadius: 0,
    ignoredUntil: 0,
    passed: false,
    removed: false,
    lurePoint: () => ({ x: 310, y: 1740 }),
    alluring: () => false,
    checkPassed() {},
    obsess: () => false,
    update() {},
    reset() {},
    getProjectileSmashTarget: () =>
      smashed
        ? null
        : {
            x: 310,
            y: 1740,
            radius: 36,
            onHit: () => {
              smashed = true;
            },
          },
  };

  sim.addHazard(customDeckAndField);
  sim.addHazard(customTarget);

  // Fast downward fall over customDeckAndField's thin deck triggers anti-tunneling catch.
  sim.gary.ignoreImpactUntil = sim.now + 1000;
  Matter.Body.setPosition(sim.gary.body, { x: 520, y: 1700 - GARY.radius - 4 });
  sim.gary.previousY = 1700 - GARY.radius - 4;
  Matter.Body.setVelocity(sim.gary.body, { x: 0, y: 18 });
  sim.gary.prevVel = { x: 0, y: 18 };
  sim.tick();

  assert.ok(phaseCalls > 0, 'Sim.shouldPhaseOneWay should query custom Hazard.shouldPhaseOneWay');
  assert.ok(fieldCalls > 0, 'Sim.tick should invoke custom Hazard.applyFieldForce');
  assert.ok(
    Math.abs(sim.gary.feetY - 1700) <= 6,
    `custom Hazard.getThinDeck should catch fast fall near y=1700, got feetY=${sim.gary.feetY}`,
  );

  // Collapsed CrumbleBridge returns null from getThinDeck so Gary doesn't catch mid-air on an absent bridge.
  const bridge = sim.hazardsOf(CrumbleBridge)[0];
  assert.ok(bridge.getThinDeck() !== null);
  bridge.state = 'collapsed';
  assert.equal(bridge.getThinDeck(), null);

  // Chrono freezes the custom projectile via getSynergyProjectile, banks a Gust, and Time Bomb smashes customTarget!
  Matter.Body.setPosition(customProjBody, { x: 260, y: 1740 });
  Matter.Body.setVelocity(customProjBody, { x: -0.5, y: 0 });
  sim.powers.cast('chrono', { kind: 'spot', x: 260, y: 1740 });
  for (let i = 0; i < 20 && !sim.powers.isBodyChronoFrozen(customProjBody); i++) sim.tick();
  assert.equal(sim.powers.isBodyChronoFrozen(customProjBody), true, 'Chrono should freeze custom SynergyProjectile');
  sim.powers.cast('gust', { kind: 'drag', x0: 230, y0: 1740, x1: 380, y1: 1740 });
  // Advance past wind telegraph & chrono release so both onCrosswind and Time Bomb fire.
  for (let i = 0; i < 480; i++) {
    sim.tick();
    if (smashed && crosswindCalls > 0) break;
  }
  assert.equal(smashed, true, 'Time Bomb should smash custom ProjectileSmashTarget');
  assert.ok(crosswindCalls > 0, 'stepCrosswind should notify custom Hazard.onCrosswind');
});

test('Track 3B: LOCAL_MP_MODES unifies Lobby and LevelLoading metadata, and Input respects custom isLocalMp capabilities', async () => {
  const { CoopLobby } = await import('../src/ui/coop-lobby');
  const { LevelLoadingOverlay } = await import('../src/ui/level-loading');
  assert.deepEqual(
    LOCAL_MP_MODES.map((m) => m.id),
    ['coop', 'auditor', 'friend', 'doubleBooking'],
  );

  const inputCfg = { mode: 'kbm-pad' as const };
  assert.equal(resolveLocalMpModeId({ coop: { ruleset: 'split' }, input: inputCfg }), 'coop');
  const coopSplit = buildLocalMpLoading({ coop: { ruleset: 'split' }, input: inputCfg });
  const coopShared = buildLocalMpLoading({ coop: { ruleset: 'shared' }, input: inputCfg });
  const auditorLoading = buildLocalMpLoading({ auditorShift: { guardianActor: 1, auditorActor: 2, shiftLength: 'quick', round: 1 }, input: inputCfg });
  const friendLoading = buildLocalMpLoading({ friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'full', round: 1 }, input: inputCfg });
  const doubleQuick = buildLocalMpLoading({ doubleBooking: { shiftLength: 'quick' }, input: inputCfg });
  const doubleFull = buildLocalMpLoading({ doubleBooking: { shiftLength: 'full' }, input: inputCfg });

  assert.equal(auditorLoading.kind, 'auditor');
  assert.ok(coopSplit.detailLabel.trim().length > 0 && coopShared.detailLabel.trim().length > 0);
  assert.notEqual(coopSplit.detailLabel, coopShared.detailLabel);
  assert.ok(friendLoading.quoteLabel.trim().length > 0);
  assert.ok(doubleQuick.detailLabel.trim().length > 0 && doubleFull.detailLabel.trim().length > 0);
  assert.notEqual(doubleQuick.detailLabel, doubleFull.detailLabel);
  assert.equal(
    new Set([coopSplit.quoteLabel, auditorLoading.quoteLabel, friendLoading.quoteLabel, doubleQuick.quoteLabel]).size,
    4,
    'each local MP mode loading card should expose a distinct quoteLabel',
  );

  const dom = installFakeDom();
  try {
    const lobbyHost = dom.document.createElement('div') as unknown as HTMLElement;
    const lobby = new CoopLobby(lobbyHost, {
      isLevelUnlocked: () => true,
      onStart() {},
      onBack() {},
      onCue() {},
    });
    lobby.show();
    const root = lobbyHost as unknown as FakeElement;
    const labels: string[] = [];
    const walk = (n: FakeElement) => {
      if (n.classList.contains('coop-mode-label')) labels.push(n.textContent);
      for (const ch of n.children) walk(ch);
    };
    walk(root);
    assert.deepEqual(labels, LOCAL_MP_MODES.map((m) => m.label));

    // LevelLoadingOverlay accepts custom future localMp kinds without edits.
    const loadHost = dom.document.createElement('div') as unknown as HTMLElement;
    const overlay = new LevelLoadingOverlay(loadHost, {
      entry: getLevel('tutorial')!,
      isReducedMotion: () => true,
      onDeploy() {},
      localMp: {
        kind: 'lunar-relay',
        modeLabel: 'Lunar Relay',
        detailLabel: 'Night Shift · 2P',
        quoteLabel: 'NIGHT SHIFT:',
        quoteText: 'pass the moon baton.',
      },
    });
    assert.equal(overlay.root.dataset.localMp, 'lunar-relay');
    overlay.dispose();

    // Input honors custom registered isLocalMp mode via sim.capabilities without hardcoded mode fields.
    const customMpId = 'wave3b-custom-mp';
    const customMpCaps = modeCapabilities(customMpId, { isLocalMp: true });
    const unregister = registerGameMode({
      capabilities: customMpCaps,
      create: () => ({ id: customMpId, capabilities: customMpCaps }),
    });
    try {
      const mpSim = new Sim({ level: makeTestLevel(), modeId: customMpId, seed: 3 });
      const canvas = dom.document.createElement('canvas') as unknown as HTMLCanvasElement;
      const fakeRenderer = {
        canvas,
        screenToWorld: (x: number, y: number) => ({ x, y }),
        worldToScreen: (x: number, y: number) => ({ x, y }),
      };
      const input = new Input(fakeRenderer as never, () => mpSim, () => {});
      assert.equal(input.coopActive, true);
      assert.equal(input.p1Color, 0xffd447);
      assert.equal(input.p2Color, 0x5cc8ff);
    } finally {
      unregister();
    }
  } finally {
    dom.restore();
  }
});

test('Track 3B: Score and PromotionAudio scale cleanly to Night Shift / expansion tracks, themes, and powers', async () => {
  // Score classifies future climb track names automatically while excluding UI & cutscene tracks.
  assert.equal(isClimbMusicTrack('climb'), true);
  assert.equal(isClimbMusicTrack('audacity'), true);
  assert.equal(isClimbMusicTrack('lunar'), true);
  assert.equal(isClimbMusicTrack('menu'), false);
  assert.equal(isClimbMusicTrack('editor'), false);
  assert.equal(isClimbMusicTrack('summary'), false);
  assert.equal(isClimbMusicTrack('ending'), false);
  assert.equal(isClimbMusicTrack('cutscene-007a-night-shift'), false);

  const fake = makeFakeAudioContext();
  const shared = new SharedAudioContext(() => fake.context);
  shared.ensure();
  const failingLoader = new AudioLoader(shared, {
    scheduleIdle: (fn) => fn(),
    fetchClip: async () => null,
    fetchTrack: async () => null,
  });
  const score = new Score(fake.context, fake.context.destination, failingLoader);
  score.setTrack('lunar' as never);
  await Promise.resolve();
  await Promise.resolve();
  const gainsBefore = fake.gainNodes.length;
  score.update(false);
  assert.ok(fake.gainNodes.length > gainsBefore, 'unlisted future mountain track should still trigger climb synth fallback');

  // PromotionAudio registries allow expansion themes & spot powers and fall back safely when unregistered.
  const sfxBus = fake.context.createGain();
  const musicBus = fake.context.createGain();
  const promo = new PromotionAudio(fake.context, sfxBus, musicBus);

  const unregTheme = registerMountainRevealAudio('lunar', { sweepFreq: 2400, chord: [60, 67, 74] });
  let customPowerCalled = 0;
  const unregPower = registerPowerAcquireAudio('gravityWell', (api, t) => {
    customPowerCalled++;
    api.bell(72, t, 0.5, 0.08);
  });
  try {
    assert.deepEqual(getMountainRevealAudio('lunar'), { sweepFreq: 2400, chord: [60, 67, 74] });
    const oscBefore = fake.oscillators.length;
    promo.play({ type: 'mountainReveal', theme: 'lunar' });
    assert.ok(fake.oscillators.length > oscBefore, 'registered reveal theme should synthesize its sparkle chord');

    promo.play({ type: 'powerAcquire', power: 'gravityWell' });
    assert.equal(customPowerCalled, 1, 'registered powerAcquire handler should run for expansion powers');
  } finally {
    unregTheme();
    unregPower();
  }

  // Unregistered theme / power falls back cleanly without throwing.
  const oscFallbackBefore = fake.oscillators.length;
  promo.play({ type: 'mountainReveal', theme: 'unregistered-theme' });
  promo.play({ type: 'powerAcquire', power: 'unregistered-power' });
  assert.ok(fake.oscillators.length > oscFallbackBefore);
});
