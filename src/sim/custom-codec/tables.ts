import type { CustomItemKind } from '../custom-level';
import { ALL_CUSTOM_ITEM_KINDS } from '../custom-registry';
import type { MovingPlatformStyle, PlatformStyle } from '../level';

export const CUSTOM_CODE_PREFIX = 'KGA1_';
export const CUSTOM_CODE_PREFIX_V2 = 'KGA2_';

export const MAX_ENCODED_CHARS = 32_768;
export const MAX_DECOMPRESSED_BYTES = 65_536;
export const LZ_WINDOW = 4095;
export const LZ_MIN_MATCH = 3;
export const LZ_MAX_MATCH = 18;

export const BIOME_MIN_X = -2000;
export const BIOME_MAX_X = 50_000;

// Indices 0..24 MUST stay frozen for KGA1_ backwards compatibility.
export const ITEM_KINDS_V1_COUNT = 25;
export const ITEM_KINDS: readonly CustomItemKind[] = [
  'pond',
  'chasm',
  'lavaPit',
  'quicksand',
  'bear',
  'goat',
  'beehive',
  'chomper',
  'fallingTree',
  'geyser',
  'blowhole',
  'boulderZone',
  'snowballZone',
  'lavaVent',
  'crumbleBridge',
  'platform',
  'movingPlatform',
  'rotatingSlab',
  'updraft',
  'mushroom',
  'storm',
  'iceZone',
  'windZone',
  'sign',
  'split',
  // v2 additions (indices 25..42)
  'dustDevil',
  'sunPendulum',
  'solarPrism',
  'avalanche',
  'cornice',
  'snowballPatch',
  'starlightDome',
  'sunFlare',
  'rubberStamp',
  'soulTube',
  'hallMonitor',
  'powderZone',
  'screeZone',
  'prop',
  'checkpoint',
  'triggerPad',
  'quipTrigger',
  'gravityZone',
];

export const CODEC_ITEM_KINDS: readonly CustomItemKind[] = ITEM_KINDS;

/** Verify `ITEM_KINDS` stays 1:1 and order-locked with `ALL_CUSTOM_ITEM_KINDS` for wire compatibility. */
export function assertCodecItemKindsInSync(
  codecKinds: readonly CustomItemKind[] = ITEM_KINDS,
  registryKinds: readonly CustomItemKind[] = ALL_CUSTOM_ITEM_KINDS,
): void {
  if (
    codecKinds.length !== registryKinds.length ||
    codecKinds.some((kind, i) => kind !== registryKinds[i])
  ) {
    throw new Error(
      `custom-codec ITEM_KINDS is out of sync with custom-registry ALL_CUSTOM_ITEM_KINDS (${codecKinds.length} vs ${registryKinds.length}).`,
    );
  }
}
assertCodecItemKindsInSync();

export const BRIDGE_STYLES: readonly ('basalt' | 'alpine')[] = ['basalt', 'alpine'];
export const ANCHOR_SIDES: readonly ('left' | 'right')[] = ['left', 'right'];
export const WATERFALL_KINDS: readonly ('water' | 'lava')[] = ['water', 'lava'];
export const WATERFALL_STYLES: readonly ('meadow' | 'cliff')[] = ['meadow', 'cliff'];
export const PLATFORM_STYLES: readonly PlatformStyle[] = ['sandstone', 'wood', 'ice', 'basalt', 'celestial', 'bamboo'];
export const MOVING_STYLES: readonly MovingPlatformStyle[] = ['counterweight', 'gondola', 'basalt', 'cloudLift'];
export const MOVING_TRIGGERS: readonly ('cycle' | 'weight')[] = ['cycle', 'weight'];
export const SLAB_MODES: readonly ('seesaw' | 'continuous')[] = ['seesaw', 'continuous'];
