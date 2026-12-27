import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, smooth } from './kit';

/** The sea lies along the east edge, out by this many tiles at each row. */
const shoreAt = (y: number): number => Math.round(6 + 2 * Math.sin(y / 6) + 3 * smooth(40, 52, y));
const sea = coast('east', shoreAt);

/** The fjord itself: a long inlet that runs west from the sea along the northern third, narrowing as it goes. */
const inlet = (x: number, y: number): number => {
  const centre = 15.5 + 1.5 * Math.sin(x / 5);
  const half = 1.2 + 2.4 * smooth(26, 46, x);
  return Math.abs(y - centre) - half;
};

/** Level 1 for the Norse, "The Fjord": deep water between steep rock, a fertile shelf in the south, forest on the slopes. */
export function fjordTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    const wet = inlet(x, y);
    if (x >= 24 && wet < 0) return T.water;
    // the walls of the fjord are bare rock
    if (x >= 20 && wet < 3.5 && noise(x, y, 4, 71) > 0.22) return T.rock;
    // a shelf of good ground in the south, above the strand
    if (y > 32 && x > 8 && x < 42 && noise(x, y, 6, 72) > 0.36) return T.fertile;
    const forest = noise(x, y, 7, 73) * 0.7 + noise(x, y, 3, 74) * 0.3;
    const rock = noise(x, y, 6, 75) * 0.6 + noise(x, y, 2.5, 76) * 0.4;
    if (rock > 0.68) return T.rock;
    if (forest > 0.52 && (y < 24 || y > 46 || x < 14)) return T.forest;
    return T.grass;
  });
  return meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8);
}
