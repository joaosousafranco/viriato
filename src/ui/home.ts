import './home.css';
import { SavedGame, latestByCiv } from '../save/save';
import { CivId, civById, playableCivs } from '../sim/civs';
import { LEVELS, createLevel, levelById, rankOf, unlocked } from '../sim/levels';
import { Difficulty, GameState, LevelId } from '../sim/types';
import { drawPlan, townLine } from './plan';
import { standingLine } from './standing';
import { S, textOf } from './strings';

export interface HomeHandlers {
  /** Carry on the saved town of a level. */
  onResume(level: LevelId): void;
  /** Found a new town on a level, replacing any saved one. */
  onNew(level: LevelId, difficulty: Difficulty): void;
}

export interface Home {
  readonly open: boolean;
  /** Show the front page with these saved games (null when storage cannot be read), the levels won and the difficulty. */
  show(saved: SavedGame[] | null, won: LevelId[], difficulty: Difficulty, savings: number): void;
  hide(): void;
}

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

/** The emblem of each civilization: a round shield with its sign. Drawn here, in the page's own colours. */
const EMBLEMS: Partial<Record<CivId, string>> = {
  rome: "<svg viewBox='0 0 60 60' aria-hidden='true'><circle cx='30' cy='30' r='28' fill='#8a2a20'/><path d='M14 38c4-14 10-20 16-22 6 2 12 8 16 22' stroke='#c99a3b' stroke-width='3' fill='none'/><path d='M18 30l-4-6M22 24l-3-7M42 30l4-6M38 24l3-7' stroke='#c99a3b' stroke-width='3'/><text x='30' y='46' font-size='10' text-anchor='middle' fill='#f3e8cb' font-family='serif'>SPQR</text></svg>",
  italia: "<svg viewBox='0 0 60 60' aria-hidden='true'><circle cx='30' cy='30' r='28' fill='#4b2c5e'/><path d='M12 31c0-4 4-6 9-6h14c3 0 5-2 7-5l2 3c0 3-1 5-3 6l3 7h-4l-3-5H21l-2 5h-4l2-5c-3 0-5-1-5-0z' fill='#e6d3a3'/><path d='M40 21l3-4 1 5' fill='#e6d3a3'/><circle cx='25' cy='46' r='3.4' fill='#c99a3b'/><circle cx='35' cy='46' r='3.4' fill='#c99a3b'/><path d='M20 41h20' stroke='#c99a3b' stroke-width='2'/></svg>",
  norse: "<svg viewBox='0 0 60 60' aria-hidden='true'><circle cx='30' cy='30' r='28' fill='#2f4a5c'/><path d='M10 36h40l-6 8H16z' fill='#c99a3b'/><path d='M12 36c-3-6 0-12 4-12M48 36c3-6 0-12-4-12' stroke='#c99a3b' stroke-width='3' fill='none'/><path d='M30 12v24' stroke='#f3e8cb' stroke-width='2'/><path d='M30 14l12 6-12 10z' fill='#8a2a20'/></svg>",
};

function plan(name: string, s: GameState): HTMLCanvasElement {
  const c = el('canvas', 'plan');
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', S.home.plan(name));
  drawPlan(c, s);
  return c;
}

/** The front page: carry on a saved town, or found a new one as far up the campaign as has been won. */
export function createHome(root: HTMLElement, h: HomeHandlers): Home {
  let open = false;
  let difficulty: Difficulty = 'normal';
  /** The civilization to start a new town in. Rome is pressed when the page opens. */
  let civ: CivId = playableCivs()[0].id;
  /** The line under the title, which follows the civilization chosen. */
  let tagline: HTMLElement | null = null;
  /** The line that says there are no saved games, when there are none: it names the chosen civilization's first town. */
  let noSaves: HTMLElement | null = null;
  /** Takes back a "replace saved town" that was asked for but not pressed again. */
  let disarm: (() => void) | null = null;
  /** Which of the two pages is up. */
  let page: 'play' | 'saves' = 'play';
  /** What the page was last shown with, to draw either page from. */
  let shown: { saved: SavedGame[] | null; won: LevelId[]; savings: number } = { saved: null, won: [], savings: 0 };
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return;
    if (disarm) disarm();
    else if (page === 'saves') go('play');
  });

  /** A saved town: its map, how it stands and the way back into it. On the home page it also names its civilization. */
  function savedRow({ level, result, at }: SavedGame, first: boolean, full: boolean): HTMLElement {
    const civOf = levelById(level).civ;
    const name = textOf(civOf).levels[level].name;
    const title = S.levelTitle(levelById(level).step, name);
    const item = el('li', 'save');
    const about = el('div', 'about');
    if (!full) about.append(el('span', 'of', S.civs[civOf].name));
    about.append(el('h3', '', title));
    if (result.ok) about.append(el('p', '', townLine(result.state)));
    else about.append(el('p', 'bad', S.home.unreadable));
    if (full && at !== null) about.append(el('p', 'date', S.home.savedOn(new Date(at).toLocaleDateString())));
    item.append(plan(name, result.ok ? result.state : createLevel(level)), about);
    if (result.ok) {
      const resume = button(first ? 'go' : 'go quiet', S.home.resume, () => h.onResume(level));
      resume.setAttribute('aria-label', `${S.home.resume}: ${title}`);
      item.append(resume);
    }
    return item;
  }

  function savedList(saved: SavedGame[], full: boolean): HTMLElement {
    const list = el('ul', 'saves');
    list.append(...saved.map((g, i) => savedRow(g, i === 0, full)));
    return list;
  }

  /** What there is to say when there is nothing to list. */
  function nothingSaved(saved: SavedGame[] | null): HTMLElement {
    const line = el('p', 'empty', saved ? S.home.none(textOf(civ)) : S.home.noStorage);
    if (saved) noSaves = line;
    return line;
  }

  /** The home page: the newest town of each civilization. */
  function latestSection(saved: SavedGame[] | null): HTMLElement {
    const section = el('section');
    section.append(el('h2', '', S.home.latest), saved?.length ? savedList(latestByCiv(saved), false) : nothingSaved(saved));
    return section;
  }

  /** Every saved town, civilization by civilization, newest first. */
  function savedPage(saved: SavedGame[] | null): { section: HTMLElement; heading: HTMLElement } {
    const section = el('section');
    const heading = el('h2', '', S.home.saved);
    heading.setAttribute('tabindex', '-1');
    section.append(button('go quiet back', S.home.back, () => go('play')), heading);
    if (!saved?.length) section.append(nothingSaved(saved));
    for (const c of playableCivs()) {
      const own = saved?.filter((g) => levelById(g.level).civ === c.id) ?? [];
      if (!own.length) continue;
      const group = el('div', 'by-civ');
      group.append(el('h3', '', S.civs[c.id].name), savedList(own, true));
      section.append(group);
    }
    return { section, heading };
  }

  /** Play and the saved games. */
  function menu(count: number): HTMLElement {
    const nav = el('nav');
    nav.setAttribute('aria-label', S.home.menu);
    for (const [to, words] of [['play', S.home.play], ['saves', S.home.savedCount(count)]] as const) {
      const b = button('', words, () => go(to));
      if (to === page) b.setAttribute('aria-current', 'page');
      nav.append(b);
    }
    return nav;
  }

  function render(): HTMLElement | null {
    disarm = null;
    noSaves = null;
    const { saved, won, savings } = shown;
    const main = el('main', 'home');
    const head = el('header');
    tagline = el('p', '', S.civs[civ].tagline);
    head.append(el('h1', '', S.title), tagline);
    main.append(head, menu(saved?.length ?? 0));
    let heading: HTMLElement | null = null;
    if (page === 'saves') {
      const saves = savedPage(saved);
      heading = saves.heading;
      main.append(saves.section);
    } else main.append(latestSection(saved), campaign(new Set(saved?.map((g) => g.level)), won, savings));
    root.textContent = '';
    root.append(main);
    root.scrollTop = 0;
    return heading;
  }

  /** Turn to a page, with the keyboard at the top of it. */
  function go(to: 'play' | 'saves'): void {
    page = to;
    const heading = render();
    if (heading) heading.focus();
    // back on Play, the menu button that leads to the other page is where the keyboard carries on
    else root.querySelector('nav')?.querySelector('button')?.focus();
  }

  /** Why a civilization's first level is shut: the level that must be won first, by name. */
  function lockReason(id: CivId): string {
    const after = civById(id).opensAfter;
    return after ? S.home.opensAfter(textOf(levelById(after).civ).levels[after].name) : '';
  }

  /** One banner card for each civilization that can be played: its emblem, years, a line and three tags. Pressing one picks it. */
  function civChoice(won: LevelId[], onPick: () => void): HTMLElement {
    const box = el('div', 'civ-cards');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', S.home.civ);
    const cards = playableCivs().map((c) => {
      const words = S.civs[c.id];
      const card = button('card', '', () => {
        civ = c.id;
        for (const [other, node] of cards) node.setAttribute('aria-pressed', String(other === c.id));
        onPick();
      });
      const emblem = el('span', 'emblem');
      emblem.setAttribute('role', 'img');
      emblem.setAttribute('aria-label', words.emblem);
      emblem.innerHTML = EMBLEMS[c.id] ?? '';
      const about = el('span', 'about');
      const tags = el('span', 'tags');
      for (const tag of words.tags) tags.append(el('span', 'tag', tag));
      about.append(el('span', 'name', words.name), el('span', 'years', S.civSpan(c.from, c.to)), el('span', 'line', words.line), tags);
      // a campaign that opens only once another is won shows shut, with the reason, but can still be looked at
      if (c.first && !unlocked(levelById(c.first), won)) {
        card.classList.add('locked');
        about.append(el('span', 'opens', lockReason(c.id)));
      }
      card.append(emblem, about);
      card.setAttribute('aria-pressed', String(c.id === civ));
      box.append(card);
      return [c.id, card] as const;
    });
    return box;
  }

  function difficultyChoice(): HTMLElement {
    const box = el('div', 'difficulty');
    const choice = el('div', 'choice');
    choice.setAttribute('role', 'group');
    choice.setAttribute('aria-label', S.home.difficulty);
    const note = el('p', 'empty', S.home.difficultyNote[difficulty]);
    const buttons = (['gentle', 'normal', 'hard'] as const).map((d) => {
      const b = button('', S.home.difficulties[d], () => {
        difficulty = d;
        for (const [other, node] of buttons) node.setAttribute('aria-pressed', String(other === d));
        note.textContent = S.home.difficultyNote[d];
      });
      b.setAttribute('aria-pressed', String(d === difficulty));
      choice.append(b);
      return [d, b] as const;
    });
    box.append(el('b', '', S.home.difficulty), choice, note);
    return box;
  }

  function campaign(taken: Set<LevelId>, won: LevelId[], savings: number): HTMLElement {
    const section = el('section');
    const standing = el('p', 'standing', standingLine(won, civ, savings));
    function levels(): HTMLElement {
      const list = el('ul', 'places');
      // the level to press next stands out from those already won
      const ahead = rankOf(won, civ) + 1;
      for (const level of LEVELS.filter((l) => l.civ === civ)) {
        const text = textOf(level.civ).levels[level.id];
        const title = S.levelTitle(level.step, text.name);
        const free = unlocked(level, won);
        const item = el('li', free ? 'place' : 'place locked');
        const about = el('div', 'about');
        const note = el('p', 'bad');
        note.setAttribute('role', 'status');
        about.append(el('h3', '', title), el('p', '', text.line), ...(text.history ? [el('p', 'history', text.history)] : []), el('p', 'aim', S.home.aim(level.goal, level.limit)), note);
        item.append(plan(text.name, createLevel(level.id)), about);
        if (!free) {
          item.append(el('p', 'lock', level.step === 1 ? lockReason(level.civ) : S.home.locked(level.step - 1)));
          list.append(item);
          continue;
        }
        const cls = level.step === ahead ? 'go' : 'go quiet';
        const go = button(cls, S.home.start, () => {
          if (!taken.has(level.id) || go.classList.contains('danger')) return h.onNew(level.id, difficulty);
          disarm?.();
          const label = (words: string): void => {
            go.textContent = words;
            go.setAttribute('aria-label', `${words}: ${title}`);
          };
          go.classList.add('danger');
          label(S.home.replace);
          note.textContent = S.home.replaceNote;
          disarm = () => {
            go.classList.remove('danger');
            label(S.home.start);
            note.textContent = '';
            disarm = null;
          };
        });
        go.setAttribute('aria-label', `${S.home.start}: ${title}`);
        item.append(go);
        list.append(item);
      }
      return list;
    }

    // the levels shown are those of the chosen civilization
    let list = levels();
    const choose = civChoice(won, () => {
      const next = levels();
      list.replaceWith(next);
      list = next;
      standing.textContent = standingLine(won, civ, savings);
      if (tagline) tagline.textContent = S.civs[civ].tagline;
      if (noSaves) noSaves.textContent = S.home.none(textOf(civ));
    });
    section.append(el('h2', '', S.home.campaign), standing, choose, difficultyChoice(), list);
    return section;
  }

  return {
    get open() {
      return open;
    },
    show(saved, won, chosen, savings) {
      open = true;
      page = 'play';
      difficulty = chosen;
      shown = { saved, won, savings };
      render();
      document.body.classList.add('at-home');
    },
    hide() {
      open = false;
      disarm = null;
      root.textContent = '';
      document.body.classList.remove('at-home');
    },
  };
}
