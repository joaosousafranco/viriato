import { describe, expect, it } from 'vitest';
import { FESTIVALS, FESTIVAL_SIZES, canHoldFestival, holdFestival, stepGods } from '../../src/sim/gods';
import { GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

const YEAR = TICKS_PER_MONTH * 12;

/** A town with a shrine to Bandua and a warehouse, well into its second year. */
function withShrine() {
  const s = town();
  settled(s, 12);
  s.funds = 1000;
  const shrine = beside(s, 'shrine', 7);
  shrine.temple = { god: 'bandua' };
  const store = beside(s, 'warehouse', 20);
  s.tick = YEAR * 2;
  return { s, shrine, store };
}

describe('festivals (G-4, G-5)', () => {
  it('a small festival costs its price, lifts the god at once, pleases Viriato a little and is booked', () => {
    const { s } = withShrine();
    const fav = s.favour;
    s.gods.bandua.mood = 40;
    const funds = s.funds;
    expect(canHoldFestival(s, 'bandua', 'small')).toEqual({ ok: true });
    expect(holdFestival(s, 'bandua', 'small')).toBe(true);
    expect(s.funds).toBe(funds - FESTIVALS.small.cost);
    expect(s.gods.bandua.mood).toBe(40 + FESTIVALS.small.mood);
    expect(s.gods.bandua.lastFestival).toBe(s.tick);
    expect(s.favour).toBe(fav + FESTIVALS.small.favour);
    expect(s.ledger.now.festivals).toBe(FESTIVALS.small.cost);
    expect(s.news).toContain('festival:bandua');
  });

  it('a second festival to the same god is refused until a year has passed', () => {
    const { s } = withShrine();
    holdFestival(s, 'bandua', 'small');
    expect(canHoldFestival(s, 'bandua', 'medium')).toEqual({ ok: false, why: 'year' });
    const funds = s.funds;
    expect(holdFestival(s, 'bandua', 'medium')).toBe(false);
    expect(s.funds).toBe(funds);
    s.tick += YEAR - 1;
    expect(canHoldFestival(s, 'bandua', 'small')).toEqual({ ok: false, why: 'year' });
    s.tick += 1;
    expect(canHoldFestival(s, 'bandua', 'small')).toEqual({ ok: true });
  });

  it('a festival to one god does not bar the others', () => {
    const { s } = withShrine();
    const other = beside(s, 'shrine', 9);
    other.temple = { god: 'nabia' };
    holdFestival(s, 'bandua', 'small');
    expect(canHoldFestival(s, 'nabia', 'small')).toEqual({ ok: true });
  });

  it('is refused for want of money, naming money', () => {
    const { s } = withShrine();
    s.funds = FESTIVALS.medium.cost - 1;
    expect(canHoldFestival(s, 'bandua', 'medium')).toEqual({ ok: false, why: 'money' });
    expect(canHoldFestival(s, 'bandua', 'small')).toEqual({ ok: true });
  });

  it('a grand festival needs wine in the warehouses, and uses it up', () => {
    const { s, store } = withShrine();
    expect(canHoldFestival(s, 'bandua', 'grand')).toEqual({ ok: false, why: 'drink' });
    store.goods.wine = FESTIVALS.grand.wine - 1;
    expect(canHoldFestival(s, 'bandua', 'grand')).toEqual({ ok: false, why: 'drink' });
    store.goods.wine = FESTIVALS.grand.wine + 5;
    expect(holdFestival(s, 'bandua', 'grand')).toBe(true);
    expect(store.goods.wine).toBe(5);
  });

  it('takes wine from more than one store, and none when the festival is refused', () => {
    const { s, store } = withShrine();
    const post = beside(s, 'tradepost', 24);
    store.goods.wine = 12;
    post.goods.wine = 12;
    s.funds = 10;
    expect(holdFestival(s, 'bandua', 'grand')).toBe(false);
    expect((store.goods.wine ?? 0) + (post.goods.wine ?? 0)).toBe(24);
    s.funds = 1000;
    expect(holdFestival(s, 'bandua', 'grand')).toBe(true);
    expect((store.goods.wine ?? 0) + (post.goods.wine ?? 0)).toBe(24 - FESTIVALS.grand.wine);
  });

  it('is refused for a god with no shrine or temple', () => {
    const { s } = withShrine();
    expect(canHoldFestival(s, 'ataegina', 'small')).toEqual({ ok: false, why: 'temple' });
    expect(holdFestival(s, 'ataegina', 'small')).toBe(false);
    expect(s.ledger.now.festivals).toBe(0);
  });

  it('names the temple first when several things are wrong', () => {
    const { s } = withShrine();
    s.funds = 0;
    expect(canHoldFestival(s, 'ataegina', 'grand')).toEqual({ ok: false, why: 'temple' });
  });

  it('lifts the mood to no more than 100', () => {
    const { s, store } = withShrine();
    store.goods.wine = 30;
    s.gods.bandua.mood = 95;
    holdFestival(s, 'bandua', 'grand');
    expect(s.gods.bandua.mood).toBe(100);
  });

  it('keeps the god raised for months, not just for a day', () => {
    const { s } = withShrine();
    s.gods.bandua.mood = 20;
    holdFestival(s, 'bandua', 'medium');
    const after = s.gods.bandua.mood;
    s.tick = Math.ceil(s.tick / TICKS_PER_MONTH) * TICKS_PER_MONTH;
    for (let m = 0; m < 3; m++) {
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    // a month's drift is at most 4: three months cannot undo a medium festival
    expect(s.gods.bandua.mood).toBeGreaterThanOrEqual(after - 12);
  });

  it('is not held at all in a town that has won or lost', () => {
    const { s } = withShrine();
    (s as GameState).status = 'lost';
    expect(holdFestival(s, 'bandua', 'small')).toBe(false);
  });

  it('has three sizes, each dearer than the last, and only the grand one wants wine', () => {
    expect(FESTIVAL_SIZES).toEqual(['small', 'medium', 'grand']);
    expect(FESTIVALS.small.cost).toBeLessThan(FESTIVALS.medium.cost);
    expect(FESTIVALS.medium.cost).toBeLessThan(FESTIVALS.grand.cost);
    expect(FESTIVALS.small.mood).toBeLessThan(FESTIVALS.medium.mood);
    expect(FESTIVALS.medium.mood).toBeLessThan(FESTIVALS.grand.mood);
    expect([FESTIVALS.small.wine, FESTIVALS.medium.wine]).toEqual([0, 0]);
    expect(FESTIVALS.grand.wine).toBeGreaterThan(0);
  });

  it('a town plays on after a festival with the book balanced', () => {
    const { s } = withShrine();
    holdFestival(s, 'bandua', 'small');
    run(s, 400);
    expect(Number.isFinite(s.funds)).toBe(true);
  });
});
