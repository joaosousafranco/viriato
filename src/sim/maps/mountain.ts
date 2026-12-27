import { T } from '../types';
import { Core, River, meadow, noise, paintMap, patch } from './kit';

/** A cold stream under the eastern heights. */
export const mountainRiver: River = (y) => ({ x: 43 + 4 * Math.sin(y / 6) + 1.5 * Math.sin(y / 2.7), half: 1.4 });

/** The two ridges shutting the town in, each with its passes: from and to columns. */
const RIDGES = [
  { row: (x: number) => 13 + 1.6 * Math.sin(x / 5.3), passes: [[9, 12], [27, 30]] },
  { row: (x: number) => 47 + 1.6 * Math.sin(x / 6.1 + 2), passes: [[15, 18], [33, 35]] },
];

/** Level 4, "Mons Herminius" (id mountain): rock all round, passes to wall, and raiders early. */
export function mountainTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const river = mountainRiver(y);
    const shore = Math.abs(x - river.x) - river.half;
    if (shore < 0) return T.water;
    for (const ridge of RIDGES) {
      const away = Math.abs(y - ridge.row(x));
      const pass = ridge.passes.some(([a, b]) => x >= a && x <= b);
      if (pass && away < 6) return T.grass;
      if (away < 2.6 + noise(x, y, 3, 41) * 1.4) return T.rock;
    }
    if ((shore < 4 && x < river.x && noise(x, y, 4, 42) > 0.55) || patch(x, y, 31, 38, 4.5, 43)) return T.fertile;
    const rock = noise(x, y, 5, 44) * 0.6 + noise(x, y, 2.5, 45) * 0.4;
    if (rock > (x > river.x + 4 ? 0.45 : y < 13 || y > 47 ? 0.73 : 0.77)) return T.rock;
    const forest = noise(x, y, 6, 46) * 0.7 + noise(x, y, 3, 47) * 0.3;
    if (forest > 0.6) return T.forest;
    return T.grass;
  });
  return meadow(tiles, core, 22, 24, 37);
}
