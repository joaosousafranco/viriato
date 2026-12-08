import { describe, expect, it } from 'vitest';
import { SAVE_KEY, Store, clearSave, loadGame, saveGame, savedGames, slotKey } from '../../src/save/save';
import { place } from '../../src/sim/build';
import { createLevel } from '../../src/sim/levels';
import { beside, houses, run, town } from '../sim/helpers';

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
