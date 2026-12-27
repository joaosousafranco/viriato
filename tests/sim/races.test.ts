import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { COLOURS, RACE_COST, RACE_MONTHS, RACE_REACH, RACE_TICKS, canHoldRace, chooseColour, holdRace, noRaces, stepRaces } from '../../src/sim/races';
import { GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, town } from './helpers';

/** A lived-in house put down where the test wants it. */
const house = (s: GameState, x: number, y: number) => Object.assign(beside(s, 'house', 7), { x, y, level: 3, pop: 5 });

function rome() {
  const s = town();
  s.funds = 1000;
  s.favour = 50;
  const circus = beside(s, 'circus', 20);
  circus.staffed = true;
  return { s, circus };
}
const finish = (s: GameState): void => {
  s.tick = s.raceDays.until;
  stepRaces(s);
};
const run = (s: GameState, year: number): void => {
  s.tick = year * 12 * TICKS_PER_MONTH + 1;
  expect(holdRace(s)).toBe(true);
  finish(s);
};

describe('race days', () => {
  it('cost money, once a year, and need a crewed circus', () => {
    const { s, circus } = rome();
    circus.staffed = false;
    expect(canHoldRace(s)).toBe('circus');
    circus.staffed = true;
    s.funds = RACE_COST - 1;
    expect(canHoldRace(s)).toBe('money');
    s.funds = 1000;
    s.tick = 5;
    expect(holdRace(s)).toBe(true);
    expect(s.funds).toBe(1000 - RACE_COST);
    expect(s.raceDays.until).toBe(5 + RACE_TICKS);
    expect(canHoldRace(s)).toBe('running');
    finish(s);
    expect(canHoldRace(s)).toBe('year');
    s.tick = 5 + 12 * TICKS_PER_MONTH;
    expect(canHoldRace(s)).toBeNull();
  });

  it('are Roman: the Norse hold none', () => {
    const { s } = rome();
    s.civ = 'norse';
    expect(canHoldRace(s)).toBe('civ');
  });

  it('give the houses in reach their races for half a year and please Viriato, more when the town colour wins', () => {
    const { s, circus } = rome();
    const near = house(s, circus.x + 6, circus.y);
    const far = house(s, circus.x + 5 + RACE_REACH + 2, circus.y);
    s.tick = 5;
    holdRace(s);
    expect(near.races).toBe(0);
    finish(s);
    expect(near.races).toBe(RACE_MONTHS * TICKS_PER_MONTH);
    expect(far.races).toBe(0);
    expect(s.favour).toBe(51);
    const winner = s.raceDays.won!.colour;
    s.favour = 50;
    s.tick = 5 + 12 * TICKS_PER_MONTH;
    s.raceDays = { ...noRaces(), favourite: null };
    s.tick = 5;
    chooseColour(s, winner);
    holdRace(s);
    finish(s);
    expect(s.favour).toBe(52);
    expect(s.news).toContain('raceWon');
  });

  it('keep a champion driver with a record who retires after eight starts, the same every time', () => {
    const history = () => {
      const { s } = rome();
      const seen: string[] = [];
      for (let year = 1; year <= 20; year++) {
        s.funds = 1000;
        run(s, year);
        const c = s.raceDays.champion;
        if (c) {
          expect(c.starts).toBeLessThan(8);
          expect(c.wins).toBeLessThanOrEqual(c.starts);
          expect(COLOURS).toContain(c.colour);
        }
        seen.push(`${s.raceDays.won!.name}:${s.raceDays.won!.colour}:${c?.wins}/${c?.starts}`);
      }
      return seen;
    };
    const a = history();
    expect(a).toEqual(history());
    expect(new Set(a.map((w) => w.split(':')[0])).size).toBeGreaterThan(1);
  });

  it('survive a save, and a save from before race days has none', () => {
    const { s } = rome();
    s.tick = 5;
    holdRace(s);
    const reload = (): GameState => {
      const box = new Map<string, string>();
      const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as Store;
      saveGame(s, store);
      const r = loadGame(s.level, store);
      if (!r.ok) throw new Error(r.reason);
      return r.state;
    };
    expect(reload().raceDays).toEqual(s.raceDays);
    delete (s as { raceDays?: unknown }).raceDays;
    expect(reload().raceDays).toEqual(noRaces());
  });
});

describe('race histories', () => {
  it('differ from one town to another, and are the same each time in one', () => {
    const history = (level: GameState['level']) => {
      const { s } = rome();
      s.level = level;
      return Array.from({ length: 12 }, (_, i) => {
        s.funds = 1000;
        run(s, i + 1);
        return `${s.raceDays.won!.name}:${s.raceDays.won!.colour}`;
      }).join(' ');
    };
    expect(history('emerita')).toBe(history('emerita'));
    expect(history('emerita')).not.toBe(history('valley'));
  });
});

describe('a damaged save’s race days', () => {
  const load = (raceDays: unknown) => {
    const { s } = rome();
    const box = new Map<string, string>();
    const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as Store;
    saveGame({ ...s, raceDays: raceDays as GameState['raceDays'] }, store);
    const r = loadGame(s.level, store);
    if (!r.ok) throw new Error(r.reason);
    return r.state.raceDays;
  };
  const good = { last: 5, until: 0, favourite: 'red', champion: { name: 2, colour: 'blue', wins: 1, starts: 3 }, won: { name: 11, colour: 'green' } };

  it('keeps what is sound', () => {
    expect(load(good)).toEqual(good);
  });
  it.each(['mauve', 'constructor', 7])('forgets a colour %s', (colour) => {
    const r = load({ ...good, favourite: colour, champion: { ...good.champion, colour }, won: { name: 1, colour } });
    expect([r.favourite, r.champion, r.won]).toEqual([null, null, null]);
  });
  it.each([-1, 12, 1.5, 'Scorpus', null])('forgets a driver numbered %s', (name) => {
    const r = load({ ...good, champion: { ...good.champion, name }, won: { name, colour: 'red' } });
    expect([r.champion, r.won]).toEqual([null, null]);
  });
  it('forgets a record that is not numbers, and mends the ticks', () => {
    expect(load({ ...good, champion: { name: 1, colour: 'red', wins: 'x' }, last: 'y', until: null })).toMatchObject({ champion: null, last: -1, until: 0 });
    expect(load('nonsense')).toEqual(noRaces());
  });
});
