import { ANGRY_AT, FESTIVALS, FESTIVAL_SIZES, FestivalSize, canHoldFestival, coverage, festivalNeed, holdFestival, holyPlaces, festivalAge } from '../sim/gods';
import { GODS, God, GameState, Good, TICKS_PER_MONTH } from '../sim/types';
import { godCss } from '../render/godColours';
import { addAdvisorTab } from './advisor';
import { S, textOf, type CivText, type GodText } from './strings';

const T = S.gods;
/** The gods of the town's own civilization: their names and the words about them. */
const gt = (s: GameState) => textOf(s.civ).gods;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** The mood meter: a bar that turns red once the god is angry. */
export function moodMeter(mood: number): HTMLElement {
  const bar = el('div', mood <= ANGRY_AT ? 'meter low' : 'meter');
  const fill = el('i');
  fill.style.width = `${Math.round(mood)}%`;
  bar.append(fill);
  return bar;
}

/** In a sentence: how the god feels. */
export const moodNote = (mood: number, g: GodText): string => (mood <= ANGRY_AT ? g.angry : mood >= 80 ? T.moodNote.pleased : T.moodNote.calm);

/** What a god's wrath or blessing is still doing to the town, in sentences: only Bandua's last. */
export function godEffects(s: GameState, g: God): string[] {
  if (g !== 'bandua') return [];
  const left = s.gods.bandua.until - s.tick;
  return [...(left > 0 ? [T.curse(Math.ceil(left / TICKS_PER_MONTH))] : []), ...(s.gods.bandua.ward ? [T.warded] : [])];
}

/** What a shrine or temple's card says of its god: whom it is for, how the god feels and a way to the festivals. */
export function godCard(s: GameState, g: God, openGods: () => void): HTMLElement[] {
  const mood = Math.round(s.gods[g].mood);
  const row = el('div', mood <= ANGRY_AT ? 'row danger' : 'row');
  row.append(el('span', '', T.mood), el('b', '', T.moodOf(mood)));
  const dedicated = el('div', 'row god-row');
  const dot = el('i', 'god-dot');
  dot.style.background = godCss(g);
  dedicated.append(dot, el('span', '', T.dedicated(g, gt(s))));
  const out: HTMLElement[] = [dedicated, row, moodMeter(mood)];
  if (mood <= ANGRY_AT) out.push(el('p', 'warn', gt(s).angry));
  for (const line of godEffects(s, g)) out.push(el('p', 'warn', line));
  const go = el('button', 'primary enter', T.festival);
  go.type = 'button';
  go.addEventListener('click', openGods);
  out.push(go);
  return out;
}

/** The choice of god offered when a shrine or temple is about to be placed: one button each, the chosen one pressed. */
export function dedication(s: GameState, changed: () => void): HTMLElement {
  const root = el('div', 'dedicate');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', T.chooseGod);
  root.append(el('span', 'label', T.chooseGod));
  const buttons = el('div', 'choices');
  for (const g of GODS) {
    const b = el('button', 'choice', gt(s).names[g]);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(s.lastGod === g));
    const dot = el('i', 'god-dot');
    dot.style.background = godCss(g);
    b.prepend(dot);
    b.addEventListener('click', () => {
      s.lastGod = g;
      changed();
    });
    buttons.append(b);
  }
  root.append(buttons);
  return root;
}

const monthsSince = (s: GameState, g: God): number | null => {
  const age = festivalAge(s, g);
  return age === null ? null : Math.floor(age / TICKS_PER_MONTH);
};

function festivalButtons(s: GameState, g: God, changed: () => void): HTMLElement[] {
  const grid = el('div', 'festivals');
  let why = '';
  for (const size of FESTIVAL_SIZES) {
    const f = FESTIVALS[size];
    const can = canHoldFestival(s, g, size);
    const b = el('button', '', '');
    b.type = 'button';
    b.disabled = !can.ok;
    b.setAttribute('aria-label', `${T.festivalTo(g, gt(s))}: ${T.sizes[size]}`);
    b.append(el('b', '', T.sizes[size]), el('span', '', T.cost(textOf(s.civ), f.cost, festivalNeed(s, size).n, festivalNeed(s, size).good)));
    b.addEventListener('click', () => {
      if (holdFestival(s, g, size)) changed();
    });
    grid.append(b);
    if (!can.ok && !why) why = typeof T.why[can.why] === 'function' ? (T.why[can.why] as (t: CivText, good?: Good) => string)(textOf(s.civ), festivalNeed(s, size).good) : (T.why[can.why] as string);
  }
  return [grid, ...(why ? [el('p', 'note', why)] : [])];
}

function godSection(s: GameState, g: God, changed: () => void): HTMLElement {
  const sec = el('section', 'god');
  const mood = Math.round(s.gods[g].mood);
  const head = el('h4', '');
  const dot = el('i', 'god-dot');
  dot.style.background = godCss(g);
  head.append(dot, el('span', '', gt(s).names[g]), el('small', '', gt(s).domains[g]));
  const places = holyPlaces(s, g);
  const row = el('div', mood <= ANGRY_AT ? 'row danger' : 'row');
  row.append(el('span', '', T.mood), el('b', '', T.moodOf(mood)));
  const last = monthsSince(s, g);
  sec.append(
    head,
    row,
    moodMeter(mood),
    el('p', mood <= ANGRY_AT ? 'bad' : 'note', moodNote(mood, gt(s))),
    ...godEffects(s, g).map((line) => el('p', 'bad', line)),
    el('p', 'note', `${T.served(places.shrines, places.temples, gt(s))}. ${T.reach(Math.round(coverage(s, g) * 100))}`),
    el('p', 'note', last === null ? T.neverFestival : T.lastFestival(last)),
    el('p', 'note', `${T.blessingHead}: ${gt(s).blessing[g]} ${T.wrathHead}: ${gt(s).wrath[g]}`),
    ...festivalButtons(s, g, changed),
  );
  return sec;
}

/** The tab is redrawn when this changes, so that a festival button can be pressed without the tab being rebuilt under the finger. */
export const godsKey = (s: GameState): string =>
  [
    Math.floor(s.tick / TICKS_PER_MONTH),
    godEffects(s, 'bandua').join(),
    ...GODS.map((g) => [Math.round(s.gods[g].mood), ...FESTIVAL_SIZES.map((z: FestivalSize) => { const c = canHoldFestival(s, g, z); return c.ok ? 'y' : c.why; })].join()),
  ].join('|');

export function gods(s: GameState, changed: () => void): HTMLElement {
  const root = el('div', 'council gods');
  root.append(el('p', 'note', gt(s).intro));
  for (const g of GODS) root.append(godSection(s, g, changed));
  return root;
}

addAdvisorTab({ id: 'gods', label: T.tab, render: (s, body, update) => body.append(gods(s, update)), key: godsKey });
