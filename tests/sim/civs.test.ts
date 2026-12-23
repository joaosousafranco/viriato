import { describe, expect, it } from 'vitest';
import { CIVS, Civ, civById, contemporaries, isCivId, overlaps, relation } from '../../src/sim/civs';
import { LEVELS } from '../../src/sim/levels';
import { PARTNERS } from '../../src/sim/partners';
import { GOODS, KINDS, Kind } from '../../src/sim/types';
import { S, textOf } from '../../src/ui/strings';

const rome = civById('rome');
/** A made-up civilization, to prove the rules before there is a real second one. */
const made = (id: string, from: number, to: number): Civ => ({ ...rome, id: id as Civ['id'], from, to });

describe('time spans', () => {
  it('overlap when they touch, nest or cross, and not when they are apart', () => {
    expect(overlaps({ from: 1, to: 5 }, { from: 5, to: 9 })).toBe(true);
    expect(overlaps({ from: 1, to: 9 }, { from: 3, to: 4 })).toBe(true);
    expect(overlaps({ from: 1, to: 5 }, { from: 3, to: 9 })).toBe(true);
    expect(overlaps({ from: 1, to: 4 }, { from: 5, to: 9 })).toBe(false);
  });

  it('lists the other civilizations alive in the same years, never the civilization itself', () => {
    const early = made('early', -900, -300);
    const during = made('during', 100, 200);
    const late = made('late', 500, 900);
    expect(contemporaries(rome, [rome, early, during, late]).map((c) => c.id)).toEqual(['during']);
  });

  it('gives Rome a span that runs forwards', () => {
    expect(rome.from).toBeLessThan(rome.to);
  });
});

describe('how two civilizations deal with each other', () => {
  it('trade peacefully within one civilization, with no favour moved and no raids', () => {
    expect(relation(rome, rome)).toEqual({ trade: true, raids: false, favourPerRoute: 0 });
  });

  it('trade, raid and cost favour when they overlap', () => {
    const r = relation(rome, made('during', 100, 200))!;
    expect(r.trade).toBe(true);
    expect(r.raids).toBe(true);
    expect(r.favourPerRoute).toBeLessThan(0);
  });

  it('are strangers when they never lived at the same time', () => {
    expect(relation(rome, made('early', -900, -300))).toBeNull();
  });
});

describe('every civilization is complete', () => {
  it('has someone who builds each kind, and someone who makes each good', () => {
    for (const k of Object.keys(KINDS) as Kind[]) expect(CIVS.some((c) => c.kinds.includes(k)), k).toBe(true);
    for (const g of GOODS) expect(CIVS.some((c) => c.goods.includes(g)), g).toBe(true);
  });

  it('owns every level and every trade partner', () => {
    for (const l of LEVELS) expect(isCivId(l.civ), l.id).toBe(true);
    for (const p of PARTNERS) expect(isCivId(p.civ), p.id).toBe(true);
  });

  it('only offers a level partners it can trade with, and raiders it can be raided by', () => {
    for (const l of LEVELS) {
      const own = civById(l.civ);
      for (const id of l.partners) expect(relation(own, civById(PARTNERS.find((p) => p.id === id)!.civ))?.trade, `${l.id}:${id}`).toBe(true);
      for (const id of l.raiders ?? []) expect(id === own.id || relation(own, civById(id))?.raids, `${l.id}:${id}`).toBeTruthy();
    }
  });

  it('starts at a first level on step 1 that is its own', () => {
    for (const c of CIVS.filter((x) => x.playable)) {
      const first = LEVELS.find((l) => l.id === c.first)!;
      expect(first.step).toBe(1);
      expect(first.civ).toBe(c.id);
    }
  });

  it('has its name, its words and a name for each kind, good, level and partner', () => {
    for (const c of CIVS) {
      expect(S.civs[c.id].name).toBeTruthy();
      const t = textOf(c.id);
      for (const k of c.kinds) expect(t.tools[k], k).toBeTruthy();
      for (const g of c.goods) expect(t.goods[g], g).toBeTruthy();
      for (const l of LEVELS.filter((x) => x.civ === c.id)) expect(t.levels[l.id], l.id).toBeTruthy();
      for (const p of PARTNERS.filter((x) => x.civ === c.id)) expect(t.places[p.id], p.id).toBeTruthy();
    }
  });

  it("gives every civilization a non-empty name for every kind, good, level and partner it uses, and Rome's for every one in the game", () => {
    const blank = (v: unknown): boolean => {
      if (typeof v === 'string') return v.trim() === '';
      if (v && typeof v === 'object') return Object.values(v).some(blank);
      return true;
    };
    for (const c of CIVS) {
      const t = textOf(c.id);
      expect(blank(t.currency), `${c.id} currency`).toBe(false);
      expect(blank(t.patron), `${c.id} patron`).toBe(false);
      expect(t.ranks.length, `${c.id} ranks`).toBeGreaterThan(0);
      for (const k of c.kinds) expect(blank(t.tools[k]), `${c.id} ${k}`).toBe(false);
      for (const g of c.goods) expect(blank(t.goods[g]), `${c.id} ${g}`).toBe(false);
      for (const l of LEVELS.filter((x) => x.civ === c.id)) expect(blank(t.levels[l.id]), `${c.id} ${l.id}`).toBe(false);
      for (const p of PARTNERS.filter((x) => x.civ === c.id)) expect(blank(t.places[p.id]), `${c.id} ${p.id}`).toBe(false);
    }
    const rome = textOf('rome');
    for (const k of Object.keys(KINDS) as Kind[]) expect(blank(rome.tools[k]), k).toBe(false);
    for (const g of GOODS) expect(blank(rome.goods[g]), g).toBe(false);
    // Rome's table speaks for Rome's levels; a level of another civilization is read through that civilization's own
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) expect(blank(rome.levels[l.id]), l.id).toBe(false);
    for (const p of PARTNERS.filter((x) => x.civ === 'rome')) expect(blank(rome.places[p.id]), p.id).toBe(false);
  });

  it('falls back to Rome for an unknown civilization', () => {
    expect(isCivId('atlantis')).toBe(false);
    expect(civById('atlantis' as never).id).toBe('rome');
  });
});

describe('civilization ids', () => {
  it('resolve to a real civilization everywhere they are used, so a typo fails here', () => {
    const real = (id: string) => CIVS.some((c) => c.id === id);
    for (const l of LEVELS) {
      expect(real(l.civ), `level ${l.id}`).toBe(true);
      for (const r of l.raiders ?? []) expect(real(r), `raider of ${l.id}`).toBe(true);
    }
    for (const p of PARTNERS) expect(real(p.civ), `partner ${p.id}`).toBe(true);
  });
});

describe('a partner town speaks in its own civilization\'s words', () => {
  it('looks its name up through the partner\'s civ, not the player\'s', async () => {
    const { placeText } = await import('../../src/ui/strings');
    const norse = { ...textOf('rome'), places: { ostia: { name: 'Norse Ostia', line: 'x' } } } as unknown as ReturnType<typeof textOf>;
    const tables = (c: string) => (c === 'norse' ? norse : textOf('rome'));
    const civOf = () => 'norse' as Civ['id'];
    expect(placeText('ostia', civOf, tables).name).toBe('Norse Ostia');
  });

  it('reads Rome\'s partners from Rome\'s text by default', async () => {
    const { placeText } = await import('../../src/ui/strings');
    for (const p of PARTNERS) expect(placeText(p.id)).toBe(textOf(p.civ).places[p.id]);
  });
});

describe('the Norse and their neighbours (slice 2)', () => {
  const norse = () => civById('norse');
  it('the Norse live AD 793 to 1066 and never meet Rome', () => {
    expect([norse().from, norse().to]).toEqual([793, 1066]);
    expect(relation(rome, norse())).toBeNull();
  });
  it('al-Andalus overlaps the Norse: trade and raids, at a cost in favour', () => {
    const r = relation(norse(), civById('andalus'))!;
    expect(r.trade).toBe(true);
    expect(r.raids).toBe(true);
    expect(r.favourPerRoute).toBe(-2);
  });
  it('only Rome, Italia (its kin) and the Norse can be played', async () => {
    const { playableCivs } = await import('../../src/sim/civs');
    expect(playableCivs().map((c) => c.id)).toEqual(['rome', 'italia', 'norse']);
  });
  it('every playable civilization starts on its own step-1 level; the others start nowhere', () => {
    for (const c of CIVS) {
      if (!c.playable) {
        expect(c.first, c.id).toBeNull();
        continue;
      }
      const first = LEVELS.find((l) => l.id === c.first)!;
      expect(first.civ).toBe(c.id);
      expect(first.step).toBe(1);
    }
    expect(norse().first).toBe('fjord');
  });
  it('the Norse build none of the Roman-only kinds, and have Norse words for each kind they build', () => {
    for (const k of ['aqueduct', 'reservoir', 'fountain', 'orchard', 'cryptoporticus', 'greattheatre'] as const) expect(norse().kinds, k).not.toContain(k);
    const t = textOf('norse');
    for (const k of norse().kinds) expect(t.tools[k], k).toBeTruthy();
    expect(norse().pipedBaths).toBe(false);
    expect(rome.pipedBaths).toBe(true);
  });
  it('the Norse hold their own goods and Rome\'s timber, iron and arms, and build the workshops that make them', () => {
    expect(norse().goods).toEqual(expect.arrayContaining(['timber', 'ore', 'arms', 'cloth', 'mead', 'ware', 'brooches']));
    expect(norse().goods).not.toContain('pots');
    for (const k of ['claypit', 'pottery', 'oilpress', 'olivegrove', 'vineyard', 'winery', 'carpenter'] as const) expect(norse().kinds, k).toContain(k);
  });
  it('Rome is tinted not at all, and the Norse are', () => {
    expect(rome.tint).toBe(0xffffff);
    expect(norse().tint).not.toBe(0xffffff);
  });
});
