import { TICKS_PER_MONTH } from './types';

/** Months of the year, counted from March (0), the first month of spring: every level begins in spring. */
export const MONTHS_PER_YEAR = 12;
/** Longships sail in the first eight months, March to October, and are hauled out for the other four. */
export const SAILING_MONTHS = 8;

/** The civilizations whose calendar the seasons rule: their year opens in March, so their months are named from there. */
export const SEASONAL: readonly string[] = ['norse'];
/** The month to show on the calendar, as an index into January to December: a seasonal town begins in March. */
export const calendarMonth = (civ: string, tick: number): number => (monthOfYear(tick) + (SEASONAL.includes(civ) ? 2 : 0)) % MONTHS_PER_YEAR;

export const monthOfYear = (tick: number): number => Math.floor(tick / TICKS_PER_MONTH) % MONTHS_PER_YEAR;
export const sailing = (tick: number): boolean => monthOfYear(tick) < SAILING_MONTHS;
/** The first tick of the next March after this tick. */
export const nextSpring = (tick: number): number => (Math.floor(tick / (TICKS_PER_MONTH * MONTHS_PER_YEAR)) + 1) * TICKS_PER_MONTH * MONTHS_PER_YEAR;
