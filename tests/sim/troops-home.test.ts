import { describe, expect, it, vi } from 'vitest';
import * as ground from '../../src/sim/ground';
import { recall, setStandard, troopOf } from '../../src/sim/troops';
import { MAP_SIZE, T, WALL, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

vi.mock('../../src/sim/ground', async (orig) => {
  const actual = await orig<typeof import('../../src/sim/ground')>();
  return { ...actual, seek: vi.fn(actual.seek) };
});

function camped() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 10;
  run(s, 20);
  const at = idx(fort.x + 1, fort.y - 15);
  expect(setStandard(s, fort.id, at).ok).toBe(true);
  run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length));
  return { s, fort, at };
}

describe('a soldier whose way home is cut', () => {
  it('does not search the whole map every tick, and gets home when the way reopens', () => {
    const { s, fort, at } = camped();
    const cx = at % MAP_SIZE;
    const cy = Math.floor(at / MAP_SIZE);
    // a wall round the camp, two tiles out
    const ring: number[] = [];
    for (let d = -3; d <= 3; d++) ring.push(idx(cx + d, cy - 3), idx(cx + d, cy + 3), idx(cx - 3, cy + d), idx(cx + 3, cy + d));
    const was = new Map<number, number>();
    for (const i of ring) {
      was.set(i, s.occ[i]);
      expect(s.tiles[i]).not.toBe(T.water);
      if (s.occ[i] === 0) s.occ[i] = WALL;
    }
    recall(s, fort.id);
    const seek = vi.mocked(ground.seek);
    seek.mockClear();
    run(s, 100);
    const men = troopOf(s, fort.id)!.men;
    expect(men.every((m) => m.state === 'out')).toBe(true);
    // ~12 men, a retry every 20 ticks: well under one search per man per tick
    expect(seek.mock.calls.length).toBeLessThan(men.length * 10);
    for (const [i, o] of was) s.occ[i] = o;
    run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'home'));
    expect(troopOf(s, fort.id)!.men.every((m) => m.state === 'home')).toBe(true);
  });
});
