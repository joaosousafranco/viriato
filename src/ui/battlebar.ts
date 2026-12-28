// The bar shown while raiders are on the map: the cohorts and their men, to pick who is to be sent.

import { SOLDIER_HP } from '../sim/troops';
import { GameState, Soldier, Troop } from '../sim/types';
import { S, textOf } from './strings';

export interface BattleHandlers {
  onMan(m: Soldier): void;
  onAll(t: Troop): void;
  onClear(): void;
}

const make = (tag: string, cls: string, text = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const press = (cls: string, text: string, onClick: () => void): HTMLButtonElement => {
  const b = make('button', cls, text) as HTMLButtonElement;
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

/** Text is only written when it has changed: this runs every frame. */
const write = (e: HTMLElement, text: string): void => {
  if (e.textContent !== text) e.textContent = text;
};

/** Where in `was` to go now that it is `now`: the same one if still there, else the one who stood nearest, the next before the last. */
function nearest<T>(was: readonly T[], k: number, now: readonly T[]): number {
  for (let d = 0; d < was.length; d++)
    for (const j of [k + d, k - d]) {
      const at = j >= 0 && j < was.length ? now.indexOf(was[j]) : -1;
      if (at >= 0) return at;
    }
  // none of them is left (his whole cohort fell): the same place in the row that took its own
  return Math.min(k, now.length - 1);
}

export function createBattleBar(h: BattleHandlers): { el: HTMLElement; sync(s: GameState, picked: readonly Soldier[], hidden: boolean, keys?: boolean): void } {
  const el = make('div', 'battle');
  const head = make('div', 'head');
  const count = make('b', 'count');
  const tip = make('span', 'tip');
  const chips = make('div', 'cohorts');
  const row = make('div', 'men');
  let troops: Troop[] = [];
  let open = 0; // the fort whose men are in the row
  let chipsFor: number[] = []; // the forts that have a chip
  let rowFor = '';
  let rowMen: Soldier[] = []; // the men who have a button, in the row's order
  let men: { button: HTMLButtonElement; name: HTMLElement; where: HTMLElement; fill: HTMLElement }[] = [];
  const current = (): Troop | undefined => troops.find((t) => t.fort === open) ?? troops[0];
  const all = press('all', S.battle.all, () => {
    const t = current();
    if (t) h.onAll(t);
  });
  const clear = press('clear', S.battle.clear, () => h.onClear());
  const actions = make('div', 'actions');
  actions.append(all, clear);
  const said = make('div', 'said');
  said.append(count, tip);
  head.append(said, actions);
  el.append(head, chips, row);

  return {
    el,
    sync(s, picked, hidden, keys = false) {
      troops = s.troops.filter((t) => t.men.length);
      const show = !hidden && s.raiders.length > 0 && troops.length > 0;
      el.classList.toggle('open', show);
      if (!show) return;
      const t = current()!;
      open = t.fort;
      write(count, S.battle.raiders(s.raiders.length));
      write(tip, picked.length ? (keys ? S.battle.aimKeys : S.battle.aim)(picked.length) : keys ? S.battle.pickKeys : S.battle.pick);
      clear.disabled = !picked.length;

      // buttons are kept from frame to frame, so one under a finger is never swapped for another
      // A row drawn again takes the focused button with it, and the keyboard would be left on the page: note where it was.
      const focused = document.activeElement;
      const forts = troops.map((x) => x.fort);
      let chipLost = false; // a chip had the focus and there is now only the one cohort, whose chip is not shown
      if (forts.join() !== chipsFor.join()) {
        const had = Array.from(chips.children).indexOf(focused!);
        const was = chipsFor;
        chipsFor = forts;
        chips.textContent = '';
        troops.forEach((x, i) =>
          chips.append(press('cohort', `${textOf(s.civ).tools.fort} ${i + 1}`, () => (open = x.fort))),
        );
        chipLost = had >= 0 && forts.length === 1;
        if (had >= 0 && !chipLost) (chips.children[nearest(was, had, forts)] as HTMLElement).focus();
      }
      chips.classList.toggle('one', troops.length === 1);
      troops.forEach((x, i) => {
        const chip = chips.children[i] as HTMLElement;
        chip.classList.toggle('on', x.fort === open);
        chip.setAttribute('aria-pressed', String(x.fort === open));
      });

      const key = `${open}:${t.men.length}`;
      if (key !== rowFor) {
        const had = men.findIndex((x) => x.button === focused);
        const was = rowMen;
        rowFor = key;
        rowMen = [...t.men];
        row.textContent = '';
        men = t.men.map((_, k) => {
          const button = press('man', '', () => {
            const m = current()?.men[k];
            if (m) h.onMan(m);
          });
          const name = make('span', 'name', `${k + 1}`);
          const where = make('small', 'where');
          const bar = make('i', 'bar');
          const fill = make('i', 'fill');
          bar.append(fill);
          button.append(name, where, bar);
          row.append(button);
          return { button, name, where, fill };
        });
        if (had >= 0) men[nearest(was, had, rowMen)].button.focus();
      }
      if (chipLost) men[0].button.focus();
      t.men.forEach((m, k) => {
        const { button, where, fill } = men[k];
        const on = picked.includes(m);
        button.classList.toggle('on', on);
        button.classList.toggle('hurt', m.state === 'wounded');
        write(where, S.battle.where[m.state]);
        const part = Math.max(0, Math.min(1, m.hp / SOLDIER_HP));
        fill.style.width = `${Math.round(part * 100)}%`;
        fill.style.background = `hsl(${Math.round(part * 110)} 65% 40%)`;
        button.setAttribute('aria-pressed', String(on));
        button.setAttribute('aria-label', S.battle.man(k + 1, S.battle.where[m.state], Math.round(part * 100)));
      });
    },
  };
}
