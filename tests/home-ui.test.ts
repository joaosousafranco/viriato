import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { playableCivs } from '../src/sim/civs';
import { LEVELS } from '../src/sim/levels';
import { createHome } from '../src/ui/home';
import { standingLine } from '../src/ui/standing';
import { S, textOf } from '../src/ui/strings';
import { Fake, installDom } from './fakeDom';

describe('the front page rank line follows the civilization chosen', () => {
  let restore = (): void => {};
  beforeEach(() => {
    restore = installDom();
  });
  afterEach(() => restore());

  const standing = (root: Fake): Fake => root.all().find((e) => e.className === 'standing')!;
  const cardOf = (root: Fake, name: string): Fake => root.all().find((e) => e.className === 'card' && e.all().some((c) => c.className === 'name' && c.textContent === name))!;

  it('shows the first civilization’s rank, then the other’s rank after its card is pressed', () => {
    const [first, second] = playableCivs();
    expect(second, 'two playable civilizations').toBeTruthy();
    const won = [LEVELS.find((l) => l.civ === second.id && l.step === 1)!.id];
    const root = new Fake('div');
    const home = createHome(root as never, { onResume: () => {}, onNew: () => {} });
    home.show(null, won, 'normal', 0);

    expect(standing(root).textContent).toBe(standingLine(won, first.id, 0));
    expect(standing(root).textContent).toContain(textOf(first.id).ranks[0]);

    cardOf(root, S.civs[second.id].name).click();
    expect(standing(root).textContent).toBe(standingLine(won, second.id, 0));
    expect(standing(root).textContent).toContain(textOf(second.id).ranks[1]);
    expect(standing(root).textContent).not.toContain(textOf(first.id).ranks[0]);

    cardOf(root, S.civs[first.id].name).click();
    expect(standing(root).textContent).toBe(standingLine(won, first.id, 0));
  });
});

describe('the Italia card on the front page', () => {
  let restore = (): void => {};
  beforeEach(() => {
    restore = installDom();
  });
  afterEach(() => restore());
  const cardOf = (root: Fake, name: string): Fake => root.all().find((e) => e.className.startsWith('card') && e.all().some((c) => c.className === 'name' && c.textContent === name))!;
  const places = (root: Fake): Fake[] => root.all().filter((e) => e.className === 'place' || e.className === 'place locked');

  it('shows three cards, Italia locked with its reason until the Valley is won', () => {
    const root = new Fake('div');
    const home = createHome(root as never, { onResume: () => {}, onNew: () => {} });
    home.show(null, [], 'normal', 0);
    const names = root.all().filter((e) => e.className === 'name' && e.parent?.className === 'about').map((e) => e.textContent);
    expect(names).toEqual(['Lusitania', 'Italia', 'Vikings']);
    const italia = cardOf(root, 'Italia');
    expect(italia.classes.has('locked')).toBe(true);
    expect(italia.all().some((e) => e.className === 'opens' && e.textContent === S.home.opensAfter('The Valley'))).toBe(true);
    expect(cardOf(root, 'Lusitania').classes.has('locked')).toBe(false);
    expect(cardOf(root, 'Vikings').classes.has('locked')).toBe(false);

    italia.click();
    const locks = root.all().filter((e) => e.className === 'lock');
    expect(locks.length).toBe(10);
    expect(locks[0].textContent).toBe(S.home.opensAfter('The Valley'));
    expect(places(root).every((p) => p.className === 'place locked')).toBe(true);
  });

  it('opens the Palatine once the Valley is won, and the next rung only after it', () => {
    const root = new Fake('div');
    const home = createHome(root as never, { onResume: () => {}, onNew: () => {} });
    home.show(null, ['valley'], 'normal', 0);
    const italia = cardOf(root, 'Italia');
    expect(italia.classes.has('locked')).toBe(false);
    italia.click();
    expect(places(root).filter((p) => p.className === 'place').length).toBe(1);
    expect(root.all().some((e) => e.className === 'history' && e.textContent.includes('Tiber'))).toBe(true);
  });

  it('shows Lusitania’s history lines on its levels', () => {
    const root = new Fake('div');
    const home = createHome(root as never, { onResume: () => {}, onNew: () => {} });
    home.show(null, [], 'normal', 0);
    expect(root.all().filter((e) => e.className === 'history').length).toBe(10);
  });
});
