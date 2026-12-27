import { buildingAt, canPlace, place } from './build';
import { openAllSteps } from './availability';
import { createValley, levelById } from './levels';
import { Building, GameState, KINDS, Kind, CORE_SIZE, TILE_KINDS, T, idx } from './types';

/** Kinds laid along a line or on top of a road rather than set down as a building. */
const NOT_BUILDINGS: Kind[] = ['house', ...TILE_KINDS];
/** The great works go up last, on whatever ground is left, so the rest of the town lies as it always has. */
const WORK_KINDS: Kind[] = ['cryptoporticus', 'greattheatre'];
/** Kinds only a Norse town can build: the sandbox is the Valley, so they are not in it. */
export const NORSE_ONLY: Kind[] = ['fishrack', 'boatshed', 'jarlshall'];

/**
 * A ready-made town with one of every building and enough people to crew them all.
 * Only for looking at things during development (open the game with ?sandbox): it is never saved.
 */
export function createSandbox(): GameState {
  const s = createValley();
  s.funds = 1e6;
  openAllSteps(s);
  s.archesEarned = 99;
  for (let y = 0; y < CORE_SIZE; y++)
    for (let x = 0; x < 30; x++) {
      // forest along the west edge, rock along the north, fertile soil in the upper rows
      s.tiles[idx(x, y)] = x < 3 && y > 6 ? T.forest : y < 3 ? T.rock : y < 22 ? T.fertile : T.grass;
    }
  // a pond for the fishing wharf and the reservoir
  for (let y = 32; y <= 35; y++) for (let x = 27; x <= 29; x++) s.tiles[idx(x, y)] = T.water;
  const road = (x: number, y: number): void => void place(s, 'road', x, y);
  for (let y = 4; y <= 56; y++) road(3, y);
  const rows = [6, 14, 22, 30, 38, 46, 54];
  for (const y of rows) for (let x = 0; x <= 29; x++) road(x, y);

  const spot = (kind: Kind, ys: number[] = rows): { x: number; y: number } | null => {
    const size = KINDS[kind].size;
    for (const ry of ys)
      for (const y of [ry - size, ry + 1])
        for (let x = 4; x <= 30 - size; x++) if (canPlace(s, kind, x, y) === null) return { x, y };
    return null;
  };
  // the choosy ones first, while their ground is still free
  const choosy: Kind[] = ['fishery', 'lumberyard', 'mine'];
  const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => !NOT_BUILDINGS.includes(k) && !choosy.includes(k) && !WORK_KINDS.includes(k) && !NORSE_ONLY.includes(k)).sort((a, b) => KINDS[b].size - KINDS[a].size);
  // two reservoirs joined by an aqueduct, a bridge over the pond, and a wall with a gate along the south
  place(s, 'reservoir', 24, 35);
  place(s, 'reservoir', 10, 35);
  for (let x = 13; x < 24; x++) place(s, 'aqueduct', x, 36);
  for (let y = 31; y < 38; y++) place(s, s.tiles[idx(28, y)] === T.water ? 'bridge' : 'road', 28, y);
  for (let x = 4; x <= 24; x++) place(s, 'wall', x, 57);
  road(3, 57);
  place(s, 'gate', 3, 57);
  // a road out to the river for the dock, which no pond will do for
  const dock = (): void => {
    for (const ry of [14, 46, ...rows])
      for (let x = 30; x < CORE_SIZE - 3; x++)
        for (const y of [ry - KINDS.dock.size, ry + 1]) {
          if (canPlace(s, 'dock', x, y) !== null) continue;
          for (let rx = 30; rx <= x + 2; rx++) road(rx, ry);
          place(s, 'dock', x, y);
          return;
        }
  };
  dock();
  for (const kind of [...choosy, ...kinds]) {
    if (kind === 'reservoir' || kind === 'dock') continue;
    // the sandbox lays everything out in one order; a curia stands only beside a forum, so a stand-in forum is lent for that one placement
    const lent = kind === 'curia' ? ({ kind: 'forum' } as Building) : null;
    if (lent) s.buildings.push(lent);
    const at = spot(kind);
    if (at) place(s, kind, at.x, at.y);
    if (lent) s.buildings.splice(s.buildings.indexOf(lent), 1);
  }
  for (let n = 0; n < 90; n++) {
    const at = spot('house', rows.slice(3));
    if (!at) break;
    place(s, 'house', at.x, at.y);
    const h = buildingAt(s, at.x, at.y)!;
    h.level = 3;
    h.pop = 15;
    h.food = 60;
    h.shrine = 1e6;
  }
  // a well on every block so the houses keep their level
  for (const y of rows.slice(3)) for (let x = 6; x < 30; x += 6) for (const dy of [-2, 2]) if (canPlace(s, 'well', x, y + dy) === null) place(s, 'well', x, y + dy);
  // each work is a site at stage 0: the card starts its stages
  for (const kind of WORK_KINDS) {
    const size = KINDS[kind].size;
    const at = spot(kind, [14, 22, 30, 38, 46, 54]) ?? (() => {
      for (let y = 8; y <= CORE_SIZE - size - 1; y++) for (let x = 4; x <= 30 - size; x++) if (canPlace(s, kind, x, y) === null) return { x, y };
      return null;
    })();
    if (at) place(s, kind, at.x, at.y);
  }
  s.routes = [...levelById('valley').partners]; // caravans to look at
  s.nextRaid = 600; // raiders call early, to be looked at
  s.funds = 50000;
  s.wonOnce = true; // a full town from the start would win at once and stop the clock
  return s;
}
