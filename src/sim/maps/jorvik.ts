import { T } from '../types';
import { Core, River, meadowAt, noise, paintMap, patch } from './kit';

/** The Ouse: slow and broad, from the north edge to the south edge, past the east of the town. */
export const jorvikRiver: River = (y) => ({ x: 46 + 3 * Math.sin(y / 9 + 1), half: 2.6 });

/** Level 5 (war) for the Norse, "Jórvík": a fortified town on a river across a flat vale, with bands of rivals coming from the north and the south. */
export function jorvikTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const river = jorvikRiver(y);
    const shore = Math.abs(x - river.x) - river.half;
    if (shore < 0) return T.water;
    // water-meadows on the near bank
    if (x < river.x && y > 40 && noise(x, y, 4, 151) > 0.76) return T.water;
    // a low ridge of rock to the north-west, a scatter in the south
    if (patch(x, y, 22, 8, 4.5, 152, 5) || patch(x, y, 30, 52, 3, 153, 4)) return T.rock;
    // the vale is flat and rich
    if (x < river.x && shore < 14 + noise(0, y, 6, 154) * 4 && noise(x, y, 5, 155) > 0.3) return T.fertile;
    if (patch(x, y, 52, 14, 4, 156, 5) || patch(x, y, 12, 48, 5, 157, 6)) return T.fertile;
    const forest = noise(x, y, 6, 158) * 0.7 + noise(x, y, 3, 159) * 0.3;
    if (forest > 0.6 && (y < 14 || y > 44 || x < 10)) return T.forest;
    return T.grass;
  });
  return meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8);
}
