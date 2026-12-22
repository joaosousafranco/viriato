import { Building, GameState, KINDS, Kind } from '../sim/types';

/** The rooms the game knows how to draw. Several kinds of building share one. */
export type InteriorStyle =
  | 'baths'
  | 'theatre'
  | 'amphitheatre'
  | 'temple'
  | 'shrine'
  | 'library'
  | 'school'
  | 'clinic'
  | 'barber'
  | 'market'
  | 'store'
  | 'office'
  | 'house'
  | 'workshop'
  | 'barn';

/** How close (in tiles) a street walker must be to a building to be offered its door. */
export const ENTER_REACH = 1.3;

const STYLES: Record<string, InteriorStyle> = {
  baths: 'baths',
  theatre: 'theatre',
  amphitheatre: 'amphitheatre',
  temple: 'temple',
  shrine: 'shrine',
  library: 'library',
  school: 'school',
  clinic: 'clinic',
  barber: 'barber',
  market: 'market',
  house: 'house',
  granary: 'store',
  cryptoporticus: 'store',
  greattheatre: 'theatre',
  jarlshall: 'store',
  warehouse: 'store',
  forum: 'office',
  curia: 'office',
  prefecture: 'office',
  tradepost: 'office',
  dock: 'office',
  engineer: 'office',
  pottery: 'workshop',
  oilpress: 'workshop',
  winery: 'workshop',
  carpenter: 'workshop',
  smithy: 'workshop',
  farm: 'barn',
  orchard: 'barn',
  pigfarm: 'barn',
  fishery: 'barn',
  olivegrove: 'barn',
  vineyard: 'barn',
  claypit: 'barn',
  fishrack: 'barn',
  boatshed: 'barn',
  lumberyard: 'barn',
  mine: 'barn',
  circus: 'barn',
  fort: 'barn',
  tower: 'barn',
};

/**
 * Can the player step inside? Places of work open while at least one person works there,
 * houses while somebody lives there. Things that only stand there have no inside at all.
 */
export function enterable(b: Building): 'open' | 'closed' | 'none' {
  if (b.kind === 'house') return b.pop > 0 ? 'open' : 'closed';
  const def = (KINDS as Record<string, { workers: number } | undefined>)[b.kind];
  if (!def || def.workers <= 0) return 'none';
  return b.workers > 0 ? 'open' : 'closed';
}

/** Which room to draw for a kind. Kinds nobody has described yet get a plain work room. */
export function interiorOf(kind: Kind): InteriorStyle {
  return Object.hasOwn(STYLES, kind) ? STYLES[kind] : 'workshop';
}

/** The open building whose walls are nearest to a point, if any is within reach. */
export function nearestOpen(s: GameState, x: number, z: number, reach = ENTER_REACH): Building | null {
  let best: Building | null = null;
  let bestD = reach;
  for (const b of s.buildings) {
    const size = (KINDS as Record<string, { size: number } | undefined>)[b.kind]?.size ?? 1;
    const dx = Math.max(b.x - x, 0, x - (b.x + size));
    const dz = Math.max(b.y - z, 0, z - (b.y + size));
    const d = Math.hypot(dx, dz);
    if (d > bestD || enterable(b) !== 'open') continue;
    bestD = d;
    best = b;
  }
  return best;
}
