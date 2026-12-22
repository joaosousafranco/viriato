import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, SAVE_KEY, Store } from '../../src/save/save';
import { CIVS, civById, houseGoodOf, makesIn, usesIn } from '../../src/sim/civs';
import { LEVELS, createLevel, offers } from '../../src/sim/levels';
import { needs } from '../../src/sim/houses';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { openRoute } from '../../src/sim/trade';
import { CONSUMES, GOODS, GameState, HOUSE_SLOTS, NORSE_GOODS, PRODUCES, ROMAN_GOODS } from '../../src/sim/types';
import { step } from '../../src/sim/step';
import { textOf } from '../../src/ui/strings';
import { beside, run, settled, town } from './helpers';

const memory = (): Store & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const norseLevels = LEVELS.filter((l) => l.civ === 'norse');
const withPartners = <T>(id: string, partners: string[], f: () => T): T => {
  const l = LEVELS.find((x) => x.id === id)!;
  const kept = l.partners;
  l.partners = partners as typeof l.partners;
  try {
    return f();
  } finally {
    l.partners = kept;
  }
};

describe('(a) Rome is exactly as it was before the civilization refactor', () => {
  // The table as it stood in b0de640, written out so a change to it must be deliberate.
  const KNOWN_PRODUCES = { farm: 'food', orchard: 'food', pigfarm: 'food', fishery: 'food', claypit: 'clay', olivegrove: 'olives', vineyard: 'grapes', lumberyard: 'timber', mine: 'ore', pottery: 'pots', oilpress: 'oil', winery: 'wine', carpenter: 'furniture', smithy: 'arms' };
  const KNOWN_CONSUMES = { pottery: 'clay', oilpress: 'olives', winery: 'grapes', carpenter: 'timber', smithy: 'ore' };
  const KNOWN_GOODS = ['clay', 'pots', 'olives', 'oil', 'grapes', 'wine', 'timber', 'furniture', 'ore', 'arms'];
  it('the recipe tables, goods list and house goods match the known table', () => {
    expect(PRODUCES).toEqual(KNOWN_PRODUCES);
    expect(CONSUMES).toEqual(KNOWN_CONSUMES);
    expect(ROMAN_GOODS).toEqual(KNOWN_GOODS);
    expect(civById('rome').goods).toEqual(KNOWN_GOODS);
    expect(civById('rome').houseGoods).toEqual(['pots', 'oil', 'furniture', 'wine']);
    expect(HOUSE_SLOTS.map((k) => houseGoodOf('rome', k))).toEqual(['pots', 'oil', 'furniture', 'wine']);
  });
  it('the civ lookups agree with the tables for every kind', () => {
    for (const k of Object.keys(KNOWN_PRODUCES)) expect(makesIn('rome', k as keyof typeof PRODUCES), k).toBe(PRODUCES[k as keyof typeof PRODUCES]);
    for (const k of Object.keys(KNOWN_CONSUMES)) expect(usesIn('rome', k as keyof typeof CONSUMES), k).toBe(CONSUMES[k as keyof typeof CONSUMES]);
  });
  it('a Roman house asks for pots, oil, furniture and wine at levels 5 to 8, and a Norse good does not satisfy it', () => {
    const s = town();
    const [h] = settled(s, 1, 7, 4);
    for (const g of NORSE_GOODS) h.goods[g] = 9;
    for (const k of HOUSE_SLOTS) expect(needs(s, h)[k], k).toBe(false);
    h.goods.pots = 1;
    h.goods.oil = 1;
    h.goods.furniture = 1;
    h.goods.wine = 1;
    for (const k of HOUSE_SLOTS) expect(needs(s, h)[k], k).toBe(true);
  });
});

describe('(b) every Norse good has a source', () => {
  /** Goods nothing in the Fjord yields yet; each is a known gap (stockfish waits for the fish rack), so the list must shrink, never grow unseen. */
  const PENDING: string[] = [];
  const sources = (g: string): string[] => {
    const out: string[] = [];
    for (const l of norseLevels) {
      for (const [k, made] of Object.entries(civById('norse').makes)) if (made === g && offers(l.id, k as never)) out.push(`${l.id}:${k}`);
      for (const p of l.partners) if (partnerById(p).sells[g as 'ore']) out.push(`${l.id}:${p}`);
    }
    return out;
  };
  it('every Norse good is made in an offered building or sold by a partner of some Norse level, bar the pending ones', () => {
    const unsourced = NORSE_GOODS.filter((g) => sources(g).length === 0).sort();
    expect(unsourced).toEqual([...PENDING].sort());
  });
  it('the pending goods are all priced and Norse, so they are not typos', () => {
    for (const g of PENDING) expect(NORSE_GOODS).toContain(g);
  });
  it('stockfish is made by the fish rack and bought by Kaupang and Dyflin', () => {
    expect(civById('norse').makes.fishrack).toBe('stockfish');
    expect(PARTNERS.filter((p) => p.buys.stockfish).map((p) => p.id).sort()).toEqual(['dyflin_p', 'kaupang_p']);
  });
  it('the four house goods are each makeable or buyable on the Fjord, so level 8 can be reached', () => {
    for (const g of civById('norse').houseGoods) expect(sources(g).length, g).toBeGreaterThan(0);
  });
});

describe('(c) a Norse house levels 5 to 8 on Norse goods only', () => {
  const norse = (): GameState => {
    const s = town();
    s.civ = 'norse';
    return s;
  };
  it('asks for ware, cloth, mead, brooches; every Roman house good is ignored', () => {
    const s = norse();
    const [h] = settled(s, 1, 7, 4);
    for (const g of ROMAN_GOODS) h.goods[g] = 9;
    for (const k of HOUSE_SLOTS) expect(needs(s, h)[k], k).toBe(false);
    const want = ['ware', 'cloth', 'mead', 'brooches'] as const;
    HOUSE_SLOTS.forEach((k, i) => {
      h.goods[want[i]] = 1;
      expect(needs(s, h)[k], k).toBe(true);
    });
  });
  it('a small town grows to level 5 only when ware is supplied, and Roman pots do not do it', () => {
    const grow = (good: 'ware' | 'pots'): number => {
      const s = norse();
      const hs = settled(s, 4, 7, 4, { needs: 'all' });
      // every service is met for good; only the goods are taken away, to be supplied by the market
      for (const h of hs) h.goods = {};
      beside(s, 'market', 16);
      const store = beside(s, 'warehouse', 22);
      store.goods[good] = 60;
      // keep food and services up by hand so only the goods decide the level
      let top = 0;
      for (let i = 0; i < 40; i++) {
        for (const h of hs) {
          h.food = 1e6;
          for (const k of ['water', 'shrine', 'baths', 'health', 'school', 'fun', 'groom', 'books', 'games', 'races'] as const) h[k] = 1e6;
        }
        run(s, 100);
        top = Math.max(top, ...hs.map((h) => h.level));
      }
      return top;
    };
    expect(grow('pots')).toBe(4);
    expect(grow('ware')).toBeGreaterThanOrEqual(5);
  });
  it('houses stocked with ware are fed it from the market and hold no Roman good', () => {
    const s = norse();
    const hs = settled(s, 4, 7, 4);
    beside(s, 'market', 16);
    const store = beside(s, 'warehouse', 22);
    store.goods.ware = 24;
    store.goods.pots = 24;
    run(s, 3000, () => hs.some((h) => (h.goods.ware ?? 0) > 0));
    for (const h of hs) for (const g of ROMAN_GOODS) expect(h.goods[g] ?? 0, g).toBe(0);
  });
});

describe('(d) partners and favour', () => {
  it('each Norse level has only Norse partners, or al-Andalus ones on a coast level', () => {
    expect(norseLevels.length).toBeGreaterThan(0);
    for (const l of norseLevels)
      for (const id of l.partners) {
        const civ = partnerById(id).civ;
        expect(['norse', 'andalus'], `${l.id} ${id}`).toContain(civ);
        if (civ === 'andalus') expect(l.land.coast, `${l.id} ${id} needs a coast`).toBeTruthy();
      }
  });
  it('an al-Andalus route costs exactly 2 favour and a Norse one 0, on a fresh Fjord town, whichever is opened first', () => {
    for (const order of [['kaupang_p', 'ishbiliya'], ['ishbiliya', 'kaupang_p']]) {
      withPartners('fjord', ['kaupang_p', 'ishbiliya'], () => {
        const s = createLevel('fjord');
        s.funds = 5000;
        s.favour = 50;
        const cost: number[] = [];
        for (const id of order) {
          const before = s.favour;
          expect(openRoute(s, id as 'ishbiliya')).toBe(true);
          cost.push(before - s.favour);
        }
        expect(cost).toEqual(order.map((id) => (id === 'ishbiliya' ? 2 : 0)));
      });
    }
  });
  it('a Roman partner cannot be opened from the Fjord', () => {
    const s = createLevel('fjord');
    s.funds = 5000;
    expect(openRoute(s, 'ostia')).toBe(false);
    expect(s.routes).toEqual([]);
  });
});

describe('(e) the silversmith needs a seller of silver', () => {
  it('is offered with each silver seller alone, and not with partners that sell none', () => {
    const sellers = PARTNERS.filter((p) => p.sells.silver && ['norse', 'andalus'].includes(p.civ)).map((p) => p.id);
    expect(sellers.length).toBeGreaterThan(1);
    for (const id of sellers) expect(withPartners('fjord', [id], () => offers('fjord', 'carpenter')), id).toBe(true);
    const none = PARTNERS.filter((p) => !p.sells.silver && p.civ === 'norse').map((p) => p.id);
    for (const id of none) expect(withPartners('fjord', [id], () => offers('fjord', 'carpenter')), id).toBe(false);
    expect(withPartners('fjord', [], () => offers('fjord', 'carpenter'))).toBe(false);
  });
  it("Rome's carpenter, whose timber Rome makes, needs no partner", () => {
    expect(offers('valley', 'carpenter')).toBe(true);
  });
});

describe('(f) ids are unique and named in their civ text', () => {
  it('good ids are unique, and each is named in a civilization text table that owns it', () => {
    expect(new Set(GOODS).size).toBe(GOODS.length);
    for (const c of CIVS.filter((x) => x.id !== 'andalus' || x.goods.length))
      for (const g of c.goods) expect(textOf(c.id).goods[g], `${c.id} ${g}`).toBeTruthy();
  });
  it('partner ids are unique, and each has a name and line in its own civ table', () => {
    const ids = PARTNERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PARTNERS) {
      const t = textOf(p.civ).places[p.id];
      expect(t?.name, p.id).toBeTruthy();
      expect(t?.line, p.id).toBeTruthy();
    }
  });
  it('no partner id collides with a level id, and every level partner exists', () => {
    const levels = new Set(LEVELS.map((l) => l.id as string));
    for (const p of PARTNERS) expect(levels.has(p.id), p.id).toBe(false);
    for (const l of LEVELS) for (const id of l.partners) expect(partnerById(id), `${l.id} ${id}`).toBeTruthy();
  });
  it("every good a partner deals in is one of its civilization's goods", () => {
    for (const p of PARTNERS) for (const g of [...Object.keys(p.sells), ...Object.keys(p.buys)]) expect(civById(p.civ).goods, `${p.id} ${g}`).toContain(g);
  });
});

describe('(g) an old Rome save keeps its ten goods in order', () => {
  it('loads with ROMAN_GOODS order, civ rome, and a warehouse stock it had', () => {
    const s = town();
    const w = beside(s, 'warehouse', 22);
    ROMAN_GOODS.forEach((g, i) => (w.goods[g] = i + 1));
    const store = memory();
    saveGame(s, store);
    const raw = JSON.parse(store.data[SAVE_KEY]);
    delete raw.civ; // saves from before civilizations
    store.data[SAVE_KEY] = JSON.stringify(raw);
    const r = loadGame('valley', store);
    if (!r.ok) throw new Error('should load');
    expect(r.state.civ).toBe('rome');
    const loaded = r.state.buildings.find((b) => b.id === w.id)!;
    expect(Object.keys(loaded.goods)).toEqual([...ROMAN_GOODS]);
    expect(ROMAN_GOODS.map((g) => loaded.goods[g])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(GOODS.slice(0, 10)).toEqual([...ROMAN_GOODS]);
    expect(Object.keys(r.state.trade)).toEqual(Object.keys(s.trade));
  });
});

describe('(h) the Fjord with trade is deterministic', () => {
  const fjordRun = (): GameState => {
    const s = createLevel('fjord');
    s.funds = 20000;
    s.favour = 60;
    s.wonOnce = true;
    s.civ = 'norse';
    for (const id of ['kaupang_p', 'ribe_p', 'hedeby_p'] as const) openRoute(s, id);
    for (const g of ['ore', 'furs', 'silver', 'beads'] as const) s.trade[g] = 'import';
    for (const g of ['cloth', 'ware', 'wool', 'mead'] as const) s.trade[g] = 'export';
    for (let i = 0; i < 4000; i++) step(s);
    return s;
  };
  it('two runs of the same town with open routes and trade settings end identical', () => {
    const a = fjordRun();
    const b = fjordRun();
    expect(a.routes.length).toBe(3);
    expect(b).toEqual(a);
  });
});
