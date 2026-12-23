import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AO_PIXEL_BUDGET, BIOMES, biomeOf, marsh, meadow, msaaSamples, newFrameWatch, pickWeighted, reedsGrow, roadStyleOf, treeCumulative, watchFrame, type BiomeId } from '../../src/render/biome';
import { fbm } from '../../src/render/nature';
import { T } from '../../src/sim/types';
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
    const pc = new THREE.Color('#b8a45e');
    const parched = [pc.r, pc.g, pc.b];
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

describe('the Valley keeps its old colours', () => {
  const smooth = (a: number, b: number, x: number): number => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
  };
  // the meadow as it was before biomes: linear THREE.Color lerps between these constants
  const old = (x: number, z: number, dryness: number): THREE.Color => {
    const n1 = fbm(x * 0.07, z * 0.07, 5);
    const n2 = fbm(x * 0.23, z * 0.23, 9, 3);
    const out = new THREE.Color('#6c8a45').lerp(new THREE.Color('#9c9a62'), smooth(0.4, 0.68, n1) * 0.85);
    out.lerp(new THREE.Color('#55773a'), smooth(0.5, 0.8, n2) * 0.5);
    return out.lerp(new THREE.Color('#b8a45e'), dryness * (0.45 + 0.4 * smooth(0.35, 0.65, n1)));
  };

  it('blends the meadow as the linear lerp did', () => {
    for (const [x, z, d] of [[3, 4, 0], [10, 12, 0.5], [40.5, 7.2, 1], [22, 31, 0.2], [60, 60, 0.8]]) {
      const got = meadow(x, z, d, BIOMES.iberian.ground, { r: 0, g: 0, b: 0 });
      const want = old(x, z, d);
      expect(got.r).toBeCloseTo(want.r, 6);
      expect(got.g).toBeCloseTo(want.g, 6);
      expect(got.b).toBeCloseTo(want.b, 6);
    }
  });

  it('keeps the old ground palette', () => {
    expect(BIOMES.iberian.ground).toMatchObject({ lush: '#6c8a45', dry: '#9c9a62', dark: '#55773a', fertile: '#587c30', forest: '#556a37', rock: '#8f8672', sand: '#b7a67e', mud: '#5b5943', parched: '#b8a45e' });
  });
});

describe('picking trees and placing reeds', () => {
  it('splits each kind into two variants whose totals add up', () => {
    const c = treeCumulative({ holmoak: 3, olive: 1 });
    expect(c.map((e) => e.kind)).toEqual(['holmoak', 'holmoak', 'olive', 'olive']);
    expect(c.map((e) => e.upTo)).toEqual([1.5, 3, 3.5, 4]);
  });

  it('picks by weight and never runs off the end', () => {
    const upTo = treeCumulative({ holmoak: 3, olive: 1 }).map((e) => e.upTo);
    expect(pickWeighted(upTo, 0)).toBe(0);
    expect(pickWeighted(upTo, 0.5)).toBe(1);
    expect(pickWeighted(upTo, 0.8)).toBe(2);
    expect(pickWeighted(upTo, 0.99)).toBe(3);
    expect(pickWeighted(upTo, 1)).toBe(3);
  });

  it('follows the weights over many rolls', () => {
    const c = treeCumulative(BIOMES.nordic.trees);
    const n = c.length;
    const hits = new Array(n).fill(0);
    for (let i = 0; i < 6000; i++) hits[pickWeighted(c.map((e) => e.upTo), (i + 0.5) / 6000)]++;
    const spruce = hits.slice(0, 2).reduce((a, b) => a + b, 0) / 6000;
    expect(spruce).toBeCloseTo(4 / 6, 2);
  });

  it('grows reeds only on marsh land touching water, and only some of it', () => {
    const side = [T.grass, T.water, T.grass, T.grass];
    expect(reedsGrow(true, T.grass, side, 0.1, T)).toBe(true);
    expect(reedsGrow(false, T.grass, side, 0.1, T)).toBe(false);
    expect(reedsGrow(true, T.grass, side, 0.5, T)).toBe(false);
    expect(reedsGrow(true, T.grass, [T.grass, T.grass, T.grass, T.grass], 0.1, T)).toBe(false);
    for (const t of [T.water, T.rock, T.forest]) expect(reedsGrow(true, t, side, 0.1, T), String(t)).toBe(false);
  });
});

describe('AO cost control', () => {
  it('keeps 4x MSAA under the pixel budget and 2x above it', () => {
    expect(msaaSamples(1280 * 720)).toBe(4);
    expect(msaaSamples(AO_PIXEL_BUDGET - 1)).toBe(4);
    expect(msaaSamples(AO_PIXEL_BUDGET)).toBe(2);
    expect(msaaSamples(2400 * 2446)).toBe(2);
  });

  const feed = (ms: number, count: number, s = newFrameWatch()): ReturnType<typeof newFrameWatch> => {
    for (let i = 0; i < count; i++) s = watchFrame(s, ms);
    return s;
  };

  it('stays on while frames are quick', () => {
    expect(feed(16, 1000).off).toBe(false);
  });
  it('ignores the first seconds after load, however slow', () => {
    expect(feed(40, 50).off).toBe(false); // 2 s of 40 ms frames
  });
  it('turns AO off after a few seconds of slow frames, and stays off', () => {
    const s = feed(40, 300);
    expect(s.off).toBe(true);
    expect(feed(10, 100, s).off).toBe(true);
  });
  it('a single hitch or a tab switch does not trip it, and restarts the warm-up', () => {
    let s = feed(16, 300);
    s = watchFrame(s, 5000);
    expect(s.off).toBe(false);
    expect(feed(40, 50, s).off).toBe(false); // warming up again
  });
  it('recovering resets the slow streak', () => {
    let s = feed(40, 100); // past warm-up, slow for a while
    s = feed(10, 60, s);
    s = feed(40, 50, s);
    expect(s.off).toBe(false);
  });
});
