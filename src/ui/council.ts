import { WRATH_AT, DISPLEASED_AT, canSend, holding, sendRequest } from '../sim/favour';
import { GameState, TICKS_PER_MONTH, Want } from '../sim/types';
import { S } from './strings';

/** Months left until a tick, counting a part month as a whole one. */
export const monthsLeft = (s: GameState, tick: number): number => Math.max(1, Math.ceil((tick - s.tick) / TICKS_PER_MONTH));

const asked = (want: Want, amount: number): string => S.council.amount(amount, want === 'money' || want === 'food' ? want : S.goods[want].toLowerCase());

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** The short note kept on screen while something is asked of the town, or his warriors are coming. */
export function noteFor(s: GameState): { text: string; mood: '' | 'ready' | 'urgent' } | null {
  if (s.anger) return { text: S.council.noteWrath(monthsLeft(s, s.anger)), mood: 'urgent' };
  const r = s.request;
  if (!r) return null;
  const left = monthsLeft(s, r.due);
  const mood = canSend(s) ? 'ready' : r.late || left <= 4 ? 'urgent' : '';
  return { text: S.council.note(asked(r.want, r.amount), left, r.late), mood };
}

/** What the tab shows; it is redrawn only when this changes, so that its buttons can be pressed. */
export function councilKey(s: GameState): string {
  const r = s.request;
  return [
    Math.floor(s.favour),
    s.anger && monthsLeft(s, s.anger),
    r && [r.want, r.amount, r.late, monthsLeft(s, r.due), holding(s, r.want)].join(),
    s.stockpiled.join(),
    s.buildings.some((b) => b.kind === 'warehouse'),
  ].join('|');
}

/** Viriato's favour and what he asks. */
export function council(s: GameState, changed: () => void): HTMLElement {
  const root = el('div', 'council');
  const bar = el('div', s.favour <= DISPLEASED_AT ? 'meter low' : 'meter');
  const fill = el('i');
  fill.style.width = `${s.favour}%`;
  bar.append(fill);
  const head = el('div', 'row');
  head.append(el('span', '', S.council.favour), el('b', '', S.council.of100(Math.floor(s.favour))));
  root.append(head, bar, el('p', 'note', S.council.how));
  if (s.anger) root.append(el('p', 'bad', S.council.coming(monthsLeft(s, s.anger), WRATH_AT)));
  else if (s.favour <= DISPLEASED_AT) root.append(el('p', 'bad', S.council.low(WRATH_AT)));

  root.append(el('h3', '', S.council.request));
  const r = s.request;
  if (!r) {
    root.append(el('p', '', S.council.nothing));
    return root;
  }
  const have = holding(s, r.want);
  const left = monthsLeft(s, r.due);
  root.append(el('p', 'ask', S.council.asks(asked(r.want, r.amount))), el('p', r.late ? 'bad' : '', r.late ? S.council.late(left) : S.council.within(left)));
  const stock = el('div', have >= r.amount ? 'row met' : 'row');
  stock.append(el('span', '', r.want === 'money' ? S.council.inTreasury : S.council.inStore), el('b', '', S.goals.of(have, r.amount)));
  root.append(stock);

  const send = button('give', S.council.send, () => {
    if (sendRequest(s)) changed();
  });
  send.disabled = !canSend(s);
  root.append(send);

  if (r.want !== 'money' && r.want !== 'food') {
    const good = r.want;
    const held = s.stockpiled.includes(good);
    const sw = button('switch', '', () => {
      s.stockpiled = held ? s.stockpiled.filter((g) => g !== good) : [...s.stockpiled, good];
      changed();
    });
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(held));
    sw.append(el('span', '', S.council.hold(S.goods[good].toLowerCase())), el('i', 'track'));
    root.append(sw, el('p', 'note', S.council.holdNote));
    if (!s.buildings.some((b) => b.kind === 'warehouse')) root.append(el('p', 'bad', S.council.needStore));
  }
  return root;
}
