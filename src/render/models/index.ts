// Public model barrel: all callers import from './models' exactly as before the split.

export { COLORS } from './shared';
export type { DecorStyle } from './shared';
export type { BearRig, GoatRig, MarmotGagParts, MarmotRig } from './creatures';
export { MARMOT_GAG_BUILDERS, makeBear, makeGoat, makeMarmot } from './creatures';
export type { BeehiveRig, BeeRig } from './hazards';
export {
  ROCK_REACH_STEPS,
  makeBeehive,
  makeCartoonBee,
  fitRockToCircle,
  makeBoulder,
  makeSparkle,
  makeStormCloud,
  makeCoin,
  makeFish,
} from './hazards';
export {
  makeTree,
  makeRock,
  makeSnowyRock,
  makeSnowDrift,
  makeIceSpire,
  makeSkiFence,
  makePalmTree,
  makeJungleFern,
  makeBasaltColumn,
  makeCharredStump,
  makeBroadleafTree,
  makeBush,
  makeGrassTuft,
  makeFlowers,
  makeLilypad,
  makeStump,
  makeCampTent,
  makeCampfire,
  makeCampPack,
  makeCloud,
} from './props';
export type { SignOpts } from './landmarks';
export { makeShrine, makeGrave, makeSign, makeSummitFlag } from './landmarks';
