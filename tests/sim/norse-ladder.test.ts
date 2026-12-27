import { describe, expect, it } from 'vitest';
import { Store, loadWins, recordWin, saveGame, loadGame } from '../../src/save/save';
import { civById, makesIn, usesIn } from '../../src/sim/civs';
import { raidersOf } from '../../src/sim/defence';
import { LEVELS, Level, createLevel, goalLines, goalsMet, nextLevels, offers, rankOf, topRank, unlocked } from '../../src/sim/levels';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { Good, Kind, LevelId, WORKS } from '../../src/sim/types';
import { S, howGoal, textOf } from '../../src/ui/strings';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const norse = LEVELS.filter((l) => l.civ === 'norse');
const COAST: LevelId[] = ['tagus', 'qabtil'];
const rome = LEVELS.filter((l) => l.civ === 'rome');
const ids = (ls: Level[]): LevelId[] => ls.map((l) => l.id);
const open = (won: LevelId[]): LevelId[] => ids(norse.filter((l) => unlocked(l, won)));
const LADDER: [LevelId, number, boolean][] = [
  ['fjord', 1, false],
  ['ribe', 2, false],
  ['kaupang', 3, false],
  ['hedeby', 3, true],
  ['birka', 4, false],
  ['dyflin', 5, false],
  ['jorvik', 5, true],
];

describe('the Norse ladder', () => {
  it('climbs Fjord, Ribe, Kaupang or Hedeby, Birka, Dyflin or Jórvík', () => {
    const rungs = norse.filter((l) => l.step <= 5).map((l) => [l.id, l.step, !!l.war]);
    expect(rungs).toEqual(LADDER);
  });
  it('winning the Fjord opens Ribe only', () => {
    expect(open([])).toEqual(['fjord']);
    expect(open(['fjord'])).toEqual(['fjord', 'ribe']);
    expect(ids(nextLevels('fjord'))).toEqual(['ribe']);
  });
  it('winning step 3, either branch, opens Birka', () => {
    for (const won of [['fjord', 'ribe', 'kaupang'], ['fjord', 'ribe', 'hedeby']] as LevelId[][]) expect(open(won)).toContain('birka');
    expect(open(['fjord', 'ribe'])).not.toContain('birka');
    expect(ids(nextLevels('ribe'))).toEqual(['kaupang', 'hedeby']);
  });
  it('winning Birka opens Dyflin and Jórvík, and nothing opens before it', () => {
    expect(open(['fjord', 'ribe', 'kaupang'])).not.toContain('dyflin');
    expect(open(['fjord', 'ribe', 'kaupang', 'birka'])).toEqual(expect.arrayContaining(['dyflin', 'jorvik']));
    expect(ids(nextLevels('birka'))).toEqual(['dyflin', 'jorvik']);
  });
  it('winning Dyflin or Jórvík opens the rung above, when there is one (the coast levels join on step 6)', () => {
    for (const w of ['dyflin', 'jorvik'] as LevelId[]) {
      const won: LevelId[] = ['fjord', 'ribe', 'kaupang', 'birka', w];
      const above = norse.filter((l) => l.step === 6);
      expect(above.every((l) => unlocked(l, won)), w).toBe(true);
      expect(above.every((l) => !unlocked(l, ['fjord', 'ribe', 'kaupang', 'birka'])), w).toBe(true);
    }
  });
  it('never opens or lists a Roman level from a Norse one, nor a Norse level from a Roman one', () => {
    const everyNorse = ids(norse);
    const everyRoman = ids(rome);
    expect(open(everyNorse).every((id) => everyNorse.includes(id))).toBe(true);
    expect(ids(LEVELS.filter((l) => unlocked(l, everyRoman) && l.civ === 'norse')).sort()).toEqual(['fjord']);
    expect(ids(LEVELS.filter((l) => unlocked(l, everyNorse) && l.civ === 'rome'))).toEqual(['valley']);
    for (const l of norse) {
      expect(nextLevels(l.id).every((n) => n.civ === 'norse'), l.id).toBe(true);
      expect(l.partners.every((p) => partnerById(p).civ !== 'rome'), l.id).toBe(true);
    }
    for (const l of rome) expect(nextLevels(l.id).every((n) => n.civ === 'rome'), l.id).toBe(true);
  });
  it('sends only Norse or al-Andalus raiders against a Norse town', () => {
    for (const l of norse) for (const r of raidersOf(l)) expect(['norse', 'andalus'], l.id).toContain(r);
  });
  it('gives every level a save slot and a win record', () => {
    const store = memory();
    for (const l of LEVELS) {
      const s = createLevel(l.id);
      expect(s.level).toBe(l.id);
      expect(s.civ).toBe(l.civ);
      saveGame(s, store);
      const back = loadGame(l.id, store);
      expect(back.ok, l.id).toBe(true);
      recordWin(l.id, store);
    }
    expect(loadWins(store).sort()).toEqual(ids(LEVELS).sort());
  });
  it('has Norse words for every level: a name, a line, a heading, steps and a win text', () => {
    for (const l of norse) {
      const t = textOf('norse').levels[l.id];
      expect(t, l.id).toBeDefined();
      for (const k of ['name', 'line', 'heading', 'wonTitle', 'wonText'] as const) expect(t[k].length, `${l.id} ${k}`).toBeGreaterThan(3);
      expect(t.steps.length, l.id).toBeGreaterThanOrEqual(4);
      expect(t.steps.join(' '), l.id).not.toMatch(/denarii|Viriato|Roman|olive|Lusitan/i);
      expect(t.steps.every((x) => x.endsWith('.')), l.id).toBe(true);
    }
    expect(new Set(norse.map((l) => textOf('norse').levels[l.id].name)).size).toBe(norse.length);
  });
  it('reads rank from the Norse names, and tops out at seven, in Greenland', () => {
    expect(topRank('norse')).toBe(7);
    expect(topRank('rome')).toBe(7);
    expect(rankOf(['fjord', 'ribe'], 'norse')).toBe(2);
    expect(textOf('norse').ranks[rankOf(['fjord', 'ribe', 'kaupang', 'birka', 'dyflin'], 'norse')]).toBe('Lawspeaker');
    expect(textOf('norse').ranks[topRank('norse')]).toBe('Jarl of the North');
    for (const l of norse) expect(createLevel(l.id).salary, l.id).toBeLessThanOrEqual(topRank('norse'));
  });
});

describe('each Norse level on the ladder', () => {
  const rungs = norse.filter((l) => l.step >= 2 && l.step <= 5);
  it.each(rungs.map((l) => [l.id, l] as const))('%s: its goals can be met and are harder than the rung below', (_, l) => {
    const s = createLevel(l.id);
    const lines = goalLines(s);
    expect(lines[0].need).toBe(l.goal.people);
    expect(goalsMet(s)).toBe(false);
    // every rating goal is reachable (at most 100) and every goal is one the Norse can aim at
    for (const g of lines) if (g.id !== 'people' && g.id !== 'work' && g.id !== 'years') expect(g.need, `${l.id} ${g.id}`).toBeLessThanOrEqual(100);
    // meeting every line at once wins
    for (const g of lines) {
      if (g.id === 'people') s.buildings.push({ id: 9999, kind: 'house', x: 0, y: 0, pop: g.need } as never);
      else if (g.id === 'favour') s.favour = g.need;
      else if (g.id === 'gods') for (const k of Object.keys(s.gods)) s.gods[k as keyof typeof s.gods].mood = 100;
      else if (g.id === 'years') s.tick = g.need * 12 * 300;
      else if (g.id === 'work') s.buildings.push({ id: 9998, kind: g.kind!, x: 1, y: 1, pop: 0 } as never);
      else if (g.id === 'found') s.found.push(g.land!);
      else s.ratings[g.id] = g.need;
    }
    expect(goalsMet(s), l.id).toBe(true);
  });
  it('asks more people of each rung than of the one before', () => {
    const people = (id: LevelId) => LEVELS.find((l) => l.id === id)!.goal.people;
    expect(people('fjord')).toBeLessThan(people('ribe'));
    expect(people('ribe')).toBeLessThan(people('kaupang'));
    expect(people('hedeby')).toBeGreaterThanOrEqual(people('ribe'));
    expect(people('birka')).toBeGreaterThan(people('kaupang'));
    expect(people('dyflin')).toBeGreaterThan(people('birka'));
    expect(people('jorvik')).toBeGreaterThan(people('birka'));
  });
  it('makes the war branches wars: hold out years under raiders that come early', () => {
    for (const id of ['hedeby', 'jorvik'] as const) {
      const l = LEVELS.find((o) => o.id === id)!;
      expect(l.goal.years, id).toBeGreaterThanOrEqual(8);
      expect(l.goal.peace, id).toBeGreaterThanOrEqual(60);
      expect(l.firstRaid, id).toBeLessThanOrEqual(LEVELS.find((o) => o.id === 'kaupang')!.firstRaid);
    }
  });
  it('puts the Jarl’s Hall on Dyflin and not on Jórvík, and says so in the intro', () => {
    expect(LEVELS.find((l) => l.id === 'dyflin')!.goal.work).toBe('jarlshall');
    expect(LEVELS.find((l) => l.id === 'jorvik')!.goal.work).toBeUndefined();
    const steps = textOf('norse').levels.dyflin.steps.join(' ');
    expect(steps).toMatch(/Jarl’s Hall/);
    expect(textOf('norse').levels.jorvik.steps.join(' ')).not.toMatch(/Jarl’s Hall/);
  });
  it('says the work goal in Norse words: timber, iron, cloth, brooches and mead, never clay or ore', () => {
    const norseHow = howGoal('work', textOf('norse'));
    expect(norseHow).toMatch(/timber/);
    expect(norseHow).toMatch(/iron/);
    expect(norseHow).not.toMatch(/\bclay\b|\bore\b/i);
    expect(howGoal('work', textOf('rome'))).toBe(S.goals.how.work);
    expect(howGoal('work', textOf('rome'))).toMatch(/clay/);
  });
  it('trades with Dyflin from Ribe on, and keeps Birka in reach so thralls can be bought and sold', () => {
    expect(rungs.filter((l) => l.partners.includes('dyflin_p')).length).toBeGreaterThanOrEqual(1);
    expect(LEVELS.find((l) => l.id === 'ribe')!.partners).toContain('dyflin_p');
    for (const l of norse.filter((x) => !COAST.includes(x.id))) {
      if (l.id !== 'birka' && l.id !== 'fjord') expect(l.partners, l.id).toContain('birka_p');
      // a town never trades with the town it stands for
      expect(l.partners.includes(`${l.id}_p` as never), l.id).toBe(false);
    }
    // somebody sells thralls and somebody buys them along the ladder
    expect(norse.some((l) => l.partners.some((p) => (partnerById(p).slaves?.sells ?? 0) > 0))).toBe(true);
    expect(norse.some((l) => l.partners.some((p) => (partnerById(p).slaves?.buys ?? 0) > 0))).toBe(true);
  });
  it('offers each remedy building before its risk can turn red, so none is lacking', () => {
    const remedy = ['prefecture', 'engineer', 'clinic', 'baths', 'wall', 'gate', 'tower', 'fort', 'shrine', 'temple', 'curia', 'forum'] as const;
    for (const l of norse) for (const k of remedy) expect(offers(l.id, k), `${l.id} ${k}`).toBe(true);
  });
  it('lets every Norse town with a sea partner dock, and the lake town too', () => {
    for (const l of norse) {
      expect(l.partners.some((p) => partnerById(p).sea), l.id).toBe(true);
      expect(offers(l.id, 'dock'), l.id).toBe(true);
    }
  });
  it('names its partners, which are all Norse (the coast levels trade with al-Andalus)', () => {
    for (const l of norse.filter((x) => !COAST.includes(x.id))) for (const p of l.partners) expect(PARTNERS.find((x) => x.id === p)!.civ, `${l.id} ${p}`).toBe('norse');
  });
});

/** Can this good come into a town of this level: a partner sells it, or an offered building makes it from something the town can get? */
function obtainable(level: Level, good: Good, seen: Good[] = [], offered: (k: Kind) => boolean = (k) => offers(level.id, k)): boolean {
  if (level.partners.some((p) => (partnerById(p).sells[good] ?? 0) > 0)) return true;
  if (seen.includes(good)) return false;
  const civ = level.civ;
  return (Object.keys(civById(civ).makes) as Kind[]).some((k) => {
    if (makesIn(civ, k) !== good || !offered(k)) return false;
    const from = usesIn(civ, k);
    return !from || obtainable(level, from, [...seen, good], offered);
  });
}

describe('the Jarl’s Hall can be finished on every level that offers it', () => {
  const stageGoods = [...new Set(WORKS.jarlshall.flatMap((st) => Object.keys(st.goods)))] as Good[];
  it('has the stage goods the plan names', () => {
    expect(stageGoods.sort()).toEqual(['brooches', 'cloth', 'mead', 'ore', 'timber']);
  });
  it.each(norse.map((l) => [l.id, l] as const))('%s: timber, iron, cloth, brooches and mead come from its chains or its partners', (_, l) => {
    if (!offers(l.id, 'jarlshall')) return;
    const missing = stageGoods.filter((g) => !obtainable(l, g));
    expect(missing).toEqual([]);
  });
  it('has the check itself catch a level that cannot make cloth', () => {
    const stuck = { ...norse[0], partners: ['ribe_p'] } as Level;
    expect(obtainable(stuck, 'cloth', [], (k) => k !== 'olivegrove')).toBe(false);
    expect(obtainable(norse[0], 'cloth')).toBe(true);
  });
});
