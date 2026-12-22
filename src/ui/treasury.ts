import { population, setTax, setWages } from '../sim/economy';
import { INCOME, LedgerLine, SPENDING, incomeOf, spendingOf } from '../sim/ledger';
import { moodParts, settlerBand, settlerBandOf, townMood } from '../sim/mood';
import { GameState, PRESSURE_MIN_POP, TAX_STEPS, TICKS_PER_MONTH, WAGE_STEPS } from '../sim/types';
import { addAdvisorTab } from './advisor';
import { S, textOf, type CivText } from './strings';

const T = S.treasury;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function row(label: string, value: string, cls = 'row'): HTMLElement {
  const r = el('div', cls);
  r.append(el('span', '', label), el('b', '', value));
  return r;
}

/** A − name + stepper, the same shape as the council's pay stepper. */
function stepper(name: string, at: number, last: number, less: string, more: string, set: (n: number) => void): HTMLElement {
  const pay = el('div', 'pay');
  const button = (text: string, label: string, to: number, off: boolean): HTMLButtonElement => {
    const b = el('button', '', text);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.disabled = off;
    b.addEventListener('click', () => set(to));
    return b;
  };
  pay.append(button('−', less, at - 1, at <= 0), el('b', '', name), button('+', more, at + 1, at >= last));
  return pay;
}

/** Whole denarii, with the sign dropped: the column says whether it came in or went out. */
const sum = (n: number): string => String(Math.round(n));

function books(s: GameState): HTMLElement {
  const root = el('div', 'ledger');
  const head = el('div', 'cols');
  head.append(el('span'), el('b', '', S.treasury.thisYear), el('b', '', S.treasury.lastYear));
  root.append(head);
  const { now, last } = s.ledger;
  const shown = (k: LedgerLine): boolean => !(['festivals', 'fees', 'requests', 'loot', 'gifts'] as LedgerLine[]).includes(k) || now[k] > 0 || last[k] > 0;
  const group = (title: string, lines: readonly LedgerLine[], total: (l: typeof now) => number): void => {
    root.append(el('h4', '', title));
    for (const k of lines.filter(shown)) {
      const r = el('div', 'cols');
      r.append(el('span', '', typeof T.lines[k] === 'function' ? (T.lines[k] as (t: CivText) => string)(textOf(s.civ)) : (T.lines[k] as string)), el('b', '', sum(now[k])), el('b', '', sum(last[k])));
      root.append(r);
    }
    const t = el('div', 'cols total');
    t.append(el('span', '', title), el('b', '', sum(total(now))), el('b', '', sum(total(last))));
    root.append(t);
  };
  group(T.income, INCOME, incomeOf);
  group(T.spending, SPENDING, spendingOf);
  const net = el('div', 'cols total');
  const gain = (l: typeof now): number => incomeOf(l) - spendingOf(l);
  net.append(el('span', '', T.net), el('b', '', T.signed(Math.round(gain(now)))), el('b', '', T.signed(Math.round(gain(last)))));
  root.append(net);
  return root;
}

/** The mood, its parts, and what it does to settlers. */
function mood(s: GameState): HTMLElement[] {
  const m = townMood(s);
  const bar = el('div', m < 15 ? 'meter low' : 'meter');
  const fill = el('i');
  fill.style.width = `${m}%`;
  bar.append(fill);
  const out: HTMLElement[] = [row(T.moodHead, T.moodOf(m)), bar];
  const parts = moodParts(s);
  for (const k of ['tax', 'wages', 'hunger', 'idle'] as const) if (parts[k]) out.push(row(T.parts[k], T.signed(parts[k]), parts[k] < 0 ? 'row bad' : 'row'));
  if (parts.hunger) out.push(el('p', 'note', T.partNote.hunger));
  if (parts.idle) out.push(el('p', 'note', T.partNote.idle));
  out.push(el('p', 'note', T.bands[settlerBandOf(s)]));
  if (settlerBand(m) === 'none' && population(s) > PRESSURE_MIN_POP) {
    const wait = Math.ceil((s.grace - s.tick) / TICKS_PER_MONTH);
    out.push(el('p', 'bad', wait > 0 ? T.graceNote(wait) : T.leavingWhy(parts, true)));
  } else if (m < 35 && population(s) > PRESSURE_MIN_POP) out.push(el('p', 'bad', T.leavingWhy(parts, false)));
  return out;
}

/** What the tab shows; it is redrawn when this changes (the books once a month), so its buttons can be pressed. */
export const treasuryKey = (s: GameState): string => [s.tax, s.wages, townMood(s), Math.floor(s.tick / TICKS_PER_MONTH), s.ledger.year].join('|');

export function treasury(s: GameState, changed: () => void): HTMLElement {
  const root = el('div', 'council treasury');
  root.append(
    el('h3', '', T.taxHead),
    stepper(T.taxNames[s.tax], s.tax, TAX_STEPS.length - 1, T.lessTax, T.moreTax, (n) => (setTax(s, n), changed())),
    el('p', 'note', T.taxLines[s.tax]),
    el('h3', '', T.wageHead),
    stepper(T.wageNames[s.wages], s.wages, WAGE_STEPS.length - 1, T.lessWages, T.moreWages, (n) => (setWages(s, n), changed())),
    el('p', 'note', T.wageLines[s.wages]),
    ...mood(s),
    el('h3', '', T.bookHead),
    books(s),
  );
  return root;
}

addAdvisorTab({ id: 'treasury', label: T.tab, render: (s, body, update) => body.append(treasury(s, update)), key: treasuryKey });
