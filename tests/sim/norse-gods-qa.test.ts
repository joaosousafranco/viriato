import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, slotKey, Store } from '../../src/save/save';
import { stepStaffing } from '../../src/sim/economy';
import { ANGRY_AT, BLESS_AT, WARD_TICKS, WRATH_AT, canHoldFestival, holdFestival, stepGods, wardActive } from '../../src/sim/gods';
import { createLevel, offers } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { openRoute } from '../../src/sim/trade';
import { GODS, God, GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { NJORD_WARD, RISK_MIN, canSail, sail, voyageRisk, wardCut } from '../../src/sim/voyages';
import { noticeText } from '../../src/ui/notice';
import { textOf } from '../../src/ui/strings';
import { beside, settled, town as romeTown } from './helpers';
import { fnv, godWords, romeGodRun, romeGodText } from './gods-golden';
import { harbour, stock } from './voyage-helpers';

const MONTH = TICKS_PER_MONTH;
const YEAR = MONTH * 12;
const LUSITANIAN = /Ataegina|Nabia|Bandua|Endovelicus/i;
const norse = textOf('norse').gods;

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const roundTrip = (s: GameState): GameState => {
  const store = memory();
  expect(saveGame(s, store)).toBe(true);
  const r = loadGame(s.level, store);
  if (!r.ok) throw new Error('did not load');
  return r.state;
};

/** A Fjord harbour with a ship, a warehouse of goods and an open route to Ribe. */
const withShip = () => {
  const h = harbour(12);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 3, got: {}, worked: 0 };
  stepStaffing(h.s);
  openRoute(h.s, 'ribe_p');
  return h;
};
/** Njord's ward as a blessing leaves it: set, and good for a year from now. */
const ward = (s: GameState): void => {
  s.gods.nabia.ward = true;
  s.gods.nabia.until = s.tick + WARD_TICKS;
};
/** Njord's blessing, given by the monthly step. */
const bless = (s: GameState): void => {
  s.gods.nabia.mood = BLESS_AT + 10;
  s.gods.nabia.lastBlessing = 0;
  s.tick = MONTH * 14;
  stepGods(s);
};

describe('(a) every god-facing string of a Norse town is Norse, in every god state', () => {
  const states: Record<string, (s: GameState) => void> = {
    pleased: (s) => GODS.forEach((g) => (s.gods[g].mood = 85)),
    calm: (s) => GODS.forEach((g) => (s.gods[g].mood = 50)),
    angry: (s) => GODS.forEach((g) => (s.gods[g].mood = ANGRY_AT - 5)),
    wrathful: (s) => GODS.forEach((g) => ((s.gods[g].mood = 0), (s.gods[g].low = 3), (s.gods[g].warned = true))),
    'blessing given': (s) => {
      GODS.forEach((g) => ((s.gods[g].mood = 95), (s.gods[g].lastBlessing = 1)));
      s.gods.nabia.ward = true;
      s.gods.bandua.ward = true;
      s.gods.bandua.until = s.tick + YEAR;
    },
    'festival held': (s) => {
      GODS.forEach((g) => (s.gods[g].lastFestival = s.tick + 1));
    },
  };
  for (const [name, set] of Object.entries(states))
    it(`${name}: the tab, the cards, the dedication and the news name only Norse gods, in Norse words`, () => {
      const s = createLevel('fjord');
      set(s);
      const text = godWords(s);
      expect(text).not.toMatch(LUSITANIAN);
      for (const n of Object.values(norse.names)) expect(text, n).toContain(n);
      // the Roman places of worship are a grove and a hof here
      expect(text).not.toMatch(/\bshrines?\b|\btemples?\b/i);
    });
  it('the guard sees the Lusitanian names in a Roman town in every state, so it cannot pass by reading nothing', () => {
    for (const set of Object.values(states)) {
      const s = romeTown();
      set(s);
      expect(godWords(s)).toMatch(LUSITANIAN);
    }
  });
  it('every Norse sentence table has its text for every god and the news names the Norse god of the slot', () => {
    const s = createLevel('fjord');
    for (const g of GODS) for (const k of ['angry', 'smitten', 'blessed', 'festival']) expect(noticeText(s, `${k}:${g}` as never), `${k}:${g}`).toContain(norse.names[g]);
    for (const t of [norse.taken, norse.wrath, norse.blessing, norse.domains]) for (const g of GODS) expect(t[g]).not.toMatch(LUSITANIAN);
    expect(norse.intro + norse.angry).not.toMatch(LUSITANIAN);
  });
  it('the news a real run tells (angry, wrath, blessing) is Norse', () => {
    const { s } = withShip();
    for (const g of GODS) s.gods[g].mood = 0;
    s.grace = 0;
    for (let m = 1; m <= 8; m++) {
      s.tick = MONTH * m;
      for (const g of GODS) s.gods[g].mood = 0;
      stepGods(s);
    }
    bless(s);
    const heard = s.news.filter((n) => /^(angry|smitten|blessed|festival):/.test(n));
    expect(heard.length).toBeGreaterThan(0);
    for (const n of heard) expect(noticeText(s, n)).not.toMatch(LUSITANIAN);
  });
});

describe('(b) Njord’s ward', () => {
  it('lowers the next voyage by exactly 0.05, for trade and for a raid', () => {
    const { s } = withShip();
    for (const aim of ['trade', 'raid'] as const) {
      s.gods.nabia.ward = false;
      const before = voyageRisk(s, aim, 'hedeby_p');
      ward(s);
      const after = voyageRisk(s, aim, 'hedeby_p');
      expect(before - after).toBeCloseTo(0.05, 5);
    }
    expect(NJORD_WARD).toBe(0.05);
  });
  it('never takes the risk below the 0.05 floor', () => {
    const { s } = withShip();
    let atFloor = 0;
    for (const to of ['ribe_p', 'hedeby_p', 'birka_p', 'dyflin_p'] as const)
      for (const arms of [0, 4, 8, 12])
        for (const aim of ['trade', 'raid'] as const) {
          stock(withShip().store, {});
          s.buildings.filter((b) => b.kind === 'warehouse').forEach((b) => (b.goods.arms = arms));
          s.gods.nabia.ward = false;
          const plain = voyageRisk(s, aim, to);
          ward(s);
          const warded = voyageRisk(s, aim, to);
          expect(warded).toBeGreaterThanOrEqual(RISK_MIN);
          expect(warded).toBeLessThanOrEqual(plain);
          expect(warded).toBeCloseTo(Math.max(RISK_MIN, plain - NJORD_WARD), 5);
          if (warded === RISK_MIN) atFloor++;
        }
    expect(atFloor, 'the grid must reach the floor, or the clamp is not tested').toBeGreaterThan(0);
  });
  it('is used up by a voyage it cut, so the voyage after sails at full risk; a ship that cannot sail leaves it alone', () => {
    const { s, shed } = withShip();
    s.tick = MONTH * 2;
    ward(s);
    expect(canSail(s, shed, 'trade', 'hedeby_p')).not.toBeNull(); // a route not yet open
    expect(sail(s, shed, 'trade', 'hedeby_p')).toBeNull();
    expect(s.gods.nabia.ward).toBe(true);
    s.gods.nabia.ward = false;
    const full = voyageRisk(s, 'trade', 'ribe_p');
    ward(s);
    expect(wardCut(s, 'trade', 'ribe_p')).toBeGreaterThan(0);
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    expect(v.risk).toBeCloseTo(Math.max(RISK_MIN, full - NJORD_WARD), 5);
    expect(s.gods.nabia.ward).toBe(false);
    expect(voyageRisk(s, 'trade', 'ribe_p')).toBe(full);
  });
  it('is kept by a voyage it would not change, because the risk is at its floor already', () => {
    const { s, shed } = withShip();
    s.tick = MONTH * 2;
    s.gods.nabia.ward = false;
    shed.fleet = { ships: 3, got: {}, worked: 0 };
    s.buildings.filter((b) => b.kind === 'warehouse').forEach((b) => (b.goods.arms = 12));
    expect(voyageRisk(s, 'trade', 'ribe_p'), 'the setup must sit at the floor').toBe(RISK_MIN);
    ward(s);
    expect(wardCut(s, 'trade', 'ribe_p')).toBe(0);
    expect(sail(s, shed, 'trade', 'ribe_p')).not.toBeNull();
    expect(s.gods.nabia.ward).toBe(true);
  });
  it('runs out after one year: no cut then, and the monthly step clears it', () => {
    const { s } = withShip();
    ward(s);
    const start = s.tick;
    const cut = wardCut(s, 'trade', 'hedeby_p');
    expect(cut).toBeGreaterThan(0);
    s.tick = start + WARD_TICKS - 1;
    expect(wardActive(s)).toBe(true);
    expect(wardCut(s, 'trade', 'hedeby_p')).toBe(cut);
    s.tick = start + WARD_TICKS;
    expect(wardActive(s)).toBe(false);
    expect(wardCut(s, 'trade', 'hedeby_p')).toBe(0);
    s.gods.nabia.mood = 50;
    stepGods(s);
    expect(s.gods.nabia.ward).toBe(false);
  });
  it('a second blessing while one is pending does not stack', () => {
    const { s } = withShip();
    bless(s);
    expect(s.gods.nabia.ward).toBe(true);
    s.tick += YEAR;
    stepGods(s);
    expect(s.gods.nabia.ward).toBe(true);
    const warded = voyageRisk(s, 'trade', 'hedeby_p');
    s.gods.nabia.ward = false;
    expect(voyageRisk(s, 'trade', 'hedeby_p') - warded).toBeCloseTo(0.05, 5);
  });
  it('only Njord’s blessing sets it: the other three gods do not', () => {
    for (const g of GODS.filter((x) => x !== 'nabia')) {
      const { s } = withShip();
      s.gods[g as God].mood = BLESS_AT + 10;
      s.tick = MONTH * 14;
      stepGods(s);
      expect(s.gods.nabia.ward, g).toBe(false);
    }
  });
  it('survives save and load while pending, and an old save without it loads as not warded', () => {
    const { s } = withShip();
    bless(s);
    const back = roundTrip(s);
    expect(back.gods.nabia.ward).toBe(true);
    expect(voyageRisk(back, 'trade', 'ribe_p')).toBe(voyageRisk(s, 'trade', 'ribe_p'));
    const store = memory();
    const old = JSON.parse(JSON.stringify(s));
    for (const g of GODS) delete old.gods[g].ward;
    store.setItem(slotKey(s.level), JSON.stringify(old));
    const r = loadGame(s.level, store);
    expect(r.ok).toBe(true);
    if (r.ok) for (const g of GODS) expect(r.state.gods[g].ward, g).toBe(false);
  });
  it('is never set in a Roman town, however pleased Njord’s slot (Nabia) is', () => {
    const s = romeTown();
    settled(s, 12);
    s.grace = 0;
    for (let y = 1; y <= 5; y++) {
      s.gods.nabia.mood = 100;
      s.tick = MONTH * 12 * y;
      stepGods(s);
      expect(s.gods.nabia.ward, `year ${y}`).toBe(false);
    }
    expect(s.news, 'Njord’s slot did bless the Roman town, so the ward was withheld by the rule').toContain('blessed:nabia');
  });
});

describe('(c) the remedy is on offer before the wrath turns red, and the line names it', () => {
  it('the holy grove and the hof are offered in the Fjord, and the build menu lists them', () => {
    expect(offers('fjord', 'shrine')).toBe(true);
    expect(offers('fjord', 'temple')).toBe(true);
  });
  for (const g of GODS)
    it(`${norse.names[g]}: the warning comes first, names the grove or hof and a festival, and the festival can be held`, () => {
      const { s } = withShip();
      s.lastGod = g;
      beside(s, 'shrine', 7);
      s.funds = 5000;
      s.grace = 0;
      s.news = [];
      // let the mood fall month by month and note what the town is told, and when
      s.gods[g].mood = 60;
      let angryAt = -1;
      let smittenAt = -1;
      for (let m = 1; m <= 40 && smittenAt < 0; m++) {
        s.tick = MONTH * m;
        s.gods[g].mood = Math.max(0, s.gods[g].mood - 6);
        const was = s.news.length;
        stepGods(s);
        for (const n of s.news.slice(was)) {
          if (n === `angry:${g}`) angryAt = m;
          if (n === `smitten:${g}`) smittenAt = m;
        }
        s.news.length = 0;
        s.gods[g].lastFestival = 0;
      }
      expect(angryAt, 'told before it falls').toBeGreaterThan(0);
      expect(WRATH_AT).toBeLessThan(ANGRY_AT);
      if (smittenAt > 0) expect(angryAt).toBeLessThan(smittenAt);
      const line = noticeText(s, `angry:${g}`);
      expect(line).toContain(norse.names[g]);
      expect(line).toContain(norse.place.shrine);
      expect(line).toContain('festival');
      expect(norse.angry).toContain(norse.place.shrine.replace('a ', ''));
      // the remedy works: the festival may be held and lifts the mood
      s.tick = YEAR * 2;
      s.gods[g].lastFestival = 0;
      expect(canHoldFestival(s, g, 'small')).toEqual({ ok: true });
      const mood = s.gods[g].mood;
      expect(holdFestival(s, g, 'small')).toBe(true);
      expect(s.gods[g].mood).toBeGreaterThan(mood);
    });
  it('without a grove or hof to the god, the festival is refused for that reason, and the Norse card says so', () => {
    const s = createLevel('fjord');
    expect(canHoldFestival(s, 'bandua', 'small')).toEqual({ ok: false, why: 'temple' });
  });
});

describe('(d) Rome’s gods are unchanged from before the Norse words', () => {
  // Words captured at f12ad9f. The ten-year run was captured at f12ad9f as 104a8a25 and re-taken at origin/main 0aeade7 (slavery-core) as 24ee2228: slavery changed it, not the gods.
  it('the words of Rome’s gods in four moods: tab, cards, dedication and news', () => {
    expect(fnv(romeGodText())).toBe('bde1f542');
  });
  it('a Roman town with shrines, festivals and blessings runs ten years to the same state', () => {
    expect(romeGodRun()).toBe('24ee2228');
  });
});

describe('(e) determinism', () => {
  /** A Fjord town with a grove to each god, festivals, a blessing and years of play. */
  const played = (): { digest: string; s: GameState } => {
    const { s } = withShip();
    for (const g of GODS) {
      s.lastGod = g;
      beside(s, 'shrine', 7);
    }
    s.funds = 1e6;
    s.grace = 0;
    for (let t = 0; t < MONTH * 12 * 4; t++) {
      if (t === MONTH * 6) holdFestival(s, 'nabia', 'small');
      if (t === MONTH * 7) {
        s.gods.nabia.mood = 95;
        s.gods.nabia.lastBlessing = 0;
      }
      if (t === MONTH * 20) holdFestival(s, 'bandua', 'medium');
      step(s);
    }
    return { digest: fnv(JSON.stringify(s)), s };
  };
  it('the same Fjord run twice is identical, and the run did hold festivals and a blessing', () => {
    const a = played();
    const b = played();
    expect(a.digest).toBe(b.digest);
    expect(a.s.gods.nabia.lastBlessing).toBeGreaterThan(0);
    expect(a.s.gods.nabia.lastFestival).toBeGreaterThan(0);
  }, 30000); // two full Fjord runs: slow under load
});
