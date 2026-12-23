import { closedRoutes } from '../sim/fleet';
import { GameState } from '../sim/types';
import { S, placeText, textOf } from './strings';

const T = S.voyage;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** The advisor's lines on the feud: how high it stands, what it does to raids on the town, and which routes are shut and for how long. Nothing for a town with neither. */
export function feudLines(s: GameState): HTMLElement[] {
  const shut = closedRoutes(s);
  if (s.feud <= 0 && !shut.length) return [];
  const t = textOf(s.civ);
  const out: HTMLElement[] = [el('h3', '', T.feudHead)];
  const row = el('div', s.feud >= 3 ? 'row danger' : 'row');
  row.append(el('span', '', T.feudRow), el('b', '', String(s.feud)));
  out.push(row, el('p', s.feud >= 3 ? 'warn' : 'note', `${T.feud(s.feud)} ${s.feud > 0 ? T.remedy(t.tools.tower, t.tools.wall, t.tools.fort) : ''}`.trim()));
  if (shut.length) {
    out.push(el('p', 'note', T.shutHead));
    for (const r of shut) out.push(el('p', 'note', T.reopens(placeText(r.id).name, r.months)));
  }
  return out;
}
