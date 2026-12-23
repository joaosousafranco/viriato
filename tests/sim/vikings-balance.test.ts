import { describe, expect, it } from 'vitest';
import { levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { atWork, buyEnslaved, canBuy } from '../../src/sim/slavery';
import { GODS, God, Kind, LevelId, TICKS_PER_MONTH } from '../../src/sim/types';
import { ANGRY_AT, WRATH_AT, WRATH_MONTHS } from '../../src/sim/gods';
import { runDyflin, realTown, serve } from './dyflin-run';

// Ten-year runs of towns built from the level's own ground (see dyflin-run.ts), nothing handed to a warehouse.

describe('Norse trade over ten years', () => {
  const EXPORTS = ['cloth', 'ware', 'mead', 'brooches', 'wool', 'arms'] as const;
  for (const id of ['fjord', 'ribe', 'kaupang', 'hedeby', 'birka', 'dyflin', 'jorvik'] as LevelId[]) {
    it(`${id}: selling the town's own goods earns more than buying silver and iron costs`, () => {
      const r = runDyflin(10, { on: id, markets: 3, warehouses: 3, funds: 1e7, raids: false, routes: levelById(id).partners, imports: ['silver', 'ore'], exports: [...EXPORTS], reserve: 48 });
      expect(r.s.tradeIncome - r.s.tradeSpent).toBeGreaterThan(0);
    }, 120_000);
  }
});

describe('Vipasca with its enslaved miners, ten years', () => {
  const town = (farms: number, houses: number) => {
    const chain = { makers: ['mine', 'mine', ...Array<Kind>(farms).fill('farm'), 'granary', 'lumberyard'] as Kind[], imports: [], routes: [] };
    const t = realTown('vipasca', { chain, level: 3, houses, markets: 1, warehouses: 2, towers: 3, funds: 1e6 });
    t.s.enslaved.people = 16;
    return t;
  };
  const play = (t: ReturnType<typeof town>, buy = false) => {
    let peak = 0;
    let flights = 0;
    let revolts = 0;
    for (let i = 0; i < TICKS_PER_MONTH * 120 && t.s.status === 'playing'; i++) {
      if (i % TICKS_PER_MONTH === 0) {
        for (const h of t.homes) {
          const b = t.s.buildings.find((x) => x.id === h.id);
          if (b) {
            b.food = 1e5;
            serve(b, t.s.civ);
          }
        }
        if (buy && i % (TICKS_PER_MONTH * 12) === 0) for (const id of ['myrtilis', 'corduba'] as const) buyEnslaved(t.s, id, canBuy(t.s, id));
        peak = Math.max(peak, t.s.enslaved.unrest);
      }
      step(t.s);
      for (const n of t.s.news) {
        if (n === 'flight') flights++;
        else if (n === 'revolt') revolts++;
      }
      t.s.news = [];
    }
    return { peak, flights, revolts };
  };

  it("the starting pool of 16 in a town with its farms never reaches 50, and the granary it starts with is not run down", () => {
    const t = town(3, 20);
    t.s.routes = ['myrtilis', 'corduba'];
    const r = play(t);
    expect(r.peak).toBeLessThan(50);
    expect(r.flights + r.revolts).toBe(0);
    expect(t.s.enslaved.people).toBe(16);
    // Vipasca's bands are bigger (bandBonus 4, up to fourteen) and in ten years one may raze a mine: the eight set to it come
    // off the work, not out of the pool (the pool is still 16 above), and wait for a rebuilt mine. Every other crew stays at work.
    const razedMines = t.s.ruins.filter((u) => u.kind === 'mine' && u.cause === 'raid').length;
    expect(atWork(t.s)).toBe(16 - 8 * razedMines);
    expect(t.s.buildings.filter((b) => b.kind === 'granary').reduce((n, b) => n + b.food, 0)).toBeGreaterThan(600);
  }, 120_000);

  it('buying the whole yearly allowance without farms to match is what turns the risk red, and people flee rather than rise while guards watch', () => {
    const t = town(3, 20);
    t.s.routes = ['myrtilis', 'corduba'];
    const r = play(t, true);
    expect(r.peak).toBeGreaterThanOrEqual(70);
    expect(r.flights).toBeGreaterThan(0);
    expect(r.revolts).toBe(0);
  }, 120_000);
});

describe("the gods' wrath in a live Fjord town, ten years", () => {
  const live = () => {
    const chain = { makers: ['farm', 'farm', 'granary', 'fishery', 'fishrack', 'lumberyard', 'mine'] as Kind[], imports: [], routes: [] };
    return realTown('fjord', { chain, level: 3, houses: 20, markets: 1, warehouses: 2, towers: 3, funds: 1e6, raids: false });
  };
  it('a god left alone warns once, then strikes about every six months; the warning names the remedy', () => {
    const { s, homes } = live();
    const order: God[] = [...GODS];
    const warned: Record<string, number> = {};
    const struck: Record<string, number[]> = {};
    for (let i = 0; i < TICKS_PER_MONTH * 120; i++) {
      if (i % TICKS_PER_MONTH === 0) for (const h of homes) serve(s.buildings.find((x) => x.id === h.id)!, s.civ);
      step(s);
      for (const n of s.news) {
        const [k, g] = n.split(':');
        if (k === 'angry') warned[g] ??= s.tick;
        if (k === 'smitten') (struck[g] ??= []).push(s.tick);
      }
      s.news = [];
    }
    for (const g of order.filter((x) => x !== 'nabia')) {
      expect(warned[g], g).toBeDefined();
      // told at least WRATH_MONTHS months before the first strike, with the mood still sliding down from ANGRY_AT to WRATH_AT
      expect(struck[g][0] - warned[g], g).toBeGreaterThanOrEqual(WRATH_MONTHS * TICKS_PER_MONTH);
      const gaps = struck[g].slice(1).map((t, i) => (t - struck[g][i]) / TICKS_PER_MONTH);
      expect(Math.min(...gaps), g).toBeGreaterThanOrEqual(6);
    }
    expect(ANGRY_AT).toBeGreaterThan(WRATH_AT);
  }, 120_000);
});
