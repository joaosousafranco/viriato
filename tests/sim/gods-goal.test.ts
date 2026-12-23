import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { LEVELS, createLevel, goalLines, goalsMet, levelById } from '../../src/sim/levels';
import { GODS } from '../../src/sim/types';
import { S } from '../../src/ui/strings';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

/** A town on the level with every other goal met. */
function ready(id: 'mirobriga' | 'emerita') {
  const s = createLevel(id);
  const g = levelById(id).goal;
  s.ratings = { culture: 100, prosperity: 100, peace: 100 };
  s.favour = 100;
  s.tick = 12 * 160 * (g.years ?? 0);
  return s;
}

describe('the gods goal (G-8)', () => {
  it('Mirobriga asks every god at 50 and Emerita at 60', () => {
    expect(levelById('mirobriga').goal.gods).toBe(50);
    expect(levelById('emerita').goal.gods).toBe(60);
  });

  it('is the lowest god\'s mood, shown as a goal line', () => {
    const s = createLevel('mirobriga');
    s.gods.nabia.mood = 41;
    const line = goalLines(s).find((g) => g.id === 'gods')!;
    expect(line).toEqual({ id: 'gods', have: 41, need: 50 });
  });

  it('all four at 50 meets it, and one at 49 does not', () => {
    const s = ready('mirobriga');
    for (const g of GODS) s.gods[g].mood = 50;
    const gods = goalLines(s).find((g) => g.id === 'gods')!;
    expect(gods.have >= gods.need).toBe(true);
    s.gods.bandua.mood = 49;
    const again = goalLines(s).find((g) => g.id === 'gods')!;
    expect(again.have >= again.need).toBe(false);
    expect(goalsMet(s)).toBe(false);
  });

  it('other levels have no gods line', () => {
    for (const l of LEVELS.filter((l) => !['mirobriga', 'emerita', 'birka', 'tarentum', 'roma'].includes(l.id))) expect(goalLines(createLevel(l.id)).some((g) => g.id === 'gods'), l.id).toBe(false);
  });

  it('every goal field a level uses has a name and a how-to line', () => {
    for (const l of LEVELS)
      for (const k of Object.keys(l.goal)) {
        expect(S.goals.names[k as keyof typeof S.goals.names], `${l.id} ${k} name`).toBeTruthy();
        if (k !== 'people') expect(S.goals.how[k as keyof typeof S.goals.how], `${l.id} ${k} how`).toBeTruthy();
      }
  });

  it('a Mirobriga town won before the goal existed keeps its win, and a town in progress simply sees a new line', () => {
    const won = createLevel('mirobriga');
    won.wonOnce = true;
    won.status = 'won';
    for (const g of GODS) won.gods[g].mood = 0;
    const store = memory();
    saveGame(won, store);
    const back = loadGame('mirobriga', store);
    expect(back.ok && back.state.wonOnce).toBe(true);
    expect(back.ok && back.state.status).toBe('won');
    const going = createLevel('mirobriga');
    expect(goalLines(going).map((g) => g.id)).toContain('gods');
  });

  it('Mirobriga\'s intro teaches the gods', () => {
    expect(S.levels.mirobriga.steps.join(' ')).toMatch(/gods|festival/i);
    expect(S.levels.emerita.steps.join(' ')).toMatch(/gods|festival/i);
  });
});
