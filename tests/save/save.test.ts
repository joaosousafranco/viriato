import { describe, expect, it } from 'vitest';
import { SAVE_KEY, Store, clearSave, loadDifficulty, loadGame, loadSavings, loadWins, recordWin, saveDifficulty, saveGame, saveSavings, savedGames, slotKey } from '../../src/save/save';
import { place } from '../../src/sim/build';
import { createLevel, createValley } from '../../src/sim/levels';
import { stepGods } from '../../src/sim/gods';
import { PEACE_GAIN } from '../../src/sim/ratings';
import { Building, TICKS_PER_MONTH } from '../../src/sim/types';
import oldSave from '../fixtures/save-before-groundwork.json';
import { beside, houses, run, settled, town } from '../sim/helpers';

function memory(): Store & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  };
}

describe('saving', () => {
  it('round-trips a running game exactly', () => {
    const s = town();
    houses(s, 6);
    place(s, 'well', 9, 27);
    beside(s, 'prefecture', 12);
    run(s, 2000);
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame('valley', store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state).toEqual(s);
      run(r.state, 300);
      run(s, 300);
      expect(r.state).toEqual(s);
    }
  });
  it('reports no save on an empty store and after clearing', () => {
    const store = memory();
    expect(loadGame('valley', store)).toEqual({ ok: false, reason: 'none' });
    saveGame(town(), store);
    clearSave('valley', store);
    expect(loadGame('valley', store)).toEqual({ ok: false, reason: 'none' });
  });
  it('rejects corrupt and malformed saves', () => {
    const store = memory();
    store.data[SAVE_KEY] = '{not json';
    expect(loadGame('valley', store)).toEqual({ ok: false, reason: 'corrupt' });
    const s = town();
    for (const bad of [
      { ...s, tiles: undefined },
      { ...s, tiles: [1, 2, 3] },
      { ...s, occ: 'x' },
      { ...s, buildings: [{ id: 1 }] },
      { ...s, walkers: null },
      { ...s, funds: 'lots' },
      null,
      [],
    ]) {
      store.data[SAVE_KEY] = JSON.stringify(bad);
      expect(loadGame('valley', store)).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
  it('mends a great work whose build record is corrupt, and drops a stray one from a building that has none', () => {
    const s = town();
    s.funds = 1e5;
    const w = beside(s, 'cryptoporticus', 20);
    const other = beside(s, 'warehouse', 9);
    const load = (build: unknown, onFarm: unknown = undefined): { w: Building; other: Building } => {
      const copy = JSON.parse(JSON.stringify(s));
      copy.buildings.find((b: { id: number }) => b.id === w.id).build = build;
      copy.buildings.find((b: { id: number }) => b.id === other.id).build = onFarm;
      const store = memory();
      store.data[SAVE_KEY] = JSON.stringify(copy);
      const r = loadGame('valley', store);
      if (!r.ok) throw new Error('should load');
      return { w: r.state.buildings.find((b) => b.id === w.id)!, other: r.state.buildings.find((b) => b.id === other.id)! };
    };
    // garbage becomes a work not yet begun, never a finished one
    for (const bad of ['x', 7, [], { stage: 'two' }, {}]) expect(load(bad).w.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
    // a stage out of range is clamped to a real one; the rest is defaulted or cleaned
    expect(load({ stage: 9, got: 'lots', worked: -4, started: 'yes' }).w.build).toEqual({ stage: 3, got: {}, worked: 0, started: false });
    expect(load({ stage: -2, got: { timber: 5, clay: 'a', ore: -1 }, worked: 12, started: true }).w.build).toEqual({ stage: 0, got: { timber: 5 }, worked: 12, started: true });
    // a good record is left alone, and a great work with none is a finished one
    const good = { stage: 2, got: { clay: 10 }, worked: 30, started: true };
    expect(load(good).w.build).toEqual(good);
    expect(load(undefined).w.build).toBeUndefined();
    expect(load(good, { stage: 1, got: {}, worked: 0, started: true }).other.build).toBeUndefined();
  });
  it('rejects saves from another version', () => {
    const store = memory();
    store.data[SAVE_KEY] = JSON.stringify({ ...town(), version: 99 });
    expect(loadGame('valley', store)).toEqual({ ok: false, reason: 'version' });
  });
  it('copes with storage that throws', () => {
    const broken: Store = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(saveGame(town(), broken)).toBe(false);
    expect(loadGame('valley', broken)).toEqual({ ok: false, reason: 'unavailable' });
    expect(() => clearSave('valley', broken)).not.toThrow();
  });
});

describe('a saved town for every level', () => {
  const funds = (level: Parameters<typeof loadGame>[0], store: Store) => {
    const r = loadGame(level, store);
    return r.ok ? r.state.funds : r.reason;
  };

  it('round-trips Vipasca and Bracara Augusta, whose raid bands are set by the level, not the save', () => {
    for (const id of ['vipasca', 'bracara'] as const) {
      const store = memory();
      const s = createLevel(id);
      s.funds = 4321;
      s.raids = 7;
      saveGame(s, store);
      const r = loadGame(id, store);
      expect(r.ok && r.state.level).toBe(id);
      expect(r.ok && r.state.funds).toBe(4321);
      expect(r.ok && r.state.raids).toBe(7);
      expect(JSON.stringify(s)).not.toContain('bandBonus');
    }
  });

  it('keeps each level apart, so starting one never costs another', () => {
    const store = memory();
    const valley = createValley();
    valley.funds = 111;
    const estuary = createLevel('estuary');
    estuary.funds = 222;
    saveGame(valley, store);
    saveGame(estuary, store);
    expect(funds('valley', store)).toBe(111);
    expect(funds('estuary', store)).toBe(222);
    expect(funds('plain', store)).toBe('none');
    clearSave('estuary', store);
    expect(funds('estuary', store)).toBe('none');
    expect(funds('valley', store)).toBe(111);
  });

  it('opens the town saved before there were levels as the Valley', () => {
    const store = memory();
    const old: Record<string, unknown> = { ...town() };
    delete old.level;
    store.data[SAVE_KEY] = JSON.stringify(old);
    expect(slotKey('valley')).toBe(SAVE_KEY);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.level).toBe('valley');
    expect(savedGames(store)!.map((g) => g.level)).toEqual(['valley']);
  });

  it('lists the saved towns, the one played last first', () => {
    const store = memory();
    expect(savedGames(store)).toEqual([]);
    saveGame(createLevel('mountain'), store);
    saveGame(createValley(), store);
    saveGame(createLevel('plain'), store);
    expect(savedGames(store)!.map((g) => g.level)).toEqual(['plain', 'valley', 'mountain']);
    saveGame(createLevel('mountain'), store);
    expect(savedGames(store)!.map((g) => g.level)).toEqual(['mountain', 'valley', 'plain']);
  });

  it('still lists a town it cannot read, so it is not silently replaced', () => {
    const store = memory();
    store.data[slotKey('estuary')] = '{not json';
    expect(savedGames(store)).toEqual([{ level: 'estuary', result: { ok: false, reason: 'corrupt' } }]);
  });

  it('says when the browser will not let it read anything', () => {
    const blocked: Store = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => undefined,
    };
    expect(savedGames(blocked)).toBeNull();
    expect(saveGame(town(), blocked)).toBe(false);
  });
});

describe('the campaign so far', () => {
  it('remembers each level won, once', () => {
    const store = memory();
    expect(loadWins(store)).toEqual([]);
    recordWin('valley', store);
    recordWin('valley', store);
    recordWin('estuary', store);
    expect(loadWins(store)).toEqual(['valley', 'estuary']);
  });

  it('counts a town that had already reached its goal, even after it is started again', () => {
    const s = town();
    s.wonOnce = true;
    const store = memory();
    store.data[SAVE_KEY] = JSON.stringify(s);
    expect(loadWins(store)).toEqual(['valley']);
    clearSave('valley', store);
    expect(loadWins(store)).toEqual(['valley']);
  });

  it('starts over from nothing if the record cannot be read', () => {
    const store = memory();
    store.data['viriato.won'] = '{nonsense';
    expect(loadWins(store)).toEqual([]);
    store.data['viriato.won'] = '["estuary", "atlantis", 3]';
    expect(loadWins(store)).toEqual(['estuary']);
  });

  it('remembers the difficulty last chosen', () => {
    const store = memory();
    expect(loadDifficulty(store)).toBe('normal');
    saveDifficulty('hard', store);
    expect(loadDifficulty(store)).toBe('hard');
    store.data['viriato.difficulty'] = 'impossible';
    expect(loadDifficulty(store)).toBe('normal');
  });
});

describe('towns saved before there were ratings and difficulty', () => {
  it('are judged on what they already are, at normal difficulty', () => {
    const s = town();
    settled(s, 4);
    s.tick = TICKS_PER_MONTH * 30;
    const old: Record<string, unknown> = JSON.parse(JSON.stringify(s));
    delete old.ratings;
    delete old.lastLoss;
    delete old.difficulty;
    const store = memory();
    store.data[SAVE_KEY] = JSON.stringify(old);
    const r = loadGame('valley', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.difficulty).toBe('normal');
    expect(r.state.lastLoss).toBe(0);
    expect(r.state.ratings).toEqual({ culture: 40, prosperity: 38, peace: PEACE_GAIN * 30 });
  });
});

describe('towns saved before there were trade routes', () => {
  const old = (s: ReturnType<typeof town>): string => {
    const data: Record<string, unknown> = JSON.parse(JSON.stringify(s));
    for (const k of ['routes', 'traded', 'tradeLimit', 'idled']) delete data[k];
    return JSON.stringify(data);
  };

  it('keep trading if they had a trading post', () => {
    const s = town();
    beside(s, 'tradepost', 20);
    s.trade.pots = 'export';
    const store = memory();
    store.data[SAVE_KEY] = old(s);
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.routes).toEqual(['scallabis', 'conimbriga', 'ebora', 'myrtilis', 'corduba']);
    expect(r.state.traded).toEqual({});
    expect(r.state.tradeLimit).toEqual({});
    expect(r.state.idled).toEqual([]);
  });

  it('start with every route closed otherwise', () => {
    const store = memory();
    store.data[SAVE_KEY] = old(town());
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.routes).toEqual([]);
  });
});

describe('saves from before favour', () => {
  it('start in middling favour, with the first request half a year off', () => {
    const store = memory();
    const s = createValley();
    s.tick = TICKS_PER_MONTH * 40;
    const old = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    for (const k of ['favour', 'request', 'nextRequest', 'requests', 'anger', 'warband', 'warbands']) delete old[k];
    store.setItem(slotKey('valley'), JSON.stringify(old));
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error('not loaded');
    expect(r.state).toMatchObject({ favour: 50, request: null, requests: 0, anger: 0, warband: 0, warbands: 0 });
    expect(r.state.nextRequest).toBe(s.tick + TICKS_PER_MONTH * 6);
  });
});

describe('the Jarl’s fine gift', () => {
  const loaded = (v: unknown, drop = false) => {
    const store = memory();
    const s = createValley();
    s.tick = TICKS_PER_MONTH * 5;
    const old = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    if (drop) delete old.lastFine;
    else old.lastFine = v;
    store.setItem(slotKey('valley'), JSON.stringify(old));
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error('not loaded');
    return r.state;
  };
  it('S-2: counts as never sent when the tick is missing, in the future or not a number', () => {
    expect(loaded(0, true).lastFine).toBe(-1);
    expect(loaded('soon').lastFine).toBe(-1);
    expect(loaded(TICKS_PER_MONTH * 99).lastFine).toBe(-1);
    expect(loaded(Number.NaN).lastFine).toBe(-1);
    expect(loaded(TICKS_PER_MONTH * 2).lastFine).toBe(TICKS_PER_MONTH * 2);
  });
});

describe('the governor’s purse', () => {
  it('is empty and unpaid in a town saved before there was one', () => {
    const store = memory();
    const old = JSON.parse(JSON.stringify(createValley())) as Record<string, unknown>;
    for (const k of ['salary', 'savings', 'gifts', 'lastGift']) delete old[k];
    store.setItem(slotKey('valley'), JSON.stringify(old));
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error('not loaded');
    expect(r.state).toMatchObject({ salary: 0, savings: 0, gifts: 0, lastGift: 0 });
  });

  it('keeps the savings carried from one town to the next', () => {
    const store = memory();
    expect(loadSavings(store)).toBe(0);
    saveSavings(240, store);
    expect(loadSavings(store)).toBe(240);
    store.setItem('viriato.savings', 'nonsense');
    expect(loadSavings(store)).toBe(0);
  });
});

describe('a town saved before there were time limits', () => {
  it('has none, however old it is', () => {
    const store = memory();
    const old = JSON.parse(JSON.stringify(createLevel('plain'))) as Record<string, unknown>;
    delete old.deadline;
    old.tick = 20 * 12 * 160;
    store.setItem(slotKey('plain'), JSON.stringify(old));
    const r = loadGame('plain', store);
    if (!r.ok) throw new Error('not loaded');
    expect(r.state.deadline).toBe(0);
  });
});

describe('a town saved before there were docks', () => {
  it('loads with no ships, and time goes on', () => {
    const store = memory();
    const old = JSON.parse(JSON.stringify(town())) as Record<string, unknown>;
    delete old.ships;
    store.setItem(SAVE_KEY, JSON.stringify(old));
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error('not loaded');
    expect(r.state.ships).toEqual([]);
    expect(() => run(r.state, TICKS_PER_MONTH * 3)).not.toThrow();
  });
});

describe('a town saved before there were civilizations', () => {
  it('loads as Roman, and so does one that names a civilization nobody knows', () => {
    for (const civ of [undefined, 'atlantis']) {
      const store = memory();
      const old = JSON.parse(JSON.stringify(town())) as Record<string, unknown>;
      if (civ) old.civ = civ;
      else delete old.civ;
      store.setItem(SAVE_KEY, JSON.stringify(old));
      const r = loadGame('valley', store);
      if (!r.ok) throw new Error('not loaded');
      expect(r.state.civ).toBe('rome');
    }
  });
});

describe('the levels keep their ids when their shown names change', () => {
  it('keeps the wins and loads the mountain slot of a player who had won three levels', () => {
    const store = memory();
    for (const id of ['valley', 'estuary', 'plain'] as const) recordWin(id, store);
    const mountain = createLevel('mountain');
    saveGame(mountain, store);
    expect(store.data['viriato.save.v1.mountain']).toBeTruthy();
    expect(loadWins(store)).toEqual(['valley', 'estuary', 'plain']);
    const r = loadGame('mountain', store);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.level).toBe('mountain');
    expect(['valley', 'estuary', 'plain', 'mountain'].map((id) => createLevel(id as 'valley').level)).toEqual(['valley', 'estuary', 'plain', 'mountain']);
  });
});

describe('a save from before the gods (G-7)', () => {
  /** A town with three shrines whose ids are 4, 5 and 6 more or less, written as an old game would have: no gods anywhere. */
  function oldTown() {
    const s = town();
    settled(s, 12);
    s.nextId = 4;
    const shrines = [0, 1, 2].map(() => beside(s, 'shrine', 7));
    const old = JSON.parse(JSON.stringify(s));
    delete old.gods;
    delete old.lastGod;
    for (const b of old.buildings) delete b.temple;
    return { old, shrines };
  }
  const load = (old: unknown, store = memory()) => {
    store.setItem(SAVE_KEY, JSON.stringify(old));
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error('did not load');
    return r.state;
  };

  it('dedicates each shrine to the god its id picks, and starts every god at 50', () => {
    const { old, shrines } = oldTown();
    const s = load(old);
    for (const b of s.buildings.filter((b) => b.kind === 'shrine')) expect(b.temple?.god).toBe(['ataegina', 'nabia', 'bandua', 'endovelicus'][b.id % 4]);
    expect(shrines.length).toBe(3);
    for (const g of Object.values(s.gods)) expect(g).toMatchObject({ mood: 50, lastFestival: 0, low: 0, lastBlessing: 0 });
    expect(s.lastGod).toBe('ataegina');
  });

  it('gives a year of grace from the day it is loaded, even when the old grace had run out', () => {
    const { old } = oldTown();
    old.grace = 1;
    old.tick = TICKS_PER_MONTH * 30;
    expect(load(old).grace).toBe(TICKS_PER_MONTH * 30 + TICKS_PER_MONTH * 12);
  });

  it('an old town of more than ten years is warned before any god strikes', () => {
    const { old } = oldTown();
    old.tick = TICKS_PER_MONTH * 12 * 11;
    old.grace = 1;
    const s = load(old);
    s.grace = s.tick; // the year of grace is over
    for (const b of s.buildings.filter((b) => b.kind === 'house')) b.pop = 20;
    const told: string[] = [];
    for (let m = 0; m < 40; m++) {
      s.tick += TICKS_PER_MONTH;
      const before = s.news.length;
      stepGods(s);
      const now = s.news.slice(before);
      if (now.some((n) => n.startsWith('smitten'))) break;
      told.push(...now);
    }
    expect(told.some((n) => n.startsWith('angry'))).toBe(true);
  });

  it('keeps the grace and the gods of a save that already has them', () => {
    const s = town();
    s.grace = 77;
    s.gods.nabia.mood = 12;
    s.gods.nabia.lastFestival = 99;
    const back = load(JSON.parse(JSON.stringify(s)));
    expect(back.grace).toBe(77);
    expect(back.gods.nabia).toMatchObject({ mood: 12, lastFestival: 99 });
  });

  it('plays on for years without a god turning on the town', () => {
    const { old } = oldTown();
    const s = load(old);
    run(s, TICKS_PER_MONTH * 11);
    expect(s.news.filter((n) => n.startsWith('smitten') || n.startsWith('blessed'))).toEqual([]);
    expect(s.buildings.filter((b) => b.kind === 'house').length).toBe(12);
  });

  it('repairs a half-written gods record', () => {
    const s = town();
    const old = JSON.parse(JSON.stringify(s));
    old.gods = { nabia: { mood: 'high' }, bandua: { mood: 9 } };
    const back = load(old);
    expect(back.gods.nabia.mood).toBe(50);
    expect(back.gods.bandua.mood).toBe(9);
    expect(back.gods.ataegina.mood).toBe(50);
    expect(back.gods.bandua.warned).toBe(false);
  });
});

describe('saving enslaved people', () => {
  it('round-trips the pool, the choices, the crews and the walkers', () => {
    const s = town();
    settled(s, 8);
    beside(s, 'farm', 20);
    s.level = 'valley';
    s.enslaved.people = 7;
    s.enslaved.kinds = ['farm'];
    s.enslaved.unrest = 35;
    run(s, 30);
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame('valley', store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.enslaved).toEqual(s.enslaved);
      expect(r.state.buildings.find((b) => b.kind === 'farm')!.enslaved).toBe(7);
      expect(r.state).toEqual(s);
    }
  });
  it('gives a save from before enslaved people an empty pool', () => {
    const s = town();
    const store = memory();
    saveGame(s, store);
    const raw = JSON.parse(store.data[SAVE_KEY]);
    delete raw.enslaved;
    store.data[SAVE_KEY] = JSON.stringify(raw);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.enslaved).toEqual({ people: 0, unrest: 0, kinds: [], warned: false, high: 0, freedAt: 0, relief: 0, fled: 0, fell: 0, cohortKills: 0 });
  });
  it('mends a pool with bad numbers or unknown kinds', () => {
    const s = town();
    const store = memory();
    saveGame(s, store);
    const raw = JSON.parse(store.data[SAVE_KEY]);
    raw.enslaved = { people: -4.5, unrest: 900, kinds: ['mine', 'mine', 'nonsense', 3], warned: 'yes' };
    store.data[SAVE_KEY] = JSON.stringify(raw);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.enslaved).toEqual({ people: 0, unrest: 100, kinds: ['mine'], warned: false, high: 0, freedAt: 0, relief: 0, fled: 0, fell: 0, cohortKills: 0 });
  });
  it('loads the old fixture with an empty pool and no enslaved crews', () => {
    const store = memory();
    store.data[SAVE_KEY] = JSON.stringify(oldSave);
    const r = loadGame('valley', store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.enslaved.people).toBe(0);
      expect(r.state.buildings.every((b) => b.enslaved === undefined)).toBe(true);
      run(r.state, 50);
    }
  });
});
