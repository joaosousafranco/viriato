import { MAP_SIZE, T, idx } from '../types';
import { Core, meadow, noise, paintMap, patch, ridge, rim } from './kit';

/** The ridge that shuts the mining town off from the east, with three passes through it. */
const CREST = (y: number): number => 43 + 1.8 * Math.sin(y / 6.5);
export const VIPASCA_PASSES = [[10, 14], [28, 32], [46, 50]] as const;

/** Level 5 (war), "Vipasca": dry rocky hills with ore, a ridge to the east and raiders coming through its passes. */
export function vipascaTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    // a few small springs: the land is dry
    if (patch(x, y, 22, 22, 1.8, 81) || patch(x, y, 15, 40, 1.8, 82) || patch(x, y, 33, 36, 1.5, 83)) return T.water;
    const wall = ridge(x, y, 'x', CREST, VIPASCA_PASSES, 2.6, 84);
    if (wall === 'rock') return T.rock;
    if (wall === 'pass') return T.grass;
    // the ore fields lie beyond the ridge, and in outcrops on this side
    const rock = noise(x, y, 5, 85) * 0.6 + noise(x, y, 2.5, 86) * 0.4;
    if (rock > (x > CREST(y) ? 0.5 : 0.7)) return T.rock;
    if (patch(x, y, 29, 19, 6, 87, 8) || patch(x, y, 30, 43, 6.5, 88, 8) || patch(x, y, 33, 31, 4.5, 89, 6) || patch(x, y, 10, 15, 3.5, 92)) return T.fertile;
    const forest = noise(x, y, 6, 90) * 0.7 + noise(x, y, 3, 91) * 0.3;
    if (forest > 0.66) return T.forest;
    return T.grass;
  });
  // every pass runs on to the east edge: clear the outcrops that would wall one in
  for (const [a, b] of VIPASCA_PASSES)
    for (let y = a; y <= b; y++) for (let x = Math.ceil(CREST(y)) + core.x; x < MAP_SIZE; x++) if (tiles[idx(x, y + core.y)] === T.rock) tiles[idx(x, y + core.y)] = T.grass;
  return rim(meadow(tiles, core, 24, 24, 36), core, 214, { fertile: 0.68 });
}
