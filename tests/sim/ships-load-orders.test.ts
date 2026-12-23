import { beforeEach, describe, expect, it, vi } from 'vitest';

// ships.ts and economy.ts import each other through gods.ts. Whichever of them a program loads first decides what the
// other sees while it is still being built, so each order is tried in a fresh module registry.
const LOAD = {
  step: () => import('../../src/sim/step'),
  ships: () => import('../../src/sim/ships'),
  economy: () => import('../../src/sim/economy'),
  gods: () => import('../../src/sim/gods'),
  fleet: () => import('../../src/sim/fleet'),
  trade: () => import('../../src/sim/trade'),
  voyages: () => import('../../src/sim/voyages'),
};
type M = keyof typeof LOAD;

function permutations<T>(xs: T[]): T[][] {
  return xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

// every order of the three that the issue names, and each of the other modules first
const ORDERS: M[][] = [...permutations<M>(['step', 'ships', 'economy']), ...(['gods', 'fleet', 'trade', 'voyages'] as M[]).map((m) => [m, 'step', 'ships', 'economy'] as M[])];

describe('the ships sail whichever module is loaded first', () => {
  beforeEach(() => vi.resetModules());

  for (const order of ORDERS) {
    it(`loading ${order.join(' → ')}: SHIP_INTERVAL is a number and a ship sails in`, async () => {
      for (const m of order) await LOAD[m]();
      const { SHIP_INTERVAL } = await import('../../src/sim/ships');
      const { TICKS_PER_MONTH, MAP_SIZE, T, idx } = await import('../../src/sim/types');
      const { stepStaffing } = await import('../../src/sim/economy');
      const { openRoute } = await import('../../src/sim/trade');
      const { beside, run, settled, town } = await import('./helpers');
      expect(typeof SHIP_INTERVAL).toBe('number');
      expect(Number.isFinite(SHIP_INTERVAL)).toBe(true);
      expect(SHIP_INTERVAL).toBe(TICKS_PER_MONTH * 2);

      const s = town();
      for (let x = 0; x < MAP_SIZE; x++) {
        for (const y of [25, 26]) s.tiles[idx(x, y)] = T.water;
        for (const y of [27, 28, 29]) s.tiles[idx(x, y)] = T.grass;
      }
      s.funds = 5000;
      settled(s, 8);
      beside(s, 'warehouse', 20);
      beside(s, 'dock', 8);
      openRoute(s, 'olisipo');
      stepStaffing(s);
      run(s, SHIP_INTERVAL * 2, () => s.ships.length > 0);
      expect(s.ships.length).toBeGreaterThan(0);
    }, 60_000);
  }
});
