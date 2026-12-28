import { POWER_META, touchShortcutHelp } from './power-meta';
import {
  formatKeyLabel,
  type FilmPlaybackMode,
  type GameSettings,
  type GraphicsQuality,
  type KeybindAction,
  type PerformanceOverlayMode,
  type SettingsStore,
  type TouchHandedness,
} from './settings';

type SettingsTab = 'audio' | 'visuals' | 'gameplay' | 'controls';

const TABS: readonly [SettingsTab, string][] = [
  ['audio', 'Audio'],
  ['visuals', 'Visuals'],
  ['gameplay', 'Gameplay'],
  ['controls', 'Controls'],
];

const TAB_ICONS: Record<SettingsTab, string> = {
  audio: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M2.2 6.2h2.2L7.4 3.4v9.2L4.4 9.8H2.2z" fill="var(--paper)"/>` +
    `<path d="M10 5.4a3.6 3.6 0 0 1 0 5.2M12.1 3.6a6 6 0 0 1 0 8.8"/></svg>`,
  visuals: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<circle cx="8" cy="8" r="3" fill="var(--gold)"/>` +
    `<path d="M8 1.4v1.8M8 12.8v1.8M1.4 8h1.8M12.8 8h1.8M3.3 3.3l1.3 1.3M11.4 11.4l1.3 1.3M12.7 3.3l-1.3 1.3M4.6 11.4l-1.3 1.3"/></svg>`,
  gameplay: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M3.4 14V2.4"/><path d="M3.4 3h8.2l-2 2.6 2 2.6H3.4" fill="var(--gold)"/></svg>`,
  controls: `<svg viewBox="0 0 16 16" fill="none" stroke="var(--ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
    `<rect x="1.8" y="4.4" width="12.4" height="8.2" rx="2.2" fill="var(--paper)"/>` +
    `<path d="M4.6 7h.01M7.2 7h.01M9.8 7h.01M12.2 7h.01M5.2 10.2h5.6"/></svg>`,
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

interface SettingsPanelOptions {
  parent: HTMLElement;
  store: SettingsStore;
  isTouch: boolean;
  onBack: () => void;
  onClearBests: () => void;
  onResetCareer?: () => void;
  onCue: () => void;
}

/** Tabbed Heaven HR settings panel (Audio, Visuals, Gameplay, Controls). */
export class SettingsPanel {
  readonly backButton: HTMLButtonElement;
  private activeTab: SettingsTab = 'audio';
  private tabButtons = new Map<SettingsTab, HTMLButtonElement>();
  private tabPanels = new Map<SettingsTab, HTMLElement>();
  private capturing: KeybindAction | null = null;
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

    this.buildAudioTab(this.tabPanels.get('audio')!, store, isTouch);
    this.buildVisualsTab(this.tabPanels.get('visuals')!, store);
    this.buildGameplayTab(this.tabPanels.get('gameplay')!, store, isTouch, onClearBests);
    this.buildControlsTab(this.tabPanels.get('controls')!, store, isTouch);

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
    this.selectTab('audio');
  }

  get isCapturingKey() {
    return this.capturing !== null;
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

    this.addToggle(panel, 'Screen shake', 'Camera jolts on impacts',
      (s) => s.screenShake, (v) => store.update({ screenShake: v }));
    this.addToggle(panel, 'Cartoon splats', 'Red splat decals on hard falls',
      (s) => s.cartoonSplats, (v) => store.update({ cartoonSplats: v }));
    this.addToggle(panel, 'Reduced motion', 'Disable menu & HUD animations',
      (s) => s.reducedMotion, (v) => store.update({ reducedMotion: v }));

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
  }

  private buildGameplayTab(panel: HTMLElement, store: SettingsStore, isTouch: boolean, onClearBests: () => void) {
    this.addToggle(panel, 'Danger lines', 'Dotted line toward Gary’s target',
      (s) => s.dangerLines, (v) => store.update({ dangerLines: v }));
    if (!isTouch) {
      this.addToggle(panel, 'Aiming reticle', 'Cursor crosshair & ground guide for spot powers',
        (s) => s.aimReticle, (v) => store.update({ aimReticle: v }));
      this.addToggle(panel, 'HUD control hints', 'Show power bar at bottom',
        (s) => s.hudControls, (v) => store.update({ hudControls: v }));
    }
    this.addToggle(panel, 'Auto-pause when unfocused', 'Pause when switching tabs or windows',
      (s) => s.autoPause, (v) => store.update({ autoPause: v }));
    this.addToggle(panel, 'PB Ghost', 'Golden ghost of your fastest Official Sprint',
      (s) => s.sprintGhost, (v) => store.update({ sprintGhost: v }));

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

  private resetCareerConfirm() {
    this.confirmCareerReset = false;
    window.clearTimeout(this.careerResetTimer);
    this.careerResetTimer = undefined;
    if (this.careerResetBtn) {
      this.careerResetBtn.textContent = 'Reset';
      this.careerResetBtn.classList.remove('confirm');
    }
  }

  private buildControlsTab(panel: HTMLElement, store: SettingsStore, isTouch: boolean) {
    if (isTouch) {
      const handRow = el('div', 'settings-row settings-row-stack', panel);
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

      const help = el('div', 'pause-help pause-touch-help', panel);
      help.innerHTML = touchShortcutHelp();
      return;
    }

    this.addToggle(panel, 'Swap right / middle click', 'Right-click casts Spot Power 2, middle-click casts Spot Power 1',
      (s) => s.swapMousePowers, (v) => store.update({ swapMousePowers: v }));

    const keyGroup = el('div', 'settings-keybinds', panel);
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
          this.capturing = action;
          this.sync(store.value);
        }
      });
      keyButtons.set(action, btn);
    }

    const note = el('p', 'settings-note', panel);
    this.syncers.push((s) => {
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
    if (!this.capturing) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      this.cancelCapture();
      return;
    }
    const action = this.capturing;
    if (this.opts.store.setKeybind(action, event.key)) {
      this.capturing = null;
      this.opts.onCue();
      this.sync(this.opts.store.value);
    }
  }

  private cancelCapture() {
    if (!this.capturing) return;
    this.capturing = null;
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}
