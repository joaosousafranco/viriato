import { T } from '../types';
import { Core, River, meadow, noise, paintMap, patch } from './kit';

/** The Anas: a broad river from the north edge to the south edge, wide enough to need a bridge. */
export const emeritaRiver: River = (y) => ({ x: 34 + 4.5 * Math.sin(y / 10 + 0.5), half: 3.4 });

/** Level 7, "Emerita Augusta": a broad river plain, the town on the west bank and rich land across the water. */
export function emeritaTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const river = emeritaRiver(y);
    const shore = Math.abs(x - river.x) - river.half;
    if (shore < 0) return T.water;
    // the river plain is farmland on both banks, richest on the far side
    if (shore < 5 + noise(0, y, 6, 141) * 3 && noise(x, y, 5, 142) > (x > river.x ? 0.22 : 0.45)) return T.fertile;
    if (patch(x, y, 50, 14, 6, 143, 8) || patch(x, y, 49, 46, 6.5, 144, 8) || patch(x, y, 10, 50, 4, 145, 6)) return T.fertile;
    const rock = noise(x, y, 5, 146) * 0.6 + noise(x, y, 2.5, 147) * 0.4;
    if (rock > 0.74) return T.rock;
    const forest = noise(x, y, 6, 148) * 0.7 + noise(x, y, 3, 149) * 0.3;
    if (forest > 0.66) return T.forest;
    return T.grass;
  });
  return meadow(tiles, core, 22, 24, 37);
}
