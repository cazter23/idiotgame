import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  DEFAULT_LEVEL_ID,
  LEVELS,
  MOUNTAIN_POSTER_THEMES,
  buildLevel,
  getLevel,
  nextLevel,
  resolveLevelId,
  type LevelDef,
} from '../src/sim/level';
import { Sim } from '../src/sim/sim';
import { Atmosphere } from '../src/render/atmosphere';
import { BiomeMap } from '../src/render/biomes';
import { makeBoulder, makeGrave, makeShrine } from '../src/render/models';
import { PillarView } from '../src/render/pillar-view';
import { vignetteClearZones } from '../src/render/vignettes';
import type { Pillar } from '../src/sim/powers';
import { parseAllRecords, performanceReview } from '../src/ui/run-records';

function makeMiniLevel(id = 'mini-peak'): LevelDef {
  return {
    id,
    name: 'Mini Peak',
    subtitle: 'A tiny custom mountain for testing.',
    surface: [
      { x: -400, y: 1500 },
      { x: -400, y: 2000 },
      { x: 400, y: 2000 },
      { x: 1400, y: 1800 },
      { x: 2400, y: 1650 },
      { x: 2400, y: 1000 },
    ],
    start: { x: 0, y: 1970 },
    summitX: 1600,
    sun: { x: 1750, y: 1300 },
    biomes: { alpineX: 600, ridgeX: 1200, blend: 120 },
    review: { speedSeconds: 30, miracleShrines: 1, maxDeaths: 0 },
    ponds: [],
    bears: [],
    chasms: [],
    boulderZones: [{ fromX: 700, toX: 1300, spawn: { x: 1250, y: 1750 }, minGapMs: 4000, maxGapMs: 6000 }],
    storms: [{ x: 1450 }],
    signs: [{ x: 250, text: 'MINI SIGN' }],
    props: [{ kind: 'cairn', x: 900 }],
  };
}

test('level registry exposes unique registered mountains and resolves unknown ids safely', () => {
  assert.ok(LEVELS.length >= 1);
  const ids = LEVELS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(getLevel(DEFAULT_LEVEL_ID));
  assert.equal(resolveLevelId(DEFAULT_LEVEL_ID), DEFAULT_LEVEL_ID);
  assert.equal(resolveLevelId('does-not-exist'), DEFAULT_LEVEL_ID);
  assert.equal(resolveLevelId(null), DEFAULT_LEVEL_ID);
  assert.throws(() => buildLevel('does-not-exist'), /Unknown level/);
  assert.equal(nextLevel(LEVELS[LEVELS.length - 1].id), null);
});

test('every registered mountain declares a valid poster theme', () => {
  for (const entry of LEVELS) {
    assert.ok(MOUNTAIN_POSTER_THEMES.includes(entry.posterTheme));
  }
  assert.equal(getLevel('tutorial')?.posterTheme, 'sunny');
  assert.equal(getLevel('mt-blunder')?.posterTheme, 'storm');
});

test('every registered level satisfies terrain, biome, and summit invariants', () => {
  for (const entry of LEVELS) {
    const def = entry.build();
    assert.equal(def.id, entry.id);
    assert.ok(def.surface.length >= 4);
    assert.ok(def.summitX > def.start.x);
    assert.ok(def.biomes.alpineX < def.biomes.ridgeX);
    const minX = def.surface[1].x;
    const maxX = def.surface[def.surface.length - 2].x;
    assert.ok(def.start.x >= minX && def.summitX <= maxX);
  }
});

test('Sim runs a custom LevelDef cleanly from start to summit', () => {
  const mini = makeMiniLevel();
  // Remove hazards so Gary walks cleanly to the custom summit.
  mini.boulderZones = [];
  mini.storms = [];
  const sim = new Sim({ level: mini, seed: 42 });
  assert.equal(sim.level.id, 'mini-peak');
  assert.equal(sim.gary.x, mini.start.x);
  for (let i = 0; i < 60 * 40 && !sim.won; i++) sim.tick();
  assert.equal(sim.won, true);
  assert.ok(sim.gary.x > mini.summitX);
});

test('BiomeMap honors custom level boundaries across helpers, models, and pillars', () => {
  const custom = new BiomeMap({ alpineX: 500, ridgeX: 1000, blend: 100 });
  assert.equal(custom.at(200), 'meadow');
  assert.equal(custom.at(700), 'alpine');
  assert.equal(custom.at(1200), 'ridge');
  assert.equal(custom.isSnowy(800), false);
  assert.equal(custom.isSnowy(920), true);
  assert.equal(custom.isCold(800), false);
  assert.equal(custom.isCold(900), true);

  const cMeadow = custom.color(200, [0x111111, 0x222222, 0x333333], new THREE.Color()).getHex();
  const cRidge = custom.color(1200, [0x111111, 0x222222, 0x333333], new THREE.Color()).getHex();
  assert.equal(cMeadow, 0x111111);
  assert.equal(cRidge, 0x333333);

  const sMeadow = makeShrine('earth', 200, custom);
  const sRidge = makeShrine('earth', 1200, custom);
  const mColor = ((sMeadow.children[2] as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHex();
  const rColor = ((sRidge.children[2] as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHex();
  assert.notEqual(mColor, rColor);

  const bMeadow = makeBoulder(0.8, false, 0, 200, custom);
  const bRidge = makeBoulder(0.8, false, 0, 1200, custom);
  const firstColor = (g: THREE.Group) => {
    let hex = 0;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name !== 'outline' && !hex) hex = (m.material as THREE.MeshToonMaterial).color.getHex();
    });
    return hex;
  };
  assert.notEqual(firstColor(bMeadow), firstColor(bRidge));

  const gRidge = makeGrave('splat', 1200, custom);
  assert.ok(gRidge.children.length >= 6);

  const parent = new THREE.Group();
  const pv = new PillarView(parent);
  const pillar = (id: number, x: number): Pillar => ({
    id,
    body: {} as Pillar['body'],
    x,
    baseY: 1800,
    fullH: 300,
    targetH: 100,
    h: 100,
    phase: 'hold',
    phaseAt: 0,
  });
  pv.update([pillar(1, 200), pillar(2, 1200)], 0, 0, custom);
  const groups = parent.children.filter((o) => o instanceof THREE.Group) as THREE.Group[];
  const rockHex = (g: THREE.Group) => ((g.getObjectByName('rock') as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHex();
  assert.notEqual(rockHex(groups[0]), rockHex(groups[1]));
  pv.clear();
});

test('Atmosphere scales time-of-day stops across arbitrary level ranges and updates on setRange', () => {
  const shortAtmo = new Atmosphere(2000, 0);
  const longAtmo = new Atmosphere(10000, 0);
  shortAtmo.sample(1000);
  longAtmo.sample(5000);
  assert.equal(shortAtmo.climb, 0.5);
  assert.equal(longAtmo.climb, 0.5);
  assert.equal(shortAtmo.skyTop.getHex(), longAtmo.skyTop.getHex());

  shortAtmo.setRange(500, 2500);
  shortAtmo.sample(2500);
  assert.equal(shortAtmo.climb, 1);
  shortAtmo.sample(500);
  assert.equal(shortAtmo.climb, 0);
});

test('vignetteClearZones adapts to custom levels dynamically', () => {
  const mini = makeMiniLevel();
  const zones = vignetteClearZones(mini);
  const covers = (x: number) => zones.some((z) => Math.abs(x - z.x) < z.radius);
  for (const anchor of [250, 560, 900, 1180, 1270, 1390, 1600]) {
    assert.ok(covers(anchor), `expected clear zone covering x=${anchor}`);
  }
});

test('parseAllRecords migrates legacy single-mountain records and keeps per-level records separate', () => {
  const legacy = JSON.stringify({ fastestMs: 72_500, fewestDeaths: 1 });
  assert.deepEqual(parseAllRecords(legacy), {
    [DEFAULT_LEVEL_ID]: { fastestMs: 72_500, fewestDeaths: 1 },
  });

  const multi = JSON.stringify({
    tutorial: { fastestMs: 70_000, fewestDeaths: 0 },
    'glacier-ridge': { fastestMs: 145_000, fewestDeaths: 3 },
    corrupted: { fastestMs: -5, fewestDeaths: 0 },
  });
  assert.deepEqual(parseAllRecords(multi), {
    tutorial: { fastestMs: 70_000, fewestDeaths: 0 },
    'glacier-ridge': { fastestMs: 145_000, fewestDeaths: 3 },
  });

  assert.deepEqual(parseAllRecords('not-json'), {});
  assert.deepEqual(parseAllRecords('[]'), {});
});

test('performanceReview honors per-level review targets', () => {
  const strict = performanceReview(
    { deaths: 1, friendlyFireDeaths: 0, shrines: 2, elapsedMs: 45_000 },
    { speedSeconds: 30, miracleShrines: 3, maxDeaths: 0 },
  );
  assert.equal(strict.verdict, 'Kept on Probation');
  assert.deepEqual(strict.badges, ['Zero Friendly Fire']);

  const relaxed = performanceReview(
    { deaths: 1, friendlyFireDeaths: 0, shrines: 2, elapsedMs: 45_000 },
    { speedSeconds: 60, miracleShrines: 2, maxDeaths: 2 },
  );
  assert.equal(relaxed.verdict, 'Cleared for Unsupervised Miracles');
  assert.deepEqual(relaxed.badges, ['Zero Friendly Fire', 'Miracle Worker', 'Speed Demon']);
});
