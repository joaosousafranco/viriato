import tradeOut from '../fixtures/main-voyage-trade-out.json';
import tradeAway from '../fixtures/main-voyage-trade-away.json';
import tradeHome from '../fixtures/main-voyage-trade-home.json';
import raidOut from '../fixtures/main-voyage-raid-out.json';
import raidAway from '../fixtures/main-voyage-raid-away.json';
import raidHome from '../fixtures/main-voyage-raid-home.json';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { PartnerId, partnerById } from '../../src/sim/partners';
import { beside, meetAllNeeds, run, settled, town } from './helpers';
import { openAllSteps } from '../../src/sim/availability';
import { stepStaffing } from '../../src/sim/economy';
import { step } from '../../src/sim/step';
import { openRoute, partnersOf } from '../../src/sim/trade';
import { GameState, Good, MAP_SIZE, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { canSail, sail } from '../../src/sim/voyages';
import { put } from './governor';
import { Harbour, harbour, stock } from './voyage-helpers';

/**
 * Scenarios that read the same on a88bb64 (voyages go straight out and dock at once) and on the branch (the crew board
 * and land), so the two can be compared. They use only what both have: sail, canSail, harbour and run.
 */

export const GOODS_IN_STORES = (s: GameState): Record<string, number> => {
  const t: Record<string, number> = {};
  for (const b of s.buildings) if (b.kind === 'warehouse') for (const [g, n] of Object.entries(b.goods)) if (n) t[g] = (t[g] ?? 0) + (n as number);
  return t;
};

/** What a voyage left behind it, with nothing in it that depends on which tick she docked. */
export interface Outcome {
  funds: number;
  income: number;
  spent: number;
  traded: Record<string, number>;
  stores: Record<string, number>;
  ships: number;
  voyages: number;
  enslaved: number;
  feud: number;
  pop: number;
  /** Months a raided route stays shut, from the day of the raid. */
  shutFor: number | null;
  news: string[];
}

const pop = (s: GameState): number => s.buildings.reduce((n, b) => n + b.pop, 0);

export function outcome(h: Harbour): Outcome {
  const { s, shed } = h;
  const closed = Object.values(s.closed)[0];
  return {
    funds: s.funds,
    income: s.tradeIncome,
    spent: s.tradeSpent,
    traded: { ...s.traded },
    stores: GOODS_IN_STORES(s),
    ships: shed.fleet?.ships ?? 0,
    voyages: s.voyages.length,
    enslaved: s.enslaved.people,
    feud: s.feud,
    pop: pop(s),
    shutFor: closed === undefined ? null : closed - s.raidedAt,
    news: s.news.filter((n) => /^(sailed|voyageHome|raidedRoute|voyageLost|thralls:\d+)$/.test(n)),
  };
}

/** A harbour with a ship in the shed, goods to sell and the routes open. */
export function ready(n = 12): Harbour {
  const h = harbour(n);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 8, wool: 120, pots: 60 });
  h.s.trade.wool = 'export';
  h.s.trade.pots = 'export';
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  openRoute(h.s, 'ribe_p');
  // and buys what Ribe sells, so the books show both sales and purchases
  for (const g of Object.keys(partnerById('ribe_p').sells) as Good[]) h.s.trade[g] = 'import';
  stepStaffing(h.s);
  h.s.news.length = 0;
  return h;
}

export type Aim = 'trade' | 'raid';
export const PLACE: Record<Aim, PartnerId> = { trade: 'ribe_p', raid: 'hedeby_p' };

/** Send one ship and play on until she is in. Returns what became of it. */
export function oneVoyage(aim: Aim, lost: boolean): { out: Outcome; ticks: number; back: number } {
  const h = ready();
  const { s, shed } = h;
  // the shed is staffed by the time we sail
  const v = sail(s, shed, aim, PLACE[aim])!;
  v.lost = lost;
  const back = v.back;
  const ticks = run(s, 4 * 12 * TICKS_PER_MONTH, () => s.voyages.length === 0);
  return { out: outcome(h), ticks, back: back - v.sailed };
}

export interface Fixture {
  name: string;
  aim: Aim;
  phase: 'out' | 'away' | 'home';
  save: string;
}

/** A save with a ship at sea, taken the moment she reaches the phase. */
export function savedAt(aim: Aim, phase: 'out' | 'away' | 'home'): { save: string; h: Harbour } {
  const h = ready();
  const { s, shed } = h;
  const v = sail(s, shed, aim, PLACE[aim])!;
  v.lost = false;
  if (phase === 'out') run(s, 40, () => v.phase === 'out' && s.tick - v.sailed >= 30);
  else run(s, 4 * 12 * TICKS_PER_MONTH, () => v.phase === phase);
  const data: Record<string, string> = {};
  const store: Store = { getItem: (k) => data[k] ?? null, setItem: (k, x) => void (data[k] = x), removeItem: (k) => void delete data[k] };
  saveGame(s, store);
  return { save: Object.values(data)[0], h };
}

export function loadFrom(text: string): GameState {
  const store: Store = { getItem: () => text, setItem: () => {}, removeItem: () => {} };
  const r = loadGame('fjord', store);
  if (!r.ok) throw new Error(`save did not load: ${JSON.stringify(r).slice(0, 200)}`);
  return r.state;
}

export interface RunReport {
  sailed: Record<Aim, number>;
  lost: number;
  funds: number;
  income: number;
  spent: number;
  carriedOut: number;
  enslaved: number;
  feud: number;
  raids: number;
  pop: number;
  status: string;
  ticks: number;
}

/**
 * Ten Fjord years under a fixed policy: each month the stores are topped up and, if a ship is in, she goes — a raid on every
 * third try when the way is open, otherwise a trade voyage — so the count of voyages shows how long a ship is kept from the next.
 */
export function tenYears(poll: 'month' | 'tick' = 'month', years = 10, upkeep = true): RunReport {
  const h = ready(24);
  // the watch a well-run town keeps, so that the raids on it do not end the run
  for (const k of ['tower', 'tower', 'tower', 'tower', 'engineer', 'engineer', 'prefecture', 'prefecture'] as const) put(h.s, k);
  const { s, shed, store } = h;
  const sailed = { trade: 0, raid: 0 };
  let lost = 0;
  let tries = 0;
  let income = 0;
  let spent = 0;
  let outbound = 0;
  let prevIn = 0;
  let prevOut = 0;
  const total = years * 12 * TICKS_PER_MONTH;
  for (let i = 0; i < total && s.status === 'playing'; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      if (upkeep) for (const b of s.buildings) if (b.kind === 'house') { meetAllNeeds(b, s.civ); b.food = 1e5; }
      for (const [g, n] of [['timber', 200], ['ore', 60], ['cloth', 80], ['wool', 120], ['pots', 60], ['arms', 8]] as [Good, number][]) store.goods[g] = Math.max(store.goods[g] ?? 0, n);
    }
    if (poll === 'tick' || i % TICKS_PER_MONTH === 0) {
      const aim: Aim = tries % 3 === 2 && !canSail(s, shed, 'raid', PLACE.raid) ? 'raid' : 'trade';
      if (!canSail(s, shed, aim, PLACE[aim])) {
        const v = sail(s, shed, aim, PLACE[aim]);
        if (v) {
          sailed[aim]++;
          tries++;
          if (v.lost) lost++;
          outbound += Object.values(v.cargo).reduce((a, b) => a + b, 0);
        }
      }
    }
    step(s);
    // the year's books are cleared now and then: add up what each tick put in them
    income += s.tradeIncome >= prevIn ? s.tradeIncome - prevIn : s.tradeIncome;
    spent += s.tradeSpent >= prevOut ? s.tradeSpent - prevOut : s.tradeSpent;
    prevIn = s.tradeIncome;
    prevOut = s.tradeSpent;
  }
  return { sailed, lost, funds: Math.round(s.funds), income: Math.round(income), spent: Math.round(spent), carriedOut: outbound, enslaved: s.enslaved.people, feud: s.feud, raids: s.raids, pop: pop(s), status: s.status, ticks: s.tick };
}

/** FNV-1a (32 bit) over a text, as 8 hex digits. */
export const fnv = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};

/**
 * A Roman village with a channel along its street, a dock, a trading post and a warehouse, every route open, so that ships and
 * caravans both come. Played `years` years with the houses kept in need-met order, one digest per year.
 */
export function romeYears(years: number, watch?: (s: GameState) => void): { digests: string[]; s: GameState; ships: number; caravans: number } {
  const s = town();
  openAllSteps(s); // the golden was taken before steps existed: compare the same town with them open
  for (let x = 0; x < MAP_SIZE; x++) {
    for (const y of [25, 26]) s.tiles[idx(x, y)] = T.water;
    for (const y of [27, 28, 29]) s.tiles[idx(x, y)] = T.grass;
  }
  s.funds = 5000;
  settled(s, 8);
  const store = beside(s, 'warehouse', 20);
  beside(s, 'dock', 8);
  beside(s, 'tradepost', 12);
  s.trade.pots = 'export';
  for (const p of partnersOf(s)) openRoute(s, p.id);
  stepStaffing(s);
  const digests: string[] = [];
  let ships = 0;
  let caravans = 0;
  const shipSeen = new Set<number>();
  const walkSeen = new Set<number>();
  for (let i = 0; i < years * 12 * TICKS_PER_MONTH; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      for (const b of s.buildings) if (b.kind === 'house') {
        meetAllNeeds(b, s.civ);
        b.food = 1e5;
      }
      store.goods.pots = Math.max(store.goods.pots ?? 0, 80);
      s.funds = Math.max(s.funds, 5000);
    }
    step(s);
    for (const o of s.ships) if (!shipSeen.has(o.id)) (shipSeen.add(o.id), ships++);
    for (const w of s.walkers) if (w.role === 'caravan' && !walkSeen.has(w.id)) (walkSeen.add(w.id), caravans++);
    if (i % (12 * TICKS_PER_MONTH) === 12 * TICKS_PER_MONTH - 1) {
      // `opened`, `archesEarned` and `wallDamage` did not exist on main: left out, so the rest of the state is what is compared
      digests.push(fnv(JSON.stringify(s, (k, v) => (k === 'opened' || k === 'archesEarned' || k === 'wallDamage' || k === 'lastFine' || k === 'found' || k === 'hillforts' || k === 'campaigns' || k === 'raceDays' ? undefined : v))));
    }
    if (i % TICKS_PER_MONTH === 0) watch?.(s);
  }
  return { digests, s, ships, caravans };
}

const SAVES = {
  'trade-out': tradeOut,
  'trade-away': tradeAway,
  'trade-home': tradeHome,
  'raid-out': raidOut,
  'raid-away': raidAway,
  'raid-home': raidHome,
};
/** The text of a save taken on main a88bb64 with a ship at sea in this phase. */
export const mainSave = (aim: Aim, phase: 'out' | 'away' | 'home'): string => JSON.stringify(SAVES[`${aim}-${phase}`]);
