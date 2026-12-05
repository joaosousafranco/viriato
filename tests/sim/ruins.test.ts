import { describe, expect, it } from 'vitest';
import { CLEAR_COST, buildingAt, clearLand, place, rebuild, ruinAt } from '../../src/sim/build';
import { BURN_TICKS } from '../../src/sim/economy';
import { KINDS, idx } from '../../src/sim/types';
import { beside, run, town } from './helpers';

describe('ruins remember what stood there', () => {
  it('every tile of a burned granary says it was a granary lost to fire', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    const { x, y } = g;
    g.burn = BURN_TICKS;
    run(s, BURN_TICKS + 1);
    expect(s.buildings.includes(g)).toBe(false);
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) expect(ruinAt(s, idx(x + dx, y + dy))).toMatchObject({ kind: 'granary', cause: 'fire', x, y });
    expect(ruinAt(s, idx(x - 1, y))).toBeNull();
  });

  it('a collapse is remembered as a collapse', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    const at = idx(g.x, g.y);
    g.wear = 100;
    run(s, 3000, () => !s.buildings.includes(g));
    expect(ruinAt(s, at)).toMatchObject({ kind: 'granary', cause: 'collapse' });
  });

  it('forgets a ruin tile by tile as it is cleared, and entirely once the last is gone', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    const { x, y } = g;
    g.burn = 1;
    run(s, 2);
    clearLand(s, x, y);
    expect(ruinAt(s, idx(x, y))).toBeNull();
    expect(ruinAt(s, idx(x + 1, y))).not.toBeNull();
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) clearLand(s, x + dx, y + dy);
    expect(s.ruins).toEqual([]);
  });

  it('can be rebuilt as it was for the price of clearing and building', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    const { x, y } = g;
    g.burn = 1;
    run(s, 2);
    const ruin = ruinAt(s, idx(x, y))!;
    s.funds = 9 * CLEAR_COST + KINDS.granary.cost - 1;
    expect(rebuild(s, ruin)).toBe(false);
    expect(s.rubble.length).toBe(9);
    s.funds += 1;
    expect(rebuild(s, ruin)).toBe(true);
    expect(s.funds).toBe(0);
    expect(buildingAt(s, x, y)?.kind).toBe('granary');
    expect(s.rubble).toEqual([]);
    expect(s.ruins).toEqual([]);
  });

  it('building over part of a ruin clears the memory of it there', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    const { x, y } = g;
    g.burn = 1;
    run(s, 2);
    place(s, 'well', x, y);
    expect(ruinAt(s, idx(x, y))).toBeNull();
    expect(ruinAt(s, idx(x + 2, y + 2))).toMatchObject({ kind: 'granary' });
  });
});
