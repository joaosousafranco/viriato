import { describe, expect, it } from 'vitest';
import { cursedTiles, atRiskHomes } from '../../src/render/godsShow';
import { SICK_WARN } from '../../src/sim/sickness';
import { place } from '../../src/sim/build';
import { GATE_CURSE_TICKS } from '../../src/sim/gods';
import { ROAD_Y, settled, town } from './helpers';

describe("Bandua's curse is seen on gates and walls", () => {
  function walled() {
    const s = town();
    s.funds = 1e6;
    expect(place(s, 'wall', 12, 27)).toBe(true);
    expect(place(s, 'gate', 12, ROAD_Y)).toBe(true);
    return s;
  }

  it('marks every gate and wall tile while the curse lasts, and none otherwise', () => {
    const s = walled();
    expect(cursedTiles(s)).toEqual([]);
    s.gods.bandua.until = s.tick + GATE_CURSE_TICKS;
    expect(cursedTiles(s)).toHaveLength(s.gates.length + 1);
    s.tick = s.gods.bandua.until;
    expect(cursedTiles(s)).toEqual([]);
  });
});

describe("a stricken house wears Endovelicus's pennant", () => {
  it('marks houses whose risk has come to the warning and that are not yet sick, and none that are well or already sick (those have the cloth at the door)', () => {
    const s = town();
    settled(s, 3, 7);
    const [a, b, c] = s.buildings.filter((h) => h.kind === 'house');
    a.sick = { risk: 100, until: 0 };
    b.sick = { risk: 0, until: s.tick + 100 };
    c.sick = { risk: SICK_WARN - 1, until: 0 };
    expect(atRiskHomes(s).map((h) => h.id).sort()).toEqual([a.id]);
  });
});
