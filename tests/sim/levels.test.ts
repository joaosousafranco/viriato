import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { spawnRaid, stepDefence } from '../../src/sim/defence';
import { stepMoney } from '../../src/sim/economy';
import { civById } from '../../src/sim/civs';
import { LEVELS as EVERY_LEVEL, createLevel, goalLines, goalsMet, levelById, levelOf, nextLevels, offers, rankOf, unlocked, createValley, coreOf } from '../../src/sim/levels';
import { Building, GameState, KINDS, Kind, LevelId, TICKS_PER_MONTH, MAP_SIZE, idx } from '../../src/sim/types';

/** `n` fed, lived-in houses along the entry road. */
function people(s: GameState, n: number, pop = 15, level = 3): Building[] {
  s.funds = 1e5;
  const c = coreOf(levelById(s.level));
  paint(s, 'road', Array.from({ length: 24 }, (_, i) => ({ x: c.x + i, y: c.y + 30 })));
  const out: Building[] = [];
  for (let i = 0; i < n; i++) {
    const x = c.x + 1 + (i % 22);
    const y = c.y + [29, 31, 28, 32][Math.floor(i / 22)];
    expect(place(s, 'house', x, y)).toBe(true);
    const h = buildingAt(s, x, y)!;
    h.level = level;
    h.pop = pop;
    h.food = 400;
    out.push(h);
  }
  return out;
}

/** Rome's kinds: the fish rack and the boat shed are the Norse alone. */
const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => k !== 'fishrack' && k !== 'boatshed' && k !== 'jarlshall');

/** Rome's ladder: the Norse have their own, which is tested on its own. */
const LEVELS = EVERY_LEVEL.filter((l) => l.civ === 'rome');

describe('the campaign', () => {
  it('is a ladder starting in the Valley, with a choice of peace or war on some rungs', () => {
    expect(LEVELS.map((l) => [l.id, l.step, !!l.war])).toEqual([
      ['valley', 1, false],
      ['estuary', 2, false],
      ['plain', 3, false],
      ['mountain', 3, true],
      ['mirobriga', 4, false],
      ['balsa', 5, false],
      ['vipasca', 5, true],
      ['aeminium', 6, false],
      ['bracara', 6, true],
      ['emerita', 7, false],
    ]);
  });

  it('asks more of the town at every step', () => {
    const [first, second, peace, war] = LEVELS.map((l) => l.goal);
    expect(second.people).toBeGreaterThan(first.people);
    for (const k of ['people', 'culture', 'prosperity'] as const) {
      expect(peace[k]!, k).toBeGreaterThanOrEqual(second[k]!);
      expect(war[k]!, k).toBeGreaterThanOrEqual(second[k]!);
    }
    expect(war.peace!).toBeGreaterThan(second.peace!);
    expect(peace.culture!).toBeGreaterThan(war.culture!);
  });

  it('lets a newcomer start only in the Valley, and opens each level when the one below is won', () => {
    const open = (won: LevelId[]) => LEVELS.filter((l) => unlocked(l, won)).map((l) => l.id);
    expect(open([])).toEqual(['valley']);
    expect(open(['valley'])).toEqual(['valley', 'estuary']);
    expect(open(['valley', 'estuary'])).toEqual(['valley', 'estuary', 'plain', 'mountain']);
    // either town of rung 3 opens rung 4
    expect(open(['valley', 'estuary', 'plain'])).toEqual(['valley', 'estuary', 'plain', 'mountain', 'mirobriga']);
    expect(open(['valley', 'estuary', 'mountain'])).toContain('mirobriga');
    // Balsa opens when Mirobriga is won, and not before
    expect(open(['valley', 'estuary', 'plain'])).not.toContain('balsa');
    expect(open(['valley', 'estuary', 'plain', 'mirobriga'])).toContain('balsa');
    expect(open(['valley', 'estuary', 'plain', 'mirobriga'])).toContain('vipasca');
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'balsa'])).toContain('vipasca');
  });

  it('never moves on from a level of one civilization to a level of another', () => {
    const base = LEVELS[0];
    const mk = (id: string, civ: string, step: number) => ({ ...base, id, civ, step }) as unknown as (typeof LEVELS)[number];
    const roster = [...LEVELS, mk('far1', 'far', 1), mk('far2', 'far', 2)];
    const ids = (id: string) => nextLevels(id as LevelId, roster).map((l) => l.id as string);
    expect(ids('valley')).toEqual(['estuary']);
    expect(ids('far1')).toEqual(['far2']);
    expect(ids('far2')).toEqual([]);
  });

  it('keeps each civilization on its own ladder', () => {
    const base = LEVELS[0];
    const mk = (id: string, civ: string, step: number) => ({ ...base, id, civ, step }) as unknown as (typeof LEVELS)[number];
    const roster = [...LEVELS, mk('far1', 'far', 1), mk('far2', 'far', 2)];
    // a Roman win opens nothing of another civilization, and the other way round
    expect(unlocked(roster[roster.length - 1], ['valley'] as LevelId[], roster)).toBe(false);
    expect(unlocked(roster[roster.length - 1], ['far1'] as unknown as LevelId[], roster)).toBe(true);
    expect(unlocked(levelById('estuary'), ['far1'] as unknown as LevelId[], roster)).toBe(false);
    expect(rankOf(['valley', 'far1', 'far2'] as unknown as LevelId[], 'rome', roster)).toBe(1);
    expect(rankOf(['valley', 'far1', 'far2'] as unknown as LevelId[], 'far' as 'rome', roster)).toBe(2);
  });

  it('promotes the player one rank for each step won', () => {
    expect(rankOf([], 'rome')).toBe(0);
    expect(rankOf(['valley'], 'rome')).toBe(1);
    expect(rankOf(['valley', 'estuary'], 'rome')).toBe(2);
    expect(rankOf(['valley', 'estuary', 'mountain'], 'rome')).toBe(3);
  });

  it('knows what comes after each level', () => {
    expect(nextLevels('valley').map((l) => l.id)).toEqual(['estuary']);
    expect(nextLevels('estuary').map((l) => l.id)).toEqual(['plain', 'mountain']);
    expect(nextLevels('plain').map((l) => l.id)).toEqual(['mirobriga']);
    expect(nextLevels('mountain').map((l) => l.id)).toEqual(['mirobriga']);
    expect(nextLevels('mirobriga').map((l) => l.id)).toEqual(['balsa', 'vipasca']);
    expect(nextLevels('balsa').map((l) => l.id)).toEqual(['aeminium', 'bracara']);
    expect(nextLevels('vipasca').map((l) => l.id)).toEqual(['aeminium', 'bracara']);
    expect(nextLevels('aeminium').map((l) => l.id)).toEqual(['emerita']);
    expect(nextLevels('bracara').map((l) => l.id)).toEqual(['emerita']);
    expect(nextLevels('emerita')).toEqual([]);
  });
});

describe('what each land can produce', () => {
  const missing = (id: LevelId) => kinds.filter((k) => !offers(id, k)).sort();

  it('has every building in the Valley', () => {
    expect(missing('valley')).toEqual([]);
  });

  it('offers each level its own list, and lacks what the land cannot supply', () => {
    // only what each level lacks for its land (raw yards and what they feed) or its rung; the long lists are not copied here
    const lacks: Partial<Record<LevelId, Kind[]>> = {
      estuary: ['oilpress', 'olivegrove', 'vineyard', 'winery', 'pigfarm', 'mine', 'circus', 'arch'],
      plain: ['dock', 'lumberyard', 'mine', 'smithy', 'fort'],
      mountain: ['dock', 'olivegrove', 'vineyard', 'oilpress', 'winery'],
      mirobriga: ['mine', 'circus', 'arch'],
      balsa: ['lumberyard', 'mine', 'fort', 'arch'],
      vipasca: ['dock', 'olivegrove', 'vineyard', 'arch'],
      bracara: ['olivegrove', 'circus', 'greattheatre'],
    };
    for (const [id, kinds] of Object.entries(lacks) as [LevelId, Kind[]][]) for (const k of kinds) expect(missing(id), `${id} ${k}`).toContain(k);
    for (const id of ['estuary', 'plain', 'mountain', 'mirobriga', 'balsa', 'vipasca'] as LevelId[]) for (const k of ['road', 'well', 'farm', 'house', 'prefecture', 'engineer', 'wall']) expect(missing(id), `${id} ${k}`).not.toContain(k);
    expect(missing('aeminium')).toEqual([]);
    expect(missing('emerita')).toEqual([]);
  });

  it('will not let a building be placed where the land cannot support it', () => {
    const s = createLevel('estuary');
    const { y } = coreOf(levelById('estuary'));
    expect(canPlace(s, 'vineyard', 8, y + 27)).toBe('level');
    expect(place(s, 'vineyard', 8, y + 27)).toBe(false);
    expect(s.funds).toBe(levelById('estuary').funds);
    expect(canPlace(s, 'well', 8, y + 27)).toBeNull();
  });
});

describe('Balsa', () => {
  const balsa = levelById('balsa');
  it('is the peaceful town of rung 5, asking more than Mirobriga and giving eighteen years', () => {
    const m = levelById('mirobriga').goal;
    expect(balsa.step).toBe(5);
    expect(balsa.war).toBeFalsy();
    expect(balsa.goal.people).toBeGreaterThan(m.people);
    expect(balsa.goal.culture!).toBeGreaterThan(m.culture!);
    expect(balsa.goal.prosperity!).toBeGreaterThan(m.prosperity!);
    expect(balsa.limit).toBe(18);
    expect(createLevel('balsa').deadline).toBe(TICKS_PER_MONTH * 12 * 18);
    expect(balsa.funds).toBe(5500);
  });
  it('trades with the ports of the south and the west, and can reach Hispalis by road', () => {
    expect(balsa.partners).toEqual(['gades', 'olisipo', 'myrtilis', 'corduba', 'hispalis']);
  });
});

describe('Vipasca', () => {
  const v = levelById('vipasca');
  it('is the warlike town of rung 5: early raids, often, and a ten year hold', () => {
    expect(v.step).toBe(5);
    expect(v.war).toBe(true);
    expect(v.goal.years).toBe(10);
    expect(v.goal.peace!).toBeGreaterThan(levelById('mountain').goal.peace!);
    expect(v.firstRaid).toBe(TICKS_PER_MONTH * 12);
    expect(v.raidEvery).toBe(TICKS_PER_MONTH * 10);
    expect(v.raidFrom).toEqual(['east']);
    expect(v.funds).toBe(5000);
  });
  it('sends every band in from the east edge', () => {
    const s = createLevel('vipasca');
    for (let i = 0; i < 10; i++) {
      s.raids = i;
      s.raiders = [];
      spawnRaid(s, 2);
      expect(Math.round(s.raiders[0].x)).toBe(MAP_SIZE - 1);
    }
  });
});

describe('difficulty', () => {
  it('is normal unless asked otherwise', () => {
    expect(createLevel('estuary').difficulty).toBe('normal');
    expect(createLevel('estuary').funds).toBe(levelById('estuary').funds);
  });

  it('gives more money on gentle and less on hard', () => {
    const base = levelById('estuary').funds;
    expect(createLevel('estuary', 'gentle').funds).toBeGreaterThan(base);
    expect(createLevel('estuary', 'hard').funds).toBeLessThan(base);
  });

  it('sends smaller bands of raiders on gentle and larger ones on hard', () => {
    const band = (difficulty: 'gentle' | 'normal' | 'hard') => {
      const s = createValley(difficulty);
      people(s, 10);
      s.tick = s.nextRaid;
      stepDefence(s);
      return s.raiders.length;
    };
    expect(band('normal')).toBe(3);
    expect(band('gentle')).toBe(2);
    expect(band('hard')).toBe(5);
  });
});

describe('goals', () => {
  it('starts a new town with the money and first raid of its level', () => {
    for (const level of LEVELS) {
      const s = createLevel(level.id);
      expect(s.level).toBe(level.id);
      expect(levelOf(s)).toBe(level);
      expect(s.funds).toBe(level.funds);
      expect(s.nextRaid).toBe(level.firstRaid);
      expect(s.status).toBe('playing');
    }
    expect(createLevel('mountain').nextRaid).toBe(TICKS_PER_MONTH * 12);
  });

  it('asks the Valley for 150 people and nothing else', () => {
    const s = createValley();
    people(s, 10);
    expect(goalLines(s)).toEqual([{ id: 'people', have: 150, need: 150 }]);
    expect(goalsMet(s)).toBe(true);
  });

  it('asks the later levels for people and for their ratings', () => {
    const s = createLevel('estuary');
    people(s, 20);
    const goal = levelById('estuary').goal;
    expect(goalLines(s).map((g) => [g.id, g.need])).toEqual([
      ['people', goal.people],
      ['culture', goal.culture],
      ['prosperity', goal.prosperity],
      ['peace', goal.peace],
      ['favour', goal.favour],
    ]);
    expect(goalsMet(s)).toBe(false);
    s.ratings = { culture: goal.culture!, prosperity: goal.prosperity!, peace: goal.peace! };
    s.favour = goal.favour!;
    expect(goalsMet(s)).toBe(true);
    s.ratings.peace--;
    expect(goalsMet(s)).toBe(false);
  });

  it('is won only when every goal is met at once, with the town fed and out of debt', () => {
    const s = createLevel('estuary');
    const hs = people(s, 20);
    stepMoney(s);
    expect(s.status).toBe('playing');
    s.ratings = { culture: 100, prosperity: 100, peace: 100 };
    s.funds = -1;
    stepMoney(s);
    expect(s.status).toBe('playing');
    s.funds = 10;
    for (const h of hs) h.food = 0;
    stepMoney(s);
    expect(s.status).toBe('playing');
    for (const h of hs) h.food = 400;
    stepMoney(s);
    expect(s.status).toBe('won');
    expect(s.wonOnce).toBe(true);
  });

  it('sends raiders as often as the level says', () => {
    for (const level of LEVELS) {
      // a town on the Valley's ground, under this level's rules for raids
      const s = createValley();
      people(s, 10);
      s.level = level.id;
      s.nextRaid = level.firstRaid;
      s.tick = s.nextRaid;
      stepDefence(s);
      expect(s.raids).toBe(1);
      expect(s.nextRaid).toBe(s.tick + level.raidEvery);
    }
    expect(levelById('valley').raidEvery).toBe(TICKS_PER_MONTH * 18);
  });
});

describe('civilizations in the campaign', () => {
  it('makes every level a Roman town', () => {
    for (const l of LEVELS) expect(createLevel(l.id).civ, l.id).toBe('rome');
  });

  it('opens only its civilization’s named first level to a newcomer', () => {
    const open = EVERY_LEVEL.filter((l) => unlocked(l, [])).map((l) => l.id);
    expect(open).toEqual(['valley', 'fjord']);
    // a made-up first rung that is not the civilization's first stays shut
    const stray = { ...levelById('valley'), id: 'estuary' as LevelId, step: 1 };
    expect(stray.id).not.toBe(civById(stray.civ).first);
    expect(unlocked(stray, [])).toBe(false);
  });
});

describe('where a level is entered and raided from', () => {
  const withLevel = (patch: Partial<(typeof LEVELS)[number]>, fn: () => void) => {
    const level = levelById('valley');
    const saved = { ...level };
    Object.assign(level, patch);
    try {
      fn();
    } finally {
      for (const k of Object.keys(patch)) delete (level as unknown as Record<string, unknown>)[k];
      Object.assign(level, saved);
    }
  };

  it('comes in from the west at the middle and is raided from north and south by default', () => {
    const s = createValley();
    expect(s.entry).toEqual({ x: 0, y: 30 });
    expect(s.occ[idx(5, 30)]).toBe(-1);
    s.raids = 0;
    for (let i = 0; i < 20; i++) {
      s.raids = i;
      s.raiders = [];
      spawnRaid(s, 1);
      expect([0, MAP_SIZE - 1]).toContain(Math.round(s.raiders[0].y));
    }
  });

  it('can come in from the north, with its road laid inwards from there', () => {
    withLevel({ entry: { x: 20, y: 0, side: 'north' } }, () => {
      const s = createValley();
      expect(s.entry).toEqual({ x: 20, y: 0 });
      for (let y = 0; y < 6; y++) expect(s.occ[idx(20, y)]).toBe(-1);
      expect(s.occ[idx(0, 30)]).toBe(0);
    });
  });

  it('can be raided from the east only', () => {
    withLevel({ raidFrom: ['east'] }, () => {
      const s = createValley();
      for (let i = 0; i < 10; i++) {
        s.raids = i;
        s.raiders = [];
        spawnRaid(s, 1);
        expect(Math.round(s.raiders[0].x)).toBe(MAP_SIZE - 1);
      }
    });
  });
});
