import { describe, expect, it } from 'vitest';
import { playableCivs } from '../src/sim/civs';
import { LEVELS } from '../src/sim/levels';
import { PARTNERS } from '../src/sim/partners';
import { GODS } from '../src/sim/types';
import { S, placeText, textOf } from '../src/ui/strings';

describe('the words of the Italia campaign', () => {
  const t = textOf('italia');
  it('names every level, with a line, a briefing, and a line of history', () => {
    for (const l of LEVELS.filter((x) => x.civ === 'italia')) {
      const w = t.levels[l.id];
      expect(w.name, l.id).toBeTruthy();
      expect(w.line.length, l.id).toBeGreaterThan(20);
      expect(w.heading, l.id).toBeTruthy();
      expect(w.steps.length, l.id).toBeGreaterThanOrEqual(3);
      expect(w.history?.length ?? 0, `${l.id} history`).toBeGreaterThan(40);
    }
  });
  it('names and describes every Italia town', () => {
    for (const p of PARTNERS.filter((x) => x.civ === 'italia')) {
      expect(placeText(p.id).name, p.id).toBeTruthy();
      expect(placeText(p.id).line, p.id).toBeTruthy();
    }
  });
  it('is ruled by the Senate and keeps Roman gods in the four slots', () => {
    expect(t.patron).toBe('the Senate');
    expect(t.start).toBe('the Palatine');
    expect(t.mapLabel).toBe('Map of Italy and its neighbours');
    expect(t.gods.names.ataegina).toBe('Ceres');
    expect(t.gods.names.nabia).toBe('Neptunus');
    expect(t.gods.names.bandua).toBe('Mars');
    expect(t.gods.names.endovelicus).toBe('Aesculapius');
    for (const g of GODS) for (const table of [t.gods.domains, t.gods.blessing, t.gods.wrath, t.gods.taken]) expect(table[g].length).toBeGreaterThan(5);
    expect(t.ranks).toHaveLength(textOf('rome').ranks.length);
    expect(t.gifts).toHaveLength(3);
    expect(t.gifts.join()).not.toBe(textOf('rome').gifts.join());
  });
  it('keeps Rome’s buildings and goods, and never names Viriato', () => {
    expect(t.tools).toBe(textOf('rome').tools);
    expect(t.goods).toBe(textOf('rome').goods);
    const all = JSON.stringify([...LEVELS.filter((l) => l.civ === 'italia').map((l) => t.levels[l.id]), t.patron, t.gods.names]);
    expect(all).not.toMatch(/Viriato|Lusitan/);
  });
});

describe('Lusitania is the name of the campaign that used to be Rome’s', () => {
  it('reads Lusitania on its card, and says Lusitania in no line that names the campaign Rome', () => {
    expect(S.civs.rome.name).toBe('Lusitania');
    expect(S.civs.italia.name).toBe('Italia');
    expect(S.civs.rome.line).toContain('Lusitania');
  });
  it('gives every level of Lusitania and of Italia a line of history', () => {
    for (const civ of ['rome', 'italia'] as const)
      for (const l of LEVELS.filter((x) => x.civ === civ)) expect(textOf(civ).levels[l.id].history?.length ?? 0, `${civ}/${l.id}`).toBeGreaterThan(40);
  });
  it('says no level of Lusitania belongs to "the Rome campaign"', () => {
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) {
      const w = textOf('rome').levels[l.id];
      expect(JSON.stringify(w), l.id).not.toMatch(/Rome campaign/i);
    }
  });
  it('plays three campaigns, in the order Lusitania, Italia and the Vikings', () => {
    expect(playableCivs().map((c) => S.civs[c.id].name)).toEqual(['Lusitania', 'Italia', 'Vikings']);
  });
});
