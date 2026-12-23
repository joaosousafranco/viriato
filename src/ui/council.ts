import { WRATH_AT, DISPLEASED_AT, canSend, holding, noRoad, sendRequest } from '../sim/favour';
import { FINE_GOODS, canSendFine, fineAgain, fineChoices, fineNoRoad, sendFine } from '../sim/fine';
import { SALARY, donate, giftCost, giftWorth, giveGift, maxSalary, ownPay } from '../sim/purse';
import { GameState, TICKS_PER_MONTH, Want } from '../sim/types';
import { S, textOf } from './strings';

/** Months left until a tick, counting a part month as a whole one. */
export const monthsLeft = (s: GameState, tick: number): number => Math.max(1, Math.ceil((tick - s.tick) / TICKS_PER_MONTH));

const asked = (s: GameState, want: Want, amount: number): string => S.council.amount(textOf(s.civ), amount, want === 'money' || want === 'food' ? want : textOf(s.civ).goods[want].toLowerCase());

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
  if (s.anger) return { text: S.council.noteWrath(textOf(s.civ), monthsLeft(s, s.anger)), mood: 'urgent' };
  const r = s.request;
  if (!r) return null;
  const left = monthsLeft(s, r.due);
  const mood = canSend(s) ? 'ready' : r.late || left <= 4 ? 'urgent' : '';
  return { text: S.council.note(textOf(s.civ), asked(s, r.want, r.amount), left, r.late), mood };
}

/** What the tab shows; it is redrawn only when this changes, so that its buttons can be pressed. */
export function councilKey(s: GameState): string {
  const r = s.request;
  return [
    Math.floor(s.favour),
    s.anger && monthsLeft(s, s.anger),
    r && [r.want, r.amount, r.late, monthsLeft(s, r.due), holding(s, r.want), noRoad(s)].join(),
    s.stockpiled.join(),
    fineNoRoad(s),
    s.buildings.some((b) => b.kind === 'warehouse'),
    s.savings,
    s.salary,
    giftWorth(s, 2),
  ].join('|');
}

/** The governor's own money: what they are paid, and what they do with it. */
function purse(s: GameState, changed: () => void): HTMLElement[] {
  const savings = el('div', 'row');
  savings.append(el('span', '', S.council.savings), el('b', '', S.council.money(textOf(s.civ), s.savings)));

  const pay = el('div', 'pay');
  const less = button('', '−', () => {
    s.salary--;
    changed();
  });
  less.setAttribute('aria-label', S.council.lessPay);
  less.disabled = s.salary <= 0;
  const more = button('', '+', () => {
    s.salary++;
    changed();
  });
  more.setAttribute('aria-label', S.council.morePay);
  more.disabled = s.salary >= maxSalary(s);
  const rank = el('b', '', s.salary ? S.council.pay(SALARY[s.salary]) : S.council.noPay);
  if (s.salary) rank.append(el('small', '', textOf(s.civ).ranks[s.salary - 1]));
  pay.append(less, rank, more);

  const gifts = el('div', 'gifts');
  textOf(s.civ).gifts.forEach((name, i) => {
    const worth = giftWorth(s, i);
    const b = button('', '', () => {
      if (giveGift(s, i)) changed();
    });
    b.append(el('b', '', name), el('span', '', S.council.giftLine(textOf(s.civ), giftCost(s, i), worth)));
    b.disabled = s.savings < giftCost(s, i) || worth <= 0;
    gifts.append(b);
  });

  const town = el('div', 'to-town');
  for (const [label, amount] of [[S.council.giveSome(50), 50], [S.council.giveAll, s.savings]] as const) {
    const b = button('', label, () => {
      donate(s, amount);
      changed();
    });
    b.disabled = s.savings <= 0;
    town.append(b);
  }
  const fine = fineGifts(s, changed);
  return [
    el('h3', '', S.council.purse),
    savings,
    pay,
    el('p', 'note', S.council.payNote(textOf(s.civ).ranks[ownPay(s) - 1])),
    el('h3', '', S.council.giftHead),
    gifts,
    ...fine,
    town,
  ];
}

/** The North's fine goods for the Jarl: a button for each held, or one grey one with the reason. Empty elsewhere. */
function fineGifts(s: GameState, changed: () => void): HTMLElement[] {
  if (s.civ !== 'norse') return [];
  const t = textOf(s.civ);
  const grid = el('div', 'gifts pairs');
  const ready = s.tick >= fineAgain(s);
  const choices = fineChoices(s);
  for (const c of choices) {
    const b = button('', '', () => {
      if (sendFine(s, c.good)) changed();
    });
    b.append(el('b', '', S.council.fineAmount(c.amount, t.goods[c.good])), el('span', '', S.council.fineFavour(c.favour)));
    b.disabled = !canSendFine(s);
    grid.append(b);
  }
  if (!choices.length) {
    const b = button('', S.council.fineSend, () => {});
    b.disabled = true;
    grid.append(b);
  }
  const none = fineNoRoad(s) ? S.council.fineNoRoad : S.council.fineNone(FINE_GOODS.map((g) => t.goods[g].toLowerCase()));
  const why = !choices.length ? none : s.favour >= 100 ? S.council.fineFull : !ready ? S.council.fineWait(monthsLeft(s, fineAgain(s))) : '';
  return [el('h3', '', S.council.fineHead), grid, el('p', 'note', why || S.council.fineNote)];
}

/** Viriato's favour, what he asks, and the governor's purse. */
export function council(s: GameState, changed: () => void): HTMLElement {
  const root = el('div', 'council');
  const bar = el('div', s.favour <= DISPLEASED_AT ? 'meter low' : 'meter');
  const fill = el('i');
  fill.style.width = `${s.favour}%`;
  bar.append(fill);
  const head = el('div', 'row');
  head.append(el('span', '', S.council.favour(textOf(s.civ).patron)), el('b', '', S.council.of100(Math.floor(s.favour))));
  root.append(head, bar, el('p', 'note', S.council.how));
  if (s.anger) root.append(el('p', 'bad', S.council.coming(monthsLeft(s, s.anger), WRATH_AT)));
  else if (s.favour <= DISPLEASED_AT) root.append(el('p', 'bad', S.council.low(WRATH_AT)));

  root.append(el('h3', '', S.council.request));
  const r = s.request;
  if (!r) {
    root.append(el('p', '', S.council.nothing), ...purse(s, changed));
    return root;
  }
  const have = holding(s, r.want);
  const left = monthsLeft(s, r.due);
  root.append(el('p', 'ask', S.council.asks(asked(s, r.want, r.amount))), el('p', r.late ? 'bad' : '', r.late ? S.council.late(left) : S.council.within(left)));
  const stock = el('div', have >= r.amount ? 'row met' : 'row');
  stock.append(el('span', '', r.want === 'money' ? S.council.inTreasury : S.council.inStore), el('b', '', S.goals.of(have, r.amount)));
  root.append(stock);

  const send = button('give', S.council.send, () => {
    if (sendRequest(s)) changed();
  });
  send.disabled = !canSend(s);
  root.append(send);
  if (noRoad(s)) root.append(el('p', 'bad', S.council.noRoad));

  if (r.want !== 'money' && r.want !== 'food') {
    const good = r.want;
    const held = s.stockpiled.includes(good);
    const sw = button('switch', '', () => {
      s.stockpiled = held ? s.stockpiled.filter((g) => g !== good) : [...s.stockpiled, good];
      changed();
    });
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(held));
    sw.append(el('span', 'what', S.council.hold(textOf(s.civ).goods[good].toLowerCase())), el('i', 'track'));
    root.append(sw, el('p', 'note', S.council.holdNote));
    if (!s.buildings.some((b) => b.kind === 'warehouse')) root.append(el('p', 'bad', S.council.needStore));
  }
  root.append(...purse(s, changed));
  return root;
}
