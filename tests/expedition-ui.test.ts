import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stepStaffing } from '../src/sim/economy';
import { HILLFORTS } from '../src/sim/hillforts';
import { createLevel, levelById } from '../src/sim/levels';
import { RACE_COST, stepRaces } from '../src/sim/races';
import { muster } from '../src/sim/troops';
import { GameState, LevelId } from '../src/sim/types';
import { noticeText } from '../src/ui/notice';
import { raceCard } from '../src/ui/races';
import { S, placeText } from '../src/ui/strings';
import { voyageCard } from '../src/ui/voyage';
import { worldMap } from '../src/ui/worldmap';
import { Fake, installDom } from './fakeDom';
import { beside, settled, town } from './sim/helpers';
import { harbour } from './sim/voyage-helpers';

/** What the player reads and presses on the new cards: the boat shed, the circus, the world map and the toasts. */
let restore: () => void;
const g = globalThis as { requestAnimationFrame?: (f: () => void) => number };
const frame = g.requestAnimationFrame;
beforeEach(() => {
  restore = installDom();
  g.requestAnimationFrame = () => 0;
});
afterEach(() => {
  restore();
  g.requestAnimationFrame = frame;
});

const nodes = (root: Fake | Fake[]): Fake[] => (Array.isArray(root) ? root : [root]).flatMap((n) => n.all());
const text = (root: Fake | Fake[]): string => nodes(root).map((n) => n.textContent).filter(Boolean).join('\n');
const buttons = (root: Fake | Fake[], label: string | RegExp): Fake[] =>
  nodes(root).filter((n) => n.tag === 'button' && [n.textContent, n.attrs['aria-label'] ?? '', ...n.children.map((c) => c.textContent)].some((t) => (typeof label === 'string' ? t === label : label.test(t))));
function press(root: Fake | Fake[], label: string | RegExp): Fake {
  const b = buttons(root, label)[0];
  expect(b, `a button ${label} among:\n${text(root)}`).toBeDefined();
  b.click();
  return b;
}

// ---- the boat shed

/** A boat shed's card as the game redraws it: `card()` is what is on screen now. */
function shedCard(level: LevelId) {
  const h = harbour();
  h.s.level = level;
  h.s.civ = 'norse';
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  // the choice on a card is remembered by the shed's id, so each test has its own
  h.shed.id = h.s.nextId++ + 1000 * ++sheds;
  for (let i = 0; i < h.s.occ.length; i++) if (h.s.occ[i] === h.shed.id) h.s.occ[i] = 0;
  stepStaffing(h.s);
  let drawn: Fake[] = [];
  const draw = (): void => {
    drawn = voyageCard(h.s, h.shed, draw) as unknown as Fake[];
  };
  draw();
  return { ...h, card: () => drawn, draw };
}
let sheds = 0;

describe('the boat shed offers a voyage of discovery', () => {
  it('only on a level with land to the west', () => {
    expect(buttons(shedCard('brattahlid').card(), S.voyage.explore)).toHaveLength(1);
    expect(buttons(shedCard('birka').card(), S.voyage.explore)).toHaveLength(0);
  });

  it('does not carry the choice to explore over to a town with no lands to seek', () => {
    const h = shedCard('brattahlid');
    press(h.card(), S.voyage.explore);
    h.s.level = 'birka';
    h.draw();
    expect(buttons(h.card(), S.voyage.trade)[0].attrs['aria-pressed']).toBe('true');
    expect(buttons(h.card(), S.voyage.sail('explore'))).toHaveLength(0);
  });

  it('sends a ship into uncharted waters without naming the land, then refuses a second after it', () => {
    const h = shedCard('brattahlid');
    h.shed.fleet!.ships = 2;
    press(h.card(), S.voyage.explore);
    expect(text(h.card())).toContain('Uncharted waters');
    for (const id of ['helluland', 'markland', 'vinland'] as const) expect(text(h.card())).not.toContain(placeText(id).name);
    press(h.card(), S.voyage.sail('explore'));
    expect(h.s.voyages).toHaveLength(1);
    expect(h.s.voyages[0]).toMatchObject({ aim: 'explore', partner: 'helluland' });
    expect(text(h.card())).toMatch(/Exploring/);
    expect(text(h.card())).not.toContain(placeText('helluland').name);
    const again = buttons(h.card(), S.voyage.sail('explore'))[0];
    expect(again.disabled).toBe(true);
    expect(text(h.card())).toContain(S.voyage.wontSail.sought);
    again.click();
    expect(h.s.voyages).toHaveLength(1);
  });

  it('says so when every land is found, and offers no raid on one of them', () => {
    const h = shedCard('brattahlid');
    h.s.found = ['helluland', 'markland', 'vinland'];
    press(h.card(), S.voyage.explore);
    expect(text(h.card())).toContain(S.voyage.nothingLeft);
    expect(buttons(h.card(), S.voyage.sail('explore'))).toHaveLength(0);
    press(h.card(), S.voyage.raid);
    for (const id of h.s.found) expect(text(h.card())).not.toContain(placeText(id).name);
  });
});

// ---- the circus

function circusCard() {
  const s = town();
  const circus = beside(s, 'circus', 20);
  circus.staffed = true;
  s.funds = 1000;
  let drawn: Fake[] = [];
  const draw = (): void => {
    drawn = raceCard(s, draw) as unknown as Fake[];
  };
  draw();
  return { s, circus, card: () => drawn, draw };
}

describe('the circus card', () => {
  const hold = S.races.hold(RACE_COST);

  it('takes the colour the town cheers, and marks only that one', () => {
    const c = circusCard();
    press(c.card(), S.races.colours.blue);
    expect(c.s.raceDays.favourite).toBe('blue');
    const pressed = Object.values(S.races.colours).filter((n) => buttons(c.card(), n)[0].attrs['aria-pressed'] === 'true');
    expect(pressed).toEqual([S.races.colours.blue]);
  });

  it('holds a race day once: paid once, said to be running, then the winner and his record', () => {
    const c = circusCard();
    const b = press(c.card(), hold);
    expect(c.s.funds).toBe(1000 - RACE_COST);
    expect(text(c.card())).toContain(S.races.running);
    expect(buttons(c.card(), hold)).toHaveLength(0);
    b.click(); // the old button, pressed again before it is gone from the screen
    expect(c.s.funds).toBe(1000 - RACE_COST);
    c.s.tick = c.s.raceDays.until;
    stepRaces(c.s);
    c.draw();
    const won = c.s.raceDays.won!;
    expect(text(c.card())).toContain(S.races.last(S.races.drivers[won.name], S.races.colours[won.colour].toLowerCase()));
    expect(noticeText(c.s, 'raceWon')).toContain(S.races.drivers[won.name]);
    expect(buttons(c.card(), hold)[0].disabled).toBe(true);
    expect(text(c.card())).toContain(S.races.why.year);
  });

  it.each([
    ['money', (c: ReturnType<typeof circusCard>) => (c.s.funds = RACE_COST - 1), S.races.why.money],
    ['crew', (c: ReturnType<typeof circusCard>) => (c.circus.staffed = false), S.races.why.circus],
  ])('cannot be pressed without %s, and says why', (_, lack, why) => {
    const c = circusCard();
    lack(c);
    c.draw();
    const before = c.s.funds;
    const b = press(c.card(), hold);
    expect(b.disabled).toBe(true);
    expect(c.s.funds).toBe(before);
    expect(c.s.raceDays.until).toBe(0);
    expect(text(c.card())).toContain(why);
  });
});

// ---- the hill towns on the world map

function bracara(men = 10) {
  const s = town();
  s.level = 'bracara';
  settled(s, 8, 14);
  const store = beside(s, 'warehouse', 20);
  if (men) {
    const fort = beside(s, 'fort', 8);
    fort.staffed = true;
    fort.workers = men;
    muster(s);
  }
  const ids = levelById('bracara').hillforts!;
  const view = worldMap({ state: s, hillforts: true }) as unknown as Fake;
  return { s, store, ids, view };
}
const pins = (view: Fake): Fake[] => nodes(view).filter((n) => n.attrs.class?.startsWith('pin '));
const pinNamed = (view: Fake, name: string): Fake => pins(view).find((p) => p.attrs['aria-label'] === name)!;
const panel = (view: Fake): Fake => nodes(view).find((n) => n.className === 'panel')!;
const flags = (view: Fake): number => nodes(view).filter((n) => n.attrs.class === 'flag').length;

describe('the hill towns on the world map', () => {
  it('have a pin each, chosen from the keyboard as well', () => {
    const { ids, view } = bracara();
    const [first, second] = ids.map((id) => S.hillforts.names[id]);
    expect(text(panel(view))).toContain(first.line);
    pinNamed(view, second.name).fire('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {} });
    expect(text(panel(view))).toContain(second.line);
    expect(text(view)).toContain(S.hillforts.hint);
  });

  it('will not send goods the warehouses do not hold, and allies the town once they do', () => {
    const lacking = bracara();
    const id = lacking.ids[0];
    const off = press(panel(lacking.view), S.hillforts.pact);
    expect(off.disabled).toBe(true);
    expect(lacking.s.hillforts).toEqual({});
    expect(text(panel(lacking.view))).toContain(S.hillforts.why.goods);

    const { s, store, view } = bracara();
    store.goods[HILLFORTS[id].wants] = HILLFORTS[id].amount;
    pinNamed(view, S.hillforts.names[id].name).fire('keydown', { key: ' ', preventDefault() {}, stopPropagation() {} });
    expect(flags(view)).toBe(0);
    press(panel(view), S.hillforts.pact);
    expect(s.hillforts[id]?.stance).toBe('ally');
    expect(store.goods[HILLFORTS[id].wants]).toBe(0);
    expect(flags(view)).toBe(1);
    expect(text(panel(view))).toContain(S.hillforts.ally);
    expect(buttons(panel(view), S.hillforts.march)).toHaveLength(0);
  });

  it('shows the chance before the men march, and says where they are after', () => {
    const { s, ids, view } = bracara(10);
    expect(text(panel(view))).toMatch(/10 soldiers would march: \d+ chances in 100/);
    press(panel(view), S.hillforts.march);
    expect(s.campaigns).toHaveLength(1);
    expect(s.campaigns[0].to).toBe(ids[0]);
    expect(text(panel(view))).toContain('Your cohort is marching on');
    expect(buttons(panel(view), S.hillforts.march)).toHaveLength(0);
  });

  it.each([
    ['there is no fort', 0, S.hillforts.why.nofort],
    ['too few soldiers are at home', 5, S.hillforts.why.men],
  ])('will not march when %s, and says why', (_, men, why) => {
    const { s, view } = bracara(men);
    const b = press(panel(view), S.hillforts.march);
    expect(b.disabled).toBe(true);
    expect(s.campaigns).toEqual([]);
    expect(text(panel(view))).toContain(why);
    expect(text(panel(view))).not.toContain('chances in 100');
  });

  it('are not on a Norse town’s map', () => {
    const view = worldMap({ state: createLevel('brattahlid') }) as unknown as Fake;
    expect(pins(view).filter((p) => p.attrs.class.includes('fort'))).toEqual([]);
    expect(text(view)).not.toContain(S.hillforts.hint);
  });
});

describe('the land not yet found', () => {
  const view = (found: GameState['found']): Fake => {
    const s = createLevel('brattahlid');
    s.found = found;
    return worldMap({ state: s }) as unknown as Fake;
  };
  const mist = (v: Fake): number => nodes(v).filter((n) => n.attrs.class === 'mist').length;

  it('is mist with no name, until a ship has been there', () => {
    const before = view([]);
    expect(mist(before)).toBeGreaterThan(0);
    for (const id of ['helluland', 'markland', 'vinland'] as const) expect(text(before)).not.toContain(placeText(id).name);
    const after = view(['helluland']);
    expect(pinNamed(after, placeText('helluland').name)).toBeDefined();
    expect(text(after)).not.toContain(placeText('markland').name);
    expect(mist(view(['helluland', 'markland', 'vinland']))).toBe(0);
  });
});

describe('the toasts of the new things', () => {
  it('name the land found and how a march on a hill town ended', () => {
    const s = createLevel('brattahlid');
    expect(noticeText(s, 'found:helluland')).toContain(placeText('helluland').name);
    for (const how of ['won', 'lost'] as const) expect(noticeText(s, `hillfort:${how}:cola`)).toContain(S.hillforts.names.cola.name);
    expect(noticeText(s, 'giftLost:cola')).toContain(S.hillforts.names.cola.name);
    expect(noticeText(s, 'giftLost:cola')).toContain('store barn');
    for (const n of ['hillfortMarch', 'raceDay'] as const) expect(noticeText(s, n), n).toBeTruthy();
  });
});
