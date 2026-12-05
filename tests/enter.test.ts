import { describe, expect, it } from 'vitest';
import { place, buildingAt } from '../src/sim/build';
import { createLevel1 } from '../src/sim/level1';
import { Building, KINDS, Kind } from '../src/sim/types';
import { enterable, interiorOf, nearestOpen } from '../src/ui/enter';

function building(kind: Kind, over: Partial<Building> = {}): Building {
  const s = createLevel1();
  place(s, kind, 10, 25);
  return Object.assign(buildingAt(s, 10, 25)!, over);
}

describe('stepping inside buildings', () => {
  it('opens a crewed building only while somebody works there', () => {
    expect(enterable(building('baths', { workers: 0 }))).toBe('closed');
    expect(enterable(building('baths', { workers: 1 }))).toBe('open');
    expect(enterable(building('theatre', { workers: 6 }))).toBe('open');
  });
  it('opens a house only while somebody lives there', () => {
    expect(enterable(building('house', { pop: 0, level: 0 }))).toBe('closed');
    expect(enterable(building('house', { pop: 4, level: 1 }))).toBe('open');
  });
  it('offers nothing for things with no crew that are not houses', () => {
    for (const kind of ['well', 'garden', 'fountain', 'statue', 'plaza'] as Kind[]) expect(enterable(building(kind))).toBe('none');
    // even if the numbers say otherwise
    expect(enterable(building('well', { workers: 3, pop: 3 }))).toBe('none');
    expect(enterable({ ...building('well'), kind: 'road' })).toBe('none');
    expect(enterable({ ...building('well'), kind: 'not-a-kind' as Kind, workers: 2 })).toBe('none');
  });
  it('gives the showpiece buildings their own interior', () => {
    expect(interiorOf('baths')).toBe('baths');
    expect(interiorOf('theatre')).toBe('theatre');
    expect(interiorOf('amphitheatre')).toBe('amphitheatre');
    expect(interiorOf('temple')).toBe('temple');
    expect(interiorOf('shrine')).toBe('shrine');
    expect(interiorOf('library')).toBe('library');
    expect(interiorOf('school')).toBe('school');
    expect(interiorOf('clinic')).toBe('clinic');
    expect(interiorOf('barber')).toBe('barber');
    expect(interiorOf('market')).toBe('market');
    expect(interiorOf('house')).toBe('house');
  });
  it('groups stores, offices, workshops and farm buildings', () => {
    expect(interiorOf('granary')).toBe('store');
    expect(interiorOf('warehouse' as Kind)).toBe('store');
    for (const k of ['forum', 'curia', 'prefecture', 'tradepost', 'engineer']) expect(interiorOf(k as Kind)).toBe('office');
    for (const k of ['pottery', 'oilpress', 'winery', 'carpenter', 'smithy']) expect(interiorOf(k as Kind)).toBe('workshop');
    for (const k of ['farm', 'orchard', 'pigfarm', 'fishery', 'olivegrove', 'vineyard', 'claypit', 'lumberyard', 'mine', 'circus', 'fort', 'tower']) expect(interiorOf(k as Kind)).toBe('barn');
  });
  it('falls back to a plain work room for kinds it has never heard of', () => {
    expect(interiorOf('glassworks' as Kind)).toBe('workshop');
    expect(interiorOf('' as Kind)).toBe('workshop');
  });
  it('has an interior for every kind in the game', () => {
    for (const k of Object.keys(KINDS) as Kind[]) expect(typeof interiorOf(k)).toBe('string');
  });
  it('finds the open building the street walker is standing beside', () => {
    const s = createLevel1();
    place(s, 'baths', 10, 25); // covers 10..12 x 25..27
    place(s, 'granary', 20, 25);
    const baths = buildingAt(s, 10, 25)!;
    const granary = buildingAt(s, 20, 25)!;
    baths.workers = 2;
    granary.workers = 0;
    expect(nearestOpen(s, 9.2, 26)?.id).toBe(baths.id);
    expect(nearestOpen(s, 7, 26)).toBeNull(); // too far
    expect(nearestOpen(s, 19.5, 26)).toBeNull(); // closed: no prompt
    granary.workers = 1;
    expect(nearestOpen(s, 19.5, 26)?.id).toBe(granary.id);
  });
  it('prefers the nearer of two open buildings', () => {
    const s = createLevel1();
    place(s, 'clinic', 10, 25);
    place(s, 'barber', 12, 25);
    buildingAt(s, 10, 25)!.workers = 1;
    buildingAt(s, 12, 25)!.workers = 1;
    expect(nearestOpen(s, 11.2, 26.3)?.kind).toBe('clinic');
    expect(nearestOpen(s, 11.9, 26.3)?.kind).toBe('barber');
  });
});
