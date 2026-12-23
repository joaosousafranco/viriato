import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { demolish, place } from '../../src/sim/build';
import { createLevel } from '../../src/sim/levels';
import { GATE_HP, WALL_HP, damageOf, forget, hpOf, isBarrier, strengthOf, wallStage } from '../../src/sim/walls';
import { GameState, WALL, idx } from '../../src/sim/types';
import { town } from './helpers';

function memory(): Store {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] } as Store;
}

const loaded = (store: Store): GameState => {
  const r = loadGame('valley', store);
  if (!r.ok) throw new Error('did not load');
  return r.state;
};

/** A wall tile at (20, 20) and a gate on the road at (20, 30). */
function withWallAndGate(s: GameState = town()): { s: GameState; wall: number; gate: number } {
  s.funds = 1e6;
  place(s, 'wall', 20, 20);
  place(s, 'road', 20, 30);
  place(s, 'gate', 20, 30);
  return { s, wall: idx(20, 20), gate: idx(20, 30) };
}

describe('wall damage is state (task 2)', () => {
  it('a new level has none, and a fresh wall is at full strength', () => {
    const { s, wall, gate } = withWallAndGate(createLevel('valley'));
    expect(s.wallDamage).toEqual({});
    expect(strengthOf(s, wall)).toBe(1);
    expect(strengthOf(s, gate)).toBe(1);
    expect(isBarrier(s, wall)).toBe(true);
    expect(isBarrier(s, gate)).toBe(true);
    expect(isBarrier(s, idx(21, 20))).toBe(false);
  });

  it('a gate is weaker than a wall', () => {
    const { s, wall, gate } = withWallAndGate();
    expect(hpOf(s, wall)).toBe(WALL_HP);
    expect(hpOf(s, gate)).toBe(GATE_HP);
    expect(GATE_HP).toBeLessThan(WALL_HP);
  });

  it('stage 0 above two thirds strength, 1 above a third, 2 below, for a wall and for a gate', () => {
    const { s, wall, gate } = withWallAndGate();
    for (const [i, hp] of [[wall, WALL_HP], [gate, GATE_HP]] as const) {
      s.wallDamage[i] = hp * 0.1;
      expect(wallStage(s, i)).toBe(0);
      s.wallDamage[i] = hp * 0.5;
      expect(wallStage(s, i)).toBe(1);
      s.wallDamage[i] = hp * 0.8;
      expect(wallStage(s, i)).toBe(2);
      expect(strengthOf(s, i)).toBeCloseTo(0.2);
    }
  });

  it('demolishing a damaged wall or gate, or setting a wall down again, forgets the damage', () => {
    const { s, wall, gate } = withWallAndGate();
    s.wallDamage[wall] = 100;
    s.wallDamage[gate] = 100;
    demolish(s, 20, 20);
    expect(damageOf(s, wall)).toBe(0);
    demolish(s, 20, 30); // the gate comes off the road
    expect(damageOf(s, gate)).toBe(0);
    s.wallDamage[wall] = 50;
    place(s, 'wall', 20, 20);
    expect(damageOf(s, wall)).toBe(0);
    expect(s.occ[wall]).toBe(WALL);
  });

  it('forget removes the entry', () => {
    const { s, wall } = withWallAndGate();
    s.wallDamage[wall] = 5;
    forget(s, wall);
    expect(s.wallDamage).toEqual({});
  });

  it('a save from before the field loads with none, its walls whole', () => {
    const { s, wall } = withWallAndGate(createLevel('valley'));
    const old = JSON.parse(JSON.stringify(s));
    delete old.wallDamage;
    const store2 = memory();
    saveGame(old, store2);
    const back = loaded(store2);
    expect(back.wallDamage).toEqual({});
    expect(strengthOf(back, wall)).toBe(1);
  });

  it('a save keeps good damage and drops entries that are not finite numbers of at least zero', () => {
    const { s, wall } = withWallAndGate(createLevel('valley'));
    const bad = JSON.parse(JSON.stringify(s));
    bad.wallDamage = { [wall]: 120, 5: -3, 6: 'lots', 7: null };
    const store = memory();
    saveGame(bad, store);
    const back = loaded(store);
    expect(back.wallDamage).toEqual({ [wall]: 120 });
    const notAMap = JSON.parse(JSON.stringify(s));
    notAMap.wallDamage = [1, 2];
    saveGame(notAMap, store);
    expect(loaded(store).wallDamage).toEqual({});
  });
});
