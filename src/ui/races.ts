import { COLOURS, RACE_COST, canHoldRace, chooseColour, holdRace, racing } from '../sim/races';
import { GameState } from '../sim/types';
import { S } from './strings';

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

/** A circus's card: the colour the town cheers, the champion's record and the next race day. */
export function raceCard(s: GameState, refresh: () => void): HTMLElement[] {
  const r = s.raceDays;
  const t = S.races;
  const colour = (c: (typeof COLOURS)[number]): string => t.colours[c].toLowerCase();
  const out: HTMLElement[] = [el('h4', '', t.title), el('p', 'note', t.note)];
  const colours = el('div', 'orders stances');
  colours.setAttribute('role', 'group');
  colours.setAttribute('aria-label', t.cheer);
  for (const c of COLOURS) {
    const b = button('', t.colours[c], () => {
      chooseColour(s, c);
      refresh();
    });
    b.setAttribute('aria-pressed', String(r.favourite === c));
    colours.append(b);
  }
  out.push(colours);
  if (r.champion?.starts) out.push(el('p', 'note', t.champion(t.drivers[r.champion.name], colour(r.champion.colour), r.champion.wins, r.champion.starts)));
  if (racing(s)) {
    out.push(el('p', 'fine', t.running));
    return out;
  }
  if (r.won) out.push(el('p', 'note', t.last(t.drivers[r.won.name], colour(r.won.colour))));
  const refusal = canHoldRace(s);
  const hold = button('primary enter', t.hold(RACE_COST), () => {
    if (holdRace(s)) refresh();
  });
  hold.disabled = !!refusal;
  out.push(hold);
  if (refusal && t.why[refusal]) out.push(el('p', 'warn', t.why[refusal]));
  return out;
}
