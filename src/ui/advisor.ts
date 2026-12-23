import { offeredAll } from '../sim/availability';
import { goalLines } from '../sim/levels';
import { ratingGaps } from '../sim/ratings';
import { sickCounts } from '../sim/sickness';
import { report } from '../sim/step';
import { GameState, TICKS_PER_MONTH } from '../sim/types';
import { council, councilKey } from './council';
import { feudLines } from './feud';
import { gapOf, raidTip, raidWarning, showGap } from './raidwarn';
import { S, howGoal, patronTab, textOf } from './strings';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function row(label: string, value: string): HTMLElement {
  const r = el('div', 'row');
  r.append(el('span', '', label), el('b', '', value));
  return r;
}

/** Months left to meet the goals, or 0 where there is no clock to beat. */
export function monthsToDeadline(s: GameState): number {
  return s.deadline && !s.wonOnce ? Math.max(0, Math.ceil((s.deadline - s.tick) / TICKS_PER_MONTH)) : 0;
}

/** One tab of the advisor screen. New systems add theirs with `addAdvisorTab`. */
export interface AdvisorTab {
  id: string;
  label: string;
  /** The label for the town in play, where it differs by civilization. */
  title?: (s: GameState) => string;
  /** Whether the tab is on offer for this town (all of them by default). */
  shown?(s: GameState): boolean;
  /** Fill the body for this state. */
  render(s: GameState, body: HTMLElement, update: () => void): void;
  /** When given, the body is only rebuilt when this changes (for tabs holding buttons the player is pressing). */
  key?(s: GameState): string;
}

/** The sentence saying what holds a goal's rating back, if anything does. */
function holdingBack(s: GameState, id: string): string {
  const gaps = ratingGaps(s);
  const pct = (share: number): number => Math.max(1, Math.round(share * 100));
  if (id === 'culture' && gaps.culture) return S.goals.gap.culture[gaps.culture.key](pct(gaps.culture.share));
  if (id === 'prosperity' && gaps.prosperity) return S.goals.gap.prosperity(pct(gaps.prosperity.share));
  if (id === 'peace' && gaps.peace) return S.goals.gap.peace;
  return '';
}

function townTab(s: GameState, body: HTMLElement): void {
  const r = report(s);
  body.append(el('h3', '', S.goals.heading));
  for (const g of goalLines(s)) {
    const line = row(S.goals.lineName(g), S.goals.of(g.have, g.need));
    if (g.have >= g.need) line.classList.add('met');
    body.append(line);
    if (g.id !== 'people' && g.have < g.need) {
      const held = holdingBack(s, g.id);
      body.append(el('p', 'note', held ? `${held} ${howGoal(g.id, textOf(s.civ))}` : howGoal(g.id, textOf(s.civ))));
    }
  }
  const left = monthsToDeadline(s);
  if (left) body.append(row(S.goals.timeName, S.goals.time(left)), el('p', 'note', S.goals.timeNote));
  body.append(
    el('h3', '', S.advisorLines.town),
    row(S.advisorLines.housing, String(r.housingFree)),
    row(S.advisorLines.workers, `${r.workers} / ${r.jobs}`),
    row(S.advisorLines.labour, labourLine(s.civ, r.labour)),
    row(S.advisorLines.food, String(r.foodStored)),
    row(S.advisorLines.wages, String(r.wages)),
    row(S.advisorLines.taxes, String(r.taxCollected)),
    row(S.advisorLines.trade, `${s.tradeIncome} / ${s.tradeSpent}`),
    row(S.advisorLines.raids, `${s.raids} / ${s.raidersSlain}`),
  );
  body.append(...feudLines(s));
  const tips = el('ul', 'tips');
  const tip = (n: number, text: string): void => {
    if (n > 0) tips.append(el('li', '', `${n} ${text}`));
  };
  const raidLine = raidTip(s, r.pop >= 120 && s.nextRaid - s.tick < TICKS_PER_MONTH * 2);
  if (raidLine) tips.append(el('li', 'bad', raidLine));
  const standing = raidWarning(s);
  // neutral while the town is merely warned; red only once a band is gathering or here (the line above)
  if (standing && !s.raiders.length && !raidLine) {
    const li = el('li', '', standing);
    const gap = gapOf(s);
    if (gap !== null) {
      // a tap on the line takes the camera to the open tile (the sheet gives way to the map)
      li.classList.add('tap');
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      const go = (): void => showGap(gap);
      li.addEventListener('click', go);
      li.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go()));
    }
    tips.append(li);
  }
  if (r.hungry) tips.append(el('li', 'bad', S.advisorLines.tipHungry));
  tip(r.needs.road, S.advisorLines.tipRoad);
  tip(r.needs.water, S.advisorLines.tipWater);
  tip(r.needs.food, S.advisorLines.tipFood);
  tip(r.needs.shrine, S.advisorLines.tipShrine);
  tip(r.needs.comforts, S.advisorLines.tipComforts);
  // a tip that names buildings waits until they are on offer
  if (offeredAll(s, ['warehouse', 'market'])) tip(r.needs.goods, S.advisorLines.tipGoods);
  const sick = sickCounts(s);
  tip(sick.sick, S.advisorLines.tipSickNow);
  if (offeredAll(s, ['clinic', 'baths'])) tip(sick.atRisk, S.advisorLines.tipSick);
  if (r.workers < r.jobs) tips.append(el('li', '', S.advisorLines.tipWorkers));
  if (r.pop > 20 && offeredAll(s, ['forum']) && !s.buildings.some((b) => b.kind === 'forum')) tips.append(el('li', '', S.advisorLines.tipForum));
  if (!tips.children.length) tips.append(el('li', 'good', S.advisorLines.allGood));
  body.append(el('h3', '', S.advisorLines.needs), tips);
}

const TABS: AdvisorTab[] = [
  { id: 'town', label: S.council.tabs.town, render: townTab },
  { id: 'viriato', label: patronTab(textOf('rome')), title: (s) => patronTab(textOf(s.civ)), render: (s, body, update) => body.append(council(s, update)), key: councilKey },
];

/** The tabs, in order. */
export const advisorTabs = (): readonly AdvisorTab[] => TABS;

/** Join the advisor screen with a new tab (placed after the others, or before the tab `before`). */
export function addAdvisorTab(tab: AdvisorTab, before?: string): void {
  if (TABS.some((t) => t.id === tab.id)) throw new Error(`advisor tab ${tab.id} already exists`);
  const at = before ? TABS.findIndex((t) => t.id === before) : -1;
  if (at < 0) TABS.push(tab);
  else TABS.splice(at, 0, tab);
}

export interface Advisor {
  /** The tab strip for the sheet header. */
  tabs: HTMLElement;
  select(id: string): void;
  /** Redraw the body for the current state (keyed tabs only when their key changed). */
  fill(s: GameState, body: HTMLElement): void;
}

/** A fresh advisor screen, opened on a tab. */
export function createAdvisor(start: string, update: () => void): Advisor {
  let current = TABS.some((t) => t.id === start) ? start : TABS[0].id;
  let shown = '';
  const tabs = el('div', 'tabs');
  tabs.setAttribute('role', 'tablist');
  let last: { s: GameState; body: HTMLElement } | null = null;
  // a row that scrolls (a phone) answers the mouse wheel, which only turns vertically
  tabs.addEventListener(
    'wheel',
    (e) => {
      if (!e.deltaY || e.deltaX || e.ctrlKey || tabs.scrollWidth <= tabs.clientWidth) return;
      tabs.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
  for (const t of TABS) {
    const b = el('button', '', t.label);
    b.type = 'button';
    b.title = t.label;
    b.dataset.tab = t.id;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => {
      current = t.id;
      shown = '';
      if (last) advisor.fill(last.s, last.body);
      // a tab at the edge of a scrolling row is brought fully into view
      b.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
    });
    tabs.append(b);
  }
  const advisor: Advisor = {
    tabs,
    select(id) {
      current = id;
      shown = '';
    },
    fill(s, body) {
      last = { s, body };
      for (const b of tabs.querySelectorAll<HTMLElement>('button')) {
        b.setAttribute('aria-selected', String(b.dataset.tab === current));
        const tabOf = TABS.find((t) => t.id === b.dataset.tab);
        b.hidden = tabOf?.shown ? !tabOf.shown(s) : false;
        const named = tabOf?.title?.(s);
        if (named && b.textContent !== named) b.textContent = b.title = named;
      }
      const tab = TABS.find((t) => t.id === current) ?? TABS[0];
      if (tab.key) {
        const key = `${tab.id}:${tab.key(s)}`;
        if (key === shown) return;
        shown = key;
      } else shown = '';
      body.textContent = '';
      tab.render(s, body, update);
    },
  };
  return advisor;
}

/** Who works where, in the words of the civilization: "Food 3, Steading 15". */
export function labourLine(civ: GameState['civ'], labour: Record<keyof typeof S.advisorLines.sectors, number>): string {
  const word = (k: keyof typeof labour): string => (k === 'city' ? textOf(civ).cityWord : S.advisorLines.sectors[k]);
  return (Object.keys(labour) as (keyof typeof labour)[]).filter((k) => labour[k]).map((k) => `${word(k)} ${labour[k]}`).join(', ') || '0';
}
