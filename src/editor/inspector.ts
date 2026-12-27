import {
  CUSTOM_LIMITS,
  TRIGGERABLE_ITEM_KINDS,
  type CustomItem,
  type CustomLevelDoc,
  type ValidationIssue,
} from '../sim/custom-level';
import type {
  CustomBackdropKind,
  CustomCampKind,
  CustomColorKey,
  CustomColorPalette,
  CustomFoliageStyle,
  CustomLookDef,
  CustomMusicTrack,
  CustomRulesDef,
  CustomSkyFx,
  CustomSummitCrownKind,
  CustomSummitSpectacleKind,
  CustomTerrainStyle,
  CustomWeatherKind,
  LevelVisualTheme,
  MidgroundDef,
} from '../sim/level';
import { ALL_POWERS, normalizeLoadout, type PowerKind, type SpotPowerKind } from '../sim/powers';
import { POWER_META_BY_KIND } from '../ui/power-meta';
import { getCatalogEntry, THEME_OPTIONS, type FieldDef } from './catalog';
import type { EditorSelection } from './gizmos';
import { MOOD_PRESETS } from './mood-presets';
import type { TerrainGenOptions, TerrainStampKind } from './ui';

export interface InspectorCallbacks {
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode: (index: number) => void;
  onFocusX: (x: number) => void;
  onGenerateTerrain: (opts: TerrainGenOptions) => void;
  onApplyTerrainStamp: (stamp: TerrainStampKind) => void;
  onRandomizeLook: () => void;
  getCameraX: () => number;
}

type DocStory = {
  brief?: string;
  epilogue?: string;
  garyQuote?: string;
};

type DocBiomes = {
  alpineX: number;
  ridgeX: number;
  blend?: number;
};

type ExtendedCustomDoc = CustomLevelDoc & {
  look?: CustomLookDef;
  biomes?: DocBiomes;
  midground?: MidgroundDef;
  rules?: CustomRulesDef;
  story?: DocStory;
};

type ConditionalFieldDef = FieldDef & {
  when?: (item: CustomItem) => boolean;
  targetKinds?: readonly string[];
};

const DEFAULT_TRIGGER_TARGET_KINDS: readonly string[] = [...TRIGGERABLE_ITEM_KINDS];

const SPOT_POWERS: readonly SpotPowerKind[] = ALL_POWERS.filter(
  (p): p is SpotPowerKind => p !== 'gust',
);

const WEATHER_OPTIONS: readonly { value: '' | CustomWeatherKind; label: string }[] = [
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

const BACKDROP_OPTIONS: readonly { value: '' | CustomBackdropKind; label: string }[] = [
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

const CAMP_OPTIONS: readonly { value: '' | CustomCampKind; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None (Sign Only)' },
  { value: 'meadow', label: 'Meadow Camp' },
  { value: 'ranger', label: 'Ranger Outpost' },
  { value: 'lodge', label: 'Alpine Lodge' },
  { value: 'cabana', label: 'Jungle Cabana' },
  { value: 'oasis', label: 'Desert Oasis' },
  { value: 'celestial', label: 'Starlit Camp' },
];

const CROWN_OPTIONS: readonly { value: '' | CustomSummitCrownKind; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None (Flag Only)' },
  { value: 'snowy', label: 'Snowy Crown' },
  { value: 'volcanic', label: 'Volcanic Crown' },
  { value: 'desert', label: 'Desert Crown' },
  { value: 'celestial', label: 'Celestial Crown' },
];

const TERRAIN_STYLE_OPTIONS: readonly { value: '' | CustomTerrainStyle; label: string }[] = [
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

const SKY_FX_OPTIONS: readonly { value: '' | CustomSkyFx; label: string }[] = [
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

const FOLIAGE_STYLE_OPTIONS: readonly { value: '' | CustomFoliageStyle; label: string }[] = [
  { value: '', label: 'Auto' },
  { value: 'none', label: 'None (Barren)' },
  { value: 'crystal', label: 'Crystal Spires' },
  { value: 'mushroom', label: 'Giant Mushrooms' },
  { value: 'pine', label: 'Pine Forest' },
  { value: 'broadleaf', label: 'Broadleaf' },
  { value: 'birch', label: 'Birch Grove' },
  { value: 'palm', label: 'Jungle Palms' },
];

const MUSIC_OPTIONS: readonly { value: '' | CustomMusicTrack; label: string }[] = [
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

const COLOR_SWATCH_DEFS: readonly { key: CustomColorKey; label: string; fallback: string }[] = [
  { key: 'skyTop', label: 'Sky Top', fallback: '#398bd5' },
  { key: 'skyHorizon', label: 'Horizon', fallback: '#e6f5ff' },
  { key: 'sun', label: 'Sun', fallback: '#ffe46b' },
  { key: 'grass', label: 'Ground', fallback: '#58b45c' },
  { key: 'rock', label: 'Rock', fallback: '#78716c' },
  { key: 'foliage', label: 'Foliage', fallback: '#2f855a' },
];

const SPECTACLE_OPTIONS: readonly { value: '' | CustomSummitSpectacleKind; label: string }[] = [
  { value: '', label: 'Theme Default' },
  { value: 'petals', label: 'Petals' },
  { value: 'lightning', label: 'Lightning' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'volcano', label: 'Volcano' },
  { value: 'solar', label: 'Solar Flare' },
];

const WATERFALL_KIND_OPTIONS: readonly { value: '' | 'water' | 'lava'; label: string }[] = [
  { value: '', label: 'Theme Default' },
  { value: 'water', label: 'Water' },
  { value: 'lava', label: 'Lava' },
];

const STAMP_BUTTONS: readonly { id: TerrainStampKind; label: string; title: string }[] = [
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

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function readItemProp(item: CustomItem, key: string): unknown {
  return (item as unknown as Record<string, unknown>)[key];
}

function writeItemProp(item: CustomItem, key: string, value: unknown): void {
  (item as unknown as Record<string, unknown>)[key] = value;
}

function describeCourseLength(summitX: number): string {
  if (summitX < 3200) return 'Short Sprint';
  if (summitX < 6200) return 'Standard Climb';
  if (summitX < 9600) return 'Long Expedition';
  return 'Epic Ascent';
}

function shouldShowField(field: ConditionalFieldDef, item: CustomItem): boolean {
  if (typeof field.when === 'function') {
    return field.when(item);
  }
  // Built-in guard so Spin Direction stays hidden on rotatingSlab in seesaw mode
  // even before/if catalog omits `when`.
  if (item.kind === 'rotatingSlab' && field.key === 'dir') {
    const mode = readItemProp(item, 'mode');
    return mode === 'continuous';
  }
  return true;
}

function makeDetails(
  id: string,
  title: string,
  defaultOpen: boolean,
  openState: Map<string, boolean>,
): { details: HTMLDetailsElement; body: HTMLDivElement; meta: HTMLSpanElement } {
  const details = document.createElement('details');
  details.className = 'ed-details';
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

function makeSelectField(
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

function makeSliderField(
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

interface MountedUpdater {
  signature: string;
  update: (doc: CustomLevelDoc, issues: readonly ValidationIssue[]) => void;
}

export class EditorInspector {
  private mounted: MountedUpdater | null = null;
  private readonly sectionOpen = new Map<string, boolean>([
    ['identity', true],
    ['look', true],
    ['biomes', false],
    ['terrain', false],
    ['loadout', true],
    ['inspection', true],
  ]);
  private openSpotSlot: 0 | 1 | null = null;
  private readonly genState: TerrainGenOptions = {
    length: 4800,
    steepness: 0.25,
    roughness: 0.4,
    peaks: 2,
    seed: 1337,
  };
  private readonly handleKeyDown: (e: KeyboardEvent) => void;
  private readonly handleKeyUp: (e: KeyboardEvent) => void;

  constructor(
    private readonly host: HTMLElement,
    private readonly cb: InspectorCallbacks,
  ) {
    this.handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) {
        if (e.key === 'Escape' && e.target instanceof HTMLElement) {
          e.target.blur();
        }
        e.stopPropagation();
      }
    };
    this.handleKeyUp = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) {
        e.stopPropagation();
      }
    };
    this.host.addEventListener('keydown', this.handleKeyDown);
    this.host.addEventListener('keyup', this.handleKeyUp);
  }

  render(
    doc: CustomLevelDoc,
    selection: EditorSelection,
    issues: readonly ValidationIssue[],
  ): void {
    const resolved = this.resolveSelection(doc, selection);
    const sig = this.signatureFor(resolved, doc);
    if (this.mounted && this.mounted.signature === sig) {
      this.mounted.update(doc, issues);
      return;
    }

    this.host.textContent = '';
    if (resolved.kind === 'item') {
      const item = doc.items.find((it) => it.id === resolved.id);
      if (item) {
        this.mounted = this.mountItem(sig, doc, item, issues);
        return;
      }
    } else if (resolved.kind === 'node') {
      this.mounted = this.mountNode(sig, doc, resolved.index);
      return;
    } else if (resolved.kind === 'summit') {
      this.mounted = this.mountSummit(sig, doc);
      return;
    }

    this.mounted = this.mountCourseSettings(sig, doc, issues);
  }

  destroy(): void {
    this.host.removeEventListener('keydown', this.handleKeyDown);
    this.host.removeEventListener('keyup', this.handleKeyUp);
    this.host.textContent = '';
    this.mounted = null;
  }

  private resolveSelection(doc: CustomLevelDoc, sel: EditorSelection): EditorSelection {
    if (sel.kind === 'item') {
      return doc.items.some((it) => it.id === sel.id) ? sel : { kind: 'none' };
    }
    if (sel.kind === 'node') {
      return sel.index >= 0 && sel.index < doc.surface.length ? sel : { kind: 'none' };
    }
    return sel;
  }

  private signatureFor(sel: EditorSelection, doc: CustomLevelDoc): string {
    if (sel.kind === 'item') {
      const item = doc.items.find((it) => it.id === sel.id);
      return item ? `item:${item.id}:${item.kind}` : 'none';
    }
    if (sel.kind === 'node') {
      return `node:${sel.index}`;
    }
    return sel.kind;
  }

  private mountItem(
    signature: string,
    doc: CustomLevelDoc,
    item: CustomItem,
    issues: readonly ValidationIssue[],
  ): MountedUpdater {
    const entry = getCatalogEntry(item.kind);
    const itemId = item.id;

    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    // Header
    const header = document.createElement('div');
    header.className = 'ed-insp-header';

    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = entry.color;
    badge.textContent = entry.badge;

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';

    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = entry.label;

    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';
    blurb.textContent = entry.blurb;

    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    // Position X row
    const posSection = document.createElement('div');
    posSection.className = 'ed-insp-section';

    const posLabelRow = document.createElement('div');
    posLabelRow.className = 'ed-insp-row-head';

    const posLabel = document.createElement('label');
    posLabel.className = 'ed-insp-label';
    posLabel.textContent = 'Position X (px)';

    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'ed-mini-btn';
    focusBtn.textContent = 'Focus';
    focusBtn.title = 'Focus camera on this item (F)';
    focusBtn.addEventListener('click', () => {
      const curX = Number(xInput.value);
      if (Number.isFinite(curX)) this.cb.onFocusX(curX);
    });

    posLabelRow.append(posLabel, focusBtn);

    const xInput = document.createElement('input');
    xInput.type = 'number';
    xInput.className = 'ed-input';
    xInput.step = '10';
    xInput.min = '0';
    xInput.max = String(doc.summitX);
    xInput.value = String(Math.round(item.x));
    xInput.addEventListener('change', () => {
      const raw = Number(xInput.value);
      if (!Number.isFinite(raw)) return;
      this.cb.onMutate((d) => {
        const target = d.items.find((it) => it.id === itemId);
        if (!target) return;
        target.x = Math.round(clamp(raw, 0, d.summitX));
      }, true);
    });

    posSection.append(posLabelRow, xInput);
    wrap.appendChild(posSection);

    // Dynamic catalog fields
    const fieldUpdaters: Array<(cur: CustomItem, nextDoc: CustomLevelDoc) => void> = [];
    const fields = entry.fields as readonly ConditionalFieldDef[];
    const hasTargetField = fields.some((f) => (f as { type: string }).type === 'targetItem');
    if (fields.length > 0 || (item.kind as string) === 'triggerPad') {
      const fieldsSection = document.createElement('div');
      fieldsSection.className = 'ed-insp-section';

      const secTitle = document.createElement('div');
      secTitle.className = 'ed-insp-sec-title';
      secTitle.textContent = 'Properties';
      fieldsSection.appendChild(secTitle);

      for (const field of fields) {
        const { el, sync } = this.buildFieldControl(itemId, field, item, doc);
        fieldsSection.appendChild(el);
        fieldUpdaters.push((cur, nextDoc) => {
          el.hidden = !shouldShowField(field, cur);
          sync(cur, nextDoc);
        });
      }

      // Fallback triggerPad target selector in case catalog entry omits explicit targetItem field
      if ((item.kind as string) === 'triggerPad' && !hasTargetField) {
        const targetField: ConditionalFieldDef = {
          key: 'targetId',
          label: 'Linked Target',
          type: 'targetItem',
          defaultValue: '',
          targetKinds: DEFAULT_TRIGGER_TARGET_KINDS,
        } as unknown as ConditionalFieldDef;
        const { el, sync } = this.buildFieldControl(itemId, targetField, item, doc);
        fieldsSection.appendChild(el);
        fieldUpdaters.push(sync);
      }

      wrap.appendChild(fieldsSection);
    }

    // Inline issues for this item
    const itemIssuesBox = document.createElement('div');
    itemIssuesBox.className = 'ed-insp-item-issues';
    wrap.appendChild(itemIssuesBox);

    // Actions row
    const actions = document.createElement('div');
    actions.className = 'ed-insp-actions';

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'ed-btn ed-btn-secondary';
    dupBtn.textContent = 'Duplicate';
    dupBtn.title = 'Duplicate selected item (Ctrl+D)';
    dupBtn.addEventListener('click', () => this.cb.onDuplicateItem(itemId));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-btn ed-btn-danger';
    delBtn.textContent = 'Delete';
    delBtn.title = 'Delete selected item (Delete / Backspace)';
    delBtn.addEventListener('click', () => this.cb.onDeleteItem(itemId));

    actions.append(dupBtn, delBtn);
    wrap.appendChild(actions);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc, nextIssues: readonly ValidationIssue[]) => {
      const cur = nextDoc.items.find((it) => it.id === itemId);
      if (!cur) return;
      xInput.max = String(nextDoc.summitX);
      if (document.activeElement !== xInput) {
        xInput.value = String(Math.round(cur.x));
      }
      for (const sync of fieldUpdaters) {
        sync(cur, nextDoc);
      }
      const relevant = nextIssues.filter((iss) => iss.itemId === itemId);
      itemIssuesBox.textContent = '';
      itemIssuesBox.hidden = relevant.length === 0;
      for (const iss of relevant) {
        const pill = document.createElement('div');
        pill.className = `ed-issue-row is-${iss.severity}`;
        const tag = document.createElement('span');
        tag.className = 'ed-issue-dot';
        tag.textContent = iss.severity === 'error' ? '!' : '▲';
        const msg = document.createElement('span');
        msg.className = 'ed-issue-msg';
        msg.textContent = iss.message;
        pill.append(tag, msg);
        itemIssuesBox.appendChild(pill);
      }
    };

    update(doc, issues);
    return { signature, update };
  }

  private buildFieldControl(
    itemId: string,
    field: ConditionalFieldDef,
    initialItem: CustomItem,
    initialDoc: CustomLevelDoc,
  ): { el: HTMLElement; sync: (cur: CustomItem, nextDoc: CustomLevelDoc) => void } {
    const row = document.createElement('div');
    row.className = 'ed-field';

    if (field.type === 'number') {
      const head = document.createElement('div');
      head.className = 'ed-insp-row-head';

      const label = document.createElement('label');
      label.className = 'ed-insp-label';
      label.textContent = field.unit ? `${field.label} (${field.unit})` : field.label;

      const numInput = document.createElement('input');
      numInput.type = 'number';
      numInput.className = 'ed-input ed-input-compact';
      numInput.min = String(field.min);
      numInput.max = String(field.max);
      numInput.step = String(field.step ?? 1);

      head.append(label, numInput);

      const range = document.createElement('input');
      range.type = 'range';
      range.className = 'ed-range';
      range.min = String(field.min);
      range.max = String(field.max);
      range.step = String(field.step ?? 1);

      const readVal = (cur: CustomItem): number => {
        const v = readItemProp(cur, field.key);
        return typeof v === 'number' && Number.isFinite(v) ? v : field.defaultValue;
      };

      const applyVal = (raw: number, commit: boolean) => {
        if (!Number.isFinite(raw)) return;
        const clamped = clamp(raw, field.min, field.max);
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, clamped);
        }, commit);
      };

      range.addEventListener('input', () => {
        const v = Number(range.value);
        numInput.value = String(v);
        applyVal(v, false);
      });
      range.addEventListener('change', () => {
        const v = Number(range.value);
        numInput.value = String(v);
        applyVal(v, true);
      });
      numInput.addEventListener('change', () => {
        const v = Number(numInput.value);
        if (!Number.isFinite(v)) return;
        const clamped = clamp(v, field.min, field.max);
        numInput.value = String(clamped);
        range.value = String(clamped);
        applyVal(clamped, true);
      });

      const initial = readVal(initialItem);
      numInput.value = String(initial);
      range.value = String(initial);

      row.append(head, range);
      return {
        el: row,
        sync: (cur) => {
          const v = readVal(cur);
          if (document.activeElement !== numInput) numInput.value = String(v);
          if (document.activeElement !== range) range.value = String(v);
        },
      };
    }

    if (field.type === 'boolean') {
      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'ed-check-row';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'ed-checkbox';

      const readVal = (cur: CustomItem): boolean => {
        const v = readItemProp(cur, field.key);
        return typeof v === 'boolean' ? v : field.defaultValue;
      };

      cb.checked = readVal(initialItem);
      cb.addEventListener('change', () => {
        const checked = cb.checked;
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, checked);
        }, true);
      });

      const span = document.createElement('span');
      span.className = 'ed-check-text';
      span.textContent = field.label;

      toggleLabel.append(cb, span);
      row.appendChild(toggleLabel);
      return {
        el: row,
        sync: (cur) => {
          cb.checked = readVal(cur);
        },
      };
    }

    if (field.type === 'select') {
      const label = document.createElement('label');
      label.className = 'ed-insp-label';
      label.textContent = field.label;

      const select = document.createElement('select');
      select.className = 'ed-select';

      for (const opt of field.options) {
        const o = document.createElement('option');
        o.value = String(opt.value);
        o.textContent = opt.label;
        select.appendChild(o);
      }

      const readVal = (cur: CustomItem): string => {
        const v = readItemProp(cur, field.key);
        return v !== undefined && v !== null ? String(v) : String(field.defaultValue);
      };

      select.value = readVal(initialItem);
      select.addEventListener('change', () => {
        const matched = field.options.find((o) => String(o.value) === select.value);
        const typedVal: string | number = matched ? matched.value : select.value;
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, typedVal);
        }, true);
      });

      row.append(label, select);
      return {
        el: row,
        sync: (cur) => {
          if (document.activeElement !== select) {
            select.value = readVal(cur);
          }
        },
      };
    }

    if ((field as { type: string }).type === 'targetItem') {
      const allowedKinds = new Set<string>(field.targetKinds ?? DEFAULT_TRIGGER_TARGET_KINDS);
      const label = document.createElement('label');
      label.className = 'ed-insp-label';
      label.textContent = field.label;

      const select = document.createElement('select');
      select.className = 'ed-select';

      const readVal = (cur: CustomItem): string => {
        const v = readItemProp(cur, field.key);
        return typeof v === 'string' ? v : '';
      };

      let lastOptsSig = '';
      const populateOptions = (nextDoc: CustomLevelDoc, currentVal: string) => {
        const candidates = nextDoc.items
          .filter((it) => it.id !== itemId && allowedKinds.has(it.kind))
          .sort((a, b) => a.x - b.x);
        const sig = candidates.map((c) => `${c.id}:${c.kind}:${Math.round(c.x)}`).join('|');
        if (sig === lastOptsSig) return;
        lastOptsSig = sig;
        select.textContent = '';

        const none = document.createElement('option');
        none.value = '';
        none.textContent = candidates.length > 0 ? '— None (Unlinked) —' : '— No linkable items yet —';
        select.appendChild(none);

        for (const cand of candidates) {
          const opt = document.createElement('option');
          opt.value = cand.id;
          const catEntry = getCatalogEntry(cand.kind);
          opt.textContent = `${catEntry.shortLabel} @ ${Math.round(cand.x)} px`;
          select.appendChild(opt);
        }
        select.value = currentVal;
      };

      populateOptions(initialDoc, readVal(initialItem));
      select.addEventListener('change', () => {
        const nextVal = select.value || undefined;
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, nextVal);
        }, true);
      });

      row.append(label, select);
      return {
        el: row,
        sync: (cur, nextDoc) => {
          const v = readVal(cur);
          populateOptions(nextDoc, v);
          if (document.activeElement !== select) {
            select.value = v;
          }
        },
      };
    }

    // field.type === 'text'
    const textField = field as Extract<FieldDef, { type: 'text' }>;
    const label = document.createElement('label');
    label.className = 'ed-insp-label';
    label.textContent = textField.label;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ed-input';
    input.maxLength = textField.maxLength;
    if (textField.placeholder) input.placeholder = textField.placeholder;

    const readVal = (cur: CustomItem): string => {
      const v = readItemProp(cur, textField.key);
      return typeof v === 'string' ? v : textField.defaultValue;
    };

    input.value = readVal(initialItem);
    input.addEventListener('input', () => {
      const val = input.value;
      this.cb.onMutate((d) => {
        const target = d.items.find((it) => it.id === itemId);
        if (!target) return;
        writeItemProp(target, textField.key, val);
      }, false);
    });
    input.addEventListener('change', () => {
      const val = input.value;
      this.cb.onMutate((d) => {
        const target = d.items.find((it) => it.id === itemId);
        if (!target) return;
        writeItemProp(target, textField.key, val);
      }, true);
    });

    row.append(label, input);
    return {
      el: row,
      sync: (cur) => {
        if (document.activeElement !== input) {
          input.value = readVal(cur);
        }
      },
    };
  }

  private mountNode(signature: string, doc: CustomLevelDoc, index: number): MountedUpdater {
    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    const header = document.createElement('div');
    header.className = 'ed-insp-header';

    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = '#2f9e95';
    badge.textContent = `N${index + 1}`;

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';

    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = `Terrain Node #${index + 1}`;

    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';

    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    const sec = document.createElement('div');
    sec.className = 'ed-insp-section';

    const xHead = document.createElement('div');
    xHead.className = 'ed-insp-row-head';
    const xLabel = document.createElement('label');
    xLabel.className = 'ed-insp-label';
    xLabel.textContent = 'Node X (px)';
    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'ed-mini-btn';
    focusBtn.textContent = 'Focus';
    focusBtn.title = 'Focus camera on this node (F)';
    focusBtn.addEventListener('click', () => {
      const x = Number(xInput.value);
      if (Number.isFinite(x)) this.cb.onFocusX(x);
    });
    xHead.append(xLabel, focusBtn);

    const xInput = document.createElement('input');
    xInput.type = 'number';
    xInput.className = 'ed-input';
    xInput.step = '20';
    if (index === 0) {
      xInput.disabled = true;
      xInput.title = 'Base Camp anchor stays at x = 0';
    }
    xInput.addEventListener('change', () => {
      if (index === 0) return;
      const raw = Number(xInput.value);
      if (!Number.isFinite(raw)) return;
      this.cb.onMutate((d) => {
        const pt = d.surface[index];
        if (!pt) return;
        const prev = d.surface[index - 1];
        const next = d.surface[index + 1];
        const minX = prev ? prev.x + 20 : -320;
        const maxX = next ? next.x - 20 : d.summitX + 480;
        pt.x = Math.round(clamp(raw, minX, maxX));
      }, true);
    });

    const yHead = document.createElement('div');
    yHead.className = 'ed-insp-row-head';
    const yLabel = document.createElement('label');
    yLabel.className = 'ed-insp-label';
    yLabel.textContent = 'Node Y (smaller = higher)';
    const yInput = document.createElement('input');
    yInput.type = 'number';
    yInput.className = 'ed-input ed-input-compact';
    yInput.min = '400';
    yInput.max = '6500';
    yInput.step = '10';
    yHead.append(yLabel, yInput);

    const yRange = document.createElement('input');
    yRange.type = 'range';
    yRange.className = 'ed-range';
    yRange.min = '400';
    yRange.max = '6500';
    yRange.step = '10';

    const applyY = (val: number, commit: boolean) => {
      if (!Number.isFinite(val)) return;
      const clamped = Math.round(clamp(val, 400, 6500));
      this.cb.onMutate((d) => {
        const pt = d.surface[index];
        if (!pt) return;
        pt.y = clamped;
      }, commit);
    };

    yRange.addEventListener('input', () => {
      const v = Number(yRange.value);
      yInput.value = String(v);
      applyY(v, false);
    });
    yRange.addEventListener('change', () => {
      const v = Number(yRange.value);
      yInput.value = String(v);
      applyY(v, true);
    });
    yInput.addEventListener('change', () => {
      const v = Number(yInput.value);
      if (!Number.isFinite(v)) return;
      const clamped = Math.round(clamp(v, 400, 6500));
      yInput.value = String(clamped);
      yRange.value = String(clamped);
      applyY(clamped, true);
    });

    sec.append(xHead, xInput, yHead, yRange);
    wrap.appendChild(sec);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-btn ed-btn-danger ed-btn-full';
    delBtn.textContent = 'Delete Node';
    delBtn.title = 'Delete this interior terrain node (Delete / Backspace)';
    delBtn.addEventListener('click', () => {
      if (delBtn.disabled) return;
      this.cb.onDeleteNode(index);
    });
    wrap.appendChild(delBtn);

    const tip = document.createElement('div');
    tip.className = 'ed-insp-tip';
    tip.textContent = `Drag this node to sculpt. Click any slope segment in Sculpt mode (T) to insert a new node. Press Delete/Backspace or right-click an interior node to remove it (min ${CUSTOM_LIMITS.minNodes} nodes).`;
    wrap.appendChild(tip);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc) => {
      const pt = nextDoc.surface[index];
      if (!pt) return;
      const startY = nextDoc.surface[0]?.y ?? 3000;
      const elev = Math.round(startY - pt.y);
      const elevText = `${elev >= 0 ? '+' : ''}${elev} px vs Start`;
      blurb.textContent = `Node ${index + 1} of ${nextDoc.surface.length} · ${elevText}`;
      if (document.activeElement !== xInput) xInput.value = String(Math.round(pt.x));
      if (document.activeElement !== yInput) yInput.value = String(Math.round(pt.y));
      if (document.activeElement !== yRange) yRange.value = String(clamp(Math.round(pt.y), 400, 6500));

      const isAnchor = index === 0 || index === nextDoc.surface.length - 1;
      const atMin = nextDoc.surface.length <= CUSTOM_LIMITS.minNodes;
      delBtn.disabled = isAnchor || atMin;
      if (isAnchor) {
        delBtn.title = 'Start and Summit anchor nodes cannot be deleted';
      } else if (atMin) {
        delBtn.title = `Course requires at least ${CUSTOM_LIMITS.minNodes} terrain nodes`;
      } else {
        delBtn.title = 'Delete this interior terrain node (Delete / Backspace)';
      }
    };

    update(doc);
    return { signature, update };
  }

  private mountSummit(signature: string, doc: CustomLevelDoc): MountedUpdater {
    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    const header = document.createElement('div');
    header.className = 'ed-insp-header';

    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = '#f2b84b';
    badge.style.color = '#1e2433';
    badge.textContent = 'SUN';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';
    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = 'Summit & Sun Goal';
    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';
    blurb.textContent = 'Gary wins when he climbs past this marker and touches the Sun.';
    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    const sec = document.createElement('div');
    sec.className = 'ed-insp-section';

    const head = document.createElement('div');
    head.className = 'ed-insp-row-head';
    const label = document.createElement('label');
    label.className = 'ed-insp-label';
    label.textContent = 'Summit X (px)';
    const numInput = document.createElement('input');
    numInput.type = 'number';
    numInput.className = 'ed-input ed-input-compact';
    numInput.min = String(CUSTOM_LIMITS.minLength);
    numInput.max = String(CUSTOM_LIMITS.maxLength);
    numInput.step = '50';
    head.append(label, numInput);

    const range = document.createElement('input');
    range.type = 'range';
    range.className = 'ed-range';
    range.min = String(CUSTOM_LIMITS.minLength);
    range.max = String(CUSTOM_LIMITS.maxLength);
    range.step = '50';

    const readout = document.createElement('div');
    readout.className = 'ed-summit-readout';

    const applySummit = (raw: number, commit: boolean) => {
      if (!Number.isFinite(raw)) return;
      const clamped = Math.round(clamp(raw, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
      this.cb.onMutate((d) => {
        const minSafe = d.items.reduce<number>(
          (acc, it) => Math.max(acc, it.x + CUSTOM_LIMITS.minClearanceFromSummit + 20),
          CUSTOM_LIMITS.minLength,
        );
        const safeX = Math.max(clamped, Math.round(minSafe));
        d.summitX = safeX;
        const last = d.surface[d.surface.length - 1];
        if (last && last.x < safeX) {
          last.x = safeX;
        }
      }, commit);
    };

    range.addEventListener('input', () => {
      const v = Number(range.value);
      numInput.value = String(v);
      applySummit(v, false);
    });
    range.addEventListener('change', () => {
      const v = Number(range.value);
      numInput.value = String(v);
      applySummit(v, true);
    });
    numInput.addEventListener('change', () => {
      const v = Number(numInput.value);
      if (!Number.isFinite(v)) return;
      const clamped = Math.round(clamp(v, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
      numInput.value = String(clamped);
      range.value = String(clamped);
      applySummit(clamped, true);
    });

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'ed-btn ed-btn-secondary';
    jumpBtn.textContent = 'Focus Summit';
    jumpBtn.title = 'Jump camera to the Summit (F)';
    jumpBtn.addEventListener('click', () => {
      const v = Number(numInput.value);
      if (Number.isFinite(v)) this.cb.onFocusX(v);
    });

    sec.append(head, range, readout, jumpBtn);
    wrap.appendChild(sec);
    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc) => {
      const sx = Math.round(nextDoc.summitX);
      if (document.activeElement !== numInput) numInput.value = String(sx);
      if (document.activeElement !== range) range.value = String(sx);
      readout.textContent = `Course Length: ${sx.toLocaleString()} px · ${describeCourseLength(sx)}`;
    };

    update(doc);
    return { signature, update };
  }

  private mountCourseSettings(
    signature: string,
    doc: CustomLevelDoc,
    issues: readonly ValidationIssue[],
  ): MountedUpdater {
    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    // Top compact status header
    const topHead = document.createElement('div');
    topHead.className = 'ed-insp-row-head';
    const topTitle = document.createElement('div');
    topTitle.className = 'ed-insp-sec-title';
    topTitle.textContent = 'Course Settings';
    const certBadge = document.createElement('span');
    certBadge.className = 'ed-cert-pill';
    topHead.append(topTitle, certBadge);
    wrap.appendChild(topHead);

    // ── 1. IDENTITY & STORY ─────────────────────────────────────────────────
    const idSec = makeDetails('identity', 'Identity & Story', true, this.sectionOpen);

    const nameField = document.createElement('div');
    nameField.className = 'ed-field';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'ed-insp-label';
    nameLabel.textContent = 'Course Name';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'ed-input';
    nameInput.maxLength = CUSTOM_LIMITS.maxNameLength;
    nameInput.placeholder = 'Mt. Whatever';
    nameInput.addEventListener('input', () => {
      const val = nameInput.value;
      this.cb.onMutate((d) => {
        d.name = val;
      }, false);
    });
    nameInput.addEventListener('change', () => {
      const val = nameInput.value.trim() || 'Untitled Mountain';
      this.cb.onMutate((d) => {
        d.name = val;
      }, true);
    });
    nameField.append(nameLabel, nameInput);

    const authorField = document.createElement('div');
    authorField.className = 'ed-field';
    const authorLabel = document.createElement('label');
    authorLabel.className = 'ed-insp-label';
    authorLabel.textContent = 'Architect (Author)';
    const authorInput = document.createElement('input');
    authorInput.type = 'text';
    authorInput.className = 'ed-input';
    authorInput.maxLength = CUSTOM_LIMITS.maxAuthorLength;
    authorInput.placeholder = 'Junior God';
    authorInput.addEventListener('input', () => {
      const val = authorInput.value;
      this.cb.onMutate((d) => {
        d.author = val;
      }, false);
    });
    authorInput.addEventListener('change', () => {
      const val = authorInput.value.trim();
      this.cb.onMutate((d) => {
        d.author = val || undefined;
      }, true);
    });
    authorField.append(authorLabel, authorInput);

    const briefField = document.createElement('div');
    briefField.className = 'ed-field';
    const briefLabel = document.createElement('label');
    briefLabel.className = 'ed-insp-label';
    briefLabel.textContent = 'Case File Brief';
    const briefInput = document.createElement('textarea');
    briefInput.className = 'ed-textarea';
    briefInput.rows = 2;
    briefInput.maxLength = 180;
    briefInput.placeholder = 'Optional HR mission briefing...';
    const applyStory = (key: keyof DocStory, val: string, commit: boolean) => {
      this.cb.onMutate((d) => {
        const ext = d as ExtendedCustomDoc;
        const next: DocStory = { ...(ext.story ?? {}) };
        const trimmed = commit ? val.trim() : val;
        if (trimmed) next[key] = trimmed;
        else delete next[key];
        ext.story = Object.keys(next).length > 0 ? next : undefined;
      }, commit);
    };
    briefInput.addEventListener('input', () => applyStory('brief', briefInput.value, false));
    briefInput.addEventListener('change', () => applyStory('brief', briefInput.value, true));
    briefField.append(briefLabel, briefInput);

    const epiField = document.createElement('div');
    epiField.className = 'ed-field';
    const epiLabel = document.createElement('label');
    epiLabel.className = 'ed-insp-label';
    epiLabel.textContent = 'Epilogue';
    const epiInput = document.createElement('input');
    epiInput.type = 'text';
    epiInput.className = 'ed-input';
    epiInput.maxLength = 140;
    epiInput.placeholder = 'After-action HR note...';
    epiInput.addEventListener('input', () => applyStory('epilogue', epiInput.value, false));
    epiInput.addEventListener('change', () => applyStory('epilogue', epiInput.value, true));
    epiField.append(epiLabel, epiInput);

    const quoteField = document.createElement('div');
    quoteField.className = 'ed-field';
    const quoteLabel = document.createElement('label');
    quoteLabel.className = 'ed-insp-label';
    quoteLabel.textContent = 'Gary Quote';
    const quoteInput = document.createElement('input');
    quoteInput.type = 'text';
    quoteInput.className = 'ed-input';
    quoteInput.maxLength = 60;
    quoteInput.placeholder = 'e.g. ooh shiny volcano!';
    quoteInput.addEventListener('input', () => applyStory('garyQuote', quoteInput.value, false));
    quoteInput.addEventListener('change', () => applyStory('garyQuote', quoteInput.value, true));
    quoteField.append(quoteLabel, quoteInput);

    idSec.body.append(nameField, authorField, briefField, epiField, quoteField);
    wrap.appendChild(idSec.details);

    // ── 2. LOOK & ATMOSPHERE STUDIO ─────────────────────────────────────────
    const lookSec = makeDetails('look', 'Look & Atmosphere', true, this.sectionOpen);

    const mutateLook = (fn: (look: CustomLookDef) => void, commit = true) => {
      this.cb.onMutate((d) => {
        const ext = d as ExtendedCustomDoc;
        const next: CustomLookDef = { ...(ext.look ?? {}) };
        if (next.colors) next.colors = { ...next.colors };
        fn(next);
        if (next.colors && Object.keys(next.colors).length === 0) delete next.colors;
        for (const k of Object.keys(next) as (keyof CustomLookDef)[]) {
          if (next[k] === undefined) delete next[k];
        }
        ext.look = Object.keys(next).length > 0 ? next : undefined;
      }, commit);
    };

    const moodTopRow = document.createElement('div');
    moodTopRow.className = 'ed-insp-row-head';
    const moodLabel = document.createElement('span');
    moodLabel.className = 'ed-insp-label';
    moodLabel.textContent = 'Mood Presets';
    const moodBtnsWrap = document.createElement('div');
    moodBtnsWrap.className = 'ed-inline-btns';
    const randLookBtn = document.createElement('button');
    randLookBtn.type = 'button';
    randLookBtn.className = 'ed-mini-btn ed-mini-primary';
    randLookBtn.textContent = '🎲 Randomize';
    randLookBtn.title = 'Synthesize a fresh original color-harmonized mood';
    randLookBtn.addEventListener('click', () => this.cb.onRandomizeLook());
    const clearLookBtn = document.createElement('button');
    clearLookBtn.type = 'button';
    clearLookBtn.className = 'ed-mini-btn';
    clearLookBtn.textContent = 'Clear';
    clearLookBtn.title = 'Clear all custom look overrides back to base preset';
    clearLookBtn.addEventListener('click', () => {
      this.cb.onMutate((d) => {
        (d as ExtendedCustomDoc).look = undefined;
      }, true);
    });
    moodBtnsWrap.append(randLookBtn, clearLookBtn);
    moodTopRow.append(moodLabel, moodBtnsWrap);

    const moodGrid = document.createElement('div');
    moodGrid.className = 'ed-mood-grid';
    for (const preset of MOOD_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-mood-btn';
      btn.title = `Apply "${preset.label}" mood`;
      const sw = document.createElement('span');
      sw.className = 'ed-mood-swatch';
      sw.style.background = `linear-gradient(135deg, ${preset.swatches[0]} 0%, ${preset.swatches[1]} 52%, ${preset.swatches[2]} 100%)`;
      const lbl = document.createElement('span');
      lbl.className = 'ed-theme-label';
      lbl.textContent = preset.label;
      btn.append(sw, lbl);
      btn.addEventListener('click', () => {
        this.cb.onMutate((d) => {
          d.theme = preset.baseTheme;
          (d as ExtendedCustomDoc).look = {
            ...preset.look,
            ...(preset.look.colors ? { colors: { ...preset.look.colors } } : {}),
          };
        }, true);
      });
      moodGrid.appendChild(btn);
    }

    // 6-color freeform palette studio
    const palHeading = document.createElement('div');
    palHeading.className = 'ed-insp-sec-title';
    palHeading.textContent = 'Custom Palette';
    const colorGrid = document.createElement('div');
    colorGrid.className = 'ed-color-grid';
    const colorControls = new Map<
      CustomColorKey,
      { input: HTMLInputElement; clearBtn: HTMLButtonElement; cell: HTMLDivElement }
    >();
    for (const def of COLOR_SWATCH_DEFS) {
      const cell = document.createElement('div');
      cell.className = 'ed-color-cell';
      const top = document.createElement('div');
      top.className = 'ed-color-cell-head';
      const lbl = document.createElement('span');
      lbl.className = 'ed-color-label';
      lbl.textContent = def.label;
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'ed-color-clear';
      clr.textContent = '×';
      clr.title = `Reset ${def.label} color to auto`;
      clr.hidden = true;
      clr.addEventListener('click', () => {
        mutateLook((l) => {
          if (l.colors) delete l.colors[def.key];
        }, true);
      });
      top.append(lbl, clr);

      const input = document.createElement('input');
      input.type = 'color';
      input.className = 'ed-color-input';
      input.value = def.fallback;
      input.setAttribute('aria-label', def.label);
      input.addEventListener('input', () => {
        const val = input.value;
        mutateLook((l) => {
          l.colors = { ...(l.colors ?? {}), [def.key]: val };
        }, false);
      });
      input.addEventListener('change', () => {
        const val = input.value;
        mutateLook((l) => {
          l.colors = { ...(l.colors ?? {}), [def.key]: val };
        }, true);
      });
      cell.append(top, input);
      colorGrid.appendChild(cell);
      colorControls.set(def.key, { input, clearBtn: clr, cell });
    }

    const todRow = document.createElement('div');
    todRow.className = 'ed-field';
    const todCheckLabel = document.createElement('label');
    todCheckLabel.className = 'ed-check-row';
    const todCb = document.createElement('input');
    todCb.type = 'checkbox';
    todCb.className = 'ed-checkbox';
    const todSpan = document.createElement('span');
    todSpan.textContent = 'Lock Time of Day';
    todCheckLabel.append(todCb, todSpan);
    const todSlider = makeSliderField(
      'Sky Progress',
      0,
      1,
      0.01,
      (v) => `${Math.round(v * 100)}%`,
      (v, commit) => mutateLook((l) => { l.fixedTimeOfDay = v; }, commit),
    );
    todCb.addEventListener('change', () => {
      mutateLook((l) => {
        l.fixedTimeOfDay = todCb.checked ? Number(todSlider.range.value) : undefined;
      }, true);
    });
    todRow.append(todCheckLabel, todSlider.row);

    const terrainStyleCtl = makeSelectField('Terrain Surface', TERRAIN_STYLE_OPTIONS, (v) => {
      mutateLook((l) => { l.terrainStyle = v ? (v as CustomTerrainStyle) : undefined; });
    });
    const skyFxCtl = makeSelectField('Sky FX', SKY_FX_OPTIONS, (v) => {
      mutateLook((l) => { l.skyFx = v ? (v as CustomSkyFx) : undefined; });
    });
    const weatherCtl = makeSelectField('Weather', WEATHER_OPTIONS, (v) => {
      mutateLook((l) => { l.weather = v ? (v as CustomWeatherKind) : undefined; });
    });
    const backdropCtl = makeSelectField('Skyline / Backdrop', BACKDROP_OPTIONS, (v) => {
      mutateLook((l) => { l.backdrop = v ? (v as CustomBackdropKind) : undefined; });
    });
    const foliageStyleCtl = makeSelectField('Foliage Style', FOLIAGE_STYLE_OPTIONS, (v) => {
      mutateLook((l) => { l.foliageStyle = v ? (v as CustomFoliageStyle) : undefined; });
    });
    const musicCtl = makeSelectField('Soundtrack', MUSIC_OPTIONS, (v) => {
      mutateLook((l) => { l.music = v ? (v as CustomMusicTrack) : undefined; });
    });
    const campCtl = makeSelectField('Base Camp', CAMP_OPTIONS, (v) => {
      mutateLook((l) => { l.camp = v ? (v as CustomCampKind) : undefined; });
    });
    const crownCtl = makeSelectField('Summit Crown', CROWN_OPTIONS, (v) => {
      mutateLook((l) => { l.summitCrown = v ? (v as CustomSummitCrownKind) : undefined; });
    });
    const snowyCtl = makeSelectField(
      'Snowy Ridge',
      [
        { value: '', label: 'Auto' },
        { value: 'true', label: 'Snowy Everywhere' },
        { value: 'false', label: 'No Snow' },
      ],
      (v) => {
        mutateLook((l) => { l.snowy = v === '' ? undefined : v === 'true'; });
      },
    );
    const wfKindCtl = makeSelectField('Waterfall Kind', WATERFALL_KIND_OPTIONS, (v) => {
      mutateLook((l) => { l.waterfallKind = v ? (v as 'water' | 'lava') : undefined; });
    });
    const specCtl = makeSelectField('Summit Spectacle', SPECTACLE_OPTIONS, (v) => {
      mutateLook((l) => { l.summitSpectacle = v ? (v as CustomSummitSpectacleKind) : undefined; });
    });

    const fogSlider = makeSliderField(
      'Fog Density',
      0,
      1.5,
      0.05,
      (v) => `${Math.round(v * 100)}%`,
      (v, commit) => mutateLook((l) => { l.fogDensity = Math.abs(v - 1) < 0.01 ? undefined : v; }, commit),
    );
    const foliageDensSlider = makeSliderField(
      'Foliage Density',
      0,
      1.5,
      0.05,
      (v) => `${Math.round(v * 100)}%`,
      (v, commit) => mutateLook((l) => { l.foliageDensity = Math.abs(v - 1) < 0.01 ? undefined : v; }, commit),
    );

    const mixerGrid = document.createElement('div');
    mixerGrid.className = 'ed-mini-grid';
    mixerGrid.append(
      terrainStyleCtl.row,
      skyFxCtl.row,
      weatherCtl.row,
      backdropCtl.row,
      foliageStyleCtl.row,
      musicCtl.row,
      campCtl.row,
      crownCtl.row,
      snowyCtl.row,
      wfKindCtl.row,
    );

    // Classic campaign base fallback (tucked neatly at the bottom so campaign presets don't dominate)
    const themeSelectOpts: { value: string; label: string }[] = [
      { value: '', label: 'Auto (Base)' },
      ...THEME_OPTIONS.map((t) => ({ value: t.value, label: t.label })),
    ];
    const baseThemeCtl = makeSelectField(
      'Classic Base Preset',
      THEME_OPTIONS.map((t) => ({ value: t.value, label: t.label })),
      (v) => {
        this.cb.onMutate((d) => {
          d.theme = v as LevelVisualTheme;
        }, true);
      },
    );
    const skyCtl = makeSelectField('Classic Sky Preset', themeSelectOpts, (v) => {
      mutateLook((l) => { l.sky = v ? (v as LevelVisualTheme) : undefined; });
    });
    const palCtl = makeSelectField('Classic Terrain Preset', themeSelectOpts, (v) => {
      mutateLook((l) => { l.palette = v ? (v as LevelVisualTheme) : undefined; });
    });
    const classicGrid = document.createElement('div');
    classicGrid.className = 'ed-mini-grid';
    classicGrid.append(skyCtl.row, palCtl.row);

    lookSec.body.append(
      moodTopRow,
      moodGrid,
      palHeading,
      colorGrid,
      mixerGrid,
      fogSlider.row,
      foliageDensSlider.row,
      todRow,
      specCtl.row,
      baseThemeCtl.row,
      classicGrid,
    );
    wrap.appendChild(lookSec.details);

    // ── 3. BIOMES & MIDGROUND ───────────────────────────────────────────────
    const bioSec = makeDetails('biomes', 'Biomes & Midground', false, this.sectionOpen);

    const makeCoordRow = (
      labelText: string,
      onChangeX: (x: number) => void,
    ): { row: HTMLDivElement; input: HTMLInputElement; focusBtn: HTMLButtonElement } => {
      const row = document.createElement('div');
      row.className = 'ed-mid-row';
      const lbl = document.createElement('span');
      lbl.className = 'ed-insp-label';
      lbl.textContent = labelText;
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'ed-input ed-input-compact';
      input.step = '50';
      input.addEventListener('change', () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) onChangeX(Math.round(v));
      });
      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'ed-mini-btn';
      focusBtn.textContent = 'Go';
      focusBtn.title = 'Focus camera on this X coordinate';
      focusBtn.addEventListener('click', () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) this.cb.onFocusX(v);
      });
      row.append(lbl, input, focusBtn);
      return { row, input, focusBtn };
    };

    const mutateBiomes = (fn: (b: DocBiomes, summitX: number) => void) => {
      this.cb.onMutate((d) => {
        const ext = d as ExtendedCustomDoc;
        const cur: DocBiomes = ext.biomes
          ? { ...ext.biomes }
          : { alpineX: Math.round(d.summitX * 0.35), ridgeX: Math.round(d.summitX * 0.7) };
        fn(cur, d.summitX);
        cur.alpineX = clamp(Math.round(cur.alpineX), 200, Math.max(200, d.summitX - 400));
        cur.ridgeX = clamp(Math.round(cur.ridgeX), cur.alpineX + 200, Math.max(cur.alpineX + 200, d.summitX - 100));
        ext.biomes = cur;
      }, true);
    };

    const alpineRow = makeCoordRow('Alpine X', (x) => mutateBiomes((b) => { b.alpineX = x; }));
    const ridgeRow = makeCoordRow('Ridge X', (x) => mutateBiomes((b) => { b.ridgeX = x; }));

    const resetBioBtn = document.createElement('button');
    resetBioBtn.type = 'button';
    resetBioBtn.className = 'ed-mini-btn';
    resetBioBtn.textContent = 'Reset Biomes to 35% / 70%';
    resetBioBtn.addEventListener('click', () => {
      this.cb.onMutate((d) => {
        (d as ExtendedCustomDoc).biomes = undefined;
      }, true);
    });

    const midHeading = document.createElement('div');
    midHeading.className = 'ed-insp-sec-title';
    midHeading.textContent = 'Midground Landmarks';

    const mutateMid = (fn: (m: MidgroundDef, d: CustomLevelDoc) => void) => {
      this.cb.onMutate((d) => {
        const ext = d as ExtendedCustomDoc;
        const next: MidgroundDef = { ...(ext.midground ?? {}) };
        fn(next, d);
        if (next.waterfallX === undefined) delete next.waterfallStyle;
        ext.midground =
          next.waterfallX !== undefined ||
          next.towerX !== undefined ||
          next.cabinX !== undefined ||
          next.cableCar !== undefined
            ? next
            : undefined;
      }, true);
    };

    const makeMidToggleRow = (
      labelText: string,
      onToggle: (checked: boolean) => void,
      onChangeX: (x: number) => void,
    ) => {
      const row = document.createElement('div');
      row.className = 'ed-mid-row';
      const checkLbl = document.createElement('label');
      checkLbl.className = 'ed-check-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'ed-checkbox';
      cb.addEventListener('change', () => onToggle(cb.checked));
      const span = document.createElement('span');
      span.textContent = labelText;
      checkLbl.append(cb, span);

      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'ed-input ed-input-compact';
      input.step = '50';
      input.addEventListener('change', () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) onChangeX(Math.round(v));
      });

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'ed-mini-btn';
      goBtn.textContent = 'Go';
      goBtn.addEventListener('click', () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) this.cb.onFocusX(v);
      });

      row.append(checkLbl, input, goBtn);
      return { row, cb, input, goBtn };
    };

    const wfRow = makeMidToggleRow(
      'Waterfall',
      (on) => mutateMid((m, d) => { m.waterfallX = on ? Math.round(d.summitX * 0.45) : undefined; }),
      (x) => mutateMid((m) => { m.waterfallX = x; }),
    );
    const wfStyleCtl = makeSelectField(
      'Waterfall Style',
      [
        { value: 'cliff', label: 'Cliff Spillway' },
        { value: 'meadow', label: 'Meadow Terraces' },
      ],
      (v) => mutateMid((m) => { m.waterfallStyle = v as 'cliff' | 'meadow'; }),
    );
    const towerRow = makeMidToggleRow(
      'Watch Tower',
      (on) => mutateMid((m, d) => { m.towerX = on ? Math.round(d.summitX * 0.6) : undefined; }),
      (x) => mutateMid((m) => { m.towerX = x; }),
    );
    const cabinRow = makeMidToggleRow(
      'Cabin',
      (on) => mutateMid((m, d) => { m.cabinX = on ? Math.round(d.summitX * 0.25) : undefined; }),
      (x) => mutateMid((m) => { m.cabinX = x; }),
    );

    const cableCbRow = document.createElement('label');
    cableCbRow.className = 'ed-check-row';
    const cableCb = document.createElement('input');
    cableCb.type = 'checkbox';
    cableCb.className = 'ed-checkbox';
    cableCb.addEventListener('change', () => {
      mutateMid((m, d) => {
        m.cableCar = cableCb.checked
          ? { x1: Math.round(d.summitX * 0.35), x2: Math.round(d.summitX * 0.65) }
          : undefined;
      });
    });
    const cableLbl = document.createElement('span');
    cableLbl.textContent = 'Cable Car Line';
    cableCbRow.append(cableCb, cableLbl);

    const cableCoords = document.createElement('div');
    cableCoords.className = 'ed-mini-grid';
    const cc1Wrap = document.createElement('div');
    cc1Wrap.className = 'ed-field';
    const cc1Lbl = document.createElement('label');
    cc1Lbl.className = 'ed-insp-label';
    cc1Lbl.textContent = 'Cable X1';
    const cc1 = document.createElement('input');
    cc1.type = 'number';
    cc1.className = 'ed-input';
    cc1.step = '50';
    cc1.addEventListener('change', () => {
      const v = Number(cc1.value);
      if (Number.isFinite(v)) mutateMid((m) => { if (m.cableCar) m.cableCar = { ...m.cableCar, x1: Math.round(v) }; });
    });
    cc1Wrap.append(cc1Lbl, cc1);

    const cc2Wrap = document.createElement('div');
    cc2Wrap.className = 'ed-field';
    const cc2Lbl = document.createElement('label');
    cc2Lbl.className = 'ed-insp-label';
    cc2Lbl.textContent = 'Cable X2';
    const cc2 = document.createElement('input');
    cc2.type = 'number';
    cc2.className = 'ed-input';
    cc2.step = '50';
    cc2.addEventListener('change', () => {
      const v = Number(cc2.value);
      if (Number.isFinite(v)) mutateMid((m) => { if (m.cableCar) m.cableCar = { ...m.cableCar, x2: Math.round(v) }; });
    });
    cc2Wrap.append(cc2Lbl, cc2);
    cableCoords.append(cc1Wrap, cc2Wrap);

    bioSec.body.append(
      alpineRow.row,
      ridgeRow.row,
      resetBioBtn,
      midHeading,
      wfRow.row,
      wfStyleCtl.row,
      towerRow.row,
      cabinRow.row,
      cableCbRow,
      cableCoords,
    );
    wrap.appendChild(bioSec.details);

    // ── 4. TERRAIN TOOLS ────────────────────────────────────────────────────
    const terrSec = makeDetails('terrain', 'Terrain Tools', false, this.sectionOpen);

    const genTitle = document.createElement('div');
    genTitle.className = 'ed-insp-sec-title';
    genTitle.textContent = 'Procedural Generator';

    this.genState.length = Math.round(clamp(doc.summitX, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
    const genLen = makeSliderField(
      'Length',
      CUSTOM_LIMITS.minLength,
      CUSTOM_LIMITS.maxLength,
      200,
      (v) => `${v} px`,
      (v) => { this.genState.length = v; },
    );
    genLen.range.value = String(this.genState.length);
    genLen.valEl.textContent = `${this.genState.length} px`;

    const genSteep = makeSliderField(
      'Steepness',
      0,
      1,
      0.05,
      (v) => `${Math.round(v * 100)}%`,
      (v) => { this.genState.steepness = v; },
    );
    genSteep.range.value = String(this.genState.steepness);
    genSteep.valEl.textContent = `${Math.round(this.genState.steepness * 100)}%`;

    const genRough = makeSliderField(
      'Roughness',
      0,
      1,
      0.05,
      (v) => `${Math.round(v * 100)}%`,
      (v) => { this.genState.roughness = v; },
    );
    genRough.range.value = String(this.genState.roughness);
    genRough.valEl.textContent = `${Math.round(this.genState.roughness * 100)}%`;

    const genPeaks = makeSliderField(
      'Peaks',
      0,
      5,
      1,
      (v) => String(v),
      (v) => { this.genState.peaks = v; },
    );
    genPeaks.range.value = String(this.genState.peaks);
    genPeaks.valEl.textContent = String(this.genState.peaks);

    const seedRow = document.createElement('div');
    seedRow.className = 'ed-mid-row';
    const seedLbl = document.createElement('span');
    seedLbl.className = 'ed-insp-label';
    seedLbl.textContent = 'Seed';
    const seedInput = document.createElement('input');
    seedInput.type = 'number';
    seedInput.className = 'ed-input ed-input-compact';
    seedInput.value = String(this.genState.seed);
    seedInput.addEventListener('change', () => {
      const v = Number(seedInput.value);
      if (Number.isFinite(v)) this.genState.seed = Math.round(v);
    });
    const seedRoll = document.createElement('button');
    seedRoll.type = 'button';
    seedRoll.className = 'ed-mini-btn';
    seedRoll.textContent = '🎲';
    seedRoll.title = 'Roll a new seed';
    seedRoll.addEventListener('click', () => {
      this.genState.seed = (this.genState.seed * 1664525 + 1013904223) >>> 0;
      this.genState.seed = (this.genState.seed % 90000) + 1000;
      seedInput.value = String(this.genState.seed);
    });
    seedRow.append(seedLbl, seedInput, seedRoll);

    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'ed-btn ed-btn-teal ed-btn-full';
    genBtn.textContent = 'Generate Mountain';
    genBtn.title = 'Replace terrain profile with a procedurally generated slope';
    genBtn.addEventListener('click', () => {
      this.cb.onGenerateTerrain({ ...this.genState });
    });

    const stampTitle = document.createElement('div');
    stampTitle.className = 'ed-insp-sec-title';
    stampTitle.textContent = 'Stamps (at camera X)';
    const stampGrid = document.createElement('div');
    stampGrid.className = 'ed-stamp-grid';
    for (const st of STAMP_BUTTONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-btn ed-btn-secondary ed-btn-sm';
      b.textContent = st.label;
      b.title = st.title;
      b.addEventListener('click', () => this.cb.onApplyTerrainStamp(st.id));
      stampGrid.appendChild(b);
    }

    const camHint = document.createElement('div');
    camHint.className = 'ed-insp-sub';
    camHint.textContent = 'Stamps insert smooth terrain nodes centered near your current camera.';

    terrSec.body.append(
      genTitle,
      genLen.row,
      genSteep.row,
      genRough.row,
      genPeaks.row,
      seedRow,
      genBtn,
      stampTitle,
      stampGrid,
      camHint,
    );
    wrap.appendChild(terrSec.details);

    // ── 5. LOADOUT & COURSE RULES ───────────────────────────────────────────
    const loadSec = makeDetails('loadout', 'Loadout & Rules', true, this.sectionOpen);

    const gustPill = document.createElement('div');
    gustPill.className = 'ed-gust-locked';
    const gustIcon = document.createElement('span');
    gustIcon.className = 'ed-power-icon';
    gustIcon.innerHTML = POWER_META_BY_KIND.gust.icon();
    const gustText = document.createElement('span');
    gustText.textContent = 'Gust · Always Equipped (Drag)';
    gustPill.append(gustIcon, gustText);

    const slotsBar = document.createElement('div');
    slotsBar.className = 'ed-power-slots';
    const slot0Chip = document.createElement('div');
    slot0Chip.className = 'ed-power-slot-chip';
    slot0Chip.innerHTML = '<span class="ed-power-slot-tag">Base</span><span>Gust</span>';
    const slot1Chip = document.createElement('div');
    slot1Chip.className = 'ed-power-slot-chip';
    const slot2Chip = document.createElement('div');
    slot2Chip.className = 'ed-power-slot-chip';
    slotsBar.append(slot0Chip, slot1Chip, slot2Chip);

    const powerHint = document.createElement('div');
    powerHint.className = 'ed-insp-sub';
    powerHint.textContent = 'Click an active power to clear its slot, then pick a replacement:';

    const powerGrid = document.createElement('div');
    powerGrid.className = 'ed-power-grid';

    const powerBtns = new Map<SpotPowerKind, { btn: HTMLButtonElement; badge: HTMLSpanElement }>();
    for (const kind of SPOT_POWERS) {
      const meta = POWER_META_BY_KIND[kind];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-power-btn';
      btn.dataset.power = kind;
      btn.title = `Equip or unequip ${meta.label}`;

      const badge = document.createElement('span');
      badge.className = 'ed-power-slot-badge';
      badge.hidden = true;

      const ic = document.createElement('span');
      ic.className = 'ed-power-icon';
      ic.innerHTML = meta.icon();

      const lbl = document.createElement('span');
      lbl.className = 'ed-power-label';
      lbl.textContent = meta.label;

      btn.append(badge, ic, lbl);
      btn.addEventListener('click', () => {
        const curSpots = normalizeLoadout(
          (this.lastDoc ?? doc).loadout,
        ).filter((p): p is SpotPowerKind => p !== 'gust');
        const idx = curSpots.indexOf(kind);
        if (idx !== -1) {
          const clickedSlot: 0 | 1 = idx === 0 ? 0 : 1;
          // Deselect into open slot highlight (click again to cancel; next inactive click fills this slot)
          this.openSpotSlot = this.openSpotSlot === clickedSlot ? null : clickedSlot;
          update(this.lastDoc ?? doc, this.lastIssues);
          return;
        }
        const replaceIdx = this.openSpotSlot ?? 1;
        this.openSpotSlot = null;
        this.cb.onMutate((d) => {
          const norm = normalizeLoadout(d.loadout);
          const spots = norm.filter((p): p is SpotPowerKind => p !== 'gust');
          const nextPair: [SpotPowerKind, SpotPowerKind] = [
            spots[0] ?? 'earth',
            spots[1] ?? 'boulder',
          ];
          nextPair[replaceIdx] = kind;
          const nextSpots: PowerKind[] = ['gust', nextPair[0], nextPair[1]];
          d.loadout = [...normalizeLoadout(nextSpots)];
        }, true);
      });
      powerBtns.set(kind, { btn, badge });
      powerGrid.appendChild(btn);
    }

    const lockRow = document.createElement('label');
    lockRow.className = 'ed-check-row';
    const lockCb = document.createElement('input');
    lockCb.type = 'checkbox';
    lockCb.className = 'ed-checkbox';
    lockCb.addEventListener('change', () => {
      const checked = lockCb.checked;
      this.cb.onMutate((d) => {
        d.lockedLoadout = checked;
      }, true);
    });
    const lockSpan = document.createElement('span');
    lockSpan.textContent = 'Lock Kit for Players';
    lockRow.append(lockCb, lockSpan);

    const rulesHeading = document.createElement('div');
    rulesHeading.className = 'ed-insp-sec-title';
    rulesHeading.textContent = 'Course Rules';

    const mutateRules = (fn: (r: CustomRulesDef) => void, commit: boolean) => {
      this.cb.onMutate((d) => {
        const ext = d as ExtendedCustomDoc;
        const next: CustomRulesDef = { ...(ext.rules ?? {}) };
        fn(next);
        if (next.gravityScale === 1) delete next.gravityScale;
        if (next.walkSpeedScale === 1) delete next.walkSpeedScale;
        if (next.faithMaxScale === 1) delete next.faithMaxScale;
        if (next.faithRegenScale === 1) delete next.faithRegenScale;
        if (next.windBias === 0) delete next.windBias;
        if (!next.ironGary) delete next.ironGary;
        ext.rules = Object.keys(next).length > 0 ? next : undefined;
      }, commit);
    };

    const gravCtl = makeSliderField('Gravity', 0.5, 1.6, 0.05, (v) => `${v.toFixed(2)}×`, (v, c) =>
      mutateRules((r) => { r.gravityScale = v; }, c),
    );
    const speedCtl = makeSliderField('Gary Walk Speed', 0.6, 1.6, 0.05, (v) => `${v.toFixed(2)}×`, (v, c) =>
      mutateRules((r) => { r.walkSpeedScale = v; }, c),
    );
    const fMaxCtl = makeSliderField('Faith Capacity', 0.5, 2.0, 0.1, (v) => `${v.toFixed(1)}×`, (v, c) =>
      mutateRules((r) => { r.faithMaxScale = v; }, c),
    );
    const fRegCtl = makeSliderField('Faith Regen', 0.4, 2.0, 0.1, (v) => `${v.toFixed(1)}×`, (v, c) =>
      mutateRules((r) => { r.faithRegenScale = v; }, c),
    );
    const windCtl = makeSliderField('Wind Bias', -1.5, 1.5, 0.1, (v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)), (v, c) =>
      mutateRules((r) => { r.windBias = v; }, c),
    );

    const ironRow = document.createElement('label');
    ironRow.className = 'ed-check-row';
    const ironCb = document.createElement('input');
    ironCb.type = 'checkbox';
    ironCb.className = 'ed-checkbox';
    ironCb.addEventListener('change', () => {
      mutateRules((r) => { r.ironGary = ironCb.checked; }, true);
    });
    const ironSpan = document.createElement('span');
    ironSpan.textContent = 'Iron Gary (1-Life)';
    ironRow.append(ironCb, ironSpan);

    loadSec.body.append(
      gustPill,
      slotsBar,
      powerHint,
      powerGrid,
      lockRow,
      rulesHeading,
      gravCtl.row,
      speedCtl.row,
      fMaxCtl.row,
      fRegCtl.row,
      windCtl.row,
      ironRow,
    );
    wrap.appendChild(loadSec.details);

    // ── 6. HR INSPECTION ────────────────────────────────────────────────────
    const valSec = makeDetails('inspection', 'HR Inspection', true, this.sectionOpen);

    const valHead = document.createElement('div');
    valHead.className = 'ed-insp-val-head';
    const statsEl = document.createElement('span');
    statsEl.className = 'ed-stats-mini';
    valHead.appendChild(statsEl);

    const issuesList = document.createElement('div');
    issuesList.className = 'ed-issues-list';

    valSec.body.append(valHead, issuesList);
    wrap.appendChild(valSec.details);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc, nextIssues: readonly ValidationIssue[]) => {
      this.lastDoc = nextDoc;
      this.lastIssues = nextIssues;
      const ext = nextDoc as ExtendedCustomDoc;

      // Identity & Story
      if (document.activeElement !== nameInput) nameInput.value = nextDoc.name;
      if (document.activeElement !== authorInput) authorInput.value = nextDoc.author ?? '';
      if (document.activeElement !== briefInput) briefInput.value = ext.story?.brief ?? '';
      if (document.activeElement !== epiInput) epiInput.value = ext.story?.epilogue ?? '';
      if (document.activeElement !== quoteInput) quoteInput.value = ext.story?.garyQuote ?? '';

      if (nextDoc.verified) {
        certBadge.className = 'ed-cert-pill is-certified';
        certBadge.textContent =
          typeof nextDoc.clearTimeMs === 'number'
            ? `★ CERTIFIED ${formatClearTime(nextDoc.clearTimeMs)}`
            : '★ CERTIFIED';
      } else {
        certBadge.className = 'ed-cert-pill is-draft';
        certBadge.textContent = 'DRAFT';
      }

      // Look & Atmosphere
      const look = ext.look ?? {};
      const colors: CustomColorPalette = look.colors ?? {};
      for (const def of COLOR_SWATCH_DEFS) {
        const ctl = colorControls.get(def.key)!;
        const customHex = colors[def.key];
        ctl.cell.classList.toggle('is-custom', Boolean(customHex));
        ctl.clearBtn.hidden = !customHex;
        if (document.activeElement !== ctl.input) {
          ctl.input.value = customHex ?? def.fallback;
        }
      }
      if (document.activeElement !== baseThemeCtl.select) baseThemeCtl.select.value = nextDoc.theme;
      if (document.activeElement !== skyCtl.select) skyCtl.select.value = look.sky ?? '';
      if (document.activeElement !== palCtl.select) palCtl.select.value = look.palette ?? '';
      if (document.activeElement !== terrainStyleCtl.select) terrainStyleCtl.select.value = look.terrainStyle ?? '';
      if (document.activeElement !== skyFxCtl.select) skyFxCtl.select.value = look.skyFx ?? '';
      if (document.activeElement !== weatherCtl.select) weatherCtl.select.value = look.weather ?? '';
      if (document.activeElement !== backdropCtl.select) backdropCtl.select.value = look.backdrop ?? '';
      if (document.activeElement !== foliageStyleCtl.select) foliageStyleCtl.select.value = look.foliageStyle ?? '';
      if (document.activeElement !== musicCtl.select) musicCtl.select.value = look.music ?? '';
      if (document.activeElement !== snowyCtl.select) {
        snowyCtl.select.value = look.snowy === undefined ? '' : String(look.snowy);
      }
      if (document.activeElement !== wfKindCtl.select) wfKindCtl.select.value = look.waterfallKind ?? '';
      if (document.activeElement !== campCtl.select) campCtl.select.value = look.camp ?? '';
      if (document.activeElement !== crownCtl.select) crownCtl.select.value = look.summitCrown ?? '';
      if (document.activeElement !== specCtl.select) specCtl.select.value = look.summitSpectacle ?? '';
      const fogVal = look.fogDensity ?? 1;
      if (document.activeElement !== fogSlider.range) {
        fogSlider.range.value = String(fogVal);
        fogSlider.valEl.textContent = `${Math.round(fogVal * 100)}%`;
      }
      const fDensVal = look.foliageDensity ?? 1;
      if (document.activeElement !== foliageDensSlider.range) {
        foliageDensSlider.range.value = String(fDensVal);
        foliageDensSlider.valEl.textContent = `${Math.round(fDensVal * 100)}%`;
      }
      const hasTod = typeof look.fixedTimeOfDay === 'number' && Number.isFinite(look.fixedTimeOfDay);
      todCb.checked = hasTod;
      todSlider.row.hidden = !hasTod;
      if (hasTod && document.activeElement !== todSlider.range) {
        todSlider.range.value = String(look.fixedTimeOfDay);
        todSlider.valEl.textContent = `${Math.round((look.fixedTimeOfDay ?? 0.5) * 100)}%`;
      }
      const overrideCount = Object.keys(look).length;
      clearLookBtn.disabled = overrideCount === 0;
      lookSec.meta.textContent = overrideCount > 0 ? `${overrideCount} custom` : nextDoc.theme;

      // Biomes & Midground
      const alpineX = ext.biomes?.alpineX ?? Math.round(nextDoc.summitX * 0.35);
      const ridgeX = ext.biomes?.ridgeX ?? Math.round(nextDoc.summitX * 0.7);
      if (document.activeElement !== alpineRow.input) alpineRow.input.value = String(Math.round(alpineX));
      if (document.activeElement !== ridgeRow.input) ridgeRow.input.value = String(Math.round(ridgeX));

      const mid = ext.midground ?? {};
      wfRow.cb.checked = mid.waterfallX !== undefined;
      wfRow.input.disabled = mid.waterfallX === undefined;
      wfRow.goBtn.disabled = mid.waterfallX === undefined;
      wfStyleCtl.row.hidden = mid.waterfallX === undefined;
      if (mid.waterfallX !== undefined && document.activeElement !== wfRow.input) {
        wfRow.input.value = String(Math.round(mid.waterfallX));
      } else if (mid.waterfallX === undefined) {
        wfRow.input.value = '';
      }
      wfStyleCtl.select.value = mid.waterfallStyle ?? 'cliff';

      towerRow.cb.checked = mid.towerX !== undefined;
      towerRow.input.disabled = mid.towerX === undefined;
      towerRow.goBtn.disabled = mid.towerX === undefined;
      if (mid.towerX !== undefined && document.activeElement !== towerRow.input) {
        towerRow.input.value = String(Math.round(mid.towerX));
      } else if (mid.towerX === undefined) {
        towerRow.input.value = '';
      }

      cabinRow.cb.checked = mid.cabinX !== undefined;
      cabinRow.input.disabled = mid.cabinX === undefined;
      cabinRow.goBtn.disabled = mid.cabinX === undefined;
      if (mid.cabinX !== undefined && document.activeElement !== cabinRow.input) {
        cabinRow.input.value = String(Math.round(mid.cabinX));
      } else if (mid.cabinX === undefined) {
        cabinRow.input.value = '';
      }

      cableCb.checked = mid.cableCar !== undefined;
      cableCoords.hidden = mid.cableCar === undefined;
      if (mid.cableCar) {
        if (document.activeElement !== cc1) cc1.value = String(Math.round(mid.cableCar.x1));
        if (document.activeElement !== cc2) cc2.value = String(Math.round(mid.cableCar.x2));
      }

      // Loadout & Rules
      const activeLoadout = normalizeLoadout(nextDoc.loadout);
      const spots = activeLoadout.filter((p): p is SpotPowerKind => p !== 'gust');
      const s1Label = spots[0] ? POWER_META_BY_KIND[spots[0]].label : '—';
      const s2Label = spots[1] ? POWER_META_BY_KIND[spots[1]].label : '—';
      slot1Chip.classList.toggle('is-empty', this.openSpotSlot === 0);
      slot1Chip.innerHTML = `<span class="ed-power-slot-tag">Slot 1</span><span>${this.openSpotSlot === 0 ? 'Pick…' : s1Label}</span>`;
      slot2Chip.classList.toggle('is-empty', this.openSpotSlot === 1);
      slot2Chip.innerHTML = `<span class="ed-power-slot-tag">Slot 2</span><span>${this.openSpotSlot === 1 ? 'Pick…' : s2Label}</span>`;

      for (const [kind, { btn, badge }] of powerBtns) {
        const sIdx = spots.indexOf(kind);
        const active = sIdx !== -1 && this.openSpotSlot !== sIdx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
        badge.hidden = !active;
        if (active) badge.textContent = `S${sIdx + 1}`;
      }
      lockCb.checked = Boolean(nextDoc.lockedLoadout);

      const rules = ext.rules ?? {};
      const grav = rules.gravityScale ?? 1;
      const spd = rules.walkSpeedScale ?? 1;
      const fMax = rules.faithMaxScale ?? 1;
      const fReg = rules.faithRegenScale ?? 1;
      const wind = rules.windBias ?? 0;
      if (document.activeElement !== gravCtl.range) { gravCtl.range.value = String(grav); gravCtl.valEl.textContent = `${grav.toFixed(2)}×`; }
      if (document.activeElement !== speedCtl.range) { speedCtl.range.value = String(spd); speedCtl.valEl.textContent = `${spd.toFixed(2)}×`; }
      if (document.activeElement !== fMaxCtl.range) { fMaxCtl.range.value = String(fMax); fMaxCtl.valEl.textContent = `${fMax.toFixed(1)}×`; }
      if (document.activeElement !== fRegCtl.range) { fRegCtl.range.value = String(fReg); fRegCtl.valEl.textContent = `${fReg.toFixed(1)}×`; }
      if (document.activeElement !== windCtl.range) { windCtl.range.value = String(wind); windCtl.valEl.textContent = wind > 0 ? `+${wind.toFixed(1)}` : wind.toFixed(1); }
      ironCb.checked = Boolean(rules.ironGary);

      loadSec.meta.textContent = Object.keys(rules).length > 0 ? 'modded' : '';

      // HR Inspection
      const errCount = nextIssues.filter((i) => i.severity === 'error').length;
      const warnCount = nextIssues.filter((i) => i.severity === 'warning').length;
      valSec.meta.textContent = errCount > 0 ? `${errCount} err` : warnCount > 0 ? `${warnCount} warn` : '✓ OK';
      statsEl.textContent = `${nextDoc.surface.length}/${CUSTOM_LIMITS.maxNodes} nodes · ${nextDoc.items.length}/${CUSTOM_LIMITS.maxItems} items`;

      issuesList.textContent = '';
      if (nextIssues.length === 0) {
        const ok = document.createElement('div');
        ok.className = 'ed-issue-ok';
        ok.textContent = '✓ All checks passed — ready to test & certify!';
        issuesList.appendChild(ok);
      } else {
        for (const issue of nextIssues) {
          const isClickable = typeof issue.x === 'number' && Number.isFinite(issue.x);
          const itemEl = document.createElement(isClickable ? 'button' : 'div');
          if (itemEl instanceof HTMLButtonElement) {
            itemEl.type = 'button';
            const jumpX = issue.x as number;
            itemEl.addEventListener('click', () => this.cb.onFocusX(jumpX));
          }
          itemEl.className = `ed-issue-row is-${issue.severity}${isClickable ? ' is-clickable' : ''}`;

          const dot = document.createElement('span');
          dot.className = 'ed-issue-dot';
          dot.textContent = issue.severity === 'error' ? '!' : '▲';

          const msg = document.createElement('span');
          msg.className = 'ed-issue-msg';
          msg.textContent = issue.message;

          itemEl.append(dot, msg);
          if (isClickable) {
            const jump = document.createElement('span');
            jump.className = 'ed-issue-jump';
            jump.textContent = 'Jump →';
            itemEl.appendChild(jump);
          }
          issuesList.appendChild(itemEl);
        }
      }
    };

    update(doc, issues);
    return { signature, update };
  }

  private lastDoc: CustomLevelDoc | null = null;
  private lastIssues: readonly ValidationIssue[] = [];
}
