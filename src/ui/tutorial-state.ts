import type { DeathKind } from '../sim/gary';
import type { GameMode, TutorialPower, TutorialStepDef } from '../sim/level';
import { CAUSES } from '../sim/lines';
import type { PowerKind, SpotPowerKind } from '../sim/powers';
import type { Sim, SimEvent } from '../sim/sim';

export type EquipmentHintPower = 'nimbus' | 'tether' | 'chrono';

export interface EquipmentHintDef {
  readonly power: EquipmentHintPower;
  readonly title: string;
  readonly desktop: string;
  readonly touch: string;
}

export const EQUIPMENT_HINTS: Record<EquipmentHintPower, EquipmentHintDef> = {
  nimbus: {
    power: 'nimbus',
    title: 'HR Equipment Issued: Nimbus Cloud',
    desktop: 'Press **{nimbus}{nimbusMouse}** anywhere (even mid-air!) to conjure a bouncy cloud pad. Chain Gust + Nimbus to launch Gary!',
    touch: 'Tap **Nimbus** anywhere (even mid-air!) to conjure a bouncy cloud pad.',
  },
  tether: {
    power: 'tether',
    title: 'HR Equipment Issued: Halo Tether',
    desktop: 'Press **{tether}{tetherMouse}** above Gary or a hazard to latch and swing — tap again to release with momentum!',
    touch: 'Tap **Tether** above Gary or a hazard to latch and swing — tap again to release!',
  },
  chrono: {
    power: 'chrono',
    title: 'HR Equipment Issued: Chrono Bubble',
    desktop: 'Press **{chrono}{chronoMouse}** to freeze hazards & solidify quicksand — **Gust** frozen threats to build a **Time Bomb**, or recast to pop early!',
    touch: 'Tap **Chrono** to freeze hazards & solidify quicksand — swipe **Gust** on frozen threats for a **Time Bomb**, or tap again to pop!',
  },
};

export interface TutorialResetOptions {
  equipmentHint?: EquipmentHintPower | null;
  onEquipmentHintDone?: (power: EquipmentHintPower) => void;
}

/** Pick the first equipped, unlocked, unseen Nimbus/Tether/Chrono power for a non-Sprint eligible climb. */
export function pickUnseenEquipmentHint(
  loadout: readonly PowerKind[],
  isUnlocked: (power: EquipmentHintPower) => boolean,
  seenPowerHints: readonly SpotPowerKind[],
  mode: GameMode,
  eligible: boolean,
): EquipmentHintPower | null {
  if (!eligible || mode === 'sprint') return null;
  for (const power of ['nimbus', 'tether', 'chrono'] as const) {
    if (loadout.includes(power) && isUnlocked(power) && !seenPowerHints.includes(power)) {
      return power;
    }
  }
  return null;
}

export interface TutorialKeyCopy {
  earth: string;
  boulder: string;
  earthMouse: string;
  boulderMouse: string;
  nimbus?: string;
  nimbusMouse?: string;
  tether?: string;
  tetherMouse?: string;
  chrono?: string;
  chronoMouse?: string;
  isTouch: boolean;
}

export interface TutorialCard {
  kind: 'step' | 'done' | 'tip' | 'ack';
  title: string;
  body: string;
  highlight?: TutorialPower;
}

const DONE_FLASH_MS = 1400;
const ACK_FLASH_MS = 2200;
const DEATH_TIP_MS = 4800;
const FAITH_TIP_MS = 4000;
const FAITH_TIP_BODY = 'Out of **Faith** — wait a beat for your halo to refill.';

const SHARED_DEATH_TIPS = {
  drowned: '**Drag ↗** under Gary to scoop him out of the pond — or carry speed to **skim** across!',
  mauled: '**Drag across the bear** — not Gary — to scare it off.',
  spiked: '**Drag ↗** over the chasm, drop a **Boulder** to bury the coin, or fell a tree across.',
  flung: 'Too strong! Try a **shorter drag** — or catch his fall with an **upward gust ↑**.',
  splat: 'Catch big falls with a quick **upward drag ↑** before he lands.',
} satisfies Partial<Record<DeathKind, string>>;

export const DEATH_TIPS_DESKTOP: Record<DeathKind, string> = {
  ...SHARED_DEATH_TIPS,
  flattened: 'Press **{earth}** ahead to block boulders, or **{boulder}{boulderMouse}** to smash them.',
  snowballed: '**Gust** small snowballs back early, smash them, block them, or **Sky-Punt** them with a **Nimbus**.',
  smitten: 'Sky rocks crush Gary too — aim slightly **uphill** of him.',
  zapped: 'Plant an **Earth** (**{earth}**) lightning rod beside Gary for a **Static Surge**, or **gust the cloud** away.',
  stung: '**Gust across the bee swarm** to scatter it — or drop a **{boulder}** on the hive early.',
  toasted: 'Swing Gary over lava with **Tether**, **Gust** him across, or intercept magma bombs mid-air!',
  chomped: 'Drop a **{boulder}** into the Chomper for a **Jawbreaker**, **Gust** it shut, or swing Gary over!',
  quicksunk: 'Solidify quicksand with **{chrono}**, scoop Gary out with **Gust**, or rescue him with **Nimbus** / **Tether**.',
  scorched: 'Block **Solar Prism** lasers with **{earth}** or **{boulder}** for an **Eclipse** shadow, or freeze the prism with **{chrono}**.',
  gonged: 'Freeze **Sun-Dial Pendulums** with **{chrono}** to step across them — or **Gust** Gary safely past the swing!',
  stamped: 'Prop slamming **HR Stamps** open with **{earth}**, bounce them with **{nimbus}**, freeze with **{chrono}**, or **Gust** clear!',
  flared: 'Shield **Sun Flares** from above with **{earth}** (**Sunscreen!**), freeze with **{chrono}**, or **Gust** cleanly between beams!',
  returned: 'Catch Gary over cloud holes with **{nimbus}** / **{tether}**, plug holes with **{earth}**, or **Gust** him cleanly across!',
};

export const DEATH_TIPS_TOUCH: Record<DeathKind, string> = {
  ...SHARED_DEATH_TIPS,
  flattened: 'Tap **Earth** ahead to block boulders, or **Boulder** to smash them.',
  snowballed: '**Gust** small snowballs back early, smash them, block them, or **Sky-Punt** with **Nimbus**.',
  smitten: 'Sky rocks crush Gary too — tap slightly **uphill** of him.',
  zapped: 'Plant an **Earth** lightning rod beside Gary for a **Static Surge**, or **gust the cloud** away.',
  stung: '**Gust across the bee swarm** to scatter it — or tap **Boulder** on the hive early.',
  toasted: 'Swing Gary over lava with **Tether**, **Gust** him across, or intercept magma bombs mid-air!',
  chomped: 'Drop a **Boulder** into the Chomper for a **Jawbreaker**, **Gust** it shut, or swing Gary over!',
  quicksunk: 'Solidify quicksand with **Chrono**, scoop Gary out with **Gust**, or rescue him with **Nimbus** / **Tether**.',
  scorched: 'Block **Solar Prism** lasers with **Earth** or **Boulder** for an **Eclipse** shadow, or freeze the prism with **Chrono**.',
  gonged: 'Freeze **Sun-Dial Pendulums** with **Chrono** to step across them — or **Gust** Gary safely past the swing!',
  stamped: 'Prop slamming **HR Stamps** open with **Earth**, bounce them with **Nimbus**, freeze with **Chrono**, or **Gust** clear!',
  flared: 'Shield **Sun Flares** from above with **Earth** (**Sunscreen!**), freeze with **Chrono**, or **Gust** cleanly between beams!',
  returned: 'Catch Gary over cloud holes with **Nimbus** / **Tether**, plug holes with **Earth**, or **Gust** him cleanly across!',
};

function joinOr(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} or ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}`;
}

/** Hazard-specific death tips when multiple distinct hazards share one DeathKind. */
function causeSpecificDeathTip(
  cause: string,
  equipped: ReadonlySet<TutorialPower> | null,
): { desktop: string; touch: string } | null {
  const has = (power: TutorialPower) => !equipped || equipped.has(power);
  if (CAUSES.fallingTree.includes(cause)) {
    return has('earth')
      ? {
          desktop: '**Gust** a groaning tree to flip its fall, or prop it into a springy ramp with **{earth}**!',
          touch: '**Gust** a groaning tree to flip its fall, or prop it into a springy ramp with **Earth**!',
        }
      : {
          desktop: '**Gust** a groaning tree to flip its fall direction — or **Gust** Gary clear!',
          touch: '**Gust** a groaning tree to flip its fall direction — or **Gust** Gary clear!',
        };
  }
  if (CAUSES.blowhole.includes(cause)) {
    return {
      desktop: 'Ride the **outer steam plume** of a Blowhole to soar upward — keep Gary out of the scalding core!',
      touch: 'Ride the **outer steam plume** of a Blowhole to soar upward — keep Gary out of the scalding core!',
    };
  }
  if (CAUSES.avalanche.includes(cause)) {
    return has('earth')
      ? {
          desktop: '**Gust** an avalanche wave upward to divert it, shelter behind **{earth}**, or **Gust** Gary ahead!',
          touch: '**Gust** an avalanche wave upward to divert it, shelter behind **Earth**, or **Gust** Gary ahead!',
        }
      : {
          desktop: '**Gust** an avalanche wave upward to divert it, or **Gust** Gary ahead to outrun it!',
          touch: '**Gust** an avalanche wave upward to divert it, or **Gust** Gary ahead to outrun it!',
        };
  }
  if (CAUSES.snowballPatch.includes(cause)) {
    return {
      desktop: '**Gust** Gary forward off a rolling snowball ride before it grows too big — clean bailouts keep his speed!',
      touch: '**Gust** Gary forward off a rolling snowball ride before it grows too big — clean bailouts keep his speed!',
    };
  }
  return null;
}

/** Adaptive death tips when the equipped kit lacks a power named by the default copy. */
function loadoutDeathTips(
  kind: DeathKind,
  equipped: ReadonlySet<TutorialPower>,
): { desktop: string; touch: string } | null {
  const has = (power: TutorialPower) => equipped.has(power);
  const desktop: string[] = [];
  const touch: string[] = [];
  const push = (d: string, t: string) => {
    desktop.push(d);
    touch.push(t);
  };

  switch (kind) {
    case 'flattened': {
      if (has('earth')) push('block rolling rocks with **{earth}**', 'block rolling rocks with **Earth**');
      if (has('boulder')) push('smash them with **{boulder}**', 'smash them with **Boulder**');
      if (has('nimbus')) push('**Sky-Punt** them with **{nimbus}**', '**Sky-Punt** them with **Nimbus**');
      if (has('tether')) push('yoink them away with **{tether}**', 'yoink them away with **Tether**');
      return {
        desktop: desktop.length
          ? `Counter rolling rocks: ${joinOr(desktop)} — or **Gust** Gary clear.`
          : '**Gust** Gary clear of rolling rocks.',
        touch: touch.length
          ? `Counter rolling rocks: ${joinOr(touch)} — or **Gust** Gary clear.`
          : '**Gust** Gary clear of rolling rocks.',
      };
    }
    case 'zapped': {
      if (has('earth')) return { desktop: DEATH_TIPS_DESKTOP.zapped, touch: DEATH_TIPS_TOUCH.zapped };
      if (has('nimbus')) {
        return {
          desktop: 'Place a **{nimbus}** Nimbus above Gary to absorb the bolt, or **gust the storm cloud** apart.',
          touch: 'Place a **Nimbus** above Gary to absorb the bolt, or **gust the storm cloud** apart.',
        };
      }
      return {
        desktop: '**Gust the storm cloud** apart before it can zap Gary.',
        touch: '**Gust the storm cloud** apart before it can zap Gary.',
      };
    }
    case 'stung': {
      if (has('boulder')) return { desktop: DEATH_TIPS_DESKTOP.stung, touch: DEATH_TIPS_TOUCH.stung };
      return {
        desktop: '**Gust across the bee swarm** to scatter it — then run past.',
        touch: '**Gust across the bee swarm** to scatter it — then run past.',
      };
    }
    case 'chomped': {
      if (has('boulder')) {
        push('drop a **{boulder}** into it for a **Jawbreaker**', 'drop a **Boulder** into it for a **Jawbreaker**');
      }
      if (has('tether')) push('swing Gary over with **{tether}**', 'swing Gary over with **Tether**');
      if (has('nimbus')) push('bounce Gary over on **{nimbus}**', 'bounce Gary over on **Nimbus**');
      push('**Gust** its jaws shut', '**Gust** its jaws shut');
      return {
        desktop: `Chomper counter: ${joinOr(desktop)}.`,
        touch: `Chomper counter: ${joinOr(touch)}.`,
      };
    }
    case 'toasted': {
      if (has('tether')) push('swing Gary over lava with **{tether}**', 'swing Gary over lava with **Tether**');
      if (has('nimbus')) push('bounce Gary over lava on **{nimbus}**', 'bounce Gary over lava on **Nimbus**');
      if (has('boulder')) {
        push('intercept **Magma Bombs** with **{boulder}**', 'intercept **Magma Bombs** with **Boulder**');
      }
      push('**Gust** him across', '**Gust** him across');
      return {
        desktop: `Lava counter: ${joinOr(desktop)}.`,
        touch: `Lava counter: ${joinOr(touch)}.`,
      };
    }
    case 'snowballed': {
      if (has('boulder')) push('smash them with **{boulder}**', 'smash them with **Boulder**');
      if (has('earth')) push('block them with **{earth}**', 'block them with **Earth**');
      if (has('nimbus')) push('**Sky-Punt** them with **{nimbus}**', '**Sky-Punt** them with **Nimbus**');
      if (has('tether')) push('yoink them with **{tether}**', 'yoink them with **Tether**');
      if (has('chrono')) push('freeze them with **{chrono}**', 'freeze them with **Chrono**');
      return {
        desktop: desktop.length
          ? `**Gust** small snowballs back early, or ${joinOr(desktop)}.`
          : '**Gust** small snowballs back early before they grow too big.',
        touch: touch.length
          ? `**Gust** small snowballs back early, or ${joinOr(touch)}.`
          : '**Gust** small snowballs back early before they grow too big.',
      };
    }
    case 'quicksunk': {
      if (has('chrono')) push('solidify the pit with **{chrono}**', 'solidify the pit with **Chrono**');
      if (has('nimbus')) push('bounce Gary across on **{nimbus}**', 'bounce Gary across on **Nimbus**');
      if (has('tether')) push('yank Gary out with **{tether}**', 'yank Gary out with **Tether**');
      push('scoop him out with **Gust**', 'scoop him out with **Gust**');
      return {
        desktop: `Quicksand rescue: ${joinOr(desktop)}.`,
        touch: `Quicksand rescue: ${joinOr(touch)}.`,
      };
    }
    case 'scorched': {
      if (has('earth')) push('block the beam with **{earth}** for an **Eclipse** shadow', 'block the beam with **Earth** for an **Eclipse** shadow');
      if (has('chrono')) push('freeze the **Solar Prism** with **{chrono}**', 'freeze the **Solar Prism** with **Chrono**');
      if (has('boulder')) push('drop a **{boulder}** to cast a shadow', 'drop a **Boulder** to cast a shadow');
      if (has('nimbus')) push('bounce over the beam on **{nimbus}**', 'bounce over the beam on **Nimbus**');
      push('**Gust** Gary clear of the sweep', '**Gust** Gary clear of the sweep');
      return {
        desktop: `Solar Prism counter: ${joinOr(desktop)}.`,
        touch: `Solar Prism counter: ${joinOr(touch)}.`,
      };
    }
    case 'gonged': {
      if (has('chrono')) push('freeze the **Sun-Dial Pendulum** with **{chrono}** into a bridge', 'freeze the **Sun-Dial Pendulum** with **Chrono** into a bridge');
      if (has('nimbus')) push('bounce cleanly over it on **{nimbus}**', 'bounce cleanly over it on **Nimbus**');
      push('**Gust** Gary past the swing', '**Gust** Gary past the swing');
      return {
        desktop: `Pendulum counter: ${joinOr(desktop)}.`,
        touch: `Pendulum counter: ${joinOr(touch)}.`,
      };
    }
    case 'stamped': {
      if (has('earth')) push('prop the **HR Stamp** open with **{earth}** for **Paper Jam**', 'prop the **HR Stamp** open with **Earth** for **Paper Jam**');
      if (has('nimbus')) push('bounce the stamp back up with **{nimbus}**', 'bounce the stamp back up with **Nimbus**');
      if (has('chrono')) push('freeze it mid-air with **{chrono}**', 'freeze it mid-air with **Chrono**');
      push('**Gust** Gary clear of the red target', '**Gust** Gary clear of the red target');
      return {
        desktop: `Rubber Stamp counter: ${joinOr(desktop)}.`,
        touch: `Rubber Stamp counter: ${joinOr(touch)}.`,
      };
    }
    case 'flared': {
      if (has('earth')) push('raise **{earth}** above Gary as a parasol (**Sunscreen**)', 'raise **Earth** above Gary as a parasol (**Sunscreen**)');
      if (has('chrono')) push('crystallize the **Sun Flare** with **{chrono}**', 'crystallize the **Sun Flare** with **Chrono**');
      if (has('nimbus')) push('vault cleanly over it on **{nimbus}**', 'vault cleanly over it on **Nimbus**');
      push('**Gust** Gary cleanly between beams', '**Gust** Gary cleanly between beams');
      return {
        desktop: `Sun Flare counter: ${joinOr(desktop)}.`,
        touch: `Sun Flare counter: ${joinOr(touch)}.`,
      };
    }
    case 'returned': {
      if (has('nimbus')) push('catch him over the cloud hole with **{nimbus}**', 'catch him over the cloud hole with **Nimbus**');
      if (has('tether')) push('sling him across with **{tether}**', 'sling him across with **Tether**');
      if (has('earth')) push('plug the hole or bridge it with **{earth}**', 'plug the hole or bridge it with **Earth**');
      push('**Gust** Gary cleanly over the drop', '**Gust** Gary cleanly over the drop');
      return {
        desktop: `Return-to-Sender Void counter: ${joinOr(desktop)}.`,
        touch: `Return-to-Sender Void counter: ${joinOr(touch)}.`,
      };
    }
    default:
      return null;
  }
}

export interface TutorialSegment {
  text: string;
  bold: boolean;
}

export function formatTutorialText(template: string, copy: TutorialKeyCopy): string {
  const nimbus = copy.nimbus ?? 'Nimbus';
  const tether = copy.tether ?? 'Tether';
  const chrono = copy.chrono ?? 'Chrono';
  let out = template;
  if (!copy.earthMouse) {
    out = out.replaceAll(' (**{earthMouse}**)', '').replaceAll('({earthMouse})', '');
  }
  return out
    .replaceAll('{earthMouse}', copy.earthMouse)
    .replaceAll('{boulderMouse}', copy.boulderMouse)
    .replaceAll('{nimbusMouse}', copy.nimbusMouse ?? '')
    .replaceAll('{tetherMouse}', copy.tetherMouse ?? '')
    .replaceAll('{chronoMouse}', copy.chronoMouse ?? '')
    .replaceAll('{earth}', copy.earth)
    .replaceAll('{boulder}', copy.boulder)
    .replaceAll('{nimbus}', nimbus)
    .replaceAll('{tether}', tether)
    .replaceAll('{chrono}', chrono);
}

/** Split `**bold**` spans into safe text segments for DOM rendering. */
export function parseTutorialSegments(text: string): TutorialSegment[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  const out: TutorialSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      out.push({ text: part.slice(2, -2), bold: true });
    } else {
      out.push({ text: part, bold: false });
    }
  }
  return out;
}

/**
 * Pure state machine driving real-time Heaven HR tutorial memos and reactive death tips.
 * Zero DOM dependencies so it can be unit-tested headlessly.
 */
export class TutorialState {
  private steps: readonly TutorialStepDef[] = [];
  private equipped: ReadonlySet<TutorialPower> | null = null;
  private done = new Set<string>();
  /** Steps completed via their taught outcome (vs. alternate completion or range skip). */
  private learned = new Set<string>();
  /** Steps retired cleanly by clearing the region via another power or route. */
  private alternateCompleted = new Set<string>();
  private active: { step: TutorialStepDef; shownAt: number } | null = null;
  private flash: { kind: 'done' | 'tip' | 'ack'; title: string; desktop: string; touch: string; until: number; highlight?: TutorialPower } | null = null;
  private shrineTriggered = false;
  private pendingDeathTip: { kind: DeathKind; cause: string } | null = null;
  private faithTipShown = false;
  private enabled = false;
  private dismissed = false;
  private equipmentHint: EquipmentHintPower | null = null;
  private onEquipmentHintDone: ((power: EquipmentHintPower) => void) | undefined;

  reset(sim: Sim, keepDismissed = false, opts?: TutorialResetOptions) {
    const hasChallenge = Object.values(sim.modifiers).some(Boolean);
    this.steps = sim.level.tutorialSteps ?? [];
    this.equipped = Array.isArray(sim.loadout) && sim.loadout.length > 0 ? new Set(sim.loadout) : null;
    this.enabled = this.steps.length > 0 && !hasChallenge && sim.mode !== 'sprint' && !sim.isLocalMp;
    if (!keepDismissed) this.dismissed = false;
    this.done.clear();
    this.learned.clear();
    this.alternateCompleted.clear();
    this.active = null;
    this.flash = null;
    this.shrineTriggered = false;
    this.pendingDeathTip = null;
    this.faithTipShown = false;
    const candidateHint = opts?.equipmentHint ?? null;
    this.equipmentHint =
      candidateHint && sim.mode !== 'sprint' && (!this.equipped || this.equipped.has(candidateHint))
        ? candidateHint
        : null;
    this.onEquipmentHintDone = opts?.onEquipmentHintDone;
    // Skip steps Gary already started past (e.g. ?at=2400 dev jump) or referencing an unequipped power.
    for (const step of this.steps) {
      if (step.trigger.kind === 'range' && sim.gary.x > step.trigger.maxX) {
        this.done.add(step.id);
      } else if (this.usesUnequippedPower(step)) {
        this.done.add(step.id);
      }
    }
  }

  private usesUnequippedPower(step: TutorialStepDef): boolean {
    if (!this.equipped) return false;
    if (step.highlight && !this.equipped.has(step.highlight)) return true;
    if (step.complete.kind === 'power' && !this.equipped.has(step.complete.power)) return true;
    if (step.complete.kind === 'counter' && step.complete.power && !this.equipped.has(step.complete.power)) return true;
    return false;
  }

  get learnedIds(): ReadonlySet<string> {
    return this.learned;
  }

  get alternateIds(): ReadonlySet<string> {
    return this.alternateCompleted;
  }

  dismiss() {
    this.dismissed = true;
    this.active = null;
    this.flash = null;
    if (this.equipmentHint) {
      const doneHint = this.equipmentHint;
      this.equipmentHint = null;
      this.onEquipmentHintDone?.(doneHint);
    }
  }

  get isActive() {
    return this.enabled && !this.dismissed;
  }

  onEvents(events: readonly SimEvent[], now: number) {
    if (this.equipmentHint && !this.dismissed) {
      for (const e of events) {
        const matchedHint =
          (this.equipmentHint === 'nimbus' && e.type === 'nimbusSpawn') ||
          (this.equipmentHint === 'tether' && e.type === 'tetherSpawn') ||
          (this.equipmentHint === 'chrono' && e.type === 'chronoSpawn');
        if (matchedHint) {
          const power = this.equipmentHint;
          const def = EQUIPMENT_HINTS[power];
          this.equipmentHint = null;
          this.onEquipmentHintDone?.(power);
          this.flash = {
            kind: 'done',
            title: def.title,
            desktop: 'Nice save! Heaven HR approves.',
            touch: 'Nice save! Heaven HR approves.',
            until: now + DONE_FLASH_MS,
          };
          break;
        }
      }
    }
    if (!this.isActive) return;
    // Death always takes precedence over any completion celebration in the same tick.
    const diedThisBatch = events.some((e) => e.type === 'death');
    if (diedThisBatch && (this.flash?.kind === 'done' || this.flash?.kind === 'ack')) {
      this.flash = null;
    }
    for (const e of events) {
      if (e.type === 'shrine') {
        this.shrineTriggered = true;
      } else if (e.type === 'death') {
        this.pendingDeathTip = { kind: e.kind, cause: e.cause };
        if (this.flash?.kind === 'done' || this.flash?.kind === 'ack') this.flash = null;
      } else if (e.type === 'respawn' && this.pendingDeathTip) {
        const { kind, cause } = this.pendingDeathTip;
        this.pendingDeathTip = null;
        const specific = causeSpecificDeathTip(cause, this.equipped);
        const adaptive = specific ?? (this.equipped ? loadoutDeathTips(kind, this.equipped) : null);
        this.flash = {
          kind: 'tip',
          title: 'Field Tip',
          desktop: adaptive?.desktop ?? DEATH_TIPS_DESKTOP[kind],
          touch: adaptive?.touch ?? DEATH_TIPS_TOUCH[kind],
          until: now + DEATH_TIP_MS,
        };
      } else if (e.type === 'denied' && !this.faithTipShown) {
        // Let a completion celebration finish; the low-Faith tip waits for next cast if needed.
        if (this.flash?.kind !== 'done') {
          this.faithTipShown = true;
          this.flash = {
            kind: 'tip',
            title: 'Low Faith',
            desktop: FAITH_TIP_BODY,
            touch: FAITH_TIP_BODY,
            until: now + FAITH_TIP_MS,
          };
        }
      }

      if (!this.active || diedThisBatch) continue;
      const { step } = this.active;
      const c = step.complete;
      if (c.kind === 'counter') {
        const counterMatch =
          e.type === 'hazardCounter' &&
          e.hazard === c.hazard &&
          (!c.power || e.power === c.power) &&
          (!c.outcomes || c.outcomes.includes(e.outcome));
        if (counterMatch) {
          this.completeActive(now, true, c.doneDesktop, c.doneTouch);
          continue;
        }
        // Neutral cast acknowledgement when the player fires the power without countering a hazard yet.
        const castMatch =
          (c.power === 'earth' && e.type === 'pillar') ||
          (c.power === 'boulder' && e.type === 'boulderLanded' && e.god);
        if (castMatch && (c.ackDesktop || c.ackTouch) && this.flash?.kind !== 'done') {
          this.flash = {
            kind: 'ack',
            title: step.title,
            desktop: c.ackDesktop ?? c.ackTouch ?? '',
            touch: c.ackTouch ?? c.ackDesktop ?? '',
            until: now + ACK_FLASH_MS,
            highlight: step.highlight,
          };
        }
        continue;
      }
      const matched =
        (c.kind === 'power' && c.power === 'gust' && e.type === 'gust') ||
        (c.kind === 'power' && c.power === 'earth' && e.type === 'pillar') ||
        (c.kind === 'power' && c.power === 'boulder' && e.type === 'boulderLanded' && e.god) ||
        (c.kind === 'power' && c.power === 'nimbus' && e.type === 'nimbusSpawn') ||
        (c.kind === 'power' && c.power === 'tether' && e.type === 'tetherSpawn') ||
        (c.kind === 'power' && c.power === 'chrono' && e.type === 'chronoSpawn');
      if (matched) {
        this.completeActive(now, true);
      }
    }
  }

  /** Advance state for the current tick and return the card to render (or null when hidden). */
  update(sim: Sim, copy: TutorialKeyCopy): TutorialCard | null {
    const now = sim.now;
    // Expire any finished flash.
    if (this.flash && now >= this.flash.until) this.flash = null;

    if (sim.won) {
      this.active = null;
      this.flash = null;
      return null;
    }
    if (!sim.gary.alive) return null;

    if (this.flash?.kind === 'done') {
      return {
        kind: 'done',
        title: this.flash.title,
        body: formatTutorialText(copy.isTouch ? this.flash.touch : this.flash.desktop, copy),
      };
    }

    if (this.equipmentHint && !this.dismissed) {
      const def = EQUIPMENT_HINTS[this.equipmentHint];
      return {
        kind: 'tip',
        title: def.title,
        body: formatTutorialText(copy.isTouch ? def.touch : def.desktop, copy),
        highlight: def.power,
      };
    }

    if (!this.isActive) return null;

    const x = sim.gary.x;

    // Retire any range-triggered tutorial prompts Gary already flew or sped past so skipped lessons never stall UI.
    for (const step of this.steps) {
      if (this.done.has(step.id)) continue;
      if (step.trigger.kind === 'range' && x > step.trigger.maxX) {
        if (this.active?.step.id === step.id) {
          this.active = null;
          if (this.flash?.kind === 'ack') this.flash = null;
        }
        this.done.add(step.id);
        this.alternateCompleted.add(step.id);
      }
    }

    // Evaluate completion or range-exit of the currently active step.
    if (this.active) {
      const { step, shownAt } = this.active;
      const c = step.complete;
      if (c.kind === 'pastX' && x >= c.x) {
        this.completeActive(now, true);
      } else if (c.kind === 'timer' && now - shownAt >= c.ms) {
        this.completeActive(now, false);
      } else if (step.trigger.kind === 'range' && x > step.trigger.maxX) {
        this.completeActive(now, false, undefined, undefined, true);
      }
    }

    // Activate the next eligible step if none is currently active.
    if (!this.active) {
      const next = this.pickNextStep(x);
      if (next) {
        this.active = { step: next, shownAt: now };
        // If Gary walked into a new tutorial beat, yield any stale respawn tip or ack.
        if (this.flash?.kind === 'ack') this.flash = null;
        if (this.flash?.kind === 'tip' && next.trigger.kind === 'range' && x > next.trigger.minX + 120) {
          this.flash = null;
        }
      }
    }

    // Show a fresh HR death tip or neutral cast acknowledgement before falling back to the zone hint.
    if (this.flash?.kind === 'tip' || this.flash?.kind === 'ack') {
      return {
        kind: this.flash.kind,
        title: this.flash.title,
        body: formatTutorialText(copy.isTouch ? this.flash.touch : this.flash.desktop, copy),
        highlight: this.flash.highlight ?? this.active?.step.highlight,
      };
    }

    if (!this.active) return null;
    const { step } = this.active;
    return {
      kind: 'step',
      title: step.title,
      body: formatTutorialText(copy.isTouch ? step.touch : step.desktop, copy),
      highlight: step.highlight,
    };
  }

  private completeActive(
    now: number,
    celebrate: boolean,
    doneDesktop?: string,
    doneTouch?: string,
    alternate = false,
  ) {
    if (!this.active) return;
    const { step } = this.active;
    this.done.add(step.id);
    if (alternate) this.alternateCompleted.add(step.id);
    else this.learned.add(step.id);
    this.active = null;
    if (celebrate) {
      this.flash = {
        kind: 'done',
        title: step.title,
        desktop: doneDesktop ?? 'Nice save! Heaven HR approves.',
        touch: doneTouch ?? doneDesktop ?? 'Nice save! Heaven HR approves.',
        until: now + DONE_FLASH_MS,
      };
    }
  }

  private pickNextStep(x: number): TutorialStepDef | null {
    // Shrine tip fires once as soon as the player earns their first shrine.
    if (this.shrineTriggered) {
      const shrineStep = this.steps.find((s) => s.trigger.kind === 'shrine' && !this.done.has(s.id));
      if (shrineStep) return shrineStep;
    }

    for (const step of this.steps) {
      if (this.done.has(step.id)) continue;
      if (step.trigger.kind !== 'range') continue;
      if (x < step.trigger.minX || x > step.trigger.maxX) continue;
      const bypassed = step.bypassAfterX !== undefined && x >= step.bypassAfterX;
      if (step.after && !this.done.has(step.after) && !bypassed) continue;
      return step;
    }
    return null;
  }
}
