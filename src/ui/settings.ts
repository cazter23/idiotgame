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
export type GamepadScheme = 'twinstick' | 'trigger' | 'southpaw' | 'custom';
export type GamepadAction = 'spot1' | 'spot2' | 'snap' | 'restart' | 'pause' | 'requisition';
export type GamepadBindings = Record<GamepadAction, number>;
export type HapticsLevel = 'off' | 'low' | 'normal';
export type AimAssistLevel = 'off' | 'light' | 'strong';
export type ClimbSpeed = 1 | 0.85 | 0.7;

export const FOCUS_MODE_MIN_SECONDS = 10;
export const FOCUS_MODE_MAX_SECONDS = 3600;
export const FOCUS_MODE_DEFAULT_SECONDS = 60;
export const GAMEPAD_CURSOR_SPEED_MIN = 0.4;
export const GAMEPAD_CURSOR_SPEED_MAX = 2.0;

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
  focusMode: boolean;
  focusModeSeconds: number;
  filmMode: FilmPlaybackMode;
  swapMousePowers: boolean;
  sprintGhost: boolean;
  touchHandedness: TouchHandedness;
  keybinds: Keybinds;
  gamepadScheme: GamepadScheme;
  gamepadBindings: GamepadBindings;
  gamepadCursorSpeed: number;
  gamepadAimAssist: AimAssistLevel;
  haptics: HapticsLevel;
  reduceFlashes: boolean;
  highContrast: boolean;
  colorblindSafe: boolean;
  largeText: boolean;
  soundCaptions: boolean;
  climbSpeed: ClimbSpeed;
}

export const DEFAULT_KEYBINDS: Readonly<Keybinds> = {
  earth: 'q',
  boulder: 'f',
  restart: 'r',
  pause: 'p',
  mute: 'm',
};

/** Standard Web Gamepad button indices (Xbox/PS/Switch standard mapping). */
export const DEFAULT_GAMEPAD_BINDINGS: Readonly<GamepadBindings> = {
  spot1: 4,       // LB / L1
  spot2: 5,       // RB / R1
  snap: 6,        // LT / L2
  restart: 3,     // Y / Triangle
  pause: 9,       // Start / Options
  requisition: 8, // View / Share
};

const GAMEPAD_BUTTON_LABELS: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'View',
  9: 'Start',
  10: 'L3',
  11: 'R3',
  12: '↑',
  13: '↓',
  14: '←',
  15: '→',
};

export function formatGamepadButton(index: number): string {
  return GAMEPAD_BUTTON_LABELS[index] ?? `B${index}`;
}

export function gamepadPresetBindings(scheme: Exclude<GamepadScheme, 'custom'>): GamepadBindings {
  if (scheme === 'trigger') {
    return { ...DEFAULT_GAMEPAD_BINDINGS };
  }
  return { ...DEFAULT_GAMEPAD_BINDINGS };
}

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
    focusMode: false,
    focusModeSeconds: FOCUS_MODE_DEFAULT_SECONDS,
    filmMode: 'skip',
    swapMousePowers: false,
    sprintGhost: true,
    touchHandedness: 'right',
    keybinds: { ...DEFAULT_KEYBINDS },
    gamepadScheme: 'twinstick',
    gamepadBindings: { ...DEFAULT_GAMEPAD_BINDINGS },
    gamepadCursorSpeed: 1,
    gamepadAimAssist: 'light',
    haptics: prefersReducedMotion ? 'off' : 'normal',
    reduceFlashes: prefersReducedMotion,
    highContrast: false,
    colorblindSafe: false,
    largeText: false,
    soundCaptions: false,
    climbSpeed: 1,
  };
}

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

export function clampFocusModeSeconds(value: unknown, fallback = FOCUS_MODE_DEFAULT_SECONDS): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(FOCUS_MODE_MAX_SECONDS, Math.max(FOCUS_MODE_MIN_SECONDS, Math.round(value)));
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

function readGamepadScheme(value: unknown, fallback: GamepadScheme): GamepadScheme {
  return value === 'twinstick' || value === 'trigger' || value === 'southpaw' || value === 'custom' ? value : fallback;
}

function readHapticsLevel(value: unknown, fallback: HapticsLevel): HapticsLevel {
  return value === 'off' || value === 'low' || value === 'normal' ? value : fallback;
}

function readAimAssistLevel(value: unknown, fallback: AimAssistLevel): AimAssistLevel {
  return value === 'off' || value === 'light' || value === 'strong' ? value : fallback;
}

export function readClimbSpeed(value: unknown, fallback: ClimbSpeed = 1): ClimbSpeed {
  return value === 1 || value === 0.85 || value === 0.7 ? value : fallback;
}

/**
 * Effective Casual-climb speed scale. Sprint, cinematics and the editor always run at 1
 * so leaderboards, PB ghosts and authored timing stay fair and deterministic.
 */
export function effectiveClimbSpeed(
  settings: { climbSpeed?: unknown } | null | undefined,
  opts: { mode?: string | null; blocked?: boolean } = {},
): ClimbSpeed {
  if (opts.mode === 'sprint' || opts.blocked) return 1;
  return readClimbSpeed(settings?.climbSpeed, 1);
}

export function clampGamepadCursorSpeed(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(GAMEPAD_CURSOR_SPEED_MAX, Math.max(GAMEPAD_CURSOR_SPEED_MIN, value)) * 20) / 20;
}

/** Normalizes a KeyboardEvent.key into a storable keybind string, or null if reserved/unsupported. */
export function normalizeKeybind(rawKey: string): string | null {
  if (typeof rawKey !== 'string' || !rawKey) return null;
  const key = rawKey === ' ' ? ' ' : rawKey.toLowerCase();
  if (RESERVED_KEYS.has(key)) return null;
  if (key.length > 16) return null;
  if (/[&<>"'\u0000-\u001f\u007f]/.test(key)) return null;
  if (key.length > 1 && !/^[a-z0-9]+$/.test(key)) return null;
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
    const savedGp = saved.gamepadBindings && typeof saved.gamepadBindings === 'object' ? saved.gamepadBindings : {};
    const gamepadBindings: GamepadBindings = { ...base.gamepadBindings };
    for (const action of Object.keys(DEFAULT_GAMEPAD_BINDINGS) as GamepadAction[]) {
      const candidate = (savedGp as Record<string, unknown>)[action];
      if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 0 && candidate <= 16) {
        gamepadBindings[action] = candidate;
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
      focusMode: readBool(saved.focusMode, base.focusMode),
      focusModeSeconds: clampFocusModeSeconds(saved.focusModeSeconds, base.focusModeSeconds),
      filmMode: readFilmMode(saved.filmMode, base.filmMode),
      swapMousePowers: readBool(saved.swapMousePowers, base.swapMousePowers),
      sprintGhost: readBool(saved.sprintGhost, base.sprintGhost),
      touchHandedness: readHandedness(saved.touchHandedness, base.touchHandedness),
      keybinds,
      gamepadScheme: readGamepadScheme(saved.gamepadScheme, base.gamepadScheme),
      gamepadBindings,
      gamepadCursorSpeed: clampGamepadCursorSpeed(saved.gamepadCursorSpeed, base.gamepadCursorSpeed),
      gamepadAimAssist: readAimAssistLevel(saved.gamepadAimAssist, base.gamepadAimAssist),
      haptics: readHapticsLevel(saved.haptics, base.haptics),
      reduceFlashes: readBool(saved.reduceFlashes, base.reduceFlashes),
      highContrast: readBool(saved.highContrast, base.highContrast),
      colorblindSafe: readBool(saved.colorblindSafe, base.colorblindSafe),
      largeText: readBool(saved.largeText, base.largeText),
      soundCaptions: readBool(saved.soundCaptions, base.soundCaptions),
      climbSpeed: readClimbSpeed(saved.climbSpeed, base.climbSpeed),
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

  update(patch: Partial<Omit<GameSettings, 'keybinds' | 'gamepadBindings'>>) {
    this.current = { ...this.current, ...patch };
    this.saveAndNotify();
  }

  setGamepadScheme(scheme: GamepadScheme) {
    if (scheme === 'custom') {
      this.current = { ...this.current, gamepadScheme: 'custom' };
    } else {
      this.current = {
        ...this.current,
        gamepadScheme: scheme,
        gamepadBindings: gamepadPresetBindings(scheme),
      };
    }
    this.saveAndNotify();
  }

  setGamepadBinding(action: GamepadAction, buttonIndex: number): boolean {
    if (!Number.isInteger(buttonIndex) || buttonIndex < 0 || buttonIndex > 16) return false;
    const next: GamepadBindings = { ...this.current.gamepadBindings };
    const prev = next[action];
    for (const other of Object.keys(next) as GamepadAction[]) {
      if (other !== action && next[other] === buttonIndex) {
        next[other] = prev;
      }
    }
    next[action] = buttonIndex;
    this.current = { ...this.current, gamepadScheme: 'custom', gamepadBindings: next };
    this.saveAndNotify();
    return true;
  }

  setKeybinds(keybinds: Keybinds, swapMousePowers?: boolean) {
    this.current = {
      ...this.current,
      keybinds: { ...keybinds },
      ...(swapMousePowers !== undefined ? { swapMousePowers } : {}),
    };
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
