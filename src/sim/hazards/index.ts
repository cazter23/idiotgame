// Every hazard in the game. Each lives in its own file, with everything it does: how Gary gets lured in, how it
// kills him, what it does when things hit it, how his ragdoll flies. To add one, see "Adding a hazard" in AGENTS.md.

import type { HazardType } from './hazard';
import { POND_TYPE } from './pond';
import { BEAR_TYPE } from './bear';
import { GOAT_TYPE } from './goat';
import { BEEHIVE_TYPE } from './beehive';
import { CHASM_TYPE } from './chasm';
import { BOULDER_TYPE } from './boulder';
import { SNOWBALL_TYPE } from './snowball';
import { SNOWBALL_PATCH_TYPE } from './snowball-patch';
import { AVALANCHE_TYPE } from './avalanche';
import { CORNICE_TYPE } from './cornice';
import { FALLING_TREE_TYPE } from './falling-tree';
import { GEYSER_TYPE } from './geyser';
import { CHOMPER_TYPE } from './chomper';
import { LAVA_PIT_TYPE } from './lava-pit';
import { BLOWHOLE_TYPE } from './blowhole';
import { LAVA_BOMB_TYPE } from './lava-bomb';
import { CRUMBLE_BRIDGE_TYPE } from './crumble-bridge';
import { MOVING_PLATFORM_TYPE } from './moving-platform';
import { ROTATING_SLAB_TYPE } from './rotating-slab';
import { SUN_PENDULUM_TYPE } from './sun-pendulum';
import { SOLAR_PRISM_TYPE } from './solar-prism';
import { UPDRAFT_TYPE } from './updraft';
import { MUSHROOM_TYPE } from './mushroom';
import { DUST_DEVIL_TYPE } from './dust-devil';
import { QUICKSAND_TYPE } from './quicksand';
import { STORM_TYPE } from './storm';
import { RUBBER_STAMP_TYPE } from './rubber-stamp';
import { SOUL_TUBE_TYPE } from './soul-tube';
import { HALL_MONITOR_TYPE } from './hall-monitor';
import { STARLIGHT_DOME_TYPE } from './starlight-dome';
import { SUN_FLARE_TYPE } from './sun-flare';

export * from './hazard';
export { Pond } from './pond';
export { Bear } from './bear';
export { Goat, type GoatState } from './goat';
export { Beehive, type BeehiveState } from './beehive';
export { Chasm } from './chasm';
export { RollingBoulder, BoulderZone, skyRock } from './boulder';
export { GrowingSnowball, SnowballZone } from './snowball';
export { SnowballPatch, type SnowballPatchState } from './snowball-patch';
export { Avalanche, type AvalancheState, type AvalancheMass } from './avalanche';
export { Cornice, type CorniceState } from './cornice';
export { FallingTree, TREE_PIVOT_OFFSET_PX, type FallingTreeState } from './falling-tree';
export { HotSpringGeyser, geyserEruptEnvelope, type GeyserPhase } from './geyser';
export { ChomperPlant, type ChomperState } from './chomper';
export { LavaPit } from './lava-pit';
export {
  VolcanicBlowhole,
  BLOWHOLE_CORE_HEIGHT_RATIO,
  blowholeEnvelope,
  type BlowholePhase,
} from './blowhole';
export { LavaVent, LavaBomb } from './lava-bomb';
export { CrumbleBridge, type BridgeState } from './crumble-bridge';
export { MovingPlatform } from './moving-platform';
export { RotatingSlab } from './rotating-slab';
export { SunPendulum } from './sun-pendulum';
export { SolarPrism, rayAabb, rayCircle, rayObb, raySegment } from './solar-prism';
export { ThermalUpdraft } from './updraft';
export { BounceMushroom } from './mushroom';
export { DustDevil } from './dust-devil';
export { QuicksandPit } from './quicksand';
export { StormCloud } from './storm';
export { CosmicRubberStamp, type RubberStampState } from './rubber-stamp';
export { PneumaticSoulTube, evalQuadBezier, type SoulTubeRoute, type SoulTubeState } from './soul-tube';
export { WingedHallMonitor, type HallMonitorState } from './hall-monitor';
export { StarlightDome } from './starlight-dome';
export { NervousSunFlare, type SunFlarePhase } from './sun-flare';

/** Every kind of hazard. The Sim builds the level's hazards in this order, so their ids and update order follow it. */
export const HAZARD_TYPES: readonly HazardType[] = [
  POND_TYPE,
  BEAR_TYPE,
  GOAT_TYPE,
  BEEHIVE_TYPE,
  CHASM_TYPE,
  BOULDER_TYPE,
  SNOWBALL_TYPE,
  SNOWBALL_PATCH_TYPE,
  AVALANCHE_TYPE,
  CORNICE_TYPE,
  FALLING_TREE_TYPE,
  GEYSER_TYPE,
  CHOMPER_TYPE,
  LAVA_PIT_TYPE,
  BLOWHOLE_TYPE,
  LAVA_BOMB_TYPE,
  CRUMBLE_BRIDGE_TYPE,
  MOVING_PLATFORM_TYPE,
  ROTATING_SLAB_TYPE,
  SUN_PENDULUM_TYPE,
  SOLAR_PRISM_TYPE,
  UPDRAFT_TYPE,
  MUSHROOM_TYPE,
  DUST_DEVIL_TYPE,
  QUICKSAND_TYPE,
  STORM_TYPE,
  RUBBER_STAMP_TYPE,
  SOUL_TUBE_TYPE,
  HALL_MONITOR_TYPE,
  STARLIGHT_DOME_TYPE,
  SUN_FLARE_TYPE,
];
