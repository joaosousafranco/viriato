import { describe, expect, it } from 'vitest';
import { canPlace, place } from '../../src/sim/build';
import { roadNextTo } from '../../src/sim/paths';
import { LEVELS, levelOf } from '../../src/sim/levels';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { ENSLAVED_WORK, UNREST_WARN, buyEnslaved, canBuy, canSell, hasSlavery, sellEnslaved, setAllowed } from '../../src/sim/slavery';
import { openRoute } from '../../src/sim/trade';
import { stepStaffing } from '../../src/sim/economy';
import { CREW, RAID_CAPTIVES, captivesOf, sail } from '../../src/sim/voyages';
import { GameState, KINDS, MAP_SIZE, TICKS_PER_MONTH } from '../../src/sim/types';
import { advisorTabs } from '../../src/ui/advisor';
import '../../src/ui/labour';
import { noticeText } from '../../src/ui/notice';
import { S, slaveryOf, textOf } from '../../src/ui/strings';
import { beside, run } from './helpers';
import { harbour, stock } from './voyage-helpers';

const month = (n: number): number => n * TICKS_PER_MONTH;
function withShip(houses = 12) {
  const h = harbour(houses);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  return h;
}
const home = (s: GameState): void => void run(s, month(30), () => s.voyages.every((v) => v.phase === 'landing'));
/** A raid on Hedeby that comes home. */
function raid(houses = 12) {
  const h = withShip(houses);
  h.s.tick = month(2);
  const v = sail(h.s, h.shed, 'raid', 'hedeby_p')!;
  v.lost = false;
  return { ...h, v };
}

describe('a Norse town keeps thralls', () => {
  it('has slavery, and a list of work for them', () => {
    expect(hasSlavery(harbour().s)).toBe(true);
    expect(ENSLAVED_WORK.norse).toContain('fishrack');
  });
  it('shows the Labour tab', () => {
    expect(advisorTabs().find((t) => t.id === 'labour')!.shown!(harbour().s)).toBe(true);
  });
  it('speaks of thralls, not of the enslaved', () => {
    const t = slaveryOf('norse');
    expect(textOf('norse').bonded.many).toBe('thralls');
    expect(JSON.stringify(t)).toMatch(/thrall/i);
    expect(t.head).not.toMatch(/enslaved/i);
    expect(slaveryOf('rome')).toBe(S.slavery);
  });
  it('names its remedy in the risk line, before it turns red and after', () => {
    const t = textOf('norse');
    const T = slaveryOf('norse');
    for (const line of [T.remedy(t), T.remedyHigh(t)]) {
      expect(line).toContain(t.posts.prefecture);
      expect(line).toContain('storehouses');
      expect(line).toMatch(/thrall/i);
      expect(line).not.toMatch(/enslaved/i);
    }
    expect(UNREST_WARN).toBe(70);
  });
  it('is told of unrest, flight and revolt in Norse words', () => {
    const s = harbour().s;
    for (const n of ['enslavedWarn', 'captives', 'revolt', 'flight'] as const) {
      expect(noticeText(s, n)).toMatch(/thrall/i);
      expect(noticeText(s, n)).not.toMatch(/enslaved/i);
    }
    expect(noticeText(s, 'enslavedWarn')).toContain(textOf('norse').posts.prefecture);
  });
});

describe('captives from a raid', () => {
  it('a raid that comes home brings thralls into the pool, and the news says how many', () => {
    const { s, v } = raid();
    expect(s.enslaved.people).toBe(0);
    const n = captivesOf(v);
    expect(n).toBeGreaterThan(0);
    home(s);
    expect(s.enslaved.people).toBe(n);
    expect(s.news).toContain(`thralls:${n}`);
    expect(noticeText(s, `thralls:${n}`)).toContain(String(n));
    expect(noticeText(s, `thralls:${n}`)).toMatch(/thrall/i);
  });
  it('is a small number scaled by hash: about RAID_CAPTIVES a hand, never the whole crew', () => {
    const { v } = raid();
    for (let i = 0; i < 200; i++) {
      const n = captivesOf({ ...v, id: v.id + i });
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(Math.round(RAID_CAPTIVES * CREW.raid * (0.6 + 0.8)));
    }
    expect(captivesOf(v)).toBe(captivesOf({ ...v }));
  });
  it('a lost raid brings none, and a trading voyage brings none', () => {
    const lost = withShip();
    lost.s.tick = month(2);
    sail(lost.s, lost.shed, 'raid', 'hedeby_p')!.lost = true;
    home(lost.s);
    expect(lost.s.enslaved.people).toBe(0);
    const trade = withShip();
    trade.s.tick = month(2);
    openRoute(trade.s, 'ribe_p');
    const v = sail(trade.s, trade.shed, 'trade', 'ribe_p')!;
    v.lost = false;
    home(trade.s);
    expect(trade.s.enslaved.people).toBe(0);
  });
  it('they walk off the quay when a work place waits for them', () => {
    const { s, shed } = raid(4);
    beside(s, 'claypit');
    setAllowed(s, 'claypit', true);
    home(s);
    expect(s.news.some((n) => n.startsWith('thralls:'))).toBe(true);
    const w = s.walkers.find((x) => x.role === 'bought');
    expect(w).toBeDefined();
    // spawned on the road tile beside the shed, so at most a step or two along when the voyage is seen home
    const quay = roadNextTo(s, shed)!;
    const d = (a: number, b: number): number => Math.abs((a % MAP_SIZE) - (b % MAP_SIZE)) + Math.abs(Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));
    expect(d(w!.path[0], quay)).toBeLessThanOrEqual(2);
  });
});

describe('Norse partners trade in thralls', () => {
  it('a live Norse level has a partner that buys thralls, and a route to it opens like the others', () => {
    const buyers = LEVELS.filter((l) => l.civ === 'norse').flatMap((l) => l.partners.map((id) => ({ level: l.id, id }))).filter((x) => partnerById(x.id).slaves?.buys);
    expect(buyers).toContainEqual({ level: 'fjord', id: 'birka_p' });
    const { s } = harbour();
    s.funds = 5000;
    const before = s.funds;
    expect(openRoute(s, 'birka_p')).toBe(true);
    expect(s.routes).toContain('birka_p');
    expect(s.funds).toBe(before - partnerById('birka_p').fee);
  });
  const norse = PARTNERS.filter((p) => p.civ === 'norse');
  it('Hedeby and Dyflin sell, Birka buys, at the price Rome pays', () => {
    expect(partnerById('hedeby_p').slaves!.sells).toBeGreaterThan(0);
    expect(partnerById('dyflin_p').slaves!.sells).toBeGreaterThan(0);
    expect(partnerById('birka_p').slaves!.buys).toBeGreaterThan(0);
    for (const id of ['hedeby_p', 'dyflin_p', 'birka_p'] as const) expect(partnerById(id).slaves!.price).toBeGreaterThanOrEqual(110);
    for (const id of ['hedeby_p', 'dyflin_p', 'birka_p'] as const) expect(partnerById(id).slaves!.price).toBeLessThanOrEqual(120);
    expect(norse.filter((p) => p.slaves).map((p) => p.id).sort()).toEqual(['birka_p', 'dyflin_p', 'hedeby_p']);
  });
  it('thralls can be bought from Hedeby on an open route, and sold where they are bought', () => {
    const { s } = harbour();
    s.funds = 5000;
    expect(canBuy(s, 'hedeby_p')).toBe(0); // the route is not open
    openRoute(s, 'hedeby_p');
    expect(canBuy(s, 'hedeby_p')).toBeGreaterThan(0);
    const price = partnerById('hedeby_p').slaves!.price;
    const funds = s.funds;
    expect(buyEnslaved(s, 'hedeby_p', 4)).toBe(4);
    expect(s.enslaved.people).toBe(4);
    expect(s.funds).toBe(funds - 4 * price);
    expect(canSell(s, 'hedeby_p')).toBe(0); // Hedeby does not buy
  });
  it('Dyflin sells and Birka buys, where a level offers them', () => {
    const { s } = harbour();
    const level = levelOf(s);
    const had = [...level.partners];
    level.partners.push('dyflin_p', 'birka_p');
    try {
      s.funds = 9000;
      openRoute(s, 'dyflin_p');
      openRoute(s, 'birka_p');
      expect(canBuy(s, 'dyflin_p')).toBeGreaterThan(0);
      expect(canBuy(s, 'birka_p')).toBe(0);
      buyEnslaved(s, 'dyflin_p', 6);
      expect(canSell(s, 'birka_p')).toBeGreaterThan(0);
      const funds = s.funds;
      expect(sellEnslaved(s, 'birka_p', 2)).toBe(2);
      expect(s.funds).toBeGreaterThan(funds);
      expect(s.enslaved.people).toBe(4);
    } finally {
      level.partners.length = 0;
      level.partners.push(...had);
    }
  });
});

/** Ten years of a Fjord town with one barley field the pool may work, three watchmen and a full storehouse: what the funds do. */
function decade(pool: number): { net: number; kept: number } {
  const { s } = harbour(12);
  const price = partnerById('hedeby_p').slaves!.price;
  const spot = (kind: 'farm' | 'granary'): void => {
    try { beside(s, kind, 7); return; } catch { /* the road is full: anywhere else */ }
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(s, kind, x, y) === null) { place(s, kind, x, y); return; }
    throw new Error('no room');
  };
  spot('granary');
  const g = s.buildings.find((b) => b.kind === 'granary')!;
  spot('farm');
  for (let i = 0; i < 3; i++) beside(s, 'prefecture', 20).staffed = true;
  s.enslaved.people = pool;
  setAllowed(s, 'farm', true);
  s.funds = 40000 - pool * price;
  s.nextRaid = 1e12;
  const start = s.funds;
  for (let m = 0; m < 120; m++) {
    run(s, TICKS_PER_MONTH);
    g.food = Math.max(g.food, 3000);
  }
  return { net: s.funds - start, kept: s.enslaved.people };
}

describe('the price of a thrall, over ten years', () => {
  it('saves wages at a small pool, about as Rome\'s do, and less for each one at a big pool; no more than half a free wage', () => {
    const base = decade(0).net;
    const saved = (pool: number): number => (decade(pool).net - base) / pool;
    const wage = (KINDS.farm.wage / KINDS.farm.workers) * 120;
    const [small, mid, big] = [saved(20), saved(60), saved(120)];
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThanOrEqual(wage * 0.5);
    expect(mid).toBeLessThan(small);
    expect(big).toBeLessThan(mid);
    // after the price is paid, none of them pays for himself
    const price = partnerById('hedeby_p').slaves!.price;
    for (const n of [small, mid, big]) expect(n - price).toBeLessThan(0);
  }, 120000);
});
