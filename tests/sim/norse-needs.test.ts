import { describe, expect, it } from 'vitest';
import { LEVEL_NEEDS, levelNeeds } from '../../src/sim/houses';
import { houseGoodOf } from '../../src/sim/civs';
import { HOUSE_SLOTS, HouseSlot } from '../../src/sim/types';

describe('what a house asks for, by civilization', () => {
  it('Rome asks for every need', () => {
    for (let l = 0; l < LEVEL_NEEDS.length; l++) expect(levelNeeds('rome', l)).toEqual(LEVEL_NEEDS[l]);
  });
  it('a civilization is never asked for a house good it has none of', () => {
    for (const civ of ['rome', 'norse'] as const)
      for (let l = 0; l < LEVEL_NEEDS.length; l++)
        for (const k of levelNeeds(civ, l)) if ((HOUSE_SLOTS as readonly string[]).includes(k)) expect(houseGoodOf(civ, k as HouseSlot)).toBeDefined();
  });
});
