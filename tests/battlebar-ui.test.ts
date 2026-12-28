import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnRaid } from '../src/sim/defence';
import { muster } from '../src/sim/troops';
import { Soldier, Troop } from '../src/sim/types';
import { createBattleBar } from '../src/ui/battlebar';
import { S } from '../src/ui/strings';
import { Fake, installDom } from './fakeDom';
import { beside, settled, town } from './sim/helpers';

function war(forts = 1) {
  const s = town();
  settled(s, 8, 14);
  for (let i = 0; i < forts; i++) {
    const fort = beside(s, 'fort', 8 + i * 6);
    fort.staffed = true;
    fort.workers = 10;
  }
  muster(s);
  spawnRaid(s, 3);
  return s;
}

describe('the battle bar', () => {
  let restore = (): void => {};
  let men: Soldier[] = [];
  let all: Troop[] = [];
  let cleared = 0;
  beforeEach(() => {
    restore = installDom();
    men = [];
    all = [];
    cleared = 0;
  });
  afterEach(() => restore());

  const bar = () => createBattleBar({ onMan: (m) => void men.push(m), onAll: (t) => void all.push(t), onClear: () => void cleared++ });
  const el = (b: ReturnType<typeof bar>) => b.el as unknown as Fake;
  const shown = (b: ReturnType<typeof bar>) => el(b).classes.has('open');
  const buttons = (b: ReturnType<typeof bar>, cls: string) => el(b).all().filter((e) => e.tag === 'button' && e.className.split(' ')[0] === cls);
  const texts = (e: Fake) => e.all().map((n) => n.textContent).join(' ');

  it('shows only while there are raiders and soldiers, and can be kept out of the way', () => {
    const b = bar();
    const s = war();
    b.sync(s, [], false);
    expect(shown(b)).toBe(true);
    b.sync(s, [], true);
    expect(shown(b)).toBe(false);
    s.raiders = [];
    b.sync(s, [], false);
    expect(shown(b)).toBe(false);
    const bare = war(0);
    b.sync(bare, [], false);
    expect(shown(b)).toBe(false);
  });

  it('counts the raiders and has a button for each man of the open cohort', () => {
    const b = bar();
    const s = war(2);
    b.sync(s, [], false);
    expect(texts(el(b))).toContain(S.battle.raiders(3));
    expect(buttons(b, 'cohort')).toHaveLength(2);
    expect(buttons(b, 'man')).toHaveLength(s.troops[0].men.length);
    buttons(b, 'man')[0].click();
    expect(men).toEqual([s.troops[0].men[0]]);
    buttons(b, 'cohort')[1].click();
    buttons(b, 'man')[1].click();
    expect(men[1]).toBe(s.troops[1].men[1]);
    buttons(b, 'all')[0].click();
    expect(all).toEqual([s.troops[1]]);
    b.sync(s, [s.troops[1].men[1]], false);
    buttons(b, 'clear')[0].click();
    expect(cleared).toBe(1);
  });

  it('marks who is picked and hurt, keeping the same buttons under the finger as health changes', () => {
    const b = bar();
    const s = war();
    const list = s.troops[0].men;
    b.sync(s, [list[1]], false);
    const before = buttons(b, 'man');
    expect(before[1].classes.has('on')).toBe(true);
    expect(before[0].classes.has('on')).toBe(false);
    expect(texts(before[0])).toContain(S.battle.where.home);
    list[0].state = 'wounded';
    list[0].hp = 3;
    b.sync(s, [], false);
    const after = buttons(b, 'man');
    expect(after[0]).toBe(before[0]);
    expect(texts(after[0])).toContain(S.battle.where.wounded);
    expect(after[1].classes.has('on')).toBe(false);
  });

  it('puts the keyboard back on a man when the row is drawn again after one falls', () => {
    const b = bar();
    const s = war();
    const troop = s.troops[0];
    troop.men = [0, 1, 2, 3, 4].map(() => ({ ...troop.men[0] }));
    b.sync(s, [], false, true);
    const fall = (k: number) => {
      troop.men = troop.men.filter((_, i) => i !== k);
      b.sync(s, [], false, true);
    };
    const onMan = () => buttons(b, 'man').indexOf(Fake.focused!);

    // another man falls: the same man keeps the focus, on his new button
    buttons(b, 'man')[3].focus();
    const held = troop.men[3];
    fall(1);
    expect(troop.men[onMan()]).toBe(held);

    // he falls himself: the man who stood next to him
    const next = troop.men[onMan() + 1];
    fall(onMan());
    expect(troop.men[onMan()]).toBe(next);

    // the last in the row falls: the one before
    buttons(b, 'man')[troop.men.length - 1].focus();
    const before = troop.men[troop.men.length - 2];
    fall(troop.men.length - 1);
    expect(troop.men[onMan()]).toBe(before);
  });

  it('puts the keyboard back when the whole cohort that had it falls', () => {
    const b = bar();
    const s = war(2);
    b.sync(s, [], false, true);
    buttons(b, 'man')[2].focus();
    s.troops[0].men = [];
    b.sync(s, [], false, true);
    expect(buttons(b, 'man').indexOf(Fake.focused!)).toBe(2);

    const c = war(3);
    b.sync(c, [], false, true);
    buttons(b, 'cohort')[1].focus();
    c.troops[1].men = [];
    b.sync(c, [], false, true);
    expect(buttons(b, 'cohort').indexOf(Fake.focused!)).toBe(1);
  });

  it('goes to a man when the last two cohorts become one, whose own button is not shown', () => {
    const b = bar();
    const s = war(2);
    b.sync(s, [], false, true);
    buttons(b, 'cohort')[1].focus();
    s.troops[1].men = [];
    b.sync(s, [], false, true);
    expect(Fake.focused).toBe(buttons(b, 'man')[0]);
  });

  it('leaves the focus alone when it was not in the bar', () => {
    const b = bar();
    const s = war();
    b.sync(s, [], false);
    const elsewhere = new Fake('button');
    elsewhere.focus();
    s.troops[0].men.pop();
    b.sync(s, [], false);
    expect(Fake.focused).toBe(elsewhere);
  });

  it('says which cohort is open to a screen reader too', () => {
    const b = bar();
    const s = war(2);
    b.sync(s, [], false);
    const chips = buttons(b, 'cohort');
    expect(chips.map((c) => c.attrs['aria-pressed'])).toEqual(['true', 'false']);
    chips[1].click();
    b.sync(s, [], false);
    expect(chips.map((c) => c.attrs['aria-pressed'])).toEqual(['false', 'true']);
  });

  it('names the keys once the keyboard is in use', () => {
    const b = bar();
    const s = war();
    b.sync(s, [], false, true);
    expect(texts(el(b))).toContain(S.battle.pickKeys);
    b.sync(s, [s.troops[0].men[0]], false, true);
    expect(texts(el(b))).toContain(S.battle.aimKeys(1));
  });

  it('says what to do next', () => {
    const b = bar();
    const s = war();
    b.sync(s, [], false);
    expect(texts(el(b))).toContain(S.battle.pick);
    b.sync(s, [s.troops[0].men[0]], false);
    expect(texts(el(b))).toContain(S.battle.aim(1));
  });
});
