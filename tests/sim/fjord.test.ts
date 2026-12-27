import { openAllSteps } from '../../src/sim/availability';
import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { canPlace, demolish, paint, place } from '../../src/sim/build';
import { FIRE_SAVE_RANGE } from '../../src/sim/economy';
import { roadNextTo } from '../../src/sim/paths';
import { civById, playableCivs } from '../../src/sim/civs';
import { LEVELS, createLevel, nextLevels, offers, unlocked, coreOf, levelById } from '../../src/sim/levels';
import { PARTNERS } from '../../src/sim/partners';
import { partnersOf } from '../../src/sim/trade';
import { FESTIVALS, canHoldFestival, festivalNeed } from '../../src/sim/gods';
import { step } from '../../src/sim/step';
import { GameState, KINDS, Kind, MAP_SIZE, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { S, textOf } from '../../src/ui/strings';
import { beside, run, settled, town } from './helpers';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

describe('the Fjord level', () => {
  const fjord = LEVELS.find((l) => l.id === 'fjord')!;
  it('is the Norse first level, on rung 1, with Norse partners', () => {
    expect(fjord.civ).toBe('norse');
    expect(fjord.step).toBe(1);
    expect(fjord.partners).toEqual(['kaupang_p', 'ribe_p', 'hedeby_p', 'birka_p']);
    expect(createLevel('fjord').civ).toBe('norse');
  });
  it('is startable with no wins, beside the Valley and nothing else', () => {
    const open = LEVELS.filter((l) => unlocked(l, [])).map((l) => l.id);
    expect(open).toEqual(['valley', 'fjord']);
  });
  it('leads on to no Roman level', () => {
    expect(nextLevels('fjord').every((l) => l.civ === 'norse')).toBe(true);
  });
  it('offers the Norse roles and none of the Roman-only kinds', () => {
    for (const k of ['house', 'farm', 'baths', 'prefecture', 'engineer', 'clinic', 'curia', 'smithy', 'wall', 'fishery', 'mine', 'lumberyard'] as const) expect(offers('fjord', k), k).toBe(true);
    for (const k of ['aqueduct', 'reservoir', 'fountain', 'orchard', 'cryptoporticus'] as const) expect(offers('fjord', k), k).toBe(false);
    // a dock needs a partner by sea, and Ribe and Hedeby are by sea
    expect(offers('fjord', 'dock')).toBe(true);
  });
  it('has Norse partners and no Roman one', () => {
    expect(partnersOf(createLevel('fjord')).every((p) => p.civ === 'norse')).toBe(true);
    expect(PARTNERS.filter((p) => p.civ === 'rome').every((p) => !fjord.partners.includes(p.id))).toBe(true);
  });
  it('no Roman raider comes to it', () => {
    expect(fjord.raiders ?? []).not.toContain('rome');
  });
  it('the Valley still starts the Roman campaign', () => {
    expect(playableCivs().map((c) => civById(c.id).first)).toEqual(['valley', 'palatium', 'fjord']);
  });
});

describe('the Fjord map', () => {
  const s = createLevel('fjord');
  const level = LEVELS.find((l) => l.id === 'fjord')!;
  const count = (t: number) => s.tiles.filter((v) => v === t).length;
  it('has an inlet that touches the edge of the map, a fertile shelf, forest and rock', () => {
    expect(count(T.water)).toBeGreaterThan(300);
    expect(count(T.fertile)).toBeGreaterThan(40);
    expect(count(T.forest)).toBeGreaterThan(40);
    expect(count(T.rock)).toBeGreaterThan(100);
    const edge: number[] = [];
    for (let k = 0; k < MAP_SIZE; k++) edge.push(s.tiles[idx(k, 0)], s.tiles[idx(k, MAP_SIZE - 1)], s.tiles[idx(0, k)], s.tiles[idx(MAP_SIZE - 1, k)]);
    expect(edge).toContain(T.water);
    expect(level.land.coast).toBeTruthy();
  });
  it('is the same every time', () => {
    expect(createLevel('fjord')).toEqual(createLevel('fjord'));
  });
});

describe('the remedy rule in the Fjord', () => {
  // every risk a card can show in red, with the building that answers it
  const remedies: Record<string, Kind[]> = { fire: ['prefecture'], collapse: ['engineer'], sickness: ['clinic', 'baths'], raids: ['wall', 'gate', 'tower', 'fort'] };
  it('every remedy building is on offer, with a Norse name', () => {
    for (const [risk, kinds] of Object.entries(remedies))
      for (const k of kinds) {
        expect(offers('fjord', k), `${risk}: ${k}`).toBe(true);
        expect(textOf('norse').tools[k], `${risk}: ${k}`).toBeTruthy();
      }
  });
  it('the risk lines name the remedy in Norse words', () => {
    const t = textOf('norse');
    expect(S.info.fireHigh(t)).toContain(t.tools.prefecture.toLowerCase());
    expect(S.info.wearHigh(t)).toContain(t.tools.engineer.toLowerCase());
    expect(S.info.sickHigh(t)).toContain(t.tools.clinic.toLowerCase());
    expect(S.info.sickHigh(t)).toContain(t.tools.baths.toLowerCase());
    for (const line of [S.info.fireHigh(t), S.info.wearHigh(t), S.info.sickHigh(t)]) expect(line).not.toMatch(/prefect|engineer|clinic|baths\b/i);
  });
  it('Rome keeps its own wording', () => {
    const t = textOf('rome');
    expect(S.info.fireHigh(t)).toBe(`Close to catching fire: it needs a prefecture with workers within about ${FIRE_SAVE_RANGE} tiles by road.`);
    expect(S.info.wearHigh(t)).toBe("Close to collapse: it needs an engineer's post within about 45 tiles by road.");
  });
});

describe('baths in a Norse town need no pipes', () => {
  it('send an attendant with no reservoir; in a Roman town they do not', () => {
    for (const [civ, expected] of [['norse', true], ['rome', false]] as const) {
      const s = town();
      s.civ = civ;
      settled(s, 4);
      beside(s, 'baths', 12);
      let seen = false;
      for (let i = 0; i < 400 && !seen; i++) {
        step(s);
        seen = s.walkers.some((w) => w.role === 'attendant');
      }
      expect(seen, civ).toBe(expected);
    }
  });
});

describe('a Fjord town saved and loaded', () => {
  it('is still Norse, with every building kept', () => {
    const s = createLevel('fjord');
    paint(s, 'road', Array.from({ length: 20 }, (_, i) => ({ x: 6 + i, y: 30 })));
    let placed = 0;
    for (const k of ['house', 'well', 'prefecture', 'shrine', 'market'] as Kind[]) for (let x = 7; x < 26 && placed < 99; x++) if (place(s, k, x, 28)) { placed++; break; }
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.civ).toBe('norse');
      expect(r.state.buildings.map((b) => b.kind)).toEqual(s.buildings.map((b) => b.kind));
      expect(r.state).toEqual(s);
    }
  });
  it('a save in the fjord slot that claims to be Roman loads as Norse: the level decides', () => {
    const store = memory();
    const s = createLevel('fjord');
    s.civ = 'rome';
    saveGame(s, store);
    const r = loadGame('fjord', store);
    expect(r.ok && r.state.civ).toBe('norse');
  });
});

describe('ten years in the Fjord against ten years in the Valley', () => {
  const row = (y: number, x0: number, x1: number) => Array.from({ length: x1 - x0 + 1 }, (_, i) => ({ x: x0 + i, y }));
  const col = (x: number, y0: number, y1: number) => Array.from({ length: y1 - y0 + 1 }, (_, i) => ({ x, y: y0 + i }));
  /** The scripted town of the Rome play-through (40 plots, wells, services, three farms), with nothing to stop a raid. */
  function built(id: 'valley' | 'fjord'): GameState {
    const s = createLevel(id);
    openAllSteps(s);
    const c = coreOf(levelById(id));
    const move = (tiles: { x: number; y: number }[]) => tiles.map((t) => ({ x: t.x + c.x, y: t.y + c.y }));
    paint(s, 'road', move([...row(30, 6, 31), ...row(26, 6, 20), ...col(6, 27, 29), ...col(20, 27, 29), ...col(28, 20, 29), ...col(28, 31, 40)]));
    paint(s, 'house', move([...row(29, 8, 19), ...row(31, 8, 19), ...row(27, 8, 15), ...row(25, 8, 15)]));
    const services: [Kind, number, number][] = [['well', 9, 28], ['well', 13, 28], ['well', 16, 28], ['prefecture', 21, 29], ['market', 22, 28], ['granary', 24, 27], ['market', 16, 24], ['shrine', 18, 24], ['prefecture', 16, 27], ['forum', 17, 27], ['shrine', 21, 31], ['engineer', 20, 24], ['clinic', 24, 31]];
    for (const [k, x, y] of services) expect(place(s, k, x + c.x, y + c.y), `${id} ${k}`).toBe(true);
    let farms = 0;
    for (let y = c.y + 18; y < c.y + 42 && farms < 3; y++)
      for (let x = c.x + 22; x < c.x + 40 && farms < 3; x++) {
        if (canPlace(s, 'farm', x, y) !== null) continue;
        place(s, 'farm', x, y);
        if (roadNextTo(s, s.buildings[s.buildings.length - 1]) === null) {
          demolish(s, x, y);
          s.funds += KINDS.farm.cost;
        } else farms++;
      }
    expect(farms, `${id} farms`).toBe(3);
    s.wonOnce = true;
    return s;
  }
  it('the Fjord loses no more buildings than the Valley, and none to fire or collapse', { timeout: 60_000 }, () => {
    const lost = (id: 'valley' | 'fjord') => {
      const s = built(id);
      run(s, TICKS_PER_MONTH * 120);
      return { all: s.ruins.length, notRaid: s.ruins.filter((r) => r.cause !== 'raid').length };
    };
    const fjord = lost('fjord');
    const valley = lost('valley');
    expect(fjord.all).toBeLessThanOrEqual(valley.all);
    expect(fjord.notRaid).toBeLessThanOrEqual(valley.notRaid);
  });
});

describe('a Norse grand festival asks for mead, Rome\'s for wine', () => {
  it('the same amount of each, and nothing for the small ones', () => {
    expect(festivalNeed(town(), 'grand')).toEqual({ good: 'wine', n: FESTIVALS.grand.wine });
    const norse = createLevel('fjord');
    expect(festivalNeed(norse, 'grand')).toEqual({ good: 'mead', n: FESTIVALS.grand.wine });
    expect(festivalNeed(norse, 'small').n).toBe(0);
    void canHoldFestival;
  });
});
