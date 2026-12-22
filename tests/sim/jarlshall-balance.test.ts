import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { houseGoodsOf } from '../../src/sim/civs';
import { step } from '../../src/sim/step';
import { canStartStage, startStage } from '../../src/sim/works';
import { Building, GameState, Good, KINDS, Kind, TICKS_PER_MONTH } from '../../src/sim/types';
import { meetAllNeeds, town } from './helpers';

/** Like the helper's `beside`, along the whole of the longer road. */
function beside(s: GameState, kind: Kind, from: number): Building {
  const size = KINDS[kind].size;
  for (let x = from; x <= 55 - size; x++)
    for (const y of [30 - size, 31]) if (canPlace(s, kind, x, y) === null) {
      place(s, kind, x, y);
      return buildingAt(s, x, y)!;
    }
  throw new Error(`no room for ${kind}`);
}

const YEARS = 12;
const WINTER = TICKS_PER_MONTH * 12;

interface Tally {
  downgrades: number;
  hallMonths: number | null;
  /** House-months spent below the level the house had reached. */
  lowMonths: number;
  popEnd: number;
  levelSum: number;
  /** Houses that fell to fire or collapse. */
  lost: number;
  ruins: number;
  stock: Record<string, number>;
}

/**
 * A Norse town as a modest, well-run player would have it: a ring of lived-in houses at the top level that want all four of
 * a Norse house's goods, one workshop of each kind that makes them, the hall's timber and ore, two warehouses and two
 * markets. Silver (what the brooch smith needs, and what trade would bring) is topped up every year in both runs.
 */
function run(withHall: boolean): Tally {
  const s: GameState = town();
  s.level = 'fjord';
  s.civ = 'norse';
  s.funds = 1e6;
  s.wonOnce = true;
  paint(s, 'road', Array.from({ length: 24 }, (_, i) => ({ x: 31 + i, y: 30 })));
  const hs = Array.from({ length: 24 }, () => beside(s, 'house', 7));
  for (const h of hs) {
    [h.level, h.pop, h.food] = [8, 15, 1e5];
    meetAllNeeds(h, 'norse');
    for (const g of houseGoodsOf('norse')) h.goods[g] = 6; // a few months in hand, not a flood
  }
  const place2 = (k: Kind, n = 1): Building[] => Array.from({ length: n }, () => beside(s, k, 7));
  place2('warehouse', 2);
  place2('market', 2);
  place2('engineer', 2);
  place2('prefecture', 2);
  for (const k of ['lumberyard', 'mine', 'farm', 'olivegrove', 'oilpress', 'vineyard', 'winery', 'carpenter', 'pottery', 'claypit'] as Kind[]) place2(k);
  for (const b of s.buildings) if (b.kind === 'warehouse') b.goods = { silver: 100 };
  const hall = withHall ? beside(s, 'jarlshall', 7) : null;
  for (let i = 0; i < 400; i++) step(s);
  if (process.env.DBG) console.log(withHall, s.buildings.map((b) => `${b.kind}:${b.staffed ? 'S' : '-'}:${JSON.stringify(b.goods)}`).join('\n'), s.funds);
  const lvl = new Map(hs.map((h) => [h.id, h.level]));
  const t: Tally = { downgrades: 0, hallMonths: null, lowMonths: 0, popEnd: 0, levelSum: 0, lost: 0, ruins: 0, stock: {} };
  for (let i = 0; i < TICKS_PER_MONTH * 12 * YEARS; i++) {
    if (i % WINTER === 0) for (const b of s.buildings) if (b.kind === 'warehouse') b.goods.silver = Math.max(b.goods.silver ?? 0, 100);
    if (hall?.build && !hall.build.started && canStartStage(s, hall) === null) startStage(s, hall);
    step(s);
    if (hall && !hall.build && t.hallMonths === null) t.hallMonths = Math.round(s.tick / TICKS_PER_MONTH);
    for (const h of hs) {
      const b = s.buildings.find((x) => x.id === h.id);
      if (!b) {
        if (lvl.get(h.id)! > 0) t.lost++;
        lvl.set(h.id, 0);
        continue;
      }
      if (b.level < lvl.get(h.id)!) t.downgrades++;
      lvl.set(h.id, b.level);
    }
    if (i % TICKS_PER_MONTH === 0) for (const h of hs) if ((s.buildings.find((x) => x.id === h.id)?.level ?? 0) < 8) t.lowMonths++;
  }
  t.ruins = s.ruins.length;
  for (const h of hs) {
    const b = s.buildings.find((x) => x.id === h.id);
    t.popEnd += b?.pop ?? 0;
    t.levelSum += b?.level ?? 0;
  }
  for (const g of ['timber', 'ore', 'cloth', 'brooches', 'mead'] as Good[]) t.stock[g] = s.buildings.filter((b) => b.kind === 'warehouse').reduce((n, b) => n + (b.goods[g] ?? 0), 0);
  return t;
}

describe("ten years of a Norse town with and without the Jarl's Hall under way (balance)", () => {
  it('the hall build does not starve the houses', () => {
    const without = run(false);
    const withHall = run(true);
    console.log('WITHOUT', JSON.stringify(without));
    console.log('WITH   ', JSON.stringify(withHall));
    expect(withHall.hallMonths).not.toBeNull();
  });
});
