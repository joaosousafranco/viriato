import { describe, expect, it } from 'vitest';
import { S, textOf } from '../src/ui/strings';

describe('the words a civilization owns', () => {
  it("Rome's are exactly the game's own tables, with its money word and patron", () => {
    const t = textOf('rome');
    expect(t.tools).toBe(S.tools);
    expect(t.goods).toBe(S.goods);
    expect(t.levels).toBe(S.levels);
    expect(t.places).toBe(S.world.places);
    expect(t.ranks).toBe(S.ranks);
    expect(t.currency).toBe('Denarii');
    expect(t.patron).toBe('Viriato');
  });
  it('an unknown civilization falls back to Rome', () => {
    expect(textOf('nobody' as 'rome')).toBe(textOf('rome'));
  });
});

describe('nothing reads a civilization-owned name except through textOf', () => {
  const banned = /\bS\.(tools|goods|levels|ranks|funds|world\.places)\b/;
  const sources = import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const walk = () => Object.keys(sources);

  it('finds the sources to scan, so the guard cannot pass by scanning nothing', () => {
    const files = walk();
    expect(files.length).toBeGreaterThan(20);
    expect(files.some((f) => f.endsWith('/ui/hud.ts'))).toBe(true);
  });

  it('no file under src/ reads S.tools, S.goods, S.levels, S.ranks, S.funds or S.world.places, other than strings.ts building the Rome entry and typing CivText', () => {
    const offenders: string[] = [];
    for (const file of walk()) {
      const lines = sources[file].split('\n');
      lines.forEach((line: string, i: number) => {
        if (!banned.test(line)) return;
        const inStrings = file.endsWith('/ui/strings.ts');
        const allowed = inStrings && (/^\s*rome:\s*\{/.test(line) || /typeof S\./.test(line));
        if (!allowed) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the guard itself recognises each banned read', () => {
    for (const s of ['S.tools[k]', 'S.goods.clay', 'S.levels[id]', 'S.ranks[0]', 'S.funds', 'S.world.places[p]']) expect(banned.test(s), s).toBe(true);
    for (const s of ['textOf(c).tools', 'S.world.ofCiv', 'S.toolsTitle', 'S.civs.rome']) expect(banned.test(s), s).toBe(false);
  });
});

describe('the sentence builders that take names say what they said before', () => {
  const names = textOf('rome').goods;
  it('works.missing lists each shortfall, lower-cased, with the same advice', () => {
    expect(S.works.missing([{ good: 'ore', n: 8 }, { good: 'clay', n: 4 }], names)).toBe('Waiting for 8 iron ore, 4 clay. Fill a warehouse with it, or trade for it.');
    expect(S.works.missing([{ good: 'timber', n: 1 }], names)).toBe('Waiting for 1 timber. Fill a warehouse with it, or trade for it.');
  });
  it('works.goodsList keeps the capitals, the order and the comma', () => {
    expect(S.works.goodsList([['timber', 16], ['ore', 2], ['pots', 0]], names)).toBe('Timber 16, Iron ore 2, Pots 0');
    expect(S.works.goodsList([], names)).toBe('');
  });
  it('works.terms joins the money and the goods as before', () => {
    expect(S.works.terms(100, [['timber', 16], ['clay', 16]], names)).toBe('100 denarii, paid when it starts. Timber 16, Clay 16.');
    expect(S.works.terms(0, [['arms', 3]], names)).toBe('0 denarii, paid when it starts. Arms 3.');
  });
  it('a builder given another table speaks that table, not Rome', () => {
    const other = { ...names, clay: 'Peat' };
    expect(S.works.goodsList([['clay', 2]], other)).toBe('Peat 2');
    expect(S.works.missing([{ good: 'clay', n: 2 }], other)).toContain('2 peat');
  });
});
