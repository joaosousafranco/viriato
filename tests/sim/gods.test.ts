import { describe, expect, it } from 'vitest';
import { canPlace, place, buildingAt } from '../../src/sim/build';
import { BREACH_TICKS, breachTicks } from '../../src/sim/defence';
import { stepStaffing } from '../../src/sim/economy';
import { cropStage } from '../../src/sim/crops';
import { BLESSING_GAP, BLESS_AT, ANGRY_AT, WRATH_AT, WRATH_MONTHS, stepGods } from '../../src/sim/gods';
import { CART_LOAD, SHRINE_TICKS } from '../../src/sim/walkers';
import { GOD_STEP, godOf } from '../../src/sim/gods';
import { createLevel } from '../../src/sim/levels';
import { SHIP_INTERVAL } from '../../src/sim/ships';
import { GODS, God, GameState, MAP_SIZE, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** A town of about two hundred people with a shrine to each god named, one per entry. */
function withShrines(gods: God[]) {
  const s = town();
  settled(s, 14, 7);
  s.funds = 1e6;
  const shrines = gods.map((god) => {
    const b = beside(s, 'shrine', 7);
    b.temple = { god };
    return b;
  });
  return { s, shrines };
}

describe('a god is a dedication on a shrine or temple', () => {
  it('a new town has every god at 50 and nothing held for them', () => {
    const s = createLevel('valley');
    for (const g of GODS) expect(s.gods[g]).toMatchObject({ mood: 50, lastFestival: 0, low: 0, lastBlessing: 0, until: 0, glow: 0, warned: false, ward: false });
    expect(s.lastGod).toBe('ataegina');
  });

  it('place dedicates to the god asked for, and remembers the choice for next time', () => {
    const s = town();
    s.funds = 1e6;
    expect(place(s, 'shrine', 8, 28, { god: 'bandua' })).toBe(true);
    expect(buildingAt(s, 8, 28)!.temple).toEqual({ god: 'bandua' });
    expect(s.lastGod).toBe('bandua');
    place(s, 'temple', 12, 26);
    expect(buildingAt(s, 12, 26)!.temple).toEqual({ god: 'bandua' });
  });

  it('other buildings carry no dedication, and a house placed does not change the last choice', () => {
    const s = town();
    s.funds = 1e6;
    place(s, 'house', 8, 28, { god: 'nabia' });
    expect(buildingAt(s, 8, 28)!.temple).toBeUndefined();
    expect(s.lastGod).toBe('ataegina');
  });

  it('a building with no dedication is read as dedicated by its id', () => {
    const s = town();
    s.funds = 1e6;
    for (const x of [8, 11, 14, 17]) place(s, 'shrine', x, 28);
    const bs = [8, 11, 14, 17].map((x) => buildingAt(s, x, 28)!);
    for (const b of bs) delete b.temple;
    for (const b of bs) expect(godOf(b)).toBe(GODS[b.id % 4]);
  });
});

describe('each god\'s mood follows how many houses its priests visit (G-1)', () => {
  it('two shrines to Nabia lift her mood and let the other three fall', () => {
    const { s } = withShrines(['nabia', 'nabia']);
    run(s, TICKS_PER_MONTH * 6);
    expect(s.gods.nabia.mood).toBeGreaterThan(50);
    for (const g of ['ataegina', 'bandua', 'endovelicus'] as const) expect(s.gods[g].mood).toBeLessThan(50);
  });

  it('moods move by at most one step a month', () => {
    const { s } = withShrines([]);
    run(s, TICKS_PER_MONTH * 3);
    expect(s.gods.bandua.mood).toBe(50 - 3 * GOD_STEP);
  });

  it('a god with no priest at all runs down to nothing, not below', () => {
    const { s } = withShrines(['nabia']);
    run(s, TICKS_PER_MONTH * 20);
    expect(s.gods.bandua.mood).toBe(0);
  });

  it('every god served keeps a settled town\'s houses at their level (no one devolves)', () => {
    const { s } = withShrines([...GODS]);
    const levels = s.buildings.filter((b) => b.kind === 'house').map((b) => b.level);
    run(s, TICKS_PER_MONTH * 12);
    const now = s.buildings.filter((b) => b.kind === 'house').map((b) => b.level);
    expect(now.every((l, i) => l >= levels[i])).toBe(true);
  });

  it('no god feeds the town mood: dropping them all to 0 changes no settler band', async () => {
    const { townMood } = await import('../../src/sim/mood');
    const { s } = withShrines([]);
    const before = townMood(s);
    for (const g of GODS) s.gods[g].mood = 0;
    expect(townMood(s)).toBe(before);
  });
});

// ---- 3.2: wrath and blessings ----------------------------------------------------------------------------------


const YEAR = TICKS_PER_MONTH * 12;
const monthStart = (s: GameState, months: number): void => void (s.tick = TICKS_PER_MONTH * months);

/** A town of 210 people with its grace over, at the start of a month well into the game. */
function pressed(): GameState {
  const s = town();
  settled(s, 14, 7);
  s.funds = 1e6;
  s.grace = 0;
  monthStart(s, 60);
  for (const g of GODS) {
    s.gods[g].mood = 50;
    s.gods[g].lastFestival = s.tick; // neglect has not started to count
  }
  return s;
}

/** Hold a god's mood where it is for the month by cancelling the drift. */
const hold = (s: GameState, g: God, mood: number, low = 0): void => {
  s.gods[g].mood = mood;
  s.gods[g].low = low;
  s.gods[g].glow = mood; // keeps the target at the mood (coverage is 0 here)
};

function farm(s: GameState, kind: 'farm' | 'olivegrove' = 'farm') {
  for (let y = 0; y < MAP_SIZE - 3; y++)
    for (let x = 0; x < MAP_SIZE - 3; x++)
      if (canPlace(s, kind, x, y) === null) {
        place(s, kind, x, y);
        const b = buildingAt(s, x, y)!;
        b.workers = 6;
        b.staffed = true;
        return b;
      }
  throw new Error('no fertile ground');
}

describe('an angry god warns, and then falls on the town (G-2)', () => {
  it('news says the god is angry once when the mood goes to 30, and not again while it stays there', () => {
    const s = pressed();
    hold(s, 'nabia', ANGRY_AT);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(s.news.filter((n) => n === 'angry:nabia')).toHaveLength(1);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(s.news.filter((n) => n === 'angry:nabia')).toHaveLength(1);
  });

  it('warns again after the god has been appeased and has gone down again', () => {
    const s = pressed();
    hold(s, 'nabia', ANGRY_AT);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    hold(s, 'nabia', 70);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    hold(s, 'nabia', ANGRY_AT);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(s.news.filter((n) => n === 'angry:nabia')).toHaveLength(2);
  });

  it('Ataegina, 15 or less for three months in a town of 150+, takes one farm\'s crop and blights it', () => {
    const s = pressed();
    const f = farm(s);
    f.food = CART_LOAD;
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'ataegina', WRATH_AT, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(f.food).toBe(0);
    expect(f.blight).toBeGreaterThan(s.tick);
    expect(s.news).toContain('smitten:ataegina');
  });

  it('a blighted farm grows nothing until the blight is over, then grows again', () => {
    const s = pressed();
    const f = farm(s);
    f.food = 0;
    f.blight = s.tick + TICKS_PER_MONTH * 3;
    run(s, TICKS_PER_MONTH, () => false);
    expect(f.food).toBe(0);
    run(s, TICKS_PER_MONTH * 3);
    expect(f.food).toBeGreaterThan(0);
  });

  it('only 14 months of low mood in a town of 150 people or fewer brings nothing down', () => {
    const s = pressed();
    for (const h of s.buildings.filter((b) => b.kind === 'house')) h.pop = 10; // 140 people
    const f = farm(s);
    f.food = CART_LOAD;
    for (let m = 0; m < 14; m++) {
      hold(s, 'ataegina', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(f.food).toBe(CART_LOAD);
    expect(s.news.filter((n) => n.startsWith('angry') || n.startsWith('smitten'))).toEqual([]);
  });

  it('nothing falls during the grace, however low the moods are (old saves)', () => {
    const s = pressed();
    s.grace = s.tick + TICKS_PER_MONTH * 12;
    const f = farm(s);
    f.food = CART_LOAD;
    for (let m = 0; m < 6; m++) {
      hold(s, 'ataegina', 0, m + 3);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(f.food).toBe(CART_LOAD);
    expect(s.news).toEqual([]);
  });

  it('after the grace, a god that has been at the bottom all along warns in the first pressed month and strikes no sooner than WRATH_MONTHS later', () => {
    const s = pressed();
    s.grace = s.tick + TICKS_PER_MONTH * 2;
    const f = farm(s);
    f.food = CART_LOAD;
    const months: string[][] = [];
    for (let m = 0; m < 6; m++) {
      hold(s, 'ataegina', 0, m === 0 ? 5 : s.gods.ataegina.low);
      s.tick += TICKS_PER_MONTH;
      const before = s.news.length;
      stepGods(s);
      months.push(s.news.slice(before));
    }
    const warnedAt = months.findIndex((n) => n.includes('angry:ataegina'));
    const struckAt = months.findIndex((n) => n.includes('smitten:ataegina'));
    expect(warnedAt).toBeGreaterThanOrEqual(0);
    expect(struckAt - warnedAt).toBeGreaterThanOrEqual(WRATH_MONTHS - 1);
    expect(struckAt).toBeGreaterThan(warnedAt);
    expect(months[warnedAt]).not.toContain('smitten:ataegina');
  });

  it('wrath does not fall again the next month: three more months must pass', () => {
    const s = pressed();
    const f = farm(s);
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'ataegina', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(s.news.filter((n) => n === 'smitten:ataegina')).toHaveLength(1);
    f.food = CART_LOAD;
    f.blight = 0;
    s.gods.ataegina.mood = 0;
    s.gods.ataegina.glow = 0;
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(f.food).toBe(CART_LOAD);
  });

  it('Nabia\'s wrath stops a fishery for three months when no ship is at sea', () => {
    const s = pressed();
    const f = farm(s);
    // a fishery needs water: use the valley's river bank
    let spot: { x: number; y: number } | null = null;
    for (let y = 0; y < MAP_SIZE - 2 && !spot; y++) for (let x = 0; x < MAP_SIZE - 2 && !spot; x++) if (canPlace(s, 'fishery', x, y) === null) spot = { x, y };
    place(s, 'fishery', spot!.x, spot!.y);
    const fish = buildingAt(s, spot!.x, spot!.y)!;
    fish.staffed = true;
    fish.food = 50;
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'nabia', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(fish.blight).toBeGreaterThan(s.tick);
    expect(fish.food).toBe(0);
    expect(f.blight).toBeUndefined();
  });

  it('Bandua\'s wrath makes a gate fall to raiders faster for a year, and then not', () => {
    const s = pressed();
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'bandua', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(s.gods.bandua.until).toBe(s.tick + YEAR);
    expect(breachTicks(s)).toBeLessThan(BREACH_TICKS);
    s.tick += YEAR + 1;
    expect(breachTicks(s)).toBe(BREACH_TICKS);
  });

  it('Endovelicus\'s wrath strikes only houses that can fall sick', () => {
    const s = pressed();
    const hs = s.buildings.filter((b) => b.kind === 'house');
    for (const h of hs) {
      h.health = SHRINE_TICKS;
      h.level = 2;
    }
    hs[3].level = 3;
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'endovelicus', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(hs.filter((h) => h.health === 0)).toEqual([hs[3]]);
    expect(hs[3].sick?.risk).toBe(100);
    expect(hs.filter((h) => h !== hs[3] && h.sick)).toEqual([]);
  });

  it('Endovelicus\'s wrath is spent on nothing when no house is grand enough', () => {
    const s = pressed();
    const hs = s.buildings.filter((b) => b.kind === 'house');
    for (const h of hs) {
      h.health = SHRINE_TICKS;
      h.level = 2;
    }
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'endovelicus', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(hs.every((h) => h.health === SHRINE_TICKS && !h.sick)).toBe(true);
  });

  it('Endovelicus\'s wrath takes the healing from one house', () => {
    const s = pressed();
    const hs = s.buildings.filter((b) => b.kind === 'house');
    for (const h of hs) h.health = SHRINE_TICKS;
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'endovelicus', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(hs.filter((h) => h.health === 0)).toHaveLength(1);
    expect(s.news).toContain('smitten:endovelicus');
  });

  it('no wrath, no news and no blight when there is nothing for the god to strike', () => {
    const s = pressed();
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'ataegina', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(s.news).not.toContain('smitten:ataegina');
  });
});


describe('a pleased god gives a blessing at most once a year (G-3)', () => {
  it('Ataegina brings every crop on a stage', () => {
    const s = pressed();
    const a = farm(s);
    const b = farm(s, 'olivegrove');
    a.food = 0;
    b.food = 0;
    hold(s, 'ataegina', BLESS_AT);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(cropStage(a)).toBe(1);
    expect(cropStage(b)).toBe(1);
    expect(s.news).toContain('blessed:ataegina');
  });

  it('only once in a year, then again the year after', () => {
    const s = pressed();
    const a = farm(s);
    a.food = 0;
    hold(s, 'ataegina', 90);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    a.food = 0;
    hold(s, 'ataegina', 90);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(a.food).toBe(0);
    expect(s.news.filter((n) => n === 'blessed:ataegina')).toHaveLength(1);
    s.tick += BLESSING_GAP;
    hold(s, 'ataegina', 90);
    stepGods(s);
    expect(s.news.filter((n) => n === 'blessed:ataegina')).toHaveLength(2);
  });

  it('Nabia fills every fishery', () => {
    const s = pressed();
    let spot: { x: number; y: number } | null = null;
    for (let y = 0; y < MAP_SIZE - 2 && !spot; y++) for (let x = 0; x < MAP_SIZE - 2 && !spot; x++) if (canPlace(s, 'fishery', x, y) === null) spot = { x, y };
    place(s, 'fishery', spot!.x, spot!.y);
    const fish = buildingAt(s, spot!.x, spot!.y)!;
    fish.staffed = true;
    fish.food = 3;
    hold(s, 'nabia', 85);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(fish.food).toBe(CART_LOAD);
  });

  it('Bandua halves the next band of raiders, and only that one', () => {
    const s = pressed();
    hold(s, 'bandua', 85);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(s.gods.bandua.ward).toBe(true);
    s.nextRaid = s.tick;
    stepStaffing(s);
    run(s, 1);
    const first = s.raiders.length;
    expect(s.gods.bandua.ward).toBe(false);
    expect(first).toBeGreaterThan(0);
    const normal = Math.max(1, Math.round(Math.min(10, 3 + 0) * 1)); // difficulty normal, no raids before
    expect(first).toBe(Math.max(1, Math.round(normal / 2)));
  });

  it('Endovelicus makes every lived-in house well again', () => {
    const s = pressed();
    const hs = s.buildings.filter((b) => b.kind === 'house');
    for (const h of hs) h.health = 0;
    hold(s, 'endovelicus', 85);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    for (const h of hs) expect(h.health).toBe(SHRINE_TICKS);
  });

  it('is not given in a small town or during the grace', () => {
    const s = pressed();
    for (const h of s.buildings.filter((b) => b.kind === 'house')) h.pop = 10;
    hold(s, 'endovelicus', 95);
    s.tick += TICKS_PER_MONTH;
    stepGods(s);
    expect(s.news).toEqual([]);
    const t = pressed();
    t.grace = t.tick + 1e6;
    hold(t, 'endovelicus', 95);
    t.tick += TICKS_PER_MONTH;
    stepGods(t);
    expect(t.news).toEqual([]);
  });
});

describe('Nabia turns a ship back', () => {
  it('a ship still on its way in is sent home, and no fishery is touched', () => {
    const s = town();
    for (let x = 0; x < MAP_SIZE; x++) {
      for (const y of [25, 26]) s.tiles[idx(x, y)] = T.water;
      for (const y of [27, 28, 29]) s.tiles[idx(x, y)] = T.grass;
    }
    s.funds = 1e6;
    settled(s, 14, 7);
    const dock = beside(s, 'dock', 8);
    s.routes = ['olisipo'];
    stepStaffing(s);
    run(s, SHIP_INTERVAL * 2, () => s.ships.length > 0);
    const ship = s.ships[0];
    expect(ship.returning).toBe(false);
    s.grace = 0;
    s.tick = Math.ceil(s.tick / TICKS_PER_MONTH) * TICKS_PER_MONTH;
    for (const g of GODS) s.gods[g].lastFestival = s.tick;
    for (let m = 0; m < WRATH_MONTHS; m++) {
      hold(s, 'nabia', 0, m);
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    expect(ship.returning).toBe(true);
    expect(s.news).toContain('smitten:nabia');
    expect(dock.blight).toBeUndefined();
  });
});
