import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, smooth, rim } from './kit';

/** Where the road comes in: from the south, with the sea behind the town to the west. */
export const MIROBRIGA_ENTRY = { x: 36, y: 59, side: 'south' } as const;

/** Tiles of sea out from the west edge at each row: the Atlantic shore, with a sheltered bay in the middle. */
const shoreAt = (y: number): number => Math.round(6 + 2.4 * Math.sin(y / 8) + 4 * smooth(18, 27, y) * (1 - smooth(34, 43, y)));
const sea = coast('west', shoreAt);

/** Level 4, "Mirobriga": hills running down to the coast, a sanctuary on the hilltop, and a harbour in the bay. */
export function mirobrigaTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    // a strand of open ground runs the length of the shore, where the quays go
    if (x < shoreAt(y) + 3) return T.grass;
    // the sanctuary crowns the hill in the north-west, with bare rock about it
    if (patch(x, y, 22, 14, 4.5, 51, 6) || patch(x, y, 47, 20, 3.2, 52)) return T.rock;
    if (patch(x, y, 19, 44, 7.5, 53, 9) || patch(x, y, 50, 40, 7, 54, 9) || patch(x, y, 33, 24, 5.5, 55, 8) || patch(x, y, 11, 30, 3.5, 56)) return T.fertile;
    const rock = noise(x, y, 5, 57) * 0.6 + noise(x, y, 2.5, 58) * 0.4;
    if (rock > 0.7) return T.rock;
    const forest = noise(x, y, 6, 59) * 0.7 + noise(x, y, 3, 60) * 0.3;
    if (forest > 0.62) return T.forest;
    return T.grass;
  });
  return rim(meadowAt(tiles, core, MIROBRIGA_ENTRY, 20, 9), core, 213, { fertile: 0.66 });
}
