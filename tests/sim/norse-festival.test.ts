import { describe, expect, it } from 'vitest';
import { FESTIVALS, canHoldFestival, festivalDrink, festivalNeed, holdFestival } from '../../src/sim/gods';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, houses, town } from './helpers';

const YEAR = TICKS_PER_MONTH * 12;

/** A town with a shrine to Njord and a warehouse, in the civilization given. */
function withShrine(civ: 'rome' | 'norse') {
  const s = town();
  s.civ = civ;
  houses(s, 12, 7);
  beside(s, 'shrine', 7).temple = { god: 'nabia' };
  const store = beside(s, 'warehouse', 20);
  s.funds = 5000;
  s.tick = YEAR * 2;
  return { s, store };
}

describe("a Norse grand festival asks for mead, as Rome's asks for wine", () => {
  it('names the drink of each civilization, and asks the same amount of it', () => {
    expect(festivalDrink('rome')).toBe('wine');
    expect(festivalDrink('norse')).toBe('mead');
    expect(festivalNeed(withShrine('norse').s, 'grand')).toEqual({ good: 'mead', n: FESTIVALS.grand.wine });
    expect(festivalNeed(withShrine('rome').s, 'grand')).toEqual({ good: 'wine', n: FESTIVALS.grand.wine });
    expect(festivalNeed(withShrine('norse').s, 'small').n).toBe(0);
  });
  it('cannot be held without mead, wine in the stores does not help, and nothing is paid', () => {
    const { s, store } = withShrine('norse');
    store.goods.wine = 100;
    const funds = s.funds;
    expect(canHoldFestival(s, 'nabia', 'grand')).toEqual({ ok: false, why: 'drink' });
    expect(holdFestival(s, 'nabia', 'grand')).toBe(false);
    expect(s.funds).toBe(funds);
    expect(canHoldFestival(s, 'nabia', 'small')).toEqual({ ok: true });
  });
  it('can be held with mead, which is taken from the stores, and not the wine', () => {
    const { s, store } = withShrine('norse');
    store.goods.mead = 30;
    store.goods.wine = 5;
    expect(canHoldFestival(s, 'nabia', 'grand')).toEqual({ ok: true });
    expect(holdFestival(s, 'nabia', 'grand')).toBe(true);
    expect(store.goods.mead).toBe(30 - FESTIVALS.grand.wine);
    expect(store.goods.wine).toBe(5);
  });
  it('is unchanged for Rome: wine is asked for, mead does not do', () => {
    const { s, store } = withShrine('rome');
    store.goods.mead = 100;
    expect(canHoldFestival(s, 'nabia', 'grand')).toEqual({ ok: false, why: 'drink' });
    store.goods.wine = 20;
    expect(holdFestival(s, 'nabia', 'grand')).toBe(true);
    expect(store.goods.wine).toBe(0);
  });
});
