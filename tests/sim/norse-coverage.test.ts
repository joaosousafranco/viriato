import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { civById } from '../../src/sim/civs';
import { LEVELS, offers } from '../../src/sim/levels';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { NORSE_GOODS, Good, Kind, T, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** Goods that are only brought in on purpose (Baltic and southern trade): nobody in the North makes them. */
const IMPORT_ONLY: Good[] = ['furs', 'amber', 'silver', 'ivory', 'beads'];
/** Goods nobody asks for yet: they are only kept as wealth. */
const NOT_SOLD: Good[] = ['ivory', 'beads'];

const norse = civById('norse');
const made = (g: Good): boolean => Object.values(norse.makes).includes(g);
const bought = (g: Good): boolean => PARTNERS.some((p) => p.sells[g]);
const sold = (g: Good): boolean => PARTNERS.some((p) => p.buys[g]) || Object.values(norse.uses).includes(g) || norse.houseGoods.includes(g);

describe('every Norse good has a way in and a way on', () => {
  it('can be got: made by a Norse building or sold by a partner', () => {
    for (const g of NORSE_GOODS) expect(made(g) || bought(g), `${g} cannot be got`).toBe(true);
  });
  it('can be used: bought by a partner, a workshop material or a house good, bar the listed few', () => {
    for (const g of NORSE_GOODS) if (!NOT_SOLD.includes(g)) expect(sold(g), `${g} has no use`).toBe(true);
  });
  it('import-only goods are not made by any Norse building; every other good is made', () => {
    for (const g of IMPORT_ONLY) expect(made(g), `${g} is made`).toBe(false);
    for (const g of NORSE_GOODS) if (!IMPORT_ONLY.includes(g)) expect(made(g), `${g} has no maker`).toBe(true);
  });
  it('furs and amber come from Birka; Hedeby sells amber too', () => {
    const p = (id: string) => PARTNERS.find((x) => x.id === id)!;
    expect(p('birka_p').sells.furs && p('birka_p').sells.amber).toBeTruthy();
    expect(p('hedeby_p').sells.amber).toBeTruthy();
  });
  it('stockfish is made, and Kaupang and Dyflin buy it', () => {
    expect(made('stockfish')).toBe(true);
    for (const id of ['kaupang_p', 'dyflin_p']) expect(PARTNERS.find((x) => x.id === id)!.buys.stockfish, id).toBeGreaterThan(0);
  });
});

describe('the fish rack', () => {
  it('is the Norse alone: the Fjord offers it, the Valley does not', () => {
    expect(offers('fjord', 'fishrack')).toBe(true);
    expect(offers('valley', 'fishrack')).toBe(false);
    expect(civById('rome').kinds).not.toContain('fishrack');
  });
  it('must stand beside water', () => {
    const s = town();
    s.civ = 'norse';
    expect(canPlace(s, 'fishrack', 14, 14)).not.toBeNull();
  });
  it('dries stockfish that reaches a store barn', () => {
    const s = town();
    s.civ = 'norse';
    s.level = 'fjord';
    settled(s, 8);
    for (let y = 33; y < 37; y++) for (let x = 12; x < 17; x++) s.tiles[idx(x, y)] = T.water;
    s.funds = 5000;
    const rack = beside(s, 'fishrack', 11);
    expect(rack.y).toBe(31);
    const store = beside(s, 'warehouse', 22);
    run(s, 3000, () => (store.goods.stockfish ?? 0) > 0);
    expect(store.goods.stockfish).toBeGreaterThan(0);
  });
});

describe('a Norse level never asks of its houses what it cannot supply', () => {
  const obtainable = (levelId: string, g: Good): boolean => {
    const l = LEVELS.find((x) => x.id === levelId)!;
    if (l.partners.some((p) => partnerById(p).sells[g])) return true;
    return Object.entries(norse.makes).some(([k, made]) => {
      if (made !== g || !offers(l.id, k as Kind)) return false;
      const material = norse.uses[k as Kind];
      return material === undefined || obtainable(levelId, material);
    });
  };
  it('every house good of every Norse level can be made or bought there (the brooches need a silver seller)', () => {
    for (const l of LEVELS.filter((x) => x.civ === 'norse'))
      for (const g of norse.houseGoods) expect(obtainable(l.id, g), `${l.id} cannot get ${g}`).toBe(true);
  });
});
