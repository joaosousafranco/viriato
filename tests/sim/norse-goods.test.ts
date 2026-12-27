import { describe, expect, it } from 'vitest';
import { FOREIGN_ROUTE_FAVOUR, civById, goodsOf, houseGoodOf, makesIn, usesIn } from '../../src/sim/civs';
import { LEVELS, createLevel, offers } from '../../src/sim/levels';
import { needs } from '../../src/sim/houses';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { openRoute, partnersOf } from '../../src/sim/trade';
import { GOODS, GameState, HOUSE_SLOTS, PRICES } from '../../src/sim/types';
import { GOODS_LOAD } from '../../src/sim/walkers';
import { beside, run, settled, town } from './helpers';

/** The test town (a valley with a road) lived in by Norse: its civilization is what decides the recipes. */
const norseTown = (): GameState => {
  const s = town();
  s.civ = 'norse';
  return s;
};
const NEW = ['soapstone', 'ware', 'wool', 'cloth', 'honey', 'mead', 'silver', 'brooches', 'stockfish', 'furs', 'amber', 'ivory', 'beads'] as const;

describe('the thirteen Norse goods', () => {
  it('exist, each with a price, and belong to the Norse only', () => {
    for (const g of NEW) {
      expect(GOODS, g).toContain(g);
      expect(PRICES[g], g).toBeGreaterThan(0);
      expect(civById('norse').goods, g).toContain(g);
      expect(civById('rome').goods, g).not.toContain(g);
    }
  });
  it('a Norse town holds iron (ore), timber and arms beside them, and no Roman good', () => {
    expect([...goodsOf({ civ: 'norse' })].sort()).toEqual([...NEW, 'timber', 'ore', 'arms'].sort());
  });
  it('fill the four house slots: ware, cloth, mead, brooches', () => {
    expect(HOUSE_SLOTS.map((k) => houseGoodOf('norse', k))).toEqual(['ware', 'cloth', 'mead', 'brooches']);
  });
});

describe('the Norse chains', () => {
  it('a sheepfold makes wool; a loom house turns wool into cloth', () => {
    expect(makesIn('norse', 'olivegrove')).toBe('wool');
    expect(makesIn('norse', 'oilpress')).toBe('cloth');
    expect(usesIn('norse', 'oilpress')).toBe('wool');
    const s = norseTown();
    settled(s, 8);
    const loom = beside(s, 'oilpress', 16);
    const store = beside(s, 'warehouse', 22);
    store.goods.wool = 20;
    run(s, 600, () => (loom.goods.wool ?? 0) > 0);
    expect(loom.goods.wool).toBeGreaterThan(0);
    run(s, 1500, () => (store.goods.cloth ?? 0) > 0);
    expect(store.goods.cloth).toBe(GOODS_LOAD);
  });
  it('a bee yard makes honey; a mead brewery makes mead from honey alone', () => {
    expect(makesIn('norse', 'vineyard')).toBe('honey');
    expect(makesIn('norse', 'winery')).toBe('mead');
    expect(usesIn('norse', 'winery')).toBe('honey');
  });
  it('a quarry digs soapstone; a stone carver makes ware from it', () => {
    expect(makesIn('norse', 'claypit')).toBe('soapstone');
    expect(makesIn('norse', 'pottery')).toBe('ware');
    expect(usesIn('norse', 'pottery')).toBe('soapstone');
    const s = norseTown();
    settled(s, 8);
    beside(s, 'claypit', 16);
    const carver = beside(s, 'pottery', 19);
    const store = beside(s, 'warehouse', 22);
    run(s, 1800, () => (store.goods.ware ?? 0) > 0);
    expect(carver.goods.soapstone ?? 0).toBeGreaterThanOrEqual(0);
    expect(store.goods.ware).toBe(GOODS_LOAD);
  });
  it('a silversmith makes brooches from silver, and a bog-iron pit makes iron that the smithy forges into arms', () => {
    expect(makesIn('norse', 'carpenter')).toBe('brooches');
    expect(usesIn('norse', 'carpenter')).toBe('silver');
    expect(makesIn('norse', 'mine')).toBe('ore');
    expect(usesIn('norse', 'smithy')).toBe('ore');
    expect(makesIn('norse', 'smithy')).toBe('arms');
  });
  it('Rome keeps its own recipes beside them', () => {
    expect(makesIn('rome', 'pottery')).toBe('pots');
    expect(makesIn('rome', 'olivegrove')).toBe('olives');
  });
});

describe('a Norse house grows past level 4 on its own goods', () => {
  it('level 5 asks for ware and not pots; level 8 for brooches', () => {
    const s = norseTown();
    const [h] = settled(s, 1, 7, 4);
    h.goods.pots = 5;
    expect(needs(s, h).goods5).toBe(false);
    h.goods.ware = 1;
    expect(needs(s, h).goods5).toBe(true);
    expect(needs(s, h).goods8).toBe(false);
    h.goods.brooches = 1;
    expect(needs(s, h).goods8).toBe(true);
  });
  it("a Norse market's seller leaves ware, cloth, mead and brooches and no Roman good", () => {
    const s = norseTown();
    const hs = settled(s, 8, 7, 4);
    beside(s, 'market', 16);
    const store = beside(s, 'warehouse', 22);
    store.goods.ware = 24;
    store.goods.pots = 24;
    run(s, 2000, () => hs.some((h) => (h.goods.ware ?? 0) > 0));
    expect(hs.some((h) => (h.goods.ware ?? 0) > 0)).toBe(true);
    expect(hs.every((h) => (h.goods.pots ?? 0) === 0)).toBe(true);
  });
  it('a house at level 7 keeps its level with ware, cloth, mead and brooches in hand', () => {
    const s = norseTown();
    const [h] = settled(s, 1, 7, 4, { needs: 'all' });
    expect(houseGoodOf(s.civ, 'goods8')).toBe('brooches');
    expect(HOUSE_SLOTS.every((k) => needs(s, h)[k])).toBe(true);
  });
});

describe('the Fjord offers the chains', () => {
  it('every Norse workshop role is offered', () => {
    for (const k of ['olivegrove', 'vineyard', 'claypit', 'pottery', 'oilpress', 'winery', 'carpenter'] as const) expect(civById('norse').kinds, k).toContain(k);
    for (const k of ['olivegrove', 'vineyard', 'claypit', 'pottery', 'oilpress', 'winery', 'mine', 'smithy', 'lumberyard'] as const) expect(offers('fjord', k), k).toBe(true);
  });
  it('a silversmith is offered only where a partner sells silver', () => {
    expect(partnersOf(createLevel('fjord')).some((p) => p.sells.silver)).toBe(true);
    expect(offers('fjord', 'carpenter')).toBe(true);
    // the same level with no silver on sale would not offer it
    const fjord = LEVELS.find((l) => l.id === 'fjord')!;
    const kept = fjord.partners;
    fjord.partners = ['kaupang_p'];
    try {
      expect(offers('fjord', 'carpenter')).toBe(false);
    } finally {
      fjord.partners = kept;
    }
  });
  it('Rome still offers its carpenter and every workshop it did', () => {
    for (const k of ['carpenter', 'pottery', 'oilpress', 'winery'] as const) expect(offers('valley', k), k).toBe(true);
  });
});

describe('the partners', () => {
  const norse = ['kaupang_p', 'ribe_p', 'hedeby_p', 'birka_p', 'dyflin_p', 'aldeigja_p'];
  const moors = ['ishbiliya', 'ushbuna', 'qadis', 'qurtuba'];
  it('six Norse and four al-Andalus towns exist, with the confirmed ids', () => {
    expect(PARTNERS.filter((p) => p.civ === 'norse' && !p.unfound).map((p) => p.id)).toEqual(norse);
    expect(PARTNERS.filter((p) => p.civ === 'andalus').map((p) => p.id)).toEqual(moors);
  });
  it('every partner deals only in goods of its own civilization, and of the Norse (who trade with it)', () => {
    for (const p of PARTNERS.filter((x) => x.civ !== 'rome' && x.civ !== 'italia'))
      for (const g of [...Object.keys(p.sells), ...Object.keys(p.buys)] as (keyof typeof PRICES)[]) {
        expect(civById(p.civ).goods, `${p.id} ${g}`).toContain(g);
        expect(civById('norse').goods, `${p.id} ${g}`).toContain(g);
      }
  });
  it('every Norse level has only Norse or al-Andalus partners, and the Fjord has some', () => {
    for (const l of LEVELS.filter((x) => x.civ === 'norse')) for (const id of l.partners) expect(['norse', 'andalus'], `${l.id} ${id}`).toContain(partnerById(id).civ);
    expect(createLevel('fjord') && LEVELS.find((l) => l.id === 'fjord')!.partners.length).toBeGreaterThanOrEqual(2);
  });
  it('the Fjord reaches no Rome partner, and a Roman level no Norse one', () => {
    expect(partnersOf(createLevel('fjord')).some((p) => p.civ === 'rome')).toBe(false);
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) expect(l.partners.every((id) => partnerById(id).civ === 'rome'), l.id).toBe(true);
  });
  it('opening a route to al-Andalus from a Norse town costs 2 favour; a Norse partner costs none', () => {
    expect(FOREIGN_ROUTE_FAVOUR).toBe(-2);
    const s = createLevel('fjord');
    s.funds = 5000;
    s.favour = 50;
    const fjord = LEVELS.find((l) => l.id === 'fjord')!;
    const kept = fjord.partners;
    fjord.partners = ['kaupang_p', 'ishbiliya'];
    try {
      expect(openRoute(s, 'kaupang_p')).toBe(true);
      expect(s.favour).toBe(50);
      expect(openRoute(s, 'ishbiliya')).toBe(true);
      expect(s.favour).toBe(48);
    } finally {
      fjord.partners = kept;
    }
  });
});
