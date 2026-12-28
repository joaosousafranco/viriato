import { beforeEach, describe, expect, it, vi } from 'vitest';
import { place } from '../../src/sim/build';
import { spawnRaid, stepDefence } from '../../src/sim/defence';
import { seek } from '../../src/sim/ground';
import { ASSAULT_PER_TILE } from '../../src/sim/walls';
import { GameState, MAP_SIZE, idx } from '../../src/sim/types';
import { town } from './helpers';

vi.mock('../../src/sim/ground', async (original) => {
  const real = await original<typeof import('../../src/sim/ground')>();
  return { ...real, seek: vi.fn(real.seek) };
});

const searches = vi.mocked(seek);
const WALL_AT = idx(20, 20);

/** A town with nothing to rob and one wall tile: a band of twelve, of whom only six can get at it. */
function crowd(): GameState {
  const s = town();
  s.funds = 1e6;
  s.nextRaid = 1e9;
  place(s, 'wall', 20, 20);
  spawnRaid(s, 12);
  // set down a few steps from the wall, not at the map's edge
  for (const r of s.raiders) Object.assign(r, { x: 20, y: 24, work: 0 });
  // until the six have walked up to the wall and the rest stand about
  for (let i = 0; i < 200; i++) {
    stepDefence(s);
    if (s.raiders.filter((r) => r.prey === WALL_AT).length === ASSAULT_PER_TILE && s.raiders.every((r) => r.work >= 0 && !r.path.length)) break;
  }
  return s;
}

const waiting = (s: GameState) => s.raiders.filter((r) => r.prey < 0 && !r.fleeing);

describe('raiders with nothing to do do not search the whole map again and again', () => {
  beforeEach(() => {
    searches.mockClear();
  });

  it('those waiting for a place at a full wall search only when something has changed', () => {
    const s = crowd();
    stepDefence(s);
    expect(waiting(s)).toHaveLength(6);
    searches.mockClear();
    for (let i = 0; i < 20; i++) stepDefence(s);
    expect(waiting(s)).toHaveLength(6);
    expect(searches.mock.calls.length).toBe(0);
  });

  it('a man takes the place of one of the six who is killed, at once', () => {
    const s = crowd();
    stepDefence(s);
    s.raiders.find((r) => r.prey === WALL_AT)!.hp = 0;
    stepDefence(s);
    expect(s.raiders.filter((r) => r.prey === WALL_AT)).toHaveLength(ASSAULT_PER_TILE);
    expect(waiting(s)).toHaveLength(5);
  });

  it('they make for a building put up while they wait, at once', () => {
    const s = crowd();
    stepDefence(s);
    place(s, 'house', 12, 31);
    stepDefence(s);
    expect(waiting(s)).toHaveLength(0);
    expect(s.raiders.filter((r) => r.prey >= 0 && s.occ[r.prey] === s.buildings[0].id).length).toBe(6);
  });

  it('they give up and leave when the wall is gone', () => {
    const s = crowd();
    stepDefence(s);
    s.occ[WALL_AT] = 0;
    for (const r of s.raiders) if (r.prey === WALL_AT) r.prey = -1;
    stepDefence(s);
    expect(s.raiders.every((r) => r.fleeing)).toBe(true);
  });

  it('a second town is not answered with what was learnt in the first', () => {
    const first = crowd();
    stepDefence(first);
    const s = town();
    s.nextRaid = 1e9;
    spawnRaid(s, 1);
    s.raiders[0].x = first.raiders[0].x % MAP_SIZE;
    s.raiders[0].y = first.raiders[0].y;
    place(s, 'house', 12, 31);
    stepDefence(s);
    expect(s.raiders[0].prey).toBeGreaterThanOrEqual(0);
  });
});
