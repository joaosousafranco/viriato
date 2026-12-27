import { describe, expect, it } from 'vitest';
import { LEVELS as EVERY_LEVEL, createLevel } from '../src/sim/levels';

const LEVELS = EVERY_LEVEL.filter((l) => l.civ === 'rome');
import { MAP_H, MAP_W, PinSpec, SITES, TOWNS, pinsOf, placeLabels } from '../src/ui/worldmap';
import { S } from '../src/ui/strings';

const cross = (a: { x0: number; y0: number; x1: number; y1: number }, b: typeof a) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('the world map labels, across the whole campaign', () => {
  it('gives every one of the ten levels a site and a name', () => {
    for (const l of LEVELS) {
      expect(SITES[l.id], l.id).toBeDefined();
      expect(S.levels[l.id].name, l.id).toBeTruthy();
    }
  });

  it('hangs the names of all ten sites at once without any covering another', () => {
    const pins: PinSpec[] = LEVELS.map((l) => ({ id: l.id, at: SITES[l.id], name: S.levels[l.id].name }));
    const placed = placeLabels(pins);
    expect(placed.size).toBe(10);
    for (const a of pins)
      for (const b of pins) if (a.id < b.id) expect(cross(placed.get(a.id)!.box, placed.get(b.id)!.box), `${a.id} over ${b.id}`).toBe(false);
  });

  it('keeps every town of every level on the map, with its name and the player\'s own name in bounds', () => {
    for (const l of LEVELS) {
      const s = createLevel(l.id);
      const pins = pinsOf(s);
      expect(pins[0].id).toBe('mine');
      expect(pins.length).toBe(1 + l.partners.length + (l.hillforts?.length ?? 0));
      for (const [id, a] of placeLabels(pins)) {
        expect(a.box.x0, `${l.id}/${id}`).toBeGreaterThanOrEqual(0);
        expect(a.box.x1, `${l.id}/${id}`).toBeLessThanOrEqual(MAP_W);
        expect(a.box.y0, `${l.id}/${id}`).toBeGreaterThanOrEqual(0);
        expect(a.box.y1, `${l.id}/${id}`).toBeLessThanOrEqual(MAP_H);
      }
    }
  });

  it('is deterministic and does not mutate the pins', () => {
    const pins = pinsOf(createLevel('emerita'));
    const copy = JSON.stringify(pins);
    expect([...placeLabels(pins)]).toEqual([...placeLabels(pins)]);
    expect(JSON.stringify(pins)).toBe(copy);
  });

  it('has a town position for every partner a level names', () => {
    for (const l of LEVELS) for (const p of l.partners) expect(TOWNS[p], `${l.id}/${p}`).toBeDefined();
  });
});
