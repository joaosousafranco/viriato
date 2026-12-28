import { T } from '../types';
import { Core, meadow, noise, paintMap, patch, rim } from './kit';

/** Level 3, "Pax Julia" (id plain): wide fields, and no water but a few far springs. */
export function plainTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (patch(x, y, 33, 11, 2.8, 31) || patch(x, y, 46, 49, 3.2, 32) || patch(x, y, 53, 17, 2, 33)) return T.water;
    if (patch(x, y, 16, 14, 8.5, 34, 11) || patch(x, y, 19, 48, 8.5, 35, 11) || patch(x, y, 41, 31, 9, 36, 12)) return T.fertile;
    const rock = noise(x, y, 4, 37) * 0.6 + noise(x, y, 2, 38) * 0.4;
    if (rock > 0.72) return T.rock;
    const forest = noise(x, y, 5, 39) * 0.65 + noise(x, y, 2, 40) * 0.35;
    if ((x > 30 || y < 14 || y > 46) && forest > 0.66) return T.forest;
    return T.grass;
  });
  return rim(meadow(tiles, core, 24, 23, 37), core, 212, { fertile: 0.55 });
}
