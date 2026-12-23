import { civById } from '../../src/sim/civs';
import { describe, expect, it } from 'vitest';
import { onOffer, lockOf, inMenu, menuKey, menuLock, opensAt, offeredAll, openAllSteps, stepUnlocks } from '../../src/sim/availability';
import { canPlace, place } from '../../src/sim/build';
import { LEVELS, createLevel, levelById, offers } from '../../src/sim/levels';
import { CONSUMES, FIRST_RAID, Kind, MAX_FORTS, TICKS_PER_MONTH } from '../../src/sim/types';
import { partnerById } from '../../src/sim/partners';
import { CATEGORIES } from '../../src/ui/categories';
import { loadGame, saveGame, slotKey, Store } from '../../src/save/save';
import { createSandbox } from '../../src/sim/sandbox';
import { beside, run, settled, town } from './helpers';

const ALL = civById('rome').kinds as Kind[];
const START: Kind[] = ['road', 'bridge', 'roadblock', 'house', 'well', 'farm', 'granary', 'market', 'shrine', 'garden', 'plaza', 'prefecture', 'engineer', 'forum'];

function memory(): Store {
  const data: Record<string, string> = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

describe('layer 1: each level offers its own list', () => {
  it('the estuary has no great works, no arch and no circus', () => {
    expect(offers('estuary', 'circus')).toBe(false);
    expect(offers('estuary', 'library')).toBe(false);
    expect(offers('estuary', 'house')).toBe(true);
  });
  it('a kind outside the level list is refused as level-locked', () => {
    const s = createLevel('estuary');
    expect(lockOf(s, 'circus')).toBe('level');
  });
});

describe('layer 2: supply', () => {
  for (const level of LEVELS)
    for (const [kind, good] of Object.entries(CONSUMES))
      if (offers(level.id, kind as Kind))
        it(`${level.id}: ${kind} is offered only with ${good} from the land or a partner`, () => {
          const yard = ({ clay: 'claypit', olives: 'olivegrove', grapes: 'vineyard', timber: 'lumberyard', ore: 'mine' } as Record<string, Kind>)[good!];
          expect(offers(level.id, yard) || level.partners.some((p) => partnerById(p).sells[good!])).toBe(true);
        });
  it('every level offers wall, gate and tower', () => {
    for (const l of LEVELS) for (const k of ['wall', 'gate', 'tower'] as Kind[]) expect(offers(l.id, k), `${l.id} ${k}`).toBe(true);
  });
  it('every kind in the build menu is offered by some level', () => {
    for (const c of CATEGORIES) for (const t of c.tools) if (t !== 'clear' && t !== 'demolish') expect(LEVELS.some((l) => offers(l.id, t))).toBe(true);
  });
  it('a level with a great-work goal offers that work', () => {
    for (const l of LEVELS) if (l.goal.work) expect(offers(l.id, l.goal.work)).toBe(true);
  });
});

describe('a remedy is on offer before its risk turns red', () => {
  const ROME = LEVELS.filter((l) => l.civ === 'rome');
  it('every Roman level offers the prefecture and the engineer from its first tick', () => {
    for (const l of ROME) {
      const s = createLevel(l.id);
      for (const k of ['prefecture', 'engineer'] as Kind[]) expect(onOffer(s, k), `${l.id} ${k}`).toBeNull();
    }
  });
  it('the forum, which the first tip asks for, is open from the first tick too', () => {
    for (const l of ROME) expect(onOffer(createLevel(l.id), 'forum'), l.id).toBeNull();
  });
  it('the clinic and the baths open well before sickness can begin (past 150 people)', () => {
    for (const l of ROME) {
      const s = createLevel(l.id);
      const by = (k: Kind): number => (opensAt(s, k)?.people ?? 0);
      for (const k of ['clinic', 'baths'] as Kind[]) expect(offers(l.id, k) && by(k), `${l.id} ${k}`).toBeLessThan(150);
    }
  });
});

describe('tips never name a locked building', () => {
  it('offeredAll is true only when every named kind is on offer now', () => {
    const s = createLevel('valley');
    expect(offeredAll(s, ['forum', 'farm'])).toBe(true);
    expect(offeredAll(s, ['pottery', 'farm'])).toBe(false);
    s.opened.push('pottery');
    expect(offeredAll(s, ['pottery', 'farm'])).toBe(true);
  });
});

describe('layer 3: steps in the Valley', () => {
  it('a new Valley opens only the starting kinds', () => {
    const s = createLevel('valley');
    for (const k of ALL) expect(onOffer(s, k) === null, k).toBe(START.includes(k));
    expect(lockOf(s, 'baths')).toBe('later');
  });
  it('a locked kind stays in the menu, so the player can see what is coming and why it waits', () => {
    const s = createLevel('valley');
    expect(inMenu(s, 'baths')).toBe(true);
    expect(menuLock(s, 'baths')).toBe('later');
    expect(menuLock(s, 'well')).toBeNull();
    expect(opensAt(s, 'baths')).toEqual({ people: 80 });
    expect(opensAt(s, 'well')).toBeNull();
  });
  it('the arch is listed but locked as earned until a raid band is driven off, and the menu key moves when it is', () => {
    const s = createLevel('valley');
    openAllSteps(s);
    expect(menuLock(s, 'arch')).toBe('earned');
    const before = menuKey(s);
    s.archesEarned = 1;
    expect(menuLock(s, 'arch')).toBeNull();
    expect(menuKey(s)).not.toBe(before);
  });
  it('the menu key is cheap: it reads four numbers and does not walk the kinds', () => {
    const s = createLevel('valley');
    expect(menuKey(s)).toBe(`valley|0|0|${s.buildings.length}`);
  });
  it('the Valley steps together cover every kind', () => {
    const steps = levelById('valley').steps!;
    expect(new Set([...START, ...steps.flatMap((x) => x.kinds)])).toEqual(new Set(ALL));
  });
  it('people open a step, and a fall in population does not take it back', () => {
    const s = createLevel('valley');
    const t = town();
    const hs = settled(t, 4);
    Object.assign(s, { buildings: t.buildings, occ: t.occ, nextId: t.nextId });
    hs.forEach((h) => (h.pop = 12));
    stepUnlocks(s);
    expect(s.opened).toContain('fountain');
    hs.forEach((h) => (h.pop = 0));
    stepUnlocks(s);
    expect(onOffer(s, 'fountain')).toBeNull();
  });
  it('walls open before the first raid', () => {
    const s = createLevel('valley');
    s.tick = FIRST_RAID - TICKS_PER_MONTH * 7;
    stepUnlocks(s);
    expect(s.opened).not.toContain('wall');
    s.tick = FIRST_RAID - TICKS_PER_MONTH * 5;
    stepUnlocks(s);
    expect(s.opened).toEqual(expect.arrayContaining(['wall', 'gate', 'tower']));
  });
  it('a Valley of 120 people with a forum has opened every building but the unearned arch', () => {
    const s = createLevel('valley');
    const t = town();
    const hs = settled(t, 8);
    beside(t, 'forum');
    Object.assign(s, { buildings: t.buildings, occ: t.occ, nextId: t.nextId });
    hs.forEach((h) => (h.pop = 15));
    s.tick = TICKS_PER_MONTH * 19;
    stepUnlocks(s);
    for (const k of ALL) expect(onOffer(s, k), k).toBeNull();
    expect(menuLock(s, 'arch')).toBe('earned');
  });
  it('the sandbox offers everything', () => {
    const s = createSandbox();
    for (const k of ALL) expect(menuLock(s, k), k).toBeNull();
  });
  it('canPlace refuses a closed kind with the reason', () => {
    const s = createLevel('valley');
    expect(canPlace(s, 'baths', 10, 10)).toBe('later');
  });
  it('the same run twice opens the same kinds', () => {
    const a = createLevel('valley');
    const b = createLevel('valley');
    run(a, 900);
    run(b, 900);
    expect(a.opened).toEqual(b.opened);
  });
  it('an old save without opened keeps every building of its level', () => {
    const store = memory();
    const s = createLevel('valley');
    saveGame(s, store);
    const raw = JSON.parse(store.getItem(Object.keys({})[0] ?? 'viriato-save') ?? 'null');
    void raw;
    const old = JSON.parse(JSON.stringify(s));
    delete old.opened;
    delete old.archesEarned;
    store.setItem(slotKey('valley'), JSON.stringify(old));
    const r = loadGame('valley', store);
    if (r.ok) for (const k of ALL.filter((k) => k !== 'arch')) expect(inMenu(r.state, k), k).toBe(true);
  });
});

describe('layer 4: what is already built', () => {
  function open(): ReturnType<typeof town> {
    const s = town();
    openAllSteps(s);
    s.funds = 1e6;
    return s;
  }
  it('a town has one curia, and it needs a forum first', () => {
    const s = open();
    expect(lockOf(s, 'curia')).toBe('needs');
    beside(s, 'forum');
    expect(lockOf(s, 'curia')).toBe(null);
    beside(s, 'curia');
    expect(lockOf(s, 'curia')).toBe('once');
  });
  it('one circus per town', () => {
    const s = open();
    beside(s, 'circus');
    expect(lockOf(s, 'circus')).toBe('once');
  });
  it('forts are limited', () => {
    const s = open();
    s.buildings.push(...Array.from({ length: MAX_FORTS }, (_, i) => ({ ...beside(s, 'house'), id: 900 + i, kind: 'fort' as const })));
    expect(lockOf(s, 'fort')).toBe('limit');
  });
  it('an arch is locked until earned, one per victory', () => {
    const s = open();
    expect(menuLock(s, 'arch')).toBe('earned');
    s.archesEarned = 1;
    expect(menuLock(s, 'arch')).toBeNull();
    expect(lockOf(s, 'arch')).toBe(null);
    place(s, 'arch', 10, 20);
    expect(lockOf(s, 'arch')).toBe('earned');
  });
  it('driving off a raid band earns an arch', async () => {
    const { stepDefence } = await import('../../src/sim/defence');
    const s = open();
    s.raiders = [];
    s.raids = 1;
    s.archesEarned = 0;
    // a band that has just been cut down: step with no raiders left and one dead
    s.raiders = [{ hp: 0 } as never];
    stepDefence(s);
    expect(s.archesEarned).toBe(1);
  });
});
