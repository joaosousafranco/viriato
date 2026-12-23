import { describe, expect, it } from 'vitest';
import { createLevel } from '../src/sim/levels';
import { TICKS_PER_MONTH } from '../src/sim/types';
import { S, placeText } from '../src/ui/strings';

describe('the words about a shut route', () => {
  it('say when the town will trade again, in months', () => {
    expect(S.voyage.reopens(placeText('hedeby_p').name, 20)).toBe('Hedeby will trade again in 20 months.');
    expect(S.voyage.reopens('Hedeby', 1)).toBe('Hedeby will trade again in 1 month.');
  });
  it('a Norse town that has raided carries a feud and a shut route', () => {
    const s = createLevel('fjord');
    s.feud = 2;
    s.closed.hedeby_p = s.tick + TICKS_PER_MONTH * 6;
    expect(S.voyage.feud(s.feud)).toContain('Feud 2');
  });
});

import { openRoute, partnersOf } from '../src/sim/trade';
import { routeStanding } from '../src/ui/worldmap';
import { labourLine } from '../src/ui/advisor';

describe('a partner shut by a raid, whether or not its route was open', () => {
  const feuding = () => {
    const s = createLevel('fjord');
    const id = partnersOf(s).find((p) => !s.routes.includes(p.id))!.id;
    s.funds = 99999;
    s.closed[id] = s.tick + TICKS_PER_MONTH * 24;
    return { s, id };
  };
  it('refuses a new route and keeps the fee', () => {
    const { s, id } = feuding();
    const funds = s.funds;
    expect(openRoute(s, id)).toBe(false);
    expect(s.routes).not.toContain(id);
    expect(s.funds).toBe(funds);
  });
  it('is shown as shut on the map, with no offer to open it', () => {
    const { s, id } = feuding();
    expect(routeStanding(s, id)).toBe('shut');
    s.closed[id] = s.tick - 1;
    expect(routeStanding(s, id)).toBe('offer');
    s.routes.push(id);
    expect(routeStanding(s, id)).toBe('open');
    s.closed[id] = s.tick + 5;
    expect(routeStanding(s, id)).toBe('shut');
  });
});

describe('the advisor\'s labour line', () => {
  it('uses the civilization\'s own word for the town', () => {
    expect(labourLine('norse', { food: 3, industry: 0, city: 15, trade: 0, defence: 0 })).toBe('Food 3, Steading 15');
    expect(labourLine('rome', { food: 3, industry: 0, city: 15, trade: 0, defence: 0 })).toBe('Food 3, City 15');
  });
});
