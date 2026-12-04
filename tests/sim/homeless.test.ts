import { describe, expect, it } from 'vitest';
import { demolish } from '../../src/sim/build';
import { population } from '../../src/sim/economy';
import { GameState } from '../../src/sim/types';
import { houses, run, town } from './helpers';

const homeless = (s: GameState) => s.walkers.filter((w) => w.role === 'homeless');
const onRoad = (s: GameState) => homeless(s).reduce((n, w) => n + w.cargo, 0);

/** A town whose first house holds five people and whose settlers have all arrived. */
function settled(n: number): { s: GameState; hs: ReturnType<typeof houses> } {
  const s = town();
  const hs = houses(s, n);
  hs[0].level = 1;
  hs[0].pop = 5;
  return { s, hs };
}

describe('homeless residents', () => {
  it('turns the residents of a demolished house into homeless people on the road', () => {
    const { s, hs } = settled(1);
    demolish(s, hs[0].x, hs[0].y);
    expect(homeless(s)).toHaveLength(1);
    expect(onRoad(s)).toBe(5);
  });

  it('leaves nobody behind when an empty plot is demolished', () => {
    const s = town();
    const [h] = houses(s, 1);
    demolish(s, h.x, h.y);
    expect(homeless(s)).toHaveLength(0);
  });

  it('moves them into a free house they can reach', () => {
    const { s, hs } = settled(2);
    hs[1].level = 1;
    demolish(s, hs[0].x, hs[0].y);
    s.walkers = homeless(s); // no settlers racing them for the room
    for (let i = 0; i < 400 && homeless(s).length; i++) {
      s.walkers = s.walkers.filter((w) => w.role !== 'settler');
      run(s, 1);
    }
    expect(homeless(s)).toHaveLength(0);
    expect(hs[1].pop).toBe(5);
  });

  it('splits a group across houses when one cannot take everyone', () => {
    const { s, hs } = settled(3);
    hs[1].level = 1;
    hs[1].pop = 3; // room for two
    hs[2].level = 1;
    demolish(s, hs[0].x, hs[0].y);
    for (let i = 0; i < 600 && homeless(s).length; i++) {
      s.walkers = s.walkers.filter((w) => w.role !== 'settler');
      run(s, 1);
    }
    expect(hs[1].pop).toBe(5);
    expect(hs[2].pop).toBe(3);
  });

  it('walks them out of the province when no house has room', () => {
    const { s, hs } = settled(1);
    demolish(s, hs[0].x, hs[0].y);
    expect(homeless(s)).toHaveLength(1);
    run(s, 600);
    expect(homeless(s)).toHaveLength(0);
    expect(population(s)).toBe(0);
  });

  it('takes a house built while they are on their way out', () => {
    const { s, hs } = settled(1);
    demolish(s, hs[0].x, hs[0].y);
    run(s, 10);
    const [fresh] = houses(s, 1, 20);
    for (let i = 0; i < 600 && homeless(s).length; i++) {
      s.walkers = s.walkers.filter((w) => w.role !== 'settler');
      run(s, 1);
    }
    expect(fresh.pop).toBe(5);
  });

  it('keeps new settlers from taking the room a homeless group is walking to', () => {
    const { s, hs } = settled(2);
    demolish(s, hs[0].x, hs[0].y);
    run(s, 40);
    expect(hs[1].pop + hs[1].incoming).toBeLessThanOrEqual(5);
    run(s, 600);
    expect(hs[1].pop).toBe(5);
  });
});

describe('settlers', () => {
  it('keep coming to any house with room, however short of food the town is', () => {
    const s = town();
    const hs = houses(s, 12);
    hs.slice(0, 8).forEach((h, i) => {
      h.level = 3;
      h.pop = 15;
      h.food = i < 3 ? 50 : 0; // 45 of 120 fed: under half
    });
    for (let i = 0; i < 400; i++) {
      hs.slice(0, 3).forEach((h) => (h.food = 50));
      run(s, 1);
    }
    expect(hs.slice(8).reduce((n, h) => n + h.pop, 0)).toBeGreaterThan(0);
  });
});
