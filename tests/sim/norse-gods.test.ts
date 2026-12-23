import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { stepStaffing } from '../../src/sim/economy';
import { stepGods, BLESS_AT, WARD_TICKS } from '../../src/sim/gods';
import { createLevel, offers } from '../../src/sim/levels';
import { openRoute } from '../../src/sim/trade';
import { GODS, GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { NJORD_WARD, RISK_MIN, canSail, sail, voyageRisk, wardCut } from '../../src/sim/voyages';
import { noticeText } from '../../src/ui/notice';
import { S, textOf } from '../../src/ui/strings';
import { harbour, stock } from './voyage-helpers';
import { town as romeTown } from './helpers';

/** Every string value in a table, at any depth: the slot ids that key it are save keys, not words. */
const words = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(words) : []);

const LUSITANIAN = /Ataegina|Nabia|Bandua|Endovelicus/i;

/** Every sentence a civilization's gods can say, for every god, as one string. */
function everyGodSentence(s: GameState): string {
  const t = textOf(s.civ);
  const out: string[] = words(t.gods);
  for (const g of GODS) for (const k of ['angry', 'smitten', 'blessed', 'festival'] as const) out.push(noticeText(s, `${k}:${g}`));
  return out.join('\n');
}

describe('the Norse gods are Freyja, Njord, Thor and Odin', () => {
  it('take the four slots, with their own domains, blessings and wrath', () => {
    const t = textOf('norse').gods;
    expect(t.names).toEqual({ ataegina: 'Freyja', nabia: 'Njord', bandua: 'Thor', endovelicus: 'Odin' });
    for (const g of GODS) for (const k of ['domains', 'blessing', 'wrath', 'taken'] as const) expect(t[k][g].length, `${k} ${g}`).toBeGreaterThan(10);
  });
  it("Rome's gods are exactly the game's own table", () => {
    const t = textOf('rome').gods;
    expect(t.names).toBe(S.gods.names);
    expect(t.blessing).toBe(S.gods.blessing);
    expect(t.wrath).toBe(S.gods.wrath);
    expect(noticeText(createLevel('valley'), 'festival:bandua')).toBe('A festival to Bandua fills the streets.');
    expect(noticeText(createLevel('valley'), 'angry:ataegina')).toBe('Ataegina is angry. Dedicate a shrine to Ataegina, or hold a festival.');
  });
  it('a festival to the slot Rome calls Bandua is announced as Thor’s', () => {
    const s = createLevel('fjord');
    expect(noticeText(s, 'festival:bandua')).toBe('A festival to Thor fills the streets.');
    expect(noticeText(s, 'smitten:nabia')).toContain('Njord');
  });
  it('no Lusitanian god name appears anywhere in a Norse town’s god text', () => {
    expect(everyGodSentence(createLevel('fjord'))).not.toMatch(LUSITANIAN);
  });
  it('the guard sees the names in Rome’s text, so it cannot pass by reading nothing', () => {
    expect(everyGodSentence(createLevel('valley'))).toMatch(LUSITANIAN);
  });
  it('no Lusitanian god name appears in any other Norse or Andalusian-facing text table', () => {
    const t = textOf('norse');
    const { gods: _g, ...rest } = t;
    expect(words(rest).join('\n')).not.toMatch(LUSITANIAN);
  });
});

describe('the wrath names its remedy, and the remedy is on offer first (principle 3)', () => {
  it('the Fjord offers the holy grove and the hof from the start', () => {
    expect(offers('fjord', 'shrine')).toBe(true);
    expect(offers('fjord', 'temple')).toBe(true);
  });
  it('the Norse warnings name the grove or hof and the festival, in Norse words', () => {
    const s = createLevel('fjord');
    const t = textOf('norse');
    for (const g of GODS) {
      const line = noticeText(s, `angry:${g}`);
      expect(line).toContain(t.tools.shrine.toLowerCase());
      expect(line).toContain('festival');
      expect(noticeText(s, `smitten:${g}`)).toContain('Hold a festival');
    }
    expect(t.gods.angry).toContain(t.tools.shrine.toLowerCase());
    // the remedy names the hof as well as the grove, in the card and in the news
    expect(t.gods.angry).toContain('hof');
    for (const g of GODS) expect(noticeText(s, `angry:${g}`)).toMatch(/holy grove or a hof/);
    expect(t.gods.angry).not.toMatch(/\bshrine\b/);
  });
});

describe('Njord’s blessing lowers the risk of the next voyage', () => {
  const bless = (s: GameState): void => {
    s.gods.nabia.mood = BLESS_AT + 10;
    s.gods.nabia.lastBlessing = 0;
    s.tick = TICKS_PER_MONTH * 14;
    stepGods(s);
  };
  const withShip = () => {
    const h = harbour(12);
    stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
    h.shed.fleet = { ships: 2, got: {}, worked: 0 };
    stepStaffing(h.s);
    openRoute(h.s, 'ribe_p');
    return h;
  };
  it('sets the ward in a Norse town, and the next voyage is 0.05 safer', () => {
    const { s } = withShip();
    s.gods.nabia.mood = 90;
    const before = voyageRisk(s, 'trade', 'ribe_p');
    s.gods.nabia.ward = true;
    s.gods.nabia.until = s.tick + WARD_TICKS;
    expect(voyageRisk(s, 'trade', 'ribe_p')).toBeCloseTo(Math.max(RISK_MIN, before - NJORD_WARD), 5);
    expect(NJORD_WARD).toBe(0.05);
  });
  it('the blessing in the monthly step sets it, in the Fjord only', () => {
    const norse = withShip().s;
    bless(norse);
    expect(norse.gods.nabia.ward).toBe(true);
    const rome = romeTown();
    bless(rome);
    expect(rome.gods.nabia.ward).toBe(false);
  });
  it('only that one voyage: sailing uses the ward up, and the next sails at the full risk', () => {
    const { s, shed } = withShip();
    s.tick = TICKS_PER_MONTH * 2;
    const full = voyageRisk(s, 'trade', 'ribe_p');
    s.gods.nabia.ward = true;
    s.gods.nabia.until = s.tick + WARD_TICKS;
    const warded = voyageRisk(s, 'trade', 'ribe_p');
    expect(warded).toBeLessThan(full);
    expect(canSail(s, shed, 'trade', 'ribe_p')).toBeNull();
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    expect(v.risk).toBe(warded);
    expect(s.gods.nabia.ward).toBe(false);
    expect(voyageRisk(s, 'trade', 'ribe_p')).toBe(full);
  });
  it('the same run twice is identical', () => {
    const a = withShip().s;
    const b = withShip().s;
    bless(a);
    bless(b);
    expect(JSON.stringify(a.gods)).toBe(JSON.stringify(b.gods));
  });
});

describe('Njord’s ward is spent only where it helps, and runs out after a year', () => {
  const ship = () => {
    const h = harbour(12);
    stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
    h.shed.fleet = { ships: 2, got: {}, worked: 0 };
    stepStaffing(h.s);
    openRoute(h.s, 'ribe_p');
    h.s.tick = TICKS_PER_MONTH * 2;
    return h;
  };
  const warded = (s: GameState): void => {
    s.gods.nabia.ward = true;
    s.gods.nabia.until = s.tick + WARD_TICKS;
  };
  it('the card’s cut is the real difference between the risk with the ward and without it', () => {
    const { s } = ship();
    const full = voyageRisk(s, 'trade', 'ribe_p');
    expect(wardCut(s, 'trade', 'ribe_p')).toBe(0);
    warded(s);
    expect(wardCut(s, 'trade', 'ribe_p')).toBeCloseTo(full - voyageRisk(s, 'trade', 'ribe_p'), 5);
    expect(wardCut(s, 'trade', 'ribe_p')).toBeGreaterThan(0);
    expect(wardCut(s, 'trade', 'ribe_p')).toBeLessThanOrEqual(NJORD_WARD);
  });
  it('when the voyage is already at the floor, the ward cuts nothing and sailing keeps it', () => {
    const h = ship();
    const { s, shed } = h;
    // arms bring the risk down: load enough to reach the floor
    stock(h.store, { arms: 400 });
    expect(voyageRisk(s, 'trade', 'ribe_p')).toBe(RISK_MIN);
    warded(s);
    expect(wardCut(s, 'trade', 'ribe_p')).toBe(0);
    expect(canSail(s, shed, 'trade', 'ribe_p')).toBeNull();
    sail(s, shed, 'trade', 'ribe_p');
    expect(s.gods.nabia.ward).toBe(true);
  });
  it('a ward that cuts something is used up by sailing', () => {
    const { s, shed } = ship();
    warded(s);
    sail(s, shed, 'trade', 'ribe_p');
    expect(s.gods.nabia.ward).toBe(false);
  });
  it('the blessing sets the ward for a year, and no more', () => {
    const { s } = ship();
    s.gods.nabia.mood = BLESS_AT + 10;
    s.gods.nabia.lastBlessing = 0;
    s.tick = TICKS_PER_MONTH * 14;
    stepGods(s);
    expect(s.gods.nabia.ward).toBe(true);
    expect(s.gods.nabia.until).toBe(s.tick + WARD_TICKS);
    expect(WARD_TICKS).toBe(TICKS_PER_MONTH * 12);
    const full = voyageRisk({ ...s, gods: { ...s.gods, nabia: { ...s.gods.nabia, ward: false } } }, 'trade', 'ribe_p');
    expect(voyageRisk(s, 'trade', 'ribe_p')).toBeLessThan(full);
    s.tick = s.gods.nabia.until;
    expect(voyageRisk(s, 'trade', 'ribe_p')).toBe(full);
    expect(wardCut(s, 'trade', 'ribe_p')).toBe(0);
  });
  it('the monthly step clears an expired ward', () => {
    const { s } = ship();
    warded(s);
    s.tick = Math.ceil((s.gods.nabia.until + 1) / TICKS_PER_MONTH) * TICKS_PER_MONTH;
    stepGods(s);
    expect(s.gods.nabia.ward).toBe(false);
  });
});

describe('a saved town with a ward from before wards ran out', () => {
  const memory = (): Store => {
    const data: Record<string, string> = {};
    return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
  };
  const reload = (s: GameState): GameState => {
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame(s.level, store);
    if (!r.ok) throw new Error('did not load');
    return r.state;
  };
  it('is given a year from the day it is loaded', () => {
    const s = createLevel('fjord');
    s.tick = TICKS_PER_MONTH * 30;
    s.gods.nabia.ward = true;
    s.gods.nabia.until = 0;
    const back = reload(s);
    expect(back.gods.nabia.ward).toBe(true);
    expect(back.gods.nabia.until).toBe(s.tick + WARD_TICKS);
  });
  it('keeps the end it already has, and an unwarded town gets none', () => {
    const s = createLevel('fjord');
    s.tick = TICKS_PER_MONTH * 30;
    s.gods.nabia.ward = true;
    s.gods.nabia.until = s.tick + 123;
    expect(reload(s).gods.nabia.until).toBe(s.tick + 123);
    s.gods.nabia.ward = false;
    s.gods.nabia.until = 0;
    expect(reload(s).gods.nabia.until).toBe(0);
  });
});
