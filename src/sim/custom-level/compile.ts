// Compilation of a CustomLevelDoc into a deterministic runtime LevelDef.
// Strictly pure & deterministic: no renderer, no DOM, no Math.random().

import { GARY } from '../config';
import type {
  AvalancheDef,
  BaseCampSignDef,
  BearDef,
  BeehiveDef,
  BiomeRanges,
  BlowholeDef,
  BoulderZoneDef,
  ChasmDef,
  ChomperDef,
  CorniceDef,
  CrumbleBridgeDef,
  CustomCheckpointDef,
  DustDevilDef,
  FallingTreeDef,
  GeyserDef,
  GoatDef,
  GravityZoneDef,
  HallMonitorDef,
  IceZoneDef,
  LavaPitDef,
  LavaVentDef,
  LevelDef,
  MarmotCameoDef,
  MovingPlatformDef,
  MushroomDef,
  PlatformDef,
  PondDef,
  PowderZoneDef,
  Pt,
  QuicksandDef,
  QuipTriggerDef,
  RotatingSlabDef,
  RubberStampDef,
  SceneryPropDef,
  ScreeZoneDef,
  SnowballPatchDef,
  SnowballZoneDef,
  SolarPrismDef,
  SoulTubeDef,
  SprintSplitDef,
  SprintTargets,
  StarlightDomeDef,
  StormDef,
  SunFlareDef,
  SunPendulumDef,
  TrailSignDef,
  TriggerPadDef,
  UpdraftDef,
  WindZoneDef,
} from '../level';
import { resolveAllowedLoadout } from '../powers';
import {
  CUSTOM_ITEM_BOUNDS,
  DEFAULT_BASE_Y,
  LEFT_RUNOFF_PX,
  RIGHT_FLAT_RUNOFF_PX,
  RIGHT_TOTAL_RUNOFF_PX,
  WALL_HEIGHT_PX,
  clamp,
  isCutout,
  stableSeed,
  type CustomItem,
  type CustomItemKind,
  type CustomLevelDoc,
  type CutoutItem,
} from './schema';
import { sampleSurfaceY } from './terrain';
import { normalizeCustomLevel } from './normalize';

interface ResolvedCutout {
  item: CutoutItem;
  x1: number;
  x2: number;
  leftBankY: number;
  rightBankY: number;
  surfaceY: number;
  bottomY: number;
}

/**
 * Carve pond/chasm/lavaPit/quicksand basins into an uncarved base surface polyline while preserving
 * strictly non-decreasing x coordinates, clean rims/banks, and safe runoff buffers.
 */
function buildCarvedSurface(
  baseNodes: readonly Pt[],
  cutouts: readonly ResolvedCutout[],
  startGroundY: number,
  summitX: number,
  summitGroundY: number,
): Pt[] {
  const leftX = -LEFT_RUNOFF_PX;
  const flatRightX = summitX + RIGHT_FLAT_RUNOFF_PX;
  const rightX = summitX + RIGHT_TOTAL_RUNOFF_PX;
  const rightEndY = summitGroundY + 60;

  const uncarved: Pt[] = [
    { x: leftX, y: startGroundY },
    { x: 0, y: startGroundY },
  ];
  for (const pt of baseNodes) {
    if (pt.x > 2 && pt.x < summitX - 2) {
      uncarved.push({ x: pt.x, y: pt.y });
    }
  }
  uncarved.push(
    { x: summitX, y: summitGroundY },
    { x: flatRightX, y: summitGroundY },
    { x: rightX, y: rightEndY },
  );

  const carved: Pt[] = [];
  let cutIdx = 0;

  const pushPt = (p: Pt) => {
    const prev = carved[carved.length - 1];
    if (prev) {
      if (p.x < prev.x) return;
      if (prev.x === p.x && prev.y === p.y) return;
    }
    carved.push(p);
  };

  const emitCutout = (cut: ResolvedCutout) => {
    const w = cut.x2 - cut.x1;
    if (cut.item.kind === 'chasm') {
      pushPt({ x: cut.x1, y: cut.leftBankY });
      pushPt({ x: cut.x1, y: cut.bottomY });
      pushPt({ x: cut.x2, y: cut.bottomY });
      pushPt({ x: cut.x2, y: cut.rightBankY });
    } else {
      const bankInset = Math.min(36, Math.max(12, Math.round(w * 0.14)));
      const floorX1 = Math.min(cut.x1 + bankInset, Math.floor((cut.x1 + cut.x2) / 2) - 4);
      const floorX2 = Math.max(cut.x2 - bankInset, Math.ceil((cut.x1 + cut.x2) / 2) + 4);
      pushPt({ x: cut.x1, y: cut.leftBankY });
      pushPt({ x: floorX1, y: cut.bottomY });
      pushPt({ x: floorX2, y: cut.bottomY });
      pushPt({ x: cut.x2, y: cut.rightBankY });
    }
  };

  for (const pt of uncarved) {
    while (cutIdx < cutouts.length && cutouts[cutIdx].x2 <= pt.x) {
      emitCutout(cutouts[cutIdx]);
      cutIdx++;
    }
    if (cutIdx < cutouts.length && pt.x >= cutouts[cutIdx].x1 - 1 && pt.x <= cutouts[cutIdx].x2 + 1) {
      continue;
    }
    pushPt(pt);
  }
  while (cutIdx < cutouts.length) {
    emitCutout(cutouts[cutIdx]);
    cutIdx++;
  }

  const first = carved[0];
  const last = carved[carved.length - 1];
  return [
    { x: first.x, y: first.y - WALL_HEIGHT_PX },
    ...carved,
    { x: last.x, y: last.y - WALL_HEIGHT_PX },
  ];
}

function summarizeHazardChips(items: readonly CustomItem[]): readonly string[] {
  const labels: Record<CustomItemKind, string | null> = {
    pond: 'Pond',
    chasm: 'Chasm',
    lavaPit: 'Lava',
    quicksand: 'Quicksand',
    bear: 'Bear',
    goat: 'Goat',
    beehive: 'Bees',
    chomper: 'Chomper',
    boulderZone: 'Boulders',
    snowballZone: 'Snowballs',
    fallingTree: 'Trees',
    geyser: 'Geysers',
    blowhole: 'Blowholes',
    lavaVent: 'Lava Bombs',
    crumbleBridge: 'Bridges',
    platform: null,
    movingPlatform: null,
    rotatingSlab: 'Slabs',
    updraft: 'Updrafts',
    mushroom: 'Mushrooms',
    storm: 'Storm',
    iceZone: 'Ice',
    powderZone: 'Powder',
    screeZone: 'Scree',
    windZone: 'Crosswind',
    dustDevil: 'Dust Devils',
    sunPendulum: 'Pendulums',
    solarPrism: 'Prisms',
    avalanche: 'Avalanche',
    cornice: 'Cornices',
    snowballPatch: 'Snowballs',
    starlightDome: 'Zero-G',
    sunFlare: 'Sun Flares',
    rubberStamp: 'Stamps',
    soulTube: 'Soul-Tubes',
    hallMonitor: 'Monitors',
    prop: null,
    checkpoint: null,
    triggerPad: null,
    quipTrigger: null,
    gravityZone: 'Gravity',
    sign: null,
    split: null,
  };
  const chips: string[] = [];
  for (const item of items) {
    const label = labels[item.kind];
    if (label && !chips.includes(label)) {
      chips.push(label);
      if (chips.length >= 4) break;
    }
  }
  if (chips.length === 0) return ['Open Trail', 'Custom'];
  if (chips.length === 1) chips.push('Custom');
  return chips;
}

function computeSprintTargets(
  doc: CustomLevelDoc,
  splits: readonly SprintSplitDef[],
): SprintTargets {
  const seed = doc.seed ?? stableSeed(`${doc.id}:${doc.name}:${doc.summitX}`);
  let deitySeconds: number;
  let goldSeconds: number;
  let silverSeconds: number;
  let bronzeSeconds: number;

  if (doc.clearTimeMs !== undefined && doc.clearTimeMs > 0) {
    const clearSec = Math.max(5, doc.clearTimeMs / 1000);
    deitySeconds = Math.max(4, Math.round(clearSec * 0.85));
    goldSeconds = Math.max(deitySeconds + 2, Math.round(clearSec));
    silverSeconds = Math.max(goldSeconds + 3, Math.round(clearSec * 1.25));
    bronzeSeconds = Math.max(silverSeconds + 4, Math.round(clearSec * 1.6));
  } else {
    const baseSec = doc.summitX / 110;
    deitySeconds = Math.max(8, Math.round(baseSec * 0.55));
    goldSeconds = Math.max(deitySeconds + 3, Math.round(baseSec * 0.72));
    silverSeconds = Math.max(goldSeconds + 4, Math.round(baseSec * 0.92));
    bronzeSeconds = Math.max(silverSeconds + 5, Math.round(baseSec * 1.2));
  }

  return splits.length > 0
    ? { seed, bronzeSeconds, silverSeconds, goldSeconds, deitySeconds, splits }
    : { seed, bronzeSeconds, silverSeconds, goldSeconds, deitySeconds };
}

/** Compile a CustomLevelDoc into a playable, deterministic LevelDef ready for Sim and WorldRenderer. */
export function compileCustomLevel(doc: CustomLevelDoc): LevelDef {
  const norm = normalizeCustomLevel(doc);
  const summitX = norm.summitX;

  const baseNodes: Pt[] =
    norm.surface.length >= 2
      ? norm.surface
      : [
          { x: 0, y: DEFAULT_BASE_Y },
          { x: summitX, y: DEFAULT_BASE_Y - 360 },
        ];

  const baseY = (x: number) => sampleSurfaceY(baseNodes, x);
  const startGroundY = Math.round(baseY(0));
  const summitGroundY = Math.round(baseY(summitX));

  const rawCutouts = norm.items
    .filter(isCutout)
    .map((item) => {
      const half = Math.round(item.width / 2);
      const x1 = Math.max(60, Math.round(item.x - half));
      const x2 = Math.min(summitX - 60, Math.round(item.x + half));
      return { item, x1, x2 };
    })
    .filter((c) => c.x2 - c.x1 >= 60)
    .sort((a, b) => a.x1 - b.x1);

  const resolvedCutouts: ResolvedCutout[] = [];
  let minAllowedX1 = 60;
  for (const raw of rawCutouts) {
    const x1 = Math.max(raw.x1, minAllowedX1);
    const x2 = raw.x2;
    if (x2 - x1 < 60) continue;
    const leftBankY = Math.round(baseY(x1));
    const rightBankY = Math.round(baseY(x2));
    const rimMaxY = Math.max(leftBankY, rightBankY);
    const depth = Math.max(60, Math.round(raw.item.depth));

    let surfaceY: number;
    let bottomY: number;
    if (raw.item.kind === 'chasm') {
      surfaceY = Math.round((leftBankY + rightBankY) / 2);
      bottomY = Math.round(rimMaxY + Math.max(120, depth));
    } else if (raw.item.kind === 'pond') {
      surfaceY = rimMaxY + 10;
      bottomY = surfaceY + depth;
    } else if (raw.item.kind === 'lavaPit') {
      surfaceY = rimMaxY + 18;
      bottomY = surfaceY + depth;
    } else {
      surfaceY = rimMaxY + 6;
      bottomY = surfaceY + depth;
    }

    resolvedCutouts.push({ item: raw.item, x1, x2, leftBankY, rightBankY, surfaceY, bottomY });
    minAllowedX1 = x2 + 24;
  }

  const surface = buildCarvedSurface(baseNodes, resolvedCutouts, startGroundY, summitX, summitGroundY);

  const ponds: PondDef[] = [];
  const chasms: ChasmDef[] = [];
  const lavaPits: LavaPitDef[] = [];
  const quicksands: QuicksandDef[] = [];

  for (const cut of resolvedCutouts) {
    const lure = cut.item.lureText;
    switch (cut.item.kind) {
      case 'pond':
        ponds.push({ x1: cut.x1, x2: cut.x2, surfaceY: cut.surfaceY, bottomY: cut.bottomY, ...(lure ? { lureText: lure } : {}) });
        break;
      case 'chasm':
        chasms.push({
          x1: cut.x1,
          x2: cut.x2,
          topY: cut.surfaceY,
          floorY: cut.bottomY,
          dropPanelWidth: 64,
          ...(lure ? { lureText: lure } : {}),
        });
        break;
      case 'lavaPit':
        lavaPits.push({ x1: cut.x1, x2: cut.x2, surfaceY: cut.surfaceY, bottomY: cut.bottomY, ...(lure ? { lureText: lure } : {}) });
        break;
      case 'quicksand':
        quicksands.push({ x1: cut.x1, x2: cut.x2, surfaceY: cut.surfaceY, bottomY: cut.bottomY, ...(lure ? { lureText: lure } : {}) });
        break;
    }
  }

  const bears: BearDef[] = [];
  const goats: GoatDef[] = [];
  const beehives: BeehiveDef[] = [];
  const chompers: ChomperDef[] = [];
  const fallingTrees: FallingTreeDef[] = [];
  const geysers: GeyserDef[] = [];
  const blowholes: BlowholeDef[] = [];
  const boulderZones: BoulderZoneDef[] = [];
  const snowballZones: SnowballZoneDef[] = [];
  const snowballPatches: SnowballPatchDef[] = [];
  const avalanches: AvalancheDef[] = [];
  const cornices: CorniceDef[] = [];
  const lavaVents: LavaVentDef[] = [];
  const crumbleBridges: CrumbleBridgeDef[] = [];
  const platforms: PlatformDef[] = [];
  const movingPlatforms: MovingPlatformDef[] = [];
  const rotatingSlabs: RotatingSlabDef[] = [];
  const sunPendulums: SunPendulumDef[] = [];
  const solarPrisms: SolarPrismDef[] = [];
  const updrafts: UpdraftDef[] = [];
  const mushrooms: MushroomDef[] = [];
  const dustDevils: DustDevilDef[] = [];
  const rubberStamps: RubberStampDef[] = [];
  const soulTubes: SoulTubeDef[] = [];
  const hallMonitors: HallMonitorDef[] = [];
  const starlightDomes: StarlightDomeDef[] = [];
  const sunFlares: SunFlareDef[] = [];
  const storms: StormDef[] = [];
  const iceZones: IceZoneDef[] = [];
  const powderZones: PowderZoneDef[] = [];
  const screeZones: ScreeZoneDef[] = [];
  const windZones: WindZoneDef[] = [];
  const props: SceneryPropDef[] = [];
  const marmots: MarmotCameoDef[] = [];
  const checkpoints: CustomCheckpointDef[] = [];
  const triggerPads: TriggerPadDef[] = [];
  const quipTriggers: QuipTriggerDef[] = [];
  const gravityZones: GravityZoneDef[] = [];
  const signs: TrailSignDef[] = [];
  const splits: SprintSplitDef[] = [];

  for (const item of norm.items) {
    switch (item.kind) {
      case 'pond':
      case 'chasm':
      case 'lavaPit':
      case 'quicksand':
        break;
      case 'bear': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.bearDefault;
        const minX = Math.max(40, Math.round(item.x - hw));
        const maxX = Math.min(summitX - 40, Math.round(item.x + hw));
        const def: BearDef = {
          minX: Math.min(minX, maxX - 20),
          maxX: Math.max(maxX, minX + 20),
          y: Math.round(baseY(item.x) + (item.yOffset ?? 0) - 26),
        };
        if (item.facing !== undefined) def.facing = item.facing;
        if (item.lureText) def.lureText = item.lureText;
        bears.push(def);
        break;
      }
      case 'goat': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.goatDefault;
        const def: GoatDef = {
          x: item.x,
          minX: Math.max(40, Math.round(item.x - hw)),
          maxX: Math.min(summitX - 40, Math.round(item.x + hw)),
          facing: item.facing ?? -1,
        };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.lureText) def.lureText = item.lureText;
        goats.push(def);
        break;
      }
      case 'beehive': {
        const def: BeehiveDef = { x: item.x };
        if (item.height !== undefined) def.height = item.height;
        if (item.lureText) def.lureText = item.lureText;
        beehives.push(def);
        break;
      }
      case 'chomper': {
        const def: ChomperDef = { x: item.x, facing: item.facing ?? -1 };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.lureText) def.lureText = item.lureText;
        chompers.push(def);
        break;
      }
      case 'fallingTree': {
        const def: FallingTreeDef = { x: item.x, leanDir: item.leanDir ?? 1 };
        if (item.height !== undefined) def.height = item.height;
        if (item.lureText) def.lureText = item.lureText;
        fallingTrees.push(def);
        break;
      }
      case 'geyser': {
        const def: GeyserDef = { id: item.id, x: item.x };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.gentle !== undefined) def.gentle = item.gentle;
        if (item.angleDeg !== undefined) def.angleDeg = item.angleDeg;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        geysers.push(def);
        break;
      }
      case 'blowhole': {
        const def: BlowholeDef = { id: item.id, x: item.x };
        if (item.height !== undefined) def.height = item.height;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        blowholes.push(def);
        break;
      }
      case 'boulderZone': {
        const triggerW = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.boulderTriggerWidth.default;
        const fromX = Math.max(40, Math.round(item.x - triggerW / 2));
        const toX = Math.min(summitX - 40, Math.round(item.x + triggerW / 2));
        const spawnOffsetX = item.spawnOffsetX ?? Math.round(triggerW / 2) + 80;
        const spawnX = Math.round(clamp(item.x + spawnOffsetX, 40, summitX + 120));
        const spawnY = Math.round(baseY(spawnX) + (item.spawnOffsetY ?? 0));
        const minGapMs = item.minGapMs ?? CUSTOM_ITEM_BOUNDS.boulderMinGapMs.default;
        const def: BoulderZoneDef = {
          id: item.id,
          fromX,
          toX: Math.max(fromX + 80, toX),
          spawn: { x: spawnX, y: spawnY },
          minGapMs,
          maxGapMs: Math.round(minGapMs * 1.35),
          maxSpawns: item.maxSpawns ?? CUSTOM_ITEM_BOUNDS.maxSpawns.default,
        };
        if (item.lureText) def.lureText = item.lureText;
        boulderZones.push(def);
        break;
      }
      case 'snowballZone': {
        const triggerW = item.triggerWidth ?? 380;
        const fromX = Math.max(40, Math.round(item.x - triggerW / 2));
        const toX = Math.min(summitX - 40, Math.round(item.x + triggerW / 2));
        const spawnOffsetX = item.spawnOffsetX ?? Math.round(triggerW / 2) + 80;
        const spawnX = Math.round(clamp(item.x + spawnOffsetX, 40, summitX + 120));
        const spawnY = Math.round(baseY(spawnX) + (item.spawnOffsetY ?? 0));
        const minGapMs = item.minGapMs ?? 3000;
        const def: SnowballZoneDef = {
          fromX,
          toX: Math.max(fromX + 80, toX),
          spawn: { x: spawnX, y: spawnY },
          minGapMs,
          maxGapMs: Math.round(minGapMs * 1.35),
          maxSpawns: item.maxSpawns ?? CUSTOM_ITEM_BOUNDS.maxSpawns.default,
        };
        if (item.lureText) def.lureText = item.lureText;
        snowballZones.push(def);
        break;
      }
      case 'lavaVent': {
        const triggerW = item.triggerWidth ?? CUSTOM_ITEM_BOUNDS.lavaVentTriggerWidth.default;
        const triggerCenter = item.x + (item.triggerOffsetX ?? Math.round(-80 - triggerW / 2));
        const fromX = Math.max(40, Math.round(triggerCenter - triggerW / 2));
        const toX = Math.min(summitX - 40, Math.round(triggerCenter + triggerW / 2));
        const def: LavaVentDef = {
          x: item.x,
          fromX: Math.min(fromX, Math.max(40, toX - 80)),
          toX: Math.max(fromX + 80, toX),
          targetOffsetX: item.targetOffsetX ?? CUSTOM_ITEM_BOUNDS.lavaVentTargetOffsetX.default,
        };
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.maxSpawns !== undefined) def.maxSpawns = item.maxSpawns;
        if (item.lureText) def.lureText = item.lureText;
        lavaVents.push(def);
        break;
      }
      case 'crumbleBridge': {
        const half = Math.round(item.width / 2);
        const def: CrumbleBridgeDef = {
          id: item.id,
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          y: Math.round(baseY(item.x) + (item.yOffset ?? 0)),
        };
        if (item.style !== undefined) def.style = item.style;
        if (item.lureText) def.lureText = item.lureText;
        crumbleBridges.push(def);
        break;
      }
      case 'platform': {
        const half = Math.round(item.width / 2);
        const def: PlatformDef = {
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          y: Math.round(baseY(item.x) + item.yOffset),
          thickness: 18,
        };
        if (item.solid !== undefined) def.solid = item.solid;
        if (item.style !== undefined) def.style = item.style;
        platforms.push(def);
        break;
      }
      case 'movingPlatform': {
        const y1 = Math.round(baseY(item.x) + item.yOffset);
        const def: MovingPlatformDef = {
          id: item.id,
          x1: item.x,
          y1,
          x2: item.x + item.dx,
          y2: y1 + item.dy,
          width: item.width,
        };
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.trigger !== undefined) def.trigger = item.trigger;
        if (item.style !== undefined) def.style = item.style;
        movingPlatforms.push(def);
        break;
      }
      case 'rotatingSlab': {
        const def: RotatingSlabDef = {
          id: item.id,
          pivotX: item.x,
          pivotY: Math.round(baseY(item.x) + item.yOffset),
          length: item.length,
        };
        if (item.mode !== undefined) def.mode = item.mode;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.dir !== undefined) def.dir = item.dir;
        rotatingSlabs.push(def);
        break;
      }
      case 'updraft': {
        const def: UpdraftDef = { x: item.x };
        if (item.width !== undefined) def.width = item.width;
        if (item.height !== undefined) def.height = item.height;
        if (item.lift !== undefined) def.lift = item.lift;
        updrafts.push(def);
        break;
      }
      case 'mushroom': {
        const def: MushroomDef = { x: item.x };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.radius !== undefined) def.radius = item.radius;
        if (item.bounceVy !== undefined) def.bounceVy = item.bounceVy;
        mushrooms.push(def);
        break;
      }
      case 'storm': {
        const def: StormDef = { x: item.x };
        if (item.lureText) def.lureText = item.lureText;
        storms.push(def);
        break;
      }
      case 'iceZone': {
        const half = Math.round(item.width / 2);
        iceZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half) });
        break;
      }
      case 'powderZone': {
        const half = Math.round(item.width / 2);
        powderZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half) });
        break;
      }
      case 'screeZone': {
        const half = Math.round(item.width / 2);
        screeZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half) });
        break;
      }
      case 'windZone': {
        const half = Math.round(item.width / 2);
        windZones.push({ x1: Math.round(item.x - half), x2: Math.round(item.x + half), dir: item.dir ?? -1 });
        break;
      }
      case 'dustDevil': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.dustDevilDefault;
        const minX = Math.max(40, Math.round(item.x - hw));
        const maxX = Math.min(summitX - 40, Math.round(item.x + hw));
        const def: DustDevilDef = {
          minX: Math.min(minX, maxX),
          maxX: Math.max(maxX, minX),
          y: Math.round(baseY(item.x)),
        };
        if (item.speed !== undefined) def.speed = item.speed;
        if (item.radius !== undefined) def.radius = item.radius;
        if (item.lureText) def.lureText = item.lureText;
        dustDevils.push(def);
        break;
      }
      case 'sunPendulum': {
        const def: SunPendulumDef = {
          pivotX: item.x,
          pivotY: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.sunPendulumYOffset.default)),
          armLength: item.armLength ?? CUSTOM_ITEM_BOUNDS.sunPendulumArmLength.default,
        };
        if (item.bobRadius !== undefined) def.bobRadius = item.bobRadius;
        if (item.maxAngle !== undefined) def.maxAngle = item.maxAngle;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        sunPendulums.push(def);
        break;
      }
      case 'solarPrism': {
        const def: SolarPrismDef = {
          x: item.x,
          y: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.solarPrismYOffset.default)),
          minAngle: item.minAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.minDefault,
          maxAngle: item.maxAngle ?? CUSTOM_ITEM_BOUNDS.solarPrismAngle.maxDefault,
        };
        if (item.range !== undefined) def.range = item.range;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        solarPrisms.push(def);
        break;
      }
      case 'avalanche': {
        const triggerX = Math.round(clamp(item.x + (item.triggerOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheTriggerOffsetX.default), 40, summitX - 60));
        const runoutX = Math.round(clamp(item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.avalancheRunoutOffsetX.default), Math.max(triggerX + 120, item.x + 120), summitX - 40));
        const def: AvalancheDef = {
          ridgeX: item.x,
          triggerX,
          runoutX,
        };
        if (item.speed !== undefined) def.speed = item.speed;
        if (item.massCount !== undefined) def.massCount = item.massCount;
        if (item.lureText) def.lureText = item.lureText;
        avalanches.push(def);
        break;
      }
      case 'cornice': {
        const half = Math.round(item.width / 2);
        const def: CorniceDef = {
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          y: Math.round(baseY(item.x) + (item.yOffset ?? 0)),
        };
        if (item.anchorSide !== undefined) def.anchorSide = item.anchorSide;
        if (item.crackMs !== undefined) def.crackMs = item.crackMs;
        if (item.rebuildMs !== undefined) def.rebuildMs = item.rebuildMs;
        cornices.push(def);
        break;
      }
      case 'snowballPatch': {
        const def: SnowballPatchDef = {
          x: item.x,
          runoutX: Math.min(summitX - 40, Math.round(item.x + (item.runoutOffsetX ?? CUSTOM_ITEM_BOUNDS.snowballPatchRunoutOffsetX.default))),
        };
        if (item.growthPerPx !== undefined) def.growthPerPx = item.growthPerPx;
        if (item.lureText) def.lureText = item.lureText;
        snowballPatches.push(def);
        break;
      }
      case 'starlightDome': {
        const def: StarlightDomeDef = {
          x: item.x,
          y: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.starlightDomeYOffset.default)),
        };
        if (item.radius !== undefined) def.radius = item.radius;
        if (item.gravityScale !== undefined) def.gravityScale = item.gravityScale;
        if (item.driftVx !== undefined) def.driftVx = item.driftVx;
        if (item.driftVy !== undefined) def.driftVy = item.driftVy;
        if (item.lureText) def.lureText = item.lureText;
        starlightDomes.push(def);
        break;
      }
      case 'sunFlare': {
        const def: SunFlareDef = {
          id: item.id,
          x: item.x,
          groundY: Math.round(baseY(item.x)),
        };
        if (item.height !== undefined) def.height = item.height;
        if (item.halfWidth !== undefined) def.halfWidth = item.halfWidth;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.telegraphMs !== undefined) def.telegraphMs = item.telegraphMs;
        if (item.activeMs !== undefined) def.activeMs = item.activeMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.lureText) def.lureText = item.lureText;
        sunFlares.push(def);
        break;
      }
      case 'rubberStamp': {
        const def: RubberStampDef = {
          id: item.id,
          x: item.x,
          groundY: Math.round(baseY(item.x)),
        };
        if (item.width !== undefined) def.width = item.width;
        if (item.hoverHeight !== undefined) def.hoverHeight = item.hoverHeight;
        if (item.periodMs !== undefined) def.periodMs = item.periodMs;
        if (item.telegraphMs !== undefined) def.telegraphMs = item.telegraphMs;
        if (item.phaseOffsetMs !== undefined) def.phaseOffsetMs = item.phaseOffsetMs;
        if (item.label !== undefined) def.label = item.label;
        if (item.lureText) def.lureText = item.lureText;
        rubberStamps.push(def);
        break;
      }
      case 'soulTube': {
        const rx = Math.round(clamp(item.x + (item.rejectOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultX), 40, summitX - 40));
        const ex = Math.round(clamp(item.x + (item.expressOffsetX ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultX), 40, summitX - 40));
        const ry = Math.round(baseY(item.x) + (item.rejectOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeRejectOffset.defaultY));
        const ey = Math.round(baseY(item.x) + (item.expressOffsetY ?? CUSTOM_ITEM_BOUNDS.soulTubeExpressOffset.defaultY));
        const def: SoulTubeDef = {
          id: item.id,
          x: item.x,
          rejectExit: { x: rx, y: ry },
          expressExit: { x: ex, y: ey },
        };
        if (item.lureText) def.lureText = item.lureText;
        soulTubes.push(def);
        break;
      }
      case 'hallMonitor': {
        const hw = item.patrolHalfWidth ?? CUSTOM_ITEM_BOUNDS.patrolHalfWidth.monitorDefault;
        const minX = Math.max(40, Math.round(item.x - hw));
        const maxX = Math.min(summitX - 40, Math.round(item.x + hw));
        const def: HallMonitorDef = {
          minX: Math.min(minX, maxX - 20),
          maxX: Math.max(maxX, minX + 20),
          y: Math.round(baseY(item.x) + (item.yOffset ?? CUSTOM_ITEM_BOUNDS.hallMonitorYOffset.default)),
        };
        if (item.speed !== undefined) def.speed = item.speed;
        if (item.facing !== undefined) def.facing = item.facing;
        if (item.lureText) def.lureText = item.lureText;
        hallMonitors.push(def);
        break;
      }
      case 'prop': {
        const propY =
          item.yOffset !== undefined && item.yOffset !== 0 ? Math.round(baseY(item.x) + item.yOffset) : undefined;
        const yProp = propY !== undefined ? { y: propY } : {};
        if (item.propKind === 'marmot') {
          marmots.push({
            x: item.x,
            facing: item.facing ?? -1,
            ...(item.beanie !== undefined ? { beanie: item.beanie } : {}),
            ...(item.gag !== undefined ? { gag: item.gag } : {}),
            ...yProp,
          });
        } else if (item.propKind === 'picnic' || item.propKind === 'crate') {
          props.push({ kind: item.propKind, x: item.x, ...yProp });
        } else if (item.propKind === 'snappedTrunk' || item.propKind === 'cairn' || item.propKind === 'singedGear' || item.propKind === 'oldShrine') {
          props.push({ kind: item.propKind, x: item.x, ...(item.tone !== undefined ? { tone: item.tone } : {}), ...yProp });
        } else if (item.propKind === 'slalomGate') {
          props.push({ kind: 'slalomGate', x: item.x, ...(item.color !== undefined ? { color: item.color } : {}), ...yProp });
        } else {
          switch (item.propKind) {
            case 'incidentBoard':
              props.push({ kind: 'incidentBoard', x: item.x, ...yProp });
              break;
            case 'clawedPost':
              props.push({ kind: 'clawedPost', x: item.x, ...yProp });
              break;
            case 'flattenedCamp':
              props.push({ kind: 'flattenedCamp', x: item.x, ...yProp });
              break;
            case 'bentSign':
              props.push({ kind: 'bentSign', x: item.x, ...yProp });
              break;
            case 'closedBarrier':
              props.push({ kind: 'closedBarrier', x: item.x, ...yProp });
              break;
            case 'brokenSled':
              props.push({ kind: 'brokenSled', x: item.x, ...yProp });
              break;
            case 'hikerSnowman':
              props.push({ kind: 'hikerSnowman', x: item.x, ...yProp });
              break;
            case 'tikiTotem':
              props.push({ kind: 'tikiTotem', x: item.x, ...yProp });
              break;
            case 'campfireRing':
              props.push({ kind: 'campfireRing', x: item.x, ...yProp });
              break;
            case 'trailLantern':
              props.push({ kind: 'trailLantern', x: item.x, ...yProp });
              break;
            case 'waypost':
              props.push({ kind: 'waypost', x: item.x, ...yProp });
              break;
            case 'iceStatue':
              props.push({ kind: 'iceStatue', x: item.x, ...yProp });
              break;
            case 'skiPylon':
              props.push({ kind: 'skiPylon', x: item.x, ...yProp });
              break;
            case 'tikiTorch':
              props.push({ kind: 'tikiTorch', x: item.x, ...yProp });
              break;
            case 'glowShrooms':
              props.push({ kind: 'glowShrooms', x: item.x, ...yProp });
              break;
            case 'saguaro':
              props.push({ kind: 'saguaro', x: item.x, ...yProp });
              break;
            case 'sundial':
              props.push({ kind: 'sundial', x: item.x, ...yProp });
              break;
            case 'neonGate':
              props.push({ kind: 'neonGate', x: item.x, ...yProp });
              break;
            case 'crystalCluster':
              props.push({ kind: 'crystalCluster', x: item.x, ...yProp });
              break;
            case 'radarDish':
              props.push({ kind: 'radarDish', x: item.x, ...yProp });
              break;
            case 'streetLamp':
              props.push({ kind: 'streetLamp', x: item.x, ...yProp });
              break;
            case 'trophyPlinth':
              props.push({ kind: 'trophyPlinth', x: item.x, ...yProp });
              break;
            case 'goldenArch':
              props.push({ kind: 'goldenArch', x: item.x, ...yProp });
              break;
            case 'sphinxMarmot':
              props.push({ kind: 'sphinxMarmot', x: item.x, ...yProp });
              break;
            case 'crackedHourglass':
              props.push({ kind: 'crackedHourglass', x: item.x, ...yProp });
              break;
            case 'velvetPost':
              props.push({ kind: 'velvetPost', x: item.x, ...yProp });
              break;
          }
        }
        break;
      }
      case 'checkpoint': {
        const def: CustomCheckpointDef = { x: item.x };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.label) def.label = item.label;
        checkpoints.push(def);
        break;
      }
      case 'triggerPad': {
        const def: TriggerPadDef = { id: item.id, x: item.x };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.width !== undefined) def.width = item.width;
        if (item.targetId) def.targetId = item.targetId;
        if (item.targetIds && item.targetIds.length > 0) def.targetIds = [...item.targetIds];
        if (item.delayMs !== undefined && item.delayMs > 0) def.delayMs = item.delayMs;
        triggerPads.push(def);
        break;
      }
      case 'quipTrigger': {
        const def: QuipTriggerDef = { x: item.x, text: item.text };
        if (item.yOffset !== undefined && item.yOffset !== 0) def.y = Math.round(baseY(item.x) + item.yOffset);
        if (item.once !== undefined) def.once = item.once;
        quipTriggers.push(def);
        break;
      }
      case 'gravityZone': {
        const half = Math.round(item.width / 2);
        const height = item.height ?? CUSTOM_ITEM_BOUNDS.gravityZoneHeight.default;
        const yBottom = Math.round(baseY(item.x) + (item.yOffset ?? 0));
        gravityZones.push({
          x1: Math.round(item.x - half),
          x2: Math.round(item.x + half),
          yTop: yBottom - height,
          yBottom,
          gravityScale: item.gravityScale ?? CUSTOM_ITEM_BOUNDS.gravityZoneScale.default,
        });
        break;
      }
      case 'sign': {
        if (item.text.trim()) {
          const def: TrailSignDef = { x: item.x, text: item.text.trim() };
          if (item.subtitle?.trim()) def.subtitle = item.subtitle.trim();
          signs.push(def);
        }
        break;
      }
      case 'split': {
        splits.push({ x: item.x, label: item.label.trim() || 'Checkpoint' });
        break;
      }
    }
  }

  splits.sort((a, b) => a.x - b.x);
  checkpoints.sort((a, b) => a.x - b.x);
  const sprint = computeSprintTargets(norm, splits);

  const defaultAlpineX = Math.round(summitX * 0.35);
  const defaultRidgeX = Math.round(summitX * 0.7);
  const defaultBlend = Math.min(320, Math.max(120, Math.round(summitX * 0.06)));
  const biomes: BiomeRanges = norm.biomes
    ? {
        alpineX: norm.biomes.alpineX,
        ridgeX: norm.biomes.ridgeX,
        blend: norm.biomes.blend ?? defaultBlend,
      }
    : { alpineX: defaultAlpineX, ridgeX: defaultRidgeX, blend: defaultBlend };

  const hazardCount =
    ponds.length +
    chasms.length +
    lavaPits.length +
    quicksands.length +
    bears.length +
    goats.length +
    beehives.length +
    chompers.length +
    fallingTrees.length +
    geysers.length +
    blowholes.length +
    boulderZones.length +
    snowballZones.length +
    snowballPatches.length +
    avalanches.length +
    cornices.length +
    lavaVents.length +
    dustDevils.length +
    sunPendulums.length +
    solarPrisms.length +
    rubberStamps.length +
    soulTubes.length +
    hallMonitors.length +
    starlightDomes.length +
    sunFlares.length +
    storms.length;

  const baseCampSign: BaseCampSignDef = {
    title: norm.name.toUpperCase(),
    subtitle: norm.author ? `BY ${norm.author.toUpperCase()}` : 'CUSTOM COURSE',
  };

  const level: LevelDef = {
    id: norm.id,
    name: norm.name,
    subtitle: norm.author ? `Custom course by ${norm.author}` : 'Custom Heaven HR Field Architect course.',
    badge: 'Custom',
    visualTheme: norm.theme,
    baseCampSign,
    surface,
    start: { x: 0, y: startGroundY - GARY.radius - 4 },
    summitX,
    sun: { x: summitX + 160, y: summitGroundY - 220 },
    biomes,
    review: {
      speedSeconds: sprint.silverSeconds,
      miracleShrines: Math.min(4, Math.max(1, Math.floor(hazardCount / 3))),
      maxDeaths: 2,
    },
    ponds,
    bears,
    chasms,
    boulderZones,
    storms,
    defaultLoadout: resolveAllowedLoadout(norm.loadout, norm.rules?.allowedPowers),
    sprint,
    caseFile: {
      code: 'CASE #900 · FIELD ARCHITECT',
      brief:
        norm.story?.brief ??
        (norm.author
          ? `Field-drafted assignment submitted by ${norm.author}. Keep Gary intact all the way to the custom summit.`
          : 'Field-drafted Heaven HR assignment. Keep Gary intact all the way to the custom summit.'),
      epilogue:
        norm.story?.epilogue ??
        'Custom mountain filed and stamped. Gary rated the amateur landscaping "very climbable."',
      garyQuote: norm.story?.garyQuote ?? 'ooh a homemade mountain!!',
      hazards: summarizeHazardChips(norm.items),
      loadLines: [
        'Unrolling custom blueprints…',
        'Carving artisanal hazards…',
        'Briefing Gary on the trail…',
      ],
    },
  };

  if (norm.look) level.themeOverrides = norm.look;
  if (norm.look?.music) level.musicTrack = norm.look.music;
  if (norm.midground) level.midground = norm.midground;
  if (norm.rules) level.rules = norm.rules;
  if (snowballZones.length > 0) level.snowballZones = snowballZones;
  if (snowballPatches.length > 0) level.snowballPatches = snowballPatches;
  if (avalanches.length > 0) level.avalanches = avalanches;
  if (cornices.length > 0) level.cornices = cornices;
  if (geysers.length > 0) level.geysers = geysers;
  if (chompers.length > 0) level.chompers = chompers;
  if (lavaPits.length > 0) level.lavaPits = lavaPits;
  if (blowholes.length > 0) level.blowholes = blowholes;
  if (lavaVents.length > 0) level.lavaVents = lavaVents;
  if (crumbleBridges.length > 0) level.crumbleBridges = crumbleBridges;
  if (platforms.length > 0) level.platforms = platforms;
  if (movingPlatforms.length > 0) level.movingPlatforms = movingPlatforms;
  if (rotatingSlabs.length > 0) level.rotatingSlabs = rotatingSlabs;
  if (sunPendulums.length > 0) level.sunPendulums = sunPendulums;
  if (solarPrisms.length > 0) level.solarPrisms = solarPrisms;
  if (updrafts.length > 0) level.updrafts = updrafts;
  if (mushrooms.length > 0) level.mushrooms = mushrooms;
  if (dustDevils.length > 0) level.dustDevils = dustDevils;
  if (rubberStamps.length > 0) level.rubberStamps = rubberStamps;
  if (soulTubes.length > 0) level.soulTubes = soulTubes;
  if (hallMonitors.length > 0) level.hallMonitors = hallMonitors;
  if (starlightDomes.length > 0) level.starlightDomes = starlightDomes;
  if (sunFlares.length > 0) level.sunFlares = sunFlares;
  if (quicksands.length > 0) level.quicksands = quicksands;
  if (fallingTrees.length > 0) level.fallingTrees = fallingTrees;
  if (goats.length > 0) level.goats = goats;
  if (beehives.length > 0) level.beehives = beehives;
  if (iceZones.length > 0) level.iceZones = iceZones;
  if (powderZones.length > 0) level.powderZones = powderZones;
  if (screeZones.length > 0) level.screeZones = screeZones;
  if (windZones.length > 0) level.windZones = windZones;
  if (props.length > 0) level.props = props;
  if (marmots.length > 0) level.marmots = marmots;
  if (checkpoints.length > 0) level.checkpoints = checkpoints;
  if (triggerPads.length > 0) level.triggerPads = triggerPads;
  if (quipTriggers.length > 0) level.quipTriggers = quipTriggers;
  if (gravityZones.length > 0) level.gravityZones = gravityZones;
  if (signs.length > 0) level.signs = signs;

  return level;
}
