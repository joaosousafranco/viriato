import { COVERED, coverageOf } from '../sim/coverage';
import { SICK_WARN, sickCounts } from '../sim/sickness';
import { GameState } from '../sim/types';
import { addAdvisorTab } from './advisor';
import { S } from './strings';

const T = S.coverage;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** One row per service: its name, the share of homes it reached, and a bar that turns red below half. */
export function coverage(s: GameState): HTMLElement {
  const root = el('div', 'coverage');
  root.append(el('p', 'note', T.intro));
  const all = coverageOf(s);
  if (!COVERED.some((k) => all[k].houses)) root.append(el('p', 'note', T.empty));
  else
    for (const k of COVERED) {
      const { reached, houses } = all[k];
      if (!houses) continue;
      const low = reached * 2 < houses;
      const row = el('div', low ? 'row danger' : 'row');
      row.append(el('span', '', T.names[k]), el('b', '', T.share(reached, houses)));
      const bar = el('div', low ? 'meter low' : 'meter');
      const fill = el('i');
      fill.style.width = `${Math.round((reached / houses) * 100)}%`;
      bar.append(fill);
      root.append(row, bar);
    }
  const sick = sickCounts(s);
  root.append(el('h3', '', T.sickHead));
  if (sick.sick) root.append(el('p', 'warn', T.sickNow(sick.sick)));
  if (sick.atRisk) root.append(el('p', 'warn', T.atRisk(sick.atRisk, SICK_WARN)));
  if (!sick.sick && !sick.atRisk) root.append(el('p', 'fine', T.fine));
  else root.append(el('p', 'note', T.fix));
  return root;
}

addAdvisorTab({ id: 'coverage', label: T.tab, render: (s, body) => body.append(coverage(s)) });
