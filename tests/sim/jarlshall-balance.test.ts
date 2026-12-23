import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { houseGoodsOf } from '../../src/sim/civs';
import { PEOPLE_PER_GOOD } from '../../src/sim/houses';
import { step } from '../../src/sim/step';
import { canStartStage, startStage } from '../../src/sim/works';
import { WORKS, Building, GameState, Good, KINDS, Kind, TICKS_PER_MONTH } from '../../src/sim/types';
import { meetAllNeeds, town } from './helpers';

/** Like the helper's `beside`, along the whole of the longer road. */
function beside(s: GameState, kind: Kind, from = 7): Building | null {
  const size = KINDS[kind].size;
  for (let x = from; x <= 55 - size; x++)
    for (const y of [30 - size, 31])
      if (canPlace(s, kind, x, y) === null) {
        place(s, kind, x, y);
        return buildingAt(s, x, y)!;
      }
  return null;
}

const YEARS = 12;
const CENTRE: Kind[] = ['market', 'market', 'warehouse', 'warehouse', 'engineer', 'prefecture'];
const GOODS: Good[] = ['ware', 'cloth', 'mead', 'brooches'];

interface Tally {
  /** Houses that dropped a level, counted each time. */
  downgrades: number;
  /** Houses that fell to fire or collapse. */
  lost: number;
  /** House-months in which a house held none of the good: ware, cloth, mead, brooches. */
  empty: Record<string, number>;
  /** Month the hall stood finished, null when never (or no hall). */
  hallMonths: number | null;
  /** People in the ring of houses at the end. */
  pop: number;
}

/**
 * A Norse town as a modest, well-run player would have it: a ring of lived-in houses that want a Norse house's four goods,
 * one workshop of each kind that makes them, two warehouses, two markets, an engineer and a prefect each (rebuilt at once
 * when one is lost), and silver for the brooch smith topped up every month as trade would. No raids: the question is the
 * goods. With `hall`, the Jarl's Hall is also being built, each stage started the moment it can be paid for.
 */
function run(hall: boolean, level: number, supply: number): Tally {
  const s: GameState = town();
  s.level = 'fjord';
  s.civ = 'norse';
  s.funds = 1e6;
  s.wonOnce = true;
  s.nextRaid = 1e9;
  paint(s, 'road', Array.from({ length: 24 }, (_, i) => ({ x: 31 + i, y: 30 })));
  for (const k of CENTRE) beside(s, k);
  const hs = Array.from({ length: 20 }, () => beside(s, 'house')!);
  for (const h of hs) {
    [h.level, h.pop, h.food] = [level, 15, 1e5];
    meetAllNeeds(h, 'norse');
    for (const g of houseGoodsOf('norse')) h.goods[g] = 6;
  }
  const have = (k: Kind): number => s.buildings.filter((b) => b.kind === k).length;
  const upkeep = (): void => {
    for (const k of new Set(CENTRE)) {
      const want = CENTRE.filter((x) => x === k).length;
      for (let i = have(k); i < want; i++) beside(s, k);
    }
    // what the town's workshops and trade bring in a month, as a share of what its houses eat: shared out over both warehouses
    const houseDemand = (hs.length * 15) / PEOPLE_PER_GOOD;
    const stores = s.buildings.filter((b) => b.kind === 'warehouse');
    for (const b of stores) {
      for (const g of GOODS) b.goods[g] = (b.goods[g] ?? 0) + (houseDemand * supply) / stores.length;
      b.goods.timber = (b.goods.timber ?? 0) + 6;
      b.goods.ore = (b.goods.ore ?? 0) + 1.5;
    }
  };
  upkeep();
  const site = hall ? beside(s, 'jarlshall') : null;
  const lvl = new Map(hs.map((h) => [h.id, h.level]));
  const t: Tally = { downgrades: 0, lost: 0, empty: { ware: 0, cloth: 0, mead: 0, brooches: 0 }, hallMonths: null, pop: 0 };
  for (let i = 0; i < TICKS_PER_MONTH * 12 * YEARS; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      upkeep();
      for (const h of hs) {
        const b = s.buildings.find((x) => x.id === h.id);
        if (b) for (const g of GOODS) if (!(b.goods[g] ?? 0)) t.empty[g]++;
      }
    }
    const w = site && s.buildings.find((x) => x.id === site.id);
    if (w?.build && !w.build.started && canStartStage(s, w) === null) startStage(s, w);
    step(s);
    if (site && !s.buildings.find((x) => x.id === site.id)?.build && t.hallMonths === null) t.hallMonths = Math.round(s.tick / TICKS_PER_MONTH);
    for (const h of hs) {
      const b = s.buildings.find((x) => x.id === h.id);
      if (!b) {
        if (lvl.get(h.id)! > 0) t.lost++;
        lvl.set(h.id, 0);
      } else {
        if (b.level < lvl.get(h.id)!) t.downgrades++;
        lvl.set(h.id, b.level);
      }
    }
  }
  t.pop = hs.reduce((n, h) => n + (s.buildings.find((x) => x.id === h.id)?.pop ?? 0), 0);
  return t;
}

describe("twelve years of a Norse town with and without the Jarl's Hall under way (balance)", () => {
  for (const supply of [1.25]) {
    it(`houses at level 7, goods supplied at ${supply} times what they eat: the hall's own goods starve no one`, () => {
      const without = run(false, 7, supply);
      const withHall = run(true, 7, supply);
      // the same hall with the houses' goods taken out of its bill, to tell the goods from the 12 hands the hall wants
      const kept = WORKS.jarlshall.map((st) => ({ ...st, goods: { ...st.goods } }));
      for (const st of WORKS.jarlshall) for (const g of ['cloth', 'brooches', 'mead'] as const) delete st.goods[g];
      const noGoods = run(true, 7, supply);
      WORKS.jarlshall.forEach((st, i) => (st.goods = kept[i].goods));
      // measured at 1.1, 1.25 and 1.5 times: the hall's brooches, mead and cloth add 4 to 19 downgrades over twelve years
      // to a base of about 240, and the hall's 12 workers account for the rest of its difference
      // 22→23 months after "Markets send a goods buyer for every house good" (84aceb8, re-pinned as the owner approved): the per-good buyers shift
      // the carts' timing, so the hall is under way for one month more (the exact cause is not traced). Lost houses and population are unchanged.
      expect(withHall.hallMonths).toBe(23);
      expect(withHall.lost).toBe(without.lost);
      expect(withHall.pop).toBe(without.pop);
      expect(withHall.downgrades - noGoods.downgrades).toBeLessThanOrEqual(without.downgrades * 0.1);
    }, 120_000);
  }
});
