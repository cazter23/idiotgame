import './pause/coop.css';
import { fieldGary } from './posters/field-gary';
import type { AuditorShiftConfig, ShiftLength } from '../sim/auditor-shift';
import type { CoopConfig, CoopRuleset, PlayerSlot } from '../sim/coop';
import type { DoubleBookingConfig } from '../sim/double-booking';
import type { FriendModeConfig } from '../sim/friend-mode';
import { LEVELS, getLevel } from '../sim/level';
import type { PowerKind } from '../sim/powers';
import {
  actorFriendHints,
  actorPowerHints,
  coopControlLegend,
  coopDeviceLabel,
  resolveConnectedPadSlot,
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
  friendMode?: FriendModeConfig;
  doubleBooking?: DoubleBookingConfig;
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

const assignments = [
  ['coop', 'Committee of Gods', 'Co-op · Save Gary together', 'two gods? i must be important', 'Co-op'],
  ['auditor', "The Auditor's Shift", '1v1 · Save vs. sabotage', 'i ate the paperwork', '1v1 Sabotage'],
  ['friend', 'Keep Your Friend Alive', '1v1 · One of you plays Gary', 'i get to be me!', '1v1 Chaos'],
  ['doubleBooking', 'Double Booking', 'Race · Two Garys, one summit', 'he looks just like me!', '1v1 Race'],
] as const;

const insignia: Record<LocalMpMode, string> = {
  coop: `<g transform="rotate(-22 30 30)">
    <ellipse cx="24" cy="21" rx="21" ry="10" fill="#ffc532"/><ellipse cx="24" cy="21" rx="13" ry="4" fill="#fff6df"/>
    <ellipse cx="34" cy="39" rx="21" ry="10" fill="#65cbff"/><ellipse cx="34" cy="39" rx="13" ry="4" fill="#fff6df"/>
    </g><path fill="#fff" d="M44 3l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>`,
  auditor: `<g transform="rotate(16 30 30)"><rect x="11" y="7" width="36" height="47" rx="4" fill="#d2834e"/>
    <path fill="#fff" d="M16 12h26v36H16z"/><rect x="21" y="4" width="16" height="10" rx="3" fill="#ffc532"/>
    <path d="M21 21h14M21 27h10"/></g><circle cx="40" cy="40" r="15" fill="#ef6356"/>
    <path stroke="#fff" stroke-width="5" d="M34 34l12 12m0-12L34 46"/>`,
  friend: fieldGary('classic', true),
  doubleBooking: `<path fill="#77c6ed" d="M2 51l17-29 9 12 10-17 20 34Z"/>
    <path fill="white" d="M29 32l9-15 10 17-7-3-4 6-4-6Z"/>
    <path d="M38 18V3l17 5-17 5Z" fill="#ff6654"/>
    <path d="M5 51h50" stroke-width="5"/>`,
};

function modeArt(mode: LocalMpMode) {
  if (mode === 'friend') return insignia.friend;
  return `<svg viewBox="0 0 60 60" stroke="#151930" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${insignia[mode]}</svg>`;
}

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
    const actions = el('div', 'coop-actions', this.root);
    this.backButton = button('pause-action', 'Back', actions, () => {
      this.opts.onCue('paper');
      this.opts.onBack();
    });
    el('span', 'coop-fine-print', actions).textContent = 'Casual only · Solo records stay untouched';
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
    for (const index of this.joinedPads) {
      if (!next.includes(index)) this.joinedPads.delete(index);
    }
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

  getFriendModeConfig(): FriendModeConfig {
    const guardianActor: PlayerSlot = this.swapStartingRoles ? 2 : 1;
    const garyActor: PlayerSlot = guardianActor === 1 ? 2 : 1;
    return {
      guardianActor,
      garyActor,
      shiftLength: this.shiftLength,
      round: 1,
    };
  }

  getDoubleBookingConfig(): DoubleBookingConfig {
    return { shiftLength: this.shiftLength };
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
    if (this.mpMode === 'friend') {
      return {
        mode: 'friend',
        levelId: this.selectedLevelId,
        friendMode: this.getFriendModeConfig(),
        input: this.getInputConfig(),
        loadout,
      };
    }
    if (this.mpMode === 'doubleBooking') {
      return {
        mode: 'doubleBooking',
        levelId: this.selectedLevelId,
        doubleBooking: this.getDoubleBookingConfig(),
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
    const isFriend = this.mpMode === 'friend';
    const isDoubleBooking = this.mpMode === 'doubleBooking';
    const isPvp = isAuditor || isFriend;
    const coop = this.getConfig();
    const auditorCfg = this.getAuditorShiftConfig();
    const friendCfg = this.getFriendModeConfig();
    const input = this.getInputConfig();
    const mapping = resolveCoopInputMapping(input);
    const selectedLevel = getLevel(this.selectedLevelId);
    this.root.dataset.mpMode = this.mpMode;
    this.startButton.textContent = isAuditor
      ? "Start Auditor's Shift"
      : isFriend
        ? 'Start Friend Shift'
        : isDoubleBooking
          ? 'Start Double Booking'
          : 'Start Co-Op Climb';

    const header = el('div', 'coop-lobby-head', this.body);
    const title = el('div', '', header);
    el('span', 'coop-kicker', title).textContent = 'Heaven HR · Local multiplayer';
    el('h2', 'coop-heading', title).textContent = '2P Assignment Lobby';
    const mascot = el('div', 'coop-mascot', header);
    mascot.innerHTML = fieldGary('classic', isPvp);
    el('span', 'coop-lobby-stamp', header).textContent = 'Liability waived';

    const modeSection = el('section', 'coop-mode-select', this.body);
    modeSection.dataset.section = 'mode';
    el('h3', 'coop-section-title', modeSection).textContent = 'Assignment';
    const modeRow = el('div', 'coop-mode-row', modeSection);
    for (const [id, label, sub, line, vibe] of assignments) {
      if (this.mpMode === id) el('span', 'coop-speech', mascot).textContent = line;
      const btn = button('coop-choice-btn coop-mode-btn', '', modeRow, () => {
        if (this.mpMode === id) return;
        this.mpMode = id;
        this.opts.onCue('paper');
        this.render();
      });
      btn.dataset.mpMode = id;
      const art = el('span', 'coop-art', btn);
      art.setAttribute('aria-hidden', 'true');
      art.innerHTML = modeArt(id);
      el('span', 'coop-mode-label', btn).textContent = label;
      const tag = el('span', 'coop-vibe-tag', btn);
      tag.textContent = vibe;
      el('small', '', btn).textContent = sub;
      btn.setAttribute('aria-pressed', String(this.mpMode === id));
    }

    const form = el('div', 'coop-form', this.body);
    el('p', 'coop-brief', form).textContent = isAuditor
      ? 'Sabotage Gary on their watch. Trade jobs after round one. Fewest deaths as Guardian wins.'
      : isFriend
        ? 'As Gary, dive into trouble. As Guardian, keep him alive. Swap jobs after round one.'
        : isDoubleBooking
          ? 'First Gary to the finish wins. You each get your own Faith, but powers hit both Garys.'
          : 'Two junior gods. One climber who thinks bears are for hugging. Keep him alive together.';

    if (isDoubleBooking || isPvp) {
      const shiftSection = el('section', 'coop-section', form);
      shiftSection.dataset.section = isDoubleBooking ? 'double-booking-options' : isFriend ? 'friend-options' : 'auditor-options';
      el('h3', 'coop-section-title', shiftSection).textContent = isDoubleBooking ? 'Race length' : 'Shift length';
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
      if (isPvp) {
        const roleRow = el('div', 'coop-role-row', shiftSection);
        const roleSummary = el('p', 'coop-role-summary', roleRow);
        roleSummary.textContent = isFriend
          ? `Round 1: P${friendCfg.guardianActor} Guardian (Gold) vs. P${friendCfg.garyActor} Gary (Mint)`
          : `Round 1: P${auditorCfg.guardianActor} Guardian (Gold) vs. P${auditorCfg.auditorActor} Auditor (Crimson)`;
        const swapStart = button('coop-swap-roles', 'Swap Starting Roles', roleRow, () => {
          this.swapStartingRoles = !this.swapStartingRoles;
          this.opts.onCue('paper');
          this.render();
        });
        swapStart.dataset.action = 'swap-starting-roles';
      }
    } else {
      // Committee of Gods: Custody Arrangement
      const rulesSection = el('section', 'coop-section coop-rules', form);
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

    const inputSection = el('section', 'coop-section coop-input', form);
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

    const swapDevicesBtn = button('coop-swap-devices', 'Swap Devices', inputRow, () => {
      this.swapDevices = !this.swapDevices;
      this.opts.onCue('paper');
      this.render();
    });
    swapDevicesBtn.dataset.action = 'swap-devices';

    const deviceGrid = el('div', 'coop-device-grid', inputSection);
    for (const actor of [1, 2] as const) {
      const role: 'guardian' | 'auditor' | 'gary' | undefined = isAuditor
        ? actor === auditorCfg.auditorActor
          ? 'auditor'
          : 'guardian'
        : isFriend
          ? actor === friendCfg.garyActor
            ? 'gary'
            : 'guardian'
          : undefined;
      const toneClass = isAuditor
        ? role === 'auditor'
          ? 'is-auditor'
          : 'is-guardian'
        : isFriend
          ? role === 'gary'
            ? 'is-gary'
            : 'is-guardian'
          : `is-p${actor}`;
      const card = el('div', `coop-device-card is-p${actor} ${toneClass}`, deviceGrid);
      card.dataset.player = String(actor);
      const cardHead = el('div', `coop-device-head ${toneClass}`, card);
      const halo = el('span', `coop-halo ${toneClass}`, cardHead);
      halo.setAttribute('aria-hidden', 'true');
      el('b', 'coop-device-name', cardHead).textContent = isAuditor
        ? `P${actor} · ${role === 'auditor' ? 'Auditor (Crimson)' : 'Guardian (Gold)'}`
        : isFriend
          ? `P${actor} · ${role === 'gary' ? 'Gary (Mint)' : 'Guardian (Gold)'}`
          : isDoubleBooking
            ? actor === 1
              ? 'P1 · Gold-Beanie Gary'
              : 'P2 · Blue-Beanie Gary'
            : actor === 1
              ? 'P1 · Gold Halo'
              : 'P2 · Sky-Blue Halo';
      const copy = el('div', 'coop-device-copy', card);
      el('span', 'coop-device-label', copy).textContent = coopDeviceLabel(input, actor, this.connectedPads);
      const split = this.mpMode === 'coop' && coop.ruleset === 'split';
      const duty = split ? (actor === (coop.swapRoles ? 2 : 1) ? 'gust' : 'spots') : role;
      el('small', 'coop-device-legend', copy).textContent = coopControlLegend(input, actor, duty);
      const pad = mapping.pads.find((entry) => entry.actor === actor);
      if (pad) {
        const resolvedIdx = resolveConnectedPadSlot(input, actor, this.connectedPads);
        const joined = this.joinedPads.has(pad.padIndex) || (resolvedIdx !== null && this.joinedPads.has(resolvedIdx));
        el('small', 'coop-join-note', copy).textContent = joined
          ? 'Joined ✓'
          : 'Press any controller button to join.';
      }
    }

    const previewBox = el('div', 'coop-control-preview', inputSection);
    previewBox.dataset.section = 'control-preview';
    const split = this.mpMode === 'coop' && coop.ruleset === 'split';
    for (const actor of [1, 2] as const) {
      const col = el('div', `coop-control-preview-col is-p${actor}`, previewBox);
      el('b', '', col).textContent = `P${actor} Controls`;
      const isGary = isFriend && actor === friendCfg.garyActor;
      const isAud = isAuditor && actor === auditorCfg.auditorActor;
      const duty = split ? (actor === (coop.swapRoles ? 2 : 1) ? 'gust' : 'spots') : undefined;
      let summary: string;
      if (isGary) {
        const fh = actorFriendHints(input, actor);
        summary = `${fh.move} Move · ${fh.jump} Jump · ${fh.dive} Dive`;
      } else {
        const ph = actorPowerHints(input, actor);
        const padIdx = resolveConnectedPadSlot(input, actor, this.connectedPads) ??
          (mapping.pads.find((p) => p.actor === actor)?.padIndex ?? actor - 1);
        const prefix = ph.device === 'pad' ? `Pad ${padIdx + 1}: ` : ph.device === 'arrows' ? 'Arrows + ' : 'Mouse · ';
        if (isAud) {
          summary = `${prefix}${ph.drag} Crosswind · ${ph.spot1} Lure · ${ph.spot2} 27B${ph.snap ? ` · ${ph.snap} Snap` : ''}`;
        } else if (duty === 'gust') {
          summary = `${prefix}${ph.drag} Gust${ph.snap ? ` · ${ph.snap} Snap` : ''}`;
        } else if (duty === 'spots') {
          summary = `${prefix}${ph.spot1} / ${ph.spot2} Spots${ph.snap ? ` · ${ph.snap} Snap` : ''}`;
        } else {
          summary = `${prefix}${ph.drag} Gust · ${ph.spot1} / ${ph.spot2} Spots${ph.snap ? ` · ${ph.snap} Snap` : ''}`;
        }
      }
      el('span', '', col).textContent = summary;
    }

    if (isDoubleBooking && this.inputMode === 'shared-keyboard') {
      const caveat = el('p', 'coop-input-caveat', inputSection);
      caveat.textContent =
        'Heads up: Mouse (P1) vs. Arrows (P2) is asymmetric in Race. For single-laptop play, Keep Your Friend Alive or 2 Controllers feels fairest.';
    }

    // Mountain selector (Casual rules only)
    const mountainSection = el('section', 'coop-section coop-mountains', this.body);
    mountainSection.dataset.section = 'mountain';
    el('h3', 'coop-section-title', mountainSection).textContent = 'Mountain';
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
      el('p', 'coop-mountain-note', mountainSection).textContent = selectedLevel.subtitle;
    }
    if (focusKey && typeof this.body.querySelector === 'function') {
      (this.body.querySelector(focusKey) as HTMLElement | null)?.focus?.({ preventScroll: true });
    }
  }
}
