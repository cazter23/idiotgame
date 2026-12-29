import configSource from '../sim/config.ts?raw';
import { TUNING } from '../sim/config';
import { knobs, parseConfigDocs } from './config-docs';
import './tune.css';

/**
 * The tuning panel (open the game with ?tune). Every number in src/sim/config.ts
 * as a slider, with its comment as the explanation. Changes apply live, are saved
 * in this browser, and "Copy changes" produces a list to paste to an agent so it
 * can make them permanent in config.ts.
 */

export const TUNING_STORAGE_KEY = 'keep-gary-alive.tuning';
const PANEL_WIDTH = 360;
const KNOBS = knobs(TUNING);
const DOCS = parseConfigDocs(configSource);
/** Values as written in config.ts, captured before any saved tuning is applied. */
const DEFAULTS = new Map(KNOBS.map(([path, obj, key]) => [path, obj[key]]));

export const SECTION_TITLES: Record<string, string> = {
  GARY: 'Gary',
  SUNNY: 'Sunny Foothills set-pieces',
  BLUNDER: 'Mt. Blunder set-pieces',
  SIZZLE: 'Mt. Sizzle set-pieces',
  MIRAGE: 'Mt. Mirage set-pieces',
  AUDACITY: 'Mt. Audacity set-pieces',
  WIPEOUT: 'Mt. Wipeout',
  POND: 'Ponds',
  BEAR: 'Bears',
  CHASM: 'Chasm',
  BOULDERS: 'Rolling boulders',
  SNOWBALL: 'Growing snowballs',
  AVALANCHE: 'Alpine avalanches',
  CORNICE: 'Snow cornices',
  TREE: 'Falling trees',
  BLOWHOLE: 'Volcanic blowholes',
  ROTATING_SLAB: 'Rotating temple slabs',
  GEYSER: 'Hot-spring geysers',
  CHOMPER: 'Chomper plants',
  LAVA: 'Lava pits & magma bombs',
  BRIDGE: 'Crumbling basalt bridges',
  MOVING_PLATFORM: 'Moving platforms & elevators',
  SUN_PENDULUM: 'Giant sun-dial pendulums',
  SOLAR_PRISM: 'Sweeping solar prisms',
  DUST_DEVIL: 'Dust devils',
  QUICKSAND: 'Quicksand pits',
  RUBBER_STAMP: 'Cosmic rubber stamps',
  SOUL_TUBE: 'Pneumatic soul-tubes',
  HALL_MONITOR: 'Winged hall monitors',
  STARLIGHT_DOME: 'Zero-G starlight domes',
  SUN_FLARE: 'Nervous sun flares',
  UPDRAFT: 'Thermal & canyon updrafts',
  MUSHROOM: 'Bouncy jungle mushrooms',
  POWDER: 'Deep snow powder drifts',
  SCREE: 'Loose alpine scree slopes',
  STORM: 'Storm cloud',
  ICE: 'Ice terrain',
  WIND: 'Alpine crosswinds',
  GOAT: 'Mountain goats',
  BEEHIVE: 'Beehives',
  ENERGY: 'Faith',
  'POWERS.earth': 'Power: raise earth',
  'POWERS.gust': 'Power: gust of wind',
  'POWERS.boulder': 'Power: boulder from the sky',
  'POWERS.nimbus': 'Power: Nimbus Cloud',
  'POWERS.tether': 'Power: Halo Tether',
  'POWERS.chrono': 'Power: Chrono Bubble',
  SHRINES: 'Shrines (checkpoints)',
  RAGDOLL: 'Deaths and ragdoll',
  CHALLENGE: 'Challenge modifiers',
  FEATHER: 'Feather Landings',
  SPRINT: 'Sunset Sprint',
  SKILL: 'Skill rewards',
  SYNERGY: 'Synergy rewards',
  WORLD_RULES: 'World rules',
  REVIEW: 'Performance review',
  COOP: 'Committee of Gods (Co-Op)',
  AUDITOR_SHIFT: "The Auditor's Shift (1v1 PvP)",
  FRIEND_MODE: 'Keep Your Friend Alive (1v1 PvP)',
  DOUBLE_BOOKING: 'Double Booking (2P Race)',
};

/** Parse stored tuning defensively: storage may hold null, primitives, arrays or malformed JSON. */
export function parseSavedTuning(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const saved: Record<string, number> = {};
    for (const [path, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value)) saved[path] = value;
    }
    return saved;
  } catch {
    return {};
  }
}

export function writeSavedTuning(saved: Record<string, number>) {
  try {
    localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Tuning still applies for this session when storage is unavailable or full.
  }
}

export function clearSavedTuning() {
  try {
    localStorage.removeItem(TUNING_STORAGE_KEY);
  } catch {
    // Ignore storage errors when storage is unavailable.
  }
}

function loadSaved(): Record<string, number> {
  try {
    return parseSavedTuning(localStorage.getItem(TUNING_STORAGE_KEY));
  } catch {
    return {};
  }
}

/** Apply tuning saved in this browser. Call before the first Sim is created. */
export function applySavedTuning() {
  const saved = loadSaved();
  for (const [path, obj, key] of KNOBS) {
    if (typeof saved[path] === 'number' && Number.isFinite(saved[path])) obj[key] = saved[path];
  }
}

interface Row {
  el: HTMLElement;
  slider: HTMLInputElement;
  num: HTMLInputElement;
  search: string;
  obj: Record<string, number>;
  key: string;
}

export class TunePanel {
  private root: HTMLElement;
  private tab: HTMLElement;
  private status: HTMLElement;
  private out: HTMLTextAreaElement;
  private rows = new Map<string, Row>();

  /** The game area, squeezed to make room for the panel so it doesn't hide what's uphill. */
  private game: HTMLElement;

  constructor(game: HTMLElement, onRestart: () => void) {
    this.game = game;
    this.root = el('div', 'tune', document.body);
    this.tab = el('button', 'tune-tab', document.body);
    this.tab.textContent = 'Tuning';
    this.tab.onclick = () => this.show(true);

    const head = el('div', 'tune-head', this.root);
    el('div', 'tune-title', head).textContent = 'Tuning';
    const hide = el('button', 'tune-x', head);
    hide.textContent = '×';
    hide.title = 'Hide';
    hide.onclick = () => this.show(false);
    el('div', 'tune-note', this.root).textContent =
      'Drag to change the game live. Saved in this browser. Sizes apply when you restart (R). ' +
      'When it feels right, copy your changes and paste them to an agent to make them permanent.';

    const buttons = el('div', 'tune-buttons', this.root);
    button(buttons, 'Copy changes', () => this.copy());
    button(buttons, 'Restart run', onRestart);
    button(buttons, 'Reset all', () => {
      if (confirm('Put every number back to the default?')) this.resetAll();
    });
    this.status = el('div', 'tune-status', this.root);
    this.out = el('textarea', 'tune-out', this.root) as HTMLTextAreaElement;
    this.out.readOnly = true;

    const filter = el('input', 'tune-filter', this.root) as HTMLInputElement;
    filter.placeholder = 'Search… (e.g. bear, drown, faith)';
    filter.oninput = () => this.filter(filter.value);

    let section: HTMLElement | null = null;
    let sectionKey = '';
    for (const [path, obj, key] of KNOBS) {
      const prefix = path.slice(0, path.lastIndexOf('.'));
      if (prefix !== sectionKey) {
        sectionKey = prefix;
        const det = el('details', 'tune-section', this.root) as HTMLDetailsElement;
        det.open = prefix === 'GARY';
        el('summary', '', det).textContent = SECTION_TITLES[prefix] ?? prefix;
        section = det;
      }
      this.addRow(section!, path, obj, key);
    }
    this.refreshStatus();
    this.show(true);
  }

  private addRow(parent: HTMLElement, path: string, obj: Record<string, number>, key: string) {
    const def = DEFAULTS.get(path)!;
    const doc = DOCS.get(path);
    const { min, max, step } = rangeFor(def, doc?.min, doc?.max);
    const row = el('div', 'tune-row', parent);
    const top = el('div', 'tune-row-top', row);
    el('span', 'tune-label', top).textContent = label(key);
    const reset = el('button', 'tune-reset', top);
    reset.textContent = '↺';
    reset.title = `Back to ${def}`;
    if (doc?.help) el('div', 'tune-help', row).textContent = doc.help;
    const controls = el('div', 'tune-controls', row);
    const slider = el('input', 'tune-slider', controls) as HTMLInputElement;
    slider.type = 'range';
    slider.min = String(Math.min(min, obj[key]));
    slider.max = String(Math.max(max, obj[key]));
    slider.step = String(step);
    const num = el('input', 'tune-num', controls) as HTMLInputElement;
    num.type = 'number';
    num.step = 'any';
    const r: Row = { el: row, slider, num, obj, key, search: `${path} ${label(key)} ${doc?.help ?? ''}`.toLowerCase() };
    this.rows.set(path, r);
    const set = (v: number) => {
      if (!Number.isFinite(v)) return;
      obj[key] = v;
      this.sync(path);
      this.persist();
    };
    slider.oninput = () => set(Number(slider.value));
    num.onchange = () => set(Number(num.value));
    reset.onclick = () => set(def);
    this.sync(path);
  }

  private sync(path: string) {
    const r = this.rows.get(path)!;
    const v = r.obj[r.key];
    r.slider.value = String(v);
    if (document.activeElement !== r.num) r.num.value = String(round(v));
    r.el.classList.toggle('changed', v !== DEFAULTS.get(path));
    this.refreshStatus();
  }

  private changes(): [string, number, number][] {
    const out: [string, number, number][] = [];
    for (const [path, obj, key] of KNOBS) {
      const def = DEFAULTS.get(path)!;
      if (obj[key] !== def) out.push([path, def, obj[key]]);
    }
    return out;
  }

  private persist() {
    const saved: Record<string, number> = {};
    for (const [path, , v] of this.changes()) saved[path] = v;
    writeSavedTuning(saved);
  }

  private refreshStatus() {
    const n = this.changes().length;
    this.status.textContent = n ? `${n} change${n === 1 ? '' : 's'} from the defaults` : 'No changes from the defaults';
  }

  private changesText() {
    const ch = this.changes();
    if (!ch.length) return 'No tuning changes.';
    const lines = ch.map(([path, from, to]) => {
      const help = DOCS.get(path)?.help;
      return `- ${path}: ${from} → ${round(to)}${help ? `   (${help})` : ''}`;
    });
    return `Please make these tuning changes permanent in src/sim/config.ts:\n${lines.join('\n')}`;
  }

  private copy() {
    const text = this.changesText();
    this.out.value = text;
    this.out.classList.add('show');
    this.out.select();
    navigator.clipboard?.writeText(text).then(
      () => (this.status.textContent = 'Copied! Paste it to an agent.'),
      () => (this.status.textContent = 'Select the text below and copy it.'),
    );
  }

  private resetAll() {
    for (const [path, obj, key] of KNOBS) {
      obj[key] = DEFAULTS.get(path)!;
      this.sync(path);
    }
    clearSavedTuning();
    this.out.classList.remove('show');
  }

  private filter(q: string) {
    const s = q.trim().toLowerCase();
    for (const r of this.rows.values()) r.el.style.display = !s || r.search.includes(s) ? '' : 'none';
    for (const d of this.root.querySelectorAll('details')) {
      const any = [...d.querySelectorAll<HTMLElement>('.tune-row')].some((row) => row.style.display !== 'none');
      d.style.display = any ? '' : 'none';
      if (s) d.open = any;
    }
  }

  /** Toggle the panel open/closed (used by the debug suite to load TunePanel in place). */
  toggle() {
    this.show(this.root.style.display === 'none');
  }

  private show(on: boolean) {
    this.root.style.display = on ? '' : 'none';
    this.tab.style.display = on ? 'none' : '';
    this.game.style.width = on ? `calc(100vw - ${PANEL_WIDTH}px)` : '';
    window.dispatchEvent(new Event('resize'));
  }
}

/** Slider range: from the comment's [min, max] if it has one, otherwise a guess around the default. */
export function rangeFor(def: number, min?: number, max?: number) {
  const lo = min ?? 0;
  const hi = max ?? (def === 0 ? 1 : Math.abs(def) * 3);
  const span = hi - lo;
  const ints = Number.isInteger(lo) && Number.isInteger(hi) && Number.isInteger(def);
  let step: number;
  if (ints && span >= 5000) step = 50;
  else if (ints && span >= 1000) step = 10;
  else if (ints && span >= 10) step = 1;
  else {
    const raw = span / 200;
    const p = 10 ** Math.floor(Math.log10(raw));
    step = raw / p >= 5 ? 5 * p : raw / p >= 2 ? 2 * p : p;
  }
  return { min: lo, max: hi, step };
}

/** walkSpeed -> "walk speed", noticeMs -> "notice (ms)". */
function label(key: string) {
  return key
    .replace(/Ms$/, ' (ms)')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
}

function round(v: number) {
  return Math.round(v * 10000) / 10000;
}

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.appendChild(e);
  return e;
}

function button(parent: HTMLElement, text: string, onclick: () => void) {
  const b = el('button', 'tune-btn', parent);
  b.textContent = text;
  b.onclick = onclick;
  return b;
}
