import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, smooth, rim } from './kit';

/** The Irish Sea lies along the east edge. */
const shoreAt = (y: number): number => Math.round(4 + 1.5 * Math.sin(y / 6) + 2 * smooth(36, 54, y));
const sea = coast('east', shoreAt);

/** The Liffey: from the north edge, down and across to the sea, widening as it goes. */
const WAY: [number, number][] = [[30, 0], [32, 10], [38, 18], [47, 21], [59, 22]];
const toRiver = (x: number, y: number): { away: number; along: number } => {
  let away = Infinity;
  let along = 0;
  for (let i = 0; i + 1 < WAY.length; i++) {
    const [ax, ay] = WAY[i];
    const [bx, by] = WAY[i + 1];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len2));
    const d = Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
    if (d < away) [away, along] = [d, i + t];
  }
  return { away, along };
};

/** The ground of the old Roman town under Dyflin: a street and a square, left as rubble for the player to clear. */
export const DYFLIN_RUBBLE: [number, number][] = [
  ...Array.from({ length: 11 }, (_, i): [number, number] => [18 + i, 37]),
  ...Array.from({ length: 4 }, (_, k) => Array.from({ length: 4 }, (_, i): [number, number] => [29 + i, 36 + k])).flat(),
];

/** Level 5 (peace) for the Norse, "Dyflin": a longphort on a river that reaches the sea, standing over the rubble of an older town. */
export function dyflinTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    const { away, along } = toRiver(x, y);
    if (away < 1.4 + along * 0.55) return T.water;
    // wet meadows and a pool or two by the river
    if (y > 38 && noise(x, y, 4, 141) > 0.74) return T.water;
    if (patch(x, y, 10, 50, 4, 142, 5) || patch(x, y, 50, 12, 3.4, 143, 4)) return T.rock;
    if ((away < 8 && y > 22 && noise(x, y, 5, 144) > 0.35) || patch(x, y, 24, 48, 6, 145, 6) || patch(x, y, 14, 12, 5, 146, 6)) return T.fertile;
    const forest = noise(x, y, 6, 147) * 0.7 + noise(x, y, 3, 148) * 0.3;
    if (forest > 0.62) return T.forest;
    return T.grass;
  });
  return rim(meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8), core, 218, { fertile: 0.66, rock: 0.8 });
}
