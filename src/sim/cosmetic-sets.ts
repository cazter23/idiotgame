import {
  GARY_SKINS, DIVINE_FX_THEMES, EARTH_SKINS, BOULDER_SKINS, NIMBUS_SKINS, TETHER_SKINS,
  CHRONO_SKINS, SHRINE_MONUMENTS, isSkinUnlocked, isPowerFxUnlocked, isEarthSkinUnlocked,
  isBoulderSkinUnlocked, isNimbusSkinUnlocked, isTetherSkinUnlocked, isChronoSkinUnlocked,
  isShrineUnlocked, type CareerState,
} from './citations';
import { isPowerUnlocked } from './progression';
import type { PowerKind } from './powers';

export const CATALOG = {
  gary: GARY_SKINS, gust: DIVINE_FX_THEMES, earth: EARTH_SKINS, boulder: BOULDER_SKINS,
  nimbus: NIMBUS_SKINS, tether: TETHER_SKINS, chrono: CHRONO_SKINS, shrines: SHRINE_MONUMENTS,
};
export type Slot = PowerKind | 'gary' | 'shrines';
export type Piece = { [K in Slot]: { slot: K; id: typeof CATALOG[K][number]['id'] } }[Slot];

export interface CosmeticSet {
  name: string;
  color: number;
  pieces: readonly Piece[];
}

export const COLLECTIONS: readonly CosmeticSet[] = [
  { name: 'Breakfast Club', color: 0xffb32f, pieces: [
    { slot: 'gary', id: 'beekeeper' }, { slot: 'earth', id: 'pancakes' },
    { slot: 'boulder', id: 'cheese' }, { slot: 'nimbus', id: 'donut' },
  ] },
  { name: 'Heaven HR', color: 0xec5544, pieces: [
    { slot: 'gary', id: 'safety' }, { slot: 'earth', id: 'cabinet' },
    { slot: 'shrines', id: 'watercooler' }, { slot: 'chrono', id: 'heaven-hr' },
  ] },
  { name: 'Cosmic Disaster', color: 0x9961eb, pieces: [
    { slot: 'gary', id: 'tinfoil' }, { slot: 'boulder', id: 'meteor' },
    { slot: 'nimbus', id: 'ufo' }, { slot: 'chrono', id: 'universe' },
  ] },
  { name: 'Sweet Release', color: 0xf658a1, pieces: [
    { slot: 'gary', id: 'tourist' }, { slot: 'nimbus', id: 'jello' },
    { slot: 'tether', id: 'candy' }, { slot: 'chrono', id: 'bubblegum' },
  ] },
  { name: 'Divine Luxury', color: 0x32c3c6, pieces: [
    { slot: 'gary', id: 'deity' }, { slot: 'earth', id: 'crystal' },
    { slot: 'gust', id: 'aurora' }, { slot: 'shrines', id: 'goldengary' },
  ] },
  { name: 'Sun & Sand', color: 0xf0b24a, pieces: [
    { slot: 'gary', id: 'nomad' }, { slot: 'chrono', id: 'hourglass' },
    { slot: 'shrines', id: 'oasis' }, { slot: 'tether', id: 'lasso' },
  ] },
  { name: 'Overtime Approved', color: 0x2f4570, pieces: [
    { slot: 'gary', id: 'executive' }, { slot: 'tether', id: 'velvetRope' },
    { slot: 'shrines', id: 'approvedStamp' }, { slot: 'chrono', id: 'heaven-hr' },
  ] },
  { name: 'Lava Luau', color: 0xff6a2b, pieces: [
    { slot: 'gary', id: 'tiki' }, { slot: 'gust', id: 'volcanic' },
    { slot: 'shrines', id: 'tikiAltar' }, { slot: 'tether', id: 'vine' },
  ] },
];

export function pieceOwned(state: CareerState, piece: Piece) {
  if (piece.slot !== 'gary' && piece.slot !== 'shrines' && !isPowerUnlocked(state, piece.slot)) return false;
  switch (piece.slot) {
    case 'gary': return isSkinUnlocked(state, piece.id);
    case 'gust': return isPowerFxUnlocked(state, piece.id);
    case 'earth': return isEarthSkinUnlocked(state, piece.id);
    case 'boulder': return isBoulderSkinUnlocked(state, piece.id);
    case 'nimbus': return isNimbusSkinUnlocked(state, piece.id);
    case 'tether': return isTetherSkinUnlocked(state, piece.id);
    case 'chrono': return isChronoSkinUnlocked(state, piece.id);
    case 'shrines': return isShrineUnlocked(state, piece.id);
  }
}

export const EQUIPMENT = {
  gary: 'equippedSkin', gust: 'equippedPowerFx', earth: 'equippedEarthSkin',
  boulder: 'equippedBoulderSkin', nimbus: 'equippedNimbusSkin', tether: 'equippedTetherSkin',
  chrono: 'equippedChronoSkin', shrines: 'equippedShrine',
} as const;

export function wornSet(state: CareerState) {
  return COLLECTIONS.find(set => set.pieces.every(piece => state[EQUIPMENT[piece.slot]] === piece.id && pieceOwned(state, piece)));
}
