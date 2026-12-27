/**
 * Towns saved on the 60 by 60 map, moved onto the larger one as they load: the old land goes where the level's core
 * lies, the level's new land goes round it, and everything that names a tile moves with it. The save is not yet
 * checked when this runs, so whatever is not of the expected shape is left as it is, and nothing here throws.
 */
import { Level, clearWayIn, coreOf, sealPockets, entryAt, entryRoad } from '../sim/levels';
import { CORE_SIZE, MAP_SIZE, ROAD } from '../sim/types';

type Data = Record<string, unknown>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRecord = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v);
const records = (v: unknown): Data[] => (Array.isArray(v) ? v.filter(isRecord) : []);

export function growMap(data: Data, level: Level): void {
  const { tiles, occ } = data;
  const old = CORE_SIZE * CORE_SIZE;
  if (!Array.isArray(tiles) || !Array.isArray(occ) || tiles.length !== old || occ.length !== old) return;
  const core = coreOf(level);

  /** An old tile number as a new one. None (-1, null) and anything that is no tile are left alone. */
  const tile = (v: unknown): unknown =>
    isNum(v) && Number.isInteger(v) && v >= 0 && v < old ? (Math.floor(v / CORE_SIZE) + core.y) * MAP_SIZE + (v % CORE_SIZE) + core.x : v;
  const list = (v: unknown): unknown => (Array.isArray(v) ? v.map(tile) : v);
  const keyed = (v: unknown): unknown => (isRecord(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [String(tile(Number(k))), x])) : v);
  const change = (o: Data, keys: string[], f: (v: unknown) => unknown): void => {
    for (const k of keys) if (o[k] !== undefined) o[k] = f(o[k]);
  };
  const place = (o: Data): void => {
    if (isNum(o.x)) o.x += core.x;
    if (isNum(o.y)) o.y += core.y;
  };

  const land = level.tiles(core);
  const taken = new Array<number>(MAP_SIZE * MAP_SIZE).fill(0);
  for (let i = 0; i < old; i++) {
    land[tile(i) as number] = tiles[i];
    taken[tile(i) as number] = occ[i];
  }
  data.tiles = land;
  data.occ = taken;

  change(data, ['rubble', 'blocks', 'pipes', 'gates'], list);
  change(data, ['passes', 'wallDamage'], keyed);
  for (const k of ['buildings', 'ruins'] as const) records(data[k]).forEach(place);
  const moving = [...records(data.walkers), ...records(data.raiders), ...records(data.ships), ...records(data.voyages), ...records(data.troops).flatMap((t) => records(t.men))];
  for (const o of moving) {
    place(o);
    change(o, ['path'], list);
  }
  for (const w of records(data.walkers)) {
    change(w, ['prev', 'mend'], tile);
    change(w, ['seen'], list);
  }
  for (const r of records(data.raiders)) change(r, ['prey'], tile);
  for (const t of records(data.troops)) {
    change(t, ['standard'], tile);
    for (const m of records(t.men)) change(m, ['post'], tile);
  }

  clearWayIn(land, level);
  sealPockets(land, level);
  // the road in is carried out to the new edge, from where it left the old one
  if (!isRecord(data.entry)) return;
  const at = entryAt(level);
  data.entry = { x: at.x, y: at.y };
  // as far as the old entry: the rest of the first road is the player's to keep or take up
  const way = entryRoad(level);
  for (const i of way.slice(0, way.length - 5)) if (!taken[i]) taken[i] = ROAD;
}
