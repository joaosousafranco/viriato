import { describe, expect, it } from 'vitest';
import { warehouseTakes } from '../../src/sim/economy';
import { CIVS, houseGoodsOf } from '../../src/sim/civs';
import { createLevel } from '../../src/sim/levels';
import { HOUSE_GOOD_ROOM, WAREHOUSE_CAP, WAREHOUSE_GOOD_CAP, GOODS_LOAD, stored } from '../../src/sim/walkers';
import { Building, GameState, Good, T, idx } from '../../src/sim/types';
import { roadNextTo } from '../../src/sim/paths';
import { spawn } from '../../src/sim/walkers';
import { beside, run, settled, town } from './helpers';

const forest = (s: GameState): void => {
  for (let x = 16; x < 24; x++) for (let y = 24; y < 28; y++) s.tiles[idx(x, y)] = T.forest;
};
/** Funds to spare and no raiders; the run keeps wear and fire off every building so none burns or falls in the years it covers. */
const watch = (s: GameState): void => {
  s.funds = 1e7;
  s.nextRaid = 1e9;
};
/** Play `ticks`, minding the buildings, and return the most `good` any one warehouse held at a tick. */
function play(s: GameState, ticks: number, good: Good): number {
  let most = 0;
  for (let i = 0; i < ticks; i++) {
    if (i % 100 === 0) for (const b of s.buildings) [b.wear, b.fire] = [0, 0];
    run(s, 1);
    for (const w of warehouses(s)) most = Math.max(most, w.goods[good] ?? 0);
  }
  return most;
}
const warehouses = (s: GameState): Building[] => s.buildings.filter((b) => b.kind === 'warehouse');

describe('the warehouse rule with one warehouse and with six', () => {
  it('one warehouse: three timber yards fill it with timber no further than the cap', () => {
    const s = town();
    settled(s, 14);
    watch(s);
    forest(s);
    for (let i = 0; i < 3; i++) beside(s, 'lumberyard', 16 + i * 3).workers = 5;
    const store = beside(s, 'warehouse', 26);
    const most = play(s, 24000, 'timber');
    expect(s.buildings).toContain(store);
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(WAREHOUSE_GOOD_CAP);
  }, 120_000);

  it('six warehouses: each keeps to its own cap, and together they hold up to six caps', () => {
    const s = town();
    watch(s);
    forest(s);
    for (let i = 0; i < 6; i++) beside(s, 'warehouse', 7);
    const yards = [0, 1, 2].map((i) => beside(s, 'lumberyard', 7 + i * 3));
    settled(s, 4, 7);
    for (const y of yards) y.workers = 5;
    const most = play(s, 40000, 'timber');
    const ws = warehouses(s);
    expect(ws.length).toBe(6);
    expect(most).toBeLessThanOrEqual(WAREHOUSE_GOOD_CAP);
    expect(ws.reduce((n, w) => n + (w.goods.timber ?? 0), 0)).toBeGreaterThan(WAREHOUSE_GOOD_CAP);
  }, 120_000);

  // Found by the Rome and Norse ten-year runs: the cap is checked when a cart sets out, not when it arrives, so carts that
  // set out together from several yards overshoot it by a load or two (64 against 48 in this town).
  it('one warehouse: four timber yards never put it over the cap (carts in flight overshoot it)', () => {
    const s = town();
    settled(s, 14);
    watch(s);
    forest(s);
    for (let i = 0; i < 4; i++) beside(s, 'lumberyard', 12 + i * 3).workers = 5;
    const store = beside(s, 'warehouse', 26);
    const most = play(s, 24000, 'timber');
    expect(s.buildings).toContain(store);
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(WAREHOUSE_GOOD_CAP);
  }, 120_000);

  it('a full raw good in one warehouse does not stop a house good going in', () => {
    const s = createLevel('valley');
    const w = { goods: { timber: WAREHOUSE_GOOD_CAP } } as unknown as Building;
    expect(warehouseTakes(s, w, 'timber', GOODS_LOAD)).toBe(false);
    expect(warehouseTakes(s, w, 'pots', GOODS_LOAD)).toBe(true);
  });

  it('a house good fills only its room, so the other three keep theirs even when the warehouse holds nothing else', () => {
    for (const id of ['valley', 'dyflin'] as const) {
      const s = createLevel(id);
      const w = { goods: {} as Record<string, number> } as unknown as Building;
      const wanted = houseGoodsOf(s.civ);
      for (const g of wanted) while (warehouseTakes(s, w, g, GOODS_LOAD)) w.goods[g] = (w.goods[g] ?? 0) + GOODS_LOAD;
      for (const g of wanted) expect(w.goods[g], `${id} ${g}`).toBe(HOUSE_GOOD_ROOM);
      expect(stored(w)).toBe(4 * HOUSE_GOOD_ROOM);
      expect(stored(w)).toBeLessThanOrEqual(WAREHOUSE_CAP);
    }
  });
});

describe('a good that is both raw and a house good', () => {
  it('does not exist in either civilization: no house good is a workshop\'s material', () => {
    for (const civ of CIVS.filter((c) => c.playable)) for (const g of civ.houseGoods) expect(Object.values(civ.uses), `${civ.id} ${g}`).not.toContain(g);
  });

  it('should one ever exist, the house-good room rule decides it, never the raw cap', () => {
    const s = createLevel('valley');
    s.civ = 'rome';
    // pots is a house good: filled to just under its room it takes one more load, and at the room it takes none
    const w = { goods: { pots: HOUSE_GOOD_ROOM - GOODS_LOAD } } as unknown as Building;
    expect(warehouseTakes(s, w, 'pots', GOODS_LOAD)).toBe(true);
    w.goods.pots = HOUSE_GOOD_ROOM;
    expect(warehouseTakes(s, w, 'pots', GOODS_LOAD)).toBe(false);
  });
});

describe('a warehouse set to take only one good', () => {
  it('has no such setting: the only thing that keeps a good out of workshops is the town-wide stockpile', () => {
    const s = createLevel('valley');
    expect(Object.keys(s.buildings[0] ?? {})).not.toContain('accepts');
    expect(Array.isArray(s.stockpiled)).toBe(true);
  });

  it('a stockpiled raw good fills a warehouse as it did before the caps, but never past its 320', () => {
    const s = town();
    settled(s, 14);
    watch(s);
    forest(s);
    s.stockpiled = ['timber' as Good];
    for (let i = 0; i < 3; i++) beside(s, 'lumberyard', 16 + i * 3).workers = 5;
    const store = beside(s, 'warehouse', 26);
    const most = play(s, 24000, 'timber');
    // 8555e10: a good the player holds on purpose may fill the warehouse, as before; the whole warehouse is still the limit
    expect(s.buildings).toContain(store);
    expect(most).toBeGreaterThan(WAREHOUSE_GOOD_CAP);
    expect(most).toBeLessThanOrEqual(WAREHOUSE_CAP);
  }, 120_000);
});

describe('a cart that arrives at a warehouse that no longer has room', () => {
  const setup = (second: boolean) => {
    const s = town();
    watch(s);
    forest(s);
    const yard = beside(s, 'lumberyard', 12);
    const full = beside(s, 'warehouse', 16);
    const other = second ? beside(s, 'warehouse', 20) : null;
    for (const w of [full, other]) if (w) w.staffed = true;
    full.goods.timber = WAREHOUSE_GOOD_CAP;
    const at = roadNextTo(s, full)!;
    spawn(s, 'cart', yard, at, { target: full.id, path: [], cargo: GOODS_LOAD, good: 'timber' });
    return { s, yard, full, other };
  };
  const total = (bs: (Building | null)[]): number => bs.reduce((n, b) => n + (b ? (b.goods.timber ?? 0) + b.food : 0), 0);

  it('takes its load to another warehouse that has room, losing nothing', () => {
    const { s, yard, full, other } = setup(true);
    const before = total([yard, full, other]);
    for (let i = 0; i < 400; i++) run(s, 1);
    expect(full.goods.timber).toBeLessThanOrEqual(WAREHOUSE_GOOD_CAP);
    expect(other!.goods.timber).toBe(GOODS_LOAD);
    expect(total([yard, full, other])).toBeGreaterThanOrEqual(before);
  });

  it('with no other warehouse, takes the load back to the yard that made it', () => {
    const { s, yard, full } = setup(false);
    yard.food = 0;
    const before = total([yard, full]);
    for (let i = 0; i < 400; i++) run(s, 1);
    expect(full.goods.timber).toBe(WAREHOUSE_GOOD_CAP);
    expect(total([yard, full])).toBeGreaterThanOrEqual(before);
    expect(s.walkers.some((w) => w.role === 'cart')).toBe(false);
  });
});
