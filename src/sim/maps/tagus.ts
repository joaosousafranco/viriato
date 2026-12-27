import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, smooth, rim } from './kit';

/** Tiles of sea in from the south edge at each column: a narrow shore in the west, the wide mouth of the Tagus in the east. */
const shoreAt = (x: number): number => Math.round(7 + 2 * Math.sin(x / 6) + 9 * smooth(30, 48, x));
const sea = coast('south', shoreAt);

/**
 * The Norse level "The Tagus Camp" (844): the raiders' camp on the north shore of the river mouth, a wide shallow bay to the
 * south and east, pine and rock on the hills behind, and good ground along the river flats.
 */
export function tagusTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    // the flats behind the shore are the farmland
    const flat = y > 36 && y < 59 - shoreAt(x) - 1 && noise(x, y, 7, 91) > 0.3;
    if (flat) return T.fertile;
    // a strand of open ground for the jetties
    if (y > 59 - shoreAt(x) - 3) return T.grass;
    // the serra to the north is rock and pine
    const hill = smooth(26, 6, y);
    const rock = noise(x, y, 5, 92) * 0.6 + noise(x, y, 2.5, 93) * 0.4 + hill * 0.18;
    if (rock > 0.72) return T.rock;
    const forest = noise(x, y, 6, 94) * 0.7 + noise(x, y, 3, 95) * 0.3 + hill * 0.12;
    if (forest > 0.58) return T.forest;
    if (y > 22 && y < 38 && noise(x, y, 6, 96) > 0.5) return T.fertile;
    return T.grass;
  });
  return rim(meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8), core, 220, { fertile: 0.68, clear: 0.45 });
}
