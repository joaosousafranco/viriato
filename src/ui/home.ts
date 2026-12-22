import './home.css';
import type { SavedGame } from '../save/save';
import { CIVS, CivId, civById } from '../sim/civs';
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
  /** The civilization to start a new town in. Rome is the only choice so far. */
  let civ: CivId = CIVS[0].id;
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
      const name = textOf(levelById(level).civ).levels[level].name;
      const title = S.levelTitle(levelById(level).step, name);
      const item = el('li', 'save');
      const about = el('div', 'about');
      about.append(el('h3', '', title));
      if (result.ok) {
        about.append(el('p', '', townLine(result.state)));
        const go = button(i === 0 ? 'go' : 'go quiet', S.home.resume, () => h.onResume(level));
        go.setAttribute('aria-label', `${S.home.resume}: ${title}`);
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

  function civChoice(onPick: () => void): HTMLElement {
    const box = el('div', 'difficulty civs');
    const choice = el('div', 'choice');
    choice.setAttribute('role', 'group');
    choice.setAttribute('aria-label', S.home.civ);
    const noteOf = (id: CivId): string => S.home.civNote(S.civs[id].line, S.civSpan(civById(id).from, civById(id).to));
    const note = el('p', 'empty', noteOf(civ));
    const buttons = CIVS.map((c) => {
      const b = button('', S.civs[c.id].name, () => {
        civ = c.id;
        for (const [other, node] of buttons) node.setAttribute('aria-pressed', String(other === c.id));
        note.textContent = noteOf(c.id);
        onPick();
      });
      b.setAttribute('aria-pressed', String(c.id === civ));
      choice.append(b);
      return [c.id, b] as const;
    });
    box.append(el('b', '', S.home.civ), choice, note);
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
        about.append(el('h3', '', title), el('p', '', text.line), el('p', 'aim', S.home.aim(level.goal, level.limit)), note);
        item.append(plan(text.name, createLevel(level.id)), about);
        if (!free) {
          item.append(el('p', 'lock', S.home.locked(level.step - 1)));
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
    const choose = civChoice(() => {
      const next = levels();
      list.replaceWith(next);
      list = next;
      standing.textContent = standingLine(won, civ, savings);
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
      disarm = null;
      difficulty = chosen;
      const page = el('main', 'home');
      const head = el('header');
      head.append(el('h1', '', S.title), el('p', '', S.home.tagline));
      page.append(head, savedSection(saved), campaign(new Set(saved?.map((g) => g.level)), won, savings));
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
