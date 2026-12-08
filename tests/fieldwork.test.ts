import { describe, expect, it } from 'vitest';
import { fieldWorkers } from '../src/render/fieldwork';
import { place, buildingAt } from '../src/sim/build';
import { createLevel1 } from '../src/sim/levels';
import { KINDS, T, idx } from '../src/sim/types';

function farmTown() {
  const s = createLevel1();
  for (let y = 20; y < 23; y++) for (let x = 20; x < 23; x++) s.tiles[idx(x, y)] = T.fertile;
  place(s, 'farm', 20, 20);
  const farm = buildingAt(s, 20, 20)!;
  return { s, farm };
}

describe('workers in the fields', () => {
  it('nobody is out when the farm has no hands', () => {
    const { s } = farmTown();
    expect(fieldWorkers(s, 0, () => 0)).toEqual([]);
  });

  it('more hands on the farm put more people in the field, up to three', () => {
    const { s, farm } = farmTown();
    farm.staffed = true;
    farm.workers = 1;
    expect(fieldWorkers(s, 0, () => 0).length).toBe(1);
    farm.workers = KINDS.farm.workers;
    expect(fieldWorkers(s, 0, () => 0).length).toBe(3);
  });

  it('they keep inside the farm whichever way it faces, and they move', () => {
    const { s, farm } = farmTown();
    farm.staffed = true;
    farm.workers = KINDS.farm.workers;
    for (const turns of [0, 1, 2, 3]) {
      const seen = new Set<string>();
      for (let t = 0; t < 4000; t += 7) {
        for (const w of fieldWorkers(s, t, () => turns)) {
          expect(w.x).toBeGreaterThan(20);
          expect(w.x).toBeLessThan(23);
          expect(w.z).toBeGreaterThan(20);
          expect(w.z).toBeLessThan(23);
          seen.add(`${w.id}:${w.x.toFixed(1)}:${w.z.toFixed(1)}`);
        }
      }
      expect(seen.size).toBeGreaterThan(30);
    }
  });

  it('any staffed building has someone of its trade busy at the front, and an idle one has nobody', () => {
    const { s } = farmTown();
    place(s, 'pottery', 30, 20);
    place(s, 'prefecture', 34, 20);
    const pottery = buildingAt(s, 30, 20)!;
    const prefecture = buildingAt(s, 34, 20)!;
    expect(fieldWorkers(s, 0, () => 0)).toEqual([]);
    pottery.staffed = prefecture.staffed = true;
    pottery.workers = KINDS.pottery.workers;
    prefecture.workers = KINDS.prefecture.workers;
    for (const turns of [0, 1, 2, 3])
      for (let t = 0; t < 2000; t += 13) {
        const hands = fieldWorkers(s, t, () => turns);
        expect(hands.map((h) => h.role).sort()).toEqual(['porter', 'porter', 'prefect']);
        for (const h of hands.filter((x) => x.role === 'porter')) {
          expect(h.x).toBeGreaterThan(30);
          expect(h.x).toBeLessThan(32);
          expect(h.z).toBeGreaterThan(20);
          expect(h.z).toBeLessThan(22);
        }
      }
  });

  it('a burning farm sends its people out of the field', () => {
    const { s, farm } = farmTown();
    farm.staffed = true;
    farm.workers = 3;
    farm.burn = 100;
    expect(fieldWorkers(s, 0, () => 0)).toEqual([]);
  });
});
