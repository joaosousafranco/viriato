import { forget } from './battle';
import { byId } from './build';
import { tell } from './economy';
import { book } from './ledger';
import { levelOf } from './levels';
import { troopOf } from './troops';
import { give, inStore, take } from './voyages';
import { GameState, Good, TICKS_PER_MONTH, hash } from './types';

/** The hilltop towns of the Lusitani and their neighbours, two near each of six towns. */
export type HillfortId =
  | 'saoRomao' | 'tintinolho' | 'chibanes' | 'bevipo' | 'cola' | 'garvao'
  | 'santaOlaia' | 'tavarede' | 'palheiros' | 'saoLourenco' | 'tamusia' | 'hornachuelos';

export interface Hillfort {
  /** Its garrison, and the months a march there and back takes. */
  guard: number;
  months: number;
  /** What a pact costs, and what an ally sends every year. */
  wants: Good;
  amount: number;
  gives: Good;
  yearly: number;
}

export const HILLFORTS: Record<HillfortId, Hillfort> = {
  saoRomao: { guard: 6, months: 2, wants: 'pots', amount: 16, gives: 'timber', yearly: 16 },
  tintinolho: { guard: 10, months: 3, wants: 'arms', amount: 12, gives: 'ore', yearly: 16 },
  chibanes: { guard: 8, months: 3, wants: 'pots', amount: 20, gives: 'clay', yearly: 16 },
  bevipo: { guard: 10, months: 2, wants: 'oil', amount: 20, gives: 'timber', yearly: 16 },
  cola: { guard: 9, months: 2, wants: 'furniture', amount: 16, gives: 'clay', yearly: 16 },
  garvao: { guard: 7, months: 2, wants: 'pots', amount: 16, gives: 'timber', yearly: 16 },
  santaOlaia: { guard: 8, months: 2, wants: 'oil', amount: 20, gives: 'ore', yearly: 16 },
  tavarede: { guard: 6, months: 2, wants: 'wine', amount: 16, gives: 'timber', yearly: 16 },
  palheiros: { guard: 14, months: 4, wants: 'wine', amount: 24, gives: 'ore', yearly: 20 },
  saoLourenco: { guard: 8, months: 2, wants: 'pots', amount: 20, gives: 'timber', yearly: 16 },
  tamusia: { guard: 12, months: 4, wants: 'arms', amount: 16, gives: 'ore', yearly: 20 },
  hornachuelos: { guard: 10, months: 3, wants: 'oil', amount: 24, gives: 'grapes', yearly: 20 },
};

export type Stance = 'ally' | 'held';
/** A cohort marching on a hillfort. How it ends is settled the day it sets out. */
export interface Campaign {
  fort: number; // building id of the fort the men belong to
  to: HillfortId;
  men: number;
  sailed: number;
  back: number;
  won: boolean;
  fell: number;
}

export const MIN_STORM_MEN = 6;
/** Denarii a held hillfort pays each year. */
export const HELD_TRIBUTE = 60;
const YEAR = TICKS_PER_MONTH * 12;

export const hillfortsOf = (s: GameState): HillfortId[] => levelOf(s).hillforts ?? [];
export const alliesOf = (s: GameState): number => hillfortsOf(s).filter((h) => s.hillforts[h]?.stance === 'ally').length;

/** The chance a storm succeeds, shown before the men march. */
export const stormChance = (men: number, guard: number): number => Math.max(0.1, Math.min(0.9, 0.5 + (men - guard) * 0.05));

const marching = (s: GameState, id: HillfortId): boolean => s.campaigns.some((c) => c.to === id);

export type PactRefusal = 'known' | 'campaign' | 'goods';
export function canPact(s: GameState, id: HillfortId): PactRefusal | null {
  if (s.hillforts[id] || !hillfortsOf(s).includes(id)) return 'known';
  if (marching(s, id)) return 'campaign';
  const f = HILLFORTS[id];
  return inStore(s, f.wants) < f.amount ? 'goods' : null;
}

/** Send the goods it asks from the warehouses: it is an ally at once. */
export function pact(s: GameState, id: HillfortId): boolean {
  if (canPact(s, id)) return false;
  take(s, HILLFORTS[id].wants, HILLFORTS[id].amount);
  s.hillforts[id] = { stance: 'ally', since: s.tick };
  return true;
}

export type StormRefusal = 'known' | 'campaign' | 'unmanned' | 'away' | 'men';
/** The men of this fort who could march today. */
export const readyMen = (s: GameState, fort: number): number => troopOf(s, fort)?.men.filter((m) => m.state === 'home').length ?? 0;

export function canStorm(s: GameState, fort: number, id: HillfortId): StormRefusal | null {
  if (s.hillforts[id] || !hillfortsOf(s).includes(id)) return 'known';
  if (marching(s, id)) return 'campaign';
  if (!byId(s, fort)?.staffed) return 'unmanned';
  if (s.campaigns.some((c) => c.fort === fort)) return 'away';
  return readyMen(s, fort) < MIN_STORM_MEN ? 'men' : null;
}

/** Every man at home marches out. */
export function storm(s: GameState, fort: number, id: HillfortId): boolean {
  if (canStorm(s, fort, id)) return false;
  const f = HILLFORTS[id];
  const men = troopOf(s, fort)!.men.filter((m) => m.state === 'home');
  for (const m of men) {
    forget(m);
    m.state = 'away';
  }
  const won = hash(s.tick, fort, Object.keys(HILLFORTS).indexOf(id)) < stormChance(men.length, f.guard);
  s.campaigns.push({ fort, to: id, men: men.length, sailed: s.tick, back: s.tick + f.months * TICKS_PER_MONTH, won, fell: Math.round(men.length / (won ? 5 : 2)) });
  tell(s, 'hillfortMarch');
  return true;
}

/** The men come home, fewer than went. */
function home(s: GameState, c: Campaign): void {
  const t = troopOf(s, c.fort);
  if (t) {
    // only the men of this march: a fort that took in another's cohort may have two on the road
    let due = c.men;
    let fell = c.fell;
    t.men = t.men.filter((m) => {
      if (m.state !== 'away' || due-- <= 0) return true;
      m.state = 'home';
      return fell-- <= 0;
    });
  }
  if (c.won) {
    s.hillforts[c.to] = { stance: 'held', since: s.tick };
    s.feud++;
    s.raidedAt = s.tick;
  }
  tell(s, `hillfort:${c.won ? 'won' : 'lost'}:${c.to}`);
}

export function stepHillforts(s: GameState): void {
  if (s.campaigns.length) {
    s.campaigns = s.campaigns.filter((c) => {
      if (s.tick < c.back) return true;
      home(s, c);
      return false;
    });
  }
  // each year from the day it joined, an ally sends its gift and a held one pays
  for (const id of hillfortsOf(s)) {
    const at = s.hillforts[id];
    if (!at || s.tick <= at.since || (s.tick - at.since) % YEAR !== 0) continue;
    if (at.stance === 'ally') {
      if (give(s, HILLFORTS[id].gives, HILLFORTS[id].yearly) < HILLFORTS[id].yearly) tell(s, `giftLost:${id}`);
    } else {
      s.funds += HELD_TRIBUTE;
      book(s, 'trade', HELD_TRIBUTE);
    }
  }
}
