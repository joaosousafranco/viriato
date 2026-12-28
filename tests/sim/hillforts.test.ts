import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { nextBand } from '../../src/sim/defence';
import { HILLFORTS, MIN_STORM_MEN, canPact, canStorm, pact, stepHillforts, storm, stormChance } from '../../src/sim/hillforts';
import { LEVELS, levelById, offers } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { createSandbox } from '../../src/sim/sandbox';
import { step } from '../../src/sim/step';
import { muster, stepTroops, troopOf } from '../../src/sim/troops';
import { CONSUMES, GameState, Good, KINDS, Kind, PRODUCES, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, settled, town } from './helpers';

describe('marching off', () => {
  it('drops the orders a man had in the fight', () => {
    const { s, fort, id, t } = war();
    t.men[0].post = 100;
    t.men[1].foe = 5;
    expect(storm(s, fort.id, id)).toBe(true);
    expect(t.men.filter((m) => m.post !== undefined || m.foe !== undefined)).toEqual([]);
  });
});

const HAS = ['mountain', 'mirobriga', 'vipasca', 'aeminium', 'bracara', 'emerita'] as const;

function war(men = 10) {
  const s = town();
  s.level = 'bracara';
  settled(s, 8, 14);
  const store = beside(s, 'warehouse', 20);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = men;
  muster(s);
  const id = levelById('bracara').hillforts![1];
  return { s, fort, store, id, t: troopOf(s, fort.id)! };
}

/** Let time run to the campaign's end. */
function march(s: GameState): void {
  s.tick = s.campaigns[0].back;
  stepHillforts(s);
}

const reload = (s: GameState): GameState => {
  const box = new Map<string, string>();
  const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as Store;
  saveGame(s, store);
  const r = loadGame(s.level, store);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

describe('the hillforts of Lusitania', () => {
  it('stand two to a level, on six levels, with goods the town can get', () => {
    for (const l of LEVELS) expect(l.hillforts?.length ?? 0, l.id).toBe((HAS as readonly string[]).includes(l.id) ? 2 : 0);
    for (const id of HAS)
      for (const h of levelById(id).hillforts!) {
        const f = HILLFORTS[h];
        expect(f.guard).toBeGreaterThanOrEqual(6);
        expect(f.guard).toBeLessThanOrEqual(14);
        expect(f.months).toBeGreaterThanOrEqual(2);
        expect(f.months).toBeLessThanOrEqual(4);
        const made = (Object.keys(KINDS) as Kind[]).some((k) => PRODUCES[k] === f.wants && offers(id, k) && (!CONSUMES[k] || offers(id, k)));
        const bought = levelById(id).partners.some((p) => partnerById(p).sells[f.wants as Good]);
        expect(made || bought, `${id}: ${h} wants ${f.wants}`).toBe(true);
      }
  });

  it('joins by a pact for its goods, shrinks every band by a man and sends a gift each year', () => {
    const { s, store, id } = war();
    const f = HILLFORTS[id];
    expect(canPact(s, id)).toBe('goods');
    store.goods[f.wants] = f.amount + 4;
    const before = nextBand(s).n;
    expect(pact(s, id)).toBe(true);
    expect(store.goods[f.wants]).toBe(4);
    expect(s.hillforts[id]).toEqual({ stance: 'ally', since: s.tick });
    expect(nextBand(s).n).toBe(before - 1);
    expect(canPact(s, id)).toBe('known');
    const had = store.goods[f.gives] ?? 0;
    s.tick += TICKS_PER_MONTH * 12;
    stepHillforts(s);
    expect((store.goods[f.gives] ?? 0) - had).toBe(f.yearly);
  });

  it('says so when an ally’s gift finds no room, and only then', () => {
    const { s, store, id } = war();
    const f = HILLFORTS[id];
    s.hillforts[id] = { stance: 'ally', since: 0 };
    s.tick = TICKS_PER_MONTH * 12;
    stepHillforts(s);
    expect(s.news).toEqual([]);
    store.goods = { [f.gives]: 1e6 };
    s.tick += TICKS_PER_MONTH * 12;
    stepHillforts(s);
    expect(s.news).toEqual([`giftLost:${id}`]);
    s.news = [];
    s.buildings = s.buildings.filter((b) => b.id !== store.id);
    s.tick += TICKS_PER_MONTH * 12;
    stepHillforts(s);
    expect(s.news).toEqual([`giftLost:${id}`]);
  });

  it('never shrinks a band below one man', () => {
    const { s } = war();
    s.gods.bandua.ward = true;
    s.difficulty = 'gentle';
    for (const h of levelById('bracara').hillforts!) s.hillforts[h] = { stance: 'ally', since: 0 };
    expect(nextBand(s).n).toBeGreaterThanOrEqual(1);
  });

  it('is stormed by a cohort that is away for months, not fighting, healing or replaced', () => {
    const { s, fort, id, t } = war(10);
    expect(canStorm(s, fort.id, id)).toBeNull();
    expect(storm(s, fort.id, id)).toBe(true);
    expect(t.men.every((m) => m.state === 'away')).toBe(true);
    expect(s.campaigns[0]).toMatchObject({ fort: fort.id, to: id, men: 10, sailed: s.tick, back: s.tick + HILLFORTS[id].months * TICKS_PER_MONTH });
    t.men[0].hp = 5;
    s.tick = TICKS_PER_MONTH * 3;
    stepTroops(s);
    expect(t.men).toHaveLength(10);
    expect(t.men[0].hp).toBe(5);
    expect(canStorm(s, fort.id, levelById('bracara').hillforts![0])).toBe('away');
  });

  it('costs a town nothing over ten years: with two allies no more buildings are lost than without', () => {
    const lost = (allies: boolean): number => {
      const s = createSandbox();
      s.level = 'bracara';
      s.wonOnce = true;
      if (allies) for (const h of levelById('bracara').hillforts!) s.hillforts[h] = { stance: 'ally', since: 0 };
      for (let i = 0; i < TICKS_PER_MONTH * 12 * 10; i++) step(s);
      return s.ruins.length;
    };
    expect(lost(true)).toBeLessThanOrEqual(lost(false));
  }, 120_000);

  it('counts the chance from the men against the garrison', () => {
    expect(stormChance(8, 8)).toBe(0.5);
    expect(stormChance(12, 8)).toBeCloseTo(0.7);
    expect(stormChance(6, 14)).toBeCloseTo(0.1);
    expect(stormChance(30, 6)).toBe(0.9);
  });

  it('is held after a win, at a fifth of the men and a point of feud, and pays sixty a year', () => {
    const { s, fort, id, t } = war(10);
    storm(s, fort.id, id);
    s.campaigns[0].won = true;
    s.campaigns[0].fell = 2;
    march(s);
    expect(t.men).toHaveLength(8);
    expect(t.men.every((m) => m.state === 'home')).toBe(true);
    expect(s.hillforts[id]?.stance).toBe('held');
    expect(s.feud).toBe(1);
    expect(s.campaigns).toEqual([]);
    expect(s.news).toContain(`hillfort:won:${id}`);
    const funds = s.funds;
    s.tick = TICKS_PER_MONTH * 24;
    s.hillforts[id]!.since = TICKS_PER_MONTH * 12;
    stepHillforts(s);
    expect(s.funds).toBe(funds + 60);
  });

  it('costs half the men and changes nothing else after a loss', () => {
    const { s, fort, id, t } = war(10);
    storm(s, fort.id, id);
    s.campaigns[0].won = false;
    s.campaigns[0].fell = 5;
    march(s);
    expect(t.men).toHaveLength(5);
    expect(s.hillforts[id]).toBeUndefined();
    expect(s.feud).toBe(0);
  });

  it('decides the outcome as it sets out, the same way every time', () => {
    const roll = () => {
      const { s, fort, id } = war(10);
      storm(s, fort.id, id);
      return [s.campaigns[0].won, s.campaigns[0].fell];
    };
    expect(roll()).toEqual(roll());
    const [won, fell] = roll();
    expect(fell).toBe(won ? 2 : 5);
  });

  it('refuses too few men, an unmanned fort and a hillfort already marched on or joined', () => {
    const few = war(MIN_STORM_MEN - 1);
    expect(canStorm(few.s, few.fort.id, few.id)).toBe('men');
    few.fort.staffed = false;
    expect(canStorm(few.s, few.fort.id, few.id)).toBe('unmanned');
    const done = war(10);
    done.s.hillforts[done.id] = { stance: 'ally', since: 0 };
    expect(canStorm(done.s, done.fort.id, done.id)).toBe('known');
  });

  it('sends the survivors to another fort when theirs is gone while they are away', () => {
    const { s, fort, id } = war(10);
    const other = beside(s, 'fort', 26);
    other.staffed = true;
    other.workers = 6;
    muster(s);
    storm(s, fort.id, id);
    s.buildings = s.buildings.filter((b) => b.id !== fort.id);
    s.tick++;
    stepTroops(s);
    const heir = troopOf(s, other.id)!;
    expect(heir.men.filter((m) => m.state === 'away')).toHaveLength(10);
    expect(s.campaigns[0].fort).toBe(other.id);
  });

  it('brings home a soldier saved as away with no campaign, and drops a campaign on nowhere', () => {
    const { s, fort, id } = war(10);
    storm(s, fort.id, id);
    s.troops[0].men.push({ x: fort.x + 1, y: fort.y + 1, hp: 20, path: [], state: 'away' });
    const back = reload(s);
    expect(back.troops[0].men.filter((m) => m.state === 'away')).toHaveLength(10);
    expect(back.troops[0].men.filter((m) => m.state === 'home')).toHaveLength(1);
    for (const to of ['constructor', 'toString', 'atlantis']) {
      s.campaigns[0].to = to as typeof id;
      const mended = reload(s);
      expect(mended.campaigns, to).toEqual([]);
      expect(mended.troops[0].men.every((m) => m.state === 'home'), to).toBe(true);
    }
  });

  it('loads a damaged save whose cohort has no list of men, and the fort musters a new one', () => {
    for (const broken of [{ men: undefined }, null]) {
      const { s, fort } = war(10);
      s.troops = [(broken && { ...s.troops[0], ...broken }) as unknown as GameState['troops'][number]];
      s.raiders = [null as unknown as GameState['raiders'][number]];
      const back = reload(s);
      expect(back.troops).toEqual([]);
      expect(back.raiders).toEqual([]);
      muster(back);
      expect(troopOf(back, fort.id)!.men).toHaveLength(10);
    }
  });

  it('keeps a campaign through a save, and loads a save from before hillforts', () => {
    const { s, fort, id } = war(10);
    storm(s, fort.id, id);
    const back = reload(s);
    expect(back.campaigns).toEqual(s.campaigns);
    expect(back.troops[0].men[0].state).toBe('away');
    delete (s as { campaigns?: unknown }).campaigns;
    delete (s as { hillforts?: unknown }).hillforts;
    s.troops = [];
    const old = reload(s);
    expect(old.campaigns).toEqual([]);
    expect(old.hillforts).toEqual({});
  });
});
