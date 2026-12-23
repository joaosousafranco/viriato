import { describe, expect, it } from 'vitest';
import { canPlace, demolish, place } from '../../src/sim/build';
import { stepStaffing } from '../../src/sim/economy';
import { openAllSteps } from '../../src/sim/availability';
import { createLevel, offers } from '../../src/sim/levels';
import { berthOf } from '../../src/sim/sea';
import { SHIP_INTERVAL } from '../../src/sim/ships';
import { SHIP_LOAD, callAt, openRoute, partnersOf, townStock } from '../../src/sim/trade';
import { GameState, MAP_SIZE, T, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** The village with a navigable channel running the width of the map, just north of its street. */
function harbour(): GameState {
  const s = town();
  for (let x = 0; x < MAP_SIZE; x++) {
    for (const y of [25, 26]) s.tiles[idx(x, y)] = T.water;
    for (const y of [27, 28, 29]) s.tiles[idx(x, y)] = T.grass;
  }
  s.funds = 5000;
  return s;
}

/** A staffed dock on the channel, a warehouse full of pots and furniture, and a sea route open. */
function port() {
  const s = harbour();
  settled(s, 8);
  const store = beside(s, 'warehouse', 20);
  const dock = beside(s, 'dock', 8);
  store.goods.pots = 80;
  s.trade.pots = 'export';
  openRoute(s, 'olisipo');
  stepStaffing(s);
  return { s, store, dock };
}

/** Bridges across the whole channel either side of the dock. */
function shutIn(s: GameState, dockX: number): void {
  for (const x of [dockX - 2, dockX + 4]) for (const y of [25, 26]) place(s, 'bridge', x, y);
}

describe('where a dock can stand', () => {
  it('needs one whole side on water a ship can reach from the edge of the map', () => {
    const s = harbour();
    expect(canPlace(s, 'dock', 10, 27)).toBeNull();
    expect(canPlace(s, 'dock', 10, 32)).toBe('needsSea');
    // a spit of land under one end of the side leaves the quay partly dry
    s.tiles[idx(12, 26)] = T.grass;
    expect(canPlace(s, 'dock', 10, 27)).toBe('needsSea');
  });

  it('is no use on a pond', () => {
    const s = town();
    s.funds = 5000;
    for (let y = 32; y <= 36; y++) for (let x = 8; x <= 16; x++) s.tiles[idx(x, y)] = y >= 34 ? T.water : T.grass;
    expect(canPlace(s, 'dock', 10, 31)).toBe('needsSea');
  });

  it('is offered only in towns that can be reached by sea', () => {
    expect(offers('valley', 'dock')).toBe(true);
    expect(offers('estuary', 'dock')).toBe(true);
    expect(offers('plain', 'dock')).toBe(false);
    expect(offers('mountain', 'dock')).toBe(false);
  });

  it('has somewhere to go on the banks of the Valley and Salacia as they are drawn', () => {
    for (const id of ['valley', 'estuary'] as const) {
      const s = createLevel(id);
      openAllSteps(s);
      let spots = 0;
      for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(s, 'dock', x, y) === null) spots++;
      expect(spots, id).toBeGreaterThan(10);
    }
  });
});

describe('sea trade', () => {
  it('has a town to sail to from both river levels', () => {
    for (const id of ['valley', 'estuary'] as const) expect(partnersOf(createLevel(id)).filter((p) => p.sea), id).toHaveLength(2);
  });

  it('a ship sails in from the edge, lies at the quay, takes what its town buys and sails away', () => {
    const { s, dock } = port();
    run(s, SHIP_INTERVAL * 2, () => s.ships.length > 0);
    expect(s.ships).toHaveLength(1);
    const ship = s.ships[0];
    expect(ship.partner).toBe('olisipo');
    expect([ship.x, ship.y].some((v) => Math.round(v) === 0 || Math.round(v) === MAP_SIZE - 1)).toBe(true);
    run(s, 3000, () => ship.wait > 0);
    expect([Math.round(ship.x), Math.round(ship.y)]).toEqual([dock.x + 1, dock.y - 1]);
    const funds = s.funds;
    dock.goods.pots = 40;
    run(s, 2000, () => ship.returning);
    expect(dock.goods.pots).toBeLessThanOrEqual(40 - SHIP_LOAD + 8);
    expect(s.funds).toBeGreaterThan(funds);
    run(s, 3000, () => !s.ships.includes(ship));
    expect(s.ships).not.toContain(ship);
  });

  it('a ship carries more than a caravan', () => {
    const { s, dock } = port();
    dock.goods.pots = 40;
    callAt(s, dock, 'olisipo');
    expect(dock.goods.pots).toBe(40 - SHIP_LOAD);
    expect(SHIP_LOAD).toBeGreaterThan(16);
  });

  it('the dock sends porters for what a sea town buys, and a trading post does not hoard it', () => {
    const { s, dock } = port();
    const post = beside(s, 'tradepost', 12);
    run(s, 1200);
    expect(dock.goods.pots ?? 0).toBeGreaterThan(0);
    expect(post.goods.pots ?? 0).toBe(0);
  });

  it('brings no caravan for a sea route, and no ship for a land one', () => {
    const { s } = port();
    beside(s, 'tradepost', 12);
    run(s, SHIP_INTERVAL * 2);
    expect(s.walkers.some((w) => w.role === 'caravan')).toBe(false);
    const land = port().s;
    land.routes = ['scallabis'];
    run(land, SHIP_INTERVAL * 2);
    expect(land.ships).toHaveLength(0);
  });

  it('counts what lies at the dock as the town\'s stock', () => {
    const { s, dock } = port();
    const before = townStock(s, 'oil');
    dock.goods.oil = 12;
    expect(townStock(s, 'oil')).toBe(before + 12);
  });
});

describe('a way to the sea', () => {
  it('is lost to bridges, with a warning, and ships stop coming until one is cleared', () => {
    const { s, dock } = port();
    expect(berthOf(s, dock)).not.toBeNull();
    shutIn(s, dock.x);
    expect(berthOf(s, dock)).toBeNull();
    expect(s.news.filter((n) => n === 'shipsBlocked')).toHaveLength(1);
    run(s, SHIP_INTERVAL * 2);
    expect(s.ships).toHaveLength(0);
    for (const y of [25, 26]) demolish(s, dock.x - 2, y);
    expect(berthOf(s, dock)).not.toBeNull();
    run(s, SHIP_INTERVAL * 2, () => s.ships.length > 0);
    expect(s.ships).toHaveLength(1);
  });

  it('a ship whose dock is pulled down turns round and leaves', () => {
    const { s, dock } = port();
    run(s, SHIP_INTERVAL * 2, () => s.ships.length > 0);
    run(s, 60);
    demolish(s, dock.x, dock.y);
    run(s, 4000, () => s.ships.length === 0);
    expect(s.ships).toHaveLength(0);
  });
});
