import { describe, expect, it } from 'vitest';
import { GOODS_LOAD } from '../../src/sim/walkers';
import { Building, GameState } from '../../src/sim/types';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { makesIn } from '../../src/sim/civs';
import { beside, run, settled, town } from './helpers';

function shop(): { s: GameState; b: Building } {
  const s = town();
  settled(s, 4);
  s.funds = 1e7;
  s.nextRaid = 1e9;
  const b = beside(s, 'pottery', 12);
  b.staffed = true;
  b.workers = 99;
  b.food = GOODS_LOAD;
  b.cooldown = 0;
  return { s, b };
}
const warehouse = (s: GameState): Building => {
  const w = beside(s, 'warehouse', 20);
  w.staffed = true;
  w.workers = 99;
  return w;
};

describe('why a producer is stalled', () => {
  it('says there is no store when none stands on its road', () => {
    const { s, b } = shop();
    run(s, 3);
    expect(b.stalled).toBe(true);
    expect(b.noStore).toBe(true);
  });

  it('says the stores are full when one stands and will not take the load', () => {
    const { s, b } = shop();
    warehouse(s).goods.timber = 320;
    run(s, 3);
    expect(b.stalled).toBe(true);
    expect(b.noStore).toBeFalsy();
  });

  it('drops the no-store reason once a warehouse is built', () => {
    const { s, b } = shop();
    run(s, 3);
    warehouse(s);
    run(s, 40, () => !b.stalled);
    expect(b.stalled).toBeFalsy();
    expect(b.noStore).toBeFalsy();
  });

  it('is not stalled when stood down', () => {
    const { s, b } = shop();
    run(s, 3);
    expect(b.stalled).toBe(true);
    s.idled = [makesIn(s.civ, 'pottery') as never];
    run(s, 3);
    expect(b.stalled).toBeFalsy();
    expect(b.noStore).toBeFalsy();
  });

  it('survives a save round trip', () => {
    const { s, b } = shop();
    run(s, 3);
    const mem: Record<string, string> = {};
    const store: Store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => void (mem[k] = v), removeItem: (k) => void delete mem[k] };
    saveGame(s, store);
    const back = loadGame(s.level, store);
    const got = back.ok ? back.state.buildings.find((o) => o.id === b.id) : undefined;
    expect(got?.stalled).toBe(true);
    expect(got?.noStore).toBe(true);
  });
});
