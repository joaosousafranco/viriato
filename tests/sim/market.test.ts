import { describe, expect, it } from 'vitest';
import { paint } from '../../src/sim/build';
import { BUYER_LOAD, MARKET_CAP, ROAM_STEPS, spawn, stepWalkers } from '../../src/sim/walkers';
import { idx } from '../../src/sim/types';
import { ROAD_Y, beside, run, settled, town } from './helpers';

describe('markets keep themselves stocked', () => {
  it('sends for food and for goods at the same time, not one errand after the other', () => {
    const s = town();
    settled(s, 8);
    const g = beside(s, 'granary', 16);
    const w = beside(s, 'warehouse', 20);
    const m = beside(s, 'market', 24);
    g.food = 1000;
    w.goods.pots = 16;
    let both = false;
    run(s, 200, () => (both = s.walkers.filter((x) => x.role === 'buyer' && x.home === m.id).length === 2));
    expect(both).toBe(true);
    const buyers = s.walkers.filter((x) => x.role === 'buyer');
    expect(buyers.map((x) => x.good).sort()).toEqual(['pots', undefined]);
  });

  it('sends one goods buyer for every house good the warehouses hold, not one in all', () => {
    const s = town();
    settled(s, 8);
    const w = beside(s, 'warehouse', 20);
    const m = beside(s, 'market', 24);
    w.goods.pots = 16;
    w.goods.oil = 16;
    let carried: (string | undefined)[] = [];
    run(s, 200, () => (carried = s.walkers.filter((x) => x.role === 'buyer' && x.home === m.id && x.good).map((x) => x.good)).length === 2);
    expect(carried.sort()).toEqual(['oil', 'pots']);
  });

  it('never has two goods buyers out for the same good, over a long run', () => {
    const s = town();
    settled(s, 8);
    const w = beside(s, 'warehouse', 20);
    const m = beside(s, 'market', 24);
    w.goods.pots = 400;
    w.goods.oil = 400;
    let sent = 0;
    run(s, 1500, () => {
      const goods = s.walkers.filter((x) => x.role === 'buyer' && x.home === m.id && x.good).map((x) => x.good);
      sent = Math.max(sent, goods.length);
      expect(new Set(goods).size, `buyers out: ${goods.join(',')}`).toBe(goods.length);
      return false;
    });
    expect(sent).toBeGreaterThan(0);
  });

  it('walks past a granary that is nearly empty to one that can fill the basket', () => {
    const s = town();
    settled(s, 8);
    const near = beside(s, 'granary', 16);
    const m = beside(s, 'market', 20);
    const far = beside(s, 'granary', 24);
    near.food = 5;
    far.food = 1000;
    run(s, 400, () => m.food >= BUYER_LOAD);
    expect(m.food).toBeGreaterThanOrEqual(BUYER_LOAD);
    expect(near.food).toBe(5);
  });

  it('still takes what a poor granary has when there is nothing better', () => {
    const s = town();
    settled(s, 8);
    const near = beside(s, 'granary', 16);
    const m = beside(s, 'market', 20);
    near.food = 30;
    run(s, 400, () => m.food > 0);
    expect(m.food).toBe(30);
  });

  it('tops up before it runs low, taking only what fits', () => {
    const s = town();
    settled(s, 8);
    const g = beside(s, 'granary', 16);
    const m = beside(s, 'market', 20);
    g.food = 1000;
    m.food = MARKET_CAP - 100;
    let most = 0;
    run(s, 300, () => {
      most = Math.max(most, m.food);
      return false;
    });
    expect(most).toBe(MARKET_CAP);
    expect(g.food).toBe(900);
  });
});

describe('patrols cover new ground', () => {
  it('on a grid of streets a walker keeps to streets it has not yet walked', () => {
    const s = town();
    settled(s, 2);
    const shrine = beside(s, 'shrine', 12);
    const tiles: { x: number; y: number }[] = [];
    for (let x = 10; x <= 22; x++) for (let y = 12; y <= 24; y++) if (x % 2 === 0 || y % 2 === 0) tiles.push({ x, y });
    paint(s, 'road', tiles);
    for (let n = 0; n < 12; n++) {
      s.walkers = [];
      const w = spawn(s, 'priest', shrine, idx(16, 18), { steps: ROAM_STEPS });
      const seen = new Set<number>();
      for (let t = 0; t < 400 && w.steps > 0; t++) {
        stepWalkers(s);
        s.tick++;
        seen.add(idx(Math.round(w.x), Math.round(w.y)));
      }
      expect(seen.size).toBeGreaterThanOrEqual(ROAM_STEPS - 5);
    }
    expect(ROAD_Y).toBe(30);
  });
});
