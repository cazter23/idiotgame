// How every hazard looks: one view per kind, next to the sim's src/sim/hazards/. To add one, see "Adding a hazard"
// in AGENTS.md.

import type { Hazard, HazardKind } from '../../sim/hazards';
import type { HazardView } from './view';
import { POND_VIEW } from './pond-view';
import { BEAR_VIEW } from './bear-view';
import { GOAT_VIEW } from './goat-view';
import { BEEHIVE_VIEW } from './beehive-view';
import { CHASM_VIEW } from './chasm-view';
import { BOULDER_VIEW } from './boulder-view';
import { SNOWBALL_VIEW } from './snowball-view';
import { SNOWBALL_PATCH_VIEW } from './snowball-patch-view';
import { AVALANCHE_VIEW } from './avalanche-view';
import { CORNICE_VIEW } from './cornice-view';
import { FALLING_TREE_VIEW } from './falling-tree-view';
import { GEYSER_VIEW } from './geyser-view';
import { CHOMPER_VIEW } from './chomper-view';
import { LAVA_PIT_VIEW } from './lava-pit-view';
import { BLOWHOLE_VIEW } from './blowhole-view';
import { LAVA_BOMB_VIEW } from './lava-bomb-view';
import { CRUMBLE_BRIDGE_VIEW } from './crumble-bridge-view';
import { MOVING_PLATFORM_VIEW } from './moving-platform-view';
import { ROTATING_SLAB_VIEW } from './rotating-slab-view';
import { SUN_PENDULUM_VIEW } from './sun-pendulum-view';
import { SOLAR_PRISM_VIEW } from './solar-prism-view';
import { UPDRAFT_VIEW } from './updraft-view';
import { MUSHROOM_VIEW } from './mushroom-view';
import { DUST_DEVIL_VIEW } from './dust-devil-view';
import { QUICKSAND_VIEW } from './quicksand-view';
import { STORM_VIEW } from './storm-view';
import { RUBBER_STAMP_VIEW } from './rubber-stamp-view';
import { SOUL_TUBE_VIEW } from './soul-tube-view';
import { HALL_MONITOR_VIEW } from './hall-monitor-view';
import { STARLIGHT_DOME_VIEW } from './starlight-dome-view';
import { SUN_FLARE_VIEW } from './sun-flare-view';
import { LURE_SIGN_VIEW } from './lure-sign-view';

export type { Follower, HazardView, StaticScene } from './view';

const VIEWS: { [K in HazardKind]: HazardView<never> } = {
  pond: POND_VIEW,
  bear: BEAR_VIEW,
  goat: GOAT_VIEW,
  beehive: BEEHIVE_VIEW,
  chasm: CHASM_VIEW,
  boulder: BOULDER_VIEW,
  snowball: SNOWBALL_VIEW,
  snowballPatch: SNOWBALL_PATCH_VIEW,
  avalanche: AVALANCHE_VIEW,
  cornice: CORNICE_VIEW,
  fallingTree: FALLING_TREE_VIEW,
  geyser: GEYSER_VIEW,
  chomper: CHOMPER_VIEW,
  lava: LAVA_PIT_VIEW,
  blowhole: BLOWHOLE_VIEW,
  lavaBomb: LAVA_BOMB_VIEW,
  crumbleBridge: CRUMBLE_BRIDGE_VIEW,
  movingPlatform: MOVING_PLATFORM_VIEW,
  rotatingSlab: ROTATING_SLAB_VIEW,
  sunPendulum: SUN_PENDULUM_VIEW,
  solarPrism: SOLAR_PRISM_VIEW,
  updraft: UPDRAFT_VIEW,
  mushroom: MUSHROOM_VIEW,
  dustDevil: DUST_DEVIL_VIEW,
  quicksand: QUICKSAND_VIEW,
  storm: STORM_VIEW,
  rubberStamp: RUBBER_STAMP_VIEW,
  soulTube: SOUL_TUBE_VIEW,
  hallMonitor: HALL_MONITOR_VIEW,
  starlightDome: STARLIGHT_DOME_VIEW,
  sunFlare: SUN_FLARE_VIEW,
  lureSign: LURE_SIGN_VIEW,
};

/** How a hazard looks. */
export function viewOf(h: Hazard): HazardView<Hazard> {
  return VIEWS[h.kind] as unknown as HazardView<Hazard>;
}
