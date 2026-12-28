import { CATALOG, COLLECTIONS, pieceOwned, type CosmeticSet, type Piece } from '../../sim/cosmetic-sets';
import type {
  BoulderSkinId,
  CareerState,
  ChronoSkinId,
  EarthSkinId,
  GarySkinId,
  NimbusSkinId,
  PowerFxId,
  ShrineMonumentId,
  TetherSkinId,
} from '../../sim/citations';
import type { CareerStore } from '../career-store';
import { el, type LockerCardUi } from './types';

export interface PieceCardLookup {
  skinCards: ReadonlyMap<GarySkinId, LockerCardUi>;
  powerCards: ReadonlyMap<PowerFxId, LockerCardUi>;
  earthCards: ReadonlyMap<EarthSkinId, LockerCardUi>;
  boulderCards: ReadonlyMap<BoulderSkinId, LockerCardUi>;
  nimbusCards: ReadonlyMap<NimbusSkinId, LockerCardUi>;
  tetherCards: ReadonlyMap<TetherSkinId, LockerCardUi>;
  chronoCards: ReadonlyMap<ChronoSkinId, LockerCardUi>;
  shrineCards: ReadonlyMap<ShrineMonumentId, LockerCardUi>;
}

export function pieceCard(piece: Piece, lookup: PieceCardLookup): LockerCardUi | undefined {
  switch (piece.slot) {
    case 'gary': return lookup.skinCards.get(piece.id);
    case 'shrines': return lookup.shrineCards.get(piece.id);
    case 'gust': return lookup.powerCards.get(piece.id);
    case 'earth': return lookup.earthCards.get(piece.id);
    case 'boulder': return lookup.boulderCards.get(piece.id);
    case 'nimbus': return lookup.nimbusCards.get(piece.id);
    case 'tether': return lookup.tetherCards.get(piece.id);
    case 'chrono': return lookup.chronoCards.get(piece.id);
  }
}

export interface PieceInspectionActions {
  resetFilterAndYaw(): void;
  selectGary(id: GarySkinId): void;
  selectShrine(id: ShrineMonumentId): void;
  selectPowerFx(id: PowerFxId): void;
  selectEarthSkin(id: EarthSkinId): void;
  selectBoulderSkin(id: BoulderSkinId): void;
  selectNimbusSkin(id: NimbusSkinId): void;
  selectTetherSkin(id: TetherSkinId): void;
  selectChronoSkin(id: ChronoSkinId): void;
  finish(): void;
}

export function inspectPiece(piece: Piece, actions: PieceInspectionActions) {
  actions.resetFilterAndYaw();
  if (piece.slot === 'gary') {
    actions.selectGary(piece.id);
  } else if (piece.slot === 'shrines') {
    actions.selectShrine(piece.id);
  } else {
    switch (piece.slot) {
      case 'gust': actions.selectPowerFx(piece.id); break;
      case 'earth': actions.selectEarthSkin(piece.id); break;
      case 'boulder': actions.selectBoulderSkin(piece.id); break;
      case 'nimbus': actions.selectNimbusSkin(piece.id); break;
      case 'tether': actions.selectTetherSkin(piece.id); break;
      case 'chrono': actions.selectChronoSkin(piece.id); break;
    }
  }
  actions.finish();
}

export interface CollectionsRenderHost {
  sets: HTMLElement;
  detail: HTMLElement;
  career: CareerStore;
  pieceCard(piece: Piece): LockerCardUi | undefined;
  inspectPiece(piece: Piece): void;
  equipCollection(set: CosmeticSet): void;
}

export function renderCollections(host: CollectionsRenderHost, state: Readonly<CareerState>) {
  host.sets.replaceChildren();
  host.detail.replaceChildren();
  el('b', '', host.detail).textContent = 'Wear a full set to fly its pennant on Gary’s pack.';
  for (const set of COLLECTIONS) {
    const owned = set.pieces.filter(piece => pieceOwned(state, piece)).length;
    const card = el('section', 'collection', host.sets);
    card.style.setProperty('--set-color', '#' + set.color.toString(16).padStart(6, '0'));
    const head = el('div', 'collection-head', card);
    el('strong', '', head).textContent = set.name;
    el('span', '', head).textContent = `${owned} / ${set.pieces.length}`;
    if (owned === set.pieces.length) {
      const equip = el('button', 'collection-equip', head);
      equip.type = 'button';
      equip.disabled = host.career.collection === set;
      equip.textContent = equip.disabled ? 'Wearing ✓' : 'Equip set';
      equip.addEventListener('click', () => host.equipCollection(set));
    }
    const row = el('div', 'collection-pieces', card);
    for (const piece of set.pieces) {
      const item = CATALOG[piece.slot].find(entry => entry.id === piece.id)!;
      const button = el('button', 'collection-piece', row);
      button.type = 'button';
      button.dataset.piece = piece.id;
      button.classList.toggle('owned', pieceOwned(state, piece));
      const icon = el('span', '', button);
      const tile = host.pieceCard(piece)?.button.querySelector('.wardrobe-tile-icon');
      icon.innerHTML = tile?.innerHTML ?? '';
      el('span', '', button).textContent = item.name;
      button.addEventListener('click', () => host.inspectPiece(piece));
    }
  }
}
