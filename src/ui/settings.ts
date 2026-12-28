import { MIX } from '../audio/config';

export const SETTINGS_STORAGE_KEY = 'keep-gary-alive:settings';
const LEGACY_AUDIO_KEY = 'keep-gary-alive:audio';
const LEGACY_SHAKE_KEY = 'keep-gary-alive:screen-shake';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type PerformanceOverlayMode = 'off' | 'compact' | 'detailed';
export type TouchHandedness = 'right' | 'left';
export type FilmPlaybackMode = 'once' | 'always' | 'skip';
export type KeybindAction = 'earth' | 'boulder' | 'restart' | 'pause' | 'mute';
export type Keybinds = Record<KeybindAction, string>;

export interface GameSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  screenShake: boolean;
  cartoonSplats: boolean;
  reducedMotion: boolean;
  performanceOverlay: PerformanceOverlayMode;
  dangerLines: boolean;
  aimReticle: boolean;
  hudControls: boolean;
  autoPause: boolean;
  filmMode: FilmPlaybackMode;
  swapMousePowers: boolean;
  sprintGhost: boolean;
  touchHandedness: TouchHandedness;
  keybinds: Keybinds;
}

export const DEFAULT_KEYBINDS: Readonly<Keybinds> = {
  earth: 'q',
  boulder: 'f',
  restart: 'r',
  pause: 'p',
  mute: 'm',
};

const RESERVED_KEYS = new Set([
  'escape',
  'tab',
  'shift',
  'control',
  'alt',
  'meta',
  'capslock',
  'enter',
  'dead',
  'unidentified',
]);

export function defaultSettings(prefersReducedMotion = false): GameSettings {
  return {
    masterVolume: MIX.defaultVolume,
    musicVolume: 1,
    sfxVolume: 1,
    voiceVolume: 1,
    muted: false,
    graphicsQuality: 'high',
    screenShake: !prefersReducedMotion,
    cartoonSplats: true,
    reducedMotion: prefersReducedMotion,
    performanceOverlay: 'off',
    dangerLines: true,
    aimReticle: true,
    hudControls: true,
    autoPause: true,
    filmMode: 'skip',
    swapMousePowers: false,
    sprintGhost: true,
    touchHandedness: 'right',
    keybinds: { ...DEFAULT_KEYBINDS },
  };
}

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

function readBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readQuality(value: unknown, fallback: GraphicsQuality): GraphicsQuality {
  return value === 'low' || value === 'medium' || value === 'high' ? value : fallback;
}

function readOverlayMode(value: unknown, legacyShowFps: unknown, fallback: PerformanceOverlayMode): PerformanceOverlayMode {
  if (value === 'off' || value === 'compact' || value === 'detailed') return value;
  if (legacyShowFps === true) return 'compact';
  if (legacyShowFps === false) return 'off';
  return fallback;
}

function readHandedness(value: unknown, fallback: TouchHandedness): TouchHandedness {
  return value === 'left' || value === 'right' ? value : fallback;
}

function readFilmMode(value: unknown, fallback: FilmPlaybackMode): FilmPlaybackMode {
  return value === 'once' || value === 'always' || value === 'skip' ? value : fallback;
}

/** Normalizes a KeyboardEvent.key into a storable keybind string, or null if reserved/unsupported. */
export function normalizeKeybind(rawKey: string): string | null {
  if (!rawKey) return null;
  const key = rawKey === ' ' ? ' ' : rawKey.toLowerCase();
  if (RESERVED_KEYS.has(key)) return null;
  if (key.length > 16) return null;
  return key;
}

/** Human-readable short label for a stored keybind. */
export function formatKeyLabel(key: string): string {
  if (key === ' ') return 'Space';
  if (key === 'arrowup') return '↑';
  if (key === 'arrowdown') return '↓';
  if (key === 'arrowleft') return '←';
  if (key === 'arrowright') return '→';
  if (key === 'backspace') return 'Bksp';
  if (key === 'delete') return 'Del';
  if (key.length === 1) return key.toUpperCase();
  return key[0].toUpperCase() + key.slice(1);
}

/**
 * Parses saved settings JSON, migrating legacy audio and screen-shake keys when no unified settings exist yet.
 */
export function parseSettings(
  raw: string | null,
  prefersReducedMotion = false,
  legacyAudioRaw: string | null = null,
  legacyShakeRaw: string | null = null,
): GameSettings {
  const base = defaultSettings(prefersReducedMotion);

  if (raw === null) {
    if (legacyAudioRaw) {
      try {
        const legacy = JSON.parse(legacyAudioRaw) as { volume?: unknown; muted?: unknown } | null;
        if (legacy && typeof legacy === 'object') {
          base.masterVolume = clampUnit(legacy.volume, base.masterVolume);
          base.muted = legacy.muted === true;
        }
      } catch {
        // Ignore malformed legacy audio settings.
      }
    }
    if (legacyShakeRaw !== null) {
      base.screenShake = legacyShakeRaw !== 'off';
    }
    return base;
  }

  try {
    const saved = JSON.parse(raw) as (Partial<GameSettings> & { showFps?: unknown }) | null;
    if (!saved || typeof saved !== 'object') return base;
    const savedKeys = saved.keybinds && typeof saved.keybinds === 'object' ? saved.keybinds : {};
    const keybinds: Keybinds = { ...base.keybinds };
    for (const action of Object.keys(DEFAULT_KEYBINDS) as KeybindAction[]) {
      const candidate = (savedKeys as Record<string, unknown>)[action];
      if (typeof candidate === 'string') {
        const normalized = normalizeKeybind(candidate);
        if (normalized) keybinds[action] = normalized;
      }
    }
    return {
      masterVolume: clampUnit(saved.masterVolume, base.masterVolume),
      musicVolume: clampUnit(saved.musicVolume, base.musicVolume),
      sfxVolume: clampUnit(saved.sfxVolume, base.sfxVolume),
      voiceVolume: clampUnit(saved.voiceVolume, base.voiceVolume),
      muted: readBool(saved.muted, base.muted),
      graphicsQuality: readQuality(saved.graphicsQuality, base.graphicsQuality),
      screenShake: readBool(saved.screenShake, base.screenShake),
      cartoonSplats: readBool(saved.cartoonSplats, base.cartoonSplats),
      reducedMotion: readBool(saved.reducedMotion, base.reducedMotion),
      performanceOverlay: readOverlayMode(saved.performanceOverlay, saved.showFps, base.performanceOverlay),
      dangerLines: readBool(saved.dangerLines, base.dangerLines),
      aimReticle: readBool(saved.aimReticle, base.aimReticle),
      hudControls: readBool(saved.hudControls, base.hudControls),
      autoPause: readBool(saved.autoPause, base.autoPause),
      filmMode: readFilmMode(saved.filmMode, base.filmMode),
      swapMousePowers: readBool(saved.swapMousePowers, base.swapMousePowers),
      sprintGhost: readBool(saved.sprintGhost, base.sprintGhost),
      touchHandedness: readHandedness(saved.touchHandedness, base.touchHandedness),
      keybinds,
    };
  } catch {
    return base;
  }
}

type SettingsListener = (settings: Readonly<GameSettings>) => void;

/** Reactive localStorage-backed settings store shared across audio, renderer, HUD, input and menus. */
export class SettingsStore {
  private current: GameSettings;
  private listeners = new Set<SettingsListener>();

  constructor(private prefersReducedMotion = false) {
    this.current = this.load();
  }

  get value(): Readonly<GameSettings> {
    return this.current;
  }

  subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => this.listeners.delete(listener);
  }

  update(patch: Partial<Omit<GameSettings, 'keybinds'>>) {
    this.current = { ...this.current, ...patch };
    this.saveAndNotify();
  }

  setKeybind(action: KeybindAction, rawKey: string): boolean {
    const key = normalizeKeybind(rawKey);
    if (!key) return false;
    const next: Keybinds = { ...this.current.keybinds };
    const prev = next[action];
    // If another action already uses this key, swap them so no action becomes unbound.
    for (const other of Object.keys(next) as KeybindAction[]) {
      if (other !== action && next[other] === key) {
        next[other] = prev;
      }
    }
    next[action] = key;
    this.current = { ...this.current, keybinds: next };
    this.saveAndNotify();
    return true;
  }

  toggleMute() {
    this.update({ muted: !this.current.muted });
  }

  reset() {
    this.current = defaultSettings(this.prefersReducedMotion);
    this.saveAndNotify();
  }

  private load(): GameSettings {
    try {
      return parseSettings(
        localStorage.getItem(SETTINGS_STORAGE_KEY),
        this.prefersReducedMotion,
        localStorage.getItem(LEGACY_AUDIO_KEY),
        localStorage.getItem(LEGACY_SHAKE_KEY),
      );
    } catch {
      return defaultSettings(this.prefersReducedMotion);
    }
  }

  private saveAndNotify() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Keep the settings active for this session when storage is unavailable.
    }
    for (const listener of this.listeners) listener(this.current);
  }
}
