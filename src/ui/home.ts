import './home.css';
import type { SavedGame } from '../save/save';
import { LEVELS, createLevel } from '../sim/levels';
import { GameState, LevelId } from '../sim/types';
import { drawPlan, townLine } from './plan';
import { S } from './strings';

export interface HomeHandlers {
  /** Carry on the saved town of a level. */
  onResume(level: LevelId): void;
  /** Found a new town on a level, replacing any saved one. */
  onNew(level: LevelId): void;
}

export interface Home {
  readonly open: boolean;
  /** Show the front page with these saved games; null when storage cannot be read. */
  show(saved: SavedGame[] | null): void;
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

function plan(name: string, s: GameState): HTMLCanvasElement {
  const c = el('canvas', 'plan');
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', S.home.plan(name));
  drawPlan(c, s);
  return c;
}

/** The front page: carry on a saved town, or choose a place to found a new one. */
export function createHome(root: HTMLElement, h: HomeHandlers): Home {
  let open = false;
  /** Takes back a "replace saved town" that was asked for but not pressed again. */
  let disarm: (() => void) | null = null;
  window.addEventListener('keydown', (e) => e.key === 'Escape' && disarm?.());

  function savedSection(saved: SavedGame[] | null): HTMLElement {
    const section = el('section');
    section.append(el('h2', '', S.home.saved));
    if (!saved?.length) {
      section.append(el('p', 'empty', saved ? S.home.none : S.home.noStorage));
      return section;
    }
    const list = el('ul', 'saves');
    saved.forEach(({ level, result }, i) => {
      const name = S.levels[level].name;
      const item = el('li', 'save');
      const about = el('div', 'about');
      about.append(el('h3', '', name));
      if (result.ok) {
        about.append(el('p', '', townLine(result.state)));
        const go = button(i === 0 ? 'go' : 'go quiet', S.home.resume, () => h.onResume(level));
        go.setAttribute('aria-label', `${S.home.resume}: ${name}`);
        item.append(plan(name, result.state), about, go);
      } else {
        about.append(el('p', 'bad', S.home.unreadable));
        item.append(plan(name, createLevel(level)), about);
      }
      list.append(item);
    });
    section.append(list);
    return section;
  }

  function newSection(taken: Set<LevelId>): HTMLElement {
    const section = el('section');
    section.append(el('h2', '', S.home.fresh));
    const list = el('ul', 'places');
    for (const level of LEVELS) {
      const text = S.levels[level.id];
      const item = el('li', 'place');
      const about = el('div', 'about');
      const note = el('p', 'bad');
      note.setAttribute('role', 'status');
      about.append(el('h3', '', text.name), el('p', '', text.line), el('p', 'aim', S.home.aim(level.goal)), note);
      const go = button('go quiet', S.home.start, () => {
        if (!taken.has(level.id) || go.classList.contains('danger')) return h.onNew(level.id);
        disarm?.();
        const label = (words: string): void => {
          go.textContent = words;
          go.setAttribute('aria-label', `${words}: ${text.name}`);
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
      go.setAttribute('aria-label', `${S.home.start}: ${text.name}`);
      item.append(plan(text.name, createLevel(level.id)), about, go);
      list.append(item);
    }
    section.append(list);
    return section;
  }

  return {
    get open() {
      return open;
    },
    show(saved) {
      open = true;
      disarm = null;
      const page = el('main', 'home');
      const head = el('header');
      head.append(el('h1', '', S.title), el('p', '', S.home.tagline));
      page.append(head, savedSection(saved), newSection(new Set(saved?.map((g) => g.level))));
      root.textContent = '';
      root.append(page);
      root.scrollTop = 0;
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
