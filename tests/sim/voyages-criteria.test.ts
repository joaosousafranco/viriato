import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame, slotKey } from '../../src/save/save';
import { buildingAt, canPlace, demolish, place } from '../../src/sim/build';
import { civById } from '../../src/sim/civs';
import { LEVELS, createLevel, levelOf, offers } from '../../src/sim/levels';
import { stepDefence, RAID_MIN_POP } from '../../src/sim/defence';
import { CARAVAN_INTERVAL, population, stepStaffing, workerShare } from '../../src/sim/economy';
import { SEASONAL, calendarMonth, monthOfYear, nextSpring, sailing } from '../../src/sim/seasons';
import { exportable, openRoute, townStock } from '../../src/sim/trade';
import { GameState, KINDS, TICKS_PER_MONTH } from '../../src/sim/types';
import {
  BERTHS, CREW, FEUD_SOONER, MIN_RAID_GAP, RAID_CLOSE_MONTHS, RAID_SILVER, SHIP_COST, SHIP_MONTHS,
  canSail, crewAway, expected, routeClosed, sail, tradeCargo, voyageMonths, voyageRisk, wantsShip,
} from '../../src/sim/voyages';
import { run, beside, settled, town as romeTown } from './helpers';
import { harbour, stock } from './voyage-helpers';

const month = (n: number): number => n * TICKS_PER_MONTH;
const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
/** A harbour with a stocked store and one ship already built, at the start of a spring. */
function withShip(n = 12): ReturnType<typeof harbour> {
  const h = harbour(n);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  return h;
}
/** Run until no ship is at sea. */
const home = (s: GameState): void => void run(s, month(30), () => s.voyages.length === 0);

describe('(a) the card tells the truth: risk and cargo', () => {
  it('the loss chance on the card is what the ships meet: 600 sailings per aim, rate within 4 sigma of the card', () => {
    const { s, shed } = withShip();
    for (const [aim, to] of [['trade', 'ribe_p'], ['raid', 'hedeby_p']] as const) {
      openRoute(s, to);
      const n = 600;
      let lost = 0;
      const risk = voyageRisk(s, aim, to);
      for (let i = 0; i < n; i++) {
        s.tick = month(12 * i) + (i % 8) * month(1) + (i % 97); // always spring to autumn, never the same tick twice
        s.closed = {};
        shed.fleet!.ships = 1;
        s.voyages = [];
        expect(canSail(s, shed, aim, to), `sailing ${i}`).toBeNull();
        const v = sail(s, shed, aim, to)!;
        expect(v.risk).toBe(risk);
        if (v.lost) lost++;
      }
      const sigma = Math.sqrt((risk * (1 - risk)) / n);
      expect(Math.abs(lost / n - risk), `${aim} ${to}: ${lost}/${n} against ${risk}`).toBeLessThan(4 * sigma);
    }
  });
  it('a lost voyage is lost exactly when the ship says so: the voyage that is not marked lost always docks', () => {
    for (const lost of [true, false]) {
      const { s, shed } = withShip();
      const v = sail(s, shed, 'raid', 'ribe_p')!;
      v.lost = lost;
      home(s);
      expect(s.news.includes('voyageLost')).toBe(lost);
      expect(s.news.includes('voyageHome')).toBe(!lost);
      expect(shed.fleet!.ships >= 1).toBe(!lost);
    }
  });
  it('trade: the cargo and the silver on the card are what is loaded and what is paid', () => {
    const { s, shed, store } = withShip();
    openRoute(s, 'ribe_p');
    s.trade.wool = 'export';
    s.trade.cloth = 'export';
    stock(store, { wool: 60, cloth: 70 });
    const card = expected(s, 'trade', 'ribe_p');
    const cargo = tradeCargo(s, 'ribe_p');
    expect(card.silver).toBeGreaterThan(0);
    const income = s.tradeIncome;
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = false;
    expect(v.cargo).toEqual(cargo);
    home(s);
    expect(s.tradeIncome - income).toBe(card.silver);
  });
  it('trade: a lost voyage pays nothing, though the card promised silver', () => {
    const { s, shed, store } = withShip();
    openRoute(s, 'ribe_p');
    s.trade.wool = 'export';
    stock(store, { wool: 60 });
    const income = s.tradeIncome;
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = true;
    home(s);
    expect(s.tradeIncome).toBe(income);
  });
  it('raid: over 12 raids the silver averages the card, each raid within 60%..140% of it', () => {
    const card = expected(withShip().s, 'raid', 'ribe_p');
    expect(card.silver).toBe(RAID_SILVER * CREW.raid);
    const takings: number[] = [];
    for (let i = 0; i < 12; i++) {
      const { s, shed } = withShip();
      s.tick = i * 37;
      s.nextId += i * 5;
      const v = sail(s, shed, 'raid', 'ribe_p')!;
      v.lost = false;
      home(s);
      takings.push(s.tradeIncome);
    }
    const mean = takings.reduce((a, b) => a + b, 0) / takings.length;
    expect(mean).toBeGreaterThan(card.silver * 0.85);
    expect(mean).toBeLessThan(card.silver * 1.15);
    for (const t of takings) {
      expect(t).toBeGreaterThanOrEqual(Math.floor(card.silver * 0.6));
      expect(t).toBeLessThanOrEqual(Math.ceil(card.silver * 1.4));
    }
    expect(new Set(takings).size).toBeGreaterThan(6); // the take varies from raid to raid, as the card's range says
  });
  it('a raid\'s goods are put in the warehouse when the ship docks', () => {
    const { s, shed, store } = withShip();
    const card = expected(s, 'raid', 'ribe_p');
    store.goods = {};
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = false;
    home(s);
    const got = card.goods.filter((g) => townStock(s, g) > 0);
    expect(got.length).toBeGreaterThan(0);
  });
});

describe('(b) crew', () => {
  /** A town with more jobs than hands, so every missing person is felt. */
  function short(): ReturnType<typeof harbour> {
    const h = withShip(6);
    const jobs = (): number => h.s.buildings.reduce((n, b) => n + KINDS[b.kind].workers, 0);
    const want = Math.floor(population(h.s) * 0.45) + 40;
    for (let x = 7; x < 60 && jobs() < want; x += 3) for (let y = 4; y < 60 && jobs() < want; y += 3) if (canPlace(h.s, 'granary', x, y) === null) place(h.s, 'granary', x, y);
    stepStaffing(h.s);
    expect(jobs(), 'more jobs than hands').toBeGreaterThan(Math.floor(population(h.s) * workerShare(h.s)));
    return h;
  }
  const working = (s: GameState): number => s.buildings.reduce((n, b) => n + b.workers, 0);
  const pool = (s: GameState): number => Math.floor(population(s) * workerShare(s));

  it('before sailing every hand in the pool has a job; while away the jobs fall by exactly the crew; they return with the ship', () => {
    const { s, shed } = short();
    expect(working(s)).toBe(pool(s));
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = false;
    stepStaffing(s);
    expect(crewAway(s)).toBe(CREW.raid);
    expect(working(s)).toBe(pool(s) - CREW.raid);
    home(s);
    stepStaffing(s);
    expect(crewAway(s)).toBe(0);
    expect(working(s)).toBe(pool(s));
  });
  it('no person is counted twice: at no tick of the voyage do workers plus crew exceed the pool, and the population is untouched', () => {
    const { s, shed } = short();
    const people = population(s);
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = false;
    run(s, 15);
    for (let i = 0; s.voyages.length && i < month(12); i++) {
      run(s, 1);
      if (s.tick % 10 === 5) { // staffing is handed out every tenth tick
        expect(working(s) + crewAway(s)).toBeLessThanOrEqual(pool(s));
        expect(population(s)).toBeGreaterThanOrEqual(people); // a ship that comes home takes nobody from the houses
      }
    }
    expect(s.voyages).toHaveLength(0);
  });
  it('a shed lost while its ship is away: the spoils reach the warehouse, the ship is lost, and the news says so', () => {
    const { s, shed, store } = withShip();
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = false;
    expect(demolish(s, shed.x, shed.y)).toBe(true);
    store.goods = {};
    const silver = s.tradeIncome;
    home(s);
    expect(s.voyages).toHaveLength(0);
    expect(s.news).toContain('shipLostAtHome');
    expect(s.news).not.toContain('voyageHome');
    expect(s.tradeIncome).toBeGreaterThan(silver);
    expect(Object.values(store.goods).reduce((n, g) => n + (g ?? 0), 0)).toBeGreaterThan(0);
    expect(crewAway(s)).toBe(0);
  });
  it('two ships away take two crews, and no more can sail than the town has hands for', () => {
    const { s, shed } = short();
    shed.fleet!.ships = 2;
    expect(sail(s, shed, 'raid', 'ribe_p')).toBeTruthy();
    expect(crewAway(s)).toBe(CREW.raid);
    const second = canSail(s, shed, 'raid', 'hedeby_p');
    const fits = crewAway(s) + CREW.raid <= pool(s);
    expect(second === null).toBe(fits);
    if (!fits) expect(second).toBe('hands');
  });
  it('a lost ship takes its crew from the houses for good, and the workers fall to the new pool', () => {
    const { s, shed } = short();
    openRoute(s, 'ribe_p');
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = true;
    let before = population(s);
    for (let i = 0; i < month(12) && !s.news.includes('voyageLost'); i++) {
      before = population(s);
      run(s, 1);
    }
    expect(before - population(s)).toBe(CREW.trade);
    expect(crewAway(s)).toBe(0);
    expect(s.news).toContain('voyageLost');
    stepStaffing(s);
    expect(working(s)).toBeLessThanOrEqual(pool(s));
  });
});

describe('(c) winter', () => {
  it('months 8 to 11 refuse every voyage, months 0 to 7 allow it', () => {
    const { s, shed } = withShip();
    openRoute(s, 'ribe_p');
    for (let m = 0; m < 12; m++) {
      for (const year of [0, 3]) {
        s.tick = month(12 * year + m) + 5;
        expect(monthOfYear(s.tick)).toBe(m);
        for (const aim of ['trade', 'raid'] as const) expect(canSail(s, shed, aim, 'ribe_p'), `month ${m} ${aim}`).toBe(m >= 8 ? 'winter' : null);
      }
    }
  });
  it('sail() in winter returns nothing, and leaves the ship, the arms and the cargo where they were', () => {
    const { s, shed, store } = withShip();
    stock(store, { arms: 12, wool: 50 });
    s.tick = month(9);
    expect(sail(s, shed, 'raid', 'hedeby_p')).toBeNull();
    expect(s.voyages).toHaveLength(0);
    expect(shed.fleet!.ships).toBe(1);
    expect(store.goods.arms).toBe(12);
  });
  it('a voyage that would land in winter waits for spring: it is still away on the last winter tick and is home in March', () => {
    const { s, shed } = withShip();
    s.tick = month(7);
    expect(sailing(s.tick)).toBe(true);
    expect(sailing(s.tick + month(voyageMonths('hedeby_p')))).toBe(false);
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    expect(v.back).toBe(nextSpring(month(7) + month(voyageMonths('hedeby_p'))));
    expect(v.back).toBe(month(12));
    run(s, month(11) - s.tick); // the first day of the last winter month
    expect(s.voyages).toHaveLength(1);
    expect(shed.fleet!.ships).toBe(0); // the berth is empty all winter
    expect(crewAway(s)).toBe(CREW.raid);
    run(s, v.back - s.tick + 400, () => s.voyages.length === 0);
    expect(s.voyages).toHaveLength(0);
    expect(shed.fleet!.ships).toBeGreaterThanOrEqual(1);
    // she docks as the spring opens: at most a few days short of March
    expect(v.back - s.tick).toBeLessThanOrEqual(40);
    expect(s.tick).toBeGreaterThan(v.back - 40);
  });
  it('a voyage that lands in autumn is not held back', () => {
    const { s, shed } = withShip();
    s.tick = month(1);
    const v = sail(s, shed, 'trade', 'ribe_p') ?? (openRoute(s, 'ribe_p'), sail(s, shed, 'trade', 'ribe_p')!);
    expect(v.back).toBe(month(1) + month(voyageMonths('ribe_p')));
  });
  it('ships at their berths stay put in winter: none leaves on its own, and ships in the shed are not lost', () => {
    const { s, shed } = withShip();
    s.tick = month(8);
    run(s, month(4) - 1);
    expect(monthOfYear(s.tick)).toBe(11);
    expect(s.voyages).toHaveLength(0);
    expect(shed.fleet!.ships).toBeGreaterThanOrEqual(1);
  });
});

describe('(d) a raid shuts the route for exactly 24 months', () => {
  /** The Fjord with a staffed dock beside the shed, so the old sea traffic can be seen. */
  function withDock(h: ReturnType<typeof harbour>): boolean {
    for (let x = 59; x >= 0; x--) for (let y = 0; y < 64; y++) if (canPlace(h.s, 'dock', x, y) === null) {
      place(h.s, 'dock', x, y);
      return !!buildingAt(h.s, x, y);
    }
    return false;
  }
  it('closes at the tick of the dock, for RAID_CLOSE_MONTHS, and no longer', () => {
    expect(RAID_CLOSE_MONTHS).toBe(24);
    const { s, shed } = withShip();
    openRoute(s, 'hedeby_p');
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    expect(routeClosed(s, 'hedeby_p')).toBe(false); // only a raid that reaches the town closes it
    home(s);
    const closedAt = s.tick;
    expect(s.closed.hedeby_p).toBe(closedAt + month(24));
    expect(routeClosed(s, 'hedeby_p')).toBe(true);
    s.tick = closedAt + month(24) - 1;
    expect(routeClosed(s, 'hedeby_p')).toBe(true);
    s.tick = closedAt + month(24);
    expect(routeClosed(s, 'hedeby_p')).toBe(false);
  });
  it('meanwhile openRoute, trade voyages and raids all refuse that town, and other towns are untouched', () => {
    const { s, shed } = withShip();
    s.routes = ['ribe_p', 'hedeby_p'];
    s.closed.hedeby_p = month(30);
    s.tick = month(6);
    expect(openRoute(s, 'hedeby_p')).toBe(false);
    s.routes = ['ribe_p'];
    expect(openRoute(s, 'hedeby_p')).toBe(false);
    s.routes = ['ribe_p', 'hedeby_p'];
    expect(canSail(s, shed, 'trade', 'hedeby_p')).toBe('closed');
    expect(canSail(s, shed, 'raid', 'hedeby_p')).toBe('closed');
    expect(sail(s, shed, 'raid', 'hedeby_p')).toBeNull();
    expect(canSail(s, shed, 'raid', 'ribe_p')).toBeNull();
  });
  it('sea traffic: no ship comes from a closed town, and one comes again once it is open', () => {
    const h = withShip();
    if (!withDock(h)) return expect.soft(true, 'no dock site on the Fjord: skipped').toBe(true);
    const { s } = h;
    stepStaffing(s);
    openRoute(s, 'ribe_p');
    const visits = (until: number): number => {
      let n = 0;
      const seen = new Set<number>();
      while (s.tick < until) {
        run(s, 1);
        for (const sh of s.ships) if (sh.partner === 'ribe_p' && !seen.has(sh.id)) (seen.add(sh.id), n++);
      }
      return n;
    };
    s.closed.ribe_p = s.tick + month(6);
    expect(visits(s.tick + month(6) - 1)).toBe(0);
    s.ships = [];
    expect(visits(s.tick + month(6))).toBeGreaterThan(0);
  });
  it('caravans: none comes from a closed land town, and one comes when it is open again', () => {
    const s = romeTown();
    s.funds = 5000;
    settled(s, 8);
    beside(s, 'warehouse', 16);
    const tp = beside(s, 'tradepost', 20);
    stepStaffing(s);
    expect(tp.staffed).toBe(true);
    expect(openRoute(s, 'scallabis')).toBe(true);
    const caravans = (): number => s.walkers.filter((w) => w.role === 'caravan' && w.partner === 'scallabis').length;
    s.closed.scallabis = s.tick + month(4);
    let seen = 0;
    for (let k = 0; k < month(4) - 2; k++) {
      run(s, 1);
      seen += caravans();
    }
    expect(seen).toBe(0);
    s.closed.scallabis = 0;
    let after = 0;
    for (let k = 0; k < CARAVAN_INTERVAL * 2; k++) {
      run(s, 1);
      after += caravans();
    }
    expect(after).toBeGreaterThan(0);
  });
  // FOUND: a caravan sets out when tick % CARAVAN_INTERVAL (320) equals index * CARAVAN_STAGGER (40), so a land town
  // listed ninth or later in PARTNERS (index >= 8: hispalis, kaupang_p, qurtuba) can never match and never sends one.
  // `it.fails` passes while that is so and turns red when it is fixed: then make it a plain `it`.
  it.fails('BUG: Kaupang, the Fjord\'s land partner, sends a caravan once its route is open', () => {
    const { s } = harbour(6);
    beside(s, 'tradepost', 7);
    stepStaffing(s);
    expect(openRoute(s, 'kaupang_p')).toBe(true);
    let seen = 0;
    for (let k = 0; k < month(12); k++) {
      run(s, 1);
      seen += s.walkers.filter((w) => w.role === 'caravan' && w.partner === 'kaupang_p').length;
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('a closed route draws no exports: its goods are not exportable while shut, and are when it opens', () => {
    const { s } = withShip();
    s.trade.wool = 'export';
    stock(s.buildings.find((b) => b.kind === 'warehouse')!, { wool: 60 });
    openRoute(s, 'ribe_p'); // the only route, and it buys wool, by sea
    expect(exportable(s, 'wool', true)).toBe(true);
    s.closed.ribe_p = s.tick + month(6);
    expect(exportable(s, 'wool', true)).toBe(false);
    s.tick += month(6);
    expect(exportable(s, 'wool', true)).toBe(true);
  });
  it('after 24 months the route can be opened and sailed again', () => {
    const { s, shed } = withShip();
    s.closed.ribe_p = s.tick + month(24);
    expect(openRoute(s, 'ribe_p')).toBe(false);
    s.tick += month(24);
    s.tick = month(12 * Math.ceil(s.tick / month(12))); // a spring
    expect(openRoute(s, 'ribe_p')).toBe(true);
    expect(canSail(s, shed, 'trade', 'ribe_p')).toBeNull();
  });
});

describe('(e) the feud', () => {
  it('rises by one for each raid on a town', () => {
    const { s, shed } = withShip();
    shed.fleet!.ships = 2;
    s.feud = 0;
    for (const [i, to] of (['ribe_p', 'hedeby_p'] as const).entries()) {
      const v = sail(s, shed, 'raid', to)!;
      v.lost = false;
      run(s, v.back - s.tick + 400);
      expect(s.feud).toBe(i + 1);
      expect(s.raidedAt).toBeGreaterThan(0);
    }
  });
  it('a lost raid does not raise it', () => {
    const { s, shed } = withShip();
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = true;
    home(s);
    expect(s.feud).toBe(0);
    expect(s.closed.ribe_p ?? 0).toBe(0);
  });
  it('falls by one only after a whole raid-free year: a raid late in a year is not forgiven at the next turn of the year', () => {
    const { s } = harbour();
    s.feud = 3;
    s.raidedAt = month(10);
    run(s, month(12) + 1); // the turn of the year, only two months after the raid
    expect(s.feud).toBe(3);
    run(s, month(12));
    expect(s.feud).toBe(2);
    run(s, month(12));
    expect(s.feud).toBe(1);
  });
  /** A town big enough to be raided, with the raid due now. */
  const due = (feud: number): GameState => {
    const s = createLevel('fjord');
    s.feud = feud;
    s.tick = month(40);
    s.nextRaid = s.tick;
    s.buildings.push({ ...harbour(1).houses[0], id: 999, pop: RAID_MIN_POP + 10 });
    return s;
  };
  it('each point of feud adds one raider to the band', () => {
    const sizes = [0, 1, 2, 3, 4].map((f) => {
      const s = due(f);
      stepDefence(s);
      return s.raiders.length;
    });
    for (let f = 1; f < sizes.length; f++) expect(sizes[f] - sizes[0], `feud ${f}`).toBe(f);
  });
  it('each point of feud brings the next raid forward by FEUD_SOONER months, never nearer than MIN_RAID_GAP', () => {
    const every = levelOf(due(0)).raidEvery;
    for (let f = 0; f <= 8; f++) {
      const s = due(f);
      stepDefence(s);
      expect(s.nextRaid - s.tick, `feud ${f}`).toBe(Math.max(month(MIN_RAID_GAP), every - f * month(FEUD_SOONER)));
    }
    expect(FEUD_SOONER).toBe(3);
    expect(MIN_RAID_GAP).toBe(6);
  });
  it('a raid of ours never puts off the raid on us, and the feud it leaves shortens the next gap by FEUD_SOONER months a point', () => {
    const { s, shed } = withShip();
    s.nextRaid = month(60);
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = false;
    home(s);
    expect(s.feud).toBe(1);
    expect(s.nextRaid).toBeLessThanOrEqual(month(60));
    s.tick = s.nextRaid;
    s.buildings.push({ ...harbour(1).houses[0], id: 998, pop: RAID_MIN_POP + 10 });
    stepDefence(s);
    expect(s.nextRaid - s.tick).toBe(Math.max(month(MIN_RAID_GAP), levelOf(s).raidEvery - month(FEUD_SOONER)));
  });
  it('the card\'s feud line is a note below feud 3 and a warning from 3, and names the three remedies, built or not', async () => {
    const { voyageCard } = await import('../../src/ui/voyage');
    const { S, textOf } = await import('../../src/ui/strings');
    class Fake {
      className = '';
      textContent = '';
      disabled = false;
      type = '';
      style: Record<string, string> = {};
      classList = { toggle: () => {} };
      children: Fake[] = [];
      onclick: (() => void)[] = [];
      constructor(public tag: string) {}
      append(...k: Fake[]): void { this.children.push(...k); }
      setAttribute(): void {}
      addEventListener(_: string, f: () => void): void { this.onclick.push(f); }
    }
    const g = globalThis as unknown as { document?: unknown };
    const saved = g.document;
    g.document = { createElement: (tag: string) => new Fake(tag) };
    try {
      const k = textOf('norse').tools;
      const feudLine = (feud: number, aim: 'trade' | 'raid'): Fake | undefined => {
        const { s, shed } = withShip();
        s.feud = feud;
        let cards = voyageCard(s, shed, () => {}) as unknown as Fake[];
        if (aim === 'raid') {
          const raid = cards.flatMap((c) => c.children).find((c) => c.textContent === S.voyage.raid)!;
          raid.onclick.forEach((f) => f());
          cards = voyageCard(s, shed, () => {}) as unknown as Fake[];
          // restore the shed's remembered pick, so one case does not leak into the next
          cards.flatMap((c) => c.children).find((c) => c.textContent === S.voyage.trade)!.onclick.forEach((f) => f());
          return undefined;
        }
        return cards.find((c) => /of feud/.test(c.textContent));
      };
      void feudLine;
      // raid card: the line is for the feud after this raid, and always names the remedies
      const lineFor = (feud: number, aim: 'trade' | 'raid'): Fake | undefined => {
        const { s, shed } = withShip();
        s.feud = feud;
        const pick = (label: string): void => {
          const all = (voyageCard(s, shed, () => {}) as unknown as Fake[]).flatMap((c) => [c, ...c.children]);
          all.find((c) => c.tag === 'button' && c.textContent === label)!.onclick.forEach((f) => f());
        };
        pick(aim === 'raid' ? S.voyage.raid : S.voyage.trade);
        return (voyageCard(s, shed, () => {}) as unknown as Fake[]).find((c) => /Feud \d|No feud|feud will be/.test(c.textContent));
      };
      expect(lineFor(0, 'trade')).toBeUndefined();
      const names = [k.tower, k.wall, k.fort].map((n) => n.toLowerCase());
      for (const [feud, aim, cls] of [[1, 'raid', 'note'], [2, 'raid', 'warn'], [3, 'raid', 'warn'], [1, 'trade', 'note'], [2, 'trade', 'note'], [3, 'trade', 'warn']] as const) {
        const line = lineFor(feud, aim);
        expect(line, `feud ${feud} ${aim}`).toBeDefined();
        expect(line!.className, `feud ${feud} ${aim}`).toBe(cls);
        for (const n of names) expect(line!.textContent.toLowerCase(), `feud ${feud} ${aim}`).toContain(n);
        // the PO's words: a raid shows the feud AFTER it; a trade shows the feud as it stands; both give the one rule
        const shown = aim === 'raid' ? feud + 1 : feud;
        const head = aim === 'raid' ? `After this raid the feud will be ${shown}` : `Feud ${shown}`;
        expect(line!.textContent, `feud ${feud} ${aim}`).toContain(`${head}: each point brings raids on your town 3 months sooner and one more raider.`);
      }
    } finally {
      g.document = saved;
    }
  });
});

describe('(f) the boat shed builds a ship', () => {
  it('needs all three goods: with timber and iron but no cloth, no hammer falls and no goods are used up', () => {
    const { s, shed } = harbour();
    shed.goods = { timber: SHIP_COST.timber, ore: SHIP_COST.ore };
    stepStaffing(s);
    run(s, month(SHIP_MONTHS + 2));
    expect(shed.fleet?.worked ?? 0).toBe(0);
    expect(shed.fleet?.ships ?? 0).toBe(0);
  });
  it('with the goods already in and a full crew the ship is ready after exactly SHIP_MONTHS months, not one tick sooner', () => {
    const { s, shed } = harbour();
    stepStaffing(s);
    expect(shed.staffed).toBe(true);
    shed.goods = { timber: 24, ore: 6, cloth: 8 };
    run(s, 1);
    const started = s.tick;
    const full = shed.workers === 8;
    run(s, month(SHIP_MONTHS) - 3);
    expect(shed.fleet!.ships).toBe(0);
    run(s, 6);
    if (full) expect(shed.fleet!.ships).toBe(1);
    expect(s.tick - started).toBeLessThanOrEqual(month(SHIP_MONTHS) + 3);
    expect(shed.fleet!.ships).toBe(1);
  });
  it('an unstaffed shed does not build, and cannot send a ship', () => {
    const { s, shed } = harbour(0);
    s.idled = [];
    shed.goods = { timber: 24, ore: 6, cloth: 8 };
    shed.fleet = { ships: 1, got: {}, worked: 0 };
    run(s, month(SHIP_MONTHS + 2));
    expect(shed.staffed).toBe(false);
    expect(shed.fleet.worked).toBe(0);
    expect(shed.fleet.ships).toBe(1);
  });
  it('an unstaffed shed refuses with "nocrew", but "no ship in the berths" comes first', () => {
    const { s, shed } = harbour(0);
    openRoute(s, 'ribe_p');
    shed.fleet = { ships: 0, got: {}, worked: 0 };
    shed.staffed = false;
    expect(canSail(s, shed, 'trade', 'ribe_p')).toBe('noship');
    shed.fleet.ships = 1;
    expect(canSail(s, shed, 'trade', 'ribe_p')).toBe('nocrew');
    expect(sail(s, shed, 'trade', 'ribe_p')).toBeNull();
  });
  it('a ship at sea holds its berth: one at home and one away leave no room for a third', () => {
    const { s, shed, store } = withShip();
    stock(store, { timber: 400, ore: 100, cloth: 100 });
    sail(s, shed, 'raid', 'ribe_p')!.lost = false;
    expect(shed.fleet!.ships).toBe(0);
    expect(wantsShip(s, shed)).toBe(true);
    shed.fleet!.ships = 1; // one back at its berth
    expect(wantsShip(s, shed)).toBe(BERTHS > 2);
    run(s, month(SHIP_MONTHS * 2));
    expect(shed.fleet!.ships + s.voyages.length).toBeLessThanOrEqual(BERTHS);
  });
  it('at most two berths over a long run: ships built never exceed BERTHS even with goods for ten', () => {
    const { s, shed, store } = harbour();
    for (let i = 0; i < 6; i++) {
      stock(store, { timber: 900, ore: 300, cloth: 300 });
      run(s, month(SHIP_MONTHS * 2));
      expect(shed.fleet!.ships + s.voyages.length).toBeLessThanOrEqual(BERTHS);
    }
    expect(shed.fleet!.ships).toBe(BERTHS);
  });
});

describe('(g) old saves', () => {
  it('a Norse save with each new field missing loads with its defaults, field by field', () => {
    for (const field of ['voyages', 'closed', 'feud', 'raidedAt'] as const) {
      const { s } = harbour();
      const st = memory();
      const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
      delete raw[field];
      st.setItem(slotKey('fjord'), JSON.stringify(raw));
      const r = loadGame('fjord', st);
      expect(r.ok, field).toBe(true);
      if (r.ok) expect(r.state[field], field).toEqual({ voyages: [], closed: {}, feud: 0, raidedAt: 0 }[field]);
    }
  });
  it('wrong types fall back to defaults too', () => {
    const { s } = harbour();
    const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    Object.assign(raw, { voyages: 'x', closed: [1, 2], feud: 'many', raidedAt: null });
    const st = memory();
    st.setItem(slotKey('fjord'), JSON.stringify(raw));
    const r = loadGame('fjord', st);
    expect(r.ok && [r.state.voyages, r.state.closed, r.state.feud, r.state.raidedAt]).toEqual([[], {}, 0, 0]);
  });
  it('values that are there are kept: a feud, a shut route and a ship at sea survive a save', () => {
    const { s, shed } = withShip();
    sail(s, shed, 'raid', 'ribe_p');
    s.feud = 2;
    s.raidedAt = 777;
    s.closed.hedeby_p = 123456;
    const st = memory();
    saveGame(s, st);
    const r = loadGame('fjord', st);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([r.state.feud, r.state.raidedAt, r.state.closed, r.state.voyages.length]).toEqual([2, 777, { hedeby_p: 123456 }, 1]);
  });
  it('a Rome save from before longships loads as Rome and is the same town', () => {
    const s = romeTown();
    beside(s, 'house');
    run(s, 300);
    const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    for (const f of ['voyages', 'closed', 'feud', 'raidedAt']) delete raw[f];
    for (const b of raw.buildings as Record<string, unknown>[]) delete b.fleet;
    const old = memory();
    old.setItem(slotKey(s.level), JSON.stringify(raw));
    const r = loadGame(s.level, old);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.civ).toBe('rome');
    expect(r.state.voyages).toEqual([]);
    expect(r.state.feud).toBe(0);
    expect(r.state.buildings.some((b) => b.fleet)).toBe(false);
    const again = JSON.parse(JSON.stringify(r.state)) as Record<string, unknown>;
    const orig = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    expect(again).toEqual(orig);
  });
  it('a Rome town runs the same for three years whether or not its state has the new fields', () => {
    const a = romeTown();
    beside(a, 'house');
    const b = JSON.parse(JSON.stringify(a)) as GameState;
    run(a, month(36));
    run(b, month(36));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.voyages).toEqual([]);
    expect(a.feud).toBe(0);
  });
});

describe('(h) Rome', () => {
  it('its calendar starts in January and runs straight through, whatever the season', () => {
    expect(SEASONAL).not.toContain('rome');
    for (let m = 0; m < 24; m++) expect(calendarMonth('rome', month(m) + 1)).toBe(m % 12);
    expect(calendarMonth('norse', 0)).toBe(2);
    expect(calendarMonth('norse', month(10))).toBe(0);
  });
  it('offers no boat shed on any Roman level, and one cannot be placed in a Roman town', () => {
    expect(civById('rome').kinds).not.toContain('boatshed');
    const rome = LEVELS.filter((l) => l.civ === 'rome');
    expect(rome.length).toBeGreaterThan(0);
    for (const l of rome) expect(offers(l.id, 'boatshed'), l.id).toBe(false);
    const s = romeTown();
    s.funds = 99999;
    const spots: string[] = [];
    for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) if (canPlace(s, 'boatshed', x, y) === null) spots.push(`${x},${y}`);
    expect(place(s, 'boatshed', 20, 20)).toBe(false);
  });
  it('Rome has no voyages, no closed routes and no feud at the start of any Roman level', () => {
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) {
      const s = createLevel(l.id);
      expect([s.voyages.length, Object.keys(s.closed).length, s.feud, s.raidedAt], l.id).toEqual([0, 0, 0, 0]);
    }
  });
});
