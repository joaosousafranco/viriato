import { describe, expect, it } from 'vitest';
import { canPlace, place } from '../../src/sim/build';
import { openRoute, setTrade } from '../../src/sim/trade';
import { Building, Kind } from '../../src/sim/types';
import { player } from './player';

const wells = (put: (k: Kind, x: number, y: number) => Building): void => {
  for (const [x, y] of [[9, 28], [15, 28], [9, 32], [15, 32]]) put('well', x, y);
};
const services = (put: (k: Kind, x: number, y: number) => Building): void => {
  put('prefecture', 11, 29);
  put('prefecture', 11, 31);
  put('engineer', 13, 29);
  put('engineer', 13, 31);
  put('forum', 14, 29);
  put('shrine', 8, 29);
  put('shrine', 15, 31);
  put('market', 9, 31);
  put('market', 16, 29);
};
const homes = (plots: (n: number, rows: number[], from: number, to: number) => void, n: number): void => plots(n, [29, 31, 27, 33, 25, 35], 7, 17);

describe('the new levels can be won', { timeout: 30_000 }, () => {
  it('Salacia: feed the town from the river and sell pots to the caravans', () => {
    const p = player('estuary');
    const { s, line, put } = p;
    p.village();
    line('road', [18, 30], [25, 30], [25, 29], [26, 29], [26, 27], [27, 27], [27, 25], [28, 25], [28, 23], [29, 23], [29, 20], [30, 20], [30, 15]);
    line('road', [18, 34], [18, 40], [22, 40]);
    wells(put);
    services(put);
    homes(p.plots, 22);
    put('granary', 21, 27);
    // seven wharves: the river is the town's field
    for (const [x, y] of [[31, 15], [31, 18], [30, 21], [29, 24], [27, 28], [21, 40], [20, 43]]) put('fishery', x, y);
    for (const [x, y] of [[20, 31], [23, 31]]) put('claypit', x, y);
    put('pottery', 20, 28);
    put('pottery', 24, 28);
    put('warehouse', 20, 36);
    put('tradepost', 15, 36);
    expect(openRoute(s, 'scallabis')).toBe(true);
    setTrade(s, 'pots', 'export');
    for (const [x, y] of [[19, 24], [22, 24], [17, 38], [14, 22]]) put('tower', x, y);

    const run = p.play(150);
    expect(s.status, p.progress()).toBe('won');
    expect(run.lowest).toBeGreaterThan(-500);
    expect(run.months).toBeGreaterThan(12);
  });

  it('Pax Julia: bring water by aqueduct and raise mansions with baths, schooling, plays and oil', () => {
    const p = player('plain');
    const { s, line, put } = p;
    p.village();
    line('road', [12, 26], [12, 18], [22, 18]);
    line('road', [12, 18], [12, 14], [22, 14]);
    line('road', [18, 30], [24, 30], [24, 23]);
    // water from the northern spring to a reservoir above the town
    expect(place(s, 'reservoir', 27, 10)).toBe(true);
    expect(place(s, 'reservoir', 19, 21)).toBe(true);
    line('aqueduct', [26, 11], [23, 11], [23, 22], [22, 22]);
    wells(put);
    services(put);
    homes(p.plots, 24);
    put('granary', 13, 22);
    for (const [x, y] of [[13, 15], [16, 15], [19, 15], [13, 11], [16, 11]]) put('farm', x, y);
    put('claypit', 20, 31);
    put('pottery', 22, 31);
    put('warehouse', 20, 27);
    const baths = put('baths', 19, 27);
    put('baths', 11, 23);
    put('clinic', 10, 29);
    put('clinic', 14, 33);
    // what turns town houses into mansions
    put('school', 8, 33);
    put('theatre', 20, 33);
    for (const [x, y] of [[10, 19], [14, 19]]) put('olivegrove', x, y);
    put('oilpress', 21, 27);
    for (const [x, y] of [[7, 28], [10, 28], [13, 28], [16, 28], [7, 32], [10, 32], [13, 32], [16, 32]])
      if (canPlace(s, 'garden', x, y) === null) place(s, 'garden', x, y);

    const run = p.play(150);
    expect(baths.water, 'baths have piped water').toBeGreaterThan(0);
    expect(s.status, p.progress()).toBe('won');
    expect(run.lowest).toBeGreaterThan(-500);
  });

  const mountain = (defended: boolean) => {
    const p = player('mountain');
    const { s, line, put } = p;
    p.village();
    // streets up to the passes, so that prefects and engineers can look after the towers
    line('road', [10, 26], [10, 19]);
    line('road', [18, 26], [18, 22], [22, 22], [22, 16], [28, 16]);
    line('road', [16, 34], [16, 43]);
    line('road', [18, 34], [30, 34], [30, 42], [31, 42]);
    wells(put);
    services(put);
    homes(p.plots, 26);
    put('granary', 21, 31);
    for (const [x, y] of [[19, 26], [20, 18], [24, 18], [20, 36], [24, 36]]) put('pigfarm', x, y);
    if (defended) {
      for (const [from, to, row] of [[9, 12, 15], [27, 30, 12], [15, 18, 48], [33, 35, 46]])
        for (let x = from; x <= to; x++) expect(place(s, 'wall', x, row), `wall at ${x},${row}`).toBe(true);
      for (const [x, y] of [[9, 17], [11, 17], [27, 14], [29, 14], [15, 44], [17, 44], [33, 43]]) expect(place(s, 'tower', x, y), `tower at ${x},${y}`).toBe(true);
    }
    const run = p.play(150);
    return { s, p, run };
  };

  it('Mons Herminius: wall the passes, set towers behind them and feed the town on pork', () => {
    const { s, p, run } = mountain(true);
    expect(s.status, p.progress()).toBe('won');
    expect(run.lowest).toBeGreaterThan(-500);
    expect(s.raidersSlain).toBeGreaterThan(0);
    expect(run.months).toBeGreaterThanOrEqual(8 * 12);
  });

  it('Mons Herminius is not won with the passes left open', () => {
    const { s, p } = mountain(false);
    expect(s.status, p.progress()).not.toBe('won');
  });
});
