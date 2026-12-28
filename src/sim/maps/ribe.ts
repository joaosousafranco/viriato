import { T } from '../types';
import { Core, River, coast, meadowAt, noise, paintMap, patch, smooth } from './kit';

/** The sea lies along the south edge, a few tiles deep, with a low shore. */
const shoreAt = (x: number): number => Math.round(4 + 1.5 * Math.sin(x / 7));
const sea = coast('south', shoreAt);

/** The Ribe Å: a slow river from the north edge, winding across the marsh to the sea. */
export const ribeRiver: River = (y) => ({ x: 40 + 4 * Math.sin(y / 8) + 3 * smooth(30, 56, y), half: 1.7 + 1.2 * smooth(30, 56, y) });

/** Level 2 for the Norse, "Ribe": a market on a marsh at the mouth of a river, with little rock. */
export function ribeTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    const river = ribeRiver(y);
    if (Math.abs(x - river.x) < river.half) return T.water;
    // the marsh: pools and creeks about the river mouth
    if (y > 36 && x > 22 && noise(x, y, 4.5, 101) > 0.67) return T.water;
    // a little rock, on the one low rise
    if (patch(x, y, 12, 12, 3.4, 102, 4) || patch(x, y, 22, 53, 2.6, 103, 3)) return T.rock;
    // good ground along the river and in the dry patches
    if (Math.abs(x - river.x) < river.half + 6 && noise(x, y, 5, 104) > 0.4) return T.fertile;
    if (patch(x, y, 12, 48, 5, 105, 6) || patch(x, y, 28, 14, 4.5, 106, 6)) return T.fertile;
    const forest = noise(x, y, 6, 107) * 0.7 + noise(x, y, 3, 108) * 0.3;
    if (forest > 0.62) return T.forest;
    return T.grass;
  });
  return meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8);
}
