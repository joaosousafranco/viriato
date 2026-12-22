import { describe, expect, it } from 'vitest';
import { civById, goodsOf, houseGoodOf, makesIn, usesIn } from '../../src/sim/civs';
import { createLevel } from '../../src/sim/levels';
import { CONSUMES, HOUSE_SLOTS, KINDS, Kind, PRODUCES } from '../../src/sim/types';

describe('recipes and house goods are read per civilization, and Rome is unchanged', () => {
  it("Rome's recipes are the old tables", () => {
    for (const k of Object.keys(KINDS) as Kind[]) {
      expect(makesIn('rome', k), k).toBe(PRODUCES[k]);
      expect(usesIn('rome', k), k).toBe(CONSUMES[k]);
    }
  });
  it("Rome's four house goods fill the four slots in order", () => {
    expect(HOUSE_SLOTS.map((s) => houseGoodOf('rome', s))).toEqual(['pots', 'oil', 'furniture', 'wine']);
  });
  it('a Rome town holds exactly the ten Roman goods, in order', () => {
    expect(goodsOf(createLevel('valley'))).toEqual(['clay', 'pots', 'olives', 'oil', 'grapes', 'wine', 'timber', 'furniture', 'ore', 'arms']);
  });
  it('a civilization with no recipe for a kind makes nothing there', () => {
    expect(makesIn('andalus', 'pottery')).toBeUndefined();
    expect(houseGoodOf('andalus', 'goods5')).toBeUndefined();
    expect(civById('andalus').goods).toEqual([]);
  });
});
