import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { paint, place } from '../../src/sim/build';
import { CIVS, civById, playableCivs } from '../../src/sim/civs';
import { raidersOf } from '../../src/sim/defence';
import { LEVELS, createLevel, offers, unlocked, coreOf, levelById } from '../../src/sim/levels';
import { PARTNERS } from '../../src/sim/partners';
import { partnersOf } from '../../src/sim/trade';
import { GameState, KINDS, Kind, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { CATEGORIES } from '../../src/ui/categories';
import { S, textOf } from '../../src/ui/strings';
import oldSave from '../fixtures/save-before-groundwork.json';
import { run } from './helpers';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const norseLevels = LEVELS.filter((l) => l.civ === 'norse');
const romanLevels = LEVELS.filter((l) => l.civ === 'rome');

describe('slice 2 (a): the Fjord build menu', () => {
  const offered = (Object.keys(KINDS) as Kind[]).filter((k) => offers('fjord', k));
  /** Words that only Rome has: a Norse name must never be one of these. */
  const ROMAN_WORDS = /prefect|forum|curia|aqueduct|amphitheat|circus|triumphal|thermae|baths\b|clinic|engineer|granary|wheat|shrine|temple|barber|statue|theatre|library|school|plaza|tradepost|pig farm|wharf|iron mine|timber yard/i;
  /** Kinds whose plain name is the same in both tongues. */
  const SHARED = ['road', 'roadblock', 'bridge', 'house', 'well', 'market', 'smithy', 'gate', 'wall', 'tradepost', 'tower', 'jarlshall'];

  it('offers something, and nothing that is Roman only', () => {
    expect(offered.length).toBeGreaterThan(25);
    for (const k of ['aqueduct', 'reservoir', 'fountain', 'orchard', 'cryptoporticus'] as Kind[]) if (k in KINDS) expect(offered, k).not.toContain(k);
    for (const k of offered) expect(civById('norse').kinds, k).toContain(k);
  });
  it('every offered kind has a Norse name, and the Roman-flavoured ones are renamed', () => {
    const norse = textOf('norse').tools;
    const rome = textOf('rome').tools;
    const unnamed = offered.filter((k) => !norse[k]);
    const copied = offered.filter((k) => !SHARED.includes(k) && norse[k] === rome[k]);
    const roman = offered.filter((k) => ROMAN_WORDS.test(norse[k]));
    expect({ unnamed, copied, roman }).toEqual({ unnamed: [], copied: [], roman: [] });
  });
  it('every offered kind costs silver: a positive price, said in the Norse money word', () => {
    for (const k of offered) expect(KINDS[k].cost, k).toBeGreaterThan(0);
    expect(textOf('norse').currency).toBe('Silver');
    expect(S.gods.cost(textOf('norse'), 100, 0)).toBe('100 silver');
    expect(S.gods.cost(textOf('norse'), 100, 0)).not.toMatch(/denari/i);
  });
  it('every tool of the build menu that the Fjord offers has a name, help and a place', () => {
    const t = textOf('norse');
    const menu = CATEGORIES.flatMap((c) => c.tools).filter((n) => n === 'clear' || n === 'demolish' || offers('fjord', n));
    expect(menu.length).toBeGreaterThan(25);
    for (const n of menu) {
      expect(t.tools[n], n).toBeTruthy();
      expect(t.help[n], n).toBeTruthy();
    }
  });
});

describe('slice 2 (b): nobody Roman reaches a Norse town', () => {
  it('every Norse level has only Norse or al-Andalus raiders, and no Roman partner', () => {
    expect(norseLevels.length).toBeGreaterThan(0);
    for (const l of norseLevels) {
      expect(raidersOf(l), l.id).toEqual(l.raiders?.includes('andalus') ? ['andalus'] : ['norse']);
      for (const id of l.partners) expect(PARTNERS.find((p) => p.id === id)?.civ, `${l.id} partner ${id}`).not.toBe('rome');
    }
  });
  it('raidersOf(fjord) is exactly the Norse, even if a level names Rome as a raider', () => {
    const fjord = LEVELS.find((l) => l.id === 'fjord')!;
    expect(raidersOf(fjord)).toEqual(['norse']);
    expect(raidersOf({ ...fjord, raiders: ['rome'] })).not.toContain('rome');
    expect(raidersOf({ ...fjord, raiders: ['rome', 'norse'] })).not.toContain('rome');
  });
  it('a new Fjord town trades with Norse towns only', () => {
    const p = partnersOf(createLevel('fjord'));
    expect(p.length).toBeGreaterThan(0);
    expect(p.every((x) => x.civ === 'norse')).toBe(true);
  });
});

describe('slice 2 (c): saves keep their civilization', () => {
  it('a Norse save round-trips as Norse with its funds, tick and buildings', () => {
    const s = createLevel('fjord');
    paint(s, 'road', Array.from({ length: 12 }, (_, i) => ({ x: 6 + i, y: 30 })));
    place(s, 'house', 8, 28);
    s.funds = 777;
    run(s, 50);
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.civ).toBe('norse');
      expect(r.state.funds).toBe(s.funds);
      expect(r.state.tick).toBe(s.tick);
      expect(r.state).toEqual(s);
    }
  });
  it('a Norse save does not turn up in a Roman slot, and a Roman save not in the Fjord slot', () => {
    const store = memory();
    saveGame(createLevel('fjord'), store);
    expect(loadGame('valley', store).ok).toBe(false);
    const rome = memory();
    saveGame(createLevel('valley'), rome);
    expect(loadGame('fjord', rome).ok).toBe(false);
  });
  it('every Roman level still round-trips as Roman', () => {
    for (const l of romanLevels) {
      const store = memory();
      saveGame(createLevel(l.id), store);
      const r = loadGame(l.id, store);
      expect(r.ok && r.state.civ, l.id).toBe('rome');
    }
  });
  it('the old Rome save fixture loads as Rome with its land and buildings unchanged', () => {
    const store: Store = { getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} };
    const level = (oldSave as { level: string }).level;
    const r = loadGame(level as never, store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const old = oldSave as unknown as GameState;
      expect(r.state.civ).toBe('rome');
      // the old 60 by 60 land, tile for tile, inside the larger map
      const core = coreOf(levelById(level as never));
      expect(old.tiles.map((_, i) => r.state.tiles[idx((i % 60) + core.x, Math.floor(i / 60) + core.y)])).toEqual(old.tiles);
      expect(r.state.buildings.map((b) => b.kind)).toEqual(old.buildings.map((b) => b.kind));
      expect(r.state.funds).toBe(old.funds);
      expect(r.state.tick).toBe(old.tick);
    }
  });
});

describe('slice 2 (d): where a new game may start', () => {
  it('with no wins, only the Fjord is open to the Norse and only the Valley to Rome', () => {
    for (const [civ, first] of [['norse', 'fjord'], ['rome', 'valley']] as const)
      expect(LEVELS.filter((l) => l.civ === civ && unlocked(l, [])).map((l) => l.id), civ).toEqual([first]);
  });
  it('the Valley is the only Roman start, and al-Andalus cannot be started', () => {
    expect(civById('rome').first).toBe('valley');
    expect(playableCivs().map((c) => c.id)).toEqual(['rome', 'italia', 'norse']);
    expect(CIVS.find((c) => c.id === 'andalus')!.first).toBeNull();
    expect(LEVELS.filter((l) => l.civ === 'andalus' && unlocked(l, []))).toEqual([]);
  });
  it('winning the Valley opens no Norse level, and winning the Fjord opens no Roman one', () => {
    expect(norseLevels.filter((l) => l.step > 1 && unlocked(l, ['valley']))).toEqual([]);
    expect(romanLevels.filter((l) => l.step > 1 && unlocked(l, ['fjord']))).toEqual([]);
  });
});

describe('slice 2 (e): the remedy rule, by every risk line on a card', () => {
  const t = textOf('norse');
  /** Each risk line that can be shown red, with the kinds that answer it. A new `...High` line must be added here or the test fails. */
  const RISKS: Record<string, { line: string; remedies: Kind[] }> = {
    fireHigh: { line: S.info.fireHigh(t), remedies: ['prefecture'] },
    wearHigh: { line: S.info.wearHigh(t), remedies: ['engineer'] },
    sickHigh: { line: S.info.sickHigh(t), remedies: ['clinic', 'baths'] },
  };
  it('no red risk line is left out of this check', () => {
    const lines = Object.keys(S.info).filter((k) => /High$/.test(k));
    expect(lines.sort()).toEqual(Object.keys(RISKS).sort());
  });
  it('every remedy is on offer on every Norse level, and every risk line names it in Norse words', () => {
    for (const [name, { line, remedies }] of Object.entries(RISKS)) {
      for (const k of remedies) {
        for (const l of norseLevels) expect(offers(l.id, k), `${name}: ${k} on ${l.id}`).toBe(true);
        expect(line.toLowerCase(), `${name} names ${k}`).toContain(t.tools[k].toLowerCase().replace(/^(a |an )/, '').replace("'s hall", ''));
      }
    }
  });
  it('the Norse risk lines hold no Roman word', () => {
    for (const { line } of Object.values(RISKS)) expect(line).not.toMatch(/prefect|engineer|clinic|baths\b|denari|doctor/i);
    expect(S.info.burning(t)).not.toMatch(/prefect/i);
  });
  it('the remedy kinds cost no more than the Fjord starts with, so they can be built at once', () => {
    const funds = createLevel('fjord').funds;
    for (const { remedies } of Object.values(RISKS)) for (const k of remedies) expect(KINDS[k].cost, k).toBeLessThanOrEqual(funds);
  });
});

describe('slice 2 (f): the same Fjord run twice is the same', () => {
  const play = (): GameState => {
    const s = createLevel('fjord');
    paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: 6 + i, y: 30 })));
    for (let i = 0; i < 6; i++) place(s, 'house', 7 + i * 2, 28);
    for (const [k, x] of [['well', 9], ['prefecture', 20], ['market', 23], ['baths', 14]] as [Kind, number][]) place(s, k, x, 31);
    run(s, TICKS_PER_MONTH * 18);
    return s;
  };
  it('ends in an equal state, and one that actually moved on', () => {
    const a = play();
    const b = play();
    expect(a.tick).toBe(TICKS_PER_MONTH * 18);
    expect(a.buildings.length).toBeGreaterThan(3);
    expect(a.civ).toBe('norse');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
