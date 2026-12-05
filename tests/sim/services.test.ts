import { describe, expect, it } from 'vitest';
import { place } from '../../src/sim/build';
import { houseCapacity, needs } from '../../src/sim/houses';
import { Building, GameState, Kind, WalkerRole } from '../../src/sim/types';
import { beside, houses, reservoir, run, town } from './helpers';

/** Keep a house supplied with everything named, tick by tick. */
function sustain(s: GameState, h: Building, keys: (keyof Building)[], ticks: number, goods = true): void {
  for (let i = 0; i < ticks; i++) {
    h.goods = goods ? { pots: 5, oil: 5, furniture: 5, wine: 5 } : {};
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
    ['amphitheatre', 'gladiator', 'games'],
    ['library', 'librarian', 'books'],
    ['barber', 'barber', 'groom'],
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
      if (kind === 'baths') reservoir(s, 9, 22);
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
    // not without pots to cook and store in
    sustain(s, h, [...BASIC, 'baths', 'health'], 200, false);
    expect(h.level).toBe(4);
    sustain(s, h, [...BASIC, 'baths', 'health'], 200);
    expect(h.level).toBe(5);
  });

  it('needs a school, a theatre and pleasant surroundings for a mansion', () => {
    const s = town();
    const [h] = houses(s, 1);
    h.level = 5;
    h.pop = 10;
    const all: (keyof Building)[] = [...BASIC, 'baths', 'health', 'school', 'fun'];
    sustain(s, h, all, 200);
    expect(h.level).toBe(5);
    expect(needs(s, h).appeal).toBe(0);
    expect(place(s, 'garden', h.x, h.y < 30 ? h.y - 1 : h.y + 1)).toBe(true);
    expect(needs(s, h).appeal).toBe(2);
    sustain(s, h, all, 200);
    expect(h.level).toBe(6);
  });

  it('adds up statues, plazas and gardens nearby, and loses appeal next to a granary', () => {
    const s = town();
    const [h] = houses(s, 1, 20);
    h.level = 6;
    const dy = h.y < 30 ? -1 : 1;
    place(s, 'statue', h.x, h.y + dy);
    place(s, 'plaza', h.x + 1, h.y + dy);
    place(s, 'garden', h.x - 1, h.y + dy);
    expect(needs(s, h).appeal).toBe(6);
    place(s, 'granary', h.x + 1, h.y + (dy < 0 ? -4 : 2));
    expect(needs(s, h).appeal).toBe(4);
  });

  it('grows a mansion into a great house with a barber, a library and finer surroundings', () => {
    const s = town();
    const [h] = houses(s, 1, 20);
    h.level = 6;
    h.pop = 10;
    const dy = h.y < 30 ? -1 : 1;
    place(s, 'statue', h.x, h.y + dy);
    place(s, 'garden', h.x - 1, h.y + dy);
    const six: (keyof Building)[] = [...BASIC, 'baths', 'health', 'school', 'fun'];
    sustain(s, h, [...six, 'groom', 'books'], 200);
    expect(h.level).toBe(7);
    expect(houseCapacity(h)).toBe(50);
  });

  it('crowns the ladder with a palace once there are games and grand surroundings', () => {
    const s = town();
    const [h] = houses(s, 1, 20);
    h.level = 7;
    h.pop = 10;
    const dy = h.y < 30 ? -1 : 1;
    for (const dx of [-1, 0, 1]) place(s, 'statue', h.x + dx, h.y + dy);
    const all: (keyof Building)[] = [...BASIC, 'baths', 'health', 'school', 'fun', 'groom', 'books', 'games'];
    sustain(s, h, all, 200);
    expect(h.level).toBe(7);
    sustain(s, h, [...all, 'races'], 200);
    expect(h.level).toBe(8);
    expect(houseCapacity(h)).toBe(60);
  });

  it('waters houses within six tiles of a fountain', () => {
    const s = town();
    const [h] = houses(s, 1, 20);
    h.level = 1;
    h.pop = 3;
    place(s, 'fountain', h.x + 6, h.y);
    reservoir(s, h.x + 6, 22);
    run(s, 16);
    expect(h.water).toBeGreaterThan(0);
  });

  it('sends priests out from a great temple', () => {
    const s = town();
    const hs = houses(s, 4);
    for (const h of hs) {
      h.level = 3;
      h.pop = 15;
    }
    const t = beside(s, 'temple', 9);
    run(s, 400, () => s.walkers.some((w) => w.role === 'priest' && w.home === t.id));
    expect(s.walkers.some((w) => w.role === 'priest' && w.home === t.id)).toBe(true);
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
