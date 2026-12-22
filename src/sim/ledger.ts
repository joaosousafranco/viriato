import { GameState, TICKS_PER_MONTH } from './types';

/** Where money comes from, and where it goes. Every movement of the treasury is booked under one of these. */
export const INCOME = ['taxes', 'trade', 'gifts'] as const;
export const SPENDING = ['wages', 'salary', 'building', 'imports', 'fees', 'festivals', 'requests', 'loot'] as const;

export type LedgerLine = (typeof INCOME)[number] | (typeof SPENDING)[number];
export type Ledger = Record<LedgerLine, number>;

export interface Books {
  /** The year in progress. */
  now: Ledger;
  /** The year before it. */
  last: Ledger;
  /** Which year `now` is, counting from the founding. */
  year: number;
}

const YEAR = TICKS_PER_MONTH * 12;

export function emptyLedger(): Ledger {
  const l = {} as Ledger;
  for (const k of [...INCOME, ...SPENDING]) l[k] = 0;
  return l;
}

/** Fresh books for the year a town is in at this tick. */
export const newBooks = (tick: number): Books => ({ now: emptyLedger(), last: emptyLedger(), year: Math.floor(tick / YEAR) });

/** Enter a sum that came in (taxes, trade, gifts) or went out (the rest) in the year in progress. */
export function book(s: GameState, line: LedgerLine, amount: number): void {
  if (amount > 0) s.ledger.now[line] += amount;
}

/** When the year has turned, this year's books become last year's. */
export function rollLedger(s: GameState): void {
  const year = Math.floor(s.tick / YEAR);
  if (year <= s.ledger.year) return;
  // a gap of more than a year leaves last year blank
  s.ledger.last = year === s.ledger.year + 1 ? s.ledger.now : emptyLedger();
  s.ledger.now = emptyLedger();
  s.ledger.year = year;
}

export const ledgerTotal = (l: Ledger): number => [...INCOME, ...SPENDING].reduce((n, k) => n + l[k], 0);
export const incomeOf = (l: Ledger): number => INCOME.reduce((n, k) => n + l[k], 0);
export const spendingOf = (l: Ledger): number => SPENDING.reduce((n, k) => n + l[k], 0);
