import { renderGamepadDiagram, renderKeyboardMouseDiagram } from './control-diagrams';
import { POWER_META, touchShortcutHelp } from './power-meta';
import {
  clampFocusModeSeconds,
  clampGamepadCursorSpeed,
  DEFAULT_KEYBINDS,
  FOCUS_MODE_MAX_SECONDS,
  FOCUS_MODE_MIN_SECONDS,
  formatGamepadButton,
  formatKeyLabel,
  GAMEPAD_CURSOR_SPEED_MAX,
  GAMEPAD_CURSOR_SPEED_MIN,
  type AimAssistLevel,
  type ClimbSpeed,
  type FilmPlaybackMode,
  type GamepadAction,
  type GamepadScheme,
  type GameSettings,
  type GraphicsQuality,
  type HapticsLevel,
  type KeybindAction,
  type PerformanceOverlayMode,
  type SettingsStore,
  type TouchHandedness,
} from './settings';

type SettingsTab = 'gameplay' | 'controls' | 'audio' | 'visuals' | 'accessibility' | 'system';
type ControlsDevice = 'gamepad' | 'kbm' | 'touch';

const TABS: readonly [SettingsTab, string][] = [
  ['gameplay', 'Gameplay'],
  ['controls', 'Controls'],
  ['audio', 'Audio'],
  ['visuals', 'Visuals'],
  ['accessibility', 'Accessibility'],
  ['system', 'System'],
];

const TAB_ICONS: Record<SettingsTab, string> = {
  gameplay: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M3.4 14V2.4"/><path d="M3.4 3h8.2l-2 2.6 2 2.6H3.4" fill="var(--gold)"/></svg>`,
  controls: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<rect x="1.8" y="4.4" width="12.4" height="8.2" rx="2.2" fill="var(--paper)"/>` +
    `<path d="M4.6 8.2h2.2M5.7 7.1v2.2M10.4 7.5h.01M11.8 8.9h.01"/></svg>`,
  audio: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M2.2 6.2h2.2L7.4 3.4v9.2L4.4 9.8H2.2z" fill="var(--paper)"/>` +
    `<path d="M10 5.4a3.6 3.6 0 0 1 0 5.2M12.1 3.6a6 6 0 0 1 0 8.8"/></svg>`,
  visuals: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<circle cx="8" cy="8" r="3" fill="var(--gold)"/>` +
    `<path d="M8 1.4v1.8M8 12.8v1.8M1.4 8h1.8M12.8 8h1.8M3.3 3.3l1.3 1.3M11.4 11.4l1.3 1.3M12.7 3.3l-1.3 1.3M4.6 11.4l-1.3 1.3"/></svg>`,
  accessibility: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<circle cx="8" cy="3.1" r="1.6" fill="var(--gold)"/>` +
    `<path d="M2.4 5.6c1.8.5 3.7.8 5.6.8s3.8-.3 5.6-.8M8 6.4v3.2M8 9.6 5.4 14M8 9.6 10.6 14"/></svg>`,
  system: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<circle cx="8" cy="8" r="2.3" fill="var(--gold)"/>` +
    `<path d="M8 1.8v1.5M8 12.7v1.5M1.8 8h1.5M12.7 8h1.5M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1"/></svg>`,
};

const QUALITY_DESCRIPTIONS: Record<GraphicsQuality, string> = {
  low: 'No shadows, 1× res, no flurries',
  medium: 'Medium shadows, up to 1.5× res',
  high: 'Sharp shadows, full res & flurries',
};

const OVERLAY_DESCRIPTIONS: Record<PerformanceOverlayMode, string> = {
  off: 'Hidden during play',
  compact: 'Corner FPS pill & frame graph',
  detailed: 'Adds 1% low, worst frame & GPU stats',
};

const FILM_MODE_DESCRIPTIONS: Record<FilmPlaybackMode, string> = {
  once: 'Play each story film on first visit (replayable in Archives)',
  always: 'Replay story films on fresh climbs (skipped on quick restarts)',
  skip: 'Skip story films during climbs (always replayable in Archives)',
};

const GAMEPAD_SCHEME_DESCRIPTIONS: Record<GamepadScheme, string> = {
  twinstick: 'Left Stick aims · Right Stick aims & fires Gust · LB / RB cast spot powers',
  trigger: 'Left Stick aims · Hold RT + Left Stick drags Gust · LB / RB cast spot powers',
  southpaw: 'Right Stick aims · Left Stick aims & fires Gust · LB / RB cast spot powers',
  custom: 'Custom button mapping active — click any action below to rebind',
};

const POWER_KEYBINDS: readonly [KeybindAction, string][] = [
  ['earth', 'Spot Power 1'],
  ['boulder', 'Spot Power 2'],
];

const KEYBIND_LABELS: readonly [KeybindAction, string][] = [
  ...POWER_KEYBINDS,
  ['restart', 'Restart climb'],
  ['pause', 'Quick pause'],
  ['mute', 'Mute audio'],
];

const GAMEPAD_BIND_LABELS: readonly [GamepadAction, string][] = [
  ['spot1', 'Spot Power 1'],
  ['spot2', 'Spot Power 2'],
  ['snap', 'Snap to Gary'],
  ['restart', 'Restart climb'],
  ['pause', 'Pause'],
  ['requisition', 'Requisition Desk'],
];

interface SettingsPanelOptions {
  parent: HTMLElement;
  store: SettingsStore;
  isTouch: boolean;
  onBack: () => void;
  onClearBests: () => void;
  onResetCareer?: () => void;
  onCaptureGamepad?: (cb: ((buttonIndex: number) => void) | null) => void;
  onCue: () => void;
}

/** Tabbed Heaven HR settings panel (Gameplay, Controls, Audio, Visuals, Accessibility, System). */
export class SettingsPanel {
  readonly backButton: HTMLButtonElement;
  private activeTab: SettingsTab = 'gameplay';
  private activeDevice: ControlsDevice = 'kbm';
  private tabButtons = new Map<SettingsTab, HTMLButtonElement>();
  private tabPanels = new Map<SettingsTab, HTMLElement>();
  private capturing: KeybindAction | null = null;
  private capturingGamepad: GamepadAction | null = null;
  private confirmClear = false;
  private confirmCareerReset = false;
  private clearBtn?: HTMLButtonElement;
  private careerResetBtn?: HTMLButtonElement;
  private clearTimer?: number;
  private careerResetTimer?: number;
  private resetTimer?: number;
  private syncers: Array<(s: Readonly<GameSettings>) => void> = [];

  constructor(private opts: SettingsPanelOptions) {
    const { parent, store, isTouch, onBack, onClearBests, onCue } = opts;
    this.activeDevice = isTouch ? 'touch' : 'kbm';

    const tablist = el('div', 'settings-tabs', parent);
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-orientation', 'vertical');
    tablist.setAttribute('aria-label', 'Settings categories');

    const body = el('div', 'settings-body', parent);

    for (const [id, label] of TABS) {
      const tab = el('button', 'settings-tab', tablist);
      tab.type = 'button';
      tab.id = `settings-tab-${id}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', `settings-panel-${id}`);
      tab.innerHTML = `<span class="settings-tab-icon" aria-hidden="true">${TAB_ICONS[id]}</span><span>${label}</span>`;
      tab.addEventListener('click', () => {
        if (this.activeTab !== id) {
          onCue();
          this.selectTab(id);
        }
      });
      tab.addEventListener('keydown', (event) => {
        const key = event.key.toLowerCase();
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        // Vertical tablist: up/down cycles tabs; right/D stays free for spatial nav into settings controls.
        if (!['arrowup', 'arrowdown', 'w', 's'].includes(key)) return;
        event.preventDefault();
        const forward = key === 'arrowdown' || key === 's';
        const idx = TABS.findIndex(([t]) => t === id);
        const next = TABS[(idx + (forward ? 1 : TABS.length - 1)) % TABS.length][0];
        onCue();
        this.selectTab(next);
        this.tabButtons.get(next)?.focus();
      });
      this.tabButtons.set(id, tab);

      const panel = el('div', 'settings-panel', body);
      panel.id = `settings-panel-${id}`;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      this.tabPanels.set(id, panel);
    }

    this.buildGameplayTab(this.tabPanels.get('gameplay')!, store, isTouch);
    this.buildControlsTab(this.tabPanels.get('controls')!, store, isTouch);
    this.buildAudioTab(this.tabPanels.get('audio')!, store, isTouch);
    this.buildVisualsTab(this.tabPanels.get('visuals')!, store);
    this.buildAccessibilityTab(this.tabPanels.get('accessibility')!, store);
    this.buildSystemTab(this.tabPanels.get('system')!, store, onClearBests);

    const actions = el('div', 'pause-buttons settings-actions', parent);
    const resetBtn = el('button', 'pause-action', actions);
    resetBtn.type = 'button';
    resetBtn.textContent = 'Reset defaults';
    resetBtn.addEventListener('click', () => {
      this.cancelCapture();
      store.reset();
      onCue();
      resetBtn.textContent = 'Defaults restored';
      window.clearTimeout(this.resetTimer);
      this.resetTimer = window.setTimeout(() => {
        resetBtn.textContent = 'Reset defaults';
      }, 1500);
    });

    this.backButton = el('button', 'pause-action primary', actions);
    this.backButton.type = 'button';
    this.backButton.textContent = 'Back';
    this.backButton.addEventListener('click', () => {
      this.cancelCapture();
      onBack();
    });

    window.addEventListener('keydown', (event) => this.onCaptureKey(event), true);
    store.subscribe((settings) => this.sync(settings));
    this.selectTab('gameplay');
  }

  get isCapturingKey() {
    return this.capturing !== null || this.capturingGamepad !== null;
  }

  onOpen() {
    this.cancelCapture();
    this.resetClearConfirm();
    this.resetCareerConfirm();
    this.sync(this.opts.store.value);
  }

  onClose() {
    this.cancelCapture();
    this.resetClearConfirm();
    this.resetCareerConfirm();
  }

  private selectTab(tab: SettingsTab) {
    this.cancelCapture();
    this.activeTab = tab;
    const body = this.tabPanels.get(tab)?.parentElement;
    if (body) body.scrollTop = 0;
    for (const [id, button] of this.tabButtons) {
      const selected = id === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      this.tabPanels.get(id)!.hidden = !selected;
    }
  }

  private buildGameplayTab(panel: HTMLElement, store: SettingsStore, isTouch: boolean) {
    const filmRow = el('div', 'settings-row settings-row-stack', panel);
    const filmCopy = el('span', 'settings-copy', filmRow);
    el('b', '', filmCopy).textContent = 'Cutscenes';
    const filmDesc = el('small', '', filmCopy);
    const filmSeg = el('div', 'settings-segmented', filmRow);
    filmSeg.setAttribute('role', 'radiogroup');
    filmSeg.setAttribute('aria-label', 'Cutscenes');
    const filmButtons = new Map<FilmPlaybackMode, HTMLButtonElement>();
    for (const [mode, label] of [['once', 'Once'], ['always', 'Always'], ['skip', 'Off']] as const) {
      const btn = el('button', 'settings-seg-btn', filmSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ filmMode: mode });
      });
      filmButtons.set(mode, btn);
    }
    this.syncers.push((s) => {
      filmDesc.textContent = FILM_MODE_DESCRIPTIONS[s.filmMode];
      for (const [mode, btn] of filmButtons) {
        const active = s.filmMode === mode;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
    });

    this.addToggle(panel, 'PB Ghost', 'Golden ghost of your fastest Official Sprint',
      (s) => s.sprintGhost, (v) => store.update({ sprintGhost: v }));
    this.addToggle(panel, 'Danger lines', 'Dotted line toward Gary’s target',
      (s) => s.dangerLines, (v) => store.update({ dangerLines: v }));
    if (!isTouch) {
      this.addToggle(panel, 'Aiming reticle', 'Cursor crosshair & ground guide for spot powers',
        (s) => s.aimReticle, (v) => store.update({ aimReticle: v }));
      this.addToggle(panel, 'HUD control hints', 'Show power bar & button prompts at bottom',
        (s) => s.hudControls, (v) => store.update({ hudControls: v }));
    }
  }

  private buildControlsTab(panel: HTMLElement, store: SettingsStore, isTouch: boolean) {
    const devices: readonly [ControlsDevice, string][] = isTouch
      ? [['touch', 'Touch'], ['gamepad', 'Controller']]
      : [['kbm', 'Keyboard & Mouse'], ['gamepad', 'Controller']];

    const deviceBar = el('div', 'settings-device-bar', panel);
    const devicePills = el('div', 'settings-segmented', deviceBar);
    devicePills.setAttribute('role', 'tablist');
    devicePills.setAttribute('aria-label', 'Control device');
    const deviceButtons = new Map<ControlsDevice, HTMLButtonElement>();
    const deviceViews = new Map<ControlsDevice, HTMLElement>();

    const selectDevice = (dev: ControlsDevice) => {
      this.cancelCapture();
      this.activeDevice = dev;
      for (const [id, btn] of deviceButtons) {
        const active = id === dev;
        btn.setAttribute('aria-selected', String(active));
        btn.classList.toggle('active', active);
      }
      for (const [id, view] of deviceViews) {
        view.hidden = id !== dev;
      }
    };

    for (const [id, label] of devices) {
      const btn = el('button', 'settings-seg-btn', devicePills);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (this.activeDevice !== id) {
          this.opts.onCue();
          selectDevice(id);
        }
      });
      deviceButtons.set(id, btn);

      const view = el('div', 'settings-device-view', panel);
      deviceViews.set(id, view);
    }

    if (deviceViews.has('kbm')) {
      this.buildKbmControls(deviceViews.get('kbm')!, store);
    }
    if (deviceViews.has('gamepad')) {
      this.buildGamepadControls(deviceViews.get('gamepad')!, store);
    }
    if (deviceViews.has('touch')) {
      this.buildTouchControls(deviceViews.get('touch')!, store);
    }

    selectDevice(this.activeDevice);
  }

  private buildKbmControls(container: HTMLElement, store: SettingsStore) {
    const schemeRow = el('div', 'settings-row settings-row-stack', container);
    const schemeCopy = el('span', 'settings-copy', schemeRow);
    el('b', '', schemeCopy).textContent = 'Control scheme';
    const schemeDesc = el('small', '', schemeCopy);
    const schemeSeg = el('div', 'settings-segmented', schemeRow);
    schemeSeg.setAttribute('role', 'radiogroup');
    schemeSeg.setAttribute('aria-label', 'Keyboard and mouse scheme');
    const schemeBtns = new Map<'standard' | 'swapped' | 'custom', HTMLButtonElement>();

    for (const [id, label] of [['standard', 'Standard'], ['swapped', 'Swapped Mouse'], ['custom', 'Custom']] as const) {
      const btn = el('button', 'settings-seg-btn', schemeSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        if (id === 'standard') store.setKeybinds({ ...DEFAULT_KEYBINDS }, false);
        else if (id === 'swapped') store.setKeybinds({ ...DEFAULT_KEYBINDS }, true);
      });
      schemeBtns.set(id, btn);
    }

    const diagramCard = el('div', 'settings-diagram-card', container);
    const diagramHost = el('div', 'settings-diagram-host', diagramCard);

    const keyGroup = el('div', 'settings-keybinds', container);
    const keyButtons = new Map<KeybindAction, HTMLButtonElement>();
    for (const [action, label] of KEYBIND_LABELS) {
      const row = el('div', 'settings-row settings-key-row', keyGroup);
      const meta = POWER_META.find((entry) => entry.keybindAction === action);
      if (meta) {
        const iconWrap = el('span', 'settings-key-icon', row);
        iconWrap.setAttribute('aria-hidden', 'true');
        iconWrap.innerHTML = meta.icon();
      }
      const copy = el('span', 'settings-copy', row);
      el('b', '', copy).textContent = label;
      const btn = el('button', 'settings-key-btn', row);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        if (this.capturing === action) {
          this.cancelCapture();
        } else {
          this.cancelCapture();
          this.capturing = action;
          this.sync(store.value);
        }
      });
      keyButtons.set(action, btn);
    }

    const note = el('p', 'settings-note', container);
    this.syncers.push((s) => {
      const isDefaultKeys = (Object.keys(DEFAULT_KEYBINDS) as KeybindAction[])
        .every((k) => s.keybinds[k] === DEFAULT_KEYBINDS[k]);
      const currentScheme: 'standard' | 'swapped' | 'custom' = !isDefaultKeys
        ? 'custom'
        : s.swapMousePowers
          ? 'swapped'
          : 'standard';
      schemeDesc.textContent = currentScheme === 'swapped'
        ? 'Left-drag Gust · Right-click Spot 2 · Middle-click Spot 1'
        : currentScheme === 'custom'
          ? 'Custom keyboard bindings active'
          : 'Left-drag Gust · Right-click / Q Spot 1 · Middle-click / F / Space Spot 2';

      for (const [id, btn] of schemeBtns) {
        const active = currentScheme === id;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }

      diagramHost.innerHTML = renderKeyboardMouseDiagram(s.keybinds, s.swapMousePowers);

      for (const [action, btn] of keyButtons) {
        const listening = this.capturing === action;
        btn.classList.toggle('listening', listening);
        btn.textContent = listening ? 'Press key…' : formatKeyLabel(s.keybinds[action]);
        btn.setAttribute('aria-label', `${KEYBIND_LABELS.find(([a]) => a === action)?.[1] ?? action}: ${btn.textContent}`);
      }
      note.textContent = this.capturing
        ? 'Press a key to bind, or Esc to cancel.'
        : 'Left-drag always casts Gust. Space also casts Spot Power 2 on default F.';
    });
  }

  private buildGamepadControls(container: HTMLElement, store: SettingsStore) {
    const schemeRow = el('div', 'settings-row settings-row-stack', container);
    const schemeCopy = el('span', 'settings-copy', schemeRow);
    el('b', '', schemeCopy).textContent = 'Control scheme';
    const schemeDesc = el('small', '', schemeCopy);
    const schemeSeg = el('div', 'settings-segmented', schemeRow);
    schemeSeg.setAttribute('role', 'radiogroup');
    schemeSeg.setAttribute('aria-label', 'Controller scheme');
    const schemeBtns = new Map<GamepadScheme, HTMLButtonElement>();
    for (const [id, label] of [
      ['twinstick', 'Twin-Stick'],
      ['trigger', 'Trigger Drag'],
      ['southpaw', 'Southpaw'],
      ['custom', 'Custom'],
    ] as const) {
      const btn = el('button', 'settings-seg-btn', schemeSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.setGamepadScheme(id);
      });
      schemeBtns.set(id, btn);
    }

    const diagramCard = el('div', 'settings-diagram-card', container);
    const diagramHost = el('div', 'settings-diagram-host', diagramCard);

    const bindGrid = el('div', 'settings-gp-grid', container);
    const gpButtons = new Map<GamepadAction, HTMLButtonElement>();
    for (const [action, label] of GAMEPAD_BIND_LABELS) {
      const chip = el('div', 'settings-gp-chip', bindGrid);
      const lbl = el('span', '', chip);
      lbl.textContent = label;
      const btn = el('button', 'settings-gp-btn', chip);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        if (this.capturingGamepad === action) {
          this.cancelCapture();
          return;
        }
        this.cancelCapture();
        this.capturingGamepad = action;
        this.opts.onCaptureGamepad?.((buttonIndex) => {
          this.capturingGamepad = null;
          store.setGamepadBinding(action, buttonIndex);
          this.opts.onCue();
          this.sync(store.value);
        });
        this.sync(store.value);
      });
      gpButtons.set(action, btn);
    }

    // Vibration & Haptics
    const hapRow = el('div', 'settings-row settings-row-stack', container);
    const hapCopy = el('span', 'settings-copy', hapRow);
    el('b', '', hapCopy).textContent = 'Vibration & Haptics';
    el('small', '', hapCopy).textContent = 'Dual-rumble on powers, impacts, saves & splats';
    const hapSeg = el('div', 'settings-segmented', hapRow);
    hapSeg.setAttribute('role', 'radiogroup');
    hapSeg.setAttribute('aria-label', 'Vibration and haptics');
    const hapButtons = new Map<HapticsLevel, HTMLButtonElement>();
    for (const [lvl, label] of [['off', 'Off'], ['low', 'Low'], ['normal', 'Normal']] as const) {
      const btn = el('button', 'settings-seg-btn', hapSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ haptics: lvl });
      });
      hapButtons.set(lvl, btn);
    }

    // Cursor speed slider
    const speedRow = el('label', 'settings-row settings-speed-row', container);
    const speedCopy = el('span', 'settings-copy', speedRow);
    el('b', '', speedCopy).textContent = 'Cursor speed';
    el('small', '', speedCopy).textContent = 'Reticle sensitivity on the analog stick';
    const speedCtrl = el('span', 'settings-slider-ctrl', speedRow);
    const speedInput = el('input', 'settings-range', speedCtrl);
    speedInput.type = 'range';
    speedInput.min = String(Math.round(GAMEPAD_CURSOR_SPEED_MIN * 100));
    speedInput.max = String(Math.round(GAMEPAD_CURSOR_SPEED_MAX * 100));
    speedInput.step = '5';
    speedInput.setAttribute('aria-label', 'Controller cursor speed');
    const speedReadout = el('span', 'settings-pct', speedCtrl);
    speedInput.addEventListener('input', () => {
      const next = clampGamepadCursorSpeed(speedInput.valueAsNumber / 100);
      store.update({ gamepadCursorSpeed: next });
    });

    // Aim assist (slowdown + magnetism)
    const assistRow = el('div', 'settings-row settings-row-stack', container);
    const assistCopy = el('span', 'settings-copy', assistRow);
    el('b', '', assistCopy).textContent = 'Aim assist';
    el('small', '', assistCopy).textContent = 'Slowdown & gentle magnetism toward Gary and nearby hazards';
    const assistSeg = el('div', 'settings-segmented', assistRow);
    assistSeg.setAttribute('role', 'radiogroup');
    assistSeg.setAttribute('aria-label', 'Controller aim assist');
    const assistButtons = new Map<AimAssistLevel, HTMLButtonElement>();
    for (const [lvl, label] of [['off', 'Off'], ['light', 'Light'], ['strong', 'Strong']] as const) {
      const btn = el('button', 'settings-seg-btn', assistSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ gamepadAimAssist: lvl });
      });
      assistButtons.set(lvl, btn);
    }

    this.syncers.push((s) => {
      schemeDesc.textContent = GAMEPAD_SCHEME_DESCRIPTIONS[s.gamepadScheme];
      for (const [id, btn] of schemeBtns) {
        const active = s.gamepadScheme === id;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
      diagramHost.innerHTML = renderGamepadDiagram(s.gamepadScheme, s.gamepadBindings);
      for (const [action, btn] of gpButtons) {
        const listening = this.capturingGamepad === action;
        btn.classList.toggle('listening', listening);
        btn.textContent = listening ? 'Press…' : formatGamepadButton(s.gamepadBindings[action]);
      }
      for (const [lvl, btn] of hapButtons) {
        const active = s.haptics === lvl;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
      for (const [lvl, btn] of assistButtons) {
        const active = s.gamepadAimAssist === lvl;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
      const pct = Math.round(clampGamepadCursorSpeed(s.gamepadCursorSpeed) * 100);
      if (speedInput.valueAsNumber !== pct) speedInput.value = String(pct);
      const normPct = Math.round(((pct - 40) / 160) * 100);
      speedInput.style.setProperty('--pct', `${normPct}%`);
      speedReadout.textContent = `${pct}%`;
    });
  }

  private buildTouchControls(container: HTMLElement, store: SettingsStore) {
    const handRow = el('div', 'settings-row settings-row-stack', container);
    const handCopy = el('span', 'settings-copy', handRow);
    el('b', '', handCopy).textContent = 'Touch bar layout';
    el('small', '', handCopy).textContent = 'Choose which thumb holds Raise Earth & Drop Boulder';
    const segmented = el('div', 'settings-segmented', handRow);
    segmented.setAttribute('role', 'radiogroup');
    segmented.setAttribute('aria-label', 'Touch bar layout');
    const buttons = new Map<TouchHandedness, HTMLButtonElement>();
    for (const [side, label] of [['right', 'Right thumb'], ['left', 'Left thumb']] as const) {
      const btn = el('button', 'settings-seg-btn', segmented);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ touchHandedness: side });
      });
      buttons.set(side, btn);
    }
    this.syncers.push((s) => {
      for (const [side, btn] of buttons) {
        const active = s.touchHandedness === side;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
    });

    const help = el('div', 'pause-help pause-touch-help', container);
    help.innerHTML = touchShortcutHelp();
  }

  private buildAudioTab(panel: HTMLElement, store: SettingsStore, isTouch: boolean) {
    const muteRow = el('label', 'settings-row', panel);
    const muteCopy = el('span', 'settings-copy', muteRow);
    const muteTitle = el('b', '', muteCopy);
    muteTitle.textContent = 'Mute all audio';
    const muteSub = el('small', '', muteCopy);
    const muteInput = el('input', 'settings-toggle', muteRow);
    muteInput.type = 'checkbox';
    muteInput.addEventListener('change', () => store.update({ muted: muteInput.checked }));
    this.syncers.push((s) => {
      muteInput.checked = s.muted;
      muteSub.textContent = isTouch ? 'Silence music, effects and Gary' : `Shortcut: ${formatKeyLabel(s.keybinds.mute)}`;
    });

    const slidersWrap = el('div', 'settings-sliders', panel);
    this.syncers.push((s) => slidersWrap.classList.toggle('is-muted', s.muted));

    this.addSlider(slidersWrap, 'Master volume', 'Overall volume', (s) => s.masterVolume, (v) => {
      store.update({ masterVolume: v, muted: v > 0 ? false : store.value.muted });
    });
    this.addSlider(slidersWrap, 'Music', 'Menu & climb soundtrack', (s) => s.musicVolume, (v) => {
      store.update({ musicVolume: v });
    });
    this.addSlider(slidersWrap, 'Sound effects', 'Powers, hazards & cues', (s) => s.sfxVolume, (v) => {
      store.update({ sfxVolume: v });
    });
    this.addSlider(slidersWrap, 'Gary’s voice', 'Babble, grunts & shouts', (s) => s.voiceVolume, (v) => {
      store.update({ voiceVolume: v });
    });
  }

  private buildVisualsTab(panel: HTMLElement, store: SettingsStore) {
    const qualityRow = el('div', 'settings-row settings-row-stack', panel);
    const qualityCopy = el('span', 'settings-copy', qualityRow);
    el('b', '', qualityCopy).textContent = 'Graphics quality';
    const qualityDesc = el('small', '', qualityCopy);
    const segmented = el('div', 'settings-segmented', qualityRow);
    segmented.setAttribute('role', 'radiogroup');
    segmented.setAttribute('aria-label', 'Graphics quality');
    const qualityButtons = new Map<GraphicsQuality, HTMLButtonElement>();
    for (const level of ['low', 'medium', 'high'] as const) {
      const btn = el('button', 'settings-seg-btn', segmented);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = level[0].toUpperCase() + level.slice(1);
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ graphicsQuality: level });
      });
      qualityButtons.set(level, btn);
    }
    this.syncers.push((s) => {
      qualityDesc.textContent = QUALITY_DESCRIPTIONS[s.graphicsQuality];
      for (const [level, btn] of qualityButtons) {
        const active = s.graphicsQuality === level;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
    });

    const perfRow = el('div', 'settings-row settings-row-stack', panel);
    const perfCopy = el('span', 'settings-copy', perfRow);
    el('b', '', perfCopy).textContent = 'Performance overlay';
    const perfDesc = el('small', '', perfCopy);
    const perfSeg = el('div', 'settings-segmented', perfRow);
    perfSeg.setAttribute('role', 'radiogroup');
    perfSeg.setAttribute('aria-label', 'Performance overlay');
    const perfButtons = new Map<PerformanceOverlayMode, HTMLButtonElement>();
    for (const [mode, label] of [['off', 'Off'], ['compact', 'Compact'], ['detailed', 'Detailed']] as const) {
      const btn = el('button', 'settings-seg-btn', perfSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ performanceOverlay: mode });
      });
      perfButtons.set(mode, btn);
    }
    this.syncers.push((s) => {
      perfDesc.textContent = OVERLAY_DESCRIPTIONS[s.performanceOverlay];
      for (const [mode, btn] of perfButtons) {
        const active = s.performanceOverlay === mode;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
    });

    this.addToggle(panel, 'Cartoon splats', 'Red splat decals on hard falls',
      (s) => s.cartoonSplats, (v) => store.update({ cartoonSplats: v }));
  }

  private buildAccessibilityTab(panel: HTMLElement, store: SettingsStore) {
    el('div', 'settings-section-label', panel).textContent = 'Motion & Comfort';
    this.addToggle(panel, 'Reduced motion', 'Disable menu & HUD animations',
      (s) => s.reducedMotion, (v) => store.update({ reducedMotion: v }));
    this.addToggle(panel, 'Screen shake', 'Camera jolts on impacts',
      (s) => s.screenShake, (v) => store.update({ screenShake: v }));
    this.addToggle(panel, 'Reduce bright flashes', 'Dampen lightning, sun flashes & rapid warning pulses',
      (s) => s.reduceFlashes, (v) => store.update({ reduceFlashes: v }));

    el('div', 'settings-section-label', panel).textContent = 'Visual Clarity';
    this.addToggle(panel, 'High-contrast HUD & reticle', 'Stronger outlines so HUD pops on snow, sand & lava',
      (s) => s.highContrast, (v) => store.update({ highContrast: v }));
    this.addToggle(panel, 'Colorblind-safe indicators', 'Blue/amber status cues with +/− & shape contrast, never red vs green alone',
      (s) => s.colorblindSafe, (v) => store.update({ colorblindSafe: v }));
    this.addToggle(panel, 'Larger text & captions', 'Scale up speech bubbles, HUD counters, tips & cutscene captions',
      (s) => s.largeText, (v) => store.update({ largeText: v }));

    el('div', 'settings-section-label', panel).textContent = 'Hearing';
    this.addToggle(panel, 'Visual sound cues', 'Show on-screen captions for key sounds (⚡ 🪨 🐻 🐐 🐝)',
      (s) => s.soundCaptions, (v) => store.update({ soundCaptions: v }));

    el('div', 'settings-section-label', panel).textContent = 'Motor & Reaction Assist';
    const speedRow = el('div', 'settings-row settings-row-stack', panel);
    const speedCopy = el('span', 'settings-copy', speedRow);
    el('b', '', speedCopy).textContent = 'Climb speed';
    const speedDesc = el('small', '', speedCopy);
    speedDesc.textContent = 'Casual climbs only — Official Sunset Sprint always runs at 100%';
    const speedSeg = el('div', 'settings-segmented', speedRow);
    speedSeg.setAttribute('role', 'radiogroup');
    speedSeg.setAttribute('aria-label', 'Climb speed');
    const speedButtons = new Map<ClimbSpeed, HTMLButtonElement>();
    for (const [speed, label] of [[1, '100%'], [0.85, '85%'], [0.7, '70%']] as const) {
      const btn = el('button', 'settings-seg-btn', speedSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.opts.onCue();
        store.update({ climbSpeed: speed });
      });
      speedButtons.set(speed, btn);
    }
    this.syncers.push((s) => {
      for (const [speed, btn] of speedButtons) {
        const active = s.climbSpeed === speed;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
    });
  }

  private buildSystemTab(panel: HTMLElement, store: SettingsStore, onClearBests: () => void) {
    el('div', 'settings-section-label', panel).textContent = 'AFK & Power Saving';
    this.addToggle(panel, 'Auto-pause when unfocused', 'Pause when switching tabs or windows',
      (s) => s.autoPause, (v) => store.update({ autoPause: v }));
    this.buildFocusModeSetting(panel, store);

    el('div', 'settings-section-label', panel).textContent = 'Save Data';
    const bestsRow = el('div', 'settings-row', panel);
    const bestsCopy = el('span', 'settings-copy', bestsRow);
    el('b', '', bestsCopy).textContent = 'Personal bests';
    el('small', '', bestsCopy).textContent = 'Reset saved fastest climb and fewest deaths';
    const clearBtn = el('button', 'settings-mini-btn danger', bestsRow);
    clearBtn.type = 'button';
    clearBtn.textContent = 'Clear bests';
    this.clearBtn = clearBtn;
    clearBtn.addEventListener('click', () => {
      if (!this.confirmClear) {
        this.confirmClear = true;
        clearBtn.textContent = 'Click to confirm';
        clearBtn.classList.add('confirm');
        window.clearTimeout(this.clearTimer);
        this.clearTimer = window.setTimeout(() => this.resetClearConfirm(), 3000);
        return;
      }
      this.resetClearConfirm();
      onClearBests();
      this.opts.onCue();
      clearBtn.textContent = 'Cleared!';
      window.clearTimeout(this.clearTimer);
      this.clearTimer = window.setTimeout(() => {
        clearBtn.textContent = 'Clear bests';
      }, 1500);
    });
    this.syncers.push(() => {
      if (!this.confirmClear && clearBtn.textContent !== 'Cleared!') clearBtn.textContent = 'Clear bests';
    });

    const careerRow = el('div', 'settings-row', panel);
    const careerCopy = el('span', 'settings-copy', careerRow);
    el('b', '', careerCopy).textContent = 'Career & Story';
    el('small', '', careerCopy).textContent = 'Reset Gold Stars, locker items, Citations, story progress and summit photos';
    const careerBtn = el('button', 'settings-mini-btn danger', careerRow);
    careerBtn.type = 'button';
    careerBtn.textContent = 'Reset';
    this.careerResetBtn = careerBtn;
    careerBtn.addEventListener('click', () => {
      if (!this.confirmCareerReset) {
        this.confirmCareerReset = true;
        careerBtn.textContent = 'Confirm reset?';
        careerBtn.classList.add('confirm');
        window.clearTimeout(this.careerResetTimer);
        this.careerResetTimer = window.setTimeout(() => this.resetCareerConfirm(), 3000);
        return;
      }
      this.resetCareerConfirm();
      this.opts.onResetCareer?.();
      careerBtn.textContent = 'Reset complete!';
      window.clearTimeout(this.careerResetTimer);
      this.careerResetTimer = window.setTimeout(() => this.resetCareerConfirm(), 1500);
    });
  }

  private buildFocusModeSetting(panel: HTMLElement, store: SettingsStore) {
    this.addToggle(
      panel,
      'Focus mode',
      'Sleep graphics & audio when AFK (pauses active climbs)',
      (s) => s.focusMode,
      (v) => store.update({ focusMode: v }),
    );

    const timeRow = el('div', 'settings-row settings-subrow', panel);
    const timeCopy = el('span', 'settings-copy', timeRow);
    el('b', '', timeCopy).textContent = 'Idle timer';
    const timeDesc = el('small', '', timeCopy);

    const ctrl = el('div', 'settings-time-ctrl', timeRow);
    const numInput = el('input', 'settings-num-input', ctrl);
    numInput.type = 'number';
    numInput.inputMode = 'numeric';
    numInput.setAttribute('aria-label', 'Focus mode idle delay');

    const unitSeg = el('div', 'settings-segmented settings-unit-seg', ctrl);
    unitSeg.setAttribute('role', 'radiogroup');
    unitSeg.setAttribute('aria-label', 'Idle timer unit');
    let unit: 'sec' | 'min' = store.value.focusModeSeconds >= 60 && store.value.focusModeSeconds % 60 === 0 ? 'min' : 'sec';
    const unitButtons = new Map<'sec' | 'min', HTMLButtonElement>();

    const commitInput = (clampEmpty: boolean) => {
      const raw = Number(numInput.value);
      if (!Number.isFinite(raw) || numInput.value.trim() === '') {
        if (clampEmpty) this.sync(store.value);
        return;
      }
      const rawSeconds = unit === 'min' ? raw * 60 : raw;
      const clamped = clampFocusModeSeconds(rawSeconds, store.value.focusModeSeconds);
      if (clamped !== store.value.focusModeSeconds) {
        store.update({ focusModeSeconds: clamped });
      } else if (clampEmpty) {
        this.sync(store.value);
      }
    };

    numInput.addEventListener('input', () => {
      const raw = Number(numInput.value);
      if (!Number.isFinite(raw)) return;
      const rawSeconds = unit === 'min' ? raw * 60 : raw;
      if (rawSeconds >= FOCUS_MODE_MIN_SECONDS && rawSeconds <= FOCUS_MODE_MAX_SECONDS) {
        store.update({ focusModeSeconds: Math.round(rawSeconds) });
      }
    });
    numInput.addEventListener('change', () => commitInput(true));
    numInput.addEventListener('blur', () => commitInput(true));

    for (const [id, label] of [['sec', 'sec'], ['min', 'min']] as const) {
      const btn = el('button', 'settings-seg-btn', unitSeg);
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (unit === id) return;
        this.opts.onCue();
        unit = id;
        const currentSec = store.value.focusModeSeconds;
        if (unit === 'min') {
          const mins = Math.max(1, Math.min(60, Math.round(currentSec / 60)));
          store.update({ focusModeSeconds: mins * 60 });
        } else {
          this.sync(store.value);
        }
      });
      unitButtons.set(id, btn);
    }

    this.syncers.push((s) => {
      timeRow.hidden = !s.focusMode;
      const secs = clampFocusModeSeconds(s.focusModeSeconds);
      if (document.activeElement !== numInput) {
        if (unit === 'min' && secs % 60 !== 0) unit = 'sec';
        numInput.min = unit === 'min' ? '1' : String(FOCUS_MODE_MIN_SECONDS);
        numInput.max = unit === 'min' ? String(Math.floor(FOCUS_MODE_MAX_SECONDS / 60)) : String(FOCUS_MODE_MAX_SECONDS);
        numInput.step = unit === 'min' ? '1' : '5';
        numInput.value = String(unit === 'min' ? Math.max(1, Math.round(secs / 60)) : secs);
      }
      timeDesc.textContent = `Sleeps after ${formatFocusDuration(secs)} of inactivity`;
      for (const [id, btn] of unitButtons) {
        const active = unit === id;
        btn.setAttribute('aria-checked', String(active));
        btn.classList.toggle('active', active);
        btn.tabIndex = active ? 0 : -1;
      }
    });
  }

  private resetCareerConfirm() {
    this.confirmCareerReset = false;
    window.clearTimeout(this.careerResetTimer);
    this.careerResetTimer = undefined;
    if (this.careerResetBtn) {
      this.careerResetBtn.textContent = 'Reset';
      this.careerResetBtn.classList.remove('confirm');
    }
  }

  private addSlider(
    parent: HTMLElement,
    title: string,
    description: string,
    get: (s: Readonly<GameSettings>) => number,
    set: (value: number) => void,
  ) {
    const row = el('label', 'settings-row settings-slider-row', parent);
    const copy = el('span', 'settings-copy', row);
    el('b', '', copy).textContent = title;
    el('small', '', copy).textContent = description;
    const control = el('span', 'settings-slider-ctrl', row);
    const input = el('input', 'settings-range', control);
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.setAttribute('aria-label', title);
    const readout = el('span', 'settings-pct', control);
    const syncPct = () => {
      const pct = Math.round(Number(input.value) || 0);
      input.style.setProperty('--pct', `${pct}%`);
    };
    input.addEventListener('input', () => {
      syncPct();
      set(input.valueAsNumber / 100);
    });
    this.syncers.push((s) => {
      const pct = Math.round(get(s) * 100);
      if (input.valueAsNumber !== pct) input.value = String(pct);
      syncPct();
      readout.textContent = `${pct}%`;
    });
  }

  private addToggle(
    parent: HTMLElement,
    title: string,
    description: string,
    get: (s: Readonly<GameSettings>) => boolean,
    set: (value: boolean) => void,
  ) {
    const row = el('label', 'settings-row', parent);
    const copy = el('span', 'settings-copy', row);
    el('b', '', copy).textContent = title;
    el('small', '', copy).textContent = description;
    const input = el('input', 'settings-toggle', row);
    input.type = 'checkbox';
    input.addEventListener('change', () => set(input.checked));
    this.syncers.push((s) => {
      input.checked = get(s);
    });
  }

  private onCaptureKey(event: KeyboardEvent) {
    if (!this.capturing && !this.capturingGamepad) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      this.cancelCapture();
      return;
    }
    if (!this.capturing) return;
    const action = this.capturing;
    if (this.opts.store.setKeybind(action, event.key)) {
      this.capturing = null;
      this.opts.onCue();
      this.sync(this.opts.store.value);
    }
  }

  private cancelCapture() {
    if (!this.capturing && !this.capturingGamepad) return;
    this.capturing = null;
    if (this.capturingGamepad) {
      this.capturingGamepad = null;
      this.opts.onCaptureGamepad?.(null);
    }
    this.sync(this.opts.store.value);
  }

  private resetClearConfirm() {
    this.confirmClear = false;
    window.clearTimeout(this.clearTimer);
    resetClearButton(this.clearBtn);
  }

  private sync(settings: Readonly<GameSettings>) {
    for (const fn of this.syncers) fn(settings);
  }
}

export function resetClearButton(button: HTMLButtonElement | null | undefined) {
  if (!button) return;
  button.classList.remove('confirm');
  button.textContent = 'Clear bests';
}

function formatFocusDuration(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} sec`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${mins} min` : `${mins} min ${rem} sec`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}
