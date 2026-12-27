import { MAP_SIZE, T, idx } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, ridge, smooth } from './kit';

/** The sea (the Schlei and the Baltic) lies along the north edge. */
const shoreAt = (x: number): number => Math.round(4 + 2 * Math.sin(x / 6) + 4 * smooth(34, 52, x));
const sea = coast('north', shoreAt);

/** The Danevirke: an earth rampart across the south, with three gaps where the roads go through. */
const RAMPART = (x: number): number => 47 + 1.4 * Math.sin(x / 7);
export const HEDEBY_GAPS = [[8, 13], [27, 32], [45, 50]] as const;

/** Level 3 (war) for the Norse, "Hedeby": flat land at the head of an inlet, with a rampart to the south that raiders come through. */
export function hedebyTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    const wall = ridge(x, y, 'y', RAMPART, HEDEBY_GAPS, 2.2, 121);
    if (wall === 'rock') return T.rock;
    if (wall === 'pass') return T.grass;
    // a stone or two on the flat, enough for a mine
    if (patch(x, y, 40, 18, 3, 122, 4) || patch(x, y, 14, 20, 2.6, 123, 3)) return T.rock;
    // broad flat fields, and woods further out
    if (y > 8 && y < 44 && noise(x, y, 6, 124) > 0.5) return T.fertile;
    const forest = noise(x, y, 6, 125) * 0.7 + noise(x, y, 3, 126) * 0.3;
    if (forest > 0.64 && (y > 40 || x > 46)) return T.forest;
    return T.grass;
  });
  // the gaps run clear to the south edge
  for (const [a, b] of HEDEBY_GAPS)
    for (let x = a; x <= b; x++) for (let y = Math.floor(RAMPART(x)) + core.y; y < MAP_SIZE; y++) if (tiles[idx(x + core.x, y)] === T.rock) tiles[idx(x + core.x, y)] = T.grass;
  return meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8);
}
