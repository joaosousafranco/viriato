import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, smooth, rim } from './kit';

/** The sea lies along the east edge, with a bay cut deep into the shore about the middle. */
const shoreAt = (y: number): number => Math.round(5 + 2 * Math.sin(y / 5) + 9 * Math.exp(-(((y - 34) / 6) ** 2)) + 3 * smooth(46, 56, y));
const sea = coast('east', shoreAt);

/** Level 3 (peace) for the Norse, "Kaupang": a market town on a bay, with soapstone in the hills behind and forest on the slopes. */
export function kaupangTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    // outcrops of soapstone behind the strand, and a hill to the north
    if (patch(x, y, 36, 12, 5.5, 111, 6) || patch(x, y, 28, 50, 4.5, 112, 5) || patch(x, y, 46, 22, 3, 113, 4)) return T.rock;
    const rock = noise(x, y, 6, 114) * 0.6 + noise(x, y, 2.5, 115) * 0.4;
    if (rock > 0.74) return T.rock;
    // flat land by the bay, a little of it good
    if (patch(x, y, 38, 38, 6, 116, 7) || patch(x, y, 14, 14, 4.5, 117, 6) || patch(x, y, 16, 49, 5, 118, 6)) return T.fertile;
    const forest = noise(x, y, 7, 119) * 0.7 + noise(x, y, 3, 120) * 0.3;
    if (forest > 0.56 && (y < 22 || y > 44 || x < 12)) return T.forest;
    return T.grass;
  });
  return rim(meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8), core, 216, { fertile: 0.66 });
}
