import { T } from '../types';
import { Core, meadow, noise, paintMap, patch, rim } from './kit';

/** A broad river along the south, running off both edges of the map. */
const cavado = (x: number): { y: number; half: number } => ({ y: 51 + 3.5 * Math.sin(x / 9 + 1), half: 2.2 });

/** Level 6 (war), "Bracara Augusta": wet green hills, forest belts and meadow, a river to the south and raiders from the north and east. */
export function bracaraTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const r = cavado(x);
    const shore = Math.abs(y - r.y) - r.half;
    if (shore < 0) return T.water;
    // small ponds and wet hollows in the hills
    if (patch(x, y, 38, 24, 2, 121) || patch(x, y, 16, 15, 1.7, 122) || patch(x, y, 47, 40, 2, 123)) return T.water;
    if (patch(x, y, 28, 40, 6, 124, 8) || patch(x, y, 45, 22, 5.5, 125, 8) || patch(x, y, 12, 46, 4, 126, 6) || patch(x, y, 30, 30, 4.5, 132, 6) || (shore < 4 && noise(x, y, 4, 127) > 0.5)) return T.fertile;
    const rock = noise(x, y, 5, 128) * 0.6 + noise(x, y, 2.5, 129) * 0.4;
    if (rock > 0.76) return T.rock;
    // belts of forest between the clearings
    const forest = noise(x, y, 7, 130) * 0.7 + noise(x, y, 3.5, 131) * 0.3;
    if (forest > 0.5) return T.forest;
    return T.grass;
  });
  return rim(meadow(tiles, core, 22, 24, 37), core, 215, { fertile: 0.64 });
}
