import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUDACITY, GARY, SUMMIT } from '../src/sim/config';
import type { PlayerSlot } from '../src/sim/coop';
import type { Gary } from '../src/sim/gary';
import { StormCloud } from '../src/sim/hazards';
import { buildLevel } from '../src/sim/level';
import { audacity } from '../src/sim/levels/mt-audacity';
import { mirage as mirageData } from '../src/sim/levels/mt-mirage';
import { resort } from '../src/sim/levels/resort';
import {
  getMountainDirectors,
  registerMountainDirector,
  type MountainDirector,
  type MountainDirectorType,
} from '../src/sim/mountains';
import type { PowerKind } from '../src/sim/powers';
import { findSafeWarpX } from '../src/sim/safe-ground';
import { Sim } from '../src/sim/sim';
import {
  getMountainViewEntries,
  MOUNTAIN_VIEW_KEYS,
  MOUNTAIN_VIEW_SPECS,
  registerMountainView,
  type BuiltInMountainViewKey,
} from '../src/render/mountain-views';
import type { MountainCameraFrameContext, MountainPresentation } from '../src/render/mountain-presentation';
import { toY } from '../src/render/coords';
import { makeTestLevel, ticks, SEED } from './helpers';

class PluginDirector implements MountainDirector {
  tickCount = 0;
  gustCount = 0;
  resetCount = 0;
  gravityCount = 0;
  phaseCount = 0;
  phaseResult = false;
  readonly powerUses: { kind: PowerKind; actor?: PlayerSlot }[] = [];
  readonly summitConfig = {
    climaxMs: 3000,
    postBoopMs: 1000,
    maxClimaxMs: 5000,
    customFinale: true,
  };

  tick(): void { this.tickCount++; }
  gust(): void { this.gustCount++; }
  reset(): void { this.resetCount++; }
  applyGravityOverride(): void { this.gravityCount++; }
  shouldPhaseOneWay(_g: Gary): boolean {
    this.phaseCount++;
    return this.phaseResult;
  }
  onPowerUsed(kind: PowerKind, actor?: PlayerSlot): void {
    this.powerUses.push({ kind, actor });
  }
  extraGravePitSpans(): readonly { x1: number; x2: number }[] {
    return [{ x1: 200, x2: 400 }];
  }
}

function frameCtx(overrides: Partial<MountainCameraFrameContext> = {}): MountainCameraFrameContext {
  return {
    title: false,
    reducedMotion: false,
    aspect: 16 / 9,
    screenShake: true,
    camDistOffset: 0,
    ...overrides,
  };
}

function presentationFor(key: BuiltInMountainViewKey, sim: Sim): MountainPresentation {
  const presentation = MOUNTAIN_VIEW_SPECS[key].createPresentation?.(sim);
  assert.ok(presentation, `missing presentation factory for ${key}`);
  return presentation;
}

test('custom MountainDirector runs end-to-end in Sim with zero core edits, and unregister restores the registry', () => {
  let instance: PluginDirector | undefined;
  const type: MountainDirectorType = {
    key: 'plugin-mountain',
    fromLevel: (_sim, level) => {
      if (level.id !== 'plugin-hill') return undefined;
      instance = new PluginDirector();
      return instance;
    },
    warpPitSpans: (level) => (level.id === 'plugin-hill' ? [{ x1: 500, x2: 700 }] : []),
  };
  const unregister = registerMountainDirector(type);
  try {
    assert.ok(getMountainDirectors().includes(type), 'registry should expose the custom director');
    assert.throws(() => registerMountainDirector(type), /already registered/);

    const level = makeTestLevel({ id: 'plugin-hill' });
    const sim = new Sim({ level, seed: SEED, startX: 300 });
    assert.ok(instance, 'Sim should construct the custom director');
    const director: PluginDirector = instance;
    assert.equal(sim.getDirector('plugin-mountain'), director);
    assert.ok(sim.directors.includes(director));
    assert.equal(sim.sunny, undefined, 'typed getters stay backed by the generic map');

    // startX placement already reset the director once during construction.
    assert.ok(director.resetCount >= 1, 'reset hook should fire on startX placement');

    ticks(sim, 30);
    assert.ok(director.tickCount >= 30, 'tick hook should fire every tick');
    assert.ok(director.gravityCount >= 30, 'applyGravityOverride hook should fire every tick');
    assert.ok(director.phaseCount >= 30, 'shouldPhaseOneWay hook should fire while Gary walks');

    sim.powers.gust(sim.gary.x - 40, sim.gary.y, sim.gary.x + 140, sim.gary.y);
    assert.ok(director.gustCount >= 1, 'gust hook should fire through director dispatch');
    const cast = sim.powers.cast('earth', { kind: 'spot', x: 420, y: sim.terrain.heightAt(420) - 90 }, 1);
    assert.equal(cast, undefined);
    assert.ok(
      director.powerUses.some((use) => use.kind === 'earth' && use.actor === 1),
      'onPowerUsed hook should fire on cast with its actor',
    );

    // Warp safety reads warpPitSpans straight from the registry, no Sim needed.
    const warpX = findSafeWarpX(level, 600, 0, 1000);
    assert.ok(warpX < 478 || warpX > 722, `warp X ${warpX} should avoid the custom pit span`);

    // Graves avoid extraGravePitSpans: die inside the span and respawn.
    const resetsBeforeDeath = director.resetCount;
    sim.gary.teleportTo(300, sim.terrain.heightAt(300) - GARY.radius - 4, sim.now);
    sim.debugKill('splat');
    ticks(sim, 240);
    assert.equal(sim.graves.length, 1);
    const graveX = sim.graves[0].x;
    assert.ok(graveX <= 184 || graveX >= 416, `grave X ${graveX} should avoid the custom pit span`);
    assert.ok(director.resetCount > resetsBeforeDeath, 'reset hook should fire again on respawn');

    // Custom summit timings + custom-finale chatter suppression, driven purely by summitConfig.
    sim.debugForceWin();
    assert.equal(sim.won, true);
    assert.equal(sim.customSummitFinale, true);
    assert.equal(sim.summitConfig.climaxMs, 3000);
    assert.ok(sim.gary.speech.until - sim.now > 1e8, 'custom finale keeps the long win line');
    const winSpeech = sim.gary.speech.text;
    sim.onSummitGag('moonBounce', sim.gary.x, sim.gary.y);
    assert.equal(sim.gary.speech.text, winSpeech, 'custom finale suppresses generic moon-bounce chatter');
    const wonAt = sim.wonAt;
    assert.ok(wonAt !== null);
    sim.debugSetClock(wonAt + 2999);
    assert.equal(sim.summitReadyForSummary, false, 'summary must wait for the custom climaxMs');
    sim.debugSetClock(wonAt + 3000);
    assert.equal(sim.summitReadyForSummary, true, 'summary opens at the custom climaxMs');
  } finally {
    unregister();
  }
  unregister(); // idempotent: a second call is a safe no-op
  assert.ok(!getMountainDirectors().includes(type), 'unregister should restore the registry');
  const bare = new Sim({ level: makeTestLevel({ id: 'plugin-hill' }), seed: SEED });
  assert.equal(bare.getDirector('plugin-mountain'), undefined);
});

test('built-in director parity: Blunder flume phasing, Audacity grave/summit hooks, and warp pits', () => {
  const blunderSim = new Sim({ levelId: 'mt-blunder', seed: SEED });
  const blunder = blunderSim.blunder;
  assert.ok(blunder, 'mt-blunder should construct its director');
  assert.equal(blunderSim.getDirector('blunder'), blunder);
  const flumeX = 6800; // inside the intact first flume span
  const flumeY = blunder.flumeSurfaceYAt(flumeX);
  assert.ok(flumeY !== null);
  // From below the chute (creek bed): Gary phases up through the deck.
  blunderSim.gary.teleportTo(flumeX, flumeY + 20 - GARY.radius, blunderSim.now);
  assert.equal(blunder.shouldPhaseOneWay(blunderSim.gary), true);
  // Standing on the chute: Gary stays supported from above.
  blunderSim.gary.teleportTo(flumeX, flumeY - GARY.radius, blunderSim.now);
  assert.equal(blunder.shouldPhaseOneWay(blunderSim.gary), false);

  const audacitySim = new Sim({ levelId: 'mt-audacity', seed: SEED });
  const audacityRun = audacitySim.audacity;
  assert.ok(audacityRun, 'mt-audacity should construct its director');
  assert.equal(audacitySim.getDirector('audacity'), audacityRun);
  assert.deepEqual(audacityRun.extraGravePitSpans(), audacity.voids);
  assert.equal(audacityRun.summitConfig.customFinale, true);
  assert.equal(audacityRun.summitConfig.climaxMs, audacitySim.summitConfig.climaxMs);
  // Audacity summitConfig must read AUDACITY.* at use time so ?tune edits take effect live.
  const prevClimaxMs = AUDACITY.finaleClimaxMs;
  try {
    AUDACITY.finaleClimaxMs = prevClimaxMs + 1234;
    assert.equal(audacitySim.summitConfig.climaxMs, prevClimaxMs + 1234);
  } finally {
    AUDACITY.finaleClimaxMs = prevClimaxMs;
  }

  const audacityLevel = buildLevel('mt-audacity');
  for (const pit of audacity.voids) {
    const safeX = findSafeWarpX(audacityLevel, (pit.x1 + pit.x2) / 2, pit.x1 - 200, pit.x2 + 200);
    assert.ok(safeX <= pit.x1 - 22 || safeX >= pit.x2 + 22, `warp X ${safeX} inside Audacity void ${pit.id}`);
  }

  const wipeoutLevel = buildLevel('mt-wipeout');
  const resortPits = [
    ...resort.gaps.map(([x1, x2]) => ({ x1, x2 })),
    { x1: resort.lake.x, x2: resort.lake.x + resort.lake.width * resort.lake.count },
  ];
  for (const pit of resortPits) {
    const safeX = findSafeWarpX(wipeoutLevel, (pit.x1 + pit.x2) / 2, pit.x1 - 200, pit.x2 + 200);
    assert.ok(safeX <= pit.x1 - 22 || safeX >= pit.x2 + 22, `warp X ${safeX} inside resort pit ${pit.x1}..${pit.x2}`);
  }
});

test('Winter presentation: finish-gate punch + pullback decay, avalanche punch, clearance, mood, clamp, rumble', () => {
  const sim = new Sim({ levelId: 'mt-wipeout', seed: SEED });
  const winter = sim.winter;
  assert.ok(winter);
  const presentation = presentationFor('winter', sim);

  const finish = presentation.onEvents?.(
    sim,
    [{ type: 'resortBeat', kind: 'finishGate', x: 0, y: 0 }],
    { reducedMotion: false, auroraSky: true },
  );
  assert.equal(finish?.camPunch, 0.9);
  assert.equal(finish?.triggerAurora, true);
  const gateFrame = presentation.frameCamera?.(sim, 0, frameCtx());
  assert.equal(gateFrame?.distOffset, 6, 'full gate pullback right after the finish gate');
  assert.deepEqual(gateFrame?.clampFocusRatio, { min: -0.45, max: 0.5 });
  assert.equal(gateFrame?.arrivalY, 1.45);
  const decayed = presentation.frameCamera?.(sim, 0.95, frameCtx());
  assert.ok(
    (decayed?.distOffset ?? 0) > 0 && (decayed?.distOffset ?? 0) < 6,
    'gate pullback should decay over time',
  );
  const settled = presentation.frameCamera?.(sim, 2, frameCtx());
  assert.equal(settled?.distOffset, 0, 'gate pullback fully decays');

  // Respawn / snapCamera resets transient gatePullback immediately instead of leaking it to checkpoints.
  presentation.onEvents?.(
    sim,
    [{ type: 'resortBeat', kind: 'finishGate', x: 0, y: 0 }],
    { reducedMotion: false, auroraSky: false },
  );
  presentation.reset?.();
  assert.equal(presentation.frameCamera?.(sim, 0, frameCtx())?.distOffset, 0, 'reset zeroes gate pullback');

  const avalanche = presentation.onEvents?.(
    sim,
    [{ type: 'resortBeat', kind: 'avalancheStart', x: 0, y: 0 }],
    { reducedMotion: false, auroraSky: false },
  );
  assert.equal(avalanche?.camPunch, 0.95);

  // Head clearance rides on the active ride (skis/board/chair share one clearance, the ball grows).
  assert.equal(presentation.headClearance?.(sim, 1), null, 'no ride, no clearance override');
  winter.riderFor(1).ride = 'sled';
  assert.equal(presentation.headClearance?.(sim, 1), 1.65);
  winter.riderFor(1).ride = 'ball';
  winter.riderFor(1).radius = 63;
  assert.equal(presentation.headClearance?.(sim, 1), 63 / 40 + 0.32);
  winter.riderFor(2).ride = 'board';
  assert.equal(presentation.headClearance?.(sim, 2), 1.65);
  winter.riderFor(1).ride = null;
  winter.riderFor(2).ride = null;

  const wave = winter.wave;
  assert.ok(wave);
  wave.state = 'telegraph';
  wave.telegraphProgress = 0.5;
  assert.equal(presentation.stormMood?.(sim)?.level, 0.25 + 0.48 * 0.5);
  const telegraphFrame = presentation.frameCamera?.(sim, 0, frameCtx());
  assert.ok(Math.abs((telegraphFrame?.rumble ?? 0) - (0.025 + 0.5 * 0.075)) < 1e-9, 'telegraph rumble');
  assert.ok((telegraphFrame?.wantX ?? 0) < 0, 'telegraph shifts the frame uphill');

  wave.state = 'flowing';
  wave.frontX = sim.gary.x;
  assert.equal(winter.chase, true);
  assert.equal(presentation.stormMood?.(sim)?.level, 1);
  const chaseFrame = presentation.frameCamera?.(sim, 0, frameCtx());
  assert.equal(chaseFrame?.distOffset, 10);
  assert.ok(Math.abs((chaseFrame?.rumble ?? 0) - 0.13) < 1e-9, 'chase rumble peaks at the snow front');
});

test('Audacity presentation: void rim, spire bias, void lock, hidden sky sun, finale suppression', () => {
  const sim = new Sim({ levelId: 'mt-audacity', seed: SEED });
  const presentation = presentationFor('audacity', sim);

  const firstVoid = audacity.voids[0];
  assert.equal(
    presentation.voidRimFloorY?.(sim, (firstVoid.x1 + firstVoid.x2) / 2),
    toY(firstVoid.deckY + 70),
  );
  assert.equal(presentation.voidRimFloorY?.(sim, firstVoid.x1 - 500), null);

  // Spire framing bias while Gary climbs the Archive Spire.
  const spireX = audacity.spireSpan.x1 + 100;
  sim.gary.teleportTo(spireX, sim.terrain.heightAt(spireX) - GARY.radius, sim.now);
  assert.equal(presentation.lookAheadY?.(sim, false)?.bias, 2.4);

  // Falling into a sky void locks the vertical bias to zero — unless reduced motion is on.
  sim.gary.teleportTo((firstVoid.x1 + firstVoid.x2) / 2, firstVoid.deckY + 50, sim.now);
  assert.equal(presentation.lookAheadY?.(sim, false)?.lockZero, true);
  assert.notEqual(presentation.lookAheadY?.(sim, true)?.lockZero, true);

  // Act 4 hides the far-sky sun, and the custom finale suppresses generic summit framing.
  const sunX = audacity.sunSpan.x1;
  sim.gary.teleportTo(sunX, sim.terrain.heightAt(sunX) - GARY.radius, sim.now);
  const climaxFrame = presentation.frameCamera?.(sim, 0, frameCtx());
  assert.equal(climaxFrame?.hideSkySun, true);
  assert.equal(climaxFrame?.suppressGenericSummitFraming, true);
  assert.equal(climaxFrame?.suppressGenericSunBoop, true);

  const moon = presentation.onEvents?.(
    sim,
    [{ type: 'audacityBeat', kind: 'finaleMoonRise', x: 0, y: 0 }],
    { reducedMotion: false, auroraSky: false },
  );
  assert.equal(moon?.triggerAurora, true);
  const caseClosed = presentation.onEvents?.(
    sim,
    [{ type: 'audacityBeat', kind: 'finaleCaseClosed', x: 0, y: 0 }],
    { reducedMotion: false, auroraSky: false },
  );
  assert.equal(caseClosed?.camPunch, 0.65);

  // Winning keeps the sky sun hidden and keeps finale framing even under reduced motion (by design).
  const winSim = new Sim({ levelId: 'mt-audacity', seed: SEED });
  winSim.debugForceWin();
  const winPresentation = presentationFor('audacity', winSim);
  const winFrame = winPresentation.frameCamera?.(winSim, 0, frameCtx({ reducedMotion: true }));
  assert.equal(winFrame?.hideSkySun, true);
  assert.ok((winFrame?.distOffset ?? 0) > 0, 'finale choreography framing is preserved under reduced motion');
});

test('Sunny/Blunder/Sizzle/Mirage presentations and reduced-motion safety', () => {
  // Sunny: the storm mood (and sun-glow tint) only kick in near an alluring storm cloud.
  const sunnySim = new Sim({ seed: SEED });
  const storm = sunnySim.hazardsOf(StormCloud)[0];
  assert.ok(storm, 'tutorial mountain should have a storm cloud');
  const sunny = presentationFor('sunny', sunnySim);
  sunnySim.gary.teleportTo(storm.x, sunnySim.terrain.heightAt(storm.x) - GARY.radius, sunnySim.now);
  const nearMood = sunny.stormMood?.(sunnySim);
  assert.equal(nearMood?.level, 0.55);
  assert.equal(nearMood?.tintSunGlow, true);
  sunnySim.gary.teleportTo(sunnySim.level.start.x, sunnySim.terrain.heightAt(sunnySim.level.start.x) - GARY.radius, sunnySim.now);
  const farMood = sunny.stormMood?.(sunnySim);
  assert.equal(farMood?.level, 0);
  // Sunny keeps tintSunGlow enabled so sunGlow fades smoothly alongside sky/fog while stormMood decays.
  assert.equal(farMood?.tintSunGlow, true);

  // Blunder: lookout framing and arrival ease; chase drives the storm mood.
  const blunderSim = new Sim({ levelId: 'mt-blunder', seed: SEED });
  const blunder = presentationFor('blunder', blunderSim);
  blunderSim.gary.teleportTo(9800, blunderSim.terrain.heightAt(9800) - GARY.radius, blunderSim.now);
  const lookoutFrame = blunder.frameCamera?.(blunderSim, 0, frameCtx());
  assert.equal(lookoutFrame?.distOffset, 5.5 + 4.8);
  assert.equal(lookoutFrame?.wantX, 0.9);
  assert.equal(lookoutFrame?.wantY, 1.65);
  assert.equal(lookoutFrame?.arrivalY, 1.9);
  blunderSim.gary.teleportTo(11000, blunderSim.terrain.heightAt(11000) - GARY.radius, blunderSim.now);
  assert.equal(blunder.stormMood?.(blunderSim)?.level, 1);

  // Sizzle + Mirage pullbacks, and Mirage's hourglass look-ahead bias.
  const sizzleSim = new Sim({ levelId: 'mt-sizzle', seed: SEED });
  const sizzle = presentationFor('sizzle', sizzleSim);
  sizzleSim.gary.teleportTo(2000, sizzleSim.terrain.heightAt(2000) - GARY.radius, sizzleSim.now);
  assert.equal(sizzle.frameCamera?.(sizzleSim, 0, frameCtx())?.distOffset, 4.8);
  assert.equal(sizzle.frameCamera?.(sizzleSim, 0, frameCtx({ reducedMotion: true }))?.distOffset, 0);

  const mirageSim = new Sim({ levelId: 'mt-mirage', seed: SEED });
  const mirage = presentationFor('mirage', mirageSim);
  const { spoutX } = mirageData.hourglass;
  mirageSim.gary.teleportTo(spoutX - 125, mirageSim.terrain.heightAt(spoutX - 125) - GARY.radius, mirageSim.now);
  assert.equal(mirage.lookAheadY?.(mirageSim, false)?.bias, 2.15);
  mirageSim.gary.teleportTo(5000, mirageSim.terrain.heightAt(5000) - GARY.radius, mirageSim.now);
  assert.equal(mirage.frameCamera?.(mirageSim, 0, frameCtx())?.distOffset, 5.8);

  // Reduced motion zeroes pullbacks, rumble, and event punches across built-in presentations.
  for (const [sim, key] of [
    [blunderSim, 'blunder'],
    [sizzleSim, 'sizzle'],
    [mirageSim, 'mirage'],
  ] as const) {
    const frame = presentationFor(key, sim).frameCamera?.(sim, 0, frameCtx({ reducedMotion: true }));
    assert.equal(frame?.distOffset ?? 0, 0, `${key} pullback should be 0 under reduced motion`);
    assert.equal(frame?.rumble ?? 0, 0, `${key} rumble should be 0 under reduced motion`);
  }
  const winterSim = new Sim({ levelId: 'mt-wipeout', seed: SEED });
  const winter = presentationFor('winter', winterSim);
  const reducedPunch = winter.onEvents?.(
    winterSim,
    [{ type: 'resortBeat', kind: 'finishGate', x: 0, y: 0 }],
    { reducedMotion: true, auroraSky: true },
  );
  assert.equal(reducedPunch, undefined, 'no finish-gate punch or pullback under reduced motion');
  assert.equal(winter.frameCamera?.(winterSim, 0, frameCtx({ reducedMotion: true }))?.distOffset, 0);
});

test('registerMountainView preserves built-in lookup order and unregisters cleanly', () => {
  for (const key of MOUNTAIN_VIEW_KEYS) {
    assert.equal(typeof MOUNTAIN_VIEW_SPECS[key].createPresentation, 'function', `${key} should ship a presentation`);
  }
  const before = getMountainViewEntries().map(([key]) => key);
  assert.deepEqual(before.slice(0, MOUNTAIN_VIEW_KEYS.length), [...MOUNTAIN_VIEW_KEYS]);

  const spec = {
    isActive: () => false,
    load: async () => ({ update: () => undefined }),
    createPresentation: () => ({}),
  };
  const unregister = registerMountainView('plugin-view', spec);
  try {
    const entries = getMountainViewEntries();
    assert.equal(entries[entries.length - 1][0], 'plugin-view', 'custom views append after the built-ins');
    assert.deepEqual(entries.slice(0, MOUNTAIN_VIEW_KEYS.length).map(([key]) => key), [...MOUNTAIN_VIEW_KEYS]);
    assert.throws(() => registerMountainView('plugin-view', spec), /already registered/);
  } finally {
    unregister();
  }
  unregister(); // idempotent
  assert.deepEqual(getMountainViewEntries().map(([key]) => key), before);
});

test('partial SummitClimaxConfig inherits default SUMMIT timings for omitted fields', () => {
  const unregister = registerMountainDirector({
    key: 'partial-summit-plugin',
    fromLevel: (_sim, level) =>
      level.id === 'partial-summit-hill'
        ? {
            tick() {},
            gust() {},
            reset() {},
            summitConfig: { customFinale: true },
          }
        : undefined,
  });
  try {
    const sim = new Sim({ level: makeTestLevel({ id: 'partial-summit-hill' }), seed: SEED });
    assert.equal(sim.customSummitFinale, true);
    assert.equal(sim.summitConfig.climaxMs, SUMMIT.climaxMs);
    assert.equal(sim.summitConfig.postBoopMs, SUMMIT.postBoopMs);
    assert.equal(sim.summitConfig.maxClimaxMs, SUMMIT.maxClimaxMs);
  } finally {
    unregister();
  }
});
