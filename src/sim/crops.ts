import { Building, Kind, PRODUCES } from './types';
import { CART_LOAD, GOODS_LOAD } from './walkers';

/** Farms whose fields show the crop coming on. */
export const CROP_KINDS: Kind[] = ['farm', 'orchard', 'olivegrove', 'vineyard'];

/** 0 just harvested, 1 sprouting, 2 growing, 3 ripe. */
export type CropStage = 0 | 1 | 2 | 3;

/** How far along the crop is, read off what the farm has ready to cart. Null for anything that grows no crop. */
export function cropStage(b: Building): CropStage | null {
  if (!CROP_KINDS.includes(b.kind)) return null;
  const p = b.food / (PRODUCES[b.kind] === 'food' ? CART_LOAD : GOODS_LOAD);
  return p < 0.12 ? 0 : p < 0.45 ? 1 : p < 0.8 ? 2 : 3;
}
