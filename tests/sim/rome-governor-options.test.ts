import { describe, expect, it } from 'vitest';
import { governor } from './rome-governor';
import { FOOD_PER_PERSON_MONTH } from '../../src/sim/houses';
import { MAP_SIZE, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';

// Contract of the governor's two food options (`fieldsOutside`, `farmsPerGranary`): off by default, and off they change nothing.
const EMERITA = { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 150, early: 600 };
const VIPASCA = { maxHouses: 48, passes: true, keep: ['shrine' as const], perFarm: 55 };
const FOOD = ['farm', 'pigfarm', 'fishery'];

type Opts = Parameters<typeof governor>[1];
type Gov = ReturnType<typeof governor>;

/** A short, stable string of everything the town stands on: kind and position of each building. */
const layout = (g: Gov): string =>
  g.s.buildings
    .map((b) => `${b.kind}@${b.x},${b.y}`)
    .sort()
    .join('|');
const hashOf = (text: string): string => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.split('|').length}:${h.toString(16)}`;
};

/** The ground on the town's side of the walls: what the core reaches over open land without crossing a wall tile. */
const insideWalls = (g: Gov): Set<number> => {
  const wall = new Set(g.cut());
  const seen = new Set<number>();
  const q: number[] = [];
  for (let y = g.R.y0; y <= g.R.y1; y++) for (let x = g.R.x0; x <= g.R.x1; x++) [seen.add(idx(x, y)), q.push(idx(x, y))];
  for (let h = 0; h < q.length; h++)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (q[h] % MAP_SIZE) + dx;
      const y = Math.floor(q[h] / MAP_SIZE) + dy;
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      const j = idx(x, y);
      if (!seen.has(j) && g.s.tiles[j] !== T.water && g.s.tiles[j] !== T.rock && !wall.has(j)) [seen.add(j), q.push(j)];
    }
  return seen;
};
const outsideFood = (g: Gov): number => {
  const inside = insideWalls(g);
  return g.s.buildings.filter((b) => FOOD.includes(b.kind) && !inside.has(idx(b.x, b.y))).length;
};

/** Emerita for `years`; food made and eaten a month and the share of people without food, while the town holds 900 or more. */
const measure = (opts: Opts, years = 15) => {
  const g = governor('emerita', { ...EMERITA, ...opts });
  const s = g.s;
  const made = new Map<number, number>();
  let months = 0, people = 0, produced = 0, hungry = 0, lived = 0;
  g.run(years, () => {
    const over = g.pop() >= 900;
    for (const b of s.buildings) {
      const was = made.get(b.id);
      if (over && was !== undefined && FOOD.includes(b.kind) && b.food > was) produced += b.food - was;
      made.set(b.id, b.food);
    }
    if (over && s.tick % TICKS_PER_MONTH === 0) {
      months++;
      people += g.pop();
      for (const h of s.buildings) if (h.kind === 'house' && h.level >= 1) [lived, hungry] = [lived + h.pop, hungry + (h.food <= 0 ? h.pop : 0)];
    }
    return false;
  });
  return { g, months, madePerMonth: produced / Math.max(1, months), eatenPerMonth: (people / Math.max(1, months)) * FOOD_PER_PERSON_MONTH, hungryShare: hungry / Math.max(1, lived), foods: s.buildings.filter((b) => FOOD.includes(b.kind)).length, granaries: g.count('granary'), outside: outsideFood(g) };
};

describe('governor options off: placement is what it was on origin/main', () => {
  // Hashes of the same runs with the options left out; they pin the placement, not the options' code. Written again on the 90 by 90 maps,
  // when Emerita's core moved south and Vipasca's funds rose.
  it('emerita, 6 years: same buildings in the same places', () => {
    const g = governor('emerita', EMERITA);
    g.run(6, () => false);
    expect(hashOf(layout(g))).toBe('118:a42c786e');
  }, 60_000);
  it('vipasca, 4 years: same buildings in the same places', () => {
    const g = governor('vipasca', VIPASCA);
    g.run(4, () => false);
    expect(hashOf(layout(g))).toBe('52:178443e3');
  }, 60_000);
  it('naming both options as off gives the same town as leaving them out', () => {
    const a = governor('emerita', EMERITA);
    const b = governor('emerita', { ...EMERITA, fieldsOutside: false, farmsPerGranary: 7 });
    a.run(3, () => false);
    b.run(3, () => false);
    expect(layout(b)).toBe(layout(a));
  }, 60_000);
});

describe('fieldsOutside and farmsPerGranary on Emerita over 15 years', () => {
  const off = measure({});
  const outside = measure({ fieldsOutside: true });
  const granary = measure({ farmsPerGranary: 3 });
  const both = measure({ fieldsOutside: true, farmsPerGranary: 3 });

  it('with fieldsOutside off, no food building ever stands beyond the walls', () => {
    expect(off.outside).toBe(0);
    expect(granary.outside).toBe(0);
  });
  it('with fieldsOutside on, farms and fisheries stand beyond the walls, and more food stands than without', () => {
    expect(outside.outside).toBeGreaterThan(0);
    expect(both.outside).toBeGreaterThan(0);
    expect(outside.foods).toBeGreaterThan(off.foods);
  });
  it('fieldsOutside leaves the town as it was for as long as there are inside spots (first year)', () => {
    const a = governor('emerita', EMERITA);
    const b = governor('emerita', { ...EMERITA, fieldsOutside: true });
    a.run(1, () => false);
    b.run(1, () => false);
    expect(outsideFood(b)).toBe(0);
    expect(layout(b)).toBe(layout(a));
  }, 60_000);
  it('the first food building beyond the walls comes only once the inside is in use (not before year one)', () => {
    const g = governor('emerita', { ...EMERITA, fieldsOutside: true });
    let first = -1;
    let insideThen = 0;
    g.run(4, () => {
      if (first < 0 && g.s.tick % TICKS_PER_MONTH === 0 && outsideFood(g) > 0) [first, insideThen] = [g.s.tick, g.s.buildings.filter((b) => FOOD.includes(b.kind)).length - outsideFood(g)];
      return false;
    });
    expect(first).toBeGreaterThan(TICKS_PER_MONTH * 12);
    expect(insideThen).toBeGreaterThanOrEqual(3);
  }, 60_000);
  it('farmsPerGranary 3 keeps a granary to every three food buildings; the default keeps one to seven', () => {
    expect(off.granaries).toBe(Math.ceil(off.foods / 7));
    expect(granary.granaries).toBe(Math.ceil(granary.foods / 3));
    expect(granary.granaries).toBeGreaterThan(off.granaries);
    expect(both.granaries).toBeGreaterThan(off.granaries + 1);
  });
  it('measured: without the options food made falls short of what is eaten; with both it covers it', () => {
    const row = (n: string, m: typeof off) => `${n}: made ${m.madePerMonth.toFixed(0)}/mo, eaten ${m.eatenPerMonth.toFixed(0)}/mo, hungry ${(m.hungryShare * 100).toFixed(1)}%, food ${m.foods} (${m.outside} outside), granaries ${m.granaries}`;
    console.log(`${row('off', off)}\n${row('fieldsOutside', outside)}\n${row('farmsPerGranary 3', granary)}\n${row('both', both)}`);
    expect(off.months).toBeGreaterThan(30);
    expect(off.madePerMonth).toBeLessThan(off.eatenPerMonth);
    expect(off.hungryShare).toBeGreaterThan(0.15);
    expect(both.madePerMonth).toBeGreaterThanOrEqual(both.eatenPerMonth);
    expect(both.hungryShare).toBeLessThan(0.15);
  });
});
