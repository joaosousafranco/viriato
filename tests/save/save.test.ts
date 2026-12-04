import { describe, expect, it } from 'vitest';
import { SAVE_KEY, Store, clearSave, loadGame, saveGame } from '../../src/save/save';
import { place } from '../../src/sim/build';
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
    const r = loadGame(store);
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
    expect(loadGame(store)).toEqual({ ok: false, reason: 'none' });
    saveGame(town(), store);
    clearSave(store);
    expect(loadGame(store)).toEqual({ ok: false, reason: 'none' });
  });
  it('rejects corrupt and malformed saves', () => {
    const store = memory();
    store.data[SAVE_KEY] = '{not json';
    expect(loadGame(store)).toEqual({ ok: false, reason: 'corrupt' });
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
      expect(loadGame(store)).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
  it('rejects saves from another version', () => {
    const store = memory();
    store.data[SAVE_KEY] = JSON.stringify({ ...town(), version: 99 });
    expect(loadGame(store)).toEqual({ ok: false, reason: 'version' });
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
    expect(loadGame(broken)).toEqual({ ok: false, reason: 'unavailable' });
    expect(() => clearSave(broken)).not.toThrow();
  });
});
