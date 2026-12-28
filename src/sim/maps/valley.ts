import { T, idx } from '../types';
import { Core, River, noise, paintMap } from './kit';

/** River centre line (x) for a given row of the Valley. */
export function riverX(y: number): number {
  return 41 + 5 * Math.sin(y / 7.5) + 2.5 * Math.sin(y / 3.1 + 1.3);
}

export const valleyRiver: River = (y) => ({ x: riverX(y), half: 2.3 });

/** Level 1, "The Valley". */
export function valleyTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const d = x - riverX(y);
    if (Math.abs(d) < 2.3) return T.water;
    if (d < -2.3 && d > -11 && noise(x, y, 5, 11) > 0.22) return T.fertile;
    if (d > 2.3 && d < 6 && noise(x, y, 4, 12) > 0.55) return T.fertile;
    const forest = noise(x, y, 7, 3) * 0.7 + noise(x, y, 3, 4) * 0.3;
    const rock = noise(x, y, 6, 7) * 0.6 + noise(x, y, 2.5, 8) * 0.4;
    if (x < 26 && (y < 20 || y > 42) && forest > 0.5) return T.forest;
    if (x > 48 && rock > 0.56) return T.rock;
    if (x < 22 && rock > 0.72) return T.rock;
    if (x > 46 && forest > 0.62) return T.forest;
    return T.grass;
  });

  // A small pond in the western meadow.
  for (let y = 36; y < 41; y++)
    for (let x = 12; x < 18; x++) {
      const dx = x - 14.5;
      const dy = y - 38;
      if (dx * dx + dy * dy * 1.6 < 6) tiles[idx(x + core.x, y + core.y)] = T.water;
    }

  // Keep a clear meadow around the entry road.
  for (let y = 24; y < 36; y++)
    for (let x = 0; x < 26; x++) {
      const i = idx(x + core.x, y + core.y);
      if (tiles[i] !== T.water) tiles[i] = T.grass;
    }
  return tiles;
}
