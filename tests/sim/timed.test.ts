import { describe, expect, it } from 'vitest';
import { createLevel, goalLines, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { GameState, LevelId, TICKS_PER_MONTH } from '../../src/sim/types';
import { houses, settled, town } from './helpers';

const year = TICKS_PER_MONTH * 12;

/** A step taken with the clock set just before a tick. */
const reach = (s: GameState, tick: number): void => {
  s.tick = tick - 1;
  step(s);
};

const empty = (level: LevelId): GameState => {
  const s = createLevel(level);
  s.nextRaid = 1e9;
  s.nextRequest = 1e9;
  return s;
};

describe('a time limit', () => {
  it('is set on the Dry Plain and on no other level', () => {
    expect(createLevel('plain').deadline).toBe(15 * year);
    for (const id of ['valley', 'estuary', 'mountain'] as const) expect(createLevel(id).deadline).toBe(0);
  });

  it('is warned of at three years and at one', () => {
    const s = empty('plain');
    reach(s, s.deadline - 3 * year);
    expect(s.news).toContain('threeYears');
    s.news = [];
    reach(s, s.deadline - year);
    expect(s.news).toContain('oneYear');
  });

  it('loses the town if the goals are not met when it ends', () => {
    const s = empty('plain');
    reach(s, s.deadline - 1);
    expect(s.status).toBe('playing');
    step(s);
    expect(s.status).toBe('lost');
  });

  it('is over for a town that has already won', () => {
    const s = empty('plain');
    s.wonOnce = true;
    reach(s, s.deadline - year);
    expect(s.news).toEqual([]);
    reach(s, s.deadline);
    expect(s.status).toBe('playing');
  });
});

describe('holding out', () => {
  it('is a goal of the Mountain Hold, counted in years', () => {
    const s = empty('mountain');
    expect(levelById('mountain').goal.years).toBe(8);
    s.tick = 3 * year + 5;
    expect(goalLines(s).find((g) => g.id === 'years')).toEqual({ id: 'years', have: 3, need: 8 });
    s.tick = 20 * year;
    expect(goalLines(s).find((g) => g.id === 'years')).toEqual({ id: 'years', have: 8, need: 8 });
  });

  it('is told when it is done', () => {
    const s = empty('mountain');
    reach(s, 8 * year);
    expect(s.news).toContain('heldOut');
  });

  it('is not asked of the Valley', () => {
    const s = town();
    houses(s, 4);
    settled(s, 4);
    expect(goalLines(s).some((g) => g.id === 'years')).toBe(false);
  });
});
