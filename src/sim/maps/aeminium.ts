import { T } from '../types';
import { Core, meadow, noise, paintMap, patch } from './kit';

/** The Mondego, seen along its length: it runs the width of the map in the south, with a wide bend, and the town stands above it. */
const mondego = (x: number): { y: number; half: number } => ({ y: 47 + 4.5 * Math.sin((x - 6) / 8.5), half: 2.1 });

/** Level 6 (peace), "Aeminium": a hill town over a bend of the river, alluvial farmland below and the hill's rock above. */
export function aeminiumTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    const r = mondego(x);
    const shore = Math.abs(y - r.y) - r.half;
    if (shore < 0) return T.water;
    // the rich bottomland lies along the river, wider where it bends
    if (y < r.y && shore < 7 + noise(x, 0, 7, 101) * 4 && noise(x, y, 5, 102) > 0.3) return T.fertile;
    // the hill the town is named for, with its rock, and a second crag to the north-east
    if (patch(x, y, 34, 17, 6.5, 103, 8) || patch(x, y, 50, 9, 4, 104, 6)) return T.rock;
    if (patch(x, y, 14, 12, 4.5, 105, 7) || patch(x, y, 52, 30, 4.5, 106, 6)) return T.fertile;
    const rock = noise(x, y, 5, 107) * 0.6 + noise(x, y, 2.5, 108) * 0.4;
    if (rock > 0.74) return T.rock;
    const forest = noise(x, y, 6, 109) * 0.7 + noise(x, y, 3, 110) * 0.3;
    if (forest > 0.63) return T.forest;
    return T.grass;
  });
  return meadow(tiles, core, 22, 24, 37);
}
