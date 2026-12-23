import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { FOOD_PER_PERSON_MONTH } from '../../src/sim/houses';
import { ROAD, TICKS_PER_MONTH, WALL } from '../../src/sim/types';

// Can Emerita be fed at 900 people and more? Its walls leave no fertile ground inside them, so the plain governor stops at about 785 food made a month against
// the 1050 or so eaten, and a quarter of the people without food. House appeal makes a house want gardens to keep its level, so the town also needs them; with
// them it eats more, and the farms must grow with it. Three things together fix it: farms and fisheries set on the open land beyond the walls (the map has room
// for 63 farm sites), a granary to every three food buildings, and one farm per 65 people with two gardens in the plan. Neither the farms nor the gardens
// are enough alone: a farm per 65 people alone leaves a quarter of the people hungry and a town that does not reach 900 for long, and gardens alone make
// 952 food a month against the 965 eaten.
// This test is about food only: it does not ask the town to win (the prosperity goal, 70, is out of reach in 25 years whether the town is fed or not).
it('emerita can be fed above 900 people: food made a month at least what its people eat, with few of them hungry', () => {
  const g = governor('emerita', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 150, early: 600, fieldsOutside: true, farmsPerGranary: 3, gardens: 2, perFarm: 65 });
  const s = g.s;
  const made = new Map<number, number>();
  let months = 0;
  let people = 0;
  // `b.food` is what a farm has ready for its cart: it grows with the crew's work and drops to 0 when a cart is loaded. Summing its rises tick by tick counts what was
  // grown (a cart emptying it does not take anything away from the sum).
  let produced = 0;
  let hungry = 0;
  let lived = 0;
  g.run(15, () => {
    const over = g.pop() >= 900;
    for (const b of s.buildings) {
      const was = made.get(b.id);
      if (over && was !== undefined && (b.kind === 'farm' || b.kind === 'pigfarm' || b.kind === 'fishery') && b.food > was) produced += b.food - was;
      made.set(b.id, b.food);
    }
    if (over && s.tick % TICKS_PER_MONTH === 0) {
      months++;
      people += g.pop();
      for (const h of s.buildings) if (h.kind === 'house' && h.level >= 1) [lived, hungry] = [lived + h.pop, hungry + (h.food <= 0 ? h.pop : 0)];
    }
    return false;
  });
  expect(months).toBeGreaterThan(60);
  expect(produced / months).toBeGreaterThanOrEqual((people / months) * FOOD_PER_PERSON_MONTH);
  expect(hungry / lived).toBeLessThan(0.13);
  // the farms set beyond the walls never take the wall line: every tile of it ends as stone, or as a gate where a road crosses it
  const open = g.cut().filter((i) => s.occ[i] !== WALL && !(s.occ[i] === ROAD && s.gates.includes(i)));
  expect(g.cut().length).toBeGreaterThan(0);
  expect(open).toEqual([]);
}, 120_000);
