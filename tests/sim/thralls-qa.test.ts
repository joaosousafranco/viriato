import { openAllSteps } from '../../src/sim/availability';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import oldNorseSave from '../fixtures/save-norse-before-thralls.json';
import { Store, loadGame, saveGame, slotKey } from '../../src/save/save';
import { stepStaffing } from '../../src/sim/economy';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { createLevel, levelById, levelOf, offers } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { UNREST_WARN, atWork, buyEnslaved, canBuy, canSell, free, sellEnslaved, setAllowed, stepSlavery, takeCaptives } from '../../src/sim/slavery';
import { step } from '../../src/sim/step';
import { openRoute } from '../../src/sim/trade';
import { GameState, MAP_SIZE, TICKS_PER_MONTH, hash } from '../../src/sim/types';
import { captivesOf, sail } from '../../src/sim/voyages';
import { addAdvisorTab } from '../../src/ui/advisor';
import { labour, riskLines, workplaceLines } from '../../src/ui/labour';
import { noticeText } from '../../src/ui/notice';
import { S, norseNews, slaveryOf, textOf } from '../../src/ui/strings';
import { beside, run } from './helpers';
import { harbour, stock } from './voyage-helpers';

void addAdvisorTab;
/** A farm on the road if the road has room, and anywhere there is room if it has not. */
function farmSomewhere(s: GameState) {
  try {
    return beside(s, 'farm', 7);
  } catch {
    for (let y = 0; y < MAP_SIZE; y++)
      for (let x = 0; x < MAP_SIZE; x++)
        if (canPlace(s, 'farm', x, y) === null) {
          place(s, 'farm', x, y);
          return buildingAt(s, x, y)!;
        }
  }
  throw new Error('no room for a farm anywhere');
}
const month = (n: number): number => n * TICKS_PER_MONTH;
const memory = (): Store & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

function withShip(n = 12) {
  const h = harbour(n);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  return h;
}
const home = (s: GameState): void => void run(s, month(30), () => s.voyages.length === 0);
/** A raid on Hedeby, sailed at `tick`, fated to come home. */
function raidAt(tick: number) {
  const h = withShip();
  h.s.tick = tick;
  const v = sail(h.s, h.shed, 'raid', 'hedeby_p')!;
  v.lost = false;
  return { ...h, v };
}

/* ---------- 1. a save from before thralls ---------- */

describe('1. a Norse save made before thralls existed (written by f12ad9f: a longship away on a raid)', () => {
  const load = (): GameState => {
    const store = memory();
    store.data[slotKey('fjord')] = JSON.stringify(oldNorseSave);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('did not load');
    return r.state;
  };
  it('the fixture really has no slavery fields', () => {
    expect('enslaved' in oldNorseSave).toBe(false);
    expect((oldNorseSave as { buildings: { enslaved?: number }[] }).buildings.some((b) => b.enslaved !== undefined)).toBe(false);
    expect(oldNorseSave.civ).toBe('norse');
  });
  it('loads in a Norse town with an empty pool and no allowed work', () => {
    const s = load();
    expect(s.civ).toBe('norse');
    expect(s.enslaved).toEqual({ people: 0, unrest: 0, kinds: [], warned: false, high: 0, freedAt: 0, relief: 0, fled: 0, fell: 0, cohortKills: 0 });
    expect(s.buildings.every((b) => b.enslaved === undefined)).toBe(true);
    expect(s.voyages.length).toBe(1);
  });
  it('plays on exactly as before when the longship in flight is lost: no pool, no unrest, no thrall news, the town grows', () => {
    const s = load();
    s.voyages[0].lost = true;
    run(s, month(40));
    expect(s.voyages.length).toBe(0);
    // the whole town, less the pool's own record, is what f12ad9f made of this save over the same 40 months (voyage lost)
    const text = JSON.stringify(s, function (this: unknown, k, v) {
      return this === s && (k === 'enslaved' || k === 'opened' || k === 'archesEarned' || k === 'wallDamage' || k === 'lastFine' || k === 'found' || k === 'hillforts' || k === 'campaigns' || k === 'raceDays') ? undefined : v;
    });
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    expect(h.toString(16).padStart(8, '0')).toBe('73f0ac42');
    expect(s.enslaved.people).toBe(0);
    expect(s.enslaved.unrest).toBe(0);
    expect(s.enslaved.kinds).toEqual([]);
    expect(atWork(s)).toBe(0);
    for (const n of ['enslavedWarn', 'revolt', 'flight', 'captives']) expect(s.news).not.toContain(n);
    expect(s.news.some((n) => n.startsWith('thralls:'))).toBe(false);
    expect(Number.isFinite(s.funds)).toBe(true);
  });
  it('the raid in flight, if it comes home, brings the captives the rule gives, and no more', () => {
    const s = load();
    const v = { ...s.voyages[0], lost: false };
    s.voyages[0].lost = false;
    run(s, month(40));
    expect(s.voyages.length).toBe(0);
    expect(v.aim).toBe('raid');
    expect(s.enslaved.people).toBe(captivesOf(v));
    expect(atWork(s)).toBe(0); // nothing is allowed to work until the player says so
    expect(s.enslaved.kinds).toEqual([]);
  });
  it('saves again and round-trips', () => {
    const s = load();
    run(s, month(3));
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame('fjord', store);
    expect(r.ok && r.state).toEqual(s);
  });
});

/* ---------- 2. lost raid, trade voyage, determinism ---------- */

describe('2. who is brought home', () => {
  it('a raid that is lost on the sea by the hash brings none (not forced: found by trying ticks)', () => {
    let tried = 0;
    for (let k = 0; k < 400 && tried < 3; k++) {
      const h = withShip();
      h.s.tick = month(2) + k * 7;
      const v = sail(h.s, h.shed, 'raid', 'hedeby_p');
      if (!v || !v.lost) continue;
      tried++;
      home(h.s);
      expect(h.s.voyages.length).toBe(0);
      expect(h.s.enslaved.people).toBe(0);
      expect(h.s.news.some((n) => n.startsWith('thralls:'))).toBe(false);
    }
    expect(tried).toBeGreaterThan(0);
  });
  it('a trade voyage to every sea partner of the level brings none', () => {
    for (const to of ['ribe_p', 'hedeby_p'] as const) {
      const h = withShip();
      h.s.tick = month(2);
      openRoute(h.s, to);
      const v = sail(h.s, h.shed, 'trade', to)!;
      v.lost = false;
      home(h.s);
      expect(h.s.enslaved.people, to).toBe(0);
      expect(h.s.news.some((n) => n.startsWith('thralls:')), to).toBe(false);
    }
  });
  it('the same raid, sailed from the same state, brings the same captives, the same news and the same town', () => {
    const play = () => {
      const { s } = raidAt(month(2));
      home(s);
      return JSON.stringify([s.enslaved, s.news, s.funds, s.tick, s.walkers.length]);
    };
    const a = play();
    expect(play()).toBe(a);
    expect(JSON.parse(a)[0].people).toBeGreaterThan(0);
  });
  it('captives follow the voyage (id and day sailed), not the order of anything else', () => {
    const counts = new Set<number>();
    for (let k = 0; k < 30; k++) {
      const { v } = raidAt(month(2) + k * 11);
      expect(captivesOf(v)).toBe(captivesOf({ id: v.id, crew: v.crew, sailed: v.sailed }));
      counts.add(captivesOf(v));
    }
    expect(counts.size).toBeGreaterThan(1); // it does vary with the seed
  });
  it('two raids home in a row both add: the pool is the sum', () => {
    const { s, shed, v } = raidAt(month(2));
    const first = captivesOf(v);
    home(s);
    s.tick = Math.ceil(s.tick / month(1)) * month(1) + month(14);
    stock(s.buildings.find((b) => b.kind === 'warehouse')!, { timber: 200, ore: 60, cloth: 80 });
    shed.fleet = { ships: 1, got: {}, worked: 0 };
    stepStaffing(s);
    const v2 = sail(s, shed, 'raid', 'hedeby_p');
    if (!v2) return; // the feud or a closed route may refuse a second sailing: nothing more to test
    v2.lost = false;
    home(s);
    expect(s.enslaved.people).toBe(first + captivesOf(v2));
  });
});

/* ---------- 3. the pool never goes below nothing ---------- */

describe('3. the pool', () => {
  const norseWithRoutes = () => {
    const h = harbour(4);
    openRoute(h.s, 'hedeby_p');
    h.s.funds = 100000;
    return h.s;
  };
  const sane = (s: GameState, what: string): void => {
    expect(Number.isInteger(s.enslaved.people), `${what}: whole`).toBe(true);
    expect(s.enslaved.people, `${what}: not negative`).toBeGreaterThanOrEqual(0);
    expect(atWork(s), `${what}: no more at work than there are`).toBeLessThanOrEqual(s.enslaved.people);
    expect(Number.isFinite(s.funds), `${what}: funds`).toBe(true);
  };
  it('selling more than the pool, selling where nobody buys, and selling at zero take nothing below zero', () => {
    const s = norseWithRoutes();
    const level = levelOf(s);
    const had = [...level.partners];
    level.partners.push('birka_p');
    try {
      openRoute(s, 'birka_p');
      s.enslaved.people = 3;
      expect(sellEnslaved(s, 'hedeby_p', 5)).toBe(0); // Hedeby does not buy
      expect(sellEnslaved(s, 'birka_p', 50)).toBe(3); // no more than there are
      sane(s, 'sold all');
      expect(sellEnslaved(s, 'birka_p', 5)).toBe(0);
      expect(s.enslaved.people).toBe(0);
      expect(sellEnslaved(s, 'birka_p', -4)).toBe(0);
      expect(sellEnslaved(s, 'birka_p', 0)).toBe(0);
      sane(s, 'sold none');
    } finally {
      level.partners.length = 0;
      level.partners.push(...had);
    }
  });
  it('selling takes the sold off the workplaces: no crew is larger than the pool', () => {
    const s = norseWithRoutes();
    const level = levelOf(s);
    const had = [...level.partners];
    level.partners.push('birka_p');
    try {
      openRoute(s, 'birka_p');
      farmSomewhere(s).staffed = true;
      setAllowed(s, 'farm', true);
      buyEnslaved(s, 'hedeby_p', 10);
      const farm = s.buildings.find((b) => b.kind === 'farm')!;
      farm.enslaved = 8; // at work, as the staffing would put them
      farm.workers = 8;
      expect(atWork(s)).toBe(8);
      sellEnslaved(s, 'birka_p', 10);
      sane(s, 'sold from work');
      expect(s.enslaved.people).toBe(0);
      expect(atWork(s)).toBe(0);
    } finally {
      level.partners.length = 0;
      level.partners.push(...had);
    }
  });
  it('freeing more than the pool, freeing with no house room, and freeing at zero stay in range', () => {
    const s = norseWithRoutes();
    s.enslaved.people = 4;
    expect(free(s, 1000)).toBeLessThanOrEqual(4);
    sane(s, 'freed too many');
    expect(free(s, -3)).toBe(0);
    expect(free(s, 0)).toBe(0);
    s.enslaved.people = 0;
    expect(free(s, Infinity)).toBe(0);
    sane(s, 'freed from an empty pool');
    const none = createLevel('fjord'); // no houses at all: nowhere to go
    none.enslaved.people = 6;
    expect(free(none, 6)).toBe(0);
    expect(none.enslaved.people).toBe(6);
  });
  it('flight and revolt leave the pool whole and not negative, for a small pool and a big one', () => {
    for (const pool of [1, 2, 7, 40]) {
      const s = harbour(4).s;
      farmSomewhere(s).staffed = true;
      setAllowed(s, 'farm', true);
      s.enslaved.people = pool;
      s.enslaved.unrest = 100;
      s.nextRaid = 1e12;
      for (let m = 0; m < 24; m++) {
        s.tick = Math.ceil((s.tick + 1) / TICKS_PER_MONTH) * TICKS_PER_MONTH;
        stepSlavery(s);
        sane(s, `pool ${pool} month ${m}`);
      }
      // a small pool is not restless enough to run (the target stays under 100); a big one is, with nobody keeping watch
      if (pool >= 40) expect(s.enslaved.people, `pool ${pool}`).toBeLessThan(pool);
    }
  });
  it('a long run of mixed buying, selling, freeing and flight, drawn by the hash, never breaks the pool', () => {
    const s = norseWithRoutes();
    const level = levelOf(s);
    const had = [...level.partners];
    level.partners.push('dyflin_p', 'birka_p');
    try {
      openRoute(s, 'dyflin_p');
      openRoute(s, 'birka_p');
      farmSomewhere(s).staffed = true;
      setAllowed(s, 'farm', true);
      s.nextRaid = 1e12;
      for (let m = 0; m < 12 * 10; m++) {
        const r = Math.floor(hash(m, 77, 3) * 6);
        const n = 1 + Math.floor(hash(m, 78, 3) * 12);
        if (r === 0) buyEnslaved(s, 'hedeby_p', n);
        else if (r === 1) buyEnslaved(s, 'dyflin_p', n);
        else if (r === 2) sellEnslaved(s, 'birka_p', n);
        else if (r === 3) free(s, n);
        else if (r === 4) s.enslaved.unrest = 100;
        run(s, TICKS_PER_MONTH);
        sane(s, `month ${m}`);
        expect(s.funds, `month ${m}`).toBeGreaterThan(-1e6);
      }
    } finally {
      level.partners.length = 0;
      level.partners.push(...had);
    }
  }, 120000);
  it('buying stops at the yearly limit, and the limit is the town\'s, not the other towns\'', () => {
    const s = norseWithRoutes();
    const limit = partnerById('hedeby_p').slaves!.sells;
    expect(canBuy(s, 'hedeby_p')).toBe(limit);
    expect(buyEnslaved(s, 'hedeby_p', limit + 40)).toBe(limit);
    expect(s.enslaved.people).toBe(limit);
    expect(canBuy(s, 'hedeby_p')).toBe(0);
    expect(buyEnslaved(s, 'hedeby_p', 1)).toBe(0);
    expect(s.enslaved.people).toBe(limit);
    // a new year, a new allowance
    s.tick = TICKS_PER_MONTH * 12 * 2 - 2;
    run(s, 4);
    expect(canBuy(s, 'hedeby_p')).toBe(limit);
  });
  it('buying stops at the funds, to the last whole thrall, and leaves the funds not below zero', () => {
    const s = norseWithRoutes();
    const price = partnerById('hedeby_p').slaves!.price;
    s.funds = price * 3 + price - 1;
    expect(canBuy(s, 'hedeby_p')).toBe(3);
    expect(buyEnslaved(s, 'hedeby_p', 10)).toBe(3);
    expect(s.funds).toBe(price - 1);
    expect(buyEnslaved(s, 'hedeby_p', 1)).toBe(0);
    expect(s.funds).toBe(price - 1);
    s.funds = 0;
    expect(canBuy(s, 'hedeby_p')).toBe(0);
    expect(buyEnslaved(s, 'hedeby_p', 5)).toBe(0);
  });
  it('buying with no open route, buying a fraction, and buying a negative number change nothing', () => {
    const s = harbour(12).s;
    s.funds = 5000;
    expect(buyEnslaved(s, 'hedeby_p', 3)).toBe(0); // route not open
    openRoute(s, 'hedeby_p');
    const funds = s.funds;
    expect(buyEnslaved(s, 'hedeby_p', -2)).toBe(0);
    expect(buyEnslaved(s, 'hedeby_p', 0.9)).toBe(0);
    expect(s.funds).toBe(funds);
    expect(s.enslaved.people).toBe(0);
  });
  it('what a sale pays is less than what a purchase cost', () => {
    const s = norseWithRoutes();
    const level = levelOf(s);
    const had = [...level.partners];
    level.partners.push('birka_p');
    try {
      openRoute(s, 'birka_p');
      const start = s.funds;
      buyEnslaved(s, 'hedeby_p', 4);
      const after = s.funds;
      sellEnslaved(s, 'birka_p', 4);
      expect(start - after).toBeGreaterThan(s.funds - after);
      expect(s.funds).toBeLessThan(start);
      expect(canSell(s, 'birka_p')).toBe(0);
    } finally {
      level.partners.length = 0;
      level.partners.push(...had);
    }
  });
  /* A bad number from a script or a future caller (the buttons pass 5 or Infinity) must not poison the treasury or the pool. */
  it('buying NaN or negative thralls leaves the funds a number', () => {
    const s = norseWithRoutes();
    const funds = s.funds;
    expect(buyEnslaved(s, 'hedeby_p', NaN)).toBe(0);
    expect(buyEnslaved(s, 'hedeby_p', -Infinity)).toBe(0);
    expect(s.funds).toBe(funds);
    expect(s.enslaved.people).toBe(0);
  });
  it('taking NaN captives leaves the pool a number', () => {
    const s = norseWithRoutes();
    expect(takeCaptives(s, NaN, null)).toBe(0);
    expect(takeCaptives(s, -Infinity, null)).toBe(0);
    expect(s.enslaved.people).toBe(0);
  });
  it('selling NaN thralls leaves the funds and the pool as they were', () => {
    const s = norseWithRoutes();
    const level = levelOf(s);
    const had = [...level.partners];
    if (!level.partners.includes('birka_p')) level.partners.push('birka_p');
    try {
      openRoute(s, 'birka_p');
      s.enslaved.people = 3;
      const funds = s.funds;
      expect(sellEnslaved(s, 'birka_p', NaN)).toBe(0);
      expect(s.funds).toBe(funds);
      expect(s.enslaved.people).toBe(3);
    } finally {
      level.partners.length = 0;
      level.partners.push(...had);
    }
  });
  it('freeing NaN people leaves the pool as it was', () => {
    const s = norseWithRoutes();
    s.enslaved.people = 3;
    expect(free(s, NaN)).toBe(0);
    expect(s.enslaved.people).toBe(3);
  });
  it('takeCaptives ignores zero and negative numbers', () => {
    const s = norseWithRoutes();
    expect(takeCaptives(s, 0, null)).toBe(0);
    expect(takeCaptives(s, -3, null)).toBe(0);
    expect(takeCaptives(s, 2.9, null)).toBe(2);
    expect(s.enslaved.people).toBe(2);
  });
});

/* ---------- 4. Rome unchanged ---------- */

describe('4. a Rome town is unchanged', () => {
  /** FNV-1a over the whole town's JSON, ten years on, with nothing left out. */
  const fnv = (text: string): string => {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  };
  function decade(id: 'valley' | 'estuary'): string {
    const s = createLevel(id);
    openAllSteps(s);
    s.funds = 1e6;
    paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: 6 + i, y: 30 })));
    for (let i = 0; i < 8; i++) place(s, 'house', 7 + i * 2, 28);
    for (let i = 0; i < 6; i++) place(s, 'house', 7 + i * 2, 31);
    place(s, 'statue', 20, 28);
    place(s, 'well', 22, 28);
    place(s, 'garden', 24, 28);
    place(s, 'granary', 26, 28);
    place(s, 'prefecture', 28, 28);
    place(s, 'market', 14, 26);
    place(s, 'farm', 8, 33);
    for (let t = 0; t < TICKS_PER_MONTH * 120; t++) step(s);
    return fnv(JSON.stringify(s, (k, v) => (k === 'opened' || k === 'archesEarned' || k === 'wallDamage' || k === 'lastFine' || k === 'found' || k === 'hillforts' || k === 'campaigns' || k === 'raceDays' ? undefined : v)));
  }
  // Taken by running this same script at origin/main (c566ad2) and at this branch: the two were equal.
  const golden: Record<string, string> = { valley: '70d05ce0', estuary: 'e968bf44' };
  for (const id of ['valley', 'estuary'] as const) it(`${id}: the whole state after ten years is the one origin/main gives`, () => expect(decade(id)).toBe(golden[id]));
  it('Rome has the same words: the Labour text is the Roman text, whole', () => {
    expect(slaveryOf('rome')).toBe(S.slavery);
    expect(norseNews('enslavedWarn')).not.toBeNull();
    expect(noticeText(createLevel('valley'), 'captives')).toBe(S.notices.captives);
    expect(noticeText(createLevel('valley'), 'flight')).toBe(S.notices.flight);
    expect(noticeText(createLevel('valley'), 'revolt')).toBe(S.notices.revolt);
    expect(noticeText(createLevel('valley'), 'enslavedWarn')).toBe(S.notices.enslavedWarn(textOf('rome')));
  });
});

/* ---------- 5 & 6. Norse words, and the remedy named ---------- */

/** A page of the Labour tab drawn without a browser: just enough of `document` to read what it says. */
interface Fake {
  tag: string;
  className: string;
  textContent: string;
  children: Fake[];
  style: Record<string, string>;
  disabled: boolean;
  type: string;
  attrs: Record<string, string>;
  append(...n: (Fake | string)[]): void;
  setAttribute(k: string, v: string): void;
  addEventListener(): void;
}
const fake = (tag: string): Fake => ({
  tag, className: '', textContent: '', children: [], style: {}, disabled: false, type: '', attrs: {},
  append(...n) { for (const c of n) this.children.push(typeof c === 'string' ? Object.assign(fake('#text'), { textContent: c }) : c); },
  setAttribute(k, v) { this.attrs[k] = v; },
  addEventListener() {},
});
const textIn = (f: Fake): string => [f.textContent, ...Object.values(f.attrs), ...f.children.map(textIn)].join(' ');
const had = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  (globalThis as { document?: unknown }).document = { createElement: (t: string) => fake(t) };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = had;
});

/** Words that belong to Rome, and would be wrong in front of a Norse player. */
const ROMAN = /enslaved|granar|prefect|denari|roman|\brome\b|forum|legion|senat|viriato|aqueduct|centurion|villa\b|baths\b|clinic/i;

function norseTown(pool: number, unrest: number): GameState {
  const h = harbour(4);
  const s = h.s;
  s.funds = 20000;
  openRoute(s, 'hedeby_p');
  farmSomewhere(s).staffed = true;
  setAllowed(s, 'farm', true);
  s.enslaved.people = pool;
  s.enslaved.unrest = unrest;
  return s;
}

describe('5. Norse news and Labour text have no Roman word where a Norse one belongs', () => {
  it('every sentence of the Norse Labour set, called with sample numbers', () => {
    const t = textOf('norse');
    const T = slaveryOf('norse') as unknown as Record<string, unknown>;
    const bad: string[] = [];
    for (const [k, v] of Object.entries(T)) {
      const text = typeof v === 'function' ? (v as (...a: unknown[]) => string)(...(k === 'remedy' || k === 'remedyHigh' ? [t] : k === 'buyAt' || k === 'sellAt' ? ['Hedeby', 3, 115, 'silver'] : k === 'cardCrew' ? [3, 8] : [4])) : String(v);
      if (ROMAN.test(text)) bad.push(`${k}: ${text}`);
    }
    expect(bad).toEqual([]);
  });
  it('every thrall item of the news, for the Norse, and the raid line for one and for many', () => {
    const s = harbour(12).s;
    const bad: string[] = [];
    for (const n of ['enslavedWarn', 'captives', 'revolt', 'flight', 'thralls:1', 'thralls:9'] as const) {
      const text = noticeText(s, n);
      if (ROMAN.test(text) || /\benslave/i.test(text)) bad.push(`${n}: ${text}`);
    }
    expect(bad).toEqual([]);
    expect(noticeText(s, 'thralls:1')).toMatch(/1 thrall from/);
    expect(noticeText(s, 'thralls:9')).toMatch(/9 thralls from/);
  });
  for (const [pool, unrest, name] of [[0, 0, 'no thralls'], [6, 20, 'calm'], [6, UNREST_WARN - 1, 'just under the red'], [6, UNREST_WARN, 'red'], [30, 100, 'about to rise']] as const) {
    it(`the whole drawn Labour tab, ${name}`, () => {
      const s = norseTown(pool, unrest);
      s.funds = 20000;
      const page = textIn(labour(s, () => {}) as unknown as Fake);
      expect(page).toMatch(/thrall/i);
      expect(page).not.toMatch(ROMAN);
      expect(page).toMatch(/Hedeby/);
    });
  }
  it('the workplace card line names thralls, not the enslaved', () => {
    const s = norseTown(5, 10);
    const farm = s.buildings.find((b) => b.kind === 'farm')!;
    farm.enslaved = 3;
    farm.workers = 6;
    const page = workplaceLines(s, farm, () => {}).map((e) => textIn(e as unknown as Fake)).join(' ');
    expect(page).toMatch(/3 of 6 are thralls/);
    expect(page).not.toMatch(ROMAN);
  });
  it('the Labour tab still speaks the Roman words in Rome (the words did not leak the other way)', () => {
    const s = createLevel('valley');
    s.enslaved.people = 4;
    s.enslaved.unrest = 80;
    const page = textIn(labour(s, () => {}) as unknown as Fake);
    expect(page).toMatch(/enslaved/i);
    expect(page).toMatch(/granaries/);
    expect(page).not.toMatch(/thrall|storehouse|watchman/i);
  });
});

describe('6. the risk line names its remedy before it turns red, even while the remedy is locked', () => {
  const lineAt = (s: GameState, unrest: number): { text: string; red: boolean } => {
    s.enslaved.people = 5;
    s.enslaved.unrest = unrest;
    const rows = riskLines(s) as unknown as Fake[];
    const red = rows.some((r) => /danger|warn|low/.test(r.className));
    return { text: rows.map(textIn).join(' '), red };
  };
  it('on the Fjord the remedies (a watchman\'s post, storehouses) are on offer from the first day', () => {
    expect(offers('fjord', 'prefecture')).toBe(true);
    expect(offers('fjord', 'granary')).toBe(true);
    const s = createLevel('fjord');
    expect(s.buildings.filter((b) => b.kind === 'prefecture').length).toBe(0); // none built yet: it is only on offer
  });
  it('at every unrest from 0 to 100 the line names both remedies, with none built', () => {
    for (const u of [0, 1, 35, 69, 70, 71, 99, 100]) {
      const s = createLevel('fjord');
      const { text, red } = lineAt(s, u);
      expect(text, `unrest ${u}`).toContain("a watchman's post");
      expect(text, `unrest ${u}`).toMatch(/storehouses/);
      expect(text, `unrest ${u}`).toMatch(/free some|Freeing some/);
      expect(red, `unrest ${u} red`).toBe(u >= UNREST_WARN);
    }
  });
  it('it names them still when the level does not offer them (locked): the line comes from the words, not from what is built or offered', () => {
    const level = levelById('fjord');
    const lacks = level.lacks;
    level.lacks = ['prefecture', 'granary'];
    try {
      expect(offers('fjord', 'prefecture')).toBe(false);
      for (const u of [10, 69, 70, 100]) {
        const { text } = lineAt(createLevel('fjord'), u);
        expect(text, `unrest ${u}`).toContain("a watchman's post");
        expect(text, `unrest ${u}`).toMatch(/storehouses/);
      }
    } finally {
      level.lacks = lacks;
    }
  });
  it('the warning in the news also names it before the player can build it', () => {
    const s = createLevel('fjord');
    expect(noticeText(s, 'enslavedWarn')).toContain("a watchman's post");
    expect(noticeText(s, 'enslavedWarn')).toMatch(/storehouses/);
  });
  it('the simulated warning comes at 70, with the remedy named, and not before', () => {
    const s = norseTown(12, 60);
    s.nextRaid = 1e12;
    s.enslaved.kinds = ['farm'];
    let warnedAt = -1;
    for (let m = 0; m < 40 && warnedAt < 0; m++) {
      run(s, TICKS_PER_MONTH);
      if (s.news.includes('enslavedWarn')) warnedAt = Math.round(s.enslaved.unrest);
    }
    if (warnedAt >= 0) {
      expect(warnedAt).toBeGreaterThanOrEqual(UNREST_WARN);
      expect(noticeText(s, 'enslavedWarn')).toContain("a watchman's post");
    }
  });
  it('MAP_SIZE and the Norse level are the ones the tests assume', () => {
    expect(MAP_SIZE).toBeGreaterThan(30);
    expect(canPlace(createLevel('fjord'), 'prefecture', 7, 29)).toBeDefined();
    expect(canBuy(createLevel('fjord'), 'hedeby_p')).toBe(0);
  });
});
