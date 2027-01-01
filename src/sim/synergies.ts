// Backwards-compatible barrel re-exporting all cross-power & hazard synergy APIs.

export {
  ALL_SYNERGY_KINDS,
  type PerilState,
  type SynergyContext,
  type SynergyCooldowns,
  type SynergyKind,
} from './synergies/types';

export {
  applyClutchBonus,
  awardSynergy,
  bankFrozenFromBoulder,
  clearFeather,
  releaseGaryTrap,
  resolveFeather,
  resolveGaryPillarContact,
  resolvePillarBoulderHit,
  resolvePondSplashChain,
  stepFeatherLanding,
} from './synergies/core';

export {
  resolveAuditorCrosswind,
  resolveGust,
  stepCrosswind,
} from './synergies/gust';

export {
  resolveChronoRelease,
  stepChronoInteractions,
  stepNimbusInteractions,
  stepTetherInteractions,
} from './synergies/constructs';
