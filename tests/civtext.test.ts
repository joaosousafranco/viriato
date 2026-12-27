import { describe, expect, it } from 'vitest';
import { civById } from '../src/sim/civs';
import { S, errorText, needLabel, patronTab, textOf } from '../src/ui/strings';

/** Lines that read a civilization-owned gods table through a name that stands for S.gods (an alias, a re-alias, or a destructuring), or by a bracket. */
function aliasReads(src: string, owned: string): string[] {
  const names = new Set<string>();
  const out: string[] = [];
  const lines = src.split('\n');
  // a name bound to S.gods, or to a name already bound to it
  for (let pass = 0; pass < 3; pass++)
    for (const line of lines) {
      const m = /\b(?:const|let|var)\s+(\w+)\s*=\s*(S\.gods|\w+)\s*[;,]?\s*$/.exec(line);
      if (m && (m[2] === 'S.gods' || names.has(m[2]))) names.add(m[1]);
      const d = /\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*S\s*[;,]?\s*$/.exec(line);
      if (d && /\bgods\b/.test(d[1])) names.add('gods');
    }
  const dot = names.size ? new RegExp(`\\b(?:${[...names].join('|')})\\.(?:${owned})\\b`) : null;
  const destructured = new RegExp(`\\{[^}]*\\b(?:${owned})\\b[^}]*\\}\\s*=\\s*S\\.gods\\b`);
  const bracket = new RegExp(`\\bS\\.gods\\s*\\[`);
  for (const line of lines) if ((dot && dot.test(line)) || destructured.test(line) || bracket.test(line)) out.push(line.trim());
  return out;
}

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
  const banned = /\bS\.(tools|goods|levels|ranks|funds|toolHelp|houseLevels|world\.places|gods\.(names|domains|blessing|wrath|taken|intro))\b/;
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
        const allowed = inStrings && (/^\s*rome:\s*\{/.test(line) || /typeof S\./.test(line) || /^\s*(tools|goods|levels|ranks|currency|help|houseLevels|places|gods):\s/.test(line) || /\.\.\.\(?S\./.test(line) || /\bS\.(errors|goals)/.test(line) || /LUSITANIA_HISTORY/.test(line) || /^\s*(intro|names|domains|blessing|wrath|taken):\s*S\.gods\./.test(line));
        if (!allowed) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('nothing outside strings.ts reaches the gods tables through an alias or a destructuring of S.gods', () => {
    const owned = 'names|domains|blessing|wrath|taken|intro';
    const offenders: string[] = [];
    for (const file of walk()) {
      if (file.endsWith('/ui/strings.ts')) continue;
      const src = sources[file];
      offenders.push(...aliasReads(src, owned).map((l) => `${file}: ${l}`));
    }
    expect(offenders).toEqual([]);
  });

  it('the alias guard itself recognises an alias, a destructuring, a bracket read and a re-alias', () => {
    const owned = 'names|domains|blessing|wrath|taken|intro';
    expect(aliasReads('const T = S.gods;\nT.names[g]', owned)).toHaveLength(1);
    expect(aliasReads('const T = S.gods;\nconst U = T;\nU.blessing[g]', owned)).toHaveLength(1);
    expect(aliasReads('const { names } = S.gods;', owned)).toHaveLength(1);
    expect(aliasReads("const { gods } = S;\ngods.wrath.bandua", owned)).toHaveLength(1);
    expect(aliasReads("S.gods['names'][g]", owned)).toHaveLength(1);
    expect(aliasReads('const T = S.gods;\nT.why.money(t)\nT.sizes[size]', owned)).toEqual([]);
    expect(aliasReads('const g = textOf(c).gods;\ng.names[x]', owned)).toEqual([]);
  });

  it('the guard itself recognises each banned read', () => {
    for (const s of ['S.tools[k]', 'S.goods.clay', 'S.levels[id]', 'S.ranks[0]', 'S.funds', 'S.world.places[p]', 'S.toolHelp[t]', 'S.houseLevels[1]', 'S.gods.names[g]', 'S.gods.wrath.bandua']) expect(banned.test(s), s).toBe(true);
    for (const s of ['textOf(c).tools', 'S.world.ofCiv', 'S.toolsTitle', 'S.civs.rome', 'S.gods.news.angry', 'textOf(c).gods.names']) expect(banned.test(s), s).toBe(false);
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
    expect(S.works.terms(textOf('rome'), 100, [['timber', 16], ['clay', 16]], names)).toBe('100 denarii, paid when it starts. Timber 16, Clay 16.');
    expect(S.works.terms(textOf('rome'), 0, [['arms', 3]], names)).toBe('0 denarii, paid when it starts. Arms 3.');
  });
  it('a builder given another table speaks that table, not Rome', () => {
    const other = { ...names, clay: 'Peat' };
    expect(S.works.goodsList([['clay', 2]], other)).toBe('Peat 2');
    expect(S.works.missing([{ good: 'clay', n: 2 }], other)).toContain('2 peat');
  });
});

describe('a Norse town hears nothing Roman', () => {
  const norse = textOf('norse');
  const banned = /Viriato|denari|Lusitan|Roman\b|Rome\b/i;
  /** Every sentence in S, with a Norse town's words given to any builder that asks for them. */
  function sentences(node: unknown, path: string, out: [string, string][]): void {
    if (typeof node === 'string') out.push([path, node]);
    else if (typeof node === 'function') {
      try {
        const v = (node as (...a: unknown[]) => unknown)(norse, 3, 'x', 4);
        if (typeof v === 'string') out.push([path, v]);
      } catch {
        // a builder that wants other things is covered where it is used
      }
    } else if (Array.isArray(node)) node.forEach((n, i) => sentences(n, `${path}[${i}]`, out));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) sentences(v, `${path}.${k}`, out);
  }
  // the tables Rome owns: they are read only through textOf('rome'), and the Norse have their own; hillforts stand in Lusitania alone, and only Roman towns race
  const romeOwned = /^S\.(hillforts|races|tools|toolHelp|goods|levels|ranks|houseLevels|funds|title|civs|works\.(stageNames|gifts)|world\.places|info\.(fire|wear)|gods\.(names|domains|blessing|taken)|goals\.(how\.(work|gods)))/;

  it('has no Roman word in any sentence it can be shown', () => {
    const all: [string, string][] = [];
    sentences(S, 'S', all);
    const offenders = all.filter(([path, text]) => !romeOwned.test(path) && banned.test(text)).map(([p, t]) => `${p}: ${t}`);
    expect(offenders).toEqual([]);
  });
  it('has Norse tool names, help and money', () => {
    expect(norse.currency).toBe('Silver');
    expect(norse.patron).toBe('the Jarl');
    for (const k of Object.keys(norse.tools)) expect(norse.tools[k as keyof typeof norse.tools].length, k).toBeGreaterThan(0);
    expect(norse.houseLevels).toHaveLength(textOf('rome').houseLevels.length);
    const all = [...Object.values(norse.help), ...norse.houseLevels];
    // the Roman-only kinds are never offered, so their help is never shown
    const shown = (Object.keys(norse.help) as (keyof typeof norse.help)[]).filter((k) => civById('norse').kinds.includes(k as never) || k === 'clear' || k === 'demolish');
    for (const k of shown) expect(norse.help[k], k).not.toMatch(/denari|prefect|Roman|aqueduct|reservoir|villa|mansion|palace|tent\b|gladiator|charioteer|librarian|forum/i);
    void all;
  });
  it('says Rome’s own sentences as it always did', () => {
    const rome = textOf('rome');
    expect(S.notices.request(rome)).toBe('Viriato asks something of you.');
    expect(S.notices.wrath(rome)).toBe("Viriato's patience is gone: his warriors will come within a year.");
    expect(S.notices.requestSoon(rome)).toBe('Four months left to send what Viriato asked.');
    expect(S.home.town(rome, 3, 40, 'May')).toBe('3 people and 40 denarii in May.');
    expect(S.goals.how.favour(rome)).toBe('Favour rises when you send what Viriato asks: see the Viriato tab.');
    expect(S.council.noteWrath(rome, 2)).toBe("Viriato's warriors come in 2 months");
    expect(errorText('funds', rome)).toBe('Not enough denarii');
    expect(patronTab(rome)).toBe('Viriato');
  });
  it('says the Jarl’s sentences in the Jarl’s words', () => {
    expect(S.notices.request(norse)).toBe('The Jarl asks something of you.');
    expect(S.notices.requestSoon(norse)).toBe('Four months left to send what the Jarl asked.');
    expect(S.notices.wrath(norse)).toBe("The Jarl's patience is gone: his warriors will come within a year.");
    expect(S.home.town(norse, 3, 40, 'May')).toBe('3 people and 40 silver in May.');
    expect(S.goals.how.favour(norse)).toBe('Favour rises when you send what the Jarl asks: see the Jarl tab.');
    expect(errorText('funds', norse)).toBe('Not enough silver');
    expect(S.works.paid(norse, 5)).toBe('5 silver, paid when it starts');
    expect(S.end.lostText(norse)).toBe('Your debts passed 500 silver and the settlers have left.');
    expect(patronTab(norse)).toBe('Jarl');
  });
});

describe('what slice 2 left in Rome’s words', () => {
  it('the front page names the first town of the civilization chosen', () => {
    expect(S.home.none(textOf('rome'))).toBe('No saved games yet. Start your first town in the Valley below.');
    expect(S.home.none(textOf('norse'))).toBe('No saved games yet. Start your first town in the Fjord below.');
  });
  it('a Norse patron is sent a Norse gift, and Rome the old three', () => {
    expect(textOf('rome').gifts).toEqual(['A woven cloak', 'A fine horse', 'A gold torque']);
    const norse = textOf('norse').gifts;
    expect(norse).toHaveLength(3);
    for (const g of norse) expect(g).not.toMatch(/torque|woven cloak|horse\b|Roman|Rome/i);
    expect(norse.join()).not.toBe(textOf('rome').gifts.join());
  });
  it("a house card names its goods in the town's own tongue: ware, cloth, mead and brooches for the Norse; pots, oil, furniture and wine for Rome", () => {
    expect(['goods5', 'goods6', 'goods7', 'goods8'].map((k) => needLabel('norse', k as 'goods5'))).toEqual(['Soapstone ware', 'Cloth', 'Mead', 'Brooches']);
    expect(['goods5', 'goods6', 'goods7', 'goods8'].map((k) => needLabel('rome', k as 'goods5'))).toEqual(['Pots', 'Oil', 'Furniture', 'Wine']);
    expect(needLabel('norse', 'baths')).toBe('Baths');
  });
});
