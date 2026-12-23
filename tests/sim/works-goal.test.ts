import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { LEVELS, createLevel, goalLines, goalsMet, levelById } from '../../src/sim/levels';
import { place } from '../../src/sim/build';
import { stepMoney } from '../../src/sim/economy';
import { S } from '../../src/ui/strings';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

/** A town on the level with every other goal met, and a work site raised on open ground. */
function ready(id: 'aeminium' | 'emerita') {
  const s = createLevel(id);
  const g = levelById(id).goal;
  s.ratings = { culture: 100, prosperity: 100, peace: 100 };
  s.favour = 100;
  s.tick = 12 * 160 * (g.years ?? 0);
  for (const god of Object.values(s.gods)) god.mood = 100;
  s.buildings.push({ id: 900, kind: 'house', x: 0, y: 0, level: 3, pop: g.people, food: 1e4, water: 1, shrine: 1, baths: 0, health: 0, school: 0, fun: 0, games: 0, books: 0, groom: 0, races: 0, wear: 0, burn: 0, goods: {}, fire: 0, cooldown: 0, staffed: false, workers: 0, progress: 0, incoming: 0, tax: 0 });
  s.funds = 1e4;
  return s;
}
const kindOf = { aeminium: 'cryptoporticus', emerita: 'greattheatre' } as const;

describe('the great-work goal (W-4)', () => {
  it('Aeminium asks the Cryptoporticus and Emerita the Great Theatre, and no other level asks one but Dyflin, which asks the Jarl’s Hall, and Roma, which asks the Great Theatre', () => {
    expect(levelById('aeminium').goal.work).toBe('cryptoporticus');
    expect(levelById('emerita').goal.work).toBe('greattheatre');
    expect(levelById('dyflin').goal.work).toBe('jarlshall');
    expect(levelById('roma').goal.work).toBe('greattheatre');
    for (const l of LEVELS.filter((l) => !['aeminium', 'emerita', 'dyflin', 'roma'].includes(l.id))) expect(l.goal.work, l.id).toBeUndefined();
  });

  it('shows as a goal line counting the stages done out of four', () => {
    const s = createLevel('aeminium');
    expect(goalLines(s).find((g) => g.id === 'work')).toMatchObject({ have: 0, need: 4, kind: 'cryptoporticus' });
    place(s, 'cryptoporticus', 20, 20);
    const w = s.buildings.find((b) => b.kind === 'cryptoporticus')!;
    w.build!.stage = 2;
    expect(goalLines(s).find((g) => g.id === 'work')!.have).toBe(2);
  });

  for (const id of ['aeminium', 'emerita'] as const) {
    it(`${id}: with every other goal met the level is not won while the work is unfinished, and is when it finishes`, () => {
      const s = ready(id);
      // each level's other goals are met; only the work is missing
      expect(goalLines(s).filter((g) => g.have < g.need).map((g) => g.id)).toEqual(['work']);
      expect(goalsMet(s)).toBe(false);
      s.buildings.push({ ...s.buildings[0], id: 901, kind: kindOf[id], x: 10, y: 10, pop: 0, build: { stage: 3, got: {}, worked: 0, started: false } });
      expect(goalsMet(s)).toBe(false);
      delete s.buildings[1].build;
      expect(goalsMet(s)).toBe(true);
    });
  }

  it('a work that is lost sets the goal back to nothing', () => {
    const s = ready('aeminium');
    s.buildings.push({ ...s.buildings[0], id: 901, kind: 'cryptoporticus', x: 10, y: 10, pop: 0 });
    expect(goalLines(s).find((g) => g.id === 'work')!.have).toBe(4);
    s.buildings.pop();
    expect(goalLines(s).find((g) => g.id === 'work')!.have).toBe(0);
  });

  it('every goal field a level uses has a name and a how-to line', () => {
    for (const l of LEVELS)
      for (const k of Object.keys(l.goal)) {
        expect(S.goals.names[k as keyof typeof S.goals.names], `${l.id} ${k} name`).toBeTruthy();
        if (k !== 'people') expect(S.goals.how[k as keyof typeof S.goals.how], `${l.id} ${k} how`).toBeTruthy();
      }
    expect(S.goals.workName('cryptoporticus')).toMatch(/Cryptoporticus/);
  });

  it('D3: an Aeminium town already won keeps its win, and one in progress simply sees a new line', () => {
    const won = createLevel('aeminium');
    won.wonOnce = true;
    won.status = 'won';
    const store = memory();
    saveGame(won, store);
    const back = loadGame('aeminium', store);
    expect(back.ok && back.state.wonOnce).toBe(true);
    expect(back.ok && back.state.status).toBe('won');
    // and it is not lost for want of the work afterwards
    if (back.ok) {
      back.state.funds = 100;
      stepMoney(back.state);
      expect(back.state.status).toBe('won');
    }
  });

  it('the level introductions teach the work', () => {
    expect(S.levels.aeminium.steps.join(' ')).toMatch(/Cryptoporticus/);
    expect(S.levels.emerita.steps.join(' ')).toMatch(/Great Theatre/);
  });
});
