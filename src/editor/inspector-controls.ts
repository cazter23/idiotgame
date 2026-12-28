import {
  TRIGGERABLE_ITEM_KINDS,
  type CustomItem,
  type CustomLevelDoc,
  type ValidationIssue,
} from '../sim/custom-level';
import type {
  CustomBackdropKind,
  CustomCampKind,
  CustomColorKey,
  CustomFoliageStyle,
  CustomLookDef,
  CustomMusicTrack,
  CustomRulesDef,
  CustomSkyFx,
  CustomSummitCrownKind,
  CustomSummitSpectacleKind,
  CustomTerrainStyle,
  CustomWeatherKind,
  MidgroundDef,
} from '../sim/level';
import { ALL_POWERS, type SpotPowerKind } from '../sim/powers';
import type { FieldDef } from './catalog';
import type { AlignMode } from './operations';
import type { TerrainGenOptions, TerrainStampKind } from './types';

export interface InspectorCallbacks {
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode: (index: number) => void;
  onDeleteNodes?: (indices: number[]) => void;
  onFocusX: (x: number) => void;
  onGenerateTerrain: (opts: TerrainGenOptions) => void;
  onApplyTerrainStamp: (stamp: TerrainStampKind) => void;
  onRandomizeLook: () => void;
  getCameraX?: () => number;
  onDuplicateSelection?: () => void;
  onDeleteSelection?: () => void;
  onSetSelectionLocked?: (locked: boolean) => void;
  onToggleItemLock?: (id: string, locked: boolean) => void;
  onAlignSelection?: (mode: AlignMode) => void;
  onDistributeSelection?: (axis: 'x' | 'y') => void;
  onToggleLinkPick?: (padId: string) => void;
  getLinkingPadId?: () => string | null;
}

export type DocStory = {
  brief?: string;
  epilogue?: string;
  garyQuote?: string;
};

export type DocBiomes = {
  alpineX: number;
  ridgeX: number;
  blend?: number;
};

export type ExtendedCustomDoc = CustomLevelDoc & {
  look?: CustomLookDef;
  biomes?: DocBiomes;
  midground?: MidgroundDef;
  rules?: CustomRulesDef;
  story?: DocStory;
};

export type ConditionalFieldDef = FieldDef & {
  when?: (item: CustomItem) => boolean;
  targetKinds?: readonly string[];
};

export interface MountedUpdater {
  signature: string;
  update: (doc: CustomLevelDoc, issues: readonly ValidationIssue[]) => void;
}

export const DEFAULT_TRIGGER_TARGET_KINDS: readonly string[] = [...TRIGGERABLE_ITEM_KINDS];

export const GOLD_INK = '#f2b84b';

export const SPOT_POWERS: readonly SpotPowerKind[] = ALL_POWERS.filter(
  (p): p is SpotPowerKind => p !== 'gust',
);

export const WEATHER_OPTIONS: readonly { value: '' | CustomWeatherKind; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'Clear (None)' },
  { value: 'rain', label: 'Rain' },
  { value: 'fireflies', label: 'Fireflies / Spores' },
  { value: 'confetti', label: 'Confetti' },
  { value: 'ash', label: 'Drifting Ash' },
  { value: 'petals', label: 'Petals' },
  { value: 'autumn-leaves', label: 'Autumn Leaves' },
  { value: 'snow-motes', label: 'Snow Motes' },
  { value: 'embers', label: 'Embers' },
  { value: 'sand-motes', label: 'Sand Motes' },
];

export const BACKDROP_OPTIONS: readonly { value: '' | CustomBackdropKind; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'minimal', label: 'Minimal Peaks' },
  { value: 'city', label: 'City Skyline' },
  { value: 'monoliths', label: 'Floating Monoliths' },
  { value: 'none', label: 'Open Sky (None)' },
  { value: 'sunny', label: 'Sunny Foothills' },
  { value: 'autumn', label: 'Autumn Storm' },
  { value: 'glacier', label: 'Glacier Peaks' },
  { value: 'volcanic', label: 'Volcanic Jungle' },
  { value: 'desert', label: 'Desert Mirage' },
  { value: 'celestial', label: 'Celestial Spire' },
];

export const CAMP_OPTIONS: readonly { value: '' | CustomCampKind; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None (Sign Only)' },
  { value: 'meadow', label: 'Meadow Camp' },
  { value: 'ranger', label: 'Ranger Outpost' },
  { value: 'lodge', label: 'Alpine Lodge' },
  { value: 'cabana', label: 'Jungle Cabana' },
  { value: 'oasis', label: 'Desert Oasis' },
  { value: 'celestial', label: 'Starlit Camp' },
];

export const CROWN_OPTIONS: readonly { value: '' | CustomSummitCrownKind; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None (Flag Only)' },
  { value: 'snowy', label: 'Snowy Crown' },
  { value: 'volcanic', label: 'Volcanic Crown' },
  { value: 'desert', label: 'Desert Crown' },
  { value: 'celestial', label: 'Celestial Crown' },
];

export const TERRAIN_STYLE_OPTIONS: readonly { value: '' | CustomTerrainStyle; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'grid', label: 'Blueprint Grid' },
  { value: 'crystal', label: 'Crystal Geode' },
  { value: 'brick', label: 'Stone Masonry' },
  { value: 'paper', label: 'Sketchbook Paper' },
  { value: 'striped', label: 'Layered Clay' },
  { value: 'alpine', label: 'Alpine Rock' },
  { value: 'glacier', label: 'Glacier Ice' },
  { value: 'volcanic', label: 'Volcanic Basalt' },
  { value: 'desert', label: 'Desert Sandstone' },
  { value: 'celestial', label: 'Celestial Marble' },
];

export const SKY_FX_OPTIONS: readonly { value: '' | CustomSkyFx; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None' },
  { value: 'nebula', label: 'Cosmic Nebula' },
  { value: 'eclipse', label: 'Solar Eclipse' },
  { value: 'bloodMoon', label: 'Blood Moon' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'stars', label: 'Starfield' },
  { value: 'emberGlow', label: 'Ember Glow' },
  { value: 'stormFront', label: 'Storm Front' },
];

export const FOLIAGE_STYLE_OPTIONS: readonly { value: '' | CustomFoliageStyle; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None (Barren)' },
  { value: 'crystal', label: 'Crystal Spires' },
  { value: 'mushroom', label: 'Giant Mushrooms' },
  { value: 'pine', label: 'Pine Forest' },
  { value: 'broadleaf', label: 'Broadleaf' },
  { value: 'birch', label: 'Birch Grove' },
  { value: 'palm', label: 'Jungle Palms' },
];

export const MUSIC_OPTIONS: readonly { value: '' | CustomMusicTrack; label: string }[] = [
  { value: '', label: 'Default (Sunny)' },
  { value: 'climb', label: 'Sunny Climb' },
  { value: 'blunder', label: 'Timber Storm' },
  { value: 'wipeout', label: 'Glacier Peak' },
  { value: 'sizzle', label: 'Volcano Groove' },
  { value: 'mirage', label: 'Desert Mirage' },
  { value: 'audacity', label: 'Celestial Spire' },
  { value: 'menu', label: 'Heaven HR Lounge' },
  { value: 'none', label: 'None (Ambient Only)' },
];

export const COLOR_SWATCH_DEFS: readonly { key: CustomColorKey; label: string; fallback: string }[] = [
  { key: 'skyTop', label: 'Sky Top', fallback: '#398bd5' },
  { key: 'skyHorizon', label: 'Horizon', fallback: '#e6f5ff' },
  { key: 'sun', label: 'Sun', fallback: '#ffe46b' },
  { key: 'grass', label: 'Ground', fallback: '#58b45c' },
  { key: 'rock', label: 'Rock', fallback: '#78716c' },
  { key: 'foliage', label: 'Foliage', fallback: '#2f855a' },
];

export const SPECTACLE_OPTIONS: readonly { value: '' | CustomSummitSpectacleKind; label: string }[] = [
  { value: '', label: 'Theme Default' },
  { value: 'petals', label: 'Petals' },
  { value: 'lightning', label: 'Lightning' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'volcano', label: 'Volcano' },
  { value: 'solar', label: 'Solar Flare' },
];

export const WATERFALL_KIND_OPTIONS: readonly { value: '' | 'water' | 'lava'; label: string }[] = [
  { value: '', label: 'Theme Default' },
  { value: 'water', label: 'Water' },
  { value: 'lava', label: 'Lava' },
];

export const STAMP_BUTTONS: readonly { id: TerrainStampKind; label: string; title: string }[] = [
  { id: 'mesa', label: 'Mesa', title: 'Insert a flat raised mesa plateau at camera X' },
  { id: 'switchback', label: 'Switchback', title: 'Insert a zig-zag climb & dip at camera X' },
  { id: 'bowl', label: 'Bowl', title: 'Insert a wide valley basin at camera X' },
  { id: 'staircase', label: 'Staircase', title: 'Insert stepped ledges rising uphill at camera X' },
  { id: 'cliffDrop', label: 'Cliff Drop', title: 'Insert a dramatic steep drop at camera X' },
];

export function formatClearTime(ms: number): string {
  const totalTenths = Math.max(0, Math.round(ms / 100));
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60);
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function readItemProp(item: CustomItem, key: string): unknown {
  return (item as unknown as Record<string, unknown>)[key];
}

export function writeItemProp(item: CustomItem, key: string, value: unknown): void {
  (item as unknown as Record<string, unknown>)[key] = value;
}

export function describeCourseLength(summitX: number): string {
  if (summitX < 3200) return 'Short Sprint';
  if (summitX < 6200) return 'Standard Climb';
  if (summitX < 9600) return 'Long Expedition';
  return 'Epic Ascent';
}

export function shouldShowField(field: ConditionalFieldDef, item: CustomItem): boolean {
  if (typeof field.when === 'function') {
    return field.when(item);
  }
  if (item.kind === 'rotatingSlab' && field.key === 'dir') {
    const mode = readItemProp(item, 'mode');
    return mode === 'continuous';
  }
  return true;
}

export function makeDetails(
  id: string,
  title: string,
  defaultOpen: boolean,
  openState: Map<string, boolean>,
): { details: HTMLDetailsElement; body: HTMLDivElement; meta: HTMLSpanElement } {
  const details = document.createElement('details');
  details.className = 'ed-details';
  details.dataset.section = id;
  details.open = openState.get(id) ?? defaultOpen;
  details.addEventListener('toggle', () => {
    openState.set(id, details.open);
  });

  const summary = document.createElement('summary');
  summary.className = 'ed-summary';
  const left = document.createElement('span');
  left.className = 'ed-summary-left';
  left.textContent = title;
  const meta = document.createElement('span');
  meta.className = 'ed-summary-meta';
  summary.append(left, meta);

  const body = document.createElement('div');
  body.className = 'ed-details-body';

  details.append(summary, body);
  return { details, body, meta };
}

export function makeSelectField(
  labelText: string,
  options: readonly { value: string; label: string }[],
  onChange: (value: string) => void,
): { row: HTMLDivElement; select: HTMLSelectElement } {
  const row = document.createElement('div');
  row.className = 'ed-field';
  const label = document.createElement('label');
  label.className = 'ed-insp-label';
  label.textContent = labelText;
  const select = document.createElement('select');
  select.className = 'ed-select';
  for (const opt of options) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    select.appendChild(o);
  }
  select.addEventListener('change', () => onChange(select.value));
  row.append(label, select);
  return { row, select };
}

export function describeFieldHint(key: string): string {
  switch (key) {
    case 'width':
      return 'Horizontal span along the trail.';
    case 'depth':
      return 'How far the pit cuts down into the ground.';
    case 'yOffset':
      return 'Negative values raise it above the trail.';
    case 'height':
      return 'Vertical height above its anchor point.';
    case 'patrolHalfWidth':
      return 'How far it patrols each way from its start.';
    case 'periodMs':
    case 'minGapMs':
    case 'crackMs':
    case 'rebuildMs':
    case 'telegraphMs':
    case 'activeMs':
      return 'Timing is measured in seconds.';
    case 'phaseOffsetMs':
      return 'Delays the start of its timing cycle.';
    case 'spawnOffsetX':
    case 'triggerOffsetX':
    case 'targetOffsetX':
    case 'runoutOffsetX':
      return 'Offset in pixels from this object’s X position.';
    case 'spawnOffsetY':
      return 'Negative values spawn higher above the trail.';
    case 'maxAngle':
    case 'minAngle':
    case 'angleDeg':
      return 'Angle is measured in degrees.';
    case 'dir':
      return 'Choose which way it pushes or spins.';
    default:
      return '';
  }
}

export function makeSliderField(
  labelText: string,
  min: number,
  max: number,
  step: number,
  formatVal: (v: number) => string,
  onChange: (v: number, commit: boolean) => void,
): { row: HTMLDivElement; range: HTMLInputElement; valEl: HTMLSpanElement } {
  const row = document.createElement('div');
  row.className = 'ed-field';
  const head = document.createElement('div');
  head.className = 'ed-insp-row-head';
  const label = document.createElement('label');
  label.className = 'ed-insp-label';
  label.textContent = labelText;
  const valEl = document.createElement('span');
  valEl.className = 'ed-insp-sub';
  head.append(label, valEl);

  const range = document.createElement('input');
  range.type = 'range';
  range.className = 'ed-range';
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.addEventListener('input', () => {
    const v = Number(range.value);
    valEl.textContent = formatVal(v);
    onChange(v, false);
  });
  range.addEventListener('change', () => {
    const v = Number(range.value);
    valEl.textContent = formatVal(v);
    onChange(v, true);
  });
  row.append(head, range);
  return { row, range, valEl };
}
