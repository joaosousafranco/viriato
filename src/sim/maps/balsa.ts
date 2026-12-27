import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, smooth } from './kit';

/** Where the road comes in: from the north, with the lagoon and the open sea behind the town to the south. */
export const BALSA_ENTRY = { x: 30, y: 0, side: 'north' } as const;

/** Tiles of sea in from the south edge at each column: a lagoon opening wide in the west, with a bar of sand to its east. */
const shoreAt = (x: number): number => Math.round(11 + 2.2 * Math.sin(x / 7) + 7 * smooth(8, 20, x) * (1 - smooth(30, 40, x)));
const sea = coast('south', shoreAt);

/** Level 5, "Balsa": a lagoon and salt marsh to the south, a narrow strip of farmland, and the town coming in from the north. */
export function balsaTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y)) return T.water;
    // salt pans and marsh pools in the low ground behind the shore
    if (patch(x, y, 12, 40, 2.6, 71) || patch(x, y, 46, 41, 2.4, 72) || patch(x, y, 53, 33, 1.8, 73) || patch(x, y, 24, 36, 1.6, 74)) return T.water;
    // a strand of open ground along the shore, where the quays go
    if (y > 59 - shoreAt(x) - 3) return T.grass;
    // the farmland is a narrow band between the hills and the marsh
    if (Math.abs(y - 25.5) < 4.5 + (noise(x, 0, 9, 80) - 0.5) * 4 && noise(x, y, 8, 75) > 0.3) return T.fertile;
    const rock = noise(x, y, 5, 76) * 0.6 + noise(x, y, 2.5, 77) * 0.4;
    if (rock > 0.74) return T.rock;
    const forest = noise(x, y, 6, 78) * 0.7 + noise(x, y, 3, 79) * 0.3;
    if (forest > 0.64) return T.forest;
    return T.grass;
  });
  return meadowAt(tiles, core, BALSA_ENTRY, 22, 9);
}
