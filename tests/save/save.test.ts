import { describe, expect, it } from 'vitest';
import { SAVE_KEY, Store, clearSave, loadDifficulty, loadGame, loadSavings, loadWins, recordWin, saveDifficulty, saveGame, saveSavings, savedGames, slotKey } from '../../src/save/save';
import { place } from '../../src/sim/build';
import { createLevel } from '../../src/sim/levels';
import { PEACE_GAIN } from '../../src/sim/ratings';
import { TICKS_PER_MONTH } from '../../src/sim/types';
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

  it('keeps each level apart, so starting one never costs another', () => {
    const store = memory();
    const valley = createLevel('valley');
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
    saveGame(createLevel('valley'), store);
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
    const s = createLevel('valley');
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

describe('the governor’s purse', () => {
  it('is empty and unpaid in a town saved before there was one', () => {
    const store = memory();
    const old = JSON.parse(JSON.stringify(createLevel('valley'))) as Record<string, unknown>;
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
