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
