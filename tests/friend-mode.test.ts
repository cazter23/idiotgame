import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { registerHooks } from 'node:module';
import { FRIEND_MODE, GARY, TICK_MS } from '../src/sim/config';
import {
  evaluateFriendMatch,
  resolveFriendGoalX,
  swapFriendModeForRound2,
  type FriendModeConfig,
  type FriendRoundResult,
} from '../src/sim/friend-mode';
import { LINES } from '../src/sim/lines';
import { Sim } from '../src/sim/sim';
import { CareerStore } from '../src/ui/career-store';
import { HapticsController } from '../src/ui/haptics';
import { BESTS_KEY, RunSummary } from '../src/ui/run-summary';
import { SettingsStore } from '../src/ui/settings';
import { FakeElement, installFakeDom } from './fake-dom';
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

function ticks(sim: Sim, n: number) {
  const events = [];
  for (let i = 0; i < n; i++) {
    sim.tick();
    events.push(...sim.drainEvents());
  }
  return events;
}

function makeFriendSim(
  config: Partial<FriendModeConfig> = {},
  levelOverrides: Parameters<typeof makeTestLevel>[0] = {},
) {
  const fullConfig: FriendModeConfig = {
    guardianActor: 1,
    garyActor: 2,
    shiftLength: 'full',
    round: 1,
    ...config,
  };
  return new Sim({
    level: makeTestLevel(levelOverrides),
    seed: 91,
    startX: 240,
    loadout: ['gust', 'earth', 'boulder'],
    friendMode: fullConfig,
  });
}

function walk(root: FakeElement, visit: (node: FakeElement) => void) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function byClass(root: FakeElement, cls: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.classList.contains(cls)) found = node;
  });
  return found;
}

function byText(root: FakeElement, tag: string, text: string): FakeElement | null {
  let found: FakeElement | null = null;
  walk(root, (node) => {
    if (!found && node.tag === tag && node.textContent === text) found = node;
  });
  return found;
}

test('Playable Gary forward bias, reverse braking, jump, Ragdoll Dive/Hug Lunge, and AI lure suppression', () => {
  // 1) Natural forward uphill momentum when holding neutral.
  const neutralSim = makeFriendSim();
  assert.equal(neutralSim.isLocalMp, true);
  assert.ok(neutralSim.friend);
  const startX = neutralSim.gary.x;
  ticks(neutralSim, 45);
  assert.ok(neutralSim.gary.x > startX + 30, 'neutral input should still drift/walk Gary forward uphill');

  // 2) Sprint forward is faster than neutral; reverse braking moves left slower than forward walk.
  const sprintSim = makeFriendSim();
  sprintSim.setFriendInput({ moveX: 1 });
  ticks(sprintSim, 45);
  const sprintDist = sprintSim.gary.x - startX;
  assert.ok(sprintDist > neutralSim.gary.x - startX + 15, 'moveX = 1 should sprint faster than neutral bias');

  const reverseSim = makeFriendSim();
  ticks(reverseSim, 10); // settle on ground
  const revStart = reverseSim.gary.x;
  reverseSim.setFriendInput({ moveX: -1 });
  ticks(reverseSim, 45);
  const revDist = revStart - reverseSim.gary.x;
  assert.ok(revDist > 10, 'moveX = -1 should brake/walk backwards');
  assert.ok(revDist < sprintDist * 0.6, 'reverse speed must be capped well below forward sprint speed');

  // 3) Jump impulse + cooldown + garyCue hop event with garyActor.
  const jumpSim = makeFriendSim();
  ticks(jumpSim, 15);
  assert.equal(jumpSim.gary.grounded(jumpSim.now), true);
  jumpSim.setFriendInput({ jumpPressed: true });
  const jumpEvs = ticks(jumpSim, 1);
  assert.ok(jumpSim.gary.body.velocity.y < -FRIEND_MODE.jumpVel * 0.8, 'jumpPressed should launch Gary upward');
  assert.equal(jumpSim.friend!.stats.jumps, 1);
  assert.ok(jumpEvs.some((e) => e.type === 'garyCue' && e.kind === 'hop' && e.actor === 2));

  // Immediate re-jump during cooldown is ignored even if grounded.
  jumpSim.gary.lastGroundAt = jumpSim.now;
  jumpSim.setFriendInput({ jumpPressed: true });
  ticks(jumpSim, 1);
  assert.equal(jumpSim.friend!.stats.jumps, 1, 'jump cooldown should block immediate recast');

  // 4) Ragdoll Dive / Hug Lunge impulse, cooldown, garyDive event, and LINES.friendDive shout.
  const diveSim = makeFriendSim();
  ticks(diveSim, 15);
  diveSim.setFriendInput({ moveX: 1, divePressed: true });
  const diveEvs = ticks(diveSim, 1);
  assert.equal(diveSim.friend!.stats.dives, 1);
  assert.ok(diveSim.gary.diveUntil > diveSim.now, 'dive should activate diveUntil window');
  assert.ok(diveSim.gary.diveCooldownUntil > diveSim.now, 'dive should set diveCooldownUntil');
  assert.ok(diveSim.gary.body.velocity.x >= FRIEND_MODE.diveVx * 0.85, 'dive should launch Gary horizontally');
  assert.ok(diveSim.gary.body.velocity.y < -FRIEND_MODE.diveVy * 0.7, 'dive should launch Gary slightly upward');
  assert.ok(LINES.friendDive.includes(diveSim.gary.speech.text), `expected friendDive shout, got "${diveSim.gary.speech.text}"`);
  assert.ok(diveEvs.some((e) => e.type === 'garyDive' && e.dir === 1 && e.actor === 2));

  // Immediate second dive during cooldown is blocked.
  diveSim.setFriendInput({ divePressed: true });
  ticks(diveSim, 1);
  assert.equal(diveSim.friend!.stats.dives, 1, 'dive cooldown should block immediate recast');

  // After cooldown expires, diving again works.
  ticks(diveSim, Math.ceil((FRIEND_MODE.diveCooldownMs + 80) / TICK_MS));
  diveSim.setFriendInput({ moveX: -1, divePressed: true });
  const dive2Evs = ticks(diveSim, 1);
  assert.equal(diveSim.friend!.stats.dives, 2);
  assert.ok(dive2Evs.some((e) => e.type === 'garyDive' && e.dir === -1 && e.actor === 2));

  // 5) AI lure suppression + Guardian powers still work + Playable Gary cannot cast Guardian powers.
  const bearSim = makeFriendSim({}, { bears: [{ minX: 350, maxX: 430, y: 500 }] });
  bearSim.setFriendInput({ moveX: 0 });
  let everNoticedOrObsessed = false;
  for (let i = 0; i < 60; i++) {
    bearSim.tick();
    bearSim.drainEvents();
    if (bearSim.gary.state === 'notice' || bearSim.gary.state === 'obsess' || bearSim.gary.target !== null) {
      everNoticedOrObsessed = true;
    }
  }
  assert.equal(everNoticedOrObsessed, false, 'Playable Gary must never be hijacked by AI notice/obsess lures');

  // Playable Gary actor (P2) cannot cast Guardian powers, while Guardian (P1) can.
  const faithBefore = bearSim.powers.energy;
  bearSim.powers.cast('earth', { kind: 'spot', x: 340, y: 460 }, 2);
  assert.equal(bearSim.powers.energy, faithBefore, 'Playable Gary actor must not cast Guardian powers');
  bearSim.powers.cast('earth', { kind: 'spot', x: 340, y: 460 }, 1);
  assert.ok(bearSim.powers.energy < faithBefore, 'Guardian actor must be able to cast powers normally');
});

test('Anti-stall Sun Pull triggers after 4 s without advancing, overrides leftward braking, and resets on advance/respawn', () => {
  const sim = makeFriendSim();
  ticks(sim, 15);

  // Build up ~2 s of stall timer, then advance past watermark + sunPullAdvancePx -> resets stallMs cleanly.
  sim.setFriendInput({ moveX: -1 });
  ticks(sim, 80);
  assert.ok(sim.friend!.stallMs >= 1800, 'holding left without advancing should accumulate stallMs');

  const watermarkBefore = sim.friend!.stallWatermarkX;
  sim.setFriendInput({ moveX: 1 });
  let resetSeen = false;
  for (let i = 0; i < 180; i++) {
    sim.tick();
    sim.drainEvents();
    if (sim.friend!.stallWatermarkX > watermarkBefore + FRIEND_MODE.sunPullAdvancePx * 0.5 && sim.friend!.stallMs === 0) {
      resetSeen = true;
      break;
    }
  }
  assert.equal(resetSeen, true, 'advancing past watermark + sunPullAdvancePx should reset stallMs to 0');

  // Hold leftward braking -> Sun Pull triggers faster (sunPullReverseRate) and pulls Gary uphill despite moveX = -1!
  sim.setFriendInput({ moveX: -1 });
  const triggerTicks = Math.ceil((FRIEND_MODE.sunPullDelayMs / FRIEND_MODE.sunPullReverseRate + 250) / TICK_MS);
  const evs = ticks(sim, triggerTicks);
  const sunPullEv = evs.find((e) => e.type === 'sunPull');
  assert.ok(sunPullEv && sunPullEv.type === 'sunPull' && sunPullEv.actor === 2, 'Sun Pull should fire after accelerated reverse stall');
  assert.equal(sim.friend!.stats.sunPulls, 1);
  assert.ok(sim.gary.sunPullUntil > sim.now);

  // While Sun Pull is active, holding moveX = -1 still drives Gary forward uphill!
  const xAtPull = sim.gary.x;
  sim.setFriendInput({ moveX: -1 });
  ticks(sim, 45);
  assert.ok(sim.gary.x > xAtPull + 60, 'Sun Pull must override leftward braking and pull Gary briskly uphill');

  // Respawn resets stallMs, stallWatermarkX, and sunPullUntil cleanly.
  sim.killGary('Test fall.', 'splat', true);
  for (let i = 0; i < Math.ceil((GARY.respawnMs + 150) / TICK_MS); i++) {
    sim.tick();
    if (sim.drainEvents().some((e) => e.type === 'respawn')) break;
  }
  assert.equal(sim.gary.alive, true);
  assert.equal(sim.friend!.stallMs, 0);
  assert.equal(sim.gary.sunPullUntil, 0);
  assert.equal(sim.gary.diveUntil, 0);
  assert.equal(sim.friend!.stallWatermarkX, sim.checkpoint.x);
});

test('2-round role swap match rules: fewest deaths, time tiebreak, 10-death mercy cap, early cutoff, and Quick Shift', () => {
  const mkResult = (overrides: Partial<FriendRoundResult>): FriendRoundResult => ({
    round: 1,
    guardianActor: 1,
    garyActor: 2,
    deaths: 1,
    timeMs: 42_000,
    shrines: 2,
    progress: 1,
    reachedGoal: true,
    mercyEnded: false,
    earlyCutoff: false,
    garyStats: { jumps: 5, dives: 3, sunPulls: 1 },
    ...overrides,
  });

  // Fewest deaths wins -> PROMOTED / FIRED.
  const byDeaths = evaluateFriendMatch(
    mkResult({ round: 1, guardianActor: 1, garyActor: 2, deaths: 1, timeMs: 60_000 }),
    mkResult({ round: 2, guardianActor: 2, garyActor: 1, deaths: 2, timeMs: 30_000 }),
  );
  assert.equal(byDeaths.winner, 1);
  assert.equal(byDeaths.reason, 'deaths');
  assert.equal(byDeaths.stampFor(1), 'PROMOTED');
  assert.equal(byDeaths.stampFor(2), 'FIRED');

  // Time tiebreak on equal deaths.
  const byTime = evaluateFriendMatch(
    mkResult({ round: 1, guardianActor: 1, garyActor: 2, deaths: 2, timeMs: 55_000 }),
    mkResult({ round: 2, guardianActor: 2, garyActor: 1, deaths: 2, timeMs: 49_000 }),
  );
  assert.equal(byTime.winner, 2);
  assert.equal(byTime.reason, 'time');

  // Both hit 10-death mercy cap -> furthest progress wins; equal progress -> MUTUALLY DOOMED.
  const byProgress = evaluateFriendMatch(
    mkResult({ round: 1, guardianActor: 1, garyActor: 2, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.35 }),
    mkResult({ round: 2, guardianActor: 2, garyActor: 1, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.62 }),
  );
  assert.equal(byProgress.winner, 2);
  assert.equal(byProgress.reason, 'progress');

  const tiedMercy = evaluateFriendMatch(
    mkResult({ round: 1, guardianActor: 1, garyActor: 2, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.5 }),
    mkResult({ round: 2, guardianActor: 2, garyActor: 1, deaths: 10, reachedGoal: false, mercyEnded: true, progress: 0.5 }),
  );
  assert.equal(tiedMercy.tied, true);
  assert.equal(tiedMercy.winner, null);
  assert.equal(tiedMercy.stampFor(1), 'MUTUALLY DOOMED');
  assert.equal(tiedMercy.stampFor(2), 'MUTUALLY DOOMED');

  // 10-death mercy cap ends Round 1 immediately in Sim.
  const mercySim = makeFriendSim({ round: 1 });
  for (let d = 0; d < FRIEND_MODE.mercyDeathCap; d++) {
    if (!mercySim.gary.alive) {
      for (let t = 0; t < 240 && !mercySim.gary.alive; t++) mercySim.tick();
      mercySim.drainEvents();
    }
    mercySim.killGary('Test casualty.', 'splat', true);
  }
  const mercyEvs = mercySim.drainEvents();
  assert.ok(mercyEvs.some((e) => e.type === 'friendRoundEnd' && e.reason === 'mercy'));
  assert.equal(mercySim.friend!.roundEnded, true);
  assert.equal(mercySim.friend!.mercyEnded, true);

  // Round 2 early cutoff when R2 deaths strictly exceed clean R1 death count.
  const r1Config: FriendModeConfig = { guardianActor: 1, garyActor: 2, shiftLength: 'full', round: 1 };
  const r2Config = swapFriendModeForRound2(r1Config, mkResult({ deaths: 1, reachedGoal: true, mercyEnded: false }));
  assert.equal(r2Config.guardianActor, 2);
  assert.equal(r2Config.garyActor, 1);
  assert.equal(r2Config.targetDeaths, 1);
  assert.equal(r2Config.round1Clean, true);

  const cutoffSim = makeFriendSim(r2Config);
  cutoffSim.killGary('Death 1.', 'splat', true);
  assert.equal(cutoffSim.friend!.roundEnded, false, 'tying R1 deaths must not end Round 2 early');
  for (let t = 0; t < 240 && !cutoffSim.gary.alive; t++) cutoffSim.tick();
  cutoffSim.drainEvents();
  cutoffSim.killGary('Death 2.', 'splat', true);
  const cutoffEvs = cutoffSim.drainEvents();
  assert.ok(cutoffEvs.some((e) => e.type === 'friendRoundEnd' && e.reason === 'cutoff'));
  assert.equal(cutoffSim.friend!.earlyCutoff, true);

  // Quick Shift finishes at the checkpoint closest to 42% of the climb (or summit if < 2 checkpoints).
  const levelWithCps = makeTestLevel({ summitX: 1600, checkpoints: [{ x: 500 }, { x: 900 }, { x: 1300 }] });
  assert.equal(resolveFriendGoalX(levelWithCps, 'quick'), 500);
  assert.equal(resolveFriendGoalX(levelWithCps, 'full'), 1600);
  const quickGoalX = resolveFriendGoalX(levelWithCps, 'quick');
  const quickSim = new Sim({
    level: levelWithCps,
    seed: 19,
    startX: quickGoalX - 40,
    friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'quick', round: 1 },
  });
  let wonQuick = false;
  for (let i = 0; i < 180; i++) {
    quickSim.tick();
    if (quickSim.drainEvents().some((e) => e.type === 'friendRoundEnd' && e.reason === 'goal')) {
      wonQuick = true;
      break;
    }
  }
  assert.equal(wonQuick, true, 'Quick Shift should end as soon as Gary crosses the Quick Shift goal checkpoint');
  assert.ok(quickSim.gary.x < levelWithCps.summitX);
});

test('Input routing across Shared Keyboard, KBM+Pad (normal & swapDevices + keyup while paused), and 2 Controllers', async () => {
  const dom = installFakeDom();
  try {
    const { Input } = await import('../src/ui/input');
    const { GamepadController } = await import('../src/ui/gamepad');
    const canvas = new FakeElement('canvas');
    canvas.parentNode = new FakeElement('div');
    Object.defineProperty(canvas, 'parentElement', { value: canvas.parentNode, configurable: true });
    (canvas as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540 } as DOMRect);
    const renderer = {
      canvas: canvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: () => ({ x: 120, y: 120 }),
    };

    // 1) Shared Keyboard: P1 Guardian (Gold), P2 Playable Gary (Arrows / Enter / Right Shift / /)
    const sim1 = makeFriendSim({ guardianActor: 1, garyActor: 2 });
    const input = new Input(renderer as never, () => sim1, () => {});
    input.setCoopInput({ mode: 'shared-keyboard' });
    assert.equal(input.coopActive, true);
    assert.equal(input.p1Color, 0xffd447);
    assert.equal(input.p2Color, undefined);

    dom.dispatchWindow('keydown', { key: 'ArrowRight', code: 'ArrowRight', target: dom.document.body });
    assert.equal(sim1.friend!.input.moveX, 1);
    dom.dispatchWindow('keydown', { key: 'Enter', code: 'Enter', target: dom.document.body });
    assert.equal(sim1.friend!.input.jumpPressed, true);
    dom.dispatchWindow('keydown', { key: 'Shift', code: 'ShiftRight', location: 2, target: dom.document.body });
    assert.equal(sim1.friend!.input.divePressed, true);
    dom.dispatchWindow('keyup', { key: 'ArrowRight', code: 'ArrowRight', target: dom.document.body });
    assert.equal(sim1.friend!.input.moveX, 0);

    // 2) KBM + Pad with swapDevices: true (Playable Gary on KBM, Guardian on Controller) + keyup while paused!
    const sim2 = makeFriendSim({ guardianActor: 1, garyActor: 2 });
    const input2 = new Input(renderer as never, () => sim2, () => {});
    input2.setCoopInput({ mode: 'kbm-pad', swapDevices: true }); // pointerActor = 2 (Gary), pad 0 = 1 (Guardian)
    dom.dispatchWindow('keydown', { key: 'a', code: 'KeyA', target: dom.document.body });
    assert.equal(sim2.friend!.input.moveX, -1);
    dom.dispatchWindow('keydown', { key: 'w', code: 'KeyW', target: dom.document.body });
    assert.equal(sim2.friend!.input.jumpPressed, true);
    dom.dispatchWindow('keydown', { key: 's', code: 'KeyS', target: dom.document.body });
    assert.equal(sim2.friend!.input.divePressed, true);

    // Keyup while paused must clear the held KeyA so unpausing does not leave Gary stuck moving left!
    input2.paused = true;
    sim2.clearFriendInput();
    dom.dispatchWindow('keyup', { key: 'a', code: 'KeyA', target: dom.document.body });
    input2.paused = false;
    dom.dispatchWindow('keydown', { key: 'd', code: 'KeyD', target: dom.document.body });
    assert.equal(sim2.friend!.input.moveX, 1, 'released key while paused must not cancel subsequent movement');
    dom.dispatchWindow('keyup', { key: 'd', code: 'KeyD', target: dom.document.body });
    assert.equal(sim2.friend!.input.moveX, 0);

    // 3) 2 Controllers via GamepadController: Pad 0 = P1 Guardian, Pad 1 = P2 Playable Gary.
    const sim3 = makeFriendSim({ guardianActor: 1, garyActor: 2 });
    const input3 = new Input(renderer as never, () => sim3, () => {});
    input3.setCoopInput({ mode: 'two-pads' });
    const haptics = new HapticsController();
    const makePad = (index: number, axes: number[], pressedButtons: number[]) => ({
      index,
      connected: true,
      axes,
      buttons: Array.from({ length: 16 }, (_, idx) => ({
        pressed: pressedButtons.includes(idx),
        value: pressedButtons.includes(idx) ? 1 : 0,
      })),
    });
    let currentPads: unknown[] = [
      makePad(0, [0, 0, 0, 0], []),
      makePad(1, [0.9, 0, 0, 0], [0, 1]), // stick right + A (jump) + B (dive)
    ];
    Object.defineProperty(globalThis.navigator, 'getGamepads', {
      value: () => currentPads,
      configurable: true,
    });
    const gp = new GamepadController({
      renderer: renderer as never,
      input: input3,
      haptics,
      getSim: () => sim3,
      isGameplayActive: () => true,
      isMenuActive: () => false,
      onPause: () => {},
      onRestart: () => {},
      onRequisition: () => {},
      onActivity: () => {},
      onActiveChange: () => {},
    });
    gp.setCoopInput({ mode: 'two-pads' });
    gp.poll(1 / 60);
    assert.equal(sim3.friend!.input.moveX, 1);
    assert.equal(sim3.friend!.input.jumpPressed, true);
    assert.equal(sim3.friend!.input.divePressed, true);
    assert.equal(input3.p2.cursorClient, null, 'Playable Gary pad must never spawn a P2 aiming reticle');

    // Release stick & buttons -> moveX returns to 0.
    currentPads = [makePad(0, [0, 0, 0, 0], []), makePad(1, [0, 0, 0, 0], [])];
    gp.poll(1 / 60);
    assert.equal(sim3.friend!.input.moveX, 0);
    gp.dispose();
  } finally {
    dom.restore();
  }
});

test('Complete solo isolation, Shift Change -> Verdict flow, and unified Local MP lobby mode switching', async () => {
  const dom = installFakeDom();
  try {
    const { ClimbSession } = await import('../src/app/climb-session');
    const { Pause } = await import('../src/ui/pause');
    const career = new CareerStore();
    career.unlockAll();
    const priorBest = JSON.stringify({ tutorial: { fastestMs: 44444, fewestDeaths: 0 } });
    localStorage.setItem(BESTS_KEY, priorBest);
    const beforeCareer = JSON.stringify(career.value);
    (career as unknown as { recordWin: () => void }).recordWin = () => {
      throw new Error('Friend Mode must not call career.recordWin');
    };
    (career as unknown as { recordSimEvents: () => void }).recordSimEvents = () => {
      throw new Error('Friend Mode must not call career.recordSimEvents');
    };

    // 1) ClimbSession Round 1 -> Shift Change -> Round 2 (no reload, plays 'start' cue) -> Final Verdict.
    const intermissions: FriendRoundResult[] = [];
    const verdicts: Array<{ r1: FriendRoundResult; r2: FriendRoundResult }> = [];
    const playedCues: string[] = [];
    let prepareSimCalls = 0;
    let setSimCalls = 0;
    const requisition = { open: false, show() { this.open = true; }, close() { this.open = false; } };
    const session = new ClimbSession({
      container: new FakeElement('div') as unknown as HTMLElement,
      career,
      audio: {
        menu: { play(cue) { playedCues.push(cue); } },
        prepareLevel() {},
        prepareTrack: () => Promise.resolve(null),
        prepareEnding: () => Promise.resolve(null),
        playEndingCutsceneMusic() {},
        setMode() {},
        update() {},
        onEvents() {},
        playCutsceneCue() {},
        footstep() {},
      },
      settings: { value: { sprintGhost: false, autoPause: false, climbSpeed: 1 } as never },
      restartWipe: { covering: false, cancel() {}, run(fn) { fn(); } },
      reducedMotion: () => false,
      editor: {
        isPlaytesting: false,
        editor: null,
        customLevelDef: null,
        activeCustomDoc: null,
        activeCommunityCourse: null,
        closeEditorIfOpen() {},
        clearCustomCourse() {},
        recordCommunityAttemptIfActive() {},
        recordCommunityClear() {},
        onPlaytestSimEvents() {},
        restartPlaytest() {},
      },
      resetClock() {},
      getDebugTools: () => undefined,
      canRecordClean: true,
      initialLevelId: 'tutorial',
      invincibleParam: false,
      infFaithParam: false,
      initialMode: 'casual',
      initialModifiers: {},
      skipTitle: true,
      editorRequested: false,
    });
    session.attach({
      renderer: {
        canvas: {} as HTMLCanvasElement,
        renderer: {} as never,
        footContact: undefined,
        holdPorch: false,
        setSim() { setSimCalls++; },
        async prepareSim() { prepareSimCalls++; },
        render() {},
        setGarySkin() {},
        setSprintGhost() {},
        onEvents() {},
        playRestartArrival() {},
        visibleDiscoveries: () => [],
        garyHeadScreen: () => ({ x: 0, y: 0 }),
      },
      hud: {
        reset() {},
        setLoadout() {},
        setCinemascope() {},
        setSprintReference() {},
        showCitationToast() {},
        onEvents() {},
      },
      input: { paused: false, reset() {} },
      pause: {
        paused: false,
        onTitleScreen: false,
        isLoading: false,
        canRestart: true,
        setCutsceneActive() {},
        setEditorActive() {},
        selectLevel() {},
        getLoadout: () => ['gust', 'earth', 'boulder'] as const,
        resume() {},
        getSprintBest: () => null,
        getAllBests: () => ({}),
        getAllSprintBests: () => ({}),
        recordClimb() { throw new Error('Friend Mode must not call solo recordClimb'); },
        showFriendIntermission(_sim: Sim, r1: FriendRoundResult) { intermissions.push(r1); },
        showFriendVerdict(_sim: Sim, r1: FriendRoundResult, r2: FriendRoundResult) { verdicts.push({ r1, r2 }); },
        setLatestUnlocks() {},
        captureSummaryPhoto() {},
        openSummary() {},
        showSummary() {},
        setSprintLeaderboardState() {},
      },
      storyDirector: {
        isFilmOpen: false,
        isBusy: false,
        player: {} as never,
        registry: { registerLazy() {}, resolve: async () => undefined } as never,
        cancelAll() {},
        beginCeremony() { return () => {}; },
        checkEligibility: () => ({ play: true, reason: 'first-visit' as const, markHandledOnSkip: false }),
        playById: async () => true,
        playDefinition: async () => true,
        playLazy: async () => false,
        subscribeState: () => () => {},
      },
      promotionCeremony: { isOpen: false, destroy() {}, play: () => false },
      title: {
        clearTitleQuip() {},
        disposeTitle() {},
        setRunCallback() {},
        clearRunCallback() {},
        titleIsActive: () => false,
      },
      requisition,
      bindListeners: false,
    });

    await session.onPrepareLevel(
      {},
      'tutorial',
      () => {},
      'casual',
      ['gust', 'earth', 'boulder'],
      undefined,
      {
        friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'quick', round: 1 },
        input: { mode: 'shared-keyboard' },
      },
    );
    assert.equal(session.recordEligible, false);
    assert.equal(session.careerEligible, false);
    assert.equal(session.canRecordStory(), false);
    assert.equal(session.eligibleCampaignClimb(), false);
    assert.equal(session.chapter(), undefined);
    assert.equal(prepareSimCalls, 1);

    session.sim.debugForceWin();
    session.handleSimEvents(session.sim.drainEvents());
    assert.equal(intermissions.length, 1);

    const beforeSetSim = setSimCalls;
    session.startAuditorRound2(); // Shared Round 2 handoff button routes cleanly to Friend Mode Round 2
    assert.equal(playedCues.at(-1), 'start');
    assert.equal(prepareSimCalls, 1, 'Round 2 must not trigger a full asset reload');
    assert.equal(setSimCalls, beforeSetSim + 1);
    assert.equal(session.sim.friendMode?.round, 2);
    assert.equal(session.sim.friendMode?.guardianActor, 2);
    assert.equal(session.sim.friendMode?.garyActor, 1);
    assert.equal(session.canRecordStory(), false);

    session.sim.debugForceWin();
    session.handleSimEvents(session.sim.drainEvents());
    assert.equal(verdicts.length, 1);
    assert.equal(JSON.stringify(career.value), beforeCareer);
    assert.equal(localStorage.getItem(BESTS_KEY), priorBest);

    const summaryRoot = new FakeElement('div');
    const summary = new RunSummary(summaryRoot as unknown as HTMLElement);
    summary.showFriendIntermission(session.sim, verdicts[0].r1);
    assert.match(summaryRoot.innerHTML, /SHIFT CHANGE/);
    assert.match(summaryRoot.innerHTML, /Ragdoll Dives/);
    summary.showFriendVerdict(session.sim, verdicts[0].r1, verdicts[0].r2);
    assert.match(summaryRoot.innerHTML, /FINAL VERDICT/);
    assert.match(summaryRoot.innerHTML, /PROMOTED|MUTUALLY DOOMED/);
    assert.equal(localStorage.getItem(BESTS_KEY), priorBest);

    // 2) Unified Local MP Lobby mode switching to Keep Your Friend Alive & focus preservation.
    const container = new FakeElement('div');
    const sim = new Sim({ levelId: 'tutorial', seed: 1234 });
    const prepared: Array<{ levelId: string; setup?: { coop?: unknown; auditorShift?: unknown; friendMode?: FriendModeConfig; input: unknown } }> = [];
    const pause = new Pause(
      container as unknown as HTMLElement,
      () => sim,
      new SettingsStore(true),
      {
        onCue: () => {},
        onChange: () => {},
        tuning: false,
        onPrepareLevel: async (_selected, levelId, onProgress, _mode, _loadout, _cancelled, setup) => {
          prepared.push({ levelId, setup: setup as never });
          onProgress(100, 3);
        },
        onRestart: () => {},
        onNextLevel: () => {},
        onTitle: () => {},
      },
      true,
      null,
      career,
    );

    const title = byClass(container, 'title-view')!;
    assert.ok(byText(title, 'button', 'Start climb'));
    byText(title, 'button', 'Local MP')!.trigger('click');

    const lobby = byClass(container, 'coop-view')!;
    const friendBtn = lobby.findButtonByData('mpMode', 'friend');
    assert.ok(friendBtn);
    friendBtn.focus();
    friendBtn.trigger('click');
    assert.equal((dom.document.activeElement as unknown as FakeElement | null)?.dataset.mpMode, 'friend');
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /Round 1: P1 Guardian \(Gold\) vs\. P2 Gary \(Mint\)/);

    // Playable Gary device card legend shows Jump & Ragdoll Dive instead of cursor/power controls.
    let p2Legend = '';
    walk(lobby, (node) => {
      if (node.dataset.player === '2') {
        p2Legend = byClass(node, 'coop-device-legend')?.textContent ?? '';
      }
    });
    assert.match(p2Legend, /Jump.*Ragdoll Dive/);

    // Toggle Quick Shift & Swap Starting Roles while preserving focus.
    const quickBtn = byText(lobby, 'button', 'Quick Shift (2 Checkpoints)')!;
    quickBtn.focus();
    quickBtn.trigger('click');
    assert.equal((dom.document.activeElement as unknown as FakeElement | null)?.dataset.shiftLength, 'quick');

    const swapRolesBtn = byText(lobby, 'button', 'Swap Starting Roles')!;
    swapRolesBtn.focus();
    swapRolesBtn.trigger('click');
    assert.equal((dom.document.activeElement as unknown as FakeElement | null)?.dataset.action, 'swap-starting-roles');
    assert.match(byClass(lobby, 'coop-role-summary')!.textContent, /Round 1: P2 Guardian \(Gold\) vs\. P1 Gary \(Mint\)/);

    byText(lobby, 'button', 'Start Friend Shift')!.trigger('click');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    assert.equal(pause.isLoading, true);
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].setup?.coop, undefined);
    assert.equal(prepared[0].setup?.auditorShift, undefined);
    assert.deepEqual(prepared[0].setup?.friendMode, {
      guardianActor: 2,
      garyActor: 1,
      shiftLength: 'quick',
      round: 1,
    });
  } finally {
    dom.restore();
  }
});

test('review-diff regressions: left spawn clamp, paused keyup sync, and Shared Keyboard Round 2 ShiftRight isolation', async () => {
  // 1) Playable Gary cannot dive off the left void edge behind spawn.
  const sim = makeFriendSim({ guardianActor: 1, garyActor: 2 });
  sim.setFriendInput({ moveX: -1, divePressed: true });
  ticks(sim, 120);
  assert.ok(sim.gary.x >= sim.level.start.x - 40.5, `Gary x (${sim.gary.x}) should stay clamped near spawn`);
  assert.equal(sim.deaths, 0, 'holding left at spawn must not farm out-of-bounds void deaths');

  // 2) Keyup while paused updates sim.friend.input.moveX back to 0 without manual clearFriendInput.
  const dom = installFakeDom();
  try {
    const { Input } = await import('../src/ui/input');
    const canvas = new FakeElement('canvas');
    canvas.parentNode = new FakeElement('div');
    Object.defineProperty(canvas, 'parentElement', { value: canvas.parentNode, configurable: true });
    const renderer = {
      canvas: canvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: () => ({ x: 50, y: 50 }),
    };

    const simPause = makeFriendSim({ guardianActor: 1, garyActor: 2 });
    const inputPause = new Input(renderer as never, () => simPause, () => {});
    inputPause.setCoopInput({ mode: 'shared-keyboard' });
    dom.dispatchWindow('keydown', { key: 'ArrowRight', code: 'ArrowRight', target: dom.document.body });
    assert.equal(simPause.friend!.input.moveX, 1);
    inputPause.paused = true;
    dom.dispatchWindow('keyup', { key: 'ArrowRight', code: 'ArrowRight', target: dom.document.body });
    assert.equal(simPause.friend!.input.moveX, 0, 'releasing ArrowRight while paused must clear sim moveX');

    // 3) Shared Keyboard Round 2 (P1 = Playable Gary on KBM, P2 = Guardian on Arrow Keys):
    // P2 pressing ShiftRight must cast Spot 2 (Boulder), NOT trigger P1 Gary's Dive!
    const simR2 = makeFriendSim({ guardianActor: 2, garyActor: 1 });
    const inputR2 = new Input(renderer as never, () => simR2, () => {});
    inputR2.setCoopInput({ mode: 'shared-keyboard' });
    inputR2.update(1 / 60);
    dom.dispatchWindow('keydown', { key: 'Shift', code: 'ShiftRight', location: 2, target: dom.document.body });
    assert.equal(simR2.friend!.input.divePressed, false, 'P2 ShiftRight must not hijack P1 Gary dive');
    assert.equal(simR2.powers.pending.length, 1, 'P2 ShiftRight should cast Guardian Spot 2');
  } finally {
    dom.restore();
  }
});

test('Quick Shift win in Friend Mode keeps Gary near goalX instead of teleporting to summitX', () => {
  const level = makeTestLevel({
    summitX: 2800,
    checkpoints: [{ x: 400 }, { x: 800 }, { x: 1600 }],
  });
  const sim = new Sim({
    level,
    friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'quick', round: 1 },
  });
  assert.equal(sim.isQuickShiftGoal, true);
  const goalX = sim.friend!.goalX;
  assert.ok(goalX < level.summitX);
  sim.teleportGary(goalX + 10);
  ticks(sim, 90);
  assert.equal(sim.won, true);
  assert.ok(
    Math.abs(sim.gary.x - goalX) < 180,
    `expected Gary to stay near Friend Mode Quick Shift goalX (${goalX}), got ${sim.gary.x}`,
  );
  assert.equal(sim.summitBooped, false, 'Quick Shift win should not trigger summit boop');
});

test('Phase 4: Playable Gary dive gates, pausedUntil grace, reverse Sun Pull rate, Guardian intercept refund, and swap prompt', async () => {
  // 1) Cannot dive while airborne beyond diveCoyoteMs, while dazed, or in water/quicksand.
  const sim = makeFriendSim();
  ticks(sim, 15);
  sim.gary.lastGroundAt = sim.now - FRIEND_MODE.diveCoyoteMs - 50;
  sim.setFriendInput({ divePressed: true });
  ticks(sim, 1);
  assert.equal(sim.friend!.stats.dives, 0, 'airborne dive beyond coyote time must be blocked');

  sim.gary.lastGroundAt = sim.now;
  sim.gary.daze(sim.now, false);
  assert.equal(sim.gary.state, 'dazed');
  sim.setFriendInput({ divePressed: true });
  ticks(sim, 1);
  assert.equal(sim.friend!.stats.dives, 0, 'dazed dive must be blocked');

  sim.gary.setState('wander', sim.now);
  sim.gary.lastGroundAt = sim.now;
  sim.gary.inWater = true;
  sim.setFriendInput({ divePressed: true });
  sim.gary.update(sim.now, sim.hazards, false, { input: sim.friend!.input, actor: 2, stats: sim.friend!.stats });
  assert.equal(sim.friend!.stats.dives, 0, 'dive in water must be blocked');

  sim.gary.inWater = false;
  sim.gary.inQuicksand = true;
  sim.setFriendInput({ divePressed: true });
  sim.gary.update(sim.now, sim.hazards, false, { input: sim.friend!.input, actor: 2, stats: sim.friend!.stats });
  assert.equal(sim.friend!.stats.dives, 0, 'dive in quicksand must be blocked');

  // 2) Respects post-respawn pausedUntil before processing movement, jump, or dive.
  sim.gary.inQuicksand = false;
  sim.gary.lastGroundAt = sim.now;
  (sim.gary as unknown as { pausedUntil: number }).pausedUntil = sim.now + 500;
  sim.setFriendInput({ moveX: 1, jumpPressed: true, divePressed: true });
  ticks(sim, 1);
  assert.equal(sim.friend!.stats.jumps, 0, 'pausedUntil must block jump');
  assert.equal(sim.friend!.stats.dives, 0, 'pausedUntil must block dive');

  // 3) Holding reverse (moveX = -1) builds Sun Pull faster than neutral stalling.
  const revSim = makeFriendSim();
  const neuSim = makeFriendSim();
  ticks(revSim, 15);
  ticks(neuSim, 15);
  revSim.setFriendInput({ moveX: -1 });
  neuSim.setFriendInput({ moveX: 0 });
  ticks(revSim, 60);
  ticks(neuSim, 60);
  assert.ok(
    revSim.friend!.stallMs > neuSim.friend!.stallMs,
    `reverse stall (${revSim.friend!.stallMs}) should exceed neutral stall (${neuSim.friend!.stallMs})`,
  );

  // 4) Guardian intercepting a diving Playable Gary refunds interceptRefund Faith (respecting cooldown) and marks peril helped.
  const intSim = makeFriendSim({ guardianActor: 1, garyActor: 2 });
  ticks(intSim, 15);
  intSim.powers.energy = 40;
  intSim.setFriendInput({ moveX: 1, divePressed: true });
  ticks(intSim, 1);
  assert.equal(intSim.friend!.stats.dives, 1);
  const preFaith = intSim.powers.energy;
  intSim.notePowerContact(1, intSim.now, intSim.gary, 'gust');
  const intEvs = intSim.drainEvents();
  assert.ok(
    intEvs.some((e) => e.type === 'friendIntercept' && e.refund === FRIEND_MODE.interceptRefund && e.actor === 1),
    'Guardian intercepting diving Gary should emit friendIntercept event',
  );
  assert.equal(intSim.powers.energy, preFaith + FRIEND_MODE.interceptRefund);
  assert.equal(intSim.inPeril, true, 'intercept should mark peril helped');
  // Cooldown blocks immediate second refund.
  intSim.notePowerContact(1, intSim.now, intSim.gary, 'gust');
  assert.equal(intSim.drainEvents().some((e) => e.type === 'friendIntercept'), false);

  // 5) Shared Keyboard Shift Change card includes explicit swap prompt.
  const { friendShiftChangeHtml } = await import('../src/ui/run-summary/coop-report');
  const html = friendShiftChangeHtml(intSim, {
    round: 1,
    guardianActor: 1,
    garyActor: 2,
    deaths: 2,
    timeMs: 20000,
    shrines: 1,
    progress: 1,
    reachedGoal: true,
    mercyEnded: false,
    earlyCutoff: false,
    garyStats: { jumps: 1, dives: 1, sunPulls: 0 },
  }, { mode: 'shared-keyboard' });
  assert.match(html, /Swap spots!/);
  assert.match(html, /P2 is now Guardian/);
  assert.match(html, /P1 is now Playable Gary/);
});

test('review-diff regressions: Friend intercept ignores non-lethal hazards, omits +0 Faith, and kbm-pad does not swallow Enter/J/K/L', async () => {
  // 1) Non-lethal updraft nearby must not farm INTERCEPTED refunds when Gary is not diving.
  const updraftLevel = makeTestLevel({
    surface: [
      { x: -200, y: 1200 },
      { x: -200, y: 1800 },
      { x: 2600, y: 1800 },
      { x: 2600, y: 1200 },
    ],
    updrafts: [{ x: 320, width: 80, height: 220 }],
  });
  const sim = new Sim({
    level: updraftLevel,
    seed: 901,
    startX: 280,
    friendMode: { guardianActor: 1, garyActor: 2, shiftLength: 'full', round: 1 },
  });
  ticks(sim, 10);
  sim.powers.energy = 40;
  sim.notePowerContact(1, sim.now, sim.gary, 'gust');
  assert.equal(
    sim.drainEvents().some((e) => e.type === 'friendIntercept'),
    false,
    'non-lethal updraft must not trigger friendIntercept when Gary is not diving',
  );
  assert.equal(sim.powers.energy, 40);

  // 2) Intercept when interceptRefund is tuned to 0 formats cleanly without "+0 Faith".
  const prevRefund = FRIEND_MODE.interceptRefund;
  FRIEND_MODE.interceptRefund = 0;
  try {
    sim.setFriendInput({ moveX: 1, divePressed: true });
    ticks(sim, 1);
    sim.notePowerContact(1, sim.now, sim.gary, 'gust');
    assert.equal(sim.message_.text, 'INTERCEPTED!');
  } finally {
    FRIEND_MODE.interceptRefund = prevRefund;
  }

  // 3) In kbm-pad Round 2 (Playable Gary on KBM), Enter/J/K/L are not swallowed by Shared Keyboard capture.
  const dom = installFakeDom();
  try {
    const { Input } = await import('../src/ui/input');
    const canvas = new FakeElement('canvas');
    canvas.parentNode = new FakeElement('div');
    Object.defineProperty(canvas, 'parentElement', { value: canvas.parentNode, configurable: true });
    (canvas as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540 } as DOMRect);
    const renderer = {
      canvas: canvas as unknown as HTMLCanvasElement,
      screenToWorld: (x: number, y: number) => ({ x, y }),
      worldToScreen: () => ({ x: 120, y: 120 }),
    };
    const r2Sim = makeFriendSim({ guardianActor: 2, garyActor: 1, round: 2 });
    const input = new Input(renderer as never, () => r2Sim, () => {});
    input.setCoopInput({ mode: 'kbm-pad' }); // pointerActor = 1 (Gary), pad 0 = 2 (Guardian)
    let enterPrevented = false;
    let jPrevented = false;
    dom.dispatchWindow('keydown', {
      key: 'Enter',
      code: 'Enter',
      target: dom.document.body,
      preventDefault: () => { enterPrevented = true; },
    });
    dom.dispatchWindow('keydown', {
      key: 'j',
      code: 'KeyJ',
      target: dom.document.body,
      preventDefault: () => { jPrevented = true; },
    });
    assert.equal(enterPrevented, false, 'kbm-pad Friend Mode must not swallow Enter');
    assert.equal(jPrevented, false, 'kbm-pad Friend Mode must not swallow J');
  } finally {
    dom.restore();
  }
});
