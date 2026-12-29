import { RotatingSlab } from '../src/sim/hazards';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  DEFAULT_LEVEL_ID,
  LEVELS,
  MARMOT_GAGS,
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
import { makeBoulder, makeGrave, makeMarmot, makeShrine } from '../src/render/models';
import { PillarView } from '../src/render/pillar-view';
import { vignetteClearZones } from '../src/render/vignettes';
import type { Pillar } from '../src/sim/powers';
import { parseAllRecords, performanceReview } from '../src/ui/run-records';
import { makeTestLevel } from './helpers';

function makeMiniLevel(id = 'mini-peak'): LevelDef {
  return makeTestLevel({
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
    boulderZones: [{ fromX: 700, toX: 1300, spawn: { x: 1250, y: 1750 }, minGapMs: 4000, maxGapMs: 6000 }],
    storms: [{ x: 1450 }],
    signs: [{ x: 250, text: 'MINI SIGN' }],
    props: [{ kind: 'cairn', x: 900 }],
  });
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

test('every registered mountain carries a Heaven HR case file and valid marmot cameos', () => {
  for (const entry of LEVELS) {
    const caseFile = entry.caseFile;
    assert.ok(caseFile, `${entry.id} is missing a case file`);
    assert.match(caseFile.code, /^CASE #\d{3} · \S/);
    assert.ok(caseFile.brief.length > 30, `${entry.id} brief too short`);
    assert.ok(caseFile.epilogue.length > 30, `${entry.id} epilogue too short`);
    assert.ok(caseFile.garyQuote.length > 0, `${entry.id} missing garyQuote`);
    assert.ok(caseFile.garyQuote.length <= 30, `${entry.id} garyQuote too long: "${caseFile.garyQuote}"`);
    assert.ok(!/\b[A-Z][a-z]/.test(caseFile.garyQuote), `${entry.id} garyQuote should be lowercase: "${caseFile.garyQuote}"`);
    assert.ok(caseFile.hazards.length >= 2 && caseFile.hazards.length <= 5, `${entry.id} should list 2–5 hazards`);
    for (const h of caseFile.hazards) assert.ok(h.trim().length > 0, `${entry.id} has empty hazard chip`);
    assert.ok(caseFile.loadLines.length >= 2, `${entry.id} should provide loading status lines`);
    for (const line of caseFile.loadLines) assert.ok(line.trim().length > 0, `${entry.id} has empty loadLine`);

    const def = entry.build();
    assert.deepEqual(def.caseFile, caseFile);
    const minX = def.surface[1].x;
    const maxX = def.surface[def.surface.length - 2].x;
    const marmots = def.marmots ?? [];
    assert.equal(marmots.length, 3, `${entry.id} should have three marmot cameos`);
    assert.ok(marmots.some((m) => m.beanie), `${entry.id} needs at least one beanie marmot`);
    const gags = marmots.map((m) => m.gag);
    assert.ok(gags.every(Boolean), `${entry.id} marmots should each define a gag`);
    assert.equal(new Set(gags).size, gags.length, `${entry.id} marmot gags should be unique`);
    for (const marmot of marmots) {
      assert.ok(marmot.x >= minX && marmot.x <= maxX, `${entry.id} marmot x=${marmot.x} is outside terrain`);
      const inside = (a: number, b: number) => marmot.x > a && marmot.x < b;
      assert.ok(!def.ponds.some((p) => inside(p.x1, p.x2)), `${entry.id} marmot x=${marmot.x} is in a pond`);
      assert.ok(!def.chasms.some((c) => inside(c.x1, c.x2)), `${entry.id} marmot x=${marmot.x} is in a chasm`);
    }
  }
  const allGags = LEVELS.flatMap((entry) => (entry.build().marmots ?? []).map((m) => m.gag));
  assert.equal(new Set(allGags).size, allGags.length, 'marmot hijinks should be distinct across mountains');
});

test('makeMarmot builds cleanly and adds the red beanie only when requested', () => {
  const plain = makeMarmot();
  const hatted = makeMarmot({ beanie: true });
  for (const rig of [plain, hatted]) {
    assert.ok(rig.root instanceof THREE.Group);
    assert.ok(rig.head instanceof THREE.Group);
    assert.equal(rig.arms.length, 2);
    assert.equal(rig.head.parent, rig.root);
    assert.equal(rig.arms[0].parent, rig.root);
    assert.equal(rig.arms[1].parent, rig.root);
  }
  const meshCount = (root: THREE.Object3D) => {
    let count = 0;
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) count++;
    });
    return count;
  };
  assert.ok(meshCount(hatted.root) > meshCount(plain.root));

  const hatColors = new Set<number>();
  hatted.head.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.material instanceof THREE.MeshToonMaterial) {
      hatColors.add(mesh.material.color.getHex());
    }
  });
  for (const color of [0xe0473c, 0xc63a30, 0xfff2d4]) {
    assert.ok(hatColors.has(color), `missing beanie color #${color.toString(16)}`);
  }

  for (const gag of MARMOT_GAGS) {
    const gagged = makeMarmot({ beanie: true, gag });
    assert.ok(meshCount(gagged.root) > meshCount(hatted.root), `gag "${gag}" should add prop meshes`);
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

  const sunnyTop = shortAtmo.sample(500).skyTop.getHex();
  shortAtmo.setRange(0, 11200, 'autumn-storm');
  const autumnTop = shortAtmo.sample(560).skyTop.getHex();
  assert.notEqual(autumnTop, sunnyTop, 'autumn-storm theme should use distinct sky palette');
  assert.equal(shortAtmo.sample(11200).sunCore.getHex(), 0xffe066);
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
  assert.equal(strict.verdict, 'Incident Review Required');
  assert.equal(strict.shiftTier, 'incident');
  assert.equal(strict.shiftBonusStars, 0);
  assert.deepEqual(strict.badges, ['Zero Friendly Fire']);

  const relaxed = performanceReview(
    { deaths: 1, friendlyFireDeaths: 0, shrines: 2, elapsedMs: 45_000 },
    { speedSeconds: 60, miracleShrines: 2, maxDeaths: 2 },
  );
  assert.equal(relaxed.verdict, 'Cleared Shift');
  assert.equal(relaxed.shiftTier, 'cleared');
  assert.equal(relaxed.shiftBonusStars, 10);
  assert.deepEqual(relaxed.badges, ['Zero Friendly Fire', 'Miracle Worker', 'Speed Demon']);
});

test('campaign rotating slabs clear the terrain through their full swing', () => {
  for (const entry of LEVELS) {
    if (!entry.build().rotatingSlabs?.length) continue;
    const sim = new Sim({ levelId: entry.id, seed: 1 });
    for (const slab of sim.hazardsOf(RotatingSlab)) {
      for (let step = 0; step < 180; step++) {
        slab.update(step * slab.periodMs / 180);
        const c = Math.cos(slab.angle), s = Math.sin(slab.angle);
        for (let i = 0; i <= 32; i++) {
          const u = slab.length * (i / 32 - 0.5);
          for (const v of [-slab.thickness / 2, slab.thickness / 2]) {
            const x = slab.pivotX + u * c - v * s;
            const y = slab.pivotY + u * s + v * c;
            assert.ok(sim.terrain.heightAt(x) - y >= 12, entry.id + ' slab at ' + slab.pivotX);
          }
        }
      }
    }
  }
});
