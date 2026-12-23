import { describe, expect, it } from 'vitest';
import { BIOMES, biomeOf, marsh, meadow, roadStyleOf, type BiomeId } from '../../src/render/biome';
import { LEVELS, levelById } from '../../src/sim/levels';

const HEX = /^#[0-9a-f]{6}$/i;
const of = (id: string): BiomeId => biomeOf(levelById(id as never)).id;
const hexes = (o: object): string[] => Object.values(o).filter((v) => typeof v === 'string' && v.startsWith('#'));

describe('biome table', () => {
  it('gives every level a complete biome with valid colours', () => {
    for (const l of LEVELS) {
      const b = biomeOf(l);
      for (const c of [...hexes(b.ground), ...hexes(b.sky), ...hexes(b.sun), ...hexes(b.hemi), ...hexes(b.water), b.tuft, b.rock]) expect(c, `${l.id} ${c}`).toMatch(HEX);
      expect(Object.values(b.trees).reduce((a, n) => a + (n ?? 0), 0)).toBeGreaterThan(0);
      expect(b.exposure).toBeGreaterThan(0);
      expect(b.sun.elevation).toBeGreaterThan(0);
    }
  });

  it('puts each level on its land', () => {
    for (const id of ['valley', 'plain', 'emerita', 'tagus', 'qabtil']) expect(of(id), id).toBe('iberian');
    expect(of('bracara')).toBe('atlantic');
    for (const l of LEVELS.filter((l) => l.civ === 'italia')) expect(of(l.id), l.id).toBe('italic');
    for (const id of ['fjord', 'kaupang', 'birka']) expect(of(id), id).toBe('nordic');
    for (const id of ['ribe', 'hedeby', 'dyflin', 'jorvik']) expect(of(id), id).toBe('northsea');
  });

  it('grows no southern trees in the north and no spruce in the south', () => {
    for (const l of LEVELS) {
      const b = biomeOf(l);
      if (l.civ === 'norse' && l.region !== 'lusitania') for (const k of ['cypress', 'olive', 'stonepine', 'holmoak'] as const) expect(b.trees[k] ?? 0, `${l.id} ${k}`).toBe(0);
      if (b.id === 'iberian' || b.id === 'italic') expect(b.trees.spruce ?? 0, l.id).toBe(0);
    }
  });

  it('only names biomes that exist', () => {
    for (const l of LEVELS) if (l.biome) expect(Object.keys(BIOMES)).toContain(l.biome);
  });

  it('paves Roman and Italian roads and beats earth for the Norse', () => {
    expect(roadStyleOf('norse')).toBe('earth');
    expect(roadStyleOf('rome')).toBe('paved');
    expect(roadStyleOf('italia')).toBe('paved');
  });

  it('knows marshes by their fevers', () => {
    for (const id of ['ribe', 'balsa', 'bracara', 'aquileia']) expect(marsh(levelById(id as never)), id).toBe(true);
    expect(marsh(levelById('valley'))).toBe(false);
  });

  it('browns the meadow where it is dry', () => {
    const g = BIOMES.iberian.ground;
    const wet = meadow(10, 12, 0, g, { r: 0, g: 0, b: 0 });
    const dry = meadow(10, 12, 1, g, { r: 0, g: 0, b: 0 });
    const parched = [0xc4, 0xa8, 0x65].map((v) => v / 255);
    const dist = (c: { r: number; g: number; b: number }): number => Math.hypot(c.r - parched[0], c.g - parched[1], c.b - parched[2]);
    expect(dist(dry)).toBeLessThan(dist(wet));
  });
});

describe('biome and trees agree', () => {
  it('only grows tree kinds the tree builder can make', async () => {
    const { treeModel } = await import('../../src/render/nature');
    for (const b of Object.values(BIOMES)) {
      for (const [k, w] of Object.entries(b.trees)) {
        expect(w, `${b.id} ${k}`).toBeGreaterThan(0);
        expect(treeModel(k as never, 1).leaves.attributes.position.count, `${b.id} ${k}`).toBeGreaterThan(0);
      }
    }
  });

  it('gives each land its own ground and its own sky', () => {
    const all = Object.values(BIOMES);
    expect(new Set(all.map((b) => b.ground.lush)).size).toBe(all.length);
    expect(new Set(all.map((b) => b.sky.haze)).size).toBe(all.length);
  });

  it('keeps the northern sun lower than the southern one', () => {
    expect(BIOMES.nordic.sun.elevation).toBeLessThan(BIOMES.iberian.sun.elevation);
    expect(BIOMES.northsea.sun.elevation).toBeLessThan(BIOMES.italic.sun.elevation);
  });

  it('resolves a level without region or biome by its civilization', () => {
    expect(biomeOf({ civ: 'norse' }).id).toBe('northsea');
    expect(biomeOf({ civ: 'rome' }).id).toBe('iberian');
    expect(biomeOf({ civ: 'italia' }).id).toBe('italic');
  });
});
