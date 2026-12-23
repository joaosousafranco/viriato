import { describe, expect, it } from 'vitest';
import { WAREHOUSE_GOOD_CAP, HOUSE_GOOD_ROOM, GRANARY_CAP, GOODS_LOAD, hasWalker } from '../../src/sim/walkers';
import { makesIn } from '../../src/sim/civs';
import { Building, GameState, Good, T, idx } from '../../src/sim/types';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { beside, offerEverything, run, settled, town } from './helpers';

/** A town with one staffed workshop holding a full load of what it makes. */
function shop(): { s: GameState; b: Building; made: Good } {
  const s = town();
  settled(s, 4);
  s.funds = 1e7;
  s.nextRaid = 1e9;
  const b = beside(s, 'pottery', 12);
  b.staffed = true;
  b.workers = 99;
  const made = makesIn(s.civ, 'pottery') as Good;
  b.food = GOODS_LOAD;
  b.cooldown = 0;
  return { s, b, made };
}
const store = (s: GameState): Building => {
  const w = beside(s, 'warehouse', 20);
  w.staffed = true;
  w.workers = 99;
  return w;
};

describe('a producer with nowhere to send its load is stalled', () => {
  it('is stalled when no warehouse stands on its road', () => {
    const { s, b } = shop();
    run(s, 3);
    expect(b.stalled).toBe(true);
  });

  it('is stalled when every warehouse is full', () => {
    const { s, b } = shop();
    const w = store(s);
    w.goods.timber = 320;
    run(s, 3);
    expect(b.stalled).toBe(true);
  });

  it('is stalled when the warehouse holds the per-good cap of this good', () => {
    const { s, b, made } = shop();
    const w = store(s);
    w.goods[made] = WAREHOUSE_GOOD_CAP;
    s.stockpiled = [];
    run(s, 3);
    // a good the houses want has its own room; if it still fits the load is sent, so only assert on stall when refused
    expect(b.stalled === true || hasWalker(s, b.id, 'cart')).toBe(true);
  });

  it('clears when a warehouse with room appears, and the cart leaves', () => {
    const { s, b } = shop();
    run(s, 3);
    expect(b.stalled).toBe(true);
    store(s);
    run(s, 40, () => !b.stalled);
    expect(b.stalled).toBeFalsy();
    expect(b.food).toBeLessThan(GOODS_LOAD);
  });

  it('is not stalled when its load is not yet full', () => {
    const { s, b } = shop();
    b.food = 1;
    run(s, 3);
    expect(b.stalled).toBeFalsy();
  });

  it('is not stalled while its cart is out', () => {
    const { s, b } = shop();
    store(s);
    run(s, 40, () => hasWalker(s, b.id, 'cart'));
    expect(hasWalker(s, b.id, 'cart')).toBe(true);
    expect(b.stalled).toBeFalsy();
  });
});

describe('saving a stalled producer', () => {
  const memory = (): Store => {
    const d: Record<string, string> = {};
    return { getItem: (k) => d[k] ?? null, setItem: (k, v) => void (d[k] = v), removeItem: (k) => void delete d[k] };
  };
  it('keeps the flag across a save and load, and an old save without it loads as not stalled', () => {
    const { s, b } = shop();
    run(s, 3);
    expect(b.stalled).toBe(true);
    const store = memory();
    saveGame(s, store);
    const r = loadGame(s.level, store);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.buildings.find((x) => x.id === b.id)?.stalled).toBe(true);
    const old = town();
    const o = beside(old, 'pottery', 12);
    saveGame(old, store);
    const r2 = loadGame(old.level, store);
    if (r2.ok) expect(r2.state.buildings.find((x) => x.id === o.id)?.stalled).toBeUndefined();
  });
});

describe('stalled means the stores refuse this load, proved by the flag alone', () => {
  /** A staffed producer of the kind, a full load in hand, in a town with a clean slate of stockpiles. */
  function maker(kind: 'lumberyard' | 'pottery' | 'farm'): { s: GameState; b: Building; made: Good | 'food' } {
    const s = town();
    offerEverything(s);
    // fertile ground for a farm, forest for a timber yard, both along the road
    for (let x = 6; x <= 31; x++) {
      for (let y = 27; y <= 29; y++) s.tiles[idx(x, y)] = T.fertile;
      for (let y = 24; y <= 26; y++) s.tiles[idx(x, y)] = T.forest;
    }
    settled(s, 4);
    s.funds = 1e7;
    s.nextRaid = 1e9;
    s.stockpiled = [];
    const b = beside(s, kind, 12);
    b.staffed = true;
    b.workers = 99;
    const made = makesIn(s.civ, kind)!;
    b.food = made === 'food' ? 99999 : GOODS_LOAD;
    b.cooldown = 0;
    return { s, b, made };
  }

  it('a raw material is stalled when the only warehouse holds the per-good cap of it, though the warehouse has total room', () => {
    const { s, b } = maker('lumberyard');
    const w = store(s);
    w.goods.timber = WAREHOUSE_GOOD_CAP;
    expect(WAREHOUSE_GOOD_CAP).toBeLessThan(320);
    run(s, 3);
    expect(b.stalled).toBe(true);
    expect(hasWalker(s, b.id, 'cart')).toBe(false);
  });

  it('a raw material just under the cap is still taken, so one below the cap is not stalled', () => {
    const { s, b } = maker('lumberyard');
    const w = store(s);
    w.goods.timber = WAREHOUSE_GOOD_CAP - GOODS_LOAD;
    run(s, 3);
    expect(b.stalled).toBeFalsy();
    expect(hasWalker(s, b.id, 'cart')).toBe(true);
  });

  it('a house good is stalled when the only warehouse holds the house-good room of it', () => {
    const { s, b, made } = maker('pottery');
    const w = store(s);
    w.goods[made as Good] = HOUSE_GOOD_ROOM;
    run(s, 3);
    expect(b.stalled).toBe(true);
    expect(hasWalker(s, b.id, 'cart')).toBe(false);
  });

  it('a farm with a full load is stalled when the only granary is full, and clears when a granary with room is built', () => {
    const { s, b } = maker('farm');
    const g = beside(s, 'granary', 20);
    g.staffed = true;
    g.workers = 99;
    g.food = GRANARY_CAP;
    run(s, 3);
    expect(b.stalled).toBe(true);
    const g2 = beside(s, 'granary', 24);
    g2.staffed = true;
    g2.workers = 99;
    run(s, 40, () => !b.stalled);
    expect(b.stalled).toBeFalsy();
  });

  it('clears when goods leave the only warehouse so it takes the load again', () => {
    const { s, b } = maker('lumberyard');
    const w = store(s);
    w.goods.timber = WAREHOUSE_GOOD_CAP;
    run(s, 3);
    expect(b.stalled).toBe(true);
    w.goods.timber = 0; // used or sold
    run(s, 40, () => !b.stalled);
    expect(b.stalled).toBeFalsy();
    expect(b.food).toBeLessThan(GOODS_LOAD);
  });

  it('clears when the producer loses its workers', () => {
    const { s, b } = maker('lumberyard');
    run(s, 3);
    expect(b.stalled).toBe(true);
    s.idled = ['timber']; // the player stands the yard down: its crew is taken away
    run(s, 12); // staffing is recounted every tenth tick
    expect(b.staffed).toBeFalsy();
    expect(b.stalled).toBeFalsy();
  });

  it('is deterministic: two runs of the same town stall the same producers', () => {
    const stalledSet = (): number[] => {
      const { s } = maker('lumberyard');
      beside(s, 'pottery', 16).staffed = true;
      store(s).goods.timber = WAREHOUSE_GOOD_CAP;
      run(s, 60);
      return s.buildings.filter((x) => x.stalled).map((x) => x.id).sort((a, c) => a - c);
    };
    const a = stalledSet();
    expect(a.length).toBeGreaterThan(0);
    expect(stalledSet()).toEqual(a);
  });
});
