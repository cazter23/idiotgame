import type Matter from 'matter-js';
import type { CoopConfig, PlayerSlot } from '../coop';
import type { ModeCapabilities } from '../game-mode';
import type { Gary } from '../gary';
import type { Hazard } from '../hazards/hazard';
import type { GameMode, LevelDef } from '../level';
import type { GodPowers, PowerKind } from '../powers';
import type { Modifiers, SimEvent, SummitGagKind, WindState } from '../sim';

export type SynergyKind =
  | 'bullseye'
  | 'lightningRod'
  | 'beeSabotage'
  | 'ricochet'
  | 'pondSplash'
  | 'skyPunt'
  | 'superBoing'
  | 'staticCushion'
  | 'corkPop'
  | 'slingshot'
  | 'trapeze'
  | 'wreckingBall'
  | 'meteorCatch'
  | 'jawbreaker'
  | 'timeBomb'
  | 'chronoStep'
  | 'slipstream'
  | 'dustSurf'
  | 'eclipse'
  | 'paperJam'
  | 'expressMail'
  | 'haloHop'
  | 'sunscreen';

/** Single source of truth for every cross-power & hazard synergy kind. */
export const ALL_SYNERGY_KINDS: readonly SynergyKind[] = [
  'bullseye',
  'lightningRod',
  'beeSabotage',
  'ricochet',
  'pondSplash',
  'skyPunt',
  'superBoing',
  'staticCushion',
  'corkPop',
  'slingshot',
  'trapeze',
  'wreckingBall',
  'meteorCatch',
  'jawbreaker',
  'timeBomb',
  'chronoStep',
  'slipstream',
  'dustSurf',
  'eclipse',
  'paperJam',
  'expressMail',
  'haloHop',
  'sunscreen',
];

export interface PerilState {
  since: number | null;
  last: number;
  helped: boolean;
  helper: PowerKind;
  helperActor?: PlayerSlot;
  clutch: boolean;
}

export interface SynergyCooldowns {
  lastSurfCalloutAt: number;
  lastTailwindZealAt: number;
  lastClutchAt: number;
  lastClutchAtByActor?: Record<PlayerSlot, number>;
}

/** Narrow context required by cross-power, Nimbus, gust-tech, and windbreak synergy resolvers. */
export interface SynergyContext {
  readonly world: Matter.World;
  readonly level: LevelDef;
  readonly mode: GameMode;
  readonly capabilities: Readonly<ModeCapabilities>;
  readonly modifiers: Readonly<Modifiers>;
  readonly coop?: CoopConfig;
  readonly gary: Gary;
  readonly garys: readonly Gary[];
  readonly powers: GodPowers;
  readonly hazards: readonly Hazard[];
  readonly won: boolean;
  readonly wind: WindState;
  readonly peril: PerilState;
  perilFor?(g: Gary): PerilState;
  readonly synergyCooldowns: SynergyCooldowns;
  hazardFor(body: Matter.Body): Hazard | undefined;
  afterStep?(fn: () => void): void;
  emit(event: SimEvent): void;
  message(text: string, ms?: number): void;
  boostZeal(amount: number): void;
  onFeatherLanding(): void;
  onClutchSave(actor?: PlayerSlot, target?: Gary): void;
  notePowerContact?(actor: PlayerSlot | undefined, now: number, target?: Gary, kind?: PowerKind): void;
  onSummitPowerTouch(combo: boolean, power?: PowerKind): void;
  onSummitGag?(kind: SummitGagKind, x: number, y: number): void;
}
