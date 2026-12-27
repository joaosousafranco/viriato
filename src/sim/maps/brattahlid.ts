import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, rim } from './kit';

/** The sea lies along the south edge, and one arm of the fjord runs far up into the land east of the middle. */
const shoreAt = (x: number): number => Math.round(8 + 2 * Math.sin(x / 6) + 24 * Math.exp(-(((x - 45) / 4) ** 2)));
const sea = coast('south', shoreAt);

/**
 * Level 7 for the Norse, "Brattahlíð": a green strip between the fjord and the rock of Greenland. There is grass and some
 * good land, rock in plenty, and only one thin stand of driftwood and dwarf birch on the shore to build a first ship from.
 */
export function brattahlidTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    // the ice-worn heights behind the farms
    if (y < 11 + 6 * (noise(x, y, 8, 131) - 0.5) || patch(x, y, 52, 24, 5, 132, 5) || patch(x, y, 7, 17, 4, 133, 4)) return T.rock;
    // the stand on the shore
    if (Math.abs(x - 20) <= 2 && y >= 44 && y <= 46 && !(x === 18 && y === 44) && !(x === 22 && y === 46)) return T.forest;
    if (noise(x, y, 6, 134) * 0.6 + noise(x, y, 2.5, 135) * 0.4 > 0.76) return T.rock;
    if (patch(x, y, 30, 20, 6, 136, 6) || patch(x, y, 12, 40, 5, 137, 5) || patch(x, y, 34, 42, 5, 138, 6)) return T.fertile;
    return T.grass;
  });
  return rim(meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8), core, 219, { fertile: 0.7 });
}
