import { canStartStage, stageNeeds, stageOf, startStage } from '../sim/works';
import { GameState, Building, Good, TICKS_PER_MONTH, WORKS, isWorkKind } from '../sim/types';
import { S, textOf } from './strings';

const T = S.works;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

const goodsOf = (b: Building, stage: number): [Good, number][] => Object.entries(WORKS[b.kind as 'cryptoporticus'][stage].goods) as [Good, number][];

/** What the card of a great work shows: the stages, what has come and what is missing, and the button to begin the next. */
export function workCard(s: GameState, b: Building, refresh: () => void): HTMLElement[] {
  if (!isWorkKind(b.kind)) return [];
  const out: HTMLElement[] = [];
  const names = T.stageNames[b.kind];
  if (!b.build) {
    const done = [el('p', 'fine', T.finished), el('p', 'note', T.gifts[b.kind])];
    if (!b.staffed) done.push(el('p', 'warn', T.finishedNoCrew));
    return done;
  }
  const stage = stageOf(b)!;
  const n = b.build.stage;
  const head = el('div', 'row');
  head.append(el('span', '', T.stageOf(n + 1)), el('b', '', names[n]));
  out.push(head);
  const needs = stageNeeds(b);
  const short = needs.filter((x) => x.have < x.need);
  if (b.build.started) {
    const total = stage.months * TICKS_PER_MONTH;
    const percent = Math.min(100, Math.round((b.build.worked / total) * 100));
    const bar = el('div', 'meter');
    const fill = el('i');
    fill.style.width = T.percent(percent);
    bar.append(fill);
    const time = el('div', 'row');
    time.append(el('span', '', T.time), el('b', '', T.percent(percent)));
    out.push(time, bar);
    for (const x of needs) {
      const r = el('div', x.have < x.need ? 'row danger' : 'row');
      r.append(el('span', '', textOf(s.civ).goods[x.good]), el('b', '', T.ratio(x.have, x.need)));
      out.push(r);
    }
    if (short.length) out.push(el('p', 'warn', T.missing(short.map((x) => ({ good: x.good, n: x.need - x.have })), textOf(s.civ).goods)));
    else out.push(el('p', 'note', T.allIn));
    if (!b.staffed) out.push(el('p', 'warn', T.noCrew(short.length > 0)));
  } else {
    out.push(el('p', 'note', T.idleHint));
    out.push(el('p', 'note', T.terms(textOf(s.civ), stage.money, goodsOf(b, n), textOf(s.civ).goods)));
    const why = canStartStage(s, b);
    if (why === 'funds') out.push(el('p', 'warn', T.noFunds(textOf(s.civ), stage.money)));
    const go = el('button', 'primary start-stage');
    go.type = 'button';
    go.setAttribute('aria-label', T.start(n + 1));
    go.append(el('span', 'label', T.startLabel(textOf(s.civ), n + 1, stage.money)));
    go.disabled = why !== null;
    go.addEventListener('click', () => {
      if (startStage(s, b)) refresh();
    });
    out.push(go);
  }
  // every stage, done, under way or to come
  const list = el('div', 'stages');
  names.forEach((name, i) => {
    const state = i < n ? T.done : i === n ? (b.build!.started ? T.building : T.waiting) : '';
    const r = el('div', i < n ? 'row stage-done' : i === n ? 'row stage-now' : 'row');
    r.append(el('span', '', `${i + 1}. ${name}`), el('b', '', state || T.startCost(textOf(s.civ), WORKS[b.kind as 'cryptoporticus'][i].money)));
    list.append(r);
    if (i >= n) list.append(el('p', 'note small', T.goodsList(goodsOf(b, i), textOf(s.civ).goods)));
  });
  out.push(el('h4', '', T.perStage), list);
  return out;
}
