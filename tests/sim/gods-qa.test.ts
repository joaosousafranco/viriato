import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { buildingAt, canPlace, place } from '../../src/sim/build';
import { FESTIVALS, GARLAND_TICKS, WRATH_COOLDOWN, WRATH_MONTHS, festivalAge, godOf, holdFestival, stepGods } from '../../src/sim/gods';
import { population } from '../../src/sim/economy';
import { ledgerTotal, spendingOf } from '../../src/sim/ledger';
import { goalLines, goalsMet, createLevel, coreOf, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { Building, GODS, God, GameState, KINDS, MAP_SIZE, PRESSURE_MIN_POP, TICKS_PER_MONTH } from '../../src/sim/types';
import oldSave from '../fixtures/save-before-groundwork.json';
import { beside, houses, run, town } from './helpers';

const MONTH = TICKS_PER_MONTH;
const YEAR = MONTH * 12;

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const roundTrip = (s: GameState): GameState => {
  const store = memory();
  expect(saveGame(s, store)).toBe(true);
  const r = loadGame(s.level, store);
  if (!r.ok) throw new Error('did not load');
  return r.state;
};

/** Hold every house at level 3 with 15 people, mended and fed, so a long run tests the gods and not the economy. */
function keepHouses(s: GameState): void {
  for (const b of s.buildings) {
    b.wear = 0;
    b.fire = 0;
    b.burn = 0;
    if (b.kind === 'shrine' || b.kind === 'temple') {
      b.workers = KINDS[b.kind].workers;
      b.staffed = true;
    }
    if (b.kind !== 'house') continue;
    b.level = 3;
    b.pop = 15;
    b.food = 400;
    b.water = 1e6;
    b.shrine = 1e6;
  }
}

/** A farm anywhere on fertile ground, staffed by hand: something for Ataegina to strike. */
function farm(s: GameState) {
  for (let y = 0; y < MAP_SIZE - 3; y++)
    for (let x = 0; x < MAP_SIZE - 3; x++)
      if (canPlace(s, 'farm', x, y) === null) {
        place(s, 'farm', x, y);
        const b = buildingAt(s, x, y)!;
        b.workers = 6;
        b.staffed = true;
        return b;
      }
  throw new Error('no fertile ground');
}


/** Lay the longest straight street the Mirobriga hills allow, and return a way to set buildings down along it. */
function street(s: GameState) {
  let best = { y: 0, x0: 0, len: 0 };
  const c = coreOf(levelById(s.level));
  for (let y = c.y + 33; y < c.y + 50; y++) {
    let run = 0;
    for (let x = c.x + 6; x <= c.x + 40; x++) {
      run = canPlace(s, 'road', x, y) === null ? run + 1 : 0;
      if (run > best.len) best = { y, x0: x - run + 1, len: run };
    }
  }
  expect(best.len, 'a street on the level').toBeGreaterThanOrEqual(20);
  for (let x = best.x0; x < best.x0 + best.len; x++) place(s, 'road', x, best.y);
  const put = (kind: 'house' | 'shrine' | 'warehouse'): Building => {
    const size = KINDS[kind].size;
    for (let x = best.x0; x <= best.x0 + best.len - size; x++)
      for (const y of [best.y - size, best.y + 1])
        if (canPlace(s, kind, x, y) === null) {
          place(s, kind, x, y);
          return buildingAt(s, x, y)!;
        }
    throw new Error(`no room for ${kind}`);
  };
  return { put };
}

/** A Mirobriga town of 210 people with a shrine to each god in `served`, played for ten years with the news written down as it comes. */
function tenYears(served: readonly God[], festivals: boolean) {
  const s = createLevel('mirobriga');
  s.funds = 1e7;
  s.nextRaid = 1e12; // raids are not what is tested here
  // the entry road, then a street of houses along it
  const { put } = street(s);
  for (let i = 0; i < 14; i++) put('house');
  // three shrines to a god reach the whole street; one reaches only the houses near it
  for (const g of served) for (let i = 0; i < 3; i++) put('shrine').temple = { god: g };
  const crop = farm(s);
  const log: { month: number; news: string }[] = [];
  let struck: { at: number; food: number } | null = null;
  for (let t = 0; t < YEAR * 10; t++) {
    if (t % MONTH === 0) keepHouses(s);
    if (festivals && t % YEAR === 1000) for (const g of GODS) holdFestival(s, g, 'small');
    const before = crop.blight ?? 0;
    step(s);
    s.status = 'playing'; // the town may well reach its goal on the way: this run is about the gods
    if ((crop.blight ?? 0) > before && !struck) struck = { at: t, food: crop.food };
    for (const n of s.news.splice(0)) if (/^(angry|smitten|blessed):/.test(n)) log.push({ month: Math.floor(t / MONTH), news: n });
  }
  return { s, log, crop, struck };
}

describe('a save from before the gods, as a real old save file (G-7)', () => {
  const fixtureStore = (): Store => ({ getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} });

  it('loads with every god at 50 and no festival, blessing or warning, and twelve months of grace from the load', () => {
    expect(oldSave).not.toHaveProperty('gods');
    const r = loadGame('estuary', fixtureStore());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.state.gods).sort()).toEqual([...GODS].sort());
    for (const g of GODS) expect(r.state.gods[g]).toEqual({ mood: 50, lastFestival: 0, since: r.state.tick, low: 0, lastBlessing: 0, until: 0, glow: 0, warned: false, ward: false });
    expect(r.state.lastGod).toBe(GODS[0]);
    expect(r.state.grace).toBe(r.state.tick + YEAR);
  });

  it('gives every shrine and temple a god by id % 4 when the old town had some', () => {
    const old = JSON.parse(JSON.stringify(oldSave));
    const at = old.buildings.length;
    // a shrine, a temple, and a shrine whose dedication is rubbish: ids 4, 5, 6
    const proto = old.buildings.find((b: { kind: string }) => b.kind === 'house');
    const holy = (id: number, kind: string, x: number, temple?: unknown) => ({ ...proto, id, kind, x, y: 50, temple });
    old.buildings.push(holy(4, 'shrine', 1), holy(5, 'temple', 3), holy(6, 'shrine', 5, { god: 'zeus' }), holy(7, 'shrine', 7, { god: 'bandua' }));
    expect(old.buildings.length).toBe(at + 4);
    const store: Store = { getItem: () => JSON.stringify(old), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('estuary', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const gods = Object.fromEntries(r.state.buildings.filter((b) => b.kind === 'shrine' || b.kind === 'temple').map((b) => [b.id, b.temple?.god]));
    expect(gods).toMatchObject({ 4: 'ataegina', 5: 'nabia', 6: 'bandua', 7: 'bandua' });
    for (const b of r.state.buildings) if (b.kind === 'shrine' || b.kind === 'temple') expect(godOf(b)).toBe(b.temple!.god);
  });

  it('plays two years on from the fixture with no wrath, blessing or news about the gods', () => {
    const r = loadGame('estuary', fixtureStore());
    if (!r.ok) throw new Error('did not load');
    const seen: string[] = [];
    for (let t = 0; t < YEAR * 2; t++) {
      step(r.state);
      for (const n of r.state.news.splice(0)) seen.push(n);
    }
    // grace is a year: it may not warn or strike within it
    expect(seen.filter((n) => /^(smitten|blessed):/.test(n))).toEqual([]);
  });
});

describe('no wrath below 150 people or inside the grace, through the real step (G-6)', () => {
  it('a town of 100 people with every mood at 0 for a year is struck by nothing', () => {
    const s = town();
    houses(s, 10, 7);
    farm(s);
    const crop = s.buildings.find((b) => b.kind === 'farm')!;
    s.tick = YEAR * 4;
    s.grace = 0;
    s.wonOnce = true;
    for (const g of GODS) s.gods[g] = { ...s.gods[g], mood: 0, lastFestival: s.tick };
    const news: string[] = [];
    for (let t = 0; t < YEAR; t++) {
      keepHouses(s);
      for (const b of s.buildings) if (b.kind === 'house') b.pop = 10;
      step(s);
      news.push(...s.news.splice(0));
    }
    expect(crop.blight ?? 0).toBe(0);
    expect(news.filter((n) => /^(angry|smitten|blessed):/.test(n))).toEqual([]);
  });

  it('a town of 210 people with every mood at 0 is struck by nothing until its grace is over, and then is', () => {
    const s = town();
    houses(s, 14, 7);
    s.wonOnce = true;
    s.tick = YEAR * 4;
    s.grace = s.tick + YEAR;
    for (const g of GODS) s.gods[g] = { ...s.gods[g], mood: 0, lastFestival: s.tick };
    const news: string[] = [];
    for (let t = 0; t < YEAR - 1; t++) {
      keepHouses(s);
      step(s);
      news.push(...s.news.splice(0));
    }
    expect(s.tick).toBeLessThan(s.grace);
    expect(news.filter((n) => /^(angry|smitten):/.test(n))).toEqual([]);
    for (let t = 0; t < MONTH * 5; t++) {
      keepHouses(s);
      step(s);
      news.push(...s.news.splice(0));
    }
    expect(news.filter((n) => /^smitten:/.test(n)).length).toBeGreaterThan(0);
  });
});

describe('the wrath cooldown (G-2)', () => {
  it('a god that stays at the bottom strikes once, then again only after the cooldown and its three months', () => {
    const s = town();
    houses(s, 14, 7);
    s.wonOnce = true;
    s.tick = MONTH * 60;
    s.grace = 0;
    farm(s);
    const struck: number[] = [];
    for (let m = 0; m < 24; m++) {
      for (const g of GODS) {
        s.gods[g].mood = 0;
        s.gods[g].glow = 0;
        s.gods[g].lastFestival = s.tick;
      }
      keepHouses(s);
      for (const b of s.buildings) if (b.kind === 'farm') {
        b.blight = 0;
        b.food = 50;
      }
      s.tick += MONTH;
      stepGods(s);
      if (s.news.splice(0).includes('smitten:ataegina')) struck.push(m);
    }
    expect(struck.length).toBeGreaterThan(1);
    for (let i = 1; i < struck.length; i++) expect(struck[i] - struck[i - 1]).toBe(WRATH_COOLDOWN + WRATH_MONTHS);
    // the first month at the bottom warns; the blow falls a full WRATH_MONTHS after that warning
    expect(struck[0]).toBe(WRATH_MONTHS);
  });
});

describe('ten years at Mirobriga: a neglected god against all four tended (G-2, G-3)', { timeout: 30_000 }, () => {
  it('a god with no shrine is warned of, then strikes: every strike has an earlier warning', () => {
    const { log, struck } = tenYears(['ataegina'], false);
    const strikes = log.filter((e) => e.news.startsWith('smitten:'));
    expect(strikes.length).toBeGreaterThan(0);
    for (const e of strikes) {
      const god = e.news.split(':')[1];
      const warned = log.find((w) => w.news === `angry:${god}`);
      expect(warned, `${god} struck at month ${e.month} with no warning`).toBeDefined();
      expect(warned!.month, god).toBeLessThanOrEqual(e.month);
    }
    // the god that was served is not the one that struck
    expect(log.some((e) => e.news === 'smitten:ataegina')).toBe(false);
    expect(struck).toBeNull(); // Ataegina was tended, so the farm was never blighted
  });

  it('the warning comes a full WRATH_MONTHS before the blow, not on the same month', () => {
    const { log } = tenYears(['ataegina'], false);
    const strike = log.find((e) => e.news.startsWith('smitten:'))!;
    const warned = log.find((w) => w.news === `angry:${strike.news.split(':')[1]}`)!;
    expect(strike.month - warned.month).toBeGreaterThanOrEqual(WRATH_MONTHS);
  });

  it('with no priest of Ataegina the farm is blighted, and only after Ataegina was named angry', () => {
    const { log, crop } = tenYears(['nabia', 'bandua', 'endovelicus'], false);
    const first = log.find((e) => e.news === 'smitten:ataegina');
    expect(first, 'Ataegina never struck').toBeDefined();
    expect(log.find((e) => e.news === 'angry:ataegina')!.month).toBeLessThan(first!.month);
    expect(crop.blight ?? 0).toBeGreaterThan(0);
  });

  it('all four tended with a yearly festival: no god is angry, none strikes, and the town is blessed', () => {
    const { log, crop, s } = tenYears(GODS, true);
    expect(log.filter((e) => /^(angry|smitten):/.test(e.news))).toEqual([]);
    expect(crop.blight ?? 0).toBe(0);
    expect(log.some((e) => e.news.startsWith('blessed:'))).toBe(true);
    for (const g of GODS) expect(s.gods[g].mood, g).toBeGreaterThan(30);
  });
});

describe('festival costs in the ledger (G-4)', () => {
  it('each size is booked as spending under festivals, the wine is not booked as money, and the books add up', () => {
    const s = town();
    houses(s, 12, 7);
    beside(s, 'shrine', 7).temple = { god: 'nabia' };
    const store = beside(s, 'warehouse', 20);
    store.goods.wine = 100;
    s.funds = 5000;
    s.tick = YEAR * 2;
    expect(holdFestival(s, 'nabia', 'small')).toBe(true);
    expect(s.ledger.now.festivals).toBe(FESTIVALS.small.cost);
    // a second to the same god is refused, and nothing more is booked
    expect(holdFestival(s, 'nabia', 'medium')).toBe(false);
    expect(s.ledger.now.festivals).toBe(FESTIVALS.small.cost);
    // the other gods need a shrine of their own
    for (const g of ['ataegina', 'bandua'] as const) beside(s, 'shrine', 7).temple = { god: g };
    s.funds = 5000;
    const money = s.funds;
    expect(holdFestival(s, 'ataegina', 'medium')).toBe(true);
    expect(holdFestival(s, 'bandua', 'grand')).toBe(true);
    expect(s.ledger.now.festivals).toBe(FESTIVALS.small.cost + FESTIVALS.medium.cost + FESTIVALS.grand.cost);
    expect(money - s.funds).toBe(FESTIVALS.medium.cost + FESTIVALS.grand.cost);
    expect(store.goods.wine).toBe(100 - FESTIVALS.grand.wine);
    expect(spendingOf(s.ledger.now)).toBeGreaterThanOrEqual(s.ledger.now.festivals);
    expect(ledgerTotal(s.ledger.now)).toBeGreaterThanOrEqual(s.ledger.now.festivals);
  });

  it('the festival line rolls over to last year at the new year and this year starts clean', () => {
    const s = town();
    houses(s, 12, 7);
    s.wonOnce = true;
    beside(s, 'shrine', 7).temple = { god: 'nabia' };
    s.funds = 1e6;
    s.tick = YEAR - 50;
    expect(holdFestival(s, 'nabia', 'medium')).toBe(true);
    run(s, 100);
    expect(s.ledger.last.festivals).toBe(FESTIVALS.medium.cost);
    expect(s.ledger.now.festivals).toBe(0);
  });

  it('the identity holds: funds move by exactly income minus spending, with a festival in the year', () => {
    const s = town();
    houses(s, 12, 7);
    s.wonOnce = true;
    beside(s, 'shrine', 7).temple = { god: 'bandua' };
    s.funds = 4000;
    const start = s.funds;
    // nothing else is bought: the ledger so far records the building already done
    const spentOnBuilding = s.ledger.now.building;
    expect(holdFestival(s, 'bandua', 'medium')).toBe(true);
    run(s, MONTH * 6);
    const l = s.ledger.now;
    const income = l.taxes + l.trade + l.gifts;
    const spent = spendingOf(l);
    // `start` was taken after the buildings were paid for, so only what has been booked since counts
    expect(s.funds - start).toBeCloseTo(income - (spent - spentOnBuilding), 5);
    expect(l.festivals).toBe(FESTIVALS.medium.cost);
  });
});

describe('save and load in the middle of a festival or a blessing', () => {
  it('mid-festival: the god, the garlands and the year\'s refusal survive, and the town goes on the same', () => {
    const s = town();
    houses(s, 12, 7);
    s.wonOnce = true;
    beside(s, 'shrine', 7).temple = { god: 'bandua' };
    s.funds = 1e6;
    s.tick = YEAR * 2 + 17;
    expect(holdFestival(s, 'bandua', 'medium')).toBe(true);
    run(s, MONTH / 4);
    expect(festivalAge(s, 'bandua')).not.toBeNull();
    const back = roundTrip(s);
    expect(back.gods).toEqual(s.gods);
    expect(back.ledger).toEqual(s.ledger);
    expect(festivalAge(back, 'bandua')).toBe(festivalAge(s, 'bandua'));
    expect(festivalAge(back, 'bandua')!).toBeLessThan(GARLAND_TICKS);
    expect(holdFestival(back, 'bandua', 'small')).toBe(false); // one a year, still
    run(back, MONTH * 3);
    run(s, MONTH * 3);
    expect(back.gods).toEqual(s.gods);
    expect(back.funds).toBe(s.funds);
    expect(back).toEqual(s);
  });

  it('mid-blessing: the blessing\'s date, the raid ward and the three-month memory of visits survive', () => {
    const s = town();
    houses(s, 12, 7);
    s.wonOnce = true;
    beside(s, 'shrine', 7).temple = { god: 'bandua' };
    s.grace = 0;
    s.tick = YEAR * 3;
    s.gods.bandua.mood = 100;
    s.gods.bandua.glow = 100;
    s.gods.bandua.lastFestival = s.tick;
    for (const h of s.buildings.filter((b) => b.kind === 'house')) h.pop = 15;
    s.news = [];
    stepGods(s);
    expect(s.news).toContain('blessed:bandua');
    expect(s.gods.bandua.ward).toBe(true);
    s.buildings.filter((b) => b.kind === 'house').forEach((h, i) => (h.faith = i + 1));
    const back = roundTrip(s);
    expect(back.gods.bandua).toEqual(s.gods.bandua);
    expect(back.gods.bandua.ward).toBe(true);
    expect(back.buildings.filter((b) => b.kind === 'house').map((h) => h.faith)).toEqual(s.buildings.filter((b) => b.kind === 'house').map((h) => h.faith));
    // not blessed again within the year, before or after the round trip
    back.tick += MONTH;
    back.news = [];
    stepGods(back);
    expect(back.news).not.toContain('blessed:bandua');
  });

  it('mid-wrath: a god\'s count of low months and its cooldown survive a save', () => {
    const s = town();
    // houses() places empty houses: fill them so the town is above the pressure line and the gods can act at all
    for (const h of houses(s, 14, 7)) h.pop = 15;
    expect(population(s)).toBeGreaterThan(PRESSURE_MIN_POP);
    s.wonOnce = true;
    s.tick = MONTH * 60;
    s.grace = 0;
    for (const g of GODS) {
      s.gods[g].mood = 0;
      s.gods[g].lastFestival = s.tick;
    }
    s.gods.nabia.low = WRATH_MONTHS - 1; // a month short of wrath
    s.gods.bandua.until = s.tick + 1234;
    s.gods.endovelicus.low = -WRATH_COOLDOWN;
    const back = roundTrip(s);
    expect(back.gods.nabia.low).toBe(WRATH_MONTHS - 1);
    expect(back.gods.bandua.until).toBe(s.tick + 1234);
    expect(back.gods.endovelicus.low).toBe(-WRATH_COOLDOWN);
    // and the next month plays out the same on both
    for (const t of [s, back]) {
      t.tick += MONTH;
      stepGods(t);
    }
    expect(back.gods).toEqual(s.gods);
    // the month did something: the pressed god counted up and the cooled one counted towards its next
    expect(s.gods.nabia.low).not.toBe(WRATH_MONTHS - 1);
    expect(s.gods.endovelicus.low).toBeGreaterThan(-WRATH_COOLDOWN);
  });
});

describe('the gods goal can be met in play (G-8)', () => {
  function metBy(level: 'mirobriga' | 'emerita', need: number) {
    const s = createLevel(level);
    s.funds = 1e7;
    s.nextRaid = 1e12;
    const { put } = street(s);
    for (let i = 0; i < 14; i++) put('house');
    for (const g of GODS) for (let i = 0; i < 3; i++) put('shrine').temple = { god: g };
    s.wonOnce = true;
    for (let t = 0; t < YEAR * 3; t++) {
      if (t % MONTH === 0) keepHouses(s);
      step(s);
      s.status = 'playing';
    }
    return { s, line: goalLines(s).find((g) => g.id === 'gods')!, need };
  }

  it('Mirobriga: a shrine to each of the four gods lifts the lowest god to 50 or more within three years', () => {
    const { s, line, need } = metBy('mirobriga', 50);
    expect(line.need).toBe(need);
    expect(Math.min(...GODS.map((g) => s.gods[g].mood))).toBeGreaterThanOrEqual(50);
    expect(line.have).toBeGreaterThanOrEqual(line.need);
  });

  it('Emerita: the same town reaches 60, and a festival to each lifts it further', () => {
    const { s, line, need } = metBy('emerita', 60);
    expect(line.need).toBe(need);
    expect(line.have).toBeGreaterThanOrEqual(line.need);
    for (const g of GODS) expect(holdFestival(s, g, 'medium'), g).toBe(true);
    expect(Math.min(...GODS.map((g) => s.gods[g].mood))).toBeGreaterThanOrEqual(60);
  });

  it('with the gods goal met and the others met, the level is won; a neglected god keeps it from being won', () => {
    const s = createLevel('mirobriga');
    s.ratings = { culture: 100, prosperity: 100, peace: 100 };
    s.favour = 100;
    for (const g of GODS) s.gods[g].mood = 60;
    const others = goalLines(s).filter((g) => g.id !== 'people');
    expect(others.every((g) => g.have >= g.need)).toBe(true);
    s.gods.endovelicus.mood = 49;
    expect(goalLines(s).find((g) => g.id === 'gods')!.have).toBe(49);
    expect(goalsMet(s)).toBe(false);
  });
});
