import { GameState, KINDS, MAP_SIZE } from '../sim/types';

/** The beds and one-off voices of the town, each given a level from 0 to 1. */
export const LAYERS = ['fire', 'work', 'market', 'building', 'water', 'nature', 'crowd'] as const;
export type Layer = (typeof LAYERS)[number];
export type Mix = Record<Layer, number>;
/** The part of the map in view: its middle in tiles, and roughly how far it reaches. */
export interface MixView {
  x: number;
  z: number;
  radius: number;
}

const WATER = 2;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * What the town sounds like from where the player is looking. Reads only the state: the same state and view
 * always give the same mix. Everything is weighted by distance, so panning to a fire brings it in and away fades it.
 * While paused the town is silent (only the music plays).
 */
export function cityMix(s: GameState, view: MixView, paused: boolean): Mix {
  const mix: Mix = { fire: 0, work: 0, market: 0, building: 0, water: 0, nature: 0, crowd: 0 };
  if (paused) return mix;
  const reach = Math.max(1, view.radius);
  const near = (x: number, y: number): number => {
    const d = Math.hypot(x - view.x, y - view.z);
    return d >= reach ? 0 : 1 - d / reach;
  };

  let built = 0;
  for (const b of s.buildings) {
    const size = KINDS[b.kind].size;
    const w = near(b.x + size / 2, b.y + size / 2);
    if (w === 0) continue;
    built += w;
    if (b.burn > 0) mix.fire += w * 0.8;
    else if (b.kind === 'market' && b.staffed) mix.market += w * 0.5;
    else if (b.kind !== 'house' && b.staffed && b.workers > 0) mix.work += w * 0.35;
    if (b.build?.started) mix.building += w * 0.6;
  }
  for (const k of s.walkers) {
    const w = near(k.x, k.y);
    if (w === 0) continue;
    if (k.work && k.site) mix.building += w * 0.6;
    if (k.role !== 'fleeing') mix.crowd += w * 0.08;
  }

  // water: a sparse look at the tiles around the view
  const step = Math.max(1, Math.floor(reach / 10));
  let wet = 0;
  const x0 = Math.floor(view.x - reach);
  const y0 = Math.floor(view.z - reach);
  for (let y = y0; y <= view.z + reach; y += step)
    for (let x = x0; x <= view.x + reach; x += step) {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      if (s.tiles[y * MAP_SIZE + x] === WATER) wet += near(x, y);
    }
  mix.water = wet / 6;
  mix.nature = 1 - built / 12;
  for (const l of LAYERS) mix[l] = clamp(mix[l]);
  mix.crowd = mix.crowd < 0.15 ? 0 : mix.crowd;
  return mix;
}
