import { describe, expect, it } from 'vitest';
import { LEVELS as EVERY_LEVEL } from '../src/sim/levels';

const LEVELS = EVERY_LEVEL.filter((l) => l.civ === 'rome');
import { S } from '../src/ui/strings';
import { SITES } from '../src/ui/worldmap';

describe('what the levels are called', () => {
  it('shows Salacia, Pax Julia and Mons Herminius for the old ids, and the Valley as before', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(['valley', 'estuary', 'plain', 'mountain', 'mirobriga', 'balsa', 'vipasca', 'aeminium', 'bracara', 'emerita']);
    expect(S.levels.mirobriga.name).toBe('Mirobriga');
    expect(S.levels.balsa.name).toBe('Balsa');
    expect(S.levels.vipasca.name).toBe('Vipasca');
    expect(S.levels.aeminium.name).toBe('Aeminium');
    expect(S.levels.bracara.name).toBe('Bracara Augusta');
    expect(S.levels.emerita.name).toBe('Emerita Augusta');
    expect(S.levels.valley.name).toBe('The Valley');
    expect(S.levels.estuary.name).toBe('Salacia');
    expect(S.levels.plain.name).toBe('Pax Julia');
    expect(S.levels.mountain.name).toBe('Mons Herminius');
  });
  it('mentions no years in the level text', () => {
    for (const l of LEVELS) for (const text of [S.levels[l.id].line, S.levels[l.id].heading, ...S.levels[l.id].steps]) expect(text).not.toMatch(/\b\d{4}\b|\bBC\b|\bAD\b/);
  });
  it('puts Salacia on the Sado, at Alcacer do Sal', () => {
    expect(SITES.estuary).toEqual([-8.51, 38.37]);
  });
});
