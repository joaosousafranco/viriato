import { describe, expect, it } from 'vitest';
import { PARTNERS } from '../src/sim/partners';
import { S, placeText } from '../src/ui/strings';
import { LEVELS, createLevel, createValley } from '../src/sim/levels';
import { Box, FINGER_PX, MAP_H, MAP_W, OFF_MAP, PinSpec, SITES, TOWNS, at, pinAt, pinsOf, placeLabels, regionOf, townSpot } from '../src/ui/worldmap';

describe('the world map', () => {
  it('places and names every town it can trade with', () => {
    for (const p of PARTNERS) {
      expect(TOWNS[p.id], p.id).toBeDefined();
      expect(placeText(p.id).name, p.id).toBeTruthy();
    }
  });
  it('draws the North for the Fjord and Lusitania for the Valley', () => {
    expect(regionOf('fjord')).toBe('north');
    expect(regionOf('valley')).toBe('lusitania');
    expect(regionOf('palatium')).toBe('italia');
    for (const l of LEVELS) expect(regionOf(l.id), l.id).toBe(l.region ?? (l.civ === 'norse' ? 'north' : l.civ === 'italia' ? 'italia' : 'lusitania'));
  });
  it('puts every partner of every level on its level\'s map, or at its edge', () => {
    const onMap = (p: [number, number]) => p[0] > 0 && p[0] < 111 && p[1] > 0 && p[1] < 140;
    for (const l of LEVELS) {
      const region = regionOf(l.id);
      const north = region === 'north';
      expect(onMap(at(...SITES[l.id])), `${l.id} site`).toBe(true);
      for (const id of l.partners) {
        if (region === 'west') {
          // across the ocean: each town stands where it is, or off the east edge
          expect(onMap(at(...townSpot(id, region).at)), `${l.id}: ${id}`).toBe(true);
          continue;
        }
        const [lon, lat] = TOWNS[id];
        if (OFF_MAP[id]) continue;
        // the North's towns lie above lat 50, Lusitania's below it
        expect(lat > 50, `${l.id}: ${id} is on the ${north ? 'northern' : 'Lusitanian'} map`).toBe(north);
        expect(onMap(at(lon, lat)), `${l.id}: ${id}`).toBe(true);
      }
    }
  });
  it('names a Norse town and an al-Andalus town in their own words', () => {
    expect(S.world.ofCiv(S.civs.norse.adjective)).toBe('A Norse town.');
    expect(S.world.ofAndalus).toBe('A town of al-Andalus.');
  });
  it('shows Ostia as an arrow at the east edge, and Hispalis in the south of Hispania', () => {
    expect(OFF_MAP.ostia).toBe(true);
    expect(Object.keys(OFF_MAP)).toEqual(['ostia', 'aldeigja_p']);
    expect(TOWNS.ostia[0]).toBeGreaterThan(-4.8);
    expect(TOWNS.hispalis).toEqual([-5.99, 37.39]);
  });
});

describe('the pins of the world map', () => {
  const cross = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const mark = (p: PinSpec): Box => {
    const [x, y] = at(...p.at);
    return { x0: x - 3.4, x1: x + 3.4, y0: y - 3.4, y1: y + 3.4 };
  };
  const sets: [string, PinSpec[]][] = [
    ...LEVELS.map((l): [string, PinSpec[]] => [`${l.id}'s trade map`, pinsOf(createLevel(l.id))]),
    ['rung 5 choice', pinsOf(createLevel('mirobriga'), ['balsa', 'vipasca'])],
    ['rung 6 choice', pinsOf(createLevel('balsa'), ['aeminium', 'bracara'])],
    ['rung 3 choice', pinsOf(createLevel('estuary'), ['plain', 'mountain'])],
    ['Italia rung 2 choice', pinsOf(createLevel('palatium'), ['tusculum', 'veii'])],
    ['Italia rung 3 choice', pinsOf(createLevel('tusculum'), ['capua', 'bovianum'])],
    ['Italia rung 5 choice', pinsOf(createLevel('tarentum'), ['syracusae', 'canusium'])],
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
  // the narrowest the map is drawn is a phone's width less the card's padding; a finger's reach in map units follows
  it.each([300, 360, 600])('on every map at %ipx wide a finger within 44px of a pin chooses it, and the nearest pin wins', (px) => {
    const reach = FINGER_PX / (px / MAP_W);
    for (const [name, pins] of sets) {
      const spots = pins.map((p) => at(...p.at));
      pins.forEach((p, i) => {
        const [x, y] = spots[i];
        expect(pinAt(pins, x, y, reach), `${name}: ${p.id} on its mark`).toBe(p.id);
        // a tap a little under the finger's reach, in each direction, goes to this pin unless a neighbour is nearer
        for (let a = 0; a < 8; a++) {
          const [tx, ty] = [x + Math.cos((a * Math.PI) / 4) * reach * 0.9, y + Math.sin((a * Math.PI) / 4) * reach * 0.9];
          const nearest = pins.reduce((b, q, j) => (Math.hypot(spots[j][0] - tx, spots[j][1] - ty) < Math.hypot(spots[b][0] - tx, spots[b][1] - ty) ? j : b), 0);
          expect(pinAt(pins, tx, ty, reach), `${name}: tap ${a} by ${p.id}`).toBe(Math.hypot(spots[nearest][0] - tx, spots[nearest][1] - ty) <= reach ? pins[nearest].id : null);
        }
      });
    }
  });
  it('lets a tap beyond a finger of every pin choose nothing', () => {
    const pins = pinsOf(createValley());
    expect(pinAt(pins, 0, 0, 5)).toBeNull();
  });
  it.each(sets)('on %s no two marks sit on top of each other', (_, pins) => {
    const spots = pins.map((p) => at(...p.at));
    spots.forEach((a, i) => spots.forEach((b, j) => j > i && expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${pins[i].id} and ${pins[j].id}`).toBeGreaterThanOrEqual(5)));
  });
});

describe('the map of Italy', () => {
  it('leaves the maps of Lusitania and the North exactly where they were', () => {
    expect(at(-9.14, 38.72)).toEqual([(-9.14 + 9.9) * 19.5, (41.6 - 38.72) * 25]);
    expect(at(-4.5, 36.3)).toEqual([(-4.5 + 9.9) * 19.5, (41.6 - 36.3) * 25]);
    expect(at(10.3, 59.1)).toEqual([(10.3 + 10) * 3.7, (62 - 59.1) * 14]);
  });
  it('puts every Italian town and site on the Italian map, inside its bounds', () => {
    for (const id of ['praeneste', 'cumae', 'brundisium', 'ariminum', 'massilia', 'carthago'] as const) {
      const [x, y] = at(...TOWNS[id]);
      expect(x, id).toBeGreaterThan(0);
      expect(x, id).toBeLessThan(MAP_W);
      expect(y, id).toBeGreaterThan(0);
      expect(y, id).toBeLessThan(MAP_H);
    }
    for (const l of LEVELS.filter((x) => x.civ === 'italia')) expect(regionOf(l.id), l.id).toBe('italia');
  });
});
