import { T } from '../types';
import { Core, coast, meadowAt, noise, paintMap, patch, smooth } from './kit';

/** The marsh shore: sea comes in a little way from the south edge, further where the river mouth lies. */
const shoreAt = (x: number): number => Math.round(6 + 1.5 * Math.sin(x / 7) + 4 * smooth(34, 46, x));
const sea = coast('south', shoreAt);

/** The Guadalquivir's lower reach: the channel leaves the sea in the south-east and bends up into the marsh, stopping short of the north. */
const channel = (x: number, y: number): boolean => y > 38 && Math.abs(x - (44 + 5 * Math.sin(y / 5))) < 2.2 + (y - 38) * 0.03;

/**
 * The Norse level "Qabtil" (the winter camp, 844 to 845): a camp on dry ground by the Guadalquivir, salt marsh and shallow
 * pools to the south, olive hills and scrub to the north and east where the Andalusi riders come from.
 */
export function qabtilTiles(core: Core): number[] {
  const tiles = paintMap(core, (x, y) => {
    if (sea(x, y) || channel(x, y)) return T.water;
    // pools in the marsh
    if (patch(x, y, 14, 44, 2.4, 101) || patch(x, y, 27, 47, 2.8, 102) || patch(x, y, 36, 41, 1.8, 103)) return T.water;
    // a strand of open ground along the water
    if (y > 59 - shoreAt(x) - 3 && x < 42) return T.grass;
    // the river flats are the farmland, a band behind the marsh
    if (Math.abs(y - 36) < 5 + (noise(x, 0, 9, 104) - 0.5) * 4 && noise(x, y, 7, 105) > 0.32) return T.fertile;
    const rock = noise(x, y, 5, 106) * 0.6 + noise(x, y, 2.5, 107) * 0.4;
    if (rock > 0.75) return T.rock;
    const forest = noise(x, y, 6, 108) * 0.7 + noise(x, y, 3, 109) * 0.3;
    if (forest > 0.66) return T.forest;
    return T.grass;
  });
  return meadowAt(tiles, core, { x: 0, y: 30, side: 'west' }, 27, 8);
}
