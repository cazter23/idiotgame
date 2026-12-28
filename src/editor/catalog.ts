import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  CUSTOM_PROP_KINDS,
  type CustomItem,
  type CustomItemKind,
  type CustomPropKind,
} from '../sim/custom-level';
import { MARMOT_GAGS, type LevelVisualTheme, type MarmotGag } from '../sim/level';
import { clamp, snap } from './utils';

export type PaletteCategory =
  | 'pits'
  | 'wildlife'
  | 'falling'
  | 'structures'
  | 'elements'
  | 'markers'
  | 'scenery'
  | 'prefabs';

export interface PaletteCategoryInfo {
  id: PaletteCategory;
  label: string;
  color: string;
}

export const PALETTE_CATEGORIES: readonly PaletteCategoryInfo[] = [
  { id: 'pits', label: 'Pits', color: '#2b8cbe' },
  { id: 'wildlife', label: 'Wildlife', color: '#d97706' },
  { id: 'falling', label: 'Rolling', color: '#9a5b32' },
  { id: 'structures', label: 'Structures', color: '#64748b' },
  { id: 'elements', label: 'Elements', color: '#0d9488' },
  { id: 'markers', label: 'Markers', color: '#d99b1e' },
  { id: 'scenery', label: 'Scenery', color: '#5c946e' },
  { id: 'prefabs', label: 'Prefabs', color: '#8b5cf6' },
];

type FieldCondition = {
  when?: (item: CustomItem) => boolean;
};

export type FieldDef =
  | ({
      key: string;
      label: string;
      type: 'number';
      min: number;
      max: number;
      step?: number;
      defaultValue: number;
      unit?: string;
    } & FieldCondition)
  | ({ key: string; label: string; type: 'boolean'; defaultValue: boolean } & FieldCondition)
  | ({
      key: string;
      label: string;
      type: 'select';
      options: readonly { value: string | number; label: string }[];
      defaultValue: string | number;
    } & FieldCondition)
  | ({
      key: string;
      label: string;
      type: 'text';
      maxLength: number;
      placeholder?: string;
      defaultValue: string;
    } & FieldCondition)
  | ({
      key: string;
      label: string;
      type: 'targetItem';
      targetKinds?: readonly CustomItemKind[];
      defaultValue: string;
    } & FieldCondition);

export interface CatalogEntry {
  kind: CustomItemKind;
  category: PaletteCategory;
  label: string;
  shortLabel: string;
  blurb: string;
  color: string;
  badge: string;
  create: (id: string, x: number, yOffset?: number) => CustomItem;
  fields: readonly FieldDef[];
}

const B = CUSTOM_ITEM_BOUNDS;
const LURE_FIELD: FieldDef = {
  key: 'lureText',
  label: 'Gary Lure Line',
  type: 'text',
  maxLength: CUSTOM_LIMITS.maxLureTextLength,
  placeholder: 'optional lowercase lure',
  defaultValue: '',
};

const GROUND_Y_OFFSET_FIELD: FieldDef = {
  key: 'yOffset',
  label: 'Height Offset',
  type: 'number',
  min: B.groundItemYOffset.min,
  max: B.groundItemYOffset.max,
  step: 10,
  defaultValue: B.groundItemYOffset.default,
  unit: 'px',
};

function groundItemYOffset(yOffset?: number): number | undefined {
  if (yOffset === undefined || !Number.isFinite(yOffset)) return undefined;
  const clamped = Math.round(clamp(yOffset, B.groundItemYOffset.min, B.groundItemYOffset.max));
  return clamped === 0 ? undefined : clamped;
}

const FACING_OPTIONS = [
  { value: -1, label: 'Left (Downhill)' },
  { value: 1, label: 'Right (Uphill)' },
] as const;

const PLATFORM_STYLE_OPTIONS = [
  { value: 'sandstone', label: 'Sandstone' },
  { value: 'wood', label: 'Timber' },
  { value: 'ice', label: 'Glacier Ice' },
  { value: 'basalt', label: 'Volcanic Basalt' },
  { value: 'celestial', label: 'Celestial Marble' },
  { value: 'bamboo', label: 'Jungle Bamboo' },
] as const;

const MOVING_STYLE_OPTIONS = [
  { value: 'counterweight', label: 'Stone Elevator' },
  { value: 'gondola', label: 'Alpine Gondola' },
  { value: 'basalt', label: 'Basalt Ferry' },
  { value: 'cloudLift', label: 'Cloud Lift' },
] as const;

const PROP_LABEL_MAP: Record<CustomPropKind, string> = {
  picnic: 'Picnic Blanket',
  crate: 'Supply Crate',
  snappedTrunk: 'Snapped Trunk',
  cairn: 'Stone Cairn',
  incidentBoard: 'Incident Board',
  clawedPost: 'Clawed Post',
  singedGear: 'Singed Gear',
  flattenedCamp: 'Flattened Camp',
  bentSign: 'Bent Sign',
  oldShrine: 'Old Shrine',
  closedBarrier: 'Closed Barrier',
  brokenSled: 'Broken Sled',
  slalomGate: 'Slalom Gate',
  hikerSnowman: 'Hiker Snowman',
  tikiTotem: 'Tiki Totem',
  marmot: 'Marmot Cameo',
  campfireRing: 'Campfire Ring',
  trailLantern: 'Trail Lantern',
  waypost: 'Waypost Sign',
  iceStatue: 'Ice Gary Statue',
  skiPylon: 'Ski Lift Pylon',
  tikiTorch: 'Tiki Torch',
  glowShrooms: 'Glow Shrooms',
  saguaro: 'Saguaro Cactus',
  sundial: 'Ancient Sundial',
  neonGate: 'Neon Portal Arch',
  crystalCluster: 'Crystal Cluster',
  radarDish: 'Observatory Dish',
  streetLamp: 'City Streetlamp',
  trophyPlinth: 'Golden Trophy',
  goldenArch: 'Celestial Arch',
  sphinxMarmot: 'Marmot Sphinx',
  crackedHourglass: 'Cracked Hourglass',
  velvetPost: 'Velvet Stanchion',
};

const PROP_SHORT_LABEL_MAP: Record<CustomPropKind, string> = {
  picnic: 'Picnic',
  crate: 'Crate',
  snappedTrunk: 'Trunk',
  cairn: 'Cairn',
  incidentBoard: 'Board',
  clawedPost: 'Clawed',
  singedGear: 'Gear',
  flattenedCamp: 'Camp',
  bentSign: 'Bent Sign',
  oldShrine: 'Shrine',
  closedBarrier: 'Barrier',
  brokenSled: 'Sled',
  slalomGate: 'Slalom',
  hikerSnowman: 'Snowman',
  tikiTotem: 'Tiki',
  marmot: 'Marmot',
  campfireRing: 'Campfire',
  trailLantern: 'Lantern',
  waypost: 'Waypost',
  iceStatue: 'Ice Gary',
  skiPylon: 'Ski Pylon',
  tikiTorch: 'Torch',
  glowShrooms: 'Shrooms',
  saguaro: 'Cactus',
  sundial: 'Sundial',
  neonGate: 'Neon Gate',
  crystalCluster: 'Crystals',
  radarDish: 'Radar',
  streetLamp: 'Lamp',
  trophyPlinth: 'Trophy',
  goldenArch: 'Gold Arch',
  sphinxMarmot: 'Sphinx',
  crackedHourglass: 'Hourglass',
  velvetPost: 'Velvet Post',
};

export interface PropKindOption {
  propKind: CustomPropKind;
  label: string;
  shortLabel: string;
}

export const PROP_KIND_OPTIONS: readonly PropKindOption[] = CUSTOM_PROP_KINDS.map((propKind) => ({
  propKind,
  label: PROP_LABEL_MAP[propKind],
  shortLabel: PROP_SHORT_LABEL_MAP[propKind],
}));

const PROP_SELECT_OPTIONS = PROP_KIND_OPTIONS.map((option) => ({
  value: option.propKind,
  label: option.label,
}));

const MARMOT_GAG_LABELS: Record<MarmotGag, string> = {
  sketch: 'Field Notes',
  practiceHop: 'Practice Makes Perfect',
  miniShrine: 'The First Miracle',
  honeyHeist: 'Bee Decoy',
  sled: 'Unmanned Sled Trial',
  staticSummit: 'Lightning Survivor',
  snowboard: 'Ski Equipment Trial',
  marshmallow: 'Boot Roast',
  auroraCheer: 'Aurora Relic',
  sunbathe: 'Personal Parasol',
  lavaSmore: 'Heat Resistance Trial',
  palmFan: 'Personal Cooling',
  sunHat: 'The Wooden Hieroglyph',
  sandCastle: 'Model Pyramid',
  obeliskCheer: 'The Wooden Pharaoh',
  cloudClipboard: 'Credential Check',
  zeroGFloat: 'Weightlessness Trial',
  finalePanel: 'Supervisor’s Panel',
  safetyDemo: 'Mandatory Safety Training',
  burrowRelay: 'Undercover Researcher',
  fieldCamera: 'Wildlife Photography',
  impactLab: 'Peer-Reviewed Science',
  emergencyCrew: 'Extremely Late Rescue',
  stampOffice: 'Approved by Heaven HR',
};

const MARMOT_GAG_OPTIONS = MARMOT_GAGS.map((value) => ({
  value,
  label: MARMOT_GAG_LABELS[value],
}));

export const CATALOG: readonly CatalogEntry[] = [
  // ── PITS ────────────────────────────────────────────────────────────────────
  {
    kind: 'pond',
    category: 'pits',
    label: 'Fish Pond',
    shortLabel: 'Pond',
    blurb: 'Gary spots shiny fish and immediately dives in without knowing how to swim.',
    color: '#2b9cd8',
    badge: 'PD',
    create: (id, x) => ({
      id,
      kind: 'pond',
      x: Math.round(x),
      width: B.cutoutWidth.default,
      depth: B.cutoutDepth.default,
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.cutoutWidth.min, max: B.cutoutWidth.max, step: 10, defaultValue: B.cutoutWidth.default, unit: 'px' },
      { key: 'depth', label: 'Depth', type: 'number', min: B.cutoutDepth.min, max: B.cutoutDepth.max, step: 10, defaultValue: B.cutoutDepth.default, unit: 'px' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'chasm',
    category: 'pits',
    label: 'Spike Chasm',
    shortLabel: 'Chasm',
    blurb: 'A rickety bridge with a shiny coin at the bottom. Gary will leap right through.',
    color: '#5b6478',
    badge: 'CH',
    create: (id, x) => ({ id, kind: 'chasm', x: Math.round(x), width: 220, depth: 250 }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.cutoutWidth.min, max: B.cutoutWidth.max, step: 10, defaultValue: 220, unit: 'px' },
      { key: 'depth', label: 'Depth', type: 'number', min: 120, max: B.cutoutDepth.max, step: 10, defaultValue: 250, unit: 'px' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'lavaPit',
    category: 'pits',
    label: 'Molten Lava Pit',
    shortLabel: 'Lava',
    blurb: 'Glowing warm soup! Drop a Sky Boulder in to forge a temporary stepping stone.',
    color: '#e8512c',
    badge: 'LV',
    create: (id, x) => ({ id, kind: 'lavaPit', x: Math.round(x), width: 220, depth: 140 }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.cutoutWidth.min, max: B.cutoutWidth.max, step: 10, defaultValue: 220, unit: 'px' },
      { key: 'depth', label: 'Depth', type: 'number', min: 60, max: B.cutoutDepth.max, step: 10, defaultValue: 140, unit: 'px' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'quicksand',
    category: 'pits',
    label: 'Quicksand Pit',
    shortLabel: 'Sand',
    blurb: 'Sticky golden sand with a buried relic Gary refuses to stop yanking on.',
    color: '#d49d43',
    badge: 'QS',
    create: (id, x) => ({ id, kind: 'quicksand', x: Math.round(x), width: 210, depth: 110 }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.cutoutWidth.min, max: B.cutoutWidth.max, step: 10, defaultValue: 210, unit: 'px' },
      { key: 'depth', label: 'Depth', type: 'number', min: 60, max: B.cutoutDepth.max, step: 10, defaultValue: 110, unit: 'px' },
      LURE_FIELD,
    ],
  },

  // ── WILDLIFE ────────────────────────────────────────────────────────────────
  {
    kind: 'bear',
    category: 'wildlife',
    label: 'Grizzly Bear',
    shortLabel: 'Bear',
    blurb: 'Patrolling friend-shaped apex predator. Gary insists on a hug.',
    color: '#8c5328',
    badge: 'BR',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'bear',
        x: Math.round(x),
        patrolHalfWidth: B.patrolHalfWidth.bearDefault,
        facing: -1,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      {
        key: 'patrolHalfWidth',
        label: 'Patrol Radius',
        type: 'number',
        min: B.patrolHalfWidth.min,
        max: B.patrolHalfWidth.max,
        step: 10,
        defaultValue: B.patrolHalfWidth.bearDefault,
        unit: 'px',
      },
      { key: 'facing', label: 'Initial Facing', type: 'select', options: FACING_OPTIONS, defaultValue: -1 },
      GROUND_Y_OFFSET_FIELD,
      LURE_FIELD,
    ],
  },
  {
    kind: 'goat',
    category: 'wildlife',
    label: 'Mountain Goat',
    shortLabel: 'Goat',
    blurb: 'Paws the ground and headbutts Gary downhill. Gust it uphill for a boost!',
    color: '#b5946d',
    badge: 'GT',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'goat',
        x: Math.round(x),
        patrolHalfWidth: B.patrolHalfWidth.goatDefault,
        facing: -1,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      {
        key: 'patrolHalfWidth',
        label: 'Patrol Radius',
        type: 'number',
        min: B.patrolHalfWidth.min,
        max: B.patrolHalfWidth.max,
        step: 10,
        defaultValue: B.patrolHalfWidth.goatDefault,
        unit: 'px',
      },
      { key: 'facing', label: 'Initial Facing', type: 'select', options: FACING_OPTIONS, defaultValue: -1 },
      GROUND_Y_OFFSET_FIELD,
      LURE_FIELD,
    ],
  },
  {
    kind: 'beehive',
    category: 'wildlife',
    label: 'Hanging Beehive',
    shortLabel: 'Hive',
    blurb: 'Gary pokes it for honey and sprints uphill chased by angry bees.',
    color: '#e5a922',
    badge: 'BH',
    create: (id, x, yOffset) => ({
      id,
      kind: 'beehive',
      x: Math.round(x),
      height:
        yOffset !== undefined && yOffset < -40
          ? clamp(snap(-yOffset, 5), B.beehiveHeight.min, B.beehiveHeight.max)
          : B.beehiveHeight.default,
    }),
    fields: [
      {
        key: 'height',
        label: 'Hang Height',
        type: 'number',
        min: B.beehiveHeight.min,
        max: B.beehiveHeight.max,
        step: 5,
        defaultValue: B.beehiveHeight.default,
        unit: 'px',
      },
      LURE_FIELD,
    ],
  },
  {
    kind: 'chomper',
    category: 'wildlife',
    label: 'Chomper Plant',
    shortLabel: 'Chomp',
    blurb: 'Dangles a glowing jungle berry. Clog its jaws with a boulder or snap free with Gust.',
    color: '#349949',
    badge: 'CP',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'chomper',
        x: Math.round(x),
        facing: -1,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'facing', label: 'Facing', type: 'select', options: FACING_OPTIONS, defaultValue: -1 },
      GROUND_Y_OFFSET_FIELD,
      LURE_FIELD,
    ],
  },

  // ── ROLLING & FALLING ───────────────────────────────────────────────────────
  {
    kind: 'boulderZone',
    category: 'falling',
    label: 'Boulder Chute',
    shortLabel: 'Boulders',
    blurb: 'Triggers rolling mountain boulders whenever Gary enters the zone.',
    color: '#7c6f64',
    badge: 'BZ',
    create: (id, x) => ({
      id,
      kind: 'boulderZone',
      x: Math.round(x),
      triggerWidth: B.boulderTriggerWidth.default,
      spawnOffsetX: B.boulderSpawnOffsetX.default,
      spawnOffsetY: B.boulderSpawnOffsetY.default,
      minGapMs: B.boulderMinGapMs.default,
      maxSpawns: B.maxSpawns.default,
    }),
    fields: [
      { key: 'triggerWidth', label: 'Trigger Width', type: 'number', min: B.boulderTriggerWidth.min, max: B.boulderTriggerWidth.max, step: 20, defaultValue: B.boulderTriggerWidth.default, unit: 'px' },
      { key: 'spawnOffsetX', label: 'Spawn Offset X', type: 'number', min: B.boulderSpawnOffsetX.min, max: B.boulderSpawnOffsetX.max, step: 20, defaultValue: B.boulderSpawnOffsetX.default, unit: 'px' },
      { key: 'spawnOffsetY', label: 'Spawn Offset Y', type: 'number', min: B.boulderSpawnOffsetY.min, max: B.boulderSpawnOffsetY.max, step: 10, defaultValue: B.boulderSpawnOffsetY.default, unit: 'px' },
      { key: 'minGapMs', label: 'Min Gap', type: 'number', min: B.boulderMinGapMs.min, max: B.boulderMinGapMs.max, step: 200, defaultValue: B.boulderMinGapMs.default, unit: 'ms' },
      { key: 'maxSpawns', label: 'Max Boulders', type: 'number', min: B.maxSpawns.min, max: B.maxSpawns.max, step: 1, defaultValue: B.maxSpawns.default },
      LURE_FIELD,
    ],
  },
  {
    kind: 'snowballZone',
    category: 'falling',
    label: 'Snowball Slope',
    shortLabel: 'Snowball',
    blurb: 'Spawns growing snowballs that swell huge as they roll. Blow them back while small!',
    color: '#6bb8d9',
    badge: 'SZ',
    create: (id, x) => ({
      id,
      kind: 'snowballZone',
      x: Math.round(x),
      triggerWidth: B.boulderTriggerWidth.default,
      spawnOffsetX: B.boulderSpawnOffsetX.default,
      spawnOffsetY: B.boulderSpawnOffsetY.default,
      minGapMs: 3000,
      maxSpawns: B.maxSpawns.default,
    }),
    fields: [
      { key: 'triggerWidth', label: 'Trigger Width', type: 'number', min: B.boulderTriggerWidth.min, max: B.boulderTriggerWidth.max, step: 20, defaultValue: B.boulderTriggerWidth.default, unit: 'px' },
      { key: 'spawnOffsetX', label: 'Spawn Offset X', type: 'number', min: B.boulderSpawnOffsetX.min, max: B.boulderSpawnOffsetX.max, step: 20, defaultValue: B.boulderSpawnOffsetX.default, unit: 'px' },
      { key: 'spawnOffsetY', label: 'Spawn Offset Y', type: 'number', min: B.boulderSpawnOffsetY.min, max: B.boulderSpawnOffsetY.max, step: 10, defaultValue: B.boulderSpawnOffsetY.default, unit: 'px' },
      { key: 'minGapMs', label: 'Min Gap', type: 'number', min: B.boulderMinGapMs.min, max: B.boulderMinGapMs.max, step: 200, defaultValue: 3000, unit: 'ms' },
      { key: 'maxSpawns', label: 'Max Snowballs', type: 'number', min: B.maxSpawns.min, max: B.maxSpawns.max, step: 1, defaultValue: B.maxSpawns.default },
      LURE_FIELD,
    ],
  },
  {
    kind: 'fallingTree',
    category: 'falling',
    label: 'Weakened Tree',
    shortLabel: 'Tree',
    blurb: 'Groans and tips over on approach. Prop it with Earth for a timber ramp!',
    color: '#5a7f3b',
    badge: 'TR',
    create: (id, x) => ({
      id,
      kind: 'fallingTree',
      x: Math.round(x),
      height: B.fallingTreeHeight.default,
      leanDir: 1,
    }),
    fields: [
      { key: 'height', label: 'Trunk Length', type: 'number', min: B.fallingTreeHeight.min, max: B.fallingTreeHeight.max, step: 10, defaultValue: B.fallingTreeHeight.default, unit: 'px' },
      {
        key: 'leanDir',
        label: 'Lean Direction',
        type: 'select',
        options: [
          { value: 1, label: 'Right (Uphill)' },
          { value: -1, label: 'Left (Downhill)' },
        ],
        defaultValue: 1,
      },
      LURE_FIELD,
    ],
  },
  {
    kind: 'avalanche',
    category: 'falling',
    label: 'Avalanche Chute',
    shortLabel: 'Avalanche',
    blurb: 'Releases a wall of roaring snow slabs once Gary crosses the trigger line.',
    color: '#7aa7c7',
    badge: 'AV',
    create: (id, x) => ({
      id,
      kind: 'avalanche',
      x: Math.round(x),
      triggerOffsetX: B.avalancheTriggerOffsetX.default,
      runoutOffsetX: B.avalancheRunoutOffsetX.default,
      speed: B.avalancheSpeed.default,
      massCount: B.avalancheMassCount.default,
    }),
    fields: [
      { key: 'triggerOffsetX', label: 'Trigger Offset X', type: 'number', min: B.avalancheTriggerOffsetX.min, max: B.avalancheTriggerOffsetX.max, step: 20, defaultValue: B.avalancheTriggerOffsetX.default, unit: 'px' },
      { key: 'runoutOffsetX', label: 'Runout Offset X', type: 'number', min: B.avalancheRunoutOffsetX.min, max: B.avalancheRunoutOffsetX.max, step: 20, defaultValue: B.avalancheRunoutOffsetX.default, unit: 'px' },
      { key: 'speed', label: 'Slide Speed', type: 'number', min: B.avalancheSpeed.min, max: B.avalancheSpeed.max, step: 0.2, defaultValue: B.avalancheSpeed.default },
      { key: 'massCount', label: 'Snow Masses', type: 'number', min: B.avalancheMassCount.min, max: B.avalancheMassCount.max, step: 1, defaultValue: B.avalancheMassCount.default },
      LURE_FIELD,
    ],
  },
  {
    kind: 'snowballPatch',
    category: 'falling',
    label: 'Snowball Roller',
    shortLabel: 'Snowpack',
    blurb: 'Packs Gary into a growing downhill snowball across the marked runout slope.',
    color: '#8bc6ec',
    badge: 'SB',
    create: (id, x) => ({
      id,
      kind: 'snowballPatch',
      x: Math.round(x),
      runoutOffsetX: B.snowballPatchRunoutOffsetX.default,
      growthPerPx: B.snowballPatchGrowthPerPx.default,
    }),
    fields: [
      { key: 'runoutOffsetX', label: 'Runout Length', type: 'number', min: B.snowballPatchRunoutOffsetX.min, max: B.snowballPatchRunoutOffsetX.max, step: 20, defaultValue: B.snowballPatchRunoutOffsetX.default, unit: 'px' },
      { key: 'growthPerPx', label: 'Growth / px', type: 'number', min: B.snowballPatchGrowthPerPx.min, max: B.snowballPatchGrowthPerPx.max, step: 0.01, defaultValue: B.snowballPatchGrowthPerPx.default },
      LURE_FIELD,
    ],
  },

  // ── STRUCTURES ──────────────────────────────────────────────────────────────
  {
    kind: 'crumbleBridge',
    category: 'structures',
    label: 'Crumble Bridge',
    shortLabel: 'Bridge',
    blurb: 'Shakes and collapses shortly after Gary steps on it, then rebuilds.',
    color: '#8f6e54',
    badge: 'CB',
    create: (id, x, yOffset) => ({
      id,
      kind: 'crumbleBridge',
      x: Math.round(x),
      width: B.crumbleBridgeWidth.default,
      yOffset:
        yOffset !== undefined && yOffset < -25
          ? clamp(snap(yOffset), B.crumbleBridgeYOffset.min, B.crumbleBridgeYOffset.max)
          : B.crumbleBridgeYOffset.default,
      style: 'basalt',
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.crumbleBridgeWidth.min, max: B.crumbleBridgeWidth.max, step: 10, defaultValue: B.crumbleBridgeWidth.default, unit: 'px' },
      { key: 'yOffset', label: 'Height Offset', type: 'number', min: B.crumbleBridgeYOffset.min, max: B.crumbleBridgeYOffset.max, step: 10, defaultValue: B.crumbleBridgeYOffset.default, unit: 'px' },
      {
        key: 'style',
        label: 'Material',
        type: 'select',
        options: [
          { value: 'basalt', label: 'Basalt' },
          { value: 'alpine', label: 'Alpine Timber' },
        ],
        defaultValue: 'basalt',
      },
      LURE_FIELD,
    ],
  },
  {
    kind: 'platform',
    category: 'structures',
    label: 'Elevated Platform',
    shortLabel: 'Platform',
    blurb: 'High-road ledge for shortcuts and aerial skips (jump-through or solid).',
    color: '#6c7c92',
    badge: 'PL',
    create: (id, x, yOffset) => ({
      id,
      kind: 'platform',
      x: Math.round(x),
      width: B.platformWidth.default,
      yOffset:
        yOffset !== undefined
          ? clamp(snap(yOffset), B.platformYOffset.min, -30)
          : B.platformYOffset.default,
      solid: false,
      style: 'sandstone',
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.platformWidth.min, max: B.platformWidth.max, step: 10, defaultValue: B.platformWidth.default, unit: 'px' },
      { key: 'yOffset', label: 'Height Offset', type: 'number', min: B.platformYOffset.min, max: B.platformYOffset.max, step: 10, defaultValue: B.platformYOffset.default, unit: 'px' },
      { key: 'solid', label: 'Solid Block', type: 'boolean', defaultValue: false },
      { key: 'style', label: 'Style', type: 'select', options: PLATFORM_STYLE_OPTIONS, defaultValue: 'sandstone' },
    ],
  },
  {
    kind: 'movingPlatform',
    category: 'structures',
    label: 'Moving Platform',
    shortLabel: 'Mover',
    blurb: 'Glides between A and B continuously, on footstep, or via a Trigger Pad.',
    color: '#5c6bc0',
    badge: 'MP',
    create: (id, x, yOffset) => ({
      id,
      kind: 'movingPlatform',
      x: Math.round(x),
      yOffset:
        yOffset !== undefined
          ? clamp(snap(yOffset), B.movingPlatformYOffset.min, -30)
          : B.movingPlatformYOffset.default,
      dx: B.movingPlatformDx.default,
      dy: B.movingPlatformDy.default,
      width: B.movingPlatformWidth.default,
      periodMs: B.movingPlatformPeriodMs.default,
      trigger: 'cycle',
      style: 'counterweight',
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.movingPlatformWidth.min, max: B.movingPlatformWidth.max, step: 10, defaultValue: B.movingPlatformWidth.default, unit: 'px' },
      { key: 'yOffset', label: 'Height Offset', type: 'number', min: B.movingPlatformYOffset.min, max: B.movingPlatformYOffset.max, step: 10, defaultValue: B.movingPlatformYOffset.default, unit: 'px' },
      { key: 'dx', label: 'Travel X', type: 'number', min: B.movingPlatformDx.min, max: B.movingPlatformDx.max, step: 10, defaultValue: B.movingPlatformDx.default, unit: 'px' },
      { key: 'dy', label: 'Travel Y', type: 'number', min: B.movingPlatformDy.min, max: B.movingPlatformDy.max, step: 10, defaultValue: B.movingPlatformDy.default, unit: 'px' },
      { key: 'periodMs', label: 'Cycle Time', type: 'number', min: B.movingPlatformPeriodMs.min, max: B.movingPlatformPeriodMs.max, step: 200, defaultValue: B.movingPlatformPeriodMs.default, unit: 'ms' },
      {
        key: 'trigger',
        label: 'Trigger',
        type: 'select',
        options: [
          { value: 'cycle', label: 'Continuous Cycle' },
          { value: 'weight', label: 'On Footstep' },
        ],
        defaultValue: 'cycle',
      },
      { key: 'style', label: 'Style', type: 'select', options: MOVING_STYLE_OPTIONS, defaultValue: 'counterweight' },
    ],
  },
  {
    kind: 'rotatingSlab',
    category: 'structures',
    label: 'Rotating Slab',
    shortLabel: 'Slab',
    blurb: 'Massive stone beam on an axle — seesaw ramp or spinning launcher.',
    color: '#8e6c9e',
    badge: 'RS',
    create: (id, x, yOffset) => ({
      id,
      kind: 'rotatingSlab',
      x: Math.round(x),
      yOffset:
        yOffset !== undefined
          ? clamp(snap(yOffset), B.rotatingSlabYOffset.min, -40)
          : B.rotatingSlabYOffset.default,
      length: B.rotatingSlabLength.default,
      mode: 'seesaw',
      periodMs: B.rotatingSlabPeriodMs.default,
      dir: 1,
    }),
    fields: [
      { key: 'length', label: 'Slab Length', type: 'number', min: B.rotatingSlabLength.min, max: B.rotatingSlabLength.max, step: 10, defaultValue: B.rotatingSlabLength.default, unit: 'px' },
      { key: 'yOffset', label: 'Height Offset', type: 'number', min: B.rotatingSlabYOffset.min, max: B.rotatingSlabYOffset.max, step: 10, defaultValue: B.rotatingSlabYOffset.default, unit: 'px' },
      {
        key: 'mode',
        label: 'Motion',
        type: 'select',
        options: [
          { value: 'seesaw', label: 'Seesaw' },
          { value: 'continuous', label: 'Continuous Spin' },
        ],
        defaultValue: 'seesaw',
      },
      { key: 'periodMs', label: 'Cycle Time', type: 'number', min: B.rotatingSlabPeriodMs.min, max: B.rotatingSlabPeriodMs.max, step: 200, defaultValue: B.rotatingSlabPeriodMs.default, unit: 'ms' },
      {
        key: 'dir',
        label: 'Spin Direction',
        type: 'select',
        options: [
          { value: 1, label: 'Clockwise' },
          { value: -1, label: 'Counter-Clockwise' },
        ],
        defaultValue: 1,
        when: (item) => item.kind === 'rotatingSlab' && item.mode === 'continuous',
      },
    ],
  },
  {
    kind: 'mushroom',
    category: 'structures',
    label: 'Bouncy Mushroom',
    shortLabel: 'Shroom',
    blurb: 'Giant springy jungle cap that launches Gary skyward onto upper routes.',
    color: '#d94862',
    badge: 'MS',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'mushroom',
        x: Math.round(x),
        radius: B.mushroomRadius.default,
        bounceVy: B.mushroomBounceVy.default,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'radius', label: 'Cap Radius', type: 'number', min: B.mushroomRadius.min, max: B.mushroomRadius.max, step: 2, defaultValue: B.mushroomRadius.default, unit: 'px' },
      { key: 'bounceVy', label: 'Bounce Power', type: 'number', min: B.mushroomBounceVy.min, max: B.mushroomBounceVy.max, step: 0.5, defaultValue: B.mushroomBounceVy.default },
      GROUND_Y_OFFSET_FIELD,
    ],
  },
  {
    kind: 'cornice',
    category: 'structures',
    label: 'Snow Cornice',
    shortLabel: 'Cornice',
    blurb: 'Overhanging snow shelf that cracks and breaks shortly after Gary steps out onto it.',
    color: '#93c5fd',
    badge: 'CN',
    create: (id, x, yOffset) => ({
      id,
      kind: 'cornice',
      x: Math.round(x),
      width: B.corniceWidth.default,
      yOffset:
        yOffset !== undefined && yOffset < -20
          ? clamp(snap(yOffset), B.corniceYOffset.min, B.corniceYOffset.max)
          : B.corniceYOffset.default,
      anchorSide: 'left',
      crackMs: B.corniceCrackMs.default,
      rebuildMs: B.corniceRebuildMs.default,
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.corniceWidth.min, max: B.corniceWidth.max, step: 10, defaultValue: B.corniceWidth.default, unit: 'px' },
      { key: 'yOffset', label: 'Height Offset', type: 'number', min: B.corniceYOffset.min, max: B.corniceYOffset.max, step: 10, defaultValue: B.corniceYOffset.default, unit: 'px' },
      {
        key: 'anchorSide',
        label: 'Anchored Side',
        type: 'select',
        options: [
          { value: 'left', label: 'Left Wall' },
          { value: 'right', label: 'Right Wall' },
        ],
        defaultValue: 'left',
      },
      { key: 'crackMs', label: 'Crack Delay', type: 'number', min: B.corniceCrackMs.min, max: B.corniceCrackMs.max, step: 100, defaultValue: B.corniceCrackMs.default, unit: 'ms' },
      { key: 'rebuildMs', label: 'Rebuild Time', type: 'number', min: B.corniceRebuildMs.min, max: B.corniceRebuildMs.max, step: 200, defaultValue: B.corniceRebuildMs.default, unit: 'ms' },
    ],
  },
  {
    kind: 'soulTube',
    category: 'structures',
    label: 'Soul Pneumatic Tube',
    shortLabel: 'Tube',
    blurb: 'Vacuums Gary into Heaven HR sorting — shoots him back to Reject or ahead to Express!',
    color: '#7c6cf0',
    badge: 'TB',
    create: (id, x) => ({
      id,
      kind: 'soulTube',
      x: Math.round(x),
      rejectOffsetX: B.soulTubeRejectOffset.defaultX,
      rejectOffsetY: B.soulTubeRejectOffset.defaultY,
      expressOffsetX: B.soulTubeExpressOffset.defaultX,
      expressOffsetY: B.soulTubeExpressOffset.defaultY,
    }),
    fields: [
      { key: 'rejectOffsetX', label: 'Reject Exit X', type: 'number', min: B.soulTubeRejectOffset.minX, max: B.soulTubeRejectOffset.maxX, step: 20, defaultValue: B.soulTubeRejectOffset.defaultX, unit: 'px' },
      { key: 'rejectOffsetY', label: 'Reject Exit Y', type: 'number', min: B.soulTubeRejectOffset.minY, max: B.soulTubeRejectOffset.maxY, step: 10, defaultValue: B.soulTubeRejectOffset.defaultY, unit: 'px' },
      { key: 'expressOffsetX', label: 'Express Exit X', type: 'number', min: B.soulTubeExpressOffset.minX, max: B.soulTubeExpressOffset.maxX, step: 20, defaultValue: B.soulTubeExpressOffset.defaultX, unit: 'px' },
      { key: 'expressOffsetY', label: 'Express Exit Y', type: 'number', min: B.soulTubeExpressOffset.minY, max: B.soulTubeExpressOffset.maxY, step: 10, defaultValue: B.soulTubeExpressOffset.defaultY, unit: 'px' },
      LURE_FIELD,
    ],
  },

  // ── ELEMENTS ────────────────────────────────────────────────────────────────
  {
    kind: 'geyser',
    category: 'elements',
    label: 'Hot-Spring Geyser',
    shortLabel: 'Geyser',
    blurb: 'Rumbles then blasts a steam jet. Catch the outer plume for a safe aerial lift!',
    color: '#22a6b3',
    badge: 'GY',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'geyser',
        x: Math.round(x),
        gentle: false,
        angleDeg: B.geyserAngleDeg.default,
        periodMs: B.geyserPeriodMs.default,
        phaseOffsetMs: B.phaseOffsetMs.default,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'gentle', label: 'Gentle Practice Vent', type: 'boolean', defaultValue: false },
      { key: 'angleDeg', label: 'Plume Tilt', type: 'number', min: B.geyserAngleDeg.min, max: B.geyserAngleDeg.max, step: 5, defaultValue: B.geyserAngleDeg.default, unit: '°' },
      { key: 'periodMs', label: 'Cycle Time', type: 'number', min: B.geyserPeriodMs.min, max: B.geyserPeriodMs.max, step: 200, defaultValue: B.geyserPeriodMs.default, unit: 'ms' },
      { key: 'phaseOffsetMs', label: 'Phase Offset', type: 'number', min: B.phaseOffsetMs.min, max: B.phaseOffsetMs.max, step: 200, defaultValue: B.phaseOffsetMs.default, unit: 'ms' },
      GROUND_Y_OFFSET_FIELD,
      LURE_FIELD,
    ],
  },
  {
    kind: 'blowhole',
    category: 'elements',
    label: 'Volcanic Blowhole',
    shortLabel: 'Blowhole',
    blurb: 'Tall erupting magma thermal column — deadly core, huge lifting outer updraft.',
    color: '#ea6a2f',
    badge: 'BL',
    create: (id, x) => ({
      id,
      kind: 'blowhole',
      x: Math.round(x),
      height: B.blowholeHeight.default,
      periodMs: B.blowholePeriodMs.default,
      phaseOffsetMs: B.phaseOffsetMs.default,
    }),
    fields: [
      { key: 'height', label: 'Plume Height', type: 'number', min: B.blowholeHeight.min, max: B.blowholeHeight.max, step: 20, defaultValue: B.blowholeHeight.default, unit: 'px' },
      { key: 'periodMs', label: 'Cycle Time', type: 'number', min: B.blowholePeriodMs.min, max: B.blowholePeriodMs.max, step: 200, defaultValue: B.blowholePeriodMs.default, unit: 'ms' },
      { key: 'phaseOffsetMs', label: 'Phase Offset', type: 'number', min: B.phaseOffsetMs.min, max: B.phaseOffsetMs.max, step: 200, defaultValue: B.phaseOffsetMs.default, unit: 'ms' },
    ],
  },
  {
    kind: 'lavaVent',
    category: 'elements',
    label: 'Lava Mortar Vent',
    shortLabel: 'Lava Vent',
    blurb: 'Lobs arcing magma bombs toward the trail. Deflect with Gust or smash mid-air!',
    color: '#c9382a',
    badge: 'LVT',
    create: (id, x) => ({
      id,
      kind: 'lavaVent',
      x: Math.round(x),
      triggerWidth: B.lavaVentTriggerWidth.default,
      triggerOffsetX: Math.round(-80 - B.lavaVentTriggerWidth.default / 2),
      targetOffsetX: B.lavaVentTargetOffsetX.default,
      periodMs: B.lavaVentPeriodMs.default,
      maxSpawns: B.maxSpawns.default,
    }),
    fields: [
      { key: 'triggerWidth', label: 'Trigger Width', type: 'number', min: B.lavaVentTriggerWidth.min, max: B.lavaVentTriggerWidth.max, step: 20, defaultValue: B.lavaVentTriggerWidth.default, unit: 'px' },
      { key: 'triggerOffsetX', label: 'Trigger Offset X', type: 'number', min: B.lavaVentTriggerOffsetX.min, max: B.lavaVentTriggerOffsetX.max, step: 20, defaultValue: -400, unit: 'px' },
      { key: 'targetOffsetX', label: 'Aim Offset X', type: 'number', min: B.lavaVentTargetOffsetX.min, max: B.lavaVentTargetOffsetX.max, step: 20, defaultValue: B.lavaVentTargetOffsetX.default, unit: 'px' },
      { key: 'periodMs', label: 'Volley Period', type: 'number', min: B.lavaVentPeriodMs.min, max: B.lavaVentPeriodMs.max, step: 200, defaultValue: B.lavaVentPeriodMs.default, unit: 'ms' },
      { key: 'maxSpawns', label: 'Max Bombs', type: 'number', min: B.maxSpawns.min, max: B.maxSpawns.max, step: 1, defaultValue: B.maxSpawns.default },
      LURE_FIELD,
    ],
  },
  {
    kind: 'updraft',
    category: 'elements',
    label: 'Thermal Updraft',
    shortLabel: 'Updraft',
    blurb: 'Steady rising column of warm air that gently buoys Gary up toward ledges.',
    color: '#38b2ac',
    badge: 'UP',
    create: (id, x) => ({
      id,
      kind: 'updraft',
      x: Math.round(x),
      width: B.updraftWidth.default,
      height: B.updraftHeight.default,
      lift: B.updraftLift.default,
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.updraftWidth.min, max: B.updraftWidth.max, step: 10, defaultValue: B.updraftWidth.default, unit: 'px' },
      { key: 'height', label: 'Height', type: 'number', min: B.updraftHeight.min, max: B.updraftHeight.max, step: 20, defaultValue: B.updraftHeight.default, unit: 'px' },
      { key: 'lift', label: 'Lift Strength', type: 'number', min: B.updraftLift.min, max: B.updraftLift.max, step: 0.05, defaultValue: B.updraftLift.default },
    ],
  },
  {
    kind: 'storm',
    category: 'elements',
    label: 'Storm Cloud',
    shortLabel: 'Storm',
    blurb: 'Sparkly thunderhead! Gary stands under it reaching up — plant an Earth rod or Gust it away.',
    color: '#6366f1',
    badge: 'ST',
    create: (id, x) => ({ id, kind: 'storm', x: Math.round(x) }),
    fields: [LURE_FIELD],
  },
  {
    kind: 'iceZone',
    category: 'elements',
    label: 'Ice Patch',
    shortLabel: 'Ice',
    blurb: 'Slippery glacier sheen where Gary slides dramatically on low traction.',
    color: '#67c8eb',
    badge: 'IC',
    create: (id, x) => ({ id, kind: 'iceZone', x: Math.round(x), width: B.iceZoneWidth.default }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.iceZoneWidth.min, max: B.iceZoneWidth.max, step: 20, defaultValue: B.iceZoneWidth.default, unit: 'px' },
    ],
  },
  {
    kind: 'windZone',
    category: 'elements',
    label: 'Crosswind Zone',
    shortLabel: 'Wind',
    blurb: 'Periodic alpine gusts that shove Gary and boulders. Earth pillars act as windbreaks.',
    color: '#2dd4bf',
    badge: 'WN',
    create: (id, x) => ({ id, kind: 'windZone', x: Math.round(x), width: B.windZoneWidth.default, dir: -1 }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.windZoneWidth.min, max: B.windZoneWidth.max, step: 20, defaultValue: B.windZoneWidth.default, unit: 'px' },
      {
        key: 'dir',
        label: 'Gust Direction',
        type: 'select',
        options: [
          { value: -1, label: 'Headwind (Left)' },
          { value: 1, label: 'Tailwind (Right)' },
        ],
        defaultValue: -1,
      },
    ],
  },
  {
    kind: 'powderZone',
    category: 'elements',
    label: 'Deep Powder',
    shortLabel: 'Powder',
    blurb: 'Soft waist-deep snowdrift that slows Gary down and cushions hard landings.',
    color: '#cbd5e1',
    badge: 'PW',
    create: (id, x) => ({ id, kind: 'powderZone', x: Math.round(x), width: B.powderZoneWidth.default }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.powderZoneWidth.min, max: B.powderZoneWidth.max, step: 20, defaultValue: B.powderZoneWidth.default, unit: 'px' },
    ],
  },
  {
    kind: 'screeZone',
    category: 'elements',
    label: 'Loose Scree',
    shortLabel: 'Scree',
    blurb: 'Rattling slope of loose gravel where traction drops and pebbles kick downhill.',
    color: '#a89f91',
    badge: 'SC',
    create: (id, x) => ({ id, kind: 'screeZone', x: Math.round(x), width: B.screeZoneWidth.default }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.screeZoneWidth.min, max: B.screeZoneWidth.max, step: 20, defaultValue: B.screeZoneWidth.default, unit: 'px' },
    ],
  },
  {
    kind: 'dustDevil',
    category: 'elements',
    label: 'Dust Devil',
    shortLabel: 'Devil',
    blurb: 'Wandering desert whirlwind that sweeps Gary skyward along its patrol strip.',
    color: '#d99142',
    badge: 'DD',
    create: (id, x) => ({
      id,
      kind: 'dustDevil',
      x: Math.round(x),
      patrolHalfWidth: B.patrolHalfWidth.dustDevilDefault,
      speed: B.dustDevilSpeed.default,
      radius: B.dustDevilRadius.default,
    }),
    fields: [
      { key: 'patrolHalfWidth', label: 'Patrol Radius', type: 'number', min: B.patrolHalfWidth.min, max: B.patrolHalfWidth.max, step: 10, defaultValue: B.patrolHalfWidth.dustDevilDefault, unit: 'px' },
      { key: 'speed', label: 'Speed', type: 'number', min: B.dustDevilSpeed.min, max: B.dustDevilSpeed.max, step: 0.1, defaultValue: B.dustDevilSpeed.default },
      { key: 'radius', label: 'Funnel Radius', type: 'number', min: B.dustDevilRadius.min, max: B.dustDevilRadius.max, step: 2, defaultValue: B.dustDevilRadius.default, unit: 'px' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'sunPendulum',
    category: 'elements',
    label: 'Sun Pendulum',
    shortLabel: 'Pendulum',
    blurb: 'Swinging brass sun-disc hanging overhead — time it or block with Chrono!',
    color: '#eab308',
    badge: 'PN',
    create: (id, x, yOffset) => ({
      id,
      kind: 'sunPendulum',
      x: Math.round(x),
      yOffset:
        yOffset !== undefined && yOffset < -80
          ? clamp(snap(yOffset, 10), B.sunPendulumYOffset.min, B.sunPendulumYOffset.max)
          : B.sunPendulumYOffset.default,
      armLength: B.sunPendulumArmLength.default,
      bobRadius: B.sunPendulumBobRadius.default,
      maxAngle: B.sunPendulumMaxAngle.default,
      periodMs: B.sunPendulumPeriodMs.default,
      phaseOffsetMs: B.phaseOffsetMs.default,
    }),
    fields: [
      { key: 'yOffset', label: 'Pivot Height', type: 'number', min: B.sunPendulumYOffset.min, max: B.sunPendulumYOffset.max, step: 10, defaultValue: B.sunPendulumYOffset.default, unit: 'px' },
      { key: 'armLength', label: 'Arm Length', type: 'number', min: B.sunPendulumArmLength.min, max: B.sunPendulumArmLength.max, step: 10, defaultValue: B.sunPendulumArmLength.default, unit: 'px' },
      { key: 'bobRadius', label: 'Bob Radius', type: 'number', min: B.sunPendulumBobRadius.min, max: B.sunPendulumBobRadius.max, step: 2, defaultValue: B.sunPendulumBobRadius.default, unit: 'px' },
      { key: 'maxAngle', label: 'Swing Angle', type: 'number', min: B.sunPendulumMaxAngle.min, max: B.sunPendulumMaxAngle.max, step: 0.05, defaultValue: B.sunPendulumMaxAngle.default, unit: 'rad' },
      { key: 'periodMs', label: 'Period', type: 'number', min: B.sunPendulumPeriodMs.min, max: B.sunPendulumPeriodMs.max, step: 200, defaultValue: B.sunPendulumPeriodMs.default, unit: 'ms' },
      { key: 'phaseOffsetMs', label: 'Phase Offset', type: 'number', min: B.phaseOffsetMs.min, max: B.phaseOffsetMs.max, step: 200, defaultValue: B.phaseOffsetMs.default, unit: 'ms' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'solarPrism',
    category: 'elements',
    label: 'Solar Prism',
    shortLabel: 'Prism',
    blurb: 'Sweeping crystal sunbeam that sears the trail along its oscillating arc.',
    color: '#f59e0b',
    badge: 'PR',
    create: (id, x, yOffset) => ({
      id,
      kind: 'solarPrism',
      x: Math.round(x),
      yOffset:
        yOffset !== undefined && yOffset < -60
          ? clamp(snap(yOffset, 10), B.solarPrismYOffset.min, B.solarPrismYOffset.max)
          : B.solarPrismYOffset.default,
      minAngle: B.solarPrismAngle.minDefault,
      maxAngle: B.solarPrismAngle.maxDefault,
      range: B.solarPrismRange.default,
      periodMs: B.solarPrismPeriodMs.default,
      phaseOffsetMs: B.phaseOffsetMs.default,
    }),
    fields: [
      { key: 'yOffset', label: 'Mount Height', type: 'number', min: B.solarPrismYOffset.min, max: B.solarPrismYOffset.max, step: 10, defaultValue: B.solarPrismYOffset.default, unit: 'px' },
      { key: 'minAngle', label: 'Min Angle', type: 'number', min: B.solarPrismAngle.min, max: B.solarPrismAngle.max, step: 0.1, defaultValue: B.solarPrismAngle.minDefault, unit: 'rad' },
      { key: 'maxAngle', label: 'Max Angle', type: 'number', min: B.solarPrismAngle.min, max: B.solarPrismAngle.max, step: 0.1, defaultValue: B.solarPrismAngle.maxDefault, unit: 'rad' },
      { key: 'range', label: 'Beam Range', type: 'number', min: B.solarPrismRange.min, max: B.solarPrismRange.max, step: 20, defaultValue: B.solarPrismRange.default, unit: 'px' },
      { key: 'periodMs', label: 'Sweep Period', type: 'number', min: B.solarPrismPeriodMs.min, max: B.solarPrismPeriodMs.max, step: 200, defaultValue: B.solarPrismPeriodMs.default, unit: 'ms' },
      { key: 'phaseOffsetMs', label: 'Phase Offset', type: 'number', min: B.phaseOffsetMs.min, max: B.phaseOffsetMs.max, step: 200, defaultValue: B.phaseOffsetMs.default, unit: 'ms' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'starlightDome',
    category: 'elements',
    label: 'Starlight Dome',
    shortLabel: 'Dome',
    blurb: 'Low-gravity celestial bubble where Gary floats gently across gaps.',
    color: '#818cf8',
    badge: 'SD',
    create: (id, x, yOffset) => ({
      id,
      kind: 'starlightDome',
      x: Math.round(x),
      yOffset:
        yOffset !== undefined && yOffset < -40
          ? clamp(snap(yOffset, 10), B.starlightDomeYOffset.min, B.starlightDomeYOffset.max)
          : B.starlightDomeYOffset.default,
      radius: B.starlightDomeRadius.default,
      gravityScale: B.starlightDomeGravityScale.default,
      driftVx: B.starlightDomeDrift.vxDefault,
      driftVy: B.starlightDomeDrift.vyDefault,
    }),
    fields: [
      { key: 'yOffset', label: 'Center Height', type: 'number', min: B.starlightDomeYOffset.min, max: B.starlightDomeYOffset.max, step: 10, defaultValue: B.starlightDomeYOffset.default, unit: 'px' },
      { key: 'radius', label: 'Dome Radius', type: 'number', min: B.starlightDomeRadius.min, max: B.starlightDomeRadius.max, step: 10, defaultValue: B.starlightDomeRadius.default, unit: 'px' },
      { key: 'gravityScale', label: 'Gravity Scale', type: 'number', min: B.starlightDomeGravityScale.min, max: B.starlightDomeGravityScale.max, step: 0.05, defaultValue: B.starlightDomeGravityScale.default },
      { key: 'driftVx', label: 'Drift X', type: 'number', min: B.starlightDomeDrift.min, max: B.starlightDomeDrift.max, step: 0.02, defaultValue: B.starlightDomeDrift.vxDefault },
      { key: 'driftVy', label: 'Drift Y', type: 'number', min: B.starlightDomeDrift.min, max: B.starlightDomeDrift.max, step: 0.02, defaultValue: B.starlightDomeDrift.vyDefault },
      LURE_FIELD,
    ],
  },
  {
    kind: 'gravityZone',
    category: 'elements',
    label: 'Gravity Pocket',
    shortLabel: 'Gravity',
    blurb: 'Resizable trail box with its own gravity multiplier — floaty hops or heavy slam shafts!',
    color: '#7dd3fc',
    badge: 'GZ',
    create: (id, x, yOffset) => ({
      id,
      kind: 'gravityZone',
      x: Math.round(x),
      width: B.gravityZoneWidth.default,
      height: B.gravityZoneHeight.default,
      yOffset:
        yOffset !== undefined
          ? clamp(snap(yOffset, 10), B.gravityZoneYOffset.min, B.gravityZoneYOffset.max)
          : B.gravityZoneYOffset.default,
      gravityScale: B.gravityZoneScale.default,
    }),
    fields: [
      { key: 'width', label: 'Width', type: 'number', min: B.gravityZoneWidth.min, max: B.gravityZoneWidth.max, step: 20, defaultValue: B.gravityZoneWidth.default, unit: 'px' },
      { key: 'height', label: 'Height', type: 'number', min: B.gravityZoneHeight.min, max: B.gravityZoneHeight.max, step: 10, defaultValue: B.gravityZoneHeight.default, unit: 'px' },
      { key: 'yOffset', label: 'Height Offset', type: 'number', min: B.gravityZoneYOffset.min, max: B.gravityZoneYOffset.max, step: 10, defaultValue: B.gravityZoneYOffset.default, unit: 'px' },
      { key: 'gravityScale', label: 'Gravity (×)', type: 'number', min: B.gravityZoneScale.min, max: B.gravityZoneScale.max, step: 0.05, defaultValue: B.gravityZoneScale.default },
    ],
  },
  {
    kind: 'sunFlare',
    category: 'elements',
    label: 'Sun Flare Pillar',
    shortLabel: 'Flare',
    blurb: 'Telegraphed vertical column of pure solar heat. Shelter or push Gary clear!',
    color: '#fb923c',
    badge: 'SF',
    create: (id, x) => ({
      id,
      kind: 'sunFlare',
      x: Math.round(x),
      height: B.sunFlareHeight.default,
      halfWidth: B.sunFlareHalfWidth.default,
      periodMs: B.sunFlarePeriodMs.default,
      telegraphMs: B.sunFlareTelegraphMs.default,
      activeMs: B.sunFlareActiveMs.default,
      phaseOffsetMs: B.phaseOffsetMs.default,
    }),
    fields: [
      { key: 'height', label: 'Beam Height', type: 'number', min: B.sunFlareHeight.min, max: B.sunFlareHeight.max, step: 20, defaultValue: B.sunFlareHeight.default, unit: 'px' },
      { key: 'halfWidth', label: 'Half Width', type: 'number', min: B.sunFlareHalfWidth.min, max: B.sunFlareHalfWidth.max, step: 4, defaultValue: B.sunFlareHalfWidth.default, unit: 'px' },
      { key: 'periodMs', label: 'Cycle Time', type: 'number', min: B.sunFlarePeriodMs.min, max: B.sunFlarePeriodMs.max, step: 200, defaultValue: B.sunFlarePeriodMs.default, unit: 'ms' },
      { key: 'telegraphMs', label: 'Warning Beat', type: 'number', min: B.sunFlareTelegraphMs.min, max: B.sunFlareTelegraphMs.max, step: 100, defaultValue: B.sunFlareTelegraphMs.default, unit: 'ms' },
      { key: 'activeMs', label: 'Active Time', type: 'number', min: B.sunFlareActiveMs.min, max: B.sunFlareActiveMs.max, step: 100, defaultValue: B.sunFlareActiveMs.default, unit: 'ms' },
      { key: 'phaseOffsetMs', label: 'Phase Offset', type: 'number', min: B.phaseOffsetMs.min, max: B.phaseOffsetMs.max, step: 200, defaultValue: B.phaseOffsetMs.default, unit: 'ms' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'rubberStamp',
    category: 'elements',
    label: 'Rubber Stamp',
    shortLabel: 'Stamp',
    blurb: 'Giant Heaven HR stamper that hovers then slams straight down onto the trail.',
    color: '#be123c',
    badge: 'RS',
    create: (id, x) => ({
      id,
      kind: 'rubberStamp',
      x: Math.round(x),
      width: B.rubberStampWidth.default,
      hoverHeight: B.rubberStampHoverHeight.default,
      periodMs: B.rubberStampPeriodMs.default,
      telegraphMs: B.rubberStampTelegraphMs.default,
      phaseOffsetMs: B.phaseOffsetMs.default,
      label: 'DENIED',
    }),
    fields: [
      { key: 'label', label: 'Stamp Ink', type: 'text', maxLength: 14, placeholder: 'DENIED', defaultValue: 'DENIED' },
      { key: 'width', label: 'Width', type: 'number', min: B.rubberStampWidth.min, max: B.rubberStampWidth.max, step: 8, defaultValue: B.rubberStampWidth.default, unit: 'px' },
      { key: 'hoverHeight', label: 'Hover Height', type: 'number', min: B.rubberStampHoverHeight.min, max: B.rubberStampHoverHeight.max, step: 10, defaultValue: B.rubberStampHoverHeight.default, unit: 'px' },
      { key: 'periodMs', label: 'Cycle Time', type: 'number', min: B.rubberStampPeriodMs.min, max: B.rubberStampPeriodMs.max, step: 200, defaultValue: B.rubberStampPeriodMs.default, unit: 'ms' },
      { key: 'telegraphMs', label: 'Warning Beat', type: 'number', min: B.rubberStampTelegraphMs.min, max: B.rubberStampTelegraphMs.max, step: 100, defaultValue: B.rubberStampTelegraphMs.default, unit: 'ms' },
      { key: 'phaseOffsetMs', label: 'Phase Offset', type: 'number', min: B.phaseOffsetMs.min, max: B.phaseOffsetMs.max, step: 200, defaultValue: B.phaseOffsetMs.default, unit: 'ms' },
      LURE_FIELD,
    ],
  },
  {
    kind: 'hallMonitor',
    category: 'elements',
    label: 'Hall Monitor',
    shortLabel: 'Monitor',
    blurb: 'Hovering celestial clipboard drone patrolling the skyway for rule-breakers.',
    color: '#6366f1',
    badge: 'HM',
    create: (id, x, yOffset) => ({
      id,
      kind: 'hallMonitor',
      x: Math.round(x),
      patrolHalfWidth: B.patrolHalfWidth.monitorDefault,
      yOffset:
        yOffset !== undefined && yOffset < -20
          ? clamp(snap(yOffset, 10), B.hallMonitorYOffset.min, B.hallMonitorYOffset.max)
          : B.hallMonitorYOffset.default,
      speed: B.hallMonitorSpeed.default,
      facing: -1,
    }),
    fields: [
      { key: 'patrolHalfWidth', label: 'Patrol Radius', type: 'number', min: B.patrolHalfWidth.min, max: B.patrolHalfWidth.max, step: 10, defaultValue: B.patrolHalfWidth.monitorDefault, unit: 'px' },
      { key: 'yOffset', label: 'Hover Offset', type: 'number', min: B.hallMonitorYOffset.min, max: B.hallMonitorYOffset.max, step: 5, defaultValue: B.hallMonitorYOffset.default, unit: 'px' },
      { key: 'speed', label: 'Patrol Speed', type: 'number', min: B.hallMonitorSpeed.min, max: B.hallMonitorSpeed.max, step: 0.1, defaultValue: B.hallMonitorSpeed.default },
      { key: 'facing', label: 'Initial Facing', type: 'select', options: FACING_OPTIONS, defaultValue: -1 },
      LURE_FIELD,
    ],
  },

  // ── MARKERS ─────────────────────────────────────────────────────────────────
  {
    kind: 'sign',
    category: 'markers',
    label: 'Trail Sign',
    shortLabel: 'Sign',
    blurb: 'Wooden trail signpost behind the path for warnings, jokes, or HR memos.',
    color: '#b7793a',
    badge: 'SG',
    create: (id, x) => ({ id, kind: 'sign', x: Math.round(x), text: 'WATCH OUT!', subtitle: '' }),
    fields: [
      { key: 'text', label: 'Headline', type: 'text', maxLength: 26, placeholder: 'WATCH OUT!', defaultValue: 'WATCH OUT!' },
      { key: 'subtitle', label: 'Subtitle', type: 'text', maxLength: 28, placeholder: 'optional subtext', defaultValue: '' },
    ],
  },
  {
    kind: 'split',
    category: 'markers',
    label: 'Sprint Split Gate',
    shortLabel: 'Split',
    blurb: 'Marks a timed Sunset Sprint checkpoint along your custom mountain.',
    color: '#eab308',
    badge: 'SP',
    create: (id, x) => ({ id, kind: 'split', x: Math.round(x), label: 'Ridge Gate' }),
    fields: [
      { key: 'label', label: 'Gate Name', type: 'text', maxLength: 24, placeholder: 'Ridge Gate', defaultValue: 'Ridge Gate' },
    ],
  },
  {
    kind: 'checkpoint',
    category: 'markers',
    label: 'Respawn Flag',
    shortLabel: 'Flag',
    blurb: 'Custom respawn checkpoint where Gary revives after a disaster.',
    color: '#10b981',
    badge: 'CK',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'checkpoint',
        x: Math.round(x),
        label: 'Camp',
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'label', label: 'Flag Label', type: 'text', maxLength: 20, placeholder: 'Camp', defaultValue: 'Camp' },
      GROUND_Y_OFFSET_FIELD,
    ],
  },
  {
    kind: 'quipTrigger',
    category: 'markers',
    label: 'Gary Quip',
    shortLabel: 'Quip',
    blurb: 'Invisible story beat that makes Gary say a custom line when he walks past.',
    color: '#f59e0b',
    badge: 'QP',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'quipTrigger',
        x: Math.round(x),
        text: 'ooh neat!!',
        once: true,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'text', label: 'Quip Line', type: 'text', maxLength: CUSTOM_LIMITS.maxQuoteLength, placeholder: 'ooh neat!!', defaultValue: 'ooh neat!!' },
      { key: 'once', label: 'Say Once', type: 'boolean', defaultValue: true },
      GROUND_Y_OFFSET_FIELD,
    ],
  },
  {
    kind: 'triggerPad',
    category: 'markers',
    label: 'Trigger Pedal',
    shortLabel: 'Trigger',
    blurb: 'Pressure pad that activates linked targets — wire several or add a delay!',
    color: '#ec4899',
    badge: 'TP',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'triggerPad',
        x: Math.round(x),
        width: B.triggerPadWidth.default,
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'width', label: 'Pad Width', type: 'number', min: B.triggerPadWidth.min, max: B.triggerPadWidth.max, step: 4, defaultValue: B.triggerPadWidth.default, unit: 'px' },
      { key: 'delayMs', label: 'Delay', type: 'number', min: B.triggerPadDelayMs.min, max: B.triggerPadDelayMs.max, step: 100, defaultValue: B.triggerPadDelayMs.default, unit: 'ms' },
      GROUND_Y_OFFSET_FIELD,
    ],
  },

  // ── SCENERY ─────────────────────────────────────────────────────────────────
  {
    kind: 'prop',
    category: 'scenery',
    label: 'Scenery Prop',
    shortLabel: 'Prop',
    blurb: 'Environmental storytelling prop placed behind the trail (zero gameplay collision).',
    color: '#5c946e',
    badge: 'PR',
    create: (id, x, yOffset) => {
      const yo = groundItemYOffset(yOffset);
      return {
        id,
        kind: 'prop',
        x: Math.round(x),
        propKind: 'cairn',
        ...(yo !== undefined ? { yOffset: yo } : {}),
      };
    },
    fields: [
      { key: 'propKind', label: 'Prop Type', type: 'select', options: PROP_SELECT_OPTIONS, defaultValue: 'cairn' },
      GROUND_Y_OFFSET_FIELD,
      {
        key: 'facing',
        label: 'Facing',
        type: 'select',
        options: FACING_OPTIONS,
        defaultValue: -1,
        when: (item) =>
          item.kind === 'prop' &&
          (item.propKind === 'bentSign' ||
            item.propKind === 'marmot' ||
            item.propKind === 'slalomGate' ||
            item.propKind === 'hikerSnowman'),
      },
      {
        key: 'beanie',
        label: 'Tiny Beanie',
        type: 'boolean',
        defaultValue: false,
        when: (item) => item.kind === 'prop' && (item.propKind === 'hikerSnowman' || item.propKind === 'marmot'),
      },
      {
        key: 'gag',
        label: 'Marmot Gag',
        type: 'select',
        options: MARMOT_GAG_OPTIONS,
        defaultValue: MARMOT_GAGS[0],
        when: (item) => item.kind === 'prop' && item.propKind === 'marmot',
      },
    ],
  },
];

const CATALOG_BY_KIND = new Map<CustomItemKind, CatalogEntry>(CATALOG.map((entry) => [entry.kind, entry]));

export function getCatalogEntry(kind: CustomItemKind): CatalogEntry {
  const entry = CATALOG_BY_KIND.get(kind);
  if (!entry) throw new Error(`Unknown custom item kind: "${kind}"`);
  return entry;
}

const PROP_OPTIONS_BY_KIND = new Map<CustomPropKind, PropKindOption>(
  PROP_KIND_OPTIONS.map((option) => [option.propKind, option]),
);

export function getPropKindOption(propKind: CustomPropKind): PropKindOption | undefined {
  return PROP_OPTIONS_BY_KIND.get(propKind);
}

/** Create a catalog item, applying the chosen prop variant when placing a scenery prop. */
export function createCatalogItem(
  kind: CustomItemKind,
  id: string,
  x: number,
  yOffset?: number,
  propKind?: CustomPropKind,
): CustomItem {
  const item = getCatalogEntry(kind).create(id, x, yOffset);
  if (item.kind === 'prop' && propKind) {
    item.propKind = propKind;
    if (propKind === 'marmot') item.gag = MARMOT_GAGS[0];
  }
  return item;
}

export const THEME_OPTIONS: readonly { value: LevelVisualTheme; label: string; swatch: string }[] = [
  { value: 'sunny', label: 'Sunny Foothills', swatch: '#68b96a' },
  { value: 'autumn-storm', label: 'Autumn Storm', swatch: '#d97736' },
  { value: 'glacier-aurora', label: 'Glacier Aurora', swatch: '#59b7d6' },
  { value: 'volcanic-jungle', label: 'Volcanic Jungle', swatch: '#e0533c' },
  { value: 'desert-mirage', label: 'Desert Mirage', swatch: '#e6b85c' },
  { value: 'celestial', label: 'Heaven HR', swatch: '#8b7ae8' },
];
