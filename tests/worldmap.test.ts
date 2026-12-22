import { describe, expect, it } from 'vitest';
import { PARTNERS } from '../src/sim/partners';
import { S } from '../src/ui/strings';
import { LEVELS, createLevel } from '../src/sim/levels';
import { Box, MAP_H, MAP_W, OFF_MAP, PinSpec, TOWNS, pinsOf, placeLabels } from '../src/ui/worldmap';

describe('the world map', () => {
  it('places and names every town it can trade with', () => {
    for (const p of PARTNERS) {
      expect(TOWNS[p.id], p.id).toBeDefined();
      expect(S.world.places[p.id].name, p.id).toBeTruthy();
    }
  });
  it('shows Ostia as an arrow at the east edge, and Hispalis in the south of Hispania', () => {
    expect(OFF_MAP.ostia).toBe(true);
    expect(Object.keys(OFF_MAP)).toEqual(['ostia']);
    expect(TOWNS.ostia[0]).toBeGreaterThan(-4.8);
    expect(TOWNS.hispalis).toEqual([-5.99, 37.39]);
  });
});

describe('the pins of the world map', () => {
  const cross = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const mark = (p: PinSpec): Box => {
    const [x, y] = [(p.at[0] + 9.9) * 19.5, (41.6 - p.at[1]) * 25];
    return { x0: x - 3.4, x1: x + 3.4, y0: y - 3.4, y1: y + 3.4 };
  };
  const sets: [string, PinSpec[]][] = [
    ...LEVELS.map((l): [string, PinSpec[]] => [`${l.id}'s trade map`, pinsOf(createLevel(l.id))]),
    ['rung 5 choice', pinsOf(createLevel('mirobriga'), ['balsa', 'vipasca'])],
    ['rung 6 choice', pinsOf(createLevel('balsa'), ['aeminium', 'bracara'])],
    ['rung 3 choice', pinsOf(createLevel('estuary'), ['plain', 'mountain'])],
  ];
  it.each(sets)('on %s no name covers another name or pin, none leaves the map', (_, pins) => {
    const placed = placeLabels(pins);
    pins.forEach((p, i) => {
      const a = placed.get(p.id)!;
      const m = mark(p);
      expect(m.x0 >= 0 && m.y0 >= 0 && m.x1 <= MAP_W && m.y1 <= MAP_H, `${p.id}'s mark is on the map`).toBe(true);
      expect(a.box.x0, p.id).toBeGreaterThanOrEqual(0);
      expect(a.box.x1, p.id).toBeLessThanOrEqual(MAP_W);
      expect(a.box.y0, p.id).toBeGreaterThanOrEqual(0);
      expect(a.box.y1, p.id).toBeLessThanOrEqual(MAP_H);
      pins.forEach((q, j) => {
        if (j > i) expect(cross(a.box, placed.get(q.id)!.box), `${p.id} over ${q.id}`).toBe(false);
        if (j !== i) expect(cross(a.box, mark(q)), `${p.id} over the mark of ${q.id}`).toBe(false);
      });
    });
  });
  it.each(sets)('on %s every pin has a tap circle a finger can find', (_, pins) => {
    for (const a of placeLabels(pins).values()) expect(a.hit).toBeGreaterThanOrEqual(4.5);
  });
});
