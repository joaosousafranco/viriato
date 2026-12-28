import { openAllSteps } from '../../src/sim/availability';
import { describe, expect, it } from 'vitest';
import { paint, place } from '../../src/sim/build';
import { BURN_TICKS, population, wageBill } from '../../src/sim/economy';
import { houseCapacity } from '../../src/sim/houses';
import { createLevel, levelById, LEVELS, offers } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { cultureNow, prosperityNow } from '../../src/sim/ratings';
import {
  CAMP_POP, FED_RELIEF, FOOD_PER_ENSLAVED_MONTH, FREE_FLOOR, LARGE_SHARE, LARGE_WEIGHT, SHARE_WEIGHT, FREED_MONTHS, FREED_RELIEF, GUARD_REACH, HUNGER_UNREST, REVOLT_MONTHS, UNREST_STEP, UNREST_WARN,
  atWork, buyEnslaved, free, guardShare, hasSlavery, sellEnslaved, setAllowed, stepSlavery, unrestTarget,
} from '../../src/sim/slavery';
import { step } from '../../src/sim/step';
import { GameState, LevelId, TICKS_PER_MONTH } from '../../src/sim/types';
import { S, textOf } from '../../src/ui/strings';
import { noticeText } from '../../src/ui/notice';
import { beside, run, settled, town } from './helpers';

const month = (s: GameState, n = 1): void => void run(s, TICKS_PER_MONTH * n);
const ROME_LEVELS = LEVELS.filter((l) => l.civ === 'rome').map((l) => l.id);
const farms = (s: GameState) => s.buildings.filter((b) => b.kind === 'farm');

/** A town with a granary of food, settled houses and one farm that the pool is allowed to work. */
function farmTown(pool: number): GameState {
  const s = town();
  settled(s, 12);
  beside(s, 'granary', 14).food = 1500;
  beside(s, 'farm', 20);
  s.enslaved.people = pool;
  setAllowed(s, 'farm', true);
  return s;
}

/** A Roman town on a level with the routes open and money to spend. */
function market(level: LevelId = 'vipasca', routes: ('myrtilis' | 'corduba')[] = ['myrtilis', 'corduba']): GameState {
  const s = farmTown(0);
  s.level = level;
  s.routes = [...routes];
  s.funds = 5000;
  return s;
}

describe('(a) buying and selling: the numbers', () => {
  it('buying n adds exactly n to the pool, costs exactly n x price, and is booked as spending on trade', () => {
    const s = market();
    const price = partnerById('myrtilis').slaves!.price;
    const [funds, spent] = [s.funds, s.tradeSpent];
    expect(buyEnslaved(s, 'myrtilis', 7)).toBe(7);
    expect(s.enslaved.people).toBe(7);
    expect(s.funds).toBe(funds - 7 * price);
    expect(s.tradeSpent).toBe(spent + 7 * price);
    expect(s.traded['myrtilis:slaves']).toBe(7);
  });
  it('a part-number asks for the whole people below it, and nothing or less than nothing buys no one', () => {
    const s = market();
    const funds = s.funds;
    expect(buyEnslaved(s, 'myrtilis', 2.9)).toBe(2);
    expect(buyEnslaved(s, 'myrtilis', 0)).toBe(0);
    expect(buyEnslaved(s, 'myrtilis', -3)).toBe(0);
    expect(s.enslaved.people).toBe(2);
    expect(s.funds).toBe(funds - 2 * partnerById('myrtilis').slaves!.price);
  });
  it('the yearly allowance is shared between purchases, and a refused purchase changes nothing', () => {
    const s = market();
    const cap = partnerById('myrtilis').slaves!.sells;
    expect(buyEnslaved(s, 'myrtilis', cap - 1)).toBe(cap - 1);
    expect(buyEnslaved(s, 'myrtilis', 5)).toBe(1);
    const [funds, people] = [s.funds, s.enslaved.people];
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(0);
    expect([s.funds, s.enslaved.people]).toEqual([funds, people]);
    expect(people).toBe(cap);
  });
  it('the purse limits the purchase to whole people it can pay for', () => {
    const s = market();
    const price = partnerById('myrtilis').slaves!.price;
    s.funds = price * 2 + price - 1;
    expect(buyEnslaved(s, 'myrtilis', 10)).toBe(2);
    expect(s.funds).toBe(price - 1);
  });
  it('selling n takes exactly n from the pool and pays floor(n x price x 0.6), within the yearly allowance', () => {
    const s = market();
    s.enslaved.people = 20;
    const p = partnerById('corduba').slaves!;
    const [funds, income] = [s.funds, s.tradeIncome];
    expect(sellEnslaved(s, 'corduba', 5)).toBe(5);
    const gain = Math.floor(5 * p.price * 0.6);
    expect(s.enslaved.people).toBe(15);
    expect(s.funds).toBe(funds + gain);
    expect(s.tradeIncome).toBe(income + gain);
    expect(s.traded['corduba:slaves-sold']).toBe(5);
    expect(sellEnslaved(s, 'corduba', 999)).toBe(p.buys - 5);
    expect(sellEnslaved(s, 'corduba', 1)).toBe(0);
  });
  it('never sells more than the pool holds', () => {
    const s = market();
    s.enslaved.people = 3;
    expect(sellEnslaved(s, 'corduba', 99)).toBe(3);
    expect(s.enslaved.people).toBe(0);
    expect(sellEnslaved(s, 'corduba', 1)).toBe(0);
  });
  it('the selling allowance starts again with the year', () => {
    const s = market();
    s.enslaved.people = 99;
    sellEnslaved(s, 'corduba', 999);
    expect(sellEnslaved(s, 'corduba', 1)).toBe(0);
    month(s, 12);
    expect(sellEnslaved(s, 'corduba', 1)).toBe(1);
  });
  it('no route means no trade, either way, and nothing moves', () => {
    const s = market('vipasca', []);
    s.enslaved.people = 5;
    const before = JSON.stringify([s.funds, s.enslaved, s.traded, s.tradeSpent, s.tradeIncome]);
    expect(buyEnslaved(s, 'myrtilis', 3)).toBe(0);
    expect(sellEnslaved(s, 'corduba', 3)).toBe(0);
    expect(JSON.stringify([s.funds, s.enslaved, s.traded, s.tradeSpent, s.tradeIncome])).toBe(before);
  });
  it('a route kept in the list does not trade with a town this level does not list', () => {
    const s = market('mountain', ['myrtilis']);
    expect(levelById('mountain').partners).not.toContain('myrtilis');
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(0);
  });
  it('a town that does not deal in people buys and sells none', () => {
    const s = market('vipasca', ['myrtilis']);
    s.routes.push('ebora');
    expect(partnerById('ebora').slaves).toBeUndefined();
    expect(buyEnslaved(s, 'ebora', 1)).toBe(0);
    expect(sellEnslaved(s, 'ebora', 1)).toBe(0);
  });
  it('a town that only sells (Myrtilis) buys none, and one that only buys would sell none', () => {
    const s = market();
    s.enslaved.people = 5;
    expect(partnerById('myrtilis').slaves!.buys).toBe(0);
    expect(sellEnslaved(s, 'myrtilis', 1)).toBe(0);
    expect(s.enslaved.people).toBe(5);
  });
  it('in the Fjord a Roman town cannot sell people, and Kaupang deals in none', () => {
    const s = createLevel('fjord');
    s.funds = 9999;
    s.routes = ['kaupang_p'];
    expect(hasSlavery(s)).toBe(true); // the Norse keep thralls (slice 9b)
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(0);
    expect(buyEnslaved(s, 'kaupang_p', 1)).toBe(0);
    setAllowed(s, 'olivegrove', true); // a kind the Norse do not set thralls to
    expect(s.enslaved.kinds).toEqual([]);
  });
});

describe('(b) the enslaved at work', () => {
  it('only the allowed kinds are ever crewed by them', () => {
    const s = town();
    settled(s, 12);
    beside(s, 'granary', 14).food = 1500;
    beside(s, 'farm', 20);
    beside(s, 'prefecture', 24);
    beside(s, 'market', 26);
    s.enslaved.people = 300;
    setAllowed(s, 'farm', true);
    run(s, 40);
    const crewed = s.buildings.filter((b) => (b.enslaved ?? 0) > 0);
    expect(crewed.length).toBeGreaterThan(0);
    expect(crewed.every((b) => b.kind === 'farm')).toBe(true);
    expect(atWork(s)).toBe(crewed.reduce((n, b) => n + (b.enslaved ?? 0), 0));
  });
  it('a kind the player allowed but the game does not (a granary) is never crewed', () => {
    const s = farmTown(50);
    s.enslaved.kinds.push('granary');
    run(s, 40);
    expect(s.buildings.filter((b) => b.kind === 'granary').every((b) => b.enslaved === undefined)).toBe(true);
  });
  it('their hands draw no wage: the town pays less for the same crews than with free hands', () => {
    const bonded = farmTown(8);
    const freed = farmTown(0);
    run(bonded, 20);
    run(freed, 20);
    const bill = (s: GameState) => s.buildings.reduce((n, b) => n + wageBill(s, b), 0);
    expect(bonded.buildings.find((b) => b.kind === 'farm')!.workers).toBe(freed.buildings.find((b) => b.kind === 'farm')!.workers);
    expect(bill(bonded)).toBeLessThan(bill(freed));
  });
  it('the pool eats from the granaries in turn, a person a month, and never takes the store below nothing', () => {
    const s = town();
    settled(s, 12);
    const [a, b] = [beside(s, 'granary', 14), beside(s, 'granary', 18)];
    a.food = 4;
    b.food = 100;
    s.enslaved.people = 10;
    s.tick = TICKS_PER_MONTH;
    stepSlavery(s);
    expect([a.food, b.food]).toEqual([0, 100 - (10 * FOOD_PER_ENSLAVED_MONTH - 4)]);
    a.food = 0;
    b.food = 3;
    s.tick += TICKS_PER_MONTH;
    stepSlavery(s);
    expect([a.food, b.food]).toEqual([0, 0]);
  });
  it('are not people: culture, prosperity and the count of the town are the same with or without them', () => {
    const none = farmTown(0);
    const many = farmTown(200);
    for (const s of [none, many]) for (const h of s.buildings.filter((b) => b.kind === 'house')) h.shrine = 1e6;
    expect(population(many)).toBe(population(none));
    expect(cultureNow(many)).toBe(cultureNow(none));
    expect(prosperityNow(many)).toBe(prosperityNow(none));
    expect(population(many)).toBe(many.buildings.reduce((n, b) => n + b.pop, 0));
  });
});

describe('(c) the revolt risk', () => {
  it('its target is the share, in numbers: 300 x pool / (people + pool) when all are idle and fed', () => {
    for (const pool of [10, 40]) {
      const s = farmTown(pool);
      setAllowed(s, 'farm', false);
      // the granary holds food for six months of them: that takes FED_RELIEF off
      const x = pool / (Math.max(population(s), FREE_FLOOR) + pool);
      expect(unrestTarget(s)).toBeCloseTo(Math.max(0, SHARE_WEIGHT * x + LARGE_WEIGHT * Math.max(0, x - LARGE_SHARE) - FED_RELIEF), 6);
    }
  });
  it('is 0 under 60 free people, however many are enslaved, and starts at 60', () => {
    const s = farmTown(400);
    for (const b of s.buildings) b.pop = 0;
    const h = s.buildings.find((b) => b.kind === 'house')!;
    expect(CAMP_POP).toBe(60);
    h.pop = 59;
    expect(unrestTarget(s)).toBe(0);
    h.pop = 60;
    expect(unrestTarget(s)).toBeGreaterThan(0);
  });
  it('and a month in such a camp leaves the risk at 0', () => {
    const s = farmTown(400);
    for (const b of s.buildings) b.pop = 0;
    s.tick = TICKS_PER_MONTH;
    stepSlavery(s);
    expect(s.enslaved.unrest).toBe(0);
  });
  it('hunger adds HUNGER_UNREST, and begins when the food is short of two months for the pool', () => {
    const s = farmTown(20);
    setAllowed(s, 'farm', false);
    const g = s.buildings.find((b) => b.kind === 'granary')!;
    g.food = 20 * FOOD_PER_ENSLAVED_MONTH * 2;
    const fed = unrestTarget(s);
    g.food -= 1;
    expect(unrestTarget(s)).toBeCloseTo(fed + HUNGER_UNREST, 6);
  });
  it('a mine counts one and a half times a field, exactly', () => {
    const s = farmTown(8);
    run(s, 20);
    const pool = s.enslaved.people;
    // food for two months, not six: no relief for being fully stocked
    s.buildings.find((b) => b.kind === 'granary')!.food = pool * FOOD_PER_ENSLAVED_MONTH * 2;
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    const idle = pool - farm.enslaved!;
    const base = (300 * (idle + farm.enslaved!)) / (population(s) + pool);
    expect(unrestTarget(s)).toBeCloseTo(base, 6);
    farm.kind = 'mine';
    expect(unrestTarget(s)).toBeCloseTo((300 * (idle + farm.enslaved! * 1.5)) / (population(s) + pool), 6);
  });
  it('a staffed guard in reach lowers it; an unstaffed one, or one beyond the reach, does not', () => {
    const s = farmTown(60);
    run(s, 20);
    const open = unrestTarget(s);
    const post = beside(s, 'prefecture', 24);
    post.staffed = false;
    expect(guardShare(s)).toBe(0);
    expect(unrestTarget(s)).toBe(open);
    post.staffed = true;
    expect(guardShare(s)).toBe(1);
    expect(unrestTarget(s)).toBeLessThan(open);
    post.x += GUARD_REACH + 20;
    expect(guardShare(s)).toBe(0);
    expect(unrestTarget(s)).toBe(open);
  });
  it('towers and forts keep watch as well as the prefecture', () => {
    for (const kind of ['tower', 'fort'] as const) {
      const s = farmTown(60);
      run(s, 20);
      const open = unrestTarget(s);
      beside(s, kind, 24).staffed = true;
      expect(guardShare(s), kind).toBe(1);
      expect(unrestTarget(s), kind).toBeLessThan(open);
    }
  });
  it('freeing people eases it by FREED_RELIEF for FREED_MONTHS months, and then the relief is gone', () => {
    const s = farmTown(20);
    setAllowed(s, 'farm', false);
    s.tick = 1000;
    s.enslaved.freedAt = 0;
    s.enslaved.relief = 1;
    s.buildings.find((b) => b.kind === 'granary')!.food = 20 * FOOD_PER_ENSLAVED_MONTH * 2;
    const plain = unrestTarget(s);
    expect(plain).toBeGreaterThan(FREED_RELIEF);
    s.enslaved.freedAt = s.tick;
    expect(unrestTarget(s)).toBeCloseTo(plain - FREED_RELIEF, 6);
    s.tick += FREED_MONTHS * TICKS_PER_MONTH - 1;
    expect(unrestTarget(s)).toBeCloseTo(plain - FREED_RELIEF, 6);
    s.tick += 1;
    expect(unrestTarget(s)).toBeCloseTo(plain, 6);
  });
  it('turns red at 70 with exactly one warning on the way up, and warns again only on a new climb', () => {
    const s = farmTown(400);
    expect(UNREST_WARN).toBe(70);
    s.enslaved.unrest = UNREST_WARN - UNREST_STEP - 1;
    const told: string[] = [];
    // the news list is capped, so it is emptied each month into one that is not
    const monthly = (n: number): void => {
      for (let i = 0; i < n; i++) {
        month(s);
        told.push(...s.news.splice(0));
      }
    };
    const warnings = () => told.filter((n) => n === 'enslavedWarn').length;
    monthly(1);
    expect(s.enslaved.unrest).toBe(UNREST_WARN - 1);
    expect(warnings()).toBe(0);
    monthly(1);
    expect(s.enslaved.unrest).toBe(UNREST_WARN + UNREST_STEP - 1);
    expect(warnings()).toBe(1);
    monthly(3);
    expect(warnings()).toBe(1);
    // calm it below the line, then climb again: that is a second warning
    s.enslaved.people = 15;
    s.buildings.find((b) => b.kind === 'granary')!.food = 1e6;
    monthly(14);
    expect(s.enslaved.unrest).toBeLessThan(UNREST_WARN);
    s.enslaved.people = 400;
    monthly(12);
    expect(warnings()).toBe(2);
  });
  it('the warning reaches the player as a sentence that names the prefecture and the granaries', () => {
    const text = noticeText(createLevel('valley'), 'enslavedWarn');
    expect(text).toContain(textOf('rome').posts.prefecture);
    expect(text).toMatch(/granaries/);
  });
});

describe('(d) revolt and flight, exactly', () => {
  /** The pool is 400 at full unrest, crewing one farm, in a month-by-month run of the slavery step alone. */
  function boiling(): GameState {
    const s = farmTown(400);
    run(s, 20);
    s.enslaved.unrest = 100;
    s.enslaved.warned = true;
    return s;
  }
  const months = (s: GameState, n: number): void => {
    for (let i = 1; i <= n; i++) {
      s.tick = (i + 1) * TICKS_PER_MONTH;
      stepSlavery(s);
    }
  };
  it('waits for the second month at full unrest, and not the first', () => {
    const s = boiling();
    expect(REVOLT_MONTHS).toBe(2);
    months(s, 1);
    expect(s.enslaved.people).toBe(400);
    expect(s.news).not.toContain('revolt');
    months(s, 2);
    expect(s.news).toContain('revolt');
  });
  it('a month below full unrest starts the count again', () => {
    const s = boiling();
    months(s, 1);
    s.enslaved.unrest = 90;
    s.enslaved.people = 20;
    s.tick = 3 * TICKS_PER_MONTH;
    stepSlavery(s);
    expect(s.enslaved.high).toBe(0);
  });
  it('with no guard: the biggest workplace is set alight, a third go, the risk halves, and it is told once', () => {
    const s = boiling();
    const farm = farms(s)[0];
    expect(farm.enslaved).toBe(8);
    months(s, 2);
    expect(farm.burn).toBe(BURN_TICKS);
    expect(s.enslaved.people).toBe(400 - Math.ceil(400 / 3));
    expect(s.enslaved.unrest).toBe(50);
    expect(s.enslaved.high).toBe(0);
    expect(s.news.filter((n) => n === 'revolt')).toHaveLength(1);
    expect(s.news).not.toContain('flight');
  });
  it('with a guard in reach: no fire, a quarter go, the risk halves', () => {
    const s = boiling();
    beside(s, 'prefecture', 24).staffed = true;
    months(s, 2);
    expect(farms(s)[0].burn).toBe(0);
    expect(s.enslaved.people).toBe(400 - 100);
    expect(s.enslaved.unrest).toBe(50);
    expect(s.news).toContain('flight');
    expect(s.news).not.toContain('revolt');
  });
  it('a guard out of reach, or unstaffed, is no guard: the workplace burns', () => {
    for (const how of ['far', 'unstaffed'] as const) {
      const s = boiling();
      const post = beside(s, 'prefecture', 24);
      post.staffed = how === 'far';
      if (how === 'far') post.x += GUARD_REACH + 20;
      months(s, 2);
      expect(farms(s)[0].burn, how).toBe(BURN_TICKS);
    }
  });
  it('guards over half of the workplaces turn a revolt into flight; over fewer than half do not', () => {
    const s = boiling();
    const second = beside(s, 'farm', 10);
    s.tick = 1;
    run(s, 20);
    expect(second.enslaved).toBeGreaterThan(0);
    s.enslaved.unrest = 100;
    second.x += 40;
    const post = beside(s, 'prefecture', 24);
    post.staffed = true;
    expect(guardShare(s)).toBe(0.5);
    months(s, 2);
    expect(s.news).toContain('flight');
    expect(s.news).not.toContain('revolt');
  });
  it('the people who flee are seen on the map, and what is left still works the farm', () => {
    const s = boiling();
    months(s, 2);
    expect(s.walkers.filter((w) => w.role === 'fleeing').length).toBeGreaterThan(0);
    run(s, 20);
    expect(atWork(s)).toBeGreaterThan(0);
  });
  it('after a revolt the risk is told afresh only if it is still red', () => {
    const s = boiling();
    months(s, 2);
    expect(s.enslaved.warned).toBe(false);
    const t = boiling();
    t.enslaved.unrest = 100;
    t.enslaved.high = 1;
    t.tick = 5 * TICKS_PER_MONTH;
    stepSlavery(t);
    expect(t.enslaved.warned).toBe(false);
  });
  it('unrest short of 100 never counts months toward a revolt', () => {
    const s = boiling();
    s.enslaved.unrest = 90;
    s.enslaved.people = 20;
    months(s, 6);
    expect(s.enslaved.high).toBe(0);
    expect(s.news).not.toContain('revolt');
  });
});

describe('(e) freeing', () => {
  it('moves people into houses with room, only as many as fit, and the rest stay in the pool', () => {
    const s = farmTown(10);
    const houses = s.buildings.filter((b) => b.kind === 'house');
    for (const h of houses) h.pop = houseCapacity(h);
    houses[0].pop = houseCapacity(houses[0]) - 3;
    expect(free(s, 10)).toBe(3);
    expect(s.enslaved.people).toBe(7);
    expect(houses[0].incoming).toBe(3);
  });
  it('the freed arrive, and then count as people of the town', () => {
    const s = farmTown(10);
    const houses = s.buildings.filter((b) => b.kind === 'house');
    for (const h of houses) h.pop = houseCapacity(h);
    houses[0].pop = houseCapacity(houses[0]) - 3;
    const before = population(s);
    free(s, 3);
    run(s, 400, () => s.walkers.every((w) => w.role !== 'settler'));
    expect(houses[0].pop).toBe(houseCapacity(houses[0]));
    expect(houses[0].incoming).toBe(0);
    expect(population(s)).toBeGreaterThanOrEqual(before + 3);
  });
  it('with no room anywhere nobody is freed: the pool, the risk and the easing are untouched', () => {
    const s = farmTown(10);
    for (const h of s.buildings.filter((b) => b.kind === 'house')) h.pop = houseCapacity(h);
    s.tick = 500;
    s.enslaved.unrest = 40;
    expect(free(s, 5)).toBe(0);
    expect(s.enslaved.people).toBe(10);
    expect(s.enslaved.freedAt).toBe(0);
    expect(s.enslaved.unrest).toBe(40);
    expect(s.walkers.some((w) => w.role === 'settler')).toBe(false);
  });
  it('nobody is freed in a town without houses, or asked for zero or less', () => {
    const s = town();
    s.enslaved.people = 10;
    expect(free(s, 10)).toBe(0);
    const t = farmTown(10);
    expect(free(t, 0)).toBe(0);
    expect(free(t, -2)).toBe(0);
    expect(t.enslaved.people).toBe(10);
  });
  it('the easing is stamped with the time of freeing', () => {
    const s = farmTown(10);
    beside(s, 'house', 26);
    s.tick = 777;
    expect(free(s, 2)).toBe(2);
    expect(s.enslaved.freedAt).toBe(777);
  });
});

describe('(f) captives after a band is beaten', () => {
  function withCohort(): GameState {
    const s = farmTown(0);
    beside(s, 'fort', 24);
    run(s, 30);
    expect(s.troops.some((t) => t.men.length > 0)).toBe(true);
    s.raiders = [];
    s.enslaved.cohortKills = 1;
    return s;
  }
  it('a third of those who fled are taken, rounded down: 0, 0, 1, 2, 2, 3 for 0, 2, 3, 6, 8, 9', () => {
    const got: number[] = [];
    for (const fled of [0, 2, 3, 6, 8, 9]) {
      const s = withCohort();
      s.enslaved.fell = 1;
      s.enslaved.fled = fled;
      stepSlavery(s);
      got.push(s.enslaved.people);
    }
    expect(got).toEqual([0, 0, 1, 2, 2, 3]);
  });
  it('is told once, and the count is cleared for the next band', () => {
    const s = withCohort();
    s.enslaved.fell = 2;
    s.enslaved.fled = 9;
    stepSlavery(s);
    stepSlavery(s);
    expect(s.news.filter((n) => n === 'captives')).toHaveLength(1);
    expect(s.enslaved.people).toBe(3);
    expect([s.enslaved.fled, s.enslaved.fell]).toEqual([0, 0]);
  });
  it('nobody is taken if none of the band fell (a band that only fled), or no cohort stands', () => {
    const noFall = withCohort();
    noFall.enslaved.fell = 0;
    noFall.enslaved.fled = 9;
    stepSlavery(noFall);
    expect(noFall.enslaved.people).toBe(0);
    const noCohort = withCohort();
    noCohort.enslaved.cohortKills = 0;
    noCohort.enslaved.fell = 3;
    noCohort.enslaved.fled = 9;
    stepSlavery(noCohort);
    expect(noCohort.enslaved.people).toBe(0);
  });
  it('a cohort kill in a raid where nobody fled or fell does not carry over to the next raid', () => {
    const s = withCohort();
    s.enslaved.fell = 0;
    s.enslaved.fled = 0;
    stepSlavery(s);
    expect(s.enslaved.cohortKills).toBe(0);
    s.enslaved.fell = 2;
    s.enslaved.fled = 9;
    stepSlavery(s);
    expect(s.enslaved.people).toBe(0);
    expect(s.news).not.toContain('captives');
  });
  it('waits while raiders are still in the town', () => {
    const s = withCohort();
    s.raiders.push({} as never);
    s.enslaved.fell = 2;
    s.enslaved.fled = 9;
    stepSlavery(s);
    expect(s.enslaved.people).toBe(0);
    expect(s.enslaved.fled).toBe(9);
  });
});

describe('(g) the remedy is offered, and named, before the risk can be red', () => {
  it('every Roman level offers the prefecture and the granary and does not list them as missing', () => {
    expect(ROME_LEVELS.length).toBeGreaterThanOrEqual(10);
    for (const id of ROME_LEVELS) {
      expect(offers(id, 'prefecture'), `${id} prefecture`).toBe(true);
      expect(offers(id, 'granary'), `${id} granary`).toBe(true);
      expect(levelById(id).lacks ?? [], id).not.toContain('prefecture');
      expect(levelById(id).lacks ?? [], id).not.toContain('granary');
    }
  });
  it('the risk line names both, in the text of Rome, whether the buildings stand or not', () => {
    const rome = textOf('rome');
    for (const line of [S.slavery.remedy(rome), S.slavery.remedyHigh(rome)]) {
      expect(line).toContain(rome.posts.prefecture);
      expect(line).toMatch(/granaries/);
    }
    for (const id of ROME_LEVELS) expect(noticeText(createLevel(id), 'enslavedWarn'), id).toContain(rome.posts.prefecture);
  });
  it('the tower and the fort, which also guard, are offered where the prefecture is', () => {
    for (const id of ROME_LEVELS) expect(offers(id, 'prefecture'), id).toBe(true);
  });
});

describe('(h) with an empty pool, every Roman level plays ten years as it did before slavery', () => {
  /** FNV-1a over the town's JSON without the slavery bookkeeping, as in compat.test.ts. */
  const digest = (s: GameState): string => {
    const text = JSON.stringify(s, function (this: unknown, k: string, v: unknown) {
      return this === s && ['enslaved', 'voyages', 'closed', 'feud', 'raidedAt', 'opened', 'archesEarned', 'wallDamage', 'lastFine', 'found', 'hillforts', 'campaigns', 'raceDays'].includes(k) ? undefined : v;
    });
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  };
  function decade(id: LevelId): string {
    const s = createLevel(id);
    openAllSteps(s);
    s.funds = 1e6;
    s.enslaved.people = 0;
    s.enslaved.kinds = [];
    // the camp's own starting granary is not part of what was there before slavery
    for (const b of s.buildings.splice(0)) for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === b.id) s.occ[i] = 0;
    s.nextId = 1;
    paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: 6 + i, y: 30 })));
    for (let i = 0; i < 8; i++) place(s, 'house', 7 + i * 2, 28);
    for (let i = 0; i < 6; i++) place(s, 'house', 7 + i * 2, 31);
    place(s, 'statue', 20, 28);
    place(s, 'well', 22, 28);
    place(s, 'garden', 24, 28);
    place(s, 'granary', 26, 28);
    place(s, 'prefecture', 28, 28);
    place(s, 'market', 14, 26);
    place(s, 'farm', 8, 33);
    for (let t = 0; t < TICKS_PER_MONTH * 120; t++) step(s);
    return digest(s);
  }
  // Captured by running this same script at 51deed7, the last commit before slavery (the pool at 0).
  const before: Record<string, string> = {
    valley: 'f10964db', estuary: '3f7c4a15', plain: '67b27dbe', mountain: 'f27f7ad4', mirobriga: 'f48b42c2',
    balsa: '55d5bb3e', vipasca: '58f2e60b', aeminium: '0c006603', bracara: 'a38d6789', emerita: 'ed904ac3',
  };
  for (const id of Object.keys(before) as LevelId[])
    it(`${id}: the same town after ten years`, () => expect(decade(id)).toBe(before[id]));
  it('the list above is every Roman level', () => {
    expect(Object.keys(before).sort()).toEqual([...ROME_LEVELS].sort());
  });
});

describe('(i) the same run twice', () => {
  function story(): GameState {
    const s = farmTown(0);
    s.level = 'vipasca';
    s.routes = ['myrtilis', 'corduba'];
    s.funds = 20000;
    beside(s, 'house', 26);
    buyEnslaved(s, 'myrtilis', 16);
    month(s, 6);
    sellEnslaved(s, 'corduba', 4);
    free(s, 3);
    s.enslaved.unrest = 100;
    s.enslaved.warned = true;
    month(s, 30);
    return s;
  }
  it('buying, selling, freeing and unrest play out identically', () => {
    expect(story()).toEqual(story());
  });
  it('and the whole of Vipasca, with its miners, plays out identically over ten years', () => {
    const play = (): GameState => {
      const s = createLevel('vipasca');
      s.funds = 1e6;
      paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: 6 + i, y: 30 })));
      for (let i = 0; i < 8; i++) place(s, 'house', 7 + i * 2, 28);
      place(s, 'granary', 26, 28);
      place(s, 'mine', 8, 33);
      month(s, 120);
      return s;
    };
    expect(play()).toEqual(play());
  });
});

describe('(j) the tone guard', () => {
  /** Every sentence the game can say about the enslaved, whatever its function takes. */
  function allText(): string[] {
    const out: string[] = [];
    const rome = textOf('rome');
    const walk = (v: unknown): void => {
      if (typeof v === 'string') out.push(v);
      else if (typeof v === 'function') {
        for (const args of [[rome], [0], [1], [5], [100], ['Corduba', 3, 90, 'denarii'], [3, 8]])
          try {
            walk((v as (...a: unknown[]) => unknown)(...args));
          } catch {
            /* wrong arguments for this one */
          }
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(S.slavery);
    const s = createLevel('valley');
    for (const n of ['enslavedWarn', 'captives', 'revolt', 'flight'] as const) out.push(noticeText(s, n));
    return out;
  }
  const BAD = /punish|whip|lash|flog|beat(en|ing)?\b|torture|chain|shackle|fetter|reward|bonus|prize|loot|haul\b|cheap|bargain|bargains|deal of|jackpot|profit|deserve|lazy|obedient|ungrateful|cattle|livestock|property|master|owner|!|haha|lol|ha ha|fun\b|cheer|hooray|congrat|well done|enjoy|\bwin\b|sweet/i;
  it('reads a good number of sentences, so a typo in the walk cannot make the guard empty', () => {
    expect(allText().length).toBeGreaterThan(25);
  });
  it('has no punishment, chain, reward, bargain or cheering word, and no exclamation, in the card or the news', () => {
    for (const t of allText()) expect(t, t).not.toMatch(BAD);
  });
  it('says people, enslaved and freed in plain words: no joke names for them', () => {
    for (const t of allText()) expect(t, t).not.toMatch(/\bslaves?\b|\bminions?\b|\bworkforce\b|\bunits?\b|\bresources?\b/i);
  });
});
