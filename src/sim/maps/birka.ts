import { CORE_SIZE, T } from '../types';
import { Core, meadowAt, noise, paintMap, patch, rim } from './kit';

/** The island of the lake: a round of land, ringed by water, with one causeway to the shore. */
const CENTRE = { x: 39, y: 30 };
const ISLAND = 16;
const RING = 21.5;
/** The river that drains the lake out through the north edge. */
const outflow = (y: number): number => 39 + 2 * Math.sin(y / 4);

/** Level 4 for the Norse, "Birka": a trading town on an island in a great lake. No sea touches it: ships leave by the river out to the north. */
export function birkaTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const away = Math.hypot(x - CENTRE.x, y - CENTRE.y);
    // the ring of lake water round the island, broken by the causeway the road runs along
    // (the lake stops short of the east edge, so the river is the only water that touches the border)
    if (away >= ISLAND && away < RING && x < CORE_SIZE - 4 && !(x < CENTRE.x && Math.abs(y - 30) <= 2)) return T.water;
    // the river out to the north edge
    if (y < 10 && Math.abs(x - outflow(y)) < 1.8) return T.water;
    // the hill of ore on the island
    if (patch(x, y, 47, 22, 3.8, 131, 4) || patch(x, y, 20, 12, 2.8, 132, 3)) return T.rock;
    // the good ground of the island is a broad belt, the shore has some too
    if (away < ISLAND - 2 && noise(x, y, 5, 133) > 0.36) return T.fertile;
    if (patch(x, y, 8, 48, 5, 134, 6) || patch(x, y, 10, 10, 4, 135, 5)) return T.fertile;
    const forest = noise(x, y, 6, 136) * 0.7 + noise(x, y, 3, 137) * 0.3;
    // the entry road runs along y = 30: no forest on it
    if (forest > 0.58 && y !== 30 && (away > RING || away < ISLAND - 6)) return T.forest;
    return T.grass;
  });
  return rim(meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8), core, 217, { fertile: 0.66 });
}
