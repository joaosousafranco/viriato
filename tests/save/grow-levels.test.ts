import { beforeAll, describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame, slotKey } from '../../src/save/save';
import { place } from '../../src/sim/build';
import { spawnRaid } from '../../src/sim/defence';
import { LEVELS, coreOf, createLevel, entryAt } from '../../src/sim/levels';
import { roadPath } from '../../src/sim/paths';
import { step } from '../../src/sim/step';
import { CORE_SIZE, GameState, MAP_SIZE, ROAD, TICKS_PER_MONTH, idx } from '../../src/sim/types';

/** Two houses beside the road on the level’s own land, so that there is something to move. */
function settle(s: GameState, core: { x: number; y: number }): void {
  let built = 0;
  for (let y = core.y; y < core.y + CORE_SIZE - 1 && built < 2; y++)
    for (let x = core.x; x < core.x + CORE_SIZE - 1 && built < 2; x++)
      if ([-1, 1, -MAP_SIZE, MAP_SIZE].some((d) => s.occ[idx(x, y) + d] === ROAD) && place(s, 'house', x, y)) built++;
}

/**
 * A town of every level as the 60 by 60 game saved it: the old land cut out of today's (tests/sim/maps.test.ts holds
 * that the two are the same tile for tile), with the road coming in where the level's own entry was.
 */
function oldSave(id: (typeof LEVELS)[number]['id']) {
  const level = LEVELS.find((l) => l.id === id)!;
  const core = coreOf(level);
  const now = createLevel(id);
  settle(now, core);
  const crop = (list: number[]) => Array.from({ length: CORE_SIZE * CORE_SIZE }, (_, i) => list[idx((i % CORE_SIZE) + core.x, Math.floor(i / CORE_SIZE) + core.y)]);
  const back = (t: number) => (Math.floor(t / MAP_SIZE) - core.y) * CORE_SIZE + (t % MAP_SIZE) - core.x;
  const entry = level.entry ?? { x: 0, y: 30, side: 'west' as const };
  return {
    now,
    core,
    entry,
    data: {
      ...now,
      tiles: crop(now.tiles),
      occ: crop(now.occ),
      rubble: now.rubble.map(back),
      buildings: now.buildings.map((b) => ({ ...b, x: b.x - core.x, y: b.y - core.y })),
      entry: { x: entry.x, y: entry.y },
    },
  };
}

function load(id: GameState['level'], data: unknown): GameState {
  const mem: Record<string, string> = { [slotKey(id)]: JSON.stringify(data) };
  const store: Store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => void (mem[k] = v), removeItem: (k) => void delete mem[k] };
  const r = loadGame(id, store);
  if (!r.ok) throw new Error(`${id}: ${r.reason}`);
  // what was loaded can be written and read again
  expect(saveGame(r.state, store)).toBe(true);
  const again = loadGame(id, store);
  expect(again.ok && again.state).toEqual(r.state);
  return r.state;
}

describe.each(LEVELS.map((l) => l.id))('an old town of %s', (id) => {
  const { now, core, entry, data } = oldSave(id);
  let s: GameState;
  beforeAll(() => {
    s = load(id, data);
  });

  it('has its old land and buildings where the level’s own land now lies', () => {
    expect(now.buildings.length).toBeGreaterThanOrEqual(2);
    expect([s.tiles.length, s.occ.length]).toEqual([MAP_SIZE * MAP_SIZE, MAP_SIZE * MAP_SIZE]);
    for (let y = 0; y < CORE_SIZE; y++)
      for (let x = 0; x < CORE_SIZE; x++) expect(s.tiles[idx(x + core.x, y + core.y)], `${x},${y}`).toBe(data.tiles[y * CORE_SIZE + x]);
    expect(s.buildings.map((b) => [b.kind, b.x, b.y])).toEqual(now.buildings.map((b) => [b.kind, b.x, b.y]));
  });

  it('has a road from the map’s new edge to where the old one came in', () => {
    const at = entryAt(LEVELS.find((l) => l.id === id)!);
    expect(s.entry).toEqual({ x: at.x, y: at.y });
    expect(roadPath(s, idx(at.x, at.y), idx(entry.x + core.x, entry.y + core.y))).not.toBeNull();
  });

  it('plays on for a month and can be raided', () => {
    for (let i = 0; i < TICKS_PER_MONTH; i++) step(s);
    s.raiders = [];
    expect(spawnRaid(s, 3)).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) step(s);
  });
});
