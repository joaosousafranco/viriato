import { describe, expect, it } from 'vitest';
import { nextBand } from '../src/sim/defence';
import { muster } from '../src/sim/troops';
import { raidTip } from '../src/ui/raidwarn';
import { textOf } from '../src/ui/strings';
import { beside, settled, town } from './sim/helpers';

function war() {
  const s = town();
  settled(s, 8, 14);
  s.level = 'bracara';
  // the first raid whose band has both archers and riders
  for (s.raids = 0; s.raids < 60; s.raids++) if (nextBand(s).bow && nextBand(s).horse) break;
  return s;
}

describe('the warning names the mix and the answer', () => {
  it('says who is coming and which orders answer them, before the band arrives', () => {
    const s = war();
    const fort = beside(s, 'fort', 8);
    fort.staffed = true;
    fort.workers = 8;
    muster(s);
    expect(raidTip(s, true)).toMatch(/Archers and riders.*Shields.*Spears/);
  });
  it('names the fort where there are no soldiers to order', () => {
    expect(raidTip(war(), true)).toMatch(/a fort/i);
  });
  it('says nothing more of a band on foot', () => {
    const s = war();
    s.raids = 0;
    expect(raidTip(s, true)).not.toMatch(/Archers|Riders/);
  });
  it('gives each civilization its own names for the orders', () => {
    expect(textOf('norse').orders.shields).toBe('Shield wall');
    expect(textOf('norse').orders.spears).toBe('Spear hedge');
    expect(textOf('rome').orders.shields).toBe('Shields');
  });
});
