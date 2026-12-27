import { fbm } from './nature';
import type { BiomeId, Level } from '../sim/levels';
import type { CivId } from '../sim/civs';

export type { BiomeId };
export type TreeKind = 'stonepine' | 'broadleaf' | 'cypress' | 'holmoak' | 'olive' | 'spruce' | 'birch';
export type RoadStyle = 'paved' | 'earth';

/**
 * The look of a land. Plain numbers and hex strings only, so tests can load it without a GPU.
 * Buildings follow the civilization; this follows the geography (decision 0002).
 */
export interface Biome {
  id: BiomeId;
  ground: { lush: string; dry: string; dark: string; parched: string; fertile: string; forest: string; rock: string; sand: string; mud: string; worn: string };
  /** Weights of the tree kinds that grow here. */
  trees: Partial<Record<TreeKind, number>>;
  /** Grass tuft tint. */
  tuft: string;
  /** Rock material colour. */
  rock: string;
  sky: { turbidity: number; rayleigh: number; haze: string; fogNear: number; fogFar: number };
  /** `elevation` scales how high the sun stands (1 as in the south). */
  sun: { color: string; intensity: number; elevation: number };
  hemi: { sky: string; ground: string; intensity: number };
  water: { zenith: string; horizon: string };
  exposure: number;
}

export const BIOMES: Record<BiomeId, Biome> = {
  iberian: {
    id: 'iberian',
    ground: { lush: '#6c8a45', dry: '#9c9a62', dark: '#55773a', parched: '#b8a45e', fertile: '#587c30', forest: '#556a37', rock: '#8f8672', sand: '#b7a67e', mud: '#5b5943', worn: '#a88a5c' },
    trees: { holmoak: 3, stonepine: 2, olive: 2, cypress: 0.5 },
    tuft: '#a89a58',
    rock: '#b0a28c',
    sky: { turbidity: 4.5, rayleigh: 1.1, haze: '#d8d2c0', fogNear: 70, fogFar: 190 },
    sun: { color: '#ffe2b0', intensity: 3.1, elevation: 1 },
    hemi: { sky: '#d6e2f5', ground: '#a8905e', intensity: 1.15 },
    water: { zenith: '#3f74b5', horizon: '#d2dde3' },
    exposure: 0.92,
  },
  atlantic: {
    id: 'atlantic',
    ground: { lush: '#5f8a3e', dry: '#86904f', dark: '#4d7434', parched: '#a1a15a', fertile: '#527a2e', forest: '#4a6a33', rock: '#8d8c84', sand: '#b3a888', mud: '#55543f', worn: '#7d6a4a' },
    trees: { broadleaf: 3, holmoak: 1, stonepine: 1 },
    tuft: '#6f9446',
    rock: '#9a9a92',
    sky: { turbidity: 5.5, rayleigh: 1.0, haze: '#b9c8cf', fogNear: 60, fogFar: 170 },
    sun: { color: '#fff0d4', intensity: 2.9, elevation: 0.9 },
    hemi: { sky: '#cfdcea', ground: '#7f8a5c', intensity: 1.2 },
    water: { zenith: '#35688f', horizon: '#c3d3dc' },
    exposure: 0.92,
  },
  italic: {
    id: 'italic',
    ground: { lush: '#6f8f42', dry: '#a49c5e', dark: '#587a38', parched: '#bba762', fertile: '#5a8630', forest: '#58703a', rock: '#9c9484', sand: '#bfae86', mud: '#5d5a44', worn: '#b0926a' },
    trees: { cypress: 2, stonepine: 3, broadleaf: 1, olive: 1 },
    tuft: '#8aa04a',
    rock: '#a79e8c',
    sky: { turbidity: 3.6, rayleigh: 1.3, haze: '#cdd6da', fogNear: 75, fogFar: 200 },
    sun: { color: '#fff0d0', intensity: 3.1, elevation: 1 },
    hemi: { sky: '#d2e2fa', ground: '#a29060', intensity: 1.15 },
    water: { zenith: '#2f76b8', horizon: '#cfe0ea' },
    exposure: 0.93,
  },
  nordic: {
    id: 'nordic',
    ground: { lush: '#4f6b3a', dry: '#7a7a4e', dark: '#3f5530', parched: '#8d8a58', fertile: '#4c6a30', forest: '#3b5030', rock: '#8a8c88', sand: '#a5a38d', mud: '#4d4c3d', worn: '#6a5a44' },
    trees: { spruce: 4, birch: 2 },
    tuft: '#6d7e4a',
    rock: '#8a8c88',
    sky: { turbidity: 3.2, rayleigh: 1.5, haze: '#aebcc6', fogNear: 55, fogFar: 165 },
    sun: { color: '#ffe8cc', intensity: 2.6, elevation: 0.62 },
    hemi: { sky: '#c4d4ea', ground: '#6e7458', intensity: 1.2 },
    water: { zenith: '#2e5470', horizon: '#b8c8d2' },
    exposure: 0.94,
  },
  northsea: {
    id: 'northsea',
    ground: { lush: '#5d7a45', dry: '#8a8a5a', dark: '#4a6638', parched: '#9a9660', fertile: '#52702f', forest: '#465f35', rock: '#90918a', sand: '#b0a98c', mud: '#53513f', worn: '#7a6a50' },
    trees: { broadleaf: 2, birch: 2, spruce: 1 },
    tuft: '#76894d',
    rock: '#92938c',
    sky: { turbidity: 8, rayleigh: 0.9, haze: '#bfc7c9', fogNear: 50, fogFar: 160 },
    sun: { color: '#f4ecdc', intensity: 2.4, elevation: 0.72 },
    hemi: { sky: '#cdd6df', ground: '#767a60', intensity: 1.3 },
    water: { zenith: '#3b5f78', horizon: '#c0ccd2' },
    exposure: 0.96,
  },
};

/** The biome of a level: its own `biome`, else the default of its region, else of its civilization. */
export function biomeOf(level: Pick<Level, 'civ' | 'region' | 'biome'>): Biome {
  if (level.biome) return BIOMES[level.biome];
  const byRegion: Record<NonNullable<Level['region']>, BiomeId> = { lusitania: 'iberian', italia: 'italic', north: 'northsea', west: 'nordic' };
  if (level.region) return BIOMES[byRegion[level.region]];
  const byCiv: Record<CivId, BiomeId> = { rome: 'iberian', italia: 'italic', norse: 'northsea', andalus: 'iberian' };
  return BIOMES[byCiv[level.civ]];
}

/** Marsh fevers mean reeds and wet ground. */
export function marsh(level: Pick<Level, 'fever'>): boolean {
  return (level.fever ?? 1) > 1;
}

export function roadStyleOf(civ: CivId): RoadStyle {
  return civ === 'norse' ? 'earth' : 'paved';
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const parsed = new WeakMap<object, Record<string, Rgb>>();
const toLinear = (c: number): number => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
const rgb = (h: string): Rgb => {
  const n = parseInt(h.slice(1), 16);
  return { r: toLinear((n >> 16) / 255), g: toLinear(((n >> 8) & 255) / 255), b: toLinear((n & 255) / 255) };
};
/** A ground colour as linear 0..1 channels, as `THREE.Color` holds them (hex parsed once per table). */
export function groundRgb(g: Biome['ground'], key: keyof Biome['ground']): Rgb {
  let m = parsed.get(g);
  if (!m) parsed.set(g, (m = {}));
  return (m[key] ??= rgb(g[key]));
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}
const lerp = (o: Rgb, c: Rgb, t: number): void => {
  o.r += (c.r - o.r) * t;
  o.g += (c.g - o.g) * t;
  o.b += (c.b - o.b) * t;
};

/** Meadow colour at a world position, in linear channels: lush, dry and clover-dark patches, browned in dry country. Writes into `out`. */
export function meadow(x: number, z: number, dryness: number, g: Biome['ground'], out: Rgb): Rgb {
  const n1 = fbm(x * 0.07, z * 0.07, 5);
  const n2 = fbm(x * 0.23, z * 0.23, 9, 3);
  Object.assign(out, groundRgb(g, 'lush'));
  lerp(out, groundRgb(g, 'dry'), smooth(0.4, 0.68, n1) * 0.85);
  lerp(out, groundRgb(g, 'dark'), smooth(0.5, 0.8, n2) * 0.5);
  lerp(out, groundRgb(g, 'parched'), dryness * (0.45 + 0.4 * smooth(0.35, 0.65, n1)));
  return out;
}

/** Index of the entry a weighted pick lands on: `upTo` holds the running totals, `u` is in 0..1. */
export function pickWeighted(upTo: readonly number[], u: number): number {
  const total = upTo[upTo.length - 1];
  const i = upTo.findIndex((t) => u * total < t);
  return i < 0 ? upTo.length - 1 : i;
}

/** Running totals of a biome's tree weights, two variants of each kind sharing its weight (the order the scene builds them in). */
export function treeCumulative(trees: Biome['trees']): { kind: TreeKind; upTo: number }[] {
  const out: { kind: TreeKind; upTo: number }[] = [];
  let sum = 0;
  for (const [kind, w] of Object.entries(trees) as [TreeKind, number][]) {
    if (!(w > 0)) continue;
    for (let v = 0; v < 2; v++) out.push({ kind, upTo: (sum += w / 2) });
  }
  return out;
}

/** Whether reeds stand on a tile: marshland, not water, rock or forest, touching water on a side, and a hash roll under a third. */
export function reedsGrow(wet: boolean, tile: number, sideTiles: readonly number[], roll: number, tiles: { water: number; rock: number; forest: number }): boolean {
  return wet && tile !== tiles.water && tile !== tiles.rock && tile !== tiles.forest && sideTiles.includes(tiles.water) && roll < 0.34;
}

/** The composer keeps 4x MSAA while its buffer is under this many pixels (1080p at 1.5x), and 2x above it. */
export const AO_PIXEL_BUDGET = 1920 * 1080 * 1.5;
export function msaaSamples(bufferPixels: number): 2 | 4 {
  return bufferPixels < AO_PIXEL_BUDGET ? 4 : 2;
}

/** Frame-time watch that decides when ambient occlusion costs too much. Pure: feed it each frame's milliseconds. */
export interface FrameWatch {
  /** warm-up time left to ignore, ms: after load, and after a tab switch */
  warm: number;
  /** smoothed frame time, ms */
  avg: number;
  /** how long the smoothed frame time has stayed over the limit, ms */
  slow: number;
  /** AO should stay off for the rest of the session */
  off: boolean;
}
const WARM_MS = 3000;
const SLOW_LIMIT_MS = 20;
const SLOW_FOR_MS = 3000;
const HITCH_MS = 250;
export const newFrameWatch = (): FrameWatch => ({ warm: WARM_MS, avg: 16, slow: 0, off: false });
export function watchFrame(s: FrameWatch, dt: number): FrameWatch {
  if (s.off) return s;
  // a tab switch or a long stall says nothing about the drawing: start the warm-up again
  if (dt > HITCH_MS) return { warm: WARM_MS, avg: 16, slow: 0, off: false };
  if (s.warm > 0) return { ...s, warm: s.warm - dt };
  const avg = s.avg * 0.9 + dt * 0.1;
  const slow = avg > SLOW_LIMIT_MS ? s.slow + dt : 0;
  return { warm: 0, avg, slow, off: slow >= SLOW_FOR_MS };
}
