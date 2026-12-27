// Curated starter templates for the Heaven HR Field Architect (Level Creator).
// Every template is pure data, validates cleanly with zero issues, and compiles into a playable LevelDef.

import { CUSTOM_LEVEL_VERSION, type CustomLevelDoc } from './custom-level';
import type { LevelVisualTheme } from './level';

export interface CustomTemplate {
  id: string;
  name: string;
  subtitle: string;
  theme: LevelVisualTheme;
  build: () => CustomLevelDoc;
}

function buildBlankFoothills(): CustomLevelDoc {
  return {
    version: CUSTOM_LEVEL_VERSION,
    id: 'custom-blank-foothills',
    name: 'Blank Foothills',
    author: 'Heaven HR',
    theme: 'sunny',
    loadout: ['gust', 'earth', 'boulder'],
    summitX: 3400,
    seed: 10101,
    surface: [
      { x: 0, y: 3000 },
      { x: 520, y: 2960 },
      { x: 1080, y: 2890 },
      { x: 1680, y: 2810 },
      { x: 2280, y: 2720 },
      { x: 2860, y: 2610 },
      { x: 3400, y: 2520 },
    ],
    items: [
      { id: 'sign-1', kind: 'sign', x: 260, text: 'FRESH MOUNTAIN', subtitle: 'ADD HAZARDS HERE' },
    ],
  };
}

function buildBearsAndBoulders(): CustomLevelDoc {
  return {
    version: CUSTOM_LEVEL_VERSION,
    id: 'custom-bears-and-boulders',
    name: 'Bear & Boulder Run',
    author: 'Heaven HR',
    theme: 'autumn-storm',
    loadout: ['gust', 'earth', 'boulder'],
    summitX: 5200,
    seed: 20202,
    surface: [
      { x: 0, y: 3000 },
      { x: 460, y: 2980 },
      { x: 1040, y: 2930 },
      { x: 1640, y: 2860 },
      { x: 2260, y: 2830 },
      { x: 2840, y: 2790 },
      { x: 3420, y: 2660 },
      { x: 4060, y: 2510 },
      { x: 4620, y: 2430 },
      { x: 5200, y: 2320 },
    ],
    items: [
      { id: 'sign-pond', kind: 'sign', x: 520, text: 'COLD POND', subtitle: 'NO FISH HUGGING' },
      { id: 'pond-1', kind: 'pond', x: 820, width: 250, depth: 105 },
      { id: 'split-1', kind: 'split', x: 1220, label: 'Pond Bank' },
      { id: 'bear-1', kind: 'bear', x: 1680, patrolHalfWidth: 110, facing: -1 },
      { id: 'goat-1', kind: 'goat', x: 2320, patrolHalfWidth: 55, facing: -1 },
      { id: 'split-2', kind: 'split', x: 2620, label: 'Goat Ledge' },
      { id: 'chasm-1', kind: 'chasm', x: 2960, width: 230, depth: 240 },
      { id: 'sign-rocks', kind: 'sign', x: 3300, text: 'ROCK CHUTE', subtitle: 'LOOK UPHILL' },
      {
        id: 'boulder-1',
        kind: 'boulderZone',
        x: 3740,
        triggerWidth: 380,
        spawnOffsetX: 280,
        minGapMs: 2800,
        maxSpawns: 3,
      },
      { id: 'split-3', kind: 'split', x: 4220, label: 'Storm Ridge' },
      { id: 'storm-1', kind: 'storm', x: 4640 },
    ],
  };
}

function buildNimbusSkyRun(): CustomLevelDoc {
  return {
    version: CUSTOM_LEVEL_VERSION,
    id: 'custom-nimbus-sky-run',
    name: 'Nimbus Skyway',
    author: 'Heaven HR',
    theme: 'glacier-aurora',
    loadout: ['gust', 'nimbus', 'tether'],
    summitX: 5600,
    seed: 30303,
    surface: [
      { x: 0, y: 3100 },
      { x: 560, y: 3060 },
      { x: 1160, y: 2990 },
      { x: 1840, y: 2900 },
      { x: 2560, y: 2790 },
      { x: 3260, y: 2670 },
      { x: 3960, y: 2550 },
      { x: 4640, y: 2430 },
      { x: 5180, y: 2350 },
      { x: 5600, y: 2290 },
    ],
    items: [
      { id: 'sign-ice', kind: 'sign', x: 360, text: 'GLACIER WAY', subtitle: 'BOUNCE & SWING' },
      { id: 'ice-1', kind: 'iceZone', x: 760, width: 420 },
      { id: 'geyser-1', kind: 'geyser', x: 1180, gentle: true, angleDeg: 14, periodMs: 4200, phaseOffsetMs: 0 },
      { id: 'chasm-1', kind: 'chasm', x: 1580, width: 250, depth: 260 },
      { id: 'bridge-1', kind: 'crumbleBridge', x: 1580, width: 250, yOffset: 0, style: 'alpine' },
      { id: 'split-1', kind: 'split', x: 1960, label: 'Frost Span' },
      {
        id: 'mplat-1',
        kind: 'movingPlatform',
        x: 2320,
        yOffset: -115,
        dx: 360,
        dy: -55,
        width: 150,
        periodMs: 4800,
        trigger: 'weight',
        style: 'gondola',
      },
      { id: 'chasm-2', kind: 'chasm', x: 2520, width: 280, depth: 280 },
      { id: 'platform-1', kind: 'platform', x: 3060, width: 280, yOffset: -150, style: 'ice' },
      { id: 'geyser-2', kind: 'geyser', x: 2940, angleDeg: 16, periodMs: 4600, phaseOffsetMs: 900 },
      { id: 'split-2', kind: 'split', x: 3480, label: 'Aurora Lift' },
      { id: 'ice-2', kind: 'iceZone', x: 3820, width: 460 },
      { id: 'chasm-3', kind: 'chasm', x: 4320, width: 260, depth: 270 },
      { id: 'bridge-2', kind: 'crumbleBridge', x: 4320, width: 260, yOffset: 0, style: 'alpine' },
      {
        id: 'mplat-2',
        kind: 'movingPlatform',
        x: 4780,
        yOffset: -100,
        dx: 280,
        dy: -90,
        width: 145,
        periodMs: 4400,
        trigger: 'cycle',
        style: 'cloudLift',
      },
      { id: 'geyser-3', kind: 'geyser', x: 4980, gentle: false, angleDeg: 10, periodMs: 4400, phaseOffsetMs: 1400 },
    ],
  };
}

function buildVolcanoGauntlet(): CustomLevelDoc {
  return {
    version: CUSTOM_LEVEL_VERSION,
    id: 'custom-volcano-gauntlet',
    name: 'Caldera Express',
    author: 'Heaven HR',
    theme: 'volcanic-jungle',
    loadout: ['gust', 'earth', 'boulder'],
    summitX: 5800,
    seed: 40404,
    surface: [
      { x: 0, y: 3300 },
      { x: 560, y: 3260 },
      { x: 1180, y: 3180 },
      { x: 1840, y: 3090 },
      { x: 2560, y: 2970 },
      { x: 3280, y: 2850 },
      { x: 3980, y: 2720 },
      { x: 4680, y: 2580 },
      { x: 5300, y: 2470 },
      { x: 5800, y: 2390 },
    ],
    items: [
      { id: 'sign-caldera', kind: 'sign', x: 340, text: 'HOT FLOOR', subtitle: 'BOUNCE HIGH' },
      { id: 'mushroom-1', kind: 'mushroom', x: 640, bounceVy: 15 },
      { id: 'chomper-1', kind: 'chomper', x: 960, facing: -1 },
      { id: 'platform-1', kind: 'platform', x: 980, width: 320, yOffset: -165, style: 'bamboo' },
      { id: 'lava-1', kind: 'lavaPit', x: 1460, width: 260, depth: 150 },
      { id: 'updraft-1', kind: 'updraft', x: 1460, width: 100, height: 320 },
      { id: 'split-1', kind: 'split', x: 1860, label: 'Canopy Rim' },
      { id: 'lava-2', kind: 'lavaPit', x: 2280, width: 280, depth: 160 },
      { id: 'bridge-1', kind: 'crumbleBridge', x: 2280, width: 280, yOffset: 0, style: 'basalt' },
      { id: 'chomper-2', kind: 'chomper', x: 2780, facing: -1 },
      { id: 'vent-1', kind: 'lavaVent', x: 3220, triggerWidth: 560, targetOffsetX: -320, periodMs: 4100, maxSpawns: 4 },
      { id: 'split-2', kind: 'split', x: 3460, label: 'Magma Arch' },
      { id: 'lava-3', kind: 'lavaPit', x: 3860, width: 300, depth: 170 },
      { id: 'slab-1', kind: 'rotatingSlab', x: 3860, yOffset: -70, length: 260, mode: 'seesaw', periodMs: 4600, dir: 1 },
      { id: 'mushroom-2', kind: 'mushroom', x: 4320, bounceVy: 15.5 },
      { id: 'updraft-2', kind: 'updraft', x: 4720, width: 110, height: 340 },
      { id: 'lava-4', kind: 'lavaPit', x: 4740, width: 260, depth: 160 },
      { id: 'vent-2', kind: 'lavaVent', x: 5260, triggerWidth: 520, targetOffsetX: -300, periodMs: 4000, maxSpawns: 4 },
    ],
  };
}

export const CUSTOM_TEMPLATES: readonly CustomTemplate[] = [
  {
    id: 'blank-foothills',
    name: 'Blank Foothills',
    subtitle: 'A clean, gentle starter slope ready for your own hazards and terrain sculpting.',
    theme: 'sunny',
    build: buildBlankFoothills,
  },
  {
    id: 'bears-and-boulders',
    name: 'Bear & Boulder Run',
    subtitle: 'Classic alpine gauntlet with a pond, bear, mountain goat, boulder chute, chasm, and storm.',
    theme: 'autumn-storm',
    build: buildBearsAndBoulders,
  },
  {
    id: 'nimbus-sky-run',
    name: 'Nimbus Skyway',
    subtitle: 'Glacial aerial run built for Nimbus & Tether with geysers, chasms, lifts, bridges, and ice.',
    theme: 'glacier-aurora',
    build: buildNimbusSkyRun,
  },
  {
    id: 'volcano-gauntlet',
    name: 'Caldera Express',
    subtitle: 'Volcanic obstacle course packed with lava pits, chompers, mortar vents, mushrooms, updrafts, and a rotating slab.',
    theme: 'volcanic-jungle',
    build: buildVolcanoGauntlet,
  },
];
