import { ANGRY_AT, GARLAND_TICKS, PROCESSION_TICKS, festivalAge, godOf, isBlighted, isHolyPlace } from '../sim/gods';
import { distanceTo, roadNextTo, roadPath } from '../sim/paths';
import { WALK_SPEED } from '../sim/walkers';
import { Building, GODS, God, GameState, KINDS, MAP_SIZE, WALL, hash } from '../sim/types';
import { SICK_FROM_LEVEL } from '../sim/sickness';

/** What the map shows of the gods, worked out from the state alone. */

export interface BannerShow {
  b: Building;
  god: God;
  /** The flame burns and the cloth is bright; an angry god's place is dark. */
  lit: boolean;
}

/** A banner for every shrine and temple, lit unless its god is angry. */
export function banners(s: GameState): BannerShow[] {
  return s.buildings.filter(isHolyPlace).map((b) => {
    const god = godOf(b);
    return { b, god, lit: s.gods[god].mood > ANGRY_AT };
  });
}

/** A garland hung along a stretch of wall or over a plaza, centred at (x, z) on the map, `length` tiles long, running east to west or north to south. */
export interface GarlandShow {
  x: number;
  z: number;
  length: number;
  along: 'x' | 'z';
}

/** How near a plaza must be to a festival's temple to be hung with garlands. */
export const GARLAND_REACH = 4;

/** While a festival is fresh, its temples and shrines wear garlands on two sides and the plazas near them one each. */
export function garlands(s: GameState): GarlandShow[] {
  const out: GarlandShow[] = [];
  for (const g of GODS) {
    const age = festivalAge(s, g);
    if (age === null || age >= GARLAND_TICKS) continue;
    for (const b of s.buildings) {
      if (!isHolyPlace(b) || godOf(b) !== g) continue;
      const size = KINDS[b.kind].size;
      out.push({ x: b.x + size / 2, z: b.y - 0.05, length: size, along: 'x' }, { x: b.x - 0.05, z: b.y + size / 2, length: size, along: 'z' });
      for (const p of s.buildings) if (p.kind === 'plaza' && distanceTo(p, b.x + size / 2, b.y + size / 2) <= GARLAND_REACH) out.push({ x: p.x + 0.5, z: p.y + 0.5, length: 1, along: 'x' });
    }
  }
  return out;
}

/** Farms and fisheries an angry god has stopped. */
export const blighted = (s: GameState): Building[] => s.buildings.filter((b) => isBlighted(s, b));

/** The tiles of gate and wall that bear Bandua's curse: all of them while it lasts. */
export function cursedTiles(s: GameState): number[] {
  if (s.tick >= s.gods.bandua.until) return [];
  const out = [...s.gates];
  for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === WALL) out.push(i);
  return out;
}

/** A house at this sickness risk or more, and not yet sick, wears the pennant: the warning that comes before the cloth over a sick house's door. */
export const SICK_MARK_AT = 70;

/** Houses a sickness is about to strike: at the warning mark, as Endovelicus's wrath leaves one. */
export const atRiskHomes = (s: GameState): Building[] => s.buildings.filter((b) => b.kind === 'house' && b.level >= SICK_FROM_LEVEL && (b.sick?.until ?? 0) <= s.tick && (b.sick?.risk ?? 0) >= SICK_MARK_AT);

/** Priests in the line. */
export const PROCESSION_SIZE = 5;
/** Tiles between one priest and the next. */
export const PROCESSION_GAP = 0.5;
/** The farthest the line is led, in tiles of road. */
const FAR = 10;

const routes = new Map<string, number[] | null>();

/** The road the procession of a god's festival takes: from the nearest temple or shrine of the god, out to a house about ten tiles away. */
export function processionRoute(s: GameState, g: God): number[] | null {
  const key = `${g}:${s.gods[g].lastFestival}:${s.buildings.length}`;
  if (routes.has(key)) return routes.get(key)!;
  if (routes.size > 32) routes.clear();
  let route: number[] | null = null;
  const from = s.buildings.find((b) => isHolyPlace(b) && godOf(b) === g && b.kind === 'temple') ?? s.buildings.find((b) => isHolyPlace(b) && godOf(b) === g);
  const start = from ? roadNextTo(s, from) : null;
  if (from && start !== null) {
    const homes = s.buildings.filter((b) => b.kind === 'house' && b.level >= 1);
    let best: number[] | null = null;
    for (let k = 0; k < homes.length; k++) {
      const h = homes[(Math.floor(hash(s.gods[g].lastFestival, 61) * homes.length) + k) % homes.length];
      const end = roadNextTo(s, h);
      const path = end === null ? null : roadPath(s, start, end);
      if (!path) continue;
      if (!best || (best.length < FAR && path.length > best.length)) best = path;
      if (best.length >= FAR) break;
    }
    route = best ? [start, ...best] : null;
  }
  routes.set(key, route);
  return route;
}

/** Where along a road of tile indices a walker is when it has gone `d` tiles. */
function along(path: number[], d: number): { x: number; z: number } {
  const i = Math.max(0, Math.min(path.length - 1, Math.floor(d)));
  const j = Math.min(path.length - 1, i + 1);
  const t = Math.max(0, Math.min(1, d - i));
  const at = (k: number): { x: number; z: number } => ({ x: (path[k] % MAP_SIZE) + 0.5, z: Math.floor(path[k] / MAP_SIZE) + 0.5 });
  const a = at(i);
  const b = at(j);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

/** The priests of a festival in its first days, walking in file from the temple: none once it is over. */

export function procession(s: GameState, g: God, partTick = 0): { x: number; z: number; ahead: number }[] {
  const was = festivalAge(s, g);
  if (was === null || was >= PROCESSION_TICKS) return [];
  const age = was + partTick;
  const route = processionRoute(s, g);
  if (!route || route.length < 2) return [];
  const out: { x: number; z: number; ahead: number }[] = [];
  for (let k = 0; k < PROCESSION_SIZE; k++) {
    const d = age * WALK_SPEED - k * PROCESSION_GAP;
    if (d < 0) continue;
    // `ahead` is the tile the priest is walking towards, so that the view can turn the figure that way
    out.push({ ...along(route, d), ahead: route[Math.min(route.length - 1, Math.floor(d) + 1)] });
  }
  return out;
}
