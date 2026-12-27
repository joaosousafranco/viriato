import { T } from '../types';
import { Core, River, meadow, noise, paintMap, smooth, rim } from './kit';

/** A river that opens out into a wide tidal mouth towards the south, and into the sea beyond. */
export const estuaryRiver: River = (y) => ({
  x: 34 + 2.5 * Math.sin(y / 8),
  half: 3.2 + 11 * smooth(22, 60, y) + Math.max(0, y - 60) * 0.35,
});

/** Level 2, "Salacia" (id estuary): fish and trade, with little ground for the plough. */
export function estuaryTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const river = estuaryRiver(y);
    const d = x - river.x;
    const shore = Math.abs(d) - river.half;
    if (shore < 0) return T.water;
    if (shore < 4.5 && noise(x, y, 6, 21) > (d < 0 ? 0.52 : 0.58)) return T.fertile;
    const forest = noise(x, y, 7, 22) * 0.7 + noise(x, y, 3, 23) * 0.3;
    const rock = noise(x, y, 6, 24) * 0.6 + noise(x, y, 2.5, 25) * 0.4;
    if (x > 50 && rock > 0.56) return T.rock;
    if (x < 14 && y < 14 && rock > 0.66) return T.rock;
    if (((x < 24 && (y < 18 || y > 44)) || (d > 0 && shore > 6)) && forest > 0.55) return T.forest;
    return T.grass;
  });
  return rim(meadow(tiles, core, 22, 22, 38), core, 211, { fertile: 0.66 });
}
