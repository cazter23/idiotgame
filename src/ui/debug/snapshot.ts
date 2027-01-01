import type { StoryDirector } from '../../cinematics/director';
import type { Renderer } from '../../render/renderer';
import type { GarySkinId } from '../../sim/citations';
import type { DeathKind } from '../../sim/gary';
import type { GameMode } from '../../sim/level';
import type { Sim } from '../../sim/sim';
import type { CareerStore } from '../career-store';
import type { CeremonyPreviewPreset } from '../promotion-ceremony';

export interface DebugToolsOptions {
  container: HTMLElement;
  getSim: () => Sim;
  getRenderer: () => Renderer;
  /** Called on every cheat/action/clock/time/warp change so the run record is tainted. */
  taint: () => void;
  isKeybindCapturing: () => boolean;
  canDrawOverlay?: () => boolean;
  getTimeScale: () => TimeScale;
  setTimeScale: (scale: TimeScale) => void;
  isFrozen: () => boolean;
  setFrozen: (frozen: boolean) => void;
  stepOneTick: () => void;
  selectLevel: (levelId: string) => void;
  selectMode: (mode: GameMode, official: boolean) => void;
  openTune: () => void;
  clearRecords: () => void;
  career?: CareerStore;
  previewPromotion?: (preset: CeremonyPreviewPreset, reducedMotion: boolean) => void;
  storyDirector?: StoryDirector;
  previewStory?: (opts: {
    filmId: string;
    skinOverride: GarySkinId | null;
    reducedMotion: boolean;
    startScene?: number;
  }) => Promise<boolean> | boolean;
}

export function copyDebugSnapshot(sim: Sim, onStatus: (text: string) => void): void {
  const text = JSON.stringify(buildDebugSnapshot(sim), null, 2);
  let clip: Clipboard | undefined;
  try {
    clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  } catch {
    clip = undefined;
  }
  if (clip?.writeText) {
    void clip.writeText(text).then(
      () => onStatus('Snapshot copied to clipboard'),
      () => onStatus('Clipboard unavailable'),
    );
  } else {
    onStatus('Clipboard unavailable');
  }
}

export type TimeScale = 0.25 | 0.5 | 1 | 2 | 4;
export const TIME_SCALES: readonly TimeScale[] = [0.25, 0.5, 1, 2, 4];

export const DEATH_KINDS: readonly DeathKind[] = [
  'splat',
  'drowned',
  'mauled',
  'spiked',
  'flattened',
  'snowballed',
  'smitten',
  'flung',
  'zapped',
  'stung',
  'toasted',
  'chomped',
  'quicksunk',
  'scorched',
  'gonged',
  'stamped',
  'flared',
  'returned',
];

export type ClockKey = 'zero' | 'deity' | 'gold' | 'silver' | 'bronze' | 'dusk';
export const CLOCK_OPTIONS: readonly [ClockKey, string][] = [
  ['zero', '0:00'],
  ['deity', 'Deity'],
  ['gold', 'Gold'],
  ['silver', 'Silver'],
  ['bronze', 'Bronze'],
  ['dusk', 'Dusk'],
];

export const HOTKEYS: readonly [string, string][] = [
  ['` / F2', 'Toggle debug drawer'],
  ['Alt+Click', 'Teleport Gary to canvas point'],
  ['[ / ]', 'Previous / next set-piece bookmark'],
  ['- / =', 'Decrease / increase time scale'],
  ['\\', 'Freeze / unfreeze simulation'],
  ['Shift+\\ / .', 'Single-step one 60 Hz tick while frozen'],
  ['G', 'Toggle Invincible Gary'],
  ['I', 'Toggle Infinite Faith'],
  ['H', 'Toggle Ignore Hazard Lures'],
  ['Z', 'Cycle Zeal 0% → 50% → 100% (Sprint)'],
  ['B', 'Spawn rolling boulder uphill'],
  ['E', 'Electrify nearest / raise pillar'],
  ['L', 'Drop Gary from height (+260 px)'],
  ['T', 'Trigger miracle / build shrine'],
  ['K', 'Kill Gary with selected DeathKind'],
  ['0', 'Instant summit win'],
  ['V', 'Toggle physics & radii overlay'],
];

export const HAZARD_COLORS: Record<string, string> = {
  pond: '#6fe4ff',
  bear: '#ffb25c',
  goat: '#d6a4ff',
  beehive: '#ffd84a',
  chasm: '#ff6b6b',
  boulder: '#ffc84a',
  storm: '#c69cff',
};

export interface DebugSnapshot {
  levelId: string;
  mode: GameMode;
  seed: number;
  nowMs: number;
  x: number;
  y: number;
  altitude: number;
  state: string;
  zeal: number;
  modifiers: Readonly<Record<string, boolean | undefined>>;
  debug: { invincible: boolean; infiniteFaith: boolean; ignoreLures: boolean };
}

export function buildDebugSnapshot(sim: Sim): DebugSnapshot {
  return {
    levelId: sim.level.id,
    mode: sim.mode,
    seed: sim.seed,
    nowMs: Math.round(sim.now),
    x: Math.round(sim.gary.x * 10) / 10,
    y: Math.round(sim.gary.y * 10) / 10,
    altitude: Math.round(sim.altitude * 10) / 10,
    state: sim.gary.state,
    zeal: Math.round(sim.zeal * 1000) / 1000,
    modifiers: { ...sim.modifiers },
    debug: {
      invincible: sim.debug.invincible,
      infiniteFaith: sim.debug.infiniteFaith,
      ignoreLures: sim.debug.ignoreLures,
    },
  };
}

export function modeKey(sim: Sim): 'casual' | 'sprint-official' | 'sprint-practice' {
  if (sim.mode !== 'sprint') return 'casual';
  return sim.modifiers.ironGary ? 'sprint-official' : 'sprint-practice';
}

export function clockTitle(
  key: ClockKey,
  targets: { deitySeconds: number; goldSeconds: number; silverSeconds: number; bronzeSeconds: number },
): string {
  switch (key) {
    case 'zero':
      return 'Jump to 0:00.00';
    case 'deity':
      return `Deity threshold · ${targets.deitySeconds}s`;
    case 'gold':
      return `Gold threshold · ${targets.goldSeconds}s`;
    case 'silver':
      return `Silver threshold · ${targets.silverSeconds}s`;
    case 'bronze':
      return `Bronze threshold · ${targets.bronzeSeconds}s`;
    case 'dusk':
      return `Full dusk · ${targets.bronzeSeconds + 20}s`;
  }
}

export function formatSeconds(ms: number) {
  return `${(ms / 1000).toFixed(2)}s`;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as {
    tagName?: string;
    isContentEditable?: boolean;
    matches?: (selector: string) => boolean;
  };
  if (node.isContentEditable) return true;
  const tag = node.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) return true;
  if (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement) return true;
  if (typeof node.matches === 'function') {
    try {
      if (node.matches('input, textarea, select, [contenteditable="true"]')) return true;
    } catch {
      // Ignore selector errors from unusual fake/browser nodes.
    }
  }
  return false;
}
