import type { GarySkinId } from './citations';

export type HatIconKind =
  | 'marmot'
  | 'beanie'
  | 'bucket'
  | 'veil'
  | 'goggles'
  | 'crashHelmet'
  | 'tinfoil'
  | 'wizard'
  | 'cloud'
  | 'hardHat'
  | 'stuntHelmet'
  | 'pithHelmet'
  | 'tikiHeadband'
  | 'desertHood'
  | 'execCap'
  | 'halo';

export interface SkinSwatch {
  hat: string;
  shirt: string;
  shorts: string;
  accent: string;
}

export interface GarySkinMeta {
  hatIcon: HatIconKind;
  swatch: SkinSwatch;
}

/** Pure UI/poster display metadata for Gary outfits (kept free of Three.js so UI never imports render code). */
export const GARY_SKIN_META: Record<GarySkinId, GarySkinMeta> = {
  classic: {
    hatIcon: 'beanie',
    swatch: { hat: '#e0473c', shirt: '#f2b134', shorts: '#3b6bb5', accent: '#d9952a' },
  },
  marmot: {
    hatIcon: 'marmot',
    swatch: { hat: '#b76233', shirt: '#db8840', shorts: '#703e33', accent: '#813c23' },
  },
  tourist: {
    hatIcon: 'bucket',
    swatch: { hat: '#f2dfad', shirt: '#28b5b5', shorts: '#e0c080', accent: '#168b91' },
  },
  beekeeper: {
    hatIcon: 'veil',
    swatch: { hat: '#e6d5a9', shirt: '#e6d5a9', shorts: '#e6d5a9', accent: '#c4ad79' },
  },
  skipro: {
    hatIcon: 'goggles',
    swatch: { hat: '#26d0ce', shirt: '#e83e8c', shorts: '#24345c', accent: '#26d0ce' },
  },
  crashtest: {
    hatIcon: 'crashHelmet',
    swatch: { hat: '#f4c430', shirt: '#f4c430', shorts: '#2b2e38', accent: '#2b2e38' },
  },
  tinfoil: {
    hatIcon: 'tinfoil',
    swatch: { hat: '#d8e2ec', shirt: '#5c5882', shorts: '#323c54', accent: '#403c64' },
  },
  safety: {
    hatIcon: 'hardHat',
    swatch: { hat: '#f5d72d', shirt: '#d9f22b', shorts: '#2a3c5c', accent: '#9bad18' },
  },
  wizard: {
    hatIcon: 'wizard',
    swatch: { hat: '#392b7a', shirt: '#392b7a', shorts: '#221b4d', accent: '#d6a936' },
  },
  cloudhopper: {
    hatIcon: 'cloud',
    swatch: { hat: '#f5fbff', shirt: '#6ec6f5', shorts: '#eef6ff', accent: '#eef6ff' },
  },
  stunt: {
    hatIcon: 'stuntHelmet',
    swatch: { hat: '#f7f4ec', shirt: '#f7f4ec', shorts: '#d63638', accent: '#d63638' },
  },
  explorer: {
    hatIcon: 'pithHelmet',
    swatch: { hat: '#e2d2a8', shirt: '#8c9b56', shorts: '#5e5342', accent: '#4f5e34' },
  },
  tiki: {
    hatIcon: 'tikiHeadband',
    swatch: { hat: '#8c5630', shirt: '#e8524a', shorts: '#d4b483', accent: '#45d6c2' },
  },
  nomad: {
    hatIcon: 'desertHood',
    swatch: { hat: '#e8d3a4', shirt: '#e3c07a', shorts: '#b88952', accent: '#2b9c98' },
  },
  executive: {
    hatIcon: 'execCap',
    swatch: { hat: '#2b3450', shirt: '#223456', shorts: '#2b2f3d', accent: '#d9a33a' },
  },
  silver: {
    hatIcon: 'halo',
    swatch: { hat: '#d6e1ee', shirt: '#f2f7fc', shorts: '#7f93ad', accent: '#d4dfec' },
  },
  deity: {
    hatIcon: 'halo',
    swatch: { hat: '#ffd24a', shirt: '#ffd24a', shorts: '#e5a620', accent: '#e5a620' },
  },
};

export function getSkinSwatch(skinId: GarySkinId): SkinSwatch {
  return GARY_SKIN_META[skinId].swatch;
}
