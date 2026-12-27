import { describe, expect, it } from 'vitest';
import { Store, loadGame, loadWins, recordWin, saveGame } from '../../src/save/save';
import { buildingAt, canPlace, clearLand, demolish, place, ruinAt } from '../../src/sim/build';
import { civById } from '../../src/sim/civs';
import { sendRequest } from '../../src/sim/favour';
import { LEVELS, Level, createLevel, goalLines, levelById, offers, rankOf, unlocked, coreOf } from '../../src/sim/levels';
import { berthOf } from '../../src/sim/sea';
import { openRoute, setTrade } from '../../src/sim/trade';
import { step } from '../../src/sim/step';
import { GODS, GameState, KINDS, Kind, LevelId, MAP_SIZE, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { canStartStage, startStage } from '../../src/sim/works';
import { S, textOf } from '../../src/ui/strings';
import { DYFLIN_RUBBLE } from '../../src/sim/maps';
import { PARTNERS } from '../../src/sim/partners';
import { CENTRE, bareYears } from './ladder-bare';
import { dockSpots, tend, withDock } from './ladder-birka';
import { governed, put } from './governor';
import { meetAllNeeds } from './helpers';

const memory = (data: Record<string, string> = {}): Store => {
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const norse = LEVELS.filter((l) => l.civ === 'norse' && l.step <= 5);
const ids = (ls: Level[]): LevelId[] => ls.map((l) => l.id);
const openSet = (won: LevelId[]): LevelId[] => ids(LEVELS.filter((l) => l.civ === 'norse' && unlocked(l, won)));

/** What the game does when a town is won: the sim marks it, `main.ts` records the win and the town is saved. */
function winTown(store: Store, id: LevelId): void {
  const s = createLevel(id);
  s.status = 'won';
  s.wonOnce = true;
  saveGame(s, store);
  recordWin(id, store);
}

// ---------------------------------------------------------------- 1. the ladder, through save and load

describe('walking the whole ladder through save and load', () => {
  const AFTER: [LevelId, LevelId[]][] = [
    ['fjord', ['fjord', 'ribe']],
    ['ribe', ['fjord', 'ribe', 'kaupang', 'hedeby']],
    ['kaupang', ['fjord', 'ribe', 'kaupang', 'hedeby', 'birka']],
    ['birka', ['fjord', 'ribe', 'kaupang', 'hedeby', 'birka', 'dyflin', 'jorvik']],
  ];
  it('starts with the Fjord alone', () => {
    expect(openSet(loadWins(memory()))).toEqual(['fjord']);
  });
  it.each([['kaupang'], ['hedeby']] as [LevelId][])('opens exactly the right rungs at each step on the way through %s, and a save between rungs reloads with the same open set', (branch) => {
    const data: Record<string, string> = {};
    const store = memory(data);
    for (const [won, open] of AFTER) {
      winTown(store, (won === 'kaupang' ? branch : won) as LevelId);
      // `AFTER` names the peace branch; the war branch opens the same set but for the sibling it did not win
      const wins = loadWins(store);
      const expected = open.filter((id) => id !== 'kaupang' && id !== 'hedeby');
      // winning a branch rung opens every rung above it, and never closes a rung already open
      for (const id of expected) expect(openSet(wins), `${won}: ${id}`).toContain(id);
      expect(openSet(wins).every((id) => open.includes(id)), `${won}: nothing beyond ${open}`).toBe(true);
      // a reader that has never seen this browser's memory, given only what was stored, sees the same thing
      const reread = memory({ ...data });
      expect(loadWins(reread)).toEqual(wins);
      expect(openSet(loadWins(reread))).toEqual(openSet(wins));
    }
    // at the end both rungs of step 5 are open, the war ones too, and every Norse level before them was won or open
    expect(openSet(loadWins(store))).toEqual(expect.arrayContaining(['fjord', 'ribe', 'birka', 'dyflin', 'jorvik', branch]));
    expect(rankOf(loadWins(store), 'norse')).toBe(4);
  });
  it('opens Birka from either rung of step 3, and holds it shut with neither', () => {
    for (const won of [['fjord', 'ribe', 'kaupang'], ['fjord', 'ribe', 'hedeby']] as LevelId[][]) expect(openSet(won)).toContain('birka');
    expect(openSet(['fjord', 'ribe'])).not.toContain('birka');
    expect(openSet(['fjord', 'ribe', 'kaupang', 'hedeby'])).not.toContain('dyflin');
  });
  it('opens Dyflin and Jórvík together from Birka, whichever win recorded it', () => {
    const store = memory();
    for (const id of ['fjord', 'ribe', 'hedeby', 'birka'] as LevelId[]) winTown(store, id);
    const open = openSet(loadWins(store));
    expect(open).toEqual(expect.arrayContaining(['dyflin', 'jorvik']));
    // and the rung above Dyflin or Jórvík opens by winning either one
    expect(openSet([...loadWins(store), 'jorvik'])).toEqual(openSet([...loadWins(store), 'dyflin']));
  });
  it('remembers a win from the save alone, with no win list, and never mixes in a Roman level', () => {
    const store = memory();
    const s = createLevel('ribe');
    s.wonOnce = true;
    saveGame(s, store); // a win that was never recorded in the list: the save carries it
    const wins = loadWins(store);
    expect(wins).toEqual(['ribe']);
    expect(openSet(wins)).toEqual(['fjord', 'kaupang', 'hedeby']);
    expect(LEVELS.filter((l) => l.civ === 'rome' && unlocked(l, wins)).map((l) => l.id)).toEqual(['valley']);
  });
  it('keeps a half-played save of a rung open after the game reloads, and does not count it as won', () => {
    const store = memory();
    winTown(store, 'fjord');
    const s = createLevel('ribe');
    for (let i = 0; i < 50; i++) step(s);
    saveGame(s, store);
    const back = loadGame('ribe', store);
    expect(back.ok).toBe(true);
    expect(loadWins(store)).toEqual(['fjord']);
    expect(openSet(loadWins(store))).toEqual(['fjord', 'ribe']);
  });
});

// ---------------------------------------------------------------- 2. raids reach the town

/** Ten years of the looked-after town (see `ladder-run.ts`) with no towers and no walls: what the raiders take. */
describe('raids reach an undefended town on every raided rung', { timeout: 300_000 }, () => {
  const bare = CENTRE.filter((k) => k !== 'tower' && k !== 'wall' && k !== 'gate' && k !== 'fort');
  const runs = Object.fromEntries(['valley', ...ids(norse.filter((l) => l.id !== 'fjord'))].map((id) => [id, bareYears(id as LevelId, 10, bare)]));
  const at = (id: string, year: number): number => runs[id].byYear[year - 1];
  it('prints the table the retuning decision rests on', () => {
    const rows = Object.entries(runs).map(([id, t]) => `${id.padEnd(8)} raids ${t.raids}  first loss month ${String(t.firstLoss).padEnd(4)} lost by year 1..10: ${t.byYear.join(' ')}  houses lost ${t.housesLost}  people left ${t.pop}`);
    console.log(`\nBUILDINGS LOST TO RAIDERS, NO TOWERS OR WALLS, 10 YEARS\n${rows.join('\n')}\n`);
    expect(rows).toHaveLength(Object.keys(runs).length);
  });
  it.each(['ribe', 'kaupang', 'hedeby', 'birka', 'dyflin', 'jorvik'])('%s: raiders come and take buildings', (id) => {
    expect(runs[id].raids, id).toBeGreaterThan(0);
    expect(runs[id].lost.raid, id).toBeGreaterThan(0);
    expect(runs[id].byYear[9], id).toBeGreaterThan(0);
    expect(runs[id].lost.fire + runs[id].lost.collapse, `${id}: only raiders take buildings`).toBe(0);
  });
  it('the war rungs are raided sooner, and have lost more than their peace twins by years 3 and 5', () => {
    for (const [war, peace] of [['hedeby', 'kaupang'], ['jorvik', 'dyflin']]) {
      expect(runs[war].firstLoss!, `${war} first loss`).toBeLessThan(runs[peace].firstLoss!);
      for (const year of [3, 5]) expect(at(war, year), `${war} vs ${peace} by year ${year}`).toBeGreaterThan(at(peace, year));
    }
  });
  it('the war rungs take the whole ring of houses within six years', () => {
    for (const war of ['hedeby', 'jorvik']) expect(runs[war].housesLost, war).toBeGreaterThanOrEqual(19);
    for (const war of ['hedeby', 'jorvik']) expect(runs[war].byYear[5], war).toBe(runs[war].byYear[9]); // nothing left to take after year 6
  });
  it('is the same every time', () => {
    expect(bareYears('hedeby', 4, bare)).toEqual(bareYears('hedeby', 4, bare));
  });
});

// ---------------------------------------------------------------- 3. Birka's ships leave by the river

describe("Birka's voyages leave by the river", { timeout: 120_000 }, () => {
  it('has a river out to the north, a dock stands only on the lake, and a dock on dry land is refused', () => {
    const s = createLevel('birka');
    const edgeWater = (f: (i: number) => number): boolean => Array.from({ length: MAP_SIZE }, (_, k) => f(k)).some((i) => s.tiles[i] === T.water);
    expect(edgeWater((k) => idx(k, 0)), 'north edge (the river)').toBe(true);
    expect(edgeWater((k) => idx(k, MAP_SIZE - 1)), 'south edge').toBe(false);
    expect(edgeWater((k) => idx(0, k)), 'west edge').toBe(false);
    expect(offers('birka', 'dock')).toBe(true);
    expect(dockSpots(s).length).toBeGreaterThan(0);
    // a dock on dry land away from the lake is still refused
    const DRY = { x: 8, y: 36 };
    expect(s.tiles[idx(DRY.x, DRY.y)]).not.toBe(T.water);
    expect(canPlace({ ...s, funds: 1e6 }, 'dock', DRY.x, DRY.y)).toBe('needsSea');
  });
  it('sends ships to a partner and back, and trades over ten years', () => {
    const { s, store, spots } = withDock('birka');
    expect(openRoute(s, 'ribe_p')).toBe(true);
    setTrade(s, 'mead', 'export');
    setTrade(s, 'silver', 'import');
    let visits = 0;
    let before = 0;
    let sold = 0;
    let bought = 0;
    let atSea = 0;
    for (let i = 0; i < TICKS_PER_MONTH * 12 * 10; i++) {
      if (i % TICKS_PER_MONTH === 0) {
        store.goods.mead = 60;
        tend(s, spots);
      }
      const [income, spent] = [s.tradeIncome, s.tradeSpent];
      step(s);
      if (s.tradeIncome > income) sold += s.tradeIncome - income;
      if (s.tradeSpent > spent) bought += s.tradeSpent - spent;
      if (s.ships.length > before) visits++;
      before = s.ships.length;
      atSea = Math.max(atSea, s.ships.length);
    }
    expect(s.status).toBe('playing');
    // a dock by the river is called on about every third month (the trip out by the river takes longer than the two months between sailings), and each ship leaves again: none is left parked at the end of ten years but the one in port
    expect(visits).toBeGreaterThanOrEqual(35);
    expect(atSea).toBeLessThanOrEqual(1);
    expect(s.ships.length).toBeLessThanOrEqual(1);
    expect(sold).toBeGreaterThan(0);
    expect(bought).toBeGreaterThan(0);
  });
  it('reaches every sea partner it names, and each one by water', () => {
    const level = levelById('birka');
    const sea = level.partners.filter((p) => PARTNERS.find((q) => q.id === p)!.sea);
    expect(sea.length).toBeGreaterThanOrEqual(2);
    for (const p of sea) {
      const { s } = withDock('birka');
      expect(openRoute(s, p), p).toBe(true);
      const dock = s.buildings.find((b) => b.kind === 'dock')!;
      let came = false;
      for (let i = 0; i < TICKS_PER_MONTH * 6 && !came; i++) {
        step(s);
        came = s.ships.some((o) => o.partner === p && o.dock === dock.id);
      }
      expect(came, `a ship of ${p}`).toBe(true);
    }
  });
  // The lake once reached the east edge, so ships left over the lake; now the river in the north is the only water on the border.
  it('lets the lake touch no edge of the map but the river in the north', () => {
    const s = createLevel('birka');
    for (let k = 0; k < MAP_SIZE; k++) {
      expect(s.tiles[idx(MAP_SIZE - 1, k)], `east edge y ${k}`).not.toBe(T.water);
      expect(s.tiles[idx(0, k)], `west edge y ${k}`).not.toBe(T.water);
      expect(s.tiles[idx(k, MAP_SIZE - 1)], `south edge x ${k}`).not.toBe(T.water);
    }
  });
  it('sends a dock out by the river: its way to sea ends on the north edge, and is long', () => {
    const { s, dock } = withDock('birka');
    const way = berthOf(s, dock)!.way;
    const end = way[0];
    expect(Math.floor(end / MAP_SIZE)).toBe(0);
    expect(way.length).toBeGreaterThan(10);
    expect(s.tiles[end]).toBe(T.water);
  });
});

// ---------------------------------------------------------------- 4. Dyflin's Roman rubble

describe("Dyflin's rubble of an older town", () => {
  const core = coreOf(levelById('dyflin'));
  /** Where the old town's stones lie on the map. */
  const rubble = DYFLIN_RUBBLE.map(([x, y]): [number, number] => [x + core.x, y + core.y]);
  it("offers the Jarl's Hall, the work the level is won by", () => {
    expect(offers('dyflin', 'jarlshall')).toBe(true);
  });
  const ROMAN: Kind[] = (Object.keys(KINDS) as Kind[]).filter((k) => !civById('norse').kinds.includes(k));
  it('lies where the plan says, remembers nothing, and is not a Roman building', () => {
    const s = createLevel('dyflin');
    expect(s.rubble.sort()).toEqual(rubble.map(([x, y]) => idx(x, y)).sort());
    expect(s.ruins).toEqual([]);
    for (const i of s.rubble) expect(ruinAt(s, i), `${i}`).toBeNull();
    expect(s.buildings.every((b) => civById('norse').kinds.includes(b.kind) || b.kind === 'house')).toBe(true);
    // and no other rung starts under rubble
    for (const l of LEVELS) if (l.id !== 'dyflin') expect(createLevel(l.id).rubble, l.id).toEqual([]);
  });
  it('is cleared for a price, one tile at a time', () => {
    const s = createLevel('dyflin');
    s.funds = 1e5;
    const [x, y] = rubble[0];
    const funds = s.funds;
    expect(clearLand(s, x, y)).toBe(true);
    expect(s.funds).toBe(funds - 2);
    expect(s.rubble).not.toContain(idx(x, y));
    expect(clearLand(s, x, y)).toBe(false); // nothing left to clear
    s.funds = 1;
    expect(clearLand(s, rubble[1][0], rubble[1][1])).toBe(false); // and too little money to clear more
    expect(s.rubble).toContain(idx(...rubble[1]));
  });
  it('is built over without clearing it first: the building takes the rubble it stands on', () => {
    const s = createLevel('dyflin');
    s.funds = 1e5;
    const square = rubble.filter(([rx]) => rx >= core.x + 29);
    const [x, y] = square[0];
    expect(canPlace(s, 'house', x, y)).toBeNull();
    const before = s.rubble.length;
    expect(place(s, 'house', x, y)).toBe(true);
    expect(buildingAt(s, x, y)!.kind).toBe('house');
    expect(s.rubble.length).toBeLessThan(before);
    expect(s.rubble).not.toContain(idx(x, y));
    // every kind a Norse town can raise there goes up, on rubble or after clearing it
    for (const k of ['market', 'warehouse', 'prefecture', 'tower'] as Kind[]) {
      const t = createLevel('dyflin');
      t.funds = 1e6;
      const at = DYFLIN_RUBBLE.find(([rx, ry]) => canPlace(t, k, rx, ry) === null);
      expect(at, k).toBeDefined();
      expect(place(t, k, at![0], at![1])).toBe(true);
    }
  });
  it('lets the ten-year town run on over it, and no Roman kind ever appears', () => {
    const s = createLevel('dyflin');
    s.funds = 1e7;
    for (const [x, y] of DYFLIN_RUBBLE.slice(0, 8)) clearLand(s, x, y);
    for (let i = 0; i < 6; i++) put(s, 'house');
    for (let i = 0; i < TICKS_PER_MONTH * 12 * 4; i++) {
      step(s);
      if (i % TICKS_PER_MONTH === 0) for (const b of s.buildings) if (b.kind === 'house') meetAllNeeds(b, s.civ);
    }
    const seen = new Set<Kind>([...s.buildings.map((b) => b.kind), ...s.ruins.map((r) => r.kind)]);
    expect([...seen].filter((k) => ROMAN.includes(k))).toEqual([]);
    for (const w of s.walkers) expect(ROMAN, w.role).not.toContain(w.role as never);
    // no Roman words reach the player on this level
    const t = JSON.stringify(textOf('norse').levels.dyflin);
    expect(t).not.toMatch(/Roman|Rome|Lusitan|denarii/);
  });
  it('rebuilds and demolishes over cleared rubble without leaving ruins of a Roman kind', () => {
    const s = createLevel('dyflin');
    s.funds = 1e6;
    const [x, y] = DYFLIN_RUBBLE[0];
    clearLand(s, x, y);
    place(s, 'house', x, y);
    demolish(s, x, y);
    for (const r of s.ruins) expect(civById('norse').kinds, r.kind).toContain(r.kind);
  });
  it('survives a save and load with its rubble', () => {
    const store = memory();
    const s = createLevel('dyflin');
    clearLand(s, ...DYFLIN_RUBBLE[0]);
    saveGame(s, store);
    const back = loadGame('dyflin', store);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.state.rubble).toEqual(s.rubble);
  });
});

// ---------------------------------------------------------------- 5. remedies on offer from day one

describe('every rung offers the buildings that answer its risks from the first day', () => {
  const REMEDY: Record<string, Kind[]> = {
    fire: ['prefecture'],
    collapse: ['engineer'],
    sickness: ['clinic', 'baths'],
    unrest: ['prefecture', 'warehouse', 'granary'],
    raids: ['tower', 'wall', 'gate', 'fort'],
  };
  it.each(norse.map((l) => [l.id] as const))('%s: each is on offer, not locked, and affordable with the starting funds', (id) => {
    const s = createLevel(id);
    for (const [risk, kinds] of Object.entries(REMEDY)) for (const k of kinds) {
      expect(offers(id, k), `${id} ${risk}: ${k}`).toBe(true);
      expect(canPlace(s, k, 0, 0), `${id} ${k} locked?`).not.toBe('locked');
      expect(KINDS[k].cost, `${id} ${k} cost`).toBeLessThanOrEqual(s.funds);
    }
  });
  it.each(norse.map((l) => [l.id] as const))('%s: the remedies that can stand on open ground have a site on the starting map', (id) => {
    const s = createLevel(id);
    s.funds = 1e6;
    for (const k of ['prefecture', 'engineer', 'tower', 'clinic', 'baths'] as Kind[]) {
      let site = false;
      for (let x = 0; x < MAP_SIZE && !site; x++) for (let y = 0; y < MAP_SIZE && !site; y++) site = canPlace(s, k, x, y) === null;
      expect(site, `${id}: a place for a ${k}`).toBe(true);
    }
  });
  it('names the Norse posts in the lines about risk, and each is a building the Norse can build', () => {
    const t = textOf('norse');
    const names = [t.posts.engineer, t.posts.prefecture];
    for (const n of names) expect(n.length).toBeGreaterThan(2);
    expect(t.posts.prefecture).not.toBe(textOf('rome').posts.prefecture);
    expect(S.slavery.remedy(t)).toContain(t.posts.prefecture);
    expect(S.slavery.remedyHigh(t)).toContain(t.posts.prefecture);
    expect(S.voyage.remedy(t.tools.tower, t.tools.wall, t.tools.fort)).toMatch(new RegExp(t.tools.tower, 'i'));
  });
});

// ---------------------------------------------------------------- 6. every goal by the simulation itself

/** A well-run town of `houses` lived-in houses, tended each month, plays out a rung's limit. */
function play(id: LevelId, houses: number, extra: Kind[] = []): { s: GameState; months: number; lines: string } {
  const level = levelById(id);
  const { s } = governed(id, houses, extra);
  // each shrine and temple is dedicated to a different god, round the four, as a player would
  s.buildings.filter((b) => b.kind === 'shrine' || b.kind === 'temple').forEach((b, i) => (b.temple = { god: GODS[i % GODS.length] }));
  let months = 0;
  while (s.status === 'playing' && s.tick < TICKS_PER_MONTH * 12 * (level.limit ?? 20)) {
    step(s);
    if (s.tick % TICKS_PER_MONTH === 0) {
      months++;
      for (const b of s.buildings) if (b.kind === 'house') meetAllNeeds(b, s.civ);
      // a governor puts back the houses the raiders took
      for (let n = s.buildings.filter((b) => b.kind === 'house').length; n < houses; n++) {
        const h = put(s, 'house');
        if (!h) break;
        [h.level, h.pop, h.food] = [3, 15, 1e5];
        h.water = 1e6;
        h.shrine = 1e6;
        meetAllNeeds(h, s.civ);
      }
      sendRequest(s);
      const w = s.buildings.find((b) => b.kind === 'jarlshall');
      if (w) {
        for (const k of ['timber', 'ore', 'cloth', 'brooches', 'mead'] as const) for (const b of s.buildings) if (b.kind === 'warehouse') b.goods[k] = 400;
        if (canStartStage(s, w) === null) startStage(s, w);
      }
    }
  }
  return { s, months, lines: goalLines(s).map((g) => `${g.id} ${g.have}/${g.need}`).join(', ') };
}

describe('every rung can be won by playing it, inside its limit', { timeout: 240_000 }, () => {
  it.each(norse.filter((l) => l.step >= 2).map((l) => [l.id] as const))('%s: a well-run town wins', (id) => {
    const level = levelById(id);
    const houses = Math.ceil(level.goal.people / 15) + 8;
    // a war level asks for more defence: four more watchtowers
    const extra: Kind[] = [...(level.war ? ['tower', 'tower', 'tower', 'tower'] : []), ...(level.goal.gods ? ['shrine', 'shrine', 'shrine', 'shrine', 'temple', 'temple', 'temple', 'temple'] : []), ...(level.goal.work === 'jarlshall' ? ['jarlshall'] : [])] as Kind[];
    const { s, months, lines } = play(id, houses, extra);
    expect(s.status, `${id} after ${months} months: ${lines}`).toBe('won');
    if (level.goal.years) expect(months, 'the years the goal asks').toBeGreaterThanOrEqual(level.goal.years * 12);
    if (level.limit) expect(months, 'inside the limit').toBeLessThanOrEqual(level.limit * 12);
  });
});
