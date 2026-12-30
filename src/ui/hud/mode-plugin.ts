import type { Renderer } from '../../render/renderer';
import type { SimModeId } from '../../sim/game-mode';
import type { PowerKind } from '../../sim/powers';
import type { Sim, SimEvent } from '../../sim/sim';
import type { CoopInputConfig } from '../coop-input';
import type { Input } from '../input';
import type { SprintRecord } from '../run-records';
import type { GamepadBindings, GamepadScheme, Keybinds } from '../settings';

export interface HudHintSettings {
  readonly keybinds: Keybinds;
  readonly gamepadScheme: GamepadScheme;
  readonly gamepadBindings: GamepadBindings;
  readonly swapMousePowers: boolean;
}

export type CalloutTone = 'gold' | 'sky' | 'ember';

export interface HudSpeechPosition {
  readonly x: number;
  readonly y: number;
  readonly head: { x: number; y: number } | null;
  readonly speaking: boolean;
  readonly sinking: boolean;
  readonly shout: boolean;
  readonly viewWidth: number;
}

export interface HudPluginHost {
  readonly root: HTMLElement;
  readonly topBar: HTMLElement;
  readonly tray: HTMLElement;
  readonly ascent: HTMLElement;
  readonly primaryBubble: HTMLElement;
  readonly anchors: {
    readonly faithRow: HTMLElement;
    readonly devotion: HTMLElement;
    readonly route: HTMLElement;
    readonly drown: HTMLElement;
    readonly deathCard: HTMLElement;
    readonly requisition: HTMLElement;
  };
  setPrimaryTeamStyle(active: boolean): void;
  getPowerSlot(kind: PowerKind): HTMLElement | undefined;
  getPowerHint(kind: PowerKind): HTMLElement | undefined;
  getLoadout(): readonly PowerKind[];
  getCoopInput(): CoopInputConfig | null;
  getHintSettings(): HudHintSettings;
  getSprintReference(): SprintRecord | null;
  queueCallout(text: string, tone: CalloutTone, x: number, y: number): void;
  clearDeathCard(): void;
  flashFaithRefund(amount: number): void;
  prefersReducedMotion(): boolean;
}

export interface HudModePlugin {
  readonly id: SimModeId;
  mount(host: HudPluginHost): HudModePluginInstance;
}

export interface HudModePluginInstance {
  setActive(active: boolean, sim?: Sim): void;
  /** Add persistent slot markup when the core rebuilds its tray. */
  decoratePowerSlot?(kind: PowerKind, slot: HTMLElement): void;
  onLoadoutChanged?(loadout: readonly PowerKind[]): void;
  onSettingsChanged?(): void;
  onCoopInputChanged?(config: CoopInputConfig | null): void;
  onSprintReferenceChanged?(record: SprintRecord | null): void;
  reset?(sim?: Sim): void;
  /** Handle an event in queue order. Returning true consumes its default HUD action. */
  handleEvent?(event: SimEvent, now: number, sim?: Sim): boolean;
  getDeathHint?(sim?: Sim): string | undefined;
  getGustPreviewCost?(sim: Sim, preview?: Input): number;
  onEvents?(events: readonly SimEvent[], now: number, sim?: Sim): void;
  update?(sim: Sim, renderer: Renderer, preview: Input | undefined, minCost: number): void;
  syncControlHints?(sim: Sim): boolean;
  getDevotionOverride?(sim: Sim): { streak: number; tier: number; hideBadge?: boolean } | undefined;
  getSlotSuspendedUntil?(sim: Sim, kind: PowerKind): number;
  getSlotDepleted?(sim: Sim, kind: PowerKind, suspended: boolean, cost: number): boolean;
  readonly hideStats?: boolean;
  layoutSpeech?(sim: Sim, renderer: Renderer, primary: HudSpeechPosition): { x: number; y: number };
}

const plugins = new Map<SimModeId, HudModePlugin>();
export const HUD_MODE_PLUGINS: ReadonlyMap<SimModeId, HudModePlugin> = plugins;

export function registerHudModePlugin(plugin: HudModePlugin): () => void {
  const { id } = plugin;
  if (plugins.has(id)) throw new Error(`HUD mode plugin already registered: ${id}`);
  plugins.set(id, plugin);
  let registered = true;
  return () => {
    if (!registered) return;
    plugins.delete(id);
    registered = false;
  };
}

export function resolveHudPluginIds(sim?: Sim): readonly [SimModeId?, SimModeId?] {
  const id = sim?.modeId ?? sim?.mode;
  // Direct Sim launches can pair a non-default traversal format with another mode.
  const traversal = sim?.mode;
  return [id, traversal !== 'casual' && traversal !== id ? traversal : undefined];
}
