import { offers } from '../sim/levels';
import { PartnerId, partnerById } from '../sim/partners';
import { ENSLAVED_WORK, UNREST_WARN, atWork, buyEnslaved, canBuy, canSell, free, guardShare, hasSlavery, hungry, idleCount, roomToFree, sellEnslaved, setAllowed, worksHere, SELL_SHARE } from '../sim/slavery';
import { partnersOf } from '../sim/trade';
import { Building, GameState, Kind, TICKS_PER_MONTH } from '../sim/types';
import { addAdvisorTab } from './advisor';
import { S, placeText, slaveryOf, textOf } from './strings';


/** What the last press said, kept while the tab redraws. */
let said = '';
let saidAt = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function row(label: string, value: string, cls = 'row'): HTMLElement {
  const r = el(`div`, cls);
  r.append(el('span', '', label), el('b', '', value));
  return r;
}

/** The revolt risk as a line that turns red from 70%, with its meter and what would ease it. */
export function riskLines(s: GameState): HTMLElement[] {
  const T = slaveryOf(s.civ);
  const risk = Math.round(s.enslaved.unrest);
  const high = risk >= UNREST_WARN;
  const bar = el('div', high ? 'meter low' : 'meter');
  const fill = el('i');
  fill.style.width = `${risk}%`;
  bar.append(fill);
  const out = [row(T.risk, `${risk}%`, high ? 'row danger' : 'row'), bar, el('p', high ? 'warn' : 'note', high ? T.remedyHigh(textOf(s.civ)) : T.remedy(textOf(s.civ)))];
  return out;
}

/** The switch for one kind of workplace: the same one on the Labour tab and on a workplace's card. */
export function workSwitch(s: GameState, kind: Kind, label: string, changed: () => void): HTMLButtonElement {
  const T = slaveryOf(s.civ);
  const on = worksHere(s, kind);
  const sw = el('button', 'switch');
  sw.type = 'button';
  sw.setAttribute('role', 'switch');
  sw.setAttribute('aria-checked', String(on));
  sw.append(el('span', 'what', label), el('span', 'state', on ? T.yes : T.no), el('i', 'track'));
  // on a click, not on the press, so that a finger scrolling the card does not flip a switch
  sw.addEventListener('click', () => {
    setAllowed(s, kind, !on);
    changed();
  });
  return sw;
}

/** What a workplace's card says about enslaved workers: how many of its crew, the switch, and the risk when there are any. */
export function workplaceLines(s: GameState, b: Building, changed: () => void): HTMLElement[] {
  const T = slaveryOf(s.civ);
  if (!hasSlavery(s) || !ENSLAVED_WORK[s.civ].includes(b.kind) || !offers(s.level, b.kind)) return [];
  const out: HTMLElement[] = [];
  const list = el('div', 'switches');
  list.append(workSwitch(s, b.kind, T.here, changed));
  out.push(list);
  if (b.enslaved) {
    out.push(el('p', 'note', T.cardCrew(b.enslaved, b.workers)), ...riskLines(s));
  }
  return out;
}

/** What one town sells and buys in people: each line and its button, as the Labour tab and the town's trade card show them. */
export function dealLines(s: GameState, id: PartnerId, changed: () => void): HTMLElement[] {
  const T = slaveryOf(s.civ);
  const coin = textOf(s.civ).currency.toLowerCase();
  const out: HTMLElement[] = [];
  const d = partnerById(id).slaves;
  if (!d || !s.routes.includes(id)) return out;
  const name = placeText(id).name;
  const sold = s.traded[`${id}:slaves`] ?? 0;
  const bought = s.traded[`${id}:slaves-sold`] ?? 0;
  const lines: [string, string, () => number, string][] = [];
  if (d.sells > 0) {
    const can = canBuy(s, id);
    const why = can > 0 ? '' : d.sells - sold <= 0 ? T.limitReached : T.shortFunds;
    lines.push([T.buyAt(name, Math.max(0, d.sells - sold), d.price, coin), T.buy(5), () => buyEnslaved(s, id, 5), why]);
  }
  if (d.buys > 0) {
    const can = canSell(s, id);
    const why = can > 0 ? '' : d.buys - bought <= 0 ? T.limitReached : T.nobody;
    lines.push([T.sellAt(name, Math.max(0, d.buys - bought), Math.floor(d.price * SELL_SHARE), coin), T.sell(5), () => sellEnslaved(s, id, 5), why]);
  }
  for (const [text, label, act, why] of lines) {
    out.push(el('p', 'note', text));
    const btns = el('div', 'switch-all');
    const b = el('button', 'plain', label);
    b.type = 'button';
    b.disabled = why !== '';
    b.addEventListener('click', () => {
      const n = act();
      said = label.startsWith('Buy') ? T.bought(n) : T.sold(n);
      saidAt = s.tick;
      changed();
    });
    btns.append(b);
    out.push(btns);
    if (why) out.push(el('p', 'note', why));
  }
  return out;
}

function trade(s: GameState, changed: () => void): HTMLElement[] {
  const T = slaveryOf(s.civ);
  const out: HTMLElement[] = [];
  for (const p of partnersOf(s)) out.push(...dealLines(s, p.id, changed));
  return out.length ? [el('h3', '', T.tradeHead), el('p', 'note', T.tradeNote), ...out] : [el('h3', '', T.tradeHead), el('p', 'note', T.noRoutes)];
}

/** The Labour tab: who is in the pool, how restless, where they work, and the ways to free, buy and sell. */
export function labour(s: GameState, changed: () => void): HTMLElement {
  const T = slaveryOf(s.civ);
  const root = el('div', 'council labour');
  const e = s.enslaved;
  root.append(el('h3', '', T.head), el('p', 'note', T.note), row(T.people, String(e.people)), row(T.atWork, String(atWork(s))), row(T.idle, String(idleCount(s))));
  if (e.people > 0) {
    root.append(...riskLines(s));
    root.append(el('p', 'note', T.guards(Math.round(guardShare(s) * 100))));
    if (hungry(s)) root.append(el('p', 'warn', T.hungry));
  } else root.append(el('p', 'note', T.none));
  root.append(el('h3', '', T.workHead), el('p', 'note', T.workNote));
  const list = el('div', 'switches');
  for (const k of ENSLAVED_WORK[s.civ]) if (offers(s.level, k)) list.append(workSwitch(s, k, textOf(s.civ).tools[k], changed));
  root.append(list);
  root.append(el('h3', '', T.freeHead), el('p', 'note', T.freeNote));
  const room = roomToFree(s);
  const acts = el('div', 'switch-all');
  const free5 = el('button', 'plain', T.free5);
  const freeAll = el('button', 'plain', T.freeAll);
  for (const [b, n] of [[free5, 5], [freeAll, Infinity]] as const) {
    b.type = 'button';
    b.disabled = e.people <= 0 || room <= 0;
    b.addEventListener('click', () => {
      const want = Math.min(n, e.people);
      const got = free(s, n);
      saidAt = s.tick;
      said = got > 0 ? T.freed(got) + (got < want ? ` ${T.someRoom(want - got)}` : '') : T.noRoom;
      changed();
    });
    acts.append(b);
  }
  root.append(acts);
  if (e.people > 0 && room <= 0) root.append(el('p', 'note', T.noRoom));
  if (s.tick < saidAt) said = '';
  if (said && s.tick - saidAt < TICKS_PER_MONTH) root.append(el('p', 'note result', said));
  root.append(...trade(s, changed));
  return root;
}

/** What the Labour tab shows; it is redrawn when this changes, so the buttons in it can be pressed. */
export const labourKey = (s: GameState): string =>
  [s.enslaved.people, Math.round(s.enslaved.unrest), s.enslaved.kinds.join(','), s.routes.join(','), Math.floor(s.tick / TICKS_PER_MONTH), Math.floor(s.funds / 50), atWork(s)].join('|');

addAdvisorTab({ id: 'labour', label: S.slavery.tab, render: (s, body, update) => body.append(labour(s, update)), key: labourKey, shown: hasSlavery });
