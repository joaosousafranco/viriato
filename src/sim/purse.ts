import { book } from './ledger';
import { shiftFavour } from './favour';
import { levelOf } from './levels';
import { GameState, TICKS_PER_MONTH } from './types';

/** Denarii a month: nothing, then the wage of each rank in turn. */
export const SALARY = [0, 2, 5, 10, 20, 30, 45, 60, 80];
/** Gifts closer together than this are worth less each time. */
export const GIFT_YEAR = TICKS_PER_MONTH * 12;
/** The three gifts, from the least: each costs a sum and a share of the savings. */
const GIFTS = [
  { base: 15, share: 1 / 10, worth: [3, 1, 0, 0] },
  { base: 40, share: 1 / 5, worth: [5, 3, 1, 0] },
  { base: 90, share: 1 / 3, worth: [9, 5, 3, 1] },
];

/** The wage that matches the rank held while governing this level. */
export const ownPay = (s: GameState): number => levelOf(s).step;

/** The highest pay the council offers here: 20 a month until the rung of the level passes 4, so older towns play as they did. */
export const maxSalary = (s: GameState): number => Math.min(SALARY.length - 1, Math.max(4, levelOf(s).step));

/** Gifts given in the run the next one would belong to. */
const given = (s: GameState): number => (s.tick - s.lastGift >= GIFT_YEAR ? 0 : s.gifts);

export const giftCost = (s: GameState, gift: number): number => GIFTS[gift].base + Math.floor(s.savings * GIFTS[gift].share);
export const giftWorth = (s: GameState, gift: number): number => GIFTS[gift].worth[Math.min(3, given(s))];

export function giveGift(s: GameState, gift: number): boolean {
  const cost = giftCost(s, gift);
  if (s.savings < cost) return false;
  const worth = giftWorth(s, gift);
  s.gifts = given(s) + 1;
  s.lastGift = s.tick;
  s.savings -= cost;
  shiftFavour(s, worth);
  return true;
}

/** Hand the town some of the savings. */
export function donate(s: GameState, amount: number): void {
  const n = Math.max(0, Math.min(amount, s.savings));
  s.savings -= n;
  s.funds += n;
  book(s, 'gifts', n);
}

/** The wage is paid monthly; each year Viriato judges whether it was fitting. */
export function stepPurse(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH !== 0) return;
  const pay = SALARY[s.salary] ?? 0;
  if (pay && s.funds >= pay) {
    s.funds -= pay;
    book(s, 'salary', pay);
    s.savings += pay;
  }
  if (s.tick % (TICKS_PER_MONTH * 12) !== 0) return;
  const above = s.salary - ownPay(s);
  if (above > 0) shiftFavour(s, -(above + 1));
  else if (above < 0 && !s.wonOnce) shiftFavour(s, 1);
}
