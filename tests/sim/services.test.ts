import { describe, expect, it } from 'vitest';
import { place } from '../../src/sim/build';
import { houseCapacity, needs } from '../../src/sim/houses';
import { Building, GameState, Kind, WalkerRole } from '../../src/sim/types';
import { beside, houses, run, town } from './helpers';

/** Keep a house supplied with everything named, tick by tick. */
function sustain(s: GameState, h: Building, keys: (keyof Building)[], ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    for (const k of keys) (h[k] as number) = 500;
    run(s, 1);
  }
}

const BASIC: (keyof Building)[] = ['water', 'food', 'shrine'];

describe('town services', () => {
  const cases: [Kind, WalkerRole, keyof Building][] = [
    ['baths', 'attendant', 'baths'],
    ['clinic', 'doctor', 'health'],
    ['school', 'teacher', 'school'],
    ['theatre', 'actor', 'fun'],
  ];
  for (const [kind, role, field] of cases) {
    it(`a staffed ${kind} sends a ${role} who serves the houses along the road`, () => {
      const s = town();
      const hs = houses(s, 4);
      for (const h of hs) {
        h.level = 3;
        h.pop = 15;
      }
      beside(s, kind, 9);
      const seen = run(s, 400, () => s.walkers.some((w) => w.role === role));
      expect(seen).toBeLessThan(400);
      run(s, 300);
      expect(hs.some((h) => (h[field] as number) > 0)).toBe(true);
    });
  }

  it('holds thirty people in a level-five house and forty at the top', () => {
    expect(houseCapacity({ level: 5 } as Building)).toBe(30);
    expect(houseCapacity({ level: 6 } as Building)).toBe(40);
  });

  it('grows a villa into a town house once it has baths and a doctor', () => {
    const s = town();
    const [h] = houses(s, 1);
    h.level = 4;
    h.pop = 10;
    sustain(s, h, BASIC, 200);
    expect(h.level).toBe(4);
    sustain(s, h, [...BASIC, 'baths', 'health'], 200);
    expect(h.level).toBe(5);
  });

  it('needs a school, a theatre and a garden nearby for the finest house', () => {
    const s = town();
    const [h] = houses(s, 1);
    h.level = 5;
    h.pop = 10;
    const all: (keyof Building)[] = [...BASIC, 'baths', 'health', 'school', 'fun'];
    sustain(s, h, all, 200);
    expect(h.level).toBe(5);
    expect(needs(s, h).garden).toBe(false);
    expect(place(s, 'garden', h.x, h.y - 2 > 0 && h.y < 30 ? h.y - 1 : h.y + 1)).toBe(true);
    expect(needs(s, h).garden).toBe(true);
    sustain(s, h, all, 200);
    expect(h.level).toBe(6);
  });

  it('shrinks a town house that loses its baths and puts the extra people on the road', () => {
    const s = town();
    const [h] = houses(s, 1);
    h.level = 5;
    h.pop = 30;
    sustain(s, h, BASIC, 400);
    expect(h.level).toBe(4);
    expect(h.pop).toBe(22);
  });
});
