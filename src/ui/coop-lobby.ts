import './pause/coop.css';
import type { AuditorShiftConfig, ShiftLength } from '../sim/auditor-shift';
import type { CoopConfig, CoopRuleset, PlayerSlot } from '../sim/coop';
import { LEVELS, getLevel } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import {
  coopControlLegend,
  coopDeviceLabel,
  resolveCoopInputMapping,
  type CoopInputConfig,
  type CoopInputMode,
  type LocalMpMode,
} from './coop-input';

export interface CoopLobbyStartRequest {
  mode: LocalMpMode;
  levelId: string;
  coop?: CoopConfig;
  auditorShift?: AuditorShiftConfig;
  input: CoopInputConfig;
  loadout?: readonly PowerKind[];
}

export interface CoopLobbyOptions {
  isLevelUnlocked: (levelId: string) => boolean;
  getLoadout?: (levelId: string) => readonly PowerKind[];
  onStart: (request: CoopLobbyStartRequest) => void;
  onBack: () => void;
  onCue: (cue: 'paper' | 'start' | 'stamp') => void;
}

const INPUT_MODES: readonly { mode: CoopInputMode; label: string }[] = [
  { mode: 'kbm-pad', label: 'Mouse & Keyboard + Controller' },
  { mode: 'two-pads', label: '2 Controllers' },
  { mode: 'shared-keyboard', label: 'Shared Keyboard' },
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
}

function button(cls: string, label: string, parent: HTMLElement, onClick: () => void) {
  const btn = el('button', cls, parent);
  btn.type = 'button';
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

/** Unified Heaven HR 2P Assignment Lobby (Committee of Gods Co-Op + The Auditor's Shift 1v1 PvP). */
export class CoopLobby {
  readonly root: HTMLElement;
  readonly backButton: HTMLButtonElement;
  readonly startButton: HTMLButtonElement;
  private readonly body: HTMLElement;
  private mpMode: LocalMpMode = 'coop';
  private ruleset: CoopRuleset = 'split';
  private swapRoles = false;
  private shiftLength: ShiftLength = 'full';
  private swapStartingRoles = false;
  private inputMode: CoopInputMode = 'kbm-pad';
  private swapDevices = false;
  private selectedLevelId: string;
  private connectedPads: number[] = [];
  private joinedPads = new Set<number>();

  constructor(parent: HTMLElement, private readonly opts: CoopLobbyOptions) {
    this.root = el('div', 'coop-view', parent);
    this.body = el('div', 'coop-lobby-body', this.root);
    const actions = el('div', 'pause-buttons coop-actions', this.root);
    this.backButton = button('pause-action', 'Back', actions, () => {
      this.opts.onCue('paper');
      this.opts.onBack();
    });
    this.startButton = button('pause-action primary', 'Start Co-Op Climb', actions, () => {
      this.opts.onCue('start');
      this.opts.onStart(this.getRequest());
    });
    this.selectedLevelId = this.firstUnlockedLevelId();
    this.refreshConnectedPads();
    this.render();
  }

  private firstUnlockedLevelId(): string {
    const unlocked = LEVELS.find((entry) => this.opts.isLevelUnlocked(entry.id));
    return unlocked?.id ?? LEVELS[0]?.id ?? 'tutorial';
  }

  show() {
    if (!this.opts.isLevelUnlocked(this.selectedLevelId)) {
      this.selectedLevelId = this.firstUnlockedLevelId();
    }
    this.refreshConnectedPads();
    this.render();
  }

  /** Called from the gamepad loop when P2 presses any button on a controller in the lobby. */
  notifyGamepadButton(padIndex: number): boolean {
    if (!this.connectedPads.includes(padIndex)) {
      this.connectedPads = [...this.connectedPads, padIndex].sort((a, b) => a - b);
    }
    const firstJoin = !this.joinedPads.has(padIndex);
    this.joinedPads.add(padIndex);
    if (firstJoin) {
      if (this.inputMode === 'shared-keyboard') this.inputMode = this.connectedPads.length >= 2 ? 'two-pads' : 'kbm-pad';
      this.opts.onCue('paper');
      this.render();
    }
    return firstJoin;
  }

  /** Refresh live connected controller cards while the lobby is visible. */
  tick() {
    if (this.refreshConnectedPads()) this.render();
  }

  private refreshConnectedPads(): boolean {
    let next: number[] = [];
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        const pads = navigator.getGamepads();
        next = [];
        for (const pad of pads) {
          if (pad && pad.connected) next.push(pad.index);
        }
        next.sort((a, b) => a - b);
      } catch {
        next = [];
      }
    }
    const changed = next.join(',') !== this.connectedPads.join(',');
    this.connectedPads = next;
    return changed;
  }

  getMode(): LocalMpMode {
    return this.mpMode;
  }

  getConfig(): CoopConfig {
    return this.ruleset === 'split'
      ? { ruleset: 'split', swapRoles: this.swapRoles }
      : { ruleset: 'shared', swapRoles: false };
  }

  getAuditorShiftConfig(): AuditorShiftConfig {
    const guardianActor: PlayerSlot = this.swapStartingRoles ? 2 : 1;
    const auditorActor: PlayerSlot = guardianActor === 1 ? 2 : 1;
    return {
      guardianActor,
      auditorActor,
      shiftLength: this.shiftLength,
      round: 1,
    };
  }

  getInputConfig(): CoopInputConfig {
    return { mode: this.inputMode, swapDevices: this.swapDevices };
  }

  getRequest(): CoopLobbyStartRequest {
    const loadout = this.opts.getLoadout?.(this.selectedLevelId);
    if (this.mpMode === 'auditor') {
      return {
        mode: 'auditor',
        levelId: this.selectedLevelId,
        auditorShift: this.getAuditorShiftConfig(),
        input: this.getInputConfig(),
        loadout,
      };
    }
    return {
      mode: 'coop',
      levelId: this.selectedLevelId,
      coop: this.getConfig(),
      input: this.getInputConfig(),
      loadout,
    };
  }

  private render() {
    const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const focusKey =
      active && this.body.contains(active)
        ? active.dataset.mpMode
          ? `[data-mp-mode="${active.dataset.mpMode}"]`
          : active.dataset.shiftLength
            ? `[data-shift-length="${active.dataset.shiftLength}"]`
            : active.dataset.ruleset
              ? `[data-ruleset="${active.dataset.ruleset}"]`
              : active.dataset.input
                ? `[data-input="${active.dataset.input}"]`
                : active.dataset.action
                  ? `[data-action="${active.dataset.action}"]`
                  : active.dataset.levelId
                    ? `[data-level-id="${active.dataset.levelId}"]`
                    : null
        : null;
    this.body.replaceChildren();
    const isAuditor = this.mpMode === 'auditor';
    const coop = this.getConfig();
    const auditorCfg = this.getAuditorShiftConfig();
    const input = this.getInputConfig();
    const mapping = resolveCoopInputMapping(input);
    const selectedLevel = getLevel(this.selectedLevelId);
    this.root.dataset.mpMode = this.mpMode;
    this.startButton.textContent = isAuditor ? "Start Auditor's Shift" : 'Start Co-Op Climb';

    const header = el('div', 'coop-lobby-head', this.body);
    el('p', 'coop-kicker', header).textContent = isAuditor
      ? "HEAVEN HR · THE AUDITOR'S SHIFT (1v1)"
      : 'HEAVEN HR · LOCAL MULTIPLAYER';
    el('h2', 'coop-heading', header).textContent = '2P Assignment Lobby';
    el('p', 'coop-sub', header).textContent = isAuditor
      ? 'Guardian vs. Saboteur across two swapped rounds. Fewest deaths on your shift wins.'
      : 'Two junior gods, one very dumb climber. Assign powers and devices, then keep Gary alive.';

    // Top-level Mode Selector
    const modeSection = el('section', 'coop-section coop-mode-select', this.body);
    modeSection.dataset.section = 'mode';
    el('h3', 'coop-section-title', modeSection).textContent = 'Mode Selector';
    const modeRow = el('div', 'coop-choice-row coop-mode-row', modeSection);
    for (const [id, label, sub] of [
      ['coop', 'Committee of Gods', '2P Co-Op · Keep Gary alive together'],
      ['auditor', "The Auditor's Shift", '1v1 PvP · Guardian vs. Saboteur'],
    ] as const) {
      const btn = button('coop-choice-btn coop-mode-btn', label, modeRow, () => {
        if (this.mpMode === id) return;
        this.mpMode = id;
        this.opts.onCue('paper');
        this.render();
      });
      btn.dataset.mpMode = id;
      btn.title = sub;
      btn.classList.toggle('is-selected', this.mpMode === id);
      btn.classList.toggle('is-auditor-mode', id === 'auditor');
      btn.setAttribute('aria-pressed', String(this.mpMode === id));
    }

    if (isAuditor) {
      // Auditor's Shift options: Shift Length + Starting Roles
      const shiftSection = el('section', 'coop-section coop-auditor-opts', this.body);
      shiftSection.dataset.section = 'auditor-options';
      el('h3', 'coop-section-title', shiftSection).textContent = 'Shift Length & Starting Roles';
      const lengthRow = el('div', 'coop-choice-row', shiftSection);
      for (const [len, label] of [
        ['full', 'Full Mountain'],
        ['quick', 'Quick Shift (2 Checkpoints)'],
      ] as const) {
        const btn = button('coop-choice-btn', label, lengthRow, () => {
          if (this.shiftLength === len) return;
          this.shiftLength = len;
          this.opts.onCue('paper');
          this.render();
        });
        btn.dataset.shiftLength = len;
        btn.classList.toggle('is-selected', this.shiftLength === len);
        btn.setAttribute('aria-pressed', String(this.shiftLength === len));
      }
      const roleRow = el('div', 'coop-role-row', shiftSection);
      const roleSummary = el('p', 'coop-role-summary', roleRow);
      roleSummary.textContent =
        `Round 1: P${auditorCfg.guardianActor} Guardian (Gold) vs. P${auditorCfg.auditorActor} Auditor (Crimson) · Roles swap for Round 2.`;
      const swapStart = button('coop-swap-roles', 'Swap Starting Roles', roleRow, () => {
        this.swapStartingRoles = !this.swapStartingRoles;
        this.opts.onCue('paper');
        this.render();
      });
      swapStart.dataset.action = 'swap-starting-roles';
    } else {
      // Committee of Gods: Custody Arrangement
      const rulesSection = el('section', 'coop-section coop-rules', this.body);
      rulesSection.dataset.section = 'rules';
      el('h3', 'coop-section-title', rulesSection).textContent = 'Custody Arrangement';
      const rulesRow = el('div', 'coop-choice-row', rulesSection);
      for (const [id, label] of [
        ['split', 'Split Powers'],
        ['shared', 'Shared Custody'],
      ] as const) {
        const btn = button('coop-choice-btn', label, rulesRow, () => {
          if (this.ruleset === id) return;
          this.ruleset = id;
          this.opts.onCue('paper');
          this.render();
        });
        btn.dataset.ruleset = id;
        btn.classList.toggle('is-selected', this.ruleset === id);
        btn.setAttribute('aria-pressed', String(this.ruleset === id));
      }
      const roleRow = el('div', 'coop-role-row', rulesSection);
      const roleSummary = el('p', 'coop-role-summary', roleRow);
      if (coop.ruleset === 'split') {
        const gustOwner = coop.swapRoles ? 2 : 1;
        const spotOwner = gustOwner === 1 ? 2 : 1;
        roleSummary.textContent = `P${gustOwner}: Gust of Wind · P${spotOwner}: Spot 1 & Spot 2`;
        const swapRoles = button('coop-swap-roles', 'Swap Roles', roleRow, () => {
          this.swapRoles = !this.swapRoles;
          this.opts.onCue('paper');
          this.render();
        });
        swapRoles.dataset.action = 'swap-roles';
      } else {
        roleSummary.textContent = 'P1 & P2 can cast all 3 powers from one shared Faith bar.';
      }
    }

    // Input pairing (shared by both modes)
    const inputSection = el('section', 'coop-section coop-input', this.body);
    inputSection.dataset.section = 'input';
    el('h3', 'coop-section-title', inputSection).textContent = 'Input Pairing';
    const inputRow = el('div', 'coop-choice-row coop-input-row', inputSection);
    for (const { mode, label } of INPUT_MODES) {
      const btn = button('coop-input-btn', label, inputRow, () => {
        if (this.inputMode === mode) return;
        this.inputMode = mode;
        this.opts.onCue('paper');
        this.render();
      });
      btn.dataset.input = mode;
      btn.classList.toggle('is-selected', this.inputMode === mode);
      btn.setAttribute('aria-pressed', String(this.inputMode === mode));
    }

    const deviceGrid = el('div', 'coop-device-grid', inputSection);
    for (const actor of [1, 2] as const) {
      const role: 'guardian' | 'auditor' | undefined = isAuditor
        ? actor === auditorCfg.auditorActor
          ? 'auditor'
          : 'guardian'
        : undefined;
      const toneClass = isAuditor ? (role === 'auditor' ? 'is-auditor' : 'is-guardian') : `is-p${actor}`;
      const card = el('div', `coop-device-card is-p${actor} ${toneClass}`, deviceGrid);
      card.dataset.player = String(actor);
      const halo = el('span', `coop-halo ${toneClass}`, card);
      halo.setAttribute('aria-hidden', 'true');
      const copy = el('div', 'coop-device-copy', card);
      el('b', 'coop-device-name', copy).textContent = isAuditor
        ? `P${actor} · ${role === 'auditor' ? 'Auditor (Crimson)' : 'Guardian (Gold)'}`
        : actor === 1
          ? 'P1 · Gold Halo'
          : 'P2 · Sky-Blue Halo';
      el('span', 'coop-device-label', copy).textContent = coopDeviceLabel(input, actor, this.connectedPads);
      el('small', 'coop-device-legend', copy).textContent = coopControlLegend(input, actor, role);
      if (actor === 2 && this.inputMode !== 'shared-keyboard') {
        const connected = mapping.pads.some((entry) => entry.actor === 2) && this.connectedPads.length > 0;
        const joined = this.joinedPads.size > 0;
        el('small', 'coop-join-note', copy).textContent = joined
          ? 'P2 joined · Assignment locked in.'
          : connected
            ? 'Press any button on a controller to join.'
            : 'Press any button on a connected controller to join, or choose Shared Keyboard.';
      }
    }
    const deviceActions = el('div', 'coop-device-actions', inputSection);
    const swapDevicesBtn = button('coop-swap-devices', 'Swap Devices', deviceActions, () => {
      this.swapDevices = !this.swapDevices;
      this.opts.onCue('paper');
      this.render();
    });
    swapDevicesBtn.dataset.action = 'swap-devices';
    if (this.inputMode !== 'shared-keyboard') {
      const kbBtn = button('coop-use-keyboard', 'Use Shared Keyboard', deviceActions, () => {
        this.inputMode = 'shared-keyboard';
        this.opts.onCue('paper');
        this.render();
      });
      kbBtn.dataset.action = 'use-keyboard';
    }

    // Mountain selector (Casual rules only)
    const mountainSection = el('section', 'coop-section coop-mountains', this.body);
    mountainSection.dataset.section = 'mountain';
    const mountainHead = el('div', 'coop-section-head', mountainSection);
    el('h3', 'coop-section-title', mountainHead).textContent = 'Mountain Assignment';
    el('span', 'coop-casual-tag', mountainHead).textContent = 'Casual rules only · Solo records isolated';
    const mountainRow = el('div', 'coop-mountain-row', mountainSection);
    for (const entry of LEVELS) {
      if (!this.opts.isLevelUnlocked(entry.id)) continue;
      const btn = button('coop-mountain-btn', entry.name, mountainRow, () => {
        if (this.selectedLevelId === entry.id) return;
        this.selectedLevelId = entry.id;
        this.opts.onCue('paper');
        this.render();
      });
      btn.dataset.levelId = entry.id;
      btn.classList.toggle('is-selected', this.selectedLevelId === entry.id);
      btn.setAttribute('aria-pressed', String(this.selectedLevelId === entry.id));
    }
    if (selectedLevel) {
      el('p', 'coop-mountain-note', mountainSection).textContent =
        `${selectedLevel.name} · ${selectedLevel.subtitle ?? 'A perfectly climbable mistake.'}`;
    }
    if (focusKey && typeof this.body.querySelector === 'function') {
      (this.body.querySelector(focusKey) as HTMLElement | null)?.focus?.({ preventScroll: true });
    }
  }
}
