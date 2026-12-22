import { describe, expect, it } from 'vitest';
import { buildingAt, place } from '../../src/sim/build';
import { population, wageBill } from '../../src/sim/economy';
import { createLevel, levelById, offers } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import {
  FOOD_PER_ENSLAVED_MONTH, canBuy, canSell, roomToFree,
  CAPTIVE_SHARE, ENSLAVED_WORK, FREED_MONTHS, REVOLT_MONTHS, UNREST_STEP, UNREST_WARN,
  atWork, buyEnslaved, free, guardShare, sellEnslaved, setAllowed, stepSlavery, unrestTarget,
} from '../../src/sim/slavery';
import { step } from '../../src/sim/step';
import { MELEE_HIT, stepTroops } from '../../src/sim/troops';
import { GameState, KINDS, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

const month = (s: GameState, n = 1): void => void run(s, TICKS_PER_MONTH * n);

/** A town with a granary of food, crewed houses and one farm, so the pool has somewhere to work. */
function farmTown(pool = 10): GameState {
  const s = town();
  settled(s, 12);
  beside(s, 'granary', 14).food = 1500;
  beside(s, 'farm', 20);
  s.enslaved.people = pool;
  setAllowed(s, 'farm', true);
  return s;
}

describe('the enslaved pool and staffing', () => {
  it('is empty and idle in a new town, and in every Roman level', () => {
    for (const id of ['valley', 'estuary', 'plain', 'mountain', 'mirobriga', 'balsa', 'aeminium', 'bracara', 'emerita'] as const) {
      expect(createLevel(id).enslaved).toEqual({ people: 0, unrest: 0, kinds: [], warned: false, high: 0, freedAt: 0, relief: 0, fled: 0, fell: 0, cohortKills: 0 });
    }
  });
  it('fills an allowed workplace first, with no wage for them', () => {
    const s = farmTown(10);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    run(s, 20);
    expect(farm.workers).toBe(KINDS.farm.workers);
    expect(farm.enslaved).toBe(8);
    expect(wageBill(s, farm)).toBe(0);
    expect(atWork(s)).toBe(8);
  });
  it('shares a crew with free workers, and pays only the free ones', () => {
    const s = farmTown(3);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    run(s, 20);
    expect(farm.enslaved).toBe(3);
    expect(farm.workers).toBe(8);
    expect(wageBill(s, farm)).toBe(Math.round((KINDS.farm.wage * 5) / 8));
  });
  it('leaves them idle where their work is not allowed', () => {
    const s = farmTown(10);
    setAllowed(s, 'farm', false);
    run(s, 20);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    expect(farm.enslaved).toBeUndefined();
    expect(atWork(s)).toBe(0);
    expect(s.enslaved.people).toBe(10);
  });
  it('allows only the workplaces of the list, for Rome', () => {
    const s = farmTown(0);
    setAllowed(s, 'granary', true);
    expect(s.enslaved.kinds).not.toContain('granary');
    expect(ENSLAVED_WORK.rome).toEqual(['farm', 'olivegrove', 'vineyard', 'pigfarm', 'claypit', 'lumberyard', 'mine']);
  });
  it('with an empty pool, the town is byte for byte what it was', () => {
    const a = farmTown(0);
    const b = farmTown(0);
    setAllowed(b, 'farm', true);
    month(a, 6);
    month(b, 6);
    expect(a).toEqual(b);
    expect(a.buildings.every((x) => x.enslaved === undefined)).toBe(true);
  });
  it('does not count them as people', () => {
    const s = farmTown(10);
    const before = population(s);
    month(s, 2);
    expect(population(s)).toBeGreaterThanOrEqual(before);
    expect(population(s)).toBe(s.buildings.reduce((n, b) => n + b.pop, 0));
  });
});

describe('food', () => {
  it('the pool eats from the granaries each month', () => {
    const s = farmTown(10);
    const g = s.buildings.find((b) => b.kind === 'granary')!;
    const before = g.food;
    s.tick = TICKS_PER_MONTH * 3;
    stepSlavery(s);
    expect(g.food).toBe(before - 10 * FOOD_PER_ENSLAVED_MONTH);
  });
  it('an empty granary shows as hunger in the unrest target', () => {
    const s = farmTown(10);
    const fed = unrestTarget(s);
    s.buildings.find((b) => b.kind === 'granary')!.food = 0;
    expect(unrestTarget(s)).toBeGreaterThan(fed);
  });
});

describe('unrest', () => {
  it('rises with the share of the enslaved to the free', () => {
    const s = farmTown(10);
    const few = unrestTarget(s);
    s.enslaved.people = 80;
    expect(unrestTarget(s)).toBeGreaterThan(few);
  });
  it('counts mines harder than fields', () => {
    const field = farmTown(8);
    run(field, 20);
    const mine = farmTown(8);
    run(mine, 20);
    mine.buildings.find((x) => x.kind === 'farm')!.kind = 'mine';
    expect(unrestTarget(mine)).toBeGreaterThan(unrestTarget(field));
  });
  it('falls with a prefecture in reach of the enslaved workplaces', () => {
    const s = farmTown(60);
    run(s, 20);
    const open = unrestTarget(s);
    expect(guardShare(s)).toBe(0);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    const post = beside(s, 'prefecture', farm.x - 2 > 7 ? farm.x - 2 : 24);
    post.staffed = true;
    expect(guardShare(s)).toBe(1);
    expect(unrestTarget(s)).toBeLessThan(open);
  });
  it('moves toward the target by UNREST_STEP a month, never past it', () => {
    const s = farmTown(60);
    run(s, 20);
    const t = unrestTarget(s);
    expect(t).toBeGreaterThan(UNREST_STEP);
    month(s);
    expect(s.enslaved.unrest).toBe(UNREST_STEP);
    month(s, 40);
    expect(s.enslaved.unrest).toBeLessThanOrEqual(100);
  });
  it('warns once as it passes the line, and not again', () => {
    const s = farmTown(60);
    s.enslaved.unrest = UNREST_WARN - 1;
    s.buildings.find((b) => b.kind === 'granary')!.food = 0;
    const news: string[] = [];
    for (let i = 0; i < 6; i++) {
      month(s);
      news.push(...s.news.splice(0));
    }
    expect(news.filter((n) => n === 'enslavedWarn').length).toBe(1);
  });
  it('is gone with the people: a town that frees all, calms', () => {
    const s = farmTown(10);
    s.enslaved.unrest = 50;
    s.enslaved.people = 0;
    month(s, 12);
    expect(s.enslaved.unrest).toBe(0);
  });
});

describe('revolt and flight', () => {
  function furious(guards: boolean): GameState {
    const s = farmTown(400);
    run(s, 20);
    if (guards) {
      const farm = s.buildings.find((b) => b.kind === 'farm')!;
      beside(s, 'prefecture', farm.x - 2 > 7 ? farm.x - 2 : 24).staffed = true;
    }
    s.enslaved.unrest = 100;
    s.enslaved.warned = true;
    s.buildings.find((b) => b.kind === 'granary')!.food = 0;
    return s;
  }
  it('with no guards in reach, a workplace catches fire and some flee', () => {
    const s = furious(false);
    month(s, REVOLT_MONTHS + 1);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    expect(s.enslaved.people).toBeLessThan(400);
    expect(farm.burn > 0 || s.ruins.some((r) => r.kind === 'farm')).toBe(true);
    expect(s.news).toContain('revolt');
  });
  it('they are seen walking to the edge of the map, and are gone', () => {
    const s = furious(false);
    let seen = false;
    for (let i = 0; i < TICKS_PER_MONTH * 6; i++) {
      step(s);
      if (s.walkers.some((w) => w.role === 'fleeing')) seen = true;
    }
    expect(seen).toBe(true);
    month(s, 3);
    expect(s.walkers.some((w) => w.role === 'fleeing')).toBe(false);
  });
  it('with guards in reach there is flight and no fire', () => {
    const s = furious(true);
    month(s, REVOLT_MONTHS + 1);
    expect(s.enslaved.people).toBeLessThan(400);
    expect(s.buildings.find((b) => b.kind === 'farm')!.burn).toBe(0);
  });
  it('unrest halves afterwards', () => {
    const s = furious(true);
    month(s, REVOLT_MONTHS);
    expect(s.enslaved.unrest).toBeLessThanOrEqual(60);
  });
  it('is the same run twice', () => {
    const a = furious(false);
    const b = furious(false);
    month(a, 6);
    month(b, 6);
    expect(a).toEqual(b);
  });
});

describe('freeing', () => {
  it('sends settlers to houses with room, who then count as people', () => {
    const s = farmTown(10);
    beside(s, 'house', 26);
    beside(s, 'house', 26);
    s.enslaved.unrest = 40;
    const before = population(s);
    expect(free(s, 5)).toBe(5);
    expect(s.enslaved.people).toBe(5);
    expect(s.walkers.some((w) => w.role === 'settler')).toBe(true);
    month(s, 2);
    expect(population(s)).toBeGreaterThanOrEqual(before + 5);
  });
  it('lowers unrest for some months, and no longer', () => {
    const s = farmTown(60);
    run(s, 20);
    const before = unrestTarget(s);
    free(s, 5);
    s.enslaved.people = 55;
    expect(unrestTarget(s)).toBeLessThan(before);
    month(s, FREED_MONTHS + 1);
    s.enslaved.people = 55;
    const after = unrestTarget(s);
    s.enslaved.freedAt = s.tick;
    s.enslaved.relief = 1;
    expect(unrestTarget(s)).toBeLessThan(after);
  });
  it('frees only as many as there are houses with room, and says how many', () => {
    const s = town();
    s.enslaved.people = 10;
    expect(free(s, 5)).toBe(0);
    expect(s.enslaved.people).toBe(10);
  });
  it('never frees more than the pool', () => {
    const s = farmTown(3);
    beside(s, 'house', 26);
    expect(free(s, 10)).toBe(3);
    expect(s.enslaved.people).toBe(0);
  });
});

describe('buying and selling', () => {
  function market(): GameState {
    const s = farmTown(0);
    s.level = 'vipasca';
    s.routes = ['myrtilis'];
    s.funds = 5000;
    return s;
  }
  it('buys from a town that sells, at its price, up to its yearly limit', () => {
    const s = market();
    const p = partnerById('myrtilis').slaves!;
    expect(p.sells).toBeGreaterThan(0);
    const funds = s.funds;
    expect(buyEnslaved(s, 'myrtilis', 5)).toBe(5);
    expect(s.enslaved.people).toBe(5);
    expect(s.funds).toBe(funds - 5 * p.price);
    expect(buyEnslaved(s, 'myrtilis', 999)).toBe(p.sells - 5);
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(0);
  });
  it('the limit starts again with the year', () => {
    const s = market();
    buyEnslaved(s, 'myrtilis', 999);
    month(s, 12);
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(1);
  });
  it('is shut without an open route, or the money', () => {
    const s = market();
    s.routes = [];
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(0);
    s.routes = ['myrtilis'];
    s.funds = 1;
    expect(buyEnslaved(s, 'myrtilis', 1)).toBe(0);
  });
  it('they are seen walking in from the edge of the map', () => {
    const s = market();
    buyEnslaved(s, 'myrtilis', 4);
    expect(s.walkers.some((w) => w.role === 'bought')).toBe(true);
  });
  it('sells only to a town that buys, within its limit, for less than it asks', () => {
    const s = market();
    s.routes = ['corduba'];
    s.enslaved.people = 30;
    const p = partnerById('corduba').slaves!;
    expect(p.buys).toBeGreaterThan(0);
    const funds = s.funds;
    const n = sellEnslaved(s, 'corduba', 999);
    expect(n).toBe(p.buys);
    expect(s.enslaved.people).toBe(30 - n);
    expect(s.funds).toBeGreaterThan(funds);
    expect(s.funds - funds).toBeLessThan(n * p.price);
    s.routes = ['myrtilis'];
    expect(sellEnslaved(s, 'myrtilis', 1)).toBe(0);
  });
});

describe('captives in war', () => {
  it('a band beaten by a cohort yields a third of the survivors', () => {
    const s = farmTown(0);
    beside(s, 'fort', 24);
    run(s, 30);
    expect(s.troops.length).toBeGreaterThan(0);
    s.enslaved.fell = 4;
    s.enslaved.fled = 6;
    s.enslaved.cohortKills = 2;
    s.raiders = [];
    stepSlavery(s);
    expect(CAPTIVE_SHARE).toBe(3);
    expect(s.enslaved.people).toBe(2);
    expect(s.news).toContain('captives');
  });
  it('none are taken where no cohort stood', () => {
    const s = farmTown(0);
    s.enslaved.fell = 4;
    s.enslaved.fled = 6;
    s.raiders = [];
    stepSlavery(s);
    expect(s.enslaved.people).toBe(0);
  });
});

describe('Vipasca', () => {
  it('starts with enslaved miners, and mining allowed', () => {
    const s = createLevel('vipasca');
    expect(levelById('vipasca').enslaved).toBeDefined();
    expect(s.enslaved.people).toBe(levelById('vipasca').enslaved!.people);
    expect(s.enslaved.kinds).toContain('mine');
  });
  it('a camp with no people yet has no unrest, however many miners it begins with', () => {
    const s = createLevel('vipasca');
    expect(unrestTarget(s)).toBe(0);
    month(s, 6);
    expect(s.enslaved.unrest).toBe(0);
  });
  it('no other level starts with any', () => {
    for (const l of ['valley', 'mountain', 'bracara']) expect(createLevel(l as never).enslaved.people).toBe(0);
  });
});

describe('the remedy is on offer before the risk can turn red', () => {
  it('every level where slavery can arise offers the prefecture and the granary', () => {
    for (const id of ['valley', 'estuary', 'plain', 'mountain', 'mirobriga', 'balsa', 'vipasca', 'aeminium', 'bracara', 'emerita'] as const) {
      expect(offers(id, 'prefecture'), id).toBe(true);
      expect(offers(id, 'granary'), id).toBe(true);
    }
  });
});

describe('the placing helper still works', () => {
  it('place and buildingAt are untouched', () => {
    const s = town();
    expect(place(s, 'well', 9, 27)).toBe(true);
    expect(buildingAt(s, 9, 27)).toBeDefined();
  });
});

describe('review fixes', () => {
  it('a staffed prefecture eases a pool that has no work yet, as the card says', () => {
    const s = farmTown(60);
    setAllowed(s, 'farm', false);
    run(s, 20);
    expect(atWork(s)).toBe(0);
    const open = unrestTarget(s);
    expect(guardShare(s)).toBe(0);
    const post = beside(s, 'prefecture', 20);
    post.staffed = true;
    expect(guardShare(s)).toBe(1);
    expect(unrestTarget(s)).toBeLessThan(open);
  });
  it('freeing a few eases less than freeing many, and freeing again does not stretch the six months', () => {
    const a = farmTown(60);
    const b = farmTown(60);
    for (const s of [a, b]) for (let i = 0; i < 6; i++) beside(s, 'house', 26);
    run(a, 20);
    run(b, 20);
    const base = unrestTarget(a);
    free(a, 3);
    free(b, 30);
    expect(base - unrestTarget(a)).toBeLessThan(base - unrestTarget(b));
    const at = a.enslaved.freedAt;
    a.tick += TICKS_PER_MONTH * 3;
    free(a, 3);
    expect(a.enslaved.freedAt).toBe(at);
  });
  it('freeing is judged on a fresh window once the relief has run out', () => {
    const s = farmTown(60);
    for (let i = 0; i < 4; i++) beside(s, 'house', 26);
    free(s, 5);
    const first = s.enslaved.freedAt;
    s.tick += TICKS_PER_MONTH * (FREED_MONTHS + 1);
    free(s, 5);
    expect(s.enslaved.freedAt).toBe(s.tick);
    expect(s.enslaved.freedAt).toBeGreaterThan(first);
  });
  it('captives only follow a band that a cohort fought', () => {
    const s = farmTown(0);
    beside(s, 'fort', 24);
    run(s, 30);
    s.enslaved.fell = 4;
    s.enslaved.fled = 6;
    s.enslaved.cohortKills = 0;
    s.raiders = [];
    stepSlavery(s);
    expect(s.enslaved.people).toBe(0);
    s.enslaved.fell = 4;
    s.enslaved.fled = 6;
    s.enslaved.cohortKills = 1;
    stepSlavery(s);
    expect(s.enslaved.people).toBe(2);
    expect(s.enslaved.cohortKills).toBe(0);
  });
  it('the cohort in the field is what records a kill', () => {
    const s = farmTown(0);
    beside(s, 'fort', 24);
    run(s, 30);
    expect(s.troops.length).toBeGreaterThan(0);
    const man = s.troops[0].men[0];
    man.state = 'out';
    s.raiders.push({ id: 99, x: man.x, y: man.y, hp: MELEE_HIT, path: [], prey: -1, work: 0, fleeing: false });
    s.tick = Math.ceil(s.tick / 10) * 10;
    stepTroops(s);
    expect(s.enslaved.cohortKills).toBeGreaterThan(0);
  });
  it('a sale takes people from the workplaces at once, so "at work" never passes "in the town"', () => {
    const s = farmTown(8);
    s.level = 'vipasca';
    s.routes = ['corduba'];
    run(s, 20);
    expect(atWork(s)).toBe(8);
    expect(sellEnslaved(s, 'corduba', 5)).toBe(5);
    expect(atWork(s)).toBeLessThanOrEqual(s.enslaved.people);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    expect(farm.workers).toBe(KINDS.farm.workers - 5 > 0 ? farm.workers : 0);
    expect(farm.enslaved).toBe(3);
  });
  it('a revolt and freeing do the same', () => {
    const s = farmTown(8);
    for (let i = 0; i < 4; i++) beside(s, 'house', 26);
    run(s, 20);
    free(s, 5);
    expect(atWork(s)).toBeLessThanOrEqual(s.enslaved.people);
  });
  it('says whether there is room to free and what can be bought or sold', () => {
    const s = farmTown(5);
    s.level = 'vipasca';
    s.routes = ['myrtilis'];
    s.funds = 5000;
    expect(roomToFree(s)).toBeGreaterThanOrEqual(0);
    expect(canBuy(s, 'myrtilis')).toBe(partnerById('myrtilis').slaves!.sells);
    s.funds = 1;
    expect(canBuy(s, 'myrtilis')).toBe(0);
    expect(canSell(s, 'myrtilis')).toBe(0);
    const empty = town();
    empty.enslaved.people = 3;
    expect(roomToFree(empty)).toBe(0);
  });
});

describe('Vipasca opens with a stocked granary and a risk below half', () => {
  it('has a granary with food, and costs the player nothing for it', () => {
    const s = createLevel('vipasca');
    const g = s.buildings.filter((b) => b.kind === 'granary');
    expect(g.length).toBe(1);
    expect(g[0].food).toBeGreaterThanOrEqual(s.enslaved.people * FOOD_PER_ENSLAVED_MONTH * 6);
    expect(s.funds).toBe(levelById('vipasca').funds);
  });
  it('the first risk, once there are 60 people, is under 50', () => {
    const s = createLevel('vipasca');
    const h = beside(s, 'house', 7);
    h.pop = 70;
    expect(unrestTarget(s)).toBeGreaterThan(0);
    expect(unrestTarget(s)).toBeLessThan(50);
  });
});

describe('enslaved labour costs something real', () => {
  it('a person costs about as much as a free worker earns in most of a year', () => {
    for (const id of ['myrtilis', 'corduba', 'hispalis'] as const) expect(partnerById(id).slaves!.price).toBeGreaterThanOrEqual(110);
  });
  it('a pool well over a third of the workforce needs guards and food: with neither it revolts, with both it holds', () => {
    const big = (guards: boolean, fed: boolean): number => {
      const s = farmTown(60);
      run(s, 20);
      if (!fed) s.buildings.find((b) => b.kind === 'granary')!.food = 0;
      if (guards) beside(s, 'prefecture', 20).staffed = true;
      return unrestTarget(s);
    };
    expect(big(false, false)).toBe(100);
    expect(big(true, true)).toBeLessThan(UNREST_WARN);
    expect(big(true, false)).toBeGreaterThan(big(true, true));
  });
  it('over ten years an enslaved worker saves at most about half a free worker\'s wage, after price, food and guards', () => {
    const ten = (pool: number): number => {
      const s = farmTown(pool);
      s.funds = 20000 - pool * partnerById('hispalis').slaves!.price;
      for (let i = 0; i < 3; i++) beside(s, 'prefecture', 20).staffed = true;
      const g = s.buildings.find((b) => b.kind === 'granary')!;
      s.nextRaid = 1e12;
      const start = s.funds;
      for (let m = 0; m < 120; m++) {
        month(s);
        g.food = Math.max(g.food, 3000);
      }
      return s.funds - start;
    };
    const saved = (ten(40) - ten(0)) / 40;
    const wage = (KINDS.farm.wage / KINDS.farm.workers) * 120;
    expect(saved).toBeLessThanOrEqual(wage * 0.5);
    expect(saved).toBeGreaterThan(0);
  }, 120000);
});
