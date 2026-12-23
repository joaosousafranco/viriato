import { describe, expect, it } from 'vitest';
import { Store, loadGame, loadWins, recordWin, saveGame, savedGames, slotKey } from '../../src/save/save';
import { civById, relation } from '../../src/sim/civs';
import { LEVELS, createLevel } from '../../src/sim/levels';
import { run } from '../sim/helpers';

const memory = (): Store => {
  const d: Record<string, string> = {};
  return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => void (d[k] = v), removeItem: (k) => void delete d[k] };
};

describe.each(LEVELS.filter((l) => l.civ === 'italia').map((l) => l.id))('an Italia town on %s', (id) => {
  it('saves in its own slot, loads still Italian, and plays on the same as the original', () => {
    const s = createLevel(id);
    run(s, 300);
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    expect(slotKey(id)).not.toBe(slotKey('valley'));
    const r = loadGame(id, store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.civ).toBe('italia');
    expect(r.state.level).toBe(id);
    expect(r.state).toEqual(s);
    run(r.state, 200);
    run(s, 200);
    expect(r.state).toEqual(s);
  });
});

describe('Italia beside the other campaigns', () => {
  it('never raids Rome and is never raided by it, but trades both ways', () => {
    const rome = civById('rome');
    const italia = civById('italia');
    expect(relation(rome, italia)).toEqual({ trade: true, raids: false, favourPerRoute: 0 });
    expect(relation(italia, rome)).toEqual({ trade: true, raids: false, favourPerRoute: 0 });
  });
  it('keeps Lusitania and Italia wins apart in the win record', () => {
    const store = memory();
    recordWin('palatium', store);
    expect(loadWins(store)).toEqual(['palatium']);
    expect(loadWins(store)).not.toContain('valley');
    recordWin('valley', store);
    expect(loadWins(store).sort()).toEqual(['palatium', 'valley']);
  });
  it('lists a saved Italia town with the others', () => {
    const store = memory();
    saveGame(createLevel('palatium'), store);
    saveGame(createLevel('valley'), store);
    expect((savedGames(store) ?? []).map((g) => g.level).sort()).toEqual(['palatium', 'valley']);
  });
});
