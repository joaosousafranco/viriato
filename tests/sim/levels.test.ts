import { describe, expect, it } from 'vitest';
import { buildingAt, paint, place } from '../../src/sim/build';
import { stepDefence } from '../../src/sim/defence';
import { stepMoney } from '../../src/sim/economy';
import { LEVELS, createLevel, goalLines, goalsMet, levelOf } from '../../src/sim/levels';
import { Building, GameState, LevelId, TICKS_PER_MONTH } from '../../src/sim/types';

/** `n` fed, lived-in houses along the entry road. */
function people(s: GameState, n: number, pop = 15, level = 3): Building[] {
  s.funds = 1e5;
  paint(s, 'road', Array.from({ length: 24 }, (_, i) => ({ x: i, y: 30 })));
  const out: Building[] = [];
  for (let i = 0; i < n; i++) {
    const x = 1 + (i % 22);
    const y = [29, 31, 28, 32][Math.floor(i / 22)];
    expect(place(s, 'house', x, y)).toBe(true);
    const h = buildingAt(s, x, y)!;
    h.level = level;
    h.pop = pop;
    h.food = 400;
    out.push(h);
  }
  return out;
}

const line = (s: GameState, id: string) => goalLines(s).find((g) => g.id === id)!;

describe('levels', () => {
  it('offers four places, the Valley first', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(['valley', 'estuary', 'plain', 'mountain']);
  });

  it('starts a new town with the money and first raid of its level', () => {
    for (const level of LEVELS) {
      const s = createLevel(level.id);
      expect(s.level).toBe(level.id);
      expect(levelOf(s)).toBe(level);
      expect(s.funds).toBe(level.funds);
      expect(s.nextRaid).toBe(level.firstRaid);
      expect(s.status).toBe('playing');
    }
    expect(createLevel('valley').funds).toBe(3000);
    expect(createLevel('mountain').nextRaid).toBe(TICKS_PER_MONTH * 12);
  });

  it('asks the Valley for 150 people and nothing else', () => {
    const s = createLevel('valley');
    people(s, 10);
    expect(goalLines(s)).toEqual([{ id: 'people', have: 150, need: 150 }]);
    expect(goalsMet(s)).toBe(true);
  });

  it('asks the Estuary for people and for money earned by trade', () => {
    const s = createLevel('estuary');
    people(s, 20);
    expect(line(s, 'people')).toEqual({ id: 'people', have: 300, need: 300 });
    expect(goalsMet(s)).toBe(false);
    s.tradeIncome = line(s, 'trade').need;
    expect(goalsMet(s)).toBe(true);
  });

  it('asks the Dry Plain for people living in mansions or better', () => {
    const s = createLevel('plain');
    const hs = people(s, 17);
    for (const h of hs.slice(0, 4)) h.level = 5; // town houses do not count
    expect(line(s, 'homes').have).toBe(0);
    for (const h of hs.slice(4, 8)) h.level = 6;
    for (const h of hs.slice(8, 11)) h.level = 7;
    expect(line(s, 'homes')).toEqual({ id: 'homes', have: 105, need: 100, level: 6 });
    expect(goalsMet(s)).toBe(true);
  });

  it('asks the Mountain Hold for people and raiders cut down', () => {
    const s = createLevel('mountain');
    people(s, 17);
    expect(goalsMet(s)).toBe(false);
    s.raidersSlain = line(s, 'raiders').need;
    expect(goalsMet(s)).toBe(true);
  });

  it('is won only when every goal is met, with the town fed and out of debt', () => {
    const s = createLevel('estuary');
    const hs = people(s, 20);
    stepMoney(s);
    expect(s.status).toBe('playing');
    s.tradeIncome = 1e5;
    s.funds = -1;
    stepMoney(s);
    expect(s.status).toBe('playing');
    s.funds = 10;
    for (const h of hs) h.food = 0;
    stepMoney(s);
    expect(s.status).toBe('playing');
    for (const h of hs) h.food = 400;
    stepMoney(s);
    expect(s.status).toBe('won');
    expect(s.wonOnce).toBe(true);
  });

  it('sends raiders as often as the level says', () => {
    for (const level of LEVELS) {
      const s = createLevel(level.id as LevelId);
      people(s, 10);
      s.tick = s.nextRaid;
      stepDefence(s);
      expect(s.raids).toBe(1);
      expect(s.nextRaid).toBe(s.tick + level.raidEvery);
    }
    expect(createLevel('valley') && LEVELS[0].raidEvery).toBe(TICKS_PER_MONTH * 18);
  });
});
