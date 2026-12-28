import type { PowerKind, SpotPowerKind } from '../sim/powers';
import type { SimEvent } from '../sim/sim';

/**
 * Pure mapping from live simulation events to newly unlocked spot powers that have
 * been genuinely cast (so NEW badges clear on confirmed use, never on hover/preview).
 */
export function castPowersFromEvents(events: readonly SimEvent[]): SpotPowerKind[] {
  const used = new Set<SpotPowerKind>();
  for (const event of events) {
    switch (event.type) {
      case 'pillar':
        used.add('earth');
        break;
      case 'boulderLanded':
        if (event.god) used.add('boulder');
        break;
      case 'nimbusSpawn':
        used.add('nimbus');
        break;
      case 'tetherSpawn':
        used.add('tether');
        break;
      case 'chronoSpawn':
        used.add('chrono');
        break;
    }
  }
  return [...used];
}

/** Pick the first equipped, newly unlocked spot power for the one-time HUD arrival highlight. */
export function pickNewPowerForHud(
  loadout: readonly PowerKind[],
  isPowerNew: (power: PowerKind) => boolean,
): SpotPowerKind | null {
  for (const power of loadout) {
    if (power !== 'gust' && isPowerNew(power)) return power;
  }
  return null;
}

/** Build a compact, high-contrast Heaven HR "NEW" ribbon/badge element. */
export function createNewBadge(label = 'NEW', className = 'hr-new-badge'): HTMLElement {
  const badge = document.createElement('span');
  badge.className = className;
  badge.textContent = label;
  badge.setAttribute('aria-label', 'New unlock');
  return badge;
}
